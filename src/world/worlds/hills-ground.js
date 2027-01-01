/* The ground of the training hills (docs/TRAINING-HILLS.md): heights, woods, roads and the two launches of the real hills of Lookout Mountain
   Flight Park. It knows nothing of the map around it, so that the same hills can stand alone (hills.js) and later inside the Lookout map.

   The frame: metres, x to the east, z to the south (-z is true north), 0,0 in the middle of the big field.
   Heights are metres above the sea; the field lies at about 219.5 m (720 ft).

   Where things come from: the ground and the tree heights are lidar (open-data/hills-detail.js, tools/make-hills-data.mjs). The outlines below are
   traced from a satellite photo and lined up with the lidar by the creek; the lidar's tree heights agree with them on 96% of the area.
   To change it: move points of the outlines (a clockwise or anticlockwise ring); LAUNCHES says where each run starts and which way it goes.
   Uses: util/util.js, world/worlds/site-parts.js, world/worlds/open-data/hills-detail.js, THREE (three.js r128, loaded from index.html).
   Used by: world/worlds/hills.js.
*/
(function () {
  'use strict';
  const U = SW.util,
    { smooth, lerp, clamp, vnoise } = U,
    PARTS = SW.siteParts,
    { points, bilinear } = PARTS,
    { near: NEAR, wide: WIDE, trees: TREES, cover: COVER } = SW.hillsDetail,
    COVER_GRID = { ...COVER, B: COVER.cells };

  /* ---- Outlines (m) ---- */
  // A line of points about every 3 m along a smooth curve through P. The road is drawn along them, and grass is kept off the same line.
  function bends(P) {
    const curve = new THREE.CatmullRomCurve3(
      P.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      false,
      'centripetal'
    );
    return curve.getSpacedPoints(Math.ceil(curve.getLength() / 3)).map(p => [p.x, p.z]);
  }
  const FIELD = points(`
      -240,-165 -237,-206 -222,-272 -173,-321 -132,-339 -42,-341 -41,-292 15,-255 72,-210 96,-169 96,-141 153,-100 186,-59 239,-53 235,-18
      211,22 186,43 184,108 158,161 145,202 121,251 96,288 64,284 47,247 11,202 -18,220 -59,259 -83,304 -96,360 -140,360 -145,292 -181,255
      -206,210 -222,145 -216,31 -214,-59 -198,-92 -202,-149`),
    KNOLL = points('-161,117 -100,96 -51,121 -30,157 -67,210 -104,263 -141,227 -167,170'), // the wooded knoll in the field
    CLEARING = points('184,112 207,118 214,141 203,162 182,162 176,141'), // the set-up area in the woods, with the two small buildings
    /* The dirt road: from the set-up area across the field, behind the place of the barrels, round the small hill's landing area (as on the
       older air photo) and up the small hill. Its branch climbs the big hill. */
    ROAD = bends(
      points(`194,132 172,115 145,102 86,64 27,24 -10,9 -63,16 -115,28 -157,22 -184,-8 -193,-48 -188,-84 -179,-110 -171,-124 -181,-133
      -202,-165 -206,-194`)
    ),
    BIG_ROAD = bends(points('145,102 151,128 147,170 133,210 96,251')),
    // Kept short: the set-up area, and round the big hill's launch, its slope and where you land in front of the barrels. The rest is tall grass.
    SETUP = points('152,96 180,84 207,112 215,141 204,164 176,163 160,150 155,125'),
    BIG_MOWN = points('62,290 100,290 126,250 150,205 168,150 158,116 120,84 60,70 4,92 -30,150 -44,188 -40,203 11,206 47,247');
  // The two buildings: x, z, width, depth, height, turn (rad) (Overture Maps, see LICENSE-DATA.md: long, narrow and low)
  const BUILDINGS = [
    [194.5, 153.7, 11.9, 2.8, 3.2, 1.13],
    [181.9, 144.3, 11.9, 2.8, 3, 1.05]
  ];

  /* The launches. x, z: where the run starts, a little above the place where the hilltop begins to slope more. compass: the way it goes, degrees.
     run: m from the start to where the feet leave the ground in calm air (60% and 30% longer than on the Lookout ramp, 5.2 m).
     field: m from the start to the middle of the landing area. */
  const launch = (x, z, compass, run, field) => {
    const a = (compass * Math.PI) / 180;
    return { x, z, compass, run, field, dx: Math.sin(a), dz: -Math.cos(a) };
  };
  const LAUNCHES = { small: launch(-150.3, -117, 146, 8.4, 85), big: launch(94, 242.5, 345, 6.8, 125) };

  /* The five barrels off the big hill, for turns (docs/TRAINING-HILLS.md). They are aimed at from the turn point over the foot of the hill, TURN m
     from the start of the run. A key is the angle to turn, degrees, minus to the left; the value how far the barrel stands from the turn point, m.
     Each stands 3 m (10 ft) past the longest possible glide in calm air, so there is one set for each glider. When a glider flies farther or
     less far than before, tests/barrels.cjs fails and says by how much to move them. */
  const TURN = 79.2,
    BARRELS = {
      alpha: { '-90': 86.1, '-45': 58.7, 0: 46.4, 45: 50.3, 90: 68.5 },
      falcon: { '-90': 105, '-45': 63.4, 0: 52.6, 45: 56.6, 90: 91.7 }
    };
  // Where glider `key` has its barrels: [{ angle, x, z }]
  function barrels(key) {
    const L = LAUNCHES.big,
      far = BARRELS[key] || BARRELS.falcon;
    return [-90, -45, 0, 45, 90].map(angle => {
      const a = ((L.compass + angle) * Math.PI) / 180;
      return { angle, x: L.x + L.dx * TURN + Math.sin(a) * far[angle], z: L.z + L.dz * TURN - Math.cos(a) * far[angle] };
    });
  }
  // The windsock, behind the middle barrel of either glider: m from the start of the run
  const SOCK = 147,
    windsock = { x: LAUNCHES.big.x + LAUNCHES.big.dx * SOCK, z: LAUNCHES.big.z + LAUNCHES.big.dz * SOCK };

  /* ---- Heights ---- */
  // Grid G's height at (x, z); the caller keeps it inside.
  const read = (G, x, z) => 150 + bilinear(G.cells, G.nx, (x - G.x0) / G.step, (z - G.z0) / G.step) / G.k;
  const far = G => [G.x0 + (G.nx - 1) * G.step - 0.01, G.z0 + (G.nz - 1) * G.step - 0.01];
  const [WX1, WZ1] = far(WIDE),
    [NX1, NZ1] = far(NEAR),
    JOIN = 24; // m: over this width the fine ground runs into the coarse one, outside the area that matters
  // 0 outside the fine ground's box .. 1 more than JOIN inside it
  const inNear = (x, z) => smooth(0, JOIN, Math.min(x - NEAR.x0, NX1 - x, z - NEAR.z0, NZ1 - z));
  function height(x, z) {
    const k = inNear(x, z),
      coarse = k < 1 ? read(WIDE, clamp(x, WIDE.x0, WX1), clamp(z, WIDE.z0, WZ1)) : 0;
    return k > 0 ? lerp(coarse, read(NEAR, x, z), k) : coarse;
  }

  /* ---- Woods ---- */
  // How far (x, z) is from the edge of ring P, m: more than 0 inside, less outside.
  function inside(P, x, z) {
    let near2 = 1e12,
      within = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [ax, az] = P[j],
        [bx, bz] = P[i],
        ex = bx - ax,
        ez = bz - az,
        t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1),
        d2 = (x - ax - t * ex) ** 2 + (z - az - t * ez) ** 2;
      if (d2 < near2) near2 = d2;
      if (az > z !== bz > z && x < ax + (ex * (z - az)) / ez) within = !within;
    }
    return (within ? 1 : -1) * Math.sqrt(near2);
  }
  // m to the nearest woods edge as traced: more than 0 on open ground. Kept in a grid, because it is asked for all the time.
  const OPEN = { x0: -340, z0: -350, step: 4, nx: 186, nz: 176 };
  OPEN.cells = Float32Array.from({ length: OPEN.nx * OPEN.nz }, (_, i) => {
    const x = OPEN.x0 + (i % OPEN.nx) * OPEN.step,
      z = OPEN.z0 + Math.floor(i / OPEN.nx) * OPEN.step;
    return Math.max(Math.min(inside(FIELD, x, z), -inside(KNOLL, x, z)), inside(CLEARING, x, z));
  });
  const sample = (G, x, z) =>
    bilinear(G.cells, G.nx, clamp((x - G.x0) / G.step, 0, G.nx - 1.001), clamp((z - G.z0) / G.step, 0, G.nz - 1.001));
  const open = (x, z) => sample(OPEN, x, z);
  /* How tall the trees are, m, from lidar. The tree data has a hole in the north-west, along the creek, where the photo shows woods: there, and
     wherever else the traced woods have none, trees are 14 m. East of LOGGED the woods have been cut in places, and the lidar decides what stands. */
  const LOGGED = 190,
    lidarTrees = (x, z) => 0.2 * sample(TREES, x, z),
    treeHeight = (x, z) => lerp(14, lidarTrees(x, z), smooth(3, 7, lidarTrees(x, z))),
    standing = (x, z) => Math.max(smooth(LOGGED + 20, LOGGED, x), smooth(2, 5, lidarTrees(x, z)));

  /* How short the grass is kept, 0..1. The small hill: its top, the slope you launch over and a landing area straight ahead, wider farther out. */
  const SMALL_LANE = { from: -24, to: 130, wide: [30, 42] }; // m along the flight from the start of the run, and to each side
  function mownAt(x, z) {
    if (open(x, z) <= 0) return 0;
    const L = LAUNCHES.small,
      ahead = (x - L.x) * L.dx + (z - L.z) * L.dz,
      aside = Math.abs((z - L.z) * L.dx - (x - L.x) * L.dz),
      half = lerp(...SMALL_LANE.wide, clamp(ahead / SMALL_LANE.to, 0, 1)),
      lane = Math.min(ahead - SMALL_LANE.from, SMALL_LANE.to - ahead, half - aside),
      top = 34 - Math.hypot(x + 157, z + 126); // (all round the hilltop)
    return smooth(-1.5, 1.5, Math.max(lane, top, inside(SETUP, x, z), inside(BIG_MOWN, x, z))) * smooth(0, 3, open(x, z));
  }
  // Kept in a grid, as the woods are
  const fine = f => ({
    ...NEAR,
    cells: Float32Array.from({ length: NEAR.nx * NEAR.nz }, (_, i) =>
      f(NEAR.x0 + (i % NEAR.nx) * NEAR.step, NEAR.z0 + Math.floor(i / NEAR.nx) * NEAR.step)
    )
  });
  // m to the middle of the nearest of these lines, `most` at most: each piece of a line goes into the cells near it
  function roadGrid(lines, most) {
    const { x0, z0, step, nx, nz } = NEAR,
      near2 = new Float64Array(nx * nz).fill(most * most);
    for (const P of lines)
      for (let p = 1; p < P.length; p++) {
        const [ax, az] = P[p - 1],
          [bx, bz] = P[p],
          ex = bx - ax,
          ez = bz - az,
          i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + most - x0) / step)),
          j1 = Math.min(nz - 1, Math.ceil((Math.max(az, bz) + most - z0) / step));
        for (let j = Math.max(0, Math.floor((Math.min(az, bz) - most - z0) / step)); j <= j1; j++)
          for (let i = Math.max(0, Math.floor((Math.min(ax, bx) - most - x0) / step)); i <= i1; i++) {
            const x = x0 + i * step,
              z = z0 + j * step,
              t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1),
              d2 = (x - ax - t * ex) ** 2 + (z - az - t * ez) ** 2;
            if (d2 < near2[j * nx + i]) near2[j * nx + i] = d2;
          }
      }
    return { ...NEAR, cells: Float32Array.from(near2, Math.sqrt) };
  }
  const MOWN = fine(mownAt),
    ROADS = roadGrid([ROAD, BIG_ROAD], 20);
  const mown = (x, z) => sample(MOWN, x, z) * inNear(x, z),
    toRoad = (x, z) => sample(ROADS, x, z), // (20 at most)
    // Tall grass, 0..1: every open place of the field that nobody mows or drives on
    tall = (x, z) => (1 - mown(x, z)) * smooth(-1, 3, open(x, z)) * smooth(1.5, 3, toRoad(x, z)) * inNear(x, z);

  /* The creek: the lowest ground round the field. Its water stands at about 216.2 m, a little higher in the south-west, where it comes in. */
  const waterLevel = (x, z) => 216.2 + 0.9 * smooth(60, 160, z) * smooth(-80, -120, x);
  const creek = (x, z, y) => smooth(0.15, -0.35, y - waterLevel(x, z)) * inNear(x, z) * smooth(6, -2, open(x, z));

  const kinds = [0, 0, 0, 0];
  /* What the ground is at (x, z), into out: [woods, open, built, water], together 1. y: its height there. */
  function cover(x, z, y, out) {
    PARTS.blendCover(COVER_GRID, (x - COVER.x0) / COVER.step, (z - COVER.z0) / COVER.step, out);
    const k = inNear(x, z);
    if (k <= 0) return out;
    const water = creek(x, z, y),
      edge = open(x, z) + 2.5 * vnoise(x * 0.09, z * 0.09), // (a ragged edge)
      woods = smooth(3, -5, edge) * standing(x, z) * (1 - water);
    kinds[0] = woods;
    kinds[1] = 1 - woods - water;
    kinds[2] = 0;
    kinds[3] = water;
    for (let i = 0; i < 4; i++) out[i] = lerp(out[i], kinds[i], k);
    return out;
  }

  SW.hillsGround = {
    BOX: { x0: NEAR.x0, x1: NX1, z0: NEAR.z0, z1: NZ1 }, // the fine ground
    LAUNCHES,
    barrels,
    windsock,
    ROAD,
    BIG_ROAD,
    CLEARING,
    BUILDINGS,
    height,
    open,
    inside,
    treeHeight,
    mown,
    tall,
    toRoad,
    cover
  };
})();
