/* Max graphics: what the things that people built are made of, and the cliff and banks that a world built as objects.
   X.maxSurface(kind, src, sh) is asked by surface.js for each material on Max and gives the pieces of shader to add ({ pars, color, normal,
   rough }), or null. Kinds: land (cliff, banks), mown (the stripes on the landing field), wall (everything built), glass.
   Uses: render/ultra/core.js, surface.js, max-ground.js, THREE. Used by: render/ultra/surface.js.
*/
(function () {
  'use strict';
  const X = SW.ultra;
  const LAND = {
    pars: () => X.maxGround.NOISE_GLSL + X.maxGround.MEADOW_GLSL,
    color: `
  vec3 swLean = vec3(0.0);
  { vec3 n = normalize(vMN) * (gl_FrontFacing ? 1.0 : -1.0); float mid = swSoft(vMW.xz / 43.0), dry = clamp(0.62 * mid + 0.5 * swSoft(vMW.xz / 290.0 + 9.0) - 0.18, 0.0, 1.0);
    float green = swGreen(vColor) * smoothstep(0.45, 0.75, n.y), steep = smoothstep(0.66, 0.46, n.y + 0.12 * (swVn(vMW.xz / 1.7) - 0.5));
    swMeadow(vMW, n, vColor, swNatural(vColor, 1.0, dry) * (0.82 + 0.36 * mid), green, 0.0, steep, length(vMW - cameraPosition), diffuseColor.rgb, swLean); }`,
    normal: '  normal = normalize(normal + mat3(viewMatrix) * swLean);'
  };
  const MOWN = {
    pars: () => '',
    // The stripes are light and dark sheets: here the light and dark green of grass that leans away from you and toward you
    color: `
  diffuseColor = vec4(mix(vec3(0.045, 0.075, 0.02), vec3(0.2, 0.24, 0.1), step(0.5, dot(diffuseColor.rgb, vec3(0.4)))), 0.1);`,
    normal: ''
  };
  X.maxSurface = (kind, src, sh) => {
    const K = { land: LAND, mown: MOWN }[kind];
    if (!K) return null;
    if (kind === 'land') Object.assign(sh.uniforms, X.maxGround.uniforms());
    return { pars: K.pars(), color: K.color, normal: K.normal };
  };
})();
