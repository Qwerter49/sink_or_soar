/* Tired hands in career mode (energy: ENERGY in src/modes/career.js): below FROM energy what you ask of the bar reaches it later and more slowly. At 20 you
   hardly notice, at 10, the least a flight takes, it is plain.
     own()     before the controls are read: gives readInput (src/input/devices.js) the bar as rested hands would hold it, which it goes on from
     lag(dt)   after it: puts the bar where tired hands have it, first a wait, then an easing toward what you ask
   Neither changes anything while you are not tired, on the ground, or outside career mode's flights at Lookout.
   It works in seconds of flight, not of yours, so that a tired flight is no harder at 5x. It never makes the input weaker; the cold does that (src/sim/cold.js),
   and the two add up.
   To change: from where in FROM, how much in LAG, how suddenly it comes on in CURVE.
   Uses: util/util.js, modes/career.js; once the game runs: app/run-state.js (state), app/main-loop.js (simRepeats), input/input-state.js (input).
   Used by: app/main-loop.js (flyStep), ui/career-ui.js. Tests: tests/career.cjs energy. */
(function () {
  'use strict';
  const FROM = 30, // energy
    PLAIN = 10, // energy at which it is as slow as LAG says
    MOST = 1.25, // on a long flight that leaves you with less: so many times as far down as PLAIN
    CURVE = 1.6,
    LAG = { wait: 0.25, ease: 0.4 }; // s
  // How slow your hands are: 0 not at all, 1 at PLAIN
  const slow = energy => SW.util.clamp((FROM - energy) / (FROM - PLAIN), 0, MOST) ** CURVE;

  const asked = [], // where rested hands had the bar lately: { t, r, p }, oldest first. Empty while you are not tired
    out = { r: 0, p: 0 }; // where tired ones have it
  let t = 0;
  function own() {
    if (!asked.length) return;
    // (something else has moved the bar since, such as the start of a run: go on from there)
    if (input.roll !== out.r || input.pitch !== out.p) asked.length = 0;
    else ({ r: input.roll, p: input.pitch } = asked[asked.length - 1]);
  }
  function lag(dt) {
    const k = ['ready', 'launch', 'flying'].includes(state) ? slow(SW.career.energyNow()) : 0;
    if (!k) {
      asked.length = 0;
      return;
    }
    if (!asked.length) Object.assign(out, { r: input.roll, p: input.pitch });
    dt *= simRepeats() * gamePace;
    t += dt;
    asked.push({ t, r: input.roll, p: input.pitch });
    while (asked.length > 1 && asked[1].t <= t - LAG.wait * k) asked.shift();
    const by = 1 - Math.exp(-dt / (LAG.ease * k));
    out.r += (asked[0].r - out.r) * by;
    out.p += (asked[0].p - out.p) * by;
    input.roll = out.r;
    input.pitch = out.p;
    input.snapR *= Math.max(0, 1 - k); // (no flicks either)
    input.snapP *= Math.max(0, 1 - k);
  }

  SW.tired = { FROM, LAG, slow, own, lag };
})();
