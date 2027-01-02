/* The temperature of a Full day, the weather report, and a pilot who gets cold (src/sim/temperature.js, src/modes/forecast.js, src/sim/cold.js; docs/FULL-DAY.md,
   "Temperature and cold" and "The weather report"): the curve of the day, the glass-off on warm days only, how much of a report is right, what the clothes
   do and what the cold takes from the controls; then on the real page: the report as the day begins, and the shop.
   Run: node tests/temperature.cjs
   Uses: harness.cjs, page.cjs. What it can't show: how the ice looks (tests/playtest) and how numb hands feel. */
'use strict';
let bad = 0;
const check = (what, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
};
const pct = share => `${Math.round(100 * share)}%`;

if (process.argv[2] === 'page') page().then(() => process.exit(bad ? 1 : 0));
else {
  air();
  bad += require('child_process').spawnSync(process.execPath, [__filename, 'page'], { stdio: 'inherit' }).status ? 1 : 0; // (one page for each process)
  process.exit(bad ? 1 : 0);
}

function air() {
  const H = require('./harness.cjs')();
  H.errors.forEach(e => check(`LOAD ERROR ${e}`, false));
  // 1. The temperature
  H.run(`var seeded = n => { let a = n >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
    var T = SW.temperature, dice = seeded(3), highs = Array.from({ length: 5000 }, () => T.draw('chance', dice));`);
  const day = [7, 9, 11, 13, 14, 16, 18, 20].map(h => H.run(`T.atLaunch(74, ${h})`));
  check(`at launch at 7, 9, 11, 1, 2, 4, 6 and 8: ${day.map(Math.round).join(', ')} °F`, day.every((t, i) => !i || (i < 4 ? t > day[i - 1] : t <= day[i - 1])) && day[3] === 74); // prettier-ignore
  check('3.6 degrees less for every 1,000 ft', Math.abs(H.run('T.higher(70, 1000 * 0.3048)') - 66.4) < 1e-9);
  const warm = H.run('highs.filter(T.warm).length / highs.length');
  check(`${pct(warm)} of the days are warm enough for a glass-off`, warm > 0.6 && warm < 0.85);
  const glass = (high, plan) => H.run(`SW.day.high = ${high}; SW.day.weather = ${plan}; SW.day.at(18.75).glass`),
    grown = 'SW.dayWeather.draw("develops", seeded(5))';
  check('a glass-off on a warm day, none on a cool one', glass(80, 'null') === 1 && glass(60, 'null') === 0);
  check(
    'none after over-development either, also when the sky opens again',
    H.run(`[...Array(40).keys()].map(n => SW.dayWeather.draw('develops', seeded(n)))
      .every(p => (SW.day.weather = p, SW.day.at(18.75).glass === 0 && SW.day.at(19.2).glass === 0))`)
  );
  check(
    'a sky without sun is cooler',
    H.run(`SW.day.weather = ${grown}; SW.day.at(16).temp`) < H.run('SW.day.weather = null; SW.day.at(16).temp')
  );
  check('midday has no temperature', H.run('SW.day.stop(); SW.day.now.temp') === null && H.run('SW.day.high') === H.run('T.ORDINARY'));

  // 2. The report: 1,000 days of every kind
  H.run(`store.set('mode', 'free'); mode = 'free'; worldKey = 'lookout'; readInput = () => {}; resetRun(); var F = SW.forecast, shares = [];
    for (let i = 0; i < 1000; i++) { wind.level = i % 5; wind.dayCross = wind.dayOff = 20 * dice() - 10; SW.day.weather = SW.dayWeather.draw('chance', dice); SW.day.high = T.draw('chance', dice);
      SW.day.start(6.7); const real = F.truth(); shares.push(F.right(F.make(real, dice), real)); }`);
  const [least, most, mean] = H.run('[Math.min(...shares), Math.max(...shares), shares.reduce((a, b) => a + b) / shares.length]');
  check(`of a report ${pct(least)} to ${pct(most)} is right, ${pct(mean)} on average`, most <= 0.8 && least >= 0.5 && mean > 0.62);
  check('making it leaves the clock alone', H.run('SW.day.hour') === 6.7);
  check(
    'every number makes sense',
    H.run(`(() => { for (let i = 0; i < 300; i++) for (const h of F.make(F.truth(), dice))
      if (!(h.mph >= 0 && Math.abs(h.from) <= 180 && h.temp > 10 && h.temp < 110 && F.LIFT[h.lift] && h.cloud >= 0 && h.cloud <= 100)) return false; return true; })()`)
  );

  // 3. The cold
  const none = '{}',
    all = '{ gloves: 1, pants: 1, jacket: 1 }',
    felt = kit => H.run(`SW.cold.feels(40, ${kit})`);
  check('all three on: no cold at any temperature', H.run(`SW.cold.feels(-40, ${all})`) === 0);
  const each = ['gloves', 'pants', 'jacket'].map(k => felt(`{ ${k}: 1 }`));
  check(`each helps: at 40 °F you get ${pct(felt(none))} cold without, ${each.map(pct).join(', ')} with one`, each.every((c, i) => c < (i ? each[i - 1] : felt(none)))); // prettier-ignore
  H.run(`var career = SW.career.on, clothes = {}; SW.career.clothes = () => clothes; SW.career.on = () => true; SW.day.weather = null; SW.day.high = 60; SW.day.start(14);
    var fly = (over, s) => { SW.cold.level = 0; state = 'flying'; S.pos.y = SW.dayRivals.LAUNCH + over; for (let t = 0; t < s; t += 0.5) SW.cold.step(0.5); return [SW.cold.level, SW.cold.grip]; };`);
  const [level, grip] = H.run('fly(1500, 900)'),
    [first, still] = H.run('fly(1500, 45)');
  check(`a cool day, 5,000 ft over launch: ${pct(1 - still)} of your grip is gone after 45 s, ${pct(1 - grip)} after 15 min`, first < 0.2 && still === 1 && level > 0.6 && grip < 0.5); // prettier-ignore
  H.run('S.pos.y = SW.dayRivals.LAUNCH - 300; SW.day.high = 80; SW.day.start(14); for (let t = 0; t < 400; t++) SW.cold.step(1)');
  check('down in warm air it comes back', H.run('SW.cold.grip') === 1);
  H.run('SW.day.high = 50; SW.day.start(8)');
  check('below the ridge nobody gets cold, on the coldest morning either', H.run('fly(-5, 900)[0]') === 0);
  H.run('SW.day.start(14); fly(1500, 900); S.pos.y = SW.dayRivals.LAUNCH - 5; for (let t = 0; t < 10; t += 0.1) SW.cold.step(0.1)');
  check('...and frozen hands work again ten seconds after coming down to it', H.run('SW.cold.grip') === 1);
  H.run('SW.day.high = 60; SW.day.start(14)');
  check('dressed for it you keep your grip', H.run(`clothes = ${all}; fly(1500, 900)[1]`) === 1);
  check(
    'nobody gets cold outside career mode',
    H.run('clothes = {}; SW.career.on = career; SW.day.high = 50; SW.day.start(8); fly(2000, 900)[1]') === 1
  );
  check('...or at midday', H.run('SW.day.stop(); SW.career.on = () => true; fly(2000, 900)[1]') === 1);
}

