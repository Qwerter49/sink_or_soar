/* The beach of São Conrado (docs/RIO.md, "The beach"): what stands on and behind the sand where the gliders land. The sand and its height are the
   ground's (rio-ground.js), the surf is the sea's (rio-sea.js).
   Real: the line of the promenade (the edge of the sand, OpenStreetMap), the place of the free flight club behind the west end of the beach, and that
   hang gliders land there. Guesses: every size and look, and where the single palms and sunshades stand.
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
    WALK = { w: 7, off: 4, hex: 0xa9a498 }, // the promenade: its width and how far its middle lies behind the sand, m
    ROAD = { w: 13, off: 16, hex: 0x55555a }, // the avenue behind it
    PALMS = { every: 15, off: [8.6, 24] }, // m: one each side of the avenue
    SHADES = SW.PHONE ? 70 : 190, // sunshades on the sand
    // (no green among them: Max takes green shapes for bushes)
    BRIGHT = [0xe2483d, 0xf2b632, 0x2c8fc9, 0xf4f1e8, 0xd94f8a, 0xe8743b, 0xf4f1e8];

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
    const flat = hex => {
      const m = new THREE.MeshLambertMaterial({ color: lin(hex), side: THREE.DoubleSide });
      m.onBeforeCompile = sh => {
        sh.vertexShader = sh.vertexShader.replace(
          '#include <begin_vertex>',
          'vec3 transformed = position; transformed.y += 0.0025 * distance(cameraPosition, position);'
        );
      };
      m.customProgramCacheKey = () => 'rio-walk';
      return m;
    };
    const level = lift => (p, ax, az, bx, bz) => {
      const y = Math.max(height(ax, az), height(p.x, p.z), height(bx, bz)) + lift; // (level across, over the highest ground under it)
      return [y, y];
    };
    road(behind(ROAD.off, 8), ROAD.w, flat(ROAD.hex), level(0.1));
    road(behind(WALK.off, 8), WALK.w, flat(WALK.hex), level(0.16));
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
    // Sunshades on the sand, in loose groups, none near the landing spot
    // (one mesh with the colours in its points: Max paints every sunshade white when each has its colour from setColorAt)
    const top = new THREE.ConeGeometry(1.25, 0.55, 8, 1, true).translate(0, 2.1, 0).toNonIndexed(),
      pole = new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5, 1, true).translate(0, 1.1, 0).toNonIndexed(),
      P = [],
      C = [],
      v = new THREE.Vector3(),
      c = new THREE.Color();
    const put = (g, hex) => {
      c.copy(lin(hex));
      for (let i = 0; i < g.attributes.position.count; i++) {
        v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(one.matrix);
        P.push(v.x, v.y, v.z);
        C.push(c.r, c.g, c.b);
      }
    };
    for (let k = 0, n = 0; k < 6000 && n < SHADES; k++) {
      const x = 480 + 2000 * rand(),
        z = 1180 + 420 * rand(),
        s = sand(x, z),
        w = coast(x, z);
      if (s < 7 || w < 16 || Math.hypot(x - LZ.x, z - LZ.z) < FREE || U.vnoise(x * 0.02, 5) < 0.1 - 0.5 * rand()) continue;
      one.position.set(x, height(x, z) - 0.05, z);
      one.rotation.set(0.12 * rand(), 6.283 * rand(), 0);
      one.scale.setScalar(1);
      one.updateMatrix();
      put(top, BRIGHT[(rand() * BRIGHT.length) | 0]);
      put(pole, 0xe8e6e0);
      n++;
    }
    const shades = new THREE.BufferGeometry();
    shades.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    shades.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    shades.computeVertexNormals();
    add(new THREE.Mesh(shades, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), true, true);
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
  SW.rioBeach = { make, LZ, CLUB, EDGE, behind };
})();
