/* Proximity combo scoring, gates, crash/finish.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/run-state.js, sim/flight-state.js, input/input-state.js, app/shared.js, audio/audio.js, sim/tricks.js, config/gliders.js,
     sim/landing.js, modes/xc.js, util/util.js, modes/rivals.js, render/glider-model.js, THREE (three.js r128, loaded from index.html).
   Used by: app/run-state.js, sim/launch.js, sim/free-score.js, modes/freestyle.js, render/camera.js, ui/hud.js, ui/menus.js,
     ui/scoreboard-ui.js, app/main-loop.js.
*/
'use strict';
const ZONE = 30,
  HOT = 12;
function updateScore(dt) {
  if (freestyle()) {
    fsUpdate(dt);
    return;
  } // freestyle: swoops and tricks (src/modes/freestyle.js)
  if (ffOn()) {
    ffUpdate(dt);
    return;
  } // (before the XC check: Lookout cross-country scores this way too)
  if (xcMode()) return; // Lookout free flight: its own scoring, no proximity (src/sim/free-score.js)
  const prox = S.prox;
  if (clearOfLaunch() < 1) {
    score.outT = 0;
    return;
  }
  if (SW.race.timed()) return SW.race.near(dt); // a race for time: flying close takes seconds off (src/modes/race.js)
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
  trickReps = {};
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
    if (ok) {
      g.state = 'hit';
      hits++;
      score.banked += 200;
      showFlash(`GATE ${nextGate + 1}${SW.race.timed() ? '' : '  +200'}${SW.race.gate(nextGate)}`, false);
      beep(880, 0.08, 0.13);
    } else {
      g.state = 'miss';
      penalty += 5;
      showFlash(`${why}  +5 s`, 'bad');
      SW.race.gate(nextGate);
      beep(220, 0.25, 0.15);
      vibrate(80);
    }
    nextGate++;
    if (g.last) finishRun();
  }
  g.prevS = s;
}
/* Hurt in this crash? (in a competition an injury costs 3 days: src/modes/comp.js SW.recoveryOf) Lawn darts that hurt, stall drops,
     trees, the ground and anything solid: yes. A whack (flared late), a belly landing or a blown launch: no, just points. Broken in the air: src/sim/breakup.js
     sets S.injured, as the parachute decides. */
const SAFE_CRASH = [
  'breakup',
  'whack',
  'belly',
  'downtube',
  'launch-pop',
  'launch-nose',
  'launch-wing',
  'launch-tail',
  'launch-trip',
  'launch-dive'
];
const SAFE_OUT = ['ground', 'balloon', 'lawndart']; // ...and in career mode no landing out does
const youInjured = () =>
  S.injured ||
  (state === 'crashed' &&
    S.airT > 0 &&
    !!crashCause &&
    (!SAFE_CRASH.includes(crashCause) || SW.launchTrouble.hurts()) &&
    !(SAFE_OUT.includes(crashCause) && SW.career.landedOut()));
function crash() {
  if (SW.dream.on()) return SW.dream.wake(); // (in the dream you only wake up: scenes/dream-flight.js)
  if (state === 'finished') {
    state = 'landed';
    return;
  }
  S.hitTree = crashCause === 'tree' || (crashCause === 'downtube' && S.hitTree); // (whatever the crash is called in the end: a tree ends a day of daily flying, ui/setup-area.js)
  if (!SW.launchTrouble.blame() && S.missing > 0 && S.airT < 8) crashCause = 'launch-tail'; // it fell off the ramp, whatever it hit then (src/sim/tail-launch.js)
  state = 'crashed';
  if (!SW.breakup.on()) {
    vibrate([60, 40, 160]);
    beep(90, 0.4, 0.3);
  }
  const broke = (S.crashTier = SW.breakup.on() ? SW.breakup.landed() : CRASH.start()); // how hard: broken tubes, a destroyed glider, the pilot thrown (src/render/crash-fx.js); a competition reads S.crashTier
  const whacked = ['whack', 'lawndart', 'launch-nose'].includes(crashCause);
  if (whacked && broke < 3) {
    showWhack('WHACK!');
    vibrate([120, 30, 220]);
  } // nose-first impacts
  if (broke >= 2 && !SW.breakup.soft()) vibrate([200, 40, 300]);
  SW.monkey.fell(); // (src/sim/monkey-bar.js)
  if (ffOn()) ffCrash(crashCause);
  const lost = score.combo;
  score.combo = 0;
  trickReps = {};
  resultAfter(
    'crash',
    SW.race.here() ? 1100 : broke >= 3 ? (SW.breakup.on() ? 4200 : 3600) : broke >= 1 || CRASH.wreck ? 2600 : whacked ? 1800 : 900,
    lost
  ); // (time to see the WHACK! or the wreck)
}
// A gentle touchdown on flattish ground is a landing, not a crash.
function canLand() {
  if (crashCause !== 'ground' || !landArea() || overFinal()) return false; // (no landing on the ridge or in the lake: src/sim/landing.js)
  if (S.dart) return landingOk(); // a lawn dart: never a landing (sets the cause and the injury)
  axes();
  const bank = Math.abs(Math.atan2(-_r.y, _u.y)),
    g0 = E.groundAt(S.pos.x, S.pos.z);
  const slope = (Math.abs(E.groundAt(S.pos.x + 4, S.pos.z) - g0) + Math.abs(E.groundAt(S.pos.x, S.pos.z + 4) - g0)) / 4;
  if (!(bank < 30 * DEG && _u.y > (S.upright ? 0.6 : 0.8) && slope < 0.4)) return false; // (a flare lifts the nose)
  return landingOk(); // upright and flared on time (src/sim/landing.js)
}
/* The result screen, ms after the touchdown or crash. On a cross-country day with other pilots the rest of the day is flown out first (it
     decides your placing), right away and a slice a frame (SW.rivals.flyOut), so the game never freezes. */
