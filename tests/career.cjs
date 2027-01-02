/* Career mode (src/modes/career.js, src/ui/career-ui.js): the order of its flights and cards, its save, school flights from the Lookout ramp,
   the limits, tasks, gear and wear, work and shop of daily flying, events, and the DEV jumps.
   Run: npm run career            every part, each in its own process
        node tests/career.cjs order
   Uses: page.cjs, three (npm install). What it can't show: how it looks, and whether the lessons can be flown. */
'use strict';
const { spawn } = require('child_process');
let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
const open = saved =>
  require('./page.cjs').open({ saved: { flights: 3, world: 'lookout', mode: 'free', glider: 'sport', dayWeather: 'steady', ...saved } });

// Set up the next flight as the button does, and put it on the ground as landKind says
const act = P => ({
  // cards: read those that are due; returns which
  async fly(button = '#btnCareer') {
    await P.click(button);
    return this.read();
  },
  async read() {
    // (a new career opens with a scene: tests/great-day.cjs)
    for (let i = 0; i < 6 && !P.run("state === 'show' || SW.careerUi.open()"); i++) await P.wait(0.5);
    if (P.run("state === 'show'")) {
      P.run('SW.greatDay.sleep()');
      await P.wait(1.5);
    }
    const cards = [];
    let presses = 0;
    await P.wait(1);
    while (P.run('SW.careerUi.open()')) {
      const card = P.run('SW.career.card()'); // (a person's card has pages: count it once)
      if (card && card !== cards[cards.length - 1]) cards.push(card);
      if (++presses > 60) break;
      P.run(`$('ccBtns').lastElementChild.click()`);
      await P.wait(1);
    }
    await P.wait(2);
    return cards;
  },
  // Straight to a part of the career
  async jump(key) {
    P.run(`SW.careerUi.page('dev')`);
    P.run(`document.querySelector('[data-act="jump:${key}"]').click()`);
    return this.read();
  },
  // What a flight does in the air, for the tasks
  turn: (n, way = 1) =>
    P.run(
      `S.airT = 5; S.agl = 100; for (let i = 0; i <= 36 * ${n} + 1; i++) { const a = ${way} * i * 10 * DEG; S.vdir.set(Math.sin(a), 0, -Math.cos(a)); SW.careerTasks.step(0.1); }`
    ),
  async ramp() {
    P.run('setupArea.toRamp()');
    await P.wait(1);
  },
  // astray: fly at the barrel this many degrees round from the one that is asked for
  async end(landKind, crash, astray = 0) {
    // (a lesson of the tutorial that judges the flying: fly what it asks, wings level. The S turn's first leg comes first)
    P.run(`{ const n = SW.lessons.current(), l = n === null ? null : SW.lessons.LESSONS[n];
      if (l && !l.feet) {
        const fly = (turn, t, bar) => { const st = E.world.start, a = turn * DEG;
          S.vel.set(10 * (st.dx * Math.cos(a) - st.dz * Math.sin(a)), 0, 10 * (st.dz * Math.cos(a) + st.dx * Math.sin(a)));
          const b = SW.hillsGround.barrels(GL.key).find(q => q.angle === turn); // (20 m before that barrel)
          S.pos.set(b.x - 2 * S.vel.x, S.pos.y, b.z - 2 * S.vel.z);
          S.q.setFromEuler(new THREE.Euler(0, Math.atan2(-S.vel.x, -S.vel.z), 0, 'YXZ')); S.airT = t; input.pitch = bar; SW.lessons.track(); };
        if (l.via) { fly(l.via, 1, 0); fly(l.via, 2.5, 0); }
        fly((l.turn || 0) + ${astray}, 10, 0);
      } }`);
    P.run(`S.landKind = ${JSON.stringify(landKind)}; crashCause = ${JSON.stringify(crash || '')};`);
    P.run('FF.air = Math.max(FF.air, 60); S.airT = Math.max(S.airT, 60)');
    if (crash) P.run(`state = 'flying'; crash()`);
    else P.run(`S.pos.set(E.world.lz.x, E.groundAt(E.world.lz.x, E.world.lz.z) + 2.7, E.world.lz.z); state = 'flying'; land()`);
    await P.wait(6);
  },
  now: () =>
    P.run(
      `({ state, world: worldKey, glider: GL.key, hill: SW.hill(), apron: SW.apron.on, wind: wind.level, hour: SW.day.hour, on: SW.career.on() })`
    ),
  save: () => P.run('SW.career.progress()')
});

