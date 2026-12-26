/* The pilot's hands on the control frame: how they close round it, and how they work it.

   The bar lies across the palm. The fingers go over the front of it and round underneath; the thumb goes round behind. The pocket between the
   thumb and the index finger sits on the thumb rest of the bar (base-tube.js WING) and slides about it.

   Your own hands move a little with what you do. Each has a grip, from -1 to 1:
     -1  pushing: the palm rolls round behind the bar and pushes it away, the fingers let go a little
      0  resting on it
      1  pulling: the hand rolls forward over the bar and cups it, the fingers and the thumb closed tight
   Pull in and both hands cup, push out and both push. Roll and the hand on that side cups while the other one pushes. How far depends on how
   hard the input is, and a grip follows it like a weight on a soft spring, so it never jumps (step). When the forearm comes from so far ahead or behind that
   the wrist would bend more than a wrist does, the hand rolls round the bar with it (WRIST).
   The other pilots' hands rest. Drawing only: the flying knows nothing of it.

   The hand is made of sticks: from joint to joint, a radius at both ends. High, Low, phones and Ultra draw them as they are (glove). Max models one
   hand from them (ultra/craft-pilot.js) and turns the pieces of its fingers the same way (bend).

   A hand's own frame, for a right hand (the left one is its mirror image): the bar runs along x through 0, the little finger at +x; y is up off
   the bar, z back toward the pilot. An angle round the bar: 0 the front, 90 the top, 180 the back, 270 underneath.

   To change: FEEL (how much and how quickly the hands move), GRIP (the three grips), HAND and the tables below it (the hand itself).
   Load before glider-model.js. Uses: util/util.js, THREE (three.js r128); once it runs also input/input-state.js (input), render/glider-model.js (handWay) and
     base-tube.js.
   Used by: render/glider-model.js, render/ultra/craft.js, craft-pilot.js.
*/
'use strict';
SW.hands = (() => {
  const V3 = THREE.Vector3,
    RAD = Math.PI / 180;

  const FEEL = {
    quick: 9, // 1/s: how quickly a grip follows the input. Most of the way takes about 2.5 / quick seconds
    roll: 0.85, // how much of a grip full roll is; full pull in or push out is 1
    turn: 5.5 // deg: how far a hand turns toward its forearm, at most, when that leaves to one side
  };
  /* How far a wrist bends before the hand rolls round the bar instead: deg back and deg forward from straight; soft: over how many degrees that begins.
     most: deg, and it never rolls farther than this for it. */
  const WRIST = { back: 34, forward: 20, soft: 6, most: 75 };
  /* The grips. roll: deg, how far the whole hand rolls round the bar, + to the back. fingers, thumb: m, how far off the bar their joints are, from the
     first joint after the knuckle to the tip. Below 0 the glove is pressed in. */
  const GRIP = {
    push: { roll: 21, fingers: [0.003, 0.0085, 0.017], thumb: [0.002, 0.003, 0.006] },
    rest: { roll: 0, fingers: [0.0003, 0.0012, 0.0024], thumb: [0.001, 0.0012, 0.002] },
    cup: { roll: -17, fingers: [-0.0008, -0.0012, -0.0014], thumb: [0, -0.0008, -0.0012] }
  };

  /* ---------- The hand (m) ---------- */
  const HAND = {
    toElbow: new V3(0.38, 0.45, 0.85).normalize(), // which way the forearm leaves, as modelled
    wrist: [0.003, 0.037, 0.056], // [x, over the top of the bar, behind the back of it]
    knuckles: [60, 0.0122] // [deg round the bar, off it]
  };
  // [x, length, thickness, how much higher its knuckle], from the index finger to the little one
  const FINGERS = [
      [-0.0325, 0.95, 1, 0],
      [-0.0108, 1.04, 1, 0.002],
      [0.0108, 0.99, 0.98, 0.0012],
      [0.0312, 0.82, 0.88, -0.002]
    ],
    LENGTHS = [0.041, 0.026, 0.017], // of the pieces of a finger
    THICK = [0.0128, 0.0118, 0.0108, 0.0098]; // radius at the knuckle, the joints and the tip
  const THUMB = {
    x: [-0.02, -0.0475, -0.0605, -0.06], // its root, two joints and the tip, which stays clear of the index finger
    root: [0.026, 0.041], // over the top of the bar and behind the back of it
    lengths: [0.045, 0.032, 0.024],
    thick: [0.0165, 0.0138, 0.0118, 0.0104]
  };
  // The two pads of the palm that lie on the bar: [x at the wrist, x on the bar, deg round the bar, off it, radius at the wrist, radius on the bar]
  const PADS = [
    [-0.02, -0.0285, 128, 0.0142, 0.0175, 0.015], // below the thumb
    [0.0235, 0.0295, 131, 0.0132, 0.0165, 0.014] // below the little finger
  ];

  /* ---------- Round the bar ----------
     An outline is { front, back, high }: how far the bar reaches ahead of its middle line, behind it and up (m). */
  // The place at an angle round it, off the surface: [y, z]
  function around(bar, deg, off) {
    const a = deg * RAD;
    return [(bar.high + off) * Math.sin(a), (bar.back - bar.front) / 2 - ((bar.front + bar.back) / 2 + off) * Math.cos(a)];
  }
  /* The next joint of a finger or a thumb: long m on from `from`, off m off the bar. way: -1 on over the front and under, 1 on over the back and under. */
  function onward(bar, from, long, off, way) {
    const mid = (bar.back - bar.front) / 2,
      half = (bar.front + bar.back) / 2 + off,
      start = Math.atan2(from[0] / (bar.high + off), (mid - from[1]) / half) / RAD;
    let near = 0,
      far = 175; // deg on from the start; the distance grows all the way
    for (let i = 0; i < 14; i++) {
      const at = (near + far) / 2,
        p = around(bar, start + way * at, off);
      if (Math.hypot(p[0] - from[0], p[1] - from[1]) < long) near = at;
      else far = at;
    }
    return around(bar, start + way * near, off);
  }
  // Turns [y, z] about x by the angle whose cosine and sine are c and s: + from the top to the back.
  const turned = ([y, z], c, s) => [y * c - z * s, y * s + z * c];

  /* ---------- A hand as sticks ----------
     bar: the outline of what it holds; at(x): the same at x along it, where the fingers and the thumb go round it (the thumb rest is wider).
     Returns { parts, wrist, set, fingers, thumb }. parts: the sticks { a, b, palm | finger | thumb | wrist }, a and b { x, y, z, r }. set(grip, roll, up) moves the
     fingers and the thumb to a grip when the hand has rolled round the bar by `roll` (rad, + to the back). up: 0 on the base tube .. 1 on the upright, which has no
     thumb rest. */
  function form(bar, at = () => bar) {
    const [wx, wy, wz] = HAND.wrist,
      wrist = new V3(wx, bar.high + wy, bar.back + wz),
      parts = [],
      joint = (x, r, [y, z] = [0, 0]) => ({ x, y, z, r }),
      chain = (list, what) => {
        for (let i = 1; i < list.length; i++) parts.push({ a: list[i - 1], b: list[i], ...what });
        return list;
      };
    const fingers = FINGERS.map(([x, , fat, up], k) => {
      const [y, z] = around(bar, HAND.knuckles[0], HAND.knuckles[1]),
        knuckle = joint(x * 1.02, THICK[0] * fat, [y + up, z]);
      parts.push({ palm: true, a: joint(wx + x * 0.62, 0.0135, [wrist.y - 0.005, wrist.z - 0.006]), b: { ...knuckle, r: 0.0135 * fat } });
      return chain([knuckle, ...THICK.slice(1).map(r => joint(x, r * fat))], { finger: true, of: k });
    });
    for (const [x0, x1, deg, off, r0, r1] of PADS)
      parts.push({ palm: true, a: joint(x0, r0, [wrist.y - 0.013, wrist.z - 0.016]), b: joint(x1, r1, around(bar, deg, off)) });
    const thumb = chain(
      THUMB.x.map((x, i) => joint(x, THUMB.thick[i], i ? undefined : [bar.high + THUMB.root[0], bar.back + THUMB.root[1]])),
      { thumb: true }
    );
    // the wrist: a ball that fills the end of the sleeve, whichever way the arm leaves
    const { x, y, z } = wrist;
    parts.push({ wrist: true, a: { x, y: y - 0.002, z, r: 0.0265 }, b: { x, y: y + 0.002, z, r: 0.0265 } });
    const outlines = [...FINGERS.map(([x]) => x), THUMB.x[1]].map(at),
      now = { ...bar };
    function set(grip = 0, roll = 0, up = 0) {
      const to = grip < 0 ? GRIP.push : GRIP.cup,
        k = Math.abs(grip),
        c = Math.cos(roll),
        s = Math.sin(roll);
      // the hand has rolled round the bar: work out the joints round the bar as it is, then see them from the hand
      const bend = (list, outline, long, gaps, way) => {
        now.back = lerp(outline.back, bar.back, up);
        let at = turned([list[0].y, list[0].z], c, s);
        for (let i = 1; i < list.length; i++) {
          at = onward(now, at, long(i), list[i].r + lerp(GRIP.rest[gaps][i - 1], to[gaps][i - 1], k), way);
          [list[i].y, list[i].z] = turned(at, c, -s);
        }
      };
      fingers.forEach((list, n) => bend(list, outlines[n], i => LENGTHS[i - 1] * FINGERS[n][1], 'fingers', -1));
      bend(thumb, outlines[4], i => Math.sqrt(THUMB.lengths[i - 1] ** 2 - (THUMB.x[i] - THUMB.x[i - 1]) ** 2), 'thumb', 1);
    }
    set();
    return { parts, wrist, set, fingers, thumb };
  }
  /* The hand for the bar of the glider that is flown. more: m that the bar is drawn thicker (High, Low and phones). The same one every time, so set() it
     before you read it. */
  const SLANT = 0.81, // (the cosine of the angled part's 36 degrees: x runs along that, t across the glider)
    HALF = 0.7; // m: half the bar's length, about the same on every glider
  const STRAIGHT = 72; // deg: the angle over the bar at which a forearm goes on straight from the palm (from the knuckles to the wrist, see HAND)
  const forms = {};
  function now(more = 0) {
    const T = SW.baseTube,
      key = `${T ? T.key : ''} ${more}`;
    if (forms[key]) return forms[key];
    const { hand = [0.0175, 0.0175] } = T ? T.bar : {},
      bar = { front: hand[0] + more, back: hand[0] + more, high: hand[1] + more },
      t = x => T.HAND + (x * SLANT) / HALF;
    if (!T || T.bar.round) return (forms[key] = form(bar));
    return (forms[key] = form(bar, x => ({ ...bar, back: Math.max(bar.back, T.width(t(x))[1] + more) })));
  }

  /* ---------- What they do ---------- */
  const mine = { [-1]: { at: 0, speed: 0 }, 1: { at: 0, speed: 0 } }; // the grip of your left and right hand, and how quickly it changes (1/s)
  // Each frame: your hands follow the input over dt seconds. (The exact answer for a weight on a spring that just doesn't swing past, for any dt.)
  function step(dt) {
    if (!(dt > 0)) return;
    for (const sd of [-1, 1]) {
      const h = mine[sd],
        want = clamp((input.pitch || 0) + sd * FEEL.roll * (input.roll || 0), -1, 1),
        off = h.at - want,
        go = (h.speed + FEEL.quick * off) * dt,
        fade = Math.exp(-FEEL.quick * dt);
      h.speed = (h.speed - FEEL.quick * go) * fade;
      h.at = want + (off + go) * fade;
    }
  }
  const grip = sd => mine[sd].at;
  // How much v is over 0, beginning softly.
  const over = v => WRIST.soft * Math.log1p(Math.exp(v / WRIST.soft));
  /* How the hand of an arm lies. at: that arm's places (glider-model.js armPlaces), with its hand and elbow known. Sets at.x, y, z: the directions of
     glider-model.js handWay, turned and rolled round the bar by its grip and its forearm; at.roll: by how much it rolled (rad); at.wrist.
     own: it is one of yours. The other pilots' hands lie as they are. */
  const _x = new V3();
  function lay(sd, up, own, at) {
    const { hand, elbow, x, y, z, wrist } = at;
    handWay(sd, up, x, y, z);
    at.roll = 0;
    if (own) {
      // the forearm, seen from the hand: how much of it leaves outward, along the bar, and at what angle over the bar (0 straight up, 90 straight back)
      _x.subVectors(elbow, hand).normalize();
      const out = _x.dot(x) * sd,
        [dy, dz] = [_x.dot(y), _x.dot(z)],
        g = grip(sd),
        rolled = GRIP[g < 0 ? 'push' : 'cup'].roll * Math.abs(g),
        bent = STRAIGHT - (Math.atan2(dz, dy) / RAD - rolled), // deg: how far the wrist would be bent back
        more = Math.hypot(dy, dz) * (over(-bent - WRIST.forward) - over(bent - WRIST.back)),
        roll = (at.roll = (rolled + clamp(more, -WRIST.most, WRIST.most)) * RAD),
        turn = FEEL.turn * out * sd * RAD;
      _x.copy(x);
      x.multiplyScalar(Math.cos(turn)).addScaledVector(z, -Math.sin(turn));
      z.multiplyScalar(Math.cos(turn)).addScaledVector(_x, Math.sin(turn));
      _x.copy(y);
      y.multiplyScalar(Math.cos(roll)).addScaledVector(z, Math.sin(roll));
      z.multiplyScalar(Math.cos(roll)).addScaledVector(_x, -Math.sin(roll));
    }
    const w = now().wrist;
    wrist
      .copy(hand)
      .addScaledVector(x, w.x * sd)
      .addScaledVector(y, w.y)
      .addScaledVector(z, w.z);
  }

  /* ---------- As a mesh ----------
     Every stick is a round one with round ends. seg: corners in a ring; ends: rings from the thick of an end to its point. more: as in now().
     Returns { geometry, shape(grip, roll, up) }: shape bends it to a grip (as set does), and does nothing when that is as it was. */
  function glove(seg, ends, more = 0) {
    const geometry = new THREE.BufferGeometry(),
      count = now(more).parts.length,
      rings = 2 * ends + 2,
      each = rings * seg,
      pos = new Float32Array(count * each * 3),
      nor = new Float32Array(count * each * 3),
      idx = [];
    for (let k = 0; k < count; k++)
      for (let j = 0; j + 1 < rings; j++)
        for (let i = 0; i < seg; i++) {
          const a = k * each + j * seg + i,
            b = k * each + j * seg + ((i + 1) % seg);
          idx.push(a, b, a + seg, b, b + seg, a + seg);
        }
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geometry.setIndex(idx);
    const D = new V3(),
      A = new V3(),
      B = new V3(),
      N = new V3();
    let was = null; // the hand, grip, roll and place it has the shape of
    function shape(grip, roll, up) {
      const hand = now(more);
      if (was && was[0] === hand && Math.abs(was[1] - grip) < 0.002 && Math.abs(was[2] - roll) < 0.002 && Math.abs(was[3] - up) < 0.01)
        return;
      was = [hand, grip, roll, up];
      hand.set(grip, roll, up);
      let o = 0;
      for (const { a, b } of hand.parts) {
        D.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
        A.set(1, 0, 0).addScaledVector(D, -D.x).normalize();
        B.crossVectors(D, A);
        for (let j = 0; j < rings; j++) {
          const end = j <= ends ? a : b,
            lift = ((j <= ends ? j / ends - 1 : (j - ends - 1) / ends) * Math.PI) / 2, // of the ring over the thick of its end: -90 deg .. 90 deg
            c = Math.cos(lift),
            s = Math.sin(lift);
          for (let i = 0; i < seg; i++, o += 3) {
            const t = (i / seg) * 2 * Math.PI;
            N.copy(A)
              .multiplyScalar(c * Math.cos(t))
              .addScaledVector(B, c * Math.sin(t))
              .addScaledVector(D, s);
            nor[o] = N.x;
            nor[o + 1] = N.y;
            nor[o + 2] = N.z;
            pos[o] = end.x + N.x * end.r;
            pos[o + 1] = end.y + N.y * end.r;
            pos[o + 2] = end.z + N.z * end.r;
          }
        }
      }
      geometry.attributes.position.needsUpdate = geometry.attributes.normal.needsUpdate = true;
    }
    shape(0, 0, 0);
    geometry.boundingSphere = new THREE.Sphere(new V3(0, 0.03, 0.03), 0.14); // (big enough for every grip)
    return { geometry, shape };
  }

  /* ---------- For a hand of one piece ----------
     Six pieces of the hand move against its palm: three of the fingers, three of the thumb. All four fingers follow the middle one. bend(hand, grip, roll, up, out)
     gives for each of them [cosine, sine, y, z]: how it turned about x since the resting grip, as in turned(), and how far it moved then. */
  const PIECES = 6,
    pieces = hand => [hand.fingers[1], hand.thumb].flatMap(list => [0, 1, 2].map(i => [list[i], list[i + 1]]));
  function bend(hand, grip, roll, up, out) {
    if (!hand.resting) {
      hand.set();
      hand.resting = pieces(hand).map(([a, b]) => [a.y, a.z, Math.atan2(b.z - a.z, b.y - a.y)]);
    }
    hand.set(grip, roll, up);
    pieces(hand).forEach(([a, b], i) => {
      const [y, z, was] = hand.resting[i],
        by = Math.atan2(b.z - a.z, b.y - a.y) - was,
        c = Math.cos(by),
        s = Math.sin(by),
        [ty, tz] = turned([y, z], c, s);
      out[i] = [c, s, a.y - ty, a.z - tz];
    });
    return out;
  }

  return { FEEL, GRIP, HAND, PIECES, form, now, step, grip, lay, glove, bend };
})();
