/* Scenic Route (src/scenic/): plays a whole day in the real page, in headless Chromium on low graphics, and checks that
     - the tile, the title, the keys and the buttons do what the screens say,
     - a hand on the bar takes the glider and letting go gives it back to the line,
     - a touchdown off the field costs nothing (the breeze carries the glider back to its cloud),
     - every leg, flown hands off by the place the game looks at first, ends on its field, and the day ends in the journal,
     - a cloud over a sight is come to low, the camera goes to the sight, and the sight is in the journal,
     - the player's own picture and the ones taken at the landings are in the journal, with the sights found as stamps,
     - the game's own clock cannot change the mode's day, and nothing but the mode's own save is written,
     - leaving puts back what the mode borrowed.
   The page's own frame loop is stopped and the flight is stepped by hand, so the test runs as fast as the machine can and the same way
   every time. Nothing is looked at: the pictures are for tests/playtest and the eye.
   Run: node tests/scenic.cjs   (about 2 minutes)
   Needs Playwright with Chromium (as tests/playtest does); GitHub runs it with the other browser tests. Where index.html has
   the mode switched off, as on main, there is nothing to test and it passes. */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
if (!/SW_FEATURES = [^\n]*\bscenic: true/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'))) {
  console.log('ok   Scenic Route is switched off here: nothing to test');
  process.exit(0);
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary' }; // prettier-ignore
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

/* Runs in the page: steps the flight by hand. step(): one picture's worth of flight and of the mode. run(secs, until): many.
   playLeg(max, sights): the leg under way, hands off, by the place the game looks at first, or (sights) by way of a cloud over a sight
   that has not been seen yet where one is in reach (sights a sight's key: by that sight's cloud first); returns what happened. */
function bot() {
  const N = SW.scenic;
  let T = 100;
  const B = (window.__bot = {
    freeze: () => (window.requestAnimationFrame = () => 0),
    step(dt = 1 / 30) {
      setPace(dt);
      flyStep(dt, 0);
      T += dt;
      N.frame(dt, dt * gamePace, T);
    },
    run(secs, until) {
      for (let i = 0, n = Math.round(secs * 30); i < n; i++) {
        B.step();
        if (until && until()) return true;
      }
      return false;
    },
    playLeg(max = 700, sights = false) {
      const leg = N.leg,
        t0 = T,
        out = { n: leg.n, picks: [], lifts: 0, looks: [] };
      let last = N.phase,
        looked = null;
      if (N.phase === 'flyover') N.rules.setOff();
      while (T - t0 < max && N.phase !== 'arrive' && N.phase !== 'journal') {
        B.step();
        if (N.phase !== last) {
          if (N.phase === 'lift') out.lifts++;
          last = N.phase;
        }
        if (leg.look && leg.look !== looked) {
          looked = leg.look; // the camera goes to a sight: how high over it the glider is then
          out.looks.push({ sight: looked.sight.key, over: Math.round(S.pos.y - looked.place.y), camera: N.view.looking() });
        }
        if (N.phase === 'plan' && leg.t > 1) {
          const fresh = o => o.ok && o.sight && o.sight.seen !== N.trip,
            sight = sights && (leg.targets.find(o => fresh(o) && o.sight.key === sights) || leg.targets.find(fresh));
          if (sight) N.rules.aimAt(sight);
          out.picks.push(leg.aim ? leg.aim.name : 'nothing');
          if (!N.rules.go()) break;
        }
      }
      out.secs = Math.round(T - t0);
      out.note = leg.note && { dist: +leg.note.dist.toFixed(1), clouds: leg.note.clouds, sights: leg.note.sights };
      return out;
    }
  });
}

let failed = 0;
const ok = (name, good, more = '') => {
  if (!good) failed++;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${more ? '  (' + more + ')' : ''}`);
};

(async () => {
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const { chromium } = require('playwright');
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message).slice(0, 300)));
  await page.addInitScript(() => localStorage.setItem('groundhorny.gfx', 'low'));
  const ev = code => page.evaluate(code);
  const phase = () => ev(`SW.scenic.phase`);
  const saves = async () =>
    JSON.parse(await ev(`JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])))`));
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html`, { waitUntil: 'load', timeout: 180000 });
    await page.waitForFunction(`window.SW && SW.scenic && !!document.getElementById('btnScenic')`, null, { timeout: 120000 });
    await page.waitForTimeout(2500);
    const before = await saves(),
      liftBefore = await ev(`(window.__lift = SW.engine.liftAt, window.__launch = SW.fullDay.launch, window.__frame = SW.clips.frame, 1)`);

    // The way in
    for (const id of ['#btnSettings', '#btnDev', '#btnScenic']) await page.click(id);
    await page.waitForTimeout(600);
    ok('the DEV screen button opens the title', (await phase()) === 'title' && !!liftBefore);
    await page.click('#scenicPlay');
    await page.waitForFunction(`SW.scenic.phase === 'flyover'`, null, { timeout: 120000 });
    await ev(`(${bot.toString()})(); __bot.freeze()`);
    await page.waitForTimeout(1200);
    await ev(`__bot.run(2)`);
    const legs = await ev(`SW.scenic.route.legs.length`);

    // The leg's card and the look around, by the keys
    await page.click('#scenicPickNext');
    ok('the card picks another glider', (await ev(`GL.key`)) !== 'falcon', await ev(`GL.key`));
    await page.click('#scenicPickPrev');
    await page.keyboard.press('Space');
    await ev(`__bot.run(1.5)`);
    ok('Space ends the card: the look around', (await phase()) === 'plan');
    const first = await ev(`SW.scenic.leg.aim.name`);
    await page.keyboard.down('ArrowRight');
    await ev(`__bot.run(0.2)`);
    await page.keyboard.up('ArrowRight');
    await ev(`__bot.run(0.2)`);
    const second = await ev(`SW.scenic.leg.aim.name`);
    ok('the right arrow looks at another place', second !== first, `${first} -> ${second}`);
    await page.waitForTimeout(950);
    await page.mouse.click(640, 250);
    await ev(`__bot.run(0.5)`);
    ok('a click on the open picture does not set off', (await phase()) === 'plan');
    await ev(`SW.scenic.rules.aimAt(SW.scenic.leg.targets.find(o => o.kind === 'cloud')); __bot.run(0.2)`);
    await page.waitForTimeout(950);
    await page.keyboard.press('Space');
    await ev(`__bot.run(2)`);
    ok('Space sets off to the cloud looked at', (await phase()) === 'fly' && (await ev(`SW.scenic.leg.target.kind`)) === 'cloud');

    // Hands on, hands off
    await page.keyboard.down('ArrowLeft');
    await ev(`__bot.run(1.5)`);
    ok('a key on the bar takes the glider', (await ev(`SW.scenic.flight.following()`)) === false);
    await page.keyboard.up('ArrowLeft');
    await ev(`__bot.run(3.5)`);
    ok('letting go gives it back to the line', (await ev(`SW.scenic.flight.following()`)) === true);

    // The player's own picture of the view (the frame loop is stopped, so the test draws the picture that the camera takes)
    const picture = `drawPicture(performance.now(), 1 / 30); SW.clips.frame()`;
    await page.keyboard.press('KeyF');
    await ev(picture);
    ok(
      'F takes a picture of the view for the journal',
      (await ev(`SW.scenic.album.of(0).filter(p => p.own && p.url.length > 2000).length`)) === 1
    );

    // The game's clock and the player's own Full day
    const dayWas = await ev(`JSON.stringify([SW.day.hour, SW.day.now.fog, SW.day.now.gusts, SW.day.now.strength])`);
    await ev(`SW.day.tick(1800, 1); SW.fullDay.launch(); SW.fullDay.keepHour()`);
    ok(
      "the game's clock leaves the mode's day alone",
      (await ev(`JSON.stringify([SW.day.hour, SW.day.now.fog, SW.day.now.gusts, SW.day.now.strength])`)) === dayWas,
      dayWas
    );

    // Down off the field
    await ev(`S.pos.y = E.groundAt(S.pos.x, S.pos.z) + 6; __bot.run(20, () => SW.scenic.phase === 'down')`);
    ok('a touchdown off the field is taken softly', (await phase()) === 'down' && (await ev(`state`)) === 'landed');
    await ev(`__bot.run(12, () => SW.scenic.phase === 'plan')`);
    ok('the breeze carries the glider back to its cloud', (await phase()) === 'plan' && (await ev(`S.pos.y`)) > 600);

    // The whole day, hands off
    let onFields = 0;
    for (let i = 0; i < legs; i++) {
      // (the second and the last leg by way of their sights, the last by the chapel's cloud first; the others the plain way)
      const o = JSON.parse(await ev(`JSON.stringify(__bot.playLeg(700, ${i === 1 ? 'true' : i === legs - 1 ? "'chapel'" : 'false'}))`));
      const good = !!o.note && !o.lifts;
      if (i === 1) {
        const look = o.looks[0];
        ok(
          'the glide to a cloud over a sight comes in low, and the camera goes to the sight',
          !!look && look.over < 210 && o.note && o.note.sights.length === 1,
          look ? `${look.sight}, ${look.over} m over it` : 'no close look'
        );
      }
      if (i === legs - 1)
        ok(
          'a glide too short to come down on still gets its close look (the chapel, on the last leg)',
          o.looks.some(l => l.sight === 'chapel'),
          o.looks.map(l => `${l.sight}, ${l.over} m over it`).join('; ') || 'no close look'
        );
      if (good) onFields++;
      ok(
        `leg ${o.n} ends on its field, hands off`,
        good,
        o.note ? `${o.note.dist} m from the spot, ${o.secs} s, by ${o.picks.join(', ')}` : `not landed in ${o.secs} s`
      );
      await ev(`__bot.run(2); ${picture}`);
      await page.keyboard.press('Space');
      await ev(`__bot.run(1.5)`);
    }
    ok(
      'the day ends in the journal',
      (await phase()) === 'journal' && (await ev(`document.querySelectorAll('#scenicNotes .sNote').length`)) === legs
    );
    ok('the sights flown down to are in the journal', (await ev(`Object.keys(SW.scenic.seenOf('lookout')).length`)) >= 2);
    const prints = await ev(`document.querySelectorAll('#scenicNotes .sShots img').length`),
      stamps = await ev(`document.querySelectorAll('#scenicJournalSights .sStamp.sGot').length`);
    ok(
      'the journal shows a picture of every landing, and the sights found as stamps',
      prints >= legs && stamps >= 1,
      `${prints} pictures, ${stamps} stamps`
    );

    // The way out
    await page.click('#scenicHome');
    await ev(`__bot.run(1)`);
    ok('HOME: the menu, and midday again', (await ev(`state`)) === 'menu' && (await phase()) === 'off' && !(await ev(`SW.day.on`)));
    ok(
      'what the mode borrowed is back',
      await ev(
        `SW.engine.liftAt === window.__lift && SW.fullDay.launch === window.__launch && SW.clips.frame === window.__frame && !document.body.classList.contains('scenic')`
      )
    );
    const after = await saves(),
      changed = [...new Set([...Object.keys(before), ...Object.keys(after)])]
        .filter(k => before[k] !== after[k])
        .map(k => k.replace(/^.*\./, ''));
    ok(
      "only the mode's own save is written",
      changed.every(k => k === 'scenic' || k === 'world'),
      changed.join(', ')
    );
    ok(
      'no error in the mode or on the page',
      !(await ev(`SW.scenic.errors.length`)) && !errors.length,
      [...errors, ...(await ev(`SW.scenic.errors`))].join(' | ')
    );
    console.log(`${onFields} of ${legs} legs on the field`);
  } catch (e) {
    failed++;
    console.log('FAIL the test itself:', String(e.message).slice(0, 400));
  }
  await browser.close();
  server.close();
  console.log(failed ? `${failed} FAILED` : 'all ok');
  process.exit(failed ? 1 : 0);
})();
