/* Career mode's trip to the Swiss Alps (src/modes/career-alps.js, src/ui/career-alps-ui.js): when the invitation comes, the ticket, the four
   launches, the tasks, a day there on the real map, the Jungfrau Cup and its prizes, and home again.
   Run: node tests/career-alps.cjs   (about 15 s) */
'use strict';
global.SW_FEATURES = { jungfrau: true, hensonsCareer: true, alpsCareer: true };
const H = require('./harness.cjs')(undefined, 1, true),
  { run } = H;
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const check = (ok, what) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
    if (!ok) bad++;
  },
  is = (code, want, what) => {
    let got;
    try {
      got = JSON.stringify(run(code));
    } catch (e) {
      got = `exception: ${e.stack.split('\n').slice(0, 3).join(' ')}`;
    }
    check(got === JSON.stringify(want), got === JSON.stringify(want) ? what : `${what}: ${got}, not ${JSON.stringify(want)}`);
  };
run(`globalThis.C = SW.career; globalThis.A = SW.careerAlps;
  globalThis.save = f => { const s = C.progress(); f(s); store.set('career', JSON.stringify(s)); };`);

// The invitation
run(
  `C.dev.jump('sport'); save(s => { s.money = 9000; for (const k of ['welcome','h1','h2','mountain','daily','tow','ten','thermals','aero','monkey','free','sport3','weekend','xc','comps','promoted','open']) s.seen[k] = 1; s.done.hills = 1; });`
);
is(`A.togo(C.look())`, null, 'without a Sport 3 or a Gecko nothing is said of the trip');
run(`const at = C.look().flights; C.buy('sport'); globalThis.from = at`);
is(`C.look().alps.from === from && A.togo(C.look())`, { flights: 10, hensons: 5 }, 'buying a Sport 3 starts the count');
run(`save(s => { s.flights += 9; s.hensons = 1; s.hensonsFlights = 5; })`);
is(
  `[A.invited(C.look()), /1 more flight to an invitation/.test(C.goal())]`,
  [false, true],
  'nine flights on: not yet, and the goal line counts'
);
run(`save(s => { s.flights += 1; s.hensonsFlights = 4; })`);
is(`[A.invited(C.look()), C.card()]`, [false, null], 'ten flights on, but Henson\u2019s Gap not known yet: not invited');
run(`save(s => { s.hensonsFlights = 5; })`);
is(`[A.invited(C.look()), C.card()]`, [true, 'alps'], 'ten flights on: the invitation');
run(`C.readCard('alps')`);

// The ticket
run(`save(s => { s.kit = { pod: 1, helmet: 1, chute: 1, vario: 1 }; s.money = 299; })`);
is(`[A.noTicket(C.look()), C.travel(true)]`, ['$1 short', false], '$299 buys no ticket');
run(`save(s => { s.money = 300; s.flew = 0; s.night = false; })`);
is(
  `const d = C.look().day; [C.travel(true), C.look().money, C.look().day - d, C.abroad(), C.site()]`,
  [true, 0, 1, true, 'niederhorn'],
  '$300 does, and you wake up at the Niederhorn the next day'
);
is(`[C.card(), C.talkDue(), SW.chalk.has('niederhorn')]`, [null, 'niederhorn', true], 'Lena has a chalk talk for you');
is(`C.seenArrival(); C.readTalk('niederhorn'); C.talkDue()`, null, 'once it is told it is not due again');
is(
  `[['murren', 'mannlichen', 'schilthorn'].map(k => (C.pickSite(k), C.site())), A.choice(C.look())]`,
  [['niederhorn', 'niederhorn', 'niederhorn'], false],
  'the others are shut at first'
);

