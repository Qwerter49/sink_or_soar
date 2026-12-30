/* Lookout career training. The pilot runs the launch and, on a prone flight, gets into the harness. The instructor flies
   the glide and the turn onto downwind. The player has the bar back at 150 ft AGL. Tests: tests/easy-soaring/ferry.cjs. */
(() => {
  'use strict';
  const SLOW = 250 * 0.3048,
    RELEASE = 150 * 0.3048, // m above ground
    OFFSET = 60; // m from the target toward the mountain, on downwind
  const on = () => SW.autopilot.is(ferry);

  // Like the other pilots (rivals.js), land along the long axis, into the wind. Keep the choice through final.
  function approach() {
    if (S.schoolApproach) return S.schoolApproach.down;
    const { x, z, hx, hz } = E.world.lz,
      w = wind.mean(E.groundAt(x, z) + 20, {}),
      dir = Math.hypot(w.x, w.z) > 0.3 && hx * w.x + hz * w.z > 0 ? 1 : -1;
    return { x: hx * dir, z: hz * dir };
  }

  function start() {
    if (S.schoolApproach?.released || !SW.career.guided() || (S.upright && !SW.career.upright()) || S.missing) return 0;
    S.schoolApproach ??= { down: approach(), passed: false, released: false };
    return 20;
  }

  // Fly through the red farmhouse, then a broad turn that rolls out alongside the target.
  // The last section is straight so the pilot gets a level wing.
  function plan(a) {
    const lz = E.world.lz,
      house = E.world.places.redHouse,
      point = along => new THREE.Vector2(lz.x - OFFSET * lz.hz + along * a.down.x, lz.z + OFFSET * lz.hx + along * a.down.z),
      roof = new THREE.Vector2(house.x, house.z),
      from = new THREE.Vector2(S.pos.x, S.pos.z),
      inwards = roof.clone().sub(from).normalize();
    a.roof = roof;
    a.inwards = inwards;
    a.turn = new THREE.CubicBezierCurve(roof, roof.clone().addScaledVector(inwards, 90), point(-145), point(-40));
    a.length = a.turn.getLength();
    a.toGo = a.length;
    a.entry = point(0);
    a.y = E.groundAt(a.entry.x, a.entry.y) + 1.9 + RELEASE;
    a.slope = (S.pos.y - a.y) / (from.distanceTo(roof) + a.length + 40);
  }

  function frame() {
    const a = S.schoolApproach;
    if (!a.turn) {
      if (S.ldT > 0 || S.airT < LAUNCH_SETTLE_S) return 1;
      plan(a);
    }
    if (!a.passed) return 20;
    if (S.agl <= RELEASE) return 0;
    if (S.agl <= SLOW) a.slow = true;
    // Give the last ease from 2x to 1x a fraction of a real second to settle before the handoff.
    if (S.agl < RELEASE + 1.5 * gamePace) a.landing = true;
    return a.landing ? 1 : a.slow ? 2 : 5;
  }

  const aim = new THREE.Vector2(),
    pos = new THREE.Vector2();
  function steer(h) {
    input.roll = input.pitch = input.snapR = input.snapP = 0;
    const a = S.schoolApproach;
    if (!a.turn) return;
    pos.set(S.pos.x, S.pos.z);
    const { track, V } = SW.cruise.ahead,
      speed = track();
    if (!a.passed && (pos.x - a.roof.x) * a.inwards.x + (pos.y - a.roof.y) * a.inwards.y >= 0) a.passed = true;
    if (!a.passed) {
      aim.copy(a.roof).addScaledVector(a.inwards, 8);
      a.left = pos.distanceTo(a.roof) + a.length + 40;
    } else {
      // Look ahead along the curve by about two seconds of flight.
      a.toGo -= speed * h;
      const ahead = a.toGo - speed * 2;
      if (ahead > 0) a.turn.getPointAt(1 - ahead / a.length, aim);
      else aim.set(a.entry.x - a.down.x * (40 + ahead), a.entry.y - a.down.z * (40 + ahead));
      a.left = a.toGo + 40;
    }
    axes();
    const delta = Math.atan2(aim.x - pos.x, pos.y - aim.y) - Math.atan2(V.x, -V.z),
      error = Math.atan2(Math.sin(delta), Math.cos(delta)),
      bank = Math.atan2(-_r.y, _u.y),
      limit = a.passed ? 23 * DEG : 9 * DEG,
      want = clamp((error * S.v) / ((a.passed ? 1 : 4) * G * TURN), -limit, limit),
      full = simpleCtl() && !GL.tame ? 80 * DEG : GL.bankMax;
    input.roll = clamp((want + (want - bank)) / full, -1, 1);
  }

  // The lesson uses a fixed glide path, like the guided circle in thermal-ride.js. Keep the real wind, speed and
  // steering, easing out differences in sink and lift so both wings arrive on downwind at the same height.
  function descent() {
    const a = S.schoolApproach;
    if (a.turn && a.left > 0) S.vel.y += clamp((a.y + a.slope * a.left - S.pos.y) * 0.7, -4, 4);
  }

  const ferry = {
    lesson: true,
    exact: true,
    holdsBar: true,
    soft: [3, 5],
    start,
    frame,
    steer,
    over(interrupted) {
      if (interrupted) return;
      S.schoolApproach.released = true;
      centreBar();
      showFlash('YOU HAVE THE GLIDER');
    }
  };
  SW.ferry = { on, approach, descent, released: () => !!S.schoolApproach?.released };
  SW.autopilot.modes.unshift(ferry);
})();
