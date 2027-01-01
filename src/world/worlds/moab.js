/* World: Moab, Utah, flown from the cliff edge of Anticline Overlook, which hang glider pilots call Antichrist, to Kane Creek valley (docs/MOAB.md). The real
   canyon country from Dead Horse Point to Arches, with the La Sal Mountains on the horizon. Free flight only so far. What is still rough: docs/MOAB.md.

   The frame: metres, x to the east, z to the south (-z is north), 0,0 at the tip of the overlook. Heights are metres above the sea.
   This file holds the site: the places, the air, the light, and what is built. The ground is moab-ground.js, the launch moab-launch.js. Its air, thermals, rock faces and
   place names are the modules of the Jungfrau map, and its people and gliders on the ground those of the Rio map: they work on any ground.
   Uses: util/util.js, world/worlds/moab-ground.js, moab-launch.js; in build(): jungfrau-air.js, jungfrau-thermals.js, jungfrau-rock.js, jungfrau-labels.js, rio-props.js,
     site-parts.js. Used by: world/engine-world.js (through SW.worlds), ui/menus.js. */
(function () {
  'use strict';
  const U = SW.util,
    { smooth, lerp } = U,
    G = SW.moabGround,
    L = SW.moabLaunch,
    FT = 0.3048;

  /* ---------- 1. Places ---------- */
  // The landing field: the flattest open ground below the launch. Nobody has confirmed where pilots really land. To move it: here, and the grid `field` in tools/moab/make-data.py
  const LZ = { x: 1262, z: -3070, r: 75, name: 'KANE CREEK' }; // m: its middle, and how far it is level all round
  /* A second field, for who finds no lift: a level bench over the near bank of the river, straight ahead of the launch (glide 4.8; Kane Creek needs 6.7, which a Sport 3 does not reach
     without a climb first). Chosen on the map like the first one. */
  const RIVER = { x: -2480, z: -260, r: 75, name: 'RIVER' };
  // The field nearer to (x, z): the HUD's pointer and the spot landing go by it (world.lzAt)
  const lzAt = (x, z) => (Math.hypot(x - RIVER.x, z - RIVER.z) < Math.hypot(x - LZ.x, z - LZ.z) ? RIVER : LZ);
  // [name, kind, x, z, height (m), rank], for the names in the air (jungfrau-labels.js) and for tasks
  const PLACES = [
    ['Anticline Overlook', 'peak', 0, 0, 1749, 2],
    ['Kane Creek field', 'village', LZ.x, LZ.z, 1260, 1],
    ['River field', 'village', RIVER.x, RIVER.z, 1241, 1],
    ['Potash ponds', 'lake', -4650, -2600, 1300, 2],
    ['Colorado River', 'lake', -2300, -2300, 1200, 2],
    ['Moab', 'village', 6806, -11825, 1227, 1],
    ['Dead Horse Point', 'peak', -9757, -394, 1800, 2],
    ['Castleton Tower', 'peak', 22642, -20502, 2000, 1],
    ['Fisher Towers', 'peak', 28080, -28712, 1700, 2],
    ['Mount Peale', 'peak', 34827, 3066, 3877, 1],
    ['Mount Tukuhnikivatz', 'peak', 32140, 2960, 3805, 1]
  ].map(([name, kind, x, z, y, rank]) => ({ name, kind, x, z, y, rank }));

  /* ---------- 2. The day ---------- */
  /* An afternoon in May: the sun stands in the west and warms the north-west cliff, and the wind comes up it out of the canyon. Cloud base is high, as it is over the
     desert, but under the tops of the La Sals, which still have their snow. */
  const SUN = { az: 268, elev: 40 },
    CLOUD_BASE = 3600, // m
    LAUNCH_Y = G.height(L.LIP.x, L.LIP.z),
    WIND = { alt0: 1250, alt1: LAUNCH_Y, mph0: 6, mph1: 11, from0: -20, from1: 0, compass: L.BEARING },
    THERMALS = {
      box: { x0: -7500, z0: -13000, x1: 9000, z1: 4500 },
      count: 70,
      seed: 57,
      strong: 1.25,
      front: [[-560, -170]], // off the cliff, on the way of the launch
      house: [[200, -1100], [-900, 600], [1000, 500], [1500, -2000], [2900, -2600], [4200, -6500], [1400, -5200]] // prettier-ignore
    };

  /* ---------- 3. What is built ---------- */
  const inField = (x, z) => Math.min(Math.hypot(x - LZ.x, z - LZ.z) / LZ.r, Math.hypot(x - RIVER.x, z - RIVER.z) / RIVER.r); // under 1: on one of the two fields
  // A place to land: open ground that is nearly level. In this country that is the floor of the valleys, the sand flats and the mesa tops
  const open = (x, z) => !G.isWater(x, z) && (inField(x, z) < 1 || (G.woods(x, z) < 0.3 && G.slope(x, z, 10) < 0.14));
  const R = 200, // m: the fine ground round the launch reaches this far to each side
    SPAN = 81920,
    // Its middle: the launch, moved to a corner of the streamed ground's cells, so that the two meet without a gap
    snap = (v, from) => from + Math.round((v - from) / 40) * 40,
    NEAR = { x: snap(L.LIP.x, G.WIDE.x0), z: snap(L.LIP.z, G.WIDE.z0) };

  // Bushes: blackbrush and low junipers, where the air photo has dark spots on the red ground
  function bushes(api) {
    const S = SW.rioProps.pile(),
      rand = U.makeRand(4242),
      TONES = [0x5a6136, 0x4b5530, 0x6d6c44, 0x3f4a2c],
      P = G.PICTURES,
      patch = (cx, cz, r, most, pic) => {
        for (let k = 0, n = 0; k < most * 14 && n < most; k++) {
          const a = 6.2832 * rand(),
            d = r * Math.sqrt(rand()),
            x = cx + d * Math.cos(a),
            z = cz + d * Math.sin(a),
            size = 0.35 + 0.9 * rand() * rand(),
            dark = G.look(P[2], x, z)[1] / G.look(P[pic], x, z)[1]; // over 1: darker here than the ground round about
          if (rand() > 0.12 + smooth(0.95, 1.35, dark)) continue;
          if (L.open(x, z) < 1 || inField(x, z) < 1 || G.isWater(x, z) || G.slope(x, z, 3) > 0.6) continue;
          S.at(x, api.drawnH(x, z) + 0.25 * size, z, 6.28 * rand(), size);
          const hex = TONES[(rand() * 4) | 0];
          S.ball([0, 0, 0], 1, hex, 0.75);
          if (size > 0.7) S.ball([0.7, 0.1, 0.3], 0.7, hex, 0.9);
          n++;
        }
      },
      few = SW.PHONE ? 0.4 : 1;
    patch(L.LIP.x, L.LIP.z, 190, 900 * few, 0);
    patch(LZ.x, LZ.z, 420, 900 * few, 1);
    patch(RIVER.x, RIVER.z, 300, 300 * few, 2);
    api.add(S.mesh(), !SW.PHONE, true);
  }
  // The landing fields: on each the rings of the target and a windsock, and at Kane Creek a few pilots with their gliders at the edge
  function field(api) {
    const { mat, windsock, targetRings } = SW.siteParts.builder(api),
      P = SW.rioProps,
      S = P.pile(),
      rand = U.makeRand(77);
    for (const { x, z } of [LZ, RIVER]) {
      targetRings([12, 8, 4], x, G.height(x, z), z);
      windsock(x + 48, z + 30, mat(0xd8d6d0));
    }
    for (const [dx, dz, turn, sail] of [
      [72, 48, 2.6, 2],
      [84, 36, 2.2, 4]
    ]) {
      const x = LZ.x + dx,
        z = LZ.z + dz;
      S.at(x, api.drawnH(x, z) - 0.03, z, turn);
      P.glider(S, P.SAILS[sail], P.SAILS[sail + 1]);
      for (const off of [3, 4.3]) {
        S.at(x + off, api.drawnH(x + off, z - 2) - 0.03, z - 2, -2 + rand());
        P.person(S, ['look', 'stand', 'hips', 'wave'][(rand() * 4) | 0], P.anyone(rand, 'town'));
      }
    }
    api.add(S.mesh(), true, true);
  }

  let air = null;
  function build(api) {
    air = SW.jungfrauAir.make({
      x0: -9600,
      z0: -15000,
      size: 20000,
      height: G.height,
      sun: () => SUN,
      cover: (x, z) => [1.15, 0.95, 0.5, 0][G.kind(x, z)]
    });
    api.setLift(P => air.lift(P));
    const therm = SW.jungfrauThermals.make(api, { ...THERMALS, base: CLOUD_BASE, height: G.height, warmth: air.heatAt, water: G.isWater });
    api.setLift(P => therm.lift(P));
    W.rivalThermals = therm.strongOnes; // (the birds circle in them, and the glide help finds them)
    W.newFlight = therm.newFlight; // (made anew at every build, because world/cloud-detail.js wraps it)
    L.draw(api);
    field(api);
    bushes(api);
    SW.jungfrauLabels.make(api, { places: PLACES, height: G.height });
    SW.jungfrauRock.make(api, {
      step: CELL,
      x0: G.WIDE.x0,
      z0: G.WIDE.z0,
      near: W.near,
      color: G.color,
      shares: G.shares,
      flat: G.flat,
      shade: (x, z) => lerp(1, W.canopyFarK, smooth(0.3, 0.62, G.canopy(x, z))),
      tint: W.shadowTint
    });
  }
  const CELL = SW.PHONE ? 20 : 10, // m: the finest ground beyond the launch. The rock faces reach 800 m (jungfrau-rock.js), so 32 * CELL * k must be more
    az = (SUN.az * Math.PI) / 180,
    up = (SUN.elev * Math.PI) / 180,
    START = L.at(-9.6, 0);
  /* The drawn ground. At its border the fine ground takes the shape of the streamed ground's cells, or the sky would show between the two
     on the cliff. Everywhere else it is the survey's (G.height). */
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
    key: 'moab',
    name: 'Antichrist',
    sub: `Moab, Utah · ${(Math.round(LAUNCH_Y / FT / 10) * 10).toLocaleString('en-US')} ft · cliff launch`,
    tag: 'ANTICLINE OVERLOOK · MOAB, UTAH',
    blurb:
      'A bare cliff edge at the end of Hatch Point, 1,800 ft over the Colorado River, with no ramp: run over the slickrock and off. Red walls and canyons on every side, the pale potash ponds across the river, and the snow of the La Sal Mountains behind you. Climb along the north-west cliff first, then glide over the ridge to the flat ground in Kane Creek valley, two miles to the north-east. No lift? The bench over the river bank, straight ahead, is the nearer field.',
    credit: 'Ground: U.S. Geological Survey, 3DEP · Colors: USDA NAIP 2024, contains modified Copernicus Sentinel data 2024', // (shown under the site's text in the menu; the terms: open-data/LICENSE-DATA.md)
    only: ['free'],
    feature: 'moab', // the switch it is behind (SW.FEAT, docs/DEV-ONLY.md)
    gliders: ['sport', 'gecko', 'rx', 't3'], // no Falcon or Malibu: it is a site for topless gliders (the owner, 2027-01-01)
    noTow: true, // launched on foot only: a start on tow picked at another site does not count here (ui/menus.js)
    xcTasks: {},
    cloudBase: CLOUD_BASE,
    bearing: 0, // the compass bearing of -z: the map lies north up
    seed: 33,
    near: { x0: NEAR.x - R, x1: NEAR.x + R, z0: NEAR.z - R, z1: NEAR.z + R, gx: R, gz: R, under: 70 }, // 2 m. under: how far the streamed ground hides below it (world/terrain-tiles.js)
    far: { x0: G.BASE.x0, x1: G.BASE.x1, z0: G.BASE.z0, z1: G.BASE.z1, gx: 256, gz: 256 },
    tiles: {
      x0: G.WIDE.x0,
      z0: G.WIDE.z0,
      roots: [1, 1],
      cell: CELL,
      levels: Math.round(Math.log2(SPAN / 32 / CELL)) + 1,
      ...(SW.PHONE ? { k: 1.5 } : { k: 3.4, cache: 1300 })
    },
    maxH: G.MAX_H,
    sun: [Math.sin(az) * Math.cos(up), Math.sin(up), -Math.cos(az) * Math.cos(up)],
    sunColor: 0xfff0d8,
    sunInt: 3.0,
    hemi: [0xc9def8, 0x9c6a4c, 1.0], // (the red ground throws its light back up)
    skyGrad: { top: 0x1f5cb8, mid: 0x5c9ade, hor: 0xbcd3e6 },
    haze: 0xbccfe0,
    fog: 0.000016, // m^-1: dry desert air, the La Sals stand clear at 35 km
    exposure: 0.6,
    sky: { turbidity: 3, rayleigh: 1.1, mie: 0.004, g: 0.8 },
    shadowTint: [0.55, 0.58, 0.72],
    snowyTrees: false,
    treeCount: 0,
    farTrees: 0,
    canopyFarK: 0.8,
    start: { x: START[0], z: START[1], dx: L.dx, dz: L.dz, runLen: 9.1 },
    timeBase: 90,
    wind: WIND,
    lz: { x: LZ.x, z: LZ.z, out: 100, hgt: 15 }, // (no line of its own: the final is flown into the wind)
    lzAt,
    lzM: inField,
    places: PLACES,
    gates: () => [],
    noGrass: () => true, // (no lawn in the desert: its brush is bushes())
    landable: open,
    openField: open,
    turbAt: P => (air ? air.turb(P) : 0),
    height,
    color: G.color,
    land: G.land,
    trueColours: true, // (Max paints the country in color()'s own colours, not as American farmland: render/ultra/country-photo.js)
    treeDensity: () => 0,
    canopy: G.canopy,
    canopyCol: G.thicket,
    canopyH: 5, // m: tamarisk and willow
    build
  };
  SW.worlds.moab = W;
  // For the tests, the tools and the next steps (docs/MOAB.md)
  SW.moab = { PLACES, LZ, RIVER, SUN, air: () => air };
})();
