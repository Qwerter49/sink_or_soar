/* THE FLIGHT MODEL: stepLaunch() (ramp run) and step(dt) (one flight step). See docs/PHYSICS.md section 2.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, sim/flight-state.js, app/run-state.js, input/devices.js, input/input-state.js, audio/audio.js, config/gliders.js,
     ui/settings.js, sim/wind.js, sim/coring.js, sim/ground-effect.js, sim/swoop-assist.js, THREE (three.js r128, loaded from index.html).
   Used by: modes/rivals.js, app/run-state.js, app/main-loop.js.
*/
'use strict';
const WO_SINK = { falcon: 11, sport: 6.5, rx: 5.8, t3: 5.8 }; // m/s: extra sink in a wingover (updateSpeed): raise it to lose more height
/* Cliff launch (LEAN_* and DIVE_*): the pilot stands on the very edge, leans the glider forward, takes two steps and dives off nose-down.
   The dive builds speed fast; then the glider flies out of it on its own. */
const PP_T = 1.0,
  PP_DEG = 30 * DEG,
  PP_RATE = 1.0; // push out, then pull in: memory s, extra dive, extra nose-down rate (noseTarget)
const LEAN_T = 0.55,
  LEAN_STEP = 2.2,
  DIVE_PITCH = 45 * DEG,
  DIVE_SPEED = 13,
  DIVE_HOLD = 1.4;
const headYaw = () => Math.atan2(-S.heading.x, -S.heading.z);
// Turn the glider to pitch, yaw and roll (rad; nose up +, right wing down -).
const setAttitude = (pitch, yaw, roll) => S.q.setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
// Take the bar's position now as neutral (src/sim/school-ferry.js, on arriving).
function centreBar() {
  calibrate();
  touch.x0 = touch.x;
  touch.y0 = touch.y;
  input.roll = 0;
  input.pitch = 0;
}
// The feet leave the ground: hand over from the launch to the flight. The bar stays as it is held.
function takeOff() {
  state = 'flying';
  S.airT = 0;
  S.vario = 0;
  S.upright = true;
}
function stepLaunch(dt) {
  if (SW.launchTrouble.owns()) {
    if (SW.launchTrouble.step(dt)) crash(); // (a wingtip has caught: src/sim/launch-trouble.js)
    return;
  }
  if (S.edgeD < 0) {
    runLaunch(dt);
    return;
  }
  S.launchT += dt;
  const k = clamp(S.launchT / LEAN_T, 0, 1),
    yaw = headYaw();
  // Lean and step until the ground has fallen away under the pilot (or 3 s, whichever first).
  const over = E.groundAt(S.pos.x, S.pos.z) < S.launchG - 3;
  if ((k < 1 || !over) && S.launchT < 3) {
    S.v = LEAN_STEP / LEAN_T;
    S.pos.addScaledVector(S.heading, S.v * dt);
    S.pos.y = Math.max(E.groundAt(S.pos.x, S.pos.z), S.launchG - 0.3 * k) + 2.7;
    if (!launchControl(dt, 2 * S.v)) return; // launch wind on the wing (src/sim/launch.js); the step off loads the wing like a run
    setAttitude(lerp(standAtt(), -25, k * k) * DEG, yaw, -S.lB * DEG);
    S.agl = 0;
    return;
  }
  takeOff();
  setAttitude(-DIVE_PITCH, yaw, 0);
  S.vdir.copy(S.heading).multiplyScalar(Math.cos(DIVE_PITCH)).setY(-Math.sin(DIVE_PITCH)).normalize();
  S.v = DIVE_SPEED;
  S.prevV = S.v;
  S.diveT = DIVE_HOLD;
  if (SW.launchTrouble.leave()) return;
  showFlash('CLIFF DIVE!', 'trick');
  beep(1040, 0.2, 0.14);
  vibrate(50);
}
/* Launch dive depth off the ramp, deg nose down: launchDiveDeg(wk, ldK), wk = launchWK() (0 calm .. 1 very strong), ldK = the glider's
   GL.ldK. Pulling in adds LD_P x ldK x lerp(1, 0.45, wk) degrees (launchPitch).
   - High and Very strong wind (wk >= LD_FULL_WK): LD_G x ldK x lerp(1, 0.45, wk), at least 7 + 6 wk. The wing lifts off slow and noses
     over to keep its speed.
   - Lighter wind: eased from that toward LD_CALM x ldK in calm air, so a calm launch leaves with the nose close to the horizon. LD_CALM is
     about the shallowest dive that keeps flying speed with the bar neutral; below ~5 deg the Falcon slows toward the stall.
   The other pilots use the same function (src/modes/rivals.js launchDive). */
let LD_G = 26,
  LD_P = 48;
const LD_CALM = 8, // deg x ldK: the dive in calm air
  LD_FULL_WK = 0.8; // launchWK() at and above which the dive is the strong-wind one (High wind)
function launchDiveDeg(wk, ldK) {
  const strong = k => Math.max(7 + 6 * k, LD_G * ldK * lerp(1, 0.45, k));
  return wk >= LD_FULL_WK ? strong(wk) : lerp(LD_CALM * ldK, strong(LD_FULL_WK), wk / LD_FULL_WK);
}
/* The glider's pitch on the ramp (deg, nose down < 0). Two angles:
   - runAtt: running toward the lip. Nose down, more so in a stronger wind; the player's nose control (S.lA) adds to it. This is the angle
     the wing leaves the ramp at (with the last few metres easing toward the ramp's path), so it sets everything after take-off.
   - standAtt: standing at the start, before the run. In calm air a pilot holds the wing about level, the nose just above the horizon;
     in a strong wind the nose is held down into the wind. STAND.calm is the calm angle; from launchWK() = STAND.fullWK (High wind) up it
     is the same as runAtt, and Weak / Medium blend between the two.
   On the run the pitch eases from standAtt to runAtt, finished STAND.lipM metres before the end of the ramp: the wing can lift off from 6 m
   before the end where the ground drops away (runLaunch, 'steep'). Where there is no ramp, the blend takes STAND.runM metres.
   Change STAND.calm to hold the wing higher or lower on a calm day. */
const STAND = {
  calm: 3, // deg: standing pitch in calm air (+ = nose up)
  fullWK: 0.8, // launchWK() at and above which standing = running (High wind and up)
  runM: 6, // metres of run over which the nose comes down, where there is no ramp
  lipM: 6 // the blend is done this many metres before the end of the ramp (at least 1 m into the run)
};
const runPitch = wk => -14 - 5 * wk; // the running angle for a launch wind of wk (0 calm .. 1 very strong), before the player's input
const standPitch = wk => (wk >= STAND.fullWK ? runPitch(wk) : lerp(STAND.calm, runPitch(STAND.fullWK), wk / STAND.fullWK));
// The pitch runD metres into a run of runLen metres (no ramp: runLen 0): standing at the start, running by STAND.lipM before the end.
// The other pilots use it too (src/modes/rivals.js pose).
// wkStand: the wind that the standing angle goes by, if it is another one (src/sim/launch-stance.js: the day's wind, without the gusts).
function rampPitch(runD, runLen, wk, wkStand = wk) {
  const end = runLen ? Math.max(1, runLen - STAND.lipM) : STAND.runM;
  return lerp(standPitch(wkStand), runPitch(wk), U.smooth(0, end, runD));
}
const standWK = () => SW.launchStance.steadyWK();
const runAtt = () => runPitch(launchWK()) + 0.7 * S.lA;
const standAtt = () => standPitch(standWK()) + 0.7 * S.lA;
// Standing at the start ('ready'): the wing follows the standing angle as the launch wind changes (eased over about half a second).
function holdStance(dt) {
  SW.launchStance.hold(dt);
  const f = _stF.set(0, 0, -1).applyQuaternion(S.q),
    now = Math.asin(clamp(f.y, -1, 1)) / DEG,
    to = now + (standAtt() - now) * Math.min(1, dt * 4);
  setAttitude(to * DEG, headYaw(), -S.lB * DEG);
}
const _stF = new THREE.Vector3();
// The player's pitch so far along the run (runD metres), with their nose input.
const rampAtt = runD => rampPitch(runD, E.world.start.runLen, launchWK(), standWK()) + 0.7 * S.lA;
function runLaunch(dt) {
  if (staysUpright() || SW.launchTrouble.slope()) {
    SW.hillFlight.run(dt); // (the training hills' own run, and that of other launches on a grass slope)
    return;
  }
  S.v = Math.min(RUN_SPEED, S.v + RUN_ACCEL * dt);
  S.pos.addScaledVector(S.heading, S.v * dt);
  S.gs = S.v;
  const g = E.groundAt(S.pos.x, S.pos.z),
    rl = E.world.start.runLen;
  S.runD = (S.runD || 0) + S.v * dt;
  if (!launchControl(dt, S.v)) return; // launch wind on the wing: hold the nose level and the wings flat (src/sim/launch.js)
  // Running down the ramp the pilot drops 5 m/s, 13 m/s over the rounded lip. The wing lifts off as soon as the ground falls away faster than
  // the ramp (the lip) and it has flying speed, along the path it was really on; the launch dive eases it from there (S.ldG0 -> S.ldG).
  const gA = E.groundAt(S.pos.x + S.heading.x * 0.6, S.pos.z + S.heading.z * 0.6),
    tail = SW.day.on ? Math.max(0, -LW.head) : 0, // m/s: wind from behind, on some mornings of a Full day. The wing has that much less air over it
    steep = rl && S.runD > rl - 6 && (g - gA) / 0.6 > 0.5 && S.v + Math.max(0, LW.head || 0) - tail > V_STALL * 1.3;
  if (rl ? S.runD >= rl || steep : g < S.launchG - 3) {
    takeOff();
    S.proneWait = false;
    // Off the ramp in a dive: every launch leaves nose down, more so the stronger the wind (S.lwK); the dive holds for a
    // moment (S.ldT, deeper with pull-in) until you push out, and in a strong wind the push-out then climbs fast (step()).
    const wk = (S.lwK = launchWK()),
      dv = (2 + 2 * wk) * DEG;
    // It leaves with the attitude it was run at, the path only just starting down; the nose then flies down into the dive over about half
    // a second (launchPitch). This frame still moves down as the last run frame did, so there is no hitch.
    S.pos.y = Math.max(g + 2.7 - SW.launchTrouble.stoop(), S.pos.y + (S.runVy || 0) * dt);
    const pa = clamp(Math.atan2(Math.max(0, -(S.runVy || 0)), S.v), dv, 24 * DEG); // the path it was on, running down the ramp
    setAttitude((S.runAtt != null ? S.runAtt : runAtt()) * DEG, headYaw(), -0.6 * S.lB * DEG);
    S.v = Math.max(Math.hypot(S.v, S.runVy || 0), V_STALL * 1.25) - tail;
    S.v -= SW.launchStance.slowed(); // (a nose held too high on the run)
    S.prevV = S.v;
    S.vdir.copy(S.heading).multiplyScalar(Math.cos(pa)).setY(-Math.sin(pa)).normalize();
    S.ldK = (GL.ldK || 1) * lerp(1, 0.45, wk);
    S.ldT = S.ldT0 = 3.4 + 0.8 * wk;
    S.ldG = launchDiveDeg(wk, GL.ldK || 1) * DEG;
    // (strong wind: it leaves slow, so it noses over sooner to keep its speed)
    S.ldG0 = Math.max(pa, dv + (2 + 7 * wk) * DEG);
    if (SW.tailLaunch.leave(tail)) {
      // too little air over the wing: it falls off the ramp instead (src/sim/tail-launch.js)
      showFlash('NOT ENOUGH AIR!', 'bad');
      beep(300, 0.3, 0.12);
      return;
    }
    if (SW.launchTrouble.leave()) return; // the nose or a wing got away on the run (src/sim/launch-trouble.js)
    showFlash('AIRBORNE', 'trick');
    beep(1040, 0.2, 0.14);
  } else {
    const y0 = S.pos.y;
    S.launchG = Math.max(S.launchG, g);
    S.pos.y = g + 2.7 - SW.launchTrouble.stoop();
    S.agl = 0;
    S.runVy = dt > 0 && S.runD > S.v * dt * 1.5 ? (S.pos.y - y0) / dt : 0;
    // Over the last few metres the nose comes down toward the path running down the ramp, so the wing leaves flying (not nose-high).
    const ra = rl
      ? lerp(
          rampAtt(S.runD),
          Math.min(runAtt(), -Math.atan2(Math.max(0, -S.runVy), Math.max(S.v, 1)) / DEG + 5),
          U.smooth(rl - 4, rl - 0.5, S.runD)
        )
      : rampAtt(S.runD);
    S.runAtt = S.runAtt == null ? ra : S.runAtt + (ra - S.runAtt) * Math.min(1, dt * 8);
    setAttitude(S.runAtt * DEG, headYaw(), -S.lB * DEG);
  }
}
let rr_buf = 0,
  warnT = 0;
