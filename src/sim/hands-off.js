/* Hands off: while you fly straight at trim speed and ask nothing of the bar, time runs very slowly faster, up to PACE.speed. As soon as you steer it goes
   back to normal. Nothing flies the glider here, so in career mode it needs no thermal assistant vario. A mode of sim/autopilot.js, the last one: a
   thermal ride, a best glide or a ridge run takes over from it, at the speed there is.

   It also slows down for what comes up: lift on the path or around you, a turnpoint, the ground, the start of a race (as sim/glide-cruise.js sees them). A tap
   on the screen slows down too, and it stays off until you have steered. A speed that you pick with the buttons is yours.

   To tune it: PACE. Uses: util/util.js, sim/autopilot.js, sim/glide-cruise.js, app/tryouts.js; in flight sim/flight-state.js, config/gliders.js,
     input/input-state.js, input/devices.js (pad). Test: node tests/easy-soaring.cjs idle. */
(() => {
  'use strict';
  const PACE = {
    speed: 5, // the sim speed it goes up to
    soft: [0.22, 2.2], // 1/s: up in about 20 s, down in about 2 (sim/autopilot.js)
    after: 2, // s of real time with quiet hands before it starts
    quiet: 0.15, // the bar this close to its middle counts as no input (a controller: the stick at its middle)
    bank: 12 * DEG, // more is a turn
    trim: [0.85, 1.2], // times the trim speed
    low: 120, // m over the ground, also on the path ahead: normal speed
    slow: 2.5 // s of real time in which it slows down for what is ahead
  };
  let still = 0, // s of real time without input
    off = false; // ended with a tap
  const quiet = h => !pad.steers() && Math.abs(h.roll) < PACE.quiet && Math.abs(h.pitch) < PACE.quiet;
  const level = () => {
    axes();
    return Math.abs(Math.atan2(-_r.y, _u.y)) < PACE.bank;
  };
  // The most speed for what lies ahead
  function most(dt) {
    const { track, untilLow, plain } = SW.cruise.ahead,
      over = track(),
      room = PACE.slow * gamePace; // s of the game at 1x
    let k = Math.min(plain(dt, over, room), untilLow(PACE.speed * room, PACE.low) / room);
    if (onTask() && !SW.xc.started) k = Math.min(k, (SW.xc.START_T - elapsed) / room);
    return clamp(k, 1, PACE.speed);
  }
  function start({ dt }) {
    const real = dt / (gamePace * simSpeed);
    if (!quiet(input) || S.airT < 12) off = false;
    const trim = S.v > GL.vTrim * PACE.trim[0] && S.v < GL.vTrim * PACE.trim[1];
    still = !off && SW.tryouts.on('idle') && simSpeed === 1 && S.airT > 12 && quiet(input) && trim && level() ? still + real : 0;
    if (still < PACE.after) return 0;
    if (most(1) < 1.5) return 0;
    still = 0;
    return PACE.speed;
  }
  const idle = {
    exact: true,
    yields: true,
    leaves: true,
    soft: PACE.soft,
    start,
    frame: dt => (quiet(SW.autopilot.hands) && level() ? most(dt) : 0),
    tap() {
      off = true;
    },
    over() {
      still = 0;
    },
    text: () => `HANDS OFF · ${tapWord()} TO SLOW DOWN`
  };
  SW.handsOff = { PACE, on: () => SW.autopilot.is(idle) };
  SW.autopilot.modes.push(idle); // (after all the others)
  SW.tryouts.add(
    'idle',
    'Hands off, time speeds up',
    'fly straight at trim speed without any input and time runs very slowly faster, up to 5x; steer and it is back to normal'
  );
})();
