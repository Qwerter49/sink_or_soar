/* The controls card at the training hills (src/ui/controls-card.js): it opens on the launch once for each way of steering, says what that way
   does, holds the launch until it is put away, and can be opened from the pause menu. Run: npm run controls-card. Needs three (npm install). */
'use strict';
const phone = process.argv[2] !== 'pc';
const P = require('./page.cjs').open({ phone, saved: { world: 'hills', ctrlSeen: '', steer: 'touch' } });
let failed = 0;
const check = (name, ok, got) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
  if (!ok) failed++;
};
const card = () => P.run("$('ctrlCard').hidden ? '' : $('ctrlTitle').textContent + ' | ' + $('ctrlBody').textContent");

(async () => {
  await P.wait(1);
  P.run('SW.lessons.start(0)');
  await P.wait(3, "state === 'ready'");
  check('it opens on the launch', card().startsWith(phone ? 'Touch' : 'Keyboard'), card());
  check('it says which way is faster', /faster \(pull in\)/.test(card()), card());
  P.run('launchTap()');
  check('a press puts it away without starting the run', !card() && P.run("state === 'ready'"), P.run('state'));
  P.run('beginCountdown()');
  await P.wait(1);
  check('once is enough', !card(), card());
  P.run('togglePause()');
  await P.click('CONTROLS');
  check('the pause menu opens it again', !!card() && !P.shows('#pauseMenu'));
  await P.click('GOT IT');
  check('and gets the menu back', P.shows('#pauseMenu') && P.run("state === 'paused'"));
  P.run("$('optInvert2').checked = true; $('optInvert2').dispatchEvent({ type: 'change', target: $('optInvert2') })");
  await P.click('RESUME');
  check(
    'inverted is told anew, the other way round',
    card().indexOf('faster (pull in)') < card().indexOf('slower (push out)') && !!card(),
    card()
  );
  process.exit(failed ? 1 : 0);
})();