const PITCH_DAMP = 0.9; // s: how strongly the nose leans against the speed's rate of change with the bar near neutral (see step())
// Recovery dive after a long deep push-out or a stall: held for t seconds -> a dive of 1-2.8 s that asks for 25-45 deg nose down
// (pulling in during it: up to 65 deg) and gets at most the glider's dive limit (limitDive). It ends early once the speed is back past Va: the glider then settles back to trim.
function pushDive(t) {
  const k = clamp((t - 1.2) / 3, 0.15, 1);
  S.pdK = Math.max(S.pdT > 0 ? S.pdK || 0 : 0, k);
  S.pdT = S.pdT0 = Math.max(S.pdT || 0, 1 + 1.8 * k);
  S.pushT = 0;
}
/* ---------- One flight step ----------
   step(dt) moves the glider on by dt seconds. It is a list of named stages, run in this order every step (docs/PHYSICS.md section 2):
     1. updateStall       light stall, full stall, stall recovery
     2. startSpinIfHeld   a stall held banked and pulled up becomes a flat spin (then stepSpin flies the step instead)
     3. readControls      the bar after it is softened for the situation (just off launch, upright, near the stall, loops)
     4. wingover          src/sim/wingover.js: a wingover flies the glider itself while it is on
     5. rollRate          the bank the bar asks for and how fast the wing rolls toward it (also slip and barrel rolls); src/sim/vg-twitch.js makes
                          it twitchy at full VG in a dive, and src/sim/settle.js calms a twitchy glider here and in 7
     6. holdPushOut       a long deep push-out, released, turns into a recovery dive
     7. pitchRate         how fast the nose moves: the bar asks for a speed and the nose finds the angle (also stall, loop, flare)
     8. launchPitch       the dive off the ramp or cliff and the zoom after a strong-wind launch
     9. wingBuffet        the shudder near the stall and in a slipping turn; then limitDive: never steeper than the glider's dive limit
    10. rotateGlider      turn the attitude by the roll and pitch rates, and turn the heading with the bank
    11. updateSpeed       gravity along the path minus drag from the glider's polar
    12. updateVertical    rising air, stall and mush sink, the flare's balloon and parachute, the slipping turn's slide
    13. moveGlider        move with the air, keep the feet off the ramp just after launch, vario, tricks
   Each stage reads and writes the flight state S. The values one stage hands to the next are passed as arguments.
   bank and gam (flight-path angle, nose up positive) are in radians; dt in seconds. */
function step(dt) {
  if (WOA.on && state === 'flying' && !GL.tame && !staysUpright()) woAutopilot(); // dev: the AUTO WO button flies the bar (src/sim/wingover.js)
  axes();
  const bank = Math.atan2(-_r.y, _u.y),
    gam = Math.asin(clamp(_f.y, -1, 1));
  const fastSim = typeof simSpeed !== 'undefined' && simSpeed > 1; // 2x, 5x or 10x: several steps run per frame
  updateStall(dt, bank, gam, fastSim);
  startSpinIfHeld(bank);
  if (S.spin) {
    stepSpin(dt);
    return;
  }
  const c = readControls(dt);
  turbulence();
  nearGround(dt); // wind gradient and ground effect (src/sim/ground-effect.js)
  const settled = SW.settle.step(dt, bank, gam); // a twitchy glider, calmed with a small push out (src/sim/settle.js)
  const woOn = wingover(dt, c.r, c.p, bank, gam); // a wingover flies the glider itself (src/sim/wingover.js)
  thermalFallout(dt, woOn); // circling out of a thermal: a rough patch and a short dive (src/sim/wind.js)
  const roll = rollRate(dt, c, bank, gam, fastSim, woOn),
    rr = SW.settle.rollRate(SW.vgTwitch.rollRate(dt, roll.rr, bank, woOn), c.r, bank), // (full VG in a dive: src/sim/vg-twitch.js)
    slip = roll.slip * (1 - settled);
  // The wingover already dives out of the climb. Don't queue a second recovery dive on release.
  if (woOn) S.pushT = 0;
  else holdPushOut(dt, c, fastSim);
  const fl = (S.fl = !S.upright ? 0 : staysUpright() ? SW.hillFlight.build(flareAmount(input.pitch), dt) : flareAmount(input.pitch)); // flaring: upright, low and pushed out hard (src/sim/landing.js)
  let pr = SW.settle.pitchRate(pitchRate(dt, c, bank, gam, fastSim, fl) - slipNoseDrop(slip), gam);
  pr = launchPitch(dt, pr, c.p, gam);
  pr = SW.snapPush.pitchRate(dt, pr, c.p, gam); // the bar thrown right out, and pulled in after it (src/sim/snap-push.js)
  pr = wingBuffet(pr, slip, woOn, settled);
  if (!S.stalled && !c.looping) pr = limitDive(pr, gam);
  pr = roundOut(pr, gam, fl, woOn); // low, with speed: level off and float
  if (GL.tame) pr = limitClimb(pr, gam);
  if (woOn) pr = 0;
  else rotateGlider(dt, pr, rr, slip);
  SW.swoopAssist.step(dt, woOn); // fast and about to clip something: skim it (src/sim/swoop-assist.js)
  updateSpeed(dt, pr, fl, woOn);
  updateVertical(dt, c.mush, slip, fl, woOn);
  moveGlider(dt, pr, woOn ? 0 : rr, woOn);
}
/* 1. Stall: too slow, or too slow for the attitude (steep nose-up, or over the top / upside down): the wing stalls. */
// Stall numbers. Speeds are fractions of the glider's stall speed (GL.vStall, m/s).
const FULL_STALL_K = 0.88, // the light stall (mushing, no STALL warning) spans vStall x 0.88 .. vStall; below it the wing fully stalls
  LIGHT_STALL_MAX_S = 2, // s: hanging in a light stall longer than this becomes a full stall
  SWOOP_MIN_S = 0.3, // s: a light stall at least this long, flown out of, becomes a swoop dive (pushDive)
  ATTITUDE_STALL_K = 1.45, // below vStall x 1.45, too much bank or too steep a climb stalls the wing as well...
  LOOP_STALL_K = 1.1, // ...(in a loop the wing is hardly loaded over the top: x 1.1)...
  ATTITUDE_STALL_BANK = 105 * DEG, // ...more bank than this (past vertical)...
  ATTITUDE_STALL_CLIMB = 58 * DEG, // ...or a climb steeper than this
  RECOVER_NOSE_DOWN = -10 * DEG, // a full stall recovers once the speed is back over V_RECOVER with the nose at least this far down...
  RECOVER_WAIT_S = 2.4, // ...and after at least this long (GL.stallTime where a glider has its own; raise it for longer, sloppier stalls)
  STALLED_BANK = 12 * DEG, // the most bank the bar still holds in a full stall: the wing levels itself to that (stalledRoll)
  STALLED_LEVEL_GAIN = 2.5, // per s: how fast it chases that bank...
  STALLED_LEVEL_MOST = 0.9, // rad/s: ...and the most it rolls doing so...
  STALLED_LEVEL_MOST_EASY = 1.4, // ...on a glider that does not spin (GL.noSpin)
  STALLED_TURN = 0.2; // share of the turn left in a full stall. At 1 a steep wing goes round faster than its path can follow, and never gets its speed back
// A full stall in the air. Not one low in a flare or the lawn dart after it, nor just off the ramp, where a badly held launch has to go wrong:
// those fall their own way.
const OFF_RAMP_S = 8, // s after a launch that a stall still counts as part of it
  stalledInAir = () => S.stalled && !(S.fl > 0) && !(S.flareSt > 0) && !S.dart && !S.missing && !(S.ldT0 && S.airT < OFF_RAMP_S);
