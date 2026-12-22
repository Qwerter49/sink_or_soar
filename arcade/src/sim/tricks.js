/* Loop / barrel-roll detection and trick awards.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: config/gliders.js, sim/flight-state.js, app/run-state.js, app/shared.js, audio/audio.js.
   Used by: sim/flight.js.
*/
'use strict';
function trackTricks(dt, pr, rr) {
  if (pr > (GL.arcade ? 0.9 : 0.5) && (GL.arcade || S.loopOn)) S.loopAcc += pr * dt;
  else S.loopAcc = Math.max(0, S.loopAcc - dt * 1.5);
  if (S.loopAcc > Math.PI * 1.9) {
    S.loopAcc = 0;
    score.loops++;
    award('LOOP', 800, 1);
  }
  if (!GL.arcade) return; // no barrel rolls on the Wills Wing gliders
  if (Math.abs(rr) > 2) S.rollAcc += rr * dt;
  else S.rollAcc *= Math.exp(-dt * 2);
  if (Math.abs(S.rollAcc) > Math.PI * 1.9) {
    S.rollAcc = 0;
    score.rolls++;
    award('BARREL ROLL', 500, 0.5);
  }
}
function award(name, pts, multUp) {
  score.mult = Math.min(10, score.mult + multUp);
  score.combo += pts * score.mult;
  score.outT = 0;
  showFlash(`${name}  +${fmtN(pts * score.mult)}`, 'trick');
  beep(990, 0.1, 0.15);
  setTimeout(() => beep(1480, 0.16, 0.15), 100);
  vibrate(40);
}
