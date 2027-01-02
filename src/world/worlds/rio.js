/* World: Rio de Janeiro, flown from the hang gliders' ramp at Pedra Bonita to the beach of São Conrado (docs/RIO.md). The real mountains and shore, from
   Barra da Tijuca to Niterói: Pedra da Gávea, Dois Irmãos, the forest of Tijuca, Corcovado, the lagoon, Copacabana and the Sugarloaf.
   Its one task is the Christ Run (TASKS). What is still rough: docs/RIO.md.

   The frame: metres, x to the east, z to the south (-z is north), 0,0 at the ramp's lip. Heights are metres above the sea.
   This file holds the site: the places, the air, the light, and what is built. The ground is rio-ground.js, the ramp rio-launch.js, the beach
   rio-beach.js, the sea rio-sea.js, the statue rio-christ.js, the city rio-city.js, people and small things rio-props.js. Its air, thermals and place names are the modules of the Jungfrau map, which work on any ground.
   Uses: util/util.js, world/worlds/rio-ground.js, rio-launch.js, rio-beach.js; in build(): rio-sea.js, rio-christ.js, rio-city.js, jungfrau-air.js, jungfrau-thermals.js,
     jungfrau-labels.js, site-parts.js. Used by: world/engine-world.js (through SW.worlds), ui/menus.js. */
