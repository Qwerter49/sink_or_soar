/* The race down the course at Lookout (world/worlds/lookout-course.js): its card in the menu, its wind, the medals, the ghost of your best run and
   R for a new start. As in the Arcade: gates in order (a missed one costs 5 s), points for flying close to things (sim/scoring.js), and points for every
   second under PAR.

   Everything here does nothing without SW_FEATURES.raceCourse.
     on                 is there a race course?
     CARD, PAR, POINTS  its row in the menu, the time (s) from which a faster one is worth points, and how many a second (world/worlds/lookout.js)
     WIND               the race's wind (calm), the same for everyone, so that times can be compared: index into WLEVELS (sim/wind.js)
     PACE               game speed in the race (app/main-loop.js), so that it does not change on the steep parts
     begin()            a new run is set up (resetRun, app/run-state.js)
     step()             after each step of the flight: records the run
     gate(i)            gate i was passed: how you stand against the ghost there, for the message ('' without one)
     frame()            each picture: shows the ghost
     result(kind, points, isBest)   the results screen: { medal (0 to 3), words }, and keeps the run as the new ghost if it is the best
     best(points)       what the menu says beside your best

   The ghost is the best run of the glider you fly, kept as groundhorny.race.ghost.<glider>: { points, at: a sample every 1 / HZ s (t, x, y, z and the
   four of the quaternion) as base64 of 32 bit floats, gates: the time at each gate, course: its version }. Change COURSE when the course changes, and old
   ghosts are forgotten (saved bests go by the race's key in bestSuffix, ui/menus.js).
   Uses: app/shared.js (store, V3), util/util.js; once the game runs: app/run-state.js, sim/flight-state.js, render/glider-model.js (copyGlider,
     styleCopy), ui/scoreboard-ui.js (beginCountdown), config/gliders.js, THREE (three.js r128, loaded from index.html).
   Used by: world/worlds/lookout.js, app/run-state.js, app/main-loop.js, sim/scoring.js, sim/autopilot.js, sim/landing.js, ui/menus.js. Test: tests/race-course.cjs. */
