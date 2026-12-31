// Smoke test (SOS-15): every script loads without an error, Lookout loads, and a ramp launch on each glider flies 8 s without a crash.
// Run: node tests/smoke.cjs [rootDir]
'use strict';
// (own ids: otherwise each new object in the world gives this test other winds. See harness.cjs)
const H = require('./harness.cjs')(process.argv[2], 1, true);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
console.log(`${H.scripts - H.errors.length}/${H.scripts} scripts loaded`);
H.run(`store.set('mode','free'); mode='free';`);
for (const gk of ['falcon', 'sport', 'gecko', 'rx', 'malibu', 't3'])
  for (const wl of [0, 2]) {
    let r;
    try {
      r =
        H.run(`(() => { applyGlider('${gk}'); store.set('windLevel','${wl}'); resetRun(); state = 'ready'; startLaunch(); const dt = 1 / 60;
    for (let t = 0; t < 10; t += dt) { wind.t += dt; E.update(dt, 0); updateLaunchWind(dt);
      if (state === 'launch') { input.pitch = clamp(0.12 + S.lA / 12, -1, 1); input.roll = clamp(-S.lB / 10, -1, 1); stepLaunch(dt); }
      else if (state === 'flying') { input.pitch = 0; input.roll = 0; step(dt); if (measureProx() < 0) return 'crash: ' + crashCause; if (S.airT > 8) return 'ok ' + Math.round(S.agl) + ' m AGL'; }
      else return 'state ' + state + ' ' + crashCause; }
    return 'timeout ' + state; })()`);
    } catch (e) {
      r = 'exception: ' + e.message;
    }
    console.log(`${gk} wind ${wl}: ${r}`);
    if (!/^ok/.test(r)) bad++;
  }
process.exit(bad ? 1 : 0);
