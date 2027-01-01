/* How fast a pilot climbs in the thermals of the Florida map (src/world/worlds/florida-air.js; docs/FLORIDA.md, "The air"): the spread of
   their strength over the map, and the climb of a glider that circles in some of them, from the weakest to the strongest.
   Run: node tests/florida-climb.cjs [south|north|east] [seed]      Ends with code 1 when the best climb is not near 1,500 ft a minute (the owner's number). About 20 s.
   Uses: tests/harness.cjs. */
'use strict';
global.SW_FEATURES = { florida: true, aerotow: true }; // (the map is behind a DEV switch: docs/DEV-ONLY.md)
const [DAY = 'south', SEED = '1'] = process.argv.slice(2), // (which wind, and which dice: the strongest thermal of a day is luck)
  H = require('./harness.cjs')(undefined, +SEED, true);
H.errors.forEach(e => console.error('LOAD ERROR', e));
const r = JSON.parse(
  H.run(`(() => { const DAY = '${DAY}'; readInput = () => {}; store.set('mode', 'free'); mode = 'free'; worldKey = 'paradise'; E.loadWorld('paradise'); applyGlider('sport');
  SW.florida.setDay(DAY); store.set('windLevel', '1'); beginCountdown(); launchTap();
  const A = SW.aerotow.state, FPM = 196.85, dt = 1 / 60;
  while (SW.aerotow.on() && state === 'flying') { input.roll = clamp(-A.bank * 3 - A.x * 0.08, -1, 1); input.pitch = A.phase === 'roll' ? 0 : clamp(A.y * 0.3, -1, 1); flyStep(dt, 0); }
  // Every thermal of the map that works now
  const all = new Map(), home = S.pos.clone();
  for (let x = -40000; x <= 26000; x += 11000) for (let z = -9000; z <= 57000; z += 11000) { S.pos.set(x, 900, z);
    for (const f of E.world.rivalThermals(wind.t)) all.set(Math.round(f.x) + ',' + Math.round(f.z), f); }
  const list = [...all.values()].filter(f => f.young > 0.5).sort((a, b) => a.w - b.w), climbs = [];
  for (const k of [0.1, 0.5, 0.9, 0.98, 1]) {
    const f = list[Math.min(list.length - 1, Math.floor(k * list.length))], core = () => { const V = wind.mean(S.pos.y, {}), l = f.lk * (S.pos.y - f.g0); return [f.x + V.x * l, f.z + V.z * l]; };
    S.pos.y = 900; const c = core(); S.pos.x = c[0]; S.pos.z = c[1] - 40; if (state !== 'flying') break;
    let best = 0, t = 0, y0 = S.pos.y, mark = S.pos.y;
    for (; t < 150 && S.pos.y < 2050 && state === 'flying'; t += dt) { const [cx, cz] = core(); axes();
      const off = Math.atan2(cx - S.pos.x, cz - S.pos.z) - Math.atan2(_f.x, _f.z), a = Math.atan2(Math.sin(off), Math.cos(off));
      input.roll = Math.hypot(cx - S.pos.x, cz - S.pos.z) > 0.25 * f.r ? clamp(-a * 1.1, -0.6, 0.6) : 0.35; input.pitch = 0; flyStep(dt, 0);
      if (Math.floor(t / 15) !== Math.floor((t + dt) / 15)) { best = Math.max(best, (S.pos.y - mark) / 15); mark = S.pos.y; } }
    climbs.push({ k, air: f.w * FPM, mean: ((S.pos.y - y0) / t) * FPM, best: best * FPM, state });
  }
  const w = list.map(f => f.w * FPM); return JSON.stringify({ n: w.length, q: [0.1, 0.25, 0.5, 0.75, 0.9, 1].map(k => Math.round(w[Math.min(w.length - 1, Math.floor(k * w.length))])), climbs }); })()`)
);
console.log(`${r.n} thermals; air in the core, ft a minute: ${r.q.join(' ')} (10, 25, 50, 75, 90, 100 % of them are weaker)`);
for (const c of r.climbs)
  console.log(
    `  stronger than ${c.k * 100} %: air ${c.air.toFixed(0)}, climb ${c.mean.toFixed(0)} on average, ${c.best.toFixed(0)} in the best 15 s, ${c.state}`
  );
const top = r.climbs.length === 5 ? r.climbs[4].best : 0,
  ok = top > 1350 && top < 1650;
console.log(`${ok ? 'ok  ' : 'FAIL'} the strongest climb is ${top.toFixed(0)} ft a minute`);
process.exit(ok ? 0 : 1);
