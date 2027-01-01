/* Max graphics: what the things that people built are made of, and the cliff and banks that a world built as objects.
   X.maxSurface(kind, src, sh) is asked by surface.js for each material on Max and gives the pieces of shader to add ({ vertPars, vert, pars,
   color, normal, rough }), or null. Kinds: land and cliff (max-ground.js draws them), mown (the stripes on the landing field), wall (everything
   built), pane (windows).
   A wall's look is one of LOOKS, chosen by the colour the world gave it (BY_COLOR): boards, planks, metal, shingles, concrete, asphalt and so on.
   Each look is worked out in the shader from the place itself and from the attribute face (where on its wall a point is, m, and how large that
   wall is), which X.maxFaces gives a shape once. So no building needs a texture. Houses get windows that way.
   To change: BY_COLOR (which colour is what), the looks in WALL_GLSL.
   Uses: render/ultra/core.js, surface.js, max-ground.js, world/engine-world.js (E.world.ramp), THREE. Used by: render/ultra/surface.js, ground.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine;
  const LOOKS = [
      'plain', // 0 paint
      'boards', // 1 lap siding; on houses with windows
      'planks', // 2 a deck
      'seam', // 3 metal roof with standing seams
      'ribbed', // 4 metal wall
      'shingles', // 5
      'concrete', // 6
      'asphalt', // 7
      'gravel', // 8 a dirt road
      'ramp', // 9 the launch ramp
      'line', // 10 its red line
      'door', // 11 a roll-up door
      'container', // 12
      'timber', // 13 rough logs and beams
      'car', // 14 smooth paint
      'window', // 15
      'chalk' // 16 paint on grass
    ],
    BY_COLOR = {
      boards: '8a6446 dcd2bf cfc4ae e4ddcd cfc3ad d8d2c4 c9b79c 8b6a4e ebe8e0 9db8c4 e6e1d4 8a6d50 c9bca4 d2cec4',
      planks: '9c7a55 7a6248',
      seam: '3e4a3b 6d7378 3f5a3a a8322a 8aa4b0 dcdcd8 9aa0a6',
      ribbed: 'b9bcbf e9e9e5 b3b7bb',
      shingles: '4a4a4e 5d6168 4e4a48 5b4b40 6b625a',
      concrete: '8f8a80 9a958c d9d7d0 bdb8ad d3cfc6 c2bdb2',
      asphalt: '4d4f53 5a5a5c 5b5c5f 56585c 5e5f62 55565a 6c6c6a',
      gravel: '9c917b 8f8672 9b8a6a a8946f b2a58a 6a665e',
      ramp: 'b9b5ad a9a59d',
      line: 'd01818',
      door: 'dedfe0 5d6166',
      container: 'b5877c 889fb2 8ca391 a8776b 7990a4 7d9583',
      timber: '5e412c 6b4a32 7a5a3c 6e5236 8a6a48 6b5a48 5e4630 735638 5a4636 5a4432',
      car: 'efeeea b8262a 2a3e6b d8d8d4 222326 8a8f96 6b2a20 e8e6de 34503a 2b3540 e8eaea 9a9ea3',
      window: 'dfe6ea 2a3440',
      chalk: 'f4f4f4 d9382b'
    };
  const list = [];
  for (const [look, hexes] of Object.entries(BY_COLOR))
    for (const h of hexes.split(' ')) {
      const c = new THREE.Color(parseInt(h, 16)).convertSRGBToLinear();
      list.push([c.r, c.g, c.b, LOOKS.indexOf(look)]);
    }
  function lookOf(r, g, b) {
    for (const c of list) if (Math.abs(c[0] - r) + Math.abs(c[1] - g) + Math.abs(c[2] - b) < 0.004) return c[3];
    return 0;
  }

  /* The attribute face of a shape: across and up its flat side (m), and that side's width and height (0: not a rectangle). And look, for shapes
     with many colours. Flat sides come as four corners (a box) or as two triangles that share an edge (boxes put together into one shape). */
  X.maxFaces = o => {
    const g = o.geometry,
      p = g.attributes.position,
      n = g.attributes.normal,
      C = g.attributes.color;
    if (g.attributes.face || !n) return;
    const face = new Float32Array(p.count * 4),
      a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      c = new THREE.Vector3(),
      same = (i, j) => Math.abs(p.getX(i) - p.getX(j)) + Math.abs(p.getY(i) - p.getY(j)) + Math.abs(p.getZ(i) - p.getZ(j)) < 1e-4,
      flat = (i, j) => n.getX(i) * n.getX(j) + n.getY(i) * n.getY(j) + n.getZ(i) * n.getZ(j) > 0.999,
      // lt, lb, rt, rb: the corners left top, left bottom, right top, right bottom
      put = (lt, lb, rt, rb) => {
        const W = a.fromBufferAttribute(p, lt[0]).distanceTo(b.fromBufferAttribute(p, rt[0])),
          H = a.distanceTo(c.fromBufferAttribute(p, lb[0]));
        for (const [corner, x, y] of [
          [lt, 0, H],
          [lb, 0, 0],
          [rt, W, H],
          [rb, W, 0]
        ])
          for (const i of corner) face.set([x, y, W, H], i * 4);
      };
    if (g.index && p.count === 24 && g.index.count === 36) for (let i = 0; i < 24; i += 4) put([i], [i + 2], [i + 1], [i + 3]);
    else if (!g.index)
      for (let i = 0; i + 5 < p.count;) {
        if (same(i + 1, i + 3) && same(i + 2, i + 5) && flat(i, i + 4) && flat(i, i + 1)) {
          put([i], [i + 1, i + 3], [i + 2, i + 5], [i + 4]);
          i += 6;
        } else i += 3;
      }
    g.setAttribute('face', new THREE.BufferAttribute(face, 4));
    if (C) {
      const look = new Float32Array(p.count);
      for (let i = 0; i < p.count; i++) look[i] = lookOf(C.getX(i), C.getY(i), C.getZ(i));
      g.setAttribute('look', new THREE.BufferAttribute(look, 1));
    }
  };

  /* ---------- Shaders ---------- */
  const LAND = {
    pars: () => X.maxGround.NOISE_GLSL + X.maxGround.MEADOW_GLSL,
    color: () => `
  vec3 swLean = vec3(0.0);
  { vec3 n = normalize(vMN) * (gl_FrontFacing ? 1.0 : -1.0); float mid = swSoft(vMW.xz / 43.0), dry = clamp(0.62 * mid + 0.5 * swSoft(vMW.xz / 290.0 + 9.0) - 0.18, 0.0, 1.0);
    float g = swGreen(vColor), green = max(g, swStraw(vColor)) * smoothstep(0.45, 0.75, n.y), steep = smoothstep(0.66, 0.46, n.y + 0.12 * (swVn(vMW.xz / 1.7) - 0.5));
    swMeadow(vMW, n, vColor, swNatural(vColor, g, dry) * (0.82 + 0.36 * mid), green, 0.0, steep, length(vMW - cameraPosition), diffuseColor.rgb, swLean); }`,
    normal: '  normal = normalize(normal + mat3(viewMatrix) * swLean);'
  };
  const MOWN = {
    pars: () => '',
    // The stripes are light and dark sheets: here the light and dark green of grass that leans away from you and toward you
    color: () => `
  diffuseColor = vec4(mix(vec3(0.045, 0.075, 0.02), vec3(0.2, 0.24, 0.1), step(0.5, dot(diffuseColor.rgb, vec3(0.4)))), 0.1);`,
    normal: ''
  };
  // The shader of each look, by its number: it changes c, h, rough and glass (swBuilt)
  const LOOK_GLSL = [
    [
      [1],
      `{ // boards that lap over one another, 0.17 m
float t = fract(p.y / 0.17), row = floor(p.y / 0.17), board = swH1(vec2(row, floor(q.x / 3.7 + swH1(vec2(row, 3.0)) * 7.0))), grain = mix(0.5, swT(vec2(q.x * 2.3, p.y * 95.0)), swFine(95.0, px)) * 0.6 + 0.4 * mix(0.5, swT(vec2(q.x * 9.0, p.y * 210.0)), swFine(210.0, px));
float seam = swLine(fract(q.x / 3.7 + swH1(vec2(row, 3.0)) * 7.0) * 3.7, 0.004, px), lap = 1.0 - smoothstep(0.0, 0.10 + px * 4.0, t);
c *= (0.86 + 0.24 * board) * (0.86 + 0.28 * grain) * (1.0 - 0.5 * lap * min(1.0, 0.012 / px) * swFine(5.9, px)) * (1.0 - 0.1 * (1.0 - swFine(5.9, px))) * (1.0 - 0.5 * seam) * (0.8 + 0.3 * streak);
c = mix(c, vec3(dot(c, vec3(0.34))) * vec3(1.04, 1.0, 0.94), 0.35 * broad); h = 0.0012 * grain * swFine(9.0, px); rough = 0.85;
if (house && f.z > 3.2 && f.w > 2.3) { // windows: every 2.9 m, on every floor
  float cols = floor(f.z / 2.9), wide = f.z / cols, foot = f.w > 7.0 ? 0.3 : 1.0, floors = max(1.0, floor((f.w - foot) / 2.6)); vec2 id = vec2(floor(f.x / wide), floor((f.y - foot) / 2.6)), s = vec2(1.05, 1.3);
  vec2 w = vec2(f.x - (id.x + 0.5) * wide + s.x * 0.5, f.y - foot - id.y * 2.6 - 0.85);
  bool door = id.y == 0.0 && id.x == floor(cols * 0.5) && n.z > 0.2; if (door) { s = vec2(0.95, 2.1); w = vec2(f.x - (id.x + 0.5) * wide + s.x * 0.5, f.y - foot); }
  if (id.y >= 0.0 && id.y < floors && w.x > 0.0 && w.y > 0.0 && w.x < s.x && w.y < s.y && swH1(id + floor(f.zw * 7.0)) > 0.12) {
    if (door) { c = vec3(0.16, 0.07, 0.05) * (0.8 + 0.4 * swLine(min(w.x, s.x - w.x) - 0.17, 0.02, px)); h = 0.0; } else c = swPane(w, s, p, px, h, rough, glass); }
  else { vec2 d = max(abs(w - s * 0.5) - s * 0.5, 0.0); if (id.y >= 0.0 && id.y < floors) c = mix(c, vec3(0.55, 0.54, 0.5), 1.0 - smoothstep(0.09 - px, 0.09 + px, length(d))); } } }`
    ],
    [
      [2],
      `{ // a deck: planks 0.14 m wide, screws at every joist, greyed by the weather
float t = fract(q.x / 0.145), id = floor(q.x / 0.145), grain = mix(0.5, swT(vec2(q.x * 120.0, q.y * 3.0)), swFine(120.0, px)) * 0.6 + 0.4 * mix(0.5, swT(vec2(q.x * 260.0, q.y * 11.0)), swFine(260.0, px)), gap = swLine((t - 0.5) * 0.145 - 0.0725 * sign(t - 0.5), 0.004, px);
vec2 s = vec2(abs(t - 0.5) * 0.145 - 0.045, (fract(q.y / 0.41) - 0.5) * 0.41); float screw = smoothstep(0.005 + px, 0.004, length(s)) * near;
c = mix(c, vec3(0.27, 0.25, 0.225), 0.55 + 0.3 * swH1(vec2(id, 5.0))) * (0.72 + 0.4 * swH1(vec2(id, 9.0))) * (0.75 + 0.45 * mix(0.5, grain, near)) * (1.0 - 0.8 * gap) * (1.0 - 0.6 * screw); h = -0.012 * gap + 0.0015 * grain * near; rough = 0.8; }`
    ],
    [
      [3],
      `{ // metal roof: a seam every 0.42 m, down the slope
float d = (fract(q.x / 0.42) - 0.5) * 0.42, seam = swLine(d, 0.012, px), side = smoothstep(0.012, 0.045, abs(d));
c *= (0.9 + 0.2 * swH1(vec2(floor(q.x / 0.42), 2.0))) * (0.82 + 0.3 * streak) * mix(1.0, 0.7 + 0.45 * side, near); c = mix(c, vec3(0.2, 0.11, 0.06), 0.35 * smoothstep(0.72, 0.9, streak) * (1.0 - side * 0.5)); h = 0.022 * seam + 0.002 * swT(q * vec2(2.4, 0.8)); rough = 0.42; }`
    ],
    [
      [4, 12],
      `{ // ribbed metal: buildings, containers
float every = look == 4 ? 0.3 : 0.26, d = abs(fract(q.x / every) - 0.5) * 2.0, rib = smoothstep(0.35, 0.6, d), rust = look == 4 ? 0.12 : 0.6;
c *= (0.86 + 0.22 * streak) * (0.93 + 0.14 * broad) * mix(1.0, 0.9 + 0.16 * rib, near); c = mix(c, vec3(0.17, 0.075, 0.035) * (0.6 + 0.8 * fine), rust * smoothstep(0.62, 0.8, 0.55 * streak + 0.5 * mottle)); h = rib * (look == 4 ? 0.018 : 0.034); rough = look == 4 ? 0.5 : 0.62; }`
    ],
    [
      [5],
      `{ // shingles, 0.14 m rows, broken joints
float row = floor(q.y / 0.14), t = fract(q.y / 0.14), x = q.x / 0.31 + swH1(vec2(row, 1.0)), tab = swH1(vec2(row, floor(x))), slot = swLine(fract(x) * 0.31, 0.006, px);
c *= (0.68 + 0.6 * mix(0.5, tab, clamp(0.1 / px, 0.0, 1.0))) * (0.85 + 0.3 * mix(0.5, fine, near)) * (1.0 - 0.55 * max(slot, 1.0 - smoothstep(0.0, 0.09 + px * 4.0, t)) * min(1.0, 0.02 / px) * swFine(7.1, px)) * (0.8 + 0.35 * streak); rough = 0.95; }`
    ],
    [
      [6],
      `{
float pit = smoothstep(0.75, 0.9, swT(q * 60.0)) * near; c *= (0.6 + 0.45 * mottle) * (0.75 + 0.35 * streak) * (1.0 - 0.35 * pit); h = -0.004 * pit + 0.003 * mottle; rough = 0.92; }`
    ],
    [
      [7],
      `{ // asphalt: stones in tar, worn pale where wheels run, cracks sealed with tar
vec4 a = texture2D(m_scree, p.xz / 0.55); float jag = 0.35 * swT(p.xz * 5.0) + 0.12 * swT(p.xz * 17.0), crack = swLine(swCrack(swT(p.xz * 0.43 + jag * 0.5), px), 0.022, px) * smoothstep(0.45, 0.6, swT(p.xz * 0.05 + 3.0)), hair = swLine(swCrack(swT(p.xz * 1.1 + jag), px), 0.003, px) * smoothstep(0.55, 0.7, swT(p.xz * 0.19));
c = vec3(0.086, 0.086, 0.088) * (0.84 + 0.28 * a.b * mix(1.0, a.r * 2.0, near)) * (0.72 + 0.5 * broad) * (0.85 + 0.3 * mottle); c = mix(c, vec3(0.018), 0.8 * crack); c *= 1.0 - 0.6 * hair * near; h = 0.006 * a.r * near - 0.006 * hair; rough = 0.93 - 0.25 * crack; }`
    ],
    [
      [8],
      `{
vec4 a = texture2D(m_scree, p.xz / 2.3); c = mix(min(c, vec3(0.34)) * 0.6, vec3(0.21, 0.175, 0.125), 0.5) * (0.45 + 0.8 * a.b) * (0.4 + 0.7 * a.g) * (0.75 + 0.5 * broad); h = 0.012 * a.r * near; rough = 1.0; }`
    ],
    [
      [9, 10],
      `{ // the ramp: slabs of concrete laid on the hill, weathered
vec4 a = texture2D(m_scree, p.xz / 0.7), big = texture2D(tGround, p.xz / 7.0); vec2 slab = vec2(2.83, 3.4), s = (fract(p.xz / slab) - 0.5) * slab, e = slab * 0.5 - abs(s); float id = swH1(floor(p.xz / slab));
float joint = max(swLine(e.x, 0.011, px), swLine(e.y, 0.011, px)), edge = min(e.x, e.y), run = swT(vec2(p.x * 2.1, p.z * 0.16)) * 0.6 + 0.4 * swT(vec2(p.x * 7.0, p.z * 0.5));
float crack = swLine(swCrack(swT(p.xz * vec2(0.52, 0.2) + 0.16 * swT(p.xz * 3.0) + 0.05 * swT(p.xz * 13.0) + id * 9.0), px), 0.0018, px) * smoothstep(0.6, 0.7, swT(p.xz * 0.27 + 8.0)) * (0.4 + 0.6 * swT(p.xz * 2.0)), broom = mix(0.5, swT(vec2(p.x * 1.5, p.z * 150.0)), swFine(150.0, px));
float mildew = smoothstep(0.45, 0.85, 0.5 * run + 0.35 * big.a + 0.3 * swT(p.xz * 0.9)), scuff = smoothstep(0.55, 0.9, swT(p.xz * vec2(6.0, 1.4))) * exp(-p.x * p.x / 9.0);
c = vec3(0.3, 0.285, 0.25) * (0.84 + 0.22 * id) * (0.72 + 0.5 * mottle) * (0.93 + 0.14 * broom) * mix(1.0, 0.7 + 0.6 * a.b, 0.55 * near);
c = mix(c, vec3(0.085, 0.082, 0.07), 0.62 * mildew + 0.22 * smoothstep(0.28, 0.0, edge) * swT(p.xz * 3.0)); c *= 1.0 - 0.2 * scuff; c = mix(c, vec3(0.03, 0.028, 0.022), max(0.85 * joint, 0.8 * crack));
if (look == 10) { float worn = smoothstep(0.36, 0.72, 0.5 * swT(p.xz * vec2(3.0, 9.0)) + 0.35 * fine + 0.3 * scuff); c = mix(vec3(0.23, 0.022, 0.016) * (0.8 + 0.4 * mottle), c, 0.75 * worn); }
float hw = mix(uRamp.w, uRamp.z, clamp((p.z - uRamp.y) / (uRamp.x - uRamp.y), 0.0, 1.0)), rim = hw - abs(p.x) - 0.5 * swT(p.xz * 1.9) - 0.1 * swT(p.xz * 8.0); // earth and moss creep in from the sides
if (p.z > uRamp.y) c = mix(c, vec3(0.07, 0.075, 0.03) * (0.6 + 0.7 * a.b), 0.8 * smoothstep(0.3, -0.05, rim)); else c *= 1.0 - 0.35 * smoothstep(0.5, 0.0, uRamp.w - abs(p.x));
h = 0.0035 * a.r * near - 0.012 * joint - 0.006 * crack + 0.0008 * broom * near + 0.004 * mottle; rough = 0.93 - 0.15 * mildew; }`
    ],
    [
      [11],
      `{ // a door of level slats
float t = fract(p.y / 0.46); c *= (0.85 + 0.2 * streak) * (1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.05 + 3.0 * px, t)) * swFine(2.2, px)) * (0.94 + 0.1 * t); rough = 0.5; }`
    ],
    [
      [13],
      `{
float grain = mix(0.5, swT(vec2(q.x * 60.0, q.y * 3.0)), swFine(60.0, px)) * 0.6 + 0.4 * mix(0.5, swT(vec2(q.x * 150.0, q.y * 9.0)), swFine(150.0, px)); c = mix(c, vec3(dot(c, vec3(0.34))) * 1.25, 0.35) * (0.65 + 0.6 * grain) * (0.8 + 0.35 * broad); h = 0.004 * grain; rough = 0.9; }`
    ],
    [[14], `{ rough = 0.22; glass = 0.25; if (house && f.y > f.w * 0.35 && f.w < 0.7 && f.w > 0.5) { c = vec3(0.012); glass = 0.8; } }`],
    [[15], `c = swPane(f.xy, f.zw, p, px, h, rough, glass);`],
    [
      [16],
      `{ vec4 a = texture2D(m_turf, p.xz / 2.0); float thin = smoothstep(0.1, 0.5, a.a + 0.25 * swT(p.xz * 2.0)); c = mix(vec3(0.07, 0.085, 0.03), c * 0.8, 0.35 + 0.6 * thin) * (0.5 + 2.0 * a.g); h = 0.01 * a.a; rough = 0.95; }`
    ]
  ];
  /* swBuilt changes the colour c of a wall and gives what else its look needs: h, its relief (m); rough: 0 mirror .. 1 matt; glass: 1 where it
     mirrors the sky. p: the place (m), n: which way it faces, f: the attribute face, house: windows are drawn in, uRamp: the ramp's back and
     front z and half widths there. */
  // looks: the numbers of those a shader needs
  const wallGLSL = looks => {
    const only = LOOK_GLSL.filter(([n]) => n.some(k => looks.includes(k)));
    return `
uniform sampler2D m_scree; uniform sampler2D m_turf; uniform vec4 uRamp; uniform float uLook;
// How much of a pattern with f lines a metre can still be seen when a pixel is px m
float swFine(float f, float px) { return 1.0 - smoothstep(0.22, 0.6, f * px); }
// How far (m) it is to the nearest place where the noise n is one half: thin wandering cracks
float swCrack(float n, float px) { return abs(n - 0.5) / max(length(vec2(dFdx(n), dFdy(n))), 1e-6) * px; }
float swLine(float d, float w, float px) { return smoothstep(w + px, w - px, abs(d)) * clamp(w * 2.0 / max(px, 1e-5), 0.0, 1.0); } // a line w each way from d = 0
vec3 swPane(vec2 q, vec2 s, vec3 p, float px, inout float h, inout float rough, inout float glass) { // a window: q from its corner, s its size (m)
  vec2 e = min(q, s - q); float frame = 1.0 - smoothstep(0.07 - px, 0.07 + px, min(e.x, e.y)), bar = max(swLine(q.x - s.x * 0.5, 0.022, px), swLine(q.y - s.y * 0.52, 0.028, px));
  float wood = max(frame, bar); h += wood * 0.02; rough = mix(0.08, 0.6, wood); glass = 1.0 - wood;
  float blind = step(s.y * (0.35 + 0.6 * swH1(floor(p.xz * 0.37) + floor(p.y * 0.4))), q.y); vec3 room = mix(vec3(0.012, 0.013, 0.015), vec3(0.16, 0.15, 0.13) * (0.8 + 0.2 * sin(q.y * 130.0)), blind * 0.75);
  return mix(room, vec3(0.62, 0.61, 0.57) * (0.85 + 0.15 * smoothstep(0.0, 0.03, q.y)), wood); }
void swBuilt(int look, vec3 p, vec3 n, vec4 f, bool house, inout vec3 c, inout float h, inout float rough, inout float glass) {
  bool level = abs(n.y) > 0.985; vec3 T = level ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), n)), B = level ? vec3(0.0, 0.0, 1.0) : cross(n, T);
  vec2 q = vec2(dot(p, T), dot(p, B)); float px = max(length(fwidth(p)) * 0.6, 1e-4), near = 1.0 - smoothstep(25.0, 70.0, length(p - cameraPosition));
  float mottle = swT(q * 1.7) * 0.6 + 0.4 * swT(q * 5.3), broad = swT(q * 0.31 + 5.0), fine = mix(0.5, swT(q * 47.0), swFine(47.0, px)), streak = swT(vec2(q.x * 3.7, q.y * 0.22)) * 0.65 + 0.35 * swT(vec2(q.x * 13.0, q.y * 0.5));
${only
  .map(
    ([n, code]) => `  if (${n.map(k => 'look == ' + k).join(' || ')}) ${code}
  else `
  )
  .join('')}c *= (0.8 + 0.25 * mottle) * (0.85 + 0.2 * streak);
}
`;
  };
  const WALL = {
    vertPars: 'attribute vec4 face; varying vec4 vFace;\n#ifdef SW_LOOKS\nattribute float look; varying float vLook;\n#endif\n',
    vert: `
  vFace = face;
#ifdef SW_LOOKS
  vLook = look;
#endif
#ifdef USE_INSTANCING
  { vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vec2 k = abs(normal.x) > 0.5 ? s.zy : abs(normal.y) > 0.5 ? s.xz : s.xy; vFace = face * k.xyxy; }
#endif`,
    pars: looks =>
      'varying vec4 vFace;\n#ifdef SW_LOOKS\nvarying float vLook;\n#endif\n' +
      X.maxGround.NOISE_GLSL +
      X.maxGround.PATCHY_GLSL +
      wallGLSL(looks),
    color: (look, house) => `
  float swHigh = 0.0, swRough = roughness, swGlass = 0.0;
  { vec3 own = diffuse;
#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
    own *= vColor;
#endif
    swBuilt(int(${look} + 0.5), vMW, normalize(vMN), vFace, ${house}, own, swHigh, swRough, swGlass); diffuseColor.rgb = own; }`,
    normal: '  normal = swBump(-vViewPosition, normal, swHigh * (1.0 - smoothstep(30.0, 90.0, swFar)));',
    rough: '  roughnessFactor = swRough;'
  };

  // The open sheets with colours of their own: the cliff's face (steep), other ground, or the sails set up at the launch (a few corners)
  X.maxLand = o => {
    const n = o.geometry.attributes.normal;
    if (n.count < 12 || o.userData.ownColours) return 'fabric'; // (ownColours: people and things that keep their own colours, as in worlds/rio-props.js. As a cliff they would be grey rock with bushes on it)
    let up = 0,
      k = 0;
    for (let i = 0; i < n.count; i += Math.max(1, n.count >> 9), k++) up += Math.abs(n.getY(i));
    return up / k < 0.55 ? 'cliff' : 'land';
  };
  // The wind markers at the launch (render/streamer.js) belong to no world: cloth and metal for them too
  let ribbon = null;
  X.maxMarkers = worn => {
    if (typeof streamers === 'undefined') return;
    const swap = (o, m) => {
      worn.push([o, o.material, o.castShadow]);
      o.material = m;
    };
    X.dress(sockGrp, m => (m.map ? 'cloth' : 'metal'), worn);
    for (const s of streamers) {
      X.dress(s.g, () => 'metal', worn);
      const band = s.g.children[1],
        at = band.geometry;
      if (!at.attributes.normal)
        at.setAttribute(
          'normal',
          new THREE.BufferAttribute(
            new Float32Array(at.attributes.position.count * 3).map((v, i) => (i % 3 === 1 ? 1 : 0)),
            3
          )
        );
      if (band.material.swUltra) continue;
      ribbon =
        ribbon || new THREE.MeshLambertMaterial({ color: new THREE.Color(0.75, 0.09, 0.012), side: THREE.DoubleSide, flatShading: true });
      swap(band, X.surface(ribbon, 'cloth'));
    }
  };
  /* One shader serves several looks (uLook says which): each takes the graphics chip a fifth of a second to get ready, and there would be
     more than twenty of them. */
  const GROUPS = [
    [0, 2, 3, 4, 5, 6, 11, 12, 13],
    [1, 15],
    [9, 10],
    [7, 8, 14, 16]
  ];
  // What a wall of this material is: its look (-1: one for each corner), its group, and whether windows are drawn in
  function wallOf(kind, src) {
    const c = src.color,
      white = c.r > 0.99 && c.g > 0.99 && c.b > 0.99; // (houses, coloured one by one)
    let look = kind === 'pane' ? 15 : src.vertexColors ? -1 : white ? 1 : lookOf(c.r, c.g, c.b);
    if (look === 9 && !src.polygonOffset) look = 6;
    if (src.map && src.polygonOffset) look = 8; // (a gravel lot: the world gave it a picture)
    return { look, group: GROUPS.findIndex(g => g.includes(look)), house: !!src.vertexColors || white };
  }
  X.maxSurface = (kind, src, sh) => {
    const K = { land: LAND, cliff: LAND, rock: LAND, mown: MOWN, wall: WALL, pane: WALL }[kind];
    if (!K || (K === WALL && src.map && !src.polygonOffset)) return null;
    if (K === MOWN) return { pars: K.pars(), color: K.color(), normal: K.normal };
    Object.assign(sh.uniforms, X.maxGround.uniforms());
    if (K === LAND) return { pars: K.pars(), color: K.color(), normal: K.normal };
    const { look, group, house } = wallOf(kind, src),
      R = (E.world && E.world.ramp) || { zTop: 1, zEnd: 0, wF: 1, wB: 1 };
    if (look < 0) sh.defines = Object.assign(sh.defines || {}, { SW_LOOKS: '' });
    sh.uniforms.uRamp = { value: new THREE.Vector4(R.zTop, R.zEnd, R.wB, R.wF) };
    sh.uniforms.uLook = { value: look };
    return {
      vertPars: K.vertPars,
      vert: K.vert,
      pars: K.pars(look < 0 ? LOOKS.map((n, i) => i) : GROUPS[group]),
      color: K.color(look < 0 ? 'vLook' : 'uLook', house),
      normal: K.normal,
      rough: K.rough
    };
  };
  // Names a wall's shader in three.js's store of programs
  X.maxKey = (kind, src) => {
    if (kind !== 'wall' && kind !== 'pane') return '';
    const { group, house } = wallOf(kind, src);
    return 'G' + group + (house ? 'h' : '') + (src.map ? 'm' : '');
  };

  /* ---------- Getting ready ----------
     A shader is made when something is first drawn with it, which takes a moment. For the first pictures after Max is switched on, or a world is
     built, everything is therefore drawn, in view or not, so that no flight stands still later when a house comes into sight. */
  let hidden = null, // the meshes that are usually left out when they are not in view
    left = 0;
  X.maxWarm = {
    start() {
      X.maxWarm.stop();
      hidden = [];
      left = 2;
      E.worldGroup.traverse(o => {
        if (o.isMesh && o.frustumCulled) hidden.push(o);
      });
      for (const o of hidden) o.frustumCulled = false;
    },
    stop() {
      for (const o of hidden || []) o.frustumCulled = true;
      hidden = null;
    },
    frame() {
      if (hidden && left-- <= 0) X.maxWarm.stop();
    },
    on: () => !!hidden
  };
})();
