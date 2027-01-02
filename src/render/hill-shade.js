/* The hills' shadows in the picture, for a Full day (docs/FULL-DAY.md, step 4) and the training hills' morning (render/day-light.js).
   world/hill-shadows.js works out, once for a site, what stands between
   each spot of the land and the sun; here the graphics chip reads that for every corner of everything it draws, and takes the sun's light away
   where a hill is in the way. The light of the sky stays, so a shaded valley is dim and blue, not black.

   One rule for everything: the ground near and far, treetops, trees, houses, the cliff, the ramp and the gliders ask the same map with the same
   sun (E.SUN_DIR), so their shadows always meet, on phones as on Max. It counts how high a thing is, too: a tall tree or a glider can be in the sun
   over ground that is in the shade.

   How it reaches every material: three.js builds its shaders from named pieces (THREE.ShaderChunk). The pieces that all lit materials share get a few
   lines more here, before anything is drawn:
     in the vertex shader     vHill = how much of the sun this corner gets, 0..1 (swHillSun, and swUnderFog from render/valley-fog.js)
     in the fragment shader   swHill() = the same for this dot; the sun's lamp x that, the sky's light x swHillSky(that)
   A shader that reads directionalLights[0] or hemisphereLights[0] itself (some of render/ultra/) has to do the same.
   Any other flight has uHillK.y = 0, and then swHill() is exactly 1: nothing changes.

   What it costs: one look into a small picture for each corner; about 5 MB on the graphics chip, and half a second of work (a few ms a frame) when
   the first Full day of a visit begins.

   To change: EDGE (how soft the shadows' edges are), SKY (how dark they are), A_FRAME (ms of work a frame), FADE.
   Uses: render/valley-fog.js (load it before), world/hill-shadows.js, world/engine-world.js (E.siteParts: the height grids), sim/day.js, util/util.js, THREE (three.js r128, index.html).
   Used by: render/day-light.js (frame, off, at), render/valley-fog.js (firstSun), render/ultra/ (swHill and swHillSky in the shaders). Tests: tests/full-day.cjs. */
