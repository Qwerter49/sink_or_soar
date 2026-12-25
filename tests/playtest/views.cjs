/* The same views of the game on a graphics level, from this computer's own graphics card: pictures, and how long each takes to draw.
   Run (from anywhere; no window opens):
     node tests/playtest/views.cjs <picture folder> [--level max|ultra|high|low] [--views bar,grass,base] [--time] [--size 1920x1080]
                                   [--world lookout|hensons] [--root <game folder>] [--glider rx|sport|falcon]
                                   [--passes] [--fly] [--set "code"]
   Without --views: all of them (gfx-rig.js, VIEWS). With --time it prints, for each view at full resolution, ms for a whole picture, of the
   graphics chip and of the processor. 60 frames a second leave 16.7 for each of the last two. Only one run measures at a time: the others wait.
   --passes prints the ms of every full-screen pass; --fly takes a second picture (<view>-fly) after 40 frames of the camera flying and
   turning; --set runs a line of code in the page before the views.
   Prints every error of the page, shader errors too, and ends with code 1 when there was one.
   Uses: browser.cjs, gfx-rig.js. */
'use strict';
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { open } = require('./browser.cjs');
const words = process.argv.slice(2),
  opt = (name, otherwise) => (words.includes('--' + name) ? words[words.indexOf('--' + name) + 1] : otherwise);
const out = words[0],
  level = opt('level', 'max'),
  root = opt('root', path.join(__dirname, '../..')),
  [width, height] = opt('size', '1920x1080').split('x').map(Number),
  timed = words.includes('--time') || words.includes('--passes');

// One measuring run at a time on this computer: a file that only one run can make.
const LOCK = path.join(os.tmpdir(), 'sink-or-soar-timing.lock'),
  STALE = 5 * 60e3; // ms: a lock older than this was left by a run that died
async function lock() {
  for (;;) {
    try {
      fs.writeFileSync(LOCK, String(process.pid), { flag: 'wx' });
      return () => fs.rmSync(LOCK, { force: true });
    } catch (e) {
      try {
        if (Date.now() - fs.statSync(LOCK).mtimeMs > STALE) fs.rmSync(LOCK, { force: true });
      } catch (gone) {
        continue;
      }
      await new Promise(r => setTimeout(r, 1000));
    }
  }
}

async function main() {
  if (!out || out.startsWith('--')) throw new Error('Say where the pictures go: node views.cjs <picture folder> ...');
  fs.mkdirSync(out, { recursive: true });
  const free = timed ? await lock() : () => {},
    browser = await open({ root, width, height });
  let bad = false;
  try {
    const page = await browser.load({ clock: 'real', seed: 7, saved: { glider: opt('glider', 'rx'), fpsMeter: 0 } });
    await page.evaluate(fs.readFileSync(path.join(__dirname, 'gfx-rig.js'), 'utf8') + '\n;1');
    const names = await page.call(
      (level, world, glider) => {
        window.PROBLEMS = [];
        const say = console.error;
        console.error = (...a) => {
          PROBLEMS.push(a.join(' ').slice(0, 1500));
          say(...a);
        };
        RIG.start(world);
        applyGlider(glider);
        devOpt.therm = devOpt.ridge = false;
        SW.gfx.setQuality(level);
        if (SW.ultra) Object.assign(SW.ultra, { fixed: true, scale: 1 });
        if (level !== 'high' && level !== 'low' && !SW.ultra.on) throw new Error('This browser cannot draw Ultra');
        return RIG.names;
      },
      level,
      opt('world', 'lookout'),
      opt('glider', 'rx')
    );
    if (opt('set')) await page.evaluate(opt('set') + '\n;1');
    for (const name of opt('views', names.join()).split(',')) {
      const picture = await page.call(async name => {
        RIG.view(name);
        await new Promise(r => setTimeout(r, 400)); // (a few of the game's own frames: the pilot's pose, the helmet cam)
        for (let i = 0; i < 20; i++) SW.gfx.render();
        return E.renderer.domElement.toDataURL('image/jpeg', 0.92);
      }, name);
      fs.writeFileSync(path.join(out, `${name}-${level}.jpg`), Buffer.from(picture.split(',')[1], 'base64'));
      if (words.includes('--time')) {
        const t = await page.call(() => RIG.time(0.7));
        console.log(`${name.padEnd(9)} whole ${t.frame}  graphics ${t.gpu}  processor ${t.cpu}`);
      } else console.log(name);
      if (words.includes('--passes')) console.log((await page.call(() => RIG.passes())).map(([k, ms]) => `  ${k} ${ms}`).join('\n'));
      if (words.includes('--fly')) {
        const moved = await page.call(() => {
          RIG.fly();
          return E.renderer.domElement.toDataURL('image/jpeg', 0.92);
        });
        fs.writeFileSync(path.join(out, `${name}-fly-${level}.jpg`), Buffer.from(moved.split(',')[1], 'base64'));
      }
    }
    const problems = [...page.errors, ...(await page.evaluate('[...new Set(PROBLEMS)]'))];
    if (problems.length) {
      bad = true;
      console.log('ERRORS:\n' + problems.join('\n\n'));
    }
  } finally {
    await browser.close();
    free();
  }
  if (bad) process.exitCode = 1;
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
