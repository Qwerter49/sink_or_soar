/* Lookout career training, the first flights (GUIDE_FLIGHTS in modes/career.js). The pilot flies the launch and, on a prone flight,
   gets into the harness; TAKES seconds after take-off the instructor has the bar, and hands it back further on. Where, by the flight:
     shown  the first one, upright on the Alpha: after downwind and base, on final. The pilot lands
     roof   every other: at the red farmhouse beside the landing field, so the approach is the pilot's own
   It is fast on the way out, at 2x from the edge of the landing field to the end of the downwind leg (also when the pilot flies that leg), and at
   normal speed from the turn to base on.
   What Dusty says on the way: ui/flight-talk.js. The arrows on the ground: ui/approach-marks.js. Tests: tests/easy-soaring/ferry.cjs,
   tests/flight-talk.cjs. */
(() => {
  'use strict';
  const FT = 0.3048,
    ARRIVE = 400 * FT, // m above the field: the height you are handed over at, by the farmhouse
    TAKES = 5, // s after take-off that the pilot still has the bar
    SLOW_AT = [260, 130], // m from the farmhouse or the start of downwind: 20x beyond the first, 5x beyond the second, then DOWNWIND...
    DOWNWIND = 2, // ...x until the downwind leg ends
    // Your own downwind leg ends at the turn (less than this much of your way is still downwind), this far past the field's middle, or this low
    TURNED = { along: 0.4, u: -150, agl: 150 * FT },
    // The pattern that is flown for you: [m along the way you land, from the middle of the field; m to the farmhouse's side of it; ft up]
    PATTERN = [[60, 90, 300], [-170, 90, 200], [-170, 0, 140], [-90, 0, 70]], // prettier-ignore
    on = () => SW.autopilot.is(ferry);

  const kind = () => {
    const f = SW.career.current();
    return f && !f.daily && f.glider === 'alpha' && f.upright ? 'shown' : 'roof';
  };

  // Like the other pilots (rivals.js), land along the long axis, into the wind. Keep the choice through final. down: the way downwind goes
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
    if (S.ldT > 0 || S.airT < TAKES) return 0;
    approach();
    S.schoolApproach.kind = kind();
    return 20;
  }

  function axis() {
    const { lz, places } = E.world,
      down = approach(),
      dx = -down.x,
      dz = -down.z,
      side = (places.redHouse.x - lz.x) * -dz + (places.redHouse.z - lz.z) * dx < 0 ? -1 : 1;
    return { lz, dx, dz, side };
  }
  // Where a spot lies from the field: u m along the way you land, v m to the farmhouse's side
  function field(x, z) {
    const { lz, dx, dz, side } = axis();
    return { u: (x - lz.x) * dx + (z - lz.z) * dz, v: ((x - lz.x) * -dz + (z - lz.z) * dx) * side };
  }
  // ...and the spot that lies there
  const spot = (u, v) => {
    const { lz, dx, dz, side } = axis();
    return new THREE.Vector2(lz.x + dx * u - dz * v * side, lz.z + dz * u + dx * v * side);
  };

  function plan(a) {
    const house = E.world.places.redHouse,
      ground = E.groundAt(E.world.lz.x, E.world.lz.z),
      from = new THREE.Vector2(S.pos.x, S.pos.z);
    a.points =
      a.kind === 'shown'
        ? PATTERN.map(([u, v, ft]) => ({ at: spot(u, v), y: ground + ft * FT }))
        : [{ at: new THREE.Vector2(house.x, house.z), y: ground + ARRIVE }];
    a.points.unshift({ at: from, y: S.pos.y });
    a.leg = 1; // the point flown to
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
    if (!a.points) plan(a);
    pos.set(S.pos.x, S.pos.z);
    const last = a.points.length - 1,
      over = past(a);
    if (a.leg < last && (over >= 0 || pos.distanceTo(a.points[a.leg].at) < 30)) a.leg++;
    else if (over >= 0) a.passed = true;
    if (a.passed) return 0;
    const d = pos.distanceTo(a.points[a.leg].at);
    return a.leg > 2 ? 1 : a.leg > 1 || d < SLOW_AT[1] ? DOWNWIND : d < SLOW_AT[0] ? 5 : 20;
  }

  // Your own downwind leg, after he hands you the bar by the farmhouse: still at DOWNWIND x, until the leg ends. A speed you pick stays.
  function rest() {
    const a = S.schoolApproach;
    if (!a || !a.fast) return;
    if (simSpeed !== DOWNWIND) {
      a.fast = false;
      return;
    }
    axes();
    const way = _f.x * a.down.x + _f.z * a.down.z,
      flew = way > TURNED.along;
    a.downwind = a.downwind || flew;
    if ((a.downwind && !flew) || field(S.pos.x, S.pos.z).u < TURNED.u || S.agl < TURNED.agl) {
      a.fast = false;
      SW.setSimSpeed(1);
    }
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
    // the speed he leaves you at (sim/autopilot.js): your own downwind leg goes on at DOWNWIND x
    leaves_at: () => (S.schoolApproach?.kind === 'roof' && S.schoolApproach.passed ? DOWNWIND : 1),
    rest,
    start,
    frame,
    steer,
    over(interrupted) {
      if (interrupted) return;
      S.schoolApproach.released = true;
      S.schoolApproach.fast = simSpeed === DOWNWIND;
      centreBar();
      showFlash('YOU HAVE THE GLIDER');
    }
  };
  SW.ferry = {
    on,
    // A new run: the 2x of a downwind leg that was never finished is not left on
    reset() {
      if (S.schoolApproach?.fast && simSpeed === DOWNWIND) SW.setSimSpeed(1);
    },
    approach,
    descent,
    field,
    spot,
    released: () => !!S.schoolApproach?.released,
    kind: () => S.schoolApproach?.kind || kind(),
    leg: () => S.schoolApproach?.leg || 0 // the point of the pattern flown to, from 1; 0 before he has the bar
  };
  SW.autopilot.modes.unshift(ferry);
})();
