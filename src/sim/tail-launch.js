/* Launching with the wind from behind, on the morning of a Full day at Lookout (docs/FULL-DAY.md, "Launching with the wind from behind").
   The wing flies on the air that comes at it from the front. On a run off the ramp that is the pilot's own speed, less what comes from behind.
   Too little of it, and the wing leaves the ramp without flying: it stalls, the nose drops, and it falls until it has the speed it missed.
   Below the ramp are 40 m of cliff and then trees, so a little too little costs height and a fright, and much too little ends in the trees.

   How it works:
     carries()   how much wind from behind this glider can make up for on a clean run. The heavier the glider, the less: it takes longer to get
                 going, and it needs more air before it lifts.
     run()       on the run, every frame: how untidy the run is. A nose held high or a low wing brakes, which counts as more wind from behind.
     leave()     at the end of the ramp: the wind from behind, plus the untidiness, less what the wing carries, is how much air is missing
                 (S.missing). None: a launch like any other, a little lower. Some: the wing is slower and stalled, one side of it drops, and it
                 falls until it has its speed back (updateStall in sim/flight.js). Hitting anything then is a blown launch (sim/scoring.js).
     fall()      while it falls: carries the glider on over the edge, as the run did.
     grade()     how risky the wind of the moment is for this glider, for the line on the ramp and at the set-up area.
   The wind comes in puffs with lulls between them (sim/day-wind.js), so waiting for a lull helps, and so does waiting for the sun: the wind from
   behind is gone by 10. In every other flight the wind at launch never comes from behind, and nothing here happens.

   What came out, with an autopilot (share of launches that fly away; in brackets when it waits for a lull; tests/tail-launch.cjs):
     wind from behind, on average    2 mph         3 mph        4 mph    6 mph
     Falcon 4                        94% (100%)    13% (59%)    0%       0%
     Sport 3                         75% (100%)    13% (88%)    0 to 8%  0%
     Litespeed RX                    53% (100%)     3% (3%)     0%       0%

   To change: CARRIES (how much is too much, for which glider), UNTIDY (how much the run matters), FALL (how hard the penalty is).
   Uses: util/util.js, THREE (three.js r128, loaded from index.html); once the game runs: sim/flight-state.js (S, V_STALL), config/gliders.js (GL),
     sim/launch.js (LW), sim/wind.js (wind).
   Used by: sim/launch.js, sim/launch-trouble.js, sim/flight.js, ui/setup-area.js. */
(function () {
  'use strict';
  const { lerp } = SW.util,
    MPH = 0.44704, // m/s
    RAD = Math.PI / 180;

  const CARRIES = {
    light: 1.65 * MPH, // m/s from behind that a glider of `kg` can still make up for...
    kg: 22,
    perKg: 0.06 * MPH // ...and so much less for each kg more: the Falcon 4 weighs 22 kg, the Sport 3 26, the RX 34
  };
  const UNTIDY = {
    nose: [3, 0.12 * MPH], // deg: a nose this far off level costs nothing; m/s for every degree more
    bank: [4, 0.06 * MPH], // the same for the wings
    most: 1.2 * MPH, // m/s: the worst run
    memory: 0.5 // s: how much of the run counts, back from the end of the ramp
  };
  // Up to what share of what the wing carries the wind from behind is no trouble, and up to what share it is a risk. More: don't.
  const GRADE = { fine: 0.6, risky: 1.7 };
  const FALL = {
    from: 0.35 * MPH, // m/s from behind: less is no wind at all
    // For every m/s of air that is missing at the end of the ramp:
    slower: 8, // m/s less speed as it leaves the ramp...
    least: 0.55, // ...but never less than this, x its stall speed
    wait: 0.6, // s longer before the wing can fly again
    bank: [14, 45], // deg more that a wing drops, up to the second
    over: 0.7, // s: in which it drops
    carried: 1.6 // s: how long you go on forward at the speed of the run, which takes you clear of the ramp and the cliff
  };

  let untidy = 0, // m/s, over the last of the run
    carried = 0, // m/s forward over the ground that the wing's own speed no longer gives
    drops = 0; // rad/s: how fast a wing drops, + the left one
  const _drop = new THREE.Quaternion(),
    _ahead = new THREE.Vector3(0, 0, 1);

  const carries = () => Math.max(0.3 * MPH, CARRIES.light - CARRIES.perKg * (GL.kg - CARRIES.kg));

  function run(dt) {
    const over = (deg, [free, cost]) => Math.max(0, Math.abs(deg) - free) * cost,
      now = Math.min(UNTIDY.most, over(S.lA, UNTIDY.nose) + over(S.lB, UNTIDY.bank));
    untidy = S.runD > 1 ? lerp(untidy, now, Math.min(1, dt / UNTIDY.memory)) : now;
  }

  // The wing leaves the ramp with the wind of `behind` m/s from behind. Returns true if it doesn't fly (S.missing: how many m/s are missing).
  function leave(behind) {
    S.missing = behind > FALL.from ? Math.max(0, behind + untidy - carries()) : 0;
    if (!S.missing) return false;
    drop(S.missing, Math.sin(wind.t * 1.7 + LW.ph[3]) < 0 ? 1 : -1, FALL.least);
    return true;
  }
  // `missing` m/s of air are missing: it falls. side: the wing that drops, 1 right; least: x the stall speed, no slower than that (sim/launch-trouble.js too)
  function drop(missing, side, least) {
    S.missing = missing;
    S.stalled = true;
    S.stallT = 0;
    S.stallWait = Math.max(0.1, FALL.wait * missing);
    const slow = Math.max(least * V_STALL, S.v - FALL.slower * missing);
    carried = Math.max(0, S.v - slow);
    S.v = S.prevV = slow;
    drops = (-side * Math.min(FALL.bank[1], FALL.bank[0] * missing) * RAD) / FALL.over;
  }
  // The fall itself, every step of it (moveGlider in sim/flight.js): on over the edge, and one wing down.
  function fall(dt) {
    S.pos.addScaledVector(S.heading, carried * dt);
    carried *= Math.exp(-dt / FALL.carried);
    if (S.airT < FALL.over) S.q.multiply(_drop.setFromAxisAngle(_ahead, drops * dt));
  }

  // How the wind from behind (m/s) looks to this glider's pilot: 'fine', 'risky' or 'no'.
  function grade(behind) {
    const share = behind / carries();
    return share < GRADE.fine ? 'fine' : share < GRADE.risky ? 'risky' : 'no';
  }

  SW.tailLaunch = { carries, run, leave, drop, fall, grade };
})();
