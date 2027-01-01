/* tools/land.mjs and tools/side-by-side.mjs, on small repos made for it in the temp folder: nothing here reaches GitHub.
   Run: node tests/land.cjs */
'use strict';
const { execFileSync, spawnSync } = require('child_process'),
  fs = require('fs'),
  os = require('os'),
  path = require('path');
const LAND = path.join(__dirname, '../tools/land.mjs'),
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'land-test-')),
  origin = path.join(dir, 'origin.git'),
  answers = path.join(dir, 'github.json');
let failed = 0;
const check = (what, ok, got) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `\n     got: ${String(got).slice(-600)}`}`);
};
const env = { ...process.env, LAND_GITHUB: answers, LAND_TEST: 'true', LAND_WAIT: '0.1' };
for (const who of ['AUTHOR', 'COMMITTER']) Object.assign(env, { [`GIT_${who}_NAME`]: 'Test', [`GIT_${who}_EMAIL`]: 'test@example.com' });
const git = (cwd, ...a) => execFileSync('git', a, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const write = (cwd, files) => {
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(cwd, f)), { recursive: true });
    fs.writeFileSync(path.join(cwd, f), text);
  }
};
const read = (cwd, f) => fs.readFileSync(path.join(cwd, f), 'utf8');
const commit = (cwd, title) => {
  git(cwd, 'add', '-A');
  git(cwd, 'commit', '-q', '-m', title);
  return git(cwd, 'rev-parse', 'HEAD');
};
let id = 0;
const github = [];
const answer = (sha, branch, conclusion) => {
  github.unshift({ id: ++id, head_sha: sha, head_branch: branch, status: conclusion ? 'completed' : 'in_progress', conclusion });
  fs.writeFileSync(answers, JSON.stringify(github));
};
const land = (cwd, args = [], more = {}, timeout = 60000) => {
  const r = spawnSync(process.execPath, [LAND, ...args], { cwd, env: { ...env, ...more }, encoding: 'utf8', timeout });
  return { code: r.status, text: r.stdout + r.stderr };
};
const entries = list =>
  `window.LIST = [\n${list.map(([a, b]) => `  {\n    id: '${a}',\n    builds: '${b}',\n    do: 'Fly',\n    look: 'Good?',\n    mins: 2,\n    run: 1\n  }`).join(',\n')}\n];\n`;
const onDev = f => git(origin, 'show', `dev:${f}`);

const VERSION = 'src/app/version.js',
  LOG = 'CHANGELOG.md',
  LIST = 'src/testdrive/entries.js',
  top = '# Changelog\n\n',
  clone = name => {
    const at = path.join(dir, name);
    git(dir, 'clone', '-q', '-b', 'dev', origin, at);
    git(at, 'checkout', '-q', '-b', 'claude/' + name);
    return at;
  };
try {
  git(dir, 'init', '-q', '--bare', '-b', 'dev', origin);
  const first = path.join(dir, 'first');
  git(dir, 'clone', '-q', origin, first);
  git(first, 'checkout', '-q', '-b', 'dev');
  write(first, {
    [VERSION]: "window.SW_BUILD = { n: 100, at: '2027-01-01 00:00 UTC' };\n",
    [LOG]: top + '- Build 100: first.\n- Build 99: older.\n',
    [LIST]: entries([['old', 'Build 99']]),
    'src/a.js': 'let a = 1;\n',
    'src/b.js': 'let b = 1;\n',
    'src/c.js': 'let c = 1;\n'
  });
  answer(commit(first, 'DEV Build 100: first'), 'dev', 'success');
  git(first, 'push', '-q', 'origin', 'dev');

  // Four threads start from the same build
  const [one, two, three, four] = ['one', 'two', 'three', 'four'].map(clone);
  write(one, {
    [LOG]: top + '- Build @@@: a is 2.\n- Build 100: first.\n- Build 99: older.\n',
    [LIST]: entries([['old', 'Builds 99, @@@'], ['a', 'Build @@@']]), // prettier-ignore
    'src/a.js': '// Since Build @@@\nlet a = 2;\n'
  });
  const c1 = commit(one, 'DEV Build @@@: a is 2\n\nMore about a, new in Build @@@.');
  answer(c1, 'claude/one', 'failure');
  let r = land(one);
  check('a red branch does not land', r.code === 1 && /check of your branch is red/.test(r.text), r.text);
  github.length = 0;
  answer(git(first, 'rev-parse', 'HEAD'), 'dev', 'failure');
  answer(c1, 'claude/one', 'success');
  r = land(one);
  check('nothing lands on a red dev', r.code === 1 && /last check on dev is red/.test(r.text), r.text);
  r = land(one, ['--fix', '--dry']);
  check(
    '--fix goes past that, and --dry pushes nothing',
    r.code === 0 && /would be Build 101/.test(r.text) && /n: 100/.test(onDev(VERSION)),
    r.text
  );
  github.shift();
  github.shift();
  answer(git(first, 'rev-parse', 'HEAD'), 'dev', 'success');
  answer(c1, 'claude/one', 'success');
  r = land(one, [], { LAND_TEST: 'echo broken; false' });
  check('a failing quick test stops it', r.code === 1 && /broken/.test(r.text) && /n: 100/.test(onDev(VERSION)), r.text);
  r = land(one);
  check('the first lands as 101', r.code === 0 && /n: 101,/.test(onDev(VERSION)), r.text);
  check('its title and text have the number', /^DEV Build 101: a is 2\n\nMore about a, new in Build 101\./.test(git(origin, 'log', '-1', '--format=%B', 'dev'))); // prettier-ignore
  check('so have its files', !/@@@/.test(onDev(LOG) + onDev(LIST) + onDev('src/a.js')) && /Builds 99, 101/.test(onDev(LIST)), onDev(LIST));
  check('it is one commit', git(origin, 'rev-list', '--count', 'dev') === '2');
  check('the branch now holds dev', git(one, 'diff', 'origin/dev', 'HEAD') === '' && git(one, 'status', '--porcelain') === '');

  // The second had set its number by hand, and it is taken
  write(two, {
    [VERSION]: "window.SW_BUILD = { n: 101, at: '2027-01-01 01:00 UTC' };\n",
    [LOG]: top + '- Build 101: b is 2.\n- Build 101 (DEV only): and more.\n- Build 100: first.\n- Build 99: older.\n',
    [LIST]: entries([['old', 'Build 99'], ['b', 'Build 101']]), // prettier-ignore
    'src/b.js': 'let b = 2;\n'
  });
  answer(commit(two, 'DEV Build 101: b is 2'), 'claude/two', 'success');
  write(two, { 'docs/B.md': 'About b\n' });
  commit(two, 'Docs: b'); // (documents only: GitHub has no check of it)
  r = land(two);
  const log = onDev(LOG);
  check('the second lands as 102, without a new check', r.code === 0 && /n: 102,/.test(onDev(VERSION)), r.text);
  check('the newest build is on top', log.indexOf('102: b') < log.indexOf('101: a'), log);
  check('the changelog keeps both', ['101: a is 2', '102: b is 2', '102 (DEV only): and more', '100: first'].every(l => log.split(`Build ${l}`).length === 2), log); // prettier-ignore
  const window = {};
  new Function('window', onDev(LIST))(window);
  check('the test list keeps both steps whole', JSON.stringify(window.LIST.map(e => [e.id, e.builds])) === '[["old","Builds 99, 101"],["a","Build 101"],["b","Build 102"]]', onDev(LIST)); // prettier-ignore
  check('the documents came along', onDev('docs/B.md') === 'About b');

  // The third changed the same line as the first
  write(three, { 'src/a.js': 'let a = 3;\n' });
  answer(commit(three, 'DEV Build @@@: a is 3'), 'claude/three', 'success');
  r = land(three);
  check(
    'a real clash stops it and names the file',
    r.code === 1 && /same lines: src\/a\.js/.test(r.text) && /n: 102,/.test(onDev(VERSION)),
    r.text
  );
  check('and leaves the folder as it was', read(three, 'src/a.js') === 'let a = 3;\n' && git(three, 'status', '--porcelain') === '');

  // The same branch lands a second time
  write(one, { 'src/a.js': '// Since Build 101\nlet a = 4;\n', [LOG]: read(one, LOG).replace(top, top + '- Build @@@: a is 4.\n') });
  const c4 = commit(one, 'DEV Build @@@: a is 4');
  answer(c4, 'claude/one');
  r = land(one, [], {}, 2500);
  check('it waits for a check that is running', r.code === null && /Waiting for the check of your branch/.test(r.text), r.text);
  github.shift();
  answer(c4, 'claude/one', 'success');
  // while another build lands between the tests and the push
  write(four, { 'src/c.js': 'let c = 2;\n' });
  answer(commit(four, 'DEV Build @@@: c is 2'), 'claude/four', 'success');
  const flag = path.join(dir, 'once'),
    inBetween = `test -e ${flag} || { touch ${flag}; cd ${four} && "${process.execPath}" "${LAND}"; }`;
  r = land(one, [], { LAND_TEST: inBetween });
  check('two at the same moment both land', r.code === 0 && /once more/.test(r.text) && /n: 104,/.test(onDev(VERSION)), r.text);
  check('with a number each', git(origin, 'log', '-2', '--format=%s', 'dev') === 'DEV Build 104: a is 4\nDEV Build 103: c is 2', git(origin, 'log', '--format=%s', 'dev')); // prettier-ignore

  // What is not in the game has no number
  const five = clone('five');
  write(five, { 'tools/t.mjs': '1;\n' });
  answer(commit(five, 'Tools: t'), 'claude/five', 'success');
  r = land(five);
  check('a tool lands without a number', r.code === 0 && /n: 104,/.test(onDev(VERSION)) && onDev('tools/t.mjs') === '1;', r.text);
  write(five, { 'src/c.js': 'let c = 9;\n' });
  answer(commit(five, 'Tools: c'), 'claude/five', 'success');
  r = land(five);
  check('but not when it changes the game', r.code === 1 && /so it is a build/.test(r.text), r.text);

  // After it
  const tip = git(origin, 'rev-parse', 'dev');
  answer(tip, 'dev', 'success');
  r = land(four, ['--after']);
  check("a newer build's green check counts for an older one", r.code === 0 && /Green on dev: DEV Build 103/.test(r.text), r.text);
  github.shift();
  answer(tip, 'dev', 'failure');
  r = land(one, ['--after'], { LAND_TEST: '! grep -q "a = 4" src/a.js' });
  check(
    'red, and it finds the build that did it',
    r.code === 1 && /Build 104 is the cause/.test(r.text) && /--undo=104/.test(r.text),
    r.text
  );
  r = land(four, ['--after'], { LAND_TEST: '! grep -q "a = 4" src/a.js' });
  check('red, but not through this one', r.code === 1 && /passes here with DEV Build 103.*DEV Build 104/s.test(r.text), r.text);
  r = land(one, ['--after'], { LAND_TEST: 'false' });
  check('red from before', r.code === 1 && /an earlier build is the cause/.test(r.text), r.text);
  r = land(one, ['--undo=104']);
  check('a build is taken out again', r.code === 0 && /n: 105,/.test(onDev(VERSION)) && /a = 2/.test(onDev('src/a.js')) && /c = 2/.test(onDev('src/c.js')), r.text); // prettier-ignore
  check('also from the changelog', !/Build 104/.test(onDev(LOG)) && /Build 103|Build 102/.test(onDev(LOG)), onDev(LOG));
  check('no copy is left behind', git(one, 'worktree', 'list').split('\n').length === 1);

  // tools/side-by-side.mjs
  const began = Date.now(),
    side = spawnSync(process.execPath, [path.join(__dirname, '../tools/side-by-side.mjs'), '--limit=2', '--jobs=3', 'sleep 1; echo first', 'sleep 1; echo second', 'echo begun; sleep 30'], { encoding: 'utf8' }); // prettier-ignore
  check('commands run side by side', /first/.test(side.stdout) && /second/.test(side.stdout), side.stdout);
  check(
    'and stop at the limit',
    side.status === 1 && /begun/.test(side.stdout) && /STOPPED/.test(side.stdout) && Date.now() - began < 8000,
    side.stdout
  );
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `${failed} FAILED` : 'all fine');
process.exit(failed ? 1 : 0);
