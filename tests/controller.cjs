/* Controller test: the stick rolls the wing no faster on the screen than a thumb can follow, at the game speed players get. Launches off Lookout and
   throws the stick over at once, shortly after take-off (hanging upright) and in flight, through the game's own padTick and flyStep. Checks: the roll in the first half
   second and its fastest, that a short push is a small roll, that full stick still gives a full turn, that the glider comes back when the stick is
   let go, that a throw to the other side is no snap, that 2x to 20x are held to the same bar, that a wingover still starts (and no loop instead),
   that time does not run faster by itself while the stick is held,
   that D-pad up and down step the sim speed one at a time, and that the right stick turns the view without a jerk.
   Run: npm run controller
   What it can't show: how it feels in the hand. Uses: harness.cjs. */
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const check = (ok, what) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
H.run(`store.set('mode', 'free'); mode = 'free'; worldKey = 'lookout'; store.set('windLevel', '0'); SW.gameSpeed.set('custom'); E.liftAt = () => 0;
  var DT = 1 / 60, axs = [0, 0, 0, 0], btn = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  navigator.getGamepads = () => [{ connected: true, mapping: 'standard', id: 'test', axes: axs, buttons: btn }]; pad.on = true;
  var bankNow = () => (axes(), Math.atan2(-_r.y, _u.y) / DEG);
  var tick = () => { padTick(); setPace(DT); flyStep(DT, 0); };
  // s seconds with the stick at x. Returns the bank after half a second and at the end (deg), the fastest roll (deg/s of real time) and the bar's biggest change a second
  var stick = (x, s) => { axs[0] = x; const from = bankNow(); let last = from, bar = input.roll; const o = { half: 0, end: 0, most: 0, bar: 0 };
    for (let i = 1; i <= s * 60; i++) { tick(); const b = bankNow(); o.most = Math.max(o.most, Math.abs(b - last) * 60); o.bar = Math.max(o.bar, Math.abs(input.roll - bar) * 60);
      last = b; bar = input.roll; if (i === 30) o.half = b - from; } o.end = last; o.bank = last; return o; };
  // In the air s seconds after a launch, well clear of the hill
  var launched = (key, s) => { applyGlider(key); SW.setSimSpeed(1); resetRun(); state = 'ready'; axs[0] = 0; for (let i = 0; i < 180; i++) tick(); startLaunch();
    while (state === 'launch') tick(); S.pos.y += 1500; for (let i = 0; i < s * 60; i++) tick(); return state; };
  // The same for flying prone at trim, long after it
  var flying = key => { launched(key, 0.2); S.upright = false; S.airT = 60; S.ldT = S.ldT0 = 0; for (let i = 0; i < 240; i++) tick(); };`);
