// The woods of Lookout and Henson's Gap are planted by a plan (src/world/worlds/tree-plan-data.js), which makes a launch a few seconds shorter on a phone.
//   plan    it is found for today's maps, in each wind and mode: if not, run `npm run site-cards`
//   trees   the same trees stand in the same places as without it (their colour comes from the sun of the day)
// Usage: npm install, then: node tests/tree-plan.cjs
'use strict';
const { SITES, switches } = require('../tools/make-tree-plan.cjs');
global.SW_FEATURES = switches();
const H = require('./harness.cjs')();
H.errors.forEach(e => console.log('LOAD ERROR', e));
let bad = H.errors.length;
const check = (what, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${what}${got ? ` (${got})` : ''}`);
};
const load = site =>
  H.run(`(() => {
    SW.engine.loadWorld('${site}');
    return { planned: SW.engine.treePlan().planned, trees: SW.engine.siteParts().trees.map(t => [t.x, t.y, t.z, t.s, t.s2, t.rot].join()) };
  })()`);
H.run('globalThis.PLAN = SW.treePlan');
for (const site of SITES)
  for (const [mode, wind] of [
    ['free', 1],
    ['free', 4],
    ['race', 2]
  ]) {
    H.run(`SW.wind.level = ${wind}; SW.engine.setMode('${mode}'); SW.treePlan = PLAN`);
    const planned = load(site),
      name = `${site}, ${mode}, wind ${wind}`;
    check(`${name}: the plan fits`, planned.planned, planned.planned ? '' : 'run npm run site-cards');
    if (!planned.planned || mode === 'race') continue;
    H.run('SW.treePlan = {}');
    const own = load(site);
    check(
      `${name}: the same trees as without it`,
      !own.planned && own.trees.join(';') === planned.trees.join(';'),
      `${planned.trees.length} and ${own.trees.length}`
    );
  }
process.exit(bad ? 1 : 0);
