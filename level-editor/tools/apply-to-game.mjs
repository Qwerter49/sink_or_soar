/* Puts the edit layer and saved edits into a game folder, without the editor. This is the merge step: run it on a copy or a branch.
   node tools/apply-to-game.mjs <game folder> <output folder> [edits.json ...]
   The output holds the game, three small openings, site-pieces.js, site-edits.js and src/world/edits/<site>.js. Nothing from editor/ goes in. */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { apply } from './apply-openings.mjs';
const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), [a, b, ...files] = process.argv.slice(2), game = path.resolve(a || ''), out = path.resolve(b || '');
if (!a || !b || out.startsWith(game + path.sep) || game === out) throw new Error('usage: apply-to-game.mjs <game folder> <output folder outside it> [edits.json ...]');
fs.mkdirSync(out, { recursive: true }); fs.cpSync(game, out, { recursive: true, filter: f => !/(^|\/)(\.git|node_modules)(\/|$)/.test(path.relative(game, f)) });
apply(out); for (const f of ['site-pieces.js', 'site-edits.js']) fs.copyFileSync(path.join(here, 'src/world', f), path.join(out, 'src/world', f));
fs.mkdirSync(path.join(out, 'src/world/edits'), { recursive: true }); let tags = '<script src="src/world/site-pieces.js"></script>\n<script src="src/world/site-edits.js"></script>\n';
for (const f of files) { const d = JSON.parse(fs.readFileSync(f, 'utf8')); if (d.format !== 'sink-or-soar-site-edits' || !/^[a-z]+$/.test(d.site)) throw new Error('not an edits file: ' + f); fs.writeFileSync(path.join(out, 'src/world/edits', d.site + '.js'), `/* Hand edits for ${d.site}, saved by the level editor. Do not edit by hand. */\nSW.siteEdits.data.${d.site} = ${JSON.stringify(d)};\n`); tags += `<script src="src/world/edits/${d.site}.js"></script>\n`; }
const p = path.join(out, 'index.html'), h = fs.readFileSync(p, 'utf8'), at = '<script src="src/render/gfx.js"></script>'; if (h.split(at).length !== 2 || h.includes('site-edits.js')) throw new Error('index.html: no single place for the edit layer');
fs.writeFileSync(p, h.replace(at, () => tags + at)); console.log('game with the edit layer in', out, files.length ? 'with ' + files.length + ' edits file(s)' : 'without edits');
