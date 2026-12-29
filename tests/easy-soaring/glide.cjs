// Fast glides (src/sim/glide-cruise.js)
'use strict';
module.exports = (H, check) => {
  /* A glide at 1600 m, far m short of thermal n and aim deg off it, over the valley.
     Returns when it began and ended (s), the most speed, and what it was flying to. */
  H.run(`SW.tryouts.set('cruise', true);
  const track0 = () => Math.atan2(S.vdir.x, -S.vdir.z), near0 = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
  const flashes = []; const flashWas = showFlash; showFlash = (t, k) => { flashes.push(t); flashWas(t, k); };
  const glide = (n, far, aim, speed, Y = 1500) => {
    E.liftAt = liftAt; inAir(0, 1500, -900);
    const f = thermal(n, Y), [x, z] = CORE(f, Y), dirs = [[0, -1], [0.7, -0.7], [-0.7, -0.7], [1, 0], [-1, 0], [0, 1]];
    // from the side with the most height over the ground
    const a = dirs.map(([dx, dz]) => ({ dx, dz, agl: Y - Math.max(...[0, 0.5, 1].map(q => E.groundAt(x - dx * far * q, z - dz * far * q))) })).sort((p, q) => q.agl - p.agl)[0];
    const c = Math.cos(aim * DEG), s = Math.sin(aim * DEG);
    placeFlying(new V3(a.dx * c - a.dz * s, 0, a.dx * s + a.dz * c), x - a.dx * far, Y, z - a.dz * far); state = 'flying'; S.airT = 30;
    flashes.length = 0;
    const o = { began: -1, ended: -1, most: 1, agl: a.agl, to: [], y0: Y };
    seconds(0.1);
    if (speed > 1) SW.setSimSpeed(speed);
    seconds(80, t => {
      const on = SW.cruise.on();
      if (on && o.began < 0) o.began = t;
      if (!on && o.began >= 0) { o.ended = t; return false; }
            const now = SW.cruise.to();
      if (on && now && o.to[o.to.length - 1] !== now.of) o.to.push(now.of);
      o.most = Math.max(o.most, simSpeed);
    });
    press();
    const last = SW.cruise.to();
    return { ...o, said: flashes.slice(-1)[0], w: last && last.w, left: last ? Math.hypot(last.x - S.pos.x, last.z - S.pos.z) - last.r : null, sim: simSpeed, state, agl2: S.agl };
  };`);
  const say = r =>
    `starts after ${r.began.toFixed(1)} s, up to ${r.most}x, ends ${(r.ended - r.began).toFixed(1)} s later, "${r.said}", ${r.left === null ? 'nothing ahead' : `${r.left.toFixed(0)} m from it`}, ${r.agl2.toFixed(0)} m over the ground`;
  let there = 0;
  for (const n of [1, 2, 3])
    for (const [far, aim, speed] of [
      [2500, 0, 1],
      [3000, 8, 10],
      [3000, -8, 20]
    ]) {
      const r = H.run(`glide(${n}, ${far}, ${aim}, ${speed})`),
        most = speed === 1 ? 20 : speed;
      if (/GOOD LIFT/.test(r.said)) there++;
      check(
        r.began >= 0 &&
          (speed > 1 ? r.began < 0.5 : r.began > 2) &&
          (r.ended > r.began || r.left !== null) &&
          (r.sim === 1 || r.ended < 0) &&
          r.most <= most &&
          r.most > most / 2 &&
          r.state === 'flying' &&
          r.agl2 > 150,
        `${speed === 1 ? 'by itself' : speed + 'x picked'}, ${far} m out, ${aim} deg off, wind ${n}: ${say(r)}`
      );
    }
  check(there >= 4, `${there} of 9 glides end at good lift`);
  const low = H.run(
    `inAir(0, E.groundAt(0, -4000) + 220, -4000); E.liftAt = () => 0; (() => { let on = false; seconds(8, () => { on = on || SW.cruise.on(); }); return on; })()`
  );
  check(!low, 'low over the ground it does not start by itself');
  const valley = H.run(`inAir(0, E.groundAt(0, -4000) + 700, -4000); SW.setSimSpeed(20); (() => {
    let on = false;
    seconds(40, () => { if (on && !SW.cruise.on()) return false; on = on || SW.cruise.on(); });
    E.liftAt = liftAt;
    return { on, agl: S.agl, sim: simSpeed };
  })()`);
  check(
    valley.on && valley.agl > 150 && valley.sim === 1,
    `20x down into the valley: back to ${valley.sim}x ${valley.agl.toFixed(0)} m over it`
  );
  // toward one thermal, then a turn to another heading: something else is next
  const other = H.run(`glide(1, 3000, 0, 1); (() => {
    const at0 = S.pos.clone(), d = S.vdir.clone().setY(0).normalize();
    inAir(at0.x - d.x * 2500, 1450, at0.z - d.z * 2500, d.x, d.z);
    E.liftAt = () => 0; SW.setSimSpeed(5); seconds(1);
    const was = SW.cruise.to() && SW.cruise.to().of, at = track0();
    seconds(12, () => { const d = Math.abs(near0(track0() - at)); press(...(d < 1.4 ? ['ArrowLeft'] : [])); });
    press(); seconds(6);
    E.liftAt = liftAt;
    return { was, now: SW.cruise.to() && SW.cruise.to().of, turned: Math.abs(near0(track0() - at)) / DEG };
  })()`);
  check(
    other.turned > 50 && other.was !== other.now,
    `turned ${other.turned.toFixed(0)} deg away: it flies to another thermal (${other.was} then ${other.now})`
  );
  const stop = H.run(
    `glide(1, 2500, 0, 1); inAir(0, 1700, -900); E.liftAt = () => 0; SW.setSimSpeed(10); seconds(1); SW.autopilot.stop(); (() => { let on = false; seconds(8, () => { on = on || SW.cruise.on(); }); E.liftAt = liftAt; return { on, sim: simSpeed }; })()`
  );
  check(!stop.on && stop.sim === 1, 'stopped by hand it stays off');
  const off = H.run(`SW.tryouts.set('cruise', false); glide(1, 2500, 0, 1).began`);
  check(off < 0, 'switched off, it never starts');
};
