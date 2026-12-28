/* Ultra and Max graphics: the trees show the air.
   A pilot on the ramp reads the treetops below for wind coming up the slope and for thermals. Here the leaves move with the lift that is
   really there, read with the functions the flight itself uses, so whatever changes the air (wind level, site, time of day) changes the
   leaves too. They only show it: nothing here changes the lift, the wind or the flight.

   What they do:
     ridge lift   The trees on the slope lean and sway up the slope, the way the wind blows, more with more lift. Gusts and the launch's
                  wind cycles run up the hill as bands of moving, paler trees, and reach the ramp when the launch wind really picks up.
     thermal      A patch that boils: leaves are lifted and tossed all ways, quickly, the trees round it lean in toward its middle, and the
                  leaves show their pale undersides. The patch grows, drifts and dies with the thermal.
     sink, still  Hardly any movement. Wind that makes no lift (over the flat valley) moves them only a little (WIND_ONLY).

   How it works, in three parts:
     1. The map (look, frame): a grid of cells round the camera. A few cells a frame are asked for the lift UP m over the ground there; the
        shown values follow softly. It is handed to the graphics card as a small picture, tAir: red the ridge lift, green the thermal lift,
        blue and alpha the way to the middle of the thermal.
     2. The run (fillRun): the launch wind of the next few minutes, as another picture, tRun. A tree 60 m upwind of the ramp shows the wind
        that will be at the ramp in 60 m / (speed of the gusts) seconds: launchWindIn (sim/launch.js) knows it in advance.
     3. GLSL: the shader functions that turn both into movement (swSway for leaves) and into pale leaves (swPale). forest.js, max-trees.js
        and max-grass.js put it in their materials.

   To change: how much and how fast the leaves move: swSway. How much lift counts as full movement: FULL. How fine and how far the map is:
   CELL, CELLS. What it may cost: LOOKS (one look at the air takes about 0.02 ms). tests/tree-air.cjs checks that map and air agree.
   Uses: render/ultra/core.js, world/engine-world.js (liftAt, groundAt), sim/day.js, sim/day-wind.js, sim/wind.js, sim/launch.js (launchWindIn), util/util.js, THREE.
   Used by: render/ultra/forest.js, max-trees.js, max-grass.js, tests/tree-air.cjs, tests/playtest/leaves.cjs.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    { clamp } = SW.util;

  /* ---------- 1. The map of the lift round the camera ---------- */
  const CELL = 16, // m. Smaller than the smallest thermals off launch (about 20 m wide)
    CELLS = 80, // cells a side: 1,280 m, as far each way as single trees are drawn (REACH in forest.js)
    SIZE = CELL * CELLS,
    UP = 60, // m over the ground, about 35 m over the treetops: the air you meet just off launch
    NEAR = 200, // m from the camera: the cells asked most often
    LOOKS = { near: 8, far: 12, fresh: 40 }, // cells a frame: near and far ones in turn, and those the map has only just reached
    SOFT = 1.2, // s: how softly the leaves follow
    FULL = { ridge: 3, thermal: 1.2 }, // m/s: ridge lift that moves the leaves fully; thermal lift that moves them two thirds of fully
    PULL = 1.6; // how strongly the trees at a thermal's rim lean toward its middle
  const N = CELLS * CELLS,
    ofI = new Int32Array(N), // which cell of the world each place of the map holds now (it wraps round as the camera moves)
    ofJ = new Int32Array(N),
    ridge = { is: new Float32Array(N), shown: new Float32Array(N) }, // 0..1
    thermal = { is: new Float32Array(N), shown: new Float32Array(N) }, // 0..1
    bytes = new Uint8Array(N * 4);
  const wrap = i => ((i % CELLS) + CELLS) % CELLS,
    placeOf = (i, j) => wrap(j) * CELLS + wrap(i),
    NOWHERE = -1e6;
  // The cells round the camera's own, nearest first: [di, dj], split into the near and the far ones.
  const rings = { near: [], far: [] };
  for (let i = -CELLS / 2; i < CELLS / 2; i++)
    for (let j = -CELLS / 2; j < CELLS / 2; j++) {
      const d = Math.hypot(i, j) * CELL;
      if (d < SIZE / 2) rings[d < NEAR ? 'near' : 'far'].push([i, j]);
    }
  for (const ring of Object.values(rings)) ring.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  const turn = { near: 0, far: 0 }, // whose turn it is in each ring
    here = { i: NOWHERE, j: NOWHERE }, // the camera's cell
    spot = new THREE.Vector3();
  let fresh = []; // cells the map has just reached, not looked at yet: [i, j]

  // The lift over a place, split as the flight's own lift viewer splits it: { ridge, thermal }, m/s. Sink comes out below 0.
  const lift = { ridge: 0, thermal: 0 };
  function liftOver(x, z) {
    const sums = SW.liftDbg, // the worlds add up the parts of the lift here while liftAt runs. They are the flight's, so they are put back
      { ridge, cloud, false: small } = sums;
    sums.ridge = 0;
    const all = E.liftAt(spot.set(x, E.groundAt(x, z) + UP, z));
    lift.ridge = sums.ridge;
    lift.thermal = all - sums.ridge;
    sums.ridge = ridge;
    sums.cloud = cloud;
    sums.false = small;
    return lift;
  }
  // Asks the air over cell (i, j) and notes it. atOnce: the leaves there show it without the soft start (nobody saw them before).
  function look(i, j, atOnce) {
    const k = placeOf(i, j),
      l = liftOver((i + 0.5) * CELL, (j + 0.5) * CELL);
    ridge.is[k] = clamp((l.ridge + Math.min(0, l.thermal)) / FULL.ridge, 0, 1); // (the sink round a thermal calms the trees)
    thermal.is[k] = l.thermal > 0 ? 1 - Math.exp(-l.thermal / FULL.thermal) : 0; // (a weak one shows already, a strong one is not a storm)
    ofI[k] = i;
    ofJ[k] = j;
    if (atOnce) {
      ridge.shown[k] = ridge.is[k];
      thermal.shown[k] = thermal.is[k];
    }
  }
  const forget = () => {
    ofI.fill(NOWHERE);
    here.i = NOWHERE;
  };
  // The camera is in another cell: find the places of the map that now stand for other cells of the world. They are calm until looked at.
  function moveTo(i, j) {
    const jump = here.i === NOWHERE || Math.hypot(i - here.i, j - here.j) * CELL > NEAR;
    here.i = i;
    here.j = j;
    fresh = [];
    for (const ring of [rings.near, rings.far])
      for (const [di, dj] of ring) {
        const k = placeOf(i + di, j + dj);
        if (ofI[k] === i + di && ofJ[k] === j + dj) continue;
        ridge.is[k] = ridge.shown[k] = thermal.is[k] = thermal.shown[k] = 0;
        fresh.push([i + di, j + dj]);
      }
    // a new flight: the trees at launch are right from the start
    if (jump) for (const [a, b] of fresh.splice(0, rings.near.length)) look(a, b, true);
  }
  function lookRound() {
    for (const [i, j] of fresh.splice(0, LOOKS.fresh)) look(i, j, true);
    for (const name of ['near', 'far'])
      for (let n = 0; n < LOOKS[name]; n++) {
        const [di, dj] = rings[name][turn[name]++ % rings[name].length];
        if (ofI[placeOf(here.i + di, here.j + dj)] === here.i + di) look(here.i + di, here.j + dj, false);
      }
  }
  // Lets the shown values follow and writes the picture. dt: s.
  function drawMap(dt) {
    const f = 1 - Math.exp(-dt / SOFT),
      T = thermal.shown;
    for (let k = 0; k < N; k++) {
      ridge.shown[k] += (ridge.is[k] - ridge.shown[k]) * f;
      T[k] += (thermal.is[k] - T[k]) * f;
    }
    for (let j = 0, k = 0; j < CELLS; j++) {
      const up = j ? -CELLS : N - CELLS, // the rows above and below, round the edge of the map
        down = j < CELLS - 1 ? CELLS : CELLS - N;
      for (let i = 0; i < CELLS; i++, k++) {
        const o = k * 4,
          west = i ? k - 1 : k + CELLS - 1,
          east = i < CELLS - 1 ? k + 1 : k - CELLS + 1;
        bytes[o] = ridge.shown[k] * 255;
        bytes[o + 1] = T[k] * 255;
        bytes[o + 2] = 128 + 127 * clamp((T[east] - T[west]) * PULL, -1, 1); // uphill in lift: toward the middle of the thermal
        bytes[o + 3] = 128 + 127 * clamp((T[k + down] - T[k + up]) * PULL, -1, 1);
      }
    }
  }

  /* ---------- 2. The run: the launch wind on its way up the slope ----------
     The picture tRun holds the launch wind by the wind clock, one spot for every STEP seconds, from a little in the past to a few minutes
     from now. It wraps round, so each second only the newest few spots are worked out. The shader turns "so many metres upwind of the
     launch" into "so many seconds from now". */
  const SPOTS = 512,
    STEP = 0.5, // s. The sharpest gusts last about 2.5 s
    SPAN = SPOTS * STEP, // s
    PAST = 45, // s of it that lie behind us: for the trees behind the launch
    STRONGEST = 2.5, // the strongest gust it can hold, times the steady wind
    GUSTS = 1.8, // gusts run over the treetops this many times as fast as the wind blows there
    SLOWEST = 4, // m/s, in the lightest wind
    WIND_FULL = 8; // m/s at launch: wind that moves grass fully
  const runBytes = new Uint8Array(SPOTS * 4),
    steady = {},
    air = {},
    way = { x: 0, z: 1 }, // unit vector toward where the wind comes from
    head = { x: 0, z: -1 }; // the launch heading: wind directions are measured from it (sim/wind.js)
  let made = 0, // the number of the last spot that was worked out: spot n is the wind at clock n * STEP
    madeFor = ''; // the launch cycles it was worked out for: a new flight has others
  function drawSpot(n) {
    launchWindIn(n * STEP - wind.t, air);
    const o = (((n % SPOTS) + SPOTS) % SPOTS) * 4,
      a = air.from * DEG,
      k = steady.speed > 0.05 ? air.speed / steady.speed / STRONGEST : 0; // against the steady wind, 0..1
    // (minus: the way the air moves is away from where it comes from)
    runBytes[o] = 128 - 127 * clamp((Math.cos(a) * head.x - Math.sin(a) * head.z) * k, -1, 1);
    runBytes[o + 1] = 128 - 127 * clamp((Math.cos(a) * head.z + Math.sin(a) * head.x) * k, -1, 1);
  }
  function fillRun() {
    const start = E.world.start,
      len = Math.hypot(start.dx, start.dz);
    head.x = len ? start.dx / len : S.heading.x;
    head.z = len ? start.dz / len : S.heading.z;
    SW.day.on ? SW.dayWind.atLaunch(steady) : wind.mean(S.launchG + 3, steady);
    const speed = steady.speed;
    if (speed > 0.05) {
      way.x = -steady.x / speed;
      way.z = -steady.z / speed;
    }
    const newest = Math.floor((wind.t + SPAN - PAST) / STEP),
      // (a Full day: the wind changes with the hour, so all of it is worked out again every 3 minutes of the day)
      now = `${wind.level} ${wind.dayOff} ${LW.ph[0]} ${SW.day.on ? Math.round(SW.day.hour * 20) : ''}`;
    if (now !== madeFor || newest - made > SPOTS || newest < made) made = newest - SPOTS;
    madeFor = now;
    if (made < newest) U.tRun.value.needsUpdate = true;
    while (made < newest) drawSpot(++made);
    Object.assign(U.uRunAt.value, { x: start.x, y: start.z, z: way.x, w: way.z });
    // where in the picture the wind of this moment is, and how much of the picture a metre upwind is
    U.uRunNow.value.x = ((wind.t / SPAN) % 1) + 0.5 / SPOTS;
    U.uRunNow.value.y = 1 / (Math.max(SLOWEST, GUSTS * speed) * SPAN);
    U.uWind.value = Math.min(1.2, speed / WIND_FULL);
  }

  /* ---------- 3. In the shaders ---------- */
  const picture = (data, w, h) => {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    return t;
  };
  const xyzw = () => ({ x: 0, y: 0, z: 0, w: 0 }); // (a plain object, so that three.js does not copy it)
  const U = {
    tAir: { value: picture(bytes, CELLS, CELLS) },
    tRun: { value: picture(runBytes, SPOTS, 1) },
    uAirAt: { value: xyzw() }, // x, y: the middle of the map in the world (x, z)
    uRunAt: { value: xyzw() }, // x, y: the launch (x, z); z, w: toward where the wind comes from
    uRunNow: { value: { x: 0, y: 0 } }, // x: where in tRun the wind of this moment is; y: how far along it a metre upwind lies
    uWind: { value: 0 } // the steady wind at launch, 0..1.2 of WIND_FULL
  };
  const WIND_ONLY = 0.1; // how much wind that makes no lift moves the trees, against full ridge lift
  /* For a vertex shader that has uTime:
     swUpwind(at)  m upwind of the launch that a place (x, z of the world) lies
     swPush(at)    how hard the wind pushes there now, and which way: 0.75 long in the steady wind, up to 2 in a gust, near 0 in a lull
     swLift(at, pull)  x: ridge lift, y: thermal, each 0..1; pull: toward the middle of the thermal
     swSway(at, h, loose, r)  xyz: how far a part of a plant is moved, in m for a tree 17 m tall; w: how pale it is (for swPale).
                   h: its height in the plant, 0 the foot .. 1 the top; loose: 0 trunk .. 1 outermost leaves; r: a random number of its spray
     swTurn(m, v)  turns a direction of the world into the plant's own (m: its instance matrix)
     and for the fragment shader:
     swPale(c, k)  the colour c of a leaf that shows k (0..1) of its underside */
  X.TREE_AIR_GLSL = `
uniform sampler2D tAir; uniform sampler2D tRun; uniform vec4 uAirAt; uniform vec4 uRunAt; uniform vec2 uRunNow; uniform float uWind;
float swUpwind(vec2 at) { return dot(at - uRunAt.xy, uRunAt.zw); }
vec2 swPush(vec2 at) {
  float u = uRunNow.x + clamp(swUpwind(at) * uRunNow.y, ${(-(PAST - 2) / SPAN).toFixed(4)}, ${(1 - (PAST + 2) / SPAN).toFixed(4)});
  vec2 v = (texture2D(tRun, vec2(u, 0.5)).rg * 255.0 - 128.0) / 127.0 * ${STRONGEST.toFixed(1)};
  float s = length(v); return v * s / (1.0 + 0.35 * s * s); // (air pushes with the square of its speed; the strongest gusts are held back)
}
vec2 swLift(vec2 at, out vec2 pull) {
  float inside = 1.0 - smoothstep(${(SIZE * 0.42).toFixed(1)}, ${(SIZE * 0.49).toFixed(1)}, distance(at, uAirAt.xy));
  vec4 a = texture2D(tAir, at / ${SIZE.toFixed(1)}); pull = (a.ba * 255.0 - 128.0) / 127.0 * inside; return a.rg * inside;
}
vec3 swTurn(mat4 m, vec3 v) { return vec3(dot(normalize(m[0].xyz), v), v.y, dot(normalize(m[2].xyz), v)); }
vec4 swSway(vec2 at, float h, float loose, float r) {
  vec2 pull, push = swPush(at), l = swLift(at, pull);
  // how much the wind moves this tree: 0 still, 0.3 in the lift of a medium wind, 1.2 in the worst gust
  float blow = max(l.x, ${WIND_ONLY.toFixed(2)} * uWind) * length(push); blow /= 1.0 + 0.35 * blow;
  vec2 way = push / max(length(push), 1e-4), side = vec2(-way.y, way.x);
  float tree = 6.2832 * fract(sin(dot(floor(at * 2.0), vec2(12.99, 78.23))) * 437.585), top = h * h;
  // wind: the crown leans with it and swings back and forth, each tree a little after the one upwind of it; the leaves shake along it
  float swing = sin(uTime * 2.0 + swUpwind(at) * 0.12 + tree * 0.3);
  vec2 go = way * blow * (top * (0.8 + 0.45 * swing) + loose * (0.25 + 0.3 * sin(uTime * 4.6 + tree + r * 6.3)));
  go += side * blow * loose * 0.14 * sin(uTime * 5.3 + r * 25.0);
  float rise = 0.12 * blow * loose * sin(uTime * 9.0 + r * 40.0);
  // thermal: the crown leans in toward the middle of it and rocks, each tree at its own time; its leaves are lifted and tossed all ways
  go += pull * top * 0.8 + l.y * top * 0.5 * vec2(sin(uTime * 3.1 + tree), cos(uTime * 2.7 + tree * 2.0));
  go += l.y * loose * 0.42 * vec2(sin(uTime * 6.1 + r * 31.0 + tree), cos(uTime * 5.3 + r * 47.0));
  rise += l.y * loose * (0.45 + 0.35 * sin(uTime * 7.3 + r * 19.0 + tree));
  // and a breath of life in still air
  rise += 0.008 * loose * sin(uTime * 1.7 + r * 30.0);
  // how pale: whole boughs flash, not only single sprays. On Max those are so small that they would blur into one even green from afar
  float bough = tree + 2.4 * floor(h * 5.0);
  float pale = 0.8 * smoothstep(0.12, 0.75, blow) * (0.45 + 0.55 * sin(uTime * 4.6 + bough + r * 2.5));
  float up = l.y * (1.6 - 0.6 * l.y); // (a weak thermal shows well too)
  pale += up * (0.5 + 0.6 * sin(uTime * 4.2 + bough) + 0.3 * sin(uTime * 7.3 + r * 40.0));
  return vec4(go.x, rise, go.y, clamp(pale, 0.0, 1.0) * min(loose * 1.5, 1.0));
}
`;
  X.PALE_GLSL = `
vec3 swPale(vec3 c, float k) { return mix(c, dot(c, vec3(0.3, 0.6, 0.1)) * vec3(1.6, 1.8, 1.35), 0.78 * k); }
`;

  let mapFor = ''; // the wind level and the flight the map was made for
  // Once a picture. dt: s since the last one.
  function frame(dt) {
    if (!E.world || !E.world.start) return;
    const flight = `${wind.level} ${LW.ph[0]}`; // (LW.ph: the launch cycles, other ones for every flight)
    if (flight !== mapFor) forget();
    mapFor = flight;
    const c = E.camera.matrixWorld.elements,
      i = c[12] / CELL,
      j = c[14] / CELL;
    // (well into another cell, not just over the line: a launch can stand right on one, and the map would jump to and fro with each breath)
    if (Math.max(Math.abs(i - here.i - 0.5), Math.abs(j - here.j - 0.5)) > 0.75) moveTo(Math.floor(i), Math.floor(j));
    lookRound();
    drawMap(dt);
    fillRun();
    U.uAirAt.value.x = c[12];
    U.uAirAt.value.y = c[14];
    U.tAir.value.needsUpdate = true;
  }

  X.treeAir = {
    uniforms: U,
    CELL,
    UP,
    FULL,
    liftOver,
    // What the leaves at a place show now: { ridge, thermal }, 0..1 (for the tests).
    shows(x, z) {
      const i = Math.floor(x / CELL),
        j = Math.floor(z / CELL),
        k = placeOf(i, j);
      return ofI[k] === i && ofJ[k] === j ? { ridge: ridge.shown[k], thermal: thermal.shown[k] } : null;
    },
    frame,
    forget
  };
  X.parts.push({ set: forget, world: forget, frame });
})();
