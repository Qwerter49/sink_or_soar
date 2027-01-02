/* Daily flying and the Daily comp at Lookout (src/modes/full-day.js, src/modes/day-rivals.js, docs/DAILY-FLYING.md): the wind's bell curve, what a
   landing, a broken tube and a worse crash cost, the analysis of each flight and of the whole day, and five days of the comp with the five other pilots.
   Run: node tests/daily.cjs            every part, each in its own process, side by side
        node tests/daily.cjs comp       one of them
   Uses: page.cjs, three (npm install). The clock, the set-up area and the light have tests of their own (full-day.cjs). */
'use strict';
const { open } = require('./page.cjs');

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
const near = (a, b, by) => Math.abs(a - b) <= by;
const info = P => P.run('SW.fullDay.info()');

// A page in the menu at Lookout; begin() goes on to the set-up area.
function page(dayKind, more = {}) {
  const P = open({
    saved: { flights: 3, world: 'lookout', mode: 'free', dayWeather: 'steady', windLevel: 1, glider: 'falcon', dayKind, ...more }
  });
  const begin = async type => {
    for (const button of type === 'Daily comp' ? ['#btnComp', '#btnDayComp'] : ['CUSTOM FLIGHT', 'Tennessee', 'Lookout', type]) await P.click(button);
    await P.click('#btnFly');
    await P.wait(60, "state === 'setup'");
    await P.wait(0.5);
  };
  /* A flight from `hour` that lasts `min` minutes and climbs to `up` m over launch, without flying it: the flight log and the airtime are written as the
     flight would have, and the ending is the game's own. end: the code that ends it. */
  const fly = async (hour, min, up, end = 'land()') => {
    P.run(`SW.day.start(${hour})`);
    await P.click('#btnToRamp');
    await P.wait(1);
    P.run(`state = 'flying'; S.airT = 2; S.v = 12; S.pos.y += 30`); // (launching has tests of its own, and a strong day's wind can blow it)
    await P.wait(0.05);
    P.run(`(() => {
      const from = S.launchG, x0 = S.pos.x, z0 = S.pos.z, T = ${min} * 60;
      FLOG.pts.length = 0;
      for (let t = 0; t <= T; t += 2) {
        const k = t / T, y = from + ${up} * Math.sin(Math.PI * Math.min(1, k * 1.2)) - 380 * k * k;
        FLOG.pts.push({ t, rt: t, x: x0 + 700 * Math.sin(t / 25) * k, y, z: z0 - 1500 * k, g: E.groundAt(x0, z0 - 1500 * k), v: 12, vz: 0, hd: t / 25 });
      }
      elapsed = T; FF.air = T; SW.day.tick(T, 1);
      S.pos.set(E.world.lz.x, E.groundAt(E.world.lz.x, E.world.lz.z) + 2.7, E.world.lz.z);
      ${end};
    })()`);
    await P.wait(5, "!document.getElementById('result').hidden");
    await P.wait(0.2);
  };
  return { P, begin, fly };
}
// A crash that breaks as much as `tier` says (src/render/crash-fx.js works the tier out from the speed, which is not what is tested here).
const crash = (tier, cause = 'whack') => `crashCause = '${cause}'; CRASH.start = () => ${tier}; crash()`;

