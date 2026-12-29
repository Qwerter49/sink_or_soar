/* The thermal ride: once you have cored a thermal the glider keeps circling in it by itself, and time runs faster and faster until cloud base is
   near or the thermal fades. A mode of sim/autopilot.js, which hands the bar and the speed over and back.

   It starts
     - once you have banked (RIDE.banked) and turned a full circle one way in a thermal. Picking a sim speed does not start it
     - at once when the glide of sim/glide-cruise.js has brought you to the middle of one.
   It ends, back at 1x and with the wing in your hands, when
     - you steer firmly against the turn or pull in hard, tap the screen, the lit speed or its button, or go upright. It does not start again by itself until you
       have leveled the wings or left that thermal
     - cloud base is RIDE.under m away, in air that is still smooth: the time slows over the last stretch
     - the pilot loses the thermal, at the lower levels of sim/thermal-skill.js
     - the climb is gone all the same (RIDE.fades), or the ground is close.
   Holding the bar toward the turn, as you did to core it, letting go, or a hand that drifts changes nothing.

   It is on rails: a ring round the middle that the thermal reports (at a lower level: beside it, sim/thermal-skill.js), wind or not, flown at a calm turn rate at any sim speed (settle). The thermal does not die under it: its age stands still at its best (stayAlive) and runs on after the ride.

   To tune it: RIDE below. Uses: util/util.js, sim/autopilot.js, sim/thermal-skill.js, app/tryouts.js; in flight sim/coring.js, sim/flight-state.js, config/gliders.js, ui/settings.js (simpleCtl,
     lenF), ui/hud.js (showFlash), world/engine-world.js. Test: tests/easy-soaring.cjs. */
