/* Ultra graphics: volumetric cumulus. The worlds still make, move, grow and fade their clouds as groups of flat puffs (world/worlds/site-air.js,
   valley-thermals.js), and lift, shadows and cloud base go by those. Here the flat puffs are hidden and the same clouds are drawn as solid
   bodies of cloud, in the same places and at the same size.

   How: every frame all puffs are stamped from above onto a small map round the camera (r: how deep inside a cloud, g: how high its top is over
   base, km, b: how low its underside hangs there, 0 high .. 1 low). The cloud pass (half resolution) then walks along each pixel's view
   through the layer from TATTERS.deep under base to TALL above it: where the map has a cloud, 3D noise cuts the billows out of it, and a few
   steps toward the sun tell how lit it is. A second small map holds how far it is to the nearest cloud, so the walk crosses clear air in long
   strides: without it a view along the layer uses up its steps after 2.5 km, and the clouds beyond are missing. The first map also gives the
   shadows on the ground (SW.cloudShade, render/cloud-shade.js) and the sunbeams between them in the haze.

   The underside is not flat: it rolls up and down by SAG in slow waves, curls up toward the cloud's edge, and torn cloud (TATTERS) hangs under
   it. The lift (src/world/cloud-air.js) and the shadows still go by the one cloud base.

   The wisps, tiny low cumulus and fog of world/cloud-detail.js are too small for the map. They stay billboards (render/cloud-puffs.js), which
   post.js lays over this picture; HIDE_GLSL tells them how much of a volumetric cloud stands in front of them.

   Max draws its clouds with clouds-max.js instead of the cloud pass here, from the same map, which then is finer, has lobed puffs instead of
   round ones (MAX in the stamps' shader) and heads of different heights (towers), and gives sharper shadows (uRim). Its b is another thing:
   how many km inside a cloud a place is, and under 0 how far off the next cloud is. Small scraps of cloud at base are stamped too (scrap).

   To change: SAG and TATTERS (the underside), DENSE (thicker, harder clouds), STEPS (quality against speed), PUFF_UP (taller clouds), BEAMS
   (stronger sunbeams).
   Uses: render/ultra/core.js, textures.js, render/glory.js (your shadow and the rings round it), world/engine-world.js (E.puffSets), util/util.js, THREE. Used by: render/ultra/post.js, render/cloud-shade.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    { hash, lerp } = SW.util,
    MAP = 512, // px
    MAX_MAP = 1024, // px: the same on Max
    FREE = 256, // px: the map of clear air
    HALF = 16000, // m from the camera to the map's edge
    MAX = 4000, // puffs
    TALL = 760, // m
    GROW = 55, // m: how much wider and taller Max stamps a puff, as its billows are cut out of it (BITE in clouds-max.js)
    AROUND = 320, // m: Max: how far round a puff the map tells the way to it, for long strides through clear air
    PUFF_UP = 1.7, // a puff's height over base, in its radii
    SAG = 58, // m: how far the underside rolls above and below cloud base
    TATTERS = { deep: 210, thick: 0.75 }, // torn cloud under the underside: down to how far below cloud base (m), and how thick, 0 none .. 1
    DENSE = 0.045, // 1/m
    STEPS = 200, // the most steps along one view (about 60 on average; only a view along a row of clouds needs so many)
    BEAMS = 0.5;
  const U = {
    tMap: { value: null },
    uMap: { value: new THREE.Vector4(0, 0, 0.5 / HALF, 1829) }, // the map's centre x and z, 1 / its width, cloud base height
    uRim: { value: new THREE.Vector3(0.03, 0.42, 0) }, // how deep under a cloud its shadow begins and is full; z: 0 = by r of the map, 1 = by b (Max)
    uBeams: { value: BEAMS }, // how strong the sunbeams are; 0: switched off (beams below)
    uLowY: { value: -1e4 } // Max: the base of the tiny low clouds (m), which shade the ground below it (channel a of the map; clouds-max.js)
  };
  const SHADE_GLSL = `uniform sampler2D tMap; uniform vec4 uMap; uniform float uLowY; uniform vec3 uRim;
float swShade(vec3 p) { // 0 in the sun .. 1 under a cloud
  if (p.y > uMap.w) return 0.0;
  vec2 q = (p.xz + uSunD.xz * (uMap.w + 60.0 - p.y) / max(uSunD.y, 0.15) - uMap.xy) * uMap.z;
  vec2 e = smoothstep(0.5, 0.42, abs(q));
  vec4 m = texture2D(tMap, q + 0.5);
  // (the last factor: a sun close to the horizon throws no more shadows of clouds. 1 from 30 degrees up; as SHADOW_FADE in day-light.js)
  return max(smoothstep(uRim.x, uRim.y, uRim.z > 0.5 ? m.b : m.r), p.y < uLowY ? 0.8 * smoothstep(0.03, 0.5, m.a) : 0.0) * e.x * e.y * smoothstep(0.1, 0.5, uSunD.y);
}
`;
  // What the cloud pass and the small clouds both need: how deep inside a cloud a point is, 0..1, before the billows are cut out.
  // up: height over the underside at that spot (m); h: height over cloud base, 1 = the cloud's top; m: the map there.
  const INSIDE_GLSL = `float inside(vec3 p, out float h, out float up, out vec3 m) {
  m = texture2D(tMap, (p.xz - uMap.xy) * uMap.z + 0.5).rgb;
  float top = max(m.g * 1000.0, 40.0); up = p.y - uMap.w; h = up / top;
  if (m.r < 0.004 || h > 1.0) return 0.0;
#ifndef MAX
  up += min((m.b - 0.5) * ${(2 * SAG).toFixed(1)}, top * 0.3) - 45.0 * (1.0 - smoothstep(0.0, 0.45, m.r)); // low where b is high, and up at the edges
#endif
  return min(min(m.r * 2.1, (1.0 - h) * 1.7), 1.0) * smoothstep(-0.02, 0.09, up / top);
}
`;
  // swClear(from, to): how much of a small thing at `to` still shows past the big clouds, 1 = all. 12 steps through the cloud layer, no billows.
  const HIDE_GLSL = `uniform sampler2D tMap; uniform vec4 uMap;
#ifdef MAX
  #define HIDE_K 0.06
#else
  #define HIDE_K 0.02
#endif
${INSIDE_GLSL}float swClear(vec3 from, vec3 to) {
  vec3 v = to - from, m; float y0 = uMap.w - ${SAG.toFixed(1)}, y1 = uMap.w + ${TALL.toFixed(1)}, a = 0.0, b = 1.0, sum = 0.0, h, up;
  if (abs(v.y) > 0.01) { float p = (y0 - from.y) / v.y, q = (y1 - from.y) / v.y; a = max(a, min(p, q)); b = min(b, max(p, q)); }
  else if (from.y < y0 || from.y > y1) return 1.0;
  if (b <= a) return 1.0;
  for (int i = 0; i < 12; i++) sum += smoothstep(0.35, 0.8, inside(from + v * mix(a, b, (float(i) + 0.5) / 12.0), h, up, m));
  return exp(-sum / 12.0 * (b - a) * length(v) * HIDE_K);
}
float swUnder(vec3 p, vec3 sun) { // 0 in the sun .. 1 in the shadow of a big cloud, or under or in one
  vec2 q = (p.xz + sun.xz * max(uMap.w + 60.0 - p.y, 0.0) / max(sun.y, 0.15) - uMap.xy) * uMap.z, e = smoothstep(0.5, 0.42, abs(q));
  return smoothstep(0.03, 0.42, texture2D(tMap, q + 0.5).r) * e.x * e.y;
}
`;
  const uFree = { value: null },
    uFlow = { value: new THREE.Vector3() }; // Max: how far the noise has moved with the wind, m (clouds-max.js)
  X.clouds = { U, uFlow, SHADE_GLSL, HIDE_GLSL, uFree, CELL: (2 * HALF) / FREE };
  X.clouds.beams = on => (U.uBeams.value = on ? BEAMS : 0); // SUNBEAMS in GRAPHICS SETTINGS (render/gfx-options.js)

  /* ---------- The map of puffs ---------- */
  const at = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage), // x, z, radius, strength
    tall = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage), // m: the puff's top over base
    geo = new THREE.InstancedBufferGeometry(),
    puffs = (X.clouds.puffs = { at, tall, n: 0 }); // n: how many of them are in use (render/glory.js reads these too)
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('at', at);
  geo.setAttribute('tall', tall);
  const stamps = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { uMap: U.uMap, uFlow, tGround: { value: null } },
      vertexShader: `attribute vec4 at; attribute float tall; uniform vec4 uMap; varying vec3 vP; varying float vR;
#ifdef MAX
  varying vec3 vW;
#endif
void main() { vec2 to = position.xy;
#ifdef MAX
  float R = at.z + GROW * at.w; to *= 1.0 + AROUND / R; vW = vec3(at.xy + to * R, R); // (room for the bent outline and the air round it)
#else
  float R = at.z;
#endif
  vP = vec3(to, at.w); vR = tall; gl_Position = vec4((at.xy - uMap.xy + to * R) * uMap.z * 2.0, 0.0, 1.0); }`,
      /* On Max a puff is no round disc: noise bends its outline and raises and lowers its top, so that clouds and their shadows get lobes,
         bays and several heads. The noise goes with the wind, as the clouds do. */
      fragmentShader: `varying vec3 vP; varying float vR;
#ifdef MAX
  varying vec3 vW; uniform sampler2D tGround; uniform vec3 uFlow;
#endif
void main() { vec2 p = vP.xy; float top = vR;
#ifdef MAX
  vec2 w = vW.xy + uFlow.xz; p += (vec2(texture2D(tGround, w / 1900.0, 1.0).a, texture2D(tGround, w.yx / 1900.0 + 0.37, 1.0).a) - 0.5) * 0.62;
  top *= 0.55 + 0.7 * smoothstep(0.3, 0.72, texture2D(tGround, w / 1450.0 + 0.61, 1.5).a); // (smooth: heads are round)
#endif
  float d = 1.0 - dot(p, p);
#ifdef MAX
  if (d <= 0.0) { gl_FragColor = vec4(0.0, 0.0, vW.z * (1.0 - length(p)) * 0.001, 0.0); return; } // (clear air: km to the rim, under 0)
#endif
  if (d <= 0.0) discard;
  float r = d;
#ifdef MAX
  r = clamp(d + (texture2D(tGround, w / 760.0 + 0.2).a - 0.5) * 0.3 * d * (2.0 - d), 0.001, 1.0); // (a ragged rim)
#endif
  gl_FragColor = vec4(r * vP.z, sqrt(d) * top * 0.001 * (0.35 + 0.65 * vP.z), 0.0, 0.0);
#ifdef MAX
  gl_FragColor.g *= sqrt(d) * (2.0 - d); // (a round shoulder: a dome that ended in a wall would show as straight edges where two puffs meet)
  gl_FragColor.b = vW.z * (1.0 - sqrt(1.0 - r * vP.z)) * 0.001; // km in from the rim
#endif
}`,
      blending: THREE.CustomBlending,
      blendEquation: THREE.MaxEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  stamps.frustumCulled = false;
  // Laid down before the stamps: the waves of the underside, bent so that they flow into one another, and slowly on the move.
  const waves = X.pass(
    `uniform sampler2D tGround; uniform vec4 uMap; uniform float uTime;
void main() { vec2 p = uMap.xy + (vUv - 0.5) / uMap.z + vec2(uTime * 2.0, uTime * 0.7);
  vec2 bend = vec2(texture2D(tGround, p / 5200.0).a, texture2D(tGround, p.yx / 5200.0 + 0.37).a) - 0.5;
  float a = texture2D(tGround, (p + bend * 1500.0) / 4300.0 + uTime * 0.0004).a, b = texture2D(tGround, (p.yx + bend * 900.0) / 1500.0).a;
  gl_FragColor = vec4(0.0, 0.0, clamp(0.5 + (a * 0.62 + b * 0.38 - 0.5) * 2.2, 0.0, 1.0), 0.0); }`,
    { tGround: { value: null }, uMap: U.uMap, uTime: X.SHARED.uTime }
  );
  /* Clear air: how far it is to the nearest cloud, in pixels of this map (CELL m), up to 9. First along x, then along z. */
  const CELL = (2 * HALF) / FREE,
    freeX = X.pass(
      `uniform sampler2D tMap;
void main() { float best = 9.0; for (int i = -8; i <= 8; i++) if (texture2D(tMap, vUv + vec2(float(i) / ${FREE}.0, 0.0)).r > 0.001) best = min(best, abs(float(i)));
  gl_FragColor = vec4(best); }`,
      { tMap: U.tMap }
    ),
    freeZ = X.pass(
      `uniform sampler2D tFree;
void main() { float best = 9.0; for (int i = -8; i <= 8; i++) best = min(best, length(vec2(texture2D(tFree, vUv + vec2(0.0, float(i) / ${FREE}.0)).r, float(i))));
  gl_FragColor = vec4(best); }`,
      { tFree: { value: null } }
    );
  const flat = new THREE.Camera();
  let map = null,
    free = null; // the two pictures of clear air: [along x, the whole of it]
  const _p = new THREE.Vector3(),
    _s = new THREE.Vector3();
  /* Max: no two clouds are alike. Some stand up as towers, some stay flat, and the middle of a cloud is higher than its rim, but none is much
     higher than it is wide. Gives each puff's top over base, in its radii; worked out once for a cloud. */
  const heights = new WeakMap();
  function towers(s) {
    let h = heights.get(s.mesh);
    if (h) return h;
    const n = s.at.length / 4,
      street = s.mesh.geometry.boundingSphere.radius > 1500,
      c = s.mesh.geometry.boundingSphere.center,
      who = street ? 0 : hash(s.mesh.id * 7 + 3, n + 11);
    h = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const own = hash(i * 13 + 5, s.mesh.id * 3 + 1),
        k = street ? hash(((i / 3) | 0) * 17 + 1, s.mesh.id) : who, // (a street is many clouds: three puffs each)
        off = street ? 0.4 : Math.min(1, Math.hypot(s.at[i * 4] - c.x, s.at[i * 4 + 2] - c.z) / 260);
      h[i] = lerp(1.0, 1.8, k * k * k) * lerp(1.2, 0.75, off) * lerp(0.7, 1.25, own);
      h[i] = Math.min(h[i], (street ? 480 : Math.min(560, s.mesh.geometry.boundingSphere.radius * 1.05)) / s.at[i * 4 + 3]);
    }
    heights.set(s.mesh, h);
    return h;
  }
  /* Max: scraps of cloud at cloud base, that belong to no cumulus. world/cloud-detail.js says where, every frame: x, z, radius, height over base
     (m), strength 0..1. They are stamped as small puffs, so little is left of them when the billows are cut out. */
  const scraps = [];
  // Empties the map that is being drawn on: no cloud within m metres. (three.js can only clear to colours of 0 and more.)
  X.clouds.wipe = m => E.renderer.getContext().clearBufferfv(WebGL2RenderingContext.COLOR, 0, [0, 0, -m / 1000, 0]);
  X.clouds.scrap = (...s) => s[4] > 0.05 && scraps.push(s);
  X.clouds.noScraps = () => (scraps.length = 0);
  function drawMap() {
    const cam = E.camera.matrixWorld.elements,
      px = (2 * HALF) / map.width,
      cx = Math.round(cam[12] / px) * px, // (whole pixels, so that the clouds do not shimmer as you fly)
      cz = Math.round(cam[14] / px) * px,
      A = at.array;
    U.uMap.value.set(cx, cz, 0.5 / HALF, (E.world && E.world.cloudBase) || 1829);
    let n = 0;
    for (const s of E.puffSets) {
      const o = s.mat.opacity;
      if (!s.grp.visible || !s.grp.parent || o < 0.01) continue;
      s.grp.updateMatrixWorld();
      const up = X.max ? towers(s) : null;
      const k = s.grp.matrixWorld.getMaxScaleOnAxis(),
        c = _s.setFromMatrixPosition(s.grp.matrixWorld),
        flat = SW.day.on ? s.grp.scale.y / s.grp.scale.x : 1; // (a Full day's evening clouds are flatter)
      if (Math.abs(c.x - cx) > HALF + 3000 || Math.abs(c.z - cz) > HALF + 3000) continue;
      for (let i = 0; i < s.at.length && n < MAX; i += 4) {
        _p.set(s.at[i], s.at[i + 1], s.at[i + 2]).applyMatrix4(s.grp.matrixWorld);
        A[n * 4] = _p.x;
        A[n * 4 + 1] = _p.z;
        A[n * 4 + 2] = s.at[i + 3] * k;
        A[n * 4 + 3] = Math.min(1, o * 1.06);
        tall.array[n] = s.at[i + 3] * k * (up ? up[i / 4] : PUFF_UP) * flat + (up ? GROW * o : 0);
        n++;
      }
    }
    for (const [x, z, r, up, strength] of X.max ? scraps : []) {
      if (n >= MAX) break;
      A.set([x, z, r, strength], n * 4);
      tall.array[n++] = up + GROW * strength;
    }
    geo.instanceCount = puffs.n = n;
    at.needsUpdate = true;
    at.updateRange.count = n * 4;
    tall.needsUpdate = true;
    tall.updateRange.count = n;
    const r = E.renderer,
      old = r.getClearColor(new THREE.Color()),
      oldA = r.getClearAlpha();
    r.setClearColor(0, 0);
    r.setRenderTarget(map);
    r.clear(true, false, false);
    // on Max b is how far inside a cloud a place is, km, and under 0 how far off the next one is: here, farther than the stamps reach
    if (X.max) X.clouds.wipe(AROUND - 40);
    waves.uniforms.tGround.value = stamps.material.uniforms.tGround.value = X.tex.ground;
    if (X.max) X.clouds.wind();
    if (!X.max) X.draw(waves, map);
    if (n) {
      const auto = r.autoClear;
      r.autoClear = false;
      r.render(stamps, flat);
      r.autoClear = auto;
    }
    if (X.clouds.drawLow) X.clouds.drawLow(map);
    X.draw(freeX, free[0]);
    X.draw(freeZ, free[1]);
    r.setRenderTarget(null);
    r.setClearColor(old, oldA);
  }

  /* ---------- The billows: 3D noise that repeats ---------- */
  function makeNoise() {
    const N = 64,
      d = new Uint8Array(N * N * N),
      rnd = SW.util.makeRand(404),
      oct = [
        [4, 0.55],
        [9, 0.3],
        [18, 0.15]
      ].map(([p, k]) => ({ p, k, at: Float32Array.from({ length: p * p * p * 3 }, () => rnd()) }));
    for (let z = 0, i = 0; z < N; z++)
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++, i++) {
          let v = 0;
          for (const { p, k, at: pts } of oct) {
            const X0 = (x / N) * p,
              Y0 = (y / N) * p,
              Z0 = (z / N) * p,
              ix = X0 | 0,
              iy = Y0 | 0,
              iz = Z0 | 0;
            let best = 9;
            for (let c = -1; c <= 1; c++)
              for (let b = -1; b <= 1; b++)
                for (let a = -1; a <= 1; a++) {
                  const j = 3 * (((ix + a + p) % p) + p * (((iy + b + p) % p) + p * ((iz + c + p) % p))),
                    dx = ix + a + pts[j] - X0,
                    dy = iy + b + pts[j + 1] - Y0,
                    dz = iz + c + pts[j + 2] - Z0,
                    q = dx * dx + dy * dy + dz * dz;
                  if (q < best) best = q;
                }
            v += k * Math.max(0, 1 - Math.sqrt(best));
          }
          d[i] = Math.min(255, v * 330);
        }
    const t = new THREE.DataTexture3D(d, N, N, N);
    t.format = THREE.RedFormat;
    t.type = THREE.UnsignedByteType;
    t.internalFormat = 'R8';
    t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    return t;
  }

  /* ---------- The cloud pass ----------
     Out: rgb = light of the clouds, less the haze light that clouds keep off the air (sunbeams); a = how much shows through. */
  let mat = null;
  X.clouds.material = depthUniforms => {
    if (mat) return mat;
    mat = X.pass(
      `precision highp sampler3D;
uniform sampler2D tDepth; uniform float uFar; uniform vec3 uCam; uniform mat3 uCamM; uniform vec2 uTan; uniform sampler3D tVol; uniform sampler2D tFree; uniform float uTime; uniform float uSteps; uniform float uBeams; uniform vec4 uSunK; uniform vec3 uSkyK;
${X.GLSL}${SHADE_GLSL}${SW.glory.GLSL}${INSIDE_GLSL}float dense(vec3 p, bool fine, out float h) {
  float up; vec3 m; float d = inside(p, h, up, m);
  vec3 q = p + vec3(uTime * 2.0, -uTime * 0.8, uTime);
  float rag = 0.0;
  if (up < 70.0 && m.r > 0.02) { // torn cloud: long shreds that lean with height, thinner the lower they hang
    float deep = clamp(-(p.y - uMap.w) / ${TATTERS.deep.toFixed(1)}, 0.0, 1.0);
    if (deep < 1.0) {
      float f = texture(tVol, vec3(q.x + p.y * 0.9, q.y * 2.6, q.z) / 620.0).r * 0.62 + texture(tVol, vec3(q.z, q.y * 1.7, q.x + p.y * 0.7) / 170.0).r * 0.38;
      if (fine) f -= (1.0 - texture(tVol, q.yzx / 52.0).r) * 0.22 - 0.08;
      rag = clamp((f - mix(0.54, 0.84, deep)) * 4.0, 0.0, 1.0) * ${TATTERS.thick.toFixed(2)} * smoothstep(0.02, 0.22, m.r) * (1.0 - deep);
    }
  }
  if (d <= 0.0) return rag;
  float n = texture(tVol, q / 1150.0).r * 0.55 + texture(tVol, q / 390.0).r * 0.45;
  d -= (1.0 - n) * 0.98;
  if (fine && d > -0.12) d -= (1.0 - texture(tVol, q / 118.0).r) * 0.3 + (1.0 - texture(tVol, q.zxy / 41.0).r) * 0.12 - 0.17;
  return max(rag, clamp(d * 3.2, 0.0, 1.0));
}
float hg(float mu, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * mu, 1.5); }
float bayer(vec2 p) { p = mod(p, 2.0); return (p.x * 2.0 + p.y * 3.0 - 4.0 * p.x * p.y) * 0.25; } // 0, 1/2, 3/4, 1/4: each of the 16 starts once in 4 x 4 pixels
void main() {
  float z = pow(uFar + 1.0, texture2D(tDepth, vUv).r) - 1.0;
  vec3 v = vec3((vUv * 2.0 - 1.0) * uTan, -1.0), d = normalize(uCamM * v);
  float dist = z * length(v), noise = (bayer(floor(gl_FragCoord.xy * 0.5)) * 0.25 + bayer(floor(gl_FragCoord.xy)) + 0.03125);
  bool sky = z > uFar * 0.98; if (sky) dist = 1e6;
  vec3 col = vec3(0.0); float T = 1.0, mu = dot(d, uSunD);
  float y0 = uMap.w - ${TATTERS.deep.toFixed(1)}, y1 = uMap.w + ${TALL.toFixed(1)}, a = (y0 - uCam.y) / d.y, b = (y1 - uCam.y) / d.y;
  float t0 = max(min(a, b), 0.0), t1 = min(max(a, b), min(dist, 15500.0));
  if (abs(d.y) < 1e-4) { t0 = 0.0; t1 = uCam.y > y0 && uCam.y < y1 ? min(dist, 15500.0) : -1.0; }
  if (t1 > t0) {
    float t = t0 + noise * max(30.0, t0 * 0.012), mean = 0.0, w = 0.0, direct = 0.0, phase = mix(hg(mu, 0.62), hg(mu, -0.2), 0.45);
    for (int i = 0; i < ${STEPS}; i++) {
      if (float(i) >= uSteps || t > t1 || T < 0.02) break;
      float ds = max(26.0, t * 0.008), h; vec3 p = uCam + d * t;
      float n = dense(p, true, h);
      if (n > 0.01) {
        float hh, tau = 0.0; // how much cloud lies between here and the sun
        tau += dense(p + uSunD * 25.0, true, hh) * 45.0;
        tau += dense(p + uSunD * 80.0, false, hh) * 75.0;
        tau += dense(p + uSunD * 185.0, false, hh) * 130.0;
        tau += dense(p + uSunD * 360.0, false, hh) * 200.0;
        tau *= ${DENSE.toFixed(4)};
        // light that has bounced about inside the cloud reaches deep: a second, slower fade
        float straight = exp(-tau); // of the light that comes straight from the sun
        float sun = (0.72 * straight * phase + 0.34 * exp(-tau * 0.22)) * (1.0 - 0.55 * exp(-n * 5.0) * (1.0 - max(mu, 0.0)));
        vec3 amb = mix(vec3(0.3, 0.35, 0.41), vec3(0.6, 0.78, 1.02), clamp(h, 0.0, 1.0));
        vec3 L = vec3(3.5, 3.38, 3.2) * uSunK.rgb * sun + amb * uSkyK * 0.95;
        float k = 1.0 - exp(-n * ${DENSE.toFixed(4)} * ds);
        col += T * k * L; mean += t * T * k; direct += T * k * straight; w += T * k; T *= 1.0 - k;
        t += ds;
      } else { // clear air: on to where the next cloud can begin (1.5 pixels less, as far as that map can be off)
        float clear = (texture2D(tFree, (p.xz - uMap.xy) * uMap.z + 0.5).r - 1.5) * ${CELL.toFixed(1)} / max(length(d.xz), 0.02);
        t += max(ds * 1.5, clear + (noise - 0.5) * ds);
      }
    }
    if (w > 0.0) { // the glider's shadow and the glory (straight light makes up half of a thick cloud's, seen with the sun behind you), and the haze in front of the cloud
      col = swGlory(col, uCam + d * (mean / w), min(2.0 * direct / w, 1.0), ${SW.glory.LOOK.SHADOW.bright.toFixed(2)});
      vec3 tau = swTau(d, mean / w); col = col * exp(-tau) + swScatter(tau, d) * (1.0 - T);
      float edge = smoothstep(15500.0, 11500.0, mean / w); col *= edge; T = mix(1.0, T, edge);
    }
  }
  // sunbeams: the haze under a cloud gets no sun and sends none on
  float reach = min(dist, 9000.0), dark = 0.0;
  if (uBeams > 0.0) for (int i = 0; i < 12; i++) { float s = (float(i) + noise) / 12.0; dark += swShade(uCam + d * reach * s * s) * (2.0 * s); }
  col -= T * swScatter(swTau(d, reach), d) * min(dark / 12.0, 1.0) * uBeams;
  gl_FragColor = vec4(col, T);
}`,
      Object.assign({ tVol: { value: makeNoise() }, tFree: uFree, uSteps: { value: STEPS } }, depthUniforms, U, SW.glory.U, X.SHARED)
    );
    X.clouds.steps = k => (mat.uniforms.uSteps.value = Math.round(STEPS * k));
    return mat;
  };

  X.parts.push({
    set(on) {
      if (!on) return E.showPuffs(true);
      const picture = size =>
          new THREE.WebGLRenderTarget(size, size, {
            type: THREE.HalfFloatType,
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            depthBuffer: false
          }),
        size = X.max ? MAX_MAP : MAP;
      if (!map || map.width !== size) {
        if (map) map.dispose();
        map = picture(size);
        U.tMap.value = map.texture;
      }
      if (!free) {
        free = [picture(FREE), picture(FREE)];
        freeZ.uniforms.tFree.value = free[0].texture;
        uFree.value = free[1].texture;
      }
      const m = stamps.material;
      if (!!m.defines.MAX !== X.max) {
        m.defines = X.max ? { MAX: 1, GROW: GROW.toFixed(1), AROUND: AROUND.toFixed(1) } : {};
        m.needsUpdate = true;
      }
      U.uRim.value.set(...(X.max ? [0.04, 0.08, 1] : [0.03, 0.42, 0])); // (the sun is half a degree wide: 1,500 m down a shadow's edge is still sharp)
      E.showPuffs(false);
    },
    frame: drawMap
  });
})();
