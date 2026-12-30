// Gliders that break in the air (src/sim/breakup.js), over Lookout in still air (npm run breakup):
//   how strong each glider is; what never breaks (upright stalls, ordinary wingovers) and what does (upside down and slow, far past the bank it bears)
//   the fall, the parachute in time, too late and not owned, and what the flight ends as
'use strict';
const H = require('./harness.cjs')(process.argv[2], 1, true); // (own ids: a new object in the world draws no other chances)
if (H.errors.length) {
  H.errors.forEach(e => console.error('LOAD ERROR', e));
  process.exit(1);
}
let bad = 0;
const check = (what, ok, got) => {
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
  if (!ok) bad++;
};
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); E.liftAt = () => 0;`);
const HZ = 60,
  dt = 1 / HZ,
  B = SW.breakup;

// The sail and the wires that the test flies with
const worn = { sail: null, wires: 'stock' };
const { on: careerOn, sailLeft, hasChute } = SW.career;
function wear(sail, wires = 'stock') {
  Object.assign(worn, { sail, wires });
  SW.career.on = sail === null ? careerOn : () => true;
  SW.career.sailLeft = sail === null ? sailLeft : () => sail;
}
function start(key) {
  SW.career.on = careerOn;
  applyGlider(key);
  resetRun();
  startAirborne('l2000');
  if (SW.tow && SW.tow.on) SW.tow.release();
  S.pos.y += 3000;
  SW.gliderSetup.now.wires = worn.wires;
  wear(worn.sail, worn.wires);
}
// Flies s seconds with bar(t) = [pull in, roll right]. Returns { broke: s until it broke or null, heard: the most creaking before that }.
function fly(s, bar) {
  const r = { broke: null, heard: 0 };
  for (let i = 0; i < s * HZ && r.broke === null; i++) {
    const [pitch, roll] = bar(i * dt);
    Object.assign(input, { pitch, roll, kb: false });
    wind.t += dt;
    E.update(dt, 0);
    step(dt);
    B.fly(dt);
    if (B.on()) r.broke = i * dt;
    else r.heard = Math.max(r.heard, B.strain());
  }
  return r;
}
const airborne = key => (start(key), fly(8.5, () => [0, 0]));
const wingovers =
  (push, roll, side = 3.2) =>
  t =>
    t < 5 ? [1, 0] : [push, Math.floor((t - 5) / side) % 2 ? -roll : roll];

/* 1. The numbers. */
const new_ = ['falcon', 'sport', 'rx'].map(k => B.of(k, 1, 'stock'));
check(`new: Falcon ${new_[0]}, Sport 3 ${new_[1]}, RX ${new_[2]}`, new_[0] > new_[1] && new_[1] > new_[2], new_);
check('the Gecko is the weakest', B.of('gecko', 1, 'stock') < new_[2], B.of('gecko', 1, 'stock'));
const wires = ['thin', 'stock', 'heavy'].map(w => B.of('rx', 1, w)),
  sails = [0, 0.5, 1].map(s => B.of('rx', s, 'stock'));
check(`RX by wires ${wires.join(', ')}`, wires[0] < wires[1] && wires[1] < wires[2], wires);
check(`RX by sail ${sails.join(', ')}: counts for more than the wires`, sails[2] - sails[0] > wires[2] - wires[0], sails);

/* 2. What never breaks. */
for (const key of ['falcon', 'sport', 'gecko', 'rx'])
  for (const sail of [1, 0]) {
    wear(sail);
    let broke = 0;
    for (const push of [-0.5, -1])
      for (const hold of [3, 8]) {
        airborne(key);
        fly(1, () => [1, 0]);
        if (fly(hold, () => [push, 1]).broke !== null) broke++;
        else if (fly(6, () => [0, 0]).broke !== null) broke++;
      }
    if (sail || key === 'falcon') check(`${key}, sail ${sail}: stalled in a hard turn, it holds`, !broke, broke);
  }
for (const [key, sail, push, roll] of [
  ['falcon', 1, -1, 1],
  ['falcon', 0, -1, 1],
  ['sport', 1, -1, 1],
  ['sport', 0.25, -0.65, 0.5],
  ['gecko', 1, -1, 1],
  ['rx', 1, -1, 1],
  ['rx', 0.25, -0.65, 0.5]
]) {
  wear(sail);
  airborne(key);
  const r = fly(60, wingovers(push, roll));
  check(
    `${key}, sail ${sail}: a minute of linked wingovers at ${roll * 100}% roll holds (creaking ${r.heard.toFixed(2)})`,
    r.broke === null,
    r
  );
}

/* 3. What does. */
wear(1);
airborne('rx');
fly(3, () => [1, 0]);
const slowing = t => (axes(), _u.y < 0 && (S.v = Math.max(7, S.v - 0.35)), [-1, 0]), // (a loop always starts with speed enough: here it is taken away on top)
  loop = fly(8, slowing);
check(
  `rx: a loop that loses its speed on top breaks (creaking ${loop.heard.toFixed(2)} before)`,
  loop.broke !== null && loop.heard > 0.3,
  loop
);
function rate(sail, wires, key = 'rx', push = -1, roll = 1) {
  let broke = 0;
  const N = 40;
  for (let i = 0; i < N; i++) {
    wear(sail, wires);
    airborne(key);
    fly(5, () => [1, 0]);
    if (fly(3.4, () => [push, roll]).broke !== null) broke++; // over the top once, at up to 179 degrees
  }
  return broke / N;
}
for (const key of ['sport', 'gecko', 'rx']) check(`${key}, new sail, thin wires: no wingover breaks it`, !rate(1, 'thin', key), key);
const risk = [rate(0.25, 'heavy'), rate(0.25, 'stock'), rate(0, 'stock'), rate(0, 'thin')];
check(`rx, one wingover onto its back: breaks ${risk.map(r => `${Math.round(r * 100)}%`).join(', ')} of the time (used and heavy wires, used, bagged out, and thin wires too)`, risk[0] > 0 && risk[0] <= risk[1] && risk[1] < risk[2] && risk[3] > 0.6, risk); // prettier-ignore

const same = ['gecko', 'rx', 'sport'].map(key => rate(0.25, 'stock', key, -0.65, 0.8));
check(
  `used sail, the same wingover at 80% roll: Gecko ${same[0]}, RX ${same[1]}, Sport 3 ${same[2]}`,
  same[0] > same[1] && same[0] > same[2],
  same
);
check('...and at 40% roll the Gecko holds', !rate(0.25, 'stock', 'gecko', -0.65, 0.4));

/* 4. The fall, with the game's own frame step. */
function breakAt(agl) {
  wear(1);
  airborne('rx');
  SW.setSimSpeed(5);
  S.pos.y = E.groundAt(S.pos.x, S.pos.z) + agl;
  B.snap();
}
// Falls until it is down; throws the parachute after `at` seconds (null: never)
function down(at) {
  const r = { s: 0, fastest: 0, slowest: 99, jump: 0 };
  const was = new THREE.Quaternion().copy(S.q);
  for (; r.s < 200 && state === 'flying'; r.s += dt) {
    if (at !== null && r.s >= at) launchTap();
    flyStep(dt, 0);
    r.fastest = Math.max(r.fastest, -S.vel.y);
    r.slowest = r.s > 12 ? Math.min(r.slowest, -S.vel.y) : 99;
    r.jump = Math.max(r.jump, was.angleTo(S.q) / DEG);
    was.copy(S.q);
  }
  return Object.assign(r, { state, tier: S.crashTier, hurt: youInjured(), cause: crashCause, hit: -S.vel.y });
}
breakAt(400);
check('it goes to 1x and stays there', simSpeed === 1 && (SW.setSimSpeed(10), simSpeed === 1), simSpeed);
const none = down(null);
check(`400 m, no parachute: ${none.s.toFixed(0)} s, down at ${none.hit.toFixed(0)} m/s, hurt and totaled`, none.state === 'crashed' && none.hurt && none.tier === 3 && none.cause === 'breakup', none); // prettier-ignore
check('...and it turns gently: under 4 degrees a step', none.jump < 4, none.jump);
breakAt(400);
const saved = down(2);
check(`400 m, parachute after 2 s: down at ${saved.hit.toFixed(1)} m/s, unhurt, totaled`, saved.state === 'crashed' && !saved.hurt && saved.tier === 3 && saved.hit < 7, saved); // prettier-ignore
check('...it says so', /parachute brought you down/.test(B.words()), B.words());
// Time under the parachute: r.k: the most speed; r.low: the most below 200 ft; r.step: the biggest change from one picture to the next, times over
function rideDown(agl, each = () => {}) {
  const r = { real: 0, k: 0, low: 0, step: 1, early: 0, turn: 0, end: 0 };
  breakAt(agl);
  let was = 1;
  const q = new THREE.Quaternion().copy(S.q);
  for (; r.real < 200 && state === 'flying'; r.real += dt) {
    if (r.real >= 2) launchTap();
    each(r);
    flyStep(dt, 0);
    if (state !== 'flying') break;
    const k = SW.autopilot.pace();
    if (B.open() < 1) r.early = Math.max(r.early, k);
    if (S.agl < 61) r.low = Math.max(r.low, k, simSpeed);
    else r.end = S.agl;
    r.step = Math.max(r.step, k / was, was / k);
    r.turn = Math.max(r.turn, q.angleTo(S.q) / DEG);
    q.copy(S.q);
    was = k;
    r.k = Math.max(r.k, k);
  }
  return Object.assign(r, { state, hurt: youInjured() });
}
const quick = rideDown(1200);
check(`1200 m under the parachute: ${quick.real.toFixed(0)} s of real time, up to ${quick.k.toFixed(1)}x`, quick.k > 19 && quick.real < 35 && !quick.hurt && quick.state === 'crashed', quick); // prettier-ignore
check('...1x until it is open, and from 200 ft down', quick.early === 1 && quick.low === 1, quick);
check('...softly in and out, and it turns as gently as ever', quick.step < 1.17 && quick.turn < 4, quick);
const windy = (() => {
  store.set('windLevel', '3');
  wind.level = 3;
  const r = rideDown(700);
  store.set('windLevel', '0');
  wind.level = 0;
  return r;
})();
check('...also in wind', windy.low === 1 && windy.k > 5, windy);
let asked = 0;
const picked = rideDown(1500, r => {
  if (r.real > 9 && asked === 0) (SW.setSimSpeed(1), (asked = 1));
  if (r.real > 10 && asked === 1) ((asked = simSpeed === 1 ? 2 : 9), SW.setSimSpeed(20));
  if (S.agl < 50) SW.setSimSpeed(5);
});
check('1x picked stays, 20x picked speeds up again, and not below 200 ft', asked === 2 && picked.k > 15 && picked.low === 1, [
  asked,
  picked
]);
const low = rideDown(110);
check('thrown low: no speed-up', low.k === 1, low);
breakAt(400);
fly(0.1, () => [0, 0]);
launchTap();
check('a tap in the first moment does not throw it', B.cue('TAP') !== null, B.cue('TAP'));
breakAt(400);
const late = down(20.4);
check(`thrown too late: down at ${late.hit.toFixed(1)} m/s, hurt`, late.hurt && /too late/.test(B.words()), late);
SW.career.hasChute = () => false;
breakAt(400);
const poor = down(2);
check(
  'in career mode without a parachute of your own a tap does nothing',
  poor.hurt && /no parachute/.test(B.words()) && poor.hit > 15,
  poor
);
SW.career.hasChute = hasChute;
SW.career.on = careerOn;
resetRun();
check('the next flight has a whole glider', !B.on() && !sailLocked && !S.injured, [B.on(), sailLocked]);

console.log(bad ? `\n${bad} failed` : '\nall passed');
process.exit(bad ? 1 : 0);
