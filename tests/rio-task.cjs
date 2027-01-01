/* The Christ Run (src/world/worlds/rio.js, TASKS; docs/RIO.md, "The Christ Run") flown in Node from the ramp over Rocinha and Leblon to the statue, back into
   goal over the beach, and down to a landing on the sand, to show that it can be flown.
   The pilot is playtest/pilot-task.js (how it decides: tests/jungfrau-tasks.cjs); over the beach playtest/pilot-rio.js takes over. Each flight has its own sky.
   Run: node tests/rio-task.cjs                       SKIES skies on the Sport 3 and on the Falcon, in a light wind
        node tests/rio-task.cjs falcon --wind 2       one glider; the wind level, 0 none .. 4 very strong
        ... --skies 20                                so many skies
        ... --from 40                                 start with this sky
        ... --trace                                   every decision of the pilot
   Ends with code 1 when a glider gets home on fewer than NEED of its skies, hits something on the way, or comes near the statue.
   Uses: tests/harness.cjs, tests/playtest/pilot-task.js, tests/playtest/pilot-rio.js. */
'use strict';
global.SW_FEATURES = { rio: true }; // (the map is behind a DEV switch: docs/DEV-ONLY.md)
const H = require('./harness.cjs')(undefined, 1, true),
  { PLAN: BASE, flyTask } = require('./playtest/pilot-task.js'),
  LAND = require('./playtest/pilot-rio.js'),
  NEED = 0.5, // the share of its skies a glider has to get home on
  APART = 200, // m: nearer to the statue than this the flight does not count
  PLAN = { ...BASE, leave: 300, watch: { x: 7036, z: -3989 } };
H.errors.forEach(e => console.error('LOAD ERROR', e));
const args = process.argv.slice(2),
  flag = (name, or) => (args.includes(name) ? +args[args.indexOf(name) + 1] : or),
  only = args.find((a, i) => !a.startsWith('--') && !['--wind', '--skies', '--from'].includes(args[i - 1])),
  wind = flag('--wind', 1),
  skies = flag('--skies', 2),
  from = flag('--from', 0),
  mean = list => Math.round(list.reduce((a, b) => a + b, 0) / list.length / 60);
let bad = H.errors.length;
for (const glider of only ? [only] : ['sport', 'falcon']) {
  const times = [];
  for (let sky = from; sky < from + skies; sky++) {
    const r = JSON.parse(
        H.run(`(${flyTask})('rio', 'xc', '${glider}', ${wind}, ${JSON.stringify(PLAN)}, ${args.includes('--trace')}, ${sky})`)
      ),
      land = r.ok
        ? LAND.fly(
            code => H.run(code),
            () => {},
            true
          )
        : null,
      home = r.ok && land.ok && r.nearest > APART;
    r.notes.forEach(n => console.log('      ' + n));
    console.log(
      `${home ? 'home' : 'no  '} ${glider}, wind ${wind}, sky ${sky}: ${r.ok ? `goal in ${Math.round(r.time / 60)} min of the race` : r.why}; ${r.thermals} thermals, ` +
        `up to ${Math.round(r.highest)} m, ${Math.round(r.nearest)} m from the statue${land ? `; ${land.text}` : ''}`
    );
    r.tags.forEach(t => console.log('       ' + t));
    if (home) times.push(r.time);
  }
  const ok = times.length >= skies * NEED;
  if (!ok) bad++;
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${glider}, wind ${wind}: ${times.length} of ${skies} skies home, ${mean(times)} min of the race on average`
  );
}
process.exit(bad ? 1 : 0);
