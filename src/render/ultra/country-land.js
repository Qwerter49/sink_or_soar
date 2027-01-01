/* Max graphics, the far country, part 1: what the land is, as textures.
   country-photo.js paints a picture of the country from the air (country.js shows it); this file gives it what it paints from, read once from the
   world's own functions, so woods, fields, towns and water lie where the game has them:
     grids    the land round the camera: what covers it every 8 m (4 km round), every 24 m (18 km), every 48 m (34 km), and every 160 m for the whole map.
              Two textures each: land = woods, open fields, built up, water; own = the world's own colour (square root, times its weight) and the
              weight of it: 1 where a place is laid out by hand (the slope below launch, the LZ).
     relief   the hills of the whole map, one point every ~45 m: sun = in the sun or in a hill's shadow, how much sky it sees, which way it leans;
              form = hollow or ridge (small and large), steepness, height.
   The fine grids move with the camera. A grid is a torus: the point at x lies at column (x / cell) mod n, so when the camera moves only
   the new edge is read, a block or two a frame (update). Reading one point takes 1 to 2 microseconds.
   To change: GRIDS (cell m, n points a side: a multiple of BLOCK).
   Uses: render/ultra/core.js, textures.js (X.pass, X.draw), world/engine-world.js (sampleH, siteParts, the world's canopy, land and color), THREE.
   Used by: render/ultra/country.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    { vnoise, smooth, lerp } = SW.util;
  const GRIDS = [
      { cell: 8, n: 640 },
      { cell: 24, n: 768 },
      { cell: 48, n: 704 }
    ],
    BLOCK = 16, // points a side of the pieces a grid is read in (about 0.4 ms each)
    RELIEF = 2048, // points across the map
    WHOLE = GRIDS.length; // the number of the whole map's grid in the list

  /* ---------- What covers the ground ---------- */
  let grids = [],
    world = null,
    relief = null;
  const four = [0, 0, 0, 0],
    colour = new THREE.Color();
  // The land at (x, z), into place i (bytes) of the two pictures A (land) and B (own).
  function read(A, B, x, z, i) {
    if (world.land) world.land(x, z, four);
    else four[0] = four[1] = four[2] = four[3] = 1; // (a world that does not say: its colours decide)
    A[i] = 255 * world.canopy(x, z);
    A[i + 1] = 255 * four[0];
    A[i + 2] = 255 * four[1];
    A[i + 3] = 255 * four[2];
    // Past the edge of the scanned land the ground goes on to the horizon as nothing but woods: fields here and there
    const F = world.far,
      past = smooth(0, 1500, Math.max(F.x0 - x, x - F.x1, F.z0 - z, z - F.z1));
    if (past > 0) {
      const open = smooth(
        0.08,
        0.3,
        0.8 * vnoise(x * 0.0005 + 3, z * 0.0005) + 0.6 * vnoise(x * 0.0017, z * 0.0017 + 7) + 0.45 * vnoise(x * 0.0041 + 9, z * 0.0041)
      );
      A[i] = lerp(A[i], 255 * (1 - open), past);
      A[i + 1] = lerp(A[i + 1], 255 * open, past);
      A[i + 2] *= 1 - past;
      A[i + 3] *= 1 - past;
    }
    const k = four[3];
    if (k < 0.004) {
      B[i] = B[i + 1] = B[i + 2] = B[i + 3] = 0;
      return;
    }
    const y = E.sampleH(x, z),
      gx = E.sampleH(x + 6, z) - y,
      gz = E.sampleH(x, z + 6) - y;
    if (A[i] < 100 && world.treeDensity) {
      // Woods that the game plants tree by tree (the top of the mountain, the foot of the cliff): open woods in the picture
      const trees = world.treeDensity(x, y, z, Math.hypot(gx, gz) / 6);
      A[i] = Math.max(A[i], trees > 0.18 ? 255 * Math.min(0.62, 0.3 + 0.34 * trees) : 0);
    }
    world.color(x, y, z, 6 / Math.sqrt(gx * gx + gz * gz + 36), colour);
    B[i] = 255 * k * Math.sqrt(Math.min(1, Math.max(0, colour.r)));
    B[i + 1] = 255 * k * Math.sqrt(Math.min(1, Math.max(0, colour.g)));
    B[i + 2] = 255 * k * Math.sqrt(Math.min(1, Math.max(0, colour.b)));
    B[i + 3] = 255 * k;
  }
  function picture(w, h, wrap) {
    const t = new THREE.DataTexture(new Uint8ClampedArray(w * h * 4), w, h, THREE.RGBAFormat);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = wrap;
    return t;
  }
  // All the ground that is drawn (the streamed tiles reach farther than the scanned land)
  function wholeMap() {
    const T = world.tiles,
      F = world.far;
    if (!T) return F;
    const s = T.cell * 32 * 2 ** (T.levels - 1), // a root tile, m (32 cells a side: terrain-tiles.js)
      x1 = T.x0 + T.roots[0] * s,
      z1 = T.z0 + T.roots[1] * s;
    return { x0: T.x0, z0: T.z0, x1, z1, gx: Math.round((x1 - T.x0) / 160), gz: Math.round((z1 - T.z0) / 160) };
  }
  function makeGrids() {
    const F = wholeMap();
    grids = GRIDS.map(({ cell, n }) => ({
      cell,
      n,
      blocks: n / BLOCK, // a side
      have: new Map(), // place of a block in the torus -> name() of the block of the land that is in it
      land: picture(n, n, THREE.RepeatWrapping),
      own: picture(n, n, THREE.RepeatWrapping),
      at: new THREE.Vector4(1 / (cell * n), 1 / (cell * n), 0.5 / n, 0.5 / n), // place on the map x, z (m) -> place in the textures: * xy + zw
      size: new THREE.Vector2(n, n)
    }));
    const w = F.gx + 1,
      h = F.gz + 1,
      sx = (F.x1 - F.x0) / F.gx,
      sz = (F.z1 - F.z0) / F.gz,
      all = {
        cell: Math.max(sx, sz),
        land: picture(w, h, THREE.ClampToEdgeWrapping),
        own: picture(w, h, THREE.ClampToEdgeWrapping),
        at: new THREE.Vector4(1 / (sx * w), 1 / (sz * h), (0.5 - F.x0 / sx) / w, (0.5 - F.z0 / sz) / h),
        size: new THREE.Vector2(w, h)
      };
    const A = all.land.image.data,
      B = all.own.image.data;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) read(A, B, F.x0 + i * sx, F.z0 + j * sz, (j * w + i) * 4);
    grids.push(all);
    for (const g of grids) g.land.needsUpdate = g.own.needsUpdate = true;
  }
  const mod = (a, n) => ((a % n) + n) % n;
  const name = (i, j) => (i + 32768) * 65536 + j + 32768;
  let queue = [], // blocks to read: [how soon, grid, i, j], the first one last
    atI = 1e9, // which block the camera was in when the queue was made
    atJ = 1e9,
    patch = null; // one block of land and own, on its way to the graphics chip
  function plan(x, z) {
    queue = [];
    for (let k = 0; k < WHOLE; k++) {
      const g = grids[k],
        size = g.cell * BLOCK,
        ci = Math.round(x / size),
        cj = Math.round(z / size),
        half = g.blocks / 2;
      for (let j = cj - half; j < cj + half; j++)
        for (let i = ci - half; i < ci + half; i++)
          if (g.have.get(mod(j, g.blocks) * g.blocks + mod(i, g.blocks)) !== name(i, j))
            queue.push([Math.hypot((i + 0.5) * size - x, (j + 0.5) * size - z) + k * 1200, k, i, j]);
    }
    queue.sort((a, b) => b[0] - a[0]);
  }
  /* Read what is missing round (x, z), nearest first, for at most ms. Returns true when there is new land. */
  function update(x, z, ms) {
    const s = GRIDS[0].cell * BLOCK; // (the finest grid's blocks lie within those of the others)
    if (Math.round(x / s) !== atI || Math.round(z / s) !== atJ) plan(x, z);
    atI = Math.round(x / s);
    atJ = Math.round(z / s);
    if (!queue.length) return false;
    if (!patch) patch = [0, 1].map(() => picture(BLOCK, BLOCK, THREE.ClampToEdgeWrapping));
    const t0 = performance.now(),
      [A, B] = patch.map(t => t.image.data),
      to = new THREE.Vector2();
    while (queue.length && performance.now() - t0 < ms) {
      const [, k, i, j] = queue.pop(),
        g = grids[k],
        bi = mod(i, g.blocks),
        bj = mod(j, g.blocks),
        size = g.cell * BLOCK;
      for (let b = 0; b < BLOCK; b++)
        for (let a = 0; a < BLOCK; a++) read(A, B, i * size + a * g.cell, j * size + b * g.cell, (b * BLOCK + a) * 4);
      to.set(bi * BLOCK, bj * BLOCK);
      E.renderer.copyTextureToTexture(to, patch[0], g.land);
      E.renderer.copyTextureToTexture(to, patch[1], g.own);
      g.have.set(bj * g.blocks + bi, name(i, j));
    }
    return true;
  }
  // Is all the land between these corners (m) in grid k?
  function ready(k, x0, z0, x1, z1) {
    if (k === WHOLE) return true;
    const g = grids[k],
      size = g.cell * BLOCK;
    for (let j = Math.floor(z0 / size); j <= Math.floor(z1 / size); j++)
      for (let i = Math.floor(x0 / size); i <= Math.floor(x1 / size); i++)
        if (g.have.get(mod(j, g.blocks) * g.blocks + mod(i, g.blocks)) !== name(i, j)) return false;
    return true;
  }

  /* ---------- The hills ---------- */
  // Heights as a texture, from one of the engine's height grids { x0, z0, sx, sz, gx, gz, h }.
  function heights(G) {
    const t = new THREE.DataTexture(G.h, G.gx + 1, G.gz + 1, THREE.RedFormat, THREE.FloatType);
    t.needsUpdate = true;
    return t;
  }
  const HEIGHT = `uniform sampler2D tFar; uniform sampler2D tMid; uniform vec4 uFar; uniform vec4 uMid; uniform vec4 uMap;
vec4 bs(float f) { float g = 1.0 - f; return vec4(g * g * g, 4.0 - 6.0 * f * f + 3.0 * f * f * f, 4.0 - 6.0 * g * g + 3.0 * g * g * g, f * f * f) / 6.0; }
float smoothH(sampler2D t, vec2 g) { // between the points of a height grid, without creases
  ivec2 n = textureSize(t, 0) - 1; vec2 fl = floor(g), f = g - fl; ivec2 i = ivec2(fl); vec4 a = bs(f.x), b = bs(f.y); float s = 0.0;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) s += a[x] * b[y] * texelFetch(t, clamp(i + ivec2(x - 1, y - 1), ivec2(0), n), 0).r;
  return s; }
void main() { vec2 p = uMap.xy + vUv * uMap.zw, m = (p - uMid.xy) * uMid.zw, n = vec2(textureSize(tMid, 0)) - 1.0;
  float h = smoothH(tFar, (p - uFar.xy) * uFar.zw), e = min(min(m.x, n.x - m.x), min(m.y, n.y - m.y));
  if (e > 1.0) h = mix(h, smoothH(tMid, m), smoothstep(1.0, 12.0, e));
  gl_FragColor = vec4(h, 0.0, 0.0, 1.0); }`;
  const HILLS = `uniform sampler2D tH; uniform vec4 uMap; uniform vec3 uSun; uniform float uTop;
float at(vec2 p) { vec2 n = vec2(textureSize(tH, 0)), g = (p - uMap.xy) / uMap.zw * n - 0.5; vec2 f = fract(g); ivec2 i = ivec2(floor(g)), m = ivec2(n) - 1;
  #define T(a, b) texelFetch(tH, clamp(i + ivec2(a, b), ivec2(0), m), 0).r
  return mix(mix(T(0, 0), T(1, 0), f.x), mix(T(0, 1), T(1, 1), f.x), f.y); }
`;
  const SUN = `void main() { vec2 p = uMap.xy + vUv * uMap.zw; float e = uMap.z / vec2(textureSize(tH, 0)).x, h = at(p);
  vec3 n = normalize(vec3(at(p - vec2(e, 0.0)) - at(p + vec2(e, 0.0)), 2.0 * e, at(p - vec2(0.0, e)) - at(p + vec2(0.0, e))));
  float vis = 1.0, t = e;
  for (int i = 0; i < 44; i++) { float y = h + uSun.y * t + 4.0; if (y > uTop) break;
    vis = min(vis, (y - at(p + uSun.xz * t)) / (t * 0.05 + 8.0)); t = t * 1.1 + 12.0; }
  float sky = 0.0;
  for (int a = 0; a < 12; a++) { vec2 d = vec2(cos(float(a) * 0.5236), sin(float(a) * 0.5236)); float up = 0.0;
    for (int i = 0; i < 6; i++) { float r = 60.0 * pow(2.2, float(i)); up = max(up, (at(p + d * r) - h) / r); } sky += 1.0 - up / sqrt(1.0 + up * up); }
  gl_FragColor = vec4(clamp(vis, 0.0, 1.0), sky / 12.0, n.x * 0.5 + 0.5, n.z * 0.5 + 0.5); }`;
  const FORM = `void main() { vec2 p = uMap.xy + vUv * uMap.zw; float h = at(p), a = 0.0, b = 0.0, e = uMap.z / vec2(textureSize(tH, 0)).x;
  for (int i = 0; i < 8; i++) { vec2 d = vec2(cos(float(i) * 0.7854), sin(float(i) * 0.7854)); a += at(p + d * 80.0); b += at(p + d * 330.0); }
  vec2 g = vec2(at(p + vec2(e, 0.0)) - at(p - vec2(e, 0.0)), at(p + vec2(0.0, e)) - at(p - vec2(0.0, e))) / (2.0 * e);
  gl_FragColor = vec4((a / 8.0 - h) / 12.0 + 0.5, (b / 8.0 - h) / 90.0 + 0.5, length(g), h / 1000.0); }`; // (over 0.5: a hollow)
  function makeRelief() {
    const { mid, far } = E.siteParts(),
      W = wholeMap(),
      map = new THREE.Vector4(W.x0, W.z0, W.x1 - W.x0, W.z1 - W.z0),
      w = RELIEF,
      h = Math.round((RELIEF * map.w) / map.z),
      box = G => new THREE.Vector4(G.x0, G.z0, 1 / G.sx, 1 / G.sz),
      high = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.FloatType,
        format: THREE.RedFormat,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false
      }),
      out = () => new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }),
      hasMid = !!mid.h;
    relief = { map, sun: out(), form: out() };
    const tFar = heights(far),
      tMid = hasMid ? heights(mid) : tFar,
      s = E.PAINT_SUN,
      // (over the next frames: X.work in core.js)
      draw = (frag, uniforms, to, pieces, size) => {
        const m = X.pass(frag, uniforms);
        X.drawInPieces(m, to, pieces, X.later('country', size), () => m.dispose());
      };
    draw(
      HEIGHT,
      {
        tFar: { value: tFar },
        tMid: { value: tMid },
        uFar: { value: box(far) },
        uMid: { value: box(hasMid ? mid : far) },
        uMap: { value: map }
      },
      high,
      2,
      0.25
    );
    const u = { tH: { value: high.texture }, uMap: { value: map }, uSun: { value: s }, uTop: { value: world.maxH + 10 } };
    draw(HILLS + SUN, u, relief.sun, 8, 1);
    draw(HILLS + FORM, u, relief.form, 2, 0.5);
    X.work.last('country', () => {
      high.dispose();
      tFar.dispose();
      if (hasMid) tMid.dispose();
    });
  }

  X.countryLand = {
    WHOLE,
    GRIDS,
    grid: k => grids[k],
    relief: () => relief,
    update,
    ready,
    done: () => !queue.length, // nothing left to read round here
    still: (x, z) =>
      !queue.length && Math.abs(x / (GRIDS[0].cell * BLOCK) - atI) <= 0.5 && Math.abs(z / (GRIDS[0].cell * BLOCK) - atJ) <= 0.5,
    // Read the world that is loaded now: its whole map at once (about 0.3 s), the rest with update.
    start() {
      X.countryLand.stop();
      world = E.world;
      makeGrids();
      makeRelief();
    },
    stop() {
      X.work.drop('country');
      for (const g of grids) {
        g.land.dispose();
        g.own.dispose();
      }
      grids = [];
      queue = [];
      atI = atJ = 1e9;
      if (relief) {
        relief.sun.dispose();
        relief.form.dispose();
      }
      relief = null;
    }
  };
})();
