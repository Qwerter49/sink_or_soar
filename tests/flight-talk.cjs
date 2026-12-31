// The first mountain flights: who flies, where the bar is handed back, and Dusty's cards on the way (src/sim/school-ferry.js,
// src/ui/flight-talk.js). Each flight is flown from the ramp through the game's own frame step, the pilot's part by a simple hand.
// Run: node tests/flight-talk.cjs [-v]
'use strict';
Date.now = () => 1766600000000; // (the same sky every run)
const H = require('./harness.cjs')(undefined, 3);
H.errors.forEach(e => console.error('LOAD ERROR', e));
let bad = H.errors.length;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) bad++;
};
H.run(`store.set('mode', 'free'); mode = 'free'; worldKey = 'lookout'; if (!E.world || E.world.key !== 'lookout') E.loadWorld('lookout');
const DT = 1 / 60;
let said = null;
SW.talk.show = (pages, done) => { said.push({ text: pages[0].text, n: pages.length, agl: Math.round(S.agl / 0.3048), ...SW.ferry.field(S.pos.x, S.pos.z), speed: simSpeed, ferry: SW.ferry.on() }); done(); };
// Fly toward a spot of the field, as a pilot would
function toward(u, v) {
  const down = SW.ferry.approach(), lz = E.world.lz, at = SW.ferry.field(S.pos.x, S.pos.z);
  const side = (E.world.places.redHouse.x - lz.x) * -down.z + (E.world.places.redHouse.z - lz.z) * down.x < 0 ? -1 : 1;
  const x = lz.x + down.x * u - down.z * v * side, z = lz.z + down.z * u + down.x * v * side;
  axes();
  const want = Math.atan2(x - S.pos.x, S.pos.z - z) - Math.atan2(S.vdir.x, -S.vdir.z), bank = Math.atan2(-_r.y, _u.y);
  const to = clamp(Math.atan2(Math.sin(want), Math.cos(want)), -0.45, 0.45);
  input.roll = clamp((to + (to - bank)) / GL.bankMax, -1, 1);
}
function flight(set) {
  SW.career.leave();
  set();
  const f = SW.career.begin();
  applyGlider(f.glider);
  store.set('windLevel', '1');
  resetRun();
  state = 'ready';
  wind.t = 0;
  wind.level = 0;
  gamePace = 1;
  E.liftAt = () => 0;
  said = [];
  const readOwn = readInput;
  readInput = () => { input.pitch = SW.launchStance.need(); input.roll = clamp(-S.lB / 6, -1, 1); };
  for (let n = 0; n < 180; n++) flyStep(DT, 0);
  SW.flightTalk.step();
  startLaunch();
  while (state === 'launch') flyStep(DT, 0);
  readInput = readOwn;
  let released = null, leg = 0, secs = 0;
  for (; secs < 600 && state === 'flying'; secs += DT) {
    if (!f.upright && S.upright && secs > 1 && !SW.ferry.released()) goProne();
    if (SW.ferry.released()) {
      released = released || { agl: S.agl / 0.3048, ...SW.ferry.field(S.pos.x, S.pos.z), kind: SW.ferry.kind() };
      // The pilot's part: downwind, base and final from the red house; straight in from final
      if (released.kind === 'roof') {
        const at = SW.ferry.field(S.pos.x, S.pos.z);
        if (leg === 0 && at.u < -130) leg = 1;
        if (leg === 1 && at.v < 25) leg = 2;
        if (leg === 0) toward(-190, 80);
        else if (leg === 1) toward(-190, 0);
        else toward(at.u + 50, 0);
        if (leg < 2 && S.agl < 30) leg = 2;
      } else toward(SW.ferry.field(S.pos.x, S.pos.z).u + 50, 0);
      readInput = () => {};
      if (S.agl < 14 && !S.upright) launchTap();
      input.pitch = S.agl < 2.2 ? -1 : 0;
    }
    flyStep(DT, 0);
    SW.flightTalk.step();
  }
  readInput = readOwn;
  const end = SW.ferry.field(S.pos.x, S.pos.z);
  return { wing: GL.key, upright: f.upright, state, cards: said, released, end, secs: Math.round(secs), tour: SW.career.look().seen };
}
// A new career on its first mountain morning, and on from there
const start = () => { SW.career.dev.jump('h2'); SW.career.readCard('h2'); SW.career.readCard('mountain'); SW.talkWords.startTour(); };
const at = more => () => { const s = SW.career.progress(); more(s); store.set('career', JSON.stringify(s)); SW.fullDay.forgetCareer(); };
`);
const fly = code => H.run(`flight(${code})`);
const flights = [
  ['flight 1, Alpha upright', 'start', 'shown', 4],
  ['flight 2, Alpha prone', `at(s => Object.assign(s, { upright: true, flights: 1, day: s.day + 1, done: { straight: 1 } }))`, 'sit', 1],
  [
    'flight 3, Falcon prone',
    `at(s => Object.assign(s, { step: 3, upright: false, flights: 2, day: s.day + 1, done: { straight: 1, bar: 1 } }))`,
    'roof',
    3
  ],
  [
    'flight 4, Falcon prone',
    `at(s => Object.assign(s, { upright: true, flights: 3, day: s.day + 1, done: { straight: 1, bar: 1, falcon: 1 } }))`,
    'roof',
    1
  ]
];
for (const [name, set, kind, cards] of flights) {
  const r = fly(set);
  if (process.argv.includes('-v')) console.log(name, JSON.stringify({ ...r, tour: Object.keys(r.tour) }, null, 1));
  const rel = r.released || {};
  check(rel.kind === kind, `${name}: ${kind} (${rel.kind})`);
  check(r.cards.length === cards && r.cards.every(c => c.n === 1), `${name}: ${cards} cards in the air (${r.cards.length})`);
  check(r.state === 'landed', `${name}: down in one piece (${r.state}, ${r.secs} s, ${Math.round(r.end.u)}/${Math.round(r.end.v)} m)`);
  if (kind === 'roof')
    check(
      rel.agl > 250 && Math.abs(rel.v - 259) < 80,
      `${name}: the bar back at the red house (${Math.round(rel.agl)} ft, ${Math.round(rel.v)} m out)`
    );
  else
    check(
      rel.agl > 40 && rel.agl < 110 && Math.abs(rel.v) < 20,
      `${name}: the bar back on final (${Math.round(rel.agl)} ft, ${Math.round(rel.v)} m off line)`
    );
}
// The guided flights go on to the tenth: nothing he has said comes up again
const heard = H.run('said.map(c => c.text)'),
  all = [];
let flown = null;
for (let n = 4; n < 10; n++) {
  flown = fly(`at(s => Object.assign(s, { flights: ${n}, solo: false, day: s.day + 1 }))`);
  all.push(...flown.cards.map(c => c.text));
}
check(flown.released && flown.released.kind === 'roof', 'the tenth flight is still flown to the red house');
const twice = [...heard, ...all].filter((t, i, a) => a.indexOf(t) !== i);
check(!twice.length && all.length === 0, `flights 5 to 10: no cards in the air, none twice (${all.length}, ${twice.length})`);
const words =
  H.run(`(() => { S.hitTree = false; const a = SW.talkWords.afterFlight('crashed', 'crash', false), b = SW.talkWords.afterFlight('crashed', 'crash', false),
  c = SW.talkWords.afterFlight('landed', 'perfect', false); return [a.length, b.length, c.length]; })()`);
check(words.join() === '1,0,0', `a rough landing is talked about once, a good one not at all (${words})`);
process.exit(bad ? 1 : 0);
