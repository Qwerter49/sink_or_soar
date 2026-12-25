/* Max graphics, the far country, part 1: what the land is, as textures.
   country-photo.js paints a picture of the country from the air (country.js shows it); this file gives it what it paints from, read once from the
   world's own functions, so woods, fields, towns and water lie where the game has them:
     grids    the land round the camera: what covers it every 8 m (4 km round), every 24 m (18 km), every 48 m (34 km), and every 160 m for the whole map.
              Two textures each: land = woods, open fields, built up, water; own = the world's own colour (square root, times its weight) and the
              weight of it: 1 where a place is laid out by hand (the slope below launch, the LZ).
     relief   the hills of the whole map, one point every ~45 m: sun = in the sun or in a hill's shadow, how much sky it sees, which way it leans;
              form = hollow or ridge (small and large), steepness, height.
   The fine grids move with the camera. A grid is a torus: the point at x lies at column (x / cell) mod n, so when the camera moves only
   the new edge is read, a few blocks a frame (update). Reading one point takes 1 to 2 microseconds.
   To change: GRIDS (cell m, n points a side: a multiple of BLOCK).
   Uses: render/ultra/core.js, textures.js (X.pass, X.draw), world/engine-world.js (sampleH, siteParts, the world's canopy, land and color), THREE.
   Used by: render/ultra/country.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine;
  const GRIDS = [
      { cell: 8, n: 640 },
      { cell: 24, n: 768 },
      { cell: 48, n: 704 }
    ],
    BLOCK = 32, // points a side of the pieces a grid is read in
    RELIEF = 2048, // points across the map
    WHOLE = GRIDS.length; // the number of the whole map's grid in the list

  /* ---------- What covers the ground ---------- */
  let grids = [],
    world = null,
    relief = null;
  const four = [0, 0, 0, 0],
    colour = new THREE.Color();
  // The land at (x, z), into place i (bytes) of the two pictures of grid g.
  function read(g, x, z, i) {
    const A = g.land.image.data,
      B = g.own.image.data;
    if (world.land) world.land(x, z, four);
    else four[0] = four[1] = four[2] = four[3] = 1; // (a world that does not say: its colours decide)
    A[i] = 255 * world.canopy(x, z);
    A[i + 1] = 255 * four[0];
    A[i + 2] = 255 * four[1];
    A[i + 3] = 255 * four[2];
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
  function makeGrids() {
    const F = world.far;
    grids = GRIDS.map(({ cell, n }) => ({
      cell,
      n,
      blocks: n / BLOCK, // a side
      have: new Map(), // place of a block in the torus -> the block of the land that is in it: 'i,j'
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
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) read(all, F.x0 + i * sx, F.z0 + j * sz, (j * w + i) * 4);
    all.land.needsUpdate = all.own.needsUpdate = true;
    grids.push(all);
  }
  const mod = (a, n) => ((a % n) + n) % n;
  /* Read what is missing round (x, z), nearest first, for at most ms. Returns the pieces of land that are new: [{ grid, x0, z0, x1, z1 }] (m). */
  let at = '';
  function update(x, z, ms) {
    const want = [],
      fresh = [],
      now = GRIDS.map(g => Math.round(x / (g.cell * BLOCK)) + ',' + Math.round(z / (g.cell * BLOCK))).join(' ');
    if (now === at) return fresh; // (everything is there)
    for (let k = 0; k < WHOLE; k++) {
      const g = grids[k],
        size = g.cell * BLOCK,
        ci = Math.round(x / size),
        cj = Math.round(z / size),
        half = g.blocks / 2;
      for (let j = cj - half; j < cj + half; j++)
        for (let i = ci - half; i < ci + half; i++)
          if (g.have.get(mod(j, g.blocks) * g.blocks + mod(i, g.blocks)) !== i + ',' + j)
            want.push([Math.hypot((i + 0.5) * size - x, (j + 0.5) * size - z) + k * 1200, k, i, j]);
    }
    if (!want.length) at = now;
    want.sort((a, b) => a[0] - b[0]);
    const t0 = performance.now();
    for (const [, k, i, j] of want) {
      if (performance.now() - t0 > ms) break;
      const g = grids[k],
        bi = mod(i, g.blocks),
        bj = mod(j, g.blocks),
        size = g.cell * BLOCK;
      for (let b = 0; b < BLOCK; b++)
        for (let a = 0; a < BLOCK; a++)
          read(g, i * size + a * g.cell, j * size + b * g.cell, ((bj * BLOCK + b) * g.n + bi * BLOCK + a) * 4);
      g.have.set(bj * g.blocks + bi, i + ',' + j);
      g.land.needsUpdate = g.own.needsUpdate = true;
      fresh.push({ grid: k, x0: i * size, z0: j * size, x1: (i + 1) * size, z1: (j + 1) * size });
    }
    return fresh;
  }
  // Is all the land between these corners (m) in grid k?
  function ready(k, x0, z0, x1, z1) {
    if (k === WHOLE) return true;
    const g = grids[k],
      size = g.cell * BLOCK;
    for (let j = Math.floor(z0 / size); j <= Math.floor(z1 / size); j++)
      for (let i = Math.floor(x0 / size); i <= Math.floor(x1 / size); i++)
        if (g.have.get(mod(j, g.blocks) * g.blocks + mod(i, g.blocks)) !== i + ',' + j) return false;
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
      map = new THREE.Vector4(far.x0, far.z0, far.x1 - far.x0, far.z1 - far.z0),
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
      s = E.SUN_DIR,
      draw = (frag, uniforms, to) => {
        const m = X.pass(frag, uniforms);
        X.draw(m, to);
        m.dispose();
      };
    draw(
      HEIGHT,
      { tFar: { value: tFar }, tMid: { value: tMid }, uFar: { value: box(far) }, uMid: { value: box(hasMid ? mid : far) }, uMap: { value: map } },
      high
    );
    const u = { tH: { value: high.texture }, uMap: { value: map }, uSun: { value: s }, uTop: { value: world.maxH + 10 } };
    draw(HILLS + SUN, u, relief.sun);
    draw(HILLS + FORM, u, relief.form);
    high.dispose();
    tFar.dispose();
    if (hasMid) tMid.dispose();
    E.renderer.setRenderTarget(null);
  }

  X.countryLand = {
    WHOLE,
    GRIDS,
    grid: k => grids[k],
    relief: () => relief,
    update,
    ready,
    // Read the world that is loaded now: its whole map at once (about 0.3 s), the rest with update.
    start() {
      X.countryLand.stop();
      world = E.world;
      makeGrids();
      makeRelief();
    },
    stop() {
      for (const g of grids) {
        g.land.dispose();
        g.own.dispose();
      }
      grids = [];
      at = '';
      if (relief) {
        relief.sun.dispose();
        relief.form.dispose();
      }
      relief = null;
    }
  };
})();
