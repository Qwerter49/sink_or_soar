// The snap push-out (src/sim/snap-push.js), flown through the real bar (readInput) from trim speed high over Lookout in calm air (npm run snap-push):
//   the bar thrown right out and at once pulled right in, by finger, tilt, stick and keys: the nose comes up a few degrees, never to a climb, and is down at
//   the steepest dive in no time; the speed is back sooner than after a slow push and pull, and no height is won by it
//   smaller, slower or later moves, a push alone, and any at another speed are none: they fly as they do with the snap switched off
// And launches in wind: a push out after one takes a full push that is held to stall (ZOOM_ENDS in src/sim/flight.js), and a bar let go as the run starts, or never
// held, is no stall at all (FLY_ON, same file).
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); var realLift = E.liftAt; E.liftAt = () => 0;
  var spNone = () => { touch.active = false; tilt.ok = false; pad.on = false; pad.ly = pad.act = 0; keys.KeyW = keys.KeyS = false; steering.by = () => 'touch'; };
  // How far the finger, phone or thumb has gone, -1 (out) .. 1 (in)
  var spBy = {
    finger: x => { if (!touch.active) Object.assign(touch, { active: true, x0: 300, x: 300, y0: 300 }); touch.y = 300 + 110 * x; },
    tilt: x => { steering.by = () => 'tilt'; Object.assign(tilt, { ok: true, levelled: true, roll: 0, cRoll: 0, cPitch: 40, pitch: 40 - 24 * x }); },
    stick: x => { pad.on = true; pad.act = 1; pad.ly = x; } };
  var spFly = (s, each, log) => { for (let t = 0; t < s; t += 1 / 60) { each(t); readInput(1 / 60); wind.t += 1 / 60; E.update(1 / 60, 0); step(1 / 60); axes(); if (log) log(t); } };
  var spStart = (key, at) => { spNone(); applyGlider(key); resetRun(); startAirborne('l2000'); if (SW.tow && SW.tow.on) SW.tow.release(); S.pos.y += 1500; simSpeed = 1; wind.t = 0; for (const k in LW.ph) LW.ph[k] = 0; spFly(9, () => {}); if (at) S.v = GL.vTrim * at; };
  /* Out to 'far' within 'out' s, held until 'until', then in to 'pull' within 'back' s. by 'keys': W twice, the second held until then, and S ('tap' 1: W once).
     down: s after the pull until the nose is 27 deg down */
  var sp = (key, by, o) => { spStart(key, o.at); const e = S.pos.y + (S.v * S.v) / 2 / G, r = { stall: 0, was: Math.asin(_f.y) / DEG, up: -90, climb: -9, nose: 90, down: 0, fast: 0, most: -1e9, snaps: 0, trace: [] };
    spFly(o.secs, t => { const pull = t >= o.until;
      if (by === 'keys') { keys.KeyW = !pull && (o.tap === 1 || t < 0.1 || t > 0.22); keys.KeyS = pull && o.pull > 0; }
      else spBy[by](pull ? Math.min(o.pull, -o.far + ((t + 1 / 60 - o.until) / o.back) * (o.far + o.pull)) : -o.far * Math.min(1, (t + 1 / 60) / o.out)); },
      t => { const n = Math.asin(_f.y) / DEG; r.trace.push(S.v); if (S.snapDown > 0) r.snaps = 1;
        r.up = Math.max(r.up, n); r.nose = Math.min(r.nose, n); r.climb = Math.max(r.climb, S.vdir.y * S.v);
        if (t >= o.until && !r.down && n < -27) r.down = t - o.until; if (t >= o.until && !r.fast && S.v > GL.vTrim * 1.2) r.fast = t - o.until;
        if (!r.stall && (S.stalled || S.lightSt > 0)) r.stall = t; r.most = Math.max(r.most, S.pos.y + (S.v * S.v) / 2 / G - e); });
    spNone(); return r; };`);
const check = (ok, what) => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
const SNAP = { far: 1, out: 0.12, until: 0.3, pull: 1, back: 0.18, secs: 3 };
H.run(`sp('falcon', 'finger', ${JSON.stringify(SNAP)})`); // (the first flight of a page starts a little slower than the others)
for (const key of ['falcon', 'malibu', 'sport', 'gecko', 'rx', 't3']) {
  console.log(key);
  const sp = (by, o) => H.run(`sp('${key}', '${by}', ${JSON.stringify({ ...SNAP, ...o })})`);
  const slow = sp('finger', { out: 0.6, until: 1, back: 0.6 });
  for (const by of key === 'falcon' || key === 'rx' ? ['finger', 'tilt', 'stick', 'keys'] : ['finger']) {
    const o = sp(by, by === 'keys' ? { until: 0.45 } : {});
    check(
      o.snaps && !o.stall && o.up - o.was > 0.5 && o.up - o.was < 6 && o.up < 0 && o.climb < 0,
      `${by}: nose ${(o.up - o.was).toFixed(1)} deg up for a moment, still gliding down`
    );
    check(
      o.nose < -27 && o.nose > -32 && o.down > 0 && o.down < 0.75 && o.fast > 0 && o.fast < slow.fast - 0.3,
      `...then ${o.nose.toFixed(0)}: there ${o.down.toFixed(2)} s after the pull, 1.2 x trim after ${o.fast.toFixed(1)} s (slowly out and in: ${slow.down.toFixed(2)} and ${slow.fast.toFixed(1)})`
    );
    check(o.most < 0.3, `...and no height is won (${o.most.toFixed(1)} m)`);
  }
  // Not a snap: the same flight as with it switched off
  const off = (by, o) => {
    sp(by, o); // (what the flight before leaves behind is gone after this one)
    const on = sp(by, o);
    H.run('var spWatch = SW.snapPush.watch; SW.snapPush.watch = p => ({ p, fast: false })');
    const none = sp(by, o);
    H.run('SW.snapPush.watch = spWatch');
    return !on.snaps && on.trace.every((v, i) => Math.abs(v - none.trace[i]) < 0.02);
  };
  check(off('finger', { until: 9 }), 'the bar thrown out and held, without a pull, is the push it always was');
  check(off('finger', { far: 0.7 }) && off('finger', { pull: 0.6 }), 'a finger that goes 77 px out, or 66 in, is none');
  check(off('finger', { out: 0.5, until: 0.5 }) && off('finger', { until: 0.9 }), '...nor a slower push, nor a pull that comes later');
  check(off('finger', { at: 1.25 }) && off('finger', { at: 0.84 }), '...nor one that is not flown from trim speed');
  if (key === 'falcon')
    check(off('keys', { tap: 1 }) && off('stick', { out: 0.5, until: 0.5 }), 'one tap on the key, and a stick moved out evenly, neither');
}

/* ---------- After a launch in wind ---------- */
// (without stumbles on the run: tests/launch-trouble.cjs has those)
H.run(`E.liftAt = realLift; SW.launchTrouble.fix({ trips: 1 }); readInput = () => {}; var LS = SW.launchStance, slow = 0;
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
    return [stalls, least]; };
  // The bar held until the run starts (held) or never: how many of 4 launches stall, and the slowest
  var spLoose = (key, level, held) => { store.set('windLevel', String(level)); applyGlider(key); let stalls = 0, least = 9, off = 0;
    for (let n = 0; n < 4; n++) { resetRun(); state = 'ready'; slow = 0; wind.t = n * 9.1;
      const go = () => { if (held && state === 'ready') spHold(); else { spHold(); input.pitch = 0; } flyStep(1 / 60, 0); };
      for (let i = 0; i < 150; i++) go();
      for (let i = 0; i < 3000 && (Math.abs(S.lB) > 2 || LW.dHead > 0.5 || !launchWindGrade()[1]); i++) go();
      startLaunch(); while (state === 'launch') go();
      if (S.trouble) continue; // (a popped nose or a lifted wing: not got off, and tests/launch-trouble.cjs looks at what follows)
      off++;
      let st = 0; while (state === 'flying' && !S.trouble && S.airT < 10) { input.roll = input.pitch = 0; if (S.airT > 1 && S.upright) goProne(); flyStep(1 / 60, 0);
        if (S.stalled || S.lightSt > 0) st = 1; least = Math.min(least, S.v / V_STALL); }
      stalls += st; }
    return [stalls, least, off]; };`);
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
for (const key of ['falcon', 'sport', 'gecko', 'rx'])
  for (const level of [1, 2, 3, 4]) {
    const [a, slowA, offA] = H.run(`spLoose('${key}', ${level}, true)`),
      [b, slowB, offB] = H.run(`spLoose('${key}', ${level}, false)`);
    check(
      !a && !b && offA + offB > 3,
      `${key}, wind ${level}: the bar let go as the run starts, or never held, is no stall (${slowA.toFixed(2)}, ${slowB.toFixed(2)} x stall speed; ${offA} and ${offB} of 4 got off)`
    );
  }
process.exit(bad ? 1 : 0);
