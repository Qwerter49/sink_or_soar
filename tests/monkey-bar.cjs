// The monkey bar position (src/sim/monkey-bar.js), over Lookout in still air (npm run monkey-bar):
//   the bar: flat rolls both ways, a pull-in and a push-out that last about a second, and prone again after
//   where it is offered: free flight and freestyle, in career mode only once Joe has told you
//   the points: more the longer and the closer, gone in a crash
//   the pose: the hands on the uprights, the feet on the bar, on every glider
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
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
  for (const [k, sign] of [
    ['KeyS', 1],
    ['KeyW', -1]
  ]) {
    // prettier-ignore
    let away = 0,
      end = 0;
    fly(6, k, t => {
      if (input.pitch * sign > 0.05) away += dt;
      end = Math.abs(input.pitch);
    });
    check(`${key}: ${k === 'KeyS' ? 'in' : 'out'} for about a second`, away > 0.6 && away < 1.7 && end < 0.02, { away, end });
    fly(2);
  }
  check(`${key}: it flew on`, SW.monkey.on() && !S.stalled && S.v > V_STALL, [S.v, V_STALL]);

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

/* Points */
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
