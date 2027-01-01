/* The instrument on the bar and the VG rope (docs/VARIO.md): the triggers and keys that look at it, on both sides, and that the look follows how far
   a trigger is squeezed; that the triggers leave the VG alone; the numbers of the flight computer; that a pilot who turns toward the core it marks
   climbs better than one who holds a steady turn; and the rope's length and lie.
   Run: node tests/vario.cjs           everything, both sites at once (about 25 s)
        node tests/vario.cjs lookout   one site */
'use strict';
const site = process.argv[2];
if (!site) {
  const { spawn } = require('child_process');
  let bad = 0;
  for (const s of ['lookout', 'hensons'])
    spawn(process.execPath, [__filename, s], { stdio: 'inherit' }).on('exit', code => {
      if (code) bad = 1;
      process.exitCode = bad;
    });
  return;
}
Date.now = () => 1766600000000; // (the thermals north of Lookout start from the clock too: this way every run has the same sky)
const H = require('./harness.cjs')(undefined, 3, true);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const check = (what, v, lo, hi) => {
  if (v >= lo && v <= hi) return;
  bad++;
  console.error(`${site}: ${what}: ${v}, should be ${lo} to ${hi}`);
};

// A controller whose triggers the test squeezes, and the glider in the air over launch in the helmet cam.
const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
global.navigator.getGamepads = () => [{ connected: true, mapping: 'standard', id: 'test', axes: [0, 0, 0, 0], buttons }];
H.run(`store.set('mode','free'); mode='free'; worldKey='${site}'; if (E.world.key !== '${site}') E.loadWorld('${site}');
  applyGlider('sport'); freshRun(); startAirborne('l2000'); SW.tow.on = false; camMode = 'helmet'; padStart(padPick());
  // f frames of flying and looking, as main-loop.js does them
  var show = f => { for (let i = 0; i < f; i++) { const dt = 1 / 60; padTick(); updateVG(dt); wind.t += dt; elapsed += dt; step(dt); SW.computer.step(); glider.position.copy(S.pos); glider.quaternion.copy(S.q);
    S.pose = 1; poseOwnPilot(dt, 0); updateCamera(dt); SW.vgRope.frame(dt); } };
  // how much of the view's height the glass fills if you look straight at it, and how far from the middle of the view its middle is (1: the upper edge; as an
  // angle, because the look begins with the instrument outside the view)
  var seen = () => { const P = SW.vario.place(), half = camera.fov * DEG / 2, to = new V3(0, 0.006, 0).applyMatrix4(P.m).applyMatrix4(glider.matrixWorld).sub(camera.position);
    return { tall: P.h / to.length() / (2 * Math.tan(half)), off: camera.getWorldDirection(new V3()).angleTo(to) / half }; };`);
const squeeze = (lt, rt) => {
  buttons[6].value = lt;
  buttons[7].value = rt;
  buttons[6].pressed = lt > 0.5;
  buttons[7].pressed = rt > 0.5;
};

