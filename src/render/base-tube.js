/* The base tube: the bar the pilot holds, from corner to corner of the control frame. Each glider has its own (BARS): straight on the Falcon,
   a little bent on the Sport 3, and on the Litespeed RX the curved speed bar of a topless race glider, whose middle reaches ahead of
   the corners. This file gives the bar its line and its plain shape on every graphics level; the hands (glider-model.js poseArm) and a
   snapped bar (crash-fx.js) follow the same line, and Ultra lays its finer bar along it (render/ultra/craft.js). Drawing only: the flying,
   the crash checks and the helmet cam know nothing of it. The Arcade does not load it and keeps its straight bar.
   A place on the bar is t: -1 the left corner, 0 the middle, 1 the right corner.
   To change: BARS.
   Uses: render/glider-model.js (FRAME, rig), THREE (three.js r128, loaded from index.html).
   Used by: config/gliders.js (SW.baseTube.set), render/crash-fx.js, render/ultra/craft.js.
*/
'use strict';
SW.baseTube = (() => {
  /* bow: how far the middle reaches ahead of the corners (m); drop: how far it hangs under them (m); pow: how the bend is spread, 2 = evenly,
     more = a flatter middle and more bend toward the corners; half: half its depth (front to back) and half its height, as High, Low and
     phones draw it (m; thicker than a real one, so that it still shows from the chase cam). */
  const BARS = {
    falcon: { bow: 0, drop: 0, pow: 2, half: [0.032, 0.032] },
    sport: { bow: 0.055, drop: 0, pow: 2, half: [0.032, 0.032] },
    rx: { bow: 0.15, drop: 0.03, pow: 2.5, half: [0.046, 0.026] }
  };
  const HAND = 0.56; // t of the pilot's hands (0.42 of the 0.75 m from the middle to a corner: poseArm)
  const X = { key: '', bar: BARS.falcon, geo: null, point, sweep, set, piece };
  const made = {}; // glider -> its plain bar

  // The bar's centre line at t, in the frame of rig (which is scaled to each glider, so real metres are divided by its scale).
  function point(t, out) {
    const { bow, drop, pow } = X.bar,
      k = 1 - Math.pow(Math.abs(t), pow);
    out.lerpVectors(FRAME.BL, FRAME.BR, (t + 1) / 2);
    out.y -= (drop * k) / rig.scale.y;
    out.z -= (bow * k) / rig.scale.z;
    return out;
  }
  /* A skin along the bar from t = from to t = to, closed at both ends. section(t, a, out) gives its outline there: a is the angle round it
     (0 the front, a quarter turn the top), out[0] how far ahead of the centre line, out[1] how far above it (m). uv: metres along and around. */
  function sweep(from, to, section, steps = 12, seg = 8) {
    const pos = [],
      uv = [],
      idx = [],
      ring = seg + 1,
      S = rig.scale,
      P = new V3(),
      A = new V3(),
      B = new V3(),
      ahead = new V3(),
      up = new V3(),
      o = [0, 0];
    let along = 0;
    const last = new V3();
    for (let j = 0; j <= steps; j++) {
      const t = lerp(from, to, j / steps);
      point(t, P).multiply(S);
      point(t - 0.01, A).multiply(S);
      point(t + 0.01, B)
        .multiply(S)
        .sub(A)
        .normalize(); // B: the direction of the bar, toward +x
      ahead.crossVectors(UP, B).normalize();
      up.crossVectors(B, ahead);
      if (j) along += P.distanceTo(last);
      last.copy(P);
      let around = 0,
        y0 = 0,
        z0 = 0;
      for (let i = 0; i <= seg; i++) {
        section(t, ((i % seg) / seg) * Math.PI * 2, o);
        if (i) around += Math.hypot(o[0] - z0, o[1] - y0);
        [z0, y0] = o;
        A.copy(P).addScaledVector(ahead, o[0]).addScaledVector(up, o[1]).divide(S);
        pos.push(A.x, A.y, A.z);
        uv.push(along, around);
        if (j < steps && i < seg) {
          const q = j * ring + i;
          idx.push(q, q + 1, q + ring, q + 1, q + ring + 1, q + ring);
        }
      }
    }
    const g = new THREE.BufferGeometry(),
      sides = pos.length / 3;
    // the ends: the first and last ring once more, so that their edges stay sharp
    for (const [row, turn] of [
      [0, 1],
      [steps, 0]
    ]) {
      const c = pos.length / 3;
      point(row ? to : from, P);
      pos.push(P.x, P.y, P.z);
      uv.push(0, 0);
      for (let i = 0; i <= seg; i++) {
        const q = (row * ring + i) * 3;
        pos.push(pos[q], pos[q + 1], pos[q + 2]);
        uv.push(0, 0);
        if (i < seg) idx.push(c, c + 1 + i + turn, c + 2 + i - turn);
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // where a ring closes, both ends get one normal: no seam
    const N = g.attributes.normal;
    for (let a = 0; a < sides; a += ring) {
      const b = a + seg;
      A.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize();
      N.setXYZ(a, A.x, A.y, A.z);
      N.setXYZ(b, A.x, A.y, A.z);
    }
    return g;
  }
  const plain = (t, a, o) => {
    o[0] = X.bar.half[0] * Math.cos(a);
    o[1] = X.bar.half[1] * Math.sin(a);
  };

  // The glider changed (applyGlider, after it sized the rig): its bar, and where the hands go on it.
  function set(key) {
    X.key = key;
    X.bar = BARS[key] || BARS.falcon;
    X.geo = made[key] || (made[key] = sweep(-1, 1, plain));
    FRAME.base.geometry = X.geo;
    const P = point(HAND, new V3()),
      Q = point(HAND + 0.02, new V3());
    FRAME.grip.set(0, (P.y - FRAME.BR.y) * rig.scale.y, (P.z - FRAME.BR.z) * rig.scale.z);
    FRAME.gripTurn = Math.atan2((P.z - Q.z) * rig.scale.z, (Q.x - P.x) * rig.scale.x);
  }
  // A broken-off part of the bar as it is drawn now (Ultra keeps its own outline in userData.section).
  function piece(from, to) {
    return new THREE.Mesh(sweep(from, to, FRAME.base.userData.section || plain, 8, 12), FRAME.base.material);
  }

  FRAME.base.position.set(0, 0, 0); // (its shape is in the rig's own frame, not along a rod)
  FRAME.base.quaternion.set(0, 0, 0, 1);
  set('');
  return X;
})();
