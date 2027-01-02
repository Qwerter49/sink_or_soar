/* The look of the Dolomites' rock (docs/DOLOMITES.md, "The rock"): what makes a wall sharp from any distance. The engine has one colour and one slope at each corner of
   the ground's triangles, and far from the camera those are 20 to 80 m wide: a wall 3 km off was a smooth, clay-like shape. This adds to the ground's shaders, for
   every point of the picture:
     1. the real slope of the ground and the sun's shadow, from a map with a point every 10 m (relief(), worked out from the heights while the world is built; not
        on a phone, which has no such heights),
     2. on steep rock a picture of a dolomite wall, laid on from the side at three sizes (picture()): level beds with their ledges, blocks between upright joints,
        black streaks where water runs, ochre where pieces broke off. On screes, stones.
   Both only multiply the ground's own colour, so they work with every material that draws the ground (Low, High, Ultra, Max).
   Real: the shapes, shadows and the colours from above. Invented: the drawing on the rock.

   SW.dolomitesRock.make(world, { maps, sun, tint, over, tall }): maps: height grids (DATA in dolomites-ground.js) to work the slopes out from; sun: unit vector to the sun; tint: the
     colour of ground in shadow (world.shadowTint); over: { top(x, z), box }: what else throws a shadow; tall: how many times the drawing is stretched upright (1: a dolomite wall with its beds; more: rock in upright grooves). Gives world.dressGround(material), which world/engine-world.js calls for the materials of the ground, and
     world.undressGround(), when another world is loaded; world.rockClock(), to be called every picture where the sun moves; world.shadowsDrawn(x, z), 0..1: how much of the sun's shadow there comes from here, so that the engine leaves out its own.
   .dress(material, own): the same look for a body (dolomites-torri.js). .ahead(): has the picture worked out by a worker while the map is on its way (world/world-files.js);
     without it the page draws it itself, about a second.
   To change: SIZES (m of wall that the picture covers), STEEP (which slopes wear it), DEEP (how strong it is).
   Uses: util/util.js, util/away.js, THREE. Used by: world/worlds/dolomites.js, dolomites-torri.js, world/world-files.js. */
