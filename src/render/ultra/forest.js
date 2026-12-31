/* Ultra graphics: trees made of leaves.
   Two kinds of forest, both where the game already has one, so what you can hit has not moved:
     - single trees: the engine's own list (E.treeList: place, size, colour). Hardwoods and pines take the place of its cones.
     - the solid woods: the game draws them as one sheet of treetops (world/canopy.js). Round the camera (REACH) a treetop now stands on every
       few metres of that sheet, its top at the sheet's height, and the sheet itself sinks into the shade below them. Farther out the sheet
       shows, with a picture of treetops on it (canopyMaterial); past ~3 km the ground itself does (ground.js). All three have the same
       colour, so that nothing shows where one takes over. REACH counts the height too: from higher up than that no single treetop is
       drawn, only the picture.

   A tree is a trunk, a dark core, and "cards": small flat pictures of leaf sprays set all through the crown, lit as if the crown were round. Three
   levels of detail with fewer, larger cards. All cards of a kind are drawn by one material (leafMaterial).
   Trees stand in square patches. stream() builds the patches round the camera a few ms a frame and keeps them for when you come back.

   To change: PALETTE (leaf colours), REACH and LOD (how far the detail goes, m), SPACING (m between treetops of the solid woods).
   The player's TREE DISTANCE (render/gfx-options.js) sets picked, the share of REACH in use; frame() sees a change and plants the woods anew. On Max the
   reach then follows how high you are over the woods (follow: LOW, HIGH, UP).
   Uses: render/ultra/core.js, tree-air.js (how the leaves move), textures.js, country.js and country-yards.js (Max), world/engine-world.js, world/canopy.js (world.canopyTop, SW.canopyStyle),
     render/cloud-shade.js, render/gfx-options.js, util/util.js, THREE.
   Used by: render/ultra/ground.js (stream), farshade.js (eachCaster), world/canopy.js (canopyMaterial).
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    { makeRand, hash, vnoise, smooth, lerp, clamp } = SW.util,
    V3 = THREE.Vector3;
  const REACH = 640, // m, with TREE DISTANCE on Normal
    reach = { value: REACH }, // m, now (follow): one value for every material that needs it
    LOD = [80, 270], // m: full detail within the first, middle within the second
    SINGLE = 6500, // m: how far the trees out in the open are drawn, with TREE DISTANCE on Normal
    SPACING = 7.4, // m
    PATCH = 124, // m
    LOW = 1.6, // Max: times the reach picked, near the woods
    HIGH = 0.85, // and high over them
    UP = [80, 400], // m over the woods: up to where LOW holds, and from where HIGH does
    STEP = 2, // m a picture: how fast the reach may change
    AHEAD = 100, // m: Max, patches are made this far outside the reach, so that they are there when it comes
    THIN = 750, // m: Max, fewer leaves on each tree past this
    COARSE = 3, // patches a side of a far patch
    WOODS = 0.185; // how bright the picture of the treetops is: as the single treetops look from above
  // Sunlit leaf colours (linear light): hardwoods from dark oak to yellow-green poplar, then pine.
  const PALETTE = [
      [0.045, 0.07, 0.025],
      [0.056, 0.084, 0.028],
      [0.072, 0.096, 0.032],
      [0.05, 0.078, 0.034],
      [0.088, 0.1, 0.036]
    ],
    PINE = [0.034, 0.055, 0.03];
  let picked = REACH, // m: the reach by TREE DISTANCE, whatever your height
    fresh = true; // the woods or the place are new: take the right reach at once
  const cam = { value: { x: 0, y: 0, z: 0 } }; // the camera's place, for materials that three.js does not tell it

  /* ---------- Shapes ---------- */
  const FREE = -1, // uv.x of parts with no leaf picture: the dark core
    BARK = -2;
  function builder() {
    const pos = [],
      nor = [],
      uv = [],
      idx = [],
      aux = [], // r: how much sky it sees, g: how much the wind moves it, b: random
      B = {
        // One card: a square of half size h round c, facing f, lit as if its surface faced n
        card(c, f, n, h, cell, ao, sway, rnd, turn) {
          const u = new V3(f.z + 0.001, 0.0, -f.x).normalize(),
            v = new V3().crossVectors(f, u).normalize(),
            cu = Math.cos(turn),
            su = Math.sin(turn),
            a = u.clone().multiplyScalar(cu).addScaledVector(v, su),
            b = v.clone().multiplyScalar(cu).addScaledVector(u, -su),
            x0 = (cell % 2) * 0.5,
            y0 = cell > 1 ? 0 : 0.5;
          const at = pos.length / 3;
          idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
          for (const [i, j] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1]
          ]) {
            pos.push(c.x + (a.x * i + b.x * j) * h, c.y + (a.y * i + b.y * j) * h, c.z + (a.z * i + b.z * j) * h);
            const m = new V3(n.x + (a.x * i + b.x * j) * 0.3, n.y + (a.y * i + b.y * j) * 0.3, n.z + (a.z * i + b.z * j) * 0.3).normalize();
            nor.push(m.x, m.y, m.z);
            uv.push(x0 + (i * 0.5 + 0.5) * 0.5, y0 + (j * 0.5 + 0.5) * 0.5);
            aux.push(ao, sway, rnd);
          }
        },
        solid(g, kind, ao) {
          const at = pos.length / 3,
            p = g.attributes.position,
            m = g.attributes.normal;
          if (g.index) for (const i of g.index.array) idx.push(at + i);
          for (let i = 0; i < p.count; i++) {
            if (!g.index) idx.push(at + i);
            pos.push(p.getX(i), p.getY(i), p.getZ(i));
            nor.push(m.getX(i), m.getY(i), m.getZ(i));
            uv.push(kind, 0);
            aux.push(ao, 0, 0.5);
          }
        },
        done() {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
          g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
          g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
          g.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 3));
          g.setIndex(idx);
          return g;
        }
      };
    return B;
  }
  const tube = (r0, r1, y0, y1, sides) => new THREE.CylinderGeometry(r1, r0, y1 - y0, sides, 1, true).translate(0, (y0 + y1) / 2, 0);
  function limb(a, b, r0, r1, sides) {
    const d = new V3().subVectors(b, a),
      g = new THREE.CylinderGeometry(r1, r0, d.length(), sides, 1, true);
    g.applyMatrix4(
      new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()))
    );
    return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  }
  /* A hardwood, in the engine's tree size: 17 m tall and 3.1 m wide each way at scale 1. The crown is a few round masses on limbs round a
     middle one. cards, h: how many leaf cards and their half size. */
  function crown(rnd) {
    const masses = [{ c: new V3(0, 12, 0), r: new V3(2.5, 4.2, 2.5) }],
      N = 6;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * 6.283 + rnd() * 0.7,
        d = 1.5 + rnd() * 0.7;
      masses.push({
        c: new V3(Math.cos(a) * d, 7.2 + rnd() * 4.6, Math.sin(a) * d),
        r: new V3(1.75 + rnd() * 0.6, 2.2 + rnd() * 0.9, 1.75 + rnd() * 0.6)
      });
    }
    return masses;
  }
  // The crown as plain solid lumps with its trunk: what a tree a little way off casts its shadow with (see-through cards cost many times more)
  function lumps(seed) {
    const B = builder();
    for (const m of crown(makeRand(seed)))
      B.solid(new THREE.IcosahedronGeometry(1, 0).scale(m.r.x, m.r.y, m.r.z).translate(m.c.x, m.c.y, m.c.z), FREE, 1);
    B.solid(tube(0.36, 0.2, 0, 9, 4), BARK, 1);
    return B.done();
  }
  function hardwood(seed, cards, h, lod) {
    const rnd = makeRand(seed),
      B = builder(),
      mid = new V3(0, 10.6, 0),
      masses = crown(rnd);
    if (lod < 2) {
      B.solid(tube(0.36, 0.2, 0, 9, lod ? 5 : 8), BARK, 0.7);
      if (!lod) for (const m of masses.slice(1)) B.solid(limb(new V3(0, 4 + rnd() * 2.5, 0), m.c, 0.15, 0.05, 5), BARK, 0.6);
    }
    const core = new THREE.IcosahedronGeometry(1, lod ? 0 : 1);
    B.solid(core.clone().scale(1.5, 3.7, 1.5).translate(0, 10.6, 0), FREE, 0.22);
    for (let i = 0; i < cards; i++) {
      const m = masses[i % masses.length],
        y = 1 - 2 * ((i + 0.5) / cards),
        a = i * 2.39996 + rnd(),
        q = Math.sqrt(1 - y * y),
        n = new V3(Math.cos(a) * q, y, Math.sin(a) * q),
        k = 0.72 + 0.34 * rnd(),
        c = new V3(m.c.x + n.x * m.r.x * k, m.c.y + n.y * m.r.y * k, m.c.z + n.z * m.r.z * k),
        out = new V3(c.x / 3.6, (c.y - mid.y) / 6.4, c.z / 3.6),
        depth = Math.min(1, out.length()), // 0 the middle of the crown .. 1 its outside
        light = new V3(out.x, out.y * 0.8 + 0.18, out.z).normalize().multiplyScalar(0.62).addScaledVector(n, 0.38).normalize(),
        face = n
          .clone()
          .add(new V3(rnd() - 0.5, rnd() - 0.2, rnd() - 0.5))
          .normalize();
      B.card(
        c,
        face,
        light,
        h * (0.8 + 0.45 * rnd()),
        i % 2,
        lerp(0.3, 1, depth * depth) * lerp(0.62, 1, smooth(5, 13, c.y)),
        depth,
        rnd(),
        rnd() * 6.283
      );
    }
    return B.done();
  }
  // A pine: a tall bare trunk, and flat sprays of needles on branches that get shorter toward the top.
  function pine(seed, cards, h, lod) {
    const rnd = makeRand(seed),
      B = builder();
    if (lod < 2) B.solid(tube(0.3, 0.09, 0, 15.5, lod ? 5 : 7), BARK, 0.85);
    B.solid(new THREE.ConeGeometry(1, 1, lod ? 5 : 7, 1, true).scale(1.15, 9, 1.15).translate(0, 11.4, 0), FREE, 0.24);
    for (let i = 0; i < cards; i++) {
      const t = Math.pow((i + rnd()) / cards, 0.85), // 0 the lowest branches .. 1 the tip
        y = lerp(5.6, 16.6, t),
        R = lerp(3.1, 0.35, Math.pow(t, 1.25)) * (0.75 + 0.45 * rnd()),
        a = i * 2.39996 + rnd(),
        d = R * (0.45 + 0.55 * rnd()),
        c = new V3(Math.cos(a) * d, y + (rnd() - 0.5) * 0.7, Math.sin(a) * d),
        out = new V3(Math.cos(a), 0.5, Math.sin(a)).normalize(),
        face = new V3(Math.cos(a) * 0.55 + (rnd() - 0.5) * 0.6, 0.85, Math.sin(a) * 0.55 + (rnd() - 0.5) * 0.6).normalize();
      if (!lod && i % 3 === 0) B.solid(limb(new V3(0, y - 0.5, 0), c, 0.06, 0.02, 4), BARK, 0.55);
      B.card(
        c,
        face,
        out,
        h * lerp(1.1, 0.55, t) * (0.85 + 0.4 * rnd()),
        2 + (i % 2),
        lerp(0.42, 1, d / R) * lerp(0.7, 1, t),
        0.7 * (d / 3),
        rnd(),
        rnd() * 6.283
      );
    }
    return B.done();
  }
  const PINES = 2, // hardwood shapes 0..1, then the pine
    kinds = [], // [kind][level of detail]
    casts = new Map(); // shape -> { leafy, solid }: the ones its shadow is drawn with
  function shapes() {
    if (kinds.length) return;
    for (let i = 0; i < PINES; i++)
      kinds.push([hardwood(11 + i, 320, 0.74, 0), hardwood(11 + i, 190, 0.86, 1), hardwood(11 + i, 44, 1.6, 2)]);
    kinds.push([pine(5, 210, 0.8, 0), pine(5, 95, 1.1, 1), pine(5, 22, 1.8, 2)]);
    kinds.forEach((k, i) => {
      const c = { leafy: k[1], solid: i < PINES ? lumps(11 + i) : new THREE.ConeGeometry(2.5, 12, 7).translate(0, 11, 0) };
      for (const g of k) casts.set(g, c);
    });
  }

  /* ---------- The leaf material ----------
     Lit per corner (cheap), as if the crown were a round body: a soft step from sun to shade, plus light that shines through the leaves when
     you look toward the sun. fade: treetops shrink away one by one between 70% and 100% of their reach, so that no edge shows.
     within, below: { value: that reach in m, or 0 for trees that stand at any distance }. */
  // How the wind and the lift move them, and that leaves then show their pale undersides: tree-air.js.
  const VERT = `attribute vec3 aux; varying vec3 vAux; varying vec2 vLeaf; uniform vec3 uLeafK; uniform float uTime; uniform vec3 uCamP; uniform float uReach; uniform float uFold;
uniform vec2 uGrown;
${X.TREE_AIR_GLSL}`;
  const MOVE = `#include <begin_vertex>
  vAux = aux; vLeaf = uv;
#ifdef USE_INSTANCING
  vec3 swAt = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#else
  vec3 swAt = vec3(0.0);
#endif
  { vec4 sway = swSway(swAt.xz, position.y * uGrown.x, aux.g, aux.b); vAux.g = sway.w; sway.xyz *= uGrown.y;
#ifdef USE_INSTANCING
    sway.xyz = swTurn(instanceMatrix, sway.xyz);
#endif
    transformed += sway.xyz;
    if (uReach > 0.0) { float r = uReach * (0.7 + 0.24 * fract(sin(dot(swAt.xz, vec2(12.99, 78.23))) * 43758.5)), k = 1.0 - smoothstep(r, r + uReach * 0.06, distance(swAt, uCamP)); transformed = vec3(transformed.xz * k, transformed.y * k + uFold * (1.0 - k)).xzy; } }`;
  const CUT = `
  if (vLeaf.x > -0.5) { vec4 lf = texture2D(tLeaf, vLeaf); float lod = max(0.0, log2(length(fwidth(vLeaf)) * 724.0));
    float a = clamp((lf.a * (1.0 + 0.1 * lod) - 0.45) / max(fwidth(lf.a), 0.02) + 0.5, 0.0, 1.0); if (a < 0.25) discard; diffuseColor.a = a;
    diffuseColor.rgb = lf.rgb * 1.6; }
  else diffuseColor.rgb = vLeaf.x > -1.5 ? vec3(0.5, 0.55, 0.32) : vec3(1.0);`;
  // picture: a name in X.tex; fold: the height (m, before scaling) that a plant shrinks to at the edge of reach.
  // uGrown: 1 / its height before scaling (trees 17 m, tufts 1 m), and how far it gives way against a tree
  const uniforms = (within, picture = 'leaves', fold = 9) => ({
    ...X.treeAir.uniforms,
    uGrown: { value: { x: picture === 'leaves' ? 1 / 17 : 1, y: picture === 'leaves' ? 1 : 0.35 } },
    tLeaf: { value: X.tex[picture] },
    uTime: X.SHARED.uTime,
    uCamP: cam,
    uReach: within,
    uFold: { value: fold }
  });
  function leafMaterial(within, picture, fold) {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.alphaToCoverage = true;
    m.extensions = { derivatives: true };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, uniforms(within, picture, fold));
      sh.vertexShader =
        VERT +
        sh.vertexShader.replace('#include <begin_vertex>', MOVE).replace(
          '#include <lights_lambert_vertex>',
          `#include <lights_lambert_vertex>
#if NUM_DIR_LIGHTS > 0
  { vec3 L = directionalLights[0].direction; float nl = dot(geometry.normal, L), through = pow(max(dot(-geometry.viewDir, L), 0.0), 3.0);
    vLightFront = PI * directionalLights[0].color${picture ? '' : ' * uLeafK'} * aux.r * (clamp((nl + 0.3) / 1.3, 0.0, 1.0) + vec3(0.42, 0.48, 0.14) * (0.08 + through)); }
#endif
  vIndirectFront *= aux.r * 1.35; // (leaves pass on some of the light that falls on their other side)`
        );
      sh.fragmentShader =
        'varying vec3 vAux; varying vec2 vLeaf; uniform sampler2D tLeaf;\n' +
        X.PALE_GLSL +
        sh.fragmentShader
          // (leaves right at the camera thin out, so a tree never blinds it)
          .replace(
            '#include <map_fragment>',
            CUT +
              (picture
                ? ''
                : ' if (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) > smoothstep(0.8, 3.5, fogDepth)) discard;')
          )
          .replace(
            '#include <color_fragment>',
            `diffuseColor.rgb *= vLeaf.x > -1.5 ? vColor * (0.8 + 0.4 * vAux.b) : vec3(0.095, 0.075, 0.058);
  if (vLeaf.x > -0.5) diffuseColor.rgb = swPale(diffuseColor.rgb, vLeaf.y < 0.5 ? 0.4 * vAux.g : vAux.g); // (needles have no pale side to speak of)`
          )
          .replace('( gl_FrontFacing ) ? vIndirectFront : vIndirectBack', 'vIndirectFront')
          .replace('( gl_FrontFacing ) ? vLightFront : vLightBack', 'vLightFront');
      X.quickDepth(sh);
    };
    X.own(m, picture ? 'sw-tuft3' : 'sw-leaf3');
    return SW.cloudShade.add(m);
  }
  function leafShadow(within, solid) {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, uniforms(within));
      sh.vertexShader = VERT + sh.vertexShader.replace('#include <begin_vertex>', MOVE);
      X.quickDepth(sh);
      if (solid) return;
      sh.fragmentShader =
        'varying vec3 vAux; varying vec2 vLeaf; uniform sampler2D tLeaf;\n' +
        sh.fragmentShader.replace('#include <map_fragment>', 'if (vLeaf.x > -0.5 && texture2D(tLeaf, vLeaf).a < 0.4) discard;');
    };
    X.own(m, 'sw-leaf-shadow1' + (solid ? 's' : ''));
    return m;
  }
  let look = null, // { woods, single: { leaf, shadow } }
    plainLook = null;
  // Max has shapes and materials of its own (max-trees.js); forms(): the shapes of this level, [kind][level of detail]. mats: those of the solid
  // woods or of the single trees, which on Max have other shapes from afar
  const forms = mats => (X.max ? X.maxTrees.make(casts)[mats === look.woods ? 'woods' : 'kinds'] : kinds);
  function looks() {
    if (X.max) {
      const F = X.maxTrees.make(casts);
      look = F.looks = F.looks || F.look(reach);
      return;
    }
    look = plainLook;
    if (look) return;
    shapes();
    const both = within => ({ leaf: leafMaterial(within), shadow: leafShadow(within), solid: leafShadow(within, true) });
    look = plainLook = { woods: both(reach), single: both({ value: 0 }) };
  }

  /* ---------- Patches ---------- */
  const _m = new THREE.Matrix4(),
    _q = new THREE.Quaternion(),
    _up = new V3(0, 1, 0),
    _c = new THREE.Color();
  // One patch of trees: list of { x, y, z, s, s2, rot, col, kind }. Returns { group, ims: [{ im, kind }], x, y, z, rad }.
  function patchOf(list, mats, level, shapes = forms(mats)) {
    if (!list.length) return null;
    const mid = new V3();
    for (const t of list) mid.add(_s.set(t.x, t.y, t.z));
    mid.divideScalar(list.length);
    let rad = 0;
    for (const t of list) rad = Math.max(rad, Math.hypot(t.x - mid.x, t.y - mid.y, t.z - mid.z));
    const P = { group: new THREE.Group(), ims: [], x: mid.x, y: mid.y, z: mid.z, rad, level: -1, list };
    P.group.position.copy(mid);
    for (let k = 0; k < shapes.length; k++) {
      const L = list.filter(t => t.kind === k);
      if (!L.length) continue;
      const im = new THREE.InstancedMesh(shapes[k][level || 0], mats.leaf, L.length);
      L.forEach((t, i) => {
        _q.setFromAxisAngle(_up, t.rot);
        im.setMatrixAt(i, _m.compose(_s.set(t.x - mid.x, t.y - mid.y, t.z - mid.z), _q, _z.set(t.s, t.s2, t.s)));
        im.setColorAt(i, _c.setRGB(t.col[0], t.col[1], t.col[2]));
      });
      im.userData.mats = mats;
      im.receiveShadow = true;
      im.renderOrder = -3; // nearest things first, so that what they hide need not be shaded
      im.frustumCulled = false; // (the patch is culled as a whole: seen())
      P.group.add(im);
      P.ims.push({ im, kind: k });
    }
    return P;
  }
  const _s = new V3(),
    _z = new V3();
  const frustum = new THREE.Frustum(),
    ball = new THREE.Sphere(),
    pv = new THREE.Matrix4();
  // Where the middle detail ends (m): nearer with a shorter reach, but not farther with a longer one, which would cost more than the far trees.
  const middle = () => LOD[1] * Math.min(1, picked / REACH);
  function dress(P, dist, shown) {
    const lv = dist < LOD[0] ? 0 : dist < middle() ? 1 : X.max && dist > THIN ? 3 : 2;
    if (lv !== P.level) {
      P.level = lv;
      for (const a of P.ims) {
        const g = forms(a.im.userData.mats)[a.kind];
        a.im.geometry = g[lv] || g[2]; // (a bush has no fourth level)
        a.im.visible = lv < 2 || a.kind <= PINES; // (Max: no bushes from afar)
      }
    }
    if (X.max && shown) X.maxTrees.add(P, dist);
    const shade = dist < 105 && SW.gfx.shadowsOn; // (the shadow picture reaches about that far)
    for (const { im } of P.ims) {
      im.castShadow = shade;
      if (im.userData.n) im.count = im.userData.n;
    }
    ball.center.set(P.x, P.y + 8, P.z);
    ball.radius = P.rad + 14;
    const inView = frustum.intersectsSphere(ball);
    P.group.visible = shown && (shade || inView);
    P.group.userData.leafy = dist < 12;
    P.group.userData.shadowOnly = !inView; // (behind you, but its shadow can fall into the picture: shadowMap.render below)
  }
  function seen(P, margin) {
    ball.center.set(P.x, P.y, P.z);
    ball.radius = P.rad + margin;
    P.group.visible = frustum.intersectsSphere(ball);
  }
  X.leafy = { material: leafMaterial, patchOf, seen }; // for the grass (ground.js)
  function drop(P, parent) {
    parent.remove(P.group);
    for (const a of P.ims) a.im.dispose();
  }

  /* Patches of size m within reach m of the camera, made by build(ix, iz) -> a patch or null. each(patch, distance over the ground) dresses the
     ones in reach; update's within (m) can make that less for now, 0 = none.
     Building takes at most `ms` a frame; after a jump (a new flight) up to JUMP_MS at once. */
  const JUMP_MS = 450;
  X.stream = ({ parent, size, reach, build, each, ms, forget }) => {
    const have = new Map(),
      key = (i, j) => i * 65536 + j;
    let lx = 1e9,
      lz = 1e9;
    return {
      update(x, z, within = reach) {
        const jump = Math.hypot(x - lx, z - lz) > reach,
          t0 = performance.now(),
          want = [];
        lx = x;
        lz = z;
        for (const P of have.values()) if (P.p) P.p.group.visible = false;
        if (within <= 0) return;
        const i0 = Math.floor((x - within) / size),
          i1 = Math.floor((x + within) / size),
          j0 = Math.floor((z - within) / size),
          j1 = Math.floor((z + within) / size);
        for (let i = i0; i <= i1; i++)
          for (let j = j0; j <= j1; j++) {
            const d = Math.hypot(Math.max(i * size - x, 0, x - (i + 1) * size), Math.max(j * size - z, 0, z - (j + 1) * size));
            if (d > within) continue;
            const h = have.get(key(i, j));
            if (h) {
              if (h.p) each(h.p, d);
            } else want.push([d, i, j]);
          }
        want.sort((a, b) => a[0] - b[0]);
        for (const [d, i, j] of want) {
          if (performance.now() - t0 > (jump ? JUMP_MS : ms)) break;
          const p = build(i, j);
          have.set(key(i, j), { p, i, j });
          if (p) {
            parent.add(p.group);
            each(p, d);
          }
        }
        if (have.size > forget)
          for (const [k, h] of have)
            if (Math.hypot((h.i + 0.5) * size - x, (h.j + 0.5) * size - z) > reach * 1.6) {
              if (h.p) drop(h.p, parent);
              have.delete(k);
            }
      },
      all(f) {
        for (const h of have.values()) if (h.p) f(h.p);
      },
      clear() {
        for (const h of have.values()) if (h.p) drop(h.p, parent);
        have.clear();
        lx = 1e9;
      }
    };
  };

  const shadeOf = (col, k, r) => [col[0] * k * (0.94 + 0.12 * r), col[1] * k, col[2] * k];
  // What grows at a place: stands of pine among the hardwoods, and a colour from the palette that changes from stand to stand and tree to tree.
  function species(x, z, r1, r2) {
    const pineK = smooth(0.12, 0.5, vnoise(x * 0.006 + 11, z * 0.006 - 4)) * 0.7 + 0.1;
    if (r1 < pineK) return { kind: PINES, col: shadeOf(PINE, 0.85 + 0.35 * r2, r1) };
    const stand = vnoise(x * 0.011 + 7, z * 0.011) * 0.5 + 0.5,
      c = PALETTE[Math.min(PALETTE.length - 1, Math.floor((stand * 0.6 + r2 * 0.4) * PALETTE.length))];
    return { kind: Math.floor(r2 * 7.99) % PINES, col: shadeOf(c, 0.82 + (0.4 * (r1 - pineK)) / (1 - pineK), r2) };
  }

  let group = null,
    woods = null,
    far = [], // far patches of single trees: { p, fine: [patch] }
    sheetOn = true;
  function build() {
    picked = wanted();
    reach.value = picked * (X.max ? LOW : 1);
    fresh = true;
    if (group && group.parent) group.parent.remove(group);
    group = new THREE.Group();
    E.scene.add(group);
    if (woods) woods.clear();
    woods = null;
    for (const f of far) for (const p of [f.p, ...f.fine]) drop(p, group);
    far = [];
    const world = E.world;
    if (world.canopyTop)
      woods = X.stream({
        parent: group,
        size: PATCH,
        reach: reach.value,
        ms: 3,
        forget: Math.round(260 * Math.max(1, (reach.value / REACH) ** 2)), // patches: more than there are within reach
        each(p, d) {
          const far = Math.hypot(d, Math.max(0, cam.value.y - p.y - 20)); // (20 m: about the treetops)
          dress(p, far, far < reach.value);
        },
        build(pi, pj) {
          const out = [],
            n = Math.round(PATCH / SPACING),
            st = PATCH / n;
          for (let a = 0; a < n; a++)
            for (let b = 0; b < n; b++) {
              const i = pi * n + a,
                j = pj * n + b,
                r1 = hash(i, j),
                r2 = hash(j + 77, i - 31),
                r3 = hash(i - 911, j + 5),
                x = (i + 0.15 + 0.7 * r1) * st,
                z = (j + 0.15 + 0.7 * r2) * st,
                top = world.canopyTop(x, z);
              if (top < -1e8) continue;
              if (X.max && X.countryYards.inHouse(x, z, 2)) continue; // (country-yards.js: no trunk stands inside a house)
              const ground = E.footH(x, z),
                H = Math.max(3, top + 1.1 - ground + (r3 - 0.5) * 2.2);
              if (top - ground < 1.2) continue;
              const kind = species(x, z, hash(i + 3, j - 8), r3),
                tall = Math.max(H, 9), // (a steep slope: the trunk goes into the ground)
                s = (kind.kind === PINES ? 1.15 : 1.35) * (0.85 + 0.4 * r2) * Math.min(1, H / 8);
              out.push({ x, y: ground + H - tall, z, s, s2: tall / 17, rot: r1 * 6.283, ...kind });
            }
          return patchOf(X.max ? X.maxTrees.under(out, (x, z) => world.canopyTop(x, z) < -1e8) : out, look.woods);
        }
      });
    // single trees: far patches of all of them, each with its near patches
    const by = new Map();
    for (const t of X.max ? E.treeList().concat(X.maxTrees.ledges()) : E.treeList()) {
      const i = Math.floor(t.x / (PATCH * COARSE)),
        j = Math.floor(t.z / (PATCH * COARSE)),
        k = i + ',' + j;
      if (!by.has(k)) by.set(k, []);
      if (t.kind) {
        by.get(k).push(t); // (a bush: max-trees.js)
        continue;
      }
      const r1 = hash(Math.round(t.x * 7), Math.round(t.z * 7)),
        r2 = hash(Math.round(t.z * 5) + 9, Math.round(t.x * 5)),
        sp = species(t.x, t.z, t.wood ? (t.wood === 'pine' ? 0 : 1) : r1, r2), // (t.wood: the world says which it is, 'oak' or 'pine')
        lit = Math.min(1, t.col.g); // (the engine darkens trees that stand in the mountain's shadow)
      by.get(k).push({
        x: t.x,
        y: t.y,
        z: t.z,
        s: t.s * (sp.kind === PINES ? 1.1 : 1.3),
        s2: t.s2,
        rot: t.rot,
        kind: sp.kind,
        col: sp.col.map(v => v * lit)
      });
    }
    for (const list of by.values()) {
      const f = { p: patchOf(list, look.single, 2), fine: [], list };
      f.p.level = 2;
      for (const a of f.p.ims) a.im.visible = a.kind <= PINES;
      group.add(f.p.group);
      far.push(f);
    }
  }
  function split(f) {
    const by = new Map();
    for (const t of f.list) {
      const k = Math.floor(t.x / PATCH) + ',' + Math.floor(t.z / PATCH);
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(t);
    }
    for (const l of by.values()) {
      const p = patchOf(X.max ? X.maxTrees.under(l) : l, look.single);
      group.add(p.group);
      f.fine.push(p);
    }
  }

  /* ---------- The sheet of treetops ----------
     Its own colours (stands of different trees), with the treetop picture: slopes for the light, height for the shade between the crowns. */
  let sheet = null;
  X.canopyMaterial = () => {
    if (!X.on) return null;
    if (sheet) return sheet;
    const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 4, specular: new THREE.Color(0x050604) });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { tCanopy: { value: X.tex.canopy }, uCamP: cam, uReach: reach });
      sh.vertexShader =
        'varying vec3 vGPos; uniform vec3 uCamP; uniform float uReach;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
  vGPos = (modelMatrix * vec4(transformed, 1.0)).xyz; transformed.y -= mix(45.0, 15.0, smoothstep(5.0, 30.0, uCamP.y - vGPos.y)${X.max ? ' * smoothstep(100.0, 150.0, distance(vGPos, uCamP))' : ''}) * (1.0 - smoothstep(uReach * 0.7, uReach * 0.93, distance(vGPos, uCamP)));`
        );
      sh.fragmentShader =
        'varying vec3 vGPos; uniform sampler2D tCanopy; uniform float uReach;\n' +
        X.CANOPY_GLSL +
        sh.fragmentShader
          .replace(
            '#include <color_fragment>',
            X.max
              ? 'float swNear = 1.0 - smoothstep(uReach * 0.7, uReach * 0.9, distance(vGPos, cameraPosition));'
              : `vec4 swC = swTops(vGPos.xz, dFdx(vGPos.xz), dFdy(vGPos.xz)); float swNear = 1.0 - smoothstep(uReach * 0.7, uReach * 0.9, distance(vGPos, cameraPosition));
  diffuseColor.rgb = swLeafy(vColor, swC, vGPos.xz) * mix(1.0, 0.16, swNear);`
          )
          .replace(
            '#include <normal_fragment_maps>',
            X.max ? '' : 'normal = normalize(normal + mat3(viewMatrix) * vec3(-swC.r * 0.6, 0.75, -swC.g * 0.6));'
          );
      if (X.max) X.country.sheet(sh); // (Max: the same picture of the country as the far ground)
      X.quickDepth(sh);
    };
    m.extensions = { derivatives: true };
    X.own(m, 'sw-canopy2');
    return (sheet = SW.cloudShade.add(m));
  };
  /* The woods from above, for the sheet and the far ground. From high up any picture that is laid out in a grid shows as a weave, so nothing here
     repeats:
     swSoft: soft patches, 0..1, about 1 across, worked out from the place itself.
     swTops: slope (rg), height (b) and tree number (a) of the treetops at a place p (m; px, py: its change from pixel to pixel). The picture is
       cut into triangles of about 60 m, each with a piece of it from somewhere else, turned another way; the higher treetop wins at the seams.
     swLeafy: the colour of woods, from the world's own colour c for them. */
  X.CANOPY_GLSL = `
