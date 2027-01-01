/* The landing field of the Florida map: Paradise Airsports at Wilotree Park, Groveland (docs/FLORIDA.md, "The field"). Everything stands where the
   aerial photo of May 2025 and the laser survey of 2018 have it: the two crossing runways, the road through the north-south one, clubhouse, hangars,
   trailers, campers, the two ponds, the woods, and the slot, the gap in the trees that the east-west runway runs through.

   The frame is the map's own: metres, x east, z south, 0,0 in the middle of the field. This file has the ground inside the square HALF, and gives it
   over to the map over the last FADE m.
     onField(x, z)      1 where this file has the ground .. 0 where the map has it
     inPond(x, z)       on the water of one of the field's two ponds
     color(x, z, cell, out)   the ground's colour (linear); cell: how far apart the points are that ask, m
     woods(x, z)        0..1, under trees; treetops(x, z, usual): how high they are, m, `usual` where this file has no wood
     trees(rand)        the single trees and the edges of the woods, for world.rowTrees
     mown(x, z)         on the mown grass; camp(x, z): among the buildings; open(x, z): a place to land
     furnish(api)       builds what stands on it
     NEAR               the near ground, 2.5 m apart: the same points as the photo's (`light` in the data)
     RUNWAYS            each from one end to the other. TOWS: the three ways the tug goes, by where the wind comes from, and where the glider's cart stands
     LZ, CLUB           the two targets: where the runways cross, and by the clubhouse; lzAt(x, z): the nearer one. START: where the tasks are measured from
   To move or add a thing: the tables in "What stands on it". Places can be read off the photo: project files, paradise/field-plan.jpg.
   Uses: util/util.js, world/worlds/florida-field-data.js; in furnish(): site-parts.js, rio-props.js, THREE. Used by: world/worlds/florida.js. */
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth, vnoise } = U,
    DATA = SW.floridaFieldData,
    { light: LIGHT, tint: TINT, wide: WIDE, woods: WOODS } = DATA,
    HALF = 750,
    FADE = 50, // m
    TURN = Math.PI / 180;

  /* ---------- 1. Where things are ---------- */
  const NEAR = { x0: LIGHT.x0, x1: LIGHT.x0 + 376 * 2.5, z0: LIGHT.z0, z1: LIGHT.z0 + 432 * 2.5, gx: 376, gz: 432 },
    RUNWAYS = [
      [{ x: -40, z: -222 }, { x: -4, z: 382 }], // prettier-ignore
      [{ x: -217, z: 122 }, { x: 300, z: 142 }] // prettier-ignore
    ],
    /* The owner: "tug and carts can take off to the north south or east. West is tricky so they dont do it." from, to: the runway from the end where
       the tug starts, the cart 30 m in from it. South: at the road. North: at the south end, by the hangar. East: in the slot, where the trees clear out.
       x, z, dx, dz: the cart's place and the way it looks; compass: the same in degrees. */
    TOWS = {
      south: { from: RUNWAYS[0][0], to: RUNWAYS[0][1], x: -38, z: -192, dx: 0, dz: 1, compass: 180 },
      north: { from: RUNWAYS[0][1], to: RUNWAYS[0][0], x: -6, z: 352, dx: 0, dz: -1, compass: 0 },
      east: { from: RUNWAYS[1][0], to: RUNWAYS[1][1], x: -187, z: 123, dx: 1, dz: 0, compass: 90 }
    },
    START = { x: TOWS.south.x, z: TOWS.south.z },
    /* The owner: "standard downwind base finals into any of the main runways work. Advanced pilots try to land near the clubhouse". So the big target lies
       where the runways cross, with an open final from every side, and the small one where the landings of real competitions end, on the grass south of
       the tie-downs. */
    LZ = { x: -19, z: 129, name: 'RUNWAYS' },
    CLUB = { x: 62, z: 8, name: 'CLUBHOUSE' },
    lzAt = (x, z) => (Math.hypot(x - CLUB.x, z - CLUB.z) < Math.hypot(x - LZ.x, z - LZ.z) ? CLUB : LZ),
    SOCK = { x: 50, z: 55 },
    // Mown grass: x0, z0, x1, z1. The first three are the runways
    MOWN = [
      [-86, -222, 8, 385], // north-south runway
      [-70, -558, 42, -230], // its end north of the road
      [-322, 92, 305, 182], // east-west runway; its west part is the slot
      [8, -70, 200, 385], // the grass between them
      [200, 40, 300, 360],
      [8, -218, 52, -70], // in front of the clubhouse: where gliders are broken down
      [-455, -218, -86, -190] // along the road
    ],
    CAMP = [45, -222, 300, -72];
  const inside = ([x0, z0, x1, z1], x, z) => x > x0 && x < x1 && z > z0 && z < z1,
    mown = (x, z) => MOWN.some(r => inside(r, x, z)),
    RUNS = MOWN.slice(0, 3),
    within = ([x0, z0, x1, z1], x, z) => smooth(0, 8, Math.min(x - x0, x1 - x, z - z0, z1 - z)), // 0 at its edge, 1 from 8 m in
    camp = (x, z) => inside(CAMP, x, z);
  const onField = (x, z) => {
    const d = HALF - Math.max(Math.abs(x), Math.abs(z));
    return d <= 0 ? 0 : smooth(0, FADE, d);
  };

  // The ponds' shore lines, each with the box it lies in
  const PONDS = DATA.ponds.map(line => {
    const p = [];
    for (let i = 0; i < line.length; i += 2) p.push([line[i], line[i + 1]]);
    const xs = p.map(q => q[0]),
      zs = p.map(q => q[1]);
    return { p, box: [Math.min(...xs) - 4, Math.min(...zs) - 4, Math.max(...xs) + 4, Math.max(...zs) + 4] };
  });
  // m from (x, z) to the nearest shore, over 0 on the water; -9 farther than 4 m from a pond
  function shore(x, z) {
    for (const { p, box } of PONDS) {
      if (!inside(box, x, z)) continue;
      let wet = false,
        best = 1e9;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [ax, az] = p[i],
          [bx, bz] = p[j],
          dx = bx - ax,
          dz = bz - az,
          t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
        if (az > z !== bz > z && x < ax + (dx * (z - az)) / dz) wet = !wet;
        best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
      }
      return wet ? best : -best;
    }
    return -9;
  }
  const inPond = (x, z) => shore(x, z) > 0;

  /* ---------- 2. Its ground ---------- */
  // Grid G's `cells` at (x, z), between the four points around
  function read(G, cells, x, z) {
    const fx = clamp((x - G.x0) / G.step, 0, G.nx - 1.001),
      fz = clamp((z - G.z0) / G.step, 0, G.nz - 1.001),
      ix = fx | 0,
      iz = fz | 0,
      tx = fx - ix,
      tz = fz - iz,
      i = iz * G.nx + ix;
    return (cells[i] * (1 - tx) + cells[i + 1] * tx) * (1 - tz) + (cells[i + G.nx] * (1 - tx) + cells[i + G.nx + 1] * tx) * tz;
  }
  // m: how high the treetops stand; 0 where there is no wood
  const tops = (x, z) => 0.5 * read(WOODS, WOODS.cells, x, z),
    onLane = (x, z) => x > 150 && x < 520 && Math.abs(z + 222) < 7, // the sand road under the trees: open to the sky here, so that it shows
    woods = (x, z) => (onLane(x, z) ? 0 : smooth(1.2, 4, tops(x, z))),
    treetops = (x, z, usual) => lerp(usual, Math.max(3, tops(x, z)) * (0.9 + 0.2 * vnoise(x * 0.09, z * 0.09)), onField(x, z));
  const DIM = 0.72; // the game's sun is brighter than the photo's
  const toLinear = v => Math.pow(clamp(v / 255, 0, 1), 2.2);
  let C = null; // colours, made when first asked for
  function color(x, z, cell, out) {
    if (!C) C = { floor: U.lin(0x4a6232), water: U.lin(0x22394d), mown: U.lin(0x69883c) };
    const edge = Math.min(x - NEAR.x0, NEAR.x1 - x, z - NEAR.z0, NEAR.z1 - z),
      fine = cell > 7 || edge <= 0 ? 0 : smooth(0, 30, edge); // how much of the fine photo, the rest from the coarse one
    let r = 0,
      g = 0,
      b = 0;
    if (fine > 0) {
      const l = 4 * read(LIGHT, LIGHT.cells, x, z),
        dr = 2 * (read(TINT, TINT.red, x, z) - 32),
        db = 2 * (read(TINT, TINT.blue, x, z) - 32);
      r = (l + dr) * fine;
      g = (l - dr - db) * fine;
      b = (l + db) * fine;
    }
    if (fine < 1) {
      const k = 4 * (1 - fine);
      r += k * read(WIDE, WIDE.red, x, z);
      g += k * read(WIDE, WIDE.green, x, z);
      b += k * read(WIDE, WIDE.blue, x, z);
    }
    out.setRGB(DIM * toLinear(r), DIM * toLinear(g), DIM * toLinear(b));
    // (the runways are a little greener than in the photo, so that they read from the air)
    out.lerp(C.mown, 0.5 * Math.max(...RUNS.map(q => within(q, x, z))));
    const w = woods(x, z);
    if (w > 0) out.lerp(C.floor, 0.85 * w);
    const s = shore(x, z);
    if (s > -2) out.lerp(C.water, smooth(-1.5, 1, s));
    return out;
  }
  const open = (x, z) => !inPond(x, z) && woods(x, z) < 0.2 && !camp(x, z);
  // A hardwood of the engine is 16.2 m tall and its crown 4 m in radius at size 1. A phone gets the nearer half of them.
  function trees() {
    const T = DATA.trees,
      out = [];
    for (let i = 0; i < T.length / (SW.PHONE ? 2 : 1); i += 4) {
      const [x, z, h, r] = [T[i], T[i + 1], T[i + 2], T[i + 3]];
      out.push({ x, z, s: clamp(r / 4, 0.35, 2), s2: clamp(h / 16.2, 0.25, 1.5), wood: 'oak' });
    }
    return out;
  }

  /* ---------- 3. What stands on it ---------- */
  /* Plain roofs: x, z, wide (along x), deep (along z), turn (degrees, clockwise seen from above), eave and ridge (m), which way the ridge runs,
     wall, roof, and what a crash into it is called */
  const HALLS = [
      [61.8, -158, 16, 16, 0, 6.3, 9, 'z', 0xdcd6c6, 0xeef0ee, 'clubhouse'],
      [51, -155, 6, 7, 0, 2.7, 3.4, 'z', 0xcfc7b4, 0xe4e4de, 'clubhouse'],
      [98.3, -194, 13, 20, 3, 3.8, 5.6, 'z', 0xbfc3c4, 0xa7aeb2, 'hangar'],
      [110, -157, 14, 6, 27, 2.6, 3.4, 'x', 0xe2e0d8, 0xe9e9e4, 'house'],
      [-36.3, 411.8, 21, 15.5, -4, 4.6, 5.6, 'x', 0xd9dbd8, 0xf1f2ef, 'hangar'],
      [-34.7, 427.6, 20.5, 15.5, -4, 4.6, 5.6, 'x', 0xd9dbd8, 0xf1f2ef, 'hangar'],
      [54, 400, 15.5, 16, 0, 3.6, 4.6, 'x', 0xc9c8c0, 0xdfe1de, 'hangar'],
      [67.4, 222.4, 15.3, 9, 3, 2.9, 3.3, 'x', 0x8b7d68, 0x9aa4ae, 'shed'],
      [83.5, 221.8, 14.6, 8, 3, 2.9, 3.3, 'x', 0x8b7d68, 0x2c3a5c, 'shed'], // (solar panels)
      [102.1, 225.6, 14.7, 9, 5, 2.9, 3.3, 'x', 0x8b7d68, 0x2c3a5c, 'shed'],
      // the neighbours along the highway and south of the slot
      [-457, -102, 12, 16, -23, 3.2, 5.6, 'z', 0xb9b2a4, 0x54585e, 'house'],
      [-431, -29, 13, 12, -20, 3, 4.6, 'x', 0xd5d0c4, 0xe8e8e2, 'house'],
      [-413, 36, 17, 8.3, -20, 3, 4.5, 'x', 0xc4bca8, 0x5c5f66, 'house'],
      [-397, 74, 11.3, 7.7, -17, 3, 3.9, 'x', 0xdedbd0, 0xe9eae6, 'shed'],
      [-253, 200, 12, 14, 0, 3, 5.4, 'z', 0xd8d2c2, 0xf0f0ea, 'house'],
      [-196, 195, 23, 9.4, 0, 2.6, 4, 'x', 0xb5b2aa, 0xc2c6c6, 'shed'],
      [-153, 214, 8, 14, 0, 2.7, 4, 'z', 0xa8a59c, 0x8f989e, 'shed'],
      [-124, 189, 7.5, 6, 0, 2.3, 3, 'x', 0xb5b2aa, 0xd9dcda, 'shed'],
      [-166, 359, 8, 19, -18, 3, 4.2, 'z', 0xd0ccc0, 0xe6e7e2, 'house']
    ],
    FLAG = { x: 65.8, z: -193.5, wide: 19.5, deep: 19, south: 3.5, north: 4.2, ridge: 5.9, at: -2 }, // the hangar with the flag on its roof; at: m from its middle to the ridge, south under 0
    TENT = { x: 273, z: -191, wide: 10.8, deep: 13.6, turn: 13, high: 4.1 },
    // Storage trailers and boxes: x, z, wide, long, turn, colour
    STORES = [
      [47.5, -416.9, 2.8, 8.7, 88, 0xc8ccc8],
      [48.1, -412.4, 2.8, 7.8, 87, 0xc8ccc8],
      [44.8, -407.1, 2.6, 17, 85, 0xe4dcc4],
      [46.7, -403.5, 2.6, 6.3, 87, 0xb04a50],
      [52, -387.6, 2.6, 12.6, 85, 0xb04a50],
      [54.2, -372.9, 2.6, 12.9, 85, 0xd8b0a8],
      [56.9, -358.6, 2.6, 12.9, 84, 0xe4dcc4],
      [60.6, -343.6, 2.6, 12.9, 78, 0xc0584c],
      [64.9, -328.2, 2.6, 12.6, 78, 0xc8603c],
      [70, -312.7, 2.6, 13.8, 79, 0xc8703c],
      [74.6, -297.3, 2.6, 14.1, 78, 0xd07844],
      [78.9, -282.2, 2.6, 14.1, 77, 0xa83c50],
      [85.8, -271.4, 2.8, 7.8, 79, 0xe8e8e0],
      [85.5, -267.2, 2.6, 7.5, 84, 0xe8e8e0],
      [62.2, -249.2, 2.8, 5.1, 90, 0xd8d4c8],
      [39.2, 374.6, 2.8, 10.8, 4, 0xe8e6de],
      [43.2, 375.2, 2.6, 7.8, 4, 0xe8e6de],
      [47.1, 375.2, 2.6, 7.8, 4, 0xe8e6de],
      [51, 373.4, 2.6, 6, 4, 0xa84a38]
    ],
    // Campers and caravans: x, z, wide, long, turn
    CAMPERS = [
      [121.4, -207.7, 3.4, 10.2, 0],
      [128.6, -207.5, 2.6, 7.8, 0],
      [135.3, -206.4, 2.8, 6, 0],
      [142.5, -205.1, 3.2, 11.5, -6],
      [155, -205.4, 3, 11.5, 0],
      [164, -208.9, 3.4, 10.2, 0],
      [186, -201.9, 2.8, 10.2, 0],
      [192.5, -206.6, 2.8, 8.8, 0],
      [202, -205, 3, 10.6, 5],
      [219.3, -212.1, 2.8, 11.1, 0],
      [234.1, -209.4, 2.8, 9.2, 0],
      [250.3, -210.7, 2.3, 7.8, 0],
      [280.8, -211.6, 2.4, 5.5, 0],
      [283.8, -211.4, 2.4, 5.5, 0],
      [116.6, -198.9, 3.2, 10.2, 90],
      [135.7, -189.1, 3, 10.2, 92],
      [111.3, -165.4, 3.2, 8.8, 92],
      [131.8, -151.9, 3.2, 12, 98],
      [113.8, -179.7, 2.8, 8.3, 92],
      [76.1, -80.4, 3, 15.2, 82],
      [283.3, -186.2, 2.8, 11.5, 12],
      [287.5, -186, 2.8, 11.5, 12],
      [291.2, -186, 2.8, 11.5, 12],
      [53.4, -186.4, 2.5, 10.6, -12]
    ],
    // Cars: x, z, turn, colour
    CARS = [
      [241, -209, 0, 0x3a5a8c],
      [207.7, -207.1, 0, 0xb0b4b8],
      [146.9, -199.1, 0, 0xe8e8e4],
      [136.2, -184.9, 90, 0xa33030],
      [134.7, -135.3, 90, 0x2f3f55],
      [134, -132.5, 90, 0xe8e8e4],
      [134, -129.8, 90, 0xb0b4b8],
      [134.3, -126.8, 90, 0x8894a0],
      [135.9, -123.1, 90, 0xe8e8e4],
      [131.5, -120.9, 90, 0x5a2a2a],
      [131.1, -118.2, 90, 0xe8e8e4],
      [132.5, -115.4, 90, 0xb0b4b8],
      [129.5, -112.5, 90, 0xb0b4b8],
      [125.6, -109.4, 95, 0x2a4a7c],
      [129.1, -99.7, 95, 0x2a2c30],
      [86.8, -102.2, 60, 0xe8e8e4],
      [63.1, -84.5, 0, 0x3a4654],
      [76.8, -74.4, 92, 0x7a3a24],
      [35.1, -216.8, 5, 0xe8e8e4],
      [39.5, -218, 10, 0xe8e8e4],
      [47.8, -217.6, 0, 0x56708c],
      [51.3, -218.5, 0, 0x2f3f55],
      [71.4, -217.7, 85, 0xa83228],
      [60, -233.7, 0, 0x46566c],
      [78.8, -236.4, 0, 0xe8e8e4],
      [87.5, -238.4, 80, 0x2a3a34],
      [21.7, -216.9, 0, 0x2a4a8c]
    ],
    PLANES = [
      [71.4, -304.8, 90, 0x2f6fa8],
      [29.6, -108.5, 90, 0xd8d8d4]
    ], // x, z, turn (0: the nose to the south), the stripe's colour
    ROPES = [
      [30.4, -63.9, 102.8, -58.7],
      [29.3, -49.6, 102.7, -44.6],
      [29.4, -34.4, 102.8, -30.3]
    ], // the tie-downs, x0, z0, x1, z1
    /* Gliders set up: x, z, turn (rad), sail and edge (numbers of SW.rioProps.SAILS). One by the clubhouse and two as signs on the highway are in the photo;
       the ones at the tie-downs and the two being broken down in front of the clubhouse are made up. */
    GLIDERS = [
      [29.3, -157.2, 1.2, 2, 3],
      [-311, 110, -1.1, 3, 4],
      [-448, -202, -1.1, 3, 2],
      [40, -60, 0.1, 0, 3],
      [64, -58, 0, 1, 2],
      [52, -45, -0.1, 5, 3],
      [88, -43, 0.05, 3, 1],
      [24, -132, 0.5, 6, 3],
      [38, -88, -0.4, 4, 3]
    ],
    BAGS = [
      [18, -122, 0.4, 1],
      [20.5, -121, 0.5, 0],
      [33, -140, 1.9, 5],
      [41, -79, -0.9, 6],
      [43.5, -140.5, 0.1, 1]
    ],
    PEOPLE = [
      [26.5, -129, 2, 'stand'],
      [20, -130.5, 1, 'hips'],
      [22, -121, -1, 'stand'],
      [40.5, -85.5, 2.6, 'hips'],
      [35, -137, 0.3, 'stand'],
      [36.5, -136, -1.8, 'hips'],
      [47, -146, -2, 'sit'],
      [66, -57, 0.6, 'stand'],
      [68, -97, 3, 'sit'],
      [83, -108, -1.5, 'sit']
    ],
    // Roads: width (m), colour, x, z, x, z ...
    ROADS = [
      [6.2, 0xa2a29c, -466, -224, -202, -224.8, 8, -224.4, 128, -224.8], // Groveland Airport Road, paved
      [4.5, 0xd6ccb4, 128, -224.8, 157, -222.4, 217, -221.7, 329, -223, 440, -224, 520, -216], // and on as sand
      [4.5, 0xdbd2bd, 157, -222.4, 168, -219.6, 175, -214, 178.5, -205, 179.4, -195, 178, -183, 175, -172], // the drive down to the grass
      [4.5, 0xdbd2bd, 21, -223, 31, -213, 36, -200, 38, -188, 52, -176] // and the one to the flag hangar
    ];

  function furnish(api) {
    const { THREE, add, addBox, gridH } = api,
      parts = SW.siteParts.builder(api),
      K = parts.kit(),
      P = SW.rioProps,
      small = P.pile();
    // the frame of a thing that is `turn` degrees clockwise from above, its own +x to the east and +z to the south at 0; returns its ground
    const place = (x, z, turn = 0) => {
      const y = gridH(x, z);
      K.at(x, y, z, -turn * TURN);
      return y;
    };
    const solid = (x, z, w, d, h, turn, what) => {
      const y = gridH(x, z);
      addBox(x, z, w / 2, d / 2, y - 2, y + h, -turn * TURN, what);
    };
    // A flat thing w x d that lies on the ground, its top `up` m over the highest of its corners; the frame stays at that height
    const slab = (x, z, w, d, hex, up = 0.06) => {
      const y = Math.max(...[-0.5, 0, 0.5].flatMap(a => [-0.5, 0, 0.5].map(b => gridH(x + a * w, z + b * d)))) + up;
      K.at(x, y, z, 0);
      K.box(w, 1, d, hex, 0, -0.5, 0);
    };
    const tris = (hex, list) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(2), 3));
      g.computeVertexNormals();
      K.shape(g, hex, 0, 0, 0);
    };
    // A four-cornered face, its corners against the clock as you look at it
    const face = (hex, a, b, c, d) => tris(hex, [[a, b, c], [a, c, d]]); // prettier-ignore

    /* Walls and a gable roof. It is built with its ridge along its own z and turned a quarter for 'x' */
    for (const [x, z, wide, deep, turn, eave, ridge, along, wall, roof, what] of HALLS) {
      const [w, d] = along === 'z' ? [wide / 2, deep / 2] : [deep / 2, wide / 2];
      place(x, z, along === 'z' ? turn : turn + 90);
      K.box(2 * w, eave + 1, 2 * d, wall, 0, (eave - 1) / 2, 0);
      for (const s of [-1, 1]) tris(wall, [s > 0 ? [[-w, eave, d], [w, eave, d], [0, ridge, d]] : [[w, eave, -d], [-w, eave, -d], [0, ridge, -d]]]); // prettier-ignore
      const o = 0.5; // m: how far the roof stands out
      for (const s of [-1, 1]) {
        const low = eave - (o * (ridge - eave)) / w + 0.08,
          A = [s * (w + o), low, d + o],
          B = [s * (w + o), low, -d - o],
          T = [0, ridge + 0.08, -d - o],
          Q = [0, ridge + 0.08, d + o];
        if (s > 0) face(roof, A, B, T, Q);
        else face(roof, B, A, Q, T);
        if (s > 0) face(wall, Q, T, B, A);
        else face(wall, T, Q, A, B); // (its underside)
      }
      // a door, and windows where somebody lives
      if (what === 'hangar') K.box(0.1, eave * 0.8, d * 1.1, 0x4b5054, along === 'z' ? -w : w, eave * 0.4, 0);
      else for (const s of [-1, 1]) for (let q = -d + 2; q < d - 1; q += 3.2) K.box(0.08, 1.1, 1.3, 0x2c3640, s * w, Math.min(1.6, eave - 1), q); // prettier-ignore
      if (eave > 6) for (const s of [-1, 1]) for (let q = -d + 2; q < d - 1; q += 3.2) K.box(0.08, 1.2, 1.3, 0x2c3640, s * w, 4.6, q); // (two floors) // prettier-ignore
      solid(x, z, wide + 0.6, deep + 0.6, ridge, turn, what);
    }
    // The clubhouse's wooden porch, to the south and the east
    place(61.8, -158);
    K.box(20, 0.5, 4, 0x9a8468, 1.5, 0.15, 10);
    K.box(3.4, 0.5, 16, 0x9a8468, 9.7, 0.15, 0);
    for (const q of [-8, -3, 2, 7, 11]) K.box(0.16, 2.7, 0.16, 0xe6e2d6, q, 1.5, 11.8);
    K.box(20, 0.12, 4.2, 0xe4e5e0, 1.5, 2.9, 10, 0, 0.06);

    /* The hangar with the flag: its roof falls to the north and the south from a ridge that runs east-west. Seven red stripes and six white ones run over it,
       and the blue field is its south-west corner. */
    {
      const { x, z, wide, deep, north, south, ridge, at } = FLAG,
        w = wide / 2,
        d = deep / 2;
      place(x, z);
      K.box(wide, south + 1, deep, 0xc3c6c6, 0, (south - 1) / 2, 0);
      for (const s of [-1, 1]) tris(0xc3c6c6, s > 0 ? [[[w, south, d], [w, south, -d], [w, ridge, at]], [[w, south, -d], [w, north, -d], [w, ridge, at]]] : [[[-w, south, -d], [-w, south, d], [-w, ridge, at]], [[-w, north, -d], [-w, south, -d], [-w, ridge, at]]]); // prettier-ignore
      for (let i = 0; i < 13; i++) {
        const a = -w - 0.4 + ((wide + 0.8) * i) / 13,
          b = -w - 0.4 + ((wide + 0.8) * (i + 1)) / 13,
          hex = i % 2 ? 0xe9e6e0 : 0xb5484a;
        face(hex, [a, ridge, at], [b, ridge, at], [b, north, -d - 0.4], [a, north, -d - 0.4]);
        face(i < 6 ? 0x5f8fb4 : hex, [a, south, d + 0.4], [b, south, d + 0.4], [b, ridge, at], [a, ridge, at]);
      }
      K.box(0.1, 3, 11, 0x4b5054, -w, 1.5, 0);
      solid(x, z, wide, deep, ridge, 0, 'hangar');
    }
    // The white tent hangar
    {
      const { x, z, wide, deep, turn, high } = TENT,
        arch = i => [(-wide / 2) * Math.cos((i * Math.PI) / 10), high * Math.pow(Math.sin((i * Math.PI) / 10), 0.7)];
      place(x, z, turn);
      for (let i = 0; i < 10; i++) {
        const [ax, ay] = arch(i),
          [bx, by] = arch(i + 1),
          q = deep / 2;
        face(0xf2f3f1, [ax, ay, q], [bx, by, q], [bx, by, -q], [ax, ay, -q]);
        tris(0xdfe2e0, [[[0, 0, q], [bx, by, q], [ax, ay, q]], [[0, 0, -q], [ax, ay, -q], [bx, by, -q]]]); // prettier-ignore
      }
      solid(x, z, wide, deep, high, turn, 'hangar');
    }

    for (const [x, z, w, l, turn, hex] of STORES) {
      place(x, z, turn);
      K.box(w, 2.7, l, hex, 0, 1.75, 0);
      for (const q of [-l * 0.36, -l * 0.28, l * 0.34]) K.box(w - 0.1, 0.8, 0.8, 0x24262a, 0, 0.35, q);
      solid(x, z, w, l, 3.1, turn, 'trailer');
    }
    for (const [i, [x, z, w, l, turn]] of CAMPERS.entries()) {
      place(x, z, turn);
      K.box(w, 2.4, l, [0xeeece4, 0xe4dfd2, 0xf3f3f0][i % 3], 0, 1.75, 0);
      K.box(w + 0.04, 0.35, l * 0.96, [0x8a5a3c, 0x54708c, 0x9aa0a4, 0xa88a50][i % 4], 0, 1.2, 0);
      for (const q of [-0.3, 0.05, 0.32]) K.box(w + 0.06, 0.7, l * 0.14, 0x29333b, 0, 2.1, q * l);
      K.box(w - 0.1, 0.6, 1.5, 0x24262a, 0, 0.35, 0);
      K.box(1, 0.3, 0.9, 0xdcdcd6, 0, 3.05, l * 0.15);
      solid(x, z, w, l, 3.1, turn, 'camper');
    }
    for (const [i, [x, z, turn, hex]] of CARS.entries()) {
      place(x, z, turn - 90);
      const tall = parts.carBody(K, hex, i % 5 === 1 ? 'wagon' : i % 2 ? 'suv' : 'sedan');
      solid(x, z, 1.9, 4.6, tall, turn, 'car');
    }
    // Two small high-winged planes, tied down
    for (const [x, z, turn, hex] of PLANES) {
      place(x, z, turn);
      K.box(1.05, 1.15, 3, 0xf2f2ee, 0, 1.25, 1);
      K.bar(0.55, 0xf2f2ee, [0, 1.35, -0.4], [0, 1.45, -4.6]);
      K.box(1.08, 0.16, 3.02, hex, 0, 1.15, 1);
      K.box(0.9, 0.6, 1.5, 0x28323a, 0, 2, 0.9);
      K.box(10.6, 0.16, 1.5, 0xf6f6f2, 0, 2.35, 0.9);
      K.box(3.3, 0.08, 0.9, 0xf2f2ee, 0, 1.5, -4.5);
      K.box(0.08, 1.4, 1, hex, 0, 2.1, -4.6);
      K.box(0.1, 1.8, 0.12, 0x2a2c30, 0, 1.25, 2.6);
      for (const s of [-1, 1]) {
        K.bar(0.07, 0xd8d8d4, [s * 0.5, 0.9, 0.9], [s * 2.6, 2.3, 0.9]);
        K.bar(0.08, 0x8a8e92, [s * 0.4, 0.8, 0.7], [s * 1.1, 0.25, 0.7]);
        K.box(0.14, 0.45, 0.45, 0x1c1d20, s * 1.1, 0.23, 0.7);
      }
      solid(x, z, 10.6, 2, 2.6, turn, 'airplane');
    }
    // The pool and its deck, the volleyball sand, the fire ring, two concrete pads, the fenced garden, the log pile
    slab(75.9, -102.8, 15, 17, 0xe2dccd, 0.15);
    K.box(5.4, 0.1, 9.7, 0x6fc6d0, -1, 0, 2);
    for (const [q, r] of [[5, -5], [5.5, 2], [5, 5.5], [-5.6, 4]]) K.box(0.7, 0.35, 1.9, 0xf2f0e8, q, 0.17, r, 0.3); // prettier-ignore
    slab(53, -106.6, 14, 21, 0xe8dcc0);
    for (const s of [-1, 1]) K.box(0.12, 2.6, 0.12, 0x6d5b49, s * 5.2, 1.3, 0);
    K.box(10.4, 0.9, 0.03, 0xf0eee6, 0, 2, 0);
    place(92.7, -123.9);
    for (let i = 0; i < 9; i++) K.box(0.8, 0.4, 0.5, 0x8f8a80, 1.6 * Math.cos(i * 0.7), 0.15, 1.6 * Math.sin(i * 0.7), -i * 0.7);
    slab(27.6, -94.6, 4.2, 4.2, 0xdcd8cc);
    slab(27.3, -80.5, 4.2, 4.2, 0xdcd8cc);
    place(119, -131);
    for (const [q, r, w, d] of [[0, -9, 16, 0.08], [0, 9, 16, 0.08], [-8, 0, 0.08, 18], [8, 0, 0.08, 18]]) K.box(w, 1.1, d, 0xa08c6c, q, 0.55, r); // prettier-ignore
    for (let i = 0; i < 5; i++) K.box(12, 0.5, 1, 0x56703a, 0, 0.25, -6 + 3 * i);
    place(61.9, -241.3, -2);
    for (let i = 0; i < 9; i++)
      K.box(22 - 2 * (i % 3), 0.45, 0.45, [0x9a948a, 0x857c70][i % 2], i % 4, 0.25 + 0.4 * ((i / 5) | 0), -2 + 0.9 * (i % 5));
    // The tie-downs: a rope along the ground between two posts, and a stake every 6 m
    for (const [ax, az, bx, bz] of ROPES) {
      const turn = Math.atan2(bz - az, bx - ax),
        l = Math.hypot(bx - ax, bz - az);
      for (let s = 0; s < l; s += 6) {
        const x = ax + s * Math.cos(turn),
          z = az + s * Math.sin(turn);
        K.at(x, gridH(x, z), z, -turn);
        K.box(6, 0.05, 0.14, 0xd6cfbc, 3, 0.06, 0);
        K.box(0.08, 0.3, 0.08, 0x8a8e92, 0, 0.12, 0);
      }
    }
    K.done();

    // Gliders, bags and people
    const spot = (x, z, turn, size = 1) => small.at(x, gridH(x, z), z, turn, size),
      rand = U.makeRand(2025);
    for (const [x, z, turn, sail, edge] of GLIDERS) {
      spot(x, z, turn);
      P.glider(small, P.SAILS[sail], P.SAILS[edge]);
    }
    for (const [x, z, turn, sail] of BAGS) {
      spot(x, z, turn);
      P.bag(small, P.SAILS[sail]);
    }
    for (const [x, z, turn, pose] of PEOPLE) {
      spot(x, z, turn, 0.94 + 0.12 * rand());
      P.person(small, pose, P.anyone(rand, 'town'));
    }
    add(small.mesh(), true, true);

    for (const [w, hex, ...line] of ROADS) road(api, parts, w, hex, line);
    parts.windsock(SOCK.x, SOCK.z, parts.mat(0x9a9d9f));
    parts.targetRings([18, 12, 6], LZ.x, api.gridH(LZ.x, LZ.z), LZ.z);
    parts.targetRings([9, 6, 3], CLUB.x, api.gridH(CLUB.x, CLUB.z), CLUB.z);
  }
  // A ribbon on the ground, lifted the more the farther away it is, as the highways are (florida.js)
  function road(api, parts, w, hex, line) {
    const pts = [];
    for (let i = 0; i + 3 < line.length; i += 2) {
      const [ax, az, bx, bz] = line.slice(i, i + 4),
        l = Math.hypot(bx - ax, bz - az),
        n = Math.ceil(l / 5);
      for (let s = i ? 1 : 0; s <= n; s++)
        pts.push({ x: lerp(ax, bx, s / n), z: lerp(az, bz, s / n), nx: -(bz - az) / l, nz: (bx - ax) / l });
    }
    const m = parts.mat(hex, { side: THREE.DoubleSide, ...parts.decal(-1) });
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace(
        '#include <begin_vertex>',
        'vec3 transformed = position; transformed.y += 0.0015 * distance(cameraPosition, position);'
      );
    };
    m.customProgramCacheKey = () => 'florida-field-road';
    parts.road(pts, w, m, parts.draped(0.05));
  }

  SW.floridaField = {
    NEAR,
    RUNWAYS,
    TOWS,
    START,
    LZ,
    CLUB,
    lzAt,
    onField,
    inPond,
    color,
    woods,
    treetops,
    trees,
    mown,
    camp,
    open,
    furnish
  };
})();
