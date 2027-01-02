/* What stands on the lake shore of the Valle de Bravo map (docs/VALLE.md, "The lake shore"): the landing field at Santa María on its tongue of land, the houses behind it, the church, the
   Wills Wing Flight School, piers and boats, and the launch of La Torre above. The ground is valle-ground.js, the water valle-lake.js.
   Real: the field's outline and its wall, the houses' outlines and storeys, the piers, where the church and the school stand, where boats lie at anchor. Made up: how all of it
   looks, and where each boat, car, tree and person is.

   SW.valleShore:
     FIELD          { x, z, name, edge }: the landing field's middle and its outline
     onField(x, z)  under 1 on the field, 1 at its edge, more outside it (1 for every 10 m)
     TORRE          { x, z, bearing }: the top of the run at La Torre
     clear(x, z)    0 where no woods stand .. 1
     paint(x, z, c) the field's straw and the concrete of the launch, laid over the ground's colour c
     hasHouses(x, z)  do the real houses cover this place?
     build(api, { height, level })   everything that stands there; level: the lake's, m
   Uses: util/util.js, world/worlds/valle-houses.js, valle-bowl.js, THREE; in build(): rio-props.js, site-parts.js. Used by: world/worlds/valle.js. */
(function () {
  'use strict';
  const U = SW.util,
    { smooth, vnoise, hash } = U,
    BOWL = SW.valleBowl,
    HOMES = BOWL.village(SW.valleHouses.shore, 6);
  /* ---------- 1. Places ---------- */
  // prettier-ignore
  const EDGE = [[-3953, -13525], [-3941, -13514], [-3934, -13503], [-3929, -13480], [-3924, -13455], [-3899, -13453], [-3902, -13469], [-3900, -13494], [-3908, -13521], [-3905, -13530]], // (OpenStreetMap, "El Aterrizaje")
    WALL = EDGE.slice(5, 9), // the wall along its east side
    FIELD = { x: -3915, z: -13490, name: 'LAKE FIELD', edge: EDGE },
    TORRE = { x: -2436, z: -13612, bearing: 270 }, // as in tools/valle/make-data.py
    PLATE = { u: [-4, 13], v: 6 }, // m: the concrete, down the run and to each side
    CHURCH = { x: -3961, z: -13795, w: 15, d: 37, rot: 0 }, // (Santa María Ahuacatlán)
    SCHOOL = { x: -4116, z: -13907 }; // the house nearest to the school's own point
  // The piers as [x, z, x, z, width]: middle line from the land out, m. Each is a straight piece of the real one
  // prettier-ignore
  const PIERS = [[-3997, -13559, -3984, -13490, 2.6], [-4129, -13733, -4174, -13707, 2.4], [-4157, -14050, -4189, -14041, 2.8], [-4234, -14079, -4230, -14056, 3], [-4230, -14056, -4240, -14028, 3], [-4247, -14088, -4310, -14061, 5],
    [-4254, -14094, -4322, -14074, 5], [-4288, -14148, -4332, -14109, 2.6], [-4450, -14160, -4450, -14097, 2.4], [-4483, -14179, -4483, -14152, 2.4], [-4555, -14201, -4582, -14169, 2.8]];

  const closed = [...EDGE, EDGE[0]];
  function inside(x, z) {
    let is = false;
    for (let i = 0, j = EDGE.length - 1; i < EDGE.length; j = i++) {
      const [a, b] = EDGE[i],
        [c, d] = EDGE[j];
      if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) is = !is;
    }
    return is;
  }
  function onField(x, z) {
    const far = Math.hypot(x - FIELD.x, z - FIELD.z);
    if (far > 120) return 1 + (far - 50) / 10;
    const d = BOWL.toLine(closed, x, z);
    return inside(x, z) ? Math.max(0, 1 - d / 18) : 1 + d / 10;
  }
  const down = x => TORRE.x - x, // m down the run at La Torre, which goes due west
    atTorre = (x, z) => Math.abs(x - TORRE.x) < 260 && Math.abs(z - TORRE.z) < 200;
  function clear(x, z) {
    let k = 1 - smooth(0.2, 0.7, HOMES.near(x, z));
    k *= smooth(2.2, 4, onField(x, z));
    if (atTorre(x, z)) {
      const u = down(x),
        v = Math.abs(z - TORRE.z),
        d = Math.min(Math.hypot(u, v) - 17, u > 0 ? Math.max(v - 20 - 0.12 * u, u - 130) : 1e9); // the small clearing, and the way out
      k *= smooth(0, 12, d - 5 * vnoise(x * 0.07, z * 0.07));
    }
    return k;
  }
  const C = {};
  for (const [name, hex] of Object.entries({ straw: 0x9c8a58, worn: 0x8d7350, concrete: 0x85817a, earth: 0x86694c })) C[name] = U.lin(hex);
  function paint(x, z, out) {
    if (atTorre(x, z)) {
      const u = down(x),
        v = Math.abs(z - TORRE.z);
      out.lerp(C.earth, 0.75 * smooth(15, 9, Math.hypot(u + 4, v) + 3 * vnoise(x * 0.2, z * 0.2)));
      out.lerp(C.concrete, 0.95 * smooth(1, 0, Math.max(PLATE.u[0] - u, u - PLATE.u[1], v - PLATE.v)));
      return;
    }
    const f = Math.hypot(x - FIELD.x, z - FIELD.z) < 80 ? onField(x, z) : 9;
    if (f > 1.4) return;
    const k = smooth(1.35, 0.95, f);
    out.lerp(C.straw, 0.85 * k);
    out.lerp(C.worn, 0.55 * k * smooth(0.05, 0.4, vnoise(x * 0.06, z * 0.05) + 0.3 * smooth(-13505, -13525, z)));
    out.multiplyScalar(1 + 0.08 * vnoise(x * 0.5, z * 0.5) * k);
  }

  /* ---------- 2. What stands there ---------- */
  // A board with words on it, `wide` m, facing +z of its turn, its middle at (x, y, z)
  function board(api, words, x, y, z, turn, wide, ink, paper) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 128;
    const g = cv.getContext('2d');
    if (!g || !g.fillText) return; // (Node)
    g.fillStyle = paper;
    g.fillRect(0, 0, 512, 128);
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    words.forEach((line, i) => {
      g.font = `bold ${words.length > 1 ? 46 : 64}px Arial, sans-serif`;
      g.fillText(line, 256, (128 * (i + 1)) / (words.length + 1) + (i - (words.length - 1) / 2) * 8, 490);
    });
    const map = new THREE.CanvasTexture(cv);
    map.encoding = THREE.sRGBEncoding;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide / 4), new THREE.MeshLambertMaterial({ map }));
    m.position.set(x, y, z);
    m.rotation.y = turn;
    api.add(m, false, true);
  }
  // A pier: planks on posts 0.7 m over the water
  function pier(S, level, [x0, z0, x1, z1, wide]) {
    const long = Math.hypot(x1 - x0, z1 - z0),
      turn = Math.atan2(x1 - x0, z1 - z0);
    S.at((x0 + x1) / 2, level, (z0 + z1) / 2, turn);
    S.box([0, 0.62, 0], [wide, 0.16, long], 0x9a8468);
    for (let d = 2 - long / 2; d < long / 2; d += 6)
      for (const a of [-1, 1]) S.tube([(a * wide) / 2, -2, d], [(a * wide) / 2, 1.1, d], 0.1, 0.1, 0x5f4c39, 5);
  }
  // A hull: `long` m, its bow at +z; then what makes it a launch with a sun roof, a small open boat or a yacht with its sails down
  function boat(S, kind, long, hull, top) {
    const w = long * (kind === 'yacht' ? 0.3 : 0.34),
      h = 0.1 * long + 0.25,
      a = -long / 2,
      b = long * 0.15,
      c = long / 2;
    for (const s of [-1, 1]) {
      const p = (x, y, z) => [(s * x * w) / 2, y * h, z];
      S.quad(p(0.7, -0.3, a), p(0.7, -0.3, b), p(1, 1, b), p(0.92, 1, a), hull, s < 0 ? 1 : 0.9);
      S.tri(p(0.7, -0.3, b), p(0, 1.15, c), p(1, 1, b), hull, s < 0 ? 0.97 : 0.86);
      S.quad(p(0, 0.72, a), p(0.92, 0.72, a), p(0.97, 0.72, b), p(0, 0.72, b), 0xd9d2c2, 0.9);
      S.tri(p(0, 1, b), p(1, 1, b), p(0, 1.15, c), 0xe9e5da);
      S.tri(p(0.7, -0.3, a), p(0.92, 1, a), p(0, 1, a), hull, 0.8);
    }
    if (kind === 'launch') {
      for (const x of [-0.42, 0.42])
        for (const z of [-0.4, 0.1]) S.tube([x * w, h * 0.7, z * long], [x * w, h + 1.5, z * long], 0.03, 0.03, 0xe0ded8, 4, false);
      S.box([0, h + 1.55, -0.15 * long], [w * 1.02, 0.09, long * 0.62], top);
      for (const z of [-0.3, -0.12, 0.04]) S.box([0, h * 0.72 + 0.22, z * long], [w * 0.8, 0.3, 0.4], top);
    } else if (kind === 'yacht') {
      S.box([0, h + 0.15, -0.02 * long], [w * 0.55, 0.45, long * 0.34], 0xf1efe8);
      S.tube([0, h, 0.12 * long], [0, h + long * 1.15, 0.12 * long], 0.05, 0.035, 0xd6d8da, 5, false);
      S.tube([0, h + 1.1, 0.12 * long], [0, h + 1.05, -0.36 * long], 0.13, 0.1, top, 5, true); // (the sail, rolled on its boom)
      S.tube([0, h + long * 1.1, 0.12 * long], [0, h, 0.48 * long], 0.012, 0.012, 0x9a9ea2, 3, false);
    } else S.box([0, h * 0.8, -0.1 * long], [w * 0.8, 0.12, 0.35], top);
  }
  const HULLS = [0xf3f1ea, 0xf3f1ea, 0xe9e6dc, 0x24507c, 0xf3f1ea, 0x9c2f2a, 0xf0ead6, 0x2f6f63],
    TOPS = [0x2b4f7c, 0xe6e2d8, 0xe6e2d8, 0x2f5f56, 0x8f3a30, 0x3b4046];
  // Boats lie at anchor off Santa María, where the satellite sees them, with their bows into the west wind, and along the piers. None on the last 300 m of the way in to the field
  function boats(S, level, height) {
    const rand = U.makeRand(1947),
      some = list => list[(rand() * list.length) | 0],
      put = (x, z, turn, kind) => {
        if (height(x, z) > level - 0.9) return false; // (too shallow, or land)
        S.at(x, level, z, turn);
        boat(S, kind, kind === 'yacht' ? 6.5 + 3 * rand() : kind === 'launch' ? 6 + 2.5 * rand() : 4 + rand(), some(HULLS), some(TOPS));
        return true;
      };
    const into = (-75 * Math.PI) / 180; // the turn of a bow that looks to compass 285
    for (const [n, x0, x1, z0, z1] of [
      [SW.PHONE ? 22 : 44, -4150, -3985, -13600, -13330],
      [SW.PHONE ? 10 : 20, -4240, -4150, -13760, -13600],
      [SW.PHONE ? 12 : 26, -4420, -4260, -14060, -13880]
    ]) {
      const at = [];
      for (let tries = 0; at.length < n && tries < 40 * n; tries++) {
        const x = x0 + (x1 - x0) * rand(),
          z = z0 + (z1 - z0) * rand();
        if (at.some(([a, b]) => Math.hypot(a - x, b - z) < 15) || PIERS.some(p => BOWL.toLine([[p[0], p[1]], [p[2], p[3]]], x, z) < 9)) continue; // prettier-ignore
        if (put(x, z, into + 0.5 * (rand() - 0.5), rand() < 0.45 ? 'yacht' : 'launch')) at.push([x, z]);
      }
    }
    for (const [x0, z0, x1, z1, wide] of PIERS) {
      const long = Math.hypot(x1 - x0, z1 - z0),
        ux = (x1 - x0) / long,
        uz = (z1 - z0) / long;
      for (let d = 8; d < long - 2; d += 5.5)
        for (const s of [-1, 1]) {
          if (rand() < 0.3) continue;
          const off = s * (wide / 2 + 3.6);
          put(x0 + ux * d - uz * off, z0 + uz * d + ux * off, Math.atan2(uz * s, -ux * s), rand() < 0.8 ? 'launch' : 'open');
        }
    }
  }
  // The church: a white nave under a tiled roof along z, with a bell tower at its south end. (Its outline is real; no picture of it was at hand)
  function church(api, S, height) {
    const { x, z, w, d, rot } = CHURCH,
      y = height(x, z) - 0.5,
      cream = 0xe9dfc8,
      trim = 0xb06a45;
    api.chalets([{ x, z, w: w * 0.72, d, rot, y, h: 8.5, wood: false }], 0x7d4433);
    S.at(x - w * 0.16, y, z + d / 2 + 1.6, rot);
    S.box([0, 8, 0], [5, 16, 5], cream);
    S.box([0, 12.6, 0], [5.5, 0.35, 5.5], trim);
    S.box([0, 16.1, 0], [5.6, 0.4, 5.6], trim);
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      S.at(x - w * 0.16, y, z + d / 2 + 1.6, rot + a);
      S.box([0, 14.3, 2.53], [1.6, 2.5, 0.06], 0x2e2a28); // (the bells hang behind these)
    }
    S.tube([0, 16.3, 0], [0, 19.2, 0], 2.5, 0.25, trim, 8, true);
    S.tube([0, 19, 0], [0, 21, 0], 0.06, 0.06, 0x35322f, 4, false);
    S.box([0, 20.3, 0], [1, 0.12, 0.12], 0x35322f);
    api.addBox(x - w * 0.16, z + d / 2 + 1.6, 2.8, 2.8, y, y + 19, rot, 'building');
  }

  // The yellow lookout tower behind La Torre's launch, which gives the place its name (after a photo)
  function lookout(api, S, x, z) {
    const y = api.drawnH(x, z) - 0.3,
      yellow = 0xd9a514,
      tall = 11;
    S.at(x, y, z, 0.25);
    const leg = (a, b, h) => [a * (1.9 - 0.06 * h), h, b * (1.9 - 0.06 * h)],
      corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]]; // prettier-ignore
    corners.forEach(([a, b], i) => {
      const [c, d] = corners[(i + 1) % 4];
      S.tube(leg(a, b, 0), leg(a, b, tall), 0.11, 0.11, yellow, 5, false);
      for (let h = 0; h < 9; h += 3) {
        S.tube(leg(a, b, h), leg(c, d, h + 3), 0.05, 0.05, yellow, 4, false);
        S.tube(leg(a, b, h + 3), leg(c, d, h + 3), 0.06, 0.06, yellow, 4, false);
      }
    });
    S.box([0, 9, 0], [3.4, 0.16, 3.4], 0x6b5a3c);
    for (const s of [-1, 1]) {
      S.box([1.65 * s, 9.6, 0], [0.08, 1.1, 3.4], yellow);
      S.box([0, 9.6, 1.65 * s], [3.4, 1.1, 0.08], yellow);
    }
    S.box([0, tall + 0.2, 0], [3.8, 0.18, 3.8], yellow);
    api.addBox(x, z, 1.9, 1.9, y, y + tall + 0.4, 0.25, 'building');
  }

  function build(api, { height, level }) {
    const P = SW.rioProps,
      S = P.pile(),
      rand = U.makeRand(1779),
      { mat, windsock, targetRings } = SW.siteParts.builder(api),
      pole = mat(0xd8d6d0),
      put = (x, z, turn, size) => S.at(x, api.drawnH(x, z) - 0.03, z, turn, size),
      someone = (x, z, turn, poses = ['look', 'stand', 'hips', 'photo']) => {
        put(x, z, turn, 0.94 + 0.12 * rand());
        P.person(S, poses[(rand() * poses.length) | 0], P.anyone(rand, 'town'));
      };
    // The field. What stands on it stands at its north end, clear of the way in over the water
    targetRings([6, 4, 2], FIELD.x, height(FIELD.x, FIELD.z), FIELD.z);
    windsock(-3903, -13518, pole, 0.8);
    windsock(-3928, -13457, pole, 0.45); // (a small one at the south end, by the water)
    for (let i = 1; i < WALL.length; i++) {
      const [ax, az] = WALL[i - 1],
        [bx, bz] = WALL[i],
        long = Math.hypot(bx - ax, bz - az),
        turn = Math.atan2(bx - ax, bz - az),
        parts = Math.ceil(long / 6);
      for (let k = 0; k < parts; k++) {
        const t = (k + 0.5) / parts,
          x = ax + (bx - ax) * t + 1,
          z = az + (bz - az) * t,
          y = api.drawnH(x, z);
        S.at(x, y, z, turn);
        S.box([0, 0.5, 0], [0.25, 2.2, long / parts + 0.1], 0xd8cdb8);
        S.box([0, 1.65, 0], [0.34, 0.12, long / parts + 0.1], 0xa9573c);
        api.addBox(x, z, 0.3, long / parts / 2, y - 1, y + 1.6, turn, 'building');
      }
    }
    for (const [x, z, turn, sail] of [
      [-3941, -13521, 0.5, 5],
      [-3932, -13523, 0.2, 2],
      [-3911, -13524, -0.4, 0]
    ]) {
      // prettier-ignore
      put(x, z, turn);
      P.glider(S, P.SAILS[sail], P.SAILS[(sail + 3) % 6]);
      someone(x + 0.5, z + 2.9, turn + 3);
    }
    for (const [x, z, n] of [
      [-3925, -13527, 1],
      [-3923.6, -13527.5, 3],
      [-3922, -13527, 4]
    ]) {
      // prettier-ignore
      put(x, z, 1.5);
      P.bag(S, P.SAILS[n]);
    }
    for (const [x, z, turn] of [[-3927, -13520, 0.3], [-3926, -13521, -0.6], [-3918, -13530, 0.2], [-3908, -13515, -0.2], [-3907, -13514, -2], [-3945, -13527, 0.4], [-3900, -13535, 0]]) someone(x, z, turn); // prettier-ignore
    put(-3934, -13532, 0);
    BOWL.palapa(S, 3);
    for (const [x, z, turn, hex, shut] of [
      [-3897, -13548, 0.2, 0xe9e7e1, true],
      [-3892, -13556, 0.2, 0x8c2f28, false],
      [-3899, -13541, 0.2, 0x2f4d6e, true]
    ]) {
      // prettier-ignore
      put(x, z, turn);
      BOWL.car(S, hex, shut); // (the taxis up to the launches leave from here)
    }
    for (const p of PIERS) pier(S, level, p);
    boats(S, level, height);
    church(api, S, height);
    // The houses, all but the church
    const far = h => Math.hypot(h.x - FIELD.x, h.z - FIELD.z);
    BOWL.houses(
      api,
      height,
      HOMES.homes,
      0.86,
      h =>
        height(h.x, h.z) > level + 0.3 && Math.hypot(h.x - CHURCH.x, h.z - CHURCH.z) > 12 && (!SW.PHONE || far(h) < 500 || h.w * h.d > 90) // (a phone leaves the small ones in the town out)
    );
    // The school's board over its street side, which faces the lake
    const home = HOMES.homes.reduce((a, b) =>
      Math.hypot(a.x - SCHOOL.x, a.z - SCHOOL.z) < Math.hypot(b.x - SCHOOL.x, b.z - SCHOOL.z) ? a : b
    );
    {
      const halves = [home.w / 2, home.d / 2],
        turns = [0, 1, 2, 3].map(k => home.rot + (k * Math.PI) / 2),
        k = turns.map(t => Math.sin(t)).reduce((best, s, i, all) => (s < all[best] ? i : best), 0), // the side that looks most to the west
        out = halves[k % 2 ? 0 : 1] + 0.13 * home.w, // (at the edge of the eaves)
        t = turns[k];
      board(api, ['WILLS WING', 'FLIGHT SCHOOL'], home.x + Math.sin(t) * out, height(home.x, home.z) + 2.4 + 2.6 * (home.storeys - 1), home.z + Math.cos(t) * out, t, 6.5, '#ffffff', '#173a6b'); // prettier-ignore
    }
    board(api, ['ATERRIZAJE SANTA MARÍA'], -3906.5, api.drawnH(-3906, -13531) + 2.2, -13531, 0, 5, '#173a6b', '#f4f1e8');

    // La Torre: people wait above and beside the concrete, one small windsock
    const spot = (u, v) => [TORRE.x - u, TORRE.z - v]; // m down the run, m to the right of it
    for (const [u, v, turn] of [[-2, 8, -1.6], [-4, 9, -1.2], [-6, -8, -1.8], [-9, -3, -1.5], [-10, -1.6, 1]]) someone(...spot(u, v), turn); // prettier-ignore
    for (const [u, v, n] of [
      [-12, 6, 2],
      [-13, 7.4, 0]
    ]) {
      // prettier-ignore
      put(...spot(u, v), 0.3);
      P.bag(S, P.SAILS[n]);
    }
    windsock(...spot(9, 9), pole, 0.5);
    lookout(api, S, ...spot(-17, -11));
    api.add(S.mesh(), true, true);
  }
  SW.valleShore = { FIELD, TORRE, onField, clear, paint, hasHouses: HOMES.has, build, PIERS, SCHOOL };
})();
