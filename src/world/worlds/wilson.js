/* World: Wilson Arch, Utah, beside Highway 191 south of Moab (docs/MOAB.md, "Wilson Arch"): off the cliff, straight at the arch, through its opening and down to the
   flat ground across the highway. It lies on the Moab map (moab-ground.js) and adds finer ground of its own (wilson-data.js) round the arch. In real life this is
   public land, and flying through an arch is a stunt that one or two pilots have done. Free flight only.

   The frame is the Moab map's: metres, x to the east, z to the south, 0,0 at Anticline Overlook; the arch stands at 22422, 21544.
   Uses: util/util.js, world/worlds/moab-ground.js, wilson-data.js, wilson-arch.js; in build(): jungfrau-air.js, jungfrau-thermals.js, jungfrau-rock.js, jungfrau-labels.js,
     rio-props.js, site-parts.js; in flight: ui/hud.js (showFlash). Used by: world/engine-world.js (through SW.worlds), ui/menus.js. */
(function () {
  'use strict';
  const U = SW.util,
    { lerp, smooth } = U,
    G = SW.moabGround,
    A = SW.wilsonArch,
    DATA = SW.wilsonData,
    FT = 0.3048;

  /* ---------- 1. Places ---------- */
  // The flattest open ground that a glider reaches after the opening: across the highway, a glide of 8 from under the arch. Chosen on the map
  const LZ = { x: 22060, z: 21728, r: 50, name: 'HIGHWAY 191' };
  // ...and the strip by the road straight behind the arch, 170 m from it, for who comes out low
  const ROAD = { x: 22302, z: 21422, r: 32, name: 'ROADSIDE' };
  const lzAt = (x, z) => (Math.hypot(x - ROAD.x, z - ROAD.z) < Math.hypot(x - LZ.x, z - LZ.z) ? ROAD : LZ);
  // The rings of a target need level ground: it is evened out round both
  const level = {};
  function ground(x, z, bed) {
    for (const L of [LZ, ROAD]) {
      const d = Math.hypot(x - L.x, z - L.z);
      if (d < 26) return lerp((level[L.name] = level[L.name] || bed(L.x, L.z)), bed(x, z), smooth(13, 26, d));
    }
    return A.ground(x, z, bed);
  }
  G.add(DATA, [['wilson', 500], ['wilsonNear', 60]], [['wilsonNear', 120], ['wilson', 300]], ground); // prettier-ignore

  const PLACES = [
    ['Wilson Arch', 'peak', 22422, 21544, 1903, 1],
    ['Highway 191 field', 'village', LZ.x, LZ.z, 1833, 1],
    ['Roadside', 'village', ROAD.x, ROAD.z, 1847, 2],
    ['Mount Peale', 'peak', 34827, 3066, 3877, 1],
    ['Mount Tukuhnikivatz', 'peak', 32140, 2960, 3805, 1]
  ].map(([name, kind, x, z, y, rank]) => ({ name, kind, x, z, y, rank }));

  /* ---------- 2. The day ---------- */
  // A spring afternoon, the sun in the south-west on the side of the arch that you fly to, and a light wind up the cliff
  const SUN = { az: 225, elev: 48 },
    CLOUD_BASE = 3600, // m
    LAUNCH_Y = G.height(A.LIP.x, A.LIP.z),
    WIND = { alt0: 1840, alt1: LAUNCH_Y, mph0: 3, mph1: 6, from0: 0, from1: 0, compass: A.BEARING },
    THERMALS = { box: { x0: 18000, z0: 17000, x1: 27000, z1: 24500 }, count: 24, seed: 191, strong: 1, house: [[23000, 21300], [21600, 21000]] }; // prettier-ignore

  /* ---------- 3. What is built ---------- */
  const inField = (x, z) => Math.min(Math.hypot(x - LZ.x, z - LZ.z) / LZ.r, Math.hypot(x - ROAD.x, z - ROAD.z) / ROAD.r); // under 1: on one of the two fields
  const open = (x, z) => !G.isWater(x, z) && (inField(x, z) < 1 || G.slope(x, z, 10) < 0.14);
  const CELL = SW.PHONE ? 20 : 10, // m: the finest ground beyond the near grid
    near = { x0: 22000, x1: 22960, z0: 21400, z1: 22000, gx: 480, gz: 300, under: 40 }, // 2 m, from the field to 190 m past the launch, on corners of the 40 m cells
    EASE = 60; // m: how gently it takes the shape of the coarser cells at its border (moab-ground.js drawn())

  // Junipers and blackbrush, where the air photo has dark spots
  function bushes(api) {
    const S = SW.rioProps.pile(),
      rand = U.makeRand(1911),
      TONES = [0x46512c, 0x3c4a2a, 0x59603a, 0x6d6c44],
      spot = { L: DATA.wilsonNearLight, R: DATA.wilsonNearRed, B: DATA.wilsonNearBlue },
      wide = { L: DATA.wilsonLight, R: DATA.wilsonRed, B: DATA.wilsonBlue },
      most = SW.PHONE ? 1100 : 3000;
    for (let k = 0, n = 0; k < most * 14 && n < most; k++) {
      const x = near.x0 + 20 + (near.x1 - near.x0 - 40) * rand(),
        z = near.z0 + 20 + (near.z1 - near.z0 - 40) * rand(),
        dark = G.look(spot, x, z)[1] / G.look(wide, x, z)[1]; // under 1: darker here than the ground round about
      if (rand() > 0.02 + smooth(0.95, 0.6, dark)) continue;
      const u = A.along(x, z),
        [s, t] = A.toArch(x, z);
      if (inField(x, z) < 1 || (u > -45 && u < 12 && Math.abs(A.across(x, z)) < 13) || G.slope(x, z, 3) > 0.6) continue;
      if (Math.abs(s) < 30 && Math.abs(t) < 24) continue; // (none under the arch)
      const size = 0.5 + 1.3 * rand() * rand();
      S.at(x, api.drawnH(x, z) + 0.3 * size, z, 6.28 * rand(), size);
      const hex = TONES[(rand() * 4) | 0];
      S.ball([0, 0.2, 0], 1, hex, 0.95);
      if (size > 0.8) S.ball([0.7, 0.1, 0.3], 0.75, hex, 0.9);
      n++;
    }
    api.add(S.mesh(), !SW.PHONE, true);
  }
  // The launch and the field: a friend with a camera at each, a second glider, the windsocks and the rings
  function people(api) {
    const { mat, windsock, targetRings } = SW.siteParts.builder(api),
      P = SW.rioProps,
      S = P.pile(),
      rand = U.makeRand(28),
      down = Math.atan2(A.dx, A.dz), // the turn of a thing that looks down the run
      put = (x, z, turn, size) => S.at(x, api.drawnH(x, z) - 0.03, z, turn, size),
      someone = (x, z, turn, pose) => (put(x, z, turn, 0.94 + 0.12 * rand()), P.person(S, pose, P.anyone(rand, 'town')));
    const [gx, gz] = A.at(-24, 13);
    put(gx, gz, down - 0.4);
    P.glider(S, P.SAILS[2], P.SAILS[3]);
    someone(...A.at(-8, 10), down, 'photo');
    someone(...A.at(-22, 9), down, 'hips');
    someone(...A.fromArch(-3, -32), Math.atan2(H2, H2), 'photo'); // (on the far side of the arch, looking back through it)
    someone(...A.fromArch(1, -34), Math.atan2(H2, H2), 'wave');
    someone(LZ.x + 58, LZ.z - 20, 1.2, 'wave');
    api.add(S.mesh(), true, true);
    windsock(...A.at(-5, -12), mat(0xd8d6d0), 0.6);
    for (const { x, z, r } of [LZ, ROAD]) {
      targetRings([12, 8, 4], x, G.height(x, z), z);
      windsock(x + r - 6, z + r / 2, mat(0xd8d6d0));
    }
  }
  const H2 = Math.SQRT1_2;
  /* Through the opening: in flight, from one side of the span to the other, lower than its roof. Told once a flight; through() counts them for the tests */
  let side = 0,
    count = 0,
    told = false;
  function watch() {
    if (state !== 'flying') {
      side = 0;
      if (state === 'ready') told = false;
      return;
    }
    const [s, t] = A.toArch(S.pos.x, S.pos.z),
      now = Math.sign(t - 4);
    if (side && now !== side && S.pos.y < A.roof(s, 4)) {
      count++;
      if (!told) showFlash('THROUGH WILSON ARCH!', 'trick');
      told = true;
    }
    side = now;
  }

  let air = null;
  function build(api) {
    air = SW.jungfrauAir.make({ x0: 17600, z0: 16700, size: 9600, height: G.height, sun: () => SUN });
    api.setLift(P => air.lift(P));
    const therm = SW.jungfrauThermals.make(api, { ...THERMALS, base: CLOUD_BASE, height: G.height, warmth: air.heatAt, water: G.isWater });
    api.setLift(P => therm.lift(P));
    W.rivalThermals = therm.strongOnes; // (the birds circle in them, and the glide help finds them)
    W.newFlight = therm.newFlight;
    A.draw(api, G.height);
    people(api);
    bushes(api);
    SW.jungfrauLabels.make(api, { places: PLACES, height: G.height });
    SW.jungfrauRock.make(api, {
      step: CELL,
      x0: G.WIDE.x0,
      z0: G.WIDE.z0,
      near,
      color: G.color,
      shares: G.shares,
      flat: G.flat,
      shade: () => 1,
      tint: W.shadowTint
    });
    api.onUpdate(watch);
  }
  const SPAN = 81920,
    az = (SUN.az * Math.PI) / 180,
    up = (SUN.elev * Math.PI) / 180,
    START = A.at(-9.6, 0);
  const W = {
    key: 'wilson',
    name: 'Wilson Arch',
    sub: `Moab, Utah · ${(Math.round(LAUNCH_Y / FT / 10) * 10).toLocaleString('en-US')} ft · cliff launch`,
    tag: 'WILSON ARCH · HIGHWAY 191, UTAH',
    blurb:
      'A short flight with one idea: off a ledge on the cliff, across the basin and through Wilson Arch. The opening is 92 ft wide at its widest and 46 ft high, and your side of it is the narrow one. Then bend left, cross the highway and land on the flat.',
    credit: 'Ground: U.S. Geological Survey, 3DEP · Colors: USDA NAIP 2024, contains modified Copernicus Sentinel data 2024',
    only: ['free'],
    feature: 'moab', // the switch of the Moab map (SW.FEAT, docs/DEV-ONLY.md)
    gliders: ['sport', 'gecko', 'rx', 't3'], // as at Antichrist
    xcTasks: {},
    cloudBase: CLOUD_BASE,
    bearing: 0,
    seed: 34,
    near,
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
    hemi: [0xc9def8, 0x9c6a4c, 1.0],
    skyGrad: { top: 0x1f5cb8, mid: 0x5c9ade, hor: 0xbcd3e6 },
    haze: 0xbccfe0,
    fog: 0.000016,
    exposure: 0.6,
    sky: { turbidity: 3, rayleigh: 1.1, mie: 0.004, g: 0.8 },
    shadowTint: [0.55, 0.58, 0.72],
    snowyTrees: false,
    treeCount: 0,
    farTrees: 0,
    canopyFarK: 0.8,
    start: { x: START[0], z: START[1], dx: A.dx, dz: A.dz, runLen: 9.1 },
    timeBase: 90,
    wind: WIND,
    lz: { x: LZ.x, z: LZ.z, out: 100, hgt: 15 },
    lzAt,
    lzM: inField,
    places: PLACES,
    gates: () => [],
    noGrass: () => true,
    landable: open,
    openField: open,
    turbAt: P => (air ? air.turb(P) : 0),
    height: G.drawn(near, CELL, EASE),
    color: G.color,
    land: G.land,
    redRock: true,
    trueColours: true,
    treeDensity: () => 0,
    canopy: () => 0,
    canopyCol: G.thicket,
    canopyH: 5,
    build
  };
  SW.worlds.wilson = W;
  // For the tests and the tools
  SW.wilson = { PLACES, LZ, ROAD, SUN, air: () => air, through: () => count };
})();
