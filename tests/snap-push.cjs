// The snap push-out (src/sim/snap-push.js), flown through the real bar (readInput) from trim speed high over Lookout in calm air (npm run snap-push):
//   the bar thrown right out brings every glider down to just over the stall in about a second, without a stall, by finger, tilt, stick and keys
//   pulled right in after it the nose snaps down and the speed is back sooner than after a slow push; let go instead it is no dive; held it stalls
//   a slower or a shorter push is none: it flies as it does with the snap switched off
//   no height is won by it
// And a push out after a launch in wind: the climb ends with speed left, so that it takes a full push that is held to stall (ZOOM_ENDS in src/sim/flight.js).
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); var realLift = E.liftAt; E.liftAt = () => 0;
  var spNone = () => { touch.active = false; tilt.ok = false; pad.on = false; pad.ly = pad.act = 0; keys.KeyW = keys.KeyS = false; steering.by = () => 'touch'; };
  // The bar wanted, -1 (out) .. 1 (in), as each control gives it
  var spBy = {
    finger: x => { if (!touch.active) Object.assign(touch, { active: true, x0: 300, x: 300, y0: 300 }); touch.y = 300 + (x < 0 ? 72 : 112) * x; },
    tilt: x => { steering.by = () => 'tilt'; Object.assign(tilt, { ok: true, levelled: true, roll: 0, cRoll: 0, cPitch: 40, pitch: 40 - (x < 0 ? 18 : 25) * x }); },
    stick: x => { pad.on = true; pad.act = 1; pad.ly = x; } };
  var spFly = (s, each, log) => { for (let t = 0; t < s; t += 1 / 60) { each(t); readInput(1 / 60); wind.t += 1 / 60; E.update(1 / 60, 0); step(1 / 60); axes(); if (log) log(t); } };
  var spStart = key => { spNone(); applyGlider(key); resetRun(); startAirborne('l2000'); if (SW.tow && SW.tow.on) SW.tow.release(); S.pos.y += 1500; simSpeed = 1; wind.t = 0; for (const k in LW.ph) LW.ph[k] = 0; spFly(9, () => {}); };
  /* Out to 'far' within 'out' s, held until 'until'; then 'in' (right in) or 'go' (let go). by 'keys': two taps, the second held */
  var sp = (key, by, o) => { spStart(key); const y = S.pos.y, e = S.pos.y + (S.v * S.v) / 2 / G, r = { slow: 9, near: 0, stall: 0, up: -90, nose: 90, back: 0, most: -1e9, snaps: 0, trace: [] };
    spFly(o.secs, t => { const pull = t >= o.until;
      if (by === 'keys') { keys.KeyW = !pull && (o.tap === 1 || t < 0.1 || t > 0.22); keys.KeyS = pull && o.then === 'in'; }
      else if (!pull) spBy[by](-o.far * Math.min(1, (t + 1 / 60) / o.out)); else if (o.then === 'in') spBy[by](Math.min(1, -o.far + ((t - o.until) / 0.15) * 2)); else spNone(); },
      t => { const q = S.v / V_STALL, n = Math.asin(_f.y) / DEG; r.trace.push(S.v); if (S.snapUp > 0) r.snaps = 1;
        if (t < o.until) r.up = Math.max(r.up, n); else { r.nose = Math.min(r.nose, n); if (!r.back && S.v > GL.vTrim * 1.2) r.back = t - o.until; }
        r.slow = Math.min(r.slow, q); if (!r.near && q < 1.15) r.near = t; if (!r.stall && (S.stalled || S.lightSt > 0)) r.stall = t; r.most = Math.max(r.most, S.pos.y + (S.v * S.v) / 2 / G - e); });
    spNone(); return r; };`);
const check = (ok, what) => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
const SNAP = { far: 1, out: 0.08, until: 1.1, secs: 5 },
  say = o =>
    `${o.near.toFixed(1)} s to 1.15 x stall speed, lowest ${o.slow.toFixed(2)}, nose ${o.up.toFixed(0)} up${o.stall ? `, stalls at ${o.stall.toFixed(1)} s` : ''}`;
H.run(`sp('falcon', 'finger', ${JSON.stringify({ ...SNAP, then: 'go' })})`); // (the first flight of a page starts a little slower than the others)
for (const key of ['falcon', 'malibu', 'sport', 'gecko', 'rx', 't3']) {
  console.log(key);
  const sp = (by, o) => H.run(`sp('${key}', '${by}', ${JSON.stringify({ ...SNAP, ...o })})`);
  for (const by of key === 'falcon' || key === 'rx' ? ['finger', 'tilt', 'stick', 'keys'] : ['finger']) {
    const o = sp(by, { then: 'in' });
    check(o.snaps && o.near > 0 && o.near < 1.2 && o.slow > 1.02 && !o.stall && o.up > 8, `${by}: ${say(o)}`);
    check(
      o.nose < -27 && o.nose > -32 && o.back > 0 && o.back < 1.1,
      `...pulled in: nose ${o.nose.toFixed(0)}, 1.2 x trim ${o.back.toFixed(1)} s later`
    );
    check(o.most < 0.3, `...and no height is won (${o.most.toFixed(1)} m)`);
  }
  const go = sp('finger', { then: 'go' });
  check(!go.stall && go.nose > -20, `let go after it: nose ${go.nose.toFixed(0)}`);
  const held = sp('finger', { until: 9, secs: 7 });
  check(held.stall > 2.2, `held: stalls at ${held.stall.toFixed(1)} s`);
  // Not a snap: the same flight as with it switched off
  const off = (by, o) => {
    sp(by, o); // (what the flight before leaves behind is gone after this one)
    const on = sp(by, o);
    H.run('var spWatch = SW.snapPush.watch; SW.snapPush.watch = p => ({ p, fast: false })');
    const none = sp(by, o);
    H.run('SW.snapPush.watch = spWatch');
    return !on.snaps && on.trace.every((v, i) => Math.abs(v - none.trace[i]) < 0.02);
  };
  check(off('finger', { out: 0.3, then: 'in' }), 'a full push in 0.3 s flies as before');
  check(off('finger', { far: 0.8, then: 'in' }), 'a quick one four fifths of the way too');
  if (key === 'falcon')
    check(off('keys', { tap: 1, then: 'in' }) && off('stick', { out: 0.25, then: 'in' }), 'a key held, and a stick moved out evenly, too');
}

/* ---------- Out after a launch in wind ---------- */
H.run(`E.liftAt = realLift; readInput = () => {}; var LS = SW.launchStance, slow = 0;
  var spHold = () => { input.pitch = Math.min(1, LS.need()); slow += (clamp(-S.lB / 6, -1, 1) - slow) * 0.12; input.roll = slow; };
  var spLaunch = (key, level, p) => { store.set('windLevel', String(level)); applyGlider(key); let stalls = 0, least = 9;
    for (let n = 0; n < 2; n++) { resetRun(); state = 'ready'; slow = 0; wind.t = n * 9.1;
      const go = () => { spHold(); flyStep(1 / 60, 0); };
      for (let i = 0; i < 150; i++) go();
      for (let i = 0; i < 3000 && (LS.cue() || LW.dHead > 0.5 || !launchWindGrade()[1]); i++) go();
      startLaunch(); while (state === 'launch') go();
      let st = state === 'flying' ? 0 : 1;
      while (state === 'flying' && S.airT < 10) { input.roll = 0; input.pitch = S.airT < 0.8 ? LS.need() : S.airT > 2 ? p : 0; if (S.airT > 1 && S.upright) goProne(); flyStep(1 / 60, 0);
        if (S.stalled || S.lightSt > 0) st = 1; least = Math.min(least, S.v / V_STALL); }
      stalls += st; }
    return [stalls, least]; };`);
for (const key of ['falcon', 'sport', 'rx'])
  for (const [level, name] of [
    [1, 'weak'],
    [3, 'high']
  ]) {
    // prettier-ignore
    const [small, a] = H.run(`spLaunch('${key}', ${level}, -0.3)`),
      [big, b] = H.run(`spLaunch('${key}', ${level}, -0.7)`),
      [full] = H.run(`spLaunch('${key}', ${level}, -1)`);
    check(
      !small && !big && Math.min(a, b) > 1.04 && full === 2,
      `${key}, off the ramp in ${name} wind: 0.3 and 0.7 of the bar out and held is no stall (${a.toFixed(2)}, ${b.toFixed(2)} x stall speed), all of it is`
    );
  }
process.exit(bad ? 1 : 0);
