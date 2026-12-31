/* Lookout career training, the first flights (GUIDE_FLIGHTS in modes/career.js). The pilot runs the launch and, on a prone flight,
   gets into the harness; the instructor flies the rest of the way down and hands the bar back. Where, by the flight:
     shown  the first one, upright on the Alpha: round downwind and base onto final, fast, and the bar back for the flare
     sit    the prone one on the Alpha: the same, faster, and the bar back above FINAL to sit up and flare
     roof   every other: to the red farmhouse beside the landing field, so the approach is the pilot's own
   What Dusty says on the way: ui/flight-talk.js. Tests: tests/easy-soaring/ferry.cjs, tests/flight-talk.cjs. */
(() => {
  'use strict';
  const FT = 0.3048,
    ARRIVE = 400 * FT, // m above the field: the height you are handed over at, by the farmhouse
    SLOW_AT = [45, 20], // m from the farmhouse: 20x beyond the first, 5x beyond the second, then 2x
    FAST_TO = -40, // round the pattern, 20x lasts downwind to here: m along the way you land, well past the farmhouse
    // The pattern that is flown for you: [m along the way you land, from the middle of the field; m to the farmhouse's side of it; ft up]
    PATTERN = {
      shown: [[60, 90, 300], [-170, 90, 200], [-170, 0, 140], [-90, 0, 70]], // prettier-ignore
      sit: [[20, 90, 270], [-170, 90, 190], [-170, 0, 130], [-100, 0, 65]] // prettier-ignore
    },
    PACE = { shown: 5, sit: 10 }, // sim speed round the pattern
    on = () => SW.autopilot.is(ferry);

  const kind = () => {
    const f = SW.career.current();
    return f && !f.daily && likeAlpha(f) ? (f.upright ? 'shown' : 'sit') : 'roof';
  };
  const likeAlpha = f => f.glider === 'alpha';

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
    S.schoolApproach.kind = kind();
    return 20;
  }

  // Where a spot lies from the field: u m along the way you land, v m to the farmhouse's side
  function field(x, z) {
    const { lz, places } = E.world,
      { x: dx, z: dz } = approach(),
      side = (places.redHouse.x - lz.x) * -dz + (places.redHouse.z - lz.z) * dx < 0 ? -1 : 1;
    return { u: (x - lz.x) * dx + (z - lz.z) * dz, v: ((x - lz.x) * -dz + (z - lz.z) * dx) * side };
  }
  const spot = (u, v) => {
    const { lz, places } = E.world,
      { x: dx, z: dz } = approach(),
      side = (places.redHouse.x - lz.x) * -dz + (places.redHouse.z - lz.z) * dx < 0 ? -1 : 1;
    return new THREE.Vector2(lz.x + dx * u - dz * v * side, lz.z + dz * u + dx * v * side);
  };

  function plan(a) {
    const house = E.world.places.redHouse,
      ground = E.groundAt(E.world.lz.x, E.world.lz.z),
      from = new THREE.Vector2(S.pos.x, S.pos.z);
    a.points = PATTERN[a.kind]
      ? PATTERN[a.kind].map(([u, v, ft]) => ({ at: spot(u, v), y: ground + ft * FT, u }))
      : [{ at: new THREE.Vector2(house.x, house.z), y: ground + ARRIVE }];
    a.points.unshift({ at: from, y: S.pos.y });
    a.leg = 1; // the point flown to
    a.roof = a.points[1].at;
    a.far = from.distanceTo(a.roof);
  }
  const length = (a, i) => a.points[i].at.distanceTo(a.points[i - 1].at);

  const pos = new THREE.Vector2(),
    way = new THREE.Vector2();
  // How far past the point flown to, on the way from the one before (m; below 0 before it is reached)
  function past(a) {
    const to = a.points[a.leg].at;
    way
      .copy(to)
      .sub(a.points[a.leg - 1].at)
      .normalize();
    return (pos.x - to.x) * way.x + (pos.y - to.y) * way.y;
  }
  function frame() {
    const a = S.schoolApproach;
    if (!a.points) {
      if (S.ldT > 0 || S.airT < LAUNCH_SETTLE_S) return 1;
      plan(a);
    }
    pos.set(S.pos.x, S.pos.z);
    const last = a.points.length - 1,
      over = past(a);
    if (a.leg < last && (over >= 0 || pos.distanceTo(a.points[a.leg].at) < 30)) a.leg++;
    else if (over >= 0) a.passed = true;
    if (a.passed) return 0;
    const d = pos.distanceTo(a.points[a.leg].at),
      fast = PACE[a.kind];
    if (!fast) return d < SLOW_AT[1] ? 2 : d < SLOW_AT[0] ? 5 : 20;
    if (a.leg === 1 || (a.leg === 2 && field(pos.x, pos.y).u > FAST_TO)) return 20;
    return a.leg < last || d > 70 ? fast : d > 30 ? 2 : 1;
  }

  const aim = new THREE.Vector2();
  function steer() {
    input.roll = input.pitch = input.snapR = input.snapP = 0;
    const a = S.schoolApproach;
    if (!a.points) return;
    pos.set(S.pos.x, S.pos.z);
    const last = a.points.length - 1,
      pattern = a.leg > 1;
    // On the way to the first point: a little past it. On final: at a spot just ahead on the middle line
    if (pattern && a.leg === last) aim.copy(spot(field(pos.x, pos.y).u + 50, 0));
    else
      aim.copy(a.points[a.leg].at).addScaledVector(
        way
          .copy(a.points[a.leg].at)
          .sub(a.points[a.leg - 1].at)
          .normalize(),
        pattern ? 0 : 80
      );
    axes();
    const { track, V } = SW.cruise.ahead;
    track(); // (V: the way it goes over the ground)
    const delta = Math.atan2(aim.x - pos.x, pos.y - aim.y) - Math.atan2(V.x, -V.z),
      error = Math.atan2(Math.sin(delta), Math.cos(delta)),
      bank = Math.atan2(-_r.y, _u.y),
      limit = (pattern ? 30 : 9) * DEG,
      want = clamp(((error * S.v) / (4 * G * TURN)) * (pattern ? 3 : 1), -limit, limit),
      full = GL.bankMax;
    input.roll = clamp((want + (want - bank)) / full, -1, 1);
  }

  // The instructor's glide is a fixed one, like the guided circle in thermal-ride.js: the real wind, speed and steering, with sink
  // and lift evened out, so that every wing arrives with the same height.
  function descent() {
    const a = S.schoolApproach;
    if (!a.points || a.passed) return;
    const to = a.points[a.leg],
      from = a.points[a.leg - 1],
      left = clamp(Math.hypot(S.pos.x - to.at.x, S.pos.z - to.at.y) / length(a, a.leg), 0, 1);
    S.vel.y += clamp((to.y + (from.y - to.y) * left - S.pos.y) * 0.7, -4, 4);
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
  SW.ferry = {
    on,
    approach,
    descent,
    field,
    released: () => !!S.schoolApproach?.released,
    kind: () => S.schoolApproach?.kind || kind(),
    leg: () => S.schoolApproach?.leg || 0, // the point of the pattern flown to, from 1
    // How much of the way from the launch to the first point is flown, 0..1
    gone() {
      const a = S.schoolApproach;
      if (!a?.points) return 0;
      return a.leg > 1 || a.released ? 1 : clamp(1 - Math.hypot(S.pos.x - a.roof.x, S.pos.z - a.roof.y) / a.far, 0, 1);
    }
  };
  SW.autopilot.modes.unshift(ferry);
})();
