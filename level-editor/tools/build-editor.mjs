/* Makes a copy of the game with the level editor in it, for sharing (pack-page.mjs turns it into one page). To use the editor on this
   computer no copy is needed: open level-editor/ from the web server (README.md).
   The game folder is only read. node level-editor/tools/build-editor.mjs <output folder> [game folder, default: this repo]
   Used by: tests/editor.cjs. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { editorPage } from '../editor/page.mjs';

const editor = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
  out = path.resolve(process.argv[2] || ''),
  game = path.resolve(process.argv[3] || path.join(editor, '..'));
if (!process.argv[2] || (out + path.sep).startsWith(game + path.sep))
  throw new Error('usage: build-editor.mjs <output folder, outside the game> [game folder]');

fs.mkdirSync(out, { recursive: true });
fs.cpSync(path.join(game, 'src'), path.join(out, 'src'), { recursive: true });
for (const part of ['src', 'editor']) fs.cpSync(path.join(editor, part), path.join(out, 'level-editor', part), { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), editorPage(fs.readFileSync(path.join(game, 'index.html'), 'utf8')));
console.log('editor built in', out);
