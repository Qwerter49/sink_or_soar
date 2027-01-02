/* A Full day at Lookout, played through on a phone's page without a picture: the pick in the menu, the set-up area and its buttons, the clock at
   its three paces, flights that count and flights that don't, the end of the day, what is kept between visits, the sun and its light at every
   hour, and the hills' shadows. And that nobody who leaves the pick on Midday meets any of it (src/modes/full-day.js, src/ui/setup-area.js, src/render/day-light.js,
   src/render/hill-shade.js, docs/FULL-DAY.md), and that the Arcade still runs.
   Run: node tests/full-day.cjs            every part, each in its own process
        node tests/full-day.cjs day        one of them
   Uses: page.cjs, three (npm install). How it looks: tests/playtest/full-day.cjs and day-light.cjs. */
'use strict';
const { open } = require('./page.cjs');

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
const near = (a, b, by) => Math.abs(a - b) <= by;
const MINUTE = 1 / 60; // hours

// What a player's fingers and keys do.
const act = P => ({
  hour: () => P.run('SW.day.hour'),
  state: () => P.run('state'),
  key: (type, code, key) =>
    P.run(`window.dispatchEvent({ type: '${type}', code: '${code}', key: '${key}', preventDefault() {}, stopPropagation() {} })`),
  finger: (type, id) =>
    P.run(`document.getElementById('${id}').dispatchEvent({ type: '${type}', preventDefault() {}, stopPropagation() {} })`),
  // Every new day begins calm, so that a launch before 10 doesn't hang on the wind from behind (that has a test of its own: tail-launch.cjs)
  calmMornings: () => P.run('SW.fullDay.MORNINGS.downhill.chance = SW.fullDay.MORNINGS.headwind.chance = 0'),
  // Through the menu to the last page at Lookout, for a flight type
  async lastPage(type = 'Free flight') {
    await P.click('CUSTOM FLIGHT');
    await P.click('Tennessee');
    await P.click('Lookout');
    await P.click(type);
  },
  // The bar held as a pilot does on the run, then hands off
  steady: () =>
    P.run(`readInput = () => {
      input.pitch = state === 'launch' ? clamp(0.12 + S.lA / 12, -1, 1) : 0;
      input.roll = state === 'launch' ? clamp(-S.lB / 10, -1, 1) : 0;
    }`),
  // Touch down on the landing field where the glider is now (landing itself has tests of its own)
  async touchDown() {
    P.run(`S.pos.set(E.world.lz.x, E.groundAt(E.world.lz.x, E.world.lz.z) + 2.7, E.world.lz.z); land()`);
    await P.wait(3);
  }
});