/* 1. Looking at it. */
for (const kind of ['classic', 'thermal'])
  for (const side of ['left', 'right']) {
    H.run(`Object.assign(SW.vario, { kind: '${kind}', side: '${side}' })`);
    const mine = side === 'left' ? [1, 0] : [0, 1],
      name = `${kind}, ${side}`;
    squeeze(0, 0);
    H.run('show(60)');
    check(`${name}: nothing squeezed, looking`, H.run('SW.vario.looking'), 0, 0);
    const fov = H.run('camera.fov');
    squeeze(...mine);
    H.run('show(60)');
    const s = H.run('seen()');
    check(`${name}: the glass fills this much of the view`, s.tall, 0.6, 0.72);
    check(`${name}: and stands in its middle`, s.off, 0, 0.02);
    // a tenth more of the trigger at a time: the glass comes evenly nearer to the middle of the view and grows evenly
    const steps = [];
    for (let t = 0; t <= 10; t++) {
      const v = 0.04 + 0.092 * t; // (LOOK.slack to LOOK.full)
      squeeze(mine[0] * v, mine[1] * v);
      H.run('show(60)');
      steps.push({ ...H.run('seen()'), looking: H.run('SW.vario.looking') });
    }
    const all = steps[10].tall / steps[0].tall;
    for (let t = 1; t <= 10; t++) {
      const [a, b] = [steps[t - 1], steps[t]];
      check(`${name}: looking with the trigger at ${t} tenths`, b.looking, t / 10 - 0.01, t / 10 + 0.01);
      check(
        `${name}: how much nearer to the middle tenth ${t} brings the glass, of all the way`,
        (a.off - b.off) / steps[0].off,
        0.01,
        0.2
      );
      check(`${name}: how much bigger it makes it, of all the zoom`, Math.log(b.tall / a.tall) / Math.log(all), 0.02, 0.2);
    }
    H.run('show(120)');
    check(`${name}: the trigger held still, the look too`, Math.abs(H.run('SW.vario.looking') - steps[10].looking), 0, 0.001);
    squeeze(mine[0] * 0.5, mine[1] * 0.5);
    H.run('show(60)');
    check(`${name}: let half way out, the look goes half way back`, H.run('SW.vario.looking'), 0.48, 0.52);
    squeeze(mine[1], mine[0]);
    H.run('show(90)');
    check(`${name}: the other trigger does nothing`, H.run('SW.vario.looking'), 0, 0);
    check(`${name}: the view is as wide as before`, H.run('camera.fov') - fov, -2, 2);
    squeeze(0, 0);
    H.run(`keys.${side === 'left' ? 'KeyQ' : 'KeyE'} = true; show(60)`);
    check(`${name}: its key does the same`, H.run('SW.vario.looking'), 0.98, 1);
    H.run('keys.KeyQ = keys.KeyE = false; show(60)');
  }
/* Moved about with the buttons of DEV > VARIO: the glass goes where it is told, and its pod still reaches from the clamp to it. */
H.run(`Object.assign(SW.vario, { kind: 'thermal', side: 'left' }); show(5);
  var pod = () => { const P = SW.vario.place(), bar = P.bar.clone(), g = SW.vario.shapes().body.attributes.position; let near = 9, whole = true;
    for (let i = 0; i < g.count; i++) { const p = new V3().fromBufferAttribute(g, i).multiply(rig.scale); if (!(p.length() < 9)) whole = false; near = Math.min(near, p.distanceTo(bar)); }
    return { whole, near, at: new V3().setFromMatrixPosition(P.m), faces: new V3().setFromMatrixColumn(P.m, 2) }; };`);
const home = H.run('pod()'),
  INCH = 0.0254;
for (const [way, by, axis, sign] of [
  ['up', 6, 'y', 1],
  ['out', -6, 'z', -1],
  ['side', 6, 'x', 1]
]) {
  const now = H.run(`SW.vario.move('${way}', ${by}); pod()`);
  check(`moved ${way} by ${by} in`, ((now.at[axis] - home.at[axis]) * sign) / INCH, by - 0.01, by + 0.01);
  check('...its pod is whole and starts at the clamp', now.whole ? now.near : 9, 0, 0.03);
}
H.run('SW.vario.move()');
check('tilted up by 20 deg, the glass looks up more', H.run(`SW.vario.move('tilt', 20); pod()`).faces.y - home.faces.y, 0.1, 0.4);
check(
  'turned to its right, it looks more ahead',
  H.run(`SW.vario.move(); SW.vario.move('turn', 20); pod()`).faces.z - home.faces.z,
  -0.4,
  -0.1
);
check('back again', H.run('SW.vario.move(); pod()').at.distanceTo(home.at), 0, 1e-9);
/* Switched off: nothing on the bar, and the trigger and the key have nothing to look at, also when it goes off in the middle of a look. */
squeeze(1, 0);
H.run('show(60)');
const shapesOf = () => H.run('(s => [s.body, s.bumper, s.glass].map(g => g.attributes.position.count))(SW.vario.shapes())');
check('looking, before it is switched off', H.run('SW.vario.looking'), 0.98, 1);
H.run(`SW.vario.kind = 'off'; keys.KeyQ = true; show(60)`);
check('switched off: corners drawn of it', Math.max(...shapesOf()), 0, 1);
check('...the trigger and the key do nothing', H.run('SW.vario.looking'), 0, 0);
H.run(`keys.KeyQ = false; SW.vario.kind = 'thermal'; show(60)`);
check('on again: corners drawn of it', Math.min(...shapesOf()), 6, 1e6);
check('...and the trigger works', H.run('SW.vario.looking'), 0.98, 1);
squeeze(0, 0);
H.run('show(60)');
/* How often its picture is drawn again in 5 s: never while the glass is a speck (the chase cam), now and then when the camera comes close, more often in the
   helmet cam; and on a phone at half the size until you look. */
