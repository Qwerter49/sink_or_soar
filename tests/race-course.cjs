// The race course at Lookout (src/world/worlds/lookout-course.js, src/modes/race.js): off without its switch; the woods outside its lane stay as they
// were; every gate stands free; the simulated pilot (tests/race-pilot.js) gets down through all of them on the slowest and the fastest glider; the
// ghost, the medal and R.
// Run: node tests/race-course.cjs [glider ...]      (falcon and rx without one)
'use strict';
const fs = require('fs'),
  path = require('path'),
  { execFileSync } = require('child_process');
const load = on => {
  global.window = global;
  global.SW_FEATURES = on ? { raceCourse: true } : {};
  const H = require('./harness.cjs')();
  H.run(`worldKey = 'lookout'; E.loadWorld('lookout');`);
  return H;
};
const TREES = `JSON.stringify(E.siteParts().trees.map(t => [t.x, t.z, t.s].map(v => +v.toFixed(3))))`;
if (process.argv[2] === '--without') {
  const H = load(false);
  fs.writeSync(
    1,
    JSON.stringify({ course: H.run('E.world.course'), race: H.run('E.world.race') || null, trees: JSON.parse(H.run(TREES)) })
  );
  process.exit();
}
let bad = 0;
const check = (ok, what) => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
const without = JSON.parse(execFileSync(process.execPath, [__filename, '--without'], { maxBuffer: 1e8 }));
const H = load(true),
  run = H.run;
H.errors.forEach(e => check(false, `LOAD ERROR ${e}`));
check(!without.course && !without.race, 'without its switch there is no course and no race');

const now = JSON.parse(run(TREES)),
  has = new Set(now.map(String)),
  gone = without.trees.filter(t => !has.has(String(t)));
check(gone.length > 100 && gone.length < 1500, `${gone.length} single trees are gone`);
check(
  gone.every(([x, z]) => run(`E.world.clearing(${x}, ${z})`)),
  'and all of them stood in the lane'
);
check(
  gone.every(([x]) => x < -270),
  'none of them by the ramp'
);
const tight = run(`E.setMode('race'); E.gates.map((g, i) => {
  const p = g.pos.clone(); if (g.type !== 'ring') p.y = E.groundAt(p.x, p.z) + 9;
  return [i + 1, Math.min(E.treeClear(p), E.boxClear(p), p.y - E.groundAt(p.x, p.z))]; }).filter(([, d]) => d < 7)`);
check(!tight.length, `7 m free round the middle of every gate ${tight.join(' ')}`);

run(fs.readFileSync(path.join(__dirname, 'race-pilot.js'), 'utf8'));
for (const glider of process.argv[2] ? process.argv.slice(2) : ['falcon', 'rx']) {
  run(`RACER.start('${glider}')`);
  const end = run('RACER.fly()'),
    { hits, n, time, points } = run(
      `({ hits, n: E.gates.length, time: elapsed, points: Math.round(score.banked + (E.world.timeBase - elapsed) * E.world.timePoints) })`
    );
  check(end === 'finished' && hits === n, `${glider}: ${end}, ${hits} of ${n} gates in ${time.toFixed(0)} s, ${points} points`);
  const first = run(`store.set('race.ghost.${glider}', ''); SW.race.result('finish', ${points})`);
  check(first.medal >= 2, `${glider}: ${first.words}`);
  // Again: the ghost of that run flies along
  run(`RACER.start('${glider}'); RACER.fly(() => nextGate === 4)`);
  check(/[-+]\d+\.\d s/.test(run('SW.race.gate(3)')), `${glider}: the time against the ghost at a gate:${run('SW.race.gate(3)')}`);
}
run(`RACER.start('sport'); globalThis.finals = 0; globalThis.lowAt = 1e9;
  RACER.fly(() => { if (nextGate > 12 && nextGate < 19) { lowAt = Math.min(lowAt, S.agl); if (landingCue('TAP')) finals++; } return nextGate === 19; })`);
check(run('lowAt') < 15 && run('finals') === 0, 'no landing prompt between the gates, down to ' + run('lowAt').toFixed(0) + ' m');
check(
  run('state') === 'flying' && run('beginCountdown(), state') === 'ready' && run('nextGate') === 0,
  'a new start from the air stands on the ramp'
);
check(run('wind.level') === 0, 'the race has its own wind');
process.exit(bad ? 1 : 0);
