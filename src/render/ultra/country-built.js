/* Max graphics, the far country, part 4: what people built, seen from the air. The game's own buildings, roads and bluffs, dressed for Max:
     - roofs in the colours roofs have (all of them are one grey otherwise), walls too, and big buildings with a flat roof instead of a mountain of one;
     - past FAR m a house is no longer drawn: it is smaller than a few pixels there and would flicker, and the picture of the country (country.js)
       has its roof, in the same colour (roofAt), at the right brightness;
     - past ROAD_FAR m the same for the ribbons of roads and the creek;
     - the cliffs along the brow of Lookout seen from the valley: their faces are a fine net of ledges there, dark with bright slits, so past
       CRAG m they are drawn as what the eye makes of them: grey-brown stone with joints and beds, stains, and growth on the ledges;
     - the band of cap rock along Sand Mountain's brow broken up by trees, and as dark as weathered stone.
   Nothing moves that a glider can hit. When Max is switched off everything gets its old look back (undo).
   To change: ROOFS and WALLS (linear light; the first number is how often it comes up), FAR, ROAD_FAR, CRAG.
   Uses: render/ultra/core.js, surface.js (its stand-in materials, by way of ground.js), util/util.js, world/engine-world.js, THREE.
   Used by: render/ultra/country.js (roofAt). Load it after ground.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    { hash, vnoise, smooth } = SW.util;
  const FAR = [3600, 4200], // m: houses shrink into the ground between these
    ROAD_FAR = 700, // m
    CRAG = [260, 800], // m: here the drawn cliff takes over from the ledges
    FLAT = 17, // m: a building wider than this gets a low roof
    ROOFS = [
      [0.32, 0.08, 0.08, 0.085], // charcoal shingles
      [0.28, 0.13, 0.115, 0.1], // weathered brown
      [0.17, 0.165, 0.16, 0.15], // light grey
      [0.09, 0.14, 0.075, 0.055], // red-brown
      [0.08, 0.23, 0.235, 0.235], // tin
      [0.06, 0.07, 0.1, 0.075] // green tin
    ],
    WALLS = [
      [0.36, 0.42, 0.41, 0.385], // white boards
      [0.28, 0.32, 0.28, 0.22], // beige
      [0.14, 0.17, 0.095, 0.07], // brick
      [0.12, 0.19, 0.12, 0.075], // wood
      [0.1, 0.27, 0.29, 0.3] // grey-blue
    ];
  function pick(list, r) {
    for (const p of list) if ((r -= p[0]) < 0) return p;
    return list[0];
  }
  // A roof's colour at a place, r g b into out. Big buildings are mostly pale and flat.
  function roofAt(x, z, wide, out) {
    const i = Math.round(x * 3),
      j = Math.round(z * 3),
      p = wide > FLAT ? ROOFS[[2, 1, 4, 0][Math.floor(hash(i, j) * 3.99)]] : pick(ROOFS, hash(i, j)),
      k = 0.8 + 0.4 * hash(j, i + 9);
    for (let q = 0; q < 3; q++) out[q] = p[q + 1] * k;
    return out;
  }
  X.countryBuilt = { roofAt };

  let undo = [];
  const c3 = [0, 0, 0],
    m4 = new THREE.Matrix4();
  // A look of its own for a set of equal things: colourAt(x, z, width, out) for each, and matrixAt(elements) to change one's shape.
  function recolour(o, colourAt, matrixAt) {
    const had = o.instanceColor,
      base = o.material.color,
      n = o.count,
      cols = new Float32Array(n * 3),
      shape = o.instanceMatrix.array.slice();
    for (let i = 0; i < n; i++) {
      o.getMatrixAt(i, m4);
      const e = m4.elements;
      colourAt(e[12], e[14], Math.hypot(e[0], e[2]), c3);
      cols[i * 3] = c3[0] / Math.max(base.r, 1e-3);
      cols[i * 3 + 1] = c3[1] / Math.max(base.g, 1e-3);
      cols[i * 3 + 2] = c3[2] / Math.max(base.b, 1e-3);
      if (matrixAt) {
        matrixAt(e);
        o.setMatrixAt(i, m4);
      }
    }
    o.instanceColor = new THREE.InstancedBufferAttribute(cols, 3);
    o.instanceMatrix.needsUpdate = true;
    o.material.needsUpdate = true;
    undo.push(() => {
      o.instanceColor = had;
      o.instanceMatrix.array.set(shape);
      o.instanceMatrix.needsUpdate = true;
      o.material.needsUpdate = true;
    });
  }
  // Put more into the shader of one mesh's stand-in material. code(sh) changes it; name tells it from the others in three.js's store.
  const done = new WeakSet();
  function extend(m, name, code) {
    if (done.has(m)) return;
    done.add(m);
    const compile = m.onBeforeCompile,
      key = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) {
      compile.call(this, sh, r);
      if (X.max) code(sh);
    };
    m.customProgramCacheKey = () => key.call(m) + '|' + name;
    m.needsUpdate = true;
  }
  const shrink = sh => {
    sh.vertexShader = sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
#ifdef USE_INSTANCING
  transformed *= 1.0 - smoothstep(${FAR[0].toFixed(1)}, ${FAR[1].toFixed(1)}, distance((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, cameraPosition));
#endif`
    );
  };
  const cutFar = sh => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>\n  if (length(vViewPosition) > ${ROAD_FAR.toFixed(1)}) discard;`
    );
  };
  // Joints run down a cliff, beds along it. The sun hardly reaches these walls (they look north-west): most light comes from the sky and the woods below.
  const crag = sh => {
    sh.fragmentShader = sh.fragmentShader.replace(
      /vec3 outgoingLight = [^;]+;/,
      all => `${all}
  float swCr = smoothstep(${CRAG[0].toFixed(1)}, ${CRAG[1].toFixed(1)}, length(vViewPosition));
  if (swCr > 0.0) { vec2 q = vec2(vMW.x + vMW.z * 0.7, vMW.y);
    float joint = texture2D(tGround, q / vec2(61.0, 390.0)).a, thin = texture2D(tGround, q / vec2(19.0, 150.0) + 0.3).a, bed = texture2D(tGround, q / vec2(520.0, 47.0) + 0.6).a, moss = texture2D(tGround, q / vec2(97.0, 71.0) + 0.1).a;
    float open = 0.35 + 0.65 * smoothstep(0.25, 0.7, joint * 0.6 + thin * 0.4) * (0.6 + 0.4 * smoothstep(0.3, 0.6, bed)); // how much sky a place on it sees
    vec3 c = mix(vec3(0.15, 0.13, 0.105), vec3(0.24, 0.215, 0.175), smoothstep(0.3, 0.7, thin)) * mix(vec3(0.8, 0.82, 0.86), vec3(1.1, 1.0, 0.86), smoothstep(0.3, 0.7, bed));
    c = mix(mix(c, vColor * 0.7, 0.3), vec3(0.036, 0.054, 0.022), 0.85 * smoothstep(0.5, 0.68, moss * 0.7 + bed * 0.3)); vec3 sunC = vec3(0.0), skyC = ambientLightColor;
#if NUM_DIR_LIGHTS > 0
    sunC = directionalLights[0].color * swHill(); // (0 in a hill's shadow: render/hill-shade.js)
#endif
#if NUM_HEMI_LIGHTS > 0
    skyC += hemisphereLights[0].skyColor;
#endif
    skyC *= swHillSky(swHill());
    vec3 n = normalize(normalize(vMN) + vec3(0.0, 0.8, 0.0)); if (dot(n, vMW - cameraPosition) > 0.0) n.xz = -n.xz;
    outgoingLight = mix(outgoingLight, c * open * (skyC * 0.75 + sunC * (vec3(0.1, 0.105, 0.08) + 0.6 * max(dot(n, uSunD) - 0.35, 0.0))), swCr); }`
    );
  };
  // The creek: brown-green water, as the picture has it farther off
  const creek = sh => {
    cutFar(sh);
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n  diffuseColor.rgb = vec3(0.034, 0.036, 0.021);'
    );
  };
  function dress() {
    takeOff();
    if (!E.worldGroup) return;
    E.worldGroup.traverse(o => {
      if (!o.isMesh || !o.material || !o.material.swUltra) return;
      const kind = o.geometry.type;
      if (o.userData.road) extend(o.material, 'road', cutFar);
      else if (o.userData.stream) extend(o.material, 'creek', creek);
      else if (o.userData.crag) extend(o.material, 'crag', crag);
      else if (o.userData.bluff) bluff(o);
      else if (o.isInstancedMesh && o.count > 40 && kind !== 'BufferGeometry') {
        extend(o.material, 'far', shrink);
        if (kind === 'ExtrudeGeometry')
          recolour(o, roofAt, e => {
            const w = Math.hypot(e[0], e[2]);
            if (w > FLAT) e[5] *= (0.22 * FLAT) / w + 0.1; // (a gable 0.42 of the width high)
          });
        else if (kind === 'BoxGeometry' && o.instanceColor)
          recolour(o, (x, z, w, out) => {
            const p = pick(w > FLAT ? WALLS.slice(0, 2) : WALLS, hash(Math.round(x * 3) + 5, Math.round(z * 3)));
            for (let q = 0; q < 3; q++) out[q] = p[q + 1];
          });
        else recolour(o, (x, z, w, out) => (out[0] = out[1] = out[2] = 0.3 + 0.16 * hash(Math.round(x), Math.round(z)))); // the chicken houses: dull tin
      }
    });
  }
  // The band of rock: outcrops between the trees that grow before it
  function bluff(o) {
    const c = o.geometry.attributes.color,
      p = o.geometry.attributes.position,
      had = c.array.slice();
    for (let i = 0; i < c.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        k = smooth(0.02, 0.3, vnoise(x * 0.012, z * 0.012 + 5) + 0.4 * vnoise(x * 0.05, z * 0.05) - 0.02); // 1: rock
      c.setXYZ(i, 0.036 + (c.getX(i) * 0.5 - 0.036) * k, 0.056 + (c.getY(i) * 0.48 - 0.056) * k, 0.024 + (c.getZ(i) * 0.46 - 0.024) * k);
    }
    c.needsUpdate = true;
    undo.push(() => {
      c.array.set(had);
      c.needsUpdate = true;
    });
  }
  function takeOff() {
    for (const f of undo) f();
    undo = [];
  }
  X.parts.push({
    set(on) {
      if (on && X.max) dress();
      else takeOff();
    },
    // (Also after the level editor changed something: the same things then stand there still, already dressed. dress takes that off first.)
    world() {
      if (X.max) dress();
    }
  });
})();
