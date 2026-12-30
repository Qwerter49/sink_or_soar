// Top speed and dive angle test: no dive goes past a glider's never-exceed speed or its steepest nose-down angle, however hard and long the
// bar is pulled, on every glider, with loose and full VG and at every sim speed. Lift and wind are off, high over Lookout. Also: the RX still
// loops at its top speed. The limits: GL.vMax and GL.maxDn (src/config/gliders.js), held by updateSpeed and limitDive (src/sim/flight.js).
// Run: node tests/top-speed.cjs [rootDir]
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
// The makers' numbers, written out here so that a slip in the glider table shows: never-exceed speed (km/h) and pitch limit (deg). A third number:
// the top speed with the VG full, where it is not the same (the Gecko: 5 mph more than the Sport 3).
const LIMITS = { falcon: [77, 30], sport: [85, 30], gecko: [85, 30, 85 + 5 * 1.609344], rx: [100, 30], t3: [100, 30] };
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); E.liftAt = () => 0;
  var tsMax = { v: 0, dive: 0 };
  // Fly s seconds of play with the bar at pitch p, roll r (+ = in, right), or until done() is true; tsMax keeps the fastest and the steepest.
  var tsFly = (s, p, r, done) => { for (let i = 0; i < s * 60; i++) { input.pitch = p; input.roll = r;
    for (let k = 0; k < simSpeed; k++) { wind.t += 1 / 60; E.update(1 / 60, 0); step(1 / 60); axes(); tsMax.v = Math.max(tsMax.v, S.v);
      if (!S.stalled) tsMax.dive = Math.max(tsMax.dive, -Math.asin(clamp(_f.y, -1, 1)) / DEG); }
    if (done && done()) return true; } return false; };
  var tsStart = (key, vg) => { applyGlider(key); resetRun(); startAirborne('l2000'); if (SW.tow && SW.tow.on) SW.tow.release();
    if (vgOn()) { vgS.v = vgS.target = vg; applyVG(); } S.pos.y += 6000; tsFly(4, 0, 0); tsMax.v = tsMax.dive = 0; };`);
const check = (ok, what) => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
const DIVES = {
  'bar half in, 40 s': 'tsFly(40, 0.5, 0)',
  'bar right in, 60 s': 'tsFly(60, 1, 0)',
  'a spiral dive': 'tsFly(40, 1, 0.8)',
  'full roll, bar in': 'tsFly(30, 1, 1)',
  'a short push, then right in': 'tsFly(1, -1, 0); tsFly(30, 1, 0)',
  'at 2x': 'simSpeed = 2; tsFly(20, 1, 0); simSpeed = 1',
  'at 5x': 'simSpeed = 5; tsFly(10, 1, 0); simSpeed = 1',
  'at 10x': 'simSpeed = 10; tsFly(5, 1, 0); simSpeed = 1'
};
for (const [key, [loose, deg, full = loose]] of Object.entries(LIMITS))
  for (const vg of key === 'falcon' ? [0] : [0, 1]) {
    const kph = vg ? full : loose;
    console.log(`${key}, VG ${vg}: at most ${kph} km/h and ${deg} deg nose down`);
    for (const [name, dive] of Object.entries(DIVES)) {
      const [v, d] = H.run(`tsStart('${key}', ${vg}); ${dive}; [tsMax.v * 3.6, tsMax.dive]`);
      check(v <= kph + 0.01 && d <= deg + 1, `${name}: ${v.toFixed(1)} km/h, ${d.toFixed(0)} deg`);
      if (name === 'bar right in, 60 s') check(v > kph * 0.97, 'the top speed can be reached');
    }
  }
check(
  H.run(`tsStart('rx', 0.25); tsFly(12, 1, 0); { const n = score.loops; tsFly(12, -1, 0, () => score.loops > n); }`),
  'the RX loops out of a full dive'
);
check(H.run('tsMax.v * 3.6') <= 100.01, 'and stays under its top speed in the loop');
process.exit(bad ? 1 : 0);