const FALL_MS = 9000;
function resultAfter(kind, ms, lost) {
  SW.flightLog.down(kind);
  const t0 = performance.now(),
    /* A wreck that falls down a cliff is watched to the ground first, FALL_MS at most (src/render/crash-fall.js). In a race you want to go again.
         waited: if you have started again meanwhile, there is nothing to show. */
    show = waited => {
      if (waited && state !== 'crashed' && state !== 'paused' && !WATCH.on) return;
      if (kind === 'crash' && CRASH.falling && !SW.race.here() && performance.now() - t0 < FALL_MS) setTimeout(show, 100, true);
      else showResult(kind, lost);
    },
    go = () => setTimeout(show, Math.max(0, ms - (performance.now() - t0)));
  if (ffOn() && xcMode() && SW.xc.task && !SW.xc.solo()) SW.rivals.flyOut(rivalT, go, Math.max(ms, 1500));
  else go(); // (bounded: at most ~1.5 s, or the animation's own time)
}
const LAND_FLASH = { perfect: 'PERFECT FLARE!', runout: 'RAN IT OUT', wheels: 'ROLLED IN', flop: 'BELLY FLOP!', loop: 'GROUND LOOP!' };
function land() {
  if (SW.dream.on()) return SW.dream.wake();
  const wasFinished = state === 'finished';
  state = 'landed';
  landed = true;
  bankCombo();
  const g = E.groundAt(S.pos.x, S.pos.z),
    yaw = Math.atan2(-S.vdir.x, -S.vdir.z),
    kind = S.landKind || 'firm',
    hl = Math.hypot(S.vdir.x, S.vdir.z) || 1;
  if (ffOn()) ffLand(kind);
  hlMark('land', kind, 0); // (the highlight reel ends on a good landing: src/modes/highlights.js)
  S.landAnim = { kind, t: 0, v: kind === 'runout' ? S.v * 0.55 : 0, dx: S.vdir.x / hl, dz: S.vdir.z / hl }; // (animated in updateFlarePose, src/sim/landing.js)
  S.pos.y = g + 2.7;
  S.v = 0;
  S.climb = 0;
  S.q.setFromEuler(new THREE.Euler(8 * DEG, yaw, 0, 'YXZ'));
  showFlash(LAND_FLASH[kind] || 'LANDED', kind === 'flop' || kind === 'loop' ? 'bad' : 'trick');
  beep(660, 0.12, 0.12);
  setTimeout(() => beep(990, 0.18, 0.12), 120);
  if (!wasFinished) resultAfter(xcMode() ? 'xc' : racing() ? 'landed' : 'end', 450);
}
let startBeep = 0;
function updateXC() {
  if (!onTask()) return;
  const ev = SW.xc.update(S.pos, elapsed);
  if (SW.wingman.on() || SW.wingman.solo()) {
    // the start is open from the ramp, and there is no race (src/modes/wingman.js)
    if (ev !== 'tp' && ev !== 'goal') return;
    ffTurnpoint(ev === 'goal');
    showFlash(`${ev === 'goal' ? 'GOAL' : `TURNPOINT ${SW.xc.next}`}${SW.wingman.on() ? `  +${SW.wingman.turnpoint()}` : ''}`, 'trick');
    beep(880, 0.1, 0.14);
    setTimeout(() => beep(ev === 'goal' ? 1760 : 1320, 0.2, 0.14), 100);
    vibrate(60);
    return;
  }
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
    showFlash(ffOn() ? `TURNPOINT ${SW.xc.next}  +${fmtN(ffTurnpoint(false))}` : `TURNPOINT ${SW.xc.next}  ✓`, 'trick');
    beep(880, 0.1, 0.14);
    setTimeout(() => beep(1320, 0.16, 0.14), 100);
    vibrate(60);
  } else if (ev === 'goal') {
    showFlash(ffOn() ? `GOAL  +${fmtN(ffTurnpoint(true))}` : `GOAL  ${fmt(elapsed)}`, 'trick');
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
