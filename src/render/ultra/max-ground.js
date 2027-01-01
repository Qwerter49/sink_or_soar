/* Max graphics: what the ground, the cliff and loose stone look like from close by.
   Pictures, made by the graphics chip at start-up (X.maxGround.make(), given back by free()), all of them tiling:
     turf, turfN      a meadow from straight above, TURF m across: blades, straw, clover, bare earth between. rgb a third of its colour against the
                      ground's own, a height; N: rg slopes, b light
     litter, litterN  a forest floor, LITTER m across: dead leaves, needles, twigs. rgb its real colour
     rock, rockN      sandstone, ROCK m across: beds of uneven thickness cut into blocks. r height, g light, b tone of the block, a iron;
                      N: rg its slopes, ba those of scree
     patchy           soft noise, for everything that is a little uneven
     scree            broken stone in earth, SCREE m across. r height, g light, b tone, a how much of it is earth
   GLSL for the materials that show them:
     swMeadow()  called by the ground (ground.js) for all that is near: turf, forest floor, scree
     swStone()   called by the ground and by the cliff (surface.js, kinds land and rock): sandstone at any distance, with depth (parallax) close by

   To change: the sizes below, NEAR_GROUND (m, how far the near pictures reach), and the colours in GLSL.
   Uses: render/ultra/core.js, textures.js (bake), max-leaves.js (photograph), util/util.js, THREE.
   Used by: render/ultra/ground.js, surface.js, max-grass.js, max-build.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    { makeRand } = SW.util,
    V3 = THREE.Vector3;
  const TURF = 2.0, // m
    LITTER = 2.4, // m
    ROCK = 12, // m
    SCREE = 3.4, // m
    NEAR_GROUND = 95; // m

  /* ---------- Turf and forest floor: photographed models ---------- */
  const flat = a => new V3(Math.cos(a), Math.sin(a), 0);
  const up = (rnd, k) => new V3((rnd() - 0.5) * k, (rnd() - 0.5) * k, 1).normalize();
  function blade(M, rnd, L, w, z, rise, tone, kind) {
    const a = rnd() * 6.283,
      f = flat(a);
    f.z = rise;
    M.leaf(new V3(rnd() * 2 - 1, rnd() * 2 - 1, z), f.normalize(), up(rnd, 1.4), L, v => w * (1 - 0.85 * v * v), {
      fold: 0.5,
      curl: rise * 0.6,
      tone,
      steps: 3,
      kind
    });
  }
  function meadow(M) {
    const rnd = makeRand(41);
    M.back(7, 1, -0.95);
    for (let i = 0; i < 3800; i++) blade(M, rnd, 0.05 + 0.09 * rnd(), 0.022, -0.85 + 0.3 * rnd(), 0.15 * rnd(), 0.5 + 0.45 * rnd(), 6);
    for (let i = 0; i < 21000; i++) {
      const t = i / 21000;
      blade(M, rnd, 0.035 + 0.075 * rnd(), 0.036, -0.8 + 0.95 * t, 0.3 + 1.1 * rnd(), 0.55 + 0.5 * rnd() + 0.12 * t, rnd() < 0.06 ? 6 : 5);
    }
    // clover and small round leaves, in patches
    for (let k = 0; k < 9; k++) {
      const cx = rnd() * 2 - 1,
        cy = rnd() * 2 - 1,
        R = 0.1 + 0.16 * rnd();
      for (let i = 0; i < 60 * R * 6; i++) {
        const a = rnd() * 6.283,
          r = R * Math.sqrt(rnd()),
          c = new V3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.05 + 0.3 * rnd()),
          t0 = rnd() * 6.283,
          size = 0.011 + 0.007 * rnd(),
          tone = 0.75 + 0.35 * rnd();
        for (let j = 0; j < 3; j++)
          M.leaf(c, flat(t0 + j * 2.094), up(rnd, 0.7), size, v => 0.52 * Math.sin(Math.PI * Math.pow(v, 0.62)), {
            fold: 0.2,
            curl: 0.1,
            tone,
            steps: 4,
            kind: 8
          });
      }
    }
  }
  function forestFloor(M) {
    const rnd = makeRand(43),
      k = 2 / LITTER;
    M.back(7, 0, -0.95);
    for (let i = 0; i < 5200; i++) blade(M, rnd, (0.06 + 0.1 * rnd()) * k, 0.011, -0.8 + 0.7 * rnd(), 0.05, 0.2 + 0.18 * rnd(), 6);
    for (let i = 0; i < 2300; i++) {
      const f = flat(rnd() * 6.283),
        oak = rnd() < 0.5;
      f.z = (rnd() - 0.5) * 0.6;
      M.leaf(
        new V3(rnd() * 2 - 1, rnd() * 2 - 1, -0.75 + (1.35 * i) / 2300),
        f.normalize(),
        up(rnd, 1.1).multiplyScalar(rnd() < 0.3 ? -1 : 1),
        (0.07 + 0.075 * rnd()) * k,
        X.leafShapes[oak ? 'oak' : 'ash'],
        { fold: 0.7 * rnd() - 0.15, curl: 0.7 * (rnd() - 0.35), tone: Math.pow(rnd(), 1.4), steps: oak ? 11 : 6, kind: 4 }
      );
    }
    for (let i = 0; i < 46; i++) {
      const a = rnd() * 6.283,
        L = (0.12 + 0.4 * rnd() * rnd()) * k,
        p = new V3(rnd() * 2 - 1, rnd() * 2 - 1, 0.1 + 0.5 * rnd()),
        q = p.clone().addScaledVector(flat(a), L),
        m = p
          .clone()
          .lerp(q, 0.5)
          .addScaledVector(flat(a + 1.57), L * 0.1 * (rnd() - 0.5));
      M.twig([p, m, q], (0.004 + 0.005 * rnd()) * k, 0.002 * k, 0.32 + 0.2 * rnd());
    }
    for (let i = 0; i < 260; i++) blade(M, rnd, (0.05 + 0.06 * rnd()) * k, 0.03, 0.3, 0.5, 0.2 + 0.12 * rnd(), 5);
  }

  /* ---------- Stone: worked out ---------- */
  const BEDS = [0.07, 0.035, 0.09, 0.02, 0.055, 0.11, 0.03, 0.045, 0.085, 0.025, 0.06, 0.1, 0.04, 0.075, 0.05, 0.11]; // their thickness, shares of ROCK
  let sum = 0;
  const TOPS = BEDS.map(b => (sum += b));
  const ROCK_H = `const float TOPS[${BEDS.length}] = float[](${TOPS.map(t => t.toFixed(4)).join(', ')});
void main() { vec2 u = vUv;
  float w1 = fbmp(u, vec2(5.0, 4.0), 4) - 0.5, w2 = fbmp(u + 0.3, vec2(20.0, 26.0), 4) - 0.5, fine = fbmp(u, vec2(60.0, 90.0), 5);
  float v = fract(u.y + 0.022 * w1 + 0.012 * w2), lo = 0.0, hi = 1.0, k = 0.0;
  for (int i = 0; i < ${BEDS.length}; i++) if (v < TOPS[i]) { hi = TOPS[i]; k = float(i); lo = i > 0 ? TOPS[i - 1] : 0.0; break; }
  float thick = hi - lo, t = (v - lo) / thick, bed = h2(vec2(k, 3.0), 97.0);
  // blocks: a bed breaks at upright joints, a little wider than it is thick
  float n = max(4.0, floor(0.62 / (thick + 0.03))), x = u.x * n + bed * 7.0 + 0.16 * w2 + 0.3 * w1 + 0.1 * (t - 0.5) * (h2(vec2(k, 13.0), 97.0) - 0.5);
  float id = mod(floor(x), n), fx = fract(x), size = h2(vec2(id, k + 11.0), 97.0), set = h2(vec2(id, k + 31.0), 97.0);
  float dx = min(fx, 1.0 - fx) / n * ${ROCK.toFixed(1)}, dy = min(t, 1.0 - t) * thick * ${ROCK.toFixed(1)}; // m to the nearest joint and parting
  float jointed = step(0.35, h2(vec2(floor(x + 0.5), k + 71.0), 97.0)); // (not every joint is open)
  float h = 0.36 + 0.28 * bed + 0.24 * (set - 0.5) * jointed;
  h += (fx - 0.5) * (h2(vec2(id, k + 43.0), 97.0) - 0.5) * 0.2 + (t - 0.5) * (size - 0.35) * 0.13; // each face leans its own way
  h -= 0.2 * exp(-dy / (0.035 + 0.05 * size)) + 0.16 * jointed * exp(-dx / 0.04) ;
  h -= 0.13 * smoothstep(0.55, 0.0, t) * step(0.55, h2(vec2(k, 57.0), 97.0)); // some beds are undercut
  h += 0.10 * (fbmp(u + 0.6, vec2(9.0, 12.0), 5) - 0.5) + 0.075 * (fine - 0.5);
  float dip = floor((bed - 0.5) * 60.0); // fine slanting layers
  h += 0.022 * (vnp(vec2(u.x, u.y + u.x * dip / 420.0), vec2(6.0, 420.0)) - 0.5) + 0.03 * (vnp(u, vec2(4.0, 170.0)) - 0.5);
  vec4 pit = cellsp(u + 0.01 * w2, vec2(110.0, 130.0), 0.9); h -= 0.05 * step(0.8, pit.z) * smoothstep(0.42, 0.0, pit.x);
  gl_FragColor = vec4(clamp(h, 0.0, 1.0), 0.0, 0.35 + 0.35 * bed + 0.3 * set, smoothstep(0.42, 0.8, fbmp(u + 0.2, vec2(4.0, 9.0), 5) + 0.12 * (bed - 0.5)));
}`;
  const SCREE_H = `// Angular stones, p x p of them: how far inside the nearest one's edge, its lean, its two numbers
vec4 stones(vec2 u, float p) { vec2 x = u * p, i = floor(x), f = x - i; vec4 best = vec4(9.0, 0.0, 0.0, 0.0);
  for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec2 g = vec2(z, y), r = h22(i + g, p), o = f - g - 0.5 - (r - 0.5) * 0.9; float k = h2(i + g + 17.0, p), m = 0.0;
    for (int j = 0; j < 6; j++) { float a = 1.047 * float(j) + 1.3 * h2(i + g + float(j) * 7.0, p) + k * 6.0; m = max(m, dot(o, vec2(cos(a), sin(a))) * (0.8 + 0.75 * h2(i + g + float(j) * 5.0 + 3.0, p))); }
    m /= 0.24 + 0.3 * r.x; if (m < best.x) best = vec4(m, dot(o, vec2(cos(k * 40.0), sin(k * 40.0))), k, r.y); }
  return best; }
void main() { vec2 u = vUv; float earth = fbmp(u, vec2(12.0), 7), top = 0.2 + 0.2 * earth, tone = 0.0, stone = 0.0, rough = fbmp(u + 0.4, vec2(50.0), 5) - 0.5;
  for (int i = 0; i < 6; i++) { float p = i == 0 ? 6.0 : i == 1 ? 11.0 : i == 2 ? 19.0 : i == 3 ? 34.0 : i == 4 ? 60.0 : 104.0;
    vec4 c = stones(u + 0.137 * float(i) + 0.05 / p * rough * 3.0, p); if (c.z < (i < 2 ? 0.55 : 0.4)) continue;
    float in_ = smoothstep(1.0, 0.62, c.x), h = 0.17 + in_ * (0.1 + 2.4 / p) + c.y * 0.9 / p * in_ + 0.05 * rough;
    if (in_ > 0.02 && h > top) { top = h; tone = c.w; stone = 1.0; } }
  gl_FragColor = vec4(clamp(top, 0.0, 1.0), 0.0, stone > 0.5 ? 0.3 + 0.7 * tone : earth, 1.0 - stone); }`;
  // The light that reaches each spot, from the heights (r) round it, and from above for a wall; the rest as it was
  const LIGHT = wall => `uniform sampler2D t; void main() { vec4 c = texture2D(t, vUv); float o = 0.0;
  for (int i = 2; i < 8; i++) o += max(0.0, textureLod(t, vUv, float(i)).r - c.r + 0.004);
  float l = exp(-o * ${wall ? '3.0' : '3.4'});
  ${
    wall
      ? `float s = 0.0; for (int i = 1; i < 9; i++) { float d = float(i) * 0.0035; s = max(s, (textureLod(t, vUv + vec2(0.0, d), 1.0).r - c.r - 0.03) - d * 3.4); }
  l *= 1.0 - 0.62 * smoothstep(0.0, 0.14, s);`
      : ''
  } c.g = l; gl_FragColor = c; }`;
  const SLOPES = `uniform sampler2D t; uniform sampler2D t2; void main() { float e = 1.0 / 2048.0;
  vec2 a = vec2(texture2D(t, vUv + vec2(e, 0)).r - texture2D(t, vUv - vec2(e, 0)).r, texture2D(t, vUv + vec2(0, e)).r - texture2D(t, vUv - vec2(0, e)).r);
  vec2 b = vec2(texture2D(t2, vUv + vec2(e, 0)).r - texture2D(t2, vUv - vec2(e, 0)).r, texture2D(t2, vUv + vec2(0, e)).r - texture2D(t2, vUv - vec2(0, e)).r);
  gl_FragColor = clamp(vec4(a * 9.0, b * 5.0) * 0.5 + 0.5, 0.0, 1.0); }`;

  const targets = [],
    NAMES = ['turf', 'turfN', 'litter', 'litterN', 'rock', 'rockN', 'scree', 'patchy'];
  function make() {
    const T = X.maxTex;
    if (T.turf) return T;
    const turf = X.photograph({ shots: [meadow], px: 2048, tile: true, high: true, dark: 0.3 }),
      litter = X.photograph({ shots: [forestFloor], px: 2048, tile: true, high: true, dark: 0.3, real: true }),
      rh = X.bake(2048, ROCK_H),
      sh = X.bake(2048, SCREE_H),
      rock = X.bake(2048, LIGHT(true), { t: { value: rh.texture } }),
      scree = X.bake(2048, LIGHT(false), { t: { value: sh.texture } }),
      rockN = X.bake(2048, SLOPES, { t: { value: rh.texture }, t2: { value: sh.texture } });
    // (seen flat on or not, it need not be sharp: no anisotropy)
    const patchy = X.bake(512, 'void main() { gl_FragColor = vec4(vec3(smoothstep(0.12, 0.88, fbm(vUv, 4.0, 7))), 1.0); }', {}, 512, 1);
    X.work.last('pictures', () => {
      rh.dispose();
      sh.dispose();
    });
    targets.push(...turf, ...litter, rock, scree, rockN, patchy);
    X.maxPut({
      turf: turf[0].texture,
      turfN: turf[1].texture,
      litter: litter[0].texture,
      litterN: litter[1].texture,
      rock: rock.texture,
      rockN: rockN.texture,
      scree: scree.texture,
      patchy: patchy.texture
    });
    return T;
  }
  function free() {
    for (const t of targets) t.dispose();
    targets.length = 0;
    for (const k of NAMES) X.maxPut({ [k]: null });
  }
  const uniforms = () => {
    const U = {};
    for (const k of NAMES) U['m_' + k] = X.maxSlot(k);
    return U;
  };

  /* ---------- Shaders ---------- */
  // Needs swVn and swSoft (X.CANOPY_GLSL or NOISE_GLSL below)
  const NOISE_GLSL = `
float swH1(vec2 i) { vec3 q = fract(i.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float swVn(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(swH1(i), swH1(i + vec2(1.0, 0.0)), f.x), mix(swH1(i + vec2(0.0, 1.0)), swH1(i + 1.0), f.x), f.y); }
float swSoft(vec2 p) { return smoothstep(0.18, 0.82, 0.55 * swVn(p) + 0.3 * swVn(mat2(0.8, 0.6, -0.6, 0.8) * p * 2.17 + 31.7) + 0.15 * swVn(mat2(0.28, 0.96, -0.96, 0.28) * p * 4.6 + 7.3)); }
`;
  /* Sandstone at the place p (m) whose surface faces n. own: the world's colour there; far: m from the camera, v: toward the camera.
     Gives its colour; tilt: how its relief leans (world). */
  // Patchy noise as swVn, from a small picture: a look-up is quicker than working it out, and the shaders are ready sooner
  const PATCHY_GLSL = 'uniform sampler2D m_patchy; float swT(vec2 p) { return texture2D(m_patchy, p * 0.25).r; }\n';
  const STONE_GLSL =
    PATCHY_GLSL +
    `
uniform sampler2D m_rock; uniform sampler2D m_rockN;
vec3 swStone(vec3 p, vec3 n, vec3 own, float far, vec3 v, out vec3 tilt, out float light) {
  bool xz = abs(n.x) > abs(n.z); vec3 across = xz ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), out_ = xz ? vec3(sign(n.x), 0.0, 0.0) : vec3(0.0, 0.0, sign(n.z));
  float a = dot(p, across), warp = 1.6 * (swT(vec2(a, 3.0) / 37.0) - 0.5) + 0.5 * (swT(vec2(a, 9.0) / 9.0) - 0.5);
  vec2 u = vec2(a, p.y + warp) / ${ROCK.toFixed(1)}, dx = dFdx(u), dy = dFdy(u), b = vec2(a + 31.0, p.y - warp * 1.7) / 47.0, bx = dFdx(b), by = dFdy(b);
  float near = 1.0 - smoothstep(35.0, 60.0, far);
  if (near > 0.0) { // looking into the joints: step along the view until it is under the surface
    vec3 q = vec3(dot(v, across), v.y, max(dot(v, out_), 0.22)); vec2 step_ = -q.xy / q.z * ${(0.42 / ROCK).toFixed(5)} * near / 10.0; float h = 1.0, was = 1.0, s = 0.0, got = 0.0; vec2 at = u;
    for (int i = 0; i < 10; i++) { s = textureGrad(m_rock, at, dx, dy).r; if (s >= h) break; was = h - s; h -= 0.1; at += step_; }
    got = s - h; at -= step_ * clamp(got / max(got + was, 1e-3), 0.0, 1.0); u = at; }
  vec4 r = textureGrad(m_rock, u, dx, dy), R = textureGrad(m_rock, b, bx, by);
  vec2 s = textureGrad(m_rockN, u, dx, dy).rg * 2.0 - 1.0, S = textureGrad(m_rockN, b, bx, by).rg * 2.0 - 1.0;
  tilt = -(across * (s.x * 1.1 + S.x * 1.3) + vec3(0.0, 1.0, 0.0) * (s.y * 1.1 + S.y * 1.3));
  light = r.g * mix(0.45, 1.0, R.g);
  float tone = 0.6 * r.b + 0.4 * R.b, mottled = swT(vec2(a, p.y) * 1.9), wide = texture2D(m_patchy, vec2(a, p.y * 2.0) / 68.0).r, grey = texture2D(m_patchy, vec2(a, p.y * 1.4) / 25.0 + 0.3).r;
  float l = dot(own, vec3(0.3, 0.6, 0.1));
  vec3 c = mix(vec3(0.34, 0.265, 0.175), vec3(0.235, 0.215, 0.185), clamp(grey * 0.75 + 0.35 * tone, 0.0, 1.0)) * (0.62 + 0.75 * tone); // fresh buff .. weathered grey
  c = mix(c, vec3(0.31, 0.15, 0.065) * (0.6 + 0.7 * r.r), smoothstep(0.35, 0.95, r.a * 0.7 + 0.5 * wide - 0.12) * 0.62); // iron
  float run = swT(vec2(a * 0.7 + 0.5 * warp, p.y * 0.06)) * 0.62 + 0.38 * swT(vec2(a * 3.1, p.y * 0.16)); // water has run here: dark streaks from the lip
  c *= 1.0 - 0.42 * smoothstep(0.5, 0.85, run) * (0.35 + 0.65 * mottled);
  c = mix(c, vec3(0.27, 0.29, 0.225) * (0.7 + 0.6 * r.r), smoothstep(0.6, 0.78, texture2D(m_patchy, vec2(a, p.y) / 4.7 + 0.6).r * 0.55 + 0.5 * mottled) * 0.5); // lichen
  c = mix(c, vec3(0.05, 0.065, 0.022), smoothstep(0.45, 0.9, tilt.y * 0.8 + 0.6 * wide) * smoothstep(0.35, 0.7, n.y + 0.5 * wide) * 0.75); // moss on what is nearly level
  return c * (0.62 + 0.9 * min(l * 2.6, 0.75)) * (0.35 + 0.75 * light); }
`;
  /* The near ground. base, tilt: what the ground's own shader found, changed here. green, woods: 0..1, steep: 0..1, far: m from the camera */
  const MEADOW_GLSL =
    STONE_GLSL +
    `
// Hay and dry grass: yellow, not green, but no bare ground either (that is grey or brown)
float swStraw(vec3 c) { return smoothstep(0.42, 0.6, 1.0 - c.b / max(min(c.r, c.g), 0.001)) * smoothstep(1.3, 1.12, c.r / max(c.g, 0.001)); }
uniform sampler2D m_turf; uniform sampler2D m_turfN; uniform sampler2D m_litter; uniform sampler2D m_litterN; uniform sampler2D m_scree;
// A tiling picture without its grid: two pieces of it from elsewhere, changing over by the noise k
vec4 swMix(sampler2D t, vec2 u, vec2 dx, vec2 dy, float k) { float l = k * 7.0, i = floor(l), f = fract(l);
  vec4 a = textureGrad(t, u + sin(vec2(3.0, 7.0) * i), dx, dy); if (f < 0.25) return a; vec4 b = textureGrad(t, u + sin(vec2(3.0, 7.0) * (i + 1.0)), dx, dy); return mix(a, b, smoothstep(0.25, 1.0, f)); }
// Only the small patches of the noise picture (what is under an eighth of it), so that they do not repeat every few metres
float swSpeck(vec2 u) { return clamp(0.5 + 1.5 * (texture2D(m_patchy, u).r - textureLod(m_patchy, u, 6.0).r), 0.0, 1.0); }
void swMeadow(vec3 p, vec3 n, vec3 own, vec3 grassy, float green, float woods, float steep, float far, inout vec3 base, inout vec3 tilt) {
  float near = 1.0 - smoothstep(${(NEAR_GROUND * 0.35).toFixed(1)}, ${NEAR_GROUND.toFixed(1)}, far);
  // Grass past the reach of the near pictures is not one even green either: tufts, worn and lush patches, dry spots
  float lawn = smoothstep(20.0, 75.0, far) * (1.0 - 0.7 * smoothstep(180.0, 460.0, far)) * green * (1.0 - woods) * (1.0 - steep);
  if (lawn > 0.0) { mat2 turn = mat2(0.8, 0.6, -0.6, 0.8); vec2 q = turn * p.xz; float spot = texture2D(m_patchy, q / 74.0 + 0.4).r;
    float v = 0.3 * swT(p.xz / 0.8) + 0.32 * swT(q / 2.6 + 3.0) + 0.38 * swT(p.zx / 9.0 + 7.0); base *= mix(1.0, 0.6 + 0.8 * v, lawn);
    base = mix(base, base * vec3(1.3, 1.06, 0.78), lawn * smoothstep(0.5, 0.8, 0.6 * spot + 0.4 * v)); }
  steep *= 1.0 - smoothstep(320.0, 460.0, far); // (farther off the ground's own shader does it)
  if (steep > 0.0) { vec3 t; float l; vec3 c = swStone(p, n, own, far, normalize(cameraPosition - p), t, l); base = mix(base, c, steep); tilt = mix(tilt, t, steep); }
  // Bare ground does not stay bare: weeds, low brush and moss grow over it in patches, the more so where the world's own colour is not bright sand
  // (and over the floor of the woods, where a road or a slide lets the light in)
  float open_ = max(1.0 - green, woods) * (1.0 - steep), weeds = 0.0; vec3 weed = vec3(0.0);
  if (open_ > 0.0) { float l = dot(own, vec3(0.3, 0.6, 0.1)), a = texture2D(m_patchy, p.xz / 61.0 + 0.7).r, b = texture2D(m_patchy, p.zx / 14.3 + 0.2).r, c = swSpeck(mat2(0.8, 0.6, -0.6, 0.8) * p.xz / 23.0), d = swSpeck(mat2(0.28, 0.96, -0.96, 0.28) * p.xz / 11.0);
    weeds = smoothstep(0.42, 0.6, 0.36 * a + 0.38 * b + 0.26 * mix(c, d, 0.35) + 0.12 * smoothstep(0.42, 0.2, l)) * 0.92;
    weed = mix(vec3(0.036, 0.05, 0.018), vec3(0.092, 0.088, 0.038), clamp(1.6 * c - 0.55 + 0.7 * (b - 0.5), 0.0, 1.0)) * (0.7 + 0.35 * a + 0.35 * d);
    vec3 bare_ = mix(vec3(0.125, 0.106, 0.078), vec3(0.112) * own / max(l, 0.001), 0.45) * (0.55 + 0.9 * min(l * 2.4, 0.8)) * (0.72 + 0.56 * b); // (from afar: the mean of the near picture)
    bare_ = mix(bare_, vec3(0.074, 0.054, 0.035) * (0.6 + 0.8 * d), smoothstep(0.35, 0.65, woods)); // (dead leaves)
    base = mix(base, mix(bare_, weed, weeds), open_ * (1.0 - smoothstep(300.0, 460.0, far))); }
  near *= 1.0 - steep; if (near <= 0.0) return;
  float k = swT(p.xz / 1.9), wood = smoothstep(0.35, 0.65, woods + 0.3 * (swT(p.xz / 2.3) - 0.5)), bare = (1.0 - green) * (1.0 - weeds); wood *= 1.0 - weeds; vec3 c = vec3(0.0), t = vec3(0.0); vec2 dx = dFdx(p.xz), dy = dFdy(p.xz);
  float h = 0.5;
  bare = smoothstep(0.5, 0.75, bare + 0.35 * (swT(p.xz / 1.3) - 0.5));
  float blown = bare * smoothstep(0.5, 0.72, 0.7 * texture2D(m_patchy, p.xz / 24.0).r + 0.45 * texture2D(m_patchy, p.xz / 4.5 + 0.5).r) * 0.85; bare -= blown; wood = max(wood, blown); // dead leaves gather in the hollows
  float grass = 1.0 - max(bare, wood);
  if (grass > 0.01) { float v = 0.6 * texture2D(m_patchy, p.xz / 27.0 + 0.4).r + 0.4 * texture2D(m_patchy, mat2(0.8, 0.6, -0.6, 0.8) * p.xz / 17.0).r; // (no lawn is all one green)
    grassy *= (0.8 + 0.4 * v) * mix(vec3(1.08, 1.0, 0.86), vec3(0.93, 1.0, 1.05), v); vec2 u = p.xz / ${TURF.toFixed(2)}; dx /= ${TURF.toFixed(2)}; dy /= ${TURF.toFixed(2)};
    vec4 a = swMix(m_turf, u, dx, dy, k); vec3 s = swMix(m_turfN, u, dx, dy, k).rgb; dx *= ${TURF.toFixed(2)}; dy *= ${TURF.toFixed(2)};
    c += grass * mix(grassy, weed, weeds * smoothstep(0.0, 0.5, open_)) * a.rgb * vec3(4.5, 4.9, 4.7); t += grass * vec3(s.x * 2.0 - 1.0, 0.0, 1.0 - s.y * 2.0) * 0.9; }
  if (wood > 0.01) { vec2 u = p.xz / ${LITTER.toFixed(2)}; vec2 ex = dx / ${LITTER.toFixed(2)}, ey = dy / ${LITTER.toFixed(2)};
    vec4 a = swMix(m_litter, u, ex, ey, k); vec3 s = swMix(m_litterN, u, ex, ey, k).rgb;
    c += wood * a.rgb * vec3(0.7, 0.74, 0.78) * (0.55 + 0.5 * texture2D(m_patchy, p.xz / 20.0 + 0.2).r); t += wood * vec3(s.x * 2.0 - 1.0, 0.0, 1.0 - s.y * 2.0) * 0.8; }
  if (bare > 0.01) { vec2 u = p.xz / ${SCREE.toFixed(2)}; vec2 ex = dx / ${SCREE.toFixed(2)}, ey = dy / ${SCREE.toFixed(2)};
    vec4 a = swMix(m_scree, u, ex, ey, k); vec2 s = swMix(m_rockN, u, ex, ey, k).ba * 2.0 - 1.0; float l = dot(own, vec3(0.3, 0.6, 0.1));
    vec3 own_ = 0.85 * mix(vec3(1.0), own / max(l, 0.001), 0.65) , stone = mix(vec3(0.3, 0.245, 0.17), vec3(0.24, 0.225, 0.2), a.b) * (0.5 + 0.8 * a.b) * mix(own_, vec3(1.0), 0.5), earth = vec3(0.12, 0.1, 0.074) * (0.5 + a.b) * own_;
    c += bare * mix(stone, earth, a.a) * (0.25 + 0.85 * a.g) * (0.5 + 0.85 * min(l * 2.4, 0.8)); t += bare * vec3(-s.x, 0.0, -s.y) * 0.9; }
  base = mix(base, c, near); tilt = mix(tilt, t, near); }
`;

  // trueColours 1: the world's bare ground keeps the world's own colours (world.trueColours; set by country.js). redRock 1: its walls too (world.redRock)
  X.maxGround = {
    make,
    free,
    uniforms,
    trueColours: { value: 0 },
    redRock: { value: 0 },
    NOISE_GLSL,
    PATCHY_GLSL,
    STONE_GLSL,
    MEADOW_GLSL,
    TURF,
    ROCK,
    SCREE
  };
})();
