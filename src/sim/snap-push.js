/* The snap push-out: at trim speed the bar thrown right out and, at once, pulled right in. The nose comes up a few degrees for a moment, as it does in
   any push, and then snaps down to the steepest dive, and the speed comes quickly (docs/PHYSICS.md, "Snap push-out"). It never climbs.
   The push by itself is no more than a push (Pushed out, same place): only the pull right after it makes the two a snap.

   What counts as one (FLICK):
     finger, tilt, stick   nearly the whole way out and then nearly the whole way in, both within a moment of real time
     keys                  they can't be thrown: two quick taps on the push-out key, then the pull-in key
   How it works:
     watch(...)     once a frame, from readInput: where the pilot wants the bar. Returns { p, fast }: the same (on the keys it may be further), and whether
                    the bar follows at its quickest
     pitchRate(...) once a flight step: the nose, as long as a snap is on, otherwise what it was given
     quick()        the nose is being snapped down: limitDive lets it get to the steepest dive sooner
     speedUp()      m/s per s on top of gravity while it goes down. It is paid for in height (updateVertical), so no height is ever won by it
   S.snapDown   s since the nose began to snap down, 0: no. Cleared by resetPilot (src/app/run-state.js).
   Not upright, just off the ramp, on final, at the training hills, on the Alpha, on the monkey bar, in a bank or a turn, in a wingover, loop or spin, away from
   trim speed, and not above 1x.
   To change: FLICK (how easily it happens), DOWN (how hard it is).
   Uses: util/util.js; once the game runs: sim/flight-state.js (S, _u), sim/flight.js (finalK, OFF_RAMP_S), sim/wind.js (turb), sim/wingover.js (WO),
     sim/monkey-bar.js, sim/autopilot.js, sim/launch.js (staysUpright), input/input-state.js.
   Used by: input/devices.js, sim/flight.js. Test: npm run snap-push. */
(function () {
  'use strict';
  const { clamp, lerp, smooth } = SW.util,
    RAD = Math.PI / 180,
    NEVER = 99; // s

  const FLICK = {
      // Shares of the longest way: 110 px of finger, 24 degrees of tilt, the whole stick (input/devices.js). A full push-out is there from 0.63 (0.67 tilted)
      from: -0.15, // the bar is about at rest...
      out: 0.8, // ...and this far out...
      throw: 0.3, // s: ...within this,
      in: 0.8, // then this far in...
      pull: 0.5, // s: ...within this
      speed: [0.88, 1.15], // x trim speed, as the push begins
      bank: 40, // deg: banked more than this, or with more roll than...
      roll: 0.35, // ...this it is none
      tap: 0.25, // s: a first tap on the key no longer than this...
      again: 0.3, // ...the second one no later after it...
      then: 0.5, // ...and the pull-in key no later after that
      keys: 0.7 // of the bar's travel: how far out the second tap has it at once. A key held alone takes a second for that
    },
    DOWN = {
      pull: [0.15, 0.5], // of the bar's travel: from here on the nose goes down for it, and wholly from there
      rate: 3, // rad/s at most
      gain: 7,
      more: 4, // m/s per s
      until: 1.35, // x trim speed
      lasts: 2 // s
    };

  /* ---------- The bar ---------- */
  const rest = { ago: NEVER }, // s since the bar was last about at rest, or in
    thrown = { ago: NEVER, done: false }; // s since it was thrown out. done: this push has counted already
  const tap = { on: false, held: 0, since: 9, twice: false };
  const _out = { p: 0, fast: false };
  const allowed = () =>
    state === 'flying' &&
    simSpeed === 1 &&
    !GL.tame &&
    !staysUpright() &&
    !S.upright &&
    !S.stalled &&
    !S.spin &&
    !S.loopOn &&
    !S.rollOn &&
    !WO.on &&
    !SW.monkey.on() &&
    !SW.autopilot.on() &&
    !(S.ldT0 && S.airT < OFF_RAMP_S) &&
    finalK() <= 0;
  const atTrim = () =>
    S.v > GL.vTrim * FLICK.speed[0] &&
    S.v < GL.vTrim * FLICK.speed[1] &&
    Math.abs(input.roll) < FLICK.roll &&
    Math.abs(_r.y) < Math.sin(FLICK.bank * RAD);
  // Two quick taps on the push-out key: true while the second is held
  function tapped(key, dt) {
    if (key && !tap.on) {
      tap.twice = tap.held > 0 && tap.held <= FLICK.tap && tap.since <= FLICK.again;
      tap.held = 0;
    }
    if (key) tap.held += dt;
    else {
      tap.since = tap.on ? 0 : tap.since + dt;
      tap.twice = false;
    }
    tap.on = key;
    return tap.twice;
  }
  /* p: the bar the pilot asks for, < 0 out. at: how far the finger, phone or thumb has gone for it, -1 .. 1: the bar itself is right out after about
     two thirds of that, which would make small moves count. key: the pitch key held, -1 out, 1 in, 0 none. dt: real s */
  function watch(p, at, key, dt) {
    const keys = tapped(key < 0, dt); // (always: it keeps count)
    rest.ago = at >= FLICK.from ? 0 : rest.ago + dt;
    if (!rest.ago) thrown.done = false;
    thrown.ago += dt;
    _out.p = p;
    _out.fast = S.snapDown > 0;
    if (!allowed()) {
      thrown.ago = NEVER;
      return _out;
    }
    if (keys) {
      if (atTrim()) thrown.ago = 0;
      if (!thrown.ago) _out.p = Math.min(p, -FLICK.keys);
    } else if (!key && at <= -FLICK.out && !thrown.done) {
      thrown.done = true; // (one push is one throw, or none)
      if (rest.ago <= FLICK.throw && atTrim()) thrown.ago = 0;
    }
    if (!S.snapDown && (key > 0 ? thrown.ago <= FLICK.then : !key && at >= FLICK.in && thrown.ago <= FLICK.pull)) {
      S.snapDown = 1e-3;
      thrown.ago = NEVER;
      _out.fast = true;
    }
    if (_out.fast && key > 0) _out.p = 1;
    return _out;
  }

  /* ---------- The nose ---------- */
  function pitchRate(dt, pr, p, gam) {
    if (!allowed()) S.snapDown = 0;
    if (!(S.snapDown > 0)) return pr;
    S.snapDown += dt;
    const pull = smooth(...DOWN.pull, p);
    // (the bar needs a moment to come in)
    if ((!(pull > 0) && S.snapDown > 0.4) || S.snapDown > DOWN.lasts || S.v > GL.vTrim * DOWN.until) S.snapDown = 0;
    const down = clamp((-GL.maxDn - gam) * DOWN.gain, -DOWN.rate, 0) * Math.max(_u.y, 0) + turb.pitch;
    return Math.min(pr, lerp(pr, down, pull));
  }
  const quick = () => S.snapDown > 0;
  const speedUp = () => (S.snapDown > 0 ? DOWN.more * smooth(0, 0.25, S.snapDown) * smooth(GL.vTrim * DOWN.until, GL.vTrim, S.v) : 0);

  SW.snapPush = { FLICK, DOWN, watch, pitchRate, quick, speedUp };
})();
