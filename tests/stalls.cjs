// Stalls and twitchy gliders, over Lookout in still air (npm run stalls):
//   a stall in a hard turn, then the bar let go: the wing levels, the nose drops, it flies again, and the follow camera stays calm
//   a flat spin ends by itself once the turn is let go, and at once with the bar pulled in
//   a rocking glider settles with a small push out (src/sim/settle.js), and nothing else sets that off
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
const HZ = 60,
  dt = 1 / HZ;

function start(key, speed = 1) {
  applyGlider(key);
  resetRun();
  startAirborne('l2000');
  if (SW.tow && SW.tow.on) SW.tow.release();
  S.pos.y += 2000;
  simSpeed = speed;
  camMode = 'chase';
  Object.assign(keys, { KeyW: false, KeyS: false, KeyA: false, KeyD: false });
}
const bankNow = () => Math.atan2(-_r.y, _u.y) / DEG,
  noseNow = () => Math.asin(_f.y) / DEG;
// Flies s seconds with bar(t) = [pull in, roll right], and calls each(t) after every step.
function fly(s, bar, each = () => {}) {
  for (let i = 0; i < s * HZ; i++) {
    const [pitch, roll] = bar(i * dt);
    Object.assign(input, { pitch, roll, kb: false });
    flightStep();
    each(i * dt);
  }
}
function flightStep() {
  wind.t += dt;
  E.update(dt, 0);
  step(dt);
  axes();
}

/* 1. Stalled in a hard turn, then let go. */
for (const key of ['falcon', 'sport', 'rx']) {
  const worst = { stall: 0, level: 0, lost: 0, camera: 0 };
  let stalls = 0;
  for (const speed of [1, 2])
    for (const dive of [0, 2])
      for (const lead of [0, 1])
        for (const push of [-0.5, -1])
          for (const hold of [1.5, 3, 5, 6, 7, 8]) {
            start(key, speed);
            fly(3, () => [0, 0]);
            fly(dive, () => [1, 0]);
            fly(lead, () => [0, 1]);
            snapCamera();
            fly(hold, () => [push, 1], () => updateCamera(dt)); // prettier-ignore
            if (!S.stalled && !S.spin) continue;
            stalls++;
            const from = S.pos.y,
              view = new THREE.Vector3(),
              was = new THREE.Vector3();
            let level = 99;
            camera.getWorldDirection(was);
            fly(
              12,
              () => [0, 0],
              t => {
                updateCamera(dt);
                camera.getWorldDirection(view);
                worst.camera = Math.max(worst.camera, view.angleTo(was) / dt / DEG);
                was.copy(view);
                if (S.stalled) worst.stall = Math.max(worst.stall, t);
                if (S.stalled || Math.abs(bankNow()) > 10 || Math.abs(noseNow()) > 35) level = 99;
                else if (level === 99) {
                  level = t;
                  worst.lost = Math.max(worst.lost, from - S.pos.y);
                }
              }
            );
            worst.level = Math.max(worst.level, level);
          }
  const say = Object.entries(worst).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '); // prettier-ignore
  check(`${key}: ${stalls} stalls in a hard turn, let go (worst: ${say})`, stalls > 3, stalls);
  check(`${key}: stalled for at most ${key === 'falcon' ? 2.5 : 4} s more`, worst.stall < (key === 'falcon' ? 2.5 : 4), worst);
  check(`${key}: level again within ${key === 'falcon' ? 4 : 6} s, less than 60 m lower`, worst.level < (key === 'falcon' ? 4 : 6) && worst.lost < 60, worst); // prettier-ignore
  check(`${key}: the follow camera turns slower than 90 degrees a second`, worst.camera < 90, worst);
}

