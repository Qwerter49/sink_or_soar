/* Main loop frame(): the update order (docs/PHYSICS.md section 1). Each time the screen asks for a picture, flyStep() takes the flight one step on, and
   drawPicture() shows it, unless the player's FRAME RATE limit says that it is too soon for another picture (pictureDue).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/run-state.js, modes/spectate.js, render/glider-model.js, sim/flight-state.js, app/shared.js, util/util.js, input/devices.js,
     sim/wind.js, sim/launch.js, sim/vg.js, sim/flight.js, sim/breakup.js, ui/analysis.js, dev/dev-tools.js, sim/collision.js, sim/scoring.js,
     ui/scoreboard-ui.js, render/camera.js, input/input-state.js, sim/landing.js, modes/highlights.js, modes/clips.js, render/crash-fx.js,
     render/ground-shadow.js, sim/flight-computer.js, render/vario.js, render/vg-rope.js, modes/rivals.js, render/drone-cam.js, ui/hud.js,
     audio/audio.js, render/streamer.js, render/turn-view.js, render/gfx.js, render/gfx-options.js,
     ui/menus.js, ui/setup-area.js, workshop/door.js, scenes/great-day.js, render/day-light.js, app/still-menu.js, modes/comp.js, config/gliders.js,
     THREE (three.js r128, loaded from index.html).
   Used by: input/devices.js, sim/flight.js, sim/wingover.js, render/gforce.js, render/camera.js.
*/
'use strict';
/* ---------- Main loop ---------- */
function updateSun() {
  const fp = state === 'watch' ? watchFocus() : state === 'replay' || (state === 'crashed' && CRASH.fell) ? glider.position : S.pos;
  sun.target.position.copy(fp);
  sun.position.copy(fp).addScaledVector(SUN_DIR, 800);
  sun.target.updateMatrixWorld();
  skyObj.position.copy(camera.position);
  E.gradSky.position.copy(camera.position);
}
let last = performance.now();
// Sim speed buttons (bottom right): 2x, 5x, 10x and 20x each toggle between 1x and their own speed; pressing one turns the others off.
let simSpeed = 1,
  litSpeed = 1; // the button that is lit: while the speed changes by itself (sim/autopilot.js), the one it is on its way to
const rateButton = $('btnRate');
const speedBtns = [
  [$('btnSpeed2'), 2],
  [$('btnSpeed5'), 5],
  [$('btnSpeed10'), 10],
  [$('btnSpeed20'), 20]
];
// One way to set the sim speed (buttons, D-pad, and the controller's held A / B: src/input/devices.js); the buttons show it.
SW.setSimSpeed = (k, lit) => {
  if (SW.dream && SW.dream.on() && k > 1) return; // (the dream is flown at 1x)
  if (lit === undefined && state === 'flying' && SW.ferry.on()) return; // the lesson sets the pace
  if (SW.breakup.on() && k > 1 && (SW.breakup.open() < 1 || SW.chuteRide.room() < 0)) return; // (no hurry while you fall, or close to the ground)
  lit ??= k;
  simSpeed = k;
  litSpeed = lit;
  if (rateButton.getAttribute('aria-expanded') === 'true') showRates(false);
  $('rateNow').textContent = lit + '×';
  rateButton.setAttribute('aria-label', lit === 1 ? 'Choose simulation speed' : lit + '× speed. Return to 1×');
  SW.autopilot.picked(k);
  for (const [bb, kk] of speedBtns) {
    bb.classList.toggle('fast', lit === kk);
    bb.setAttribute('aria-pressed', String(lit === kk));
  }
};
// The compact speed selector still uses the four original buttons, including for keyboard and controller input.
function showRates(open) {
  rateButton.setAttribute('aria-expanded', String(open));
  $('speedBar').classList.toggle('choosing', open);
}
function ratePress() {
  // Returning to real time should only take one touch, even with the other thumb steering.
  if (litSpeed !== 1) SW.setSimSpeed(1);
  else showRates(rateButton.getAttribute('aria-expanded') !== 'true');
}
rateButton.addEventListener('pointerdown', e => {
  e.preventDefault();
  ratePress();
});
rateButton.addEventListener('click', e => {
  if (e.detail === 0) ratePress();
});
document.addEventListener(
  'pointerdown',
  e => {
    if (rateButton.getAttribute('aria-expanded') === 'true' && !e.target.closest?.('#speedBar')) showRates(false);
  },
  true
);
for (const [b, k] of speedBtns) {
  const flip = () => {
    const menuOpen = rateButton.getAttribute('aria-expanded') === 'true';
    SW.setSimSpeed(litSpeed === k ? 1 : k);
    if (menuOpen) rateButton.focus({ preventScroll: true });
  };
  // Toggle on the press itself: with another finger already on the screen flying, phones often send no click for a second
  // touch, so the button acted dead while turning. A click with no pointer press (keyboard Enter/Space) still works.
  b.addEventListener('pointerdown', e => {
    e.stopPropagation();
    e.preventDefault();
    flip();
  });
  b.addEventListener('click', e => {
    e.stopPropagation();
    if (e.detail === 0) flip();
  });
}
/* Game speed: how many seconds of the game pass in a real second of flying at 1x. The sim speed buttons multiply it, so 20x at 150% is 30 game
   seconds a second. It is all one clock (the flight, the weather, the other pilots, the flight times), so a flight flies and scores as at 100%, only
   sooner. It is the flying speed only: the ramp, the launch run, the ground and every screen keep real time. It comes in over EASE_S after takeoff,
   so that the glider does not jump ahead as it leaves the hill. Picked on the DEV screen (dev/dev-screen.js).
   'custom' has two: CUSTOM.fly, and CUSTOM.slow for wingovers and other tricks and for landing (slowPart). */
