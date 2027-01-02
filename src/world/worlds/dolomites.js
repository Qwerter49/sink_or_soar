/* World: the Dolomites, flown from the hang gliders' launches at Col Rodella, over the Val di Fassa, and Duca d'Aosta, over Cortina (docs/DOLOMITES.md). The real
   mountains from the Rosengarten to Monte Pelmo, on laser heights. What career mode adds: dolomites-career.js. What is still rough: docs/DOLOMITES.md.

   One map, two sites: each is a world of its own in SW.worlds that differs in its launch, its field and its hour of the day (SITES).
   The frame: metres, x to the east, z to the south (-z is north), 0,0 on the south slope of Col Rodella. Heights are metres above the sea.
   This file holds the sites: the places, the air, the light, and what is built. The ground is dolomites-ground.js. The look of its rock is dolomites-rock.js, the Cinque Torri dolomites-torri.js. Its houses, roads, lifts and waterfalls are dolomites-towns.js. Its air, thermals and
   place names are the modules of the Jungfrau map, and its people and gliders on the ground those of the Rio map: they work on any ground.
   Uses: util/util.js, world/worlds/dolomites-ground.js; in build(): jungfrau-air.js, jungfrau-thermals.js, dolomites-rock.js, dolomites-torri.js, dolomites-towns.js,
     jungfrau-labels.js, rio-props.js, site-parts.js. Used by: world/engine-world.js (through SW.worlds), ui/menus.js. */
