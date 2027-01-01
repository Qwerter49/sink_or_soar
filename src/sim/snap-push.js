/* The snap push-out: the bar thrown all the way out, fast, brings the nose up at once and the speed down to just over the stall in about a second. The
   bar pulled all the way in right after it snaps the nose down, and the speed comes back quickly (docs/PHYSICS.md, "Snap push-out").
   A push that is slower or not as far is not one, and flies as ever (Pushed out, same place).

   What counts as one (FLICK):
     finger, tilt, stick   nearly the whole way out within a moment of real time
     keys                  they can't be fast: two quick taps on the push-out key, the second one held
   How it works:
     watch(...)     once a frame, from readInput: where the pilot wants the bar. Returns { p, fast }: the same (on the keys it may be further), and whether
                    the bar follows at its quickest
     pitchRate(...) once a flight step: the nose, as long as a snap is on, otherwise what it was given
     quick()        the nose is being snapped down: limitDive lets it get to the steepest dive sooner
     speedUp()      m/s per s on top of gravity while it goes down. It is paid for in height (updateVertical), so no height is ever won by it
   S.snapUp   s since the push, 0: none. S.snapAgo   s since it was over. S.snapDown   s since that began, 0: no
   Cleared by resetPilot (src/app/run-state.js).
   Not upright, just off the ramp, on final, at the training hills, on the Alpha, on the monkey bar, in a bank or a turn, in a wingover, loop or spin, when fast
   (a push is a zoom there), and not above 1x.
   To change: FLICK (how easily it happens), UP and DOWN (how hard it is).
   Uses: util/util.js; once the game runs: sim/flight-state.js (S, V_STALL, _u), sim/flight.js (finalK, OFF_RAMP_S), sim/wind.js (turb), sim/ground-effect.js (nearSink), sim/wingover.js (WO),
     sim/monkey-bar.js, sim/autopilot.js, sim/launch.js (staysUpright), input/input-state.js.
   Used by: input/devices.js, sim/flight.js. Test: npm run snap-push. */
