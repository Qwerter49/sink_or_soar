/* The marks of the files that stay on a player's device through an update (src/util/kept-files.js): every world file, the mountain photos and
   houses, and the music. Used by tools/make-site-cards.cjs, which writes them, and tools/check.mjs, which fails when one is out of date.
   To add a file: a line in EXTRA (and load it with SW.keptFile), then `npm run site-cards`. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const root = path.join(__dirname, '..'),
  CARDS = 'src/world/worlds/site-cards.js',
  WORLDS = 'src/world/worlds/',
  MUSIC = 'src/audio/music/';
const EXTRA = [
  ...['jungfrau-photo-all.webp', 'jungfrau-photo-fly.webp', 'jungfrau-houses-data.js'].map(f => WORLDS + f),
  ...['menu', 'walk', 'shop', 'air', ...['menu', 'walk', 'shop', 'air', 'race', 'landing'].map(k => 'second/' + k), ...['menu', 'walk', 'air', 'race', 'landing'].map(k => 'lime/' + k)].map(f => `${MUSIC}${f}.mp3`).filter(f => fs.existsSync(path.join(root, f))),
  // the uploaded songs, whichever there are (tools/add-music.mjs)
  ...(fs.existsSync(path.join(root, MUSIC, 'new')) ? fs.readdirSync(path.join(root, MUSIC, 'new')) : []).filter(f => f.endsWith('.mp3')).sort().map(f => MUSIC + 'new/' + f)
];

// The game's own function, so that both sides work it out the same way
const page = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/util/kept-files.js'), 'utf8'), page);
const { fileMark } = page.window.SW;

// A file as it is downloaded: a copy of a script checked out on Windows has longer line ends
function published(file) {
  const bytes = fs.readFileSync(path.join(root, file));
  return file.endsWith('.js') && bytes.includes(13) ? Buffer.from(bytes.toString('latin1').replace(/\r\n/g, '\n'), 'latin1') : bytes;
}
const markOf = file => fileMark(published(file));
const marks = worldFiles => Object.fromEntries([...new Set([...worldFiles, ...EXTRA])].map(f => [f, markOf(f)]));

// What is wrong with the marks in site-cards.js, one line each
function outOfDate() {
  const text = fs.readFileSync(path.join(root, CARDS), 'utf8'),
    [, written] = text.match(/SW\.fileMarks = (\{[^}]*\});/) || [];
  if (!written) return [`${CARDS} has no marks`];
  return Object.entries(JSON.parse(written))
    .filter(([f, mark]) => !fs.existsSync(path.join(root, f)) || markOf(f) !== mark)
    .map(([f]) => `${f} changed`);
}
module.exports = { marks, published, outOfDate };
