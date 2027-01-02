/* What people built on the Dolomites map (docs/DOLOMITES.md, "The towns"), and its waterfalls: houses and churches, roads with their bridges, and the cable cars, chair
   lifts and drag lifts. Real: where each house stands and how large it is, the lines of the roads, lifts and bridges, and where the waterfalls are
   (OpenStreetMap, dolomites-town-data.js). Made up: the colours, the windows, the towers' shapes, the pylons' heights, and the height of each fall (the ground's
   own cliff under its point).

   Everything is cut into squares, so that only what is in the picture is drawn, and far off only what is large enough to be seen.

   SW.townsOf(D, near): the same for any map's houses, roads, lifts and falls, D being data like SW.dolomitesTownData (made maps: made-site.js).
     near: how far off houses, roads and lifts are still drawn, as a share of SEEN (1 unless given). It returns
     clear(x, z)          0 where a house stands .. 1 (no woods among the houses)
     make(api, { height, keep, walls, roofs }) builds it all (walls, roofs: lists of colours, optional); height(x, z): the drawn ground, m; keep(x, z): false where nothing may stand (the launches, the fields); cars(x, z), optional: false where no cabin or chair may hang (a race's line). Returns the numbers of what was built
   Uses: util/util.js, THREE. Used by: world/worlds/dolomites.js, made-site.js. */
