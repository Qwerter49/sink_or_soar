/* Runs several commands at the same time, as many as the computer has cores, and stops what takes too long. For trial flights and pictures made to
   find a number or to look at something: one command for each variant, never a loop that flies them one after another.
     npm run side-by-side -- "node try.cjs 5 20" "node try.cjs 7 30" "K=2 node try.cjs 5 20"
     --limit=300   seconds for all of them together (300 unless said). What is not done by then is stopped, and what it has said so far is shown
     --jobs=2      how many at a time. Pictures drawn without a graphics card use several cores each: 2
     --lines=12    how many of the last lines of each to show
   Ends with 1 if a command failed or was stopped. */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

const args = process.argv.slice(2),
  value = (flag, or) => +(args.find(a => a.startsWith(`--${flag}=`))?.slice(flag.length + 3) ?? or),
  commands = args.filter(a => !/^--(limit|jobs|lines)=/.test(a)),
  limit = value('limit', 300),
  shown = value('lines', 12),
  waiting = [...commands],
  running = new Set(),
  began = Date.now();
if (!commands.length) {
  console.error('Give it the commands to run, each in quotes.');
  process.exit(2);
}
let over = false,
  bad = 0;
const windows = process.platform === 'win32';
// (with all it has started itself: each runs in a group of its own)
const end = child => {
  try {
    if (windows) spawn('taskkill', ['/pid', child.pid, '/t', '/f']);
    else process.kill(-child.pid, 'SIGKILL');
  } catch {} // it has just ended
};
const endAll = () => {
  over = true;
  running.forEach(end);
};
const clock = setTimeout(endAll, limit * 1000);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, endAll);

const runOne = command =>
  new Promise(done => {
    const start = Date.now(),
      child = spawn(command, { shell: windows ? true : '/bin/bash', detached: !windows, stdio: ['ignore', 'pipe', 'pipe'] });
    let text = '';
    running.add(child);
    child.stdout.on('data', d => (text += d));
    child.stderr.on('data', d => (text += d));
    child.on('close', code => {
      running.delete(child);
      const stopped = over && code !== 0;
      if (code !== 0) bad++;
      console.log(`== ${command.slice(0, 160)}\n   ${stopped ? 'STOPPED, out of time' : code ? `FAILED (${code})` : 'done'} after ${Math.round((Date.now() - start) / 1000)} s`); // prettier-ignore
      const out = text.trimEnd().split('\n');
      console.log(out.slice(-shown).join('\n'));
      done();
    });
  });
const worker = async () => {
  while (waiting.length && !over) await runOne(waiting.shift());
};
await Promise.all(Array.from({ length: value('jobs', availableParallelism()) }, worker));
clearTimeout(clock);
for (const command of waiting) console.log(`== ${command.slice(0, 160)}\n   NOT STARTED, out of time`);
console.log(`\n${commands.length - bad - waiting.length} of ${commands.length} done in ${Math.round((Date.now() - began) / 1000)} s`);
process.exit(bad || waiting.length ? 1 : 0);
