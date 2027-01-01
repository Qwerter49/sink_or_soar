/* Runs the tests, several at a time, and prints one line for each. Only a test that fails has its output shown. docs/TESTING.md says when to run what.
     npm test                        the quick set and the tests of what you changed (against origin/dev, with what is not committed yet)
     npm test -- roll stalls         these tests, by file name; what follows -- again goes to the test: npm test -- career -- energy
     npm run test:quick              the quick set only
     npm run test:all                everything that runs in Node, as on GitHub (add -- --slow for what sets.json leaves out of it)
     npm run test:browser            the tests that need a real browser (Playwright)
   More: --since=<commit> compares with another commit; --list shows what would run; --jobs=<n> how many at a time; --shard=2/6 the second of
   six shares of the work, as .github/workflows/check.yml asks for; --log=<folder> where the full output goes.
   npm run test:map works out again which test runs which file (tests/map.json, half an hour): every month or so, and after large changes.
   Every tests/*.cjs is a test and runs on GitHub by itself: nothing has to be listed. tests/sets.json holds the exceptions and the times. */
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SETS = JSON.parse(readFileSync(join(ROOT, 'tests/sets.json'), 'utf8'));
const argv = process.argv.slice(2),
  cut = argv.indexOf('--'),
  extra = cut < 0 ? [] : argv.slice(cut + 1),
  args = cut < 0 ? argv : argv.slice(0, cut),
  names = args.filter(a => !a.startsWith('--')),
  has = flag => args.includes('--' + flag),
  value = flag => args.find(a => a.startsWith(`--${flag}=`))?.slice(flag.length + 3);

/* ---------- The tests there are ---------- */
const tests = { check: ['tools/check.mjs'], editor: ['level-editor/tests/editor.cjs'] };
for (const file of readdirSync(join(ROOT, 'tests')))
  if (file.endsWith('.cjs') && !SETS.helpers.includes(file)) {
    const name = file.slice(0, -4),
      parts = join(ROOT, 'tests', name); // (a folder of the same name holds its parts, and each is a test of its own: easy-soaring/keys)
    if (!existsSync(parts)) tests[name] = ['tests/' + file];
    else
      for (const part of readdirSync(parts).map(f => f.slice(0, -4)))
        for (const glider of ['falcon', 'rx']) tests[`${name}/${part}-${glider}`] = ['tests/' + file, part, glider];
  }
const seconds = name => SETS.seconds[name] ?? 20;
const everyPush = Object.keys(tests).filter(name => !(name in SETS.slow) && !SETS.browser.includes(name));

/* ---------- The tests of a change ----------
   A rule in sets.json comes first. Otherwise tests/map.json says which tests run code of that file that a page just loading doesn't run.
   A script that is in neither (new, or data that every flight needs) means everything. */
function changed() {
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  const from = git('merge-base', value('since') || 'origin/dev', 'HEAD')[0];
  return [...new Set([...git('diff', '--name-only', from), ...git('ls-files', '--others', '--exclude-standard')])];
}
function forChange() {
  const mapFile = join(ROOT, 'tests/map.json'),
    map = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, 'utf8')) : {},
    picked = new Set(SETS.quick);
  for (const file of changed()) {
    const own = file.match(/^tests\/([\w-]+)(?:\.cjs|\/\w+\.cjs)$/)?.[1],
      rule = SETS.rules.find(([pattern]) => new RegExp(pattern).test(file));
    let wanted = own && (tests[own] || existsSync(join(ROOT, 'tests', own + '.cjs'))) ? [own] : rule ? rule[1] : map[file] || ['all'];
    if (wanted.includes('all')) wanted = everyPush;
    console.log(`${file}: ${wanted.length} tests`);
    for (const name of wanted) if (own || !(name in SETS.slow)) picked.add(name);
  }
  const minutes = Math.round([...picked].reduce((sum, name) => sum + seconds(name), 0) / 60);
  if (minutes <= 15 || has('list')) return [...picked];
  console.log(
    `\nThis change reaches ${picked.size} tests, some ${minutes} minutes of work. Only the quick set runs here: push to your own branch`
  );
  console.log(
    `(claude/...) and GitHub runs everything in about 4 minutes. To run them here all the same: npm test -- <names>, or npm run test:all\n`
  );
  return SETS.quick;
}

/* ---------- What to run ---------- */
let list;
if (names.length) list = names;
else if (has('all') || has('map')) list = has('slow') ? Object.keys(tests).filter(name => !SETS.browser.includes(name)) : everyPush;
else if (has('browser')) list = SETS.browser;
else list = has('quick') ? SETS.quick : forChange();
// (easy-soaring means all its parts)
list = list.flatMap(name => {
  const parts = Object.keys(tests).filter(t => t.startsWith(name + '/'));
  return parts.length ? parts : [name];
});
const unknown = list.filter(name => !tests[name]);
if (unknown.length) {
  console.error(`No such test: ${unknown.join(', ')}`);
  process.exit(2);
}
list = [...new Set(list)].sort((a, b) => seconds(b) - seconds(a) || (a < b ? -1 : 1));
const shard = value('shard');
if (shard) {
  // The longest first, each to the share with the least to do so far.
  const [mine, of] = shard.split('/').map(Number),
    shares = Array.from({ length: of }, () => ({ time: 0, names: [] }));
  for (const name of list) {
    const share = shares.reduce((a, b) => (b.time < a.time ? b : a));
    share.time += seconds(name);
    share.names.push(name);
  }
  list = shares[mine - 1].names;
}
if (has('list')) {
  console.log(list.join('\n'));
  process.exit(0);
}

