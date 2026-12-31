/* Setting up your glider (src/ui/setup-stages.js): the bag at the start of a day, three presses to ready, SKIP, the ramp, that it is not asked for
   twice; a bag for each glider out of a storage box, and breaking one down again; and one chosen in the van's garage. Without SW_FEATURES.setupStages nothing of it shows.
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
  check('...and it stands ready', stage() === 3 && shown() && !skip() && P.run('SW.fullDay.built(GL.key)'), [stage(), shown(), skip()]);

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

  /* ---------- Out of the storage boxes ---------- */
  const box = async (i, on) => {
      P.run(`gliderBoxes.offer({ what: 'box', i: ${i} }).go()`);
      await P.wait(3);
      return P.run(`gliderBoxes.out[${i}]`) === (on ? 1 : 0);
    },
    bagged = () => P.run('gliderBoxes.present().filter(g => setupStages.bagged(g.id)).map(g => g.id).join()'),
    step = async id => {
      P.run(`setupStages.offer('${id}').go()`);
      await P.wait(4);
    };
  check('a glider out of a box...', await box(1, true));
  check('...is in its bag, and you fly it', bagged() === 'sport' && P.run('GL.key') === 'sport' && !shown(), [bagged(), shown()]);
  check('another one out of its box', await box(2, true));
  check('...is in its bag, the first too', bagged() === 'sport,rx' && !P.run('SW.parked.list[1].mesh.visible'), bagged());
  for (let k = 0; k < 3; k++) await step('sport');
  check('one set up by itself, its copy stands there', bagged() === 'rx' && P.run('SW.parked.list[1].mesh.visible'), bagged());
  /* ---------- Breaking down, and back into the box ---------- */
  const at = what => P.run(`gliderBoxes.offer({ what: '${what}', i: 1 }).words`),
    yaws = P.run('JSON.stringify(E.world.setup.boxes.map(b => Math.cos(b.glider.yaw) > 0.99))');
  check('the stored gliders point their noses to the cliff', yaws === '[true,true,true]', yaws);
  check('a set-up one breaks down before it goes away', at('box') === 'BREAK DOWN' && at('glider') === 'FLY THIS ONE', [
    at('box'),
    at('glider')
  ]);
  P.run(`gliderBoxes.offer({ what: 'box', i: 1 }).go()`);
  await P.wait(4);
  check(
    '...the battens out first',
    P.run(`setupStages.offer('sport').words`) === 'FOLD THE WINGS',
    P.run(`setupStages.offer('sport').words`)
  );
  await step('sport');
  await step('sport');
  check(
    '...until it lies in its bag',
    bagged().includes('sport') && P.run(`setupStages.offer('sport').words`) === 'BUILD THE CONTROL FRAME',
    bagged()
  );
  check('...and can be put away', at('box') === 'PUT AWAY', at('box'));
  check('...which it is', await box(1, false));
  check('...and out again', await box(1, true));
  check('...it is in its bag again', bagged() === 'sport,rx' || bagged() === 'rx,sport', bagged());
  P.run(`$('btnStageSkip').click()`);
  await P.wait(1);
  check('SKIP SET-UP stands them all', bagged() === '' && shown() && !skip(), bagged());

  check('nothing failed on the page', !P.errors.length, P.errors);
}
// (in a process of its own: two pages in one get in each other's way)
async function career() {
  const C = require('./page.cjs').open({
      van: true,
      phone: false,
      saved: { world: 'lookout', mode: 'free', glider: 'falcon', dayWeather: 'steady', windLevel: 2 }
    }),
    mine = () => C.run('gliderBoxes.present().find(g => g.yours).id'),
    inBag = () => C.run('setupStages.bagged(gliderBoxes.present().find(g => g.yours).id)'),
    cards = async () => {
      for (let i = 0; i < 20; i++) {
        await C.wait(2);
        if (!C.run('SW.careerUi.open()')) return;
        C.run(`$('ccBtns').lastElementChild.click()`);
      }
    };
  C.run(`SW.pilot.name = () => 'Tester';
    SW.career.dev.jump('free');
    {
      const s = SW.career.progress();
      for (const k of 'welcome h1 h2 mountain daily ten thermals aero monkey vario free sport3 weekend xc comps promoted solo tow hensons gift van'.split(' ')) s.seen[k] = 1;
      store.set('career', JSON.stringify(s));
    }
    SW.fullDay.forgetCareer();
    SW.careerUi.fly();`);
  await C.wait(60, "state === 'setup'");
  await C.wait(2);
  await cards();
  check('the day begins in the van', C.run('SW.vanHome.inside()'));
  check('...with no SKIP button in there', C.run(`$('btnStageSkip').hidden`));
  C.run(`SW.career.flyWith('school')`);
  C.run('SW.vanHome.leave()');
  await C.wait(8);
  await cards();
  check('the glider picked in the garage lies there in its bag', mine() === 'school' && inBag(), [mine(), inBag()]);
  C.run(`$('btnStageSkip').click()`);
  await C.wait(1);
  check('...and is set up once', !inBag());
  C.run(`SW.career.flyWith('falcon')`);
  await C.wait(2);
  check('another one picked: it comes in its bag', mine() === 'falcon' && inBag(), [mine(), inBag()]);
  C.run(`SW.career.flyWith('school')`);
  await C.wait(2);
  check('...and so does the first, back out of the van', mine() === 'school' && inBag(), [mine(), inBag()]);
  check('nothing failed on the career page', !C.errors.length, C.errors);
}

