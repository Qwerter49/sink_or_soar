/* Flies a glider off the cliff across from Wilson Arch (docs/MOAB.md), with the bar of a player: straight at the opening, down to its height, through it, then left across the highway to
   the field, or with a glider that does not get so far, straight on to the one by the road. fly(run, shot, side): side: m to the right of the middle it aims at (0: through; 20 and more: at the rock). run(code) runs code in the game's own scope, shot(name) takes a
   picture (or does nothing). The world must be loaded. Returns { ok, through, text, state, why, x, z, off, time, arch: [s, t, height over the floor] as it came to the opening }.
   fly() stands alone, because wilson.cjs sends its text into the page. Used by: tests/playtest/wilson.cjs, tests/wilson.cjs. */
'use strict';
function fly(run, shot, side = 0) {
  run(`globalThis.ARCH_SIDE = ${side}; globalThis.ARCH_PILOT = (() => {
    resetRun();
    const A = SW.wilsonArch, weak = ['gecko', 'sport'].includes(GL.key) && wind.level > 0, LZ = weak ? SW.wilson.ROAD : SW.wilson.LZ, DT = 1 / 60, o = { LZ, phase: 'launch', time: 0, before: SW.wilson.through(), arch: null, log: [] };
    state = 'ready'; startLaunch();
    const clampTo = (v, m) => Math.max(-m, Math.min(m, v));
    function head(x, z, most) {
      let off = Math.atan2(x, -z) - Math.atan2(S.vdir.x, -S.vdir.z);
      off = Math.atan2(Math.sin(off), Math.cos(off));
      axes();
      input.roll = clampTo(2.2 * (clampTo(1.1 * off, 0.55) - Math.atan2(-_r.y, _u.y)), most);
      return Math.abs(off);
    }
    const AIM = 1887; // m above the sea: the height to come through at
    function steer() {
      const P = S.pos, [s, t] = A.toArch(P.x, P.z);
      input.pitch = 0;
      if (o.phase === 'arch') {
        // to a point before the opening first, then along its middle line
        const [x, z] = A.fromArch(ARCH_SIDE, t > 70 ? 45 : t - 40);
        head(x - P.x, z - P.z, 0.9);
        const left = Math.max(8, t - 8), want = (P.y - AIM) / left; // the way down it still needs, m per m
        input.pitch = clampTo((want - 0.085) * 9, 0.95);
        if (t < 4 && !o.arch) o.arch = [s, t, P.y];
        if (t < -22) o.phase = 'field';
      } else {
        const off = head(LZ.x - P.x, LZ.z - P.z, 0.9), d = Math.hypot(LZ.x - P.x, LZ.z - P.z);
        input.pitch = S.agl < 12 ? 0 : clampTo((S.agl / Math.max(d, 20) - 0.1) * 6, 0.7);
        if (S.agl < 13) goUpright();
        if (S.agl < 6) input.pitch = S.agl < 2.4 ? -1 : 0;
      }
    }
    o.go = until => {
      for (let n = 0; n < 60 * 300 && !until(o); n++) {
        o.time += DT; wind.t += DT; E.update(DT, DT); updateLaunchWind(DT); updateVG(DT);
        if (state === 'launch') {
          input.pitch = clampTo(0.12 + S.lA / 12, 1); input.roll = clampTo(-S.lB / 10, 1); stepLaunch(DT);
        } else if (state === 'flying') {
          if (o.phase === 'launch') { input.pitch = 0; input.roll = 0; if (S.airT > 2) o.phase = 'arch'; }
          else steer();
          step(DT);
          if (measureProx() < 0) { if (canLand()) land(); else crash(); }
        } else break;
      }
    };
    return o;
  })()`);
  const to = until => run(`ARCH_PILOT.go(o => ${until})`);
  to(`state === 'flying' && S.airT > 2`);
  shot('fly-1-off');
  to(`o.phase === 'arch' && SW.wilsonArch.toArch(S.pos.x, S.pos.z)[1] < 110`);
  shot('fly-2-ahead');
  to(`o.phase === 'arch' && SW.wilsonArch.toArch(S.pos.x, S.pos.z)[1] < 24`);
  shot('fly-3-mouth');
  to(`o.phase === 'field'`);
  shot('fly-4-through');
  to(`S.upright && S.agl < 7`);
  shot('fly-5-low');
  to('false');
  const r = JSON.parse(
    run(`JSON.stringify({ state, why: crashCause, through: SW.wilson.through() - ARCH_PILOT.before, x: S.pos.x, z: S.pos.z, time: ARCH_PILOT.time, arch: ARCH_PILOT.arch,
      kind: S.landKind, off: Math.hypot(S.pos.x - ARCH_PILOT.LZ.x, S.pos.z - ARCH_PILOT.LZ.z) })`)
  );
  r.ok = (r.state === 'landed' || r.state === 'finished') && r.through === 1;
  r.text =
    `${r.through ? 'through the arch' : 'NOT through'}${r.arch ? ` (${r.arch[0].toFixed(1)} m off its middle, at ${r.arch[2].toFixed(1)} m)` : ''}, then ${r.state} ` +
    `${r.state === 'crashed' ? r.why : r.kind} at ${Math.round(r.x)}/${Math.round(r.z)}, ${Math.round(r.off)} m from the target, after ${Math.round(r.time)} s`;
  return r;
}
module.exports = { fly };
