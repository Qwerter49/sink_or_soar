// Fly actual Lookout launches. While the instructor holds the bar, try to interrupt each flight with keys, a tap and a speed change.
'use strict';
module.exports = (H, check) => {
  H.run(`
  const readOwn = readInput;
  function flightToField(stage, falconFlights) {
    SW.career.leave();
    SW.career.dev.jump(stage);
    if (stage === 'daily') store.set('career', JSON.stringify({ ...SW.career.progress(), falconFlights, flights: falconFlights + 2 }));
    const f = SW.career.begin();
    applyGlider(f.glider);
    store.set('windLevel', '1');
    resetRun();
    state = 'ready';
    wind.t = 0;
    gamePace = 1;
    if (stage !== 'daily') E.liftAt = () => 0;
    const lz = E.world.lz, house = E.world.places.redHouse;
    readInput = () => { input.pitch = SW.launchStance.need(); input.roll = clamp(-S.lB / 6, -1, 1); };
    for (let n = 0; n < 180; n++) flyStep(DT, 0);
    startLaunch();
    while (state === 'launch') flyStep(DT, 0);
    readInput = readOwn;
    const o = { wing: GL.key, upright: f.upright, first: -1, roof: Infinity, speeds: [], jump: 0, low: Infinity };
    let pace = 1, last = 1;
    seconds(60, t => {
      if (!f.upright && S.upright && t > 1) goProne();
      if (stage === 'daily') gamePace = 1.75;
      if (SW.ferry.on()) {
        if (o.first < 0) o.first = t;
        press('ArrowLeft', 'ArrowDown');
        SW.setSimSpeed(10);
        SW.autopilot.tapped();
      }
      const now = SW.autopilot.pace(), d = Math.hypot(S.pos.x - house.x, S.pos.z - house.z);
      o.roof = Math.min(o.roof, d);
      o.jump = Math.max(o.jump, Math.abs(Math.log(now / pace)));
      pace = now;
      if (S.airT > 5) o.low = Math.min(o.low, S.prox);
      if (last !== litSpeed) {
        o.speeds.push({ to: litSpeed, from: now, agl: S.agl / 0.3048, d, dive: S.ldT });
        last = litSpeed;
      }
      if (SW.ferry.released() || (!SW.career.guided() && t > 8)) return false;
    });
    const down = SW.ferry.approach(), dx = S.pos.x - lz.x, dz = S.pos.z - lz.z;
    Object.assign(o, {
      state, simSpeed, along: dx * down.x + dz * down.z, offset: dz * lz.hx - dx * lz.hz,
      agl: S.agl / 0.3048, dir: S.vdir.x * down.x + S.vdir.z * down.z, bank: bankNow(), released: SW.ferry.released()
    });
    press('ArrowRight');
    seconds(0.5);
    o.manual = input.roll > 0 && !SW.ferry.on();
    press();
    SW.autopilot.stop();
    E.liftAt = liftAt;
    return o;
  }`);
  for (const [stage, count] of [
    ['h2', 0],
    ['prone', 0],
    ['falcon', 0],
    ['daily', 4],
    ['daily', 5]
  ]) {
    const r = H.run(`flightToField('${stage}', ${count})`);
    if (count === 5) {
      check(r.state === 'flying' && r.first < 0 && r.manual, 'the sixth Falcon flight remains manual');
      continue;
    }
    const name = `${r.wing} ${r.upright ? 'upright' : 'prone'}`,
      [fast, house, low, final] = r.speeds;
    check(
      (r.upright ? r.first >= 0 && r.first < 0.05 : r.first > 1 && r.first < 1.1) &&
        r.speeds.map(s => s.to).join() === '20,5,2,1' &&
        fast.dive <= 0 &&
        house.from > 19 &&
        house.d < 15 &&
        r.roof < 5 &&
        Math.abs(low.from - 5) < 0.15 &&
        Math.abs(low.agl - 250) < 3 &&
        Math.abs(final.from - 2) < 0.1 &&
        r.jump < 0.16,
      `${name} smooth 20×, 5×, 2×, 1× over the farmhouse and field (${r.roof.toFixed(1)} m from roof)`
    );
    check(
      r.state === 'flying' &&
        r.low > 5 &&
        r.released &&
        r.simSpeed === 1 &&
        r.manual &&
        Math.abs(r.agl - 150) < 2 &&
        Math.abs(r.along) < 25 &&
        Math.abs(r.offset - 60) < 5 &&
        r.dir > 0.9 &&
        Math.abs(r.bank) < 6,
      `${name} level on downwind at ${r.agl.toFixed(1)} ft, ${r.offset.toFixed(1)} m beside target with full control`
    );
  }
};
