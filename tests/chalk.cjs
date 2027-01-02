/* The chalk talks (src/ui/chalk-talk.js): a guru draws each new flying site of career mode, once, with a board for every point.
   Run: node tests/chalk.cjs   (about 15 s) */
'use strict';
global.SW_FEATURES = { jungfrau: true, hensonsCareer: true, alpsCareer: true, florida: true, valle: true, dolomites: true };
const H = require('./harness.cjs')(undefined, 1, true),
  { run } = H;
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const check = (ok, what, got) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || got === undefined ? '' : `: ${JSON.stringify(got)}`}`);
  if (!ok) bad++;
};

const SITES = [
  ['lookout', 'dusty'],
  ['hensons', 'greg'],
  ['murren', 'lena'],
  ['mannlichen', 'lena'],
  ['schilthorn', 'lena'],
  ['penon', 'lupe'],
  ['rodella', 'nives'],
  ['cortina', 'nives'],
  ['paradise', 'bev']
];
for (const [site, who] of SITES) {
  run(`worldKey = '${site}'; E.loadWorld('${site}')`);
  const got = run(`SW.chalk.pages('${site}').map(p => ({ who: p.who, name: SW.talk.PEOPLE[p.who].name, long: p.text.length,
    board: p.html.includes('<svg class="chalk'), broken: /NaN|undefined|Infinity/.test(p.html), skip: !!p.other }))`);
  check(got.length >= 3 && got.every(p => p.who === who && p.name), `${site}: ${who} has at least three points`, got);
  check(
    got.every(p => p.board && !p.broken),
    `${site}: each with a board, and no number is missing in it`,
    got
  );
  check(got.slice(0, -1).every(p => p.skip) && got.every(p => p.long <= 150), `${site}: short, and SKIP ends it`, got);
}
check(run(`SW.chalk.pages('murren').length`) === 0, 'no talk about a site you are not at (the world built last is Florida)');

run(`SW.career.dev.jump('free')`);
check(run(`SW.career.talkDue()`) === null, 'at Lookout no talk comes by itself');
run(
  `{ const s = SW.career.progress(); Object.assign(s, { hensons: 1, site: 'hensons', siteDay: s.day, flights: 25 }); store.set('career', JSON.stringify(s)); }`
);
check(run(`SW.career.talkDue()`) === 'hensons', 'the first time at Henson\u2019s Gap one does');
run(`SW.career.readTalk('hensons')`);
check(run(`SW.career.talkDue()`) === null, 'and only that once');

console.log(bad ? `${bad} FAILED` : 'ALL OK');
process.exit(bad ? 1 : 0);
