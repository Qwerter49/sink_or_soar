/* The cross-country tasks of the Jungfrau map (src/world/worlds/jungfrau.js, TASKS; docs/JUNGFRAU.md, "The tasks"): each is flown in Node
   from the launch through its turnpoints into goal by a simple pilot (playtest/pilot-task.js), to show that it can be flown: that the thermals
   reach high enough, that the next one is within a glide, and that no turnpoint asks for more height than the sky gives.
   The pilot (flyTask): it glides straight at the next turnpoint while a cautious glide (PLAN) gets it there clear of the ground. Else it
   goes to a thermal that can be reached and that works when it gets there, circles in it until it has the height for the rest of the
   course or is PLAN.top m under where the thermal ends, and looks again. A thermal here ends by the ground it starts from
   (worlds/jungfrau-thermals.js), so the pilot takes one that goes high enough for the turnpoint before any that does not, and gets up to
   the high ones in steps. With none that works in reach it waits over the nearest one that will.
   Low over a slope it turns down the hill. It lands nowhere: the flight ends in goal, on the ground, or at the time limit.
   It is no test of how the game feels. It knows when each thermal works, which a player reads from the clouds and the birds; it
   uses no slope lift; and it flies into a mountain now and then, above all on a slow glider among the high peaks.
   A new flight has a new field of thermals, for this pilot as for a player, and on an unlucky one a pilot that takes no chances and
   uses no slope lands short. So a task is flown on up to SKIES skies, one after the other, and counts as flyable when one gets the
   pilot into goal; each that does not is said. Every flight has its own chance and its own hour on the weather's clock, from its
   place in the list of all flights: its sky is the same whatever was flown before it, alone or in a full run.
   Run: node tests/jungfrau-tasks.cjs                       every task on its class's glider: the Sport 3, or the Litespeed RX for an open class task
        node tests/jungfrau-tasks.cjs --both                also on the class's slowest glider (the Falcon, the Sport 3): these may fail ("no")
        node tests/jungfrau-tasks.cjs murren xcp rx         one launch, one task, one glider (each optional, in this order; - for all)
        ... --wind 2                                        the wind level, 0 none .. 4 very strong (1 unless given)
        ... --trace                                         every decision the pilot takes
   Ends with code 1 when a task is not flown into goal on its class's glider. About 15 s a task.
   Uses: tests/harness.cjs, tests/playtest/pilot-task.js (the pilot). */
'use strict';
global.SW_FEATURES = { jungfrau: true }; // (the map is behind a DEV switch: docs/DEV-ONLY.md)
const H = require('./harness.cjs')(undefined, 1, true);
const { PLAN, flyTask } = require('./playtest/pilot-task.js');
H.errors.forEach(e => console.error('LOAD ERROR', e));

const args = process.argv.slice(2),
  flag = name => (args.includes(name) ? args[args.indexOf(name) + 1] : null),
  plain = args.filter((a, i) => !a.startsWith('--') && !(args[i - 1] || '').startsWith('--wind')),
  [siteArg, taskArg, gliderArg] = plain.map(a => (a === '-' ? null : a));
const SITES = ['niederhorn', 'murren', 'schilthorn', 'mannlichen'],
  SKIES = 3, // a task is flown on up to this many skies
  SPORT = H.run('JSON.stringify(SW.SPORT)'),
  wind = flag('--wind') || '1',
  trace = args.includes('--trace'),
  both = args.includes('--both');
let bad = H.errors.length;
for (const site of SITES) {
  if (siteArg && siteArg !== site) continue;
  const keys = JSON.parse(H.run(`worldKey = '${site}'; E.loadWorld('${site}'); JSON.stringify(Object.keys(E.world.xcTasks))`));
  for (const key of keys) {
    if (taskArg && taskArg !== key) continue;
    // a sport class task on the Sport 3, an open class one on the Litespeed RX; with --both also on the class's slowest glider, which may fail
    const mine = SPORT.includes(key) ? 'sport' : 'rx';
    for (const glider of gliderArg ? [gliderArg] : both ? [mine, SPORT.includes(key) ? 'falcon' : 'sport'] : [mine]) {
      // this task's place in the list of all flights: eight tasks a launch at the most, two gliders, SKIES skies
      const place = ((SITES.indexOf(site) * 8 + keys.indexOf(key)) * 2 + (glider === mine ? 0 : 1)) * SKIES;
      let r,
        sky = 0;
      for (; sky < SKIES && !(r && r.ok); sky++) {
        if (r) console.log(`       ${site} ${key} on the ${glider}, sky ${sky}: ${r.why}; another sky`);
        try {
          r = JSON.parse(
            H.run(`(${flyTask})('${site}', '${key}', '${glider}', ${wind}, ${JSON.stringify(PLAN)}, ${trace}, ${place + sky})`)
          );
        } catch (e) {
          r = { ok: false, why: 'exception: ' + e.message, tags: [], notes: [] };
        }
      }
      r.notes.forEach(n => console.log('      ' + n));
      const what = `${site} ${key} "${r.name}" (${(r.km || 0).toFixed(1)} km) on the ${glider}, wind ${wind}`;
      if (r.ok)
        console.log(
          `ok   ${what}: goal in ${Math.round(r.time / 60)} min of the race (a good time is ${Math.round(r.ref / 60)}), ${r.thermals} thermals, up to ${Math.round(r.highest)} m${sky > 1 ? `, on sky ${sky}` : ''}`
        );
      else {
        if (glider === mine || gliderArg) bad++;
        console.log(
          `${glider === mine || gliderArg ? 'FAIL' : 'no  '} ${what}: ${r.why}; ${r.thermals} thermals, up to ${Math.round(r.highest || 0)} m`
        );
      }
      r.tags.forEach(t => console.log('       ' + t));
    }
  }
}
process.exit(bad ? 1 : 0);
