/* Competition play-through: the competition page's choices, a 14-day competition across the change of site after day 7, END on the
   competition page, an injury on day 3 (you miss days 4 to 6 while the others fly them, both sites), the 5- and 7-day competitions at both sites, and
   competitions saved by an older build (their task lists kept) with END on the home page. Days are ended from the ramp (the END flight
   button), so it is quick; it checks the competition, not the flying.
   Run: xvfb-run -a node comps.cjs <game folder> <picture folder> [all | switch | injury | kinds | old]
   ('old' runs on its own, since it starts the game with saved competitions; 'all' is the other four.)
   Uses: playtest.cjs. */
'use strict';
const { start } = require('./playtest.cjs');
const say = (...a) => console.log(...a);
const oneLine = t => t.replace(/\n+/g, ' | ');

async function main() {
  const [root, out, part = 'all'] = process.argv.slice(2);
  if (part === 'old') return oldSaves(root, out); // (one game per run: the page's scripts share Node's global scope)
  const P = start({ root, out, saved: { glider: 'falcon', windLevel: 1 } });
  if (P.errors.length) say('Scripts that failed to load:\n' + P.errors.join('\n'));
  P.tick(0.5);
  const page = () => oneLine(P.screenText('[data-page=comp]').replace(/HOW IT WORKS[\s\S]*/, ''));
  const now = () =>
    P.run(
      `JSON.stringify({ state, site: E.world.key, kind: SW.compKind, day: SW.comp.day + 1, of: SW.comp.nDays(), task: SW.xc.task && SW.xc.task.name })`
    );
  const endDay = () => {
    P.tick(1);
    P.run("$('btnEnd').click()"); // (hidden on a competition day; the same as giving the day up)
    P.tick(3, "!document.getElementById('result').hidden");
    P.tick(2);
  };
  const nextDay = async () => {
    await P.click(P.run("document.getElementById('btnAgain').textContent"));
    P.tick(4, "state === 'ready'");
    P.tick(1);
  };
  await P.click('COMPETITION');
  say('Competition page:', page());
  if (part === 'all' || part === 'switch') {
    await P.click('14 days');
    say('14 days:', page());
    await P.click('START');
    P.tick(2);
    say('day 1', now());
    for (let d = 1; d <= 7; d++) {
      endDay();
      say(
        'after day',
        d,
        oneLine(P.screenText('#result')).slice(0, 80),
        '| button',
        P.run("document.getElementById('btnAgain').textContent")
      );
      await nextDay();
      say('  ', now());
    }
    P.shot('comp-day-8-hensons');
    P.run("$('btnMenu').click()");
    P.tick(1);
    say('home:', oneLine(P.screenText('.usaPick')));
    await P.click('CONTINUE COMP');
    say('page:', page());
    await P.click('END');
    say('after one tap on END:', P.run("document.getElementById('btnCompEnd').textContent"));
    await P.click('TAP AGAIN');
    P.tick(0.5);
    say('after the second tap:', page());
  }
  if (part === 'all' || part === 'injury') {
    P.run("menuPage('comp')");
    await P.click('14 days');
    await P.click('START');
    P.tick(2);
    for (let d = 1; d <= 2; d++) {
      endDay();
      await nextDay();
    }
    say('before the injury', now());
    P.run("S.injured = true; S.airT = 5; crashCause = 'lawndart'; state = 'crashed'; showResult('crash')");
    P.tick(2);
    say('result:', oneLine(P.screenText('#result')).slice(0, 1500));
    say(
      'days saved (site:task:pilots in goal):',
      P.run("JSON.stringify(SW.comp.days.map(d => d.w + ':' + d.task + ':' + d.rows.filter(r => /GOAL/.test(r.status)).length))")
    );
    P.run("$('btnMenu').click()");
    P.tick(1);
    say('home:', oneLine(P.screenText('.usaPick')));
  }
  if (part === 'all' || part === 'kinds') {
    P.run("menuPage('comp')");
    for (const k of ['5 days', '7 days'])
      for (const site of ['Lookout', 'Henson']) {
        await P.click(k);
        await P.click(site);
        say(k, site + ':', P.run('JSON.stringify(Array.from({ length: selObj().nDays() }, (_, i) => selObj().task(i)[1]))'));
      }
  }
}

// Two competitions saved by an older build (5 days at Lookout, 6 at Henson's Gap, no task list of their own): both continue as they were.
async function oldSaves(root, out) {
  const day = n => ({
    task: 'x',
    rows: [
      { name: 'YOU', pts: 1000 * n, status: '' },
      { name: 'JONAS', pts: 2000, status: '' }
    ]
  });
  const P = start({
    root,
    out,
    storage: {
      'comp.sport.v1.hensons': { day: 2, days: [day(1), day(2)], order: ['JONAS', 'YOU'] },
      'comp.v1': { day: 3, days: [day(1), day(1), day(1)], order: [] },
      'comp.last': 'hensons:sport'
    }
  });
  P.tick(0.5);
  say(
    'old saves:',
    P.run(`(() => { const a = SW.compOf('t5', 'sport', 'hensons'), b = SW.compOf('t5', 'open', 'lookout');
    return 'Henson\\'s sport: day ' + (a.day + 1) + ' of ' + a.nDays() + ', Lookout open: day ' + (b.day + 1) + ' of ' + b.nDays(); })()`)
  );
  say('home:', oneLine(P.screenText('.usaPick')));
  await P.click('END');
  await P.click('TAP AGAIN');
  say('after END on the home page:', oneLine(P.screenText('.usaPick')));
}
main();
