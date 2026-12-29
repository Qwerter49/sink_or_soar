/* Max graphics: sun and shade.
     The glider's shadow   A shadow picture of the nearest craft of your own alone (CRAFT.px over its size: 5 mm a pixel), drawn every frame,
                           that everything in the world and the glider itself look at. Its edge is as soft as the real one: the sun is half a degree
                           wide, so the shadow of a wire is sharp on the bar below it and gone on the ground, and the wing's gets wider and
                           softer the higher you fly. It takes the glider's place in the world's shadow picture, whose pixels are 6 cm wide.
     The world's shadows   Trees and houses stand still, so their picture (render/gfx.js: 4096 x 4096) is drawn again only every WORLD.every
                           frames, or after you moved WORLD.move m, always on the same grid, so its edges do not crawl. That gives back about
                           half a millisecond of the graphics card and one of the processor.
     Farther off           From FAR.from m on, where the world's shadow picture ends, trees and houses take their shadows from a coarse one that
                           reaches FAR.reach m (farshade.js draws it). Without it every tree beyond 100 m floats over the grass.
     The open shade        Ultra's light in the shade is one colour from above and one from below. Here it comes from all round: bright toward
                           the sun and along the horizon, deep blue overhead, green-brown from the ground (AROUND). three.js works it out from
                           nine numbers for each colour (a light probe) that every lit material reads anyway, so it costs nothing.
     Light off the ground  Standing on a white ramp in the sun, the pilot is lit from below as much as from the sky (BOUNCE).

   How it reaches every material: like the haze (core.js), through the pieces that three.js builds its shaders from, inside "#ifdef SW_MAX". SW_MAX
   is there on Max only: the renderer's gammaFactor, which nothing else uses, is written into every shader and into its name in three.js's store
   of shaders, so it tells the two levels' shaders apart. A material that works out the glider's own shadow by itself says
   #define SW_OWN_SHADE.
   All these shadows are pieces of one big depth picture (ROOM), so a material pays for them with a single texture: a graphics card takes 16 in one
   shader, and the ground close by needs most of them.
   Uses: render/ultra/core.js, render/gfx.js, forest.js (X.drawShadows), render/glider-model.js (glider, rig, sailBase),
     world/engine-world.js (sun, hemi), THREE.
   Used by: render/ground-shadow.js (painted), render/ultra/farshade.js (piece, U, ROOM, FAR).
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    V3 = THREE.Vector3,
    M4 = THREE.Matrix4;
  const CRAFT = {
      px: [2048, 1024],
      coarse: 8, // px of it to one of the small picture that says where there is an edge at all
      box: { x: 1.04, y: [-3.05, 1.25], z: [-2.95, 2.25] }, // the glider: half spans; m under and over, ahead of and behind the hang point
      pad: 0.6, // m: room for the soft edge
      deep: 14, // m along the sun's rays that the picture holds
      half: 0.0047, // rad: half the sun's width
      fade: [90, 150], // m under the glider: its shadow is gone
      through: 0.06 // the share of the sun that comes through the sail
    },
    WORLD = { every: 5, move: 2.5 },
    BOUNCE = { ramp: [0.8, 0.78, 0.73], share: 0.42, reach: 4.5 }, // the deck's colour; how much of what is below is deck in the sun; m
    MAX_MARK = 3, // renderer.gammaFactor on Max (2 otherwise)
    FAR = { from: [80, 110], reach: [400, 330], bias: 1.1 }, // m from the camera: comes in, goes out; m: nearer than this to what throws it a spot stays lit
    /* The big depth picture (px): two far pictures side by side (one shows while the next is drawn), above them the glider's, and beside that the
       two small ones of what is nearest and farthest round a spot of the glider's. */
    ROOM = { w: 4096, h: 3072, far: 2048, craft: [0, 2048], range: [2048, 2048] },
    RANGE = CRAFT.px.map(n => n / CRAFT.coarse);
  const f = (v, n = 4) => v.toFixed(n);

  /* ---------- The shaders ---------- */
  const U = {
    tSunZ: { value: null },
    uCraftS: { value: new Float32Array(16) }, // from the camera's view to the picture: x, y 0..1, z 0..1 along the rays
    // 1 / its width and height (m), its depth (m), is it there: 0 or 1 + a part that turns the look-up pattern every frame (lens.js evens it out)
    uCraftK: { value: { x: 0, y: 0, z: CRAFT.deep, w: 0 } },
    uFarS: { value: new Float32Array(16) }, // the same for the far picture
    uFarK: { value: { x: 0, y: 0, z: 0, w: 0 } }, // the column it begins at (px), is it there, FAR.bias as a depth
    uBounce: { value: { x: 0, y: 0, z: 0 } },
    uBounceAt: { value: { x: 0, y: 0, z: 0 } } // the pilot, seen from the camera (m)
  };
  const C = THREE.ShaderChunk,
    MARK = `#if GAMMA_FACTOR == ${MAX_MARK}\n#define SW_MAX\n#endif\n`;
  const SHADOW = `
#if defined(SW_MAX) && defined(USE_FOG) && defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && !defined(SW_OWN_SHADE)
#define SW_CRAFT_SHADE
uniform highp sampler2D tSunZ; uniform mat4 uCraftS; uniform vec4 uCraftK; uniform mat4 uFarS; uniform vec4 uFarK;
float swCraftZ(vec2 u) { return texelFetch(tSunZ, clamp(ivec2(u * vec2(${CRAFT.px})), ivec2(0), ivec2(${CRAFT.px}) - 1) + ivec2(${ROOM.craft}), 0).r; }
float swOwnShade(float turn) {
  vec3 n = cross(dFdx(vSwV), dFdy(vSwV)), q = (uCraftS * vec4(vSwV, 1.0)).xyz; // vSwV: this point seen from the camera (core.js)
  if (uCraftK.w < 0.5 || q.z < 0.0 || min(q.x, q.y) < 0.0 || max(q.x, q.y) > 1.0) return 1.0;
  if (q.z < 1.0) { n = normalize(n); q = (uCraftS * vec4(vSwV + n * 0.007, 1.0)).xyz; } // (on the glider itself: a hair off the surface)
  // near: at most just under 1, which means that nothing was drawn there (the ground is often farther off than the picture is deep)
  float down = q.z * uCraftK.z, near = min(q.z - 0.012 / uCraftK.z, 0.9999), sum = 0.0, k = 0.0, lit = 0.0;
  vec2 wide = max(down * ${f(CRAFT.half)}, 0.012) * uCraftK.xy;
  if (down < 9.0) { // no edge anywhere near: all sun, or none
    ivec2 r = clamp(ivec2(q.xy * vec2(${RANGE})), ivec2(0), ivec2(${RANGE}) - 1) + ivec2(${ROOM.range});
    if (texelFetch(tSunZ, r, 0).r >= near) return 1.0; if (texelFetch(tSunZ, r + ivec2(${RANGE[0]}, 0), 0).r < near) return ${f(CRAFT.through)}; }
  for (int i = 0; i < 8; i++) { float a = turn + float(i) * 2.4, d = swCraftZ(q.xy + vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 8.0) * wide); if (d < near) { sum += d; k += 1.0; } }
  if (k < 0.5) return 1.0;
  wide = max((q.z - sum / k) * uCraftK.z * ${f(CRAFT.half)}, 0.0035) * uCraftK.xy;
  for (int i = 0; i < 12; i++) { float a = turn + float(i) * 2.4; lit += step(near, swCraftZ(q.xy + vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 12.0) * wide)); }
  return mix(1.0, mix(${f(CRAFT.through)}, 1.0, lit / 12.0), smoothstep(${f(CRAFT.fade[1])}, ${f(CRAFT.fade[0])}, down));
}
float swFarShade(float turn) {
  float m = length(vSwV), lit = 0.0; if (uFarK.y < 0.5 || m < ${f(FAR.from[0], 1)} || m > ${f(FAR.reach[0], 1)}) return 1.0;
  vec3 q = (uFarS * vec4(vSwV, 1.0)).xyz; if (min(q.x, q.y) < 0.002 || max(q.x, q.y) > 0.998) return 1.0;
  for (int i = 0; i < 4; i++) { float a = turn + float(i) * 2.4;
    lit += step(q.z - uFarK.z, texelFetch(tSunZ, ivec2(q.xy * ${f(ROOM.far, 1)} + vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 4.0) * 1.4 + vec2(uFarK.x, 0.0)), 0).r); }
  return mix(1.0, lit * 0.25, smoothstep(${f(FAR.from[0], 1)}, ${f(FAR.from[1], 1)}, m) * smoothstep(${f(FAR.reach[0], 1)}, ${f(FAR.reach[1], 1)}, m));
}
float swCraftShade() { // the glider's shadow, and those farther off
  float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uCraftK.w);
  return swOwnShade(turn) * swFarShade(turn);
}
#endif
`;
  const swap = (name, from, to) => {
    if (!C[name].includes(from)) console.error('sunlight.js: three.js changed its piece ' + name);
    C[name] = C[name].replace(from, () => to);
  };
  C.lights_pars_begin = MARK + C.lights_pars_begin;
  C.shadowmap_pars_fragment += SHADOW;
  swap(
    'lights_fragment_begin',
    'vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\t#endif',
    'vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\t#endif\n#ifdef SW_CRAFT_SHADE\n\t\tif (receiveShadow) directLight.color *= swCraftShade();\n#endif'
  );
  swap(
    'shadowmask_pars_fragment',
    'return shadow;',
    '#ifdef SW_CRAFT_SHADE\n\tif (receiveShadow) shadow *= swCraftShade();\n#endif\n\treturn shadow;'
  );
  swap(
    'lights_pars_begin',
    'vec3 getHemisphereLightIrradiance(',
    '#ifdef SW_MAX\n\tuniform vec3 uBounce; uniform vec3 uBounceAt;\n#endif\n\tvec3 getHemisphereLightIrradiance('
  );
  swap(
    'lights_pars_begin',
    'vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );',
    `vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
#ifdef SW_MAX
\t\tirradiance = vec3(0.0); // (the light probe is in its place; shaders that read hemisphereLights themselves still find it)
\t\t{ float low = 0.62 - 0.5 * dotNL; irradiance += uBounce * max(low, 0.0) * smoothstep(${f(BOUNCE.reach)}, 1.5, distance(geometry.position, uBounceAt)); }
#endif`
  );
  for (const k of ['lambert', 'phong', 'standard', 'physical', 'toon'])
    if (THREE.ShaderLib[k]) Object.assign(THREE.ShaderLib[k].uniforms, U);

  /* ---------- The glider's shadow picture ----------
     Drawn by three.js's own shadow pass, with a lamp that is not in the scene and the glider as all there is. */
  let turn = 0; // 0..1: how the pattern of the look-ups lies in this frame
  const lamp = new THREE.DirectionalLight(0xffffff, 1),
    shadow = lamp.shadow,
    only = new THREE.Object3D(); // holds the glider for that pass, without being its parent
  shadow.mapSize.set(...CRAFT.px);
  only.matrixAutoUpdate = false;
  // (three.js counts viewports in sizes of the shadow picture: this one is the glider's piece of the big picture)
  shadow._viewports[0].set(ROOM.craft[0] / CRAFT.px[0], ROOM.craft[1] / CRAFT.px[1], 1, 1);
  const gx = new V3(),
    s = new V3(),
    x = new V3(),
    y = new V3(),
    mid = new V3(),
    p = new V3(),
    _m = new M4();
  // (no memory of the graphics card is used before something is drawn)
  const room = new THREE.WebGLRenderTarget(ROOM.w, ROOM.h, {
      format: THREE.RedFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter
    }),
    depth = (room.depthTexture = new THREE.DepthTexture(ROOM.w, ROOM.h, THREE.UnsignedIntType)),
    [finer, range] = [2, 1].map(
      k =>
        new THREE.WebGLRenderTarget(RANGE[0] * k, RANGE[1] * k, {
          type: THREE.FloatType,
          minFilter: THREE.NearestFilter,
          magFilter: THREE.NearestFilter,
          depthBuffer: false
        })
    );
  depth.minFilter = depth.magFilter = THREE.NearestFilter;
  depth.clone = () => depth; // (each new material copies its uniforms, textures too, but there must be only this one)
  room.scissorTest = true;
  shadow.map = room;
  U.tSunZ.value = depth;
  // The next drawing goes into this piece of the big picture (px).
  function piece(x, y, w, h) {
    room.viewport.set(x, y, w, h);
    room.scissor.set(x, y, w, h);
    return room;
  }
  // The nearest and the farthest depth round every spot, in two steps, which cost a third of one: of 4 x 4 px (every other one: nothing on the glider
  // is thinner than two), then of a spot's 2 x 2 of those with a rim of two, as wide as the softest edge gets.
  const halfPass = X.pass(
      `uniform highp sampler2D t; void main() { ivec2 p = ivec2(gl_FragCoord.xy) * ${CRAFT.coarse / 2} + ivec2(${ROOM.craft}); float lo = 1.0, hi = 0.0;
  for (int y = 0; y < ${CRAFT.coarse / 2}; y++) for (int x = 0; x < ${CRAFT.coarse / 2}; x += 2) { float d = texelFetch(t, p + ivec2(x + (y & 1), y), 0).r; lo = min(lo, d); hi = max(hi, d); }
  gl_FragColor = vec4(lo, hi, 0.0, 1.0); }`,
      { t: U.tSunZ }
    ),
    rangePass = X.pass(
      `uniform highp sampler2D t; void main() { ivec2 p = ivec2(gl_FragCoord.xy) * 2 - 2, last = ivec2(${RANGE}) * 2 - 1; float lo = 1.0, hi = 0.0;
  for (int y = 0; y < 6; y++) for (int x = 0; x < 6; x++) { vec2 d = texelFetch(t, clamp(p + ivec2(x, y), ivec2(0), last), 0).rg; lo = min(lo, d.r); hi = max(hi, d.g); }
  gl_FragColor = vec4(lo, hi, 0.0, 1.0); }`,
      { t: { value: finer.texture } }
    ),
    // and from there into the big picture, as depths: the nearest on the left, the farthest on the right
    keepPass = X.pass(
      `uniform highp sampler2D t; void main() { ivec2 p = ivec2(gl_FragCoord.xy) - ivec2(${ROOM.range}); vec2 d = texelFetch(t, ivec2(p.x % ${RANGE[0]}, p.y), 0).rg;
  gl_FragDepth = p.x < ${RANGE[0]} ? d.r : d.g; gl_FragColor = vec4(0.0); }`,
      { t: { value: range.texture } },
      { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth }
    );
  halfPass.name = 'max sunlight: half';
  rangePass.name = 'max sunlight: range';
  keepPass.name = 'max sunlight: keep';
  function drawCraft() {
    const G = glider.matrixWorld,
      half = Math.abs(sailBase[0]) * rig.scale.x,
      B = CRAFT.box;
    s.copy(E.SUN_DIR);
    gx.setFromMatrixColumn(G, 0);
    x.copy(gx).addScaledVector(s, -gx.dot(s));
    if (x.lengthSq() < 0.01) x.setFromMatrixColumn(G, 2).addScaledVector(s, -p.setFromMatrixColumn(G, 2).dot(s));
    x.normalize();
    y.crossVectors(s, x);
    mid.set(0, (B.y[0] + B.y[1]) / 2, (B.z[0] + B.z[1]) / 2).applyMatrix4(G);
    let w = 0,
      h = 0;
    for (let i = 0; i < 8; i++) {
      p.set((i & 1 ? 1 : -1) * B.x * half, B.y[(i >> 1) & 1], B.z[i >> 2])
        .applyMatrix4(G)
        .sub(mid);
      w = Math.max(w, Math.abs(p.dot(x)));
      h = Math.max(h, Math.abs(p.dot(y)));
    }
    w = Math.ceil((w + CRAFT.pad) * 4) / 4;
    h = Math.ceil((h + CRAFT.pad) * 4) / 4;
    const cam = shadow.camera;
    Object.assign(cam, { left: -w, right: w, top: h, bottom: -h, near: 0, far: CRAFT.deep });
    cam.up.copy(y);
    cam.updateProjectionMatrix();
    lamp.matrixWorld.setPosition(p.copy(mid).addScaledVector(s, 6));
    lamp.target.matrixWorld.setPosition(mid);
    only.children = [glider];
    const to = E.renderer.getRenderTarget();
    piece(...ROOM.craft, ...CRAFT.px);
    three([lamp], only, E.camera);
    X.draw(halfPass, finer);
    X.draw(rangePass, range);
    X.draw(keepPass, piece(...ROOM.range, RANGE[0] * 2, RANGE[1]));
    E.renderer.setRenderTarget(to);
    U.uCraftS.value.set(_m.multiplyMatrices(shadow.matrix, E.camera.matrixWorld).elements);
    Object.assign(U.uCraftK.value, { x: 0.5 / w, y: 0.5 / h, w: 1 + turn });
  }

  /* ---------- The world's shadow picture, less often ---------- */
  const lastAt = new V3(1e9, 0, 0);
  let wait = 0;
  function drawWorld(lights, scene, camera) {
    const sun = E.sun,
      S = sun.shadow,
      at = sun.target.position;
    if (--wait > 0 && S.map && at.distanceTo(lastAt) < WORLD.move) return trees([], scene, camera);
    wait = WORLD.every;
    lastAt.copy(at);
    // the same grid every time: move the lamp and its target to a whole pixel
    const px = (S.camera.right - S.camera.left) / S.mapSize.x;
    s.copy(E.SUN_DIR);
    x.set(0, 1, 0).cross(s).normalize();
    y.crossVectors(s, x);
    const dx = Math.round(at.dot(x) / px) * px - at.dot(x),
      dy = Math.round(at.dot(y) / px) * px - at.dot(y);
    sun.matrixWorld.setPosition(p.copy(sun.position).addScaledVector(x, dx).addScaledVector(y, dy));
    sun.target.matrixWorld.setPosition(p.copy(at).addScaledVector(x, dx).addScaledVector(y, dy));
    const seen = glider.visible;
    glider.visible = false;
    trees(lights, scene, camera);
    glider.visible = seen;
  }
  // In the place of three.js's shadow pass, from inside the drawing of the scene. trees: that pass, with forest.js's simpler shapes for it.
  let trees = null,
    three = null;
  function hook(map) {
    if (trees) return;
    trees = map.render.bind(map);
    three = X.drawShadows.bind(map);
    map.render = (lights, scene, camera) => {
      if (!X.max) return trees(lights, scene, camera);
      if (scene !== E.scene || !map.autoUpdate) return; // (X.draw and the like, a drawing inside the drawing: no shadows of its own)
      if (!SW.gfx.shadowsOn) return (U.uCraftK.value.w = 0); // (SHADOWS switched off: render/gfx.js setShadows)
      drawWorld(lights, scene, camera);
      if (glider.visible && glider.parent) drawCraft();
      else U.uCraftK.value.w = 0;
    };
  }

  /* ---------- The light in the shade ----------
     L(d): how bright it is all round, in the unit of the sun's 3.5. */
  const probe = new THREE.LightProbe(),
    SH = [];
  for (let i = 0; i < 400; i++) {
    const h = 1 - (2 * i + 1) / 400,
      a = i * 2.399963;
    SH.push(new V3(Math.cos(a) * Math.sqrt(1 - h * h), h, Math.sin(a) * Math.sqrt(1 - h * h)));
  }
  const smooth = SW.util.smooth,
    AROUND = {
      top: [0.27, 0.47, 0.92],
      rim: [0.74, 0.86, 1.02], // the horizon
      glow: [1.5, 1.35, 1.1], // more toward the sun
      ground: [0.27, 0.3, 0.16],
      far: [0.42, 0.56, 0.72], // the ground through the haze: near the horizon, and all of it from high up
      up: [0.5, 0.69, 0.94] // what a level surface gets: the sums below are brought to that
    };
  const basis = d => [
    0.282095,
    0.488603 * d.y,
    0.488603 * d.z,
    0.488603 * d.x,
    1.092548 * d.x * d.y,
    1.092548 * d.y * d.z,
    0.315392 * (3 * d.z * d.z - 1),
    1.092548 * d.x * d.z,
    0.546274 * (d.x * d.x - d.y * d.y)
  ];
  let probeKey = '';
  function shade() {
    const sun = E.SUN_DIR,
      { x: r, y: g, z: b } = X.SHARED.uSkyK.value, // the light of the sky at this hour of a Full day, else 1, 1, 1
      high = Math.min(1, X.SHARED.uAir.value.w / 2600),
      key = [sun.x, sun.y, sun.z, high].map(v => v.toFixed(1)).join() + [r, g, b].map(v => v.toFixed(2)).join();
    if (key === probeKey) return;
    probeKey = key;
    const c = probe.sh.coefficients,
      A = AROUND;
    for (const v of c) v.set(0, 0, 0);
    const rgb = [0, 0, 0],
      level = [0, 0, 0];
    for (const d of SH) {
      const mu = Math.max(0, d.dot(sun)),
        parts = basis(d);
      for (let q = 0; q < 3; q++) {
        if (d.y > 0) rgb[q] = A.rim[q] + (A.top[q] - A.rim[q]) * smooth(0, 0.7, d.y) + A.glow[q] * (0.3 * mu ** 3 + 0.5 * mu ** 24);
        else rgb[q] = A.ground[q] + (A.far[q] - A.ground[q]) * Math.max(0.55 * high, smooth(0.3, 0, -d.y)); // (a: how hazy)
        level[q] += Math.max(0, d.y) * rgb[q] * ((4 * Math.PI) / SH.length);
      }
      parts.forEach((k, i) => {
        c[i].x += rgb[0] * k;
        c[i].y += rgb[1] * k;
        c[i].z += rgb[2] * k;
      });
    }
    const w = (4 * Math.PI) / SH.length,
      k = A.up.map((v, q) => (v * Math.PI) / level[q]);
    for (const v of c) v.set(v.x * w * k[0] * r, v.y * w * k[1] * g, v.z * w * k[2] * b);
  }
  // The deck under the pilot sends the sun back up.
  function bounce() {
    const g = glider.position,
      w = E.world,
      deck = w && w.standTop ? w.standTop(g.x, g.z) : -1e9,
      up = g.y - deck,
      k = deck > -1e8 && up > 0 ? BOUNCE.share * smooth(14, 2.7, up) * E.sun.intensity * Math.max(0, E.SUN_DIR.y) : 0;
    Object.assign(U.uBounce.value, { x: BOUNCE.ramp[0] * k, y: BOUNCE.ramp[1] * k, z: BOUNCE.ramp[2] * k });
    if (!k) return;
    p.set(g.x, g.y - 1.5, g.z).applyMatrix4(E.camera.matrixWorldInverse);
    Object.assign(U.uBounceAt.value, { x: p.x, y: p.y, z: p.z });
  }

  /* How much of the painted shadow, the height cue of render/ground-shadow.js, is wanted: 0 while the true shadow is in the picture (two
     shadows look wrong, and the true one tells the height as well), 1 while it is out of view. */
  let cue = 1,
    cueAt = 0;
  function painted() {
    const g = glider.position,
      now = performance.now() / 1000,
      step = Math.min(1, (now - cueAt) * 2.5); // (0.4 s)
    let t = 0;
    cueAt = now;
    for (let i = 0; i < 4; i++) {
      p.copy(g).addScaledVector(E.SUN_DIR, -t);
      t = Math.max(0, t + (p.y - E.groundAt(p.x, p.z)) / Math.max(0.2, E.SUN_DIR.y));
    }
    if (g.y - E.groundAt(g.x, g.z) < 4) return (cue = 0);
    p.copy(g).addScaledVector(E.SUN_DIR, -t).project(E.camera);
    const want = t < CRAFT.fade[0] && p.z < 1 && Math.max(Math.abs(p.x), Math.abs(p.y)) < 0.95 ? 0 : 1;
    return (cue += Math.sign(want - cue) * Math.min(step, Math.abs(want - cue)));
  }

  X.sunlight = { U, ROOM, FAR, piece, painted };
  X.parts.push({
    set(on) {
      const max = on && X.max,
        r = E.renderer;
      r.gammaFactor = max ? MAX_MARK : 2;
      if (max) {
        hook(r.shadowMap);
        E.scene.add(probe);
        wait = 0;
        probeKey = '';
      } else {
        E.scene.remove(probe);
        room.dispose();
        depth.dispose();
        finer.dispose();
        range.dispose();
        U.uCraftK.value.w = U.uFarK.value.y = 0;
      }
    },
    frame() {
      if (!X.max) return;
      turn = (turn + 0.618034) % 1;
      shade();
      bounce();
    }
  });
})();
