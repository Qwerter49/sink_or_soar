/* The line for the ramp: where the other pilots wait with their gliders on their shoulders, and how they walk there.

   The line begins at the top of the ramp and curves into the set-up area. A place in it is s, m along it from the ramp. Whoever stands in it moves up as
   those in front go; a pilot who comes from the set-up area walks from their glider's place to the end of the line. Drawing and timing are elsewhere:
   the cross-country and what a pilot does on the ramp in modes/rivals.js, a Full day in modes/day-rivals.js.

     place(r, q)            put pilot r in the q-th place (0 first), at once
     join(r, spot, turn)    r picks up the glider that stands at spot ({ x, z, yaw, y, pitch (as it stood) }) and starts for the line
     walk(r, dt, to)        dt s of walking toward place s = to. True once there, looking the right way
     spotOf(q)              s of the q-th place
     at(s)                  { x, z, yaw } there, one reused object (yaw: rad to the left of -z, looking along the line to the ramp)
     WALK                   m/s
   A pilot's fields: s (null: not in the line yet), turn (who goes first: the lowest), walkV (m/s they walk now), lift (0 .. 1: how far the glider
   is off the ground) and stood ({ y, pitch } it had there).

   To change: where the line runs is `setup.line` in the world's file ([x, z] points, the first where the run begins); how tight it is FIRST and GAP.
   Uses: world/engine-world.js, THREE (three.js r128, loaded from index.html). Used by: modes/rivals.js, modes/day-rivals.js. */
(function () {
  'use strict';
  const FIRST = 6, // m from the start of the run to the first in line
    GAP = 4.6, // m from one to the next: a glider is 3.5 m from nose to keel
    WALK = 1.6, // m/s, with a glider on the shoulders
    TURN = 1.8, // rad/s
    LIFT_S = 1.2, // s to pick the glider up
    STEP = 0.5, // m between two points of the path as it is kept
    HANG = 2.7; // m: the hang point over the ground, carried

  let path = null; // { world, pts: [[x, z]] every STEP m }
  function points() {
    const { world } = SW.engine;
    if (path && path.world === world) return path.pts;
    const { ramp, setup } = world,
      z = ramp.zTop + 3,
      line = (setup && setup.line) || [
        [ramp.x, z],
        [ramp.x - 6, z + 4],
        [ramp.x - 7, z + 60]
      ],
      curve = new THREE.CatmullRomCurve3(
        line.map(([x, z]) => new THREE.Vector3(x, 0, z)),
        false,
        'centripetal'
      ),
      n = Math.max(2, Math.round(curve.getLength() / STEP));
    path = { world, pts: curve.getSpacedPoints(n).map(p => [p.x, p.z]) };
    return path.pts;
  }
  const _at = { x: 0, z: 0, yaw: 0 };
  function at(s) {
    const pts = points(),
      k = Math.max(0, s / STEP),
      i = Math.min(pts.length - 2, Math.floor(k)),
      f = k - i, // (past its end the line goes straight on)
      [ax, az] = pts[i],
      [bx, bz] = pts[i + 1];
    _at.x = ax + (bx - ax) * f;
    _at.z = az + (bz - az) * f;
    _at.yaw = Math.atan2(bx - ax, bz - az);
    return _at;
  }
  const spotOf = q => FIRST + GAP * q;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const stand = r => (r.pos.y = SW.engine.groundAt(r.pos.x, r.pos.z) + HANG);
  // Turn toward yaw; returns how far off it is still
  function turn(r, yaw, dt) {
    const off = wrap(yaw - r.yaw),
      by = Math.max(-TURN * dt, Math.min(TURN * dt, off));
    r.yaw = wrap(r.yaw + by);
    return Math.abs(off - by);
  }

  function place(r, q) {
    const p = at(spotOf(q));
    r.pos.set(p.x, 0, p.z);
    stand(r);
    Object.assign(r, { mode: 'wait', yaw: p.yaw, s: spotOf(q), turn: q, walkV: 0, runV: 0, lift: 1, stood: null, placed: true });
  }
  function join(r, spot, turn) {
    r.pos.set(spot.x, 0, spot.z);
    stand(r);
    Object.assign(r, { mode: 'wait', yaw: spot.yaw, s: null, turn, walkV: 0, runV: 0, lift: 0, stood: spot, placed: true });
  }
  function walk(r, dt, to) {
    r.walkV = 0;
    if (dt <= 0) return false;
    if (r.lift < 1) {
      r.lift = Math.min(1, r.lift + dt / LIFT_S);
      return false;
    }
    let step = WALK * dt;
    if (r.s == null) {
      const p = at(to),
        dx = p.x - r.pos.x,
        dz = p.z - r.pos.z,
        d = Math.hypot(dx, dz);
      if (d > 0.05) {
        const off = turn(r, d > 0.5 ? Math.atan2(-dx, -dz) : p.yaw, dt);
        step *= Math.max(0, Math.cos(Math.min(off, Math.PI / 2))); // (they turn round before they set off)
        const k = Math.min(1, step / d);
        r.pos.x += dx * k;
        r.pos.z += dz * k;
        stand(r);
        r.walkV = Math.min(step, d) / dt;
        return false;
      }
      r.s = to;
    }
    const by = Math.max(0, Math.min(step, r.s - to)); // (nobody steps back)
    r.s -= by;
    r.walkV = by / dt;
    const p = at(r.s);
    r.pos.x = p.x;
    r.pos.z = p.z;
    stand(r);
    return turn(r, r.s < 2 ? 0 : p.yaw, dt) < 0.05 && r.s <= to + 0.01;
  }
  SW.launchLine = { WALK, place, join, walk, spotOf, at };
})();
