/* Max graphics: the pilot. A person of 1.80 m in a racing harness: helmet with a visor, flying suit, gloves with fingers round the bar, a pod
   with a parachute, zip and straps, boots. All modelled by formula (craft-shapes.js) once, the first time Max is on, and shared by every craft.

   The game's own pilot (render/glider-model.js, posed by pilot-pose.js) stays in charge of the pose: this file reads it and sets the bones of the
  detailed one to match. Both have the same lengths and the same frame.
   A pilot's own frame P: the middle between the shoulder joints; -z to the head, +z to the feet, +y the back, x to the right.

   The suit's folds are real shape: each is a crest from one place to another (pleat, foldsOf), so an elbow has its own and no two are alike.

   To change: BODY (lengths), the tables of rings (z, half width, half height toward the back, toward the belly, middle), `folds` in sleeve() and leg() (m). The hands: hands.js.
   Uses: render/ultra/core.js, craft-shapes.js, craft-gear.js, render/glider-model.js, hands.js, base-tube.js, util/util.js, THREE.
   Used by: render/ultra/craft.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    { Kit, curve, curves, stand } = X.shapes,
    { slot } = X.gear,
    { lerp, smooth, clamp: limit, vnoise } = SW.util,
    Vec = THREE.Vector3,
    M4 = THREE.Matrix4,
    TAU = Math.PI * 2;
  const BODY = {
    shoulder: 0.185, // m: from the middle to a shoulder joint
    upper: 0.3, // shoulder to elbow
    fore: 0.27, // elbow to wrist
    hip: 0.5, // shoulders to hips
    hipHalf: 0.085,
    thigh: 0.43,
    shin: 0.43,
    ankle: 0.085, // ankle to sole
    end: 1.51 // shoulders to the end of the pod
  };
  /* Bones (their number: BONES in craft-gear.js). An arm: the upper arm, three pieces of the elbow's curve, the forearm, the palm, the cuff; a leg: thigh, two of the knee, shin, foot. */
  const FIG = 0,
    HEAD = 1,
    NECK = 2,
    POD1 = 3,
    POD2 = 4,
    ARM = { 1: 5, [-1]: 12 },
    LEG = { 1: 19, [-1]: 24 },
    LOOP = 29,
    RISER = 30,
    PIECE = { 1: 31, [-1]: 31 + SW.hands.PIECES }; // of the hands: three of the fingers, three of the thumb (SW.hands.bend)
  const noise = (x, y) => vnoise(x + 40, y + 40); // -1 .. 1
  const ridge = x => 0.5 + 0.5 * Math.cos(x * TAU),
    fold = x => Math.pow(ridge(x), 1.7); // a narrower crest, as cloth folds

  /* ---------- Sleeves and trouser legs ----------
     Straight along +y from the joint (y = 0); u goes round, a quarter turn at +z: the inside of the bend.
     Cloth folds where the body under it pulls: every fold here is a crest of its own from one place to another, sharp on top with a hollow
     beside it, and fades out at both ends. A fold: [s, a, s, a, wide, high, bow]: where it starts and ends (s: m along the limb, a: turns
     round it, 0.25 the inside of the bend, may pass 1), half its width and its height (m), and how far its middle bows along the limb (m). */
  function pleat(folds, around, s, a) {
    // the height of the cloth at s, a (m); around: m once round the limb
    let h = 0;
    for (const [s0, a0, s1, a1, wide, high, bow] of folds) {
      const da = (a1 - a0) * around,
        ds = s1 - s0,
        L2 = da * da + ds * ds,
        L = Math.sqrt(L2),
        mid = (a0 + a1) / 2;
      let q = a - mid;
      q -= Math.round(q); // (the shorter way round)
      const x = (q + mid - a0) * around,
        t = limit((x * da + (s - s0) * ds) / L2, 0, 1),
        off = (s - s0) * (da / L) - x * (ds / L) - (bow || 0) * 4 * t * (1 - t);
      if (Math.abs(off) > wide * 5) continue;
      const ends = smooth(0, 0.35, t) * (1 - smooth(0.6, 1, t)),
        past = Math.hypot(x - da * t, s - s0 - ds * t) - Math.abs(off), // (beyond its ends)
        k = off / wide;
      if (past > wide) continue;
      h += high * ends * (Math.exp(-(Math.abs(k) ** 1.5)) - 0.42 * Math.exp(-(((Math.abs(k) - 2.1) / 0.9) ** 2)));
    }
    return h;
  }
  /* The folds of a limb bent at `bend`: slanting ones that wind down from the joint above, crescents pressed together inside the bend, slanting
     ones that cross below it, and loose ones where the cuff or the boot pushes the cloth up. rnd: the same numbers every time. */
  function foldsOf(rnd, { top, bend, end, wide, high, turn }) {
    const list = [],
      around = (x, y) => x + (y - x) * rnd();
    for (let i = 0; i < 7; i++) {
      const a = (i + 0.7 * rnd()) / 7,
        s = top + around(0, 0.3) * (bend - top);
      list.push([
        s,
        a,
        Math.min(bend - 0.015, s + around(0.45, 0.8) * (bend - top)),
        a + turn * around(0.16, 0.42),
        wide * around(0.7, 1.25),
        high * around(0.6, 1.15),
        around(-0.008, 0.008)
      ]);
    }
    for (let k = -2; k <= 2; k++) {
      // inside the bend: they run together at both sides of the joint
      const w = around(0.15, 0.24),
        s = bend + k * wide * 2.3 + around(-0.004, 0.004);
      list.push([
        bend + k * wide * 0.9,
        0.25 - w,
        bend + k * wide * 1.1,
        0.25 + around(0.15, 0.24),
        wide * 0.8,
        high * (1.25 - 0.2 * Math.abs(k)),
        s - bend - k * wide
      ]);
    }
    const low = end - bend;
    for (let i = 0; i < 7; i++) {
      const a = (i + 0.8 * rnd()) / 7,
        s = bend + around(0.06, 0.4) * low;
      list.push([
        s,
        a,
        s + around(0.25, 0.42) * low,
        a + (i % 3 ? turn : -turn) * around(0.12, 0.34),
        wide * around(0.6, 1.05),
        high * around(0.45, 0.95),
        around(-0.008, 0.008)
      ]);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i * 0.37 + 0.2 * rnd()) % 1,
        s = end - around(0.012, 0.022) * (1 + (i % 3) * 1.25);
      list.push([
        s,
        a,
        s + around(-0.012, 0.012),
        a + around(0.28, 0.5),
        wide * around(0.55, 0.8),
        high * around(0.7, 1.05),
        around(-0.006, 0.006)
      ]);
    }
    return list;
  }
  function limb(kit, { r, len, from, bend, soft, deep = 1, bones, folds, seg, steps, slot: what, seed = 0 }) {
    const R = curve(r),
      list = foldsOf(SW.util.makeRand(4100 + seed), folds),
      around = TAU * R(bend);
    let deepness = 0; // of the cloth at the point just made (-1 in a hollow .. 1 on a crest)
    kit.sheet(
      seg,
      steps,
      (u, v, out) => {
        const a = u * TAU,
          s = lerp(from, len, v),
          c = Math.cos(a),
          n = Math.sin(a),
          h = (pleat(list, around, s, u) + 0.0016 * noise(s * 14 + seed, c * 1.4 + n * 0.8 + 3)) * smooth(from + 0.05, from + 0.1, s),
          rr = R(s) + h;
        deepness = limit(h / 0.0035, -1, 1);
        out.set(rr * c, s, rr * n * deep);
      },
      {
        slot: what,
        turn: true,
        at: (u, v) => [u, lerp(from, len, v)],
        ao: (u, v) =>
          (0.84 + 0.16 * deepness) * (1 - 0.3 * Math.exp(-(((lerp(from, len, v) - bend) / soft) ** 2)) * (0.5 + 0.5 * Math.sin(u * TAU))),
        bone: (u, v) => bones(lerp(from, len, v))
      }
    );
  }
  // Which bones an arm or a leg follows at s along it: stops are the middles of the bones across the joint.
  const chain = (first, stops) => s => {
    if (s <= stops[0]) return first;
    for (let k = 1; k < stops.length; k++)
      if (s < stops[k]) return [first + k - 1, first + k, (s - stops[k - 1]) / (stops[k] - stops[k - 1])];
    return first + stops.length - 1;
  };
  const ELBOW = [BODY.upper - 0.062, BODY.upper - 0.024, BODY.upper, BODY.upper + 0.024, BODY.upper + 0.062], // m along the arm
    KNEE = [BODY.thigh - 0.07, BODY.thigh - 0.022, BODY.thigh + 0.022, BODY.thigh + 0.07];

  function sleeve(kit, sd, what = slot.suit) {
    limb(kit, {
      r: [
        [-0.06, 0.001],
        [-0.05, 0.034],
        [-0.025, 0.046],
        [0.02, 0.0625],
        [0.045, 0.067],
        [0.075, 0.0665],
        [0.12, 0.0635],
        [0.18, 0.059],
        [0.25, 0.0545],
        [0.3, 0.052],
        [0.36, 0.052],
        [0.43, 0.046],
        [0.47, 0.041],
        [0.5, 0.036],
        [0.52, 0.03]
      ],
      len: BODY.upper + BODY.fore - 0.05,
      from: -0.06,
      bend: BODY.upper,
      soft: 0.062,
      deep: 1.06,
      folds: { top: 0.03, bend: BODY.upper, end: 0.45, wide: 0.0095, high: 0.0085, turn: sd },
      seg: 44,
      steps: 92,
      slot: what,
      seed: sd * 3,
      bones: chain(ARM[sd], ELBOW)
    });
  }

  /* ---------- A gloved hand ----------
     Its joints, and how it lies on the bar and moves: render/hands.js, whose sticks (from joint to joint, a radius at both ends) are melted into one body here,
     in the resting grip. Its frame is the one there: the little finger at +x (left hand: at -x). The palm is one bone, three pieces of the fingers and
     three of the thumb follow it (SW.hands.bend). */
  const D_ = SW.hands.HAND.toElbow;
  // How far x, y, z is from the surface of a stick: negative inside. nearStick.t: how far along it, 0 .. 1
  function nearStick(x, y, z, { a, b }) {
    const bx = b.x - a.x,
      by = b.y - a.y,
      bz = b.z - a.z,
      t = limit(((x - a.x) * bx + (y - a.y) * by + (z - a.z) * bz) / (bx * bx + by * by + bz * bz), 0, 1);
    nearStick.t = t;
    return Math.hypot(x - a.x - bx * t, y - a.y - by * t, z - a.z - bz * t) - (a.r + (b.r - a.r) * t);
  }
  // form: SW.hands.now(), at rest; hz, hy: half the depth and height of what it holds (m)
  function handShape(sd, form, hz, hy) {
    const W = form.wrist,
      blend = (a, b, k) => {
        const h = Math.max(k - Math.abs(a - b), 0) / k;
        return Math.min(a, b) - h * h * k * 0.25;
      };
    return (X_, y, z) => {
      const x = X_ * sd;
      let fingers = 9,
        palm = 9,
        thumb = 9;
      for (const p of form.parts) {
        const d = nearStick(x, y, z, p),
          t = nearStick.t;
        if (p.finger) {
          // padding on the back of each piece of finger, and the glove's creases at the joints
          const pad =
            d < 0.004
              ? 0.0011 *
                smooth(0.12, 0.3, t) *
                (1 - smooth(0.7, 0.9, t)) *
                smooth(-0.002, 0.006, Math.hypot(y / (hy + 0.012), z / (hz + 0.012)) * 0.02 - 0.0205)
              : 0;
          fingers = blend(fingers, d - pad, 0.0035);
        } else if (p.palm) palm = blend(palm, d, 0.014);
        else if (p.thumb) thumb = blend(thumb, d, 0.006);
      }
      // the wrist: wider than it is thick, toward the elbow
      const qx = x - W.x,
        qy = y - W.y,
        qz = z - W.z,
        along = limit(qx * D_.x + qy * D_.y + qz * D_.z, -0.025, 0.05),
        wx = qx - D_.x * along,
        wy = qy - D_.y * along,
        wz = qz - D_.z * along,
        wrist = (Math.hypot(wx * 0.74, wy, wz) - 0.0225) * 0.92,
        back = blend(palm, wrist, 0.03);
      // the fingers and the thumb grow out of the palm, but not into each other: they move
      return Math.min(blend(back, fingers, 0.007), blend(back, thumb, 0.011));
    };
  }
  function hand(kit, sd, hz, hy) {
    const form = SW.hands.now();
    form.set();
    const f = handShape(sd, form, hz, hy),
      at = ARM[sd],
      piece = PIECE[sd],
      D = D_.clone(),
      W = form.wrist.clone(),
      rel = new Vec();
    D.x *= sd;
    W.x *= sd;
    // the nearest piece of the fingers, of the thumb and of the palm: { d: m off it, i: which piece of its chain, t: how far along that, list: its joints }
    const near = p => {
      const x = p.x * sd,
        none = { d: 9, i: 0, t: 0 },
        o = { finger: none, thumb: none, palm: none };
      for (const k of form.fingers) onChain(k, 'finger');
      onChain(form.thumb, 'thumb');
      for (const s of form.parts) if (s.palm) keep('palm', { d: nearStick(x, p.y, p.z, s), i: 0, t: nearStick.t });
      return o;
      function onChain(list, what) {
        for (let i = 0; i < 3; i++) keep(what, { d: nearStick(x, p.y, p.z, { a: list[i], b: list[i + 1] }), i, t: nearStick.t, list });
      }
      function keep(what, one) {
        if (one.d < o[what].d) o[what] = one;
      }
    };
    /* Which bones a point of the glove follows: the forearm's cuff beyond the wrist; the piece of finger or thumb it lies on, half and half at a joint; else
       the palm. */
    const BEND = 0.4; // the part of a piece at each end that shares its joint with the next one
    const onPiece = (first, { i, t }) => {
      if (t > 1 - BEND && i < 2) return [first + i, first + i + 1, 0.5 * smooth(1 - BEND, 1, t)];
      if (t < BEND && i > 0) return [first + i, first + i - 1, 0.5 * (1 - smooth(0, BEND, t))];
      return first + i;
    };
    const bone = p => {
      const k = smooth(-0.012, 0.03, rel.copy(p).sub(W).dot(D));
      if (k > 0) return [at + 5, at + 6, k];
      const { finger, thumb, palm } = near(p);
      if (thumb.d < finger.d && thumb.d < palm.d + 0.004) {
        if (thumb.i || thumb.t > 0.85) return onPiece(piece + 3, thumb);
        return [at + 5, piece + 3, smooth(0.1, 0.8, thumb.t) * smooth(-0.004, 0.004, palm.d - thumb.d)];
      }
      if (finger.d < palm.d && (finger.i || finger.t > 0.5)) return onPiece(piece, finger);
      if (finger.i) return at + 5;
      // round the knuckle: from the palm to the first piece
      const [a, b] = finger.list,
        past = ((p.y - a.y) * (b.y - a.y) + (p.z - a.z) * (b.z - a.z)) / Math.hypot(b.y - a.y, b.z - a.z);
      return [at + 5, piece, smooth(-0.008, 0.012, past) * smooth(-0.01, 0.002, palm.d - finger.d)];
    };
    // where a point is on the glove, for its seams (craft-gear.js, kind 12): across the hand in m, and along it from the knuckles
    const round = (y, z) => (Math.atan2(y / (hy + 0.013), -z / (hz + 0.013)) / Math.PI) * 180,
      A = form.fingers[1].map(j => round(j.y, j.z)), // deg round the bar: the knuckles, two joints, the tips
      K = [form.fingers[1][0].y, form.fingers[1][0].z],
      E_ = [form.wrist.y - K[0], form.wrist.z - K[1]],
      LL = E_[0] ** 2 + E_[1] ** 2;
    // The thumb has places of its own: 2 its root .. 3 its tip, and how far to the side of its middle line (m), 0.1 taken off
    const onThumb = (x, y, z, { list, i, t }) => {
      const a = list[i],
        b = list[i + 1],
        by = b.y - a.y,
        bz = b.z - a.z,
        bx = b.x - a.x,
        // the side: across the thumb, at right angles to the way out from the bar
        oy = a.y + by * t,
        oz = a.z + bz * t,
        sx = by * oz - bz * oy,
        sy = -bx * oz,
        sz = bx * oy,
        side = (x - a.x - bx * t) * sx + (y - oy) * sy + (z - oz) * sz;
      return [side / (Math.hypot(sx, sy, sz) || 1) - 0.1, 2 + (i + t) / 3];
    };
    const at_ = p => {
      const x = p.x * sd,
        { finger, thumb, palm } = near(p);
      if (thumb.d < 0.004 && thumb.d < finger.d && thumb.d < palm.d && thumb.i + thumb.t > 0.55) return onThumb(x, p.y, p.z, thumb);
      const w = ((p.y - K[0]) * E_[0] + (p.z - K[1]) * E_[1]) / LL,
        a = round(p.y, p.z),
        r = Math.hypot(p.y / (hy + 0.013), p.z / (hz + 0.013)); // (over 1.42: not a finger on the bar, the back of the hand)
      let y = Math.max(0, w);
      if (a < A[0] && a > A[3] - 25 && r < 1.42) {
        let i = 0;
        while (i < 2 && a < A[i + 1]) i++;
        y = -(i + (A[i] - a) / (A[i] - A[i + 1]));
      }
      return [x, y];
    };
    const inner = 0.082; // m: how far the hand reaches toward the middle of the bar, with its thumb
    kit.blob(f, [sd > 0 ? -inner : -0.068, -hy - 0.034, -hz - 0.034], [sd > 0 ? 0.068 : inner, 0.122, 0.132], 0.0046, {
      slot: slot.hand,
      bone,
      at: at_
    });
    // the cuff: a stiff gauntlet over the sleeve, a strap with a tab round the wrist
    const side = new Vec(1, 0, 0).addScaledVector(D, -D.x).normalize(),
      up = new Vec().crossVectors(D, side).normalize(),
      path = (from, to) => (v, out) => out.copy(W).addScaledVector(D, lerp(from, to, v)),
      upAt = (v, out) => out.copy(up),
      B = { bone: at + 6 };
    const cuff = curve([
      [0, 0.0265],
      [0.12, 0.0295],
      [0.3, 0.033],
      [0.6, 0.0415],
      [0.9, 0.0465],
      [0.96, 0.0475],
      [1, 0.045]
    ]);
    kit.sweep(
      path(0.006, 0.095),
      upAt,
      (u, t, xy) => {
        const a = u * TAU,
          r = cuff(t) + 0.0011 * noise(Math.cos(a) * 2 + t * 6, Math.sin(a) * 2) * smooth(0.1, 0.4, t);
        xy[0] = Math.cos(a) * r * lerp(1.22, 1.04, t);
        xy[1] = Math.sin(a) * r;
      },
      { seg: 36, steps: 22, slot: slot.glove, round: 0.27, long: 0.09, ...B }
    );
    kit.sweep(
      path(0.095, 0.0955),
      upAt,
      (u, t, xy) => {
        const r = lerp(0.0448, 0.038, t);
        xy[0] = Math.cos(u * TAU) * r * 1.04;
        xy[1] = Math.sin(u * TAU) * r;
      },
      { seg: 36, steps: 2, slot: slot.black, ao: 0.4, ...B }
    );
    const ring = (from, to, thick, what, u0 = 0, u1 = 1, lift = 0) =>
      kit.sweep(
        path(from, to),
        upAt,
        (u, t, xy) => {
          const a = lerp(u0, u1, u) * TAU,
            k = (from + (to - from) * t - 0.006) / 0.089,
            r = cuff(k) + thick * Math.pow(Math.max(0, 1 - (2 * t - 1) ** 6), 0.4) + lift - 0.0006;
          xy[0] = Math.cos(a) * r * lerp(1.22, 1.04, k);
          xy[1] = Math.sin(a) * r;
        },
        { seg: 36, steps: 8, slot: what, round: 0.24, long: Math.abs(to - from), ...B }
      );
    ring(0.014, 0.04, 0.0026, slot.webbing);
    ring(0.0165, 0.0375, 0.0022, slot.accent, 0.13, 0.3, 0.0022);
  }

  /* ---------- Helmet ----------
     In the head's own frame: the face to -z, the crown to +y. A racing shell: full face, drawn out to the back. */
  const head = new Vec();
  function shell(d, out, lift = 0) {
    // d: a direction; out: the shell's place there; lift: m outside it
    const { x, y, z } = d,
      back = Math.max(0, z),
      front = Math.max(0, -z),
      jaw = smooth(-0.02, -0.5, y) * smooth(0.1, 0.75, front),
      brow = Math.exp(-(((y - 0.42) / 0.07) ** 2)) * smooth(0.35, 0.8, front),
      tail = smooth(0.25, 0.95, back) * Math.exp(-(((y - 0.12) / 0.42) ** 2));
    const k = Math.pow(Math.pow(Math.abs(x), 2.25) + Math.pow(Math.abs(y), 2.25) + Math.pow(Math.abs(z), 2.25), -1 / 2.25);
    let px = x * k * 0.121 * (1 - 0.1 * jaw) * (1 - 0.22 * tail),
      py = y * k * (y > 0 ? 0.13 : 0.142),
      pz = z * k * (z > 0 ? 0.158 + 0.035 * tail : 0.143 + 0.018 * jaw + 0.005 * brow);
    // cheeks: a shallow hollow behind the jaw
    px *= 1 - 0.05 * Math.exp(-(((y + 0.3) / 0.16) ** 2) - ((z - 0.25) / 0.3) ** 2);
    // the opening below, higher at the nape
    const low = -0.118 + 0.3 * Math.max(0, pz) - 0.05 * Math.max(0, -pz - 0.08);
    if (py < low) {
      const t = limit((low - py) / 0.03, 0, 1);
      py = low + 0.016 * t;
      px *= 1 - 0.1 * t;
      pz *= 1 - 0.1 * t;
    }
    const L = Math.hypot(px, py, pz);
    return out.set(px, py, pz).multiplyScalar((L + lift) / L);
  }
  // Compass direction az (0 the face, + to the right) and height el (rad) as a direction.
  const look = (az, el, out) => out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  const lowEdge = az => {
    // where the shell ends below, as a height el
    let a = -1.5,
      b = 0;
    const p = new Vec();
    for (let i = 0; i < 22; i++) {
      const m = (a + b) / 2;
      shell(look(az, m, head), p);
      const y0 = head.y,
        k = Math.pow(Math.pow(Math.abs(head.x), 2.25) + Math.pow(Math.abs(y0), 2.25) + Math.pow(Math.abs(head.z), 2.25), -1 / 2.25),
        low = -0.118 + 0.3 * Math.max(0, p.z) - 0.05 * Math.max(0, -p.z - 0.08);
      if (y0 * k * 0.142 < low) a = m;
      else b = m;
    }
    return b;
  };
  function helmet(kit) {
    const B = { bone: HEAD },
      d = new Vec();
    // six faces of a cube blown up to the shell: no poles
    const N = 24;
    for (let f = 0; f < 6; f++)
      kit.sheet(
        N,
        N,
        (u, v, out) => {
          const a = Math.tan((u - 0.5) * 1.5708),
            b = Math.tan((v - 0.5) * 1.5708);
          if (f === 0) d.set(1, b, -a);
          else if (f === 1) d.set(-1, b, a);
          else if (f === 2) d.set(a, 1, -b);
          else if (f === 3) d.set(a, -1, b);
          else if (f === 4) d.set(a, b, 1);
          else d.set(-a, b, -1);
          shell(d.normalize(), out);
        },
        { slot: slot.helmet, ...B }
      );
    // the visor: larger than the opening, its corners round
    const HALF = 1.42, // rad to each side
      top = u => 0.44 - 0.2 * u * u,
      bottom = u => -0.3 + 0.24 * u * u,
      pinch = u => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 7)), 0.32);
    const visor = (u, v, out, lift) => {
      const s = limit(u, 0, 1) * 2 - 1,
        mid = (top(s) + bottom(s)) / 2,
        half = ((top(s) - bottom(s)) / 2) * pinch(s);
      look(s * HALF, mid + (limit(v, 0, 1) * 2 - 1) * half, d);
      shell(d, out, lift);
      const bulge = 0.0055 * (1 - s * s) + 0.003;
      return out.addScaledVector(d, bulge);
    };
    kit.sheet(44, 14, (u, v, out) => visor(u, v, out, 0), {
      slot: slot.visor,
      turn: true,
      ...B,
      us: Array.from({ length: 45 }, (_, i) => 0.5 - 0.5 * Math.cos((i / 44) * Math.PI))
    });
    // its edge: a dark seal all round
    const edge = (t, out) => {
      const q = (((t % 1) + 1) % 1) * 2;
      return q < 1 ? visor(q, 1, out, -0.0012) : visor(2 - q, 0, out, -0.0012);
    };
    kit.tube(edge, (t, out) => out.copy(edge(t, head)).normalize(), 0.0028, { steps: 88, seg: 6, slot: slot.rubber, ...B });
    // where the visor turns: a disc on each side
    for (const sd of [-1, 1]) {
      const p = shell(look(sd * 1.5, 0.13, d), new Vec(), 0.002),
        n = d.clone().setZ(0.05).normalize();
      kit.lathe(
        [
          [0.0185, -0.006],
          [0.0185, 0.0035],
          [0.017, 0.0055],
          [0.0075, 0.0062],
          [0.0065, 0.004],
          [0, 0.004]
        ],
        stand(p, n),
        { sides: 28, slot: slot.plastic, ...B }
      );
    }
    // the trim along the lower edge, and the lining inside
    const rim = (t, out) => {
      const az = t * TAU;
      return shell(look(az, lowEdge(az) - 0.02, d), out, 0.0005);
    };
    kit.tube(rim, (t, out) => out.set(0, 1, 0), 0.0045, { steps: 64, seg: 7, slot: slot.rubber, ...B });
    kit.sheet(
      40,
      8,
      (u, v, out) => {
        rim(u, out);
        out.multiplyScalar(1);
        out.x *= 1 - 0.62 * v;
        out.z = lerp(out.z, 0.01, 0.62 * v);
        out.y += 0.045 * Math.sin(v * 1.5708);
      },
      { slot: slot.black, ao: (u, v) => 0.75 - 0.5 * v, ...B }
    );
    // air inlets: two over the brow, three slots in the jaw. at(x, y): a place x m to the right and y m up the shell from (az, el)
    const near = (az, el) => (x, y, out, lift) => shell(look(az + x / (0.135 * Math.cos(el)), el + y / 0.14, d), out, lift);
    for (const sd of [-1, 1]) {
      const at = near(sd * 0.4, 0.92),
        wide = v => 0.0135 * Math.pow(1 - v, 0.55) * (0.75 + 0.5 * v),
        high = v => 0.0085 * Math.pow(1 - v, 1.3);
      kit.sheet(
        18,
        14,
        (u, v, out) => {
          const a = (u - 0.5) * Math.PI;
          return at(Math.sin(a) * wide(v), 0.055 * v, out, Math.cos(a) * high(v) - 0.0006);
        },
        { slot: slot.plastic, ...B }
      );
      kit.sheet(
        18,
        2,
        (u, v, out) => {
          const a = (u - 0.5) * Math.PI;
          return at(Math.sin(a) * wide(0) * (1 - 0.1 * v), 0.0045 * v, out, (Math.cos(a) * high(0) - 0.0006) * (1 - 0.9 * v));
        },
        { slot: slot.black, ao: 0.1, turn: true, ...B }
      );
    }
    for (const [az, el, w, h] of [
      [0, -0.66, 0.026, 0.0048],
      [0.36, -0.6, 0.014, 0.0042],
      [-0.36, -0.6, 0.014, 0.0042]
    ]) {
      const at = near(az, el),
        pill = (u, k, out, lift) => {
          const a = u * TAU,
            c = Math.cos(a);
          return at((limit(c * 1.6, -1, 1) * (w - h) + c * h) * k, Math.sin(a) * h * k, out, lift);
        };
      kit.sheet(32, 1, (u, v, out) => pill(u, 1 - v, out, 0.0009), { slot: slot.black, ao: 0.06, turn: true, ...B });
      kit.tube(
        (t, out) => pill(t % 1, 1, out, 0.0008),
        (t, out) => out.copy(pill(t % 1, 1, head, 0)).normalize(),
        0.0015,
        { steps: 32, seg: 5, slot: slot.plastic, ...B }
      );
    }
    // the strap under the chin
    for (const sd of [-1, 1])
      kit.strap(
        (t, out) => out.set(sd * lerp(0.098, 0.012, t), lerp(-0.085, -0.158, Math.sin(t * 1.5708)), lerp(0.012, -0.052, t)),
        (t, out) => out.set(sd * (1 - t), -0.4 - t, 0),
        0.018,
        0.002,
        { steps: 12, slot: slot.webbing, bone: HEAD, long: 0.13 }
      );
  }

  /* ---------- The body in its suit: shoulders, chest, neck ---------- */
  /* The chest and the shoulders are one body: rings of these half sizes, a round shoulder (CAP) that the sleeve comes out of whichever way the
     arm points, and the muscle from the neck out to it. */
  const CHEST = curves([
      // z, half width, half height back, belly, middle
      [-0.13, 0.055, 0.06, 0.06, 0.045],
      [-0.1, 0.07, 0.066, 0.066, 0.042],
      [-0.075, 0.094, 0.073, 0.074, 0.03],
      [-0.045, 0.138, 0.082, 0.084, 0.018],
      [-0.005, 0.168, 0.094, 0.098, 0.01],
      [0.045, 0.178, 0.108, 0.116, 0.004],
      [0.12, 0.18, 0.118, 0.128, 0],
      [0.26, 0.172, 0.113, 0.126, 0]
    ]),
    CAP = 0.0695; // m
  function chestForm(x, y, z) {
    const [w, up, down, mid] = CHEST(z),
      h = y > mid ? up : down,
      X_ = Math.abs(x),
      k = Math.pow(Math.pow(X_ / w, 2.3) + Math.pow(Math.abs(y - mid) / h, 2.3), 1 / 2.3);
    let d = (k - 1) * Math.min(w, h) * 0.92;
    const join = (a, b, r) => {
      const q = Math.max(r - Math.abs(a - b), 0) / r;
      return Math.min(a, b) - q * q * r * 0.25;
    };
    // the muscle from the neck to the shoulder
    const t = limit(((X_ - 0.045) * 0.135 + (z + 0.075) * 0.07) / (0.135 * 0.135 + 0.07 * 0.07), 0, 1);
    d = join(d, Math.hypot(X_ - 0.045 - 0.135 * t, y - lerp(0.052, 0.022, t), z + 0.075 - 0.07 * t) - lerp(0.04, 0.05, t), 0.05);
    d = join(d, Math.hypot(X_ - BODY.shoulder, y - 0.012, z - 0.002) - CAP, 0.035);
    // cloth: folds from the armpits across the chest, and from the neck out over the shoulder
    const turn = Math.atan2(y - 0.012, z - 0.03) / TAU,
      over = smooth(0.09, 0.125, X_) * (1 - 0.6 * smooth(0.19, 0.24, X_));
    return (
      d -
      (d < 0.02 && d > -0.02
        ? 0.004 * noise(x * 16 + z * 9, y * 16 + z * 6) +
          0.0055 *
            (fold(z * 15 + X_ * 9 + 1.2 * noise(x * 7, y * 7 + z * 5)) - 0.4) *
            smooth(-0.02, 0.05, z) *
            smooth(0.02, 0.09, X_) *
            (1 - over) +
          0.0095 * (Math.pow(ridge(turn * 9 + X_ * 3.5 + 1.1 * noise(x * 7 + 2, turn * 7)), 2.6) - 0.3) * over
        : 0)
    );
  }
  // apron: at the training hills, in a shirt and with a bare neck; what lies below the chest is in craft-pilot-apron.js then
  function torso(kit, apron = false) {
    // (over a bare neck the shirt ends in a level neckline)
    kit.blob(
      apron ? (x, y, z) => Math.max(chestForm(x, y, z), -0.094 - z) : chestForm,
      [-0.275, -0.15, -0.128],
      [0.275, 0.15, 0.155],
      0.0102,
      {
        slot: apron ? slot.shirt : slot.chest,
        bone: p =>
          p.z > -0.045 || Math.abs(p.x) > 0.12
            ? FIG
            : [FIG, NECK, 0.5 * smooth(-0.045, -0.1, p.z) * (1 - smooth(0.07, 0.12, Math.abs(p.x)))]
      }
    );
    if (!apron)
      kit.loft(
        [
          // (the rest of it, down inside the harness)
          [0.5, 0.15, 0.1, 0.11, 0],
          [0.32, 0.166, 0.11, 0.124, 0],
          [0.13, 0.172, 0.112, 0.124, 0]
        ],
        {
          slot: slot.chest,
          seg: 40,
          steps: 8,
          square: 2.3,
          turn: true,
          ao: 0.6
        }
      );
    // the neck in a warm tube, up into the helmet
    kit.loft(
      [
        [-0.05, 0.068, 0.062, 0.062, 0.03],
        [-0.085, 0.064, 0.06, 0.062, 0.042],
        [-0.13, 0.063, 0.062, 0.063, 0.06],
        [-0.18, 0.066, 0.066, 0.066, 0.075],
        [-0.215, 0.07, 0.07, 0.07, 0.08]
      ],
      {
        slot: apron ? slot.skin : slot.black,
        seg: 36,
        steps: 26,
        square: 2,
        turn: true,
        ao: (u, v) => 0.85 - 0.5 * v,
        bone: (u, v) => (v < 0.45 ? [FIG, NECK, v / 0.45] : NECK),
        bend(u, v, out, a) {
          const k = apron ? 0 : (ridge(v * 5.2 + 0.4 * Math.sin(a + 1) + 0.5 * noise(Math.cos(a) * 1.5, v * 3)) - 0.5) * 0.006;
          out.x *= 1 + k / 0.065;
          out.y += (k / 0.065) * (out.y - 0.05);
        }
      }
    );
    // the suit's collar: a stand-up band with a zip
    kit.sweep(
      (t, out) => out.set(0, lerp(0.024, 0.046, t), lerp(-0.068, -0.108, t)),
      (t, out) => out.set(0, 1, 0),
      (u, t, xy) => {
        const r = 0.0735 + 0.003 * Math.sin(t * Math.PI) - 0.006 * smooth(0.85, 1, t);
        xy[0] = Math.cos(u * TAU) * r;
        xy[1] = Math.sin(u * TAU) * r;
      },
      { slot: apron ? slot.shirt : slot.suit, seg: 40, steps: 8, bone: [FIG, NECK, 0.55], at: (u, v) => [u * 1.5, v * 0.04] }
    );
  }

  /* ---------- The harness ----------
     A pod from the chest to the boots. u goes round (0 the right side, a quarter turn the back), v along: its picture (podPicture) goes by the
     same two. */
  const POD = [
    // z, half width, half height back, belly, middle
    [0.0, 0.206, 0.128, 0.13, 0],
    [0.075, 0.214, 0.138, 0.15, 0],
    [0.19, 0.211, 0.142, 0.17, 0],
    [0.33, 0.198, 0.138, 0.172, 0],
    [0.47, 0.187, 0.13, 0.155, 0],
    [0.62, 0.171, 0.114, 0.131, 0],
    [0.8, 0.149, 0.097, 0.112, 0.002],
    [0.99, 0.126, 0.081, 0.093, 0.004],
    [1.17, 0.106, 0.069, 0.079, 0.006],
    [1.32, 0.089, 0.061, 0.067, 0.008],
    [1.42, 0.075, 0.055, 0.058, 0.008],
    [1.48, 0.059, 0.046, 0.048, 0.007],
    [1.505, 0.035, 0.028, 0.029, 0.006],
    [1.51, 0.0, 0.0, 0.0, 0.006]
  ];
  const podZ = u => {
    // where its front edge is, round the opening: cut back for the arms, high on the chest, low at the nape
    const c = Math.abs(Math.cos(u * TAU)),
      s = Math.sin(u * TAU);
    return 0.112 * Math.pow(c, 2.4) + (s > 0 ? 0.03 : 0.012) * Math.abs(s);
  };
  const podAt = X.shapes.rowsAt(POD);
  const row = [0, 0, 0, 0, 0];
  const podV = z => {
    // v of a place z along the pod
    let a = 0,
      b = 1;
    for (let i = 0; i < 24; i++) {
      const m = (a + b) / 2;
      podAt(m, row);
      if (row[0] < z) a = m;
      else b = m;
    }
    return a;
  };
  function podPoint(u, v, out, lift = 0) {
    // the front edge is slanted: v = 0 lies on it
    podAt(v, row);
    const z0 = podZ(u),
      z = v < 0.3 ? row[0] + z0 * (1 - v / 0.3) ** 1.5 : row[0];
    if (z !== row[0]) podAt(podV(z), row);
    const a = u * TAU,
      c = Math.cos(a),
      s = Math.sin(a),
      e = 2 / 2.35,
      // tight cloth: faint hollows between the ribs of its stiffeners, a few folds at the hips
      f =
        0.0022 * noise(c * 2.2 + z * 3, s * 2.2 + z * 7) +
        0.003 * Math.exp(-(((z - 0.52) / 0.12) ** 2)) * (ridge(z * 14 + 1.1 * c + 0.8 * noise(c * 2, z * 9)) - 0.5) +
        0.003 * smooth(0.9, 1.2, z) * (1 - smooth(1.28, 1.36, z)) * (ridge(z * 11 + 0.6 * s + noise(c * 1.5, z * 7)) - 0.5) +
        lift;
    // the parachute's pouch on the belly and the fairing on the back
    const pouch = 0.02 * Math.exp(-(((z - 0.3) / 0.13) ** 4)) * smooth(0.45, 0.8, -s),
      spine = 0.012 * Math.exp(-(((z - 0.2) / 0.22) ** 2)) * smooth(0.6, 1, s);
    out.set(
      Math.sign(c) * Math.pow(Math.abs(c), e) * Math.max(0, row[1] + (row[1] > 0.02 ? f : 0)),
      row[4] + Math.sign(s) * Math.pow(Math.abs(s), e) * Math.max(0, (s > 0 ? row[2] + spine : row[3] + pouch) + (row[1] > 0.02 ? f : 0)),
      z
    );
    return out;
  }
  const podBone = z =>
    z < 0.42 ? FIG : z < 0.6 ? [FIG, POD1, smooth(0.42, 0.6, z)] : z < 0.82 ? POD1 : z < 1.04 ? [POD1, POD2, smooth(0.82, 1.04, z)] : POD2;
  /* model '': the race pod. The Woody Valley harnesses are plain, without the pod's picture: 'libero' with one stripe high down each side, 'tenax'
     (the Tenax 4) with a colored top and its tail drawn out. */
  function harness(kit, model = '') {
    const libero = model === 'libero',
      stretch = model === 'tenax' ? 1.3 : 1;
    const p = new Vec();
    const shell = (u, v, out) => {
      podPoint(((u % 1) + 1) % 1, limit(v, 0, 1), out);
      if (out.z > 0.85) out.z = 0.85 + (out.z - 0.85) * stretch;
    };
    kit.sheet(56, 80, shell, {
      slot: model ? slot.pod0 : slot.pod,
      at: (u, v) => [u, v],
      bone: (u, v) => podBone(podPoint(u % 1, v, p).z)
    });
    // a colored strip lying on the pod; centre, width: round the pod, at its front and at its foot
    const strip = (centre, width, turn) => {
      const at = (u, v, out) => {
        const t = lerp(...centre, v) + (u - 0.5) * lerp(...width, v);
        podPoint(((turn ? 0.5 - t : t) + 1) % 1, lerp(0.02, 0.93, v), out, 0.0025);
        return out;
      };
      kit.sheet(
        8,
        64,
        (u, v, out) => {
          at(u, v, out);
          if (out.z > 0.85) out.z = 0.85 + (out.z - 0.85) * stretch;
        },
        { slot: slot.accent, turn, bone: (u, v) => podBone(at(u, v, p).z) }
      );
    };
    if (libero) for (const left of [false, true]) strip([0.085, 0.06], [0.07, 0.04], left);
    if (model === 'tenax') strip([0.25, 0.25], [0.17, 0.13], false);
    // piping round the opening, and the soft lining inside it
    const edge = (t, out) => podPoint(((t % 1) + 1) % 1, 0, out, 0.001);
    kit.tube(edge, (t, out) => out.set(0, 0, 1), 0.0052, { steps: 80, seg: 8, slot: slot.accent });
    kit.sheet(
      60,
      6,
      (u, v, out) => {
        edge(u, out);
        out.x *= 1 - 0.1 * v;
        out.y *= 1 - 0.1 * v;
        out.z += 0.06 * v;
      },
      { slot: slot.black, turn: true, ao: (u, v) => 0.7 - 0.5 * v }
    );
    // straps over the shoulders, from the back to the chest, with a buckle on each
    for (const sd of [-1, 1]) {
      const lean = [];
      const path = Array.from({ length: 41 }, (_, i) => {
        // round the shoulder in the plane x = +-0.1, lying on the suit: from the back (+y) over the top (-z) to the chest (-y)
        const a = lerp(-0.45, 3.45, i / 40),
          x = lerp(0.112, 0.096, i / 40);
        const reach = dx => {
          let r = 0.05;
          while (r < 0.24 && chestForm(x + dx, 0.005 + r * Math.cos(a), 0.05 - r * Math.sin(a)) < 0.003) r += 0.0015;
          return r;
        };
        const inner = reach(-0.02),
          outer = reach(0.02);
        lean[i] = (inner - outer) / 0.04;
        return Math.max(reach(0), (inner + outer) / 2);
      });
      const top = path.map((_, i) => Math.max(...path.slice(Math.max(0, i - 2), i + 3))), // over the crests near by
        // which way the strap faces: it lies on the slope from the neck to the shoulder
        facing = (a, out) => {
          const i = limit(((a + 0.45) / 3.9) * 40, 0, 40);
          let s = 0,
            n = 0;
          for (let q = Math.max(0, Math.round(i) - 5); q <= Math.min(40, Math.round(i) + 5); q++) {
            s += lean[q];
            n++;
          }
          return out.set(sd * limit(s / n, -0.2, 1.2), Math.cos(a), -Math.sin(a)).normalize();
        };
      const run = (t, out) => {
        const k = limit(t, 0, 1) * 40,
          i = Math.min(39, Math.floor(k)),
          // (evened out: a strap bridges the small folds)
          mean = j => {
            let s = 0,
              n = 0;
            for (let q = -9; q <= 9; q++) {
              const w = (10 - Math.abs(q)) * (top[j + q] ? 1 : 0);
              s += w * (top[j + q] || 0);
              n += w;
            }
            return s / n + 0.002;
          },
          r = lerp(mean(i), mean(i + 1), k - i),
          a = lerp(-0.45, 3.45, t);
        return out.set(sd * lerp(0.112, 0.096, t), 0.005 + r * Math.cos(a), 0.05 - r * Math.sin(a));
      };
      kit.strap(
        run,
        (t, out) => {
          return facing(lerp(-0.45, 3.45, t), out);
        },
        0.05,
        0.007,
        { steps: 28, seg: 14, slot: slot.black, long: 0.36 }
      );
      kit.strap(
        (t, out) => {
          const a = lerp(-0.37, 3.37, t);
          run(lerp(0.02, 0.98, t), out);
          return out.addScaledVector(facing(a, new Vec()), 0.004);
        },
        (t, out) => {
          return facing(lerp(-0.37, 3.37, t), out);
        },
        0.024,
        0.003,
        { steps: 28, seg: 12, slot: slot.webbing, long: 0.36 }
      );
      const b = run(0.8, new Vec()).multiplyScalar(1.06);
      kit.box(0.036, 0.026, 0.006, 0.0025, stand(b, new Vec(0, 0.35, 1), new Vec(sd * 0.3, -1, 0.3)), { slot: slot.plastic });
    }
    // the main zip's slider, the parachute's handle, a pocket and a short line with a toggle on the chest
    const on = (u, z, lift) => podPoint(u, podV(z), new Vec(), lift);
    kit.box(0.012, 0.022, 0.006, 0.002, stand(on(0.75, 0.11, 0.004), new Vec(0, 0, 1), new Vec(0, -1, 0)), { slot: slot.steel });
    kit.strap(
      (t, out) => out.copy(on(0.75, 0.125 + 0.045 * t, 0.006 + 0.004 * Math.sin(t * 3))),
      (t, out) => out.set(0, -1, 0),
      0.009,
      0.002,
      { steps: 6, slot: slot.loop, long: 0.045 }
    );
    {
      const a = on(0.655, 0.2, 0.001),
        b = on(0.655, 0.345, 0.001),
        n = new Vec(-0.62, -0.78, 0).normalize();
      kit.strap(
        (t, out) => out.lerpVectors(a, b, t).addScaledVector(n, 0.002 + 0.02 * Math.pow(Math.sin(t * Math.PI), 0.7)),
        (t, out) => out.copy(n),
        0.026,
        0.0045,
        { steps: 20, slot: slot.loop, long: 0.16 }
      );
    }
    // the back plate: where the main strap comes out
    kit.sheet(
      24,
      20,
      (u, v, out) => {
        const a = (u - 0.5) * 2,
          b = (v - 0.5) * 2,
          k = Math.pow(1 - Math.pow(Math.abs(a), 4), 0.25);
        podPoint(
          0.25 + a * 0.042,
          podV(0.31 + 0.19 * b * k),
          out,
          0.0055 * Math.pow(Math.max(0, 1 - Math.max(Math.abs(a), Math.abs(b)) ** 8), 0.5)
        );
      },
      { slot: slot.black, ao: u => 0.6 + 0.4 * smooth(0.02, 0.2, Math.abs(u - 0.5)), bone: FIG }
    );
  }
  /* The harness's picture. Two canvases, both u round and v along (1.5 m): where which colour is (red: the scheme's stripe colour, green: black
     cordura, blue: light print), and the relief (red: height, 0.5 flat, 8 mm in all; green: roughness, 0.5 as made). */
  function podPicture() {
    if (X.gear.T.pod.value) return;
    const W = 1024,
      H = 2048,
      make = back => {
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const g = c.getContext('2d');
        g.fillStyle = back;
        g.fillRect(0, 0, W, H);
        return g;
      },
      col = make('#000'),
      rel = make('rgb(128,128,0)'),
      y = z => podV(z) * H; // (rows of pixels from the front; the texture is not flipped)
    // a path given by [u, z] points, smooth
    const trace = (g, pts) => {
      g.beginPath();
      pts.forEach(([u, z], i) => {
        const px = u * W,
          py = y(z);
        if (!i) return g.moveTo(px, py);
        const [u0, z0] = pts[i - 1],
          mx = ((u0 + u) / 2) * W,
          my = (y(z0) + py) / 2;
        g.quadraticCurveTo(u0 * W, y(z0), mx, my);
        if (i === pts.length - 1) g.lineTo(px, py);
      });
    };
    const area = (pts, style) => {
      trace(col, pts);
      col.closePath();
      col.fillStyle = style;
      col.fill();
    };
    // a seam: the cloth pulled in along it, a row of stitches on each side
    const seam = (pts, rows = 2) => {
      rel.lineCap = 'round';
      for (const [w, a] of [
        [26, 0.05],
        [16, 0.09],
        [8, 0.16],
        [3, 0.4]
      ]) {
        trace(rel, pts);
        rel.strokeStyle = `rgba(88,150,0,${a})`;
        rel.lineWidth = w;
        rel.stroke();
      }
      for (let k = 0; k < rows; k++) {
        const off = rows === 1 ? 0 : (k * 2 - 1) * 5.5;
        const moved = pts.map(([u, z]) => [u + off / W, z]);
        trace(rel, moved);
        rel.setLineDash([4.2, 2.2]);
        rel.lineWidth = 1.7;
        rel.strokeStyle = 'rgb(142,120,0)';
        rel.stroke();
        rel.setLineDash([]);
      }
    };
    // black: the belly round the zip, the boot, the edge at the chest
    area(
      [
        [0.655, -0.02],
        [0.66, 0.3],
        [0.69, 0.7],
        [0.7, 1.1],
        [0.7, 1.5],
        [0.8, 1.5],
        [0.8, 1.1],
        [0.81, 0.7],
        [0.84, 0.3],
        [0.845, -0.02]
      ],
      '#0f0'
    );
    col.fillStyle = '#0f0';
    col.fillRect(0, y(1.345), W, H);
    // the stripe colour: a blade along each flank, from the arm to the boot, and a thin one under it
    for (const m of [u => u, u => 0.5 - u]) {
      const w = ([u, z]) => [(m(u) + 1) % 1, z];
      const blade = [
          [0.115, 0.0],
          [0.085, 0.3],
          [0.055, 0.7],
          [0.03, 1.02],
          [0.018, 1.3],
          [-0.012, 1.3],
          [-0.02, 1.0],
          [-0.035, 0.6],
          [-0.06, 0.25],
          [-0.075, 0.0]
        ],
        thin = [
          [-0.092, 0.0],
          [-0.08, 0.25],
          [-0.052, 0.6],
          [-0.034, 1.0],
          [-0.026, 1.24],
          [-0.036, 1.24],
          [-0.046, 1.0],
          [-0.066, 0.6],
          [-0.096, 0.25],
          [-0.108, 0.0]
        ];
      // (the right flank lies across u = 0: drawn at both ends of the picture)
      for (const shift of [0, 1])
        for (const [pts, style] of [
          [blade, '#f00'],
          [thin, '#00f']
        ]) {
          const q = pts.map(w);
          area(
            q.map(([u, z]) => [(u > 0.75 ? u - 1 : u) + shift, z]),
            style
          );
        }
      for (const shift of [0, 1])
        for (const side of [blade.slice(0, 5), blade.slice(5)])
          seam(
            side.map(p => {
              const [u, z] = w(p);
              return [(u > 0.75 ? u - 1 : u) + shift, z];
            })
          );
    }
    // seams: down the back, across at the hips and the knees, along the black belly
    seam([
      [0.25, 0.52],
      [0.25, 1.34]
    ]);
    seam([
      [0.17, 0.02],
      [0.165, 0.4],
      [0.185, 0.9],
      [0.2, 1.34]
    ]);
    seam([
      [0.33, 0.02],
      [0.335, 0.4],
      [0.315, 0.9],
      [0.3, 1.34]
    ]);
    seam([
      [0.655, 0.0],
      [0.66, 0.3],
      [0.69, 0.7],
      [0.7, 1.34]
    ]);
    seam([
      [0.845, 0.0],
      [0.84, 0.3],
      [0.81, 0.7],
      [0.8, 1.34]
    ]);
    for (const z of [0.5, 0.92, 1.345])
      seam(
        Array.from({ length: 13 }, (_, i) => [i / 12, z + 0.02 * Math.sin((i / 12) * TAU * 2)]),
        1
      );
    // the zip: a flat tape, two rows of teeth
    const zx = 0.75 * W;
    rel.fillStyle = 'rgb(112,150,0)';
    rel.fillRect(zx - 11, y(0.02), 22, y(1.3) - y(0.02));
    for (let q = y(0.02); q < y(1.3); q += 4) {
      rel.fillStyle = 'rgb(176,40,0)';
      rel.fillRect(zx - 3.4 + (((q / 4) | 0) % 2 ? 0 : 2.6), q, 4.4, 2.4);
    }
    for (const dx of [-14, 14])
      seam(
        [
          [(zx + dx) / W, 0.02],
          [(zx + dx) / W, 1.3]
        ],
        1
      );
    // the parachute's container on the left of the belly: a flap with a hem all round, held by two pins, and its label
    {
      const box = [0.592, 0.15, 0.7, 0.435], // u, z of its corners
        r = 0.018,
        loop = [
          [box[0] + r, box[1]],
          [box[2] - r, box[1]],
          [box[2], box[1] + 0.03],
          [box[2], box[3] - 0.03],
          [box[2] - r, box[3]],
          [box[0] + r, box[3]],
          [box[0], box[3] - 0.03],
          [box[0], box[1] + 0.03],
          [box[0] + r, box[1]]
        ];
      area(loop, '#0f0');
      seam(loop);
      seam(
        [
          [box[0], 0.275],
          [0.646, 0.262],
          [box[2], 0.275]
        ],
        1
      );
      rel.fillStyle = 'rgb(168,20,0)';
      for (const u of [0.612, 0.68]) rel.fillRect(u * W - 7, y(0.272) - 7, 14, 14);
      col.fillStyle = '#00f';
      col.fillRect(0.622 * W, y(0.405), 0.05 * W, 4);
      col.save();
      col.translate(0.646 * W, y(0.386));
      col.scale(-1, 1); // (seen from outside the picture is mirrored)
      col.font = '700 19px Arial, sans-serif';
      col.textAlign = 'center';
      col.fillText('RESERVE', 0, 0);
      col.restore();
    }
    // the boot: a harder shell with a ridge
    rel.fillStyle = 'rgba(128,60,0,.8)';
    rel.fillRect(0, y(1.36), W, H);
    // the maker's mark on both flanks: a gull over a word, reading from the front on the right and from the back on the left
    const mark = (u, turn) => {
      for (const [g, style] of [
        [col, '#00f'],
        [rel, 'rgba(140,60,0,.6)']
      ]) {
        g.save();
        g.translate(u * W, y(0.71));
        g.transform(0, turn, turn, 0, 0, 0); // (seen from outside the picture is mirrored)
        g.scale(0.8, 1);
        g.fillStyle = style;
        g.font = 'italic 900 58px Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        if (g.letterSpacing !== undefined) g.letterSpacing = '7px';
        g.fillText('SOAR', 0, 0);
        g.font = '700 17px Arial, sans-serif';
        g.fillText('RACE POD', 6, 38);
        g.lineWidth = 7;
        g.strokeStyle = style;
        g.beginPath();
        g.moveTo(-205, 8);
        g.quadraticCurveTo(-165, -34, -132, 2);
        g.quadraticCurveTo(-100, -34, -92, -16);
        g.stroke();
        g.restore();
      }
    };
    for (const u of [0.012, 1.012]) mark(u, -1);
    mark(0.488, 1);
    const tex = g => {
      const t = new THREE.CanvasTexture(g.canvas);
      t.flipY = false;
      t.wrapS = THREE.RepeatWrapping;
      t.anisotropy = 8;
      t.swShared = true;
      return t;
    };
    X.gear.T.pod.value = tex(col);
    X.gear.T.podMore.value = tex(rel);
  }

  /* ---------- Hang loop, carabiner, riser ----------
     LOOP: from the keel (y = 0) down to the carabiner, LOOP_L long, stretched to fit. RISER: its frame sits on the back, y up along the strap. */
  const RISE = 0.34, // m: the strap from the back to the carabiner's foot
    HOOK = 0.112, // m: the carabiner
    LOOP_L = 0.8;
  function strap(kit) {
    for (const [z, w, what, r] of [
      [-0.006, 0.03, slot.webbing, 0.0],
      [0.012, 0.026, slot.loop, 0.006]
    ])
      for (const sd of [-1, 1])
        kit.strap(
          (t, out) =>
            out.set(
              sd * (0.004 + (0.021 + r) * Math.pow(Math.abs(1 - t * 1.02), 2.2) + 0.003 * Math.sin(t * Math.PI)),
              -LOOP_L * t + (r ? -0.004 : 0),
              z
            ),
          (t, out) => out.set(1, 0, 0),
          w,
          0.0032,
          { steps: 22, slot: what, bone: LOOP, long: LOOP_L }
        );
    const B = { bone: RISER };
    // the riser: two layers of webbing sewn together, spreading into the back plate
    for (const sd of [-1, 1])
      kit.strap(
        (t, out) => out.set(sd * (0.0025 + 0.02 * Math.pow(1 - t, 5)), lerp(-0.045, RISE + 0.012, t), 0),
        (t, out) => out.set(1, 0, 0),
        0.034,
        0.0036,
        { steps: 24, slot: slot.webbing, long: RISE, ...B }
      );
    kit.box(0.014, 0.05, 0.036, 0.003, new M4().setPosition(0, RISE - 0.07, 0), { slot: slot.black, ...B });
    // the carabiner: a pear of 11 mm steel with a gate and a locking sleeve
    const ring = (t, out) => {
      const a = t * TAU,
        s = Math.sin(a),
        c = Math.cos(a);
      return out.set(0, RISE + HOOK / 2 + c * (HOOK / 2 - 0.004), s * (0.0295 + 0.008 * c));
    };
    kit.tube(ring, (t, out) => out.set(1, 0, 0), 0.0055, { steps: 56, seg: 14, slot: slot.steel, ...B });
    kit.lathe(
      [
        [0.0072, -0.02],
        [0.0085, -0.018],
        [0.0085, 0.013],
        [0.0072, 0.015]
      ],
      new M4().makeRotationX(-0.1).setPosition(0, RISE + HOOK * 0.52, 0.0312),
      { sides: 18, slot: slot.dark, ...B }
    );
  }

  /* ---------- Legs and boots ----------
     The foot's frame: the ankle in the middle, the toes to -z, up along +y. */
  function leg(kit, sd, apron = false) {
    const at = LEG[sd];
    limb(kit, {
      r: [
        [-0.09, 0.001],
        [-0.075, 0.05],
        [-0.03, 0.083],
        [0.05, 0.088],
        [0.2, 0.08],
        [0.36, 0.068],
        [0.43, 0.065],
        [0.5, 0.064],
        [0.58, 0.066],
        [0.7, 0.06],
        [0.8, 0.057],
        [0.835, 0.058]
      ],
      len: BODY.thigh + BODY.shin - 0.03,
      from: -0.09,
      bend: BODY.thigh,
      soft: 0.085,
      deep: 1.05,
      folds: { top: 0.0, bend: BODY.thigh, end: 0.8, wide: 0.014, high: 0.0115, turn: -sd },
      seg: 26,
      steps: 64,
      slot: apron ? slot.denim : slot.suit,
      seed: 9 + sd,
      bones: chain(at, KNEE)
    });
    if (apron) {
      X.apronWear.sneaker(kit, at + 4, BODY.ankle);
      return;
    }
    const B = { bone: at + 4 };
    const sole = [
      [0.071, 0.0, 0, 0, 0],
      [0.066, 0.024, 0.045, 0.036, -0.046],
      [0.03, 0.036, 0.078, 0.036, -0.046],
      [-0.01, 0.0385, 0.082, 0.036, -0.046],
      [-0.055, 0.04, 0.062, 0.036, -0.046],
      [-0.105, 0.0455, 0.036, 0.036, -0.046],
      [-0.15, 0.0465, 0.022, 0.035, -0.046],
      [-0.186, 0.033, 0.011, 0.032, -0.046],
      [-0.2, 0.0, 0, 0, -0.046]
    ];
    kit.loft(sole, { slot: slot.boot, seg: 24, steps: 26, square: 2.4, turn: true, ...B });
    kit.loft(
      sole.map(([z, w]) => [z * 1.03, w ? w + 0.004 : 0, 0.012, 0.012, -BODY.ankle + 0.012]),
      { slot: slot.sole, seg: 20, steps: 16, square: 5, turn: true, ...B }
    );
    kit.sweep(
      (t, out) => out.set(0, lerp(-0.01, 0.085, t), 0.012 + 0.004 * t),
      (t, out) => out.set(0, 0, 1),
      (u, t, xy) => {
        const r = 0.043 + 0.006 * smooth(0.7, 0.86, t) - 0.008 * smooth(0.9, 1, t);
        xy[0] = Math.cos(u * TAU) * r;
        xy[1] = Math.sin(u * TAU) * r * 1.15;
      },
      { slot: slot.boot, seg: 30, steps: 14, round: 0.28, long: 0.1, ...B }
    );
    for (let i = 0; i < 5; i++)
      kit.tube(
        (t, out) => {
          const a = (t - 0.5) * 1.9,
            z = -0.018 - i * 0.017;
          return out.set(
            Math.sin(a) * 0.036,
            -0.046 + (0.084 - i * 0.0098) * Math.pow(Math.max(0, Math.cos(a * 0.98)), 0.8),
            z - 0.006 * Math.cos(a)
          );
        },
        (t, out) => out.set(0, 1, 0),
        0.0022,
        { steps: 12, seg: 6, slot: slot.palm, ...B }
      );
  }

  /* ---------- Putting it together ---------- */
  const shapes = { body: {}, arms: {}, count: 0 }; // body: by outfit; arms: by outfit and by what the hands close round
  // For the glider that is flown (SW.baseTube.bar). apron: the outfit of the training hills (craft-pilot-apron.js), else the racing harness.
  function build(apron = false, model = '') {
    const { round, hand: held } = SW.baseTube.bar;
    podPicture();
    const wear = apron ? 'apron' : model || 'pod';
    if (!shapes.body[wear]) {
      const kit = new Kit();
      torso(kit, apron);
      if (apron) {
        const W = X.apronWear;
        W.trunk(kit);
        W.apron(kit, chestForm);
        for (const sd of [1, -1]) W.onThigh(kit, sd, LEG[sd]);
        W.face(kit, HEAD);
        W.openHelmet(kit, HEAD);
      } else {
        harness(kit, model);
        helmet(kit);
      }
      strap(kit);
      leg(kit, 1, apron);
      leg(kit, -1, apron);
      shapes.body[wear] = kit.geometry();
      shapes.count += kit.triangles;
    }
    const k = `${wear} ${round ? 'round' : 'flat'} ${held.join(' ')}`; // (what the hands close round)
    if (!shapes.arms[k]) {
      const kit = new Kit();
      for (const sd of [1, -1]) {
        sleeve(kit, sd, apron ? slot.shirt : slot.suit);
        hand(kit, sd, ...held);
      }
      shapes.arms[k] = kit.geometry();
      shapes.count += kit.triangles;
    }
    return { body: shapes.body[wear], arms: shapes.arms[k] };
  }

  /* ---------- Poses ----------
     Everything below is worked out in the glider's own frame (craft: S for the game's own words). */
  const NECK_BACK = 0.35, // rad: how far back the neck leans on top of its half of the head's turn, when a level body looks ahead
    STRAP = SW.pilotPose.STRAP;
  const v = Array.from({ length: 24 }, () => new Vec()),
    m0 = new M4(),
    m1 = new M4(),
    q0 = new THREE.Quaternion(),
    q1 = new THREE.Quaternion(),
    e0 = new THREE.Euler(),
    _bent = Array.from({ length: SW.hands.PIECES }, () => [1, 0, 0, 0]);
  const figure = new M4(), // from P to the glider
    base = new M4();
  // Bone k of B: the matrix that takes modelled points (whose own middle is at rest, unturned) to their place.
  function setBone(B, k, X_, Y, Z, at, rest = 0) {
    // a frame of three directions at a place; rest: how far along y the piece was modelled
    const o = k * 16;
    B[o] = X_.x;
    B[o + 1] = X_.y;
    B[o + 2] = X_.z;
    B[o + 3] = 0;
    B[o + 4] = Y.x;
    B[o + 5] = Y.y;
    B[o + 6] = Y.z;
    B[o + 7] = 0;
    B[o + 8] = Z.x;
    B[o + 9] = Z.y;
    B[o + 10] = Z.z;
    B[o + 11] = 0;
    B[o + 12] = at.x - Y.x * rest;
    B[o + 13] = at.y - Y.y * rest;
    B[o + 14] = at.z - Y.z * rest;
    B[o + 15] = 1;
  }
  const put = (B, k, m) => B.set(m.elements, k * 16);
  /* A bent limb from a over a joint to b. L1, L2: its two lengths; out: which way the joint sticks out; stops: where its bones are along it.
     long: stretched by this much. The middle line is rounded at the joint. Leaves the joint in v[0], and the directions of the two parts in v[1], v[2]. */
  function bendLimb(B, first, a, b, L1, L2, out, stops, long = 1) {
    if (long !== 1) {
      L1 *= long;
      L2 *= long;
    }
    const joint = v[0],
      d1 = v[1],
      d2 = v[2],
      d = v[3].subVectors(b, a),
      side = v[4],
      n = v[5],
      T = v[6],
      Z = v[7],
      at = v[8];
    const L = limit(d.length(), Math.abs(L1 - L2) + 0.01, (L1 + L2) * 0.9995);
    d.normalize();
    side.copy(out).addScaledVector(d, -out.dot(d)).normalize();
    const x = (L * L + L1 * L1 - L2 * L2) / (2 * L),
      h = Math.sqrt(Math.max(0, L1 * L1 - x * x));
    joint.copy(a).addScaledVector(d, x).addScaledVector(side, h);
    d1.subVectors(joint, a).normalize();
    d2.subVectors(b, joint).normalize();
    n.crossVectors(side, d).normalize(); // across the bend
    const last = stops.length - 1;
    for (let k = 0; k <= last; k++) {
      const s = stops[k] * long - L1,
        R = stops[last] * long - L1, // half the length of the curve
        t = limit((s + R) / (2 * R), 0, 1);
      // a curve that leaves along d1 and arrives along d2
      T.copy(d1)
        .multiplyScalar(1 - t)
        .addScaledVector(d2, t)
        .normalize();
      at.copy(joint)
        .addScaledVector(d1, -R * (1 - t) * (1 - t))
        .addScaledVector(d2, R * t * t);
      Z.crossVectors(n, T);
      setBone(B, first + k, n, T.multiplyScalar(long), Z, at, stops[k]);
    }
  }
  /* Sets the bones of craft C. C: { own, bones, frame (the game's figure in the glider's frame), torn (the pilot is off the glider), arms, legs,
     is (the pose, render/pilot-pose.js),
     helmet (you look out of this head: it, the neck and the strap are not drawn), turn (rad, the head's), scale (rig's) } */
  function pose(C) {
    const B = C.bones,
      is = C.is,
      u = 1 - is.neck / (Math.PI / 2), // the neck: 0 bent back, as when the torso is level .. 1 straight
      sz = C.scale.z,
      P = v[9],
      Q = v[10];
    figure.copy(C.frame);
    put(B, FIG, figure);

    // the head: looks ahead, whatever the body does; the neck goes half way with it
    e0.set(0.06 - 1.56 * u, -C.turn * (1 - u), 0, 'YXZ');
    q0.setFromEuler(e0);
    if (u > 0.01) q0.premultiply(q1.setFromAxisAngle(P.set(0, 0, 1), C.turn * u));
    m0.makeRotationFromQuaternion(q0).setPosition(headPlace(is.neck, P));
    put(B, HEAD, m1.multiplyMatrices(figure, m0));
    q0.slerp(q1.set(0, 0, 0, 1), 0.5).premultiply(q1.setFromAxisAngle(P.set(1, 0, 0), NECK_BACK * (1 - u)));
    Q.set(0, 0.052, -0.11); // the neck turns about this
    m0.makeRotationFromQuaternion(q0);
    P.copy(Q).applyMatrix4(m0).sub(Q).negate();
    P.y += lerp(0, -0.03, u);
    put(B, NECK, m1.multiplyMatrices(figure, m0.setPosition(P)));

    // the pod below the hips: in line prone, trailing behind the legs upright, empty and flat then
    const fold = (z, ang, thin) => {
      m0.makeTranslation(0, 0, z).multiply(m1.makeRotationX(-ang));
      m1.makeScale(1, thin, 1).setPosition(0, 0, -z);
      return m0.multiply(m1);
    };
    const out = is.legsOut;
    m1.multiplyMatrices(figure, fold(BODY.hip, 0.47 * is.boot, 1 - 0.25 * out));
    put(B, POD1, m1);
    base.copy(m1);
    put(B, POD2, m1.multiplyMatrices(base, fold(0.93, 0.53 * is.boot, 1 - 0.15 * out)));

    /* the strap: from the keel to the harness. The riser and the loop meet in the carabiner; when there is more strap than it takes they make a
       knee there, out to the back. */
    {
      const back = P.set(0, STRAP.back, STRAP.down).applyMatrix4(figure),
        top = Q.set(0, -0.08, -0.55 * sz + 0.1),
        d = v[12].subVectors(top, back),
        far = Math.max(0.5, d.length()),
        riser = RISE + HOOK,
        loop = Math.max(far - riser, STRAP.long * is.up - riser, 0.2),
        x = limit((far * far + riser * riser - loop * loop) / (2 * far), -riser, riser), // along the line where the knee is...
        h = Math.sqrt(riser * riser - x * x), // ...and how far off it
        aside = v[13].set(0, 0, 1),
        knee = v[11],
        Xa = v[14],
        Z = v[15];
      d.multiplyScalar(1 / far);
      aside.addScaledVector(d, -aside.dot(d)).normalize();
      knee.copy(back).addScaledVector(d, x).addScaledVector(aside, h);
      const piece = (k, from, to, at, stretch) => {
        const Y = d.subVectors(to, from).normalize();
        Xa.set(1, 0, 0).addScaledVector(Y, -Y.x).normalize();
        Z.crossVectors(Xa, Y);
        setBone(B, k, Xa, Y.multiplyScalar(stretch), Z, at);
      };
      piece(RISER, back, knee, back, 1);
      piece(LOOP, knee, top, top, (loop + 0.012) / LOOP_L);
      if (C.torn) B.fill(0, LOOP * 16, RISER * 16 + 16);
    }

    if (C.helmet) {
      // what is not drawn is shrunk to one point, inside the chest or on the back. The top of the chest follows the neck half way, so it folds in
      // there and stays out of the view ahead
      const nothing = v[12].set(0, 0, 0);
      for (const k of [HEAD, NECK]) setBone(B, k, nothing, nothing, nothing, Q.set(0, 0, -0.04).applyMatrix4(figure));
      for (const k of [LOOP, RISER]) setBone(B, k, nothing, nothing, nothing, Q.set(0, 0.15, 0.33).applyMatrix4(figure));
    }

    const form = SW.hands.now();
    for (const A of C.arms) {
      const sd = A.sd,
        first_ = ARM[sd],
        S_ = v[16].set(sd * BODY.shoulder, 0.012, 0.002).applyMatrix4(figure),
        H = v[17],
        out = v[18],
        Xh = v[19],
        Yh = v[20],
        Zh = v[21],
        W = v[22];
      if (C.torn) {
        // thrown clear: one arm flung up, one down
        H.set(sd * 0.3, 0.05, sd > 0 ? -0.42 : 0.38).applyMatrix4(figure);
        Xh.set(sd, 0, 0).transformDirection(figure);
        Yh.set(0, 0, sd > 0 ? 1 : -1).transformDirection(figure);
        Zh.crossVectors(Xh, Yh);
        W.copy(H)
          .addScaledVector(Xh, form.wrist.x * sd)
          .addScaledVector(Yh, form.wrist.y)
          .addScaledVector(Zh, form.wrist.z);
        out.set(sd * 0.4, 1, 0.2).transformDirection(figure);
      } else {
        // the hand on the bar or the upright: how it lies, and where its wrist is (glider-model.js poseArm)
        const { hand, x, y, z, wrist, shoulder, way } = A.node.userData.at;
        H.copy(hand);
        Xh.copy(x);
        Yh.copy(y);
        Zh.copy(z);
        W.copy(wrist);
        S_.copy(shoulder);
        out.copy(way);
      }
      // an arm that is too short grows a little, then the shoulder is drawn along
      const d = P.subVectors(W, S_),
        far = d.length(),
        long = limit(far / ((BODY.upper + BODY.fore) * 0.992), 1, 1.25),
        most = (BODY.upper + BODY.fore) * long * 0.992;
      if (far > most) S_.addScaledVector(d, (far - most) / far);
      bendLimb(B, first_, S_, W, BODY.upper, BODY.fore, out, ELBOW, long);
      setBone(B, first_ + 5, Xh, Yh, Zh, H);
      // the fingers and the thumb: each piece turned about the bar's direction, and moved, in the hand's own frame
      if (C.torn) SW.hands.bend(form, 0, 0, 0, _bent);
      else SW.hands.bend(form, C.own ? SW.hands.grip(sd) : 0, A.node.userData.at.roll, is.hands[handOf(sd)], _bent);
      _bent.forEach(([c, s, y, z], k) => {
        const Y = v[12].copy(Yh).multiplyScalar(c).addScaledVector(Zh, s),
          Z = v[13].copy(Zh).multiplyScalar(c).addScaledVector(Yh, -s);
        setBone(B, PIECE[sd] + k, Xh, Y, Z, v[14].copy(H).addScaledVector(Yh, y).addScaledVector(Zh, z));
      });
      // the cuff follows the forearm: the hand's frame, turned the shortest way
      const rest = P.copy(D_);
      rest.x *= sd;
      const now = Q.set(0, 0, 0).addScaledVector(Xh, rest.x).addScaledVector(Yh, rest.y).addScaledVector(Zh, rest.z);
      q0.setFromUnitVectors(now.normalize(), out.copy(v[2]).negate());
      const Xc = Xh.applyQuaternion(q0),
        Yc = Yh.applyQuaternion(q0),
        Zc = Zh.applyQuaternion(q0);
      const o = (first_ + 6) * 16,
        w = form.wrist;
      setBone(B, first_ + 6, Xc, Yc, Zc, W);
      B[o + 12] -= Xc.x * w.x * sd + Yc.x * w.y + Zc.x * w.z;
      B[o + 13] -= Xc.y * w.x * sd + Yc.y * w.y + Zc.y * w.z;
      B[o + 14] -= Xc.z * w.x * sd + Yc.z * w.y + Zc.z * w.z;
    }

    for (const L of C.legs) {
      const at = LEG[L.sd];
      if (!L.shown) {
        B.fill(0, at * 16, at * 16 + 80);
        continue;
      }
      const leg = is.legs[legOf(L.sd)],
        low = leg.phi - leg.kap,
        across = L.sd * 0.12,
        // a step of f m ahead and y m up, to the side by x
        go = (o, x, f, y) => stepInFigure(o.set(x, 0, 0), is.lean, f, y),
        hip = P.set(L.sd * BODY.hipHalf, -0.005, BODY.hip),
        ankle = go(
          Q,
          L.sd * (SW.pilotPose.ankleSide(is, BODY.hipHalf + 0.02) - BODY.hipHalf), // (the ankles may be crossed)
          BODY.thigh * Math.sin(leg.phi) + BODY.shin * Math.sin(low),
          -BODY.thigh * Math.cos(leg.phi) - BODY.shin * Math.cos(low)
        ).add(hip),
        knee = go(v[18], across, 1, 0.1),
        { k } = is.feet[legOf(L.sd)];
      if (k) {
        // on the monkey bar (glider-model.js legsOnBar)
        ankle.lerp(ON_BAR[legOf(L.sd)].foot, k);
        knee.lerp(ON_BAR[legOf(L.sd)].way, k);
      }
      ankle.applyMatrix4(C.frame);
      hip.applyMatrix4(C.frame);
      bendLimb(B, at, hip, ankle, BODY.thigh, BODY.shin, knee.transformDirection(C.frame), KNEE);
      const s = Math.sin(leg.toe),
        c = Math.cos(leg.toe),
        Yf = go(v[20], 0, s, c).transformDirection(C.frame),
        Zf = go(v[21], -across, -c, s).transformDirection(C.frame);
      Zf.addScaledVector(Yf, -Zf.dot(Yf)).normalize();
      setBone(B, at + 4, v[22].crossVectors(Yf, Zf), Yf, Zf, ankle);
    }
  }
  X.pilot = { BODY, build, pose, FIG, HEAD };
})();