const PARTS = {
  // The pilot's name: asked once before anything, by a new career and by one kept from before; kept safe to show
  async name() {
    const P = open({ callsign: '', career: JSON.stringify({ step: 4, flights: 12, money: 300 }) }),
      A = act(P),
      money = () => A.save().money;
    await P.click('#btnCareer');
    check('a career without a name is asked for one', P.run('SW.careerUi.open()') && P.text('#ccTag') === 'PILOT', P.text('#ccTag'));
    P.run(`$('ccBtns').lastElementChild.click()`);
    check('no name, no flight', P.text('#ccTag') === 'PILOT' && P.run('SW.pilot.name()') === '');
    P.run(`document.querySelector('[data-act="suggest:1"]').click()`);
    check('a name can be suggested', P.run(`$('pilotName').value.length > 0`));
    P.run(`$('pilotName').value = '  <b>Jay</b>   "the" pilot of the ridge  '; $('ccBtns').lastElementChild.click()`);
    await P.wait(2);
    const name = P.run('SW.pilot.name()');
    check('the name is kept, short and without markup', name === 'bJayb the pilot', name);
    check('and SETTINGS shows it', P.run(`$('callsign').value`) === name);
    check('the career is as it was', money() === 300 && A.save().flights === 12, money());
    check('then the career goes on', P.text('#ccTag') !== 'PILOT', P.text('#ccTag'));
    P.run(`SW.careerUi.close(); toMenu()`);
    await P.click('#btnCareer');
    check('it is not asked again', P.text('#ccTag') !== 'PILOT', P.text('#ccTag'));
    P.run(`SW.careerUi.close(); SW.careerUi.page('log'); document.querySelector('[data-act="name:1"]').click()`);
    check('the LOGBOOK changes it', P.run(`$('pilotName').value`) === name, P.run(`$('pilotName').value`));
    P.run(`$('pilotName').value = 'Jay K'; $('ccBtns').lastElementChild.click()`);
    check('back to the LOGBOOK with the new name', P.text('#ccTag') === 'LOGBOOK' && /Jay K/.test(P.text('#ccBody')), P.text('#ccTag'));
  },
  async order() {
    const P = open({ windLevel: 3 }),
      A = act(P);
    check('CAREER is on the home page', P.shows('#btnCareer') && /lesson 1 of 5/.test(P.text('#careerSub')), P.text('#careerSub'));
    const cards = await A.fly();
    check('the welcome card comes first', cards.join() === 'welcome', cards);
    let n = A.now();
    check(
      'it starts the first lesson: the Alpha, the small hill, calm',
      n.state === 'ready' && n.world === 'hills' && n.glider === 'alpha' && n.hill === 'small' && n.wind === 0 && n.apron,
      n
    );
    await A.end('wheels');
    check(
      'rolled in: the small hill wants your feet',
      P.text('#resTitle') === 'Try again' && P.text('#btnAgain') === 'TRY AGAIN' && A.save().lesson === 0,
      P.text('#resSub')
    );
    await A.fly('#btnAgain');
    check('the tutorial sets it up', P.run('SW.lessons.current()') === 0);
    await A.end('perfect');
    check('on your feet passes', P.text('#resTitle') === 'Passed' && A.save().lesson === 1, P.text('#resSub'));
    await A.fly('#btnAgain');
    check('the H1 card has been read', A.save().seen.h1 === 1);
    check('then the big hill', A.now().hill === 'big' && A.now().wind === 0, A.now());
    await A.end(null, 'ground');
    check('a crash does not pass', A.save().lesson === 1);
    await A.fly('#btnAgain');
    for (let i = 1; i < 4; i++) {
      await A.end('wheels');
      await A.fly('#btnAgain');
    }
    await A.end('loop');
    check('a lesson is not passed with a ground loop', A.save().lesson === 4, A.save());
    await A.fly('#btnAgain');
    await A.end('wheels');
    check('after the fifth it is off to Lookout', A.save().step === 1 && P.text('#btnAgain') === 'TO LOOKOUT', [
      A.save(),
      P.text('#btnAgain')
    ]);
    await P.click('#btnMenu');
    await P.wait(1);
    n = A.now();
    check(
      'MENU: your own site and glider are back',
      !n.on &&
        n.world === 'lookout' &&
        n.glider === 'sport' &&
        P.run(`store.get('glider')`) === 'sport' &&
        P.run(`store.get('world')`) === 'lookout',
      n
    );
  },

  async morning() {
    const P = open({ career: JSON.stringify({ step: 1, lesson: 0, upright: false, prone: 0, day: 2 }) }),
      A = act(P);
    const cards = await A.fly();
    check(
      'H1, H2, and no briefing before the mountain',
      cards.join().includes('h2') && A.save().seen.mountain && A.save().seen.tour && !P.run('SW.careerUi.open()'),
      cards
    );
    let n = A.now();
    check(
      'the morning starts on the ramp at Lookout, on the Alpha',
      n.state === 'ready' && n.world === 'lookout' && n.glider === 'alpha' && n.wind === 0 && !P.run('SW.day.on'),
      n
    );
    check('no vario, on the bar or on the screen', P.run(`SW.vario.kind === 'off' && document.body.classList.contains('noVario')`));
    check('the Alpha has guidance', P.run('SW.career.guided()'));
    check('the first flight wears the apron', A.now().apron, A.now());
    P.run(`startLaunch(); state = 'flying'; S.upright = true; S.airT = 4; S.agl = 100; goProne(); launchTap()`);
    check('...and nothing makes it go prone', P.run('S.upright') === true);
    await A.end('perfect');
    check('landed on your feet: signed off for prone', A.save().upright === true, P.text('#resSub'));
    check('...with recognition', A.save().xc === 5 && A.save().flights === 1, A.save());
    await A.fly('#btnAgain');
    n = A.now();
    check('straight back to the ramp', n.state === 'ready' && !P.run('SW.day.on'), n);
    check('the next flight is still in the apron', A.now().apron);
    P.run(`startLaunch(); state = 'flying'; S.upright = true; S.airT = 4; S.agl = 100; goProne()`);
    check('...and goes prone', P.run('S.upright') === false);
    await A.end('firm');
    check('on to the Falcon', A.save().step === 3 && A.save().day === 3, A.save());
    await A.fly('#btnAgain');
    n = A.now();
    check('the Falcon starts on the Lookout ramp', n.world === 'lookout' && n.glider === 'falcon' && n.state === 'ready', n);
    await A.end('firm');
    await A.fly('#btnAgain');
    check('prone on the Falcon', !P.run('SW.career.upright()') && A.now().state === 'ready');
    await A.end('firm');
    check('four mountain flights, two on each wing', A.save().flights === 4 && A.save().falconFlights === 2, A.save());
    check('the results are short, the rest is behind DETAILS', P.run(`$('result').classList.contains('brief') && !$('btnResMore').hidden`));
    P.run(`$('btnResMore').click()`);
    check('...and DETAILS shows it', P.run(`!$('result').classList.contains('brief') && $('btnResMore').hidden`));
    const daily = await A.fly('#btnAgain');
    check('full day at four flights', daily.join() === 'gift,daily' && A.now().state === 'setup' && P.run('SW.day.on'), [daily, A.now()]);
    check(
      '...with a first Falcon of your own, the one you fly',
      A.save().fly === 'usedFalcon' && A.save().wings.usedFalcon.gift === 1,
      A.save().wings
    );
    check('Daily flying has a record of its own', !P.run(`store.get('fullDay')`));
    P.run('toMenu()');
    await P.wait(1);
    check('outside career mode your vario is back', P.run(`SW.vario.kind !== 'off' && !document.body.classList.contains('noVario')`));
  },

  async again() {
    const P = open({}),
      A = act(P);
    await A.jump('falcon');
    await A.end('wheels');
    check('not on your feet: still upright next', !A.save().upright);
    await A.fly('#btnAgain');
    check('repeat on the ramp', A.now().state === 'ready' && A.now().glider === 'falcon', A.now());
    check('a retry counts, and the guide goes on', A.save().falconFlights === 1 && P.run('SW.career.guided()'));
    await A.end('firm');
    const cards = await A.fly('#btnAgain');
    check('flight four unlocks the day even with a retry', cards.join() === 'daily' && A.now().state === 'setup', A.now());
    check('the prone task carries over', !P.run('SW.career.upright()') && P.run("SW.career.tasks()[0].key === 'turn360'"));
    const day = A.save().day;
    P.run('SW.day.start(8); SW.dayWind.atLaunch = out => Object.assign(out || {}, { speed: 1, from: 0 })');
    await A.ramp();
    await A.end('firm');
    check('finishing the task leaves the day running', A.save().step === 4 && A.save().day === day && !P.run('SW.fullDay.info().over'));
  },

  async middle() {
    const P = open({ career: JSON.stringify({ step: 1, lesson: 0, upright: true, prone: 0, day: 2, flights: 1 }) }),
      A = act(P);
    await A.fly();
    await A.end('wheels');
    check('on the wheels in the middle of the field it is not', !A.save().done.bar && A.save().step === 1, A.save());
    await P.click('#btnMenu');
    await P.wait(1);
    P.run(
      `store.set('career', JSON.stringify({ step: 1, lesson: 0, upright: true, prone: 0, day: 2, flights: 1 })); SW.fullDay.forgetCareer()`
    );
    await A.fly();
    await A.end('firm');
    check(
      'on your feet does the task, and nobody speaks of the target',
      !!A.save().done.bar && !/Bullseye|target/i.test(P.text('#resSub')),
      P.text('#resSub')
    );
    check('...and moves you on to the Falcon at once', A.save().step === 3 && !P.run('SW.day.on'), A.save());
  },

  async falcon() {
    const P = open({ career: JSON.stringify({ step: 2, lesson: 4, day: 3, flights: 2 }), lessons: '9' }),
      A = act(P);
    await A.fly();
    check(
      'an old Falcon hill save opens on the Lookout ramp',
      A.now().glider === 'falcon' && A.now().world === 'lookout' && !P.run('SW.lessons.on()') && A.now().state === 'ready',
      A.now()
    );
    check('first Falcon flight', A.save().falconFlights === 0 && P.run('SW.career.guided()'));
  },

  // Soaring rated: the log, a used Falcon, a vario and a parachute
  async soaring() {
    const P = open({}),
      A = act(P);
    await A.jump('start');
    P.run('SW.careerUi.close(); SW.talk.close && SW.talk.close(); SW.career.skipSchool(true)');
    const s = P.run('SW.career.progress()'),
      w = s.wings.usedFalcon;
    check('you fly a used Falcon', s.fly === 'usedFalcon' && s.boxes[0] === 'usedFalcon' && !w.gift, s.wings);
    check('...bare, its sail half worn, with colors of its own', w.h === 40 && !w.speed && !w.down && !w.king && !!w.paint, w);
    check('...efficiency 6: the sail, pod and helmet', P.run('SW.career.efficiency()') === 6, P.run('SW.career.efficiency()'));
    check('...with a pod, helmet, parachute and vario', Object.keys(s.kit).sort().join() === 'chute,helmet,pod,vario', s.kit);
    check('...past the beginner limits', s.flights === 25 && s.air === 3 * 3600 && !P.run('SW.career.guided()'), s);
    check(
      '...only cards that wait at their thing in the van',
      P.run('SW.career.cards()').every(k => ['mountain', 'daily', 'dayTasks', 'dayRest', 'tow'].includes(k)),
      P.run('SW.career.cards()')
    );
    check('...without the van no tips that would pile up', !P.run('SW.career.cards()').some(k => /^day(Tasks|Rest)$/.test(k)));
    P.run('SW.FEAT.vanHome = true');
    const after = (n, more = {}) =>
      P.run(`{ const s = SW.career.progress(); s.flights = 25 + ${n}; Object.assign(s, ${JSON.stringify(more)}); store.set('career', JSON.stringify(s)); }
        SW.career.cards()`);
    check('...Joe comes over after two flights, not before', !after(1).includes('aero') && after(2).includes('aero'), after(2));
    check('...the tips of the first days go after five flights', after(4).includes('dayRest') && !after(5).includes('dayRest'), after(5));
    check(
      '...the Sport 3 is talked of after three days',
      !after(0, { day: 6 }).includes('sport3') && after(0, { day: 7 }).includes('sport3'),
      after(0)
    );
    check('...and an old rated save without a head start gets none', !after(0, { headStart: null }).includes('dayRest'), after(0));
  },

  // The Falcon you are given once the school's flights are behind you
  async gift() {
    const P = open({}),
      A = act(P),
      save = more =>
        P.run(`{ const s = SW.career.progress(); Object.assign(s, ${JSON.stringify(more)}); store.set('career', JSON.stringify(s)); }`);
    const cards = await A.jump('start');
    check('nothing before the school’s flights', cards.join() === 'welcome' && !A.save().wings.usedFalcon, A.save().wings);
    P.run('SW.careerUi.close(); SW.talk.close && SW.talk.close(); SW.career.skipSchool()');
    const s = P.run('SW.career.progress()');
    check(
      'skipping the school gives it too',
      s.fly === 'usedFalcon' && s.boxes[0] === 'usedFalcon' && s.wings.usedFalcon.h === 80,
      s.wings
    );
    check('...bagged out and bare: a 0, like the rental', P.run('SW.career.efficiency()') === 0 && !s.wings.usedFalcon.speed);
    check('...and it sells for $50', P.run(`SW.career.sellPrice('usedFalcon')`) === 50);
    check('...you keep it, so no other Falcon until you sell', !P.run(`SW.career.buy('falcon')`));
    save({ money: 0 });
    P.run(`SW.career.dev.total()`);
    check(
      'totaled: the rental is there for you',
      /rental Falcon/.test(P.run('SW.career.stop()') || '') || P.run(`SW.career.flyWith('school')`),
      A.save().wings
    );
    P.run(`SW.career.flyWith('school')`);
    check(
      '...and it is not given twice',
      P.run('SW.career.progress().fly') === 'school' && !P.run(`SW.career.progress().wings.usedFalcon`)
    );
    save({ wings: { school: { h: 0, broken: 0 }, usedFalcon: { h: 80, broken: 0, gift: 1 } } });
    check('sold: $50, and you are on the rental', P.run(`SW.career.sell('usedFalcon')`) === 50 && A.save().money === 50);
    check('...with no second one', !P.run(`SW.career.progress().wings.usedFalcon`));
    // A career of before: with a glider of its own it gets none, without one it does
    const older = { gift: 0, wings: { school: { h: 0, broken: 0 }, usedMalibu: { h: 60, broken: 0 } }, fly: 'usedMalibu' };
    save(older);
    check('an older career with a glider gets none', !P.run(`SW.career.progress().wings.usedFalcon`));
    save({ gift: 0, wings: { school: { h: 0, broken: 0 } }, fly: 'school' });
    check('an older career without one gets it', P.run(`SW.career.progress().fly`) === 'usedFalcon');
  },

  // No target on the first ten mountain flights; then Dusty explains it, and Suki comes over after the landing of flight 11 and bets on the next one
  async suki() {
    const P = open({}),
      A = act(P),
      land = async ft => {
        P.run(`{ const X = E.world.lz.x + ${ft} * 0.3048, Z = E.world.lz.z; S.pos.set(X, E.groundAt(X, Z) + 2.7, Z); S.v = 10; S.vel.set(0, -1, -4);
          S.landKind = 'firm'; S.injured = false; S.upright = true; S.airT = 60; FF.air = 60; FF.spotD = ${ft} * 0.3048; state = 'flying'; crashCause = ''; land() }`);
        await P.wait(6);
        const said = P.run('SW.careerUi.open()') ? P.text('#ccBody') : '';
        for (let i = 0; i < 6 && P.run('SW.careerUi.open()'); i++) {
          P.run(`$('ccBtns').lastElementChild.click()`);
          await P.wait(4);
        }
        return said;
      },
      offers = () => P.run(`SW.career.extras().some(t => t.key === 'xSuki')`);
    const aboutTarget = () => P.run(`SW.career.tasks().some(t => t.target || /target/.test(t.text))`),
      ringsShown = async () => {
        await P.wait(0.5);
        return P.run(`(() => { const all = []; scene.traverse(o => { const g = o.geometry && o.geometry.parameters;
          if (g && g.radialSegments === 48 && g.height === 0.1 && [11.43, 7.92, 4.4, 1.76].includes(g.radiusTop)) all.push(o.visible); }); return all.join(); })()`);
      },
      row = () => P.run(`ffParts().some(q => q[0] === 'Spot landing')`);
    await A.jump('daily');
    for (let n = 4; n < 10; n++)
      for (const solo of [0, 1]) {
        P.run(
          `{ const s = SW.career.progress(); Object.assign(s, { flights: ${n}, solo: ${solo} }); store.set('career', JSON.stringify(s)); }`
        );
        const all = P.run(`(() => { const T = SW.careerTasks, was = store.get('career'), out = [];
          for (let i = 0; i < 8; i++) { const [t] = SW.career.tasks(); if (!t) break; out.push(t.text); const s = SW.career.progress(); s.done[t.key] = 1; store.set('career', JSON.stringify(s)); }
          store.set('career', was); return out; })()`);
        if (!all.length || all.some(t => /target|rings/.test(t)))
          check(`flight ${n + 1}, solo ${solo}: a task, not about the target`, false, all);
      }
    await A.jump('spot');
    check('flight 10: no target on the field', (await ringsShown()) === 'false,false,false,false' && !aboutTarget(), await ringsShown());
    const spot = await land(60);
    check('...no points for it', !row() && P.run('FF.spot') === 0 && P.run('FF.spotD') > 0);
    check(
      '...after the landing Dusty explains spot landings',
      A.save().flights === 10 && /spot landings/.test(spot) && !!A.save().seen.spot,
      spot
    );
    check('...and the rings do not come up under you', (await ringsShown()) === 'false,false,false,false', await ringsShown());
    await A.fly('#btnAgain');
    check('flight 11: there it is', (await ringsShown()) === 'true,true,true,true', await ringsShown());

    await A.jump('suki');
    check('before flight 11 nobody bets', !offers());
    const hello = await land(200);
    check('...and it counts again', row());
    check('flight 11: Suki says hello', A.save().flights === 11 && /Suki/.test(hello) && offers(), [A.save().flights, hello]);
    await A.fly('#btnAgain');
    const no = await land(160);
    check('not closer: one line on the results, no card', !no && /you 160 ft, she 120 ft/.test(P.text('#resSub')), [no, P.text('#resSub')]);
    await A.fly('#btnAgain');
    const { money } = A.save(),
      won = await land(80);
    check('closer: she says so and pays once', /80 ft!/.test(won) && A.save().money >= money + 10 && !offers(), [
      won,
      A.save().money - money
    ]);
    await A.fly('#btnAgain');
    check('...and that was it', !(await land(60)));
    await A.jump('free');
    await land(60);
    check('after twenty flights she no longer comes', !A.save().seen.suki && !offers());
  },

  // Daily flying: when you may launch, tasks, a crash and the shop, work
  async daily() {
    const P = open({}),
      A = act(P),
      stop = (hour, mph, from = 0) => {
        P.run(`SW.day.start(${hour}); globalThis._al = globalThis._al || SW.dayWind.atLaunch;
          SW.dayWind.atLaunch = out => Object.assign(out || {}, { speed: ${mph * 0.44704}, from: ${from} })`);
        return P.run('SW.career.stop()');
      };
    const cards = await A.jump('daily');
    check('daily flying is explained', cards.join() === 'daily', cards);
    P.run(`SW.career.flyWith('school')`); // (not the Falcon you were given: the school mends its own for nothing)
    check('on the school’s Falcon, at dawn', A.now().glider === 'falcon' && A.now().state === 'setup' && A.now().hour < 8, A.now());
    check('flight 5: 3 mph at 9', stop(9, 3) === '', stop(9, 3));
    check('...up to 6 mph', stop(9, 6) === '' && /6 mph/.test(stop(9, 7)));
    check('...and a cutoff of 11', stop(10.5, 5) === '' && /11/.test(stop(11, 3)));
    check('...not with 3 mph from behind', /behind/.test(stop(9, 3, 180)));
    stop(12, 3);
    await P.wait(1);
    check('outside your hours the ramp button says until when', /NO LAUNCH UNTIL 5:00 PM/.test(P.text('#btnToRamp')), P.text('#btnToRamp'));
    await A.ramp();
    check(
      '...and a press brings the card on launch hours',
      P.run('SW.careerUi.open()') && P.text('#ccTag') === 'WHEN YOU CAN LAUNCH' && /WORK/.test(P.text('#ccBtns')),
      P.text('#ccTitle')
    );
    const tired = P.run(`{ const s = SW.career.progress(); s.energy = 100; store.set('career', JSON.stringify(s)); s.day }`);
    P.run(`$('ccBtns').lastElementChild.click()`);
    await P.wait(1);
    check(
      'resting until evening: the same day, more energy, and you may launch',
      P.run('SW.day.hour') >= 17 &&
        A.save().day === tired &&
        A.save().energy === 125 &&
        A.now().state === 'setup' &&
        P.run('SW.career.stop()') === '',
      [P.run('SW.day.hour'), A.save().energy, P.run('SW.career.stop()')]
    );
    stop(9, 7);
    await P.wait(1);
    await A.ramp();
    check(
      'too much wind: TO THE RAMP says so, and a press brings a card with your wind and how much it blows',
      A.now().state === 'setup' &&
        /^TOO WINDY TODAY/.test(P.text('#btnToRamp')) &&
        P.run('SW.careerUi.open()') &&
        /wind is 7 mph.*flight 5 you may launch in up to 6 mph/.test(P.text('#ccBody')),
      [P.text('#btnToRamp'), P.text('#ccBody')]
    );
    P.run('SW.careerUi.close()');
    // A windy day as it goes by, 11.8 mph in the afternoon: 5 PM comes with 10 mph, and only later it is calm enough for flight 5
    P.run(`SW.dayWind.atLaunch = globalThis._al; setWind(2); wind.dayCross = wind.dayOff = 0; SW.day.weather = null; SW.day.fromBehind = 4 * 0.44704;
      SW.day.blow = 1; SW.day.start(15); SW.day.blow = (11.8 * 0.44704) / SW.dayWind.atLaunch({}).speed; SW.day.start(13)`);
    await P.wait(1);
    const late = P.run('SW.career.opensAt()');
    check('at 1 PM the ramp does not promise 5 PM, but the hour the wind allows', late > 19 && late < 20 && P.text('#btnToRamp').includes(`NO LAUNCH UNTIL ${P.run(`SW.day.text(${late})`)}`), [late, P.text('#btnToRamp')]); // prettier-ignore
    check('...and looking ahead leaves the clock alone', P.run('SW.day.hour') < 13.1, P.run('SW.day.hour'));
    P.run('SW.day.start(17.02)');
    await P.wait(1);
    check('at 5:01 PM it is too windy until then', /^TOO WINDY UNTIL 7:/.test(P.text('#btnToRamp')), P.text('#btnToRamp'));
    await A.ramp();
    check('...and a press offers to rest until then', /REST UNTIL 7:/.test(P.text('#ccBtns')), P.text('#ccBtns'));
    P.run(`$('ccBtns').lastElementChild.click()`);
    await P.wait(1);
    check('...after which you may launch', P.run('SW.career.stop()') === '' && P.text('#btnToRamp').startsWith('TO THE RAMP'), [P.run('SW.day.hour'), P.run('SW.career.stop()')]); // prettier-ignore
    P.run('SW.day.start(8)');
    await P.wait(1);
    check(
      'at 8 AM the wind is from behind until about 9',
      /^WIND FROM BEHIND UNTIL (8|9):/.test(P.text('#btnToRamp')),
      P.text('#btnToRamp')
    );
    stop(9, 3);
    await A.ramp();
    check('the third Falcon flight has a landing task', P.run("SW.career.guided() && SW.career.tasks()[0].key === 'guidedField'"));
    await A.end('firm');
    check('a guided landing does the task', A.save().done.guidedField, P.text('#resSub'));
    check('...and says so', /^TASK DONE/.test(P.text('#resTag')), P.text('#resTag'));
    const beforeBox = P.run("store.get('career')");
    P.run(
      `{ const s = SW.career.progress(); s.falconFlights = 5; s.flights = 7; s.done.both360 = 1; store.set('career', JSON.stringify(s)); }`
    );
    check('the guide lasts through ten flights', P.run('SW.career.guided()'));
    check(
      '...and not the eleventh',
      !P.run(`{ const was = store.get('career'); store.set('career', JSON.stringify({ ...SW.career.progress(), flights: 10 }));
        const on = SW.career.guided(); store.set('career', was); on }`)
    );
    // told to leave the bar alone: no ride, and the school's turns and the box are yours at once
    check(
      'from the fifth flight you may fly it all yourself',
      P.run(`SW.career.soloChoice() && (SW.career.setSolo(true), !SW.career.guided() && !/^guided/.test(SW.career.tasks()[0].key))`)
    );
    // The box pattern is next: each corner's marker stands on the ground, close enough to where the corner counts
    const marks = JSON.parse(
      P.run(`{ const was = state, out = []; state = 'flying'; SW.careerTasks.reset();
        for (const b of E.world.box) { S.airT = 60; S.pos.set(b.x + 200, 400, b.z + 200); updatePip();
          out.push([b.name, SW.careerUi.corner() === b && !pip.hidden, Math.abs(pipT.y - E.groundAt(b.mark.x, b.mark.z)), Math.hypot(pipT.x - b.x, pipT.z - b.z)]);
          S.pos.set(b.mark.x, 400, b.mark.z); SW.careerTasks.step(0.01); }
        state = was; SW.careerTasks.reset(); JSON.stringify(out); }`)
    );
    check(
      'the box pattern’s markers stand on the ground, where you have to fly',
      marks.length === 4 && marks.every(m => m[1] && m[2] < 0.1 && m[3] < 60),
      marks
    );
    P.run(`store.set('career', ${JSON.stringify(beforeBox)})`);
    // Flying over places, above cloudbase, close to things and swooping (the tasks of later on)
    const seen = JSON.parse(
      P.run(`{ const was = state, T = SW.careerTasks, W = E.world, at = W.places, out = {};
        const fly = (x, y, z, o = {}) => { S.airT = 60; S.pos.set(x, y, z); S.prox = o.prox ?? 99; S.proxKind = o.kind || 'ground'; S.v = o.v ?? 12; S.upright = !!o.upright; S.stalled = false; };
        const run = (s, n) => { for (let i = 0; i < n; i++) T.step(s); };
        state = 'flying'; T.reset();
        fly(0, S.launchG, W.start.z - 50); run(0.1, 1); out.nothing = JSON.parse(JSON.stringify(T.sum(state, null)));
        for (const k of ['canyon', 'covenant', 'point']) { fly(at[k].x, 700, at[k].z); run(0.1, 1); }
        fly(0, 900, at.sandBrow(0) - 200); run(0.1, 1); out.places = T.sum(state, null).seen;
        out.sandFar = (W.start.z - at.sandBrow(0)) / 1609;
        fly(0, SW.day.now.base + 40, -500); run(0.1, 1); out.above = T.sum(state, null).above;
        fly(-600, 400, 100, { prox: 8, kind: 'tree' }); run(0.5, 9); fly(-600, 400, 100); run(0.5, 1); fly(-600, 400, 100, { prox: 8, kind: 'tree' }); run(0.5, 2); out.prox = T.sum(state, null).prox;
        T.reset(); const lz = W.box[0]; fly(lz.x, 250, lz.z, { prox: 3 }); run(1, 5); out.field = T.sum(state, null).prox;
        T.reset(); fly(-600, 400, 100, { prox: 3, upright: true }); run(1, 5); out.upright = T.sum(state, null).prox;
        const g = at.gazebos[0]; T.reset(); fly(g.x + 8, g.y + 7, g.z, { v: 12 }); run(0.1, 1); out.slow = T.sum(state, null).gazebo; fly(g.x + 8, g.y + 7, g.z, { v: 18 }); run(0.1, 1); out.gazebo = T.sum(state, null).gazebo;
        T.reset(); fly(W.start.x + 20, S.launchG + 8, W.start.z, { v: 18, prox: 6 }); run(0.1, 1); out.launch = T.sum(state, null).swooped;
        T.reset(); fly(0, 1700, -500); run(0.1, 1); const high = T.sum('landed', null);
        out.mile = [T.get('mile').test(high), T.get('mile').test({ ...high, top: 1600 }), T.get('mile').upTo(high)];
        out.two = [7199, 7200].map(air => T.get('two').test({ ...high, air }));
        out.pay = [...T.SCHOOL, ...T.GUIDED, ...T.OPEN].map(t => t.pay);
        state = was; T.reset(); JSON.stringify(out); }`)
    );
    check(
      'a flight over nothing in particular has seen nothing',
      !Object.keys(seen.nothing.seen).length && !seen.nothing.above && !seen.nothing.gazebo && !seen.nothing.swooped,
      seen.nothing
    );
    check(
      'flying over the four places counts',
      ['canyon', 'covenant', 'point', 'sand'].every(k => seen.places[k]),
      seen
    );
    check('...Sand Mountain is across the valley', seen.sandFar > 1.5 && seen.sandFar < 6, seen.sandFar);
    check('getting above cloudbase counts', seen.above);
    check('proximity is the longest time in one go', Math.abs(seen.prox - 4.5) < 0.01, seen.prox);
    check('...not on the landing field, nor upright', seen.field === 0 && seen.upright === 0, [seen.field, seen.upright]);
    check('a gazebo is swooped fast, not slowly', seen.gazebo && !seen.slow, seen);
    check('swooping launch counts', seen.launch);
    check('mile high is 5,280 ft above sea level', seen.mile[0] && !seen.mile[1] && seen.mile[2] === '5280 of 5280 ft', seen.mile);
    check('two hours in the air is its own task', !seen.two[0] && seen.two[1], seen.two);
    check(
      'every task pays $5 to $100',
      seen.pay.every(p => p >= 5 && p <= 100),
      seen.pay
    );
    const six = await A.fly('#btnAgain');
    check(
      'Jordan comes before flight 6, which keeps the limits',
      six.join() === 'tow' && stop(10.5, 5) === '' && !!stop(11, 5) && !!stop(10.5, 7),
      six
    );

    check('...and evenings from 5, in the same wind', stop(17.2, 5) === '' && !!stop(16.5, 3) && !!stop(18, 7), [
      stop(16.5, 3),
      stop(18, 7)
    ]);

    // work
    P.run('SW.day.start(12)');
    const paid = A.save().money; // (the tasks done so far)
    check('a task pays the first time it is done', paid === 10, paid); // (guidedField, the only one judged here since the morning)
    P.run(`SW.careerUi.page('work'); document.querySelector('[data-act="work:2"]').click()`);
    check('work shows a picture', P.run(`!!document.querySelector('#ccBody svg')`), P.text('#ccTitle'));
    await P.wait(3);
    check('two hours earn $30 and take two hours', A.save().money === paid + 30 && Math.abs(A.now().hour - 14) < 0.1, [
      A.save().money,
      A.now().hour
    ]);
    P.run('SW.careerUi.close()');

    // a full shift, and big jobs that come and go
    const day1 = P.run(`store.get('career')`),
      hoursAt = h => P.run(`SW.career.workHours(${h})`).join();
    check('an 8 hour shift, as long as it ends by 8 PM', hoursAt(12) === '1,2,4,8' && hoursAt(12.5) === '1,2,4', [
      hoursAt(12),
      hoursAt(12.5)
    ]);
    const days = P.run(`(() => { const out = [];
      for (let i = 0; i < 300; i++) { const s = SW.career.progress(); s.gigs = { day: 0, list: [] }; store.set('career', JSON.stringify(s)); SW.career.begin(); out.push(SW.career.progress().gigs.list); }
      return out; })()`),
      all = days.flat(),
      none = days.filter(d => !d.length).length;
    check('big jobs come up on some days, not on all', none > 30 && none < 130 && all.length > 200, [none, all.length]);
    P.run(
      `{ const s = SW.career.progress(); s.gigs = { day: s.day, list: [{ key: 'steps', from: 9, to: 10 }] }; store.set('career', JSON.stringify(s)); }`
    );
    const at = h => P.run(`SW.career.gigs(${h})`).length;
    check('one comes up, and is gone when nobody takes it', !at(8.9) && at(9) === 1 && at(10) === 1 && !at(10.1));
    P.run('SW.career.begin()');
    check('...the day keeps its own', at(9.5) === 1);
    P.run('SW.day.start(9.5)');
    await P.wait(0.2);
    check('the WORK button tells', /BIG JOB/.test(P.text('[data-career="work"]')), P.text('[data-career="work"]'));
    const had = A.save().money;
    P.run(`SW.career.dev.add('energy', 200)`);
    P.run(`SW.careerUi.page('work'); document.querySelector('[data-act="gig:steps"]').click()`);
    await P.wait(3);
    check(
      '8 hours for $180 and 80 energy, once',
      A.save().energy === 120 && A.save().money === had + 180 && Math.abs(A.now().hour - 17.5) < 0.1 && !at(9.5),
      [A.save().money, A.now().hour]
    );
    P.run(`SW.careerUi.close(); store.set('career', ${JSON.stringify(day1)}); SW.day.start(12)`);

    // a broken glider
    P.run(`SW.career.dev.break(); SW.career.dev.add('money', 35)`);
    const had35 = A.save().money;
    check('a broken glider does not fly', /Broken/.test(stop(9, 3)));
    check('...until it is mended', P.run(`SW.career.buy('fix')`) && stop(9, 3) === '' && A.save().money === had35, A.save()); // (the school's: free)
    check('what you can’t pay you don’t get', P.run(`SW.career.buy('usedRx')`) === false);

    const sixteen = await A.jump('vario');
    check(
      'flight 16: the vario card, but no vario yet',
      sixteen.join() === 'vario' && P.run(`SW.vario.kind === 'off' && SW.career.noVario()`),
      sixteen
    );
    P.run(`SW.career.buy('vario'); SW.careerUi.refit()`);
    check('a vario for $50 is the simple one', A.save().money === 0 && P.run(`SW.vario.kind === 'classic' && !SW.career.noVario()`), [
      A.save().money,
      P.run('SW.vario.kind')
    ]);
    P.run(`SW.career.dev.add('money', 300); SW.career.buy('nav'); SW.careerUi.refit(); SW.careerUi.close()`);
    check('...the thermal assistant is $300', A.save().money === 0 && P.run(`SW.vario.kind`) === 'thermal', [
      A.save().money,
      P.run('SW.vario.kind')
    ]);
    // the thermal assistant's level (src/sim/thermal-skill.js)
    const level = () => P.run('SW.thermalSkill.level()');
    P.run(`store.set('tryouts', '1')`);
    check('with it the thermal assistant is at level 1', level() === 1 && P.run(`SW.tryouts.on('ride')`), level());
    P.run(`SW.career.dev.add('nav', 4.99)`);
    const before = level();
    P.run(`S.airT = 60; FF.air = 60; S.pos.y = E.groundAt(S.pos.x, S.pos.z) + 2; state = 'flying'`);
    const said = P.run(`SW.career.judge('landed', 'firm').note`);
    check('...and after 5 hours with it at level 2, which it says', before === 1 && level() === 2 && /assistant level 2/.test(said), [
      before,
      level(),
      said
    ]);
    P.run(`SW.careerUi.page('log')`);
    check('...as does the logbook', /Level 2 of 4/.test(P.text('#ccBody')), P.text('#ccBody'));
    P.run(`SW.careerUi.close(); SW.career.dev.add('nav', 10)`);
    check('...and 15 hours make level 4', level() === 4, level());
    P.run(`{ const s = SW.career.progress(); delete s.kit.nav; store.set('career', JSON.stringify(s)); }`);
    check(
      'without the vario nothing flies by itself, the calm camera works and the keys still hold a bank',
      level() === 0 &&
        ['ride', 'cruise', 'ridge'].every(k => !P.run(`SW.tryouts.on('${k}')`)) &&
        ['keyBank', 'idle', 'calmCam'].every(k => P.run(`SW.tryouts.on('${k}')`))
    );
    check(
      '...and in a custom flight only the calm camera and the thermal ride are on until the DEV screen says otherwise',
      P.run(`(() => { const on = SW.career.on; SW.career.on = () => false; const keys = SW.tryouts.list.map(q => q.key), byDefault = keys.filter(k => SW.tryouts.on(k)).sort().join(); SW.tryouts.set('ride', false); SW.tryouts.set('calmCam', false); const none = keys.every(k => !SW.tryouts.on(k));
        SW.tryouts.set('ride', true); const one = keys.filter(k => SW.tryouts.on(k)).join(); SW.tryouts.set('ride', false); SW.tryouts.set('calmCam', true); SW.tryouts.set('ride', true); SW.career.on = on; return byDefault === 'calmCam,ride' && none && one === 'ride'; })()`)
    );
    P.run(`store.set('tryouts', '0')`);
    const free = await A.jump('free');
    check('after 20 flights: any hour, any wind', free.join() === 'free' && stop(14, 12) === '' && stop(18, 9) === '', [
      free,
      stop(14, 12)
    ]);
    P.run(`SW.career.flyWith('school')`);
    check('...but midday takes your own gear', /Midday/.test(stop(14, 3)) && stop(18, 3) === '', stop(14, 3));
    check('two tasks are open', P.run('SW.career.tasks().map(t => t.key)').join() === 'thermal,ten,wo1');
    P.run('SW.career.dev.taskDone()');
    check('one done opens the next', P.run('SW.career.tasks().map(t => t.key)').join() === 'ten,ridge,wo1');
    const crew = await A.jump('aero');
    check(
      'Joe comes over after 12 flights with a first wingover on top of the school task',
      crew.join() === 'aero' && P.run(`SW.career.tasks().map(t => t.kind).join()`) === 'xc,aero',
      crew
    );
    check(
      'no word of loops before you own a Litespeed',
      !P.run('SW.career.loops()') &&
        !/loop|upside/i.test(P.run(`JSON.stringify([SW.talkWords.card('aero'), SW.talkWords.card('monkey'), ffParts()])`))
    );
    P.run(`{ const s = SW.career.progress(); s.done.wo1 = 1; store.set('career', JSON.stringify(s)); }`);
    check('two wingover tasks to go: no monkey bar', P.run('SW.career.card()') !== 'monkey' && !P.run('SW.career.monkey()'));
    P.run(`{ const s = SW.career.progress(); s.done.wo3 = 1; store.set('career', JSON.stringify(s)); }`);
    check(
      'after three wingovers in a flight Joe tells of it, and only then is it a task',
      P.run('SW.career.card()') === 'monkey' && !P.run(`SW.career.tasks().some(t => t.key === 'monkey')`)
    );
    const bar = await A.jump('monkey');
    check(
      'told: it is on the list and yours',
      bar.join() === 'monkey' && P.run('SW.career.monkey()') && P.run(`SW.career.tasks().map(t => t.key)[1]`) === 'monkey',
      bar
    );
  },

  // Landing out, trees, a totaled glider, and the recognition they cost
  // Aerotow: from flight 5 on any flying day, $10 to 1,000 ft over launch or $20 to 3,500 ft over the field (docs/AEROTOW.md)
  async tow() {
    const P = open({}),
      A = act(P),
      set = (flights, money) =>
        P.run(`{ const s = SW.career.progress(); s.flights = ${flights}; s.money = ${money}; store.set('career', JSON.stringify(s)); }`),
      day = async (weather = 'normal') => {
        P.run(`SW.fullDay.pickWeather('${weather}'); SW.day.start(9)`);
        await P.wait(1);
      },
      shown = id => P.run(`!$('${id}').hidden && !$('${id}').disabled`);
    await A.jump('daily');
    set(4, 50);
    await day('north');
    check('before 5 flights there is no tow, and no wind day', !P.run('SW.fullDay.towDay()') && !shown('btnTow'));
    P.run(`SW.career.readCard('tow')`);
    set(5, 50);
    await day('north');
    check('from 5 flights a north day is an aerotow day', P.run('SW.fullDay.towDay()') === true);
    check(
      '...one button, for the tug',
      /AEROTOW FROM THE FIELD . from \$10/.test(P.text('#btnToRamp')) && !shown('btnTow'),
      P.text('#btnToRamp')
    );
    check('wind over the back of the mountain does not stop a tow', P.run('SW.career.stop(0)') === '', P.run('SW.career.stop(0)'));
    set(5, 15);
    await P.wait(1);
    check('with $15 the low tow only', P.run('SW.career.stop(0)') === '' && /costs \$20/.test(P.run('SW.career.stop(1)')));
    set(5, 5);
    await P.wait(1);
    check('without $10 there is no tow', /tow costs \$10/.test(P.run('SW.career.stop()')), P.run('SW.career.stop()'));
    set(5, 50);
    P.run(`SW.dayWind.atLaunch = out => Object.assign(out || {}, { speed: 2, from: 180 })`);
    await day();
    check(
      'on a mountain day AEROTOW stands beside the ramp, which says that the wind is from behind',
      shown('btnTow') && /^WIND FROM BEHIND/.test(P.text('#btnToRamp')),
      P.text('#btnToRamp')
    );
    await A.ramp();
    check('...and its card that the tug still flies', /tug can still take you up/.test(P.text('#ccBody')), P.text('#ccBody'));
    P.run('SW.careerUi.close()');
    P.run(`$('btnTow').click()`);
    await P.wait(1);
    check(
      'it asks how high',
      /How high/.test(P.text('#careerCard')) && /1,000 ft over launch/.test(P.text('#careerCard')),
      P.text('#careerCard')
    );
    P.run(`$('careerCard').querySelector('[data-act="tow:0"]').click()`);
    await P.wait(1);
    check('Jordan teaches before the first tow', /Jordan/.test(P.text('#careerCard')), P.text('#careerCard'));
    for (let i = 0; i < 20 && P.run('SW.careerUi.open()'); i++) {
      P.run(`{ const b = $('ccBtns').querySelector('button'); b.click(); }`);
      await P.wait(1);
    }
    await P.wait(2);
    check('...and then you are on the cart behind the tug', P.run('SW.aerotow.on()'), A.now().state);
    check('...for $10', A.save().money === 40, A.save().money);
    check('...with no flight counted yet', A.save().flights === 5, A.save().flights);
    check('nobody flies you to the field after a tow', !P.run('SW.career.guided()'));
    P.run('SW.aerotow.GUST.roll = SW.aerotow.GUST.lift = 0'); // (hands off in still air: off the cart and up behind the tug)
    for (let i = 0; i < 400 && !P.run('SW.aerotow.state.top'); i++) await P.wait(1);
    const over = P.run('(S.pos.y - S.launchG) / 0.3048');
    check('the tug signals at 1,000 ft over launch', Math.abs(over - 1000) < 60, over);
    for (let i = 0; i < 40 && P.run('SW.aerotow.state.phase') !== 'free'; i++) await P.wait(1);
    check('...and lets go of a pilot who stays on', /TUG PILOT/.test(P.run('SW.aerotow.state.why')), P.run('SW.aerotow.state.why'));
    await P.wait(2);
    const f = P.run(`SW.careerTasks.sum('flying', null)`);
    check('the height it gave you counts for no task', f.towed && f.over < 30 && f.top < P.run('S.launchG') + 30, [f.over, f.top]);
    await A.end('perfect');
    await A.read();
    const after = A.save();
    check('the landing counts the flight', after.flights === 6 && after.tows === 1, [after.flights, after.tows]);
    check('...and no 1,000 ft task from the tow', !after.done.thousand && !after.done.ridge, after.done);
  },
  async mishaps() {
    const P = open({}),
      A = act(P),
      set = more =>
        P.run(`{ const s = SW.career.progress(); Object.assign(s, ${JSON.stringify(more)}); store.set('career', JSON.stringify(s)); }`);
    // puts the glider down at x, z (m from the middle of the landing field)
    const down = async (x, z, crash, tree = 0.5) => {
      P.run(
        `SW.day.start(8); SW.dayWind.atLaunch = out => Object.assign(out || {}, { speed: 1, from: 0 }); globalThis._rnd = globalThis._rnd || Math.random`
      );
      await A.ramp();
      P.run(`{ const X = E.world.lz.x + ${x}, Z = E.world.lz.z + ${z}; S.pos.set(X, E.groundAt(X, Z) + 2.7, Z); S.v = 10; S.vel.set(0, -9, -4); S.landKind = 'firm';
        S.dart = false; S.injured = false; S.upright = true; S.airT = 60; FF.air = 60; state = 'flying'; crashCause = '${crash || ''}'; S.hitTree = false; }`);
      if (crash === 'lawndart') P.run('S.dart = true; landingOk()');
      P.run(`Math.random = () => ${tree}`);
      P.run(crash ? 'crash()' : 'land()');
      P.run('Math.random = _rnd');
      await P.wait(6);
    };
    await A.jump('six');
    // (the guided tasks and the side jobs done, so that only the ride and the loss move money)
    const paidUp = P.run(`Object.fromEntries([...SW.careerTasks.GUIDED, ...SW.careerTasks.EXTRA].map(t => [t.key, 1]))`);
    set({ money: 25, xc: 50, flights: 7, falconFlights: 5, done: { ...A.save().done, ...paidUp } });
    const field =
      P.run(`(() => { for (let r = 300; r < 3000; r += 40) for (let a = 0; a < 6.28; a += 0.2) { const x = r * Math.cos(a), z = r * Math.sin(a);
      if (E.world.landable(E.world.lz.x + x, E.world.lz.z + z) && E.world.lzM(E.world.lz.x + x, E.world.lz.z + z) > 1.5) return [x, z]; } })()`);
    await down(0, 0);
    check('on the landing field: no ride', A.save().money === 25 && A.save().xc >= 50, P.text('#resSub'));
    let xc = A.save().xc;
    await A.fly('#btnAgain');
    await down(...field);
    check(
      'landing out: $10 and 5 recognition',
      A.save().money === 15 && A.save().xc === xc - 5 && /landed out/.test(P.text('#resSub')),
      P.text('#resSub')
    );
    await A.fly('#btnAgain');
    await down(...field, 'lawndart', 0);
    check(
      '...and nobody is hurt, however hard',
      !P.run('S.injured || youInjured()') && !/injured/i.test(P.text('#resSub')) && A.save().money === 5,
      P.text('#resSub')
    );
    await A.jump('six');
    await down(0, 0, 'lawndart', 0);
    check('a hard lawn dart on the landing field still hurts', P.run('S.injured'));

    for (const [luck, tier, loss] of [
      [0.01, 1, 10],
      [0.65, 2, 20],
      [0.99, 2, 20] // (the school's is never totaled)
    ]) {
      await A.jump('six');
      set({ money: 200, xc: 50, fly: 'school' });
      await down(...field, 'tree', luck);
      check(
        `a tree, damage ${tier}: ${loss} recognition, no ride`,
        A.save().wings.school.broken === tier && A.save().xc === 50 - loss && A.save().money === 240,
        [A.save(), P.text('#resSub')]
      );
    }
    set({
      wings: { ...A.save().wings, usedFalcon: { h: 60, broken: 0 }, falcon: { h: 5, broken: 3, down: 1, king: 1, speed: 1 } },
      fly: 'falcon',
      money: 200
    });
    P.run(`SW.careerUi.close(); SW.day.start(8)`);
    check('a totaled glider can’t be mended', !P.run(`SW.career.shop().some(i => i.id === 'fix')`) && !P.run(`SW.career.buy('fix')`));
    check('...nor flown', /Totaled/.test(P.run('SW.career.stop()')), P.run('SW.career.stop()'));
    check(
      'your own totaled Falcon: a new one is listed, parts are not',
      P.run(`SW.career.shop().map(i => i.id).join()`) === 'pod,helmet,chute,vario,nav,gloves,pants,jacket,falcon,malibu,sport,gecko,rx,t3',
      P.run(`SW.career.shop().map(i => i.id).join()`)
    );
    P.run(`SW.careerUi.page('shop')`);
    check('the shop says so', /Totaled/.test(P.text('#ccBody')), P.text('#ccBody'));
    check('...a wreck sells for nothing', P.run(`SW.career.sellPrice('falcon') === 0 && SW.career.sell('falcon') === 0`));
    check(
      '...with a used one of your own left, the words say so',
      /Take another/.test(P.run('SW.career.stop()')),
      P.run('SW.career.stop()')
    );
    P.run(`SW.career.flyWith('usedFalcon'); SW.careerUi.close()`);
    check('...and it is gone once you fly another', !A.save().wings.falcon && P.run('SW.career.stop()') === '', A.save().wings);

    // A torn sail: with a small or a long tear a patch, or else a new sail
    const wing = () => A.save().wings.falcon,
      buy = id => P.run(`SW.career.buy('${id}')`);
    for (const [torn, id, price] of [
      [1, 'patch', 75], // (a quarter and two fifths of a new Falcon's $300)
      [2, 'patch', 120],
      [3, 'sail', 250]
    ]) {
      set({ wings: { ...A.save().wings, falcon: { h: 5, broken: 0, torn } }, fly: 'falcon', money: 500 });
      check(`a tear of size ${torn} grounds the glider`, /^Torn/.test(P.run('SW.career.stop()')), P.run('SW.career.stop()'));
      check(
        `...$${price} mends it`,
        buy(id) && A.save().money === 500 - price && !wing().torn && P.run('SW.career.stop()') === '',
        A.save()
      );
    }
    check('...and a new sail is new', wing().h === 0);
    await A.jump('six');
    set({ money: 200, fly: 'school' });
    await down(...field, 'tree', 0.65);
    check('a tree can tear it', A.save().wings.school.torn > 0 && /sail/.test(P.text('#resSub')), [A.save().wings, P.text('#resSub')]);
    await A.fly('#btnAgain');
    await down(...field, 'whack', 0.65);
    check('...other crashes do not', !/tear in the sail/.test(P.text('#resSub')), P.text('#resSub'));
    for (const [wear, id] of [
      [{ broken: 2 }, 'fix'],
      [{ torn: 2 }, 'patch'],
      [{ torn: 3 }, 'sail']
    ]) {
      set({ wings: { ...A.save().wings, school: { h: 5, broken: 0, ...wear } }, fly: 'school', money: -20 });
      check(
        `the school mends its Falcon for nothing (${id}), also with money owed`,
        /free/.test(P.run('SW.career.stop()')) &&
          P.run(`SW.career.buy('${id}')`) &&
          A.save().money === -20 &&
          P.run('SW.career.stop()') === '',
        [P.run('SW.career.stop()'), A.save()]
      );
    }
    const tears = v =>
      P.run(
        `(() => { const n = [0, 0, 0, 0]; for (let i = 0; i < 4000; i++) n[SW.career.treeTear(${v})]++; return n.map(k => k / 4000); })()`
      );
    const [gentle, hard] = [tears(8), tears(18)];
    check('half of the gentle hits tear nothing, a hard one more often', gentle[0] > 0.45 && hard[0] < 0.25 && hard[3] > 0.2 && gentle[3] < 0.1, [gentle, hard]); // prettier-ignore

    const odds = v =>
        P.run(
          `(() => { const n = [0, 0, 0, 0]; for (let i = 0; i < 4000; i++) n[SW.career.treeTier(${v})]++; return n.map(k => k / 4000); })()`
        ),
      [slow, fast] = [odds(8), odds(18)];
    check('any tree breaks something, a fast one more', !slow[0] && !fast[0] && slow[1] > 0.5 && fast[3] > 0.4 && slow[3] > 0.05, [
      slow,
      fast
    ]);

    // broke, and competitions once open stay open
    await A.jump('comps');
    set({ money: 0 });
    await down(...field);
    check(
      'after Greg’s talk landing out costs no recognition',
      A.save().seen.xc && A.save().xc === P.run('SW.career.SPORT_AT'),
      A.save().xc
    );
    check(
      '...and the training hills are the next XC task',
      P.run('SW.career.tasks()[0].key') === 'hills',
      P.run('SW.career.tasks().map(t => t.key)')
    );
    // Before the talk it costs, as ever
    await A.fly('#btnAgain');
    set({ money: 0, seen: { ...A.save().seen, xc: 0 } });
    await down(...field);
    check('without money you owe the ride', A.save().money === -10 && /owe/.test(P.text('#resSub')), P.text('#resSub'));
    check(
      'competitions stay open below their recognition',
      A.save().xc < P.run('SW.career.SPORT_AT') && P.run(`SW.career.events().some(e => e.kind === 'sport')`),
      A.save()
    );
    check('no errors', !P.errors.length, P.errors);
  },

  // A glider that breaks in the air (src/sim/breakup.js): strength by its wear, the parachute you own, and what it costs
  // A maker signs you after your first decent flight, and pays for the flights on its wings; side jobs pay beside the task
  async sponsor() {
    const P = open({}),
      A = act(P);
    const fly = async air => {
      P.run(`SW.day.start(8); SW.dayWind.atLaunch = out => Object.assign(out || {}, { speed: 1, from: 0 })`);
      await A.ramp();
      P.run(`{ const X = E.world.lz.x + 25, Z = E.world.lz.z; S.pos.set(X, E.groundAt(X, Z) + 2.7, Z); S.v = 10; S.vel.set(0, -1, -4);
        S.landKind = 'firm'; S.injured = false; S.upright = true; S.airT = ${air}; FF.air = ${air}; FF.spotD = 25; state = 'flying'; crashCause = ''; land() }`);
      await P.wait(6);
    };
    await A.jump('free');
    await fly(200);
    check('a short flight signs nobody', !A.save().sponsor, A.save().sponsor);
    check('...but does a side job', A.save().done.xMin2 === 1, A.save().done);
    await A.fly('#btnAgain');
    const before = A.save().money;
    await fly(600);
    await A.read();
    const s = A.save();
    check('a decent flight on a Falcon: Wills Wing signs you', s.sponsor === 'Wills Wing', P.text('#resSub'));
    check('...and pays for it', s.sponsorPaid > 0 && s.sponsorPaid <= 40 && s.money >= before + s.sponsorPaid, [
      before,
      s.money,
      s.sponsorPaid
    ]);
    check('...and says so', /Wills Wing pays you \$\d+/.test(P.text('#resMore')), P.text('#resMore'));
  },

  async breakup() {
    const P = open({}),
      A = act(P);
    await A.jump('comps');
    const set = more =>
      P.run(
        `{ const s = SW.career.progress(); Object.assign(s, ${JSON.stringify(more)}); store.set('career', JSON.stringify(s)); applyGlider(GL.key); }`
      );
    const wings = { ...A.save().wings, sport: { h: 0, broken: 0 } };
    const kit = { pod: 1, helmet: 1, chute: 1 };
    set({ wings, kit, fly: 'sport', xc: 100, money: 500 });
    const strong = P.run('SW.breakup.integrity()');
    set({ wings: { ...wings, sport: { h: 60, broken: 0 } } });
    const used = P.run('SW.breakup.integrity()');
    set({ wings: { ...wings, sport: { h: 200, broken: 0 } } });
    const baggy = P.run('SW.breakup.integrity()');
    check('the sail wears, and the glider gets weaker', strong > used + 10 && used > baggy, [strong, used, baggy]);
    P.run(`SW.careerUi.page('shop')`);
    check('the shop says how strong each of yours is', P.text('#ccBody').includes(`Integrity ${baggy} of 100`), P.text('#ccBody'));
    P.run(`document.querySelector('#ccBtns').lastElementChild.click()`);
    // Breaks at 300 m; presses Space after 2 s. Returns what the flight ended as
    const broken = async () => {
      set({ wings, fly: 'sport', xc: 100, energy: 100 });
      P.run('SW.day.start(8); SW.dayWind.atLaunch = out => Object.assign(out || {}, { speed: 1, from: 0 })');
      await A.ramp();
      P.run(`S.pos.set(E.world.lz.x, E.groundAt(E.world.lz.x, E.world.lz.z) + 300, E.world.lz.z); S.vel.set(0, -3, -9); S.airT = 60; FF.air = 60;
        state = 'flying'; SW.breakup.snap(); for (let i = 0; i < 6000 && state === 'flying'; i++) { if (i === 120) launchTap(); flyStep(1 / 60, 0); }`);
      const r = P.run('({ state, tier: S.crashTier, hurt: S.injured, vy: S.vel.y })');
      await P.wait(6);
      return { ...r, text: P.text('#resSub'), tag: P.text('#resTag'), save: A.save() };
    };
    const saved = await broken();
    check(
      'with your parachute: down unhurt, the glider totaled',
      !saved.hurt && saved.tier === 3 && saved.save.wings.sport.broken === 3,
      saved
    );
    check('...and it says so', /parachute brought you down/.test(saved.text) && /totaled/.test(saved.text), saved.text);
    await A.read();
    await A.jump('comps');
    set({ kit: { ...kit, chute: 0 } });
    const hurt = await broken();
    check(
      'without one: hurt',
      hurt.hurt && hurt.vy < -15 && hurt.save.wings.sport.broken === 3 && /INJURED|DESTROYED/.test(hurt.tag + hurt.text.toUpperCase()),
      hurt
    );
    check('no errors', !P.errors.length, P.errors);
  },

  // Efficiency, wear, the parachute
  async gear() {
    const P = open({}),
      A = act(P);
    await A.jump('six');
    const sink = () => P.run('GL.pa + GL.pb'),
      eff = () => P.run('SW.career.efficiency()'),
      buy = id => P.run(`SW.career.buy('${id}')`),
      // A glider that is yours, whatever the shop says: a used one comes off the office wall (tests/sales.cjs), and a save of before can have two of a kind
      had = (k, used = k.startsWith('used')) =>
        P.run(
          `{ const s = SW.career.progress(); s.wings.${k} = { h: ${used ? 60 : 0}, broken: 0 }; s.money -= SW.career.WINGS.${k}.price; store.set('career', JSON.stringify(s)); SW.career.flyWith('${k}'); }`
        );
    P.run(`SW.career.flyWith('school')`);
    P.run(`applyGlider('falcon')`);
    check('the school’s Falcon is a 0', eff() === 0);
    const school = sink(),
      { a, dive } = P.run('({ a: GLIDERS.falcon.pa + GLIDERS.falcon.pb, dive: GLIDERS.falcon.maxDn })');
    check('...and sinks more than the game’s', school > a, [school, a]);
    const sail = () => P.run('ownScheme.name');
    check('...with a red sail and a white leading edge', sail() === 'Rental red' && P.run('ownScheme.le !== ownScheme.body'), sail());
    const best = P.run('SW.career.SINK.full.map((k, i) => k * [GLIDERS.falcon.pa, GLIDERS.falcon.pb][i])').reduce((x, y) => x + y);
    check('without a speed base tube the nose goes down less', P.run('GL.maxDn') < dive);
    P.run(`SW.career.dev.add('money', 9000)`);
    check(
      'no Sport 3 or Litespeed yet',
      ['sport', 'gecko', 'rx', 't3'].every(k => !buy(k))
    );
    P.run(`SW.career.dev.add('flights', 45)`);
    check('...not with 50 flights alone', !buy('sport') && P.run('SW.career.wage()') === 15);
    P.run(`SW.career.dev.add('airtime', 10)`);
    check(
      '50 flights and 10 hours: hill instructor at $25 and $80 a day',
      P.run('SW.career.senior() && SW.career.wage()') === 25 && P.run('SW.career.dayPay()') === 80
    );
    // The open class gliders come later: 75 flights and 15 hours
    const offer = id => P.run(`SW.career.shop().find(i => i.id === '${id}')`);
    check(
      '...the Sport 3 and the Gecko are for sale, the Litespeed and the T3 are not yet',
      offer('sport').can && offer('gecko').can && !offer('rx').can && !offer('t3').can && /75 flights and 15 hours/.test(offer('rx').sub),
      offer('rx')
    );
    P.run(`SW.career.dev.add('flights', 25)`);
    check('...not with 75 flights alone', !offer('rx').can && !buy('rx'));
    P.run(`SW.career.dev.add('airtime', 5)`);
    check('75 flights and 15 hours: the Litespeed and the T3 are for sale', P.run('SW.career.advanced()') && offer('rx').can && offer('t3').can, offer('rx')); // prettier-ignore
    had('usedFalcon');
    check('a used Falcon is a 2', eff() === 2, eff());
    for (const id of ['speed', 'down', 'king', 'pod', 'helmet']) buy(id);
    P.run(`applyGlider('falcon')`);
    check('...white with a red front', sail() === 'Red front', sail());
    check('three parts, a pod and a helmet: 7', eff() === 7, eff());
    check('one of each kind: no new Falcon while you have the used one', !buy('falcon'));
    had('falcon');
    check('a new Falcon: a fresh sail, but the parts stayed on the old one: 8 and the pod and helmet', eff() === 10, eff());
    P.run(`applyGlider('falcon')`);
    check('...with a monarch on it', sail() === 'Monarch', sail());
    P.run(`applyScheme('ember')`);
    check('...whatever colors are picked in the menu', sail() === 'Monarch' && P.run(`ownScheme.pod === SCHEMES.ember.pod`), sail());
    check('the Alpha is orange', P.run(`applyGlider('alpha'); ownScheme.name`) === 'Rental orange', sail());
    P.run(`applyGlider('sport')`);
    check('a Sport 3 has the colors of the menu', sail() === 'Ember', sail());
    P.run(`applyGlider('falcon')`);
    check('...the pod and the helmet are still yours', A.save().kit.pod === 1 && A.save().kit.helmet === 1, A.save().kit);
    for (const id of ['speed', 'down', 'king']) buy(id);
    check('...with the parts bought again: 13', eff() === 13, eff());
    const price = id => P.run(`(SW.career.shop().find(i => i.id === '${id}') || {}).price`);
    check(
      'used and new gliders',
      ['sport', 'gecko', 'rx', 't3'].map(price).join() === '2000,2800,4000,4000' &&
        P.run("['usedSport', 'usedGecko', 'usedRx', 'usedT3'].map(k => SW.career.WINGS[k].price).join()") === '400,700,1500,1500'
    );
    check(
      'a new Falcon is $300, a parachute $100',
      P.run('SW.career.WINGS.falcon.price') === 300 && price('chute') === 100,
      price('chute')
    );

    // Every glider you bought is yours: fly any of them, sell one for half of what it and its parts cost
    const money = () => A.save().money,
      flown = () => A.save().fly;
    check('the used Falcon is still yours, parts and all', P.run(`SW.career.flyWith('usedFalcon')`) && eff() === 7, A.save().wings);
    check('...half of $100 and of $200 for the parts', P.run(`SW.career.sellPrice('usedFalcon')`) === 150);
    // One in need of mending brings less: what the repair costs comes off, down to a tenth of what it and its parts cost
    const mend = w =>
      P.run(
        `{ const s = SW.career.progress(); Object.assign(s.wings.usedFalcon, ${JSON.stringify(w)}); store.set('career', JSON.stringify(s)); }`
      );
    mend({ broken: 1 });
    check(
      '...with a broken tube, $50 less',
      P.run(`SW.career.sellPrice('usedFalcon')`) === 100,
      P.run(`SW.career.sellPrice('usedFalcon')`)
    );
    mend({ broken: 2, torn: 1 });
    check(
      '...broken and torn, a tenth of it: $30',
      P.run(`SW.career.sellPrice('usedFalcon')`) === 30,
      P.run(`SW.career.sellPrice('usedFalcon')`)
    );
    mend({ broken: 0, torn: 0 });
    check('...mended, $150 again', P.run(`SW.career.sellPrice('usedFalcon')`) === 150);
    // Three storage boxes, so three gliders. A save from before Build 594 can have more, and keeps them
    const inBoxes = () => P.run('SW.career.boxes()').join();
    check('two gliders and the school’s Falcon fill the boxes', inBoxes() === 'usedFalcon,falcon,school', inBoxes());
    had('usedSport');
    check('...and a third glider takes its place', inBoxes() === 'usedFalcon,falcon,usedSport' && flown() === 'usedSport', inBoxes());
    const fourth = P.run(`SW.career.shop().find(i => i.id === 'rx')`);
    check('no fourth one: the boxes are full', !fourth.can && /full/.test(fourth.sub) && !P.run(`SW.career.buy('rx')`), fourth);
    P.run(
      `{ const s = SW.career.progress(); for (const k of ['sport', 'usedRx', 'rx']) s.wings[k] = { h: 0, broken: 0 }; store.set('career', JSON.stringify(s)); }`
    );
    P.run(`SW.career.flyWith('rx')`);
    check('an older save with six keeps them, and the one you pick gets a box', inBoxes() === 'usedFalcon,falcon,rx', inBoxes());
    for (const k of ['usedFalcon', 'falcon', 'usedSport', 'sport', 'usedRx', 'rx']) {
      P.run(
        `{ const s = SW.career.progress(); Object.assign(s.wings['${k}'], { speed: 0, down: 0, king: 0 }); s.fly = '${k}'; store.set('career', JSON.stringify(s)); }`
      );
      check(
        `parts on ${k}: ${k === 'usedFalcon' ? 'half price' : 'full price'}`,
        ['speed', 'down', 'king'].map(price).join() === (k === 'usedFalcon' ? '50,50,100' : '100,100,200'),
        ['speed', 'down', 'king'].map(price)
      );
      for (const id of ['speed', 'down', 'king']) (P.run(`SW.career.dev.add('money', 200)`), buy(id));
    }
    check(
      'all six are yours: only the Malibus, the Geckos and the T3s are for sale',
      P.run(`SW.career.shop().filter(i => i.group === 'GLIDERS').map(i => i.id).join()`) === 'malibu,gecko,t3',
      A.save().wings
    );
    P.run(`SW.careerUi.page('shop')`);
    const before = money(),
      tap = () => P.run(`document.querySelector('[data-act="sell:rx"]').click()`);
    tap();
    check('SELL asks once more', money() === before && /TAP AGAIN/.test(P.text('#ccBody')), P.text('#ccBody'));
    tap();
    check('...and pays half of $4,000 and $400', money() === before + 2200 && !A.save().wings.rx, [before, money()]);
    check('...then you fly the best one left', flown() === 'usedRx' && P.run('GL.key') === 'rx', flown());
    for (const k of ['usedRx', 'sport', 'usedSport', 'usedFalcon']) P.run(`SW.career.sell('${k}')`);
    check('sold down to one, it is still in its own box', P.run(`SW.career.boxOf('falcon')`) === 1, inBoxes());
    check('the school’s is not for sale', P.run(`SW.career.sell('school')`) === 0 && !!A.save().wings.school);
    P.run(`SW.career.flyWith('falcon'); SW.careerUi.close()`);
    const outside = P.run(
      `(() => { SW.career.leave(); applyGlider('falcon'); const { name } = ownScheme; SW.career.begin(); return name; })()`
    );
    check('outside career mode a Falcon has the colors of the menu', outside === 'Ember', outside);

    // A save from before Build 565, when a vario was free
    const now = P.run(`store.get('career')`);
    P.run(
      `{ const s = SW.career.progress(); s.wings = { school: { h: 0, broken: 0 }, falcon: { h: 70, broken: 0, used: 1, base: 1, king: 1 } }; delete s.rules; s.kit = {}; s.fly = 'falcon'; store.set('career', JSON.stringify(s)); }`
    );
    const old = P.run('SW.career.progress()');
    check(
      'an old save keeps its used glider and its parts',
      old.fly === 'usedFalcon' &&
        !old.wings.falcon &&
        old.wings.usedFalcon.down === 1 &&
        old.wings.usedFalcon.king === 1 &&
        old.wings.usedFalcon.h === 70 &&
        old.kit.vario === 1,
      old.wings
    );
    P.run(`store.set('career', ${JSON.stringify(now)}); SW.career.begin(); applyGlider('falcon')`);

    P.run(`SW.career.buy('chute'); SW.careerUi.refit()`); // (as from under the porch)
    check(
      'bought under the porch, and the glider is set up anew',
      A.save().kit.chute === 1 && Math.abs(sink() - best) < 1e-9 && P.run('GL.maxDn') === dive,
      sink()
    );
    const wires = id => P.run(`SW.gliderSetup.change('wires', '${id}')`);
    const got = ['thin', 'heavy', 'stock'].map(id => (wires(id), [eff(), sink(), P.run('SW.breakup.integrity()')]));
    check(
      'thin wires give a point, thick ones cost one',
      got.map(g => g[0]).join() === '14,12,13' && P.run('SW.career.EFF_MOST') === 15,
      got
    );
    check('...it glides better or worse for it, and breaks sooner or later', got[0][1] < best && got[1][1] > best && Math.abs(got[2][1] - best) < 1e-9 && got[0][2] < got[2][2] && got[1][2] > got[2][2], got); // prettier-ignore
    wires('thin');
    P.run(`SW.careerUi.page('shop')`);
    check('...and the shop says so', /14 of 15/.test(P.text('#ccTitle')) && /wires \+1/.test(P.text('#ccBody')), P.text('#ccBody'));
    wires('stock');
    P.run('SW.careerUi.close()');
    P.run(`SW.career.dev.add('hours', 10)`);
    check('10 hours cost a point', eff() === 12, eff());
    P.run(`SW.career.dev.add('hours', 90)`);
    check('...and never more than the eight of a new sail', eff() === 5, eff());

    // your best flights, with the day of the career
    P.run(
      `{ const s = SW.career.progress(); s.day = 12; s.best = { air: 0, top: 0, dist: 0, tricks: 0 }; s.bestDay = {}; store.set('career', JSON.stringify(s)); } SW.career.begin()`
    );
    await A.ramp();
    await A.end('firm');
    check('a best flight keeps its day', A.save().best.air > 0 && A.save().bestDay.air === 12, [A.save().best, A.save().bestDay]);
    await P.click('#btnResBoard');
    check(
      'MY BESTS has the day, not the date',
      /Time in air.*Day 12/.test(P.text('#boardList')) && !/Free flight/.test(P.text('#boardList')),
      P.text('#boardList')
    );
    await P.click('#btnBoardClose');
    P.run(`SW.careerUi.page('log')`);
    check('...and so has the logbook', /Day 12/.test(P.text('#ccBody')), P.text('#ccBody'));
    P.run('SW.careerUi.close()');
    await A.fly('#btnAgain');

    // a day you flew on pays, any other doesn't
    const paidFor = fn => P.run(`(() => { const a = SW.career.progress().money; ${fn}; return SW.career.progress().money - a; })()`),
      flewToday = `{ const s = SW.career.progress(); s.flew = s.day; store.set('career', JSON.stringify(s)); }`;
    check('a flown day pays $80 to an instructor', paidFor(`${flewToday} SW.career.dayOver()`) === 80);
    check('...a day off after it pays nothing', paidFor(`SW.career.rest('off')`) === 0);
    check('...a day with no flight pays nothing', paidFor('SW.career.dayOver()') === 0);
    check('...$40 before that', paidFor(`SW.career.dev.add('airtime', -20); ${flewToday} SW.career.dayOver()`) === 40);

    // over the ridge
    P.run(`{ const s = SW.career.progress(); s.kit.chute = 0; store.set('career', JSON.stringify(s)); }`);
    await A.ramp();
    P.run('S.airT = 30; S.pos.y = S.launchG + 100; SW.careerTasks.step(0.1)');
    await A.end('firm');
    check('over the ridge without a parachute: grounded', A.save().grounded && /grounded/.test(P.text('#resSub')), P.text('#resSub'));
    check('a parachute lifts it', buy('chute') && !A.save().grounded);
    await P.click('#btnMenu');
    await P.wait(1);
    P.run(`applyGlider('falcon')`);
    check('outside career mode the Falcon is the game’s own', P.run('GL.pa + GL.pb') === a);
  },

  async events() {
    const P = open({}),
      A = act(P);
    let cards = await A.jump('weekend');
    check('30 flights: the weekend card', cards.join() === 'weekend', cards);
    P.run(`SW.careerUi.page('events'); document.querySelector('[data-act="enter:wing"]').click()`);
    await A.read();
    check('entered: day 1 of the weekend', P.run('SW.fullDay.weekend() && SW.wingman.on()') && A.now().state === 'setup', A.now());
    check(
      'everybody flies your glider, as worn as yours',
      P.run(
        `SW.dayRivals.pilots().length === 10 && SW.dayRivals.pilots().every(({ r }) => !r.gear && r.wing.LD === SW.career.worn(GLIDERS[GL.key]).LD)`
      )
    );
    check('your own menu’s weekend is left alone', !P.run(`store.get('dayWing')`));
    // Between its flights: work and repairs, but no other glider
    P.run(`setupArea.enter && SW.day.start(9)`);
    await P.wait(0.2);
    const shown = page => !P.run(`document.querySelector('[data-career="${page}"]').hidden`);
    check('the weekend has WORK and SHOP', shown('work') && shown('shop'), P.text('#careerLine'));
    const purse = A.save().money,
      at = P.run('SW.day.hour');
    P.run(`SW.careerUi.page('work'); document.querySelector('[data-act="work:2"]').click()`);
    await P.wait(8, `/PAYDAY/.test($('ccTag').textContent)`);
    check('two hours of work: $30, and the day goes on', A.save().money === purse + 30 && P.run('SW.day.hour') >= at + 2, [purse, A.save().money, P.run('SW.day.hour')]); // prettier-ignore
    P.run(`SW.career.dev.break(); SW.careerUi.close()`);
    P.run(
      `{ const s = SW.career.progress(); s.money = ${purse} + SW.career.shop().find(i => i.id === 'fix').price; store.set('career', JSON.stringify(s)); }`
    );
    check('a broken glider has to be fixed first', /fix the glider/.test(P.run('SW.career.stop()')), P.run('SW.career.stop()'));
    check('...there is no other one to buy', !P.run(`SW.career.shop().some(i => i.group === 'GLIDERS')`));
    check('...nor one to take or to sell', !P.run(`SW.career.flyWith('school') || SW.career.sell('falcon')`) && A.save().fly === 'falcon');
    P.run(`SW.careerUi.page('shop'); document.querySelector('[data-act="buy:fix"]').click(); SW.careerUi.close()`);
    check('...and then you may launch, still in the weekend', !P.run('SW.career.stop()') && P.run('SW.fullDay.weekend() && SW.dayRivals.pilots().length === 10') && A.now().state === 'setup', [P.run('SW.career.stop()'), A.now()]); // prettier-ignore
    // Broken without the money to mend it: the school lends its Falcon
    const cash = A.save().money;
    P.run(`SW.career.dev.break()`);
    P.run(`{ const s = SW.career.progress(); s.money = 0; store.set('career', JSON.stringify(s)); }`);
    check('broke and broken: the school’s Falcon is offered', /school’s Falcon/.test(P.run('SW.career.stop()')), P.run('SW.career.stop()'));
    P.run(`SW.careerUi.page('shop'); document.querySelector('[data-act="fly:school"]').click(); SW.careerUi.close()`);
    check(
      '...and flies the rest of the weekend',
      A.save().fly === 'school' && !P.run('SW.career.stop()') && P.run('GL.key') === 'falcon' && P.run('SW.fullDay.weekend()'),
      [A.save().fly, P.run('SW.career.stop()'), P.run('GL.key')]
    );
    check('yours is still yours, and you can go back to it', P.run(`SW.career.flyWith('falcon')`) && A.save().wings.falcon.broken === 1);
    P.run(`{ const s = SW.career.progress(); s.money = ${cash}; s.wings.falcon.broken = 0; store.set('career', JSON.stringify(s)); }`);
    // With your own totaled the weekend goes on, on the school's
    const before = P.run(`store.get('career')`);
    P.run('window.realCrash = CRASH.start');
    const totaled = `SW.day.start(14); resetPilot(); state = 'flying'; S.airT = 5; FF.air = 600; elapsed = 600; crashCause = 'whack'; CRASH.start = () => 3; crash()`;
    const crashIt = async () => {
      P.run(totaled);
      await P.wait(5, "!document.getElementById('result').hidden");
      await P.click('#btnAgain');
      await P.wait(300, '!SW.fullDay.waiting()');
      await P.wait(0.3);
    };
    await crashIt();
    check('your own totaled: the weekend goes on', !A.save().event.over, A.save().event);
    await A.fly('#btnAgain');
    check('...on the school’s', P.run(`SW.career.flyWith('school')`) && !P.run('SW.career.stop()'), P.run('SW.career.stop()'));
    P.run('toMenu()');
    await A.fly();
    // The school's can't be totaled: the hardest crash breaks its control frame, and the weekend goes on
    P.run(`CRASH.start = () => (S.vel.set(0, -40, 0), window.realCrash())`);
    P.run(totaled.replace('CRASH.start = () => 3; ', ''));
    await P.wait(5, "!document.getElementById('result').hidden");
    check('the school’s is not totaled', A.save().wings.school.broken === 2 && !A.save().event.over, [A.save().wings, A.save().event]);
    P.run(`CRASH.reset(); CRASH.start = window.realCrash`);
    check('...also not by breaking in the air', P.run('SW.career.worst()') === 2);
    // A save with a totaled rental from an older build
    P.run(`{ const s = SW.career.progress(); s.wings.school.broken = 3; store.set('career', JSON.stringify(s)); }`);
    check('a totaled rental is given back in one piece', P.run('SW.career.progress().wings.school.broken') === 0);
    // The weekend ends: the others fly on
    P.run(`{ const s = SW.career.progress(); s.wings.school.broken = 0; s.event.own = 'falcon'; store.set('career', JSON.stringify(s)); }`);
    P.run(`SW.career.flyWith('falcon')`);
    await P.click('#btnAgain');
    await P.wait(300, '!SW.fullDay.waiting()');
    await A.fly('#btnAgain');
    await crashIt();
    check('your last day ends the weekend', !!A.save().event.over && P.text('#btnAgain') === 'BACK TO LOOKOUT' && P.run('SW.fullDay.standings()[0].days.length') === 3, [A.save().event, P.text('#btnAgain')]); // prettier-ignore
    await A.fly('#btnAgain');
    check(
      '...and at Lookout your own is back, still totaled',
      !A.save().event && A.save().fly === 'falcon' && /Totaled/.test(P.run('SW.career.stop()')),
      [A.save().fly, P.run('SW.career.stop()')]
    );
    check('the weekend’s last day is noted', A.save().weekendEnd === A.save().day - 1, [A.save().weekendEnd, A.save().day]);
    // The next one: four days on while the competitions don't take you, ten after that
    const after = P.run(`store.get('career')`);
    const offered = (xc, days) =>
      P.run(
        `{ const s = SW.career.progress(); s.event = null; s.wings.falcon.broken = 0; s.compsOpen = false; s.xc = ${xc}; s.day = s.weekendEnd + ${days} - 1; store.set('career', JSON.stringify(s)); } SW.career.events().some(e => e.kind === 'wing')`
      );
    check('not in the comps yet: back in four days, not three', !offered(0, 3) && offered(0, 4) && offered(0, 9));
    check('...and told when', (offered(0, 2), /Wingman Weekend in 2 days/.test(P.run('SW.career.goal()'))), P.run('SW.career.goal()'));
    check('in the comps: ten days', !offered(180, 9) && offered(180, 10));
    const last = P.run(
      `{ const s = SW.career.progress(); s.xc = 0; s.event = { kind: 'wing' }; store.set('career', JSON.stringify(s)); } SW.career.eventOver(11, false)`
    );
    check('last and without a point: recognition all the same', /\+35 XC/.test(last) && A.save().xc === 35, last);
    P.run(`store.set('career', ${JSON.stringify(after)})`);
    P.run(`toMenu(); store.set('career', ${JSON.stringify(before)}); SW.fullDay.forgetCareer()`);
    await A.fly();
    let words = P.run('SW.career.eventOver(1, true)');
    check('winning it: recognition, and the comps open', /180/.test(words) && A.save().weekendWon, words);
    check('...counted once', P.run('SW.career.eventOver(1, true)') === words && A.save().xc === 300, A.save().xc);
    P.run('toMenu()');
    cards = await A.fly();
    check('then Greg on XC and the comps card, and daily flying again', cards.join() === 'xc,comps' && !P.run('SW.career.event()'), cards);

    P.run(`SW.careerUi.page('events'); document.querySelector('[data-act="enter:sport"]').click()`);
    await A.read();
    check(
      'a sport class comp costs $100, and days without a flight pay nothing',
      A.save().money === 400 && P.run(`mode === 'comps' && isComp()`),
      [A.save().money, A.now()]
    );
    check('...with a save of its own', P.run(`!!localStorage.getItem('career.comp.sport.v1') && !localStorage.getItem('comp.sport.v1')`));
    const day = A.save().day;
    const rec = A.save().xc;
    P.run('FF.air = 1800');
    await A.end('firm');
    const said = P.text('#resSub'),
      got = /\+(\d+) XC recognition for the day: (\d+) for your flying, (\d+) for your place/.exec(said);
    check('a comp day earns recognition for the flying and the place', !!got && +got[2] >= 3 && +got[3] >= 7 && A.save().xc - rec === +got[1], [said, rec, A.save().xc]); // prettier-ignore
    check('a comp day is a career day', A.save().day === day + 1 && P.run('SW.comp.day') === 1, [A.save().day, P.run('SW.comp.day')]);
    words = P.run('SW.career.eventOver(2, true)');
    check('second place wins $500, after $40 for the day flown', A.save().money >= 940 && /500/.test(words), words);
    await A.fly('#btnAgain');
    check('and back to daily flying', A.now().state === 'setup' && !P.run('isComp()') && !A.save().event, A.now());

    // Spare parts: a break in a competition costs no day when you carry one
    P.run(`SW.career.dev.add('money', 1000)`);
    const had = A.save().money;
    check(
      'a spare tube costs what mending one does',
      P.run(`SW.career.buy('spare-tube'); SW.careerUi.refit(); SW.careerUi.close(); SW.career.progress().spares.tube === 1`) &&
        A.save().money === had - 50,
      A.save()
    );
    check(
      '...two at the most',
      P.run(`SW.career.buy('spare-tube') && !SW.career.buy('spare-tube')`) && A.save().spares.tube === 2,
      A.save().spares
    );
    P.run(`SW.careerUi.page('events'); document.querySelector('[data-act="enter:sport"]').click()`);
    await A.read();
    P.run(`resetPilot(); state = 'flying'; S.airT = 5; FF.air = 600; elapsed = 600; crashCause = 'whack'; CRASH.start = () => 1; crash()`);
    await P.wait(5, "!document.getElementById('result').hidden");
    check(
      'a broken tube uses a spare and costs no day',
      A.save().spares.tube === 1 &&
        !A.save().wings.falcon.broken &&
        !P.run(`SW.comp.backOn('YOU')`) &&
        /spare tube/.test(P.text('#resSub')) &&
        !/You miss/.test(P.text('#resSub')),
      [A.save().spares, A.save().wings.falcon, P.text('#resSub')]
    );
  },

  // The midday pilots and the aerobatics crew
  async pilots() {
    const P = open({}),
      A = act(P),
      day = () =>
        P.run(
          `SW.dayRivals.pilots().map(p => ({ name: p.r.name, role: p.role, aero: !!p.aero, gear: p.r.gear, flights: p.flights, out: p.out }))`
        ),
      yours = () => P.run('SW.career.yourGear()'),
      like = () => day().filter(p => p.gear.key === yours().key && p.gear.eff === yours().eff);
    await A.jump('six');
    check('two beginners fly on your first days, on just what you fly while that is the school’s glider', day().map(p => p.role).join() === 'learn,learn' && like().length === 2, day()); // prettier-ignore
    P.run('SW.fullDay.calmDay(); SW.fullDay.devHour(6.8)');
    P.run('toMenu()');
    await A.fly();
    P.run('SW.dayRivals.catchUp(11.5)');
    check(
      '...in a calm morning both glide down, within 15 minutes',
      day().every(p => p.flights.length === 1 && p.flights[0].air < 900),
      day()
    );
    P.run('SW.dayRivals.catchUp(24)');
    check(
      '...and again in the evening',
      day().every(p => p.flights.length === 2 || p.out),
      day()
    );
    await A.jump('free');
    const noon = () => day().filter(p => p.role === 'midday'),
      NOON = "SW.dayRivals.pilots().filter(p => p.role === 'midday')";
    check('midday unlocked: five more pilots', noon().length === 5 && day().length === 7, day().length);
    check('...most on better gliders than yours, one on the same', noon().filter(p => p.gear.key !== yours().key).length === 4 && noon().some(p => like().some(q => q.name === p.name)), day()); // prettier-ignore
    check('...and a better glider flies better', P.run(`(() => { const r = n => SW.rivals.list.find(q => q.name === n); return r('MARA').vG / r('MARA').sinkG > 1.2 * r('SUKI').vG / r('SUKI').sinkG; })()`)); // prettier-ignore
    P.run('SW.fullDay.calmDay(); SW.fullDay.devHour(11)'); // (no ridge lift: the first one sinks out)
    P.run('toMenu()');
    await A.fly();
    P.run('SW.dayRivals.catchUp(12.3)');
    check('nobody has gone by 12:15', !noon().some(p => p.flights.length) && P.run(`${NOON}.every(p => !p.now)`));
    P.run('SW.dayRivals.catchUp(12.7)');
    check('one tries at 12:30', P.run(`${NOON}.filter(p => p.now || p.flights.length).length`) === 1);
    // somebody gets over the ridge: the rest line up
    P.run(`{ const p = ${NOON}.find(p => !p.now && !p.flights.length); p.ready = 0; }
      SW.dayRivals.catchUp(12.77);
      globalThis.lead = ${NOON}.find(p => p.now); lead.now.top = SW.dayRivals.LAUNCH + 60;
      SW.dayRivals.catchUp(12.772)`);
    check('one over the ridge: the others line up at once', P.run(`${NOON}.every(p => p.now || p.flights.length || p.r.line != null)`));
    P.run('SW.dayRivals.catchUp(12.9)');
    check('...and are off within minutes', P.run(`${NOON}.every(p => p.now || p.flights.length)`));
    P.run('SW.dayRivals.catchUp(24)');
    check(
      'one flight each',
      noon().every(p => p.flights.length === 1),
      noon()
    );
    // beating them
    P.run(`SW.day.start(13); setupArea.toRamp()`);
    await P.wait(1);
    P.run(`startLaunch(); state = 'flying'`);
    await P.wait(0.2);
    P.run('FF.air = 40000');
    const xc = A.save().xc;
    await A.end('firm');
    check('longer up than all five: recognition', A.save().xc >= xc + 15 && /You beat/.test(P.text('#resMore')), P.text('#resMore'));

    await A.jump('free');
    P.run(`{ const s = SW.career.progress(); s.flights = SW.career.CREW_AT; store.set('career', JSON.stringify(s)); }`); // the crew flies with you later than Joe comes over
    P.run('SW.fullDay.calmDay(); SW.fullDay.devHour(6.8)');
    P.run('toMenu()');
    await A.fly();
    check('ten with the aerobatics crew', day().length === 10, day().length);
    P.run('SW.dayRivals.catchUp(11)');
    const am = day().filter(p => p.aero);
    check(
      'all three fly wingovers in the calm morning',
      am.every(p => p.flights.length === 1 && p.flights[0].tricks >= 120),
      am
    );
    check(
      '...one flies more than another',
      new Set(am.map(p => p.flights[0].tricks)).size > 1,
      am.map(p => p.flights[0].tricks)
    );
    P.run('SW.dayRivals.catchUp(24)');
    check(
      '...and again in the evening',
      day()
        .filter(p => p.aero)
        .every(p => p.flights.length === 2 || p.out),
      day()
    );
    console.log('       midday (min, ft over launch):', noon().map(p => p.flights.map(f => `${p.name} ${f.at.toFixed(1)} ${Math.round(f.air / 60)} ${Math.round((f.top - P.run('SW.dayRivals.LAUNCH')) / 0.3048)}`)).join(', ')); // prettier-ignore
    await P.click('#btnMenu').catch(() => P.run('toMenu()'));
    check('no errors on the way', !P.errors.length, P.errors);
  },

  // What flights and work take, how you rest, and tired hands
  async energy() {
    const P = open({}),
      A = act(P),
      set = more =>
        P.run(`{ const s = SW.career.progress(); Object.assign(s, ${JSON.stringify(more)}); store.set('career', JSON.stringify(s)); }`),
      energy = () => A.save().energy,
      hours = h => P.run(`SW.careerUi.page('work'); document.querySelector('[data-act="work:${h}"]').disabled`),
      picks = () => P.run('SW.career.restPicks().map(p => p.how + p.energy).join()'),
      endDay = async () => {
        P.run('SW.careerUi.close(); SW.day.start(SW.day.DUSK + 0.01)');
        await P.wait(1);
      },
      pickRest = async how => {
        P.run(`document.querySelector('[data-act="rest:${how}"]').click()`);
        await A.read();
      },
      flight = async air => {
        P.run(`SW.day.start(9); SW.dayWind.atLaunch = out => Object.assign(out || {}, { speed: 1, from: 0 })`);
        await A.ramp();
        P.run(`FF.air = S.airT = ${air}`);
        await A.end('firm');
      };
    P.run(`store.set('career', JSON.stringify({ step: 4, day: 6, flights: 8, seen: { welcome: 1 } }))`);
    check('a career from before there was energy has all of it', energy() === 200 && !A.save().night);
    await A.jump('six');
    check('you begin with 200', energy() === 200 && /ENERGY 200 of 200/.test(P.text('#careerEnergy')), P.text('#careerEnergy'));
    await flight(300);
    check('a flight takes 10', energy() === 190 && /-10 energy, 190 left/.test(P.text('#resMore')), P.text('#resMore'));
    await A.fly('#btnAgain');
    await flight(1500);
    check('...and one more for every 10 minutes in the air', energy() === 178, energy());
    await A.fly('#btnAgain');
    set({ energy: 78, money: 0 });
    check('work takes 10 an hour, and no more than you have', !hours(4) && hours(8), P.text('#ccBody'));
    check('...by any way', P.run('SW.career.work(8)') === 0 && energy() === 78 && A.save().money === 0);
    P.run(`document.querySelector('[data-act="work:4"]').click()`);
    await P.wait(3);
    check('4 hours: 60', energy() === 38 && A.save().money === 60, A.save());
    check('nobody could do a big job that takes more than all of it', P.run('SW.career.ENERGY.work * 12 <= SW.career.ENERGY.most'));

    // Below 10
    set({ energy: 9 });
    P.run('SW.careerUi.close(); SW.day.start(9)');
    await P.wait(0.5);
    check('with 9 you may not launch', /Too tired/.test(P.run('SW.career.stop()')) && /^TOO TIRED/.test(P.text('#btnToRamp')), P.run('SW.career.stop()')); // prettier-ignore
    set({ energy: 10 });
    check('...with 10 you may', P.run('SW.career.stop()') === '', P.run('SW.career.stop()'));

    // Rest
    let { day } = A.save();
    await endDay();
    check('the day is over: an early morning, sleeping in or a day off', picks() === 'night70,sleep130,off200', picks());
    check('...the button leads there', P.text('#btnAgain') === 'GET SOME REST', P.text('#btnAgain'));
    await P.click('#btnMenu');
    await P.wait(1);
    await P.click('#btnCareer');
    await P.wait(1);
    check('...also when you leave the game first', P.run('SW.careerUi.open()') && /OVER/.test(P.text('#ccTag')), P.text('#ccTag'));
    check('...and says when you can launch', /launch from 5/.test(P.text('#ccBody')), P.text('#ccBody'));
    await pickRest('night');
    check('an ordinary night: 60, up at dawn', energy() === 70 && A.save().day === day + 1 && A.now().hour < 7.5, [energy(), A.now()]);
    await endDay();
    await P.click('#btnAgain');
    await pickRest('sleep');
    check('sleeping in: 120, up at noon', energy() === 190 && A.save().day === day + 2 && Math.abs(A.now().hour - 12) < 0.1, [energy(), A.now()]); // prettier-ignore
    set({ energy: 5 });
    await endDay();
    await P.click('#btnAgain');
    await pickRest('off');
    check('a day off: all of it, and a day has gone by', energy() === 200 && A.save().day === day + 4 && A.now().hour < 7.5, [A.save(), A.now()]); // prettier-ignore
    set({ energy: 145 });
    await endDay();
    check('nearly rested: nothing to pick', picks() === '' && P.text('#btnAgain') === `DAY ${A.save().day}`, P.text('#btnAgain'));
    await A.fly('#btnAgain');
    check('...and never more than 200', energy() === 200 && A.now().hour < 7.5, energy());

    // Events
    await A.jump('weekend');
    set({ energy: 0 });
    P.run(`SW.career.enter('wing')`);
    check('the night before a weekend: no day off', picks() === 'night60,sleep120', picks());
    P.run('SW.careerUi.close(); toMenu()');
    await P.click('#btnCareer');
    await pickRest('sleep');
    check('...the first day of it begins at noon', P.run('SW.fullDay.weekend()') && Math.abs(A.now().hour - 12) < 0.1, A.now());
    await A.jump('comps');
    set({ energy: 0 });
    P.run(`SW.career.enter('sport')`);
    check('a competition has no clock: an ordinary night', picks() === '');
    P.run('SW.careerUi.close(); toMenu()');
    await A.fly();
    check('...which is enough to fly it', energy() === 60 && P.run('isComp()'), energy());
    await A.end('firm');
    check('its flights take energy too, and a night follows', energy() === 50 && A.save().night === true, A.save());

    // Tired hands: how long until the bar has come most of the way after you ask for all of it
    P.run(`toMenu()`);
    await A.jump('six');
    await A.ramp();
    P.run(`state = 'flying'; FF.air = 0; globalThis.answer = (energy, speed = 1) => { SW.career.dev.add('energy', -200); SW.career.dev.add('energy', energy);
      const was = simSpeed; simSpeed = speed; const hold = v => { SW.tired.own(); input.roll = v; SW.tired.lag(1 / 60); return input.roll; };
      for (let i = 0; i < 600; i++) hold(0);
      let n = 0; while (n < 600 && hold(1) < 0.63) n++; simSpeed = was; return (n / 60) * speed; }`);
    const [fresh, at30, at20, at10, fast] = P.run('[answer(200), answer(30), answer(20), answer(10), answer(10, 5)]');
    console.log(`       the bar comes after: ${[at30, at20, at10].map(s => s.toFixed(2)).join(', ')} s at 30, 20 and 10 energy`);
    check('rested, the bar answers at once', fresh === 0 && at30 === 0, [fresh, at30]);
    check('...at 20 a little late, at 10 plainly', at20 > 0.08 && at20 < 0.3 && at10 > 0.5 && at10 < 0.8, [at20, at10]);
    check('...and no later at 5x, in the time of the flight', Math.abs(fast - at10) < 0.12, [fast, at10]);
    P.run(`FF.air = 1800; SW.career.dev.add('energy', 200)`);
    check('time in the air counts while you fly', P.run('SW.career.energyNow()') === 197, P.run('SW.career.energyNow()'));
    P.run('toMenu()');
    check('outside career mode nobody is tired', P.run('SW.career.energyNow()') === 200);
    check('no errors', !P.errors.length, P.errors);
  },

  // What Dusty teaches from the tenth flight on
  // Choosing to be flown over again brings no card a second time
  async solo() {
    const P = open({}),
      A = act(P);
    await A.jump('falcon');
    P.run(`toMenu(); { const s = SW.career.progress(); Object.assign(s, { step: 4, flights: 4, falconFlights: 2 }); delete s.seen.solo; delete s.seen.daily;
      store.set('career', JSON.stringify(s)); } SW.fullDay.forgetCareer()`);
    await P.click('#btnCareer');
    await P.wait(3);
    const said = [];
    for (let i = 0; i < 60 && P.run('SW.careerUi.open()'); i++) {
      const page = P.run(`$('ccBody').textContent.trim()`);
      if (page !== said[said.length - 1]) said.push(page);
      P.run(`$('ccBtns').lastElementChild.click()`); // (the last button of the solo card: FLY ME OVER)
      await P.wait(1);
    }
    const offers = said.filter(t => /Want the bar/.test(t)).length;
    check('FLY ME OVER: the offer is made once', offers === 1 && P.run('SW.career.progress().seen.solo') === 1, [offers, said]);
  },

  async dusty() {
    const P = open({ dayWeather: '' }),
      A = act(P),
      card = (flights, seen = {}) =>
        P.run(`{ const s = SW.career.progress(); s.flights = ${flights}; Object.assign(s.seen, ${JSON.stringify(seen)}); store.set('career', JSON.stringify(s)); }
          SW.career.card()`);
    // A DEV jump marks as heard only what was due by then
    const seen = async key => (await A.jump(key), P.run('SW.career.progress().seen'));
    let s = await seen('weekend');
    check('a jump to the weekend: nobody has asked you to Rio or the comps yet', !s.rio && !s.xc && !s.comps && !!s.free && !!s.van, s);
    s = await seen('alps');
    check('...and to the Alps: no hill instructor and no open class yet', !s.promoted && !s.open && !!s.xc, s);
    s = await seen('falcon');
    check('...Dusty goes on talking in the air after a jump', !!s.tour && !!s['tour:land'] && !s['tour:box'], s);
    check(
      'the test list takes back what was heard too early',
      P.run(
        `(s => !s.seen.xc && !s.seen.alps && !!s.seen.daily)(SW.career.dev.unhear({ ...SW.career.progress(), step: 4, flights: 7, seen: { xc: 1, alps: 1, daily: 1 } }))`
      )
    );
    // Greg sends nobody to the training hills before that task opens, and Willie asks you after him
    const known = more =>
      P.run(
        `{ const s = SW.career.progress(); Object.assign(s, { step: 4, xc: 200 }, ${JSON.stringify(more)}); store.set('career', JSON.stringify(s)); } SW.career.cards()`
      );
    check(
      'Greg waits for flight 21',
      !known({ flights: 19 }).includes('xc') && known({ flights: 20 }).includes('xc'),
      known({ flights: 20 })
    );
    check('...and Willie for Greg', !known({}).includes('comps') && known({ seen: { ...s, xc: 1 } }).includes('comps'), known({}));
    const willie = more => (known(more), P.run(`SW.talkWords.card('weekend')[0].text`));
    check(
      'Willie says who he is once',
      /^Name’s Willie/.test(willie({ sponsor: '' })) && /^Willie again/.test(willie({ sponsor: 'Moyes' }))
    );
    const ten = await A.jump('ten');
    check('ten flights: Dusty on how things work now', ten.join() === 'ten', ten);
    check('...at twelve: thermals', card(12) === 'thermals', card(12));
    check('...at fourteen, not before: Joe', card(13, { thermals: 1 }) === null && card(14) === 'aero', [card(13), card(14)]);
    check('...one thing at a time: Joe two flights later, the vario at eighteen', card(18, { thermals: 1, aero: 1 }) === 'vario', card(18));
    check('...and nothing of it after twenty', card(20, { free: 1 }) === null, card(20));
    card(10);
    check('the task is to look around', P.run(`SW.career.tasks()[0].key`) === 'look', P.run(`SW.career.tasks()[0].key`));
    const buy = () => P.run(`SW.career.buy('chute')`);
    P.run(`SW.career.dev.add('money', 500)`);
    check('no parachute before your own harness', !buy() && P.run(`SW.career.buy('pod')`) && buy());
    const eff = () => P.run('SW.career.efficiency()'),
      pod = eff();
    check('the Tenax 4: a point more than the pod, put on as it is bought', P.run(`SW.career.buy('tenax')`) && eff() === pod + 1 && P.run('ownScheme.harness') === 'tenax', [pod, eff()]); // prettier-ignore
    P.run(`SW.gliderSetup.change('model', '')`);
    check('...and the race pod gives its one again', eff() === pod, [pod, eff()]);

    // Days with a glass-off for sure, whatever was drawn
    let glass = 0;
    for (let i = 0; i < 12; i++) {
      P.run(`toMenu(); { const s = SW.career.progress(); s.flights = 12; s.glassFlown = 0; s.wxDone = { cross: 1 }; s.wxDays = {}; store.set('career', JSON.stringify(s)); }
        SW.fullDay.forgetCareer()`);
      await A.fly();
      if (P.run(`SW.forecast.truth().some(h => h.lift === SW.forecast.GLASS && h.mph <= 8)`)) glass++;
    }
    check('from flight ten a day has a glass-off', glass === 12, glass);
    check('...and Dusty has told of it', P.run(`Object.keys(SW.career.look().seen).some(k => k.startsWith('wx:glass'))`));

    // The weather days of a new career (modes/career-weather.js): one kind at a time, in their order, with room to launch in them
    const newDay = async (flights, done) => {
      P.run(`toMenu(); { const s = SW.career.progress(); s.flights = ${flights}; s.glassFlown = 0; s.solo = 0; s.kit = {}; s.fly = 'school'; s.energy = 200;
          s.wxDone = Object.fromEntries(${JSON.stringify(done)}.map(k => [k, 1])); s.wxDays = {}; delete s.done.crossFirst; store.set('career', JSON.stringify(s)); } SW.fullDay.forgetCareer()`);
      await A.fly();
      return P.run('SW.fullDay.lesson()');
    };
    const kinds = ['cross', 'glass', 'ridge', 'thermals', 'bumpy'];
    check('flight five is an ordinary day', (await newDay(4, [])) === null);
    for (const [i, flights] of [5, 8, 10, 12, 16].entries()) {
      const got = await newDay(flights, kinds.slice(0, i));
      check(`${flights} flights behind you: a ${kinds[i]} day`, got === kinds[i], got);
    }
    check('...one kind at a time, the first of them first', (await newDay(16, [])) === 'cross');
    check('none from flight twenty-one', (await newDay(20, [])) === null);
    const across = hour =>
      P.run(`SW.forecast.truth().filter(h => h.hour === ${hour}).map(h => h.mph * Math.abs(Math.sin(h.from * Math.PI / 180)))[0]`);
    await newDay(5, []);
    check('the crosswind day is a light one', across(17) >= 0.7 && across(17) < 3, across(17));
    check('...with a task of its own', P.run(`SW.career.tasks().map(t => t.key).join()`) === 'crossFirst');
    // Launches by a pilot who never leans against the wind, in the school's Falcon, without waiting for a good moment
    const away = P.run(`{ const K = { l: wind.level, c: wind.dayCross, b: SW.day.blow }, read = readInput; let n = 0; readInput = () => {};
      for (let i = 0; i < 40; i++) { resetRun(); setWind(K.l); wind.dayCross = wind.dayOff = K.c; SW.day.blow = K.b; SW.day.start(17);
        applyGlider('falcon'); state = 'ready'; wind.t = i * 9.1 + 2; LW.ph = [(i * 7.3) % 100, (i * 13.7) % 100, (i * 3.1) % 100, (i * 29.9) % 100];
        const fly = () => { input.roll = 0; input.pitch = Math.min(1, SW.launchStance.need()); flyStep(1 / 60, 0); };
        for (let t = 0; t < 200; t++) fly();
        startLaunch(); while (state === 'launch') fly(); while (state === 'flying' && S.airT < 4) fly(); if (state === 'flying') n++; }
      readInput = read; n }`);
    check('...that a new pilot launches in without leaning', away >= 36, `${away} of 40`);
    // Dusty skips the clock to the hour of it, if you like
    const skip =
      P.run(`{ const s = SW.career.progress(); for (const k in s.seen) if (k.startsWith('wx:')) delete s.seen[k]; store.set('career', JSON.stringify(s));
      SW.day.start(7); const pages = SW.talkWords.today(h => (window.skipped = h)); const last = pages[pages.length - 1]; last.act(); [last.button, window.skipped] }`);
    check('Dusty offers to skip to 5 PM', skip[0] === 'SKIP TO 5:00 PM' && skip[1] === 17, skip);
    await newDay(8, ['cross']);
    check(
      'the glass-off day: you keep the bar, with a parachute on loan',
      P.run(`!SW.career.guided() && SW.career.hasChute() && !SW.career.noChute(100)`)
    );
    check('...and it glasses off', P.run(`SW.forecast.truth().some(h => h.lift === SW.forecast.GLASS && h.mph <= 9)`));
    await newDay(10, ['cross', 'glass']);
    check('the ridge day: more wind than a new pilot gets', P.run('SW.career.limits().wind') === 12, P.run('SW.career.limits()'));
    const ridge = P.run(`SW.forecast.truth().filter(h => h.hour >= 17 && h.hour <= 18).map(h => [h.mph, h.from])`);
    check(
      '...that carries along the face in the evening',
      ridge.every(([mph, from]) => mph >= 7 && mph <= 12 && Math.abs(from) < 30),
      ridge
    );
    await newDay(12, ['cross', 'glass', 'ridge']);
    check(
      'the thermal day: till 2 PM on rental gear',
      P.run(`SW.day.start(13), SW.career.timeShut() === null && SW.career.limits().to === 14`)
    );
    check('...and not after', P.run(`SW.day.start(14.5), !!SW.career.timeShut()`));
    // A house thermal over each of the two little hills between launch and the field, on this day only
    const HILLS = '[[486, -830], [-226, -1182]]',
      best = () =>
        P.run(`SW.day.start(12); ${HILLS}.map(([x, z]) => { let m = -9; for (let dx = -60; dx <= 60; dx += 20) for (let dz = -60; dz <= 60; dz += 20)
          m = Math.max(m, E.liftAt(new V3(x + dx, E.groundAt(x, z) + 120, z + dz))); return m; })`),
      marked = () =>
        P.run(`SW.worlds.lookout.rivalThermals(0).filter(q => ${HILLS}.some(([x, z]) => Math.hypot(q.x - x, q.z - z) < 8)).length`);
    const strong = best();
    check(
      '...with a thermal to circle in over each little hill',
      strong.every(l => l > 1.5),
      strong
    );
    check('...that the birds mark', marked() === 2, marked());
    const dusty = () =>
      P.run(`{ const s = SW.career.progress(); for (const k in s.seen) if (k.startsWith('wx') || k === 'upgradeTip') delete s.seen[k];
        store.set('career', JSON.stringify(s)); SW.day.start(12); SW.talkWords.today(() => {}).map(p => p.text).join(' ') }`);
    const hills = dusty();
    check('...and Dusty points there', /two little hills/.test(hills), hills);
    await newDay(16, kinds.slice(0, 4));
    check('no house thermals on another day', marked() === 0, marked());
    const old = dusty();
    check('the bumpier day: on the school’s Falcon Dusty says to move up', /moved up/.test(old), old);
    P.run(`{ const s = SW.career.progress(); s.wings.malibu = { h: 0, broken: 0 }; store.set('career', JSON.stringify(s)) }`);
    const own = dusty();
    check('...not to who has a glider of their own', !/moved up/.test(own), own);
    P.run(`{ const s = SW.career.progress(); delete s.wings.malibu; store.set('career', JSON.stringify(s)) }`);
    await newDay(12, ['cross', 'glass', 'ridge']);

    P.run(`SW.day.start(12.5); SW.careerWeather.flown(SW.career.progress())`);
    check(
      'a flight in thermals puts that kind behind you',
      P.run(`{ const s = SW.career.progress(); SW.careerWeather.flown(s); s.wxDone.thermals === 1 && s.wxDays.thermals.length === 1 }`)
    );
    check(
      '...and three days flown without it do too',
      P.run(
        `{ const s = SW.career.progress(); s.wxDays.thermals = [-3, -2, -1]; SW.careerWeather.due({ ...s, flights: 16 }).key === 'bumpy' && SW.careerWeather.due(s) === null }`
      )
    );
    await newDay(16, kinds);

    // Ridge soarable: said once
    const words = P.run(`{ const s = SW.career.progress(); delete s.seen.ridge; store.set('career', JSON.stringify(s));
      const was = SW.forecast.truth; SW.forecast.truth = () => [{ hour: 18, mph: 8, from: 0, lift: 0 }]; SW.day.start(17);
      const a = SW.talkWords.today().map(p => p.text).join(' '), b = SW.talkWords.today().length; SW.forecast.truth = was; [a, b] }`);
    check('the first ridge soarable day: the rules of the air, once', /mountain on their left/.test(words[0]) && words[1] === 0, words);

    await A.ramp();
    P.run(`S.launchG = S.pos.y; S.pos.set(E.world.lz.x + 900, E.groundAt(E.world.lz.x + 900, E.world.lz.z) + 2.7, E.world.lz.z);
      S.landKind = 'firm'; state = 'flying'; FF.air = 300; S.airT = 300; land()`);
    await P.wait(6);
    const said = await A.read();
    check('the first landing out: Dusty on the risk', P.run(`!!SW.career.look().seen.landOut`), [said, P.text('#resSub')]);
    check('no errors', !P.errors.length, P.errors);
  },

  // Every DEV jump leads to a flight
  async dev() {
    const P = open({}),
      A = act(P);
    for (const key of P.run('SW.career.dev.STAGES.map(s => s[0])')) {
      const cards = await A.jump(key),
        abroad = key.startsWith('alps');
      // (the Alps: a new day at home begins with where to fly, and a trip with the flight in)
      if (key === 'alps') P.run(`SW.careerUi.fly(); document.querySelector('[data-act="go:lookout"]').click()`);
      if (abroad) {
        await P.wait(2);
        P.run('SW.alpsArrival.on() && SW.alpsArrival.close()');
        await P.wait(2);
        cards.push(...(await A.read()));
      }
      const n = A.now();
      check(`jump: ${key}`, n.on && ['ready', 'setup'].includes(n.state) && !P.run('SW.careerUi.open()'), n);
      // (Greg's first cross-country flight comes before every other goal)
      if (key === 'promoted' || key === 'open')
        P.run(`{ const s = SW.career.progress(); s.done.hills = 1; store.set('career', JSON.stringify(s)); }`);
      if (key === 'promoted')
        check('...a hill instructor still has flights to go for the open class', /25 more flights and 5 more hours in the air to buy a Litespeed or a T3/.test(P.run('SW.career.goal()')), P.run('SW.career.goal()')); // prettier-ignore
      if (key === 'open') {
        check('...Greg says that the open class gliders are for sale', cards.includes('open'), cards);
        check(
          '...and the goal is to save for one',
          /save for a Litespeed or a T3/.test(P.run('SW.career.goal()')),
          P.run('SW.career.goal()')
        );
      }
    }
    for (const page of ['tasks', 'work', 'shop', 'events', 'log', 'dev']) {
      P.run(`SW.careerUi.page('${page}')`);
      check(
        `the ${page} page`,
        P.shows('#careerCard') && !/undefined|NaN|\[object/.test(P.run(`$('careerCard').innerHTML`)),
        P.text('#ccBody')
      );
    }
  }
};

const part = process.argv[2];
if (!part) {
  for (const p of Object.keys(PARTS))
    spawn(process.execPath, [__filename, p], { stdio: 'inherit' }).on('exit', code => {
      if (code) process.exitCode = 1;
    });
} else
  PARTS[part]().then(() => {
    process.exit(failed ? 1 : 0);
  });
