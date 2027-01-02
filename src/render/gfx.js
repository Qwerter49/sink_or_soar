/* Ground Horny: graphics. Procedural surface detail for terrain and rocks (rock, grass and snow
   patterns blended by slope and colour, projected from three sides so cliffs never stretch, with
   per-pixel bump lighting), a post-processing chain (bloom, colour grade, vignette) and the
   High / Low quality setting. Everything is generated in code: no image downloads.
   Uses: world/engine-world.js, util/util.js, render/cloud-shade.js, render/gfx-options.js and turn-view.js (not in the Arcade, which loads this file too),
     THREE (three.js r128, loaded from index.html).
   Used by: world/engine-world.js, world/grass.js, render/glider-model.js, app/run-state.js, render/ground-shadow.js, ui/menus.js,
     dev/dev-screen.js, app/main-loop.js.
*/
(function () {
  'use strict';
  const E = SW.engine,
    { scene, camera, sun } = E; // (E.renderer is null until the first world is built on a phone: engine-world.js startRenderer)
  const X = (SW.gfx = { quality: 'high' });
  const MOBILE = !!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches);

  /* ---------- Tileable detail texture: R = rock, G = grass, B = snow ---------- */
  function th(ix, iy, p) {
    ix = ((ix % p) + p) % p;
    iy = ((iy % p) + p) % p;
    return SW.util.hash(ix * 7 + 13, iy * 11 + 5);
  }
  function tnoise(x, y, p) {
    const ix = Math.floor(x),
      iy = Math.floor(y),
      fx = x - ix,
      fy = y - iy,
      ux = fx * fx * (3 - 2 * fx),
      uy = fy * fy * (3 - 2 * fy);
    const a = th(ix, iy, p),
      b = th(ix + 1, iy, p),
      c = th(ix, iy + 1, p),
      d = th(ix + 1, iy + 1, p);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function tfbm(x, y, p, oct, ridged) {
    let s = 0,
      a = 0.5,
      f = 1,
      norm = 0;
    for (let i = 0; i < oct; i++) {
      let n = tnoise(x * f, y * f, p * f);
      if (ridged) n = 1 - Math.abs(n * 2 - 1);
      s += a * n;
      norm += a;
      a *= 0.5;
      f *= 2;
    }
    return s / norm;
  }
  const SIZE = 512,
    BASE = 8;
  // Made the first time High graphics draw a piece of ground: drawing it is slow, and the phone build (always Low) never needs it.
  let detailMade = null;
  const detailTex = () => detailMade || (detailMade = drawDetail());
  function drawDetail() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = SIZE;
    const g = cv.getContext('2d'),
      img = g.createImageData(SIZE, SIZE);
    if (!img || !img.data) return new THREE.CanvasTexture(cv);
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const u = (x / SIZE) * BASE,
          v = (y / SIZE) * BASE;
        // Rock: ridged cracks over blotchy stone with faint strata.
        const crack = tfbm(u * 1.5, v * 1.5, BASE * 1.5, 3, true);
        const blot = tfbm(u + 3.1, v + 7.7, BASE, 4, false);
        const strata = 0.5 + 0.5 * Math.sin((v * 2.2 + blot * 2.5) * Math.PI);
        const big = tfbm(u * 0.5 + 1.7, v * 0.5, BASE * 0.5, 4, false);
        const rock = 0.2 + 0.3 * blot + 0.28 * big + 0.34 * Math.pow(crack, 4) - 0.14 * strata;
        // Grass: clumpy patches with fine speckle.
        const clump = tfbm(u * 2 + 11, v * 2, BASE * 2, 4, false),
          speck = tnoise(u * 16 + 5, v * 16, BASE * 16);
        const grass = 0.32 + 0.56 * clump + 0.12 * speck;
        // Snow: soft wind ripples.
        const rip = 0.5 + 0.5 * Math.sin((u * 3 + tfbm(u, v + 9, BASE, 3, false) * 3) * Math.PI);
        const snow = 0.45 + 0.25 * rip * tfbm(u + 20, v, BASE, 3, false) + 0.2 * tnoise(u * 12, v * 12 + 3, BASE * 12);
        const i = (y * SIZE + x) * 4;
        img.data[i] = Math.max(0, Math.min(255, rock * 255));
        img.data[i + 1] = Math.max(0, Math.min(255, grass * 255));
        img.data[i + 2] = Math.max(0, Math.min(255, snow * 255));
        img.data[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    E.sharpen(t);
    t.swShared = true;
    return t;
  }

  /* ---------- Terrain / rock material ---------- */
  const SHARED = { uBump: { value: 1 } };
  const PARS = `uniform sampler2D tDetail; uniform float uScaleA; uniform float uScaleB; uniform float uFade; uniform float uBump; uniform float uBumpK;
varying vec3 vGPos; varying vec3 vGNor;
vec3 gTri(vec3 p, vec3 w) {
  vec3 c = texture2D(tDetail, p.xz).rgb * w.y;
  if (w.x > 0.04) c += texture2D(tDetail, p.zy).rgb * w.x;
  if (w.z > 0.04) c += texture2D(tDetail, p.xy).rgb * w.z;
  return c;
}
vec3 gPerturb(vec3 sp, vec3 sn, vec2 dh) {
  vec3 sx = dFdx(sp), sy = dFdy(sp), r1 = cross(sy, sn), r2 = cross(sn, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
  return normalize(abs(det) * sn - grad);
}
`;
  const DETAIL = `
  vec3 gw = pow(abs(normalize(vGNor)), vec3(4.0)); gw /= (gw.x + gw.y + gw.z);
  float gDist = length(vGPos - cameraPosition);
  float gFade = 1.0 - smoothstep(uFade * 0.35, uFade, gDist);
  vec3 dA = gTri(vGPos * uScaleA, gw), dB = dA;
  if (gFade > 0.0) dB = gTri(vGPos * uScaleB, gw);
  float steep = smoothstep(0.86, 0.6, normalize(vGNor).y);
  float lumC = dot(vColor.rgb, vec3(0.3333));
  float snowW = smoothstep(0.5, 0.78, lumC) * (1.0 - steep);
  vec3 wts = vec3(steep, (1.0 - steep) * (1.0 - snowW), snowW);
  float hA = dot(dA, wts), hB = dot(dB, wts);
  float gH = mix(hA, (hA + hB) * 0.5, gFade);
  float macro = texture2D(tDetail, vGPos.xz * uScaleA * 0.05).g;
  diffuseColor.rgb *= (0.86 + 0.28 * macro) * mix(1.0, 0.64 + 0.72 * gH, mix(0.35, 1.0, gFade));
`;
  function terrainMaterial(o) {
    const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 8, specular: new THREE.Color(0x0a0a0a) });
    m.extensions = { derivatives: true };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, {
        tDetail: { value: detailTex() },
        uScaleA: { value: o.scaleA },
        uScaleB: { value: o.scaleB },
        uFade: { value: o.fade },
        uBumpK: { value: o.bump },
        uBump: SHARED.uBump
      });
      sh.vertexShader =
        'varying vec3 vGPos; varying vec3 vGNor;\n' +
        sh.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n  vGPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vGNor = normalize(mat3(modelMatrix) * objectNormal);'
        );
      sh.fragmentShader =
        PARS +
        sh.fragmentShader.replace('#include <map_fragment>', DETAIL).replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
  if (uBump * uBumpK > 0.0) { float hb = hA; normal = gPerturb(-vViewPosition, normal, vec2(dFdx(hb), dFdy(hb)) * uBump * uBumpK * gFade * (0.25 + 0.75 * steep)); }`
        );
    };
    m.customProgramCacheKey = () => 'gh-terrain-v1';
    return SW.cloudShade.add(m);
  }
  // Each terrain or rock mesh keeps its cheap Low material and gets a High one; setQuality swaps them.
  const swaps = [];
  X.applyTo = (mesh, which) => {
    const hi = X.terrainMaterial(which);
    swaps.push({ mesh, lo: mesh.material, hi });
    if (X.quality === 'high') mesh.material = ultraGround() || hi;
    return hi;
  };
  /* A mesh that a world built, with a material of its own (hi) for High. Ultra dresses it from its Low one (ultra/surface.js), as it does everything that
     a world builds. */
  X.applyOwn = (mesh, hi) => {
    swaps.push({ mesh, lo: mesh.material, hi, own: true });
    if (X.quality === 'high' && !ultraGround()) mesh.material = hi;
  };
  // Called when a world is thrown away (group: the world's), so that its meshes, and the whole map behind them, leave the memory.
  X.forget = group => {
    for (let i = swaps.length - 1; i >= 0; i--) {
      let o = swaps[i].mesh;
      while (o && o !== group) o = o.parent;
      if (o) swaps.splice(i, 1);
    }
  };
  const ultraGround = () => (SW.ultra && SW.ultra.on ? SW.ultra.groundMaterial() : null);
  function swapAll() {
    for (let i = swaps.length - 1; i >= 0; i--) {
      const w = swaps[i];
      let o = w.mesh;
      while (o.parent) o = o.parent;
      if (o !== scene) {
        swaps.splice(i, 1);
        continue;
      }
      if (w.own && X.quality === 'high' && ultraGround()) continue;
      w.mesh.material = X.quality === 'high' ? ultraGround() || w.hi : w.lo;
    }
  }
  X.terrainMaterial = which =>
    which === 'far'
      ? terrainMaterial({ scaleA: 1 / 90, scaleB: 1 / 30, fade: 6000, bump: 0 })
      : which === 'rock'
        ? terrainMaterial({ scaleA: 1 / 24, scaleB: 1 / 9, fade: 600, bump: 1.8 })
        : terrainMaterial({ scaleA: 1 / 30, scaleB: 1 / 11, fade: 700, bump: 1.3 });

  /* ---------- Post-processing ---------- */
  const FINAL = {
    uniforms: { tDiffuse: { value: null }, uVig: { value: 0.32 }, uSat: { value: 1.1 }, uContrast: { value: 1.06 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uVig; uniform float uSat; uniform float uContrast; varying vec2 vUv;
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c *= mix(vec3(0.97, 0.99, 1.04), vec3(1.04, 1.0, 0.95), smoothstep(0.1, 0.8, l));
  c = toSRGB(clamp(c, 0.0, 1.0));
  c = clamp((c - 0.5) * uContrast + 0.5, 0.0, 1.0);
  vec2 d = vUv - 0.5; c *= 1.0 - uVig * smoothstep(0.35, 0.85, length(d * vec2(1.25, 1.0)));
  gl_FragColor = vec4(c, 1.0);
}`
  };
  let composer = null,
    bloom = null,
    grade = null; // the last pass: colours and dark corners
  function buildComposer() {
    if (composer || !THREE.EffectComposer || !THREE.RenderPass || !THREE.UnrealBloomPass || !THREE.ShaderPass) return composer;
    const renderer = E.renderer;
    try {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      const opts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat };
      const rt =
        renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget
          ? new THREE.WebGLMultisampleRenderTarget(size.x, size.y, opts)
          : new THREE.WebGLRenderTarget(size.x, size.y, opts);
      composer = new THREE.EffectComposer(renderer, rt);
      composer.addPass(new THREE.RenderPass(scene, camera));
      bloom = new THREE.UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.32, 0.55, 0.86);
      composer.addPass(bloom);
      composer.addPass((grade = new THREE.ShaderPass(FINAL)));
    } catch (e) {
      composer = null;
    }
    return composer;
  }
  function resize() {
    if (!composer) return;
    composer.setPixelRatio(E.renderer.getPixelRatio());
    composer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', resize);

  /* Before render(), once the camera has its place: Max paints the big pictures it needs a piece at a time. True: there is more to come, so draw nothing
     and ask again in the next frame (render/ultra/core.js). preparing: what it said last. */
  X.preparing = false;
  X.prepare = () => (X.preparing = !!(SW.ultra && SW.ultra.on) && SW.ultra.prepare());
  X.render = () => {
    if (E.completeView) E.completeView(); // what is in front of the camera and not built yet (src/world/engine-world.js; the Arcade has none)
    if (SW.glory) SW.glory.frame(); // where the glider's shadow and its rings fall on the clouds (src/render/glory.js; the Arcade has none)
    if (SW.cloudDetail) SW.cloudDetail.frame(); // the clouds near the camera, now that it has its final place (src/world/cloud-detail.js)
    if (SW.ultra && SW.ultra.on) return SW.ultra.render();
    if (X.quality === 'high' && composer) composer.render();
    else E.renderer.render(scene, camera);
    if (SW.turnView) SW.turnView.over(); // soft edges in a fast turn (src/render/turn-view.js; the Arcade has none)
  };
  /* The separate settings (render/gfx-options.js). own(name, plain): the player's pick, or what the level has; the Arcade has no such settings and
     always gets plain. */
  const own = (name, plain) => (SW.gfxOptions ? SW.gfxOptions.get(name) : plain);
  const SHADOW_PX = { low: 1024, medium: 2048, high: 4096 }; // the shadow picture's side: 260 m of ground round the glider
  const pixels = () => window.devicePixelRatio || 1; // the screen's own pixels to one of the page's
  // The level's own resolution, in drawn pixels to one of the page's. A phone finds its own (phoneAuto in render/gfx-options.js; not in the Arcade).
  X.autoRatio = () => {
    const phone = SW.gfxOptions && SW.gfxOptions.phoneAuto;
    return phone && phone.on() ? pixels() * phone.share() : Math.min(pixels(), X.level() === 'low' ? 1 : 1.5);
  };
  // The level in use: 'max', 'ultra', 'high' or 'low'. The phone graphics are always Low; a computer that can't do Ultra gets High.
  X.level = () => {
    if (X.picked === 'low' || !SW.FEAT.highGfx) return 'low';
    const ultra = (X.picked === 'ultra' || X.picked === 'max') && SW.ultra && (SW.ultra.on || !E.renderer);
    return ultra ? X.picked : 'high';
  };
  X.shadowsOn = true;
  /* Shadows off without touching the materials: three.js would build every one of them again for a world with no shadow in it, up to a minute on Max.
     So the picture is no longer drawn, and its matrix puts every place in the world outside it, where nothing is in shadow. */
  function setShadows(size) {
    const S = sun.shadow,
      px = SHADOW_PX[size];
    X.shadowsOn = S.autoUpdate = !!px;
    if (px === S.mapSize.x && S.map) return;
    if (px) S.mapSize.set(px, px);
    else S.matrix.set(0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 1);
    if (S.map) S.map.dispose();
    S.map = null; // (made again at the next frame that draws shadows)
  }
  // Sets the graphics level, and the separate settings on top of it. Also called after every change of one of those.
  X.setQuality = q => {
    X.picked = q;
    // 'ultra' and 'max' are High with src/render/ultra/ on top: X.quality stays 'high' there, SW.ultra.on and SW.ultra.max tell them apart
    X.quality = q === 'low' || !SW.FEAT.highGfx ? 'low' : 'high'; // the phone build is always Low: no bloom pass, detail shader or 2048 shadow map
    const high = X.quality === 'high';
    let ultra = false;
    SHARED.uBump.value = high ? 1 : 0;
    if (E.renderer) {
      for (const w of swaps) if (w.own && w.mesh.material === w.hi) w.mesh.material = w.lo;
      if (SW.ultra) ultra = SW.ultra.set(q === 'ultra' || q === 'max', q === 'max');
      const share = own('resolution', 'auto');
      const ratio = share === 'auto' ? X.autoRatio() : pixels() * share,
        now = E.renderer.getSize(new THREE.Vector2());
      // (only when it changes: it empties the picture, which has to stay on the screen while Max gets ready)
      if (E.renderer.getPixelRatio() !== ratio || now.x !== window.innerWidth || now.y !== window.innerHeight) {
        E.renderer.setPixelRatio(ratio);
        E.renderer.setSize(window.innerWidth, window.innerHeight, false);
      }
      if (SW.PHONE && SW.gfxOptions && E.renderer.resetState) E.renderer.resetState(); // (the offsets on the ground go by the resolution: steadyOffsets, world/engine-world.js)
    }
    setShadows(own('shadows', ultra ? 'high' : high ? 'medium' : 'low'));
    if (high && E.renderer) buildComposer();
    if (composer) {
      bloom.enabled = own('glow', true);
      grade.uniforms.uVig.value = own('film', true) ? FINAL.uniforms.uVig.value : 0;
    }
    swapAll();
    resize();
    if (SW.gfxOptions) SW.gfxOptions.apply();
  };
  // What this device can pick from (LEVEL in GRAPHICS SETTINGS), best first, and what it starts on.
  // (Functions: SW.ultra loads after this file.)
  // Max is only for who picks it: it asks for a strong graphics card.
  X.levels = () => (SW.ultra && SW.ultra.able() ? ['max', 'ultra', 'high', 'low'] : ['high', 'low']);
  X.defaultQuality = () => (MOBILE || !SW.FEAT.highGfx ? 'low' : X.levels().find(l => l !== 'max'));
})();