async function page() {
  const P = require('./page.cjs').open({
    report: true,
    saved: {
      flights: 3,
      world: 'lookout',
      mode: 'free',
      glider: 'falcon',
      dayKind: 'full',
      windLevel: 2,
      dayWeather: 'steady',
      dayHigh: 'chance'
    }
  });
  for (const b of ['CUSTOM FLIGHT', 'Tennessee', 'Lookout', 'Daily flying', '#btnFly']) await P.click(b);
  await P.wait(60, "state === 'setup'");
  await P.wait(0.5);
  check('the report opens as the day begins', P.run(`state === 'setup' && SW.careerUi.open()`) && P.text('#ccTag') === 'WEATHER REPORT');
  const rows = P.run(`document.querySelectorAll('#ccBody tr').length - 1`);
  check('...with a line for every hour from 7 to 8', rows === 14, rows);
  const at = P.run('SW.day.hour');
  await P.wait(5);
  check('the clock waits for you to read it', P.run('SW.day.hour') === at);
  await P.click('CLOSE');
  await P.click('#btnWeather');
  check('WEATHER REPORT opens it again', P.run('SW.careerUi.open()'));
  await P.click('CLOSE');
  const told = P.run('JSON.stringify(SW.fullDay.forecast())');
  P.run('toMenu()');
  await P.wait(1);
  P.run('beginCountdown()');
  await P.wait(60, "state === 'setup'");
  await P.wait(0.5);
  check('back in the same day: the same report, and it does not open by itself', !P.run('SW.careerUi.open()') && P.run('JSON.stringify(SW.fullDay.forecast())') === told); // prettier-ignore
  P.run(`SW.fullDay.pickHigh('cold')`);
  check('DEV > TEMPERATURE changes the day under way and its report', P.run('SW.day.high') === 54 && P.run('SW.day.now.temp') < 40);
  // The evening: tomorrow's report, and the day it was about
  P.run(`toMenu(); beginCountdown()`);
  await P.wait(60, "state === 'setup'");
  await P.wait(0.5);
  P.run(`SW.careerUi.close()`);
  const air = () => P.run('JSON.stringify([SW.day.hour, SW.day.high, SW.day.blow, SW.day.weather, SW.day.foggy, SW.day.fromBehind])');
  await P.click('#btnDayEnd');
  const before = air();
  await P.click('#btnDayEnd');
  const evening = () => P.run(`SW.careerUi.open()`) && P.text('#ccTitle') === 'Tomorrow at launch';
  check('the day over: tomorrow’s report opens', P.run("state === 'ended'") && evening());
  const coming = P.run('JSON.stringify(SW.fullDay.tomorrow().forecast)');
  check('...with the day’s own air left on the hill', air().slice(air().indexOf(',')) === before.slice(before.indexOf(',')), air());
  await P.click('CLOSE');
  await P.click('#btnDayWeather');
  check('TOMORROW’S WEATHER opens it again, the same', evening() && P.run('JSON.stringify(SW.fullDay.tomorrow().forecast)') === coming);
  await P.click('CLOSE');
  await P.click('#btnAgain');
  await P.wait(60, "state === 'setup'");
  await P.wait(0.5);
  check('the next day is the one it told about', P.run('JSON.stringify(SW.fullDay.forecast())') === coming);
  // Career mode: the report on the page where you pick how to rest, and a day off flies another day
  P.run(`toMenu(); SW.careerUi.page('dev'); document.querySelector('[data-act="jump:daily"]').click()`);
  const past = async () => {
    for (let i = 0; i < 12 && (await P.wait(2), P.run('SW.careerUi.open()')); i++) P.run(`$('ccBtns').lastElementChild.click()`);
  };
  const dusk = async how => {
    await past();
    P.run(`SW.career.dev.add('energy', -200); SW.fullDay.end(); state = 'ended'; SW.weatherReport.openTomorrow()`);
    const told = P.run('JSON.stringify(SW.fullDay.tomorrow().forecast)');
    P.run('SW.careerUi.close(); SW.careerUi.fly()');
    const shown = P.run(`document.querySelectorAll('#ccBody .wxTable tr').length`) > 1;
    P.run(`document.querySelector('[data-act="rest:${how}"]').click()`);
    await P.wait(60, "state === 'setup'");
    await P.wait(0.5);
    return { shown, same: P.run('JSON.stringify(SW.fullDay.forecast())') === told };
  };
  const early = await dusk('night');
  check('...career mode has it where you pick how to rest', early.shown);
  check('...and up early you get that day', early.same);
  check('...after a day off it is another day', !(await dusk('off')).same);
  // The shop
  P.run(`toMenu(); SW.careerUi.page('dev'); document.querySelector('[data-act="jump:daily"]').click()`);
  for (let i = 0; i < 12 && (await P.wait(2), P.run('SW.careerUi.open()')); i++) P.run(`$('ccBtns').lastElementChild.click()`);
  P.run(`SW.career.dev.noGear(); SW.career.dev.add('money', 1000)`);
  const price = id => P.run(`(SW.career.shop().find(i => i.id === '${id}') || {}).price`),
    had = P.run('SW.career.look().money');
  check('the shop sells gloves for $20, pants for $30 and a jacket for $100', [price('gloves'), price('pants'), price('jacket')].join() === '20,30,100'); // prettier-ignore
  check('...and they stay yours', P.run(`['gloves', 'pants', 'jacket'].every(SW.career.buy)`) && P.run('SW.career.look().money') === had - 150 && price('jacket') === undefined); // prettier-ignore
  check('then you are warm', P.run('SW.cold.on() && SW.cold.warmth(SW.career.clothes())') === 1);
}
