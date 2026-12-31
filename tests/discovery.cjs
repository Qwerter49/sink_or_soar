/* Career mode's discovery (src/modes/discovery.js): flying over a place counts once, a photo of one pays once and only with it in the picture, the
   results and the logbook tell of it, and the photo button is there on a career flight with RECORDING off.
   Run: npm run discovery
   Uses: page.cjs, three (npm install). What it can't show: the photo itself, and whether the places are easy to see. */
'use strict';
let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}

(async () => {
  const P = require('./page.cjs').open({
    saved: { flights: 3, world: 'lookout', mode: 'free', glider: 'sport', dayWeather: 'steady', callsign: 'Test' }
  });
  const read = async () => {
    for (let i = 0; i < 40 && P.run('SW.careerUi.open()'); i++) {
      P.run(`$('ccBtns').lastElementChild.click()`);
      await P.wait(1);
    }
    await P.wait(2);
  };
  await P.click('#btnCareer');
  await P.wait(2);
  P.run(`SW.careerUi.page('dev')`);
  P.run(`document.querySelector('[data-act="jump:free"]').click()`);
  await P.wait(2);
  await read();
  P.run('setupArea.toRamp()');
  await P.wait(1);
  const save = () => P.run('SW.career.progress()');

  const list = P.run('E.world.sights');
  check(
    'Lookout has its places, each with a key of its own',
    list.length >= 28 && new Set(list.map(p => p.key)).size === list.length,
    list.length
  );
  const bad = list.filter(p => ![p.x, p.z, p.h, p.r, p.see, p.points].every(Number.isFinite) || !p.name);
  check(
    'every place says where it is and what it is worth',
    !bad.length,
    bad.map(p => p.key)
  );
  check(
    'the photo button is there with RECORDING off, the record button is not',
    !P.run(`$('capBtns').hidden`) && P.run(`$('btnRec').hidden`)
  );

  const money = save().money;
  // In the air short of the red-roof house, looking at it
  P.run(`{ const p = E.world.sights.find(q => q.key === 'lk_red'), y = E.world.height(p.x, p.z);
    state = 'flying'; S.airT = 30; S.pos.set(p.x, y + 100, p.z + 250);
    E.camera.position.copy(S.pos); E.camera.lookAt(p.x, y, p.z); }`);
  P.run('SW.discovery.step()');
  check('nothing is found short of it', !save().sights.lk_red);
  P.run(`{ E.camera.lookAt(E.camera.position.x, E.camera.position.y + 100, E.camera.position.z + 1); }`);
  check('a photo of the sky pays nothing', P.run('SW.discovery.photo()') === '' && save().money === money);
  P.run(`{ const p = E.world.sights.find(q => q.key === 'lk_red'); E.camera.lookAt(p.x, E.world.height(p.x, p.z), p.z); }`);
  const words = P.run('SW.discovery.photo()');
  check('a photo with it in the picture pays $5', /RED-ROOF HOUSE: \$5/.test(words) && save().money === money + 5, words);
  const again = P.run('SW.discovery.photo()');
  check('the same place pays no second time', !/RED-ROOF/.test(again), again);

  const disc = save().disc;
  P.run(`{ const p = E.world.sights.find(q => q.key === 'lk_red'); S.pos.x = p.x; S.pos.z = p.z; }`);
  P.run('SW.discovery.step(); SW.discovery.step()');
  check('flying over it finds it, once', save().sights.lk_red === 1 && save().disc === disc + 1, save().disc);
  const said = P.run('SW.discovery.words()');
  check('the results name what was found and photographed', /red-roof house/.test(said) && /\$\d/.test(said), said);
  P.run(`SW.careerUi.page('log')`);
  const log = P.run(`$('careerCard').textContent`);
  check('the logbook lists it', /PLACES FOUND: \d+ OF \d+/.test(log) && /The red-roof house/.test(log));

  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
