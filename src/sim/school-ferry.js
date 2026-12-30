/* Lookout career training, the first flights (GUIDE_FLIGHTS in modes/career.js). The pilot runs the launch and, on a prone flight,
   gets into the harness. The instructor flies to the red farmhouse beside the landing field, fast and then slowing, and hands the
   bar back there: the approach is the pilot's own. Tests: tests/easy-soaring/ferry.cjs. */
(() => {
  'use strict';
  const ARRIVE = 400 * 0.3048, // m above the field: the height you are handed over at, by the farmhouse
    SLOW_AT = [400, 160], // m from the farmhouse: 20x beyond the first, 5x beyond the second, then 2x
    on = () => SW.autopilot.is(ferry);

  // Like the other pilots (rivals.js), land along the long axis, into the wind. Keep the choice through final.
  function approach() {
    if (!S.schoolApproach) {
      const { x, z, hx, hz } = E.world.lz,
        w = wind.mean(E.groundAt(x, z) + 20, {}),
        dir = Math.hypot(w.x, w.z) > 0.3 && hx * w.x + hz * w.z > 0 ? 1 : -1;
      S.schoolApproach = { down: { x: hx * dir, z: hz * dir }, passed: false, released: false };
    }
    return S.schoolApproach.down;
  }

  function start() {
    if (S.schoolApproach?.released || !SW.career.guided() || (S.upright && !SW.career.upright()) || S.missing) return 0;
    approach();
    return 20;
  }

  function plan(a) {
    const house = E.world.places.redHouse;
    a.roof = new THREE.Vector2(house.x, house.z);
    const from = new THREE.Vector2(S.pos.x, S.pos.z);
    a.inwards = a.roof.clone().sub(from).normalize();
    a.y = E.groundAt(E.world.lz.x, E.world.lz.z) + ARRIVE;
    a.slope = (S.pos.y - a.y) / from.distanceTo(a.roof);
  }

  const pos = new THREE.Vector2();
  function frame() {
    const a = S.schoolApproach;
    if (!a.roof) {
      if (S.ldT > 0 || S.airT < LAUNCH_SETTLE_S) return 1;
      plan(a);
    }
    pos.set(S.pos.x, S.pos.z);
    if ((pos.x - a.roof.x) * a.inwards.x + (pos.y - a.roof.y) * a.inwards.y >= 0) a.passed = true;
    if (a.passed) return 0;
    const d = pos.distanceTo(a.roof);
    if (d < SLOW_AT[1]) return 2;
    return d < SLOW_AT[0] ? 5 : 20;
  }

  const aim = new THREE.Vector2();
  function steer() {
    input.roll = input.pitch = input.snapR = input.snapP = 0;
    const a = S.schoolApproach;
    if (!a.roof) return;
    pos.set(S.pos.x, S.pos.z);
    aim.copy(a.roof).addScaledVector(a.inwards, 80);
    axes();
    const { track, V } = SW.cruise.ahead;
    track(); // (V: the way it goes over the ground)
    const delta = Math.atan2(aim.x - pos.x, pos.y - aim.y) - Math.atan2(V.x, -V.z),
      error = Math.atan2(Math.sin(delta), Math.cos(delta)),
      bank = Math.atan2(-_r.y, _u.y),
      limit = 9 * DEG,
      want = clamp((error * S.v) / (4 * G * TURN), -limit, limit),
      full = GL.bankMax;
    input.roll = clamp((want + (want - bank)) / full, -1, 1);
  }

  // The instructor's glide is a fixed one, like the guided circle in thermal-ride.js: the real wind, speed and steering, with sink
  // and lift evened out, so that every wing arrives with the same height.
  function descent() {
    const a = S.schoolApproach;
    if (!a.roof || a.passed) return;
    const left = Math.hypot(S.pos.x - a.roof.x, S.pos.z - a.roof.y);
    S.vel.y += clamp((a.y + a.slope * left - S.pos.y) * 0.7, -4, 4);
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
