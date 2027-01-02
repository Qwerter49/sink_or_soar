/* World: Valle de Bravo in Mexico, flown from the hang gliders' launches at El Peñón and La Torre (docs/VALLE.md): the plateau's edge with its rock, the dry lowland in front of it
   with the landing field at the Piano, and behind it the green highland with the lake, the town and the small field at the water. Its tasks start at El Peñón.

   The frame: metres, x to the east, z to the south (-z is north), 0,0 at the launch. Heights are metres above the sea.
   This file holds the places, the air, the light, and what is built. The ground is valle-ground.js. Its air is valle-air.js, its tasks valle-tasks.js; its houses and place names are the modules
   of the Jungfrau map, and its people and gliders on the ground those of the Rio map: they work on any ground.
   Uses: util/util.js, world/worlds/valle-ground.js, valle-air.js, valle-tasks.js; in build(): jungfrau-villages.js, jungfrau-labels.js, rio-props.js,
     site-parts.js, dolomites-rock.js (the look of the rock); valle-bowl.js and valle-shore.js (what stands in the launch bowl and at the lake), valle-lake.js (the water). Used by: world/engine-world.js (through SW.worlds), ui/menus.js. */
(function () {
  'use strict';
  const U = SW.util,
    { smooth, lerp, vnoise } = U,
    G = SW.valleGround,
    K = G.KIND,
    BOWL = SW.valleBowl,
    SHORE = SW.valleShore,
    LAKE_LEVEL = SW.valleLake.LEVEL;

  /* ---------- 1. Places ---------- */
  /* The landing fields. The Piano where the El Peñón Classic Race has its goal. The lake field at Santa María, a tongue of land in the lake (valle-shore.js).
     r: m, open this far round the middle; half: about the lake field's half width and half length. up: the way it is landed, whatever the wind: the 36 race pilots
     who landed there in 2024 all came in over the water like this. */
  const PIANO = { x: -1462, z: 2084, r: 110, name: 'EL PIANO' },
    LAKE = { ...SHORE.FIELD, r: 30, half: [12, 32], up: { x: -0.17, z: -0.985 } },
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
  /* The last week of February, the week of the race (docs/VALLE.md, "The weather"): thermals climb to 3,600 m. */
  const AIR = SW.valleAir, // the wind, the thermals and the evening's glass-off (valle-air.js)
    CLOUD_BASE = AIR.BASE; // m
  /* The two launches. At El Peñón the south-west wind stands on the slope; La Torre stands in the wind off the lake, from 285 degrees.
     strong: the thermals' strength as a share of the race's hour: late in the day they are weaker. */
  const SITES = {
    penon: {
      name: 'El Peñón',
      blurb:
        'Mexico’s best known launch, a wide grass slope facing south-west on the edge of a high plateau. The rock it is named for, the Devil’s Rock, stands a mile and a half to your right. Climb in the house thermal in front of the launch, then follow the sunny edge west. The Piano, the big open field on the plateau below, is an easy glide. With height to spare turn north instead: over the pine woods, past the round volcano of Cerro Gordo and down to the small field on the shore of the lake, nine miles away.',
      start: { x: 14.1, z: -14.1, bearing: 225 }, // 20 m up the slope from the race's launch point
      lz: PIANO,
      wind: AIR.windAtLaunch(225),
      sun: { az: 197, elev: 59 }, // 13:30
      strong: 1
    },
    torre: {
      name: 'La Torre',
      blurb:
        'The first launch of Valle de Bravo, flown by hang gliders since the late seventies: a small, steep concrete platform on Monte Alto, 1,400 ft straight above the lake. The west wind off the water holds you up along the ridge until the evening, with the red roofs of the town on your right. The field at Santa María lies right below on the shore. It is tiny: come in low over the water, heading north.',
      start: { ...SHORE.TORRE },
      lz: LAKE,
      wind: AIR.windAtLaunch(270, true),
      sun: { az: 248, elev: 30 }, // 16:30
      strong: 0.75
    }
  };
  for (const S of Object.values(SITES)) {
    const a = (S.start.bearing * Math.PI) / 180;
    Object.assign(S.start, { dx: Math.sin(a), dz: -Math.cos(a) });
    S.y = G.height(S.start.x, S.start.z);
  }
  const TASKS = SW.valleTasks.make(SITES.penon.start);

  /* ---------- 3. What is built ---------- */
  // Under 1: on one of the fields
  const inField = (x, z) => Math.min(Math.hypot(x - PIANO.x, z - PIANO.z) / PIANO.r, SHORE.onField(x, z));
  // No woods stand at the launches, on the ways out from them, round the real houses and on the fields
  G.open.clear = (x, z) => BOWL.clear(x, z) * SHORE.clear(x, z) * smooth(PIANO.r + 60, PIANO.r + 120, Math.hypot(x - PIANO.x, z - PIANO.z));
  G.open.paint = (x, z, out) => (z < -8000 ? SHORE : BOWL).paint(x, z, out);
  // A place to land: open ground that is not too steep, no town and no water
  const meadow = (x, z) =>
    inField(x, z) < 1.3 || // (and the banks of the lake field)
    (!G.isWater(x, z) && G.canopy(x, z) < 0.3 && G.slope(x, z, 8) < 0.25 && (G.open.clear(x, z) < 1 || G.share(K.built, x, z) < 0.5)); // (round the fields "built" is a track or a wall, and no house stands there)

  // On the Piano the rings of the target, a windsock and somebody who has just landed (the lake field: valle-shore.js)
  function furnish(api, setup) {
    const { mat, windsock, targetRings, parkVan } = SW.siteParts.builder(api),
      P = SW.rioProps,
      S = P.pile(),
      rand = U.makeRand(2102),
      put = (x, z, turn) => S.at(x, api.drawnH(x, z) - 0.03, z, turn),
      [x, z] = [PIANO.x + 58, PIANO.z + 24];
    if (setup) parkVan(setup.van, 0.05); // (yours: valle-career.js)
    targetRings([12, 8, 4], PIANO.x, G.height(PIANO.x, PIANO.z), PIANO.z);
    windsock(PIANO.x + 45, PIANO.z - 30, mat(0xd8d6d0));
    put(x, z, 2.6);
    P.glider(S, P.SAILS[5], P.SAILS[3]);
    for (const [a, turn] of [
      [3, -2],
      [4.3, -1.4]
    ]) {
      put(x + a, z - 2, turn);
      P.person(S, ['look', 'stand', 'hips', 'photo'][(rand() * 4) | 0], P.anyone(rand, 'town'));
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
    feet = m => (Math.round(m / 0.3048 / 10) * 10).toLocaleString('en-US');
  const SKY = { top: 0x2160ba, mid: 0x5f9ad8, hor: 0xc4d2de };
  const NO_TOWERS = { top: () => -1e9, box: { x0: 0, x1: -1, z0: 0, z1: -1 } }; // (dolomites-rock.js asks what stands on the ground)
  function world(key, S) {
    const NEAR = { x: snap(S.start.x, G.WIDE.x0), z: snap(S.start.z, G.WIDE.z0) },
      az = (S.sun.az * Math.PI) / 180,
      up = (S.sun.elev * Math.PI) / 180,
      tasks = key === 'penon' ? TASKS : {};
    let air = null;
    function build(api) {
      air = AIR.make(api, {
        site: key,
        square: { x0: G.BASE.x0, z0: G.BASE.z0, size: (G.BASE.nx - 1) * G.BASE.step },
        height: G.height,
        water: G.isWater,
        sun: () => S.sun,
        cover: (x, z) => 1 - 0.35 * G.share(K.trees, x, z) - G.share(K.water, x, z), // (woods warm less, the lake not at all)
        strong: S.strong
      });
      W.rivalThermals = air.rivalThermals; // (the birds circle in them, and the glide help finds them)
      W.newFlight = air.newFlight; // (made anew at every build, because world/cloud-detail.js wraps it)
      furnish(api, W.setup);
      BOWL.build(api, { height: G.height, field: PIANO });
      SHORE.build(api, { height: G.height, level: LAKE_LEVEL });
      SW.valleLake.build(api, [SKY.hor, SKY.top]);
      SW.jungfrauLabels.make(api, { places: PLACES, height: G.height });
      // Plain houses where the land cover says built up, white walls under red tiles; but only where no finer cover grid has had its turn and no real ones stand (valle-houses.js)
      G.COVERS.forEach((cover, i) => {
        const had = (x, z) => G.COVERS.slice(0, i).some(C => x > C.x0 && x < C.x1 && z > C.z0 && z < C.z1);
        SW.jungfrauVillages.make(api, {
          cover,
          built: K.built,
          box: { x0: -18000, z0: -20000, x1: 16000, z1: 14000 },
          height: G.height,
          keep: (x, z) => !had(x, z) && !BOWL.hasHouses(x, z) && !SHORE.hasHouses(x, z) && G.open.clear(x, z) > 0.99 && !G.isWater(x, z),
          timber: 0.12,
          roof: 0x7d4433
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
      key,
      name: S.name,
      sub: `Valle de Bravo · ${feet(S.y)} ft · ${feet(S.y - G.height(S.lz.x, S.lz.z))} ft AGL`,
      tag: 'VALLE DE BRAVO · MEXICO',
      blurb: S.blurb,
      credit:
        'Ground: INEGI, Modelo Digital de Elevación and Continuo de Elevaciones Mexicano; Copernicus DEM · Colors: contains modified Copernicus Sentinel data 2026 · Land cover: ESA WorldCover 2021 · The rock’s outline, houses and the landing field: © OpenStreetMap contributors', // (shown under the site's text in the menu; the terms: open-data/LICENSE-DATA.md)
      only: ['free', ...Object.keys(tasks)],
      feature: 'valle', // the switch it is behind (SW.FEAT, docs/DEV-ONLY.md)
      xcTasks: tasks,
      ...(key === 'penon' ? { skies: AIR.SKIES } : {}), // (the pick in the menu: SW.skyOf)
      get morning() {
        return key === 'penon' ? AIR.morning(key) : null; // (the evening's hour, for its light)
      },
      localWind: AIR.localWind,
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
      skyGrad: SKY,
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
      start: { x: S.start.x, z: S.start.z, dx: S.start.dx, dz: S.start.dz, runLen: 12 },
      timeBase: 90,
      wind: S.wind,
      lz: { x: S.lz.x, z: S.lz.z, out: 100, hgt: 15 }, // (no line of its own: the final is flown into the wind)
      lzAt,
      lzM: inField,
      places: PLACES,
      gates: () => [],
      noGrass: () => true, // (at the end of the dry season there is stubble and bare earth, no lawn)
      landable: meadow,
      finalOver: (x, z) => z > LAKE.z && z < LAKE.z + 330 && Math.abs(x - LAKE.x - 0.17 * (z - LAKE.z)) < 90 && G.isWater(x, z), // (the way in to the lake field)
      openField: meadow,
      clearing: (x, z) => G.open.clear(x, z) < 0.1, // no trees on the launch
      turbAt: P => (air ? air.turb(P) : 0),
      height,
      surface: (x, z) => (G.isWater(x, z) ? LAKE_LEVEL : -1e9), // (the water, over its bed)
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
    SW.dolomitesRock.make(W, {
      maps: SW.PHONE ? [] : G.MAPS,
      sun: new THREE.Vector3(...W.sun),
      tint: W.shadowTint,
      over: NO_TOWERS,
      tall: 5
    });
    return W;
  }
  for (const [key, S] of Object.entries(SITES)) SW.worlds[key] = world(key, S);
  // For the tests, the tools and the next steps (docs/VALLE.md)
  SW.valle = { PLACES, FIELDS, PIANO, LAKE, SITES };
})();