for (const key of ['falcon', 'malibu', 'sport', 'rx']) {
  H.run(`launched('${key}', 1.5)`);
  const off = H.run('stick(1, 1)');
  check(
    off.half < 14 && off.most < 60,
    `${key}, off the launch: ${off.half.toFixed(0)} deg in half a second, ${off.most.toFixed(0)} deg/s at most`
  );
  H.run(`flying('${key}')`);
  const short = (H.run('stick(1, 0.15)'), H.run('stick(0, 0.5)'));
  check(Math.abs(short.end) < 8, `${key}: a short push rolls it ${Math.abs(short.end).toFixed(0)} deg`);
  H.run(`flying('${key}')`);
  const air = H.run('stick(1, 3.5)');
  check(
    air.half < 14 && air.most < 50,
    `${key}, in flight: ${air.half.toFixed(0)} deg in half a second, ${air.most.toFixed(0)} deg/s at most`
  );
  check(air.end > 45, `${key}: full stick still banks it ${air.end.toFixed(0)} deg`);
  const back = H.run('stick(0, 4)');
  check(Math.abs(back.end) < 15, `${key}: let go, it is at ${back.end.toFixed(0)} deg after 4 s`);
}
H.run(`flying('falcon'); stick(1, 1.5)`);
const thrown = H.run('stick(-1, 1)');
check(thrown.bar < 1.5, `stick thrown to the other side: the bar goes ${thrown.bar.toFixed(1)} a second`);
for (const x of [2, 5, 10, 20]) {
  H.run(`flying('falcon'); SW.setSimSpeed(${x})`);
  const fast = H.run('stick(1, 0.5)');
  check(
    fast.bar < 0.6 && fast.half < 25,
    `at ${x}x: the bar goes ${fast.bar.toFixed(1)} a second, ${fast.half.toFixed(0)} deg in half a second`
  );
}
// A dive, then full roll and push out together: a wingover, also on the glider that can loop
for (const key of ['falcon', 'rx']) {
  const at = H.run(`flying('${key}'); axs[1] = 1; for (let i = 0; i < 180; i++) tick(); axs[0] = 1; axs[1] = -1; var at = 0, looped = false;
    for (let i = 1; i <= 120; i++) { tick(); if (WO.on && !at) at = i / 60; looped = looped || !!S.loopOn; } axs[0] = axs[1] = 0; looped ? 0 : at`);
  check(at > 0 && at < 1.2, `${key}: full stick and push out of a dive starts a wingover after ${at.toFixed(1)} s`);
}
// Half a stick to one side and the other, as in small corrections: little bar, but somebody steers. The same with the stick left alone.
const speeds = x =>
  H.run(`flying('falcon'); SW.tryouts.set('idle', true); var most = 1; for (let i = 0; i < 12; i++) { stick(i % 2 ? ${x} : ${-x}, 1); most = Math.max(most, simSpeed); }
    SW.tryouts.set('idle', false); SW.autopilot.stop(); most`);
check(speeds(0.4) === 1, 'time does not speed up by itself while the stick is held');
check(speeds(0) > 1, 'with the stick let go it does');
// D-pad up and down: one sim speed at a time, and no further than the ends
const steps = H.run(`flying('falcon'); SW.setSimSpeed(1); [12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 14, 15].map(i => { btn[i].pressed = true; padTick(); btn[i].pressed = false; padTick(); return litSpeed; }).join()`);
check(steps === '2,5,10,20,20,10,5,2,1,1,1,1', `D-pad up five times, down five times, left and right: ${steps}`);
// The right stick looks around: a throw to the stop sweeps the view at an even pace with no jerk, and a small push still gets there soon
H.run(`flying('falcon'); var glance = (x, y, s) => { axs[0] = axs[1] = 0; axs[2] = x; axs[3] = y; var o = { most: 0, jerk: 0, half: 0, over: 0, at: 0 }, last = camLook.yawS, v = 0;
    for (let i = 1; i <= s * 60; i++) { padTick(); updateLook(DT); const nv = (camLook.yawS - last) / DEG / DT; o.most = Math.max(o.most, Math.abs(nv));
      o.jerk = Math.max(o.jerk, Math.abs(nv - v)); v = nv; last = camLook.yawS; o.over = Math.max(o.over, Math.abs(last) / DEG); if (i === 30) o.half = Math.abs(last) / DEG; }
    o.at = last / DEG; return o; };`);
const big = H.run('glance(1, 0, 2.5)');
check(
  big.most <= 161 && big.jerk < 22,
  `right stick thrown over: the view turns ${big.most.toFixed(0)} deg/s at most, ${big.jerk.toFixed(0)} deg/s faster each picture`
);
check(big.over - big.at < 0.1 && big.at > 120, `it stops at ${big.at.toFixed(0)} deg without going past`);
const across = H.run('glance(-1, 0, 3)');
check(
  across.most <= 161 && across.jerk < 22,
  `thrown to the other side: ${across.most.toFixed(0)} deg/s, ${across.jerk.toFixed(0)} a picture`
);
const home = H.run('glance(0, 0, 3)');
check(
  home.most <= 161 && home.jerk < 22 && Math.abs(home.at) < 5,
  `let go, it comes back to ${home.at.toFixed(0)} deg at ${home.most.toFixed(0)} deg/s at most`
);
const nudge = H.run('glance(0.35, 0, 2)');
check(nudge.half > 0.85 * nudge.at, `a small push: ${nudge.half.toFixed(0)} of ${nudge.at.toFixed(0)} deg after half a second`);
process.exit(bad ? 1 : 0);