(function () {
  'use strict';
  const { clamp, lerp, smooth } = SW.util,
    RAD = Math.PI / 180,
    NEVER = 99; // s

  const FLICK = {
      out: 0.95, // of the travel of finger, phone or stick: as far out as this...
      way: 0.8, // ...and so much of the travel...
      finger: 0.15, // s: ...within this,
      tilt: 0.2, // for a phone that is tipped,
      stick: 0.1, // for a thumb on a stick, which is faster
      tap: 0.25, // s: a first tap on the key no longer than this...
      again: 0.3 // ...and the second one no later after it
    },
    UP = {
      nose: 30, // deg over the horizon
      kick: [16, 0.15, 0.35], // deg: at least this high at first, until the second (s), gone at the third. A slow glider has little speed to lose
      to: 1.07, // x stall speed: the speed it stops at...
      soon: 0.3, // s: ...and how hard it goes for it. Lower is harder
      ahead: 0.3, // s: it goes by the speed of so long from now, because the path follows the nose late
      rate: 3, // rad/s at most
      gain: 8,
      fastest: 1.3, // x trim speed: faster than this a push is a zoom, as ever
      bank: 40, // deg: banked more than this, or with more roll than...
      roll: 0.35, // ...this it is none
      least: 0.35, // s for the bar to get out there
      lasts: 2 // s: after that a bar still held out does what a full push does: it stalls
    },
    DOWN = {
      within: 1.6, // s after the push in which the pull has to come
      pull: [0.15, 0.5], // of the bar's travel: from here on, and wholly from there
      rate: 3, // rad/s at most
      gain: 7,
      more: 4, // m/s per s
      until: 1.35, // x trim speed
      lasts: 2 // s
    },
    EASY = { nose: 16, lasts: 3 }; // let go after it: for so many s the nose goes no further down than this (deg), which is no dive

  /* ---------- The bar ---------- */
  const past = []; // where the finger, the phone or the thumb was, the last moments: [s ago, travel]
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
  function thrown(at, within, dt) {
    for (const q of past) q[0] += dt;
    while (past.length && past[0][0] > within + 1e-6) past.shift();
    const hit = at <= -FLICK.out && past.some(q => q[1] - at >= FLICK.way);
    past.push([0, at]);
    return hit;
  }
  /* p: the bar the pilot asks for, < 0 out. at: how far the finger, phone or thumb has gone for it, -1 .. 1: the bar itself covers most of its way
     at the end of that, which would make every full push a fast one. key: the pitch key held, -1 out, 1 in, 0 none. by: 'finger', 'tilt' or 'stick'. dt: real s */
  function watch(p, at, key, by, dt) {
    const keys = tapped(key < 0, dt), // (both, always: they keep count)
      flick = thrown(at, FLICK[by], dt) && !key;
    _out.p = p;
    _out.fast = false;
    if (!allowed()) return _out;
    if (
      (keys || flick) &&
      !S.snapUp &&
      !S.snapDown &&
      !(S.snapDone && p < -0.5) &&
      S.v < GL.vTrim * UP.fastest &&
      Math.abs(input.roll) < UP.roll &&
      Math.abs(_r.y) < Math.sin(UP.bank * RAD)
    ) {
      S.snapUp = 1e-3;
      S.snapAgo = 0;
      S.snapDone = true;
    }
    if (p > -0.5 && !keys) S.snapDone = false; // (one push is one snap)
    _out.fast = S.snapUp > 0 || S.snapAgo < DOWN.within || S.snapDown > 0;
    if (_out.fast && key) _out.p = keys || key > 0 ? key : p;
    return _out;
  }

  /* ---------- The nose ---------- */
  function pitchRate(dt, pr, p, gam) {
    if (!allowed()) {
      S.snapUp = S.snapDown = 0;
      S.snapAgo = NEVER;
      return pr;
    }
    const v = Math.max(S.v, 5),
      upright = Math.max(_u.y, 0);
    if (S.snapUp > 0) {
      S.snapUp += dt;
      if (S.snapUp > UP.lasts || (S.snapUp > UP.least && p > -0.6)) S.snapUp = 0;
      S.snapAgo = 0;
    } else S.snapAgo += dt;
    const pull = smooth(...DOWN.pull, p);
    if (pull > 0 && S.snapAgo < DOWN.within && !S.snapDown) S.snapDown = 1e-3;
    if (S.snapDown > 0) {
      S.snapUp = 0;
      S.snapAgo = NEVER;
      S.snapDown += dt;
      if (!(pull > 0) || S.snapDown > DOWN.lasts || S.v > GL.vTrim * DOWN.until) S.snapDown = 0;
      const down = clamp((-GL.maxDn - gam) * DOWN.gain, -DOWN.rate, 0) * upright + turb.pitch;
      return Math.min(pr, lerp(pr, down, pull));
    }
    if (!(S.snapUp > 0))
      return S.snapAgo < EASY.lasts && Math.abs(p) < 0.6 && pull === 0 && !S.pdT
        ? Math.max(pr, clamp((-EASY.nose * RAD - gam) * UP.gain, -UP.rate, 0.5))
        : pr;
    const sink = Math.min(0.9, nearSink(v) / v), // (as a share of the speed: the drag)
      slowing = -G * (S.vdir.y + sink), // m/s per s, now
      missing = V_STALL * UP.to - (S.v + slowing * UP.ahead),
      kick = UP.kick[0] * RAD * smooth(UP.kick[2], UP.kick[1], S.snapUp),
      want = clamp(Math.asin(clamp(-missing / UP.soon / G - sink, -0.5, 0.9)), kick || -1, UP.nose * RAD);
    return clamp((want - gam) * UP.gain, -UP.rate, UP.rate) * upright + turb.pitch;
  }
  const quick = () => S.snapDown > 0;
  const speedUp = () => (S.snapDown > 0 ? DOWN.more * smooth(0, 0.25, S.snapDown) * smooth(GL.vTrim * DOWN.until, GL.vTrim, S.v) : 0);

  SW.snapPush = { FLICK, UP, DOWN, watch, pitchRate, quick, speedUp };
})();
