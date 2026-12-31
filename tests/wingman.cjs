/* The Wingman Weekend at Lookout (src/modes/wingman.js, docs/DAILY-FLYING.md): what a flight is worth on each glider, three days against ten pilots who
   launch when you do, the tasks of the Sport 3, the standings and the trophies.
   Run: node tests/wingman.cjs            every part, each in its own process, side by side
        node tests/wingman.cjs falcon     one of them
   Uses: page.cjs, three (npm install). The days themselves have a test of their own (daily.cjs). */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { open } = require('./page.cjs');

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
const near = (a, b, by) => Math.abs(a - b) <= by;
const info = P => P.run('SW.fullDay.info()');

function page(glider, more = {}) {
  const P = open({
    saved: { flights: 3, world: 'lookout', mode: 'free', dayWeather: 'steady', windLevel: 1, glider, dayKind: 'mid', ...more }
  });
  const begin = async () => {
    await P.click('#btnComp');
    await P.click('#btnWingman');
    await P.click('#btnFly');
    await P.wait(60, "state === 'setup'");
    await P.wait(0.5);
  };
  // Off the ramp at `hour`, without the launch run itself (that has tests of its own): the others are told as on a real one.
  const go = async hour => {
    P.run(`SW.day.start(${hour})`);
    await P.click('#btnToRamp');
    await P.wait(1);
    P.run(`state = 'launch'; stepLaunch = () => {}`);
    await P.wait(0.1);
    P.run(`state = 'flying'; S.airT = 2; S.v = 12; S.pos.y += 30`);
    await P.wait(0.05);
  };
  // ...and down after `min` minutes, `out` m from the bullseye. end: the code that ends the flight.
  const down = async (min, out, end = 'land()') => {
    P.run(`FF.air = ${min} * 60; elapsed = ${min} * 60; SW.day.tick(${min} * 60, 1);
      S.pos.set(E.world.lz.x + ${out}, 0, E.world.lz.z); S.pos.y = E.groundAt(S.pos.x, S.pos.z) + 2.7; ${end}`);
    await P.wait(5, "!document.getElementById('result').hidden");
    await P.wait(3);
  };
  const endDay = async () => {
    await P.click('#btnDayEnd');
    await P.click('#btnDayEnd');
    await P.wait(120, '!SW.fullDay.waiting()');
    await P.wait(0.2);
  };
  return { P, begin, go, down, endDay };
}
const crash = (tier, cause = 'whack') => `crashCause = '${cause}'; CRASH.start = () => ${tier}; crash()`;

