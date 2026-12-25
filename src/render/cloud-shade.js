/* Ground Horny: cloud shadows. Each cumulus darkens the ground, the forest canopy, trees and rocks under it. Done in the
   surface shaders (a world-space test per pixel), so the shadow lies on whatever is there instead of on a draped mesh that the canopy hides.
   A world fills the shadow list each frame with set(list); the nearest N are used. Materials opt in with add(material).
   Uses: util/util.js, world/engine-world.js, THREE (three.js r128, loaded from index.html).
   Used by: world/engine-world.js, world/canopy.js, world/worlds/lookout.js, world/worlds/hensons.js, render/gfx.js.
*/
(function () {
  'use strict';
  const N = 16;
  const u = { uCS: { value: Array.from({ length: N }, () => new THREE.Vector4(0, 0, 1, 0)) }, uCSk: { value: 0.55 }, uCSn: { value: 0 } }; // uCSn: how many are in use (set() packs them first): the loop stops there
  const VERT = `#include <project_vertex>
  { vec4 csw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    csw = instanceMatrix * csw;
  #endif
    vCSPos = (modelMatrix * csw).xyz; }`;
  const PARS = `uniform vec4 uCS[${N}]; uniform float uCSk; uniform float uCSn; varying vec3 vCSPos;
float csShade(vec2 p) {
  float s = 0.0;
  for (int i = 0; i < ${N}; i++) {
    if (float(i) >= uCSn) break;
    vec4 c = uCS[i]; if (c.w <= 0.0) continue;
    vec2 d = (p - c.xy) / c.z; float r = length(d); if (r > 1.3) continue;
    float a = atan(d.y, d.x), lump = 0.12 * sin(a * 5.0 + c.x * 0.01) + 0.08 * sin(a * 3.0 - c.y * 0.013);
    s = max(s, c.w * (1.0 - smoothstep(0.5 + lump, 1.0 + lump, r)));
  }
  return s;
}
`;
  // solid: nothing shows through the material, so on Max its alpha is free to tell contact.js how much of its light is the sun's
  function patch(sh, solid) {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vCSPos;\n' + sh.vertexShader.replace('#include <project_vertex>', VERT);
    const ultra = SW.ultra && SW.ultra.clouds; // Ultra: the shadows of the volumetric clouds, on the ground before the haze (render/ultra/clouds.js)
    if (ultra) {
      Object.assign(sh.uniforms, ultra.U);
      sh.fragmentShader = sh.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + ultra.SHADE_GLSL);
    }
    // after the fog: haze would otherwise wash a shadow out a few hundred metres away, and from the air you see them for miles
    sh.fragmentShader =
      PARS +
      sh.fragmentShader.replace(
        '#include <fog_fragment>',
        ultra
          ? `#ifdef SW_MAX
  // Max: a cloud takes the sun away and leaves the light of the sky. (Open ground gets as dark as on Ultra; what was in the shade already does not get darker.)
  float swSunL = dot(reflectedLight.directDiffuse + reflectedLight.directSpecular, vec3(0.3, 0.6, 0.1)), swSkyL = dot(reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular, vec3(0.3, 0.6, 0.1)),
    swShare = clamp(swSunL / max(swSunL + swSkyL, 1e-5), 0.0, 1.0);
  #define SW_UNDER mix(vec3(0.95, 1.05, 1.18), vec3(0.15, 0.18, 0.23), swShare)${
    solid
      ? `
  gl_FragColor.a = 0.92 * swShare * (1.0 - 0.9 * swShade(vCSPos)); // (for contact.js: how much of the light is the sun's; 1 would mean "not told")`
      : ''
  }
#else
  #define SW_UNDER vec3(0.3, 0.36, 0.46)
#endif
  if (uAir.x > 0.5) gl_FragColor.rgb *= mix(vec3(1.0), SW_UNDER, swShade(vCSPos));
#include <fog_fragment>
  if (uAir.x < 0.5) gl_FragColor.rgb *= 1.0 - uCSk * csShade(vCSPos.xz);`
          : '#include <fog_fragment>\n  gl_FragColor.rgb *= 1.0 - uCSk * csShade(vCSPos.xz);'
      );
  }
  const base = THREE.Material.prototype.onBeforeCompile;
  function add(m) {
    if (!m || m.userData.cloudShade || !SW.FEAT.cloudShadows) return m; // the phone build has no cloud shadows (~13% of the frame)
    m.userData.cloudShade = true;
    m.needsUpdate = true;
    const prev = m.onBeforeCompile !== base ? m.onBeforeCompile : null,
      prevKey = prev ? m.customProgramCacheKey : null;
    m.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      patch(sh, !m.transparent && !m.alphaToCoverage);
    };
    m.customProgramCacheKey = () =>
      (prevKey ? prevKey.call(m) : '') +
      (SW.ultra && SW.ultra.max && (m.transparent || m.alphaToCoverage) ? '|cloudshade1c' : '|cloudshade1'); // (asked each time: Ultra and Max name theirs differently)
    return m;
  }
  const _cam = new THREE.Vector3();
  // list: [{ x, z, r, op }] (op 0..1); cam: a camera, to keep the nearest
  function set(list, cam) {
    if (!SW.FEAT.cloudShadows) return; // (phone: no shadows, nothing to sort)
    if (cam) cam.getWorldPosition(_cam);
    const on = list.filter(s => s.op > 0.005);
    if (on.length > N) on.sort((a, b) => Math.hypot(a.x - _cam.x, a.z - _cam.z) - Math.hypot(b.x - _cam.x, b.z - _cam.z));
    for (let i = 0; i < N; i++) {
      const s = on[i],
        v = u.uCS.value[i];
      if (s) v.set(s.x, s.z, s.r, s.op);
      else v.w = 0;
    }
    u.uCSn.value = Math.min(N, on.length);
  }
  const clear = () => {
    for (const v of u.uCS.value) v.w = 0;
    u.uCSn.value = 0;
  };
  SW.cloudShade = { add, set, clear, uniforms: u };
})();
