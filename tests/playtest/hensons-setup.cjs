/* Pictures of the set-up area at Henson's Gap (src/world/worlds/hensons-launch.js) on a day of flying: from where you arrive, with your gliders out of the
   storage boxes and the other pilots' gliders on the grass. Prints how many draw calls each takes.
   Run: xvfb-run -a node hensons-setup.cjs <game folder> <picture folder> [level: phone, low, high, ultra or max] [hour of the day]
   Uses: playtest.cjs. */
'use strict';
const { start } = require('./playtest.cjs');
const [root, out, level = 'phone', hour = '10'] = process.argv.slice(2),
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
  P.tick(1);
  read();
  await new Promise(setImmediate);
  P.run(`{ const s = SW.career.progress(); for (const k of ['thermal', 'ridge', 'thousand', 'base', 'hills']) s.done[k] = 1;
    Object.assign(s, { hensons: 1, site: 'hensons', siteDay: s.day }); s.seen.hensons = s.seen.xc = 1; store.set('career', JSON.stringify(s)); SW.careerUi.fly(); }`);
  for (let i = 0; i < 40 && P.run('E.world.key + state') !== 'hensonssetup'; i++) {
    P.tick(0.5);
    read();
    await new Promise(setImmediate);
  }
  P.tick(1);
  read();
  P.run(`SW.fullDay.setHour(${hour})`);
  P.tick(1);
  console.log(P.run('E.world.key + " " + state'));
  if (P.run('state') !== 'setup') {
    console.log(P.run('SW.careerUi.open() + " " + SW.career.card()'), P.run('document.body.className'));
    P.shot('x-menu');
    process.exit(1);
  }
  const shot = (name, view) => {
    P.shot(name, view);
    console.log(name, P.run('E.renderer.info.render.calls'), 'draw calls,', P.run('E.renderer.info.render.triangles'), 'triangles');
  };
  const stand = (x, z, tx, tz) => {
    P.run(
      `{ const a = setupWalk.at; a.x = ${x}; a.z = ${z}; a.heading = Math.atan2(${tx} - ${x}, ${z} - ${tz}); camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0; }`
    );
    P.tick(0.2);
  };
  shot('0-arrive');
  P.run('SW.vanHome.enter()');
  P.tick(2);
  console.log('In the van:', P.run('SW.vanHome.inside()'));
  shot('0-in-the-van');
  P.run('SW.vanHome.leave()');
  P.tick(2);
  stand(-27, 57, -27.5, 72);
  shot('1-boxes');
  for (const i of [0, 1, 2]) {
    P.run(`{ const o = gliderBoxes.offer({ what: 'box', i: ${i} }); if (o && o.go) o.go(); }`);
    P.tick(4);
  }
  shot('2-boxes-open');
  stand(-3, 70, 4, 45);
  shot('3-from-the-parking');
  const y = P.run('E.groundAt(0, 60)');
  shot('4-from-the-air', { world: true, at: [40, y + 32, 5], look: [-8, y, 55], fov: 60 });
  shot('5-under-the-trees', { world: true, at: [1, y + 4.5, 76], look: [2, y + 1, 45], fov: 75 });
  shot('6-between-the-gliders', { world: true, at: [3, y + 2, 41], look: [14, y + 1.5, 55], fov: 75 });
  console.log(P.errors.length ? P.errors.join('\n') : 'No errors.');
  process.exit(P.errors.length ? 1 : 0);
})();
