/* A simulated pilot for the race course at Lookout (src/world/worlds/lookout-course.js): flies from gate to gate with the bar, as a player would, a few
   metres over the ground. Runs inside the game's page: H.run(text of this file) in tests/race-course.cjs, P.run(...) in tests/playtest/race.cjs.
     RACER.start(glider, low, fast)   on the ramp, ready. low: m over the ground that it aims for. fast: holds the bar further in
     RACER.fly(until, most)           flies until until() is true, the race is over, or most s of the game
     RACER.gates                      a line for each gate passed */
'use strict';
globalThis.RACER = (() => {
  let line = [],
    at = 0,
    prone = false,
    fast = true,
    passed = 0;
  const gatesLog = [];
  // The way: from the ramp through every gate, along the lane between them, a point every 4 m
  function way(low) {
    const C = E.world.course,
      st = E.world.start,
      stops = [{ x: 0, z: st.z - 45, y: E.gridH(0, st.z) - 3 }];
    E.gates.forEach((g, i) => {
      const { s, off } = C.GATES[i],
        before = i && C.GATES[i - 1].s != null ? C.GATES[i - 1] : null;
      if (before)
        for (let m = before.s + 25; m < s - 12; m += 25) {
          const q = C.place(m, lerp(before.off, off, U.smooth(before.s, s, m)));
          stops.push({ x: q.x, z: q.z, y: E.groundAt(q.x, q.z) + low });
        }
      const { x, y, z } = g.pos;
      stops.push({ x, z, y: g.type === 'ring' ? y - 1 : E.groundAt(x, z) + low });
    });
    const [a, b] = stops.slice(-2);
    stops.push({ x: b.x + 2 * (b.x - a.x), z: b.z + 2 * (b.z - a.z), y: b.y });
    return stops.slice(1).flatMap((b, i) => {
      const a = stops[i],
        n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 4));
      return Array.from({ length: n }, (_, k) => ({ x: lerp(a.x, b.x, k / n), z: lerp(a.z, b.z, k / n), y: lerp(a.y, b.y, k / n) }));
    });
  }
  function steer() {
    const far = p => Math.hypot(p.x - S.pos.x, p.z - S.pos.z);
    let best = at;
    for (let i = at; i < Math.min(line.length, at + 25); i++) if (far(line[i]) < far(line[best])) best = i;
    at = best;
    axes();
    const v = Math.max(9, S.v),
      ahead = clamp(v * 1.5, 16, 40) / 4,
      point = k => line[Math.min(line.length - 1, at + Math.round(ahead * k))],
      side = point(1),
      down = point(1.2);
    let turn = Math.atan2(side.x - S.pos.x, S.pos.z - side.z) - Math.atan2(S.vdir.x, -S.vdir.z);
    turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
    const bank = Math.atan2(-_r.y, _u.y),
      want = clamp(Math.atan((2 * v * v * Math.sin(turn)) / Math.max(12, far(side)) / 9.8), -1.05, 1.05),
      path = Math.asin(clamp(S.vdir.y, -1, 1)),
      wanted = Math.atan2(down.y - S.pos.y, far(down));
    input.roll = clamp((want - bank) * 2.2, -1, 1);
    input.pitch = clamp(Math.max((fast ? 0.5 : 0.25) + 2.2 * (path - wanted) - 0.15 * Math.abs(bank), S.v < 11 ? 0.2 : -1), -0.35, 1);
  }
  return {
    gates: gatesLog,
    start(glider, low = 9, isFast = true) {
      readInput = () => {}; // (the bar is this pilot's)
      applyGlider(glider);
      mode = 'race';
      E.setMode('race');
      beginCountdown();
      line = way(low);
      at = passed = gatesLog.length = 0;
      prone = false;
      fast = isFast;
      input.roll = input.pitch = 0;
      for (let i = 0; i < 60; i++) flyStep(1 / 60, 0);
      launchTap();
    },
    fly(until = () => false, most = 260) {
      for (let t = 0; t < most && !until(); t += 1 / 60) {
        if (state === 'launch') Object.assign(input, { roll: 0, pitch: 0.15 });
        else if (state === 'flying') {
          if (!prone && S.airT > 1.2) {
            prone = true;
            launchTap();
          }
          steer();
        } else break;
        flyStep(1 / 60, 0);
        if (nextGate !== passed) {
          gatesLog.push({ gate: nextGate, state: E.gates[passed].state, time: elapsed, v: S.v, agl: S.agl });
          passed = nextGate;
        }
      }
      return state;
    }
  };
})();
