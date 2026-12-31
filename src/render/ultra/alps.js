/* Max graphics: the high mountains (the Jungfrau map, docs/JUNGFRAU-MAX.md). For a world that says so with world.alpine, and on Max only: every
   other world and level is drawn as if this file were not here.

   The ground of such a world is painted from air photos instead of the farmland of country-photo.js. The photos (webp files that load when the
   world is there, 6 MB; until then, or when they cannot be had, the world's own colours stand in) give every meadow, track, ledge and glacier its
   place and colour, one point every 4 m. PAINT turns that into what country.js wants, a colour and how much sun falls on it: it lights the real
   ground (its heights every 10 m, as a texture of slopes made here), lays snow where the world has it and the ground can hold it, makes the woods
   out of single spruces, and adds the grain that is finer than a photo's point.
   A picture from above has nothing to say about a wall: there its points are drawn out down the face. On steep ground the shaders below therefore
   take only the wide colour from it, and the rock itself, beds, joints and ledges, from the baked picture of stone (max-ground.js), laid on from the
   side at three sizes, so that a face keeps its drawing from 10 m to 10 km.

   world.alpine: { base, fine: height grids { x0, z0, step, nx, nz, cells, off, unit }, photos: [{ url, x0, z0, w, h (m) }] (the whole map, then the
   flying area) }.
   X.alps: on() is this world one of them; U the paint's extra values; PAINT; far(sh), near(sh) add the rock to the ground's shaders (country.js).
   To change: the colours in PAINT (linear light), CLIFF (from how steep on it is rock laid on from the side), STONE (its sizes, m).
   Uses: render/ultra/core.js, textures.js (X.pass, X.draw), max-ground.js (the stone), THREE. Used by: render/ultra/country.js, ground.js. */
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine;
  const FORM = 4096, // texels across the map of slopes: 10 m each
    PIECE = 1024, // texels a side of what one draw makes of it
    HIGH = 4400, // m: the height that map can hold
    CLIFF = [0.84, 0.62], // the up part of the ground's normal where the side view of the rock starts, and where it is all there is
    STONE = [12, 57, 260]; // m of face that the baked picture of stone covers, three times over
  const on = () => X.max && !!E.world && !!E.world.alpine;
  const none = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat),
    level = new THREE.DataTexture(new Uint8Array([128, 128, 128, 110]), 1, 1, THREE.RGBAFormat); // (level ground, until the slopes are made)
  level.needsUpdate = true;
  const U = {
    tPhotoA: { value: none }, // the whole map
    tPhotoB: { value: none }, // the flying area
    uPhotoA: { value: new THREE.Vector4(0, 0, 1, 1) }, // corner and size, m
    uPhotoB: { value: new THREE.Vector4(0, 0, 1, 1) },
    uPhotos: { value: 0 }, // 1: they are here
    tSlope: { value: level }, // rg: the normal's x and z, b: hollow or rib, a: height
    uSlope: { value: new THREE.Vector4(0, 0, 1, 1) }
  };

  /* ---------- The ground's slopes ---------- */
  const SLOPES = `uniform sampler2D tBase; uniform sampler2D tFine; uniform vec4 uBase; uniform vec4 uFine; uniform vec2 uBaseH; uniform vec2 uFineH; uniform vec4 uMap;
float pick(sampler2D t, ivec2 i) { return texelFetch(t, clamp(i, ivec2(0), textureSize(t, 0) - 1), 0).r; }
float grid(sampler2D t, vec2 g) { ivec2 i = ivec2(floor(g + 0.5)); vec2 f = g - vec2(i); // (a spline through 3 x 3 points: with less, every step of the grid shows as a terrace)
  vec3 u = vec3(0.5 * (0.5 - f.x) * (0.5 - f.x), 0.75 - f.x * f.x, 0.5 * (0.5 + f.x) * (0.5 + f.x)), v = vec3(0.5 * (0.5 - f.y) * (0.5 - f.y), 0.75 - f.y * f.y, 0.5 * (0.5 + f.y) * (0.5 + f.y)); float h = 0.0;
  for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) h += u[x] * v[y] * pick(t, i + ivec2(x - 1, y - 1));
  return h; }
float at(vec2 p) { vec2 b = (p - uBase.xy) * uBase.zw; float h = uBaseH.x + uBaseH.y * grid(tBase, b); vec2 g = (p - uFine.xy) * uFine.zw, n = vec2(textureSize(tFine, 0)) - 1.0;
  float e = min(min(g.x, n.x - g.x), min(g.y, n.y - g.y)); if (e > 0.0) h = mix(h, uFineH.x + uFineH.y * grid(tFine, g), smoothstep(0.0, 32.0, e)); return h; }
void main() { vec2 p = uMap.xy + vUv * uMap.zw; float h = at(p), a = 0.0;
  vec3 n = normalize(vec3(at(p - vec2(8.0, 0.0)) - at(p + vec2(8.0, 0.0)), 16.0, at(p - vec2(0.0, 8.0)) - at(p + vec2(0.0, 8.0))));
  for (int i = 0; i < 8; i++) a += at(p + 34.0 * vec2(cos(float(i) * 0.7854), sin(float(i) * 0.7854)));
  gl_FragColor = vec4(n.x * 0.5 + 0.5, n.z * 0.5 + 0.5, (a / 8.0 - h) / 24.0 + 0.5, h / ${HIGH.toFixed(1)}); }`;
  let slopes = null,
    making = null; // while its squares are drawn: { next(), stop() }
  function heights(G) {
    const t = new THREE.DataTexture(Float32Array.from(G.cells), G.nx, G.nz, THREE.RedFormat, THREE.FloatType);
    t.needsUpdate = true;
    return t;
  }
  function makeSlopes({ base, fine }) {
    const F = fine || base,
      a = heights(base),
      b = fine ? heights(fine) : a,
      w = (base.nx - 1) * base.step,
      h = (base.nz - 1) * base.step,
      map = new THREE.Vector4(base.x0, base.z0, w, h),
      box = G => ({ value: new THREE.Vector4(G.x0, G.z0, 1 / G.step, 1 / G.step) }),
      span = G => ({ value: new THREE.Vector2(G.off, G.unit) });
    slopes = new THREE.WebGLRenderTarget(FORM, Math.round((FORM * h) / w), {
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
      depthBuffer: false
    });
    const m = X.pass(SLOPES, {
      tBase: { value: a },
      tFine: { value: b },
      uBase: box(base),
      uFine: box(F),
      uBaseH: span(base),
      uFineH: span(F),
      uMap: { value: map }
    });
    slopes.scissorTest = true;
    // One square of it a frame: all in one draw would keep the graphics card busy for too long
    const done = () => {
      m.dispose();
      a.dispose();
      if (fine) b.dispose();
    };
    let n = 0;
    const across = Math.ceil(slopes.width / PIECE),
      count = across * Math.ceil(slopes.height / PIECE);
    making = {
      stop: done,
      next() {
        slopes.scissor.set((n % across) * PIECE, Math.floor(n / across) * PIECE, PIECE, PIECE);
        slopes.texture.generateMipmaps = ++n === count; // (the smaller copies, once, at the end)
        X.draw(m, slopes);
        E.renderer.setRenderTarget(null);
        if (n < count) return;
        done();
        making = null;
        U.tSlope.value = slopes.texture;
        U.uSlope.value.copy(map);
        ready();
      }
    };
  }
  // Slopes and photos both there: now the mountains can be painted. (Until then the last picture stays, or the world's own colours.)
  function ready() {
    if (making || waiting) return;
    U.uPhotos.value = photos.length ? 1 : 0;
    X.country.repaint();
  }

  /* ---------- The photos ---------- */
  let photos = [], // their textures
    waiting = false, // while they load
    others = null, // see with()
    asked = 0; // the number of the latest load: an earlier one that comes in late is thrown away
  async function picture(url) {
    const answer = await fetch(url + SW.fresh);
    if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
    const t = new THREE.Texture(await createImageBitmap(await answer.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
    t.flipY = false; // (its first row is the north edge, and so is v = 0)
    t.internalFormat = 'SRGB8_ALPHA8';
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 4;
    t.onUpdate = () => t.image.close && t.image.close(); // (on the graphics card now: 85 MB of memory back)
    t.needsUpdate = true;
    return t;
  }
  async function loadPhotos(list) {
    const mine = ++asked;
    waiting = true;
    try {
      const came = await Promise.all(list.map(p => picture(p.url)));
      await others; // (the towns: one repaint for both)
      if (mine !== asked) return came.forEach(t => t.dispose());
      photos = came;
      [U.tPhotoA.value, U.tPhotoB.value] = came;
      [U.uPhotoA, U.uPhotoB].forEach((u, i) => u.value.set(list[i].x0, list[i].z0, list[i].w, list[i].h));
    } catch (e) {
      if (mine !== asked) return;
      console.warn('The mountains are drawn without their photos: ' + e.message); // (a page opened from the disk may not read them)
    }
    waiting = false;
    ready();
  }

  /* ---------- The paint ---------- */
  // The uniforms and the functions up to `struct Plot` are country-photo.js's own (paint()).
  const PAINT = `
uniform sampler2D tPhotoA; uniform sampler2D tPhotoB; uniform vec4 uPhotoA; uniform vec4 uPhotoB; uniform float uPhotos; uniform sampler2D tSlope; uniform vec4 uSlope;
// A picture between its points without squares (Catmull-Rom would ring at a roof's edge: this is a B-spline, mixed with the plain look-up for bite)
vec3 smoothly(sampler2D t, vec2 u, float l) { if (l > 0.0) return textureLod(t, u, l).rgb;
  vec2 n = vec2(textureSize(t, 0)), g = u * n - 0.5, f = fract(g); g -= f; vec2 e = 1.0 - f, w0 = e * e * e / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0, a = w0 + w1, b = 1.0 - a;
  vec2 p = (g - 0.5 + w1 / a) / n, q = (g + 1.5 + w3 / b) / n;
  vec3 s = (textureLod(t, p, 0.0).rgb * a.x + textureLod(t, vec2(q.x, p.y), 0.0).rgb * b.x) * a.y + (textureLod(t, vec2(p.x, q.y), 0.0).rgb * a.x + textureLod(t, q, 0.0).rgb * b.x) * b.y;
  return max(mix(s, textureLod(t, u, 0.0).rgb, 0.45), 0.0); }
vec3 photo(vec2 p, float wide) { // wide: the size it is averaged over, m
  vec2 a = (p - uPhotoA.xy) / uPhotoA.zw, b = (p - uPhotoB.xy) / uPhotoB.zw; float e = min(min(b.x, 1.0 - b.x), min(b.y, 1.0 - b.y)), k = smoothstep(0.0, 0.03, e);
  vec3 c = vec3(0.0); if (k < 1.0) c = smoothly(tPhotoA, a, max(log2(wide / 16.0), 0.0)); if (k > 0.0) c = mix(c, smoothly(tPhotoB, b, max(log2(wide / 4.0), 0.0)), k); return c; }
float lum(vec3 c) { return dot(c, vec3(0.25, 0.65, 0.1)); }
void main() {
  vec2 p = uOff + gl_FragCoord.xy * uPix;
  vec2 wob = 6.0 * vec2(vn(p / 34.0), vn(p / 34.0 + 9.0)) + 2.2 * vec2(vn(p / 9.0 + 3.0), vn(p / 9.0 + 5.0)); wob *= max(1.0, uCell / 22.0);
  vec4 L = soft4(tLand, (p + wob) * uAt.xy + uAt.zw), own4 = soft4(tOwn, (p + wob * 0.8) * uAt.xy + uAt.zw); vec3 own = own4.rgb / max(own4.a, 0.01); own *= own;
  vec4 hill = texture2D(tSun, (p - uMap.xy) / uMap.zw), S = textureLod(tSlope, (p - uSlope.xy) / uSlope.zw, max(log2(uPix / 10.0), 0.0));
  vec3 n = vec3(S.r * 2.0 - 1.0, 0.0, S.g * 2.0 - 1.0); n.y = sqrt(max(0.02, 1.0 - dot(n, n))); float cave = (S.b - 0.5) * 2.0, high = S.a * ${HIGH.toFixed(1)}, sun = 1.0, sky = 1.0;
  vec3 ph = mix(own * 1.6, photo(p, uPix), uPhotos), around = mix(ph, photo(p, max(uPix, 48.0)), uPhotos);
  float l = lum(ph), l0 = lum(around), green = swGreen(ph), rocky = 1.0 - smoothstep(0.1, 0.5, swGreen(around));

  // The photo's tones are those of a print: back to how much light the ground really throws back. Meadows a tenth, limestone a quarter
  vec3 col = ph * mix(0.44, 0.7, smoothstep(0.2, 0.45, l)); float g = lum(col); col = max(mix(vec3(g), col, mix(1.22, 0.75, rocky)), 0.0);
  float a = nz(p, 24.0), b = nz(p.yx + 40.0, 5.0), c = nz(p, 2.2);
  col *= mix(1.0, 0.8 + 0.4 * (0.5 * a + 0.5 * b), fine(9.0)) * mix(1.0, 0.88 + 0.24 * c, fine(4.0)); // the grain under a photo's point
  float broken = textureLod(tGround, p / 41.0, max(log2(uPix * 25.0), 0.0)).g; col *= mix(1.0, 0.72 + 0.62 * broken, rocky * fine(12.0)); // stones and slabs

  // Snow: where the world has it, off the walls, longer in the hollows than on the ribs. Its drawing (crevasses, the glacier's bands) is the photo's
  float has = smoothstep(0.3, 0.72, min(own.r, own.b)), holds = smoothstep(0.42, 0.66, n.y + 0.16 * cave + 0.1 * (a - 0.5)), white = smoothstep(0.36, 0.5, l) * (1.0 - green) * smoothstep(2300.0, 2900.0, high + 300.0 * (a - 0.5));
  float snow = smoothstep(0.3, 0.6, max(has * 0.95, 0.75 * white) * holds + 0.5 * (l - l0) + 0.18 * (nz(p, 11.0) - 0.5));
  if (snow > 0.0) {
    float drawn = clamp(pow((l + 0.03) / (l0 + 0.03), 0.8), 0.5, 1.25), old = smoothstep(3300.0, 2650.0, high + 350.0 * (nz(p, 210.0) - 0.5)); // old: bare ice, gray with dust
    vec3 firn = vec3(0.79, 0.835, 0.89) * (0.96 + 0.06 * nz(p, 90.0)), ice = mix(vec3(0.42, 0.52, 0.6), ph * vec3(0.86, 0.98, 1.1), 0.55), s = mix(firn, ice, old * 0.8) * drawn;
    float tilt = length(n.xz), crack = 0.0; // crevasses: across the fall of the ice, where it bends over
    if (uPix < 9.0) { vec2 d = n.xz / max(tilt, 0.02); float v = dot(p, d) + 9.0 * vn(p / 45.0) + 3.0 * vn(p / 13.0), k = v / 19.0, i = floor(k); float w = abs(fract(k) - 0.5) * 19.0;
      crack = cover(w, 1.1 + 1.2 * hs(ivec2(int(i), 3))) * smoothstep(0.52, 0.7, nz(p + i * 13.0, 60.0)) * smoothstep(0.16, 0.28, tilt) * (1.0 - smoothstep(0.55, 0.75, tilt)) * smoothstep(0.02, -0.12, cave); }
    s = mix(s, vec3(0.13, 0.27, 0.38), crack * 0.8); s *= 1.0 - 0.05 * fine(8.0) * (textureLod(tGround, vec2(p.x + p.y * 0.3, p.y * 3.1) / 60.0, max(log2(uPix * 17.0), 0.0)).a - 0.5) * 2.0; // the wind's ripples
    col = mix(col, s, snow); }

  // The woods: spruce, crown by crown, in the photo's own greens
  float wk = smoothstep(0.36, 0.44, L.x) * (1.0 - snow), up = max(log2(uPix * 2.0) - 0.35, 0.0); vec4 top = textureLod(tPine, p / 1024.0, up); top.r = min(1.0, top.r * 1.3);
  vec3 needle = mix(vec3(0.03, 0.05, 0.026), clamp(around * vec3(0.42, 0.44, 0.4), 0.0, 0.052), 0.5) * (0.74 + 0.5 * mix(top.b, 0.5, 0.35)) * (0.85 + 0.3 * nz(p, 90.0)); needle.g = min(needle.g, 0.053);
  { float slope = uSun.y / max(length(uSun.xz), 0.05), shut = 0.0, far = min(17.0 / slope, 60.0); vec2 away = normalize(uSun.xz + 1e-5); // the shadow on the ground beside them
    if (uPix < 10.0 && wk < 1.0) { for (int i = 1; i <= 5; i++) { float t = far * float(i) / 5.0; vec2 q = p + away * t; float h = smoothstep(0.32, 0.5, texture2D(tLand, (q + wob) * uAt.xy + uAt.zw).r) * (9.0 + 7.0 * textureLod(tPine, q / 1024.0, up).a); shut = max(shut, smoothstep(-1.5, 1.5, h - slope * t)); }
      sun *= 1.0 - 0.85 * shut * fine(max(far, 4.0) * 1.6); } }
  col = mix(col, needle, wk); sun = mix(sun, top.r, wk); sky = mix(sky, top.g, wk);

  // Sun and sky
  float ndl = max(dot(n, uSun), 0.0); sky *= mix(1.0, 0.78, clamp(cave * 1.6, 0.0, 1.0) * (1.0 - wk)) * mix(0.55, 1.0, smoothstep(0.35, 0.95, hill.g));
#ifdef DAY // (as in country-photo.js)
  ndl = min(ndl / uSun.y, 2.2) * uDay.x; ndl = mix(ndl, mix(uDay.x, ndl, 0.8), wk); sun *= ndl * uDay.y;
#else
  ndl = mix(ndl, mix(uSun.y, ndl, 0.8), wk); sun *= hill.r * ndl;
#endif
  float w = smoothstep(0.42, 0.56, L.w); col = mix(col, clamp(around * vec3(0.2, 0.27, 0.27), 0.004, 0.12), w); sky = mix(sky, 1.0, w); // the lakes, milky with the glaciers' dust
  gl_FragColor = vec4(max(col * sky, 0.0), mix(0.88 * clamp(sun, 0.0, 1.0), 1.0, w)); }`;
  function paint(farmland) {
    const at = farmland.indexOf('struct Plot');
    if (at < 0) throw new Error('alps.js: country-photo.js has no "struct Plot" any more');
    return farmland.slice(0, at) + PAINT;
  }

  /* ---------- Rock from the side ---------- */
  // swCrag(p, n, k): what the stone does to the light at the place p on a face n: 1 on average. k: how steep, 0..1; tilt: which way it leans
  const CRAG = `uniform sampler2D m_rock;
float swCragOne(vec2 q, vec2 dx, vec2 dy) { float s = 1.0; // (its beds are bent and dip a little, or they would run across a face like courses of brick; much apart from each other they would look woven)
${STONE.map((m, i) => {
  const a = [0.1, 0.2, 0.14][i],
    turn = `mat2(${Math.cos(a).toFixed(3)}, ${Math.sin(a).toFixed(3)}, ${(-Math.sin(a)).toFixed(3)}, ${Math.cos(a).toFixed(3)})`,
    bend = `${(m * 0.24).toFixed(1)} * vec2(sin(q.y / ${(m * 0.61).toFixed(1)} + 1.7 * sin(q.x / ${(m * 1.7).toFixed(1)})), sin(q.x / ${(m * 0.83).toFixed(1)} + 2.1 * sin(q.y / ${(m * 1.3).toFixed(1)} + q.x / ${(m * 3.1).toFixed(1)})))`;
  return `  { const mat2 T = ${turn}; vec2 u = T * (q + ${bend}) + ${(i * 37).toFixed(1)}; vec4 r = textureGrad(m_rock, u / ${m.toFixed(1)}, T * dx / ${m.toFixed(1)}, T * dy / ${m.toFixed(1)}); s *= mix(1.0, (0.42 + 0.7 * r.g) * (0.62 + 0.76 * r.b), ${[0.45, 0.42, 0.42][i].toFixed(2)}); }`;
}).join('\n')}
  return s; }
float swCrag(vec3 p, vec3 n, vec3 dx, vec3 dy) { vec2 w = n.xz * n.xz; w /= max(w.x + w.y, 1e-4); w = smoothstep(0.3, 0.7, w); float s = 0.0;
  if (w.x > 0.0) s += w.x * swCragOne(p.zy, dx.zy, dy.zy); if (w.y > 0.0) s += w.y * swCragOne(p.xy, dx.xy, dy.xy); return s; }
// The picture from above on a wall: its colour from a wide patch, so that no point of it is drawn out down the face; ph: the picture as it is
vec4 swWallOf(vec4 ph, vec3 p, vec3 n, float up) {
  vec3 dx = dFdx(p), dy = dFdy(p); float k = smoothstep(${CLIFF[0].toFixed(2)}, ${CLIFF[1].toFixed(2)}, up); if (k <= 0.0 || ph.a > 0.95) return ph;
  vec4 wide = swPhoto(p.xz, vec2(14.0, 0.0), vec2(0.0, 14.0)); float bare = (1.0 - smoothstep(0.02, 0.09, wide.g - wide.r)) * step(0.06, wide.g) , s = swCrag(p, n, dx, dy), white = smoothstep(0.22, 0.4, wide.g);
  vec4 c = vec4(mix(ph.rgb, wide.rgb, 0.75 * k), mix(ph.a, wide.a, 0.6 * k)); float m = k * mix(0.45, 1.0, bare) * (1.0 - 0.95 * white);
  c.rgb *= mix(1.0, s, 0.8 * m); c.a = min(c.a * mix(1.0, s, 0.55 * m), 0.88); return c; }
`;
  const stone = sh => {
    sh.uniforms.m_rock = X.maxGround.uniforms().m_rock;
  };

  X.alps = {
    on,
    side: { value: 1 }, // for the sheet of treetops (country.js): 0 where steep woods are mountain sides, not the edge of a wood
    // Something else that must be there before the ground is painted from the photos: a promise
    with: p => (others = p.catch(e => console.warn(e.message))),
    busy: () => waiting || !!making, // are its pictures still on the way? (for the tests)
    U,
    paint,
    // The far ground: its look-up of the picture, `call`, goes through swWallOf. sh must have vGPos and swPhoto already
    far(sh, call) {
      stone(sh);
      sh.vertexShader =
        'varying vec3 vAlpN;\n' +
        sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vAlpN = mat3(modelMatrix) * objectNormal;');
      sh.fragmentShader =
        'varying vec3 vAlpN;\n' +
        sh.fragmentShader
          .replace('void main() {', CRAG + 'void main() {')
          .replace(call, `swWallOf(${call}, vGPos, normalize(vAlpN), normalize(vAlpN).y)`);
    },
    /* The near ground (vGNor: its normal). Its own colours are the world's, a guess from the kind of ground; the picture knows better, so they are drawn
       toward it: `base` keeps its grain and takes the picture's mean colour round the place. */
    near(sh) {
      sh.fragmentShader = sh.fragmentShader
        .replace(
          'void main() {',
          (/uniform sampler2D m_rock;/.test(sh.fragmentShader) ? CRAG.replace('uniform sampler2D m_rock;', '') : (stone(sh), CRAG)) +
            'void main() {'
        )
        .replace(
          'vec4 ph = swPhoto(swP, swA, swB);',
          'vec4 ph = swWallOf(swPhoto(swP, swA, swB), vGPos, normalize(vGNor), normalize(vGNor).y);'
        )
        .replace(
          'diffuseColor.rgb = base; }',
          `{ vec4 ph = swPhoto(vGPos.xz, vec2(9.0, 0.0), vec2(0.0, 9.0)); vec3 was = max(swNatural(vColor, green, dry), 0.004); if (ph.a < 0.95) base *= mix(vec3(1.0), clamp(ph.rgb / was, 0.35, 2.6), 0.8 * (1.0 - woods)); }
  diffuseColor.rgb = base; }`
        );
    }
  };

  /* ---------- On and off ---------- */
  let was = false;
  function free() {
    asked++;
    if (making) making.stop();
    making = null;
    if (slopes) slopes.dispose();
    slopes = null;
    for (const t of photos) t.dispose();
    photos = [];
    U.tPhotoA.value = U.tPhotoB.value = none;
    U.tSlope.value = level;
    U.uPhotos.value = 0;
  }
  function follow() {
    const now = on();
    X.alps.side.value = now ? 0 : 1;
    free();
    if (now) {
      makeSlopes(E.world.alpine);
      loadPhotos(E.world.alpine.photos);
    }
    if (now !== was) X.remakeGround(); // (its shader is another one there)
    was = now;
  }
  X.parts.push({ set: follow, world: follow, frame: () => making && making.next() });
})();