// The animated one is a PC's
async function animated() {
  const P = require('./page.cjs').open({
      phone: false,
      saved: { flights: 3, world: 'lookout', mode: 'free', glider: 'falcon', dayWeather: 'steady', windLevel: 1 }
    }),
    shown = () => P.run('glider.visible'),
    skip = () => !P.run(`$('btnStageSkip').hidden`),
    words = () => P.run(`$('boxAct').firstElementChild.textContent`);
  for (const b of ['CUSTOM FLIGHT', 'Lookout', 'Daily flying', '#btnFly']) await P.click(b);
  await P.wait(2);
  P.run('SW.careerUi.close()');
  await P.wait(1);
  P.run('setupStages.restart()');
  await P.wait(1);
  check('a PC has the animated set-up only', P.run('setupStages.style()') === 'keys' && words() === 'SET UP THE GLIDER', words());
  const LONG = P.run('SW.setupFilm.LONG');
  P.run(`$('boxAct').click()`);
  await P.wait(LONG - 3);
  check('...it plays by itself, and a press would hurry it', !shown() && words() === 'HURRY UP', [shown(), words()]);
  await P.wait(5);
  check('...to the end: ready to fly', shown() && !skip(), [shown(), skip()]);
  P.run('setupStages.restart()');
  await P.wait(1);
  P.run(`$('boxAct').click()`);
  await P.wait(1);
  P.run(`$('boxAct').click()`);
  await P.wait(LONG / 3 + 1);
  check('pressed again it is done in a third of the time', shown(), shown());
  // A glider that is not yours, out of its box, animated as well
  for (const i of [1, 2]) {
    P.run(`gliderBoxes.offer({ what: 'box', i: ${i} }).go()`);
    await P.wait(3);
  }
  P.run(`setupStages.offer('sport').go()`);
  await P.wait(LONG + 2);
  const bagged = P.run('gliderBoxes.present().filter(g => setupStages.bagged(g.id)).map(g => g.id).join()');
  check('one of two from the boxes is set up by itself', bagged === 'rx' && P.run('SW.parked.list[1].mesh.visible'), bagged);
  P.run(`setupStages.breakDown('sport')`);
  await P.wait(LONG + 2);
  check(
    '...and breaks down the same way backwards',
    P.run(`setupStages.bagged('sport') && !setupStages.downing('sport')`),
    P.run(`setupStages.offer('sport').words`)
  );
  // The step of the DEV test list starts the day itself (the loading screen stays up over a step that does not). Production has no list
  if (P.run(`typeof TEST_CHANGES !== 'undefined'`)) {
    P.run('toMenu()');
    await P.wait(1);
    P.run(`TEST_CHANGES.find(t => t.id === 'glider-setup').run()`);
    await P.wait(20, "state === 'setup'");
    await P.wait(4);
    check('the test list’s step puts you by the bag', P.run('state') === 'setup' && !shown(), [P.run('state'), shown()]);
  }
  check('nothing failed on the PC page', !P.errors.length, P.errors);
}

const parts = { main, career, animated },
  part = parts[process.argv[2] || 'main'];
part()
  .then(() => {
    if (part === main)
      for (const name of ['career', 'animated'])
        require('child_process').execFileSync(process.execPath, [__filename, name], { stdio: 'inherit' });
    process.exit(failed ? 1 : 0);
  })
  .catch(e => (console.log(e), process.exit(1)));
