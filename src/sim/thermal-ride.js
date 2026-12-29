/* The thermal ride: once you have cored a thermal the glider keeps circling in it by itself, and time runs faster and faster until cloud base is
   near or the thermal fades. A mode of sim/autopilot.js, which hands the bar and the speed over and back.

   It starts
     - by itself, after RIDE.circle s of the game in a circle that the thermal holds (sim/coring.js) and that climbs: about one whole circle
     - at once when you pick 10x or 20x in a thermal, circling already or not, or start to circle in one at that speed.
   It ends, back at 1x and with the wing in your hands, when
     - you steer against the turn or pull in, tap the lit speed or its button, or go upright. It does not start again by itself in that thermal
     - cloud base is RIDE.under m away: the time slows over the last stretch
     - the climb is gone (RIDE.fades), or the ground is close.
   Holding the bar toward the turn, as you did to core it, or letting go changes nothing.

   Where it steers: around the middle that the thermal reports. The turn is wider while the glider flies toward the middle and tighter while it
   flies away, which walks the circle over to it.

   To tune it: RIDE below. Uses: util/util.js, sim/autopilot.js, app/tryouts.js; in flight sim/coring.js, sim/flight-state.js, config/gliders.js, ui/settings.js (simpleCtl,
     lenF), ui/hud.js (showFlash), world/engine-world.js. Test: tests/easy-soaring.cjs. */
(() => {
  'use strict';
  const RIDE = {
    circle: 10, // s of a good, climbing circle before it starts by itself
    speed: 20, // the sim speed it goes up to when it started by itself
    bank: 33 * DEG,
    under: 45, // m under cloud base where it ends
    slow: 1.2, // s of real time: how long before the end it starts to slow down
    least: 0.3, // m/s: a climb under this...
    fades: 8, // ...for this many s of the game: the thermal is gone
    low: 45, // m over the ground: it ends
    against: 0.2, // bar against the turn, or this much more pull-in than at the start...
    pull: 0.4,
    firm: 0.12 // ...for this long, s: the player wants out
  };
  const core = { x: 0, z: 0, r: 1, climb: 0, w: 0, there: false }; // the thermal under the glider, as it told in the last step
  let dir = 1, // the turn, 1 right
    cored = 0, // s of the good circle so far
    left = false, // the player left this thermal: not again by itself
    climb = 0, // m/s, averaged over some 10 s
    weak = 0, // s it has been too weak
    out = 0, // s the hands have asked to get out
    pulled = 0; // the bar's pitch at the start
  const toTop = () => ((E.world && E.world.cloudBase) || 1829) - RIDE.under - S.pos.y;
  const bankNow = () => Math.atan2(-_r.y, _u.y);

  function start({ fresh, dt }) {
    const held = SW.coring.held(),
      good = core.there && climb > RIDE.least;
    if (held < 0.1) left = false;
    cored = held > 0.6 && good ? cored + dt : 0;
    if (!SW.tryouts.on('ride') || toTop() < 60 || S.agl < RIDE.low + 20 || core.climb < 0.6) return 0;
    const picked = simSpeed >= 10 && (fresh ? core.w > 0.4 * core.climb : !left && held > 0.3);
    if (!picked && (left || cored < RIDE.circle)) return 0;
    axes();
    const bank = bankNow(),
      side = S.vdir.x * (core.z - S.pos.z) - S.vdir.z * (core.x - S.pos.x); // + : the middle is to the right
    dir = Math.sign(Math.abs(bank) > 5 * DEG ? bank : side) || 1;
    weak = out = cored = 0;
    climb = Math.max(climb, core.climb * 0.6);
    pulled = input.pitch;
    showFlash('RIDING THE THERMAL');
    return picked ? simSpeed : RIDE.speed;
  }
  function frame(dt, now) {
    const { hands } = SW.autopilot;
    out = hands.roll * dir < -RIDE.against || hands.pitch > pulled + RIDE.pull ? out + dt : 0;
    if (hands.pitch < pulled) pulled = Math.max(0, hands.pitch);
    if (out > RIDE.firm) return 'stop';
    if (S.agl < RIDE.low) return 'stop';
    if (weak > RIDE.fades) {
      showFlash('THERMAL FADING');
      return 0;
    }
    const secs = toTop() / Math.max(0.5, climb) / gamePace; // s at 1x to the end
    if (secs <= RIDE.slow) {
      showFlash('CLOUD BASE');
      return 0;
    }
    return Math.max(1, secs / RIDE.slow);
  }
  function steer() {
    axes();
    const bank = bankNow(),
      full = simpleCtl() && !GL.tame ? 80 * DEG : GL.bankMax, // what the whole bar asks for (rollRate, sim/flight.js)
      level = Math.hypot(S.vdir.x, S.vdir.z) || 1,
      R = (Math.max(S.v, 7) * Math.max(S.v, 7) * level) / (G * Math.sin(RIDE.bank) * TURN);
    let want = RIDE.bank;
    if (core.there) {
      // from the middle of the circle to the thermal's, and how much of it lies ahead (-1 behind .. 1 ahead)
      const dx = core.x - (S.pos.x - (dir * S.vdir.z * R) / level),
        dz = core.z - (S.pos.z + (dir * S.vdir.x * R) / level),
        off = Math.hypot(dx, dz) || 1,
        ahead = (dx * S.vdir.x + dz * S.vdir.z) / (off * level);
      want *= 1 - ahead * (ahead > 0 ? 0.8 : 0.3) * clamp(off / (0.4 * core.r), 0, 1);
    }
    want *= dir;
    input.roll = clamp((want + (want - bank) * 1.5) / full, -1, 1);
    input.pitch = -0.08; // (near the slowest sink)
  }
  function felt(h) {
    const c = SW.coring.core;
    core.there = c.of !== null;
    if (core.there) Object.assign(core, { x: c.x, z: c.z, r: c.r, climb: c.climb, w: c.w });
    else core.climb = core.w = 0;
    climb += ((S.vel.y - climb) * Math.min(1, h)) / 10;
    weak = climb < RIDE.least || core.climb < RIDE.least ? weak + h : 0;
  }
  const ride = {
    holdsBar: true,
    start,
    frame,
    steer,
    felt,
    over(byPlayer) {
      cored = 0;
      left = true; // (at the top as well: from there it is the player's choice)
      if (byPlayer && state === 'flying') showFlash('YOU HAVE THE GLIDER');
    },
    text: () => `RIDING THE THERMAL · ${fmtN(Math.max(0, lenF(toTop() + RIDE.under)))} ${lenU()} TO BASE · TAP TO STOP`
  };
  SW.ride = { RIDE, on: () => SW.autopilot.is(ride) };
  SW.autopilot.modes.unshift(ride); // (in a thermal it comes before anything else)
  SW.tryouts.add(
    'ride',
    'Thermal ride',
    'core a thermal, or press 10x or 20x in one, and the glider circles up to cloud base by itself, faster and faster'
  );
})();