const GAME_SPEEDS = [1], // the original speed, next to 'custom'
  GAME_SPEED = 'custom'; // what players get
const CUSTOM = {
  fly: 1.75,
  slow: 1.25,
  down: 0.8, // s of real time from fly to slow...
  up: 2, // ...and back
  dive: 17 * DEG, // a path steeper than this, up or down, or...
  bank: 60 * DEG, // ...a bank over this belongs to a trick
  after: 1.5, // s of real time that it stays slow after a trick, for the next one
  land: [60, 90] // m over ground to land on: slow under the first, until over the second
};
// Saved as flySpeed. (A speed saved as gameSpeed, from before Custom was the default, no longer counts.)
let gameSpeed = GAME_SPEEDS.includes(+store.get('flySpeed')) ? +store.get('flySpeed') : GAME_SPEED;
SW.gameSpeed = {
  LIST: GAME_SPEEDS,
  CUSTOM,
  get: () => gameSpeed,
  set(k) {
    gameSpeed = k;
    store.set('flySpeed', String(k));
  }
};
// The game speed right now, set by frame() (setPace). It stays 1 for the tests that call flyStep() themselves.
let gamePace = 1,
  airPace = 1; // how far it has come in since takeoff: kept while the flight is paused
const IN_AIR = ['flying', 'finished', 'watch', 'replay'];
const PACE_KEPT = ['paused', 'analysis'];
const EASE_S = 3; // s of real time
let slowFor = 0, // s of real time that a trick still counts
  landing = false;
