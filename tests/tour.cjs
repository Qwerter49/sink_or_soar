/* The Tour, career mode's end game (src/modes/tour.js, src/ui/tour-ui.js, src/ui/rival-words.js): entering a comp, its days, what the rivals say, the points, the
   records, bets, the Final, NEXT SEASON, dropping out, and Florida.
   Run: node tests/tour.cjs
   Uses: page.cjs, three (npm install). What it can't show: how it looks, how hard the pilots are to beat for a person. */
'use strict';
const { open } = require('./page.cjs');

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}

(async () => {
  const P = open({ tour: true }),
    j = code => JSON.parse(P.run(`JSON.stringify(${code})`)),
    save = () => j('SW.career.progress()'),
    tag = () => P.text('#ccTag'),
    press = async words => {
      P.run(`[...$('ccBtns').children].find(b => b.textContent.startsWith(${JSON.stringify(words)})).click()`);
      await P.wait(1);
    };
  P.run(`SW.pilot.name() || store.set('callsign', 'Test')`);
  // Reads everybody's cards until a page of ours or none is up. Returns who spoke
  async function hear(until) {
    const said = [];
    for (let i = 0; i < 60 && P.run('SW.careerUi.open()') && !until.test(tag()); i++) {
      const who = P.text('#ccTitle');
      if (said[said.length - 1] !== who) said.push(who);
      P.run(`$('ccBtns').firstElementChild.click()`);
      await P.wait(0.5);
    }
    return said;
  }
  async function jump(key) {
    P.run(`SW.career.dev.jump('${key}'); SW.fullDay.forgetCareer(); SW.careerUi.fly()`);
    await P.wait(3);
    await hear(/^$/);
    await P.wait(1);
  }
  async function enter(kind = 'sport') {
    P.run(`SW.careerUi.page('events'); document.querySelector('[data-act="enter:${kind}"]').click()`);
    await P.wait(2);
    return hear(/^DAY \d/);
  }
  // Land the day's flight: goal: in how many s, or 0 for a landing short of it
  async function flyDay(goal) {
    await press('FLY DAY');
    await P.wait(60, "state === 'ready' || state === 'flying'");
    P.run(`FF.air = 1800; S.airT = 60; SW.xc.started = true; elapsed = rivalT = ${goal ? goal + 180 : 900};
      ${goal ? `SW.xc.reachedGoal = true; SW.xc.goalTime = ${goal}; SW.xc.next = SW.xc.points.length - 1;` : ''}
      S.landKind = 'firm'; S.pos.set(E.world.lz.x, E.groundAt(E.world.lz.x, E.world.lz.z) + 2.7, E.world.lz.z); state = 'flying'; land()`);
    await P.wait(30, "!document.getElementById('result').hidden");
    await P.wait(1);
  }

  /* ---------- The rules ---------- */
  check(
    'short seasons: 6 days in the sport class, 11 in the open one',
    j(`['sport', 'open'].map(c => SW.tour.STOPS[c].map(q => q.days).join())`).join(' ') === '1,2,3 1,3,7',
    j('SW.tour.STOPS')
  );
  check(
    'every course of every comp exists at its site',
    P.run(`['sport', 'open'].every(c => SW.tour.STOPS[c].every((q, i) => [1, 2, 3, 4, 5].every(n => { const s = { day: 1, tour: null }; SW.tour.of(s)[c].n = n; SW.tour.of(s)[c].stop = i;
      const e = SW.tour.eventOf(s, c); return e.tasks.length === q.days && e.tasks.every(([w, k]) => SW.worlds[w].xcTasks[k]); })))`)
  );
  check(
    'the long ones pay the most Tour points',
    P.run('Object.values(SW.tour.STOPS).every(l => l.every((q, i) => !i || (q.weight > l[i - 1].weight && q.days > l[i - 1].days)))')
  );
  check(
    'each of the six has words for every moment',
    P.run(
      `(() => { const L = SW.rivalWords.LINES, k = Object.keys(L.mara).sort().join(); return Object.values(L).every(x => Object.keys(x).sort().join() === k && Object.values(x).every(l => l.length)); })()`
    )
  );

  /* ---------- A first comp ---------- */
  await jump('tour');
  check(
    'the events are the next comp of the Tour',
    j('SW.career.events()').some(e => /Season Opener, sport/.test(e.name) && e.price === 50 && !e.why),
    j('SW.career.events()')
  );
  const money = save().money;
  const said = await enter();
  check('no cards before a flight: Mara says hello on the page of the day', !said.length && /Mara\. I won this/.test(P.text('#ccBody')), [
    said,
    P.text('#ccBody')
  ]);
  check('...which says how a season works', /3 comps make a season/.test(P.text('#ccBody')), P.text('#ccBody'));
  check('then the day: one course, FLY and DROP OUT', tag() === 'DAY 1 OF 1' && P.text('#ccBtns').includes('DROP OUT'), tag());
  check('it costs $50', save().money === money - 50, [money, save().money]);
  await flyDay(600);
  check('a goal in ten minutes wins the day and the comp', P.text('#resTitle') === 'You won', P.text('#resTitle'));
  let s = save();
  check(
    '100 Tour points for it, and the others have theirs',
    s.tour.sport.pts.YOU === 100 && Object.keys(s.tour.sport.pts).length === 11,
    s.tour.sport
  );
  check(
    'a record against each of the ten',
    Object.values(s.tour.vs).length === 10 && Object.values(s.tour.vs).every(v => v.w === 1 && v.l === 0 && v.run === 1),
    s.tour.vs
  );
  check('the first prize is $300, a line of its own', /Comp prize\+\$300/.test(P.text('#resTable')), P.text('#resTable'));
  check(
    '...and the results start with the standings, what changed and the money, not with a paragraph',
    /WHAT CHANGED.*Tour points\+100.*MONEY.*In the bank/s.test(P.text('#resTable')) && P.text('#resSub').length < 100,
    P.text('#resSub')
  );
  check('the results show the Tour', /THE TOUR AFTER 1 OF 3/.test(P.text('#resTable')), P.text('#resTable'));
  const after = await hear(/^$/);
  check('one of them has something to say about it, on one card', after.length === 1, after);
  await P.click('#btnAgain');
  await P.wait(3);
  await hear(/^$/);
  check(
    'and back to daily flying at Lookout',
    P.run(`state === 'setup' && worldKey === 'lookout' && !SW.career.event()`),
    j('[state, worldKey]')
  );
  check(
    'the next comp can wait, and begins in three days at the earliest',
    /Begins in/.test(j('SW.career.events()').find(e => e.kind === 'sport').why),
    j('SW.career.events()')
  );
  P.run(`SW.careerUi.page('tour')`);
  check(
    'the standings page',
    /You are 1st with 100 points/.test(P.text('#ccGoal')) && /NEXT SEASON/.test(P.text('#ccBody')),
    P.text('#ccGoal')
  );

  /* ---------- Next season ---------- */
  for (let i = 0; i < 2; i++) P.run(`document.querySelector('[data-act="cut:1"]').click()`);
  s = save();
  check(
    'NEXT SEASON: everybody from zero, the records stay',
    s.tour.sport.n === 2 && s.tour.sport.stop === 0 && !Object.keys(s.tour.sport.pts).length && s.tour.vs.MARA.w === 1,
    s.tour
  );
  check('...and it is no season won', s.tour.won.sport === 0 && s.tour.past[0].cut === 1, s.tour.past);
  check('...nor offered before the first comp of the new one', !/NEXT SEASON/.test(P.text('#ccBody')));
  P.run('SW.careerUi.close()');

  /* ---------- Two days, at Henson's, with a bet ---------- */
  P.run(
    `{ const s = SW.career.progress(); s.tour.next = 0; s.tour.sport.stop = 1; SW.tour.STARS.forEach(n => (s.tour.told.met[n] = 1)); store.set('career', JSON.stringify(s)); } Math.random0 = Math.random; Math.random = () => 0.01`
  );
  const cards = await enter();
  check(
    'Lia offers a bet on the page of the day',
    !cards.length && /Lia/.test(P.text('#ccBody')) && /BET \$/.test(P.text('#ccBtns')),
    P.text('#ccBtns')
  );
  await press('BET');
  P.run('Math.random = Math.random0');
  s = save();
  check('Lia bets, 5% of your money, paid at once', s.tour.bet && s.tour.bet.who === 'LIA' && s.tour.bet.stake >= 100, [
    s.money,
    s.tour.bet
  ]);
  check('at Henson’s Gap, without a membership', P.run(`worldKey === 'hensons'`) && !s.hensons, j('worldKey'));
  check('the page names the bet', /Your bet: \$\d+ that you finish ahead of Lia/.test(P.text('#ccBody')), P.text('#ccBody'));
  await flyDay(0);
  check('after a day short of goal somebody talks', P.run('SW.careerUi.open()'), P.text('#ccTitle'));
  await hear(/^$/);
  check('the button flies day 2', P.text('#btnAgain') === 'FLY DAY 2', P.text('#btnAgain'));
  await P.click('#btnAgain');
  await P.wait(3);
  await hear(/^DAY \d/);
  check('day 2 shows the standings', tag() === 'DAY 2 OF 2' && /Mara/.test(P.text('#ccBody')), [tag(), P.text('#ccBody')]);
  const before = save().money;
  await press('DROP OUT');
  await press('TAP AGAIN');
  s = save();
  check(
    'dropping out: the others fly on, and the comp counts',
    /YOU DROPPED OUT/.test(tag()) && s.tour.sport.stop === 2 && s.event.over && !s.tour.bet,
    [tag(), s.event]
  );
  check('the bet is settled', /The bet: you (win|lose)/.test(s.event.over) && s.money >= before, s.event.over);
  await press('BACK TO LOOKOUT');
  await P.wait(3);
  await hear(/^$/);

  /* ---------- The Final ---------- */
  await jump('tourFinal');
  const t0 = save().tour;
  check('the jump: two comps of the open class are flown', t0.open.stop === 2 && t0.open.places.length === 2, t0.open);
  await enter('open');
  check('seven days', tag() === 'DAY 1 OF 7', tag());
  P.run(`SW.career.edit(s => (s.tour.open.pts.YOU = 5000))`);
  const words = P.run(
    `SW.career.eventOver(1, true, ['YOU', ...SW.tour.FIELD].map((name, i) => ({ name, pts: 7000 * (11 - i), you: !i })))`
  );
  s = save();
  check(
    'won with the most points: champion, and $1,200 on top',
    /Tour champion.*\$1200/.test(words) && s.tour.won.open === 1 && s.tour.past[0].champ === 'YOU',
    [words, s.tour.past]
  );
  check('season 2 is ready', s.tour.open.n === 2 && s.tour.open.stop === 0, s.tour.open);
  check('asked again: the same words, counted once', P.run('SW.career.eventOver(1, true)') === words && save().tour.won.open === 1);
  P.run(`SW.careerUi.flyAnew ? 0 : 0; toMenu(); SW.careerUi.fly()`);
  await P.wait(3);
  await hear(/^$/);
  P.run('SW.career.edit(s => (s.tour.next = 0))');
  await enter('open');
  const skills = j(`SW.rivals.PILOTS.map(p => [p.skill, SW.tour.skillOf(p.name, p.skill)])`);
  check(
    'after a season you won they all fly better',
    skills.every(([was, is]) => is > was && is < 0.99),
    skills
  );
  check('outside the Tour they fly as ever', P.run(`toMenu(); SW.tour.skillOf('LIA', 0.85) === 0.85`));

  /* ---------- Florida ---------- */
  P.run(
    `{ const s = SW.career.progress(); s.event = null; s.tour.next = 0; s.tour.sport.stop = 5; s.money = 5000; store.set('career', JSON.stringify(s)); } SW.careerUi.fly()`
  );
  await P.wait(3);
  await hear(/^$/);
  await enter();
  if (!P.run('!!SW.worlds.paradise'))
    // (production, where Florida's map is off)
    check(
      'without Florida its comp is the Three Day Open at Henson’s Gap',
      P.run(`worldKey === 'hensons'`) && tag() === 'DAY 1 OF 3' && !/Florida|Swamp|Paradise/.test(P.text('#careerCard')),
      [j('worldKey'), tag(), P.text('#careerCard')]
    );
  else {
    check(
      'a season from when they were longer goes on with its last comp, the Green Swamp Open: Florida, three days',
      P.run(`worldKey === 'paradise'`) && tag() === 'DAY 1 OF 3',
      [j('worldKey'), tag()]
    );
    await press('FLY DAY');
    await P.wait(90, 'SW.careerUi.open()');
    await P.wait(1);
    check(
      'before the first tow there, Bev draws the field',
      P.text('#ccTitle') === 'Bev' && !!P.run(`!!$('ccBody').querySelector('svg.chalk')`),
      P.text('#ccTitle')
    );
    P.run(`$('ccBtns').lastElementChild.click()`); // (SKIP)
    await P.wait(90, "['ready', 'flying', 'launch'].includes(state)");
    await P.wait(2);
    check(
      'on the cart, with the other pilots in the task',
      P.run('SW.aerotow.on() && !SW.xc.solo() && isComp()'),
      j('[state, mode, SW.xc.key, SW.aerotow.on()]')
    );
  }
  console.log(failed ? `${failed} FAILED` : 'ALL OK');
  process.exit(failed ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
