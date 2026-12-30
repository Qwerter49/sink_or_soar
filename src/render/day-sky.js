/* The sky of a Full day (docs/FULL-DAY.md) on phones, Low and High: a dome round the camera, coloured for every dot by the hour's light
   (render/day-light.js). Every other flight has the dome that world/engine-world.js paints once. Ultra and Max have a sky of their own
   (render/ultra/core.js); they take the colours of twilight from here (TWILIGHT).

   What it draws, each over the one before:
     1. the world's own sky (skyGrad), as bright as the hour's sky,
     2. the warm band that lies along the horizon while the sun is low, most of it under the sun,
     3. twilight: rose light high over the band; and on the side away from the sun a pink belt with the earth's own shadow, grey-blue, under it. As the
        sun goes down behind the horizon the shadow climbs and pushes the belt up before it. That is what a clear evening looks like,
     4. in the evening streaks of thin ice cloud nine kilometres up. They catch the last sun, so they glow after the ground has gone dark,
     5. the sun: a glow and its disc. The land is drawn over the dome, so the sun goes down behind the hills.

   To change: BAND (how far up the warm light reaches), TWILIGHT_AT (where the rose light, the belt and the shadow lie), DISC (the sun), STREAKS. Their
   colours and hours stand with the other light in BY_HOUR in render/day-light.js.
   Uses: util/util.js, sim/day.js, world/engine-world.js, THREE (three.js r128, loaded from index.html).
   Used by: render/day-light.js (frame, off, uniforms), render/ultra/core.js (TWILIGHT, uniforms). Tests: tests/full-day.cjs. */
