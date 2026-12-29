/* Packs a built editor folder (build-editor.mjs) into one page: every script and stylesheet inline, in the same order and each in its own tag.
   node level-editor/tools/pack-page.mjs <built folder> <output .html> */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const [dir, out] = process.argv.slice(2);
if (!dir || !out) throw new Error('usage: pack-page.mjs <built folder> <output .html>');
const read = f => fs.readFileSync(path.join(dir, f), 'utf8');
let packed = 0;
const inline = (file, code = read(file)) => {
  packed++;
  return `<script>/* ${file} */\n${code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')}\n</script>`;
};
/* world-files.js writes the worlds' script tags into the page while it loads, which one page can't do: take its list, put the worlds
   themselves in its place, and say that they are here. */
function worlds(file) {
  const SW = {};
  vm.runInNewContext(read(file), { SW, document: { write() {} } });
  const { list } = SW.worldFiles;
  const here = `SW.worldFiles = { list: ${JSON.stringify(list)}, ready: () => true, get: () => Promise.resolve(), stop() {} };`;
  return [inline(file, here), ...list.map(f => inline(f))].join('\n');
}

const page = read('index.html')
  .replace(/<script src="(?!https?:)([^"]+)"><\/script>/g, (_, f) => (f.endsWith('/world-files.js') ? worlds(f) : inline(f)))
  .replace(/<link rel="stylesheet" href="(?!https?:)([^"]+)">/g, (_, f) => `<style>/* ${f} */\n${read(f)}\n</style>`);
const left = page
  .replace(/<!--[\s\S]*?-->|<script>[\s\S]*?<\/script>/g, '')
  .match(/<(script|link rel="stylesheet")[^>]*"(src|level-editor)\/[^>]*>/g);
if (left) throw new Error('left out: ' + left.join(' '));
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, page);
console.log(`packed ${packed} scripts, ${(page.length / 1e6).toFixed(1)} MB`);
