// Fast glides (src/sim/glide-cruise.js)
'use strict';
module.exports = (H, check) => {
  /* From thermal n at height Y, 2500 m short of it and aim deg off, rope full, pulls in for pull s. then: what the hands do after that.
     Flies on until the ride up starts, or 60 s. */
  H.run(`SW.tryouts.set('cruise', true); SW.tryouts.set('ride', true);
  const flashes = []; const flashWas = showFlash; showFlash = (t, k) => { flashes.push(t); flashWas(t, k); };
  const rope = v => { if (vgOn()) { vgS.v = vgS.target = v; applyVG(); } };
  const setUp = (n, aim, Y, far) => {
    SW.autopilot.stop(); E.liftAt = liftAt; inAir(0, 1500, -900);
    const f = thermal(n, Y), [x, z] = CORE(f, Y), dirs = [[0, -1], [0.7, -0.7], [-0.7, -0.7], [1, 0], [-1, 0], [0, 1]];
    // from the side with the most height over the ground
    const a = dirs.map(([dx, dz]) => ({ dx, dz, agl: Y - Math.max(...[0, 0.5, 1].map(q => E.groundAt(x - dx * far * q, z - dz * far * q))) })).sort((p, q) => q.agl - p.agl)[0];
    const c = Math.cos(aim * DEG), s = Math.sin(aim * DEG);
    placeFlying(new V3(a.dx * c - a.dz * s, 0, a.dx * s + a.dz * c), x - a.dx * far, Y, z - a.dz * far); state = 'flying'; S.airT = 30;
    rope(1); flashes.length = 0;
  };
  const glide = (n, aim, pull, then = [], Y = 1500, vg = 1) => {
    setUp(n, aim, Y, 2500); rope(vg);
    const o = { began: -1, ended: -1, ride: -1, most: 1, jump: 0, at5: 0, to: 0, w: 0, left: 1, low: 1e9, bank: 0 };
    let pace = 1;
    seconds(0.2);
    seconds(60, t => {
      press(...(t < pull ? ['ArrowDown'] : then));
      const on = SW.cruise.on(), now = SW.autopilot.pace();
      if (on && o.began < 0) o.began = t;
      if (on) { o.jump = Math.max(o.jump, Math.abs(Math.log(now / pace))); o.most = Math.max(o.most, now); o.bank = Math.max(o.bank, Math.abs(bankNow())); if (SW.cruise.to()) { o.to++; o.w = SW.cruise.to().w; } }
      if (on && t < o.began + 2) o.at2 = now;
      o.low = Math.min(o.low, S.agl);
      if (!on && o.began >= 0 && o.ended < 0) { o.ended = t; o.left = pace; }
      if (SW.ride.on()) { o.ride = t; return false; }
      if (o.ended >= 0 && t > o.ended + 1) return false;
      pace = now;
    });
    press();
    return { ...o, said: flashes.join(' / '), sim: simSpeed, state };
  };`);
  const say = r =>
    `starts after ${r.began.toFixed(1)} s, ${(r.at2 || 0).toFixed(1)}x 2 s later, up to ${r.most.toFixed(0)}x, changes by ${(r.jump * 100).toFixed(1)}% a picture, ends ${(r.ended - r.began).toFixed(1)} s later at ${r.left.toFixed(1)}x, ride ${r.ride >= 0 ? 'starts' : 'does not start'}, lowest ${r.low.toFixed(0)} m, "${r.said}"`;
  let rides = 0;
  const all = [];
  for (const n of [1, 2, 3])
    for (const [aim, pull] of [
      [0, 60],
      [40, 9],
      [-70, 60]
    ]) {
      const r = H.run(`glide(${n}, ${aim}, ${pull})`);
      if (r.ride >= 0) rides++;
      all.push(r);
      check(
        r.began > 0.2 &&
          r.began < 3 &&
          r.at2 < 5 &&
          r.most > 6 &&
          r.jump < 0.05 &&
          r.left < 1.5 &&
          r.state === 'flying' &&
          r.low > 150 &&
          !/LIFT/.test(r.said),
        `pulled in ${pull} s, ${aim} deg off, wind ${n}: ${say(r)}`
      );
    }
  check(rides >= 7, `${rides} of 9 glides end in a ride up`);
  const early = H.run(`glide(1, 0, vgOn() ? 2.2 : 3.4)`);
  check(early.began > 0 && early.ended > 0 && early.ended < 7 && early.left < 1.5 && early.ride < 0, `let out early: ${say(early)}`);
  const pushed = H.run(`glide(1, 0, 8, ['ArrowUp'])`);
  check(pushed.ended > 8 && pushed.ended < 12 && pushed.ride < 0, `pushed out later: ${say(pushed)}`);
  if (H.run('vgOn()')) check(H.run(`glide(1, 0, 8, [], 1500, 0.25).began`) < 0, 'a loose rope: pulling in does nothing');
  const hands = H.run(
    `(() => { setUp(1, 0, 1500, 2500); let on = false; seconds(8, () => { on = on || SW.cruise.on(); }); return on; })()`
  );
  check(!hands, 'hands off, it does not start by itself');
  const low = H.run(
    `(() => { inAir(0, E.groundAt(0, -4000) + 220, -4000); rope(1); E.liftAt = () => 0; let on = false; seconds(1); seconds(4, () => { press('ArrowDown'); on = on || SW.cruise.on(); }); press(); E.liftAt = liftAt; return on; })()`
  );
  check(!low, 'low over the ground it does not start');
  const picked = H.run(`(() => { setUp(1, 20, 1500, 2500); seconds(0.2); SW.setSimSpeed(10); let on = false, ride = false;
    seconds(60, () => { on = on || SW.cruise.on(); ride = SW.ride.on(); return !ride; }); return { on, ride }; })()`);
  check(picked.on && picked.ride, '10x picked on a glide: it goes to a thermal and rides up');
  const valley =
    H.run(`(() => { SW.autopilot.stop(); inAir(0, E.groundAt(0, -4000) + 700, -4000); const real = E.world.rivalThermals; E.world.rivalThermals = () => []; E.liftAt = () => 0; seconds(0.2); SW.setSimSpeed(20);
    let on = false;
    seconds(40, () => { if (on && !SW.cruise.on()) return false; on = on || SW.cruise.on(); });
    E.liftAt = liftAt; E.world.rivalThermals = real;
    return { on, agl: S.agl, sim: simSpeed }; })()`);
  check(
    valley.on && valley.agl > 130 && valley.sim === 1,
    `20x down into the valley: back to ${valley.sim}x ${valley.agl.toFixed(0)} m over it`
  );
  // a firm turn is the player's, and it goes to what is ahead after it
  const other = H.run(`(() => { setUp(1, 0, 1600, 2500); seconds(0.2); seconds(5, () => press('ArrowDown'));
    const was = SW.cruise.to() && SW.cruise.to().of, a0 = Math.atan2(S.vdir.x, -S.vdir.z);
    let d = 0; seconds(8, () => { d = Math.atan2(S.vdir.x, -S.vdir.z) - a0; d = Math.abs(d - Math.round(d / 2 / Math.PI) * 2 * Math.PI) / DEG; press('ArrowLeft'); return d < 120; });
    press(); seconds(1); return { d, was, now: SW.cruise.to() && SW.cruise.to().of, on: SW.cruise.on() }; })()`);
  check(
    other.on && other.d > 100 && other.was !== other.now,
    `turned ${other.d.toFixed(0)} deg by hand: from ${other.was} to ${other.now}`
  );
  const stop = H.run(
    `(() => { setUp(1, 0, 1500, 2500); seconds(0.2); seconds(5, () => press('ArrowDown')); SW.autopilot.stop(); let on = false; seconds(3, () => { on = on || SW.cruise.on(); }); press(); return on; })()`
  );
  check(!stop, 'stopped by its button it stays off while the bar is still in');
  check(H.run(`SW.tryouts.set('cruise', false); glide(1, 0, 8).began`) < 0, 'switched off, it never starts');
};
