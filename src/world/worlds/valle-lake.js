/* The water of the lake of Valle de Bravo (docs/VALLE.md, "The lake shore"): one flat sheet at the lake's level, cut 25 m outside its shore, over the bed that the
   ground makes (bed() in tools/valle/make-data.py). Where the ground comes up through it is the shore. For the game the lake is flat: only its light moves.
   Each pixel: green water, ripples that run with the west wind, the sky mirrored in them (more the flatter you look), dark and light lanes where gusts lie on the
   water, which pilots read the wind from, and the sun's glitter.
   To change: COLOURS (0xrrggbb) and FRAG.
   SW.valleLake: { LEVEL, build(api, sky) }; sky: [horizon, zenith] as 0xrrggbb.
   Uses: util/util.js, world/worlds/valle-lake-data.js, a world build's api; render/day-light.js, sim/wind.js (in flight); THREE. Used by: world/worlds/valle.js. */
(function () {
  'use strict';
  const U = SW.util,
    { level: LEVEL, ring: RING } = SW.valleLakeData,
    COLOURS = { deep: 0x23482f, pale: 0x3c5f40 },
    GLOW = new THREE.Color(1, 0.92, 0.78),
    HEAD = `#include <common>
varying vec3 vLake; uniform vec3 uSun, uGlow, uLow, uHigh, uEye, uHour, uDeep, uPale; uniform float uT;`,
    // t: along the way the wind goes (to compass 105), s: across it
    FRAG = `vec3 eye = uEye - vLake; float far = length(eye); eye /= far;
  vec2 p = vLake.xz, q = vec2(0.966 * p.x + 0.259 * p.y, 0.966 * p.y - 0.259 * p.x);
  float calm = exp(-far * 0.005), t = q.x - uT * 1.6, s = q.y;
  float gust = 0.5 + 0.25 * sin(s * 0.021 + 1.9 * sin(q.x * 0.0031 - uT * 0.02)) + 0.25 * sin(s * 0.0083 + 2.3 * sin(q.x * 0.0017 + 1.3) + uT * 0.015);
  float w1 = t * 0.62 + 1.3 * sin(s * 0.13 + uT * 0.2), w2 = t * 1.31 + s * 0.42 + 0.8 * sin(s * 0.31), w3 = t * 2.3 - s * 0.9 + 0.6 * sin(t * 0.37);
  vec2 tilt = calm * (0.5 + 0.8 * gust) * vec2(0.03 * sin(w1) + 0.026 * sin(w2) + 0.02 * sin(w3), 0.012 * sin(w2 + 1.0) - 0.014 * sin(w3));
  tilt = vec2(0.966 * tilt.x - 0.259 * tilt.y, 0.259 * tilt.x + 0.966 * tilt.y);
  vec3 n = normalize(vec3(tilt.x, 1.0, tilt.y)), up = reflect(-eye, n); up.y = abs(up.y);
  float mirror = min(0.02 + 0.98 * pow(1.0 - max(0.0, dot(n, eye)), 5.0), 0.7) * mix(1.0, 0.72, gust);
  vec3 lit = mix(mix(uDeep, uPale, 0.25 + 0.5 * gust), mix(uLow, uHigh, sqrt(clamp(up.y, 0.0, 1.0))), mirror);
  float g = max(0.0, dot(up, uSun)); lit += uGlow * (1.6 * pow(g, 600.0) + 0.2 * pow(g, 40.0) * (0.4 + gust));
  vec4 diffuseColor = vec4(lit * uHour, 1.0);`;
  let sheet = null; // made once, kept over the builds
  function geometry() {
    const shape = new THREE.Shape();
    for (let i = 0; i < RING.length; i += 2) shape[i ? 'lineTo' : 'moveTo'](RING[i], -RING[i + 1]);
    return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, LEVEL, 0);
  }
  function build(api, sky) {
    sheet = sheet || geometry();
    const low = U.lin(sky[0]),
      u = {
        uSun: { value: api.SUN_DIR },
        uGlow: { value: GLOW.clone() },
        uLow: { value: low.clone() },
        uHigh: { value: U.lin(sky[1]) },
        uDeep: { value: U.lin(COLOURS.deep) },
        uPale: { value: U.lin(COLOURS.pale) },
        uEye: { value: new THREE.Vector3() },
        uT: { value: 0 },
        uHour: { value: new THREE.Color(1, 1, 1) } // the hour's light, as a share of the day's (render/day-light.js)
      },
      material = new THREE.MeshBasicMaterial();
    material.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLake;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLake = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', HEAD)
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', FRAG);
    };
    material.customProgramCacheKey = () => 'valle-lake';
    const mesh = new THREE.Mesh(sheet.clone(), material); // (the engine throws a world's own geometry away with it)
    mesh.name = 'lake';
    api.add(mesh);
    api.onUpdate(() => {
      const now = SW.dayLight && SW.dayLight.now;
      api.camera.getWorldPosition(u.uEye.value);
      u.uT.value = (SW.wind ? SW.wind.t : 0) % 4000;
      u.uLow.value.copy(low);
      u.uGlow.value.copy(GLOW);
      if (now) {
        u.uHour.value.copy(now.sky).multiplyScalar(1.1);
        u.uLow.value.lerp(now.warm, 0.6 * now.band);
        u.uGlow.value.multiply(now.sun).multiplyScalar(1.6);
      } else u.uHour.value.setRGB(1, 1, 1);
    });
  }
  SW.valleLake = { LEVEL, build };
})();
