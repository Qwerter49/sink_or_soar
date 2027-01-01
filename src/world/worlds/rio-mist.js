/* The sea of cloud of the Rio map (docs/RIO.md, "Skies"): on an early morning a layer of cloud lies over the city and the sea, and the mountains stand out
   of it as islands: Pedra da Gávea, Pedra Bonita with the ramp, Dois Irmãos, and Corcovado with the statue. You launch over it and come down through
   it to the beach.
   It is three flat sheets (two on a phone), one over the other, each with holes where a tiling picture of cloud is thin: the top one shows only the heads of the
   heaps, the lowest is nearly whole, so that the layer has depth when you move. The land is drawn in front of it wherever it is higher.
   It is a look only: the air, the wind and the lift are those of any other flight, and inside it nothing goes white yet.
   make(api, { top }): builds it with its top at `top` m over the sea. It shows only while show() answers true.
   To change: TOP in rio.js, and here DEEP (how thick), SIZE (how big the heaps are) and COVER.
   Uses: util/util.js, a world build's api (add, onUpdate, SUN_DIR, camera), render/day-light.js (the hour's colours, when there are any), THREE. Used by: world/worlds/rio.js. */
(function () {
  'use strict';
  const U = SW.util;
  const SPAN = 120000, // m: a side of each sheet
    DEEP = 70, // m from the top sheet to the lowest
    SIZE = [2300, 610, 170], // m: the three sizes the picture of cloud is laid on at
    COVER = SW.PHONE ? [0.45, 0.96] : [0.4, 0.62, 0.96], // how much of each sheet is cloud, from the top one down (a phone draws two: each fills the screen)
    TILE = 256;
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
varying vec3 vAt;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
  #include <logdepthbuf_vertex>
}`,
    FRAG = `#include <logdepthbuf_pars_fragment>
uniform sampler2D tHeaps; uniform vec3 uEye, uSun, uLit, uShade, uFar; uniform float uCover, uT, uLayer; varying vec3 vAt;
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
  vec3 c = mix(uShade, uLit, light * light * (3.0 - 2.0 * light));
  c = mix(c, uFar, smoothstep(9000.0, 45000.0, far) * 0.9);
  a *= smoothstep(2.0, 60.0, abs(uEye.y - vAt.y)) * 0.75 + 0.25; // (thin when the eye is level with a sheet, so that it does not cut the picture in two)
  gl_FragColor = vec4(c, a * 0.97);
}`;
  function make(api, { top, show }) {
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
      sheets = COVER.map((cover, i) => {
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(SPAN, SPAN, 1, 1).rotateX(-Math.PI / 2),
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
      WARM = new THREE.Color(1, 0.86, 0.7);
    api.onUpdate(() => {
      const on = show();
      for (const m of sheets) m.visible = on;
      if (!on) return;
      api.camera.getWorldPosition(shared.uEye.value);
      const e = shared.uEye.value,
        now = SW.dayLight && SW.dayLight.now;
      shared.uT.value = (SW.wind ? SW.wind.t : 0) % 20000;
      // (the hour's light: gold on the sunny sides while the sun is low, blue in the shade)
      if (now) {
        shared.uLit.value.copy(white).lerp(now.sun, 0.3).lerp(WARM, 0.2).multiplyScalar(1.08);
        shared.uShade.value.setRGB(0.47, 0.53, 0.7).lerp(now.sky, 0.25);
        shared.uFar.value.setRGB(0.86, 0.8, 0.8).lerp(now.warm, 0.25);
      }
      for (const m of sheets) m.position.set(Math.round(e.x / 2000) * 2000, m.userData.y, Math.round(e.z / 2000) * 2000);
    });
  }
  SW.rioMist = { make };
})();
