/* Flying at 10x and 20x sim speed. The glider answers in its own seconds, 10 or 20 of them to one of yours, so two things need help there:

   The bar (called by readInput, src/input/devices.js). A tenth of a second on a key is 2 s of flight at 20x, enough for half a circle. So near the
     middle the bar moves the wing much less than at the normal speed, and full bar still gives the full bank to circle with:
     roll(r), pitch(p)   what the bar is worth, -1 .. 1, for what the hands ask
     keyStart, keyRush   a roll key starts softer than at the normal speed, and is at its full amount sooner
     follow              how quickly the bar comes to where the hands have it, 1/s of real time
     on()                while it is true, a bar pushed all the way out flies as slowly as the wing can, without a stall (pitchFromBar,
                         src/sim/flight.js)
   Back to 1x before a crash: look(dt), once a frame before the flight moves on dt s of its own time. It follows the path ahead, both turning on
     as now and straight on, and when that meets the ground, trees, buildings or cables it sets the normal speed. Coming down on a landing
     area it does so earlier, so there is time to get upright and flare.

   To tune it: NEAR and CURVE for the bar, AHEAD for how early the speed drops.
   Uses: util/util.js; once the game runs: app/run-state.js (state), app/main-loop.js (simSpeed, SW.setSimSpeed), sim/flight-state.js (S, _r, TURN),
     config/gliders.js (GL), sim/flight.js (pullDive), sim/landing.js (landArea), sim/wind.js (windHere, wind, turb),
     input/devices.js (pad), ui/hud.js, world/engine-world.js (E).
   Used by: app/main-loop.js, input/devices.js, sim/flight.js. Tests: tests/fast-time.cjs. */
(function () {
  'use strict';
  const { clamp, lerp } = SW.util;
  const FROM = 10; // the slowest sim speed that gets any of this
  // Each: [at 10x, at 20x]
  // The bar's amount v becomes NEAR x v near the middle, so that a small nudge still counts, and v to the power CURVE on top toward the end.
  // Higher CURVE: finer in the middle of the travel and steeper near the end.
  const NEAR = { roll: [0.08, 0.04], pitch: [0.3, 0.25] },
    CURVE = { roll: [2.6, 3.2], pitch: [1.6, 2] };
  const AHEAD = {
    turning: 10, // s of flight: how far ahead the path is followed as it bends now...
    straight: 5, // ...straight on, as if the wings went level now...
    landing: 12, // ...and either way over a landing area
    step: 0.4, // s between the points looked at
    room: 6 // m: a path that comes this close to something counts as a crash
  };

  const on = () => simSpeed >= FROM && state === 'flying';
  const at = pair => lerp(pair[0], pair[1], clamp((simSpeed - 10) / 10, 0, 1));
  const bend = (v, axis) => {
    if (!on()) return v;
    const near = at(NEAR[axis]);
    return near * v + (1 - near) * Math.sign(v) * Math.abs(v) ** at(CURVE[axis]);
  };

  const p = new THREE.Vector3(),
    air = { x: 0, z: 0 };
  // Free room at p, m
  const room = () => Math.min(p.y - 1.9 - E.groundAt(p.x, p.z), E.treeClear(p), E.boxClear(p), E.cableClear(p));
  let pulled = 0; // how far the hands pull the bar in, 0 .. 1, before roll() and pitch() make it finer
  /* m/s up: how the glider goes on. A bar held well in only sets a speed at 10x and 20x, but at 1x it dives (pitchFromBar), so that dive is
     what has to fit in. */
  const upward = () => {
    const dive = Math.max(S.v, GL.vFast) * Math.sin(Math.min(GL.dive * DEG, GL.maxDn));
    return Math.min(S.vel.y - turb.w, lerp(S.vel.y - turb.w, -dive, pullDive(pulled)));
  };
  /* Does the path of the next secs s come too close to something? turn: rad/s, + to the right, 0 = straight on. now: the room there is already.
     Low over the trees less room is enough, or the speed could never be used there. */
  function meets(secs, turn, now) {
    const least = Math.min(AHEAD.room, now * 0.6),
      dt = AHEAD.step,
      c = Math.cos(turn * dt),
      s = Math.sin(turn * dt);
    let vx = S.vel.x,
      vz = S.vel.z;
    const vy = upward();
    p.copy(S.pos);
    for (let t = 0; t < secs; t += dt) {
      p.x += (vx + air.x) * dt;
      p.y += vy * dt;
      p.z += (vz + air.z) * dt;
      if (room() < least) return true;
      [vx, vz] = [vx * c - vz * s, vx * s + vz * c];
    }
    return false;
  }
  function look(dt) {
    if (!on() || S.ldT > 0) return; // (the dive off the launch always points at the hill)
    windHere(S.pos, wind);
    air.x = wind.x * S.gradK;
    air.z = wind.z * S.gradK;
    p.copy(S.pos);
    const now = room(),
      low = landArea() ? AHEAD.landing : 0,
      turn = (-G * _r.y * TURN) / Math.max(S.v, 7);
    if (!meets(Math.max(low, AHEAD.turning) + dt, turn, now) && !meets(Math.max(low, AHEAD.straight) + dt, 0, now)) return;
    SW.setSimSpeed(1);
    pad.was = 1; // (a held button: letting go of it does not bring the old speed back)
    showFlash('NORMAL SPEED · GROUND AHEAD', low ? '' : 'bad');
    beep(520, 0.12, 0.1);
  }

  SW.fastTime = {
    FROM,
    AHEAD,
    on,
    look,
    roll: r => bend(r, 'roll'),
    pitch(v) {
      pulled = Math.max(0, v);
      return bend(v, 'pitch');
    },
    keyStart: 0.3,
    keyRush: 2.5,
    follow: 20
  };
})();
