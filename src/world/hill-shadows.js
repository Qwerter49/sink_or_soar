/* When the hills throw their shadows: the "map of times" of a Full day (docs/FULL-DAY.md, step 4).

   In the morning Lookout's shadow lies over the valley and draws back toward the mountain; in the evening Sand Mountain's comes across it. Working
   that out for each picture would be far too slow on a phone. So it is worked out once, when a Full day begins, for the whole day.

   What is kept for each spot of the land, once for the morning and once for the afternoon, is what stands between it and the sun:
     top    how high above the sea a wall would have to be to throw that shadow (m)
     away   how far off that wall stands (m)
   With it the shadow at any moment is one line of arithmetic:
     reach = top - away * tan(the sun's height)
   Everything lower than `reach` is in the shade there, everything higher is in the sun. So it also holds for a treetop, or for a glider over a valley
   that is dark already. render/hill-shade.js has the graphics chip do that sum.

   How it is worked out. The land is the game's own three height grids (all of it at 160 m, the valley at 40 m, round launch at 10 m). For one hour,
   sweep() goes over a grid from the sunny side to the far side and hands the shadow on from spot to spot: each takes it from the two neighbours
   toward the sun, a little lower, and passes on its own top instead where that sticks out of it. That takes one look at each spot, however long the
   shadows are. walk() does it for the hours from noon back to sunrise, then from noon on to sunset, and notes when each spot first falls into the
   shade. A spot that is lit, shaded and lit again counts as shaded all that time (rare: a spur's shadow that passes over).

   It is a generator: it stops after every sweep (yield), so the game can spread the work over many pictures.

   To change: STEP (hours between two sweeps: smaller is slower and finer).
   Uses: nothing. It gets the grids and the sun's way as arguments.
   Used by: render/hill-shade.js. Tested by: tests/full-day.cjs (part shadows), against a look along the sun's rays. */
