/* Flight state S, flight constants, body axes helper.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js.
   Used by: 32 other files (most of the game).
*/
'use strict';
/* ---------- Flight model ----------
     Quaternion orientation so loops and rolls work. Normal tilt holds a bank and glide angle;
     tilting past 90% gives a continuous roll or a continuous pitch-up (loop).
     Below stall speed the nose drops into a dive on its own until speed is back. */
let TURN = 3.0,
  V_STALL = 10,
  V_RECOVER = 17,
  RUN_SPEED = 17;
const HARD = 0.9,
  RUN_ACCEL = 11;
const SPIN_RATE = 2.3,
  SPIN_SINK = 11,
  SPIN_BANK = 30 * DEG,
  SPIN_EXIT = 1.1; // flat spin
const S = {
  gs: 0,
  vario: 0,
  lift: 0,
  prevV: 0,
  pos: new V3(),
  vel: new V3(),
  vdir: new V3(0, 0, -1),
  q: new Q(),
  v: 0,
  climb: 0,
  maxV: 0,
  stalled: false,
  prox: 99,
  agl: 99,
  loopAcc: 0,
  rollAcc: 0,
  loopOn: false,
  loopTight: 1, // x GL.loopRate (loopEntry, src/sim/flight.js)
  spin: 0,
  spinRec: 0,
  spinAcc: 0,
  heading: new V3(),
  launchG: 0,
  pose: 0
};
const _f = new V3(),
  _u = new V3(),
  _r = new V3(),
  _qa = new Q(),
  AX = new V3(1, 0, 0),
  AZ = new V3(0, 0, 1),
  AY = new V3(0, 1, 0);
const axes = () => {
  _f.set(0, 0, -1).applyQuaternion(S.q);
  _u.set(0, 1, 0).applyQuaternion(S.q);
  _r.set(1, 0, 0).applyQuaternion(S.q);
};
