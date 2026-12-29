/* Guard: fails if the game (what players get) carries any part of the level editor.
   node level-editor/tools/check-no-editor.mjs [game folder, default: this repo]
   Used by: tests/editor.cjs. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')),
  SKIP = ['.git', 'node_modules', 'level-editor'],
  SIGNS = /SOS_EDITOR|editorNeeds|editor\/(editor|pre|needs|own-saves|no-ultra)\.js/,
  bad = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP.includes(e.name)) walk(p);
    } else if (/\.(html|js)$/.test(e.name) && SIGNS.test(fs.readFileSync(p, 'utf8'))) bad.push(path.relative(root, p));
  }
})(root);
if (bad.length) {
  console.error('The level editor is named in the game:\n' + bad.join('\n'));
  process.exit(1);
}
console.log('clean: no editor in the game');