(function () {
  'use strict';
  const EDGE = {
    least: 2.5, // m: from full sun to full shade, up and down a wall
    wide: 0.009, // and this much more for each metre to the hill that throws the shadow: the sun is half a degree wide
    lift: 1, // m: things count as this much higher than they are, or ground that is only just in the sun would be speckled
    /* m: each place asks the map this far on toward the sun, and allows for the way back. It leaves out what stands nearer than that, because the
       map has one height for a place: right at a cliff that is somewhere half way up the rock, and the foot of a sunlit wall would count as under the ground. */
    ahead: 20
  };
  const SKY = 0.75; // the share of the sky's light that is left in a hill's shadow: the hill also hides the brightest part of the sky, round the sun
  /* The ground and the treetops on High and Ultra shine a little (three.js's Phong), which is right under a high sun. Toward a low one that shine
     grows into a sheen like wet sand, which no wood or field has: it goes down to `least` between these heights of the sun (degrees). */
  const SHINE = { full: 45, gone: 18, least: 0.08 };
  const A_FRAME = { phone: 7, computer: 9 }, // ms
    FADE = 0.6; // s: the shadows come in this softly when the map is ready
  const NOON = (SW.day.SUNRISE + SW.day.SUNSET) / 2;

  /* ---------- The shader pieces ----------
     Plain objects and typed arrays, because three.js copies its own vectors and textures for each material: this way all share these. */
  const LEVELS = 3, // height grids: all the land, the valley, round launch
    picture = { 0: null, length: 1 }, // the map, a THREE.DataTexture when it is ready
    // x: tan of the sun's height, y: how much the shadows count, 0..1, z: 0 in the morning, 1 in the afternoon, w: how much of its shine the land keeps
    K = { x: 1, y: 0, z: 0, w: 1 },
    ON = { x: 0, y: 0, z: 0, w: 0 }; // from a place to where it asks the map (EDGE.ahead), m
  const U = {
    tHill: { value: picture },
    uHillK: { value: K },
    uHillOn: { value: ON },
    uHillBox: { value: new Float32Array(4 * LEVELS) }, // where each grid lies: x0, z0, x1, z1 (m)
    uHillUV: { value: new Float32Array(4 * LEVELS) } // from a place to its dot in the map: x and z times these, plus these
  };
  const VERTEX = `
varying float vHill;
uniform highp sampler2D tHill[1]; uniform highp vec4 uHillK; uniform highp vec4 uHillOn; uniform highp vec4 uHillBox[${LEVELS}]; uniform highp vec4 uHillUV[${LEVELS}];
float swHillSun(highp vec3 p) { // how much of the sun the hills leave at the place p, 0..1
  if (uHillK.y <= 0.0) return 1.0;
  p += uHillOn.xyz;
  int k = 0;
  for (int i = 1; i < ${LEVELS}; i++) if (all(greaterThan(p.xz, uHillBox[i].xy)) && all(lessThan(p.xz, uHillBox[i].zw))) k = i; // the finest grid that has it
  highp vec4 day = texture2D(tHill[0], clamp(p.xz, uHillBox[k].xy, uHillBox[k].zw) * uHillUV[k].xy + uHillUV[k].zw);
  highp vec2 wall = uHillK.z < 0.5 ? day.rg : day.ba; // what stands between here and the sun: its height, how far off it is
  highp float reach = wall.x - wall.y * uHillK.x, soft = ${EDGE.least.toFixed(2)} + ${EDGE.wide.toFixed(4)} * abs(wall.y);
  return mix(1.0, smoothstep(-soft, 0.0, p.y - reach), uHillK.y);
}
`;
  const CORNER = `
	{ vec4 hill = vec4( transformed, 1.0 );
	#ifdef USE_INSTANCING
		hill = instanceMatrix * hill;
	#endif
	hill = modelMatrix * hill;
	vHill = swHillSun( hill.xyz ) * swUnderFog( hill.xyz ); } // (in the shade of the hills, or under the valley's morning fog)
#ifdef LAMBERT
	vIndirectFront *= swHillSky( vHill );
	#ifdef DOUBLE_SIDED
		vIndirectBack *= swHillSky( vHill );
	#endif
#endif
`,
    SKY_LEFT = `float swHillSky(float lit) { return ${SKY.toFixed(2)} + ${(1 - SKY).toFixed(2)} * lit; } // the sky's light here, 0..1
`;
  const C = THREE.ShaderChunk;
  function swap(name, from, to) {
    if (!C[name].includes(from)) console.error('hill-shade.js: three.js changed its piece ' + name);
    C[name] = C[name].replace(from, () => to);
  }
  C.shadowmap_pars_vertex = VERTEX + SW.valleyFog.UNDER + SKY_LEFT + C.shadowmap_pars_vertex;
  C.shadowmap_vertex += CORNER;
  const READ = `varying float vHill; uniform highp vec4 uHillK;
float swHill() { return vHill > 0.999 ? 1.0 : vHill; } // (the chip works it out between the corners, where 1 can come out as 0.9999999)
`;
  C.shadowmap_pars_fragment = READ + SKY_LEFT + C.shadowmap_pars_fragment;
  // Materials lit in every dot (Phong and the like), then those lit at their corners (Lambert)
  const LAMP = 'getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );';
  swap('lights_fragment_begin', LAMP, LAMP + '\n\t\tdirectLight.color *= swHill();');
  C.lights_fragment_begin += `
#if defined( RE_IndirectDiffuse )
	irradiance *= swHillSky( swHill() );
#endif
#ifdef PHONG
	reflectedLight.directSpecular *= uHillK.w; // (SHINE)
#endif
`;
  swap('shadowmask_pars_fragment', 'return shadow;', 'shadow *= swHill();\n\treturn shadow;');
  for (const k of ['lambert', 'phong', 'standard', 'physical', 'toon'])
    if (THREE.ShaderLib[k]) Object.assign(THREE.ShaderLib[k].uniforms, U);

  /* ---------- The map ----------
     One picture with the grids one under another. A dot holds four half floats: the wall's height and how far off it is (m), for the morning and for
     the afternoon. */
  let work = null, // the working out under way
    heights = null, // the ground that the map is for
    parts = null, // the grids in it, from the coarsest to the finest: { x0, z0, x1, z1, sx, sz (m), w, h (dots), y: its first row in the picture }
    ready = 0, // how many halves of the day are done
    map = null, // the THREE.DataTexture
    size = null; // of the picture, in dots
  const real = new Float32Array(1),
    bits = new Uint32Array(real.buffer);
  // A number as a half float (16 bits), and back. Nearer to 0 than 0.0001 becomes 0.
  function toHalf(v) {
    if (v < 0) return -v < 1e-4 ? 0 : 0x8000 | toHalf(-v);
    if (v < 1e-4) return 0;
    real[0] = Math.min(v, 65000);
    return (bits[0] >> 13) - 0x1c000;
  }
  function fromHalf(h) {
    if (!h) return 0;
    if (h & 0x8000) return -fromHalf(h & 0x7fff);
    bits[0] = (h + 0x1c000) << 13;
    return real[0];
  }
  function begin() {
    const { near, mid, far } = SW.engine.siteParts();
    heights = near.h;
    if (map) map.dispose();
    map = parts = null;
    ready = 0;
    work = allOf([far, mid, near].filter(grid => grid.known)); // (not every site has the middle grid: the training hills have two)
  }
  // The heights of the whole map first (the engine has only those that were asked for), then the shadows
  function* allOf(grids) {
    for (const grid of grids) while (!SW.engine.fillRow(grid)) yield;
    yield* SW.hillShadows.walk(
      grids,
      hour => SW.dayLight.sunDirection(hour, new THREE.Vector3()),
      { sunrise: SW.day.SUNRISE, noon: NOON, sunset: SW.day.SUNSET },
      keep,
      SW.engine.world.lateSun // (a site whose cliffs face the evening sun)
    );
  }
  // Takes what walk() found for a half day into the picture, a grid at a time
  function* keep(which, layers) {
    if (!map) {
      lay(layers);
      map = new THREE.DataTexture(new Uint16Array(size.w * size.h * 4), size.w, size.h, THREE.RGBAFormat, THREE.HalfFloatType);
      map.minFilter = map.magFilter = THREE.LinearFilter;
    }
    const data = map.image.data,
      wall = [0, 0];
    for (const [k, L] of layers.entries()) {
      const { y } = parts[k];
      for (let iz = 0; iz < L.h; iz++)
        for (let ix = 0; ix < L.w; ix++) {
          SW.hillShadows.result(L, iz * L.w + ix, wall);
          const to = ((y + iz) * size.w + ix) * 4 + 2 * which;
          data[to] = toHalf(wall[0]);
          data[to + 1] = toHalf(wall[1]);
        }
      yield;
    }
    map.needsUpdate = true;
    ready = which + 1;
  }
  // Where each grid goes in the picture, for the shader and for at()
  function lay(layers) {
    size = { w: Math.max(...layers.map(L => L.w)), h: layers.reduce((n, L) => n + L.h, 0) };
    let y = 0;
    U.uHillBox.value.fill(0); // (a site with fewer grids than the one before: a box of nothing is asked for no place)
    parts = layers.map(({ x0, z0, sx, sz, w, h }, k) => {
      const part = { x0, z0, x1: x0 + (w - 1) * sx, z1: z0 + (h - 1) * sz, sx, sz, w, h, y };
      U.uHillBox.value.set([x0, z0, part.x1, part.z1], 4 * k);
      U.uHillUV.value.set([1 / (sx * size.w), 1 / (sz * size.h), (0.5 - x0 / sx) / size.w, (y + 0.5 - z0 / sz) / size.h], 4 * k);
      y += h;
      return part;
    });
  }

  /* ---------- Each frame of a Full day ---------- */
  let last = 0; // when the frame before was (ms)
  // Can this graphics chip read half floats at the corners? All since about 2015 can.
  function able({ capabilities: caps, extensions }) {
    return (
      caps.maxVertexTextures > 0 &&
      (caps.isWebGL2 || !!(extensions.get('OES_texture_half_float') && extensions.get('OES_texture_half_float_linear')))
    );
  }
  // The sun stands at `sun` (toward it) at `hour`. ms: how long the working out may take now.
  function frame(hour, sun, ms = SW.PHONE ? A_FRAME.phone : A_FRAME.computer) {
    const E = SW.engine,
      afternoon = hour < NOON ? 0 : 1,
      now = performance.now(),
      dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!able(E.renderer)) return; // (no hill shadows)
    if (heights !== E.siteParts().near.h) begin();
    while (work && performance.now() - now < ms) if (work.next().done) work = null;
    picture[0] = map;
    const level = Math.hypot(sun.x, sun.z);
    K.x = sun.y / level;
    ON.x = (EDGE.ahead * sun.x) / level;
    ON.y = EDGE.ahead * K.x + EDGE.lift;
    ON.z = (EDGE.ahead * sun.z) / level;
    K.y = ready > afternoon ? Math.min(1, K.y + dt / FADE) : 0;
    K.z = afternoon;
    K.w = SW.util.lerp(SHINE.least, 1, SW.util.smooth(SHINE.gone, SHINE.full, (Math.atan(K.x) * 180) / Math.PI));
  }
  function off() {
    K.y = 0;
    K.w = 1;
  }
  // All of it now: for tests and pictures.
  function settle(hour, sun) {
    frame(hour, sun, 1e9);
    K.y = ready ? 1 : 0;
  }
  // What stands between (x, z) and the sun, from the map as the shader reads it: [its height, how far off it is] in m. which: 0 morning, 1 afternoon.
  function wallAt(x, z, which) {
    let L = parts[0];
    for (const part of parts) if (x > part.x0 && z > part.z0 && x < part.x1 && z < part.z1) L = part; // the finest grid that has it
    const data = map.image.data,
      fx = SW.util.clamp((x - L.x0) / L.sx, 0, L.w - 1.001),
      fz = SW.util.clamp((z - L.z0) / L.sz, 0, L.h - 1.001),
      ix = Math.floor(fx),
      iz = Math.floor(fz),
      wall = [0, 0];
    for (let q = 0; q < 4; q++) {
      const share = (q & 1 ? fx - ix : 1 - fx + ix) * (q >> 1 ? fz - iz : 1 - fz + iz),
        i = ((L.y + iz + (q >> 1)) * size.w + ix + (q & 1)) * 4 + 2 * which;
      wall[0] += share * fromHalf(data[i]);
      wall[1] += share * fromHalf(data[i + 1]);
    }
    return wall;
  }
  // The same sum as in the shader, for the few things that are coloured by the program itself: how much of the sun a place gets, 0..1.
  function at(x, y, z) {
    if (!K.y) return 1;
    const [high, far] = wallAt(x + ON.x, z + ON.z, K.z),
      soft = EDGE.least + EDGE.wide * Math.abs(far);
    return SW.util.lerp(1, SW.util.smooth(-soft, 0, y + ON.y - (high - far * K.x)), K.y);
  }
  /* The hour when the sun first shines on a place, y m above the sea; null while the map isn't ready. The sun of the morning climbs steadily, so the
     hour is the one when it stands as high as the top of what is in the way. */
  function firstSun(x, y, z) {
    if (!ready) return null;
    const [high, far] = wallAt(x, z, 0),
      up = far > 1 ? (Math.atan2(high - y, far) * 180) / Math.PI : 0;
    let [early, late] = [SW.day.SUNRISE, NOON];
    for (let i = 0; i < 9; i++) {
      const mid = (early + late) / 2;
      if (SW.day.sunAt(mid).el < up) early = mid;
      else late = mid;
    }
    return (early + late) / 2;
  }

  SW.hillShade = { frame, off, settle, at, firstSun, SKY, uniforms: U };
})();
