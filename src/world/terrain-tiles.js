/* Streamed terrain tiles.
   A world that sets world.tiles gets its middle and far terrain as a quadtree of square tiles instead of two big fixed meshes: fine tiles
   (40 m cells) round the camera, each level out twice the cell size. Every tile has the same 32 x 32 cells, so one index buffer serves them
   all; skirts hide the cracks where a fine tile meets a coarse one. Tiles are built a few at a time between frames (a few ms a frame,
   coarse ones first), kept in a cache and disposed when the cache is full. A phone draws ~60-90 small tiles (~80k vertices) and the map can be as big as the data (the Lookout to Henson's region is ~90 x 50 km).
   world.tiles: { x0, z0, roots: [nx, nz], levels, cell, k }: x0/z0 the corner (keep it on the 40 m mid grid so the finest tiles match
   sampleH there), levels 0..levels-1 (cell * 2^L metres a cell), k: split while the camera is closer than k tile sizes.
   Uses: util/util.js, THREE (three.js r128, loaded from index.html).
   Used by: world/engine-world.js.
*/
(function () {
  'use strict';
  const { lerp, clamp } = SW.util;
  const N = 32,
    W = N + 1,
    NV = W * W + 4 * W; // grid + one skirt vertex under each edge vertex

  let sharedIndex = null;
  function indexBuffer(THREE) {
    if (sharedIndex) return sharedIndex;
    const idx = [];
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const a = j * W + i,
          b = a + 1,
          c = a + W;
        idx.push(a, c, b, b, c, c + 1);
      }
    // skirts: edge e (0 z0 row, 1 z1 row, 2 x0 column, 3 x1 column), skirt vertex for edge e, position t = W*W + e*W + t
    const edge = (e, t) => (e === 0 ? t : e === 1 ? N * W + t : e === 2 ? t * W : t * W + N);
    for (let e = 0; e < 4; e++)
      for (let t = 0; t < N; t++) {
        const a = edge(e, t),
          b = edge(e, t + 1),
          sa = W * W + e * W + t,
          sb = sa + 1;
        idx.push(a, sa, b, b, sa, sb, a, b, sa, b, sb, sa); // both windings: the skirt shows from either side
      }
    sharedIndex = new THREE.Uint16BufferAttribute(idx, 1);
    return sharedIndex;
  }

  /* o: { THREE, world, group, height(x, z) drawn-ground height, color(x, y, z, ny, out, cell: m between two points), sunVis(x, y, z), tint, inner: [grid] drawn over
     the tiles (their area sinks out of sight), camera, material(far) -> the current terrain material, far: for tiles a long way off } */
  SW.terrainTiles = function (o) {
    const { THREE, world, group, camera } = o,
      T = world.tiles,
      LV = T.levels,
      C0 = T.cell,
      K = T.k || 2.2;
    const index = indexBuffer(THREE),
      cache = new Map(),
      queue = [],
      queued = new Set();
    const roots = [];
    const sizeOf = L => C0 * N * (1 << L);
    for (let iz = 0; iz < T.roots[1]; iz++) for (let ix = 0; ix < T.roots[0]; ix++) roots.push({ L: LV - 1, ix, iz });
    const key = (L, ix, iz) => L * 1e8 + iz * 1e4 + ix;
    const col = new THREE.Color(),
      H = new Float32Array((W + 2) * (W + 2));
    let frame = 0,
      stats = { built: 0, ms: 0, drawn: 0, verts: 0 },
      lastT = 0;
    const lastP = new THREE.Vector3(1e9, 0, 1e9);

    function sinkAt(x, z) {
      // the fixed near grid draws over this ground: sink the tile's own ground out of sight under it
      for (const I of o.inner)
        if (I.h && x > I.x0 + 15 && x < I.x1 - 15 && z > I.z0 + 15 && z < I.z1 - 15)
          return x > I.x0 + 140 && x < I.x1 - 140 && z > I.z0 + 140 && z < I.z1 - 140 ? 3000 : 12;
      return 0;
    }
    function build(L, ix, iz) {
      const t0 = performance.now(),
        s = sizeOf(L),
        cell = s / N,
        x0 = T.x0 + ix * s,
        z0 = T.z0 + iz * s,
        WB = W + 2;
      for (let j = -1; j <= W; j++) for (let i = -1; i <= W; i++) H[(j + 1) * WB + i + 1] = o.height(x0 + i * cell, z0 + j * cell);
      const pos = new Float32Array(NV * 3),
        nor = new Float32Array(NV * 3),
        cols = new Float32Array(NV * 3),
        uv = new Float32Array(NV * 2);
      const tint = o.tint,
        aoK = 1 / (cell * 2.5);
      let yMin = 1e9,
        yMax = -1e9,
        anyShown = false,
        sunk = null; // which points lie deep under the near grid
      for (let j = 0; j < W; j++)
        for (let i = 0; i < W; i++) {
          const v = j * W + i,
            h = (j + 1) * WB + i + 1,
            x = x0 + i * cell,
            z = z0 + j * cell,
            y = H[h];
          const gx = (H[h + 1] - H[h - 1]) / (2 * cell),
            gz = (H[h + WB] - H[h - WB]) / (2 * cell),
            nl = 1 / Math.sqrt(gx * gx + 1 + gz * gz);
          const sink = sinkAt(x, z);
          if (sink < 3000) anyShown = true;
          else (sunk = sunk || new Uint8Array(W * W))[v] = 1;
          pos[v * 3] = x;
          pos[v * 3 + 1] = y - sink;
          pos[v * 3 + 2] = z;
          nor[v * 3] = -gx * nl;
          nor[v * 3 + 1] = nl;
          nor[v * 3 + 2] = -gz * nl;
          uv[v * 2] = x / 50;
          uv[v * 2 + 1] = z / 50;
          o.color(x, y, z, nl, col, cell);
          const vis = o.sunVis(x, y, z),
            conc = (H[h + 1] + H[h - 1] + H[h + WB] + H[h - WB]) / 4 - y,
            ao = 1 - clamp(conc * aoK, 0, 0.3);
          cols[v * 3] = col.r * ao * lerp(tint[0], 1, vis);
          cols[v * 3 + 1] = col.g * ao * lerp(tint[1], 1, vis);
          cols[v * 3 + 2] = col.b * ao * lerp(tint[2], 1, vis);
          if (y < yMin) yMin = y;
          if (y > yMax) yMax = y;
        }
      const drop = 10 + cell * 1.2;
      const edge = (e, t) => (e === 0 ? t : e === 1 ? N * W + t : e === 2 ? t * W : t * W + N);
      for (let e = 0; e < 4; e++)
        for (let t = 0; t < W; t++) {
          const a = edge(e, t),
            sv = W * W + e * W + t;
          pos[sv * 3] = pos[a * 3];
          pos[sv * 3 + 1] = pos[a * 3 + 1] - drop;
          pos[sv * 3 + 2] = pos[a * 3 + 2];
          for (let q = 0; q < 3; q++) {
            nor[sv * 3 + q] = nor[a * 3 + q];
            cols[sv * 3 + q] = cols[a * 3 + q];
          }
          uv[sv * 2] = uv[a * 2];
          uv[sv * 2 + 1] = uv[a * 2 + 1];
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      if (sunk) {
        // Cells deep under the fixed near grid are left out: nobody sees them, yet the graphics chip would paint them, a large part of the picture
        const own = [],
          deep = q => sunk[q < W * W ? q : edge(Math.floor((q - W * W) / W), (q - W * W) % W)]; // (a skirt goes with its edge)
        for (let k = 0; k < index.count; k += 3) {
          const a = index.getX(k),
            b = index.getX(k + 1),
            c = index.getX(k + 2);
          if (!deep(a) || !deep(b) || !deep(c)) own.push(a, b, c);
        }
        g.setIndex(own);
      } else g.setIndex(index);
      g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, yMin - drop, z0), new THREE.Vector3(x0 + s, yMax, z0 + s));
      g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(g, o.material());
      mesh.matrixAutoUpdate = false;
      mesh.userData.sys = true; // (the level editor leaves it alone: E.siteParts in engine-world.js)
      mesh.visible = false;
      mesh.receiveShadow = L <= (T.base || 0);
      if (anyShown) group.add(mesh);
      const tile = { L, ix, iz, mesh, yMin, yMax, used: frame, shown: anyShown };
      cache.set(key(L, ix, iz), tile);
      stats.built++;
      stats.ms += performance.now() - t0;
      return tile;
    }
    function request(L, ix, iz) {
      const k = key(L, ix, iz);
      if (cache.has(k) || queued.has(k)) return;
      queued.add(k);
      queue.push({ L, ix, iz, k });
    }
    // distance from the camera to a tile's box (its height range taken from the tile, or its parent's)
    function dist(L, ix, iz, yMin, yMax, P) {
      const s = sizeOf(L),
        x0 = T.x0 + ix * s,
        z0 = T.z0 + iz * s;
      const dx = Math.max(x0 - P.x, 0, P.x - x0 - s),
        dz = Math.max(z0 - P.z, 0, P.z - z0 - s),
        dy = Math.max(yMin - P.y, 0, P.y - yMax);
      return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    const draw = [];
    function select(t, P) {
      t.used = frame;
      // world.tiles.base (optional): the finest level everywhere; finer levels than that only where world.tileFiner(x0, z0, size) says so
      // (Lookout: the real ground at Cloudland etc., one level finer, PC only: phones keep the base level)
      const BASE = T.base || 0,
        minL =
          t.L > BASE
            ? BASE
            : world.tileFiner && world.tileFiner(T.x0 + t.ix * sizeOf(t.L), T.z0 + t.iz * sizeOf(t.L), sizeOf(t.L))
              ? SW.FEAT.fineTiles
                ? Math.max(0, BASE - 1)
                : BASE
              : BASE;
      if (t.L > minL && dist(t.L, t.ix, t.iz, t.yMin, t.yMax, P) < K * sizeOf(t.L)) {
        const L = t.L - 1,
          kids = [];
        for (let q = 0; q < 4; q++) {
          const cx = t.ix * 2 + (q & 1),
            cz = t.iz * 2 + (q >> 1),
            c = cache.get(key(L, cx, cz));
          if (c) kids.push(c);
          else request(L, cx, cz);
        }
        if (kids.length === 4) {
          for (const c of kids) select(c, P);
          return;
        }
      }
      draw.push(t);
    }
    function pickTiles() {
      frame++;
      draw.length = 0;
      const P = camera.position;
      for (const r of roots) {
        const t = cache.get(key(r.L, r.ix, r.iz));
        if (t) select(t, P);
      }
      for (const t of cache.values()) t.mesh.visible = false;
      const near = o.material(false),
        away = o.material(true);
      // Inside a near grid no ground of a tile shows nearer than that grid's edge, even of the tile the camera is over
      let clear = 0;
      for (const I of o.inner) if (I.h) clear = Math.max(clear, Math.min(P.x - I.x0, I.x1 - P.x, P.z - I.z0, I.z1 - P.z) - 15);
      let verts = 0;
      for (const t of draw) {
        t.mesh.visible = t.shown;
        const m = away !== near && Math.max(clear, dist(t.L, t.ix, t.iz, t.yMin, t.yMax, P)) > SW.ultra.FAR_TILE ? away : near;
        if (t.mesh.material !== m) t.mesh.material = m;
        if (t.shown) verts += W * W;
      }
      stats.drawn = draw.length;
      stats.verts = verts;
    }
    function runQueue(budgetMs) {
      if (!queue.length) return;
      const P = camera.position;
      queue.sort((a, b) => b.L - a.L || dist(a.L, a.ix, a.iz, 0, 0, P) - dist(b.L, b.ix, b.iz, 0, 0, P)); // coarse first, then nearest
      // A tile can't be cut in two, so the budget is a running credit: a tile is built only
      // when the credit covers a typical build, and a slow build is paid back over the next frames instead of all landing in one.
      credit = Math.min(credit + budgetMs, Math.max(budgetMs, avgMs) * 2);
      while (queue.length && credit >= Math.min(avgMs, budgetMs)) {
        const q = queue.shift();
        queued.delete(q.k);
        if (cache.has(q.k)) continue;
        const t0 = performance.now();
        build(q.L, q.ix, q.iz);
        const ms = performance.now() - t0;
        credit -= ms;
        avgMs = avgMs * 0.8 + ms * 0.2;
      }
    }
    let credit = 0,
      avgMs = 2;
    function evict() {
      if (cache.size <= (T.cache || 420)) return;
      const old = [...cache.values()].filter(t => t.used < frame - 2 && t.L < LV - 1).sort((a, b) => a.used - b.used);
      for (const t of old.slice(0, cache.size - (T.cache || 420))) {
        group.remove(t.mesh);
        t.mesh.geometry.dispose();
        cache.delete(key(t.L, t.ix, t.iz));
      }
    }
    // Load: the roots, then everything the start view needs, all at once (the loading screen covers it).
    for (const r of roots) build(r.L, r.ix, r.iz);
    function settle(maxMs) {
      const t0 = performance.now();
      for (let i = 0; i < 40 && performance.now() - t0 < maxMs; i++) {
        pickTiles();
        if (!queue.length) break;
        runQueue(1e9);
      }
      pickTiles();
      credit = 0;
    }
    // For the level editor: build the tiles over changed ground again, each in place. rects: [x0, z0, x1, z1] areas, m.
    function redo(rects) {
      for (const t of [...cache.values()]) {
        const s = sizeOf(t.L),
          x0 = T.x0 + t.ix * s,
          z0 = T.z0 + t.iz * s,
          cell = s / N; // (a tile's edge normals look one cell past it)
        if (!rects.some(r => r[0] <= x0 + s + cell && r[2] >= x0 - cell && r[1] <= z0 + s + cell && r[3] >= z0 - cell)) continue;
        group.remove(t.mesh);
        t.mesh.geometry.dispose();
        cache.delete(key(t.L, t.ix, t.iz));
        build(t.L, t.ix, t.iz);
      }
      pickTiles();
    }
    return {
      redo,
      settle, // build every tile the current view needs now (after a teleport: a new flight, a reset)
      update(budgetMs) {
        const P = camera.position,
          now = performance.now();
        if (Math.hypot(P.x - lastP.x, P.z - lastP.z) > 3000) {
          lastP.copy(P);
          settle(1500);
          lastT = now;
          return;
        } // a jump (new flight, reset, analysis view): build the view now
        if (now - lastT < 8) return; // (once a frame, also at 5x / 10x sim speed)
        lastT = now;
        lastP.copy(P);
        pickTiles();
        runQueue(budgetMs === undefined ? (SW.PHONE ? 2 : 3) : budgetMs);
        evict();
      },
      stats: () => Object.assign({ cached: cache.size, queued: queue.length }, stats),
      dispose() {
        for (const t of cache.values()) {
          group.remove(t.mesh);
          t.mesh.geometry.dispose();
        }
        cache.clear();
        queue.length = 0;
        queued.clear();
      }
    };
  };
})();