(function () {
  'use strict';
  const U = SW.util,
    { smooth, lerp } = U,
    G = SW.dolomitesGround,
    TOWNS = SW.townsOf(SW.dolomitesTownData),
    K = G.KIND;

  /* ---------- 1. Places ---------- */
  /* The landing fields, where the German federation's list has them: Campitello's lower field (the list's point lies 100 m south-west, by the road) and Campo di Sotto
     under Cortina. r: m, level and open this far round the middle. */
  const CAMPITELLO = { x: -632, z: 2210, r: 70, name: 'CAMPITELLO' },
    SOTTO = { x: 28841, z: -2771, r: 60, name: 'CAMPO DI SOTTO' },
    FIELDS = [CAMPITELLO, SOTTO];
  const lzAt = (x, z) => (Math.hypot(x - SOTTO.x, z - SOTTO.z) < Math.hypot(x - CAMPITELLO.x, z - CAMPITELLO.z) ? SOTTO : CAMPITELLO);
  // [name, kind, x, z, height (m), rank], for the names in the air (jungfrau-labels.js) and for tasks. A summit's place is the highest point of this ground there
  const PLACES = [
    ['Sassolungo', 'peak', -1610, -3190, 3181, 1],
    ['Sassopiatto', 'peak', -3090, -2000, 2958, 2],
    ['Cinque Dita', 'peak', -1470, -1910, 2997, 2],
    ['Piz Boè', 'peak', 5540, -1420, 3152, 1],
    ['Sass Pordoi', 'peak', 3970, -480, 2950, 2],
    ['Marmolada', 'peak', 7320, 6840, 3343, 1],
    ['Gran Vernel', 'peak', 5860, 5980, 3210, 2],
    ['Rosengarten', 'peak', -10310, 4660, 2981, 1],
    ['Vajolet towers', 'peak', -9910, 3750, 2813, 2],
    ['Catinaccio d’Antermoia', 'peak', -8600, 2460, 3004, 2],
    ['Sassongher', 'peak', 8280, -7990, 2665, 2],
    ['Seceda', 'peak', -2290, -11600, 2519, 2],
    ['Cima Bocche', 'peak', -260, 15790, 2745, 2],
    ['Col di Lana', 'peak', 15610, -70, 2452, 2],
    ['Lagazuoi', 'peak', 20040, -4450, 2835, 2],
    ['Averau', 'peak', 21610, -530, 2649, 2],
    ['Cinque Torri', 'peak', 22700, -1460, 2361, 2],
    ['Tofana di Rozes', 'peak', 22620, -4600, 3225, 1],
    ['Tofana di Mezzo', 'peak', 23730, -6140, 3244, 1],
    ['Croda da Lago', 'peak', 26220, 1680, 2701, 2],
    ['Monte Pelmo', 'peak', 29110, 8400, 3172, 1],
    ['Civetta', 'peak', 22860, 12860, 3220, 1],
    ['Sella Pass', 'pass', 118, -1373, 2218, 1],
    ['Pordoi Pass', 'pass', 4295, 904, 2239, 1],
    ['Gardena Pass', 'pass', 3907, -5954, 2121, 2],
    ['Falzarego Pass', 'pass', 19410, -2571, 2105, 1],
    ['Giau Pass', 'pass', 22801, 1452, 2236, 2],
    ['Campitello', 'village', -1157, 2218, 1448, 1],
    ['Canazei', 'village', 1109, 2151, 1465, 1],
    ['Pozza di Fassa', 'village', -5231, 7462, 1325, 2],
    ['Moena', 'village', -7467, 13340, 1184, 2],
    ['Selva', 'village', 225, -6575, 1563, 1],
    ['Ortisei', 'village', -6436, -8691, 1236, 2],
    ['Corvara', 'village', 9007, -6026, 1568, 2],
    ['Arabba', 'village', 9108, -68, 1602, 1],
    ['Alleghe', 'village', 20419, 9953, 979, 2],
    ['Cortina d’Ampezzo', 'village', 29120, -5000, 1211, 1],
    ['Lago Fedaia', 'lake', 8983, 4123, 2053, 2]
  ].map(([name, kind, x, z, y, rank]) => ({ name, kind, x, z, y, rank }));

  /* ---------- 2. The sites and their day ---------- */
  /* A calm day in the middle of September (docs/DOLOMITES.md, "The weather"), at the hour each launch is flown. Cloud base: 3,700 m was forecast and reached over the
     Sassolungo on a real flight; Cortina's is our estimate for three hours earlier on the same day.
     up, early: the wind at the launch, and how far the valley winds have got by then; each valley has a wind of its own (dolomites-air.js).
     front: the thermal in front of the launch. At Col Rodella pilots call it the Schuhkarton (shoe box), 50 to 100 m out. */
  const SITES = {
    rodella: {
      name: 'Col Rodella',
      blurb:
        'The best known launch of the Dolomites: the steep meadow under the hut on Col Rodella, 3,200 ft over Campitello in the Val di Fassa. The towers of the Sassolungo stand right behind you, the walls of the Sella to your left and the glacier of the Marmolada ahead. The house thermal waits just in front of the launch. Climb in it, then follow the sunlit walls. The landing field lies by the river at the near end of Campitello.',
      start: { x: -454, z: 134, bearing: 165 }, // the federation's launch "SW", 2,387 m: the meadow falls 30 degrees to the south-south-east
      lz: CAMPITELLO,
      up: 177, // degrees: the wind at the launch comes up its slope
      early: 1, // the valley winds blow with all their strength
      sun: { az: 198, elev: 45 }, // 14:00
      base: 3700, // m
      front: [[-430, 232]]
    },
    cortina: {
      name: 'Duca d’Aosta',
      blurb:
        'The launch above Cortina d’Ampezzo: a slope by the Duca d’Aosta hut, right under the red and grey walls of the Tofane, 3,000 ft over the valley. It faces east, so it is flown in the morning. Climb along the sunny side of the Tofana, with the Cinque Torri, the Croda da Lago and Monte Pelmo across the valley. The landing field is Campo di Sotto, on the valley floor south of the town.',
      start: { x: 25359, z: -4482, bearing: 95 }, // 2,037 m: the slope falls 20 degrees to the east
      lz: SOTTO,
      up: 103,
      early: 1 / 3, // the valley winds have just begun
      sun: { az: 137, elev: 38 }, // 11:00
      base: 3300,
      front: [[25600, -4460]]
    }
  };
  // The way off the launch, its height and its wind profile
  function ready(S) {
    const a = (S.start.bearing * Math.PI) / 180;
    Object.assign(S.start, { dx: Math.sin(a), dz: -Math.cos(a) });
    S.y = G.height(S.start.x, S.start.z);
    S.wind = SW.dolomitesAir.profile(S.start.bearing, S.y, S.up);
    return S;
  }
  Object.values(SITES).forEach(ready);
  /* Thermals: two fields side by side, because one draws from a fixed number. strong: the autumn's climbs of 2 to 5 m/s. REACH: m, how far over its ground a thermal climbs
     at the most, so that those from the valley floor end in clear air and the clouds stand over the high ground.
     house: where pilots find them, and the sunlit feet of the big walls. */
  const REACH = 2200,
    STRONG = 1.1,
    WEST = {
      box: { x0: -12000, z0: -5500, x1: 10500, z1: 9500 },
      count: SW.PHONE ? 90 : 130,
      seed: 61,
      // under the Cinque Dita, Sassolungo's south-west side, Sella's west walls, Sass Pordoi, Belvedere, Marmolada's west and south walls, Gran Vernel, Rosengarten, Canazei's slope
      house: [[-900, -1100], [-2600, -2000], [2900, -900], [4300, 300], [3000, 1500], [6400, 7100], [7700, 7500], [5300, 6600], [-9500, 5200], [-8200, 2900], [1500, 900]] // prettier-ignore
    },
    EAST = {
      box: { x0: 10500, z0: -9000, x1: 31000, z1: 14000 },
      count: SW.PHONE ? 60 : 90,
      seed: 62,
      // Col di Lana, Lagazuoi, Averau, Cinque Torri, Tofana di Rozes' south wall, over the launch, Pocol, Croda da Lago, Pelmo, Civetta
      house: [[15600, 500], [19800, -3600], [21700, 100], [22700, -1300], [22900, -3900], [24700, -4700], [27300, -3200], [26500, 1900], [28900, 9100], [22400, 13600]] // prettier-ignore
    };

  /* ---------- 3. What is built ---------- */
  const inField = (x, z) => Math.min(...FIELDS.map(F => Math.hypot(x - F.x, z - F.z) / F.r)); // under 1: on one of the fields
  // No woods stand at the launches, on the way out from them and on the fields
  G.open.clear = (x, z) => {
    let k = 1;
    for (const { start } of Object.values(SITES))
      k *=
        smooth(90, 170, Math.hypot(x - start.x, z - start.z)) *
        smooth(60, 120, Math.hypot(x - start.x - 140 * start.dx, z - start.z - 140 * start.dz));
    for (const F of FIELDS) k *= smooth(F.r + 70, F.r + 130, Math.hypot(x - F.x, z - F.z));
    return k * TOWNS.clear(x, z); // (nor among the houses)
  };
  // A place to land: open ground that is not too steep, and no town
  const meadow = (x, z) =>
    !G.isWater(x, z) &&
    (inField(x, z) < 1 || (G.canopy(x, z) < 0.3 && G.slope(x, z, 8) < 0.25 && (G.open.clear(x, z) < 1 || G.share(K.built, x, z) < 0.5))); // (round the fields "built" is a car park or a track, and no house stands there)
  // Ground with no tufts of grass on it: the pastures up at the launches are grazed short, and rock has none
  const noGrass = (x, z) => G.height(x, z) > 1800 || G.share(K.grass, x, z) + G.share(K.trees, x, z) < 0.5 || G.slope(x, z, 6) > 0.9;

  // How much of a square of ground is wall, 0..1
  function rocky(x0, z0, size) {
    let n = 0;
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 5; i++) if (G.slope(x0 + ((i + 0.5) * size) / 5, z0 + ((j + 0.5) * size) / 5, 10) > 1) n++;
    return n / 25;
  }

  // At each launch a few pilots with their gliders and a small windsock; on each field the rings of the target, a windsock and somebody who has just landed
  // setup: where your van stands (dolomites-career.js)
  function furnish(api, setup) {
    const { mat, windsock, targetRings, parkVan } = SW.siteParts.builder(api),
      P = SW.rioProps,
      S = P.pile(),
      rand = U.makeRand(1919),
      pole = mat(0xd8d6d0),
      put = (x, z, turn) => S.at(x, api.drawnH(x, z) - 0.03, z, turn),
      someone = (x, z, turn) => {
        put(x, z, turn);
        P.person(S, ['look', 'stand', 'hips', 'photo'][(rand() * 4) | 0], P.anyone(rand, 'town'));
      };
    if (setup) parkVan(setup.van, 0.05);
    for (const { start: s } of Object.values(SITES)) {
      const at = (u, v) => [s.x + s.dx * u - s.dz * v, s.z + s.dz * u + s.dx * v], // u m down the run, v m to its right
        down = Math.atan2(s.dx, s.dz);
      for (const [u, v, turn, sail] of [
        [-20, 14, -0.4, 0],
        [-27, -12, 0.5, 2]
      ]) {
        const [x, z] = at(u, v);
        put(x, z, down + turn);
        P.glider(S, P.SAILS[sail], P.SAILS[sail + 1]);
        someone(...at(u + 0.4, v + (v < 0 ? 2.8 : -2.8)), down + turn);
      }
      for (const [u, v] of [[-4, 12], [-5.5, 13], [-9, -11], [-15, -13]]) someone(...at(u, v), down + rand() - 0.5); // prettier-ignore
      windsock(...at(8, -14), pole, 0.6);
    }
    for (const F of FIELDS) {
      targetRings([12, 8, 4], F.x, G.height(F.x, F.z), F.z);
      windsock(F.x + 45, F.z - 30, pole);
      const x = F.x + 58,
        z = F.z + 24;
      put(x, z, 2.6);
      P.glider(S, P.SAILS[5], P.SAILS[3]);
      someone(x + 3, z - 2, -2);
      someone(x + 4.3, z - 2, -1.4);
    }
    api.add(S.mesh(), true, true);
  }

  const R = 200, // m: the fine ground round the launch reaches this far to each side
    SPAN = 81920,
    CELL = SW.PHONE ? 20 : 10, // m: the finest ground beyond the launch, but for the towers (tileFiner)
    snap = (v, from) => from + Math.round((v - from) / 40) * 40; // to a corner of the streamed ground's cells, so that the two meet without a gap

  /* key: its name in SW.worlds. S: what differs (SITES). For a race (dolomites-races.js) also: still: no lift and no gusts anywhere; keep(x, z): false where no
     house may stand; cars(x, z): nor a lift's cabin; build(api): what it adds; more: fields of the world that it has its own way. */
  function world(key, S) {
    const NEAR = { x: snap(S.start.x, G.WIDE.x0), z: snap(S.start.z, G.WIDE.z0) },
      az = (S.sun.az * Math.PI) / 180,
      up = (S.sun.elev * Math.PI) / 180,
      tasks = SITES[key] === S ? SW.dolomitesTasks.make(key, SITES) : {},
      feet = m => (Math.round(m / 0.3048 / 10) * 10).toLocaleString('en-US');
    let air = null, // this build's air (jungfrau-air.js)
      winds = null; // and its winds (dolomites-air.js)
    function build(api) {
      winds = SW.dolomitesAir.make({ height: G.height, start: S.start, profile: S.wind, early: S.early });
      air = SW.jungfrauAir.make({
        x0: G.BASE.x0,
        z0: G.BASE.z0,
        size: (G.BASE.nx - 1) * G.BASE.step,
        height: G.height,
        sun: () => S.sun,
        wind: winds.wind,
        cover: (x, z) => 1 - 0.35 * G.share(K.trees, x, z) - 0.9 * G.share(K.snow, x, z) - G.share(K.water, x, z) // (woods warm less, snow throws the light back)
      });
      if (!S.still) {
        api.setLift(P => air.lift(P));
        api.setLift(P => winds.lift(P));
      }
      const sky = { base: S.base, reach: REACH, strong: STRONG, height: G.height, warmth: air.heatAt, water: G.isWater, wind: winds.wind },
        mine = E => S.front.filter(([x]) => x > E.box.x0 && x < E.box.x1),
        west = SW.jungfrauThermals.make(api, { ...sky, ...WEST, front: mine(WEST) }),
        east = SW.jungfrauThermals.make(api, { ...sky, ...EAST, front: mine(EAST), shadows: west.shadows });
      if (!S.still) api.setLift(P => west.lift(P) + east.lift(P));
      W.rivalThermals = t => (S.still ? [] : west.strongOnes(t).concat(east.strongOnes(t))); // (the birds circle in them, and the glide help finds them)
      // (made anew at every build, because world/cloud-detail.js wraps it)
      W.newFlight = () => {
        west.newFlight();
        east.newFlight();
      };
      furnish(api, W.setup);
      api.onUpdate(W.rockClock);
      SW.jungfrauLabels.make(api, { places: PLACES, height: G.height });
      // Houses, roads, lifts and waterfalls. The fields and the launches stay open: what the map has there is left out
      W.towns = TOWNS.make(api, {
        height: G.height,
        keep: (x, z) =>
          FIELDS.every(F => Math.hypot(x - F.x, z - F.z) > F.r + 40) &&
          Object.values(SITES).every(s => Math.hypot(x - s.start.x, z - s.start.z) > 90) &&
          (!S.keep || S.keep(x, z)),
        cars: S.cars
      });
      SW.dolomitesTorri.draw(api, G.height);
      if (S.build) S.build(api);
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
      sub: `Dolomites · ${feet(S.y)} ft · ${feet(S.y - G.height(S.lz.x, S.lz.z))} ft AGL`,
      tag: 'DOLOMITES · ITALY',
      blurb: S.blurb,
      credit:
        'Ground: TINITALY 1.1 (INGV), Provincia autonoma di Trento, Provincia autonoma di Bolzano · Colors: contains modified Copernicus Sentinel data 2025 · Land cover: ESA WorldCover 2021 · Houses, roads, lifts, waterfalls and the Cinque Torri: © OpenStreetMap contributors', // (shown under the site's text in the menu; the terms: open-data/LICENSE-DATA.md)
      only: ['free', ...Object.keys(tasks)],
      feature: 'dolomites', // the switch it is behind (SW.FEAT, docs/DEV-ONLY.md)
      xcTasks: tasks,
      cloudBase: S.base,
      bearing: 0, // the compass bearing of -z: the map lies north up
      seed: 51,
      near: { x0: NEAR.x - R, x1: NEAR.x + R, z0: NEAR.z - R, z1: NEAR.z + R, gx: R, gz: R }, // 2 m
      far: { x0: G.BASE.x0, x1: G.BASE.x1, z0: G.BASE.z0, z1: G.BASE.z1, gx: 275, gz: 275 }, // 160 m
      tiles: {
        x0: G.WIDE.x0,
        z0: G.WIDE.z0,
        roots: [1, 1],
        cell: CELL / 2, // (only where tileFiner() says so: the towers)
        base: 1,
        levels: Math.round(Math.log2(SPAN / 32 / CELL)) + 2,
        ...(SW.PHONE ? { k: 1.5 } : { k: 3.4, cache: 2000 })
      },
      tileFiner: (x, z, s) => G.FINE.some(g => x < g.x1 && x + s > g.x0 && z < g.z1 && z + s > g.z0 && rocky(x, z, s) > 0.1),
      tileReach: (x, z, s) => (s > 1400 ? 1 : 1 + smooth(0.1, 0.4, rocky(x, z, s))), // walls keep their edges from twice as far away
      surface: SW.dolomitesTorri.top,
      maxH: G.MAX_H,
      sun: [Math.sin(az) * Math.cos(up), Math.sin(up), -Math.cos(az) * Math.cos(up)],
      sunColor: 0xfff1dc,
      sunInt: 3.0,
      hemi: [0xc8defa, 0x74705f, 1.0],
      skyGrad: { top: 0x1f59b8, mid: 0x5490d8, hor: 0xb8cfe5 },
      haze: 0xb8cfe5,
      fog: 0.00003, // m^-1: the clear air of September; the far side of the map still shows
      exposure: 0.6,
      sky: { turbidity: 3.5, rayleigh: 1.2, mie: 0.005, g: 0.82 },
      shadowTint: [0.58, 0.63, 0.77],
      snowyTrees: false,
      treeCount: 900,
      farTrees: 0,
      treeScale: 0.75,
      canopyFarK: 0.62,
      start: { x: S.start.x, z: S.start.z, dx: S.start.dx, dz: S.start.dz, runLen: 12 },
      timeBase: 90,
      wind: S.wind,
      lz: { x: S.lz.x, z: S.lz.z, out: 100, hgt: 15 }, // (no line of its own: the final is flown into the wind)
      lzAt,
      lzM: inField,
      places: PLACES,
      gates: () => [],
      noGrass,
      landable: meadow,
      openField: meadow,
      clearing: (x, z) => Math.hypot(x - S.start.x, z - S.start.z) < 70, // no trees round the launch
      turbAt: P => (air && !S.still ? air.turb(P) + winds.turb(P) : 0),
      localWind: (P, out) => (winds ? winds.localWind(P, out) : out),
      height,
      color: G.color,
      land: G.land,
      trueColours: true, // (Max paints the country in color()'s own colours, not as American farmland: render/ultra/country-photo.js)
      treeDensity: G.treeDensity,
      treeScaleAt: (x, y) => lerp(1.1, 0.55, smooth(G.TREE_LINE - 500, G.TREE_LINE, y)), // smaller toward the tree line
      canopy: G.canopy,
      canopyCol: G.canopyCol,
      canopyH: 14, // m: spruce and larch
      build,
      ...S.more
    };
    W.air = () => air;
    SW.dolomitesRock.make(W, { maps: G.MAPS, sun: new THREE.Vector3(...W.sun), tint: W.shadowTint, over: SW.dolomitesTorri });
    return W;
  }
  for (const [key, S] of Object.entries(SITES)) SW.worlds[key] = world(key, S);
  // For the tests, the tools and the next steps (docs/DOLOMITES.md)
  SW.dolomites = { PLACES, SITES, FIELDS, world: (key, S) => world(key, ready(S)) }; // (world: for dolomites-races.js)
})();
