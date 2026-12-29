// Hands off, time speeds up (src/sim/hands-off.js)
'use strict';
module.exports = (H, check) => {
  /* From agl m over the ground, hands off, in still air without thermals. each(t) is called every picture. */
  H.run(`SW.tryouts.set('idle', true);
  const idle = (agl, secs, each = () => {}, lift = 0) => {
    SW.autopilot.stop(); press(); SW.setSimSpeed(1); wind.level = 0; inAir(0, 0, -4000); S.pos.y = E.groundAt(0, -4000) + agl; S.airT = 9;
    const real = E.world.rivalThermals; E.world.rivalThermals = () => []; E.liftAt = () => lift; seconds(0.2); S.airT = 30;
    const o = { began: -1, at: {}, jump: 0, most: 1 }; let pace = 1;
    seconds(secs, t => {
      each(t); const now = SW.autopilot.on() ? SW.autopilot.pace() : simSpeed;
      if (SW.handsOff.on() && o.began < 0) o.began = t;
      o.jump = Math.max(o.jump, Math.abs(Math.log(now / pace))); pace = now; o.most = Math.max(o.most, now);
      if (Math.abs(t - Math.round(t)) < 1e-6) o.at[Math.round(t)] = +now.toFixed(1);
    });
    press(); o.end = simSpeed; o.on = SW.handsOff.on(); o.agl = S.agl; o.v = S.v / GL.vTrim; SW.autopilot.stop(); SW.setSimSpeed(1); E.world.rivalThermals = real; E.liftAt = liftAt; return o;
  };`);
  const say = o =>
    `starts after ${o.began.toFixed(1)} s, ${[5, 10, 15, 20, 25]
      .filter(t => t in o.at)
      .map(t => `${o.at[t]}x at ${t} s`)
      .join(', ')}, ${(o.jump * 100).toFixed(1)}% a picture`;
  const a = H.run('idle(900, 32)');
  check(
    a.began > 1.5 && a.began < 3 && a.at[5] < 1.6 && a.at[10] < 3.6 && a.at[25] > 4 && a.most <= 5 && a.jump < 0.02,
    `hands off: ${say(a)}`
  );
  const steer = H.run(`idle(900, 24, t => press(...(t > 18 && t < 23 ? ['ArrowRight'] : [])))`);
  check(
    steer.at[18] > 3 && steer.at[21] === 1,
    `an input slows it down: ${steer.at[18]}x, then ${steer.at[19]}x, ${steer.at[20]}x, ${steer.at[21]}x`
  );
  const pull = H.run(`idle(900, 24, t => press(...(t > 18 ? ['ArrowDown'] : [])))`);
  check(pull.at[21] === 1, `pulling in too: ${pull.at[18]}x, then ${pull.at[21]}x`);
  const tap = H.run('(() => { let n = 0; return idle(900, 26, t => { if (t > 16 && !n++) SW.autopilot.tapped(); }); })()');
  check(tap.at[19] === 1 && tap.end === 1, `a tap slows it down, and it stays off: ${tap.at[16]}x, then ${tap.at[19]}x and ${tap.end}x`);
  const pick = H.run('(() => { let n = 0; return idle(1100, 14, t => { if (t > 10 && !n++) SW.setSimSpeed(10); }); })()');
  check(pick.end === 10 && !pick.on, `a picked speed stays: ${pick.end}x`);
  const low = H.run('idle(260, 40)');
  check(low.end === 1 && low.agl > 70, `near the ground it is back to ${low.end}x, ${low.agl.toFixed(0)} m over it`);
  const lift = H.run('idle(600, 20, undefined, 2)');
  check(lift.most < 1.6, `in lift it stays slow: at most ${lift.most.toFixed(1)}x`);
  const both = H.run(
    `(() => { SW.tryouts.set('cruise', true); let glide = false; const top = E.world.cloudBase - E.groundAt(0, -4000) - 200; const o = idle(top, 14, () => { glide = glide || SW.cruise.on(); }); SW.tryouts.set('cruise', false); return { ...o, glide }; })()`
  );
  check(
    both.glide && both.most > 8 && both.jump < 0.05,
    `near cloud base best glide takes over, up to ${both.most.toFixed(0)}x, ${(both.jump * 100).toFixed(1)}% a picture`
  );
  const under = H.run(
    `(() => { SW.tryouts.set('cruise', true); let glide = false; const o = idle(E.world.cloudBase - E.groundAt(0, -4000) - 700, 14, () => { glide = glide || SW.cruise.on(); }); SW.tryouts.set('cruise', false); return { ...o, glide }; })()`
  );
  check(!under.glide && under.on, `lower down it does not: glide ${under.glide}, ${say(under)}, ${under.agl.toFixed(0)} m over the ground`);
};
