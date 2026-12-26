/* Max graphics: a small picture of everything round the camera, for whatever mirrors it: windows, metal roofs, the helmet, the visor, the frame.
   Ultra mirrors a formula: the empty sky above, one dark green below. Here the clouds that are really there (from the map of clouds.js), their
   shadows on the ground, woods, fields and the haze over them come back in the glass.

   The layout: x goes round the compass, y from straight down to straight up (SIZE px). It is drawn again every EVERY s, by one small shader
   (about 0.05 ms), with smaller and softer copies for surfaces that are not quite smooth.
   For a shader: put GLSL in and U among its uniforms, then swAround(d, rough) is the light from the world direction d (rough: 0 mirror .. 1
   matt).
   To change: SIZE, EVERY, CLOUD (how bright: under and top), the woods and fields in the shader.
   Uses: render/ultra/core.js, clouds.js (U, HIDE_GLSL), textures.js (pass, draw), THREE. Used by: render/ultra/surface.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine;
  const SIZE = [512, 256],
    EVERY = 0.25, // s
    REACH = 9000, // m: clouds farther off are left out
    CLOUD = [0.8, 2.3];
  const f = (v, n = 4) => v.toFixed(n);
  const U = { tAround: { value: null } },
    uCam = { value: new THREE.Vector3() };
  const GLSL = `uniform sampler2D tAround;
vec3 swAround(vec3 d, float rough) { return textureLod(tAround, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5), log2(1.0 + rough * rough * ${f(SIZE[0] / 3.2, 1)})).rgb; }
`;
  const DRAW = () => `#define MAX
uniform sampler2D tGround; uniform vec3 uCam; uniform vec4 uSunK; uniform vec3 uSkyK;
${X.GLSL}${X.clouds.HIDE_GLSL}
void main() { vec2 a = (vUv - 0.5) * vec2(6.2831853, 3.1415927); vec3 d = vec3(cos(a.y) * cos(a.x), sin(a.y), cos(a.y) * sin(a.x)), c;
  if (d.y > 0.0) { c = swSky(d); vec2 p = d.xz / (d.y + 0.06); float s = texture2D(tGround, vec2(p.x * 0.05 + p.y * 0.03, p.y * 0.26 - p.x * 0.05)).a; // (thin high cloud: the streaks of core.js, softer)
    c = mix(c, uSunC * 0.6, 0.3 * smoothstep(0.52, 1.0, s) * smoothstep(0.02, 0.25, d.y)); }
  else { float m = min(max(uAir.w, 25.0) / max(-d.y, 6e-4), 42000.0); vec2 p = uCam.xz + d.xz * m;
    float woods = texture2D(tGround, p / 6100.0).a, bits = texture2D(tGround, p / 310.0).b; vec3 t = swTau(d, m);
    vec3 g = mix(vec3(0.05, 0.08, 0.026), vec3(0.24, 0.27, 0.1), smoothstep(0.54, 0.62, woods)) * (0.7 + 0.8 * bits) * 3.0;
    c = g * mix(1.0, 0.32, swUnder(vec3(p.x, uCam.y + d.y * m, p.y), uSunD)) * 0.42 * mix(uSkyK, uSunK.rgb * uSunK.w, 0.7) * exp(-t) + swScatter(t, d); }
  // the clouds: a few steps through their layer
  float y0 = uMap.w - 40.0, y1 = uMap.w + 620.0, from = max(min((y0 - uCam.y) / d.y, (y1 - uCam.y) / d.y), 0.0), to = min(max((y0 - uCam.y) / d.y, (y1 - uCam.y) / d.y), ${f(REACH, 1)});
  if (abs(d.y) < 1e-3) { from = 0.0; to = uCam.y > y0 && uCam.y < y1 ? ${f(REACH, 1)} : -1.0; }
  if (to > from) { float T = 1.0, step_ = (to - from) / 18.0, h, up; vec3 L = vec3(0.0), m; float toward = max(dot(d, uSunD), 0.0);
    for (int i = 0; i < 18; i++) { vec3 p = uCam + d * (from + (float(i) + 0.5) * step_); float n = smoothstep(0.3, 0.8, inside(p, h, up, m)); if (n < 0.01) continue;
      float k = 1.0 - exp(-n * min(step_, 260.0) * 0.012); L += T * k * mix(vec3(0.92, 0.97, 1.06) * ${f(CLOUD[0])}, vec3(1.02, 1.0, 0.96) * ${f(CLOUD[1])}, smoothstep(0.02, 0.6, h) + 0.3 * toward * toward) * mix(uSkyK, uSunK.rgb, 0.6); T *= 1.0 - k; }
    vec3 t = swTau(d, from); c = c * T + L * exp(-t) + swScatter(t, d) * (1.0 - T); }
  gl_FragColor = vec4(min(c, 30.0), 1.0); }`;
  let target = null,
    pass = null,
    last = -9;
  X.around = { GLSL, U, SIZE };
  X.parts.push({
    set(on) {
      if (on && X.max) {
        target = new THREE.WebGLRenderTarget(...SIZE, {
          type: THREE.HalfFloatType,
          wrapS: THREE.RepeatWrapping,
          minFilter: THREE.LinearMipmapLinearFilter,
          magFilter: THREE.LinearFilter,
          generateMipmaps: true,
          depthBuffer: false
        });
        U.tAround.value = target.texture;
        last = -9;
        return;
      }
      if (target) target.dispose();
      target = U.tAround.value = null;
    },
    frame() {
      if (!target || Math.abs(X.t0 - last) < EVERY) return;
      last = X.t0;
      if (!pass) {
        pass = X.pass(DRAW(), { ...X.SHARED, ...X.clouds.U, tGround: { value: X.tex.ground }, uCam });
        pass.name = 'max around';
      }
      uCam.value.setFromMatrixPosition(E.camera.matrixWorld);
      X.draw(pass, target);
      E.renderer.setRenderTarget(null);
    }
  });
})();