const PARTS = {
  /* ---------- What a flight is worth ---------- */
  async points() {
    const { P } = page('falcon');
    const pts = f =>
      P.run(`SW.wingman.points(${JSON.stringify({ task: null, air: 0, made: 0, stops: 0, spot: 500, safe: true, hurt: false, ...f })})`);
    check('Falcon: an hour in the air and a bullseye is 100', pts({ air: 3600, spot: 0.5 }).pts === 100);
    check('...a point a minute, full minutes only', pts({ air: 25 * 60 + 59 }).fly === 25 && pts({ air: 59 }).fly === 0);
    check('...and no more than 60', pts({ air: 9000 }).fly === 60);
    const land = spot => pts({ spot }).land;
    check('the landing: 40, 30, 20, 10 on the rings and 5 outside', [0, 1.7, 1.8, 4.4, 5, 7.9, 8, 11.4, 11.5, 900].map(land).join() === '40,40,30,30,20,20,10,10,5,5', [0, 1.7, 1.8, 4.4, 5, 7.9, 8, 11.4, 11.5, 900].map(land)); // prettier-ignore
    check('a crash on the bullseye gets nothing for the landing', pts({ air: 1800, spot: 0, safe: false }).pts === 30);
    check('an injury gets nothing at all', pts({ air: 1800, spot: 0, safe: false, hurt: true }).pts === 0);
    const painted = fs.readFileSync(path.join(__dirname, '../src/world/worlds/lookout.js'), 'utf8').match(/targetRings\(\[([\d., ]+)\]/)[1];
    check('the rings are the painted ones', painted === P.run('SW.wingman.RINGS.map(r => r[0]).reverse().join(", ")'), painted);
    for (const key of P.run('SW.wingman.courses()')) {
      const stops = P.run(`SW.wingman.taskWords('${key}').stops`),
        worth = Array.from({ length: stops + 1 }, (_, made) => pts({ task: key, made, stops }).fly);
      check(
        `Sport 3, ${key}: every point the same, all of them 60 (${worth.join(' ')})`,
        worth[stops] === 60 && worth.every((v, i) => v === (i * 60) / stops)
      );
    }
    const drawn = P.run('Array.from({ length: 300 }, () => SW.wingman.drawTasks())');
    check('three different tasks a weekend, and all seven come up', drawn.every(t => t.length === 3 && new Set(t).size === 3) && new Set(drawn.flat()).size === 7); // prettier-ignore
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- A weekend on the Falcon ---------- */
  async falcon() {
    const { P, begin, go, down, endDay } = page('rx');
    await P.click('#btnComp');
    await P.click('#btnWingman');
    check(
      'it is one page: LAUNCH is there, and no step count',
      P.shows('#btnFly') && P.run("$('stepDots').textContent") === '',
      P.run("$('stepDots').textContent")
    );
    await P.click('#btnStepBack');
    check('BACK leads to the competition page', P.run('menuPg') === 'comp', P.run('menuPg'));
    await P.click('#btnStepBack');
    await P.click('CUSTOM FLIGHT');
    check(
      'Custom flight leaves the weekend',
      !P.run('SW.fullDay.comp()') && !/Wingman|Daily comp/.test(P.text('#modes')),
      P.text('#modes')
    );
    P.run(`pickMode('comp'); pickMode('comps'); $('btnSim').click(); pickMode(lastIn('open'))`);
    check('a competition is never the last task of its class', P.run('!isComp() && SW.OPEN.includes(mode)'), P.run('mode'));
    P.run(`menuPage('home')`);
    await P.click('#btnComp');
    await P.click('#btnWingman');
    check('the Litespeed is not offered', P.run(`[...document.querySelectorAll('#gliders [data-glider]')].map(b => b.dataset.glider).join()`) === 'falcon,malibu,sport,gecko' && P.run('GL.key') === 'sport', P.run('GL.key')); // prettier-ignore
    await P.click('Falcon');
    check('the page says what counts', /point for every minute/.test(P.text('#gearNote')) && /40 for the bullseye/.test(P.text('#gearNote')), P.text('#gearNote')); // prettier-ignore
    P.run(`menuPage('home')`);
    await begin();
    check(
      'day 1 of 3, no task on the Falcon',
      /day 1 of 3/.test(P.text('#setupTime')) && !P.run('SW.wingman.task()'),
      P.text('#setupTime')
    );
    check('nobody has gone without you', P.run('SW.dayRivals.pilots().length') === 10 && P.run('SW.dayRivals.pilots().every(p => !p.now && !p.flights.length)')); // prettier-ignore
    P.run('SW.day.start(14)');
    await P.click('#btnToRamp');
    await P.wait(1);
    check('on the ramp all ten stand in line', P.run('SW.dayRivals.pilots().filter(p => p.r.mesh.visible).length') === 10 && P.run('SW.dayRivals.pilots().every(p => !p.now)')); // prettier-ignore
    await P.click('#btnSetup');
    await P.wait(1);
    check('...and at the set-up area their gliders stand on the grass again', P.run('SW.dayRivals.pilots().every(p => p.rig != null && p.r.line == null)'));

    // They go 5 s apart, the first one 5 s after you
    await P.click('#btnToRamp');
    await P.wait(1);
    P.run(`var went = {}, t0 = 0; state = 'launch'; stepLaunch = () => {}`);
    await P.wait(0.05);
    P.run(`t0 = SW.day.hour; state = 'flying'; S.airT = 2; S.v = 12; S.pos.y += 400; step = () => {}; measureProx = () => 99`);
    for (let i = 0; i < 600; i++) {
      await P.wait(0.1);
      P.run(
        `for (const p of SW.dayRivals.pilots()) if (p.r.mode === 'run' && !(p.r.name in went)) went[p.r.name] = (SW.day.hour - t0) * 3600`
      );
    }
    const runs = Object.values(P.run('went')).sort((a, b) => a - b);
    check('they run 5 s apart behind you', runs.length === 10 && runs.every((t, i) => near(t, 5 * (i + 1), 0.8)), runs);
    check('all ten are in the air a minute later', P.run('SW.dayRivals.pilots().filter(p => p.now && p.r.launched).length') === 10);
    await down(25.5, 3);
    let d = info(P);
    check('25 minutes and the 2nd ring: 55', d.flights[0].pts === 55 && P.text('#resTitle') === '55 of 100 points', [d.flights[0], P.text('#resTitle')]); // prettier-ignore
    const now = P.run('SW.fullDay.rows()');
    check('the others are down when their results show', now.length === 11 && now.filter(r => !r.you).every(r => r.n === 1 && !r.up), now);
    check('the table shows everybody', /BEST FLIGHTS SO FAR/.test(P.text('#resTable')) && /MARA/.test(P.text('#resTable')) && /BEN/.test(P.text('#resTable')) && !/flying/.test(P.text('#resTable')), P.text('#resTable')); // prettier-ignore
    check('nothing goes to the lists of Daily flying', !P.store.has('groundhorny.best.lookout.free.v2.day') && +P.store.get('groundhorny.best.lookout.free.v2.wing') === 55); // prettier-ignore

    // A second flight, not as good
    await P.click('BACK ON TOP');
    await P.wait(1);
    await go(P.run('SW.day.hour'));
    check('they go again when you go again', P.run('SW.dayRivals.pilots().filter(p => p.now).length') >= 7);
    await down(10, 100);
    d = info(P);
    check('only the best flight counts', d.bestFlight.pts === 55 && d.flights[1].pts === 15 && /best today is still 55/.test(P.text('#resSub')), P.text('#resSub')); // prettier-ignore
    await P.click('BACK ON TOP');
    await P.wait(1);
    await endDay();
    d = info(P);
    check('the day is written down, best flights only', d.done === 1 && P.run('SW.fullDay.dayRows().find(r => r.you).pts') === 55 && /DAY 1 OF 3 OVER/.test(P.text('#resTag')), P.text('#resTag')); // prettier-ignore
    check('the table says what everyone got the points for', /YOU25 min: 25, 2nd ring: 3055/.test(P.text('#resTable')) && !/undefined|NaN/.test(P.text('#result')), P.text('#resTable')); // prettier-ignore
    check('no trophies yet', !P.shows('#resTrophies'));

    // The glider stays
    check('the glider is kept until the end', P.run('SW.fullDay.gliders().join()') === 'falcon');
    await P.click('FLY DAY 2');
    await P.wait(1);
    await go(13);
    await down(70, 1, crash(0));
    check('60 minutes and a crash: 60', info(P).flights[0].pts === 60, info(P).flights[0]);
    await P.click('BACK ON TOP');
    await P.wait(1);
    await endDay();
    await P.click('FLY DAY 3');
    await P.wait(1);
    await go(13);
    await down(62, 1);
    check('the perfect flight', info(P).flights[0].pts === 100 && P.text('#resTitle') === '100 of 100 points');
    await P.click('BACK ON TOP');
    await P.wait(1);
    await endDay();
    const all = P.run('SW.fullDay.standings()'),
      you = all.find(r => r.you);
    console.log('       ' + all.map(r => `${r.name} ${r.days.join('+')}=${r.pts}`).join(', '));
    check(
      'three days add up',
      you.pts === 215 && you.days.join() === '55,60,100' && all.length === 11 && all.every(r => r.pts <= 300),
      you
    );
    check('the end shows three trophies, one for each of the best three', P.shows('#resTrophies') && P.run(`document.querySelectorAll('#resTrophies figure').length`) === 3 && P.text('#resTitle') === '215 of 300 points' && !/undefined|NaN/.test(P.text('#result')), P.text('#result')); // prettier-ignore
    const place = all.findIndex(r => r.you),
      won = P.run('SW.fullDay.trophies()');
    check('a trophy is kept when you were among them', won.reduce((a, b) => a + b, 0) === (place < 3 ? 1 : 0) && (place > 2 || won[place] === 1), [place, won]); // prettier-ignore
    await P.click('NEW WEEKEND');
    await P.wait(1);
    d = info(P);
    check('NEW WEEKEND starts at day 1, with no trophies on the screen', d.done === 0 && /day 1 of 3/.test(P.text('#setupTime')) && P.run("$('resTrophies').hidden || $('result').hidden")); // prettier-ignore
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- The Sport 3 and its tasks ---------- */
  async sport() {
    const { P, begin, go, down, endDay } = page('sport');
    await begin();
    const tasks = P.run(`JSON.parse(store.get('dayWing')).tasks`);
    check('the day has a task', P.run('SW.wingman.task()') && P.run('SW.xc.key') === tasks[0], [P.run('SW.xc.key'), tasks]);
    check('...named at the set-up area', P.text('#setupLine').includes(P.run('SW.fullDay.course().sub')), P.text('#setupLine'));
    check('...and drawn', P.run(`SW.xc.tasks['${tasks[0]}'].group.visible`));
    await go(14);
    P.run(`step = () => {}; measureProx = () => 99`);
    await P.wait(0.3);
    const n = P.run('SW.xc.points.length');
    check('no climb window: the first turnpoint is up at once', P.run('SW.xc.started') && /^TP 1\//.test(P.text('#gateC')) && P.shows('#pip'), P.text('#gateC')); // prettier-ignore
    const at = async i => {
      P.run(`S.pos.x = SW.xc.points[${i}].x; S.pos.z = SW.xc.points[${i}].z`);
      await P.wait(0.2);
    };
    await at(1);
    check('a turnpoint out of turn is worth nothing', P.run('SW.wingman.yours().fly') === 0);
    await at(0);
    check(
      'the first one is worth its share',
      P.run('SW.wingman.yours().fly') === 60 / n && P.text('#score') === String(60 / n),
      P.text('#score')
    );
    await at(1);
    await down(20, 6);
    let f = info(P).flights[0];
    check('two points and the 3rd ring', f.pts === 120 / n + 20 && f.what === `2 of ${n}`, f);
    const them = P.run('SW.fullDay.rows()').filter(r => !r.you);
    check(
      'the others flew the task too',
      them.every(r => r.up || / of |whole task/.test(r.what)), // (up: still flying when you landed, so no result yet)
      them
    );
    await P.click('BACK ON TOP');
    await P.wait(1);
    await go(P.run('SW.day.hour'));
    P.run(`step = () => {}; measureProx = () => 99`);
    check('a new flight starts the task afresh', P.run('SW.xc.next') === 0);
    for (let i = 0; i < n; i++) await at(i);
    check('all of it is 60', P.run('SW.wingman.yours().fly') === 60 && /TASK DONE/.test(P.text('#gateC')), P.text('#gateC'));
    await down(50, 0);
    f = info(P).flights[1];
    check('...and with the bullseye 100', f.pts === 100 && f.what === 'whole task', f);
    await P.click('BACK ON TOP');
    await P.wait(1);
    await endDay();
    check('the results name the task', P.text('#resTable').includes(P.run('SW.fullDay.dayTask().name').toUpperCase()));
    await P.click('FLY DAY 2');
    await P.wait(1);
    check('a loop is not said to give points here', (P.run(`var said = ''; showFlash = t => (said = t); ffTrick('loop')`), P.run('said') === 'LOOP'), P.run('said')); // prettier-ignore
    check('day 2 has another task', P.run('SW.xc.key') === tasks[1] && tasks[1] !== tasks[0]);

    // A day without a flight: they fly without you
    await endDay();
    const rows = P.run('SW.fullDay.dayRows()');
    check('a day you never fly: they go at 2 PM, you get 0', rows.find(r => r.you).pts === 0 && rows.filter(r => !r.you).every(r => r.n === 1), rows); // prettier-ignore
    check('no flights, no analysis, but a way on', P.text('#btnAgain') === 'FLY DAY 3' && P.text('#resTitle') === 'No flights today');

    // Left in the air: the flight never happened, and an ordinary flight has no task
    await P.click('FLY DAY 3');
    await P.wait(1);
    await go(13);
    await P.wait(5);
    await P.click('#btnPause');
    await P.click('#btnQuit');
    check('in the menu the task is gone', !P.run('SW.wingman.on()') && P.run('SW.xc.START_T') === 180 && P.run('Object.values(SW.xc.tasks).every(t => !t.group.visible)') && P.run('pip.hidden')); // prettier-ignore
    await P.click('#btnFlyLast');
    await P.wait(20, "state === 'setup'");
    await P.wait(0.3);
    check(
      'back on top nobody has flown',
      !info(P).flights.length && P.run('SW.dayRivals.pilots().every(p => !p.now && !p.flights.length)')
    );
    await P.click('#btnPause');
    await P.click('#btnQuit');
    P.run(`SW.fullDay.pick('mid'); drawModes(); refreshMenu()`);
    check('a free flight has all six gliders', P.run('SW.fullDay.gliders()') === null && P.run(`document.querySelectorAll('#gliders [data-glider]').length`) === 6); // prettier-ignore
    await P.click('#btnFlyLast');
    await P.wait(20, "state === 'ready'");
    check('...and no task', !P.run('onTask()') && !P.run('SW.day.on'));
    P.run(`pickMode('xs2'); beginCountdown()`);
    check(
      'a cross-country task has its climb window',
      P.run('SW.xc.START_T') === 180 && P.run('SW.xc.key') === 'xs2' && !P.run('SW.xc.started')
    );
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- What ends a day, and a weekend that is left in the middle ---------- */
  async breaks() {
    const { P, begin, go, down } = page('falcon');
    await begin();
    await go(14);
    await down(12, 200, crash(3));
    check('a destroyed glider ends the weekend', info(P).over && /BEST FLIGHT 12/.test(P.text('#resTag')) && /ends your weekend/.test(P.text('#resSub')), P.text('#resSub')); // prettier-ignore
    await P.click('SEE YOUR DAY');
    await P.wait(300, '!SW.fullDay.waiting()');
    await P.wait(0.2);
    const all = P.run('SW.fullDay.standings()'),
      you = all.find(r => r.you);
    check('...the others fly the days that are left', info(P).compOver && you.days.join() === '12,0,0' && all.filter(r => r.days[1] > 0 && r.days[2] > 0).length > 4, all); // prettier-ignore
    check('...and the final standings show', P.text('#btnAgain') === 'NEW WEEKEND' && /WEEKEND OVER/.test(P.text('#resTag')) && P.text('#resTitle') === '12 of 300 points' && /YOUR LAST DAY/.test(P.text('#resTable')) && !/undefined|NaN/.test(P.text('#result')), [P.text('#resTag'), P.text('#resTitle')]); // prettier-ignore
    await P.click('NEW WEEKEND');
    await P.wait(1);
    check('the next weekend is a fresh one', info(P).done === 0 && !info(P).out && !info(P).over);
    // Totaled again, and left at once: from the menu, the others' days are flown to the end
    await go(14);
    P.run('var soon = SW.dayRivals.catchUpSoon; SW.dayRivals.catchUpSoon = () => {}');
    await down(3, 200, crash(3));
    await P.click('#btnMenu');
    P.run('SW.dayRivals.catchUpSoon = soon');
    await P.click('#btnFlyLast');
    await P.wait(300, '!SW.fullDay.waiting()');
    await P.wait(0.3);
    check('left and seen later, it is over too', info(P).compOver && P.run(`SW.fullDay.standings().every(r => r.days.length === 3)`) && P.text('#btnAgain') === 'NEW WEEKEND', info(P)); // prettier-ignore
    await P.click('NEW WEEKEND');
    await P.wait(1);
    // ...and with no look at the results at all
    await go(14);
    P.run('SW.dayRivals.catchUpSoon = () => {}');
    await down(3, 200, crash(3));
    P.run('resetRun(); SW.fullDay.nextDay()');
    check('...or never looked at: a new weekend begins', info(P).done === 0 && !info(P).out && !P.run('SW.fullDay.waiting()'), info(P));
    P.run('SW.dayRivals.catchUpSoon = soon; toMenu()');
    await P.click('#btnFlyLast');
    await P.wait(20, "state === 'setup'");
    await P.wait(0.3);
    // Down at once, and away before the others are: they are put back in the air where they were
    P.run('var can = SW.dayWind.launchable; SW.dayWind.launchable = () => true'); // (the day is drawn at random: on a blown-out one they stay down)
    await go(14);
    P.run('SW.dayWind.launchable = can; SW.dayRivals.catchUpSoon = () => {}');
    await down(1, 500);
    const up = P.run('SW.dayRivals.pilots().filter(p => p.now).length');
    await P.click('#btnMenu');
    P.run(`resetRun(); SW.fullDay.begin()`);
    check('left while they were flying, they fly on and are down when you are back on top', up === 10 && P.run('SW.dayRivals.pilots().filter(p => p.flights.length === 1 || p.now).length') === 10, up); // prettier-ignore
    // Restart
    P.run('resetRun()');
    P.run(`SW.fullDay.restartComp(); refreshMenu()`);
    check('a restart begins at day 1, with its four gliders to pick', info(P).done === 0 && P.run('SW.fullDay.gliders().length') === 4);
    // Ended from the pause menu
    await P.click('#btnFlyLast');
    await P.wait(20, "state === 'setup'");
    await P.wait(0.3);
    await go(16);
    await P.wait(65);
    P.run('step = () => {}; measureProx = () => 99; FF.air = 130');
    await P.click('#btnPause');
    await P.click('#btnEnd');
    await P.wait(0.3);
    const f = info(P).flights.slice(-1)[0];
    check('a flight ended in the air is not called a crash or a landing', f.where === 'NOT LANDED' && f.pts === f.fly && !/crashed|Landed safely/i.test(P.text('#resSub') + P.text('#resParts')), [f, P.text('#resSub'), P.text('#resParts')]); // prettier-ignore
    await P.click('#btnMenu');
    // The shelf
    P.run(`store.set('wingTrophies', '[2,0,1]'); store.set('best.lookout.free.v2.wing.total', '240'); openBoard('menu')`);
    check('MY BESTS shows the trophies won', P.run(`document.querySelectorAll('#boardList .won').length`) === 2 && /240/.test(P.text('#boardList')) && /\u00d72/.test(P.text('#boardList')), P.text('#boardList')); // prettier-ignore
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- The two ends of a day ---------- */
  async edges() {
    // A day ended without flying, and left before the others are down: they flew it all the same
    const { P, begin, go, endDay } = page('sport');
    await begin();
    P.run('var soon = SW.dayRivals.catchUpSoon; SW.dayRivals.catchUpSoon = () => {}'); // (as slow as a very slow phone)
    await P.click('#btnDayEnd');
    await P.click('#btnDayEnd');
    check('the others are on their way', P.run('SW.fullDay.waiting()') && P.run('SW.dayRivals.pilots().every(p => p.now)'));
    check('...and the glider is settled', P.run('SW.fullDay.gliders().join()') === 'sport');
    await P.click('#btnMenu');
    P.run('SW.dayRivals.catchUpSoon = soon');
    await P.click('#btnFlyLast');
    await P.wait(120, '!SW.fullDay.waiting()');
    await P.wait(0.3);
    const rows = P.run('SW.fullDay.dayRows()');
    check('left and seen later, they have flown', rows.filter(r => !r.you).every(r => r.n === 1) && rows.some(r => r.pts > 0) && rows[10].you, rows); // prettier-ignore
    await P.click('FLY DAY 2');
    await P.wait(1);
    // In the last light
    await go(20.32);
    P.run('step = () => {}; measureProx = () => 99');
    await P.wait(70);
    const where = () => P.run('SW.dayRivals.pilots().filter(p => p.now).map(p => [p.r.name, p.r.pos.x, p.r.pos.z, p.r.mode])');
    const a = where();
    check(
      'launched at dusk, all ten follow you off the ramp',
      P.run('SW.dayRivals.pilots().every(p => p.r.launched || p.flights.length)'),
      a
    );
    await P.wait(5);
    const b = where();
    check(
      '...and nobody hangs still in the air',
      a.every(([n, x, z]) => !b.some(q => q[0] === n && q[1] === x && q[2] === z)),
      [a, b]
    );
    // A morning without lift: the landing field, not the trees below launch
    const down = P.run(`(() => {
      const all = [];
      for (const hour of [7.5, 9, 18.5, 7.5, 9, 18.5, 7.5, 9, 18.5]) {
        resetRun(); setWind(1); wind.rollDay(1); SW.day.start(hour); SW.wingman.enter('xs2');
        SW.dayRivals.begin(null, hour); SW.dayRivals.launch(hour); SW.dayRivals.catchUp(24);
        for (const p of SW.dayRivals.pilots()) all.push({ hour, name: p.r.name, where: p.flights[0].where, air: p.flights[0].air,
          lands: E.world.landable(p.r.pos.x, p.r.pos.z), x: p.r.pos.x, z: p.r.pos.z });
      }
      return all; })()`);
    const safe = down.filter(p => !/TREES|CRASHED|INJURED|TUBE/.test(p.where));
    check(`without lift they glide down to a field (${safe.length} of ${down.length} safe)`, safe.length > down.length / 2 && down.every(p => p.lands), down.filter(p => !p.lands)); // prettier-ignore
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- How good the others are ---------- */
  async rivals() {
    const kinds = process.argv[3] ? [process.argv[3]] : ['falcon', 'sport'],
      days = +process.argv[4] || 3;
    const { P, begin } = page(kinds[0]);
    await begin();
    const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
    for (const glider of kinds) {
      const won = {},
        what = {};
      for (const [mph, hour] of [
        [5, 14],
        [8, 14],
        [12, 14],
        [8, 12]
      ])
        for (let i = 0; i < days; i++) {
          const rows = P.run(`(() => {
              applyGlider('${glider}');
              const level = SW.fullDay.nearest(${mph});
              resetRun();
              setWind(level);
              wind.rollDay(level);
              SW.day.blow = level ? ${mph} / (windEase(WLEVELS[level].mph * MPH) / MPH) : 1;
              SW.day.start(${hour});
              SW.wingman.enter(SW.wingman.drawTasks()[0]);
              SW.dayRivals.begin(null, ${hour});
              SW.dayRivals.launch(${hour});
              SW.dayRivals.catchUp(24);
              return SW.dayRivals.pilots().map(p => ({ name: p.r.name, ...p.flights[0] }));
            })()`);
          for (const r of rows) {
            (won[r.name] = won[r.name] || []).push(r.pts);
            (what[r.name] = what[r.name] || []).push(`${r.what} ${r.where.toLowerCase()}`);
          }
        }
      const names = Object.keys(won);
      console.log(`       ${glider}, points a flight:`);
      for (const n of names) console.log(`         ${n.padEnd(6)} ${mean(won[n]).toFixed(0)}  ${what[n].join(' | ')}`);
      const avg = names.map(n => mean(won[n])),
        best = mean(won[names[0]].map((_, i) => Math.max(...names.map(n => won[n][i]))));
      console.log(`         the day's best: ${best.toFixed(0)}`);
      check(`${glider}: the good ones score more than the new ones`, mean(avg.slice(0, 3)) > mean(avg.slice(7)) + 5, avg);
      check(`${glider}: they can be beaten, and not by anybody`, best > 40 && best < 97, best);
      check(
        `${glider}: nobody gets more than 100`,
        names.every(n => won[n].every(p => p >= 0 && p <= 100))
      );
    }
    check('no errors on the way', !P.errors.length, P.errors);
  }
};

(async () => {
  const only = process.argv[2];
  if (only) {
    await PARTS[only]();
    process.exit(failed ? 1 : 0);
  }
  const { spawn } = require('child_process');
  for (const part of Object.keys(PARTS)) {
    let text = '';
    const run = spawn(process.execPath, [__filename, part]);
    run.stdout.on('data', d => (text += d));
    run.stderr.on('data', d => (text += d));
    run.on('exit', code => {
      console.log(`--- ${part}\n${text}`);
      if (code) process.exitCode = 1;
    });
  }
})();