(() => {
  'use strict';
  const RIDE = {
    turned: 360 * DEG, // turned one way in a thermal before it starts by itself...
    banked: 20 * DEG, // ...with at least this much bank
    best: [0.4, 0.5], // the part of a thermal's cycle in which it is kept
    speed: 20, // the sim speed it goes up to when it started by itself
    bank: 28 * DEG, // (little sink)
    // m under cloud base where it ends: before the last 100 m, where the cloud itself starts to pull (SW.CLOUD.fade), and in a very strong thermal before
    // the rough air under its cloud (cloudTurb, world/engine-world.js)
    under: [150, 250],
    slow: 2, // s of real time: how long before the end it starts to slow down
    least: 0.3, // m/s: a climb under this...
    fades: 40, // ...for this many s of the game: the thermal is gone
    low: 30, // m over the ground: it ends
    against: 0.35, // bar against the turn, or this much more pull-in than at the start...
    pull: 0.75,
    firm: 0.3 // ...for this long, s: the player wants out
  };
  const RING = {
    r: 12, // m: its radius
    turn: 110 * DEG, // rad/s of real time: the fastest that the glider goes round, about 3 s a circle
    over: 1.8 // 1/s of real time: how quickly the circle moves over to the thermal's middle (most of it in 2 s)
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
    under = RIDE.under[0], // m, as RIDE.under, for this thermal
    asked = 0, // s of the game left in which it starts at once, asked to by the glide that ended here
    pulled = 0; // the bar's pitch at the start
  const toTop = () => ((E.world && E.world.cloudBase) || 1829) - under - S.pos.y;
  // Is it a very strong thermal, or is the rough air under a very strong one's cloud (a neighbor's lift counts too) close above?
  const above = new V3();
  const strong = () =>
    Math.max(core.climb, S.lift) > SW.CLOUD.strong - 0.4 || (!!E.cloudTurb && E.cloudTurb(above.set(core.x, S.pos.y + 100, core.z)) > 0.1);
  const bankNow = () => Math.atan2(-_r.y, _u.y);

  function start({ dt }) {
    axes();
    const bank = bankNow(),
      inside = core.there && core.climb > 0.6 && core.w > 0.35 * core.climb;
    level = Math.abs(bank) < 8 * DEG ? level + dt : 0;
    if (!inside || level > 1.5) left = null;
    if (!inside || Math.abs(bank) < RIDE.banked || bank * turned < 0) turned = 0;
    else turned += (G * Math.sin(bank) * TURN * dt) / Math.max(S.v, 7);
    under = RIDE.under[inside && strong() ? 1 : 0];
    if (!SW.tryouts.on('ride') || toTop() < 60 || S.agl < RIDE.low + 20) return 0;
    asked = Math.max(0, asked - dt);
    const brought = inside && asked > 0;
    if (!brought && (left === core.of || Math.abs(turned) < RIDE.turned)) return 0;
    const side = S.vdir.x * (core.z - S.pos.z) - S.vdir.z * (core.x - S.pos.x); // + : the middle is to the right
    dir = Math.sign(Math.abs(bank) > 5 * DEG ? bank : side) || 1;
    weak = out = turned = flown = other = 0;
    climb = Math.max(climb, core.climb * 0.6);
    pulled = input.pitch;
    ride.on = true;
    asked = 0;
    SW.thermalSkill.begin();
    ringStart(bank);
    showFlash('RIDING THE THERMAL');
    return simSpeed >= 10 ? simSpeed : RIDE.speed;
  }
  function frame(dt, now) {
    const { hands } = SW.autopilot;
    if (strong()) under = Math.min(RIDE.under[1], under + 100 * dt); // (it got stronger on the way up)
    out = hands.roll * dir < -RIDE.against || hands.pitch > pulled + RIDE.pull ? out + dt : 0;
    if (hands.pitch < pulled) pulled = Math.max(0, hands.pitch);
    if (out > RIDE.firm) return 'stop';
    if (groundNear()) return 'stop';
    if (SW.thermalSkill.miss.lost) {
      showFlash('LOST THE THERMAL · YOU HAVE THE GLIDER');
      return 0;
    }
    if (weak > RIDE.fades) {
      showFlash('THERMAL FADING');
      return 0;
    }
    const secs = toTop() / Math.max(0.5, climb) / gamePace; // s at 1x to the end
    if (secs <= RIDE.slow) {
      showFlash('CLOUD BASE AHEAD · YOU HAVE THE GLIDER');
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
    if (a < RIDE.best[0] && climb > -0.5) weak = 0; // (still growing: worth the wait)
    if (a > RIDE.best[1]) o.ph -= 3 * h;
    else if (a > RIDE.best[0]) o.ph -= h;
  }
  function steer(h) {
    flown += h;
    stayAlive(h);
    S.v = Math.max(S.v, V_STALL * 1.12); // (the rough air under a cloud can't stall it out of the thermal)
    axes();
    const bank = bankNow(),
      full = simpleCtl() && !GL.tame ? 80 * DEG : GL.bankMax; // what the whole bar asks for (rollRate, sim/flight.js)
    const want = RIDE.bank * dir;
    input.roll = clamp((want + (want - bank) * 1.5) / full, -1, 1);
    input.pitch = clamp(-0.08 + (V_STALL * 1.28 - S.v) * 0.2, -0.08, 0.4); // near the slowest sink, and no slower
  }
  /* The rails. After the steps of each picture the glider is put on a ring round the middle: the middle goes over to the thermal's and stays there, the
     ring gets RING.r wide while time runs fast, and the glider goes round it no faster than RING.turn of real time, however fast the climb is. Bank and
     nose are held steady. All of it starts from where the glider is, so nothing jumps, and it is the glider's real place and heading, so nothing has to be
     put back after it. */
  const ring = { x: 0, z: 0, ex: 0, ez: 0, vx: 0, vz: 0, r: 0, psi: 0, bank: 0, nose: 0, went: 0 };
  const part = new THREE.Quaternion();
  const heading = () => Math.atan2(S.vdir.x, -S.vdir.z); // rad, + to the right
  const turnAt = bank => Math.max(0.05, (G * Math.abs(Math.sin(bank)) * TURN) / Math.max(S.v, 7)); // rad/s of the game
  const nose = () => Math.asin(clamp(_f.y, -1, 1));
  // Where the ring's middle belongs: the core, or where the pilot believes it to be
  const JUMP = 5; // m in one picture: that is another place, not the drift of the same one
  const aim = { x: 0, z: 0 };
  function aimAt() {
    const { miss } = SW.thermalSkill;
    aim.x = core.x + miss.x * core.r;
    aim.z = core.z + miss.z * core.r;
  }
  function ringStart(bank) {
    const r = Math.min(40, Math.max(S.v, 7) / turnAt(bank)),
      psi = heading();
    Object.assign(ring, { r, psi, bank, vx: 0, vz: 0, went: 0, nose: nose() });
    // the middle lies to the side of the glider that it turns to
    ring.x = S.pos.x + dir * Math.cos(psi) * r;
    ring.z = S.pos.z + dir * Math.sin(psi) * r;
    aimAt();
    ring.ex = ring.x - aim.x;
    ring.ez = ring.z - aim.z;
  }
  // dt: s of real time
  function settle(dt) {
    axes();
    const { x, z } = aim,
      again = SW.thermalSkill.turned(Math.abs(ring.went));
    aimAt();
    if (again || Math.hypot(aim.x - x, aim.z - z) > JUMP) {
      // another try, or another thermal: from the same place over to that one
      ring.ex = ring.x - aim.x;
      ring.ez = ring.z - aim.z;
    }
    // what is left to the thermal's middle goes to nothing, softly at both ends (critically damped)
    ring.vx -= RING.over * (RING.over * ring.ex + 2 * ring.vx) * dt;
    ring.vz -= RING.over * (RING.over * ring.ez + 2 * ring.vz) * dt;
    ring.ex += ring.vx * dt;
    ring.ez += ring.vz * dt;
    ring.x = aim.x + ring.ex;
    ring.z = aim.z + ring.ez;
    const pace = SW.autopilot.pace(),
      ease = 1 - Math.exp(-2 * dt),
      was = heading(),
      own = Math.min(40, Math.max(S.v, 7) / turnAt(ring.bank)); // m: the radius that it flies by itself, as it does again after the ride
    ring.r += (lerp(own, RING.r, clamp((pace - 1) / 4, 0, 1)) - ring.r) * ease;
    ring.bank += (dir * RIDE.bank - ring.bank) * ease;
    ring.nose += (nose() - ring.nose) * ease;
    ring.went = dir * Math.min(RING.turn, turnAt(ring.bank) * gamePace * pace) * dt;
    ring.psi += ring.went;
    const { psi, r } = ring,
      up = clamp(S.vdir.y, -0.9, 0.9),
      flat = Math.sqrt(1 - up * up);
    S.pos.x = ring.x - dir * Math.cos(psi) * r;
    S.pos.z = ring.z - dir * Math.sin(psi) * r;
    S.vdir.set(Math.sin(psi) * flat, up, -Math.cos(psi) * flat);
    S.q.setFromAxisAngle(AY, -psi).multiply(part.setFromAxisAngle(AX, ring.nose)).multiply(part.setFromAxisAngle(AZ, -ring.bank));
    SW.coring.turned(was - psi);
    axes();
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
    // (who circles beside the core climbs little in a good thermal too, and gets more time to find it)
    if (core.climb < RIDE.least) weak += h;
    else if (climb < RIDE.least) weak += ride.on && SW.thermalSkill.level() < SW.thermalSkill.MOST ? h / 4 : h;
    else weak = 0;
  }
  const ride = {
    on: false,
    holdsBar: true,
    exact: true,
    soft: [1.6, 1.6],
    start,
    frame,
    steer,
    settle,
    felt,
    over(byPlayer) {
      turned = 0;
      ride.on = false;
      left = core.of; // (at the top as well: from there it is the player's choice)
      if (byPlayer && state === 'flying') showFlash('YOU HAVE THE GLIDER');
    },
    text: () =>
      `RIDING THE THERMAL · ${SW.career.on() ? `LEVEL ${SW.thermalSkill.level()} · ` : ''}${fmtN(Math.max(0, lenF(toTop() + under)))} ${lenU()} TO BASE · TAP TO STOP`
  };
  /* For the glide that brings you here (sim/glide-cruise.js): ready: a ride could start now; ask: start it as soon as nothing else flies. */
  const ready = () => SW.tryouts.on('ride') && core.there && core.climb > 0.6 && core.w > 0.6 * core.climb && toTop() > 60;
  SW.ride = { RIDE, RING, ring, ready, ask: () => (asked = 5), on: () => SW.autopilot.is(ride) };
  SW.autopilot.modes.unshift(ride); // (in a thermal it comes before anything else)
  SW.tryouts.add(
    'ride',
    'Thermal ride',
    'bank and turn one full circle in a thermal, and the glider circles up to cloud base by itself, faster and faster',
    { career: 'vario', on: true }
  );
})();
