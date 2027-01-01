// Push-out test: how near the stall a push out takes each glider, from trim speed 3,000 ft and more over Lookout in calm air (npm run push-out).
//   up to three quarters of the bar's travel only slows it: no stall and no dive, however long it is held, in a bank as well, nor when let go
//   a short full push does not dive either; a full push that is held still stalls
//   a finger's slide of 45 px is such a small push, with the VG loose and tight
// The numbers behind it: PUSH_DEEP, PUSH_HOLD and DEEP_RELEASED_S in src/sim/flight.js.
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); E.liftAt = () => 0;
  var poFly = (s, p, r, each) => { for (let t = 0; t < s; t += 1 / 60) { if (p !== null) { input.pitch = p; input.roll = r; input.kb = false; } else readInput(1 / 60);
    wind.t += 1 / 60; E.update(1 / 60, 0); step(1 / 60); axes(); if (each) each(t); } };
  // Push to p for s seconds (null: as a finger px out asks), then 6 s let go: the lowest nose (deg), the least speed (x the stall's) and when it stalled
  var po = (key, p, s, o = {}) => { applyGlider(key); resetRun(); startAirborne('l2000'); if (SW.tow && SW.tow.on) SW.tow.release(); S.pos.y += 1500;
    simSpeed = 1; poFly(9, 0, 0); simSpeed = o.speed || 1;
    if (o.vg) { vgS.v = vgS.t = vgS.to = 1; }
    if (o.bank) { S.q.setFromEuler(new THREE.Euler(-0.1, 0, -o.bank * DEG, 'YXZ')); S.vdir.set(0, 0, -1).applyQuaternion(S.q); S.v = S.vPeak = GL.vTrim; }
    const out = { nose: 90, slow: 9, stall: 0, bar: 0 };
    const each = t => { out.nose = Math.min(out.nose, Math.asin(_f.y) / DEG); out.slow = Math.min(out.slow, S.v / V_STALL); out.bar = Math.min(out.bar, input.pitch);
      if (!out.stall && (S.lightSt > 0 || S.stalled)) out.stall = t; };
    if (p === null) { Object.assign(touch, { active: true, x0: 300, x: 300, y0: 300, y: 300 - o.px }); }
    poFly(s, p, o.roll || 0, each); touch.active = false; poFly(6, 0, 0, each); simSpeed = 1; return out; };`);
const check = (ok, what) => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
const say = o => `nose ${o.nose.toFixed(0)} deg, ${o.slow.toFixed(2)} x stall speed${o.stall ? `, stalls at ${o.stall.toFixed(1)} s` : ''}`;
const only = process.argv[3];
for (const key of only ? [only] : ['falcon', 'malibu', 'sport', 'gecko', 'rx', 't3']) {
  console.log(key);
  const po = (...a) => H.run(`po('${key}', ${a.map(x => JSON.stringify(x)).join(', ')})`),
    gentle = (o, what) => check(!o.stall && o.nose > -17 && o.slow > 1.08, `${what}: ${say(o)}`);
  for (const p of [0.3, 0.6, 0.75]) for (const s of [2, 8]) gentle(po(-p, s), `bar ${p} out for ${s} s`);
  gentle(po(-0.6, 6, { bank: 50 }), 'bar 0.6 out from a 50 degree bank');
  gentle(po(-0.6, 6, { speed: 2 }), 'bar 0.6 out at 2x');
  gentle(po(-1, 1), 'full push for 1 s');
  for (const vg of [false, true]) {
    const o = po(null, 6, { px: 45, vg });
    check(
      !o.stall && o.nose > -17 && o.bar < -0.2,
      `a finger 45 px out, VG ${vg ? 'tight' : 'loose'} (bar ${-o.bar.toFixed(2)}): ${say(o)}`
    );
  }
  const held = po(-1, 8);
  check(held.stall > 2.2 && held.stall < 6, `full push held: ${say(held)}`);
}
process.exit(bad ? 1 : 0);
