/* Pictures of the pilot's glory (src/render/glory.js) on any graphics level: starts on tow 7,500 ft over launch, waits until your shadow lies on a
   grown cloud, and takes what the player sees looking down away from the sun, in the chase cam and in the helmet cam; then the same from close over
   the cloud, where the shadow is large.
   Run: xvfb-run -a node glory.cjs <game folder> <picture folder> [level: max, ultra, high, low or phone] [seed]   (set up: PLAYTEST.md)
   Uses: playtest.cjs. Another seed gives another sky; HIGH and CLOSE are how far over cloud base each set is taken. */
'use strict';
const { start } = require('./playtest.cjs');
const CLOSE = 620, // m: just over the tallest clouds' tops
  LOOK = { chase: -1, helmet: -0.8 }; // how far down the player drags the view (-1: all the way; the shadow lies as far down as the sun is up)

const [root, out, level = 'high', seed = 3] = process.argv.slice(2),
  phone = level === 'phone';
const P = start({
  root,
  out,
  width: 960,
  height: 540,
  gfx: phone ? 'phone' : 'full',
  level: phone ? null : level,
  seed: +seed,
  saved: { glider: 'rx', windLevel: 1 }
});
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));

// How deep the glider's shadow lies in the nearest grown cloud: 0 at a puff's edge, 1 in its middle.
const DEPTH = `(() => {
  const s = E.SUN_DIR, k = (S.pos.y - E.world.cloudBase - 150) / s.y, x = S.pos.x - s.x * k, z = S.pos.z - s.z * k, p = new V3();
  let most = 0;
  for (const set of E.puffSets) {
    if (set.mat.opacity < 0.5 || !set.grp.visible) continue;
    for (let i = 0; i < set.at.length; i += 4) {
      p.set(set.at[i], set.at[i + 1], set.at[i + 2]).applyMatrix4(set.grp.matrixWorld);
      if (set.at[i + 3] > 150) most = Math.max(most, set.mat.opacity * (1 - Math.hypot(p.x - x, p.z - z) / set.at[i + 3]));
    }
  }
  return most;
})()`;
// What a player sees with the mouse held and pulled down, looking away from the sun.
function look(name) {
  for (const cam of ['chase', 'helmet']) {
    const turn = () =>
      P.run(`{
        const s = E.SUN_DIR, f = new V3(0, 0, -1).applyQuaternion(S.q);
        camLook.mouse = true;
        camLook.pit = ${LOOK[cam]};
        camLook.yaw = Math.atan2(f.x * s.z - f.z * s.x, -(f.x * s.x + f.z * s.z)) / (LOOK[camMode].yaw * 1.25); // (as render/camera.js reads it)
      }`);
    P.run(`camMode = '${cam}'`);
    P.tick(1.2, () => (turn(), false));
    P.shot(`${name}-${cam}`);
  }
}

P.tick(0.1);
P.run("startAirborne('l7500')");
let frames = 0;
P.tick(150, () => frames++ % 30 === 0 && P.run(DEPTH) > 0.6);
console.log(`${level}: ${frames >> 6} s on tow, shadow ${P.run(DEPTH).toFixed(2)} deep in a cloud`);
look(`${level}-7500ft`);
// Slide down the sunbeam, tug and all, so that the shadow stays where it is.
P.run(`(() => {
  const down = E.SUN_DIR.clone().multiplyScalar(-(S.pos.y - E.world.cloudBase - ${CLOSE}) / E.SUN_DIR.y);
  for (const p of [S.pos, glider.position, camPos, SW.tow.on && TOW.tug && TOW.tug.position]) if (p) p.add(down);
})()`);
P.tick(1 / 60);
look(`${level}-close`);