// What opens
const TASKS = `A.TASKS.map(t => t.key)`;
is(
  `C.shutCourses().map(q => [q.task.course, q.why])`,
  ['xc', 'xs2', 'xco', 'xcp'].map(k => [k, 'Opens after two Alpine tasks.']),
  'the TASKS page lists the four courses that are not open yet, with why'
);
is(
  `save(s => { for (const k of ${TASKS}.slice(0, 2)) s.done[k] = 1; }); C.pickSite('murren'); [C.site(), C.card(), C.tasks().filter(t => t.course).length]`,
  ['murren', 'alpsWall', 2],
  'two tasks open Mürren, and the courses'
);
is(
  `save(s => { s.seen.alpsWall = 1; for (const k of ${TASKS}.slice(0, 5)) s.done[k] = 1; }); C.pickSite('mannlichen'); [C.site(), C.card()]`,
  ['mannlichen', 'alpsRidge'],
  'five tasks open Männlichen'
);
// A career that began the trip before the Niederhorn was there
is(
  `(() => { const old = { ...C.progress(), done: {}, sights: {}, seen: {} }; old.alps = { from: 28, there: 1, trips: 1, arrived: 1, site: 'murren', siteDay: 0, flights: 3, cup: null, cupEnd: 0, cups: 0, best: 0 };
   const was = A.siteOf(old), n = A.todo(old).some(t => t.key === 'alp.first'); for (const k of ${TASKS}.slice(0, 3)) old.done[k] = 1; for (let i = 0; i < 10; i++) old.sights['ju_' + i] = 1;
   const all = Object.keys(A.SITES).filter(k => A.open(old, k)).length; old.alps.there = 0; old.money = 900; A.travel(old, true); return [was, n, all, A.siteOf(old), Object.keys(A.SITES).filter(k => A.open(old, k)).length]; })()`,
  ['murren', true, 4, 'niederhorn', 4],
  'a trip begun under the old rules goes on where it was, and nothing it had opened closes'
);
is(
  `save(s => { for (let i = 0; i < 14; i++) s.sights['ju_' + i] = 1; s.seen.alpsRidge = 1; }); C.pickSite('schilthorn'); [C.site(), C.card()]`,
  ['schilthorn', 'alpsSummit'],
  'fourteen places open the Schilthorn'
);
is(`C.tasks().filter(t => t.course).map(t => t.open)`, [false, false], 'its two sport courses are on the list, no open one yet');
is(
  `save(s => { s.done['alp.course.schilthorn.xc'] = 1; }); C.tasks().filter(t => t.open).length`,
  2,
  'goal on a sport course opens the open ones'
);
is(`C.company()`, null, 'nobody of the Lookout crew flies here');

// A day there, on the real map
run(
  `save(s => { s.money = 500; s.seen.alpsSummit = 1; s.siteDay = s.day; s.alps.site = 'murren'; s.alps.siteDay = s.day; }); C.begin(); mode = 'free'; worldKey = 'murren'; E.loadWorld('murren'); applyGlider('sport');`
);
is(
  `[E.world.key, SW.fullDay.offered(), SW.fullDay.picked(), !!E.world.setup]`,
  ['murren', true, true, true],
  'a whole day is offered at Mürren, with a place to stand'
);
is(
  `E.world.sights.length === new Set(E.world.sights.map(p => p.key)).size && E.world.sights.every(p => p.key.startsWith('ju_') && Number.isFinite(p.x + p.z))`,
  true,
  'its places have keys of their own'
);
run(`beginCountdown()`);
is(`[state, SW.day.on, SW.day.hour < 8]`, ['setup', true, true], 'you stand at the set-up area in the morning');
is(
  `const u = E.world.setup.you, g = E.world.setup.glider; [E.groundAt(u.x, u.z) > 1600, Number.isFinite(E.groundAt(g.x, g.z)), Math.abs(E.groundAt(u.x, u.z) - E.groundAt(g.x, g.z)) < 8]`,
  [true, true, true],
  '...on the meadow, with your glider beside you'
);
for (const hour of [8, 13, 17.5])
  is(
    `SW.day.start(${hour}); globalThis.n = 0; for (let x = -9000; x < 7000; x += 700) for (let z = -6000; z < 6000; z += 700) for (const up of [80, 600]) { const l = E.liftAt(new V3(x, E.groundAt(x, z) + up, z)); if (!Number.isFinite(l)) n++; } n`,
    0,
    `the lift is a number everywhere at ${hour}`
  );
is(`C.stop() === '' || C.stop()`, true, 'you may launch');
is(
  `A.reset(); S.pos.set(3427, 3300, 1373 - 900); A.step(); const f = A.flown(); [Math.round(f.eiger), f.site, f.joch]`,
  [900, 'murren', null],
  'a pass by the Eiger is noticed'
);
is(
  `const l = SW.worlds.mannlichen.lz; [A.fieldAt(l.x + 50, l.z), A.fieldAt(0, 0), A.fieldAt(E.world.lz.x, E.world.lz.z)]`,
  ['grindelwald', '', 'lauterbrunnen'],
  'the valleys\u2019 fields are known'
);

