/* The lakes of the Florida map (docs/FLORIDA.md, "The lakes"): some 9,000 real lakes and ponds, each with its own outline, level and colour.
   Pilots here find their way by them, so they must have the right shape from any height.

   florida-lakes-data.js holds the outlines. Two things are made of them:
   - The water (build): a flat sheet for each lake, cut to its outline. The sheets of a square of the map (SHEET m) are one mesh; ponds under
     SMALL m2 are in a second one, which shows only from NEAR m.
   - How far it is to the shore (shore), for everything else that must know: the ground under a lake lies lower than its water, no woods stand
     there, no thermal starts, nobody lands. It is worked out square by square (PLOT m, a point every STEP m) where it is first asked for.

   SW.floridaLakes:
     shore(x, z)   m to the nearest shore: over 0 on the water, under 0 on land, -FAR where no lake is near
     lakeAt(x, z)  is there water?
     level(x, z)   the water's height, m above the sea, of the lake that is nearest; only where shore() is over -FAR
     build(api)    the water, at every world build
   x and z must lie on the map (florida.js turns places past its edge into places on it). The ponds on the airfield are not in here (florida.js).
   To change: TONES (the water's colours); which lakes there are: tools/florida/lakes.py.
   Uses: util/util.js, world/worlds/florida-lakes-data.js; render/day-light.js, sim/wind.js (in flight); THREE. Used by: world/worlds/florida.js. */
