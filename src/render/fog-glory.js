/* The pilot's glory on the morning fog of a Full day: the same rings and the same shadow of your glider as on a cloud (render/glory.js), on the
   white sea in the valley (render/valley-fog.js).

   Where you see it: opposite the sun, so out over the valley and down, as soon as the sun stands high enough behind Lookout to shine on the fog
   there. The sun is low then, and your shadow falls far out, so on fog the glory shows from farther off than on a cloud (LOOK.RANGE); far off the
   shadow is only a faint smudge.

   How it works:
     reach()   how far down the sunbeam past the glider the fog begins, and how much of a glory it can show there: enough fog, in the sun.
               render/glory.js asks this when there is no cloud on the way, and keeps the numbers for the shaders.
     GLSL      swFogGlory(p, lit): what the fog's colour at the place p is multiplied by. lit: how much of the sun is on it, 0..1.
     draw()    phones, Low and High: the fog is painted by every material there is, and these have no room for one more picture. So the rings are a
               see-through disc of their own that lies on the fog, and what stands before it hides it. It multiplies the picture behind it.
               Ultra and Max: render/ultra/fog.js asks swFogGlory for every dot of its fog, and draw() does nothing.

   To change: LOOK. The size of the rings is the cloud's (DROPS in render/glory.js).
   Uses: util/util.js, render/glory.js, render/valley-fog.js, sim/day.js, THREE (three.js r128, index.html); in flight also world/engine-world.js,
     render/glider-model.js (glider).
   Used by: render/glory.js (reach, draw, once a frame while a glider is in the air), render/ultra/fog.js (GLSL). */
