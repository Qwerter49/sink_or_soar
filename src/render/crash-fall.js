/* The fall after a crash up in the air: a glider that hit a cliff, a tree, a house or a cable does not stop there. It bounces off, tumbles down, slides, and
   comes to rest where gravity takes it: on a ledge, in the treetops, at the foot of the wall. Drawing only, as the rest of render/crash-fx.js: the flight
   has ended, and S.pos, the score and what broke stay as the first hit left them.
   How it works: the wreck is one stiff body with a few points that can touch something (the nose, the tail, the wingtips, the corners of the control
   frame, the pilot). Each step of 1/120 s gravity and the air act on the whole, and each point that is inside something is pushed out of it, bounces
   a little and rubs; as the push acts on that point, the body turns. Trees hold it softly instead. When it has lain still for a moment it stays.
     body({ pts, k2, air, most })   what falls: pts in its own frame, m;  k2 how hard it is to turn, m2;  air its steady speeds falling flat, along and
                                    sideways, m/s;  most: the fastest it may spin, rad/s
     .start(p, q, v, w)   from there on;  .step(dt, hit, leaves)   hit(place, speed, rubs) and leaves(place) are called for dust and sound
     .p .q .v .w, .rest   true once it lies still;  .t   s since the start
     lies(a, b)   could a wreck slide from a to b and lie there? (on ground that is not steep: crash-fx.js then plays its short slide)
     out(p, to)   the level direction away from the rock at p;  glider(tier), pilot()   the two bodies there are
     view(dt, B, cam)   the camera: from the side and away from the wall, it follows late and pans after the wreck
   To change how it falls: FALL. The camera: CAM.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html (before render/crash-fx.js).
   Uses: app/shared.js, THREE (three.js r128, loaded from index.html); once the game runs: world/engine-world.js (E), render/glider-model.js (rig, FRAME),
     render/camera.js (easeFov), input/input-state.js (camLook).
   Used by: render/crash-fx.js. */
