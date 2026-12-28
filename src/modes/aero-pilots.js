/* The aerobatics crew of career mode in the air: three of the other pilots (src/modes/rivals.js) fly wingovers over the valley in the calm air of a morning or an
   evening, and loops when you fly the Litespeed (they fly copies of your glider). When they go is src/modes/day-rivals.js.
   It is a drawn line, not a simulated glider: each figure is a curve of heading, climb angle and speed by time (FIGURES), flown one after another between two
   points in front of launch. Low, or with all figures flown, the pilot is handed back to rivals.js and lands like the others.
   To change: how many figures each flies in day-rivals.js (CREW.aero), how they look in FIGURES.
     begin()          a new flight's state, plain data: it is kept with the day
     step(r, a, ...)  fly pilot r on by dt s; false when they are done and rivals.js flies them again
   Uses: util/util.js; once the game runs: modes/rivals.js, sim/free-score.js (FF_PTS), world/engine-world.js.   Used by: modes/day-rivals.js. */
(function () {
  'use strict';
  const { clamp, lerp } = SW.util,
    DEG = Math.PI / 180;
  const OUT = 950, // m in front of launch: where they fly
    SIDE = 380, // m left and right of it: the two points they fly between
    LOW = 130, // m over the landing field: enough, off to land
    SINK = 1.4; // m/s, the glide's own
  /* t: s it takes; at k (0..1): turn (deg from the line flown along), climb (deg up), roll (deg), v (m/s). way: 1 or -1, which side a wingover goes */
  const FIGURES = {
    // off the ramp and out over the valley
    out: { t: 42, at: () => ({ turn: 0, climb: 0, roll: 0, v: 16 }) },
    // the dive that gives the speed
    dive: { t: 5, at: k => ({ turn: 0, climb: -24 * Math.sin(Math.PI * k), roll: 0, v: 13 + 7 * k }) },
    /* up and round, on edge over the top, and down the other side. It ends as far to one side of the line as it began to the other: the next one swings back */
    wingover: {
      t: 6.5,
      at: (k, way) => ({
        turn: -way * 65 * Math.cos(Math.PI * k),
        climb: 38 * Math.sin(2 * Math.PI * k),
        roll: way * 98 * Math.sin(Math.PI * k) ** 1.5,
        v: 20 - 9 * Math.sin(Math.PI * k)
      })
    },
    loopDive: { t: 5, at: k => ({ turn: 0, climb: -46 * Math.sin(Math.PI * Math.min(1, 1.05 * k)), roll: 0, v: 14 + 14 * k }) },
    loop: { t: 5.5, at: k => ({ turn: 0, climb: 360 * k, roll: 0, v: 28 - 13 * Math.sin(Math.PI * k) }) }
  };
  // wos, loops: how many they fly today
  const begin = (wos, loops) => ({
    left: [...Array(wos).fill('wingover'), ...Array(loops).fill('loop')],
    now: 'out',
    t: 0,
    way: 1,
    side: 1,
    line: null,
    pts: 0
  });

  // Toward the point they fly to next, turned a little at a time
  function aim(r, a, dt) {
    const { start } = SW.engine.world,
      across = () => ({ x: start.x + a.side * SIDE, z: start.z - OUT });
    let to = across();
    if (Math.hypot(to.x - r.pos.x, to.z - r.pos.z) < 150) {
      a.side = -a.side;
      to = across();
    }
    const want = Math.atan2(-(to.x - r.pos.x), -(to.z - r.pos.z));
    if (a.line === null) a.line = r.yaw;
    const off = Math.atan2(Math.sin(want - a.line), Math.cos(want - a.line));
    a.line += clamp(off, -22 * DEG * dt, 22 * DEG * dt);
  }
  // The figure is over: score it and pick the next. A dive goes before the first wingover and before each loop
  function next(a) {
    if (a.now === 'wingover' || a.now === 'loop') {
      a.pts += FF_PTS[a.now];
      a.left.shift();
      if (a.now === 'wingover') a.way = -a.way;
    }
    a.t = 0;
    a.now = a.now === 'out' && a.left[0] ? 'dive' : a.left[0] === 'loop' && a.now !== 'loopDive' ? 'loopDive' : a.left[0] || '';
  }
  function step(r, a, dt, draw) {
    const E = SW.engine,
      { lz } = E.world;
    if (!a.now) return false;
    if (
      a.t === 0 &&
      a.now !== 'out' &&
      a.now !== 'loop' &&
      (r.pos.y - E.groundAt(lz.x, lz.z) < LOW || r.pos.y - E.groundAt(r.pos.x, r.pos.z) < 90)
    ) {
      a.now = '';
      return false;
    }
    let pose;
    for (let left = dt; left > 1e-6 && a.now;) {
      const h = Math.min(0.1, left),
        f = FIGURES[a.now];
      left -= h;
      a.t = Math.min(f.t, a.t + h);
      if (a.now !== 'loop') aim(r, a, h);
      pose = f.at(a.t / f.t, a.way);
      const yaw = a.line + pose.turn * DEG,
        flat = pose.v * Math.cos(pose.climb * DEG);
      r.pos.x -= Math.sin(yaw) * flat * h;
      r.pos.z -= Math.cos(yaw) * flat * h;
      r.pos.y += (pose.v * Math.sin(pose.climb * DEG) - SINK) * h;
      r.yaw = yaw;
      if (a.t >= f.t) next(a);
    }
    if (draw && pose) {
      // (eased, so that one figure runs into the next)
      const k = Math.min(1, draw * 8);
      a.climb = Math.abs(pose.climb - (a.climb || 0)) > 180 ? pose.climb : lerp(a.climb || 0, pose.climb, k);
      a.roll = lerp(a.roll || 0, pose.roll, k);
      r.disp = null;
      r.bank = 0;
      r.mesh.position.copy(r.pos);
      r.mesh.rotation.set(a.climb * DEG, r.yaw, a.roll * DEG, 'YXZ');
      SW.rivals.posePilot(r.mesh, { up: 0, speed: pose.v, push: false, ramp: false, flying: true }, draw);
    }
    return true;
  }
  SW.aeroPilots = { begin, step };
})();