float swH1(vec2 i) { vec3 q = fract(i.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float swVn(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(swH1(i), swH1(i + vec2(1.0, 0.0)), f.x), mix(swH1(i + vec2(0.0, 1.0)), swH1(i + 1.0), f.x), f.y); }
float swSoft(vec2 p) { return smoothstep(0.18, 0.82, 0.55 * swVn(p) + 0.3 * swVn(mat2(0.8, 0.6, -0.6, 0.8) * p * 2.17 + 31.7) + 0.15 * swVn(mat2(0.28, 0.96, -0.96, 0.28) * p * 4.6 + 7.3)); }
vec4 swPiece(vec2 q, vec2 c, vec2 dx, vec2 dy) { float a = swH1(c) * 6.2832, k = cos(a), s = sin(a); mat2 R = mat2(k, s, -s, k);
  vec4 t = textureGrad(tCanopy, R * q + vec2(swH1(c + 17.3), swH1(c + 41.9)), R * dx, R * dy); t.rg = (t.rg * 2.0 - 1.0) * R; return t; }
vec4 swTops(vec2 p, vec2 px, vec2 py) {
  vec2 q = p / 108.0, dx = px / 108.0, dy = py / 108.0, g = vec2(q.x - 0.57735 * q.y, 1.1547 * q.y) * 1.8, i = floor(g), f = g - i, a, b, c;
  float z = 1.0 - f.x - f.y; vec3 w;
  if (z > 0.0) { w = vec3(z, f.y, f.x); a = i; b = i + vec2(0.0, 1.0); c = i + vec2(1.0, 0.0); }
  else { w = vec3(-z, 1.0 - f.y, 1.0 - f.x); a = i + 1.0; b = i + vec2(1.0, 0.0); c = i + vec2(0.0, 1.0); }
  w = max(w - 0.1, 0.0);
  vec4 sum = vec4(0.0), t; float n = 0.0, k;
  if (w.x > 0.0) { t = swPiece(q, a, dx, dy); k = w.x * (0.35 + t.b); k *= k; k *= k; k *= k; sum += t * k; n += k; }
  if (w.y > 0.0) { t = swPiece(q, b, dx, dy); k = w.y * (0.35 + t.b); k *= k; k *= k; k *= k; sum += t * k; n += k; }
  if (w.z > 0.0) { t = swPiece(q, c, dx, dy); k = w.z * (0.35 + t.b); k *= k; k *= k; k *= k; sum += t * k; n += k; }
  return sum / max(n, 1e-12); }
vec3 swLeafy(vec3 c, vec4 t, vec2 p) { float l = dot(c, vec3(0.25, 0.65, 0.1)); vec3 g = mix(c, l * vec3(0.72, 1.2, 0.46), 0.88) * ${WOODS.toFixed(3)};
  g *= mix(vec3(0.8, 0.86, 0.95), vec3(1.22, 1.13, 1.0), swSoft(p / 620.0)) * (0.84 + 0.32 * swSoft(p.yx / 170.0)); // stands of other trees
  g *= mix(vec3(0.5, 0.62, 0.78), vec3(1.75, 1.42, 1.02), t.a * t.a * 0.6 + t.a * 0.35); return g * (0.22 + 1.15 * smoothstep(0.0, 0.8, t.b)); }
`;

  // The shadow picture draws simpler shapes: leafy ones with fewer cards in the patches you are in, solid lumps past them. Hooked in once, when
  // Ultra is first switched on (there is no renderer before the first world: E.renderer).
  let drawShadows = null;
  function hookShadows() {
    if (drawShadows) return;
    const shadowMap = E.renderer.shadowMap;
    drawShadows = X.drawShadows = shadowMap.render; // (three.js's own pass, also for sunlight.js)
    shadowMap.render = shadowsWithTrees;
  }
  function shadowsWithTrees(...a) {
    if (!SW.gfx.shadowsOn) return; // (SHADOWS switched off: nothing to draw)
    const back = [];
    if (X.on && group)
      group.traverseVisible(o => {
        if (!o.isInstancedMesh || !o.castShadow) return;
        if (!o.userData.n) o.userData.n = o.count;
        back.push(o, o.geometry);
        const c = casts.get(o.geometry),
          leafy = o.parent.userData.leafy;
        if (c) o.geometry = leafy ? c.leafy : c.solid;
        if (c) o.customDepthMaterial = leafy ? o.userData.mats.shadow : o.userData.mats.solid;
        o.count = o.userData.n;
      });
    drawShadows.apply(this, a);
    for (let i = 0; i < back.length; i += 2) {
      back[i].geometry = back[i + 1];
      if (back[i].parent.userData.shadowOnly) back[i].count = 0; // nothing of it in the picture itself
    }
  }

  /* For the shadows farther off (farshade.js): f(instanced trees, the plain lumps that stand for one of them) for all within reach m of (x, z). */
  function eachCaster(x, z, reach, f) {
    const show = P => {
      if (Math.hypot(P.x - x, P.z - z) - P.rad > reach) return;
      for (const { im } of P.ims) {
        const c = casts.get(im.geometry);
        if (c && im.visible) f(im, c.solid);
      }
    };
    if (woods) woods.all(show);
    for (const f of far) show(f.p);
  }
  X.forest = { eachCaster, reach, look: () => look, woods: () => woods }; // (the last two for tests/playtest/gfx-rig.js and the console)
  // TREE DISTANCE as picked now, in m.
  const wanted = () => REACH * SW.gfxOptions.treeReach();
  /* Max: how far the single treetops of the woods stand (m) follows how high you are over them (up, m). Low down you look along the woods and would
     see where the trees begin; from high up you look at them from above, where the sheet looks the same, and the time is better spent elsewhere. */
  function follow(up) {
    const want = picked * lerp(LOW, HIGH, smooth(UP[0], UP[1], up));
    reach.value = fresh ? want : reach.value + clamp(want - reach.value, -STEP, STEP);
    fresh = false;
  }
  X.parts.push({
    set(on) {
      E.hideTrees(on);
      if (on) {
        hookShadows();
        X.makeTextures();
        if (X.max) X.maxPictures(true);
        looks();
        if (E.world) build();
      } else if (group) group.visible = false;
      if (!on) {
        X.maxTrees.hide();
        X.maxPictures(false);
      }
      if (SW.canopyStyle) SW.canopyStyle();
    },
    world() {
      if (X.on) build();
      if (SW.canopyStyle) SW.canopyStyle();
    },
    frame() {
      const c = E.camera.matrixWorld.elements,
        x = c[12],
        y = c[13],
        z = c[14];
      if (Math.hypot(x - cam.value.x, y - cam.value.y, z - cam.value.z) > 100) fresh = true; // (somewhere else at once: a new flight)
      Object.assign(cam.value, { x, y, z });
      if (!group) return;
      if (picked !== wanted()) build();
      group.visible = true;
      frustum.setFromProjectionMatrix(pv.multiplyMatrices(E.camera.projectionMatrix, E.camera.matrixWorldInverse));
      if (woods) {
        // The higher over the woods, the smaller the circle of single treetops. Over the woods: over the highest ground round here.
        let top = E.footH(x, z);
        for (let i = 0; i < 12; i++) {
          const r = picked * (i % 2 ? 0.9 : 0.45);
          top = Math.max(top, E.footH(x + r * Math.cos(i * 0.5236), z + r * Math.sin(i * 0.5236)));
        }
        const up = Math.max(0, y - top - 40);
        if (X.max) follow(up);
        woods.update(x, z, up < reach.value ? Math.sqrt(reach.value ** 2 - up * up) + (X.max ? AHEAD : 0) : 0);
      }
      for (const f of far) {
        const d = Math.hypot(f.p.x - x, f.p.z - z) - f.p.rad,
          near = d < middle() + 60;
        if (near && !f.fine.length) split(f);
        ball.center.set(f.p.x, f.p.y, f.p.z);
        ball.radius = f.p.rad + 14;
        f.p.group.visible = !near && d < SINGLE * (picked / REACH) && frustum.intersectsSphere(ball);
        if (X.max && f.p.group.visible) X.maxTrees.far(f.p, d);
        for (const p of f.fine) dress(p, Math.max(0, Math.hypot(p.x - x, p.y - y, p.z - z) - p.rad), near);
      }
      if (X.max) X.maxTrees.frame(frustum);
    }
  });
})();