// How fast a stalled wing rolls (rad/s, + = right): back to level from any bank, whatever its airspeed, so that the nose can drop straight.
function stalledRoll(r, bank, gam) {
  const most = GL.noSpin ? STALLED_LEVEL_MOST_EASY : STALLED_LEVEL_MOST;
  return clamp((r * STALLED_BANK - bank) * STALLED_LEVEL_GAIN, -most, most) * Math.cos(gam) + turb.roll; // (nose straight up or down there is no bank to level)
}
const attitudeStall = () => V_STALL * (S.loopOn ? LOOP_STALL_K : ATTITUDE_STALL_K); // m/s
function updateStall(dt, bank, gam, fastSim) {
  // Just under the stall speed the wing only goes light, mushes and lets the nose drop (S.lightSt, no STALL); the full stall comes 12%
  // further down, or after 2 s of hanging in a light stall. (Upright, flaring and on the monkey bar there is the single stall. At 2x sim speed a
  // wingover keeps the light-stall margin over the top, as at 1x; normal flight at 2x has none.)
  const vSt = WO.on ? WO.vStall : V_STALL,
    soft = !S.upright && !SW.monkey.on() && (!fastSim || (WO.on && simSpeed === 2)),
    lightNow = soft && !GL.tame && !S.stalled && S.v < vSt && S.v >= vSt * FULL_STALL_K;
  // A light stall is a swoop tool: you keep control, the nose drops hard, and once the wing flies again it carries on
  // into a steep dive (pushDive). S.lightStall = in one now (read by the freestyle scoring); S.swoopDive = the dive it led to.
  const lsWas = S.lightSt || 0;
  S.lightSt = lightNow ? lsWas + dt : 0;
  S.lightStall = S.lightSt > 0;
  if (!lightNow && lsWas > SWOOP_MIN_S && !S.stalled && !(S.v < vSt * FULL_STALL_K)) {
    pushDive(1.8 + 1.5 * lsWas);
    S.swoopDive = true;
  }
  if (S.swoopDive && !(S.pdT > 0)) S.swoopDive = false;
  // A tame glider (the Alpha) has no full stall, except in a flare just over the ground: pushed all the way out it mushes with its wings level.
  const mayStall = !(GL.tame || staysUpright()) || (flareAmount(input.pitch) > 0 && S.agl <= dartAGL());
  if (S.stalled && !mayStall) S.stalled = false;
  if (
    mayStall &&
    ((soft ? S.v < vSt * FULL_STALL_K || S.lightSt > LIGHT_STALL_MAX_S : S.v < vSt) ||
      (S.v < attitudeStall() && (Math.abs(bank) > ATTITUDE_STALL_BANK || gam > ATTITUDE_STALL_CLIMB) && !WO.on)) &&
    !S.stalled
  ) {
    S.stalled = true;
    S.stallT = 0;
    if (!quietWarn()) {
      showFlash('STALL', 'bad');
      beep(300, 0.3, 0.12);
    }
  } // (a flare stalls the wing at touchdown: no warning)
  if (S.stalled) S.stallT = (S.stallT || 0) + dt;
  if (
    S.stalled &&
    S.v > V_RECOVER &&
    gam < RECOVER_NOSE_DOWN &&
    S.stallT > (S.stallWait || (stalledInAir() && GL.stallTime) || RECOVER_WAIT_S)
  ) {
    S.stalled = false;
    pushDive(S.stallWait ? S.stallT : 1.5 + S.stallT);
    S.stallWait = 0;
  } // a real stall: the nose drops and the wing mushes for a couple of seconds before it flies again
}
/* 2. Flat spin entry: stalled while banked, still holding the turn hard and pushing out. */
function startSpinIfHeld(bank) {
  if (S.stalled && !S.spin && !GL.noSpin && Math.abs(bank) > SPIN_BANK && input.roll * Math.sign(bank) > 0.65 && input.pitch < -0.35) {
    S.spin = Math.sign(bank);
    S.spinRec = 0;
    S.spinAcc = 0;
    showFlash('FLAT SPIN · CENTRE + PULL IN TO RECOVER', 'bad');
    beep(180, 0.5, 0.14);
    vibrate([80, 40, 80]);
  }
}
// Control feel numbers (0..1 scale factors unless marked).
const UPRIGHT_ROLL_BOOST = 0.6, // upright after launch the roll is up to 1.6x stronger (never on final: onLanding)
  FINAL_BANK_SLOW = 8 * DEG, // on final, prone or upright: the most bank the bar gets near the stall...
  FINAL_BANK_FAST = 30 * DEG, // ...and from 1.3 x trim speed up (prone, the limit then opens up to the full bank by 1.7 x trim)
  FINAL_ROLL_MOST = 0.3, // on final near trim or slower, rolling into a bank gets at most this share of the roll rate (levelling keeps it all)
  UPRIGHT_PITCH_CUT = 0.45, // ...and the bar's pitch is 45% weaker (the flare reads the bar directly)
  LAUNCH_SETTLE_S = 3.5, // s after take-off before small roll inputs work fully (the pilot is still getting into the harness)
  STALLED_ROLL = 0.4, // roll input left while stalled in a flare or just off the ramp (in the air: stalledRoll)
  MUSH_RATE_CUT = 0.6; // at the edge of the stall the roll and pitch rates drop by up to 60% (ma = 1 - 0.6 x mush)
/* Loops, on a glider with GL.canLoop (the RX): dive to GL.vFast x GL.loopV, then push out straight ahead and hold it. A dive arms one, so
   pushing out of a fast glide stays a plain pull-up; at close to top speed (LOOP.top) the speed alone does. The faster, the easier: at top speed
   less push is enough, more roll and bank are let through, and it finishes by itself sooner (the pairs below). The dive counts for LOOP.due seconds more, because the bar takes a while to come out (on the
   keys most of a second) and the climb has begun by then. Until the wing is past vertical, letting the bar in or rolling hard ends the loop; from
   there it comes round by itself. */
const LOOP = {
  dive: 14 * DEG, // nose at least this far down: a dive
  due: 2.5, // s
  top: 0.93, // x GL.vMax: from this speed up no dive is needed
  easy: [1, 1.12], // x GL.vFast: from the first to the second number of a pair, between these speeds
  push: [0.55, 0.4], // the bar this far out starts it...
  pushKeys: [0.4, 0.3], // ...or this far on the keys, which are still on their way to full
  hold: 0.12, // s: ...for this long
  least: 0.72, // x GL.vFast: too slow by now to get over the top
  bank: [25 * DEG, 40 * DEG], // banked more than this, a push is a wingover
  roll: [0.4, 0.6], // and so is one with more roll than this...
  rollKeys: 0.1, // ...on the keys, any
  wide: 1.02, // x GL.vFast: started slower than this, the loop is flown tighter, so that the speed lasts over the top
  slowest: 0.8, // the least share of GL.loopRate left when slow
  over: [80 * DEG, 50 * DEG] // of the loop flown: from here on it finishes by itself
};
function loopEntry(dt, r, p) {
  axes();
  const gam = Math.asin(clamp(_f.y, -1, 1));
  if (S.loopOn) {
    const over = S.loopAcc > S.loopOver;
    if (S.stalled || (!over && (p > -0.25 || Math.abs(r) > 0.6 || S.v < GL.vFast * 0.4))) S.loopOn = false;
    return;
  }
  const easy = U.smooth(GL.vFast * LOOP.easy[0], GL.vFast * LOOP.easy[1], S.v),
    at = pair => lerp(...pair, easy);
  S.loopDue = (gam < -LOOP.dive && S.v > GL.vFast * GL.loopV) || S.v > GL.vMax * LOOP.top ? LOOP.due : Math.max(0, (S.loopDue || 0) - dt);
  S.loopPush = p < -at(input.kb ? LOOP.pushKeys : LOOP.push) ? (S.loopPush || 0) + dt : 0;
  if (
    S.loopDue > 0 &&
    S.loopPush > LOOP.hold &&
    Math.max(Math.abs(r), Math.abs(input.asksR || 0)) < (input.kb ? LOOP.rollKeys : at(LOOP.roll)) && // (a stick held over: its bar is still on the way)
    Math.abs(Math.atan2(-_r.y, _u.y)) < at(LOOP.bank) &&
    S.v > GL.vFast * LOOP.least &&
    simSpeed <= 2 && // (faster than that a push out lasts too long to mean one)
    !WO.on &&
    !S.stalled &&
    !S.upright &&
    !SW.autopilot.on()
  )
    Object.assign(S, {
      loopOn: true,
      loopDue: 0,
      loopAcc: Math.max(0, gam),
      loopOver: at(LOOP.over),
      loopTight: clamp(Math.pow((GL.vFast * LOOP.wide) / S.v, 1.5), 1, 1.45)
    }); // (the climb so far is part of the loop)
}
/* 3. The bar, softened for the situation. Returns what the later stages need:
     r, p   roll and pitch input after softening (-1 .. 1; p > 0 = pulled in)
     ug     roll authority, 1 prone or on final .. 1.6 upright after launch (the body hangs low and swings the bar further)
     mush   0 flying cleanly .. 1 at the edge of the stall; ma = 1 - 0.6 x mush scales the roll and pitch rates down near the stall
     looping, gb (the glide angle at this speed, deg) */
function readControls(dt) {
  S.airT = (S.airT || 0) + dt;
  S.upK = lerp(S.upK || 0, S.upright ? 1 : 0, Math.min(1, dt * 3));
  S.rollBoostK = lerp(S.rollBoostK || 0, S.upright && !onLanding() && !staysUpright() ? 1 : 0, Math.min(1, dt * 3));
  const ug = 1 + UPRIGHT_ROLL_BOOST * S.rollBoostK;
  // just off launch the pilot is still getting into the harness: small roll inputs do almost nothing, only a firm one turns along the
  // ridge; full control over ~3.5 s
  const lH =
    state === 'flying' && S.ldT0 && S.airT < LAUNCH_SETTLE_S
      ? lerp(0.7 * Math.abs(input.roll), 1, U.smooth(0.3, LAUNCH_SETTLE_S, S.airT))
      : 1;
  const r = clamp((S.stalled && !stalledInAir() ? input.roll * STALLED_ROLL : input.roll) * lH, -1, 1),
    // (at the training hills a pull-in is lighter than a push-out)
    p =
      input.pitch *
      (1 - UPRIGHT_PITCH_CUT * S.upK * (input.pitch > 0 && staysUpright() ? 0.5 : 1)) *
      (input.pitch > 0 ? SW.launchStance.eased() : 1);
  if (GL.canLoop) loopEntry(dt, r, p);
  const mush = S.stalled ? 0 : S.lightSt > 0 ? 1 : U.smooth(V_STALL * (GL.mushHi || 1.5), V_STALL * 1.08, S.v),
    ma = 1 - MUSH_RATE_CUT * mush; // near the stall the wing goes mushy: slow to respond, sinking
  S.hardR = Math.abs(r) > HARD ? (S.hardR || 0) + dt : 0;
  S.hardP = p < -HARD ? (S.hardP || 0) + dt : 0; // how long the control has been held at its limit
  const looping = !!S.loopOn;
  // gb: the glide angle the nose holds at trim, deg
  const gb = Math.asin(clamp(polarSink(Math.max(S.v, 5)) / Math.max(S.v, 5), 0, 0.9)) / DEG;
  S.warn =
    state === 'flying' && !S.stalled && S.airT > 3
      ? clamp((V_STALL * (GL.warnHi || 1.3) - S.v) / (V_STALL * ((GL.warnHi || 1.3) - 1)), 0, 1)
      : 0; // approaching the stall: HUD warning, beeps and a wing buffet
  return { r, p, ug, mush, ma, looping, gb };
}
/* Roll authority by airspeed: how much of the glider's roll rate the bar gets at speed v (m/s), as a share 0 .. 1. The three numbers are each
   glider's own (src/config/gliders.js):
     from GL.rollFullV x trim up     all of it
     at trim                         GL.rollTrim: the wing answers slowly, and a turn is started with a little speed first
     GL.rollSlowV x trim or less     ROLL_SLOW: next to nothing for rolling in; pull in for speed to get the roll back
   Coming out of a bank has more (Levelling, below).
   The curve is flat round trim, so small changes of speed there don't change the feel. It goes by the trim speed of the moment, so it moves
   with the VG. It scales the rate, not the bank asked for. Wingovers, loops and barrel rolls have their own roll. */
