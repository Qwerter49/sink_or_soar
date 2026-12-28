// Near-the-ground test (src/sim/ground-effect.js): the round-out levels the approach into a float just off the ground where the speed bleeds
// off; a hard pull still flies in; the wind gradient takes airspeed on the way down into wind. On every glider, over Lookout's LZ.
// Run: node tests/ground-effect.cjs [rootDir]
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); E.liftAt = () => 0;
  // An approach from 'agl' metres at v0 m/s, bar held at p, until the feet touch or the wing stalls.
  var geRun = (key, p, v0, lv, o) => { o = o || {}; applyGlider(key); resetRun(); startAirborne('l2000'); if (SW.tow && SW.tow.on) SW.tow.release(); wind.level = lv || 0;
    E.world.landable = () => true; E.groundAt = () => 0; wind.dayCross = 0;
    S.pos.set(0, (o.agl || 8) + 1.9, 0); S.heading.set(0, 0, -1); if (E.world.start) { E.world.start.dx = 0; E.world.start.dz = -1; }
    S.airT = 60; S.ldT = 0; S.v = v0; S.gradK = null; S.stalled = false; setAttitude(-8 * DEG, 0, 0); axes(); S.vdir.copy(_f); S.prevV = S.v;
    let t = 0, dist = 0, float = 0, lost = 0; const z0 = S.pos.z;
    while (t < 60) { input.pitch = p; input.roll = 0; wind.t = 0; const v = S.v; step(1 / 60); t += 1 / 60;
      const feet = S.pos.y - 1.9; if (feet < 2.5 && feet > 0.05) float += 1 / 60; if (feet <= 0.05 || S.stalled) break; }
    return { t, float, dist: z0 - S.pos.z, v: S.v, sink: -S.vel.y, stalled: S.stalled, feet: S.pos.y - 1.9, gradK: S.gradK }; };`);
const check = (ok, what) => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
for (const key of ['falcon', 'sport', 'rx']) {
  console.log(key);
  const calm = H.run(`geRun('${key}', 0.3, 14, 0)`);
  check(calm.float > 2.5, `bar a little in: floats ${calm.float.toFixed(1)} s within 2.5 m of the ground, ${calm.dist.toFixed(0)} m flown`);
  check(calm.sink < 2, `and touches down softly: ${calm.sink.toFixed(2)} m/s`);
  const hard = H.run(`geRun('${key}', 1, 16, 0)`);
  check(hard.t < 4 && hard.sink > 3, `bar right in still flies into the ground: ${hard.sink.toFixed(1)} m/s after ${hard.t.toFixed(1)} s`);
  const wind = H.run(`geRun('${key}', 0.3, 14, 4)`);
  check(wind.gradK < 0.7, `the wind near the ground is ${(wind.gradK * 100).toFixed(0)}% of the wind above`);
}
// A slow approach in very strong wind ends near the stall and lands hard; the same wind flown with speed lands softly.
H.run(`var geSlow = (lv, p, v0) => { geRun('falcon', 0, 9, lv, { agl: 40 }); const r = geRun('falcon', p, v0, lv, { agl: 40 }); return [r.v, r.sink]; };`);
const [still, slow, fast] = H.run(`[geSlow(0, 0, GL.vTrim), geSlow(4, 0, 9), geSlow(4, 0.35, 12)]`);
check(slow[0] < still[0] - 0.4 && slow[1] > still[1] + 1, `slow into wind: ${slow[0].toFixed(1)} m/s and ${slow[1].toFixed(1)} m/s sink, against ${still[0].toFixed(1)} and ${still[1].toFixed(1)} in calm air`);
check(fast[1] < slow[1] - 0.5, `with speed: ${fast[1].toFixed(1)} m/s sink`);
// On final the roll is tame, prone and upright: full stick for 1.5 s banks only a little, on every glider. Fast and prone, it still banks.
H.run(`var geBank = (key, v, up) => { geRun(key, 0, v, 0, { agl: 7 }); S.upright = up; S.upK = up ? 1 : 0; S.rollBoostK = 0; S.gradK = null; S.stalled = false;
  setAttitude(-6 * DEG, 0, 0); axes(); S.vdir.copy(_f);
  for (let i = 0; i < 90; i++) { S.v = v; S.prevV = v; S.pos.y = 7; input.roll = 1; input.pitch = 0; step(1 / 60); }
  axes(); return Math.abs(Math.atan2(-_r.y, _u.y)) / DEG; };`);
for (const key of ['falcon', 'sport', 'rx'])
  for (const up of [false, true]) {
    const slow = H.run(`geBank('${key}', 9, ${up})`),
      fast = H.run(`geBank('${key}', 13, ${up})`);
    check(slow < 18 && fast <= (up ? 31 : 46), `${key}, ${up ? 'upright' : 'prone'}, full stick on final: ${slow.toFixed(0)} deg of bank at 9 m/s, ${fast.toFixed(0)} at 13`);
  }
check(H.run(`geBank('sport', 19, false)`) > 45, 'prone and fast, the wing still banks hard');
process.exit(bad ? 1 : 0);
