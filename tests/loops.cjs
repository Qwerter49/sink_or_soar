// Loops on the Litespeed RX (loopEntry, src/sim/flight.js), flown through the real controls at the game's own pace, in calm air (npm run loops):
//   a dive to about 45 mph and a push out loops on the keys, by touch, on a controller and by tilt, with loose and full VG, and breaks nothing
//   at top speed it is easiest: also out of a glide, with less push, more roll, in a bank and let go of early
//   a push out of a fast glide below that, half a push, a push in a bank and the other gliders don't loop
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); store.set('steer', 'touch'); E.liftAt = () => 0;
  E.groundAt = () => -1e4; E.treeClear = E.boxClear = E.cableClear = () => 1e9;
  // One picture: the controls are read once, the glider flies 1.5 times that (GAME_SPEED)
  var lpFrame = () => { readInput(1 / 60); for (let i = 0; i < 2 * simSpeed; i++) { const h = 1.5 / 120; wind.t += h; E.update(h, 0); step(h); SW.breakup.fly(h); } };
  // The bar by a device: p -1 (as far out as it goes) .. 1 (right in), r the share of the roll travel
  var lpBar = (by, p, r) => {
    if (by === 'keys') { keys.ArrowDown = p > 0; keys.ArrowUp = p < 0; keys.ArrowRight = r > 0; }
    else if (by === 'touch') Object.assign(touch, { active: true, id: 1, x0: 200, y0: 200, x: 200 + 220 * r, y: 200 + 110 * p });
    else if (by === 'pad') Object.assign(pad, { on: true, ly: p, lx: r });
    else { steering.by = () => 'tilt'; Object.assign(tilt, { levelled: true, cRoll: 0, cPitch: 0, roll: 35 * r, pitch: -24 * p }); } };
  var lpOff = () => { keys.ArrowDown = keys.ArrowUp = keys.ArrowRight = false; Object.assign(touch, { active: false, id: null }); Object.assign(pad, { on: false, lx: 0, ly: 0 });
    Object.assign(tilt, { roll: 0, pitch: 0 }); steering.by = () => 'touch'; };
  /* Dives until v m/s with the bar pull in, then has it at push / roll within 0.3 s. letGo: the bar goes back to the middle once on
     its back, or (a number) once it is that far up, as _u.y. wait: pictures with the bar half in, or on the keys let go, between the dive and the push. */
  var lpRun = ({ by = 'touch', key = 'rx', v = 21, vg = 0.25, pull = 1, push = -1, roll = 0, sim = 1, letGo = false, wait = 0 }) => {
    lpOff(); applyGlider(key); resetRun(); startAirborne('l2000'); if (SW.tow && SW.tow.on) SW.tow.release(); state = 'flying';
    S.pos.set(0, 5000, 0); if (vgOn()) { vgS.v = vgS.target = vg; applyVG(); }
    for (let i = 0; i < 420; i++) lpFrame();
    for (let i = 0; i < 900 && S.v < v; i++) { lpBar(by, pull, 0); lpFrame(); }
    for (let i = 0; i < wait; i++) { lpBar(by, by === 'keys' ? 0 : 0.5, 0); lpFrame(); }
    const o = { v0: S.v, by: pad.on ? 'pad' : by, wo: false }, n = score.loops, y = S.pos.y; simSpeed = sim;
    let back = false;
    for (let i = 0; i < 360 && score.loops === n && !SW.breakup.on(); i++) {
      const k = Math.min(1, i / 18); axes(); back = back || _u.y < (letGo === true ? -0.3 : letGo);
      if (letGo && back) lpOff(); else lpBar(by, by === 'keys' ? push : pull + (push - pull) * k, roll * k);
      lpFrame(); o.wo = o.wo || WO.on; }
    axes(); o.loop = score.loops > n; o.bank = Math.atan2(-_r.y, _u.y) / DEG; lpOff(); simSpeed = 1;
    for (let i = 0; i < 240; i++) lpFrame(); axes();
    return Object.assign(o, { broke: SW.breakup.on(), level: _u.y, stalled: S.stalled, lost: y - S.pos.y }); };`);
const run = o => H.run(`lpRun(${JSON.stringify(o)})`);
const mph = v => (v * 2.237).toFixed(0);
const check = (ok, what, got) => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`, ok ? '' : JSON.stringify(got));
};
for (const by of ['keys', 'touch', 'pad', 'tilt'])
  for (const vg of [0, 0.25, 1]) {
    const all = [21, 22, 24, 27].map(v => run({ by, vg, v }));
    check(
      all.every(o => o.loop && !o.broke && !o.stalled && o.level > 0.7 && Math.abs(o.bank) < 30),
      `${by}, VG ${vg}: loops out of a dive to ${all.map(o => mph(o.v0)).join(', ')} mph and flies on`,
      all
    );
  }
const loops = (what, o) => ((o = run(o)), check(o.loop && !o.broke, what, o));
const none = (what, o) => ((o = run(o)), check(!o.loop && !o.broke, what, o));
loops('with a finger that strays to the side', { roll: 0.4 });
loops('with the bar let go on its back', { letGo: true });
loops('at 2x', { sim: 2, v: 24 });
none('not at 5x', { sim: 5, v: 24 });
none('not after a dive to 36 mph', { v: 16 });
none('half a push out is a plain pull-up', { push: -0.35, v: 24 });
none('a push out of a fast glide too', { by: 'pad', vg: 1, pull: 0.55, push: -1, v: 24.5 });
for (const by of ['keys', 'touch', 'pad', 'tilt']) loops(`${by}: at top speed, 3 s after the dive`, { by, v: 27.4, wait: 180 });
loops('at top speed with half a push', { by: 'pad', push: -0.6, v: 27.4 });
loops('at top speed with a lot of roll', { roll: 0.65, v: 27.4 });
loops('at top speed, let go at once', { v: 27.4, letGo: 0.7 });
const w = run({ roll: 0.9, v: 24 });
check(!w.loop && w.wo, 'rolling in with the push is a wingover', w);
loops('the T3 loops as the Litespeed does', { key: 't3', v: 27.4 });
for (const key of ['falcon', 'sport', 'gecko']) none(`${key}: no loops`, { key, v: 27 });
process.exit(bad ? 1 : 0);
