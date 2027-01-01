/* Ultra graphics, the core: what every part of it shares. Computers only (index.html loads this folder only for the PC graphics).
   Ultra is one level above High, and Max is Ultra with more of everything (SW.ultra.max; "The switch" below). Its parts, one file each:
     core.js      the switch, the light and air of the day, and the haze in every material (this file)
     textures.js  surface patterns (grass, rock, soil, treetops, leaves), drawn by the graphics chip at start-up
     clouds.js    volumetric cumulus where the game's own clouds are, and their shadows
     post.js      the picture: HDR, contact shading, clouds and sunbeams, glow, film response
     tree-air.js  how the leaves move: with the wind and the lift that are really there
     forest.js    trees and treetops made of leaves
     ground.js    ground, rock and building surfaces, grass
     craft.js     the glider's and pilot's materials
     Max only: lens.js (a steady picture built up over frames, the meter, the film), sunlight.js (the glider's true shadow, the world's shadows,
     light in the shade), farshade.js (the shadows of trees and houses farther off), contact.js (contact shading), around.js (what smooth things
     mirror)
     craft-*.js   Max only: the detailed glider and pilot (craft-max.js puts them in place)

   The air. One formula gives the sky's colour and the haze over the ground, so the horizon has no seam. x is how much of the view the air
   along it fills, per colour: 1 - exp(-(blue scattering by the air + grey scattering by haze) x path). Air scatters blue most, so far hills
   turn blue and a long path (the horizon) goes white. The numbers to change are in AIR below; Max has some of its own (AIR.max): there the
   haze is a layer with a lid just over cloud base, and AIR.max.clear says how clear the air and how blue the sky is.

   How it reaches every material: three.js builds its materials' shaders from named pieces (THREE.ShaderChunk) when they are first drawn. The
   fog pieces are replaced here, and the shared values are added to the built-in materials' uniform lists. three.js copies vectors in those
   lists but keeps plain objects and typed arrays as they are, so SHARED is one set of values for all of them. While Ultra is off, uAir.x is 0
   and the fog is the ordinary one.
   Uses: world/engine-world.js, render/gfx.js, THREE (three.js r128, loaded from index.html).
   Used by: the rest of this folder, render/gfx.js, render/cloud-shade.js, world/engine-world.js.
*/
(function () {
  'use strict';
  const E = SW.engine;
  const AIR = {
    blue: [5.8e-6, 13.5e-6, 33.1e-6], // 1/m: scattering of red, green and blue by clean air (real values)
    air: 8000, // m: the height over which clean air thins out
    haze: 1.7e-5, // 1/m: scattering by haze at the valley floor. Up: milky summer day; down: crisp autumn day
    hazeTop: 750, // m: the height over which the haze thins out
    floor: 200, // m: height of the valley floor above the sea
    bright: 2.2, // how bright the lit air is, against sunlight of 3 (sun.intensity)
    knee: 1.55, // up: a darker, bluer horizon
    /* On Max the haze is evenly mixed by the thermals from the valley up to a lid just over cloud base, and gone soon above it.
       clear: how clear the air is and how blue the sky, 0..1: 0 a milky summer day, 1 the clearest day after a cold front. One number for every map;
       what it does is in CLEAR. deep: how much more blue the sky has than the air before the land, x; low: up: the pale band along the horizon is
       lower and bluer. */
    max: { clear: 0.9, deep: 1.5625, low: 0.0512, haze: 1.9e-5, lid: 1750, fade: 260, light: [2.02, 2.36, 2.8], knee: 0.95 } // haze: 1/m, at clear 0; m over the valley floor; m: how soon it is gone over the lid; the lit air's colour
  };
  // What clear air is, next to a milky day: each goes from the first number at clear 0 to the second at clear 1
  const clearer = (a, b) => a + (b - a) * AIR.max.clear,
    CLEAR = {
      haze: clearer(1, 0.05), // x AIR.max.haze
      thin: clearer(0, 0.6), // how much less blue the air itself lays over the land (as world.maxAir's thin)
      light: [clearer(1, 0.8), clearer(1, 0.94), clearer(1, 1.1)] // x AIR.max.light
    };
  const VIEW = [28000, 39000], // m: and into the same colour between these distances: nothing is drawn past 40 km (engine-world.js, camera)
    EDGE = 5000; // m: Max, over this last stretch the land fades into the horizon's colour, so that you do not see where the map ends
  const xyz = (x, y, z, w) => ({ x, y, z, w }); // (a plain object, so that three.js does not copy it)
  const SHARED = {
    uAir: { value: xyz(0, AIR.haze, AIR.hazeTop, 0) }, // x: 0 off, 1 Ultra, 2 Max (and 2 + how much thinner the air of a high world is: world.maxAir); y: haze, z: its height, w: the camera's height over the floor
    uSunD: { value: xyz(0, 1, 0) }, // toward the sun, for light and shade
    uDisc: { value: xyz(0, 1, 0) }, // toward its disc and the glow round it: the same, but it can be below the horizon (render/day-light.js)
    uSunC: { value: xyz(1, 1, 1) }, // the lit air's colour x brightness
    /* The hour of a Full day (render/day-light.js), as shares of midday's light; every other flight: 1, 1 and 0, which change nothing. */
    uSunK: { value: xyz(1, 1, 1, 1) }, // sunlight; w: how much of it level ground gets
    uSkyK: { value: xyz(1, 1, 1) }, // light of the open sky
    uLeafK: { value: xyz(1, 1, 1) }, // for leaves and blades: they stand up into a low sun as they are, so they do not get the lamp's extra strength for flat ground (catch)
    uDusk: { value: xyz(0, 0, 0, 0) }, // the warm light along the horizon under a low sun; w: how much of it takes uSunC's place there (swAirC below)
    uTwilight: { value: xyz(0, 0, 0, 0) }, // the rose light of twilight, and in w how much of it there is (render/day-sky.js)
    uBelt: SW.daySky.uniforms.uBelt,
    uLand: { value: xyz(0, 0, 0, 0) }, // Max: the middle of all the land that is drawn (x, z) and half its size (z, w: along x, along z), m; 0: no edge to hide
    uCamM: { value: new Float32Array(9) }, // turns view directions into world directions
    uTime: { value: 0 } // s
  };

  const DUSK = {
    away: 0.25, // the share of the warm light opposite the sun
    high: 0.3, // how far up it reaches (sine of the angle)
    bright: 2.1, // how bright it is, next to the lit air's 2.2 (AIR.bright)
    dim: 0.7 // 0..1: how much of what your eyes open up in dim light (day-light.js, eye) the sky does not take part in: it is bright anyway
  };

  const DAWN = { share: 0.85, bright: 1.25 }; // a sunrise world's sky: how much of it covers the air's colour, and how bright it is
  const SHUT = 0.26; // how bright a sky is that clouds have closed, next to the lit air

  // The colour and the clearness of the air: swAir(d, m) for a path of m metres along the world direction d.
  const GLSL = `
uniform vec4 uAir; uniform vec3 uSunD; uniform vec3 uDisc; uniform vec3 uSunC; uniform vec4 uDusk;
#ifndef SW_AIR
#define SW_AIR
${SW.daySky.TWILIGHT}
const vec3 SW_BLUE_ = vec3(${AIR.blue.map(v => v.toExponential(3)).join(', ')});
#define SW_BLUE (uAir.x > 2.0 ? SW_BLUE_ * (3.0 - uAir.x) : SW_BLUE_)
float swGlow(float mu) { mu = max(mu, 0.0); return 1.0 + 0.55 * pow(mu, 5.0) + 1.6 * pow(mu, 48.0) + 4.0 * pow(mu, 700.0); }
vec3 swAirC(vec3 d) { // the lit air's colour in the direction d. With a low sun it is warm: most under the sun, less all round the horizon and higher up
  float toward = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(uSunD.xz + 1e-5));
  return swTwilight(mix(uSunC, uDusk.rgb, uDusk.a * mix(${DUSK.away.toFixed(2)}, 1.0, toward * toward) * exp(-max(d.y, 0.0) / ${DUSK.high.toFixed(2)})), d, toward);
}
float swSunward(vec3 d) { // how nearly d points at the sun. Once it has set, the haze before the land no longer glows round it, or it would shine through the hills
  float mu = dot(d, uDisc);
  if (uDisc.y < 0.0) mu -= smoothstep(0.0, 0.015, -uDisc.y) * clamp(-6.0 * (d.y + 0.012), 0.0, 0.2);
  return mu;
}
vec3 swScatter(vec3 tau, vec3 d) {
  vec3 x = 1.0 - exp(-tau);
  return swAirC(d) * swGlow(swSunward(d)) * x / (1.0 + (uAir.x > 1.5 ? ${AIR.max.knee.toFixed(2)} : ${AIR.knee.toFixed(2)}) * x);
}
const float SW_FADE = ${AIR.max.fade.toFixed(1)};
vec3 swTau(vec3 d, float m) { // up to a point m metres away
  if (uAir.x > 1.5) { // Max: even up to the lid, thinning out over it
    float a = uAir.w, b = a + d.y * m, e = exp(-max(a - uAir.z, 0.0) / SW_FADE);
    if (abs(b - a) > 1.0) e = (min(b, uAir.z) - min(a, uAir.z) + SW_FADE * (e - exp(-max(b - uAir.z, 0.0) / SW_FADE))) / (b - a);
    return SW_BLUE * m + uAir.y * e * m;
  }
  float k = d.y * m / uAir.z, thin = abs(k) > 0.001 ? (1.0 - exp(-clamp(k, -20.0, 20.0))) / k : 1.0;
  return SW_BLUE * m + uAir.y * exp(-uAir.w / uAir.z) * thin * m;
}
vec3 swSky(vec3 d) { // all the way out
  float y = max(d.y, 0.0), long_ = 1.0 / (y + (uAir.x > 1.5 ? ${AIR.max.low.toFixed(4)} : 0.025) * exp(-11.0 * y));
  if (uAir.x > 1.5) return swScatter(SW_BLUE * ${(AIR.air * AIR.max.deep).toFixed(1)} * long_
    + uAir.y * (max(uAir.z - uAir.w, 0.0) + SW_FADE * exp(-max(uAir.w - uAir.z, 0.0) / SW_FADE)) * long_, d);
  return swScatter(SW_BLUE * ${AIR.air.toFixed(1)} * long_ + uAir.y * uAir.z * exp(-uAir.w / uAir.z) * min(long_, 30.0), d);
}
#endif
`;
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float fogDepth;', 'varying float fogDepth; varying vec3 vSwV;');
  C.fog_vertex = C.fog_vertex.replace('fogDepth = - mvPosition.z;', 'fogDepth = - mvPosition.z; vSwV = mvPosition.xyz;');
  C.fog_pars_fragment = C.fog_pars_fragment.replace(
    'varying float fogDepth;',
    'varying float fogDepth; varying vec3 vSwV; uniform mat3 uCamM; uniform vec4 uLand;\n' + GLSL
  );
  C.fog_fragment = C.fog_fragment.replace(
    'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );',
    `if (uAir.x > 0.5) {
    float swM = length(vSwV); vec3 swD = uCamM * (vSwV / max(swM, 1e-3)), swT = swTau(swD, swM);
    // (max: at the rim of a sliver of a triangle far off, colours worked out between its corners can come out under 0: blue specks on the horizon)
    gl_FragColor.rgb = max(gl_FragColor.rgb, 0.0) * exp(-swT) + swScatter(swT, swD);
    if (uLand.z > 0.0 && swM > ${EDGE.toFixed(1)}) { // the edge of the map, never close by
      vec2 swIn = uLand.zw - abs(cameraPosition.xz + swD.xz * swM - uLand.xy); float swRim = max((1.0 - smoothstep(0.0, ${EDGE.toFixed(1)}, min(swIn.x, swIn.y))) * smoothstep(${EDGE.toFixed(1)}, ${(EDGE * 1.6).toFixed(1)}, swM), smoothstep(${VIEW[0].toFixed(1)}, ${VIEW[1].toFixed(1)}, swM));
      if (swRim > 0.0) gl_FragColor.rgb = mix(gl_FragColor.rgb, swSky(vec3(swD.x, 0.0, swD.z)), swRim); }
  } else gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );`
  );
  for (const k of ['basic', 'lambert', 'phong', 'standard', 'physical', 'points', 'sprite', 'dashed', 'toon'])
    if (THREE.ShaderLib[k]) Object.assign(THREE.ShaderLib[k].uniforms, SHARED);

  /* ---------- The switch ----------
     on: Ultra or Max is what the game draws now; max: it is Max. A material whose shader differs on Max is made with own(m, key): its shader is
     then built again when the level changes (read X.max in onBeforeCompile), and key names the shader in three.js's store of programs. */
  const parts = [],
    owned = [];
  let guess = null; // able() before there is a renderer
  const X = (SW.ultra = {
    on: false,
    max: false,
    own(m, key) {
      owned.push(m);
      m.customProgramCacheKey = () => (typeof key === 'function' ? key() : key) + (X.max ? '+max' : '');
      return m;
    },
    AIR,
    SHARED,
    GLSL,
    light, // the light and the air again: a Full day calls it as the sun moves
    parts, // each: { set(on), frame(dt), world() }, all optional. Between Ultra and Max every part is set off, then on again
    /* Can this computer do it: WebGL 2 with drawing into half-float pictures. Slow chips are found out in flight (autoQuality, ui/menus.js). */
    able() {
      const r = E.renderer;
      if (r) return !!(r.capabilities && r.capabilities.isWebGL2 === true && r.extensions.get('EXT_color_buffer_float'));
      if (guess === null) {
        // No world yet, so no renderer (the menu): ask with a small canvas, once, and give it back.
        const gl = document.createElement('canvas').getContext('webgl2'),
          lose = gl && gl.getExtension('WEBGL_lose_context');
        guess = !!(gl && gl.getExtension('EXT_color_buffer_float'));
        if (lose) lose.loseContext();
      }
      return guess;
    },
    set(on, max = false) {
      on = !!on && X.able();
      max = on && !!max;
      if (on === X.on && max === X.max) return on;
      if (on && X.on) for (const p of parts) if (p.set) p.set(false);
      X.on = on;
      X.max = max;
      const r = E.renderer;
      Object.assign(SHARED.uAir.value, { x: on ? (max ? 2 : 1) : 0, y: max ? AIR.max.haze : AIR.haze, z: max ? AIR.max.lid : AIR.hazeTop });
      r.toneMapping = on ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping; // (Ultra's film response is in post.js)
      for (const p of parts) if (p.set) p.set(on);
      if (E.world) light();
      E.scene.traverse(o => {
        for (const m of o.material ? [].concat(o.material) : []) m.needsUpdate = true;
      });
      /* Also those that are not in the scene just now. dispose: three.js otherwise finds the shader it made when the game was on this level
         before, and leaves onBeforeCompile out: what that adds to sh.uniforms for this level only would then be missing. */
      for (const m of owned) {
        m.dispose();
        m.needsUpdate = true;
      }
      return on;
    },
    // A world was built (engine-world.js loadWorld): give its new objects their Ultra look.
    world() {
      markers();
      for (const p of parts) if (p.world) p.world();
      light();
    },
    frame() {
      const now = performance.now() / 1000,
        dt = Math.min(0.1, now - X.t0);
      X.t0 = now;
      SHARED.uTime.value = now % 3600;
      dome.material.uniforms.uVeil.value = SW.day.now.veil;
      dome.material.uniforms.uShut.value = SW.day.now.grey;
      const cam = E.camera;
      cam.updateMatrixWorld();
      SHARED.uCamM.value.set(new THREE.Matrix3().setFromMatrix4(cam.matrixWorld).elements);
      SHARED.uAir.value.w = Math.max(0, cam.matrixWorld.elements[13] - AIR.floor);
      for (const p of parts) if (p.frame) p.frame(dt);
    },
    t0: 0
  });

  /* ---------- Big pictures, a piece at a time ----------
     A level or a map that starts needs big pictures: bark, rock, treetops, the noise in the clouds, the ground seen from above. All of them in one go
     take the graphics card from rest to full load in a single frame. So they are cut into pieces that wait here, and the frame loop has one share of
     them painted in each frame (prepare) before the first picture is drawn; nobody flies meanwhile.
       add(tag, run, size)   run() paints a piece; size: the share of a frame's work it is (1: all of it)
       last(tag, run)        what has to be done after them, also when they are dropped: give back what they were painted from
       drop(tag)             leave out what is still waiting with that tag: what it is for is going away
       step(), finish()      one frame's share, or all at once; both return true when nothing is left
     Who draws without prepare() (tests, tools) gets everything at once. */
  let waiting = [];
  const work = (X.work = {
    add: (tag, run, size = 1) => waiting.push({ tag, run, size }),
    last: (tag, run) => waiting.push({ tag, run, size: 0, always: true }),
    drop(tag) {
      const gone = waiting.filter(w => w.tag === tag);
      waiting = waiting.filter(w => w.tag !== tag);
      for (const w of gone) if (w.always) w.run();
    },
    step(share = 1) {
      if (!waiting.length) return true;
      const r = E.renderer;
      // (what costs nothing still goes with the frame's last piece)
      while (waiting.length && (share > 1e-6 || !waiting[0].size)) {
        const w = waiting.shift();
        share -= w.size;
        w.run();
        r.getContext().flush(); // (each piece is a job of its own for the graphics card)
      }
      r.setRenderTarget(null);
      return !waiting.length;
    },
    finish: () => work.step(Infinity)
  });
  /* For the frame loop, once the camera has its place: paints what has to be there before a picture can be shown, one share of it. Returns true while
     there is more to come: then draw nothing (the last picture stays on the screen), stand still, and call it again in the next frame. */
  X.prepare = () => {
    if (!X.max) return !work.finish();
    return !work.step() || X.country.prepare();
  };

  /* The game's depth is logarithmic, which three.js works out per pixel; the graphics card then cannot tell a hidden pixel before it has shaded
     it. X.quickDepth(sh), for a material's onBeforeCompile, works it out at the corners instead, so hidden pixels cost next to nothing. Right
     only for faces that are small for their distance: leaves, treetops, far ground (a 40 m face 800 m away is off by 0.25 m). */
  X.quickDepth = sh => {
    sh.vertexShader =
      'uniform float logDepthBufFC;\n' +
      sh.vertexShader
        .replace(
          '#include <logdepthbuf_vertex>',
          `#ifdef USE_LOGDEPTHBUF
  if (projectionMatrix[2][3] == -1.0) gl_Position.z = (log2(max(1e-6, gl_Position.w + 1.0)) * logDepthBufFC - 1.0) * gl_Position.w;
#endif`
        )
        .replace('#include <logdepthbuf_pars_vertex>', '');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <logdepthbuf_fragment>', '')
      .replace('#include <logdepthbuf_pars_fragment>', '');
  };

  /* Turnpoint cylinders are thin see-through colour. Laid over light as it is (instead of over the finished picture) the same tint would drown
     the shadows, so in Ultra they are fainter; their rings stay. */
  function markers() {
    for (const t of Object.values((SW.xc && SW.xc.tasks) || {}))
      for (const p of t.points || []) if (p.mat) p.mat.onBeforeCompile = markerShader;
  }
  const markerShader = sh => {
    sh.uniforms.uAir = SHARED.uAir;
    sh.fragmentShader =
      'uniform vec4 uAir;\n' +
      sh.fragmentShader.replace('#include <premultiplied_alpha_fragment>', 'if (uAir.x > 0.5) gl_FragColor.a *= 0.22;');
  };

  /* ---------- The day's light ---------- */
  /* Sunlight is warmer and dimmer the lower the sun; the open sky fills the shade with blue, the ground sends back a little green-brown. Called when
     a world is built and when the level changes, and for every picture of a Full day (render/day-light.js), whose hour colours it all. */
  const MIDDAY = {
    sun: { r: 1, g: 1, b: 1 },
    sky: { r: 1, g: 1, b: 1 },
    warm: { r: 0, g: 0, b: 0 },
    rose: { r: 0, g: 0, b: 0 },
    band: 0,
    blush: 0,
    haze: 1,
    eye: 1,
    flat: 1,
    catch: 1
  };
  // All the land that is drawn: the streamed tiles (terrain-tiles.js), or the far grid of a world without them
  function edge({ tiles: T, far: F }) {
    const s = T ? T.cell * 32 * 2 ** (T.levels - 1) : 0, // m: a root tile
      x0 = T ? T.x0 : F.x0,
      z0 = T ? T.z0 : F.z0,
      x1 = T ? x0 + T.roots[0] * s : F.x1,
      z1 = T ? z0 + T.roots[1] * s : F.z1;
    Object.assign(SHARED.uLand.value, { x: (x0 + x1) / 2, y: (z0 + z1) / 2, z: (x1 - x0) / 2, w: (z1 - z0) / 2 });
  }
  function light() {
    const w = E.world;
    if (!w) return;
    const hemi = E.hemi,
      sun = E.sun;
    if (!X.on) {
      sun.color.copy(SW.util.lin(w.sunColor));
      sun.intensity = w.sunInt;
      hemi.color.copy(SW.util.lin(w.hemi[0]));
      hemi.groundColor.copy(SW.util.lin(w.hemi[1]));
      hemi.intensity = w.hemi[2];
      E.gradSky.visible = !!w.skyGrad;
      E.skyObj.visible = !w.skyGrad;
      dome.visible = false;
      return;
    }
    const s = E.SUN_DIR,
      now = (SW.dayLight && SW.dayLight.now) || MIDDAY,
      { sun: K, sky, warm, rose } = now,
      long_ = 1 / (Math.max(0.05, E.PAINT_SUN.y) + 0.02), // (the midday sun; what a lower one looks like is in K)
      c = AIR.blue.map(b => Math.exp(-b * AIR.air * 0.8 * long_));
    sun.color.setRGB(c[0], c[1], c[2]).multiplyScalar(1 / c[0]);
    sun.intensity = 3.5;
    hemi.color.setRGB(0.5 * sky.r, 0.72 * sky.g, 1.0 * sky.b);
    hemi.groundColor.setRGB(0.16, 0.17, 0.09);
    if (now !== MIDDAY) {
      sun.color.multiply(K).multiplyScalar(now.catch);
      hemi.groundColor.multiply(now.ground);
    }
    hemi.intensity = 0.95;
    Object.assign(SHARED.uSunK.value, { x: K.r, y: K.g, z: K.b, w: now.flat });
    Object.assign(SHARED.uSkyK.value, { x: sky.r, y: sky.g, z: sky.b });
    Object.assign(SHARED.uLeafK.value, { x: 1 / now.catch, y: 1 / now.catch, z: 1 / now.catch });
    const dim = now.eye ** -DUSK.dim,
      dusk = DUSK.bright * dim;
    Object.assign(SHARED.uDusk.value, { x: dusk * warm.r, y: dusk * warm.g, z: dusk * warm.b, w: now.band });
    Object.assign(SHARED.uTwilight.value, { x: dusk * rose.r, y: dusk * rose.g, z: dusk * rose.b, w: now.blush });
    /* world.maxAir (optional, Max only): the air of high mountains. thin: 0..1, how much less air there is than at sea level; haze and lid as in AIR.max */
    const high = (X.max && w.maxAir) || AIR.max;
    if (X.max) {
      // Haze that the hour or the weather brings (now.haze over 1: mornings, overcast) comes on top of the clear day's, as thick as on a milky one
      const more = Math.max(0, now.haze - 1);
      Object.assign(SHARED.uAir.value, {
        x: 2 + Math.max(high.thin || 0, CLEAR.thin / (1 + more)),
        y: Math.min(high.haze, AIR.max.haze * CLEAR.haze) * Math.min(1, now.haze) + high.haze * more,
        z: high.lid
      });
      edge(w);
    } else SHARED.uAir.value.y = AIR.haze * now.haze;
    Object.assign(SHARED.uSunD.value, { x: s.x, y: s.y, z: s.z });
    const { x: dx, y: dy, z: dz } = now === MIDDAY ? s : SW.dayLight.disc;
    Object.assign(SHARED.uDisc.value, { x: dx, y: dy, z: dz });
    const b = AIR.bright,
      [x, y, z] = X.max ? AIR.max.light.map((v, i) => v * CLEAR.light[i]) : [b * 0.86, b * 0.98, b * 1.12];
    Object.assign(SHARED.uSunC.value, { x: x * sky.r * dim, y: y * sky.g * dim, z: z * sky.b * dim });
    const dawn = now === MIDDAY ? null : w.sunrise,
      u = dome.material.uniforms;
    u.uDawnK.value = dawn ? DAWN.share : 0;
    if (dawn) for (const [k, v] of Object.entries(dawn.sky)) u[`uDawn${k[0].toUpperCase()}${k.slice(1)}`].value.copy(SW.util.lin(v));
    E.gradSky.visible = E.skyObj.visible = false;
    dome.visible = true;
  }

  /* ---------- The sky ---------- */
  // A dome round the camera: the air's own colour all the way out, thin high ice cloud, and the sun's disc.
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(15000, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      // uShut: how closed the sky is on a day whose clouds have over-developed, 0..1 (sim/day-weather.js)
      // uVeil: how much of the high ice cloud there is, 0..1 (none in the morning of a Full day)
      // uDawn: a sunrise world's own sky (overhead, 10 degrees up, horizon), laid over the air's colour; uDawnK: how much of it, 0 elsewhere
      uniforms: Object.assign(
        { tNoise: { value: null }, uVeil: { value: 1 }, uShut: { value: 0 }, uDawnK: { value: 0 } },
        { uDawnTop: { value: new THREE.Color() }, uDawnMid: { value: new THREE.Color() }, uDawnHor: { value: new THREE.Color() } },
        SHARED
      ),
      vertexShader: `varying vec3 vD;
#include <common>
void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
gl_Position.z = gl_Position.w * 0.99999; // behind everything
}`,
      fragmentShader: `varying vec3 vD; uniform sampler2D tNoise; uniform float uTime; uniform float uVeil; uniform float uShut; uniform vec4 uSunK;
uniform float uDawnK; uniform vec3 uDawnTop, uDawnMid, uDawnHor;
#include <common>
${GLSL}
void main() {
  vec3 d = normalize(vD), c = swSky(d);
  float mu = dot(d, uDisc);
  if (uDawnK > 0.0) {
    float up = max(d.y, 0.0);
    vec3 g = up < 0.18 ? mix(uDawnHor, uDawnMid, up / 0.18) : mix(uDawnMid, uDawnTop, pow((up - 0.18) / 0.82, 0.7));
    g += uDawnHor * (0.5 * pow(max(mu, 0.0), 24.0) + 0.15 * pow(max(mu, 0.0), 4.0)); // (the glow round the sun)
    c = mix(c, g * ${DAWN.bright.toFixed(2)}, uDawnK);
  }
  if (d.y > 0.02) { // cirrus, ~9 km up: streaks drawn out along the high wind
    vec2 p = d.xz / (d.y + 0.06) + uTime * 0.00004;
    float warp = texture2D(tNoise, p * 0.035).a;
    float s = texture2D(tNoise, vec2(p.x * 0.05 + p.y * 0.03, p.y * 0.26 - p.x * 0.05) + warp * 0.22).a;
    float f = texture2D(tNoise, vec2(p.x * 0.16, p.y * 0.9) + warp * 0.6).a;
    float k = smoothstep(0.46, 0.92, s * 0.72 + f * 0.36) * smoothstep(0.42, 0.68, texture2D(tNoise, p * 0.021 + 0.37).a) * smoothstep(0.02, 0.22, d.y);
    if (uAir.x > 1.5) { // Max: the streaks fall apart into fine fibres, and curl at their ends
      vec2 q = p + vec2(0.0, warp * warp * 1.6);
      float g = texture2D(tNoise, vec2(q.x * 0.33 + q.y * 0.12, q.y * 2.3 - q.x * 0.3) + warp * 0.9).a, h = texture2D(tNoise, vec2(q.x * 0.9, q.y * 5.5 - q.x * 0.5) + warp * 1.7).a;
      k *= 0.35 + 1.25 * smoothstep(0.2, 0.85, g * 0.62 + h * 0.38);
    }
    // (so high up that they glow in the last light, pink, when the ground is in shade)
    c = mix(c, mix(swAirC(d), swAirC(vec3(d.x, 0.0, d.z)), 0.7) * (0.5 + 0.25 * swGlow(mu)), k * 0.42 * uVeil);
  }
  if (uAir.x > 1.5) { // Max: the sun burns out the sky round it, as it does for a camera
    float far = max(1.0 - mu, 0.0); // (half the square of the angle to the sun, rad)
    c += vec3(1.0, 0.95, 0.87) * uSunK.rgb * (22.0 * exp(-far / 9e-5) + 2.2 * exp(-far / 1.2e-3) + 0.45 * exp(-far / 9e-3));
  }
  // (from high up you see sky under the level horizon, down to where the land ends: the sun is gone there)
  c += vec3(60.0, 56.0, 48.0) * uSunK.rgb * smoothstep(0.999955, 0.99998, mu) * smoothstep(-0.02, -0.008, d.y);
  if (uShut > 0.0) { // gray from edge to edge, darker in patches, paler far out
    float up = max(d.y, 0.0); vec2 p = d.xz / (up + 0.14);
    float lumps = 0.6 * texture2D(tNoise, p * 0.03).a + 0.4 * texture2D(tNoise, p * 0.09 + 0.4).a;
    vec3 shut = dot(uSunC, vec3(0.3, 0.6, 0.1)) * vec3(0.8, 0.97, 1.2) * ${SHUT.toFixed(2)};
    c = mix(c, shut * mix(1.25, 0.6 + 0.7 * lumps, smoothstep(0.0, 0.25, up)), uShut * smoothstep(-0.03, 0.02, d.y));
  }
  gl_FragColor = vec4(c, 1.0);
}`
    })
  );
  dome.renderOrder = 1; // last of the solid things: only where nothing else is
  dome.frustumCulled = false;
  dome.visible = false;
  E.scene.add(dome);
  X.dome = dome;
  parts.push({
    frame() {
      dome.position.setFromMatrixPosition(E.camera.matrixWorld);
      dome.material.uniforms.tNoise.value = X.tex.ground;
    }
  });
})();
