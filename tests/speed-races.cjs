/* The speed races (src/world/worlds/dolomites-races.js, jungfrau-races.js, src/modes/race.js): each builds on the computer's and the phone's map, stands in calm air, every
   gate is free of trees, houses and rock, and the simulated pilot (speed-pilot.js) gets from the run on foot to the finish through all of them on both topless
   gliders, and no other glider may start. Then what wins: the time, the seconds off for flying close, a missed gate, the medal, the best and the ghost.
   Run: node tests/speed-races.cjs                          all of it, each race and build in a process of its own
        node tests/speed-races.cjs saslong [--phone]        one of them
        ... --trace                                         where the pilot was, once a second
   Ends with code 1 when a check fails.
   Uses: tests/harness.cjs, tests/speed-pilot.js. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  args = process.argv.slice(2),
  key = args.find(a => !a.startsWith('--')),
  phone = args.includes('--phone'),
  RACES = ['saslong', 'notch', 'lauberhorn', 'inferno'];
if (!key) {
  const { spawn } = require('child_process'),
    run = (...a) => new Promise(done => spawn(process.execPath, [__filename, ...a], { stdio: 'inherit' }).on('exit', done));
  Promise.all([...RACES.flatMap(r => [run(r), run(r, '--phone')])]).then(codes => process.exit(codes.some(c => c) ? 1 : 0));
} else {
  global.SW_FEATURES = { dolomites: true, jungfrau: true, speedRaces: true }; // (behind DEV switches: docs/DEV-ONLY.md)
  if (phone) global.SW_PROFILE = 'phone';
  const H = require('./harness.cjs')(undefined, 1, true),
    run = H.run;
  let bad = 0;
  const check = (ok, what) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${key}${phone ? ' (phone)' : ''}: ${what}`);
    if (!ok) bad++;
  };
  H.errors.forEach(e => check(false, `LOAD ERROR ${e}`));
  run(`switchWorld('${key}'); E.loadWorld('${key}'); SW.menuWorld = null;`);
  check(run('mode') === 'race' && run('racing()') && !run("modeOK('free')"), 'the site is a race and nothing else');
  check(
    run('GL.topless') && run('Object.keys(GLIDERS).filter(gliderOK).join()') === 'rx,t3',
    `topless gliders only (now the ${run('GL.key')})`
  );

  const tight = run(`E.setMode('race'); E.gates.map((g, i) => {
    const p = g.pos.clone(); if (g.type !== 'ring') p.y = E.groundAt(p.x, p.z) + 8;
    return [i + 1, Math.round(Math.min(E.treeClear(p), E.boxClear(p), p.y - E.groundAt(p.x, p.z)))]; }).filter(([, d]) => d < 7)`);
  check(!tight.length, `${run('E.gates.length')} gates, 7 m free round the middle of each ${tight.join(' ')}`);

  run(fs.readFileSync(path.join(__dirname, 'speed-pilot.js'), 'utf8'));
  for (const glider of phone ? ['t3'] : ['t3', 'rx']) {
    run(`SPEEDER.start('${glider}')`);
    const end = run('SPEEDER.fly()'),
      r =
        run(`({ hits, n: E.gates.length, missed: E.gates.map((g, i) => [i + 1, g.state]).filter(([, s]) => s !== 'hit').join(' '), flown: elapsed, off: SW.race.close(),
        time: SW.race.time(), cause: crashCause, top: S.maxV })`);
    if (args.includes('--trace')) run('SPEEDER.log').forEach(l => console.log('    ', l.map(v => v.toFixed(0)).join(' ')));
    check(
      end === 'finished' && r.hits === r.n,
      `${glider}: ${end} ${end === 'finished' ? '' : r.cause}, ${r.hits} of ${r.n} gates ${r.missed}, flown in ${r.flown.toFixed(1)} s, ${r.off.toFixed(1)} s off: ${r.time.toFixed(1)}`
    );
    if (end !== 'finished') continue;
    check(
      r.off > 0.1 * r.flown && r.off < 0.3 * r.flown,
      `${glider}: flying close took off ${((100 * r.off) / r.flown).toFixed(0)}% of the time`
    );
    check(
      run('wind.speed') === 0 && run(`E.world.turbAt(S.pos)`) === 0 && Math.abs(run('SW.engine.liftAt(S.pos)')) < 0.01,
      `${glider}: still air`
    );
    if (glider !== 't3' || phone) continue;
    // The result: the time is the best, has its medal, and its run is the ghost
    const res = run(`showResult('finish'); ({ best: getBest(), words: SW.race.result('finish', getBest()).words })`);
    check(Math.abs(res.best - r.time) < 0.01 && res.words === 'GOLD MEDAL.', `the best is kept: ${res.best}, ${res.words}`);
    check(
      run('bestWords(getBest()) + SW.race.best(getBest())') === run(`fmt(${res.best})`) + ' GOLD medal.',
      'the menu says the best as a time'
    );
    // Higher up, and past one gate: 5 s more for it, fewer off, no new best
    run(`SPEEDER.start('t3', 11); SPEEDER.fly(() => nextGate === 4)`);
    const words = run('SW.race.gate(3)');
    check(/^ {2}[-+]\d+\.\d s$/.test(words), `the time against the ghost at a gate:${words}`);
    const slow =
      run(`globalThis.was = [E.gates[4].halfW, E.gates[4].r]; E.gates[4].halfW = E.gates[4].r = 1e-3; SPEEDER.fly(); [E.gates[4].halfW, E.gates[4].r] = was;
      showResult('finish'); ({ penalty, hits, state, time: SW.race.time(), sum: elapsed + penalty - SW.race.close(), off: SW.race.close(), best: getBest() })`);
    const missed = r.n - slow.hits; // (that one, and any that it flew over, 4 m higher up)
    check(missed > 0 && slow.penalty === 5 * missed && Math.abs(slow.time - slow.sum) < 1e-6, 'a missed gate costs 5 s');
    check(
      slow.off < r.off && slow.time > res.best && slow.best === res.best,
      `higher up fewer seconds come off (${slow.off.toFixed(1)}), and ${slow.time.toFixed(1)} s is no new best`
    );
    check(
      run('beginCountdown(), state') === 'ready' && run('nextGate') === 0 && run('SW.race.close()') === 0,
      'a new start stands on the grass again'
    );
  }
  process.exit(bad ? 1 : 0);
}
