/* Ultra graphics: volumetric cumulus. The worlds still make, move, grow and fade their clouds as groups of flat puffs (world/worlds/site-air.js,
   valley-thermals.js), and lift, shadows and cloud base go by those. Here the flat puffs are hidden and the same clouds are drawn as solid
   bodies of cloud, in the same places and at the same size.

   How: every frame all puffs are stamped from above onto a small map round the camera (r: how deep inside a cloud, g: how high its top is over
   base, km). The cloud pass (half resolution) then walks along each pixel's view through the layer between base and TALL above it: where the
   map has a cloud, 3D noise cuts the billows out of it, and a few steps toward the sun tell how lit it is. The same map gives the shadows
   on the ground (SW.cloudShade, render/cloud-shade.js) and the sunbeams between them in the haze.

   The wisps, tiny low cumulus and fog of world/cloud-detail.js are too small for the map. They stay billboards (render/cloud-puffs.js), which
   post.js lays over this picture; HIDE_GLSL tells them how much of a volumetric cloud stands in front of them.

   To change: DENSE (thicker, harder clouds), STEPS (quality against speed), PUFF_UP (taller clouds), BEAMS (stronger sunbeams).
   Uses: render/ultra/core.js, textures.js, world/engine-world.js (E.puffSets), util/util.js, THREE. Used by: render/ultra/post.js, render/cloud-shade.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    MAP = 512, // px
    HALF = 16000, // m from the camera to the map's edge
    MAX = 4000, // puffs
    TALL = 760, // m
    PUFF_UP = 1.7, // a puff's height over base, in its radii
    DENSE = 0.045, // 1/m
    STEPS = 64,
    BEAMS = 0.5;
  const U = {
    tMap: { value: null },
    uMap: { value: new THREE.Vector4(0, 0, 0.5 / HALF, 1829) } // the map's centre x and z, 1 / its width, cloud base height
  };
  const SHADE_GLSL = `uniform sampler2D tMap; uniform vec4 uMap;
float swShade(vec3 p) { // 0 in the sun .. 1 under a cloud
  if (p.y > uMap.w) return 0.0;
  vec2 q = (p.xz + uSunD.xz * (uMap.w + 60.0 - p.y) / max(uSunD.y, 0.15) - uMap.xy) * uMap.z;
  vec2 e = smoothstep(0.5, 0.42, abs(q));
  return smoothstep(0.03, 0.42, texture2D(tMap, q + 0.5).r) * e.x * e.y;
}
`;
  // What the cloud pass and the small clouds both need: how deep inside a cloud a point is, 0..1, before the billows are cut out.
  const INSIDE_GLSL = `float inside(vec3 p, out float h) {
  vec2 m = texture2D(tMap, (p.xz - uMap.xy) * uMap.z + 0.5).rg;
  h = (p.y - uMap.w) / max(m.g * 1000.0, 40.0);
  if (m.r < 0.004 || h < -0.02 || h > 1.0) return 0.0;
  return min(min(m.r * 2.1, (1.0 - h) * 1.7), 1.0) * smoothstep(-0.02, 0.07, h);
}
`;
  // swClear(from, to): how much of a small thing at `to` still shows past the big clouds, 1 = all. 12 steps through the cloud layer, no billows.
  const HIDE_GLSL = `uniform sampler2D tMap; uniform vec4 uMap;
${INSIDE_GLSL}float swClear(vec3 from, vec3 to) {
  vec3 v = to - from; float y0 = uMap.w, y1 = uMap.w + ${TALL.toFixed(1)}, a = 0.0, b = 1.0, sum = 0.0, h;
  if (abs(v.y) > 0.01) { float p = (y0 - from.y) / v.y, q = (y1 - from.y) / v.y; a = max(a, min(p, q)); b = min(b, max(p, q)); }
  else if (from.y < y0 || from.y > y1) return 1.0;
  if (b <= a) return 1.0;
  for (int i = 0; i < 12; i++) sum += smoothstep(0.35, 0.8, inside(from + v * mix(a, b, (float(i) + 0.5) / 12.0), h));
  return exp(-sum / 12.0 * (b - a) * length(v) * 0.02);
}
float swUnder(vec3 p, vec3 sun) { // 0 in the sun .. 1 in the shadow of a big cloud, or under or in one
  vec2 q = (p.xz + sun.xz * max(uMap.w + 60.0 - p.y, 0.0) / max(sun.y, 0.15) - uMap.xy) * uMap.z, e = smoothstep(0.5, 0.42, abs(q));
  return smoothstep(0.03, 0.42, texture2D(tMap, q + 0.5).r) * e.x * e.y;
}
`;
  X.clouds = { U, SHADE_GLSL, HIDE_GLSL };

  /* ---------- The map of puffs ---------- */
  const at = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage), // x, z, radius, strength
    geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('at', at);
  const stamps = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { uMap: U.uMap },
      vertexShader: `attribute vec4 at; uniform vec4 uMap; varying vec3 vP;
void main() { vP = vec3(position.xy, at.z); vP.z = at.w; gl_Position = vec4((at.xy - uMap.xy + position.xy * at.z) * uMap.z * 2.0, 0.0, 1.0); vR = at.z; }`.replace(
        'varying vec3 vP;',
        'varying vec3 vP; varying float vR;'
      ),
      fragmentShader: `varying vec3 vP; varying float vR;
void main() { float d = 1.0 - dot(vP.xy, vP.xy); if (d <= 0.0) discard;
  gl_FragColor = vec4(d * vP.z, sqrt(d) * vR * ${(PUFF_UP / 1000).toFixed(6)} * (0.35 + 0.65 * vP.z), 0.0, 1.0); }`,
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
  const flat = new THREE.Camera();
  let map = null;
  const _p = new THREE.Vector3(),
    _s = new THREE.Vector3();
  function drawMap() {
    const cam = E.camera.matrixWorld.elements,
      px = (2 * HALF) / MAP,
      cx = Math.round(cam[12] / px) * px, // (whole pixels, so that the clouds do not shimmer as you fly)
      cz = Math.round(cam[14] / px) * px,
      A = at.array;
    U.uMap.value.set(cx, cz, 0.5 / HALF, (E.world && E.world.cloudBase) || 1829);
    let n = 0;
    for (const s of E.puffSets) {
      const o = s.mat.opacity;
      if (!s.grp.visible || !s.grp.parent || o < 0.01) continue;
      s.grp.updateMatrixWorld();
      const k = s.grp.matrixWorld.getMaxScaleOnAxis(),
        c = _s.setFromMatrixPosition(s.grp.matrixWorld);
      if (Math.abs(c.x - cx) > HALF + 3000 || Math.abs(c.z - cz) > HALF + 3000) continue;
      for (let i = 0; i < s.at.length && n < MAX; i += 4) {
        _p.set(s.at[i], s.at[i + 1], s.at[i + 2]).applyMatrix4(s.grp.matrixWorld);
        A[n * 4] = _p.x;
        A[n * 4 + 1] = _p.z;
        A[n * 4 + 2] = s.at[i + 3] * k;
        A[n * 4 + 3] = Math.min(1, o * 1.06);
        n++;
      }
    }
    geo.instanceCount = n;
    at.needsUpdate = true;
    at.updateRange.count = n * 4;
    const r = E.renderer,
      old = r.getClearColor(new THREE.Color()),
      oldA = r.getClearAlpha();
    r.setClearColor(0, 0);
    r.setRenderTarget(map);
    r.clear(true, false, false);
    if (n) {
      const auto = r.autoClear;
      r.autoClear = false;
      r.render(stamps, flat);
      r.autoClear = auto;
    }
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
uniform sampler2D tDepth; uniform float uFar; uniform vec3 uCam; uniform mat3 uCamM; uniform vec2 uTan; uniform sampler3D tVol; uniform float uTime; uniform float uSteps;
${X.GLSL}${SHADE_GLSL}${INSIDE_GLSL}float dense(vec3 p, bool fine, out float h) {
  float d = inside(p, h); if (d <= 0.0) return 0.0;
  vec3 q = p + vec3(uTime * 2.0, -uTime * 0.8, uTime);
  float n = texture(tVol, q / 1150.0).r * 0.55 + texture(tVol, q / 390.0).r * 0.45;
  d -= (1.0 - n) * 0.98;
  if (fine && d > -0.12) d -= (1.0 - texture(tVol, q / 118.0).r) * 0.3 + (1.0 - texture(tVol, q.zxy / 41.0).r) * 0.12 - 0.17;
  return clamp(d * 3.2, 0.0, 1.0);
}
float hg(float mu, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * mu, 1.5); }
float bayer(vec2 p) { p = mod(p, 2.0); return (p.x * 2.0 + p.y * 3.0 - 4.0 * p.x * p.y) * 0.25; } // 0, 1/2, 3/4, 1/4: each of the 16 starts once in 4 x 4 pixels
void main() {
  float z = pow(uFar + 1.0, texture2D(tDepth, vUv).r) - 1.0;
  vec3 v = vec3((vUv * 2.0 - 1.0) * uTan, -1.0), d = normalize(uCamM * v);
  float dist = z * length(v), noise = (bayer(floor(gl_FragCoord.xy * 0.5)) * 0.25 + bayer(floor(gl_FragCoord.xy)) + 0.03125);
  bool sky = z > uFar * 0.98; if (sky) dist = 1e6;
  vec3 col = vec3(0.0); float T = 1.0, mu = dot(d, uSunD);
  float y0 = uMap.w - 15.0, y1 = uMap.w + ${TALL.toFixed(1)}, a = (y0 - uCam.y) / d.y, b = (y1 - uCam.y) / d.y;
  float t0 = max(min(a, b), 0.0), t1 = min(max(a, b), min(dist, 15500.0));
  if (abs(d.y) < 1e-4) { t0 = 0.0; t1 = uCam.y > y0 && uCam.y < y1 ? min(dist, 15500.0) : -1.0; }
  if (t1 > t0) {
    float t = t0 + noise * max(30.0, t0 * 0.012), mean = 0.0, w = 0.0, phase = mix(hg(mu, 0.62), hg(mu, -0.2), 0.45);
    for (int i = 0; i < 96; i++) {
      if (float(i) >= uSteps || t > t1 || T < 0.02) break;
      float ds = max(26.0, t * 0.0125), h; vec3 p = uCam + d * t;
      float n = dense(p, true, h);
      if (n > 0.01) {
        float hh, tau = 0.0; // how much cloud lies between here and the sun
        tau += dense(p + uSunD * 25.0, true, hh) * 45.0;
        tau += dense(p + uSunD * 80.0, false, hh) * 75.0;
        tau += dense(p + uSunD * 185.0, false, hh) * 130.0;
        tau += dense(p + uSunD * 360.0, false, hh) * 200.0;
        tau *= ${DENSE.toFixed(4)};
        // light that has bounced about inside the cloud reaches deep: a second, slower fade
        float sun = (0.72 * exp(-tau) * phase + 0.34 * exp(-tau * 0.22)) * (1.0 - 0.55 * exp(-n * 5.0) * (1.0 - max(mu, 0.0)));
        vec3 amb = mix(vec3(0.3, 0.35, 0.41), vec3(0.6, 0.78, 1.02), clamp(h, 0.0, 1.0));
        vec3 L = vec3(3.5, 3.38, 3.2) * sun + amb * 0.95;
        float k = 1.0 - exp(-n * ${DENSE.toFixed(4)} * ds);
        col += T * k * L; mean += t * T * k; w += T * k; T *= 1.0 - k;
        t += ds;
      } else t += ds * 1.5;
    }
    if (w > 0.0) { // the haze in front of the cloud
      vec3 tau = swTau(d, mean / w); col = col * exp(-tau) + swScatter(tau, d) * (1.0 - T);
      float edge = smoothstep(15500.0, 11500.0, mean / w); col *= edge; T = mix(1.0, T, edge);
    }
  }
  // sunbeams: the haze under a cloud gets no sun and sends none on
  float reach = min(dist, 9000.0), dark = 0.0;
  for (int i = 0; i < 12; i++) { float s = (float(i) + noise) / 12.0; dark += swShade(uCam + d * reach * s * s) * (2.0 * s); }
  col -= T * swScatter(swTau(d, reach), d) * min(dark / 12.0, 1.0) * ${BEAMS.toFixed(2)};
  gl_FragColor = vec4(col, T);
}`,
      Object.assign({ tVol: { value: makeNoise() }, uSteps: { value: STEPS } }, depthUniforms, U, X.SHARED)
    );
    X.clouds.steps = k => (mat.uniforms.uSteps.value = Math.round(STEPS * k));
    return mat;
  };

  X.parts.push({
    set(on) {
      if (on && !map) {
        map = new THREE.WebGLRenderTarget(MAP, MAP, {
          type: THREE.HalfFloatType,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          depthBuffer: false
        });
        U.tMap.value = map.texture;
      }
      E.showPuffs(!on);
    },
    frame: drawMap
  });
})();
