/* The mountain launches on TILT: the phone becomes level before anything asks for the bar, so that a pilot who tips the phone to bring the nose down
   does not make that "level" (src/sim/launch-stance.js, settling). Lookout and Henson's Gap; the Alps launch by the same code.
   Run: node tests/tilt-launch.cjs (one site: node tests/tilt-launch.cjs hensons). Needs three (npm install).
   What it can't show: how it feels on a real phone. */
'use strict';
const { spawnSync } = require('child_process');
const { open } = require('./page.cjs');

const world = process.argv[2];
if (!world) {
  let failed = 0;
  for (const w of ['lookout', 'hensons']) failed += spawnSync(process.execPath, [__filename, w], { stdio: 'inherit' }).status ? 1 : 0;
  process.exit(failed ? 1 : 0);
}

(async () => {
  const P = open({ saved: { world, steer: 'tilt' } });
  let failed = 0;
  const check = (name, ok, got) => {
    if (!ok) failed++;
    console.log(`${ok ? 'ok   ' : 'FAIL '}${world}: ${name}${ok ? '' : ` (${got})`}`);
  };
  const phone = beta => P.run(`window.dispatchEvent({ type: 'deviceorientation', beta: ${beta}, gamma: 0 })`);
  const seen = () => P.run('JSON.stringify({ cue: SW.launchStance.cue(), nose: +S.lA.toFixed(1), level: Math.round(tilt.cPitch) })');

  await P.wait(1);
  phone(20); // the phone still on its way up
  P.run("ensureWorld(() => { pickMode('free'); beginCountdown(); })");
  await P.wait(30, "state === 'ready'");
  await P.wait(0.5);
  check('the phone has to be held still first', P.run("SW.launchStance.cue() === 'HOLD THE PHONE STILL' && Math.abs(S.lA) < 1"), seen());
  phone(45); // where it is held
  await P.wait(3);
  check('how it is held is level', P.run('!SW.launchStance.levelling() && Math.round(tilt.cPitch) === 45'), seen());
  check('then the nose floats up', P.run('S.lA > 3'), seen());
  const high = P.run('S.lA');
  phone(30); // tipped to pull in
  await P.wait(3);
  check('tipping it pulls the bar in and stays a pull', P.run(`Math.round(tilt.cPitch) === 45 && S.lA < ${high - 3}`), seen());
  if (P.errors.length) console.log(P.errors, ++failed);
  process.exit(failed ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
