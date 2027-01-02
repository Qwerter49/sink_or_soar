/* Ultra graphics: what things are made of.
   X.surface(material, kind) gives an Ultra stand-in for one of the game's plain materials: light worked out per pixel, a fine grain with real
   relief and some weathering laid on by place (so no object needs a texture of its own), and the sky mirrored in whatever is smooth.
   The stand-in shares the first one's colour and texture, so a change of those shows at once.
     KINDS: faint: how see-through a sheet gets, grain: relief 0..1, scale: size of the grain (m), stain: how uneven the colour is 0..1, rough: 0 mirror .. 1 matt, sky: how much
            sky it mirrors, thin: light shining through (cloth), own: the grain sits on the object (things that move), not on the place.
   X.dress(root, kindOf, worn) swaps every plain material under root and notes it in the list worn; X.undress(worn) puts them back.
   To change: KINDS.
   Uses: render/ultra/core.js, textures.js, around.js (Max), render/cloud-shade.js, THREE.
   Used by: render/ultra/ground.js (the world), render/ultra/craft.js (gliders).
*/
(function () {
  'use strict';
  const X = SW.ultra;
  const KINDS = {
    wall: { grain: 0.5, scale: 1.4, stain: 0.55, rough: 0.9, sky: 0.12 },
    land: { grain: 0.6, scale: 1.4, stain: 0.4, rough: 1, sky: 0.05 }, // ground that a world built as objects: turf where it is green, stone where it is steep
    cliff: { grain: 0.6, scale: 1.4, stain: 0.4, rough: 1, sky: 0.05 }, // Max: as land, for a face made of small cells
    rock: { grain: 0.6, scale: 1.4, stain: 0.4, rough: 1, sky: 0.05 }, // Max: boulders
    mown: { grain: 0, scale: 3, stain: 0.3, rough: 1, sky: 0, faint: 0.1 }, // the landing field's stripes: a see-through sheet over the turf
    glass: { grain: 0, scale: 3, stain: 0.1, rough: 0.12, sky: 1 },
    pane: { grain: 0, scale: 3, stain: 0.1, rough: 0.12, sky: 1 }, // Max: a window of a building
    stream: { grain: 0, scale: 6, stain: 0.5, rough: 0.35, sky: 0.12 }, // (Max: trees stand over it, so it mirrors little sky)
    cloth: { grain: 0.12, scale: 0.5, stain: 0.12, rough: 0.6, sky: 0.25, thin: 0.55, own: true },
    fabric: { grain: 0.35, scale: 0.16, stain: 0.25, rough: 0.85, sky: 0.1, own: true },
    lcd: { grain: 0, scale: 0.6, stain: 0, rough: 0.4, sky: 0.12, own: true }, // the instrument's screen: easy to read, a little shine
    shell: { grain: 0, scale: 0.6, stain: 0.05, rough: 0.22, sky: 0.8, own: true },
    metal: { grain: 0, scale: 0.4, stain: 0.12, rough: 0.32, sky: 0.9, own: true }
  };
  X.KINDS = KINDS;
  /* Colours of the world (made for the plain look: bright, very green) to natural ones. green: 0 bare .. 1 grass; dry: 0 lush .. 1 dry.
     Very bright greens are brought closer to the others. The grass tufts do the same sum (naturalJS in ground.js).
   max(c, 0): at the edge of a far, slanting triangle the card works a colour out for a point just past it, which can come out below zero. */
  X.NATURAL_GLSL = `
float swGreen(vec3 c) { return smoothstep(0.08, 0.42, (c.g - c.r) / max(c.g, 0.001)) * smoothstep(0.0, 0.3, (c.g - c.b) / max(c.g, 0.001)); }
vec3 swNatural(vec3 c, float green, float dry) { c = max(c, 0.0); float l = dot(c, vec3(0.25, 0.65, 0.1)), k = l / (1.0 + 2.2 * l);
  vec3 g = k * mix(vec3(0.33, 0.45, 0.16), vec3(0.48, 0.47, 0.22), dry), b = mix(vec3(l), c, 0.8) * vec3(0.66, 0.62, 0.62); return mix(b, g, green); }
`;
  // Bumps from a height h (m) that is only known per pixel: its change across the screen tilts the surface.
  X.BUMP_GLSL = `
vec3 swBump(vec3 sp, vec3 sn, float h) { vec3 sx = dFdx(sp), sy = dFdy(sp), r1 = cross(sy, sn), r2 = cross(sn, sx); float det = dot(sx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * sn - g); }
`;
  const cache = new WeakMap(); // plain material -> { kind: stand-in }
  X.surface = (src, kind = 'wall') => {
    let by = cache.get(src);
    if (!by) cache.set(src, (by = {}));
    if (by[kind]) return by[kind];
    const turf = kind === 'land' || kind === 'cliff' || kind === 'rock',
      K = KINDS[kind], // (uCamM, uAir and swSky come with the fog: core.js)
      m = new THREE.MeshStandardMaterial({
        map: src.map,
        vertexColors: src.vertexColors,
        side: src.side,
        flatShading: !!src.flatShading,
        transparent: src.transparent,
        opacity: src.opacity * (K.faint || 1),
        alphaTest: src.alphaTest,
        depthWrite: src.depthWrite,
        polygonOffset: src.polygonOffset,
        polygonOffsetFactor: src.polygonOffsetFactor,
        polygonOffsetUnits: src.polygonOffsetUnits,
        roughness: K.rough,
        metalness: 0
      });
    m.color = src.color; // (the same object: a repaint of the plain one repaints this)
    m.emissive = src.emissive;
    m.swUltra = true;
    m.extensions = { derivatives: true };
    if (kind === 'cloth') {
      // a sail (its points carry aFlap, aTight and aTightN: render/wing-shape.js)
      m.swFlap = { value: new THREE.Vector2() }; // its back edge trembles: how far up off the battens (m), how fast (rad/s)
      m.swVg = { value: 0 }; // 0 the VG loose .. 1 full
    }
    m.onBeforeCompile = sh => {
      if (m.swFlap) {
        sh.uniforms.uFlap = m.swFlap;
        sh.uniforms.uVg = m.swVg;
        sh.uniforms.uTime = X.SHARED.uTime;
        sh.vertexShader =
          X.SAIL_MOVES +
          sh.vertexShader
            .replace(
              '#include <beginnormal_vertex>',
              '#include <beginnormal_vertex>\n  objectNormal = normalize(objectNormal + aTightN * uVg);'
            )
            .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = swSailAt(position);');
      }
      const more = X.max && X.maxSurface ? X.maxSurface(kind, src, sh) : null; // Max: more of everything (max-build.js)
      const mirrors = X.max && (K.sky >= 0.5 || !!(more && more.rough)); // Max: smooth things, windows too, mirror what is really round them (around.js)
      Object.assign(sh.uniforms, X.around.U); // (on Ultra too: back on Max, three.js takes the shader it had and the values it made last)
      Object.assign(sh.uniforms, {
        tGround: { value: X.tex.ground },
        uKind: { value: new THREE.Vector4(K.grain, 1 / K.scale, K.stain, K.sky) },
        uThin: { value: K.thin || 0 }
      });
      sh.vertexShader =
        (more ? more.vertPars || '' : '') +
        'varying vec3 vMP; varying vec3 vMN; varying vec3 vMW;\n' +
        sh.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
  { vec4 p = vec4(transformed, 1.0); vec3 n = objectNormal;
#ifdef USE_INSTANCING
    p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
#endif
    vMW = (modelMatrix * p).xyz;
    ${K.own ? 'vMP = position; vMN = objectNormal;' : 'vMP = vMW; vMN = mat3(modelMatrix) * n;'} }${more ? more.vert || '' : ''}`
        );
      sh.fragmentShader =
        `varying vec3 vMP; varying vec3 vMN; varying vec3 vMW; uniform sampler2D tGround; uniform vec4 uKind; uniform float uThin;\n` +
        X.BUMP_GLSL +
        X.NATURAL_GLSL +
        (mirrors ? X.around.GLSL : '') +
        (more ? more.pars : '') +
        sh.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
  vec3 swN = abs(normalize(vMN)); vec2 swP = swN.y > max(swN.x, swN.z) ? vMP.xz : swN.x > swN.z ? vMP.zy : vMP.xy;
  float swFar = length(vViewPosition), swNear = 1.0 - smoothstep(15.0, 90.0, swFar);
  vec4 swA = texture2D(tGround, swP * uKind.y * 0.25), swB = texture2D(tGround, swP * uKind.y * 0.031 + 0.4);
  float swH = swA.b * 0.6 + swA.r * 0.4;
  diffuseColor.rgb *= 1.0 + uKind.z * ((swB.a - 0.5) * 0.7 + (swH - 0.42) * 0.7 * swNear);${
    turf
      ? `
  float swG = swGreen(vColor) * smoothstep(0.4, 0.75, swN.y); // banks and lawns that the world built as objects: the same turf as the ground
  if (swG > 0.0) { float h = mix(texture2D(tGround, vMW.xz / 3.1).r, texture2D(tGround, vMW.zx / 13.7 + 0.3).r, 0.45);
    diffuseColor.rgb = mix(diffuseColor.rgb, swNatural(vColor, 1.0, swB.a * 0.6) * (0.42 + 1.36 * mix(0.42, h, swNear)), swG); swH = mix(swH, h, swG); }
  float swR = (1.0 - swG) * (1.0 - smoothstep(0.45, 0.8, swN.y));
  if (swR > 0.0) { float a = texture2D(tGround, swP / 17.0).g, b = texture2D(tGround, swP / 4.3 + 0.3).g, h = mix(a, b, 0.45);
    diffuseColor.rgb *= mix(1.0, 0.25 + 1.55 * h, swR); swH = mix(swH, h * 5.0, swR); }`
      : ''
  }${more ? more.color : ''}`
          )
          .replace(
            '#include <normal_fragment_maps>',
            '#include <normal_fragment_maps>\n' +
              (more
                ? more.normal
                : '  if (uKind.x * swNear > 0.01) normal = swBump(-vViewPosition, normal, swH * uKind.x * swNear * 0.02 / uKind.y);')
          )
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (more ? more.rough || '' : ''))
          .replace(
            '#include <aomap_fragment>',
            `#include <aomap_fragment>
  { vec3 v = normalize(vViewPosition), r = uCamM * reflect(-v, normal); float f = ${more && more.rough ? 'max(uKind.w, swGlass)' : 'uKind.w'} * (0.045 + 0.955 * pow(1.0 - clamp(dot(v, normal), 0.0, 1.0), 5.0));
    if (uAir.x > 0.5) { vec3 up = ${mirrors ? 'swAround(r, roughnessFactor)' : 'r.y > 0.0 ? swSky(normalize(vec3(r.x, max(r.y, 0.03), r.z))) : vec3(0.05, 0.065, 0.03)'};
      reflectedLight.indirectSpecular += up * f * (1.0 - roughnessFactor * 0.7); }
#if NUM_DIR_LIGHTS > 0
    if (uThin > 0.0) reflectedLight.directDiffuse += uThin * diffuseColor.rgb * directionalLights[0].color * swHill() * max(0.0, -dot(normal, directionalLights[0].direction));
#endif
  }`
          );
    };
    // (every difference in the shader must be in its name, or three.js gives one kind the shader of another)
    /* Sheets that lie on the ground (roads, the ramp, the mown stripes) say so with polygonOffset, which the game's depth, worked out per
       pixel, does not heed: they broke through in patches. So they are moved toward the camera here: by a share of the distance and a few cm. */
    if (src.polygonOffset) {
      const plain = m.onBeforeCompile,
        near = { value: kind === 'mown' ? new THREE.Vector2(0.003, 0.02) : new THREE.Vector2(-0.0004 * src.polygonOffsetFactor, 0.004) };
      m.onBeforeCompile = (sh, r) => {
        plain(sh, r);
        sh.uniforms.uNearer = near;
        sh.fragmentShader =
          'uniform vec2 uNearer;\n' +
          sh.fragmentShader.replace(
            '#include <logdepthbuf_fragment>',
            THREE.ShaderChunk.logdepthbuf_fragment.replace(
              'log2( vFragDepth )',
              'log2( max( vFragDepth * ( 1.0 - uNearer.x ) - uNearer.y, 1.0 ) )'
            )
          );
      };
    }
    if (kind === 'cliff' && !src.polygonOffset) {
      // (a sheet that lies on the ground has its depth from uNearer, above)
      const plain = m.onBeforeCompile;
      m.onBeforeCompile = (sh, r) => {
        plain(sh, r);
        X.quickDepth(sh); // (what trees hide of it need not be painted)
      };
    }
    X.own(
      m,
      () =>
        'sw-surface2' +
        (kind === 'rock' ? 'land' : kind) + // (the same shader)
        (X.max ? X.maxKey(kind, src) : '') +
        (src.polygonOffset ? 'n' : '') +
        (K.own ? 'o' : '') +
        (turf ? 't' : '') +
        (m.swFlap ? 'f' : '')
    );
    return (by[kind] = SW.cloudShade.add(m));
  };

  // How the points of a sail move: pulled flat by the VG, and trembling in the wind
  X.SAIL_MOVES = `attribute float aFlap; attribute vec3 aTight; attribute vec3 aTightN; uniform vec2 uFlap; uniform float uVg; uniform float uTime;
vec3 swSailAt(vec3 p) { p += aTight * uVg; p.y += uFlap.x * aFlap * (0.5 + 0.35 * sin(uTime * uFlap.y + position.x * 4.3 + position.z * 2.0) + 0.15 * sin(uTime * uFlap.y * 1.7 + position.x * 11.0)); return p; }
`;

  /* ---------- Dressing ---------- */
  // kindOf(material, mesh) -> a name in KINDS, or null to leave it alone; worn: a list of [mesh, its plain material, did it cast a shadow]
  X.dress = (root, kindOf, worn) => {
    root.traverse(o => {
      const m = o.material;
      if (!o.isMesh || !m || m.swUltra || !m.isMeshLambertMaterial || m.swKeep) return;
      const kind = kindOf(m, o);
      if (!kind) return;
      if (X.max && (kind === 'wall' || kind === 'pane')) X.maxFaces(o);
      worn.push([o, m, o.castShadow]);
      o.material = X.surface(m, kind);
      if (kind === 'land' || kind === 'cliff') o.castShadow = false; // (open sheets: they would only shade themselves, in stripes. The sun behind the hills is in their colours)
    });
  };
  X.undress = worn => {
    for (const [o, m, cast] of worn)
      if (o.material.swUltra) {
        o.material = m;
        o.castShadow = cast;
      }
    worn.length = 0;
  };
})();
