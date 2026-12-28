// Free flight highlight reel (src/modes/highlights.js): a recorded flight gets a reel with the launch, the best climb, the closest pass, the
// highest point and the landing; a plain sled ride still gets one; freestyle and race are as before.
// Run: node tests/free-highlights.cjs [rootDir]
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
// Record s seconds of flight; y(t) and prox(t) give the height and what is close.
H.run(`var fhFly = (m, s, y, prox, kind) => { mode = m; hlReset(); state = 'launch'; for (let i = 0; i < 60; i++) hlRecord(0.05, 1);
  state = 'flying'; for (let i = 0; i < s * 20; i++) { const t = i / 20; glider.position.set(0, y(t), -10 * t); S.prox = prox(t); hlRecord(0.05, 1); }
  if (kind) { state = 'landed'; hlMark('land', kind, 0); for (let i = 0; i < 100; i++) hlRecord(0.05, 1); } };`);
const check = (ok, what) => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
const reel = () => H.run(`(hlPick() || []).map(c => [c.kind, c.b - c.a])`);
H.run(
  `fhFly('free', 200, t => 300 + (t > 40 && t < 80 ? (t - 40) * 2 : t >= 80 ? 80 - (t - 80) * 0.7 : 0), t => Math.abs(t - 120) < 1 ? 3 : 40, 'runout')`
);
let r = reel(),
  kinds = r.map(c => c[0]),
  len = r.reduce((s, c) => s + c[1], 0);
check(H.run('hlCan()'), 'free flight offers HIGHLIGHTS');
check(kinds[0] === 'launch' && kinds[kinds.length - 1] === 'land', `opens with the launch, ends on the landing: ${kinds.join(', ')}`);
check(
  ['climb', 'swoop', 'high'].every(k => kinds.includes(k)),
  'shows the climb, the pass and the highest point'
);
check(len <= 31, `${len.toFixed(0)} s long`);
H.run(`fhFly('free', 60, t => 300 - t, () => 40, 'firm')`);
kinds = reel().map(c => c[0]);
check(H.run('hlCan()') && kinds.join() === 'launch,land', `a plain sled ride: ${kinds.join(', ')}`);
H.run(`fhFly('trick', 60, t => 300 - t, () => 40, 'runout')`);
check(!H.run('hlCan()'), 'freestyle with no tricks and no good landing still has none');
H.run(`fhFly('race', 60, t => 300 - t, () => 40, 'firm')`);
check(!H.run('hlCan()'), 'none in a race');
process.exit(bad ? 1 : 0);
