// The glide near cloud base that aims at the next big cloud (AIM in src/sim/glide-cruise.js)
'use strict';
module.exports = (H, check) => {
  /* Four big clouds round the start: a at 15 deg to the right, b 45 right, c 30 left, and a weak one straight ahead that makes no cloud. hands(t): the
     bar to the side, t s after the start of the glide. Returns the track over time and where it flew to. */
  H.run(`SW.tryouts.set('cruise', true); SW.tryouts.set('guide', false); SW.tryouts.set('ride', true); steering.by = () => 'touch';
  const side = p => { touch.active = p !== 0; touch.x0 = touch.y0 = touch.y = touch.x = 0; touch.x = 220 * p; };
  const fly = (under, hands = () => 0, secs = 14, list = [['a', 15, 5000, 1], ['b', 45, 5000, 1], ['c', -30, 5000, 1], ['low', 0, 4000, 0]]) => {
    SW.autopilot.stop(); side(0); press(); wind.level = 0; const base = E.world.cloudBase;
    inAir(0, base - under, -2500); S.airT = 0; const x0 = S.pos.x, z0 = S.pos.z, real = E.world.rivalThermals;
    E.world.rivalThermals = () => list.map(([key, a, d, cloud]) => ({ key, x: x0 + d * Math.sin(a * DEG), z: z0 - d * Math.cos(a * DEG), r: 150, w: 3, top: cloud ? base : base - 700, g0: 0, lk: 0 }));
    E.liftAt = () => 0; const flashes = [], flash = showFlash; showFlash = t => { flashes.push(t); };
    seconds(0.3); S.airT = 30;
    const o = { began: -1, ended: -1, names: '', turn: 0, bank: 0, best: 1e9, jump: 0 }; let was = null, pace = 1, h0 = 0;
    const name = () => { const t = SW.cruise.to(); if (!t) return '-'; const k = E.world.rivalThermals().find(q => Math.hypot(q.x - t.x, q.z - t.z) < 200); return k ? k.key : '?'; };
    seconds(secs, t => {
      const on = SW.cruise.on(), h = Math.atan2(S.vdir.x, -S.vdir.z), now = SW.autopilot.pace();
      if (on && o.began < 0) o.began = t;
      if (o.began >= 0) side(hands(t - o.began));
      if (!on && o.began >= 0 && o.ended < 0) o.ended = t - o.began;
      if (on) { const n = name(); if (!o.names.endsWith(n) && (o.names || n !== '-')) o.names += n; if (was !== null) o.turn = Math.max(o.turn, Math.abs(h - was - Math.round((h - was) / 2 / Math.PI) * 2 * Math.PI) * 60 / DEG); o.bank = Math.max(o.bank, Math.abs(bankNow())); }
      o.jump = Math.max(o.jump, Math.abs(Math.log(now / pace))); pace = now; was = h;
      for (const q of E.world.rivalThermals()) if (q.key === 'a') o.best = Math.min(o.best, Math.hypot(S.pos.x - q.x, S.pos.z - q.z));
    });
    side(0); o.heading = Math.atan2(S.vdir.x, -S.vdir.z) / DEG; o.flashes = flashes.join(' / '); showFlash = flash; E.world.rivalThermals = real; E.liftAt = liftAt; return o;
  };`);
  const say = o =>
    `to ${o.names}, heading ${o.heading.toFixed(0)}, bank ${o.bank.toFixed(0)}, ${o.turn.toFixed(0)} deg/s on the screen, ${o.ended < 0 ? 'goes on' : `ends after ${o.ended.toFixed(1)} s`}, "${o.flashes}"`;
  const a = H.run('fly(200)');
  check(
    a.began > 0 && a.names === 'a' && a.ended < 0 && a.heading > 8 && a.heading < 25 && a.bank < 13 && a.turn < 30,
    `near cloud base it turns gently: ${say(a)}`
  );
  const low = H.run('fly(900)');
  check(low.names === '' && Math.abs(low.heading) < 6, `900 m under it, it flies straight on: ${say(low)}`);
  const push = 't => t > 4 && t < 4.4 ? ';
  const right = H.run(`fly(200, ${push} 0.8 : 0)`);
  check(right.names === 'ab' && right.ended < 0 && right.heading > 35 && /RIGHT/.test(right.flashes), `a push to the right: ${say(right)}`);
  const left = H.run(`fly(200, ${push} -0.8 : 0)`);
  check(left.names === 'ac' && left.ended < 0 && left.heading < -20 && /LEFT/.test(left.flashes), `a push to the left: ${say(left)}`);
  const back = H.run('fly(200, t => t > 4 && t < 4.4 ? 0.8 : t > 7 && t < 7.4 ? -0.8 : 0)');
  check(back.names === 'aba' && back.ended < 0, `right, then left: ${say(back)}`);
  const tap = H.run("fly(200, t => (t > 4 && t < 4.25 ? press('ArrowRight') : press(), 0))");
  check(tap.names === 'ab' && tap.ended < 0, `a tap on a key: ${say(tap)}`);
  const none = H.run(`fly(200, ${push} 0.8 : 0, 12, [['a', 15, 5000, 1]])`);
  check(none.names === 'a' && none.ended < 0 && /NO CLOUD/.test(none.flashes), `none on that side: ${say(none)}`);
  const firm = H.run('fly(200, t => t > 4 && t < 6.5 ? 1 : 0, 14)');
  check(firm.ended > 5 && firm.ended < 7.5 && firm.turn < 200, `a long firm push takes over: ${say(firm)}`);
  const nudge = H.run(`fly(200, ${push} 0.2 : 0)`);
  check(nudge.names === 'a', `a thumb that drifts changes nothing: ${say(nudge)}`);
  const there = H.run('fly(200, () => 0, 45)');
  check(there.best < 150, `it gets to the cloud (${there.best.toFixed(0)} m from its middle): ${say(there)}`);
};
