// Fast glides (src/sim/glide-cruise.js)
'use strict';
module.exports = (H, check) => {
  /* pull(p): a finger that pulls the bar in, 0 .. 1 (under 0: out), slow(t): how far it is in t s into a slow pull.
     From thermal n at height Y, 2500 m short of it and aim deg off, takes the bar in slowly, for pull s. then: what the hands do after that.
     Flies on until the ride up starts, or 60 s. */
  H.run(`SW.tryouts.set('cruise', true); SW.tryouts.set('ride', true); SW.tryouts.set('guide', true); steering.by = () => 'touch';
  const pull = p => { touch.active = p !== 0; touch.x0 = touch.x = touch.y0 = 0; touch.y = 110 * p; }, slow = t => Math.min(1, 0.1 + t / 1.6);
  const near0 = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
  const flashes = []; const flashWas = showFlash; showFlash = (t, k) => { flashes.push(t); flashWas(t, k); };
  const rope = v => { if (vgOn()) { vgS.v = vgS.target = v; applyVG(); } };
  const setUp = (n, aim, Y, far) => {
    SW.autopilot.stop(); pull(0); E.liftAt = liftAt; inAir(0, 1500, -900);
    const f = thermal(n, Y), [x, z] = CORE(f, Y), dirs = [[0, -1], [0.7, -0.7], [-0.7, -0.7], [1, 0], [-1, 0], [0, 1]];
    // from the side with the most height over the ground
    const a = dirs.map(([dx, dz]) => ({ dx, dz, agl: Y - Math.max(...[0, 0.5, 1].map(q => E.groundAt(x - dx * far * q, z - dz * far * q))) })).sort((p, q) => q.agl - p.agl)[0];
    const c = Math.cos(aim * DEG), s = Math.sin(aim * DEG);
    placeFlying(new V3(a.dx * c - a.dz * s, 0, a.dx * s + a.dz * c), x - a.dx * far, Y, z - a.dz * far); state = 'flying'; S.airT = 30;
    rope(1); flashes.length = 0;
  };
  const glide = (n, aim, secs, then = 0, Y = 1500) => {
    setUp(n, aim, Y, 2500);
    const o = { began: -1, ended: -1, ride: -1, most: 1, jump: 0, at5: 0, to: 0, w: 0, left: 1, low: 1e9, bank: 0 };
    let pace = 1;
    seconds(0.2);
    seconds(60, t => {
      pull(t < secs ? slow(t) : then);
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
    pull(0);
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
          r.began < 3.5 &&
          r.at2 < 5 &&
          r.most > (r.ended - r.began < 11 ? 3 : 6) && // (a thermal close by: no time to go faster)
          r.jump < 0.05 &&
          r.left < 1.5 &&
          r.state === 'flying' &&
          r.low > 150 &&
          !/LIFT/.test(r.said),
        `pulled in ${pull} s, ${aim} deg off, wind ${n}: ${say(r)}`
      );
    }
  check(rides >= 6, `${rides} of 9 glides end in a ride up`);
  const early = H.run(`glide(1, 0, 4)`);
  check(early.began > 0 && early.ended > 0 && early.ended < 9 && early.left < 1.5 && early.ride < 0, `let out early: ${say(early)}`);
  const pushed = H.run(`glide(1, 0, 8, -1)`);
  check(pushed.ended > 8 && pushed.ended < 12 && pushed.ride < 0, `pushed out later: ${say(pushed)}`);
  check(
    H.run(
      `(() => { setUp(1, 0, 1500, 2500); let on = false; seconds(0.3); seconds(5, () => { pull(1); on = on || SW.cruise.on(); }); pull(0); return on; })()`
    ) === false,
    'a strong pull all the way in does not start it'
  );
  check(
    H.run(
      `(() => { setUp(1, 0, 1500, 2500); let on = false; seconds(0.3); seconds(6, t => { pull(Math.min(0.55, t / 2)); on = on || SW.cruise.on(); }); pull(0); return on; })()`
    ) === false,
    'a slow pull half way in does not start it'
  );
  const low = H.run(
    `(() => { inAir(0, E.groundAt(0, -4000) + 220, -4000); rope(1); E.liftAt = () => 0; let on = false; seconds(1); seconds(4, t => { pull(slow(t)); on = on || SW.cruise.on(); }); pull(0); E.liftAt = liftAt; return on; })()`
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
  const other = H.run(`(() => { setUp(1, 0, 1450, 2500); seconds(0.2); seconds(6.5, t => pull(slow(t)));
    const was = SW.cruise.to() && SW.cruise.to().of, a0 = Math.atan2(S.vdir.x, -S.vdir.z);
    let d = 0; seconds(8, () => { d = Math.atan2(S.vdir.x, -S.vdir.z) - a0; d = Math.abs(d - Math.round(d / 2 / Math.PI) * 2 * Math.PI) / DEG; pull(0); press('ArrowLeft'); return d < 120; });
    press(); seconds(1); return { d, was, now: SW.cruise.to() && SW.cruise.to().of, on: SW.cruise.on() }; })()`);
  check(
    other.on && other.d > 100 && other.was !== other.now,
    `turned ${other.d.toFixed(0)} deg by hand: from ${other.was} to ${other.now}`
  );
  const stop = H.run(
    `(() => { setUp(1, 0, 1500, 2500); seconds(0.2); seconds(5, t => pull(slow(t))); SW.autopilot.stop(); let on = false; seconds(3, () => { on = on || SW.cruise.on(); }); pull(0); return on; })()`
  );
  check(!stop, 'stopped by its button it stays off while the bar is still in');
  // Without the guide, and not aiming at a cloud (that is aim.cjs): only the speed. The course stays, it slows down in the thermal on the way and goes on after it
  const plain =
    H.run(`(() => { SW.tryouts.set('guide', false); SW.cruise.AIM.under = -1e9; setUp(1, 0, 1600, 2500); const c0 = Math.atan2(S.vdir.x, -S.vdir.z), o = { began: -1, most: 1, inside: 99, after: 0, jump: 0, turned: 0, ride: false, down: 0 };
    const f = thermal(1, 1600); let was = 1, past = false;
    seconds(0.2); seconds(40, t => { pull(slow(t)); const on = SW.cruise.on(), now = SW.autopilot.pace(), [x, z] = CORE(f, S.pos.y), d = Math.hypot(x - S.pos.x, z - S.pos.z);
      if (on && o.began < 0) o.began = t;
      if (!on && o.began >= 0) { o.ended = t; return false; }
      if (on) { o.jump = Math.max(o.jump, Math.abs(Math.log(now / was))); o.turned = Math.max(o.turned, Math.abs(near0(Math.atan2(S.vdir.x, -S.vdir.z) - c0)) / DEG); if (t > o.began + 2.5) o.down = Math.min(o.down, S.vdir.y); }
      if (d < f.r) { o.inside = Math.min(o.inside, now); past = true; } else if (past) o.after = Math.max(o.after, now); else o.most = Math.max(o.most, now);
      o.ride = o.ride || SW.ride.on(); was = now; return o.after < 5; });
    o.agl = S.agl; const t0 = SW.cruise.on(); let n = 0; seconds(4, () => { pull(0); n++; return SW.cruise.on(); }); o.off = t0 ? n / 60 : -1; o.sim = simSpeed; return o; })()`);
  check(
    plain.began > 1 &&
      plain.began < 3.5 &&
      plain.most > 8 &&
      (plain.inside < 4 || plain.inside === 99) &&
      plain.jump < 0.05 &&
      plain.turned < 25 &&
      !plain.ride &&
      plain.down > -0.3, // (it goes on when the bar is let out: see below)
    `only the speed: ${JSON.stringify(plain)}`
  );
  /* By itself: hands off high up in still air and in wind (m/s, the glider flies into it or with it). hands(t): what they do t s after it began */
  H.run(`SW.cruise.AIM.under = 500;
  const alone = (level, dz, hands = () => {}, secs = 14) => {
    SW.autopilot.stop(); pull(0); press(); inAir(0, 1750, -2500, 0, dz); rope(0.25); const real = E.world.rivalThermals, was = wind.level; E.world.rivalThermals = () => []; E.liftAt = () => 0; wind.level = level; S.airT = 0;
    seconds(0.3); S.airT = 30;
    const o = { began: -1, ended: -1, jump: 0, bump: 0, dive: 0, left: 1, again: false }; let pace = 1, v = S.v, from = null;
    seconds(secs, t => {
      if (o.began >= 0) hands(t - o.began);
      const on = SW.cruise.on(), now = SW.autopilot.pace();
      if (on && o.began < 0) o.began = t;
      if (!on && o.began >= 0 && o.ended < 0) { o.ended = t - o.began; o.left = pace; }
      if (on && o.ended >= 0) o.again = true;
      o.jump = Math.max(o.jump, Math.abs(Math.log(now / pace))); o.bump = Math.max(o.bump, Math.abs(S.v - v)); o.dive = Math.min(o.dive, S.vdir.y);
      if (on && !from && t > o.began + 5) from = S.pos.clone();
      pace = now; v = S.v;
    });
    o.ratio = from ? Math.hypot(S.pos.x - from.x, S.pos.z - from.z) / (from.y - S.pos.y) : 0; o.v = S.v; o.fly = SW.cruise.fly(); o.trim = GL.vTrim; o.sim = simSpeed;
    o.trimRatio = GL.vTrim / nearSink(GL.vTrim);
    pull(0); press(); E.world.rivalThermals = real; E.liftAt = liftAt; wind.level = was; return o; };`);
  const calmAir = H.run('alone(0, -1)'),
    into = H.run('alone(3, -1)'),
    along = H.run('alone(3, 1)');
  const tell = o => `after ${o.began.toFixed(1)} s, flies ${o.v.toFixed(1)} m/s (trim ${o.trim.toFixed(1)}), ${o.ratio.toFixed(1)} : 1`;
  check(
    calmAir.began > 3 && calmAir.began < 6 && calmAir.jump < 0.05 && calmAir.bump < 0.6,
    `hands off it starts by itself: ${tell(calmAir)}`
  );
  check(calmAir.ratio >= calmAir.trimRatio * 0.98, `it gets as far as at trim or farther (${calmAir.trimRatio.toFixed(1)} : 1)`);
  check(into.fly >= along.fly && along.ratio > into.ratio, `into the wind ${tell(into)}; with it ${tell(along)}`);
  for (const [name, hands, again] of [
    ['a turn', "t => press(...(t > 7 && t < 8.5 ? ['ArrowLeft'] : []))", true],
    ['a tap', 't => { if (t > 7 && !tapT) { tapT = 1; SW.autopilot.tapped(); } }', false],
    ['a push', 't => pull(t > 7 && t < 8.5 ? -1 : 0)', false],
    ['a strong pull', 't => pull(t > 7 && t < 8 ? 1 : 0)', null]
  ]) {
    const o = H.run(`(() => { let tapT = 0; return alone(0, -1, ${hands}, 22); })()`);
    check(
      o.ended > 7 && o.ended < 10.5 && o.left < 1.5 && o.jump < 0.16 && o.bump < 0.9 && (again === null || o.again === again),
      `${name} ends it: gone ${(o.ended - 7).toFixed(1)} s later at ${o.left.toFixed(1)}x, ${(o.jump * 100).toFixed(1)}% a picture, ${o.bump.toFixed(2)} m/s a picture, dive ${o.dive.toFixed(2)}, ${o.again ? 'starts again' : 'stays off'}`
    );
  }
  const goes = H.run('alone(0, -1, t => pull(t > 7 ? slow(t - 7) : 0))');
  check(goes.ended < 0, 'a slow pull during it lets it go on');
  const tap =
    H.run(`(() => { setUp(1, 0, 1500, 2500); seconds(0.2); seconds(5, t => pull(slow(t))); const on = SW.cruise.on(), did = SW.autopilot.tapped(); let dive = 0; seconds(4, () => { dive = Math.min(dive, S.vdir.y); });
    pull(0); return { on, did, off: !SW.cruise.on(), dive, sim: simSpeed }; })()`);
  check(
    tap.on && tap.did && tap.off && tap.sim === 1 && tap.dive > -0.32,
    `a tap with the bar in ends it, without a dive (${tap.dive.toFixed(2)})`
  );
  check(H.run(`SW.tryouts.set('cruise', false); glide(1, 0, 8).began`) < 0, 'switched off, it never starts');
};
