/* The line for the ramp: where the other pilots wait with their gliders on their shoulders, and how they walk there.

   The line begins at the top of the ramp and goes on as the way that leads to its end (at Lookout along the road's shoulder). A place on it is s, m along it from the
   ramp. Whoever stands in it moves up as those in front go. A pilot who comes from the set-up area walks round the other gliders (the `way` of their place)
   to where that meets the line's way, waits there for a gap, and follows the one in front: from there on nobody can pass anybody, so nobody walks through
   anybody. Who is first is who is nearest the ramp, not who set out first. Drawing and timing are elsewhere: the cross-country and what a pilot does on the ramp
   in modes/rivals.js, a Full day in modes/day-rivals.js.

     place(r, q)            put pilot r in the q-th place (0 first), at once
     join(r, spot, turn)    r picks up the glider that stands at spot ({ x, z, yaw, y, pitch (as it stood) }) and starts for the line
     walk(r, dt, all, to)   dt s of walking: to place s = to, or without `to` to the end of the line, behind those of `all` who are in front. True once there,
                            looking the right way
     first(r, all)          has r nobody of `all` in front of them on the way to the ramp?
     spotOf(q)              s of the q-th place
     at(s)                  { x, z, yaw } there, one reused object (yaw: rad to the left of -z, looking along the line to the ramp)
     WALK                   m/s
   A pilot's fields: s (null: not on the line's way yet), way (the points still to walk before it, or null), turn (who goes first: the lowest), walkV (m/s they walk now), lift (0 .. 1: how far the glider
   is off the ground) and stood ({ y, pitch } it had there).

   To change: where the line runs is `setup.line` in the world's file ([x, z] points, the first where the run begins), how they get there the `way` of each
   place in `setup.rigs` ([x, z] points, the last one on the line, past the last who stands in it); how tight it is FIRST and GAP.
   Uses: world/engine-world.js, THREE (three.js r128, loaded from index.html). Used by: modes/rivals.js, modes/day-rivals.js. */
