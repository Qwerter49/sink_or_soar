/* Ultra and Max: the morning fog of a Full day, laid over the finished picture (render/valley-fog.js says what the fog is and holds its map from above;
   phones, Low and High draw it in every material instead).

   How: for every pixel post.js knows how far off it is. This pass walks along the view from where it enters the fog to there, or to the end of the
   fog, in STEPS steps that get longer with distance. At each it asks the map how much fog there is and how far down under its top the place lies,
   lets noise raise and lower that top and eat into its rim, and adds up the light: the sky's in a hill's shadow, and the sun's on top, brightest
   toward the sun, because the droplets throw most of its light on ahead.
   What clings to the slope among the trees (CLING in valley-fog.js) is worked out once, for the place where the view ends, torn by the same noise.
   The pixels start their steps at different places, so that the steps don't show as layers; Max's many pictures added up (lens.js) smooth that away.

   To change: LOOK (its light, and how ragged it is), STEPS (quality against speed).
   Uses: render/valley-fog.js, render/ultra/core.js, textures.js (pass, draw), post.js (X.view: distances), THREE. Used by: render/ultra/post.js. */
(function () {
  'use strict';
  const X = SW.ultra,
    F = SW.valleyFog,
    STEPS = 14;
  const LOOK = {
    sky: 0.46, // the light of the sky in it, x the lit air's (core.js, uSunC)...
    dusk: 0.07, // ...and of the warm band along the horizon
    sun: 1.05, // sunlight on it, x the sun's colour
    ahead: 0.9, // how much brighter it is right toward the sun
    heads: 46, // m: how far the noise raises and lowers its top, from the lowest hollow to the highest head
    ragged: 0.75, // 0..1: how much the noise tears it where it is thin
    drift: [0.35, 0.12] // m/s: how the noise moves
  };
  const n = v => v.toFixed(3);
  let mat = null;
  const material = () =>
    (mat =
      mat ||
      X.pass(
        `uniform sampler2D tDepth; uniform float uFar; uniform vec3 uCam; uniform mat3 uCamM; uniform vec2 uTan; uniform float uTime; uniform vec4 uSunK; uniform sampler2D tGround;
${X.GLSL}${F.PARTS}
// The fog at p: x how thick, y how much of the sun is on it, z how deep under its top (0 at the top .. 1)
vec3 at(vec3 p, float far) {
  vec4 f = texture2D(tValleyFog[0], (p.xz - uFogBox.xy) * uFogBox.zw); vec2 q = p.xz + uTime * vec2(${LOOK.drift.map(n).join(', ')});
  float soft = 1.0 / (1.0 + far * 0.0004), // (far off the noise is finer than a pixel)
    big = texture2D(tGround, q / 2100.0 + 0.13, 1.0).a - 0.5, mid = texture2D(tGround, q.yx / 640.0 + 0.41, 1.0).a - 0.5, small = (texture2D(tGround, (q + p.y * 0.8) / 190.0, 0.5).a - 0.5) * soft;
  float top = f.g * SPAN + LOW + (big * 0.62 + mid * 0.38 + small * 0.2) * ${n(LOOK.heads)}, down = top - p.y;
  float amount = clamp(f.r + (mid + small * 0.8 + big * 0.5) * ${n(LOOK.ragged)} * 3.0 * f.r * (1.0 - f.r) , 0.0, 1.0);
  float d = clamp(down / uValleyFog.z, 0.0, 1.0);
  return vec3(amount * d * d * (3.0 - 2.0 * d), f.b, clamp(down / 60.0, 0.0, 1.0));
}
// The fog that clings to the slope over the ground or tree at p: x how much of it that hides, y how much of the sun is on it
vec2 clings(vec3 p) {
  vec4 f = texture2D(tValleyFog[0], (p.xz - uFogBox.xy) * uFogBox.zw); if (f.a <= 0.0) return vec2(0.0);
  vec2 q = p.xz + p.y * vec2(0.9, 0.4) + uTime * vec2(${LOOK.drift.map(n).join(', ')});
  float torn = texture2D(tGround, q / 330.0 + 0.27, 1.0).a - 0.5 + 0.6 * (texture2D(tGround, q / 95.0, 0.5).a - 0.5);
  vec4 at = vec4(0.0, f.g * SPAN + LOW + torn * 30.0 - p.y, f.b, clamp(f.a + torn * ${n(LOOK.ragged)} * 4.0 * f.a * (1.0 - f.a), 0.0, 1.0));
  return vec2(swCling(at), f.b);
}
void main() {
  float z = pow(uFar + 1.0, textureLod(tDepth, vUv, 0.0).r) - 1.0;
  vec3 v = vec3((vUv * 2.0 - 1.0) * uTan, -1.0); float far = z > uFar * 0.9 ? 1e5 : z * length(v); vec3 d = uCamM * normalize(v);
  float top = uValleyFog.y + ${n(LOOK.heads / 2)}, a = 0.0, end = far;
  vec2 slope = far < 2e4 ? clings(uCam + d * far) : vec2(0.0);
  if (uCam.y > top) a = d.y < 0.0 ? (top - uCam.y) / d.y : end; else if (d.y > 0.0) end = min(far, (top - uCam.y) / d.y);
  if (a >= end && slope.x < 0.003) discard;
  float start = a, way = min(end - a, FAR), jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), mu = max(dot(d, uSunD), 0.0);
  vec3 sky = uSunC * ${n(LOOK.sky)} + uDusk.rgb * uDusk.a * ${n(LOOK.dusk)}, sun = uSunK.rgb * (0.3 + 0.7 * min(uSunK.w * 1.6, 1.0)) * ${n(LOOK.sun)} * (1.0 + ${n(LOOK.ahead)} * pow(mu, 6.0));
  vec4 sum = vec4(0.0, 0.0, 0.0, 1.0);
  if (a < end) for (int i = 0; i < ${STEPS}; i++) {
    float k0 = float(i) / ${STEPS}.0, k1 = float(i + 1) / ${STEPS}.0, b = start + way * k1 * k1; a = start + way * k0 * k0;
    vec3 f = at(uCam + d * mix(a, b, 0.25 + 0.5 * jit), a);
    if (f.x > 0.0) {
      float left = exp(-uValleyFog.x * f.x * (b - a));
      sum.rgb += sum.a * (1.0 - left) * (sky * mix(1.0, 0.72, f.z) + sun * f.y * mix(1.0, 0.45, f.z)); sum.a *= left;
      if (sum.a < 0.004) break;
    }
  }
  sum.rgb += sum.a * slope.x * (sky * 0.9 + sun * slope.y * 0.8); sum.a *= 1.0 - slope.x;
  gl_FragColor = sum;
}`
          .replace(/\bSPAN\b/g, n(F.SPAN))
          .replace(/\bLOW\b/g, n(F.LOW))
          .replace(/\bFAR\b/g, n(F.FOG.far)),
        { ...X.SHARED, ...X.view, ...F.uniforms, tGround: { value: null } },
        // the picture x what the fog lets through, plus its own light
        { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, transparent: true }
      ));
  // Lays the fog over the picture in `target`.
  function draw(target) {
    if (!F.now) return;
    material().uniforms.tGround.value = X.tex.ground;
    X.draw(mat, target);
  }
  X.fog = { draw };
})();
