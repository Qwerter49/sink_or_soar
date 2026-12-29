/* Max graphics: what the glider and the pilot are made of, and the light on them.
   One shader draws everything on a craft but the sail and the wires: cloth, webbing, leather, carbon, metal, paint, the visor, the screen of
   the instrument. Each face knows its slot (SLOTS): a colour, how smooth it is and a kind, and the kind draws the fine work per pixel (weave,
   stitches, wrinkles) by formula or from two small pictures. So a whole pilot is one draw call, whatever they wear.
   Moving parts: every point follows one or two bones (a matrix each, in the craft's own frame), so a sleeve bends at the elbow.

   The light, all worked out in the craft's own frame:
     sun      shut out by the sail (its outline, by formula, for every craft) and, on your own glider, by the pilot and the frame: a small
              shadow picture of their own (SHADE.px over SHADE.reach metres: 3 mm sharp; the world's shadow picture has 6 cm pixels)
     sky      from all round: the picture below, smeared, looked up along the surface's own direction, so that every side of an arm or a helmet has its
              own light (blue from above, pale from the horizon, green from the woods). Under the sail its glowing underside takes the sky's place
     mirrored a small picture of the world all round (the sky's own colours, clouds, hazy hills, woods and fields below), drawn every
              ENV.every s, sharp for a visor and smeared for matt things; and the sail above, in its own colours

   From a chase camera thin tubes and straps are drawn a little thicker (THIN), or they would break up into dashes.

   To change: SLOTS (colours, 0xrrggbb; rough 0 mirror .. 1 matt; metal; coat: clear lacquer on top), SHADE, ENV.
   Uses: render/ultra/core.js, textures.js, render/cloud-shade.js, THREE.
   Used by: render/ultra/craft.js, craft-pilot.js, craft-frame.js, craft-sail.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    lin = SW.util.lin,
    BONES = 44; // (craft-pilot.js uses 43)
  const SCREEN_LIGHT = 1.25; // how bright white is on the instrument's screen (sunlight is 3.5)
  const SHADE = { px: 1536, reach: 4.1, mid: [0, -1.15, -0.15], far: 7, none: 80, skip: [2, 3] }, // m: the box round the frame and the pilot, and its middle; it is drawn every 2nd frame, from far m on every 3rd, from none m on no more
    ENV = { w: 512, h: 256, every: 1.5 };
  /* kind: 0 plain, 1 flying suit, 2 webbing, 3 carbon, 4 harness (its picture), 5 glove leather, 6 helmet paint, 7 visor, 8 grip tape,
     9 brushed metal, 10 screen, 11 soft cloth, 12 a glove. as: the scheme colour it takes. */
  const SLOTS = {
    pod: { color: 0x1b2a45, rough: 0.62, kind: 4, as: 'pod' },
    suit: { color: 0x656669, rough: 0.88, kind: 1 },
    chest: { color: 0x656669, rough: 0.88, kind: 11 }, // the suit without its panels
    accent: { color: 0x19a3d6, rough: 0.7, kind: 11, as: 'stripe' },
    black: { color: 0x232428, rough: 0.86, kind: 11 },
    glove: { color: 0x25262a, rough: 0.6, kind: 5 },
    hand: { color: 0x303136, rough: 0.6, kind: 12 }, // the glove itself: its panels and seams
    palm: { color: 0x4b4d50, rough: 0.72, kind: 5 },
    helmet: { color: 0xf3f6f9, rough: 0.35, kind: 6, coat: 1, as: 'helmet' },
    visor: { color: 0x05070a, rough: 0.04, kind: 7 },
    webbing: { color: 0x2a2b2f, rough: 0.8, kind: 2 },
    loop: { color: 0x8d2f28, rough: 0.75, kind: 2 }, // the hang loop and the parachute handle
    alloy: { color: 0xc4c8cc, rough: 0.34, metal: 1, kind: 9 },
    dark: { color: 0x2b2d31, rough: 0.38, metal: 0.8, kind: 9 }, // black anodised
    steel: { color: 0xb9bbbd, rough: 0.24, metal: 1, kind: 0 },
    carbon: { color: 0x2a2b2e, rough: 0.42, metal: 0.55, kind: 3, coat: 1 },
    grip: { color: 0x252527, rough: 0.9, kind: 8 },
    plastic: { color: 0x232428, rough: 0.5, kind: 0 },
    rubber: { color: 0x18191b, rough: 0.72, kind: 0 },
    white: { color: 0xe6e8ea, rough: 0.4, kind: 0 },
    screen: { color: 0xffffff, rough: 0.5, kind: 10, coat: 0.45 },
    bumper: { color: SW.vario.AMBER, rough: 0.62, kind: 0 }, // the instrument's rubber edge
    cord: { color: 0xf0b91e, rough: 0.75, kind: 0 }, // the VG rope (render/vg-rope.js COLOR.rope)
    sole: { color: 0x5b5a56, rough: 0.85, kind: 0 },
    boot: { color: 0x2c2b2a, rough: 0.7, kind: 5 },
    brass: { color: 0x9a7b3e, rough: 0.35, metal: 1, kind: 0 },
    cone: { color: 0xdfe3e6, rough: 0.36, kind: 13, coat: 0.5, as: 'le' }, // the nose cone
    pocket: { color: 0x1b2a45, rough: 0.75, kind: 11, as: 'te' }, // the cloth round the keel
    tint: { color: 0x808890, rough: 0.35, metal: 0.9, kind: 9 }, // anodised in the scheme's colour (set by paint)
    // at the training hills (craft-pilot-apron.js; the colours of render/lesson-gear.js)
    apron: { color: SW.apron.COLORS.cloth, rough: 0.92, kind: 11 },
    shirt: { color: SW.apron.COLORS.shirt, rough: 0.9, kind: 11 },
    denim: { color: SW.apron.COLORS.jeans, rough: 0.92, kind: 11 },
    skin: { color: SW.apron.COLORS.skin, rough: 0.55, kind: 0 },
    lid: { color: 0xf3f6f9, rough: 0.35, kind: 0, coat: 1, as: 'helmet' },
    sneaker: { color: SW.apron.COLORS.shoes, rough: 0.8, kind: 11 }
  };
  const NAMES = Object.keys(SLOTS),
    slot = Object.fromEntries(NAMES.map((n, i) => [n, i]));

  /* ---------- Pictures ---------- */
  // Cloth: r fine wrinkles, g broad folds, b woven threads, a leather grain. All tile.
  const CLOTH = `
float h2(vec2 i, vec2 p) { i = mod(i, p); vec3 q = fract(vec3(i.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h2(vec2 i, float p) { return h2(i, vec2(p)); }
float vn(vec2 x, vec2 p) { vec2 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(h2(i, p), h2(i + vec2(1, 0), p), f.x), mix(h2(i + vec2(0, 1), p), h2(i + vec2(1, 1), p), f.x), f.y); }
float vn(vec2 x, float p) { return vn(x, vec2(p)); }
float fbm(vec2 u, float p) { return (vn(u * p, p) * 0.55 + vn(u * p * 2.0, p * 2.0) * 0.28 + vn(u * p * 4.0, p * 4.0) * 0.17); }
float crease(float n) { float r = 1.0 - abs(2.0 * n - 1.0); return r * r * (3.0 - 2.0 * r); }
void main() { vec2 u = vUv, w = vec2(fbm(u, 5.0), fbm(u + 0.37, 5.0)) - 0.5;
  float broad = crease(vn((u + w * 0.22) * vec2(4.0, 5.0), vec2(4.0, 5.0))) * 0.7 + 0.3 * vn(u * 6.0 + 3.0, 6.0);
  float fine = crease(fbm(u + w * 0.12 + 0.2, 9.0)) * 0.6 + crease(fbm(u + w * 0.2 + 0.6, 17.0)) * 0.4;
  vec2 t = u * 128.0, c = floor(t), f = fract(t) - 0.5; float over = mod(c.x + c.y, 2.0);
  float thread = (over > 0.5 ? cos(f.x * 3.14159) * (0.75 + 0.25 * cos(f.y * 6.2832)) : cos(f.y * 3.14159) * (0.75 + 0.25 * cos(f.x * 6.2832))) * (0.8 + 0.2 * h2(c, 128.0));
  float a = 9.0, b = 9.0; vec2 x = u * 60.0, i = floor(x), g = fract(x);
  for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec2 o = vec2(z, y), q = o + 0.15 + 0.7 * vec2(h2(i + o, 60.0), h2(i + o + 31.0, 60.0)) - g; float d = dot(q, q);
    if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  gl_FragColor = vec4(fine, broad, thread, smoothstep(0.0, 0.35, sqrt(b) - sqrt(a)) * (0.75 + 0.25 * vn(u * 200.0, 200.0))); }`;
  /* The world all round, for reflections: x turns round the compass, y from straight down to straight up. Woods and fields below are only a
     likeness; the haze over them and the sky are the real ones. */
  const AROUND = `uniform sampler2D tGround;
${X.GLSL}
void main() { vec2 a = (vUv - 0.5) * vec2(6.2831853, 3.1415927); vec3 d = vec3(cos(a.y) * cos(a.x), sin(a.y), cos(a.y) * sin(a.x)), c;
  if (d.y > 0.0) { c = swSky(d); vec2 p = d.xz / (d.y + 0.10); float up = smoothstep(0.02, 0.10, d.y);
    float n = texture2D(tGround, p * 0.055 + 0.13).a * 0.66 + texture2D(tGround, p * 0.21).a * 0.34, k = smoothstep(0.53, 0.63, n) * up;
    float lit = 0.55 + 0.6 * smoothstep(0.52, 0.8, n) * (0.6 + 0.4 * max(dot(d, uSunD), 0.0));
    c = mix(c, uSunC * lit, k * 0.9); }
  else { float m = min(max(uAir.w, 30.0) / max(-d.y, 0.0006), 42000.0); vec2 p = d.xz * m + 700.0;
    float woods = texture2D(tGround, p / 6100.0).a, bits = texture2D(tGround, p / 310.0).b;
    vec3 g = mix(vec3(0.045, 0.072, 0.022), vec3(0.20, 0.23, 0.085), smoothstep(0.56, 0.62, woods)) * (0.7 + 0.8 * bits), T = swTau(d, m);
    c = g * exp(-T) + swScatter(T, d); }
  gl_FragColor = vec4(min(c, 30.0), 1.0); }`;
  const T = { cloth: { value: null }, env: { value: null }, pod: { value: null }, podMore: { value: null }, screen: { value: null } };
  let env = null,
    envPass = null,
    envAt = -9;
  function makePictures() {
    if (!T.cloth.value) {
      const t = new THREE.WebGLRenderTarget(1024, 1024, {
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.RepeatWrapping,
        minFilter: THREE.LinearMipmapLinearFilter,
        generateMipmaps: true,
        depthBuffer: false
      });
      t.texture.anisotropy = 8;
      const m = X.pass(CLOTH);
      X.draw(m, t);
      E.renderer.setRenderTarget(null);
      m.dispose();
      T.cloth.value = t.texture;
    }
    if (!env) {
      env = new THREE.WebGLRenderTarget(ENV.w, ENV.h, {
        type: THREE.HalfFloatType,
        wrapS: THREE.RepeatWrapping,
        minFilter: THREE.LinearMipmapLinearFilter,
        generateMipmaps: true,
        depthBuffer: false
      });
      envPass = X.pass(AROUND, { ...X.SHARED, tGround: { value: X.tex.ground } });
      T.env.value = env.texture;
      envAt = -9;
    }
  }
  function drawAround(now) {
    if (now - envAt < ENV.every) return;
    envAt = now;
    X.draw(envPass, env);
  }

  /* ---------- Shared by the gear, the sail and the wires ---------- */
  // swSail: does the sail stand in the way from p along d (both in the craft's frame, m)? x: 0 no .. 1 yes, y and z: where on it (u -1..1, c 0 the front .. 1 the back).
  const LIGHT_GLSL = `
uniform vec4 uWing; uniform vec2 uEdge[${SW.wing.EDGES}]; uniform float uTwo; uniform vec3 uSunG; uniform mat3 uViewG; uniform vec3 uGlow; uniform float uOwn; uniform mat4 uShadeM;
uniform highp sampler2DShadow tShade; uniform sampler2D tEnv; uniform sampler2D tSail; uniform sampler2D tCloth;
varying vec3 vCraft;
vec3 swSail(vec3 p, vec3 d, float soft) {
#ifdef SW_NO_SAIL
  return vec3(0.0);
#endif
  if (d.y < 0.03 || uWing.y < 0.01) return vec3(0.0);
  float t = (uWing.w - p.y) / d.y; float x = (p.x + d.x * t) / uWing.x; t = (uWing.w - 0.16 * min(x * x, 1.5) - p.y) / d.y;
  if (t <= 0.0) return vec3(0.0);
  vec3 q = p + d * t; float s = abs(q.x) / uWing.x, w = 0.004 + soft * t, k = min(s, 0.999) * ${(SW.wing.EDGES - 1).toFixed(1)}; int i = int(k);
  vec2 e = mix(uEdge[i], uEdge[i + 1], fract(k)) * uWing.z; float a = e.x, b = e.y; // its front and back edge there
  return vec3(smoothstep(0.03, 0.16, d.y) * smoothstep(-w, w, q.z - a) * smoothstep(-w, w, b - q.z) * smoothstep(-w, w, (1.0 - s) * uWing.x), q.x / uWing.x, clamp((q.z - a) / max(b - a, 0.05), 0.0, 1.0));
}
vec3 swSailColor(vec2 at, float wide) { // the lit cloth from below, over a patch wide m across (a pixel of its picture is 2.5 mm)
  float down = 1.0 - at.y; if (uTwo > 0.5) down = down * 0.5 + (at.y > 0.86 ? 0.5 : 0.0); // (the undersail, and behind it the upper skin)
  vec3 c = textureLod(tSail, vec2(at.x * 0.5 + 0.5, down), clamp(log2(max(wide, 0.003) / 0.0025), 0.0, 9.0)).rgb; return c * c * uGlow; }
float swShadow(vec3 p) { // the frame and the pilot between this point and the sun
  if (uOwn < 0.5) return 1.0;
  vec3 q = (uShadeM * vec4(p, 1.0)).xyz; if (any(greaterThan(abs(q - 0.5), vec3(0.499)))) return 1.0;
  const float e = ${(1.1 / SHADE.px).toFixed(7)};
  return 0.25 * (texture(tShade, q + vec3(e, 0.4 * e, 0.0)) + texture(tShade, q + vec3(-0.4 * e, e, 0.0)) + texture(tShade, q + vec3(-e, -0.4 * e, 0.0)) + texture(tShade, q + vec3(0.4 * e, -e, 0.0)));
}
vec3 swAround(vec3 d, float rough) { return textureLod(tEnv, vec2(atan(d.z, d.x) * 0.1591549 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.3183099 + 0.5), 7.0 * sqrt(rough)).rgb; }
vec3 swMirror(vec3 p, vec3 viewDir, float rough) { // what this point sees along a view-space direction: the sail overhead, or the world
  vec3 c = swAround(uCamM * viewDir, rough), s = swSail(p, uViewG * viewDir, 0.02 + rough * 0.6);
  return s.x > 0.0 ? mix(c, swSailColor(s.yz, (0.01 + rough * 0.9) * 1.6), s.x) : c;
}
float swStripe(float d, float w, float f) { return clamp((w + 0.5 * f - abs(d)) / f, 0.0, 1.0) * min(1.0, 2.0 * w / f); } // a line of half width w; f: how wide a pixel is there
float swStitch(vec2 m, vec2 f) { float a = (fract(m.x / 0.0044) - 0.5) * 0.0044; return swStripe(m.y, 0.0006, f.y) * mix(0.64, swStripe(a, 0.0014, f.x), smoothstep(0.0018, 0.0007, f.x)); }
`;
  /* ---------- The gear ---------- */
  const v4 = f =>
    `vec4[${NAMES.length}](${NAMES.map(
      n =>
        `vec4(${f(SLOTS[n])
          .map(x => x.toFixed(3))
          .join(', ')})`
    ).join(', ')})`;
  const GEAR_PARS = () => `
varying vec3 vRest; varying vec3 vRestN; varying vec2 vWhat; varying vec2 vGuv;
uniform vec3 uPaint[${NAMES.length}]; uniform sampler2D tPod; uniform sampler2D tPodMore; uniform sampler2D tScreen; uniform sampler2D tGround;
const vec4 SW_MADE[${NAMES.length}] = ${v4(s => [s.rough, s.metal || 0, s.coat || 0, s.kind])};
${LIGHT_GLSL}
vec3 swLit = vec3(0.0); float swH = 0.0, swRough = 0.5, swMetal = 0.0, swCoat = 0.0, swSheen = 0.0, swOpen = 1.0, swGloss = 1.0; // height of the fine relief (m), and what this point is made of
void swGear(inout vec3 c) {
  int slot = int(vWhat.x + 0.5); vec4 made = SW_MADE[slot]; c = uPaint[slot];
  swRough = made.x; swMetal = made.y; swCoat = made.z; swOpen = vWhat.y; int kind = int(made.w + 0.5);
  vec2 uv = vGuv, f = max(fwidth(uv), 1e-6); float px = length(vViewPosition) * 0.0011; // px: about the size of a pixel here (m)
  vec3 an = abs(normalize(vRestN)); vec2 flat_ = an.y > max(an.x, an.z) ? vRest.xz : an.x > an.z ? vRest.zy : vRest.xy;
  float near = smoothstep(0.0012, 0.0004, px), big = max(an.x, max(an.y, an.z)), sure = smoothstep(0.02, 0.14, 2.0 * big + min(an.x, min(an.y, an.z)) - an.x - an.y - an.z); // sure: 0 where flat_ changes sides
  if (kind == 1) { // flying suit: a seam under the arm, a coloured panel along the outside, a patch on the elbow; wrinkles and weave
    vec2 m = vec2(uv.x * 0.32, uv.y); float fx = f.x > 0.4 ? px : f.x * 0.32;
    vec4 w = texture2D(tCloth, m * vec2(3.1, 2.2)), w2 = texture2D(tCloth, m.yx * vec2(2.1, 2.6) + 0.4);
    float a = abs(fract(uv.x + 0.25) - 0.5), panel = swStripe(a, 0.055, f.x > 0.4 ? 0.02 : f.x) * smoothstep(0.051, 0.053, uv.y);
    c = mix(c, uPaint[${slot.accent}] * 0.8, panel);
    float edge = (a - 0.055) * 0.32, s = swStitch(vec2(uv.y, abs(edge) - 0.0035), vec2(f.y, fx));
    float under = (abs(fract(uv.x - 0.25) - 0.5)) * 0.32; s = max(s, swStitch(vec2(uv.y, under - 0.004), vec2(f.y, fx)));
    float arm = uv.y - 0.052; s = max(s * smoothstep(0.052, 0.054, uv.y), swStitch(vec2(uv.x * 0.4, arm - 0.004), vec2(fx, f.y)) * step(0.0, uv.y)); c = mix(c, vec3(0.16), s * 0.5); // arm: the seam where the sleeve is set in
    swH = w.r * 0.0014 + w2.g * 0.0042 - smoothstep(0.044, 0.05, uv.y) * (0.0012 * swStripe(edge, 0.0012, fx) + 0.0010 * swStripe(under, 0.0012, fx)) - 0.0016 * swStripe(arm, 0.0016, f.y) + s * 0.0003; c *= 1.0 - 0.35 * swStripe(arm, 0.0010, f.y);
    vec4 t = texture2D(tCloth, m * 11.0); swH += t.b * 0.00012 * near; c *= (0.68 + 0.3 * w.r + 0.24 * w2.g) * (1.0 + 0.14 * (t.b - 0.5) * near); swSheen = 0.45; swGloss = 0.4;
  } else if (kind == 2) { // webbing: ribs across, thicker edges, a line of stitches
    float rib = cos(uv.y * 6.2832 / 0.0021 + 2.4 * abs(fract(uv.x * 1.0 / 0.012) - 0.5)), k = smoothstep(0.0016, 0.0005, f.y);
    swH = rib * 0.00022 * k; c *= 0.86 + 0.18 * rib * k; swSheen = 0.35; swGloss = 0.6;
  } else if (kind == 3) { // carbon twill under lacquer
    vec2 t = uv / 0.0021, q = floor(t), g = fract(t) - 0.5; float over = step(mod(q.x + q.y, 4.0), 1.5), k = smoothstep(0.0016, 0.0005, max(f.x, f.y));
    swH = (over > 0.5 ? cos(g.x * 3.1416) : cos(g.y * 3.1416)) * 0.00009 * k; c *= mix(0.85, mix(0.55, 1.15, over), k);
    swRough = mix(0.5, 0.36, over * k);
  } else if (kind == 4) { // the harness: its picture says which colour; stitches and seams from its height
    vec3 m = texture2D(tPod, uv).rgb, h = texture2D(tPodMore, uv).rgb; vec2 q = vec2(uv.x * 1.0, uv.y * 1.5);
    c = mix(c, uPaint[${slot.accent}], m.r); c = mix(c, vec3(0.028, 0.029, 0.033), m.g); c = mix(c, vec3(0.62, 0.64, 0.66), m.b);
    vec4 w = texture2D(tCloth, q * vec2(1.2, 0.8)), t = texture2D(tCloth, q * 9.0);
    swH = (h.r - 0.5) * mix(0.007, 0.0025, smoothstep(0.0010, 0.0028, px)) + w.g * 0.0016 * (1.0 - m.g * 0.5) + w.r * 0.0004 + t.b * 0.00012 * near; swRough = mix(made.x, 0.88, m.g) + (h.g - 0.5) * 0.4;
    c *= 0.86 + 0.12 * w.r + 0.08 * w.g + 0.10 * (t.b - 0.5) * near; swSheen = 0.3; swGloss = 0.45;
  } else if (kind == 5) { // leather
    vec4 g = texture2D(tCloth, flat_ * 9.0), w = texture2D(tCloth, flat_ * 4.0 + 0.3) * sure; float k = smoothstep(0.0009, 0.0003, px) * sure;
    swH = g.a * 0.00022 * k + w.r * 0.0007; c *= 0.82 + 0.25 * mix(0.7, g.a, k) + 0.25 * (w.r - 0.5); swRough = made.x + 0.1 * (0.6 - g.a) * k; swSheen = 0.2;
    if (slot == ${slot.glove}) { // the cuff: a bound edge with two rows of stitches, ribs where it bends
      float flex = smoothstep(0.044, 0.047, uv.y) * smoothstep(0.069, 0.066, uv.y) * smoothstep(0.0015, 0.0007, f.y), rib = 0.5 + 0.5 * cos((uv.y - 0.0565) * 6.2832 / 0.0062), edge = smoothstep(0.0835, 0.0845, uv.y), s = max(swStitch(vec2(uv.x, uv.y - 0.0795), f), swStitch(vec2(uv.x, uv.y - 0.0735), f));
      swH += flex * rib * 0.0013 + edge * 0.0009 + s * 0.0002; c *= mix(1.0, 0.7 + 0.45 * rib, flex); c = mix(c, vec3(0.055, 0.057, 0.062), edge); c = mix(c, vec3(0.30), s * 0.6); }
  } else if (kind == 12) { // a glove. uv.x: m across the hand, to the little finger; uv.y: 0 the knuckles, -1 -2 the joints, -3 the tips, +1 the wrist
    vec3 nr = normalize(vRestN); float y = uv.y, back = smoothstep(0.1, 0.45, dot(nr.yz, normalize(mix(normalize(vRest.yz + 1e-5), vec2(0.76, -0.65), smoothstep(-0.1, 0.25, y))))), fx = max(f.x, 1e-5);
    vec4 g = texture2D(tCloth, flat_ * 9.0), w = texture2D(tCloth, flat_ * 4.0 + 0.3) * sure, t_ = texture2D(tCloth, flat_ * 14.0); float k = smoothstep(0.0009, 0.0003, px) * sure, grain = g.a, sew = 0.0;
    swH = w.r * 0.0008; c *= 0.85 + 0.3 * (w.r - 0.3); vec3 grey = vec3(0.115, 0.122, 0.135);
    if (y > 1.9) { float x = uv.x + 0.1, t = y - 2.0, over = smoothstep(0.1, 0.5, dot(nr.yz, normalize(vRest.yz + 1e-5))); // the thumb: two pads, creases at its joints, a seam down each side
      float m = min(abs(t - 0.62), abs(t - 0.30)) * 0.10, pad = smoothstep(0.0036, 0.0052, m) * smoothstep(0.0076, 0.0062, abs(x)) * over * smoothstep(0.24, 0.3, t);
      swH += pad * 0.0010 - 0.0007 * (swStripe(m, 0.0005, px) + swStripe(m - 0.0024, 0.0005, px)); c = mix(c, grey * (0.9 + 0.5 * (t_.b - 0.5) * k), pad * 0.8);
      sew = swStitch(vec2(t * 0.10, abs(x) - 0.0085), vec2(px)); back = max(over, 0.45);
    } else if (y < -0.12) { float mid = (fract(uv.x / 0.0214) - 0.5) * 0.0214, j = fract(-y), m = min(j, 1.0 - j) * 0.028; // m from the middle of the finger, from the nearest joint
      float pad = smoothstep(0.0036, 0.0052, m) * smoothstep(0.0078, 0.0064, abs(mid)) * back; swH += pad * 0.0009; c = mix(c, c * 1.35 + 0.004, pad);
      swH -= 0.0006 * back * (swStripe(m, 0.0004, px) + swStripe(m - 0.0021, 0.0004, px)); sew = swStitch(vec2(y * 0.028, abs(mid) - 0.0086), vec2(px)) * back * 0.7;
    } else { float m = y * 0.075, in_ = min(min(m - 0.006, 0.062 - m), 0.0345 - 0.16 * m - abs(uv.x)); // m inside the panel on the back of the hand
      float panel = smoothstep(-px, px, in_) * back, rim = swStripe(in_, 0.0011, px) * back; c = mix(c, grey * (0.8 + 0.5 * (t_.b - 0.5) * k), panel); grain = mix(grain, 0.7, panel); swH += t_.b * 0.00012 * k * panel;
      c = mix(c, uPaint[${slot.accent}] * 0.9, rim); swH += 0.0007 * smoothstep(0.0, 0.0012, in_) * back; sew = swStitch(vec2(m + uv.x, in_ - 0.0034), vec2(px)) * back;
      float bar = min(min(m - 0.016, 0.036 - m), 0.021 - abs(uv.x)), rib = 0.5 + 0.5 * cos(m * 6.2832 / 0.0055) * smoothstep(0.0022, 0.0009, px); // a ribbed guard over the knuckles
      float guard = smoothstep(-px, px, bar) * back; c = mix(c, vec3(0.016), guard); swH += guard * (0.0010 + 0.0007 * rib); sew *= 1.0 - guard; }
    c = mix(c, vec3(0.017, 0.018, 0.02) * 1.7, (1.0 - back) * 0.6); // the palm: another leather
    swH += grain * 0.00020 * k + sew * 0.0003; c *= 0.86 + 0.18 * mix(0.75, grain, k); c = mix(c, vec3(0.32), sew * 0.55); swRough = made.x + 0.12 * (0.6 - grain) * k; swSheen = 0.2;
  } else if (kind == 6) { // helmet paint: a coloured sweep along the jaw, thin lines above it, a stripe over the crown
    vec3 p = vRest; float jaw = -0.030 + 0.30 * p.z + 1.1 * p.z * p.z, e = p.y - jaw, w = max(fwidth(e), 1e-5);
    vec3 two = uPaint[${slot.accent}], ink = vec3(0.012);
    c = mix(c, two, clamp(0.5 - e / w, 0.0, 1.0)); c = mix(c, ink, swStripe(e - 0.0015, 0.0022, w)); c = mix(c, two, swStripe(e - 0.010, 0.0020, w));
    float x = abs(p.x), top = smoothstep(0.05, 0.07, p.y + 0.35 * max(p.z, 0.0)), wx = max(fwidth(x), 1e-5), hw = 0.013 + 0.05 * max(p.z + 0.06, 0.0);
    c = mix(c, ink, top * clamp(0.5 + (hw - x) / wx, 0.0, 1.0)); c = mix(c, two, top * swStripe(x - hw - 0.005, 0.0016, wx));
    vec4 g = texture2D(tCloth, flat_ * 2.0); swCoat = 1.0; swRough = 0.4; swSheen = 0.0; c *= 0.97 + 0.03 * g.g;
    float under = smoothstep(-0.80, -0.86, vRestN.y) * step(p.y, -0.075); c = mix(c, vec3(0.012), under); swCoat = 1.0 - under; swRough = mix(0.4, 0.95, under); swOpen *= 1.0 - 0.8 * under; // looking up into it: the lining
  } else if (kind == 7) { swRough = 0.03; swMetal = 0.0; swCoat = 1.0; }
  else if (kind == 8) { // grip tape wound round the bar, each turn over the last
    float t = fract((uv.y + uv.x * 0.18) / 0.026), k = texture2D(tCloth, uv * 7.0).a, n = smoothstep(0.0010, 0.0003, px);
    swH = 0.0009 * t * smoothstep(1.0, 0.93, t) + k * 0.00025 * n; c *= (0.75 + 0.5 * k * n) * (0.55 + 0.45 * smoothstep(0.0, 0.10, t)); swSheen = 0.2;
  } else if (kind == 9) { // drawn metal: faint lines along it
    float g = texture2D(tGround, vec2(uv.y * 1.2, uv.x * 46.0)).a; swRough = made.x * (0.8 + 0.45 * g); c *= 0.94 + 0.1 * g;
  } else if (kind == 10) { vec3 s = texture2D(tScreen, uv).rgb; c = s * s * 0.12; swLit = s * s * ${SCREEN_LIGHT.toFixed(2)}; } // lit from behind, so it reads in any light
  else if (kind == 11) { vec4 t = texture2D(tCloth, flat_ * 11.0); vec3 k = an * an * an; k /= k.x + k.y + k.z;
    vec4 w = texture2D(tCloth, vRest.zy * 2.6) * k.x + texture2D(tCloth, vRest.xz * 2.6 + 0.3) * k.y + texture2D(tCloth, vRest.xy * 2.6 + 0.6) * k.z; float fold = w.g; near *= sure;
    swH = w.r * 0.0008 + fold * 0.0036 + t.b * 0.00012 * near; c *= (0.68 + 0.3 * w.r + 0.24 * fold) * (1.0 + 0.14 * (t.b - 0.5) * near); swSheen = 0.4; swGloss = 0.4; }
  else if (kind == 13) { // the nose cone: film cloth like the front edge of the sail, a hem with two rows of stitches
    vec2 q = 1.0 - abs(uv - 0.5) * 2.0; float rim = min(q.y * 0.10, q.x * 0.17); vec4 w = texture2D(tCloth, vRest.xz * vec2(2.2, 3.4));
    float s = max(swStitch(vec2(vRest.x, rim - 0.0045), vec2(px)), swStitch(vec2(vRest.x, rim - 0.0125), vec2(px)));
    swH = w.g * 0.0028 + w.r * 0.0010 + 0.0009 * smoothstep(0.016, 0.0145, rim) + s * 0.0002; c *= (0.54 + 0.06 * w.g) * (1.0 - 0.10 * smoothstep(0.0155, 0.0145, rim)); c = mix(c, vec3(0.45), s * 0.5); }
  else { float g = texture2D(tGround, flat_ * 3.0).a; swRough = clamp(made.x * (0.85 + 0.35 * g), 0.05, 1.0); c *= 0.96 + 0.06 * g; }
}
`;
  const C = THREE.ShaderChunk,
    begin = C.lights_fragment_begin,
    hit = begin.lastIndexOf('RE_Direct('), // the sun's (the others are for lamps, which the game has none of)
    LIT =
      begin.slice(0, hit) +
      'directLight.color *= swSun; swSunLight += directLight.color * saturate(dot(geometry.normal, directLight.direction)); ' +
      begin.slice(hit);
  // What stands between the craft and the sun out in the world (a cliff, trees): looked up FAR m toward the sun, so that the craft's own coarse shadow is not in it.
  const CLEAR = C.shadowmap_vertex.replace('shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias', 'uSunD * 14.0');
  if (hit < 0 || !CLEAR.includes('uSunD')) console.error('craft-gear.js: three.js changed its light pieces');
  const VERT_PARS = `attribute vec3 aBone; attribute vec2 aWhat; uniform mat4 uBones[${BONES}]; uniform vec3 uSunD; uniform float uThin;
varying vec3 vRest; varying vec3 vRestN; varying vec3 vCraft; varying vec2 vWhat; varying vec2 vGuv;
`,
    SKIN = 'mat4 swB = uBones[int(aBone.x + 0.5)] * (1.0 - aBone.z) + uBones[int(aBone.y + 0.5)] * aBone.z;';
  // Puts light(), used by the gear and the sail, into a standard material's fragment shader. own: extra code before the light is added up.
  function lightUp(frag, { ambient = '', after = '' } = {}) {
    return ('#define SW_OWN_SHADE\n' + frag) // (its own shadow is worked out here: sunlight.js leaves its out)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = swRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = swMetal;')
      .replace(
        '#include <lights_fragment_begin>',
        `material.specularColor *= swGloss; vec3 swNG = normalize(uViewG * normal), swNG0 = normalize(uViewG * geometryNormal), swSunLight = vec3(0.0);
  vec3 swOver = swSail(vCraft, uSunG, 0.006); float swSun = (1.0 - swOver.x * SW_SAIL_SHUTS) * (SW_SHADED ? swShadow(vCraft + swNG0 * 0.005 + uSunG * 0.004) : 1.0);
${LIT}`
      )
      .replace(
        '#include <lights_fragment_end>',
        `{ float rough = material.specularRoughness; ${ambient}
    irradiance *= swOpen; radiance = swMirror(vCraft, reflect(-geometry.viewDir, normal), rough) * mix(1.0, swOpen, 0.6 + 0.4 * rough); }
  #include <lights_fragment_end>`
      )
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${after}`);
  }
  const UNDER = `
    float under = swSail(vCraft, normalize(vec3(swNG.x * 0.35, 1.0, swNG.z * 0.35)), 0.55).x * smoothstep(-0.55, 0.75, swNG.y) * 0.9; // the sail instead of the sky
    vec3 round = swAround(uCamM * normal, 0.72) * PI; // the sky and the country on this side: brighter toward the sun's haze and the horizon, dark from below
    irradiance = mix(irradiance, round, 0.8);
    vec3 lit = swSailColor(vec2(vCraft.x / uWing.x, 0.5), 1.2); irradiance = mix(irradiance, mix(vec3(dot(lit, vec3(0.3, 0.6, 0.1))), lit, 0.6) * PI, under);`;

  // A craft's own values: made once for each craft that is drawn this way.
  function values(own) {
    const paint = new Float32Array(NAMES.length * 3);
    NAMES.forEach((n, i) => {
      const c = lin(SLOTS[n].color);
      paint.set([c.r, c.g, c.b], i * 3);
    });
    return {
      uPaint: { value: paint },
      uWing: { value: { x: 5, y: 1, z: 1, w: 0.02 } }, // half span (m), is it there, its depth against the model, height of its underside (m)
      uEdge: { value: SW.wing.edges('falcon') }, // its front and back edge from the middle to the tip (render/wing-shape.js)
      uTwo: { value: 0 }, // 1: it has an undersail
      uSunG: { value: { x: 0, y: 1, z: 0 } },
      uViewG: { value: new Float32Array(9) },
      uGlow: { value: { x: 1, y: 1, z: 1 } },
      uOwn: { value: own ? 1 : 0 },
      uShadeM: shade.uM,
      tShade: shade.t,
      tEnv: T.env,
      tCloth: T.cloth,
      tSail: { value: null },
      tPod: T.pod,
      tPodMore: T.podMore,
      tScreen: T.screen
    };
  }
  const THIN = { value: 0 }; // 0.45 of a pixel 1 m away (m)
  // The scheme's colours on the gear (sc: glider-model.js SCHEMES).
  function paint(V, sc) {
    NAMES.forEach((n, i) => {
      const as = SLOTS[n].as;
      if (!as) return;
      const c = lin(sc[as]);
      V.uPaint.value.set([c.r, c.g, c.b], i * 3);
    });
    const c = lin(sc.le);
    V.uPaint.value.set([c.r * 0.8 + 0.05, c.g * 0.8 + 0.05, c.b * 0.8 + 0.05], slot.tint * 3);
  }
  /* A material for a craft with values V and bones (a Float32Array of BONES matrices). Its shadow in the world's shadow picture: depth. */
  function material(V, bones) {
    const uBones = { value: bones },
      m = new THREE.MeshStandardMaterial({ color: 0xffffff });
    m.extensions = { derivatives: true };
    m.swUltra = true;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, V, { uBones, uThin: THIN, tGround: { value: X.tex.ground } });
      sh.vertexShader =
        VERT_PARS +
        sh.vertexShader
          .replace('#include <beginnormal_vertex>', `${SKIN}\n  vec3 objectNormal = normalize(mat3(swB) * normal);`)
          .replace(
            '#include <begin_vertex>',
            'vec3 transformed = (swB * vec4(position, 1.0)).xyz; vCraft = transformed; vRest = position; vRestN = normal; vWhat = aWhat; vGuv = uv;\n' +
              // from a chase camera a tube or a strap is under two pixels wide and would break up into dashes: there everything is a little thicker
              '  float swAway = -(modelViewMatrix * vec4(transformed, 1.0)).z; transformed += objectNormal * min(uThin * swAway * smoothstep(4.0, 12.0, swAway), 0.010);'
          )
          .replace('#include <shadowmap_vertex>', CLEAR);
      sh.fragmentShader = lightUp(
        '#define SW_SAIL_SHUTS 1.0\n#define SW_SHADED true\n' +
          X.BUMP_GLSL +
          sh.fragmentShader
            .replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + GEAR_PARS())
            .replace('#include <color_fragment>', 'swGear(diffuseColor.rgb); totalEmissiveRadiance += swLit;')
            .replace(
              '#include <normal_fragment_maps>',
              'vec3 swSmooth = normal; if (swH != 0.0) normal = swBump(-vViewPosition, normal, swH);'
            ),
        {
          ambient: UNDER,
          // cloth: fine hairs catch the light at the edges; lacquer and glass: a second, sharp reflection
          after: `
  { vec3 v = geometry.viewDir; float edge = pow(1.0 - saturate(dot(v, normal)), 4.0);
    reflectedLight.indirectDiffuse += swSheen * edge * (irradiance * RECIPROCAL_PI) * (diffuseColor.rgb * 0.8 + 0.05);
    if (swCoat > 0.0) { float f = 0.045 + 0.955 * pow(1.0 - saturate(dot(v, swSmooth)), 5.0); vec3 r = reflect(-v, swSmooth);
      reflectedLight.directDiffuse *= 1.0 - f * swCoat; reflectedLight.indirectDiffuse *= 1.0 - f * swCoat;
      reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, swMirror(vCraft, r, 0.02), f * swCoat * mix(0.4, 1.0, swOpen));
#if NUM_DIR_LIGHTS > 0
      float s = max(dot(r, directionalLights[0].direction), 0.0);
      reflectedLight.directSpecular += directLight.color * swCoat * f * (1.6 * pow(s, 60.0) + 60.0 * pow(s, 2600.0));
#endif
    } }`
        }
      );
    };
    m.customProgramCacheKey = () => 'sw-gear';
    SW.cloudShade.add(m);
    m.swDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    m.swDepth.onBeforeCompile = sh => {
      sh.uniforms.uBones = uBones;
      sh.vertexShader =
        `attribute vec3 aBone; uniform mat4 uBones[${BONES}];\n` +
        sh.vertexShader.replace('#include <begin_vertex>', `${SKIN} vec3 transformed = (swB * vec4(position, 1.0)).xyz;`);
    };
    m.swDepth.customProgramCacheKey = () => 'sw-gear-depth';
    m.swShade = new THREE.ShaderMaterial({
      uniforms: { uBones },
      vertexShader: `attribute vec3 aBone; uniform mat4 uBones[${BONES}];
