/* The calm camera: while you circle, the chase camera stops going round with the glider. It moves farther out, stays on one side at one angle, and
   follows the middle of the circle, so the land behind stands still and only the glider turns. With the wings level again it swings back behind the glider.

   With the thermal ride it comes and goes with the ride, and at no other time. With the ride switched off it comes on after CALM.turns of a circle flown one
   way without a break (less at high sim speeds). Not low over the ground, in a wingover or upright, and the helmet cam is left as it is. Looking around works as in the chase camera.

   How it works: step() finds the middle of the circle from the glider's place, speed and turn, and smooths it. It goes on with the middle's own climb and
   drift in between, so that it keeps up at 20x however unevenly the pictures come. blend() then moves the chase camera's place and aim over to it, by angle
   and distance round the glider, never straight through it.

   To tune it: CALM below. Uses: util/util.js, app/tryouts.js; in flight sim/flight-state.js, sim/coring.js, app/main-loop.js (simSpeed), sim/wingover.js (WO), sim/thermal-ride.js
     (if it is there). Used by: app/main-loop.js (step), render/camera.js (blend). Test: tests/easy-soaring.cjs. */
(() => {
  'use strict';
  const CALM = {
    turns: 0.9, // circles before it comes on...
    quick: 0.4, // ...at QUICK_FROM and faster
    turning: 0.2, // rad/s of the game, averaged: a turn, and under half of it: no turn any more
    far: 60, // m from the middle of the circle
    high: 14 * DEG, // how far over it (seen from there)
    out: 0.9, // s of real time to move out to there...
    back: 1.2, // ...and to swing back behind the glider
    swing: 160 * DEG, // rad/s of real time: the fastest that it swings back
    smooth: 0.5, // s of real time over which the middle is smoothed
    low: 60, // m over the ground: not lower than this
    fov: 60 // deg
  };
  const QUICK_FROM = 5; // sim speed
  const mid = new V3(), // the middle of the circle, smoothed...
    vel = new V3(), // ...and how it moves, m/s of the game
    seen = new V3(),
    aim = new V3(),
    at = new V3();
  let on = false,
    k = 0, // 0 the chase camera .. 1 the calm one
    spin = 0, // rad/s, averaged
    now = 0, // the same over about 0.7 s: the wings are level again
    turned = 0, // rad, one way
    az = 0, // where the camera stands from the middle: compass angle
    placed = false,
    real = 0; // s since the last picture

  // The middle of the circle being flown, into out; with hardly a turn, the glider.
  function middle(out) {
    const level = Math.hypot(S.vdir.x, S.vdir.z) || 1,
      R = Math.abs(spin) > CALM.turning / 2 ? Math.min(50, (S.v * level) / Math.abs(spin)) * Math.sign(spin) : 0;
    return out.set(S.pos.x - (S.vdir.z * R) / level, S.pos.y, S.pos.z + (S.vdir.x * R) / level);
  }
  // Once a picture. dt: s of real time; flown: s of the game since the last picture.
  function step(dt, flown) {
    real = dt;
    if (!(flown > 0)) return; // (paused)
    const may =
      state === 'flying' &&
      SW.tryouts.on('calmCam') &&
      S.airT > 8 &&
      !S.upright &&
      !S.spin &&
      !WO.on &&
      S.agl > CALM.low &&
      camMode === 'chase';
    if (state !== 'flying') {
      reset();
      return;
    }
    const rate = (-G * _r.y * TURN) / Math.max(S.v, 7); // rad/s, + right
    spin += (rate - spin) * (1 - Math.exp(-flown / Math.max(2.5, (0.25 * flown) / Math.max(dt, 1e-3))));
    now += (rate - now) * (1 - Math.exp(-flown / 0.7));
    turned = Math.abs(now) > CALM.turning / 2 && now * turned >= 0 ? turned + spin * flown : 0;
    const enough = (simSpeed >= QUICK_FROM ? CALM.quick : CALM.turns) * 2 * Math.PI,
      rides = !!SW.ride && SW.tryouts.on('ride'),
      riding = rides && SW.ride.on();
    if (!on && may && (riding || (!rides && Math.abs(spin) > CALM.turning && Math.abs(turned) > enough))) {
      on = true;
      if (k === 0) placed = false;
    } else if (on && (!may || (rides ? !riding : turned === 0))) on = false;
    k = clamp(k + (on ? dt / CALM.out : -dt / CALM.back), 0, 1);
    if (!k) {
      placed = false;
      return;
    }
    if (riding) {
      // the ring's own middle, exactly: the glider goes round the middle of the picture and nowhere else
      mid.set(SW.ride.ring.x, S.pos.y, SW.ride.ring.z);
      vel.set(0, S.vel.y, 0);
      return;
    }
    middle(seen);
    if (!placed) {
      mid.copy(seen);
      vel.set(0, S.vel.y, 0);
      return;
    }
    // where it should be by now, then a share of what it is off by
    mid.addScaledVector(vel, flown);
    seen.sub(mid);
    const share = 1 - Math.exp(-dt / CALM.smooth);
    mid.addScaledVector(seen, share);
    vel.addScaledVector(seen, (share * share) / 4 / flown);
  }
  function reset() {
    on = placed = false;
    k = spin = now = turned = 0;
  }
  const near = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
  /* Moves the chase camera's place (from) over to the calm camera's, and centre, the middle of the glider, over to the middle of the circle, both in
     place. The view goes round centre when the player looks around. Returns how far over it is, 0 .. 1: by that much the camera looks at centre. */
  function blend(from, centre) {
    if (!k) return 0;
    at.copy(from).sub(centre);
    const far = at.length() || 1,
      elNow = Math.asin(clamp(at.y / far, -1, 1)),
      azNow = Math.atan2(at.x, at.z);
    if (!placed) {
      // from here on it keeps this side
      az = azNow;
      placed = true;
    }
    // over: round to behind the glider the short way, no faster than swing
    if (!on) az += clamp(near(azNow - az) * Math.min(1, 4 * real), -CALM.swing * real, CALM.swing * real);
    const s = U.smooth(0, 1, k),
      side = on ? az : az + near(azNow - az) * (1 - s) ** 2, // (on the way out it already stays on its side)
      up = lerp(elNow, CALM.high, s),
      away = lerp(far, CALM.far, s);
    aim.copy(centre).lerp(mid, s);
    centre.copy(aim);
    from.set(aim.x + Math.sin(side) * Math.cos(up) * away, aim.y + Math.sin(up) * away, aim.z + Math.cos(side) * Math.cos(up) * away);
    return s;
  }
  SW.calmCam = { CALM, step, blend, reset, k: () => k };
  SW.tryouts.add(
    'calmCam',
    'Calm camera',
    'while you circle, the follow camera stays farther out at one angle in place of turning with the glider',
    { career: 'all', on: true }
  );
})();