/* ---------- Run them ---------- */
const logs = value('log') || join(tmpdir(), 'sink-or-soar-tests');
mkdirSync(logs, { recursive: true });
const began = Date.now(),
  failed = [],
  took = {},
  waiting = [...list];
/* The functions of the game that ran, as file:start-end, from what Node writes with NODE_V8_COVERAGE. */
const ran = {};
function functionsRun(dir) {
  const found = new Set();
  for (const f of existsSync(dir) ? readdirSync(dir) : [])
    for (const { url, functions } of JSON.parse(readFileSync(join(dir, f), 'utf8')).result) {
      const file = url.match(/(?:^|\/)((?:src|arcade)\/[\w./-]+\.js)$/)?.[1];
      if (!file || url.includes('node_modules')) continue;
      for (const { ranges } of functions) if (ranges[0].count) found.add(`${file}:${ranges[0].startOffset}-${ranges[0].endOffset}`);
    }
  rmSync(dir, { recursive: true, force: true });
  return found;
}
const runOne = name =>
  new Promise(done => {
    const start = Date.now(),
      traces = has('map') && join(logs, 'coverage', name.replace('/', '-')),
      command = [process.execPath, ...tests[name], ...extra],
      // On GitHub bash also counts the processor time, with that of the processes a test starts: the seconds in sets.json.
      child = spawn(
        ...(process.env.GITHUB_ACTIONS
          ? ['bash', ['-c', 'TIMEFORMAT="WORK %U"; time "$@"', 'bash', ...command]]
          : [command[0], command.slice(1)]),
        {
          cwd: ROOT,
          env: traces ? { ...process.env, NODE_V8_COVERAGE: traces } : process.env
        }
      );
    let text = '';
    const limit = setTimeout(() => {
      text += '\nStopped: no end after 15 minutes';
      child.kill('SIGKILL');
    }, 15 * 60e3);
    child.stdout.on('data', d => (text += d));
    child.stderr.on('data', d => (text += d));
    child.on('close', code => {
      clearTimeout(limit);
      if (traces) ran[name] = functionsRun(traces);
      took[name] = Math.round((Date.now() - start) / 1000);
      writeFileSync(join(logs, name.replace('/', '-') + '.txt'), text);
      const work = text.match(/^WORK ([\d.]+)$/m)?.[1];
      console.log(`${code ? 'FAIL' : 'ok  '} ${name} (${took[name]} s${work ? `, ${Math.round(work)} s of work` : ''})`);
      if (code) {
        failed.push(name);
        if (process.env.GITHUB_ACTIONS) console.log(`::group::everything ${name} said\n${text}\n::endgroup::`);
        const lines = text.trim().split('\n'),
          bad = lines.filter(l => /FAIL|Error|✗|not ok/i.test(l));
        console.log(
          [...(bad.length ? bad.slice(0, 30) : []), '... the end of its output:', ...lines.slice(-15)]
            .map(l => '     ' + l.slice(0, 400))
            .join('\n')
        );
      }
      done();
    });
  });
const worker = async () => {
  while (waiting.length) await runOne(waiting.shift());
};
await Promise.all(Array.from({ length: +value('jobs') || availableParallelism() }, worker));
if (has('map')) {
  // What a page does by only loading says nothing about a test: it is left out.
  const dir = join(logs, 'coverage', 'loading'),
    page = o => `require('./tests/page.cjs').open(${o}); setTimeout(() => process.exit(), 3000)`;
  for (const code of [
    "require('./tests/harness.cjs')(); process.exit()",
    page('{}'),
    page('{ phone: true }'),
    page('{ phone: true, stillMenu: false }')
  ])
    execFileSync(process.execPath, ['-e', code], { cwd: ROOT, env: { ...process.env, NODE_V8_COVERAGE: dir }, stdio: 'ignore' });
  const loading = functionsRun(dir),
    path = join(ROOT, 'tests/map.json'),
    map = {};
  // With names, the other tests keep what the map says of them.
  if (names.length && existsSync(path))
    for (const [file, by] of Object.entries(JSON.parse(readFileSync(path, 'utf8')))) {
      const rest = by.filter(name => !(name in ran));
      if (rest.length) map[file] = rest;
    }
  for (const name of Object.keys(ran).sort())
    for (const file of new Set([...ran[name]].filter(f => !loading.has(f)).map(f => f.split(':')[0]))) (map[file] ||= []).push(name);
  const lines = Object.keys(map)
    .sort()
    .map(file => `  ${JSON.stringify(file)}: ${JSON.stringify(map[file].sort())}`);
  writeFileSync(path, `{\n${lines.join(',\n')}\n}\n`);
}
writeFileSync(join(logs, 'seconds.json'), JSON.stringify(took, null, 1));
console.log(
  `\n${list.length - failed.length} of ${list.length} tests passed in ${Math.round((Date.now() - began) / 1000)} s. Full output: ${logs}`
);
if (failed.length) console.log(`FAILED: ${failed.join(', ')}\nAgain, only these: npm test -- ${failed.join(' ')}`);
process.exit(failed.length ? 1 : 0);
