/* Pictures of career mode's sales at Lookout's set-up area (src/ui/setup-shop.js): the walk up to them, the posters, and the gear under the porch, all of
   it and close by. Prints how many draw calls each takes.
   Run: xvfb-run -a node gear.cjs <game folder> <picture folder> [level: phone, low, high, ultra or max] [hour of the day] [the pictures to take, 2,4; none: all]
   Uses: playtest.cjs. */
'use strict';
const fs = require('fs'),
  path = require('path');
const { start } = require('./playtest.cjs');
const [root, out, level = 'phone', hour = '10', only = ''] = process.argv.slice(2),
  phone = level === 'phone',
  wanted = only.split(',').filter(Boolean);

(async () => {
  const P = start({
    root,
    out,
    width: 1200,
    height: 675,
    ...(phone ? { gfx: 'phone' } : { gfx: 'full', level }),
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
  const read = () => {
    for (let i = 0; i < 60 && P.run('SW.careerUi.open()'); i++) {
      P.run(`$('ccBtns').lastElementChild.click()`);
      P.tick(0.3);
    }
  };
  await P.click('#btnCareer');
  P.tick(1);
  P.run(`SW.careerUi.page('dev')`);
  P.run(`document.querySelector('[data-act="jump:free"]').click()`);
  for (let i = 0; i < 40 && P.run('state') !== 'setup'; i++) {
    P.tick(0.5);
    read();
    await new Promise(setImmediate);
  }
  read();
  if (P.run('SW.vanHome.inside()')) P.run('SW.vanHome.leave()');
  P.tick(2);
  read();
  P.run(`SW.fullDay.setHour(${hour})`);
  P.tick(1);
  const shot = (name, view) => {
    if (wanted.length && !wanted.includes(name.split('-')[0])) return;
    P.shot(name, view);
    console.log(
      name,
      P.run('E.renderer.info.render.calls'),
      'draw calls;',
      P.screenText('#setupTags').replace(/\n/g, ' | '),
      ';',
      P.screenText('#boxAct').replace(/\n/g, ' ')
    );
  };
  // Stand at x, d m back from the brow, looking at tx, td
  const rim = P.run('E.world.setup.sales.porch.rim'),
    y = P.run('E.world.setup.sales.porch.y'),
    stand = (x, d, tx, td, down = 0) => {
      P.run(
        `{ const a = setupWalk.at; a.x = ${x}; a.z = ${rim + d}; a.heading = Math.atan2(${tx - x}, ${d - td}); camLook.yaw = camLook.yawS = 0; camLook.pit = camLook.pitS = ${down}; }`
      );
      P.tick(0.3);
    },
    close = (name, x, h, d, tx, th, td, fov = 50) =>
      shot(name, { world: true, at: [x, y + h, rim + d], look: [tx, y + th, rim + td], fov });
  P.tick(2); // (the photos of the gliders)
  shot('0-arrive');
  stand(-34, 24, -41, 9);
  shot('1-walking-up');
  stand(-39.9, 11.9, -39.9, 8);
  shot('2-gear');
  close('3-harnesses', -40.8, 1.6, 10.9, -40.8, 1.5, 8.2, 62);
  close('4-clothes', -38.5, 1.7, 10.9, -38.5, 1.6, 8.2, 55);
  close('5-table', -39.4, 1.75, 12.3, -39.4, 1, 10.2, 65);
  close('6-tubes', -39.4, 1.6, 7.4, -42.4, 1.1, 7.4, 90);
  stand(-46.6, 24, -46.6, 15);
  shot('7-posters');
  fs.mkdirSync(out, { recursive: true });
  close('8-poster', -47.2, 2.2, 15.6, -47.2, 2.1, 13.05, 60);
  // The card of each piece: its picture, and what it says
  if (!wanted.length || wanted.includes('cards'))
    for (const id of P.run('SW.career.goods().map(g => g.id)')) {
      P.run(`SW.setupShop.close(); SW.setupShop.offer('good', '${id}').go()`);
      const src = P.run(`(document.querySelector('#saleCard img') || { src: '' }).src`);
      if (src) fs.writeFileSync(path.join(out, `card-${id}.jpg`), Buffer.from(src.split(',')[1], 'base64'));
      console.log(id, P.screenText('#saleCard').replace(/\n/g, ' | '));
    }
  console.log(P.errors.length ? P.errors.join('\n') : 'No errors.');
  process.exit(P.errors.length ? 1 : 0);
})();
