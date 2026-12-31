// The thermal ride (src/sim/thermal-ride.js)
'use strict';
module.exports = (H, check) => {
  /* In thermal n at 850 m, aside radii from its middle. how: 'core' circles by hand until the ride starts, '10' or '20' picks that speed too,
     1.5 s into the circle. then: what the hands do 1.5 s into the ride. Returns how it went, in real seconds. */
  H.run(`SW.tryouts.set('ride', true);
  const rideUp = (n, aside, how, then, Y = 1250, tries = 0) => {
    E.liftAt = liftAt; inAir(0, 1500, -900);
    const f = thermal(n, Y), [x, z] = CORE(f, Y);
    placeFlying(new V3(0, 0, -1), x - 12 + aside * f.r, Y, z); state = 'flying'; S.airT = 30;
    const o = { offEnd: 9, began: -1, ended: -1, most: 1, far: 0, stalled: false, steps: 0, y0: Y, good: 0, jump: 0, rough: 0, turned: 0 };
    let pace = 0;
    seconds(0.2);
    seconds(110, t => {
      const on = SW.ride.on(), [mx, mz] = CORE(f, S.pos.y), alive = E.liftAt(new V3(mx, S.pos.y, mz)) > 1;
      if (on && o.began < 0) { o.began = t; press(); }
      if (!on && o.began >= 0) { o.ended = t; return false; }
      if (!on && o.began < 0 && how !== 'core' && t > 1.5 && simSpeed === 1) SW.setSimSpeed(+how);
      if (o.began < 0 && Math.abs(bankNow()) > 20) o.turned += (Math.abs(G * _r.y * TURN) / Math.max(S.v, 7)) * DT / DEG;
      if (!on) bankNow() < 32 ? press('ArrowRight') : press();
      if (on && then && t - o.began > 1.5) press(...then);
      if (on) { const p = SW.autopilot.pace(); if (pace) o.jump = Math.max(o.jump, Math.abs(Math.log(p / pace))); pace = p; o.rough = Math.max(o.rough, E.cloudTurb ? E.cloudTurb(S.pos) : 0); }
      if (alive) o.good = wind.t;
      if (on && alive && t > o.began + 1) o.far = Math.max(o.far, o.offEnd = Math.hypot(S.pos.x - mx, S.pos.z - mz) / f.r);
      o.most = Math.max(o.most, simSpeed); o.stalled = o.stalled || S.stalled;
    });
    press();
    if (wind.t - o.good > 40 && o.began < 0 && tries < 5) return rideUp(n, aside, how, then, Y, tries + 1); // (that one died before it could be cored)
    o.after = wind.t - o.good; // s since the thermal's middle last climbed
    return { ...o, y: S.pos.y, base: E.world.cloudBase, sim: simSpeed, state };
  };`);
  const say = r =>
    `starts after ${r.began.toFixed(1)} s, ends ${(r.ended - r.began).toFixed(1)} s later at ${r.y.toFixed(0)} of ${r.base.toFixed(0)} m, up to ${r.most}x, at most ${r.far.toFixed(2)} radii off, speed changes by ${(r.jump * 100).toFixed(1)}% a picture, cloud's rough air ${r.rough.toFixed(2)}, ${r.after.toFixed(0)} s after the thermal's last lift`;
  const fine = (r, most) =>
    r.began >= 0 &&
    r.ended > r.began &&
    r.ended - r.began < 110 &&
    r.most <= most &&
    r.most >= 0.9 * most &&
    r.sim === 1 &&
    r.state === 'flying' &&
    !r.stalled &&
    r.far < 0.8 &&
    r.after < 45 &&
    r.jump < 0.05 &&
    r.rough < 0.3 &&
    r.y < r.base - 110 &&
    r.y > r.base - 330; // (some thermals end a little under the cloud; a stronger one beside it may take over)
  for (const n of [1, 2, 3, 4]) {
    const a = H.run(`rideUp(${n}, 0, 'core')`);
    check(
      fine(a, 20) && a.began > 2 && a.began < 9 && a.turned > 345 && a.turned < 390,
      `cored by hand, wind ${n}: after ${a.turned.toFixed(0)} deg of turn, ${say(a)}`
    );
    for (const [how, aside] of [
      ['10', 0.3],
      ['20', -0.5]
    ]) {
      const b = H.run(`rideUp(${n}, ${aside}, '${how}')`);
      check(fine(b, +how) && b.began > 1.5, `${how}x picked in the circle, ${aside} radii aside, wind ${n}: ${say(b)}`);
    }
  }
  const straight =
    H.run(`(() => { E.liftAt = liftAt; inAir(0, 1500, -900); const f = thermal(1, 1250); E.liftAt = () => { const L = liftAt(S.pos); SW.coring.note(f, S.pos.x + 5, S.pos.z, f.r, 3, 0.05); return Math.max(L, 3); };
    let on = false; SW.setSimSpeed(20); seconds(3, () => { on = on || SW.ride.on(); }); SW.setSimSpeed(1);
    press(); E.liftAt = liftAt; SW.autopilot.stop(); return on; })()`);
  check(!straight, '20x picked in a thermal, flying straight: nothing starts');
  const top = H.run(`rideUp(1, 0, '20', null, 1400)`);
  check(top.y > top.base - 260 && top.y < top.base - 110, `from 1400 m: ${say(top)}`);
  for (const [keys, what] of [
    [['ArrowLeft'], 'a key against the turn'],
    [['ArrowDown'], 'pulling in hard']
  ]) {
    const r = H.run(`rideUp(1, 0, '20', ${JSON.stringify(keys)})`);
    check(r.sim === 1 && r.ended - r.began < 3.2, `${what} ends it after ${(r.ended - r.began - 1.5).toFixed(2)} s`);
  }
  // A thumb or a phone that drifts: toward the turn, let go, a little against it and pulled in some, over and over
  for (const n of [1, 3]) {
    const r = H.run(`(() => { const real = readInput; let i = 0;
      readInput = dt => { real(dt); if (SW.ride.on()) { const s = ++i / 60; input.roll = 0.1 + 0.32 * Math.sin(s * 1.7); input.pitch = 0.5 * Math.sin(s * 0.9); } };
      const out = rideUp(${n}, 0.6, 'core'); readInput = real; return out; })()`);
    check(fine(r, 20), `with a hand that drifts, wind ${n}: ${say(r)}`);
  }
  const k = H.run(`rideUp(1, 0, '20', ['ArrowRight'])`);
  check(k.ended - k.began > 5, 'the key toward the turn changes nothing');
  const again = H.run(
    `rideUp(1, 0, '20', ['ArrowLeft']); (() => { let on = false; press(); seconds(0.5); seconds(12, () => { bankNow() < 32 ? press('ArrowRight') : press(); on = on || SW.ride.on(); }); press(); return on; })()`
  );
  check(!again, 'after leaving by hand it stays off in the same circle');
  const none = H.run(
    `(() => { const { on, thermalLevel } = SW.career; Object.assign(SW.career, { on: () => true, thermalLevel: () => 4 }); SW.tryouts.setAssist(true); const yes = rideUp(1, 0, 'core').began;
      SW.tryouts.setAssist(false); const no = rideUp(1, 0, 'core').began; Object.assign(SW.career, { on, thermalLevel }); return { yes, no }; })()`
  );
  check(none.yes > 0 && none.no < 0, 'in career mode it starts with the vario, and never with Thermal assistant control off');
  const off = H.run(`SW.tryouts.set('ride', false); rideUp(1, 0, 'core').began`);
  check(off < 0, 'switched off, it never starts');
};
