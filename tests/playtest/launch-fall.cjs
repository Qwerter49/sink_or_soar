/* Launches that go wrong, as strips of small pictures: one strip for each outcome (docs/LAUNCH-OUTCOMES.md, section 6), the time written on every
   picture. The outcome is played with SW.launchTrouble.rehearse(kind, side, size) (src/sim/launch-trouble.js).
   Run: xvfb-run -a node launch-fall.cjs <game folder> <picture folder> [kinds=W3,N2] [view=game,front,side,near] [world=lookout] [glider=falcon]
          [side=1] [size=0.7] [times=0,0.3,0.6,...] [px=400x260] [help=-1..1] [browser=1]
     view   game: what the player sees;  front: from out in front of the launch, fixed;  side: from beside the launch, fixed;  near: the pilot
     help   what the pilot does about it, as rehearse() takes it. Left out: N1, N2 and W1 are saved, the others are not
   Uses: playtest.cjs. */
'use strict';
const path = require('path'),
  { createCanvas, loadImage } = require('@napi-rs/canvas'),
  fs = require('fs'),
  { start } = require('./playtest.cjs');

const [root, out, ...words] = process.argv.slice(2),
  opt = Object.assign(
    { kinds: 'N1,N2,N3,N4,W1,W2,W3,W4,trip,dive', view: 'game,front', world: 'lookout', glider: 'falcon', side: '1', size: '0.7', times: '', px: '400x260', help: '', browser: '' }, // prettier-ignore
    Object.fromEntries(words.map(w => w.split('=')))
  );
const [W, H] = opt.px.split('x').map(Number);
const TIMES = opt.times ? opt.times.split(',').map(Number) : [0.1, 0.4, 0.7, 1.0, 1.3, 1.7, 2.1, 2.6, 3.4];

if (opt.browser) return void inBrowser().catch(e => (console.error(e), process.exit(1)));

/* The sites that are downloaded (the Point of the Mountain) only run in a real browser (browser.cjs): browser=1. View: game only. */
function play(kind, side, size, help, times) {
  if (!E.world) E.loadWorld(store.get('world'));
  P.run("S.trouble = null; mode = 'free'; E.setMode('free'); menu.hidden = true; result.hidden = true; beginCountdown();");
  P.tick(2.5);
  P.run(`SW.launchTrouble.rehearse('${kind}', ${side}, ${size}${help === '' ? '' : ', ' + +help})`);
  const shots = [];
  let t = 0;
  for (const to of times) {
    P.tick(to - t);
    t = to;
    const T = P.run('S.trouble && { kind: S.trouble.kind, phase: S.trouble.phase }') || { kind: 'over', phase: '' };
    shots.push([
      P.shot({ width: innerWidth, height: innerHeight, quality: 0.85 }),
      `${to.toFixed(1)} s  ${T.kind} ${T.phase}  ${P.run('state')}`
    ]);
  }
  P.tick(3);
  return shots;
}
async function inBrowser() {
  const { open } = require('./browser.cjs'),
    browser = await open({ root: path.resolve(root), width: W, height: H });
  try {
    const page = await browser.load({ seed: 1, gfx: 'phone', saved: { glider: opt.glider, world: opt.world, windLevel: 1, mode: 'free' } });
    for (const kind of opt.kinds.split(',')) {
      const shots = await page.call(play, kind, +opt.side, +opt.size, opt.help, TIMES);
      await sheet(
        shots.map(([picture, label]) => [Buffer.from(picture.split(',')[1], 'base64'), label]),
        kind,
        'game'
      );
    }
    if (page.errors.length) console.log('errors in the page:\n' + page.errors.join('\n'));
    await page.close();
  } finally {
    await browser.close();
  }
}
// One sheet of pictures ([file or picture, what is written on it]), saved as <site>-<kind>-<view>.jpg
async function sheet(files, kind, view) {
  const cols = Math.min(files.length, 5),
    rows = Math.ceil(files.length / cols),
    cv = createCanvas(cols * W, rows * H),
    c = cv.getContext('2d');
  for (let i = 0; i < files.length; i++) {
    const x = (i % cols) * W,
      y = Math.floor(i / cols) * H;
    c.drawImage(await loadImage(files[i][0]), x, y, W, H);
    if (typeof files[i][0] === 'string') fs.unlinkSync(files[i][0]);
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.fillRect(x, y, W, 18);
    c.fillStyle = '#fff';
    c.font = '13px sans-serif';
    c.fillText(files[i][1], x + 5, y + 13);
  }
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, `${opt.world}-${kind}-${view}${opt.help === '' ? '' : +opt.help < 0 ? '-lost' : '-saved'}.jpg`);
  fs.writeFileSync(file, cv.toBuffer('image/jpeg', 85));
  console.log(file);
}

const P = start({ root, out, width: W, height: H, saved: { glider: opt.glider, windLevel: 1, world: opt.world } });
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
P.tick(0.5);
P.run("menuPage('home')");

const VIEWS = {
  game: () => undefined,
  near: () => ({ at: [-opt.side * 3.5, 0.3, 6.5], look: [0, -1.1, 0], fov: 40 }), // (goes with the glider: for the pilot)
  front: home => ({ world: true, at: [home.x + home.hx * 30 + home.hz * 12, home.y + 6, home.z + home.hz * 30 - home.hx * 12], look: [home.x + home.hx * 4, home.y - 6, home.z + home.hz * 4], fov: 62 }), // prettier-ignore
  side: home => ({ world: true, at: [home.x - home.hz * 14 + home.hx * 2, home.y + 2, home.z + home.hx * 14 + home.hz * 2], look: [home.x + home.hx * 2, home.y - 2, home.z + home.hz * 2], fov: 60 }) // prettier-ignore
};

async function strip(kind, view) {
  P.run(
    `S.trouble = null; store.set('windLevel', '1'); applyGlider('${opt.glider}'); mode = 'free'; E.setMode('free'); menu.hidden = true; result.hidden = true; beginCountdown();`
  );
  P.tick(2.5);
  const home = P.run('({ x: S.pos.x, y: S.pos.y, z: S.pos.z, hx: S.heading.x, hz: S.heading.z })');
  P.run(`SW.launchTrouble.rehearse('${kind}', ${+opt.side}, ${+opt.size}${opt.help === '' ? '' : ', ' + +opt.help})`);
  const files = [];
  let t = 0;
  for (const to of TIMES) {
    P.tick(to - t);
    t = to;
    const T = P.run('S.trouble && { kind: S.trouble.kind, phase: S.trouble.phase }') || { kind: 'over', phase: '' };
    files.push([P.shot(`${kind}-${view}-${to}`, VIEWS[view](home)), `${to.toFixed(1)} s  ${T.kind} ${T.phase}  ${P.run('state')}`]);
  }
  await sheet(files, kind, view);
  P.tick(3);
}

(async () => {
  for (const kind of opt.kinds.split(',')) for (const view of opt.view.split(',')) await strip(kind, view);
})();
