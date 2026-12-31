/* The race course at Lookout, flown by the simulated pilot (tests/race-pilot.js): a picture on the way to each gate you ask for, as the player sees
   it, and one from above.
   Run: xvfb-run -a node race.cjs <game folder> <picture folder> [phone | high | ultra | max] [gates, such as 2,5,12] [glider]   (set up: PLAYTEST.md)
   Uses: playtest.cjs, look.cjs. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { start } = require('./playtest.cjs');
const [root, out = '/tmp/race', level = 'high', gates = '2,5,7,9,12,13,15,17,20', glider = 'sport'] = process.argv.slice(2);

(async () => {
  global.window = global;
  const P = start({
    root,
    out,
    width: 1280,
    height: 720,
    ...(level === 'phone' ? {} : { gfx: 'full', level }),
    saved: { glider, windLevel: 0, world: 'lookout', mode: 'race' }
  });
  if (P.errors.length) throw new Error(P.errors.join('\n'));
  P.run(fs.readFileSync(path.join(__dirname, '../race-pilot.js'), 'utf8'));
  await P.click('LAUNCH').catch(() => P.run('ensureWorld(beginCountdown)'));
  P.tick(1);
  P.run(`RACER.start('${glider}')`);
  for (const g of gates.split(',').map(Number)) {
    // (55 m before it)
    P.run(`RACER.fly(() => nextGate >= ${g - 1} && S.pos.distanceTo(E.gates[${g - 1}].pos) < 55)`);
    if (P.run('state') !== 'flying') {
      console.log('stopped:', P.run('JSON.stringify([state, crashCause, nextGate, S.pos, RACER.gates])'));
      break;
    }
    P.run('snapCamera()'); // (it stood still meanwhile)
    P.tick(0.05);
    P.shot(`gate-${String(g).padStart(2, '0')}`);
    console.log(
      g,
      P.run('JSON.stringify([state, nextGate, hits, Math.round(elapsed), Math.round(S.v)])'),
      P.screenText('#hud').slice(0, 200)
    );
  }
  P.shot('above', { at: [0, 260, -200], look: [0, 0, 60] });
  process.exit();
})().catch(e => {
  console.error(e.stack || e);
  process.exit(1);
});
