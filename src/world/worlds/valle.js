/* World: Valle de Bravo in Mexico, flown from the hang gliders' launch at El Peñón (docs/VALLE.md): the plateau's edge with its rock, the dry lowland in front of it
   with the landing field at the Piano, and behind it the green highland with the lake, the town and the small field at the water. Free flight only so far.

   The frame: metres, x to the east, z to the south (-z is north), 0,0 at the launch. Heights are metres above the sea.
   This file holds the places, the air, the light, and what is built. The ground is valle-ground.js. Its air, thermals, houses and place names are the modules
   of the Jungfrau map, and its people and gliders on the ground those of the Rio map: they work on any ground.
   Uses: util/util.js, world/worlds/valle-ground.js; in build(): jungfrau-air.js, jungfrau-thermals.js, jungfrau-villages.js, jungfrau-labels.js, rio-props.js,
     site-parts.js, dolomites-rock.js (the look of the rock); valle-bowl.js (what stands in the launch bowl). Used by: world/engine-world.js (through SW.worlds), ui/menus.js. */
(function () {
  'use strict';
  const U = SW.util,
    { smooth, lerp, vnoise } = U,
    G = SW.valleGround,
    K = G.KIND,
    BOWL = SW.valleBowl;

  /* ---------- 1. Places ---------- */
  /* The landing fields. The Piano where the El Peñón Classic Race has its goal. The lake field as the satellite shows it: a strip of straw 45 m wide and 85 m long that
     falls gently to the water at its south end. r: m, open this far round the middle; half: the lake field's half width and half length. */
  const PIANO = { x: -1462, z: 2084, r: 110, name: 'EL PIANO' },
    LAKE = { x: -3910, z: -13482, r: 42, half: [24, 44], name: 'LAKE FIELD' },
    FIELDS = [PIANO, LAKE];
  const lzAt = (x, z) => (Math.hypot(x - LAKE.x, z - LAKE.z) < Math.hypot(x - PIANO.x, z - PIANO.z) ? LAKE : PIANO);
  // [name, kind, x, z, height (m), rank], for the names in the air (jungfrau-labels.js) and for tasks. A summit's place is the highest point of this ground there
  const PLACES = [
    ['El Peñón, the rock', 'peak', -2434, 90, 2445, 1],
    ['El Espinazo', 'peak', -6708, 1615, 2433, 2],
    ['El Maguey', 'peak', -8218, -3570, 2588, 2],
    ['Los Tres Reyes', 'peak', -11275, -1730, 2115, 2],
    ['San Agustín', 'peak', -594, -5906, 2696, 2],
    ['Cerro Gordo', 'peak', -5726, -6668, 2620, 1],
    ['Divisadero', 'peak', -16121, -7365, 2535, 2],
    ['Saucos', 'peak', 10313, -11338, 2665, 2],
    ['Monarcas', 'peak', 14256, -12875, 3070, 2],
    ['Monte Alto', 'peak', -2164, -13612, 2229, 2],
    ['La Pila', 'peak', -16370, 4095, 1577, 2],
    ['Nevado de Toluca', 'peak', 34080, -4480, 4680, 1],
    ['Valle de Bravo', 'village', -4150, -14600, 1830, 1],
    ['Avándaro', 'village', -4700, -11300, 1900, 2],
    ['Temascaltepec', 'village', 5250, 1900, 1740, 2],
    ['Lago de Valle de Bravo', 'lake', -7200, -15000, 1779, 1]
  ].map(([name, kind, x, z, y, rank]) => ({ name, kind, x, z, y, rank }));

  /* ---------- 2. The day ---------- */
  /* The last week of February, the week of the race, at 13:30 (docs/VALLE.md, "The weather"): the south-west wind stands on the slope, thermals climb to 3,900 m. */
  const CLOUD_BASE = 3900, // m
    SUN = { az: 197, elev: 59 },
    BEARING = 225, // the launch faces south-west
    A = (BEARING * Math.PI) / 180,
    START = { x: 14.1, z: -14.1, dx: Math.sin(A), dz: -Math.cos(A) }, // 20 m up the slope from the race's launch point
    START_Y = G.height(START.x, START.z),
    // (src/sim/wind.js; from0 and from1 are degrees from the way the launch faces, to its right where over 0.) One wind for the whole map: the convergence is step 4
    WIND = { alt0: 1775, alt1: 2336, mph0: 8, mph1: 8, from0: 10, from1: 5, compass: BEARING };
  /* Thermals. reach: m, how far over its ground one climbs at the most: those from the high ground of the mesa reach cloud base and carry a cumulus, those from the
     lowland end in the blue, as most of the real ones do in February.
     house: where pilots find them; the ones without a known spot wait for step 4. */
  const THERMALS = {
    box: { x0: -18000, z0: -19500, x1: 16000, z1: 9000 },
    count: SW.PHONE ? 140 : 210,
    seed: 71,
    reach: 1650,
    strong: 1.15,
    front: [[-140, 140]], // 200 m out (the wind leans it back toward the slope): the house thermal, fed by the foothills below
    // the rock's south-west edge, the Wall, the mesa over it, the Spine, Maguey, Three Kings, Peñitas, San Agustín, Cerro Gordo, Divisadero, Saucos, Monarcas, La Torre, La Pila, the Piano's rim
    house: [[-2560, 260], [-3300, -480], [-2300, -1000], [-6900, 1750], [-8100, -3070], [-11270, -1730], [2500, -3470], [-430, -5950], [-5770, -6570], [-16650, -7380], [9600, -11240], [13990, -12370], [-2420, -13610], [-16400, 4110], [-900, 1500]] // prettier-ignore
  };

  /* ---------- 3. What is built ---------- */
  // Under 1: on one of the fields
  const onField = F => (x, z) =>
      F.half ? Math.max(Math.abs(x - F.x) / F.half[0], Math.abs(z - F.z) / F.half[1]) : Math.hypot(x - F.x, z - F.z) / F.r,
    onPiano = onField(PIANO),
    onLake = onField(LAKE),
    inField = (x, z) => Math.min(onPiano(x, z), onLake(x, z));
  // No woods stand at the launch, on the way out from it, round the houses of the bowl and on the fields. Nor round the lake field, where the land cover takes gardens for woods
  G.open.clear = (x, z) =>
    BOWL.clear(x, z) * smooth(PIANO.r + 60, PIANO.r + 120, Math.hypot(x - PIANO.x, z - PIANO.z)) * smooth(1.9, 2.7, onLake(x, z));
  G.open.paint = BOWL.paint;
  // A place to land: open ground that is not too steep, no town and no water
  const meadow = (x, z) =>
    inField(x, z) < 1 ||
    (!G.isWater(x, z) && G.canopy(x, z) < 0.3 && G.slope(x, z, 8) < 0.25 && (G.open.clear(x, z) < 1 || G.share(K.built, x, z) < 0.5)); // (round the fields "built" is a track or a wall, and no house stands there)

  // On each field the rings of the target, a windsock and somebody who has just landed
  function furnish(api) {
    const { mat, windsock, targetRings } = SW.siteParts.builder(api),
      P = SW.rioProps,
      S = P.pile(),
      rand = U.makeRand(2102),
      pole = mat(0xd8d6d0),
      put = (x, z, turn) => S.at(x, api.drawnH(x, z) - 0.03, z, turn),
      someone = (x, z, turn) => {
        put(x, z, turn);
        P.person(S, ['look', 'stand', 'hips', 'photo'][(rand() * 4) | 0], P.anyone(rand, 'town'));
      };
    for (const [F, sock, gear] of [
      [PIANO, [45, -30], [58, 24]],
      [LAKE, [-20, -36], [15, -33]] // (at the field's upper end, clear of the way in over the water)
    ]) {
      targetRings(F === LAKE ? [8, 5, 2.5] : [12, 8, 4], F.x, G.height(F.x, F.z), F.z);
      windsock(F.x + sock[0], F.z + sock[1], pole);
      const x = F.x + gear[0],
        z = F.z + gear[1];
      put(x, z, 2.6);
      P.glider(S, P.SAILS[5], P.SAILS[3]);
      someone(x + 3, z - 2, -2);
      someone(x + 4.3, z - 2, -1.4);
    }
    api.add(S.mesh(), true, true);
  }
  // How much of a square of ground is wall, 0..1
  function rocky(x0, z0, size) {
    let n = 0;
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 5; i++) if (G.slope(x0 + ((i + 0.5) * size) / 5, z0 + ((j + 0.5) * size) / 5, 10) > 1) n++;
    return n / 25;
  }

  const R = 200, // m: the fine ground round the launch reaches this far to each side
    SPAN = 81920,
    CELL = SW.PHONE ? 20 : 10, // m: the finest ground beyond the launch, but for the rock and the Wall (tileFiner)
    snap = (v, from) => from + Math.round((v - from) / 40) * 40, // to a corner of the streamed ground's cells, so that the two meet without a gap
    NEAR = { x: snap(START.x, G.WIDE.x0), z: snap(START.z, G.WIDE.z0) },
    az = (SUN.az * Math.PI) / 180,
    up = (SUN.elev * Math.PI) / 180,
    feet = m => (Math.round(m / 0.3048 / 10) * 10).toLocaleString('en-US');
  const NO_TOWERS = { top: () => -1e9, box: { x0: 0, x1: -1, z0: 0, z1: -1 } }; // (dolomites-rock.js asks what stands on the ground)
  let air = null;
  function build(api) {
    air = SW.jungfrauAir.make({
      x0: G.BASE.x0,
      z0: G.BASE.z0,
      size: (G.BASE.nx - 1) * G.BASE.step,
      height: G.height,
      sun: () => SUN,
      cover: (x, z) => 1 - 0.35 * G.share(K.trees, x, z) - G.share(K.water, x, z) // (woods warm less, the lake not at all)
    });
    api.setLift(P => air.lift(P));
    const therm = SW.jungfrauThermals.make(api, { ...THERMALS, base: CLOUD_BASE, height: G.height, warmth: air.heatAt, water: G.isWater });
    api.setLift(P => therm.lift(P));
    W.rivalThermals = therm.strongOnes; // (the birds circle in them, and the glide help finds them)
    W.newFlight = therm.newFlight; // (made anew at every build, because world/cloud-detail.js wraps it)
    furnish(api);
    BOWL.build(api, { height: G.height, field: PIANO });
    SW.jungfrauLabels.make(api, { places: PLACES, height: G.height });
    // Plain houses where the land cover says built up, white walls under red tiles; the real roofs are step 3. (Not where a finer cover grid has had its turn, nor in the bowl, where the real ones stand)
    G.COVERS.forEach((cover, i) => {
      const had = (x, z) => G.COVERS.slice(0, i).some(C => x > C.x0 && x < C.x1 && z > C.z0 && z < C.z1);
      SW.jungfrauVillages.make(api, {
        cover,
        built: K.built,
        box: { x0: -18000, z0: -20000, x1: 16000, z1: 14000 },
        height: G.height,
        keep: (x, z) => !had(x, z) && !BOWL.hasHouses(x, z) && G.open.clear(x, z) > 0.99 && !G.isWater(x, z),
        timber: 0.12,
        roof: 0x9c5238
      });
    });
  }
  /* The drawn ground. At its border the fine ground round the launch takes the shape of the streamed ground's cells, or the sky would show between the two.
     Everywhere else it is the survey's (G.height). */
  function height(x, z) {
    const y = G.height(x, z),
      d = R - Math.max(Math.abs(x - NEAR.x), Math.abs(z - NEAR.z)); // m inside the border
    if (d < 0 || d >= 16) return y;
    const fx = (x - G.WIDE.x0) / CELL,
      fz = (z - G.WIDE.z0) / CELL,
      ix = Math.floor(fx),
      iz = Math.floor(fz),
      at = (i, j) => G.height(G.WIDE.x0 + (ix + i) * CELL, G.WIDE.z0 + (iz + j) * CELL),
      row = j => (fx > ix ? lerp(at(0, j), at(1, j), fx - ix) : at(0, j));
    return lerp(fz > iz ? lerp(row(0), row(1), fz - iz) : row(0), y, smooth(0, 16, d));
  }
  const W = {
    key: 'penon',
    name: 'El Peñón',
    sub: `Valle de Bravo · ${feet(START_Y)} ft · ${feet(START_Y - G.height(PIANO.x, PIANO.z))} ft AGL`,
    tag: 'VALLE DE BRAVO · MEXICO',
    blurb:
      'Mexico’s best known launch, a wide grass slope facing south-west on the edge of a high plateau. The rock it is named for, the Devil’s Rock, stands a mile and a half to your right. Climb in the house thermal in front of the launch, then follow the sunny edge west. The Piano, the big open field on the plateau below, is an easy glide. With height to spare turn north instead: over the pine woods, past the round volcano of Cerro Gordo and down to the small field on the shore of the lake, nine miles away.',
    credit:
      'Ground: INEGI, Modelo Digital de Elevación and Continuo de Elevaciones Mexicano; Copernicus DEM · Colors: contains modified Copernicus Sentinel data 2026 · Land cover: ESA WorldCover 2021 · The rock’s outline and the houses below it: © OpenStreetMap contributors', // (shown under the site's text in the menu; the terms: open-data/LICENSE-DATA.md)
    only: ['free'],
    feature: 'valle', // the switch it is behind (SW.FEAT, docs/DEV-ONLY.md)
    xcTasks: {},
    cloudBase: CLOUD_BASE,
    bearing: 0, // the compass bearing of -z: the map lies north up
    seed: 61,
    near: { x0: NEAR.x - R, x1: NEAR.x + R, z0: NEAR.z - R, z1: NEAR.z + R, gx: R, gz: R }, // 2 m
    far: { x0: G.BASE.x0, x1: G.BASE.x1, z0: G.BASE.z0, z1: G.BASE.z1, gx: 225, gz: 225 }, // 160 m
    tiles: {
      x0: G.WIDE.x0,
      z0: G.WIDE.z0,
      roots: [1, 1],
      cell: CELL / 2, // (only where tileFiner() says so)
      base: 1,
      levels: Math.round(Math.log2(SPAN / 32 / CELL)) + 2,
      ...(SW.PHONE ? { k: 1.5 } : { k: 3.4, cache: 1500 })
    },
    tileFiner: (x, z, s) => x < G.CRAG.x1 && x + s > G.CRAG.x0 && z < G.CRAG.z1 && z + s > G.CRAG.z0 && rocky(x, z, s) > 0.1,
    tileReach: (x, z, s) => (s > 1400 ? 1 : 1 + smooth(0.1, 0.4, rocky(x, z, s))), // walls keep their edges from twice as far away
    maxH: G.MAX_H,
    sun: [Math.sin(az) * Math.cos(up), Math.sin(up), -Math.cos(az) * Math.cos(up)],
    sunColor: 0xfff2de,
    sunInt: 3.0,
    hemi: [0xc8dcf6, 0x86705a, 1.0],
    skyGrad: { top: 0x2160ba, mid: 0x5f9ad8, hor: 0xc4d2de },
    haze: 0xc2cfdb,
    fog: 0.00004, // m^-1: dust and smoke of the dry season; the Nevado still shows, pale, 35 km away
    exposure: 0.6,
    sky: { turbidity: 5, rayleigh: 1.1, mie: 0.006, g: 0.82 },
    shadowTint: [0.58, 0.62, 0.74],
    snowyTrees: false,
    treeCount: 0, // (the engine's own are spruces: here oaks stand among the pines, BOWL.trees)
    broadleaf: true,
    farTrees: 0,
    canopyFarK: 0.7,
    start: { ...START, runLen: 12 },
    timeBase: 90,
    wind: WIND,
    lz: { x: PIANO.x, z: PIANO.z, out: 100, hgt: 15 }, // (no line of its own: the final is flown into the wind)
    lzAt,
    lzM: inField,
    places: PLACES,
    gates: () => [],
    noGrass: () => true, // (at the end of the dry season there is stubble and bare earth, no lawn)
    landable: meadow,
    openField: meadow,
    clearing: (x, z) => BOWL.clear(x, z) < 0.1, // no trees on the launch
    turbAt: P => (air ? air.turb(P) : 0),
    height,
    color: G.color,
    land: G.land,
    trueColours: true, // (Max paints the country in color()'s own colours, not as American farmland: render/ultra/country-photo.js)
    treeDensity: () => 0,
    edgeTrees: rand => BOWL.trees(rand, NEAR, R),
    canopy: G.canopy,
    canopyCol: G.canopyCol,
    canopyH: 12, // m
    build
  };
  W.air = () => air;
  SW.dolomitesRock.make(W, { maps: SW.PHONE ? [] : G.MAPS, sun: new THREE.Vector3(...W.sun), tint: W.shadowTint, over: NO_TOWERS, tall: 5 });
  SW.worlds.penon = W;
  // For the tests, the tools and the next steps (docs/VALLE.md)
  SW.valle = { PLACES, FIELDS, PIANO, LAKE, SUN };
})();
