/* The VG rope on the right of the base tube (gliders with variable geometry: Sport 3 and Litespeed RX).
   On a real one the cord comes down the front of the right upright, round a pulley at the corner, and through a jam cleat near the end of the base tube; the pilot
   pulls it across the bar and what has come through hangs free behind the cleat. So here: the more VG is on, the longer the loose end
   (src/sim/vg.js vgS.v). It is marked as Wills Wing marks theirs: one band comes out of the cleat at a quarter, two at half, three at three
   quarters, a long one at full (docs/VARIO.md has the sources).

   The loose end is a chain of N points held at even distances. Each step every point gets the pull of gravity, the g of a turn, and the drag of the air
   on a thin rope: much across it, little along it. In flight that lays it back and a little down, in still air it hangs, and it lashes about in
   gusts. Drawing only: nothing here touches the flying.

   From the cleat it lies slantwise over the top of the bar to its back edge, and hangs from there.

   To change: ROPE (m, kg/m), where the cleat sits in PLACE (0 the middle of the bar .. 1 the corner), LIP, colours in COLOR.
   Uses: app/shared.js, render/glider-model.js (FRAME, glider, rig, scene), render/base-tube.js, sim/vg.js (vgS, vgOn), sim/flight-state.js (S),
     sim/wind.js, app/run-state.js (state), THREE. Ultra and Max: SW.ultra.surface.
   Used by: app/main-loop.js (frame), render/ultra/craft-frame.js (PLACE, line: Max builds its own cleat and pulley).
*/
'use strict';
SW.vgRope = (() => {
  const ROPE = {
      loose: 0.3, // m past the cleat with the VG off
      pull: 1.35, // m more at full VG
      r: 0.003, // m: half its thickness
      heavy: 0.022, // kg/m
      knot: 0.003, // kg: the knot at the end
      across: 1.15, // drag coefficients: across the rope and along it
      along: 0.05,
      gust: 0.06 // how much of the airspeed the eddies behind the bar add from side to side
    },
    PLACE = { cleat: 0.885, pulley: 0.965, up: 0.42 }, // on the bar; up: m of cord shown on the upright
    LIP = 0.1, // m of rope from the cleat, slantwise over the bar, to its back edge, where it hangs down
    COLOR = { rope: 0xf0b91e, mark: 0x15171a, knot: 0xd0392b, block: 0x1d2024 }, // 0xrrggbb
    N = 18, // points
    STEP = 1 / 180, // s
    AIR = 1.1; // kg/m3
  const BANDS = [
    // [VG share at which it comes out, m of band, how many]
    [0.25, 0.028, 1],
    [0.5, 0.028, 2],
    [0.75, 0.028, 3],
    [1, 0.11, 1]
  ];
  const X = { frame, line, PLACE, ROPE, points: [], length: 0, hung: false };
  for (let i = 0; i < N; i++) X.points.push({ p: new V3(), v: new V3(), was: new V3() }); // p: m from the cleat, along the world's axes

  /* ---------- Where the cord runs ----------
     In the glider's own frame, real metres: down the front of the right upright, round the pulley at the corner, along the bar to the cleat.
     Returns { up, pulley, cleat, inward (along the bar to the middle), over (m the cleat stands over the middle of the bar), lip (where the rope
     leaves the bar, from the cleat), bar: the bar as the rope meets it, seen from the cleat: { front, back: m to its edges, top: m up to its top } }. */
  let fixed = null;
  function line() {
    const slim = !!(SW.ultra && SW.ultra.on), // (Ultra's uprights are half as thick)
      key = SW.baseTube.id + slim;
    if (fixed && fixed.key === key) return fixed;
    const at = t => SW.baseTube.point(t, new V3()).multiply(rig.scale),
      A = FRAME.A.clone().multiply(rig.scale),
      C = FRAME.BR.clone().multiply(rig.scale),
      upright = A.sub(C).normalize(),
      over = 0.026,
      more = ROPE.r + (slim ? 0 : SW.baseTube.FAR),
      [front, back] = SW.baseTube.width(PLACE.cleat),
      pulley = at(PLACE.pulley).add(new V3(0, over, 0)),
      cleat = at(PLACE.cleat).add(new V3(0, over, 0)),
      inward = at(PLACE.cleat - 0.03)
        .sub(at(PLACE.cleat))
        .normalize(),
      bar = { front: front + more, back: back + more, top: SW.baseTube.thick(PLACE.cleat) + more - over };
    return (fixed = {
      key,
      over,
      bar,
      lip: inward
        .clone()
        .multiplyScalar(Math.sqrt(LIP ** 2 - bar.back ** 2 - bar.top ** 2))
        .add(new V3(0, bar.top, bar.back)),
      up: C.addScaledVector(upright, PLACE.up).add(new V3(0, 0, slim ? -0.033 : -0.052)),
      pulley,
      cleat,
      inward
    });
  }

  /* ---------- The fixed part, under Max ----------
     Cord, pulley and cleat, hung from the base tube like the vario (so a broken bar takes them along). */
  const block = new THREE.MeshLambertMaterial({ color: lin(COLOR.block) }),
    cord = new THREE.MeshLambertMaterial({ color: lin(COLOR.rope) }),
    fitted = { root: new THREE.Group(), key: '' };
  fitted.root.userData.apart = true; // (Ultra leaves it alone: craft.js)
  FRAME.base.add(fitted.root);
  function fit() {
    const L = line();
    if (fitted.key === L.key) return;
    fitted.key = L.key;
    for (const o of fitted.root.children.splice(0)) o.geometry.dispose();
    const add = (geo, m) => {
      const o = new THREE.Mesh(geo.scale(1 / rig.scale.x, 1 / rig.scale.y, 1 / rig.scale.z), m);
      o.userData.plain = m;
      o.castShadow = true;
      fitted.root.add(o);
    };
    const path = new THREE.CatmullRomCurve3(
      [L.up, L.pulley.clone().lerp(L.up, 0.12), L.pulley, L.cleat.clone().lerp(L.pulley, 0.6), L.cleat],
      false,
      'centripetal'
    );
    add(new THREE.TubeGeometry(path, 28, ROPE.r, 7), cord);
    add(new THREE.CylinderGeometry(0.013, 0.013, 0.011, 18).rotateX(Math.PI / 2).translate(...L.pulley.toArray()), block);
    const turn = new THREE.Matrix4().makeRotationFromQuaternion(new Q().setFromUnitVectors(new V3(-1, 0, 0), L.inward));
    for (const [w, h, d, y, z] of [
      [0.05, 0.012, 0.03, -0.012, 0], // the cleat: a base with two jaws, the rope between them
      [0.034, 0.016, 0.009, 0.002, 0.0095],
      [0.034, 0.016, 0.009, 0.002, -0.0095]
    ])
      add(
        new THREE.BoxGeometry(w, h, d)
          .translate(0, y, z)
          .applyMatrix4(turn)
          .translate(...L.cleat.toArray()),
        block
      );
  }

  /* ---------- How it flies ---------- */
  const _anchor = new V3(),
    _lip = new V3(),
    _air = new V3(),
    _rel = new V3(),
    _t = new V3(),
    _d = new V3(),
    _side = new V3(),
    _above = new V3(), // up off the bar, and back from it
    _behind = new V3(),
    _g = new V3(0, -G, 0),
    _acc = new V3(),
    _vel0 = new V3(),
    _pos0 = new V3(),
    gusty = {};
  let time = 0,
    owed = 0,
    calm = true;
  // The air as the glider meets it, m/s: into out.
  function flow(out, dt) {
    if (state === 'flying' || state === 'finished') return out.copy(S.vdir).multiplyScalar(-S.v);
    if (state === 'replay') {
      // the reel moves the glider itself: go by that
      out.subVectors(_pos0, glider.position).multiplyScalar(dt > 0 ? 1 / dt : 0);
      if (out.lengthSq() > 60 * 60) out.set(0, 0, 0);
      return out;
    }
    const W = wind.ground(glider.position.x, glider.position.y, glider.position.z, gusty);
    return out.set(W.x - (state === 'launch' ? S.vel.x : 0), 0, W.z - (state === 'launch' ? S.vel.z : 0));
  }
  function fly(dt) {
    const L = line(),
      P = X.points;
    X.length = ROPE.loose + ROPE.pull * vgS.v;
    const seg = X.length / (N - 1);
    flow(_air, dt);
    // the g of turns and pull-ups: how the glider's own speed changes, smoothed
    _acc.multiplyScalar(Math.exp(-dt / 0.12));
    if (state === 'flying' && dt > 0) {
      _d.subVectors(S.vel, _vel0).multiplyScalar(1 / dt);
      if (_d.lengthSq() < 3600) _acc.addScaledVector(_d, 1 - Math.exp(-dt / 0.12));
    }
    _vel0.copy(S.vel);
    _pos0.copy(glider.position);
    _lip.copy(L.lip).applyQuaternion(glider.quaternion);
    _side.set(1, 0, 0).transformDirection(glider.matrixWorld);
    _above.set(0, 1, 0).transformDirection(glider.matrixWorld);
    _behind.set(0, 0, 1).transformDirection(glider.matrixWorld);
    const drag = (0.5 * AIR * 2 * ROPE.r) / ROPE.heavy,
      floor = E.groundAt(_anchor.x, _anchor.z) + 0.03 - _anchor.y;
    if (!X.hung) {
      // new on the bar: from its edge straight out behind, or straight down in still air
      _t.copy(_air)
        .normalize()
        .multiplyScalar(_air.length() > 3 ? 1 : 0);
      _t.y -= _air.length() > 3 ? 0.4 : 1;
      _t.normalize();
      P.forEach((q, i) => {
        q.p.copy(_lip).multiplyScalar(Math.min(1, (seg * i) / LIP));
        q.p.addScaledVector(_t, Math.max(0, seg * i - LIP));
        q.v.set(0, 0, 0);
      });
      X.hung = true;
    }
    owed = Math.min(owed + dt, 0.05);
    for (; owed >= STEP; owed -= STEP) {
      time += STEP;
      const V = _air.length();
      for (let i = 1; i < N; i++) {
        const q = P[i];
        q.was.copy(q.p);
        // the air against this piece: across it (less its own speed), and along it
        _t.subVectors(q.p, P[i - 1].p).normalize();
        _rel.copy(_air).sub(q.v);
        const s = i / N,
          eddy = V * ROPE.gust * (0.35 + 0.65 * s);
        _rel.addScaledVector(_side, eddy * (Math.sin(time * 17.3 - 7 * s) + 0.7 * Math.sin(time * 29.1 - 11 * s + 1.7)));
        _rel.y += 0.6 * eddy * (Math.sin(time * 13.7 - 6 * s + 0.6) + 0.6 * Math.sin(time * 23.9 - 9 * s));
        const along = _rel.dot(_t);
        _d.copy(_rel).addScaledVector(_t, -along);
        const heavy = i === N - 1 ? 1 + ROPE.knot / (ROPE.heavy * seg) : 1;
        q.v.addScaledVector(_d, Math.min(0.9, (drag * ROPE.across * _d.length() * STEP) / heavy));
        q.v.addScaledVector(_t, (drag * Math.PI * ROPE.along * Math.abs(along) * along * STEP) / heavy);
        q.v.addScaledVector(_g, STEP).addScaledVector(_acc, -STEP);
        q.p.addScaledVector(q.v, STEP);
      }
      // hold the distances; what lies on the bar is drawn toward its place there
      for (let k = 0; k < 7; k++) {
        P[0].p.set(0, 0, 0);
        for (let i = 1; seg * i <= LIP; i++) P[i].p.lerp(_d.copy(_lip).multiplyScalar((seg * i) / LIP), 0.12);
        for (let i = 1; i < N; i++) {
          _d.subVectors(P[i].p, P[i - 1].p);
          const l = _d.length() || 1e-6;
          _d.multiplyScalar((l - seg) / l);
          if (i === 1) P[1].p.sub(_d);
          else {
            P[i].p.addScaledVector(_d, -0.5);
            P[i - 1].p.addScaledVector(_d, 0.5);
          }
        }
        // a rope does not fold sharply: points two apart keep most of their distance
        for (let i = 2; i < N; i++) {
          _d.subVectors(P[i].p, P[i - 2].p);
          const l = _d.length() || 1e-6,
            least = 1.95 * seg; // (at most 26 degrees from one piece to the next)
          if (l < least) P[i].p.addScaledVector(_d, (0.5 * (least - l)) / l);
        }
      }
      // it does not go through the bar: up to its edge the rope lies on top, and what hangs there stays behind it
      for (let i = 1; i < N; i++) {
        const p = P[i].p,
          into = L.bar.top - p.dot(_above), // m below its top
          ahead = L.bar.back - p.dot(_behind); // m ahead of its back edge
        if (into <= 0 || ahead <= 0) continue;
        if (seg * i <= LIP) p.addScaledVector(_above, into);
        else if (into < 0.045 && ahead < L.bar.front + L.bar.back) p.addScaledVector(_behind, ahead);
      }
      for (let i = 1; i < N; i++) {
        const q = P[i];
        if (q.p.y < floor) q.p.y = floor;
        q.v.subVectors(q.p, q.was).multiplyScalar(0.998 / STEP);
      }
    }
  }

  /* ---------- Drawing it ----------
     A tube through the points: RINGS rings of SIDES corners, smoothed between the points, moved every frame. */
  const RINGS = 120, // (at full length one every 14 mm: enough for the bands)
    SIDES = 6,
    pos = new Float32Array((RINGS + 1) * SIDES * 3),
    nor = new Float32Array(pos.length),
    col = new Float32Array(pos.length),
    geo = new THREE.BufferGeometry(),
    idx = [];
  for (let j = 0; j < RINGS; j++)
    for (let i = 0; i < SIDES; i++) {
      const a = j * SIDES + i,
        b = j * SIDES + ((i + 1) % SIDES);
      idx.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  const plain = new THREE.MeshLambertMaterial({ vertexColors: true }),
    knotMat = new THREE.MeshLambertMaterial({ color: lin(COLOR.knot) }),
    tube = new THREE.Mesh(geo, plain),
    knot = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 12, 9), knotMat);
  tube.frustumCulled = false;
  tube.castShadow = true;
  tube.add(knot);
  tube.visible = false;
  scene.add(tube);
  const cRope = lin(COLOR.rope),
    cMark = lin(COLOR.mark);
  // Is a band of the marks at m metres from the loose end? (The rope runs through the cleat, so the bands keep their place on it.)
  function marked(fromEnd) {
    for (const [share, wide, count] of BANDS)
      for (let i = 0; i < count; i++) {
        const at = ROPE.loose + ROPE.pull * share - 0.02 - i * wide * 1.9; // (just out of the cleat at that share)
        if (fromEnd < at && fromEnd > at - wide) return true;
      }
    return false;
  }
  const _a = new V3(),
    _b = new V3(),
    _c = new V3(),
    _n = new V3(),
    _m = new V3(),
    _dir = new V3();
  // The smooth line through the points (Catmull-Rom) at s, 0 the cleat .. 1 the end.
  const between = (p0, p1, p2, p3, t) =>
    0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  function along(s, out) {
    const P = X.points,
      f = s * (N - 1),
      i = Math.min(N - 2, f | 0),
      t = f - i,
      p0 = P[Math.max(0, i - 1)].p,
      p1 = P[i].p,
      p2 = P[i + 1].p,
      p3 = P[Math.min(N - 1, i + 2)].p;
    return out.set(between(p0.x, p1.x, p2.x, p3.x, t), between(p0.y, p1.y, p2.y, p3.y, t), between(p0.z, p1.z, p2.z, p3.z, t));
  }
  const COS = Array.from({ length: SIDES }, (_, i) => Math.cos((i / SIDES) * Math.PI * 2)),
    SIN = Array.from({ length: SIDES }, (_, i) => Math.sin((i / SIDES) * Math.PI * 2));
  // Asking for innerHeight makes the browser lay out the whole page first, so it is kept.
  let high = innerHeight;
  addEventListener('resize', () => (high = innerHeight));
  // Runs for 726 corners in every picture, so it makes no arrays or objects.
  function draw() {
    // From far off it is drawn a little thicker, or it would break up into dots.
    const away = camera.position.distanceTo(_anchor),
      pixel = (2 * Math.tan((camera.fov * DEG) / 2) * away) / Math.max(1, high),
      r = clamp(pixel * 0.7, ROPE.r, 0.011);
    _n.set(0.3, 1, 0.2);
    for (let j = 0; j <= RINGS; j++) {
      const s = j / RINGS;
      along(s, _a);
      along(Math.min(1, s + 0.01), _b).sub(along(Math.max(0, s - 0.01), _c));
      _dir.copy(_b).normalize();
      _n.addScaledVector(_dir, -_n.dot(_dir)).normalize(); // (carried along, so that the tube does not twist)
      _m.crossVectors(_dir, _n);
      const c = marked(X.length * (1 - s)) ? cMark : cRope;
      for (let i = 0; i < SIDES; i++) {
        const x = COS[i],
          y = SIN[i],
          o = (j * SIDES + i) * 3;
        nor[o] = _n.x * x + _m.x * y;
        nor[o + 1] = _n.y * x + _m.y * y;
        nor[o + 2] = _n.z * x + _m.z * y;
        pos[o] = _a.x + nor[o] * r;
        pos[o + 1] = _a.y + nor[o + 1] * r;
        pos[o + 2] = _a.z + nor[o + 2] * r;
        col[o] = c.r;
        col[o + 1] = c.g;
        col[o + 2] = c.b;
      }
    }
    for (const k of ['position', 'normal', 'color']) geo.attributes[k].needsUpdate = true;
    knot.position.copy(X.points[N - 1].p);
    knot.scale.setScalar(Math.max(1, Math.sqrt(r / ROPE.r)));
  }

  // Once a frame, when the glider is where it will be drawn. dt: s.
  function frame(dt) {
    const U_ = SW.ultra && SW.ultra.on ? SW.ultra : null,
      on = vgOn() && glider.visible && FRAME.base.visible && !['menu', 'loading', 'analysis', 'watch'].includes(state);
    tube.visible = on;
    fitted.root.visible = vgOn() && !(U_ && U_.max);
    if (!on) {
      X.hung = false;
      return;
    }
    fit();
    glider.updateMatrixWorld(true);
    _anchor.copy(line().cleat).applyMatrix4(glider.matrixWorld);
    if (camera.position.distanceToSquared(_anchor) > 90 * 90) {
      tube.visible = X.hung = false; // (too far to see)
      return;
    }
    if (calm !== !U_) {
      // Ultra came on or went off: its materials, or the plain ones
      calm = !U_;
      const look = m => (U_ ? U_.surface(m, 'fabric') : m);
      tube.material = look(plain);
      knot.material = look(knotMat);
      tube.receiveShadow = knot.receiveShadow = !!U_;
    }
    for (const o of fitted.root.children) o.material = U_ ? U_.surface(o.userData.plain, 'fabric') : o.userData.plain;
    if (state !== 'paused') fly(dt);
    tube.position.copy(_anchor);
    draw();
  }
  return X;
})();
