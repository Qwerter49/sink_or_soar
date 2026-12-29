/* The wind of the full summer day at Lookout: how the wind pick is spread over the day and over the heights, and the night wind that runs
   down the mountain (docs/FULL-DAY.md, "Wind and roughness"). The numbers by the hour are curves in src/sim/day.js; this file says what they do.
   In every other flight (Midday) nothing here changes anything: wind.js asks it only while a Full day is on, or gets a plain 1 or 0.

   The day's wind has two parts:
     1. The pick (None .. Very strong) is the average at launch from 2 to 4 PM. Any other hour has a share of it (`wind`), and the valley floor
        a share of what blows at launch (`valley`): the morning air lies still down there until the sun has stirred it up.
        How much it swells and swings follows `gusts`, and never dies quite (SWELL).
     2. The night wind (`night`): cool air that runs down every slope, so at launch it comes from behind, on every wind pick. It is a thin
        layer over the slope (NIGHT.deep), and it sinks with the ground: over Lookout's face the air goes down with it. It comes in puffs,
        with lulls between them that a pilot can wait for.
        Not every morning has it (MORNINGS in modes/full-day.js): on some the slope is calm, and on some `night` is below 0, and the same layer of
        air moves up the slope instead: a light headwind.

   At any hour from about 10 the day's wind can swing round to a cross or a tail wind for a while: when, and how far, is src/sim/day-weather.js.
   launchable() says whether the wind at launch lets anybody go.

   To change: the hours in day.js; how thick the night wind is and which slopes have it in NIGHT.
   Uses: util/util.js, sim/day.js; once the game runs: world/engine-world.js (E.world.slopeAt, gridH), sim/wind.js (windAt, windEase, WLEVELS, MPH), sim/flight-state.js (S).
   Used by: sim/wind.js, sim/launch.js, sim/flight.js, world/ridge-lift.js, world/worlds/site-air.js, world/worlds/lookout.js,
     render/ultra/tree-air.js, ui/setup-area.js, dev/dev-screen.js. */
