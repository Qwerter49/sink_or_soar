/* The set-up area: where you stand between the flights of a Full day (src/modes/full-day.js), beside your own glider, looking out over the
   cliff. The day goes by while you wait, faster while SPEED UP THE DAY is held; TO THE RAMP takes you to launch, SET-UP on the ramp back here,
   and END THE DAY closes the day and shows it.

   state 'setup' is this place. atSetup (src/app/run-state.js) stays true while the pause menu or the day's results lie over it, and becomes
   false when resetPilot() puts the pilot on the ramp. S.pos and S.q are the parked glider's meanwhile, so its shadow lies under it; the pilot
   is not drawn, because you look out of their eyes.

   How it hangs together:
     enter()       from beginCountdown (ui/scoreboard-ui.js) when a Full day is picked
     step()        once a frame from the frame loop: moves the day's clock, notes a launch, ends the day at dusk, draws the texts
     look()        the camera here (called by updateCamera, render/camera.js)
     flightDone()  from the results screen (showResult, ui/menus.js): writes the flight down and shows the day so far
     tap(), pad()  the keys and the controller (input/devices.js)
   To change it: the place is `setup` in the world's file (world/worlds/lookout.js), how fast the day goes PACE in sim/day.js, the looks
   "The set-up area" in styles.css, the buttons in index.html (#setup).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: sim/day.js, sim/day-wind.js, modes/full-day.js, app/run-state.js, app/shared.js, input/input-state.js, input/devices.js, sim/launch.js, render/camera.js,
     render/glider-model.js, ui/menus.js, ui/hud.js, THREE (three.js r128, loaded from index.html).
   Used by: app/main-loop.js, render/camera.js, input/devices.js, ui/menus.js, ui/scoreboard-ui.js. */
