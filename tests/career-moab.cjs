/* Career mode's trip to Moab (src/modes/career-moab.js, src/ui/career-moab-ui.js): which gliders bring the invitation and how soon, that no Falcon or Malibu flies
   there, the ticket, a day there on the real map, the tasks, and home again.
   Run: node tests/career-moab.cjs   (about 10 s) */
'use strict';
global.SW_FEATURES = { rio: true, moab: true, jungfrau: true, hensonsCareer: true, alpsCareer: true };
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
run(`globalThis.C = SW.career; globalThis.M = SW.careerMoab;
  globalThis.save = f => { const s = C.progress(); f(s); store.set('career', JSON.stringify(s)); };
  globalThis.fly = () => { save(s => { s.energy = 200; s.night = false; }); C.begin(); FF.air = S.airT = 300; S.injured = false; C.judge('landed', 'perfect'); };
  // a career with one glider of its own besides the Falcon: how many flights on it until the invitation (40: none)
  globalThis.until = k => { C.dev.jump('sport'); save(s => { s.done.hills = 1; s.solo = 1; s.wings[k] = { h: 0, broken: 0 }; s.fly = k; });
    let n = 0; while (n < 40 && !M.invited(C.look())) { fly(); n++; } return n; };`);

// The invitation
is(
  `['rx', 't3', 'gecko', 'usedGecko', 'sport', 'falcon', 'malibu'].map(until)`,
  [1, 1, 8, 8, 16, 40, 40],
  'a topless glider brings it at once, a Gecko after 8 flights, a Sport 3 after 16, a Falcon and a Malibu never'
);
is(
  `until('usedGecko'); [C.cards().includes('moab'), /Moab/.test(C.goal())]`,
  [true, false],
  'Dusty has the postcard, and the goal line goes back to the career'
);
is(
  `save(s => { s.moab = null; s.rio = { ...SW.careerRio.fresh(), big: 9 }; }); [M.of(C.look()).points, M.invited(C.look())]`,
  [9, false],
  'an older save: its flights on a Sport 3 or a Gecko count as on a Sport 3'
);
is(
  `save(s => { s.rio.trips = 1; }); C.goal()`,
  '4 more flights on a Gecko to an invitation to Moab',
  '...and the goal line counts on, by the glider you fly'
);

// The ticket: not without a glider for it
run(`C.dev.jump('moab'); save(s => { s.seen.moab = 1; s.money = 149; s.flew = 0; s.night = false; })`);
is(`[M.noTicket(C.look()), C.travel(true, 'moab')]`, ['$1 short', false], '$149 buys no ticket');
is(
  `save(s => { s.money = 500; s.wings.gecko.broken = 3; }); [/You need a Sport 3/.test(M.noTicket(C.look())), C.travel(true, 'moab')]`,
  [true, false],
  'with only a Falcon in one piece you stay home'
);
is(
  `save(s => { s.wings.gecko.broken = 0; s.fly = 'falcon'; }); const d = C.look().day; [C.travel(true, 'moab'), C.look().money, C.look().day - d, C.look().fly, C.site(), C.inMoab(), C.inRio()]`,
  [true, 350, 1, 'gecko', 'moab', true, false],
  'with the Falcon picked your Gecko comes along, and you wake up in Moab'
);
is(
  `[C.mayFly('falcon'), C.flyWith('falcon'), C.flyWith('school'), C.look().fly]`,
  [false, false, false, 'gecko'],
  'you cannot change to a Falcon there'
);
is(
  `[C.travel(true, 'rio'), C.talkDue(), SW.chalk.has('moab'), C.card(), C.events().length, (C.begin(), C.company())]`,
  [false, 'moab', true, null, 0, null],
  'no other trip starts there, Cody has a chalk talk, and there are no events'
);
is(`C.seenArrival(); C.trip().arrived`, 1, 'the flight in is seen once');

// The tasks
const keys = `C.tasks().map(t => t.key.slice(5))`;
is(keys, ['first', 'up20', 'spot', 'over2000'], 'the first tasks');
is(
  `save(s => { s.done['moab.first'] = 1; s.done['moab.over2000'] = 1; }); [${keys}, C.goal()]`,
  [['up20', 'spot', 'creek', 'ponds', 'over4000'], 'land at Kane Creek: it opens the flight to Moab'],
  'they open the next ones'
);
is(
  `save(s => { s.done['moab.creek'] = 1; }); [C.tasks().some(t => t.key === 'moab.town'), M.all().every(t => SW.careerTasks.get(t.key) === t), new Set(M.all().map(t => t.key)).size]`,
  [true, true, 8],
  'Kane Creek opens the flight to town, and every task has a key of its own'
);