// The Cup
is(`C.events().length`, 0, 'the Cup waits for eight tasks');
is(
  `save(s => { for (const k of ${TASKS}.slice(0, 8)) s.done[k] = 1; }); [C.events().map(e => e.kind), C.card()]`,
  [['cup'], 'alpsCup'],
  'eight tasks, one a course: the Cup'
);
run(`C.readCard('alpsCup')`);
is(
  `const m = C.look().money; [C.enter('cup'), m - C.look().money, C.next().title]`,
  [true, 100, 'Jungfrau Cup, day 1 of 3, Niederhorn'],
  'you enter for $100'
);
is(`const sites = C.alpsOf().cup.tasks.map(t => t[0]); [sites[0], new Set(sites).size]`, ['niederhorn', 3], 'a launch a day, the Niederhorn first');
is(`C.alpsOf().cup.tasks.every(([w, k]) => SW.worlds[w].xcTasks[k].cls === 'sport')`, true, 'sport courses on a Sport 3');
is(
  `const drawn = new Set(); for (let i = 1; i < 200; i++) { const s = C.progress(); s.money = 9000; s.alps.cup = null; if (A.enter(s, i * 7717)) for (const [w, k] of s.alps.cup.tasks) drawn.add(w + '.' + k); } drawn.size`,
  8,
  'over many Cups every sport course of the four launches is drawn'
);
is(
  `[C.course().course === C.alpsOf().cup.tasks[0][1], C.travel(false), C.siteOpen()]`,
  [true, false, false],
  'the day\u2019s course is set, and nobody goes home in the middle'
);
// The other pilots in the air on a Cup day: up at launch, clear of the hills, in goal when their time says so, and all down in the end
run(`SW_FEATURES.setupStages = true;`);
run(`C.begin(); mode = 'free'; worldKey = 'niederhorn'; E.loadWorld('niederhorn'); applyGlider('sport'); beginCountdown();`);
is(
  `[state, SW.day.hour, SW.fullDay.lastLaunch(), C.wakes(), SW.vanHome.inside(), SW.fullDay.weather().over, SW.fullDay.weather().spells.length]`,
  ['setup', 12, 16, false, false, null, 0],
  'a Cup day starts at noon on the set-up area, in weather that stays, and ends at 4 PM'
);
is(
  `setupStages.frame(0.1); !!SW.fullDay.had() && SW.fullDay.built(SW.fullDay.had())`,
  true,
  '...with your glider set up'
);
run(`delete SW_FEATURES.setupStages;`);
run(`SW.day.start(13);`);
is(`SW.cupPilots.frame(0.1); SW.cupPilots.list.length`, 0, 'nobody is up while you stand at the set-up area');
const day =
  run(`(() => { atSetup = false; SW.xc.select(C.course().course); state = 'flying'; const L = SW.cupPilots.list, near = [], late = [];
  let low = 1e9, jump = 0, t = 0;
  for (; t < 5000 && (!L.length || L.some(p => p.how !== 'down')); t += 0.5) {
    SW.wind.t += 0.5;
    const was = L.map(p => p.pos.clone());
    SW.cupPilots.frame(0.5);
    if (!t) near.push(...L.map(p => Math.hypot(p.pos.x - E.world.start.x, p.pos.z - E.world.start.z)));
    L.forEach((p, i) => {
      if (p.how !== 'land' && p.how !== 'down') low = Math.min(low, p.pos.y - E.groundAt(p.pos.x, p.pos.z));
      if (was[i]) jump = Math.max(jump, was[i].distanceTo(p.pos));
      if (p.how === 'land' && p.time && !p.in) { p.in = 1; late.push(Math.abs(t - SW.xc.START_T - p.time)); }
    });
  }
  return [L.length, Math.max(...near), low, jump, t, Math.max(...late)]; })()`);
