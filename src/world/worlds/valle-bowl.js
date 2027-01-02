/* What stands in the launch bowl of the Valle de Bravo map (docs/VALLE.md, "The launch bowl"): the launch of El Peñón, the landing field at the Piano, the houses of the village
   under the rock, and the single oaks and bushes. The ground itself, with the rock and the Wall, is valle-ground.js.
   Real: where the launch's clearing, its dirt road, the field and the houses lie (OpenStreetMap contributors and the satellite picture); that the launch is wide, has artificial grass
   and a weather station, and that food is sold at the Piano. Made up: how tall the houses are, and where each thing and each tree stands.

   SW.valleBowl:
     clear(x, z)    0 where no woods stand (the launch, the way out from it, its road, round the houses) .. 1
     paint(x, z, c) the turf, the trodden earth, the road and the landing field, laid over the ground's colour c
     hasHouses(x, z) does valle-houses.js cover this place?
     trees(rand, mid, half)  single trees for the engine, within `half` m of `mid` (world.edgeTrees)
     village, houses, car, palapa, toLine   also for valle-shore.js: see each
     build(api, { height, field })   everything that stands there; field: { x, z } of the Piano
   To change the launch: ROOM, TURF and ROAD, and the lists in launch(). u: metres down the run from the 0,0 of the map, v: metres to the right of its line.
   Uses: util/util.js, world/worlds/valle-houses.js, valle-ground.js, THREE; in build(): rio-props.js, site-parts.js. Used by: world/worlds/valle.js. */
