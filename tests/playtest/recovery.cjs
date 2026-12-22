/* Recovery days in competitions (SOS-175): crashes on chosen days, each made with a set impact (a whack at ~11 m/s snaps a tube with no
   injury; into the ground at ~12 m/s injures and breaks the frame; ~25 m/s totals the glider), then reads what the competition did:
   the days missed, who flew them, the next day to fly, the result screen's lines and the competition page.
   Run: xvfb-run -a node recovery.cjs <game folder> <picture folder> <part> [saved state file]
   Parts: tube5 (5 days: a tube on day 1, then a whack right after coming back), injury7 (7 days: injured on day 2, END while out),
   cross14 (14 days: injured on day 6, the missed days cross to Henson's Gap), late7 (injured on day 6 of 7: the end, cleanly),
   totaled5 (5 days: glider destroyed on day 2), save (5 days: a tube on day 2, then the saved state written to the file), reopen (opens
   the game with that file's saved state and reads the competition). One part per run (the page's scripts share Node's global scope).
   Uses: playtest.cjs, look.cjs. */
'use strict';
const fs = require('fs'),
  { start } = require('./playtest.cjs'),
  { launch } = require('./look.cjs');
const [root, out, part = 'tube5', file = '/tmp/recovery-save.json'] = process.argv.slice(2);
const storage = part === 'reopen' ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const P = start({ root, out, saved: { glider: 'falcon', windLevel: 1 }, storage });
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
const say = (...a) => console.log(...a);
const oneLine = t => t.replace(/\n+/g, ' | ');
const page = () => oneLine(P.screenText('[data-page=comp]').replace(/HOW IT WORKS[\s\S]*/, ''));
const state = () =>
  P.run(`JSON.stringify({ day: SW.comp.day + 1, of: SW.comp.nDays(), site: SW.comp.taskWorld(), over: SW.comp.over(), out: SW.comp.out(),
    days: SW.comp.days.map(d => d.rows.filter(r => r.sat).map(r => r.name + ' ' + r.status).join(', ') || '-') })`);
// Fly today's day to the result screen: kind 'end' (give it up), or a crash of 'tube', 'injury' or 'totaled'.
async function flyDay(kind) {
  P.tick(4, "state === 'ready'");
  P.tick(1);
  launch(P);
  P.tick(8);
  if (kind === 'end') P.run("$('btnEnd').click()");
  else
    P.run(
      `(() => { const cause = '${kind === 'tube' ? 'whack' : 'ground'}', v = ${kind === 'tube' ? 11 : kind === 'injury' ? 12 : 25};
        S.pos.y = E.groundAt(S.pos.x, S.pos.z) + 1.5; S.vel.set(0, -v, 0); S.vdir.set(0, -1, 0); S.v = v; S.injured = false;
        crashCause = cause; crash(); })()`
    );
  P.tick(6, "!document.getElementById('result').hidden");
  P.tick(2);
  say(
    `  ${kind}: tier ${P.run('S.crashTier')} | ${oneLine(P.screenText('#resSub'))} | ${P.run("$('resTag').textContent")} | button ${P.run("$('btnAgain').textContent")}`
  );
}
const next = async () => {
  await P.click(P.run("document.getElementById('btnAgain').textContent"));
  P.tick(4, "state === 'ready'");
};
async function newComp(len, site = 'Lookout') {
  P.tick(0.5);
  await P.click('COMPETITION');
  await P.click(len);
  await P.click(site);
  await P.click('START');
}
(async () => {
  if (part === 'tube5') {
    await newComp('5 days');
    await flyDay('tube');
    say('after day 1:', state());
    await next();
    say('next launch:', state());
    await flyDay('tube');
    say('after a second crash right after coming back:', state());
  } else if (part === 'injury7') {
    await newComp('7 days');
    await flyDay('end');
    await next();
    await flyDay('injury');
    say('after day 2:', state());
    P.run("result.hidden = true; menu.hidden = false; menuPage('comp')");
    P.tick(0.5);
    say('comp page:', page());
    await P.click('END');
    await P.click('TAP AGAIN'); // (END asks for a second tap)
    P.tick(0.5);
    say('after END:', page(), state());
  } else if (part === 'cross14') {
    await newComp('14 days');
    for (let d = 1; d <= 5; d++) {
      await flyDay('end');
      await next();
    }
    await flyDay('injury');
    say('after day 6:', state());
    await next();
    say('next launch:', state(), 'loaded site', P.run('E.world.key'));
  } else if (part === 'late7') {
    await newComp('7 days', 'Henson');
    for (let d = 1; d <= 5; d++) {
      await flyDay('end');
      await next();
    }
    await flyDay('injury');
    say('after day 6 of 7:', state());
    P.run("result.hidden = true; menu.hidden = false; menuPage('comp')");
    P.tick(0.5);
    say('comp page:', page());
  } else if (part === 'totaled5') {
    await newComp('5 days');
    await flyDay('end');
    await next();
    await flyDay('totaled');
    say('after day 2:', state());
    P.run("result.hidden = true; menu.hidden = false; menuPage('home')");
    P.tick(0.5);
    say('home:', oneLine(P.screenText('.usaPick')));
  } else if (part === 'save') {
    await newComp('5 days');
    await flyDay('end');
    await next();
    await flyDay('tube');
    say('after day 2:', state());
    const ls = P.run('JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])))');
    fs.writeFileSync(file, ls);
  } else if (part === 'reopen') {
    P.tick(0.5);
    say('home:', oneLine(P.screenText('.usaPick')));
    P.run("menu.hidden = false; menuPage('comp')");
    P.tick(0.5);
    say('reopened:', page(), state());
  }
  P.shot('recovery-' + part);
})();
