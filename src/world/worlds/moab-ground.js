/* The ground of the Moab map (docs/MOAB.md): its heights, its colours and what covers it. Plain functions of a place; nothing is drawn here.
   The frame: metres, x to the east, z to the south, 0,0 at the tip of Anticline Overlook. Heights are metres above the sea.

   Heights come from six grids (moab-data.js), the finer inside the coarser (NEST): rim (2 m, the launch), mesa (5 m, the cliffs round it), field (5 m, the
   landing field), fine (20 m, the flying area), base (80 m), wide (160 m, to the horizon). Where a grid ends it gives way to the next one over its `edge`.
   To add a place that needs finer ground (an arch, a second launch): a grid in tools/moab/make-data.py and a line in NEST.
   Colours are those of air photos and the satellite, with the sun taken out of them. A picture from above shows nothing of a wall, so steep rock gets
   the level beds of the canyon country from strata().

   SW.moabGround: { height, slope, flat, color, shares, land, kind, isWater, woods, canopy, KIND, BASE, WIDE, MAX_H }.
   add(data, nest, pictures, ground): more grids, from the file of a place that lies apart (wilson-data.js). drawn(near, cell, ease): the ground as the engine draws it.
   Uses: util/util.js, world/worlds/moab-data.js, world/worlds/moab-launch.js. Used by: world/worlds/moab.js, world/worlds/wilson.js. */
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth, vnoise } = U,
    DATA = SW.moabData,
    LAUNCH = SW.moabLaunch,
    KIND = { bare: 0, scrub: 1, trees: 2, water: 3 }; // as in tools/moab/make-data.py
  const ends = data => Object.values(data).forEach(G => G.cells && Object.assign(G, { x1: G.x0 + (G.nx - 1) * G.step, z1: G.z0 + (G.nz - 1) * G.step })); // prettier-ignore
  ends(DATA);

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
  // A quadratic spline over the 3 x 3 points around: the cells are its coefficients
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
      r0 = a0 * c[i - G.nx - 1] + a1 * c[i - G.nx] + a2 * c[i - G.nx + 1],
      r1 = a0 * c[i - 1] + a1 * c[i] + a2 * c[i + 1],
      r2 = a0 * c[i + G.nx - 1] + a1 * c[i + G.nx] + a2 * c[i + G.nx + 1];
    return G.off + G.unit * (0.5 * (0.5 - v) * (0.5 - v) * r0 + (0.75 - v * v) * r1 + 0.5 * (0.5 + v) * (0.5 + v) * r2);
  }
  // The grids from the coarsest in, and over how many metres each one comes in at its edge. Two that lie side by side must not overlap
  const NEST = [['base', 800], ['fine', 400], ['mesa', 120], ['field', 120], ['rim', 30]].map(([name, edge]) => ({ G: DATA[name], edge, name })); // prettier-ignore
  function solid(x, z) {
    // From the finest one that holds the place whole, outward: every finer one that is only just beginning there is laid over it
    let k = NEST.length - 1;
    while (k >= 0 && inside(NEST[k].G, x, z) < NEST[k].edge) k--;
    let y = k < 0 ? linear(DATA.wide, x, z) : spline(NEST[k].G, x, z);
    for (k++; k < NEST.length; k++) {
      const d = inside(NEST[k].G, x, z);
      if (d > 0) y = lerp(y, spline(NEST[k].G, x, z), smooth(0, NEST[k].edge, d));
    }
    return y;
  }
  let more = null; // the run of another launch on this map, as LAUNCH.ground (add())
  const own = (x, z) => LAUNCH.ground(x, z, solid),
    height = (x, z) => (more ? more(x, z, own) : own(x, z));
  function slope(x, z, d) {
    const gx = height(x + d, z) - height(x - d, z),
      gz = height(x, z + d) - height(x, z - d);
    return Math.sqrt(gx * gx + gz * gz) / (2 * d);
  }
  // The up part of the ground's normal, 1 level .. 0 a wall
  const flat = (x, z) => {
    const s = slope(x, z, 8);
    return 1 / Math.sqrt(1 + s * s);
  };

  /* ---------- 2. What covers it ---------- */
  function kind(x, z) {
    const G = inside(DATA.fineKind, x, z) > 0 ? DATA.fineKind : DATA.baseKind;
    if (inside(G, x, z) < 0) return KIND.bare;
    return G.cells[Math.round((z - G.z0) / G.step) * G.nx + Math.round((x - G.x0) / G.step)];
  }
  const isWater = (x, z) => kind(x, z) === KIND.water;
  // The thickets along the river and the creeks, 0..1: how many of the four points around are trees
  function woods(x, z) {
    const G = DATA.fineKind;
    if (inside(G, x, z) < G.step) return 0;
    const fx = (x - G.x0) / G.step,
      fz = (z - G.z0) / G.step,
      ix = fx | 0,
      iz = fz | 0,
      tx = fx - ix,
      tz = fz - iz,
      i = iz * G.nx + ix,
      is = k => (G.cells[k] === KIND.trees ? 1 : 0);
    return (is(i) * (1 - tx) + is(i + 1) * tx) * (1 - tz) + (is(i + G.nx) * (1 - tx) + is(i + G.nx + 1) * tx) * tz;
  }
  // For the engine's sheet of treetops, which goes from nothing at 0.3 to all at 0.62. The town's gardens are no thicket
  const canopy = (x, z) => {
    const w = x > 5000 && z < -8500 ? 0 : woods(x, z);
    return w > 0.02 ? 0.28 + 0.36 * clamp(w + 0.35 * vnoise(x * 0.05, z * 0.05), 0, 1) : 0;
  };

  /* ---------- 3. Its colours ---------- */
  // The pictures, finest first: two of 5 m side by side, then wider ones
  const PICTURES = ['mesa', 'field', 'fine', 'base', 'wide'].map(n => ({ L: DATA[n + 'Light'], R: DATA[n + 'Red'], B: DATA[n + 'Blue'], edge: n === 'mesa' || n === 'field' ? 80 : 300 })); // prettier-ignore
  const ALL = [...PICTURES], // (and those of add())
    LAST = PICTURES[4];
  const GAIN = 0.66, // how light the ground is beside what the satellite measured
    RICH = 1.15, // how strong its tints are beside the measured ones: the game's sky light washes them out
    one = [0, 0, 0];
  // Picture P's colour at (x, z), linear light
  function look(P, x, z) {
    const g = GAIN * 2 ** linear(P.L, x, z);
    one[0] = g * 2 ** (RICH * linear(P.R, x, z));
    one[1] = g;
    one[2] = g * 2 ** (RICH * linear(P.B, x, z));
    return one;
  }
  /* The beds of the rock, by height: how light each is, and how far it goes from the ground's colour to dark red (0) or pale sand (1). The beds dip gently, as they do round the
     anticline, and swell along the wall. */
  const bed = [1, 0.3];
  function strata(x, y, z) {
    const h = y + 0.03 * x - 0.02 * z + 5 * vnoise(x * 0.004, z * 0.004);
    bed[0] = 1 + 0.2 * vnoise(h * 0.045, 3.3) + 0.26 * vnoise(h * 0.21, 9.1) + 0.12 * vnoise(h * 0.7, 5.5);
    bed[1] = smooth(0.15, 0.55, vnoise(h * 0.028, 21.7) + 0.4 * vnoise(h * 0.16, 2.9));
    return bed;
  }
  // m: the finest streamed cells (CELL in moab.js, wilson.js). They take the same pictures and the same measure of a wall as the 2 m grid round the launch, or its border shows
  const FINEST = SW.PHONE ? 20 : 10,
    COARSE = SW.PHONE ? 4 : 2.5;
  let C = null;
  const rock = [0]; // how much of the last colour asked for was bare wall
  // The colour of the ground at (x, y, z); ny: the up part of its normal; cell: how far apart the points are that ask, m
  function color(x, y, z, ny, out, cell = 0) {
    C = C || { red: U.lin(0x8c4a34), pale: U.lin(0xb07a58), varnish: U.lin(0x45281f), now: new THREE.Color(), next: new THREE.Color() };
    // The finest picture whose points do not lie closer than those that ask, and the next one where it ends
    let done = false;
    for (const P of ALL) {
      if (P.L.step * COARSE < cell && P !== LAST) continue;
      const d = inside(P.L, x, z);
      if (d <= 0 && P !== LAST) continue;
      const k = P === LAST ? 1 : smooth(0, P.edge, d);
      if (!done) {
        out.fromArray(look(P, x, z));
        if (k >= 1) break;
        done = k;
      } else {
        C.next.fromArray(look(P, x, z));
        out.lerp(C.next, 1 - done);
        break;
      }
    }
    // (close up it is measured over 16 m, on the 2 m grid round the launch as on the 10 m tiles beside it, so that no edge shows between the two)
    const own = Math.sqrt(1 / Math.max(0.01, ny * ny) - 1),
      steep = own > 0.35 && cell <= FINEST ? 1.15 * slope(x, z, 8) : own,
      wall = smooth(0.75, 1.5, steep);
    rock[0] = wall;
    if (wall > 0.01) {
      const [tone, pale] = strata(x, y, z),
        run = vnoise((x + 0.7 * z) * 0.06, y * 0.006); // the dark varnish where water runs down the face
      C.now
        .copy(C.red)
        .lerp(C.pale, 0.7 * pale)
        .lerp(out, 0.3)
        .multiplyScalar(tone)
        .lerp(C.varnish, 0.45 * smooth(0.1, 0.5, run) * smooth(1.2, 2.5, steep));
      out.lerp(C.now, 0.9 * wall);
    }
    if (cell <= FINEST && y < 2600) {
      // (what 5 m points cannot show: sand, gravel and low brush)
      out.multiplyScalar(1 + 0.1 * vnoise(x * 0.3, z * 0.3) + 0.08 * vnoise(x * 0.9, z * 0.9));
    }
    return out;
  }
  // The sheet of treetops: the dull green of tamarisk
  const thicket = (x, z, out) => out.setRGB(0.075, 0.1, 0.042).multiplyScalar(1 + 0.25 * vnoise(x * 0.06, z * 0.06));
  // For jungfrau-rock.js: after color(), how much of the place is bare rock, and how much is snow
  const shares = {
    get 0() {
      return rock[0];
    },
    1: 0
  };
  // For Ultra and Max: [open, built, water, how much of the look is the world's own colour]
  function land(x, z, out) {
    out[0] = 1 - woods(x, z);
    out[1] = 0;
    out[2] = isWater(x, z) ? 1 : 0;
    out[3] = 1;
    return out;
  }
  // names of data's heights, as in NEST, and of its colours, finest first: [[name, edge (m)], ...]. ground(x, z, bed): the run of its launch
  function add(data, nest, pictures, ground) {
    more = ground;
    ends(data);
    for (const [name, edge] of nest) NEST.push({ G: data[name], edge, name });
    ALL.unshift(...pictures.map(([name, edge]) => ({ L: data[name + 'Light'], R: data[name + 'Red'], B: data[name + 'Blue'], edge })));
  }
  /* The ground as it is drawn round a launch. At its border the fine ground (near: the world's near grid) takes the shape of the streamed ground's cells, or the sky
     would show between the two on a cliff. Everywhere else it is the survey's.
     ease: over how many metres it does so. */
  const drawn =
    (near, cell, ease = 16) =>
    (x, z) => {
      const y = height(x, z),
        d = Math.min(x - near.x0, near.x1 - x, z - near.z0, near.z1 - z); // m inside the border
      if (d < 0 || d >= ease) return y;
      const { x0, z0 } = DATA.wide,
        fx = (x - x0) / cell,
        fz = (z - z0) / cell,
        ix = Math.floor(fx),
        iz = Math.floor(fz),
        at = (i, j) => height(x0 + (ix + i) * cell, z0 + (iz + j) * cell),
        row = j => (fx > ix ? lerp(at(0, j), at(1, j), fx - ix) : at(0, j));
      return lerp(fz > iz ? lerp(row(0), row(1), fz - iz) : row(0), y, smooth(0, ease, d));
    };
  const MAX_H = 3950; // m: nothing on the map is higher (Mount Peale, 3,877)
  SW.moabGround = {
    add,
    drawn,
    height,
    slope,
    flat,
    color,
    shares,
    land,
    kind,
    isWater,
    woods,
    canopy,
    thicket,
    look,
    PICTURES,
    KIND,
    BASE: DATA.base,
    WIDE: DATA.wide,
    MAX_H
  };
})();