const ROLL_SLOW = 0.08;
const rollAuthority = v =>
  v < GL.vTrim
    ? lerp(ROLL_SLOW, GL.rollTrim, U.smooth(GL.vTrim * GL.rollSlowV, GL.vTrim, v))
    : lerp(GL.rollTrim, 1, U.smooth(GL.vTrim, GL.vTrim * GL.rollFullV, v));
// Rolling out against a bank lifts the low wing against gravity: at most this much slower (at 90 deg of bank; 0.07 at 45) than the same bar
// gives from level. Keep it small (0.05 - 0.15).
const ROLL_UPHILL = 0.1;
/* Levelling. However slow the glider, it comes out of a bank when the pilot asks for it. Both numbers are shares of the full roll rate (GL.rollGain,
   GL.rollMax), whatever rollAuthority says:
     LEVEL_BAR    the bar held against the bank, from a light touch (LEVEL_TOUCH) up
     LEVEL_PUSH   the bar pushed out: all of it from LEVEL_OUT[1] on. The wing goes to the bank that the roll asks for, which is level with none
   Neither one rolls the wing further into a bank, so a turn that is held stays. They fade in over the first degrees of bank (LEVEL_FROM), so that
   the wing stops near level, and fade out past vertical (LEVEL_TO). The push does nothing on the monkey bar. */
const LEVEL_BAR = 0.7,
  LEVEL_TOUCH = 0.3,
  LEVEL_PUSH = 0.6,
  LEVEL_OUT = [0.03, 0.18],
  LEVEL_FROM = [2 * DEG, 12 * DEG],
  LEVEL_TO = [110 * DEG, 85 * DEG];
const LET_GO = 0.55; // share of the roll rate with which the wing levels on its own when the bar is let go
// Upright on final: low over ground you can land on, past the launch.
const onLanding = () => S.upright && S.airT > 8 && S.pos.y - E.groundAt(S.pos.x, S.pos.z) < FINAL_AGL * 2 && landArea();
/* How far onto final the glider is, 0 .. 1: past the launch, over ground you can land on, coming in from FINAL_AGL (0) to 40% of it (1). */
const finalK = () =>
  staysUpright()
    ? U.smooth(2.2, 0.6, S.pos.y - E.groundAt(S.pos.x, S.pos.z) - 1.9) // (the training hills: only close to the ground, or a whole flight would be a final)
    : state === 'flying' && S.airT > 8 && landArea()
      ? U.smooth(FINAL_AGL, FINAL_AGL * 0.4, S.pos.y - E.groundAt(S.pos.x, S.pos.z) - 1.9)
      : 0;
// The most bank the bar gets at final, at speed v (m/s), when the bank away from final would be 'full'.
const finalBank = (v, full) =>
  lerp(
    lerp(FINAL_BANK_SLOW, FINAL_BANK_FAST, U.smooth(V_STALL, GL.vTrim * 1.3, v)),
    full,
    S.upright ? 0 : U.smooth(GL.vTrim * 1.3, GL.vTrim * 1.7, v)
  );
/* How far a hard turn slips, 0 .. HARD_SLIP: from the bank HARD_SLIP_BANK[0] on, all of it at [1], with the roll held past HARD_SLIP_ROLL. None with the
   bar pushed out past HARD_SLIP_PUSH[1], and none over the top of a wingover or a roll, nor at the training hills. */
const HARD_SLIP = 0.75, // 0 (no slip) .. 1 (as far as with the bar pulled in)
  HARD_SLIP_BANK = [48 * DEG, 66 * DEG],
  HARD_SLIP_ROLL = [0.65, 0.95],
  HARD_SLIP_PUSH = [0.08, 0.35],
  SLIP_NOSE_DROP = 0.4; // rad/s: how firmly the nose falls toward the low wing in a full slip. It settles some degrees lower and a few mph faster
const hardTurnSlip = (r, p, bank, trick) =>
  trick || r * bank <= 0 || staysUpright()
    ? 0
    : HARD_SLIP *
      U.smooth(...HARD_SLIP_ROLL, Math.abs(r)) *
      U.smooth(...HARD_SLIP_BANK, Math.abs(bank)) *
      U.smooth(100 * DEG, 85 * DEG, Math.abs(bank)) *
      (1 - U.smooth(...HARD_SLIP_PUSH, -p));
const slipNoseDrop = slip => (staysUpright() ? 0 : SLIP_NOSE_DROP * slip * Math.abs(_r.y) * Math.max(_u.y, 0)); // rad/s (more in a steeper bank; not at the training hills)
/* 5. Roll. Returns rr, the roll rate (rad/s, + = rolling right), and slip (0 .. 1, how far the turn is slipping). */
function rollRate(dt, c, bank, gam, fastSim, woOn) {
  const { r, p, ug, ma, looping } = c;
  // Wingover: with full roll while fast (above manoeuvring speed Va) the wing can be thrown past vertical, up to 140 deg of bank; as the
  // speed bleeds off in the turn the limit eases back to 86 deg and the wing rolls out
  S.vPeak = Math.max(S.v, (S.vPeak || S.v) - 5 * dt);
  if (stalledInAir()) {
    S.slip = 0;
    S.rollOn = false;
    return { rr: stalledRoll(r, bank, gam), slip: 0 };
  }
  const vEff = S.vPeak; // the speed you rolled in with counts for a moment, so a wingover can be carried over the top
  // Hard bank: full roll at speed banks past the normal limit up to GL.hardBank. The extra bank comes in smoothly with how far the bar is
  // over (|r| 0.55 -> 1) and with speed over a wide band around Va, and past the normal limit the wing rolls on slowly (hardEase below).
  const bankN = Math.min(GL.bankMax, 86 * DEG),
    hardB = GL.hardBank || 176 * DEG;
  const hk = S.stalled ? 0 : U.smooth(0.55, 1.0, Math.abs(r)) * U.smooth(GL.va * 0.72, GL.va * 1.1, vEff);
  let bankCap = lerp(bankN, hardB, hk);
  // Falcon: no aggressive bank. Past GL.slipBank more roll does not bank it further: the turn slips instead (the
  // heading turns less, the wing sinks more). (bankCap is the bank the full roll would go to; slip = how far past the limit the bar asks.)
  // Turns want a little pull-in: at trim with the bar neutral or pushed out the wing rolls in slowly and banks less
  // (a wide, slow turn); a little pull-in, or the speed it brings, gives the full roll rate and bank.
  const tEase = fastSim ? 1 : Math.max(U.smooth(-0.05, 0.3, p), U.smooth(GL.vTrim, GL.vTrim * 1.35, S.v)),
    rEase0 = lerp(0.75, 1, tEase);
  bankCap *= lerp(0.85, 1, tEase);
  let slip = GL.slipBank ? U.smooth(0, 0.35, (Math.abs(r) * bankCap) / GL.slipBank - 1) : 0;
  // Slipping turn: the wing slides toward its low side, because it is banked further than the bar holds it up for. The heading turns less, it sinks
  // more, the nose drops and the wing shudders (where slip is used below). Two ways into it: hard roll with the bar pulled well in...
  if (!S.stalled && !GL.tame) {
    slip = Math.max(slip, U.smooth(0.6, 1.0, Math.abs(r)) * U.smooth(0.2, 0.75, p) * U.smooth(bankN * 0.6, bankN, Math.abs(bank)));
    // ...and hard roll held in a steep bank. Pushing out a little pulls the turn round and ends this one.
    slip = Math.max(slip, hardTurnSlip(r, p, bank, looping || woOn || S.rollOn));
  }
  S.slip = slip;
  // on final the bar asks for little bank, less the slower you are
  const fk = finalK();
  bankCap = lerp(bankCap, Math.min(bankCap, finalBank(S.v, bankCap)), fk);
  // Bank target: the stick sets it; the Falcon's slip limit only clips it.
  let tgtB = GL.slipBank ? clamp(r * bankCap, -GL.slipBank, GL.slipBank) : r * bankCap;
  if (GL.tame) tgtB *= U.smooth(V_STALL * 0.9, V_STALL, S.v); // (it levels its wings in the mush)
  // Fast sim speeds: the wing banks that much faster on screen, so a thumb would overshoot past vertical and the nose fall through. There
  // the bank stops at 62 deg (plenty to core a thermal); wingovers are left alone.
  if (fastSim && !WO.on) tgtB = clamp(tgtB, -62 * DEG, 62 * DEG);
  // Let go of the bar or ease it back toward centre: the wing levels slowly on its own (x LET_GO centred, x0.75 easing off); rolling the
  // other way has its own limit (below). The neutral-bar roll-in ease (rEase) is for rolling in; that limit counts it too.
  const rollingIn = Math.abs(tgtB) > Math.abs(bank) && tgtB * bank >= 0;
  const ro = !fastSim && !rollingIn && r * bank >= -0.01 && Math.abs(bank) < 100 * DEG ? (Math.abs(r) < 0.08 ? LET_GO : 0.75) : 1,
    // (past the normal bank limit the wing rolls on slowly into the hard bank)
    hardEase = rollingIn ? lerp(1, 0.4, U.smooth(bankN - 4 * DEG, bankN + 16 * DEG, Math.abs(bank))) : 1,
    rEase = rollingIn ? rEase0 * hardEase : 1;
  // pulling while rolling in: the roll-in is a little slower so the nose can climb before the wing is thrown over
  const rs = 1 - 0.5 * U.smooth(0.3, 0.8, -p) * U.smooth(115 * DEG, 80 * DEG, Math.abs(bank));
  // Barrel roll, on a glider with GL.canRoll (the RX): full roll held at speed (past Va) takes the wing past vertical, and once it is over
  // 150 deg it keeps rolling, right round. Let the roll go, run out of speed, stall, loop or wingover and it stops.
  if (GL.canRoll) {
    if (S.rollOn) {
      if (Math.abs(r) < HARD || S.stalled || S.v < V_STALL * 1.5 || looping || woOn) S.rollOn = false;
    } else if (
      S.hardR > 0.3 &&
      !S.stalled &&
      !looping &&
      !woOn &&
      S.v > GL.va &&
      Math.abs(bank) > Math.min(150 * DEG, hardB - 6 * DEG) &&
      Math.sign(bank) === Math.sign(r)
    )
      S.rollOn = true;
  }
  // ...and rolls into it slowly. Rolling back toward level keeps the whole rate.
  const levels = U.smooth(...LEVEL_FROM, Math.abs(bank)) * U.smooth(...LEVEL_TO, Math.abs(bank)), // (how much levelling there is at this bank)
    intoBank = Math.abs(tgtB) > Math.abs(bank) || (r * bank < 0 && Math.abs(bank) < 5 * DEG),
    a0 = Math.max(rollAuthority(S.v), LEVEL_BAR * levels * (r * bank < 0 ? U.smooth(0, LEVEL_TOUCH, Math.abs(r)) : 0)),
    calm = intoBank ? lerp(1, Math.min(1, FINAL_ROLL_MOST / a0), fk * (1 - U.smooth(GL.vTrim, GL.vTrim * 1.5, S.v))) : 1;
  const auth = ug * rEase * a0 * calm,
    gain = GL.rollGain * auth * (staysUpright() ? SW.hillFlight.QUICK.roll : 1);
  let most = GL.rollMax * rs * ma * auth * ro;
  // Bar held against the bank: no faster than the same bar rolls the wing from level, less a little for gravity, but never slower than
  // letting go of the bar (LET_GO) would level it.
  if (r * bank < 0) {
    const fromLevel = rEase0 * Math.min(Math.abs(tgtB) * gain, most) * (1 - ROLL_UPHILL * Math.abs(Math.sin(bank))),
      letGo = Math.min(Math.abs(bank) * gain, most) * LET_GO;
    most = Math.max(fromLevel, letGo);
  }
  let rr;
  if (S.rollOn) rr = Math.sign(r) * GL.rollMax * ma + turb.roll;
  else if (looping) rr = r * 0.6 + turb.roll + GL.loopSkew * 0.55 * Math.sin(S.loopAcc * 0.5 + 0.6);
  else {
    rr = clamp((tgtB - bank) * gain * ro, -most, most);
    // Pushed out, the wing levels firmly, down to the bank that the roll asks for.
    if (!rollingIn && !woOn) {
      const push = LEVEL_PUSH * levels * U.smooth(...LEVEL_OUT, -p) * (1 - (S.barK || 0)),
        firm = Math.min(Math.abs(tgtB - bank) * GL.rollGain, GL.rollMax) * push;
      if (firm > Math.abs(rr)) rr = Math.sign(tgtB - bank) * firm;
    }
    rr += turb.roll;
  }
  return { rr, slip };
}
/* A little push out only slows the glider down (commandedSpeed): it mushes at GL.vSlow, above the stall, for as long as you like. Only the end of
   the bar's travel asks for less than that, and only once it has been held there (the owner, 2027-01-01). Coming in faster than trim a push
   asks for all of it at once, so zooms, wingovers and loops keep their pull. PUSH_EASY is the older, quicker way to the stall. It stays upright
   (the flare), just off the ramp, where a badly held launch has to go wrong, at the training hills and on the monkey bar. */
