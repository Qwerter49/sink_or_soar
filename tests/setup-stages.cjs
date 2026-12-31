/* Setting up your glider (src/ui/setup-stages.js): the bag at the first set-up of a day, three presses to ready, SKIP, the ramp, and that it is
   not asked for twice in a day. Without SW_FEATURES.setupStages nothing of it shows.
   Run: node tests/setup-stages.cjs
   Uses: page.cjs, three (npm install). What it can't show: how it looks (tests/playtest). */
'use strict';
let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}

async function main() {
  const P = require('./page.cjs').open({
      saved: { flights: 3, world: 'lookout', mode: 'free', glider: 'falcon', dayWeather: 'steady', windLevel: 1 }
    }),
    stage = () => P.run('setupStages.stage()'),
    shown = () => P.run('glider.visible'),
    skip = () => !P.run(`$('btnStageSkip').hidden`),
    words = () => P.run(`$('boxAct').firstElementChild.textContent`),
    press = async () => {
      P.run(`$('boxAct').click()`);
      await P.wait(4);
    };
  for (const b of ['CUSTOM FLIGHT', 'Lookout', 'Daily flying', '#btnFly']) await P.click(b);
  await P.wait(2);
  P.run('SW.careerUi.close()');
  await P.wait(1);

  check('the day starts with the glider in its bag', stage() === 0 && !shown() && skip(), [stage(), shown(), skip()]);
  check('the first step is on the button', words() === 'BUILD THE CONTROL FRAME', words());
  await press();
  check('...then the wings', stage() === 1 && words() === 'SPREAD THE WINGS', [stage(), words()]);
  await press();
  check('...then the battens', stage() === 2 && words() === 'PUT IN THE BATTENS', [stage(), words()]);
  await press();
  check('...and it stands ready', stage() === 3 && shown() && !skip() && P.run('SW.fullDay.built()'), [stage(), shown(), skip()]);

  P.run('setupStages.restart()');
  await P.wait(1);
  check('from the bag again for the DEV test menu', stage() === 0 && !shown(), [stage(), shown()]);
  P.run(`$('btnStageSkip').click()`);
  await P.wait(1);
  check('SKIP SET-UP stands it ready', stage() === 3 && shown() && !skip(), [stage(), shown()]);

  P.run('setupStages.restart()');
  await P.wait(1);
  P.run('setupArea.toRamp()');
  await P.wait(3, "state === 'ready'");
  check('TO THE RAMP with it in the bag: you have your glider', P.run('state') === 'ready' && shown(), P.run('state'));
  P.run(`$('btnSetup').click()`);
  await P.wait(3, "state === 'setup'");
  await P.wait(1);
  check('back at the set-up area it is not asked for again', stage() === 3 && shown(), [stage(), shown()]);
  check('nothing failed on the page', !P.errors.length, P.errors);
  process.exit(failed ? 1 : 0);
}
main().catch(e => {
  console.error(e.stack || e);
  process.exit(1);
});
