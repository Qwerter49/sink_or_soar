/* The races: their wind, the medals, the ghost of your best run and R for a new start. Gates in order, a missed one costs 5 s (sim/scoring.js). Two kinds:
   - For points, as in the Arcade: the course at Lookout (world/worlds/lookout-course.js). Points for flying close to things and for every second under PAR.
   - For time: the speed races of the Dolomites (world/worlds/dolomites-races.js). The lowest time wins: the clock, plus 5 s for each missed gate, minus what
     flying close takes off (near). A site has one when its card has medals: world.race = { name, sub, help, medals: the most s for bronze, silver, gold }.

   Everything here does nothing without SW_FEATURES.raceCourse (Lookout's) or SW_FEATURES.speedRaces (the Dolomites').
     on                 is there a race course?
     CARD, PAR, POINTS  for Lookout's: its row in the menu (null without raceCourse), the time (s) from which a faster one is worth points, and how many a
                        second (world/worlds/lookout.js)
     timed(site)        is this a race for time? site: a key of SW.worlds; the one picked unless given
     near(dt)           a race for time: each step in the air, what flying close takes off
     close(), stretch() s taken off so far; and on the stretch flown close just now, 0 when it is over
     time()             a race for time: where you stand, s
     WIND               the race's wind (calm), the same for everyone, so that times can be compared: index into WLEVELS (sim/wind.js)
     PACE               game speed in the race (app/main-loop.js), so that it does not change on the steep parts
     begin()            a new run is set up (resetRun, app/run-state.js)
     step()             after each step of the flight: records the run
     gate(i)            gate i was passed: how you stand against the ghost there, for the message ('' without one)
     frame()            each picture: shows the ghost
     result(kind, final)   the results screen: { medal (0 to 3), words }, and keeps the run as the new ghost if it is the best. final: points, or s
     best(final)        what the menu says beside your best
     better(a, b)       is a the better result of the two?

   The ghost is the best run of the glider you fly, kept as groundhorny.race.ghost.<glider>, or .<site>.<glider> for a race for time: { points (or s), at: a sample every 1 / HZ s (t, x, y, z and the
   four of the quaternion) as base64 of 32 bit floats, gates: the time at each gate, course: its version }. Change COURSE (or course.version of the site) when the course changes, and old
   ghosts are forgotten (saved bests go by the race's key in bestSuffix, ui/menus.js).
   Uses: app/shared.js (store, V3), util/util.js; once the game runs: app/run-state.js, sim/flight-state.js, ui/hud.js (showFlash), audio/audio.js (beep), render/glider-model.js (copyGlider,
     styleCopy), ui/scoreboard-ui.js (beginCountdown), config/gliders.js, THREE (three.js r128, loaded from index.html).
   Used by: world/worlds/lookout.js, app/run-state.js, app/main-loop.js, sim/scoring.js, sim/autopilot.js, sim/landing.js, ui/menus.js, ui/hud.js. Tests: tests/race-course.cjs, tests/speed-races.cjs. */
'use strict';
SW.race = (() => {
  const F = window.SW_FEATURES || {},
    on = !!(F.raceCourse || F.speedRaces),
    PAR = 240, // s
    MEDALS = [
      ['BRONZE', 20000],
      ['SILVER', 45000],
      ['GOLD', 70000]
    ],
    COURSE = 1,
    HZ = 5,
    N = 8, // numbers in a sample
    MOST = 400, // s: a run longer than this is no ghost
    // Flying close, in a race for time: OFF s for every 100 m flown FULL m or less from anything, less and less (by the square) out to NONE m. By the way
    // flown and not by the clock, so that nobody gains by flying slowly. A stretch is over after GAP s farther away.
    OFF = 1,
    FULL = 5,
    NONE = 30,
    GAP = 1.2;
  let samples = [],
    splits = [],
    ghost = null, // { at: Float32Array, gates }
    mesh = null,
    closeOff = 0, // s taken off for flying close
    stretch = 0, // s of it on this stretch
    away = 0; // s since it was last close
  const medalsOf = site => ((SW.worlds[site] || {}).race || {}).medals,
    timed = (site = SW.menuWorld || worldKey) => on && !!medalsOf(site),
    medals = () => (timed() ? ['BRONZE', 'SILVER', 'GOLD'].map((name, i) => [name, medalsOf(SW.menuWorld || worldKey)[i]]) : MEDALS),
    better = (a, b) => (timed() ? a < b : a > b),
    course = () => (timed() ? E.world.course.version : COURSE);
  const key = () => `race.ghost.${timed() ? `${worldKey}.` : ''}${GL.key}`;
  const racingHere = () => on && racing() && !!E.world && !!E.world.course;
  const time = () => Math.max(0, elapsed + penalty - closeOff);

  function near(dt) {
    const k = clamp((NONE - S.prox) / (NONE - FULL), 0, 1) ** 2,
      more = ((OFF * k) / 100) * S.v * dt;
    closeOff += more;
    stretch += more;
    away = k > 0 ? 0 : away + dt;
    if (away < GAP || !stretch) return;
    if (stretch >= 1) {
      showFlash(`CLOSE  -${stretch.toFixed(1)} s`, false);
      beep(660, 0.08, 0.12);
    }
    stretch = 0;
  }

  function load() {
    try {
      const g = JSON.parse(store.get(key()));
      if (!g || g.course !== course()) return null;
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
    store.set(key(), JSON.stringify({ course: course(), points, gates: splits, at: btoa(text) }));
  }
  const savedPoints = () => {
    try {
      const g = JSON.parse(store.get(key()));
      return g && g.course === course() ? g.points : null;
    } catch (e) {
      return null;
    }
  };

  function begin() {
    samples = [];
    splits = [];
    closeOff = stretch = away = 0;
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
    splits[i] = Math.round((timed() ? time() : elapsed + penalty) * 100) / 100;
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

  const medalOf = final => medals().filter(([, mark]) => final === mark || better(final, mark)).length;
  function result(kind, points) {
    if (!racingHere() || kind !== 'finish') return { medal: 0, words: '' };
    const was = savedPoints();
    if ((was === null || better(points, was)) && samples.length > 2 * N && elapsed <= MOST) save(points);
    const medal = medalOf(points),
      next = medals()[medal];
    return {
      medal,
      words: [
        medal ? `${medals()[medal - 1][0]} MEDAL.` : '',
        next
          ? `${next[0][0]}${next[0].slice(1).toLowerCase()} ${timed() ? `at ${fmt(next[1]).slice(0, -3)}` : `from ${fmtN(next[1])} points`}.`
          : ''
      ]
        .filter(Boolean)
        .join(' ')
    };
  }
  const best = points => (medalOf(points) ? ` ${medals()[medalOf(points) - 1][0]} medal.` : '');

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
    CARD: F.raceCourse && {
      name: 'Cloudland run',
      sub: '20 gates down the mountain',
      help: 'Race through flag gates and rings: along the cliff, between the cabins, down through the woods and out over the hay field. Points for flying low, close and fast. R starts again.'
    },
    here: racingHere,
    timed,
    near,
    time,
    better,
    close: () => closeOff,
    stretch: () => stretch,
    begin,
    step,
    gate,
    frame,
    result,
    best
  };
})();
