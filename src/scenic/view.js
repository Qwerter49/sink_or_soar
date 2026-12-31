/* Scenic Route: the cameras. The simulator's own chase camera films the glide. This file takes the camera for the mode's own moments:
     flyover   from the glider circling under its cloud, along the leg, down to the field and round its spot, then back to wait
     plan      the look around: from behind the circle, level with the glider, turning slowly to the place that is looked at
     climb     circling up, seen from outside: the glider goes up toward its cloud with the valley behind it
     look      a close look at a sight that the glider flies down to: from near the sight, the glider in the sky behind it
     down      after the touchdown: beside the pilot, looking toward the spot
   It runs after the game's own camera (app/main-loop.js calls SW.scenic.frame last), so it only has to say where the camera should be;
   `mix` carries it over from the chase camera and back without a jump.
   It also draws plain stand-ins for the field, the windsock, the line to the place that was picked and the ring where the glide ends, until
   the effects (src/scenic/fx/, SW.scenicFx) take them over (N.view.plain = false).
   Uses: scenic/core.js, scenic/flight.js; in a trip world/engine-world.js (E, camera, skyObj, scene), sim/flight-state.js (S),
     sim/wind.js (windHere), util/util.js, THREE. Used by: scenic/hud.js (N.view.yaw), scenic/rules.js through the `frame` and `phase` events. */