(function () {
  'use strict';
  const FIRST = 6, // m from the start of the run to the first in line
    GAP = 4.6, // m from one to the next: a glider is 3.5 m from nose to keel
    WALK = 1.6, // m/s, with a glider on the shoulders
    TURN = 1.8, // rad/s
    LIFT_S = 1.2, // s to pick the glider up
    HOLD = 4.5, // m from the line's way: where they wait for a gap in it
    ROOM = 6, // m: how near they come to another one with a glider on the way there...
    PATIENCE = 25, // ...and s after which they go on all the same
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
    Object.assign(r, { mode: 'wait', yaw: p.yaw, s: spotOf(q), way: null, turn: q, walkV: 0, runV: 0, lift: 1, stood: null, placed: true });
  }
  function join(r, spot, turn) {
    r.pos.set(spot.x, 0, spot.z);
    stand(r);
    const way = (spot.way && spot.way.length ? spot.way : [[at(spotOf(turn)).x, at(spotOf(turn)).z]]).map(([x, z]) => [x, z]),
      end = way[way.length - 1],
      meets = nearest(end[0], end[1]),
      p = at(meets);
    way[way.length - 1] = [p.x, p.z];
    Object.assign(r, {
      mode: 'wait',
      yaw: spot.yaw,
      s: null,
      way,
      meets,
      stuck: 0,
      turn,
      walkV: 0,
      runV: 0,
      lift: 0,
      stood: spot,
      placed: true
    });
  }
  // The s where the line's way comes nearest to (x, z)
  function nearest(x, z) {
    let best = 0,
      d = Infinity;
    points().forEach(([px, pz], i) => {
      const far = (px - x) ** 2 + (pz - z) ** 2;
      if (far < d) [d, best] = [far, i];
    });
    return best * STEP;
  }
  const about = o => o.placed && !o.dnf && (o.mode === 'wait' || o.mode === 'walk'); // (on foot with a glider)
  const first = (r, all) => r.s != null && !all.some(o => o !== r && about(o) && o.s != null && o.s < r.s);
  // Onto the line's way: r is behind those who are nearer the ramp, and in front of everybody who has yet to get there
  function enter(r, all) {
    r.s = r.meets;
    const waiting = all.filter(o => about(o) && o.mode === 'wait'),
      turns = waiting.map(o => o.turn).sort((a, b) => a - b),
      far = o => (o.s == null ? Infinity : o.s);
    waiting
      .sort((a, b) => (far(a) === far(b) ? a.turn - b.turn : far(a) - far(b)))
      .forEach((o, i) => {
        o.turn = turns[i];
        if (o.line != null) o.line = o.turn;
      });
  }
  // How far it is still to the line's way
  function rest(r) {
    let d = 0,
      [x, z] = [r.pos.x, r.pos.z];
    for (const [nx, nz] of r.way || []) {
      d += Math.hypot(nx - x, nz - z);
      [x, z] = [nx, nz];
    }
    return d;
  }
  // Would r, on the way to (x, z), walk into somebody? Whoever has less far to go goes first
  function blocked(r, all, x, z) {
    const dx = x - r.pos.x,
      dz = z - r.pos.z,
      left = rest(r);
    return all.some(o => {
      if (o === r || !about(o)) return false;
      const ox = o.pos.x - r.pos.x,
        oz = o.pos.z - r.pos.z;
      return (
        ox * dx + oz * dz > 0 &&
        (o.s != null ? Math.hypot(ox, oz) < GAP : Math.hypot(ox, oz) < ROOM && (rest(o) < left || (rest(o) === left && o.turn < r.turn)))
      );
    });
  }
  // The walk to the line's way
  function approach(r, dt, all) {
    const [x, z] = r.way[0],
      dx = x - r.pos.x,
      dz = z - r.pos.z,
      d = Math.hypot(dx, dz);
    if (r.s == null) {
      const near = r.way.length === 1 && d < HOLD,
        gap = !all.some(o => o !== r && about(o) && o.s != null && o.s > r.meets - GAP && o.s < r.meets + GAP + 2);
      if (near && gap) enter(r, all);
      else if (near) return;
      else if (blocked(r, all, x, z) && r.stuck < PATIENCE) {
        r.stuck += dt;
        return;
      }
    }
    if (d < 0.3) {
      r.way.shift();
      r.stuck = 0;
      if (!r.way.length) r.way = null;
      return;
    }
    const off = turn(r, Math.atan2(-dx, -dz), dt),
      step = Math.min(d, WALK * dt * Math.max(0, Math.cos(Math.min(off, Math.PI / 2)))); // (they turn round before they set off)
    r.pos.x += (dx * step) / d;
    r.pos.z += (dz * step) / d;
    stand(r);
    r.walkV = step / dt;
  }
  // Where in the line r's place is: behind everybody nearer the ramp
  function myPlace(r, all) {
    let n = 0,
      to = 0;
    for (const o of all) {
      if (o === r || !about(o) || o.s == null || o.s >= r.s) continue;
      if (o.mode === 'wait') n++;
      to = Math.max(to, o.s + GAP);
    }
    return Math.max(to, spotOf(n));
  }
  function walk(r, dt, all, to) {
    r.walkV = 0;
    if (dt <= 0) return false;
    if (r.lift < 1) {
      r.lift = Math.min(1, r.lift + dt / LIFT_S);
      return false;
    }
    if (r.way) {
      approach(r, dt, all);
      return false;
    }
    if (to === undefined) to = myPlace(r, all);
    const by = Math.max(0, Math.min(WALK * dt, r.s - to)); // (nobody steps back)
    r.s -= by;
    r.walkV = by / dt;
    const p = at(r.s);
    r.pos.x = p.x;
    r.pos.z = p.z;
    stand(r);
    return turn(r, r.s < 2 ? 0 : p.yaw, dt) < 0.05 && r.s <= to + 0.01;
  }
  SW.launchLine = { WALK, place, join, walk, first, spotOf, at };
})();