(function () {
  'use strict';
  const { clamp, lerp, smooth } = SW.util,
    day = SW.day;

  const SWELL = 0.2, // the share of the wind's swells and swings that is left in the smoothest hour
    NIGHT = {
      deep: [25, 90], // m over the ground: full up to the first, gone at the second
      slope: [0.03, 0.15], // rise per metre: ground flatter than the first has none, as steep as the second all of it
      steepest: 0.45, // rise per metre: over a cliff the air does not sink faster than on this slope
      // How it comes and goes, as waves of the wind's clock: [share of it, rad/s]. A lull about every 27 s, and puffs of 9 s
      puffs: [
        [0.16, 0.23],
        [0.14, 0.71]
      ]
    };

  /* The steady speed at a height, from the speeds of a midday with the same pick (all m/s): here, at launch and on the valley floor.
     low: 1 on the valley floor .. 0 at the height of launch and over it. */
  const speedAt = (here, launch, floor, low) => {
    const D = day.now;
    return D.wind * (here + low * (D.valley * launch - floor));
  };
  // How much of the wind's swells, gusts and swings there is now: 1 at midday and at the peak of a Full day.
  const swell = () => lerp(SWELL, 1, day.now.gusts);

  // How strong the puffs are right now, x the night wind: about 0.7 in a lull .. 1.3.
  const puff = clock => NIGHT.puffs.reduce((sum, [share, pace]) => sum + share * Math.sin(clock * pace), 1);
  /* The night wind over ground that rises gx, gz per metre (toward +x, +z), up m over it, at `clock` on the wind's clock.
     Writes the way the air moves to `out`: x, z along the ground, y up (it is sinking, so below 0), m/s. A morning's light headwind: the other way. */
  const run = { x: 0, y: 0, z: 0 };
  function nightOver(gx, gz, up, clock, out = run) {
    const slope = Math.hypot(gx, gz),
      speed = day.now.night * smooth(NIGHT.slope[0], NIGHT.slope[1], slope) * smooth(NIGHT.deep[1], NIGHT.deep[0], up) * puff(clock);
    out.x = slope > 0 ? (-gx / slope) * speed : 0;
    out.z = slope > 0 ? (-gz / slope) * speed : 0;
    out.y = -Math.min(slope, NIGHT.steepest) * speed;
    return out;
  }

  /* Adds an air movement (x, z in m/s) to a wind { x, z, speed, from } and works out its speed and direction again. from: where it comes from,
     deg clockwise from the launch heading, as in wind.js. */
  function add(wind, x, z) {
    const { dx, dz } = SW.engine.world.start; // the launch heading
    wind.x += x;
    wind.z += z;
    wind.speed = Math.hypot(wind.x, wind.z);
    if (wind.speed > 1e-6) wind.from = (Math.atan2(wind.x * dz - wind.z * dx, -wind.x * dx - wind.z * dz) * 180) / Math.PI;
    return wind;
  }
  // Adds the night wind of a place to the wind there.
  function addNight(wind, x, y, z, clock) {
    const E = SW.engine,
      hill = E.world.slopeAt && E.world.slopeAt(x, z);
    if (!hill) return wind;
    const { x: vx, z: vz } = nightOver(hill.gx, hill.gz, y - E.gridH(x, z), clock);
    return add(wind, vx, vz);
  }

  /* Where you stand on the ramp goes by the wind pick: the stronger, the closer to the edge (world/worlds/lookout.js). In a Full day it goes by
     the wind that blows when you step onto the ramp. stepUp(level) finds the pick that is closest to it; standFor(level) is the one to go by. */
  let stood = null;
  function stepUp(level) {
    const speed = pick => windEase(pick.mph * MPH),
      { veer, aim } = day.now, // (a wind that has turned to the side or behind holds nobody at the edge)
      now = day.now.wind * speed(WLEVELS[level]) * lerp(1, Math.cos((aim * Math.PI) / 180), veer) - day.now.night,
      off = WLEVELS.map(pick => Math.abs(speed(pick) - now));
    stood = off.indexOf(Math.min(...off));
  }
  const standFor = level => (day.on && stood !== null ? stood : level);

  // The steady wind at launch now, without its swells and gusts, written into out: { x, z, speed, from }.
  function atLaunch(out) {
    const { x, z } = SW.engine.world.start,
      y = S.launchG + 3;
    return addNight(windAt(y, out, true), x, y, z, 0);
  }

  /* Can a careful pilot launch in the day's wind now? Not with it from behind or strong across. Its steady part counts, without the night wind:
     what that does to a launch is each pilot's own risk (src/sim/tail-launch.js). */
  const NO_LAUNCH = { behind: 0.9, cross: 3 }, // m/s
    ramp = {};
  function launchable() {
    const { speed, from } = windAt(S.launchG + 3, ramp, true),
      a = (from * Math.PI) / 180;
    return speed * Math.cos(a) > -NO_LAUNCH.behind && Math.abs(speed * Math.sin(a)) < NO_LAUNCH.cross;
  }
  // The hour nearest to `hour` at which it can, from 10 AM to 7 PM; `hour` itself when there is none.
  function launchHour(hour) {
    const keep = day.hour,
      opens = h => h >= 10 && h <= 19 && (day.start(h), launchable());
    let found = hour;
    for (let off = 0; off < 9; off += 0.1) {
      const h = [hour + off, hour - off].find(opens);
      if (h === undefined) continue;
      found = h;
      break;
    }
    day.start(keep);
    return found;
  }

  /* How much rougher than the open air the landing field is, as an addition to its rotor. tw: its rotor at midday (added to 1, times the wind's own
     roughness); near: 1 over the field .. 0 outside. `field` and `gusts` say how rough both are, against midday. */
  const fieldRotor = (tw, near) => (day.now.gusts > 0 ? tw + (day.now.field / day.now.gusts - 1) * near * (1 + tw) : tw);

  SW.dayWind = { speedAt, swell, nightOver, addNight, atLaunch, launchable, launchHour, fieldRotor, stepUp, standFor, NIGHT };
})();