const PARTS = {
  /* ---------- The day's wind ---------- */
  async wind() {
    const { P } = page('full');
    const N = 20000,
      levels = P.run(
        `(() => { const n = [0, 0, 0, 0, 0]; for (let i = 0; i < ${N}; i++) n[SW.fullDay.nearest(SW.fullDay.drawWind())]++; return n; })()`
      ),
      pct = levels.map(n => (100 * n) / N);
    console.log('       None, Weak, Medium, High, Very strong:', pct.map(p => p.toFixed(1) + '%').join(' '));
    check(
      'calm and very strong days are the least likely',
      Math.max(pct[0], pct[4]) < 0.5 * Math.min(pct[1], pct[2], pct[3]) && pct[0] > 2 && pct[4] > 2
    );
    check('medium days are the most likely', pct[2] === Math.max(...pct));
    const bins = P.run(
      `(() => { const n = Array(8).fill(0); for (let i = 0; i < ${N}; i++) { const v = SW.fullDay.drawWind(); if (v > 0 && v < 16) n[Math.floor(v / 2)]++; } return n; })()`
    );
    check('the speeds rise to the middle and fall again, a bell', [0, 1, 2].every(i => bins[i] < bins[i + 1]) && [4, 5, 6].every(i => bins[i] > bins[i + 1]), bins); // prettier-ignore
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- The day's own weather (src/sim/day-weather.js; its numbers: day-weather.cjs) ---------- */
  async weather() {
    // (opened on another flight type: on this one the page draws a day of its own at once, before the wind is set below)
    const { P, begin, fly } = page('full', { dayWeather: 'back', mode: 'xcp' }),
      line = async hour => {
        P.run(`SW.day.start(${hour})`);
        await P.wait(0.2);
        return P.text('#setupLine');
      },
      windy = `Object.assign(SW.fullDay.WIND, { middle: 8, spread: 0.01 })`; // (every day about 8 mph)
    P.run(windy);
    await begin('Daily flying');
    const plan = P.run(`JSON.stringify(SW.day.weather)`),
      peak = await line(15);
    check('a day over the back: at 3 PM the set-up area says not to launch', /from behind, don't launch/.test(peak), peak);
    await P.click('#btnToRamp');
    await P.wait(1);
    // (the wind comes in puffs: in a lull it is only RISKY for a while)
    check('...and so does the ramp', await P.wait(40, `/DON'T LAUNCH/.test(launchWindGrade()[0])`), P.run('launchWindGrade()'));
    await P.click('#btnPause');
    await P.click('#btnQuit');
    await P.click('#btnFlyLast');
    await P.wait(20, "state === 'setup'");
    check('the day keeps its weather when you leave and come back', P.run(`JSON.stringify(SW.day.weather)`) === plan && plan.includes('"back"'), plan); // prettier-ignore
    await line(16);
    await P.click('#btnDayEnd');
    await P.click('#btnDayEnd');
    check('its results say what happened', /blew over the back/.test(P.text('#resSub')), P.text('#resSub'));
    P.run(`SW.fullDay.pickWeather('develops')`);
    await P.click('NEW DAY');
    await P.wait(1);
    P.run('SW.day.weather.spells.length = 0; SW.day.weather.over.clears = null');
    const [early, full] = P.run('[SW.day.weather.over.from, SW.day.weather.over.full]'),
      words = [await line((early + full) / 2), await line(full + 0.1), await line(18.8)];
    check('a day that over-develops: the clouds get too big...', /clouds are getting too big/.test(words[0]), words[0]);
    check(
      '...then there is no lift, in the evening neither',
      words.slice(1).every(w => /shut out the sun: no lift/.test(w)),
      words
    );
    P.run(`SW.fullDay.pickWeather('steady')`);
    check('DEV > WEATHER changes the day under way at once', /smooth lift/.test(await line(18.8)) && P.run('SW.day.now.grey') === 0, P.text('#setupLine')); // prettier-ignore
    await P.click('#btnPause');
    await P.click('#btnQuit');

    // Other pilots
    P.run(`store.set('dayWeather', 'back')`);
    const others =
      P.run(`(() => { const w = SW.dayWeather.draw('back'); resetRun(); setWind(2); wind.dayCross = wind.dayOff = 0; SW.day.weather = w;
      SW.day.start(SW.day.DAWN); SW.dayRivals.begin(null, SW.day.DAWN); SW.dayRivals.catchUp(24);
      const at = SW.dayRivals.pilots().flatMap(p => p.flights.map(f => f.at)), all = w.spells.find(s => s.till - s.at > 3); SW.dayRivals.stop(); return { at, all }; })()`);
    check('the others do not launch while it blows over the back', others.at.every(h => h < others.all.at + 0.2 || h > others.all.till - 0.2), others); // prettier-ignore
    P.run(`SW.fullDay.pick('wing'); drawModes(); refreshMenu()`);
    await P.click('#btnFlyLast');
    await P.wait(20, "state === 'setup'");
    await fly(14, 0.1, 5);
    check('Wingman Weekend: they stay on top when you go in it', P.run('!SW.dayRivals.flown()'));
    await P.click('BACK ON TOP');
    await P.wait(1);
    await P.click('#btnDayEnd');
    await P.click('#btnDayEnd');
    await P.wait(60, '!SW.fullDay.waiting()');
    const rows = P.run('SW.fullDay.dayRows()');
    check('...and fly once the wind lets them', rows.filter(r => !r.you && r.n === 1).length === 10, rows);
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- One day: what each ending costs, and the analyses ---------- */
  async day() {
    const { P, begin, fly } = page('mid');
    await begin('Daily flying');
    const d0 = info(P);
    check(
      'the day has a wind of its own',
      d0.mph !== null && P.run('wind.level') === P.run('SW.fullDay.nearest(SW.fullDay.info().mph)'),
      d0.mph
    );
    P.run(`(() => { const r = JSON.parse(store.get('fullDay')); return r; })()`);
    const blows = P.run(`(() => { SW.day.start(15); return SW.dayWind.atLaunch({}).speed / MPH; })()`);
    check('...and it blows at that speed at 3 PM', near(blows, d0.mph, 0.35), [blows, d0.mph]);

    await fly(11, 20, 300);
    let d = info(P);
    check('a landing costs an hour', near(d.hour, 11 + 20 / 60 + 1, 0.03), d.hour);
    check('...and the flight keeps its time and height', d.flights[0].air === 1200 && d.top > P.run('S.launchG') + 100, d.flights);
    check('the results have the analysis of this flight', P.shows('#btnAnalysis') && !P.shows('#btnDayAnalysis'));
    check('the AIRTIME box and the table say the same, to the second', P.text('#resTime') === '20:00' && /20:00/.test(P.text('#resTable')), P.text('#resTime')); // prettier-ignore
    await P.click('#btnAnalysis');
    check('ANALYSIS opens it', P.run('state') === 'analysis' && P.text('#analTitle') === 'FLIGHT ANALYSIS');
    await P.click('#analClose');
    await P.click('BACK ON TOP');
    await P.wait(1);

    await fly(12.5, 30, 500, crash(1));
    d = info(P);
    check('a broken tube costs four hours', near(d.hour, 12.5 + 0.5 + 4, 0.03) && !d.over && d.flights[1].how === 'BROKE A TUBE', d);
    check('...and the results say so', /Mending the tube takes 4 hours/.test(P.text('#resSub')) && /BACK ON TOP AT 5:0\d PM/.test(P.text('#resTag')), P.text('#resTag')); // prettier-ignore
    await P.click('BACK ON TOP');
    await P.wait(1);
    check('back on top four hours later', near(P.run('SW.day.hour'), 17, 0.05), P.run('SW.day.hour'));

    await fly(17.2, 10, 80, crash(2));
    d = info(P);
    check('a broken control frame ends the day', d.over && d.why === 'frame' && P.text('#btnAgain') === 'SEE YOUR DAY', d);
    await P.click('SEE YOUR DAY');
    check('the day shows the total time in the air', P.text('#resTitle') === '1:00:00 in the air', P.text('#resTitle'));
    check(
      'its table has all three flights with an analysis each',
      P.run(`document.querySelectorAll('#resTable [data-flight]').length`) === 3
    );
    P.run(`document.querySelectorAll('#resTable [data-flight]')[1].click()`);
    check('...which opens that flight', P.run('state') === 'analysis' && P.text('#analTitle') === 'FLIGHT 2', P.text('#analTitle'));
    await P.click('#analClose');

    // All flights over each other
    await P.click('#btnDayAnalysis');
    await P.wait(0.5);
    check('DAY ANALYSIS lays all three over each other', P.text('#analTitle') === 'YOUR DAY \u00b7 3 FLIGHTS' && P.run('AN.riv.length') === 3 && P.run('AN.riv.every(v => v.g.visible)')); // prettier-ignore
    check(
      '...each from its launch, in a color of its own',
      P.run('AN.riv.every(v => v.P[0].t === 0) && new Set(AN.riv.map(v => v.col)).size') === 3
    );
    check('...with the day\u2019s time in the air', P.run('LAY.stats = true; drawLayers(); true') && /Time in the air1:00:00/.test(P.text('#analStats')), P.text('#analStats').slice(0, 80)); // prettier-ignore
    P.run(`document.querySelectorAll('#analStats [data-riv]')[2].click()`);
    await P.wait(0.3);
    check('a tap on a flight shows it alone', P.run('AN.riv.map(v => v.g.visible).join()') === 'false,false,true');
    P.run('setPlay(true)');
    await P.wait(3);
    check('it plays', P.run('AN.t') > 40, P.run('AN.t'));
    await P.click('#analClose');
    check('CLOSE goes back to the day', P.shows('#result') && P.run('!AN.day && !AN.on'));
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- Airtime: a real flight, against a count of its own ---------- */
  async airtime() {
    const { P, begin } = page('mid');
    await begin('Daily flying');
    P.run(`var truth = 0, realStep = step;
      step = dt => { truth += dt; realStep(dt); };
      readInput = () => {
        const wing = new V3(1, 0, 0).applyQuaternion(S.q);
        input.pitch = state === 'launch' ? clamp(0.12 + S.lA / 12, -1, 1) : 0;
        input.roll = state === 'launch' ? clamp(-S.lB / 10, -1, 1) : clamp(Math.asin(clamp(wing.y, -1, 1)) * 3, -1, 1);
      }`);
    const seconds = text => text.split(':').reduce((sum, n) => 60 * sum + +n, 0);
    let sum = 0;
    for (const [n, speed] of [
      [1, 1],
      [2, 10]
    ]) {
      // prettier-ignore
      P.run('SW.day.start(11)');
      await P.click('#btnToRamp');
      await P.wait(1);
      P.run('truth = 0; launchTap()');
      await P.wait(25, "state === 'flying' && S.airT > 1");
      P.run(`SW.setSimSpeed(${speed})`);
      await P.wait(60 / speed);
      P.run('SW.setSimSpeed(1); S.pos.set(E.world.lz.x, E.groundAt(E.world.lz.x, E.world.lz.z) + 2.7, E.world.lz.z); land()');
      await P.wait(3);
      const flight = info(P).flights[n - 1],
        truth = P.run('truth');
      sum += seconds(P.text('#resTime'));
      check(
        `flight ${n}, at ${speed}x: the airtime is what was flown (${truth.toFixed(1)} s)`,
        near(flight.air, truth, 1) && truth > 50,
        flight.air
      );
      await P.click('BACK ON TOP');
      await P.wait(1);
    }
    await P.click('#btnDayEnd');
    await P.click('#btnDayEnd');
    check('the day\u2019s total is its flights added up, on the screen too', seconds(P.text('#resTitle').split(' ')[0]) === sum && info(P).air === sum, [P.text('#resTitle'), sum]); // prettier-ignore
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- Endings that are over the edge ---------- */
  async endings() {
    const { P, begin, fly } = page('full');
    await begin('Daily flying');
    await fly(17, 10, 100, crash(1));
    let d = info(P);
    check('a tube broken at 5:10 PM is not mended before sunset: the day is over', d.over && d.why === 'repair', d);
    await P.click('SEE YOUR DAY');
    await P.click('NEW DAY');
    await P.wait(1);
    check(
      'the next day starts at dawn, mended, with no flights',
      near(P.run('SW.day.hour - SW.day.DAWN'), 0, 0.03) && !info(P).flights.length && P.run('S.crashTier') === 0
    );
    await fly(13, 10, 100, crash(3));
    d = info(P);
    check('a destroyed glider ends the day', d.over && d.why === 'totaled', d);
    await P.click('SEE YOUR DAY');
    await P.click('NEW DAY');
    await P.wait(1);
    await fly(11, 10, 100, crash(0, 'tree'));
    d = info(P);
    check('hitting a tree ends the day, even when nothing breaks', d.over && d.why === 'tree' && d.flights[0].how === 'HIT A TREE' && /You hit a tree/.test(P.text('#resSub')), d); // prettier-ignore
    await P.click('SEE YOUR DAY');
    await P.click('NEW DAY');
    await P.wait(1);
    await fly(8, 0.1, 5, `S.missing = 1; S.airT = 4; ${crash(0, 'tree')}`);
    check('...and also right off the ramp, with the wind from behind', info(P).over && info(P).why === 'tree', info(P));
    // Back to the menu instead, and on to an ordinary flight: its results lead nowhere near the day
    await P.click('#btnMenu');
    P.run(`SW.fullDay.pick('mid'); drawModes(); refreshMenu()`);
    await P.click('#btnFlyLast');
    await P.wait(20, "state === 'ready'");
    P.run('launchTap()');
    await P.wait(15, "state === 'flying' && S.airT > 1");
    P.run('S.pos.set(E.world.lz.x, E.groundAt(E.world.lz.x, E.world.lz.z) + 2.7, E.world.lz.z); land()');
    await P.wait(3);
    check('a midday flight after it is an ordinary one', P.text('#btnAgain') === 'LAUNCH AGAIN' && P.run('SW.day.blow') === 1);
    await P.click('LAUNCH AGAIN');
    check('...and launches again', P.run('state') === 'ready');
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- Five days against the others ---------- */
  async comp() {
    const { P, begin, fly } = page('mid');
    await begin('Daily comp');
    check('day 1 of 5 at the set-up area', /day 1 of 5/.test(P.text('#setupTime')), P.text('#setupTime'));
    const winds = [];
    for (let n = 1; n <= 5; n++) {
      winds.push(info(P).mph);
      await fly(13, 40 + 10 * n, 600);
      if (n === 1) {
        const rows = P.run('SW.fullDay.rows()');
        check('after a flight the results show everyone at that hour', /EVERYONE AT/.test(P.text('#resTable')) && rows.length === 6, rows);
      }
      await P.click('BACK ON TOP');
      await P.wait(1);
      if (n === 2) await fly(16, 5, 50, crash(2)); // a crash that ends day 2...
      if (n === 2) await P.click('SEE YOUR DAY');
      else {
        await P.click('#btnDayEnd');
        await P.click('#btnDayEnd');
      }
      const d = info(P);
      check(`day ${n} is written down${n === 2 ? ' after a crash' : ''}, with six pilots`, d.done === n && P.run(`JSON.parse(store.get('dayComp')).done[${n - 1}].rows.length`) === 6, d); // prettier-ignore
      if (n < 5) {
        check('...and leads to the next', P.text('#btnAgain') === `FLY DAY ${n + 1}` && new RegExp(`DAY ${n} OF 5 OVER`).test(P.text('#resTag')), P.text('#resTag')); // prettier-ignore
        await P.click(`FLY DAY ${n + 1}`);
        await P.wait(1);
        check(`day ${n + 1} begins at dawn`, P.run('state') === 'setup' && near(P.run('SW.day.hour - SW.day.DAWN'), 0, 0.03)); // (...does not keep you from day 3)
      }
    }
    check('every day had its own wind', new Set(winds).size > 1, winds);
    const all = P.run('SW.fullDay.standings()');
    check('five days add up', all.length === 6 && all.find(r => r.you).air === (50 + 60 + 5 + 70 + 80 + 90) * 60, all);
    check('points: at most 1,000 for time and 1,000 for height a day', all.every(r => r.pts <= 10000) && all[0].pts >= all[5].pts);
    check('the end names the winner and the best in each', /COMPETITION (WINNER|OVER)/.test(P.text('#resTag')) && /Most time in the air in five days: .*Highest: /.test(P.text('#resSub')), P.text('#resSub')); // prettier-ignore
    await P.click('NEW COMP');
    await P.wait(1);
    check('NEW COMP starts at day 1', info(P).done === 0 && /day 1 of 5/.test(P.text('#setupTime')));
    await P.click('#btnPause');
    await P.click('#btnQuit');
    check('Daily flying keeps a day of its own', !P.store.has('groundhorny.fullDay'));
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- The others in the sky ---------- */
  async sky() {
    const { P, begin } = page('mid');
    await begin('Daily comp');
    const drawn = () =>
      P.run(`SW.dayRivals.pilots().filter(p => p.r.mesh.visible).map(p => ({ name: p.r.name, up: !!p.now, mode: p.r.mode,
        x: p.r.mesh.position.x, y: p.r.mesh.position.y, z: p.r.mesh.position.z }))`);
    check('nobody flies at dawn', !drawn().length, drawn());
    P.run('SW.day.start(14.2)');
    await P.wait(1);
    await P.click('#btnToRamp');
    await P.wait(1);
    const up = drawn().filter(p => p.up);
    check(`at 2:12 PM they are in the air, drawn (${up.map(p => p.name).join(', ')})`, up.length >= 1, up);
    check('...the five of them, not the other five pilots', P.run('SW.rivals.list.filter(r => r.mesh.visible && !SW.dayRivals.WHO.includes(r.name)).length') === 0); // prettier-ignore
    P.run(`state = 'flying'; S.airT = 2; S.v = 12; S.pos.y += 400; step = () => {}; measureProx = () => 99`); // (you hang in the air and watch)
    await P.wait(0.1);
    const one = drawn().filter(p => p.up),
      clock = P.run('[SW.dayRivals.hour(), SW.day.hour]');
    await P.wait(10);
    const two = drawn(),
      went = one.map(p => {
        const q = two.find(r => r.name === p.name);
        return q ? Math.hypot(q.x - p.x, q.z - p.z, q.y - p.y) : 0;
      });
    check('while you fly they fly in real time', near((P.run('SW.dayRivals.hour()') - clock[0]) * 3600, 10, 0.5) && went.every(m => m > 5 && m < 350), went); // prettier-ignore
    check('...on the clock you fly by', near(clock[0], clock[1], 1 / 3600), clock);
    // A flight that is left never happened: they are back where they were when you launched
    const before = P.run(`JSON.stringify(JSON.parse(store.get('dayComp')).others.pilots.map(p => p.flights.length))`);
    P.run('SW.setSimSpeed(10)');
    await P.wait(20);
    P.run('SW.setSimSpeed(1)');
    P.run(`SW.dayRivals.pilots()[0].flights.push({ at: SW.day.hour, air: 60, top: 500, how: 'LANDED' })`); // (one of them lands during your flight)
    await P.click('#btnPause');
    await P.click('#btnQuit');
    check('in the menu nobody flies', P.run('!SW.dayRivals.on() && !SW.rivals.free && SW.rivals.list.every(r => !r.mesh.visible)'));
    await P.click('#btnFlyLast');
    await P.wait(20, "state === 'setup'");
    await P.wait(0.2);
    check('back on top they are where they were when you launched', P.run('JSON.stringify(SW.dayRivals.pilots().map(p => p.flights.length))') === before && near(P.run('SW.dayRivals.hour() - SW.day.hour'), 0, 0.01)); // prettier-ignore
    // The day ended, and left before the others are down
    P.run('SW.dayRivals.catchUpSoon = () => {}'); // (as slow as a very slow phone)
    await P.click('#btnDayEnd');
    await P.click('#btnDayEnd');
    check('END THE DAY: the others fly on first', P.run('SW.fullDay.waiting()') && /STILL FLYING/.test(P.text('#resTag')) && P.run("$('btnAgain').disabled"), P.text('#resTag')); // prettier-ignore
    await P.click('#btnMenu');
    check('left meanwhile, the menu leads back to that day', P.run("$('btnFly').textContent") === 'SEE DAY 1', P.run("$('btnFly').textContent")); // prettier-ignore
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- What the others get out of a day, flown out whole ---------- */
  async rivals() {
    const { P, begin } = page('mid');
    await begin('Daily comp');
    const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
    const all = [];
    for (const [mph, days] of [
      [0, 1],
      [8, 4],
      [12, 2]
    ])
      // prettier-ignore
      for (let d = 0; d < days; d++)
        all.push(
          ...P.run(`(() => {
            const level = SW.fullDay.nearest(${mph});
            resetRun();
            setWind(level);
            wind.rollDay(level);
            SW.day.blow = level ? ${mph} / (windEase(WLEVELS[level].mph * MPH) / MPH) : 1;
            SW.day.start(SW.day.DAWN);
            SW.dayRivals.begin(null, SW.day.DAWN);
            SW.dayRivals.catchUp(24);
            return SW.dayRivals.pilots().map(p => ({ mph: ${mph}, name: p.r.name, flights: p.flights }));
          })()`)
        );
    const names = P.run('SW.dayRivals.WHO'),
      hours = names.map(n => mean(all.filter(p => p.name === n).map(p => p.flights.reduce((s, f) => s + f.air, 0) / 3600)));
    console.log('       hours in the air a day: ' + names.map((n, i) => `${n} ${hours[i].toFixed(1)}`).join(', '));
    check('they stay up for hours, the best longer than the newest', hours[0] > 2.5 && hours[0] < 9 && hours[0] > hours[4], hours);
    const flights = all.flatMap(p => p.flights),
      base = P.run('SW.day.at(18).base'),
      launch = P.run('SW.dayRivals.LAUNCH');
    check('nobody gets over the day\u2019s highest cloud base', flights.every(f => f.top <= base)); // prettier-ignore
    check('some get well over launch', flights.some(f => f.top > launch + 700)); // prettier-ignore
    const bad = all.flatMap(p =>
      p.flights.slice(1).filter((f, i) => {
        const was = p.flights[i];
        return f.at - was.at - was.air / 3600 < (was.how === 'BROKE A TUBE' ? 4 : 1) - 0.001 || /TREES|INJURED/.test(was.how);
      })
    );
    check('they wait an hour between flights and four for a tube; trees and injuries end their day', !bad.length, bad);
    check('all are down after dusk', flights.every(f => f.at + f.air / 3600 < 20.75)); // prettier-ignore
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
