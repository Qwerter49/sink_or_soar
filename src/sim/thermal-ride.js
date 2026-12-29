/* The thermal ride: once you have cored a thermal the glider keeps circling in it by itself, and time runs faster and faster until cloud base is
   near or the thermal fades. A mode of sim/autopilot.js, which hands the bar and the speed over and back.

   It starts
     - by itself, once you have turned RIDE.turned one way in a thermal
     - at once when you pick 10x or 20x in a thermal, circling already or not.
   It ends, back at 1x and with the wing in your hands, when
     - you steer firmly against the turn or pull in hard, tap the lit speed or its button, or go upright. It does not start again by itself until you
       have leveled the wings or left that thermal
     - cloud base is RIDE.under m away: the time slows over the last stretch
     - the climb is gone all the same (RIDE.fades), or the ground is close.
   Holding the bar toward the turn, as you did to core it, letting go, or a hand that drifts changes nothing.

   It is on rails: the circle is steered around the middle that the thermal reports, and on top of that the glider is carried over until the two middles are
   one (RIDE.rails), wind or not. The thermal does not die under it: its age stands still at its best (stayAlive) and runs on after the ride.

   To tune it: RIDE below. Uses: util/util.js, sim/autopilot.js, app/tryouts.js; in flight sim/coring.js, sim/flight-state.js, config/gliders.js, ui/settings.js (simpleCtl,
     lenF), ui/hud.js (showFlash), world/engine-world.js. Test: tests/easy-soaring.cjs. */