(function () {
  'use strict';
  const U = SW.util,
    { lerp, clamp } = U,
    X0 = -48000, // the map's corner and its side, m
    Z0 = -17000,
    SIDE = 81920;

  /* ---------- The outlines ---------- */
  // lakes: [{ tone, level, rings: [Float32Array of x, z, x, z ...], the shore first, then islands, x0, z0, x1, z1 }]
  const lakes = [];
  (function unpack() {
    const text = atob(SW.floridaLakesData.packed);
    let at = 0,
      x = 0,
      z = 0;
    const next = () => {
        let n = 0,
          by = 1,
          c;
        do {
          c = text.charCodeAt(at++);
          n += (c & 127) * by;
          by *= 128;
        } while (c > 127);
        return n;
      },
      step = () => {
        const n = next();
        return n & 1 ? -(n + 1) / 2 : n / 2;
      };
    for (let k = 0; k < SW.floridaLakesData.count; k++) {
      const head = next(),
        L = { tone: head & 3, level: next() / 4, rings: [], x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9 };
      let first = null;
      for (let r = head >> 2; r; r--) {
        const ring = new Float32Array(2 * next());
        for (let i = 0; i < ring.length; i += 2) {
          ring[i] = x += step();
          ring[i + 1] = z += step();
          if (!first) first = [x, z];
          L.x0 = Math.min(L.x0, x);
          L.x1 = Math.max(L.x1, x);
          L.z0 = Math.min(L.z0, z);
          L.z1 = Math.max(L.z1, z);
        }
        L.rings.push(ring);
      }
      [x, z] = first;
      // (the data reaches farther than the map: tools/florida/lakes.py)
      const cx = (L.x0 + L.x1) / 2 - X0,
        cz = (L.z0 + L.z1) / 2 - Z0;
      if (cx > 0 && cz > 0 && cx < SIDE && cz < SIDE) lakes.push(L);
    }
    SW.floridaLakesData.packed = ''; // (read once)
  })();

  /* ---------- How far to the shore ---------- */
  const PLOT = 1280, // m
    PLOTS = SIDE / PLOT,
    STEP = 20, // m
    N = PLOT / STEP + 1, // points to a side of a plot
    FAR = 63; // m: further from a shore than this it does not matter
  const near = Array.from({ length: PLOTS * PLOTS }, () => []), // the numbers of the lakes in and by each plot
    plots = new Array(PLOTS * PLOTS); // { d: distances in half metres, who: the nearest lake }, or null: none near
  lakes.forEach((L, k) => {
    const cell = (v, v0, by) => clamp(Math.floor((v + by - v0) / PLOT), 0, PLOTS - 1);
    for (let j = cell(L.z0, Z0, -FAR); j <= cell(L.z1, Z0, FAR); j++)
      for (let i = cell(L.x0, X0, -FAR); i <= cell(L.x1, X0, FAR); i++) near[j * PLOTS + i].push(k);
  });
  const best = new Float32Array(N * N), // the plot being made: square of the distance to a shore, m2
    water = new Uint8Array(N * N);
  function makePlot(p) {
    if (!near[p].length) return (plots[p] = null);
    const x0 = X0 + (p % PLOTS) * PLOT,
      z0 = Z0 + Math.floor(p / PLOTS) * PLOT,
      who = new Uint16Array(N * N),
      d = new Int8Array(N * N),
      cuts = Array.from({ length: N }, () => []);
    best.fill(FAR * FAR);
    water.fill(0);
    for (const k of near[p]) {
      for (const c of cuts) c.length = 0;
      for (const R of lakes[k].rings)
        for (let i = 0, o = R.length - 2; i < R.length; o = i, i += 2) {
          // one piece of shore, from a to b, in steps from the plot's corner
          const ax = (R[o] - x0) / STEP,
            az = (R[o + 1] - z0) / STEP,
            bx = (R[i] - x0) / STEP,
            bz = (R[i + 1] - z0) / STEP,
            reach = FAR / STEP,
            dx = bx - ax,
            dz = bz - az;
          for (let r = Math.max(0, Math.ceil(Math.min(az, bz))); r < N && r < Math.max(az, bz); r++)
            cuts[r].push(ax + ((r - az) / dz) * dx);
          const c0 = Math.max(0, Math.ceil(Math.min(ax, bx) - reach)),
            c1 = Math.min(N - 1, Math.max(ax, bx) + reach),
            r1 = Math.min(N - 1, Math.max(az, bz) + reach),
            len = dx * dx + dz * dz || 1;
          for (let r = Math.max(0, Math.ceil(Math.min(az, bz) - reach)); r <= r1; r++)
            for (let c = c0; c <= c1; c++) {
              const t = clamp(((c - ax) * dx + (r - az) * dz) / len, 0, 1),
                q = ((c - ax - t * dx) ** 2 + (r - az - t * dz) ** 2) * STEP * STEP;
              if (q < best[r * N + c]) {
                best[r * N + c] = q;
                who[r * N + c] = k;
              }
            }
        }
      // On the water: between the first and the second place where a row cuts the shore, the third and the fourth...
      cuts.forEach((c, r) => {
        c.sort((a, b) => a - b);
        for (let q = 0; q + 1 < c.length; q += 2)
          for (let i = Math.max(0, Math.ceil(c[q])); i < N && i <= c[q + 1]; i++) {
            water[r * N + i] = 1;
            if (best[r * N + i] >= FAR * FAR) who[r * N + i] = k;
          }
      });
    }
    for (let i = 0; i < N * N; i++) d[i] = Math.round(2 * Math.sqrt(best[i])) * (water[i] ? 1 : -1);
    return (plots[p] = { d, who });
  }
  const plotAt = (x, z) => {
    const p = clamp(Math.floor((z - Z0) / PLOT), 0, PLOTS - 1) * PLOTS + clamp(Math.floor((x - X0) / PLOT), 0, PLOTS - 1);
    return plots[p] === undefined ? makePlot(p) : plots[p];
  };
  const inPlot = (v, v0) => clamp((v - v0) / STEP - clamp(Math.floor((v - v0) / PLOT), 0, PLOTS - 1) * (N - 1), 0, N - 1.001);
  function shore(x, z) {
    const P = plotAt(x, z);
    if (!P) return -FAR;
    const fx = inPlot(x, X0),
      fz = inPlot(z, Z0),
      ix = fx | 0,
      iz = fz | 0,
      i = iz * N + ix,
      { d } = P;
    return lerp(lerp(d[i], d[i + 1], fx - ix), lerp(d[i + N], d[i + N + 1], fx - ix), fz - iz) / 2;
  }
  function level(x, z) {
    // (of the four points round the place, the one nearest to a shore or on the water: the others may know of no lake)
    const { d, who } = plotAt(x, z),
      i = (inPlot(z, Z0) | 0) * N + (inPlot(x, X0) | 0);
    let at = i;
    for (const q of [i + 1, i + N, i + N + 1]) if (d[q] > d[at]) at = q;
    return lakes[who[at]].level;
  }

  /* ---------- The water ---------- */
  const SHEET = 10240, // m
    SMALL = 10000, // m2
    NEAR = SW.PHONE ? 10000 : 20000, // m
    TONES = [0x283d4a, 0x46583a, 0x2f8a88, 0x5f5639], // dark, as the swamp makes most of them; green; turquoise, new pits; brown
    VERTEX = `#include <project_vertex>
  vTone = tone; vLake = (modelMatrix * vec4(transformed, 1.0)).xyz;
  // Drawn a little nearer than it is, along the line of sight, so it stays in its place: far off the ground has few points and can lie higher
  mvPosition.xyz *= 1.0 - 0.007 * smoothstep(60.0, 900.0, -mvPosition.z); gl_Position = projectionMatrix * mvPosition;`,
    HEAD = `#include <common>
varying vec3 vLake, vTone; uniform vec3 uSun, uGlow, uLow, uHigh, uEye, uHour; uniform float uT;`,
    FRAG = `vec3 eye = uEye - vLake; float far = length(eye); eye /= far;
  vec2 p = vLake.xz; float calm = exp(-far * 0.006);
  // ripples, and the patches where a breath of wind roughens the water
  vec2 w = p + 1.6 * vec2(sin(p.y * 0.21 + uT * 0.3), sin(p.x * 0.17 - uT * 0.25)) + 7.0 * vec2(sin(p.y * 0.031), sin(p.x * 0.027));
  vec2 tilt = calm * 0.022 * vec2(sin(w.x * 0.83 + w.y * 0.31 + uT * 1.7) + sin(w.x * 0.47 - w.y * 0.61 - uT * 1.1), sin(w.y * 0.91 - w.x * 0.27 - uT * 1.4) + sin(w.y * 0.39 + w.x * 0.67 + uT * 0.9));
  float breath = 0.5 + 0.25 * sin(p.x * 0.0061 + 2.0 * sin(p.y * 0.0037)) + 0.25 * sin(p.y * 0.0093 + 1.7 * sin(p.x * 0.0049) + uT * 0.02);
  vec3 n = normalize(vec3(tilt.x, 1.0, tilt.y)), up = reflect(-eye, n); up.y = abs(up.y);
  float mirror = min(0.02 + 0.98 * pow(1.0 - max(0.0, dot(n, eye)), 5.0), 0.75) * mix(0.8, 1.0, breath);
  vec3 lit = mix(vTone * (1.9 + 0.35 * breath), mix(uLow, uHigh, sqrt(clamp(up.y, 0.0, 1.0))), mirror);
  float s = max(0.0, dot(up, uSun)); lit += uGlow * (1.5 * pow(s, 700.0) + 0.22 * pow(s, 50.0) * breath);
  vec4 diffuseColor = vec4(lit * uHour, 1.0);`;
  // The lakes' sheets, [{ geometry, small }], made at the first build and kept
  let sheets = null;
  function makeSheets() {
    const sets = new Map(),
      tones = TONES.map(U.lin),
      V = THREE.Vector2;
    for (const L of lakes) {
      const [outer, ...islands] = L.rings.map(R => Array.from({ length: R.length / 2 }, (_, i) => new V(R[2 * i], R[2 * i + 1]))),
        small = Math.abs(THREE.ShapeUtils.area(outer)) < SMALL,
        key = `${Math.floor((L.x0 + L.x1) / 2 / SHEET)} ${Math.floor((L.z0 + L.z1) / 2 / SHEET)} ${small}`;
      if (!sets.has(key)) sets.set(key, { small, at: [], colour: [], index: [] });
      const S = sets.get(key),
        P = [outer, ...islands].flat(),
        from = S.at.length / 3,
        c = tones[L.tone];
      for (const q of P) {
        S.at.push(q.x, L.level, q.y);
        S.colour.push(c.r, c.g, c.b);
      }
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outer, islands)) {
        const up = (P[b].x - P[a].x) * (P[c].y - P[a].y) < (P[b].y - P[a].y) * (P[c].x - P[a].x); // (its face is the one seen from above)
        S.index.push(from + a, from + (up ? b : c), from + (up ? c : b));
      }
    }
    return [...sets.values()].map(({ small, at, colour, index }) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
      geometry.setAttribute('tone', new THREE.Float32BufferAttribute(colour, 3));
      geometry.setIndex(index);
      geometry.computeBoundingSphere();
      return { small, geometry };
    });
  }
  // sky: [low, high], 0xrrggbb: what the water mirrors, near the horizon and overhead
  function build(api, sky) {
    if (!sheets) sheets = makeSheets();
    const low = U.lin(sky[0]),
      high = U.lin(sky[1]),
      glow = new THREE.Color(1, 0.92, 0.78),
      uniforms = {
        uSun: { value: api.SUN_DIR },
        uGlow: { value: glow.clone() },
        uLow: { value: low.clone() },
        uHigh: { value: high.clone() },
        uEye: { value: new THREE.Vector3() },
        uT: { value: 0 },
        uHour: { value: new THREE.Color(1, 1, 1) } // the hour's light, as a share of the day's (render/day-light.js)
      },
      material = new THREE.MeshBasicMaterial();
    material.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 tone; varying vec3 vLake, vTone;').replace('#include <project_vertex>', VERTEX); // prettier-ignore
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', HEAD)
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', FRAG);
    };
    material.customProgramCacheKey = () => 'florida-lake';
    const ponds = [];
    for (const { geometry, small } of sheets) {
      const mesh = new THREE.Mesh(geometry.clone(), material); // (the engine throws a world's own geometry away with it)
      mesh.matrixAutoUpdate = false;
      api.add(mesh);
      if (small) ponds.push(mesh);
    }
    api.onUpdate(() => {
      const now = SW.dayLight && SW.dayLight.now,
        u = uniforms,
        eye = api.camera.getWorldPosition(u.uEye.value);
      u.uT.value = (SW.wind ? SW.wind.t : 0) % 4000;
      if (now) u.uHour.value.copy(now.sky).multiplyScalar(1.1);
      else u.uHour.value.setRGB(1, 1, 1);
      u.uLow.value.copy(low);
      u.uGlow.value.copy(glow);
      if (now) {
        u.uLow.value.lerp(now.warm, 0.6 * now.band);
        u.uGlow.value.multiply(now.sun).multiplyScalar(1.6);
      }
      for (const m of ponds) m.visible = m.geometry.boundingSphere.distanceToPoint(eye) < NEAR;
    });
  }
  SW.floridaLakes = { shore, lakeAt: (x, z) => shore(x, z) > 0, level, build, FAR, count: lakes.length, lakes };
})();
