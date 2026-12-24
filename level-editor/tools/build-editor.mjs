/* Makes the level editor's folder from a game folder: the game as it is, the edit layer, and the editor on top.
   The game folder itself is only read. node tools/build-editor.mjs <game folder> <output folder> */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { apply } from './apply-openings.mjs';
const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), [game, out] = process.argv.slice(2).map(p => path.resolve(p));
if (!game || !out || out.startsWith(game + path.sep) || game === out) throw new Error('usage: build-editor.mjs <game folder> <output folder outside it>');
fs.mkdirSync(out, { recursive: true });
for (const f of ['index.html', 'src']) fs.cpSync(path.join(game, f), path.join(out, f), { recursive: true });
apply(out);
for (const f of ['site-pieces.js', 'site-edits.js']) fs.copyFileSync(path.join(here, 'src/world', f), path.join(out, 'src/world', f));
fs.cpSync(path.join(here, 'editor'), path.join(out, 'editor'), { recursive: true });
let h = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
const put = (a, b, before) => { if (h.split(a).length !== 2) throw new Error('index.html: cannot find ' + a); h = h.replace(a, () => (before ? b + a : a + b)); };
if (!h.includes('src/world/site-edits.js')) put('<script src="src/render/gfx.js"></script>', '<script src="src/world/site-pieces.js"></script>\n<script src="src/world/site-edits.js"></script>\n', true);
put('<script src="src/render/gfx.js"></script>', '<script src="editor/pre.js"></script>\n', true);
put('<script src="src/app/main-loop.js"></script>', '\n<script src="editor/editor.js"></script>');
put('<link rel="stylesheet" href="src/ui/styles.css">', '\n<link rel="stylesheet" href="editor/editor.css">');
h = h.replace(/<title>[^<]*<\/title>/, '<title>Sink or Soar editor</title>').replace(/<meta name="claude:search" content="[^"]*">/, '<meta name="claude:search" content="A level editor for a 3D hang gliding game, for a computer with a mouse. Shape the ground, cut or plant forest, move, swap or hide buildings, place ready-made pieces such as ramps, foothills and fields, draw roads and fences, set turnpoints and lift, find map problems, then test fly the result. A 3D view with tool panels at the sides.">');
fs.writeFileSync(path.join(out, 'index.html'), h); console.log('editor built in', out);