const PUSH_DEEP = [0.78, 0.95], // of the bar's travel: from here on, and wholly from there, a push means the stall
  PUSH_HOLD = [1, 2.8], // s held that deep: from the first to the second the speed it asks for goes down below the stall
  PUSH_FAST = [1.15, 1.4], // x trim speed: slower than the first the hold counts; faster than the second it does not
  PUSH_EASY = [0.505, 0.78], // (see above)
  DEEP_RELEASED_S = [3.2, 4], // s: a push that deep for longer than this, let go, becomes a dive (pushDive); on the keys, which are slow to come back
  PUSH_RAMP_S = 2.5, // s after take-off that PUSH_EASY holds
  OUT_MEM_S = 4, // s after a push that the nose goes back to trim gently (noseTarget)
  easyPush = () => S.upright || staysUpright() || SW.monkey.on() || !!(S.ldT0 && S.airT < PUSH_RAMP_S);
// How much a push to p (< 0) asks for the stall, 0 .. 1.
function pushToStall(p) {
  if (easyPush()) return U.smooth(...PUSH_EASY, -p);
  const fast = U.smooth(GL.vTrim * PUSH_FAST[0], GL.vTrim * PUSH_FAST[1], S.v);
  return lerp(U.smooth(...PUSH_DEEP, -p) * U.smooth(...PUSH_HOLD, S.deepT || 0), U.smooth(...PUSH_EASY, -p), fast);
}
/* 6. Deep push-out held. */
function holdPushOut(dt, c, fastSim) {
  const { p } = c;
  S.deepT = p < -PUSH_DEEP[0] ? (S.deepT || 0) + dt : Math.max(0, (S.deepT || 0) - 2 * dt);
  if (!S.upright && !fastSim) {
    // deep push-out held (any time in the air, stall or not): released, it becomes a recovery dive (pushDive)
    const easy = easyPush(),
      deep = easy ? U.smooth(0.5, 0.85, -p) : U.smooth(...PUSH_DEEP, -p),
      least = easy ? (input.kb ? 2.6 : 1.2) : DEEP_RELEASED_S[input.kb ? 1 : 0];
    if (deep > 0.05 && !S.stalled) S.pushT = (S.pushT || 0) + dt * deep;
    else if (!S.stalled) {
      if ((S.pushT || 0) > least) pushDive(S.pushT - (input.kb ? 1.4 : 0));
      S.pushT = 0;
    } // (keys reach full push in 1.6 s: they need a longer hold)
  }
}
/* 7. Pitch. Returns pr, the pitch rate (rad/s, + = nose up). In normal flight the bar asks for a speed (vc): pushed out is slower than
   trim, pulled in is faster. The nose target gt is the glide angle at this speed plus kV / kVd degrees for each m/s too fast / too slow,
   and the nose moves toward it at GL.pGain, never faster than GL.pRate. The glider numbers are explained above GLIDERS (src/config/gliders.js). */
function pitchRate(dt, c, bank, gam, fastSim, fl) {
  const { looping } = c;
  let pr;
  if (S.stalled && fl > 0 && S.upright && !S.flareSt && S.agl > dartAGL())
    S.dart = true; // ballooned and stalled in the flare, well above the flare window ...
  else if (S.dart && (!S.upright || S.agl > 20)) S.dart = false;
  if (S.dart)
    pr = clamp((-80 * DEG - gam) * 7, -6, 0.5) * (_u.y < -0.2 ? -1 : 1); // ...the angle of attack snaps back hard and the wing lawn darts, nose first
  else if (S.stalled && fl > 0)
    pr = 0; // stalling at the bottom of a good flare: the wing parachutes, nose up
  else if (S.stalled)
    // (Wills Wing / Moyes: the longer it hangs stalled, the steeper the nose drops)
    pr = clamp((-(38 + 14 * U.smooth(0.5, 3.5, S.stallT)) * DEG - gam) * 3, -2.2, 2.2) * clamp(_u.y / 0.3, -1, 1) - 0.4 * Math.max(_u.y, 0);
  else if (looping)
    // a loop is lopsided: the pull is uneven and the wing leans, never a perfect circle
    pr =
      GL.loopRate *
      S.loopTight *
      clamp(S.v / (GL.vFast * 0.6), LOOP.slowest, 1) *
      (1 - 0.3 * GL.loopSkew * Math.sin(S.loopAcc * 0.9 + 0.4));
  else pr = pitchFromBar(dt, c, bank, gam, fastSim);
  // the flare rounds out to a level path (no zoom); the speed goes into drag and a balloon
  if (fl > 0 && !S.stalled && !S.dart) pr = clamp((FLARE_GAM - gam) * 2.4, -1.6, 1.6) * Math.max(_u.y, 0);
  return pr;
}

// Pitch numbers for normal flight (7a-7c).
const HOLD_BLEED = 1.3, // m/s per s: how fast the speed remembered from a dive bleeds away once the bar is let out...
  HOLD_BLEED_RELEASED = 2.4, // ...and just after the bar was let go (faster, so a released dive settles sooner)
  DIVE_MEMORY_S = 1.5, // s: how long a dive is remembered for feathering once the bar is back near neutral (longer at speed)
  PUSHED_OUT_HELD_SLOWER = 3.2, // m/s: bar fully out and held asks for this much below GL.vSlow, i.e. below the stall speed
  MAX_ZOOM = 74 * DEG, // the steepest climb a pull-up after speed can reach (also capped by GL.maxUp)
  RECOVERY_DIVE_DEG = 25, // deg nose down of a recovery dive after a long deep push-out or a stall...
  RECOVERY_DIVE_HELD_DEG = 20, // ...plus up to this much the longer the push-out was held...
  RECOVERY_DIVE_PULL_DEG = 20, // ...plus up to this much if you pull in during it
  OVER_THE_TOP_FALL = 1.1, // rad/s: banked past vertical (a wingover's top) the nose falls through at up to this rate
  LIGHT_STALL_NOSE_DROP = 1.3; // rad/s: in a light stall the nose drops on its own at this rate
