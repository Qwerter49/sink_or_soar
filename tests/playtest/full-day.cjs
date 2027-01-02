/* A Full day at Lookout, looked at: the set-up area as you see it (straight out, to both sides, down and back), your glider and the two display
   gliders from outside, the ramp with its way back, and the day after a flight. Prints the texts on the screen at each stop.
   Run: xvfb-run -a node full-day.cjs <game folder> <picture folder> [glider: falcon, sport or rx] [level: phone, low, high, ultra or max]
   Uses: playtest.cjs, look.cjs. */
'use strict';
const { start } = require('./playtest.cjs'),
  { launch } = require('./look.cjs');

async function main() {
  const [root, out, glider = 'falcon', level = 'phone'] = process.argv.slice(2),
    phone = level === 'phone';
  const P = start({
    root,
    out,
    width: phone ? 915 : 960, // a phone held sideways, and a computer's window
    height: phone ? 412 : 540,
    gfx: phone ? 'phone' : 'full',
    level: phone ? null : level,
    saved: { glider, windLevel: 2, dayKind: 'full' }
  });
  const say = where => console.log(`\n${where}: ${P.run('state')}\n${P.screenText('#setup, #hud, #count, #result').replace(/\n/g, ' | ')}`);
  if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
  P.tick(0.5);
  for (const button of ['CUSTOM FLIGHT', 'NEXT', 'NEXT', 'FREE FLIGHT', 'NEXT']) await P.click(button);
  console.log('Last page of the menu:\n' + P.screenText('[data-page=gear], #stepBar').replace(/\n/g, ' | '));
  await P.click(`[data-glider=${glider}]`);
  await P.click('#btnFly');
  P.tick(1);
  say('Set-up area');
  P.shot('1-first-look');
  // Look round, as with a finger: yaw and pitch from -1.2 to 1.2 (src/ui/setup-area.js LOOKS)
  for (const [name, yaw, pit] of [
    ['2-left-your-glider', -0.5, -0.1],
    ['3-behind-you', -1.2, -0.1],
    ['4-right-the-ramp', 0.5, 0],
    ['5-down', 0, -0.6]
  ]) {
    P.run(`camLook.id = -1; camLook.yaw = ${yaw}; camLook.pit = ${pit}`); // (a finger that stays down)
    P.tick(2);
    P.shot(name);
  }
  P.run('camLook.id = null; camLook.yaw = camLook.pit = 0');
  P.shot('6-your-glider-from-outside', { at: [-7, 1, 6], look: [0, -0.8, 0] });
  P.shot('7-the-site-from-the-air', {
    world: true,
    at: [-10, P.run('S.pos.y') + 22, P.run('S.pos.z') - 38],
    look: [-38, P.run('S.pos.y'), P.run('S.pos.z') + 2]
  });
  const before = P.run('SW.day.hour');
  P.hold('KeyF', 2.5);
  console.log(`\nSPEED UP THE DAY held for 2.5 s: ${P.run(`SW.day.text(${before})`)} to ${P.run('SW.day.text(SW.day.hour)')}`);
  P.down('Space');
  P.up('Space');
  P.tick(1);
  say('On the ramp');
  P.shot('8-on-the-ramp');
  console.log('\nLaunch: ' + launch(P));
  P.tick(20);
  say('In the air');
  P.shot('9-in-the-air');
  P.run("crashCause = 'ground'; land()"); // (the flight itself is look.cjs' business)
  P.tick(3);
  say('After the flight');
  await P.click('#btnAgain');
  P.tick(1);
  say('Back on top');
  P.run('SW.day.start(19.98)');
  P.tick(3);
  say('Sunset');
}
main();
