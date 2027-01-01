/* Puts a finished build on dev: once its check on GitHub is green it gets its number, is joined with what others put on dev meanwhile, and is pushed.
   docs/TESTING.md, "Putting a build on dev", says when and why. On your own claude/ branch, with everything committed and pushed:
     npm run land                the whole way; waits for the check of your branch first, if it is still running
     npm run land -- --dry       the same, but pushes nothing
     npm run land -- --fix       also when the check of dev is red: for the build that repairs it
     npm run land -- --after     then: waits for the check on dev, and if it is red says whether this build is the cause
     npm run land -- --undo=820  takes Build 820 out of dev again, as a build of its own
   A commit titled Tools:, Tests:, Docs: or Pages: lands the same way, without a number; it may not touch the game.
   Write @@@ wherever the build's number belongs (commit title, CHANGELOG.md, docs/RELEASE-NEXT.md, src/testdrive/entries.js, comments) and leave
   src/app/version.js alone. A number set by hand, as before, is changed too if another build has taken it.
   All work happens in a copy of the repo in the temp folder: your own folder only changes once the build is on dev.
   Test: tests/land.cjs (LAND_GITHUB: a file with GitHub's answers, LAND_TEST: what to run instead of the quick set, LAND_WAIT: seconds between looks). */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2),
  has = flag => args.includes('--' + flag),
  undo = args.find(a => a.startsWith('--undo='))?.slice(7),
  REPO = 'repos/Qwerter49/sink_or_soar',
  VERSION = 'src/app/version.js',
  // Where every build adds something at the same place: what both sides added is kept.
  LISTS = ['CHANGELOG.md', 'docs/RELEASE-NEXT.md', 'docs/DEV-ONLY.md', 'docs/SYSTEMS.md', 'src/testdrive/entries.js'],
  // Made by `npm run site-cards`: made again when two builds changed them.
  MADE = ['src/world/worlds/site-cards.js', 'src/world/worlds/tree-plan-data.js'],
  // These speak of @@@ itself.
  ABOUT = ['CLAUDE.md', 'docs/TESTING.md', 'tools/land.mjs', 'tests/land.cjs'];

const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const gitIn = (cwd, ...a) =>
  execFileSync('git', a, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).trimEnd();
const git = (...a) => gitIn(ROOT, ...a);
const lines = text => text.split('\n').filter(Boolean);
class Stop extends Error {}
const stop = text => {
  throw new Stop(text);
};
const pause = s => new Promise(done => setTimeout(done, s * 1000));
const LOOK_S = +(process.env.LAND_WAIT || 15);

/* ---------- GitHub ---------- */
// The runs of the check, newest first: [{ id, head_sha, status, conclusion }]
function runs(query) {
  if (process.env.LAND_GITHUB) {
    const all = JSON.parse(readFileSync(process.env.LAND_GITHUB, 'utf8')),
      want = new URLSearchParams(query);
    return all.filter(
      r => (!want.get('branch') || r.head_branch === want.get('branch')) && (!want.get('head_sha') || r.head_sha === want.get('head_sha'))
    );
  }
  return JSON.parse(
    execFileSync('gh', ['api', `${REPO}/actions/workflows/check.yml/runs?${query}`], { encoding: 'utf8', maxBuffer: 1 << 26 })
  ).workflow_runs;
}
// Pushes of documents only are not checked (check.yml, paths-ignore).
const onlyDocs = (from, to) => lines(git('diff', '--name-only', from, to)).every(f => f.endsWith('.md') || f.startsWith('docs/'));
const settled = r => r.status === 'completed' && (r.conclusion === 'success' || r.conclusion === 'failure');
const failedTests = id => {
  if (process.env.LAND_GITHUB) return ['land-example'];
  const jobs = JSON.parse(execFileSync('gh', ['api', `${REPO}/actions/runs/${id}/jobs?per_page=50`], { encoding: 'utf8' })).jobs,
    names = new Set();
  for (const job of jobs.filter(j => j.conclusion === 'failure')) {
    const log = execFileSync('gh', ['api', `${REPO}/actions/jobs/${job.id}/logs`], { encoding: 'utf8', maxBuffer: 1 << 28 });
    for (const m of log.matchAll(/Z FAILED: (.+)$/gm)) for (const name of m[1].split(', ')) names.add(name.trim());
  }
  return [...names];
};

