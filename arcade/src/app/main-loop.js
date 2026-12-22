/* Main loop frame(): the per-frame update order (docs/PHYSICS.md section 1) and the SW.game debug/test handle.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, sim/flight-state.js, app/run-state.js, input/devices.js, sim/wind.js, audio/audio.js, ui/menus.js, ui/hud.js,
     sim/flight.js, sim/collision.js, sim/scoring.js, ui/scoreboard-ui.js, render/glider-model.js, input/input-state.js, modes/rivals.js,
     util/util.js, render/camera.js, render/gfx.js, modes/xc.js, config/gliders.js.
   Used by: nothing calls into it; it starts the frame loop. SW.game is the handle the tests use.
*/
'use strict';
/* ---------- Main loop ---------- */
function updateSun() {
  sun.target.position.copy(S.pos);
  sun.position.copy(S.pos).addScaledVector(SUN_DIR, 800);
  sun.target.updateMatrixWorld();
  skyObj.position.copy(camera.position);
}
let last = performance.now();
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (state === 'loading') return;
  readInput(dt);
  if (state !== 'paused') {
    wind.t += dt;
    E.update(dt);
  }
  if (state === 'countdown') {
    const before = Math.ceil(countT);
    countT -= dt;
    const now = Math.ceil(countT);
    if (now !== before && now > 0) beep(520, 0.1, 0.12);
    $('countN').textContent = Math.max(1, now);
    if (countT <= 0) {
      calibrate();
      state = 'launch';
      count.hidden = true;
      showFlash('GO!', 'trick');
      beep(1040, 0.2, 0.15);
    }
  } else if (state === 'launch') {
    elapsed += dt;
    stepLaunch(dt);
  } else if (state === 'flying' || state === 'finished') {
    if (state === 'flying') elapsed += dt;
    step(dt);
    if (measureProx() < 0) {
      if (canLand()) land();
      else crash();
    } else if (state === 'flying') {
      updateScore(dt);
      checkGates();
      collectPickups();
      updateXC();
      recordGhost();
      rumble(dt);
      updateHint();
    }
  }
  const prone = !(state === 'menu' || state === 'countdown' || state === 'launch' || landed);
  S.pose = lerp(S.pose, prone ? 1 : 0, Math.min(1, dt * 3));
  glider.position.copy(S.pos);
  glider.quaternion.copy(S.q);
  body.rotation.x = (1 - S.pose) * 90 * DEG;
  body.position.set(input.roll * 0.35 * S.pose, -1.55, -input.pitch * 0.35 * S.pose);
  const rivalsOn = xcMode() && !['menu', 'loading'].includes(state);
  if (rivalsOn && state !== 'paused' && state !== 'countdown') rivalT += dt;
  SW.rivals.update(state === 'paused' ? 0 : dt, rivalT, rivalsOn);
  updateGhost();
  updateCamera(dt);
  updateStreaks();
  updateSun();
  if (state !== 'menu' && state !== 'loading') {
    updateGlare(dt);
    updateThermalPip(dt);
  } else {
    glare.style.opacity = '0';
    tpip.hidden = true;
  }
  if (state !== 'menu') updateHUD(dt);
  updateAudio(dt);
  updatePilot(t / 1000);
  SW.gfx.render();
  autoQuality(dt);
}

E.loadWorld(worldKey);
if (mode === 'xc' && !SW.xc.task) {
  mode = 'free';
  store.set('mode', mode);
}
radioGroup($('modes'), modeList(), 'mode', mode, pickMode); // now that the world (and its cross-country task) is loaded
E.setMode(mode);
resetRun();
refreshMenu();
$('loading').hidden = true;
requestAnimationFrame(frame);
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
  recordGhost,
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
