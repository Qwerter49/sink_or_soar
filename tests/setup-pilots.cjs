/* The other pilots at the set-up area (src/ui/setup-pilots.js): who stands there, that they can be walked round and talked to, what they say, and that
   career mode's are pilots of the day's crew who are on top.
   Run: node tests/setup-pilots.cjs            both parts, each in its own process
        node tests/setup-pilots.cjs daily      one of them
   Uses: page.cjs, three (npm install). What it can't show: how they look. */
'use strict';
const { open } = require('./page.cjs');

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}

function page() {
  const P = open({
    saved: {
      flights: 3,
      world: 'lookout',
      mode: 'free',
      glider: 'falcon',
      dayWeather: 'steady',
      windLevel: 2,
      dayKind: 'full',
      setupPilots: '3'
    }
  });
  const j = code => JSON.parse(P.run(`JSON.stringify(${code})`));
  const read = async () => {
    await P.wait(1);
    for (let i = 0; i < 30 && P.run('SW.careerUi.open()'); i++) {
      P.run(`$('ccBtns').lastElementChild.click()`);
      await P.wait(1);
    }
  };
  // The three things a pilot says, as the card types them
  const listen = async name => {
    P.run(`SW.setupPilots.talk('${name}')`);
    const said = [];
    for (let i = 0; i < 3; i++) {
      await P.wait(12);
      said.push(P.run(`$('ccBody').querySelector('.talkSaid').textContent`));
      P.run(`$('ccBtns').lastElementChild.click()`);
    }
    console.log(said.map(s => `       "${s}"`).join('\n'));
    check(
      'the weather, the lift and their plan',
      said.every(s => s.length > 10 && !/undefined|NaN|null/.test(s)),
      said
    );
    check('the card closes after the third', !P.run('SW.careerUi.open()'));
  };
  return { P, j, read, listen, spots: () => j('SW.setupPilots.spots()') };
}

const PARTS = {
  async daily() {
    const { P, j, read, listen, spots } = page();
    for (const button of ['CUSTOM FLIGHT', 'Lookout', 'Daily flying']) await P.click(button);
    await P.click('#btnFly');
    await P.wait(60, "state === 'setup'");
    await read();
    P.run(`SW.day.start(9)`);
    await P.wait(2);
    check('three of them stand on the grass', spots().length === 3, spots());
    const free = spots().map(s => j(`[0, 1.2].map(by => setupWalk.free(${s.x} + by, ${s.z}, { x: ${s.x} + 3, z: ${s.z} }))`));
    check(
      'you cannot walk through one, but right up to them',
      free.every(([on, beside]) => !on && beside),
      free
    );
    await listen(spots()[0].name);
    P.run(`SW.day.start(19.5)`);
    await P.wait(2);
    check(
      'by the evening those who meant to fly have left',
      spots().length === 0 || j('SW.setupPilots.present()').every(p => p.ready === null),
      spots()
    );
    check('no errors', !P.errors.length, P.errors);
  },
  async career() {
    const { P, j, read, listen, spots } = page();
    await P.click('#btnCareer');
    await read();
    P.run(`SW.careerUi.page('dev')`);
    P.run(`document.querySelector('[data-act="jump:free"]').click()`);
    await read();
    await P.wait(60, "state === 'setup'");
    await read();
    P.run(`SW.day.start(9)`);
    await P.wait(2);
    const plans = j('SW.dayRivals.plans()'),
      there = spots().map(s => s.name);
    check('they are pilots of the day who are on top', there.length > 0 && there.every(n => plans.some(p => p.name === n && p.here)), {
      there,
      plans
    });
    if (there.length) await listen(there[0]);
    P.run(`SW.day.start(14.5)`);
    await P.wait(5);
    const later = j('SW.dayRivals.plans()');
    check(
      'one who is flying is not on the grass',
      spots().every(s => later.some(p => p.name === s.name && p.here)),
      { there: spots(), later }
    );
    check('no errors', !P.errors.length, P.errors);
  }
};

(async () => {
  const part = process.argv[2];
  if (part) {
    await PARTS[part]();
    process.exit(failed ? 1 : 0);
  }
  const { spawnSync } = require('child_process');
  let bad = 0;
  for (const name of Object.keys(PARTS)) bad |= spawnSync(process.execPath, [__filename, name], { stdio: 'inherit' }).status;
  process.exit(bad ? 1 : 0);
})();
