/* The workshop (src/workshop/), looked at: the shop as you walk up to it, the garage after a click on it, every part of one glider close up, and the glider at
   the set-up area with what was picked. Prints the button, what is on each page, and how long the garage takes to open here.
   Run: xvfb-run -a node workshop.cjs <game folder> <picture folder> [level: phone, low, high or ultra] [glider: falcon, sport or rx] [size, 1280x720]
   Uses: playtest.cjs. The pictures are the garage alone: the cards over it are page, which a play-test can't draw. */
'use strict';
const { start } = require('./playtest.cjs');

// What is picked on each part before its picture is taken: { row: choice }
const PICKS = {
  down: { downFinish: 'raw' },
  bar: { barFinish: 'raw', wheels: 'big' },
  under: { under: 'arrows' },
  top: { top: 'tiedye' },
  king: { telltale: 'flags' },
  gear: { harness: '#b8202a', helmet: '#e0a21c' }
};

async function main() {
  const [root, out, level = 'phone', glider = 'sport', size] = process.argv.slice(2),
    phone = level === 'phone',
    [width, height] = (size || (phone ? '844x390' : '1280x720')).split('x').map(Number);
  const P = start({
    root,
    out,
    width,
    height,
    gfx: phone ? 'phone' : 'full',
    level: phone ? null : level,
    saved: { flights: 3, world: 'lookout', mode: 'free', dayWeather: 'steady', dayFog: 'none', windLevel: 1, glider }
  });
  if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
  P.tick(0.5);
  for (const button of ['CUSTOM FLIGHT', 'Tennessee', 'Lookout', 'NEXT', 'Daily flying', 'NEXT', '#btnFly']) await P.click(button);
  P.tick(1);
  P.run('SW.careerUi.close(); SW.fullDay.setHour(10)'); // (the weather report)
  P.run(`applyGlider('${glider}')`);

  // From the grass beside the boxes, looking at the shop
  P.run(`(() => {
    const s = E.world.setup.shop, a = setupWalk.at;
    a.x = s.x + s.half[0] + 12;
    a.z = Math.max(E.world.setup.walk.edge(a.x), s.z + 6);
    a.heading = Math.atan2(s.x - a.x, a.z - s.z);
    camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0;
  })()`);
  P.tick(0.5);
  P.shot('0-the-shop');
  console.log(`The button says "${P.screenText('#boxAct').replace(/\n/g, ' ')}"`);
  const began = Date.now();
  P.run('gliderBoxes.tap(window.innerWidth / 2, window.innerHeight / 2)');
  while (!P.run(`!!document.querySelector('#workshop .rack')`)) {
    await new Promise(setImmediate); // (its files load)
    P.tick(0.05);
    if (Date.now() - began > 60000) throw new Error('the garage does not open');
  }
  console.log(`Open after ${Date.now() - began} ms`);

  const act = what => P.run(`SW.workshop.rack.act('${what}')`);
  for (const [i, { id }] of P.run('SW.gliderSetup.PARTS.filter(p => SW.gliderSetup.rows(p.id).length)').entries()) {
    act(`part:${i}`);
    P.run(`SW.gliderSetup.rows('${id}').map(r => r.id)`).forEach((row, r) => {
      const pick = (PICKS[id] || {})[row];
      if (pick) act(`pick:${r}:${pick}`);
    });
    P.tick(3); // (the camera swings there)
    P.shotOf('#workshop canvas', `${i + 1}-${id}`);
    console.log(`${id}: ${P.screenText('#workshop .rack').replace(/\s+/g, ' ')}`);
  }
  act('done');
  P.run(`(() => { const a = setupWalk.at, s = S.pos; a.x = s.x + 5; a.z = s.z + 4.5; a.heading = Math.atan2(s.x - a.x, a.z - s.z); })()`);
  P.tick(1);
  P.shot('9-back-outside');
  if (P.errors.length) console.log(P.errors.join('\n'));
  process.exit(0); // (the game's own frame loop would keep going)
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