(function () {
  'use strict';
  const U = SW.util,
    { smooth } = U,
    G = SW.rioGround,
    L = SW.rioLaunch,
    B = SW.rioBeach,
    FT = 0.3048;

  /* ---------- 1. Places ---------- */
  // Corcovado's top, where the statue of Christ stands: x, z, the height of its platform (m), and the way it looks (compass, degrees: about east)
  const CHRIST = { x: 7036, z: -3989, y: 702, faces: 97 };
  // [name, kind, x, z, height (m), rank], for the names in the air (jungfrau-labels.js) and for tasks
  const PLACES = [
    ['Pedra Bonita', 'peak', -370, 10, 693, 2],
    ['Pedra da Gávea', 'peak', -580, 1050, 842, 1],
    ['Dois Irmãos', 'peak', 4020, 310, 534, 1],
    ['Corcovado', 'peak', 7036, -3989, 702, 1],
    ['Sugarloaf', 'peak', 12580, -4260, 392, 1],
    ['Pico da Tijuca', 'peak', -740, -4900, 1020, 1],
    ['São Conrado', 'village', 1500, 1000, 6, 1],
    ['Rocinha', 'village', 3148, 60, 120, 2],
    ['Leblon', 'village', 5700, -400, 5, 2],
    ['Ipanema', 'village', 7700, -350, 5, 1],
    ['Copacabana', 'village', 9900, -2000, 5, 1],
    ['Barra da Tijuca', 'village', -4200, 2500, 5, 1],
    ['Maracanã', 'village', 5005, -8395, 12, 2],
    ['Lagoa', 'lake', 7097, -1741, 0, 2]
  ].map(([name, kind, x, z, y, rank]) => ({ name, kind, x, z, y, rank }));
  G.CLEARED.push([CHRIST.x, CHRIST.z, 32, 50], [B.CLUB.x, B.CLUB.z, 60, 100]);

  /* The Christ Run, the flight Rio's pilots wait for (Cross Country Magazine's guide): along the hills to Rocinha, across Leblon to the statue, and home to
     the beach. The guide says 30 km; straight between its places it is 18. The statue's cylinder is wide, so that you turn 400 m short of it. */
  const START = L.at(-9.6, 0), // where the pilot stands on the planks
    STATUE_R = 400, // m
    TURNS = [
      { x: 3148, z: 60, r: 400, name: 'ROCINHA' },
      { x: 5700, z: -400, r: 500, name: 'LEBLON' },
      { x: CHRIST.x, z: CHRIST.z, r: STATUE_R, name: 'CORCOVADO' }
    ],
    GOAL = { x: B.LZ.x, z: B.LZ.z, r: 200, name: 'BEACH GOAL' },
    LENGTH = [...TURNS, GOAL].reduce(
      ([km, a], p) => [km + Math.hypot(p.x - a.x, p.z - a.z) / 1000, p],
      [0, { x: START[0], z: START[1] }]
    )[0],
    TASKS = {
      xc: {
        name: 'Rio: The Christ Run',
        short: 'The Christ Run',
        cls: 'sport',
        sub: `Rocinha, Leblon, the Christ statue and back to the beach, ${Math.round(LENGTH)} km`,
        help: 'The flight every pilot in Rio waits for. Climb in front of the ramp, follow the hills to Rocinha, cross Leblon, turn at the statue and glide home to the beach. You need not go closer to the statue than the edge of its cylinder. Medium wind or less is best; 10x makes the glides short.',
        solo: true, // (no other pilots)
        ref: 3000, // s, a good time: about what the pilot of tests/rio-task.cjs takes on the Sport 3
        tps: TURNS,
        goal: GOAL
      }
    };

  /* ---------- 2. The day ---------- */
  /* A fine late morning in summer with the south-east wind the ramp is for: off the sea along the beach, and up the slope onto the ramp. The sun stands in the
     east, so that it lights the faces over the sea. Cloud base is that of a good day for the flight to Corcovado, which needs 800 m; the best days have 1,500 (the
     guide of Cross Country Magazine). */
  const SUN = { az: 72, elev: 50 },
    CLOUD_BASE = 1250, // m
    WIND = { alt0: 5, alt1: 480, mph0: 7, mph1: 11, from0: -28, from1: 0, compass: L.BEARING },
    THERMALS = {
      box: { x0: -3600, z0: -7600, x1: 9600, z1: 1700 }, // from Barra's side of Pedra da Gávea to Corcovado and the lagoon
      count: 60,
      seed: 31,
      strong: 1.35, // (the map's thermals are made for the Alps, where one from low ground is a weak one)
      front: [[260, 420]], // on the launch line, 500 m out
      // the way of the Christ Run has one at every stage: over the ramp, Dois Irmãos, Gávea, the flat ground by the lagoon, the ridges round Corcovado
      house: [[-300, 300], [-200, 1050], [1700, 100], [2900, -350], [3500, 300], [4400, -1500], [5350, -1350], [5600, -2900], [4900, -3900], [6200, -4700]] // prettier-ignore
    };

  /* ---------- 3. What is built ---------- */
  const height = (x, z) => {
    const y = G.height(x, z),
      d = Math.hypot(x - CHRIST.x, z - CHRIST.z);
    return d > 34 ? y : U.lerp(CHRIST.y, y, smooth(16, 34, d)); // (the statue's platform, level)
  };
  const isSea = G.isSea;
  const surface = (x, z) => Math.max(L.top(x, z), isSea(x, z) ? 0 : -1e9);
  // A place to land: a beach, or an open field
  const open = (x, z) =>
    !isSea(x, z) &&
    L.top(x, z) < 0 &&
    (G.sand(x, z) > -6 || (G.kind(x, z) === G.KIND.grass && G.slope(x, z, 10) < 0.16) || Math.hypot(x - B.LZ.x, z - B.LZ.z) < B.LZ.r);
  /* Where the city may stand, r: m round (x, z). Not at the ramp, on the statue's platform, in the club and its yard, on the promenade and avenue of São Conrado,
     on sand or in the water. */
  const AVENUE = B.behind(12, 20);
  const free = (x, z, r) =>
    !isSea(x, z) &&
    G.sand(x, z) < -2 &&
    Math.hypot(x, z) > 90 + r &&
    Math.hypot(x - CHRIST.x, z - CHRIST.z) > 36 + r &&
    Math.hypot(x - B.CLUB.x, z - B.CLUB.z) > 22 + r &&
    (z < 1100 ||
      x < 400 ||
      x > 2600 ||
      !AVENUE.some(p => Math.abs((x - p.x) * p.nx + (z - p.z) * p.nz) < 12 + r && Math.hypot(x - p.x, z - p.z) < 24 + r));
  const R = 200,
    SPAN = 40960 * 2,
    EDGE = 420; // m round the lip: where single trees stand
  let air = null;
  function build(api) {
    air = SW.jungfrauAir.make({
      x0: -9600,
      z0: -14000,
      size: 24000,
      height: (x, z) => Math.max(0, height(x, z)),
      sun: () => SUN,
      cover: (x, z) => (isSea(x, z) ? 0 : G.share(G.WARM, x, z))
    });
    api.setLift(P => air.lift(P));
    const therm = SW.jungfrauThermals.make(api, {
      ...THERMALS,
      base: CLOUD_BASE,
      height,
      warmth: air.heatAt,
      water: (x, z) => isSea(x, z) || Math.hypot(x - CHRIST.x, z - CHRIST.z) < STATUE_R
    });
    api.setLift(P => therm.lift(P));
    W.rivalThermals = therm.strongOnes; // (the birds circle in them, and the glide help finds them)
    W.newFlight = therm.newFlight; // (made anew at every build, because world/cloud-detail.js wraps it)
    SW.rioSea.make(api, { coast: G.COAST, sand: SW.rioData.fineSand, sky: [W.skyGrad.hor, W.skyGrad.top] });
    SW.rioMist.make(api, { top: MIST_TOP, show: () => sky() === 'clouds', bank: () => sky() !== 'day' });
    L.draw(api);
    B.make(api, { height, sand: G.sand, coast: G.coast });
    const { mat, windsock, parkVan } = SW.siteParts.builder(api),
      sock = L.at(-L.RAMP.long - 1, L.DECK.wide / 2 + 2);
    windsock(sock[0], sock[1], mat(0xd8d6d0), 0.6);
    if (W.setup) parkVan(W.setup.van, 0.05); // (yours: rio-career.js)
    SW.rioChrist.make(api, CHRIST);
    SW.rioCity.make(api, { height, sand: G.sand, coast: G.coast, palm: B.palm, sun: SUN, keep: free });
    SW.jungfrauLabels.make(api, { places: PLACES, height });
  }
  const az = (SUN.az * Math.PI) / 180,
    up = (SUN.elev * Math.PI) / 180;
  /* The skies to pick from in the menu (ui/menus.js, SW.skyOf). The first is the day above. The others stand at one hour of render/day-light.js, which
     turns the sun and colours the light; the air stays the morning's. Sunset: the sun 3 to 6 degrees up in the west, behind the statue as you come to it
     from the sea. Sea of cloud: the sun as low in the east, on the statue's face, and a layer of cloud (rio-mist.js) with its top MIST_TOP m up, under
     the ramp (507 m) and Corcovado (704 m). */
  const SKIES = [
      { key: 'day', name: 'Morning', sub: 'clear and blue' },
      { key: 'sunset', name: 'Sunset', sub: 'the sun low behind the mountains', hours: [19.4, 19.65] },
      { key: 'clouds', name: 'Sea of cloud', sub: 'sunrise, the city under cloud', hours: [7.5, 7.85] }
    ],
    MIST_TOP = 400, // m
    sky = () => (SW.skyOf ? SW.skyOf('rio') : null) || 'day';
  const W = {
    key: 'rio',
    skies: SKIES,
    get morning() {
      return SKIES.find(s => s.key === sky()).hours; // (none on the day itself: its light is the world's own)
    },
    name: 'Pedra Bonita',
    sub: `Rio de Janeiro · ${(Math.round(L.LIP / FT / 10) * 10).toLocaleString('en-US')} ft · beach landing`,
    tag: 'SÃO CONRADO · RIO DE JANEIRO, BRAZIL',
    blurb:
      'Rio’s own hang gliding ramp: a wooden runway on the edge of the Tijuca forest, 1,710 ft over the sea, with the granite head of Pedra da Gávea to your right and the beach of São Conrado at your feet. The wind comes in off the Atlantic and up the slope. Soar the rock, look east along the coast to Corcovado, Ipanema and the Sugarloaf, and land on the sand at the west end of the beach, beside the surf.',
    credit:
      'Ground: Instituto Pereira Passos, PCRJ (laser survey 2019, CC BY 4.0), Copernicus DEM © DLR, Airbus · Cover: ESA WorldCover 2021, Copernicus Sentinel data · Shore: © OpenStreetMap, Overture Maps', // (shown under the site's text in the menu; the terms: open-data/LICENSE-DATA.md)
    only: ['free', ...Object.keys(TASKS)],
    feature: 'rio', // the switch it is behind (SW.FEAT, docs/DEV-ONLY.md)
    xcTasks: TASKS,
    cloudBase: CLOUD_BASE,
    bearing: 0, // the compass bearing of -z: the map lies north up
    seed: 21,
    near: { x0: -R, x1: R, z0: -R, z1: R, gx: R, gz: R }, // 2 m
    far: { x0: G.BASE.x0, x1: G.BASE.x1, z0: G.BASE.z0, z1: G.BASE.z1, gx: 256, gz: 256 },
    tiles: {
      x0: G.WIDE.x0,
      z0: G.WIDE.z0,
      roots: [1, 1],
      ...(SW.PHONE ? { levels: 9, cell: SPAN / 32 / 256, base: 1, k: 1.5 } : { levels: 10, cell: SPAN / 32 / 512, k: 3.4, cache: 1300 })
    },
    maxH: G.MAX_H,
    sun: [Math.sin(az) * Math.cos(up), Math.sin(up), -Math.cos(az) * Math.cos(up)],
    sunColor: 0xfff1da,
    sunInt: 3.0,
    hemi: [0xcfe2f8, 0x6c7460, 1.05],
    skyGrad: { top: 0x2c6cc4, mid: 0x69a3dc, hor: 0xc4d9e8 },
    haze: 0xc2d5e2,
    fog: 0.000034, // m^-1: sea air
    exposure: 0.6,
    sky: { turbidity: 5, rayleigh: 1.2, mie: 0.005, g: 0.82 },
    shadowTint: [0.58, 0.64, 0.78],
    snowyTrees: false,
    treeCount: 0, // (the engine's own trees are spruces: here they are edgeTrees)
    broadleaf: true,
    farTrees: 0,
    canopyFarK: 0.72,
    start: { x: START[0], z: START[1], dx: L.dx, dz: L.dz, runLen: 9.1 },
    timeBase: 60,
    wind: WIND,
    lz: { x: B.LZ.x, z: B.LZ.z, out: 100, hgt: 15 }, // (no line of its own: the final is flown into the wind, along the beach)
    lzM: (x, z) => Math.hypot(x - B.LZ.x, z - B.LZ.z) / B.LZ.r,
    places: PLACES,
    gates: () => [],
    surface,
    noGrass: (x, z) => L.top(x, z) > 0 || isSea(x, z) || G.sand(x, z) > -14 || G.share(G.BUILT, x, z) > 0.5 || G.share(G.ROCK, x, z) > 0.4,
    landable: open,
    openField: open,
    clearing: (x, z) => L.open(x, z) < 1 || G.cleared(x, z) < 1,
    turbAt: P => (air ? air.turb(P) : 0),
    height,
    color: G.color,
    land: G.land,
    trueColours: true, // (Max paints the country in color()'s own colours, not as American farmland: render/ultra/country-photo.js)
    treeDensity: () => 0,
    // Single broad-leaved trees along the edge of the woods round the launch; inside them it is one sheet of treetops
    edgeTrees(rand) {
      const out = [];
      for (let k = 0; k < 20000 && out.length < (SW.PHONE ? 650 : 1100); k++) {
        const x = (rand() * 2 - 1) * EDGE,
          z = (rand() * 2 - 1) * EDGE,
          size = 0.5 + rand() * 0.4,
          w = G.woods(x, z),
          clear = L.open(x, z),
          near = smooth(260, 110, Math.hypot(x, z)); // (most of them round the launch, where you stand among them)
        // (and thick in the belt round the clearing, so that the woods end in trees and not in the edge of the sheet)
        if (
          rand() >
          Math.max(0.8 * smooth(0.1, 0.35, w) * smooth(0.95, 0.55, w) * (0.4 + 0.6 * near), clear < 1 ? 0.9 * smooth(0.1, 0.3, clear) : 0)
        )
          continue;
        if (isSea(x, z) || G.sand(x, z) > -14 || clear < 0.12 || G.slope(x, z, 4) > 1.3) continue;
        out.push({ x, z, size, wood: 'oak' });
      }
      return out;
    },
    canopy: G.canopy,
    canopyH: 13,
    build
  };
  SW.worlds.rio = W;
  // For the tests, the tools and the next steps: the places and the shape of everything (docs/RIO.md)
  SW.rio = { SKIES, MIST_TOP, PLACES, CHRIST, LZ: B.LZ, CLUB: B.CLUB, SUN, height, air: () => air };
})();
