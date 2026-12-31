// Levelling test: how soon each glider comes out of a bank at trim speed, 2,000 ft over Lookout in calm air with the lift off. Checks: a small
// push out levels it by itself, sooner than letting go; the bar against the bank levels it soon, pushed out as well; a turn that is held with
// the bar a little out stays. The numbers behind it: LEVEL_BAR and LEVEL_PUSH in src/sim/flight.js.
// Run: node tests/levelling.cjs [rootDir]
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); E.liftAt = () => 0;
  var lvBank = () => { axes(); return Math.atan2(-_r.y, _u.y) / DEG; };
  // Fly s seconds with the bar at pitch p, roll r (+ = in, right), or until done() is true. Returns the seconds flown.
  var lvFly = (s, p, r, done) => { let t = 0; for (; t < s; t += 1 / 60) { input.pitch = p; input.roll = r; wind.t += 1 / 60; E.update(1 / 60, 0);
    step(1 / 60); if (done && done()) break; } return t; };
  var lvStart = key => { applyGlider(key); resetRun(); startAirborne('l2000'); if (SW.tow && SW.tow.on) SW.tow.release(); lvFly(8, 0, 0); };
  // Seconds from a bank of b deg to the right, at trim speed, to within 5 deg of level
  var lvLevel = (key, b, p, r) => { lvStart(key); S.q.setFromEuler(new THREE.Euler(-0.1, 0, -b * DEG, 'YXZ'));
    S.vdir.set(0, 0, -1).applyQuaternion(S.q); S.v = S.vPeak = GL.vTrim; return lvFly(15, p, r, () => lvBank() < 5); };
  // The bank (deg) a turn settles at with the bar at p, r
  var lvTurn = (key, p, r) => { lvStart(key); lvFly(4, 0.3, r); lvFly(8, p, r); return lvBank(); };`);
const check = (ok, what) => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
for (const key of ['falcon', 'malibu', 'sport', 'gecko', 'rx', 't3']) {
  console.log(key);
  for (const [bank, push, against] of [
    [30, 2, 1],
    [60, 2.7, 1.5]
  ]) {
    const level = (p, r) => H.run(`lvLevel('${key}', ${bank}, ${p}, ${r})`),
      free = level(0, 0);
    for (const p of [-0.2, -0.5]) {
      const t = level(p, 0);
      check(t < push && t < free, `from ${bank} deg, bar ${-p} out: level in ${t.toFixed(1)} s (let go ${free.toFixed(1)})`);
    }
    for (const p of [0, -0.3]) {
      const t = level(p, -1);
      check(t < against, `from ${bank} deg, full bar against the bank, ${-p} out: ${t.toFixed(1)} s`);
    }
  }
  const held = H.run(`lvTurn('${key}', -0.15, 0.5)`);
  check(held > 18, `half bar held in a turn, 0.15 out: stays at ${held.toFixed(0)} deg`);
}
process.exit(bad ? 1 : 0);
