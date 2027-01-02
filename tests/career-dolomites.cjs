/* Career mode's trip to the Dolomites (src/modes/career-dolomites.js, src/ui/career-dolomites-ui.js): which flights bring the invitation, the ticket, a day there on the real map,
   the tasks and courses, the second launch over Cortina, the valley winds and the evening on a day with a clock, and home again.
   Run: node tests/career-dolomites.cjs   (about 15 s) */
'use strict';
global.SW_FEATURES = { rio: true, moab: true, valle: true, dolomites: true, jungfrau: true, hensonsCareer: true, alpsCareer: true };
const H = require('./harness.cjs')(undefined, 1, true),
  { run } = H;
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const is = (code, want, what) => {
  let got;
  try {
    got = JSON.stringify(run(`{ ${code} }`)); // (in a block: a const is that check's own)
  } catch (e) {
    got = `exception: ${e.stack.split('\n').slice(0, 3).join(' ')}`;
  }
  const ok = got === JSON.stringify(want);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `: ${got}, not ${JSON.stringify(want)}`}`);
  if (!ok) bad++;
};
run(`globalThis.C = SW.career; globalThis.D = SW.careerDolomites;
  globalThis.save = f => { const s = C.progress(); f(s); store.set('career', JSON.stringify(s)); };
  globalThis.fly = () => { save(s => { s.energy = 200; s.night = false; }); C.begin(); FF.air = S.airT = 300; S.injured = false; C.judge('landed', 'perfect'); };
  // a career with one glider of its own besides the Falcon: how many flights on it until the invitation (40: none)
  globalThis.until = k => { C.dev.jump('sport'); save(s => { s.dolomites = null; s.done.hills = 1; s.solo = 1; s.falconFlights = s.flights - 2; s.wings[k] = { h: 0, broken: 0 }; s.fly = k; });
    let n = 0; while (n < 40 && !D.invited(C.look())) { fly(); n++; } return n; };`);

// The invitation
is(
  `['sport', 'rx', 'falcon', 'malibu'].map(until)`,
  [30, 30, 40, 40],
  '30 flights on anything above a Falcon or a Malibu bring it, and theirs never'
);
is(
  `until('sport'); save(s => { s.dolomites.big = 24; s.rio.trips = s.moab.trips = s.alps.trips = s.valle.trips = 1; }); const far = C.goal(); save(s => { s.dolomites.big = 25; }); [/Dolomites/.test(far), C.goal()]`,
  [false, '5 more flights on a Sport 3 or better to an invitation to the Dolomites'],
  'the goal line counts the last five'
);
is(
  `C.dev.jump('sport'); save(s => { s.dolomites = null; s.flights = 60; s.falconFlights = 20; s.wings.sport = { h: 9, broken: 0 }; }); [D.of(C.look()).big, D.invited(C.look())]`,
  [38, true],
  'an older save: its flights on the bigger gliders are worked out'
);

// The ticket
is(
  `C.dev.jump('dolomites'); const due = C.cards().includes('dolomites'); C.readCard('dolomites'); save(s => { s.money = 299; s.flew = 0; s.night = false; }); [due, D.noTicket(C.look()), C.travel(true, 'dolomites')]`,
  [true, '$1 short', false],
  'Greg has the postcard, and $299 buys no ticket'
);
is(
  `save(s => { s.money = 800; }); const d = C.look().day; [C.travel(true, 'dolomites'), C.look().money, C.look().day - d, C.site(), C.inDolomites(), C.inValle(), C.inMoab(), C.inRio(), C.mayFly('falcon')]`,
  [true, 500, 1, 'rodella', true, false, false, false, true],
  'the ticket, and you wake up at Col Rodella, where a Falcon flies too'
);
is(
  `[C.travel(true, 'rio'), C.talkDue(), SW.chalk.has('rodella'), SW.chalk.has('cortina'), C.card(), C.events().length, C.sitePickDue()]`,
  [false, 'rodella', true, true, null, 0, false],
  'no other trip starts there, Nives has a chalk talk, there is no competition, and no launch to pick yet'
);
is(`C.seenArrival(); C.trip().arrived`, 1, 'the flight in is seen once');

// Tasks and courses
const keys = `C.tasks().map(t => t.key.slice(5))`;
is(keys, ['first', 'over1000', 'spot', 'fingers'], 'the first tasks');
is(`C.shutCourses().length`, 4, 'the four courses of Col Rodella say what opens them');
is(
  `save(s => { s.done['dolo.first'] = s.done['dolo.over1000'] = 1; }); ${keys}`,
  ['spot', 'fingers', 'evening', 'high', 'pordoi', 'course.rodella.xc'],
  'they open the next ones, and the first course'
);
is(
  `C.pickSite('cortina'); const no = [C.site(), D.needs(C.look(), 'cortina')]; save(s => { s.done['dolo.course.rodella.xco'] = 1; }); no.push(D.needs(C.look(), 'cortina')); save(s => { delete s.done['dolo.course.rodella.xco']; }); no`,
  ['rodella', 'Opens after 3 more tasks here, or once you fly across to Cortina', ''],
  'Duca d’Aosta is shut at first, and the flight across opens it'
);
is(
  `save(s => { s.done['dolo.course.rodella.xc'] = s.done['dolo.course.rodella.xs2'] = 1; }); const big = ${keys}.filter(k => k.startsWith('course')); save(s => { s.fly = 'falcon'; }); const few = ${keys}.filter(k => k.startsWith('course')).length; save(s => { s.fly = 'sport'; }); [big, few]`,
  [['course.rodella.xco', 'course.rodella.xcp'], 0],
  'a goal opens the next courses, which a Falcon does not fly'
);
is(
  `save(s => { s.done['dolo.spot'] = 1; s.siteDay = 0; s.dolomites.siteDay = 0; s.flew = 0; }); const card = C.card(), ask = C.sitePickDue(); C.readCard('doloEast'); C.pickSite('cortina'); [card, ask, C.site(), C.sitePickDue(), C.talkDue(), ${keys}.slice(-2)]`,
  ['doloEast', true, 'cortina', false, 'cortina', ['torri', 'course.cortina.xc']],
  'five tasks: Nives has word of Duca d’Aosta, which has tasks of its own'
);
is(
  `save(s => { s.done[D.TOUR] = 1; }); [C.card(), SW.talkWords.card('doloDone').length > 1]`,
  ['doloDone', true],
  'and a word after the Fassa tour'
);
is(
  `[D.all().every(t => SW.careerTasks.get(t.key) === t), new Set(D.all().map(t => t.key)).size]`,
  [true, 17],
  'every task has a key of its own'
);

// A day there, on the real map, at both launches
for (const [site, high] of [
  ['rodella', [2425, 2436]],
  ['cortina', [2037, 2043]]
]) {
  run(
    `C.dev.jump('${site === 'rodella' ? 'dolomitesDay' : 'dolomitesEast'}'); C.begin(); mode = 'free'; worldKey = '${site}'; E.loadWorld('${site}'); applyGlider('sport');`
  );
  is(
    `[C.site(), E.world.key, SW.fullDay.offered(), SW.fullDay.picked(), !!E.world.setup, ffOn(), SW.towOn()]`,
    [site, site, true, true, true, true, false],
    `${site}: a whole day is offered, with a place to stand and no tow`
  );
  is(
    `const mine = D.COURSES.filter(t => t.site === '${site}'); mine.map(t => t.course).sort().join() === Object.keys(E.world.xcTasks).sort().join() && mine.every(t => t.name === 'Course: ' + E.world.xcTasks[t.course].short && t.open === (E.world.xcTasks[t.course].cls === 'open'))`,
    true,
    '...its courses are the map’s, by name and class'
  );
  is(
    `E.world.sights.length === 22 && new Set(E.world.sights.map(p => p.key)).size === 22 && E.world.sights.every(p => p.key.startsWith('do_') && Number.isFinite(p.x + p.z))`,
    true,
    '...its places have keys of their own'
  );
  run(`resetRun(); beginCountdown()`);
  is(`[state, SW.day.on, SW.day.hour < 8]`, ['setup', true, true], '...you stand at the set-up area in the morning');
  is(
    `const P = E.world.setup, h = [P.you, P.glider, P.van].map(p => E.groundAt(p.x, p.z)); [Math.max(...h) - Math.min(...h) < 2, h.every(y => y > ${high[0]} && y < ${high[1]})]`,
    [true, true],
    '...on level ground, with your glider and the van'
  );
  for (const hour of [7, 11, 18.75])
    is(
      `SW.day.start(${hour}); globalThis.n = 0; for (let x = -11000; x < 31000; x += 2000) for (let z = -18000; z < 22000; z += 2000) for (const up of [80, 900]) if (!Number.isFinite(E.liftAt(new V3(x, E.groundAt(x, z) + up, z)))) n++; n`,
      0,
      `...the lift is a number everywhere at ${hour}`
    );
  is(
    `const at = hour => { SW.day.weather = null; SW.day.start(hour); const P = { x: ${site === 'rodella' ? '-3850, y: 1500, z: 4200' : '29070, y: 1400, z: -3200'} }; return wind.meanAt(P, { x: 0, z: 0, speed: 0, from: 0 }).speed; }; wind.level = 2; const [early, noon, full] = [at(9.5), at(11), at(14)]; [early < 0.1 * full, noon > 0.15 * full && noon < 0.5 * full, full > 2]`,
    [true, true, true],
    '...the valley wind grows with the day'
  );
  is(
    `[!!C.guide('${site}'), (save(s => { s.dolomites.guided = { ${site}: 1 }; }), C.guide('${site}'))]`,
    [true, null],
    '...and Nives’s points lead the first flight'
  );
}
run(
  `C.dev.jump('dolomitesDay'); C.begin(); worldKey = 'rodella'; E.loadWorld('rodella'); applyGlider('sport'); resetRun(); beginCountdown();`
);
is(
  `const lift = hour => { SW.day.weather = null; SW.day.high = 78; SW.day.start(hour); let sum = 0; for (let i = 0; i <= 10; i++) sum += E.liftAt(new V3(-700 - 1700 * i / 10, 2650, 450 - 1900 * i / 10)); return sum / 11; }; const [noon, late] = [lift(14), lift(18.9)]; [Number.isFinite(noon), late > 1, late < 3]`,
  [true, true, true],
  'on a warm evening the air rises in front of the Sassolungo'
);

// What a flight did
is(
  `D.reset(); S.pos.set(-1610, 3100, -3190); D.step(); const low = D.flown().sasso; S.pos.set(-1610, 3250, -3090); D.step(); [low, Math.round(D.flown().sasso), D.flown().site].map(String)`,
  ['Infinity', '100', 'rodella'],
  'the Sassolungo counts from over its top'
);
is(
  `const [A, B] = SW.dolomites.FIELDS; [D.fieldAt(A.x + 40, A.z), D.fieldAt(B.x, B.z), D.fieldAt(0, 0)]`,
  ['campitello', 'sotto', ''],
  'both fields are known'
);
is(
  `const A = SW.dolomites.FIELDS[0]; S.pos.set(A.x, E.groundAt(A.x, A.z), A.z); save(s => { s.energy = 200; s.night = false; }); C.begin(); FF.air = S.airT = 900; S.injured = false; const had = C.look().money; C.judge('landed', 'perfect'); [!!C.look().done['dolo.first'], C.look().money > had, C.look().dolomites.flights, C.look().dolomites.guided]`,
  [true, true, 1, { rodella: 1 }],
  'a flight down to Campitello does its task, pays, and ends the guide'
);

// Home
is(
  `save(s => { s.flew = 0; s.night = false; }); [C.travel(false), C.abroad(), C.site(), C.dolomitesTrips(), C.dolomitesOpen()]`,
  [true, false, 'lookout', 1, true],
  'home again, and the next ticket is for sale'
);
for (const [trip, site] of [
  ['rio', 'rio'],
  ['valle', 'penon'],
  ['alps', 'niederhorn']
])
  is(
    `save(s => { s.money = 900; s.seen.rio = s.seen.alps = s.seen.valle = 1; }); [C.travel(true, '${trip}'), C.site(), C.inDolomites(), C.travel(false)]`,
    [true, site, false, true],
    `the trip to ${trip} is one of its own`
  );
run(`window.SW_FEATURES.dolomites = false; save(s => { s.dolomites.there = 1; })`);
is(
  `[C.abroad(), C.site(), D.invited(C.look())]`,
  [false, 'lookout', false],
  'with the switch off nothing of it is there, also in a save that was in Italy'
);
for (const [stage, want] of [
  ['dolomites', ['dolomites', false, 'lookout']],
  ['dolomitesDay', [null, true, 'rodella']],
  ['dolomitesEast', [null, true, 'cortina']]
])
  is(`window.SW_FEATURES.dolomites = true; C.dev.jump('${stage}'); [C.card(), C.abroad(), C.site()]`, want, `the DEV jump ${stage}`);
process.exit(bad ? 1 : 0);