// Is this a part of the flight to fly slower (CUSTOM)? A trick, the dive into it, or low over ground to land on. dt: s of real time
function slowPart(dt) {
  if (state !== 'flying') return state === 'finished'; // (a replay or watching: as in flight)
  landing = S.airT > 8 && S.agl < CUSTOM.land[landing ? 1 : 0] && landArea();
  axes();
  const steep = Math.abs(S.vdir.y) > Math.sin(CUSTOM.dive) || Math.abs(Math.atan2(-_r.y, _u.y)) > CUSTOM.bank,
    trick = WO.on || SW.breakup.on() || S.rolling || S.loopOn || S.spin || (steep && S.airT > 8 && !SW.autopilot.on());
  slowFor = trick ? CUSTOM.after : Math.max(0, slowFor - dt);
  return landing || slowFor > 0;
}
function setPace(dt) {
  const own = SW.golden.pace(dt); // Golden Hour flies at its own speed (src/golden/rules.js)
  if (SW.igc.on())
    gamePace = airPace = 1; // a real flight takes its real time (src/modes/igc-play.js)
  else if (own) gamePace = airPace = own;
  else if (IN_AIR.includes(state)) {
    if (gameSpeed === 'custom' && SW.race.here()) gamePace = airPace = Math.min(SW.race.PACE, airPace + (dt * (SW.race.PACE - 1)) / EASE_S);
    else if (gameSpeed === 'custom') {
      const { fly, slow, down, up } = CUSTOM,
        to = slowPart(dt) ? slow : fly;
      gamePace = airPace =
        to < airPace ? Math.max(to, airPace - (dt * (fly - slow)) / down) : Math.min(to, airPace + (dt * (fly - slow)) / up);
    } else gamePace = airPace = Math.min(gameSpeed, airPace + (dt * (gameSpeed - 1)) / EASE_S);
  } else {
    gamePace = 1;
    if (!PACE_KEPT.includes(state)) airPace = 1;
  }
}
const MAX_STEP = 0.05; // s: the longest step the flight is flown with
const _visQ = new THREE.Quaternion(0, 0, 0, 2);
/* The player's FRAME RATE limit (render/gfx-options.js). The screen asks for a picture 60, 90, 120 or more times a second. frame() flies every one of
   those steps as ever, so the flight is the same with any limit, and only leaves out the drawing, which is nearly all of the work.
   pictureDue(t): is it time for the next picture? t: ms. A screen whose rate is no multiple of the limit gets pictures that are unevenly spaced but
   come to the limit on average (30 on a 75 Hz screen: every 2nd and 3rd step in turn). */