/* 7a. Normal flight: the bar asks for a speed and the nose finds the angle that gives it. Returns the pitch rate (rad/s). */
function pitchFromBar(dt, c, bank, gam, fastSim) {
  const { p, mush, ma } = c;
  // bar commands airspeed; nose-up is capped so there is no loop
  const pe = p < 0 ? -Math.pow(-p, 0.7) * U.smooth(0, 0.3, -p) : p; // a partial pull already takes most of the bar travel; a small one is gentle
  // the glide angle at the current speed: the attitude that just holds this speed
  const g0 = Math.asin(clamp(nearSink(Math.max(S.v, 5)) / Math.max(S.v, 5), 0, 0.9));
  // bar out: slower; bar fully out and held: below stall speed
  const { vc0, vc, dm } = commandedSpeed(dt, p, pe, gam, fastSim);
  let { gt, ppK } = noseTarget(dt, p, pe, g0, vc, dm, mush, gam, fastSim);
  if (fastSim) {
    // Fast sim speeds: a held bar would dive or zoom for that much longer in sim time than you held it, so here the bar simply sets a glide
    // speed (pulled in: up to the fast speed, pushed out: slower) and the wing settles onto it, with no remembered dive speed and no zoom.
    // The target speed never drops below a margin over the stall speed in this bank (it rises with the load), and a wing slower than its
    // target noses down firmly. (Pushed all the way out it stalls at 2x and 5x, but not at 10x and 20x, where that takes a fraction of a second: src/sim/fast-time.js.)
    const vBank = (V_STALL * 1.18) / Math.sqrt(Math.max(0.35, Math.cos(Math.min(Math.abs(bank), 75 * DEG))));
    const vcF = Math.max(pe < 0 ? vc0 : pullSpeed(p), pushToStall(p) > 0.5 && !SW.fastTime.noStall() ? 0 : vBank);
    S.vHold = vcF;
    gt = clamp(-g0 + (S.v - vcF) * (S.v < vcF ? GL.kVd : GL.kV * 0.6) * DEG, -GL.maxDn, 15 * DEG);
    // 2x: a firm pull-in holds the same dive angle as at 1x for as long as it is held, instead of levelling off once the speed is reached.
    if (simSpeed === 2) gt = lerp(gt, Math.min(gt, -(Math.min(g0, 10 * DEG) + p * GL.dive * DEG)), pullDive(p));
  }
  // the zoom tops out gracefully as the speed runs low instead of pitching into a stall; low over landable ground (below ~50 ft, landing)
  // letting the bar out barely climbs
  if (gt > 0) gt *= U.smooth(V_STALL * 1.5, V_STALL * 2.6, S.v) * (landArea() ? lerp(0.25, 1, U.smooth(15.24, 45, S.agl)) : 1);
  // Recovery dive: bar pushed out too far for too long (stalled or just mushing) and then let go, the nose drops into a
  // dive that is hard to stop: steeper and longer the longer it was held, much steeper if you pull in during it (pushDive). It then
  // comes back to the trim glide on its own.
  let pk = 1;
  const quick = staysUpright() ? SW.hillFlight.QUICK.pitch : 1; // (the training hills: the same fastest pitch, reached sooner)
  if (S.pdT > 0) {
    const k = S.pdK || 0.5,
      inK = U.smooth(0.1, 0.6, p);
    gt = Math.min(gt, -(RECOVERY_DIVE_DEG + RECOVERY_DIVE_HELD_DEG * k + RECOVERY_DIVE_PULL_DEG * inK) * DEG);
    pk = 1.6;
    S.pdT -= dt * (p < -0.3 && S.pdT < S.pdT0 * 0.5 ? 2 : 1); // (pushing out shortens only its second half)
    if (S.v > GL.va * (1 + 0.15 * inK)) S.pdT = 0;
  }
  // Bar let go after a dive: the nose comes back up to the trim
  // glide gently instead of pitching straight up; a deliberate push-out still answers at full rate.
  if (!fastSim && !(S.pdT > 0) && gt > gam && Math.abs(p) < 0.2) pk *= lerp(0.55, 1, U.smooth(0.05, 0.2, Math.abs(p)));
  if (ppK > 0 && gt < gam) pk *= 1 + PP_RATE * ppK; // (the push-then-pull dive: quicker nose-down)
  let pr =
    clamp((gt - gam) * GL.pGain * pk * quick, -GL.pRate * pk, GL.pRate * ma) *
      (gt > gam ? clamp(_u.y * 1.2 + 0.4, 0, 1) : Math.max(_u.y, 0)) +
    turb.pitch; // a pull-up keeps most of its authority into a banked climbing turn (the front half of a wingover)
  // over the top of a wingover (banked past vertical) the wing no longer holds the nose up: it falls through toward the ground
  pr += -OVER_THE_TOP_FALL * Math.max(0, Math.sin(gam)) * U.smooth(70 * DEG, 115 * DEG, Math.abs(bank)) * clamp(_u.y / 0.3, -1, 1);
  if (S.lightSt > 0) pr -= LIGHT_STALL_NOSE_DROP * Math.max(_u.y, 0); // light stall: the nose drops hard on its own (you keep the roll)
  return pr;
}
/* 7b. The speed the bar asks for, m/s. vc0: what the bar position alone asks (trim hands off, slower pushed out); vc: that, blended with
   the speed remembered from a dive (S.vHold), so letting the bar out after a dive bleeds the speed off gently instead of ballooning.
   dm (S.dvMem, 0..1): how much of a recent dive is still remembered. */
function commandedSpeed(dt, p, pe, gam, fastSim) {
  const vc0 = pe < 0 ? lerp(lerp(GL.vTrim, GL.vSlow, -pe), GL.vSlow - PUSHED_OUT_HELD_SLOWER, pushToStall(p)) : GL.vTrim;
  if (p > 0.2) S.vHold = Math.max(S.vHold || 0, S.v * Math.min(1, p * 1.4)); // speed built up in a dive is remembered
  if (bar.letGo > 0 && p > 0.02 && !fastSim) {
    S.vHold = Math.max(S.vHold || 0, S.v);
    S.vhRel = 2;
  } // (bar easing back after a release: hold the speed you have, so it bleeds off gently instead of ballooning)
  S.vHold = Math.max(vc0, (S.vHold || vc0) - (S.vhRel > 0 ? HOLD_BLEED_RELEASED : HOLD_BLEED) * dt); // ...and bleeds away only slowly once you let go
  if (S.vhRel > 0 && !(bar.letGo > 0)) S.vhRel -= dt;
  // Feathering a dive (pulling up a little should just ease it, not climb hard). S.dvMem: 1 while diving on a firm pull-in, fading over
  // ~1.5 s once the bar is near neutral or out. While it lasts, a lighter pull-in keeps a proportionally shallower dive, and a small
  // push-out eases the nose up gently: the zoom builds with the push. Outside a dive nothing changes.
  S.dvMem = fastSim
    ? 0
    : p > 0.3 && gam < -12 * DEG
      ? 1
      : Math.max(0, (S.dvMem || 0) - (p > 0.05 ? 0 : (dt / DIVE_MEMORY_S) * (S.v < GL.vTrim * 1.2 ? 1 : 0.2))); // (it lasts while the dive's extra speed does)
  const dm = S.dvMem;
  const vc = lerp(S.vHold, vc0, U.smooth(lerp(0.02, 0.1, dm), lerp(0.15, 0.6, dm), -pe));
  return { vc0, vc, dm };
}
/* The pull-in. A light pull asks for a speed, a hard one for a dive:
     pullSpeed(p)   the speed the bar asks for at pull p (0 .. 1), m/s: trim at 0, the top speed at 1. GL.pullE bends it: higher = finer near trim.
     pullNose(...)  the nose angle for it, rad: the glide angle that holds the speed of the moment, and GL.pullK degrees further down (up) for
                    each m/s still missing (too many). So a slight pull hardly moves the nose and the speed comes in over a few seconds.
     pullDive(p)    0 .. 1: how much of the plain dive (GL.dive) takes over from that, from PULL_DIVE[0] to PULL_DIVE[1] of the bar's travel. */
const PULL_DIVE = [0.5, 0.95];
const pullSpeed = p => lerp(GL.vTrim, GL.vMax, Math.pow(clamp(p, 0, 1), GL.pullE * (staysUpright() ? SW.hillFlight.QUICK.pullE : 1)));
const pullDive = p => U.smooth(PULL_DIVE[0], PULL_DIVE[1], p);
/* Out of a full dive the nose follows the bar evenly: from the steepest dive (GL.maxDn) at a full pull to the glide at trim, over the whole
   travel of the finger or stick. (On the way in, half the travel is for the speed and the dive is in the other half: pullDive.) So the dive
   can be eased by a few degrees, held there and deepened again, to follow a slope down.
   fullDive() gives S.deepK, 0 .. 1: 1 once the bar has been right in and the nose is down; 0 again with the bar at trim, or let go.
   Not while the bar is thrown out (a zoom or a wingover answers as fast as ever), on the keys (they have no half way), upright, just off the
   launch, low over a landing area, or above 1x. */
const DIVE_EVEN = 0.55; // undoes the bend of the stick curve (RC.expoP, src/input/devices.js): half the finger's travel is about half the dive
const BAR_THROWN = 3; // bar travel per s, outward: a quick push out, not an easing (barV, src/input/devices.js)
function fullDive(pull, gam, fastSim) {
  if (fastSim || input.kb || S.upright || bar.letGo > 0 || pull < 0.01 || (S.ldT0 && S.airT < OFF_RAMP_S)) return (S.deepK = 0);
  if (gam < -12 * DEG) S.deepK = Math.max(S.deepK || 0, U.smooth(0.75, 0.95, pull));
  return (S.deepK || 0) * (1 - finalK()) * U.smooth(-BAR_THROWN, -BAR_THROWN / 2, barV.p);
}
function pullNose(p, vMin) {
  const v = Math.max(S.v, 5),
    sink = nearSink(v) + (GL.pa / v) * _r.y * _r.y, // (a bank adds drag, as in updateSpeed: without it a light pull in a turn would slow down)
    ask = Math.max(pullSpeed(p), vMin); // (vMin: the speed remembered from a dive, so easing the bar out of one bleeds it off gently)
  return -Math.asin(clamp(sink / v, 0, 0.9)) + (v - ask) * GL.pullK * (staysUpright() ? SW.hillFlight.QUICK.pullK : 1) * DEG;
}
/* 7c. The nose angle the wing heads for, gt (rad, nose up positive): the glide angle at this speed (g0) plus GL.kV / GL.kVd degrees for
   each m/s too fast / too slow, then the dive a pull-in holds, the push-then-pull dive, feathering a dive, and pitch damping.
   ppK (0..1): how much of a push-then-pull dive is on (it also speeds up the nose-down rate in 7a). */
