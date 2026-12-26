/* Max graphics: the trees near you.
   The places, sizes and kinds of the trees are forest.js's; this file gives them other shapes and another material:
     - A tree is grown as a skeleton (hardwood, pineTree): a trunk with a flare at its foot, limbs, side branches, and a crown of leafy domes set
       with sprays. How much light reaches each spray, and from where, is worked out once (seen). The three levels of detail come from the same
       skeleton, so a tree keeps its shape when one takes over from another.
     - The trees within NEAR m of the camera are drawn whole: every branch, leaves as bent sprays (max-leaves.js has their pictures), one mesh
       for each kind, filled anew as you move (near, frame). In their patches those same trees fade out in the shader (uNear).
     - Leaves are lit one by one: a leaf that faces the sun is bright, one with the sun behind it glows, and what is deep in the crown is dim.
     - Sizes of leaves and trunks are true metres however the game stretches a tree (attribute corner).
     - The leaves move with the wind and the lift that are there (tree-air.js).
   Beside the trees grow bushes (under), under them ferns, and bushes on the ledges of the cliff (ledges). You cannot hit them.

   To change: NEAR (m), DETAIL (how many sprays and how large at each level), PICK (colours), under and ferns (how many, how high).
   Uses: render/ultra/core.js, tree-air.js, textures.js, max-leaves.js, util/util.js, render/cloud-shade.js, THREE. Used by: render/ultra/forest.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    { makeRand, lerp, smooth, hash } = SW.util,
    V3 = THREE.Vector3;
  const FAR = 750, // m
    NEAR = 40, // m: whole trees within this of the camera
    BAND = 5, // m: over which one form fades into the other
    MOST = 260; // whole trees of one kind at most
  // The levels of detail. Sprays: every how many-th of the skeleton's, their half size (m)
  const DETAIL = [
    { every: 1.05, half: 0.75 }, // whole
    { every: 2.9, half: 1.22 }, // to 270 m (forest.js: LOD)
    { every: 12, half: 2.2 }, // to FAR
    { every: 28, half: 3.1 } // beyond, single trees only
  ];

  /* ---------- Shapes ---------- */
  const CORE = -60; // uv.x of the inside of a crown, about; and uv.y: its place on a leaf picture that is laid through it aslant
  function builder() {
    const pos = [],
      corner = [],
      nor = [],
      uv = [],
      aux = [], // r: how much light reaches it, g: how much the wind moves it, b: random (bark: 0 oak, 1 pine)
      idx = [];
    const at = () => pos.length / 3;
    const put = (p, c, n, u, v, a, b, d) => {
      pos.push(p.x, p.y, p.z);
      corner.push(c.x, c.y, c.z);
      nor.push(n.x, n.y, n.z);
      uv.push(u, v);
      aux.push(a, b, d);
    };
    const q = new V3(),
      m = new V3(),
      side = new V3(),
      face = new V3();
    return {
      /* A spray at b (tree units) that reaches out along d, its face toward f, lit as a part of a round crown whose surface faces n there.
         half: half its size (m). bend 1: folded along its twig and drooping at the tip; 0: one flat card, centred on b. */
      spray(b, d, f, n, half, cell, light, sway, rnd, bend) {
        side.crossVectors(d, f).normalize();
        face.crossVectors(side, d).normalize();
        const flip = rnd > 0.5 ? -1 : 1,
          { cols: CO, rows: RO } = X.LEAF_ATLAS,
          x0 = (cell % CO) / CO,
          y0 = 1 - (Math.floor(cell / CO) + 1) / RO,
          cols = bend ? [-1, 0, 1] : [-1, 1],
          rows = bend ? [0, 0.5, 1] : [0, 1],
          i0 = at();
        for (const v of rows)
          for (const u of cols) {
            q.copy(d)
              .multiplyScalar((bend ? 2 * v : 2 * v - 1) * half)
              .addScaledVector(side, u * half)
              .addScaledVector(face, bend ? -half * (0.3 * Math.abs(u) + bend * v * v) : 0);
            m.copy(n)
              .addScaledVector(side, u * 0.34)
              .addScaledVector(d, (v - 0.5) * 0.6)
              .normalize();
            put(
              b,
              q,
              m,
              x0 + (0.004 + 0.992 * (0.5 + 0.5 * u * flip)) / CO,
              y0 + (0.004 + 0.992 * v) / RO,
              light,
              sway * (0.4 + 0.6 * v),
              rnd
            );
          }
        const w = cols.length;
        for (let j = 0; j + 1 < rows.length; j++)
          for (let i = 0; i + 1 < w; i++) {
            const k = i0 + j * w + i;
            idx.push(k, k + 1, k + w, k + 1, k + w + 1, k + w);
          }
      },
      // A branch through pts, r(t) thick (m), t 0..1 along it. around: bark pictures round it; tall: m of tree for one picture along it
      limb(pts, r, sides, around, tall, pineBark, light) {
        const i0 = at();
        let run = 0;
        const X1 = new V3(),
          Z1 = new V3(),
          c = new V3(),
          n = new V3();
        pts.forEach((p, k) => {
          const d = new V3().subVectors(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(0, k - 1)]).normalize();
          if (k) run += pts[k].distanceTo(pts[k - 1]);
          else X1.set(Math.abs(d.x) > 0.9 ? 0 : 1, 0, Math.abs(d.x) > 0.9 ? 1 : 0);
          Z1.crossVectors(X1, d).normalize();
          X1.crossVectors(d, Z1).normalize();
          for (let i = 0; i <= sides; i++) {
            const a = (i / sides) * 6.28319,
              R = r(k / (pts.length - 1), a);
            n.set(0, 0, 0).addScaledVector(X1, Math.cos(a)).addScaledVector(Z1, Math.sin(a));
            put(p, c.copy(n).multiplyScalar(R), n, -1 - (i / sides) * around, run / tall, light(p), 0, pineBark);
          }
          if (k)
            for (let i = 0; i < sides; i++) {
              const j = i0 + (k - 1) * (sides + 1) + i;
              idx.push(j, j + sides + 1, j + 1, j + 1, j + sides + 1, j + sides + 2);
            }
        });
      },
      lump(c, r, light, detail = 0) {
        const g = new THREE.IcosahedronGeometry(1, detail),
          p = g.attributes.position,
          zero = new V3(),
          had = new Map(); // (three.js gives every face corners of its own; shared ones are a fifth of the work)
        for (let i = 0; i < p.count; i++) {
          m.fromBufferAttribute(p, i);
          const key = [m.x, m.y, m.z].map(v => Math.round(v * 1e4)).join();
          if (had.has(key)) {
            idx.push(had.get(key));
            continue;
          }
          had.set(key, at());
          idx.push(at());
          put(
            q.set(c.x + m.x * r.x, c.y + m.y * r.y, c.z + m.z * r.z),
            zero,
            m,
            CORE + 1.9 * m.x + 1.2 * m.z,
            2 * m.y + 1.1 * m.z - 0.7 * m.x,
            light,
            0,
            0.5
          );
        }
      },
      done() {
        const g = new THREE.BufferGeometry(),
          set = (name, a, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
        set('position', pos, 3);
        set('corner', corner, 3);
        set('normal', nor, 3);
        set('uv', uv, 2);
        set('aux', aux, 3);
        g.setIndex(idx);
        return g;
      }
    };
  }

  /* How much light reaches each spray, and from where. masses: [{ c, r }], the leafy bodies of the tree (ellipsoids). From every spray RAYS lines
     go out in all directions and lose light on their way through the masses. light: what arrives, 1 on the outside of the crown; n: the middle
     direction it comes from, which the sun is then held against. So domes have a sunny and a shady side, and the clefts between them are dark. */
  const RAYS = 72,
    THICK = 0.85; // how much a metre of leaves takes
  function seen(T, masses) {
    const rays = [];
    for (let i = 0; i < RAYS; i++) {
      const y = 1 - (2 * (i + 0.5)) / RAYS,
        q = Math.sqrt(1 - y * y);
      rays.push(new V3(Math.cos(i * 2.39996) * q, y, Math.sin(i * 2.39996) * q));
    }
    const sum = new V3(),
      stretch = 1.35; // (a tree is stretched sideways by about so much: s against s2 in forest.js)
    for (const s of T.sprays) {
      let all = 0;
      sum.set(0, 0, 0);
      for (const d of rays) {
        let through = 0;
        for (const { c, r } of masses) {
          // the piece of the line inside this ellipsoid: a t² + 2 b t + k = 0
          const x = (s.b.x - c.x) / r.x,
            y = (s.b.y - c.y) / r.y,
            z = (s.b.z - c.z) / r.z,
            dx = d.x / stretch / r.x,
            dy = d.y / r.y,
            dz = d.z / stretch / r.z,
            a = dx * dx + dy * dy + dz * dz,
            b = x * dx + y * dy + z * dz,
            k = x * x + y * y + z * z - 1,
            D = b * b - a * k;
          if (D <= 0) continue;
          const q = Math.sqrt(D),
            t1 = (-b + q) / a;
          if (t1 > 0) through += t1 - Math.max(0, (-b - q) / a);
        }
        const l = Math.exp(-THICK * through) * (d.y > 0 ? 1 : 1 + 0.55 * d.y); // (less comes up from below)
        all += l;
        sum.addScaledVector(d, l);
      }
      s.light = lerp(0.1, 1, smooth(0.02, 0.44, all / RAYS));
      if (sum.lengthSq() > 1e-6) s.n.lerp(sum.normalize(), 0.7).normalize();
    }
    return T;
  }

  /* The skeleton of a tree in the engine's size: 17 tall and 3.1 wide each way at scale 1.
     { limbs: [{ pts, r0, r1, big }], sprays: [{ b, d, f, n, light, size, inner }], masses } */
  function hardwood(seed) {
    const rnd = makeRand(seed),
      T = { limbs: [], sprays: [], masses: [], pine: 0 },
      // how far out the crown reaches at a height and a side of the tree
      reach = (y, a) =>
        3.6 *
        Math.sqrt(Math.max(0.02, 1 - Math.pow((y - 10.2) / (y > 10.2 ? 6.7 : 6.9), 2))) *
        (0.9 + 0.13 * Math.sin(a * 3 + seed) + 0.09 * Math.sin(a * 5 - seed * 2 + y * 0.6));
    const trunk = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      trunk.push(new V3(0.28 * Math.sin(t * 4 + seed) * t, -0.8 + 14.6 * t, 0.28 * Math.cos(t * 3.1 + seed * 3) * t));
    }
    const up = y => {
      const t = Math.min(8.999, Math.max(0, ((y + 0.8) / 14.6) * 9)),
        k = Math.floor(t);
      return trunk[k].clone().lerp(trunk[k + 1], t - k);
    };
    T.limbs.push({ pts: trunk, r0: 0.34, r1: 0.03, trunk: true });
    // The crown: domes of leaves (as a cauliflower has), each on a limb, large and small ones, round a looser middle
    const DOMES = 27;
    for (let i = 0; i < DOMES; i++) {
      const y = 1 - (1.72 * (i + 0.4)) / DOMES,
        a = i * 2.39996 + rnd() * 0.6,
        r = lerp(0.95, 1.55, rnd()) * (y > 0.8 ? 0.85 : 1),
        h = 10.3 + y * (6.75 - r * 1.15) + (rnd() - 0.5) * 0.5,
        R = Math.max(0, reach(h, a) - r * 0.86) * (0.9 + 0.2 * rnd());
      T.masses.push({ c: new V3(Math.cos(a) * R, h, Math.sin(a) * R), r: new V3(r, r * 1.22, r) });
    }
    const domes = T.masses.slice();
    T.masses.push({ c: new V3(0, 10.4, 0), r: new V3(1.7, 4.4, 1.7) });
    const spray = (b, d, n, size, inner) => {
      const depth = Math.min(1, Math.hypot(b.x / 3.7, (b.y - 10.4) / 6.6, b.z / 3.7));
      T.sprays.push({
        b,
        d: d
          .clone()
          .add(new V3((rnd() - 0.5) * 0.7, (rnd() - 0.45) * 0.6, (rnd() - 0.5) * 0.7))
          .normalize(),
        // leaves turn to the light: up and outward, no two sprays alike
        f: new V3(n.x * 0.75 + (rnd() - 0.5) * 0.95, n.y * 0.6 + 0.42, n.z * 0.75 + (rnd() - 0.5) * 0.95).normalize(),
        n: n.clone(),
        light: 1,
        sway: depth,
        size,
        inner
      });
    };
    // the domes' outsides
    const n = new V3();
    for (const [k, m] of domes.entries()) {
      const each = Math.round(19 * m.r.x);
      for (let i = 0; i < each; i++) {
        const y = 1 - (1.5 * (i + 0.5)) / each,
          a = i * 2.39996 + rnd() * 0.8 + k,
          q = Math.sqrt(1 - y * y);
        n.set(Math.cos(a) * q, y, Math.sin(a) * q);
        const b = m.c.clone().add(new V3(n.x * m.r.x, n.y * m.r.y, n.z * m.r.z).multiplyScalar(0.8 + 0.2 * rnd()));
        if (domes.some(o => o !== m && Math.hypot((b.x - o.c.x) / o.r.x, (b.y - o.c.y) / o.r.y, (b.z - o.c.z) / o.r.z) < 0.74)) continue; // (inside another dome)
        spray(b, new V3(n.x, 0.35 + n.y * 0.5, n.z), n, 0.95 + 0.2 * rnd(), false);
      }
    }
    // a limb to every other dome, twigs on it, and leaves that hang on those inside the crown
    const ends = domes
      .filter((m, i) => (i % 2 === 0 || m.c.y < 7) && Math.hypot(m.c.x, m.c.z) > 0.9) // (the trunk itself carries the top ones)
      .sort((p, q) => p.c.y - q.c.y);
    ends.forEach((m, i) => {
      const t = i / ends.length,
        p3 = m.c.clone(),
        y0 = Math.min(lerp(3.7, 12.4, t), p3.y - 0.7),
        p0 = up(y0),
        pts = [];
      for (let k = 0; k <= 5; k++) {
        const q = k / 5,
          p = p0.clone().lerp(p3, q);
        p.y += Math.sin(q * 3.1416) * lerp(-0.45, -0.7, t) + (k > 1 && k < 5 ? (rnd() - 0.5) * 0.3 : 0); // (out first, then up)
        p.x += k && k < 5 ? (rnd() - 0.5) * 0.4 : 0;
        p.z += k && k < 5 ? (rnd() - 0.5) * 0.4 : 0;
        pts.push(p);
      }
      T.limbs.push({ pts, r0: lerp(0.15, 0.07, t), r1: 0.022, from: y0 });
      const dir = p3.clone().sub(p0).normalize();
      for (let k = 0; k < 6; k++) {
        const q = 0.35 + (0.65 * (k + rnd() * 0.5)) / 6,
          j = Math.min(4, Math.floor(q * 5)),
          b = pts[j].clone().lerp(pts[j + 1], q * 5 - j),
          s = k % 2 ? 1 : -1,
          d = new V3(-dir.z * s, 0.2 + 0.5 * rnd(), dir.x * s).addScaledVector(dir, 0.8).normalize(),
          e = b.clone().addScaledVector(d, m.r.x * (0.75 + 0.4 * rnd()));
        T.limbs.push({
          pts: [
            b,
            b
              .clone()
              .lerp(e, 0.5)
              .add(new V3(0, -0.06, 0)),
            e
          ],
          r0: 0.035,
          r1: 0.007,
          twig: true
        });
        for (let w = 0; w < 3; w++)
          spray(
            b.clone().lerp(e, 0.4 + 0.3 * w),
            d.clone().addScaledVector(new V3(-d.z, 0, d.x), (w % 2 ? 1 : -1) * 0.8),
            new V3(d.x, 0.7, d.z).normalize(),
            0.9,
            true
          );
      }
    });
    return seen(T, T.masses);
  }
  function pineTree(seed) {
    const rnd = makeRand(seed),
      T = { limbs: [], sprays: [], masses: [], pine: 1 },
      trunk = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      trunk.push(new V3(0.12 * Math.sin(t * 5 + seed) * t, -0.8 + 17.2 * t, 0.12 * Math.cos(t * 4) * t));
    }
    T.limbs.push({ pts: trunk, r0: 0.29, r1: 0.02, trunk: true });
    const N = 44;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.4 * rnd()) / N,
        y = lerp(5.4, 16.2, t),
        a = i * 2.39996 + rnd() * 0.6,
        L = lerp(3.15, 0.4, Math.pow(t, 1.15)) * (0.72 + 0.42 * rnd()),
        rise = lerp(-0.1, 0.75, t) + (rnd() - 0.5) * 0.25,
        b = new V3(0, y, 0),
        d = new V3(Math.cos(a), rise, Math.sin(a)).normalize(), // (a whorl of five or so to a year's growth)
        e = b.clone().addScaledVector(d, L),
        m = b.clone().lerp(e, 0.5);
      m.y -= 0.12 * L;
      T.limbs.push({ pts: [b, m, e], r0: lerp(0.055, 0.02, t), r1: 0.01, from: y, twig: i % 2 });
      T.masses.push({ c: e.clone().lerp(b, 0.35), r: new V3(0.6 * L + 0.1, 0.42, 0.6 * L + 0.1) });
      const n = Math.max(4, Math.round(L * 5));
      for (let k = 0; k < n; k++) {
        const q = 0.32 + (0.68 * (k + 0.6)) / n,
          s = k % 2 ? 1 : -1,
          p = q < 0.5 ? b.clone().lerp(m, q * 2) : m.clone().lerp(e, q * 2 - 1);
        T.sprays.push({
          b: p,
          d: d
            .clone()
            .add(new V3(-d.z * s * (1 - q) * 1.6 + (rnd() - 0.5) * 0.4, 0.15 + 0.3 * rnd(), d.x * s * (1 - q) * 1.6 + (rnd() - 0.5) * 0.4))
            .normalize(),
          f: new V3((rnd() - 0.5) * 1.7, 1, (rnd() - 0.5) * 1.7).normalize(),
          n: new V3(d.x, 0.5, d.z).normalize(),
          light: lerp(0.45, 1, q) * lerp(0.7, 1, t),
          sway: 0.7 * q,
          size: lerp(0.86, 0.6, t)
        });
      }
    }
    return seen(T, T.masses);
  }
  // A bush: sprays from near the ground up. In the trees' units too: 17 tall at scale 1, so that one 1.7 m high has scale 0.1
  function bush(seed) {
    const rnd = makeRand(seed),
      T = { limbs: [], sprays: [], pine: 0, bush: true };
    for (let i = 0; i < 120; i++) {
      const a = i * 2.39996 + rnd(),
        y = 0.04 + 0.62 * Math.pow(rnd(), 1.15),
        R = 0.5 * Math.sqrt(rnd()) * (1.1 - 0.7 * y) + 0.05;
      T.sprays.push({
        b: new V3(Math.cos(a) * R, y, Math.sin(a) * R).multiplyScalar(17),
        d: new V3(Math.cos(a) * (1.1 - y), 0.45 + 0.7 * y, Math.sin(a) * (1.1 - y)).normalize(),
        f: new V3(Math.cos(a) * 0.4 + (rnd() - 0.5) * 1.3, 0.75, Math.sin(a) * 0.4 + (rnd() - 0.5) * 1.3).normalize(),
        n: new V3(Math.cos(a) * 0.7, 0.3 + 0.9 * y, Math.sin(a) * 0.7).normalize(),
        light: lerp(0.42, 1, smooth(0, 0.55, y)),
        sway: 3 * y,
        size: 1
      });
    }
    return T;
  }
  // A fern: fronds that arch out from one root, 17 tall as well
  function fern(seed) {
    const rnd = makeRand(seed),
      T = { limbs: [], sprays: [], pine: 0, bush: true };
    for (let i = 0; i < 7; i++) {
      const a = i * 0.898 + rnd() * 0.5;
      T.sprays.push({
        b: new V3(0, 0, 0),
        d: new V3(Math.cos(a), 0.55 + 0.5 * rnd(), Math.sin(a)).normalize(),
        f: new V3(-Math.cos(a) * 0.4, 1, -Math.sin(a) * 0.4).normalize(),
        n: new V3(Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3).normalize(),
        light: 0.85,
        sway: 2,
        size: 0.8 + 0.4 * rnd()
      });
    }
    return T;
  }
  const PINE_CELLS = ['pine', 'pineClump', 'pineBough'],
    LEAF_CELLS = [
      ['oak', 'oakClump', 'oakBough'],
      ['ash', 'ashClump', 'ashBough']
    ];
  // One level of detail of a skeleton. level: DETAIL's; cells: the names of its pictures: a twig, twig ends, a bough
  // woods: a tree among others, seen from above: without its lower leaves, which nobody sees
  function shape(T, level, cells, half = 1, woods = false) {
    const B = builder(),
      D = DETAIL[level],
      C = cells.map(c => X.CELLS[c]),
      light = p => lerp(0.95, 0.55, smooth(3, 8, p.y)) * lerp(0.55, 1, smooth(-0.6, 0.8, p.y));
    for (const l of T.limbs) {
      if (l.trunk) {
        const flare =
          level < 1
            ? (t, a) => 0.55 * Math.pow(Math.max(0, 1 - t * 9.2), 1.6) * (0.75 + 0.35 * Math.sin(a * 5 + T.sprays.length))
            : t => 0.4 * Math.max(0, 1 - t * 9);
        const R = (t, a) => lerp(l.r0, l.r1, Math.pow(t, 0.85)) * (1 + flare(t, a));
        if (level < 2)
          B.limb(level ? l.pts.filter((p, i) => i % 3 === 0) : finer(l.pts, 44), R, level ? 5 : 14, 3, T.pine ? 1.9 : 1.55, T.pine, light);
      } else if (level === 0 || (level === 1 && !l.twig && !woods && l.from < 7))
        B.limb(
          l.twig ? l.pts : level ? l.pts.filter((p, i) => i % 2 === 0 || i > 4) : finer(l.pts, 18),
          // (thicker where it leaves the trunk, but its open end is hidden inside)
          t => lerp(l.r0, l.r1, t) * (1 + (l.twig ? 0 : 0.6 * Math.exp(-t * 14))) * (l.twig ? 1 : smooth(-0.05, 0.09, t)),

          l.twig || level ? 3 : 8,
          1,
          T.pine ? 1.4 : 1.1,
          T.pine,
          light
        );
    }
    // the dark inside: it hides the crown's far side, which the graphics chip then need not paint
    if (level && !T.bush)
      if (T.pine) {
        if (level > 1) B.lump({ x: 0, y: 10.4, z: 0 }, { x: 0.9, y: 4.6, z: 0.9 }, 0.3);
      } else B.lump({ x: 0, y: 10.3, z: 0 }, { x: 2.05, y: 4.2, z: 2.05 }, 0.42, level < 2 ? 1 : 0);
    // (from a little way off only the outside of the crown is made of leaves: the lump inside does for the rest)
    const low = woods && level < 3 ? [0, 5.5, 8][level] : 0,
      from = level && T.masses && !T.bush ? T.sprays.filter(s => !s.inner && s.b.y > low && s.light > 0.2) : T.sprays,
      n = from.length / D.every,
      rnd = makeRand(n | 0);
    // the outermost first: they hide the inner ones, which then need not be painted
    const picked = [];
    for (let i = 0; i < n; i++) picked.push(from[Math.floor(i * D.every)]);
    picked.sort((a, b) => b.sway - a.sway);
    for (const [i, s] of picked.entries()) {
      const cell = level ? 2 : i % 5 === 4 ? 2 : i % 2;
      B.spray(
        s.b,
        s.d,
        s.f,
        s.n,
        D.half * half * s.size * (0.8 + 0.4 * rnd()),
        C[cell],
        s.light,
        s.sway,
        rnd(),
        level ? 0 : 0.12 + 0.3 * rnd()
      );
    }
    return B.done();
  }
  // The crown's shadow close to you: a few large sprays, for light and dark patches on the ground at a small cost
  function shade(T, cells) {
    const B = builder(),
      every = T.sprays.length / 58;
    for (let i = 0; i < 58; i++) {
      const s = T.sprays[Math.floor(i * every)];
      B.spray(s.b, s.d, s.f, s.n, 1.25, X.CELLS[cells[2]], 1, s.sway, (i * 0.618) % 1, 0);
    }
    B.limb(
      [new V3(0, -0.8, 0), new V3(0, 10, 0)],
      () => 0.25,
      4,
      1,
      1,
      0,
      () => 1
    );
    return B.done();
  }
  // A smooth line of n + 1 points. (Close by, long faces would also be drawn at a wrong depth: X.quickDepth)
  const finer = (pts, n) => new THREE.CatmullRomCurve3(pts).getPoints(n);
  // A crown as a few plain lumps: what a tree a little way off casts its shadow with
  function lumps(T) {
    const B = builder();
    if (T.pine) for (let i = 0; i < 4; i++) B.lump({ x: 0, y: 6.6 + i * 2.7, z: 0 }, { x: 2.5 - i * 0.6, y: 1.7, z: 2.5 - i * 0.6 }, 1);
    else for (const [i, m] of T.masses.entries()) if (i % 3 === 0) B.lump(m.c, m.r.clone().multiplyScalar(1.15), 1); // (the last one is the middle of the crown)
    B.limb(
      [new V3(0, -0.8, 0), new V3(0, 9, 0)],
      () => 0.25,
      4,
      1,
      1,
      0,
      () => 1
    );
    return B.done();
  }

  /* ---------- The material ---------- */
  const cam = { value: { x: 0, y: 0, z: 0 } }; // the camera's place
  const VERT = `attribute vec3 aux; attribute vec3 corner; varying vec3 vAux; varying vec2 vLeaf; varying vec3 vCrown; varying float vFade; varying float vFoot;
uniform float uTime; uniform vec3 uCamP; uniform float uReach; uniform float uNear;
${X.TREE_AIR_GLSL}`;
  const MOVE = `
#ifdef USE_INSTANCING
  vec3 swAt = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, swS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
#else
  vec3 swAt = vec3(0.0), swS = vec3(1.0);
#endif
  float swK = pow(swS.x * swS.x * swS.y, 0.3333);
  vec3 transformed = position + corner * swK / swS;
  vAux = aux; vLeaf = uv; vFade = 1.0; vFoot = position.y * swS.y;
  { vec4 sway = swSway(swAt.xz, max(position.y, 0.0) / 17.0, aux.g, aux.b); vAux.g = sway.w; // (tree-air.js: every plant here is 17 high before scaling)
#ifdef USE_INSTANCING
    sway.xyz = swTurn(instanceMatrix, sway.xyz);
#endif
    transformed += sway.xyz; }
  {
    if (uReach > 0.0) { float r = uReach * (0.7 + 0.24 * fract(sin(dot(swAt.xz, vec2(12.99, 78.23))) * 43758.5)), k = 1.0 - smoothstep(r, r + uReach * 0.06, distance(swAt, uCamP)); transformed = vec3(transformed.xz * k, transformed.y * k + 9.0 * (1.0 - k)).xzy; }
    if (uNear != 0.0) { float d = distance(uCamP, swAt + vec3(0.0, 8.0 * swS.y, 0.0)), r = abs(uNear);
      vFade = uNear > 0.0 ? smoothstep(r, r - ${BAND.toFixed(1)}, d) : smoothstep(r - ${(2 * BAND).toFixed(1)}, r - ${BAND.toFixed(1)}, d);
      if (vFade <= 0.0) transformed = vec3(0.0, -2.0, 0.0); } }`;
  /* The sun's shadow from two looks at the shadow picture instead of three.js's seventeen: enough for leaves and blades, whose edges are finer
     than any shadow's. */
  X.SHADE2_GLSL = `
float swShade2() {
  float lit = 1.0;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  vec3 s = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w; s.z += directionalLightShadows[0].shadowBias;
  if (min(s.x, s.y) > 0.0 && max(max(s.x, s.y), s.z) < 1.0) { vec2 e = vec2(0.6, 0.35) / directionalLightShadows[0].shadowMapSize;
    lit = 0.5 * (texture2DCompare(directionalShadowMap[0], s.xy + e, s.z) + texture2DCompare(directionalShadowMap[0], s.xy - e, s.z)); }
#endif
#ifdef SW_CRAFT_SHADE
  if (lit > 0.0) lit *= swCraftShade(); // the glider's shadow, and those of things farther off (sunlight.js)
#endif
  return lit * swHill(); // (render/hill-shade.js)
}
`;
  /* Haze and the clouds' shadows worked out at the corners instead of in every pixel: for things made of faces that are small for their distance,
     leaves and blades. Wrap a material with it after SW.cloudShade.add. */
  X.cornerAir = m => {
    const prev = m.onBeforeCompile,
      ground = X.clouds.SHADE_GLSL;
    m.onBeforeCompile = function (sh, r) {
      prev.call(this, sh, r);
      sh.vertexShader =
        'varying vec3 vClear; varying vec3 vHaze; uniform mat3 uCamM;\n' +
        X.GLSL +
        ground +
        sh.vertexShader.replace(
          '#include <fog_vertex>',
          `#include <fog_vertex>
  { float m = length(vSwV); vec3 d = uCamM * (vSwV / max(m, 1e-3)), t = swTau(d, m); vClear = exp(-t) * mix(vec3(1.0), vec3(0.3, 0.36, 0.46), swShade(vCSPos)); vHaze = swScatter(t, d); }`
        );
      const a = sh.fragmentShader.indexOf('if (uAir.x > 0.5) gl_FragColor.rgb *= mix('),
        end = 'csShade(vCSPos.xz);',
        b = sh.fragmentShader.indexOf(end, a);
      if (a < 0 || b < 0) return; // (cloud-shade.js has changed: haze per pixel then)
      sh.fragmentShader =
        'varying vec3 vClear; varying vec3 vHaze;\n' +
        sh.fragmentShader.slice(0, a) +
        'gl_FragColor.rgb = gl_FragColor.rgb * vClear + vHaze;' +
        sh.fragmentShader.slice(b + end.length);
    };
    return m;
  };
  // The sun's side and the shade side of a leaf, and light through it. N toward the viewer (view space), c its colour
  const LIT = `
  vec3 swL = directionalLights[0].direction, swV = normalize(-vSwV), swSun = directionalLights[0].color * uLeafK;
  float swCrown = dot(normalize(vCrown), swL), swShadow = swShade2();
  vec3 swUpV = hemisphereLights[0].direction;
  if (leaf) {
    float nl = dot(swN, swL), wrap = clamp((dot(normalize(mix(normalize(vCrown), swN, 0.6)), swL) + 0.12) / 1.12, 0.0, 1.0), sky = 0.5 + 0.5 * dot(mix(normalize(vCrown), swN, 0.35), swUpV);
    vec3 thru = diffuseColor.rgb * vec3(1.05, 1.25, 0.45);
    vec3 one = diffuseColor.rgb * max(nl, 0.0) * 1.3 + thru * max(-nl, 0.0) * 1.15, all = diffuseColor.rgb * (0.12 + 0.88 * wrap) + thru * (0.1 + 0.55 * pow(max(dot(-swV, swL), 0.0), 3.0));
    float side = smoothstep(-0.75, 0.25, swCrown);
    vec3 d = mix(all, one * side + all * 0.12, 0.72 * fine) * vAux.r * swDeep;
    vec3 H = normalize(swL + swV); d += vec3(0.028) * fine * step(0.0, nl) * pow(max(dot(swN, H), 0.0), 18.0) * side * vAux.r;
    reflectedLight.directDiffuse = swSun * d * swShadow;
    // the sky, the sunlit ground below, and the green light that the leaves round it hand on to one another
    reflectedLight.indirectDiffuse = (mix(hemisphereLights[0].groundColor * 1.8, hemisphereLights[0].skyColor, sky) * swHillSky(swHill()) * (diffuseColor.rgb * mix(vec3(1.4, 1.5, 0.75), vec3(1.15, 1.25, 0.6), fine) + 0.002 * fine) * mix(vAux.r, 1.0, 0.25) + swSun * swHill() * diffuseColor.rgb * vec3(0.085, 0.1, 0.05)) * (0.4 + 0.6 * swDeep);
  } else {
    float nl = dot(swN, swL);
    reflectedLight.directDiffuse = swSun * diffuseColor.rgb * max(nl, 0.0) * swShadow;
    vec3 round_ = mix(hemisphereLights[0].groundColor * 1.8, hemisphereLights[0].skyColor, 0.5 + 0.5 * dot(swN, swUpV));
    reflectedLight.indirectDiffuse = (mix(vec3(dot(round_, vec3(0.33))), round_, 0.45) * swHillSky(swHill()) + swSun * swHill() * vec3(0.05, 0.052, 0.036)) * diffuseColor.rgb * vAux.r;
  }`;
  // The atlas in the shader: its size in px, in pictures; where the oak bough is; whether a place on it is a picture of needles (row 2, 1 and 2; row 3, 3)
  const ATLAS = () => {
    const { cols, rows, px } = X.LEAF_ATLAS,
      at = X.CELLS.oakBough;
    return `#define ATLAS vec2(${cols * px}.0, ${rows * px}.0)
#define CELLS vec2(${cols}.0, ${rows}.0)
#define BOUGH vec2(${at % cols}.0, ${rows - 1 - Math.floor(at / cols)}.0)
#define NEEDLES (vLeaf.y < 0.3333 ? abs(vLeaf.x - 0.625) < 0.125 : vLeaf.y < 0.6667 && vLeaf.x < 0.5)
`;
  };
  const PICK = `
  bool leaf = vLeaf.x >= 0.0 || vLeaf.x < -50.0; vec3 swN; float swDeep = 1.0, fine = 0.0;
  { vec4 lf = texture2D(tLeaf, vLeaf, -0.6); // (here, for all: the plain look-up is much faster than one with given slopes)
    vec3 px = dFdx(vSwV), py = dFdy(vSwV); vec2 ux = dFdx(vLeaf), uy = dFdy(vLeaf); float det = ux.x * uy.y - uy.x * ux.y;
    vec3 Ng = normalize(cross(px, py)), T = normalize((px * uy.y - py * ux.y) * sign(det) + 1e-9), B = normalize((py * ux.x - px * uy.x) * sign(det) + 1e-9);
    if (vLeaf.x < -50.0) { // the inside of a crown, seen between its leaves: leaves in deep shade
      if (vFade < 0.5) discard;
      swN = normalize(vCrown); vec4 l = textureGrad(tLeaf, (BOUGH + 0.5 + 0.3 * (abs(fract(vec2(-60.0 - vLeaf.x, vLeaf.y) * 0.7) * 4.0 - 2.0) - 1.0)) / CELLS, ux * 0.3 / CELLS, uy * 0.3 / CELLS); diffuseColor.rgb = mix(vColor, vec3(dot(vColor, vec3(0.33))), 0.25) * vec3(1.0, 0.98, 0.9) * l.rgb * mix(0.35, 1.15, l.a); swDeep = 0.9; }
    else if (leaf) {
      float edge = abs(dot(Ng, normalize(vSwV))); // (a spray seen from its edge would be a streak)
      float lod = max(0.0, 0.5 * log2(max(dot(ux * ATLAS, ux * ATLAS), dot(uy * ATLAS, uy * ATLAS))));
      float al = lf.a * (1.0 + (NEEDLES ? 0.1 : 0.16) * lod), a = clamp((al - 0.48) / max(fwidth(al), 0.03) + 0.5, 0.0, 1.0) * vFade * smoothstep(0.35, 0.8, fogDepth) * smoothstep(0.07, 0.2, edge * mix(1.0, 0.5, smoothstep(8.0, 25.0, fogDepth)));
      if (a < 0.12) discard;
      diffuseColor.a = a; fine = 1.0 - smoothstep(24.0, 62.0, fogDepth);
      // close by which way each leaf faces, from farther off which way each dome of leaves does
      vec3 n = texture2D(tLeafN, vLeaf, -0.6).rgb; swDeep = mix(1.0, n.b * (0.35 + 1.05 * n.b), fine); n.xy = (n.xy * 2.0 - 1.0) * mix(2.2, 1.35, fine); n.z = sqrt(max(0.06, 1.0 - dot(n.xy, n.xy)));
      swN = normalize(T * n.x + B * n.y + Ng * n.z);
      vec3 c = mix(vColor, vec3(dot(vColor, vec3(0.33))), 0.2) * vec3(0.88, 0.85, 0.84) * lf.rgb * 1.7 * (0.95 + 0.1 * vAux.b); float odd = fract(vAux.b * 17.3); // each spray a little other: warmer, bluer
      c *= mix(vec3(0.95, 0.98, 1.0), vec3(1.06, 1.015, 0.96), odd);
      diffuseColor.rgb = swPale(c, min(1.0, vAux.g * (NEEDLES ? 0.5 : 1.6))); // (needles have hardly a pale side; shade inside these crowns eats part of it)
    } else {
      vec2 u = vec2(-1.0 - vLeaf.x, vLeaf.y); ux.x = -ux.x; uy.x = -uy.x; T = -T;
      bool pine = vAux.b > 0.5; vec3 V = normalize(-vSwV); float dist = fogDepth, near = 1.0 - smoothstep(12.0, 30.0, dist);
      if (near > 0.0) { vec4 h = textureGrad(tBark, u, ux, uy); u += vec2(dot(V, T), dot(V, B)) / max(dot(V, Ng), 0.35) * ((pine ? h.g : h.r) - 0.7) * 0.045 * near; }
      vec4 b = textureGrad(tBark, u, ux, uy), s = textureGrad(tBarkN, u, ux, uy) * 2.0 - 1.0; float h = pine ? b.g : b.r; vec2 n = pine ? s.ba : s.rg;
      Ng = normalize(vCrown); swN = normalize(Ng - (T * n.x + B * n.y) * 1.1);
      vec3 c = pine ? mix(vec3(0.028, 0.018, 0.013), mix(vec3(0.17, 0.095, 0.06), vec3(0.2, 0.15, 0.12), b.a), h) : mix(vec3(0.025, 0.021, 0.018), mix(vec3(0.15, 0.125, 0.1), vec3(0.2, 0.185, 0.165), b.a), h);
      c = mix(c, vec3(0.2, 0.225, 0.17) * (0.6 + 0.5 * h), b.b * 0.45 * step(0.25, h)); // lichen
      c = mix(c, vec3(0.05, 0.07, 0.025), (1.0 - smoothstep(0.1, 1.4, vFoot + b.a)) * 0.65); // moss at the foot
      diffuseColor.rgb = c * (0.45 + 0.75 * h); diffuseColor.a = vFade; if (vFade < 0.12) discard;
    } }`;
  const uniforms = (within, near) => ({
    ...X.treeAir.uniforms,
    tLeaf: X.maxSlot('leaves'),
    tLeafN: X.maxSlot('leavesN'),
    tBark: X.maxSlot('bark'),
    tBarkN: X.maxSlot('barkN'),
    uTime: X.SHARED.uTime,
    uCamP: cam,
    uReach: within,
    uNear: { value: near }
  });
  // within: { value: m }, as in forest.js; near: whole trees > 0, those in patches < 0, bushes 0
  function material(within, near) {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.alphaToCoverage = true;
    m.extensions = { derivatives: true };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, uniforms(within, near));
      sh.vertexShader =
        VERT +
        sh.vertexShader
          .replace('#include <begin_vertex>', MOVE)
          .replace(
            '#include <lights_lambert_vertex>',
            'vCrown = normalize(transformedNormal); vLightFront = vIndirectFront = vLightBack = vIndirectBack = vec3(0.0);'
          );
      sh.fragmentShader =
        ATLAS() +
        'varying vec3 vAux; varying vec2 vLeaf; varying vec3 vCrown; varying float vFade; varying float vFoot; uniform vec3 uLeafK; uniform sampler2D tLeaf; uniform sampler2D tLeafN; uniform sampler2D tBark; uniform sampler2D tBarkN;\n' +
        X.PALE_GLSL +
        sh.fragmentShader
          .replace('#include <map_fragment>', PICK)
          .replace('#include <color_fragment>', '')
          .replace('#include <shadowmask_pars_fragment>', X.SHADE2_GLSL)
          .replace('* getShadowMask()', '')
          .replace('#include <aomap_fragment>', LIT);
      X.quickDepth(sh);
    };
    X.own(m, 'sw-maxleaf1');
    return X.cornerAir(SW.cloudShade.add(m));
  }
  function shadowMaterial(within, solid) {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, uniforms(within, 0));
      sh.vertexShader =
        VERT + sh.vertexShader.replace('#include <begin_vertex>', MOVE.replace('vAux = aux;', 'vAux = aux; vCrown = vec3(0.0);'));
      X.quickDepth(sh);
      if (solid) return;
      sh.fragmentShader =
        'varying vec2 vLeaf; uniform sampler2D tLeaf;\n' +
        sh.fragmentShader.replace('#include <map_fragment>', 'if (vLeaf.x > -0.5 && texture2D(tLeaf, vLeaf).a < 0.4) discard;');
    };
    X.own(m, 'sw-maxleaf-shadow1' + (solid ? 's' : ''));
    return m;
  }

  /* ---------- What forest.js asks for ---------- */
  let forms = null; // { kinds, whole }
  function make(casts) {
    if (forms) return forms;
    X.maxLeaves();
    const trees = [hardwood(11), hardwood(29), pineTree(5)],
      cells = i => (i < 2 ? LEAF_CELLS[i] : PINE_CELLS);
    // (forest.js asks for three levels, the finest for the patch you are in: the trees there that are not drawn whole are 40 m off or more)
    const levels = woods =>
      trees.map((T, i) => {
        const [near, far, farthest] = [1, 2, 3].map(l => shape(T, l, cells(i), 1, woods));
        return [near, near, far, farthest];
      });
    forms = { whole: trees.map((T, i) => shape(T, 0, cells(i))), kinds: levels(false), woods: levels(true) };
    const B = bush(71),
      leaves = ['bush', 'bush', 'bushBough'];
    forms.whole.push(shape(B, 0, leaves, 3.7), shape(fern(5), 0, ['fern', 'fern', 'fern'], 11));
    const low = shape(B, 1, leaves, 4.2); // (from farther than 270 m there are no bushes: forest.js, dress)
    for (const k of [forms.kinds, forms.woods]) k.push([low, low, low]);
    casts.set(low, { leafy: low, solid: low });
    trees.forEach((T, i) => {
      const c = { leafy: shade(T, cells(i)), solid: lumps(T) };
      for (const g of forms.kinds[i].concat(forms.woods[i])) casts.set(g, c);
    });
    const both = within => ({ leaf: material(within, -NEAR), shadow: shadowMaterial(within), solid: shadowMaterial(within, true) });
    forms.look = within => ({ woods: both(within), single: both({ value: 0 }) });
    return forms;
  }

  /* The whole trees round the camera, one mesh for each kind. add(P, dist): a patch of trees within reach this frame; frame() fills the meshes
     with those of them that are near and in view. */
  let whole = null,
    group = null,
    close = [];
  const ball = new THREE.Sphere(),
    _m = new THREE.Matrix4(),
    _q = new THREE.Quaternion(),
    _up = new V3(0, 1, 0),
    _p = new V3(),
    _s = new V3(),
    _c = new THREE.Color();
  function add(P, dist) {
    if (!P.list || dist > NEAR + 4) return;
    if (!P.all) P.all = P.list.concat(ferns(P.list));
    close.push(P);
  }

  /* ---------- What grows under them ---------- */
  const BUSH = 3, // their numbers among the kinds: hardwoods 0 and 1, the pine 2
    FERN = 4;
  const free = (x, z) => !(E.world.noGrass && E.world.noGrass(x, z)) && !X.maxGrass.paved(x, z);
  // One low plant at a place: H m high, green as the trees there
  const plant = (x, z, H, wide, kind, col, r) => ({
    x,
    y: E.groundAt(x, z) - 0.08,
    z,
    s: (H / 17) * wide,
    s2: H / 17,
    rot: r * 6.283,
    kind,
    col: [col[0] * (0.8 + 0.25 * r), col[1] * 0.92, col[2] * 0.85]
  });
  /* The trees of a patch with bushes beside them. open(x, z): is there no wood at that place (deep in the woods nobody would see a bush);
     none: these trees stand in the open. */
  function under(list, open) {
    const out = list.slice();
    for (const t of list) {
      if (t.kind >= BUSH) continue;
      const r1 = hash(Math.round(t.x * 3), Math.round(t.z * 3) + 5);
      if (open) {
        if (!open(t.x + 8, t.z) && !open(t.x - 8, t.z) && !open(t.x, t.z + 8) && !open(t.x, t.z - 8)) continue;
      } else if (r1 > 0.7) continue;
      for (let k = 0; k < (r1 < 0.35 || open ? 2 : 1); k++) {
        const r2 = hash(Math.round(t.x * 5) + k * 31, Math.round(t.z * 7)),
          r3 = hash(Math.round(t.z * 9) + k * 17, Math.round(t.x * 4)),
          a = r2 * 6.283,
          d = 1.2 + 3 * r3,
          x = t.x + Math.cos(a) * d,
          z = t.z + Math.sin(a) * d;
        if (free(x, z)) out.push(plant(x, z, 0.6 + 1.9 * r3 * r3 + 0.5 * r2, 1.1 + 0.6 * r1, BUSH, t.col, r2));
      }
    }
    return out;
  }
  // Ferns under the trees, only drawn close to you
  function ferns(list) {
    const out = [];
    for (const t of list) {
      if (t.kind >= BUSH) continue;
      for (let k = 0; k < 3; k++) {
        const r1 = hash(Math.round(t.x * 3) + k * 41, Math.round(t.z * 3) + 9),
          r2 = hash(Math.round(t.z * 6) + 3, Math.round(t.x * 6) + k * 23),
          d = 0.7 + 3.4 * r1,
          x = t.x + Math.cos(r2 * 6.283) * d,
          z = t.z + Math.sin(r2 * 6.283) * d;
        if (r1 + r2 < 1.25 && free(x, z)) out.push(plant(x, z, 0.35 + 0.35 * r2, 1, FERN, [0.075, 0.1, 0.03], r1));
      }
    }
    return out;
  }
  // Bushes that hold on to the ledges and the lip of the cliff
  function ledges() {
    const out = [];
    E.worldGroup.traverse(o => {
      const m = o.material;
      if (!o.isMesh || o.isInstancedMesh || !m || !m.vertexColors || m.side !== THREE.DoubleSide || X.maxLand(o) !== 'cliff') return;
      const p = o.geometry.attributes.position,
        n = o.geometry.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        const r = hash(i, 77);
        if (r > 0.05 || Math.abs(n.getY(i)) < 0.45) continue;
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i),
          H = 0.5 + 1.3 * hash(i, 31);
        out.push({ x, y: y - 0.15, z, s: (H / 17) * 1.3, s2: H / 17, rot: r * 120, kind: BUSH, col: [0.07, 0.09, 0.034] });
      }
    });
    return out;
  }
  function frame(frustum) {
    const c = E.camera.matrixWorld.elements,
      x = c[12],
      y = c[13],
      z = c[14];
    Object.assign(cam.value, { x, y, z });
    if (!forms) return;
    if (!whole) {
      const mat = material({ value: 0 }, NEAR);
      group = new THREE.Group();
      whole = forms.whole.map(g => {
        const im = new THREE.InstancedMesh(g, mat, MOST);
        im.setColorAt(0, _c.setRGB(1, 1, 1));
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.instanceColor.setUsage(THREE.DynamicDrawUsage);
        im.frustumCulled = false;
        im.receiveShadow = true;
        im.renderOrder = -4;
        group.add(im);
        return im;
      });
    }
    if (group.parent !== E.scene) E.scene.add(group);
    const n = whole.map(() => 0);
    const near = [];
    for (const P of close)
      for (const t of P.all) {
        const dx = t.x - x,
          dz = t.z - z,
          dy = t.y + 8 * t.s2 - y,
          d = dx * dx + dy * dy + dz * dz;
        if (d > NEAR * NEAR) continue;
        ball.center.set(t.x, t.y + 9 * t.s2, t.z);
        ball.radius = 9 * t.s2 + 1.5;
        if (frustum.intersectsSphere(ball)) near.push([d, t]);
      }
    near.sort((a, b) => a[0] - b[0]); // nearest first: what they hide need not be shaded
    for (const [, t] of near) {
      const k = t.kind;
      if (!whole[k] || n[k] >= MOST) continue;
      _q.setFromAxisAngle(_up, t.rot);
      whole[k].setMatrixAt(n[k], _m.compose(_p.set(t.x, t.y, t.z), _q, _s.set(t.s, t.s2, t.s)));
      whole[k].setColorAt(n[k]++, _c.setRGB(t.col[0], t.col[1], t.col[2]));
    }
    whole.forEach((im, k) => {
      im.count = n[k];
      im.visible = n[k] > 0;
      if (!n[k]) return;
      im.instanceMatrix.updateRange.count = n[k] * 16;
      im.instanceColor.updateRange.count = n[k] * 3;
      im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true;
    });
    close = [];
  }
  // A large patch of far single trees, d m off: ever simpler shapes
  function far(P, d) {
    const lv = d < FAR ? 2 : 3;
    if (P.level === lv) return;
    P.level = lv;
    for (const a of P.ims) if (forms.kinds[a.kind][lv]) a.im.geometry = forms.kinds[a.kind][lv];
  }
  function hide() {
    if (group && group.parent) group.parent.remove(group);
    close = [];
  }
  X.maxTrees = { make, add, frame, far, hide, under, ledges, whole: () => whole };
})();
