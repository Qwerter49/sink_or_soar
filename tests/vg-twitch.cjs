// Full VG in a dive (src/sim/vg-twitch.js), over Lookout in still air (npm run vg-twitch): the Litespeed RX and the Gecko overshoot their bank and rock, the Sport 3
// hardly, nobody does at 3/4 VG, at trim speed or at 5x, and a small push out calms it (src/sim/settle.js).
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const check = (ok, what) => {
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', what);
};
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); E.liftAt = () => 0;
  var tBank = () => { axes(); return Math.atan2(-_r.y, _u.y) / DEG; };
  var tStart = (key, vg) => { applyGlider(key); resetRun(); startAirborne('l2000'); if (SW.tow && SW.tow.on) SW.tow.release(); S.pos.y += 2000; simSpeed = 1;
    vgS.v = vgS.target = vg; applyVG(); };
  // Flies s seconds with bar(t) = [pull in, roll right]; returns the bank (deg) after every step.
  var tFly = (s, bar) => { const all = []; for (let i = 0; i < s * 60; i++) { [input.pitch, input.roll] = bar(i / 60); wind.t += 1 / 60; E.update(1 / 60, 0);
    step(1 / 60); all.push(tBank()); } return all; };
  // Rolled in for 3 s and let go: how far past the bank it settles at, and how far past level (deg).
  var tSwing = (key, vg, pull, sim) => { tStart(key, vg); tFly(5, () => [pull, 0]); simSpeed = sim || 1; const a = tFly(3, () => [pull, 0.35]), b = tFly(4, () => [pull, 0]);
    return [Math.max(...a) - a[a.length - 1], Math.max(0, -Math.min(...b))]; };`);
const swing = (...a) => H.run(`tSwing(${a.map(x => JSON.stringify(x)).join(', ')})`),
  say = ([over, back]) => `${over.toFixed(1)} deg past the bank, ${back.toFixed(1)} past level`;
const rx = swing('rx', 1, 0.6),
  gecko = swing('gecko', 1, 0.6),
  sport = swing('sport', 1, 0.6);
check(rx[0] > 6 && rx[1] > 4, `rx, full VG in a dive: twitchy, ${say(rx)}`);
check(gecko[0] > 6 && gecko[1] > 4, `gecko, full VG in a dive: twitchy, ${say(gecko)}`);
check(Math.max(...sport) < Math.max(...rx) / 3, `sport, full VG in a dive: far less, ${say(sport)}`);
const t3 = swing('t3', 1, 0.6);
check(t3[0] > 3 && t3[0] < rx[0], `t3, full VG in a dive: twitchy, less than the rx, ${say(t3)}`);
for (const key of ['rx', 'gecko', 'sport']) {
  for (const vg of [0, 0.75])
    check(Math.max(...swing(key, vg, 0.6)) < 1, `${key}, VG ${vg} in a dive: steady, ${say(swing(key, vg, 0.6))}`);
  check(Math.max(...swing(key, 1, 0)) < 1, `${key}, full VG at trim: steady`);
  check(Math.max(...swing(key, 1, 0.6, 5)) < 1, `${key}, full VG at 5x: steady`);
}
// Full roll held in the dive: it goes no further over than with the VG loose
for (const key of ['rx', 'gecko', 'sport']) {
  const [loose, full] = [0.25, 1].map(vg =>
    H.run(`(() => { tStart('${key}', ${vg}); tFly(5, () => [1, 0]); return Math.max(...tFly(2.5, () => [0.8, 1]).map(Math.abs)); })()`)
  );
  check(full < loose + 5, `${key}, full roll in a dive: ${full.toFixed(0)} deg at full VG, ${loose.toFixed(0)} at a quarter`);
}
// A pilot who chases it, rocking from side to side, then pushes out a little
for (const key of ['rx', 'gecko', 'sport']) {
  const [rock, calm, on] = H.run(`(() => { tStart('${key}', 1); tFly(5, () => [0.6, 0]);
    const a = tFly(5, t => [0.6, Math.sin(t * 4) > 0 ? 0.6 : -0.6]), b = tFly(5, () => [-0.25, 0]);
    return [Math.max(...a.slice(120).map(Math.abs)), Math.max(...b.slice(180).map(Math.abs)), SW.settle.on()]; })()`);
  check(
    rock > 9 && calm < 4,
    `${key}, rocking ${rock.toFixed(0)} deg at full VG: a small push out settles it to ${calm.toFixed(1)} deg${on ? '' : ' (settling was not needed)'}`
  );
}
process.exit(bad ? 1 : 0);
