/* The separate graphics settings (src/render/gfx-options.js) in pictures: the same moment of a flight with one setting changed at a time, so each can be
   compared with 00-as-the-level. On the ramp: shadows and the effects of light close by. In the air over the ridge: tree distance, field of view and
   the rest.
   Run: xvfb-run -a node graphics.cjs <game folder> <picture folder> <phone, low, high, ultra or max> [ramp or air] [only these settings, by name]
     (set up: PLAYTEST.md). Ultra and Max take a few seconds a picture; "air" and "ramp" can run side by side.
   It works through the page's own buttons (GRAPHICS in the pause menu) and prints what the page says after each change.
   What it can't show: 150% (the picture here is no larger than the screen), anti-aliasing below Ultra and brightness below Ultra, which are the browser's.
   Uses: playtest.cjs, look.cjs, @napi-rs/canvas. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { createCanvas, loadImage } = require('@napi-rs/canvas');
const { start } = require('./playtest.cjs'),
  { launch, freeFlight } = require('./look.cjs');
const WIDTH = 800,
  HEIGHT = 450;
// [setting, the button's words or true / false for a switch] and where it shows best
const CHANGES = {
  ramp: [
    ['shadows', 'Off'],
    ['shadows', 'Low'],
    ['shadows', 'High'],
    ['ao', false],
    ['film', false],
    ['aa', false],
    ['resolution', '50%']
  ],
  air: [
    ['trees', 'Near'],
    ['trees', 'Far'],
    ['glow', false],
    ['beams', false],
    ['brightness', 70],
    ['brightness', 130],
    ['fov', -15],
    ['fov', 20]
  ]
};

async function main() {
  const [root, out, level = 'phone', place = 'air', only] = process.argv.slice(2);
  const P = start({
    root,
    out,
    width: WIDTH,
    height: HEIGHT,
    gfx: level === 'phone' ? 'phone' : 'full',
    level: level === 'phone' ? null : level,
    saved: { glider: 'sport', windLevel: 2, gfxUltra: '1', ...(level !== 'phone' && { gfx: level }) }
  });
  if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
  await freeFlight(P);
  if (place === 'air') {
    console.log('Launch: ' + launch(P));
    P.down('Space'); // prone
    P.up('Space');
    P.run('S.pos.y += 60');
    P.tick(9);
  }
  const say = () => P.screenText('#gfxSet .gfxNow');
  // On the ramp the pictures are taken from beside the glider, with the ground under it in view (field of view: as the player sees it).
  const beside = place === 'ramp' && { at: [6, 0.4, 3], look: [0, -1, 0] };
  const shot = name => {
    P.tick(1.5); // paused: only the camera moves, to its new view, and what is built bit by bit catches up
    P.shot(name, beside);
    console.log(`${name}: ${say().replace(/\n/g, ' ')}`);
  };
  P.down('KeyP');
  P.up('KeyP');
  P.tick(0.2);
  await P.click('#btnGfx');
  shot(`${place}-00-as-the-level`);
  for (const [key, want] of CHANGES[place]) {
    if (only && !only.split(',').includes(key)) continue;
    if (!P.run(`SW.gfxOptions.offered('${key}')`)) continue;
    const choice = typeof want === 'string' && P.run(`SW.gfxOptions.choices('${key}').find(c => c[1] === '${want}')`);
    if (typeof want === 'string' && !choice) continue; // (not on this device)
    const value = choice ? choice[0] : want;
    P.run(`SW.gfxOptions.set('${key}', ${JSON.stringify(value)}); SW.gfxPage.sync()`);
    const name = `${place}-${key}-${String(want).replace('%', '')}`;
    shot(name);
    if (key === 'resolution') await fill(path.join(out, name + '.jpg'), value);
    P.run(`SW.gfxOptions.set('${key}', SW.gfxOptions.ofLevel('${key}')); SW.gfxPage.sync()`);
  }
}
// A picture drawn with a share of the pixels lies in the lower left corner here. The browser stretches it over the screen.
async function fill(file, share) {
  const from = await loadImage(fs.readFileSync(file)),
    cv = createCanvas(WIDTH, HEIGHT);
  cv.getContext('2d').drawImage(from, 0, HEIGHT * (1 - share), WIDTH * share, HEIGHT * share, 0, 0, WIDTH, HEIGHT);
  fs.writeFileSync(file, cv.toBuffer('image/jpeg', 90));
}
main().then(() => process.exit(0));
