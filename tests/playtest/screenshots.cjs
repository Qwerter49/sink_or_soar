/* Takes the pictures of the game that the README (docs/screenshots/) and the menu (src/ui/pictures/) show, so they can be made again after the
   game's look changes: on Ultra graphics, in a hidden browser (browser.cjs). The moments are in scenes.js.
   Run: node tests/playtest/screenshots.cjs <picture folder> [scene ...] [--level ultra|max] [--seed n]      (no scene = all of them)
   Then look at every picture before using it. The two thermal scenes save a few to choose from (thermal-lookout-1.jpg, -2 ...); --seed flies
   another day. A scene takes about half a minute; two run side by side.
   Uses: browser.cjs, scenes.js, look.cjs (launch, menus and keys; loaded into the page). */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { open } = require('./browser.cjs');
const WIDTH = 1600 * 1.6, // px the page draws: 1.6 times the usual picture, scaled down after. Higher is smoother and slower
  HEIGHT = 900 * 1.6,
  AT_ONCE = +process.env.AT_ONCE || 2; // scenes side by side
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
// look.cjs is a Node module: in the page it gets a stand-in for require, and only its helpers are used.
const PAGE_SCRIPTS = `window.FLYING = ((require, module) => { ${read('look.cjs')}
return module.exports; })(() => ({}), {});
${read('scenes.js')}`;

async function main() {
  const words = process.argv.slice(2),
    option = name => {
      const i = words.indexOf('--' + name);
      return i < 0 ? undefined : words.splice(i, 2)[1];
    };
  const level = option('level') || 'ultra',
    seed = option('seed'),
    [out, ...wanted] = words;
  if (!out) throw new Error('Say where the pictures go: node screenshots.cjs <picture folder> [scene ...]');
  fs.mkdirSync(out, { recursive: true });
  // the scenes' names and options, read without a page
  const list = new Function('window', 'FLYING', 'THREE', read('scenes.js') + ';return window.SCENES')({}, {}, {}),
    left = wanted.length ? wanted : list.names,
    browser = await open({ root: path.join(__dirname, '../..'), width: WIDTH, height: HEIGHT });
  async function lane() {
    while (left.length) {
      const name = left.shift(),
        options = list.options(name),
        page = await browser.load({ ...options, seed: +(seed || options.seed), saved: { ...options.saved, gfx: level } });
      try {
        await page.evaluate(PAGE_SCRIPTS + '\n;1');
        for (const { name: file, picture } of await page.call(name => SCENES.play(name), name)) {
          const data = Buffer.from(picture.split(',')[1], 'base64');
          fs.writeFileSync(path.join(out, file + '.jpg'), data);
          console.log(`${file}.jpg  ${Math.round(data.length / 1024)} KB`);
        }
        if (page.errors.length) console.log(`${name}: errors in the page:\n${page.errors.join('\n')}`);
      } catch (e) {
        console.log(`${name}: ${e.message}`);
        process.exitCode = 1;
      }
      await page.close();
    }
  }
  try {
    await Promise.all(Array.from({ length: AT_ONCE }, lane));
  } finally {
    await browser.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