(function () {
  'use strict';
  const STEP = 1 / 6; // h

  /* A height grid as sweep() needs it. G: one of the engine's (engine-world.js startGrid: x0, z0, its cells' size sx, sz in m, gx x gz of them, and h, the
     heights, row by row). coarser: the grid it lies in, which knows the shadows that come in over its edges. */
  function layer(G, coarser) {
    const w = G.gx + 1,
      h = G.gz + 1,
      n = w * h;
    return {
      x0: G.x0,
      z0: G.z0,
      sx: G.sx,
      sz: G.sz,
      w,
      h,
      ground: G.h,
      coarser,
      // the shadow that passes over each spot at the hour in work: its wall's height, and how far off that is
      top: new Float32Array(n),
      away: new Float32Array(n),
      // what is noted for each spot in the half of the day in work
      under: new Float32Array(n), // how far the ground sticks out of the shadow, at the last hour in the sun (m)
      since: new Float32Array(n), // tan of the sun's height when the shade came; 0: not yet
      wall: new Float32Array(n) // how far off the wall is that would make a shadow as deep as the real one ever was
    };
  }

  // A place in the coarser grid: the index of the spot before it, and the shares of the four round it. For the edges of a finer one.
  function between(L, x, z, out) {
    const fx = Math.min(Math.max((x - L.x0) / L.sx, 0), L.w - 1.001),
      fz = Math.min(Math.max((z - L.z0) / L.sz, 0), L.h - 1.001),
      ix = Math.floor(fx),
      iz = Math.floor(fz);
    out.i = iz * L.w + ix;
    out.x = fx - ix;
    out.z = fz - iz;
    return out;
  }
  const at = {};
  const blend = (a, i, w) => (a[i] * (1 - at.x) + a[i + 1] * at.x) * (1 - at.z) + (a[i + w] * (1 - at.x) + a[i + w + 1] * at.x) * at.z;

  /* The shadows at one hour. sun: toward it (x, y up, z). first: this is the hour the half day begins with. tanWas: tan of the sun's height at the
     hour before. */
  function sweep(L, sun, tanWas, first) {
    const { w, h, ground, top, away, under, since, wall, coarser } = L,
      level = Math.hypot(sun.x, sun.z),
      tan = sun.y / level,
      toX = sun.x < 0 ? -1 : 1, // one spot nearer to the sun, along each side of the grid
      toZ = sun.z < 0 ? -1 : 1,
      overX = Math.abs(sun.x) / L.sx, // the sun's way over the grid, in spots
      overZ = Math.abs(sun.z) / L.sz,
      alongX = overX >= overZ,
      // the way to the sun leads between two neighbours: `ahead`, straight along the grid, and `beside` it, whose share is `lean`
      ahead = alongX ? toX : toZ * w,
      beside = toX + toZ * w,
      lean = alongX ? overZ / overX : overX / overZ,
      stride = alongX ? (L.sx * level) / Math.abs(sun.x) : (L.sz * level) / Math.abs(sun.z); // m from there to here
    // Rows, and spots in a row, from the sunny side on, so that both neighbours are done before they are asked
    for (let row = 0; row < h; row++) {
      const iz = toZ > 0 ? h - 1 - row : row;
      for (let k = 0; k < w; k++) {
        const ix = toX > 0 ? w - 1 - k : k,
          i = iz * w + ix,
          y = ground[i];
        let t, a;
        if (row && k) {
          const p = i + ahead,
            q = i + beside;
          t = top[p] + (top[q] - top[p]) * lean;
          a = away[p] + (away[q] - away[p]) * lean + stride;
        } else if (coarser) {
          between(coarser, L.x0 + ix * L.sx, L.z0 + iz * L.sz, at);
          t = blend(coarser.top, at.i, coarser.w);
          a = blend(coarser.away, at.i, coarser.w);
        } else {
          t = y; // (nothing is known past the edge of the land)
          a = 0;
        }
        const deep = t - a * tan - y; // m: how far the ground lies under the shadow's edge here; less than 0: in the sun
        if (deep <= 0) {
          top[i] = y;
          away[i] = 0;
        } else {
          top[i] = t;
          away[i] = a;
        }
        if (since[i] === 0) {
          if (deep <= 0) under[i] = -deep;
          else {
            // The shade came between the hour before and this one. (first: this spot never has the sun in this half of the day)
            since[i] = first ? tan * 1.001 + 1e-3 : tan + ((tanWas - tan) * deep) / (deep + under[i]);
            wall[i] = a;
          }
        } else if (deep > 0) {
          // Another hill's shadow can follow the first one, and be deeper: then the wall is one that makes both
          const need = deep / (since[i] - tan);
          if (need > wall[i]) wall[i] = need;
        }
      }
    }
    return tan;
  }

  /* The whole day. grids: from the coarsest to the finest, each inside the one before. sunAt(hour) -> { x, y, z } toward the sun; hours: sunrise, noon,
     sunset. note(half, layers), a generator too, runs when a half day is done (half 0: morning, 1: afternoon), to take `result` out of it. */
  function* walk(grids, sunAt, { sunrise, noon, sunset }, note) {
    const layers = [];
    for (const G of grids) layers.push(layer(G, layers[layers.length - 1]));
    for (const half of [0, 1]) {
      const end = half ? sunset : sunrise,
        n = Math.ceil(Math.abs(end - noon) / STEP);
      let was = 0;
      for (const L of layers) L.since.fill(0);
      for (let s = 0; s <= n; s++) {
        const sun = sunAt(noon + ((end - noon) * s) / n);
        let tan = 0;
        for (const L of layers) {
          tan = sweep(L, sun, was, !s);
          yield;
        }
        was = tan;
      }
      yield* note(half, layers);
    }
  }
  /* What is kept of spot i of a layer after a half day: out[0] = top, out[1] = away. A spot that kept the sun to the end: a wall right there, just as
     much lower than the ground as the shadow's edge was at the end. */
  function result(L, i, out) {
    const y = L.ground[i];
    if (L.since[i] === 0) {
      out[0] = Math.max(0, y - Math.min(L.under[i], 60));
      out[1] = 0;
    } else {
      out[0] = y + L.wall[i] * L.since[i];
      out[1] = L.wall[i];
    }
    return out;
  }

  SW.hillShadows = { walk, result };
})();
