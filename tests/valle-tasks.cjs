/* The cross-country tasks of the Valle de Bravo map (src/world/worlds/valle-tasks.js; docs/VALLE.md, "The tasks"): each is flown in Node from El Peñón through its turnpoints
   into goal by the simple pilot of playtest/pilot-task.js, to show that it can be flown. How it decides, and what it does not do: the header of tests/jungfrau-tasks.cjs.
   A new flight has a new field of thermals, so a task is flown on up to SKIES skies and counts as flyable when one gets the pilot into goal; each that does not is said.
   Run: node tests/valle-tasks.cjs                       every task on its class's glider (the Sport 3, the Litespeed RX for an open class task), each in a process of its own
        node tests/valle-tasks.cjs xcp rx                one task, one glider (- for the class's own)
        ... --wind 1                                     the wind level, 0 none .. 4 very strong (2 unless given)
        ... --all                                        every sky, also after one that went well: how often it goes well
        ... --trace                                      every decision the pilot takes
   Ends with code 1 when a task is not flown into goal.
   Uses: tests/harness.cjs, tests/playtest/pilot-task.js. */
'use strict';
const KEYS = ['xc', 'xs2', 'xs3', 'xs4', 'xs5', 'xco', 'xcp', 'xcs', 'xcr', 'xct'],
  SKIES = 12, // (the two long sport class tasks, xs4 and xs5, get the pilot home on 5 and 4 of 16 skies: with 4 skies, one time in four none was good)
  args = process.argv.slice(2),
  at = args.indexOf('--wind'),
  wind = at < 0 ? '2' : args[at + 1],
  [task, glider] = args.filter((a, i) => !a.startsWith('--') && (at < 0 || i !== at + 1)).map(a => (a === '-' ? null : a));

if (!task) {
  const { spawn } = require('child_process'),
    todo = KEYS.slice();
  let bad = 0,
    busy = 0;
  const more = () => {
    if (!todo.length) return busy || process.exit(bad ? 1 : 0);
    busy++;
    spawn(
      process.execPath,
      [__filename, todo.shift(), glider || '-', ...args.filter((a, i) => a.startsWith('--') || (at >= 0 && i === at + 1))],
      {
        stdio: 'inherit'
      }
    ).on('exit', code => {
      busy--;
      if (code) bad++;
      more();
    });
  };
  const cores = Math.max(2, Math.min(4, require('os').cpus().length));
  for (let i = 0; i < cores; i++) more();
} else {
  global.SW_FEATURES = { valle: true }; // (the map is behind a DEV switch: docs/DEV-ONLY.md)
  const H = require('./harness.cjs')(undefined, 1, true),
    { PLAN: BASE, flyTask } = require('./playtest/pilot-task.js'),
    PLAN = { ...BASE, glide: 0.6, leave: 250 }, // (0.6: the air sinks behind the ridge; the real pilots reached the lake with 7 to 1)
    craft = glider || (JSON.parse(H.run('JSON.stringify(SW.SPORT)')).includes(task) ? 'sport' : 'rx'),
    lines = H.errors.map(e => 'LOAD ERROR ' + e);
  let home = 0;
  for (let sky = 0; sky < SKIES && (args.includes('--all') || !home); sky++) {
    const r = JSON.parse(
      H.run(
        `(${flyTask})('penon', '${task}', '${craft}', ${wind}, ${JSON.stringify(PLAN)}, ${args.includes('--trace')}, ${KEYS.indexOf(task) * 4 + sky})`
      )
    );
    if (r.ok) home++;
    lines.push(
      ...r.notes.map(n => '      ' + n),
      `${r.ok ? 'ok  ' : 'no  '} ${task} "${r.name}" (${r.km.toFixed(1)} km) on the ${craft}, wind ${wind}, sky ${sky}: ` +
        `${r.ok ? `goal in ${Math.round(r.time / 60)} min of the race (a good time is ${Math.round(r.ref / 60)})` : r.why}; ${r.thermals} thermals, up to ${Math.round(r.highest)} m`
    );
    if (args.includes('--trace')) lines.push(...r.tags.map(t => '       ' + t));
  }
  if (!home) lines.push(`FAIL ${task} on the ${craft}: never in goal`);
  console.log(lines.join('\n'));
  process.exit(home && !H.errors.length ? 0 : 1);
}
