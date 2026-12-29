// Along the ridge (src/sim/ridge-run.js)
'use strict';
module.exports = (H, check) => {
  /* Along Lookout's edge to the right (way 1) or left from x, out m in front of it and up m over it, in wind n, for secs. hands(t): the bar to a side,
     + toward the back of the cliff. out: how far in front of the edge it was, least and most, once it is on. */
  H.run(`SW.tryouts.set('ridge', true); const rim = SW.lookoutLift.geo.rimZ;
  const along = (n, x, way, out, up, secs, hands = () => 0) => {
    SW.autopilot.stop(); wind.level = n; wind.dayCross = wind.dayOff = 0; wind.t = 600; E.liftAt = p => { const L = liftAt(p); return SW.ridgeLift.inst.lookout.info(p).lift; };
    inAir(x, S.launchG, rim(x) - out, way, 0);
    const y = E.groundAt(x, rim(x) + 20) + up; placeFlying(new V3(way, 0, 0), x, y, rim(x) - out); state = 'flying'; S.airT = 30;
    const o = { began: -1, ended: -1, most: 1, least: 1e9, far: -1e9, low: 1e9, jump: 0, on: 0, bank: 0 }, real = readInput; let pace = 1, all = 0;
    readInput = dt => { input.pitch = 0; input.roll = 0; o.t = all; input.roll = (o.began < 0 ? 0 : hands(all - o.began)) * -way * -1; };
    seconds(0.2);
    seconds(secs, t => { all = t; const on = SW.ridgeRun.on(), now = SW.autopilot.pace(), d = rim(S.pos.x) - S.pos.z;
      if (on && o.began < 0) o.began = t;
      if (o.began >= 0 && !on) { o.ended = t; return false; }
      if (on) { o.on++; o.jump = Math.max(o.jump, Math.log(now / pace)); o.least = Math.min(o.least, d); o.far = Math.max(o.far, d); o.low = Math.min(o.low, S.agl); o.bank = Math.max(o.bank, Math.abs(bankNow())); }
      o.most = Math.max(o.most, now); pace = now; });
    readInput = real; E.liftAt = liftAt;
    return { ...o, went: Math.abs(S.pos.x - x), state, d: rim(S.pos.x) - S.pos.z };
  };`);
  const say = r =>
    `starts after ${r.began.toFixed(1)} s, up to ${r.most.toFixed(1)}x, +${(r.jump * 100).toFixed(1)}% a picture, ${r.ended < 0 ? 'still on' : `ends after ${(r.ended - r.began).toFixed(1)} s`}, ${r.went.toFixed(0)} m along, ${r.least.toFixed(0)} to ${r.far.toFixed(0)} m in front of the edge, lowest ${r.low.toFixed(0)} m, bank to ${r.bank.toFixed(0)}`;
  for (const n of [2, 3])
    for (const [x, way, out] of [
      [-1500, 1, 40],
      [1500, -1, 40],
      [-1500, 1, 0]
    ]) {
      const r = H.run(`along(${n}, ${x}, ${way}, ${out}, 90, 30)`);
      check(
        r.began > 3 && r.began < 8 && r.most > 4 && r.least > -60 && r.low > 25 && r.jump < 0.05 && r.state === 'flying',
        `hands off, wind ${n}, from ${x} ${way > 0 ? 'right' : 'left'}, ${out} m out: ${say(r)}`
      );
    }
  // Turned toward the back of the cliff, a little, all the time: with the help and without
  const lean = H.run(`along(3, -1500, 1, 40, 90, 20, () => 0.2)`);
  check(lean.began > 0 && lean.least > -70 && lean.state === 'flying', `a hand that leans toward the cliff: ${say(lean)}`);
  const outward = H.run(`along(3, -1500, 1, 40, 90, 30, t => (t > 2 ? -0.8 : 0))`);
  check(outward.ended > 0, `steered firmly away from the ridge: ${say(outward)}`);
  // The glide goes before it: pulled in with the rope full, it takes over
  const over =
    H.run(`(() => { along(3, -1500, 1, 40, 90, 8); const was = SW.ridgeRun.on(), high = SW.cruise.CRUISE.high, room = SW.cruise.CRUISE.room;
    SW.cruise.CRUISE.high = SW.cruise.CRUISE.room = 20; SW.tryouts.set('cruise', true); if (vgOn()) { vgS.v = vgS.target = 1; applyVG(); }
    press(); seconds(0.3); let took = false; steering.by = () => 'touch'; seconds(5, t => { touch.active = true; touch.x = touch.x0 = touch.y0 = 0; touch.y = 110 * Math.min(1, t / 1.5); took = took || SW.cruise.on(); return !took; });
    touch.active = false; SW.autopilot.stop(); SW.cruise.CRUISE.high = high; SW.cruise.CRUISE.room = room; SW.tryouts.set('cruise', false); return { was, took }; })()`);
  check(over.was && over.took, 'pulled in along the ridge: the glide to a thermal takes over');
  const tap = H.run(
    `(() => { along(3, -1500, 1, 40, 90, 8); const was = SW.ridgeRun.on(), did = SW.autopilot.tapped(); let again = false; seconds(8, () => { again = again || SW.ridgeRun.on(); }); return { was, did, again, sim: simSpeed }; })()`
  );
  check(tap.was && tap.did && !tap.again && tap.sim === 1, 'a tap ends it, and it stays off along the same ridge');
  check(H.run(`along(0, -1500, 1, 40, 90, 10).began`) < 0, 'without wind it does not start');
  check(H.run(`along(3, -1500, 1, 900, 90, 10).began`) < 0, 'far out from the ridge it does not start');
  check(H.run(`SW.tryouts.set('ridge', false); along(3, -1500, 1, 40, 90, 10).began`) < 0, 'switched off, it never starts');
};
