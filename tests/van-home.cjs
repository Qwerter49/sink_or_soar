/* The van you live in, in career mode (src/ui/van-home.js): the day begins in it, everything in it opens its page, the clock stands still, food and rest
   do what they say, and you can go out and in again.
   Run: node tests/van-home.cjs
   Uses: page.cjs, three (npm install). What it can't show: how it looks. */
'use strict';
const { open } = require('./page.cjs');

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}

(async () => {
  const P = open({
    van: true,
    phone: false,
    saved: { world: 'lookout', mode: 'free', glider: 'falcon', dayWeather: 'steady', windLevel: 2 }
  });
  const inside = () => P.run('SW.vanHome.inside()'),
    s = () => JSON.parse(P.run('JSON.stringify(SW.career.look())')),
    hour = () => P.run('SW.day.hour'),
    title = () => P.text('#ccTitle'),
    tag = () => P.text('#ccTag'),
    use = async key => (P.run(`SW.vanHome.use('${key}')`), P.wait(0.3)),
    shut = async () => (P.run('SW.careerUi.close()'), P.wait(0.3));
  P.run(`SW.pilot.name = () => 'Tester';
    SW.career.dev.jump('free');
    {
      const s = SW.career.progress();
      for (const k of 'welcome h1 h2 mountain daily ten thermals aero monkey vario free sport3 weekend xc comps promoted solo tow hensons gift'.split(' ')) s.seen[k] = 1;
      delete s.seen.van;
      Object.assign(s, { energy: 100, money: 500 });
      store.set('career', JSON.stringify(s));
    }
    SW.fullDay.forgetCareer();
    SW.careerUi.fly();`);
  await P.wait(60, "state === 'setup'");
  check('your eyes open as you wake up', P.run(`!$('eyelids').hidden && $('eyelids').classList.contains('waking') && !SW.careerUi.open()`));
  await P.wait(3.5);
  check('...and are open', P.run(`$('eyelids').hidden`));
  check('the day begins in the van', inside());
  const said = [];
  for (let i = 0; i < 8 && P.run('SW.careerUi.open()'); i++) {
    said.push(P.text('#ccBody'));
    P.run(`$('ccBtns').lastElementChild.click()`);
    await P.wait(8);
  }
  check('Dusty tells you about it on one card, once', new Set(said).size === 1 && /Nice van/.test(said[0]) && !!s().seen.van, said);
  await P.wait(1);
  check('no buttons of the set-up area in there', P.run(`$('setup').hidden && !$('van').hidden`));
  const h = hour();
  await P.wait(30);
  check('the clock stands still in there', hour() === h, [h, hour()]);
  check('it says that you have not heard the weather', /weather/.test(P.text('#vanPlan')), P.text('#vanPlan'));

  const opens = {
    radio: /Today at/,
    stove: /Something hot/,
    bed: /Lie down/,
    work: /./,
    map: /Where to fly|Henson/,
    book: /./,
    phone: /What/,
    gear: /of 15/
  };
  for (const [key, words] of Object.entries(opens)) {
    await use(key);
    if (P.run(`!!$('ccBody').querySelector('.talk')`)) {
      // (somebody has a word about it first: one card, then its page)
      for (let i = 0; i < 2; i++) (await P.wait(8), P.run(`if ($('ccBody').querySelector('.talk')) $('ccBtns').children[0].click()`));
    }
    check(`${key} opens its page`, P.run('SW.careerUi.open()') && words.test(title()), [tag(), title()]);
    check('...with no undefined in it', !/undefined|NaN|null/.test(P.text('#ccBody')), P.text('#ccBody'));
    if (key === 'radio') check('...with when to fly before the hours', /^When to fly/.test(P.text('#ccBody').trim()));
    await shut();
  }
  await P.wait(1);
  check('the line at the bottom says when to fly now', /When to fly: /.test(P.text('#vanPlan')), P.text('#vanPlan'));

  await use('stove');
  let was = s(),
    at = hour();
  P.run(`$('ccBody').querySelector('[data-act="eat:coffee"]').click()`);
  await P.wait(0.5);
  check(
    'coffee: 10 energy, $2, 10 minutes',
    s().energy === was.energy + 10 && s().money === was.money - 2 && Math.abs(hour() - at - 1 / 6) < 0.02,
    [s().energy - was.energy, s().money - was.money, hour() - at]
  );
  check('...once a day', P.run(`$('ccBody').querySelector('[data-act="eat:coffee"]').disabled`));
  await shut();
  await use('bed');
  at = hour();
  was = s();
  P.run(`$('ccBody').querySelector('[data-act="rest:1"]').click()`);
  await P.wait(1);
  check('an hour of rest', Math.abs(hour() - at - 1) < 0.05 && s().energy > was.energy, [hour() - at, s().energy - was.energy]);
  await shut();

  await use('door');
  for (let i = 0; i < 3 && P.run('SW.careerUi.open()'); i++) (P.run(`$('ccBtns').children[0].click()`), await P.wait(8));
  await P.wait(1);
  check('out of the door', !inside() && P.run(`state === 'setup' && !$('setup').hidden`));
  const stand = JSON.parse(P.run('JSON.stringify({ at: setupWalk.at, van: { x: E.world.setup.van.x, z: E.world.setup.van.z } })'));
  check('you stand beside the van', Math.hypot(stand.at.x - stand.van.x, stand.at.z - stand.van.z) < 3, stand);
  check(
    '...and can walk away',
    P.run(
      `[0, 1, 2, 3].some(q => setupWalk.free(setupWalk.at.x + 0.5 * Math.cos(q * 1.57), setupWalk.at.z + 0.5 * Math.sin(q * 1.57), setupWalk.at))`
    )
  );
  check('weather, rest and the end of the day are not out here', P.run(`$('btnWeather').hidden && $('btnDayEnd').hidden`));
  check(
    'the ramp and the van are tags in the scene, not buttons',
    P.run(`$('btnToRamp').hidden && $('btnToVan').hidden && ['ramp', 'van'].every(k => !document.querySelector('.setupTag.' + k).hidden)`)
  );
  // Tags on your gliders, the used ones and the gear; away from them one at the side
  const places = () =>
    JSON.parse(
      P.run(
        `JSON.stringify([...document.querySelectorAll('.setupTag.place')].filter(b => !b.hidden).map(b => b.firstElementChild.textContent))`
      )
    );
  check('the gliders and the gear are pointed out', places().length > 0, places());
  for (const [i, name] of ['the used gliders', 'the gear', 'your gliders'].entries()) {
    P.run(`document.querySelectorAll('.setupTag.place')[${i}].click()`);
    await P.wait(1);
    check(
      `a press on the tag takes you to ${name}, where you can walk on`,
      P.run(`setupWalk.free(setupWalk.at.x, setupWalk.at.z, setupWalk.at)`) && !places().includes('Gliders & gear'),
      [P.run('JSON.stringify(setupWalk.at)'), places()]
    );
  }
  P.run('SW.vanHome.stepOut()');
  await P.wait(0.5);
  at = hour();
  await P.wait(10);
  check('the clock runs out here', hour() > at);
  check('SPEED UP THE DAY is out here', P.shows('#btnDayRush'));
  at = hour();
  P.run(`$('btnDayRush').dispatchEvent({ type: 'pointerdown', preventDefault() {}, stopPropagation() {} })`);
  await P.wait(1);
  P.run(`window.dispatchEvent({ type: 'pointerup', preventDefault() {}, stopPropagation() {} })`);
  check('...and held, it runs fast', hour() - at > 0.3, hour() - at);
  P.run(`document.querySelector('.setupTag.van').click()`);
  await P.wait(1);
  check('the van’s tag takes you back in', inside());

  const { day } = s();
  await use('bed');
  P.run(`$('ccBody').querySelector('[data-act="end:1"]').click()`);
  await P.wait(3);
  check('ending the day from the bed shows the results', P.run('state') !== 'setup' || P.run('SW.careerUi.open()'), [
    P.run('state'),
    title()
  ]);
  for (let i = 0; i < 6 && !(s().day > day && inside() && P.run(`state === 'setup'`)); i++) {
    // (on through the results: how you sleep, then the next day)
    P.run(`{
      const rest = !$('careerCard').hidden && $('ccBody').querySelector('[data-act="rest:night"]');
      if (rest) rest.click();
      else if (SW.careerUi.open()) $('ccBtns').lastElementChild.click();
      else if (state !== 'setup') $('btnAgain').click();
    }`);
    await P.wait(6);
  }
  check('you wake up in the van the next morning', s().day === day + 1 && inside() && hour() < 8, [
    day,
    s().day,
    inside(),
    hour(),
    P.run('state')
  ]);
  // Cards: what is due waits at the thing it is about, and a weather lesson is one card as you wake up and one as you step out
  check(
    'every card of the mountain days waits in the van',
    P.run(
      `'daily gift tow ten thermals aero monkey vario free sport3 weekend xc comps promoted open alps'.split(' ').every(SW.vanHome.keeps)`
    )
  );
  const pages = JSON.parse(
    P.run(`{
      const s = SW.career.progress();
      s.wxDone = {}; delete s.seen.ridge;
      store.set('career', JSON.stringify(s));
      const was = SW.careerWeather.today;
      SW.careerWeather.today = () => SW.careerWeather.LESSONS.find(l => l.key === 'ridge');
      const T = SW.talkWords, all = [T.morning(() => {}), T.radio(() => {}), T.outside(() => {}), T.outside(() => {})].map(p => p.map(q => q.text));
      SW.careerWeather.today = was;
      JSON.stringify(all)
    }`)
  );
  check('a weather lesson: one card in the morning, one at the door, each once', pages.map(p => p.length).join() === '1,0,1,0', pages);
  // The evening after the school's last flight: Dusty looks back on it, then you wake up in the van
  P.run(`toMenu(); SW.career.dev.jump('daily');
    { const s = SW.career.progress(); s.night = true; delete s.seen.van; delete s.seen.debrief; store.set('career', JSON.stringify(s)); }
    SW.fullDay.forgetCareer();
    SW.careerUi.fly();`);
  await P.wait(1);
  const eve = [P.text('#ccBody')];
  check('the debrief comes before the night', P.run('SW.career.card()') === 'debrief' && /school done/.test(eve[0]), eve);
  for (let i = 0; i < 4 && P.run(`SW.career.card() === 'debrief'`); i++) {
    P.run(`$('ccBtns').lastElementChild.click()`);
    await P.wait(0.5);
    eve.push(P.text('#ccBody'));
  }
  check(
    '...and ends with "Cya in the morning!"',
    eve.some(t => /Cya in the morning!/.test(t)),
    eve
  );
  await P.wait(60, 'SW.vanHome.inside()');
  check('then you wake up in the van, and it is not told again', inside() && !!s().seen.debrief && !s().night, s().seen);
  check('no errors', !P.errors.length, P.errors);
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();
