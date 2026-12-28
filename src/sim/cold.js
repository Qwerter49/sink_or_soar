/* A pilot who gets cold (docs/FULL-DAY.md, "Temperature and cold"). Only in career mode's daily flying, where warm clothes are sold: everywhere else
   you are dressed for it. Gloves, pants and a jacket each keep some of the cold out (WARMTH), and with all three on you never feel any.

     level   0 warm .. 1 frozen. Over the ridge it moves slowly toward what the temperature round you comes to (feels), and faster back to warm. Below
             the ridge (launch height) there is no cold: what you brought down is gone in seconds. On the ground you warm up at once
     grip    1 .. GRIP_LEFT: the share of what your hands ask of the bar that reaches it, for turning and pushing out (readInput,
             src/input/devices.js). Pulling in always works in full, so that you can get down. Exactly 1 while you are warm
   What you see of it: ice from the edges of the screen, and a line of the HUD (src/render/ice.js, ui/career-ui.js).
   To change: from which temperature you feel it in COMFORT, how fast in SLOW.
   Uses: util/util.js, sim/day.js, sim/temperature.js, modes/career.js and app/run-state.js once the game runs.
   Used by: app/main-loop.js, input/devices.js, render/ice.js, ui/career-ui.js, ui/weather-report.js. Tests: tests/temperature.cjs. */
(function () {
  'use strict';
  const { clamp, smooth } = SW.util;
  const WARMTH = { gloves: 0.2, pants: 0.3, jacket: 0.5 }, // of all the cold there is, how much each keeps out
    COMFORT = 66, // °F: below this you begin to feel cold with none of them on...
    HELPS = 45, // ...and this many degrees lower with all of them, were they not enough at any temperature
    FREEZES = 22, // degrees below comfort at which you end up frozen
    SLOW = { cool: 240, warm: 100, below: 4 }, // s, over the ridge and below it: about two thirds of the way there
    NUMB = [0.2, 0.95], // the levels at which your hands begin to fail, and have failed
    GRIP_LEFT = 0.12;

  // How well a set of clothes keeps you warm, 0..1. kit: { gloves, pants, jacket }, 1 for those you wear
  const warmth = kit => Object.keys(WARMTH).reduce((sum, k) => sum + (kit[k] ? WARMTH[k] : 0), 0);
  // The temperature below which you get cold in them, °F; with all of them on there is none
  const comfort = kit => (warmth(kit) > 0.999 ? -Infinity : COMFORT - HELPS * warmth(kit));
  // How cold you get in the end at a temperature, 0..1
  const feels = (temp, kit) => clamp((comfort(kit) - temp) / FREEZES, 0, 1);
  const gripAt = level => 1 - (1 - GRIP_LEFT) * smooth(NUMB[0], NUMB[1], level);

  const X = (SW.cold = {
    WARMTH,
    level: 0,
    grip: 1,
    warmth,
    comfort,
    feels,
    gripAt,
    // Can you get cold on this flight?
    on: () => SW.day.on && SW.career.on(),
    // °F where you are
    temp: () => SW.temperature.higher(SW.day.now.temp, S.pos.y - SW.dayRivals.LAUNCH),
    // Once a frame. dt: s of flight
    step(dt) {
      if (state === 'paused') return;
      if (state !== 'flying' || !X.on()) X.level = 0;
      else {
        const below = S.pos.y < SW.dayRivals.LAUNCH,
          to = below ? 0 : feels(X.temp(), SW.career.clothes());
        X.level += (to - X.level) * (1 - Math.exp(-dt / (below ? SLOW.below : to > X.level ? SLOW.cool : SLOW.warm)));
      }
      X.grip = gripAt(X.level);
    }
  });
})();