const TOO_SOON = 2; // ms: this much before its time counts as on time, because the screen's steps come a little early or late
let nextPicture = 0; // ms
function pictureDue(t) {
  const limit = SW.gfxOptions.get('fps');
  if (!limit) return true;
  const early = nextPicture - t,
    every = 1000 / limit;
  if (early > TOO_SOON && early < 1000) return false; // (1 s and more: the clock was set back)
  // on time: count from now, or small errors would add up to a missed picture; late: count from when it was due, to catch up
  nextPicture = early > -TOO_SOON || early < -every ? t + every : nextPicture + every;
  return true;
}
let undrawn = 0; // s flown since the last picture
// Start the frame loop: once when the game has loaded, and again each time the main menu is left (src/app/still-menu.js).
function startFrames() {
  last = performance.now();
  requestAnimationFrame(frame);
}
function frame(t) {
  if (SW.gfx.preparing && state !== 'menu') {
    // (Max is painting its big pictures, a piece in each frame: nobody flies until they are there)
    requestAnimationFrame(frame);
    last = t;
    if (pictureDue(t)) SW.gfx.prepare();
    return;
  }
  if (stillMenu.rest()) return; // the main menu: nothing runs until the next launch
  requestAnimationFrame(frame);
  if (SW.workshop.isOpen) return void (last = t); // you are in the garage (src/workshop/door.js): out here everything waits
  const dt = clamp((t - last) / 1000, 0, 0.05), // s
    due = pictureDue(t),
    since = undrawn + dt; // s since the last picture
  last = t;
  if (state === 'loading') return;
  setPace(dt);
  undrawn = due ? 0 : since;
  if (state === 'show') return void (due && (SW.alpsArrival.on() ? SW.alpsArrival : SW.greatDay).frame(t, since)); // a scene to watch (src/scenes/): nobody flies
  flyStep(dt, due ? since : 0);
  SW.flightTalk.step(dt); // (Dusty's cards in the air: src/ui/flight-talk.js)
  SW.alpsGuide.step(); // (the points of your first flight off a Swiss launch: src/ui/alps-guide.js)
  if (due) drawPicture(t, since);
}
// How many times over the flight runs at the sim speed picked (buttons bottom right): 1x, 2x, 5x, 10x or 20x, each at the normal step.
const simRepeats = () => (state === 'menu' || state === 'paused' ? 1 : simSpeed);
// One step of the flight: dt s of real time. seen: the real s since the last picture, for the parts of the world that are only looked at, or 0 if
// none is drawn now. At a game speed over 1 each step is that much longer, and cut in two where it would pass MAX_STEP.
function flyStep(dt, seen) {
  SW.autopilot.before();
  SW.tired.own();
  readInput(dt);
  SW.tired.lag(dt); // (src/sim/tired.js)
  SW.autopilot.after(dt); // help up a thermal and along a glide (src/sim/autopilot.js)
  SW.fastTime.look(dt * gamePace * simRepeats()); // about to crash at 10x or 20x: back to 1x (src/sim/fast-time.js)
  const reps = simRepeats(),
    // With the autopilot on the speed need not be a whole number, and the steps are as long as they may be: at 20x that is half the work or less
    ride = SW.autopilot.exact(),
    all = dt * gamePace * (ride ? SW.autopilot.pace() : reps), // s of the game in this call
    steps = ride ? Math.max(1, Math.ceil(all / MAX_STEP - 1e-9)) : reps * Math.max(1, Math.ceil((dt * gamePace) / MAX_STEP - 1e-9)),
    h = all / steps; // s of the game in one step
  SW.cold.step(dt * gamePace * reps); // (src/sim/cold.js)
  for (let i = 0; i < steps; i++) {
    if (state === 'paused') E.updatePaused();
    else {
      wind.t += h;
      E.update(h, i === 0 ? seen * gamePace * reps : 0);
      updateLaunchWind(h);
    } // (the visual-only world work once a frame)
    updateVG(h);
    if (state === 'ready') {
      holdStance(h); // the wing held at the standing angle (src/sim/flight.js)
      if (launchTries || WATCH.dayOn) elapsed += h;
    } // standing at the start: a tap starts the run (launchTap); after a blown launch the day's clock runs on
    else if (state === 'watch')
      watchStep(h); // following another pilot (src/modes/spectate.js): your glider waits where it is, the day goes on
    else if (state === 'launch') {
      elapsed += h;
      stepLaunch(h);
    } else if (SW.igc.on() && state === 'flying') {
      SW.igc.step(h); // a real flight from a file: the glider goes where it was (src/modes/igc-play.js)
      if (state !== 'flying') break;
    } else if (state === 'flying' || state === 'finished') {
      if (state === 'flying') {
        elapsed += h;
        flogStep(h);
      } // the flight log for the post-flight analysis (src/ui/analysis.js)
      if (S.rolling) {
        SW.hillFlight.step(h); // on the wheels, at the training hills
        continue;
      }
      if (SW.breakup.on()) {
        if (SW.breakup.fall(h)) crash(); // it broke in the air, and is down now
        continue;
      }
      if (SW.aerotow && SW.aerotow.on()) {
        SW.aerotow.step(h); // on the cart or on the rope behind the tug (src/sim/aerotow.js)
        continue;
      }
      if (SW.launchTrouble.owns()) {
        if (SW.launchTrouble.step(h)) crash(); // a launch that went wrong: it is moved there (src/sim/launch-trouble.js)
        continue;
      }
      SW.autopilot.steer(h);
      step(h);
      SW.autopilot.felt(h);
      SW.breakup.fly(h); // does the glider bear that? (src/sim/breakup.js)
      SW.dream.step(h); // (the dream of a new career: src/scenes/dream-flight.js)
      if (state === 'show') continue; // (it woke you: nothing of this flight goes on, or touches the ground)
      SW.towStep(h);
      SW.ctlTrace.rec(); // (dev: the control trace, src/dev/dev-tools.js)
      if (SW.career.on()) {
        SW.careerTasks.step(h); // (src/modes/career-tasks.js)
        SW.discovery.step();
      }
      if (staysUpright()) SW.hillFlight.low(h);
      SW.golden.step(h); // Golden Hour: what was collected and reached in this step (src/golden/rules.js)
      if (measureProx() < 0) {
        if (SW.golden.touch()) continue; // (there a gust throws the glider back up)
        if (SW.scenic && SW.scenic.touch()) continue; // Scenic Route: no crash, it is set down softly (src/scenic/rules.js)
        if (SW.hillFlight.touch() || SW.launchTrouble.touch()) continue;
        if (canLand()) land();
        else crash();
      } else if (state === 'flying') {
        SW.race.step(); // (the ghost of this run: src/modes/race.js)
        updateScore(h);
        SW.monkey.step(h); // (src/sim/monkey-bar.js)
        checkGates();
        updateXC();
        rumble(h);
      }
    }
  }
  SW.autopilot.settle(dt);
}
// Everything that is seen: the poses, the other pilots, the cameras, the instruments, the sound, and the picture itself. dt: s of real time since
// the last one.
function drawPicture(t, dt) {
  const reps = simRepeats(),
    gdt = dt * gamePace; // s of the game since the last picture, at 1x: for all that moves with the flight
  SW.ice.draw(); // the ice of a cold pilot (src/render/ice.js)
  SW.computer.step(); // what the instrument on the bar knows (src/sim/flight-computer.js)
  const prone = !(state === 'menu' || state === 'ready' || state === 'launch' || landed || S.upright);
  changePose(prone, gdt); // (src/render/glider-model.js)
  glider.position.copy(S.pos);
  // At 5x to 20x the turbulence of 5-20 sim steps lands in one frame: show the wing smoothed (visual only).
  if (simSpeed > 1) visFastS = simSpeed;
  visFastK += ((simSpeed > 1 && state === 'flying' ? 1 : 0) - visFastK) * Math.min(1, dt * 2.5);
  if (visFastK < 0.005) visFastK = 0; // (eased: no jerk when the speed is toggled)
  if (visFastK > 0 && state === 'flying') {
    if (_visQ.w === 2) _visQ.copy(S.q);
    else visSlerp(_visQ, S.q, 1 - Math.exp(-dt * (SW.autopilot.steady() ? 40 : lerp(60, 6, visFastK)))); // (a thermal ride is smooth already)
    glider.quaternion.copy(_visQ);
  } // (portrait phone: the heading follows at once, camera.js)
  else {
    _visQ.w = 2;
    glider.quaternion.copy(S.q);
  }
  SW.launchStance.drawWing(glider); // balancing on the launch: only the wing sways (src/sim/launch-stance.js)
  SW.launchFall.draw(glider, gdt); // a launch that goes wrong: what is drawn on top of its motion (src/render/launch-fall.js)
  const thrown = updateFlarePose(gdt); // flare nose-up and the landing / whack animations (src/sim/landing.js)
  touchdownEase(gdt); // the glider drawn rising to its standing height after touchdown (src/render/glider-model.js)
  // Your body: standing, running, hanging, prone (src/render/pilot-pose.js, glider-model.js). In the freestyle highlight reel (src/modes/highlights.js) it is
  // where it was recorded.
  if (state === 'replay') {
    hlReplayPose(gdt);
    poseOwnPilot(gdt, 0, true);
  } else {
    poseOwnPilot(gdt, thrown);
    hlRecord(gdt, reps);
  }
  if (SW.aerotow) SW.aerotow.draw(gdt); // the tug, the cart and the rope (src/sim/aerotow.js)
  CRASH.step(gdt); // a crash: broken tubes, the tumbling wreck and a thrown pilot (src/render/crash-fx.js)
  if (state !== 'replay' && state !== 'paused') SW.breakup.draw(gdt); // broken in the air: the parachute
  updateGroundShadow(); // the glider's shadow on the ground: a height cue for the flare (src/render/ground-shadow.js)
  const rivalsOn = xcMode() && !['menu', 'loading', 'analysis'].includes(state); // (the analysis draws its own markers)
  if (rivalsOn && state !== 'paused' && (state !== 'ready' || launchTries || WATCH.dayOn) && !(state === 'crashed' && launchTries))
    rivalT += gdt * reps;
  if (SW.dayRivals.on())
    SW.dayRivals.frame(state === 'paused' ? 0 : gdt * reps); // (the Daily comp: src/modes/day-rivals.js)
  else SW.rivals.update(state === 'paused' ? 0 : gdt * reps, rivalT, rivalsOn);
  SW.cupPilots.frame(state === 'paused' ? 0 : gdt * reps); // (the Jungfrau Cup's: src/modes/cup-pilots.js)
  // (these look at you from outside, so the whole pilot shows even if you flew in the helmet cam)
  if (['analysis', 'replay', 'watch'].includes(state)) setPilotSelfVisible(true);
  if (state === 'analysis') updateAnalysis(dt);
  else if (state === 'replay') droneCamera(gdt);
  else if (state === 'watch') watchCamera(Math.min(0.25, gdt * reps));
  else {
    const shown = gdt * (1 + (visFastS - 1) * visFastK); // s of flight in this picture
    SW.calmCam.step(dt, state === 'paused' ? 0 : gdt * reps);
    SW.cineCam.step(dt);
    updateCamera(Math.min(0.25, shown), shown); // the chase camera keeps up at higher sim speeds
    SW.igcView.frame(dt); // a real flight from a file: its path, and the view from above (src/modes/igc-view.js)
  }
  SW.golden.frame(dt, gdt, t / 1000); // Golden Hour: its clock, its sky and all it draws (src/golden/rules.js)
  setupArea.step(dt, reps * gamePace); // a Full day: its clock, and the buttons at the set-up area (src/ui/setup-area.js)
  SW.approachMarks.frame(); // the arrows of the landing pattern on the ground (src/ui/approach-marks.js)
  SW.race.frame(); // the ghost of your best run (src/modes/race.js)
  updateStreaks();
  SW.dayLight.frame(); // a Full day: the sun moves on, and the colours of the day with it (src/render/day-light.js)
  updateSun(); // the sun's shadow box and the sky dome follow the pilot
  // (the frame stops above while loading, so state is never 'loading' here)
  if (state !== 'menu') updateGlare(dt);
  else glare.style.opacity = '0';
  if (state !== 'menu' && state !== 'analysis' && state !== 'replay') updateHUD(dt);
  if (state !== 'menu') {
    updateLaunchUI();
    SW.monkey.draw();
    updateFlareTape();
  }
  updateWatchUI();
  updateAudio(dt);
  updatePilot(t / 1000);
  CRASH.post();
  updateStreamer(t / 1000);
  updateVGUI(t / 1000);
  SW.vgRope.frame(dt); // the loose end of the VG rope (src/render/vg-rope.js)
  SW.vario.frame(dt); // the instrument on the bar and its screen (src/render/vario.js)
  updateLiftViewer(state === 'paused' ? 0 : dt);
  if (SW.scenic) SW.scenic.frame(dt, gdt, t / 1000); // Scenic Route: its rules, its camera and its screens (src/scenic/rules.js)
  SW.turnView.see(dt); // how fast the view turns, for the blur at its edges (src/render/turn-view.js)
  if (SW.gfx.prepare()) return; // (Max is not ready to draw yet)
  SW.clips.before(); // (no floating names in a photo or a recording: src/modes/clips.js)
  SW.gfx.render();
  SW.vanHome.draw(); // (the inside of the van round you: src/ui/van-home.js)
  SW.clips.frame(); // (copy the picture, while the drawing buffer still holds it)
  if (state === 'replay') SW.highlights.frame(); // (SAVE REEL: copy the frame into the recording)
  autoQuality(dt, t);
}

/* ---------- Start-up ---------- */
// Open the menu for the saved site, once its tasks are known (from the built world, or on phones from the site's summary).
function openFirstMenu() {
  fallbackMode();
  drawModes();
  E.setMode(mode);
  resetRun();
  refreshMenu();
  loadingScreen.close();
  startFrames();
}
if (SW.STILL_MENU) {
  // No world yet. The saved site is only "picked", as after a tap on it in the menu; ensureWorld (src/ui/menus.js) builds it at launch.
  SW.menuWorld = worldKey;
  SW.xc.preview(SW.worlds[worldKey]);
  // (no download while the menu is open: Lookout's files load when a launch needs them, before Dusty's mountain briefing in career mode)
} else E.loadWorld(worldKey);
openFirstMenu();
