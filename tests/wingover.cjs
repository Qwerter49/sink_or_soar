// Fly real dive entries over Lookout in still air. Measure the wing the pilot sees (S.q) as well
// as the simulated bank, including the handoff back to normal flight. Run with npm run wingover.
'use strict';
const assert = require('node:assert/strict');
const H = require('./harness.cjs')(process.argv[2]);
assert.deepEqual(H.errors, []);
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); E.liftAt = () => 0;`);

function flyWingover({ key, vg = 0.25, roll = 1, push = 1, hz = 60, dive = 8, keyboard = false, link = false, speed = 1 }) {
  applyGlider(key);
  resetRun();
  startAirborne('l2000');
  if (SW.tow && SW.tow.on) SW.tow.release();
  if (vgOn()) {
    vgS.v = vgS.target = vg;
    applyVG();
  }
  S.pos.y += 1000;
  simSpeed = speed;
  const dt = 1 / hz;
  function fly(p, r) {
    if (keyboard) {
      Object.assign(keys, { KeyS: p > 0, KeyW: p < 0, KeyD: r > 0, KeyA: r < 0 });
      readInput(dt);
    } else Object.assign(input, { pitch: p, roll: r, kb: false });
    wind.t += dt;
    E.update(dt, 0);
    step(dt);
    axes();
  }
  for (let i = 0; i < 6 * hz; i++) fly(0, 0);
  for (let i = 0; i < dive * hz; i++) fly(1, 0);

  const prev = S.q.clone(),
    delta = new THREE.Quaternion(),
    last = new THREE.Quaternion();
  let peak = 0,
    crest = 0,
    bank = 0,
    maxStep = 0,
    maxChange = 0,
    deepRoll = 0,
    heading = 0,
    side = 1,
    climbed = false,
    upset = false;
  const hold = link ? 11 : keyboard ? 3.2 : 2.65;
  for (let i = 0; i < (hold + 4) * hz; i++) {
    if (WO.on && WO.gam > 15 * DEG) climbed = true;
    if (link && climbed && WO.gam < -25 * DEG && S.v > woVEntry()) {
      side *= -1;
      climbed = false;
    }
    const held = i < hold * hz;
    fly(held ? -push : 0, held ? side * roll : 0);
    bank = Math.atan2(-_r.y, _u.y) / DEG;
    delta.copy(prev).invert().multiply(S.q);
    if (WO.on || !held) {
      maxStep = Math.max(maxStep, prev.angleTo(S.q) / DEG);
      maxChange = Math.max(maxChange, delta.angleTo(last) / DEG);
    }
    // Far over, the body's own roll rate, deg/s, and how far the heading has come round
    if (WO.on && Math.abs(WO.phi) > 70 * DEG) deepRoll = Math.max(deepRoll, (Math.abs(2 * delta.z) * hz) / DEG);
    if (WO.on && held) heading = Math.max(heading, WO.turned / DEG);
    last.copy(delta);
    prev.copy(S.q);
    if (WO.on) {
      peak = Math.max(peak, Math.abs(WO.phi) / DEG);
      if (Math.abs(WO.gam) < 3 * DEG) crest = Math.max(crest, bank * Math.sign(roll));
    }
    if (S.stalled || S.spin || S.loopOn || S.rollOn || S.pdT > 0) upset = true;
  }
  simSpeed = 1;
  return {
    points: FF.woPoints,
    peak,
    crest,
    bank,
    maxStep,
    maxChange,
    deepRoll,
    heading,
    upset,
    active: WO.on,
    count: score.wos || 0,
    chain: WO.chain
  };
}

H.run(flyWingover.toString());
assert.deepEqual(
  [75, 90, 120].map(bank => H.run(`wingoverPoints(300, ${bank} * DEG)`)),
  [250, 300, 400]
);
const fly = opts => {
  const result = H.run(`flyWingover(${JSON.stringify(opts)})`);
  console.log(
    JSON.stringify(opts),
    'peak',
    result.peak.toFixed(1),
    'crest',
    result.crest.toFixed(1),
    'chain',
    result.chain,
    'max change',
    result.maxChange.toFixed(2),
    'deep roll',
    result.deepRoll.toFixed(0),
    'heading',
    result.heading.toFixed(0)
  );
  return result;
};
for (const [key, limit] of [
  ['sport', 145],
  ['gecko', 140],
  ['rx', 179],
  ['t3', 179]
]) {
  for (const opts of [
    { roll: 1, vg: 0, hz: 30 },
    { roll: -1, vg: 1, hz: 120 },
    { roll: 1, keyboard: true },
    { roll: -1, speed: 2 }
  ]) {
    const f = fly({ key, ...opts });
    assert.ok(f.peak >= limit - 3 && f.peak <= limit + 1e-6);
    assert.ok(f.crest > limit * 0.9, 'peak bank should carry through the crest on the commanded side');
    assert.ok(!f.upset && !f.active && Math.abs(f.bank) < 2, 'release should recover to level flight');
    assert.equal(f.count, 1);
    assert.equal(f.points, Math.round((f.peak * 40) / 90));
    assert.ok(f.deepRoll < 125 && f.heading > 110, 'it carves round over the top, it does not snap over and back');
    const hz = opts.hz || 60;
    assert.ok(f.maxStep * hz < 220 && f.maxChange * hz < 55, 'no abrupt rotation or reversal');
  }
  const gentle = fly({ key, roll: 0.8, push: 0.7 });
  const slower = fly({ key, dive: 2.5 });
  for (const f of [gentle, slower]) assert.ok(f.count === 1 && f.peak < limit - 4, 'depth should depend on the bar and entry speed');
  const linked = fly({ key, link: true });
  assert.ok(linked.chain >= 3 && !linked.upset && !linked.active, 'opposite banks should link and recover cleanly');
  assert.ok(linked.maxChange < 0.75, 'smooth changes of direction at 60 Hz');
}
const falcon = fly({ key: 'falcon' });
assert.ok(falcon.peak > 62 && falcon.peak <= 115 && !falcon.upset && !falcon.active);
