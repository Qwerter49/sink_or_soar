/* The WHAT'S NEW card (src/ui/whats-new.js): it opens by itself once, on the main menu, for somebody who has played before, never for a brand
   new player, and WHAT'S NEW on the menu opens it any time. Run: npm run whats-new (both kinds of player, a process each). */
'use strict';
const who = process.argv[2];
if (!who) {
  const { spawnSync } = require('child_process');
  const bad = ['back', 'new'].filter(w => spawnSync(process.execPath, [__filename, w], { stdio: 'inherit' }).status);
  process.exit(bad.length ? 1 : 0);
}
const P = require('./page.cjs').open({ phone: true, saved: who === 'back' ? { flights: '3' } : { callsign: null } });
let failed = 0;
const check = (name, ok, got) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${who}: ${name}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
  if (!ok) failed++;
};
const up = () => P.run('SW.whatsNew.open()');

(async () => {
  P.run('SW.whatsNew.force = true');
  // (another card is up: it waits)
  P.run("$('steerAsk').hidden = false");
  await P.wait(1);
  check('it waits while another card is up', !up());
  P.run("$('steerAsk').hidden = true");
  await P.wait(1);
  check(who === 'back' ? 'it opens by itself' : 'a brand new player does not get it', up() === (who === 'back'));
  if (who === 'back') {
    const n = P.run("$('whatsNewList').children.length");
    check('at most six highlights', n > 0 && n <= 6, n);
    await P.click('LET’S FLY');
    await P.wait(1);
    check('once is enough', !up());
    check('it is remembered', P.run("store.get('whatsNewSeen') === SW.whatsNew.release.id"));
  }
  await P.click('#btnWhatsNew');
  check('the menu button opens it', up());
  await P.click('LET’S FLY');
  check('and it closes', !up());
  process.exit(failed ? 1 : 0);
})();