(function () {
  'use strict';
  const { clamp, smooth } = SW.util;
  const SIZES = [470, 113, 21], // m
    DEEP = [0.95, 0.75, 0.6], // how much of the picture's contrast each size keeps
    STEEP = [0.8, 0.64], // the up part of the normal where the rock's drawing starts, and where it is whole: 37 and 50 degrees
    SUN = 3, // the sun's light beside the sky's, as in the engine (world.sunInt)
    EDGE = 400; // m over which a map begins at its border

  /* ---------- 1. The picture of a wall ---------- */
  // r: light (128 is the rock's own tone), g: how ochre, b: stones, for a scree (half is the mean). It repeats without a seam. Rows run up the wall.
  /* It is carved first and lit after: how far each point stands out of the wall (pillars and clefts that run up it, level beds that step back, broken blocks), then the
     sun from the upper left, and dark where a point lies deeper than what is round it. */
  // Uses nothing but its arguments, for a worker gets its text (util/away.js).
  function paint({ clamp, smooth, makeRand }, N) {
    const rnd = makeRand(3181),
      n2 = N * N,
      deep = new Float32Array(n2),
      tone = new Float32Array(n2),
      out = new Uint8Array(n2 * 4);
    // Smooth random numbers, 0..1, that repeat over the picture: kx points across, ky up
    const field = (kx, ky) => {
      const k = Float32Array.from({ length: kx * ky }, rnd);
      return (u, v) => {
        const a = (u - Math.floor(u)) * kx,
          b = (v - Math.floor(v)) * ky,
          i = a | 0,
          j = b | 0,
          s = a - i,
          t = b - j,
          p = s * s * (3 - 2 * s),
          q = t * t * (3 - 2 * t),
          i1 = (i + 1) % kx,
          r0 = (j % ky) * kx,
          r1 = ((j + 1) % ky) * kx,
          i0 = i % kx,
          lo = k[r0 + i0] + (k[r0 + i1] - k[r0 + i0]) * p,
          hi = k[r1 + i0] + (k[r1 + i1] - k[r1 + i0]) * p;
        return lo + (hi - lo) * q;
      };
    };
    const crease = v => 1 - Math.abs(2 * v - 1), // 1 along lines
      bend = field(5, 7),
      bendY = field(6, 4),
      shake = field(34, 41),
      pillar = field(7, 2),
      rib = field(19, 5),
      flute = field(47, 13),
      chip = field(130, 74),
      crumb = field(300, 260),
      broken = field(9, 23),
      stain = field(38, 5),
      patch = field(6, 8),
      ragged = field(40, 50);
    // The beds: from y[k] to y[k + 1]; out: how far one stands out
    const beds = [];
    for (let y = 0; y < 1; y += 0.01 + 0.075 * rnd() * rnd()) beds.push({ y, out: rnd() });
    if (1 - beds[beds.length - 1].y < 0.01) beds.pop();
    for (let j = 0; j < N; j++)
      for (let i = 0, b = 0; i < N; i++) {
        const u0 = i / N,
          v0 = j / N,
          u = u0 + 0.05 * (bend(u0, v0) - 0.5) + 0.008 * (shake(u0, v0) - 0.5),
          v = v0 + 0.05 * (bendY(u0, v0) - 0.5) + 0.01 * (shake(v0, u0) - 0.5),
          w = v - Math.floor(v);
        while (b + 1 < beds.length && beds[b + 1].y <= w) b++;
        while (b > 0 && beds[b].y > w) b--;
        const B = beds[b],
          up = (w - B.y) / ((b + 1 < beds.length ? beds[b + 1].y : 1) - B.y), // 0 at the bed's foot .. 1 at its ledge
          strong = smooth(0.3, 0.75, broken(u, v)) * (0.25 + 0.75 * smooth(0.3, 0.7, rib(u + 0.5, v + 0.2))), // (a ledge comes and goes along the wall)
          cleft = crease(pillar(u, v)) ** 7,
          gully = crease(rib(u, v)) ** 5,
          groove = crease(flute(u, v)) ** 3,
          at = j * N + i;
        deep[at] =
          30 * pillar(u + 0.31, v) +
          16 * rib(u + 0.17, v) +
          5 * flute(u + 0.4, v) -
          26 * cleft -
          11 * gully -
          3.4 * groove +
          strong * (3.5 * B.out + 3.2 * (1 - up) ** 2) +
          2.6 * chip(u, v) +
          1.1 * crumb(u, v);
        // Black where water runs, ochre where the wall is fresh
        const wet = smooth(0.66, 0.86, stain(u, v * 0.999)) * smooth(0.25, 0.6, broken(u + 0.5, v)),
          fresh = smooth(0.5, 0.85, patch(u, v) + 0.22 * (ragged(u, v) - 0.5) + 0.05 * (B.out - 0.5));
        tone[at] = (0.94 + 0.12 * B.out) * (1 - 0.4 * wet);
        out[at * 4 + 1] = 255 * fresh * (1 - 0.7 * wet);
        out[at * 4 + 2] = 255 * clamp(0.5 + 0.75 * (crease(chip(v, u)) * 0.5 + chip(u, v) * 0.4 + crumb(u, v) * 0.6 - 0.8), 0, 1);
      }
    // What lies round each point: a mean over a square, in two passes
    const mean = R => {
      const a = new Float32Array(n2),
        c = new Float32Array(n2);
      for (const [from, to, step, row] of [
        [deep, a, 1, N],
        [a, c, N, 1]
      ])
        // prettier-ignore
        for (let r = 0; r < N; r++) {
          let sum = 0;
          for (let q = -R; q <= R; q++) sum += from[r * row + ((q + N) % N) * step];
          for (let q = 0; q < N; q++) {
            to[r * row + q * step] = sum / (2 * R + 1);
            sum += from[r * row + ((q + R + 1) % N) * step] - from[r * row + ((q - R + N) % N) * step];
          }
        }
      return c;
    };
    const near = mean(Math.round(N / 170)),
      wide = mean(Math.round(N / 34)),
      k = N / 1024;
    let all = 0;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const at = j * N + i,
          gx = (deep[j * N + ((i + 1) % N)] - deep[j * N + ((i + N - 1) % N)]) * k,
          gy = (deep[((j + 1) % N) * N + i] - deep[((j + N - 1) % N) * N + i]) * k,
          lit = (1 + 0.42 * gx - 0.5 * gy) / Math.sqrt(1 + 0.3 * (gx * gx + gy * gy)),
          dark = clamp(1 + 0.05 * (deep[at] - near[at]) + 0.02 * (deep[at] - wide[at]), 0.25, 1.25);
        all += tone[at] = tone[at] * clamp(0.35 + 0.65 * lit, 0.15, 1.7) * dark;
      }
    for (let i = 0; i < n2; i++) {
      out[i * 4] = clamp((tone[i] / all) * n2 * 128, 0, 255);
      out[i * 4 + 3] = 255;
    }
    return out;
  }
  const DOTS = SW.PHONE ? 512 : 1024; // a side
  let picture = null,
    dots = null; // the picture's, when a worker has made them
  const ahead = async () => {
    if (!picture && !dots) dots = await SW.away.run(paint, DOTS);
  };
  function wall() {
    if (picture) return picture;
    const N = DOTS;
    picture = new THREE.DataTexture(dots || paint(SW.util, N), N, N, THREE.RGBAFormat);
    picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
    picture.minFilter = THREE.LinearMipmapLinearFilter;
    picture.magFilter = THREE.LinearFilter;
    picture.generateMipmaps = true;
    picture.anisotropy = SW.PHONE ? 1 : 4;
    picture.needsUpdate = true;
    picture.swShared = true; // (kept when a world is taken down)
    return picture;
  }

  /* ---------- 2. The map of slopes and shadows ---------- */
  /* For a grid of heights G (a quadratic spline's numbers, as dolomites-ground.js reads them): rg the normal's east and south part, b how much sun, a hollow (under half)
     or rib. The shadow goes over the grid once, row by row away from the sun, and carries along how high the shade of what stands behind it reaches. */
  function relief(G, sun, over) {
    const { nx, nz, step, cells: c, unit, off } = G,
      n = nx * nz,
      h = new Float32Array(n),
      out = new Uint8Array(n * 4);
    for (let z = 0; z < nz; z++)
      for (let x = 0; x < nx; x++) {
        const i = z * nx + x,
          w = x ? i - 1 : i,
          e = x < nx - 1 ? i + 1 : i,
          up = z ? -nx : 0,
          dn = z < nz - 1 ? nx : 0;
        h[i] = off + (unit * (36 * c[i] + 6 * (c[w] + c[e] + c[i + up] + c[i + dn]) + c[w + up] + c[e + up] + c[w + dn] + c[e + dn])) / 64;
      }
    // What stands on the ground throws a shadow too
    const tall = h.slice(),
      { box, top } = over;
    for (let z = Math.max(0, Math.ceil((box.z0 - G.z0) / step)); z < Math.min(nz, (box.z1 - G.z0) / step); z++)
      for (let x = Math.max(0, Math.ceil((box.x0 - G.x0) / step)); x < Math.min(nx, (box.x1 - G.x0) / step); x++)
        tall[z * nx + x] = Math.max(h[z * nx + x], top(G.x0 + x * step, G.z0 + z * step));
    // One step of the sweep goes one row (or column) away from the sun, and `side` of a cell across
    const alongZ = Math.abs(sun.z) >= Math.abs(sun.x),
      big = alongZ ? sun.z : sun.x,
      small = alongZ ? sun.x : sun.z,
      rows = alongZ ? nz : nx,
      cols = alongZ ? nx : nz,
      dr = alongZ ? nx : 1,
      dc = alongZ ? 1 : nx,
      toSun = big > 0 ? 1 : -1,
      side = small / Math.abs(big),
      fall = (sun.y / Math.abs(big)) * step,
      shade = new Float32Array(n).fill(-1e9);
    const j0 = Math.floor(side),
      t = side - j0;
    for (let k = 1; k < rows; k++) {
      const r = toSun > 0 ? rows - 1 - k : k;
      for (let q = 0; q < cols; q++) {
        const a = clamp(q + j0, 0, cols - 1),
          b = clamp(q + j0 + 1, 0, cols - 1),
          ia = (r + toSun) * dr + a * dc,
          ib = (r + toSun) * dr + b * dc;
        shade[r * dr + q * dc] = Math.max(tall[ia], shade[ia]) * (1 - t) + Math.max(tall[ib], shade[ib]) * t - fall;
      }
    }
    for (let z = 0; z < nz; z++)
      for (let x = 0; x < nx; x++) {
        const i = z * nx + x,
          w = x ? i - 1 : i,
          e = x < nx - 1 ? i + 1 : i,
          u = z ? i - nx : i,
          d = z < nz - 1 ? i + nx : i,
          gx = (h[e] - h[w]) / (2 * step),
          gz = (h[d] - h[u]) / (2 * step),
          nl = 1 / Math.sqrt(1 + gx * gx + gz * gz),
          far = 4, // cells
          around =
            (h[z * nx + Math.max(0, x - far)] +
              h[z * nx + Math.min(nx - 1, x + far)] +
              h[Math.max(0, z - far) * nx + x] +
              h[Math.min(nz - 1, z + far) * nx + x]) /
            4;
        out[i * 4] = 127.5 - 127.5 * gx * nl;
        out[i * 4 + 1] = 127.5 - 127.5 * gz * nl;
        out[i * 4 + 2] = 255 * smooth(5, -5, shade[i] - h[i]);
        out[i * 4 + 3] = clamp(128 + (h[i] - around) * 2.2, 0, 255);
      }
    return { out, nx, nz };
  }
  /* One picture for all the maps (at most two), the second under the first: every picture counts on Max, where the ground close by has only just room for these (patch()). */
  function together(parts) {
    const w = Math.max(...parts.map(p => p.nx)),
      h = parts.reduce((n, p) => n + p.nz, 0),
      all = parts.length > 1 ? new Uint8Array(w * h * 4) : parts[0].out;
    let y = 0;
    parts.forEach(({ out, nx, nz }) => {
      if (parts.length > 1) for (let z = 0; z < nz; z++) all.set(out.subarray(z * nx * 4, (z + 1) * nx * 4), (y + z) * w * 4);
      y += nz;
    });
    const tex = new THREE.DataTexture(all, w, h, THREE.RGBAFormat);
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  /* ---------- 3. The shader ---------- */
  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 255, 128]), 1, 1, THREE.RGBAFormat);
  blank.needsUpdate = true;
  blank.swShared = true;
  const U = {
    tDoWall: { value: blank },
    tDoMap: { value: blank }, // both maps (together())
    uDoIn: { value: new THREE.Vector4(1, 1, 1, 1) }, // the share of that picture that each map has: the first across and down, the second across and down
    uDoA: { value: new THREE.Vector4(1e9, 1e9, 1, 1) }, // corner and size of the first map, m
    uDoB: { value: new THREE.Vector4(1e9, 1e9, 1, 1) },
    uDoSun: { value: new THREE.Vector3(0, 1, 0) },
    uDoTint: { value: new THREE.Vector3(1, 1, 1) },
    uDoTall: { value: 1 },
    uDoCast: { value: 1 } // how much of the map's own sun shadows is drawn
  };
  const f = (v, d = 2) => v.toFixed(d),
    look = (m, i) => `
  { vec2 o = vec2(${f(i * 0.37)}, ${f(i * 0.61)}); vec4 s = vec4(0.5, 0.0, 0.0, 1.0) * 0.0;
    if (w.x > 0.0) s += w.x * texture2DGradEXT(tDoWall, vec2(p.z * ${i % 2 ? '-' : ''}1.0, y) / ${f(m, 1)} + o, dx.zy / ${f(m, 1)}, dy.zy / ${f(m, 1)});
    if (w.y > 0.0) s += w.y * texture2DGradEXT(tDoWall, vec2(p.x, y) / ${f(m, 1)} + o.yx, dx.xy / ${f(m, 1)}, dy.xy / ${f(m, 1)});
    v *= mix(1.0, s.r * 1.992, ${f(DEEP[i])}); ${i < 2 ? `warm += ${f(i ? 0.35 : 0.65)} * s.g;` : ''} }`;
  /* vec3 doRock(p, n, c): what the ground's colour c at the place p is multiplied by. n: the normal of the drawn ground. (To be called outside of any branch.) */
  const GLSL = `
uniform sampler2D tDoWall; uniform sampler2D tDoMap; uniform vec4 uDoIn; uniform vec4 uDoA; uniform vec4 uDoB; uniform vec3 uDoSun; uniform vec3 uDoTint; uniform float uDoTall; uniform float uDoCast;
float doEdge(vec2 p, vec4 m) { vec2 a = min(p - m.xy, m.xy + m.zw - p); return smoothstep(0.0, ${f(EDGE, 1)}, min(a.x, a.y)); }
float doLit(vec3 n) { return 0.3 + 0.3 * n.y + ${f(SUN, 1)} * max(dot(n, uDoSun), 0.0); }
vec3 doRock(vec3 p, vec3 n, vec3 c) {
  vec3 dx = dFdx(p), dy = dFdy(p); vec3 gain = vec3(1.0); float rib = 0.0;
  vec4 a = texture2D(tDoMap, (p.xz - uDoA.xy) / uDoA.zw * uDoIn.xy), b = texture2D(tDoMap, (p.xz - uDoB.xy) / uDoB.zw * uDoIn.zw + vec2(0.0, uDoIn.y));
  float ka = doEdge(p.xz, uDoA), kb = doEdge(p.xz, uDoB), k = max(ka, kb);
#ifdef DO_OWN
  k = 0.0;
#endif
  if (k > 0.0) { vec4 t = ka > kb ? a : b; vec3 m = vec3(t.r * 2.0 - 1.0, 0.0, t.g * 2.0 - 1.0); m.y = sqrt(max(0.004, 1.0 - dot(m, m)));
    gain = mix(gain, mix(uDoTint, vec3(1.0), mix(1.0, t.b, uDoCast)) * clamp(doLit(m) / doLit(n), 0.2, 3.5), k); rib = (t.a - 0.5) * 2.0 * k; n = normalize(mix(n, m, k)); }
  float green = smoothstep(0.03, 0.16, (c.g - c.r) / max(c.g, 0.001)), steep = smoothstep(${f(STEEP[0])}, ${f(STEEP[1])}, n.y) * (1.0 - 0.75 * green);
  if (steep > 0.0) { // a wall
    vec2 w = n.xz * n.xz; w /= max(w.x + w.y, 1e-4); w = smoothstep(0.35, 0.65, w); w /= w.x + w.y;
    float y = p.y + 9.0 * sin(p.x / 310.0 + 1.3 * sin(p.z / 270.0)) + 6.0 * sin(p.z / 190.0), v = 1.0, warm = 0.0; y /= uDoTall; dx.y /= uDoTall; dy.y /= uDoTall;${SIZES.map(look).join('')}
    gain *= mix(vec3(1.0), clamp(v, 0.12, 1.9) * mix(vec3(1.0), vec3(1.2, 0.98, 0.72), min(warm, 1.0)), steep); }
  gain *= 1.0 + clamp(0.55 * rib, -0.3, 0.22) * (1.0 - green);
  float scree = (1.0 - steep) * (1.0 - green) * smoothstep(0.97, 0.9, n.y) * smoothstep(0.08, 0.16, c.r);
  if (scree > 0.0) { // stones
    float t = texture2DGradEXT(tDoWall, p.xz / 37.0, dx.xz / 37.0, dy.xz / 37.0).b * texture2DGradEXT(tDoWall, p.zx / 149.0, dx.zx / 149.0, dy.zx / 149.0).b * 4.0;
    gain *= mix(1.0, clamp(t, 0.45, 1.5), 0.55 * scree); }
  return gain; }
`;
  let on = false; // is a world of this map there?
  const dressed = []; // the materials that have it
  const turn = now => {
    if (now !== on) for (const m of dressed) m.needsUpdate = true;
    on = now;
  };
  // Adds it to a material of the ground. Out of this map the material is as it was
  // own: a body that is not the ground (dolomites-torri.js): it has the rock's drawing, and its slopes are its own
  function dress(m, own) {
    if (m.userData.doRock) return m;
    m.userData.doRock = true;
    dressed.push(m);
    m.addEventListener('dispose', () => m.swUltra || dressed.splice(dressed.indexOf(m) >>> 0, 1)); // (Ultra's are made once and kept)
    m.extensions = Object.assign({}, m.extensions, { derivatives: true, shaderTextureLOD: true });
    const before = m.onBeforeCompile,
      key = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) {
      before.call(this, sh, r);
      if (on || own) patch(sh, own);
    };
    m.customProgramCacheKey = function () {
      return (before === THREE.Material.prototype.onBeforeCompile ? '' : key.call(this)) + (own ? '|torri' : on ? '|dolomites' : '');
    };
    m.needsUpdate = true;
    return m;
  }
  function patch(sh, own) {
    Object.assign(sh.uniforms, U);
    sh.vertexShader =
      'varying vec3 vDoP; varying vec3 vDoN;\n' +
      sh.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n  vDoP = (modelMatrix * vec4(transformed, 1.0)).xyz; vDoN = mat3(modelMatrix) * vec3(normal);'
      );
    sh.fragmentShader =
      (own ? '#define DO_OWN\n' : '') +
      'varying vec3 vDoP; varying vec3 vDoN;\n' +
      sh.fragmentShader
        .replace('void main() {', GLSL + 'void main() {')
        .replace(
          '#include <specularmap_fragment>',
          'vec3 doGain = doRock(vDoP, normalize(vDoN), vColor.rgb); diffuseColor.rgb *= doGain;\n#include <specularmap_fragment>'
        )
        /* A graphics card on Windows gives a shader 16 pictures. Max's ground close by (render/ultra/ground.js) has 15 of its own and this needs 2: with more it is not drawn at all,
           and you see through the ground. So it does without the picture of loose stone, which a world with colours of its own hardly shows: the one of rock, laid out the same way
           (height, light, tone), stands in. tests/max-textures.cjs counts them. */
        .replace('uniform sampler2D m_scree;', '')
        .replace(/\bm_scree\b/g, 'm_rock')
        // (Max lights its picture of the country by itself: render/ultra/country.js, farGround and nearGround)
        .replace(/swLit\((swPhoto\(swP, dFdx\(swP\), dFdy\(swP\)\)|ph),/g, 'swLit($1 * vec4(doGain, 1.0),');
  }

  function make(world, { maps, sun, tint, over, tall = 1 }) {
    const boxes = maps.map(G => ({ x0: G.x0, z0: G.z0, x1: G.x1, z1: G.z1 }));
    let made = null;
    U.uDoSun.value.copy(sun);
    U.uDoTint.value.fromArray(tint);
    Object.assign(world, {
      // near: for the engine's fine grid round the launch, whose own slopes and shadows are better than the map's
      dressGround(material, near) {
        turn(true);
        U.tDoWall.value = wall();
        made = made || (maps.length ? together(maps.map(G => relief(G, sun, over))) : blank);
        U.tDoMap.value = made;
        const share = G => (G ? [G.nx / made.image.width, G.nz / made.image.height] : [1, 1]);
        U.uDoIn.value.set(...share(maps[0]), ...share(maps[1]));
        U.uDoSun.value.copy(sun);
        U.uDoTint.value.fromArray(tint);
        U.uDoTall.value = tall;
        U.uDoCast.value = 1;
        ['A', 'B'].forEach((n, i) => {
          if (maps[i]) U['uDo' + n].value.set(boxes[i].x0, boxes[i].z0, boxes[i].x1 - boxes[i].x0, boxes[i].z1 - boxes[i].z0);
          else U['uDo' + n].value.set(1e9, 1e9, 1, 1);
        });
        return dress(material, near);
      },
      undressGround: () => turn(false),
      /* Once a picture, for a world whose sun moves (career mode). On a day with a clock the slopes take the light of the hour's sun, and render/hill-shade.js alone throws the hills'
         shadows: the map's are those of the site's own hour. */
      rockClock() {
        const moves = SW.day.on;
        U.uDoSun.value.copy(moves ? SW.engine.SUN_DIR : sun);
        U.uDoCast.value = moves ? 0 : 1;
      },
      shadowsDrawn(x, z) {
        let k = 0;
        for (const b of boxes) k = Math.max(k, smooth(0, EDGE, Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z)));
        return k;
      }
    });
  }
  SW.dolomitesRock = { make, dress, ahead };
})();
