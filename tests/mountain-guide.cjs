// Run with node tests/mountain-guide.cjs
'use strict';
const assert = require('node:assert/strict');
const career = { step: 1, day: 2, seen: { welcome: 1, h1: 1, h2: 1 } };
const P = require('./page.cjs').open({ saved: { world: 'hills', flights: 3, career: JSON.stringify(career) } });
(async () => {
  await P.click('#btnCareer');
  await P.wait(5, 'SW.careerUi.open()');
  assert.equal(P.run('SW.career.card()'), 'mountain');
  assert.match(P.text('#ccTitle'), /Dusty/);
  assert.equal(P.run('E.world.key'), 'lookout');
  assert.ok(!P.run('SW.menuWorld'));
  P.run(`SW.career.begin(); state = 'flying'; applyGlider('alpha');
    const markLeg = (along, across, agl) => {
      S.pos.set(E.world.lz.x + along, E.world.lz.y + agl, E.world.lz.z + across);
      S.agl = agl; updatePip(); return pip.hidden ? '' : pipD.textContent;
    };
    S.schoolApproach = { down: { x: 1, z: 0 }, released: false };`);
  assert.equal(P.run('markLeg(0, 60, 60)'), '');
  assert.equal(P.run('S.schoolApproach.released = true; markLeg(0, 60, 45)'), 'DOWNWIND');
  assert.equal(P.run('markLeg(95, 60, 32)'), 'BASE');
  assert.equal(P.run('markLeg(105, 16, 23)'), 'FINAL');
  assert.equal(P.run('markLeg(60, 25, 12)'), 'FINAL');
  for (const stage of ['h2', 'falcon']) {
    P.run(`SW.career.dev.jump('${stage}'); SW.career.begin(); applyGlider(SW.career.current().glider);
      S.schoolApproach = { down: { x: -1, z: 0 }, released: true };`);
    for (const count of [2, 3]) {
      P.run(`{ const save = SW.career.progress();
        save.flights = ${count + (stage === 'falcon' ? 2 : 0)};
        save.falconFlights = ${stage === 'falcon' ? count : 0};
        store.set('career', JSON.stringify(save)); }`);
      assert.equal(P.run('markLeg(0, 60, 45)'), count === 2 ? 'DOWNWIND' : '');
      assert.ok(P.run('SW.career.guided()'));
    }
  }
  assert.deepEqual(P.errors, []);
  console.log('Lookout loads before Dusty, then the marker guides all three legs after handoff.');
})();
