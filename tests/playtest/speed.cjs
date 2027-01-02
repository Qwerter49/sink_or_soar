/* Pictures of the speed races of the Dolomites (src/world/worlds/dolomites-races.js) in a hidden browser (browser.cjs): on the start, then 60 m before each gate asked
   for, flown by the pilot of tests/speed-pilot.js, with the flight's own screen over the picture.
   Run: node tests/playtest/speed.cjs <picture folder> saslong|notch [gate ...] [--level ultra|max|high|low] [--size 1280x720] [--phone] [--cam helmet]
   Uses: browser.cjs, ../speed-pilot.js. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { open } = require('./browser.cjs');

// In the page: fly to d m before gate n (0: stand on the start), then the picture. Returns it with what the screen says
function look(n, d, cam, width, height) {
  if (!globalThis.flown) {
    globalThis.flown = true;
    SPEEDER.start('t3');
    if (cam === 'helmet') toggleCam();
  }
  if (n) SPEEDER.fly(() => nextGate >= n - 1 && S.pos.distanceTo(E.gates[n - 1].pos) < d);
  snapCamera();
  P.tick(0.05);
  const words = ['gateC', 'score', 'timeL', 'comboLab', 'comboPts'].map(id => $(id).textContent).join(' | ');
  return {
    picture: P.shot({ width, height, quality: 0.9 }),
    words: `${state} ${crashCause} ${Math.round(S.v)} m/s, ${Math.round(S.agl)} m up: ${words}`
  };
}

async function main() {
  const words = process.argv.slice(2),
    option = (name, otherwise) => {
      const i = words.indexOf('--' + name);
      return i < 0 ? otherwise : words.splice(i, 2)[1];
    },
    level = option('level', 'high'),
    cam = option('cam', 'chase'),
    phone = words.includes('--phone') && !!words.splice(words.indexOf('--phone'), 1),
    [width, height] = option('size', phone ? '844x390' : '1280x720')
      .split('x')
      .map(Number),
    [out, site, ...gates] = words;
  fs.mkdirSync(out, { recursive: true });
  const browser = await open({ root: path.join(__dirname, '../..'), width, height });
  try {
    const page = await browser.load({
      seed: 1,
      gfx: phone ? 'phone' : 'full',
      saved: { ...(phone ? {} : { gfx: level, gfxUltra: 1 }), world: site, mode: 'race', glider: 't3' }
    });
    await page.evaluate(fs.readFileSync(path.join(__dirname, '../speed-pilot.js'), 'utf8') + ';1');
    await page.call(site => void (E.world || E.loadWorld(site)), site);
    for (const n of gates.length ? gates.map(Number) : [0, 1, 5, 10, 15, 20]) {
      const t = Date.now(),
        r = await page.call(look, n, 60, cam, width, height);
      fs.writeFileSync(path.join(out, `${site}-${String(n).padStart(2, '0')}.jpg`), Buffer.from(r.picture.split(',')[1], 'base64'));
      console.log(`${site} ${n}: ${r.words} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
    }
    if (page.errors.length) {
      console.log('errors in the page:\n' + page.errors.join('\n'));
      process.exitCode = 1;
    }
    await page.close();
  } finally {
    await browser.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
