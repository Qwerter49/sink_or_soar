/* World: central Florida round the Green Swamp, flown from Wilotree Park at Groveland, the home of Paradise Airsports (docs/FLORIDA.md).
   Flat land, 82 km square, made to be seen from cloud base at 7,500 ft: lakes, cypress swamp, pasture, groves, towns and the highways
   that pilots find their way by. There is no hill to launch from: every flight starts behind the tug (towField; sim/aerotow.js).

   The frame: metres, x to the east, z to the south, 0,0 in the middle of the airfield. Heights are metres above the sea (the land lies at 5
   to 93 m). florida-data.js has heights every 80 m, and every 4 m round the airfield; the kind of ground every 40 m (KIND); the highways as
   lines. The lakes are in florida-lakes.js, each with its real outline, and are drawn by it: the colours here are only those of dry land.

   How the ground gets its colours (paint()): when it is first needed, one picture of the whole map is painted, a texel for each cover point,
   with smaller copies of it (each half the size). color() reads the copy that fits the cells that ask (`cell`, m, from world/terrain-tiles.js):
   far away one ground cell covers many woods and fields, and a single point of the map would make it flicker. Close up the place that is
   looked up is pushed about by a noise (WARP), so that the edges of woods and lakes wander and are no stairs of 40 m.
   Past the map's edge the land goes on as its own mirror image (mirror()) as far as the camera sees (OVER), so that no edge shows from
   cloud base.

   PLACES, TURNS and TASKS are plain data that other code may read (SW.florida). To add a task: a row in TASKS with a mode key of SW.SPORT
   or SW.OPEN (modes/comp.js), then `npm run site-cards`. SW.florida.setDay('north') makes every flight's wind a north wind (null: any).
   Uses: util/util.js, world/worlds/florida-data.js, florida-lakes.js, florida-field.js (the airfield: its ground, trees, ponds, buildings and runways); in build():
     world/worlds/florida-air.js; THREE.
   Used by: world/engine-world.js (through SW.worlds), ui/menus.js, sim/aerotow.js (towField). */
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth, vnoise } = U,
    DATA = SW.floridaData,
    LAKES = SW.floridaLakes,
    FT = 0.3048;

  /* ---------- 1. The ground ---------- */
  const withEdges = G => Object.assign(G, { x1: G.x0 + (G.nx - 1) * G.step, z1: G.z0 + (G.nz - 1) * G.step }),
    BASE = withEdges(DATA.base),
    FIELD = withEdges(DATA.field),
    COVER = withEdges(DATA.cover),
    EDGE = 200; // m: over this far the fine ground of the airfield gives way to the coarse one
  // v, or as far inside the range as it lies outside: past its edge the map goes on as its mirror image
  const mirror = (v, a, b) => (v < a ? Math.min(b, 2 * a - v) : v > b ? Math.max(a, 2 * b - v) : v);
  // Grid G's height at (x, z), m, between its four points around
  function grid(G, x, z) {
    const fx = clamp((mirror(x, G.x0, G.x1) - G.x0) / G.step, 0, G.nx - 1.001),
      fz = clamp((mirror(z, G.z0, G.z1) - G.z0) / G.step, 0, G.nz - 1.001),
      ix = fx | 0,
      iz = fz | 0,
      i = iz * G.nx + ix,
      c = G.cells,
      a = c[i] + (c[i + 1] - c[i]) * (fx - ix),
      b = c[i + G.nx] + (c[i + G.nx + 1] - c[i + G.nx]) * (fx - ix);
    return G.unit * (a + (b - a) * (fz - iz));
  }
  function dryHeight(x, z) {
    const d = Math.min(x - FIELD.x0, FIELD.x1 - x, z - FIELD.z0, FIELD.z1 - z);
    if (d <= 0) return grid(BASE, x, z);
    return d >= EDGE ? grid(FIELD, x, z) : lerp(grid(BASE, x, z), grid(FIELD, x, z), smooth(0, EDGE, d));
  }

  // The lakes (florida-lakes.js), also past the edge: m to the nearest shore, over 0 on the water
  const onMap = [(x, z) => mirror(x, BASE.x0, BASE.x1), (x, z) => mirror(z, BASE.z0, BASE.z1)],
    shore = (x, z) => LAKES.shore(onMap[0](x, z), onMap[1](x, z)),
    lakeAt = (x, z) => shore(x, z) > 0;
  // The ground. Under a lake, and BANK m round it, it lies just below the water, so that the water's edge is the lake's own outline
  const BANK = 16;
  function height(x, z) {
    const y = dryHeight(x, z),
      s = shore(x, z);
    if (s <= -LAKES.FAR) return y;
    const under = LAKES.level(onMap[0](x, z), onMap[1](x, z)) - 0.4 - 1.2 * smooth(0, 50, s);
    return lerp(y, under, smooth(-LAKES.FAR, -BANK, s));
  }

  /* ---------- 2. The airfield ---------- */
  // All of it is in florida-field.js, which has the ground for 750 m to each side
  const FIELD_AT = SW.floridaField,
    { onField, inPond, LZ, CLUB, START, TOWS } = FIELD_AT;

  /* The day's wind comes from the south, the north or the east, and the tug goes that way (TOWS). The owner: "West wind days just shouldn't exist". So
     a south or north wind swings off to the east only, and the north and east winds turn a little to the right higher up, a south wind (which would
     turn to the west) does not. A new day for each flight, all three as likely (rollDay, which sim/wind.js asks). */
  const WAYS = Object.keys(TOWS);
  let day = 'south',
    asked = null; // (a day that the tests or the test list want: setDay)
  function rollDay(cross) {
    day = asked || WAYS[Math.floor(Math.random() * WAYS.length)];
    return day === 'south' ? -Math.abs(cross) : day === 'north' ? Math.abs(cross) : cross; // (degrees, over 0 to the right of the way the tug goes)
  }

  /* ---------- 3. What covers it ---------- */
  const KIND = { pasture: 0, pines: 1, cypress: 2, marsh: 3, water: 4, crops: 5, parks: 6, houses: 7, town: 8, scrub: 9, sand: 10 },
    WARP = 26; // m: how far the edges of the kinds wander
  // The kind of ground at the point nearest to (x, z). The data has no water: that is the lakes'
  function kindAt(x, z) {
    if (lakeAt(x, z)) return KIND.water;
    const ix = Math.round((mirror(x, COVER.x0, COVER.x1) - COVER.x0) / COVER.step),
      iz = Math.round((mirror(z, COVER.z0, COVER.z1) - COVER.z0) / COVER.step);
    return COVER.cells[clamp(iz, 0, COVER.nz - 1) * COVER.nx + clamp(ix, 0, COVER.nx - 1)];
  }
  const warp = (x, z, n) => WARP * vnoise(x * 0.021 + 31 * n, z * 0.021 - 17 * n);
  // How much of the ground round (x, z) the kinds in `set` cover (a table: kind -> 0..1), between the four points of the grid, edges wandering
  function share(set, x0, z0) {
    const x = mirror(x0 + warp(x0, z0, 1), COVER.x0, COVER.x1),
      z = mirror(z0 + warp(x0, z0, 2), COVER.z0, COVER.z1),
      c = COVER.cells,
      fx = clamp((x - COVER.x0) / COVER.step, 0, COVER.nx - 1.001),
      fz = clamp((z - COVER.z0) / COVER.step, 0, COVER.nz - 1.001),
      ix = fx | 0,
      iz = fz | 0,
      i = iz * COVER.nx + ix,
      tx = fx - ix,
      tz = fz - iz;
    return (set[c[i]] * (1 - tx) + set[c[i + 1]] * tx) * (1 - tz) + (set[c[i + COVER.nx]] * (1 - tx) + set[c[i + COVER.nx + 1]] * tx) * tz;
  }
  const table = o => Array.from({ length: 11 }, (_, k) => o[Object.keys(KIND)[k]] || 0),
    WOODS = table({ pines: 1, cypress: 1 }),
    BUILT = table({ houses: 0.6, town: 1 }),
    WET = table({ marsh: 0.6 }),
    SWAMP = table({ marsh: 1, cypress: 1 }), // (for the chalk talk, ui/chalk-talk.js)
    // How well each kind of ground makes thermals. Water none; the swamp stays cool and wet; dry pasture, sand and roofs bake
    HEAT = table({
      pasture: 1,
      pines: 0.8,
      cypress: 0.3,
      marsh: 0.25,
      crops: 1,
      parks: 0.95,
      houses: 1.05,
      town: 1.1,
      scrub: 1,
      sand: 1.1
    });
  const woods = (x, z) => {
    const f = onField(x, z);
    return (
      (f >= 1 ? FIELD_AT.woods(x, z) : lerp(smooth(0.35, 0.65, share(WOODS, x, z)), FIELD_AT.woods(x, z), f)) * smooth(-8, -28, shore(x, z))
    );
  };
  // For the engine's sheet of treetops, which goes from nothing at 0.3 to all at 0.62
  const canopy = (x, z) => {
    const w = woods(x, z);
    return w > 0.02 ? 0.3 + 0.4 * w : 0;
  };
  // The ground's heat over some 600 m round a place: what a big thermal draws on
  const heat = (x, z) => {
    let s = 2 * HEAT[kindAt(x, z)];
    for (const [a, b] of [[280, 0], [-280, 0], [0, 280], [0, -280], [200, 200], [-200, 200], [200, -200], [-200, -200]]) s += HEAT[kindAt(x + a, z + b)]; // prettier-ignore
    return s / 10;
  };

  /* ---------- 4. Its colours ---------- */
  // By kind, 0xrrggbb: as it looks from the air on a dry spring day
  const LOOK = [0x8e9a56, 0x5f7d40, 0x57743c, 0x6d7d4c, 0x2c4a63, 0x74803f, 0x7b9650, 0x8d9478, 0xa29d92, 0x8d8a58, 0xd8ccac],
    // How much the tone of each kind wanders from place to place, and from one lot of land to the next (as shares)
    MOTTLE = [0.14, 0.16, 0.2, 0.2, 0.05, 0.12, 0.1, 0.16, 0.2, 0.18, 0.08],
    LOTS = [0.17, 0.05, 0, 0, 0, 0.26, 0.05, 0.06, 0.06, 0.12, 0],
    LOT = 402; // m: a quarter of a mile, the size the land was sold in
  const lotTone = (x, z) => {
    const v = Math.sin(Math.floor(x / LOT) * 127.1 + Math.floor(z / LOT) * 311.7) * 43758.5453;
    return 2 * (v - Math.floor(v)) - 1;
  };
  /* The picture of the map and its smaller copies: [{ n (texels a side), step (m), px (r, g, b: square roots of the linear light, 0..255) }],
     finest first. A phone starts at 80 m. */
  let copies = null;
  function paint() {
    const thin = SW.PHONE ? 2 : 1,
      n = (COVER.nx - 1) / thin,
      step = COVER.step * thin,
      px = new Uint8Array(n * n * 3),
      base = LOOK.map(hex => {
        const c = U.lin(hex);
        return [c.r, c.g, c.b];
      });
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = COVER.x0 + i * step,
          z = COVER.z0 + j * step,
          k = COVER.cells[j * thin * COVER.nx + i * thin],
          big = vnoise(x * 0.0013, z * 0.0013 + k),
          tone = 1 + MOTTLE[k] * (0.6 * big + 0.8 * vnoise(x * 0.009 + 5, z * 0.009)) + LOTS[k] * lotTone(x, z),
          dry = 1 + 0.12 * big, // (dry grass is yellower, wet grass greener)
          [r, g, b] = base[k],
          o = (j * n + i) * 3;
        px[o] = 255 * Math.sqrt(Math.min(1, r * tone * dry));
        px[o + 1] = 255 * Math.sqrt(Math.min(1, g * tone));
        px[o + 2] = 255 * Math.sqrt(Math.min(1, (b * tone) / dry));
      }
    copies = [{ n, step, px }];
    while (copies[copies.length - 1].n > 64) {
      const A = copies[copies.length - 1],
        m = A.n / 2,
        q = new Uint8Array(m * m * 3);
      for (let j = 0; j < m; j++)
        for (let i = 0; i < m; i++)
          for (let c = 0; c < 3; c++) {
            const o = (2 * j * A.n + 2 * i) * 3 + c;
            q[(j * m + i) * 3 + c] = (A.px[o] + A.px[o + 3] + A.px[o + A.n * 3] + A.px[o + A.n * 3 + 3] + 2) >> 2;
          }
      copies.push({ n: m, step: 2 * A.step, px: q });
    }
  }
  // The picture's colour at (x, z), from its copy number `at`, into out (linear light)
  function look(x, z, at, out) {
    const { n, step, px } = copies[at],
      off = (step - copies[0].step) / 2, // (a copy's texel lies in the middle of its four)
      fx = clamp((mirror(x, COVER.x0, COVER.x1) - COVER.x0 - off) / step, 0, n - 1.001),
      fz = clamp((mirror(z, COVER.z0, COVER.z1) - COVER.z0 - off) / step, 0, n - 1.001),
      ix = fx | 0,
      iz = fz | 0,
      tx = fx - ix,
      tz = fz - iz,
      o = (iz * n + ix) * 3,
      d = n * 3;
    const mix = c => {
      const v = (px[o + c] * (1 - tx) + px[o + 3 + c] * tx) * (1 - tz) + (px[o + d + c] * (1 - tx) + px[o + d + 3 + c] * tx) * tz;
      return (v * v) / 65025;
    };
    return out.setRGB(mix(0), mix(1), mix(2));
  }
  const POND = U.lin(LOOK[KIND.water]);
  let own = null; // the airfield's colour there
  // cell: how far apart the points are that ask, m (nothing: close together)
  function color(x, y, z, ny, out, cell = 0) {
    if (!copies) paint();
    const at = clamp(Math.round(Math.log2(Math.max(1, cell / copies[0].step))), 0, copies.length - 1);
    // Past the edge of the map no lake is drawn, only painted
    const past = x < BASE.x0 || x > BASE.x1 || z < BASE.z0 || z > BASE.z1 ? clamp(0.5 + shore(x, z) / clamp(cell, 20, 100), 0, 1) : 0;
    if (cell > 60) return past ? look(x, z, at, out).lerp(POND, past) : look(x, z, at, out);
    const f = onField(x, z);
    if (f < 1) look(x + warp(x, z, 1), z + warp(x, z, 2), at, out);
    if (f > 0) out.lerp(FIELD_AT.color(x, z, cell, (own = own || out.clone())), f);
    if (past) out.lerp(POND, past);
    return out.multiplyScalar(1 + 0.07 * vnoise(x * 0.09, z * 0.09));
  }
  // For Ultra and Max: [open, built, water, how much of the look is the world's own colour]
  function land(x, z, out) {
    out[0] = 1 - woods(x, z);
    out[1] = share(BUILT, x, z);
    out[2] = inPond(x, z) ? 1 : clamp(0.5 + shore(x, z) / 16, 0, 1); // (half on the shore: Max finds the line between its points)
    out[3] = 1;
    return out;
  }
  const isWater = (x, z) => inPond(x, z) || lakeAt(x, z);
  // A place to land: open, dry, not built up
  const open = (x, z) =>
    !lakeAt(x, z) && (onField(x, z) > 0.5 ? FIELD_AT.open(x, z) : woods(x, z) < 0.2 && share(WET, x, z) < 0.3 && share(BUILT, x, z) < 0.4);
  // Live oaks and palms standing by themselves in the pastures and yards, more along the edges of the woods
  function treeDensity(x, y, z) {
    if (onField(x, z) > 0.02 || isWater(x, z)) return 0; // (the field's own trees: rowTrees)
    const w = woods(x, z);
    return w > 0.7 ? 0 : 0.05 + 0.6 * smooth(0.05, 0.4, w);
  }

  /* ---------- 5. Places and tasks ---------- */
  // Named places, for tasks, sights and other code: x, z (m) and the name
  const PLACES = [
    { key: 'field', name: 'Wilotree Park', x: 0, z: 0 },
    { key: 'groveland', name: 'Groveland', x: -934, z: -2883 },
    { key: 'clermont', name: 'Clermont', x: 7812, z: -2326 },
    { key: 'mascotte', name: 'Mascotte', x: -3937, z: -4891 },
    { key: 'gliderport', name: 'Seminole-Lake Gliderport', x: 885, z: 14195 },
    { key: 'eva', name: 'Eva', x: 1293, z: 23030 },
    { key: 'deanStill', name: 'Dean Still Road', x: 2404, z: 31431 },
    { key: 'polkCity', name: 'Polk City', x: 2220, z: 38976 },
    { key: 'fourCorners', name: 'Four Corners', x: 16628, z: 19855 },
    { key: 'wallaby', name: 'Wallaby Ranch', x: 15754, z: 31095 },
    { key: 'howey', name: 'Howey-in-the-Hills', x: 7179, z: -20248 },
    { key: 'leesburg', name: 'Leesburg', x: -3070, z: -30654 },
    { key: 'mountDora', name: 'Mount Dora', x: 19820, z: -29734 },
    { key: 'centerHill', name: 'Center Hill', x: -14318, z: -12800 },
    { key: 'bushnell', name: 'Bushnell', x: -26116, z: -14496 },
    { key: 'inverness', name: 'Inverness', x: -47447, z: -33425 },
    { key: 'dadeCity', name: 'Dade City', x: -34258, z: 18782 },
    { key: 'lacoochee', name: 'Lacoochee', x: -31846, z: 7588 },
    { key: 'tarrytown', name: 'Tarrytown', x: -20409, z: -2326 },
    { key: 'swamp', name: 'The Green Swamp', x: -14000, z: 15000 }
  ];
  /* Where the tasks turn: x, z, radius (m), the name on the cylinder, and the name in the menu's line. They are road crossings and towns that
     show from cloud base, as the real competitions here use them. */
  const TURNS = {
    gliderport: [885, 14195, 1000, 'SEMINOLE-LAKE', 'Seminole-Lake Gliderport'],
    clermont: [7812, -2326, 1000, 'CLERMONT', 'Clermont'],
    r474: [2289, 17507, 1200, 'HWY 33 AND 474', 'Highways 33 and 474'],
    eva: [1293, 23030, 1200, 'EVA', 'Eva'],
    deanStill: [2404, 31431, 1500, 'DEAN STILL', 'Dean Still Road'],
    r98: [-20492, 31722, 1500, 'HWY 98 AND 471', 'Highways 98 and 471'],
    lacoochee: [-31846, 7588, 1500, 'LACOOCHEE', 'Lacoochee'],
    tarrytown: [-20409, -2326, 1500, 'TARRYTOWN', 'Tarrytown'],
    polkCity: [2220, 38976, 1500, 'POLK CITY', 'Polk City'],
    i4: [18429, 31050, 1500, 'HWY 27 AND DEAN STILL', 'Highway 27'],
    /* The turnpoints of the Paradise Airsports Nationals, April 2022, with their own places and sizes (project files: paradise/waypoints-2022.json,
       tasks-2022-nationals.json). A cylinder of 5 to 12 km, which pilots only touch, is one of 1.5 km at the place on its edge where the
       shortest way goes, so that the way is as long as theirs was. */
    liveOak: [7584, 12206, 1000, 'LIVE OAK', 'Live Oak'],
    n474: [2279, 17449, 1000, 'HWY 33 AND 474', 'Highways 33 and 474'],
    fantasy: [6104, 36074, 1500, 'FANTASY OF FLIGHT', 'Fantasy of Flight'],
    fantasyWest: [895, 36484, 1500, 'FANTASY OF FLIGHT', 'Fantasy of Flight'],
    wallaby: [15754, 31095, 400, 'WALLABY RANCH', 'Wallaby Ranch'],
    centerHill: [-14906, -13068, 2000, 'CENTER HILL', 'Center Hill'],
    cheryl: [-23529, -15174, 1000, 'CHERYL', 'Cheryl'],
    panasoffkee: [-28016, -26387, 3000, 'PANASOFFKEE', 'Lake Panasoffkee'],
    panGoal: [-28016, -26387, 400, 'PANASOFFKEE', 'Lake Panasoffkee'],
    kokee: [-29652, -6723, 1000, 'KOKEE', 'Kokee'],
    kokeeOpen: [-29652, -6723, 2000, 'KOKEE', 'Kokee'],
    gross: [-36418, -12312, 1000, 'GROSS', 'Gross'],
    chinsegut: [-50979, -8566, 2000, 'CHINSEGUT', 'Chinsegut'],
    chinEast: [-45986, -13472, 1500, 'CHINSEGUT', 'Chinsegut'],
    r75: [-30240, 232, 1500, 'I-75 AND HWY 98', 'Interstate 75'],
    n98: [-20512, 31646, 3000, 'HWY 98 AND 471', 'Highways 98 and 471'],
    turn33: [-4900, -20012, 1000, 'TURNPIKE AND 33', 'the Turnpike at 33'],
    baron: [-8717, -29547, 3000, 'BARON', 'Baron'],
    coleman: [-17973, -18532, 1500, 'COLEMAN', 'Coleman'],
    r471: [-20336, -2317, 1000, 'HWY 50 AND 471', 'Highways 50 and 471'],
    inverness: [-46084, -25251, 1500, 'INVERNESS', 'Inverness']
  };
  // By mode key: the task's name, a good time (s, for the speed points: sim/free-score.js) and its turnpoints in order. The goal is the field,
  // or the last turnpoint of a task in ENDS_AWAY.
  const TASKS = {
    xc: ['Down 33 and back', 3000, 'gliderport'],
    xs2: ['Clermont and 474', 4500, 'clermont', 'r474'],
    xs3: ['Clermont and Seminole', 4200, 'clermont', 'gliderport'],
    xs4: ['Tarrytown and back', 4300, 'tarrytown'],
    xs5: ['Eva and back', 4800, 'eva'],
    xco: ['Round the Green Swamp', 9000, 'r474', 'deanStill', 'r98', 'lacoochee', 'tarrytown'],
    xcp: ['The east side', 7500, 'i4', 'polkCity'],
    xcs: ['Across the swamp', 7200, 'tarrytown', 'r98'],
    xcr: ['Polk City and back', 6300, 'polkCity'],
    xct: ['Lakes and swamp', 8200, 'clermont', 'deanStill', 'tarrytown'],
    // As flown at the Nationals of 2022, without the two longest: 185 km (off the map) and the sport class's 101 km, which nobody finished
    xs6: ['To Wallaby Ranch', 5300, 'liveOak', 'n474', 'fantasy', 'wallaby'],
    xs7: ['To Lake Panasoffkee', 4200, 'centerHill', 'cheryl', 'panGoal'],
    xs8: ['West to Chinsegut', 6000, 'cheryl', 'kokee', 'gross', 'chinsegut'],
    xcn: ['Cheryl and the Turnpike', 5200, 'cheryl', 'turn33'],
    xc7: ['Kokee and Baron', 6700, 'kokeeOpen', 'baron'],
    xc8: ['Northwest to Inverness', 7800, 'coleman', 'r471', 'panasoffkee', 'gross', 'chinEast', 'inverness'],
    xc9: ['The big one', 11800, 'panasoffkee', 'r75', 'n98', 'fantasyWest']
  };
  const ENDS_AWAY = ['xs6', 'xs7', 'xs8', 'xc8'],
    NATIONALS = ['xs6', 'xs7', 'xs8', 'xcn', 'xc7', 'xc8', 'xc9'];
  function tasks() {
    const out = {},
      home = { x: 60, z: -20, r: 400, name: 'LZ GOAL' }; // (by the clubhouse, over both targets)
    for (const [mode, [title, ref, ...turns]] of Object.entries(TASKS)) {
      const tps = turns.map(k => ({ x: TURNS[k][0], z: TURNS[k][1], r: TURNS[k][2], name: TURNS[k][3] })),
        goal = ENDS_AWAY.includes(mode) ? { ...tps.pop(), name: `${TURNS[turns[turns.length - 1]][3]} GOAL` } : home;
      let km = 0,
        prev = START;
      for (const p of [...tps, goal]) {
        km += Math.hypot(p.x - prev.x, p.z - prev.z) / 1000;
        prev = p;
      }
      out[mode] = {
        name: `Florida: ${title}`,
        short: title,
        sub: `${turns.map(k => TURNS[k][4]).join(', ')}, ${Math.round(km)} km${NATIONALS.includes(mode) ? ' · 2022 Nationals' : ''}`,
        solo: true, // (the other pilots of modes/rivals.js launch off a ramp)
        ref,
        tps,
        goal
      };
    }
    return out;
  }

  /* ---------- 6. What is built ---------- */
  const BASE_FT = 7500,
    CLOUD_BASE = BASE_FT * FT, // m above the sea
    MICKEY = { x: -1270, z: -1240 }, // Big Bear Lake, which pilots call Mickey Mouse lake after its two ears
    HOUSE = [{ ...MICKEY, S: 5 }]; // the owner: "there is a house thermal over mickey mouse lake". 1.8 km north-west of the field
  // Highways: ribbons a little wider than they are, so that they show from cloud base. By the kind in the data: width, m, and tone
  const ROADS = [
    { w: 9, hex: 0x464541 },
    { w: 11, hex: 0x43423f },
    { w: 14, hex: 0x484743 },
    { w: 17, hex: 0x4e4c49 }
  ];
  const NEAR_ROADS = 5000; // m
  function highways(api) {
    const { THREE } = api;
    ROADS.forEach(({ w, hex }, kind) => {
      const P = [],
        starts = [], // where each road begins in P
        sides = { far: [], near: [] }; // (the corners of the pieces; near: NEAR_ROADS m round the airfield)
      for (const [k, x0, z0, ...d] of SW.floridaRoads) {
        if (k !== kind || (SW.PHONE && k === 0)) continue;
        const line = [[x0, z0]];
        for (let i = 0; i < d.length; i += 2) {
          const [x, z] = line[line.length - 1],
            n = Math.ceil(Math.hypot(d[i], d[i + 1]) / 160); // (no piece longer than the ground's own cells, to follow it)
          for (let s = 1; s <= n; s++) line.push([x + (d[i] * s) / n, z + (d[i + 1] * s) / n]);
        }
        starts.push(P.length);
        line.forEach(([x, z], i) => {
          const a = line[Math.max(0, i - 1)],
            b = line[Math.min(line.length - 1, i + 1)],
            L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
            nx = (-(b[1] - a[1]) / L) * (w / 2),
            nz = ((b[0] - a[0]) / L) * (w / 2),
            y = (lakeAt(x, z) ? LAKES.level(x, z) + 1 : height(x, z)) + 0.15, // (over water: on a bridge)
            o = P.length / 3;
          P.push(x - nx, y, z - nz, x + nx, y, z + nz);
          if (i) sides[Math.hypot(x, z) < NEAR_ROADS ? 'near' : 'far'].push(o - 2, o - 1, o, o - 1, o + 1, o); // (seen from above, or its light side is the one below)
        });
      }
      if (!P.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(
          P.map((_, i) => (i % 3 === 1 ? 1 : 0)),
          3
        )
      ); // (flat land: up)
      for (const [part, index] of Object.entries(sides)) {
        // Max notes every square metre under a two-sided sheet, to keep its grass off it (render/ultra/max-grass.js): far too many for the whole map
        const m = new THREE.MeshLambertMaterial({ color: U.lin(hex), side: part === 'near' ? THREE.DoubleSide : THREE.FrontSide });
        // Drawn nearer than it is, the more the further away, along the line of sight, so it stays in its place beside the lakes: the ground there is
        // drawn from fewer points and can lie metres higher than the road
        m.onBeforeCompile = sh => {
          sh.vertexShader = sh.vertexShader.replace(
            '#include <project_vertex>',
            '#include <project_vertex>\n mvPosition.xyz *= 1.0 - 0.01 * smoothstep(60.0, 900.0, -mvPosition.z); gl_Position = projectionMatrix * mvPosition;'
          );
        };
        m.customProgramCacheKey = () => 'florida-road';
        const own = g.clone().setIndex(index),
          mesh = new THREE.Mesh(own, m);
        mesh.frustumCulled = false;
        api.add(mesh);
      }
      // For Max's picture of the country from the air (render/ultra/country.js), which takes all points of a mesh for one road: a mesh for each, never drawn
      const plain = new THREE.MeshLambertMaterial({ color: U.lin(hex) });
      starts.forEach((from, i) => {
        const line = new THREE.BufferGeometry();
        line.setAttribute('position', new THREE.Float32BufferAttribute(P.slice(from, starts[i + 1]), 3));
        const mesh = new THREE.Mesh(line, plain);
        mesh.userData.road = w;
        mesh.visible = false;
        api.add(mesh);
      });
    });
  }
  const OVER = 40960; // (as far as the camera sees)

  let air = null; // this build's air (florida-air.js)
  const W = {
    key: 'paradise',
    name: 'Paradise Airsports',
    sub: 'Florida · aerotow · 7,500 ft cloudbase',
    tag: 'WILOTREE PARK · GROVELAND, FLORIDA',
    blurb:
      'Flat land and big air. The Dragonfly tows you off the grass at Wilotree Park near Clermont, and from there it is all thermals: strong ones, many of them, under cumulus at 7,500 ft that line up in streets with the wind. South of the field lies the Green Swamp, 50 km of cypress where the lift is weak and there is nowhere to land. Stay high, run under the clouds, and fly around it.',
    only: ['free', ...Object.keys(TASKS)],
    feature: 'florida', // the switch it is behind (SW.FEAT, docs/DEV-ONLY.md)
    xcTasks: tasks(),
    cloudBase: CLOUD_BASE,
    /* No launch on foot: every flight starts on the cart behind the tug (sim/aerotow.js). ways: each from where the tug starts to the runway's
       other end; it takes the one that points best into the wind. */
    towOnly: true,
    // For the other pilots (modes/rivals.js): from this high up they see the next climb further off, and with no ridge to run to they look for it earlier
    seeFar: 3,
    lookEarly: 2.2,
    towField: { ways: Object.values(TOWS).map(({ from, to }) => [from, to]) },
    bearing: 0, // the compass bearing of -z: the map lies north up
    seed: 28,
    near: FIELD_AT.NEAR, // 2.5 m
    far: { x0: BASE.x0, x1: BASE.x1, z0: BASE.z0, z1: BASE.z1, gx: 256, gz: 256 },
    // The ground that is drawn: the map and OVER m past each of its edges, where height and color give its mirror image
    tiles: {
      x0: BASE.x0 - OVER,
      z0: BASE.z0 - OVER,
      roots: [2, 2],
      levels: 8,
      cell: 20,
      ...(SW.PHONE ? { base: 1, k: 1.6 } : { k: 4.4, cache: 1100 })
    },
    maxH: 95, // m: nothing here is higher
    sun: [-0.36, 0.86, 0.36], // early afternoon in spring: from the south-west, 60 degrees up
    sunColor: 0xfff4e2,
    sunInt: 3.0,
    hemi: [0xcfe2f8, 0x74745c, 1.05],
    skyGrad: { top: 0x2f6cc0, mid: 0x6ba0da, hor: 0xc3d6e6 },
    haze: 0xc8d2d6,
    fog: 0.000028, // m^-1: on a clear spring day you see some 40 km from cloud base
    exposure: 0.6,
    sky: { turbidity: 5, rayleigh: 1.2, mie: 0.005, g: 0.82 },
    shadowTint: [0.6, 0.65, 0.78],
    snowyTrees: false,
    treeCount: 0, // (the engine's scatter: here every tree round the field is a real one)
    rowTrees: FIELD_AT.trees,
    broadleaf: true,
    farTrees: 0,
    treeScale: 0.7,
    canopyFarK: 1, // (the woods' own colour is as dark as it should be from afar)
    // The day's tow: its cart, looking into the wind
    get start() {
      const { x, z, dx, dz } = TOWS[day];
      return { x, z, dx, dz, runLen: 12 };
    },
    taskStart: START, // (a task is as long on every day)
    rollDay,
    timeBase: 60,
    wind: {
      alt0: 30,
      alt1: CLOUD_BASE,
      mph0: 6,
      mph1: 9,
      from0: 0,
      get from1() {
        return day === 'south' ? 0 : 12;
      },
      get compass() {
        return TOWS[day].compass;
      }
    },
    lz: { ...LZ, out: 100, hgt: 15 }, // (no line of its own: the final is flown into the wind)
    lzBest: CLUB, // where the best of the other pilots land (modes/rivals.js)
    lzAt: FIELD_AT.lzAt,
    gates: () => [],
    noGrass: (x, z) => isWater(x, z) || share(BUILT, x, z) > 0.6 || FIELD_AT.mown(x, z) || FIELD_AT.camp(x, z),
    landable: open,
    openField: open,
    swampy: (x, z) => share(SWAMP, x, z) > 0.45 || lakeAt(x, z), // swamp and marsh, for the chalk talk (ui/chalk-talk.js)
    height,
    color,
    land,
    treeDensity,
    canopy,
    canopyH: 14,
    canopyHAt: FIELD_AT.treetops,
    build(api) {
      air = SW.floridaAir.make(api, { base: CLOUD_BASE, height, heat, house: HOUSE });
      api.setLift(P => air.lift(P));
      W.rivalThermals = air.strongOnes; // (the birds circle in them, and the glide help finds them)
      W.newFlight = air.newFlight; // (made anew at every build, because world/cloud-detail.js wraps it)
      LAKES.build(api, [W.skyGrad.hor, W.skyGrad.top]);
      highways(api);
      FIELD_AT.furnish(api);
    }
  };
  SW.worlds.paradise = W;
  SW.florida = {
    PLACES,
    TURNS,
    TASKS,
    KIND,
    RUNWAYS: FIELD_AT.RUNWAYS,
    TOWS,
    LZ,
    CLUB,
    MICKEY,
    setDay: way => (asked = way),
    day: () => day,
    height,
    heat,
    kindAt,
    woods,
    isWater,
    lakeAt,
    shore,
    open,
    air: () => air
  };
})();
