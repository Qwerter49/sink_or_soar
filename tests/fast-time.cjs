// Flying at 10x and 20x (src/sim/fast-time.js): a tap or a nudge turns the glider a little, full bar still circles, a turn held
// too long takes the speed down a step, a circle in a thermal goes on at 10x and 20x, the normal speed comes back in time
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
// (own ids: otherwise each new object in the world gives this test other thermals. See harness.cjs)
const H = require('./harness.cjs')(undefined, 4, true);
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
    const secs = stick ? 1.8 : 0.8, // (the controller leans in more slowly: PAD_ROLL, src/input/devices.js)
      { bank } = H.run(`turned(${speed}, ${stick}, ${secs})`);
    check(bank > 45, `${speed}x: ${what} held ${secs} s banks ${bank.toFixed(0)} degrees`);
  }
  const low = H.run(
    `inAir(${speed}, 0, 1900, -300); (() => { let st = false; stick(0, -1); seconds(1, () => (st = st || S.stalled)); stick(0, 0); return st; })()`
  );
  check(!low, `${speed}x: the bar all the way out does not stall`);
}

// A crash draws numbers for what breaks and how it falls: from elsewhere, so that a change there does not give the rides below other thermals
H.run(`const crashStart = CRASH.start;
CRASH.start = () => { const real = Math.random; Math.random = () => 0.5; try { return crashStart(); } finally { Math.random = real; } };`);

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
  check(circling > 1, `${speed}x: circling 300 m over the valley does not go back to 1x (${circling}x)`);
}
const along = H.run(`inAir(10, 0, E.groundAt(0, 0) + 70, -60, 1, 0); E.liftAt = () => 1.2; seconds(5); E.liftAt = liftAt; simSpeed`);
check(along === 10, `10x: along the ridge 70 m over launch stays at ${along}x`);
// 5x is left as it was, and a held button does not bring the speed back
check(H.run(`atRidge(5, 0, 500, false).drop === null`), '5x: no drop');
H.run(`stick(0, 0); pad.was = 20; atRidge(10, 0, 500, false)`);
check(H.run('pad.was') === 1, 'after a drop, letting go of a held speed button leaves 1x');

/* A turn held outside a thermal: 20x goes to 10x and then to 5x, before the glider spins round. A turn of a good quarter circle and a gentle one keep the
   speed. rows: the speed after every step, with how far it has turned by then (deg) and whether it stalled. */
H.run(`const held = (speed, names, r, secs) => {
  E.liftAt = () => 0;
  wind.level = 0;
  input.roll = input.pitch = 0;
  inAir(speed, 0, 1900, -300);
  seconds(0.5);
  let all = 0, was = headingNow(), now = simSpeed, stalled = false;
  const steps = [];
  seconds(secs, () => {
    for (const k of names) keys[k] = true;
    stick(r, 0);
    all += near(headingNow() - was); was = headingNow();
    if (simSpeed !== now) steps.push([(now = simSpeed), Math.round(all)]);
    stalled = stalled || S.stalled;
  });
  for (const k of names) keys[k] = false;
  stick(0, 0);
  wind.level = 1;
  E.liftAt = liftAt;
  return { steps, stalled, sim: simSpeed };
};`);
for (const speed of [10, 20])
  for (const [what, names, r] of [
    ['a turn key', ['ArrowRight'], 0],
    ['turn and pull in', ['ArrowRight', 'ArrowDown'], 0],
    ['turn and push out', ['ArrowRight', 'ArrowUp'], 0],
    ['the full stick', [], 1]
  ]) {
    const { steps, stalled } = H.run(`held(${speed}, ${JSON.stringify(names)}, ${r}, 2.5)`),
      want = speed === 20 ? '10 5' : '5';
    check(
      steps.map(s => s[0]).join(' ') === want,
      `${speed}x: ${what} held 2.5 s: ${steps.map(s => `${s[0]}x after ${s[1]} degrees`).join(', ')}`
    );
    check(steps.length && steps[0][1] > 80 && steps[0][1] < 360, `${speed}x: ${what}: the first step comes within one circle`);
    check(!stalled, `${speed}x: ${what}: no stall after the step down`);
  }
for (const speed of [10, 20]) {
  check(H.run(`held(${speed}, ['ArrowRight'], 0, 0.35).sim`) === speed, `${speed}x: a key held 0.35 s keeps the speed`);
  check(H.run(`held(${speed}, [], 0.4, 3).sim`) === speed, `${speed}x: a gentle turn on the stick keeps the speed`);
}
check(!H.run(`held(5, ['ArrowRight'], 0, 2)`).steps.length, '5x: a held turn keeps the speed');
H.run(`pad.was = 20; held(10, [], 1, 2)`);
check(H.run('pad.was') === 5, 'after a step down, letting go of a held speed button does not go faster');

