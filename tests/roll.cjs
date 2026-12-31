// Roll test: how much roll the bar has at each airspeed, on every glider (loose and full VG), 2,000 ft over Lookout in calm air with the lift
// off. Checks: slow to answer at trim, next to nothing below it, all of it at speed, a bank is a little harder to roll out of than to roll in
// from level at speed, easier at trim, and a slow bank can always be left by pulling in. What each number means: rollAuthority in src/sim/flight.js.
// Run: node tests/roll.cjs [rootDir]
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); E.liftAt = () => 0;
  var rtBank = () => { axes(); return Math.atan2(-_r.y, _u.y) / DEG; };
  // Fly s seconds with the bar at pitch p, roll r (+ = in, right), or until done() is true. Returns the seconds flown.
  var rtFly = (s, p, r, done) => { let t = 0; for (; t < s; t += 1 / 60) { input.pitch = p; input.roll = r; wind.t += 1 / 60; E.update(1 / 60, 0);
    step(1 / 60); if (done && done()) break; } return t; };
  var rtStart = (key, vg) => { applyGlider(key); resetRun(); startAirborne('l2000'); if (SW.tow && SW.tow.on) SW.tow.release();
    if (vgOn()) { vgS.v = vgS.target = vg; applyVG(); } rtFly(8, 0, 0); };
  // The roll rate (deg/s) the bar r starts with at k x trim speed from a bank of b deg.
  var rtRate = (key, vg, k, b, r) => { rtStart(key, vg); S.v = S.vPeak = k * GL.vTrim; S.q.setFromEuler(new THREE.Euler(-0.1, 0, -b * DEG, 'YXZ'));
    input.pitch = 0; input.roll = r; const bank = rtBank() * DEG; S.stalled = false; S.lightSt = 0;
    return Math.abs(rollRate(1 / 60, readControls(1 / 60), bank, false, false).rr) / DEG; };`); // (asked of the roll stage itself: no buffet)
const check = (ok, what) => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
// The share of the full roll rate each glider has at trim: the Falcon answers quickest, the Litespeed RX slowest.
const AT_TRIM = { falcon: [0.4, 0.55], sport: [0.28, 0.4], gecko: [0.28, 0.4], rx: [0.2, 0.3], t3: [0.2, 0.34] };
for (const [key, vg] of [
  ['falcon', 0],
  ['sport', 0],
  ['sport', 1],
  ['gecko', 0],
  ['gecko', 1],
  ['rx', 0],
  ['rx', 1],
  ['t3', 0],
  ['t3', 1]
]) {
  console.log(`${key}, VG ${vg}`);
  const rate = (k, b, r) => H.run(`rtRate('${key}', ${vg}, ${k}, ${b}, ${r})`);
  const fast = rate(1.5, 0, 1),
    trim = rate(1, 0, 1),
    slow = rate(0.87, 0, 1),
    [least, most] = AT_TRIM[key];
  check(trim > fast * least && trim < fast * most, `at trim ${trim.toFixed(0)} deg/s, at 1.5 x trim ${fast.toFixed(0)}`);
  check(slow < fast * 0.1, `at 0.87 x trim ${slow.toFixed(1)} deg/s`);
  let last = 0,
    rising = true;
  for (let k = 0.85; k <= 1.5; k += 0.05) {
    const now = rate(k, 0, 1);
    if (now < last - 0.01) rising = false;
    last = now;
  }
  check(rising, 'more speed never gives less roll');
  for (const k of [1, 1.2, 1.5])
    for (const bar of [0.5, 1]) {
      const level = rate(k, 0, -bar),
        banked = rate(k, 45, -bar),
        letGo = rate(k, 45, 0); // (the wing levels this fast on its own; the bar never makes it slower)
      const most = k > 1 ? Math.max(level, letGo * 1.001, fast * 0.85) : fast; // (LEVEL_BAR: slow, it comes out sooner than it goes in)
      check(
        banked < most && banked > level * (k > 1 ? 0.85 : 1),
        `${k} x trim, bar ${bar} left: ${level.toFixed(1)} deg/s from level, ${banked.toFixed(1)} from 45 deg right`
      );
    }
  const out = H.run(`rtStart('${key}', ${vg}); rtFly(15, -0.3, 0.5); rtFly(20, 0.5, -1, () => rtBank() < 0)`);
  check(out < 3, `out of a slow turn by pulling in: level in ${out.toFixed(1)} s`);
}
process.exit(bad ? 1 : 0);
