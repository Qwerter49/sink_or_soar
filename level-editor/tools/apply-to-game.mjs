/* Puts saved edits into a copy of the game, without the editor: the step from edits to something players can fly.
   node level-editor/tools/apply-to-game.mjs <output folder> [edits.json ...]
   The output is this repo's game plus src/world/worlds/edits/ (the edit layer and one file for each site), listed at the end of the world
   files in src/world/world-files.js, so that computers and phones both load them with the worlds. Nothing from editor/ goes in.
   To put edits into the game for good, copy that folder and the changed world-files.js from the output into src/. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const editor = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
  game = path.resolve(editor, '..'),
  [target, ...edits] = process.argv.slice(2),
  out = path.resolve(target || '');
if (!target || (out + path.sep).startsWith(game + path.sep))
  throw new Error('usage: apply-to-game.mjs <output folder, outside the game> [edits.json ...]');

fs.mkdirSync(out, { recursive: true });
for (const part of ['index.html', 'src', 'arcade', 'LICENSE']) fs.cpSync(path.join(game, part), path.join(out, part), { recursive: true });
const folder = path.join(out, 'src/world/worlds/edits'),
  files = ['site-pieces.js', 'site-edits.js'];
fs.mkdirSync(folder, { recursive: true });
for (const f of files) fs.copyFileSync(path.join(editor, 'src/world', f), path.join(folder, f));
for (const file of edits) {
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (d.format !== 'sink-or-soar-site-edits' || !/^[a-z]+$/.test(d.site)) throw new Error('not an edits file: ' + file);
  const text = `/* Hand edits for ${d.site}, saved by the level editor. Do not edit by hand. */\nSW.siteEdits.data.${d.site} = ${JSON.stringify(d)};\n`;
  fs.writeFileSync(path.join(folder, d.site + '.js'), text);
  files.push(d.site + '.js');
}

const listFile = path.join(out, 'src/world/world-files.js'),
  list = fs.readFileSync(listFile, 'utf8'),
  end = /(const FILES = \[[^\]]*?)(\s*\]\.map\()/;
if (!end.test(list)) throw new Error('src/world/world-files.js: the list FILES was not found');
fs.writeFileSync(
  listFile,
  list.replace(end, (_, before, after) => before + files.map(f => `,\n    'edits/${f}'`).join('') + after)
);
console.log(`game with ${edits.length} edits file(s) in ${out}`);
