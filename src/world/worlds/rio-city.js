/* Rio's city (docs/RIO.md, "The city"): its buildings as solid boxes at their real places, their shadows, its streets and the trees along them. The far
   town beyond them is painted on the ground (rio-ground.js, color()).
   Real: where each building stands, its size and the streets (rio-city-data.js). Mostly guessed: how high a building is (the data's header says from what).
   Free guesses: colours, windows, roofs, trees.

   The buildings come in squares of SQUARE m. Each square is drawn in three shapes at most (a block, a house with a tiled roof, a round tower), many at once,
   the largest first: the farther off a square is, the fewer of them are drawn (TINY), and out of the picture none. Windows, balconies and roofs
   are worked out in the shader and fade into an even tone with the distance, so that nothing flickers.
   Sunlight's own shadows reach only 130 m round the glider, so each building on level ground has one more shape, its shadow, lying on the street.
   Streets and trees of a square are made when the camera first comes near (SEEN), one square a frame.
   Every building is solid (addBox, kind 'building'); streets, shadows and trees are not.

   SW.rioCity.make(api, { height, keep, sand, coast, palm, sun }): height(x, z): the ground, m; keep(x, z, r): false where nothing may stand; sand, coast: as in
   rio-ground.js; palm(): a palm 1 m tall; sun: { az, elev } in degrees. Returns { n } (buildings that stand).
   To change: PAINT (colours), LOOK (windows), TINY and SEEN (how much is drawn), WIDER (phones).
   Uses: util/util.js, render/cloud-shade.js, world/worlds/rio-city-data.js, a world build's api, THREE. Used by: world/worlds/rio.js. */
