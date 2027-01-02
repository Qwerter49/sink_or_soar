/* The sea of cloud of the Rio map (docs/RIO.md, "Skies"): on an early morning a layer of cloud lies over the city and the sea, and the mountains stand out
   of it as islands: Pedra da Gávea, Pedra Bonita with the ramp, Dois Irmãos, and Corcovado with the statue. You launch over it and come down through
   it to the beach.
   It is three sheets (two on a phone), one over the other, each with holes where a tiling picture of cloud is thin: the top one shows only the heads of the
   heaps, the lowest is nearly whole, so that the layer has depth when you move. Near you the sheets swell up where the cloud is thick (BILLOW), so that the
   sea has hills and hollows; far off they lie flat. The land is drawn in front of it wherever it is higher.
   Far off, banks of heaped cloud stand along the horizon (banks(), BANK), under this sky and at sunset: dark bodies, their tops lit from the sun.
   It is a look only: the air, the wind and the lift are those of any other flight, and inside it nothing goes white yet.
   make(api, { top, show, bank }): builds it with its top at `top` m over the sea. The sea shows only while show() answers true, the banks while bank() does.
   To change: TOP in rio.js, and here DEEP (how thick), SIZE (how big the heaps are), COVER, BILLOW and BANK.
   Uses: util/util.js, a world build's api (add, onUpdate, SUN_DIR, camera), render/day-light.js (the hour's colours, when there are any), THREE. Used by: world/worlds/rio.js. */
