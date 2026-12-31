/* Pictures of the other pilots at Lookout's set-up area on a Daily comp: setting up their gliders, a talk, the walk along the road and the line for the ramp.
   Prints how many draw calls each takes.
   Run: xvfb-run -a node setup-pilots.cjs <game folder> <picture folder> [level: phone, low, high, ultra or max]
   Uses: playtest.cjs. */
'use strict';
const { start } = require('./playtest.cjs');
const [root, out, level = 'high'] = process.argv.slice(2),
  phone = level === 'phone';

(async () => {
  const P = start({
    root,
    out,
    ...(phone ? { width: 915, height: 412, gfx: 'phone' } : { width: 960, height: 540, gfx: 'full', level }),
    saved: {
      flights: 3,
      world: 'lookout',
      mode: 'free',
      dayWeather: 'steady',
      dayFog: 'none',
      windLevel: 1,
      glider: 'falcon',
      callsign: 'Test'
    }
  });
  P.tick(0.5);
  for (const button of ['#btnComp', '#btnDayComp', '#btnFly']) await P.click(button);
  for (let i = 0; i < 60 && P.run('state') !== 'setup'; i++) {
    P.tick(0.5);
    await new Promise(setImmediate);
  }
  P.run('SW.careerUi.close()');
  P.tick(1);
  const shot = name => {
    P.shot(name);
    console.log(name, P.run('E.renderer.info.render.calls'), 'draw calls,', P.run('E.renderer.info.render.triangles'), 'triangles');
  };
  // Stand at (x, d) and look toward (tx, td)
  const from = (x, d, tx, td) =>
    P.run(`{ const z = E.world.rimZ(${x}) + ${d}, tz = E.world.rimZ(${tx}) + ${td}; Object.assign(setupWalk.at, { x: ${x}, z, heading: Math.atan2(${tx} - ${x}, z - tz) });
      camLook.yaw = camLook.yawS = 0; camLook.pit = camLook.pitS = -0.05; }`); // prettier-ignore

  // The first pilot sets up: one picture for each step
  P.run('SW.day.start(SW.day.DAWN + 0.03)');
  P.tick(0.2);
  from(26, 15, 31, 10);
  const begun = P.run('SW.dayRivals.pilots()[0].from');
  for (let k = 0; k < 9; k++) {
    P.run(`SW.day.start(${begun} + ${(k + 0.02) * (300 / 9)} / 3600)`);
    P.tick(9);
    from(26, 15, 31, 10);
    P.tick(0.1);
    shot(`1-step-${k}`);
  }
  P.run('SW.day.start(9)');
  P.tick(1);
  from(12, 24, 32, 8);
  P.tick(0.2);
  shot('2-all-set-up');
  P.run(`SW.setupPilots.talk(SW.setupPilots.spots()[0].name)`);
  P.tick(10);
  shot('3-talk');
  P.run(`$('ccBtns').lastElementChild.click()`);
  P.tick(12);
  shot('4-talk-day');
  P.run('SW.careerUi.close()');

  P.run(`SW.dayWind.launchable = () => true; SW.dayWind.atLaunch = o => Object.assign(o || {}, { speed: 5, from: 0 });
    SW.dayRivals.pilots().forEach(p => (p.ready = 9))`); // prettier-ignore
  for (const [name, s] of [
    ['5-off-they-go', 9],
    ['6-on-the-road', 14],
    ['7-round-the-bend', 14],
    ['8-in-line', 40]
  ]) {
    P.tick(s);
    from(18, 30, 36, 18);
    P.tick(0.1);
    shot(name);
  }
  from(-4, 30, 14, 18);
  P.tick(0.1);
  shot('9-line-from-the-ramp');
  if (P.errors.length) console.log(P.errors.join('\n'));
  process.exit(0);
})();