const drawn = (cam, back, phone = false) =>
  H.run(`(() => { SW.vario.frame(1 / 60); // (the first picture is always drawn)
    const S0 = SW.varioScreen, was = [S0.draw, camMode, SW.PHONE], L = []; S0.draw = (kind, part) => L.push(part); camMode = '${cam}'; SW.PHONE = ${phone};
    const P = SW.vario.place(), q = new V3(0, 0, ${back}).applyMatrix4(P.m).applyMatrix4(glider.matrixWorld);
    if ('${cam}' !== 'helmet') { camera.position.copy(q); camera.fov = 58; }
    for (let i = 0; i < 300; i++) SW.vario.frame(1 / 60);
    [S0.draw, camMode, SW.PHONE] = was; return { n: L.length, part: L[0] }; })()`);
check('pictures in 5 s, from 13 m behind', drawn('chase', 13).n, 0, 0);
check('...from 2 m', drawn('chase', 2).n, 4, 6);
check('...in the helmet cam', drawn('helmet', 1).n, 28, 31);
const onPhone = drawn('helmet', 1, true);
check('...in the helmet cam on a phone', onPhone.n, 14, 16);
check('...at this part of the size', onPhone.part, 0.5, 0.5);
/* A controller that reports its triggers as axes, set up by hand (SETTINGS > CONTROLLER > Set up buttons): caught at a third of the way, they still
   have to count all the way. */
const axis = v => H.run(`padView({ id: 'axes', mapping: '', axes: [0, 0, 0, 0, ${v}], buttons: [] }).buttons[6].value`),
  savedMap = (rest, at) => H.run(`padMaps[padMapKey({ id: 'axes' })] = { 6: { a: 4, rest: ${rest}, at: ${at} } }; 0`);
savedMap(-1, -0.4);
check('trigger axis from -1, at rest', axis(-1), 0, 0);
check('half pulled', axis(0), 0.5, 0.5);
check('pulled', axis(1), 1, 1);
savedMap(0, -0.55);
check('trigger axis from 0 down, half pulled', axis(-0.5), 0.5, 0.5);
/* 2. The triggers leave the VG alone; the bumpers still move it a quarter. */
H.run('setVG(0.5); show(90)');
squeeze(1, 1);
H.run('show(120)');
check('VG after both triggers', H.run('vgS.v'), 0.5, 0.5);
squeeze(0, 0);
buttons[5].pressed = true;
H.run('show(90)');
buttons[5].pressed = false;
check('VG after a press of RB', H.run('vgS.v'), 0.75, 0.75);

/* 3. The rope: longer the more VG is on; laid back by the air in flight, hanging in still air; none on a glider without VG. */
const rope = (vg, v) =>
  H.run(`(() => { vgS.v = vgS.target = ${vg}; SW.vgRope.hung = false; let up = 0, back = 0, n = 0;
  for (let i = 0; i < 300; i++) { state = 'flying'; S.v = ${v}; S.q.set(0, 0, 0, 1); S.vdir.set(0, 0, -1); S.vel.set(0, 0, -${v}); glider.quaternion.copy(S.q); SW.vgRope.frame(1 / 60);
    if (i > 100) { const e = SW.vgRope.points[SW.vgRope.points.length - 1].p; up += e.y; back += e.z; n++; } }
  let long = 0; const P = SW.vgRope.points; for (let i = 1; i < P.length; i++) long += P[i].p.distanceTo(P[i - 1].p);
  return { long, below: Math.atan2(-up, back) / DEG }; })()`);
