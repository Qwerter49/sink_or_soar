/* Career mode's trip to Rio (src/modes/career-rio.js, src/ui/career-rio-ui.js): the flights on a Sport 3 or a Gecko that bring the invitation, also in a
   career from before the trip was there, the ticket, a day there on the real map, the tasks up to the Christ Run, and home again.
   Run: node tests/career-rio.cjs   (about 10 s) */
'use strict';
global.SW_FEATURES = { rio: true, jungfrau: true, hensonsCareer: true, alpsCareer: true };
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
run(`globalThis.C = SW.career; globalThis.R = SW.careerRio;
  globalThis.save = f => { const s = C.progress(); f(s); store.set('career', JSON.stringify(s)); };
  // a flight of 5 minutes at Lookout, down in the field
  globalThis.fly = () => { save(s => { s.energy = 200; s.night = false; }); C.begin(); FF.air = S.airT = 300; S.injured = false; C.judge('landed', 'perfect'); };`);

// The invitation
run(
  `C.dev.jump('sport'); save(s => { s.money = 9000; for (const k of ['sport3', 'weekend']) s.seen[k] = 1; s.done.hills = 1; s.solo = 1; })`
);
run(`fly()`);
is(`[R.of(C.look()).big, R.invited(C.look())]`, [0, false], 'a flight on the Falcon does not count');
run(`C.buy('sport'); for (let i = 0; i < 3; i++) fly(); C.buy('usedGecko'); C.flyWith('usedGecko'); fly()`);
is(
  `[R.of(C.look()).big, R.invited(C.look()), /1 more flight on a Sport 3 or a Gecko/.test(C.goal()), C.cards().includes('rio')]`,
  [4, false, true, false],
  'three on a Sport 3 and one on a Gecko: one more to go, and the goal line says so'
);
run(`fly()`);
is(`[R.of(C.look()).big, R.invited(C.look()), C.cards().includes('rio')]`, [5, true, true], 'the fifth brings the invitation');
is(`/Rio/.test(C.goal())`, false, '...and the goal line goes back to the career: the trip is no duty');

// Careers from before the trip was there
const old = (flights, falcon, from, wings = { school: {}, sport: {} }) =>
  `(s => R.of(s).big)({ flights: ${flights}, falconFlights: ${falcon}, alps: { from: ${from} }, wings: ${JSON.stringify(wings)}, seen: {}, done: {} })`;
is(
  `[${old(40, 30, 28)}, ${old(40, 30, 37)}, ${old(40, 30, null)}]`,
  [8, 3, 8],
  'an older save: what it flew on other gliders than the Falcon counts'
);
is(old(40, 30, null, { school: {}, falcon: {} }), 0, '...and nothing without ever having had a big glider');
run(
  `save(s => { delete s.rio; s.flights = 40; s.falconFlights = 33; s.alps.from = 30; s.wings = { school: { h: 0, broken: 0 }, sport: s.wings.sport }; s.fly = 'sport'; })`
);
is(`R.invited(C.look())`, true, 'an older save with five such flights is invited at once');
run(`save(s => { s.falconFlights = 35; })`);
is(
  `[R.of(C.look()).big, (fly(), R.of(C.look()).big), (fly(), R.of(C.look()).big)]`,
  [3, 4, 5],
  'one with three goes on counting from there'
);

// The ticket
run(
  `C.readCard('rio'); save(s => { s.kit = { pod: 1, helmet: 1, chute: 1, vario: 1 }; s.money = 199; s.flew = 0; s.night = false; s.hensons = 1; s.hensonsFlights = 5; })`
);
is(`[R.noTicket(C.look()), C.travel(true, 'rio')]`, ['$1 short', false], '$199 buys no ticket');
run(`save(s => { s.money = 500; })`);
is(
  `const d = C.look().day; [C.travel(true, 'rio'), C.look().money, C.look().day - d, C.abroad(), C.inRio(), C.site(), C.trip().trips]`,
  [true, 300, 1, true, true, 'rio', 1],
  '$200 does, and you wake up in Rio the next day'
);
is(
  `[C.travel(true, 'alps'), C.look().alps.trips, C.siteOpen(), C.sitePickDue()]`,
  [false, 0, true, false],
  'no other trip starts from there'
);
is(
  `[C.talkDue(), SW.chalk.has('rio'), C.card(), C.events().length, (C.begin(), C.company())]`,
  ['rio', true, null, 0, null],
  'Bia has a chalk talk for you, and there are no events'
);
is(`C.seenArrival(); C.trip().arrived`, 1, 'the flight in is seen once');

// The tasks
const keys = `C.tasks().map(t => t.key.slice(4))`;
is(keys, ['first', 'up15', 'spot', 'over1000'], 'the first tasks');
is(`[C.shutCourses().length, !!C.course()]`, [1, false], 'the Christ Run is on the TASKS page as not open yet');
is(
  `save(s => { s.done['rio.first'] = 1; s.done['rio.over1000'] = 1; }); ${keys}`,
  ['up15', 'spot', 'rock', 'rocinha'],
  'they open the next ones'
);
is(
  `save(s => { s.done['rio.rocinha'] = 1; }); [${keys}, C.shutCourses().length, C.course().course, C.card(), C.goal()]`,
  [['up15', 'spot', 'rock', 'brothers', 'leblon', 'course.xc'], 0, 'xc', 'rioRun', 'fly the Christ Run'],
  'Rocinha opens the Christ Run, and Bia says so'
);
is(
  `new Set(R.all().map(t => t.key)).size === R.all().length && R.all().every(t => C.dev && SW.careerTasks.get(t.key) === t)`,
  true,
  'every task has a key of its own'
);

