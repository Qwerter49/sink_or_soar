/* Career mode's trip to Valle de Bravo (src/modes/career-valle.js, src/ui/career-valle-ui.js): which flights bring the invitation, the ticket, a day there on the real map, the
   tasks and courses, the evening's glass-off, the El Peñón Classic Race with its pilots and prizes, and home again.
   Run: node tests/career-valle.cjs   (about 15 s) */
'use strict';
global.SW_FEATURES = { rio: true, moab: true, valle: true, jungfrau: true, hensonsCareer: true, alpsCareer: true };
const H = require('./harness.cjs')(undefined, 1, true),
  { run } = H;
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const is = (code, want, what) => {
  let got;
  try {
    got = JSON.stringify(run(code));
  } catch (e) {
    got = `exception: ${e.stack.split('\n').slice(0, 3).join(' ')}`;
  }
  const ok = got === JSON.stringify(want);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `: ${got}, not ${JSON.stringify(want)}`}`);
  if (!ok) bad++;
};
run(`globalThis.C = SW.career; globalThis.V = SW.careerValle;
  globalThis.save = f => { const s = C.progress(); f(s); store.set('career', JSON.stringify(s)); };
  globalThis.fly = () => { save(s => { s.energy = 200; s.night = false; }); C.begin(); FF.air = S.airT = 300; S.injured = false; C.judge('landed', 'perfect'); };
  // a career with one glider of its own besides the Falcon: how many flights on it until the invitation (30: none)
  globalThis.until = k => { C.dev.jump('sport'); save(s => { s.valle = null; s.done.hills = 1; s.solo = 1; s.falconFlights = s.flights - 2; s.wings[k] = { h: 0, broken: 0 }; s.fly = k; });
    let n = 0; while (n < 30 && !V.invited(C.look())) { fly(); n++; } return n; };`);

// The invitation
is(
  `['sport', 'gecko', 'rx', 't3', 'falcon', 'malibu'].map(until)`,
  [20, 20, 20, 20, 30, 30],
  '20 flights on anything above a Falcon or a Malibu bring it, and theirs never'
);
is(
  `until('sport'); save(s => { s.valle.big = 14; s.rio.trips = s.moab.trips = s.alps.trips = 1; }); const far = C.goal(); save(s => { s.valle.big = 15; }); [/Valle/.test(far), C.goal()]`,
  [false, '5 more flights on a Sport 3 or better to an invitation to Valle de Bravo'],
  'the goal line counts the last five'
);
is(
  `C.dev.jump('sport'); save(s => { s.valle = null; s.flights = 60; s.falconFlights = 30; s.wings.sport = { h: 9, broken: 0 }; }); [V.of(C.look()).big, V.invited(C.look())]`,
  [28, true],
  'an older save: its flights on the bigger gliders are worked out'
);

// The ticket
is(
  `C.dev.jump('valle'); const due = C.cards().includes('valle'); C.readCard('valle'); save(s => { s.money = 249; s.flew = 0; s.night = false; }); [due, V.noTicket(C.look()), C.travel(true, 'valle')]`,
  [true, '$1 short', false],
  'Willie has the postcard, and $249 buys no ticket'
);
is(
  `save(s => { s.money = 800; }); const d = C.look().day; [C.travel(true, 'valle'), C.look().money, C.look().day - d, C.site(), C.inValle(), C.inMoab(), C.inRio(), C.mayFly('falcon')]`,
  [true, 550, 1, 'penon', true, false, false, true],
  'the ticket, and you wake up at El Peñón, where a Falcon flies too'
);
is(
  `[C.travel(true, 'rio'), C.talkDue(), SW.chalk.has('penon'), C.card(), C.events().length, (C.begin(), C.company())]`,
  [false, 'penon', true, null, 0, null],
  'no other trip starts there, Lupe has a chalk talk, and there is no race yet'
);
is(`C.seenArrival(); C.trip().arrived`, 1, 'the flight in is seen once');

// Tasks and courses
const keys = `C.tasks().map(t => t.key.slice(6))`;
is(keys, ['first', 'over1000', 'spot', 'rock'], 'the first tasks');
is(`C.shutCourses().length`, 10, 'the ten courses say what opens them');
is(
  `save(s => { s.done['valle.first'] = s.done['valle.over1000'] = 1; }); ${keys}`,
  ['spot', 'rock', 'evening', 'high', 'gordo', 'lake', 'course.xc'].filter(k => !['gordo', 'lake'].includes(k)),
  'they open the next ones, and the first course'
);
is(
  `save(s => { s.done['valle.course.xc'] = 1; }); const two = ${keys}.filter(k => k.startsWith('course')); save(s => { s.done['valle.course.xs2'] = 1; }); const more = ${keys}.filter(k => k.startsWith('course')).length; save(s => { s.fly = 'falcon'; }); const few = ${keys}.filter(k => k.startsWith('course')).length; save(s => { s.fly = 'sport'; }); [two, more, few]`,
  [['course.xs2', 'course.xs3'], 8, 0],
  'a goal opens the next courses, which a Falcon does not fly'
);
is(
  `[V.all().every(t => SW.careerTasks.get(t.key) === t), new Set(V.all().map(t => t.key)).size]`,
  [true, 19],
  'every task has a key of its own'
);

// A day there, on the real map
run(`C.begin(); mode = 'free'; worldKey = 'penon'; E.loadWorld('penon'); applyGlider('sport');`);
is(
  `[E.world.key, SW.fullDay.offered(), SW.fullDay.picked(), !!E.world.setup, ffOn(), SW.towOn(), SW.skyOf('penon')]`,
  ['penon', true, true, true, true, false, null],
  'a whole day is offered, with a place to stand, no tow, and no picked sky'
);
is(
  `V.COURSES.map(t => t.course).join() === Object.keys(E.world.xcTasks).join() && V.COURSES.every(t => t.name === 'Course: ' + E.world.xcTasks[t.course].short && t.open === (E.world.xcTasks[t.course].cls === 'open'))`,
  true,
  'the courses are the map’s, by name and class'
);
is(
  `E.world.sights.length === 15 && new Set(E.world.sights.map(p => p.key)).size === 15 && E.world.sights.every(p => p.key.startsWith('va_') && Number.isFinite(p.x + p.z))`,
  true,
  'its places have keys of their own'
);
run(`beginCountdown()`);
is(`[state, SW.day.on, SW.day.hour < 8]`, ['setup', true, true], 'you stand at the set-up area in the morning');
is(
  `const P = E.world.setup, h = [P.you, P.glider, P.van].map(p => E.groundAt(p.x, p.z)); [Math.max(...h) - Math.min(...h) < 2, h.every(y => y > 2346 && y < 2353)]`,
  [true, true],
  '...on the turf above the steep part, with your glider and the van'
);
for (const hour of [7, 10, 14, 18.75])
  is(
    `SW.day.start(${hour}); globalThis.n = 0; for (let x = -17000; x < 14000; x += 1500) for (let z = -18000; z < 9000; z += 1500) for (const up of [80, 900]) if (!Number.isFinite(E.liftAt(new V3(x, E.groundAt(x, z) + up, z)))) n++; n`,
    0,
    `the lift is a number everywhere at ${hour}`
  );
const edge = hour =>
  `(() => { SW.day.weather = null; SW.day.high = 78; SW.day.start(${hour}); let sum = 0; for (let x = -2000; x <= -200; x += 100) sum += E.world.air().lift(new V3(x, 2400, 250)); return sum / 19; })()`;
is(
  `globalThis.noon = ${edge(14)}; globalThis.late = ${edge(18.9)}; late > noon + 0.5`,
  true,
  'on a warm evening the whole edge lifts: the glass-off'
);
is(`[!!C.guide('penon'), (save(s => { s.valle.guided = 1; }), C.guide('penon'))]`, [true, null], "Lupe's points lead the first flight");

// What a flight did
is(
  `V.reset(); S.pos.set(-2434, 2400, 90); V.step(); const low = V.flown().rock; S.pos.set(-2434, 2500, 190); V.step(); [low, Math.round(V.flown().rock)].map(String)`,
  ['Infinity', '100'],
  'the rock counts from over its top'
);
is(
  `const { PIANO, LAKE } = SW.valle; [V.fieldAt(PIANO.x + 50, PIANO.z), V.fieldAt(LAKE.x, LAKE.z), V.fieldAt(LAKE.x, LAKE.z + 100), V.fieldAt(0, 0)]`,
  ['piano', 'lake', '', ''],
  'both fields are known, and the water is none'
);
is(
  `S.pos.set(SW.valle.LAKE.x, E.groundAt(SW.valle.LAKE.x, SW.valle.LAKE.z), SW.valle.LAKE.z); save(s => { s.energy = 200; s.night = false; s.valle.guided = 0; s.done = { hills: 1, 'valle.first': 1, 'valle.high': 1 }; }); C.begin(); FF.air = S.airT = 1300; const had = C.look().money; C.judge('landed', 'perfect'); [!!C.look().done['valle.lake'], C.look().money > had, C.look().valle.flights, C.look().valle.guided]`,
  [true, true, 1, 1],
  'a flight down to the lake does its task and pays'
);

// The race
is(`C.dev.jump('valleRace'); [C.card(), C.events().length]`, ['valleRace', 1], 'five tasks, one a course: Lupe has word of the race');
is(
  `save(s => { s.fly = 'falcon'; }); const no = C.enter('cup'); save(s => { s.fly = 'sport'; }); [no, C.enter('cup'), C.look().money, C.next().title, C.travel(false), C.siteOpen(), C.mayFly('falcon')]`,
  [false, true, 700, 'El Peñón Classic Race, day 1 of 3, El Peñón', false, false, false],
  'entered on a Sport 3, not on a Falcon, and nobody leaves now'
);
is(
  `const t = C.cup().tasks; C.begin(); [t.every(q => q[0] === 'penon'), ['xs2', 'xs3'].includes(t[0][1]), t[1][1], t[2][1], C.course().course === t[0][1], C.tasks().length, C.compHours()]`,
  [true, true, 'xs4', 'xs5', true, 1, { from: 12, to: 16 }],
  'a longer task each day, from noon to 4 PM'
);
is(
  `const s = JSON.parse(JSON.stringify(C.progress())), got = new Set(); for (let i = 1; i < 60; i++) { s.valle.cup = null; s.money = 900; s.wings.rx = { h: 0, broken: 0 }; s.fly = 'rx'; V.enter(s, i * 7717); got.add(s.valle.cup.tasks.map(q => q[1]).join()); } [...got].sort()`,
  ['xco,xcp,xcr', 'xco,xcp,xcs', 'xco,xcp,xct'],
  'the open class flies the race’s own tasks'
);
run(`SW.fullDay.forgetCareer(); C.begin(); resetRun(); beginCountdown();`);
is(`[SW.day.hour, state]`, [12, 'setup'], 'the day begins at noon');
is(
  `(() => { atSetup = false; SW.xc.select(C.course().course); state = 'flying'; SW.cupPilots.frame(0.1); const up = SW.cupPilots.list, names = up.map(p => p.name); let low = 0, nan = 0;
   for (let t = 0; t < 7000; t += 0.5) { wind.t += 0.5; SW.cupPilots.frame(0.5); for (const p of up) { if (!Number.isFinite(p.pos.x + p.pos.y + p.pos.z)) nan++; if (p.pos.y < E.groundAt(p.pos.x, p.pos.z) + 1) low++; } }
   const inGoal = up.filter(p => p.time).length, home = up.filter(p => p.time && Math.hypot(p.pos.x - SW.xc.points[SW.xc.points.length - 1].x, p.pos.z - SW.xc.points[SW.xc.points.length - 1].z) < 600).length;
   state = 'menu'; SW.cupPilots.frame(0.1); return [names.length >= 8, names[0], nan, low, inGoal > 0, home === inGoal, SW.cupPilots.list.length]; })()`,
  [true, 'Lupe', 0, 0, true, true, 0],
  'the others fly the course, and who makes goal comes down there'
);
is(
  `const days = []; for (let d = 0; d < 3; d++) { save(s => { s.valle.cup.best = { pts: 990, what: 'goal' }; }); C.dayOver(); days.push(C.cup().days.length); if (d < 2) { V.tomorrow(C.cup()).length > 3 || days.push('no words'); C.cupRead(); } } days`,
  [1, 2, 3],
  'three days'
);
is(
  `const ended = C.cup(), table = SW.careerAlps.standings(ended); [table.length, table[0].you, ended.unread, /\\$1,200/.test(ended.over), SW.talkWords.raceOver(1)[0].who]`,
  [11, true, true, true, 'lupe'],
  'eleven in the table, and the winner takes $1,200'
);
is(
  `C.cupRead(); [C.cup(), C.trip().best, C.trip().cups, /in \\d days/.test(C.events()[0].why), /next El Peñón Classic Race/.test(C.goal())]`,
  [null, 1, 1, true, true],
  'its results read, the next one is a week off'
);
is(
  `const all = []; for (let i = 1; i < 200; i++) { const s = { day: 5, money: 0, xc: 0, valle: { there: 1, cup: { seed: i * 7717, field: V.PILOTS, tasks: [['penon', 'xs2'], ['penon', 'xs4'], ['penon', 'xs5']], days: [], best: null, over: '' } } }; for (let d = 0; d < 3; d++) V.closeDay(s); all.push(SW.careerAlps.standings(s.valle.cup)[0].pts); } all.sort((a, b) => a - b); [all[10] > 1300, all[190] < 2900]`,
  [true, true],
  'the best of the others can be beaten, and not by everybody'
);

// Home
is(
  `save(s => { s.flew = 0; s.night = false; }); [C.travel(false), C.abroad(), C.site(), C.trip() !== C.look().valle, C.valleTrips(), C.valleOpen()]`,
  [true, false, 'lookout', true, 1, true],
  'home again, and the next ticket is for sale'
);
for (const [trip, site] of [
  ['rio', 'rio'],
  ['alps', 'niederhorn']
])
  is(
    `save(s => { s.money = 900; s.seen.rio = s.seen.alps = 1; }); [C.travel(true, '${trip}'), C.site(), C.inValle(), C.travel(false)]`,
    [true, site, false, true],
    `the trip to ${trip} is one of its own`
  );
run(`window.SW_FEATURES.valle = false; save(s => { s.valle.there = 1; })`);
is(
  `[C.abroad(), C.site(), V.invited(C.look())]`,
  [false, 'lookout', false],
  'with the switch off nothing of it is there, also in a save that was in Mexico'
);
for (const [stage, want] of [
  ['valle', ['valle', false]],
  ['valleDay', [null, true]]
])
  is(`window.SW_FEATURES.valle = true; C.dev.jump('${stage}'); [C.card(), C.abroad()]`, want, `the DEV jump ${stage}`);
process.exit(bad ? 1 : 0);
