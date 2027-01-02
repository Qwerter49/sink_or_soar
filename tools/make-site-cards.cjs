/* Writes src/world/worlds/site-cards.js: what the phone menu needs to know about Lookout, Henson's Gap and the training hills before their maps are loaded
   (names, texts, launch point and cross-country courses), the size of each world file, for the loading screen's progress, and the marks of the files
   that stay on a player's device through an update (tools/file-marks.cjs).
   Run it after changing a site's texts or courses, or any world file:  node tools/make-site-cards.cjs   (needs `npm install` first)
   tests/phone-menu.cjs fails when the file no longer matches the real sites.
   Uses: tests/harness.cjs (loads the real sites in Node). */
'use strict';
const fs = require('fs'),
  path = require('path');
const { marks, published } = require('./file-marks.cjs');
const root = path.join(__dirname, '..');

/* The cards, read from the loaded sites. H: the page from tests/harness.cjs. */
function makeCards(H) {
  const metres = v => Math.round(v * 10) / 10;
  const point = p => ({ x: metres(p.x), z: metres(p.z), r: p.r, name: p.name });
  const cards = {};
  for (const key of [
    'lookout',
    'hensons',
    'hills',
    'paradise',
    'niederhorn',
    'murren',
    'schilthorn',
    'mannlichen',
    'rio',
    'moab',
    'wilson',
    'rodella',
    'cortina',
    'saslong',
    'notch',
    'lauberhorn',
    'inferno',
    'penon',
    'torre',
    ...H.run('Object.keys(SW.worlds).filter(k => SW.worlds[k].made)') // (made by the map maker: docs/MAP-MAKER.md)
  ]) {
    const w = H.run(`SW.worlds.${key}`);
    if (!w) continue; // (a site behind a switch that is off on this page)
    const { name, sub, tag, blurb, credit, only, feature, made, steadyWind, towOnly, gliders, cloudBase } = w,
      race = H.run('SW.race.on && SW.race.CARD') === w.race ? undefined : w.race; // (Lookout's own race: run-state.js puts it on the card, where it is on)
    H.run('wind.level = 2'); // the launch point moves a few metres with the wind; Medium is the middle
    const card = (cards[key] = {
      key,
      name,
      sub,
      tag,
      blurb,
      credit,
      only,
      feature,
      made,
      steadyWind, // (src/sim/wind.js: the menu offers no other)
      towOnly,
      gliders,
      cloudBase,
      race,
      start: { x: metres(w.start.x), z: metres(w.start.z) },
      xcTasks: {}
    });
    for (const [k, t] of Object.entries(w.xcTasks || {})) card.xcTasks[k] = { ...t, tps: t.tps.map(point), goal: point(t.goal) };
  }
  return JSON.parse(JSON.stringify(cards)); // (drops what is undefined, as the file does)
}
const fileSizes = H => Object.fromEntries(H.run('SW.worldFiles.list').map(f => [f, published(f).length]));

const HEADER = `/* Made by tools/make-site-cards.cjs: do not edit by hand, run it again instead.
   On phones the menu works before any map is loaded (src/world/world-files.js). Until then these cards stand in for the sites: what the
   menu shows (names, texts, courses with their turnpoints in metres), nothing that can be flown. The real sites (lookout.js, hensons.js, hills.js)
   take their place in SW.worlds when they load. SW.worldFileSizes: bytes of each world file, for the loading screen's progress.
   SW.fileMarks: what each big file holds, in short, so that an update downloads only the ones that changed (src/util/kept-files.js).
   Uses: util/util.js. Used by: world/world-files.js, ui/menus.js, modes/comp.js, modes/xc.js, ui/scoreboard-ui.js, app/run-state.js. */
`;
module.exports = { makeCards, fileSizes };
// The last lines of the file: a site behind a switch has a card only where the switch is on.
const SWITCHED = `// A site behind a switch (its feature: SW.FEAT, src/util/util.js) is on the menu only where that switch is on.
for (const [key, site] of Object.entries(SW.worlds)) if (site.feature && !(SW.FEAT || {})[site.feature]) delete SW.worlds[key];`;

if (require.main === module) {
  global.SW_FEATURES = {
    florida: true,
    jungfrau: true,
    rio: true,
    moab: true,
    dolomites: true,
    speedRaces: true,
    valle: true,
    pointmtn: true
  }; // the sites behind a DEV switch get their card too (docs/DEV-ONLY.md)
  const H = require('../tests/harness.cjs')();
  if (H.errors.length) throw new Error(H.errors.join('\n'));
  const file = path.join(root, 'src/world/worlds/site-cards.js');
  // One line for each task, so that a change to one shows as one line.
  const lines = o =>
      `{\n${Object.entries(o)
        .map(([k, v]) => `    ${JSON.stringify(k)}: ${k === 'xcTasks' ? tasks(v) : JSON.stringify(v)}`)
        .join(',\n')}\n  }`,
    tasks = o =>
      `{\n${Object.entries(o)
        .map(([k, v]) => `      ${JSON.stringify(k)}: ${JSON.stringify(v)}`)
        .join(',\n')}\n    }`,
    cards = Object.entries(makeCards(H)).map(([k, card]) => `  ${k}: ${lines(card)}`);
  fs.writeFileSync(
    file,
    `${HEADER}'use strict';\nSW.worldFileSizes = ${JSON.stringify(fileSizes(H), null, 2)};\nSW.fileMarks = ${JSON.stringify(marks(H.run('SW.worldFiles.list')), null, 2)};\nObject.assign(SW.worlds, {\n${cards.join(',\n')}\n});\n${SWITCHED}\n`
  );
  console.log(`${path.relative(root, file)}: ${fs.statSync(file).size} bytes`);
}
