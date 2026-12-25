/* Pictures of the pilot's glory (src/render/glory.js) on any graphics level: starts on tow 7,500 ft over launch, waits until your shadow lies well on
   a cloud, and takes what the player sees in the helmet cam looking down away from the sun, and a close-up of the same, from each of AWAY.
   Run: xvfb-run -a node glory.cjs <game folder> <picture folder> [level: max, ultra, high, low or phone] [seed]   (set up: PLAYTEST.md)
   Uses: playtest.cjs. Another seed gives another sky. */
'use strict';
const { start } = require('./playtest.cjs');
const AWAY = [1600, 1300, 900, 300], // ft from the glider to the cloud along the sunbeam: too far, fading in, all of it, close
  DOWN = -0.8; // how far the player drags the view down (-1: all the way)

const [root, out, level = 'high', seed = 3] = process.argv.slice(2),
  phone = level === 'phone',
  best = level === 'ultra' || level === 'max';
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

// reach(): m along the sunbeam from the glider to the first cloud, however far. slide(m): glider and tug, m down that beam.
P.run(`var reach = (x = 0, z = 0) => {
    const R = SW.glory.LOOK.RANGE, far = R[1], was = glider.position.clone();
    glider.position.x += x; glider.position.z += z; R[1] = 2500;
    const m = SW.glory.toCloud();
    glider.position.copy(was); R[1] = far;
    return m;
  },
  slide = m => {
    for (const p of [S.pos, glider.position, camPos, SW.tow.on && TOW.tug && TOW.tug.position]) if (p) p.addScaledVector(E.SUN_DIR, -m);
    glider.updateMatrixWorld(true);
  },
  lookDown = () => { // the mouse held and pulled down, away from the sun
    const s = E.SUN_DIR, f = new V3(0, 0, -1).applyQuaternion(S.q);
    camMode = 'helmet';
    camLook.mouse = true;
    camLook.pit = ${DOWN};
    camLook.yaw = Math.atan2(f.x * s.z - f.z * s.x, -(f.x * s.x + f.z * s.z)) / (LOOK.helmet.yaw * 1.25); // (as render/camera.js reads it)
  };`);

P.tick(0.1);
P.run("startAirborne('l7500')");
if (best) P.shot(`${level}-start`); // (on Ultra and Max the first picture finds out where the clouds are)
let frames = 0;
P.tick(150, () => frames++ % 30 === 0 && P.run('Math.max(reach(), reach(25), reach(-25), reach(0, 25), reach(0, -25)) < 2000'));
console.log(`${level}: ${frames >> 6} s on tow, then ${P.run('reach()')} m from the cloud`);
for (const ft of AWAY) {
  P.run(`slide(reach() - ${ft * 0.3048})`);
  P.tick(1.2, () => (P.run('lookDown(); SW.glory.frame()'), false)); // (the glory eases in; without pictures nothing else calls frame())
  console.log(`${ft} ft: ${P.run('Math.round(100 * SW.glory.U.uGloEye.value.w)')}% of the glory`);
  P.shot(`${level}-${ft}ft`);
  const [p, s] = JSON.parse(P.run('JSON.stringify([S.pos.toArray(), E.SUN_DIR.toArray()])')),
    along = (m, up) => p.map((v, i) => v - s[i] * m + (i === 1 ? up : 0));
  P.shot(`${level}-${ft}ft-close-up`, { world: true, at: along(3, -2), look: along(100, -1), fov: 16 });
}
