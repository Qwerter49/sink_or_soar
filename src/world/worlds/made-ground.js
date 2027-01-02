/* The ground of a map that the map maker made (docs/MAP-MAKER.md): its heights, its colours and what covers it. Plain functions of a place; nothing is drawn here.
   The frame: metres, x to the east, z to the south, 0,0 at the recipe's home. Heights are metres above the sea.

   Heights come from grids that lie inside each other (NEST; tools/mapmaker/make.py): wide (160 m, the far view), base (40 m, the whole map), on a computer fine (20 m), hill
   (10 m, where one flies), field0, field1, ... (5 m) and launch0, ... (4 m). Where a grid ends it gives way to the next one over its `edge`.
   Colours are the satellite's, with the sun taken out of them. First written for Valle de Bravo (valle-ground.js, which went its own way since).

   SW.madeGround(data, recipe): { height, slope, color, shares, land, kind, share, isWater, woods, canopy, canopyCol, treeDensity, open, KIND, BASE, HILL, WIDE }.
     data: the grids of made/<map>-data.js and -fine-data.js. recipe.treeLine: m, no woods above it (optional). open.clear(x, z), set by made-site.js: 0 where no tree may stand .. 1
   Uses: util/util.js. Used by: world/worlds/made-site.js. */
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth, vnoise } = U,
    KIND = { bare: 0, grass: 1, trees: 2, built: 3, water: 4, scrub: 5, snow: 6 }; // as in tools/mapmaker/make.py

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
  function make(DATA, recipe) {
    for (const G of Object.values(DATA)) Object.assign(G, { x1: G.x0 + (G.nx - 1) * G.step, z1: G.z0 + (G.nz - 1) * G.step });
    // The grids from the coarsest in, and over how many metres each one comes in at its edge.
    const NEST = Object.entries({ base: 1200, fine: 300, hill: 200, field: 50, launch: 50 }).flatMap(([kind, edge]) =>
      Object.keys(DATA)
        .filter(name => name.replace(/\d+$/, '') === kind)
        .map(name => ({ G: DATA[name], edge }))
    );
    function height(x, z) {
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
    function slope(x, z, d) {
      const gx = height(x + d, z) - height(x - d, z),
        gz = height(x, z + d) - height(x, z - d);
      return Math.sqrt(gx * gx + gz * gz) / (2 * d);
    }

    /* ---------- 2. What covers it ---------- */
    const COVERS = ['hillKind', 'fineKind', 'baseKind'].map(n => DATA[n]).filter(Boolean); // the finest first
    const coverAt = (x, z) => COVERS.find(G => inside(G, x, z) > G.step) || null;
    function kind(x, z) {
      const G = coverAt(x, z);
      return G ? G.cells[Math.round((z - G.z0) / G.step) * G.nx + Math.round((x - G.x0) / G.step)] : KIND.grass;
    }
    // How much of the ground round (x, z) is of a kind, 0..1: between the four points around
    function share(k, x, z) {
      const G = coverAt(x, z);
      if (!G) return 0;
      const fx = (x - G.x0) / G.step,
        fz = (z - G.z0) / G.step,
        ix = fx | 0,
        iz = fz | 0,
        tx = fx - ix,
        tz = fz - iz,
        i = iz * G.nx + ix,
        is = n => (G.cells[n] === k ? 1 : 0);
      return (is(i) * (1 - tx) + is(i + 1) * tx) * (1 - tz) + (is(i + G.nx) * (1 - tx) + is(i + G.nx + 1) * tx) * tz;
    }
    const isWater = (x, z) => share(KIND.water, x, z) > 0.5;
    /* The woods, 0 none .. 1 solid, with an edge that wanders; thin where the land cover says shrubs. None on a cliff or right at its rim.
     clear(x, z), given by made-site.js: 0 at the launch and on the landing fields, 1 away from them. */
    const open = { clear: () => 1 };
    function woods(x, z) {
      const near = k => 0.4 * share(k, x, z) + 0.3 * (share(k, x + 14, z + 14) + share(k, x - 14, z - 14)),
        s = near(KIND.trees) + 0.35 * near(KIND.scrub);
      if (s <= 0.03) return 0;
      return (
        clamp((s + 0.34 * (vnoise(x * 0.022, z * 0.022 + 1) - 0.5) - 0.2) / 0.6, 0, 1) *
        (recipe.treeLine ? smooth(recipe.treeLine, recipe.treeLine - 200, height(x, z)) : 1) *
        open.clear(x, z) *
        smooth(1.2, 0.85, slope(x, z, 15)) *
        smooth(1.2, 0.9, slope(x, z, 40))
      );
    }
    // For the engine's sheet of treetops and the dark it paints under it, which go from nothing at 0.3 to all at 0.62
    const canopy = (x, z) => {
      const w = woods(x, z);
      return w > 0.02 ? 0.3 + 0.4 * w : 0;
    };
    // Single trees along the edge of the woods; inside them is one sheet of treetops
    function treeDensity(x, y, z, steep) {
      if (steep > 1) return 0;
      const w = woods(x, z);
      return 0.8 * smooth(0.1, 0.35, w) * smooth(0.95, 0.55, w);
    }

    /* ---------- 3. Its colours ---------- */
    // The pictures, finest first
    const PICTURES = [['hill', 200], ['fine', 300], ['base', 1000], ['wide', 0]] // prettier-ignore
        .filter(([n]) => DATA[n + 'Light'])
        .map(([n, edge]) => ({ L: DATA[n + 'Light'], R: DATA[n + 'Red'], B: DATA[n + 'Blue'], edge })),
      LAST = PICTURES[PICTURES.length - 1];
    const GAIN = 0.75, // how light the ground is beside what the satellite measured
      RICH = 1.05, // how strong its tints are beside the measured ones: the game's sky light washes them out
      WARM = 0.84, // ...and how much of the blue is left: that sky light turns dry grass pink
      one = [0, 0, 0];
    // Picture P's colour at (x, z), linear light
    function look(P, x, z) {
      const g = GAIN * 2 ** linear(P.L, x, z);
      one[0] = g * 2 ** (RICH * linear(P.R, x, z));
      one[1] = g;
      one[2] = WARM * g * 2 ** (RICH * linear(P.B, x, z));
      return one;
    }
    // What the satellite saw at (x, z), for points that stand `cell` m apart
    function picture(x, z, cell, out) {
      // The finest picture whose points do not lie closer than those that ask, and the next one where it ends
      let done = false;
      for (const P of PICTURES) {
        if (P.L.step * 2.5 < cell && P !== LAST) continue;
        const d = inside(P.L, x, z);
        if (d <= 0 && P !== LAST) continue;
        const k = P === LAST ? 1 : smooth(0, P.edge, d);
        if (!done) {
          out.fromArray(look(P, x, z));
          if (k >= 1) break;
          done = k;
        } else {
          next.fromArray(look(P, x, z));
          out.lerp(next, 1 - done);
          break;
        }
      }
      return out;
    }
    const next = new THREE.Color();
    let C = null;
    const now = [0, 0]; // how much of the last colour asked for was bare rock, and how much snow (left at 0)
    // The colour of the ground at (x, y, z); ny: the up part of its normal; cell: how far apart the points are that ask, m
    function color(x, y, z, ny, out, cell = 0) {
      C = C || { rock: new THREE.Color(), lake: U.lin(0x274052) };
      picture(x, z, cell, out);
      // (a sharp shore: the picture's points are 10 to 40 m wide)
      const wet = smooth(0.35, 0.6, share(KIND.water, x, z));
      if (wet > 0) out.lerp(C.lake, 0.7 * wet);
      if (wet >= 1) {
        now[0] = 0;
        return out;
      }
      // (close up it is measured over 16 m, on the 2 m grid round the launch as on the 10 m tiles beside it, so that no edge shows between the two)
      const own = Math.sqrt(1 / Math.max(0.01, ny * ny) - 1),
        steep = own > 0.35 && cell < 12 ? 1.1 * slope(x, z, 8) : own,
        wall = smooth(0.95, 1.6, steep);
      now[0] = wall;
      if (wall > 0.01) {
        // Bare rock in the picture's own colour, greyer, with beds and streaks
        const bed = vnoise(x * 0.01, y * 0.09),
          streak = vnoise((x - 0.6 * z) * 0.07, (z + 0.6 * x) * 0.07),
          grey = (out.r + out.g + out.b) / 3;
        C.rock.setRGB(grey, 0.96 * grey, 0.9 * grey);
        out.lerp(C.rock, 0.45 * wall).multiplyScalar(1 + wall * (0.22 * bed + 0.2 * streak));
      }
      if (cell < 12) {
        // (what 10 m points cannot show: tufts, stones and bare patches)
        out.multiplyScalar(1 + 0.1 * vnoise(x * 0.3, z * 0.3) + 0.08 * vnoise(x * 0.9, z * 0.9));
      }
      return out;
    }
    /* The sheet of treetops, in the picture's own colours, so that the woods close by and the painted ones beyond the sheet match. A little of the engine's green stays in it (KEEP). */
    const KEEP = 0.15,
      TREETOP = 0.8, // how dark treetops are beside the picture
      sheet = new THREE.Color();
    const canopyCol = (x, z, col) =>
      col.lerp(picture(x, z, 12, sheet).multiplyScalar(TREETOP * (1 + 0.15 * vnoise(x * 0.011, z * 0.011))), 1 - KEEP);
    // For Ultra and Max: [open, built, water, how much of the look is the world's own colour]
    function land(x, z, out) {
      out[0] = 1 - woods(x, z);
      out[1] = share(KIND.built, x, z);
      out[2] = isWater(x, z) ? 1 : 0;
      out[3] = 1;
      return out;
    }
    return {
      height,
      slope,
      color,
      shares: now,
      land,
      kind,
      share,
      isWater,
      woods,
      canopy,
      canopyCol,
      treeDensity,
      open,
      KIND,
      BASE: DATA.base,
      HILL: DATA.hill,
      WIDE: DATA.wide
    };
  }
  SW.madeGround = make;
})();
