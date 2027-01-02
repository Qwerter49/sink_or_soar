/* Max graphics: the lens and the film. What Max does with the finished light of the scene, in the place of Ultra's last pass (post.js):

     1. steady(): a finer and steadier picture. Every frame the scene is drawn with the camera moved by a part of a pixel (before(), JITTER),
        and the frames before are kept: moved to where the same spot is now, and mixed with the new one. So an edge, a leaf or a far roof is
        looked at in 8 x SAMPLES places instead of 4, and does not crawl or flicker as you fly.
        Where a spot was: the world stands still, so its depth and the two cameras tell; whatever is in the box round the glider nearest to the
        camera, and over the ground, moves as that glider does. The faster a spot moves over the screen, the less its old pictures count (KEEP). What the old picture says is held within the colours round the pixel in the new one, and is dropped
        where the glider has just moved away, so nothing trails behind the wing.
        The clouds, the wires and all else that is laid over the scene take no notice of the moved camera.
     2. meter(): how bright the view is, and whether the sun shows, both followed slowly (a picture of one pixel, so the processor never waits).
     3. develop(): exposure, veil and stars of the sun, the film's response, grain.

   To change: KEEP (steadier against sharper in motion), SHARP, METER (how far the exposure follows), FILM_LOOK (exposure, contrast, colour), SUN (the
     veil), GRAIN, VIGNETTE.
   Uses: render/ultra/core.js, textures.js (pass, draw), post.js (X.view: depth and camera), render/glider-model.js (glider, body, drawnGround), modes/rivals.js, THREE.
   Used by: render/ultra/post.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    M4 = THREE.Matrix4,
    V3 = THREE.Vector3;
  const SAMPLES = 2, // a pixel, each frame (Ultra: 4)
    JITTER = 8, // frames until the camera's small moves start again
    KEEP = [0.94, 0.6, 6], // the old picture's share: standing still, moving fast, and how many px a frame are fast (more, and leaves just below you turn to mush)
    CLOSE = [2.2, 5], // how much the looks nearest to the middle of a pixel count for more, still and fast: few pictures add up when fast, so each has to be sharp
    CUT = { move: 15, turn: 0.86 }, // m, cos: a camera that moves or turns more than this between two frames has cut to another view
    BOX = { mid: [0, -0.85, -0.6], half: [1.04, 2.3, 2.9] }, // the box round a glider: x in half spans, the others in m
    CORE = { wide: 1.1, under: -0.9 }, // m: lower than under, only what is this near to the middle is the pilot or the control frame
    PILOT_BOX = { mid: [0, 0, 0.12], half: [0.3, 0.45, 1.18] }, // m, in the frame of the pilot's body (glider-model.js): your own pilot, who swings and turns under the wing
    LIMBS = 0.6, // the old picture's share while your pilot runs, goes prone, comes upright or flares: the legs go ways of their own
    FLOOR = 0.06, // m: what is lower than this over the ground is ground, not glider
    SHARP = 0.32;
  const METER = { key: -1.35, share: 0.33, least: 0.8, most: 1.5, time: 1.6 }, // key: log2 of the brightness that needs no correction; share: how much of a difference is evened out; s
    SUN = { core: 1.5, ring: 0.09, wide: 0.022, star: 0.26, time: 0.12 }, // the sun's light that the glass spreads: close round it, wide, all over; six faint rays; s
    FILM_LOOK = { expose: 1.48, contrast: 1.65, colour: 1.15, gain: 1.055 }, // expose: times SW.ultra.exposure and the player's BRIGHTNESS
    GLOW = 0.05,
    GRAIN = 0.008,
    VIGNETTE = 0.1;
  const f = (v, n = 4) => v.toFixed(n);

  /* ---------- 1. Steady ---------- */
  /* Bright light counts for less here: white cloth in the sun is 30 times as bright as the woods behind it, and with a plain mean every pixel
     that it covers by a third would look white, in steps. Values are kept as c / (1 + WHITE x the largest). */
  const WHITE = 0.75,
    PACK = `vec3 pack(vec3 c) { return c / (1.0 + ${f(WHITE)} * max(c.r, max(c.g, c.b))); }
vec3 unpack(vec3 c) { return c / max(1.0 - ${f(WHITE)} * max(c.r, max(c.g, c.b)), 0.004); }
`;
  const STEADY = `uniform sampler2D tNow; uniform sampler2D tOld; uniform sampler2D tDepth; uniform float uFar; uniform vec2 uTan; uniform vec2 uPx;
uniform vec2 uJit; uniform mat4 uWorld; uniform mat4 uCraft; uniform mat4 uBox; uniform vec2 uCore; uniform vec4 uFloor; uniform mat4 uPilot; uniform mat4 uBody; uniform sampler2D tCloudAt; uniform float uClouds; uniform float uLimbs; uniform float uFresh;
${PACK}bool pilot(vec4 v) { vec3 b = abs((uBody * v).xyz); return max(b.x, max(b.y, b.z)) < 1.0; }
vec3 ycc(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * (c.r - c.b), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 rgb(vec3 y) { float t = y.x - y.z; return vec3(t + y.y, y.x + y.z, t - y.y); }
vec4 old(vec2 u) { // a smooth curve through 4 x 4 pixels, in five looks: the old picture stays sharp although it is moved every frame
  vec2 s = u / uPx, c = floor(s - 0.5) + 0.5, f = s - c;
  vec2 a = f * (-0.5 + f * (1.0 - 0.5 * f)), b = 1.0 + f * f * (1.5 * f - 2.5), d = f * (0.5 + f * (2.0 - 1.5 * f)), e = f * f * (0.5 * f - 0.5), m = b + d;
  vec2 p0 = (c - 1.0) * uPx, p1 = (c + d / m) * uPx, p2 = (c + 2.0) * uPx; vec4 mid = texture2D(tOld, p1);
  vec3 o = texture2D(tOld, vec2(p1.x, p0.y)).rgb * m.x * a.y + texture2D(tOld, vec2(p0.x, p1.y)).rgb * a.x * m.y + mid.rgb * m.x * m.y
    + texture2D(tOld, vec2(p2.x, p1.y)).rgb * e.x * m.y + texture2D(tOld, vec2(p1.x, p2.y)).rgb * m.x * e.y;
  return vec4(o / (m.x * a.y + a.x * m.y + m.x * m.y + e.x * m.y + m.x * e.y), mid.a);
}
void main() {
  // the nearest thing in reach decides how this pixel moved: so the edge of the wing goes with the wing
  vec2 at = vUv; float d = texture2D(tDepth, vUv).r;
  for (int i = 0; i < 4; i++) { vec2 u = vUv + vec2(i < 2 ? -1.0 : 1.0, i == 0 || i == 2 ? -1.0 : 1.0) * uPx; float e = texture2D(tDepth, u).r; if (e < d) { d = e; at = u; } }
  float z = pow(uFar + 1.0, d) - 1.0; vec4 v = vec4((at * 2.0 - 1.0) * uTan * z, -z, 1.0);
  vec3 b = (uBox * v).xyz; bool craft = max(abs(b.x), max(abs(b.y), abs(b.z))) < 1.0 && (b.y > uCore.y || abs(b.x) < uCore.x) && dot(uFloor, v) > 0.0;
  if (!craft) { at = vUv; z = pow(uFar + 1.0, texture2D(tDepth, vUv).r) - 1.0; v = vec4((at * 2.0 - 1.0) * uTan * z, -z, 1.0); } // (a leaf goes its own way, not that of one nearer by)
  if (!craft && uClouds > 0.5 && z > 80.0) { // at a cloud, and right beside it, a spot moves as the cloud does, not as the far ground behind it, or the cloud drags its edge along
    float far = 1e9; for (int i = 0; i < 5; i++) { vec4 m = textureLod(tCloudAt, vUv + (i == 4 ? vec2(0.0) : vec2(i < 2 ? -3.0 : 3.0, i == 0 || i == 2 ? -3.0 : 3.0)) * uPx, 0.0); if (m.b > ${f(Math.log2(81))}) far = min(far, m.r); } // (b: less just behind the glider, where no cloud was looked for)
    far /= length(vec3((vUv * 2.0 - 1.0) * uTan, 1.0)); if (far < min(z, 8000.0) * 0.9) v.xyz *= far / z; }
  bool body = craft && pilot(v); vec4 c = body ? uPilot * v : craft ? uCraft * v : uWorld * v;
  vec2 u = vUv + c.xy / c.w * 0.5 + 0.5 - at; float quick = min(length((u - vUv) / uPx) / ${f(KEEP[2])}, 1.0), close = mix(${f(CLOSE[0])}, ${f(CLOSE[1])}, quick);
  // the new picture: the 3 x 3 pixels round this one, by how close to its middle each was really looked at; and how much they differ
  vec3 sum = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), lo = vec3(9.0), hi = vec3(-9.0); float w = 0.0; ivec2 me = ivec2(gl_FragCoord.xy), last = textureSize(tNow, 0) - 1;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y) + uJit; vec3 s = ycc(pack(texelFetch(tNow, clamp(me + ivec2(x, y), ivec2(0), last), 0).rgb));
    float k = exp(-close * dot(o, o)); sum += s * k; w += k; m1 += s; m2 += s * s; lo = min(lo, s); hi = max(hi, s); }
  sum /= w; m1 /= 9.0; m2 = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));
  if (uFresh > 0.5 || c.w <= 0.0 || min(u.x, u.y) < 0.0 || max(u.x, u.y) > 1.0) { gl_FragColor = vec4(rgb(sum), 1.0 / (z + 0.1)); return; }
  vec4 was = old(u); vec3 o = ycc(was.rgb); float fast = length((u - vUv) / uPx);
  // hold what was within what is here now
  vec3 room = m2 * mix(1.6, 1.0, min(fast * 0.5, 1.0)) + 0.0004, a = max(lo, m1 - room), g = min(hi, m1 + room), mid = 0.5 * (a + g), r = 0.5 * (g - a) + 1e-5, q = (o - mid) / r;
  float out_ = max(abs(q.x), max(abs(q.y), abs(q.z))); if (out_ > 1.0) o = mid + (o - mid) / out_;
  float keep = mix(${f(KEEP[0])}, ${f(KEEP[1])}, quick);
  if (was.a > 0.01 + 1.7 / c.w) { // the glider, or its rim, was here (a: 1 / how far, so what is near counts most). Has it moved on, over what lies behind?
    vec4 h = vec4((vUv * 2.0 - 1.0) * uTan / was.a, -1.0 / was.a, 1.0); bool him = pilot(h); vec4 g = (him ? uPilot : uCraft) * h; float off = length((g.xy / g.w * 0.5 + 0.5 - u) / uPx);
    keep *= him ? 1.0 - smoothstep(0.1, 0.6, off) : step(off, 1.0); } // (your pilot turns slowly and would leave a trail long before it is a pixel a frame)
  if (body) keep = min(keep, uLimbs);
  gl_FragColor = vec4(rgb(mix(sum, o, keep)), 1.0 / (z + 0.1));
}`;
  /* From there back to light as it is, and a little sharper. The stronger the contrast already is, the less: a smooth edge must not become a
     stepped one again. */
  const SHOW = `uniform sampler2D t; uniform vec2 uPx; ${PACK}
void main() { vec3 c = texture2D(t, vUv).rgb, a = texture2D(t, vUv + vec2(0.0, uPx.y)).rgb, b = texture2D(t, vUv - vec2(0.0, uPx.y)).rgb, d = texture2D(t, vUv + vec2(uPx.x, 0.0)).rgb, e = texture2D(t, vUv - vec2(uPx.x, 0.0)).rgb;
  const vec3 L = vec3(0.25, 0.65, 0.1); float lc = dot(c, L), la = dot(a, L), lb = dot(b, L), ld = dot(d, L), le = dot(e, L), lo = min(lc, min(min(la, lb), min(ld, le))), hi = max(lc, max(max(la, lb), max(ld, le)));
  float k = ${f(SHARP)} * sqrt(clamp(lo / max(hi, 1e-4), 0.0, 1.0)), s = clamp(lc + (4.0 * lc - la - lb - ld - le) * k, lo * 0.9, hi * 1.1);
  gl_FragColor = vec4(unpack(max(c * (s / max(lc, 1e-4)), 0.0)), 1.0); }`;

  /* ---------- 2. The meter ----------
     One pixel: r = how bright the view is (log2, the mean of 16 x 9 places, the middle counts double), g = how much of the sun's disc shows. */
  const LOOK = `uniform sampler2D t; uniform sampler2D tOld; uniform vec3 uSun; uniform vec2 uEase; // uSun: where on the screen, and is it ahead
void main() { float s = 0.0, w = 0.0;
  for (int y = 0; y < 9; y++) for (int x = 0; x < 16; x++) { vec2 u = (vec2(x, y) + 0.5) / vec2(16.0, 9.0); float k = 1.0 + smoothstep(0.7, 0.1, length(u - 0.5) * 1.6);
    s += k * log2(clamp(dot(texture2D(t, u).rgb, vec3(0.2126, 0.7152, 0.0722)), 0.01, 8.0)); w += k; }
  float sun = 0.0; if (uSun.z > 0.0 && max(abs(uSun.x - 0.5), abs(uSun.y - 0.5)) < 0.52)
    for (int i = 0; i < 8; i++) { float a = float(i) * 2.4; sun += smoothstep(6.0, 20.0, texture2D(t, uSun.xy + vec2(cos(a) * 0.5625, sin(a)) * 0.0028 * sqrt(float(i))).g) / 8.0; }
  vec4 was = texture2D(tOld, vec2(0.5)); gl_FragColor = vec4(mix(was.r, s / w, uEase.x), mix(was.g, sun, uEase.y), 0.0, 1.0); }`;

  /* ---------- 3. The film ---------- */
  const FILM = () => `uniform sampler2D t; uniform sampler2D tGlow; uniform sampler2D tMeter; uniform float uExp; uniform vec2 uTan; uniform vec3 uSunV; uniform vec4 uSunK; uniform float uTime; uniform vec4 uLook; // uLook: contrast, colour, gain, and 1 for grain and dark corners or 0 without (render/gfx-options.js: film)
${X.SMEAR}vec3 film(vec3 c) { // AgX by Troy Sobotka (Benjamin Wrensch's fit): bright colours turn pale the way film does
  c = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104) * max(c, 1e-6);
  c = clamp((log2(c) + 12.47393) / 16.5, 0.0, 1.0); vec3 a = c * c, b = a * a;
  c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + 0.4298 * a + 0.1191 * c - 0.00232;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = pow(max(c, 0.0), vec3(uLook.x)); l = pow(max(l, 0.0), uLook.x); c = max(mix(vec3(l), c, mix(0.6, uLook.y, smoothstep(0.0, 0.16, l))), 0.0) * uLook.z; // (less colour in the darkest tones)
  return mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116) * c; }
float grain(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() { vec2 m = texture2D(tMeter, vec2(0.5)).rg; float edge = 0.0; vec3 c = smeared(t, edge) + texture2D(tGlow, vUv).rgb * ${f(GLOW)};
  if (m.g > 0.002) { float a = acos(clamp(dot(normalize(vec3((vUv * 2.0 - 1.0) * uTan, -1.0)), uSunV), -1.0, 1.0)); // the sun shines into the glass
    vec2 r = (vUv * 2.0 - 1.0) * uTan + uSunV.xy / uSunV.z; float ray = pow(abs(cos(3.0 * atan(r.y, r.x) + 0.5)), 40.0);
    c += m.g * vec3(3.5, 3.3, 3.0) * uSunK.rgb * (${f(SUN.core)} * exp(-a * 30.0) + ${f(SUN.ring)} * exp(-a * 7.0) + ${f(SUN.wide)} * exp(-a * 1.8) + ${f(SUN.star)} * ray * exp(-a * 18.0)); }
  c = film(c * uExp * clamp(exp2((${f(METER.key)} - m.r) * ${f(METER.share)}), ${f(METER.least)}, ${f(METER.most)}));
  vec2 v = vUv - 0.5; c *= 1.0 - ${f(VIGNETTE)} * uLook.w * smoothstep(0.35, 0.95, length(v * vec2(1.2, 1.0)));
  float n = grain(gl_FragCoord.xy + fract(uTime) * 617.0) + grain(gl_FragCoord.yx + 71.0 + fract(uTime) * 391.0) - 1.0; // (more in the middle tones, as on a sensor)
  float l = dot(c, vec3(0.3, 0.6, 0.1)); c += n * (${f(GRAIN, 5)} * uLook.w * (0.4 + 2.4 * l * (1.0 - l)));
  gl_FragColor = vec4(c, 1.0); }`;

  const radical = (i, base) => {
    let s = 0,
      k = 1;
    for (; i > 0; i = Math.floor(i / base)) {
      k /= base;
      s += k * (i % base);
    }
    return s;
  };
  const PLACES = Array.from({ length: JITTER }, (_, i) => [radical(i + 1, 2) - 0.5, radical(i + 1, 3) - 0.5]); // (evenly spread over a pixel)

  let T = null, // { w, h, old: two pictures, at, light: two pictures of one pixel }
    M = null,
    turn = 0,
    fresh = true;
  const uJit = { value: new THREE.Vector2() },
    uWorld = { value: new M4() },
    uCraft = { value: new M4() },
    uBox = { value: new M4() },
    uCore = { value: new THREE.Vector2() },
    uFloor = { value: new THREE.Vector4() },
    uPilot = { value: new M4() },
    uBody = { value: new M4() },
    uLimbs = { value: 1 },
    tCloudAt = { value: null },
    uClouds = { value: 0 },
    uFresh = { value: 1 };
  const picture = (w, h) =>
    new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false
    });
  function targets(w, h) {
    if (T && T.w === w && T.h === h) return;
    free();
    T = { w, h, old: [picture(w, h), picture(w, h)], at: 0, light: [picture(1, 1), picture(1, 1)], lit: 0 };
    fresh = true;
  }
  function free() {
    if (!T) return;
    for (const t of [...T.old, ...T.light]) t.dispose();
    T = null;
  }

  function materials() {
    if (M) return;
    const D = X.view; // (depth and camera, for shaders: post.js)
    M = {
      steady: X.pass(STEADY, {
        ...D,
        tNow: { value: null },
        tOld: { value: null },
        uJit,
        uWorld,
        uCraft,
        uBox,
        uCore,
        uFloor,
        uPilot,
        uBody,
        uLimbs,
        tCloudAt,
        uClouds,
        uFresh
      }),
      show: X.pass(SHOW, { t: { value: null }, uPx: D.uPx }),
      meter: X.pass(LOOK, { t: { value: null }, tOld: { value: null }, uSun: { value: new V3() }, uEase: { value: new THREE.Vector2() } }),
      film: X.pass(FILM(), {
        ...SW.turnView.uniforms,
        t: { value: null },
        tGlow: { value: null },
        tMeter: { value: null },
        uExp: { value: 1 },
        uTan: D.uTan,
        uSunV: { value: new V3() },
        uSunK: X.SHARED.uSunK, // (a low sun's glare is red and weak)
        uTime: X.SHARED.uTime,
        uLook: { value: new THREE.Vector4(FILM_LOOK.contrast, FILM_LOOK.colour, FILM_LOOK.gain, 1) }
      })
    };
    X.lens.M = M;
    M.steady.name = 'max lens: steady';
    M.show.name = 'max lens: show';
    M.meter.name = 'max lens: meter';
    M.film.name = 'max lens: film';
  }

  const keepP = [0, 0];
  // Moves the camera by a part of a pixel for the drawing of the scene (w x h px); after() puts it back.
  function before(w, h) {
    const P = E.camera.projectionMatrix.elements,
      [x, y] = PLACES[(turn = (turn + 1) % JITTER)];
    keepP[0] = P[8];
    keepP[1] = P[9];
    P[8] += (2 * x) / w;
    P[9] += (2 * y) / h;
    uJit.value.set(x, y);
  }
  function after() {
    const P = E.camera.projectionMatrix.elements;
    P[8] = keepP[0];
    P[9] = keepP[1];
  }

  const eye = new V3(),
    to = new V3(),
    lastEye = new V3(1e9, 0, 0),
    lastTo = new V3(),
    lastView = new M4(), // from the world to the last frame's screen
    lastCraft = new M4(),
    lastBody = new M4(),
    _m = new M4(),
    _n = new M4(),
    _v = new V3();
  let craft = null;
  // The glider nearest to the camera: yours, or the one you watch.
  function nearest() {
    let best = glider,
      d = glider.position.distanceToSquared(eye);
    for (const r of (SW.rivals && SW.rivals.list) || [])
      if (r.mesh.visible) {
        const q = r.mesh.position.distanceToSquared(eye);
        if (q < d) {
          d = q;
          best = r.mesh;
        }
      }
    return best;
  }
  /* How your own pilot moved, and where the box round the body is (C: where the camera is). g: the glider nearest to the camera; for another's pilot the box is empty. */
  let lastPose = 0;
  function pilotOf(g, C) {
    const own = g === glider && body.visible,
      B = body.matrixWorld,
      { mid, half } = PILOT_BOX,
      pose = S.pose || 0,
      busy = pose !== lastPose || state === 'launch' || state === 'landed' || S.fl > 0.02;
    lastPose = pose;
    uLimbs.value = own && busy ? LIMBS : 1;
    if (!own) return uBody.value.set(0, 0, 0, 9, 0, 0, 0, 9, 0, 0, 0, 9, 0, 0, 0, 1);
    _n.copy(B).invert().multiply(C); // from the camera to the body
    uPilot.value.multiplyMatrices(lastView, _m.multiplyMatrices(lastBody, _n));
    _m.makeScale(1 / half[0], 1 / half[1], 1 / half[2]).multiply(uBody.value.makeTranslation(-mid[0], -mid[1], -mid[2]));
    uBody.value.multiplyMatrices(_m, _n);
  }
  /* The ground under glider g as a plane in the camera's frame (C: where the camera is), into uFloor: more than 0 for what is over the ground. On the
     launch run the ground lies inside the box round the glider, but it does not move along with it. */
  const _p = new THREE.Plane();
  function floorUnder(g, C) {
    const { x, y, z } = g.position,
      at = (a, b) => drawnGround(x + a, z + b),
      ground = at(0, 0);
    if (y - ground > 8) return uFloor.value.set(0, 0, 0, 1); // (high up: no ground in the box)
    _p.normal.set(at(-2, 0) - at(2, 0), 4, at(0, -2) - at(0, 2)).normalize();
    _p.setFromNormalAndCoplanarPoint(_p.normal, _v.set(x, ground + FLOOR, z)).applyMatrix4(_m.copy(C).invert());
    uFloor.value.set(_p.normal.x, _p.normal.y, _p.normal.z, _p.constant);
  }
  /* now: the scene with everything that moves with the world laid over it. clouds: { sum, meta } of clouds-max.js, or null. The steady picture goes back into it. */
  function steady(now, clouds) {
    materials();
    targets(now.width, now.height);
    const cam = E.camera,
      C = cam.matrixWorld;
    eye.setFromMatrixPosition(C);
    cam.getWorldDirection(to);
    if (eye.distanceTo(lastEye) > CUT.move || to.dot(lastTo) < CUT.turn) fresh = true;
    lastEye.copy(eye);
    lastTo.copy(to);
    const g = nearest(),
      G = g.matrixWorld;
    if (g !== craft) {
      lastCraft.copy(G);
      lastBody.copy(body.matrixWorld);
    }
    craft = g;
    uWorld.value.multiplyMatrices(lastView, C);
    _n.copy(G).invert().multiply(C); // from the camera to the glider
    uCraft.value.multiplyMatrices(lastView, _m.multiplyMatrices(lastCraft, _n));
    const half = Math.abs(sailBase[0]) * rig.scale.x;
    _v.set(1 / (BOX.half[0] * half), 1 / BOX.half[1], 1 / BOX.half[2]);
    _m.makeScale(_v.x, _v.y, _v.z).multiply(uBox.value.makeTranslation(-BOX.mid[0], -BOX.mid[1], -BOX.mid[2]));
    uBox.value.multiplyMatrices(_m, _n);
    uCore.value.set(CORE.wide / (BOX.half[0] * half), (CORE.under - BOX.mid[1]) / BOX.half[1]);
    uClouds.value = clouds ? 1 : 0;
    tCloudAt.value = clouds ? clouds.meta : null;
    pilotOf(g, C);
    floorUnder(g, C);
    uFresh.value = fresh ? 1 : 0;
    if (fresh) start = true;
    const from = T.old[T.at],
      into = T.old[1 - T.at];
    M.steady.uniforms.tNow.value = now.texture;
    M.steady.uniforms.tOld.value = from.texture;
    X.draw(M.steady, into);
    M.show.uniforms.t.value = into.texture;
    X.draw(M.show, now);
    T.at = 1 - T.at;
    fresh = false;
    lastView.multiplyMatrices(cam.projectionMatrix, _m.copy(C).invert());
    lastCraft.copy(G);
    lastBody.copy(body.matrixWorld);
  }

  let last = 0,
    start = true; // the first picture after a cut: no easing
  // pic: the finished light; glow: its glow; to: the screen (null) or a target; exposure: as in post.js; finish: 1 with grain and dark corners, 0 without.
  function develop(pic, glow, to, exposure, finish) {
    const m = M.meter.uniforms,
      p = M.film.uniforms,
      now = performance.now() / 1000,
      dt = Math.min(0.2, now - last),
      cam = E.camera;
    last = now;
    _v.copy(E.SUN_DIR).transformDirection(cam.matrixWorldInverse);
    p.uSunV.value.copy(_v);
    const th = X.view.uTan.value;
    m.uSun.value.set((-_v.x / _v.z / th.x) * 0.5 + 0.5, (-_v.y / _v.z / th.y) * 0.5 + 0.5, _v.z < 0 ? 1 : 0);
    m.uEase.value.set(...(start ? [1, 1] : [1 - Math.exp(-dt / METER.time), 1 - Math.exp(-dt / SUN.time)]));
    start = false;
    m.t.value = pic.texture;
    m.tOld.value = T.light[T.lit].texture;
    T.lit = 1 - T.lit;
    X.draw(M.meter, T.light[T.lit]);
    p.t.value = pic.texture;
    p.tGlow.value = glow.texture;
    p.tMeter.value = T.light[T.lit].texture;
    p.uExp.value = exposure * FILM_LOOK.expose;
    p.uLook.value.w = finish;
    X.draw(M.film, to);
  }

  X.lens = {
    SAMPLES,
    before,
    after,
    steady,
    develop,
    free,
    cut: () => (fresh = true),
    targets: () => T,
    last: () => T && T.old[T.at].texture
  };
  X.parts.push({
    set() {
      free();
      fresh = true;
    }
  });
})();
