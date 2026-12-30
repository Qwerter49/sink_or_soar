/* Full VG in a dive: a tight sail is made for the glide, not for turning. With the VG all the way on and speed over trim the roll gets twitchy: the wing
   answers the bar sharply, swings past the bank that was asked for and rocks round it before it settles, and bumps kick it harder.
     how much   0 .. 1 = the glider's own number (GL.vgTwitch, src/config/gliders.js) x how far the VG is on (VG) x the speed over trim (SPEED)
     how        the wing's roll rate follows the rate that is asked for late (LAG), and more is asked for (SHARP): that is what overshoots
     out of it  let some VG off, slow down, or push the bar out a little while it rocks (src/sim/settle.js)
   Off in a wingover, a loop, a barrel roll, a stall, upright, on autopilot, and at more than 2x sim speed.
   To tune it: vgTwitch per glider first. Then SHARP (higher = quicker, and it rocks more) and LAG (higher = slower, wider swings).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: sim/flight-state.js (S), config/gliders.js (GL), sim/vg.js (vgS, vgOn), sim/wind.js (turb), sim/autopilot.js.
   Used by: sim/flight.js (step), app/run-state.js (reset). Test: tests/vg-twitch.cjs. */
'use strict';
SW.vgTwitch = (() => {
  const VG = [0.75, 1], // how far the VG is on: from here, and whole. 3/4 is next to nothing
    SPEED = [1.05, 1.4], // x trim speed: the same
    BANK = [50 * DEG, 80 * DEG], // it goes again in a steeper bank than this, and is gone at the second: it never throws the wing on its back or past what it bears
    SHARP = 2.6, // the asked-for roll rate grows by this much more
    LAG = 0.5, // s
    MOST = 1.2, // the fastest roll grows by this much more
    BUMPS = 1.2; // and so do the bumps
  let rate = 0; // rad/s: how fast the wing rolls by the bar now

  // bank: rad
  function amount(bank = 0) {
    if (!GL.vgTwitch || !vgOn() || simSpeed > 2 || S.upright || S.stalled || S.loopOn || S.rollOn || SW.autopilot.on()) return 0;
    return (
      GL.vgTwitch *
      U.smooth(...VG, vgS.v) *
      U.smooth(GL.vTrim * SPEED[0], GL.vTrim * SPEED[1], S.v) *
      (1 - U.smooth(...BANK, Math.abs(bank)))
    );
  }
  /* The roll rate (rad/s) with the twitch in it. rr: the rate the bar asks for, bumps included. bank: rad. trick: a wingover flies the glider. */
  function rollRate(dt, rr, bank, trick) {
    const k = trick ? 0 : amount(bank),
      asked = rr - turb.roll;
    if (!(k > 0)) {
      rate = asked;
      return rr;
    }
    const most = GL.rollMax * (1 + MOST * k),
      want = clamp(asked * (1 + SHARP * k), -most, most);
    rate += (want - rate) * (1 - Math.exp(-dt / Math.max(1e-3, LAG * k)));
    return rate + turb.roll * (1 + BUMPS * k);
  }
  return { rollRate, amount, reset: () => (rate = 0) };
})();
