/* The training hills' lessons on TILT, flown by a new pilot with a phone in hand: sees everything a quarter of a second late, moves the phone at a hand's
   speed, turns it partly like a wheel and partly over its long side, starts balancing the moment the launch asks for it, and does not find level again
   to the degree. Guards src/sim/launch-stance.js (settling) and src/input/devices.js (tiltTip, HILLS_REST).
   Run: npm run tilt-lessons (one lesson: node tests/tilt-lessons.cjs 4). Needs three (npm install).
   What it can't show: how it feels on a real phone. */
'use strict';
const { spawnSync } = require('child_process');
const { open } = require('./page.cjs');

const LESSONS = [1, 2, 3, 4, 5];
if (!process.argv[2]) {
  let failed = 0;
  for (const n of LESSONS) failed += spawnSync(process.execPath, [__filename, String(n)], { stdio: 'inherit' }).status ? 1 : 0;
  console.log(failed ? `\n${failed} lessons FAILED on tilt` : '\nAll lessons flown on tilt passed');
  process.exit(failed ? 1 : 0);
}
const N = +process.argv[2] - 1;

/* back: how far the phone leans back, deg from flat. off: deg from the level it had at the launch to where the hands come to rest in the air */
const pilot = (back, off) => `
var HAND = { roll: 0, tip: 0, seen: [], t: 0, hold: 0, was: '', flared: false };
function phoneAt(roll, tip) {
  const a = 0.6 * roll * DEG, th = (${back} - tip) * DEG;
  let x = -Math.sin(a) * Math.sin(th), y = Math.cos(a) * Math.sin(th), z = Math.cos(th);
  [x, z] = [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];
  window.dispatchEvent({ type: 'deviceorientation', beta: Math.asin(clamp(y, -1, 1)) / DEG, gamma: Math.atan2(-x, z) / DEG });
}
function fly(dt) {
  const H = HAND, st = E.world.start, l = SW.lessons.LESSONS[SW.lessons.current()], standing = state === 'ready' || state === 'launch',
    now = { t: (H.t += dt), nose: 0, wing: 0, want: 0, bank: 0, cue: '' };
  if (standing) {
    if (!SW.launchStance.cue().includes('STILL')) Object.assign(now, { nose: S.lA, wing: S.lB });
  } else if (state === 'flying') {
    axes();
    const angle = (x, z) => Math.atan2(st.dx * z - st.dz * x, st.dx * x + st.dz * z) / DEG,
      way = angle(S.vel.x, S.vel.z), low = S.pos.y - E.groundAt(S.pos.x, S.pos.z) - SW.hillFlight.WHEELS < 1;
    now.bank = Math.atan2(-_r.y, _u.y) / DEG;
    now.cue = SW.lessons.cue();
    if (l.hill === 'big' && !low && S.airT > (l.wait || 0)) {
      const b = SW.lessons.aim();
      now.want = clamp((angle(b.x - S.pos.x, b.z - S.pos.z) - way) * 1.2 - ((way - (H.way ?? way)) / dt) * 0.9, -30, 30);
    }
    H.way = way;
  }
  H.seen.push(now);
  while (H.seen.length > 1 && H.seen[1].t <= H.t - 0.25) H.seen.shift();
  const saw = H.seen[0], to = (v, goal, rate) => v + clamp(goal - v, -rate * dt, rate * dt);
  if (standing !== H.was) Object.assign(H, { was: standing, hold: 0, flared: false, way: undefined });
  if (standing) H.hold = clamp(H.hold + clamp(saw.nose * 2, -12, 12) * dt, -5, 20);
  if (l.feet && saw.cue === 'PUSH NOW') H.flared = true;
  const pull = l.speed && S.airT > 0.5 && S.airT < 5 ? 13 : 0;
  H.roll = to(H.roll, standing ? clamp(-saw.wing * 3, -25, 25) : clamp(saw.want + 0.8 * (saw.want - saw.bank), -50, 50), 120);
  H.tip = to(H.tip, standing ? H.hold : H.flared ? -25 : pull + ${off}, H.flared ? 120 : 60);
  phoneAt(H.roll, H.tip);
}
{ const read = readInput; readInput = dt => (fly(dt), read(dt)); }`;

(async () => {
  let failed = 0;
  const P = open({ saved: { world: 'hills', mode: 'free', flights: 3, lessons: '9', steer: 'tilt' } });
  const hear = async () => {
    for (let i = 0; i < 60 && P.run('SW.careerUi.open()'); i++) {
      P.run(`$('ccBtns').lastElementChild.click()`);
      await P.wait(0.1);
    }
  };
  await P.wait(0.5);
  P.run('var READ = readInput');
  let first = true;
  for (const [back, off, words] of [
    [45, 0, 'phone at 45 degrees'],
    [45, -4, 'and 4 degrees too far back after the run'],
    [65, 0, 'phone nearly upright']
  ]) {
    P.run('readInput = READ');
    P.run(pilot(back, off));
    if (first) {
      P.run(`SW.lessons.start(${N})`);
      await P.wait(20, "state === 'ready'");
    } else {
      P.run(`SW.lessons.set(${N})`);
      await P.click('#btnAgain');
    }
    first = false;
    await hear();
    await P.wait(4);
    P.run('startLaunch()');
    await P.wait(60, '!result.hidden');
    const title = P.run("$('resTitle').textContent"),
      ok = title === 'Passed' && P.run("steering.by() === 'tilt'");
    if (!ok) failed++;
    console.log(`${ok ? 'ok   ' : 'FAIL '}lesson ${N + 1}, ${words}${ok ? '' : ` (${title}, ${P.run('S.landKind')})`}`);
    await hear();
  }
  if (P.errors.length) console.log(P.errors, ++failed);
  process.exit(failed ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