(function () {
  'use strict';
  const U = SW.util;
  const SPAN = 120000, // m: a side of each sheet
    DEEP = 70, // m from the top sheet to the lowest
    SIZE = [2300, 610, 170], // m: the three sizes the picture of cloud is laid on at
    COVER = SW.PHONE ? [0.45, 0.96] : [0.4, 0.62, 0.96], // how much of each sheet is cloud, from the top one down (a phone draws two: each fills the screen)
    TILE = 256,
    // How high the heads of the heaps swell over a sheet (m), how far off they have sunk flat again, and the side of a square of the grid that carries them
    BILLOW = { high: 75, gone: 7000, cell: SW.PHONE ? 130 : 90 },
    // The banks along the horizon: how far off (m), and the two rows, each [how high its foot and its highest heads stand, m, how many pictures go round]
    BANK = { far: 30000, rows: [[-400, 5200, 5], [-400, 2900, 8]] };
  // A tiling picture of heaps: r how thick the cloud is there
  function heaps() {
    const px = new Uint8Array(TILE * TILE * 4),
      rand = U.makeRand(19),
      grids = [4, 8, 16, 32, 64].map(n => ({ n, v: Float32Array.from({ length: n * n }, () => rand()) })),
      soft = t => t * t * (3 - 2 * t);
    for (let y = 0, o = 0; y < TILE; y++)
      for (let x = 0; x < TILE; x++, o += 4) {
        let sum = 0,
          amp = 0.5;
        for (const { n, v } of grids) {
          const fx = (x / TILE) * n,
            fy = (y / TILE) * n,
            ix = Math.floor(fx),
            iy = Math.floor(fy),
            tx = soft(fx - ix),
            ty = soft(fy - iy),
            at = (i, j) => v[(j % n) * n + (i % n)];
          sum += amp * U.lerp(U.lerp(at(ix, iy), at(ix + 1, iy), tx), U.lerp(at(ix, iy + 1), at(ix + 1, iy + 1), tx), ty);
          amp *= 0.5;
        }
        px[o] = px[o + 1] = px[o + 2] = Math.max(0, Math.min(255, sum * 264));
        px[o + 3] = 255;
      }
    const t = new THREE.DataTexture(px, TILE, TILE, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  }
  // (the logdepthbuf lines: the renderer's depth is logarithmic on computers, and a shader of one's own has to write it the same way)
  const VERT = `#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D tHeaps; uniform vec3 uEye, uSun; uniform float uT; varying vec3 vAt; varying float vSwell, vFace;
// How high a head stands over a place, 0 .. 1: where the picture that cuts the sheet is thick, by its two largest sizes only (a finer one would come out as spikes)
float swell(vec2 p) { vec2 drift = vec2(uT * 1.6, uT * 0.7), r = vec2(0.28 * p.x + 0.96 * p.y, -0.96 * p.x + 0.28 * p.y);
  float big = texture2D(tHeaps, (r + drift) / 9100.0).r, mid = texture2D(tHeaps, (p + drift) / ${SIZE[0].toFixed(1)}).r;
  return smoothstep(0.42, 0.72, 0.42 * big + 0.58 * mid) * (0.55 + 0.9 * smoothstep(0.45, 0.75, big)); }
void main() { vec4 w = modelMatrix * vec4(position, 1.0);
  float near = 1.0 - smoothstep(${(BILLOW.gone * 0.6).toFixed(1)}, ${BILLOW.gone.toFixed(1)}, distance(uEye.xz, w.xz));
  vSwell = swell(w.xz) * near;
  vFace = (vSwell - swell(w.xz + normalize(uSun.xz + 0.0001) * 220.0) * near) * near; // (over 0: this side of a head looks to the sun)
  w.y += ${BILLOW.high.toFixed(1)} * vSwell;
  vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
  #include <logdepthbuf_vertex>
}`,
    FRAG = `#include <logdepthbuf_pars_fragment>
uniform sampler2D tHeaps; uniform vec3 uEye, uSun, uLit, uShade, uFar; uniform float uCover, uT, uLayer; varying vec3 vAt; varying float vSwell, vFace;
// How thick the cloud is over a place, 0 .. 1: heaps of four sizes, each laid on turned, so that no rows show far off
float thick(vec2 p) { vec2 drift = vec2(uT * 1.6, uT * 0.7), q = vec2(0.8 * p.x - 0.6 * p.y, 0.6 * p.x + 0.8 * p.y), r = vec2(0.28 * p.x + 0.96 * p.y, -0.96 * p.x + 0.28 * p.y);
  return 0.3 * texture2D(tHeaps, (r + drift) / 9100.0).r + 0.36 * texture2D(tHeaps, (p + drift) / ${SIZE[0].toFixed(1)}).r + 0.22 * texture2D(tHeaps, (q + drift * 1.3) / ${SIZE[1].toFixed(1)}).r + 0.12 * texture2D(tHeaps, (r - drift) / ${SIZE[2].toFixed(1)}).r; }
void main() {
  #include <logdepthbuf_fragment>
  float far = distance(uEye, vAt), n = thick(vAt.xz), cut = 1.0 - uCover;
  float soft = mix(0.05, 0.16, smoothstep(300.0, 6000.0, far)), a = smoothstep(cut * 0.72 - soft, cut * 0.72 + soft, n);
  if (a < 0.01) discard;
  // (lit from the sun's side: thicker toward the sun means this place lies in a heap's shade. The sheets below are darker: they lie in the hollows)
  float toSun = thick(vAt.xz + normalize(uSun.xz + 0.0001) * 70.0), light = clamp(0.5 + (n - toSun) * 9.0 + 1.6 * (n - cut * 0.72) - 0.3 * (1.0 - uLayer), 0.0, 1.0);
  light = clamp(light + (1.5 * vFace + 0.35 * (vSwell - 0.45)) * smoothstep(${BILLOW.gone.toFixed(1)}, 2500.0, far), 0.0, 1.0); // (the heads' sunny sides are lit, their far sides and the hollows are blue)
  vec3 c = mix(uShade, uLit, light * light * (3.0 - 2.0 * light));
  c = mix(c, uFar, smoothstep(9000.0, 45000.0, far) * 0.9);
  a *= smoothstep(2.0, 60.0, abs(uEye.y - vAt.y)) * 0.75 + 0.25; // (thin when the eye is level with a sheet, so that it does not cut the picture in two)
  gl_FragColor = vec4(c, a * 0.97);
}`;
  /* The banks along the horizon: a band round the eye. Each row's outline is read from the same picture along the compass, a whole number of times round. */
  const BANK_FRAG = `#include <logdepthbuf_pars_fragment>
uniform sampler2D tHeaps; uniform vec3 uEye, uSun, uLit, uShade, uFar; uniform float uFoot, uHigh, uRound, uNear; varying vec3 vAt;
// Round heads side by side, one to a step of x, each of its own height: 0 .. 1
float heads(float x) { float i = floor(x), f = fract(x) * 2.0 - 1.0, most = 0.0;
  for (int k = -1; k <= 1; k++) { float size = fract(sin(mod(i + float(k), 289.0) * 12.9898) * 43758.5453), d = (f - float(2 * k)) / 1.7;
    most = max(most, (0.25 + 0.75 * size) * sqrt(max(0.0, 1.0 - d * d))); }
  return most; }
void main() {
  #include <logdepthbuf_fragment>
  vec2 to = normalize(vAt.xz - uEye.xz);
  float round = atan(to.x, to.y) / 6.2831853 * uRound, up = (vAt.y - uFoot) / (uHigh - uFoot), jag = texture2D(tHeaps, vec2(round * 5.0, up * 1.7)).r;
  // (how high the bank stands in this direction: wide hills of cloud, on them round heads of two sizes, and a torn edge)
  float hill = smoothstep(0.38, 0.56, texture2D(tHeaps, vec2(round, 0.31)).r);
  float head = hill * (0.22 + 0.42 * heads(round * 13.0) + 0.17 * heads(round * 34.0 + 0.4)) + 0.05 * (jag - 0.5);
  float a = smoothstep(head + 0.025, head - 0.025, up) * smoothstep(0.02, 0.2, up);
  if (a < 0.01) discard;
  float sunward = 0.5 + 0.5 * dot(to, normalize(uSun.xz + 0.0001)), rim = smoothstep(head - 0.2, head, up), billow = texture2D(tHeaps, vec2(round * 7.0, up * 3.0)).r;
  vec3 c = mix(uShade * (0.82 + 0.35 * billow), uLit * (1.0 + 0.25 * sunward), rim * rim * (0.3 + 0.7 * sunward));
  c = mix(uFar, c, smoothstep(0.0, 0.4, up) * (uNear > 0.5 ? 0.78 : 0.55)); // (its foot is lost in the haze, the row behind more than the one before it)
  gl_FragColor = vec4(c, a);
}`,
    BANK_VERT = `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vAt;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
  #include <logdepthbuf_vertex>
}`;
  function banks(api, shared, show) {
    const rows = BANK.rows.map(([foot, high, round], i) => {
      const far = BANK.far - 2500 * i,
        m = new THREE.Mesh(
          new THREE.CylinderGeometry(far, far, high - foot, 96, 1, true),
          new THREE.ShaderMaterial({
            uniforms: { ...shared, uFoot: { value: foot }, uHigh: { value: high }, uRound: { value: round }, uNear: { value: i } },
            vertexShader: BANK_VERT,
            fragmentShader: BANK_FRAG,
            transparent: true,
            depthWrite: false,
            side: THREE.BackSide
          })
        );
      m.frustumCulled = false;
      m.renderOrder = -0.6 + 0.01 * i; // before the sea of cloud, which lies in front of them
      m.userData.y = (foot + high) / 2;
      api.add(m);
      return m;
    });
    return () => {
      const on = show();
      for (const m of rows) {
        m.visible = on;
        m.position.set(shared.uEye.value.x, m.userData.y, shared.uEye.value.z);
      }
    };
  }
  // A level sheet with a fine grid in its middle, wide enough for the heads to have sunk flat at its edge, and a few large squares out to the horizon
  function sheet() {
    const at = [-SPAN / 2, -30000, -14000],
      fine = Math.ceil((BILLOW.gone + 2000) / BILLOW.cell);
    for (let i = -fine; i <= fine; i++) at.push(i * BILLOW.cell);
    at.push(14000, 30000, SPAN / 2);
    const n = at.length,
      g = new THREE.PlaneGeometry(1, 1, n - 1, n - 1).rotateX(-Math.PI / 2),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, at[i % n], 0, at[(i / n) | 0]);
    return g;
  }
  function make(api, { top, show, bank }) {
    const picture = heaps(),
      shared = {
        tHeaps: { value: picture },
        uEye: { value: new THREE.Vector3() },
        uSun: { value: api.SUN_DIR },
        uLit: { value: new THREE.Color(1, 1, 1) },
        uShade: { value: new THREE.Color(0.62, 0.68, 0.8) },
        uFar: { value: new THREE.Color(0.8, 0.85, 0.9) },
        uT: { value: 0 }
      },
      grid = sheet(),
      sheets = COVER.map((cover, i) => {
        const m = new THREE.Mesh(
          grid,
          new THREE.ShaderMaterial({
            uniforms: { ...shared, uCover: { value: cover }, uLayer: { value: 1 - i / (COVER.length - 1) } },
            vertexShader: VERT,
            fragmentShader: FRAG,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide
          })
        );
        m.frustumCulled = false;
        m.renderOrder = -0.4 + 0.01 * (COVER.length - i); // after the sea, from the lowest sheet up, before the clouds
        m.userData.y = top - (DEEP * i) / (COVER.length - 1);
        api.add(m);
        return m;
      }),
      white = new THREE.Color(1, 1, 1),
      WARM = new THREE.Color(1, 0.86, 0.7),
      bankShared = {
        tHeaps: shared.tHeaps,
        uEye: shared.uEye,
        uSun: shared.uSun,
        uLit: { value: new THREE.Color(1, 0.75, 0.55) },
        uShade: { value: new THREE.Color(0.4, 0.36, 0.52) },
        uFar: { value: new THREE.Color(0.8, 0.65, 0.65) }
      },
      horizon = banks(api, bankShared, bank);
    api.onUpdate(() => {
      const on = show();
      for (const m of sheets) m.visible = on;
      api.camera.getWorldPosition(shared.uEye.value);
      horizon();
      const light = SW.dayLight && SW.dayLight.now;
      if (light && bank()) {
        bankShared.uLit.value.copy(light.sun).lerp(light.warm, 0.5).lerp(white, 0.25);
        bankShared.uShade.value.setRGB(0.36, 0.34, 0.54).lerp(light.rose, 0.3);
        bankShared.uFar.value.setRGB(0.7, 0.62, 0.72).lerp(light.warm, 0.4);
      }
      if (!on) return;
      const e = shared.uEye.value,
        now = SW.dayLight && SW.dayLight.now;
      shared.uT.value = (SW.wind ? SW.wind.t : 0) % 20000;
      // (the hour's light: gold on the sunny sides while the sun is low, blue in the shade)
      if (now) {
        shared.uLit.value.copy(white).lerp(now.sun, 0.3).lerp(WARM, 0.2).multiplyScalar(1.08);
        shared.uShade.value.setRGB(0.38, 0.43, 0.63).lerp(now.sky, 0.2);
        shared.uFar.value.setRGB(0.86, 0.8, 0.8).lerp(now.warm, 0.25);
      }
      // (moved by whole squares of the grid, or the heads would creep as you fly)
      for (const m of sheets) m.position.set(Math.round(e.x / BILLOW.cell) * BILLOW.cell, m.userData.y, Math.round(e.z / BILLOW.cell) * BILLOW.cell);
    });
  }
  SW.rioMist = { make };
})();
