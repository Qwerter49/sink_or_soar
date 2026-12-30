// The four levels of the thermal ride (src/sim/thermal-skill.js)
'use strict';
module.exports = (H, check) => {
  /* 16 rides from 1000 m to the top at a level, chance from a fixed row. Returns how they went: gets: how much of the core's lift it flies in; off: how far
     the ring's middle is from the core, in radii, mean and most while it is not lost; lost: how many fell out */
  H.run(`SW.tryouts.set('ride', true);
  let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rides = (level, N = 16) => {
    SW.thermalSkill.fix(level); seed = 7;
    const o = { lost: 0, tops: 0, gets: 0, off: 0, most: 0, jump: 0, move: 0, bad: 0, secs: 0, began: 0 }; let n = 0, got = 0, core = 0;
    for (let i = 0; i < N; i++) {
      SW.autopilot.stop(); E.liftAt = liftAt; inAir(0, 1500, -900);
      const f = thermal(1 + (i % 4), 1000), [x, z] = CORE(f, 1000);
      placeFlying(new V3(0, 0, -1), x - 12, 1000, z); state = 'flying'; S.airT = 30;
      let src = null, ph = 0, y0 = 0, t0 = 0, t1 = 0, was = null, pace = 1;
      const flash = showFlash; let said = ''; showFlash = t => { said = t; flash(t); };
      seconds(120, t => {
        const on = SW.ride.on();
        if (!on) { if (t0) return false; bankNow() < 32 ? press('ArrowRight') : press(); return; }
        press();
        const now = SW.autopilot.pace(), c = SW.coring.core, { ring } = SW.ride;
        if (!t0) { src = c.of.src || c.of; ph = src.ph; t0 = wind.t; t1 = t; y0 = S.pos.y; o.began++; }
        o.jump = Math.max(o.jump, Math.abs(Math.log(now / pace))); pace = now;
        if (t > t1 + 3 && !SW.thermalSkill.miss.lost && c.of) { const d = Math.hypot(ring.x - c.x, ring.z - c.z) / c.r; o.off += d; n++; o.most = Math.max(o.most, d); }
        if (was) o.move = Math.max(o.move, Math.hypot(ring.x - was.x, ring.z - was.z)); was = { x: ring.x, z: ring.z };
        if (Math.round(t * 60) % 30 === 0 && c.of) { const at = { x: c.x, z: c.z }; got += S.lift; core += liftAt(new V3(at.x, S.pos.y, at.z)); }
      });
      showFlash = flash; press(); if (src) src.ph = ph; // (the same thermals for every level)
      if (/LOST/.test(said)) o.lost++; else if (/BASE/.test(said)) o.tops++;
      if (state !== 'flying' || S.stalled || simSpeed !== 1) o.bad++;
      if (t0) o.secs += wind.t - t0;
    }
    o.off /= n || 1; o.secs /= o.began; o.gets = got / core; SW.thermalSkill.fix(0); return o;
  };`);
  const r = [1, 2, 3, 4].map(n => H.run(`rides(${n})`));
  r.forEach((o, i) =>
    check(
      o.bad === 0 && o.began >= 13 && o.jump < 0.05 && o.move < 6,
      `level ${i + 1}: ${o.off.toFixed(2)} radii off the core (at most ${o.most.toFixed(2)}), lost ${o.lost} of ${o.began}, ${o.tops} to the top, ${(o.gets * 100).toFixed(0)}% of the core's lift, ${o.secs.toFixed(0)} s of the game, middle moves ${o.move.toFixed(1)} m a picture, speed ${(o.jump * 100).toFixed(1)}% a picture`
    )
  );
  const [a, b, c, d] = r;
  check(
    a.lost >= 3 && a.lost <= 11 && b.lost < a.lost && c.lost === 0 && d.lost === 0,
    'the first falls out often, the second seldom, the others never'
  );
  check(a.off > b.off && b.off > c.off && c.off > d.off && d.off < 0.05, 'each is closer to the core than the one before');
  check(a.gets < b.gets && b.gets < c.gets && c.gets < d.gets + 0.01 && d.gets > 0.97, 'and gets more of its lift');
  check(H.run('[0, 4.9, 5, 10, 14.9, 15, 90].map(SW.thermalSkill.ofHours).join()') === '1,1,2,3,3,4,4', 'a level every 5 hours');
};
