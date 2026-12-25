/* Max graphics: contact shading, the small shadows that make things sit on each other.
     Corners           Where something stands close, less of the open sky reaches a surface. Looked up at half size over a wide reach (as Ultra
                       does, post.js), and again at full size within NEAR m of the camera over a hand's breadth, for grass, gloves and gear.
     Short sun shadows Close to the camera a few steps from each sunlit spot toward the sun find blades, pebbles and edges that the shadow
                       pictures are too coarse for.
   Both change only the light they are about: corners the light of the sky, the short shadows that of the sun. So sunlit cloth and stone stay
   clean, and the shade gets its depth. How much of a pixel's light is the sun's comes in the scene picture's alpha, where
   render/cloud-shade.js puts it for every solid material on Max. Leaves have no such number (their alpha is their cut-out): theirs is taken to be
   UNKNOWN.
   The look-ups turn a little every frame, and lens.js evens them out.
   To change: DARK (how deep corners get), NEAR, RAY (length of the short shadows).
   Uses: render/ultra/core.js, textures.js (pass, draw), post.js (X.view, its targets), render/cloud-shade.js, THREE. Used by: render/ultra/post.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine;
  const DARK = 0.24, // more: deeper corners
    NEAR = 16, // m
    RAY = { least: 0.05, slope: 0.022, most: 0.9, until: 60 }, // m: at the camera, more for every m away, the longest; no farther off than this
    UNKNOWN = 0.55;
  const f = (v, n = 4) => v.toFixed(n);
  const DEPTH = `uniform sampler2D tDepth; uniform float uFar; uniform vec2 uTan; uniform vec2 uPx; uniform float uTurn;
float zAt(vec2 u) { return pow(uFar + 1.0, textureLod(tDepth, u, 0.0).r) - 1.0; }
vec3 posAt(vec2 u) { float z = zAt(u); return vec3((u * 2.0 - 1.0) * uTan * z, -z); }
vec3 normalAt(vec2 u, vec3 p) { vec3 r = posAt(u + vec2(uPx.x, 0)) - p, l = p - posAt(u - vec2(uPx.x, 0)), t = posAt(u + vec2(0, uPx.y)) - p, b = p - posAt(u - vec2(0, uPx.y));
  return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b)); }
float turnAt(vec2 p) { return 6.2832 * fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))) + uTurn); }
// n places on a spiral of radius R (m) round p: how much of the sky things in front of the surface shut out
float shut(vec2 u, vec3 p, vec3 n, float R, float most, float turn, int count) { float z = -p.z, o = 0.0; vec2 s = min(R / (z * uTan), vec2(most)) * 0.5;
  for (int i = 0; i < count; i++) { float k = (float(i) + 0.5) / float(count), a = turn + float(i) * 2.4; vec3 v = posAt(u + vec2(cos(a), sin(a)) * k * s) - p;
    float q = dot(v, v); o += max(0.0, dot(v, n) / sqrt(q + 1e-6) - 0.1) * smoothstep(R * R * 1.4, 0.0, q) * (0.4 + 1.2 * k); }
  return o * 10.0 / float(count); }
`;
  let M = null,
    soft = null;
  const uTurn = { value: 0 },
    uSunV = { value: new THREE.Vector3() };
  function materials() {
    if (M) return;
    const D = { ...X.view, uTurn };
    M = {
      wide: X.pass(
        DEPTH +
          `void main() { vec2 u = (floor(gl_FragCoord.xy) * 2.0 + 0.5) * uPx; vec3 p = posAt(u); float z = -p.z; if (z > 1800.0) { gl_FragColor = vec4(1.0); return; }
  gl_FragColor = vec4(mix(clamp(1.0 - shut(u, p, normalAt(u, p), 0.7 + z * 0.022, 0.12, turnAt(gl_FragCoord.xy), 12) * ${f(DARK)}, 0.0, 1.0), 1.0, smoothstep(700.0, 1800.0, z)), 0.0, 0.0, 1.0); }`,
        D
      ),
      blur: X.pass(
        DEPTH +
          `uniform sampler2D t; void main() { float z = zAt((floor(gl_FragCoord.xy) * 2.0 + 0.5) * uPx), s = 0.0, w = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y) * 1.5; float k = 1.0 / (0.02 + abs(zAt((floor(gl_FragCoord.xy + o) * 2.0 + 0.5) * uPx) - z) / (z + 0.1)); s += k * texture2D(t, vUv + o * uPx * 2.0).r; w += k; }
  gl_FragColor = vec4(s / w); }`,
        { ...D, t: { value: null } }
      ),
      // full size: the wide one, following the edges; the fine one; the short sun shadows; and each on its own light
      all: X.pass(
        DEPTH +
          `uniform sampler2D tWide; uniform sampler2D tScene; uniform vec3 uSunV;
void main() { float z = zAt(vUv); if (z > 1800.0) { gl_FragColor = vec4(1.0); return; }
  vec2 g = uPx * 2.0, q = vUv / g - 0.25, o = floor(q), fr = q - o; float ao = 0.0, w = 0.0; // (the half-size picture looked at the lower left pixel of each 2 x 2)
  for (int i = 0; i < 4; i++) { vec2 e = vec2(i == 1 || i == 3, i > 1), b = mix(1.0 - fr, fr, e), u = (o + e + 0.5) * g; float k = (b.x * b.y + 0.02) / (0.004 + abs(zAt((o + e) * g + 0.5 * uPx) / z - 1.0)); ao += texture2D(tWide, u).r * k; w += k; }
  ao /= w; float a = texture2D(tScene, vUv).a, share = a > 0.95 ? ${f(UNKNOWN)} : a / 0.92, sun = 1.0;
  if (z < ${f(RAY.until)}) { vec3 p = posAt(vUv), n = normalAt(vUv, p); float turn = turnAt(gl_FragCoord.xy);
    if (z < ${f(NEAR)}) ao *= mix(clamp(1.0 - shut(vUv, p, n, 0.05 + z * 0.012, 0.05, turn, 8) * ${f(DARK)}, 0.0, 1.0), 1.0, smoothstep(${f(NEAR * 0.6)}, ${f(NEAR)}, z));
    float nl = dot(n, uSunV);
    if (share > 0.3 && (nl > 0.02 || a > 0.95)) { // toward the sun, step by step, longer and longer steps
      float far = min(${f(RAY.least)} + z * ${f(RAY.slope)}, ${f(RAY.most)}), off = fract(turn * 0.15915), thick = 0.02 + z * 0.012; vec3 from = p + n * (0.002 + z * 0.0012);
      for (int i = 0; i < 9; i++) { float t = (float(i) + off) / 9.0; vec3 r = from + uSunV * far * t * t; float d = -r.z - zAt(r.xy / (-r.z * uTan) * 0.5 + 0.5);
        if (d > 0.0015 * z && d < thick) { sun = smoothstep(0.55, 1.0, t); break; } }
      sun = mix(1.0, sun, smoothstep(0.3, 0.5, share) * smoothstep(${f(RAY.until)}, ${f(RAY.until * 0.5)}, z)); } }
  // a pixel at the rim of something much nearer (the wing before the woods) is partly that thing: what lies behind must not darken it
  float me = texture2D(tDepth, vUv).r, near = min(min(texture2D(tDepth, vUv + vec2(uPx.x, 0.0)).r, texture2D(tDepth, vUv - vec2(uPx.x, 0.0)).r), min(texture2D(tDepth, vUv + vec2(0.0, uPx.y)).r, texture2D(tDepth, vUv - vec2(0.0, uPx.y)).r));
  if ((me - near) * log2(uFar + 1.0) > 1.0 && near * log2(uFar + 1.0) < 5.4) { ao = mix(ao, 1.0, 0.85); sun = 1.0; } // (half as far or less, and within 40 m)
  float light = share * sun * mix(1.0, ao, 0.3) + (1.0 - share) * ao;
  gl_FragColor = vec4(clamp((light - 0.06) / 0.94, 0.0, 1.0)); }`, // (post.js mixes from 0.06)
        { ...D, tWide: { value: null }, tScene: { value: null }, uSunV }
      )
    };
    for (const k in M) M[k].name = 'max contact: ' + k;
  }
  function free() {
    if (soft) soft.dispose();
    soft = null;
  }
  /* T: the targets of post.js: scene; ao (half size); ao2 (full size on Max), which gets the result: 0 dark .. 1 as it was. */
  function draw(T) {
    materials();
    const w = T.ao.width,
      h = T.ao.height;
    if (!soft || soft.width !== w || soft.height !== h) {
      free();
      soft = T.ao.clone();
    }
    uTurn.value = (uTurn.value + 0.618034) % 1;
    uSunV.value.copy(E.SUN_DIR).transformDirection(E.camera.matrixWorldInverse);
    X.draw(M.wide, T.ao);
    M.blur.uniforms.t.value = T.ao.texture;
    X.draw(M.blur, soft);
    M.all.uniforms.tWide.value = soft.texture;
    M.all.uniforms.tScene.value = T.scene.texture;
    X.draw(M.all, T.ao2);
  }
  X.contact = { draw };
  X.parts.push({ set: free });
})();