(function () {
  'use strict';
  const U = SW.util,
    { hash, lin } = U,
    PHONE = SW.PHONE;
  const SQUARE = 1600, // m
    TINY = PHONE ? 1 / 700 : 1 / 1500, // a building that looks smaller than this (size over distance) is left out
    SEEN = PHONE ? { streets: 1800, trees: 800, shadows: 3000 } : { streets: 4200, trees: 1900, shadows: 9000 }, // m
    WIDER = PHONE ? 1.35 : 1.15, // the brick houses of a favela stand closer than their footprints say, and a phone has only some of them
    SINK = 2.5, // m: how deep a building stands in the ground under its lowest corner
    TREE_EVERY = PHONE ? 46 : 21, // m along a street
    PALM_EVERY = PHONE ? 40 : 19,
    GARDEN = PHONE ? { each: 2, most: 220 } : { each: 5, most: 1500 }, // trees round each house, and in a square
    CELL = 5, // m
    ROUND_TREES = 250, // m: to here a computer's trees have four times the faces
    KIND = { flat: 0, house: 1, brick: 2, round: 3, top: 4 }, // as in the data; top: the lift house on a tower's roof
    PAINT = {
      flat: [0xe9e4d8, 0xdcd3c0, 0xf1efe8, 0xcfc6b8, 0xd9c6ab, 0xbdb8b0, 0xbf9f86, 0xb4bcbe, 0xf1efe8, 0xe3dccb],
      house: [0xf1ece0, 0xe8dcc0, 0xe2c48f, 0xdfc0ae, 0xc8d2d2, 0xf4f1ea],
      brick: [0xc98764, 0xbd7855, 0xd39672, 0xc4825f, 0xcc8b66, 0xd09a78, 0xb5aca1, 0xc4bbaf, 0xa3bfc4, 0xe2c68a, 0xd59a8c, 0xeae3d5]
    },
    ROAD = 0x494a4b,
    SHADE = 0x66686b; // the ground in a building's shadow

  /* ---------- 1. Shapes, each 2 x 1 x 2 with its foot at 0 ---------- */
  function shape(faces) {
    const P = [],
      N = [],
      a = new THREE.Vector3(),
      b = new THREE.Vector3();
    for (const f of faces) {
      a.set(f[1][0] - f[0][0], f[1][1] - f[0][1], f[1][2] - f[0][2]);
      b.set(f[2][0] - f[0][0], f[2][1] - f[0][1], f[2][2] - f[0][2]);
      a.cross(b).normalize();
      for (let i = 1; i < f.length - 1; i++)
        for (const p of [f[0], f[i], f[i + 1]]) {
          P.push(...p);
          N.push(a.x, a.y, a.z);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    return g;
  }
  const walls = (pts, y) =>
      pts.map(([x, z], i) => {
        const [u, v] = pts[(i + 1) % pts.length];
        return [[x, 0, z], [u, 0, v], [u, y, v], [x, y, z]]; // prettier-ignore
      }),
    SQ = [[-1, 1], [1, 1], [1, -1], [-1, -1]], // prettier-ignore
    RING = Array.from({ length: 16 }, (_, i) => [Math.sin((i / 16) * 6.28319) * 1.06, Math.cos((i / 16) * 6.28319) * 1.06]),
    at = (pts, y) => pts.map(([x, z]) => [x, y, z]);
  const shapes = () => {
    const eave = at([[-1.1, 1.06], [1.1, 1.06], [1.1, -1.06], [-1.1, -1.06]], 0.72), // prettier-ignore
      r0 = [0, 1, 0.45],
      r1 = [0, 1, -0.45];
    return {
      block: shape([...walls(SQ, 1), at(SQ, 1)]),
      house: shape([
        ...walls(SQ, 0.74),
        [eave[0], eave[1], r0],
        [eave[1], eave[2], r1, r0],
        [eave[2], eave[3], r1],
        [eave[3], eave[0], r0, r1]
      ]),
      round: shape([...walls(RING, 1), at(RING, 1)])
    };
  };

  /* ---------- 2. Materials ---------- */
  /* vAt: the place on the building, m, y counted down from its top; vOut: which way the face looks, in the building's own frame; vWho: its own number (0..1) and
     its kind. px: how many metres one pixel covers there: details end where they get finer than that. */
  const LOOK = `
  vec3 c = diffuseColor.rgb; float kind = vWho.y, own = floor(vWho.x * 997.0 + 0.5) / 997.0, px = length(fwidth(vAt)) + 1e-4;
  if (vOut.y > 0.3) {
    if (kind > 0.5 && kind < 1.5) {
      float near = 1.0 - smoothstep(0.15, 0.7, px);
      c = mix(vec3(0.36, 0.125, 0.06), vec3(0.24, 0.1, 0.062), own) * (1.0 + near * 0.25 * (step(0.5, fract(vAt.x / 0.5)) - 0.5));
    } else {
      c = mix(vec3(0.25, 0.235, 0.215), vec3(0.42, 0.4, 0.37), own);
      if (kind > 1.5 && kind < 2.5) { c *= 0.85; float tank = length(vAt.xz - vec2(own - 0.5, fract(own * 7.0) - 0.5) * 2.0); c = mix(vec3(0.03, 0.15, 0.36), c, max(step(own, 0.65), smoothstep(0.75, 0.75 + px, tank))); }
    }
  } else {
    float along = abs(vOut.x) > 0.5 ? vAt.z : vAt.x, down = vAt.y - 0.9, level = down / 3.1, f = fract(level), ps = px / 3.1;
    float shown = step(0.0, down) * (kind > 3.5 ? 0.0 : 1.0), glass, wide = kind > 1.5 && kind < 2.5 ? 2.9 : 3.3;
    float u = fract(along / wide + own), pu = px / wide, fine = 1.0 - smoothstep(0.25, 0.9, ps);
    float band = smoothstep(0.1 - ps, 0.1 + ps, f) * (1.0 - smoothstep(0.58 - ps, 0.58 + ps, f));
    if (kind > 2.5 || (kind < 0.5 && own > 0.45)) { // balconies and window bands from corner to corner
      glass = mix(0.34, band * (0.72 + 0.28 * smoothstep(0.08, 0.08 + pu, u)), fine);
    } else {
      float hole = smoothstep(0.24 - pu, 0.24 + pu, u) * (1.0 - smoothstep(0.76 - pu, 0.76 + pu, u));
      glass = mix(0.2, band * hole, fine);
      if (kind > 0.5) glass *= mix(1.0, step(0.3, fract(sin(floor(along / wide + own) * 12.9 + floor(level) * 78.2 + own * 40.0) * 43758.5)), fine);
    }
    if (kind < 0.5) { // (every few windows a recessed strip from top to bottom: it still shows from far off)
      float strip = fract(along / (6.5 + 5.0 * own) + 0.5), pb = px / 8.0;
      glass = mix(glass, 0.8, 0.4 * smoothstep(0.34 - pb, 0.34 + pb, strip) * (1.0 - smoothstep(0.66 - pb, 0.66 + pb, strip)));
    }
    vec3 pane = mix(vec3(0.05, 0.065, 0.08), vec3(0.12, 0.17, 0.2), fract(own * 13.0));
    c = mix(c, pane, glass * shown * 0.88);
  }
  diffuseColor.rgb = c;`;
  let made = null;
  function materials() {
    if (made) return made;
    const town = new THREE.MeshLambertMaterial({ color: 0xffffff });
    town.onBeforeCompile = sh => {
      sh.vertexShader =
        'attribute vec2 who; varying vec3 vAt; varying vec3 vOut; varying vec2 vWho;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
  vOut = normal; vWho = who; vAt = vec3(position.x * length(instanceMatrix[0].xyz), (1.0 - position.y) * length(instanceMatrix[1].xyz), position.z * length(instanceMatrix[2].xyz));`
        );
      sh.fragmentShader =
        'varying vec3 vAt; varying vec3 vOut; varying vec2 vWho;\n' +
        sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n  { ${LOOK} }`);
    };
    town.customProgramCacheKey = () => 'rio-city';
    // What lies on the ground rises a little with the distance, where the ground under it is drawn from fewer points (uEye: see rio-beach.js)
    const uEye = { value: new THREE.Vector3() },
      lying = (m, k, key) => {
        m.onBeforeCompile = sh => {
          sh.uniforms.uEye = uEye;
          sh.vertexShader =
            'uniform vec3 uEye;\n' +
            sh.vertexShader.replace(
              '#include <project_vertex>',
              `vec4 lie = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    lie = instanceMatrix * lie;
  #endif
  lie.y += ${k} * distance(uEye, lie.xyz);
  vec4 mvPosition = viewMatrix * lie;
  gl_Position = projectionMatrix * mvPosition;`
            );
        };
        m.customProgramCacheKey = () => key;
        return m;
      };
    made = {
      town,
      uEye,
      road: lying(new THREE.MeshLambertMaterial({ color: lin(ROAD), side: THREE.DoubleSide }), '0.0022', 'rio-street'),
      shade: lying(new THREE.MeshBasicMaterial({ color: lin(SHADE), side: THREE.DoubleSide }), '0.0027', 'rio-shade'),
      leaf: new THREE.MeshLambertMaterial({ vertexColors: true }),
      palm: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
    };
    SW.cloudShade.add(made.town);
    for (const m of [made.town, made.road, made.shade, made.leaf, made.palm]) m.swKeep = true; // (Ultra and Max leave them as they are: render/ultra/surface.js)
    return made;
  }
  // A street tree 1 m tall: a lumpy crown over a short trunk
  function tree(fine) {
    const g = new THREE.IcosahedronGeometry(1, fine).toNonIndexed(),
      p = g.attributes.position,
      N = Array.from(g.attributes.normal.array),
      P = [],
      C = [],
      dark = lin(0x2f5024),
      light = lin(0x5c8433);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        r = 1 + 0.16 * Math.sin(x * 5 + y * 3) * Math.cos(z * 4 - y * 2);
      P.push(x * r * 0.5, 0.66 + y * r * 0.36, z * r * 0.5);
      const k = U.clamp(0.5 + 0.5 * y, 0, 1);
      C.push(U.lerp(dark.r, light.r, k), U.lerp(dark.g, light.g, k), U.lerp(dark.b, light.b, k));
    }
    // (the normals stay those of the ball, so that the crown looks round)
    const bark = lin(0x6b5a48),
      foot = [[0.045, 0], [-0.03, 0.04], [-0.03, -0.04]]; // prettier-ignore
    for (const [[ax, az], [bx, bz]] of [
      [foot[0], foot[1]],
      [foot[1], foot[2]],
      [foot[2], foot[0]]
    ]) {
      // prettier-ignore
      P.push(bx, -0.05, bz, ax, -0.05, az, 0, 0.6, 0);
      for (let k = 0; k < 3; k++) {
        N.push((ax + bx) * 15, 0, (az + bz) * 15);
        C.push(bark.r, bark.g, bark.b);
      }
    }
    const out = new THREE.BufferGeometry();
    for (const [name, v] of Object.entries({ position: P, normal: N, color: C }))
      out.setAttribute(name, new THREE.Float32BufferAttribute(v, 3));
    return out;
  }

  /* ---------- 3. The buildings ---------- */
  function read(D, o) {
    const out = [],
      n = PHONE ? D.first : D.n;
    for (let i = 0; i < n; i++) {
      const x = D.x0 + D.x[i] * D.unit,
        z = D.z0 + D.z[i] * D.unit,
        kind = D.kind[i],
        k = kind === KIND.brick ? WIDER : 1,
        hw = Math.max(D.wide[i] / 4, 1.5) * k,
        hl = Math.max(D.long[i] / 2, 1.5) * k;
      if (!o.keep(x, z, Math.hypot(hw, hl))) continue;
      const rot = (D.turn[i] / 64) * Math.PI,
        c = Math.cos(rot),
        s = Math.sin(rot),
        y = o.height(x, z);
      let low = y;
      for (const [u, v] of SQ) low = Math.min(low, o.height(x + u * hw * c + v * hl * s, z - u * hw * s + v * hl * c));
      out.push({ x, z, y, low: low - SINK, top: y + D.tall[i] / 2, hw, hl, rot, kind, own: hash(D.x[i], D.z[i]) });
    }
    return out;
  }
  function make(api, o) {
    const M = materials(),
      S = shapes(),
      list = read(SW.rioCityData, o),
      squares = new Map(),
      square = (x, z) => {
        const key = Math.floor(x / SQUARE) + ',' + Math.floor(z / SQUARE);
        if (!squares.has(key)) squares.set(key, { block: [], house: [], round: [], shade: [], streets: [], drawn: [], x: (Math.floor(x / SQUARE) + 0.5) * SQUARE, z: (Math.floor(z / SQUARE) + 0.5) * SQUARE }); // prettier-ignore
        return squares.get(key);
      };
    const az = (o.sun.az * Math.PI) / 180,
      cast = 1 / Math.tan((o.sun.elev * Math.PI) / 180), // m of shadow for each m of height
      sx = -Math.sin(az) * cast,
      sz = Math.cos(az) * cast;
    for (const b of list) {
      const q = square(b.x, b.z),
        tall = b.top - b.y;
      b.size = Math.max(Math.sqrt(b.hw * b.hl) * 2, tall);
      (b.kind === KIND.house ? q.house : b.kind === KIND.round ? q.round : q.block).push(b);
      api.addBox(b.x, b.z, b.hw, b.hl, b.low, b.top, b.rot, 'building');
      if (b.kind === KIND.flat && tall > 20 && b.hw > 4)
        q.block.push({ ...b, low: b.top, top: b.top + 2.6 + 1.5 * b.own, hw: b.hw * 0.42, hl: b.hl * 0.34, kind: KIND.top, size: b.hw });
      // (a shadow lies flat, so only where the ground is level as far as it reaches)
      if (tall > (PHONE ? 14 : 5) && b.kind !== KIND.brick) {
        const end = o.height(b.x + sx * tall, b.z + sz * tall);
        if (Math.abs(end - b.y) < 0.05 * tall * cast + 0.4 && b.y - b.low - SINK < 1.2 && o.coast(b.x + sx * tall, b.z + sz * tall) > 12)
          q.shade.push({ ...b, tall, end });
      }
    }
    const put = new THREE.Matrix4(),
      turn = new THREE.Quaternion(),
      spot = new THREE.Vector3(),
      big = new THREE.Vector3(),
      up = new THREE.Vector3(0, 1, 0),
      tint = new THREE.Color(),
      paint = Object.fromEntries(Object.entries(PAINT).map(([k, v]) => [k, v.map(lin)]));
    // (one shape for a whole square: the same points, but a boundary of its own, by which three.js leaves out what is not in the picture)
    const many = (g, material, items, ball, q, limit, receive) => {
      const own = new THREE.BufferGeometry();
      Object.assign(own.attributes, g.attributes);
      own.boundingSphere = ball;
      const mesh = new THREE.InstancedMesh(own, material, items.length);
      mesh.userData.ownColours = true;
      mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
      api.add(mesh, false, receive);
      q.drawn.push({ mesh, sizes: items.map(b => b.size), limit });
      return mesh;
    };
    const ballOf = (items, more) => {
      const box = new THREE.Box3();
      for (const b of items) box.expandByPoint(spot.set(b.x, b.y, b.z));
      const ball = box.getBoundingSphere(new THREE.Sphere());
      ball.radius += more;
      return ball;
    };
    const build = streets(api, o, square, M, many, ballOf);
    for (const q of squares.values()) {
      for (const k of ['block', 'house', 'round']) {
        const items = q[k].sort((a, b) => b.size - a.size);
        if (!items.length) continue;
        const mesh = many(S[k], M.town, items, ballOf(items, 130), q, 1e9, true),
          who = new Float32Array(items.length * 2);
        q.drawn[q.drawn.length - 1].solid = true;
        items.forEach((b, i) => {
          turn.setFromAxisAngle(up, b.rot);
          mesh.setMatrixAt(i, put.compose(spot.set(b.x, b.low, b.z), turn, big.set(b.hw, b.top - b.low, b.hl)));
          const P = b.kind === KIND.brick ? paint.brick : b.kind === KIND.house ? paint.house : paint.flat;
          mesh.setColorAt(i, tint.copy(P[Math.floor(b.own * 7919) % P.length]).multiplyScalar(0.84 + 0.16 * ((b.own * 31) % 1)));
          who[2 * i] = b.own;
          who[2 * i + 1] = b.kind;
        });
        mesh.geometry.setAttribute('who', new THREE.InstancedBufferAttribute(who, 2));
      }
      if (q.shade.length) {
        const items = q.shade.sort((a, b) => b.size - a.size),
          mesh = many(shadow(), M.shade, items, ballOf(items, 130), q, SEEN.shadows, false);
        items.forEach((b, i) => {
          const c = Math.cos(b.rot),
            s = Math.sin(b.rot);
          // (the box laid down: its own upward way is the way of the shadow on the ground)
          put.set(b.hw * c, sx * b.tall, b.hl * s, b.x, 0, b.end - b.y, 0, b.y + 0.35, -b.hw * s, sz * b.tall, b.hl * c, b.z, 0, 0, 0, 1);
          mesh.setMatrixAt(i, put);
        });
      }
      // (what the gardens' trees go round: see build())
      q.homes = q.block.concat(q.house, q.round).filter(b => b.kind < KIND.top && b.kind !== KIND.brick);
      q.build = () => build(q);
      q.block = q.house = q.round = q.shade = null;
    }
    // What is drawn of each square
    const eye = M.uEye.value,
      away = q => Math.hypot(Math.max(0, Math.abs(q.x - eye.x) - SQUARE / 2), Math.max(0, Math.abs(q.z - eye.z) - SQUARE / 2)), // m to its nearest edge
      ball = new THREE.Sphere(new THREE.Vector3(), SQUARE * 0.8);
    // (at the start of a flight, all that the first picture shows)
    api.onView(view => {
      for (const q of squares.values()) {
        if (!q.build || away(q) > SEEN.streets) continue;
        ball.center.set(q.x, 100, q.z);
        if (!view.intersectsSphere(ball)) continue;
        q.build();
        q.build = null;
      }
    });
    api.onUpdate(() => {
      api.camera.getWorldPosition(eye);
      const ultra = SW.ultra && SW.ultra.on;
      M.leaf.color.setScalar(ultra ? 0.36 : 1);
      M.palm.color.setScalar(ultra ? 0.5 : 1); // (Ultra and Max light their own woods darker)
      let mayBuild = true; // (one square's streets a frame, before they come into sight)
      for (const q of squares.values()) {
        const far = away(q);
        if (q.build && mayBuild && far < SEEN.streets + 500) {
          q.build();
          q.build = null;
          mayBuild = false;
        }
        for (const d of q.drawn) {
          d.mesh.visible = far < d.limit;
          if (d.near) d.mesh.geometry = far < ROUND_TREES ? d.near : d.far;
          if (d.solid) d.mesh.castShadow = far < 200;
          if (!d.sizes) continue;
          let a = 0,
            b = d.sizes.length;
          const least = far * TINY;
          while (a < b) {
            const m = (a + b) >> 1;
            if (d.sizes[m] >= least) a = m + 1;
            else b = m;
          }
          d.mesh.count = a;
          if (!a) d.mesh.visible = false;
        }
      }
    });
    return { n: list.length };
  }
  // The shadow of a box: its roof laid on the ground and the four bands from there to its foot, all looking up
  let laid = null;
  const shadow = () => {
    if (laid) return laid;
    laid = shape([...walls(SQ, 1), at(SQ, 1)]);
    return laid;
  };

  /* ---------- 4. Streets and their trees ---------- */
  function streets(api, o, square, M, many, ballOf) {
    const D = SW.rioCityData,
      L = D.streets,
      X = i => D.x0 + L.x[i] * D.unit,
      Z = i => D.z0 + L.z[i] * D.unit;
    let w = 0;
    for (let i = 0; i < L.n; i++) {
      if (L.width[i]) {
        w = L.width[i];
        continue;
      }
      if (PHONE && w < 9 && Math.hypot(X(i) - 1500, Z(i) - 900) > 1900) continue; // (a phone draws the small streets in São Conrado only)
      const q = square((X(i - 1) + X(i)) / 2, (Z(i - 1) + Z(i)) / 2);
      q.streets.push([X(i - 1), Z(i - 1), X(i), Z(i), w]);
    }
    const crown = tree(0),
      round = PHONE ? null : tree(1), // (close by, on a computer)
      palm = o.palm();
    function build(q) {
      const P = [],
        I = [],
        trees = [],
        palms = [],
        taken = new Set(), // cells of CELL m with a house or a street
        cell = (x, z) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL),
        take = (x, z, ux, uz, hw, hl) => {
          for (let a = -hw; a < hw + CELL; a += CELL * 0.8)
            for (let b = -hl; b < hl + CELL; b += CELL * 0.8) {
              const u = Math.min(a, hw),
                v = Math.min(b, hl);
              taken.add(cell(x + u * uz + v * ux, z - u * ux + v * uz));
            }
        };
      for (const [ax, az, bx, bz, wide] of q.streets) {
        const long = Math.hypot(bx - ax, bz - az),
          n = Math.max(1, Math.ceil(long / 22)),
          tx = (bx - ax) / long,
          tz = (bz - az) / long,
          r = wide / 2;
        take((ax + bx) / 2, (az + bz) / 2, tx, tz, r, long / 2);
        let before = -1;
        for (let k = 0; k <= n; k++) {
          // (a little longer than it is, so that two pieces meet in a corner)
          const s = (k / n) * (long + r) - r / 2,
            x = ax + tx * s,
            z = az + tz * s;
          if (o.coast(x, z) < 6 || !o.keep(x, z, r)) {
            before = -1;
            continue;
          }
          const i = P.length / 3;
          for (const e of [-1, 1]) P.push(x - tz * r * e, o.height(x - tz * r * e, z + tx * r * e) + 0.22, z + tx * r * e);
          if (before >= 0) I.push(before, before + 1, i, before + 1, i + 1, i);
          before = i;
        }
        const sea = o.sand((ax + bx) / 2, (az + bz) / 2) > -54;
        if (wide > 14 && !sea) continue; // (a motorway has none)
        const every = sea ? PALM_EVERY : TREE_EVERY;
        for (let s = every * hash(Math.round(ax), Math.round(az)); s < long; s += every)
          for (const e of [-1, 1]) {
            const x = ax + tx * s - tz * (r + 1.6) * e,
              z = az + tz * s + tx * (r + 1.6) * e,
              h = hash(Math.round(x * 2), Math.round(z * 2));
            if ((!sea && h > 0.62) || o.coast(x, z) < 8 || o.sand(x, z) > -2 || !o.keep(x, z, 3)) continue;
            const y = o.height(x, z),
              tall = sea ? 9 + 5 * h : 5.5 + 9 * h;
            (sea ? palms : trees).push({ x, y, z, tall, h, size: tall * 3 });
          }
      }
      // Gardens: trees round the houses, where neither a house nor a street is
      for (const b of q.homes) take(b.x, b.z, Math.sin(b.rot), Math.cos(b.rot), b.hw, b.hl);
      const each = Math.min(GARDEN.each, GARDEN.most / Math.max(1, q.homes.length));
      for (const b of q.homes)
        for (let k = 0; k < GARDEN.each; k++) {
          const h = hash(Math.round(b.x * 2) + 31 * k, Math.round(b.z * 2)),
            a = 6.283 * hash(Math.round(b.z * 2) + 17 * k, Math.round(b.x * 2)),
            r = Math.hypot(b.hw, b.hl) + 2 + 14 * h,
            x = b.x + r * Math.sin(a),
            z = b.z + r * Math.cos(a);
          if (k + h > each || taken.has(cell(x, z)) || o.coast(x, z) < 8 || o.sand(x, z) > -4 || !o.keep(x, z, 3)) continue;
          taken.add(cell(x, z));
          const tall = 5 + 9 * ((h * 13) % 1);
          trees.push({ x, y: o.height(x, z), z, tall, h, size: tall });
        }
      if (I.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        g.setIndex(I);
        g.computeVertexNormals();
        const mesh = new THREE.Mesh(g, M.road);
        mesh.userData.ownColours = true;
        api.add(mesh, false, true);
        q.drawn.push({ mesh, limit: SEEN.streets });
      }
      const one = new THREE.Object3D();
      for (const [items, g, m] of [
        [trees, crown, M.leaf],
        [palms, palm, M.palm]
      ]) {
        // prettier-ignore
        if (!items.length) continue;
        const mesh = many(g, m, items, ballOf(items, 20), q, SEEN.trees, true);
        const d = q.drawn[q.drawn.length - 1];
        d.sizes = null;
        if (g === crown && round) {
          d.far = mesh.geometry;
          d.near = new THREE.BufferGeometry();
          Object.assign(d.near.attributes, round.attributes);
          d.near.boundingSphere = d.far.boundingSphere;
        }
        items.forEach((t, i) => {
          one.position.set(t.x, t.y - 0.1, t.z);
          one.rotation.y = t.h * 44;
          one.scale.set(t.tall, t.tall, t.tall);
          one.updateMatrix();
          mesh.setMatrixAt(i, one.matrix);
        });
      }
      q.streets = q.homes = null;
    }
    return build;
  }
  SW.rioCity = { make, KIND };
})();