(function () {
  'use strict';
  const { lerp, smooth } = SW.util,
    F = SW.valleyFog,
    G = SW.glory;

  const LOOK = {
    BRIGHT: 0.45, // how much brighter the rings are than the fog (natural logs)
    COLOUR: 2.6, // how strong their colours are
    FLAT: 0.6, // on phones, Low and High, which draw the fog in the screen's own colours: how much of both
    RANGE: [800, 1500], // m from the glider to the fog: all of the glory up to the first (2,600 ft), none from the second on (4,900 ft)
    SHADOW: [0.55, 0.2], // how dark the glider's shadow is, 0 none .. 1 black: close by, and as far off as the glory shows
    FOG: [0.35, 0.75], // how much fog there has to be (render/valley-fog.js at): none of the glory, all of it
    SUN: [0.15, 0.5] // and how much sun on it
  };

  /* ---------- Where ---------- */
  const STEP = 20; // m along the beam
  const found = { m: Infinity, much: 0 };
  // From g toward s, the sun: { m to the fog, much 0..1 }.
  function reach(g, s) {
    found.m = Infinity;
    found.much = 0;
    if (!F.now || s.y <= 0.02) return found;
    const E = SW.engine,
      highest = F.uniforms.uValleyFog.value.y; // no fog above this
    for (let m = Math.max(0, (g.y - highest) / s.y); m < LOOK.RANGE[1]; m += STEP) {
      const x = g.x - s.x * m,
        y = g.y - s.y * m,
        z = g.z - s.z * m,
        fog = F.at(x, z);
      if (y < E.gridH(x, z)) break; // the shadow lies on the ground
      if (fog.top < y) continue;
      found.m = m;
      found.much = smooth(LOOK.RANGE[1], LOOK.RANGE[0], m) * smooth(...LOOK.FOG, fog.amount) * smooth(...LOOK.SUN, fog.sun);
      break;
    }
    return found;
  }

  /* ---------- How it looks ---------- */
  const f = v => v.toFixed(4);
  // x: how much of the glory shows on the fog, 0..1; y: how dark the shadow is
  G.U.uGloFog = { value: new THREE.Vector4(0, 0, 0, 0) };
  const GLSL = `
uniform vec4 uGloFog;
vec3 swFogGlory(vec3 p, float lit) {
  vec3 v = p - uGloEye.xyz; float down = -dot(v, uGloSun);
  if (uGloFog.x <= 0.0 || down <= 0.0) return vec3(1.0);
  float place = length(v + uGloSun * down) / down * ${f(G.WIDTH)};
  if (place >= 1.0) return vec3(1.0);
  vec3 ring = swGloRing(place); float much = uGloFog.x * lit * smoothstep(1.0, 0.8, place);
  // (as on a cloud: colour is laid on by taking the other colours away)
  return exp(much * (${f(LOOK.BRIGHT)} * dot(ring, vec3(0.2126, 0.7152, 0.0722)) - ${f(LOOK.COLOUR)} * (max(ring.r, max(ring.g, ring.b)) - ring)))
    * (1.0 - uGloFog.x * uGloFog.y * lit * swGloShade(p));
}
`;

  /* ---------- The disc of phones, Low and High ---------- */
  const AROUND = 48, // its corners round the middle
    OUT = 6; // and from the middle out
  let disc = null;
  function make() {
    const at = [0, 0, 0],
      index = [];
    for (let r = 1; r <= OUT; r++) for (let a = 0; a < AROUND; a++) at.push((r / OUT) * Math.cos((a / AROUND) * 2 * Math.PI), (r / OUT) * Math.sin((a / AROUND) * 2 * Math.PI), 0); // prettier-ignore
    const corner = (r, a) => (r ? 1 + (r - 1) * AROUND + (a % AROUND) : 0);
    for (let r = 1; r <= OUT; r++)
      for (let a = 0; a < AROUND; a++) {
        index.push(corner(r - 1, a), corner(r, a), corner(r, a + 1));
        if (r > 1) index.push(corner(r - 1, a), corner(r, a + 1), corner(r - 1, a + 1));
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(index);
    disc = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...F.uniforms, ...G.U, uFogTop: { value: 0 }, uFloor: { value: SW.day.LZ_ASL } },
        // Each corner goes from the pilot's eye out along a cone round the line away from the sun, down to where the fog begins
        vertexShader: `uniform vec4 uGloEye; uniform vec3 uGloSun; uniform float uFogTop; varying highp vec3 vAt;
void main() {
  vec3 side = normalize(cross(uGloSun, vec3(0.0, 1.0, 0.0))), up = cross(side, uGloSun);
  vec3 d = normalize(-uGloSun + (side * position.x + up * position.y) * ${f(1 / G.WIDTH)});
  vAt = uGloEye.xyz + d * min((uFogTop - uGloEye.y) / min(d.y, -0.01), 9000.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
}`,
        fragmentShader: `varying highp vec3 vAt; uniform float uFloor; ${G.GLSL}${GLSL}${F.PARTS}${F.VIEW}
void main() {
  highp vec3 d = normalize(vAt - cameraPosition);
  float hides = 1.0 - swSeaFog(cameraPosition, d, (uFloor - cameraPosition.y) / min(d.y, -0.01)).a; // how much of what you see there is fog
  gl_FragColor = vec4(0.5 * mix(vec3(1.0), swFogGlory(vAt, ${f(LOOK.FLAT)} * swFogAt(vAt + d * 60.0).z), hides), 1.0); // (half, because the blending below doubles it)
}`,
        // the picture behind it x this x 2
        blending: THREE.CustomBlending,
        blendSrc: THREE.DstColorFactor,
        blendDst: THREE.SrcColorFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    disc.frustumCulled = false;
    disc.name = "the pilot's glory on the fog";
    disc.renderOrder = -0.3; // after the solid world and the fog before the sky
    SW.engine.scene.add(disc);
  }
  // Once a frame. much: how much of the glory shows now; m: how far off the fog is; g: the glider's place, s: toward the sun.
  function draw(much, m, g, s) {
    G.U.uGloFog.value.x = much;
    G.U.uGloFog.value.y = lerp(...LOOK.SHADOW, smooth(300, LOOK.RANGE[1], m));
    const shows = much > 0 && !(SW.ultra && SW.ultra.on);
    if (shows && !disc) make();
    if (!disc) return;
    disc.visible = shows;
    disc.material.uniforms.uFogTop.value = g.y - s.y * m;
  }

  SW.fogGlory = { LOOK, GLSL, reach, draw };
})();
