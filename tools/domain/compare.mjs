/* Checks that an address serves exactly the files of a folder, and that its special cases work: the page without its slash, the answer for
   players coming from the old address, a file that isn't there.
   Run: node tools/domain/compare.mjs <folder with the published files> <address>, such as _site https://sinkorsoar.com
   Uses: nothing. Used by: by hand, after a change to how the site is published (README.md beside this file). */
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const [folder, address] = process.argv.slice(2);
if (!folder || !address) {
  console.error('node tools/domain/compare.mjs <folder> <address>');
  process.exit(1);
}
const base = address.replace(/\/$/, ''),
  AT_ONCE = 24,
  bad = [];

const files = (await readdir(folder, { recursive: true, withFileTypes: true }))
  .filter(f => f.isFile() && f.name !== '_headers')
  .map(f => relative(folder, join(f.parentPath, f.name)).split(sep).join('/'));

async function same(file) {
  for (let left = 2; ; left--)
    try {
      const answer = await fetch(`${base}/${file}?compare=${Date.now()}`);
      const got = Buffer.from(await answer.arrayBuffer());
      if (answer.status !== 200) return bad.push(`${file}: ${answer.status}`);
      if (!got.equals(await readFile(join(folder, file)))) bad.push(`${file}: another content, ${got.length} bytes`);
      return;
    } catch (e) {
      if (!left) return bad.push(`${file}: ${e.message}`);
    }
}
const queue = [...files];
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    while (queue.length) await same(queue.pop());
  })
);

const expect = async (what, path, options, test) => {
  const answer = await fetch(base + path, options);
  if (!(await test(answer))) bad.push(`${what} (${path}): ${answer.status} ${JSON.stringify(Object.fromEntries(answer.headers))}`);
};
const to = (answer, path) => [301, 307, 308].includes(answer.status) && new URL(answer.headers.get('location'), base).pathname === path;
await expect('the DEV page without its slash', '/dev', { redirect: 'manual' }, a => to(a, '/dev/'));
await expect('a file that is not there', '/src/not-there.js', {}, a => a.status === 404);
await expect('the page is asked for every time', '/', {}, a => /max-age=0|max-age=600|no-cache/.test(a.headers.get('cache-control')));
await expect('the old address may ask', '/move.json', {}, async a => {
  const open = await a.json();
  return open.main === true && /^(\*|https:\/\/qwerter49\.github\.io)$/.test(a.headers.get('access-control-allow-origin'));
});

console.log(bad.length ? bad.slice(0, 30).join('\n') : `all ${files.length} files the same at ${base}`);
if (bad.length) console.log(`${bad.length} differences`);
process.exit(bad.length ? 1 : 0);