'use strict';
SW.race = (() => {
  const on = !!(window.SW_FEATURES && window.SW_FEATURES.raceCourse),
    PAR = 240, // s
    MEDALS = [
      ['BRONZE', 20000],
      ['SILVER', 45000],
      ['GOLD', 70000]
    ],
    COURSE = 1,
    HZ = 5,
    N = 8, // numbers in a sample
    MOST = 400; // s: a run longer than this is no ghost
  let samples = [],
    splits = [],
    ghost = null, // { at: Float32Array, gates }
    mesh = null;
  const key = () => `race.ghost.${GL.key}`;
  const racingHere = () => on && racing() && !!E.world && !!E.world.course;

  function load() {
    try {
      const g = JSON.parse(store.get(key()));
      if (!g || g.course !== COURSE) return null;
      const at = new Float32Array(Uint8Array.from(atob(g.at), c => c.charCodeAt(0)).buffer);
      return at.length >= 2 * N && at.length % N === 0 ? { at, gates: g.gates || [] } : null;
    } catch (e) {
      return null; // (none yet, or not readable: no ghost)
    }
  }
  function save(points) {
    const bytes = new Uint8Array(new Float32Array(samples).buffer);
    let text = '';
    for (const b of bytes) text += String.fromCharCode(b);
    store.set(key(), JSON.stringify({ course: COURSE, points, gates: splits, at: btoa(text) }));
  }
  const savedPoints = () => {
    try {
      const g = JSON.parse(store.get(key()));
      return g && g.course === COURSE ? g.points : 0;
    } catch (e) {
      return 0;
    }
  };

  function begin() {
    samples = [];
    splits = [];
    ghost = racingHere() ? load() : null;
  }
  function step() {
    if (!racingHere() || elapsed > MOST) return;
    const n = samples.length;
    if (n && elapsed - samples[n - N] < 1 / HZ) return;
    samples.push(elapsed, S.pos.x, S.pos.y, S.pos.z, S.q.x, S.q.y, S.q.z, S.q.w);
  }
  function gate(i) {
    if (!racingHere()) return '';
    splits[i] = Math.round((elapsed + penalty) * 100) / 100;
    if (!ghost || ghost.gates[i] == null) return '';
    const d = splits[i] - ghost.gates[i];
    return `  ${d <= 0 ? '-' : '+'}${Math.abs(d).toFixed(1)} s`;
  }

  // The ghost: a see-through copy of your glider
  function makeMesh() {
    const look = new THREE.MeshBasicMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.32, depthWrite: false }),
      lines = new THREE.LineBasicMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.25 });
    mesh = copyGlider(SCHEMES.glacier);
    mesh.traverse(o => {
      if (o.isLine) o.material = lines;
      else if (o.isMesh) o.material = look;
      o.castShadow = false;
    });
    E.scene.add(mesh);
  }
  const q2 = new THREE.Quaternion(),
    dressed = { key: '' };
  function frame() {
    const show = !!ghost && racingHere() && ['launch', 'flying', 'finished'].includes(state),
      last = show ? ghost.at.length / N - 1 : 0;
    if (!show || elapsed >= ghost.at[last * N]) {
      if (mesh) mesh.visible = false;
      return;
    }
    if (!mesh) makeMesh();
    if (dressed.key !== GL.key) {
      dressed.key = GL.key;
      styleCopy(mesh, null);
    }
    const { at } = ghost;
    let i = 0,
      j = last;
    while (j - i > 1) {
      const m = (i + j) >> 1;
      if (at[m * N] > elapsed) j = m;
      else i = m;
    }
    const a = i * N,
      b = j * N,
      f = clamp((elapsed - at[a]) / (at[b] - at[a] || 1), 0, 1);
    mesh.position.set(lerp(at[a + 1], at[b + 1], f), lerp(at[a + 2], at[b + 2], f), lerp(at[a + 3], at[b + 3], f));
    mesh.quaternion.set(at[a + 4], at[a + 5], at[a + 6], at[a + 7]).slerp(q2.set(at[b + 4], at[b + 5], at[b + 6], at[b + 7]), f);
    mesh.visible = mesh.position.distanceTo(S.pos) > 6; // (not in your face while you fly the same line)
  }

  const medalOf = points => MEDALS.filter(([, least]) => points >= least).length;
  function result(kind, points) {
    if (!racingHere() || kind !== 'finish') return { medal: 0, words: '' };
    if (points > savedPoints() && samples.length > 2 * N && elapsed <= MOST) save(points);
    const medal = medalOf(points),
      next = MEDALS[medal];
    return {
      medal,
      words: [
        medal ? `${MEDALS[medal - 1][0]} MEDAL.` : '',
        next ? `${next[0][0]}${next[0].slice(1).toLowerCase()} from ${fmtN(next[1])} points.` : ''
      ]
        .filter(Boolean)
        .join(' ')
    };
  }
  const best = points => (medalOf(points) ? ` ${MEDALS[medalOf(points) - 1][0]} medal.` : '');

  // R: straight back to the ramp
  if (on)
    window.addEventListener('keydown', e => {
      if (
        e.code !== 'KeyR' ||
        e.repeat ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        !racingHere() ||
        (e.target && e.target.tagName === 'INPUT')
      )
        return;
      if (['launch', 'flying', 'finished', 'crashed', 'landed'].includes(state)) beginCountdown();
    });

  return {
    on,
    PAR,
    POINTS: 150,
    MEDALS,
    WIND: 0,
    PACE: 1.5,
    CARD: {
      name: 'Cloudland run',
      sub: '20 gates down the mountain',
      help: 'Race through flag gates and rings: along the cliff, between the cabins, down through the woods and out over the hay field. Points for flying low, close and fast. R starts again.'
    },
    here: racingHere,
    begin,
    step,
    gate,
    frame,
    result,
    best
  };
})();