'use strict';
(() => {
  const N = SW.scenic,
    { cfg } = N,
    { smooth, lerp, clamp } = SW.util;
  const V = () => new THREE.Vector3();
  const at = V(), // where the camera should be...
    look = V(), // ...and what it looks at
    lookNow = V(),
    a = V(),
    wasPos = V(),
    wasQuat = new THREE.Quaternion(),
    toQuat = new THREE.Quaternion(),
    eye = new THREE.PerspectiveCamera(); // (only for its lookAt: a camera looks down its -z)
  let looking = false, // a close look at a sight is on
    mix = 0, // 0 the game's camera .. 1 ours
    fresh = true, // the next picture starts a shot: no easing from the last one
    yaw = 0; // rad, + to the right of -z: where the look around looks
  const CLEAR = 30; // m: the camera stays this high over the ground
  const NEAR = 74, // m from the middle of the circle: where the camera stands while the glider circles up
    LOOK_AT = [54, 17], // [m from a sight, m over the ground]: where it is for a close look: a low look from the air. (The ground is
    // drawn in rings of detail round the glider, which is far off then; from down on the ground their seams would show from the side.)
    LOOK_BY = { camp: [25, 10], chapel: [40, 14], tower: [46, 16] }; // ...and nearer for the smaller kinds
  const BACK = 92, // m behind the middle of the circle: where the look around stands, near enough for the glider to pass close by...
    UP = 14, // ...and this many m above it, so that the wing is seen from above against the land
    DOWN = 0.2; // how far below level it looks (the tangent of the angle)

  const over = (x, z, up) => Math.max(E.groundAt(x, z) + up, 0);
  const bearing = (x, z, fx, fz) => Math.atan2(x - fx, -(z - fz));
  const wrap = r => Math.atan2(Math.sin(r), Math.cos(r));
  // The flyover at u (0..1): writes at and look.
  function flyover(leg, u) {
    const { start, field } = leg,
      dx = field.x - start.x,
      dz = field.z - start.z,
      len = Math.hypot(dx, dz) || 1,
      ux = dx / len,
      uz = dz / len,
      go = smooth(0.14, 0.86, u), // along the leg
      round = smooth(0.8, 1, u) * 0.9, // rad round the spot at the end
      far = Math.max(60, len - 150) * go,
      side = Math.min(140, len * 0.09) * Math.sin(Math.PI * go),
      back = BACK * (1 - smooth(0, 0.3, u));
    // behind the circle at first, then along the line, a little to its right, then swinging round the spot
    a.set(start.x + ux * (far - back) - uz * side, 0, start.z + uz * (far - back) + ux * side);
    const high = lerp(start.y + 6, field.y + 55, smooth(0.1, 0.9, u));
    if (round > 0) {
      const rx = a.x - field.x,
        rz = a.z - field.z,
        c = Math.cos(round),
        s = Math.sin(round);
      a.set(field.x + rx * c - rz * s, 0, field.z + rx * s + rz * c);
    }
    at.set(a.x, Math.max(high, over(a.x, a.z, CLEAR)), a.z);
    // it looks along the leg, further ahead than it is, and at the spot from halfway on
    const ahead = clamp(go + 0.35, 0, 1),
      lx = start.x + dx * ahead,
      lz = start.z + dz * ahead,
      sock = smooth(0.35, 0.8, u);
    look.set(
      lerp(lx, field.x, sock),
      lerp(lerp(start.y - BACK * DOWN, over(lx, lz, 20), ahead), field.y + 6, sock),
      lerp(lz, field.z, sock)
    );
  }
  // The look around: behind the glider's circle and a little above it, looking toward `to` ({ x, z }) and a little down. dt: real s.
  function plan(leg, to, dt) {
    const t = leg.thermal || leg.start,
      want = bearing(to.x, to.z, t.x, t.z);
    yaw = fresh ? want : yaw + wrap(want - yaw) * (1 - Math.exp(-cfg.plan.turn * dt));
    const dx = Math.sin(yaw),
      dz = -Math.cos(yaw),
      y = leg.thermal ? S.pos.y : leg.start.y;
    at.set(t.x - dx * BACK, y + UP, t.z - dz * BACK);
    at.y = Math.max(at.y, over(at.x, at.z, CLEAR));
    look.set(t.x + dx * 400, y + UP - (BACK + 400) * DOWN, t.z + dz * 400);
  }
  // Circling up: from outside the thermal, on the side away from the field, a little above the glider. The eye stays with the glider (three
  // parts the glider, one part the middle of its circle), so that it is never a speck at the far side.
  function climb(leg) {
    const t = leg.thermal;
    if (!t) return false;
    const dx = t.x - leg.field.x,
      dz = t.z - leg.field.z,
      len = Math.hypot(dx, dz) || 1;
    at.set(t.x + (dx / len) * NEAR, S.pos.y + UP, t.z + (dz / len) * NEAR);
    at.y = Math.max(at.y, over(at.x, at.z, CLEAR));
    look.set(lerp(t.x, S.pos.x, 0.75), S.pos.y - 3, lerp(t.z, S.pos.z, 0.75));
    yaw = bearing(leg.field.x, leg.field.z, t.x, t.z); // (the look around at the top goes on from this view)
    return true;
  }
  /* A close look at a sight (rules.js: leg.look = { sight, t, place, air }): the camera is near it, some m over the ground (LOOK_AT), on the side away from
     the glider, and drifts round it slowly; the glider comes over in the sky behind. A sight in the air (the balloon) is looked at from beside
     it. Where trees stand in the way the camera goes round to a clear side. */
  function closeLook(leg) {
    const L = leg.look,
      p = L.place,
      [r, up] = L.air ? [58, 14] : LOOK_BY[L.sight.kind] || LOOK_AT;
    if (L.a === undefined) {
      const away = Math.atan2(p.x - S.pos.x, p.z - S.pos.z);
      L.a = away;
      if (!L.air)
        for (const by of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1]) {
          const x = p.x + Math.sin(away + by) * r,
            z = p.z + Math.cos(away + by) * r;
          if (E.treeClear(a.set(x, E.groundAt(x, z) + up, z)) < 6) continue;
          L.a = away + by;
          break;
        }
    }
    const turn = L.a + 0.05 * L.t;
    at.set(p.x + Math.sin(turn) * r, 0, p.z + Math.cos(turn) * r);
    at.y = L.air ? p.y + up : Math.max(p.y + up, over(at.x, at.z, up - 3));
    look.set(p.x, p.y + (L.air ? 12 : L.sight.kind === 'tower' ? 10 : 4), p.z);
  }
  // After the touchdown: beside and behind the pilot, looking toward the spot; it drifts round slowly.
  function down(leg) {
    const p = leg.touch.at,
      dx = leg.field.x - p.x,
      dz = leg.field.z - p.z,
      len = Math.hypot(dx, dz) || 1,
      turn = 0.5 + 0.06 * leg.t,
      c = Math.cos(turn),
      s = Math.sin(turn),
      bx = (-dx / len) * c - (-dz / len) * s,
      bz = (-dx / len) * s + (-dz / len) * c,
      near = leg.touch.onField ? clamp(len, 0, 40) : 0;
    at.set(p.x + bx * 13, 0, p.z + bz * 13);
    at.y = Math.max(p.y + 4.5, over(at.x, at.z, 2.5));
    look.set(p.x + (dx / len) * near * 0.5, p.y + 2.2, p.z + (dz / len) * near * 0.5);
  }
  // The journal: high over the day's last field, going round it slowly, the valley behind the page.
  function journal(leg) {
    const f = leg.field,
      turn = 0.6 + 0.045 * leg.t;
    at.set(f.x + Math.sin(turn) * 170, 0, f.z - Math.cos(turn) * 170);
    at.y = Math.max(f.y + 70, over(at.x, at.z, 45));
    look.set(f.x, f.y + 12, f.z);
  }
  // Every picture, after the game's own camera.
  function frame({ dt }) {
    const leg = N.leg;
    if (!leg) return;
    let want = 0,
      rate = 1.6, // 1/s: how fast the camera goes over to ours and back
      follow = 4; // 1/s: how fast the eye goes to what it should look at
    if (leg.look) {
      closeLook(leg);
      if (!looking) fresh = true; // (a cut, as on television)
      looking = true;
      want = 1;
      rate = 99;
      follow = 6;
    } else if (looking) {
      looking = false; // and a cut back to the glider
      fresh = true;
      mix = 0;
    }
    if (looking) {
      // (nothing else has the camera)
    } else if (N.phase === 'flyover') {
      const F = cfg.flyover,
        was = leg.t - dt < F.secs + F.hold;
      if (leg.t < F.secs + F.hold) flyover(leg, clamp(leg.t / F.secs, 0, 1));
      else {
        if (was) fresh = true; // (a cut back to the glider, as on television)
        plan(leg, leg.field, dt);
      }
      want = 1;
      rate = 99;
    } else if (N.phase === 'plan') {
      plan(leg, leg.aim || leg.field, dt);
      want = 1;
      rate = 0.9;
      follow = 2;
    } else if (N.phase === 'climb' && climb(leg)) {
      want = 1;
      rate = 0.9;
      follow = 5;
    } else if ((N.phase === 'down' || N.phase === 'arrive' || N.phase === 'lift') && leg.touch) {
      down(leg);
      want = 1;
      rate = 1.1;
    } else if (N.phase === 'journal') {
      journal(leg);
      want = 1;
      rate = 0.5;
      follow = 1.5;
    }
    if (want && mix < 0.001) fresh = true;
    mix = rate > 50 ? want : clamp(mix + (want ? 1 : -1) * rate * dt, 0, 1);
    if (mix <= 0) return;
    if (fresh) {
      lookNow.copy(look);
      fresh = false;
    } else lookNow.lerp(look, 1 - Math.exp(-follow * dt));
    wasPos.copy(camera.position);
    wasQuat.copy(camera.quaternion);
    eye.position.copy(at);
    eye.up.set(0, 1, 0);
    eye.lookAt(lookNow);
    toQuat.copy(eye.quaternion);
    const k = mix * mix * (3 - 2 * mix);
    camera.position.lerpVectors(wasPos, at, k);
    camera.quaternion.copy(wasQuat).slerp(toQuat, k);
    camera.updateMatrixWorld();
    skyObj.position.copy(camera.position);
    E.gradSky.position.copy(camera.position);
  }
  N.on('frame', frame);
  N.on('phase', ({ to }) => {
    if (to === 'flyover') fresh = true;
    if (to === 'off') mix = 0;
  });

  /* ---------- Stand-ins for the field, the windsock, the line and the ring where the glide ends ----------
     Plain shapes, so that the mode can be flown before the effects are in. SW.scenicFx switches them off (N.view.plain = false) when it
     builds its own, which is after the first leg has started: so they are also taken away while a leg is on. */
  const props = { group: null, sock: null, reach: null, line: null };
  const SEG = 72,
    SOCK = { x: 21, z: 16 }; // m from the spot: where the windsock stands, off to one side so that nobody lands on it
  // A flat band round (x, z), from radius r - w to r + w, laid on the ground. Returns the mesh; ringAt() moves it.
  function band(color, opacity) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 6), 3));
    const index = [];
    for (let i = 0; i < SEG; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(index);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: true });
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -2;
    mat.polygonOffsetUnits = -2;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    return mesh;
  }
  function ringAt(mesh, x, z, r, w, lift = 0.35) {
    const P = mesh.geometry.attributes.position;
    for (let i = 0; i <= SEG; i++) {
      const t = (i / SEG) * Math.PI * 2,
        c = Math.cos(t),
        s = Math.sin(t);
      for (let j = 0; j < 2; j++) {
        const rr = r + (j ? w : -w),
          px = x + c * rr,
          pz = z + s * rr;
        P.setXYZ(i * 2 + j, px, E.groundAt(px, pz) + lift, pz);
      }
    }
    P.needsUpdate = true;
  }
  function clearProps() {
    if (!props.group) return;
    scene.remove(props.group);
    props.group.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    props.group = props.sock = props.reach = props.line = null;
  }
  function buildProps(leg) {
    clearProps();
    if (!N.view.plain) return;
    const g = (props.group = new THREE.Group()),
      { field } = leg,
      L = cfg.land;
    const rings = [
      [L.field, 0.8, 0xfff6dc, 0.5],
      [L.spot, 0.5, 0xffffff, 0.9]
    ];
    for (const [r, w, color, opacity] of rings) {
      const m = band(color, opacity);
      ringAt(m, field.x, field.z, r, w);
      g.add(m);
    }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 7, 8), new THREE.MeshLambertMaterial({ color: 0xf2efe6 }));
    pole.position.set(field.x + SOCK.x, field.y + 3.5, field.z + SOCK.z);
    g.add(pole);
    const sock = (props.sock = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 3.2, 10, 1, true),
      new THREE.MeshLambertMaterial({ color: 0xe8642a, side: THREE.DoubleSide })
    ));
    sock.geometry.rotateX(-Math.PI / 2).translate(0, 0, 1.6); // (it points along +z from the pole)
    sock.position.set(field.x + SOCK.x, field.y + 6.7, field.z + SOCK.z);
    g.add(sock);
    props.reach = band(0xffffff, 0.9);
    props.reach.material.fog = false;
    g.add(props.reach);
    const line = (props.line = new THREE.Line(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)),
      new THREE.LineBasicMaterial({ color: 0xfff1c9, transparent: true, opacity: 0.75, fog: false })
    ));
    line.frustumCulled = false;
    g.add(line);
    scene.add(g);
  }
  const _wind = { x: 0, z: 0, speed: 0 };
  function frameProps() {
    const leg = N.leg;
    if (!props.group || !leg) return;
    if (!N.view.plain) return clearProps();
    windHere(props.sock.position, _wind, false);
    props.sock.rotation.set(-0.35 + Math.min(0.3, _wind.speed * 0.1), Math.atan2(_wind.x, _wind.z), 0, 'YXZ');
    const ring = N.phase === 'fly' && !leg.reach.far && S.agl > 6;
    props.reach.visible = ring;
    if (ring) {
      ringAt(props.reach, leg.reach.x, leg.reach.z, 9, 1.1, 0.6);
      props.reach.material.color.setHex(leg.reaches ? 0xffd27a : 0xffffff);
    }
    // the line: to the place looked at while planning, to the place picked while gliding
    const to = N.phase === 'plan' ? leg.aim : N.phase === 'fly' ? leg.target : null;
    props.line.visible = !!to;
    if (to) {
      const P = props.line.geometry.attributes.position;
      P.setXYZ(0, S.pos.x, S.pos.y - 1.5, S.pos.z);
      P.setXYZ(1, to.x, to.kind === 'field' ? to.y + 3 : to.y, to.z);
      P.needsUpdate = true;
    }
  }
  N.on('legStart', ({ leg }) => buildProps(leg));
  N.on('frame', frameProps);
  N.on('phase', ({ to }) => {
    if (to === 'off') clearProps();
  });

  N.view = { plain: true, buildProps, clearProps, yaw: () => yaw, looking: () => looking };
})();