/* 2. Flat spin on the Sport 3. */
function spin(bar) {
  start('sport');
  fly(3, () => [0, 0]);
  fly(6, () => [-1, 1]);
  const spun = !!S.spin;
  let out = 99,
    jump = 0;
  const was = S.q.clone();
  fly(8, bar, t => {
    jump = Math.max(jump, was.angleTo(S.q) / DEG);
    was.copy(S.q);
    if (!S.spin && out === 99) out = t;
  });
  return { spun, out, jump };
}
const kept = spin(() => [-1, 1]),
  pulled = spin(() => [0.6, 0]),
  letGo = spin(() => [0, 0]);
check('the turn held and the bar out keep the Sport 3 in a flat spin', kept.spun && kept.out === 99, kept);
check('pulling in ends it within 1.6 s', pulled.spun && pulled.out < 1.6, pulled);
check('letting go ends it within 3 s', letGo.spun && letGo.out < 3, letGo);
check('the wing never jumps: under 7 degrees a step', Math.max(kept.jump, pulled.jump, letGo.jump) < 7, [kept, pulled, letGo]);

/* 3. Settling. */
const rocking = t => Math.sin(t * 4.5) * 0.9;
for (const key of ['falcon', 'sport', 'rx']) {
  start(key);
  fly(8.5, () => [0, 0]);
  fly(5, t => [0.5, rocking(t)]);
  const fast = S.v;
  let stalled = false,
    tilt = 0;
  fly(8, () => [-0.3, 0], t => {
    stalled = stalled || S.stalled;
    if (t > 2.5) tilt = Math.max(tilt, Math.abs(bankNow()));
  }); // prettier-ignore
  check(`${key}: rocking, a small push out levels it`, SW.settle.on() && !stalled && tilt < 2, { on: SW.settle.on(), stalled, tilt });
  check(`${key}: ...and slows it down, above the stall`, S.v < fast - 3 && S.v > V_STALL * 1.05, [fast, S.v]);
  fly(3, () => [-0.2, 1]);
  const mushy = Math.abs(bankNow());
  check(`${key}: ...full roll then banks it no more than 25 degrees`, SW.settle.on() && mushy > 10 && mushy < 25, mushy);
  fly(5, () => [0.25, 1]);
  check(`${key}: pulling in a little gives the turn back`, !SW.settle.on() && Math.abs(bankNow()) > 45, bankNow());

  start(key);
  fly(8.5, () => [0, 0]);
  fly(5, t => [0.25 + 0.75 * Math.sign(Math.sin(t * 5)), 0]);
  fly(1, () => [-0.3, 0]);
  check(`${key}: so does one that rocks up and down`, SW.settle.on(), SW.settle.on());
  fly(4, () => [0, 0]);
  check(`${key}: the bar let go: it goes back to trim by itself`, !SW.settle.on(), SW.settle.on());

  const never = {
    'a thermal turn': () => [-0.2, 0.45],
    'slow S-turns': t => [-0.2, Math.sin(t * 0.6) > 0 ? 0.5 : -0.5],
    'dives and pull-ups': t => (t % 8 < 3 ? [0.7, 0] : [-0.25, 0]),
    'linked wingovers': t => (t < 5 ? [1, 0] : [-0.65, Math.floor((t - 5) / 3.2) % 2 ? -1 : 1])
  };
  for (const [what, bar] of Object.entries(never)) {
    start(key);
    fly(8.5, () => [0, 0]);
    let on = 0;
    fly(25, bar, () => (on += SW.settle.on() ? 1 : 0));
    check(`${key}: ${what}: never settled`, !on, on);
  }
}
// On the keys: A and D in turn, then a tap on W
start('falcon');
fly(8.5, () => [0, 0]);
for (let i = 0; i < 6.8 * HZ; i++) {
  const t = i * dt,
    rock = t < 6;
  Object.assign(keys, { KeyD: rock && t % 1.4 < 0.7, KeyA: rock && t % 1.4 >= 0.7, KeyW: !rock, KeyS: t < 5 && t % 1 < 0.5 });
  readInput(dt);
  flightStep();
}
check('on the keys a tap on W settles it too', SW.settle.on(), [input.pitch, bankNow()]);

console.log(bad ? `\n${bad} failed` : '\nall passed');
process.exit(bad ? 1 : 0);
