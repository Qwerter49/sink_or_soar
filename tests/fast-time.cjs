// Flying at 10x and 20x (src/sim/fast-time.js): a tap or a nudge turns the glider a little, full bar still circles, the normal speed comes back in time
// to save a crash and stays away otherwise, and the chase camera keeps its distance when a picture comes late.
// Run: node tests/fast-time.cjs          the Falcon and the Litespeed RX, both at once
//      node tests/fast-time.cjs rx       one of them, with its numbers
'use strict';
const [glider] = process.argv.slice(2);
if (!glider) {
  const { spawn } = require('child_process');
  for (const g of ['falcon', 'rx'])
    spawn(process.execPath, [__filename, g], { stdio: 'inherit' }).on('exit', code => {
      if (code) process.exitCode = 1;
    });
  return;
}
Date.now = () => 1766600000000;
const H = require('./harness.cjs')(undefined, 3);
H.errors.forEach(e => console.error('LOAD ERROR', e));
let bad = H.errors.length;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${glider} ${what}`);
  if (!ok) bad++;
};
H.run(`store.set('mode', 'free'); mode = 'free'; worldKey = 'lookout'; if (!E.world || E.world.key !== 'lookout') E.loadWorld('lookout');
applyGlider('${glider}'); wind.level = 1; E.cloudTurb = null; // (some of this is flown at cloud height)
const DT = 1 / 60, liftAt = E.liftAt, headingNow = () => Math.atan2(S.vdir.x, -S.vdir.z) / DEG, near = d => d - Math.round(d / 360) * 360;
// In the air at (x, y, z), flying toward (dx, dz), hands off, long after the launch
const inAir = (speed, x, y, z, dx = 0, dz = -1) => {
  resetRun(); placeFlying(new V3(dx, 0, dz), x, y, z); state = 'flying'; S.airT = 30; S.ldT0 = S.ldT = 0; stick(0, 0); SW.setSimSpeed(speed);
};
const stick = (r, p) => { pad.on = !!(r || p); pad.lx = r; pad.ly = p; };
const seconds = (s, each = () => {}) => { for (let i = 0; i < Math.round(s * 60) && state === 'flying'; i++) { each(i); flyStep(DT, 0); } };
/* How far the glider has turned (deg) 1.5 s after a key (pad 0) or the stick was held for held s, and the most bank on the way. */
const turned = (speed, lx, held) => {
  E.liftAt = () => 0;
  wind.level = 0; // (or the bumps turn it as far as a tap does)
  inAir(speed, 0, 1900, -300);
  seconds(1);
  let all = 0, was = headingNow(), bank = 0;
  seconds(held + 1.5, i => {
    const on = i < Math.round(held * 60);
    keys.ArrowRight = on && !lx;
    stick(on ? lx : 0, 0);
    all += near(headingNow() - was); was = headingNow();
    bank = Math.max(bank, Math.abs(Math.atan2(-_r.y, _u.y)) / DEG);
  });
  keys.ArrowRight = false;
  wind.level = 1;
  E.liftAt = liftAt;
  return { all, bank };
};`);

for (const speed of [10, 20]) {
  for (const [what, stick, held, least, most] of [
    ['a tap on a key', 0, 0.08, 0.5, 8],
    ['a key held 0.2 s', 0, 0.2, 2, 25],
    ['a third of the stick for 0.2 s', 0.3, 0.2, 0.5, 8],
    ['half the stick for 0.2 s', 0.5, 0.2, 3, 30]
  ]) {
    const { all } = H.run(`turned(${speed}, ${stick}, ${held})`);
    check(all > least && all < most, `${speed}x: ${what} turns ${all.toFixed(1)} degrees (${least} to ${most})`);
  }
  for (const [what, stick] of [
    ['a key', 0],
    ['the full stick', 1]
  ]) {
    const { bank } = H.run(`turned(${speed}, ${stick}, 0.8)`);
    check(bank > 45, `${speed}x: ${what} held 0.8 s banks ${bank.toFixed(0)} degrees`);
  }
  const low = H.run(
    `inAir(${speed}, 0, 1900, -300); (() => { let st = false; stick(0, -1); seconds(1, () => (st = st || S.stalled)); stick(0, 0); return st; })()`
  );
  check(!low, `${speed}x: the bar all the way out does not stall`);
}

/* Toward the ridge from over the valley, with the bar at p. The speed must drop with seconds to spare; then a pilot who needs a second to see it turns
   round. Without the pilot it is a crash, so that the test means something. */
H.run(`const atRidge = (speed, p, x, saves) => {
  E.liftAt = () => 0;
  if (p) inAir(speed, x, E.groundAt(x, 0) + 60, -1100, 0, 1); // (a dive needs height, or it is a crash from the start)
  else inAir(speed, x, E.groundAt(x, 0) - 70, -420, 0, 1);
  let t = 0, drop = null, h0 = null, done = false;
  for (let i = 0; i < 60 * 60 && state === 'flying'; i++) {
    if (drop === null && simSpeed === 1) drop = t;
    if (drop === null || !saves || t - drop < 1) stick(0, p);
    else {
      if (h0 === null) h0 = headingNow();
      done = done || Math.abs(near(headingNow() - h0)) > 130;
      stick(done ? 0 : 1, 0);
      if (t - drop > 9) break;
    }
    t += DT * simSpeed;
    flyStep(DT, 0);
  }
  stick(0, 0);
  E.liftAt = liftAt;
  return { state, drop, left: drop === null ? 0 : t - drop };
};`);
for (const speed of [10, 20])
  for (const [p, name] of [
    [0, 'hands off'],
    [0.9, 'pulled in']
  ])
    for (const x of [-600, 500]) {
      const hit = H.run(`atRidge(${speed}, ${p}, ${x}, false)`),
        saved = H.run(`atRidge(${speed}, ${p}, ${x}, true)`),
        name2 = `${speed}x at the ridge, ${name}, ${x} m along`;
      check(
        hit.state !== 'flying' && hit.left > 5,
        `${name2}: back to 1x after ${hit.drop.toFixed(1)} s, ${hit.left.toFixed(1)} s before the crash`
      );
      check(saved.state === 'flying', `${name2}: a pilot who turns away after 1 s is saved (${saved.state})`);
    }

// No drop where nothing is wrong: circling high over the valley, and along the ridge well over the trees
for (const speed of [10, 20]) {
  const circling = H.run(
    `inAir(${speed}, 0, E.groundAt(0, -900) + 300, -900); E.liftAt = () => 1.5; seconds(6, () => stick(0.85, 0)); stick(0, 0); E.liftAt = liftAt; simSpeed`
  );
  check(circling === speed, `${speed}x: circling 300 m over the valley stays at ${circling}x`);
}
const along = H.run(`inAir(10, 0, E.groundAt(0, 0) + 70, -60, 1, 0); E.liftAt = () => 1.2; seconds(5); E.liftAt = liftAt; simSpeed`);
check(along === 10, `10x: along the ridge 70 m over launch stays at ${along}x`);
// 5x is left as it was, and a held button does not bring the speed back
check(H.run(`atRidge(5, 0, 500, false).drop === null`), '5x: no drop');
H.run(`pad.was = 20; atRidge(10, 0, 500, false)`);
check(H.run('pad.was') === 1, 'after a drop, letting go of a held speed button leaves 1x');

// Every 9th picture comes a frame late: the glider must stay where it is in the view
for (const speed of [5, 10, 20]) {
  const jerk = H.run(`(() => {
    E.liftAt = () => 0; camMode = 'chase'; inAir(${speed}, 0, 1900, -300); chaseSnap = true;
    let t = 1000, was = null, most = 0;
    for (let i = 0; i < 240; i++) {
      const dt = i % 9 ? DT : 2 * DT;
      t += dt * 1000;
      flyStep(dt, dt); drawPicture(t, dt);
      const d = camera.position.distanceTo(S.pos);
      if (i > 150) most = Math.max(most, Math.abs(d - was));
      was = d;
    }
    E.liftAt = liftAt;
    return most;
  })()`);
  check(jerk < 0.25, `${speed}x: a late picture moves the glider ${jerk.toFixed(2)} m in the view`);
}
process.exit(bad ? 1 : 0);