// A day there, on the real map
run(`C.begin(); mode = 'free'; worldKey = 'rio'; E.loadWorld('rio'); applyGlider('sport');`);
is(
  `[E.world.key, SW.fullDay.offered(), SW.fullDay.picked(), !!E.world.setup, ffOn()]`,
  ['rio', true, true, true, true],
  'a whole day is offered, with a place to stand'
);
is(
  `E.world.sights.length === 15 && new Set(E.world.sights.map(p => p.key)).size === 15 && E.world.sights.every(p => p.key.startsWith('ri_') && Number.isFinite(p.x + p.z))`,
  true,
  'its places have keys of their own'
);
run(`beginCountdown()`);
is(
  `[state, SW.day.on, SW.day.hour < 8, C.stop() === '' || typeof C.stop()]`,
  ['setup', true, true, run(`C.stop() === '' || 'string'`)],
  'you stand at the set-up area in the morning'
);
is(
  `const u = E.world.setup.you, g = E.world.setup.glider, v = E.world.setup.van; [u, g, v].map(p => Math.round(E.groundAt(p.x, p.z)))`,
  [526, 526, 525],
  '...on the deck, your glider beside you and the van behind it'
);
for (const hour of [7, 10, 14, 18.5])
  is(
    `SW.day.start(${hour}); globalThis.n = 0; for (let x = -3000; x < 9000; x += 600) for (let z = -7000; z < 1700; z += 600) for (const up of [80, 500]) if (!Number.isFinite(E.liftAt(new V3(x, E.groundAt(x, z) + up, z)))) n++; n`,
    0,
    `the lift is a number everywhere at ${hour}`
  );
is(`[!!C.guide('rio'), (save(s => { s.rio.guided = 1; }), C.guide('rio'))]`, [true, null], "Bia's points lead the first flight");

// What a flight did
const over = (x, y, z) => `R.reset(); S.pos.set(${x}, ${y}, ${z}); R.step(); var f = R.flown();`;
is(`${over(-580, 900, 1050 + 200)} [Math.round(f.rock), f.field]`, [200, ''], 'over the rock');
is(`${over(-580, 800, 1050 + 250)} f.rock`, null, '...but not beside it, lower than its top');
is(`${over(7036 + 500, 760, -3989)} Math.round(f.christ)`, 500, 'past the statue');
is(
  `['first', 'rocinha'].map(k => { const t = R.TASKS.find(q => q.key === 'rio.' + k), on = { landed: true, feet: true, rio: { rocinha: 300, field: 'beach' } }; return [t.test(on), t.test({ ...on, rio: { rocinha: 300, field: '' } }), t.test({ ...on, rio: null })]; })`,
  [
    [true, false, false],
    [true, false, false]
  ],
  'both want your own beach, and count in Rio only'
);
is(
  `const { lz } = E.world; [R.fieldAt(lz.x, lz.z), R.fieldAt(lz.x + 250, lz.z - 60), R.fieldAt(lz.x, lz.z + 200), R.fieldAt(5700, 400)]`,
  ['beach', 'beach', '', ''],
  'the sand by the club is your field; the sea and another beach are not'
);
is(
  `S.pos.set(E.world.lz.x, E.groundAt(E.world.lz.x, E.world.lz.z), E.world.lz.z); save(s => { s.energy = 200; s.night = false; s.rio.guided = 0; }); C.begin(); FF.air = S.airT = 1000; const was = C.look().money, r = C.judge('landed', 'perfect'), s = C.look(); [r.passed, !!s.done['rio.up15'], s.money - was >= 25, s.rio.flights, s.rio.guided, C.landedOut()]`,
  [true, true, true, 1, 1, false],
  'a flight of a quarter of an hour to the beach does its task and pays'
);
is(
  `SW.wingman.enter('xc', true); const ran = [SW.wingman.solo(), SW.xc.task && SW.xc.task.short, R.RUN.test({ landed: true, course: 'xc', goal: true, rio: {} })]; SW.wingman.leave(); ran`,
  ['xc', 'The Christ Run', true],
  'the Christ Run is the map\u2019s own course'
);
is(
  `save(s => { s.seen.rioRun = 1; s.done[R.RUN.key] = 1; }); [C.card(), /more Rio task/.test(C.goal())]`,
  ['rioDone', true],
  'after it Bia has a word, and the other tasks are left'
);

// Home
is(
  `save(s => { s.flew = 0; }); [C.travel(false), C.abroad(), C.site(), C.look().rio.trips, C.rioOpen()]`,
  [true, false, 'lookout', 1, true],
  'home again, and the next ticket is for sale'
);
is(
  `save(s => { s.money = 900; }); [C.travel(true, 'alps'), C.inRio(), C.site(), C.travel(false), C.abroad()]`,
  [true, false, 'niederhorn', true, false],
  'the trip to the Alps is one of its own'
);
run(`window.SW_FEATURES.rio = false; save(s => { s.rio.there = 1; })`);
is(
  `[C.abroad(), C.site(), R.invited(C.look())]`,
  [false, 'lookout', false],
  'with the switch off nothing of it is there, also in a save that was in Rio'
);
for (const stage of ['rioSoon', 'rio', 'rioDay'])
  is(
    `window.SW_FEATURES.rio = true; C.dev.jump('${stage}'); [C.card(), C.abroad()]`,
    { rioSoon: [null, false], rio: ['rio', false], rioDay: ['rioRun', true] }[stage],
    `the DEV jump ${stage}`
  );
process.exit(bad ? 1 : 0);
