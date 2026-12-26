/* The morning fog of a Full day (docs/FULL-DAY.md, "How the fog leaves the mountain"): at sunrise it fills the valley like a white sea, about 400 ft
   deep and as thick as a cloud, and more of it clings to the woods on Lookout's slope. From launch you can't see the landing field until 8 to
   9:30: the less wind, the later. The sun burns it off from the middle, it holds out longest where the sun comes last, in the slope's hollows and
   under the cliffs, and by 10:45 the last of it is gone. Any other flight has none, and pays next to nothing for it (one question in each dot of
   the picture: is there any?).

   How it works:
     - A map from above says for every place how much fog lies there, how high its top is, whether the sun shines on it, and how much of it clings
       to the slope there, among the trees. The program works it out from the ground, from the hour when the sun first gets there
       (render/hill-shade.js) and from some noise, and again as the clock moves (paint(), a few rows a picture).
     - Everything that is drawn looks up how much of that fog lies between it and your eye (swValleyFog), in a few steps along the view. On phones,
       Low and High that is a piece of the shader that all materials share; Ultra and Max do it once for the whole picture
       (render/ultra/fog.js), because their materials have no room for another picture.
     - What clings to the slope is a layer too thin for steps: each dot of the ground and the trees gets the fog over itself (swCling).
       Ultra and Max do walk through it close by.
     - The sky has no distance, so while you are down in the fog a sheet is laid over it (veil).
     - Under the fog the sun is dim: render/hill-shade.js asks swUnderFog for every corner.

   How foggy a day is (SW.day.foggy) is rolled, or picked in the menu: modes/full-day.js. On a foggy day of a competition (modes/comp.js) atMidday()
   draws the last of it.

   To change: the hours in src/sim/day.js (`fog`: how thick it is); how deep, how thick and how soft it is in FOG; when each place clears in CLEAR;
   what each wind pick makes of it in BY_WIND, and what a less foggy day does in LEAST; what hangs on the slope in CLING; its colours in COLOURS.
   Uses: util/util.js, sim/day.js, world/engine-world.js, render/hill-shade.js, sim/wind.js, THREE (three.js r128, index.html). Load it before
     hill-shade.js is used and before anything is drawn.
   Used by: render/day-light.js (frame, off), render/hill-shade.js (the shader piece), render/ultra/fog.js. */
