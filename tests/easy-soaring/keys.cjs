// Keys hold the bank (src/input/key-bank.js)
'use strict';
module.exports = (H, check) => {
  H.run(`SW.tryouts.set('keyBank', true);
  // Holds the turn key until the wing has bank (deg), lets go, and flies on for secs. Returns the bank when let go, and the least and most from 3 s after.
  const turnTo = (bank, secs) => {
    press('ArrowRight');
    seconds(5, () => bankNow() < bank);
    press();
    const out = { at: bankNow(), low: 99, high: -99 };
    seconds(secs, t => { if (t > 3) { const b = bankNow(); out.low = Math.min(out.low, b); out.high = Math.max(out.high, b); } });
    return out;
  };
  const tap = (key, s) => { press(key); seconds(s); press(); seconds(2.5); return bankNow(); };`);
  for (const [speed, wind] of [
    [1, 0],
    [1, 2],
    [2, 1],
    [5, 1]
  ]) {
    const r = H.run(`inAir(0, 1700, -900); wind.level = ${wind}; E.liftAt = () => 0; SW.setSimSpeed(${speed}); turnTo(28, 15)`);
    check(
      r.low > r.at - 9 && r.high < r.at + 9,
      `keys at ${speed}x, wind ${wind}: let go at ${r.at.toFixed(0)} deg, stays between ${r.low.toFixed(0)} and ${r.high.toFixed(0)}`
    );
  }
  const s =
    H.run(`inAir(0, 1700, -900); wind.level = 0; const a0 = (turnTo(28, 4), bankNow()), a1 = tap('ArrowRight', 0.1), a2 = tap('ArrowLeft', 0.1);
    press('ArrowLeft'); seconds(5, () => bankNow() > 5); press(); seconds(3); ({ a0, a1, a2, level: bankNow() })`);
  check(s.a1 > s.a0 + 2 && s.a1 < s.a0 + 9, `a tap toward the turn: ${s.a0.toFixed(1)} to ${s.a1.toFixed(1)} deg`);
  check(s.a2 < s.a1 - 2 && s.a2 > s.a1 - 9, `a tap against it: to ${s.a2.toFixed(1)} deg`);
  check(Math.abs(s.level) < 8, `held against the turn until level, let go: ${s.level.toFixed(1)} deg`);
  const t = H.run(`inAir(0, 1700, -900); tap('ArrowRight', 0.15)`);
  check(Math.abs(t) < 4, `a short tap from level flight levels again (${t.toFixed(1)} deg)`);
  const c = H.run(`inAir(0, 1700, -900); turnTo(28, 1); goUpright = S.upright = true; seconds(4); bankNow()`);
  check(Math.abs(c) < 8, `upright, nothing is kept (${c.toFixed(1)} deg)`);
  // a thermal, on the keys alone, at 1x
  for (const n of [1, 2, 3]) {
    const r = H.run(`(() => { E.liftAt = liftAt; inAir(0, 1500, -900); const f = thermal(${n}, 850), [x, z] = CORE(f, 850);
      placeFlying(new V3(0, 0, -1), x - 15, 850, z); state = 'flying'; S.airT = 30;
      turnTo(30, 0); const y0 = S.pos.y; let off = 0, s = 0;
      seconds(60, t => {
        if (t > 5 && SW.coring.core.climb < 1) return false; // (the thermal has died)
        const [cx, cz] = CORE(f, S.pos.y);
        off = Math.max(off, Math.hypot(S.pos.x - cx, S.pos.z - cz) / f.r); s = t;
      });
      return { off, s, up: (S.pos.y - y0) / s }; })()`);
    check(
      r.off < 0.7 && r.up > 0.3 && r.s > 5,
      `one key press in a thermal, wind ${n}: ${r.s.toFixed(0)} s with no more keys, at most ${r.off.toFixed(2)} radii off, ${r.up.toFixed(1)} m/s up`
    );
  }
};
