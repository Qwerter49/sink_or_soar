/* The ground of the Rio map (docs/RIO.md): its heights, the shore, what covers it and its colours. Plain functions of a place; nothing is drawn here.
   The frame: metres, x to the east, z to the south, 0,0 at the lip of the Pedra Bonita ramp. Heights are metres above the sea, which lies at 0.

   Heights come from five grids (rio-data.js): every 10 m round the ramp, Pedra da Gávea and the beach (ramp) and on Corcovado (top), every 20 m
   where the flying is (fine), every 40 m round that (base), every 160 m out to the horizon (wide). Where a grid ends it gives way to the next over EDGE metres. They are read with a quadratic spline, so that the ground has no creases.
   coast(x, z): metres to the shore, over 0 on land. The sea's bed falls away from it, because the sea is a surface of its own (rio-sea.js).
   The places that are shaped by hand lie on top: the launch (rio-launch.js) and the beaches (beach() below).
   Colours (paint()): one picture of the whole map, made when first asked for from the kind of ground and from how light the satellite saw it, with
   smaller copies for the ground far away (as in florida.js). Close up rock gets its streaks, and a beach its wet edge.

   SW.rioGround: { height, bed, coast, sand, kind, share, woods, canopy, slope, color, land, isSea, KIND, HALF... }, see the end.
   Uses: util/util.js, world/worlds/rio-data.js, world/worlds/rio-launch.js, world/worlds/rio-city-data.js (houses()).
   Used by: world/worlds/rio.js, rio-sea.js, rio-beach.js. */
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth, vnoise, fbm } = U,
    DATA = SW.rioData,
    LAUNCH = SW.rioLaunch;
  for (const G of Object.values(DATA)) Object.assign(G, { x1: G.x0 + (G.nx - 1) * G.step, z1: G.z0 + (G.nz - 1) * G.step });
  const { fine: FINE, base: BASE, wide: WIDE } = DATA,
    EDGE = 400, // m
    KIND = { forest: 0, grass: 1, scrub: 2, city: 3, roofs: 4, rock: 5, bare: 6, lake: 7, marsh: 8 };

  /* ---------- 1. Reading the grids ---------- */
  // How far inside grid G a place lies, m (under 0: outside)
  const inside = (G, x, z) => Math.min(x - G.x0, G.x1 - x, z - G.z0, G.z1 - z);
  // Between the four points around
  function linear(G, x, z) {
    const fx = clamp((x - G.x0) / G.step, 0, G.nx - 1.001),
      fz = clamp((z - G.z0) / G.step, 0, G.nz - 1.001),
      ix = fx | 0,
      iz = fz | 0,
      i = iz * G.nx + ix,
      c = G.cells,
      a = c[i] + (c[i + 1] - c[i]) * (fx - ix),
      b = c[i + G.nx] + (c[i + G.nx + 1] - c[i + G.nx]) * (fx - ix);
    return G.off + G.unit * (a + (b - a) * (fz - iz));
  }
  // A quadratic spline over the 3 x 3 points around: the cells are its coefficients (tools/rio/make-data.py)
  function spline(G, x, z) {
    const fx = clamp((x - G.x0) / G.step, 1, G.nx - 2.01),
      fz = clamp((z - G.z0) / G.step, 1, G.nz - 2.01),
      ix = Math.round(fx),
      iz = Math.round(fz),
      u = fx - ix,
      v = fz - iz,
      a0 = 0.5 * (0.5 - u) * (0.5 - u),
      a1 = 0.75 - u * u,
      a2 = 0.5 * (0.5 + u) * (0.5 + u),
      c = G.cells,
      i = iz * G.nx + ix,
      row = k => a0 * c[k - 1] + a1 * c[k] + a2 * c[k + 1];
    return (
      G.off + G.unit * (0.5 * (0.5 - v) * (0.5 - v) * row(i - G.nx) + (0.75 - v * v) * row(i) + 0.5 * (0.5 + v) * (0.5 + v) * row(i + G.nx))
    );
  }
  // The finest grid there is at a place, blended into the next one at its edge
  function layered(f, b, w, readNear, readFar, x, z) {
    const d = inside(FINE, x, z);
    if (d >= EDGE) return readNear(f, x, z);
    const e = inside(BASE, x, z),
      out = e <= 0 ? readFar(w, x, z) : e >= EDGE ? readNear(b, x, z) : lerp(readFar(w, x, z), readNear(b, x, z), smooth(0, EDGE, e));
    return d <= 0 ? out : lerp(out, readNear(f, x, z), smooth(0, EDGE, d));
  }
  const CLOSE = [DATA.ramp, DATA.top],
    CLOSE_EDGE = 120; // m: over which a close grid gives way to the fine one
  function solid(x, z) {
    for (const G of CLOSE) {
      const d = inside(G, x, z);
      if (d >= CLOSE_EDGE) return spline(G, x, z);
      if (d > 0) return lerp(spline(FINE, x, z), spline(G, x, z), smooth(0, CLOSE_EDGE, d));
    }
    return layered(FINE, BASE, WIDE, spline, linear, x, z);
  }
  const coast = (x, z) => layered(DATA.fineCoast, DATA.baseCoast, DATA.wideCoast, linear, linear, x, z);
  // m into a beach (under 0: outside one, -60 far from any)
  const sand = (x, z) => (inside(FINE, x, z) > 0 ? linear(DATA.fineSand, x, z) : -60);

  /* ---------- 2. The heights ---------- */
  // m: how deep the bed lies at the most. A phone's depth buffer is coarse, so there it has to lie further under the sea's surface
  const DEEP = SW.PHONE ? 16 : 7,
    BEACH = { rise: 0.062, top: 3.4 }; // a beach rises this much a metre from the water, up to this height, m
  /* The ground with its beds and beaches. c: coast(x, z), when it is known already */
  function shaped(x, z, c) {
    const s = sand(x, z),
      wet = smooth(-45, -5, s),
      // 1 on a beach and in the water in front of it. Behind the sand the town stands 3 to 4 m higher at once, as in the survey: no gentle ramp there
      shore = c > 30 ? smooth(-3, 5, s) : lerp(wet, smooth(-3, 5, s), smooth(14, 30, c));
    if (c <= 0) return -Math.min(DEEP, -c * lerp(0.35, 0.05, wet));
    const y = solid(x, z),
      up = Math.max(y, Math.min(1, 0.25 * c)); // (no land under the sea's level)
    return shore > 0 && c < 200 ? lerp(up, Math.min(BEACH.top, BEACH.rise * c) + 0.02 * Math.max(0, c - 55), shore) : up;
  }
  const bed = (x, z) => shaped(x, z, coast(x, z));
  const height = (x, z) => LAUNCH.ground(x, z, bed);
  function slope(x, z, d) {
    const gx = height(x + d, z) - height(x - d, z),
      gz = height(x, z + d) - height(x, z - d);
    return Math.sqrt(gx * gx + gz * gz) / (2 * d);
  }
  const isSea = (x, z) => coast(x, z) <= 0;

  /* ---------- 3. What covers it ---------- */
  const kindGrid = (x, z) => (inside(FINE, x, z) > 0 ? DATA.fineKind : DATA.baseKind);
  // The kind of ground at the point nearest to (x, z); beyond the grids woods on the hills and town on the plain
  function kind(x, z) {
    if (inside(BASE, x, z) < 0) return linear(WIDE, x, z) > 45 ? KIND.forest : KIND.city;
    const G = kindGrid(x, z),
      ix = clamp(Math.round((x - G.x0) / G.step), 0, G.nx - 1),
      iz = clamp(Math.round((z - G.z0) / G.step), 0, G.nz - 1);
    return G.cells[iz * G.nx + ix];
  }
  // How much of the ground round (x, z) is of the kinds in `set` (a table: kind -> 0..1), between the four points around
  function share(set, x, z) {
    if (inside(BASE, x, z) < 0) return set[kind(x, z)];
    const G = kindGrid(x, z),
      c = G.cells,
      fx = clamp((x - G.x0) / G.step, 0, G.nx - 1.001),
      fz = clamp((z - G.z0) / G.step, 0, G.nz - 1.001),
      ix = fx | 0,
      iz = fz | 0,
      i = iz * G.nx + ix,
      tx = fx - ix,
      tz = fz - iz;
    return (set[c[i]] * (1 - tx) + set[c[i + 1]] * tx) * (1 - tz) + (set[c[i + G.nx]] * (1 - tx) + set[c[i + G.nx + 1]] * tx) * tz;
  }
  const table = o => Array.from({ length: 9 }, (_, k) => o[Object.keys(KIND)[k]] || 0),
    WOODS = table({ forest: 1 }),
    ROCK = table({ rock: 1 }),
    BUILT = table({ city: 1, roofs: 1 }),
    // How well each kind warms the air over it, for the lift on sunny slopes and the thermals
    WARM = table({ forest: 0.75, grass: 0.95, scrub: 0.9, city: 1.05, roofs: 1.1, rock: 1.3, bare: 1, marsh: 0.3 });
  // Places with no woods, by hand: [x, z, clear within (m), woods from (m)]. rio.js adds to it
  const CLEARED = [];
  const cleared = (x, z) => {
    let k = LAUNCH.open(x, z);
    for (const [cx, cz, a, b] of CLEARED) k *= smooth(a, b, Math.hypot(x - cx, z - cz));
    return k;
  };
  /* How much of the ground round a place is built over by the houses of rio-city.js, 0..1: a grid of TOWN m, made when first asked for. Houses stand in gardens and streets, not under the
     sheet of treetops, and the ground between them is paved and lies in their shade. */
  const TOWN = 20;
  let town = null;
  function houses(x, z) {
    if (!town) {
      const D = SW.rioCityData,
        nx = FINE.nx,
        cells = new Uint8Array(nx * FINE.nz);
      for (let i = 0; i < D.n; i++) {
        const ix = Math.round((D.x0 + D.x[i] * D.unit - FINE.x0) / TOWN),
          iz = Math.round((D.z0 + D.z[i] * D.unit - FINE.z0) / TOWN);
        if (ix < 0 || iz < 0 || ix >= nx || iz >= FINE.nz) continue;
        const reach = Math.min(2, Math.round(D.long[i] / 2 / TOWN)); // (a long one covers the cells next to its own)
        for (let b = -reach; b <= reach; b++)
          for (let a = -reach; a <= reach; a++) {
            const k = (iz + b) * nx + ix + a;
            if (k >= 0 && k < cells.length) cells[k] = Math.min(255, cells[k] + 130);
          }
      }
      town = { x0: FINE.x0, z0: FINE.z0, nx, nz: FINE.nz, step: TOWN, off: 0, unit: 1 / 255, cells };
    }
    return inside(FINE, x, z) > 0 ? linear(town, x, z) : 0;
  }
  /* The woods, 0 none .. 1 solid, with an edge that wanders. None on walls, by bare rock, or where the ground bends sharply: the engine's sheet of
     treetops has cells of up to 25 m, and where one spans a rim or the foot of a wall it hangs over the rock in green teeth. */
  const ROUND = 30; // m: how far round a place its slope and its bend are measured
  function woods(x, z) {
    const s =
      0.5 * share(WOODS, x, z) +
      0.125 * (share(WOODS, x + 16, z) + share(WOODS, x - 16, z) + share(WOODS, x, z + 16) + share(WOODS, x, z - 16));
    if (s <= 0.05) return 0;
    const edge = clamp((s + 0.34 * (vnoise(x * 0.022, z * 0.022 + 1) - 0.5) - 0.2) / 0.6, 0, 1),
      k = edge <= 0 ? 0 : edge * smooth(0.45, 0.1, houses(x, z)) * cleared(x, z) * smooth(6, 20, coast(x, z)) * smooth(0, -12, sand(x, z));
    if (k <= 0) return 0;
    const e = height(x + ROUND, z),
      w = height(x - ROUND, z),
      n = height(x, z - ROUND),
      o = height(x, z + ROUND),
      steep = Math.hypot(e - w, n - o) / (2 * ROUND),
      bend = Math.abs((e + w + n + o) / 4 - height(x, z));
    return (
      k *
      smooth(1.25, 0.95, steep) *
      smooth(9, 5, bend) *
      smooth(0.3, 0.08, (share(ROCK, x + 24, z) + share(ROCK, x - 24, z) + share(ROCK, x, z + 24) + share(ROCK, x, z - 24)) / 4)
    );
  }
  // For the engine's sheet of treetops, which goes from nothing at 0.3 to all at 0.62
  const canopy = (x, z) => {
    const w = woods(x, z);
    return w > 0.02 ? 0.3 + 0.4 * w : 0;
  };

  /* ---------- 4. Its colours ---------- */
  // By kind, 0xrrggbb, on a clear morning
  const LOOK = [0x35562c, 0x5a7234, 0x56642f, 0x78736b, 0x86695a, 0x7c7066, 0xa39474, 0x1f4a4e, 0x4c6236],
    TONE = [0.55, 0.8, 0.8, 0.85, 0.85, 0.55, 0.8, 0.2, 0.7]; // how much of the satellite's light and dark shows on each kind (1: all of it)
  let copies = null; // the picture and its smaller copies: [{ n, m (texels across, down), step (m), px (square roots of the linear light, 0..255) }]
  function picture(G, kinds, tones, thin) {
    const n = Math.floor((G.nx - 1) / thin),
      m = Math.floor((G.nz - 1) / thin),
      px = new Uint8Array(n * m * 3),
      rgb = LOOK.map(hex => U.lin(hex).toArray()),
      gain = LOOK.map((_, k) => Array.from({ length: 16 }, (_, t) => 2 ** (((t - 8) / 5) * TONE[k]))); // (five steps of tone are twice the light)
    for (let j = 0; j < m; j++)
      for (let i = 0; i < n; i++) {
        const c = j * thin * G.nx + i * thin,
          k = kinds[c],
          g = tones ? gain[k][tones[c]] : 1,
          o = (j * n + i) * 3;
        for (let a = 0; a < 3; a++) px[o + a] = 255 * Math.sqrt(Math.min(1, rgb[k][a] * g));
      }
    const out = [{ x0: G.x0, z0: G.z0, n, m, step: G.step * thin, px }];
    while (out[out.length - 1].m > 16) {
      const A = out[out.length - 1],
        n2 = A.n >> 1,
        m2 = A.m >> 1,
        q = new Uint8Array(n2 * m2 * 3);
      for (let j = 0; j < m2; j++)
        for (let i = 0; i < n2; i++)
          for (let a = 0; a < 3; a++) {
            const o = (2 * j * A.n + 2 * i) * 3 + a;
            q[(j * n2 + i) * 3 + a] = (A.px[o] + A.px[o + 3] + A.px[o + A.n * 3] + A.px[o + A.n * 3 + 3] + 2) >> 2;
          }
      out.push({ x0: A.x0 + A.step / 2, z0: A.z0 + A.step / 2, n: n2, m: m2, step: 2 * A.step, px: q });
    }
    return out;
  }
  // The picture's colour at (x, z) for ground cells of `cell` m, into out (linear light)
  const rgb = [0, 0, 0];
  function look(set, x, z, cell) {
    const A = set[clamp(Math.round(Math.log2(Math.max(1, cell / set[0].step))), 0, set.length - 1)],
      fx = clamp((x - A.x0) / A.step, 0, A.n - 1.001),
      fz = clamp((z - A.z0) / A.step, 0, A.m - 1.001),
      ix = fx | 0,
      iz = fz | 0,
      tx = fx - ix,
      tz = fz - iz,
      o = (iz * A.n + ix) * 3,
      d = A.n * 3,
      px = A.px;
    for (let a = 0; a < 3; a++) {
      const v = (px[o + a] * (1 - tx) + px[o + 3 + a] * tx) * (1 - tz) + (px[o + d + a] * (1 - tx) + px[o + d + 3 + a] * tx) * tz;
      rgb[a] = (v * v) / 65025;
    }
    return rgb;
  }
  let C = null;
  // The colour of the ground at (x, y, z); cell: how far apart the points are that ask, m
  function color(x, y, z, ny, out, cell = 0) {
    if (!copies) {
      copies = {
        fine: picture(FINE, DATA.fineKind.cells, DATA.fineTone.cells, SW.PHONE ? 2 : 1),
        base: picture(BASE, DATA.baseKind.cells, null, 1)
      };
      C = {
        street: U.lin(0x66635b),
        garden: U.lin(0x4a6330),
        sand: U.lin(0xc4b083),
        warm: U.lin(0xd2b780),
        damp: U.lin(0xb39f74),
        wet: U.lin(0x8f7a55),
        bed: U.lin(0x8c9a78),
        deep: U.lin(0x12303f),
        rock: U.lin(0x7d7066),
        dark: U.lin(0x3f3a36),
        pale: U.lin(0x95877a),
        moss: U.lin(0x5b6a3c),
        hills: U.lin(0x425f39),
        plain: U.lin(0x7a7269)
      };
    }
    const c = coast(x, z);
    if (c < 0)
      return out
        .copy(C.bed)
        .lerp(C.wet, smooth(-30, 0, c))
        .lerp(C.deep, smooth(-30, -90, c));
    if (inside(BASE, x, z) < 0) return out.copy(C.plain).lerp(C.hills, smooth(25, 90, y));
    const set = inside(FINE, x, z) > 60 ? copies.fine : copies.base;
    if (cell < 40) {
      // (near by the edges wander: the picture's own are steps of 20 m)
      const wx = x + 9 * vnoise(x * 0.05 + 31, z * 0.05),
        wz = z + 9 * vnoise(x * 0.05, z * 0.05 - 17);
      out.fromArray(look(set, wx, wz, cell));
    } else out.fromArray(look(set, x, z, cell));
    /* Town: paved where houses stand close, and gardens between them, in patches (from afar their mean) */
    const paved = houses(x, z),
      built = share(BUILT, x, z);
    if (paved > 0.02) out.lerp(C.street, 0.8 * Math.min(1, 1.3 * paved) * (0.2 + 0.8 * built));
    if (built > 0.05) {
      const patch = smooth(0.05, 0.3, vnoise(x * 0.021 + 5, z * 0.021) + 0.5 * vnoise(x * 0.09, z * 0.09 + 3)),
        green = (cell < 24 ? patch : 0.34) * smooth(1, 0.35, paved);
      out.lerp(C.garden, 0.85 * built * green);
      out.lerp(C.street, 0.6 * built * (1 - green));
    }
    /* Granite: where the picture says rock, and every wall. Dark streaks where the rain runs down, paler ribs between them, and brush in the cracks */
    const steep = Math.sqrt(1 / Math.max(0.02, ny * ny) - 1),
      stone = Math.max(share(ROCK, x, z) * smooth(0.1, 0.35, steep), 0.9 * smooth(1.05, 1.6, steep));
    if (stone > 0.02) {
      const run = vnoise((x + 0.6 * z) * 0.045 + 3, y * 0.004), // (long down the face, narrow across it)
        r = C.rockNow || (C.rockNow = new THREE.Color());
      r.copy(C.rock)
        .lerp(C.pale, smooth(0.05, 0.6, run) * 0.7)
        .lerp(C.dark, smooth(0.05, 0.6, -run) * 0.65)
        .lerp(C.moss, 0.55 * smooth(0.15, 0.55, fbm(x * 0.012, z * 0.012 + y * 0.01, 3)) * smooth(1.6, 0.6, steep));
      out.lerp(r, 0.85 * stone);
    }
    const s = sand(x, z);
    if (s > -12) {
      const w = smooth(-9, 3, Math.max(s, c < 26 ? s + 12 : -60)); // (the gap between a beach and the water belongs to it)
      if (w > 0) {
        const d = C.sandNow || (C.sandNow = new THREE.Color());
        // (dry sand in paler and warmer drifts, a damp belt where the last tide stood, dark and wet where the waves run up)
        d.copy(C.sand)
          .lerp(C.warm, 0.5 * smooth(-0.2, 0.5, vnoise(x * 0.013, z * 0.013 + 7)))
          .multiplyScalar(0.95 + 0.07 * vnoise(x * 0.11, z * 0.11) + (cell < 6 ? 0.04 * vnoise(x * 1.3, z * 1.3) : 0));
        d.lerp(C.damp, 0.75 * smooth(21 + 7 * vnoise(x * 0.035, z * 0.035), 13, c));
        out.lerp(d.lerp(C.wet, smooth(10, 3, c)), w);
      }
    }
    LAUNCH.paint(x, z, out);
    return out.multiplyScalar(1 + 0.06 * vnoise(x * 0.09, z * 0.09));
  }
  // For Ultra and Max: [open, built, water, how much of the look is the world's own colour]
  function land(x, z, out) {
    out[0] = 1 - woods(x, z);
    out[1] = share(BUILT, x, z);
    out[2] = isSea(x, z) ? 1 : 0;
    out[3] = 1;
    return out;
  }
  // m: nothing on the map is higher than this (the hills far to the north)
  const MAX_H = 2000;
  SW.rioGround = { height, bed, coast, sand, kind, share, woods, canopy, cleared, CLEARED, slope, isSea, color, land, KIND, houses, WOODS, ROCK, BUILT, WARM, FINE, BASE, WIDE, MAX_H, COAST: DATA.fineCoast }; // prettier-ignore
})();
