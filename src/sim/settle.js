/* Settling a twitchy glider. A glider that rocks from side to side or up and down is calmed the way a pilot does it: push the bar out a little. It
   slows down, levels its wings and goes mushy: it stays level, shrugs off most bumps and hardly turns, until you pull in a little again.
     twitchy   at least SWINGS swings of the wings (ROLL) or of the nose (NOSE) one way and then the other within WINDOW s. A turn does not
               count (TURNING), however rough the air: pushing out a little is how a circle in a thermal is flown
     starts    the bar PUSH[0] to PUSH[1] out for HOLD s; no wingover starts meanwhile (due). Further out is a stall, or the climb of a wingover
     ends      the bar pulled in past PULL, or let go for LET_GO s (it goes back to trim by itself), or pushed far out; also in a stall, a wingover,
               upright, low over a landing field and when something else flies the glider
   It is off at the training hills, on the Alpha, and at more than 2x sim speed.
   To tune it: SPEED (how slow), BANK (the most bank at full roll), GAIN and MOST (how firmly the wings level), BUMPS (share of the bumps left).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: sim/flight-state.js (S, V_STALL), config/gliders.js (GL), sim/flight.js (finalK, _u), sim/wind.js (turb), sim/ground-effect.js (nearSink),
     sim/wingover.js (WO), sim/launch.js (staysUpright), sim/autopilot.js, input/input-state.js (input), ui/hud.js (showFlash).
   Used by: sim/flight.js (step), sim/wingover.js (due), app/run-state.js (reset).
   Test: tests/stalls.cjs. */
'use strict';
SW.settle = (() => {
  const ROLL = 9 * DEG, // rad: the least swing of the bank that counts
    NOSE = 7 * DEG, // rad: the same for the nose
    WINDOW = 3.5, // s
    SWINGS = 3,
    TURNING = 14 * DEG, // rad: a bank that averages more than this over ~2 s is a turn
    PUSH = [0.1, 0.7],
    HOLD = 0.15, // s
    PULL = 0.05,
    LET_GO = 3, // s
    SPEED = 1.17, // x the stall speed, and never slower than the bar holds pushed out (GL.vSlow)
    BANK = 22 * DEG,
    GAIN = 1.8, // per s
    MOST = 0.7, // rad/s
    CLIMB = 9 * DEG, // the steepest it noses up or down while it slows
    BUMPS = 0.35,
    IN = 2.5, // 1/s: how fast it comes on...
    OUT = 3; // ...and goes
  const axis = () => ({ top: null, side: 0, at: [] });
  let roll = axis(),
    nose = axis(),
    clock = 0,
    lean = 0, // rad: the bank, averaged
    held = 0, // s the bar has been a little out
    free = 0, // s the bar has been let go
    due = false, // it is about to come on
    on = false,
    k = 0, // 0 .. 1: how much of it there is
    told = false;

  function reset() {
    roll = axis();
    nose = axis();
    clock = lean = held = free = k = 0;
    on = due = told = false;
  }
  // Follows an angle (rad) and notes its swings of `least` or more. Returns true when there were enough of them lately.
  function rocks(a, angle, least) {
    if (a.top === null) a.top = angle;
    let d = angle - a.top; // from the end of the last swing, or as far as this one has gone
    d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
    if (d * a.side > 0) a.top = angle;
    else if (Math.abs(d) >= least) {
      if (a.side) a.at.push(clock);
      a.side = Math.sign(d);
      a.top = angle;
    }
    while (a.at.length && a.at[0] < clock - WINDOW) a.at.shift();
    return a.at.length >= SWINGS;
  }
  const allowed = () =>
    state === 'flying' &&
    S.airT > 8 &&
    !WO.on &&
    !GL.tame &&
    !staysUpright() &&
    !S.upright &&
    !S.stalled &&
    !S.loopOn &&
    !S.rollOn &&
    !(S.pdT > 0) &&
    !(simSpeed > 2) &&
    !SW.autopilot.on() &&
    finalK() <= 0;

  // Once a flight step, before the wingover, the roll and the pitch are worked out. Returns k.
  function step(dt, bank, gam) {
    if (dt <= 0) return k;
    clock += dt;
    lean += (bank - lean) * Math.min(1, dt / 2);
    const a = rocks(roll, bank, ROLL), // (both, always: they keep count)
      b = rocks(nose, gam, NOSE),
      p = input.pitch;
    due = false;
    if (!allowed()) {
      on = false;
      held = 0;
      if (WO.on || S.stalled) roll.at.length = nose.at.length = 0; // (its swings are meant)
    } else if (!on) {
      held = p < -PUSH[0] && p > -PUSH[1] ? held + dt : 0;
      due = held > 0 && (a || b) && Math.abs(lean) < TURNING;
      if (due && held > HOLD) {
        on = true;
        free = 0;
      }
    } else {
      free = Math.abs(p) < 0.05 && Math.abs(input.roll) < 0.05 ? free + dt : 0;
      if (p > PULL || p < -PUSH[1] - 0.05 || free > LET_GO) {
        on = false;
        held = 0;
        roll.at.length = nose.at.length = 0;
      }
    }
    k = clamp(k + dt * (on ? IN : -OUT), 0, 1);
    if (S.stalled || WO.on) k = 0;
    if (on && k === 1 && !told && Math.abs(input.roll) > 0.4) {
      told = true;
      showFlash('MUSHING · PULL IN A LITTLE TO TURN');
    }
    if (k > 0) S.vHold = Math.min(S.vHold || 0, Math.max(S.v, GL.vTrim)); // (no dive to remember: it is to slow down)
    return k;
  }
  // The roll rate (rad/s) with the settling in it: wings to level, whatever the airspeed.
  function rollRate(rr, r, bank) {
    return k > 0 ? lerp(rr, clamp((r * BANK - bank) * GAIN, -MOST, MOST) + turb.roll * BUMPS, k) : rr;
  }
  // The pitch rate (rad/s): gently to the glide that holds the slow speed.
  function pitchRate(pr, gam) {
    if (!(k > 0)) return pr;
    const slow = Math.max(GL.vSlow, V_STALL * SPEED),
      glide = Math.asin(clamp(nearSink(Math.max(S.v, 5)) / Math.max(S.v, 5), 0, 0.9)),
      want = -glide + clamp((S.v - slow) * GL.kV * DEG, -CLIMB, CLIMB + glide);
    return lerp(pr, clamp((want - gam) * GAIN, -MOST, MOST) * Math.max(_u.y, 0) + turb.pitch * BUMPS, k);
  }
  return { step, rollRate, pitchRate, reset, on: () => on, due: () => on || due };
})();
