/* Golden Hour: flies each course from start to finish with the mode's own bot (src/golden/bot.js), headless and without pictures, to show
   that it can be finished and how tight its daylight is. (tests/playtest/golden.cjs flies one run in a real browser, with pictures.)
     node tests/golden-courses.cjs                        every course with the Falcon, one process each
     node tests/golden-courses.cjs street rx              one course, one glider
     node tests/golden-courses.cjs street rx 0.6 trace    ...the bot's skill (0 .. 1, 0.8 unless given), and a line every 10 s of the run
   A run counts when it ends at the finish ('summit'). What is printed: how it ended, the time, the least daylight there was, what was
   collected, and when each camp was reached.
   Uses: tests/harness.cjs, src/golden/ (SW.golden: begin, step, frame, touch, pace, bot). Not in check.yml. */
'use strict';
const [key, glider = 'falcon', skill = '0.8', trace] = process.argv.slice(2);
const fs = require('fs'),
  path = require('path'),
  dir = path.join(__dirname, '../src/golden/courses');
if (!key) {
  const { spawnSync } = require('child_process');
  const keys = ['lookout', ...fs.readdirSync(dir).map(f => f.replace(/\.js$/, ''))];
  let bad = 0;
  for (const k of keys) bad += spawnSync(process.execPath, [__filename, k, 'falcon'], { stdio: 'inherit' }).status ? 1 : 0;
  process.exit(bad ? 1 : 0);
}
globalThis.SW_FEATURES = { jungfrau: true, raceCourse: true }; // (as on the DEV page: the Mürren course's map and Lookout's race lane are behind switches, docs/DEV-ONLY.md)
Date.now = () => 1766600000000;
const H = require('./harness.cjs')(undefined, 1, true);
H.errors.forEach(e => console.error('LOAD ERROR', e));
// (a course file that index.html does not load yet is run here)
for (const f of fs.readdirSync(dir))
  if (!H.run(`SW.golden.courses.some(c => c.key === '${f.replace(/\.js$/, '')}')`)) H.run(fs.readFileSync(path.join(dir, f), 'utf8'));
const out = H.run(`(() => {
  const GH = SW.golden, def = GH.courses.find(c => c.key === '${key}');
  if (!def) return { error: 'no course ${key}' };
  store.set('mode', 'free'); mode = 'free'; worldKey = def.world;
  if (!E.world || E.world.key !== def.world) E.loadWorld(def.world);
  applyGlider('${glider}');
  GH.setPhase('title'); GH.def = def; freshRun(); setWind(0); GH.begin();
  GH.bot.on = true; GH.bot.skill = ${+skill};
  const C = GH.course, run = GH.run, p = S.pos, dt = 1 / 60, lines = [], camps = [];
  GH.on('camp', e => camps.push(Math.round(run.t) + ' s (' + Math.round(run.daylight) + ' left)'));
  let ended = null; GH.on('runEnd', e => { ended = ended || e.reason; });
  let least = 1e9, t = 0, lastS = 0, stuckT = 0;
  for (; t < 1500 && !ended && GH.phase === 'run'; t += dt) {
    const pace = GH.pace(dt) || 1, steps = Math.max(1, Math.ceil((dt * pace) / (1 / 60) - 1e-9)), h = (dt * pace) / steps;
    readInput(dt); // (the bot flies: it wraps readInput)
    for (let i = 0; i < steps && !ended; i++) {
      wind.t += h; E.update(h, 0); updateVG(h);
      if (state !== 'flying') { ended = ended || 'state ' + state; break; }
      step(h); GH.step(h);
      if (measureProx() < 0 && !GH.touch()) { ended = 'hit the ground'; break; }
    }
    GH.frame(dt, dt * pace, t);
    if (GH.phase === 'run') least = Math.min(least, run.daylight);
    if (run.s > lastS + 1) { lastS = run.s; stuckT = 0; } else if ((stuckT += dt) > 90) ended = 'stuck at ' + Math.round(run.s) + ' m';
    if (${trace ? 1 : 0} && Math.round(t / dt) % 600 === 0)
      lines.push([Math.round(t) + ' s', 's ' + Math.round(run.at), 'off ' + Math.round(run.off), 'high ' + Math.round(run.high), 'agl ' + Math.round(p.y - E.groundAt(p.x, p.z)), 'v ' + Math.round(S.v), 'day ' + Math.round(run.daylight), 'air ' + GH.airAt(p).toFixed(1)].join('  '));
  }
  return { reason: ended || GH.phase, t: Math.round(run.t), len: Math.round(C.len), s: Math.round(run.s), least: Math.round(least), left: Math.round(run.daylight),
    lights: run.light + '/' + C.lights.length, rings: run.rings + '/' + C.rings.length, tops: run.tops + '/' + C.thermals.length, bursts: C.bursts.filter(b => b.used).length + '/' + C.bursts.length,
    touches: run.touches, boosts: run.boosts, camps, lines, where: GH.bot.touches.map(q => q.s + ' m (' + q.to + ', off ' + q.off + ', high ' + q.high + ')').join(', '), errors: (GH.errors || []).slice(0, 3) };
})()`);
if (out.error) {
  console.error(out.error);
  process.exit(1);
}
out.lines.forEach(l => console.log('   ' + l));
const ok = out.reason === 'summit';
console.log(
  `${ok ? 'ok  ' : 'FAIL'} ${key} (${glider}, skill ${skill}): ${out.reason} after ${out.t} s, ${out.s} of ${out.len} m; daylight least ${out.least} s, left ${out.left} s; ` +
    `lights ${out.lights}, rings ${out.rings}, thermals topped ${out.tops}, bursts ${out.bursts}, boosts ${out.boosts}, touched the ground ${out.touches}x`
);
console.log(
  `     camps at ${out.camps.join(', ') || 'none'}${out.where ? '; touched at ' + out.where : ''}${out.errors.length ? '; errors: ' + out.errors.join(' | ') : ''}`
);
process.exit(ok ? 0 : 1);
