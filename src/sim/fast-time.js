/* Flying at 10x and 20x sim speed. The glider answers in its own seconds, 10 or 20 of them to one of yours, so these need help there:

   The bar (called by readInput, src/input/devices.js). A tenth of a second on a key is 2 s of flight at 20x, enough for half a circle. So near the
     middle the bar moves the wing much less than at the normal speed, and full bar still gives the full bank to circle with:
     roll(r, dt, keys), pitch(p)   what the bar is worth, -1 .. 1, for what the hands ask. dt: s of real time. keys: r comes from the keys
     keyStart, keyRush   a roll key starts softer than at the normal speed, and is at its full amount sooner
     follow              how quickly the bar comes to where the hands have it, 1/s of real time
     on()                10x or 20x, flying
     noStall()           while it is true, a bar pushed all the way out flies as slowly as the wing can, without a stall (pitchFromBar,
                         src/sim/flight.js): at 10x and 20x, and after a drop to 5x until the bar is let back in
   A circle in a thermal (roll): while the thermal holds the glider (sim/coring.js) the bar is as at the normal speed, up to RING.bank, so that the
     circle goes on when the speed is picked in it. The stick, a finger or the phone set the bank. A key toward the turn tightens the circle bit by
     bit and one against it widens it, until it is left. Hands off for less than RING.wait, as between two taps, changes nothing; then the wings level.
   A turn that runs away (look): the bar held over outside a thermal until the glider spins round on the screen. The speed goes down one step, from 20x
     to 10x and from there to 5x: WILD.
   Back to 1x before a crash: look(dt), once a frame before the flight moves on dt s of its own time. It follows the path ahead, both turning on
     as now and straight on, and when that meets the ground, trees, buildings or cables it sets the normal speed. Coming down on a landing
     area it does so earlier, so there is time to get upright and flare.

   To tune it: NEAR and CURVE for the bar, RING for the circle, WILD for how long a held turn keeps its speed, AHEAD for how early the speed drops.
   Uses: util/util.js; once the game runs: app/run-state.js (state), app/main-loop.js (simSpeed, gamePace, SW.setSimSpeed), sim/flight-state.js (S, _r, _u, TURN),
     config/gliders.js (GL), ui/settings.js (simpleCtl), sim/coring.js, sim/flight.js (pullDive), sim/landing.js (landArea), sim/wind.js (windHere, wind, turb),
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
  const RING = {
    bank: 40 * DEG, // the steepest circle
    from: 12 * DEG, // a wing banked less than this is not circling
    wait: 1, // s of real time with the hands off before the wings level
    tighter: 1.2, // bar a second of real time that a key toward the turn adds...
    wider: 1.5, // ...and one against it takes away
    least: 0.12 // bar: less than this is no circle any more
  };
  const WILD = {
    calm: 120 * DEG, // rad/s on the screen: a turn this slow can be held for good
    most: [240 * DEG, 80 * DEG], // [at 10x, at 20x] rad turned beyond that in one go before the speed goes down
    thermal: 3, // times that in the lift of a thermal, where the turn may be the start of a circle, and in a circle whose lift has ended
    bar: 0.05 // less bar than this lets go of the turn
  };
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
    const near = at(NEAR[axis]) / gamePace; // (a nudge turns as far in a real second at any game speed)
    return near * v + (1 - near) * Math.sign(v) * Math.abs(v) ** at(CURVE[axis]);
  };

  // The circle being flown: dir -1 or 1 (0: none), its bar 0 .. 1, s the hands have been off. left: it was ended, though the thermal still holds.
  const ring = { dir: 0, bar: 0, off: 0, left: false };
  let spun = 0, // rad turned too fast in the turn being held
    slowed = false; // 5x came by itself, and the bar is still pushed out
  const fullBank = () => (simpleCtl() && !GL.tame ? 80 * DEG : GL.bankMax); // what the whole bar asks for (rollRate, src/sim/flight.js)
  function roll(r, dt, keys) {
    const held = SW.coring.held(),
      most = Math.min(1, RING.bank / fullBank()),
      bank = Math.atan2(-_r.y, _u.y),
      hands = Math.abs(r) > 0.02;
    // (once the lift ends, a turn still held goes on no steeper than it was)
    if (held < 0.1) {
      ring.left = false;
      if (!hands) ring.dir = 0;
    } else if (!ring.dir && held > 0.5 && Math.abs(bank) > RING.from && (!ring.left || (hands && r * bank > 0))) {
      ring.dir = Math.sign(bank);
      ring.bar = Math.min(most, Math.abs(bank) / fullBank());
      ring.off = 0;
    }
    if (!ring.dir) return bend(r, 'roll');
    const toward = r * ring.dir;
    ring.off = hands ? 0 : ring.off + dt;
    if (hands && toward < 0) ring.bar -= RING.wider * dt;
    else if (hands) ring.bar = Math.min(most, keys ? ring.bar + RING.tighter * dt : toward);
    if (ring.off > RING.wait || ring.bar < RING.least) {
      ring.dir = 0;
      ring.left = true;
      return bend(r, 'roll');
    }
    return ring.dir * ring.bar;
  }
  // A turn held over at turn rad/s for dt s of flight: has it run away?
  function runsAway(turn, dt) {
    if (Math.abs(input.roll) < WILD.bar || input.roll * turn <= 0 || SW.coring.held() > 0.3) spun = 0;
    else spun += Math.max(0, Math.abs(turn) * dt - (WILD.calm * dt) / (simSpeed * gamePace));
    return spun > at(WILD.most) * (ring.dir || SW.coring.core.w > 0.5 ? WILD.thermal : 1);
  }
  // Another speed than the one picked. A held button: letting go of it does not bring a faster one back.
  function setSpeed(k) {
    SW.setSimSpeed(k);
    pad.was = Math.min(pad.was || 1, k);
    spun = 0;
  }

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
    for (let t = 0; t < secs * gamePace; t += dt) {
      // (as much real warning at any game speed)
      p.x += (vx + air.x) * dt;
      p.y += vy * dt;
      p.z += (vz + air.z) * dt;
      if (room() < least) return true;
      [vx, vz] = [vx * c - vz * s, vx * s + vz * c];
    }
    return false;
  }
  function look(dt) {
    if (!on()) {
      ring.dir = spun = 0;
      ring.left = false;
      if (simSpeed !== 5 || input.pitch > -0.2) slowed = false;
      return;
    }
    if (SW.autopilot.holdsBar()) return; // (a thermal ride looks out for the ground itself)
    if (S.ldT > 0) return; // (the dive off the launch always points at the hill)
    windHere(S.pos, wind);
    air.x = wind.x * S.gradK;
    air.z = wind.z * S.gradK;
    p.copy(S.pos);
    const now = room(),
      low = landArea() ? AHEAD.landing : 0,
      turn = (-G * _r.y * TURN) / Math.max(S.v, 7);
    if (!meets(Math.max(low, AHEAD.turning) + dt, turn, now) && !meets(Math.max(low, AHEAD.straight) + dt, 0, now)) {
      if (SW.autopilot.on() || !runsAway(turn, dt)) return; // (the autopilot looks after its own speed)
      setSpeed(simSpeed > 10 ? 10 : 5);
      slowed = simSpeed === 5;
      showFlash(`${simSpeed}× · HELD TURN`);
      return;
    }
    setSpeed(1);
    showFlash('NORMAL SPEED · GROUND AHEAD', low ? '' : 'bad');
    beep(520, 0.12, 0.1);
  }

  SW.fastTime = {
    FROM,
    AHEAD,
    on,
    noStall: () => on() || slowed,
    look,
    RING,
    roll,
    pitch(v) {
      pulled = Math.max(0, v);
      return bend(v, 'pitch');
    },
    keyStart: 0.3,
    keyRush: 2.5,
    follow: 20
  };
})();
