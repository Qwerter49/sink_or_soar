/* Custom flight by region (src/ui/menus.js, REGIONS): every site stands in one region, looking into a region changes nothing that is picked, a region
   with one site is that site, and the region of the picked site is the one marked.
   Run: node tests/regions.cjs. What it can't show: how the cards look. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { open } = require('./page.cjs');
let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
(async () => {
  const P = open({ saved: { flights: 3, world: 'lookout', mode: 'free', glider: 'falcon' } }),
    json = code => JSON.parse(P.run(`JSON.stringify(${code})`)),
    shown = id => json(`[...document.querySelectorAll('#${id} [role=radio]')].map(b => b.dataset.world || b.dataset.region)`),
    marked = id =>
      json(`[...document.querySelectorAll('#${id} [aria-checked=true]')].map(b => b.dataset.world || b.dataset.region)`).join();
  const all = json('Object.keys(SW.worlds)'),
    placed = json('REGIONS.flatMap(r => r.sites)');
  check(
    'every site is in a region',
    !all.filter(k => !placed.includes(k)).length,
    all.filter(k => !placed.includes(k))
  );
  check('and in one only', new Set(placed).size === placed.length);
  const css = fs.readFileSync(path.join(__dirname, '../src/ui/card-rack.css'), 'utf8'),
    blank = json('REGIONS.map(r => r.key)').filter(k => !css.includes(`[data-region='${k}']`));
  check('every region has a picture', !blank.length, blank);

  await P.click('CUSTOM FLIGHT');
  check('it opens on the regions, with that of the picked site marked', P.run('menuPg') === 'region' && marked('regions') === 'southeast');
  const seen = [];
  for (const r of json('regionList()').filter(r => r.sites.length > 1)) {
    await P.click(`#regions [data-region=${r.key}]`);
    if (P.run('menuPg') === 'site' && shown('worlds').join() === r.sites.join()) seen.push(...r.sites);
    await P.click('#btnStepBack');
  }
  const single = json('regionList()').filter(r => r.sites.length === 1);
  check('each region shows its own sites', seen.length === all.length - single.length, seen);
  check('looking changed neither the site nor the glider', P.run('worldKey + GL.key') === 'lookoutfalcon', P.run('worldKey + GL.key'));

  await P.click('Swiss Alps');
  check(
    'no site is picked there yet: no NEXT, no text of another site',
    !marked('worlds') && !P.shows('#btnStepNext') && !P.shows('#worldBlurb')
  );
  await P.click('M\u00fcrren');
  check('picking a site goes on to the flight type', P.run('menuPg + worldKey') === 'typemurren', P.run('menuPg + worldKey'));
  await P.click('#btnStepBack');
  check('BACK: its site page, with its text and NEXT', marked('worlds') === 'murren' && P.shows('#btnStepNext') && P.shows('#worldBlurb'));
  await P.click('#btnStepBack');
  await P.click('Rio de Janeiro');
  check('a region with one site goes straight on', P.run('menuPg + worldKey') === 'typerio', P.run('menuPg + worldKey'));
  await P.click('#btnStepBack');
  check('and BACK leads to the regions', P.run('menuPg') === 'region' && marked('regions') === 'rio');
  await P.click('Utah');
  await P.click('#btnStepBack');
  await P.click('#btnStepBack');
  await P.click('CUSTOM FLIGHT');
  check('opened again, the picked site\u2019s region is marked', marked('regions') === 'rio', marked('regions'));
  check('no errors', !P.errors.length, P.errors);
  process.exit(failed ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
