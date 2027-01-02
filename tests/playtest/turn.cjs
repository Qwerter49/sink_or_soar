/* A hard turn in the chase cam, as it starts, in the middle and as it ends, each picture with the blur of fast turns on and off (docs/TURN-VIEW.md).
   Run: xvfb-run -a node turn.cjs <game folder> <picture folder> [glider=sport3] [level=phone | low | high | ultra | max] [size=960x540] [fov=30] [at=0.8,2]
   at: s into the turn. fov: degrees over the game's own view (30 is what players start with). Uses: playtest.cjs. */
'use strict';
const { start } = require('./playtest.cjs');
const [root, out, ...words] = process.argv.slice(2),
  opt = Object.assign({ glider: 'sport3', level: 'phone', size: '960x540', fov: 30, at: '0.8,2' }, Object.fromEntries(words.map(w => w.split('=')))),
  [width, height] = opt.size.split('x').map(Number),
  full = opt.level !== 'phone';
const P = start({
  root,
  out,
  width,
  height,
  gfx: full ? 'full' : 'phone',
  level: full ? opt.level : null,
  saved: { glider: opt.glider, windLevel: 1, world: 'lookout' },
  storage: { 'groundhorny.gfxOwn': { fov: +opt.fov } }
});
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
P.run(`var turnBank = 0, turnKeys = readInput;
  readInput = dt => {
    turnKeys(dt);
    if (turnBank) Object.assign(input, { roll: turnBank, pitch: 0.25 });
  };`);
require('./look.cjs').launch(P);
P.run("startAirborne('l2000'); SW.tow.on = false; S.upright = false; S.pose = 1");
P.tick(3);
P.run('turnBank = 1');
let flown = 0;
for (const at of opt.at.split(',').map(Number)) {
  P.tick(at - flown);
  flown = at;
  console.log(`${at} s: blur ${P.run('SW.turnView.amount()').toFixed(2)}, the camera ${P.run('SW.turnView.behind() / DEG').toFixed(0)} deg behind`);
  P.shot(`${opt.level}-${at}-blur`);
  P.run('var kept = SW.turnView.uniforms.uTurn.value.w; SW.turnView.uniforms.uTurn.value.w = 0');
  P.shot(`${opt.level}-${at}-plain`);
  P.run('SW.turnView.uniforms.uTurn.value.w = kept');
}