function noseTarget(dt, p, pe, g0, vc, dm, mush, gam, fastSim) {
  // The bar back near neutral (near) with flying speed left (back): the nose goes down gently for the speed that is missing. After a push out
  // (S.outMem, 1 .. 0) that holds down to just over the stall, so that letting the bar go is no dive.
  S.outMem = p < -0.15 && !easyPush() ? 1 : Math.max(0, (S.outMem || 0) - dt / OUT_MEM_S);
  const near = fastSim ? 0 : 1 - U.smooth(0.12, 0.3, Math.abs(p)),
    back = Math.max(U.smooth(V_STALL * 1.2, V_STALL * 1.45, S.v), S.outMem * U.smooth(V_STALL * 1.05, V_STALL * 1.2, S.v));
  let gt = clamp(
    -g0 +
      (S.v - vc) *
        (S.v < vc
          ? lerp(GL.kVd, GL.kV * 0.8, near * back) * (1 + 0.8 * mush * (1 - 0.6 * near * S.outMem))
          : GL.kV * (1 + 2 * Math.max(0, -pe))) *
        DEG,
    -GL.maxDn,
    Math.min(GL.maxUp, MAX_ZOOM)
  ); // pulling in at speed zooms steeply (up to ~75 deg) and the climb eases off as the speed bleeds away
  // Push out, then pull in: a pull-in within ~PP_T s of a push-out dives quicker and deeper than a plain pull (up to PP_DEG more, nose rate
  // up to x(1 + PP_RATE)). S.pushMem: how hard the last push was (0..1), fading over PP_T s once the bar is no longer pushed out.
  S.pushMem = fastSim ? 0 : p < -0.3 ? Math.max(S.pushMem || 0, U.smooth(0.3, 0.9, -p)) : Math.max(0, (S.pushMem || 0) - dt / PP_T);
  const ppK = p > 0 ? (S.pushMem || 0) * U.smooth(0.1, 0.5, p) : 0;
  if (p > 0) {
    const dive = Math.min(gt, -(Math.min(g0, 10 * DEG) + p * GL.dive * DEG + PP_DEG * ppK)); // a dive angle, held as long as you hold it
    const pull = Math.max(p, input.pitch * SW.launchStance.eased()); // the bar's own travel: upright p is cut (readControls), but a full pull is still the full dive
    const fast = pullNose(pull, S.vHold || 0),
      nose = lerp(fast, dive, pullDive(pull)),
      k = fullDive(pull, gam, fastSim);
    gt = lerp(
      gt,
      k > 0 ? lerp(nose, lerp(lerp(fast, -GL.maxDn, Math.pow(pull, DIVE_EVEN)), dive, U.smooth(0.92, 1, pull)), k) : nose,
      U.smooth(0, 0.08, pull)
    );
  } else S.deepK = 0;
  // (feathering: the climb out of a dive grows with the push)
  if (dm > 0 && p < 0.05) gt = Math.min(gt, lerp(gt, lerp(4, 74, U.smooth(0.15, 0.8, -p)) * DEG, dm));
  // Pitch damping: with the bar back near neutral after a dive or a push-out the nose would swing well past the trim glide and creep back.
  // The target leans against the speed's rate of change (speeding up: nose a bit higher, slowing down: a bit lower), so the nose settles
  // onto trim. A held bar is untouched.
  const vDotRaw = dt > 0 && S.vPrevD != null ? (S.v - S.vPrevD) / dt : 0;
  S.vPrevD = S.v;
  S.vDot = lerp(S.vDot || 0, clamp(vDotRaw, -15, 15), Math.min(1, dt / 0.25));
  if (!fastSim && !(S.pdT > 0) && !(S.ldT > 0)) gt += PITCH_DAMP * GL.kV * S.vDot * DEG * (1 - U.smooth(0.12, 0.3, Math.abs(p)));
  return { gt, ppK };
}
const ZOOM_ENDS = [1.3, 1.75]; // x stall speed: the climb after a strong-wind launch eases off from the second and is over at the first, with speed left to fly on
/* A launch with the nose too high leaves the ramp slow and dives too little (launchStance.dive). Left at that it stalled by itself 2 to 3 s later, with
   the bar at rest. Now the nose goes down for the speed that is missing, as any glider's does: it costs height, not the flight. */
const FLY_ON = [1.24, 1.1], // x stall speed: slower than the first the nose starts to go down for speed, from the second on all the way,
  FLY_ON_DIVE = 9 * DEG; // ...to this much under the glide that would only hold the speed
function flyOn(dive) {
  const slow = U.smooth(V_STALL * FLY_ON[0], V_STALL * FLY_ON[1], S.v),
    hold = Math.asin(clamp(polarSink(Math.max(S.v, 5)) / Math.max(S.v, 5), 0, 0.5));
  return Math.max(dive, lerp(dive, hold + FLY_ON_DIVE, slow));
}
/* 8. Launch: the dive off the ramp or cliff, and the zoom after a strong-wind launch. Returns the pitch rate, changed or not. */
function launchPitch(dt, pr, p, gam) {
  SW.launchStance.running(dt);
  if (S.ldT > 0) {
    const D = SW.launchStance.dive(p), // (the pressure from the run, still held or let go too soon)
      held = p * D.deeper;
    S.ldT -= dt * (held > 0.2 ? 0.4 : 1);
    if ((p < -0.25 && S.airT > 1.2) || S.stalled) S.ldT = 0;
    else {
      // Launch dive (runLaunch): the angle eases in over the first second, holds, then eases back to level over the last ~1.4 s, so the
      // run-out into flight is one smooth curve. Holding the bar in keeps it deep and makes it last.
      // The nose eases into the dive over 0.7 s in calm air, 1.1 s in a strong wind; how deep it goes is launchDiveDeg (shallow in calm air).
      const el = S.ldT0 - S.ldT,
        out = U.smooth(0, 1.4, S.ldT) + (held > 0.2 ? 0.6 * (1 - U.smooth(0, 1.4, S.ldT)) : 0),
        dive = lerp(S.ldG0 || 0, S.ldG, U.smooth(0, lerp(0.7, 1.1, Math.min(1, S.lwK || 0)), el)) * Math.min(1, out) * D.share,
        // (a tame glider leaves the ramp with little speed to spare: held flatter than its own glide it would slow down to the stall)
        dg = GL.tame ? Math.max(dive, Math.asin(Math.min(1, polarSink(GL.vTrim) / GL.vTrim))) : flyOn(dive);
      pr = clamp((-(dg + LD_P * DEG * (S.ldK || 0.5) * Math.max(0, held)) - gam) * 1.4, -0.35, 0.35) * Math.max(_u.y, 0);
    }
  }
  if (S.lwK > 0.05 && S.airT < 7 && input.pitch < -0.1 && !S.stalled && !(S.ldT > 0)) {
    // strong-wind launch: push out after the dive and it zooms up fast (the speed goes into height)
    const left = U.smooth(V_STALL * ZOOM_ENDS[0], V_STALL * ZOOM_ENDS[1], S.v), // (how much of it is left: then the bar alone flies the glider)
      zG = (8 + 24 * S.lwK) * DEG * U.smooth(0.1, 0.45, -input.pitch) * U.smooth(7, 4, S.airT) * left;
    if (zG > gam) pr = Math.max(pr, lerp(pr, clamp((zG - gam) * 3, 0, 1.8) * Math.max(_u.y, 0), left));
  }
  if (S.diveT > 0) {
    // cliff dive: hold the nose down for a moment after leaving the edge, unless the pilot pushes out
    S.diveT -= dt;
    if (p > -0.4 && !S.stalled) pr = clamp((-DIVE_PITCH - gam) * 3, -2, 2) * _u.y;
  }
  return pr;
}
/* The steepest dive: the nose never goes further below the horizon than GL.maxDn (the pitch limit in the maker's manual), whatever asks for
   it: the bar, a push-then-pull, a recovery dive, a light stall or the launch dive. Already steeper (out of a stall, loop or wingover), the
   nose comes up to the limit at half the glider's pitch rate at most. Not limited: a full stall's nose drop, spins, loops, wingovers, and a
   wing on its back. Returns the pitch rate. */
function limitDive(pr, gam) {
  if (_u.y <= 0) return pr;
  const gain = SW.snapPush.quick() ? SW.snapPush.DOWN.gain : GL.pGain; // (snapped down: it gets there sooner)
  return Math.max(pr, clamp((-GL.maxDn - gam) * gain, -Infinity, GL.pRate * 0.5 * _u.y));
}
// The steepest climb of a tame glider: GL.maxUp, whatever asks for more. (The others may zoom past theirs.)
const limitClimb = (pr, gam) => (_u.y <= 0 ? pr : Math.min(pr, clamp((GL.maxUp - gam) * GL.pGain, -GL.pRate * 0.5 * _u.y, Infinity)));
/* 9. Buffet: a shake in roll (rr_buf) and pitch near the stall, and in a slipping turn. Returns the pitch rate with the shake added. */
function wingBuffet(pr, slip, woOn, settled) {
  if (S.warn > 0) {
    const shake = S.warn * (1 - 0.9 * settled); // (settled it mushes without the shudder)
    rr_buf = 0.4 * shake * Math.sin(S.airT * 23);
    pr += 0.3 * shake * Math.sin(S.airT * 17 + 1);
  } else rr_buf = 0;
  if (slip > 0.05 && !woOn) rr_buf += 0.35 * slip * Math.sin(S.airT * 13) + 0.2 * slip * Math.sin(S.airT * 29 + 2);
  return pr;
}
/* 10. Rotate: pitch about the wing's span, roll about the keel, then turn the heading with the bank (a coordinated turn: rate =
   g x sin(bank) / speed x TURN, less in a slip, next to none stalled). The direction of travel follows the nose, more lazily when stalled. */
function rotateGlider(dt, pr, rr, slip) {
  _qa.setFromAxisAngle(AX, pr * dt);
  S.q.multiply(_qa);
  _qa.setFromAxisAngle(AZ, -(rr + rr_buf) * dt);
  S.q.multiply(_qa);
  const turn = TURN * (stalledInAir() ? STALLED_TURN : 1 - 0.5 * slip);
  _qa.setFromAxisAngle(AY, ((-G * -_r.y) / Math.max(S.v, 7)) * turn * dt);
  S.q.premultiply(_qa);
  S.q.normalize();
  axes();
  S.vdir.lerp(_f, 1 - Math.exp(-dt * (S.stalled ? 2.5 : staysUpright() ? SW.hillFlight.QUICK.path : 5))).normalize();
}
/* 11. Speed: gravity along the path minus drag. Drag comes from the glider's own polar (sink = pa / v + pb x v^3), loaded by bank and
   pull-up. No dive goes past the glider's top speed GL.vMax (its never-exceed speed): from TOP_SPEED_EASE x vMax up, less and less of the
   speeding up is left, down to none at vMax. Slowing down is never touched. */
