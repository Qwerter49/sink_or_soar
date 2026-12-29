/* The base tube: the bar the pilot holds, from corner to corner of the control frame. The Alpha's is a straight round tube, and you can have one on any glider; the others have the bend of a real speed bar. Seen from
   above, on each side, from the corner to the middle:
     the end      straight and wide; the instrument and the VG cleat sit here
     the grip     slim, running forward and inward at about 36 degrees: here the hands hold it, the pocket between thumb and index finger at the
                  thumb rest at its inner end (hands.js)
     the shoulder slim, forward at about 16 degrees
     the middle   straight, wide again, about 14 cm ahead of the corners
   As it comes the Falcon has a round tube bent to that line, and the Sport 3 and the Litespeed RX a moulded wing section: round in front, thin at
   the back, wide at the ends and in the middle. Which of the three a glider has is picked in the workshop (config/glider-setup.js).

   This file gives the bar its line (point), its outline (section) and its shape on every graphics level (sweep). The hands (glider-model.js
   handAt), the instrument, the VG cleat and a snapped bar (crash-fx.js) follow the same line. Drawing only: the flying and the crash checks know nothing
   of it. The Arcade has its own glider and keeps a straight bar.
   A place on the bar is t: -1 the left corner, 0 the middle, 1 the right corner.
   To change: BEND (the line), WING (the outline of the wing section), BARS (the kinds of bar), HAND (where the hands hold it).
   Uses: config/glider-setup.js, render/glider-model.js (FRAME, rig), THREE (three.js r128, loaded from index.html).
   Used by: config/gliders.js (SW.baseTube.set), render/vario.js, vg-rope.js, crash-fx.js, render/ultra/craft.js, craft-frame.js, craft-max.js.
*/
'use strict';
SW.baseTube = (() => {
  /* The line, as [t, how far ahead of the corners, round], from the corner to the middle; the same for both sides. How far ahead is a part of the bar's
     length (about 1.4 m), so the angles are the same on every glider. The line is straight between two of these places and bends evenly over `round`
     (in t) on both sides of each. A larger `round` is a softer bend; two bends must not run into each other. */
  const BEND = [
    [1, 0],
    [0.635, 0, 0.03], // the end meets the grip
    [0.42, 0.077, 0.055], // the grip meets the shoulder
    [0.276, 0.097, 0.05], // the shoulder meets the middle
    [0, 0.097]
  ];
  const SOFT = 1.8; // a tube of metal can't be bent as sharply as carbon is moulded: its bends are this much longer

  /* The outline of the wing section: [t, m ahead of the line, m behind it]. In between it changes softly. The step at 0.45 is the thumb rest: a lip at the back
     of the bar. A hand (9 cm) fits between it and the wide end. */
  const WING = [
    [0, 0.0205, 0.0475], // the middle, 68 mm wide
    [0.235, 0.0205, 0.0475],
    [0.293, 0.019, 0.0185],
    [0.405, 0.0185, 0.0175],
    [0.443, 0.018, 0.034], // the thumb rest
    [0.456, 0.0175, 0.033],
    [0.495, 0.017, 0.0165],
    [0.605, 0.017, 0.0165], // the grip, 34 mm
    [0.66, 0.0355, 0.037],
    [1, 0.0355, 0.037] // the end, 73 mm
  ];
  const HIGH = 0.0122; // m: half the wing section's height
  const FAR = 0.006; // m: High, Low and phones draw a bar this much thicker all round than it is, so that it still shows from the chase cam

  /* round: a tube, half its thickness (m). carbon: a moulded wing section. hand: half the depth and half the height (m) of what the hands close round,
     with the wrap of a round tube. straight: without the bends. grip: from where to where a round tube is wrapped for the hands (t). pads: foam
     round the uprights, from .. to (0 the top, 1 the corner; Ultra and Max). */
  const GRIP = [0.436, 0.604],
    BARS = {
      straight: { round: 0.0145, straight: true, hand: [0.0175, 0.0175], grip: GRIP },
      speed: { round: 0.0145, hand: [0.0175, 0.0175], grip: GRIP },
      aero: { carbon: true, hand: [0.0168, 0.0122] },
      alpha: { round: 0.0145, straight: true, hand: [0.0225, 0.0225], grip: GRIP, pads: [0.3, 0.8] }
    },
    kindFor = key => (key === 'alpha' ? key : SW.gliderSetup.now.bar);
  const REST = 0.45, // t of the thumb rest (WING)
    HAND = 0.515; // t of the middle of the pilot's hands: the pocket beside the index finger, 5 cm farther in, then lies round the thumb rest

  const X = {
    key: '', // the glider
    id: '', // the glider and its kind of bar: whoever keeps something that was built on this bar keeps it by this name
    bar: BARS.speed,
    geo: null,
    HAND,
    REST,
    FAR,
    point,
    along,
    section,
    width,
    thick,
    rows,
    sweep,
    set,
    piece,
    as,
    plainOf
  };
  const made = {}; // id -> its plain bar

  /* ---------- The line ---------- */
  // How far the bar reaches ahead of the corners at t (a part of its length).
  function ahead(t, soft) {
    if (X.bar.straight) return 0;
    t = Math.abs(t);
    let i = 1;
    while (i < BEND.length - 1 && t < BEND[i][0]) i++; // t lies between the places i - 1 and i
    const slope = k => (BEND[k][1] - BEND[k - 1][1]) / (BEND[k][0] - BEND[k - 1][0]);
    let a = BEND[i][1] + slope(i) * (t - BEND[i][0]);
    // near a bend: a parabola that leaves both straight lines without a kink
    for (const k of [i - 1, i]) {
      if (k < 1 || k > BEND.length - 2) continue;
      const r = BEND[k][2] * soft,
        off = r - Math.abs(t - BEND[k][0]);
      if (off > 0) a += ((slope(k) - slope(k + 1)) * off * off) / (4 * r);
    }
    return a;
  }
  // The place on the line at t, in the frame of rig (which is scaled to each glider, so real metres are divided by its scale).
  function point(t, out) {
    const long = (FRAME.BR.x - FRAME.BL.x) * rig.scale.x;
    out.lerpVectors(FRAME.BL, FRAME.BR, (t + 1) / 2);
    out.z -= (ahead(t, X.bar.round ? SOFT : 1) * long) / rig.scale.z;
    return out;
  }
  // Which way the bar runs at t, toward the right corner, in the glider's own frame (a unit vector).
  const _a = new V3();
  function along(t, out) {
    point(t - 0.004, _a);
    return point(t + 0.004, out)
      .sub(_a)
      .multiply(rig.scale)
      .normalize();
  }

  /* ---------- The outline ---------- */
  // How wide the bar is at t: [m ahead of the line, m behind it].
  const _w = [0, 0];
  function width(t) {
    if (X.bar.round) return _w.fill(X.bar.round);
    t = Math.abs(t);
    let i = 1;
    while (i < WING.length - 1 && t > WING[i][0]) i++;
    const [t0, f0, b0] = WING[i - 1],
      [t1, f1, b1] = WING[i],
      k = U.smooth(t0, t1, t);
    _w[0] = lerp(f0, f1, k);
    _w[1] = lerp(b0, b1, k);
    return _w;
  }
  /* The bar's outline at t, at the angle a round it (0 the front, a quarter turn the top): o[0] m ahead of the line, o[1] m above it.
     more: m added all round (a sleeve, a clamp, or the thicker bar of High). */
  function section(t, a, o, more = 0) {
    const c = Math.cos(a),
      s = Math.sin(a),
      r = X.bar.round;
    if (r) {
      o[0] = (r + more) * c;
      o[1] = (r + more) * s;
      return;
    }
    const [front, back] = width(t),
      half = (front + back) / 2,
      // where it is wide it is a wing: thickest a third of the way back, thin behind. Where it is slim: an oval
      wing = U.smooth(0.018, 0.032, half),
      q = (1 - c) / 2, // 0 the front edge .. 1 the back edge
      foil = 2.969 * Math.sqrt(q) - 1.26 * q - 3.516 * q * q + 2.843 * q ** 3 - 1.036 * q ** 4, // (the NACA four-digit outline, its thickest place = 1)
      oval = Math.abs(s);
    o[0] = (front - back) / 2 + (half + more) * c;
    o[1] = Math.sign(s) * (HIGH * lerp(oval, 0.72 * foil + 0.28 * oval, wing) + more * oval);
  }
  // Half the bar's height at t (m), over the line itself: what stands on it stands this much higher.
  const _o = [0, 0];
  function thick(t) {
    if (X.bar.round) return X.bar.round;
    const [front, back] = width(t),
      c = -(front - back) / (front + back); // (the angle at which the outline crosses the line)
    section(t, Math.acos(Math.max(-1, Math.min(1, c))), _o);
    return _o[1];
  }

  /* ---------- Its skin ---------- */
  /* The t of the rings that a skin from t = from to t = to is built in: close together where the bar bends or changes its width, far apart where it
     is straight. fine: how many rings for each step of the plain bar. */
  const RINGS = [0, 0.12, 0.235, 0.264, 0.293, 0.35, 0.405, 0.424, 0.443, 0.456, 0.475, 0.495, 0.55, 0.605, 0.624, 0.642, 0.66, 0.82, 1];
  function rows(from, to, fine = 1) {
    const all = [
        ...RINGS.slice(1)
          .reverse()
          .map(t => -t),
        ...RINGS
      ],
      list = [from];
    for (let i = 1; i < all.length; i++)
      for (let k = 1; k <= fine; k++) {
        const t = lerp(all[i - 1], all[i], k / fine);
        if (t > from + 0.002 && t < to - 0.002) list.push(t);
      }
    list.push(to);
    return list;
  }
  /* A skin along the bar over the rings at `list` (rows, above), closed at both ends. outline(t, a, out) gives its outline there, as section does.
     seg: corners in a ring. uv: metres along and around. */
  function sweep(list, outline, seg = 8) {
    const pos = [],
      uv = [],
      idx = [],
      ring = seg + 1,
      steps = list.length - 1,
      S = rig.scale,
      P = new V3(),
      A = new V3(),
      B = new V3(),
      front = new V3(),
      up = new V3(),
      o = [0, 0];
    let far = 0;
    const last = new V3();
    for (let j = 0; j <= steps; j++) {
      const t = list[j];
      point(t, P).multiply(S);
      along(t, B);
      front.crossVectors(UP, B).normalize();
      up.crossVectors(B, front);
      if (j) far += P.distanceTo(last);
      last.copy(P);
      let around = 0,
        y0 = 0,
        z0 = 0;
      for (let i = 0; i <= seg; i++) {
        outline(t, ((i % seg) / seg) * Math.PI * 2, o);
        if (i) around += Math.hypot(o[0] - z0, o[1] - y0);
        [z0, y0] = o;
        A.copy(P).addScaledVector(front, o[0]).addScaledVector(up, o[1]).divide(S);
        pos.push(A.x, A.y, A.z);
        uv.push(far, around);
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
      point(list[row], P);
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
  // As High, Low and phones draw it.
  const plain = (t, a, o) => section(t, a, o, FAR);

  const name = (key, kind) => `${key} ${kind}`;
  function take(key) {
    const kind = kindFor(key);
    X.key = key;
    X.id = name(key, kind);
    X.bar = BARS[kind];
  }
  const plainNow = () => made[X.id] || (made[X.id] = sweep(rows(-1, 1), plain, 10));
  // The glider or its bar changed (applyGlider, after it sized the rig): the bar, and where and how the hands go on it.
  function set(key) {
    take(key);
    X.geo = plainNow();
    FRAME.base.geometry = X.geo;
    const P = point(HAND, new V3()),
      way = along(HAND, new V3());
    FRAME.hold = HAND;
    FRAME.grip.set(0, (P.y - FRAME.BR.y) * rig.scale.y, (P.z - FRAME.BR.z) * rig.scale.z);
    FRAME.gripTurn = Math.atan2(-way.z, way.x);
  }
  /* Runs fn as if glider `key` were flown, for a glider that stands beside yours (src/render/parked-gliders.js). The rig has to have that glider's size
     (SW.rivals.onRig), and its setup has to be on (SW.gliderSetup.as). plainOf: that glider's bar as High, Low and phones draw it. */
  function as(key, fn) {
    const was = X.key;
    const { id, bar } = X;
    take(key);
    try {
      return fn();
    } finally {
      Object.assign(X, { key: was, id, bar });
    }
  }
  function plainOf(key) {
    return as(key, plainNow);
  }
  // A broken-off part of the bar as it is drawn now (Ultra keeps its own outline in userData.section).
  function piece(from, to) {
    return new THREE.Mesh(sweep(rows(from, to), FRAME.base.userData.section || plain, 12), FRAME.base.material);
  }

  FRAME.base.position.set(0, 0, 0); // (its shape is in the rig's own frame, not along a rod)
  FRAME.base.quaternion.set(0, 0, 0, 1);
  set('falcon');
  return X;
})();
