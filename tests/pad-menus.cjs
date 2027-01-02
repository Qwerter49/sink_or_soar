/* The controller in the menus, with a made-up controller in a real browser (only there the notebook has pages): the stick never leaves the page
   that is turned to, LT / RT and D-pad left / right turn it, B goes back, the caps say so, and the highlight looks as under the mouse.
   Run: npm run pad-menus. Needs Playwright (as tests/playtest does).
   What it can't show: a real controller. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  http = require('http');
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch (e) {
  ({ chromium } = require(path.join(__dirname, 'playtest/node_modules/playwright')));
}
const ROOT = path.join(__dirname, '..'),
  TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
let failed = 0;
const check = (what, ok, got) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : ` (got ${JSON.stringify(got)})`}`);
};
const server = http.createServer((q, r) => {
  const file = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(r);
});
(async () => {
  await new Promise(go => server.listen(0, '127.0.0.1', go));
  const browser = await chromium.launch(),
    page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  // three.js from the test's own copy, so that no network is needed
  await page.route(/three.*\.js/, (route, q) =>
    q.url().includes('127.0.0.1') ? route.continue() : route.fulfill({ path: require.resolve('three/build/three.min.js') })
  );
  await page.addInitScript(() => {
    for (const [k, v] of Object.entries({ goldenDoor: 'classic', gfx: 'low' })) localStorage.setItem(`groundhorny.${k}`, v);
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    window.testPad = { id: 'Test pad', index: 0, connected: false, mapping: 'standard', axes: [0, 0, 0, 0], buttons };
    navigator.getGamepads = () => [window.testPad];
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
  await page.waitForFunction(() => typeof SW !== 'undefined' && SW.careerUi && SW.workshop && !document.getElementById('menu').hidden);
  await page.evaluate(() => {
    testPad.connected = true;
    window.dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: testPad }));
    // one picture of the controller's work with these buttons down and the stick at x, y; then all let go
    window.pads = (down = [], x = 0, y = 0) => {
      pad.navT = 0;
      for (const held of [true, false]) {
        testPad.buttons.forEach((b, i) => (b.pressed = held && down.includes(i)));
        testPad.axes[0] = held ? x : 0;
        testPad.axes[1] = held ? y : 0;
        padTick();
      }
      padTick();
      const leaf = document.getElementById('ccBody'),
        words = [...document.querySelectorAll('.jTurn span')].find(padVis);
      return {
        page: words ? words.textContent : '',
        on: padFoc && padFoc.textContent,
        shown: !!padFoc && padFoc.getBoundingClientRect().right <= innerWidth && padFoc.getBoundingClientRect().left >= 0,
        // (a page without buttons leaves it on BACK)
        any: [...leaf.querySelectorAll('button')].some(b => !b.disabled && padOnPage(b)),
        inLeaf: !!padFoc && leaf.contains(padFoc),
        caps: [...document.querySelectorAll('.padCap')].filter(padVis).map(c => c.textContent).sort().join() // prettier-ignore
      };
    };
  });
  const pads = (...a) => page.evaluate(a => pads(...a), a);

  const lift = await page.evaluate(() =>
    ['btnCareer', 'btnCustom', 'btnComp'].map(id => {
      const e = document.getElementById(id);
      if (!e) return [id, 'missing'];
      e.style.transition = 'none';
      padFocus(null);
      const before = getComputedStyle(e).transform;
      padFocus(e);
      return [id, before !== getComputedStyle(e).transform && getComputedStyle(e).outlineStyle === 'solid'];
    })
  );
  const tiles = lift.filter(([, yes]) => yes !== 'missing');
  check('main menu: the highlighted card lifts, as under the mouse', tiles.length > 1 && tiles.every(([, yes]) => yes), lift);

  // Custom flight: a region with A, then a site in it with A, then back with B
  await page.evaluate(() => $('btnSim').click());
  const spot = () => page.evaluate(() => `${menuPg} ${padFoc ? padFoc.dataset.region || padFoc.dataset.world || padFoc.textContent : ''}`);
  const press = async (down, x, y) => (await pads(down, x, y), await page.waitForTimeout(250), await pads(), spot());
  await pads();
  const way = [await spot(), await press([], 1, 0), await press([0]), await press([1])];
  check('custom flight: the stick moves over the regions, A opens one on its first site, B goes back', way.join() === 'region southeast,region utah,site moab,region utah', way); // prettier-ignore
  await page.evaluate(() => menuPage('home'));

  await page.evaluate(() => {
    SW.pilot.setName('Test');
    SW.career.dev.jump('free');
    SW.careerUi.page('tasks');
    document.getElementById('ccBody').insertAdjacentHTML('beforeend', '<p><button class="btn">LAST</button></p>'); // (something to pick on the last page)
  });
  await page.waitForFunction(() => [...document.querySelectorAll('.jTurn')].some(padVis));
  let at = await pads();
  const first = at.page;
  check('the tasks run over pages, and the button says TURN PAGE', /^PAGE 1 OF [2-9]/.test(first) && (await page.getByText('TURN PAGE').count()) > 0, at);
  check('caps: A, B and RT; no LT on the first page', at.caps === 'A,B,RT', at.caps);
  const went = [];
  for (const [x, y] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, 0], [1, 0]]) // prettier-ignore
    for (let i = 0; i < 12; i++) went.push(await pads([], x, y));
  check('the stick stays on the page', went.every(w => w.page === first && w.shown && !/TURN/.test(w.on)), went.find(w => w.page !== first || !w.shown)); // prettier-ignore
  check('...and reaches what is on it', went.some(w => w.inLeaf), went[0]); // prettier-ignore
  const turned = [];
  for (let i = 2; i <= +first.split(' ').pop(); i++) turned.push(await pads([7]));
  check('RT turns the pages, one at a time', turned.every((w, i) => w.page.startsWith(`PAGE ${i + 2} `)), turned); // prettier-ignore
  check('...and the highlight starts on the new one', turned.some(w => w.any) && turned.every(w => w.shown && w.inLeaf === w.any), turned); // prettier-ignore
  check('no RT on the last page', !at.caps.includes('LT') && !turned.at(-1).caps.includes('RT'), turned.at(-1));
  while (!/^PAGE 2/.test((at = await pads([6])).page) && turned.pop());
  check('...which LT turns back', at.caps.includes('LT') && /^PAGE 1/.test((await pads([6])).page), at.caps);
  check('D-pad right turns the page', /^PAGE 2/.test((await pads([15])).page));
  check('D-pad left turns it back', /^PAGE 1/.test((await pads([14])).page));
  check('LT on the first page does nothing', /^PAGE 1/.test((await pads([6])).page));
  await pads([1]);
  check('B goes back', await page.evaluate(() => document.getElementById('careerCard').hidden));
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
