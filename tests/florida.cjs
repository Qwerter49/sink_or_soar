/* The Florida map (docs/FLORIDA.md) in Node, on the computer's build and on the phone's: the world builds, the real places are where they
   belong (lakes are water, the Green Swamp is swamp, the field is open), dry ground makes thermals and water none, the climbs are strong and
   reach the cloud base in many places, the wind is never a west wind, the house thermal works, every wind has an open final, and a tow each way lets go at
   2,500 ft.
   Run: node tests/florida.cjs            both builds, each in a process of its own (the game's scripts load once into a process)
        node tests/florida.cjs --phone    the phone's build only; --computer the computer's
   Ends with code 1 when a check fails. About 15 s.
   Uses: tests/harness.cjs. */
'use strict';
const { spawn } = require('child_process');

if (!process.argv.includes('--phone') && !process.argv.includes('--computer')) {
  const run = build => new Promise(done => spawn(process.execPath, [__filename, build], { stdio: 'inherit' }).on('exit', done));
  Promise.all(['--computer', '--phone'].map(run)).then(codes => process.exit(codes.some(c => c) ? 1 : 0));
} else {
  const phone = process.argv.includes('--phone');
  global.SW_FEATURES = { florida: true, aerotow: true }; // (the map is behind a DEV switch: docs/DEV-ONLY.md)
  if (phone) global.SW_PROFILE = 'phone';
  const H = require('./harness.cjs')(undefined, 1, true);
  let bad = H.errors.length;
  H.errors.forEach(e => console.error('LOAD ERROR', e));
  const check = (ok, what) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${phone ? 'phone' : 'computer'}: ${what}`);
    if (!ok) bad++;
  };
  const get = code => JSON.parse(H.run(`JSON.stringify(${code})`));

  check(
    H.run(`readInput = () => {}; store.set('mode', 'free'); mode = 'free'; worldKey = 'paradise'; E.loadWorld('paradise'); E.world.key`) ===
      'paradise',
    'the world builds'
  );

  // The ground: real places
  const at = (x, z) => get(`{ kind: SW.florida.kindAt(${x}, ${z}), heat: SW.florida.heat(${x}, ${z}), y: SW.florida.height(${x}, ${z}) }`);
  const places = get('SW.florida.PLACES');
  console.log('     ' + places.map(p => `${p.name} ${JSON.stringify(at(p.x, p.z))}`).join('\n     '));
  const share = get(`(() => { const n = {}; let all = 0, warm = 0;
    for (let x = -53000; x < 27000; x += 700) for (let z = -35000; z < 45000; z += 700) { all++; const k = SW.florida.kindAt(x, z); n[k] = (n[k] || 0) + 1; warm += SW.florida.heat(x, z); }
    return { n, all, warm: warm / all }; })()`);
  console.log('     ' + JSON.stringify(share));

  // The lakes: real ones are there with their shapes, the ground lies under their water, and nothing lands or rises there
  const LAKES = {
    'Big Bear Lake (Mickey Mouse)': [-1270, -1240],
    'Lake Apopka': [21629, -9955],
    'Lake Minnehaha': [7300, 300],
    'Lake Minneola': [7500, -4700],
    'Lake Harris': [3500, -26500],
    'Lake Panasoffkee': [-27300, -29500]
  };
  for (const [name, [x, z]] of Object.entries(LAKES)) {
    const l = get(
      `{ wet: SW.florida.lakeAt(${x}, ${z}), deep: SW.floridaLakes.level(${x}, ${z}) - SW.florida.height(${x}, ${z}), heat: SW.florida.heat(${x}, ${z}), land: E.world.landable(${x}, ${z}) }`
    );
    check(l.wet && l.deep > 0.3 && l.deep < 2 && !l.land, `${name} is water: ${JSON.stringify(l)}`);
  }
  const ears = [
      [-1620, -1360],
      [-1000, -1360]
    ].map(([x, z]) => get(`SW.florida.lakeAt(${x}, ${z})`)),
    between = get('SW.florida.lakeAt(-1250, -1420)');
  check(ears[0] && ears[1] && !between, 'the Mickey Mouse lake has its two ears, with land between them');
  const lakes = get('{ n: SW.floridaLakes.count, small: SW.floridaLakes.lakes.filter(l => l.x1 - l.x0 < 60).length }');
  check(lakes.n > 8000 && lakes.small > 1000, `${lakes.n} lakes, ${lakes.small} of them under 60 m wide`);

  // The tasks: every turnpoint and goal lies on the map with its cylinder, and a goal away from the field has open ground to land on
  const course = get(`(() => { const t = E.world.xcTasks, f = E.world.far; return { n: Object.keys(t).length,
    off: Object.entries(t).flatMap(([k, q]) => [...q.tps, q.goal].filter(p => p.x - p.r < f.x0 || p.x + p.r > f.x1 || p.z - p.r < f.z0 || p.z + p.r > f.z1).map(p => k + ' ' + p.name)),
    open: Object.entries(t).map(([k, q]) => { let n = 0, all = 0; for (let x = -400; x <= 400; x += 25) for (let z = -400; z <= 400; z += 25) if (Math.hypot(x, z) <= 400) { all++; n += E.world.landable(q.goal.x + x, q.goal.z + z) ? 1 : 0; } return [k, +(n / all).toFixed(2)]; }) }; })()`);
  check(course.n === 17 && !course.off.length, `${course.n} tasks, all on the map ${course.off}`);
  check(
    course.open.every(([, o]) => o > 0.15),
    `open ground within 400 m of each goal: ${course.open.map(o => o.join(' ')).join(', ')}`
  );

  // The air: how strong the climbs are at 1,000 m, and how many lie round any place
  const air = get(`(() => { const got = []; SW.wind.level = 1; const F = E.world;
    for (let x = -46000; x <= 22000; x += 8500) for (let z = -29000; z <= 39000; z += 8500) {
      S.pos.set(x, 1000, z); const l = F.rivalThermals(SW.wind.t); got.push({ n: l.length, best: Math.max(0, ...l.map(t => t.w)) }); }
    return { few: Math.min(...got.map(g => g.n)), mean: got.reduce((a, g) => a + g.n, 0) / got.length, best: got.reduce((a, g) => a + g.best, 0) / got.length }; })()`);
  check(
    air.few >= 3 && air.mean > 15 && air.best > 4,
    `thermals within 11 km: ${air.mean.toFixed(0)} on average, ${air.few} at the least; the best of them ${air.best.toFixed(1)} m/s`
  );
  check(H.run('E.world.cloudBase') === 2286, 'the cloud base is at 7,500 ft');

  // The landing field (florida-field.js): the real places, and nothing in the way on the runways
  const field =
    get(`(() => { const F = SW.florida, W = E.world, { boxes, trees } = E.siteParts(), solid = (x, z) => boxes.filter(b => Math.hypot(b.x - x, b.z - z) < 4).map(b => b.kind);
    const blocked = F.RUNWAYS.flatMap(([a, b]) => { const bad = [];
      for (let t = 0; t <= 1; t += 0.01) for (const side of [-12, 0, 12]) { const L = Math.hypot(b.x - a.x, b.z - a.z), x = a.x + (b.x - a.x) * t - (side * (b.z - a.z)) / L, z = a.z + (b.z - a.z) * t + (side * (b.x - a.x)) / L;
        if (!F.open(x, z) || trees.some(q => Math.hypot(q.x - x, q.z - z) < 4 * q.s) || boxes.some(q => Math.hypot(q.x - x, q.z - z) < Math.hypot(q.hw, q.hd))) bad.push([Math.round(x), Math.round(z)]); }
      return bad; });
    return { blocked, club: solid(61.8, -158), hangar: solid(98.3, -194), ponds: [F.isWater(305, -30), F.isWater(-265, -480), F.isWater(180, -30)], woods: [F.woods(-250, -30), F.woods(0, 0)],
      trees: trees.length, colours: [[0, 0], [305, -30], [-250, -30], [720, 0]].map(([x, z]) => { const c = new THREE.Color(); W.color(x, 33, z, 1, c, 2.5); return [c.r, c.g, c.b]; }) }; })()`);
  check(!field.blocked.length, `both runways are open grass from end to end ${JSON.stringify(field.blocked.slice(0, 5))}`);
  check(field.club.includes('clubhouse') && field.hangar.includes('hangar'), 'the clubhouse and the grey hangar stand east of the runway');
  check(
    field.ponds.join() === 'true,true,false' && field.woods[0] > 0.9 && field.woods[1] === 0,
    'the two ponds are water, the camping woods are woods'
  );
  check(field.trees >= 500 && field.colours.flat().every(v => v >= 0 && v < 1), `${field.trees} trees, and the ground has its colours`);

  // The tow, in a light and a strong wind
  for (const wl of [0, 1, 3]) {
    const r =
      get(`(() => { const A = SW.aerotow.state, T = SW.aerotow.tug; applyGlider('sport'); store.set('windLevel', '${wl}'); beginCountdown();
      const from = [Math.round(S.pos.x), Math.round(S.pos.z)], phase = A.phase; let t = 0, side = 0, low = 1e9; launchTap();
      for (; t < 260 && state === 'flying' && SW.aerotow.on(); t += 1 / 60) {
        input.roll = clamp(-A.bank * 3 - A.x * 0.08, -1, 1); input.pitch = A.phase === 'roll' ? 0 : clamp(A.y * 0.3, -1, 1); flyStep(1 / 60, 0);
        if (A.top && A.held > 1) launchTap(); // (lets go at the tug pilot's signal)
        side = Math.max(side, Math.abs(A.x)); if (T.air && T.pos.y - T.lz > 100) low = Math.min(low, T.pos.y - E.groundAt(T.pos.x, T.pos.z)); }
      const W = SW.wind.mean(40, {}); return { phase, from, t, side, low, state, end: A.phase, cause: crashCause, over: S.pos.y - T.lz, off: Math.hypot(S.pos.x, S.pos.z), W: [W.x, W.z] }; })()`);
    check(
      r.phase === 'wait' && r.state === 'flying' && r.end === 'free' && Math.abs(r.over - 762) < 30 && r.side < 9 && r.off < 1500,
      `a tow in wind ${wl} (${r.W.map(v => v.toFixed(1))}) from ${r.from}: ${r.state} ${r.cause || ''}, ${r.over.toFixed(0)} m over the field after ${r.t.toFixed(0)} s, ${r.off.toFixed(0)} m from it, ${r.side.toFixed(1)} m to a side`
    );
  }
  // The day's wind: from the south, the north and the east, never the west, at any height and in any strength
  const days = get(`(() => { const n = {}; let west = 1, bad = 0;
    for (let i = 0; i < 1200; i++) { const wl = 1 + (i % 4); store.set('windLevel', String(wl)); wind.level = wl; wind.rollDay(wl); const d = SW.florida.day(); n[d] = (n[d] || 0) + 1;
      for (const y of [33, 300, 1200, 2280]) { const W = wind.mean(y, {}); west = Math.min(west, -W.x / W.speed);
        const t = SW.florida.TOWS[d]; if (-(W.x * t.dx + W.z * t.dz) / W.speed < 0.6) bad++; } }
    return { n, west, bad }; })()`);
  check(
    Object.keys(days.n).sort().join() === 'east,north,south' && Math.min(...Object.values(days.n)) > 300 && days.west > -0.001 && !days.bad,
    `the wind comes from ${JSON.stringify(days.n)}, at the most ${(-100 * days.west).toFixed(1)}% of it out of the west, always over the nose of the tow`
  );

  // The house thermal stands over Mickey Mouse lake and within a glide of where the tug lets go
  const house =
    get(`(() => { const M = SW.florida.MICKEY; SW.florida.setDay('south'); store.set('windLevel', '0'); beginCountdown(); S.pos.set(M.x, 900, M.z);
    const near = E.world.rivalThermals(SW.wind.t).find(f => Math.hypot(f.x - M.x, f.z - M.z) < 1);
    return { w: near && near.w, water: SW.florida.isWater(M.x, M.z), lift: SW.florida.air().lift(S.pos), km: Math.hypot(M.x, M.z) / 1000 }; })()`);
  check(
    house.water && house.w > 3 && house.lift > 3,
    `the house thermal over Mickey Mouse lake, ${house.km.toFixed(1)} km off: ${(house.lift || 0).toFixed(1)} m/s`
  );

  // Landing: an open final to where the runways cross from each side that the wind asks for, 1 down for 9 along, over trees and houses
  const finals = get(`(() => { const { LZ, CLUB, TOWS } = SW.florida, { boxes, trees } = E.siteParts(), W = E.world, out = {};
    for (const [day, t] of Object.entries(TOWS)) { let room = 99;
      for (let s = 20; s <= 500; s += 5) for (const side of [-8, 0, 8]) { const x = LZ.x - t.dx * s + t.dz * side, z = LZ.z - t.dz * s + t.dx * side, y = W.height(LZ.x, LZ.z) + s / 9;
        let top = Math.max(W.height(x, z), W.canopyTop(x, z)); for (const b of boxes) if (Math.hypot(b.x - x, b.z - z) < Math.hypot(b.hw, b.hd)) top = Math.max(top, b.y1 || 0);
        for (const q of trees) if (Math.hypot(q.x - x, q.z - z) < 4 * q.s) top = Math.max(top, W.height(q.x, q.z) + 16.2 * (q.s2 || q.s)); room = Math.min(room, y - top); }
      out[day] = room; }
    return { out, near: [W.lzAt(60, 0).name, W.lzAt(-20, 250).name], open: [SW.florida.open(LZ.x, LZ.z), SW.florida.open(CLUB.x, CLUB.z)] }; })()`);
  check(
    Object.values(finals.out).every(m => m > 1.5) && finals.near.join() === 'CLUBHOUSE,RUNWAYS' && finals.open.every(Boolean),
    `an open final to the runways on each day, m clear: ${JSON.stringify(finals.out)}`
  );

  // ...and a tow each way in calm air: clear of the trees from the moment it is off the ground
  const tows = get('SW.florida.TOWS');
  for (const [name, { from: a, to: b }] of Object.entries(tows)) {
    // prettier-ignore
    const r =
      get(`(() => { SW.florida.setDay('${name}'); const A = SW.aerotow.state, T = SW.aerotow.tug; store.set('windLevel', '0'); beginCountdown(); const start = [S.pos.x, S.pos.z];
      let t = 0, low = 1e9; launchTap(); const over = p => p.y - Math.max(E.groundAt(p.x, p.z), E.world.canopyTop(p.x, p.z));
      for (; t < 260 && state === 'flying' && SW.aerotow.on(); t += 1 / 60) {
        input.roll = clamp(-A.bank * 3 - A.x * 0.08, -1, 1); input.pitch = A.phase === 'roll' ? 0 : clamp(A.y * 0.3, -1, 1); flyStep(1 / 60, 0);
        if (A.top && A.held > 1) launchTap();
        if (T.pos.y - T.lz > 12) low = Math.min(low, over(T.pos), S.pos.y - T.lz > 8 ? over(S.pos) : 99); }
      return { state, end: A.phase, low, up: S.pos.y - T.lz, at: start, off: [S.pos.x, S.pos.z] }; })()`);
    check(
      r.state === 'flying' &&
        r.end === 'free' &&
        r.up > 700 &&
        r.low > 6 &&
        Math.hypot(r.at[0] - a.x, r.at[1] - a.z) < 35 &&
        Math.hypot(r.off[0], r.off[1]) < 1500,
      `a tow to the ${name} from ${r.at.map(Math.round)}: ${r.up.toFixed(0)} m up at ${r.off.map(Math.round)}, never nearer than ${r.low.toFixed(0)} m to the treetops`
    );
  }
  process.exit(bad ? 1 : 0);
}