// (which thermals the rides below get: some draws hold a weak or dying one, which says nothing about 10x and 20x. Try other numbers if that happens)
H.run('for (let i = 0; i < 3; i++) Math.random()');
/* Circles a strong thermal at 1x for 20 s, then picks speed. hands from then on: held (a key toward the turn), taps (0.1 s of it, two or three a second),
   stick (all the way over), widen (one short tap against the turn, then taps toward it), leave (a key against it for 0.4 s, then nothing), off (nothing),
   enter (held, but the circle at 1x is left out: the turn itself starts at that speed).
   The end of the thermal ends it. One that has died before the speed is picked says nothing about it: then the next thermal (other) is flown.
   Returns the farthest from the thermal's middle (radii) and the same at the end, the bank (deg) at the end, the climb (m/s), and the speed. */
H.run(`const CORE = (f, y, V = wind.mean(y, {})) => [f.x + V.x * f.lk * (y - f.g0), f.z + V.z * f.lk * (y - f.g0)];
const bankNow = () => (axes(), Math.atan2(-_r.y, _u.y) / DEG);
const core = (speed, hands, n, other = 0) => {
  E.liftAt = liftAt;
  input.roll = input.pitch = 0;
  inAir(1, 0, 1500, -900);
  wind.level = n; wind.dayCross = wind.dayOff = 0; wind.t = 600 + n * 97;
  E.update(DT, 0);
  const Y = 850, key = f => f.x + ',' + f.z, later = new Set(E.world.rivalThermals(wind.t + 200).map(key)),
    all = E.world.rivalThermals(wind.t).filter(f => f.lk && f.w > 2.2 && f.r < 200 && f.g0 < 700 && later.has(key(f))
      && E.liftAt(new V3(CORE(f, Y)[0], Y, CORE(f, Y)[1])) > 1.5),
    f = all[(n * 7 + other) % all.length], [cx, cz] = CORE(f, Y);
  placeFlying(new V3(0, 0, -1), cx - 12, Y, cz);
  state = 'flying'; S.airT = 30;
  const off = () => { const [x, z] = CORE(f, S.pos.y); return Math.hypot(S.pos.x - x, S.pos.z - z) / f.r; };
  const banks = [];
  if (hands !== 'enter') seconds(20, () => { banks.push(bankNow()); keys.ArrowRight = (banks[banks.length - 13] || 0) < 34; });
  SW.setSimSpeed(speed);
  const y0 = S.pos.y;
  let far = 0, flown = 0, over = false, sim = speed, bank = 0;
  seconds(4, i => {
    over = over || S.pos.y > 1500 || (!['leave', 'off'].includes(hands) && SW.coring.core.climb < 1); // (at the top, or the thermal has died)
    if (over) return;
    sim = simSpeed; bank = bankNow();
    keys.ArrowRight = hands === 'held' || hands === 'enter' || (hands === 'taps' && i % 24 < 6) || (hands === 'widen' && i > 30 && i % 24 < 6);
    keys.ArrowLeft = (hands === 'widen' && i < 5) || (hands === 'leave' && i < 24);
    stick(hands === 'stick' ? 1 : 0, 0);
    far = Math.max(far, off());
    flown += DT * simSpeed;
  });
  keys.ArrowRight = keys.ArrowLeft = false;
  stick(0, 0);
  if (!flown && other < 3) return core(speed, hands, n, other + 1);
  return { far, end: off(), bank, climb: (S.pos.y - y0) / flown, flown, sim };
};`);
for (const speed of [10, 20]) {
  for (const hands of ['held', 'taps', 'stick', 'widen', 'enter'])
    for (const n of [1, 2, 3]) {
      const c = H.run(`core(${speed}, '${hands}', ${n})`);
      check(
        c.sim === speed && (hands === 'enter' ? c.end : c.far) < 0.6 && c.climb > 0.2 && c.bank > 10 && c.bank < 45,
        `${speed}x picked in a thermal, ${hands}, wind ${n}: ${c.sim}x, at most ${c.far.toFixed(2)} radii off, bank ${c.bank.toFixed(0)}, climb ${c.climb.toFixed(1)} m/s for ${c.flown.toFixed(0)} s`
      );
    }
  for (const hands of ['leave', 'off']) {
    const c = H.run(`core(${speed}, '${hands}', 1)`);
    check(
      Math.abs(c.bank) < 10 && c.end > 0.6,
      `${speed}x in a thermal, ${hands}: the wings level and the glider leaves (${c.end.toFixed(1)} radii off)`
    );
  }
}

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