// Waits until the check of this commit is over. A commit that only changes documents goes by the one before it.
async function branchIsGreen(head, base) {
  let commit = head;
  for (;;) {
    const found = runs(`head_sha=${commit}&per_page=20`).filter(r => r.conclusion !== 'cancelled');
    const over = found.find(r => r.status === 'completed');
    if (over?.conclusion === 'success') return;
    if (over) stop(`The check of your branch is red: ${failedTests(over.id).join(', ') || 'see GitHub'}. Repair it, push, and land again.`);
    if (!found.length) {
      const before = git('rev-parse', commit + '^');
      if (commit !== base && before !== base && onlyDocs(before, commit)) {
        commit = before;
        continue;
      }
      if (onlyDocs(base, head)) return;
      if (waited > 60) stop('GitHub has no check of this commit. Push your branch first: git push -u origin HEAD');
    }
    await look('the check of your branch');
  }
}
let waited = 0;
async function look(what) {
  if (!waited) console.log(`Waiting for ${what} ...`);
  waited += LOOK_S;
  if (waited > 9 * 60) stop(`Still waiting for ${what} after 9 minutes. Run the same command again.`);
  await pause(LOOK_S);
}

/* ---------- Joining ---------- */
/* A file both sides changed at the same place. What is only added on both sides is kept (dev's first, but below in the lists that start with the newest build); any other clash gives null.
   (--diff3 leaves each side whole; without it git pulls equal lines, such as a closing bracket, out of both.) */
function bothAdded(text, newestFirst) {
  let fine = true;
  const out = text.replace(/^<{7}.*\n([^]*?)^\|{7}.*\n([^]*?)^={7}\n([^]*?)^>{7}.*\n/gm, (_, a, base, b) => {
    if (base) fine = false;
    return newestFirst ? b + a : a + b;
  });
  return fine ? out : null;
}
function join3(copy, file) {
  const side = n => {
    const path = join(copy, `.land-${n}`);
    writeFileSync(path, gitIn(copy, 'show', `:${n}:${file}`) + '\n');
    return path;
  };
  const paths = [2, 1, 3].map(side),
    { stdout } = spawnSync('git', ['merge-file', '-p', '--diff3', ...paths], { cwd: copy, encoding: 'utf8', maxBuffer: 1 << 28 });
  paths.forEach(p => rmSync(p));
  return bothAdded(stdout, file === 'CHANGELOG.md' || file === 'docs/RELEASE-NEXT.md');
}
function settle(copy) {
  const clashes = lines(gitIn(copy, 'diff', '--name-only', '--diff-filter=U')),
    left = [];
  let remake = false;
  for (const file of clashes) {
    if (file === VERSION || MADE.includes(file)) {
      gitIn(copy, 'checkout', '--ours', '--', file); // (dev's: the copy stands on dev)
      if (file !== VERSION) remake = true;
    } else {
      const text = LISTS.includes(file) ? join3(copy, file) : null;
      if (text == null) {
        left.push(file);
        continue;
      }
      writeFileSync(join(copy, file), text);
    }
    gitIn(copy, 'add', '--', file);
  }
  if (left.length)
    stop(
      `Another build changed the same lines: ${left.join(', ')}.\nJoin it by hand: git merge origin/dev, settle these, run their tests, push. ` +
        `Then your branch is checked again, and npm run land goes on.`
    );
  return remake;
}

