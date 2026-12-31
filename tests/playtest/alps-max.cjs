/* The Jungfrau map on Max from fixed places: pictures, and how long each takes to draw on this computer's graphics card. For comparing the
   map's look before and after a change (docs/JUNGFRAU-MAX.md).
   Run: node tests/playtest/alps-max.cjs <picture folder> view ... [--level max|ultra|high|low] [--world lookout, with the view "launch"] [--root <game folder>]
                                         [--size 960x540] [--frames 12] [--set "code run in the page before the views"] [--early yes: also a picture of the second frame, <view>-early.jpg]
   Views: VIEWS below, three or four a run: a run ends itself after a minute. It goes easy on the graphics card (gently.cjs): single frames with
   pauses. Says for each view the ms of its quickest frame (whole, and the page's own part) and its longest single pass.
   Ends with code 1 when the page had an error, and with code 3 when Windows restarted the graphics driver: then stop.
   Uses: browser.cjs, gently.cjs, gfx-rig.js. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { open } = require('./browser.cjs'),
  gentle = require('./gently.cjs');

// name: [from x, y, z, to x, y, z, field of view], the map's metres. y under 60: metres over the ground there.
const VIEWS = {
  niederhorn: [-14382, 6, -13267, -16500, 1100, -12900, 65], // the four launches, from behind the pilot: here over the ramp to Lake Thun
  murren: [-5590, 5, 3790, 200, 2900, 5900, 65],
  schilthorn: [-9606, 5, 3706, 200, 2900, 5000, 65],
  mannlichen: [-1492, 5, -2888, 5000, 2250, -600, 65],
  mountains: [-5200, 1950, 3300, 200, 3000, 5900, 50], // Eiger, Mönch and Jungfrau from over Mürren
  wall: [-3700, 1150, 2700, -4900, 1350, 3700, 60], // the wall under Mürren
  valley: [-4000, 1700, -3200, -4300, 900, 4500, 55], // up the Lauterbrunnen valley
  village: [-4750, 1740, 3850, -5250, 1640, 3550, 55], // Mürren
  lauterbrunnen: [-3750, 1000, 500, -4000, 800, -400, 60],
  grindelwald: [5350, 1330, -3000, 6350, 1030, -4000, 60],
  river: [-4380, 940, 4650, -4300, 850, 3300, 60], // low over the Weisse Lütschine
  eiger: [2500, 2650, -900, 3400, 3000, 1373, 60], // the north wall from 1.5 km
  glacier: [1500, 4150, 8200, 2300, 3600, 3900, 60], // the Jungfraufirn, the Mönch behind
  summit: [-900, 3950, 4900, 700, 3900, 6100, 60], // beside the Jungfrau's summit
  high: [-7500, 4300, -5500, 500, 2200, 2500, 60], // from cloud base
  interlaken: [-6300, 1500, -8500, -7600, 560, -11200, 60],
  ramp: [-14452, 1941, -13226, -14385, 1934, -13282, 60], // the Niederhorn's ramp from off the cliff, the tower, restaurant and station behind
  lehn: [-10250, 760, -9700, -10546, 565, -10010, 60], // the landing field by Lake Thun
  thun: [-14400, 2150, -13260, -20000, 500, -11200, 65], // west along Lake Thun to the map's edge
  beatenberg: [-13000, 1500, -10900, -13800, 1150, -11600, 60], // the village under the Niederhorn
  bodeli: [-12500, 2300, -12900, -4000, 1400, -4500, 60], // from the Niederhorn's ridge across Interlaken to the big peaks
  meadow: [-6300, 1500, -8500, -6500, 560, -9600, 14] // (the ground below that view, through a long lens)
};
const words = process.argv.slice(2),
  opt = (name, otherwise) => (words.includes('--' + name) ? words.splice(words.indexOf('--' + name), 2)[1] : otherwise);
const level = opt('level', 'max'),
  world = opt('world', 'murren'),
  early = opt('early', '') === 'yes',
  root = opt('root', path.join(__dirname, '../..')),
  set = opt('set', ''),
  [width, height] = opt('size', '960x540').split('x').map(Number),
  frames = +opt('frames', 12),
  [out, ...wanted] = words;

async function main() {
  if (!wanted.length) throw new Error('Say where the pictures go and which views: node alps-max.cjs <picture folder> view ...');
  fs.mkdirSync(out, { recursive: true });
  const watch = gentle.start(out),
    browser = await open({ root, width, height }).catch(e => {
      watch.stop();
      throw e;
    }),
    end = setTimeout(async () => {
      console.log('A minute is over: the run ends here');
      await browser.close();
      finish();
      process.exit(2);
    }, gentle.MOST);
  function finish() {
    clearTimeout(end);
    const { hottest, power, lost } = watch.stop();
    console.log(`card: ${hottest} C, ${power} W at the most; graphics driver restarts: ${lost}`);
    if (lost) process.exitCode = 3;
  }
  try {
    const t0 = Date.now(),
      page = await browser.load({
        clock: 'real',
        pace: gentle.PACE,
        seed: 7,
        saved: { gfx: 'low', gfxUltra: 1, world, windLevel: 2, fpsMeter: 0 }
      });
    await page.evaluate(fs.readFileSync(path.join(__dirname, 'gfx-rig.js'), 'utf8') + '\n;1');
    await page.evaluate(gentle.PAGE);
    await page.call(
      (level, world) => {
        window.PROBLEMS = [];
        const say = console.error;
        console.error = (...a) => {
          PROBLEMS.push(a.join(' ').slice(0, 1500));
          say(...a);
        };
        SW.gfx.setQuality(level);
        RIG.start(world);
        SW.gfx.setQuality(level);
        if (SW.ultra) Object.assign(SW.ultra, { fixed: true, scale: 1 });
        glider.visible = false;
      },
      level,
      world
    );
    if (set) await page.evaluate(set + '\n;1');
    console.log(`ready after ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    for (const name of wanted) {
      if (name === 'launch')
        VIEWS.launch = await page.evaluate(
          '(({ x, z, dx, dz }) => [x - dx * 60, 25, z - dz * 60, x + dx * 900, E.groundAt(x, z) - 60, z + dz * 900, 70])(E.world.start)'
        );
      if (!VIEWS[name]) throw new Error(`No view "${name}": ${Object.keys(VIEWS).join(', ')}`);
      const said = (what, t) => console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)} s ${name}: ${what} ${JSON.stringify(t)}`);
      await page.call(async v => {
        const [x, y, z, tx, ty, tz, fov] = v;
        state = 'paused';
        glider.visible = false;
        RIG.from({
          at: new THREE.Vector3(x, y < 60 ? E.groundAt(x, z) + y : Math.max(y, E.groundAt(x, z) + 3), z),
          to: new THREE.Vector3(tx, ty, tz),
          fov
        });
        for (let i = 0; i < 12 && E.tiles; i++) {
          E.tiles.settle(400);
          E.update(0, 0.02);
        }
        await new Promise(r => setTimeout(r, 300));
      }, VIEWS[name]);
      said('first frame', await page.call(() => GENTLY.frames(1)));
      const problems = await page.evaluate('[...new Set(PROBLEMS)]');
      if (problems.length) throw new Error(problems.join('\n\n').slice(0, 6000));
      if (early) {
        const first = await page.call(() => (GENTLY.draw(), E.renderer.domElement.toDataURL('image/jpeg', 0.92)));
        fs.writeFileSync(path.join(out, `${name}-early.jpg`), Buffer.from(first.split(',')[1], 'base64'));
      }
      // the ground's picture is painted piece by piece
      for (let i = 0; i < 90; i++) {
        const { busy, t } = await page.call(async () => {
          const X = SW.ultra,
            t = await GENTLY.frames(1, 100);
          return { t, busy: !!X && X.max && ((X.alps && X.alps.busy && X.alps.busy()) || (X.country.busy && X.country.busy())) };
        });
        if (!busy || i % 10 === 0) said(busy ? 'painting' : 'painted', t);
        if (!busy) break;
      }
      const picture = await page.call(async frames => {
        const t = await GENTLY.frames(frames);
        GENTLY.draw(); // (in the same breath as the copy: the browser clears the canvas after)
        return { t, jpeg: E.renderer.domElement.toDataURL('image/jpeg', 0.92) };
      }, frames);
      fs.writeFileSync(path.join(out, `${name}.jpg`), Buffer.from(picture.jpeg.split(',')[1], 'base64'));
      console.log(`${name.padEnd(14)} ${JSON.stringify(picture.t)}`);
    }
    const problems = [...page.errors, ...(await page.evaluate('[...new Set(PROBLEMS)]'))];
    if (problems.length) {
      process.exitCode = 1;
      console.log('ERRORS:\n' + problems.join('\n\n'));
    }
    console.log('graphics memory: ' + (await page.evaluate('JSON.stringify(E.renderer.info.memory)')));
  } finally {
    await browser.close();
    finish();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
