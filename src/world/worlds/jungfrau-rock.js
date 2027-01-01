/* The rock faces of the Jungfrau map close up (docs/JUNGFRAU.md).
   The engine draws the ground as a grid seen from above, so on a wall of 75 degrees its triangles are 10 m wide and 40 m tall, with one
   colour at each corner and a grain that is laid on from above and so runs down the wall in streaks: close up a wall is a smooth slab.
   This lays a second skin on the steep rock round the camera: every steep cell of the ground's grid again, with the ground's own colours,
   and on it a picture of limestone that is laid on the face itself: beds lying level with a ledge's shadow under each, cracks, the
   streaks of running water (rockPicture()). Where the ground is not rock or not steep (grass, snow, ledges) the skin fades to clear
   and the ground itself shows, so the skin has no edge to see. That is for the plain graphics levels, Low and High. Ultra and Max paint
   the ground their own way (render/ultra/ground.js), close up too, and the skin would stand out on it: there it is not made.

   The skin is the engine's own triangles, each corner a little in front of the ground (OUT), so the ground never shows through it. Close by it is a few centimetres
   only: a skin that stands out is seen past the edge of a cliff as a second, see-through edge. That holds where the
   ground is drawn at its finest, which is why the skin reaches only REACH m from the camera (the tiles of world/terrain-tiles.js are at
   their finest within world.tiles.k times their size: REACH must stay under that). Round the launch the engine draws a finer grid
   (world.near): there the skin follows that grid.
   It is made in squares, the nearest first, one in a frame, and dropped when they are far behind.

   SW.jungfrauRock.make(api, { step, x0, z0, near, color, shares, flat, shade, tint }): step: m, the ground's finest cell; x0, z0: a
   corner of its grid; near: the world's near grid; color(x, y, z, ny, out): the map's colour; shares: after color(), [rock, snow, ...]
   there; flat(x, z): the up part of the ground's normal, 1 level .. 0 a wall; shade(x, z): how much darker the engine paints its tiles
   there (woods); tint: the colour of ground in a mountain's shadow.
   SW.jungfrauRock.settle(): makes all squares within reach now; .stats(), .hide(on): for tests/playtest/jungfrau.cjs.
   To change: STEEP (which ground shows the picture), REACH, LOOK (the picture: how much of a face it covers, m).
   Uses: util/util.js, world/engine-world.js (api: add, onUpdate, camera, drawnH, sunVis, canvasTex), render/cloud-shade.js, THREE.
   Used by: world/worlds/jungfrau.js.
*/
(function () {
  'use strict';
  const { clamp, lerp, smooth } = SW.util;
  const STEEP = [0.78, 0.66], // flat() from which the picture shows, and where it shows whole: 39 and 49 degrees
    FAINT = 0.02, // a cell gets the skin when this much of the picture shows at one of its corners
    OUT = { least: 0.03, by: 0.0015, most: 0.5 }, // m: how far the skin lies in front of the ground: `least`, and `by` more for each metre from the camera
    REACH = 800, // m from the camera to a square: nearer, the square is made and shown
    DROP = 300, // m: a square this far past REACH is taken down
    HOLLOW = 24, // m: how far round a point of the near grid the engine looks for higher ground (HOLLOW_R in world/engine-world.js)
    MATCH = 0.92, // the skin's brightness to its colours: the engine's ground has a grain of its own, which darkens it this much
    LOOK = { wide: 46, tall: 46, size: 512 }; // the picture: m of face it covers, and its size in pixels

  /* The picture of the rock, grey (the colour comes from the map): beds of uneven thickness, each a tone of its own, with a broken dark
     line on top and a ledge's shadow under it; cracks that wander up through the beds; dark and light streaks down the whole face;
     pits and grain. It repeats in both directions without a seam. Returns { tex, plain }: plain is the brightness of its rock between
     the lines, 0..1 (the eye takes that for the face's tone, not the average, which the lines darken). */
  let picture = null;
  function rockPicture(api) {
    if (picture) return picture;
    const N = LOOK.size,
      v = new Float32Array(N * N).fill(0.86),
      wrap = p => ((Math.round(p) % N) + N) % N;
    let seed = 20261231;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    // Smooth random numbers 0..1 that repeat after N pixels: `knots` of them across
    const wave = knots => {
      const k = Array.from({ length: knots }, rnd);
      return p => {
        const f = (((p % N) + N) % N) * (knots / N),
          i = Math.floor(f),
          t = f - i,
          s = t * t * (3 - 2 * t);
        return k[i % knots] + (k[(i + 1) % knots] - k[i % knots]) * s;
      };
    };
    const rise = wave(5), // how the beds rise and fall along the face
      ripple = wave(19),
      lift = x => 12 * (rise(x) - 0.5) + 4 * (ripple(x) - 0.5);
    // Beds, from the bottom up
    for (let y0 = 0; y0 < N;) {
      let thick = Math.round(12 + 96 * rnd() * rnd());
      if (N - y0 - thick < 12) thick = N - y0;
      const tone = 0.88 + 0.22 * rnd(),
        shadow = 3 + Math.round(7 * rnd()), // pixels of shadow under the ledge
        deep = 0.25 + 0.3 * rnd(),
        broken = wave(6 + Math.floor(rnd() * 8)), // where the line on top is strong
        mottle = wave(9 + Math.floor(rnd() * 9));
      for (let x = 0; x < N; x++) {
        const up = lift(x),
          line = clamp(broken(x) * 2.2 - 0.5, 0, 1),
          own = tone * (0.96 + 0.08 * mottle(x));
        for (let d = 0; d < thick; d++) {
          const i = wrap(y0 + d + up) * N + x,
            under = thick - 1 - d; // pixels under the top of the bed
          v[i] *= own;
          if (under < 2) v[i] *= 1 - (under ? 0.3 : 0.55) * line;
          else if (under < 2 + shadow) v[i] *= 1 - deep * line * (1 - (under - 2) / shadow);
        }
      }
      y0 += thick;
    }
    // Cracks: they start anywhere and wander upward
    for (let c = 0; c < 46; c++) {
      let x = rnd() * N,
        lean = 0;
      const y0 = rnd() * N,
        long = 24 + 200 * rnd() * rnd(),
        dark = 0.5 + 0.3 * rnd();
      for (let d = 0; d < long; d++) {
        if (rnd() < 0.16) lean = (rnd() - 0.5) * 1.8; // (a new direction every few pixels)
        x += lean + (rnd() - 0.5) * 0.8;
        const end = Math.min(1, d / 6, (long - d) / 6), // (thin at both ends)
          i = wrap(y0 + d) * N;
        v[i + wrap(x)] *= 1 - (1 - dark) * end;
        v[i + wrap(x + 1)] *= 1 - (1 - dark) * end * 0.45;
      }
    }
    // Streaks down the whole face: dark where water runs, a few light ones of lime
    for (let s = 0; s < 9; s++) {
      const x0 = rnd() * N,
        wide = 7 + 30 * rnd(),
        much = s < 6 ? -(0.1 + 0.16 * rnd()) : 0.05 + 0.06 * rnd(),
        wander = wave(3 + Math.floor(rnd() * 3)),
        thin = wave(5);
      for (let y = 0; y < N; y++) {
        const c = x0 + 16 * (wander(y) - 0.5),
          w = wide * (0.5 + 0.9 * thin(y));
        for (let dx = -Math.ceil(w); dx <= Math.ceil(w); dx++) {
          const k = 1 - Math.abs(dx) / w;
          if (k > 0) v[y * N + wrap(c + dx)] *= 1 + much * k * k * (3 - 2 * k);
        }
      }
    }
    // Pits
    for (let p = 0; p < 420; p++) {
      const x = rnd() * N,
        y = rnd() * N,
        r = 1 + 2.5 * rnd() * rnd(),
        dark = 0.12 + 0.2 * rnd();
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++) {
          const k = 1 - Math.hypot(dx, dy) / r;
          if (k > 0) v[wrap(y + dy) * N + wrap(x + dx)] *= 1 - dark * k;
        }
    }
    // Grain: blotches and speckle
    const blotchX = wave(11),
      blotchY = wave(13);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const i = y * N + x;
        v[i] = clamp(v[i] * (0.92 + 0.22 * blotchX(x + 3 * y) * blotchY(y + 2 * x)) * (0.95 + 0.1 * rnd()), 0.16, 1);
      }
    const tex = api.canvasTex(N, N, g => {
      if (!g || !g.createImageData) return; // (the Node tests' canvas draws nothing)
      const img = g.createImageData(N, N);
      for (let i = 0; i < N * N; i++) {
        // (rows of a canvas run down, the face's rows run up)
        const o = ((N - 1 - Math.floor(i / N)) * N + (i % N)) * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = Math.round(v[i] * 255);
        img.data[o + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.swShared = true; // (kept when a world is taken down: every build of the map uses this one)
    return (picture = { tex, plain: Float32Array.from(v).sort()[Math.round(N * N * 0.6)] });
  }

  /* The skin's material: the corners' colours times the picture, which fades to its plain tone where a corner's `rock` is 0.
     The picture is laid on by the place and the height, once for a face that looks east or west and once for one that looks north or
     south, and the two are mixed by the way the face looks: no seam where a wall turns. */
  function rockMaterial(look) {
    const m = new THREE.MeshLambertMaterial({
      vertexColors: true,
      map: look.tex,
      transparent: true, // (clear where no rock shows: `rock` below)
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2
    });
    m.onBeforeCompile = sh => {
      // (three.js gives a Lambert material no cameraPosition: the distance comes out of the view's own matrix)
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float rock;\nvarying float vRock;\nvarying vec3 vRockAt;\nvarying vec3 vRockUp;'
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vRock = rock;
vRockAt = position;
vRockUp = normal;
transformed += normal * min(${OUT.most}, ${OUT.least} + ${OUT.by} * length((modelViewMatrix * vec4(position, 1.0)).xyz));`
        ); // (the skin is not moved or turned: these are the world's)
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vRock;\nvarying vec3 vRockAt;\nvarying vec3 vRockUp;')
        .replace(
          '#include <map_fragment>',
          `float rockEast = vRockUp.x * vRockUp.x, rockSouth = vRockUp.z * vRockUp.z;
  vec2 rockSize = vec2(${LOOK.wide.toFixed(1)}, ${LOOK.tall.toFixed(1)});
  vec3 rockLook = (texture2D(map, vRockAt.zy / rockSize).rgb * rockEast + texture2D(map, vRockAt.xy / rockSize).rgb * rockSouth) / (rockEast + rockSouth + 1e-5);
  diffuseColor.rgb *= rockLook;
  diffuseColor.a *= vRock;`
        );
    };
    m.customProgramCacheKey = () => 'jungfrau-rock';
    return SW.cloudShade.add(m);
  }

  let live = null, // the skin of the world that is built now
    hidden = false; // tests/playtest/jungfrau.cjs --bare: the ground without the skin
  function make(api, opts) {
    const { near, color, shares, flat, shade, tint } = opts,
      H = api.drawnH,
      look = rockPicture(api),
      bright = MATCH / look.plain,
      material = rockMaterial(look),
      // The two grids the engine draws its finest ground on: the map's own, and the near grid round the launch
      grids = [{ x0: opts.x0, z0: opts.z0, step: opts.step, cells: 16, nx: 1e9, nz: 1e9, tiles: true }],
      chunks = new Map(), // "grid,ix,iz" -> { G, ix, iz, mesh (null: no steep rock there), yMin, yMax }
      col = new THREE.Color(),
      cam = new THREE.Vector3(),
      stats = { built: 0, ms: 0, slowest: 0, triangles: 0 };
    if (near)
      grids.push({ x0: near.x0, z0: near.z0, step: (near.x1 - near.x0) / near.gx, cells: 32, nx: near.gx, nz: near.gz, tiles: false });
    const inNear = (x, z, s) => near && x >= near.x0 && x + s <= near.x1 && z >= near.z0 && z + s <= near.z1;

    // One square of the skin: { mesh, yMin, yMax }; mesh is null where it has no steep rock
    function build(G, ix, iz) {
      const s = G.step,
        W = G.cells + 1,
        cx0 = G.x0 + ix * G.cells * s,
        cz0 = G.z0 + iz * G.cells * s,
        ni = Math.min(G.cells, G.nx - ix * G.cells),
        nj = Math.min(G.cells, G.nz - iz * G.cells),
        h = new Float32Array(W * W),
        slope = new Float32Array(W * W * 3), // at each corner: the ground's rise to the east and to the south, the up part of its normal
        hollow = new Float32Array(W * W), // how much higher the ground round a corner is, as the tiles reckon it
        shows = new Float32Array(W * W), // how much of the picture shows at a corner, 0..1
        paint = new Float32Array(W * W * 3), // a corner's colour
        state = new Uint8Array(W * W); // 1: paint holds the map's colour; 2: with the engine's shading on it
      let yMin = 1e9,
        yMax = -1e9;
      for (let j = 0; j <= nj; j++)
        for (let i = 0; i <= ni; i++) {
          const y = (h[j * W + i] = H(cx0 + i * s, cz0 + j * s));
          if (y < yMin) yMin = y;
          if (y > yMax) yMax = y;
        }
      const mapColor = (k, x, y, z) => {
        color(x, y, z, slope[k * 3 + 2], col);
        paint[k * 3] = col.r;
        paint[k * 3 + 1] = col.g;
        paint[k * 3 + 2] = col.b;
        state[k] = 1;
      };
      // Every corner's slope; the steep ones' colour too, which tells how much of them is rock. The picture's share is a matter of the
      // place alone, so it runs on from square to square, and it is 0 on all ground that gets no skin: the skin has no edge to see.
      for (let j = 0; j <= nj; j++)
        for (let i = 0; i <= ni; i++) {
          const k = j * W + i,
            x = cx0 + i * s,
            z = cz0 + j * s,
            hE = H(x + s, z),
            hW = H(x - s, z),
            hS = H(x, z + s),
            hN = H(x, z - s),
            gx = (hE - hW) / (2 * s),
            gz = (hS - hN) / (2 * s),
            nl = 1 / Math.sqrt(1 + gx * gx + gz * gz);
          slope[k * 3] = gx;
          slope[k * 3 + 1] = gz;
          slope[k * 3 + 2] = nl;
          hollow[k] = ((hE + hW + hS + hN) / 4 - h[k]) / (s * 2.5);
          // (how steep by the map's own measure, which is smooth: the grid's normal jumps from one cell of the lidar to the next)
          const up = flat(x, z);
          if (up < STEEP[0]) {
            mapColor(k, x, h[k], z);
            shows[k] = shares[0] * (1 - shares[1]) * smooth(STEEP[0], STEEP[1], up);
          }
        }
      // A corner's colour as the engine paints that corner of its ground (terrain-tiles.js build(), engine-world.js shadeGround())
      const shaded = (k, x, y, z) => {
        if (state[k] === 2) return;
        if (!state[k]) mapColor(k, x, y, z);
        const higher = G.tiles
            ? hollow[k]
            : ((H(x + HOLLOW, z) + H(x - HOLLOW, z) + H(x, z + HOLLOW) + H(x, z - HOLLOW)) / 4 - y) / (HOLLOW * 2.5),
          light = clamp(api.sunVis(x, y, z), 0, 1),
          dim = bright * (1 - clamp(higher, 0, 0.3)) * (G.tiles ? shade(x, z) : 1);
        for (let c = 0; c < 3; c++) paint[k * 3 + c] *= dim * lerp(tint[c], 1, light);
        state[k] = 2;
      };
      const to = { pos: [], nor: [], cols: [], uv: [], rock: [] };
      for (let j = 0; j < nj; j++)
        for (let i = 0; i < ni; i++) {
          const k = j * W + i,
            sa = shows[k],
            sb = shows[k + 1],
            sc = shows[k + W],
            sd = shows[k + W + 1],
            xa = cx0 + i * s,
            za = cz0 + j * s;
          if (Math.max(sa, sb, sc, sd) < FAINT || (G.tiles && inNear(xa, za, s))) continue;
          const a = h[k],
            b = h[k + 1],
            c = h[k + W],
            d = h[k + W + 1],
            alongX = Math.abs(b - a + d - c) >= Math.abs(c - a + d - b); // the face looks east or west: the picture runs along it to the south
          // A corner of the skin: the cell's corner (u, w), which the shader moves OUT along the ground's normal there (the same for
          // every cell that shares the corner, so the skin has no gaps)
          const put = (u, w) => {
            const q = k + u + w * W,
              x = xa + u * s,
              y = h[q],
              z = za + w * s,
              nl = slope[q * 3 + 2],
              nx = -slope[q * 3] * nl,
              nz = -slope[q * 3 + 1] * nl;
            shaded(q, x, y, z);
            to.pos.push(x, y, z);
            to.cols.push(paint[q * 3], paint[q * 3 + 1], paint[q * 3 + 2]);
            to.nor.push(nx, nl, nz);
            to.rock.push(shows[q]);
            to.uv.push((alongX ? z : x) / LOOK.wide, y / LOOK.tall);
          };
          // The engine's two triangles of this cell: a, c, b and b, c, d
          put(0, 0);
          put(0, 1);
          put(1, 0);
          put(1, 0);
          put(0, 1);
          put(1, 1);
        }
      if (!to.rock.length) return { mesh: null, yMin, yMax };
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(to.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(to.nor, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(to.cols, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(to.uv, 2));
      geo.setAttribute('rock', new THREE.Float32BufferAttribute(to.rock, 1));
      const mesh = new THREE.Mesh(geo, material);
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = -1; // before the clouds and all else that is see-through: the skin lies on the ground, behind them
      stats.triangles += to.rock.length / 3;
      return { mesh: api.add(mesh, false, true), yMin, yMax };
    }

    // How far the camera is from a square: level, or (as the tiles measure it) with its heights
    const span = G => G.cells * G.step;
    const away = (G, ix, iz, yMin, yMax) => {
      const dx = Math.max(G.x0 + ix * span(G) - cam.x, 0, cam.x - (G.x0 + (ix + 1) * span(G))),
        dz = Math.max(G.z0 + iz * span(G) - cam.z, 0, cam.z - (G.z0 + (iz + 1) * span(G))),
        dy = yMin === undefined ? 0 : Math.max(yMin - cam.y, 0, cam.y - yMax);
      return Math.sqrt(dx * dx + dy * dy + dz * dz);
    };
    // The nearest square within reach that is not made yet: [grid's number, ix, iz], or null
    function nearestMissing() {
      let next = null,
        nextAway = REACH;
      grids.forEach((G, gi) => {
        const last = n => Math.ceil(n / G.cells) - 1,
          i0 = Math.max(0, Math.floor((cam.x - REACH - G.x0) / span(G))),
          i1 = Math.min(last(G.nx), Math.floor((cam.x + REACH - G.x0) / span(G))),
          j0 = Math.max(0, Math.floor((cam.z - REACH - G.z0) / span(G))),
          j1 = Math.min(last(G.nz), Math.floor((cam.z + REACH - G.z0) / span(G)));
        for (let iz = j0; iz <= j1; iz++)
          for (let ix = i0; ix <= i1; ix++) {
            const far = away(G, ix, iz);
            if (far < nextAway && !chunks.has(gi + ',' + ix + ',' + iz)) {
              next = [gi, ix, iz];
              nextAway = far;
            }
          }
      });
      return next;
    }
    function buildNext() {
      const next = nearestMissing();
      if (!next) return false;
      const t0 = performance.now(),
        [gi, ix, iz] = next;
      chunks.set(next.join(), Object.assign({ G: grids[gi], ix, iz }, build(grids[gi], ix, iz)));
      const ms = performance.now() - t0;
      stats.built++;
      stats.ms += ms;
      stats.slowest = Math.max(stats.slowest, ms);
      return true;
    }
    function show() {
      for (const [key, c] of chunks) {
        if (c.mesh) c.mesh.visible = !off() && away(c.G, c.ix, c.iz, c.yMin, c.yMax) < REACH;
        if (away(c.G, c.ix, c.iz) > REACH + DROP) {
          if (c.mesh) {
            stats.triangles -= c.mesh.geometry.attributes.position.count / 3;
            c.mesh.parent.remove(c.mesh);
            c.mesh.geometry.dispose();
          }
          chunks.delete(key);
        }
      }
    }
    // Ultra and Max paint the ground their own way, close up too: the skin, in the plain levels' look, would stand out on it
    const off = () => hidden || !!(SW.ultra && SW.ultra.on);
    api.onUpdate(() => {
      api.camera.getWorldPosition(cam);
      if (!off()) buildNext();
      show();
    });
    return (live = {
      stats: () => Object.assign({ squares: chunks.size }, stats),
      settle() {
        api.camera.getWorldPosition(cam);
        while (!off() && buildNext());
        show();
      }
    });
  }

  SW.jungfrauRock = { make, stats: () => live && live.stats(), settle: () => live && live.settle(), hide: on => (hidden = on) };
})();
