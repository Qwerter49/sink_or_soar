/* A short standard flight that takes pictures of what every build should still look like: the menu, standing on the ramp, the launch run,
   going prone, the helmet cam, final approach, the flare and the landing.
   Run: xvfb-run -a node look.cjs <game folder> <picture folder> [glider: falcon, sport, gecko, rx or t3]   (set up: PLAYTEST.md)
   Uses: playtest.cjs. Change the flight by editing the steps at the bottom; camera places are [right, up, ahead] in metres from the hang point. */
'use strict';
const { start } = require('./playtest.cjs');

/* Fly the launch with the keys, as a player does: Space to run, then the nose and the wings held level until clear of the hill.
   Returns 'flying', or what went wrong. */
function launch(P, onRun = () => {}) {
  P.down('Space');
  P.up('Space');
  for (let i = 0; i < 60 * 12 && P.run('state') === 'launch'; i++) {
    steer(P, P.run('S.lA') > -3 ? 'ArrowDown' : null, P.run('S.lB') > 3 ? 'ArrowLeft' : P.run('S.lB') < -3 ? 'ArrowRight' : null);
    P.tick(1 / 60);
    onRun(i);
  }
  steer(P, null, null);
  return P.run('state') === 'flying' ? 'flying' : P.run('state + " " + crashCause');
}
// Hold these keys and let go of the other arrows (null = that hand off).
function steer(P, pitchKey, rollKey) {
  for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) (k === pitchKey || k === rollKey ? P.down : P.up)(k);
}
/* From final to the ground: upright below 50 ft, wings level, and the flare at flareAt metres. Calls each(agl) every frame.
   Returns how it ended. */
function land(P, flareAt = 2.2, each = () => {}) {
  P.tick(60, "state !== 'flying' || S.agl < 14");
  P.down('Space');
  P.up('Space');
  for (let i = 0; i < 60 * 40 && P.run('state') === 'flying'; i++) {
    const agl = P.run('S.agl');
    steer(P, agl < flareAt ? 'ArrowUp' : null, null);
    each(agl);
    P.tick(1 / 60);
  }
  steer(P, null, null);
  return P.run('state + " " + (S.landKind || crashCause)');
}

// Pick a free flight at Lookout through the menus and press LAUNCH. Leaves the pilot standing on the ramp.
async function freeFlight(P, gliderName) {
  P.tick(0.5);
  await P.click('CUSTOM FLIGHT');
  await P.click('NEXT');
  await P.click('NEXT');
  await P.click('FREE FLIGHT');
  await P.click('NEXT');
  if (gliderName) await P.click(gliderName);
  await P.click('LAUNCH');
  P.tick(1);
}
const SIDE = { at: [5, -0.6, 0], look: [0, -1.3, 0] },
  FRONT = { at: [1.2, -0.8, 5], look: [0, -1.3, 0] },
  BEHIND = { at: [-1.2, -0.6, -5], look: [0, -1.3, 0] };
module.exports = { launch, land, steer, freeFlight, SIDE, FRONT, BEHIND };

async function main() {
  const [root, out, glider = 'falcon'] = process.argv.slice(2);
  const P = start({ root, out, saved: { glider, windLevel: 1 } });
  if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
  P.tick(1);
  P.shot('01-menu');
  await freeFlight(P, P.run(`GLIDERS['${glider}'].name`)); // (the menu may have put you on another one: pick it there)
  console.log('On the ramp:\n' + P.screenText());
  P.shot('02-stand-side', SIDE);
  P.shot('03-stand-front', FRONT);
  P.shot('04-stand-behind', BEHIND);
  console.log('Launch: ' + launch(P, i => i === 12 && P.shot('05-run-side', SIDE)));
  P.tick(1.2);
  P.shot('06-off-the-ramp', SIDE);
  P.down('Space');
  P.up('Space');
  P.tick(0.3);
  P.shot('07-legs-going-in', SIDE);
  P.tick(3);
  P.shot('08-prone-side', SIDE);
  P.shot('09-chase-cam');
  P.hold('KeyC', 0.1);
  P.tick(0.5);
  P.shot('10-helmet-cam');
  P.hold('KeyC', 0.1);
  P.run('skipToFinal()'); // the DEV screen's skip to final approach
  P.tick(0.5);
  const seen = new Set(),
    once = (name, view) => seen.has(name) || (seen.add(name), P.shot(name, view));
  const end = land(P, 2.2, agl => {
    if (agl < 6) once('11-final-side', SIDE);
    if (P.run('S.fl') > 0.7) once('12-flare-side', SIDE);
  });
  console.log('Landing: ' + end);
  P.tick(0.5);
  P.shot('13-landed-side', SIDE);
  P.tick(4);
  P.shot('14-results-behind-the-panel');
  console.log('After landing:\n' + P.screenText());
}
if (require.main === module) main();
