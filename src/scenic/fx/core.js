/* Scenic Route, things drawn in the world: the shared part. A copy of src/golden/fx/core.js with calmer colours, so that
   Scenic Route runs without Golden Hour's files. Makes SW.scenicFx (FX inside these files), which every other file in this folder adds its
   piece to.
   Classic script, no build step. Depends only on THREE (three.js r128); it reads SW.gfx.quality when the game is there, but also runs
   on a bare page (tools/scenic-fx-gallery.html shows every piece that way).
   Load order: this file first, then the other files in this folder in any order, all after three.js.
   Used by: the Scenic Route mode.

   How the mode uses the pieces:
     const FX = SW.scenicFx, orbs = FX.orbs({ parent: scene });            // every factory takes { parent, quality } plus its own options
     FX.frame(dt, camera, renderer);                     // once a frame, BEFORE the pieces' update(): the clock and the picture size
     orbs.update(dt, { pilot: S.pos });                    // each piece says what its update needs
     orbs.dispose();                                       // takes it out of the scene and frees its buffers
   quality is 'high' (computers) or 'phone'. Left out, it is 'phone' on touch devices or when the game's graphics are on Low.
   Units are metres and seconds, y is up, and a glider flies towards its own -z, as in the game. */
(function () {
  'use strict';
  const SW = (window.SW = window.SW || {}); // (the game's own; made here only on a bare test page)
  const FX = (SW.scenicFx = SW.scenicFx || {});
  FX.version = 1;

  /* The colours of the mode, as linear light (the shaders convert to the screen). Effects take them from here so that one change recolours
     everything. */
  FX.COLORS = {
    gold: new THREE.Color(1.0, 0.66, 0.26), // warm light: lift, lanterns, a glide that reaches
    amber: new THREE.Color(1.0, 0.28, 0.05), // fire, boost
    rose: new THREE.Color(1.0, 0.14, 0.22), // trail ends, late sunset
    white: new THREE.Color(1.0, 0.72, 0.3), // hot cores: still warm when the picture's film and glow have paled them
    cool: new THREE.Color(0.55, 0.7, 0.9), // a glide that falls short, the planned line by day
    chalk: new THREE.Color(0.93, 0.9, 0.82), // marks on the ground
    dusk: new THREE.Color(0.16, 0.26, 1.0) // the cool colour that sets the warm ones off (beacon before it is lit)
  };

  /* Shared uniforms: every shader in this folder points at these same objects, so FX.frame() updates them all at once.
     time  seconds since the first frame
     px    how many pixels one metre covers at one metre from the camera (sizes points in metres)
     gain  how bright the glowing shaders draw: 1 on High and Low; more on Ultra and Max, whose high dynamic range picture turns
           anything brighter than white into glow (stage.js sets it from SW.gfx.level()) */
  FX.u = { time: { value: 0 }, px: { value: 600 }, gain: { value: 1 } };

  const _size = new THREE.Vector2();
  /* Call once a frame before the pieces' update(). renderer may be left out (the picture height is then taken from the window). */
  FX.frame = function (dt, camera, renderer) {
    FX.u.time.value += dt;
    let h = window.innerHeight || 720;
    if (renderer && renderer.getDrawingBufferSize) h = renderer.getDrawingBufferSize(_size).y;
    const fov = camera && camera.fov ? camera.fov : 60;
    FX.u.px.value = h / (2 * Math.tan((fov * Math.PI) / 360));
  };

  FX.quality = function (opts) {
    if (opts && opts.quality) return opts.quality === 'phone' || opts.quality === 'low' ? 'phone' : 'high';
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches);
    const low = !!(window.SW && SW.gfx && SW.gfx.quality === 'low');
    return coarse || low ? 'phone' : 'high';
  };

  /* A small repeatable random number maker, so that a camp or a flock looks the same every run. */
  FX.rand = function (seed) {
    let a = (seed || 1) >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* A soft round glow, white with the alpha falling off from the middle. Made once, in code (no image file). */
  let glow = null;
  FX.glowTexture = function () {
    if (glow) return glow;
    const n = 64,
      data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const dx = (x + 0.5) / n - 0.5,
          dy = (y + 0.5) / n - 0.5,
          d = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 2),
          a = Math.pow(1 - d, 2.2);
        const i = (y * n + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = 255;
        data[i + 3] = Math.round(a * 255);
      }
    glow = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    glow.magFilter = glow.minFilter = THREE.LinearFilter;
    glow.needsUpdate = true;
    return glow;
  };

  /* Every shader material of this folder is made here. It adds three.js's own pieces for the logarithmic depth buffer, which Ultra and
     Max draw with: without them a shader's depth does not match the ground's, and the effect is hidden wherever ground is behind it.
     The vertex shader's main() must be its last function. */
  FX.shader = function (spec) {
    spec.vertexShader =
      '#include <common>\n#include <logdepthbuf_pars_vertex>\n' + spec.vertexShader.replace(/}\s*$/, '\n#include <logdepthbuf_vertex>\n}');
    spec.fragmentShader =
      '#include <logdepthbuf_pars_fragment>\n' +
      spec.fragmentShader.replace(/void main\(\) {/, 'void main() {\n#include <logdepthbuf_fragment>');
    return new THREE.ShaderMaterial(spec);
  };

  /* The material every glowing shader here starts from: adds its light to the picture, hidden by hills, never writes depth. */
  FX.glowMaterial = function (spec) {
    // every glowing shader is multiplied by the shared gain just before it is written (x 0.4: the shaders' own numbers are written so
    // that 1 is a bright core, and light adds up quickly where sheets and points overlap)
    spec.uniforms = Object.assign({ uGain: FX.u.gain }, spec.uniforms);
    spec.fragmentShader =
      'uniform float uGain;\n' +
      spec.fragmentShader.replace('#include <encodings_fragment>', 'gl_FragColor.rgb *= uGain * 0.4;\n#include <encodings_fragment>');
    return FX.shader(
      Object.assign(
        { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, side: THREE.DoubleSide },
        spec
      )
    );
  };

  /* Adds b's members to a, keeping getters and setters as they are (Object.assign would read them once and copy the values). */
  FX.extend = (a, b) => Object.defineProperties(a, Object.getOwnPropertyDescriptors(b));

  /* What every factory returns is built on this: a group in the scene and a dispose() that frees what was made. */
  FX.piece = function (opts, name) {
    const group = new THREE.Group();
    group.name = 'ghfx-' + name;
    const parent = opts && opts.parent;
    if (parent) parent.add(group);
    return {
      group,
      quality: FX.quality(opts),
      dispose() {
        if (group.parent) group.parent.remove(group);
        group.traverse(o => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
        });
      }
    };
  };

  /* One mesh out of many: bakes each mesh's place and its material's colour into a single geometry with a colour for each corner, so
     that a model of twenty parts is one draw call. The parts must be plain single-colour meshes; they are not added to any scene. The
     result is faceted (each triangle has its own normal). material: extra settings for the one MeshLambertMaterial. */
  FX.mergeMeshes = function (meshes, material) {
    const position = [],
      color = [];
    const v = new THREE.Vector3();
    meshes.forEach(m => {
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry,
        p = g.attributes.position,
        c = m.material.color;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrix);
        position.push(v.x, v.y, v.z);
        color.push(c.r, c.g, c.b);
      }
      if (g !== m.geometry) g.dispose();
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(color), 3));
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshLambertMaterial(Object.assign({ vertexColors: true, side: THREE.DoubleSide }, material)));
  };

  /* Shader text shared by the point effects: a point sized in metres, and a soft round dot. */
  FX.GLSL = {
    pointSize: 'gl_PointSize = min(uMaxPx, uPx * size / max(0.5, -mv.z));',
    softDot: 'vec2 pc = gl_PointCoord - 0.5; float d = length(pc) * 2.0; if (d > 1.0) discard; float dot_ = pow(1.0 - d, 2.0);',
    // the same, drawn as an upright streak: a point squeezed to an eighth of its width
    softStreak:
      'vec2 pc = gl_PointCoord - 0.5; float d = length(vec2(pc.x * 8.0, pc.y)) * 2.0; if (d > 1.0) discard; float dot_ = pow(1.0 - d, 1.5);'
  };
})();