// A day there, on the real map
run(`C.begin(); mode = 'free'; worldKey = 'moab'; E.loadWorld('moab'); applyGlider('gecko');`);
is(
  `[E.world.key, SW.fullDay.offered(), SW.fullDay.picked(), !!E.world.setup, ffOn(), SW.towOn()]`,
  ['moab', true, true, true, true, false],
  'a whole day is offered, with a place to stand, and no tow'
);
is(
  `E.world.sights.length === 8 && new Set(E.world.sights.map(p => p.key)).size === 8 && E.world.sights.every(p => p.key.startsWith('mo_') && Number.isFinite(p.x + p.z))`,
  true,
  'its places have keys of their own'
);
run(`beginCountdown()`);
is(`[state, SW.day.on, SW.day.hour < 8]`, ['setup', true, true], 'you stand at the set-up area in the morning');
is(
  `const P = E.world.setup, h = [P.you, P.glider, P.van].map(p => E.groundAt(p.x, p.z)); [Math.max(...h) - Math.min(...h) < 2.5, h.every(y => y > 1730 && y < 1745)]`,
  [true, true],
  '...on the slab, with your glider and the van on level rock'
);
is(
  `const W = E.world.setup.walk; let low = 1e9; for (let x = W.x[0]; x <= W.x[1]; x += 2) for (let z = W.edge(x); z <= W.back(x); z += 2) low = Math.min(low, E.groundAt(x, z)); low > 1728`,
  true,
  'you cannot walk off the cliff'
);
for (const hour of [7, 10, 14, 18.5])
  is(
    `SW.day.start(${hour}); globalThis.n = 0; for (let x = -6000; x < 8000; x += 700) for (let z = -12000; z < 3000; z += 700) for (const up of [80, 900]) if (!Number.isFinite(E.liftAt(new V3(x, E.groundAt(x, z) + up, z)))) n++; n`,
    0,
    `the lift is a number everywhere at ${hour}`
  );
is(
  `SW.day.start(14); const was = C.stop(); save(s => { s.fly = 'falcon'; }); const words = C.stop(); save(s => { s.fly = 'gecko'; }); [/No Falcon off this cliff/.test(was), words.slice(0, 24)]`,
  [false, 'No Falcon off this cliff'],
  'left with a Falcon, the ramp stays shut'
);
// Bad air is said at the set-up area already, and only as a warning
const blow = (mph, from) =>
  `SW.day.weather = null; wind.dayCross = wind.dayOff = ${from}; SW.day.start(14); SW.day.blow *= (${mph} * 0.44704) / SW.dayWind.atLaunch({}).speed; SW.day.start(14); [(C.warned() || {}).kind || '', C.stop(), C.opensAt() === null]`;
is(blow(12, 0), ['', '', true], 'a good wind brings no warning');
is(blow(22, 0), ['strong', '', false], '22 mph: too windy, until when, and you may still go');
is(blow(14, 75), ['cross', '', true], '14 mph across all day brings one, and no hour');
run('wind.dayCross = wind.dayOff = 0');
is(`[!!C.guide('moab'), (save(s => { s.moab.guided = 1; }), C.guide('moab'))]`, [true, null], "Cody's points lead the first flight");

// What a flight did
is(`M.reset(); S.pos.set(-4650, 1800, -2400); M.step(); var f = M.flown(); [Math.round(f.ponds), f.field]`, [200, ''], 'over the ponds');
is(
  `const { lz, lzAt } = E.world, r = lzAt(-2400, -300); [M.fieldAt(lz.x, lz.z), M.fieldAt(r.x + 50, r.z), M.fieldAt(-158, 160), M.fieldAt(6806, -11825)]`,
  ['creek', 'river', '', ''],
  'both fields are known'
);
is(
  `S.pos.set(E.world.lz.x, E.groundAt(E.world.lz.x, E.world.lz.z), E.world.lz.z); save(s => { s.energy = 200; s.night = false; s.moab.guided = 0; s.done = { hills: 1, 'moab.first': 1 }; }); C.begin(); FF.air = S.airT = 1300; const had = C.look().money; C.judge('landed', 'perfect'); [!!C.look().done['moab.up20'], !!C.look().done['moab.creek'], C.look().money > had, C.look().moab.flights, C.look().moab.guided]`,
  [true, true, true, 1, 1],
  'a flight of 20 minutes to Kane Creek does its tasks and pays'
);
is(`save(s => { s.done['moab.town'] = 1; }); C.card()`, 'moabDone', 'after the flight to town Cody has a word');

// Home
is(
  `save(s => { s.flew = 0; }); [C.travel(false), C.abroad(), C.site(), C.look().moab.trips, C.moabOpen(), C.mayFly('falcon')]`,
  [true, false, 'lookout', 1, true, true],
  'home again, where the Falcon flies, and the next ticket is for sale'
);
for (const [trip, site] of [
  ['rio', 'rio'],
  ['alps', 'niederhorn']
])
  is(
    `save(s => { s.money = 900; s.seen.rio = s.seen.alps = 1; }); [C.travel(true, '${trip}'), C.site(), C.inMoab(), C.travel(false)]`,
    [true, site, false, true],
    `the trip to ${trip} is one of its own`
  );
run(`window.SW_FEATURES.moab = false; save(s => { s.moab.there = 1; })`);
is(
  `[C.abroad(), C.site(), M.invited(C.look())]`,
  [false, 'lookout', false],
  'with the switch off nothing of it is there, also in a save that was in Moab'
);
for (const [stage, want] of [
  ['moab', ['moab', false]],
  ['moabDay', [null, true]]
])
  is(`window.SW_FEATURES.moab = true; C.dev.jump('${stage}'); [C.card(), C.abroad()]`, want, `the DEV jump ${stage}`);
process.exit(bad ? 1 : 0);
