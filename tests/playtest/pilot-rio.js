/* Flies a glider from Rio's ramp to a landing on the beach of São Conrado, with the bar and the tap of a player: off the ramp, over the trees to the
   beach, turns over the surf until it is low, then the final along the sand into the wind, upright below 50 ft, and the flare.
   fly(run, shot, flying): flying: take over a glider in the air, near the beach. run(code) runs code in the game's own scope, shot(name) takes a picture (or does nothing). The site must be built, and no key held.
   Returns { ok, text, kind, x, z, highest, time, lowest }; ok: it landed on its feet, on the sand.
   fly() stands alone, because rio.cjs sends its text into the page. Used by: tests/playtest/rio.cjs, tests/rio.cjs, tests/rio-task.cjs. */
'use strict';
function fly(run, shot, flying = false) {
  run(`globalThis.RIO_FLYING = ${flying}`);
  run(`globalThis.RIO_PILOT = (() => {
    const LZ = SW.rio.LZ,
      UP = { x: 0.985, z: -0.174 }, // the way of the final: east along the beach, into the wind
      LOW = 60, // m: from here the final may begin
      DT = 1 / 60;
    const o = { phase: RIO_FLYING ? 'out' : 'launch', highest: 0, time: 0, lowest: 1e9 };
    if (!RIO_FLYING) { resetRun(); state = 'ready'; startLaunch(); }
    const clampTo = (v, m) => Math.max(-m, Math.min(m, v));
    // Towards a compass way (x, z), with at most this much of the bar
    function head(x, z, most) {
      const on = Math.atan2(S.vdir.x, -S.vdir.z), want = Math.atan2(x, -z);
      let off = want - on;
      off = Math.atan2(Math.sin(off), Math.cos(off));
      axes();
      const bank = Math.atan2(-_r.y, _u.y); // right wing down: above 0
      input.roll = clampTo(2.2 * (clampTo(1.1 * off, 0.55) - bank), most);
      return Math.abs(off);
    }
    function steer() {
      const P = S.pos, ahead = (P.x - LZ.x) * UP.x + (P.z - LZ.z) * UP.z, side = (P.z - LZ.z) * UP.x - (P.x - LZ.x) * UP.z, h = S.agl;
      input.pitch = 0;
      if (o.phase === 'out') {
        head(LZ.x - 120 - P.x, LZ.z + 60 - P.z, 0.7);
        input.pitch = 0.2;
        if (Math.hypot(LZ.x - 120 - P.x, LZ.z + 60 - P.z) < 90) o.phase = 'down';
      } else if (o.phase === 'down') { // rounds off the sand until it is low, each round left again at the western end
        const a = Math.atan2(P.z - (LZ.z + 60), P.x - (LZ.x - 120)), r = Math.hypot(P.z - (LZ.z + 60), P.x - (LZ.x - 120));
        const t = a + 1.57 + clampTo((r - 60) / 40, 1); // clockwise, seen from above
        const off = head(Math.cos(t), Math.sin(t), 0.9);
        input.pitch = h > 120 ? 0.35 : 0.1;
        if (h < LOW && ahead < -110 && S.vdir.x > 0.2 && off < 1) o.phase = 'final';
      } else if (o.phase === 'final') {
        head(UP.x * 60 - UP.z * -side * 1, UP.z * 60 - side, h < 4 ? 0.5 : 0.8);
        input.pitch = clampTo((h - 4 + ahead * 0.14) / 20, 0.6);
        if (input.pitch < 0) input.pitch = 0;
        if (h < 13) goUpright();
        if (h < 6) input.pitch = h < 2.4 ? -1 : 0;
      }
    }
    o.go = until => {
      for (let n = 0; n < 60 * 1200 && !until(o); n++) {
        o.time += DT; wind.t += DT; E.update(DT, 0); updateLaunchWind(DT); updateVG(DT);
        if (state === 'launch') {
          input.pitch = clampTo(0.12 + S.lA / 12, 1); input.roll = clampTo(-S.lB / 10, 1); stepLaunch(DT);
        } else if (state === 'flying') {
          if (o.phase === 'launch') { input.pitch = 0; input.roll = 0; if (S.airT > 4) o.phase = 'out'; }
          else steer();
          step(DT);
          o.highest = Math.max(o.highest, S.pos.y);
          if (o.phase === 'out') o.lowest = Math.min(o.lowest, S.agl);
          if (measureProx() < 0) { if (canLand()) land(); else crash(); }
        } else break;
      }
    };
    return o;
  })()`);
  const to = until => run(`RIO_PILOT.go(o => ${until})`);
  to(`o.phase === 'out' && S.airT > 9`);
  shot('fly-1-off');
  to(`o.phase !== 'out' || S.pos.z > 800`);
  shot('fly-2-glide');
  to(`o.phase !== 'out' && o.phase !== 'launch'`);
  shot('fly-3-over');
  to(`o.phase === 'final'`);
  shot('fly-4-final');
  to(`S.upright && S.agl < 7`);
  shot('fly-5-low');
  to('false');
  const r = JSON.parse(
    run(`JSON.stringify({ state, kind: S.landKind, why: crashCause, x: S.pos.x, z: S.pos.z, phase: RIO_PILOT.phase, highest: RIO_PILOT.highest,
      time: RIO_PILOT.time, lowest: RIO_PILOT.lowest, sand: SW.rioGround.sand(S.pos.x, S.pos.z), v: S.v, sink: S.vel.y })`)
  );
  r.ok = (r.state === 'landed' || r.state === 'finished') && r.sand > 0;
  r.text =
    `${r.ok ? 'landed on the beach' : 'NO LANDING'} (${r.state} ${r.ok ? r.kind : r.why}, ${r.phase}) at ${Math.round(r.x)}/${Math.round(r.z)} after ` +
    `${Math.round(r.time)} s, up to ${Math.round(r.highest)} m, never under ${Math.round(r.lowest)} m over the ground on the way, ${Math.round(r.sand)} m inside the sand`;
  return r;
}
module.exports = { fly };
