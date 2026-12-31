/* Max graphics: grass that is made of blades.
   Round the camera the ground is covered with square tiles of blades, each blade a thin bent strip of its own (no pictures, so its edges are
   clean). Three rings of tiles (RINGS): the farther out, the fewer and the wider the blades; they shrink away one by one where the next ring
   takes over and at the end of the last one, so nothing shows where grass stops. Under them lies the turf picture (max-ground.js).
   A tile is one shape drawn many times: the shader puts it on the slope of the ground there, and works out for each blade how tall it is
   (meadows are uneven), its colour (the same sum as the ground's, so both match), how it bends in the wind, and how the light falls through it.
   Among the blades stand stalks with seed heads, dead stalks, clover, and a few flowers. Where the world says no tall grass grows (mown fields,
   the launch: world.noGrass) it is a lawn, a few cm high; world.tallGrass (0..1) makes it taller, up to nearly twice.
   To change: RINGS, TALL (m), LAWN (m), MIX (what grows, in shares).
   Uses: render/ultra/core.js, tree-air.js (the wind), max-ground.js (NOISE_GLSL), surface.js (NATURAL_GLSL), util/util.js, world/engine-world.js, render/cloud-shade.js, THREE.
   Used by: render/ultra/ground.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    { makeRand } = SW.util;
  // from, to: m from the camera (over BAND share of it a ring comes and goes); tile: its size (m); per: blades a square metre; wide: times the
  // width of a real blade; joints: corners along a blade
  const RINGS = [
      { from: 0, to: 13, tile: 1.5, per: 390, wide: 1.05, joints: 4 },
      { from: 11, to: 40, tile: 3, per: 92, wide: 1.9, joints: 3 },
      { from: 36, to: 105, tile: 7, per: 17, wide: 4.4, joints: 2 }
    ],
    TALL = [0.13, 0.5], // m: from the shortest to the tallest wild grass
    LAWN = 0.05, // m
    BLADE = 0.0042, // m wide
    HIGH = 90, // m over the ground: no grass is drawn from higher up
    MIX = { stalk: 0.028, dead: 0.1, clover: 0.1, weed: 0.03, flower: 0.0025 };

  const HEAD = [0, 0.45, 0.735, 0.79, 0.9]; // where the corners of a stalk with a seed head are
  /* ---------- One tile's shape ----------
     root: x, z on the tile (-0.5..0.5), a random number, what it is (0 blade, 1 stalk, 2 dead, 3 clover, 4 weed, 5 flower);
     part: across -1..1, along 0..1, how tall it is against its neighbours, how wide; lean: which way and how far it leans */
  function shape(R, seed) {
    const rnd = makeRand(seed),
      root = [],
      part = [],
      lean = [],
      idx = [],
      n = Math.round(R.per * R.tile * R.tile),
      near = R.joints > 3;
    for (let i = 0; i < n; i++) {
      // jittered rows, so that no two blades share a place and no gap is left
      const w = Math.ceil(Math.sqrt(n)),
        x = ((i % w) + rnd()) / w - 0.5,
        z = (Math.floor(i / w) + rnd()) / w - 0.5,
        pick = rnd(),
        r = rnd();
      let kind = 0,
        k = pick;
      for (const [j, name] of [
        [1, 'stalk'],
        [2, 'dead'],
        [3, 'clover'],
        [4, 'weed'],
        [5, 'flower']
      ]) {
        if (k < MIX[name] && (near || j < 3)) {
          kind = j;
          break;
        }
        k -= MIX[name];
      }
      const add = (a, t, tall, wide, la, l, dx = 0, dz = 0) => {
          root.push(x + dx / R.tile, z + dz / R.tile, r, kind);
          part.push(a, t, tall, wide);
          lean.push(Math.cos(la) * l, Math.sin(la) * l);
          return root.length / 4 - 1;
        },
        strip = (tall, wide, la, l, joints, head = false, dx = 0, dz = 0) => {
          const i0 = root.length / 4;
          for (let j = 0; j < joints; j++) {
            const t = head ? HEAD[j] : j / joints;
            add(-1, t, tall, wide, la, l, dx, dz);
            add(1, t, tall, wide, la, l, dx, dz);
            if (j) idx.push(i0 + 2 * j - 2, i0 + 2 * j - 1, i0 + 2 * j, i0 + 2 * j - 1, i0 + 2 * j + 1, i0 + 2 * j);
          }
          const top = add(0, 1, tall, wide, la, l, dx, dz);
          idx.push(top - 2, top - 1, top);
        };
      const a = rnd() * 6.283;
      if (kind === 0 || kind === 2)
        strip(0.45 + 0.75 * rnd(), 0.75 + 0.6 * rnd(), a, 0.12 + 0.75 * rnd() * rnd() + (kind === 2 ? 0.35 : 0), R.joints);
      else if (kind === 1) {
        strip(1.55 + 0.6 * rnd(), 0.42, a, 0.1 + 0.25 * rnd(), near ? 5 : 2, near);
      } else if (kind === 3) {
        // three round leaflets on a short stem, lying open to the sky: t past 1 marks them
        for (let j = 0; j < 3; j++) {
          const b = a + j * 2.094,
            i0 = root.length / 4;
          add(0, 2, 0.4, 1, b, 0);
          add(-1, 2, 0.4, 1, b, 0.014);
          add(1, 2, 0.4, 1, b, 0.014);
          add(0, 2, 0.4, 1, b, 0.021);
          idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
        }
      } else if (kind === 4) for (let j = 0; j < 5; j++) strip(0.42 + 0.2 * rnd(), 4.2 + 2 * rnd(), a + j * 1.257, 1.4, 3);
      else {
        strip(0.95, 0.4, a, 0, 2); // (upright, so that the head knows where its stem ends)
        for (let j = 0; j < 7; j++) {
          const b = a + j * 0.898,
            i0 = root.length / 4;
          add(0, 3, 0.95, 1, b, 0);
          add(-1, 3, 0.95, 1, b, 0.012);
          add(1, 3, 0.95, 1, b, 0.012);
          idx.push(i0, i0 + 1, i0 + 2);
        }
      }
    }
    const g = new THREE.InstancedBufferGeometry(),
      set = (name, list, k) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, k));
    set(
      'position',
      root.flatMap((v, i) => (i % 4 ? [] : [root[i], 0, root[i + 1]])),
      3
    );
    set('root', root, 4);
    set('part', part, 4);
    set('lean', lean, 2);
    g.setIndex(root.length / 4 > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : idx);
    return g;
  }

  /* ---------- The material ---------- */
  const cam = { value: { x: 0, y: 0, z: 0 } };
  const VERT =
    R => `attribute vec4 root; attribute vec4 part; attribute vec2 lean; attribute vec4 place; attribute vec4 slope; attribute vec3 tint;
uniform float uTime; uniform vec3 uCamP; uniform vec4 uRing; varying vec3 vTone; varying float vUp; varying vec3 vThin;
${X.TREE_AIR_GLSL}${X.maxGround.NOISE_GLSL}${X.NATURAL_GLSL}`;
  // place: x, y, z of the tile's middle, a quarter turn 0..3; slope: how the ground falls (dy/dx, dy/dz), 1 lawn .. 0 wild .. -1 tall grass, how green
  const MOVE = () => `
  float turn = place.w, tile = uRing.x;
  vec2 at = turn < 0.5 ? root.xy : turn < 1.5 ? vec2(root.y, -root.x) : turn < 2.5 ? -root.xy : vec2(-root.y, root.x), ln = turn < 0.5 ? lean : turn < 1.5 ? vec2(lean.y, -lean.x) : turn < 2.5 ? -lean : vec2(-lean.y, lean.x);
  at *= tile; vec3 foot = vec3(place.x + at.x, place.y + dot(at, slope.xy) - 0.012, place.z + at.y);
  float kind = root.w, r = root.z, t = part.y, d = distance(foot, uCamP);
  float in_ = uRing.y > 0.0 ? smoothstep(uRing.y, uRing.y * 1.22, d) : 1.0, out_ = 1.0 - smoothstep(uRing.z * 0.72, uRing.z, d);
  float here = clamp((min(in_, out_) * 1.25 - r) * 5.0, 0.0, 1.0); // blades come and go one by one
  float tuft = swVn(foot.xz * 3.1), wide_ = swVn(foot.xz * 0.23), patch_ = swVn(foot.xz * 0.61 + 9.0);
  float wild = mix(${TALL[0].toFixed(2)}, ${TALL[1].toFixed(2)}, smoothstep(0.1, 0.95, wide_ * 0.62 + patch_ * 0.4)) * (0.6 + 0.65 * tuft);
  float lawn = max(slope.z, 0.0), tall = mix(wild * (1.0 - 0.8 * min(slope.z, 0.0)), ${LAWN.toFixed(3)} * (0.7 + 0.6 * tuft), lawn);
  if (lawn > 0.5 && (kind == 1.0 || kind == 5.0)) here = 0.0;
  if (lawn > 0.5 && kind == 2.0) here *= step(0.62, fract(r * 91.0));
  if (kind > 2.5 && patch_ + 0.25 * r < (kind < 3.5 ? 0.62 : 0.5)) here = 0.0; // clover and weeds keep together
  here *= step(0.35 + 0.3 * swVn(foot.xz * 1.7), slope.w);
  tall *= part.z * here;
  // the wind bends it and runs over it in ripples; a thermal ruffles it (tree-air.js)
  vec2 pull, push = swPush(foot.xz) * uWind, up_ = swLift(foot.xz, pull);
  float ripple = sin(uTime * 2.6 + swUpwind(foot.xz) * 0.9 + 3.0 * tuft) * 0.5 + 0.5, ruffle = 0.006 + 0.07 * length(push) + 0.1 * up_.y;
  vec2 wind = push * (0.24 + 0.2 * ripple) * (1.0 - 0.6 * lawn) + ruffle * vec2(sin(uTime * 4.1 + r * 40.0), cos(uTime * 3.6 + r * 60.0)) * (1.0 - lawn);
  vec3 transformed = foot, across = dot(ln, ln) < 1e-8 ? vec3(1.0, 0.0, 0.0) : vec3(-ln.y, 0.0, ln.x) / length(ln), thin = across;
  float px = d * 0.00115; // m: about one pixel there
  if (t < 1.5) { // a blade arches over
    vec2 l = (ln * (0.4 + 0.75 * t) + wind * t) * t * tall; transformed.xz += l; transformed.y += tall * t * (1.0 - 0.32 * dot(ln + wind, ln + wind) * t);
    float w = uRing.w * part.w * (kind == 1.0 ? (t > 0.74 ? 2.5 - 1.2 * smoothstep(0.84, 1.0, t) : 0.8) : 1.0 - 0.55 * t * t);
    transformed += across * part.x * max(w, px * 0.42) * step(0.001, here);
  } else { // a leaflet or a petal, flat on top of its stem
    float s = here * (t > 2.5 ? 1.0 : 1.0 + 0.4 * r); vec2 o = ln * s + across.xz * part.x * 0.011 * s;
    if (t < 2.5) transformed += vec3(o.x + wind.x * 0.3 * tall, tall + 0.004 * r - 0.15 * length(o), o.y + wind.y * 0.3 * tall);
    else transformed += vec3(o.x + wind.x * tall, tall * (1.0 - 0.32 * dot(wind, wind)) + 0.35 * length(o) + 0.6 * dot(o, cos(r * vec2(31.0, 57.0))), o.y + wind.y * tall); // (cupped, and nodding some way)
  }
  float mid = swSoft(foot.xz / 43.0), dry = clamp(0.62 * mid + 0.5 * swSoft(foot.xz / 290.0 + 9.0) - 0.18, 0.0, 1.0);
  vec3 tone = swNatural(tint, swGreen(tint), clamp(dry + 0.28 * (r - 0.5) + 0.22 * (tuft - 0.5), 0.0, 1.0)) * (0.82 + 0.36 * mid) * (0.86 + 0.42 * fract(r * 13.7));
  float along = min(t, 1.0);
  tone *= mix(vec3(1.0), vec3(1.16, 1.06, 0.8), along * along); // tips turn a little yellow
  if (kind == 1.0) tone = mix(tone, vec3(0.25, 0.185, 0.1) * (0.6 + 0.6 * fract(r * 7.3)), smoothstep(0.25, 0.8, t));
  else if (kind == 2.0) tone = mix(vec3(0.3, 0.24, 0.135) * (0.55 + 0.6 * fract(r * 7.3)), tone, 0.45 * lawn);
  else if (kind == 3.0) tone *= vec3(0.72, 0.98, 0.8);
  else if (kind == 4.0) tone *= vec3(0.7, 0.86, 0.7);
  else if (kind == 5.0 && t > 1.5) tone = dot(lean, lean) < 1e-8 ? vec3(0.3, 0.19, 0.03) : fract(r * 311.0) > 0.3 ? vec3(0.4, 0.4, 0.38) : vec3(0.42, 0.29, 0.03);
  vTone = tone; vUp = t > 1.5 ? 0.9 : mix(t, 0.55 + 0.45 * t, lawn * 0.8); vThin = across;`;
  function material(R) {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, X.treeAir.uniforms);
      sh.uniforms.uTime = X.SHARED.uTime;
      sh.uniforms.uCamP = cam;
      sh.uniforms.uRing = { value: new THREE.Vector4(R.tile, R.from, R.to, BLADE * R.wide * 0.5) }; // its tile (m), from, to (m), half a blade (m)
      sh.vertexShader =
        VERT() +
        sh.vertexShader
          .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(-slope.x, 1.0, -slope.y));')
          .replace('#include <begin_vertex>', MOVE())
          .replace(
            '#include <lights_lambert_vertex>',
            `#include <lights_lambert_vertex>
  { vec3 L = directionalLights[0].direction, V = geometry.viewDir, H = normalize(L + V); vec3 a = normalize(mat3(viewMatrix) * across);
    float side = abs(dot(a, L)), thru = pow(max(dot(-V, L), 0.0), 3.0), nl = max(dot(geometry.normal, L), 0.0);
    // light on the blade: as much as on the ground under it, more or less by the way it is turned; light through it; a glint
    vThin = PI * directionalLights[0].color * vec3(0.5, 0.62, 0.12) * thru * vUp;
    vLightFront = PI * directionalLights[0].color * nl * mix(1.18, 0.78, side); vLightFront += PI * directionalLights[0].color * 0.35 * pow(max(1.0 - abs(dot(a, H)), 0.0), 6.0) * vUp;
    vLightBack = vLightFront; vIndirectBack = vIndirectFront; }`
          );
      sh.fragmentShader =
        'varying vec3 vTone; varying float vUp; varying vec3 vThin;\n' +
        sh.fragmentShader
          .replace('#include <shadowmask_pars_fragment>', X.SHADE2_GLSL)
          .replace('getShadowMask()', 'swShade2()')
          .replace(
            '#include <color_fragment>', // (at a thin blade's rim the values from its corners overshoot)
            'float swUp = clamp(vUp, 0.0, 1.0), swFoot = mix(0.34, 1.12, swUp); diffuseColor.rgb = max(vTone, 0.0);'
          )
          .replace('( gl_FrontFacing ) ? vIndirectFront : vIndirectBack', 'max(vIndirectFront, 0.0) * mix(0.3, 1.05, swUp)')
          .replace('( gl_FrontFacing ) ? vLightFront : vLightBack', 'max(vLightFront * swFoot + vThin, 0.0)');
      X.quickDepth(sh);
    };
    X.own(m, 'sw-maxgrass');
    return X.cornerAir(SW.cloudShade.add(m));
  }

  /* ---------- What lies on the ground ----------
     Roads, the ramp and other sheets are drawn over the ground, a little higher: no blade may stand through them. Every cell (1 m) under such
     a sheet is noted, once for each world. */
  let sheets = null,
    of = null; // the world they were noted in
  const cell = (x, z) => Math.floor(x) * 131072 + Math.floor(z);
  function noteSheets() {
    sheets = new Set();
    of = E.world;
    const a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      c = new THREE.Vector3(),
      n = new THREE.Vector3(),
      e = new THREE.Vector3();
    E.worldGroup.updateMatrixWorld(true);
    E.worldGroup.traverse(o => {
      const m = o.material;
      if (!o.isMesh || o.isInstancedMesh || !m || Array.isArray(m) || !m.polygonOffset || m.transparent)
        if (!(o.isMesh && m && m.side === THREE.DoubleSide && !m.vertexColors && !m.transparent && !o.isInstancedMesh)) return;
      const g = o.geometry,
        p = g.attributes.position,
        ix = g.index;
      const count = ix ? ix.count : p.count;
      if (count > 60000) return;
      for (let i = 0; i < count; i += 3) {
        [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(o.matrixWorld));
        n.crossVectors(e.subVectors(b, a), c.clone().sub(a));
        if (Math.abs(n.y) < 0.5 * n.length() || Math.abs(a.y - E.groundAt(a.x, a.z)) > 2.5) continue;
        const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
        if (!area) continue;
        for (let x = Math.floor(Math.min(a.x, b.x, c.x)); x <= Math.max(a.x, b.x, c.x); x++)
          for (let z = Math.floor(Math.min(a.z, b.z, c.z)); z <= Math.max(a.z, b.z, c.z); z++) {
            const u = ((x + 0.5 - a.x) * (c.z - a.z) - (c.x - a.x) * (z + 0.5 - a.z)) / area,
              v = ((b.x - a.x) * (z + 0.5 - a.z) - (x + 0.5 - a.x) * (b.z - a.z)) / area;
            if (u > -0.02 && v > -0.02 && u + v < 1.02) sheets.add(cell(x, z));
          }
      }
    });
  }

  /* ---------- Tiles ---------- */
  let rings = null,
    group = null;
  const MOST = [420, 900, 900], // tiles of a ring at most
    col = [0, 0, 0],
    // The ground's colour at a place, between the four nearest points of the near grid
    tintAt = (x, z, out) => {
      const G = E.siteParts().near;
      if (!G || !G.cols) return E.nearColor(x, z, out);
      const u = (x - G.x0) / G.sx,
        v = (z - G.z0) / G.sz,
        i = Math.floor(u),
        j = Math.floor(v);
      if (i < 0 || j < 0 || i >= G.gx || j >= G.gz) return null;
      const w = G.gx + 1,
        a = (j * w + i) * 3,
        fu = u - i,
        fv = v - j,
        C = G.cols;
      for (let q = 0; q < 3; q++)
        out[q] = (C[a + q] * (1 - fu) + C[a + 3 + q] * fu) * (1 - fv) + (C[a + w * 3 + q] * (1 - fu) + C[a + w * 3 + 3 + q] * fu) * fv;
      return out;
    };
  function green(c) {
    const s = SW.util.smooth;
    // (as swGreen in surface.js and swStraw in max-ground.js)
    const fresh = s(0.08, 0.42, (c[1] - c[0]) / Math.max(c[1], 0.001)) * s(0, 0.3, (c[1] - c[2]) / Math.max(c[1], 0.001)),
      straw = s(0.42, 0.6, 1 - c[2] / Math.max(Math.min(c[0], c[1]), 0.001)) * (1 - s(1.12, 1.3, c[0] / Math.max(c[1], 0.001)));
    return Math.max(fresh, straw);
  }
  function makeTile(R, i, j) {
    const s = R.tile,
      x = (i + 0.5) * s,
      z = (j + 0.5) * s,
      W = E.world;
    if (!tintAt(x, z, col)) return null;
    let g = green(col);
    if (g < 0.3) return null;
    // a sheet under any part of it: smaller tiles leave out more exactly
    const step = Math.max(1, s / 3);
    let covered = 0,
      all = 0;
    for (let a = -s / 2 + 0.01; a <= s / 2; a += step)
      for (let b = -s / 2 + 0.01; b <= s / 2; b += step) {
        all++;
        if (sheets.has(cell(x + a, z + b))) covered++;
      }
    if (covered > (R.from > 30 ? all * 0.4 : 0)) return null;
    const h = s / 2,
      y = E.groundAt(x, z),
      e = E.groundAt(x + h, z),
      w = E.groundAt(x - h, z),
      n = E.groundAt(x, z - h),
      u = E.groundAt(x, z + h),
      sx = (e - w) / s,
      sz = (u - n) / s;
    if (Math.hypot(sx, sz) > 0.75) return null;
    if (W.standTop && W.standTop(x, z) > -1e8) return null;
    if (W.bareGround && W.bareGround(x, z)) return null; // (gravel, dirt, turf mats)
    const rough = Math.abs(e + w - 2 * y) + Math.abs(u + n - 2 * y);
    return {
      x,
      y: y - Math.min(0.2, rough * 0.25),
      z,
      sx,
      sz,
      lawn: W.noGrass && W.noGrass(x, z) ? 1 : W.tallGrass ? -W.tallGrass(x, z) : 0,
      green: g,
      col: [col[0], col[1], col[2]],
      turn: (i * 7 + j * 13) & 3
    };
  }
  const ball = new THREE.Sphere(),
    frustum = new THREE.Frustum(),
    pv = new THREE.Matrix4();
  function make() {
    if (group && group.parent) group.parent.remove(group);
    if (!rings) {
      rings = RINGS.map((R, i) => {
        const g = shape(R, 500 + i),
          put = (name, k) => {
            const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST[i] * k), k).setUsage(THREE.DynamicDrawUsage);
            g.setAttribute(name, a);
            return a;
          };
        const mesh = new THREE.Mesh(g, material(R));
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        mesh.renderOrder = -2 + i * 0.1;
        return { R, mesh, place: put('place', 4), slope: put('slope', 4), tint: put('tint', 3), tiles: new Map(), most: MOST[i] };
      });
      group = new THREE.Group();
      for (const r of rings) group.add(r.mesh);
    }
    for (const r of rings) r.tiles.clear();
    if (of !== E.world) noteSheets();
    E.scene.add(group);
    group.visible = true;
  }
  function update() {
    if (!group) return;
    const c = E.camera.matrixWorld.elements,
      x = c[12],
      y = c[13],
      z = c[14];
    Object.assign(cam.value, { x, y, z });
    const up = y - E.groundAt(x, z);
    const warm = X.maxWarm.on();
    group.visible = up < HIGH || warm;
    if (!group.visible) return;
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(E.camera.projectionMatrix, E.camera.matrixWorldInverse));
    for (const r of rings) {
      const { R, tiles } = r,
        s = R.tile,
        reach = Math.sqrt(Math.max(0, R.to * R.to - up * up)),
        i0 = Math.floor((x - reach) / s),
        i1 = Math.floor((x + reach) / s),
        j0 = Math.floor((z - reach) / s),
        j1 = Math.floor((z + reach) / s),
        inner = R.from - s * 0.75;
      let n = 0;
      if (tiles.size > 12000) tiles.clear();
      if (reach > 0)
        for (let i = i0; i <= i1; i++)
          for (let j = j0; j <= j1; j++) {
            const dx = (i + 0.5) * s - x,
              dz = (j + 0.5) * s - z,
              d2 = dx * dx + dz * dz;
            if (d2 > (reach + s * 0.7) * (reach + s * 0.7) || (inner > 0 && d2 + up * up < inner * inner)) continue;
            const key = i * 65536 + j;
            let t = tiles.get(key);
            if (t === undefined) tiles.set(key, (t = makeTile(R, i, j)));
            if (!t) continue;
            ball.center.set(t.x, t.y + 0.3, t.z);
            ball.radius = s * 0.72 + 0.5;
            if (n >= r.most || !frustum.intersectsSphere(ball)) continue;
            r.place.setXYZW(n, t.x, t.y, t.z, t.turn);
            r.slope.setXYZW(n, t.sx, t.sz, t.lawn, t.green);
            r.tint.setXYZ(n++, t.col[0], t.col[1], t.col[2]);
          }
      if (!n && warm) r.place.setXYZW(n++, x, -1e5, z, 0); // (one tile far under the ground: max-build.js, X.maxWarm)
      r.mesh.geometry.instanceCount = n;
      r.mesh.visible = n > 0;
      if (!n) continue;
      for (const [a, k] of [
        [r.place, 4],
        [r.slope, 4],
        [r.tint, 3]
      ]) {
        a.updateRange.count = n * k;
        a.needsUpdate = true;
      }
    }
  }
  function hide() {
    if (group && group.parent) group.parent.remove(group);
  }
  // Is a road, the ramp or another sheet over the ground at a place
  function paved(x, z) {
    if (!sheets || of !== E.world) noteSheets();
    return sheets.has(cell(x, z));
  }
  X.maxGrass = { make, update, hide, paved, rings: () => rings };
})();