(function () {
  'use strict';
  const U = SW.util,
    { clamp, smooth, vnoise, hash } = U,
    G = SW.valleGround,
    HOUSES = SW.valleHouses,
    A = (225 * Math.PI) / 180, // the way the run goes, compass
    dx = Math.sin(A),
    dz = -Math.cos(A),
    at = (u, v) => [u * dx - v * dz, u * dz + v * dx],
    along = (x, z) => x * dx + z * dz,
    across = (x, z) => z * dx - x * dz;
  const ROOM = { u: [-66, 36], v: [-58, 42] }, // m: the clearing
    OUT = { to: 105, half: 27 }, // m: the way out below it, kept free of trees
    TURF = { u: [-46, 18], v: [-28, 30] }, // m: the artificial grass
    // The dirt road to the launch, x, z (m), and the field at the Piano, both after OpenStreetMap
    ROAD = [[198, -210], [166, -228], [110, -246], [63, -249], [45, -234], [35, -178], [13, -154], [-6, -143], [12, -77], [26, -48]], // prettier-ignore
    PIANO = [[-1427, 1976], [-1475, 2056], [-1505, 2038], [-1532, 2142], [-1444, 2173], [-1356, 1982]]; // prettier-ignore

  /* ---------- 1. Where there are no woods, and what is painted ---------- */
  // How far outside a box of [from, to] across u and v a place lies, m (under 0: inside)
  const outside = (B, u, v) => Math.max(B.u[0] - u, u - B.u[1], B.v[0] - v, v - B.v[1]);
  function toLine(line, x, z) {
    let d = 1e9;
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1],
        ex = line[i][0] - ax,
        ez = line[i][1] - az,
        t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1);
      d = Math.min(d, Math.hypot(x - ax - t * ex, z - az - t * ez));
    }
    return d;
  }
  /* A list of valle-houses.js ({ box, list }, `each` numbers a house) as { homes, has(x, z), near(x, z) }: does it cover a place, and 1 at a house .. 0 away from all of them, from a
     grid of 10 m, so that the woods keep off them. */
  const CELL = 10;
  function village({ box: B, list }, each) {
    const homes = [],
      nx = Math.ceil((B.x1 - B.x0) / CELL) + 1,
      nz = Math.ceil((B.z1 - B.z0) / CELL) + 1,
      yard = new Uint8Array(nx * nz),
      has = (x, z) => x > B.x0 && x < B.x1 && z > B.z0 && z < B.z1;
    for (let i = 0; i < list.length; i += each) {
      const [x, z, w, d, turn, storeys] = list.slice(i, i + each);
      homes.push({ x, z, w: w / 10, d: d / 10, rot: (turn * Math.PI) / 180, storeys });
      const ix = Math.round((x - B.x0) / CELL),
        iz = Math.round((z - B.z0) / CELL);
      for (let b = -2; b <= 2; b++)
        for (let a = -2; a <= 2; a++)
          if (Math.abs(a) + Math.abs(b) < 4 && ix + a >= 0 && iz + b >= 0 && ix + a < nx && iz + b < nz) yard[(iz + b) * nx + ix + a] = 1;
    }
    function near(x, z) {
      if (!has(x, z)) return 0;
      const fx = (x - B.x0) / CELL,
        fz = (z - B.z0) / CELL,
        i = fx | 0,
        j = fz | 0,
        s = fx - i,
        t = fz - j,
        k = j * nx + i;
      return (yard[k] * (1 - s) + yard[k + 1] * s) * (1 - t) + (yard[k + nx] * (1 - s) + yard[k + nx + 1] * s) * t;
    }
    return { homes, has, near };
  }
  const { homes: list, has: hasHouses, near: atHouse } = village(HOUSES, 5);
  const isNear = (x, z) => x > -200 && x < 260 && z > -300 && z < 200;
  function clear(x, z) {
    if (!isNear(x, z)) return 1 - smooth(0.2, 0.7, atHouse(x, z));
    const u = along(x, z),
      v = across(x, z),
      d = Math.min(
        outside(ROOM, u, v),
        u > 0 ? Math.max(Math.abs(v) - OUT.half, u - OUT.to) : 1e9, // (the way out)
        toLine(ROAD, x, z) - 5
      );
    return smooth(0, 16, d - 9 * vnoise(x * 0.05, z * 0.05) - 15 * vnoise(x * 0.019 + 3, z * 0.019));
  }
  const C = {};
  for (const [name, hex] of Object.entries({ turf: 0x33503a, earth: 0x866b50, grass: 0x716844, straw: 0x8f8054 })) C[name] = U.lin(hex);
  function paint(x, z, out) {
    if (isNear(x, z)) {
      const u = along(x, z),
        v = across(x, z),
        d =
          Math.min(outside(ROOM, u, v), u > 0 ? Math.max(Math.abs(v) - OUT.half - 8, u - OUT.to - 10) : 1e9) +
          8 * vnoise(x * 0.06, z * 0.06),
        light = 1 + 0.1 * vnoise(x * 0.4, z * 0.4);
      // Dry grass, and bare earth where people walk and cars turn
      if (d < 6) out.lerp(C.grass, 0.75 * smooth(6, -6, d));
      const walked = smooth(
        -0.15,
        0.35,
        vnoise(x * 0.07 + 5, z * 0.07) + 0.5 * smooth(30, 0, Math.abs(u + 30)) - 0.02 * Math.max(0, u - 12)
      );
      if (d < 0) out.lerp(C.earth, 0.7 * walked * smooth(0, -8, d));
      out.lerp(C.earth, 0.9 * smooth(3.4, 2, toLine(ROAD, x, z)));
      const turf = smooth(1, -1, outside(TURF, u, v));
      if (turf > 0) out.lerp(C.turf, 0.92 * turf * (0.94 + 0.06 * Math.sign(Math.sin((v * Math.PI) / 4)))); // (laid in strips of 4 m)
      if (d < 0) out.multiplyScalar(light);
    } else if (x > -1560 && x < -1330 && z > 1950 && z < 2200) {
      let inField = false;
      for (let i = 0, j = PIANO.length - 1; i < PIANO.length; j = i++) {
        const [a, b] = PIANO[i],
          [c, e] = PIANO[j];
        if (b > z !== e > z && x < ((c - a) * (z - b)) / (e - b) + a) inField = !inField;
      }
      if (inField) out.lerp(C.straw, 0.55);
    }
  }

  /* ---------- 2. Trees and bushes ---------- */
  // Oaks with some pines among them, along the edge of the woods: inside them is one sheet of treetops
  function trees(rand, mid, half) {
    const out = [],
      most = SW.PHONE ? 450 : 1000;
    for (let k = 0; k < 16000 && out.length < most; k++) {
      const x = mid.x + (rand() * 2 - 1) * (half - 15),
        z = mid.z + (rand() * 2 - 1) * (half - 15),
        size = 0.45 + 0.35 * rand(),
        pine = rand() < 0.25,
        w = G.woods(x, z),
        c = clear(x, z),
        edge = 0.7 * smooth(0.1, 0.35, w) * smooth(0.95, 0.55, w),
        rim = c < 1 && c > 0.15 ? 0.3 : 0; // (and round the clearing, whatever the land cover says)
      if (rand() > Math.max(edge, rim) || c < 0.15 || G.slope(x, z, 4) > 1.1) continue;
      out.push({ x, z, size: pine ? size * 1.15 : size, wood: pine ? undefined : 'oak', light: pine ? 0.8 : 0.5 });
    }
    return out;
  }
  /* Bushes and small oaks: on the ledges and the top of the rock and the Wall, and scattered over the dry slopes of the bowl. One ball of 20 faces each. They stop nobody.
     Each square of SPACE m has one at most, more of them where the satellite saw green. */
  const AREA = { x0: -4900, z0: -1000, x1: 500, z1: 1500 }, // m
    SPACE = SW.PHONE ? 26 : 12, // m
    TILE = 600; // m: drawn in pieces, so that what is out of sight costs nothing
  function bushes(api, height) {
    const tiles = new Map(),
      crag = G.CRAG;
    for (let j = 0; AREA.z0 + j * SPACE < AREA.z1; j++)
      for (let i = 0; AREA.x0 + i * SPACE < AREA.x1; i++) {
        const x = AREA.x0 + (i + hash(i, j)) * SPACE,
          z = AREA.z0 + (j + hash(j + 7919, i)) * SPACE,
          rock = x > crag.x0 && x < crag.x1 && z > crag.z0 && z < crag.z1 && G.slope(x, z, 25) > 0.75;
        const top = rock && Math.hypot(x + 2410, z - 60) < 190 ? smooth(2360, 2405, height(x, z)) : 0; // (the rock's own top is green)
        if (hash(i + 31, j + 17) > top + (rock ? 0.6 : 0.07) + (rock ? 0.4 : 0.25) * G.green(x, z)) continue;
        if (G.slope(x, z, 4) > (rock ? 2.1 : 0.9) || G.canopy(x, z) > 0.3 || clear(x, z) < 1) continue;
        const key = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`,
          size = (rock ? 1.7 : 1.8) + 2.2 * top + 2.6 * hash(i + 101, j) ** 2;
        if (!tiles.has(key)) tiles.set(key, []);
        tiles.get(key).push([x, height(x, z), z, size, hash(i, j + 211)]);
      }
    const ball = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(),
      P = ball.attributes.position,
      shade = [];
    for (let i = 0; i < P.count; i++) {
      const k = 0.55 + 0.45 * smooth(-0.6, 0.9, P.getY(i)); // (darker underneath)
      shade.push(k, k, k);
    }
    ball.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    ball.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }),
      dark = U.lin(0x3f5230),
      dry = U.lin(0x7d7446),
      m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0),
      p = new THREE.Vector3(),
      s = new THREE.Vector3(),
      c = new THREE.Color();
    let n = 0;
    for (const these of tiles.values()) {
      // The ball that holds the piece, for the camera to leave it out by
      const geo = ball.clone(),
        ys = these.map(b => b[1]),
        mid = [0, 1, 2].map(k => these.reduce((a, b) => a + b[k], 0) / these.length);
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(...mid), TILE + Math.max(...ys) - Math.min(...ys));
      const mesh = new THREE.InstancedMesh(geo, mat, these.length);
      these.forEach(([x, y, z, size, r], i) => {
        q.setFromAxisAngle(up, r * 6.28);
        mesh.setMatrixAt(i, m.compose(p.set(x, y + 0.45 * size, z), q, s.set(size, size * (0.75 + 0.35 * r), size * (0.8 + 0.3 * r))));
        mesh.setColorAt(
          i,
          c
            .copy(dark)
            .lerp(dry, r * r)
            .multiplyScalar(0.8 + 0.4 * ((r * 7) % 1))
        );
      });
      mesh.name = 'bushes';
      api.add(mesh, false, false);
      n += these.length;
    }
    return n;
  }

  /* ---------- 3. Houses ---------- */
  const TILES = [0x7d4433, 0x8a4e38, 0x6e4032]; // old clay tiles, sun-bleached to nearly black with moss
  // The real outlines as plain houses, `red` of them (0..1) under red tiles, the others under grey sheet iron. keep(h): should this one stand?
  function houses(api, height, homes, red, keep) {
    const tiled = [],
      iron = [];
    for (const h of homes) {
      if (!keep(h)) continue;
      const c = Math.cos(h.rot),
        s = Math.sin(h.rot);
      let low = 1e9,
        high = -1e9;
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1]
      ]) {
        // prettier-ignore
        const y = height(h.x + (a * h.w * c + b * h.d * s) / 2, h.z + (-a * h.w * s + b * h.d * c) / 2);
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
      if (high - low > 6) continue;
      const r = hash(h.x, h.z);
      const storeys = h.storeys || (h.w * h.d > 70 && hash(h.z, h.x) < 0.4 ? 2 : 1);
      (r < red ? tiled : iron).push({ ...h, y: low, h: 0.2 + 2.6 * storeys + high - low, wood: false });
    }
    TILES.forEach((hex, k) =>
      api.chalets(
        tiled.filter(h => Math.floor(hash(h.z, h.x + 7) * TILES.length) === k),
        hex
      )
    );
    api.chalets(iron, 0x9a9c98);
  }

  /* ---------- 4. The launch and the landing field ---------- */
  // (S: a pile of rio-props.js, set to where the thing stands)
  // A pickup or, closed, a taxi van, about 5 m long; it looks to +z
  function car(S, hex, closed) {
    S.box([0, 0.75, 0], [1.85, 0.7, 5], hex);
    S.box([0, 1.4, closed ? -0.35 : 0.35], [1.7, 0.65, closed ? 3.9 : 1.9], 0x2a3138);
    S.box([0, 1.76, closed ? -0.35 : 0.35], [1.7, 0.08, closed ? 3.9 : 1.9], hex);
    for (const a of [-0.9, 0.9]) for (const b of [-1.55, 1.55]) S.tube([a - 0.12, 0.36, b], [a + 0.12, 0.36, b], 0.36, 0.36, 0x17181a, 8);
  }
  // A palapa: a round roof of palm leaves on posts, r m wide each way
  function palapa(S, r) {
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047 + 0.3;
      S.tube(
        [0.82 * r * Math.cos(a), 0, 0.82 * r * Math.sin(a)],
        [0.82 * r * Math.cos(a), 2.5, 0.82 * r * Math.sin(a)],
        0.08,
        0.07,
        0x6e553b,
        5,
        false
      );
    }
    S.tube([0, 2.2, 0], [0, 2.9, 0], r, r * 0.66, 0x9a8150, 12, false);
    S.tube([0, 2.9, 0], [0, 4.3, 0], r * 0.68, 0.1, 0xad9460, 12, false);
    S.box([0, 0.72, 0], [1.9, 0.07, 0.9], 0x7b5f42);
    for (const z of [-0.85, 0.85]) S.box([0, 0.42, z], [1.9, 0.06, 0.32], 0x7b5f42);
  }
  function build(api, { height, field }) {
    const P = SW.rioProps,
      S = P.pile(),
      rand = U.makeRand(2336),
      { mat, windsock } = SW.siteParts.builder(api),
      pole = mat(0xd8d6d0),
      down = Math.atan2(dx, dz), // the turn of a thing that looks down the run
      put = (x, z, turn, size) => S.at(x, api.drawnH(x, z) - 0.03, z, turn, size),
      someone = (x, z, turn, poses = ['look', 'stand', 'hips', 'photo']) => {
        put(x, z, turn, 0.94 + 0.12 * rand());
        P.person(S, poses[(rand() * poses.length) | 0], P.anyone(rand, 'town'));
      };
    const on = (u, v, turn) => {
      const [x, z] = at(u, v);
      put(x, z, down + turn);
    };
    // Gliders set up beside the turf and in the shade behind it, each with somebody at it
    for (const [u, v, turn, sail] of [
      [-29, 23, -0.5, 0],
      [-36, -24, 0.5, 2],
      [-46, 28, -0.3, 4],
      [-50, -32, 0.4, 5],
      [-44, -46, 0.7, 1]
    ]) {
      // prettier-ignore
      on(u, v, turn);
      P.glider(S, P.SAILS[sail], P.SAILS[(sail + 1) % 6]);
      someone(...at(u + 0.4, v + (v < 0 ? 2.8 : -2.8)), down + turn);
    }
    for (const [u, v, n] of [
      [-34, 34, 3],
      [-43, -14, 1]
    ]) {
      // prettier-ignore
      on(u, v, 1.4);
      P.bag(S, P.SAILS[n]);
    }
    for (const [u, v, turn] of [
      [-6, 21, -0.5],
      [-7.5, 22, -0.2],
      [-13, 20.5, -0.6],
      [-9, -21, 0.4],
      [-18, -22, 0.6],
      [-19.5, -21, 0.2],
      [-38, 13, 0],
      [-39, 14.4, 2.6]
    ])
      // prettier-ignore
      someone(...at(u, v), down + turn);
    on(-26, -33, 0.4);
    palapa(S, 3.4);
    on(-33, -41, 0.2);
    palapa(S, 2.9);
    someone(...at(-24, -31), down, ['hips', 'stand']);
    for (const [u, v, turn, hex, closed] of [
      [-60, -6, 1.5, 0xe9e7e1, true],
      [-60, 3, 1.6, 0x8c2f28, false],
      [-61, 12, 1.5, 0xd9d6cc, false],
      [-59, -16, 1.4, 0x2f4d6e, true]
    ]) {
      // prettier-ignore
      on(u, v, turn);
      car(S, hex, closed);
    }
    // The weather station on its mast, left of the turf: a box, a wind wheel's arms and a solar panel
    on(3, -25, 0);
    S.tube([0, 0, 0], [0, 6, 0], 0.05, 0.04, 0xd0d2d4, 6);
    S.box([0, 4.1, 0.14], [0.34, 0.46, 0.22], 0xf0f0ec);
    S.box([0, 4.75, 0.2], [0.6, 0.42, 0.04], 0x1d2b44);
    S.tube([-0.5, 5.8, 0], [0.5, 5.8, 0], 0.025, 0.025, 0x888c90, 4);
    S.ball([0.5, 5.9, 0], 0.12, 0x33363a);
    windsock(...at(4, 25), pole, 0.7);

    // The Piano: a taco stand with its tables beside the field, sunshades, cars and a few who wait
    const fx = field.x + 74,
      fz = field.z + 62,
      stand = (x, z, turn) => put(fx + x, fz + z, turn);
    stand(0, 0, -2.2);
    P.kiosk(S, 0xc8452f);
    stand(12, -7, 0);
    palapa(S, 3);
    stand(-9, 11, 0);
    P.shade(S, 0xd8372f, 0xf4f1e8, 1.6);
    for (const [x, z, turn, hex, closed] of [
      [18, 6, 0.9, 0xe9e7e1, true],
      [14, 11, 0.9, 0x31526f, false],
      [10, 16, 1, 0xb7b2a6, false]
    ]) {
      // prettier-ignore
      stand(x, z, turn);
      car(S, hex, closed);
    }
    for (const [x, z, turn] of [[-5, -3, -2.4], [-6.3, -2, -1.2], [-3, -7, -2], [9, -9, -2], [-8, 8, -2.3]]) someone(fx + x, fz + z, turn); // prettier-ignore
    stand(-22, -4, 2.7);
    P.glider(S, P.SAILS[0], P.SAILS[2]);
    stand(-17, 8, 1.2);
    P.bag(S, P.SAILS[1]);
    api.add(S.mesh(), true, true);

    houses(api, height, list, 0.66, h => Math.hypot(h.x - field.x, h.z - field.z) > 95); // (one or two stand on the landing field's rings)
    bushes(api, height);
  }
  SW.valleBowl = { clear, paint, hasHouses, trees, build, at, village, houses, car, palapa, toLine };
})();
