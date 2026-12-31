/* Checks src/app/move.js in two real browser addresses: saves made at the old address arrive at sinkorsoar.com, progress there is not
   overwritten without asking, and the DEV copy moves only its own. The two addresses are answered from this folder, so no network is used.
   Run: npm run move. Needs Playwright (as tests/playtest does). */
'use strict';
const fs = require('fs'),
  path = require('path');
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch (e) {
  ({ chromium } = require(path.join(__dirname, 'playtest/node_modules/playwright')));
}
const script = fs.readFileSync(path.join(__dirname, '../src/app/move.js'), 'utf8');
const OLD = 'https://qwerter49.github.io/sink_or_soar/',
  NEW = 'https://sinkorsoar.com/';
let failed = 0;
const check = (what, ok) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};

(async () => {
  const browser = await chromium.launch();
  // A browser with its own saves. move: what the new address answers; yes: how the player answers a question.
  async function player(move, yes = true) {
    const context = await browser.newContext(),
      asked = [];
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/move.json') return route.fulfill({ json: move, headers: { 'access-control-allow-origin': '*' } });
      if (url.pathname.endsWith('/blank')) return route.fulfill({ body: '', contentType: 'text/html' });
      if (url.pathname.endsWith('move.js')) return route.fulfill({ body: script, contentType: 'text/javascript' });
      return route.fulfill({ body: '<script src="/move.js"></script>', contentType: 'text/html' });
    });
    const page = await context.newPage();
    page.on('dialog', d => {
      asked.push(d.message());
      return yes ? d.accept() : d.dismiss();
    });
    const open = async url => {
      await page.goto(url);
      await page.waitForTimeout(500);
    };
    // Put saves at an address without running move.js there.
    const seed = async (url, saves) => {
      await page.goto(new URL('/blank', url).href);
      await page.evaluate(s => Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v)), saves);
    };
    const saves = () => page.evaluate(() => ({ ...localStorage }));
    return { page, asked, open, seed, saves };
  }
  const career = '{"money":120,"name":"Åsa #1 & co"}',
    mine = { 'groundhorny.career': career, 'comp.v1': '{"days":[]}', 'dev:groundhorny.career': 'dev career', other: 'not ours' };

  let p = await player({ main: false, dev: false });
  await p.seed(OLD, mine);
  await p.open(OLD);
  check('new address not open: the player stays', p.page.url() === OLD);

  p = await player({ main: true });
  await p.seed(OLD, mine);
  await p.open(OLD + '?gfx=phone');
  let got = await p.saves();
  check('open: sent on to the same page, with nothing left in the address', p.page.url() === NEW + '?gfx=phone');
  check('career and competition arrive unchanged', got['groundhorny.career'] === career && got['comp.v1'] === '{"days":[]}');
  check('nothing else comes along', !('other' in got) && !('dev:groundhorny.career' in got));
  check('a first move asks nothing', p.asked.length === 0);
  await p.page.evaluate(() => localStorage.setItem('groundhorny.career', 'played on'));
  await p.open(OLD);
  got = await p.saves();
  check('a second visit from the old address keeps the newer saves', got['groundhorny.career'] === 'played on' && p.asked.length === 0);

  p = await player({ main: true }, false);
  await p.seed(OLD, mine);
  await p.seed(NEW, { 'groundhorny.career': 'started here' });
  await p.open(OLD);
  got = await p.saves();
  check('saves at both: asks, and Cancel keeps the new ones', p.asked.length === 1 && got['groundhorny.career'] === 'started here');

  p = await player({ main: true }, false);
  await p.seed(OLD, mine);
  await p.seed(NEW, { 'groundhorny.glider': 'sport', 'comp.v1': '{"days":[]}' });
  await p.open(OLD);
  check(
    'a mere visit to the new address is no progress: asks nothing',
    p.asked.length === 0 && (await p.saves())['groundhorny.career'] === career
  );

  p = await player({ main: true });
  await p.seed(OLD, mine);
  await p.seed(NEW, { 'groundhorny.career': 'started here' });
  await p.open(OLD);
  check('saves at both: OK takes the old ones', (await p.saves())['groundhorny.career'] === career);

  p = await player({ main: true }, false);
  await p.open(NEW + '#move=' + encodeURIComponent('{"groundhorny.callsign":"x"}'));
  check('a link from somewhere else asks first', p.asked.length === 1 && !(await p.saves())['groundhorny.callsign']);

  p = await player({ dev: true });
  await p.seed(OLD, mine);
  await p.open(OLD + 'dev/');
  got = await p.saves();
  check(
    'DEV copy: sent to /dev/ with its own saves only',
    p.page.url() === NEW + 'dev/' && got['dev:groundhorny.career'] === 'dev career' && !got['groundhorny.career']
  );

  await browser.close();
  console.log(failed ? `${failed} FAILED` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
