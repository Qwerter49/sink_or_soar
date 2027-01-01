/* Wilson Arch (docs/MOAB.md) in Node, on the computer's build and on the phone's: the site builds, the opening is open and the rock round it is solid, the run off the
   cliff is clear, and a pilot gets through the opening and lands on the field, and hits the rock when they aim beside it.
   Run: node tests/wilson.cjs            both builds, each in a process of its own (the game's scripts load once into a process)
        node tests/wilson.cjs --phone    the phone's build only; --computer the computer's
   Ends with code 1 when a check fails. About 10 s.
   Uses: tests/harness.cjs, tests/playtest/pilot-wilson.js. */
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
    PILOT = require('./playtest/pilot-wilson.js');
  let bad = H.errors.length;
  H.errors.forEach(e => console.error('LOAD ERROR', e));
  const check = (ok, what) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${phone ? 'phone' : 'computer'}: ${what}`);
    if (!ok) bad++;
  };
  const get = code => JSON.parse(H.run(`JSON.stringify(${code})`));
  check(
    H.run(`readInput = () => {}; store.set('mode', 'free'); mode = 'free'; worldKey = 'wilson'; E.loadWorld('wilson'); E.world.key`) ===
      'wilson',
    'the world builds'
  );

  // The opening, from your side to the far one, in the middle and at the glider's tips; and the rock over it and beside it
  const hole =
    get(`(() => { const A = SW.wilsonArch, p = (s, y, t) => { const [x, z] = A.fromArch(s, t); return E.boxClear(new V3(x, y, z)); },
    floor = (s, t) => E.groundAt(...A.fromArch(s, t)), T = [-3, 0, 3, 6, 9, 12];
    return { middle: Math.min(...T.map(t => p(0, 1887, t))), tips: Math.min(...T.flatMap(t => [p(-5.5, 1887, t), p(5.5, 1887, t)])), floor: Math.max(...T.map(t => floor(0, t))),
      roof: T.map(t => Math.round(A.roof(0, t))), over: p(0, 1899, 3), left: p(-22.5, 1887, 0), right: p(13.5, 1887, 2), above: p(0, 1906, 3), before: p(0, 1887, 40) }; })()`);
  check(hole.middle > 3 && hole.tips > 1 && hole.floor < 1882.5, `the opening is clear: ${JSON.stringify(hole)}`);
  check(
    hole.over < 0 && hole.left < 0 && hole.right < 0 && hole.above > 0.5 && hole.before > 10,
    'the span over it and the rock on both sides are solid, the air round them is not'
  );

  const run =
    get(`(() => { const W = E.world, s = W.start, at = (u, v = 0) => E.groundAt(s.x + s.dx * u - s.dz * v, s.z + s.dz * u + s.dx * v);
    let flat = 1e9, steep = 0, side = 0;
    for (let u = 0; u + 2 <= s.runLen; u += 2) { const f = (at(u) - at(u + 2)) / 2; flat = Math.min(flat, f); steep = Math.max(steep, f); }
    for (let u = 0; u <= s.runLen; u += 3) side = Math.max(side, at(u, 5) - at(u), at(u, -5) - at(u));
    return { top: at(0), flat, steep, side, ahead: at(0) - at(s.runLen + 8), far: at(0) - at(s.runLen + 30) }; })()`);
  check(
    run.flat > 0.02 && run.steep < 0.3 && run.side < 0.8 && run.ahead > 8 && run.far > 40,
    `the run from ${run.top.toFixed(0)} m falls ${run.flat.toFixed(2)} to ${run.steep.toFixed(2)}, its sides rise ${run.side.toFixed(1)} m; then ${run.ahead.toFixed(0)} m at 8 m and ${run.far.toFixed(0)} m at 30 m`
  );
  const land = get(`(() => { const W = E.world, L = SW.wilson.LZ; let lo = 1e9, hi = -1e9, open = true;
    for (let a = 0; a < 6.28; a += 0.5) for (const r of [0, 25, 50]) { const x = L.x + r * Math.cos(a), z = L.z + r * Math.sin(a), h = W.height(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); open = open && W.landable(x, z); }
    return { rise: hi - lo, y: W.height(L.x, L.z), open }; })()`);
  check(
    land.open && land.rise < 6,
    `the field across the highway lies at ${land.y.toFixed(0)} m and is level within ${land.rise.toFixed(1)} m`
  );

  for (const [glider, wind, side] of phone
    ? [['rx', 1, 0]]
    : [
        ['rx', 0, 0],
        ['rx', 2, 0],
        ['t3', 1, 0],
        ['sport', 0, 0],
        ['sport', 1, 0],
        ['gecko', 1, 0],
        ['rx', 1, 24],
        ['rx', 1, -23]
      ]) {
    H.run(`applyGlider('${glider}'); setWind(${wind})`);
    const r = PILOT.fly(H.run, () => {}, side);
    if (side) check(r.state === 'crashed' && !r.through, `${glider}, wind ${wind}, aimed ${side} m beside it: ${r.text}`);
    else check(r.ok, `${glider}, wind ${wind}: ${r.text}`);
  }
  process.exit(bad ? 1 : 0);
}
