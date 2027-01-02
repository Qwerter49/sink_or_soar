/* The sites of a map that the map maker made (docs/MAP-MAKER.md): turns a recipe, made/<map>.js, and its data into worlds that can be flown. One script for all such
   maps, so a new place needs no script of its own. What a famous site deserves beyond it (its real air, tasks, things that stand there) is added by hand later.

   SW.madeSites.make(recipe): one world in SW.worlds for each of recipe.sites. Every entry of a recipe is explained in docs/MAP-MAKER.md.
   Air: on hills the ridge lift of Lookout (world/ridge-lift.js), on mountains of more than about 800 m the sun and wind of the Jungfrau map (jungfrau-air.js), between
   the two a mix; thermals from jungfrau-thermals.js. ridge-lift.js was tuned on a slope of 400 m and gives small ones too little for a hill that is known to be soarable:
   hence a site's `ridge`, how many times that lift (2 unless given). Nobody has measured any of it: the numbers in a recipe are guesses until somebody does.
   Uses: util/util.js, world/ridge-lift.js, world/worlds/made-ground.js, made/<map>-data.js, dolomites-towns.js; in build(): jungfrau-air.js, jungfrau-thermals.js,
     jungfrau-labels.js, rio-props.js, site-parts.js. Used by: made/<map>.js, world/engine-world.js (through SW.worlds). */
