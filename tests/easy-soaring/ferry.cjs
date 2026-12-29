// The upright flights of career mode go to the landing field by themselves (src/sim/school-ferry.js)
'use strict';
module.exports = (H, check) => {
  /* Off the ramp, upright, in a light wind (level). hands(t): what they do at t s. Returns how it went, up to 6 s after it gave the glider back. */
  H.run(`SW.tryouts.set('ferry', true); let upright = true; SW.career.upright = () => upright;
  const ferry = (glider, level, hands = () => {}, secs = 60) => {
    SW.autopilot.stop(); applyGlider(glider); E.liftAt = () => 0; press(); wind.level = level;
    const st = E.world.start, lz = E.world.lz, y = E.groundAt(st.x, st.z) + 4;
    inAir(st.x + st.dx * 30, y, st.z + st.dz * 30, st.dx, st.dz); S.airT = 0; S.upright = true;
    const o = { began: -1, ended: -1, most: 1, jump: 0, low: 1e9, bank: 0, again: 0 }; let pace = 1, was = false;
    seconds(secs, t => {
      hands(t); const on = SW.ferry.on(), now = SW.autopilot.on() ? SW.autopilot.pace() : simSpeed;
      if (on && o.began < 0) o.began = t;
      if (on && !was) o.again++;
      if (on) { o.most = Math.max(o.most, now); o.low = Math.min(o.low, S.agl, E.treeClear(S.pos)); o.bank = Math.max(o.bank, Math.abs(bankNow())); }
      if (!on && was) { o.ended = t; o.far = Math.hypot(S.pos.x - lz.x, S.pos.z - lz.z); o.agl = S.agl; }
      if (was && !on && o.far < 400) return false;
      o.jump = Math.max(o.jump, Math.abs(Math.log(now / pace))); pace = now; was = on;
    });
    press(); o.state = state; o.sim = simSpeed; E.liftAt = liftAt; return o;
  };`);
  const say = o =>
    `starts after ${o.began.toFixed(1)} s, up to ${o.most.toFixed(1)}x, ends after ${o.ended.toFixed(1)} s ${(o.far ?? -1).toFixed(0)} m from the middle of the field, ${(o.agl ?? -1).toFixed(0)} m over it, lowest ${o.low.toFixed(0)} m, bank ${o.bank.toFixed(0)}, ${(o.jump * 100).toFixed(1)}% a picture, ${o.state}`;
  for (const glider of ['alpha', 'falcon'])
    for (const level of [0, 1]) {
      const r = H.run(`ferry('${glider}', ${level})`);
      check(
        r.began > 4.5 &&
          r.began < 5.6 &&
          r.most > 9 &&
          r.far < 200 &&
          r.agl > 50 &&
          r.low > 12 &&
          r.state === 'flying' &&
          r.sim === 1 &&
          r.jump < 0.16,
        `${glider}, wind ${level}: ${say(r)}`
      );
    }
  const mine = H.run(`ferry('falcon', 0, t => press(...(t > 8 && t < 9 ? ['ArrowRight'] : [])))`);
  check(mine.again === 2 && mine.far < 200, `steering takes over, and it goes on after it: ${say(mine)}`);
  const tap = H.run(`(() => { let n = 0; return ferry('falcon', 0, t => { if (t > 8 && !n++) SW.autopilot.tapped(); }, 20); })()`);
  check(tap.again === 1 && tap.sim === 1, `a tap ends it for this flight: ${say(tap)}`);
  const prone = H.run(`(() => { upright = false; const o = ferry('falcon', 0, undefined, 12); upright = true; return o; })()`);
  check(prone.began < 0, 'not on other flights');
};
