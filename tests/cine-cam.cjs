/* Cinematic launch and landing (src/render/cine-cam.js), through the game's own frame(): the follow camera stands beside the glider and a little in
   front of it on takeoff and at touchdown, moves smoothly, stays out of the ground and keeps the glider in the picture; behind it in between, and always
   with the setting off.   Run: node tests/cine-cam.cjs */
'use strict';
const H = require('./harness.cjs')(undefined, 3, true);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) bad++;
};
H.run(`store.set('mode', 'free'); store.set('windLevel', '0'); mode = 'free'; camMode = 'chase'; stillMenu.rest = () => false;
  var clock = 1000, pull = 0, keysOf = readInput;
  readInput = dt => { keysOf(dt); input.pitch = lerp(input.pitch, pull, Math.min(1, dt * 8)); input.roll = 0; };
  // n frames. nose: deg from the glider's nose to the camera, at the end; the worst of: off (from the middle of the picture), agl of the camera, turn (deg a frame)
  var film = (n, each = () => {}) => {
    const o = { off: 0, agl: 1e9, turn: 0 }, p = new V3(), view = new V3(); let was = null;
    for (let i = 0; i < n; i++) {
      each(); frame((clock += 1000 / 60)); result.hidden = true; camera.updateMatrixWorld(true); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      p.copy(S.pos).addScaledVector(_u, -0.7).project(camera); o.off = Math.max(o.off, Math.hypot(p.x, p.y));
      o.agl = Math.min(o.agl, camera.position.y - E.groundAt(camera.position.x, camera.position.z));
      camera.getWorldDirection(view); if (was) o.turn = Math.max(o.turn, view.angleTo(was) / DEG); was = view.clone();
    }
    const h = state === 'launch' || landed ? S.heading : S.vdir, x = camera.position.x - S.pos.x, z = camera.position.z - S.pos.z;
    o.nose = Math.acos(clamp((x * h.x + z * h.z) / Math.hypot(x, z) / (Math.hypot(h.x, h.z) || 1), -1, 1)) / DEG; o.k = SW.cineCam.k(); o.state = state;
    return o;
  };`);
const say = o =>
  `${o.nose.toFixed(0)} deg from the nose, off the middle ${o.off.toFixed(2)}, ${o.agl.toFixed(1)} m over the ground, turns ${o.turn.toFixed(1)} deg a picture, ${o.state}`;
for (const on of [1, 0]) {
  H.run(`store.set('cineOn', '${on}'); pull = 0; beginCountdown(); film(60)`);
  const ramp = H.run('film(5)');
  check(ramp.nose > 140, `standing on the ramp, behind: ${say(ramp)}`);
  H.run('startLaunch()');
  const run = H.run(`film(150, () => { if (S.airT > 0.7) return; })`);
  const beside = o => o.nose > 55 && o.nose < 90;
  check(
    on ? beside(run) && run.agl > 1.3 && run.off < 0.5 && run.turn < 5 : run.nose > 140,
    `${on ? 'on' : 'off'}: 2.5 s after the start of the run ${say(run)}`
  );
  const later = H.run('film(420)');
  check(later.nose > 140 && later.turn < 5, `7 s later, behind again: ${say(later)}`);
  H.run('skipToFinal(); SW.tow.on = false; film(90); S.upright = true');
  let land = H.run('film(1)');
  const worst = { off: 0, agl: 9, turn: 0 };
  for (let i = 0; i < 700 && H.run('state') === 'flying'; i++) {
    H.run('pull = S.agl < 2.2 ? -1 : 0');
    land = H.run('film(6)');
    if (H.run('state') !== 'flying') break;
    worst.off = Math.max(worst.off, land.off);
    worst.agl = Math.min(worst.agl, land.agl);
    worst.turn = Math.max(worst.turn, land.turn);
  }
  const down = { ...land, ...worst };
  check(
    land.state === 'landed' && (on ? beside(land) && worst.agl > 1.3 && worst.off < 0.5 && worst.turn < 5 : land.nose > 140),
    `touchdown: ${say(down)}`
  );
}
// Off until asked for: the button shows on the ramp and on the landing approach, and counts for that one.
H.run("store.set('cineOn', '0'); beginCountdown(); film(60)");
const shown = () => H.run('SW.cineCam.offered()');
check(shown(), 'on the ramp the button shows');
H.run('SW.cineCam.tap(); startLaunch()');
const run = H.run('film(150)');
check(run.nose < 90 && !shown(), `tapped: this launch is filmed from the side: ${say(run)}`);
H.run('film(420); skipToFinal(); SW.tow.on = false; film(90); S.upright = true');
check(shown(), 'on the approach the button shows again, off');
let last = H.run('film(1)');
for (let i = 0; i < 700 && H.run('state') === 'flying'; i++) {
  H.run('pull = S.agl < 2.2 ? -1 : 0');
  last = H.run('film(6)');
}
check(last.state === 'landed' && last.nose > 140, `not tapped: the landing stays behind: ${say(last)}`);
process.exit(bad ? 1 : 0);
