/* The Jungfrau map (docs/JUNGFRAU.md) in Node, on the computer's build and on the phone's, which has no fine ground: every site loads,
   its launch is an open slope, or a ramp's planks, that falls all the way along the run and beyond, a launch on the Falcon flies 8 s without a crash in no
   wind and in a medium one, and its landing field is open and flat.
   Run: node tests/jungfrau.cjs            both builds, each in a process of its own (the game's scripts load once into a process)
        node tests/jungfrau.cjs --phone    the phone's build only; --computer the computer's
   Ends with code 1 when a check fails.
   Uses: tests/harness.cjs. */
'use strict';
const { spawnSync } = require('child_process');
const SITES = ['niederhorn', 'murren', 'schilthorn', 'mannlichen'];

if (!process.argv.includes('--phone') && !process.argv.includes('--computer')) {
  let bad = 0;
  for (const build of ['--computer', '--phone'])
    bad += spawnSync(process.execPath, [__filename, build], { stdio: 'inherit' }).status ? 1 : 0;
  process.exit(bad ? 1 : 0);
}

const phone = process.argv.includes('--phone');
global.SW_FEATURES = { jungfrau: true }; // (the map is behind a DEV switch: docs/DEV-ONLY.md)
if (phone) global.SW_PROFILE = 'phone';
const H = require('./harness.cjs')(undefined, 1, true);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${phone ? 'phone' : 'computer'}: ${what}`);
  if (!ok) bad++;
};
check(
  H.run('SW.PHONE') === phone && !!H.run('SW.jungfrauFine') === !phone,
  `the ${phone ? 'phone' : 'computer'} build, ${phone ? 'without' : 'with'} the fine ground`
);
H.run(`store.set('mode','free'); mode='free';`);

for (const site of SITES) {
  let built;
  try {
    built = H.run(`E.loadWorld('${site}'); E.world.key`);
  } catch (e) {
    built = 'exception: ' + e.message;
  }
  check(built === site, `${site} builds (${built})`);
  if (built !== site) continue;

  // The launch: a slope to run down, or a ramp's planks. It falls the whole run long, no steeper than a pilot can run on, keeps falling beyond, and no woods stand on it
  const run =
    H.run(`(() => { const W = E.world, s = W.start, at = u => { const x = s.x + s.dx * u, z = s.z + s.dz * u; return Math.max(W.height(x, z), W.surface ? W.surface(x, z) : -1e9); }, top = at(0); let flat = 1e9, steep = 0, trees = 0;
    for (let u = 0; u + 2 <= s.runLen; u += 2) { const f = (at(u) - at(u + 2)) / 2; flat = Math.min(flat, f); steep = Math.max(steep, f); }
    for (let u = -20; u <= 120; u += 10) trees = Math.max(trees, W.canopy(s.x + s.dx * u, s.z + s.dz * u));
    return { top, flat, steep, trees, end: top - at(s.runLen), ahead: top - at(s.runLen + 40), far: top - at(s.runLen + 150) }; })()`);
  check(
    run.flat > 0.02 && run.steep < 0.8 && run.trees < 0.3 && run.ahead > 12 && run.far > 40,
    `${site}: the run from ${run.top.toFixed(0)} m falls ${run.end.toFixed(1)} m (slope ${run.flat.toFixed(2)} to ${run.steep.toFixed(2)}), then ${run.ahead.toFixed(0)} m at 40 m and ${run.far.toFixed(0)} m at 150 m ahead; woods ${run.trees.toFixed(2)}`
  );

  // A launch on the Falcon, as tests/smoke.cjs flies one
  for (const wl of [0, 2]) {
    let r;
    try {
      r =
        H.run(`(() => { applyGlider('falcon'); store.set('windLevel','${wl}'); resetRun(); state = 'ready'; startLaunch(); const dt = 1 / 60;
    for (let t = 0; t < 14; t += dt) { wind.t += dt; E.update(dt, 0); updateLaunchWind(dt);
      if (state === 'launch') { input.pitch = clamp(0.12 + S.lA / 12, -1, 1); input.roll = clamp(-S.lB / 10, -1, 1); stepLaunch(dt); }
      else if (state === 'flying') { input.pitch = 0; input.roll = 0; step(dt); if (measureProx() < 0) return 'crash: ' + crashCause; if (S.airT > 8) return 'ok ' + Math.round(S.agl) + ' m AGL'; }
      else return 'state ' + state + ' ' + crashCause; }
    return 'timeout ' + state; })()`);
    } catch (e) {
      r = 'exception: ' + e.message;
    }
    check(/^ok/.test(r), `${site}: a launch in wind ${wl}: ${r}`);
  }

  // The landing field: no woods and no steep ground within 50 m of its middle (Mürren's lies on a valley floor 300 m wide)
  const field = H.run(`(() => { const W = E.world, J = SW.jungfrau; let steep = 0, trees = 0;
    for (let dz = -50; dz <= 50; dz += 25) for (let dx = -50; dx <= 50; dx += 25) {
      steep = Math.max(steep, J.slope(W.lz.x + dx, W.lz.z + dz, 20)); trees = Math.max(trees, W.canopy(W.lz.x + dx, W.lz.z + dz)); }
    return { steep, trees, y: W.height(W.lz.x, W.lz.z), drop: W.height(W.start.x, W.start.z) - W.height(W.lz.x, W.lz.z) }; })()`);
  check(
    field.steep < 0.15 && field.trees < 0.3,
    `${site}: the field at ${field.y.toFixed(0)} m, ${field.drop.toFixed(0)} m under the launch, is open (woods ${field.trees.toFixed(2)}) and flat (slope ${field.steep.toFixed(2)})`
  );
}
process.exit(bad ? 1 : 0);