'use strict';
const setupArea = (() => {
  const box = $('setup'),
    cover = $('dayFade'),
    endBtn = $('btnDayEnd'),
    rushBtn = $('btnDayRush'),
    rampBtn = $('btnToRamp'),
    backBtn = $('btnSetup');
  const EYE = 1.7, // m: your eyes over the ground
    DOWN = 4 * DEG, // how far down you look out over the valley
    LOOKS = { yaw: 140 * DEG, up: 45 * DEG, down: 50 * DEG }, // how far you can turn your head (and yourself) each way
    TURN = 0.7, // with the keys: of that range a second
    FADE_MS = 260, // must match #dayFade in styles.css
    KEEP_S = 5; // how often the clock is saved while you wait

  /* ---------- The place ---------- */
  const spot = new V3(),
    gaze = new V3();
  // The glider rests on its base tube and the end of its keel, as gliders stand when nobody holds them.
  function parkGlider() {
    const at = E.world.setup.glider,
      k = rig.scale,
      base = { y: FRAME.BL.y * k.y, z: FRAME.BL.z * k.z }, // in the glider's own frame: the base tube
      keel = { y: 0.1 * k.y, z: 0.95 * k.z }, // and the end of the keel
      sin = Math.sin(at.yaw),
      cos = Math.cos(at.yaw),
      ground = z => E.gridH(at.x + sin * z, at.z + cos * z); // z m behind the hang point
    const long = Math.hypot(keel.y - base.y, keel.z - base.z),
      slope = Math.atan2(ground(keel.z) - ground(keel.z - long), long),
      noseUp = Math.atan2(keel.y - base.y, keel.z - base.z) - slope;
    const baseZ = base.y * Math.sin(noseUp) + base.z * Math.cos(noseUp),
      baseY = base.y * Math.cos(noseUp) - base.z * Math.sin(noseUp);
    S.pos.set(at.x, ground(baseZ) + 0.04 - baseY, at.z);
    S.q.setFromEuler(new THREE.Euler(noseUp, at.yaw, 0, 'YXZ'));
  }
  function stand() {
    camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0;
    parkGlider();
    atSetup = true;
    state = 'setup';
  }
  // The camera: your eyes. Drag, the arrow keys or the right stick look around, and the view stays where you leave it.
  function look(dt) {
    setPilotSelfVisible(true);
    body.visible = strap.visible = false; // (you are not on the glider)
    showArms(false);
    const right = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0),
      up = (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0);
    if (state === 'setup') {
      camLook.yaw = clamp(camLook.yaw + right * TURN * dt, -1.2, 1.2);
      camLook.pit = clamp(camLook.pit + up * TURN * dt, -1.2, 1.2);
    }
    updateLook(dt, LOOKS, 0);
    const at = E.world.setup.you,
      yaw = at.look + camLook.yawS, // clockwise from straight out
      pitch = camLook.pitS - DOWN;
    spot.set(at.x, E.groundAt(at.x, at.z) + EYE, at.z);
    gaze.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    camera.up.copy(AY);
    camera.position.copy(spot);
    camera.lookAt(gaze.add(spot));
    easeFov(widened(62), dt, true);
  }

  /* ---------- Between here and the ramp ---------- */
  let fading = false;
  // A short fade to black; `there` runs in the dark. Nothing happens when something else (the pause menu) came in between.
  function fadeTo(there) {
    if (fading) return;
    const from = state;
    fading = true;
    cover.classList.add('on');
    setTimeout(() => {
      fading = false;
      cover.classList.remove('on');
      if (state === from) there();
    }, FADE_MS);
  }
  const toRamp = () =>
    fadeTo(() => {
      SW.dayWind.stepUp(wind.level); // (how close to the edge you stand goes by the wind of the hour)
      resetPilot();
      state = 'ready';
    });
  const toSetup = () => fadeTo(stand);
  // Start the day or go on with it. `flying`: a DEV start puts the glider in the air itself (dev/dev-tools.js), so only the clock starts.
  function enter(flying) {
    SW.fullDay.begin();
    if (!flying) stand();
  }

  /* ---------- The clock ---------- */
  const held = new Set(); // what holds SPEED UP THE DAY: 'finger', 'key', 'pad'
  const hold = (by, on) => (on ? held.add(by) : held.delete(by));
  let aloft = false, // in the air a frame ago
    sinceKept = 0;
  function step(dt, reps) {
    if (SW.day.on && state !== 'paused') {
      const waiting = state === 'setup' || state === 'ready',
        up = ['launch', 'flying', 'finished'].includes(state);
      if (up && !aloft) SW.fullDay.launch();
      aloft = up;
      if (up) SW.day.tick(dt * reps, SW.day.PACE.air);
      if (waiting) {
        SW.day.tick(dt, state === 'setup' && held.size ? SW.day.PACE.rush : SW.day.PACE.wait);
        sinceKept += dt;
        if (sinceKept > KEEP_S) {
          sinceKept = 0;
          SW.fullDay.keepHour();
        }
        if (SW.day.over) endDay();
      }
    }
    draw();
  }

  /* ---------- The day's results ---------- */
  const inAir = s =>
    s < 60 ? `${Math.round(s)} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`;
  const flightsWord = n => `${n} flight${n === 1 ? '' : 's'}`;
  function dayTable(title, d) {
    const row = (cells, cls) => `<tr class="${cls}">${cells.map(c => `<td>${escHtml(c)}</td>`).join('')}</tr>`;
    $('resTable').innerHTML =
      `<h3>${escHtml(title)}</h3><table><tbody>` +
      d.flights.map((f, i) => row([i + 1, SW.day.text(f.at), inAir(f.air), f.how, fmtN(f.pts)], '')).join('') +
      row(['', 'All', inAir(d.air), '', fmtN(d.pts)], 'you') +
      '</tbody></table>';
    $('resTable').hidden = !d.flights.length;
  }
  /* A flight is over (the results screen is being filled): write it down and show the day so far. how: LANDED, CRASHED... Returns the line on top
     of the results, or null when this is no Full day. */
  function flightDone(pts, how) {
    if (!SW.day.on) return null;
    aloft = false;
    SW.fullDay.recordFlight(pts, S.airT > 0 ? FF.air : 0, /^launch/.test(crashCause) ? 'BLOWN LAUNCH' : how);
    const d = SW.fullDay.info();
    dayTable(d.over ? 'YOUR DAY' : 'YOUR DAY SO FAR', d);
    $('btnAgain').textContent = d.over ? 'NEW DAY' : 'BACK ON TOP';
    return d.over
      ? `DAY OVER \u00b7 ${fmtN(d.pts)} POINTS${d.best ? ' \u00b7 BEST DAY' : ''}`
      : `FLIGHT ${d.flights.length} \u00b7 BACK ON TOP AT ${SW.day.text(d.hour)}`;
  }
  // The day is over while you stand on top: at dusk, or by END THE DAY. The results screen shows the whole day instead of one flight.
  function endDay() {
    SW.fullDay.end();
    state = 'ended';
    held.clear();
    const d = SW.fullDay.info();
    hud.hidden = true;
    result.hidden = false;
    flightParts(false);
    $('resTag').textContent = `DAY OVER${d.best ? ' \u00b7 BEST DAY' : ''}`;
    $('resTitle').textContent = `${fmtN(d.pts)} pts`;
    $('resSub').textContent = d.flights.length
      ? `${flightsWord(d.flights.length)}, ${inAir(d.air)} in the air.${d.bestPts > d.pts ? ` Your best day: ${fmtN(d.bestPts)} points.` : ''}`
      : 'No flights today.';
    dayTable('YOUR DAY', d);
    $('btnAgain').textContent = 'NEW DAY';
    draw();
    $('btnAgain').focus();
  }

  /* ---------- Texts and buttons ---------- */
  const partOfDay = h => (h < 9 ? 'Early morning' : h < 12 ? 'Morning' : h < 14 ? 'Midday' : h < 17 ? 'Afternoon' : 'Evening');
  // The steady wind at launch in a few words: "3 mph from behind, risky", "8 mph up the hill, gusty".
  const RISK = { fine: '', risky: ', risky', no: ", don't launch" }; // (src/sim/tail-launch.js: for the glider you fly)
  const air = {};
  function airWords() {
    const { speed, from } = SW.dayWind.atLaunch(air),
      off = Math.abs(from);
    if (speed < 0.4) return 'calm';
    const way =
      off > 90 ? 'from behind' + RISK[SW.tailLaunch.grade(speed)] : off < 40 ? 'up the hill' : `from the ${from > 0 ? 'right' : 'left'}`;
    return `${spdF(speed)} ${spdU()} ${way}${off < 90 && SW.day.now.gusts > 0.85 ? ', gusty' : ''}`;
  }
  // ...the fog in the valley (src/render/valley-fog.js: at its thickest it hides the landing field until FOG_LIFTS by wind pick, None .. Very strong)...
  const FOG_LIFTS = [9.6, 9.4, 9.2, 8.7, 8.2];
  function fogWords() {
    const h = SW.day.hour,
      { foggy } = SW.day,
      lifts = FOG_LIFTS[SW.wind.level] - (1 - foggy);
    if (!foggy || h > Math.min(lifts + 1, 10.25)) return '';
    return h > lifts
      ? ', fog lifting'
      : foggy > 0.75
        ? ', the valley full of fog'
        : foggy > 0.45
          ? ', fog in the valley'
          : ', a little fog in the valley';
  }
  // ...and what lifts: the thermals of the hour or the glass-off (src/sim/day-lift.js), or nothing to say.
  function liftWords() {
    const h = SW.day.hour,
      { strength, glass } = SW.day.now;
    if (glass > 0.3) return ', smooth lift along the ridge';
    if (strength < 0.1) return '';
    return h < 12.5 ? ', first thermals' : h < 13.5 ? ', thermals building' : strength > 0.8 ? ', strong thermals' : ', thermals fading';
  }
  // What to press, for the way you play: [SPEED UP, TO THE RAMP, END THE DAY]
  const hints = () => (pad.on ? ['HOLD X', 'A', 'B'] : coarseUI() ? ['HOLD', '', ''] : ['HOLD F', 'SPACE', 'E']);
  const write = (el, text) => {
    if (el.textContent !== text) el.textContent = text;
  };
  const endArm = twoTaps(draw, () => state === 'setup');
  function draw() {
    const here = state === 'setup';
    box.hidden = !here;
    backBtn.hidden = !(SW.day.on && state === 'ready');
    document.body.classList.toggle('atSetup', atSetup);
    if (!here) return;
    const h = SW.day.hour,
      n = SW.fullDay.info().flights.length,
      [rush, ramp, end] = hints();
    write($('setupTime'), SW.day.text(h));
    write($('setupLine'), `${partOfDay(h)} \u00b7 ${airWords()}${fogWords()}${liftWords()}${n ? ` \u00b7 ${flightsWord(n)} so far` : ''}`);
    $('setupSun').style.left = `${((h - SW.day.DAWN) / (SW.day.DUSK - SW.day.DAWN)) * 100}%`;
    write(rushBtn.lastElementChild, rush);
    write(rampBtn.lastElementChild, ramp);
    write(endBtn.firstElementChild, endArm.armed() ? 'TAP AGAIN' : 'END THE DAY');
    write(endBtn.lastElementChild, end);
    rushBtn.classList.toggle('on', held.size > 0);
  }
  const askEnd = () => endArm.tap(endDay);
  rampBtn.addEventListener('click', toRamp);
  backBtn.addEventListener('click', toSetup);
  endBtn.addEventListener('click', askEnd);
  // Held with a finger or the mouse, also when it slides off the button. A long press must not open the browser's own menu.
  rushBtn.addEventListener('pointerdown', e => {
    e.preventDefault();
    hold('finger', true);
  });
  for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, () => hold('finger', false));
  rushBtn.addEventListener('contextmenu', e => e.preventDefault());
  // Keys: hold F, Space to the ramp, E (twice) ends the day; B on the ramp goes back.
  window.addEventListener('keydown', e => {
    if (e.repeat || typing(e)) return;
    if (state === 'setup' && e.code === 'KeyF') hold('key', true);
    else if (state === 'setup' && e.code === 'KeyE') askEnd();
    else if (state === 'ready' && SW.day.on && e.code === 'KeyB') toSetup();
  });
  window.addEventListener('keyup', e => {
    if (e.code === 'KeyF') hold('key', false);
  });
  for (const t of ['blur', 'pagehide']) window.addEventListener(t, () => held.clear());
  document.addEventListener('visibilitychange', () => held.clear());
  // The controller here: A to the ramp, hold X, B (twice) ends the day. pressed: the buttons pressed this frame, down(i): is button i down?
  function padHere(pressed, down) {
    hold('pad', down(2));
    if (pressed[0]) toRamp();
    if (pressed[1]) askEnd();
  }
  return { enter, step, look, flightDone, toRamp, toSetup, pad: padHere };
})();
