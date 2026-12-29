/* The upright flights of career mode (SW.career.upright: the school's first ones at Lookout) go out to the landing field by themselves, at 10x: there is
   nothing to learn on the way, the lesson is flown over the field. FERRY.after s after takeoff the glider turns toward the field and time speeds up; it
   slows down before the field, or while there is still FERRY.least m of height left for a landing pattern, and the wing is in your hands again.

   Steer, pull in or push out, and the wing is yours at once; let go and it goes on. A tap ends it for this flight. The
   other modes of sim/autopilot.js don't fly a pilot who hangs upright.

   To tune it: FERRY. Uses: util/util.js, sim/autopilot.js, sim/glide-cruise.js (ahead), app/tryouts.js; in flight sim/flight-state.js, config/gliders.js,
     input/input-state.js, modes/career.js, the world's landing field (E.world.lz). Test: node tests/easy-soaring.cjs ferry. */
(() => {
  'use strict';
  const FERRY = {
    after: 5, // s of real time after takeoff
    again: 2.5, // s of quiet hands after which it goes on
    speed: 10, // the sim speed
    soft: [1.1, 1.3], // 1/s, up and down (sim/autopilot.js)
    brisk: [1.1, 3], // ...when the hands take over
    slow: 2, // s of real time in which it slows down
    there: 60, // m from the middle of the field: it is over it
    least: 70, // m over the ground, near the field: enough for a pattern
    clear: 18, // m over the slope on the way
    quiet: 0.2, // the bar this close to its middle is no input
    lean: [20 * DEG, 9 * DEG], // the most bank, at 1x and at 10x
    steer: [4, 0.5] // it corrects over this many s of the game, and at least this many real ones
  };
  let wait = FERRY.after, // s of real time until it starts
    was = 0, // S.airT a moment ago
    done = false, // it has been there, or was ended with a tap
    going = false;
  const near = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
  const far = () => Math.hypot(E.world.lz.x - S.pos.x, E.world.lz.z - S.pos.z);
  const quiet = h => Math.abs(h.roll) < FERRY.quiet && Math.abs(h.pitch) < FERRY.quiet;
  const may = () => SW.career.upright() && !staysUpright() && !!E.world.lz && SW.tryouts.on('ferry');

  function start({ dt }) {
    const real = dt / (gamePace * simSpeed);
    if (S.airT < was) done = false;
    if (S.airT < was || S.airT < 0.5) wait = FERRY.after; // (another flight)
    was = S.airT;
    if (done || !may()) return 0;
    wait = quiet(input) || wait > FERRY.again ? wait - real : FERRY.again;
    if (wait > 0 || !quiet(input)) return 0;
    if (far() < 3 * FERRY.there || S.agl < FERRY.clear) return 0;
    going = true;
    ferry.soft = FERRY.soft;
    return FERRY.speed;
  }
  function end(text) {
    going = false;
    if (text) showFlash(text);
    return 0;
  }
  function frame(dt, now, cap) {
    was = S.airT;
    if (!quiet(SW.autopilot.hands)) {
      wait = FERRY.again;
      ferry.soft = FERRY.brisk;
      return end();
    }
    const { track, untilLow } = SW.cruise.ahead,
      over = track(),
      room = FERRY.slow * gamePace, // s of the game at 1x
      left = far() - FERRY.there,
      flat = S.pos.y - E.world.lz.y < FERRY.least + 40, // (down at the field's level: what is left is for the pattern)
      low = untilLow(cap * room, flat ? FERRY.least : FERRY.clear);
    if (left < over * room * 0.5 || (flat && low < room * 0.5)) {
      done = true;
      return end('OVER THE LANDING FIELD · YOU HAVE THE GLIDER');
    }
    return Math.max(1, Math.min(cap, left / over / room, low / room));
  }
  function steer() {
    if (!going) return;
    axes();
    const { track, V } = SW.cruise.ahead;
    track();
    const pace = SW.autopilot.pace(),
      a = near(Math.atan2(E.world.lz.x - S.pos.x, -(E.world.lz.z - S.pos.z)) - Math.atan2(V.x, -V.z)),
      most = lerp(FERRY.lean[0], FERRY.lean[1], clamp((pace - 1) / 9, 0, 1)),
      over = Math.max(FERRY.steer[0], FERRY.steer[1] * pace * gamePace),
      want = clamp((a / over) * (Math.max(S.v, 7) / (G * TURN)), -most, most),
      bank = Math.atan2(-_r.y, _u.y),
      full = simpleCtl() && !GL.tame ? 80 * DEG : GL.bankMax;
    input.roll = clamp((want + (want - bank)) / full, -1, 1);
    input.pitch = 0;
  }
  const ferry = {
    exact: true,
    upright: true,
    holdsBar: true,
    soft: FERRY.soft,
    start,
    frame,
    steer,
    tap() {
      done = true;
      end();
    },
    over(byPlayer, tap) {
      going = false;
      if (tap) done = true;
      wait = FERRY.again;
    },
    text: () => `TO THE LANDING FIELD · ${dist1(far())} · TAP TO STOP`
  };
  SW.ferry = { FERRY, on: () => SW.autopilot.is(ferry) };
  SW.autopilot.modes.push(ferry);
  SW.tryouts.add('ferry', 'Upright career flights', 'go to the landing field by themselves at 10x, from 5 seconds after takeoff', {
    custom: false
  });
})();
