/* Ultra graphics: the picture. The scene is drawn in high dynamic range (light as bright as it is, with 4 samples a pixel), and then:
     1. contact shading (half resolution): corners, the ground under trees and gear, the pilot under the sail get less of the open sky;
     2. the volumetric clouds and sunbeams (half resolution, render/ultra/clouds.js);
     3. both laid over the scene, following its edges, then a Full day's morning fog (fog.js) and the small clouds (render/cloud-puffs.js);
     4. glow: very bright light spreads, as in a lens;
     5. film: exposure, a film-like response (bright colours go pale instead of flat), a little colour grading, sharpening and grain.
   Labels and markers that must always show (materials with depthTest off) are drawn last, straight on the screen, so none of this touches them.

   Speed: SW.ultra.scale (MIN_SCALE..1) is the share of the full resolution the scene is drawn at. adapt() lowers it when frames come late and
   the graphics chip needs longer than BUDGET ms, and raises it again when there is room, so a slower card loses a little sharpness instead of
   frames. Both are asked, as a card that has little to do slows itself down to save power: its times go up while every frame is still on time.
   A RESOLUTION picked by hand is kept as it is, and a FRAME RATE limit gives the card more time (pace, adapt). Only 150% has a brake of its own (brake):
   it goes down when the card is busy for more than BUSY of the time, also while every frame is on time, but not under what Auto starts at.
   A card that crawls (CRAWL) gets the lowest at once, on Auto and on 150%: at 3 pictures a second the patient way would take 20 seconds.
   The player can switch off the contact shading, the sunbeams, the glow, the 4 samples a pixel and the film's grain and dark corners, and set the
   brightness (render/gfx-options.js). What is off is not drawn, and a plain white or black picture stands in for it.
   Uses: render/ultra/core.js, textures.js (pass, draw), clouds.js, fog.js, render/gfx-options.js, render/turn-view.js, THREE. Used by: render/gfx.js (SW.ultra.render).
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    { scene, camera } = E,
    OVER = 1, // the layer of labels and markers
    SMALL = 2, // the layer of the small clouds
    BUDGET = 12.5, // ms of the graphics chip a frame (60 frames a second leave 16.7 for everything)
    LATE = 17.6, // ms from one frame to the next, on average: longer is under 57 frames a second
    OPT = SW.gfxOptions,
    MIN_SCALE = 0.6,
    BUSY = 0.75, // of the time from one picture to the next: what 150% may keep the graphics chip at work
    CRAWL = [100, 3], // ms a picture, and how many of them in a row
    ROOM = 0.46, // and under this it may go up again (a step up is at most 1.35 times the pixels)
    LEVELS = 6; // sizes of glow
  const D = {
    tDepth: { value: null },
    uFar: { value: 40000 },
    uCam: { value: new THREE.Vector3() },
    uTan: { value: new THREE.Vector2() }
  };
  const px = { value: new THREE.Vector2() }, // one pixel of the scene picture
    out = { value: new THREE.Vector2() }; // one pixel of the screen
  X.small = { layer: SMALL, uniforms: { tDepth: D.tDepth, uFar: D.uFar, uPx: px } }; // for render/cloud-puffs.js
  X.over = { layer: OVER, uniforms: { tDepth: D.tDepth, uFar: D.uFar, uPx: out } }; // for things drawn last, on the screen (dev/dev-tools.js)
  X.view = { ...D, uPx: px }; // for passes of other files that read the depth picture (lens.js)
  X.scale = 1;
  X.exposure = 0.92;
  X.overPicture = []; // f(target): what Max draws over the finished light, clouds and all, before the glow (the gliders' wires: craft-max.js)

  // One pixel of one colour, for the passes that read a picture whose effect is switched off: white = nothing shaded, black = no glow.
  const plain = v => {
    const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1, THREE.RGBAFormat);
    t.needsUpdate = true;
    return { texture: t };
  };
  const WHITE = plain(255),
    BLACK = plain(0);
  /* The edges of the view in a fast turn (render/turn-view.js): the picture at this pixel, smeared along the way it moves. edge: how much of it is.
     No pass of its own: the last one of Ultra and of Max looks 8 times at the edges and, when there is no turn, once as ever. */
  Object.defineProperty(X, 'SMEAR', {
    get: () => `${SW.turnView.GLSL}vec3 smeared(sampler2D t, inout float edge) { if (uTurn.w > 0.0) { vec3 m = smear(vUv); edge = m.z;
  if (edge > 0.01) { vec3 c = vec3(0.0); float o = smearAt(gl_FragCoord.xy); for (int i = 0; i < 8; i++) c += min(textureLod(t, vUv + m.xy * ((float(i) + o) / 8.0 - 0.5), 0.0).rgb, 12.0); return c / 8.0; } }
  return texture2D(t, vUv).rgb; }
`
  });
  let T = null,
    M = null;
  const target = (w, h, o = {}) =>
    new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      ...o
    });
  function free() {
    if (!T) return;
    for (const t of [T.scene, T.mix, T.ao, T.ao2, T.cloud, T.cloud2, ...T.glow]) t.dispose();
    T = null;
  }
  const size = new THREE.Vector2(),
    scales = () => OPT.get('resolution') === 'auto', // may the resolution go down by itself? Not one picked by hand,
    braked = () => OPT.get('resolution') > 1; // but for 150%
  // The share of the picked resolution that is drawn now.
  X.drawnShare = () => (scales() || braked() ? X.scale : 1);
  let picked = null;
  // A newly picked resolution starts in full.
  function newPick() {
    const now = OPT.get('resolution');
    if (picked !== null && now !== picked) {
      X.scale = 1;
      X.gpuMs = slow = since = 0;
    }
    picked = now;
  }
  function targets() {
    E.renderer.getDrawingBufferSize(size);
    const scale = X.drawnShare(),
      w = Math.round(size.x * scale),
      h = Math.round(size.y * scale),
      samples = X.max ? X.lens.SAMPLES : OPT.get('aa') ? 4 : 1;
    if (T && T.w === w && T.h === h && T.samples === samples) return;
    free();
    const s = new (samples > 1 ? THREE.WebGLMultisampleRenderTarget : THREE.WebGLRenderTarget)(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter
    });
    if (samples > 1) s.samples = samples;
    s.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    T = { w, h, samples, scene: s, mix: target(w, h), glow: [] };
    T.ao = target(w / 2, h / 2, { type: THREE.UnsignedByteType });
    T.ao2 = target(X.max ? w : w / 2, X.max ? h : h / 2, { type: THREE.UnsignedByteType }); // (Max: contact.js)
    T.cloud = target(w / 2, h / 2);
    T.cloud2 = target(w / 2, h / 2);
    for (let i = 0; i < LEVELS; i++) T.glow.push(target(w >> (i + 1), h >> (i + 1)));
    D.tDepth.value = s.depthTexture;
    px.value.set(1 / w, 1 / h);
    out.value.set(1 / size.x, 1 / size.y);
  }

  // A pixel's distance along the view (m) from the logarithmic depth buffer.
  const DEPTH = `uniform sampler2D tDepth; uniform float uFar; uniform vec2 uTan; uniform vec2 uPx;
float zAt(vec2 u) { return pow(uFar + 1.0, textureLod(tDepth, u, 0.0).r) - 1.0; } // (textureLod: inside an if, texture2D gives nonsense where neighbours part ways)
vec3 posAt(vec2 u) { float z = zAt(u); return vec3((u * 2.0 - 1.0) * uTan * z, -z); }
`;
  function materials() {
    if (M) return;
    const dz = { ...D, uPx: px };
    M = {
      /* Contact shading: 10 places on a spiral round each point; those that stand in front of its surface shut out some sky. Its reach grows
         with distance (0.7 m close by, tree-sized far off). */
      ao: X.pass(
        DEPTH +
          `void main() { vec2 U = vUv + 0.25 * uPx; // (the middle of a half-size pixel is the edge between two full ones: always the same one of them)
  vec3 p = posAt(U); float z = -p.z; if (z > 1800.0) { gl_FragColor = vec4(1.0); return; }
  vec3 r = posAt(U + vec2(uPx.x, 0)) - p, l = p - posAt(U - vec2(uPx.x, 0)), u = posAt(U + vec2(0, uPx.y)) - p, b = p - posAt(U - vec2(0, uPx.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
  float R = 0.7 + z * 0.022, a = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), o = 0.0;
  vec2 s = min(R / (z * uTan), vec2(0.12));
  for (int i = 0; i < 10; i++) { float k = (float(i) + 0.5) / 10.0, t = a + float(i) * 2.4; vec3 v = posAt(vUv + vec2(cos(t), sin(t)) * sqrt(k) * s * 0.5) - p;
    float q = dot(v, v); o += max(0.0, dot(v, n) / sqrt(q + 1e-5) - 0.12) * smoothstep(R * R * 1.4, 0.0, q); }
  gl_FragColor = vec4(mix(clamp(1.0 - o * 0.23, 0.0, 1.0), 1.0, smoothstep(700.0, 1800.0, z)), 0.0, 0.0, 1.0); }`,
        dz
      ),
      aoBlur: X.pass(
        DEPTH +
          `uniform sampler2D t; void main() { float z = zAt(vUv), s = 0.0, w = 0.0;
  for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 u = vUv + (vec2(x, y) + 0.5) * uPx * 2.0; float k = 1.0 / (0.02 + abs(zAt(u) - z) / (z + 0.1)); s += k * texture2D(t, u).r; w += k; }
  gl_FragColor = vec4(s / w); }`,
        { ...dz, t: { value: null } }
      ),
      // the cloud pass starts its steps at a different place in each pixel of a 4 x 4 block: their mean has no grain
      cloudBlur: X.pass(
        DEPTH +
          `uniform sampler2D t; void main() { float z = log2(zAt(vUv) + 1.0), w = 0.0; vec4 s = vec4(0.0);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec2 u = vUv + (vec2(x, y) - 1.0) * uPx * 2.0; float k = 1.0 / (0.03 + abs(log2(zAt(u) + 1.0) - z)); s += k * texture2D(t, u); w += k; }
  gl_FragColor = s / w; }`,
        { ...dz, t: { value: null } }
      ),
      mix: X.pass(
        DEPTH +
          `uniform sampler2D tScene; uniform sampler2D tAO; uniform sampler2D tCloud; uniform sampler2D tMeta; uniform float uMaxClouds;
void main() { vec3 c = texture2D(tScene, vUv).rgb; float z = zAt(vUv);
  if (uMaxClouds > 0.5) { // Max: the clouds are there at full size (clouds-max.js); what is close by stands in front of them, in a little mist if the camera is in one
    c *= mix(vec3(0.05, 0.06, 0.08), vec3(1.0), texture2D(tAO, vUv).r); vec2 e = uPx * 0.5;
    vec4 q = (texture2D(tCloud, vUv + e) + texture2D(tCloud, vUv - e) + texture2D(tCloud, vUv + vec2(e.x, -e.y)) + texture2D(tCloud, vUv + vec2(-e.x, e.y))) * 0.25; // (each frame walks one pixel of four: this evens them out)
    if (z < 90.0) { float thin = 0.0; for (int i = 0; i < 9; i++) thin += textureLod(tMeta, vUv + (vec2(i % 3, i / 3) - 1.0) * uPx * 7.0, 0.0).g; thin = pow(clamp(thin / 9.0, 0.001, 1.0), z / 30.0);
      q = mix(vec4(q.rgb / max(1.0 - q.a, 0.05) * (1.0 - thin), thin), q, smoothstep(70.0, 90.0, z)); }
    gl_FragColor = vec4(min(max(c * q.a + q.rgb, 0.0), 200.0), 1.0); return; }
  // the half-size cloud picture: of the four nearest pixels, the ones at this pixel's distance, so no cloud bleeds over the glider's edges
  vec2 g = uPx * 2.0, f = fract(vUv / g - 0.5), o = (floor(vUv / g - 0.5) + 0.5) * g; vec4 k = vec4(0.0); float w = 0.0;
  for (int i = 0; i < 4; i++) { vec2 e = vec2(i == 1 || i == 3, i > 1), u = o + e * g; vec2 b = mix(1.0 - f, f, e);
    float q = (b.x * b.y + 0.02) / (0.001 + abs(log2(zAt(u) + 1.0) - log2(z + 1.0))); k += texture2D(tCloud, u) * q; w += q; }
  if (z < 500.0) { k.a += 0.6; w += 0.6; } // (a wire or a sail's edge that the half-size picture missed: nothing in front of it)
  k /= w; c *= mix(vec3(0.05, 0.06, 0.08), vec3(1.0), texture2D(tAO, vUv).r);
  gl_FragColor = vec4(min(max(c * k.a + k.rgb, 0.0), 200.0), 1.0); }`,
        { ...dz, tScene: { value: null }, tAO: { value: null }, tCloud: { value: null }, tMeta: { value: null }, uMaxClouds: { value: 0 } }
      ),
      down: X.pass(
        `uniform sampler2D t; uniform vec2 uS; uniform float uFirst; vec3 s(vec2 o) { vec3 c = texture2D(t, vUv + o * uS).rgb; return uFirst > 0.5 ? c / (1.0 + max(c.r, max(c.g, c.b)) * 0.15) : c; }
void main() { vec3 c = s(vec2(0)) * 0.25 + (s(vec2(1, 1)) + s(vec2(-1, 1)) + s(vec2(1, -1)) + s(vec2(-1, -1))) * 0.125 + (s(vec2(2, 0)) + s(vec2(-2, 0)) + s(vec2(0, 2)) + s(vec2(0, -2))) * 0.0625;
  if (uFirst > 0.5) c *= smoothstep(1.4, 5.0, max(c.r, max(c.g, c.b))) + 0.03; gl_FragColor = vec4(c, 1.0); }`,
        { t: { value: null }, uS: { value: new THREE.Vector2() }, uFirst: { value: 0 } }
      ),
      up: X.pass(
        `uniform sampler2D t; uniform vec2 uS; void main() { vec3 c = texture2D(t, vUv).rgb * 4.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) if (x != 0 || y != 0) c += texture2D(t, vUv + vec2(x, y) * uS).rgb * (x * y == 0 ? 2.0 : 1.0);
  gl_FragColor = vec4(c / 16.0, 1.0); }`,
        { t: { value: null }, uS: { value: new THREE.Vector2() } },
        { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true }
      ),
      film: X.pass(
        `uniform sampler2D t; uniform sampler2D tGlow; uniform float uExp; uniform float uFinish; uniform vec2 uPx; uniform vec2 uOut; uniform float uTime;
${X.SMEAR}vec3 film(vec3 c) { // AgX by Troy Sobotka (Benjamin Wrensch's fit): bright colours turn pale the way film does
  c = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104) * max(c, 1e-6);
  c = clamp((log2(c) + 12.47393) / 16.5, 0.0, 1.0); vec3 a = c * c, b = a * a;
  c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + 0.4298 * a + 0.1191 * c - 0.00232;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = pow(max(c, 0.0), vec3(1.4)); l = pow(max(l, 0.0), 1.4); c = max(mix(vec3(l), c, 1.3), 0.0) * 1.12;
  return mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116) * c; }
vec3 at(vec2 o) { return film(texture2D(t, vUv + o * uPx).rgb * uExp); }
void main() { float edge = 0.0; vec3 c = smeared(t, edge) + texture2D(tGlow, vUv).rgb * 0.055; c = film(c * uExp);
  vec3 a = at(vec2(0, 1)), b = at(vec2(0, -1)), d = at(vec2(1, 0)), e = at(vec2(-1, 0)); // sharpen where there is room between the neighbours
  vec3 lo = min(c, min(min(a, b), min(d, e))), hi = max(c, max(max(a, b), max(d, e)));
  c = clamp(c + (4.0 * c - a - b - d - e) * 0.13 * (1.0 - edge), lo, hi);
  vec2 v = vUv - 0.5; c *= 1.0 - 0.3 * uFinish * smoothstep(0.35, 0.95, length(v * vec2(1.2, 1.0))); // (uFinish: 1, or 0 with "Dark corners and film grain" off)
  c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 91.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.014 * uFinish;
  gl_FragColor = vec4(c, 1.0); }`,
        { ...SW.turnView.uniforms, t: { value: null }, tGlow: { value: null }, uExp: { value: 1 }, uFinish: { value: 1 }, uPx: px, uOut: out, uTime: X.SHARED.uTime }
      )
    };
  }

  /* Labels and markers go to their own layer. New ones turn up in flight (name tags, turnpoints), so the scene is looked through twice a
     second. High and Low draw both layers at once. */
  let sorted = 0;
  function sortOverlays(now) {
    if (now - sorted < 0.5) return;
    sorted = now;
    scene.traverse(o => {
      const m = o.material;
      if (m && !Array.isArray(m) && m.depthTest === false && o.layers.mask === 1) o.layers.set(OVER);
    });
  }

  /* ---------- Keeping up ---------- */
  let timer = null,
    waiting = [],
    slow = 0,
    since = 0,
    lastDraw = 0,
    crawls = 0, // pictures in a row that took as long as CRAWL
    gap = 0; // ms from one frame to the next, on average
  function pace() {
    const now = performance.now(),
      d = now - lastDraw;
    lastDraw = now;
    if (d < 200) gap = gap ? gap * 0.95 + d * 0.05 : d; // (longer: the game stood still)
  }
  // ms: what the graphics chip took for a picture; frame: from one picture to the next (the tests give their own)
  const adapt = (X.adapt = (ms, frame = gap) => {
    if (X.fixed) return;
    crawls = ms >= CRAWL[0] ? crawls + 1 : 0;
    if (crawls >= CRAWL[1] && (scales() || braked())) {
      crawls = 0;
      const least = scales() ? MIN_SCALE : X.scale > leastBraked() + 0.01 ? leastBraked() : leastBraked() * MIN_SCALE; // (150% too may end where Auto does)
      if (X.scale > least) {
        X.scale = least;
        X.gpuMs = slow = since = 0;
        return;
      }
    }
    if (ms >= 200) return; // (one odd picture, or already at the lowest)
    X.gpuMs = X.gpuMs ? X.gpuMs * 0.9 + ms * 0.1 : ms;
    if (++since < 45) return; // (let a change settle)
    if (braked()) return brake(frame);
    if (!scales()) return;
    // with a limit of 30 frames a second each may take twice as long as with 60
    const longer = Math.max(1, 60 / (OPT.get('fps') || 60)),
      budget = BUDGET * longer,
      late = LATE * longer;
    slow = X.gpuMs > budget && frame > late ? slow + 1 : X.gpuMs < budget * (frame > late ? 0.62 : 0.8) ? slow - 1 : 0;
    if (slow > 20 && X.scale > MIN_SCALE) X.scale = Math.max(MIN_SCALE, Math.min(X.scale - 0.1, X.scale * Math.sqrt(budget / X.gpuMs)));
    else if (slow < -120 && X.scale < 1) X.scale = Math.min(1, X.scale + 0.1);
    else return;
    slow = since = 0;
    X.gpuMs = 0;
  });
  const leastBraked = () => SW.gfx.autoRatio() / E.renderer.getPixelRatio(); // the share of 150% that draws what Auto starts at
  function brake(frame) {
    const least = leastBraked(),
      every = Math.min(frame, 1000 / (OPT.get('fps') || 60)), // ms a picture should take; a card that is late already has to come down to this
      busy = X.gpuMs / frame;
    slow = busy > BUSY ? Math.max(slow, 0) + 1 : busy < ROOM ? Math.min(slow, 0) - 1 : 0;
    if (slow > 20 && X.scale > least) X.scale = Math.max(least, Math.min(X.scale - 0.1, X.scale * Math.sqrt((BUSY * every) / X.gpuMs)));
    else if (slow < -120 && X.scale < 1) X.scale = Math.min(1, X.scale + 0.1);
    else return;
    slow = since = 0;
    X.gpuMs = 0;
  }
  function readTimers(gl) {
    while (waiting.length && gl.getQueryParameter(waiting[0].q, gl.QUERY_RESULT_AVAILABLE)) {
      const { q, w } = waiting.shift(),
        ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(q);
      if (ms > 0 && w === T.w) adapt(ms); // (not what was still on its way from before a change of size)
    }
  }

  X.render = () => {
    const r = E.renderer,
      gl = r.getContext();
    X.makeTextures();
    X.work.finish(); // (nothing is left when the frame loop draws: X.prepare in core.js)
    materials();
    newPick();
    targets();
    pace();
    readTimers(gl);
    if (timer === null) timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') || false;
    const q = timer && !X.fixed && waiting.length < 4 && !gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY) ? gl.createQuery() : null;
    if (q) {
      gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
      waiting.push({ q, w: T.w });
    }
    X.frame();
    sortOverlays(X.t0);
    D.uFar.value = camera.far;
    D.uCam.value.setFromMatrixPosition(camera.matrixWorld);
    const th = Math.tan((camera.fov * Math.PI) / 360);
    D.uTan.value.set(th * camera.aspect, th);

    if (X.max) X.lens.before(T.w, T.h);
    r.setRenderTarget(T.scene);
    r.render(scene, camera);
    if (X.max) X.lens.after();
    const run = (m, u, to) => {
      for (const k in u) m.uniforms[k].value = u[k];
      X.draw(m, to);
    };
    r.shadowMap.autoUpdate = false;
    const shaded = OPT.get('ao'),
      glowing = OPT.get('glow'),
      finish = OPT.get('film') ? 1 : 0;
    X.clouds.beams(OPT.get('beams'));
    if (!shaded) {
      /* no contact shading: WHITE stands in for it below */
    } else if (X.max) X.contact.draw(T);
    else {
      X.draw(M.ao, T.ao);
      run(M.aoBlur, { t: T.ao.texture }, T.ao2);
    }
    const max = X.max && X.clouds.drawMax(D, T.w, T.h);
    if (!max) {
      M.cloud = M.cloud || X.clouds.material({ ...D, uCamM: X.SHARED.uCamM }); // (Max never needs it, and its noise takes a while to make)
      X.draw(M.cloud, T.cloud);
      run(M.cloudBlur, { t: T.cloud.texture }, T.cloud2);
    }
    run(
      M.mix,
      {
        tScene: T.scene.texture,
        tAO: (shaded ? T.ao2 : WHITE).texture,
        tCloud: max ? max.sum : T.cloud2.texture,
        tMeta: max ? max.meta : null,
        uMaxClouds: max ? 1 : 0
      },
      T.mix
    );
    X.fog.draw(T.mix); // (the morning of a Full day: fog.js)
    // One more look at the scene, for one layer of it, over what is there.
    const drawLayer = (layer, to) => {
      const back = scene.background,
        auto = r.autoClear;
      scene.background = null;
      r.autoClear = false;
      camera.layers.set(layer);
      scene.autoUpdate = false; // (everything is where it was a moment ago)
      r.setRenderTarget(to);
      r.render(scene, camera);
      scene.autoUpdate = true;
      camera.layers.set(0);
      scene.background = back;
      r.autoClear = auto;
    };
    if (SW.cloudDetail && SW.cloudDetail.drawn) drawLayer(SMALL, T.mix);
    if (X.max) X.lens.steady(T.mix, max);
    for (const f of X.overPicture) f(T.mix);
    if (glowing) {
      let from = T.mix;
      T.glow.forEach((g, i) => {
        M.down.uniforms.uS.value.set(1 / from.width, 1 / from.height);
        run(M.down, { t: from.texture, uFirst: i ? 0 : 1 }, g);
        from = g;
      });
      for (let i = LEVELS - 1; i > 0; i--) {
        M.up.uniforms.uS.value.set(1 / T.glow[i].width, 1 / T.glow[i].height);
        run(M.up, { t: T.glow[i].texture }, T.glow[i - 1]);
      }
    }
    const glow = glowing ? T.glow[0] : BLACK,
      // A Full day: your eyes open up in dim light. (Max's meter in lens.js sees to a part of that itself)
      eye = SW.dayLight.now ? SW.dayLight.now.eye ** (X.max ? 0.5 : 1) : 1,
      exposure = X.exposure * eye * OPT.light();
    if (X.max) X.lens.develop(T.mix, glow, null, exposure, finish);
    else run(M.film, { t: T.mix.texture, tGlow: glow.texture, uExp: exposure, uFinish: finish }, null);

    drawLayer(OVER, null);
    r.shadowMap.autoUpdate = true;
    if (q) gl.endQuery(timer.TIME_ELAPSED_EXT);
  };
  X.parts.push({
    set(on) {
      if (on) camera.layers.set(0);
      else {
        camera.layers.enable(OVER);
        camera.layers.enable(0);
        free();
      }
    }
  });
  X.targets = () => T;
})();
