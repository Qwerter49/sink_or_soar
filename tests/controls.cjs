// Controls suite (SOS-21, feel step 0): each glider flies the same scripted bar inputs from 2000 ft over Lookout launch in calm air, and the
// lift switched off, the trace (every 0.1 s: bar in, bank, flight path angle, speed, climb, position) must match tests/golden/controls.json exactly.
// A change that is meant to alter the feel updates the golden file on purpose:  node tests/controls.cjs [rootDir] --update
'use strict';
const fs = require('fs'),
  path = require('path');
const args = process.argv.slice(2),
  update = args.includes('--update'),
  root = args.find(a => !a.startsWith('--'));
const H = require('./harness.cjs')(root);
if (H.errors.length) {
  H.errors.forEach(e => console.error('LOAD ERROR', e));
  process.exit(1);
}
// [from s, to s, pitch in (+ = pull in), roll in (+ = right)]
const SCRIPT = [
  [0, 3, 0, 0],
  [3, 6, 0, 0.5],
  [6, 9, 0, 0],
  [9, 11, 0.5, 0],
  [11, 14, -0.5, 0],
  [14, 17, 0, 0],
  [17, 19, 0, -1],
  [19, 21, 0.3, -1],
  [21, 24, -0.6, 0.6],
  [24, 30, 0, 0]
];
H.run(`store.set('mode','free'); mode='free'; store.set('windLevel','0'); E.liftAt = () => 0; // (no lift: the suite measures the controls, not the day's thermals)
  var __row = () => { if (SW.ctlTrace && SW.ctlTrace.row) return SW.ctlTrace.row(); axes(); const r4 = x => Math.round(x * 1e4) / 1e4;
    return [S.airT, input.pitch, input.roll, Math.atan2(-_r.y, _u.y) / DEG, Math.asin(clamp(_f.y, -1, 1)) / DEG, S.v, S.vel.y, S.pos.x, S.pos.y, S.pos.z].map(r4); };`);
const out = {};
// (a flight starts from what the one before it left behind, so a new glider goes last: the traces of the others stay as they are)
for (const gk of ['falcon', 'sport', 'rx', 'gecko', 't3']) {
  out[gk] =
    H.run(`(() => { applyGlider('${gk}'); resetRun(); startAirborne('l2000'); if (SW.tow && SW.tow.on) SW.tow.release(); /* (Build 451+: dev starts begin on tow; the suite flies free from the start) */ const dt = 1 / 60, rows = [], sc = ${JSON.stringify(SCRIPT)};
    for (let i = 0; i < 30 * 60; i++) { const t = i * dt, seg = sc.find(s => t >= s[0] && t < s[1]) || [0, 0, 0, 0];
      input.pitch = seg[2]; input.roll = seg[3]; wind.t += dt; E.update(dt, 0); step(dt);
      if (measureProx() < 0) { rows.push(['crash', crashCause]); break; } if (i % 6 === 0) rows.push(__row()); }
    return rows; })()`);
}
const file = path.join(__dirname, 'golden', 'controls.json');
if (update || !fs.existsSync(file)) {
  fs.writeFileSync(
    file,
    JSON.stringify({ cols: ['t', 'pitchIn', 'rollIn', 'bank', 'gamma', 'v', 'vy', 'x', 'y', 'z'], script: SCRIPT, traces: out }) + '\n'
  );
  console.log('golden traces written:', file);
  process.exit(0);
}
const gold = JSON.parse(fs.readFileSync(file, 'utf8')).traces;
let bad = 0;
const COLS = 10,
  Y = 8, // the column of the height
  r4 = v => Math.round(v * 1e4) / 1e4;
for (const gk of Object.keys(out)) {
  // heights are compared from where the flight starts (2000 ft over the ramp), so that the ramp can be rebuilt higher or lower
  const fromStart = rows => rows.map(r => (r.length === COLS ? r.map((v, i) => (i === Y ? r4(v - rows[0][Y]) : v)) : r)),
    a = fromStart(out[gk]),
    b = fromStart(gold[gk] || []);
  let first = -1;
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    if (JSON.stringify(a[i]) !== JSON.stringify(b[i])) {
      first = i;
      break;
    }
  if (first < 0) console.log(`${gk}: identical (${a.length} samples)`);
  else {
    bad++;
    console.log(
      `${gk}: differs from sample ${first} (t ${(first * 0.1).toFixed(1)} s)\n  now  ${JSON.stringify(a[first])}\n  gold ${JSON.stringify(b[first])}`
    );
  }
}
process.exit(bad ? 1 : 0);
