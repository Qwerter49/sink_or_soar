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

  // Every start is on the cart behind the tug: each kind of flight, whatever LAUNCH was picked at another site, and flown again after a
  // flight that was broken off and after a crash (the owner, 2026-12-31: "all flying in florida is aero tow")
  const starts = get(`(() => { const bad = []; let n = 0; const A = SW.aerotow.state;
    const cart = what => { n++; if (!(A.phase === 'wait' && SW.aerotow.on() && !SW._towing && S.pos.y - E.groundAt(S.pos.x, S.pos.z) < 4)) bad.push(what + ': ' + state + ' ' + A.phase); };
    for (const m of E.world.only) for (const kind of ['ramp', 'tow', 'field']) { store.set('launchKind', kind); store.set('mode', m); mode = m; E.setMode(m);
      beginCountdown(); cart(m + ' ' + kind);
      launchTap(); for (let t = 0; t < 8; t += 1 / 60) flyStep(1 / 60, 0);
      beginCountdown(); cart(m + ' ' + kind + ', broken off and again');
      crash('ground'); beginCountdown(); cart(m + ' ' + kind + ', after a crash'); }
    store.set('launchKind', 'ramp'); store.set('mode', 'free'); mode = 'free'; E.setMode('free');
    return { n, bad, modes: E.world.only.length }; })()`);
  check(
    starts.n === starts.modes * 9 && !starts.bad.length,
    `all ${starts.n} starts are on the cart behind the tug (${starts.modes} kinds of flight) ${starts.bad.join('; ')}`
  );

  // The tow, in a light and a strong wind
  for (const wl of [0, 1, 3]) {
    const r =
      get(`(() => { const A = SW.aerotow.state, T = SW.aerotow.tug; applyGlider('sport'); store.set('windLevel', '${wl}'); beginCountdown();
      const from = [Math.round(S.pos.x), Math.round(S.pos.z)], phase = A.phase; let t = 0, side = 0, low = 1e9; launchTap();
      for (; t < 260 && state === 'flying' && SW.aerotow.on(); t += 1 / 60) {
        input.roll = clamp(-A.bank * 3 - A.x * 0.08, -1, 1); input.pitch = A.phase === 'roll' ? 0 : clamp(A.y * 0.3, -1, 1); flyStep(1 / 60, 0);
        side = Math.max(side, Math.abs(A.x)); if (T.air && T.pos.y - T.lz > 100) low = Math.min(low, T.pos.y - E.groundAt(T.pos.x, T.pos.z)); }
      const W = SW.wind.mean(40, {}); return { phase, from, t, side, low, state, end: A.phase, cause: crashCause, over: S.pos.y - T.lz, off: Math.hypot(S.pos.x, S.pos.z), W: [W.x, W.z] }; })()`);
    check(
      r.phase === 'wait' && r.state === 'flying' && r.end === 'free' && Math.abs(r.over - 762) < 30 && r.side < 9 && r.off < 1500,
      `a tow in wind ${wl} (${r.W.map(v => v.toFixed(1))}) from ${r.from}: ${r.state} ${r.cause || ''}, ${r.over.toFixed(0)} m over the field after ${r.t.toFixed(0)} s, ${r.off.toFixed(0)} m from it, ${r.side.toFixed(1)} m to a side`
    );
  }
  process.exit(bad ? 1 : 0);
}
