/* The other pilots' gliders at the set-up area (src/modes/pilot-gliders.js) and their line for the ramp (src/modes/launch-line.js): a Daily comp at Lookout
   from the grass to the air, and the places of both sites.
   Run: node tests/launch-line.cjs
   Uses: page.cjs, three (npm install). What it can't show: how it looks (tests/playtest). */
'use strict';
const { open } = require('./page.cjs');

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}

(async () => {
  const P = open({
      saved: { flights: 3, world: 'lookout', mode: 'free', dayWeather: 'steady', dayFog: 'none', windLevel: 1, glider: 'falcon' }
    }),
    j = code => JSON.parse(P.run(`JSON.stringify(${code})`));
  for (const button of ['#btnComp', '#btnDayComp', '#btnFly']) await P.click(button);
  await P.wait(60, "state === 'setup'");
  P.run('SW.careerUi.close()');
  await P.wait(1);
  const pilots = () =>
    j(`SW.dayRivals.pilots().map(p => ({ name: p.r.name, rig: p.rig, up: p.up, line: p.r.line, mode: p.r.mode, now: !!p.now, s: p.r.s, x: p.r.pos.x,
      d: p.r.pos.z - E.world.rimZ(p.r.pos.x), on: p.r.mode === 'wait' || p.r.mode === 'walk' }))`);

  // Setting up
  P.run('SW.day.start(SW.day.DAWN + 0.06)');
  await P.wait(1);
  let all = pilots();
  check(
    'the first one is setting up in the morning, the last one has not come yet',
    all[0].rig === 0 && all[0].up < 1 && all[4].rig == null,
    all
  );
  P.run('SW.day.start(9)');
  await P.wait(1);
  P.run(`SW.dayRivals.pilots().forEach(p => Object.assign(p, { ready: p.flights.length ? 9 : p.ready }))`);
  await P.wait(1);
  all = pilots();
  check(
    'all five gliders stand on the grass, each on its own place',
    new Set(all.map(p => p.rig)).size === 5 && all.every(p => p.up === 1),
    all
  );
  check('their pilots stand beside them', j('SW.setupPilots.spots()').length === 5, j('SW.setupPilots.spots()'));

  // With all of them there you still get everywhere: fill the walkable ground from where you arrive, in steps of 0.4 m
  const reached = j(`(() => {
    const S = 0.4, { x, z } = E.world.setup.you, seen = new Set(['0,0']), todo = [[0, 0]];
    while (todo.length) {
      const [i, k] = todo.pop();
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const key = (i + a) + ',' + (k + b);
        if (seen.has(key) || !setupWalk.free(x + (i + a) * S, z + (k + b) * S, { x: x + i * S, z: z + k * S })) continue;
        seen.add(key);
        todo.push([i + a, k + b]);
      }
    }
    const at = (px, pz) => [...Array(9)].some((_, n) => seen.has((Math.round((px - x) / S) + (n % 3) - 1) + ',' + (Math.round((pz - z) / S) + Math.floor(n / 3) - 1))),
      d = E.world.ramp.zEnd;
    return { stairs: at(-31.5, d + 10.5), posters: [-49.25, -47.9, -46.6, -45.3].map(x => at(x, d + 14.6)), porch: [-41, -39, -37.5].map(x => at(x, d + 12)), ramp: at(0, d + 20), boxes: E.world.setup.boxes.map(b => at(b.x, b.z + b.half[1] + 1)),
      glider: at(E.world.setup.glider.x, E.world.setup.glider.z + 4), beside: SW.setupPilots.spots().map(s => at(s.x - 1.2, s.z) || at(s.x + 1.2, s.z) || at(s.x, s.z - 1.2)) };
  })()`);
  check('...and you can walk to everything between them', Object.values(reached).flat().every(Boolean), reached);

  // The line
  P.run(`E.world.start; SW.dayWind.launchable = () => true; SW.dayWind.atLaunch = o => Object.assign(o || {}, { speed: 5, from: 0 })`);
  await P.wait(1);
  all = pilots();
  check(
    'it is good: all five head for the line',
    all.every(p => p.line != null && p.rig == null),
    all
  );
  let last = all,
    jump = 0,
    far = 0,
    road = new Set(),
    close = 99;
  for (let i = 0; i < 260; i++) {
    await P.wait(0.5);
    all = pilots();
    all.forEach((p, k) => {
      if (p.now || last[k].now) return;
      jump = Math.max(jump, Math.hypot(p.x - last[k].x, p.d - last[k].d));
      far = Math.max(far, p.d);
      if (p.d > 24) road.add(p.name);
      all.slice(k + 1).forEach(q => p.on && q.on && (close = Math.min(close, Math.hypot(p.x - q.x, p.d - q.d))));
    });
    last = all;
  }
  check('they walk there, nobody jumps', jump > 0.3 && jump < 1.2, jump);
  check('all five walk on the road on their way', road.size === 5, [...road]);
  check('nobody goes into the woods across it', far < 31, far);
  check('and nobody walks through anybody: they stay 4 m apart', close > 4, close);
  check(
    'five in line, one behind the other',
    all.every((p, i) => Math.abs(p.s - 6 - 4.6 * all.filter(q => q.line < p.line).length) < 0.1),
    all
  );
  check(
    'it runs to the right of the ramp, away from your glider and the van',
    Math.max(...all.map(p => p.x)) > 20 && all.every(p => p.x > 3),
    all
  );
  check(
    'you can pass between them',
    P.run(`SW.dayRivals.pilots().every(p => setupWalk.free(p.r.pos.x + 2.3, p.r.pos.z, { x: p.r.pos.x + 2.3, z: p.r.pos.z + 0.3 }))`)
  );
  check(
    'in the end they stand off the road',
    all.every(p => p.d < 23),
    all
  );
  const order = all.slice().sort((a, b) => a.s - b.s).map(p => p.name); // prettier-ignore
  let gone = [];
  for (let i = 0; i < 400 && gone.length < 5; i++) {
    await P.wait(1);
    for (const p of pilots())
      if (p.now && p.mode !== 'wait' && p.mode !== 'walk' && p.mode !== 'run' && !gone.includes(p.name)) gone.push(p.name);
    if (gone.length === 1) all = pilots();
  }
  check('they go in the order they stand in, and all five get off', gone.join() === order.join(), { gone, order });
  check('no errors', !P.errors.length, P.errors);

  // Places that are right on both sites: apart from each other and from your own glider
  for (const key of ['lookout', 'hensons']) {
    const s = j(`(({ rigs, line, glider }) => ({ rigs, line, glider }))(SW.worlds.${key}.setup)`),
      apart = (a, b) => Math.abs(a.x - b.x) > 9.9 || Math.abs(a.z - b.z) > 3.2;
    const bad = s.rigs.flatMap((a, i) => [...s.rigs.slice(i + 1), s.glider].filter(b => !apart(a, b)).map(b => [a, b]));
    check(`${key}: no two gliders on one place`, !bad.length, bad);
  }
  // Five set out at once, or 8 s apart, from the first five places of each site, in two orders: nobody comes within 4 m of anybody, all end up in line
  const walks = j(`(() => {
    const out = [], L = SW.launchLine, { world, groundAt } = E;
    E.groundAt = () => 0;
    for (const key of ['lookout', 'hensons']) {
      E.world = SW.worlds[key];
      for (const set of [[0, 1, 2, 3, 4], [4, 3, 2, 1, 0]]) for (const gap of [0, 8]) {
        const ps = set.map(k => ({ k, pos: new THREE.Vector3(), mode: 'home' }));
        let close = 99, t = 0, there = 0;
        for (; t < 120 && there < 5; t += 0.1) {
          ps.forEach((p, i) => p.mode === 'home' && t >= i * gap && L.join(p, { ...E.world.setup.rigs[p.k], y: 0, pitch: 0 }, i));
          there = ps.filter(p => p.mode === 'wait' && L.walk(p, 0.1, ps)).length;
          ps.forEach((p, i) => ps.slice(i + 1).forEach(q => p.mode === 'wait' && q.mode === 'wait' && (close = Math.min(close, Math.hypot(p.pos.x - q.pos.x, p.pos.z - q.pos.z)))));
        }
        out.push({ key, set, gap, close, t: Math.round(t), there });
      }
    }
    Object.assign(E, { world, groundAt });
    return out;
  })()`);
  check(
    'from every place, together or one by one, they get in line round each other',
    walks.every(w => w.there === 5 && w.close > 4),
    walks
  );
  process.exit(failed ? 1 : 0);
})();
