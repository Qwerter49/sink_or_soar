// What a turn costs in height, over Lookout in still air (npm run turns): a normal thermal circle sinks about as it would level, a steep one much more,
// and a hard turn held at full roll slips: it goes round slower and drops faster, until the bar is pushed out a little (turnSink and hardTurnSlip, src/sim/flight.js).
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const check = (ok, what) => {
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', what);
};
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); E.liftAt = () => 0;
  // Holds a bank (deg; 0 = level, null = full roll) for 25 s with the bar at pull. Over the last 15 s: { bank, sink (ft/min), turn (deg/s), slip }
  var tTurn = (key, want, pull = 0) => { applyGlider(key); resetRun(); startAirborne('l2000'); if (SW.tow && SW.tow.on) SW.tow.release(); S.pos.y += 1500;
    let y = 0, was = 0, bank = 0, turn = 0, slip = 0; const N = 900;
    for (let i = 0; i < 1620; i++) { axes(); const b = Math.atan2(-_r.y, _u.y) / DEG;
      input.pitch = i < 120 ? 0 : pull; input.roll = i < 120 || want === 0 ? 0 : want === null ? 1 : clamp(want / (GL.bankMax / DEG) + 0.05 * (want - b), -0.3, 1);
      wind.t += 1 / 60; E.update(1 / 60, 0); step(1 / 60);
      const h = Math.atan2(S.vdir.x, -S.vdir.z);
      if (i === 1620 - N) y = S.pos.y;
      if (i > 1620 - N) { bank += b / N; slip += (S.slip || 0) / N; turn += Math.abs(Math.atan2(Math.sin(h - was), Math.cos(h - was))) / DEG / (N / 60); }
      was = h; }
    return { bank, sink: ((y - S.pos.y) / (N / 60)) * 196.85, turn, slip }; };`);
for (const key of ['falcon', 'sport', 'gecko', 'rx', 't3']) {
  const turn = (...a) => H.run(`tTurn('${key}', ${a.map(x => JSON.stringify(x)).join(', ')})`),
    level = turn(0),
    [t30, t40, t60] = [30, 40, 60].map(b => turn(b)),
    full = turn(null),
    say = t => `${t.sink.toFixed(0)} ft/min at ${t.bank.toFixed(0)} deg`;
  check(
    t30.sink < level.sink * 1.3 && t40.sink < level.sink * 1.45,
    `${key}: a thermal circle stays cheap: level ${level.sink.toFixed(0)}, ${say(t30)}, ${say(t40)}`
  );
  check(t60.sink > level.sink * 2.5, `${key}: a steep one does not: ${say(t60)}`);
  check(
    full.sink > level.sink * 3.5 && full.slip > 0.5,
    `${key}: full roll slips: ${say(full)}, ${(((full.sink / 60) * 360) / full.turn).toFixed(0)} ft a circle`
  );
  if (key === 'falcon') continue; // (pushed out this steep it stalls)
  const out = turn(null, -0.2);
  check(
    out.sink < full.sink && out.turn > full.turn * 1.1,
    `${key}: a little push out tightens it: ${out.turn.toFixed(0)} deg/s for ${full.turn.toFixed(0)}, ${say(out)}`
  );
}
process.exit(bad ? 1 : 0);
