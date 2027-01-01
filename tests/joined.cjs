/* The game as it is published, with its files joined (tools/join-files.mjs, .github/workflows/pages.yml): every file is in there once and in the
   page's order, nothing is asked for from the repo's own list any more, and it loads and flies like the game from the repo (smoke, controls).
   Run: node tests/joined.cjs */
'use strict';
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawnSync } = require('child_process');
const root = path.join(__dirname, '..'),
  copy = fs.mkdtempSync(path.join(os.tmpdir(), 'joined-'));
let bad = 0;
function check(what, ok, got = '') {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${got === '' ? '' : `: ${got}`}`);
}
const node = (...args) =>
  spawnSync(process.execPath, args, { encoding: 'utf8', env: { ...process.env, NODE_PATH: path.join(root, 'node_modules') } });
const tags = html =>
  [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(?:script src|link rel="stylesheet" href)="(src\/[^"]+)"/g)].map(m => m[1]);
try {
  fs.cpSync(path.join(root, 'index.html'), path.join(copy, 'index.html'));
  fs.cpSync(path.join(root, 'src'), path.join(copy, 'src'), { recursive: true });
  const before = tags(fs.readFileSync(path.join(root, 'index.html'), 'utf8'));
  const made = node(path.join(root, 'tools/join-files.mjs'), copy);
  check('the files can be joined', made.status === 0, (made.stdout + made.stderr).trim());
  const after = tags(fs.readFileSync(path.join(copy, 'index.html'), 'utf8')),
    read = f => fs.readFileSync(path.join(copy, f), 'utf8'),
    parts = after.flatMap(f => (f.startsWith('src/joined/') ? [...read(f).matchAll(/^\/\* (src\/\S+) \*\/$/gm)].map(m => m[1]) : [f]));
  check('every file once, in the same order', parts.join() === before.join(), parts.length);
  check('the page asks for few files', after.length < 40, after.length);
  check('the first one still takes the saves along', parts[0] === 'src/app/move.js', parts[0]);
  for (const f of after.filter(f => f.endsWith('.css')))
    for (const [, to] of read(f).matchAll(/url\(['"]?([^'")]+)/g))
      if (!/^(data:|https?:|#)/.test(to) && !fs.existsSync(path.join(copy, path.dirname(f), to)))
        check(`a picture or font of ${f}`, false, to);
  for (const test of ['smoke', 'controls']) {
    const run = node(path.join(__dirname, `${test}.cjs`), copy);
    check(`${test} on the joined files`, run.status === 0, run.status ? (run.stdout + run.stderr).slice(-600) : '');
  }
} finally {
  fs.rmSync(copy, { recursive: true, force: true });
}
console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);