void main() { ${SKIN} gl_Position = projectionMatrix * modelViewMatrix * (swB * vec4(position, 1.0)); }`,
      fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
      side: THREE.DoubleSide,
      colorWrite: false
    });
    return m;
  }

  /* ---------- The shadow of the frame and the pilot on themselves ----------
     A scene of stand-ins: each shares its part's shape and place, so it follows by itself. */
  const shade = {
    uM: { value: new THREE.Matrix4() },
    t: { value: null },
    scene: new THREE.Scene(),
    cam: new THREE.OrthographicCamera(-SHADE.reach / 2, SHADE.reach / 2, SHADE.reach / 2, -SHADE.reach / 2, 0.5, 12),
    target: null,
    n: 0,
    list: []
  };
  shade.scene.autoUpdate = false;
  shade.cam.matrixAutoUpdate = false;
  function castHere(mesh) {
    const o = new THREE.Mesh(mesh.geometry, mesh.material.swShade);
    o.matrixAutoUpdate = false;
    o.matrixWorld = mesh.matrixWorld;
    o.frustumCulled = false;
    shade.scene.add(o);
    shade.list.push([mesh, o]);
  }
  const shown = o => {
    for (; o; o = o.parent) if (!o.visible) return false;
    return true;
  };
  const _m = new THREE.Vector3(),
    _up = new THREE.Vector3(),
    BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  function drawShade(root) {
    const r = E.renderer,
      gl = r.getContext();
    if (!shade.target) {
      const t = new THREE.WebGLRenderTarget(SHADE.px, SHADE.px, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      t.depthTexture = new THREE.DepthTexture(SHADE.px, SHADE.px, THREE.UnsignedIntType);
      shade.target = t;
      shade.t.value = t.depthTexture;
    }
    for (const [mesh, o] of shade.list) {
      o.visible = shown(mesh);
      o.geometry = mesh.geometry;
    }
    const cam = shade.cam,
      s = E.SUN_DIR;
    _m.set(...SHADE.mid).applyMatrix4(root.matrixWorld);
    cam.position.copy(_m).addScaledVector(s, 6);
    cam.up.copy(Math.abs(s.y) > 0.9 ? _up.set(0, 0, 1) : _up.set(0, 1, 0));
    cam.lookAt(_m);
    cam.updateMatrix();
    cam.matrixWorld.copy(cam.matrix);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    r.setRenderTarget(shade.target);
    const auto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    r.render(shade.scene, cam);
    r.shadowMap.autoUpdate = auto;
    if (!shade.compares) {
      // the graphics card compares and smooths by itself (three.js r128 has no setting for that)
      const tex = r.properties.get(shade.target.depthTexture).__webglTexture;
      r.state.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      shade.compares = true;
    }
    r.setRenderTarget(null);
    shade.uM.value.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(root.matrixWorld);
  }

  /* ---------- Every frame ---------- */
  const _q3 = new THREE.Matrix3(),
    _c3 = new THREE.Matrix3(),
    _v = new THREE.Vector3();
  // V: a craft's values; root: its top object; half: half its span (m); deep: its depth against the model; there: is the sail whole.
  function aim(V, root, half, deep, there, picture, key) {
    V.uEdge.value = SW.wing.edges(key);
    V.uTwo.value = SW.wing.of(key) ? 1 : 0;
    _q3.setFromMatrix4(root.matrixWorld).transpose(); // (it only turns, so this is the way back)
    _v.copy(E.SUN_DIR).applyMatrix3(_q3);
    Object.assign(V.uSunG.value, { x: _v.x, y: _v.y, z: _v.z });
    _c3.setFromMatrix4(E.camera.matrixWorld);
    V.uViewG.value.set(_q3.multiply(_c3).elements);
    Object.assign(V.uWing.value, { x: half, y: there ? 1 : 0, z: deep, w: SW.airframe.single() ? 0.26 : 0.02 }); // (w: a single sheet arches over its battens)
    const sun = E.sun,
      k = sun.intensity * (0.05 + 0.17 * Math.max(0, _v.y));
    Object.assign(V.uGlow.value, { x: sun.color.r * k + 0.05, y: sun.color.g * k + 0.06, z: sun.color.b * k + 0.05 });
    V.tSail.value = picture;
  }
  X.gear = {
    SLOTS,
    slot,
    T,
    BONES,
    LIGHT_GLSL,
    UNDER,
    CLEAR,
    lightUp,
    makePictures,
    values,
    paint,
    material,
    castHere,
    drop(mesh) {
      for (let i = shade.list.length - 1; i >= 0; i--)
        if (shade.list[i][0] === mesh) {
          shade.scene.remove(shade.list[i][1]);
          shade.list.splice(i, 1);
        }
    },
    aim,
    frame(root) {
      drawAround(X.SHARED.uTime.value);
      THIN.value = (0.9 * Math.tan((E.camera.fov * Math.PI) / 360)) / Math.max(1, X.targets() ? X.targets().h : 1080);
      const away = _v.setFromMatrixPosition(E.camera.matrixWorld).distanceTo(root.position);
      if (!shade.target || (away < SHADE.none && ++shade.n % SHADE.skip[away > SHADE.far ? 1 : 0] === 0)) drawShade(root);
    },
    // Max is off: give the large pictures back.
    free() {
      if (env) {
        env.dispose();
        envPass.dispose();
      }
      for (const t of [T.pod, T.podMore, T.screen]) if (t.value) t.value.dispose(); // (they are sent again when Max comes back)
      if (shade.target) {
        shade.target.depthTexture.dispose();
        shade.target.dispose();
      }
      env = shade.target = null;
      shade.compares = false;
      T.env.value = shade.t.value = null;
    }
  };
})();