(function () {
  'use strict';
  const E = SW.engine,
    { lin, lerp, smooth } = SW.util;

  const BAND = {
    away: 0.3, // share of the warm band opposite the sun
    high: 0.14 // how far up it reaches (sine of the angle: 0.14 is 8 degrees)
  };
  // Heights are sines of the angle over the horizon, as `high` above: [middle, how wide]
  const TWILIGHT_AT = {
    rose: [0.27, 0.15],
    belt: [0.12, 0.08], // over the earth's shadow
    shadow: [0.62, 0.72, 0.9] // the sky's red, green and blue in the earth's shadow, x what they were
  };
  const DISC = {
    sun: 1, // degrees from its middle to its rim. The real one is 0.27: too few pixels on a phone to be seen as a sun
    glow: 13, // degrees: how far the glow round it reaches
    shine: 0.75 // how strong the glow is next to the disc, 0..1
  };
  const STREAKS = { most: 0.55, from: 17, all: 18.75 }; // how much they hide the sky, 0..1; the hours when they come

  const f = v => v.toFixed(3);
  // Shared with Ultra and Max: plain objects, because three.js copies its own vectors for each material (as in render/hill-shade.js)
  const U = {
    uTwilight: { value: { x: 0, y: 0, z: 0, w: 0 } }, // the colour of twilight; w: how much of it there is, 0..1
    uBelt: { value: { x: 0, y: 0 } } // x: how high the earth's shadow stands opposite the sun (sine of the angle)
  };
  // swTwilight(c, d, toward): the sky's colour c in the direction d with the twilight over it. toward: 0 opposite the sun .. 1 under it
  const TWILIGHT = `uniform vec4 uTwilight; uniform vec2 uBelt;
vec3 swTwilight(vec3 c, vec3 d, float toward) {
  if (uTwilight.a <= 0.0) return c;
  float up = max(d.y, 0.0), away = 1.0 - toward,
    rose = (up - ${f(TWILIGHT_AT.rose[0])}) / ${f(TWILIGHT_AT.rose[1])}, belt = (up - uBelt.x - ${f(TWILIGHT_AT.belt[0])}) / ${f(TWILIGHT_AT.belt[1])};
  c *= mix(vec3(1.0), vec3(${TWILIGHT_AT.shadow.map(f).join(', ')}), uTwilight.a * away * (1.0 - smoothstep(uBelt.x, uBelt.x + 0.06, up)));
  return mix(c, uTwilight.rgb, uTwilight.a * max(exp(-rose * rose) * toward * toward * toward, 0.7 * exp(-belt * belt) * away));
}`;

  /* ---------- The dome ---------- */
  let dome = null; // made when the first Full day begins, so that no other flight pays for it
  // Clouds of soft noise that repeat without a seam, for the streaks: red, 0..1
  function noise() {
    const N = 128,
      rand = SW.util.makeRand(11);
    const layers = [8, 16, 32].map(cells => ({ cells, at: Float32Array.from({ length: cells * cells }, rand) }));
    const value = ({ cells, at }, x, y) => {
      const u = (x / N) * cells,
        v = (y / N) * cells,
        i = Math.floor(u),
        j = Math.floor(v),
        fu = SW.util.smooth(0, 1, u - i),
        fv = SW.util.smooth(0, 1, v - j),
        p = (a, b) => at[((j + b) % cells) * cells + ((i + a) % cells)];
      return (p(0, 0) * (1 - fu) + p(1, 0) * fu) * (1 - fv) + (p(0, 1) * (1 - fu) + p(1, 1) * fu) * fv;
    };
    const tex = E.canvasTex(N, N, g => {
      const img = g.createImageData(N, N);
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const k = (y * N + x) * 4;
          img.data[k] =
            img.data[k + 1] =
            img.data[k + 2] =
              255 * (0.55 * value(layers[0], x, y) + 0.3 * value(layers[1], x, y) + 0.15 * value(layers[2], x, y));
          img.data[k + 3] = 255;
        }
      g.putImageData(img, 0, 0);
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }
  function make() {
    const color = () => ({ value: new THREE.Color() });
    dome = new THREE.Mesh(
      new THREE.SphereGeometry(15000, 24, 12),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          ...U,
          uTop: color(), // overhead...
          uMid: color(), // ...10 degrees up...
          uHor: color(), // ...and at the horizon
          uWarm: color(),
          uGlow: color(), // round the sun
          uFace: color(), // the sun's disc
          uIce: color(), // the streaks
          uHow: { value: new THREE.Vector2() }, // x: how much warm band, y: how much the streaks hide
          uShut: { value: new THREE.Vector4() }, // rgb: the underside of clouds that cover the whole sky, w: how closed it is, 0..1
          uDisc: { value: new THREE.Vector3(0, 1, 0) }, // toward the sun's disc, which can be below the horizon
          tNoise: { value: noise() }
        },
        vertexShader: `varying vec3 vD;
void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }`,
        fragmentShader: `varying highp vec3 vD; uniform vec3 uTop, uMid, uHor, uWarm, uGlow, uFace, uIce; uniform vec2 uHow; uniform vec4 uShut; uniform highp vec3 uDisc; uniform sampler2D tNoise;
${TWILIGHT}
void main() {
  highp vec3 d = normalize(vD);
  float up = max(d.y, 0.0), toward = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(uDisc.xz + 1e-5));
  vec3 c = up < 0.18 ? mix(uHor, uMid, up / 0.18) : mix(uMid, uTop, pow((up - 0.18) / 0.82, 0.7));
  c = mix(c, uWarm, uHow.x * mix(${f(BAND.away)}, 1.0, toward * toward * toward) * exp(-up / ${f(BAND.high)}));
  c = swTwilight(c, d, toward);
  if (uHow.y > 0.0 && up > 0.03) { // drawn out along the high wind, and torn by a slower noise
    highp vec2 p = d.xz / (up + 0.1);
    float warp = texture2D(tNoise, p * 0.09).r, s = texture2D(tNoise, vec2(p.x * 0.07 + p.y * 0.05, p.y * 0.42 - p.x * 0.1) + warp * 0.2).r,
      fine = texture2D(tNoise, vec2(p.x * 0.2, p.y * 1.7) + warp * 0.5).r;
    c = mix(c, uIce, uHow.y * smoothstep(0.52, 0.8, s * 0.7 + fine * 0.35) * smoothstep(0.03, 0.2, up));
  }
  float to = max(dot(d, uDisc), 0.0), far = length(d - uDisc) * 57.3; // (degrees to the middle of the sun)
  c = mix(c, uGlow, 0.4 * pow(to, 24.0) + 0.1 * pow(to, 4.0));
  float near = max(1.0 - far / ${f(DISC.glow)}, 0.0);
  c = mix(c, mix(uGlow, uFace, near), ${f(DISC.shine)} * near * near * near);
  // (from high up you see sky under the level horizon, down to where the land ends: the sun is gone there)
  c = mix(c, uFace, (1.0 - smoothstep(${f(DISC.sun * 0.88)}, ${f(DISC.sun * 1.04)}, far)) * smoothstep(-0.02, -0.008, d.y));
  if (uShut.w > 0.0) { // an over-developed day (sim/day-weather.js): gray from edge to edge, darker in patches, paler far out
    highp vec2 p = d.xz / (up + 0.14);
    float lumps = 0.6 * texture2D(tNoise, p * 0.11).r + 0.4 * texture2D(tNoise, p * 0.31 + 0.4).r;
    c = mix(c, uShut.rgb * mix(1.25, 0.65 + 0.6 * lumps, smoothstep(0.0, 0.25, up)), uShut.w * smoothstep(0.0, 0.05, up + 0.02 + 0.03 * uShut.w));
  }
  gl_FragColor = linearToOutputTexel(vec4(c, 1.0));
  gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; // (or the slow fades of an evening sky show as steps)
}`
      })
    );
    dome.name = 'the sky of a Full day';
    dome.renderOrder = -1; // first of all, where engine-world.js has its own: everything else is drawn over it
    dome.frustumCulled = false;
    E.scene.add(dome);
  }

  /* ---------- Each frame of a Full day ---------- */
  const FACE = new THREE.Color(),
    WHITE = new THREE.Color(1, 1, 1),
    SHUT = [0.36, 0.44, 0.55]; // the light of a sky that clouds have closed, seen from below
  /* light: render/day-light.js's light of the hour; glow: the hue of the light round the sun; disc: toward the sun's disc; shown: false on Ultra and
     Max, which take the colours of twilight alone. */
  function frame(light, glow, disc, shown) {
    const { rose, blush } = light;
    Object.assign(U.uTwilight.value, { x: rose.r, y: rose.g, z: rose.b, w: blush });
    U.uBelt.value.x = Math.max(0, -disc.y); // (as far as the sun is under the horizon on its side)
    if (!shown) return off(true);
    if (!dome) make();
    const u = dome.material.uniforms,
      dawn = E.world.sunrise, // (a sunrise world paints its own sky, as it is: not dimmed by the hour's light)
      skyGrad = dawn ? dawn.sky : E.world.skyGrad,
      shade = dawn ? WHITE : light.sky;
    dome.visible = true;
    E.gradSky.visible = false;
    dome.position.copy(E.camera.position);
    u.uTop.value.copy(lin(skyGrad.top)).multiply(shade);
    u.uMid.value.copy(lin(skyGrad.mid)).multiply(shade);
    u.uHor.value.copy(lin(skyGrad.hor)).multiply(shade);
    u.uWarm.value.copy(light.warm);
    u.uGlow.value.copy(lin(0xfff6e0)).multiply(glow);
    FACE.setRGB(1, lerp(0.8, 1, smooth(0.05, 0.7, light.sun.g)), lerp(0.34, 0.95, smooth(0.1, 0.95, light.sun.g)));
    u.uFace.value.copy(glow).lerp(FACE, 0.9); // (far brighter than a screen can show: paler than its light, and yellow before it is orange)
    u.uIce.value.copy(light.ice);
    u.uHow.value.set(light.band, STREAKS.most * SW.day.now.veil * SW.util.smooth(STREAKS.from, STREAKS.all, light.hour));
    const { grey } = SW.day.now,
      { sky } = light;
    u.uShut.value.set(SHUT[0] * sky.r, SHUT[1] * sky.g, SHUT[2] * sky.b, grey);
    u.uDisc.value.copy(disc);
  }
  // No Full day any more. onlyDome: Ultra or Max draws the sky, and still has the twilight.
  function off(onlyDome) {
    if (dome) dome.visible = false;
    if (!onlyDome) U.uTwilight.value.w = 0;
  }
  SW.daySky = { frame, off, TWILIGHT, uniforms: U, BAND };
})();
