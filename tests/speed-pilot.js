/* A simulated pilot for the speed races (src/world/worlds/dolomites-races.js): runs off the start on foot and flies the line with the bar, as a player would. It
   looks over the ground first and plans how high it can be at each point. Runs inside the game's page: tests/speed-races.cjs, tests/playtest/speed.cjs.
     SPEEDER.start(glider, low)   on the start, ready. low: m over the ground that it aims for
     SPEEDER.fly(until, most)     flies until until() is true, the race is over, or most s of the game
     SPEEDER.log                  one entry a second: [s along the line, m from it, m over the ground, clearance, m/s] */
'use strict';
globalThis.SPEEDER = (() => {
  const FLAT = 0.1, // the flattest and the steepest way down that it can fly
    STEEP = 0.5;
  let line = [],
    at = 0,
    prone = false;
  const log = [];
  function plan(low) {
    const o = SW.dolomitesRaces.lines[E.world.key].pts.map(p => {
      const side = k => E.groundAt(p.x - p.uz * k, p.z + p.ux * k);
      return { ...p, y: Math.max(side(0), side(6), side(-6)) + low };
    });
    // through the middle of each ring
    for (const g of E.gates) {
      if (g.type !== 'ring') continue;
      const near = o.reduce((a, b) => (Math.hypot(b.x - g.pos.x, b.z - g.pos.z) < Math.hypot(a.x - g.pos.x, a.z - g.pos.z) ? b : a));
      near.y = Math.max(near.y, g.pos.y);
    }
    for (let k = 0; k < 3; k++) {
      for (let i = o.length - 2; i >= 0; i--) o[i].y = Math.max(o[i].y, o[i + 1].y + FLAT * (o[i + 1].s - o[i].s));
      for (let i = 1; i < o.length; i++) o[i].y = Math.max(o[i].y, o[i - 1].y - STEEP * (o[i].s - o[i - 1].s));
    }
    // past the finish it goes on straight
    const e = o[o.length - 1];
    for (let k = 1; k < 20; k++) o.push({ ...e, x: e.x + 5 * k * e.ux, z: e.z + 5 * k * e.uz, s: e.s + 5 * k });
    return o;
  }
  const far = p => Math.hypot(p.x - S.pos.x, p.z - S.pos.z);
  function steer() {
    let best = at;
    for (let i = at; i < Math.min(line.length, at + 20); i++) if (far(line[i]) < far(line[best])) best = i;
    at = best;
    axes();
    const v = Math.max(10, S.v),
      ahead = m => line[Math.min(line.length - 1, at + Math.round(m / 5))],
      side = ahead(clamp(v * 1.5, 18, 45)),
      down = ahead(clamp(v * 1.1, 15, 35));
    let turn = Math.atan2(side.x - S.pos.x, S.pos.z - side.z) - Math.atan2(S.vdir.x, -S.vdir.z);
    turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
    const bank = Math.atan2(-_r.y, _u.y),
      want = clamp(Math.atan((2 * v * v * Math.sin(turn)) / Math.max(12, far(side)) / 9.8), -1.1, 1.1),
      path = Math.asin(clamp(S.vdir.y, -1, 1)),
      wanted = Math.atan2(down.y - S.pos.y, far(down));
    input.roll = clamp((want - bank) * 2.2, -1, 1);
    input.pitch = clamp(Math.max(0.5 + 2.2 * (path - wanted) - 0.15 * Math.abs(bank), S.v < 12 ? 0.25 : -1), -0.35, 1);
  }
  return {
    log,
    start(glider, low = 7) {
      readInput = () => {}; // (the bar is this pilot's)
      applyGlider(glider);
      mode = 'race';
      E.setMode('race');
      beginCountdown();
      line = plan(low);
      at = log.length = 0;
      prone = false;
      input.roll = input.pitch = 0;
      for (let i = 0; i < 60; i++) flyStep(1 / 60, 0);
      launchTap();
    },
    fly(until = () => false, most = 400) {
      for (let t = 0; t < most && !until(); t += 1 / 60) {
        if (state === 'launch') Object.assign(input, { roll: 0, pitch: 0.15 });
        else if (state === 'flying') {
          if (!prone && S.airT > 1.2) {
            prone = true;
            launchTap();
            setVG(0.6);
          }
          steer();
        } else break;
        flyStep(1 / 60, 0);
        if (elapsed > log.length) {
          const p = line[at];
          log.push([p.s, (S.pos.x - p.x) * -p.uz + (S.pos.z - p.z) * p.ux, S.agl, S.prox, S.v]);
        }
      }
      return state;
    }
  };
})();
