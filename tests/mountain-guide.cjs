// Run with node tests/mountain-guide.cjs
'use strict';
const assert = require('node:assert/strict');
const career = { step: 1, day: 2, seen: { welcome: 1, h1: 1, h2: 1 } };
const P = require('./page.cjs').open({ saved: { world: 'hills', flights: 3, career: JSON.stringify(career) } });
(async () => {
  await P.click('#btnCareer');
  // The mountain card is not shown: Dusty talks on the ramp and in the air (tests/flight-talk.cjs)
  await P.wait(5, "SW.career.progress().seen.tour && state === 'ready'");
  assert.equal(P.run('SW.career.progress().seen.mountain'), 1);
  assert.equal(P.run('E.world.key'), 'lookout');
  assert.ok(!P.run('SW.menuWorld'));
  // (height: m above the landing field)
  P.run(`SW.career.begin(); state = 'flying'; applyGlider('alpha');
    const markLeg = (along, across, height) => {
      const { x, z } = E.world.lz;
      S.pos.set(x + along, E.groundAt(x, z) + height, z + across);
      S.vdir.set(1, 0, 0); // (along downwind)
      S.agl = height; updatePip(); return pip.hidden ? '' : pipD.textContent;
    };
    S.schoolApproach = { down: { x: 1, z: 0 }, released: false, kind: 'roof' };`);
  assert.equal(P.run('markLeg(0, 60, 60)'), '', 'none while the instructor has the bar');
  assert.equal(P.run('S.schoolApproach.released = true; markLeg(0, 700, 100)'), '', 'none far from the field');
  assert.equal(P.run('markLeg(0, 60, 120)'), 'DOWNWIND', 'from the red house on, at any height');
  assert.equal(P.run('markLeg(0, 60, 85)'), 'DOWNWIND');
  assert.equal(P.run('markLeg(95, 60, 75)'), 'DOWNWIND', 'still high: it holds at the downwind end');
  assert.equal(P.run('markLeg(95, 60, 32)'), 'BASE');
  assert.equal(P.run('markLeg(105, 16, 23)'), 'FINAL');
  assert.equal(P.run('markLeg(60, 25, 12)'), 'FINAL');
  for (const stage of ['h2', 'falcon']) {
    P.run(`SW.career.dev.jump('${stage}'); SW.career.begin(); applyGlider(SW.career.current().glider);
      S.schoolApproach = { down: { x: -1, z: 0 }, released: true, kind: 'roof' };`);
    for (const count of [9, 10]) {
      P.run(`{ const save = SW.career.progress(); save.flights = ${count}; store.set('career', JSON.stringify(save)); }`);
      assert.equal(P.run('markLeg(0, 60, 45)'), count === 9 ? 'DOWNWIND' : '');
      assert.equal(P.run('SW.career.guided()'), count === 9);
    }
  }
  // While a task asks for the box, its corners give way to the same three below 300 ft
  P.run(`SW.career.dev.jump('six');
    { const save = SW.career.progress(); save.flights = 7; save.falconFlights = 5; save.solo = 1; save.done.both360 = 1; store.set('career', JSON.stringify(save)); }
    SW.career.begin(); SW.careerTasks.reset(); S.schoolApproach = null;`);
  assert.ok(P.run('SW.career.tasks().some(t => t.box)'));
  assert.ok(P.run('markLeg(0, 60, 120); !!SW.careerUi.corner()'));
  assert.equal(P.run('markLeg(0, 60, 80)'), 'DOWNWIND');
  assert.ok(P.run('!SW.careerUi.corner()'));
  assert.deepEqual(P.errors, []);
  console.log('Lookout loads before Dusty; downwind, base and final show from the handover on, and below 300 ft on a box task.');
})();
