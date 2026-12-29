/* Proximity combo scoring, gates, pickups (K-BOOST lives here), crash/finish.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/run-state.js, sim/flight-state.js, input/input-state.js, app/shared.js, audio/audio.js, modes/ghost.js, util/util.js,
     config/gliders.js, render/glider-model.js, modes/xc.js, THREE (three.js r128, loaded from index.html).
   Used by: app/run-state.js, render/camera.js, ui/hud.js, ui/menus.js, ui/scoreboard-ui.js, app/main-loop.js.
*/
'use strict';
const ZONE = 30,
  HOT = 12;
function updateScore(dt) {
  if (xcMode()) return;
  const prox = S.prox;
  if (clearOfLaunch() < 1) {
    score.outT = 0;
    return;
  }
  if (prox < ZONE) {
    const c = 1 - Math.max(0, prox) / ZONE;
    score.combo += 140 * c * c * (S.v / 22) * score.mult * dt;
    if (prox < HOT) score.mult = Math.min(10, score.mult + dt * 0.4);
    score.outT = 0;
  } else if (score.combo > 0) {
    score.outT += dt;
    if (score.outT > 1.6) bankCombo();
  }
}
function bankCombo() {
  if (score.combo < 1) {
    score.mult = 1;
    return;
  }
  score.banked += score.combo;
  showFlash(`+${fmtN(score.combo)}  BANKED`, false);
  beep(660, 0.08, 0.12);
  setTimeout(() => beep(880, 0.12, 0.12), 80);
  score.combo = 0;
  score.mult = 1;
  score.outT = 0;
}
const tmp = new V3();
function checkGates() {
  const list = gates();
  if (!racing() || nextGate >= list.length) return;
  const g = list[nextGate];
  tmp.subVectors(S.pos, g.pos);
  const s = tmp.x * g.dir.x + tmp.z * g.dir.z;
  if (g.prevS < 0 && s >= 0) {
    let ok,
      why = 'MISSED GATE';
    if (g.type === 'ring') ok = Math.sqrt(Math.max(0, tmp.lengthSq() - s * s)) <= g.r;
    else {
      const lateral = Math.abs(tmp.x * g.right.x + tmp.z * g.right.z),
        top = E.groundAt(S.pos.x, S.pos.z) + g.h + 3;
      ok = lateral <= g.halfW && S.pos.y <= top;
      if (lateral <= g.halfW && !ok) why = 'OVER THE GATE';
    }
    const gt = SW.ghost.gateTime(nextGate);
    const delta = gt == null ? '' : `  ${elapsed - gt <= 0 ? '−' : '+'}${Math.abs(elapsed - gt).toFixed(1)} s`;
    SW.ghost.gate(elapsed);
    if (ok) {
      g.state = 'hit';
      hits++;
      score.banked += 200;
      showFlash(`GATE ${nextGate + 1}  +200${delta}`, false);
      beep(880, 0.08, 0.13);
    } else {
      g.state = 'miss';
      penalty += 5;
      showFlash(`${why}  +5 s`, 'bad');
      beep(220, 0.25, 0.15);
      vibrate(80);
    }
    nextGate++;
    if (g.last) finishRun();
  }
  g.prevS = s;
}
function collectPickups() {
  for (const p of E.collect(S.pos)) {
    if (p.type === 'boost') {
      S.v = GL.arcade ? Math.min(S.v + 14, 62) : Math.min(S.v + 5, GL.vne * 1.1);
      showFlash('BOOST', 'trick');
      beep(700, 0.06, 0.12);
      setTimeout(() => beep(1400, 0.2, 0.12), 60);
    } else {
      score.orbs++;
      score.mult = Math.min(10, score.mult + 0.25);
      score.combo += p.value * score.mult;
      score.outT = 0;
      showFlash(`ORB  +${fmtN(p.value * score.mult)}`, 'trick');
      beep(1250, 0.08, 0.12);
      setTimeout(() => beep(1660, 0.1, 0.1), 70);
    }
  }
}
function crash() {
  if (state === 'finished') {
    state = 'landed';
    return;
  }
  state = 'crashed';
  vibrate([60, 40, 160]);
  beep(90, 0.4, 0.3);
  const lost = score.combo;
  score.combo = 0;
  setTimeout(() => showResult('crash', lost), 900);
}
// A gentle touchdown on flattish ground is a landing, not a crash.
function canLand() {
  if (crashCause !== 'ground') return false;
  axes();
  const bank = Math.abs(Math.atan2(-_r.y, _u.y)),
    g0 = E.groundAt(S.pos.x, S.pos.z);
  const slope = (Math.abs(E.groundAt(S.pos.x + 4, S.pos.z) - g0) + Math.abs(E.groundAt(S.pos.x, S.pos.z + 4) - g0)) / 4;
  return S.v < 16 && bank < 30 * DEG && S.vel.y > -5 && _u.y > 0.8 && slope < 0.4;
}
function land() {
  const wasFinished = state === 'finished';
  state = 'landed';
  landed = true;
  bankCombo();
  const g = E.groundAt(S.pos.x, S.pos.z),
    yaw = Math.atan2(-S.vdir.x, -S.vdir.z);
  S.pos.y = g + 2.7;
  S.v = 0;
  S.climb = 0;
  S.q.setFromEuler(new THREE.Euler(8 * DEG, yaw, 0, 'YXZ'));
  showFlash('LANDED', 'trick');
  beep(660, 0.12, 0.12);
  setTimeout(() => beep(990, 0.18, 0.12), 120);
  if (!wasFinished) setTimeout(() => showResult(xcMode() ? 'xc' : racing() ? 'landed' : 'end'), 1500);
}
function recordGhost() {
  if (racing()) SW.ghost.record(elapsed, S);
}
let pickedGhost = null;
function loadGhostForRun() {
  if (!racing()) {
    SW.ghost.use(null);
    return;
  }
  if (pickedGhost && pickedGhost.world === worldKey) SW.ghost.use(pickedGhost.data, pickedGhost.name);
  else {
    let own = null;
    try {
      own = SW.ghost.unpack(JSON.parse(store.get(`ghost2.${worldKey}`)));
    } catch (e) {
      own = null;
    }
    SW.ghost.use(own, 'Your best');
  }
  if (SW.ghost.active) setGhostLabel(SW.ghost.active.name);
}
function updateGhost() {
  const live = state === 'flying' || state === 'launch' || state === 'finished';
  ghostMesh.visible = !!(racing() && SW.ghost.active && live && SW.ghost.pose(elapsed, ghostMesh.position, ghostMesh.quaternion, ghostQ));
}
let startBeep = 0;
function updateXC() {
  if (!xcMode()) return;
  const ev = SW.xc.update(S.pos, elapsed);
  if (ev === 'start') {
    showFlash('RACE ON · GO FOR TP 1', 'trick');
    beep(1320, 0.5, 0.16);
    vibrate([80, 40, 80]);
    return;
  }
  const left = SW.xc.START_T - elapsed;
  if (!SW.xc.started && left < 5.5 && Math.ceil(left) !== startBeep) {
    startBeep = Math.ceil(left);
    beep(660, 0.1, 0.13);
  }
  if (ev === 'tp') {
    showFlash(`TURNPOINT ${SW.xc.next}  ✓`, 'trick');
    beep(880, 0.1, 0.14);
    setTimeout(() => beep(1320, 0.16, 0.14), 100);
    vibrate(60);
  } else if (ev === 'goal') {
    showFlash(`GOAL  ${fmt(elapsed)}`, 'trick');
    beep(880, 0.1, 0.15);
    setTimeout(() => beep(1175, 0.1, 0.15), 110);
    setTimeout(() => beep(1760, 0.3, 0.15), 220);
    vibrate([60, 40, 60]);
  }
}
let rumbleT = 0;
function rumble(dt) {
  rumbleT -= dt;
  if (S.prox < 4 && rumbleT <= 0) {
    vibrate(15 + Math.round((4 - Math.max(0, S.prox)) * 8));
    rumbleT = 0.25;
  }
}
function finishRun() {
  bankCombo();
  state = 'finished';
  setTimeout(() => showResult('finish'), 1400);
}
