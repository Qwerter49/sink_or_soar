/* The beach of São Conrado (docs/RIO.md, "The beach"): what stands on and behind the sand where the gliders land. The sand and its height are the
   ground's (rio-ground.js), the surf is the sea's (rio-sea.js).
   Real: the line of the promenade (the edge of the sand, OpenStreetMap), the place of the free flight club behind the west end of the beach, and that
   hang gliders land there. Guesses: every size and look, and where the palms, sunshades, kiosks, nets and people are. The
   pavement in black and white waves is the city's own pattern; whether São Conrado's walk has it was not checked.
   LZ: the landing spot on the sand in front of the club. FREE: nothing stands nearer to it than this, m.
   make(api, { height, sand, coast }): builds it. Uses: util/util.js, world/worlds/site-parts.js, a world build's api, THREE. Used by: world/worlds/rio.js. */
(function () {
  'use strict';
  const U = SW.util;
  const LZ = { x: 706, z: 1487, r: 62 }, // m: the middle of the open sand; r: to the edge of the landing field
    CLUB = { x: 646, z: 1418 },
    FREE = 120, // m
    // The edge between the sand and the promenade, from the rocks in the west to the east end: x, z
    EDGE = SW.siteParts.points(
      '463,1547 510,1510 573,1494 674,1460 708,1452 787,1428 852,1405 987,1368 1064,1349 1165,1328 1285,1313 1465,1293 1650,1271 1745,1259 1864,1243 2017,1226 2177,1206 2341,1205 2451,1197 2520,1188'
    ),
    WALK = { w: 8, off: 4.5, hex: 0xa9a498 }, // the promenade: its width and how far its middle lies behind the sand, m
    WALL = 0xeee3cc, // the sea wall under its edge
    ROAD = { w: 13, off: 16, hex: 0x55555a }, // the avenue behind it
    PALMS = { every: 15, off: [8.6, 24] }, // m: one each side of the avenue
    // How many: sunshades with their chairs, towels and people; people who walk by the water; surfers; volleyball nets; kiosks are one every KIOSK m
    COUNT = SW.PHONE ? { camps: 60, walkers: 14, surfers: 6, nets: 2 } : { camps: 170, walkers: 44, surfers: 16, nets: 5 },
    KIOSK = 210, // m
    BRIGHT = [0xe2483d, 0xf2b632, 0x2c8fc9, 0xf4f1e8, 0xd94f8a, 0xe8743b, 0xf4f1e8, 0x0f8f8a],
    SEA = Math.atan2(0.172, 0.985); // the turn of a thing that looks out to sea, about south

  // Points every `step` m along EDGE, `off` m behind the sand: { x, z, nx, nz } with n across the line, out to the sea
  function behind(off, step) {
    const out = [];
    for (let i = 0, rest = 0; i < EDGE.length - 1; i++) {
      const [ax, az] = EDGE[i],
        [bx, bz] = EDGE[i + 1],
        l = Math.hypot(bx - ax, bz - az),
        tx = (bx - ax) / l,
        tz = (bz - az) / l;
      for (; rest < l; rest += step) out.push({ x: ax + tx * rest + tz * off, z: az + tz * rest - tx * off, nx: -tz, nz: tx });
      rest -= l;
    }
    // (the corners of the line rounded: each point goes to the middle of its neighbours)
    for (let turn = 0; turn < 3; turn++)
      for (let i = 1; i < out.length - 1; i++) {
        out[i].x = (out[i - 1].x + 2 * out[i].x + out[i + 1].x) / 4;
        out[i].z = (out[i - 1].z + 2 * out[i].z + out[i + 1].z) / 4;
      }
    return out;
  }
  // One coconut palm, 1 m tall: a leaning trunk and a crown of hanging fronds, as one mesh with colours
  function palm() {
    const P = [],
      C = [],
      trunk = U.lin(0x8a7760),
      green = [U.lin(0x4f7a35), U.lin(0x6d9440)],
      tri = (a, b, c, k, s = 1) => {
        for (const v of [a, b, c]) {
          P.push(...v);
          C.push(k.r * s, k.g * s, k.b * s);
        }
      };
    const ring = (y, r, x) => [0, 1, 2, 3, 4].map(i => [x + r * Math.cos(i * 1.2566), y, r * Math.sin(i * 1.2566)]),
      rows = [ring(-0.05, 0.024, 0), ring(0.4, 0.016, 0.03), ring(0.9, 0.013, 0.1)];
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 5; i++) {
        const k = (i + 1) % 5;
        tri(rows[j][i], rows[j + 1][i], rows[j][k], trunk);
        tri(rows[j][k], rows[j + 1][i], rows[j + 1][k], trunk);
      }
    for (let f = 0; f < 13; f++) {
      const way = f * 2.4,
        cx = Math.cos(way),
        sz = Math.sin(way),
        lift = 0.1 + 0.13 * ((f * 7) % 5) * 0.25,
        col = green[f % 2],
        spine = t => [0.1 + cx * 0.36 * t, 0.9 + lift * Math.sin(t * 2.2) - 0.26 * t * t, sz * 0.36 * t],
        side = (t, s) => {
          const [x, y, z] = spine(t),
            w = 0.055 * Math.sin(Math.min(1, t * 1.15 + 0.12) * 3.0) * s;
          return [x - sz * w, y - Math.abs(w) * 0.7, z + cx * w];
        };
      for (let i = 0; i < 4; i++)
        for (const s of [-1, 1]) {
          tri(spine(i / 4), spine((i + 1) / 4), side(i / 4, s), col, s > 0 ? 1 : 0.8);
          tri(side(i / 4, s), spine((i + 1) / 4), side((i + 1) / 4, s), col, s > 0 ? 1 : 0.8);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.computeVertexNormals();
    return g;
  }
  function make(api, { height, sand, coast }) {
    const { lin, add, addBox, gridH } = api,
      { mat, road, kit, windsock, targetRings } = SW.siteParts.builder(api),
      rand = U.makeRand(1947);
    // The promenade and the avenue. They rise a little with the distance, where the ground under them is drawn from fewer points
    // waves: Rio's pavement of black and white stone in waves, which run along the beach. From afar it greys
    // (uEye: the camera's place. three.js does not tell a Lambert material where the camera is, and with its own cameraPosition, which stays 0,0,0, they hung 4 to 6 m up in the air)
    const uEye = { value: new THREE.Vector3() };
    api.onUpdate(() => api.camera.getWorldPosition(uEye.value));
    const flat = (hex, waves) => {
      const m = new THREE.MeshLambertMaterial({ color: lin(hex), side: THREE.DoubleSide });
      m.onBeforeCompile = sh => {
        sh.uniforms.uEye = uEye;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vWalk; uniform vec3 uEye;')
          .replace(
            '#include <begin_vertex>',
            'vec3 transformed = position; vWalk = position; transformed.y += 0.0025 * distance(uEye, position);'
          );
        if (waves)
          sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vWalk; uniform vec3 uEye;')
            .replace(
              'vec4 diffuseColor = vec4( diffuse, opacity );',
              `float wu = dot(vWalk.xz, vec2(0.985, -0.172)), wv = dot(vWalk.xz, vec2(0.172, 0.985)), wFar = distance(uEye, vWalk);
             float wSoft = mix(0.08, 1.0, smoothstep(30.0, 320.0, wFar)), wInk = smoothstep(-wSoft, wSoft, sin(6.2832 * (wv / 1.9 + 0.32 * sin(wu * 1.45))));
             vec4 diffuseColor = vec4(mix(vec3(0.03), vec3(0.74, 0.73, 0.68), mix(wInk, 0.55, smoothstep(220.0, 650.0, wFar))), opacity);`
            );
      };
      m.customProgramCacheKey = () => (waves ? 'rio-walk-waves' : 'rio-walk');
      return m;
    };
    const level = lift => (p, ax, az, bx, bz) => {
      const y = Math.max(height(ax, az), height(p.x, p.z), height(bx, bz)) + lift; // (level across, over the highest ground under it)
      return [y, y];
    };
    road(behind(ROAD.off, 8), ROAD.w, flat(ROAD.hex), level(0.1));
    const walk = behind(WALK.off, 8),
      walkY = level(0.16);
    road(walk, WALK.w, flat(WALK.hex, true), walkY);
    // The sea wall: the town lies 3 to 4 m over the sand, and the promenade's edge stands free over it
    const wall = [],
      foot = walk.map(p => {
        const x = p.x + (p.nx * WALK.w) / 2,
          z = p.z + (p.nz * WALK.w) / 2,
          y = walkY(p, x, z, p.x - (p.nx * WALK.w) / 2, p.z - (p.nz * WALK.w) / 2)[0];
        return [x, y - 0.02, z, Math.min(y, height(x, z)) - 1.2];
      });
    for (let i = 0; i < foot.length - 1; i++) {
      const [ax, ay, az, al] = foot[i],
        [bx, top, bz, bl] = foot[i + 1];
      wall.push(ax, ay, az, ax, al, az, bx, top, bz, bx, top, bz, ax, al, az, bx, bl, bz);
    }
    const wallShape = new THREE.BufferGeometry();
    wallShape.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3));
    wallShape.computeVertexNormals();
    add(new THREE.Mesh(wallShape, flat(WALL)), false, true);
    // Palms
    const spots = [];
    for (const off of PALMS.off)
      for (const p of behind(off, PALMS.every)) {
        const x = p.x + 3 * rand() - 1.5,
          z = p.z + 2 * rand() - 1;
        if (Math.hypot(x - LZ.x, z - LZ.z) < 75 || Math.hypot(x - CLUB.x, z - CLUB.z) < 16) continue; // (the way in over the avenue stays open)
        spots.push([x, height(x, z), z, 9 + 5 * rand(), rand() * 6.283]);
      }
    const palms = new THREE.InstancedMesh(
        palm(),
        new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
        spots.length
      ),
      one = new THREE.Object3D();
    spots.forEach(([x, y, z, tall, turn], i) => {
      one.position.set(x, y, z);
      one.rotation.set(0, turn, 0);
      one.scale.setScalar(tall);
      one.updateMatrix();
      palms.setMatrixAt(i, one.matrix);
      addBox(x + 0.05 * tall * Math.cos(turn), z - 0.05 * tall * Math.sin(turn), 0.8, 0.8, y, y + tall, 0, 'palm');
    });
    palms.frustumCulled = false;
    add(palms, true, true);
    /* Life on the sand (rio-props.js), all one mesh: sunshades in loose groups with chairs, towels and people, walkers by the water, surfers, volleyball,
       kiosks on the sand's edge, and the pilots' gliders by the club. Nothing nearer to the landing spot than FREE, but the club's own corner. */
    const R = SW.rioProps,
      S = R.pile(),
      pick = list => list[(rand() * list.length) | 0],
      clearOfField = (x, z) => Math.hypot(x - LZ.x, z - LZ.z) >= FREE,
      // (x, z) of a point lx to the right of and lz in front of a thing at x, z that is turned by `turn`
      by = (x, z, turn, lx, lz) => [x + lx * Math.cos(turn) + lz * Math.sin(turn), z - lx * Math.sin(turn) + lz * Math.cos(turn)],
      set = (x, z, turn, size = 1, lift = 0) => S.at(x, height(x, z) - 0.03 + lift, z, turn, size),
      someone = (x, z, turn, poses, kind = 'beach') => {
        set(x, z, turn, 0.92 + 0.14 * rand());
        R.person(S, pick(poses), R.anyone(rand, kind));
      };
    for (let k = 0, n = 0; k < 9000 && n < COUNT.camps; k++) {
      const x = 480 + 2000 * rand(),
        z = 1180 + 420 * rand();
      if (sand(x, z) < 7 || coast(x, z) < 19 || !clearOfField(x, z) || U.vnoise(x * 0.02, 5) < 0.1 - 0.5 * rand()) continue;
      const turn = SEA + 0.8 * (rand() - 0.5),
        hex = pick(BRIGHT);
      S.at(x, height(x, z) - 0.05, z, 6.283 * rand(), 1, 0.12 * rand());
      R.shade(S, hex, rand() < 0.5 ? 0xf4f1e8 : hex);
      for (let i = 0, chairs = (rand() * 3) | 0; i < chairs; i++) {
        const [cx, cz] = by(x, z, turn, (i ? 0.9 : -0.9) + 0.3 * rand(), 0.5 + 0.5 * rand());
        set(cx, cz, turn + 0.4 * (rand() - 0.5));
        R.chair(S, pick(BRIGHT));
        if (rand() < 0.7) R.person(S, 'chair', R.anyone(rand, 'beach'));
      }
      if (rand() < 0.75) {
        const [tx, tz] = by(x, z, turn, 2 * (rand() - 0.5), 2.1 + rand());
        set(tx, tz, turn + 0.5 * (rand() - 0.5));
        R.towel(S, pick(BRIGHT));
        if (rand() < 0.65) R.person(S, rand() < 0.7 ? 'lie' : 'sit', R.anyone(rand, 'beach'));
      }
      if (rand() < 0.35) someone(...by(x, z, turn, 2.4 * (rand() - 0.5), -1.5 - rand()), 6.283 * rand(), ['stand', 'hips', 'look']);
      n++;
    }
    for (let k = 0, n = 0; k < 40000 && n < COUNT.walkers; k++) {
      const x = 480 + 2000 * rand(),
        z = 1180 + 420 * rand(),
        w = coast(x, z);
      if (w < 4 || w > 13 || sand(x, z) < -12 || Math.hypot(x - LZ.x, z - LZ.z) < 40) continue;
      const way = SEA + (rand() < 0.5 ? 1.5708 : -1.5708) + 0.3 * (rand() - 0.5);
      someone(x, z, way, ['walk', 'walk', 'walk', 'stand', 'look']);
      if (rand() < 0.4) someone(x + 0.7, z + 0.25, way, ['walk']); // (two together)
      n++;
    }
    for (let k = 0, n = 0; k < 40000 && n < COUNT.surfers; k++) {
      const x = 480 + 2000 * rand(),
        z = 1250 + 450 * rand(),
        w = coast(x, z);
      if (w > -30 || w < -95 || sand(x, z) < -130) continue;
      const riding = w > -60 && rand() < 0.45,
        turn = riding ? SEA + Math.PI + 0.9 * (rand() - 0.5) : SEA + 0.5 * (rand() - 0.5);
      S.at(x, riding ? 0.12 : -0.02, z, turn, 1, riding ? -0.08 : 0);
      R.board(S, pick(BRIGHT));
      S.at(x, riding ? 0.16 : 0.02, z, riding ? turn + 1.5708 : turn, 1);
      R.person(S, riding ? 'surf' : 'astride', { ...R.anyone(rand, 'beach'), top: rand() < 0.6 ? 0x16181c : 0 });
      n++;
    }
    for (let k = 0, n = 0; k < 9000 && n < COUNT.nets; k++) {
      const x = 560 + 1850 * rand(),
        z = 1180 + 420 * rand();
      if (sand(x, z) < 17 || coast(x, z) < 26 || !clearOfField(x, z)) continue;
      const turn = SEA + 1.5708; // (the net stands across the beach, the courts lie along it)
      set(x, z, turn);
      R.net(S);
      for (const [lx, lz] of [[-2.2, 2.6], [2, 5.8], [-1.6, -3.4], [2.4, -6.2]]) someone(...by(x, z, turn, lx, lz), turn + (lz > 0 ? Math.PI : 0), ['wave', 'surf', 'wide', 'stand']); // prettier-ignore
      n++;
    }
    for (const p of behind(-6.5, KIOSK)) {
      if (Math.hypot(p.x - LZ.x, p.z - LZ.z) < FREE || Math.hypot(p.x - CLUB.x, p.z - CLUB.z) < 45 || sand(p.x, p.z) < 3) continue;
      const turn = Math.atan2(p.nx, p.nz),
        y = height(p.x, p.z);
      S.at(p.x, y - 0.05, p.z, turn);
      R.kiosk(S, pick([0x2c8fc9, 0xe2483d, 0x0f8f8a, 0xf2b632]));
      addBox(p.x, p.z, 3.8, 3.1, y - 1, y + 3, turn, 'kiosk');
      for (const lx of [-3.6, 0, 3.6]) {
        const spot = by(p.x, p.z, turn, lx, lx ? 5.6 : 6.4);
        S.at(spot[0], height(...spot) - 0.03, spot[1], 0);
        R.shade(S, pick(BRIGHT), 0xf4f1e8, 1.5);
        for (const side of [-1, 1])
          if (rand() < 0.7) {
            set(...by(p.x, p.z, turn, lx + side * 0.95, lx ? 5.6 : 6.4), turn - side * 1.5708);
            R.chair(S, 0xf4f1e8);
            R.person(S, 'chair', R.anyone(rand, 'beach'));
          }
      }
      for (const lx of [-1.1, 0.4, 1.3])
        if (rand() < 0.7) someone(...by(p.x, p.z, turn, lx, 2.2 + 0.4 * rand()), turn + Math.PI, ['stand', 'hips'], 'town');
    }
    // By the club: gliders that have landed, one set up, bags, and pilots who watch the landing field
    const toField = Math.atan2(LZ.x - CLUB.x, LZ.z - CLUB.z);
    [
      [9, 17, 0.4],
      [-7, 21, -0.5],
      [22, 12, 1.1]
    ].forEach(([ex, ez, turn], i) => {
      // prettier-ignore
      set(CLUB.x + ex, CLUB.z + ez, toField + turn);
      R.glider(S, R.SAILS[(i * 2) % 7], R.SAILS[(i * 2 + 3) % 7]);
      someone(CLUB.x + ex + 2.6, CLUB.z + ez + 1.2, toField + 0.5 * (rand() - 0.5), ['hips', 'stand', 'look'], 'town');
    });
    for (const [ex, ez, turn] of [
      [-1, 12, 1.2],
      [15, 8, 0.2]
    ]) {
      // prettier-ignore
      set(CLUB.x + ex, CLUB.z + ez, toField + turn);
      R.bag(S, pick(R.SAILS));
    }
    for (let i = 0; i < 6; i++)
      someone(
        CLUB.x + 2 + 14 * rand(),
        CLUB.z + 24 + 5 * rand(),
        toField + 0.6 * (rand() - 0.5),
        ['stand', 'hips', 'look', 'photo', 'sit'],
        i % 2 ? 'town' : 'beach'
      );
    add(S.mesh(), true, true);
    // The club: a low white house with a blue roof and an open front toward the field
    const K = kit(),
      y = gridH(CLUB.x, CLUB.z);
    K.at(CLUB.x, y, CLUB.z, 0.33);
    K.box(18, 4, 8, 0xeeeae0, 0, 1.6, 0);
    K.box(20, 0.35, 11, 0x2f6ea5, 0, 3.8, 0.8);
    K.box(12, 2.4, 0.2, 0x4b5960, 0, 1.3, 4);
    for (const px of [-9, -3, 3, 9]) K.box(0.25, 3.7, 0.25, 0xd8d4c8, px, 1.8, 5.9);
    K.done();
    addBox(CLUB.x, CLUB.z, 20, 11, y - 1, y + 4, 0.33, 'flying club');
    windsock(LZ.x - 52, LZ.z + 4, mat(0xd8d6d0));
    targetRings([12, 8, 4], LZ.x, height(LZ.x, LZ.z), LZ.z);
  }
  SW.rioBeach = { make, LZ, CLUB, EDGE, behind, palm };
})();
