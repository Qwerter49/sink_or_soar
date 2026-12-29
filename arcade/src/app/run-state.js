/* Game state machine variable, race/free mode, run bookkeeping, score object, resetRun().
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, util/util.js, input/input-state.js, sim/flight-state.js, sim/wind.js, modes/xc.js, modes/rivals.js,
     render/glider-model.js, THREE (three.js r128, loaded from index.html).
   Used by: input/input-state.js, audio/audio.js, sim/flight.js, sim/tricks.js, sim/collision.js, sim/scoring.js, render/camera.js,
     ui/hud.js, ui/menus.js, ui/scoreboard-ui.js, app/main-loop.js.
*/
'use strict';
let state = 'menu',
  mode = ['free', 'xc'].includes(store.get('mode')) ? store.get('mode') : 'race',
  worldKey = SW.worlds[store.get('world')] ? store.get('world') : 'birg';
let landed = false,
  elapsed = 0,
  penalty = 0,
  nextGate = 0,
  hits = 0,
  countT = 0,
  prevState = 'flying',
  crashCause = '';
const score = { banked: 0, combo: 0, mult: 1, outT: 0, loops: 0, rolls: 0, orbs: 0 };
const gates = () => E.gates;
const racing = () => mode === 'race',
  xcMode = () => mode === 'xc';

function resetRun() {
  camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0;
  const st = E.world.start;
  S.heading.set(st.dx, 0, st.dz).normalize();
  S.gs = 0;
  // Cliff launch where the world has an edge in front of the start (not on a ramp world such as Lookout, which has runLen).
  S.edgeD = st.runLen ? -1 : U.findEdge(E.groundAt, st.x, st.z, S.heading.x, S.heading.z);
  S.launchT = 0;
  const stand = Math.max(0, S.edgeD - 1.2),
    sx = st.x + S.heading.x * stand,
    sz = st.z + S.heading.z * stand;
  S.launchG = E.gridH(sx, sz);
  S.pos.set(sx, S.launchG + 2.7, sz);
  updateWind();
  const yaw = Math.atan2(-S.heading.x, -S.heading.z);
  S.q.setFromEuler(new THREE.Euler(10 * DEG, yaw, 0, 'YXZ'));
  S.vdir.copy(S.heading);
  S.v = 0;
  S.runD = 0;
  S.airT = 0;
  S.vario = 0;
  S.lift = 0;
  S.prevV = 0;
  S.climb = 0;
  S.maxV = 0;
  S.prox = 99;
  S.agl = 0;
  S.loopAcc = 0;
  S.rollAcc = 0;
  S.loopOn = false;
  S.vHold = 0;
  S.vPeak = 0;
  S.warn = 0;
  S.stallT = 0;
  S.pose = 0;
  S.stalled = false;
  S.spin = 0;
  S.spinRec = 0;
  S.spinAcc = 0;
  S.diveT = 0;
  elapsed = 0;
  penalty = 0;
  nextGate = 0;
  hits = 0;
  crashCause = '';
  Object.assign(score, { banked: 0, combo: 0, mult: 1, outT: 0, loops: 0, rolls: 0, orbs: 0 });
  E.resetPickups();
  SW.xc.reset();
  SW.rivals.reset();
  rivalT = 0;
  lastPlace = 0;
  startBeep = 0;
  landed = false;
  gates().forEach(g => {
    g.state = 'todo';
    g.prevS = -1;
  });
  snapCamera();
}