SW.townsOf = function (D, near) {
  'use strict';
  const U = SW.util,
    { hash, clamp } = U,
    PHONE = SW.PHONE,
    SQUARE = 1500, // m
    SEEN = PHONE
      ? { houses: 7000, detail: 250, shade: 100, roads: 3500, lanes: 1800, lifts: 4000, falls: 7000 }
      : { houses: 16000, detail: 700, shade: 300, roads: 9000, lanes: 4500, lifts: 9000, falls: 14000 }; // m
  for (const k of ['houses', 'roads', 'lanes', 'lifts']) SEEN[k] *= near || 1;
  const TINY = 1 / 900, // a house smaller than this share of its distance is not drawn
    CELL = 16; // m: of the grid that says where houses stand

  const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)),
    shorts = s => new Int16Array(bytes(s).buffer),
    AT = shorts(D.at),
    REST = bytes(D.rest),
    N = PHONE ? D.first : D.n;

  /* ---------- 1. Where the houses stand ---------- */
  let yards = null;
  const cell = (x, z) => Math.floor(x / CELL) * 8192 + Math.floor(z / CELL);
  function clear(x, z) {
    if (!yards) {
      yards = new Set();
      for (let i = 0; i < D.n; i++)
        for (let a = -CELL; a <= CELL; a += CELL)
          for (let b = -CELL; b <= CELL; b += CELL) yards.add(cell(AT[2 * i] + a, AT[2 * i + 1] + b));
    }
    return yards.has(cell(x, z)) ? 0 : 1;
  }

  /* ---------- 2. The shapes of a house ---------- */
  // A geometry of flat faces from quads and triangles, each [a, b, c(, d)] counter-clockwise seen from outside, with a grey of 0..1 for each face
  function faces(list) {
    const P = [],
      C = [];
    for (const [pts, k = 1] of list)
      for (const i of pts.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) {
        P.push(...pts[i]);
        C.push(k, k, k);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.computeVertexNormals();
    return g;
  }
  // The walls: 1 x 1 x 1 on the ground; with storeys, rows of windows on all four sides
  function walls(storeys) {
    const out = [],
      a = 0.5;
    const side = [(u, y, o) => [u, y, a + o], (u, y, o) => [a + o, y, -u], (u, y, o) => [-u, y, -a - o], (u, y, o) => [-a - o, y, u]];
    for (const p of side) {
      out.push([[p(-a, 0, 0), p(a, 0, 0), p(a, 1, 0), p(-a, 1, 0)]]);
      for (let s = 0; s < storeys; s++)
        for (const u of [-0.27, 0, 0.27]) {
          const y = (s + 0.3) / storeys,
            t = (s + 0.72) / storeys;
          out.push([[p(u - 0.07, y, 0.012), p(u + 0.07, y, 0.012), p(u + 0.07, t, 0.012), p(u - 0.07, t, 0.012)], 0.22]);
        }
    }
    return faces(out);
  }
  // A pitched roof 1 high over the 1 x 1 walls, its ridge along z, with eaves all round
  function roof() {
    const x = 0.62,
      z = 0.56;
    return faces([
      [[[x, -0.04, z], [x, -0.04, -z], [0, 1, -z], [0, 1, z]]],
      [[[-x, -0.04, -z], [-x, -0.04, z], [0, 1, z], [0, 1, -z]], 0.86],
      [[[-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 0.82, 0.5]], 1.5], // (the gables, lighter: they are wall)
      [[[0.5, 0, -0.5], [-0.5, 0, -0.5], [0, 0.82, -0.5]], 1.5]
    ]); // prettier-ignore
  }
  // A pointed spire on a square of 1 x 1, 1 high
  function spire() {
    const a = 0.5,
      top = [0, 1, 0],
      c = [[-a, 0, a], [a, 0, a], [a, 0, -a], [-a, 0, -a]]; // prettier-ignore
    return faces(c.map((p, i) => [[p, c[(i + 1) % 4], top], i % 2 ? 0.85 : 1]));
  }

  const WALLS = [0xe9e2d2, 0xf1ece0, 0xe4d3ae, 0xdcbfa0, 0xefe6cf, 0xd9dcd2, 0xe6c98f, 0xf3efe6],
    WOOD = [0x7a5233, 0x8a6442, 0x66452c],
    ROOFS = [0x7e3f2e, 0x8f4a34, 0x4d4745, 0x5d5550, 0x6f3a2a, 0x474b4e];

  /* ---------- 3. Materials that stay on the drawn ground ---------- */
  // Far off the ground is drawn coarsely and can rise over a road: what lies on it is lifted by `k` m for each m of distance
  function lying(material, k, key, uEye) {
    material.onBeforeCompile = sh => {
      sh.uniforms.uEye = uEye;
      sh.vertexShader =
        'uniform vec3 uEye;\n' +
        sh.vertexShader.replace(
          '#include <project_vertex>',
          `vec4 lie = modelMatrix * vec4(transformed, 1.0);
  lie.y += ${k} * distance(uEye, lie.xyz);
  vec4 mvPosition = viewMatrix * lie;
  gl_Position = projectionMatrix * mvPosition;`
        );
    };
    material.customProgramCacheKey = () => key;
    return material;
  }

  let made = null; // kept between builds: the shapes and the materials
  function kit() {
    if (made) return made;
    const lambert = more => new THREE.MeshLambertMaterial({ side: THREE.FrontSide, ...more }),
      uEye = { value: new THREE.Vector3() };
    made = {
      uEye,
      plain: walls(0),
      near: [1, 2, 3, 4].map(walls),
      roof: roof(),
      spire: spire(),
      house: lambert({ vertexColors: true }),
      road: lying(lambert({ color: U.lin(0x5b5c5e), side: THREE.DoubleSide }), '0.003', 'dolomites-road', uEye),
      steel: lambert({ color: U.lin(0x9aa0a4) }),
      cable: new THREE.LineBasicMaterial({ color: U.lin(0x303236) }),
      car: lambert({ color: U.lin(0xb23a30) }),
      box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    };
    for (const m of [made.house, made.road, made.steel, made.car]) {
      m.swKeep = true; // (Ultra and Max leave them as they are: render/ultra/surface.js)
      if (m !== made.road) SW.cloudShade.add(m);
    }
    return made;
  }

  /* ---------- 4. Building it ---------- */
  function make(api, o) {
    const K = kit(),
      H = o.height,
      squares = new Map(),
      square = (x, z) => {
        const i = Math.floor(x / SQUARE),
          j = Math.floor(z / SQUARE),
          key = i * 1000 + j;
        if (!squares.has(key))
          squares.set(key, {
            x: (i + 0.5) * SQUARE,
            z: (j + 0.5) * SQUARE,
            y: H((i + 0.5) * SQUARE, (j + 0.5) * SQUARE),
            homes: [],
            roads: [],
            drawn: [],
            build: true
          });
        return squares.get(key);
      };

    // The houses: where each stands, and solid to the glider
    let churches = 0;
    for (let i = 0; i < N; i++) {
      const x = AT[2 * i],
        z = AT[2 * i + 1],
        w = REST[4 * i] / 2,
        d = REST[4 * i + 1] / 2,
        rot = (REST[4 * i + 2] * Math.PI) / 180,
        kind = REST[4 * i + 3] >> 4,
        storeys = REST[4 * i + 3] & 15,
        c = Math.cos(rot),
        s = Math.sin(rot),
        y = H(x, z);
      let low = y,
        high = y;
      for (const [u, v] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1]
      ]) {
        // prettier-ignore
        const at = H(x + (u * w * c + v * d * s) / 2, z + (-u * w * s + v * d * c) / 2);
        low = Math.min(low, at);
        high = Math.max(high, at);
      }
      if (high - low > 10 || !o.keep(x, z)) continue; // (on a wall: the map's ground is not that exact)
      const wall = kind === 1 ? 9 : kind === 2 ? 4.5 : kind === 3 ? 2.6 : 0.6 + 2.8 * storeys,
        h = {
          x,
          z,
          w,
          d,
          rot,
          kind,
          y: low - 0.4,
          h: wall + high - low + 0.4,
          rise: w * (kind === 4 ? 0.14 : 0.3),
          size: Math.sqrt(w * d),
          own: hash(x, z)
        };
      square(x, z).homes.push(h);
      api.addBox(x, z, w * 0.55, d * 0.55, h.y, h.y + h.h + h.rise, rot, 'building');
      if (kind === 1 || kind === 2) churches++;
    }

    // The roads: every piece of a line into the square of its middle
    const R = shorts(D.roads);
    let roads = 0;
    for (let i = 0; i < R.length;) {
      const n = R[i++],
        v = R[i++] & 0xffff,
        wide = (v & 255) / 2,
        bridge = v >> 8,
        pts = [];
      for (let k = 0; k < n; k++, i += 2) pts.push([R[i], R[i + 1]]);
      roads++;
      let along = 0;
      const total = pts.reduce((sum, p, k) => (k ? sum + Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) : 0), 0),
        y0 = H(...pts[0]),
        y1 = H(...pts[n - 1]);
      for (let k = 1; k < n; k++) {
        const [ax, az] = pts[k - 1],
          [bx, bz] = pts[k],
          long = Math.hypot(bx - ax, bz - az);
        if (!long) continue;
        const q = square((ax + bx) / 2, (az + bz) / 2);
        q.roads.push({
          ax,
          az,
          bx,
          bz,
          long,
          wide,
          deck: bridge ? [y0 + ((y1 - y0) * along) / total, y0 + ((y1 - y0) * (along + long)) / total] : null
        });
        along += long;
      }
    }

    const m4 = new THREE.Matrix4(),
      turn = new THREE.Quaternion(),
      spot = new THREE.Vector3(),
      big = new THREE.Vector3(),
      up = new THREE.Vector3(0, 1, 0),
      tint = new THREE.Color();
    // Many of one shape in a square: its own boundary, by which three.js leaves out what is not in the picture
    function many(q, shape, list, place, limit) {
      const own = new THREE.BufferGeometry();
      Object.assign(own.attributes, shape.attributes);
      own.boundingSphere = new THREE.Sphere(new THREE.Vector3(q.x, q.y, q.z), SQUARE + 900);
      const mesh = new THREE.InstancedMesh(own, K.house, list.length);
      mesh.userData.ownColours = true;
      list.forEach((h, i) => {
        const [x, y, z, sx, sy, sz, hex] = place(h);
        turn.setFromAxisAngle(up, h.rot);
        mesh.setMatrixAt(i, m4.compose(spot.set(x, y, z), turn, big.set(sx, sy, sz)));
        mesh.setColorAt(i, tint.copy(U.lin(hex)));
      });
      api.add(mesh, false, true);
      const d = { mesh, sizes: list.map(h => h.size), limit };
      q.drawn.push(d);
      return d;
    }
    const pick = (list, own) => list[Math.floor(own * 7919) % list.length];
    function houses(q) {
      q.homes.sort((a, b) => b.size - a.size);
      const body = many(
        q,
        K.plain,
        q.homes,
        h => [h.x, h.y, h.z, h.w, h.h, h.d, h.kind === 3 ? pick(WOOD, h.own) : h.kind === 1 ? 0xefe8d8 : pick(o.walls || WALLS, h.own)],
        SEEN.houses
      );
      many(q, K.roof, q.homes, h => [h.x, h.y + h.h, h.z, h.w, h.rise, h.d, pick(o.roofs || ROOFS, (h.own * 13) % 1)], SEEN.houses);
      body.solid = true;
      // Close by, the walls have windows: one mesh for each number of storeys
      const rows = [1, 2, 3, 4].map(s => q.homes.filter(h => h.kind !== 3 && clamp(Math.round((h.h - 1) / 2.8), 1, 4) === s));
      rows.forEach((list, s) => {
        if (!list.length) return;
        const d = many(
          q,
          K.near[s],
          list,
          h => [h.x, h.y, h.z, h.w + 0.06, h.h - 0.02, h.d + 0.06, h.kind === 1 ? 0xefe8d8 : pick(o.walls || WALLS, h.own)],
          SEEN.detail
        );
        d.sizes = null;
      });
      // Churches and chapels: a tower with a pointed roof at one end
      const towers = q.homes.filter(h => h.kind === 1 || h.kind === 2);
      if (towers.length) {
        const where = h => {
          const t = h.kind === 1 ? clamp(h.w * 0.4, 3.5, 6) : 1.8,
            far = h.d / 2 - (h.kind === 1 ? t * 0.2 : t),
            tall = h.kind === 1 ? clamp(h.d, 20, 34) : h.h + 3;
          return { t, tall, x: h.x + Math.sin(h.rot) * far, z: h.z + Math.cos(h.rot) * far, y: h.kind === 1 ? h.y : h.y + h.h };
        };
        many(q, K.plain, towers, h => { const a = where(h); return [a.x, a.y, a.z, a.t, h.kind === 1 ? a.tall : 3.4, a.t, 0xece4d4]; }, SEEN.houses).sizes = null; // prettier-ignore
        many(q, K.spire, towers, h => { const a = where(h); return [a.x, a.y + (h.kind === 1 ? a.tall : 3.4), a.z, a.t * 1.15, a.t * (h.kind === 1 ? 2.2 : 1.6), a.t * 1.15, h.own < 0.5 ? 0x54676a : 0x7b3e2e]; }, SEEN.houses).sizes = null; // prettier-ignore
        for (const h of towers) {
          if (h.kind !== 1) continue;
          const a = where(h);
          api.addBox(a.x, a.z, a.t / 2, a.t / 2, a.y, a.y + a.tall + a.t, h.rot, 'building');
        }
      }
    }
    // A square's roads as one ribbon for the wide ones and one for the lanes
    function ribbons(q) {
      for (const [list, limit] of [
        [q.roads.filter(r => r.wide >= 6), SEEN.roads],
        [q.roads.filter(r => r.wide < 6), SEEN.lanes]
      ]) {
        if (!list.length) continue;
        const P = [],
          I = [];
        for (const r of list) {
          const n = Math.max(1, Math.ceil(r.long / 7)),
            tx = (r.bx - r.ax) / r.long,
            tz = (r.bz - r.az) / r.long,
            half = r.wide / 2;
          for (let k = 0; k <= n; k++) {
            // (a little longer than it is, so that two pieces meet in a corner)
            const s = (k / n) * (r.long + half) - half / 2,
              x = r.ax + tx * s,
              z = r.az + tz * s,
              i = P.length / 3;
            for (const e of [-1, 1]) {
              const px = x - tz * half * e,
                pz = z + tx * half * e,
                y = r.deck ? Math.max(H(px, pz), r.deck[0] + (r.deck[1] - r.deck[0]) * (k / n)) : H(px, pz);
              P.push(px, y + 0.7, pz);
            }
            if (k) I.push(i - 2, i - 1, i, i - 1, i + 1, i);
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        g.setIndex(I);
        // (all up: a ribbon on a slope is lit as the level road it is)
        g.setAttribute(
          'normal',
          new THREE.Float32BufferAttribute(
            P.map((_, i) => (i % 3 === 1 ? 1 : 0)),
            3
          )
        );
        const mesh = new THREE.Mesh(g, K.road);
        mesh.userData.ownColours = true;
        api.add(mesh, false, true);
        q.drawn.push({ mesh, limit });
      }
    }
    const build = q => {
      if (q.homes.length) houses(q);
      if (q.roads.length) ribbons(q);
      q.build = false;
    };

    const lifts = makeLifts(api, K, H, o.keep, o.cars || (() => true)),
      falls = makeFalls(api, K, H);

    const eye = K.uEye.value,
      away = q => Math.hypot(Math.max(0, Math.abs(q.x - eye.x) - SQUARE / 2), Math.max(0, Math.abs(q.z - eye.z) - SQUARE / 2)), // m to its nearest edge
      reach = q => (q.homes.length ? SEEN.houses : SEEN.roads);
    // (at the start of a flight, all that the first picture shows)
    api.onView(view => {
      const ball = new THREE.Sphere(new THREE.Vector3(), SQUARE);
      eye.setFromMatrixPosition(api.camera.matrixWorld);
      for (const q of squares.values()) {
        ball.center.set(q.x, q.y, q.z);
        if (q.build && away(q) < reach(q) && view.intersectsSphere(ball)) build(q);
      }
    });
    api.onUpdate(() => {
      api.camera.getWorldPosition(eye);
      let mayBuild = true; // (one square a frame, before it comes into sight)
      for (const q of squares.values()) {
        const far = away(q);
        if (q.build && mayBuild && far < reach(q) + 500) {
          build(q);
          mayBuild = false;
        }
        for (const d of q.drawn) {
          d.mesh.visible = far < d.limit;
          if (d.solid) d.mesh.castShadow = far < SEEN.shade;
          if (!d.sizes) continue;
          // (the largest come first: how many of them are large enough to see from here)
          let a = 0,
            b = d.sizes.length;
          const least = far * TINY * 4;
          while (a < b) {
            const m = (a + b) >> 1;
            if (d.sizes[m] >= least) a = m + 1;
            else b = m;
          }
          d.mesh.count = a;
          if (!a) d.mesh.visible = false;
        }
      }
      for (const list of [lifts, falls.shown]) for (const d of list) d.mesh.visible = Math.hypot(d.x - eye.x, d.z - eye.z) < d.limit;
      falls.flow();
    });
    return { houses: N, churches, roads, lifts: lifts.n, falls: falls.n };
  }

  /* ---------- 5. The lifts ---------- */
  const LIFT = [
    { tall: 24, wide: 1.1, cars: 260, car: [2.6, 2.8, 3.4] }, // cable car or gondola
    { tall: 11, wide: 0.6, cars: 40, car: [1.9, 0.9, 0.7] }, // chair lift
    { tall: 7, wide: 0.4, cars: 0 } // drag lift
  ];
  // Pylons (solid), the two cables with their cars or chairs (not solid: a wire cannot be seen in time), and a house at each end
  function makeLifts(api, K, H, may, carAt) {
    const L = shorts(D.lifts),
      out = [],
      m4 = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      spot = new THREE.Vector3(),
      big = new THREE.Vector3(),
      up = new THREE.Vector3(0, 1, 0);
    let n = 0;
    for (let i = 0; i < L.length;) {
      const count = L[i++],
        T = LIFT[L[i++]],
        pts = [];
      for (let k = 0; k < count; k++, i += 2) {
        const x = L[i],
          z = L[i + 1];
        if (!pts.length || k === count - 1 || Math.hypot(x - pts[pts.length - 1].x, z - pts[pts.length - 1].z) > 25)
          pts.push({ x, z, y: H(x, z) });
      }
      n++;
      const posts = [],
        boxes = [],
        wire = [],
        cars = [];
      let run = 0;
      for (let k = 0; k < pts.length; k++) {
        const p = pts[k],
          next = pts[k + 1],
          prev = pts[k - 1],
          a = prev || p,
          b = next || p,
          rot = Math.atan2(b.x - a.x, b.z - a.z),
          end = !prev || !next;
        p.top = p.y + (end ? 5 : T.tall);
        p.rot = rot;
        if (end) {
          if (may(p.x, p.z)) {
            boxes.push([p.x, p.y - 2, p.z, 8, 7.5, 12, rot]);
            api.addBox(p.x, p.z, 4, 6, p.y - 2, p.y + 5.5, rot, 'building');
          }
        } else {
          posts.push([p.x, p.y - 2, p.z, T.wide, T.tall + 2, T.wide, rot], [p.x, p.top - 0.3, p.z, 5.5, 0.5, 0.6, rot]);
          if (may(p.x, p.z)) api.addBox(p.x, p.z, T.wide, T.wide, p.y - 2, p.top, rot, 'building');
        }
      }
      for (let k = 1; k < pts.length; k++) {
        const a = pts[k - 1],
          b = pts[k],
          long = Math.hypot(b.x - a.x, b.z - a.z),
          parts = Math.max(1, Math.round(long / 60));
        for (const e of [-2.5, 2.5]) {
          const at = t => {
            const rot = Math.atan2(b.x - a.x, b.z - a.z),
              y = a.top + (b.top - a.top) * t - 4 * t * (1 - t) * Math.min(8, long / 60); // (it sags)
            return [
              a.x + (b.x - a.x) * t + Math.cos(rot) * e,
              Math.max(y, H(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) + 4),
              a.z + (b.z - a.z) * t - Math.sin(rot) * e,
              rot
            ];
          };
          for (let s = 0; s < parts; s++) wire.push(...at(s / parts).slice(0, 3), ...at((s + 1) / parts).slice(0, 3));
          if (!T.cars) continue;
          for (let s = T.cars - ((run + (e > 0 ? T.cars / 2 : 0)) % T.cars); s < long; s += T.cars) {
            const [x, y, z, rot] = at(s / long);
            if (carAt(x, z)) cars.push([x, y - T.car[1] - 1.2, z, T.car[2], T.car[1], T.car[0], rot]);
          }
        }
        run += long;
      }
      const mid = pts[pts.length >> 1],
        span = Math.max(...pts.map(p => Math.hypot(p.x - mid.x, p.z - mid.z))),
        keep = mesh => {
          api.add(mesh, false, true);
          out.push({ mesh, x: mid.x, z: mid.z, limit: SEEN.lifts + span });
          mesh.userData.ownColours = true;
        };
      for (const [list, material] of [
        [posts, K.steel],
        [boxes, K.steel],
        [cars, K.car]
      ]) {
        // prettier-ignore
        if (!list.length) continue;
        const mesh = new THREE.InstancedMesh(K.box, material, list.length);
        list.forEach(([x, y, z, sx, sy, sz, rot], k) => {
          q.setFromAxisAngle(up, rot);
          mesh.setMatrixAt(k, m4.compose(spot.set(x, y, z), q, big.set(sx, sy, sz)));
        });
        mesh.frustumCulled = false; // (few in each, and three.js r128 does not know where instances stand)
        keep(mesh);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
      keep(new THREE.LineSegments(g, K.cable));
    }
    out.n = n;
    return out;
  }

  /* ---------- 6. The waterfalls ---------- */
  // Down the steepest way from (x, z), in steps of 4 m: the longest run that falls faster than it goes forward
  function drop(H, x, z) {
    const slope = (x, z) => [(H(x + 3, z) - H(x - 3, z)) / 6, (H(x, z + 3) - H(x, z - 3)) / 6];
    for (let k = 0; k < 20; k++) {
      // (up the stream first: the map's point may lie at the foot)
      const [gx, gz] = slope(x, z),
        g = Math.hypot(gx, gz);
      if (g < 0.05) break;
      x += (4 * gx) / g;
      z += (4 * gz) / g;
    }
    let best = [],
      run = [];
    for (let k = 0; k < 60; k++) {
      const [gx, gz] = slope(x, z),
        g = Math.hypot(gx, gz) || 1e-6,
        p = [x, H(x, z), z];
      if (g > 0.9) run.push(p);
      else run = [];
      if (run.length > best.length) best = run.slice();
      x -= (4 * gx) / g;
      z -= (4 * gz) / g;
    }
    return best.length > 2 && best[0][1] - best[best.length - 1][1] > 14 ? best : null;
  }
  // The water: white threads that run down
  function water() {
    const cv = document.createElement('canvas');
    cv.width = 64;
    cv.height = 256;
    const g = cv.getContext('2d');
    if (g && g.fillRect) {
      const rand = U.makeRand(58);
      for (let i = 0; i < 420; i++) {
        const x = 6 + rand() * 52;
        g.fillStyle = `rgba(244,250,255,${(0.55 + 0.45 * rand()) * (1 - Math.abs(x - 32) / 40)})`;
        const y = rand() * 256,
          h = 14 + rand() * 60;
        g.fillRect(x, y, 1.5 + 3 * rand(), h);
        g.fillRect(x, y - 256, 3, h);
      }
    }
    const map = new THREE.CanvasTexture(cv);
    map.wrapT = map.wrapS = THREE.RepeatWrapping;
    map.encoding = THREE.sRGBEncoding;
    return map;
  }
  function makeFalls(api, K, H) {
    if (!K.water) {
      K.map = water();
      K.water = lying(
        new THREE.MeshBasicMaterial({ map: K.map, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
        '0.004',
        'dolomites-fall',
        K.uEye
      );
      K.water.swKeep = true;
    }
    const F = shorts(D.falls),
      shown = [];
    for (let i = 0; i < F.length; i += 2) {
      const path = drop(H, F[i], F[i + 1]);
      if (!path) continue;
      const P = [],
        V = [],
        I = [];
      let down = 0;
      path.forEach(([x, y, z], k) => {
        const a = path[Math.max(0, k - 1)],
          b = path[Math.min(path.length - 1, k + 1)],
          tx = b[0] - a[0],
          tz = b[2] - a[2],
          t = Math.hypot(tx, tz) || 1,
          half = 3 + (4 * k) / path.length; // (it spreads as it falls)
        if (k) down += Math.hypot(x - path[k - 1][0], y - path[k - 1][1], z - path[k - 1][2]);
        for (const e of [-1, 1]) {
          P.push(x - (tz / t) * half * e, y + 2.4, z + (tx / t) * half * e);
          V.push(e < 0 ? 0 : 1, -down / 26);
        }
        if (k) I.push(2 * k - 2, 2 * k - 1, 2 * k, 2 * k - 1, 2 * k + 1, 2 * k);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(V, 2));
      g.setIndex(I);
      const mesh = new THREE.Mesh(g, K.water);
      mesh.userData.ownColours = true;
      mesh.name = 'waterfall';
      api.add(mesh, false, false);
      shown.push({ mesh, x: F[i], z: F[i + 1], limit: SEEN.falls, drop: path[0][1] - path[path.length - 1][1] });
    }
    const t0 = Date.now();
    return {
      shown,
      n: shown.length,
      flow: () => (K.map.offset.y = (((Date.now() - t0) / 1000) * 0.9) % 1)
    };
  }

  return { clear, make };
};
