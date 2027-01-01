/* A career that starts with a rating (I'M AN H2, I'M SOARING RATED), or a new pilot's first days in the van (flight 5): Dusty explains the day and the van one card at a time, each at its thing; Lookout's
   chalk board comes at the door, the controls on the first launch; and nothing of it comes twice. The plan: docs/CAREER-TIMELINE.md.
   Run: node tests/rated-start.cjs
   Uses: page.cjs, three (npm install). */
'use strict';
const { open } = require('./page.cjs');

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}

async function start(name) {
  const isNew = name === 'new pilot',
    soaring = name === 'soaring rated';
  const P = open({ van: true, phone: false, saved: { world: 'lookout', dayWeather: 'steady', windLevel: 2, ctrlSeen: '' } }),
    talking = () => P.run(`SW.careerUi.open() && !!$('ccBody').querySelector('.talk')`);
  // What is said now, page by page
  async function read() {
    const said = [];
    for (let i = 0; i < 12 && talking(); i++) {
      await P.wait(8);
      said.push(P.text('#ccBody').trim());
      P.run(`$('ccBtns').lastElementChild.click()`);
      await P.wait(1);
    }
    P.run('SW.careerUi.open() && SW.careerUi.close()');
    await P.wait(0.3);
    return said;
  }
  const use = async key => (P.run(`SW.vanHome.use('${key}')`), await P.wait(0.5), read());
  P.run(`SW.pilot.name = () => 'Tester'; SW.career.dev.jump('${isNew ? 'daily' : 'start'}')`);
  if (!isNew) P.run(`SW.career.readCard('greatDay'); SW.career.skipSchool(${soaring})`);
  P.run('SW.fullDay.forgetCareer(); SW.careerUi.fly()');
  await P.wait(60, "state === 'setup'");
  await P.wait(3);
  const woke = await read();
  check(`${name}: one card as you wake up, on the red dots`, woke.length === 1 && /look around! A red dot/.test(woke[0]), woke);
  await P.wait(1);
  const dots = P.run(`[...document.querySelectorAll('.vanTag.dot')].map(b => b.dataset.spot)`);
  check(
    '...the rest waits behind red dots',
    ['radio', 'bed', 'book'].every(k => dots.includes(k)),
    dots
  );
  for (const [key, words] of Object.entries({
    radio: soaring
      ? /thermals around midday.*Any hour is fine/
      : isNew
        ? /launch before 11:00 AM/
        : /thermals around midday.*launch before 11:00 AM/,
    book: /something to fly for/,
    bed: /take energy/
  })) {
    const [first, again] = [await use(key), await use(key)];
    check(`...${key}: one card, once`, first.length === 1 && words.test(first[0]) && first[0].length < 200 && !again.length, [
      first,
      again
    ]);
  }
  const board = await use('door');
  check(
    '...at the door Dusty’s chalk board of Lookout',
    /whole mountain on one board/.test(board[0]) && !P.run('SW.career.talkDue()'),
    board
  );
  if (isNew) {
    P.run('SW.vanHome.enter()');
    await P.wait(2);
    await read();
    const again = await use('door');
    check('...and the board only once', !again.length, again);
    return check('no errors', !P.errors.length, P.errors);
  }
  P.run(`SW.controlsCard.force = true; SW.career.stop = () => ''; setupStages.finish(); setupArea.toRamp()`);
  await P.wait(30, "state === 'ready'");
  await P.wait(1);
  check('...on the ramp your controls', P.run('SW.controlsCard.open()'));
  const tip = P.run(`$('flightTip').hidden`) ? '' : P.text('#flightTipSaid');
  check('...and Dusty says nothing of flying you to the field', !tip, tip);
  check('no errors', !P.errors.length, P.errors);
}

// (a page each: the game's scripts share one global scope, so the starts run side by side in processes of their own)
const which = process.argv[2];
if (which) start(which).then(() => process.exit(failed ? 1 : 0));
else {
  let bad = 0;
  for (const name of ['H2', 'soaring rated', 'new pilot'])
    require('child_process')
      .spawn(process.execPath, [__filename, name], { stdio: 'inherit' })
      .on('exit', code => {
        if (code) bad++;
        process.exitCode = bad ? 1 : 0;
      });
}
