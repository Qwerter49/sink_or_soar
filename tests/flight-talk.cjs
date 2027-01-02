// The first mountain flights: who flies, where the bar is handed back, how fast it goes, Dusty's small cards on the way, which stop nothing, and the
// marks of the landing pattern (src/sim/school-ferry.js, src/ui/flight-talk.js, src/ui/approach-marks.js). Each flight is flown from the ramp through the game's own frame step, the pilot's part by a simple hand.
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
let paused = 0;
SW.talk.show = () => paused++;
const words = SW.talkWords.flight;
SW.talkWords.flight = id => {
  const card = words(id);
  said.push({ id, text: card.text, agl: Math.round(S.agl / 0.3048), ...SW.ferry.field(S.pos.x, S.pos.z), speed: +SW.autopilot.pace().toFixed(1), ferry: SW.ferry.on() });
  return card;
};
// Fly toward a spot of the field, as a pilot would
function toward(u, v) {
  const { x, y: z } = SW.ferry.spot(u, v);
  axes();
  const want = Math.atan2(x - S.pos.x, S.pos.z - z) - Math.atan2(S.vdir.x, -S.vdir.z), bank = Math.atan2(-_r.y, _u.y);
  const to = clamp(Math.atan2(Math.sin(want), Math.cos(want)), -0.45, 0.45);
  input.roll = clamp((to + (to - bank)) / GL.bankMax, -1, 1);
}
function flight(set, wx = 0) {
  SW.career.leave();
  set();
  const f = SW.career.begin();
  applyGlider(f.glider);
  store.set('windLevel', '1');
  resetRun();
  state = 'ready';
  wind.t = 0;
  wind.level = wx;
  gamePace = 1;
  E.liftAt = () => 0;
  said = [];
  paused = 0;
  const readOwn = readInput;
  readInput = () => { input.pitch = SW.launchStance.need(); input.roll = clamp(-S.lB / 6, -1, 1); };
  for (let n = 0; n < 180; n++) flyStep(DT, 0);
  SW.flightTalk.step();
  startLaunch();
  while (state === 'launch') flyStep(DT, 0);
  readInput = readOwn;
  let released = null, leg = 0, secs = 0, bar = 0, fastest = 0, slowest = 99, final = 0, own = 0, tail = 0, marked = 0;
  const legs = [];
  for (; secs < 600 && state === 'flying'; secs += DT) {
    if (!f.upright && S.upright && secs > 1 && !SW.ferry.released()) goProne();
    if (SW.ferry.on() && !bar) bar = S.airT;
    // Over the landing field: from the start of downwind to the final's end, and the width of the pattern
    const here = SW.ferry.field(S.pos.x, S.pos.z);
    if (Math.abs(here.v) < 100 && Math.abs(here.u) < 200) fastest = Math.max(fastest, SW.autopilot.pace());
    // his downwind leg runs at 2x, base and final at 1x; once the pilot has the bar it is 1x
    const on = SW.approachMarks.leg();
    if (SW.ferry.released()) own = Math.max(own, SW.autopilot.pace());
    else if (on === 0 && S.agl > 60) slowest = Math.min(slowest, SW.autopilot.pace());
    if (on === 2) final = Math.max(final, SW.autopilot.pace());
    const mark = SW.approachMarks.leg();
    if (mark >= 0 && legs[legs.length - 1] !== mark) legs.push(mark);
    if (S.agl < 15) { const w = wind.mean(S.pos.y, {}); tail = w.x * S.vdir.x + w.z * S.vdir.z; }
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
    SW.flightTalk.step(DT);
    SW.approachMarks.frame();
    if (state === 'flying') marked = scene.children.filter(o => o.material && o.material.color && o.material.color.getHex() === new THREE.Color(0xff9a00).convertSRGBToLinear().getHex()).length;
  }
  SW.approachMarks.frame();
  readInput = readOwn;
  const end = SW.ferry.field(S.pos.x, S.pos.z);
  return { wing: GL.key, upright: f.upright, state, cards: said, released, end, secs: Math.round(secs), paused, bar, fastest, slowest, final, own, legs, tail, marked, left: SW.approachMarks.leg(), tour: SW.career.look().seen };
}
// A new career on its first mountain morning, and on from there
const start = () => { SW.career.dev.jump('h2'); SW.career.readCard('h2'); SW.career.readCard('mountain'); SW.talkWords.startTour(); };
const at = more => () => { const s = SW.career.progress(); more(s); store.set('career', JSON.stringify(s)); SW.fullDay.forgetCareer(); };
`);
const fly = (code, wx) => H.run(`flight(${code}, ${wx || 0})`);
const flights = [
  ['flight 1, Alpha upright', 'start', 'shown', 'launch,mine,downwind,base,final,land'],
  [
    'flight 2, Alpha prone',
    `at(s => Object.assign(s, { upright: true, flights: 1, day: s.day + 1, done: { straight: 1 } }))`,
    'roof',
    'yours,yourBase,yourFinal'
  ],
  [
    'flight 3, Falcon prone',
    `at(s => Object.assign(s, { step: 3, upright: false, flights: 2, day: s.day + 1, done: { straight: 1, bar: 1 } }))`,
    'roof',
    'box'
  ],
  [
    'flight 4, Falcon prone',
    `at(s => Object.assign(s, { upright: true, flights: 3, day: s.day + 1, done: { straight: 1, bar: 1, falcon: 1 } }))`,
    'roof',
    ''
  ]
];
for (const [name, set, kind, cards] of flights) {
  const r = fly(set);
  if (process.argv.includes('-v')) console.log(name, JSON.stringify({ ...r, tour: Object.keys(r.tour) }, null, 1));
  const rel = r.released || {};
  check(rel.kind === kind, `${name}: ${kind} (${rel.kind})`);
  check(
    r.cards.map(c => c.id).join() === cards && !r.paused,
    `${name}: the cards ${cards || '(none)'}, and none stops the flight (${r.cards.map(c => c.id)})`
  );
  check(r.bar >= 5 && r.bar < 8, `${name}: the launch is the pilot's own (Dusty has the bar after ${r.bar.toFixed(1)} s)`);
  check(
    r.fastest < 2.2 && r.final < 1.2,
    `${name}: no faster than 2x over the landing field, and 1x on final (${r.fastest.toFixed(1)}x, ${r.final.toFixed(1)}x on final)`
  );
  check(
    r.legs.join() === '0,1,2' && r.marked === 1 && r.left === -1,
    `${name}: downwind, base and final are marked, and gone after landing (${r.legs}, ${r.marked}, ${r.left})`
  );
  check(r.state === 'landed', `${name}: down in one piece (${r.state}, ${r.secs} s, ${Math.round(r.end.u)}/${Math.round(r.end.v)} m)`);
  check(r.own === 1, `${name}: 1x from the moment the pilot has the bar (${r.own}x at most)`);
  if (kind === 'shown')
    check(Math.abs(r.slowest - 2) < 0.2, `${name}: 2x on the downwind leg he flies (${r.slowest.toFixed(1)}x at least)`);
  if (name.includes('Alpha'))
    check(Math.abs(r.end.u) < 30, `${name}: a plain downwind, base and final end at the target (${Math.round(r.end.u)} m past it)`);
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
// With wind: the landing is into it
for (const [name, set] of flights.slice(0, 2)) {
  const r = fly(set, 2);
  check(r.tail < 0, `${name}, in wind: lands into it (${r.tail.toFixed(1)} m/s from behind)`);
}
process.exit(bad ? 1 : 0);
