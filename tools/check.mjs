// Syntax-check every script in the repo with `node --check`, and the marks of the big files (tools/file-marks.cjs). Run: node tools/check.mjs
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import fileMarks from './file-marks.cjs';

const skip = new Set(['node_modules', '.git']);
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.js') || p.endsWith('.mjs')) files.push(p);
  }
})(process.argv[2] || '.');

let failed = 0;
for (const f of files) {
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (e) {
    failed++;
    console.error(`FAIL ${f}\n${e.stderr}`);
  }
}
console.log(`${files.length - failed}/${files.length} scripts OK`);
// (a player's device would go on using its copy of a file whose mark is old: src/util/kept-files.js)
const old = fileMarks.outOfDate();
if (old.length) console.error(`FAIL run \`npm run site-cards\`: ${old.join(', ')}`);
process.exit(failed || old.length ? 1 : 0);
