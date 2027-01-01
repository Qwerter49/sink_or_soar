/* The Florida map (docs/FLORIDA.md) in Node, on the computer's build and on the phone's: the world builds, the real places are where they
   belong (lakes are water, the Green Swamp is swamp, the field is open), dry ground makes thermals and water none, the climbs are strong and
   reach the cloud base in many places, and a tow from each end of the runways that the wind can pick lets go at 2,500 ft.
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
    for (let x = -46000; x < 33000; x += 700) for (let z = -16000; z < 64000; z += 700) { all++; const k = SW.florida.kindAt(x, z); n[k] = (n[k] || 0) + 1; warm += SW.florida.heat(x, z); }
    return { n, all, warm: warm / all }; })()`);
  console.log('     ' + JSON.stringify(share));

  // The lakes: real ones are there with their shapes, the ground lies under their water, and nothing lands or rises there
  const LAKES = {
    'Big Bear Lake (Mickey Mouse)': [-1270, -1240],
    'Lake Apopka': [21629, -9955],
    'Lake Minnehaha': [7300, 300],
    'Lake Minneola': [7500, -4700]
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

  // The air: how strong the climbs are at 1,000 m, and how many lie round any place
  const air = get(`(() => { const got = []; SW.wind.level = 1; const F = E.world;
    for (let x = -40000; x <= 28000; x += 8500) for (let z = -10000; z <= 58000; z += 8500) {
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
  // ...and from every end of the two runways in calm air: clear of the trees from the moment it is off the ground
  const strips = get('SW.florida.RUNWAYS');
  for (const [name, a, b] of [
    ['south', ...strips[0]],
    ['north', strips[0][1], strips[0][0]],
    ['east', ...strips[1]],
    ['west', strips[1][1], strips[1][0]]
  ]) {
    // prettier-ignore
    const r =
      get(`(() => { E.world.towField = { strips: [${JSON.stringify([a, b])}] }; const A = SW.aerotow.state, T = SW.aerotow.tug; store.set('windLevel', '0'); beginCountdown();
      let t = 0, low = 1e9; launchTap(); const over = p => p.y - Math.max(E.groundAt(p.x, p.z), E.world.canopyTop(p.x, p.z));
      for (; t < 260 && state === 'flying' && SW.aerotow.on(); t += 1 / 60) {
        input.roll = clamp(-A.bank * 3 - A.x * 0.08, -1, 1); input.pitch = A.phase === 'roll' ? 0 : clamp(A.y * 0.3, -1, 1); flyStep(1 / 60, 0);
        if (A.top && A.held > 1) launchTap();
        if (T.pos.y - T.lz > 12) low = Math.min(low, over(T.pos), S.pos.y - T.lz > 8 ? over(S.pos) : 99); }
      return { state, end: A.phase, low, up: S.pos.y - T.lz }; })()`);
    check(
      r.state === 'flying' && r.end === 'free' && r.up > 700 && r.low > 6,
      `a tow to the ${name}: ${r.up.toFixed(0)} m up, never nearer than ${r.low.toFixed(0)} m to the treetops`
    );
  }
  process.exit(bad ? 1 : 0);
}
