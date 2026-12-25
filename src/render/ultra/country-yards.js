/* Max graphics, the far country, part 5: clearings. Most houses of these worlds stand in the woods, and the woods are one closed sheet of treetops:
   only pieces of a roof come up through it, like rafts on a sea. On Max every house has a yard: the trees keep some metres away from it.
   This file knows where the yards are, as a picture round the camera (one number every PIX m: over 0.5 is yard, and it changes by 1 / SOFT a metre
   across the edge). Who reads it:
     country-photo.js  paints no wood there, so the ground of the picture is lawn, with the shadow the trees round it throw
     country.js        cuts the sheet of treetops open there (LOOK_DOWN): you see the house, its yard, and the wall of trees behind it
     forest.js         plants no treetop inside a house (inHouse). The other trees near you stay where they are: they can be hit.
   The picture is a torus, as in country.js: when the camera moves, only the new edge is drawn, one or two draws of all the yards at once.
   To change: roomAt and lot (how wide a yard is, m), PIX, N.
   Uses: render/ultra/core.js, textures.js (X.tex.ground), world/engine-world.js (siteParts), util/util.js, THREE.
   Used by: render/ultra/country.js, country-photo.js, forest.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    { hash } = SW.util;
  const PIX = 2, // m a texel
    N = 4096, // texels a side: good to 4 km from the camera (the sheet of treetops ends at 3)
    BLOCK = 256, // texels a side of the pieces that are drawn when the camera moves
    SPAN = PIX * N, // m
    SOFT = 16, // m: over how many metres the number goes from 0 to 1
    CELL = 64; // m: the houses are kept in a table by place, for inHouse
  const mod = (a, n) => ((a % n) + n) % n;
  const NOT = /gate|cliff|mast|rock|fire|pole/; // solid boxes of the world that are no buildings

  let list = [], // [{ x, z, c, s (cosine and sine of its turn), hw, hd (half its size, m), top (m over the ground), kind, room }]
    table = new Map(),
    target = null,
    scene = null,
    mesh = null,
    at = null; // the block the camera is in
  const flat = new THREE.Camera(),
    U = {
      uOff: { value: new THREE.Vector2() },
      tGround: { value: null }
    };
  // How far the trees keep away from a house on average, m: large round large ones
  function roomAt(r, wide) {
    return wide > 15 ? 12 + 9 * r : wide > 3.5 ? 6 + 10 * r * r : 3 + 3 * r;
  }
  function findHouses() {
    list = [];
    table = new Map();
    for (const b of E.siteParts().boxes) {
      if (b.fn || b.gate || NOT.test(b.kind) || b.hw < 1.4 || b.hd < 1.4) continue;
      const h = { x: b.x, z: b.z, c: b.c, s: b.s, hw: b.hw, hd: b.hd, top: b.y1 - E.sampleH(b.x, b.z), kind: b.kind },
        [p, q, t, u] = [1, 2, 3, 4].map(k => hash(Math.round(b.x * 5) + k * 31, Math.round(b.z * 5) - k)),
        room = (h.room = roomAt(p, Math.max(b.hw, b.hd)));
      // the lot: wider on one side than on the others (its middle against the house's, and what it has over the house's half size, m)
      h.lot = [(q - 0.5) * 1.5 * room, (t - 0.5) * 1.5 * room, room * (0.35 + 0.9 * u), room * (0.35 + 0.9 * (1 - u))];
      list.push(h);
      const r = Math.hypot(h.hw, h.hd);
      for (let i = Math.floor((h.x - r) / CELL); i <= Math.floor((h.x + r) / CELL); i++)
        for (let j = Math.floor((h.z - r) / CELL); j <= Math.floor((h.z + r) / CELL); j++) {
          const k = i + ',' + j;
          if (!table.has(k)) table.set(k, []);
          table.get(k).push(h);
        }
    }
  }
  // Is the point (x, z) inside a house, or within `more` m of its walls?
  function inHouse(x, z, more = 0) {
    const by = table.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL));
    if (!by) return false;
    return by.some(h => {
      const dx = x - h.x,
        dz = z - h.z;
      return Math.abs(dx * h.c - dz * h.s) < h.hw + more && Math.abs(dx * h.s + dz * h.c) < h.hd + more;
    });
  }

  /* ---------- The picture ---------- */
  function makePicture() {
    target = new THREE.WebGLRenderTarget(N, N, {
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RedFormat,
      depthBuffer: false
    });
    target.texture.internalFormat = 'R8';
    target.scissorTest = true;
    SHOWN.tYard.value = target.texture;
    U.tGround.value = X.tex.ground;
    const g = new THREE.InstancedBufferGeometry(),
      own = (name, n, f) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(f)), n));
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    own('at', 4, h => [h.x, h.z, h.c, h.s]);
    own('size', 3, h => [h.hw, h.hd, h.room]);
    own('lot', 4, h => h.lot);
    mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: U,
        vertexShader: `attribute vec4 at; attribute vec3 size; attribute vec4 lot; uniform vec2 uOff; varying vec2 vQ; varying vec3 vS; varying vec4 vL; varying vec2 vP;
void main() { vec2 q = position.xz * (size.xy + size.z * 2.0 + 16.0); vQ = q; vS = size; vL = lot; vP = vec2(q.x * at.z + q.y * at.w, q.y * at.z - q.x * at.w) + at.xy;
  gl_Position = vec4((vP - uOff) / ${SPAN.toFixed(1)} * 2.0 - 1.0, 0.0, 1.0); }`,
        fragmentShader: `uniform sampler2D tGround; varying vec2 vQ; varying vec3 vS; varying vec4 vL; varying vec2 vP;
void main() { float o = length(max(abs(vQ) - vS.xy, 0.0)), l = length(max(abs(vQ - vL.xy) - vS.xy - vL.zw, 0.0)), n = texture2D(tGround, vP / 83.0).a - 0.5;
  gl_FragColor = vec4(clamp(0.5 + max(1.0 + 20.0 * n - l, 3.0 - o) / ${SOFT.toFixed(1)}, 0.0, 1.0)); }`,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: THREE.CustomBlending,
        blendEquation: THREE.MaxEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor
      })
    );
    mesh.frustumCulled = false;
    scene = new THREE.Scene();
    scene.add(mesh);
    scene.autoUpdate = false;
    at = null;
  }
  const had = new THREE.Color();
  // Blocks i0 .. i1 - 1 by j0 .. j1 - 1 of the map, w and h of them at most the torus wide: drawn in up to four pieces, where it wraps round
  function drawBlocks(i0, j0, i1, j1) {
    const n = N / BLOCK,
      R = E.renderer;
    for (let j = j0; j < j1;) {
      const y = mod(j, n),
        h = Math.min(j1 - j, n - y);
      for (let i = i0; i < i1;) {
        const x = mod(i, n),
          w = Math.min(i1 - i, n - x);
        U.uOff.value.set((i - x) * BLOCK * PIX, (j - y) * BLOCK * PIX);
        target.scissor.set(x * BLOCK, y * BLOCK, w * BLOCK, h * BLOCK);
        R.setRenderTarget(target);
        R.clear(true, false, false);
        R.render(scene, flat);
        i += w;
      }
      j += h;
    }
  }
  // Keep the picture round (x, z). Call it before anything that reads it is drawn.
  function follow(x, z) {
    if (!target) return;
    const s = BLOCK * PIX,
      i = Math.round(x / s),
      j = Math.round(z / s),
      k = N / BLOCK / 2;
    if (at && at.i === i && at.j === j) return;
    const R = E.renderer,
      auto = R.autoClear,
      alpha = R.getClearAlpha(),
      di = at ? i - at.i : 1e9,
      dj = at ? j - at.j : 1e9;
    R.getClearColor(had);
    R.setClearColor(0x000000, 0);
    R.autoClear = false;
    if (Math.abs(di) >= 2 * k || Math.abs(dj) >= 2 * k) drawBlocks(i - k, j - k, i + k, j + k);
    else {
      if (di) drawBlocks(di > 0 ? i + k - di : i - k, j - k, di > 0 ? i + k : i - k - di, j + k);
      if (dj) drawBlocks(i - k, dj > 0 ? j + k - dj : j - k, i + k, dj > 0 ? j + k : j - k - dj);
    }
    R.setClearColor(had, alpha);
    R.autoClear = auto;
    R.setRenderTarget(null);
    at = { i, j };
  }

  const SHOWN = { tYard: { value: null } };
  X.countryYards = {
    U: SHOWN, // for the uniforms of a shader that uses GLSL
    // swYard(p): over 0.5 where the place p (m) is a yard. Only within 4 km of the camera.
    GLSL: `uniform sampler2D tYard; float swYard(vec2 p) { return textureLod(tYard, p / ${SPAN.toFixed(1)}, 0.0).r; }
`,
    list: () => list,
    inHouse,
    follow,
    start() {
      X.countryYards.stop();
      findHouses();
      makePicture();
    },
    stop() {
      list = [];
      table = new Map();
      if (!target) return;
      target.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
      target = scene = mesh = SHOWN.tYard.value = null;
    }
  };
})();
