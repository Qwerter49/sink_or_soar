/* The Moab map (docs/MOAB.md) in Node, on the computer's build and on the phone's: the site builds, the real places are as high as they are, the run off the cliff
   edge is clear, the landing field is level, the cliff carries in wind, and a glider flown from the edge lands on the field.
   Run: node tests/moab.cjs            both builds, each in a process of its own (the game's scripts load once into a process)
        node tests/moab.cjs --phone    the phone's build only; --computer the computer's
   Ends with code 1 when a check fails. About 15 s.
   Uses: tests/harness.cjs, tests/playtest/pilot-moab.js. */
'use strict';
const { spawn } = require('child_process');

if (!process.argv.includes('--phone') && !process.argv.includes('--computer')) {
  const run = build => new Promise(done => spawn(process.execPath, [__filename, build], { stdio: 'inherit' }).on('exit', done));
  Promise.all(['--computer', '--phone'].map(run)).then(codes => process.exit(codes.some(c => c) ? 1 : 0));
} else {
  const phone = process.argv.includes('--phone');
  global.SW_FEATURES = { moab: true }; // (the map is behind a DEV switch: docs/DEV-ONLY.md)
  if (phone) global.SW_PROFILE = 'phone';
  const H = require('./harness.cjs')(undefined, 1, true),
    PILOT = require('./playtest/pilot-moab.js');
  let bad = H.errors.length;
  H.errors.forEach(e => console.error('LOAD ERROR', e));
  const check = (ok, what) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${phone ? 'phone' : 'computer'}: ${what}`);
    if (!ok) bad++;
  };
  const get = code => JSON.parse(H.run(`JSON.stringify(${code})`));
  check(
    H.run(`readInput = () => {}; store.set('mode', 'free'); mode = 'free'; worldKey = 'moab'; E.loadWorld('moab'); E.world.key`) === 'moab',
    'the world builds'
  );

  // On foot only, also for a player who picked a start on tow at another site
  const tow =
    get(`(() => { const was = store.get('launchKind'); store.set('launchKind', 'tow'); const here = SW.towOn(); worldKey = 'lookout'; const there = SW.towOn();
    worldKey = 'moab'; store.set('launchKind', was || 'ramp'); return { here, there }; })()`);
  check(!tow.here && tow.there, 'a start on tow picked at Lookout does not follow you here');

  // Real gliders for it: no Falcon or Malibu (docs/MOAB.md)
  const may = get(`(() => { mode = 'free'; worldKey = 'moab'; return Object.keys(GLIDERS).filter(gliderOK); })()`);
  check(may.sort().join() === 'gecko,rx,sport,t3', `gliders here: ${may}`);
  // The HUD and the spot landing go by the nearer of the two fields
  const near = get(`[E.world.lzAt(-158, 145).name, E.world.lzAt(-2400, -300).name, E.world.lzAt(700, -2400).name]`);
  check(near.join() === 'RIVER,RIVER,KANE CREEK', `the nearer field from the launch, over the river and past the ridge: ${near}`);

  // As high as the maps say: the overlook (laser survey) and the La Sals (the highest ground near the named place; the far grid rounds a summit off)
  const top = (name, r) =>
    get(`(() => { const p = SW.moab.PLACES.find(p => p.name === '${name}'); let h = 0;
    for (let a = -${r}; a <= ${r}; a += ${r / 5}) for (let b = -${r}; b <= ${r}; b += ${r / 5}) h = Math.max(h, E.world.height(p.x + a, p.z + b)); return [h, p.y]; })()`);
  for (const [name, r, miss] of [
    ['Anticline Overlook', 30, 6],
    ['Mount Peale', 600, 75],
    ['Mount Tukuhnikivatz', 600, 75]
  ]) {
    const [h, real] = top(name, r);
    check(Math.abs(h - real) < miss, `${name} is ${h.toFixed(0)} m high (really ${real})`);
  }

  // The launch: a run that falls gently, then the cliff
  const run =
    get(`(() => { const W = E.world, s = W.start, at = (u, v = 0) => E.groundAt(s.x + s.dx * u - s.dz * v, s.z + s.dz * u + s.dx * v);
    let flat = 1e9, steep = 0, side = 0;
    for (let u = 0; u + 2 <= s.runLen; u += 2) { const f = (at(u) - at(u + 2)) / 2; flat = Math.min(flat, f); steep = Math.max(steep, f); }
    for (let u = 0; u <= s.runLen; u += 3) side = Math.max(side, at(u, 5) - at(u), at(u, -5) - at(u));
    return { top: at(0), flat, steep, side, ahead: at(0) - at(s.runLen + 8), far: at(0) - at(s.runLen + 40), slope: at(0) - at(s.runLen + 300) }; })()`);
  check(
    run.flat > 0.02 && run.steep < 0.3 && run.side < 0.8 && run.ahead > 8 && run.far > 90 && run.slope > 250,
    `the run from ${run.top.toFixed(0)} m falls ${run.flat.toFixed(2)} to ${run.steep.toFixed(2)}; then ${run.ahead.toFixed(0)} m at 8 m, ${run.far.toFixed(0)} m at 40 m and ${run.slope.toFixed(0)} m at 300 m ahead`
  );

  // The field is level and open; the river, the thickets and the cliffs are not
  const land = get(`(() => { const W = E.world, L = SW.moab.LZ; let lo = 1e9, hi = -1e9, open = true;
    for (let a = 0; a < 6.28; a += 0.5) for (const r of [0, 35, 70]) { const x = L.x + r * Math.cos(a), z = L.z + r * Math.sin(a), h = W.height(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); open = open && W.landable(x, z); }
    const G = SW.moabGround; let river = 0, wet = 0;
    for (let x = -3200; x < -1500; x += 20) if (G.isWater(x, -2300)) { river++; if (W.landable(x, -2300)) wet++; }
    return { rise: hi - lo, y: W.height(L.x, L.z), open, river, wet, cliff: W.landable(-175, 128) }; })()`);
  check(land.open && land.rise < 7, `the landing field lies at ${land.y.toFixed(0)} m and is level within ${land.rise.toFixed(1)} m`);
  const bench =
    get(`(() => { const R = SW.moab.RIVER; let lo = 1e9, hi = -1e9, open = true; for (let a = 0; a < 6.28; a += 0.5) for (const r of [0, 50, 100]) {
    const x = R.x + r * Math.cos(a), z = R.z + r * Math.sin(a), h = E.world.height(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); open = open && E.world.landable(x, z); } return { rise: hi - lo, open }; })()`);
  check(bench.open && bench.rise < 6, `the field by the river is level within ${bench.rise.toFixed(1)} m`);
  check(land.river > 3 && !land.wet && !land.cliff, `nobody lands on the river (${land.river * 20} m wide there) or on the cliff`);

  // On a day with a clock the sun comes onto the north-west cliff in the afternoon (world/hill-shadows.js, comesOut): it shades itself at noon
  const cliff = get(`(() => { const E = SW.engine, { near, mid, far } = E.siteParts(), grids = [far, mid, near].filter(g => g.known), L = SW.moabLaunch;
    for (const g of grids) while (!E.fillRow(g));
    const S = SW.dayLight.sunDirection(18, new THREE.Vector3()), tan = S.y / Math.hypot(S.x, S.z), spots = [];
    for (let v = -150; v <= 150; v += 10) for (const u of [6, 12, 18]) spots.push(L.at(u, v));
    const lit = comesOut => { let n = 0; const note = function* (half, layers) { if (!half) return; const a = layers[layers.length - 1], w = [0, 0];
        for (const [x, z] of spots) { const i = Math.round((z - a.z0) / a.sz) * a.w + Math.round((x - a.x0) / a.sx); SW.hillShadows.result(a, i, w);
          if (a.ground[i] >= w[0] - w[1] * tan - 2.5) n++; } };
      const noon = (SW.day.SUNRISE + SW.day.SUNSET) / 2;
      for (const step of SW.hillShadows.walk(grids, h => SW.dayLight.sunDirection(h, new THREE.Vector3()), { sunrise: SW.day.SUNRISE, noon, sunset: SW.day.SUNSET }, note, comesOut));
      return n / spots.length; };
    return { on: E.world.lateSun, without: lit(false), with: lit(true) }; })()`);
  const pc = share => Math.round(share * 100) + '%';
  check(cliff.on && cliff.with > 0.7 && cliff.with > cliff.without + 0.3, `at 6 PM ${pc(cliff.with)} of the cliff by launch has the sun (${pc(cliff.without)} without the afternoon rule)`);

  // From the edge: up along the cliff and over to Kane Creek, or straight to the nearer field by the river. The phone's build flies one of them: the ground is the same
  for (const [glider, wind, river] of phone
    ? [['sport', 2]]
    : [
        ['sport', 0, true],
        ['sport', 2, true],
        ['gecko', 3, true],
        ['sport', 1],
        ['gecko', 2],
        ['rx', 2]
      ]) {
    // prettier-ignore
    H.run(`applyGlider('${glider}'); store.set('windLevel', '${wind}')`);
    const r = PILOT.fly(
      code => H.run(code),
      () => {},
      !!river
    );
    check(r.ok && r.lowest > 20, `${glider}, wind ${wind}, ${river ? 'river field' : 'Kane Creek'}: ${r.text}`);
  }

  // The air: in a medium wind the cliff carries, and a thermal starts in front of the launch
  const air =
    get(`(() => { store.set('windLevel', '2'); resetRun(); const lift = SW.moab.air().lift, V = new THREE.Vector3(), L = SW.moabLaunch; let up = 0, n = 0, worst = 0;
    for (let v = -200; v <= 150; v += 50) { const [x, z] = L.at(40, v); up += lift(V.set(x, 1780, z)); n++; }
    for (let k = 0; k <= 1; k += 0.05) worst = Math.min(worst, lift(V.set(-158 + 1420 * k, 1745 - 400 * k, 145 - 3215 * k)));
    return { up: up / n, worst }; })()`);
  check(
    air.up > 0.9 && air.up < 3.2 && air.worst > -1.5,
    `wind 2: the cliff lifts ${air.up.toFixed(1)} m/s, the worst air on the glide is ${air.worst.toFixed(1)}`
  );
  process.exit(bad ? 1 : 0);
}
