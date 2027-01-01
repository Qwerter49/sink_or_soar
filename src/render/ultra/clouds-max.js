/* Max graphics: the clouds as a camera would see them. Takes the place of Ultra's cloud pass (clouds.js) while SW.ultra.max is true; the map of
   puffs, the shadows on the ground and the small torn clouds still come from there and from render/cloud-puffs.js.

   How a picture is made:
     1. Billows. One block of 3D noise (N x N x N, made once by the graphics chip): r = heaps of round domes at three sizes, as a cauliflower;
        g = soft wisps. Laid over a cloud at two sizes (WIDE and FINE m) it gives billows from 300 m down to a few metres.
     2. The walk (half resolution). Along each view through the clouds: the map (b) says how many metres a point is inside the big shape of a
        cloud (hull; its heads bulge and lean with the wind), the billows are cut out of that, and what is left has a sharp edge at the top, a
        soft one near base, and is torn where it is thin. Outside, the map says how far the nearest cloud is, so clear air is crossed in long
        strides (rim, bare): most of the time goes into the clear sky between clouds, not into the clouds. Light: how much cloud lies toward the sun, light that has bounced about inside (three
        slower and slower fades), sky from above, ground from below, less of both in the creases, and little of the sky on the underside.
        Shreds (torn) hang under base.
     3. The build-up (full resolution). Every frame walks another pixel of each 2 x 2 and starts its steps somewhere else; the pictures before
        are moved to where the same bit of cloud is now, and the new one is mixed in. So the cloud ends up with all its pixels and without
        grain. What the last frames say is held within what this one sees round the pixel, so nothing is left behind.
   The glider, the pilot and all else nearer than NEAR are not in the clouds' picture at all: they are laid over it, so they cannot smear it.

   Two layers are walked: the cumulus and the scraps between them at cloud base, and the tiny ones far below (X.clouds.low, filled by world/cloud-detail.js), which are the
   same clouds LOW_K times as large, on a map of their own.

   The outline of a cloud from above, its heads and how high they are come from the map: clouds.js (MAX in the stamps, towers).

   What it costs (GTX 980 Ti, 1920 x 1080): the walk 1.0 ms from the ridge, 2.5 beside or near clouds, 4 right under one; the build-up 0.2.

   To change: BITE, TOOTH and TIP (m: how deep the billows cut; with BITE also GROW in clouds.js), EDGE (m: soft or crisp), THICK (1/m), LIGHT (the light), STEP (quality against
   speed), KEEP (how long pictures build up), STEPS (too few, and the clouds behind the first ones go missing just under base).
   Uses: render/ultra/core.js, textures.js (pass, draw), clouds.js (U, SHADE_GLSL), lens.js (last), render/glory.js (your shadow and the rings round it), THREE. Used by: render/ultra/post.js, world/cloud-detail.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine;
  const N = 128, // the noise block's side
    WIDE = 1300, // m: the size of one block of noise in the big billows
    FINE = 210, // m: and in the small ones
    TINY = 44, // m: and in the tiny ones, only close to the camera
    BITE = 160, // m: how deep the big billows cut into a cloud's shape
    TOOTH = 44, // m: the small ones
    TIP = 11, // m: and the tiny ones
    BULGE = 38, // m: how far the heads of a cloud bulge out over its foot
    LEAN = 0.012, // m a m up, for every m/s of wind: how clouds lean with it
    EDGE = [5, 40], // m: from clear air to full cloud, at the tops and at base
    THICK = 0.1, // 1/m
    TOP = 720, // m: the highest cloud top over base (clouds.js, towers)
    SHREDS = 4000, // m: torn cloud is looked for no farther off than this
    TATTERS = 135, // m: how far torn cloud hangs under base
    RAGGED = 0.4, // and how thick it is, 0..1
    STEPS = 150, // the most steps along one view
    STEP = [15, 0.0065], // m: a step in a cloud, and more by this share of the distance
    FAR = 15500, // m: no cloud is drawn farther off
    BARED = 0.6, // how much a new picture counts where the glider has just uncovered the sky
    NEAR = 80, // m: solid things closer than this stand in front of every cloud
    LOW_K = 0.32, // the tiny low clouds against the big ones
    LOW_THICK = 0.19, // 1/m: thicker than the big ones, or so small a cloud would have no shaded side
    LOW = { half: 6200, px: 512, max: 1500, top: 330, under: 40, grow: 16, around: 160 }, // their map: m from the camera to its edge, px, the most puffs; their layer: m over and under their base; m: how much wider and taller a puff is stamped, as its billows are cut out of it, and how far round it the map tells the way to it
    KEEP = 0.04; // the share of the new picture in a pixel that was not walked this frame
  const LIGHT = {
    sun: [3.5, 3.38, 3.2],
    sky: [0.62, 0.83, 1.14],
    ground: [0.3, 0.33, 0.32]
  };
  const v3 = a => `vec3(${a.map(n => n.toFixed(3)).join(', ')})`,
    f = n => (Number.isInteger(n) ? n.toFixed(1) : String(n));

  /* ---------- The billows ---------- */
  function makeNoise() {
    const r = E.renderer,
      gl = r.getContext(),
      t = new THREE.DataTexture3D(null, N, N, N);
    t.format = THREE.RGFormat;
    t.internalFormat = 'RG8';
    t.type = THREE.UnsignedByteType;
    t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = false; // (three.js would make them for every layer; they are made below, once)
    const m = X.pass(
      `uniform float uZ;
vec3 h3(ivec3 c, int p) { c = ((c % p) + p) % p; uvec3 v = uvec3(c) * 1664525u + 1013904223u + uint(p) * 7919u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3(v & 0xffffu) / 65535.0; }
float domes(vec3 u, int p) { vec3 x = u * float(p), i = floor(x), q = x - i; float best = 9.0; // round heaps with sharp creases between them, 0..1
  for (int c = -1; c <= 1; c++) for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) { vec3 g = vec3(a, b, c), o = g + h3(ivec3(i + g), p) - q; best = min(best, dot(o, o)); }
  return sqrt(max(0.0, 1.0 - best * 0.92)); }
float soft(vec3 u, int p) { vec3 x = u * float(p), i = floor(x), q = x - i, w = q * q * (3.0 - 2.0 * q); float s = 0.0;
  for (int k = 0; k < 8; k++) { vec3 g = vec3(k & 1, (k >> 1) & 1, k >> 2), e = mix(1.0 - w, w, g); s += e.x * e.y * e.z * h3(ivec3(i + g), p).x; } return s; }
void main() { vec3 u = vec3(gl_FragCoord.xy, uZ + 0.5) / ${f(N)};
  vec3 bend = (vec3(soft(u, 5), soft(u.yzx + 0.3, 5), soft(u.zxy + 0.6, 5)) - 0.5) * 0.07;
  float a = domes(u + bend, 4), b = domes(u + bend * 0.6 + 0.37, 9), c = domes(u + bend * 0.4 + 0.71, 19);
  float n = a * 0.56 + b * 0.29 + c * 0.15;
  float w = 0.0, k = 0.5; int p = 6; for (int i = 0; i < 4; i++) { w += k * abs(soft(u + bend * 2.0 + float(i) * 0.17, p) * 2.0 - 1.0); k *= 0.55; p *= 2; }
  gl_FragColor = vec4(clamp((n - 0.66) / 0.3, 0.0, 1.0), clamp(1.0 - w * 1.5, 0.0, 1.0), 0.0, 1.0); }`,
      { uZ: { value: 0 } }
    );
    // three.js r128 cannot copy into a block, so its memory is made here, in the place where three.js keeps it.
    const props = r.properties.get(t);
    props.__webglTexture = gl.createTexture();
    props.__webglInit = true;
    props.__version = t.version;
    r.state.bindTexture(gl.TEXTURE_3D, props.__webglTexture);
    gl.texStorage3D(gl.TEXTURE_3D, Math.log2(N) + 1, gl.RG8, N, N, N);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    // One flat picture, copied into the block layer by layer.
    const flat = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false });
    const layer = z => {
      m.uniforms.uZ.value = z;
      X.draw(m, flat);
      r.state.bindTexture(gl.TEXTURE_3D, props.__webglTexture);
      gl.copyTexSubImage3D(gl.TEXTURE_3D, 0, 0, 0, z, 0, 0, N, N);
      if (z < N - 1) return;
      gl.generateMipmap(gl.TEXTURE_3D);
      r.state.bindTexture(gl.TEXTURE_3D, null);
    };
    // (over the next frames: X.work in core.js)
    for (let z = 0; z < N; z++) X.work.add('clouds', () => layer(z), 1 / 32);
    X.work.last('clouds', () => {
      flat.dispose();
      m.dispose();
    });
    return t;
  }

  /* ---------- The map of the tiny low clouds ----------
     Filled every frame by world/cloud-detail.js: startSmall(base), low.put() for every puff. Same meaning as the big map: r how deep inside, g the
     top's height over their base (km). Their shadows go into the big map (channel a), moved along the sun's ray so that what looks up a shadow
     there finds them. */
  const low = (X.clouds.low = {
    n: 0,
    at: null, // x, z, radius, strength of each puff
    tall: null, // m: its top over the base
    base: 600,
    put(x, z, r, tall, strength) {
      if (!low.at || low.n >= LOW.max || strength < 0.01) return;
      const i = low.n++;
      low.at.array.set([x, z, r + LOW.grow, strength], i * 4);
      low.tall.array[i] = tall + LOW.grow;
    }
  });
  X.clouds.startSmall = base => {
    low.n = 0;
    low.base = base;
    X.clouds.noScraps();
  };
  const uLow = { value: new THREE.Vector4(0, 0, 0.5 / LOW.half, 600) }, // the low map's centre x and z, 1 / its width, its clouds' base (m)
    tLow = { value: null };

  /* ---------- Shaders ---------- */
  // What is where. p: a place in the world (m); k: 1 for a big cloud, LOW_K for a tiny one; up: m over the underside; h: that against the cloud's height, 0..1.
  const FIELD = `
uniform highp sampler3D tVol; uniform sampler2D tFree; uniform sampler2D tLow; uniform vec4 uLow; uniform vec3 uFlow; uniform vec2 uLean;
float swMin(float a, float b, float k) { float q = max(k - abs(a - b), 0.0) / k; return min(a, b) - q * q * k * 0.25; }
float rim = 0.0, bare = 0.0; // set by hull: m to the nearest cloud on the map, 0 over or under one; set by torn: m that hold no shred for sure
// m inside the big shape of the cloud, from its sides and top (under 0: outside); r: how far in from its rim, 0..1
float hull(vec3 p, bool lo, bool fine, float k, out float r, out float h, out float up) {
  up = (p.y - (lo ? uLow.w : uMap.w)) / k;
  // The map is a plan from above. Its heads bulge, lean and hang over: the plan is moved about more the higher up.
  vec2 to = uLean * up;
  if (fine) { vec3 q = (p + uFlow) / k; to += vec2(sin(q.y / 74.0 + q.z / 170.0), sin(q.y / 61.0 - q.x / 190.0 + 2.0)) * ${f(BULGE)} * smoothstep(-40.0, 220.0, up); }
  p.xz -= k * to;
  vec4 m = lo ? textureLod(tLow, (p.xz - uLow.xy) * uLow.z + 0.5, 0.0) : textureLod(tMap, (p.xz - uMap.xy) * uMap.z + 0.5, 0.0);
  r = m.r;
  float top = max(m.g * 1000.0 / k, 30.0); h = up / top;
  rim = max(-m.b * 1000.0, 0.0); if (r < 0.003) return -60.0;
  return swMin(m.b * 1000.0 / k, (top - up) * 0.8, 60.0);
}
// How much cloud, 0..1. crease: 0 deep in a crease .. 1 on top of a billow; d: m inside (under 0: about how far off the cloud is)
float cloud(vec3 p, bool lo, float px, bool fine, out float d, out float h, out float crease, out float up) {
  float k = lo ? ${f(LOW_K)} : 1.0, r; crease = 1.0;
  d = hull(p, lo, fine, k, r, h, up); float thin = lo ? 0.6 : smoothstep(65.0, 10.0, d); // (where the cloud is thin it is torn, not heaped)
  if (d <= 0.0 || up < -${f(TATTERS)}) return 0.0;
  vec3 q = (p + uFlow) / k;
  vec2 n = textureLod(tVol, q / ${f(WIDE)}, log2(max(px / k * ${f(N / WIDE)}, 1.0))).rg;
  d -= (1.0 - n.r) * ${f(BITE)} * mix(0.6, 1.0, smoothstep(0.0, 0.3, h)); // (the foot of a cloud is whole and wide)
  float under = up + (n.r - 0.62) * 30.0 + (n.g - 0.4) * 30.0;
  crease = n.r;
  float crisp = smoothstep(0.02, 0.34, h);
  d -= 20.0 * thin; // (no crumbs in the air beside a cloud)
  if (d < -${f(TOOTH)}) return 0.0;
  if (fine) {
    vec2 s = textureLod(tVol, q.zxy / ${f(FINE)} + n.g * 0.06, log2(max(px / k * ${f(N / FINE)}, 1.0))).rg;
    d -= (1.0 - s.r) * ${f(TOOTH)} * mix(0.5, 1.0, crisp) - 5.0 + (1.0 - s.g) * (26.0 * (1.0 - crisp) + 26.0 * thin); // (low on the sides and where it is thin it frays instead)
    under += (s.r - 0.5) * 16.0 + (s.g - 0.4) * 30.0; crease = crease * 0.45 + s.r * 0.55;
    if (px < 1.6 * k) { float u = textureLod(tVol, q.yzx / ${f(TINY)}, log2(max(px / k * ${f(N / TINY)}, 1.0))).r, near = smoothstep(1.6, 0.5, px / k); d -= (1.0 - u) * ${f(TIP)} * near; crease = mix(crease, u, 0.35 * near); }
  } else d -= ${f(TOOTH * 0.4)};
  return clamp(d / mix(${f(EDGE[1])}, lo ? ${f(EDGE[0] * 2.5)} : ${f(EDGE[0])}, crisp), 0.0, 1.0) * smoothstep(-16.0, 40.0, under);
}
// Torn cloud hanging under a big one: shreds that lean with height, thinner the lower they hang.
float torn(vec3 p, float px) {
  float deep = clamp((uMap.w + 20.0 - p.y) / ${f(TATTERS)}, 0.0, 1.0), r; vec4 m = textureLod(tMap, (p.xz - uMap.xy) * uMap.z + 0.5, 0.0); r = m.r; rim = max(-m.b * 1000.0, 0.0);
  if (r < 0.02) return 0.0;
  vec3 q = p + uFlow; vec2 g = textureLod(tVol, vec3(q.x + p.y * 0.8, q.y * 1.9, q.z) / 640.0, log2(max(px * ${f(N / 640)}, 1.0))).rg;
  float most = g.g * 0.55 + g.r * 0.12 - mix(0.56, 0.84, deep) + 0.33; if (most <= 0.0) { bare = -most * 110.0; return 0.0; }
  float s = textureLod(tVol, vec3(q.z, q.y * 1.6, q.x + p.y * 0.6) / 170.0, log2(max(px * ${f(N / 170)}, 1.0))).g;
  return clamp((most - (1.0 - s) * 0.33) * 4.0, 0.0, 1.0) * ${f(RAGGED)} * (1.0 - deep) * smoothstep(0.02, 0.35, r);
}
`;
  const WALK = `uniform sampler2D tDepth; uniform float uFar; uniform vec3 uCam; uniform mat3 uCamM; uniform vec2 uTan; uniform vec2 uJit; uniform float uFrame; uniform float uSteps; uniform vec2 uSize; uniform vec4 uSunK; uniform vec3 uSkyK;
layout(location = 0) out vec4 oLight; // the clouds' light (less the haze light they keep off the air), and how much shows through them
layout(location = 1) out vec4 oMeta;  // m to the cloud, how much shows through its first 30 m, log2 of m to the solid thing behind
${X.GLSL}${X.clouds.SHADE_GLSL}${SW.glory.GLSL}${FIELD}
float hg(float mu, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * mu, 1.5); }
float zAt(ivec2 q) { return pow(uFar + 1.0, texelFetch(tDepth, clamp(q, ivec2(0), ivec2(uSize) - 1), 0).r) - 1.0; }
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy) * 2 + ivec2(uJit);
  vec2 uv = (vec2(px) + 0.5) / uSize;
  float z = zAt(px); vec3 v = vec3((uv * 2.0 - 1.0) * uTan, -1.0), d = normalize(uCamM * v); float stretch = length(v), dist = z * stretch;
  bool sky = z > uFar * 0.98;
  if (dist < ${f(NEAR)}) { // close by: what lies behind it matters only near its edge
    if (max(max(zAt(px + ivec2(14, 0)), zAt(px - ivec2(14, 0))), max(zAt(px + ivec2(0, 14)), zAt(px - ivec2(0, 14)))) * stretch < ${f(NEAR)}) dist = 45.0;
    else { sky = d.y > -0.004; dist = sky ? 1e6 : max((uCam.y - 230.0) / -d.y, ${f(NEAR)}); } // (230 m: about the valley's floor; over the landing field you are lower than that)
  } else if (sky) dist = 1e6;
  // two numbers 0..1 for each pixel, spread evenly over its neighbours and over the next frames
  vec2 at4 = floor(gl_FragCoord.xy); float turn = floor(uFrame * 0.25);
  float noise = fract(52.9829189 * fract(dot(at4, vec2(0.06711056, 0.00583715))) + turn * 0.75487767 + uFrame * 0.25), other = fract(52.9829189 * fract(dot(at4 + 47.0, vec2(0.00583715, 0.06711056))) + turn * 0.56984029 + uFrame * 0.25);
  float mu = dot(d, uSunD), pixel = uTan.y * 2.0 / uSize.y;
  vec3 col = vec3(0.0); float T = 1.0, T30 = 1.0, mean = 0.0, w = 0.0, direct = 0.0; // (direct: the part of it that is lit straight from the sun)
  // the two layers: where this view enters and leaves each, m
  float hi0 = uMap.w - ${f(TATTERS)}, hi1 = uMap.w + ${f(TOP)}, lo0 = uLow.w - ${f(LOW.under)}, lo1 = uLow.w + ${f(LOW.top)}, inv = 1.0 / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
  vec2 A = (vec2(hi0, hi1) - uCam.y) * inv, B = (vec2(lo0, lo1) - uCam.y) * inv;
  A = vec2(max(min(A.x, A.y), 0.0), min(max(A.x, A.y), min(dist, ${f(FAR)}))); B = vec2(max(min(B.x, B.y), 0.0), min(max(B.x, B.y), min(dist, ${f(LOW.half)})));
  if (tLowOn < 0.5) B = vec2(0.0, -1.0);
  bool first = B.y > B.x && (A.y <= A.x || B.x < A.x); // which comes first
  vec3 ph = vec3(mix(hg(mu, 0.8), hg(mu, -0.15), 0.62), mix(hg(mu, 0.5), 1.0, 0.6), 1.0);
  float left = uSteps, age = 9.0, straight = 0.0; vec3 L = vec3(0.0); // (age: how many steps ago L, the light here, and straight, its part right from the sun, were worked out)
  for (int leg = 0; leg < 2; leg++) {
    bool lo = (leg == 0) == first; vec2 R = lo ? B : A; if (R.y <= R.x || T < 0.02) continue;
    float k = lo ? ${f(LOW_K)} : 1.0, dense = lo ? ${f(LOW_THICK)} : ${f(THICK)}, t = R.x, small = max(${f(STEP[0])} * k, t * ${f(STEP[1])});
    t += noise * small; age = 9.0;
    vec4 M = lo ? uLow : uMap; float went = 0.0;
    for (int i = 0; i < ${STEPS}; i++) {
      if (left < 0.0 || t > R.y || T < 0.04) break;
      left -= 1.0;
      float ds = max(${f(STEP[0])} * k, t * ${f(STEP[1])}), dd, h, crease, up; vec3 p = uCam + d * t; float wide = ds; ds *= 0.55 + 1.6 * (1.0 - T);
      vec2 q = (p.xz - M.xy) * M.z + 0.5;
      float over = lo ? 1e3 : p.y - uMap.w, n = 0.0, rag = 0.0, strip = ds; bare = 0.0; // m over cloud base
      if (over > -55.0) n = cloud(p, lo, t * pixel, true, dd, h, crease, up); else { dd = rim = 0.0; ds *= 1.8; }
      if (over < 20.0 && n < 0.4 && t < ${f(SHREDS)}) { rag = torn(p, t * pixel); strip = max(ds, 24.0 + t * 0.02); ds = max(ds, 24.0); }
      if (n > 0.25 && went > 0.0 && T > 0.25) { // it came in from clear air: find the edge, and begin there
        float in_ = 0.0, out_ = went, x, y, z_, u_; // m back from here
        for (int j = 0; j < 3; j++) { float m = (in_ + out_) * 0.5; if (cloud(uCam + d * (t - m), lo, t * pixel, true, x, y, z_, u_) > 0.03) in_ = m; else out_ = m; }
        t += (0.25 + 0.5 * noise) * ds - in_; went = 0.0; continue;
      }
      if (rag > n && rag > 0.004) { // (a shred: in the shade of its cloud, or in the sun beside it)
        float lit = 1.0 - smoothstep(0.0, 0.45, textureLod(tMap, (p.xz + uSunD.xz * 60.0 - uMap.xy) * uMap.z + 0.5, 0.0).r), a1 = 1.0 - exp(-rag * ${f(THICK)} * strip);
        col += T * a1 * (${v3(LIGHT.sun)} * uSunK.rgb * (0.03 + (0.15 + 0.22 * ph.x) * lit) + (${v3(LIGHT.sky)} * 0.28 + ${v3(LIGHT.ground)} * 0.55) * uSkyK);
        mean += t * T * a1; direct += T * a1 * lit * 0.4; w += T * a1; T *= 1.0 - a1; if (t < 30.0) T30 = T; went = 0.0; t += strip;
      } else if (n > 0.004) {
        ds = mix(max(ds, wide * 1.6), ds, smoothstep(0.02, 0.4, n)); // (long steps where it is thin)
        age += 1.0; if (T > 0.3 || age > 2.0) { age = 0.0; // (deep in, where little shows, the light of the step before will do)
        // cloud toward the sun: four samples, each in the middle of its own stretch, give or take, so that no steps show
        float a, b, c, e, j = 0.75 + 0.5 * fract(other + float(i) * 0.7548777), tau = cloud(p + uSunD * 9.0 * j * k, lo, t * pixel * 1.5, true, a, b, c, e) * 16.0;
        tau += cloud(p + uSunD * 32.0 * j * k, lo, t * pixel * 2.0 + 6.0 * k, true, a, b, c, e) * 36.0;
        tau += cloud(p + uSunD * 100.0 * j * k, lo, 24.0 * k, false, a, b, c, e) * 100.0;
        tau += clamp((hull(p + uSunD * 300.0 * j * k, lo, false, k, a, b, c) - 20.0) * 0.007, 0.0, 1.0) * 300.0; // (so far off only the big shape counts, and its edge is soft, or it would show as a patch)
        tau *= dense * k; went = 0.0;
        float nook = smoothstep(0.15, 0.75, crease);
        straight = exp(-tau);
        // straight from the sun, bounced a few times, bounced many times
        float s = (straight * ph.x * 0.84 + exp(-tau * 0.25) * ph.y * 0.33 + 0.12 / (1.0 + 0.16 * tau)) * mix(0.25, 1.0, nook);
        float side = smoothstep(-10.0, 130.0, up); s *= mix(0.32, 1.0, side); // (what comes through to the underside has lost its way)
        s *= 1.0 - 0.3 * exp(-max(dd, 0.0) / ${f(EDGE[0])}) * (1.0 - max(mu, 0.0)); // (a thin rim has not caught much light yet)
        // the underside sees the ground, the sides half of each, the top the sky
        float high = clamp(h, 0.0, 1.0);
        vec3 amb = ${v3(LIGHT.sky)} * mix(0.07, mix(0.36, 0.76, high), side) * (0.2 + 1.1 * crease * crease) + ${v3(LIGHT.ground)} * (1.0 - high) * (0.3 + 0.45 * crease);
        L = ${v3(LIGHT.sun)} * uSunK.rgb * s + amb * uSkyK;
        if (lo) { float under = swShade(p); L *= 0.78 * mix(vec3(1.0), vec3(0.42, 0.47, 0.56), under); straight *= 1.0 - under; }
        }
        float a1 = 1.0 - exp(-n * dense * ds);
        col += T * a1 * L; mean += t * T * a1; direct += T * a1 * straight; w += T * a1; T *= 1.0 - a1;
        if (t < 30.0) T30 = T;
        t += ds;
      } else {
        // clear air: on to where the next cloud can begin
        float go = max(max(wide * 1.5, strip), bare); // (the edge it may step over is looked for)
        if (rim > 0.0) go = max(go, (rim * 0.75 - 60.0 * k) / max(length(d.xz), 0.05)); // (the outline is bent, and heads hang over it)
        else if (dd < 0.0) go = max(go, min(-dd * 0.5, 130.0) * k);
        if (!lo) go = max(go, (textureLod(tFree, q, 0.0).r - 2.2) * CELL / max(length(d.xz), 0.02));
        go *= 0.8 + 0.2 * fract(other + float(i) * 0.61803399); // (uneven strides: even ones would draw contour lines on the billows)
        t += go; went = go;
      }
    }
  }
  if (T < 0.04) { col /= 1.0 - T; T = 0.0; } // (as good as none shows through)
  float far = sky ? 9000.0 : min(dist, 9000.0), at = w > 0.0 ? mean / w : far;
  if (w > 0.0) { // the glider's shadow and the glory (straight light makes up half of a thick cloud's, seen with the sun behind you), and the haze in front of the cloud
    col = swGlory(col, uCam + d * at, min(2.0 * direct / w, 1.0), ${SW.glory.LOOK.SHADOW.bright.toFixed(2)});
    vec3 tau = swTau(d, at); col = col * exp(-tau) + swScatter(tau, d) * (1.0 - T);
    float edge = smoothstep(${f(FAR)}, ${f(FAR - 3500)}, at); col *= edge; T = mix(1.0, T, edge);
  }
  // sunbeams: the haze under a cloud gets no sun and sends none on
  float dark = 0.0;
  if (uBeams > 0.0) for (int i = 0; i < 6; i++) { float s = (float(i) + noise) / 6.0; dark += swShade(uCam + d * far * s * s) * (2.0 * s); }
  col -= T * swScatter(swTau(d, far), d) * min(dark / 6.0, 1.0) * uBeams;
  oLight = vec4(col, T); oMeta = vec4(at, T30, log2(dist + 1.0), 0.0);
}`;
  // The build-up. gl_FragCoord: a pixel of the full picture.
  const BUILD = `uniform sampler2D tNew; uniform sampler2D tMeta; uniform sampler2D tOld; uniform sampler2D tNear; uniform sampler2D tDepth; uniform float uFar; uniform vec3 uCam; uniform mat3 uCamM; uniform vec2 uTan;
uniform vec2 uJit; uniform vec2 uSize; uniform mat4 uWas; uniform float uAge;
void main() {
  vec2 pix = floor(gl_FragCoord.xy), g = (pix - uJit) * 0.5, i0 = floor(g), fr = g - i0; ivec2 last = textureSize(tNew, 0) - 1;
  float z = pow(uFar + 1.0, texelFetch(tDepth, ivec2(pix), 0).r) - 1.0; vec3 v = vec3((vUv * 2.0 - 1.0) * uTan, -1.0); float dist = z * length(v);
  float want = dist < ${f(NEAR)} ? -1.0 : z > uFar * 0.98 ? log2(1e6 + 1.0) : log2(dist + 1.0);
  vec4 now = vec4(0.0), mean = vec4(0.0), sq = vec4(0.0), lo = vec4(1e9), hi = vec4(-1e9); float w = 0.0, at = 0.0, calm = 1.0, n = 0.0, edge = 1e9; // edge: m to the nearest cloud round here
  ivec2 n0 = ivec2(i0), side = ivec2(step(0.5, fr));
  for (int i = 0; i < 4; i++) { // the four nearest make the new picture; four more, one on each side, help to tell what is likely here
    ivec2 o = i == 0 ? ivec2(-1, side.y) : i == 1 ? ivec2(2, 1 - side.y) : i == 2 ? ivec2(side.x, -1) : ivec2(1 - side.x, 2);
    // (a place behind the glider was not really walked, and tells a place beside it nothing)
    vec4 far = texelFetch(tNew, clamp(n0 + o, ivec2(0), last), 0), m = texelFetch(tMeta, clamp(n0 + o, ivec2(0), last), 0); float ok = want < 0.0 || abs(m.z - want) < 1.5 ? 1.0 : 0.0; if (ok > 0.5) edge = min(edge, m.x); mean += far * ok; sq += far * far * ok; n += ok;
    int x = i & 1, y = i >> 1; ivec2 q = clamp(n0 + ivec2(x, y), ivec2(0), last); vec4 c = texelFetch(tNew, q, 0);
    m = texelFetch(tMeta, q, 0); ok = want < 0.0 || abs(m.z - want) < 1.5 ? 1.0 : 0.0; if (ok > 0.5) edge = min(edge, m.x); mean += c * ok; sq += c * c * ok; n += ok;
    vec2 e = vec2(x, y), b = mix(1.0 - fr, fr, e);
    float k = (b.x * b.y + 0.01) * (want < 0.0 ? 1.0 : 1.0 / (0.02 + abs(m.z - want))); now += c * k; at += m.x * k; w += k;
    if (want > 0.0 && abs(m.z - want) > 0.4) calm = 0.0; // (an edge of something solid)
  }
  now /= w; at /= w; if (n < 0.5) mean = now; else { mean /= n; sq = sqrt(max(sq / n - mean * mean, 0.0)); }
  now = mix(now, mean, calm * mix(0.2, 0.08, smoothstep(700.0, 4000.0, at))); // (close by a cloud is soft, and any grain would show)
  bool mine = max(fr.x, fr.y) < 0.1; // this very pixel was walked in this frame
  vec3 p = uCam + normalize(uCamM * v) * min(at, edge); // (clear air right beside a cloud goes with the cloud: else its edge trails)
  vec4 was = uWas * vec4(p, 1.0); vec2 u = was.xy / was.w * 0.5 + 0.5;
  if (uAge < 0.5 || was.w <= 0.0 || u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) { gl_FragColor = mix(now, mean, 0.5 * calm); return; } // (new in the picture: soft rather than grainy)
  float still = smoothstep(6.0, 0.5, length((u - vUv) * uSize)); // 1 where the picture moves less than half a pixel: it can take its time, and nothing can smear
  float a = max((mine ? 0.18 : ${f(KEEP)}) * mix(1.0, 0.5, still), (mine ? 1.0 : 0.25) / (1.0 + uAge * 0.25)); // (after a jump to another view the first pictures count for more)
  if (want > 0.0 && texture2D(tNear, u).a > ${f(1 / NEAR, 5)}) { still = 0.0; a = max(a, ${f(BARED)}); } // (something close by was here a frame ago, and nobody looked at the cloud behind it: do not trail it along)
  vec4 old = texture2D(tOld, u);
  vec4 room = sq * mix(1.35, 3.0, still) + 0.004; old = clamp(old, min(mean, now) - room, max(mean, now) + room);
  gl_FragColor = mix(old, now, a);
}`;

  /* ---------- Running it ---------- */
  let vol = null,
    M = null,
    T = null,
    frame = 0;
  const was = new THREE.Matrix4(), // from the world to the last frame's screen
    _m = new THREE.Matrix4(),
    lastAt = new THREE.Vector3(),
    lastTo = new THREE.Vector3(),
    _v = new THREE.Vector3(),
    flow = X.clouds.uFlow.value,
    lean = new THREE.Vector2(),
    JIT = [
      [0, 0],
      [1, 1],
      [1, 0],
      [0, 1]
    ],
    uJit = { value: new THREE.Vector2() },
    uSize = { value: new THREE.Vector2() },
    uFrame = { value: 0 };
  const picture = (w, h) =>
    new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false
    });
  function targets(w, h) {
    if (T && T.w === w && T.h === h) return;
    freeTargets();
    const r = E.renderer,
      gl = r.getContext(),
      hw = Math.ceil(w / 2),
      hh = Math.ceil(h / 2);
    T = { w, h, walk: picture(hw, hh), meta: picture(hw, hh), sums: [picture(w, h), picture(w, h)], at: 0, age: 0 }; // age: frames since the view last jumped
    // The walk draws two pictures at once. three.js r128 knows only one a target, so the second is hung onto the first one's frame by hand.
    r.setRenderTarget(T.meta);
    r.setRenderTarget(T.walk);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, r.properties.get(T.meta.texture).__webglTexture, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    r.setRenderTarget(null);
    uSize.value.set(w, h);
  }
  function freeTargets() {
    if (!T) return;
    for (const t of [T.walk, T.meta, ...T.sums]) t.dispose();
    T = null;
  }
  function materials(D) {
    if (M) return;
    const { U, uFree, CELL } = X.clouds,
      lowOn = { value: 0 },
      shared = { ...D, uCamM: X.SHARED.uCamM, uJit, uSize };
    M = { lowOn };
    M.walk = X.pass(
      WALK.replace(/CELL/g, f(CELL)).replace('uniform vec2 uSize;', 'uniform vec2 uSize; uniform float tLowOn; uniform float uBeams;'),
      {
        ...shared,
        ...U,
        ...SW.glory.U,
        ...X.SHARED,
        tVol: { value: vol },
        tFree: uFree,
        tLow,
        uLow,
        uFlow: X.clouds.uFlow,
        uLean: { value: lean },
        uFrame,
        uSteps: { value: STEPS },
        tLowOn: lowOn
      },
      { glslVersion: THREE.GLSL3 }
    );
    M.walk.name = 'max clouds: walk';
    M.build = X.pass(BUILD, {
      ...shared,
      tNew: { value: null },
      tMeta: { value: null },
      tOld: { value: null },
      tNear: { value: null },
      uWas: { value: was },
      uAge: { value: 0 }
    });
    M.build.name = 'max clouds: build-up';
  }
  /* Draws the clouds for a picture of w x h px. D: the uniforms of post.js (depth, camera). Returns { sum, meta }: the full-size picture of the
     clouds and the half-size one with T30, for the mix in post.js. */
  X.clouds.drawMax = (D, w, h) => {
    const cam = E.camera;
    materials(D);
    targets(w, h);
    const to = cam.getWorldDirection(_v);
    if (lastAt.distanceTo(D.uCam.value) > 25 || lastTo.dot(to) < 0.9) T.age = 0; // (another view, not a movement)
    lastAt.copy(D.uCam.value);
    lastTo.copy(to);
    frame = (frame + 1) % 1024;
    uFrame.value = frame;
    uJit.value.set(...JIT[frame % 4]);
    M.lowOn.value = low.n ? 1 : 0;
    X.draw(M.walk, T.walk);
    const from = T.sums[T.at],
      into = T.sums[1 - T.at],
      B = M.build.uniforms;
    B.tNew.value = T.walk.texture;
    B.tMeta.value = T.meta.texture;
    B.tOld.value = from.texture;
    B.tNear.value = X.lens.last(); // (its a: 1 / how far each spot was, in the frame before)
    if (!B.tNear.value) T.age = 0;
    B.uAge.value = T.age++;
    X.draw(M.build, into);
    T.at = 1 - T.at;
    was.multiplyMatrices(cam.projectionMatrix, _m.copy(cam.matrixWorld).invert());
    return { sum: into.texture, meta: T.meta.texture };
  };
  // The billows go with the wind, as the clouds do, and slowly rise. Called by clouds.js before it draws the map.
  const windBox = { x: 0, z: 0, speed: 0 };
  let clock = 0;
  X.clouds.wind = () => {
    const t = X.SHARED.uTime.value,
      wind = SW.wind && SW.wind.mean ? SW.wind.mean(1829, windBox) : windBox;
    const dt = Math.min(Math.max(t - clock, 0), 0.25); // (added up bit by bit, so that no change of the wind makes the billows jump)
    clock = t;
    flow.x -= (wind.x || 0) * 0.5 * dt;
    flow.y -= 0.7 * dt;
    flow.z -= (wind.z || 0) * 0.5 * dt;
    lean.set((wind.x || 0) * LEAN, (wind.z || 0) * LEAN);
  };

  /* ---------- The low clouds' map ---------- */
  let lowMap = null,
    lowGeo = null,
    lowStamps = null,
    lowShade = null;
  const camera = new THREE.Camera();
  function lowParts() {
    if (lowMap) return;
    lowMap = picture(LOW.px, LOW.px);
    tLow.value = lowMap.texture;
    lowGeo = new THREE.InstancedBufferGeometry();
    lowGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    lowGeo.setIndex([0, 1, 2, 0, 2, 3]);
    low.at = new THREE.InstancedBufferAttribute(new Float32Array(LOW.max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    low.tall = new THREE.InstancedBufferAttribute(new Float32Array(LOW.max), 1).setUsage(THREE.DynamicDrawUsage);
    lowGeo.setAttribute('at', low.at);
    lowGeo.setAttribute('tall', low.tall);
    const stamp = (frag, uniforms, where, around) =>
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `attribute vec4 at; attribute float tall; uniform vec4 uTo; uniform vec4 uLow; uniform vec4 uMap; uniform vec3 uSunD; varying vec4 vP; varying float vW;
void main() { vec2 to = position.xy * (1.0 + ${f(around)} / at.z); vP = vec4(to, at.w, tall); vW = at.z; vec2 c = at.xy${where}; gl_Position = vec4((c - uTo.xy + to * at.z) * uTo.z * 2.0, 0.0, 1.0); }`,
        fragmentShader: `varying vec4 vP; varying float vW; void main() { float d = 1.0 - dot(vP.xy, vP.xy); ${frag} }`,
        blending: THREE.CustomBlending,
        blendEquation: THREE.MaxEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide
      });
    lowStamps = new THREE.Mesh(
      lowGeo,
      stamp(
        'if (d <= 0.0) gl_FragColor = vec4(0.0, 0.0, vW * (1.0 - length(vP.xy)) / 1000.0, 0.0); else gl_FragColor = vec4(d * vP.z, sqrt(d) * vP.w / 1000.0 * (0.35 + 0.65 * vP.z), vW * (1.0 - sqrt(1.0 - d * vP.z)) / 1000.0, 1.0);',
        { uTo: uLow, uLow, uMap: X.clouds.U.uMap, uSunD: X.SHARED.uSunD },
        '',
        LOW.around
      )
    );
    lowShade = new THREE.Mesh(
      lowGeo,
      stamp(
        'gl_FragColor = vec4(0.0, 0.0, 0.0, max(d, 0.0) * vP.z);',
        { uTo: X.clouds.U.uMap, uLow, uMap: X.clouds.U.uMap, uSunD: X.SHARED.uSunD },
        ' + uSunD.xz * (uMap.w + 60.0 - uLow.w) / max(uSunD.y, 0.15)',
        0
      )
    );
    lowStamps.frustumCulled = lowShade.frustumCulled = false;
  }
  // Called by clouds.js while the big map is being drawn (into: that map).
  X.clouds.drawLow = into => {
    if (!X.max) return;
    lowParts();
    const c = E.camera.matrixWorld.elements,
      px = (2 * LOW.half) / LOW.px,
      r = E.renderer,
      auto = r.autoClear;
    uLow.value.set(Math.round(c[12] / px) * px, Math.round(c[14] / px) * px, 0.5 / LOW.half, low.base);
    X.clouds.U.uLowY.value = low.n ? low.base : -1e4;
    lowGeo.instanceCount = low.n;
    for (const a of [low.at, low.tall]) {
      a.updateRange.count = low.n * a.itemSize;
      a.needsUpdate = true;
    }
    if (low.n) {
      r.autoClear = false;
      r.setRenderTarget(into);
      r.render(lowShade, camera);
      r.setRenderTarget(lowMap);
      X.clouds.wipe(LOW.around);
      r.render(lowStamps, camera);
      r.autoClear = auto;
    }
  };

  X.parts.push({
    set(on) {
      if (on && X.max) {
        vol = vol || makeNoise();
        return;
      }
      X.work.drop('clouds');
      freeTargets();
      low.n = 0;
      X.clouds.U.uLowY.value = -1e4;
      if (lowMap) {
        for (const t of [lowGeo, lowStamps.material, lowShade.material, lowMap]) t.dispose();
        lowMap = low.at = low.tall = null;
      }
      if (vol) {
        E.renderer.getContext().deleteTexture(E.renderer.properties.get(vol).__webglTexture);
        E.renderer.properties.remove(vol);
        vol = null;
      }
      if (M) {
        M.walk.dispose();
        M.build.dispose();
        M = null;
      }
    }
  });
})();
