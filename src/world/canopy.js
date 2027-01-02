/* Forest canopy. Dense forest is drawn as one continuous, lumpy sheet of treetops instead of thousands of single
   trees: far cheaper to draw, and it reads as real eastern hardwood forest from the air. A world opts in with world.canopy(x, z) -> cover 0..1
   (and optional world.canopyH, world.canopyCol). The sheet is cut into square tiles that all sample the same functions, so neighbouring tiles
   join edge to edge and any number of them add up to one canopy. 800 m tiles, two levels of detail, each built when first needed:
     near  8 m cells (within ~650 m), mid 25 m cells (within ~3 km); further away the terrain's forest colour is enough.
     The player's TREE DISTANCE (render/gfx-options.js) moves both distances, except on Ultra and Max, whose own trees it moves.
   On Max the mid tiles close over gaps too narrow for their cells (closeGaps): a road through the woods is drawn on them instead.
   Single trees still stand along the edges of the canopy and out in the open (the world's treeDensity thins them where the canopy is solid).
   The canopy is solid: world.canopyTop feeds the engine's tree collision.
   Uses: modes/xc.js, world/birds.js, world/grass.js, util/util.js, render/cloud-shade.js, render/gfx-options.js,
     THREE (three.js r128, loaded from index.html).
   Used by: world/engine-world.js.
*/
(function () {
  'use strict';
  SW.worldHooks = SW.worldHooks || [];
  const U = SW.util,
    { smooth, vnoise } = U;

  // A tiling treetop texture: round crowns lit from the sun side, dark gaps between them.
  let crownTex = null;
  function makeCrownTex(THREE) {
    const N = 512,
      cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const g = cv.getContext('2d');
    if (!g || !g.createRadialGradient) return null;
    g.fillStyle = '#80807a';
    g.fillRect(0, 0, N, N); // (grey: the hue comes from the vertex colours)
    const r0 = U.makeRand(5);
    for (let k = 0; k < 520; k++) {
      const x = r0() * N,
        y = r0() * N,
        R = 9 + r0() * 15,
        l = 0.82 + r0() * 0.3,
        hue = r0();
      const c1 = `rgb(${Math.min(255, Math.round((225 + 30 * hue) * l))},${Math.min(255, Math.round(235 * l))},${Math.round((220 - 30 * hue) * l)})`,
        c2 = `rgb(${Math.round(165 * l)},${Math.round(168 * l)},${Math.round(158 * l)})`;
      for (const ox of [-N, 0, N])
        for (const oy of [-N, 0, N]) {
          // wrap so the texture tiles
          const cx = x + ox,
            cy = y + oy;
          if (cx < -R || cx > N + R || cy < -R || cy > N + R) continue;
          const gr = g.createRadialGradient(cx - R * 0.35, cy - R * 0.35, R * 0.1, cx, cy, R);
          gr.addColorStop(0, c1);
          gr.addColorStop(0.75, c2);
          gr.addColorStop(1, 'rgba(128,128,122,0)');
          g.fillStyle = gr;
          g.beginPath();
          g.arc(cx, cy, R, 0, Math.PI * 2);
          g.fill();
        }
    }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    t.swShared = true;
    return t;
  }

  (SW.whileLoading = SW.whileLoading || []).push(() => (crownTex = crownTex || makeCrownTex(THREE)));

  SW.worldHooks.push((api, world) => {
    if (!world.canopy) return;
    const { THREE } = api,
      cam = api.camera,
      ground = api.footH,
      cover = world.canopy,
      HC = world.canopyH || 10.5;
    if (!crownTex) crownTex = makeCrownTex(THREE);
    // Height of the treetops over the ground: full height inside the forest, dropping to the ground over the last few metres of the edge;
    // big lumps (stands of taller and shorter trees) and smaller crown-sized bumps.
    const lump = (x, z) => 1 + 0.22 * vnoise(x * 0.018, z * 0.018) + 0.12 * vnoise(x * 0.07 + 3, z * 0.07 - 2);
    const edge = c => smooth(0.3, 0.62, c);
    // world.canopyHAt(x, z, def) (optional): the real height of the treetops there, def where it has none
    const HAt = world.canopyHAt,
      hgt = (x, z) => (HAt ? HAt(x, z, HC * lump(x, z)) : HC * lump(x, z));
    const topAt = (x, z) => {
      const c = cover(x, z);
      if (c < 0.3) return -1e9;
      return ground(x, z) + hgt(x, z) * edge(c) - 0.6;
    };
    api.setCanopy(topAt);
    world.canopyTop = topAt;

    const col = new THREE.Color(),
      base = U.lin(0x447030),
      dark = U.lin(0x2e5426),
      autumn = U.lin(0x6d7838),
      pine = U.lin(0x2f4a2e),
      cc = world.canopyCol;
    const plain = SW.cloudShade.add(new THREE.MeshLambertMaterial({ vertexColors: true, map: crownTex })),
      ultra = () => (SW.ultra && SW.ultra.on ? SW.ultra.canopyMaterial() : null); // Ultra: treetops with real relief, and no shadow of the sheet
    //   itself, because single treetops stand on it near you (render/ultra/forest.js)
    /* Where a road runs through the woods, only some points of a coarse tile fall into the gap: the sheet dipped to the ground there and rose again,
       a row of teeth along the road. A point with woods on two opposite sides joins them. */
    let closed = !!(SW.ultra && SW.ultra.max); // the tiles are made for Max
    function closeGaps(CV, H, w, x0, z0, cell) {
      const c0 = CV.slice(),
        h0 = H.slice(),
        at = (i, j) => {
          if (i >= 0 && j >= 0 && i < w && j < w) return [c0[j * w + i], h0[j * w + i]];
          const x = x0 + i * cell, // (past the edge: the neighbouring tile must come to the same height)
            z = z0 + j * cell,
            c = cover(x, z);
          return [c, c > 0.6 ? ground(x, z) + hgt(x, z) * edge(c) - 0.6 : 0];
        };
      for (let j = 0; j < w; j++)
        for (let i = 0; i < w; i++) {
          const k = j * w + i;
          if (c0[k] > 0.6) continue;
          for (const [a, b] of [
            [1, 0],
            [0, 1],
            [1, 1],
            [1, -1]
          ]) {
            const [c1, h1] = at(i - a, j - b);
            if (c1 <= 0.6) continue;
            const [c2, h2] = at(i + a, j + b);
            if (c2 <= 0.6) continue;
            CV[k] = 1;
            H[k] = Math.max(H[k], (h1 + h2) / 2);
          }
        }
    }
    /* world.canopyFit(x, z) (optional): where a wood's edge follows the cover itself instead of the cells, which leaves a row of teeth along a cliff.
       A point just outside the wood moves to where the cover ends, on the way to its neighbour inside. The neighbour may lie in the next tile,
       so that both tiles move the points they share alike. Between woods on both sides (a lane) it stays. Gives [x, z], or null. */
    const fits = world.canopyFit,
      ROUND = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1]
      ];
    function fitted(x, z, cell, at) {
      const inside = ROUND.map(([a, b]) => at(a, b) >= 0.3);
      if (inside.some((yes, i) => yes && inside[(i >> 2) * 4 + ((i + 2) % 4)])) return null;
      const i = inside.indexOf(true);
      if (i < 0) return null;
      let lo = 0,
        hi = 1;
      for (let n = 0; n < 5; n++) {
        const m = (lo + hi) / 2;
        if (cover(x + ROUND[i][0] * cell * m, z + ROUND[i][1] * cell * m) >= 0.3) hi = m;
        else lo = m;
      }
      const t = Math.min(lo, 0.85);
      return [x + ROUND[i][0] * cell * t, z + ROUND[i][1] * cell * t];
    }
    /* A tile is built as a generator that yields after every row, because a near tile
       (100 x 100 cells, every point a ground + forest lookup) takes 10-18 ms on a desktop and several times that on a phone.
       update() runs builds for a couple of ms a frame and the tile shows when it is done (the coarser level stays up meanwhile). */
    function* buildTile(x0, z0, size, cell) {
      const n = Math.round(size / cell),
        w = n + 1,
        CV = new Float32Array(w * w),
        H = new Float32Array(w * w);
      let any = false;
      for (let j = 0; j <= n; j++) {
        for (let i = 0; i <= n; i++) {
          const x = x0 + i * cell,
            z = z0 + j * cell,
            c = cover(x, z),
            k = j * w + i;
          CV[k] = c;
          if (c > 0.3) any = true;
          H[k] = ground(x, z) + (c > 0.3 ? hgt(x, z) * edge(c) - 0.6 : -1.5);
        }
        yield;
      }
      if (!any) return null;
      if (closed && cell > 12) closeGaps(CV, H, w, x0, z0, cell);
      const moved = new Map(); // points that fitted() moved
      if (fits)
        for (let j = 0; j <= n; j++) {
          for (let i = 0; i <= n; i++) {
            const k = j * w + i,
              x = x0 + i * cell,
              z = z0 + j * cell;
            if (CV[k] >= 0.3 || !fits(x, z)) continue;
            const p = fitted(x, z, cell, (a, b) =>
              i + a >= 0 && j + b >= 0 && i + a < w && j + b < w ? CV[k + b * w + a] : cover(x + a * cell, z + b * cell)
            );
            if (!p) continue;
            moved.set(k, p);
            H[k] = ground(p[0], p[1]) - 1.5;
          }
          yield;
        }
      const pos = [],
        cols = [],
        skirt = closed ? [] : null, // for Max: 1 where the sheet is down on the ground at the edge of a wood, 0 inside it
        uv = [],
        idx = [],
        map = new Int32Array(w * w).fill(-1);
      const vert = k => {
        if (map[k] >= 0) return map[k];
        const i = k % w,
          j = (k / w) | 0,
          [x, z] = moved.get(k) || [x0 + i * cell, z0 + j * cell],
          y = H[k];
        map[k] = pos.length / 3;
        pos.push(x, y, z);
        uv.push((x + 37 * vnoise(x * 0.004, z * 0.004)) / 52, (z + 37 * vnoise(x * 0.004 + 5, z * 0.004)) / 52); // wandering UVs: the tiling never lines up
        const v = 0.5 + 0.5 * vnoise(x * 0.011 + 7, z * 0.011),
          v2 = 0.5 + 0.5 * vnoise(x * 0.045 - 3, z * 0.045 + 8),
          e = edge(CV[k]);
        col
          .copy(base)
          .lerp(dark, 0.55 * (1 - v) + 0.2 * (1 - v2))
          .lerp(autumn, 0.4 * smooth(0.5, 0.9, vnoise(x * 0.004 - 5, z * 0.004 + 2) * 0.5 + 0.5))
          .lerp(pine, 0.6 * smooth(0.25, 0.75, vnoise(x * 0.006 + 11, z * 0.006 - 4) * 0.5 + 0.5) * (1 - v2 * 0.5)); // stands of different trees: hardwoods, pines
        if (cc) cc(x, z, col);
        if (skirt) skirt.push(1 - e);
        const sh = (0.7 + 0.3 * e) * 1.3; // (the crown texture darkens it about as much: same green as the terrain's forest) // the skirt at the edge sits in the shade of the trees
        cols.push(col.r * sh, col.g * sh, col.b * sh);
        return map[k];
      };
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const a = j * w + i,
            b = a + 1,
            c = a + w,
            d = c + 1;
          if (CV[a] < 0.3 && CV[b] < 0.3 && CV[c] < 0.3 && CV[d] < 0.3) continue;
          const A = vert(a),
            B = vert(b),
            C = vert(c),
            D = vert(d);
          idx.push(A, C, B, B, C, D);
        }
        if (j % 4 === 3) yield;
      }
      if (!idx.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      if (skirt) g.setAttribute('skirt', new THREE.Float32BufferAttribute(skirt, 1));
      g.setIndex(idx);
      U.normals(g);
      g.computeBoundingSphere();
      return g;
    }

    const F = world.far,
      SUB = 800,
      NEAR_D = 650,
      MID_D = 3000,
      subs = [];
    for (let z0 = F.z0; z0 < F.z1; z0 += SUB)
      for (let x0 = F.x0; x0 < F.x1; x0 += SUB) subs.push({ x0, z0, mid: undefined, near: undefined, mesh: null, lod: '' });
    const dist = (x0, z0, s, x, z) => Math.hypot(Math.max(x0 - x, 0, x - x0 - s), Math.max(z0 - z, 0, z - z0 - s));
    const runAll = gen => {
      let r;
      do r = gen.next();
      while (!r.done);
      return r.value;
    };
    let job = null,
      lastX = 1e9,
      lastZ = 1e9,
      lastK = 1; // the tree distance the tiles were last picked for
    const BUDGET = SW.PHONE ? 1.5 : 2.5; // ms of tile building a frame
    function show(S, lod) {
      const g = lod ? S[lod] : null;
      if (g && !S.mesh) {
        S.mesh = new THREE.Mesh(g, ultra() || plain);
        S.mesh.renderOrder = ultra() ? -2 : 0; // (Ultra: after the trees, before the ground)
        S.mesh.userData.sys = true; // (the level editor leaves it alone: E.siteParts in engine-world.js)
        api.add(S.mesh, false, true);
      }
      if (S.mesh) {
        if (g) {
          S.mesh.geometry = g;
          S.mesh.castShadow = lod === 'near' && !ultra();
        }
        S.mesh.visible = !!g;
      }
      S.lod = lod;
    }
    function update(force) {
      // past ~3 km the canopy is too small to see: the terrain's forest colour carries it
      const x = cam.position.x,
        z = cam.position.z,
        k = ultra() ? 1 : SW.gfxOptions.treeReach();
      if (!force && !job && k === lastK && Math.hypot(x - lastX, z - lastZ) < 40) return;
      lastX = x;
      lastZ = z;
      lastK = k;
      let best = null,
        bestD = 1e9;
      for (const S of subs) {
        const d = dist(S.x0, S.z0, SUB, x, z),
          lod = d < NEAR_D * k ? 'near' : d < MID_D * k ? 'mid' : '';
        if (S.near && d > MID_D * k + 800) {
          if (S.lod === 'near') show(S, '');
          S.near.dispose();
          S.near = undefined;
        } // (far behind you: free the fine tile)
        if (S.lod === lod) continue;
        if (!lod || S[lod] !== undefined) {
          show(S, lod);
          continue;
        }
        if (force) {
          S[lod] = runAll(buildTile(S.x0, S.z0, SUB, lod === 'near' ? 8 : 25));
          show(S, lod);
          continue;
        }
        let pd = d + (lod === 'near' ? 0 : -1e5) + (S.lod ? 0 : -1e6); // tiles showing nothing first, then the coarse level, then nearest
        if (job && job.S === S && job.lod === lod) pd = -1e9;
        if (pd < bestD) {
          bestD = pd;
          best = { S, lod };
        }
      }
      if (!best) {
        job = null;
        return;
      }
      if (!job || job.S !== best.S || job.lod !== best.lod)
        job = { S: best.S, lod: best.lod, gen: buildTile(best.S.x0, best.S.z0, SUB, best.lod === 'near' ? 8 : 25) };
      const t0 = performance.now();
      while (performance.now() - t0 < BUDGET) {
        const r = job.gen.next();
        if (r.done) {
          job.S[job.lod] = r.value;
          show(job.S, job.lod);
          job = null;
          lastX = 1e9; // (the next frame looks for the next one)
          break;
        }
      }
    }
    // The graphics level changed: dress every tile for it.
    SW.canopyStyle = () => {
      const max = !!(SW.ultra && SW.ultra.max);
      if (max !== closed) {
        closed = max;
        job = null;
        for (const S of subs) {
          for (const k of ['near', 'mid']) {
            if (S[k]) S[k].dispose();
            S[k] = undefined;
          }
          if (S.lod) S.lod = '-'; // (built again just below)
        }
        update(true);
      }
      for (const S of subs)
        if (S.mesh) {
          S.mesh.material = ultra() || plain;
          S.mesh.renderOrder = ultra() ? -2 : 0;
          S.mesh.castShadow = S.lod === 'near' && !ultra();
        }
    };
    /* The woods in front of the camera, right before a picture (E.completeView in engine-world.js). The first time, behind the loading screen, as fine as they
       are near; later only what would be a hole: woods that come into view before update() got to them get their coarse tile on the spot. */
    const box = new THREE.Box3(),
      REACH_Y = 800; // m up and down from the camera: woods stand at no other height
    let begun = false,
      holes = true; // is there a tile with nothing to show yet
    api.onView(view => {
      const k = ultra() ? 1 : SW.gfxOptions.treeReach(),
        { x, y, z } = cam.position;
      if (!holes && Math.hypot(x - lastX, z - lastZ) < 40) return;
      holes = false;
      for (const S of subs) {
        if (S.lod) continue;
        const d = dist(S.x0, S.z0, SUB, x, z);
        if (d >= MID_D * k) continue;
        box.min.set(S.x0, y - REACH_Y, S.z0);
        box.max.set(S.x0 + SUB, y + REACH_Y, S.z0 + SUB);
        if (!view.intersectsBox(box)) {
          holes = true;
          continue;
        }
        const lod = !begun && d < NEAR_D * k ? 'near' : 'mid';
        if (job && job.S === S) job = null;
        if (S[lod] === undefined) S[lod] = runAll(buildTile(S.x0, S.z0, SUB, lod === 'near' ? 8 : 25));
        show(S, lod);
      }
      begun = true;
    });
    const step = () => update(false);
    step.whilePaused = true; // (so that a new TREE DISTANCE shows behind the pause menu: engine-world.js updatePaused)
    api.onUpdate(step);
    // For the level editor: the woods' material below Ultra (to hide them) and building the canopy again over changed ground or forest.
    // rects: [x0, z0, x1, z1] areas, m.
    SW.canopy = {
      mat: plain,
      redo(rects) {
        for (const S of subs) {
          if (!rects.some(r => r[0] <= S.x0 + SUB && r[2] >= S.x0 && r[1] <= S.z0 + SUB && r[3] >= S.z0)) continue;
          if (job && job.S === S) job = null;
          const lod = S.lod;
          for (const k of ['near', 'mid']) {
            if (S[k]) S[k].dispose();
            S[k] = undefined;
          }
          if (!lod) continue;
          S[lod] = runAll(buildTile(S.x0, S.z0, SUB, lod === 'near' ? 8 : 25));
          show(S, lod);
        }
      }
    };
  });
})();
