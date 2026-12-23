/* Main loop frame(): the per-frame update order (docs/PHYSICS.md section 1) and the SW.game debug/test handle.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/run-state.js, modes/spectate.js, render/glider-model.js, sim/flight-state.js, app/shared.js, util/util.js, input/devices.js,
     sim/wind.js, sim/launch.js, sim/vg.js, sim/flight.js, ui/analysis.js, dev/dev-tools.js, sim/collision.js, sim/scoring.js,
     ui/scoreboard-ui.js, render/camera.js, input/input-state.js, sim/landing.js, modes/highlights.js, render/crash-fx.js,
     render/ground-shadow.js, modes/rivals.js, render/drone-cam.js, ui/hud.js, audio/audio.js, render/streamer.js, render/gfx.js,
     ui/menus.js, world/worlds/milk-map.js, app/still-menu.js, modes/comp.js, config/gliders.js,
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
// Sim speed buttons (bottom right): 2x, 5x and 10x each toggle between 1x and their own speed; pressing one turns the other off.
let simSpeed = 1;
const speedBtns = [
  [$('btnSpeed2'), 2],
  [$('btnSpeed5'), 5],
  [$('btnSpeed10'), 10]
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
const _flQ = new THREE.Quaternion(),
  _flE = new THREE.Euler();
let launchFlutterT = 0,
  launchFlutterK = 0; // (the launch flutter, below)
// Start the frame loop: once when the game has loaded, and on phones again each time the main menu is left (src/app/still-menu.js).
function startFrames() {
  last = performance.now();
  requestAnimationFrame(frame);
}
function frame(t) {
  if (stillMenu.rest()) return; // a phone on the main menu: nothing runs until the next launch
  requestAnimationFrame(frame);
  const dt = clamp((t - last) / 1000, 0, 0.05);
  last = t;
  if (state === 'loading') return;
  readInput(dt);
  // Sim speed (buttons bottom right): 1x, 2x, 5x or 10x runs the whole simulation that many times per frame, at the normal step.
  const reps = state === 'menu' || state === 'paused' ? 1 : simSpeed;
  for (let i = 0; i < reps; i++) {
    if (state !== 'paused') {
      wind.t += dt;
      E.update(dt, i === 0 ? dt * reps : 0);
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
      step(dt);
      if (SW.towStep) SW.towStep(dt);
      SW.ctlTrace.rec(); // (dev: the control trace, src/dev/dev-tools.js)
      if (measureProx() < 0) {
        if (canLand()) land();
        else crash();
      } else if (state === 'flying') {
        updateScore(dt);
        checkGates();
        collectPickups();
        updateXC();
        rumble(dt);
        updateHint();
      }
    }
  }
  const prone = !(state === 'menu' || state === 'ready' || state === 'launch' || landed || S.upright);
  S.pose = lerp(S.pose, prone ? 1 : 0, Math.min(1, dt * 3));
  glider.position.copy(S.pos);
  // At 5x / 10x the turbulence of 5-10 sim steps lands in one frame: show the wing smoothed (visual only).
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
  // ("you should be able to feel the wind slightly on launch on higher and higher wind ... flutter, yaw and tilt ... a
  // little shake like flying at higher speeds to show the pressure of holding the nose down") Visual only, standing and on the run: the wing
  // drawn with a small wander in yaw and bank plus a quick buzz in pitch, growing with the airflow (headwind + run speed). Nothing in the sim changes.
  launchFlutterK =
    state === 'ready' || state === 'launch' ? U.smooth(0.5, 9, Math.max(0, LW.head) + 0.5 * Math.hypot(S.vel.x, S.vel.z)) : 0;
  if (launchFlutterK > 0.001) {
    launchFlutterT += dt;
    const t = launchFlutterT,
      k = launchFlutterK,
      cy = 0.5 + (0.5 * Math.abs(LW.cross)) / Math.max(1, LW.speed);
    _flE.set(
      (0.35 * Math.sin(t * 61) + 0.25 * Math.sin(t * 47 + 1.3) + 0.6 * Math.sin(t * 7.3 + 0.4)) * k * DEG,
      (1.3 * Math.sin(t * 1.7 + 2) + 0.6 * Math.sin(t * 4.1)) * k * cy * DEG,
      (1.8 * Math.sin(t * 2.3) + 0.8 * Math.sin(t * 5.9 + 1) + 0.3 * Math.sin(t * 53 + 0.7)) * k * cy * DEG,
      'YXZ'
    );
    glider.quaternion.multiply(_flQ.setFromEuler(_flE));
  }
  body.rotation.set((1 - S.pose) * 90 * DEG, 0, 0); // (all three: a crash swings the pilot about other axes too, src/render/crash-fx.js)
  body.position.set(input.roll * 0.35 * S.pose, -1.55, -input.pitch * 0.35 * S.pose);
  launchHangPose(); // standing, running and just off launch the pilot hangs plumb (src/sim/launch.js, SOS-3)
  updateFlarePose(dt); // flare nose-up and the landing / whack animations (src/sim/landing.js)
  touchdownEase(dt); // the glider drawn rising to its standing height after touchdown (src/render/glider-model.js)
  if (state === 'replay') hlReplayPose(dt);
  else hlRecord(dt, reps); // the freestyle highlight reel: play it back, or record (src/modes/highlights.js)
  CRASH.step(hlCrashDt(dt)); // a crash: broken tubes, the tumbling wreck and a thrown pilot (src/render/crash-fx.js)
  updateGroundShadow(); // the glider's shadow on the ground: a height cue for the flare (src/render/ground-shadow.js)
  const rivalsOn = xcMode() && !['menu', 'loading', 'analysis'].includes(state); // (the analysis draws its own markers)
  if (rivalsOn && state !== 'paused' && (state !== 'ready' || launchTries || WATCH.dayOn) && !(state === 'crashed' && launchTries))
    rivalT += dt * reps;
  SW.rivals.update(state === 'paused' ? 0 : dt * reps, rivalT, rivalsOn);
  if (state === 'analysis' || state === 'replay') setPilotSelfVisible(true); // (Build 467: the reel and the analysis film you from outside, so the body shows even if you flew in helmet cam)
  if (state === 'analysis') updateAnalysis(dt);
  else if (state === 'replay') droneCamera(dt);
  else if (state === 'watch') watchCamera(Math.min(0.25, dt * reps));
  else updateCamera(Math.min(0.25, dt * (1 + (visFastS - 1) * visFastK))); // the chase camera keeps up at higher sim speeds
  updateStreaks();
  updateSun(); // the sun's shadow box and the sky dome follow the pilot
  if (state !== 'menu' && state !== 'loading') {
    updateGlare(dt);
  } else {
    glare.style.opacity = '0';
  }
  if (state !== 'menu' && state !== 'analysis' && state !== 'replay') updateHUD(dt);
  if (state !== 'menu' && state !== 'loading') {
    updateLaunchUI();
    updateFlareTape();
  }
  updateWatchUI();
  updateAudio(dt);
  updatePilot(t / 1000);
  CRASH.post();
  updateStreamer(t / 1000);
  updateVGUI(t / 1000);
  updateLiftViewer(state === 'paused' ? 0 : dt);
  SW.gfx.render();
  if (state === 'replay') SW.highlights.frame(); // (SAVE REEL: copy the frame into the recording)
  autoQuality(dt);
}

/* ---------- Start-up ---------- */
// Open the menu for the saved site, once its tasks are known (from the built world, or on phones from the site's summary).
function openFirstMenu() {
  if (!modeOK(mode)) {
    mode = 'free';
    store.set('mode', mode);
  }
  drawModes();
  E.setMode(mode);
  resetRun();
  refreshMenu();
  loadingScreen.close();
  startFrames();
}
if (SW.STILL_MENU) {
  // Phones: no world yet. The saved site is only "picked", as after a tap on it in the menu; ensureWorld (src/ui/menus.js) builds it at launch.
  SW.menuWorld = worldKey;
  SW.xc.preview(SW.worlds[worldKey]);
  openFirstMenu();
} else
  SW.milkMap.want(SW.MILK.includes(mode), () => {
    // (a milk run left picked: its own map's data first, milk-map.js)
    E.loadWorld(worldKey);
    openFirstMenu();
  });
SW.game = {
  turb,
  WLEVELS,
  get GL() {
    return GL;
  },
  applyGlider,
  GLIDERS,
  updateHUD,
  updateAudio,
  initAudio,
  S,
  input,
  get state() {
    return state;
  },
  set state(v) {
    state = v;
  },
  step,
  stepLaunch,
  launchTap,
  goUpright,
  skipToFinal,
  LW,
  launchWindGrade,
  updateLaunchWind,
  measureProx,
  checkGates,
  updateScore,
  resetRun,
  get nextGate() {
    return nextGate;
  },
  get hits() {
    return hits;
  },
  crashCause: () => crashCause,
  score,
  collectPickups,
  updateXC,
  canLand,
  land,
  setMode: m => {
    mode = m;
    E.setMode(m);
  },
  get elapsed() {
    return elapsed;
  },
  set elapsed(v) {
    elapsed = v;
  }
};
