// The monkey bar position (src/sim/monkey-bar.js), over Lookout in still air (npm run monkey-bar):
//   the bar: flat rolls both ways, a pull-in that lasts about three seconds and a push-out about twice that, and prone again after
//   the stall: pushed out from trim, and climbing out of a dive; it flies again by itself, still on the bar
//   the air: more sink, and wind that throws the wing about, only while on the bar
//   where it is offered: free flight and freestyle, in career mode only once Joe has told you
//   the points: more the longer and the closer, gone in a crash
//   the pose: the hands on the uprights, the feet on the bar, on every glider
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
if (H.errors.length) {
  H.errors.forEach(e => console.error('LOAD ERROR', e));
  process.exit(1);
}
let bad = 0,
  stalled = false;
const check = (what, ok, got) => {
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
  if (!ok) bad++;
};
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); E.liftAt = () => 0;`);
const dt = 1 / 60,
  bankNow = () => Math.atan2(-_r.y, _u.y) / DEG;
const press = held => ['KeyW', 'KeyS', 'KeyA', 'KeyD'].forEach(k => (keys[k] = held === k));
// s seconds with one key held, as the main loop does it: the hands, the flight, the points, the pose
function fly(s, key, each = () => {}) {
  press(key);
  for (let i = 0; i < s * 60; i++) {
    flyStep(dt, 0);
    changePose(!S.upright, dt);
    glider.position.copy(S.pos);
    glider.quaternion.copy(S.q);
    poseOwnPilot(dt, 0);
    axes();
    each(i * dt);
  }
  press();
}
function start(key, kind = 'free') {
  mode = kind;
  applyGlider(key);
  resetRun();
  startAirborne('l2000');
  if (SW.tow && SW.tow.on) SW.tow.release();
  S.pos.y += 1500;
  S.upright = false;
  S.pose = 1;
  S.airT = 20;
  S.ldT = 0;
  SW.setSimSpeed(1);
  fly(2);
}
const most = (s, key, f) => {
  let m = -Infinity;
  fly(s, key, () => (m = Math.max(m, f())));
  return m;
};

for (const key of ['falcon', 'sport', 'rx', 'gecko'].filter(k => GLIDERS[k])) {
  start(key);
  const prone = most(4, 'KeyD', bankNow);
  start(key);
  SW.monkey.toggle();
  fly(3);
  check(`${key}: on the bar`, SW.monkey.on() && S.barK === 1, [SW.monkey.on(), S.barK, S.pose]);
  const right = most(4, 'KeyD', bankNow);
  fly(3);
  const left = most(4, 'KeyA', () => -bankNow());
  check(`${key}: flat rolls, both ways`, [right, left].every(b => b > 8 && b < 27) && prone > right * 1.5, { right, left, prone });
  fly(3);
  for (const [k, sign, s] of [
    ['KeyS', 1, 3],
    ['KeyW', -1, 6]
  ]) {
    const bar = [];
    fly(s + 3, k, () => bar.push(input.pitch * sign));
    const far = Math.max(...bar),
      away = bar.filter(b => b > far / 2).length * dt, // (s it is more than halfway to its farthest)
      end = Math.abs(bar[bar.length - 1]);
    check(`${key}: ${k === 'KeyS' ? 'in' : 'out'} for about ${s} s`, far > 0.3 && away > s - 1 && away < s + 0.5 && end < 0.02, {
      far,
      away,
      end
    });
    fly(8);
  }
  check(`${key}: it flew on`, SW.monkey.on() && !S.stalled && S.v > V_STALL, [S.v, V_STALL]);

  // Stalls: from trim, and out of a dive. up: the most the nose is over the horizon, deg
  for (const dive of [0, 3]) {
    start(key);
    SW.monkey.toggle();
    fly(3);
    fly(dive, 'KeyS');
    const fast = S.v,
      up = most(5, 'KeyW', () => (S.stalled && (stalled = true), Math.asin(_f.y) / DEG));
    fly(5);
    const got = { stalled, fast, up, on: SW.monkey.on(), still: S.stalled, v: S.v, spin: S.spin };
    check(`${key}: pushed out ${dive ? 'of a dive' : 'from trim'} it stalls`, stalled && (!dive || key === 'falcon' || up > 10), got);
    check('...and flies again, still on the bar', SW.monkey.on() && !S.stalled && !S.spin && S.v > V_STALL, got);
    stalled = false;
  }
  start(key);
  SW.monkey.toggle();
  fly(3);

  // The pose, on the drawn figure
  const B = SW.pilotPose.BODY;
  handAt(1, 1, new V3());
  for (const sd of [-1, 1]) {
    const foot = new V3(),
      hand = new V3(),
      sh = new V3(),
      bar = new V3();
    legJoints(PILOT, legOf(sd), sd);
    figurePlace(foot).add(_F).applyQuaternion(body.quaternion).add(body.position);
    handAt(sd, 1, bar);
    handAt(sd, handsProne(sd), hand);
    shoulderJoint(body, sd, sh);
    check(`${key}: foot on the bar`, foot.distanceTo(bar) < 0.13, [foot.distanceTo(bar), foot, bar]);
    check(`${key}: arm reaches`, sh.distanceTo(hand) < B.upper + B.fore + B.palm + 0.05 && PILOT.lower < 0.02, [
      sh.distanceTo(hand),
      PILOT.lower
    ]);
  }
  check(
    `${key}: hands on the uprights`,
    PILOT.hands.every(h => h > 0.99),
    PILOT.hands
  );
  SW.monkey.toggle();
  fly(3);
  check(`${key}: prone again`, !SW.monkey.on() && S.pose === 1 && S.barK === 0, [S.pose, S.barK]);
  check(`${key}: the whole bar again`, most(4, 'KeyD', bankNow) > prone * 0.85);
}

/* The air. What 20 s hands off are like: sink in m/s, and how far the wing rocks, deg (rms) */
function handsOff(key, level, on) {
  start(key);
  wind.level = level;
  if (on) SW.monkey.toggle();
  fly(4);
  const y = S.pos.y;
  let sum = 0,
    n = 0;
  fly(20, '', () => {
    sum += bankNow() ** 2;
    n++;
  });
  const out = { sink: (y - S.pos.y) / 20, rocks: Math.sqrt(sum / n), on: SW.monkey.on() };
  wind.level = 0;
  return out;
}
// How far the nose goes down in a second and a half of pulling in, deg
function pull(key, on) {
  start(key);
  if (on) SW.monkey.toggle();
  fly(4);
  const nose = () => Math.asin(_f.y) / DEG,
    from = nose();
  return most(1.5, 'KeyS', () => from - nose());
}
for (const key of ['falcon', 'rx']) {
  const [prone, calm, medium, strong] = [handsOff(key, 0, false), handsOff(key, 0, true), handsOff(key, 2, true), handsOff(key, 4, true)],
    windy = handsOff(key, 4, false);
  check(`${key}: it sinks much faster`, calm.sink > prone.sink * 1.6 && calm.sink < prone.sink * 3, [calm, prone]);
  check(`${key}: calm air is still smooth`, calm.rocks < 0.5, calm);
  check(`${key}: wind rocks it, a strong one more`, medium.rocks > 2.5 && strong.rocks > 6 && strong.rocks > medium.rocks, [
    medium,
    strong
  ]);
  check(`${key}: and only it`, windy.rocks < 2, windy);
  check(`${key}: still flying after 24 s of strong wind`, strong.on, strong);
  const [few, all] = [pull(key, true), pull(key, false)];
  check(`${key}: a pull-in does something`, few > 8 && few < all, [few, all]);
}

/* Points */
// How the pilot moves up there, in rough air: the hands and feet keep hold, the arms and legs their length, and nothing jumps
{
  const at = new THREE.Vector3(),
    was = new THREE.Vector3(),
    hand = new THREE.Vector3(),
    { BODY, HANDS } = SW.pilotPose,
    arm = BODY.upper + BODY.fore + BODY.palm + HANDS.give;
  for (const key of ['falcon', 'rx', 'gecko'].filter(k => GLIDERS[k])) {
    start(key);
    S.pos.y += 1500;
    wind.speed = 14;
    let reach = 0,
      slip = 0,
      jump = 0,
      steps = 0,
      free = 0;
    const range = { x: [9, -9], z: [9, -9] };
    const look = () => {
      at.copy(body.position);
      if (steps++) jump = Math.max(jump, at.distanceTo(was) * 60);
      was.copy(at);
      if (S.barK < 1) return;
      for (const sd of [-1, 1]) reach = Math.max(reach, shoulderJoint(body, sd, at).distanceTo(handAt(sd, 0, hand)));
      const { ride, feet } = PILOT;
      free = Math.max(free, Math.abs(ride.free));
      feet.forEach((f, i) => {
        if (ride.free * (i ? -1 : 1) > 0) return;
        at.copy(ON_BAR[i].foot).add(figurePlace(hand)).applyQuaternion(body.quaternion).add(body.position);
        slip = Math.max(slip, at.distanceTo(hand.set(f.x, f.y, -f.f)));
      });
      for (const k of ['x', 'z']) range[k] = [Math.min(range[k][0], body.position[k]), Math.max(range[k][1], body.position[k])];
    };
    SW.monkey.toggle();
    fly(3, null, look);
    for (const k of ['KeyD', 'KeyA', 'KeyS', 'KeyW', 'KeyD']) if (SW.monkey.on()) fly(2.2, k, look);
    check(`${key}: the hands reach the uprights`, reach < arm + 0.01, reach);
    check(`${key}: the feet stay on the bar`, slip < 0.03, slip);
    check(`${key}: the body moves, to the sides and ahead`, range.x[1] - range.x[0] > 0.3 && range.z[1] - range.z[0] > 0.25, range);
    check(`${key}: a held turn frees a foot`, free === 1, free);
    if (SW.monkey.on()) SW.monkey.toggle();
    fly(4, null, look);
    check(`${key}: the body never jumps`, jump < 4, jump);
    wind.speed = 0;
  }
}

const near = SW.monkey.rate(5, 2),
  far = SW.monkey.rate(5, 200);
check('close pays more', near > 3 * far, [near, far]);
check('longer pays more', SW.monkey.rate(15, 200) > 1.9 * far);
start('falcon');
SW.monkey.toggle();
fly(8);
const kept = FF.monkey;
check('free flight: points as it is held', kept > 10 && ffParts().some(([n]) => n === 'Monkey bar'), kept);
SW.monkey.toggle();
fly(1);
check('kept once you are off it', FF.monkey === kept && SW.monkey.sum().count === 1, [FF.monkey, kept]);
fly(2);
SW.monkey.toggle();
fly(6);
check('the second one adds', FF.monkey > kept);
SW.monkey.fell();
check('a crash takes only that one', Math.abs(FF.monkey - kept) < 1e-6, [FF.monkey, kept]);
start('falcon', 'trick');
SW.monkey.toggle();
fly(8);
check('freestyle: into the combo', score.combo > 200, score.combo);
SW.setSimSpeed(5);
fly(0.1);
check('off at 5x', !SW.monkey.on());

/* The controller: a tap on Y, and holding it is still 10x */
const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
navigator.getGamepads = () => [{ connected: true, mapping: 'standard', id: 'test', axes: [0, 0, 0, 0], buttons }];
const holdY = frames => {
  buttons[3] = { pressed: true, value: 1 };
  for (let i = 0; i < frames; i++) padTick();
  const fast = simSpeed;
  buttons[3] = { pressed: false, value: 0 };
  padTick();
  return fast;
};
start('falcon');
$('menu').hidden = true;
holdY(6);
check('Y: up on the bar', SW.monkey.on());
fly(3);
holdY(6);
check('Y again: off it', !SW.monkey.on());
fly(3);
check('Y held: 10x, no monkey bar', holdY(40) === 10 && !SW.monkey.on() && simSpeed === 1, simSpeed);
navigator.getGamepads = () => [];

/* Where */
start('falcon', 'race');
check('not in a race', !SW.monkey.offered());
start('falcon', 'xc');
check('not in cross-country', !SW.monkey.offered());
start('falcon');
const { on, daily, monkey } = SW.career;
Object.assign(SW.career, { on: () => true, daily: () => true, monkey: () => false });
SW.monkey.toggle();
check('career: not before Joe', !SW.monkey.offered() && !SW.monkey.on());
SW.career.monkey = () => true;
SW.monkey.toggle();
check('career: after Joe', SW.monkey.on());
Object.assign(SW.career, { on, daily, monkey });
process.exit(bad ? 1 : 0);
