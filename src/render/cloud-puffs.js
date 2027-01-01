/* Cloud puffs: draws the clouds near the camera. One mesh, one draw: up to `max` soft, sunlit billboards, sorted from far to near every
   frame, so that they blend correctly over one another. What to draw and where is decided in src/world/cloud-detail.js; how the whole cloud
   system fits together is in docs/CLOUDS.md.
   Uses: util/util.js, util/away.js, world/engine-world.js, render/glory.js (your shadow and the rings round it), THREE (three.js r128, loaded from index.html).
     On Ultra also render/ultra/core.js (the air), clouds.js (HIDE_GLSL) and post.js (SW.ultra.small).
   Used by: world/cloud-detail.js.

   On Ultra (the shader's ULTRA) the puffs are drawn after the volumetric clouds, straight into the bright picture: they compare their distance
   with the scene's themselves, which also softens where they meet a slope or a tree, take the haze of Ultra's air, and hide behind the
   volumetric clouds.

   How a puff gets its look:
   - Its shape comes from one of 8 tiles in a texture made here in code: 4 round billows (cumulus, fog) and 4 torn, stringy ones (wisps).
     A tile holds how thick the puff is (red) and which way its surface faces (green, blue).
   - Its edge is torn by a second texture of fine fibres, laid over it at its own size. That is the cotton candy. A finer layer of the same
     fibres fades in between the CLOSE distances, so a cloud shows more detail the nearer you get.
   - Its light is worked out once by cloud-detail.js (how much cloud the sun shines through to reach it); the surface direction then adds
     the light and shade of the single billows.
   On Max (the shader's MAX as well) fog is smoother and thins out over a longer way before it meets the ground or a tree.
   The plain version (fine = false: phones and PC Low) leaves out the fibres and the billows' light: one texture read a pixel instead of three. */
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth, hash, makeRand } = U;

  /* ---------- Numbers to tune ---------- */
  const TILES = { fine: 256, plain: 128 }, // px: one tile of the shape texture (4 across, 2 down)
    FIBRE = 256, // px: the fibre texture; it repeats
    CLOSE = [120, 700]; // m: the finest fibres are all there at the first distance and gone at the second
  // Colours in linear light, before tone mapping (1.3 is the flat white of the distant clouds).
  const LIT = [3.4, 3.35, 3.28], // the sunlit side: a warm white
    SHADE = [0.36, 0.47, 0.68], // the underside: a soft blue grey
    BLUSH = [0.08, 0.0, 0.03], // added where light turns to shade: a hint of pink
    ULTRA = { LIT: [2.3, 2.25, 2.16], SHADE: [0.62, 0.74, 0.92] }; // the same two on Ultra, to match its volumetric clouds

  /* ---------- Textures ---------- */
  // The dots of a texture, four bytes each: the fibres' (what: 'fibres') or the shapes', size px to a side (of a tile). Uses nothing but its arguments, for
  // a worker gets its text (util/away.js).
  function dots({ clamp, lerp, smooth, hash, makeRand }, what, size) {
    // Smooth noise that repeats every p cells, 0..1; salt picks another pattern.
    function tileNoise(x, y, p, salt) {
      const ix = Math.floor(x),
        iy = Math.floor(y),
        fx = x - ix,
        fy = y - iy,
        ux = fx * fx * (3 - 2 * fx),
        uy = fy * fy * (3 - 2 * fy),
        at = (i, j) => hash((((i % p) + p) % p) * 7 + salt, (((j % p) + p) % p) * 11 + salt * 3);
      return lerp(lerp(at(ix, iy), at(ix + 1, iy), ux), lerp(at(ix, iy + 1), at(ix + 1, iy + 1), ux), uy);
    }
    // Layers of that noise, each twice as fine and half as strong. ridged: thin bright lines instead of blobs.
    function layers(x, y, p, n, salt, ridged) {
      let sum = 0,
        a = 0.5,
        total = 0;
      for (let i = 0, f = 1; i < n; i++, f *= 2, a *= 0.5) {
        const v = tileNoise(x * f, y * f, p * f, salt + i);
        sum += a * (ridged ? 1 - Math.abs(2 * v - 1) : v);
        total += a;
      }
      return sum / total;
    }
    const byte = v => clamp(Math.round(v * 255), 0, 255);
    // Fibres: red = soft lumps, green = long curling threads, blue = fine fuzz.
    function drawFibres(FIBRE) {
      const data = new Uint8Array(FIBRE * FIBRE * 4);
      for (let y = 0, i = 0; y < FIBRE; y++)
        for (let x = 0; x < FIBRE; x++, i += 4) {
          const u = (x / FIBRE) * 4,
            v = (y / FIBRE) * 4,
            bend = 1.1 * layers(u, v, 4, 3, 41);
          data[i] = byte(layers(u + 0.6 * bend, v, 4, 5, 3));
          data[i + 1] = byte(Math.pow(layers(u + bend, v * 3 + 2 * bend, 12, 3, 17, true), 1.6));
          data[i + 2] = byte(layers(u * 4 + bend, v * 4, 16, 3, 29));
          data[i + 3] = 255;
        }
      return data;
    }
    /* A round billow: a heap of soft balls, big ones in the middle and small ones round the edge, bent out of shape by noise so that no circle
       shows. Writes its height (its thickness as seen from the front) at every pixel into H. */
    function heapHeights(H, TILE, rnd, salt) {
      const balls = [];
      for (let k = 0; k < 40; k++) {
        const out = Math.sqrt(k / 40) * 0.3, // how far from the middle, as a share of the tile
          a = k * 2.4 + rnd() * 1.2; // (2.4 rad: the balls spiral out evenly)
        balls.push({ x: 0.5 + out * Math.cos(a), y: 0.5 + out * Math.sin(a), r: lerp(0.2, 0.09, k / 40) * (0.75 + 0.5 * rnd()) });
      }
      for (let y = 0; y < TILE; y++)
        for (let x = 0; x < TILE; x++) {
          const u = (x + 0.5) / TILE,
            v = (y + 0.5) / TILE,
            bu = u + 0.1 * (layers(u * 6, v * 6, 64, 3, salt) - 0.5),
            bv = v + 0.1 * (layers(u * 6 + 20, v * 6, 64, 3, salt + 5) - 0.5);
          let sum = 0;
          for (const b of balls) {
            const dx = bu - b.x,
              dy = bv - b.y,
              q = 1 - (dx * dx + dy * dy) / (b.r * b.r);
            if (q > 0) sum += Math.pow(q * b.r, 3); // (cubes: the highest ball rules, and where two meet they flow into each other)
          }
          H[y * TILE + x] = Math.cbrt(sum) * smooth(0.5, 0.22, Math.hypot(u - 0.5, v - 0.5));
        }
    }
    // A torn wisp: loose lumps pulled out along the tile's x, thinning away at the ends.
    function wispHeights(H, TILE, salt) {
      for (let y = 0; y < TILE; y++)
        for (let x = 0; x < TILE; x++) {
          const u = (x + 0.5) / TILE - 0.5,
            v = (y + 0.5) / TILE - 0.5,
            curl = layers(u * 4 + 5, v * 4 + 5, 64, 4, salt) - 0.5,
            lump = layers(u * 4 + 9 + curl * 1.1, v * 8 + 9 + curl * 1.6, 64, 5, salt + 7),
            edge = smooth(0.5, 0.04, Math.hypot(u + curl * 0.12, (v + curl * 0.45) * 1.3));
          H[y * TILE + x] = 0.26 * edge * smooth(0.22, 0.8, lump * (0.7 + 0.5 * edge));
        }
    }
    // The 8 shape tiles: 0..3 round billows, 4..7 wisps.
    function drawShapes(TILE) {
      const w = TILE * 4,
        data = new Uint8Array(w * TILE * 2 * 4),
        H = new Float32Array(TILE * TILE);
      for (let k = 0; k < 8; k++) {
        const wisp = k >= 4;
        if (wisp) wispHeights(H, TILE, 50 + k * 31);
        else heapHeights(H, TILE, makeRand(11 + k * 7), 70 + k * 13);
        const at = (x, y) => H[clamp(y, 0, TILE - 1) * TILE + clamp(x, 0, TILE - 1)],
          steep = wisp ? 3 : 4,
          e = TILE / 85; // px: how far to either side the slope is measured
        for (let y = 0; y < TILE; y++)
          for (let x = 0; x < TILE; x++) {
            // which way the surface faces: from the heights a little to either side, so that it stays soft
            const s = Math.round(e),
              nx = ((at(x - s, y) - at(x + s, y)) * TILE * steep) / (8 * s),
              ny = ((at(x, y - s) - at(x, y + s)) * TILE * steep) / (8 * s),
              len = Math.sqrt(nx * nx + ny * ny + 1),
              rim = smooth(0.5, 0.42, Math.hypot((x + 0.5) / TILE - 0.5, (y + 0.5) / TILE - 0.5)), // nothing at the tile's border
              i = (((k >> 2) * TILE + y) * w + (k & 3) * TILE + x) * 4;
            data[i] = byte(rim * (1 - Math.exp(-at(x, y) * (wisp ? 8 : 7))));
            data[i + 1] = byte(0.5 + (0.5 * nx) / len);
            data[i + 2] = byte(0.5 + (0.5 * ny) / len);
            data[i + 3] = 255;
          }
      }
      return data;
    }
    return what === 'fibres' ? drawFibres(size) : drawShapes(size);
  }
  function dataTexture(data, w, h, repeat) {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    t.swShared = true;
    return t;
  }
  // Made once, while a site is loading (about 0.4 s on a computer for the fine ones, a fifth of that for the plain ones), then kept.
  const made = {};
  const tile = fine => (fine ? TILES.fine : TILES.plain),
    keepShapes = (fine, data) => (made[fine] = dataTexture(data, tile(fine) * 4, tile(fine) * 2, false)),
    keepFibres = data => (made.fibres = dataTexture(data, FIBRE, FIBRE, true)),
    shapeTex = fine => made[fine] || keepShapes(fine, dots(U, 'shapes', tile(fine))),
    fibreTex = () => made.fibres || keepFibres(dots(U, 'fibres', FIBRE));
  // Have a worker do it beforehand
  async function ahead(fine) {
    const [shapes, fibres] = await Promise.all([
      !made[fine] && SW.away.run(dots, 'shapes', tile(fine)),
      fine && !made.fibres && SW.away.run(dots, 'fibres', FIBRE)
    ]);
    if (shapes && !made[fine]) keepShapes(fine, shapes);
    if (fibres && !made.fibres) keepFibres(fibres);
  }

  /* ---------- Shader ---------- */
  const VERT = `
attribute vec4 iPos;    // centre (m), width (m)
attribute vec4 iShape;  // height (m), tile 0..7, turn (rad), kind: 0 = round, 1 = a wisp, 2 = fog (both lie along that turn)
attribute vec4 iLook;   // opacity, sunlight 0..1, height of the cloud's flat base (m; under -1000: none), random number 0..1
attribute vec4 iGround; // ground height under the centre (m; under -1000: far below), its slope along x and z, haze 0..1
uniform vec3 uSun; uniform vec3 uFog; // uFog: density, and the distances (m) between which the finest fibres fade out
varying vec2 vP; varying vec2 vTile; varying vec4 vLook; varying vec3 vWorld; varying vec4 vGround; varying vec3 vSun; varying vec3 vFar;
#ifdef ULTRA
  varying float vZ; // distance along the view (m)
  varying float vDim; // Max: how dark it is in a big cloud's shade, where the sky's light is missing too, 0..1
  //HIDE
#endif
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vec3 toCam = cameraPosition - iPos.xyz;
  float dist = max(length(toCam), 0.001);
  toCam /= dist;
  // The billboard faces the camera. Round puffs stay upright, so they do not roll with your head; a wisp keeps its own direction in the air.
  vec3 axis = iShape.w > 0.5 ? vec3(cos(iShape.z), 0.0, sin(iShape.z)) : vec3(toCam.z + 1e-4, 0.0, -toCam.x);
  vec3 side = axis - dot(axis, toCam) * toCam;
  float along = iShape.w > 0.5 ? clamp(length(side), 0.35, 1.0) : 1.0; // a wisp seen end on is short
  side = normalize(side);
  vec3 up = cross(toCam, side);
  float tall = mix(iShape.x, iPos.w, (iShape.w > 0.5 && iShape.w < 1.5 ? 0.35 : 0.8) * toCam.y * toCam.y); // from straight above or below you see its depth
  vWorld = iPos.xyz + side * position.x * iPos.w * along + up * position.y * tall;
  // Round puffs turn their picture inside the billboard; the sun's direction turns the same way.
  float c = 1.0, s = 0.0;
  if (iShape.w < 0.5) { c = cos(iShape.z); s = sin(iShape.z); }
  vP = vec2(c * position.x + s * position.y, c * position.y - s * position.x);
  vec2 sun = vec2(dot(uSun, side), dot(uSun, up));
  vSun = vec3(c * sun.x + s * sun.y, c * sun.y - s * sun.x, dot(uSun, toCam));
  float row = step(3.5, iShape.y);
  vTile = vec2(iShape.y - 4.0 * row, row);
  vLook = iLook;
  vLook.x *= smoothstep(0.1, 0.5, dist / iPos.w); // a puff thins out as the camera moves into it: its flat picture never cuts through the view
  vGround = vec4(iGround.x + dot(iGround.yz, vWorld.xz - iPos.xz), iGround.w, iShape.w, 0.0);
  float hazy = uFog.x * dist;
  vFar = vec3(1.0 - smoothstep(uFog.y, uFog.z, dist), 1.0 - exp(-hazy * hazy), iPos.w);
  vec4 mvPosition = viewMatrix * vec4(vWorld, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #ifdef ULTRA
    vZ = -mvPosition.z;
    vLook.x *= swClear(cameraPosition, mix(iPos.xyz, vWorld, 0.5));
    float under = swUnder(iPos.xyz, uSun); vLook.y *= 1.0 - 0.7 * under;
    #ifdef MAX
      // thin fog lies flat: from far above you look through less of it, and in the shadow of a cloud it is hardly there (it would only be a grey smear)
      if (iShape.w > 1.5) vLook.x *= (1.0 - 0.6 * smoothstep(250.0, 1000.0, cameraPosition.y - iPos.y)) * (1.0 - 0.55 * under);
    #endif
    vDim = 1.0 - 0.5 * under * smoothstep(uMap.w - 420.0, uMap.w - 60.0, iPos.y);
  #endif
  #include <logdepthbuf_vertex>
}`;
  const FRAG = `
uniform sampler2D tShape; uniform sampler2D tFibre; uniform float uTime;
uniform vec3 uLit; uniform vec3 uShade; uniform vec3 uBlush; uniform vec3 uHaze; uniform vec3 uSun;
varying vec2 vP; varying vec2 vTile; varying vec4 vLook; varying vec3 vWorld; varying vec4 vGround; varying vec3 vSun; varying vec3 vFar;
${SW.glory.GLSL}#ifdef ULTRA
  uniform sampler2D tDepth; uniform float uFar; uniform vec2 uPx; varying float vZ; varying float vDim;
  //AIR
#endif
#include <common>
#include <logdepthbuf_pars_fragment>
void main() {
  if (max(abs(vP.x), abs(vP.y)) > 0.496) discard;
  #ifdef ULTRA
    float room = pow(uFar + 1.0, texture2D(tDepth, gl_FragCoord.xy * uPx).r) - 1.0 - vZ; // m to the solid thing behind
    if (room <= 0.0) discard;
  #endif
  vec2 p = vP;
  #ifdef FINE
    // The fibres lie over the puff at a size of their own and creep slowly, so the edge keeps changing. They also pull the shape itself about.
    vec2 q = vP * max(vFar.z / 95.0, 1.6) + vLook.w * vec2(7.3, 3.1) + uTime * vec2(0.004, 0.0025);
    vec3 fib = texture2D(tFibre, q * 0.5).rgb;
    p = clamp(p + (fib.rb - 0.5) * (vGround.z > 0.5 && vGround.z < 1.5 ? 0.07 : 0.2), -0.496, 0.496);
  #endif
  #ifdef MAX
    // (which copy of the shape is told by the puff's size on the screen: left to the chip, the fibres' bends make it jump from pixel to pixel)
    vec4 shape = textureLod(tShape, (vTile + p + 0.5) * vec2(0.25, 0.5), clamp(log2(max(length(dFdx(vP)), length(dFdy(vP))) * TILE_PX), 0.0, 3.0) + (vGround.z > 0.5 ? SOFT : 1.6));
  #elif defined(ULTRA)
    // (a softer copy of the shape, or its outline looks cut out with scissors against the volumetric clouds; wisps the softest)
    vec4 shape = texture2D(tShape, (vTile + p + 0.5) * vec2(0.25, 0.5), vGround.z > 0.5 ? SOFT : 1.6);
  #else
    vec4 shape = texture2D(tShape, (vTile + p + 0.5) * vec2(0.25, 0.5));
  #endif
  float thick = shape.r, light = vLook.y;
  #ifdef FINE
    float tear = mix(fib.r, 1.0 - fib.g, vGround.z > 0.5 ? 0.3 : 0.35);
    if (vFar.x > 0.0) {
      vec3 fine = texture2D(tFibre, q * 2.3 + 0.37).rgb;
      tear = mix(tear, 0.62 * tear + 0.38 * (0.5 * fine.b + 0.5 * (1.0 - fine.g)), vFar.x);
    }
    float fluff = (tear - 0.42) * 2.2;
    float torn = vGround.z > 1.5 ? 0.45 : 0.62;
    #ifdef ULTRA
      #ifdef MAX
        if (vGround.z > 1.5) torn = 0.2;
      #endif
      if (vGround.z > 0.5 && vGround.z < 1.5) torn = 0.4; // (a wisp torn as hard as on High looks like splinters in the bright picture)
    #endif
    thick -= (fluff + 0.25) * (1.0 - thick) * torn;
    vec3 n = vec3(shape.gb * 2.0 - 1.0, 0.0);
    n.z = sqrt(max(0.0, 1.0 - dot(n.xy, n.xy)));
    light = light * (0.78 + 0.5 * dot(n, vSun)) - 0.12 * fluff * light;
  #endif
  float a = smoothstep(0.02, vGround.z > 0.5 ? 0.95 : 0.6, thick) * vLook.x; // (wisps and fog stay thin)
  if (vLook.z > -1000.0) a *= smoothstep(-34.0, 26.0, vWorld.y - vLook.z + 40.0 * (thick - 0.5)); // the flat, slightly ragged base
  if (vGround.x > -1000.0) a *= smoothstep(-6.0, 26.0, vWorld.y - vGround.x); // no hard line where a puff meets the ground
  #ifdef ULTRA
    #ifdef MAX
      a *= smoothstep(0.0, vGround.z > 1.5 ? 60.0 : 24.0, room) * (vGround.z > 1.5 ? 0.85 : 1.0);
    #else
      a *= smoothstep(0.0, 18.0, room);
    #endif
    a *= vGround.z > 0.5 ? 0.62 * smoothstep(0.0, 0.9, a) : smoothstep(0.0, 0.35, a); // softer: the bright picture shows thin edges more
  #endif
  if (a < 0.004) discard;
  light = clamp(light, 0.0, 1.0);
  vec3 col = swGlory(mix(uShade, uLit, light) + uBlush * 4.0 * light * (1.0 - light), swGloFlat(vWorld, cameraPosition), // (the glider's shadow and the rings round it)
  #ifdef ULTRA
    light, ${SW.glory.LOOK.SHADOW.bright.toFixed(2)});
  #else
    min(light * ${SW.glory.LOOK.PUFFS.toFixed(1)}, 1.2), ${SW.glory.LOOK.SHADOW.flat.toFixed(2)});
  #endif
  #ifdef MAX
    col *= vDim;
  #endif
  #ifdef FINE
    // Looking toward the sun, thin edges glow.
    float toward = max(0.0, dot(normalize(vWorld - cameraPosition), uSun));
    col += uLit * 0.35 * pow(toward, 10.0) * (1.0 - a) * vLook.y;
  #endif
  gl_FragColor = vec4(col, a);
  #include <logdepthbuf_fragment>
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  #ifdef ULTRA
    vec3 way = vWorld - cameraPosition; float m = length(way); way /= m;
    vec3 air = swTau(way, m);
    gl_FragColor.rgb = gl_FragColor.rgb * exp(-air) + swScatter(air, way);
  #else
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, vFar.y * vGround.y); // (three.js r128 lays its haze over the finished colour too)
  #endif
}`;

  /* ---------- The mesh ----------
     make(max, fine): a mesh for up to max puffs. Every frame: start(), put() for each puff, then finish(camera). */
  const SIZE = 16; // numbers per puff, in the order of the shader's iPos, iShape, iLook, iGround
  const NAMES = ['iPos', 'iShape', 'iLook', 'iGround'];
  function make(max, fine) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const drawn = NAMES.map(name => {
      const at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      at.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, at);
      return at;
    });
    geo.instanceCount = 0;
    const uniforms = {
      tShape: { value: shapeTex(fine) },
      tFibre: { value: fine ? fibreTex() : null },
      uTime: { value: 0 },
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uLit: { value: new THREE.Vector3(...LIT) },
      uShade: { value: new THREE.Vector3(...SHADE) },
      uBlush: { value: new THREE.Vector3(...BLUSH) },
      uHaze: { value: new THREE.Color(1, 1, 1) },
      uFog: { value: new THREE.Vector3(0, CLOSE[0], CLOSE[1]) },
      ...SW.glory.U
    };
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms,
      defines: fine ? { FINE: 1 } : {},
      transparent: true,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    // Ultra on or off: another shader, other colours, and a layer of its own that render/ultra/post.js draws last.
    let ultra = false,
      best = false; // Max
    const _rgb = new THREE.Vector3(),
      rgb = c => _rgb.set(c.r, c.g, c.b);
    function setUltra(on, max) {
      if (on === ultra && max === best) return;
      ultra = on;
      best = max;
      const G = SW.ultra;
      if (on) {
        const { uAir, uSunD, uSunC, uDusk } = G.SHARED;
        Object.assign(uniforms, { uAir, uSunD, uSunC, uDusk }, G.clouds.U, G.small.uniforms);
        mat.vertexShader = VERT.replace('//HIDE', () => G.clouds.HIDE_GLSL);
        mat.fragmentShader = FRAG.replace('//AIR', () => G.GLSL);
        mat.defines.ULTRA = 1;
        mat.defines.SOFT = '2.2'; // (how much softer a copy of the shape wisps and fog use)
        if (max) Object.assign(mat.defines, { MAX: 1, TILE_PX: TILES.fine.toFixed(1) });
        else delete mat.defines.MAX;
      } else {
        mat.vertexShader = VERT;
        mat.fragmentShader = FRAG;
        delete mat.defines.ULTRA;
        delete mat.defines.MAX;
      }
      uniforms.uBlush.value.set(...(max ? [0, 0, 0] : BLUSH));
      mat.depthTest = !on;
      mat.needsUpdate = true;
      mesh.layers.set(on ? G.small.layer : 0);
    }
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.name = 'near clouds';

    const puffs = new Float32Array(max * SIZE),
      order = new Float64Array(max),
      ahead = new THREE.Vector3();
    let n = 0;
    const start = () => {
      n = 0;
    };
    /* One puff. x, y, z: its centre; w, h: width and height (m); tile 0..7; turn (rad); kind: 0 round, 1 wisp, 2 fog;
       alpha 0..1; light 0..1; base: the cloud's flat base (m) or -1e4; r: a random number 0..1; ground, gx, gz: the ground under it and its
       slope, or -1e4; haze: how much of the air's haze lies over it, 0..1. */
    function put(x, y, z, w, h, tile, turn, kind, alpha, light, base, r, ground, gx, gz, haze) {
      if (n >= max || alpha < 0.01) return;
      const i = n++ * SIZE;
      puffs[i] = x;
      puffs[i + 1] = y;
      puffs[i + 2] = z;
      puffs[i + 3] = w;
      puffs[i + 4] = h;
      puffs[i + 5] = tile;
      puffs[i + 6] = turn;
      puffs[i + 7] = kind;
      puffs[i + 8] = alpha;
      puffs[i + 9] = light;
      puffs[i + 10] = base;
      puffs[i + 11] = r;
      puffs[i + 12] = ground;
      puffs[i + 13] = gx;
      puffs[i + 14] = gz;
      puffs[i + 15] = haze;
    }
    /* Sorts the puffs from far to near and hands them to the graphics chip. */
    function finish(camera, time, sun, haze, fog) {
      setUltra(!!(SW.ultra && SW.ultra.on), !!(SW.ultra && SW.ultra.max));
      // the two sides' colours, in the light of the hour (E.air: 1, 1, 1 but for a Full day)
      uniforms.uLit.value.set(...(ultra ? ULTRA.LIT : LIT)).multiply(rgb(SW.engine.air.cloudLit));
      uniforms.uShade.value.set(...(ultra ? ULTRA.SHADE : SHADE)).multiply(rgb(SW.engine.air.cloudShade));
      mesh.visible = n > 0;
      geo.instanceCount = n;
      if (!n) return;
      const c = camera.position;
      // One number a puff: its distance (dm) times 8192, plus its place in the list; sorting plain numbers is quick.
      for (let k = 0; k < n; k++) {
        const i = k * SIZE;
        order[k] = Math.floor(10 * Math.hypot(puffs[i] - c.x, puffs[i + 1] - c.y, puffs[i + 2] - c.z)) * 8192 + k;
      }
      const sorted = order.subarray(0, n).sort();
      for (let k = 0; k < n; k++) {
        const from = (sorted[n - 1 - k] % 8192) * SIZE;
        for (let a = 0; a < 4; a++) {
          const out = drawn[a].array,
            o = k * 4,
            i = from + a * 4;
          out[o] = puffs[i];
          out[o + 1] = puffs[i + 1];
          out[o + 2] = puffs[i + 2];
          out[o + 3] = puffs[i + 3];
        }
      }
      for (const at of drawn) {
        at.updateRange.count = n * 4;
        at.needsUpdate = true;
      }
      uniforms.uTime.value = time % 4000;
      uniforms.uSun.value.copy(sun);
      uniforms.uHaze.value.copy(haze);
      uniforms.uFog.value.x = fog;
      /* three.js draws see-through things from far to near by where each one stands. This mesh is everywhere round the camera, so it is stood
         1,500 m ahead: after the distant clouds, before name tags and other see-through things that are closer. (The shader ignores it.) */
      mesh.position.copy(c).addScaledVector(camera.getWorldDirection(ahead), 1500);
    }
    function dispose() {
      geo.dispose();
      mat.dispose();
    }
    return { mesh, start, put, finish, dispose, max, fine, count: () => n, puffs, SIZE };
  }

  SW.cloudPuffs = { ahead, make, LIT, SHADE };
})();
