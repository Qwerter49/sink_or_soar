/* Pictures of the instrument on the bar and of the VG rope (docs/VARIO.md), on any graphics level. A pilot climbs in a real thermal near launch, going
   by the core that the THERMAL NAV marks.
   Run: xvfb-run -a node vario.cjs <game folder> <picture folder> [level: max, ultra, high, low or phone] [side: left or right] [kind: thermal or classic]
          [what: all, thermal, trigger, mount, moved, task or rope] [glider: rx, sport or falcon]     (set up: PLAYTEST.md)
     trigger   the helmet cam with the trigger on its side squeezed a quarter, half, three quarters and all the way
     mount     its pod on the corner of the control frame, from ahead and above, from the side and from behind; then the helmet cam looking straight ahead, with
               the bar at trim, pulled in a quarter and half, and pushed out
     moved     the same with the instrument moved about, as with the buttons of DEV > VARIO: a bad place, to see that its pod follows
     thermal   the helmet cam in the climb, then the look at the instrument
     task      the look at it on a cross-country flight, gliding to the first turnpoint
     rope      the VG rope from the side, loose and at full VG, and in the helmet cam
   On Max one of them takes about a minute, so run them side by side. Uses: playtest.cjs. */
'use strict';
const { start } = require('./playtest.cjs');
const [root, out, level = 'high', side = 'left', kind = 'thermal', what = 'all', glider = 'rx'] = process.argv.slice(2),
  phone = level === 'phone';
const P = start({
  root,
  out,
  width: 960,
  height: 540,
  gfx: phone ? 'phone' : 'full',
  level: phone ? null : level,
  seed: 3,
  saved: { glider, windLevel: 1, cam: 'helmet', varioSide: side, varioKind: kind, mode: what === 'task' ? 'xs3' : 'free' }
});
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));

/* An autopilot on top of the keys: autoBank (deg, right +; null: off) is held, or, with byCore, the turn opens while the marked core lies ahead.
   toThermal(): puts the glider beside the strongest lift within 2.5 km, 400 m up. */
P.run(`var autoBank = null, byCore = false, keysInput = readInput;
  readInput = dt => { keysInput(dt); if (autoBank === null) return; const C = SW.computer; let bank = autoBank;
    if (byCore && C.core && C.core.pull > 0.05) { const x = C.core.x - S.pos.x, z = C.core.z - S.pos.z, a = Math.atan2(x, -z) - Math.atan2(S.vdir.x, -S.vdir.z); bank = Math.cos(a) > 0.62 && Math.hypot(x, z) > 30 ? 8 : 28; }
    input.roll = clamp((bank - C.bank() / DEG) * 0.05, -1, 1); input.pitch = 0; };
  var toThermal = () => { let best = null, top = 0; const p = new V3(); for (let i = 0; i < 5000; i++) { p.set(S.pos.x + (Math.random() - 0.5) * 5000, 0, S.pos.z + (Math.random() - 0.5) * 5000); p.y = E.groundAt(p.x, p.z) + 400;
    const w = E.liftAt(p); if (w > top) { top = w; best = p.clone(); } } S.pos.copy(best); S.pos.x += 60; SW.computer.reset(); return top; };`);
const look = on => (on ? P.down : P.up)(side === 'left' ? 'KeyQ' : 'KeyE');
const name = s => [level, s, side, kind, glider].join('-');

P.tick(0.1);
P.run("startAirborne('l2000')");
P.tick(0.5);
P.down('Space'); // let go of the tug
P.up('Space');
P.tick(1);
if (what === 'all' || what === 'thermal') {
  console.log(`thermal of ${P.run('toThermal()').toFixed(1)} m/s`);
  P.run('autoBank = 24; byCore = true');
  P.tick(75);
  P.shot(name('climbing'));
  look(true);
  P.tick(1.2);
  P.shot(name('thermal'));
  look(false);
  const c = JSON.parse(P.run('JSON.stringify([SW.computer.thermal && SW.computer.thermal.avg, S.vario])'));
  console.log(`climb in it ${c.map(v => (v === null ? '-' : v.toFixed(1))).join(', now ')} m/s`);
}
if (what === 'trigger') {
  P.run('autoBank = 0; pad.on = true');
  for (const part of [0, 0.25, 0.5, 0.75, 1]) {
    P.run(`pad.trig[${side === 'left' ? 0 : 1}] = ${part}`);
    P.tick(1);
    P.shot(name(`trigger-${part * 100}`));
  }
}
if (what === 'mount' || what === 'moved') {
  const m = side === 'left' ? -1 : 1; // (m: right, up, ahead of the hang point)
  P.run("autoBank = 0; camMode = 'chase'");
  if (what === 'moved') P.run("SW.vario.move('up', 3); SW.vario.move('out', -4); SW.vario.move('tilt', 20); SW.vario.move('lean', 30)");
  P.tick(2);
  P.shot(name(what + '-photo'), { at: [m * 0.35, -0.35, 2.1], look: [m * 0.2, -1.75, 0.45], fov: 52 });
  P.shot(name(what + '-side'), { at: [m * 2.6, -1.3, 1.1], look: [m * 0.6, -1.75, 0.8], fov: 34 });
  P.shot(name(what + '-behind'), { at: [m * 0.1, -1.1, -0.9], look: [m * 0.6, -1.8, 1], fov: 52 });
  P.run("camMode = 'helmet'; var pull = 0, pulled = 0, wings = readInput; readInput = dt => { wings(dt); input.pitch = pulled = lerp(pulled, pull, Math.min(1, dt * 8)); }");
  for (const [to, words] of [
    [0, 'trim'],
    [0.25, 'quarter-in'],
    [0.5, 'half-in'],
    [-1, 'pushed-out']
  ]) {
    P.run(`pull = 0`);
    P.tick(2);
    P.run(`pull = ${to}`);
    P.tick(1.6);
    P.shot(name(what + '-' + words));
  }
}
if (what === 'task') {
  P.run('autoBank = 0; elapsed = SW.xc.START_T + 1');
  P.tick(25, () =>
    P.run(
      '(() => { const t = SW.xc.target(); if (!t) return true; const a = Math.atan2(t.x - S.pos.x, -(t.z - S.pos.z)) - Math.atan2(S.vdir.x, -S.vdir.z); autoBank = clamp(Math.atan2(Math.sin(a), Math.cos(a)) / DEG, -25, 25); return false; })()'
    )
  );
  look(true);
  P.tick(1.2);
  P.shot(name('task'));
}
if (what === 'all' || what === 'rope') {
  P.run('byCore = false; autoBank = 0');
  for (const vg of [0, 1]) {
    P.run(`setVG(${vg})`);
    P.tick(4);
    P.run("camMode = 'chase'");
    P.tick(0.05);
    P.shot(name(vg ? 'rope-full' : 'rope-loose'), { at: [2.7, -1.2, 0.5], look: [0.55, -1.95, -0.45], fov: 42 });
    P.run("camMode = 'helmet'");
    P.tick(0.3);
  }
  P.tick(1.5, () => (P.run('camLook.mouse = true; camLook.yaw = 0.5; camLook.pit = -0.3'), false));
  P.shot(name('rope-helmet'));
}
