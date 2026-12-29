/* Coring: a glider that circles in a thermal stays in it. A thermal's middle stands almost still at a given height (it leans with the wind,
   site-air.js), while a glider is carried off by the whole wind, so without this even a perfect circle is blown out of the lift in half a minute.

   How it works, each flight step:
     - While E.liftAt() works out the lift under the glider, the thermals report their middle, radius and climb with note(). begin() clears the
       last report first, and the thermal that counts most at the glider is kept.
     - drift() finds the middle of the circle being flown. Circling steadily, with that inside the thermal, the glider moves with the thermal
       instead of with the wind: up its lean and along as it drifts. A turn off to the side of the core, or wings level, gets the whole wind.
     - At more than 2x sim speed, where a thumb is too slow to center a turn, the circle is also drawn to the middle and is held from farther out.
       Leveling the wings still leaves the thermal.
   Bumps are not touched. Wingovers, stalls, spins, upright flight and the air close to the ground get none of this, and neither does ridge lift
   nor the small punchy pockets off launch.

   To tune it: CORING below.
   Uses: util/util.js (at load); config/gliders.js, sim/flight-state.js (S), app/shared.js, app/main-loop.js (simSpeed) (in flight).
   Used by: sim/flight.js, sim/wind.js, modes/rivals.js, app/run-state.js, world/cloud-air.js, world/worlds/site-air.js. Tests: tests/coring.cjs. */
(function () {
  'use strict';
  const { clamp, lerp, smooth } = SW.util;

  const CORING = {
    turnS: 3, // s: the turn rate is averaged over about this long, so it takes a turn or so to be held and a moment to be let go
    turn: [0.15, 0.4], // rad/s: average turn rate where the hold starts, and where it is whole (a normal thermal turn is about 0.7 to 1)
    inside: [1.05, 0.75], // how far the circle's middle is from the thermal's, in radii: no hold from the first, all of it up to the second
    climb: [0.2, 0.7], // m/s in the thermal's core: one weaker than the first holds nothing, from the second on all of it
    agl: [30, 80], // m over the ground: the same
    afterLaunch: 8, // s after take-off before it starts
    widest: 60, // m: the largest circle radius that is reckoned with
    fast: {
      over: 2, // sim speeds above this one get:
      inside: [1.5, 1.1], // held from farther out,
      pull: 0.12, // and drawn to the middle, by this share of the distance each second...
      most: 3 // m/s: ...but no faster than this
    }
  };
  const REACH = 1.6; // radii: how far from its middle a thermal is noticed
  const JUMP = 25; // m/s: a middle that moves faster than this has started again somewhere else

  // The thermal that counts most at the glider: which one, its middle (x, z), radius (m) and climb in the core (m/s).
  const best = { of: null, x: 0, z: 0, r: 1, climb: 0, w: 0 },
    last = { of: null, x: 0, z: 0 }; // where its middle was a step ago
  let turn = 0, // rad/s, averaged, + and - for the two directions
    heading = null, // rad, a step ago
    hold = 0; // 0 carried by the wind .. 1 moving with the thermal

  function begin() {
    best.of = null;
    best.w = 0;
  }
  // A thermal (of: any object that stays the same for it) with its middle at (x, z) at the height asked for, u radii away from the point.
  function note(of, x, z, r, climb, u) {
    const w = climb * smooth(REACH, 0.3, u);
    if (w <= best.w) return;
    best.of = of;
    best.x = x;
    best.z = z;
    best.r = r;
    best.climb = climb;
    best.w = w;
  }
  function reset() {
    begin();
    last.of = heading = null;
    turn = hold = 0;
  }

  /* Changes the wind that carries the glider, out ({ x, z }, m/s), into what carries it while coring. free: false when the pilot is not simply
     flying (a wingover, a stall, upright). Once a step, after the lift was asked for. */
  function drift(dt, out, free) {
    if (dt <= 0) return;
    const now = Math.atan2(S.vdir.x, S.vdir.z);
    if (heading !== null) {
      let d = now - heading;
      d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
      turn += (d / dt - turn) * Math.min(1, dt / CORING.turnS);
    }
    heading = now;
    // how the thermal's middle moves, as seen at the glider's height
    let vx = 0,
      vz = 0,
      known = best.of !== null && last.of === best.of;
    if (known) {
      vx = (best.x - last.x) / dt;
      vz = (best.z - last.z) / dt;
      known = Math.hypot(vx, vz) < JUMP;
    }
    last.of = best.of;
    last.x = best.x;
    last.z = best.z;
    hold = 0;
    if (!known || !free || S.airT < CORING.afterLaunch) return;
    const rate = Math.abs(turn),
      level = Math.hypot(S.vdir.x, S.vdir.z) || 1;
    if (rate <= CORING.turn[0]) return;
    // from the middle of the circle to the middle of the thermal, m
    const radius = Math.min(CORING.widest, (S.v * level) / rate) * Math.sign(turn),
      dx = best.x - (S.pos.x + (S.vdir.z / level) * radius),
      dz = best.z - (S.pos.z - (S.vdir.x / level) * radius),
      off = Math.hypot(dx, dz),
      fast = simSpeed > CORING.fast.over;
    hold =
      smooth(...CORING.turn, rate) *
      smooth(...(fast ? CORING.fast : CORING).inside, off / best.r) *
      smooth(...CORING.climb, best.climb) *
      smooth(...CORING.agl, S.agl);
    if (fast && off > 0) {
      const pull = clamp(off * CORING.fast.pull, 0, CORING.fast.most) / off;
      vx += dx * pull;
      vz += dz * pull;
    }
    out.x = lerp(out.x, vx, hold);
    out.z = lerp(out.z, vz, hold);
  }

  // Something else than flying (the rails of sim/thermal-ride.js) has turned the glider's heading, atan2(x, z), by a rad.
  const turned = a => {
    if (heading !== null) heading += a;
  };
  SW.coring = { turned, CORING, begin, note, drift, reset, held: () => hold, core: best };
})();
