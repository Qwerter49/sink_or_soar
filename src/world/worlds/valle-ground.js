/* The ground of the Valle de Bravo map (docs/VALLE.md): its heights, its colours and what covers it. Plain functions of a place; nothing is drawn here.
   The frame: metres, x to the east, z to the south, 0,0 at the launch of El Peñón. Heights are metres above the sea.

   Heights come from grids that lie inside each other (NEST; tools/valle/make-data.py): wide (160 m, to the Nevado de Toluca), base (40 m, the whole map), on a
   computer mesa (20 m, all that the tasks fly over), and for everybody bowl (10 m, the rock, the Wall and the Piano), lago (10 m, the town and the south of the
   lake), penon and torre (5 m, the launches), crag (5 m, the rock and the Wall, shaped by hand) and shore (5 m, the lake field). Where a grid ends it gives way to the next one over its `edge`.
   Under the lake the ground is a bed, lower than the water's level; the water itself is valle-lake.js.
   Colours are the satellite's of 19 February 2026, with the sun taken out of them: straw fields, red earth, dark woods, a green lake.

   SW.valleGround: { height, slope, flat, color, shares, land, kind, share, isWater, woods, canopy, canopyCol, treeDensity, green, open, COVERS, KIND, MAPS, CRAG, BASE, WIDE, MAX_H }.
   Uses: util/util.js, world/worlds/valle-data.js, valle-fine-data.js (not on a phone), valle-lake-data.js. Used by: world/worlds/valle.js. */
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth, vnoise } = U,
    DATA = { ...SW.valleData, ...SW.valleFine },
    KIND = { bare: 0, grass: 1, trees: 2, built: 3, water: 4, scrub: 5 }; // as in tools/valle/make-data.py
  for (const G of Object.values(DATA)) Object.assign(G, { x1: G.x0 + (G.nx - 1) * G.step, z1: G.z0 + (G.nz - 1) * G.step });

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
  // The grids from the coarsest in, and over how many metres each one comes in at its edge.
  const NEST = [['base', 1200], ['mesa', 300], ['bowl', 200], ['crag', 60], ['lago', 200], ['shore', 60], ['penon', 60], ['torre', 60]] // prettier-ignore
    .filter(([name]) => DATA[name])
    .map(([name, edge]) => ({ G: DATA[name], edge }));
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
  // The up part of the ground's normal, 1 level .. 0 a wall
  const flat = (x, z) => {
    const s = slope(x, z, 8);
    return 1 / Math.sqrt(1 + s * s);
  };

  /* ---------- 2. What covers it ---------- */
  const COVERS = ['bowlKind', 'lagoKind', 'mesaKind', 'baseKind'].map(n => DATA[n]).filter(Boolean), // the finest first. The houses stand on their points (valle.js)
    FINEST = [DATA.shoreKind, ...COVERS];
  const coverAt = (x, z) => FINEST.find(G => inside(G, x, z) > G.step) || null;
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
  const LEVEL = SW.valleLakeData.level, // m: the lake's
    onLake = (x, z) => x > -9800 && x < -2900 && z > -18100 && z < -11900,
    isWater = (x, z) => onLake(x, z) && height(x, z) < LEVEL;
  /* The woods, 0 none .. 1 solid, with an edge that wanders; thin where the land cover says shrubs. None on a cliff or right at its rim.
     Both are given by valle.js. clear(x, z): 0 at the launch and on the landing fields, 1 away from them; paint(x, z, out): what is painted on the picture there. */
  const open = { clear: () => 1, paint: () => {} };
  // How green the satellite saw the ground, 0 dry or bare .. 1 leaves
  const green = (x, z) => smooth(0.25, -0.25, linear(DATA.bowlRed, x, z));
  function woods(x, z) {
    const near = k => 0.4 * share(k, x, z) + 0.3 * (share(k, x + 14, z + 14) + share(k, x - 14, z - 14)),
      s = near(KIND.trees) + 0.35 * near(KIND.scrub);
    if (s <= 0.03) return 0;
    const y = height(x, z);
    return (
      clamp((s + 0.34 * (vnoise(x * 0.022, z * 0.022 + 1) - 0.5) - 0.2) / 0.6, 0, 1) *
      smooth(4000, 3800, y) * // (only the Nevado stands over its tree line)
      (onLake(x, z) ? smooth(LEVEL + 0.4, LEVEL + 1.4, y) : 1) *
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
  const PICTURES = [['penon', 60], ['shore', 60], ['bowl', 200], ['lago', 200], ['mesa', 300], ['base', 1000], ['wide', 0]] // prettier-ignore
      .filter(([n]) => DATA[n + 'Light'])
      .map(([n, edge]) => ({ L: DATA[n + 'Light'], R: DATA[n + 'Red'], B: DATA[n + 'Blue'], edge })),
    LAST = PICTURES[PICTURES.length - 1];
  const GAIN = 0.95, // how light the ground is beside what the satellite measured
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
  const now = [0, 0]; // how much of the last colour asked for was bare rock, and how much snow (never any)
  // The colour of the ground at (x, y, z); ny: the up part of its normal; cell: how far apart the points are that ask, m
  function color(x, y, z, ny, out, cell = 0) {
    C = C || {
      rock: U.lin(0x7d6756),
      dark: U.lin(0x433a33),
      ochre: U.lin(0x946a4b),
      lake: U.lin(0x25412f),
      shore: U.lin(0x8a7457),
      now: new THREE.Color()
    };
    picture(x, z, cell, out);
    if (onLake(x, z) && y < LEVEL + 2) {
      out.lerp(C.shore, 0.6 * smooth(LEVEL + 1.6, LEVEL + 0.5, y)); // the bare earth that the lake leaves as it falls through the dry season
      const wet = smooth(LEVEL - 0.1, LEVEL - 1.5, y);
      if (wet > 0) out.lerp(C.lake, wet); // (the bed: what shows where the water's sheet ends at the map's far, coarse ground)
      if (wet >= 1) {
        now[0] = 0;
        return out;
      }
    }
    // (close up it is measured over 16 m, on the 2 m grid round the launch as on the 10 m tiles beside it, so that no edge shows between the two)
    const own = Math.sqrt(1 / Math.max(0.01, ny * ny) - 1),
      steep = own > 0.35 && cell < 12 ? 1.1 * slope(x, z, 8) : own,
      wall = smooth(0.95, 1.6, steep);
    now[0] = wall;
    if (wall > 0.01) {
      // Old volcanic rock: brown grey, in tall columns, with dark streaks and ochre patches
      const tall = vnoise((x - 0.6 * z) * 0.07, (z + 0.6 * x) * 0.07),
        run = vnoise((x + 0.7 * z) * 0.045, y * 0.006);
      C.now
        .copy(C.rock)
        .lerp(C.ochre, 0.6 * smooth(0.1, 0.6, vnoise(x * 0.012 + 7, y * 0.02 + z * 0.012)))
        .lerp(out, 0.3)
        .multiplyScalar(1 + 0.3 * tall)
        .lerp(C.dark, 0.5 * smooth(0.1, 0.5, run));
      out.lerp(C.now, 0.8 * wall);
    }
    open.paint(x, z, out);
    if (cell < 12) {
      // (what 10 m points cannot show: tufts, stones and bare patches)
      out.multiplyScalar(1 + 0.1 * vnoise(x * 0.3, z * 0.3) + 0.08 * vnoise(x * 0.9, z * 0.9));
    }
    return out;
  }
  /* The sheet of treetops, in the picture's own colours, so that the woods close by and the painted ones beyond the sheet match: dark pine and oak in the
     highland, dull and brownish green in the dry lowland. A little of the engine's green stays in it (KEEP). */
  const KEEP = 0.06,
    TREETOP = 0.95, // how dark treetops are beside the picture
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
  SW.valleGround = {
    height,
    slope,
    flat,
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
    green,
    open,
    COVERS,
    KIND,
    MAPS: [DATA.bowl, DATA.crag], // for dolomites-rock.js: where both hold a place whole, the first one counts
    CRAG: DATA.crag, // where the ground is drawn finer than elsewhere
    BASE: DATA.base,
    WIDE: DATA.wide,
    MAX_H: 4700 // m: nothing on the map is higher (Nevado de Toluca, 4,680)
  };
})();
