/* Writes src/world/worlds/tree-plan-data.js: which of the spots that the scatter of trees tries at Lookout and Henson's Gap get a tree, so that a launch
   need not work it out again (plantTrees in src/world/engine-world.js). Made with the switches that index.html has on, for they change the ground.
   Run by `npm run site-cards`, which then takes the file's size and mark. tests/tree-plan.cjs fails when the plan no longer matches the woods.
   Uses: tests/harness.cjs (loads the real sites in Node). */
'use strict';
const fs = require('fs'),
  path = require('path');
const root = path.join(__dirname, '..'),
  SITES = ['lookout', 'hensons'];

// The switches of index.html, as the page sets them
function switches() {
  const [, text] =
    fs
      .readFileSync(path.join(root, 'index.html'), 'utf8')
      .match(/window\.SW_FEATURES = Object\.assign\(window\.SW_FEATURES \|\| \{\}, (\{[^}]*\})\)/) || [];
  return text ? new Function(`return ${text}`)() : {};
}
// The woods, planted without a plan in every wind and mode that makes a difference: { site: [{ marks, yes }] }, as SW.treePlan. H: the page from
// tests/harness.cjs, loaded with switches().
function makePlan(H) {
  H.run('SW.treePlan = {}');
  const plan = {};
  for (const site of SITES) {
    plan[site] = [];
    for (const mode of ['free', 'race'])
      for (const wind of [0, 4, 1, 2, 3]) {
        const { mark, yes } = H.run(
            `SW.wind.level = ${wind}; SW.engine.setMode('${mode}'); SW.engine.loadWorld('${site}'); SW.engine.treePlan()`
          ),
          same = plan[site].find(p => p.yes === yes);
        if (plan[site].some(p => p.marks.includes(mark))) break; // (here neither the mode nor the wind makes a difference)
        if (same) same.marks.push(mark);
        else plan[site].push({ marks: [mark], yes });
      }
  }
  return plan;
}
module.exports = { SITES, switches, makePlan };

const HEADER = `/* Made by tools/make-tree-plan.cjs: do not edit by hand, run \`npm run site-cards\` again instead, after any change to the ground, the houses or the woods of
   Lookout or Henson's Gap. Which of the spots that the scatter of trees tries get a tree: plantTrees in world/engine-world.js reads it and says how.
   Used by: world/engine-world.js. */
`;
if (require.main === module) {
  global.SW_FEATURES = switches();
  const H = require('../tests/harness.cjs')();
  if (H.errors.length) throw new Error(H.errors.join('\n'));
  const file = path.join(root, 'src/world/worlds/tree-plan-data.js');
  fs.writeFileSync(file, `${HEADER}'use strict';\nSW.treePlan = ${JSON.stringify(makePlan(H), null, 1)};\n`);
  console.log(`${path.relative(root, file)}: ${fs.statSync(file).size} bytes`);
}
