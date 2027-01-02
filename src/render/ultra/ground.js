/* Ultra graphics: the ground.
   X.groundMaterial() draws every piece of terrain (the near grid and the streamed tiles). The world still says what is where, through its
   vertex colours; the material reads them as grass, woods, rock or bare earth, gives each its natural colour, and adds what a colour cannot
   say: turf, stone and soil with relief close to you, patches and dry spots farther away, treetops on far woods. The pictures with a grid
   (turf, stone) are only for close by: farther off they would show as a weave, so there everything comes from patterns that never repeat.
   Grass stands up out of the turf within GRASS_REACH of the camera, not on mown ground. Everything the world built (buildings, ramp, roads,
   cliffs) gets its Ultra material here too (surface.js).
   To change: X.NATURAL_GLSL in surface.js with naturalJS here (colours), GRASS_REACH (m), GRASS_STEP (m between tufts).
   Uses: render/ultra/core.js, textures.js, forest.js (stream, leafy, CANOPY_GLSL), surface.js, country.js (Max: the far ground), world/engine-world.js, render/cloud-shade.js, THREE.
   Used by: render/gfx.js (groundMaterial), world/engine-world.js (groundMaterial).
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    { hash, vnoise, smooth, lerp } = SW.util;
  const GRASS_REACH = 85,
    GRASS_PATCH = 17,
    GRASS_STEP = 0.5;
  // The tufts' colour: the same sum as X.NATURAL_GLSL (surface.js), so grass matches the turf it stands on.
  function naturalJS(c, dry) {
    const d = Math.max(c[1], 0.001),
      green = smooth(0.08, 0.42, (c[1] - c[0]) / d) * smooth(0, 0.3, (c[1] - c[2]) / d),
      l0 = 0.25 * c[0] + 0.65 * c[1] + 0.1 * c[2],
      l = l0 / (1 + 2.2 * l0);
    return { green, col: [l * lerp(0.33, 0.48, dry), l * lerp(0.45, 0.47, dry), l * lerp(0.16, 0.22, dry)] };
  }

  const mats = [],
    woodsK = { value: 1 }; // the worlds darken the woods of the streamed tiles for the plain look (canopyFarK, world/engine-world.js); this undoes it
  /* which: 0 or nothing, for the ground close by. 1 or true, for tiles more than FAR_TILE m away: a faster way to work out depth (X.quickDepth), and on
     Max nothing but the picture of the country (country.js). 2, for Max: as 0 with that faster depth, for ground cut into small faces (max-terrain.js). */
  X.FAR_TILE = 450; // (cells of 40 m: depth is off by 0.4 m at most)
  X.groundMaterial = (which = 0) => {
    const k = +which;
    if (mats[k]) return mats[k];
    const mat = (mats[k] = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 6, specular: new THREE.Color(0x040404) }));
    mat.swUltra = true;
    mat.extensions = { derivatives: true };
    mat.onBeforeCompile = sh => {
      if (X.max && k === 1) return X.country.farGround(sh);
      Object.assign(sh.uniforms, {
        tGround: { value: X.tex.ground },
        tGroundN: { value: X.tex.groundN },
        tCanopy: { value: X.tex.canopy },
        uWoodsK: woodsK,
        uReach: X.forest.reach
      });
      // Max has pictures of its own up to 32 m from you (swMeadow), but not for bare ground that keeps the world's colours (uTrue): that is drawn here at any distance
      const NEAR = X.max ? ' && (gd > 32.0 || uTrue > 0.0)' : '';
      if (X.max) Object.assign(sh.uniforms, X.maxGround.uniforms(), { uTrue: X.maxGround.trueColours, uRed: X.maxGround.redRock });
      sh.vertexShader =
        'varying vec3 vGPos; varying vec3 vGNor;\n' +
        sh.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n  vGPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vGNor = mat3(modelMatrix) * objectNormal;'
        );
      sh.fragmentShader =
        'varying vec3 vGPos; varying vec3 vGNor; uniform sampler2D tGround; uniform sampler2D tGroundN; uniform sampler2D tCanopy; uniform float uWoodsK; uniform float uReach;\n' +
        X.NATURAL_GLSL +
        X.CANOPY_GLSL +
        (X.max ? X.maxGround.MEADOW_GLSL + 'uniform float uTrue; uniform float uRed;\n' : '') +
        `
// Stone from three sides: x height, yzw the way its slope leans
vec4 swRock(vec3 p, vec3 w, float k) { vec4 o = vec4(0.0); p *= k;
  if (w.y > 0.03) { vec2 n = texture2D(tGroundN, p.xz).ba - 0.5; o += w.y * vec4(texture2D(tGround, p.xz).g, n.x, 0.0, n.y); }
  if (w.x > 0.03) { vec2 n = texture2D(tGroundN, p.zy).ba - 0.5; o += w.x * vec4(texture2D(tGround, p.zy).g, 0.0, n.y, n.x); }
  if (w.z > 0.03) { vec2 n = texture2D(tGroundN, p.xy).ba - 0.5; o += w.z * vec4(texture2D(tGround, p.xy).g, n.x, n.y, 0.0); }
  return o; }
` +
        sh.fragmentShader
          .replace(
            '#include <color_fragment>',
            `vec3 swTilt = vec3(0.0); float gd = length(vGPos - cameraPosition);
#ifdef SW_COUNTRY
  if (gd < SW_COUNTRY) // (Max: farther off the picture of the country is all there is to see)
#endif
  { vec3 gn = normalize(vGNor);
  vec2 swPx = dFdx(vGPos.xz), swPy = dFdy(vGPos.xz);
  float mid = swSoft(vGPos.xz / 43.0), wide = swSoft(vGPos.xz / 290.0 + 9.0), green = swGreen(vColor);
  float woods = green * (1.0 - smoothstep(0.15, 0.225, vColor.g));
  float dry = clamp(0.62 * mid + 0.5 * wide - 0.18, 0.0, 1.0);
  vec3 base = swNatural(vColor, green, dry);
  float n1 = 1.0 - smoothstep(12.0, 75.0, gd), n2 = 1.0 - smoothstep(60.0, 520.0, gd), n3 = 1.0 - smoothstep(350.0, 1300.0, gd);
  float steep = smoothstep(0.84, 0.66, gn.y), stone = max(steep, (1.0 - green) * 0.35);
  if (steep < 1.0${NEAR}) { // turf and earth
    vec4 a = texture2D(tGround, vGPos.xz / 3.1), b = texture2D(tGround, vGPos.zx / 13.7 + 0.3);
    float h = mix(mix(a.b, a.r, green), mix(b.b, b.r, green), 0.45);
    float hk = mix(0.42, h, max(n1, n2 * 0.75));
    base *= mix(vec3(1.0), vec3(0.42 + 1.36 * hk) * mix(vec3(1.0), vec3(1.12, 1.0, 0.86), (a.a - 0.5) * n1), 1.0 - steep);
    base *= 0.82 + 0.36 * mix(mid, b.a, 0.5 * n2);
    vec2 s = (texture2D(tGroundN, vGPos.xz / 3.1).rg - 0.5) * n1 + (texture2D(tGroundN, vGPos.zx / 13.7 + 0.3).gr - 0.5) * n2 * 0.7;
    swTilt -= vec3(s.x, 0.0, s.y) * 0.75 * (1.0 - steep);
  }
  if (stone > 0.02${NEAR}) { // stone: beds and cracks, lichen and dark streaks
    vec3 w = pow(abs(gn), vec3(4.0)); w /= w.x + w.y + w.z;
    vec4 a = swRock(vGPos, w, 1.0 / 17.0), b = swRock(vGPos, w, 1.0 / 3.7);
    float h = mix(mix(0.42, a.x, max(n3, 0.35 * steep)), b.x, 0.4 * n2);
    vec3 r = mix(base, dot(base, vec3(0.333)) * vec3(1.06, 1.0, 0.9), 0.4) * (0.3 + 1.5 * h);
    base = mix(base, r, steep); swTilt -= (a.yzw * 1.5 * n3 + b.yzw * n2) * stone;
  }
  if (woods > 0.01) { // far woods: treetops (Max: from the picture of the country, before nearK lets them in), and under them close by the shade of the forest floor
    vec4 t = ${X.max ? 'vec4(0.0)' : 'swTops(vGPos.xz, swPx, swPy)'}; float l = dot(vColor, vec3(0.25, 0.65, 0.1)), nearK = 1.0 - smoothstep(uReach * 0.7, uReach, gd); // (uReach: how far single trees stand)
    base = mix(base, mix(swLeafy(vColor * min(uWoodsK, 0.13 / max(l, 0.001)) * (0.84 + 0.32 * swSoft(vGPos.xz / 88.0)), t, vGPos.xz), mix(base * 0.6, vec3(0.04, 0.036, 0.02), 0.45) * (0.5 + mid), nearK), woods);
    swTilt = mix(swTilt, vec3(-t.r * 0.6, 0.75, -t.g * 0.6) * (1.0 - nearK), woods);
  }
  ${X.max ? 'vec3 own = base, lay = swTilt; swMeadow(vGPos, gn, vColor, swNatural(vColor, green, dry) * (0.82 + 0.36 * mid), max(green, swStraw(vColor)), woods, smoothstep(0.68, 0.5, gn.y) * (1.0 - 0.8 * woods), gd, base, swTilt); float bare = uTrue * (1.0 - max(green, swStraw(vColor))), keep = bare * smoothstep(0.5, 0.68, gn.y); base = mix(base, vColor * (0.4 + 0.6 * clamp(dot(base, vec3(0.333)) / 0.12, 0.0, 2.2)), uRed * bare * smoothstep(0.68, 0.5, gn.y)); base = mix(base, own, keep); swTilt = mix(swTilt, lay, keep); // (sand stays sand: no weeds, no dead leaves; uRed: and a wall of red rock its own colour, with the beds of the stone and no lichen)' : ''}
  diffuseColor.rgb = base; }`
          )
          .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + mat3(viewMatrix) * swTilt);');
      if (X.max) X.country.nearGround(sh);
      if (k) X.quickDepth(sh);
    };
    X.own(mat, () => 'sw-ground2' + ['', 'f', 'q'][k] + (X.alps.on() ? '+alps' : ''));
    return SW.cloudShade.add(mat);
  };

  // A world of the high mountains came or went (alps.js): the ground's shaders are built again when it is next drawn
  X.remakeGround = () => {
    for (const m of mats.filter(Boolean)) {
      m.dispose();
      m.needsUpdate = true;
    }
  };

  /* ---------- Standing grass ---------- */
  // A tuft: three cards of blades, each somewhere else and leaning outward (from above you see blades, not a star), about 1 m wide and tall
  // before scaling, dark at the foot
  function tuft(cell) {
    const pos = [],
      nor = [],
      uv = [],
      aux = [],
      idx = [],
      x0 = (cell % 2) * 0.5,
      y0 = cell > 1 ? 0 : 0.5;
    for (let k = 0; k < 3; k++) {
      const a = k * 2.2 + cell,
        ox = Math.cos(a * 2.3) * 0.42,
        oz = Math.sin(a * 2.3) * 0.42,
        c = Math.cos(a) * 0.62,
        s = Math.sin(a) * 0.62,
        at = pos.length / 3;
      for (const [i, j] of [
        [-1, 0],
        [1, 0],
        [1, 1],
        [-1, 1]
      ]) {
        pos.push(ox + c * i - s * j * 0.55, j, oz + s * i + c * j * 0.55);
        nor.push(0, 1, 0);
        uv.push(x0 + (i * 0.5 + 0.5) * 0.5, y0 + 0.004 + j * 0.49);
        aux.push(0.62 + 0.38 * j, j * 0.8, 0.5);
      }
      idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 3));
    g.setIndex(idx);
    return g;
  }
  let grass = null,
    group = null,
    shapes = null,
    look = null;
  function growGrass() {
    if (X.max) {
      X.maxWarm.start();
      // blades instead of tufts (max-grass.js)
      if (group) group.visible = false;
      X.maxGrass.make();
      X.maxTerrain.make();
      return;
    }
    if (!shapes) {
      shapes = [0, 1, 2, 3].map(c => [tuft(c)]);
      look = { leaf: X.leafy.material({ value: GRASS_REACH }, 'tuft', 0), shadow: null };
    }
    if (group && group.parent) group.parent.remove(group);
    if (grass) grass.clear();
    group = new THREE.Group();
    E.scene.add(group);
    const world = E.world,
      c3 = [0, 0, 0];
    grass = X.stream({
      parent: group,
      size: GRASS_PATCH,
      reach: GRASS_REACH,
      ms: 2.5,
      forget: 260,
      each: p => X.leafy.seen(p, 1),
      build(pi, pj) {
        const out = [],
          n = Math.round(GRASS_PATCH / GRASS_STEP),
          st = GRASS_PATCH / n;
        for (let a = 0; a < n; a++)
          for (let b = 0; b < n; b++) {
            const i = pi * n + a,
              j = pj * n + b,
              r1 = hash(i, j),
              r2 = hash(j + 77, i - 31),
              x = (i + r1) * st,
              z = (j + r2) * st;
            if (!E.nearColor(x, z, c3)) continue;
            if (world.noGrass && world.noGrass(x, z)) continue; // paved, trodden or mown
            const wild = vnoise(x * 0.09, z * 0.09) * 0.5 + 0.5,
              q = naturalJS(c3, Math.min(1, 0.25 + 0.4 * wild + 0.35 * r1)),
              long = world.tallGrass ? world.tallGrass(x, z) : 0, // (the training hills: tall grass stands where it is dry too)
              green = Math.max(q.green, 0.75 * long);
            if (green < 0.55 || r2 > green * 1.3) continue;
            if (E.slopeAt(x, z) > 0.7) continue;
            const tall = (0.16 + 0.42 * wild * wild + 0.14 * r2) * (1 + 0.6 * long) + 0.2 * long,
              s = 0.26 + 0.28 * r1,
              k = 0.8 + 0.35 * r1;
            out.push({
              x,
              y: E.groundAt(x, z) - 0.03,
              z,
              s,
              s2: tall,
              rot: r1 * 6.283,
              kind: Math.floor(r2 * 3.999),
              col: q.col.map(v => v * k)
            });
          }
        return X.leafy.patchOf(out, look, 0, shapes);
      }
    });
  }

  const worn = [];
  function kindOf(m, o) {
    if (X.max && o.userData.stream) return 'stream';
    if (m.vertexColors && m.side === THREE.DoubleSide && !o.isInstancedMesh) return X.max ? X.maxLand(o) : 'land';
    if (X.max && m.vertexColors && m.flatShading) return 'rock'; // (the boulders under the cliff)
    if (X.max && m.map && m.side === THREE.DoubleSide && !m.alphaTest && !m.transparent) return 'cloth'; // (the windsock)
    if (m.transparent) return m.map && !m.alphaTest ? 'mown' : null;
    const c = m.color;
    return !m.map && !m.vertexColors && !o.isInstancedMesh && c.b > c.r * 1.35 && c.b < 0.12 ? (X.max ? 'pane' : 'glass') : 'wall'; // (dark blue: the windows of the buildings)
  }
  function dressWorld() {
    const g = E.worldGroup;
    if (!g) return;
    X.dress(g, kindOf, worn);
    if (X.max) X.maxMarkers(worn);
    count = g.children.length;
  }
  let count = 0;
  const readWorld = () => (woodsK.value = E.world.canopy ? 1 / (E.world.canopyFarK || 0.62) : 1);
  X.grassLook = () => look; // for tests/playtest/gfx-rig.js
  X.parts.push({
    set(on) {
      if (on && E.world) {
        readWorld();
        dressWorld();
        growGrass();
      } else {
        X.undress(worn);
        if (group) group.visible = false;
        X.maxGrass.hide();
        X.maxWarm.stop();
        X.maxTerrain.free();
      }
    },
    world() {
      if (!X.on) return;
      X.undress(worn);
      readWorld();
      dressWorld();
      growGrass();
    },
    frame() {
      if (E.worldGroup && E.worldGroup.children.length !== count) dressWorld(); // (something new was built)
      if (X.max) {
        X.maxWarm.frame();
        const c = E.camera.matrixWorld.elements;
        X.maxTerrain.update(c[12], c[14]);
        return X.maxGrass.update();
      }
      if (!grass) return;
      const p = E.camera.matrixWorld.elements,
        up = p[13] - E.groundAt(p[12], p[14]);
      group.visible = up < GRASS_REACH;
      if (group.visible) grass.update(p[12], p[14]);
    }
  });
})();