check(
  day[0] === 10 && day[1] < 2500 && day[2] > 35 && day[3] < 14 && day[4] < 5000 && day[5] < 200,
  `ten pilots fly the course: [pilots, m from launch, lowest m, longest step m, s till all are down, s off their time] ${day.map(v => Math.round(v))}`
);
is(
  `save(s => { s.alps.cup.best = { pts: 1, what: '' }; }); state = 'menu'; SW.cupPilots.frame(0.1); state = 'flying'; SW.cupPilots.frame(0.1); state = 'menu'; [SW.cupPilots.list.length, SW.rivals.list.some(r => r.mesh.visible)]`,
  [0, false],
  'they have flown: your second flight of the day is alone'
);
is(
  `const all = []; for (let d = 0; d < 3; d++) { save(s => { s.alps.cup.best = { pts: 990, what: 'goal' }; }); C.dayOver(); all.push(C.alpsOf().cup.days.length); if (d < 2) C.cupRead(); } all`,
  [1, 2, 3],
  'three days are scored'
);
is(
  `const c = C.alpsOf().cup, t = A.standings(c); [t.length, t[0].you, t[0].pts, c.over, c.unread]`,
  [11, true, 2970, 'You win $1,500. +300 XC recognition.', true],
  'the best of eleven wins $1,500'
);
is(
  `C.cupRead(); [C.alpsOf().cup, C.alpsOf().best, C.events()[0].why]`,
  [null, 1, 'The next one is in 6 days.'],
  'it is put away, and comes back in a week'
);
// How the others do over many Cups: a good pilot has somebody to beat, and can
const wins = run(
  `const w = []; for (let i = 1; i < 300; i++) { const c = { seed: i * 7717, days: [], tasks: [['murren', null], ['murren', null], ['murren', null]] }, s = { alps: { there: 1, cup: Object.assign(c, { best: null, cls: 'sport', over: '' }) }, money: 0, xc: 0, day: 5 }; for (let d = 0; d < 3; d++) A.closeDay(s); w.push(A.standings(c)[0].pts); } w.sort((a, b) => a - b); [w[15], w[150], w[285]]`
);
check(wins[0] > 1400 && wins[2] < 2850, `the best of the others takes ${wins.join(', ')} points in a weak, a middling and a strong Cup`);

// With the Tour (src/modes/tour.js) its six stars fly in the Cup, and it counts for the season, once
run(`SW.FEAT.tour = true; globalThis.cupWith = s => { s.alps = { ...A.fresh(), there: 1, trips: 1 }; s.money = 9000; A.enter(s, 7717); for (let d = 0; d < 3; d++) { s.alps.cup.best = { pts: 990, what: 'goal' }; A.closeDay(s); } return s.alps.cup; };
  globalThis.S1 = C.progress(); S1.tour = null; globalThis.K1 = cupWith(S1);`);
is(
  `const n = K1.days[0].rows.map(r => r.name); [n.length, ['Mara', 'Jonas', 'Lia', 'Theo', 'Nina', 'Oskar', 'Lena'].every(k => n.includes(k))]`,
  [11, true],
  'the six of the Tour fly in the Cup, with Lena'
);
is(
  `const T1 = S1.tour.sport; [K1.over.includes('+350 Tour points'), T1.cup, T1.pts.YOU, T1.pts.LENA, Object.values(T1.pts).sort((a, b) => b - a), S1.tour.vs.MARA.w, SW.tour.mayCut({ ...S1, event: null }, 'sport')]`,
  [true, 1, 350, undefined, [350, 280, 231, 193, 161, 133, 109], 1, true],
  'its points go to the Tour, by the order they came in'
);
is(
  `const k = cupWith(S1); [k.over.includes('Tour points'), S1.tour.sport.pts.YOU]`,
  [false, 350],
  'a second Cup in a season does not count again'
);
is(
  `[...['MARA', 'JONAS']].map(n => { K1.days[2].rows.sort((a, b) => (b.name.toUpperCase() === n) - (a.name.toUpperCase() === n)); return SW.rivalWords.cupEvening({ ...K1, over: '' }).length <= 1; }).concat(SW.rivalWords.cupEvening(K1).length)`,
  [true, true, 0],
  'they say one thing at most about a day, and leave the end to Lena'
);
run(`SW.FEAT.tour = false`);

// Home
is(`[C.travel(false), C.abroad(), C.site(), C.tripOpen()]`, [true, false, 'lookout', true], 'home again, and the next trip is open');
run(`SW.FEAT.jungfrau; window.SW_FEATURES.alpsCareer = false`);
is(`[A.invited(C.look()), C.goal().includes('Alps')]`, [false, false], 'without the switch nothing of it is there');
console.log(bad ? `${bad} FAILED` : 'all ok');
process.exit(bad ? 1 : 0);
