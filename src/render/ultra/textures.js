/* Ultra graphics: surface patterns. Drawn once by the graphics chip (a few ms), so nothing is downloaded. All of them tile.
   SW.ultra.tex:
     ground   heights: r grass, g rock, b soil and gravel, a soft cloud-like noise (also the cirrus and the patches in the fields)
     groundN  slopes of those heights: rg grass, ba rock (0.5 = flat)
     canopy   a forest from above: rg slope of the treetops, b height (0 the gaps, 1 the tops), a which tree (random)
     leaves   leaf sprays with see-through gaps, 2 x 2 different ones: top row broadleaf, bottom row pine
     tuft     grass blades, 2 x 2 different tufts
   Uses: render/ultra/core.js, util/util.js, THREE. Used by: the other files of this folder.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine;
  // A picture the size of the target, drawn by one fragment shader. Also the workhorse of post.js.
  const quad = new THREE.Mesh(
      new THREE.BufferGeometry()
        .setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
        .setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))
    ),
    flat = new THREE.Camera();
  quad.frustumCulled = false;
  X.pass = (frag, uniforms = {}, more = {}) =>
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'varying vec2 vUv;\n' + frag,
      depthTest: false,
      depthWrite: false,
      fog: false,
      ...more
    });
  X.draw = (mat, target) => {
    const r = E.renderer,
      auto = r.autoClear;
    r.autoClear = false;
    quad.material = mat;
    r.setRenderTarget(target || null);
    r.render(quad, flat);
    r.autoClear = auto;
  };
  /* The same in `pieces` strips. how: at once (X.now), or later, one after another (X.later). after: done behind the last. */
  X.drawInPieces = (mat, target, pieces, how, after = () => {}) => {
    const t = target.texture,
      small = t.generateMipmaps,
      high = Math.ceil(target.height / pieces);
    for (let y = 0; y < target.height; y += high)
      how(() => {
        const last = y + high >= target.height;
        target.scissorTest = true;
        target.scissor.set(0, y, target.width, high);
        t.generateMipmaps = small && last; // (the smaller copies, once, at the end)
        X.draw(mat, target);
        if (!last) return;
        target.scissorTest = false;
        t.generateMipmaps = small;
      });
    how.last(after);
  };
  X.now = run => {
    run();
    E.renderer.getContext().flush();
  };
  X.now.last = run => run();
  // size: the share of a frame's work that a strip is (X.work in core.js)
  X.later = (tag, size) => Object.assign(run => X.work.add(tag, run, size), { last: run => X.work.last(tag, run) });

  // Noise that repeats every p cells.
  const NOISE = `
float h2(vec2 i, float p) { i = mod(i, p); vec3 q = fract(vec3(i.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 i, float p) { return vec2(h2(i, p), h2(i + 57.0, p)); }
float vn(vec2 x, float p) { vec2 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(h2(i, p), h2(i + vec2(1, 0), p), f.x), mix(h2(i + vec2(0, 1), p), h2(i + vec2(1, 1), p), f.x), f.y); }
float fbm(vec2 u, float p, int n) { float s = 0.0, a = 0.5, k = 0.0; for (int i = 0; i < 9; i++) { if (i >= n) break; s += a * vn(u * p, p); k += a; a *= 0.55; p *= 2.0; } return s / k; }
float ridge(vec2 u, float p, int n) { float s = 0.0, a = 0.5, k = 0.0; for (int i = 0; i < 9; i++) { if (i >= n) break; s += a * (1.0 - abs(2.0 * vn(u * p, p) - 1.0)); k += a; a *= 0.55; p *= 2.0; } return s / k; }
vec3 cells(vec2 u, float p, float jit) { // nearest point: distance, distance to the edge of its cell, its number
  vec2 x = u * p, i = floor(x), f = fract(x); float a = 9.0, b = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec2 g = vec2(z, y), o = g + 0.5 + (h22(i + g, p) - 0.5) * jit - f; float d = dot(o, o);
    if (d < a) { b = a; a = d; id = h2(i + g + 11.0, p); } else if (d < b) b = d; }
  return vec3(sqrt(a), sqrt(b) - sqrt(a), id); }
// The same with another count of cells across than up: p cells
float h2p(vec2 i, vec2 p) { return h2(mod(i, p), 4096.0); }
float vnp(vec2 u, vec2 p) { vec2 x = u * p, i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2p(i, p), h2p(i + vec2(1, 0), p), f.x), mix(h2p(i + vec2(0, 1), p), h2p(i + vec2(1, 1), p), f.x), f.y); }
float fbmp(vec2 u, vec2 p, int n) { float s = 0.0, a = 0.5, k = 0.0; for (int i = 0; i < 9; i++) { if (i >= n) break; s += a * vnp(u, p); k += a; a *= 0.55; p *= 2.0; } return s / k; }
vec4 cellsp(vec2 u, vec2 p, float jit) { // as cells, w: another number of the cell
  vec2 x = u * p, i = floor(x), f = fract(x), id = vec2(0.0); float a = 9.0, b = 9.0;
  for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec2 g = vec2(z, y), r = vec2(h2p(i + g, p), h2p(i + g + 57.0, p)), o = g + 0.5 + (r - 0.5) * jit - f; float d = dot(o, o);
    if (d < a) { b = a; a = d; id = vec2(h2p(i + g + 11.0, p), h2p(i + g + 23.0, p)); } else if (d < b) b = d; }
  return vec4(sqrt(a), sqrt(b) - sqrt(a), id); }
`;
  X.NOISE = NOISE;
  // A tiling picture size px wide (and high px high), drawn by the shader frag, which can use NOISE. Returns its target: dispose() gives it back.
  // sharp: how well it is seen at a slant (anisotropy). It is painted over the next frames (X.work), in the order of the calls.
  X.bake = (size, frag, uniforms, high = size, sharp = 8) => {
    const t = new THREE.WebGLRenderTarget(size, high, {
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
      depthBuffer: false
    });
    t.texture.anisotropy = sharp;
    t.texture.swShared = true; // (a world that is taken down leaves it alone: engine-world.js disposeGroup)
    const m = X.pass(NOISE + frag, uniforms);
    X.drawInPieces(m, t, size > 1024 ? 8 : 2, X.later('pictures', size > 1024 ? 1 : 0.5), () => m.dispose());
    return t;
  };
  const bake = (...a) => X.bake(...a).texture;

  function leafPicture(size) {
    /* Drawn on a canvas: a spray is a few forking twigs, each with a loose clump of small leaves (a cell is 2 to 3 m wide on the tree, a leaf
       about 8 cm). The back layer is drawn first and darker. */
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const g = cv.getContext('2d'),
      h = size / 2,
      rnd = SW.util.makeRand(77),
      bell = () => rnd() + rnd() + rnd() - 1.5; // -1.5..1.5, mostly near 0
    function leaf(x, y, turn, len, wid, lit, pine) {
      const warm = rnd();
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.fillStyle = `rgb(${(255 * lit * (0.76 + 0.2 * warm)) | 0},${(255 * lit) | 0},${(255 * lit * (pine ? 0.7 : 0.55)) | 0})`;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(len * 0.45, wid, len, 0);
      g.quadraticCurveTo(len * 0.45, -wid, 0, 0);
      g.fill();
      g.restore();
    }
    for (let cell = 0; cell < 4; cell++) {
      const cx = (cell % 2) * h + h / 2,
        cy = (cell >> 1) * h + h / 2,
        pine = cell > 1,
        clumps = pine ? 15 : 30;
      g.save();
      g.beginPath();
      g.rect(cx - h / 2 + 2, cy - h / 2 + 2, h - 4, h - 4);
      g.clip();
      for (let layer = 0; layer < 3; layer++)
        for (let k = 0; k < clumps; k++) {
          const a = k * 2.39996 + layer * 1.3 + rnd() * 0.5,
            L = h * (pine ? 0.37 : 0.41) * Math.sqrt((k + 0.4) / clumps) * (pine ? 0.8 + 0.3 * rnd() : 0.55 + 0.5 * rnd()),
            x = cx + Math.cos(a) * L,
            y = cy + Math.sin(a) * L,
            tone = 0.42 + 0.17 * layer + 0.14 * (rnd() - 0.5);
          g.strokeStyle = `rgb(${70 + layer * 10},${58 + layer * 8},${46 + layer * 6})`;
          g.lineWidth = size / 420;
          g.beginPath();
          g.moveTo(cx, cy);
          g.quadraticCurveTo(cx + Math.cos(a + 0.4) * L * 0.5, cy + Math.sin(a + 0.4) * L * 0.5, x, y);
          g.stroke();
          if (pine)
            for (let i = 0; i < 46; i++)
              // a tuft of needles round the twig's end
              leaf(x, y, a + bell() * 1.5, h * (0.07 + 0.05 * rnd()), size / 560, tone + 0.3 * (rnd() - 0.5), true);
          else
            for (let i = 0; i < 17; i++) {
              const px = bell() * h * 0.05,
                py = bell() * h * 0.05;
              leaf(
                x + px,
                y + py,
                Math.atan2(py, px) + bell() * 0.9,
                h * (0.026 + 0.018 * rnd()),
                h * (0.009 + 0.006 * rnd()),
                tone + 0.34 * (rnd() - 0.5),
                false
              );
            }
        }
      g.restore();
    }
    return cv;
  }
  function tuftPicture(size) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const g = cv.getContext('2d'),
      h = size / 2,
      rnd = SW.util.makeRand(91);
    for (let cell = 0; cell < 4; cell++) {
      const x0 = (cell % 2) * h,
        y0 = (cell >> 1) * h;
      g.save();
      g.beginPath();
      g.rect(x0 + 1, y0 + 1, h - 2, h - 1);
      g.clip();
      for (let i = 0; i < 64; i++) {
        const deep = i / 64,
          x = x0 + h * (0.12 + 0.76 * rnd()),
          L = h * (0.35 + 0.6 * rnd() * (0.6 + 0.4 * (1 - deep))),
          lean = (rnd() - 0.5) * h * 0.5,
          w = h * (0.007 + 0.007 * rnd()),
          dry = rnd() < 0.2,
          v = 130 + 110 * rnd() * (0.4 + 0.6 * deep),
          y = y0 + h;
        const gr = g.createLinearGradient(0, y, 0, y - L),
          col = k => `rgb(${(v * k * (dry ? 1.05 : 0.82)) | 0},${(v * k) | 0},${(v * k * (dry ? 0.66 : 0.5)) | 0})`;
        gr.addColorStop(0, col(0.42));
        gr.addColorStop(1, col(1));
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(x - w, y);
        g.quadraticCurveTo(x + lean * 0.2 - w, y - L * 0.6, x + lean, y - L);
        g.quadraticCurveTo(x + lean * 0.2 + w, y - L * 0.6, x + w, y);
        g.fill();
      }
      g.restore();
    }
    return cv;
  }
  /* Cut-out pictures (leaves, blades). The see-through parts get the average colour of the drawn ones: smaller copies of the picture mix the
     two, and with black there every far leaf would get a dark rim. */
  function cutOut(cv) {
    const g = cv.getContext('2d'),
      img = g.getImageData(0, 0, cv.width, cv.height),
      d = img.data,
      sum = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < d.length; i += 4)
      if (d[i + 3] > 200) {
        for (let q = 0; q < 3; q++) sum[q] += d[i + q];
        n++;
      }
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3] / 255;
      for (let q = 0; q < 3; q++) d[i + q] = a > 0.02 ? d[i + q] : sum[q] / Math.max(1, n);
    }
    const t = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), cv.width, cv.height, THREE.RGBAFormat);
    t.flipY = true;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.encoding = THREE.LinearEncoding;
    t.anisotropy = 4;
    t.swShared = true;
    t.needsUpdate = true;
    return t;
  }

  X.tex = {};
  X.makeTextures = () => {
    if (X.tex.ground) return;
    const T = X.tex;
    T.ground = bake(
      1024,
      `void main() { vec2 u = vUv;
  float wob = fbm(u + 0.3, 6.0, 4);
  // grass: tussocks of fine upright growth
  vec3 c = cells(u + 0.012 * vec2(wob, vn(u * 24.0, 24.0)), 40.0, 0.95);
  float grass = 0.42 * (1.0 - smoothstep(0.0, 0.8, c.x)) * (0.5 + 0.5 * c.z) + 0.34 * fbm(u, 48.0, 4) + 0.3 * vn(u * 256.0, 256.0) * vn(u * 170.0 + 3.0, 170.0) + 0.12 * wob;
  // rock: broken beds with cracks between blocks
  vec3 b = cells(u * vec2(1.0, 1.0) + 0.05 * vec2(fbm(u, 8.0, 4), fbm(u + 0.5, 8.0, 4)), 7.0, 0.9);
  float rock = 0.36 * fbm(u, 5.0, 8) + 0.34 * ridge(u + 0.2, 9.0, 6) + 0.3 * smoothstep(0.0, 0.13, b.y) * (0.65 + 0.35 * b.z);
  // soil: pebbles in earth
  vec3 q = cells(u, 60.0, 0.9), q2 = cells(u + 0.31, 25.0, 0.9);
  float soil = 0.4 * fbm(u, 14.0, 7) + 0.3 * step(0.6, q.z) * (1.0 - smoothstep(0.1, 0.45, q.x)) + 0.4 * step(0.78, q2.z) * (1.0 - smoothstep(0.1, 0.42, q2.x)) + 0.1;
  gl_FragColor = vec4(grass, rock, soil, smoothstep(0.12, 0.88, fbm(u, 4.0, 8))); }`
    );
    T.groundN = bake(
      1024,
      `uniform sampler2D t; void main() { float e = 1.0 / 1024.0;
  vec4 dx = texture2D(t, vUv + vec2(e, 0)) - texture2D(t, vUv - vec2(e, 0)), dy = texture2D(t, vUv + vec2(0, e)) - texture2D(t, vUv - vec2(0, e));
  gl_FragColor = vec4(vec2(dx.r, dy.r) * 1.6, vec2(dx.g, dy.g) * 3.2) + 0.5; }`,
      { t: { value: T.ground } }
    );
    const crowns = `
vec2 crown(vec2 u) { // height and number of the treetop here: the highest of the domes that reach this place
  float p = 13.0; vec2 x = u * p, i = floor(x), f = fract(x); float best = 0.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec2 g = vec2(z, y), r = h22(i + g, p); float k = h2(i + g + 23.0, p);
    vec2 o = g + 0.5 + (r - 0.5) * 0.85 - f; float R = 0.52 + 0.4 * k, a = atan(o.y, o.x);
    R *= 1.0 + 0.1 * sin(a * 5.0 + k * 40.0) + 0.07 * sin(a * 9.0 - k * 70.0);
    float h = sqrt(max(0.0, 1.0 - dot(o, o) / (R * R))) * (0.55 + 0.45 * r.x);
    if (h > best) { best = h; id = k; } }
  return vec2(best, id); }
float top(vec2 u) { vec3 s = cells(u, 62.0, 0.95); float c = crown(u).x; return c * 0.86 + smoothstep(0.0, 0.25, c) * (0.2 * (1.0 - smoothstep(0.0, 0.75, s.x)) + 0.1 * (fbm(u, 90.0, 3) - 0.5)); }`;
    T.canopy = bake(
      2048,
      crowns +
        `void main() { float e = 1.0 / 2048.0; vec2 u = vUv, c = crown(u);
  vec2 n = vec2(top(u + vec2(e, 0)) - top(u - vec2(e, 0)), top(u + vec2(0, e)) - top(u - vec2(0, e))) * 7.0;
  gl_FragColor = vec4(clamp(n * 0.5 + 0.5, 0.0, 1.0), clamp(top(u), 0.0, 1.0), c.y); }`
    );
    T.leaves = cutOut(leafPicture(1024));
    T.tuft = cutOut(tuftPicture(1024));
  };
})();