(() => {
  'use strict';
  const RIDE = {
    turned: 140 * DEG, // turned one way in a thermal before it starts by itself...
    banked: 12 * DEG, // ...with at least this much bank
    tip: 45 * DEG, // the most bank that a bump can throw it to
    rails: 2.5, // s of the game: how quickly the circle is drawn onto the middle...
    most: 12, // m/s: ...but no faster than this
    best: [0.4, 0.5], // the part of a thermal's cycle in which it is kept
    speed: 20, // the sim speed it goes up to when it started by itself
    bank: 26 * DEG, // (little sink; the rails keep even a wide circle in the core)
    under: 45, // m under cloud base where it ends
    slow: 1.2, // s of real time: how long before the end it starts to slow down
    least: 0.3, // m/s: a climb under this...
    fades: 8, // ...for this many s of the game: the thermal is gone
    low: 30, // m over the ground: it ends
    against: 0.35, // bar against the turn, or this much more pull-in than at the start...
    pull: 0.75,
    firm: 0.3 // ...for this long, s: the player wants out
  };
  const core = { of: null, x: 0, z: 0, r: 1, climb: 0, w: 0, there: false }; // the thermal under the glider, as it told in the last step
  let dir = 1, // the turn, 1 right
    turned = 0, // rad turned one way in this thermal, + right
    level = 0, // s the wings have been level
    flown = 0, // s of the ride
    other = 0, // s that another thermal has counted for more
    left = null, // the thermal that a ride has just ended in: not again by itself
    climb = 0, // m/s, averaged over some 10 s
    weak = 0, // s it has been too weak
    out = 0, // s the hands have asked to get out
    pulled = 0; // the bar's pitch at the start
  const toTop = () => ((E.world && E.world.cloudBase) || 1829) - RIDE.under - S.pos.y;
  const bankNow = () => Math.atan2(-_r.y, _u.y);

  function start({ fresh, dt }) {
    axes();
    const bank = bankNow(),
      inside = core.there && core.climb > 0.6 && core.w > 0.35 * core.climb;
    level = Math.abs(bank) < 8 * DEG ? level + dt : 0;
    if (!inside || level > 1.5) left = null;
    if (!inside || Math.abs(bank) < RIDE.banked || bank * turned < 0) turned = 0;
    else turned += (G * Math.sin(bank) * TURN * dt) / Math.max(S.v, 7);
    if (!SW.tryouts.on('ride') || toTop() < 60 || S.agl < RIDE.low + 20) return 0;
    const picked = simSpeed >= 10 && fresh && inside;
    if (!picked && (left === core.of || Math.abs(turned) < RIDE.turned)) return 0;
    const side = S.vdir.x * (core.z - S.pos.z) - S.vdir.z * (core.x - S.pos.x); // + : the middle is to the right
    dir = Math.sign(Math.abs(bank) > 5 * DEG ? bank : side) || 1;
    weak = out = turned = flown = other = 0;
    climb = Math.max(climb, core.climb * 0.6);
    pulled = input.pitch;
    ride.on = true;
    showFlash('RIDING THE THERMAL');
    return simSpeed >= 10 ? simSpeed : RIDE.speed;
  }
  function frame(dt, now) {
    const { hands } = SW.autopilot;
    out = hands.roll * dir < -RIDE.against || hands.pitch > pulled + RIDE.pull ? out + dt : 0;
    if (hands.pitch < pulled) pulled = Math.max(0, hands.pitch);
    if (out > RIDE.firm) return 'stop';
    if (groundNear()) return 'stop';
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
  // Is the ground close anywhere on the circle?
  function groundNear() {
    for (let a = 0; a < 6; a++) if (S.pos.y - E.groundAt(S.pos.x + 30 * Math.cos(a), S.pos.z + 30 * Math.sin(a)) < RIDE.low) return true;
    return S.agl < RIDE.low;
  }
  /* Every thermal grows and dies in a cycle of T s, with its phase ph (world/worlds/site-air.js; src: whose cycle it is). While the ride is in it, its
     age stands still in RIDE.best of the cycle: a younger one grows up first, an older one goes back there. */
  function stayAlive(h) {
    const o = core.of && (core.of.src || core.of);
    if (!o || !(o.T > 0) || typeof o.ph !== 'number') return;
    const a = core.of.a ?? ((wind.t + o.ph) % o.T) / o.T;
    if (a > RIDE.best[1]) o.ph -= 3 * h;
    else if (a > RIDE.best[0]) o.ph -= h;
  }
  function steer(h) {
    flown += h;
    stayAlive(h);
    S.v = Math.max(S.v, V_STALL * 1.12); // (the rough air under a cloud can't stall it out of the thermal)
    axes();
    const bank = bankNow(),
      full = simpleCtl() && !GL.tame ? 80 * DEG : GL.bankMax, // what the whole bar asks for (rollRate, sim/flight.js)
      level = Math.hypot(S.vdir.x, S.vdir.z) || 1,
      R = (Math.max(S.v, 7) * Math.max(S.v, 7) * level) / (G * Math.sin(RIDE.bank) * TURN);
    // (nor can it tip the wing far over)
    const tipped = bank - clamp(bank, -RIDE.tip, RIDE.tip);
    if (tipped) S.q.multiply(_qa.setFromAxisAngle(AZ, tipped * Math.min(1, 4 * h))).normalize();
    let want = RIDE.bank;
    if (core.there) {
      // from the middle of the circle to the thermal's, and how much of it lies ahead (-1 behind .. 1 ahead)
      const dx = core.x - (S.pos.x - (dir * S.vdir.z * R) / level),
        dz = core.z - (S.pos.z + (dir * S.vdir.x * R) / level),
        off = Math.hypot(dx, dz) || 1,
        ahead = (dx * S.vdir.x + dz * S.vdir.z) / (off * level);
      want *= 1 - ahead * (ahead > 0 ? 0.8 : 0.3) * clamp(off / (0.4 * core.r), 0, 1);
      // the rails
      const pull = Math.min(off * (1 - Math.exp(-h / RIDE.rails)), RIDE.most * h) * clamp(flown / 2, 0, 1);
      S.pos.x += (dx / off) * pull;
      S.pos.z += (dz / off) * pull;
    }
    want *= dir;
    input.roll = clamp((want + (want - bank) * 1.5) / full, -1, 1);
    input.pitch = -0.08; // (near the slowest sink)
  }
  function felt(h) {
    const c = SW.coring.core;
    // On the ride it keeps to its own thermal, unless that one is gone
    other = ride.on && core.of && c.of !== core.of ? other + h : 0;
    if (other > 0 && other < 3) return;
    core.there = c.of !== null;
    if (core.there) Object.assign(core, { of: c.of, x: c.x, z: c.z, r: c.r, climb: c.climb, w: c.w });
    else Object.assign(core, { of: null, climb: 0, w: 0 });
    climb += ((S.vel.y - climb) * Math.min(1, h)) / 10;
    weak = climb < RIDE.least || core.climb < RIDE.least ? weak + h : 0;
  }
  const ride = {
    on: false,
    holdsBar: true,
    start,
    frame,
    steer,
    felt,
    over(byPlayer) {
      turned = 0;
      ride.on = false;
      left = core.of; // (at the top as well: from there it is the player's choice)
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
