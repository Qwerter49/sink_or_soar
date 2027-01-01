/* Max graphics, the far country, part 2: the paint. X.countryPhoto.PAINT is a shader that draws the country as an aerial photograph sees it, from
   the textures of country-land.js: rgb = colour (without sunlight, times the open sky a place sees), a = how much sun falls on it (hills', woods'
   and trees' shadows, the slope of the ground): 0 none .. 0.88 all of it, 1 = water. country.js calls it for a small piece of land at a time.
   What there is in it, in the order it is laid down (GLSL functions of PAINT):
     plotAt      cuts the land into fields: blocks some 600 x 420 m between lanes, each split a few times along straight lines, as farms are
     fieldLook   what grows on a field: pasture, hay (mown in swaths, some with bales), maize, stubble, ploughed clay, brush; with wear, wet hollows
     hedge, pond, lanes and tracks along the fields
     townLook    streets, lots with roofs and lawns, yards, where the land is built up
     woodsLook   treetops: hardwoods and pines in stands, darker in the hollows, lighter on the ridges
     the shadow that the edge of a wood throws on the field beside it
   The treetops come from two pictures (crowns, 1 km wide, made at start for the midday sun, and again whenever country.js moves the sun of a Full
   day: light()): r sun on them, g sky they see, b number of the tree,
   a height. Everything is laid out from the place itself, so every level of the picture shows the same thing, and nothing repeats.
   Detail too fine for a texel of uPix m fades to its average.
   To change: the colours (linear light, 0..1) are where they are used; how often a thing comes up is the number its random number is compared to.
   Uses: render/ultra/core.js, textures.js (X.pass, X.draw, X.NOISE), surface.js (NATURAL_GLSL), country-yards.js, THREE. Used by: render/ultra/country.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine;

  /* ---------- Treetops ---------- */
  const TILE = 1024, // m: how wide the picture of treetops is
    TOPS = 2048; // texels
  // Domes of leaves in cells of three sizes, the highest wins. HARD: broad billowy crowns. PINE: smaller, pointed ones.
  const HEIGHTS = `float best, id;
void dome(vec2 u, float p, float fill, float seed) { // p: cells across the picture
  vec2 x = u * p, i = floor(x), f = fract(x); float cell = ${TILE.toFixed(1)} / p;
  for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec2 g = vec2(z, y), r = h22(i + g + seed, p); float k = h2(i + g + seed + 23.0, p); if (k > fill) continue;
    float t = k / fill; vec2 o = (g + 0.5 + (r - 0.5) * 0.8 - f) * cell; float R = cell * (0.42 + 0.26 * t), a = atan(o.y, o.x);
    R *= 1.0 + 0.1 * sin(a * 5.0 + k * 90.0) + 0.06 * sin(a * 9.0 - k * 170.0);
    float q = dot(o, o) / (R * R); if (q > 1.0) continue;
#ifdef PINE
    float h = (1.0 - pow(q, 0.42)) * R * 2.1 + r.x * 3.0;
#else
    float h = sqrt(1.0 - q) * R * 0.95 + r.x * 3.2 + (cell - 6.0) * 0.35;
#endif
    if (h > best) { best = h; id = fract(k * 7.31 / fill + r.y); } } }
void main() { best = 0.0; id = 0.0; vec2 u = vUv;
#ifdef PINE
  dome(u, 186.0, 0.93, 0.0); dome(u, 251.0, 0.7, 41.0);
#else
  dome(u, 83.0, 0.62, 0.0); dome(u, 121.0, 0.8, 41.0); dome(u, 187.0, 0.92, 87.0);
#endif
  float up = best; best = 0.0; float who = id; dome(u, 293.0, 0.95, 19.0); best = min(best, 1.6) + 1.2 + 1.5 * fbm(u, 97.0, 3); if (up > best) { best = up; id = who; } // (saplings fill the gaps: a summer wood is closed)
  vec3 s = cells(u, 470.0, 0.95), l = cells(u + 0.37, 1100.0, 0.95); // sprays of leaves on the crowns
  if (best > 0.0) best += 0.85 * (1.0 - smoothstep(0.0, 0.8, s.x)) + 0.4 * (1.0 - smoothstep(0.0, 0.8, l.x));
  gl_FragColor = vec4(best, id, 0.0, 1.0); }`;
  // How the sun falls on them. uSun: toward the sun.
  const LIT = `uniform sampler2D tH; uniform vec3 uSun; float at(vec2 m) { return texture2D(tH, vUv + m / ${TILE.toFixed(1)}).r; }
void main() { vec4 c = texture2D(tH, vUv); float h = c.r;
  vec3 n = normalize(vec3(at(vec2(-0.8, 0.0)) - at(vec2(0.8, 0.0)), 1.9, at(vec2(0.0, -0.8)) - at(vec2(0.0, 0.8))));
  float vis = 1.0, up = uSun.y / max(length(uSun.xz), 0.02); vec2 d = normalize(uSun.xz + 1e-5);
  for (int i = 1; i <= 18; i++) { float t = float(i) * 0.75; if (up * t > 14.0) break; vis = min(vis, 1.0 + (h + 0.3 + up * t - at(d * t)) * 0.9); }
  float shut = 0.0; for (int i = 0; i < 16; i++) { float a = float(i) * 2.4, r = 1.2 + 4.8 * float(i) / 16.0; shut += clamp((at(vec2(cos(a), sin(a)) * r) - h) / (r * 1.4), 0.0, 1.0); }
  gl_FragColor = vec4(clamp(vis, 0.0, 1.0) * max(dot(n, uSun), 0.0) / max(uSun.y, 0.13) * 0.72 * smoothstep(0.0, 2.5, h), clamp(1.0 - shut / 11.0, 0.0, 1.0) * mix(0.35, 1.0, smoothstep(0.0, 5.0, h)), c.g, clamp(h / 14.0, 0.0, 1.0)); }`;
  const KINDS = { hard: '', pine: '#define PINE\n' },
    wrap = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false };
  let crowns = null, // { hard, pine }: the pictures
    heights = null; // the same: how high the crowns stand. Only kept in a Full day, whose sun moves: 64 MB on the graphics card
  const lit = new THREE.Vector3(); // the sun they are lit for now
  /* Lights the treetops for a sun (toward it). keep: it will move again. how: in pieces at once, as in flight, or over the next frames (X.drawInPieces
     in textures.js) */
  function light(sun, keep, how = X.now) {
    if (lit.equals(sun)) return;
    lit.copy(sun);
    if (!heights) {
      heights = {};
      for (const kind in KINDS) {
        const m = X.pass(KINDS[kind] + X.NOISE + HEIGHTS);
        heights[kind] = new THREE.WebGLRenderTarget(TOPS, TOPS, { ...wrap, type: THREE.HalfFloatType });
        X.drawInPieces(m, heights[kind], 8, how, () => m.dispose());
      }
    }
    for (const kind in KINDS) {
      const m = X.pass(LIT, { tH: { value: heights[kind].texture }, uSun: { value: sun } });
      X.drawInPieces(m, crowns[kind], 4, how, () => m.dispose());
    }
    if (!keep) {
      const used = heights;
      heights = null;
      how.last(() => free(used));
    }
    E.renderer.setRenderTarget(null);
  }
  function makeCrowns() {
    freeCrowns();
    const picture = () =>
      new THREE.WebGLRenderTarget(TOPS, TOPS, { ...wrap, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    crowns = { hard: picture(), pine: picture() };
    lit.set(0, 0, 0);
    light(E.PAINT_SUN, false, X.later('country', 0.5));
  }
  const free = targets => targets && Object.values(targets).forEach(t => t.dispose());
  function freeCrowns() {
    free(crowns);
    free(heights);
    crowns = heights = null;
  }

  /* ---------- The paint ---------- */
  const PAINT = `uniform vec2 uOff; uniform float uPix; // the place (m) of the target's first corner, and the size of a texel (m)
uniform sampler2D tLand; uniform sampler2D tOwn; uniform vec4 uAt; uniform vec2 uLandN; uniform float uCell;
uniform sampler2D tSun; uniform sampler2D tForm; uniform vec4 uMap; uniform vec4 uKnown; uniform float uTrue; // uTrue: world.trueColours; uKnown: the scanned land, x z of two corners (country-land.js makes up what lies past it)
uniform sampler2D tGround; uniform sampler2D tHard; uniform sampler2D tPine; uniform vec3 uSun; uniform vec2 uDay; // uDay (only in a Full day): how much of the midday sun level ground gets; what is painted of it
${X.NATURAL_GLSL}
${X.countryYards.GLSL}
float yard(vec2 p) { return uPix < 3.0 ? smoothstep(0.45, 0.72, swYard(p)) : 0.0; } // 1: no trees here, a house stands near (country-yards.js; its picture only goes 4 km out)
float hs(ivec2 i) { uint h = uint(i.x) * 374761393u + uint(i.y) * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; return float(h) / 4294967296.0; } // (hash in util.js)
float vn(vec2 p) { ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); // (vnoise in util.js: -1..1)
  return mix(mix(hs(i), hs(i + ivec2(1, 0)), f.x), mix(hs(i + ivec2(0, 1)), hs(i + ivec2(1, 1)), f.x), f.y) * 2.0 - 1.0; }
float nz(vec2 p, float w) { // soft noise, 0..1, in patches some w m wide
  vec2 q = p / (w * 4.0); float l = max(log2(uPix * 256.0 / w), 0.0);
  return smoothstep(0.2, 0.8, 0.5 * (textureLod(tGround, mat2(0.878, 0.479, -0.479, 0.878) * q, l).a + textureLod(tGround, mat2(0.362, 0.932, -0.932, 0.362) * q * 0.731 + 0.37, l).a)); }
vec4 soft4(sampler2D t, vec2 u) { // a texture of the land without its squares (B-spline)
  vec2 g = u * uLandN - 0.5, f = fract(g); g -= f; vec2 e = 1.0 - f, w0 = e * e * e / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0, a = w0 + w1, b = 1.0 - a;
  vec2 p = (g - 0.5 + w1 / a) / uLandN, q = (g + 1.5 + w3 / b) / uLandN;
  return (texture2D(t, p) * a.x + texture2D(t, vec2(q.x, p.y)) * b.x) * a.y + (texture2D(t, vec2(p.x, q.y)) * a.x + texture2D(t, q) * b.x) * b.y; }
float cover(float d, float hw) { // how much of a texel a line covers whose middle is d m away, hw m to each side
  float a = max(uPix * 0.5, 0.35); return min(hw, a) / a * (1.0 - smoothstep(max(hw, a) - a, max(hw, a) + a, d)); }
float fine(float size) { return 1.0 - smoothstep(size * 0.35, size, uPix); } // 1 where detail of this size (m) can be drawn, 0 where a texel swallows it

struct Plot { vec2 q; vec2 lo; vec2 hi; vec2 out0; vec2 out1; ivec2 id; vec2 dir; };
float line(float k, int s) { return k + (hs(ivec2(int(k), s)) - 0.5) * 0.5; }
Plot plotAt(vec2 p) {
  vec2 g = p / 2700.0; ivec2 c = ivec2(floor(g)), b = c; float best = 9.0; vec2 mid = vec2(0.0); // farms of one lie of the land
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 n = c + ivec2(x, y); vec2 m = vec2(n) + 0.5 + (vec2(hs(n), hs(n + ivec2(77, 31))) - 0.5) * 0.8; float d = distance(g, m);
    if (d < best) { best = d; b = n; mid = m; } }
  float a = (hs(b + ivec2(5, 9)) - 0.5) * 0.75; vec2 k = vec2(cos(a), sin(a)); Plot P; P.dir = k;
  p += 14.0 * vec2(vn(p / 310.0), vn(p / 310.0 + 9.0)); // (old boundaries are never quite straight)
  p -= mid * 2700.0; P.q = vec2(dot(p, k), dot(p, vec2(-k.y, k.x)));
  const vec2 B = vec2(640.0, 430.0); vec2 f = floor(P.q / B), u = P.q / B; int s = b.x * 131 + b.y * 17;
  if (u.x < line(f.x, s)) f.x -= 1.0; else if (u.x >= line(f.x + 1.0, s)) f.x += 1.0;
  if (u.y < line(f.y, s + 7)) f.y -= 1.0; else if (u.y >= line(f.y + 1.0, s + 7)) f.y += 1.0;
  P.lo = vec2(line(f.x, s), line(f.y, s + 7)) * B; P.hi = vec2(line(f.x + 1.0, s), line(f.y + 1.0, s + 7)) * B; P.out0 = P.lo; P.out1 = P.hi;
  P.id = ivec2(f) + b * 64;
  for (int n = 0; n < 4; n++) { vec2 z = P.hi - P.lo; float h = hs(P.id + ivec2(n * 7, 3)), t = 0.33 + 0.34 * hs(P.id + ivec2(3, n * 5 + 1));
    if (max(z.x, z.y) < 120.0 + 190.0 * h) break;
    if (z.x > z.y) { float m = P.lo.x + z.x * t; if (P.q.x > m) { P.lo.x = m; P.id += ivec2(911, 37); } else { P.hi.x = m; P.id += ivec2(353, 71); } }
    else { float m = P.lo.y + z.y * t; if (P.q.y > m) { P.lo.y = m; P.id += ivec2(17, 811); } else { P.hi.y = m; P.id += ivec2(59, 239); } } }
  return P; }
vec4 sides(Plot P, vec2 q) { return abs(vec4(q.x - P.lo.x, P.hi.x - q.x, q.y - P.lo.y, P.hi.y - q.y)); } // m to the line of each side
vec4 keys(Plot P) { ivec4 k = floatBitsToInt(vec4(P.lo.x, P.hi.x, P.lo.y, P.hi.y)); // a random number for each side, the same from the field across it
  return vec4(hs(ivec2(k.x, 1)), hs(ivec2(k.y, 1)), hs(ivec2(k.z, 2)), hs(ivec2(k.w, 2))); }
float hedge(Plot P, vec4 has, vec2 q, vec2 p) { float w = 1.8 + 4.5 * nz(p, 13.0), a = max(uPix * 0.6, 0.8); vec4 d = has * (1.0 - smoothstep(vec4(w - a), vec4(w + a), sides(P, q))) * min(1.0, w / a);
  return max(max(d.x, d.y), max(d.z, d.w)) * smoothstep(0.34, 0.5, nz(p.yx, 31.0)); }

// What a machine that goes up and down a field leaves behind: v, u: m across and along its way, w: how wide it works (m). About -1..1
float passes(float u, float v, float w, ivec2 id) { float k = v / w, i = floor(k), s = abs(fract(k) - 0.5) * 2.0;
  return ((hs(id + ivec2(int(i), 41)) - 0.5) * 1.1 + (mod(i, 2.0) - 0.5) * 0.7) * fine(w * 1.6) + 0.55 * vn(vec2(u / 60.0 + i * 3.0, v / 2.3)) * fine(4.0) - 0.6 * smoothstep(0.72, 1.0, s) * fine(5.0); }
// The colour of a field: hollow -1 ridge .. 1 hollow
vec3 fieldLook(Plot P, vec2 p, float hollow) {
  float kind = hs(P.id + ivec2(1, 2)), r = hs(P.id + ivec2(8, 5)), r2 = hs(P.id + ivec2(21, 13)); vec2 z = P.hi - P.lo, q = P.q - P.lo;
  bool lng = z.x > z.y; float v = lng ? q.y : q.x, u = lng ? q.x : q.y; vec4 sd = sides(P, P.q); float rim = min(min(sd.x, sd.y), min(sd.z, sd.w));
  vec2 pw = p + 5.0 * vec2(vn(p / 31.0 + 2.0), vn(p.yx / 31.0 - 5.0)); // (or the noise shows as a weave)
  float a = nz(p, 95.0), b = nz(pw + 300.0, 24.0), c = nz(pw, 5.0), dry = clamp(0.12 + 0.62 * r + 0.55 * (a - 0.5) - 0.35 * hollow, 0.0, 1.0);
  vec3 lush = vec3(0.058, 0.088, 0.027), pale = vec3(0.118, 0.118, 0.05), col = mix(lush, pale, dry);
  if (kind < 0.46) { // pasture: patches of weeds, trodden places, darker where it is wet
    col *= 0.84 + 0.3 * b; col = mix(col, col * vec3(0.66, 0.75, 0.7), smoothstep(0.55, 0.8, c) * 0.55 * fine(9.0)); col = mix(col, vec3(0.15, 0.115, 0.07), smoothstep(0.78, 0.95, nz(p.yx + 90.0, 38.0)) * 0.4);
  } else if (kind < 0.72) { // hay: cut in swaths up and down the field, round its edge first
    float cut = smoothstep(0.35, 0.6, r2), w = 8.5 + 2.5 * r, t = rim < w * 3.0 ? rim : v;
    col = mix(mix(lush * 1.12, pale, dry * 0.7), mix(vec3(0.15, 0.155, 0.066), vec3(0.2, 0.18, 0.09), r), cut * 0.85);
    col *= 1.0 + 0.13 * passes(u, t, w, P.id); col *= 0.92 + 0.16 * b;
    if (cut > 0.6 && r2 > 0.72) { vec2 e = vec2(u, v) / vec2(38.0, w * 3.0), i = floor(e), o = (fract(e) - 0.5 - (vec2(hs(ivec2(i) + P.id), hs(ivec2(i.yx) + P.id)) - 0.5) * vec2(0.6, 0.2)) * vec2(38.0, w * 3.0); // round bales
      col = mix(col, vec3(0.27, 0.22, 0.11), cover(length(o), 0.95) * step(9.0, rim)); col *= 1.0 - 0.55 * cover(length(o + uSun.xz * 1.6), 0.9) * step(9.0, rim); }
  } else if (kind < 0.82) { // maize, soya: deep green, rows
    col = mix(vec3(0.036, 0.066, 0.017), vec3(0.06, 0.088, 0.024), r) * (0.9 + 0.2 * b); col *= 1.0 + 0.1 * sin(v / 6.1 * 6.2832) * fine(6.0) + 0.1 * passes(u, v, 18.3, P.id); col = mix(col, vec3(0.115, 0.108, 0.055), 0.45 * smoothstep(0.62, 0.9, nz(pw, 45.0))); // (thin places) col = mix(col, pale, cover(abs(rim - 4.0), 3.0));
  } else if (kind < 0.875) { // stubble
    col = mix(vec3(0.185, 0.156, 0.085), vec3(0.142, 0.13, 0.066), 0.65 * b + 0.35 * a); col *= 1.0 + 0.11 * passes(u, v, 9.1, P.id);
  } else if (kind < 0.9) { // ploughed, red-brown clay
    col = mix(vec3(0.112, 0.078, 0.05), vec3(0.084, 0.064, 0.045), smoothstep(0.2, 0.8, a)) * (0.88 + 0.24 * b); col *= 1.0 + 0.12 * passes(u, v, 7.3, P.id); col = mix(col, vec3(0.085, 0.092, 0.04), 0.35 * smoothstep(0.6, 0.85, nz(pw, 60.0)));
  } else { // gone to brush
    float l = max(log2(uPix * 4.0), 0.0), k = smoothstep(0.25, 0.75, nz(pw, 38.0)); vec2 h = p.yx / 512.0 + 0.3, e = uSun.zx / max(uSun.y, 0.25) * 2.2 / 512.0; vec4 t = textureLod(tHard, h, l); // bushes, cedars: treetops at half their size
    vec4 t2 = textureLod(tHard, h + e, l); float s = step(t.b, k * 0.9 - 0.08) * smoothstep(0.2, 0.32, t.a), sh = step(t2.b, k * 0.9 - 0.08) * smoothstep(0.24, 0.4, t2.a);
    col = mix(lush, pale, 0.3 + 0.7 * b) * (0.78 + 0.34 * c) * (1.0 - 0.5 * sh * fine(8.0)); col = mix(col, mix(vec3(0.042, 0.064, 0.024), vec3(0.06, 0.082, 0.03), t.b) * (0.4 + 1.35 * t.r), mix(0.42 * k, s, fine(8.0))); }
  if (kind < 0.8) { float g = cover(abs(abs(sd.x - 7.0 - 3.0 * b) - 0.85), 0.42) * step(0.45, r2); col = mix(col, vec3(0.19, 0.15, 0.1), g * 0.55); } // the track along one side: two ruts
  return col * (0.93 + 0.14 * c); }

// Where people live: rgb colour, a: 1 where the sun reaches, less in the shade of a roof
vec4 townLook(Plot P, vec2 p, vec4 top) {
  vec2 C = vec2(118.0, 78.0), g = P.q / C, i = floor(g), f = (g - i) * C, m = min(f, C - f); ivec2 id = ivec2(i) + P.id.yx * 0 + ivec2(P.dir * 900.0);
  float a = nz(p, 60.0), b = nz(p, 11.0), shade = 1.0; vec3 col = mix(vec3(0.062, 0.094, 0.03), vec3(0.11, 0.115, 0.05), a) * (0.85 + 0.3 * b), roof; vec2 so = uSun.xz / max(uSun.y, 0.25);
  float kind = hs(id + ivec2(4, 4)), st = min(m.x, m.y);
  if (kind < 0.13) { // shops, sheds, a school: big flat roofs and parking
    vec2 o = abs(f - C * 0.5 + vec2(9.0, 4.0)) - vec2(26.0 + 14.0 * hs(id), 15.0 + 9.0 * hs(id + 5)); float d = max(o.x, o.y), s = max(abs(f.x - C.x * 0.5 + 9.0 + so.x * 6.0) - 26.0 - 14.0 * hs(id), abs(f.y - C.y * 0.5 + 4.0 + so.y * 6.0) - 15.0 - 9.0 * hs(id + 5));
    col = mix(col, vec3(0.13, 0.13, 0.13) * (0.85 + 0.3 * b), smoothstep(6.0, 9.0, st)); col *= 1.0 + 0.35 * step(0.5, fract(f.x / 5.6)) * step(0.6, fract(f.y / 17.0)) * fine(4.0) * step(9.0, st);
    shade = 1.0 - 0.75 * smoothstep(0.6, -0.6, s); roof = mix(vec3(0.19, 0.19, 0.186), vec3(0.12, 0.117, 0.112), step(0.4, hs(id + 9))) * (0.9 + 0.2 * b); float r = smoothstep(max(uPix, 1.0) * 0.5, -max(uPix, 1.0) * 0.5, d); col = mix(col, roof, r); shade = max(shade, r);
  } else { // houses: two rows of lots to a block
    vec2 L = vec2(23.6, 39.0), j = floor(f / L), e = f - (j + 0.5) * L; ivec2 n = id * 8 + ivec2(j); float h = hs(n);
    e -= (vec2(hs(n + 3), hs(n + 6)) - 0.5) * vec2(6.0, 9.0);
    if (h < 0.72) { vec2 w = vec2(5.0 + 2.5 * hs(n + 11), 4.2 + 1.6 * hs(n + 14)); if (hs(n + 17) < 0.3) w = w.yx; vec2 o = abs(e) - w, s = abs(e + so * 3.6) - w; float d = max(o.x, o.y), t = hs(n + 20), r = smoothstep(max(uPix, 0.8) * 0.5, -max(uPix, 0.8) * 0.5, d);
      col = mix(col, vec3(0.17, 0.165, 0.155), cover(abs(e.x - w.x - 2.6), 1.5) * step(0.0, (j.y - 0.5) * e.y)); // the drive
      shade = 1.0 - 0.75 * smoothstep(0.5, -0.5, max(s.x, s.y)); roof = t < 0.4 ? vec3(0.075, 0.075, 0.08) : t < 0.66 ? vec3(0.13, 0.115, 0.1) : t < 0.84 ? vec3(0.17, 0.165, 0.16) : t < 0.93 ? vec3(0.14, 0.07, 0.05) : vec3(0.26, 0.268, 0.27);
      float ridge = w.x > w.y ? e.y : e.x, sun = dot(w.x > w.y ? P.dir.yx * vec2(-1.0, 1.0) : P.dir, uSun.xz) * sign(ridge); col = mix(col, roof * (1.0 + 0.45 * sun), r); shade = max(shade, r); }
    float t = smoothstep(0.45, 0.6, nz(p + 77.0, 26.0)) * smoothstep(0.3, 0.5, top.a) * fine(9.0); col = mix(col, vec3(0.034, 0.054, 0.02) * (0.5 + top.b), t); shade = mix(shade, min(1.0, top.r * 1.3), t);
    col = mix(col, vec3(0.036, 0.055, 0.021), 0.42 * smoothstep(0.45, 0.6, nz(p + 77.0, 26.0)) * (1.0 - fine(9.0))); }
  col = mix(col, vec3(0.135, 0.133, 0.13), cover(st, 3.4)); // the streets
  return vec4(col, shade); }

void woodsLook(vec2 p, Plot P, vec4 form, float steep, out vec3 col, out vec4 top) {
  // stands of pine among the hardwoods, and stands of other hardwoods: where species() in forest.js has them
  vec2 w = p + 55.0 * (vec2(nz(p + 900.0, 110.0), nz(p.yx + 400.0, 110.0)) - 0.5); // (their edges wander)
  float pk = smoothstep(0.05, 0.62, vn(w * 0.006 + vec2(11.0, -4.0)) + 0.25 * (nz(p, 60.0) - 0.5)) * 0.7 + 0.1, st = mix(0.5, vn(w * 0.011 + vec2(7.0, 0.0)) * 0.5 + 0.5, 0.75), l = max(log2(uPix * 2.0) - 0.35, 0.0), mean = smoothstep(1.5, 5.0, uPix);
  vec4 a = textureLod(tHard, p / ${TILE.toFixed(1)}, l), b = textureLod(tPine, p / ${TILE.toFixed(1)}, l);
  float pine = smoothstep(0.5, 0.72, pk + 0.3 * (nz(p.yx, 24.0) - 0.5)); b.r = min(1.0, b.r * 1.3); top = mix(a, b, pine);
  float isPine = mix(mix(smoothstep(0.03, -0.03, a.b - pk * 0.8), pk, mean), 1.0, pine), t = clamp(st * 0.6 + top.b * 0.4, 0.0, 1.0) * 4.0;
  col = t < 1.0 ? mix(vec3(0.045, 0.07, 0.025), vec3(0.056, 0.084, 0.028), t) : t < 2.0 ? mix(vec3(0.056, 0.084, 0.028), vec3(0.072, 0.096, 0.032), t - 1.0) : t < 3.0 ? mix(vec3(0.072, 0.096, 0.032), vec3(0.05, 0.078, 0.034), t - 2.0) : mix(vec3(0.05, 0.078, 0.034), vec3(0.088, 0.1, 0.036), t - 3.0);
  col = mix(col, vec3(0.034, 0.055, 0.029), isPine * 0.8); col *= 0.72 + 0.56 * mix(top.b, 0.5, 0.35);
  col *= mix(vec3(0.8, 0.87, 0.95), vec3(1.2, 1.12, 0.98), nz(p, 330.0)) * (0.84 + 0.32 * nz(p.yx, 90.0));
  float hollow = clamp((form.r - 0.5) * 2.0, -1.0, 1.0), deep = clamp((form.g - 0.5) * 2.0, -1.0, 1.0), k = clamp(0.6 * hollow + 0.7 * deep, -1.0, 1.0);
  col *= k > 0.0 ? mix(vec3(1.0), vec3(0.66, 0.76, 0.8), k) : mix(vec3(1.0), vec3(1.26, 1.17, 1.0), -k);
  float gully = abs(nz(p + 500.0, 75.0) - 0.5) * 2.0; col *= 1.0 - 0.34 * smoothstep(0.1, 0.4, steep) * (1.0 - smoothstep(0.0, 0.34, gully)); // the runs that water cuts into a slope
  float young = step(hs(P.id + ivec2(71, 9)), 0.06) * (1.0 - smoothstep(0.16, 0.24, steep)); // felled some years ago: young trees
  col = mix(col, vec3(0.066, 0.092, 0.032), young * 0.5); top.rg = mix(top.rg, vec2(0.6, 0.88), young * 0.45);
  col *= vec3(0.79, 0.86, 0.75); // as the single treetops look that stand nearer by (forest.js)
  col *= 1.0 + 0.2 * (nz(p.yx + 40.0, max(uPix * 2.5, 6.0)) - 0.5) * mean; } // (from far, crowns still leave a grain)

void main() {
  vec2 p = uOff + gl_FragCoord.xy * uPix;
  vec2 wob = 6.0 * vec2(vn(p / 34.0), vn(p / 34.0 + 9.0)) + 2.2 * vec2(vn(p / 9.0 + 3.0), vn(p / 9.0 + 5.0)); wob *= max(1.0, uCell / 22.0);
  vec4 L = soft4(tLand, (p + wob) * uAt.xy + uAt.zw), own = soft4(tOwn, (p + wob * 0.8) * uAt.xy + uAt.zw);
  float yd = yard(p); L.x *= 1.0 - yd;
  vec2 mu = (p - uMap.xy) / uMap.zw; vec4 hill = texture2D(tSun, mu), form = texture2D(tForm, mu);
  vec3 n = vec3(hill.b * 2.0 - 1.0, 0.0, hill.a * 2.0 - 1.0); n.y = sqrt(max(0.05, 1.0 - dot(n, n)));
  float steep = form.b, hollow = clamp((form.r - 0.5) * 2.0, -1.0, 1.0), open = L.y, built = L.z, wet = L.w, sun = 1.0, sky = 1.0;
  Plot P = plotAt(p); vec3 wood; vec4 top;
  float past = max(max(uKnown.x - p.x, p.x - uKnown.z), max(uKnown.y - p.y, p.y - uKnown.w)); // the made-up land has no woodlots of its own: some of its fields are woods
  if (past > 0.0) L.x = max(L.x, step(hs(P.id + ivec2(5, 77)), 0.36) * smoothstep(0.0, 900.0, past)); woodsLook(p, P, form, steep, wood, top);
  vec4 has = step(keys(P), vec4(0.55)), sd = sides(P, P.q);

  // what is neither field nor town nor water nor wood: brush and thin grass
  vec3 col = mix(vec3(0.062, 0.078, 0.03), vec3(0.115, 0.1, 0.055), nz(p, 40.0) * 0.7 + 0.3 * smoothstep(0.2, 0.5, steep)) * (0.8 + 0.4 * nz(p, 7.0));
  vec3 crop = fieldLook(P, p, hollow);
  col = mix(col, crop, smoothstep(0.12, 0.45, open));
  // hedges, and the lanes between the farms
  float farm = smoothstep(0.25, 0.55, open) * (1.0 - smoothstep(0.02, 0.3, own.a));
  if (farm > 0.0) {
    float h = hedge(P, has, P.q, p) * farm; vec2 s = vec2(dot(uSun.xz, P.dir), dot(uSun.xz, vec2(-P.dir.y, P.dir.x))) / max(uSun.y, 0.25);
    float sh = max(hedge(P, has, P.q + s * 2.5, p + uSun.xz * 2.5), hedge(P, has, P.q + s * 5.0, p + uSun.xz * 5.0)) * farm;
    sun *= 1.0 - 0.8 * sh * (1.0 - h) * fine(12.0); col = mix(col, wood * 0.95, h); sun = mix(sun, mix(0.55, top.r * 1.25, fine(6.0)), h); sky *= mix(1.0, top.g, h);
  }
  float gap = 0.0; // 1: a narrow opening in the woods, along a road or a stream
  if (uPix < 10.0) {
    vec4 near = vec4(texture2D(tLand, (p + vec2(30.0, 0.0)) * uAt.xy + uAt.zw).r, texture2D(tLand, (p - vec2(30.0, 0.0)) * uAt.xy + uAt.zw).r, texture2D(tLand, (p + vec2(0.0, 30.0)) * uAt.xy + uAt.zw).r, texture2D(tLand, (p - vec2(0.0, 30.0)) * uAt.xy + uAt.zw).r);
    gap = smoothstep(0.35, 0.65, max(min(near.x, near.y), min(near.z, near.w))) * (1.0 - wet) * (1.0 - yd); built *= 1.0 - 0.9 * gap; }
  if (built > 0.05) { vec4 t = townLook(P, p, top); float k = smoothstep(0.3, 0.55, built + 0.12 * (nz(p, 45.0) - 0.5)); col = mix(col, t.rgb, k); sun = mix(sun, t.a, k); }
  { // lanes: on the lines between the blocks, most of them, where the land is open and not steep
    vec4 o = abs(vec4(P.q.x - P.out0.x, P.out1.x - P.q.x, P.q.y - P.out0.y, P.out1.y - P.q.y)); ivec4 kk = floatBitsToInt(vec4(P.out0.x, P.out1.x, P.out0.y, P.out1.y));
    vec4 r = vec4(hs(ivec2(kk.x, 5)), hs(ivec2(kk.y, 5)), hs(ivec2(kk.z, 6)), hs(ivec2(kk.w, 6))); vec4 on = step(r, vec4(0.62)); o += (1.0 - on) * 1e4; float d = min(min(o.x, o.y), min(o.z, o.w));
    float who = d == o.x ? r.x : d == o.y ? r.y : d == o.z ? r.z : r.w, k = max(smoothstep(0.2, 0.5, open), smoothstep(0.2, 0.45, built)) * (1.0 - smoothstep(0.14, 0.26, steep)) * (1.0 - smoothstep(0.02, 0.2, own.a)) * (1.0 - smoothstep(0.1, 0.4, wet));
    if (k > 0.0) { vec3 verge = vec3(0.115, 0.12, 0.052), road = who < 0.36 ? vec3(0.125, 0.123, 0.12) : vec3(0.23, 0.19, 0.14); float w = who < 0.36 ? 2.9 : 2.1; col = mix(col, verge, cover(d, w + 3.0) * 0.8 * k); float c = cover(d, w) * k; col = mix(col, road, c); sun = mix(sun, 1.0, max(c, 0.6 * cover(d, w + 3.0) * k)); }
  }
  if (own.a > 0.01 && uTrue > 0.5) { // the whole world's own colours as they are: sand, granite and roofs are no clay that grass creeps over
    vec3 c = own.rgb / own.a; c *= c; float g = swGreen(c); // (green is turf and brush, in the muted green of the ground near by)
    c = mix(0.66 * c, 0.95 * swNatural(c, g, 0.25 + 0.5 * nz(p, 90.0)), g); col = mix(col, c * (0.78 + 0.24 * nz(p, 13.0) + 0.2 * nz(p, 3.0)), smoothstep(0.0, 0.5, own.a)); sun = mix(sun, 1.0, own.a);
  } else if (own.a > 0.01) { // laid out by hand: the world's own colour
    vec3 c = own.rgb / own.a; c *= c;
    if (c.r > c.g) { vec4 o = soft4(tOwn, (p + 38.0 * (vec2(nz(p, 40.0), nz(p.yx + 70.0, 40.0)) - 0.5)) * uAt.xy + uAt.zw); c = o.rgb / max(o.a, 0.01); c *= c; } // (bare clay has no even edge)
    float g = swGreen(c), a = nz(p, 90.0), b = nz(p, 13.0); vec3 m = swNatural(c, g, clamp(0.2 + 0.7 * a, 0.0, 1.0)); float red = smoothstep(1.5, 3.0, c.r / max(c.g, 0.01));
    float worn = nz(p, 19.0) * 0.6 + nz(p.yx, 7.0) * 0.4; red = smoothstep(0.42, 0.62, red * 0.8 + 0.75 * (worn - 0.5)); // (grass creeps in from the sides)
    if (c.r > c.g) m = mix(mix(vec3(0.07, 0.085, 0.034), vec3(0.12, 0.105, 0.055), worn), m, 0.2);
    m = mix(m, mix(vec3(0.13, 0.068, 0.04), vec3(0.195, 0.122, 0.078), nz(p, 30.0)) * (0.7 + 0.6 * worn) * (1.0 + 0.18 * cover(abs(fract(nz(p, 70.0) * 5.0) - 0.5) * 14.0, 1.2)), red); // red clay, graded and washed, with tracks
    float t = dot(m, vec3(0.333)); m *= 1.0 - 0.38 * smoothstep(0.06, 0.13, t) * (1.0 - red);
    vec2 pw = p + 5.0 * vec2(vn(p / 31.0 + 2.0), vn(p.yx / 31.0 - 5.0)); float turf = g * smoothstep(0.03, 0.06, t) * (1.0 - red), weed = smoothstep(0.5, 0.62, nz(pw, 7.0) * 0.6 + nz(pw.yx, 31.0) * 0.4);
    m *= 1.0 + 0.15 * passes(P.q.x, P.q.y, 9.0, P.id * 0) * turf; // mown up and down, the whole field the same way
    m = mix(m, m * vec3(0.68, 0.8, 0.7), weed * 0.5 * turf); m = mix(m, vec3(0.135, 0.122, 0.062), 0.3 * smoothstep(0.55, 0.8, nz(pw + 70.0, 52.0)) * turf); // clover, dry places
    col = mix(col, m * (0.86 + 0.16 * b + 0.14 * nz(pw, 3.0)), smoothstep(0.0, 0.5, own.a)); sun = mix(sun, 1.0, own.a);
    vec4 u = textureLod(tHard, p / 760.0 + 0.6, max(log2(uPix * 2.7), 0.0)); // the world has a wood's floor here, but no wood: young growth
    float bush = (1.0 - smoothstep(0.12, 0.2, dot(c, vec3(0.25, 0.65, 0.1)))) * smoothstep(0.0, 0.5, own.a) * (1.0 - red) * mix(0.75, smoothstep(0.12, 0.3, u.a), fine(8.0));
    col = mix(col, wood * (0.85 + 0.3 * u.b), bush); sun = mix(sun, min(1.0, u.r * 1.35), bush); sky *= mix(1.0, u.g, bush); }
  // the ground beside a wood: the trees' shadow, and less sky
  float slope = uSun.y / max(length(uSun.xz), 0.05); vec2 away = normalize(uSun.xz + 1e-5); float wk = smoothstep(0.36, 0.44, L.x + 0.26 * (top.a - 0.45) * fine(9.0)), shut = 0.0, lng = min(17.0 / slope, 60.0);
  if (uPix < 10.0 && wk < 1.0) { for (int i = 1; i <= 6; i++) { float t = lng * float(i) / 6.0; vec2 q = p + away * t; float c = texture2D(tLand, (q + wob) * uAt.xy + uAt.zw).r * (1.0 - yard(q)), h = smoothstep(0.32, 0.5, c) * (11.0 + 6.0 * textureLod(tHard, q / ${TILE.toFixed(1)}, max(log2(uPix * 2.0), 0.0)).a); shut = max(shut, smoothstep(-1.5, 1.5, h - slope * t)); }
    sun *= 1.0 - 0.9 * shut * fine(max(lng, 4.0) * 1.6); }
  sky *= 1.0 - 0.45 * smoothstep(0.1, 0.4, L.x) * (1.0 - wk);
  col = mix(col, wood * 1.15, 0.72 * gap); sun *= 1.0 - 0.45 * gap; sky *= 1.0 - 0.25 * gap; // overgrown, and seldom in the sun
  // the woods
  col = mix(col, wood, wk); sun = mix(sun, top.r, wk); sky = mix(sky, top.g, wk);
  float ndl = max(dot(n, uSun), 0.0);
#ifdef DAY // the sun of a Full day: against level ground, which gets what the midday sun gives it (how much less a low one gives is uSunK.w's part)...
  ndl = min(ndl / uSun.y, 2.2) * uDay.x; ndl = mix(ndl, mix(uDay.x, ndl, 0.8), wk);
  sun *= ndl * uDay.y; // ...with room above it for slopes that face the sun. (The hills' shadows come on top: render/hill-shade.js)
#else
  ndl = mix(ndl, mix(uSun.y, ndl, 0.8), wk);
  sun *= hill.r * ndl;
#endif
  sky *= mix(0.55, 1.0, smoothstep(0.35, 0.95, hill.g));
  float a = 0.88 * clamp(sun, 0.0, 1.0);
  // water, with a bare rim
  float w = smoothstep(0.42, 0.56, wet) * (1.0 - wk); col = mix(col, vec3(0.14, 0.11, 0.075), smoothstep(0.3, 0.45, wet) * (1.0 - wk) * 0.7);
  { float h = hs(P.id + ivec2(31, 7)); vec2 z = P.hi - P.lo; if (h < 0.09 && farm > 0.5 && min(z.x, z.y) > 90.0) { // a farm pond
      vec2 o = P.q - P.lo - z * (0.3 + 0.4 * vec2(hs(P.id + 3), hs(P.id + 4))); float r = 8.0 + 190.0 * h * h / 0.09, d = length(o * vec2(1.0, 0.75 + 7.0 * h)), e = max(uPix * 0.6, 0.7), dam = o.y + r * 0.62;
      d += (10.0 + r * 0.5) * (nz(p, 26.0) - 0.5) - r; { float k = max(6.0 - abs(d + dam), 0.0) / 6.0; d = max(d, -dam) + k * k * 1.5; } // (one side straight: the dam)
      col = mix(col, vec3(0.125, 0.1, 0.066), smoothstep(2.2 + e, 0.0, d) * 0.6 * (1.0 - wk)); w = max(w, smoothstep(e, -e, d) * (1.0 - wk)); } }
  col = mix(col, mix(vec3(0.014, 0.021, 0.014), vec3(0.052, 0.05, 0.029), nz(p, 300.0) * 0.9), w); sky = mix(sky, 1.0, w); // (green to muddy)
  gl_FragColor = vec4(max(col * sky, 0.0), mix(a, 1.0, w)); }`;

  X.countryPhoto = {
    PAINT,
    crowns: () => crowns,
    start: makeCrowns, // (for the midday sun: E.PAINT_SUN)
    light,
    stop: freeCrowns
  };
})();