const TOP_SPEED_EASE = 0.88; // 0.8 (a long, soft approach to the top speed) .. 0.95 (a harder stop)
function updateSpeed(dt, pr, fl, woOn) {
  // drag straight off the glider's own polar; banking and pulling up load the wing and raise the induced part
  const n2 = woOn
    ? // (eased in as a wingover starts; on the published polar's induced drag: setMinSink, src/config/gliders.js)
      1.4 + 0.4 * (WO.n * WO.n - 1) * U.smooth(0.2, 1.0, WO.t) * Math.min(1, (GL.pa0 || GL.pa) / GL.pa)
    : 1 + 1.0 * _r.y * _r.y + ((Math.abs(pr) * S.v) / G) * 0.25;
  // a clean wing at speed: less drag, so a dive's energy lasts through a wingover
  // (a tame glider's drag stops growing below the stall speed, or it would hang there nose down and never get its speed back)
  const vInd = GL.tame ? Math.max(S.v, V_STALL) : S.v,
    drag =
      (G * ((GL.pa * n2 * S.ge) / vInd + GL.pb * (1 - 0.35 * U.smooth(GL.vTrim, GL.vFast, S.v)) * S.v * S.v * S.v + SW.monkey.sink(S.v))) /
      S.v; // (feet on the bar: src/sim/monkey-bar.js)
  let dv = -G * S.vdir.y - drag - FLARE_DRAG * S.v * fl; // flaring (src/sim/landing.js): the wing at high angle bleeds speed fast...
  if (dv > 0) dv *= 1 - U.smooth(GL.vMax * TOP_SPEED_EASE, GL.vMax, S.v);
  const more = SW.snapPush.speedUp(); // m/s per s: the nose snapped down...
  S.v = clamp(S.v + (dv + more) * dt, 5, GL.vMax);
  S.vel.copy(S.vdir).multiplyScalar(S.v);
  S.vel.y -= (more * S.v) / G; // ...and the height that speed costs
  // Wingover height loss: while one is on, the loaded, draggy wing sinks steadily (WO_SINK, m/s), easing in as it starts and out as it
  // settles. Height only: the speed, load and bank are untouched. Linked AUTO WO loses about 550 ft per 5 on the Falcon, 510 on the Sport 3
  // and 450 on the RX.
  if (woOn) S.vel.y -= (WO_SINK[likeOf(GL.key)] || 0) * U.smooth(0, 0.6, WO.t) * (1 - U.smooth(0, 0.5, WO.calm));
}
/* What a steep turn costs in height, m/s of extra sink. A wing banked by b has to carry 1 / cos(b) of the weight, and the induced part of its sink
   (GL.pa / v) grows with the square of that: 1 + tan²(b). The drag in updateSpeed has 1 + sin²(b) of it, which keeps the speed in a turn steady and
   easy to hold. The rest, tan² x sin², is height only: 0.5 of the induced sink at 45 degrees, 2.3 at 60, 5.3 at 68. TURN_SINK_FROM fades it in, so that
   a normal circle in a thermal, up to some 40 degrees, climbs as well as ever (a game aid) and a steep one pays. It stops growing at TURN_SINK_BANK. */
const TURN_SINK_FROM = [Math.sin(33 * DEG), Math.sin(55 * DEG)], // the banks where it starts and where it is whole
  TURN_SINK_BANK = 68 * DEG, // raise it for more sink in the very steepest turns only
  TURN_SINK_MOST = Math.sin(TURN_SINK_BANK) ** 2;
function turnSink(woOn) {
  if (woOn || GL.tame || staysUpright() || S.loopOn || S.rollOn || _u.y <= 0) return 0; // (a wingover has its own: WO_SINK. Not at the training hills)
  const s2 = Math.min(_r.y * _r.y, TURN_SINK_MOST);
  return (((GL.pa * S.ge) / Math.max(S.v, V_STALL)) * s2 * s2 * U.smooth(...TURN_SINK_FROM, Math.abs(_r.y))) / (1 - s2);
}
const SLIP_SINK = 1.6; // m/s: the extra sink of a turn that slips all the way
/* 12. Up and down: everything that adds to or takes from the climb rate besides the glide itself. */
function updateVertical(dt, mush, slip, fl, woOn) {
  const D = SW.liftDbg; // (the worlds add their ridge and false-thermal parts here while liftAt runs: src/dev/dev-tools.js)
  if (D) D.ridge = D.false = D.cloud = D.edge = 0;
  SW.coring.begin(); // (the thermals report where their middle is while liftAt runs: src/sim/coring.js)
  S.lift = E.liftAt(S.pos);
  S.thermEdge = D ? D.edge : 0; // how close to the edge of a thermal, 0..1 (a Full day only: src/sim/day-lift.js)
  S.thermLift = D ? S.lift - D.ridge - D.false : S.lift; // the thermal lift alone (for thermalFallout, src/sim/wind.js)
  S.vel.y += S.lift + turb.w + SW.hillFlight.upflow();
  if (S.upright) S.vel.y -= uprightSink(S.v); // still upright after take-off (src/sim/launch.js)
  if (fl > 0) S.vel.y += FLARE_LIFT * fl * Math.max(0, S.v - V_STALL * 0.7); // ...and turns what speed is left into a brief balloon
  S.vel.y -= SW.launchStance.mush(); // (the bar let go too soon on the launch)
  if (S.stalled) S.vel.y -= GL.stallSink;
  else S.vel.y -= 1.1 * mush + SLIP_SINK * slip + turnSink(woOn) + (S.lightSt > 0 ? 0.5 : 0);
  if (slip > 0 && !S.stalled && !woOn) {
    const sb = -_r.y,
      sh = Math.hypot(_r.x, _r.z) || 1;
    S.vel.x += (_r.x / sh) * sb * 3.2 * slip;
    S.vel.z += (_r.z / sh) * sb * 3.2 * slip;
  } // ...and slides sideways toward the low wing
  S.vel.y += groundCushion(); // (src/sim/ground-effect.js)
  if (SW.ferry.on()) SW.ferry.descent(); // the instructor's glide path to the field
  S.flareSt = fl > 0 && S.stalled && !S.dart ? (S.flareSt || 0) + dt : 0;
  if (S.flareSt > 0) {
    S.vel.x *= 0.5;
    S.vel.z *= 0.5;
    S.vel.y = -Math.min(FLARE_SINKMAX, FLARE_SINK0 + FLARE_SINKG * S.flareSt);
  } // stalled low in the flare: the wing parachutes you down, faster the longer the fall but never faster than a firm landing
}
/* 13. Move: along the velocity, then with the wind, or with the thermal while circling in one (src/sim/coring.js); vario and trick tracking. rollForTricks: the roll rate (0 in a wingover). */
const _carry = { x: 0, z: 0 }; // m/s: what carries the glider along
function moveGlider(dt, pr, rollForTricks, woOn) {
  S.pos.addScaledVector(S.vel, dt);
  if (state === 'flying' && S.airT < 8 && S.prox < 6 && !S.missing && !staysUpright())
    // launch cushion: for the first few seconds the air under the lip holds you off the slope and trees (it only cancels sink, never lifts)
    S.pos.y += Math.min(Math.min((6 - S.prox) * 2, 3) * clamp(1 - (S.airT - 4) / 4, 0, 1), Math.max(0, -S.vel.y)) * dt;
  if (S.missing) SW.tailLaunch.fall(dt); // off the ramp with too little air (src/sim/tail-launch.js)
  SW.launchTrouble.fly(dt); // a launch that went wrong (src/sim/launch-trouble.js)
  const wk = S.diveT > 0 ? 0 : 1; // cliff launch: the wind does not push you back onto the lip during the first dive off the edge
  windHere(S.pos, wind);
  _carry.x = wind.x * S.gradK; // (slower near the ground: src/sim/ground-effect.js)
  _carry.z = wind.z * S.gradK;
  SW.coring.drift(dt, _carry, !woOn && !S.stalled && !S.upright && !S.missing); // circling in a thermal: it moves with the thermal
  const wx = _carry.x + turb.x,
    wz = _carry.z + turb.z;
  S.pos.x += wx * dt * wk;
  S.pos.z += wz * dt * wk;
  S.gs = Math.hypot(S.vel.x + wx, S.vel.z + wz); // the whole air mass carries you
  // Just off the ramp in a strong wind the glider can hang almost still over it, or drift back up it: for the first 3 s after take-off its
  // feet never sink into the ramp (the pilot's feet skim it, as a real pilot takes a step).
  if (state === 'flying' && S.ldT0 && S.airT < 3) {
    const fy = E.groundAt(S.pos.x, S.pos.z) + 2.7 - SW.launchTrouble.stoop();
    if (S.pos.y < fy) S.pos.y = fy;
  }
  // (a prone tap made while still over the ramp: launch.js)
  if (S.proneWait && state === 'flying' && (S.airT >= 3 || S.pos.y - E.groundAt(S.pos.x, S.pos.z) >= 3.4)) goProne();
  S.climb = S.vel.y;
  // total-energy vario: vertical speed plus the height-equivalent of speed gained or lost, so pulling up or diving does not fake lift
  const te = clamp(S.vel.y + (S.v * (S.v - S.prevV)) / Math.max(dt, 1e-3) / G, -15, 15);
  S.prevV = S.v;
  S.vario += (te - S.vario) * (1 - Math.exp(-dt / 0.6));
  if (state === 'flying') {
    S.maxV = Math.max(S.maxV, S.v);
    trackTricks(dt, pr, rollForTricks);
  }
}
/* Flat spin: nose near level, glider rotating about its vertical axis and dropping fast.
     Holding the turn keeps it spinning; centre the roll and pull the bar in for about a second to break out
     into a steep dive (still stalled until the speed is back). With the turn let go and the bar not pushed out it comes out by itself, slower. */
const SPIN_LET_GO = 0.45, // share of the pull-in's recovery that letting go gives: out after about 2.5 s
  SPIN_SWING = 3, // rad/s: the wing swings into the spin, and out of it into the dive, no faster than this on top of the spin itself
  _spinQ = new Q();
function stepSpin(dt) {
  axes();
  const hold = input.roll * S.spin,
    rate = SPIN_RATE * (0.8 + 0.4 * clamp(hold, 0, 1));
  const breaking = S.spinRec >= SPIN_EXIT, // (the nose is on its way down)
    ease = hold >= 0.2 || input.pitch < -0.3 ? -0.5 : input.pitch > 0.3 ? 1 : SPIN_LET_GO;
  if (!breaking) S.spinRec = Math.max(0, S.spinRec + dt * ease);
  const yaw = Math.atan2(-_f.x, -_f.z) - (breaking ? 0 : S.spin * rate * dt);
  const wob = Math.sin(elapsed * 7) * 4 * DEG;
  _spinQ.copy(S.q);
  setAttitude(breaking ? -55 * DEG : -14 * DEG + wob, yaw, -S.spin * 18 * DEG + wob);
  S.q.copy(_spinQ.rotateTowards(S.q, (SPIN_SWING + rate) * dt));
  axes();
  const out = breaking && _f.y < Math.sin(-50 * DEG);
  _hf.set(_f.x, 0, _f.z).normalize();
  S.vel.copy(_hf).multiplyScalar(3).setY(-SPIN_SINK);
  S.lift = E.liftAt(S.pos);
  S.vel.y += S.lift;
  S.v = out ? 14 : 8;
  S.vdir.copy(S.vel).normalize();
  S.pos.addScaledVector(S.vel, dt);
  S.climb = S.vel.y;
  S.gs = Math.hypot(S.vel.x, S.vel.z);
  S.vario += (S.vel.y - S.vario) * (1 - Math.exp(-dt / 0.6));
  S.prevV = S.v;
  if (out) {
    S.spin = 0;
    S.vdir.copy(_f);
    showFlash('RECOVERED', 'trick');
    beep(660, 0.12, 0.12);
    return;
  }
  if (state !== 'flying') return;
  S.spinAcc += rate * dt;
  if (S.spinAcc > Math.PI * 2) {
    S.spinAcc -= Math.PI * 2;
    if (!xcMode()) award('FLAT SPIN', 600, 1);
  }
}
const _hf = new V3();
