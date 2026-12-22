/* Loop / barrel-roll detection and trick awards.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: config/gliders.js, sim/flight-state.js, app/run-state.js, app/shared.js, audio/audio.js.
   Used by: app/run-state.js, sim/flight.js, sim/wingover.js, sim/scoring.js.
*/
'use strict';
function trackTricks(dt, pr, rr) {
  if (pr > (GL.arcade ? 0.9 : 0.5) && (GL.arcade || S.loopOn)) S.loopAcc += pr * dt;
  else S.loopAcc = Math.max(0, S.loopAcc - dt * 1.5);
  if (S.loopAcc > Math.PI * 1.9) {
    S.loopAcc = 0;
    score.loops++;
    if (ffOn()) ffTrick('loop');
    else award('LOOP', 800, 1);
  }
  if (!GL.arcade && !GL.canRoll) return; // no barrel rolls on the Wills Wing gliders (the RX rolls: GL.canRoll)
  if (Math.abs(rr) > (GL.arcade ? 2 : GL.rollMax * 0.75)) S.rollAcc += rr * dt;
  else S.rollAcc *= Math.exp(-dt * 2);
  if (Math.abs(S.rollAcc) > Math.PI * 1.9) {
    S.rollAcc = 0;
    score.rolls++;
    if (ffOn()) ffTrick('roll');
    else award('BARREL ROLL', 500, 0.5);
  }
}
// Wingover (src/sim/wingover.js): counted when the wing has climbed, swung round over the top and is diving out the other way; linked ones build a chain.
function awardWingover(chain) {
  score.wos = (score.wos || 0) + 1;
  if (ffOn()) ffTrick('wingover', chain);
  else award(chain > 1 ? `WINGOVER x${chain}` : 'WINGOVER', 300 + 100 * Math.min(chain - 1, 5), 0.5);
}
/* Freestyle repeats (scoring audit, 2026-12-18): the same trick again in one combo is worth less each time (x0.8, down to x0.2), and
     raises the multiplier less, so an endless wingover chain in ridge lift no longer piles up at x10. Mixing tricks and swoops pays.
     The count starts over when the combo banks or is lost (bankCombo / crash, src/sim/scoring.js). */
let trickReps = {};
function award(name, pts, multUp) {
  if (freestyle()) {
    const k = name.replace(/ x\d+$/, ''),
      n = (trickReps[k] = (trickReps[k] || 0) + 1),
      f = Math.max(0.2, Math.pow(0.8, n - 1));
    pts = Math.round(pts * f);
    multUp *= f;
  }
  score.mult = Math.min(10, score.mult + multUp);
  score.combo += pts * score.mult;
  score.outT = 0;
  if (freestyle())
    hlMark(/^LOOP/.test(name) ? 'loop' : /ROLL/.test(name) ? 'roll' : 'wo', name, pts * score.mult, {
      chain: +((name.match(/x(\d+)$/) || [])[1] || 1)
    }); // (the highlight reel, src/modes/highlights.js)
  showFlash(`${name}  +${fmtN(pts * score.mult)}`, 'trick');
  beep(990, 0.1, 0.15);
  setTimeout(() => beep(1480, 0.16, 0.15), 100);
  vibrate(40);
}
