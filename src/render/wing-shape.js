/* The wings with an undersail: the Sport 3, the Gecko, the Litespeed RX and the T3, each with its own outline, tips, battens and undersail, and how tight each sail is.
   Every graphics level takes the shape from here (the single sheets of the Falcon and the Alpha: render/airframe.js).

   Where the shapes come from: measured on the makers' own drawings of the sail seen from straight above, and checked against their published span and
   area (tests/wing-shape.cjs). Sport 3 155: Wills Wing's Glider Builder. Litespeed RX 4: Moyes' colour selector. T3 144: Wills Wing's
   colour selector (11 battens and 4 short ones a side, the tip flat across its last tenth; docs/T3.md). The Gecko 155 has no drawing to
   measure yet: its outline is the Sport 3's (the two have the same area and nearly the same span and nose angle), swept to Moyes' nose angle of 124
   degrees, with Moyes' eight battens a side and an undersail from 70% of the chord at the keel to 90% at the tip (docs/GECKO.md).

   How a sail moves. The better the glider, the tighter its cloth: see CLOTH.
     puff      m that the cloth stands up between two battens
     flutter   how much the back edge trembles in the wind: 0 not at all, 1 as on the Falcon
     washout   how much the back edge rises toward the tips, as part of the chord there
   A glider with VG has two values, [loose, full]: the rope pulls the sail tight (sim/vg.js), and it gets flatter between the battens and twists less.

   Places on a wing. s: 0 the middle .. 1 the tip; u: the same with a sign, -1 the left tip; c: 0 the front edge .. 1 the back edge; tight: 0 the VG
   loose .. 1 full. Everything is in the frame of the glider's rig (render/glider-model.js): x to the right, y up, z back, half the span HALF m, before
   the rig is scaled to a glider's size.

   To change: OUTLINES (m, on the real glider) and CLOTH.
   Uses: util/util.js, THREE (three.js r128, loaded from index.html).
   Used by: render/airframe.js, glider-model.js, crash-fx.js, parked-gliders.js, sails.js, glory.js, config/gliders.js, render/ultra/craft.js,
     craft-sail.js, craft-gear.js, craft-frame.js.
*/
(function () {
  'use strict';
  const { lerp, smooth, clamp } = SW.util,
    Vec = THREE.Vector3;
  const HALF = 5.3, // m: half the span, as the rig is built (SPAN in glider-model.js)
    NOSE = -2.5, // z of the nose in the rig
    KEEL_TOP = -0.008; // m: the undersail is sewn to the keel here

  /* front, back: how far the edges are behind the nose (m), as [s, m]; joined by a smooth curve.
     battens: s of the battens that show on top. short: s of the short ones between them at the back edge.
     under: where the undersail ends, as [s, part of the chord].
     span, area: the whole wing (m, m2), as its maker gives them.
     seams: the two seams across the undersail. Each runs straight from the keel (m behind the nose) to the tip (s, m).
     cross: s where the crossbar and the side wires meet the front edge.   keel: m from the nose to the end of the keel.
     thick: the wing's thickness, part of the chord.   root: m that the back edge is higher than the front one, in the middle. */
  // prettier-ignore
  const OUTLINES = {
    sport: {
      span: 9.6,
      area: 14.4,
      front: [[0, 0], [0.18, 0.453], [0.371, 0.933], [0.567, 1.427], [0.699, 1.78], [0.8, 2.075], [0.9, 2.413], [0.956, 2.747], [1, 3.1]],
      back: [[0, 2.18], [0.035, 2.195], [0.18, 2.368], [0.325, 2.577], [0.472, 2.781], [0.618, 2.991], [0.764, 3.202], [0.85, 3.288], [0.908, 3.335], [0.969, 3.28], [1, 3.1]],
      battens: [0.035, 0.18, 0.325, 0.472, 0.618, 0.764, 0.908],
      short: [0.545, 0.691, 0.836],
      under: [[0, 0.8], [0.2, 0.83], [0.62, 0.86], [0.8, 0.84], [1, 0.8]],
      seams: [[1.427, [0.951, 3.06]], [1.533, [0.951, 3.16]]],
      cross: 0.567,
      keel: 3.6,
      thick: 0.108,
      root: 0.08
    },
    gecko: {
      span: 9.66,
      area: 14.4,
      front: [[0, 0], [0.18, 0.462], [0.371, 0.952], [0.567, 1.456], [0.699, 1.816], [0.8, 2.117], [0.9, 2.462], [0.956, 2.803], [1, 3.163]],
      back: [[0, 2.171], [0.035, 2.188], [0.155, 2.338], [0.28, 2.519], [0.405, 2.702], [0.53, 2.885], [0.655, 3.073], [0.78, 3.254], [0.85, 3.329], [0.905, 3.379], [0.969, 3.336], [1, 3.163]],
      battens: [0.035, 0.155, 0.28, 0.405, 0.53, 0.655, 0.78, 0.905],
      short: [],
      under: [[0, 0.7], [0.3, 0.74], [0.62, 0.82], [0.85, 0.88], [1, 0.9]],
      seams: [[1.2, [0.951, 3.1]], [1.3, [0.951, 3.2]]],
      cross: 0.567,
      keel: 3.58,
      thick: 0.108,
      root: 0.08
    },
    rx: {
      span: 10.27,
      area: 13.9,
      front: [[0, 0], [0.25, 0.65], [0.5, 1.299], [0.75, 1.949], [0.86, 2.236], [0.891, 2.33], [0.949, 2.605], [1, 2.994]],
      back: [[0, 1.91], [0.088, 2.03], [0.164, 2.142], [0.248, 2.27], [0.337, 2.436], [0.436, 2.6], [0.535, 2.769], [0.632, 2.94], [0.727, 3.091], [0.823, 3.201], [0.924, 3.225], [0.97, 3.13], [1, 2.994]],
      battens: [0.04, 0.088, 0.164, 0.248, 0.337, 0.436, 0.535, 0.632, 0.728, 0.823, 0.924],
      short: [],
      under: [[0, 0.92], [0.5, 0.91], [1, 0.88]],
      seams: [[1.17, [0.985, 2.93]], [1.31, [0.985, 3.03]]],
      cross: 0.53,
      keel: 3.48,
      thick: 0.104,
      root: 0.06
    },
    t3: {
      span: 10.0,
      area: 13.4,
      front: [[0, 0], [0.25, 0.612], [0.5, 1.224], [0.75, 1.836], [0.864, 2.115], [0.896, 2.222], [0.928, 2.401], [0.95, 2.545], [0.971, 2.742], [0.986, 2.9], [1, 3.118]],
      back: [[0, 1.89], [0.023, 1.9], [0.097, 1.98], [0.172, 2.088], [0.246, 2.204], [0.321, 2.321], [0.416, 2.473], [0.511, 2.625], [0.606, 2.778], [0.701, 2.93], [0.797, 3.038], [0.848, 3.082], [0.896, 3.118], [1, 3.118]],
      battens: [0.023, 0.095, 0.17, 0.244, 0.319, 0.414, 0.511, 0.606, 0.701, 0.797, 0.892],
      short: [0.559, 0.654, 0.751, 0.848],
      under: [[0, 0.93], [0.5, 0.92], [1, 0.9]],
      seams: [[1.15, [0.985, 3.0]], [1.29, [0.985, 3.08]]],
      cross: 0.51,
      keel: 3.3,
      thick: 0.104,
      root: 0.06
    }
  };
  const CLOTH = {
    alpha: { puff: 0.055, flutter: 1.7 },
    falcon: { puff: 0.038, flutter: 1 },
    malibu: { puff: 0.038, flutter: 1 },
    sport: { puff: [0.017, 0.004], flutter: 0, washout: [0.16, 0.085] },
    gecko: { puff: [0.016, 0.003], flutter: 0, washout: [0.16, 0.07] },
    rx: { puff: [0.011, 0.002], flutter: 0, washout: [0.13, 0.05] },
    t3: { puff: [0.011, 0.002], flutter: 0, washout: [0.13, 0.05] }
  };
  // How far the back edge trembles (m) at airspeed v (m/s) for a flutter of 1, and in a stall
  const TREMBLE = { still: 0.004, byWind: 0.0011, stall: 0.05 };

  // A curve through a table of [x, y], without overshoot
  function curve(table) {
    const n = table.length - 1,
      step = i => (table[i + 1][1] - table[i][1]) / (table[i + 1][0] - table[i][0]),
      slope = i => {
        if (i === 0) return step(0);
        if (i === n) return step(n - 1);
        const a = step(i - 1),
          b = step(i);
        return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
      },
      slopes = table.map((_, i) => slope(i));
    return x => {
      let k = 0;
      while (k < n - 1 && x > table[k + 1][0]) k++;
      const [x0, y0] = table[k],
        [x1, y1] = table[k + 1],
        h = x1 - x0,
        t = clamp((x - x0) / h, 0, 1),
        t2 = t * t,
        t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * slopes[k] + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * slopes[k + 1];
    };
  }
  // The wing section of a thickness of 1: half its height at c
  const foil = c => 5 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);

  /* ---------- One wing ---------- */
  const wings = {};
  // The wing of glider `key`, or null if it has no undersail
  function of(key) {
    if (wings[key] !== undefined) return wings[key];
    const L = OUTLINES[key];
    if (!L) return (wings[key] = null);
    const deep = L.area / 20.7 / (L.span / 10.6), // real m to one of the rig, front to back (as sizeRig in config/gliders.js)
      front = curve(L.front),
      back = curve(L.back),
      ends = [0, ...L.battens, 1],
      // battens passed so far, evenly from one to the next: a whole number on each
      rib = s => {
        let k = 0;
        while (k < ends.length - 2 && s > ends[k + 1]) k++;
        return k + (s - ends[k]) / (ends[k + 1] - ends[k]);
      };
    return (wings[key] = {
      key,
      ...L,
      deep,
      front: s => NOSE + front(s) / deep,
      back: s => NOSE + back(s) / deep,
      frontM: front, // (m behind the nose)
      backM: back,
      low: curve(L.under),
      rib,
      // real m from the batten before s to the one after it
      bay: s => {
        const k = Math.min(ends.length - 2, Math.floor(rib(Math.min(s, 0.9999))));
        return ((ends[k + 1] - ends[k]) * L.span) / 2;
      },
      tail: [0, ...[...L.battens, ...L.short].sort((a, b) => a - b), 1],
      keelEnd: NOSE + L.keel / deep
    });
  }
  const frontY = s => -0.16 * s * s; // (as on every glider: the frame and the wires hang on it)

  // A point of the wing. sign: 1 the upper skin, -1 the undersail
  function skin(W, sign, u, c, tight, out) {
    const s = Math.abs(u),
      { puff, washout } = CLOTH[W.key],
      z0 = W.front(s),
      chord = Math.max(0, W.back(s) - z0) * W.deep, // m
      up = Math.sin((W.rib(s) % 1) * Math.PI), // 0 on a batten .. 1 between two
      stands = lerp(puff[0], puff[1], tight) * up * up * smooth(0, 0.25, c) * smooth(0, 0.6, chord),
      // the back edge is drawn in between the battens, the less the tighter: with the VG full it is a clean line
      k = W.tail.findIndex(t => t >= s),
      drawn = k < 1 ? 0 : Math.sin((Math.PI * (s - W.tail[k - 1])) / (W.tail[k] - W.tail[k - 1])),
      wide = k < 1 ? 0 : W.tail[k] - W.tail[k - 1],
      z1 = W.back(s) - (0.28 * wide * drawn * drawn * (1 - tight) * smooth(0.99, 0.9, s)) / W.deep,
      backY = frontY(s) + W.root * (1 - s) + lerp(washout[0], washout[1], tight) * chord * s ** 1.5,
      arch = 0.05 * chord * Math.sin(Math.PI * Math.pow(c, 0.75)),
      end = W.low(s),
      shut = smooth(end * 0.55, end, c), // the undersail comes up to the upper skin toward its end
      half = W.thick * chord * foil(c) * (sign > 0 ? 1 : 0.62 * (1 - shut) - 0.95 * shut);
    let y = lerp(frontY(s), backY, c) + arch + sign * half + sign * stands * (sign > 0 ? 1 : 0.4);
    if (sign < 0 && y > KEEL_TOP) y = lerp(y, KEEL_TOP, Math.exp(-((s / 0.03) ** 2)) * smooth(0.01, 0.09, c));
    return out.set(u * HALF, y, lerp(z0, z1, c));
  }

  /* ---------- Its shape in triangles ----------
     step: columns from one batten to the next; top, low: rows on the upper skin and the undersail; scale: the rig's, for a shape in real metres.
     The points carry:
       uv      the place in the sail's picture: the upper half of it is the upper skin, the lower half the undersail (render/glider-model.js drawSail)
       aFlap   how much of the flutter of the back edge this point has, 0 .. 1
       aTight, aTightN   what is added to the place and the normal with the VG pulled all the way
       aWing   u, c, side (1 upper, -1 lower), where the undersail ends        aRib   battens passed (rib), m between two, the chord (m) */
  function columns(W, step) {
    const ends = [0, ...W.battens, 1],
      half = [0];
    for (let i = 1; i < ends.length; i++) {
      const wide = ends[i] - ends[i - 1],
        n = i === ends.length - 1 ? Math.max(4, step) : wide < 0.06 ? Math.max(1, step >> 1) : step;
      for (let k = 1; k <= n; k++) half.push(ends[i - 1] + (wide * k) / n);
    }
    return [
      ...half
        .slice(1)
        .reverse()
        .map(s => -s),
      ...half
    ];
  }
  function build(W, { step, top, low, scale = null }) {
    const us = columns(W, step),
      wide = us.length,
      list = { position: [], normal: [], uv: [], aFlap: [], aTight: [], aTightN: [], aWing: [], aRib: [] },
      idx = [],
      p = new Vec(),
      q = new Vec(),
      a = new Vec(),
      b = new Vec(),
      n = [new Vec(), new Vec()],
      at = (sign, u, c, tight, out) => {
        skin(W, sign, u, c, tight, out);
        return scale ? out.multiply(scale) : out;
      };
    // The normal of a skin; at the very front both skins meet in one round edge
    const slope = (sign, u, c, tight, out) => {
      const e = 0.0015;
      a.copy(at(sign, Math.min(1, u + e), c, tight, q)).sub(at(sign, Math.max(-1, u - e), c, tight, b));
      if (c > 0) out.copy(at(sign, u, Math.min(1, c + 0.004), tight, q)).sub(at(sign, u, Math.max(0, c - 0.004), tight, b));
      else out.set(0, sign, 0);
      out.cross(a);
      if (c > 0 && sign < 0) out.negate();
      if (out.lengthSq() < 1e-14) out.set(0, sign, 0);
      out.normalize();
      if (c === 0 && out.z > 0) out.negate();
      return out;
    };
    for (const [sign, rows] of [
      [1, top],
      [-1, low]
    ]) {
      const base = list.position.length / 3;
      for (let j = 0; j <= rows; j++) {
        const k = j / rows,
          part = k * k * (1.6 - 0.6 * k); // (closer together at the front, where it curves most)
        us.forEach((u, i) => {
          const s = Math.abs(u),
            inner = Math.sign(u) * Math.min(s, 0.997), // (the tip is one point: its light comes from just beside it)
            c = part * (sign > 0 ? 1 : W.low(s));
          at(sign, u, c, 0, p);
          list.position.push(p.x, p.y, p.z);
          const loose = [p.x, p.y, p.z];
          at(sign, u, c, 1, p);
          list.aTight.push(p.x - loose[0], p.y - loose[1], p.z - loose[2]);
          slope(sign, inner, c, 0, n[0]);
          slope(sign, inner, c, 1, n[1]).sub(n[0]);
          list.normal.push(n[0].x, n[0].y, n[0].z);
          list.aTightN.push(n[1].x, n[1].y, n[1].z);
          list.uv.push(u * 0.5 + 0.5, (1 - c) * 0.5 + (sign > 0 ? 0.5 : 0));
          list.aFlap.push(sign > 0 ? c * c : 0);
          list.aWing.push(u, c, sign, W.low(s));
          list.aRib.push(W.rib(s), W.bay(s), Math.max(0.02, W.backM(s) - W.frontM(s)));
          if (j === rows || i === wide - 1) return;
          const v = base + j * wide + i,
            w = v + wide;
          if (sign > 0) idx.push(v, w, v + 1, v + 1, w, w + 1);
          else idx.push(v, v + 1, w, v + 1, w + 1, w);
        });
      }
    }
    const g = new THREE.BufferGeometry(),
      sizes = { uv: 2, aFlap: 1, aWing: 4 };
    for (const [name, data] of Object.entries(list)) g.setAttribute(name, new THREE.Float32BufferAttribute(data, sizes[name] || 3));
    g.setIndex(idx);
    return g;
  }

  /* ---------- For everything that hangs on a wing or needs its outline ---------- */
  // Glider `key`'s edges as numbers for a shader: [front z, back z] of the rig at EDGES even steps from the middle to the tip
  const EDGES = 17,
    tables = {};
  function edges(key) {
    if (tables[key]) return tables[key];
    const W = of(key),
      out = new Float32Array(EDGES * 2);
    for (let i = 0; i < EDGES; i++) {
      const s = i / (EDGES - 1);
      out[i * 2] = W ? W.front(s) : NOSE + 2.9 * s;
      out[i * 2 + 1] = W ? W.back(s) : 0.95 - 0.1 * s;
    }
    return (tables[key] = out);
  }
  SW.wing = {
    HALF,
    EDGES,
    CLOTH,
    of,
    skin,
    build,
    edges,
    // Where a seam of the undersail runs: which part of the chord it is at, at s
    seam(W, i, s) {
      const [root, [tip, end]] = W.seams[i],
        z = root + ((end - root) * s) / tip;
      return clamp((z - W.frontM(s)) / Math.max(0.02, W.backM(s) - W.frontM(s)), 0, 1);
    },
    // Where the side wires end under the front edge, and those from the kingpost on top of it. sd: -1 left, 1 right
    wireEnd(key, sd, sign, out) {
      const W = of(key);
      return W ? skin(W, sign, sd * W.cross, 0.1, 0, out) : out.set(sd * HALF * 0.55, sign > 0 ? -0.05 : -0.1, sign > 0 ? -0.9 : -0.85);
    },
    keelEnd: key => (of(key) ? of(key).keelEnd : 1.32),
    flutter: key => (CLOTH[key] || CLOTH.falcon).flutter,
    // How far the back edge of glider `key` trembles (m)
    tremble: (key, v, stalled) => SW.wing.flutter(key) * (stalled ? TREMBLE.stall : TREMBLE.still + TREMBLE.byWind * clamp(v, 0, 35))
  };
})();