const loose = rope(0, 12),
  full = rope(1, 12);
check('loose end with the VG off, m', loose.long, 0.25, 0.35);
check('and at full VG, m', full.long, 1.5, 1.8);
check('it trails this far below level at 27 mph, degrees', full.below, 15, 50);
check('and at 60 mph', rope(1, 27).below, 0, 25);
check('in still air it hangs', rope(1, 0).below, 80, 100);
H.run(`applyGlider('falcon'); SW.vgRope.frame(1 / 60)`);
check('no rope on the Falcon', H.run('SW.vgRope.hung ? 1 : 0'), 0, 0);

/* 4. The thermal assistant. In thermals that are really there, from 80 m beside the core: one pilot holds a 22 degree turn, the other opens the turn while the
      marked core lies ahead and tightens it otherwise. */
H.run(`applyGlider('sport');
  var strongest = (x, z, y) => { let b = null, w = -9; const p = new V3(); for (let i = -220; i <= 220; i += 20) for (let j = -220; j <= 220; j += 20) { const q = E.liftAt(p.set(x + i, y, z + j)); if (q > w) { w = q; b = { x: p.x, y, z: p.z }; } } return b; };
  var thermals = () => { const L = [], c = E.world.start; for (let k = 0; k < 6000 && L.length < 5; k++) { const x = c.x + (Math.random() - 0.5) * 9000, z = c.z + (Math.random() - 0.5) * 9000, y = E.groundAt(x, z) + 400;
    if (E.liftAt(new V3(x, y, z)) > 2.2) { const p = strongest(x, z, y); if (!L.some(o => Math.hypot(o.x - p.x, o.z - p.z) < 700)) L.push(p); } } return L; };
  var climb = (at, byCore) => { const C = SW.computer, t0 = wind.t, dt = 1 / 30, T = 150; placeFlying(new V3(0, 0, -1), at.x + 80, at.y, at.z); SW.tow.on = false; C.reset();
    for (let i = 0; i < T * 30; i++) { wind.t += dt; elapsed += dt; let bank = 22;
      if (byCore && C.core && C.core.pull > 0.05) { const x = C.core.x - S.pos.x, z = C.core.z - S.pos.z, a = Math.atan2(x, -z) - Math.atan2(S.vdir.x, -S.vdir.z); bank = Math.cos(a) > 0.62 && Math.hypot(x, z) > 30 ? 6 : 26; }
      input.roll = clamp((bank - C.bank() / DEG) * 0.05, -1, 1); input.pitch = 0; step(dt); C.step(); if (state !== 'flying' || S.pos.y - E.groundAt(S.pos.x, S.pos.z) < 30) break; }
    wind.t = t0; return { up: (S.pos.y - at.y) / T, circling: C.circling }; };`);
let steady = 0,
  byCore = 0,
  n = 0,
  found = 0;
for (const level of [1, 2, 3]) {
  H.run(`wind.level = ${level}; wind.on = true; freshRun(); wind.t = 900; E.update(1 / 30, 1 / 30); var TH = thermals()`);
  for (let i = 0; i < H.run('TH.length'); i++) {
    steady += H.run(`climb(TH[${i}], false).up`);
    const r = H.run(`climb(TH[${i}], true)`);
    byCore += r.up;
    found += r.circling ? 1 : 0;
    n++;
  }
}
check('thermals flown', n, 8, 15);
check('turns seen as circling, share', found / n, 0.7, 1);
check('climb gained by going to the marked core, m/s', (byCore - steady) / n, 0.1, 3);
console.log(
  `${site}: climb in a steady turn ${(steady / n).toFixed(2)} m/s, going by the core ${(byCore / n).toFixed(2)} m/s (${n} thermals); rope ${loose.long.toFixed(2)} to ${full.long.toFixed(2)} m, ${full.below.toFixed(0)} degrees below level at 27 mph`
);
console.log(bad ? `${site}: ${bad} FAILED` : `${site}: vario OK`);
process.exit(bad ? 1 : 0);