(function () {
  'use strict';
  const U = SW.util,
    { smooth, lerp, vnoise } = U,
    RAD = Math.PI / 180,
    R = 200, // m: the fine ground round the launch reaches this far to each side
    SPAN = 81920, // m: the whole drawn ground
    TALL = 2, // the lift over a hill of 100 m reaches this many times higher than ridge-lift.js has it
    CELL = SW.PHONE ? 20 : 10, // m: the finest ground beyond the launch
    WALLS = [0xe9e4d8, 0xd9d2c4, 0xc9bda8, 0xb8a58c, 0xdcdcd8, 0xa9a59c, 0xcfc7ba],
    ROOFS = [0x5a5652, 0x6b6560, 0x4c4a49, 0x77695c, 0x807a74, 0x5f5148],
    feet = m => (Math.round(m / 0.3048 / 10) * 10).toLocaleString('en-US');

  // The air over the whole map, for one site's sun
  function makeAir(key, G, K, sun, strong) {
    const ridge = (SW.ridgeLift.inst[key] = SW.ridgeLift.make({
        height: G.height,
        xCompass: 90,
        sun: () => sun,
        cover: G.woods,
        faceK: () => strong
      })),
      alps = SW.jungfrauAir.make({
        x0: G.BASE.x0,
        z0: G.BASE.z0,
        size: (G.BASE.nx - 1) * G.BASE.step,
        height: G.height,
        sun: () => sun,
        cover: (x, z) => 1 - 0.35 * G.share(K.trees, x, z) - G.share(K.water, x, z) - 0.8 * G.share(K.snow, x, z) // (woods warm less, lakes not at all)
      }),
      near = { x: 0, y: 0, z: 0 };
    // 0 a hill .. 1 a mountain. near: the place to ask ridge-lift.js about: its band over a low hill is thin, so from half way up such a hill heights count less
    function large(P) {
      const { rel, top } = ridge.sample(P.x, P.z);
      near.x = P.x;
      near.z = P.z;
      const half = top - rel / 2;
      near.y = P.y > half ? half + (P.y - half) / lerp(TALL, 1, smooth(100, 400, rel)) : P.y;
      return smooth(350, 800, rel);
    }
    // Air close over flat ground can't rise: the lift in front of a hill and on its flat top begins higher up. 0 .. 1, the share of it that is there at P
    const risen = (P, rel) =>
      lerp(smooth(0, Math.min(60, 0.6 * rel), P.y - G.height(P.x, P.z)), 1, smooth(0.04, 0.2, G.slope(P.x, P.z, 8)));
    return {
      lift(P) {
        const k = large(P),
          r = k < 1 ? ridge.info(near) : null,
          L = (r ? (1 - k) * (r.lift * risen(P, r.rel) - r.sink) : 0) + (k > 0 ? k * alps.info(P).lift : 0);
        if (SW.liftDbg) SW.liftDbg.ridge += L; // (slope lift, not a thermal: src/sim/flight.js thermLift)
        return L;
      },
      turb(P) {
        const k = large(P),
          t = (k < 1 ? (1 - k) * ridge.turb(near) : 0) + (k > 0 ? k * alps.turb(P) : 0);
        if (k >= 1) SW.ridgeLift.rot = 0;
        else SW.ridgeLift.rot *= 1 - k;
        return t;
      },
      heatAt: alps.heatAt
    };
  }

  function make(recipe) {
    const key = recipe.key,
      FACTS = SW[`made_${key}_facts`],
      G = SW.madeGround({ ...SW[`made_${key}`], ...SW[`made_${key}_fine`] }, recipe),
      K = G.KIND,
      TOWN = SW.townsOf(SW[`made_${key}_town`], 0.6), // (flat country shows far more of them at once than mountains do)
      FIELDS = recipe.fields,
      PLACES = [...FACTS.places, ...(recipe.places || [])].map(([name, kind, x, z, y, rank]) => ({ name, kind, x, z, y, rank })),
      STARTS = Object.values(recipe.sites).map(s => {
        const a = s.face * RAD;
        return { x: s.start[0], z: s.start[1], dx: Math.sin(a), dz: -Math.cos(a), runLen: s.run || 12, ...s.launch };
      });

    /* ---------- 1. Where one launches and lands ---------- */
    const inField = (x, z) => Math.min(...FIELDS.map(F => Math.hypot(x - F.x, z - F.z) / F.r)), // under 1: on one of the fields
      lzAt = (x, z) => FIELDS.reduce((a, b) => (Math.hypot(x - b.x, z - b.z) < Math.hypot(x - a.x, z - a.z) ? b : a)),
      way = (S, x, z, ahead) => Math.hypot(x - S.x - ahead * S.dx, z - S.z - ahead * S.dz),
      // 0 at the launches, on the way out from them and on the fields .. 1: neither trees nor houses there
      open = (x, z) =>
        smooth(
          0,
          35,
          Math.min(...STARTS.map(S => Math.min(way(S, x, z, 0) - 48, way(S, x, z, 70) - 34))) - 14 * vnoise(x * 0.04, z * 0.04)
        ) * Math.min(...FIELDS.map(F => smooth(F.r + 25, F.r + 70, Math.hypot(x - F.x, z - F.z))));
    G.open.clear = (x, z) => {
      const k = open(x, z);
      return k && k * TOWN.clear(x, z);
    };
    // A place to land: open ground that is not too steep, no town and no water
    const meadow = (x, z) =>
      inField(x, z) < 1 ||
      (!G.isWater(x, z) && G.canopy(x, z) < 0.3 && G.slope(x, z, 8) < 0.25 && (open(x, z) < 1 || G.share(K.built, x, z) < 0.5));

    // At the launch a few pilots with their gliders and a small windsock; on each field the rings of the target, a windsock and somebody who has just landed
    function furnish(api, S) {
      const { mat, windsock, targetRings } = SW.siteParts.builder(api),
        P = SW.rioProps,
        pile = P.pile(),
        rand = U.makeRand(2102),
        pole = mat(0xd8d6d0),
        put = (x, z, turn) => pile.at(x, api.drawnH(x, z) - 0.03, z, turn),
        someone = (x, z, turn) => {
          put(x, z, turn);
          P.person(pile, ['look', 'stand', 'hips', 'photo'][(rand() * 4) | 0], P.anyone(rand, 'town'));
        },
        at = (u, v) => [S.x + S.dx * u - S.dz * v, S.z + S.dz * u + S.dx * v], // u m down the run, v m to its right
        down = Math.atan2(S.dx, S.dz);
      for (const [u, v, turn, sail] of [
        [-16, 15, -0.4, 0],
        [-20, -14, 0.5, 2],
        [-26, 4, 0.1, 4]
      ]) {
        put(...at(u, v), down + turn);
        P.glider(pile, P.SAILS[sail], P.SAILS[sail + 1]);
        someone(...at(u + 0.4, v + (v < 0 ? 2.8 : -2.8)), down + turn);
      }
      for (const [u, v] of [[-4, 12], [-5.5, 13], [-9, -11], [-13, -12.5]]) someone(...at(u, v), down + rand() - 0.5); // prettier-ignore
      windsock(...at(8, -14), pole, 0.6);
      for (const F of FIELDS) {
        const k = Math.min(1, F.r / 60),
          x = F.x + 0.75 * F.r,
          z = F.z + 0.45 * F.r;
        targetRings([12 * k, 8 * k, 4 * k], F.x, G.height(F.x, F.z), F.z);
        windsock(F.x + 0.7 * F.r, F.z - 0.55 * F.r, pole);
        put(x, z, 2.6);
        P.glider(pile, P.SAILS[5], P.SAILS[3]);
        someone(x + 3, z - 2, -2);
        someone(x + 4.3, z - 2, -1.4);
      }
      api.add(pile.mesh(), true, true);
    }

    /* ---------- 2. One site ---------- */
    Object.entries(recipe.sites).forEach(([site, s], n) => {
      const S = STARTS[n],
        F = FIELDS[s.field],
        y = G.height(S.x, S.z),
        snap = (v, from) => from + Math.round((v - from) / 40) * 40, // to a corner of the streamed ground's cells, so that the two meet without a gap
        NEAR = { x: snap(S.x, G.WIDE.x0), z: snap(S.z, G.WIDE.z0) },
        sun = { az: s.sun[0], elev: s.sun[1] },
        low = smooth(30, 8, sun.elev), // 1: a low, warm sun
        turn = deg => ((((deg - s.face) % 360) + 540) % 360) - 180,
        W = s.wind,
        T = s.thermals || {};
      let air = null;
      function build(api) {
        air = makeAir(site, G, K, sun, s.ridge || 2);
        api.setLift(P => air.lift(P));
        const therm = SW.jungfrauThermals.make(api, {
          box: { x0: G.BASE.x0 + 2000, z0: G.BASE.z0 + 2000, x1: G.BASE.x1 - 2000, z1: G.BASE.z1 - 2000 },
          count: Math.round((T.count || 160) * (SW.PHONE ? 0.7 : 1)),
          seed: 71 + n,
          reach: T.reach || 1500,
          strong: T.strong || 1,
          front: T.front || [],
          house: T.house || [],
          base: s.cloudBase,
          height: G.height,
          warmth: air.heatAt,
          water: G.isWater
        });
        api.setLift(P => therm.lift(P));
        world.rivalThermals = therm.strongOnes; // (the birds circle in them, and the glide help finds them)
        world.newFlight = therm.newFlight; // (made anew at every build, because world/cloud-detail.js wraps it)
        furnish(api, S);
        SW.jungfrauLabels.make(api, { places: PLACES, height: G.height });
        world.town = TOWN.make(api, {
          height: api.drawnH,
          keep: (x, z) => open(x, z) > 0.99 && !G.isWater(x, z),
          walls: recipe.walls || WALLS,
          roofs: recipe.roofs || ROOFS
        });
      }
      /* The drawn ground. At its border the fine ground round the launch takes the shape of the streamed ground's cells, or the sky would show between the two */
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
      const az = sun.az * RAD,
        up = sun.elev * RAD,
        mix = (a, b) => U.lin(a).lerp(U.lin(b), low).convertLinearToSRGB().getHex();
      const world = {
        key: site,
        made: key, // (the map maker's: ui/chalk-talk.js and the tools ask)
        name: s.name,
        sub: `${recipe.region} · ${feet(y)} ft · ${feet(y - G.height(F.x, F.z))} ft AGL`,
        tag: recipe.tag,
        blurb: s.blurb,
        credit: FACTS.credit, // (shown under the site's text in the menu; the terms: open-data/LICENSE-DATA.md)
        only: ['free'],
        feature: key, // the switch it is behind (SW.FEAT, docs/DEV-ONLY.md)
        xcTasks: {},
        cloudBase: s.cloudBase,
        bearing: 0, // the compass bearing of -z: the map lies north up
        seed: 61,
        near: { x0: NEAR.x - R, x1: NEAR.x + R, z0: NEAR.z - R, z1: NEAR.z + R, gx: R, gz: R }, // 2 m
        // The hill every 20 m, for its shadows (engine-world.js sunVis); what stands on the ground still asks the survey itself (fine)
        mid: {
          x0: G.HILL.x0,
          x1: G.HILL.x1,
          z0: G.HILL.z0,
          z1: G.HILL.z1,
          gx: (G.HILL.x1 - G.HILL.x0) / 20,
          gz: (G.HILL.z1 - G.HILL.z0) / 20
        },
        fine: G.height,
        fineOver: 6, // m
        far: { x0: G.BASE.x0, x1: G.BASE.x1, z0: G.BASE.z0, z1: G.BASE.z1, gx: 250, gz: 250 }, // 160 m
        tiles: {
          x0: G.WIDE.x0,
          z0: G.WIDE.z0,
          roots: [1, 1],
          cell: CELL,
          levels: Math.round(Math.log2(SPAN / 32 / CELL)) + 1,
          ...(SW.PHONE ? { k: 1.5 } : { k: 3.4, cache: 1500 })
        },
        maxH: FACTS.top + 50,
        sun: [Math.sin(az) * Math.cos(up), Math.sin(up), -Math.cos(az) * Math.cos(up)],
        sunColor: mix(0xfff2de, 0xffd2a0),
        sunInt: 3.0,
        hemi: [0xc8dcf6, 0x86785f, 1.0],
        skyGrad: { top: 0x2466b8, mid: 0x6aa0d8, hor: mix(0xc4d2de, 0xe2cfb8) },
        haze: mix(0xc2cfdb, 0xd2cbc4),
        fog: recipe.fog || 0.00003, // m^-1
        exposure: 0.62,
        sky: { turbidity: 4, rayleigh: 1.2, mie: 0.005, g: 0.82 },
        shadowTint: [0.58, 0.62, 0.74],
        snowyTrees: false,
        treeCount: recipe.trees || 700,
        farTrees: 0,
        treeScale: 0.75,
        canopyFarK: 0.7,
        start: S,
        timeBase: 90,
        // (src/sim/wind.js: degrees from the way the launch faces, to its right where over 0)
        wind: {
          alt0: G.height(F.x, F.z),
          alt1: y + 1,
          mph0: W.low,
          mph1: W.high,
          from0: turn(W.from),
          from1: turn(W.from),
          compass: s.face
        },
        ...(W.steady ? { steadyWind: W.steady } : {}), // (one wind and no choice: src/sim/wind.js)
        lz: { x: F.x, z: F.z, out: 100, hgt: 15 }, // (no line of its own: the final is flown into the wind)
        lzAt,
        lzM: inField,
        places: PLACES,
        gates: () => [],
        noGrass: () => true,
        landable: meadow,
        openField: meadow,
        clearing: (x, z) => way(S, x, z, 0) < 55, // no trees round the launch
        turbAt: P => (air ? air.turb(P) : 0),
        height,
        color: G.color,
        land: G.land,
        trueColours: true, // (Max paints the country in color()'s own colours, not as American farmland: render/ultra/country-photo.js)
        treeDensity: G.treeDensity,
        canopy: G.canopy,
        canopyCol: G.canopyCol,
        canopyH: 10, // m
        ...s.more, // (whatever else a site wants different)
        build
      };
      world.air = () => air;
      SW.worlds[site] = world;
    });
    (SW.made = SW.made || {})[key] = { recipe, ground: G, FIELDS, PLACES };
  }
  SW.madeSites = { make };
})();
