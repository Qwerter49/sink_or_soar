/* Main loop frame(): the update order (docs/PHYSICS.md section 1). Each time the screen asks for a picture, flyStep() takes the flight one step on, and
   drawPicture() shows it, unless the player's FRAME RATE limit says that it is too soon for another picture (pictureDue).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/run-state.js, modes/spectate.js, render/glider-model.js, sim/flight-state.js, app/shared.js, util/util.js, input/devices.js,
     sim/wind.js, sim/launch.js, sim/vg.js, sim/flight.js, ui/analysis.js, dev/dev-tools.js, sim/collision.js, sim/scoring.js,
     ui/scoreboard-ui.js, render/camera.js, input/input-state.js, sim/landing.js, modes/highlights.js, render/crash-fx.js,
     render/ground-shadow.js, sim/flight-computer.js, render/vario.js, render/vg-rope.js, modes/rivals.js, render/drone-cam.js, ui/hud.js,
     audio/audio.js, render/streamer.js, render/gfx.js, render/gfx-options.js,
     ui/menus.js, ui/setup-area.js, render/day-light.js, app/still-menu.js, modes/comp.js, config/gliders.js,
     THREE (three.js r128, loaded from index.html).
   Used by: input/devices.js, sim/flight.js, sim/wingover.js, render/gforce.js, render/camera.js.
*/
'use strict';
/* ---------- Main loop ---------- */
function updateSun() {
  const fp = state === 'watch' ? watchFocus() : state === 'replay' ? glider.position : S.pos;
  sun.target.position.copy(fp);
  sun.position.copy(fp).addScaledVector(SUN_DIR, 800);
  sun.target.updateMatrixWorld();
  skyObj.position.copy(camera.position);
  E.gradSky.position.copy(camera.position);
}
let last = performance.now();
// Sim speed buttons (bottom right): 2x, 5x, 10x and 20x each toggle between 1x and their own speed; pressing one turns the others off.
let simSpeed = 1;
const speedBtns = [
  [$('btnSpeed2'), 2],
  [$('btnSpeed5'), 5],
  [$('btnSpeed10'), 10],
  [$('btnSpeed20'), 20]
];
// One way to set the sim speed (buttons, D-pad, and the controller's held A / B: src/input/devices.js); the buttons show it.
SW.setSimSpeed = k => {
  simSpeed = k;
  for (const [bb, kk] of speedBtns) {
    bb.classList.toggle('fast', simSpeed === kk);
    bb.setAttribute('aria-pressed', String(simSpeed === kk));
  }
};
for (const [b, k] of speedBtns) {
  const flip = () => {
    SW.setSimSpeed(simSpeed === k ? 1 : k);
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
const _visQ = new THREE.Quaternion(0, 0, 0, 2);
const _flQ = new THREE.Quaternion(), // the launch tip of this frame
  _flFull = new THREE.Quaternion(),
  _flInv = new THREE.Quaternion(),
  _flAxis = new THREE.Vector3(0, 0, 1);
let launchFlutterT = 0,
  launchFlutterK = 0; // (the launch flutter, below)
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
  if (stillMenu.rest()) return; // the main menu: nothing runs until the next launch
  requestAnimationFrame(frame);
  const dt = clamp((t - last) / 1000, 0, 0.05), // s
    due = pictureDue(t),
    since = undrawn + dt; // s since the last picture
  last = t;
  if (state === 'loading') return;
  undrawn = due ? 0 : since;
  flyStep(dt, due ? since : 0);
  if (due) drawPicture(t, since);
}
// How many times over the flight runs at the sim speed picked (buttons bottom right): 1x, 2x, 5x, 10x or 20x, each at the normal step.
const simRepeats = () => (state === 'menu' || state === 'paused' ? 1 : simSpeed);
// One step of the flight: dt s. seen: the s since the last picture, for the parts of the world that are only looked at, or 0 if none is drawn now.
function flyStep(dt, seen) {
  SW.tired.own();
  readInput(dt);
  SW.tired.lag(dt); // (src/sim/tired.js)
  SW.fastTime.look(dt * simRepeats()); // about to crash at 10x or 20x: back to 1x (src/sim/fast-time.js)
  const reps = simRepeats();
  SW.cold.step(dt * reps); // (src/sim/cold.js)
  for (let i = 0; i < reps; i++) {
    if (state === 'paused') E.updatePaused();
    else {
      wind.t += dt;
      E.update(dt, i === 0 ? seen * reps : 0);
      updateLaunchWind(dt);
    } // (the visual-only world work once a frame)
    updateVG(dt);
    if (state === 'ready') {
      holdStance(dt); // the wing held at the standing angle (src/sim/flight.js)
      if (launchTries || WATCH.dayOn) elapsed += dt;
    } // standing at the start: a tap starts the run (launchTap); after a blown launch the day's clock runs on
    else if (state === 'watch')
      watchStep(dt); // following another pilot (src/modes/spectate.js): your glider waits where it is, the day goes on
    else if (state === 'launch') {
      elapsed += dt;
      stepLaunch(dt);
    } else if (state === 'flying' || state === 'finished') {
      if (state === 'flying') {
        elapsed += dt;
        flogStep(dt);
      } // the flight log for the post-flight analysis (src/ui/analysis.js)
      if (S.rolling) {
        SW.hillFlight.step(dt); // on the wheels, at the training hills
        continue;
      }
      step(dt);
      SW.towStep(dt);
      SW.ctlTrace.rec(); // (dev: the control trace, src/dev/dev-tools.js)
      if (SW.career.on()) SW.careerTasks.step(dt); // (src/modes/career-tasks.js)
      if (staysUpright()) SW.hillFlight.low(dt);
      if (measureProx() < 0) {
        if (SW.hillFlight.touch()) continue;
        if (canLand()) land();
        else crash();
      } else if (state === 'flying') {
        updateScore(dt);
        checkGates();
        updateXC();
        rumble(dt);
      }
    }
  }
}
// Everything that is seen: the poses, the other pilots, the cameras, the instruments, the sound, and the picture itself. dt: s since the last one.
function drawPicture(t, dt) {
  const reps = simRepeats();
  SW.ice.draw(); // the ice of a cold pilot (src/render/ice.js)
  SW.computer.step(); // what the instrument on the bar knows (src/sim/flight-computer.js)
  const prone = !(state === 'menu' || state === 'ready' || state === 'launch' || landed || S.upright);
  changePose(prone, dt); // (src/render/glider-model.js)
  glider.position.copy(S.pos);
  // At 5x to 20x the turbulence of 5-20 sim steps lands in one frame: show the wing smoothed (visual only).
  if (simSpeed > 1) visFastS = simSpeed;
  visFastK += ((simSpeed > 1 && state === 'flying' ? 1 : 0) - visFastK) * Math.min(1, dt * 2.5);
  if (visFastK < 0.005) visFastK = 0; // (eased: no jerk when the speed is toggled)
  if (visFastK > 0 && state === 'flying') {
    if (_visQ.w === 2) _visQ.copy(S.q);
    else visSlerp(_visQ, S.q, 1 - Math.exp(-dt * lerp(60, 6, visFastK)));
    glider.quaternion.copy(_visQ);
  } // (portrait phone: the heading follows at once, camera.js)
  else {
    _visQ.w = 2;
    glider.quaternion.copy(S.q);
  }
  SW.launchStance.drawWing(glider); // balancing on the launch: only the wing sways (src/sim/launch-stance.js)
  // Wind you can feel on the ramp. Visual only, standing and on the run: a crosswind tips the upwind side of the wing up, with a slow rock, and a
  // wind straight up the slope barely moves it. The cameras do not follow the tip, so the ramp and the world hold still. Nothing in the sim changes.
  // (With SW.FEAT.launchStance the wing really moves, and you hold it: no tip.)
  launchFlutterK =
    !SW.launchStance.on() && (state === 'ready' || state === 'launch')
      ? U.smooth(0.5, 9, Math.max(0, LW.head) + 0.5 * Math.hypot(S.vel.x, S.vel.z))
      : 0;
  if (launchFlutterK > 0.001) {
    launchFlutterT += dt;
    const t = launchFlutterT,
      side = clamp(LW.cross / 3, -1, 1), // + = from the right, which tips the right side up (+ about z)
      rock = 0.7 * Math.sin(t * 2.3) + 0.3 * Math.sin(t * 5.9 + 1);
    _flQ.setFromAxisAngle(_flAxis, (side * (1.2 + 0.6 * rock) + 0.2 * rock) * launchFlutterK * DEG);
    glider.quaternion.multiply(_flQ);
  }
  const thrown = updateFlarePose(dt); // flare nose-up and the landing / whack animations (src/sim/landing.js)
  touchdownEase(dt); // the glider drawn rising to its standing height after touchdown (src/render/glider-model.js)
  // Your body: standing, running, hanging, prone (src/render/pilot-pose.js, glider-model.js). In the freestyle highlight reel (src/modes/highlights.js) it is
  // where it was recorded.
  if (state === 'replay') {
    hlReplayPose(dt);
    poseOwnPilot(dt, 0, true);
  } else {
    poseOwnPilot(dt, thrown);
    hlRecord(dt, reps);
  }
  CRASH.step(dt); // a crash: broken tubes, the tumbling wreck and a thrown pilot (src/render/crash-fx.js)
  updateGroundShadow(); // the glider's shadow on the ground: a height cue for the flare (src/render/ground-shadow.js)
  const rivalsOn = xcMode() && !['menu', 'loading', 'analysis'].includes(state); // (the analysis draws its own markers)
  if (rivalsOn && state !== 'paused' && (state !== 'ready' || launchTries || WATCH.dayOn) && !(state === 'crashed' && launchTries))
    rivalT += dt * reps;
  if (SW.dayRivals.on())
    SW.dayRivals.frame(state === 'paused' ? 0 : dt * reps); // (the Daily comp: src/modes/day-rivals.js)
  else SW.rivals.update(state === 'paused' ? 0 : dt * reps, rivalT, rivalsOn);
  // (these look at you from outside, so the whole pilot shows even if you flew in the helmet cam)
  if (['analysis', 'replay', 'watch'].includes(state)) setPilotSelfVisible(true);
  if (state === 'analysis') updateAnalysis(dt);
  else if (state === 'replay') droneCamera(dt);
  else if (state === 'watch') watchCamera(Math.min(0.25, dt * reps));
  else {
    // (the launch tip is the wing's alone: the camera is placed from the wing without it)
    const tipped = launchFlutterK > 0.001;
    if (tipped) {
      _flFull.copy(glider.quaternion);
      glider.quaternion.multiply(_flInv.copy(_flQ).invert());
    }
    const shown = dt * (1 + (visFastS - 1) * visFastK); // s of flight in this picture
    updateCamera(Math.min(0.25, shown), shown); // the chase camera keeps up at higher sim speeds
    if (tipped) {
      glider.quaternion.copy(_flFull);
      glider.updateMatrixWorld(true);
    }
  }
  setupArea.step(dt, reps); // a Full day: its clock, and the buttons at the set-up area (src/ui/setup-area.js)
  updateStreaks();
  SW.dayLight.frame(); // a Full day: the sun moves on, and the colours of the day with it (src/render/day-light.js)
  updateSun(); // the sun's shadow box and the sky dome follow the pilot
  // (the frame stops above while loading, so state is never 'loading' here)
  if (state !== 'menu') updateGlare(dt);
  else glare.style.opacity = '0';
  if (state !== 'menu' && state !== 'analysis' && state !== 'replay') updateHUD(dt);
  if (state !== 'menu') {
    updateLaunchUI();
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
  SW.gfx.render();
  if (state === 'replay') SW.highlights.frame(); // (SAVE REEL: copy the frame into the recording)
  autoQuality(dt);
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
  window.addEventListener('load', () => SW.worldFiles.ahead(worldKey)); // (computers: the map downloads while the menu is open)
} else E.loadWorld(worldKey);
openFirstMenu();