/* ---------- The number ---------- */
const numberIn = text => +(text.match(/SW_BUILD = \{ n: (\d+),/) || [])[1] || stop(`No plain build number in ${VERSION}`);
// @@@, or the number the branch had set by hand, where it follows "Build"
const renumber = (text, old, n) => {
  const t = text.replaceAll('@@@', n);
  return old ? t.replace(new RegExp(`(\\bBuilds? (?:\\d+(?:, | and ))*)${old}\\b`, 'g'), `$1${n}`) : t;
};
// Only in the lines that are new against dev
function stamp(copy, old, n) {
  gitIn(copy, 'add', '-A', '--', '.', ':!node_modules');
  for (const file of lines(gitIn(copy, 'diff', '--cached', '--name-only', '--diff-filter=AM', 'HEAD'))) {
    if (ABOUT.includes(file) || file === VERSION) continue;
    const diff = gitIn(copy, 'diff', '--cached', '-U0', 'HEAD', '--', file);
    if (!diff.includes('@@@') && !(old && diff.includes(old))) continue;
    if (/^Binary files/m.test(diff)) continue;
    const path = join(copy, file),
      text = readFileSync(path, 'utf8').split('\n');
    for (const [, at, count] of diff.matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm))
      for (let i = +at - 1; i < +at - 1 + +(count ?? 1); i++) text[i] = renumber(text[i], old, n);
    writeFileSync(path, text.join('\n'));
  }
  const path = join(copy, VERSION),
    at = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  writeFileSync(path, readFileSync(path, 'utf8').replace(/SW_BUILD = \{ n: \d+, at: '[^']*'/, `SW_BUILD = { n: ${n}, at: '${at}'`));
  gitIn(copy, 'add', '-A', '--', '.', ':!node_modules');
}

// The marks of the world files no longer fit (two builds changed them, or the number went into one): tools/file-marks.cjs
function marksAreOld(copy) {
  if (!existsSync(join(copy, 'tools/file-marks.cjs'))) return false;
  return !!execFileSync(process.execPath, ['-p', "require('./tools/file-marks.cjs').outOfDate().length || ''"], {
    cwd: copy,
    encoding: 'utf8'
  }).trim();
}

/* ---------- A copy of the repo ---------- */
function withCopy(commit, work) {
  const dir = mkdtempSync(join(tmpdir(), 'land-')),
    copy = join(dir, 'copy');
  try {
    git('worktree', 'add', '-q', '--detach', copy, commit);
    if (existsSync(join(ROOT, 'node_modules'))) symlinkSync(join(ROOT, 'node_modules'), join(copy, 'node_modules'), 'junction');
    return work(copy);
  } finally {
    rmSync(join(copy, 'node_modules'), { force: true }); // (the link, not what it leads to)
    try {
      git('worktree', 'remove', '--force', copy);
    } catch {
      git('worktree', 'prune');
    }
    rmSync(dir, { recursive: true, force: true });
  }
}
function quickTests(copy) {
  const [cmd, ...a] = process.env.LAND_TEST
      ? ['sh', '-c', process.env.LAND_TEST]
      : [process.execPath, 'tools/test.mjs', '--quick', `--log=${copy}/../log`],
    r = spawnSync(cmd, a, { cwd: copy, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status) stop(`Joined with dev the quick tests fail, so nothing was pushed:\n${(r.stdout + r.stderr).slice(-3000)}`);
}

/* ---------- Onto dev ---------- */
function refuseWhenRed() {
  const last = runs('branch=dev&per_page=20').find(settled);
  if (last?.conclusion === 'failure' && !has('fix') && !undo)
    stop(
      `The last check on dev is red (${git('log', '-1', '--format=%s', last.head_sha).slice(0, 80)}): ${failedTests(last.id).join(', ')}.\n` +
        `Nothing new goes there until it is repaired. If this build repairs it: npm run land -- --fix`
    );
}
// change(copy): puts the work on top of dev in the copy, and gives { old, message(n) }
function land(change) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    git('fetch', '-q', 'origin', 'dev');
    const dev = git('rev-parse', 'origin/dev');
    const done = withCopy(dev, copy => {
      const n = numberIn(readFileSync(join(copy, VERSION), 'utf8')) + 1,
        { old, message, remake, author, plain } = change(copy);
      if (!plain) stamp(copy, old, n);
      if (remake || marksAreOld(copy)) {
        console.log('Making the site cards again ...');
        const r = spawnSync('npm', ['run', 'site-cards'], { cwd: copy, encoding: 'utf8', shell: process.platform === 'win32' });
        if (r.status) stop(`npm run site-cards failed:\n${(r.stdout + r.stderr).slice(-2000)}`);
        gitIn(copy, 'add', '-A', '--', '.', ':!node_modules');
      }
      quickTests(copy);
      const text = message(n);
      execFileSync('git', ['commit', '-q', ...(author ? [`--author=${author}`] : []), '-F', '-'], { cwd: copy, input: text });
      const commit = gitIn(copy, 'rev-parse', 'HEAD');
      console.log(`${text.split('\n')[0]}\n${gitIn(copy, 'show', '--stat', '--format=', 'HEAD')}`);
      if (has('dry')) return { n, commit };
      const pushed = spawnSync('git', ['push', '-q', 'origin', `${commit}:refs/heads/dev`], { cwd: copy, encoding: 'utf8' });
      if (!pushed.status) return { n, commit };
      git('fetch', '-q', 'origin', 'dev');
      if (git('rev-parse', 'origin/dev') === dev) stop(`The push to dev failed:\n${pushed.stderr}`);
      console.log('Another build landed in this very moment: once more, on top of it.');
    });
    if (done) return done;
  }
  stop('Five other builds landed first. Run the same command again.');
}

async function landBranch() {
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  if (['HEAD', 'dev', 'main', 'dev-no-arcade'].includes(branch) || branch.startsWith('release/'))
    stop(`Land from your own claude/ branch, not from ${branch}.`);
  if (git('status', '--porcelain', '--untracked-files=no')) stop('Commit your changes first.');
  git('fetch', '-q', 'origin', 'dev');
  refuseWhenRed();
  const head = git('rev-parse', 'HEAD'),
    base = git('merge-base', 'origin/dev', head),
    // The newest commit of the branch with a build's title gives the message.
    titled = lines(git('log', '--first-parent', '--format=%H %s', `origin/dev..${head}`)).find(l => /^\w+ DEV Build \S+: /.test(l)),
    other = lines(git('log', '--first-parent', '--format=%H %s', `origin/dev..${head}`)).find(l =>
      /^\w+ (Tools|Tests|Docs|Pages): /.test(l)
    ),
    plain = !titled && !!other;
  if (!titled && !other)
    stop('No commit here is titled "DEV Build @@@: what the player gets" (or Tools:, Tests:, Docs:, Pages: for what is not in the game).');
  if (plain) {
    const game = lines(git('diff', '--name-only', base, head)).filter(f => /^(src|arcade)\/|^index\.html$/.test(f));
    if (game.length)
      stop(
        `This changes the game (${game.slice(0, 3).join(', ')}), so it is a build: title a commit "DEV Build @@@: what the player gets".`
      );
  }
  const from = (titled || other).split(' ')[0],
    text = git('log', '-1', '--format=%B', from),
    at = numberIn(git('show', `${base}:${VERSION}`)),
    mine = numberIn(git('show', `${head}:${VERSION}`)),
    old = mine !== at ? String(mine) : text.match(/^DEV Build (\d+):/)?.[1];
  await branchIsGreen(head, base);
  const { n, commit } = land(copy => {
    const r = spawnSync('git', ['merge', '--squash', head], { cwd: copy, encoding: 'utf8' });
    const clashed = lines(gitIn(copy, 'diff', '--name-only', '--diff-filter=U')).length;
    if (r.status && !clashed) stop(`git could not join the branch with dev:\n${r.stdout}${r.stderr}`);
    const remake = settle(copy);
    return {
      old,
      remake,
      plain,
      message: n => (plain ? text : renumber(text, old, n)),
      author: git('log', '-1', '--format=%an <%ae>', from)
    };
  });
  const name = plain ? 'This' : `Build ${n}`;
  if (has('dry')) return console.log(`\nDry run: this would be ${plain ? 'a commit without a number' : name}. Nothing was pushed.`);
  // Your branch goes on from dev as it is now, without a forced push: a commit that follows both, with dev's files.
  // (commit-tree does not sign by itself, as git commit does where that is set)
  const signs = spawnSync('git', ['config', '--type=bool', 'commit.gpgsign'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim() === 'true';
  const next = git('commit-tree', ...(signs ? ['-S'] : []), `${commit}^{tree}`, '-p', head, '-p', commit, '-m', `${name} is on dev`);
  git('merge', '-q', '--ff-only', next);
  console.log(
    `\n${name} is on dev (${commit.slice(0, 7)}), on the DEV page in under a minute. Tell the owner, and then: npm run land -- --after\n` +
      `(Your branch holds dev as it is now, for more work. It needs no push.)`
  );
}

function landUndo(number) {
  git('fetch', '-q', 'origin', 'dev');
  const found = lines(git('log', '-200', '--format=%H %s', 'origin/dev')).find(l => l.slice(41).startsWith(`DEV Build ${number}: `));
  if (!found) stop(`No "DEV Build ${number}: ..." among the last 200 commits of dev.`);
  const bad = found.slice(0, 40),
    title = found.slice(41).replace(/^DEV Build \d+: /, '');
  const { n, commit } = land(copy => {
    spawnSync('git', ['revert', '--no-commit', bad], { cwd: copy });
    const left = [];
    let remake = false;
    for (const file of lines(gitIn(copy, 'diff', '--name-only', '--diff-filter=U'))) {
      if (file === VERSION || MADE.includes(file) || (LISTS.includes(file) && file.endsWith('.md')))
        gitIn(copy, 'checkout', '--ours', '--', file);
      else left.push(file);
      if (MADE.includes(file)) remake = true;
    }
    if (left.length) stop(`Later builds changed the same lines: ${left.join(', ')}. Repair Build ${number} instead: npm run land -- --fix`);
    gitIn(copy, 'checkout', 'HEAD', '--', VERSION);
    for (const file of LISTS.slice(0, 2))
      if (existsSync(join(copy, file))) {
        const path = join(copy, file),
          own = new RegExp(`^- (\\*\\*)?Build ${number}\\b`);
        writeFileSync(path, readFileSync(path, 'utf8').split('\n').filter(l => !own.test(l)).join('\n')); // prettier-ignore
      }
    return {
      remake,
      message: n => `DEV Build ${n}: without Build ${number}, which broke a test\n\nTaken out: ${title}\n\nThis reverts commit ${bad}.\n`
    };
  });
  console.log(
    has('dry')
      ? `\nDry run: this would be Build ${n}. Nothing was pushed.`
      : `\nBuild ${n} takes Build ${number} out of dev. To go on with that work: git merge origin/dev, git revert ${commit.slice(0, 7)}, repair it, and land as usual.`
  );
}

/* ---------- After it ---------- */
async function after() {
  git('fetch', '-q', 'origin', 'dev');
  const mine = git('merge-base', 'origin/dev', 'HEAD'),
    title = git('log', '-1', '--format=%s', mine);
  for (;;) {
    // A newer build on dev stops the check of this one: then its check counts for both.
    git('fetch', '-q', 'origin', 'dev');
    const since = new Set([mine, ...lines(git('rev-list', `${mine}..origin/dev`))]),
      over = runs('branch=dev&per_page=30').find(r => since.has(r.head_sha) && settled(r));
    if (over?.conclusion === 'success') return console.log(`Green on dev: ${title}`);
    if (over) return red(over, mine, title);
    await look('the check on dev');
  }
}
function red(run, mine, title) {
  const names = failedTests(run.id);
  console.log(`The check on dev is red: ${names.join(', ') || 'no test named, see GitHub'}. Trying with this build and without it ...`);
  const fails = commit =>
    withCopy(commit, copy => {
      const r = process.env.LAND_TEST
        ? spawnSync('sh', ['-c', process.env.LAND_TEST], { cwd: copy, encoding: 'utf8' })
        : spawnSync(process.execPath, ['tools/test.mjs', ...names, `--log=${copy}/../log`], {
            cwd: copy,
            encoding: 'utf8',
            maxBuffer: 1 << 28
          });
      return r.status !== 0;
    });
  const number = title.match(/^DEV Build (\d+)/)?.[1];
  process.exitCode = 1;
  if (!names.length) return console.log('Look at the log on GitHub: it was not a test that failed.');
  if (!fails(mine))
    return console.log(
      `It passes here with ${title.split(':')[0]}. Newer builds on dev: ${lines(git('log', '--format=%s', `${mine}..origin/dev`)).map(t => t.split(':')[0]).join(', ') || 'none'}.\n` + // prettier-ignore
        `If there are none, it was chance: run it once more with\n  gh api -X POST ${REPO}/actions/runs/${run.id}/rerun-failed-jobs\nand then npm run land -- --after again. Otherwise the newer build's thread repairs it.`
    );
  if (fails(mine + '^'))
    return console.log(`It fails without ${title.split(':')[0]} too: an earlier build is the cause. Tell the coordinator.`);
  console.log(
    `${title.split(':')[0]} is the cause. Repair it now (npm run land -- --fix), or if that takes more than about 10 minutes take it out: npm run land -- --undo=${number}`
  );
}

try {
  if (undo) landUndo(undo);
  else if (has('after')) await after();
  else await landBranch();
} catch (e) {
  if (!(e instanceof Stop)) throw e;
  console.error(e.message);
  process.exitCode = 1;
}
