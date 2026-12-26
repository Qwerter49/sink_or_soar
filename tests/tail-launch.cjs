/* Launching at Lookout with the wind from behind (src/sim/tail-launch.js) is as risky as the owner asked: about 2 mph is a risk, more so on the
   heavier gliders, and 6 mph is as good as unlaunchable. Waiting for a lull helps, and with calm air or a headwind nothing changes.
   Flies some 200 launches with a simple autopilot, one process per glider, about 20 s.
   Run: node tests/tail-launch.cjs [rootDir]
   Uses: harness.cjs. */
'use strict';
const { fork } = require('child_process');
const root = process.argv[2],
  GLIDER = process.env.GLIDER;
const TRIES = 12; // per wind, and three times as many at 2 mph

/* ---------- One glider's launches (a process of its own) ---------- */
if (GLIDER) {
  const H = require('./harness.cjs')(root);
  H.run(`store.set('mode', 'free'); mode = 'free'; worldKey = 'lookout'; readInput = () => {}; store.set('windLevel', '0'); applyGlider('${GLIDER}');
    // the bar held as a careful pilot does: the nose level on the run, the wings level in the air
    var holdBar = () => { const up = state === 'launch'; input.pitch = up ? 0.28 + S.lA * 0.05 : 0;
      axes(); input.roll = up ? -S.lB * 0.12 : clamp(-1.5 * Math.atan2(-_r.y, _u.y), -1, 1); };
    // A launch at 7 AM with the wind from behind at mph on average (below 0: a headwind), started at a moment of the wind's clock.
    // Returns { away: did it fly off, 10 s long, missing: m/s of air that was missing, low: m it lost, how: what ended it, says: the line on the ramp }
    var go = (mph, clock) => { resetRun(); SW.day.fromBehind = mph * MPH; SW.day.start(7); SW.dayWind.stepUp(0); resetPilot(); state = 'ready'; wind.t = clock;
      for (let i = 0; i < 6; i++) flyStep(1 / 60, 0); const says = launchWindGrade()[0], top = S.launchG; startLaunch(); let how = '';
      for (let t = 0; t < 11 && !how; t += 1 / 60) { holdBar(); flyStep(1 / 60, 0); if (state === 'crashed') how = crashCause; }
      return { away: !how, missing: S.missing, low: top - S.pos.y, how, says }; };
    // The next lull: when the wind from behind is down to 0.8 of its average
    var lull = clock => { let t = clock; const now = {}; while (t < clock + 60) { SW.dayWind.nightOver(0, -0.4, 5, t + 1.2, now); if (Math.hypot(now.x, now.z) < 0.8 * SW.day.now.night) break; t += 0.2; } return t; };`);
  const lot = (mph, patient, tries = TRIES) =>
    H.run(`SW.day.fromBehind = ${mph} * MPH; SW.day.start(7);
      Array.from({ length: ${tries} }, (_, i) => go(${mph}, ${patient ? 'lull(i * 9.7)' : 'i * 4.3'}))`);
  const share = tries => tries.filter(t => t.away).length / tries.length;
  const out = { errors: H.errors.map(String) };
  for (const mph of [0, -3, 1, 3, 4, 6]) out[mph] = { tries: lot(mph) };
  out[2] = { tries: lot(2, false, 3 * TRIES) };
  out.lull2 = { tries: lot(2, true) };
  out.lull6 = { tries: lot(6, true) };
  for (const k in out) if (out[k].tries) out[k].share = share(out[k].tries);
  process.send(out);
  return;
}

/* ---------- The checks ---------- */
let bad = 0;
const check = (what, ok) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${what}`);
};
const fly = glider =>
  new Promise((done, fail) => {
    const p = fork(__filename, root ? [root] : [], { env: { ...process.env, GLIDER: glider } });
    p.on('message', done);
    p.on('exit', code => code && fail(new Error(`${glider}: the launches ended with ${code}`)));
  });
const pct = share => `${Math.round(100 * share)}%`;
(async () => {
  const [falcon, sport, rx] = await Promise.all(['falcon', 'sport', 'rx'].map(fly)),
    all = { 'Falcon 4': falcon, 'Sport 3': sport, 'Litespeed RX': rx };
  for (const name in all) {
    const g = all[name],
      how = [...g[2].tries, ...g[3].tries, ...g[6].tries].filter(t => !t.away).map(t => t.how);
    g.errors.forEach(e => console.error('LOAD ERROR', e));
    bad += g.errors.length;
    console.log(`${name}: launches that fly away at 1, 2, 3, 4 and 6 mph from behind: ${[1, 2, 3, 4, 6].map(m => pct(g[m].share)).join(', ')}; at 2 in a lull ${pct(g.lull2.share)}`); // prettier-ignore
    check(
      'calm air, a headwind of 3 mph and 1 mph from behind: every launch works',
      g[0].share === 1 && g[-3].share === 1 && g[1].share === 1
    );
    check('...and with a headwind no lower than in calm air', g[-3].tries[0].low < g[0].tries[0].low + 0.5);
    check(
      '2 mph is a risk: some launches miss air',
      g[2].tries.some(t => t.missing > 0)
    );
    check('...but none that waits for a lull is lost', g.lull2.share === 1);
    check('3 mph: most are lost', g[3].share < 0.5);
    check('6 mph: none works, not even in a lull', g[6].share === 0 && g.lull6.share === 0);
    check('the ones that are lost count as blown launches', how.length > 0 && how.every(h => h === 'launch-tail'));
    check(
      `the ramp says so: "${g[6].tries[0].says}"`,
      g[6].tries.every(t => t.says.includes("DON'T LAUNCH")) && g[2].tries.every(t => t.says.includes('RISKY') || t.says.includes("DON'T"))
    );
  }
  check(
    `the heavier the glider, the riskier: at 2 mph ${[falcon, sport, rx].map(g => pct(g[2].share)).join(', ')}`,
    falcon[2].share >= sport[2].share && sport[2].share > rx[2].share && rx[2].share > 0.3 && rx[2].share < 0.85
  );
  process.exit(bad ? 1 : 0);
})();
