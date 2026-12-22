/* Blown launches: tries the launch many times per wind with each glider, flown with the keys as look.cjs launch() does, and counts how
   many leave flying and how many are blown (and why), or never leave the ramp.
   Run: xvfb-run -a node blown.cjs <game folder> <picture folder> [tries per wind and glider, default 10] [lookout | hensons]
   Uses: playtest.cjs, look.cjs. */
'use strict';
const { start } = require('./playtest.cjs'),
  { launch } = require('./look.cjs');
const [root, out, triesArg = '10', world = 'lookout'] = process.argv.slice(2);
const tries = +triesArg;
const P = start({ root, out, saved: { glider: 'falcon', windLevel: 0, world } });
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
P.tick(0.5);
P.run("menuPage('home')");
const WN = ['none', 'weak', 'medium', 'high', 'very strong'];
console.log(world + ': wind | flying / tries | what went wrong');
for (const w of [0, 1, 2, 3, 4]) {
  let ok = 0;
  const bad = {};
  for (const g of ['falcon', 'sport', 'rx'])
    for (let i = 0; i < tries; i++) {
      P.run(
        `store.set('windLevel', '${w}'); applyGlider('${g}'); mode = 'free'; E.setMode('free'); menu.hidden = true; result.hidden = true; beginCountdown();`
      );
      P.tick(1.5 + (i % 5) * 0.7); // (start at different points of the launch wind's cycle)
      const res = launch(P);
      if (res === 'flying') ok++;
      else bad[res] = (bad[res] || 0) + 1;
      P.tick(3); // (a blown launch resets after 2.2 s)
    }
  console.log(WN[w].padEnd(12), '|', ok + ' / ' + tries * 3, '|', JSON.stringify(bad));
}
