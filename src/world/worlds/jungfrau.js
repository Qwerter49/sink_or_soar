/* World: the Jungfrau region of the Bernese Oberland, Switzerland, from the real ground (docs/JUNGFRAU.md). A square of 41 km round Kleine
   Scheidegg: the Lauterbrunnen valley with its walls of 300 to 900 m, the Schilthorn, the Eiger, Mönch and Jungfrau, Grindelwald, the
   Wetterhorn and Finsteraarhorn, the head of the Aletsch glacier, Interlaken and the ends of its two lakes.

   The frame: metres, x to the east, z to the south (-z is north), 0,0 at the Swiss grid point 2,640,000 / 1,160,000. Heights are metres above
   the sea: the valley floor lies at 800 to 900 m, the Jungfrau is 4,158 m.

   The ground is read from two grids of lidar heights (jungfrau-data.js: every 40 m, the whole square; jungfrau-fine-data.js: every 10 m, the
   flying area, computers only), blended over EDGE metres where the fine one ends. Past the square the ground goes on as its edge.
   What covers the ground is worked out from its height and its steepness (cover()): woods on the slopes up to the tree line, meadows where it
   is flatter, rock where it is steep, scree above the meadows, snow and ice above the snow line, water at the lakes' levels.

   The launch is a timber deck that stands out over the edge on posts (deck()): the real ground is too steep and too rough to stand a
   glider on, and the engine draws it from points 10 m apart, which holds no ledge.

   One map, several sites: each is a world of its own in SW.worlds that only differs in where you launch and land, the wind and the sun (SITES).
   To add one: an entry in SITES, its key in FILES_OF (src/world/world-files.js) and in tools/make-site-cards.cjs, then `npm run site-cards`.
   Uses: util/util.js, world/worlds/jungfrau-data.js, jungfrau-fine-data.js (when loaded); in build(): world/worlds/jungfrau-air.js, world/worlds/jungfrau-thermals.js, world/worlds/site-parts.js.
   Used by: world/engine-world.js (through SW.worlds), ui/menus.js.
*/
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth, vnoise, fbm } = U;

  /* ---------- 1. The ground ---------- */
  const withEdges = G => Object.assign(G, { x1: G.x0 + (G.nx - 1) * G.step, z1: G.z0 + (G.nz - 1) * G.step }),
    BASE = withEdges(SW.jungfrauData.base),
    FLY = SW.jungfrauFine ? withEdges(SW.jungfrauFine.fly) : null,
    EDGE = 320; // m: over this far the fine ground gives way to the coarse one at its edge
  // Grid G's height at (x, z), m, between its four points around; past its edge, the edge's.
  function grid(G, x, z) {
    let fx = (x - G.x0) / G.step,
      fz = (z - G.z0) / G.step;
    fx = fx < 0 ? 0 : fx > G.nx - 1.001 ? G.nx - 1.001 : fx;
    fz = fz < 0 ? 0 : fz > G.nz - 1.001 ? G.nz - 1.001 : fz;
    const ix = fx | 0,
      iz = fz | 0,
      i = iz * G.nx + ix,
      c = G.cells,
      a = c[i] + (c[i + 1] - c[i]) * (fx - ix),
      b = c[i + G.nx] + (c[i + G.nx + 1] - c[i + G.nx]) * (fx - ix);
    return G.off + G.unit * (a + (b - a) * (fz - iz));
  }
  function height(x, z) {
    if (FLY) {
      const d = Math.min(x - FLY.x0, FLY.x1 - x, z - FLY.z0, FLY.z1 - z);
      if (d >= EDGE) return grid(FLY, x, z);
      if (d > 0) return lerp(grid(BASE, x, z), grid(FLY, x, z), smooth(0, EDGE, d));
    }
    return grid(BASE, x, z);
  }
  // How steep the ground is at (x, z), rise per metre, over 2 * d metres.
  function slope(x, z, d) {
    const gx = height(x + d, z) - height(x - d, z),
      gz = height(x, z + d) - height(x, z - d);
    return Math.sqrt(gx * gx + gz * gz) / (2 * d);
  }

  /* ---------- 2. What covers it ---------- */
  const LAKES = [
      { level: 564.4, where: x => x > -7000 }, // Lake Brienz (563.7 m)
      { level: 558.4, where: x => x < -9500 } // Lake Thun (557.8 m)
    ],
    TREES = { line: 1880, wander: 130, flat: [0.2, 0.34], cliff: [1.5, 1.05] }, // m: the tree line and how far it wanders; woods grow between these slopes
    SNOW = { line: 2880, wander: 220, band: 170, cliff: [0.72, 0.45] }, // m: the snow line; ny (the normal's up part) between which snow lets go of a wall
    ROCK = [0.8, 0.62], // ny: from a slope of 37 degrees the ground shows rock, from 52 nothing else
    GRASS = [2150, 2650]; // m: meadows thin out to scree between these heights
  const isWater = (x, y) => LAKES.some(L => y < L.level && L.where(x));
  /* The woods at (x, z), 0..1, read from a grid that is worked out once for every 40 m of the square: below the tree line, on slopes too steep
     to mow and not too steep to stand on. */
  let WOODS = null;
  // 0 at the launches and on the landing fields of all the sites, 1 away from them: no woods stand there.
  const cleared = (x, z) =>
    Object.values(SITES).reduce(
      (k, S) =>
        k * smooth(90, 170, Math.hypot(x - S.start.x, z - S.start.z)) * smooth(S.lz.r, S.lz.r + 80, Math.hypot(x - S.lz.x, z - S.lz.z)),
      1
    );
  function makeWoods() {
    const { nx, nz, step, x0, z0 } = BASE,
      w = new Uint8Array(nx * nz);
    for (let j = 1; j < nz - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const x = x0 + i * step,
          z = z0 + j * step,
          h = grid(BASE, x, z),
          line = TREES.line + TREES.wander * fbm(x * 0.0007 + 4, z * 0.0007, 3);
        if (h > line + 80 || isWater(x, h)) continue;
        const s = slope(x, z, step),
          patch = 0.12 * vnoise(x * 0.004, z * 0.004 + 9); // (a ragged edge)
        w[j * nx + i] =
          255 *
          smooth(line + 60, line - 90, h) *
          smooth(TREES.flat[0], TREES.flat[1], s + patch) *
          smooth(TREES.cliff[0], TREES.cliff[1], s) *
          cleared(x, z);
      }
    return w;
  }
  function woods(x, z) {
    if (!WOODS) WOODS = makeWoods();
    const G = BASE,
      fx = clamp((x - G.x0) / G.step, 0, G.nx - 1.001),
      fz = clamp((z - G.z0) / G.step, 0, G.nz - 1.001),
      ix = fx | 0,
      iz = fz | 0,
      i = iz * G.nx + ix,
      a = WOODS[i] + (WOODS[i + 1] - WOODS[i]) * (fx - ix),
      b = WOODS[i + G.nx] + (WOODS[i + G.nx + 1] - WOODS[i + G.nx]) * (fx - ix);
    return (a + (b - a) * (fz - iz)) / 255;
  }
  const canopy = (x, z) => smooth(0.3, 0.7, woods(x, z));
  // The shares of the ground at (x, y, z) with the normal's up part ny, into out: [rock, snow, grass] (what is left of 1 after them is scree).
  function bare(x, y, z, ny, out) {
    const big = fbm(x * 0.0009 + 3, z * 0.0009, 3),
      small = vnoise(x * 0.012, z * 0.012 + 5);
    out[0] = smooth(ROCK[0], ROCK[1], ny + 0.05 * small);
    out[1] = smooth(-SNOW.band, SNOW.band, y - SNOW.line - SNOW.wander * big + 60 * small) * smooth(SNOW.cliff[1], SNOW.cliff[0], ny);
    out[2] = smooth(GRASS[1], GRASS[0], y - 180 * big);
    return out;
  }

  let C = null; // the colours, made when first asked for
  const shares = [0, 0, 0];
  function color(x, y, z, ny, out) {
    if (!C)
      C = {
        valley: U.lin(0x6da544), // the mown meadows of the valley floor
        alp: U.lin(0x8a9a50), // the high pastures
        forest: U.lin(0x34522c),
        dark: U.lin(0x24402a),
        scree: U.lin(0x8d877b),
        rock: U.lin(0x8a8880),
        band: U.lin(0x5f5b57), // the darker beds of the limestone
        snow: U.lin(0xf4f7fb),
        ice: U.lin(0xc4d9e6),
        water: U.lin(0x2f8f96)
      };
    if (isWater(x, y)) return out.copy(C.water);
    const [rock, snow, grass] = bare(x, y, z, ny, shares),
      w = woods(x, z),
      n = vnoise(x * 0.02, z * 0.02),
      beds = 0.5 + 0.5 * Math.sin(y * 0.05 + 2.5 * vnoise(x * 0.0015, z * 0.0015 + 2)); // the rock's layers lie nearly level
    out.copy(C.valley).lerp(C.alp, smooth(1100, 2100, y)); // meadows, yellower with height
    out.lerp(C.scree, 1 - grass);
    out.lerp(C.forest, w).lerp(C.dark, w * smooth(-0.2, 0.6, fbm(x * 0.0025 + 9, z * 0.0025, 3)) * 0.5);
    out.lerp(C.rock, rock).lerp(C.band, rock * beds * 0.55);
    out.lerp(C.snow, snow).lerp(C.ice, snow * smooth(0.2, 0.7, vnoise(x * 0.003 + 7, z * 0.003)) * smooth(3100, 2500, y) * 0.5);
    return out.multiplyScalar(0.94 + 0.1 * n);
  }
  // For Ultra and Max: [open, built, water, a place with a look of its own]. All of it has its own look: no crops, hedges or barns up here.
  function land(x, z, out) {
    const y = height(x, z);
    out[0] = 1 - canopy(x, z);
    out[1] = 0;
    out[2] = isWater(x, y) ? 1 : 0;
    out[3] = 1;
    return out;
  }
  // Ground with no grass on it: rock, scree, snow and water.
  function noGrass(x, z) {
    const y = height(x, z),
      s = slope(x, z, 6);
    if (isWater(x, y)) return true;
    bare(x, y, z, 1 / Math.sqrt(1 + s * s), shares);
    return shares[0] > 0.3 || shares[1] > 0.3 || shares[2] < 0.5;
  }
  // A place to land: open, not too steep, no water.
  const meadow = (x, z) => canopy(x, z) < 0.3 && slope(x, z, 8) < 0.25 && !isWater(x, height(x, z));
  function treeDensity(x, y, z, steep) {
    if (steep > 1.2) return 0;
    const w = woods(x, z);
    return 0.8 * smooth(0.1, 0.35, w) * smooth(0.95, 0.55, w); // single trees along the edge of the woods; inside it is one sheet of treetops
  }

  /* ---------- 3. The sites ---------- */
  /* Each: where the launch deck begins and the way it points (start: x, z, dx, dz; the pilot runs off its far end), the landing field
     (lz: its middle and the way to land), the wind's shape (src/sim/wind.js: it blows onto the launch, compass is the way the launch faces),
     and the sun the ground is painted for (compass, degrees up). */
  const SITES = {
    murren: {
      name: 'Mürren',
      sub: 'off a 2,500 ft wall in the Swiss Alps',
      blurb:
        'The Lauterbrunnen valley in the Bernese Oberland: a trench a kilometre wide between walls up to 800 m high, with waterfalls down both. You run off a timber deck on the lip of the wall at Mürren, with the Eiger, Mönch and Jungfrau across the valley, and the air that climbs the sunlit wall carries you up.',
      start: { x: -4946, z: 3464, dx: 1, dz: 0 }, // the back of the deck, on the lip of the wall east of the village
      lz: { x: -4330, z: 3520, r: 260 }, // the meadows of the valley floor under the wall; r: m of it without woods
      // (gentle growth with height: over 2,000 m the engine adds its own wind aloft for a world with clouds, src/sim/wind.js ALOFT)
      wind: { alt0: 850, alt1: 2400, mph0: 5, mph1: 9, from0: 10, from1: 0, compass: 90 },
      // Where the house thermals start their way up the slope: Mürren's terrace, Birg, the Schilthorn's ridge, Wengen, Männlichen,
      // Kleine Scheidegg, Lauterbrunnen, Stechelberg, Grindelwald and First
      house: [[-5300, 3300], [-7906, 3113], [-9000, 3900], [-2954, -2007], [-1652, -2950], [43, 530], [-3940, -334], [-4481, 5250], [6165, -3838], [7153, -7703]], // prettier-ignore
      sun: { az: 135, elev: 50 }
    }
  };

  /* The launch deck of a site: DECK.long m of planks from the site's start, level with the ground there, out over the falling ground.
     top(x, z): the height of its planks at (x, z), or far below where it is not (world.surface: solid, though not part of the drawn ground).
     draw(api): the planks, the beams under them and the posts down to the rock. */
  const DECK = { long: 26, wide: 11, thick: 0.3, posts: [5, 12.5, 20, 25.4], rise: 0.4, back: 4 }; // m; back: where the pilot stands, from its back end
  function deck(S) {
    const { x: bx, z: bz } = S.start,
      n = Math.hypot(S.start.dx, S.start.dz),
      ax = S.start.dx / n,
      az = S.start.dz / n,
      y = height(bx, bz) + DECK.rise,
      at = (u, v) => [bx + ax * u - az * v, bz + az * u + ax * v]; // u m along the deck, v m to its right
    function top(x, z) {
      const u = (x - bx) * ax + (z - bz) * az,
        v = (z - bz) * ax - (x - bx) * az;
      return u >= -1 && u <= DECK.long && Math.abs(v) <= DECK.wide / 2 ? y : -1e9;
    }
    function draw(api) {
      const { THREE, add, lin } = api,
        wood = new THREE.MeshLambertMaterial({ color: lin(0x9a7b52) }),
        dark = new THREE.MeshLambertMaterial({ color: lin(0x5d4a35) }),
        turn = Math.atan2(-az, ax),
        piece = (geometry, material, u, v, py) => {
          const m = new THREE.Mesh(geometry, material),
            [x, z] = at(u, v);
          m.position.set(x, py, z);
          m.rotation.y = turn;
          add(m, true, true);
        };
      piece(new THREE.BoxGeometry(DECK.long + 1, DECK.thick, DECK.wide), wood, DECK.long / 2 - 0.5, 0, y - DECK.thick / 2);
      for (const v of [-DECK.wide / 2 + 0.5, 0, DECK.wide / 2 - 0.5])
        piece(new THREE.BoxGeometry(DECK.long + 1, 0.45, 0.3), dark, DECK.long / 2 - 0.5, v, y - DECK.thick - 0.22);
      for (const u of DECK.posts)
        for (const v of [-DECK.wide / 2 + 0.5, DECK.wide / 2 - 0.5]) {
          const [x, z] = at(u, v),
            foot = height(x, z) - 1.5,
            tall = y - DECK.thick - foot;
          if (tall > 0.5) piece(new THREE.CylinderGeometry(0.22, 0.26, tall, 8), dark, u, v, foot + tall / 2);
        }
    }
    return { top, draw };
  }

  const CLOUD_BASE = 3900, // m above sea level: a good summer day in the high Alps. Eiger, Mönch and Jungfrau stand into the clouds; the Jungfraujoch (3,463 m) is open under them
    THERMALS = { x0: -10500, z0: -7300, x1: 8000, z1: 7300 }; // where thermals stand: the flying area, a kilometre in from its edge

  function world(key, S) {
    let air = null; // this build's air (worlds/jungfrau-air.js)
    const D = deck(S);
    function build(api) {
      air = SW.jungfrauAir.make({
        x0: BASE.x0,
        z0: BASE.z0,
        size: (BASE.nx - 1) * BASE.step,
        height,
        sun: () => S.sun,
        // woods warm less than open ground, snow hardly at all, water not
        cover: (x, z, y) => (isWater(x, y) ? 0 : 1 - 0.3 * woods(x, z) - 0.65 * smooth(SNOW.line - 150, SNOW.line + 150, y))
      });
      api.setLift(P => air.lift(P));
      const therm = SW.jungfrauThermals.make(api, {
        box: THERMALS,
        base: CLOUD_BASE,
        height,
        warmth: air.heatAt,
        water: (x, z) => isWater(x, height(x, z)),
        house: S.house
      });
      api.setLift(P => therm.lift(P));
      W.rivalThermals = therm.strongOnes; // (the birds circle in them, and the glide help finds them)
      W.newFlight = therm.newFlight; // (made anew at every build, because world/cloud-detail.js wraps it)
      D.draw(api);
    }
    const az = (S.sun.az * Math.PI) / 180,
      up = (S.sun.elev * Math.PI) / 180,
      R = 200; // m: the fine ground round the launch reaches this far to each side
    const W = {
      key,
      name: S.name,
      sub: S.sub,
      tag: 'JUNGFRAU REGION · SWITZERLAND',
      blurb: S.blurb,
      only: ['free'], // the flight types it has (src/app/run-state.js modeOK)
      cloudBase: CLOUD_BASE,
      feature: 'jungfrau', // the switch it is behind (SW.FEAT, docs/DEV-ONLY.md): without it the site is not on the menu and its files never load
      bearing: 0, // the compass bearing of -z: the map lies north up
      seed: 46,
      near: { x0: S.start.x - R, x1: S.start.x + R, z0: S.start.z - R, z1: S.start.z + R, gx: R, gz: R }, // 2 m
      mid: FLY ? { x0: FLY.x0, x1: FLY.x1, z0: FLY.z0, z1: FLY.z1, gx: (FLY.x1 - FLY.x0) / 40, gz: (FLY.z1 - FLY.z0) / 40 } : undefined, // 40 m: the flying area (the mountains' shadows read it)
      far: { x0: BASE.x0, x1: BASE.x1, z0: BASE.z0, z1: BASE.z1, gx: 256, gz: 256 }, // 160 m, all of the map
      // The ground tiles: 10 m cells close by on a computer (40 m on a phone, which has no finer ground), and finer far off than at the other
      // sites (k), because here the far ground is rock faces that stand in full view.
      tiles: SW.PHONE
        ? { x0: BASE.x0, z0: BASE.z0, roots: [1, 1], levels: 8, cell: 10, base: 2, k: 1.4 }
        : { x0: BASE.x0, z0: BASE.z0, roots: [1, 1], levels: 8, cell: 10, k: 3, cache: 900 },
      fine: (x, z) => height(x, z), // the ground the engine draws and shades between the points of its 40 m grid
      maxH: 4280, // m: nothing here is higher (Finsteraarhorn, 4,274 m)
      sun: [Math.sin(az) * Math.cos(up), Math.sin(up), -Math.cos(az) * Math.cos(up)],
      sunColor: 0xfff3e0,
      sunInt: 3.0,
      hemi: [0xc8defd, 0x6a6a60, 1.05],
      skyGrad: { top: 0x2259b8, mid: 0x5590d8, hor: 0xb6cfe6 },
      haze: 0xb6cfe6,
      fog: 0.00005, // thin mountain air: the far side of the map still shows
      exposure: 0.6,
      sky: { turbidity: 4, rayleigh: 1.3, mie: 0.005, g: 0.82 },
      shadowTint: [0.42, 0.48, 0.64],
      snowyTrees: false,
      treeCount: 900,
      farTrees: 0,
      treeScale: 0.75,
      canopyFarK: 0.45,
      // On the deck, DECK.back m from its back end; the run takes the rest of it, to half a metre from the far end
      start: {
        x: S.start.x + DECK.back * S.start.dx,
        z: S.start.z + DECK.back * S.start.dz,
        dx: S.start.dx,
        dz: S.start.dz,
        runLen: DECK.long - DECK.back - 0.5
      },
      timeBase: 60,
      wind: S.wind,
      lz: { x: S.lz.x, z: S.lz.z, out: 100, hgt: 15 }, // (no line of its own: the final is flown into the wind)
      gates: () => [],
      noGrass: (x, z) => D.top(x, z) > 0 || noGrass(x, z), // (none through the planks)
      landable: meadow,
      clearing: (x, z) => Math.hypot(x - S.start.x, z - S.start.z) < 70, // no trees round the launch
      openField: meadow,
      turbAt: P => (air ? air.turb(P) : 0),
      height,
      surface: D.top, // the deck is solid (src/world/engine-world.js gridH)
      color,
      land,
      treeDensity,
      treeScaleAt: (x, y) => lerp(1.1, 0.55, smooth(TREES.line - 500, TREES.line + 60, y)), // smaller toward the tree line
      canopy,
      canopyH: 13,
      build
    };
    return W;
  }
  for (const [key, S] of Object.entries(SITES)) SW.worlds[key] = world(key, S);
  SW.jungfrau = { height, slope, woods, SITES }; // (for the tests and the tools)
})();
