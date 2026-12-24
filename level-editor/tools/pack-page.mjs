/* Packs a built editor folder into one page: every script and stylesheet inline, in the same order and each in its own tag, so it runs the same.
   node tools/pack-page.mjs <editor folder> <output index.html> */
import fs from 'node:fs'; import path from 'node:path';
const [dir, out] = process.argv.slice(2); let n = 0, h = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
h = h.replace(/<script src="(?!https?:)([^"]+)"><\/script>/g, (m, f) => { n++; const s = fs.readFileSync(path.join(dir, f), 'utf8').replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--'); return `<script>/* ${f} */\n${s}\n</script>`; })
  .replace(/<link rel="stylesheet" href="(?!https?:)([^"]+)">/g, (m, f) => { n++; return `<style>/* ${f} */\n${fs.readFileSync(path.join(dir, f), 'utf8')}\n</style>`; });
if (/(src|href)="(src|editor)\//.test(h.replace(/<script>[\s\S]*?<\/script>/g, ''))) throw new Error('something was left out');
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, h); console.log('packed', n, 'files,', (h.length / 1e6).toFixed(1), 'MB');