const PARTS = {
  /* ---------- Midday: as it always was ---------- */
  async midday() {
    const P = open({ saved: { flights: 3, world: 'lookout', mode: 'free', dayWeather: 'steady', windLevel: 1 } }),
      A = act(P);
    await A.lastPage();
    check(
      'the flight types have Daily flying, and leave the Daily comp to the competition page',
      /Daily flying/.test(P.text('#modes')) && !/Daily comp|Wingman/.test(P.text('#modes'))
    );
    check('Free flight stays at midday, with a wind to pick', !P.run('SW.fullDay.picked()') && P.shows('#winds'));
    check('the button says LAUNCH', P.text('#btnFly') === 'LAUNCH');
    await P.click('#btnFly');
    await P.wait(60, "state === 'ready'");
    await P.wait(0.5);
    check('LAUNCH stands you on the ramp', A.state() === 'ready');
    check('no clock, no set-up area, no way to it', !P.run('SW.day.on') && !P.shows('#setup') && !P.shows('#btnSetup'));
    check('the bar on top says FREE FLIGHT', P.text('#gateC') === 'FREE FLIGHT', P.text('#gateC'));
    check('its best score keeps its old place', P.run('bestKey()') === 'best.lookout.free.v2', P.run('bestKey()'));
    await A.touchDown();
    check('a flight is not written into a day', !P.store.has('groundhorny.fullDay') && P.text('#btnAgain') === 'LAUNCH AGAIN');
    await P.click('#btnMenu');
    // Only free flight at Lookout has the choice.
    await P.click('CUSTOM FLIGHT');
    await P.click('Tennessee');
    await P.click('Lookout');
    await P.click('Freestyle');
    P.run(`store.set('dayKind', 'full')`);
    check('freestyle is flown at midday, even when Daily flying was picked last', !P.run('SW.fullDay.picked()'));
    P.run(`switchWorld('hensons'); pickMode('free')`);
    check('nor has Henson\u2019s Gap', !P.run('SW.fullDay.picked()') && !/Daily/.test(P.text('#modes')));
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- One day from dawn to END THE DAY ---------- */
  async day() {
    const P = open({
        saved: { flights: 3, world: 'lookout', mode: 'free', dayWeather: 'steady', windLevel: 1, glider: 'falcon', launchKind: 'tow' }
      }),
      A = act(P);
    A.calmMornings();
    await A.lastPage('Daily flying');
    check('the button says START DAY, and the rows for aerotow and wind go', P.text('#btnFly') === 'START DAY' && !P.shows('#launchPick') && !P.shows('#winds')); // prettier-ignore
    await P.click('#btnFly');
    await P.wait(60, "state === 'setup'");
    await P.wait(0.5); // (the first pictures up there)
    check(
      'the day starts at the set-up area at 6:40 AM, before sunrise',
      A.state() === 'setup' && near(A.hour(), 6 + 40 * MINUTE, 2 * MINUTE),
      A.hour()
    );
    check('its buttons and the pause button show', ['#btnDayEnd', '#btnDayRush', '#btnToRamp', '#btnPause'].every(P.shows));
    check('the pilot is not drawn', P.run('!body.visible && !strap.visible'));
    check('the glider is still in its bag (setup-stages.cjs sets it up)', P.run('setupStages.active() && !glider.visible'));
    await P.click('#btnStageSkip');
    await P.wait(0.5);
    check('...and is drawn once set up', P.run('glider.visible'));
    const eye = P.run(
      `({ up: camera.position.y - E.groundAt(camera.position.x, camera.position.z), out: E.world.setup.you.z - E.world.start.z })`
    );
    check('you look out of your own eyes, 1.7 m up', near(eye.up, 1.7, 0.01), eye);

    // You stand clear of the trees and buildings. (Build 603 put the spawn point among trees, as in the picture Jay took there, so the view is not
    // checked for trees in the way: the valley is seen between them. Walking round them is in tests/setup-walk.cjs.)
    const clear = P.run(`(() => {
      const at = new V3(camera.position.x, camera.position.y, camera.position.z);
      return Math.min(E.treeClear(at), E.boxClear(at));
    })()`);
    check('you stand clear of every tree and building', clear >= 0, clear);

    // The three paces
    let h = A.hour();
    await P.wait(10);
    check('10 s at the set-up area is 10 seconds', near(A.hour() - h, MINUTE / 6, 0.02 * MINUTE), (A.hour() - h) * 60);
    h = A.hour();
    A.finger('pointerdown', 'btnDayRush');
    await P.wait(2.5);
    P.run(`window.dispatchEvent({ type: 'pointerup', pointerId: 1 })`);
    check('SPEED UP THE DAY: 2.5 s are an hour', near(A.hour() - h, 1, 0.03), A.hour() - h);
    h = A.hour();
    await P.wait(2);
    check('let go, and it is back to waiting', near(A.hour() - h, MINUTE / 30, 0.01 * MINUTE), (A.hour() - h) * 60);
    h = A.hour();
    A.key('keydown', 'KeyF', 'f');
    await P.wait(1);
    A.key('keyup', 'KeyF', 'f');
    check('F does the same on a keyboard', near(A.hour() - h, 0.4, 0.03), A.hour() - h);
    await P.click('#btnPause');
    h = A.hour();
    await P.wait(5);
    check('the pause menu stops the day', A.hour() === h && P.shows('#pauseMenu'));
    check('...and offers no flight to end', !P.shows('#btnEnd') && !P.shows('#btnRestart'));
    await P.click('#btnResume');
    check('RESUME goes back to the set-up area', A.state() === 'setup');

    // To the ramp and back
    await P.click('#btnToRamp');
    await P.wait(1);
    check('TO THE RAMP: ready to launch', A.state() === 'ready' && !P.run('atSetup') && P.shows('#btnSetup'));
    check(
      'you stand exactly where a Midday flight starts',
      P.run('Math.hypot(S.pos.x - E.world.start.x, S.pos.z - E.world.start.z) < 1e-9 && body.visible')
    );
    check('the bar on top has the time', /^DAILY \u00b7 \d+:\d\d AM$/.test(P.text('#gateC')), P.text('#gateC'));
    h = A.hour();
    await P.wait(10);
    check('waiting on the ramp is waiting too', near(A.hour() - h, MINUTE / 6, 0.02 * MINUTE));
    await P.click('#btnSetup');
    await P.wait(1);
    check('SET-UP leads back', A.state() === 'setup');
    A.key('keydown', 'Space', ' ');
    await P.wait(1);
    check('Space goes to the ramp, not over the edge', A.state() === 'ready', A.state());

    // A flight that is left does not count
    A.steady();
    const launched = A.hour();
    P.run('launchTap()');
    await P.wait(15, "state === 'flying' && S.airT > 2");
    check('launched', A.state() === 'flying', A.state());
    h = A.hour();
    await P.wait(12);
    check('flying is real time', near((A.hour() - h) * 3600, 12, 0.5), (A.hour() - h) * 3600);
    P.run('SW.setSimSpeed(10)');
    h = A.hour();
    await P.wait(3);
    check('10x takes the day along', near((A.hour() - h) * 3600, 30, 1), (A.hour() - h) * 3600);
    P.run('SW.setSimSpeed(20)');
    h = A.hour();
    await P.wait(3);
    check(
      '20x too',
      near((A.hour() - h) * 3600, 60, 2) && P.run(`$('btnSpeed20').getAttribute('aria-pressed')`) === 'true',
      (A.hour() - h) * 3600
    );
    P.run('SW.setSimSpeed(1)');
    await P.click('#btnPause');
    check('in the air END FLIGHT is there', P.shows('#btnEnd') && P.shows('#btnRestart'));
    await P.click('#btnQuit');
    check('MENU: back to midday and no clock', A.state() === 'menu' && !P.run('SW.day.on'));
    await P.click('#btnFlyLast');
    await P.wait(5, "state === 'setup'");
    check('FLY AGAIN: back on top, at the time of the launch', A.state() === 'setup' && near(A.hour(), launched, 2 * MINUTE), [A.hour(), launched]); // prettier-ignore
    check('...with no flight written down', P.run('SW.fullDay.info().flights.length') === 0);

    // Two that do
    for (const n of [1, 2]) {
      await P.click('#btnToRamp');
      await P.wait(1);
      P.run('launchTap()');
      await P.wait(15, "state === 'flying' && S.airT > 2");
      const down = A.hour();
      await A.touchDown();
      check(`flight ${n}: the results keep the light you landed in`, near(A.hour() - down, 0, 0.01), A.hour() - down);
      check(`flight ${n} stands in the day\u2019s table`, P.run('SW.fullDay.info().flights.length') === n && /YOUR DAY SO FAR/.test(P.text('#resTable'))); // prettier-ignore
      await P.click('BACK ON TOP');
      await P.wait(1);
      check('BACK ON TOP: the set-up area, an hour later', A.state() === 'setup' && near(A.hour() - down, 1, 0.03), A.hour() - down);
    }
    check('the best flight has a list of its own', P.store.has('groundhorny.best.lookout.free.v2.day') && !P.store.has('groundhorny.best.lookout.free.v2')); // prettier-ignore

    // END THE DAY takes two taps
    await P.click('#btnDayEnd');
    check('END THE DAY asks once more', P.text('#btnDayEnd').startsWith('TAP AGAIN') && A.state() === 'setup');
    await P.click('#btnDayEnd');
    const day = P.run('SW.fullDay.info()');
    check('the day is over, with its points added up', day.over && day.pts === day.flights[0].pts + day.flights[1].pts && day.pts > 0, day);
    check('the results show the day, not one flight', P.shows('#result') && /DAY OVER/.test(P.text('#resTag')) && !P.shows('#resStats') && !P.shows('#btnAnalysis') && / in the air$/.test(P.text('#resTitle'))); // prettier-ignore
    check('the best day is kept', +P.store.get('groundhorny.best.lookout.free.v2.day.total') === day.pts);
    await P.click('#btnResBoard');
    check(
      'MY BESTS lists the day',
      /Daily flying/.test(P.text('#boardList')) &&
        /Most time in the air/.test(P.text('#boardList')) &&
        /Best day/.test(P.text('#boardList')),
      P.text('#boardList')
    );
    await P.click('#btnBoardClose');
    await P.click('NEW DAY');
    await P.wait(1);
    check(
      'NEW DAY starts at 6:40 AM with no flights',
      near(A.hour(), 6 + 40 * MINUTE, 2 * MINUTE) && P.run('SW.fullDay.info().flights.length') === 0
    );
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- The sun and its light (src/render/day-light.js) ---------- */
  async light() {
    const P = open({ saved: { flights: 3, world: 'lookout', mode: 'free', dayWeather: 'steady', windLevel: 1 } }),
      A = act(P);
    // Everything that this step of the plan changes, in one string: the lamps, the sky's paint, the haze, the clouds' light, the painted sun
    const all = () =>
      P.run(`JSON.stringify([E.SUN_DIR, E.PAINT_SUN, E.sun.color, E.sun.intensity, E.hemi.color, E.hemi.groundColor, E.hemi.intensity,
        E.scene.fog.color, E.scene.fog.density, E.scene.background, E.renderer.toneMappingExposure, E.air, SW.cloudShade.uniforms.uCSk.value,
        [...E.gradSky.geometry.attributes.color.array]])`);
    await A.lastPage();
    await P.click('#btnFly');
    await P.wait(60, "state === 'ready'");
    await P.wait(0.5);
    const midday = all(),
      painted = P.run('JSON.stringify([E.PAINT_SUN, [0, 300, -900, 2500].map(z => E.sunVis(z / 3, E.groundAt(z / 3, z), z))])');
    check('Midday: one sun for everything, and no other sky', P.run(`E.SUN_DIR.equals(E.PAINT_SUN) && !SW.dayLight.now && E.gradSky.visible && !E.scene.getObjectByName('the sky of a Full day')`)); // prettier-ignore
    await P.click('#btnPause');
    await P.click('#btnQuit');
    await P.click('CUSTOM FLIGHT');
    await P.click('Tennessee');
    await P.click('Lookout');
    await P.click('Daily flying');
    await P.click('#btnFly');
    await P.wait(60, "state === 'setup'");
    await P.wait(0.5);

    // Where the sun stands: x to the right of launch, z behind it
    const at = async hour => {
      P.run(`SW.day.start(${hour})`);
      await P.wait(0.1);
      return P.run(`({ x: E.SUN_DIR.x, y: E.SUN_DIR.y, z: E.SUN_DIR.z, sun: E.sun.color.clone(), sky: E.hemi.color.clone(), haze: E.air.haze.clone(),
        exposure: E.renderer.toneMappingExposure })`);
    };
    const dawn = await at(7.1),
      ten = await at(10),
      two = await at(14),
      evening = await at(19),
      last = await at(19.9);
    check('sunrise is behind launch, a little to the right', dawn.z > 0.6 && dawn.x > 0.3 && dawn.y < 0.05, dawn);
    check('it climbs behind you and is high up on the left at 2 PM', ten.z > 0.6 && ten.y > 0.5 && two.y > 0.85 && two.x < 0, [ten, two]);
    check('it sets over the valley, a little left of straight out', last.z < -0.9 && last.x < -0.2 && last.y < 0.05, last);
    const sky = () => P.run(`(() => { const s = E.scene.getObjectByName('the sky of a Full day'), d = s.material.uniforms.uDisc.value;
      return { seen: s.visible && !E.gradSky.visible, first: s.renderOrder < 0 && !s.material.depthWrite, up: Math.asin(d.y) / DEG, blush: SW.dayLight.now.blush, shines: E.sun.color.r,
        aside: Math.atan2(d.x, d.z) - Math.atan2(E.SUN_DIR.x, E.SUN_DIR.z), light: Math.asin(E.SUN_DIR.y) / DEG }; })()`); // prettier-ignore
    const lastSky = sky();
    check('the sun\u2019s disc stands where the sun is', lastSky.seen && Math.abs(lastSky.up - P.run('SW.day.sunAt(19.9).el')) < 0.05 && Math.abs(lastSky.aside) < 1e-3, lastSky); // prettier-ignore
    check('...and is painted on the sky before all else, so that it goes down behind the hills', lastSky.first);
    await at(20.25);
    const after = sky();
    check('after sunset it is under the horizon, nothing is lit by it, and the sky blushes', after.up < -3 && after.shines === 0 && after.blush > 0.4 && after.light > 0, after); // prettier-ignore
    await at(6.75);
    const early = sky();
    check('and before sunrise too', early.up < -3 && early.shines === 0 && early.blush > 0.4, early);
    const warmth = c => c.r / c.b;
    check(
      'its light is warm in the evening and warmer at sunset',
      warmth(evening.sun) > 1.5 * warmth(two.sun) && warmth(last.sun) > warmth(evening.sun)
    );
    check('the sky is dimmer at sunset, and your eyes open up', last.sky.g < 0.6 * two.sky.g && last.exposure > 1.5 * two.exposure);
    const kept = JSON.parse(midday);
    check('2 PM has the colours of Midday', ['sun', 'sky'].every((k, i) => two[k].getHex() === kept[i ? 4 : 2]) && two.exposure === kept[10], [two.exposure, kept[10]]); // prettier-ignore
    check(
      'what is painted into the land stays as at midday',
      P.run('JSON.stringify([E.PAINT_SUN, [0, 300, -900, 2500].map(z => E.sunVis(z / 3, E.groundAt(z / 3, z), z))])') === painted
    );
    // The clouds' shadows lie on the far side from the sun (computers only: phones have none)
    P.run('SW.FEAT.cloudShadows = true');
    const side = async hour => {
      await at(hour);
      await P.wait(0.2);
      return P.run(
        `(() => { const S = SW.cloudShade.uniforms, n = S.uCSn.value; return n && S.uCS.value.slice(0, n).map(v => [v.x, v.y]); })()`
      );
    };
    const noon = await side(14),
      six = await side(18);
    check('the clouds\u2019 shadows move with the sun', !!noon && !!six && JSON.stringify(noon) !== JSON.stringify(six));

    // The midday sky is painted once, when the world is built: the Full day has its own, coloured anew for every picture
    await at(9);
    const paints = () => P.run('E.gradSky.geometry.attributes.color.version'),
      once = paints();
    await P.wait(10); // (5 minutes of the day)
    check('a Full day never paints the midday sky again', paints() === once, paints() - once);
    await P.click('#btnToRamp');
    await P.wait(1);
    A.steady();
    P.run('launchTap()');
    await P.wait(15, "state === 'flying' && S.airT > 2");

    // Back to a Midday flight: everything is as it was, to the last digit
    await P.click('#btnPause');
    await P.click('#btnQuit');
    P.run(`SW.fullDay.pick('mid')`);
    await P.click('#btnFlyLast');
    await P.wait(20, "state === 'ready'");
    await P.wait(0.5);
    check('a Midday flight after it has exactly the old light', !P.run('SW.day.on') && all() === midday);
    check('...and under its own sky', P.run(`E.gradSky.visible && !E.scene.getObjectByName('the sky of a Full day').visible`));
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- The hills' shadows (src/world/hill-shadows.js, src/render/hill-shade.js) ---------- */
  async shadows() {
    const P = open({ saved: { flights: 3, world: 'lookout', mode: 'free', dayWeather: 'steady', windLevel: 1 } }),
      A = act(P);
    await A.lastPage();
    await P.click('#btnFly');
    await P.wait(60, "state === 'ready'");
    await P.wait(0.5);
    check('Midday: no hill takes any sun away, and no map is made', P.run(`(() => { const U = SW.hillShade.uniforms;
      return U.uHillK.value.y === 0 && U.tHill.value[0] === null && SW.hillShade.at(0, 200, -500) === 1; })()`)); // prettier-ignore
    await P.click('#btnPause');
    await P.click('#btnQuit');
    await A.lastPage('Daily flying');
    // (a graphics chip that can read the map at the corners, as every phone's can)
    P.run('E.renderer.capabilities = { isWebGL2: true, maxVertexTextures: 16, getMaxAnisotropy: () => 1 }');
    await P.click('#btnFly');
    await P.wait(60, "state === 'setup'");
    await P.wait(3);
    check('Full day: the shadows are there within 3 s', P.run('SW.hillShade.uniforms.uHillK.value.y') === 1);

    /* The map against a straight look along the sun's rays, at places all over the land. sunny(x, z): is that place in the sun now. */
    P.run(`
      var sunny = (x, z) => {
        const S = E.SUN_DIR, level = Math.hypot(S.x, S.z), y = E.sampleH(x, z) + 1;
        for (let t = 8; t < 40000; t = t * 1.01 + 4) {
          const up = y + (S.y / level) * t;
          if (up > E.world.maxH) return true;
          if (up < E.sampleH(x + (S.x / level) * t, z + (S.z / level) * t)) return false;
        }
        return true;
      };
      var shine = (x, z) => SW.hillShade.at(x, E.sampleH(x, z), z);
      var clockTo = hour => { SW.day.start(hour); SW.dayLight.frame(); };
      var rand01 = SW.util.makeRand(5);
      var places = (n, [x0, x1, z0, z1]) => Array.from({ length: n }, () => [x0 + rand01() * (x1 - x0), z0 + rand01() * (z1 - z0)]);
      var LAND = { 'round launch': places(500, [-1600, 1600, -2200, 400]), 'in the valley': places(500, [-12000, 16000, -6900, 2500]), 'farther off': places(300, [-16000, 40000, -30000, 7000]) };`);
    for (const where of ['round launch', 'in the valley', 'farther off']) {
      const wrong = [7.6, 8, 8.5, 9.5, 12, 17, 18.5, 19, 19.4].map(hour =>
        P.run(`(() => { clockTo(${hour}); const L = LAND['${where}']; return L.filter(([x, z]) => Math.abs(shine(x, z) - sunny(x, z)) > 0.6).length / L.length; })()`)
      ); // prettier-ignore
      check(`the shadows ${where} fall where the sun says, at nine hours`, Math.max(...wrong) < 0.06, wrong);
    }

    /* When the sun comes and goes, against the times worked out for the plan (docs/FULL-DAY.md, "Where the fog lies"): first and last quarter of an
       hour, in steps of 5 minutes, that a place has the sun. */
    P.run(
      `var sunTimes = (x, z) => { const lit = []; for (let h = 7; h < 20; h += 1 / 12) { clockTo(h); if (shine(x, z) > 0.5) lit.push(h); } return [lit[0], lit[lit.length - 1]]; }`
    );
    const lz = P.run('sunTimes(E.world.lz.x, E.world.lz.z)'),
      brow = P.run('sunTimes(E.world.start.x, E.world.start.z + 40)'),
      face = P.run('[-1200, -800, -400, 0, 400, 800, 1200].map(x => sunTimes(x, E.world.start.z - 350)[0])');
    console.log('       landing field', lz, 'launch', brow, 'the face', face.map(h => +h.toFixed(2)).join(' '));
    check('the sun reaches the landing field about 8 AM', near(lz[0], 8, 0.4), lz);
    check('launch has it from soon after sunrise', brow[0] < 7.7, brow);
    check(
      'it comes over the brow onto the face between 8 and 9:40',
      face.every(h => h > 7.9 && h < 9.7),
      face
    );
    check('Sand Mountain takes it from the landing field between 7 PM and sunset, and from launch later', lz[1] > 19 && lz[1] < 19.9 && brow[1] > lz[1], [lz, brow]); // prettier-ignore

    // A glider high over the valley is still in the sun when the ground under it is not
    P.run('clockTo(19.7)');
    const [low, high] = P.run(
      '[0, 700].map(up => SW.hillShade.at(E.world.lz.x, E.groundAt(E.world.lz.x, E.world.lz.z) + up, E.world.lz.z))'
    );
    check('at 7:42 PM the landing field is dark and the air 700 m over it is not', low < 0.1 && high > 0.9, [low, high]);

    // SPEED UP THE DAY: an hour in 2.5 s. No place goes from sun to shade, or back, from one picture to the next
    const jump = P.run(`(() => {
      const step = SW.day.PACE.rush / 3600 / 60, spots = LAND['round launch'].concat(LAND['in the valley']).slice(0, 700);
      let was = null, most = 0, at = 0;
      for (let h = 7; h < 20; h += step) {
        clockTo(h);
        const now = spots.map(([x, z]) => shine(x, z));
        if (was) now.forEach((v, i) => { if (Math.abs(v - was[i]) > most) { most = Math.abs(v - was[i]); at = [h, ...spots[i], was[i], v]; } });
        was = now;
      }
      return [most, at];
    })()`);
    check('speeding up the day, no place changes by more than half from one picture to the next', jump[0] < 0.5, jump);

    // Clouds and hills throw their shadows away from the same sun
    P.run('clockTo(9)');
    const on = P.run('SW.hillShade.uniforms.uHillOn.value'),
      sun = P.run('({ x: E.SUN_DIR.x, z: E.SUN_DIR.z })');
    check('the hills\u2019 shadows follow the sun of the clouds\u2019 shadows', Math.abs(on.x * sun.z - on.z * sun.x) < 1e-6 && on.x * sun.x + on.z * sun.z > 0, [on, sun]); // prettier-ignore

    await P.click('#btnPause');
    await P.click('#btnQuit');
    P.run(`SW.fullDay.pick('mid')`);
    await P.click('#btnFlyLast');
    await P.wait(20, "state === 'ready'");
    await P.wait(0.5);
    check('a Midday flight after it has no such shadows', P.run('SW.hillShade.uniforms.uHillK.value.y') === 0);
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- A day kept from the last visit, and the dusk ---------- */
  async sunset() {
    const kept = { hour: 19.2, over: false, wind: { level: 1, cross: 9 }, morning: { pick: 'chance', kind: 'downhill', foggy: 0.6, fromBehind: 1.5 }, flights: [{ at: 14, air: 1800, pts: 900, how: 'LANDED' }] }, // prettier-ignore
      P = open({
        saved: {
          flights: 3,
          world: 'lookout',
          mode: 'free',
          dayWeather: 'steady',
          windLevel: 1,
          dayKind: 'full',
          fullDay: JSON.stringify(kept)
        }
      }),
      A = act(P);
    await A.lastPage('Daily flying');
    check(
      'the menu says where the day stands',
      P.text('#btnFly') === 'CONTINUE' && /7:12 PM/.test(P.text('#gearNote')),
      P.text('#gearNote')
    );
    await P.click('#btnFly');
    await P.wait(60, "state === 'setup'");
    await P.wait(0.5); // (the first pictures up there)
    check('the day goes on at 7:12 PM', near(A.hour(), 19.2, 2 * MINUTE), A.hour());
    check('...with the wind direction it had', P.run('wind.dayCross') === 9 && P.run('wind.dayOff') === 9);
    check('...and with the morning it had', P.run('SW.day.foggy') === 0.6 && P.run('SW.day.fromBehind') === 1.5);
    // In the air at dusk, 20 minutes after sunset: the flight goes on, and its landing ends the day.
    await P.click('#btnToRamp');
    await P.wait(1);
    A.steady();
    P.run('launchTap()');
    await P.wait(15, "state === 'flying' && S.airT > 2");
    P.run('SW.day.start(SW.day.DUSK - 0.0001)');
    await P.wait(5);
    check('dusk does not end a flight', A.state() === 'flying' && P.run('SW.day.over'));
    await A.touchDown();
    check('landing after it ends the day', /DAY OVER/.test(P.text('#resTag')) && P.text('#btnAgain') === 'SEE YOUR DAY', P.text('#resTag'));
    await P.click('SEE YOUR DAY');
    check(
      '...and leads to the whole day',
      P.text('#btnAgain') === 'NEW DAY' && / in the air$/.test(P.text('#resTitle')),
      P.text('#resTitle')
    );
    check('both flights count', P.run('SW.fullDay.info().flights.length') === 2 && P.run('SW.fullDay.info().pts') > 900);
    // Standing on top at dusk: the day is over by itself.
    await P.click('NEW DAY');
    await P.wait(1);
    P.run('SW.day.start(SW.day.DUSK - 0.01)');
    await P.wait(38); // 36 seconds until dusk
    check(
      'waiting past sunset ends the day',
      P.run('SW.fullDay.info().over') && P.shows('#result') && /No flights/.test(P.text('#resTitle'))
    );
    // A controller at the set-up area, and a blown launch
    await P.click('NEW DAY');
    await P.wait(1);
    const h = A.hour();
    P.run('setupArea.pad([], i => i === 2)');
    await P.wait(1);
    P.run('setupArea.pad([], () => false)');
    check('controller: X held speeds up the day', near(A.hour() - h, 0.4, 0.03), A.hour() - h);
    // (your glider's next step is on the button at the bottom: that is A's, and Y goes to the ramp in any case)
    P.run('setupArea.pad([true], () => false)');
    await P.wait(1);
    check('controller: A does what the button at the bottom says', A.state() === 'setup');
    P.run('setupArea.pad([false, false, false, true], () => false)');
    await P.wait(1);
    check('controller: Y goes to the ramp', A.state() === 'ready');
    const before = A.hour();
    P.run(`state = 'launch'`);
    await P.wait(0.1);
    P.run(`blowLaunch('launch-pop')`);
    await P.wait(4);
    check('a blown launch costs an hour and no points', near(P.run('SW.fullDay.info().hour') - before, 1, 0.02) && P.run(`SW.fullDay.info().flights[0].how`) === 'BLOWN LAUNCH', P.run('SW.fullDay.info()')); // prettier-ignore
    check('no errors on the way', !P.errors.length, P.errors);
  }
};

(async () => {
  const only = process.argv[2];
  if (only) {
    await PARTS[only]();
    process.exit(failed ? 1 : 0);
  }
  const { spawn } = require('child_process');
  for (const part of Object.keys(PARTS)) {
    let text = '';
    const run = spawn(process.execPath, [__filename, part]);
    run.stdout.on('data', d => (text += d));
    run.stderr.on('data', d => (text += d));
    run.on('exit', code => {
      console.log(`--- ${part}\n${text}`);
      if (code) process.exitCode = 1;
    });
  }
})();