'use strict';
SW.crashFall = (() => {
  const V = THREE.Vector3,
    H = 1 / 120; // s: one step
  const FALL = {
    bounce: 0.22, // 0..1: how much of the speed into something comes back
    rub: 0.55, // friction on rock and grass; it grows while the wreck drags (by `snag` a second), so that it does not slide for ever
    snag: 0.35,
    spin: 0.3, // 1/s: how fast the air takes the spin out
    lying: 1.6, // 1/s: and the ground
    steep: 0.8, // the up part of the ground's direction (1 level): less than this is too steep to lie on with the short slide
    drop: 2.5, // m: and so is an edge as high as this on the way
    tree: { deep: 1, hold: 3, points: 2 }, // m into the leaves where they carry it; 1/s how they slow it; how many points have to be in them
    still: [0.45, 0.35, 0.4], // m/s, rad/s, s: slower than this for so long is at rest
    longest: 25 // s: after that four times as fast counts as still
  };
  const CAM = {
    far: 12.5, // m from the wreck
    up: 4.5, // m over it
    ease: 1.1, // 1/s: how soon the camera comes after it
    pan: 2.6, // 1/s: and how soon the view turns after it
    most: 45, // m: farther behind than this it hurries
    fov: 58,
    sides: [0.6, -0.6, 1.1, -1.1, 0.2, -1.5, 1.5] // rad from straight away from the wall: the places it may take
  };
  const _n = new V(),
    _r = new V(),
    _pv = new V(),
    _j = new V(),
    _t = new V(),
    _x = new V(),
    _a = new V(),
    _w = new V(),
    _q = new THREE.Quaternion();

  /* ---------- What a point touches ---------- */
  const RING = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
  // How deep p is in the ground (m, 0: it is not), and the way out in n. Under the edge of a cliff the way out is to the side, not up.
  function inGround(p, n) {
    const over = E.groundAt(p.x, p.z) - p.y;
    if (over <= 0) return 0;
    n.set(
      E.groundAt(p.x - 0.7, p.z) - E.groundAt(p.x + 0.7, p.z),
      1.4,
      E.groundAt(p.x, p.z - 0.7) - E.groundAt(p.x, p.z + 0.7)
    ).normalize();
    let deep = over * n.y;
    if (over > 1)
      for (const far of [0.5, 1, 2, 4, 8]) {
        if (far >= deep) break;
        const way = RING.find(([x, z]) => E.groundAt(p.x + x * far, p.z + z * far) <= p.y);
        if (!way) continue;
        n.set(way[0], 0.15, way[1]).normalize();
        deep = far;
        break;
      }
    return deep;
  }
  const BOX_R = 0.25; // m: how close counts as touching a house, a pylon or a rock
  function inBox(p, n) {
    const d = E.boxClear(p);
    if (d >= BOX_R) return 0;
    const at = (x, y, z) => E.boxClear(_x.set(p.x + x, p.y + y, p.z + z));
    n.set(at(0.2, 0, 0) - at(-0.2, 0, 0), at(0, 0.2, 0) - at(0, -0.2, 0), at(0, 0, 0.2) - at(0, 0, -0.2));
    if (n.lengthSq() > 1e-4) {
      n.normalize();
      return BOX_R - d;
    }
    // (in the middle of a house every way is the same: the nearest way out, up or to a side)
    for (const far of [0.5, 1, 2, 4, 8]) {
      if (at(0, far, 0) > 0) return (n.set(0, 1, 0), far);
      const way = RING.find(([x, z]) => at(x * far, 0, z * far) > 0);
      if (way) return (n.set(way[0], 0, way[1]), far);
    }
    return 0;
  }

  /* ---------- A body that falls ---------- */
  function body({ pts, k2, air, most }) {
    const B = { p: new V(), q: new THREE.Quaternion(), v: new V(), w: new V(), rest: false, t: 0, step, start, pts },
      size = Math.max(...pts.map(a => a.length()));
    let left = 0,
      still = 0,
      drags = 0, // s it has touched something
      leafT = 0;
    function start(p, q, v, w) {
      B.p.copy(p);
      B.q.copy(q);
      B.v.copy(v);
      B.w.copy(w);
      B.rest = false;
      B.t = left = still = drags = leafT = 0;
      return B;
    }
    // Push the body by j (m/s, for the whole of it) at the place r from its middle.
    function push(r, j) {
      B.v.add(j);
      B.w.addScaledVector(_t.crossVectors(r, j), 1 / k2);
    }
    const speedAt = r => _pv.crossVectors(B.w, r).add(B.v);
    // How easily the body gives way at r in the direction n: 1 at its middle, less far out
    const gives = (r, n) => 1 / (1 + _t.crossVectors(r, n).lengthSq() / k2);

    function bump(r, deep, hit) {
      const into = -speedAt(r).dot(_n);
      B.p.addScaledVector(_n, Math.min(deep * 0.35, 0.5));
      if (into <= 0) return;
      const jn = (into > 0.8 ? 1 + FALL.bounce : 1) * into * gives(r, _n);
      _a.copy(_pv).addScaledVector(_n, into); // (the part along the ground)
      const along = _a.length();
      push(r, _j.copy(_n).multiplyScalar(jn));
      if (along > 1e-3) {
        _a.multiplyScalar(1 / along);
        push(r, _j.copy(_a).multiplyScalar(-Math.min((FALL.rub + FALL.snag * drags) * jn, along * gives(r, _a))));
      }
      if (hit) hit(_x.copy(B.p).add(r), into, along);
    }
    function once(hit, leaves) {
      B.t += H;
      B.v.y -= G * H;
      // the air: a wing that falls flat falls slowly
      _a.copy(B.v).applyQuaternion(_q.copy(B.q).conjugate());
      _a.set(slow(_a.x, air[2]), slow(_a.y, air[0]), slow(_a.z, air[1]));
      B.v.copy(_a.applyQuaternion(B.q));
      const nearBox = E.boxClear(B.p) < size + 1,
        nearTree = E.treeClear(B.p) < 2.5 * size + 2;
      let touching = 0,
        held = 0;
      for (const at of pts) {
        _r.copy(at).applyQuaternion(B.q);
        _w.copy(B.p).add(_r);
        const ground = inGround(_w, _n);
        if (ground > 0) {
          touching++;
          bump(_r, ground, hit);
        }
        if (nearBox) {
          const box = inBox(_w, _n);
          if (box > 0) {
            touching++;
            bump(_r, box, hit);
          }
        }
        const leaf = nearTree ? -E.treeClear(_w) : 0;
        if (leaf > 0) {
          const T = FALL.tree,
            k = Math.min(1, leaf / T.deep),
            share = Math.min(k, T.points - held) / T.points;
          if (share > 0) {
            held += k;
            speedAt(_r);
            if (leaves && _pv.lengthSq() > 9 && B.t > leafT) {
              leafT = B.t + 0.2;
              leaves(_w);
            }
            push(_r, _j.copy(_pv).multiplyScalar(-(1 - Math.exp(-H * T.hold * (1 + drags))) * share));
            push(_r, _j.set(0, G * H * share, 0));
          }
        }
      }
      const lies = touching > 0 || held > 0.5;
      if (lies) drags += H;
      B.w.multiplyScalar(Math.exp(-H * (lies ? FALL.lying * (1 + drags) : FALL.spin)));
      if (B.w.length() > most) B.w.setLength(most);
      B.p.addScaledVector(B.v, H);
      const turn = B.w.length();
      if (turn > 1e-6) B.q.premultiply(_q.setFromAxisAngle(_a.copy(B.w).multiplyScalar(1 / turn), turn * H)).normalize();
      const calm = B.t > FALL.longest ? 4 : 1;
      still = lies && B.v.length() < FALL.still[0] * calm && turn < FALL.still[1] * calm ? still + H : 0;
      if (still > FALL.still[2]) B.rest = true;
    }
    // The air on a speed v, for something that falls no faster than `steady` that way
    const slow = (v, steady) => v / (1 + (G * H * Math.abs(v)) / (steady * steady));
    function step(dt, hit, leaves) {
      for (left += Math.min(dt, 0.25); left >= H && !B.rest; left -= H) once(hit, leaves);
    }
    return B;
  }

  /* ---------- The two that fall ---------- */
  // Your glider as it is now, with what has broken: no control frame to stand on, or the wings folded in
  function glider(tier) {
    const sx = rig.scale.x,
      sz = rig.scale.z,
      tip = tier >= 3 ? [3, 1.3, 1] : [SW.wing.HALF, 0.05, 1.55],
      low = tier >= 2 ? 0.55 : 1,
      pts = [new V(0, -0.1, -2.1 * sz), new V(0, 0, 1.6 * sz), new V(0, 0.9, -0.4 * sz)];
    for (const side of [-1, 1]) {
      pts.push(new V(side * tip[0] * sx, tip[1], tip[2] * sz));
      pts.push(new V(side * tip[0] * 0.5 * sx, 0, 0.1 * sz));
      pts.push(new V(side * Math.abs(FRAME.BR.x) * low * sx, FRAME.BR.y * low, FRAME.BR.z * sz));
    }
    if (tier < 3) pts.push(new V(0, -1.6, 0.3)); // (the pilot hangs in it)
    return body({ pts, k2: 4.5, air: tier >= 3 ? [16, 32, 24] : [12, 34, 24], most: 4 });
  }
  const pilot = () => body({ pts: [new V(0, 0, -0.55), new V(0, -0.1, 0.1), new V(0, 0, 0.9)], k2: 0.45, air: [45, 50, 45], most: 8 });

  /* ---------- Where ---------- */
  function lies(a, b) {
    const g0 = E.groundAt(a.x, a.z),
      g1 = E.groundAt(b.x, b.z);
    if (a.y - g0 > 4 || Math.abs(g1 - g0) > FALL.drop) return false;
    for (const p of [a, b]) {
      const sx = (E.groundAt(p.x + 1.5, p.z) - E.groundAt(p.x - 1.5, p.z)) / 3,
        sz = (E.groundAt(p.x, p.z + 1.5) - E.groundAt(p.x, p.z - 1.5)) / 3;
      if (1 / Math.hypot(1, sx, sz) < FALL.steep) return false;
    }
    return true;
  }
  function out(p, to) {
    to.set(0, 0, 0);
    for (const far of [6, 14])
      for (const [x, z] of RING) to.addScaledVector(_a.set(x, 0, z), clamp(p.y - E.groundAt(p.x + x * far, p.z + z * far), -20, 20));
    return to.lengthSq() > 1 ? to.normalize() : to.set(-S.vdir.x, 0, -S.vdir.z).normalize();
  }

  /* ---------- The camera ---------- */
  const look = { on: null, az: 0, p: new V(), at: new V(), to: new V() };
  const seen = (p, at) =>
    [0, 0.3, 0.6].every(k => {
      _x.copy(p).lerp(at, k);
      return _x.y > E.groundAt(_x.x, _x.z) + 1.5 && E.treeClear(_x) > 2 - 3 * k && E.boxClear(_x) > 1.5 - 2 * k;
    });
  const placeAt = (az, at, up) => look.to.set(at.x + Math.sin(az) * CAM.far, at.y + up, at.z + Math.cos(az) * CAM.far);
  function view(dt, B, cam) {
    if (look.on !== B) {
      // from where the view is now to the free place nearest to it
      look.on = B;
      look.p.copy(cam.position);
      if (look.p.distanceTo(B.p) > 60) look.p.copy(B.p).addScaledVector(_a.set(S.vdir.x, 0, S.vdir.z), -12).y += 4; // prettier-ignore
      cam.getWorldDirection(_a);
      look.at.copy(look.p).addScaledVector(_a, look.p.distanceTo(B.p));
      out(B.p, _a);
      const wall = Math.atan2(_a.x, _a.z),
        now = Math.atan2(look.p.x - B.p.x, look.p.z - B.p.z),
        off = az => Math.abs(Math.atan2(Math.sin(az - now), Math.cos(az - now))),
        free = CAM.sides.map(s => wall + s).filter(az => seen(placeAt(az, B.p, CAM.up), B.p));
      look.az = free.length ? free.reduce((a, b) => (off(b) < off(a) ? b : a)) : wall;
    }
    look.az -= (camLook.yawS || 0) * dt * 2;
    let up = CAM.up;
    while (up < 40 && !seen(placeAt(look.az, B.p, up), B.p)) up += 4;
    const gap = look.p.distanceTo(look.to);
    look.p.lerp(look.to, 1 - Math.exp(-dt * CAM.ease * (1 + Math.max(0, gap - CAM.most) / 10)));
    look.p.y = Math.max(look.p.y, E.groundAt(look.p.x, look.p.z) + 1.5);
    look.at.lerp(B.p, 1 - Math.exp(-dt * CAM.pan));
    cam.position.copy(look.p);
    cam.up.set(0, 1, 0);
    cam.lookAt(look.at);
    easeFov(CAM.fov, dt); // (render/camera.js)
  }

  return { body, glider, pilot, lies, out, view, FALL, CAM };
})();
