/* Falling out of a thermal (SOS-170): circles a weak, a medium and a strong thermal at Lookout with the keys (about 25 deg of bank),
   then lets the circle slide off the core, and reports each fall-out: its strength, the nose drop, the height lost over the 4 s after it
   (against the same 4 s just before), the slowest airspeed and the steepest bank, and whether the wing stalled or spun. Then circles
   well inside a core for two minutes and counts fall-outs there (there should be none or almost none).
   Run: xvfb-run -a node fallout.cjs <game folder> <picture folder> [wind level 0..4] [pictures]
   Uses: playtest.cjs, look.cjs. */
'use strict';
const { start } = require('./playtest.cjs'),
  { launch, steer } = require('./look.cjs');
const [root, out, wl = '1', pics] = process.argv.slice(2);
const P = start({ root, out, saved: { glider: 'falcon', windLevel: wl, world: 'lookout' } });
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
P.tick(0.5);
P.run("menuPage('home')");
P.run("applyGlider('falcon'); mode = 'free'; E.setMode('free'); menu.hidden = true; result.hidden = true; beginCountdown();");
P.tick(1.5);
console.log('launch:', launch(P));
P.tick(12);
const R = 10; // m: the circle's radius at ~25 deg bank (the Falcon circles at ~9 m/s, turning ~1 rad/s)
// Put the glider on a circle of radius R round (cx, cz) at height y, turning left, and fly it there for `secs`.
// slide: [vx, vz, from s]: the circle drifts at vx, vz m/s from that time on (off the core, or with it as the thermal drifts). Returns the frames.
function circle(cx, cz, y, secs, slide) {
  P.run(`(() => {
    const a = 0, x = ${cx} + ${R}, z = ${cz};
    S.pos.set(x, ${y}, z);
    const h = new THREE.Vector3(0, 0, -1); // heading north at the east side of the circle: turning left goes round it
    S.heading.copy(h); S.vdir.copy(h); S.v = GL.vTrim || 15; S.prevV = S.v;
    S.q.setFromEuler(new THREE.Euler(-4 * DEG, Math.atan2(-h.x, -h.z), -25 * DEG, 'YXZ'));
    S.stalled = false; S.spin = 0; S.upright = false;
  })()`);
  const frames = [];
  for (let f = 0; f < secs * 60; f++) {
    const bank = P.run('Math.atan2(-_r.y, _u.y) / DEG');
    steer(P, null, bank > -22 ? 'ArrowLeft' : bank < -30 ? 'ArrowRight' : null);
    if (slide && f > slide[2] * 60) P.run(`S.pos.x += ${slide[0]} / 60; S.pos.z += ${slide[1]} / 60;`);
    P.tick(1 / 60);
    frames.push(
      P.run(
        '[S.pos.y, FO.t, FO.A, Math.asin(new THREE.Vector3(0,0,-1).applyQuaternion(S.q).y) / DEG, Math.atan2(-_r.y, _u.y) / DEG, S.v, S.stalled ? 1 : 0, S.spin ? 1 : 0, S.thermLift || 0, state === "flying" ? 1 : 0]'
      )
    );
    if (P.run('state') !== 'flying') break;
  }
  steer(P, null, null);
  return frames;
}
// Fall-outs in a run of frames: strength, nose drop, height lost in 4 s after vs. before, slowest speed, steepest bank.
function events(frames) {
  const ev = [];
  for (let i = 1; i < frames.length; i++)
    if (frames[i][1] >= 0 && frames[i - 1][1] < 0) {
      const pre = frames[Math.max(0, i - 30)][3],
        win = frames.slice(i, i + 240),
        minPitch = Math.min(...win.map(f => f[3])),
        before = i >= 240 ? frames[i - 240][0] - frames[i][0] : NaN,
        after = win.length ? frames[i][0] - win[win.length - 1][0] : NaN;
      ev.push({
        at: (i / 60).toFixed(1) + ' s',
        A: frames[i][2].toFixed(2),
        lift: frames[i - 1][8].toFixed(1),
        nose: (minPitch - pre).toFixed(1) + ' deg',
        lost4s: after.toFixed(1) + ' m (before ' + before.toFixed(1) + ')',
        vmin: (Math.min(...win.map(f => f[5])) * 2.237).toFixed(0) + ' mph',
        bank: Math.max(...win.map(f => Math.abs(f[4]))).toFixed(0) + ' deg',
        stall: win.some(f => f[6]) ? 'STALL' : '',
        spin: win.some(f => f[7]) ? 'SPIN' : ''
      });
    }
  return ev;
}
// Thermals at Lookout now, with the lift measured at the core 450 m over the ground.
const thermals = () =>
  JSON.parse(
    P.run(`JSON.stringify((E.world.rivalThermals ? E.world.rivalThermals(SW.wind.t) : SW.thermals || []).map(t => {
    const y = E.groundAt(t.x, t.z) + 450, p = new THREE.Vector3(t.x, y, t.z), D = SW.liftDbg;
    if (D) D.ridge = D.false = D.cloud = 0;
    const L = E.liftAt(p);
    return { x: t.x, z: t.z, y, w: D ? L - D.ridge - D.false : L, top: t.top };
  }).filter(t => t.top > t.y + 150))`)
  );
// (measured again for each run: the thermals drift with the wind and come and go)
const pick = (lo, hi) =>
  thermals()
    .filter(t => t.w >= lo && t.w < hi)
    .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
const W = JSON.parse(P.run('JSON.stringify(SW.wind.mean(S.pos.y, {}))'));
const slide = [W.x + 7, W.z + 4, 12]; // after 12 s the circle slides off the core (about 8 m/s), which drifts with the wind
for (const [name, lo, hi] of [
  ['weak', 1, 2],
  ['medium', 2, 3.2],
  ['strong', 3.2, 99]
]) {
  const t = pick(lo, hi);
  if (!t) {
    console.log(name + ': no thermal found');
    continue;
  }
  const fr = circle(t.x, t.z, t.y, 40, slide);
  const ev = events(fr);
  console.log(`${name} thermal (${t.w.toFixed(1)} m/s at the core): ${ev.length} fall-out(s)`);
  ev.forEach(e => console.log('  ' + Object.values(e).join(' | ')));
  if (pics && ev.length) P.shot('fallout-' + name, { at: [-12, 3, -14], look: [0, -1, 0], fov: 50 });
}
// Two minutes well inside a strong core: good thermalling should not keep setting it off.
{
  const t = pick(2.5, 99) || pick(1.5, 99);
  if (t) {
    const ev = events(circle(t.x, t.z, t.y, 120, [W.x, W.z, 0])); // (moving with the thermal as it drifts)
    console.log(`two minutes inside a ${t.w.toFixed(1)} m/s core: ${ev.length} fall-out(s)`);
    ev.forEach(e => console.log('  ' + Object.values(e).join(' | ')));
  }
}