(function () {
  'use strict';
  const { clamp, lerp, smooth, linear, vnoise } = SW.util;

  const FOG = {
    deep: 122, // m over the landing field: its top at sunrise (400 ft)
    wave: 15, // m: how much the top rolls up and down
    thick: 0.033, // 1/m: at its thickest you see about 90 m, as inside a cloud (world/cloud-detail.js, WHITE)
    soft: 34, // m: how far below its top it is fully thick
    hang: 88, // m: how much higher it climbs in Lookout's hollows before it lets go
    far: 5000 // m of fog along one view: more makes no difference
  };
  // When a place is clear: so many hours after its first sun...
  const CLEAR = {
    after: 1.7, // ...out in the valley
    slope: 1.45, // ...at the foot of Lookout and on its slope (its first sun comes later)
    hollow: 0.45, // ...and this much more in a hollow
    luck: 1.1, // hours: how much sooner or later patches of it go
    last: 10.4 // but by this hour at the latest
  };
  /* What the wind of the day, None .. Very strong, makes of it, because wind mixes fog with the dry air above: how thick and how deep it is, x FOG,
     and how many hours later each place clears. */
  const BY_WIND = [
    { thick: 1.2, deep: 1.12, later: 0.4 },
    { thick: 1.1, deep: 1.06, later: 0.2 },
    { thick: 1, deep: 1, later: 0 },
    { thick: 0.7, deep: 0.85, later: -0.5 },
    { thick: 0.45, deep: 0.68, later: -1 }
  ];
  /* What the day itself makes of it (SW.day.foggy, 0..1): BY_WIND is a day with all the fog there can be. On a day with less it is thinner,
     shallower and gone sooner, and leaves more and more of the higher ground clear. */
  const LEAST = { thick: 0.5, deep: 0.4, sooner: 1.1, share: 0.5 }; // a day with hardly any: x thick, x deep, hours sooner, share of the valley
  const now = { thick: 1, deep: 1, later: 0, share: 1, less: 0 }; // the wind and the day together; less: 0 all the fog there can be .. 1 hardly any
  function today() {
    const wind = BY_WIND[clamp(SW.wind.level | 0, 0, 4)],
      foggy = SW.day.foggy;
    now.less = 1 - foggy;
    now.thick = wind.thick * lerp(LEAST.thick, 1, foggy);
    now.deep = wind.deep * lerp(LEAST.deep, 1, foggy);
    now.later = wind.later - LEAST.sooner * now.less;
    now.share = lerp(LEAST.share, 1, foggy);
    return now;
  }
  /* The fog that clings to the woods on Lookout's west slope, above the sea in the valley. It stays on a spot until so many hours after its first sun,
     so it hangs on longest under the cliffs and in the hollows, which the sun reaches last. */
  const CLING = {
    up: 42, // m: how high over the ground it reaches: a little over the treetops
    thick: 0.045, // 1/m: thicker than the sea's, because all you see through is its few metres
    after: 1.1, // hours after the first sun...
    hollow: 0.5, // ...and this much more in a hollow
    last: 10.6, // but by this hour at the latest
    near: [70, 320], // m from your eye: none, all of it. Close by it would be torn off hard at every leaf that stands before it
    bare: 0.42, // 0..1: how much of the slope has none even at its fullest: gaps between the banks...
    shade: 0.5, // ...which close where the sun comes last (after 9:30)
    // How far up the slope it climbs through the morning: [hour, m over the landing field]. Launch is at 412.
    high: linear([[7, 280], [8, 295], [8.5, 305], [9, 325], [9.5, 340], [10.5, 345]]) // prettier-ignore
  };
  // As shown on the screen, x the light of the hour: fog in a hill's shadow has the light of the sky only
  const COLOURS = { shade: [0.4, 0.46, 0.55], sun: [0.5, 0.48, 0.44] };

  /* ---------- The shader pieces ---------- */
  const BOX = { x0: -17000, z0: -13000, w: 35000, d: 21000 }, // m: the land the map covers; beyond it the fog goes on as at its rim
    W = 288,
    D = 176, // its dots
    LOW = SW.day.LZ_ASL + 40, // m: a top at 0 in the map...
    SPAN = 390, // ...and m more at 1
    STEPS = SW.PHONE ? 4 : 6; // along one view
  /* The map itself, a THREE.DataTexture from the first Full day on. (Not before: three.js draws a random number for everything it makes, and
     then a midday flight with a fixed seed would get other gusts.) */
  const picture = { 0: null, length: 1 };
  // Plain objects, because three.js copies its own vectors and textures for each material: this way all share these (as in hill-shade.js)
  const U = {
    tValleyFog: { value: picture }, // r: how much fog, g: its top (LOW, SPAN), b: how much of the sun is on it, a: how much clings to the slope
    uValleyFog: { value: { x: 0, y: 0, z: FOG.soft, w: 0 } }, // x: how thick, 1/m (0: no fog at all); y: the sea's highest top, m; z: FOG.soft; w: how thick what clings to the slope is, 1/m
    uFogBox: { value: { x: BOX.x0, y: BOX.z0, z: 1 / BOX.w, w: 1 / BOX.d } },
    uFogSun: { value: { x: 0, y: 0, z: 0 } }, // its colour in the sun...
    uFogSky: { value: { x: 0, y: 0, z: 0 } } // ...and in the shade
  };
  const num = v => v.toFixed(2),
    PARTS = `uniform sampler2D tValleyFog[1]; uniform highp vec4 uValleyFog; uniform highp vec4 uFogBox;
vec4 swFogAt(highp vec3 p) { // at the place p: x how thick, 0..1, y m from its top down to p, z how much of the sun is on it, w how much clings to the slope
  vec4 f = texture2D(tValleyFog[0], (p.xz - uFogBox.xy) * uFogBox.zw);
  highp float down = ${num(LOW)} + ${num(SPAN)} * f.g - p.y;
  return vec4(f.r * smoothstep(0.0, uValleyFog.z, down), down, f.b, f.a);
}
float swCling(vec4 f, float far) { // how much of the ground or tree at that place, far m away, the fog that clings to the slope hides, 0..1
  return (1.0 - exp(-uValleyFog.w * f.w * clamp(f.y, 0.0, ${num(1.3 * CLING.up)}))) * smoothstep(${num(CLING.near[0])}, ${num(CLING.near[1])}, far);
}
`;
  /* The fog on the way from `from` along d (length 1) for m metres: rgb its own light, a how much of what lies behind still shows.
     Steps get longer with distance: most of what you see of it is its near edge. */
  const VIEW = `uniform vec3 uFogSun; uniform vec3 uFogSky;
vec4 swSeaFog(highp vec3 from, highp vec3 d, highp float m) {
  highp float top = uValleyFog.y, a = 0.0, end = m;
  if (from.y > top) {
    if (d.y >= 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
    a = (top - from.y) / d.y; // where the view gets down to the highest top; and from there down to the top at that place
    if (a < end) a = max(a, a + swFogAt(from + d * a).y / d.y);
  }
  else if (d.y > 0.0) end = min(m, (top - from.y) / d.y);
  if (a >= end) return vec4(0.0, 0.0, 0.0, 1.0);
  highp float start = a, way = min(end - a, ${num(FOG.far)}); vec4 sum = vec4(0.0, 0.0, 0.0, 1.0);
  for (int i = 1; i <= ${STEPS}; i++) {
    float k = float(i) / ${num(STEPS)}; highp float b = start + way * k * k;
    vec4 f = swFogAt(from + d * (0.5 * (a + b)));
    float left = exp(-uValleyFog.x * f.x * (b - a));
    sum.rgb += sum.a * (1.0 - left) * mix(uFogSky, uFogSun, f.z); sum.a *= left; a = b;
  }
  return sum;
}
// ...and what clings to the slope right where the view ends (at the sky it doesn't: there that place is far outside the map)
vec4 swValleyFog(highp vec3 from, highp vec3 d, highp float m) {
  vec4 sum = swSeaFog(from, d, m);
  if (sum.a < 0.01) return sum;
  vec4 f = swFogAt(from + d * m); float hides = swCling(f, m);
  sum.rgb += sum.a * hides * mix(uFogSky, uFogSun, f.z); sum.a *= 1.0 - hides;
  return sum;
}
`;
  // For the corners: how much of the sun gets down through the fog to the place p, 0..1 (hill-shade.js)
  const UNDER =
    PARTS +
    `float swUnderFog(highp vec3 p) {
  if (uValleyFog.x <= 0.0) return 1.0;
  vec4 f = swFogAt(p);
  return mix(0.4, 1.0, exp(-uValleyFog.x * f.x * max(f.y, 0.0) * 1.6)); // (the fog spreads its light, it doesn't swallow all of it)
}
`;
  /* Into every material that has haze. three.js defines TONE_MAPPING on phones, Low and High and not on Ultra and Max, which do it for the whole
     picture instead: there the pieces fall away. The haze comes after the colours are made ready for the screen, so the fog's are screen colours too.
     (eye is where the camera is, worked out from viewMatrix: three.js fills in its own cameraPosition for some kinds of material only.) */
  const C = THREE.ShaderChunk;
  function swap(name, from, to) {
    if (!C[name].includes(from)) console.error('valley-fog.js: three.js changed its piece ' + name);
    C[name] = C[name].replace(from, () => to);
  }
  swap('fog_pars_vertex', 'varying float fogDepth;', 'varying float fogDepth; varying highp vec3 vFogWay;');
  swap('fog_vertex', 'fogDepth = - mvPosition.z;', 'fogDepth = - mvPosition.z; vFogWay = mvPosition.xyz;');
  swap(
    'fog_pars_fragment',
    'varying float fogDepth;',
    `varying float fogDepth;
#ifdef TONE_MAPPING
varying highp vec3 vFogWay;
${PARTS}${VIEW}#endif`
  );
  swap(
    'fog_fragment',
    'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );',
    `gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#ifdef TONE_MAPPING
	if (uValleyFog.x > 0.0) {
		highp float way = length(vFogWay); highp vec3 eye = -(vec4(viewMatrix[3].xyz, 0.0) * viewMatrix).xyz;
		vec4 fog = swValleyFog(eye, (vec4(vFogWay, 0.0) * viewMatrix).xyz / way, way);
		gl_FragColor.rgb = gl_FragColor.rgb * fog.a + fog.rgb;
	}
#endif`
  );
  for (const k of ['basic', 'lambert', 'phong', 'standard', 'physical', 'points', 'sprite', 'dashed', 'toon'])
    if (THREE.ShaderLib[k]) Object.assign(THREE.ShaderLib[k].uniforms, U);

  /* ---------- The map ---------- */
  const LAND_OVER = SW.day.LZ_ASL + FOG.deep + FOG.wave + FOG.hang + 20; // m
  // What does not change through the day, for every dot
  let land = null, // the world's height grid it is for
    ground = null, // m
    sun = null, // the hour of its first sun, or null until hill-shade.js knows
    near = null, // 1 on Lookout and its slope .. 0 out in the valley
    hollow = null, // 1 in a hollow of the slope .. 0 on a spur
    patch = null, // 0..1: which patches go first
    wave = null, // -1..1: how the top rolls
    gaps = null, // 0..1: where the banks on the slope are, long and level along it
    work = null; // the painting under way
  const X = i => BOX.x0 + ((i + 0.5) * BOX.w) / W,
    Z = j => BOX.z0 + ((j + 0.5) * BOX.d) / D;
  function survey() {
    const E = SW.engine,
      onLookout = SW.lookoutLift ? SW.lookoutLift.onLookout : () => 0,
      floats = () => new Float32Array(W * D);
    land = E.siteParts().near.h;
    [ground, near, hollow, patch, wave, gaps] = [floats(), floats(), floats(), floats(), floats(), floats()];
    sun = null;
    for (let j = 0, k = 0; j < D; j++)
      for (let i = 0; i < W; i++, k++) {
        const x = X(i),
          z = Z(j),
          h = (ground[k] = E.gridH(x, z)),
          beside = (E.gridH(x - 350, z) + E.gridH(x + 350, z)) / 2;
        near[k] = onLookout({ x, z });
        hollow[k] = smooth(5, 45, beside - h);
        patch[k] = 0.5 + 0.35 * vnoise(x / 900 + 3.7, z / 700) + 0.15 * vnoise(x / 310, z / 260 + 9.1);
        gaps[k] = 0.5 + 0.4 * vnoise(x / 520 + 7.3, h / 95) + 0.25 * vnoise(x / 230 + 2.2, h / 50 + 4.4);
        wave[k] = 0.6 * vnoise(x / 1300, z / 800 + 5.3) + 0.4 * vnoise(x / 420 + 1.9, z / 360);
      }
  }
  // Reads off the hill shadows when the sun gets to each place (at the height of the fog's top, or on the ground where that is higher).
  function askSun() {
    const first = SW.hillShade.firstSun;
    if (first(0, 300, 0) === null) return;
    sun = new Float32Array(W * D);
    for (let j = 0, k = 0; j < D; j++)
      for (let i = 0; i < W; i++, k++) sun[k] = first(X(i), Math.max(ground[k], SW.day.LZ_ASL + FOG.deep), Z(j));
  }
  /* Writes the map for an hour, row by row (a generator: `yield` lets the picture go on in between). toSun: toward the sun. */
  function* paint(hour, toSun) {
    const out = picture[0].image.data,
      wind = today(),
      high = CLING.high(hour),
      sunk = lerp(1, 0.7, smooth(8.5, 10, hour)),
      climb = smooth(8, 9.25, hour) * FOG.hang;
    for (let j = 0, k = 0; j < D; j++) {
      for (let i = 0; i < W; i++, k++) {
        const first = sun ? sun[k] : 8.2 + 1.2 * near[k] * hollow[k], // (not known: hollows get it last)
          clear = Math.min(
            CLEAR.last,
            Math.max(first, 7.8) +
              lerp(CLEAR.after, CLEAR.slope, near[k]) +
              CLEAR.hollow * hollow[k] * near[k] +
              CLEAR.luck * (patch[k] - 0.5) +
              wind.later
          ),
          // how much of the ground here has fog now: as it gets less, the sea breaks up into patches
          left = wind.share * smooth(clear + 0.25, clear - 0.55, hour),
          low = wind.less * (0.35 - 0.7 * smooth(5, 70, ground[k] - SW.day.LZ_ASL)), // (a little fog lies in the low places)
          // (none where the ground stands over it, or along the rim: the map goes on as at its rim, and there would be stripes of fog beyond it)
          rim = Math.min(i, j, W - 1 - i, D - 1 - j),
          amount =
            ground[k] > LAND_OVER ? 0 : smooth(1, 6, rim) * smooth(0, 0.3, patch[k] + low + 1.35 * left - 1.05) * lerp(0.35, 1, left),
          sea = SW.day.LZ_ASL + FOG.deep * wind.deep * sunk + FOG.wave * wave[k] + climb * near[k] * (0.35 + 0.65 * hollow[k]),
          // what clings to the slope: from the sea up to `high`, gone so long after the first sun there, in banks with gaps between them
          stays = Math.min(CLING.last, first + CLING.after + CLING.hollow * hollow[k] + wind.later * 0.6),
          full =
            near[k] * smooth(1, 6, rim) * smooth(stays + 0.2, stays - 0.8, hour) * smooth(high + 25, high - 35, ground[k] - SW.day.LZ_ASL),
          clings =
            full &&
            smooth(
              0,
              0.45,
              gaps[k] + 0.35 * hollow[k] + CLING.shade * smooth(8.5, 9.6, first) + 1.2 * (full - 1) - CLING.bare - 0.5 * wind.less
            ),
          // (also between the banks, so that a bank thins out toward its rim instead of sinking into the ground)
          top = Math.max(sea, (clings || !amount) && near[k] > 0.3 && ground[k] + CLING.up);
        // the waves catch a low sun on the side toward it
        const east = i && i < W - 1 ? wave[k + 1] - wave[k - 1] : 0,
          south = j && j < D - 1 ? wave[k + W] - wave[k - W] : 0,
          lit = smooth(first - 0.15, first + 0.25, hour) * clamp(0.8 - 0.7 * (east * toSun.x + south * toSun.z), 0.45, 1);
        out[k * 4] = 255 * amount;
        out[k * 4 + 1] = (255 * (top - LOW)) / SPAN;
        out[k * 4 + 2] = 255 * lit;
        out[k * 4 + 3] = 255 * clings;
      }
      if (j % 8 === 7) yield;
    }
    picture[0].needsUpdate = true;
  }

  /* ---------- Each frame of a Full day ---------- */
  const WORK = SW.PHONE ? 2.5 : 3; // ms a frame for painting
  let painted = { hour: -1, wind: -1, foggy: -1, sun: null };
  const same = (hour, a = painted) =>
    Math.abs(hour - a.hour) < 0.004 && a.wind === SW.wind.level && a.foggy === SW.day.foggy && a.sun === sun;
  // hour: the clock; toSun: toward the sun; light: render/day-light.js's light of the hour; ms: how long the painting may take now
  function frame(hour, toSun, light, ms = WORK) {
    const { fog } = SW.day.on ? SW.day.now : SW.day.at(hour),
      thick = SW.day.foggy && fog > 0 && hour < CLING.last + 0.25 ? lerp(0.35, 1, fog) * today().thick : 0;
    U.uValleyFog.value.x = FOG.thick * thick;
    U.uValleyFog.value.w = CLING.thick * thick;
    if (!U.uValleyFog.value.x) return hide();
    if (!picture[0]) {
      picture[0] = new THREE.DataTexture(new Uint8Array(W * D * 4), W, D, THREE.RGBAFormat);
      picture[0].minFilter = picture[0].magFilter = THREE.LinearFilter;
    }
    if (land !== SW.engine.siteParts().near.h) survey();
    if (!sun) askSun();
    if (!work && !same(hour)) {
      const first = painted.hour < 0 || Math.abs(hour - painted.hour) > 0.3;
      painted = { hour, wind: SW.wind.level, foggy: SW.day.foggy, sun };
      work = paint(hour, toSun);
      if (first) ms = 1e9; // (nothing right to show yet)
    }
    const start = performance.now();
    while (work && performance.now() - start < ms) if (work.next().done) work = null;
    U.uValleyFog.value.y = SW.day.LZ_ASL + FOG.deep * today().deep + FOG.wave + smooth(8, 9.25, hour) * FOG.hang;
    // The hour's light, x how far your eyes have opened up, as the screen shows it
    const eye = Math.sqrt(light.eye);
    for (const [i, c, to] of [
      [0, 'r', 'x'],
      [1, 'g', 'y'],
      [2, 'b', 'z']
    ]) {
      // prettier-ignore
      const sky = COLOURS.shade[i] * light.sky[c] * eye,
        direct = COLOURS.sun[i] * light.sun[c] * Math.min(1, 0.35 + light.flat) * eye;
      U.uFogSky.value[to] = Math.min(0.93, sky) ** (1 / 2.2);
      U.uFogSun.value[to] = Math.min(0.93, sky + direct) ** (1 / 2.2);
    }
    F.now = true;
    drawVeil();
  }
  /* A competition day. Competitions launch at midday, when fog has burnt off; on a foggy day (SW.comp.fog, 7 in 10) the last of it still lies there:
     it looks as at the hour LEFT of a Full day (on a day with hardly any, on one with the most), in midday's light, and goes on burning off in
     flight. Later hours leave less of it. */
  const LEFT = [9.05, 9.8],
    NOON = { sky: { r: 1, g: 1, b: 1 }, sun: { r: 1, g: 1, b: 1 }, eye: 1, flat: 1 };
  function atMidday() {
    if (SW.day.foggy && isComp()) frame(lerp(LEFT[0], LEFT[1], SW.day.foggy) + elapsed / 3600, SW.engine.SUN_DIR, NOON);
    else if (F.now) off();
  }
  function hide() {
    U.uValleyFog.value.x = 0;
    F.now = false;
    if (veil) veil.visible = false;
  }
  function off() {
    hide();
    painted.hour = -1;
    work = null;
  }

  /* ---------- Down in the fog: the sky ---------- */
  let veil = null;
  function drawVeil() {
    const E = SW.engine,
      cam = E.camera,
      inside = cam.position.y < U.uValleyFog.value.y && !(SW.ultra && SW.ultra.on);
    if (!veil) {
      if (!inside) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); // one triangle over the whole screen
      veil = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          uniforms: { ...U, uTan: { value: new THREE.Vector2() } },
          vertexShader:
            'uniform vec2 uTan; varying vec3 vWay; void main() { vWay = vec3(position.xy * uTan, -1.0); gl_Position = vec4(position.xy, 0.99998, 1.0); }', // (at the far end, so everything solid covers it)
          fragmentShader: `varying vec3 vWay; ${PARTS}${VIEW}
void main() { vec4 fog = swValleyFog(cameraPosition, normalize((vec4(vWay, 0.0) * viewMatrix).xyz), 1e5); gl_FragColor = vec4(fog.rgb / max(1.0 - fog.a, 1e-3), 1.0 - fog.a); }`,
          transparent: true,
          depthWrite: false
        })
      );
      veil.frustumCulled = false;
      veil.name = 'the fog before the sky';
      veil.renderOrder = -0.35; // after the sky, the sun and the distant clouds
      E.scene.add(veil);
    }
    veil.visible = inside;
    const t = Math.tan((cam.fov * Math.PI) / 360);
    veil.material.uniforms.uTan.value.set(t * cam.aspect, t);
  }

  /* ---------- For the program itself ---------- */
  // The fog at (x, z) now: { amount 0..1, top m above the sea, clings 0..1 }.
  const here = { amount: 0, top: 0, clings: 0 };
  function at(x, z) {
    const i = clamp(Math.floor(((x - BOX.x0) / BOX.w) * W), 0, W - 1),
      j = clamp(Math.floor(((z - BOX.z0) / BOX.d) * D), 0, D - 1),
      k = (j * W + i) * 4;
    here.amount = here.top = here.clings = 0;
    if (U.uValleyFog.value.x > 0) {
      const { data } = picture[0].image;
      here.amount = data[k] / 255;
      here.clings = data[k + 3] / 255;
      here.top = LOW + (SPAN * data[k + 1]) / 255;
    }
    return here;
  }
  const F = (SW.valleyFog = {
    now: false, // is there any fog in the picture now?
    frame,
    atMidday,
    off,
    at,
    uniforms: U,
    PARTS,
    UNDER,
    FOG,
    LOW,
    SPAN,
    CLING
  });
})();
