/* The training hills (docs/TRAINING-HILLS.md, src/world/worlds/hills.js): the ground is that of the real hills, both launches stand and fly, the
   site loads without the maps of Lookout and Henson's Gap, changing between the sites works in both orders, and the light is that of 8 to 10 AM.
   Run: npm run hills. Each part opens its own page in its own process. Needs three (npm install).
   What it can't show: how it looks, and loading times on a real phone. */
'use strict';
const { spawn } = require('child_process');
const { open } = require('./page.cjs');

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
const FT = 3.28084,
  LOADED = "state === 'ready'"; // standing on launch
// Hold the bar as a pilot does on the launch run, then hands off
const STEADY = `readInput = () => {
  input.pitch = state === 'launch' ? clamp(0.12 + S.lA / 12, -1, 1) : 0;
  input.roll = state === 'launch' ? clamp(-S.lB / 10, -1, 1) : 0;
}`;
async function quitToMenu(P) {
  await P.click('#btnPause');
  await P.click('#btnQuit');
  await P.wait(1.5);
}

const PARTS = {
  // The ground, against what was measured on the lidar when the hills were planned (feet above the sea, within 1.5 ft)
  async ground() {
    const P = open({ saved: { world: 'hills', mode: 'free', flights: 1, windLevel: 0 } });
    await P.click('#btnFlyLast');
    check('the site is built', await P.wait(20, LOADED), P.errors);
    const feet = (x, z) => P.run(`E.gridH(${x}, ${z})`) * FT,
      near = (a, b) => Math.abs(a - b) <= 1.5;
    for (const [what, x, z, ft] of [
      ['the small hill is 768 ft at the top', -157.6, -127.8, 767.7],
      ['the big hill is 796 ft at the loop road', 96.3, 251.2, 796.5],
      ['the wooded knoll is 757 ft', -83.1, 173.3, 757.3],
      ['the field between them is 719 ft', 0, 47, 719]
    ])
      check(what, near(feet(x, z), ft), feet(x, z));
    const G = 'SW.hillsGround',
      woods = (x, z) => P.run(`E.world.canopy(${x}, ${z})`);
    check('grass on top of the small hill, 35 m all round', P.run(`${G}.open(-157.6, -127.8)`) > 35, P.run(`${G}.open(-157.6, -127.8)`));
    check('woods on the knoll and west of the small hill', woods(-100, 170) > 0.9 && woods(-240, -100) > 0.9);
    const mown = (x, z) => P.run(`${G}.mown(${x}, ${z})`),
      tall = (x, z) => P.run(`${G}.tall(${x}, ${z})`);
    check(
      'mown at both launches, where you land and at the set-up area',
      [
        [-150, -117],
        [-103, -47],
        [94, 242],
        [58, 115],
        [195, 138]
      ].every(p => mown(...p) > 0.9)
    );
    check('tall grass between the two landing areas and in the north', tall(-10, 50) > 0.9 && tall(20, -150) > 0.9);
    check(
      'the dirt road runs from the set-up area behind the barrels to the small hill, clear of both landing areas',
      P.run(`(() => { const R = ${G}.ROAD, L = ${G}.LAUNCHES.big, far = (x, z) => (x - L.x) * L.dx + (z - L.z) * L.dz;
        return far(86, 64) > 150 && ${G}.toRoad(-171, -124) < 1 && ${G}.toRoad(190, 129) < 2 && ${G}.toRoad(-103, -47) > 19; })()`)
    );
    check(
      'no grass on the road, all along it',
      P.run(`[...${G}.ROAD, ...${G}.BIG_ROAD].every(([x, z]) => ${G}.toRoad(x, z) < 1 && E.world.noGrass(x, z))`)
    );
    // Every step of both flights, from the start to 40 m past the landing area, is open grass with nothing to hit.
    for (const hill of ['small', 'big']) {
      const least = P.run(`(() => { const L = ${G}.LAUNCHES.${hill}, p = new THREE.Vector3(); let least = 1e9;
        for (let d = 0; d <= L.field + 40; d += 2) { const x = L.x + L.dx * d, z = L.z + L.dz * d; p.set(x, E.gridH(x, z) + 3, z);
          least = Math.min(least, E.treeClear(p), E.boxClear(p), ${G}.open(x, z)); } return least; })()`);
      check(`the way off the ${hill} hill is clear of trees`, least > 10, least);
    }
    check('no errors', !P.errors.length, P.errors);
  },

  // A phone: the hills load alone, launch from both, then Lookout loads beside them
  async alone() {
    const P = open({ saved: { world: 'hills', mode: 'free', flights: 1, windLevel: 0, launchKind: 'tow' } });
    await P.click('#btnFlyLast');
    check('a launch loads the hills', (await P.wait(20, LOADED)) && P.run("E.world.key === 'hills'"), P.errors);
    const maps = P.net.nonMusic;
    check('with their own files only', maps.files.length === 4 && !maps.files.some(f => /lookout|hensons|region/.test(f)), maps.files);
    check('less than 300 KB of them', maps.bytes < 300e3, maps.bytes);
    check('menu and walking music under 1.4 MB together', P.net.bytes - maps.bytes < 1.4e6, P.net.bytes - maps.bytes);
    check('the small hill is the first choice', Math.abs(P.run('S.pos.x') + 150.3) < 1, P.run('S.pos.x'));
    P.run(STEADY);
    P.run('startLaunch()');
    check('it flies', await P.wait(12, "state === 'flying' && S.airT > 2"), P.run('state + crashCause'));
    await quitToMenu(P);

    await P.click('CUSTOM FLIGHT');
    await P.click('Tennessee');
    await P.click('Training Hills');
    check(
      'only free flight is offered here',
      P.run('modeList().map(m => m.key).join()') === 'free',
      P.run('modeList().map(m => m.key).join()')
    );
    await P.click('Free flight');
    const winds = () => P.run(`[...document.querySelectorAll('#winds .opt-t')].map(e => e.textContent).join()`);
    check('the wind goes up to medium', winds() === 'None,Weak,Medium', winds());
    check('the hills can be picked, and there is no aerotow', P.shows('#hillPick') && !P.shows('#launchPick'));
    await P.click('Big hill');
    await P.click('#btnFly');
    check('the big hill', (await P.wait(20, LOADED)) && Math.abs(P.run('S.pos.x') - 94) < 1, P.run('S.pos.x'));
    check('with the wind up its slope', P.run('E.world.wind.compass') === 345 && P.run('E.world.start.dz') < -0.9);
    P.run('startLaunch()');
    check('it flies', await P.wait(12, "state === 'flying' && S.airT > 2"), P.run('state + crashCause'));
    P.run("showResult('end')");
    check(
      'the results have no highlights, save reel or analysis',
      P.shows('#result') && !P.shows('#btnHighlights') && !P.shows('#btnSaveReel') && !P.shows('#btnAnalysis')
    );
    P.run("result.hidden = true; hud.hidden = false");
    await quitToMenu(P);

    const before = maps.files.length;
    await P.click('CUSTOM FLIGHT');
    await P.click('Tennessee');
    await P.click('Lookout');
    await P.click('Free flight');
    check('every wind again at Lookout', winds().endsWith('High,Very strong'), winds());
    check('no hill to pick at Lookout', !P.shows('#hillPick'));
    await P.click('#btnFly');
    check(
      'Lookout loads after the hills, and the aerotow that was picked for it works again',
      (await P.wait(20, "state === 'flying' && SW.tow.on")) && P.run("E.world.key === 'lookout'"),
      P.errors
    );
    check(
      'and fetches only what is missing',
      maps.files.length - before === P.run("SW.worldFiles.of('lookout').filter(f => !SW.worldFiles.of('hills').includes(f)).length")
    );
    console.log('WORLD ' + P.run(FINGERPRINT));
    check('no errors', !P.errors.length, P.errors);
  },

  // DEV > FLY THE DAY out of a paused flight at the hills has to fetch Lookout: BACK leads to the menu, and the flight there works afterwards
  async devDay() {
    const P = open({ saved: { world: 'hills', mode: 'free', flights: 1, windLevel: 0 } });
    await P.click('#btnFlyLast');
    await P.wait(20, LOADED);
    await P.click('#btnPause');
    await P.click('#btnDevPause');
    P.net.mode = 'stalled';
    await P.click('FLY THE DAY');
    await P.wait(1);
    await P.click('#btnLoadBack');
    await P.wait(1);
    check('BACK while Lookout downloads leads to the menu', P.run('state') === 'menu' && P.shows('#menu'), P.run('state'));
    P.net.mode = 'ok';
    await P.click('#btnFlyLast');
    check('and the day at Lookout can still be flown', await P.wait(30, "state === 'setup'"), P.run('state'));
    check('no errors', !P.errors.length, P.errors);
  },

  // Every flight at the hills starts at a sunrise, between 7:06 and 7:36 by its light; the Full day's clock stays still, and other sites keep midday
  async morning() {
    const P = open({ saved: { world: 'hills', mode: 'free', flights: 1, windLevel: 0 } });
    await P.click('#btnFlyLast');
    await P.wait(20, LOADED);
    const hours = P.run(`Array.from({ length: 200 }, () => (resetRun(), SW.dayLight.morning))`);
    check(
      'each flight starts at a sunrise, its own hour from 7.1 to 7.6',
      hours.every(h => h >= 7.1 && h <= 7.6) && Math.max(...hours) - Math.min(...hours) > 0.3
    );
    // [degrees up, compass bearing] of the sun that lights the picture, on this map that lies north up
    const sun = async hour => {
      P.run(`SW.dayLight.morning = ${hour}`);
      await P.wait(0.2);
      return P.run(`[Math.asin(E.SUN_DIR.y) / DEG, (Math.atan2(E.SUN_DIR.x, -E.SUN_DIR.z) / DEG + 360) % 360]`);
    };
    // A flight starts at a sunrise (7.1 to 7.6), the sun lifted clear of the trees (src/world/worlds/hills.js sunLift)
    const early = await sun(7.1),
      late = await sun(7.6);
    check('at sunrise the sun is low in the east, above the trees', early[0] > 15 && early[0] < 35 && Math.abs(early[1] - 86) < 15, early);
    check('by the end of the sunrise it is higher, still in the east', late[0] > early[0] && Math.abs(late[1] - 85) < 15, late);
    // The sun you see is ahead of the pilot and low, whichever hill: [degrees to the right of the launch's way, degrees up]
    const seen = P.run(`['small', 'big'].map(k => {
      const [az, el] = E.world.sunrise.disc[k];
      return [((az - SW.hillsGround.LAUNCHES[k].compass + 540) % 360) - 180, el];
    })`);
    check(
      'the sun is seen ahead of the pilot, low, on both hills',
      seen.every(([off, el]) => off > 0 && off < 45 && el > 1 && el < 12),
      seen
    );
    // The hills have two height grids, not Lookout's three: every number that the shadows' shader reads has to be a number
    P.run('E.renderer.capabilities = { maxVertexTextures: 16, isWebGL2: true }'); // (this page has no graphics chip to ask)
    P.run('SW.hillShade.settle(9, E.SUN_DIR)');
    P.run('delete E.renderer.capabilities'); // (the next site asks it other things)
    check('the hills cast shadows', P.run('SW.hillShade.firstSun(0, 230, 47) !== null'));
    check(
      'and the shader gets numbers it can draw with',
      P.run('[...SW.hillShade.uniforms.uHillBox.value, ...SW.hillShade.uniforms.uHillUV.value].every(Number.isFinite)')
    );
    check('the clock of a Full day does not run', !P.run('SW.day.on') && P.run('SW.day.now === SW.day.MIDDAY'));
    await quitToMenu(P);
    await P.click('CUSTOM FLIGHT');
    await P.click('Tennessee');
    await P.click('Lookout');
    await P.click('Free flight');
    await P.click('#btnFly');
    await P.wait(20, LOADED);
    await P.wait(0.5);
    check(
      'Lookout afterwards has its midday light',
      P.run('SW.dayLight.now === null && E.SUN_DIR.distanceTo(E.PAINT_SUN) < 1e-6 && E.sun.intensity === E.world.sunInt')
    );
    check('no errors', !P.errors.length, P.errors);
  },

  // Lookout loaded first, for the comparison below, then the hills
  async after() {
    const P = open({ saved: { world: 'lookout', mode: 'free', flights: 1, windLevel: 0 } });
    await P.click('#btnFlyLast');
    check('Lookout loads first', (await P.wait(20, LOADED)) && P.run("E.world.key === 'lookout'"), P.errors);
    check('with the hills on its map', P.net.files.some(f => /lookout-hills/.test(f)) && P.run('!!E.world.places.hills'));
    console.log('WORLD ' + P.run(FINGERPRINT));
    await quitToMenu(P);
    await P.click('CUSTOM FLIGHT');
    await P.click('Tennessee');
    await P.click('Training Hills');
    await P.click('Free flight');
    await P.click('#btnFly');
    check('the hills load after Lookout', (await P.wait(20, LOADED)) && P.run("E.world.key === 'hills'"), P.errors);
    check('no errors', !P.errors.length, P.errors);
  }
};
// Heights and clearances round Lookout's launch, and the order of the building steps: the same whichever site loaded first
const FINGERPRINT = `(() => {
  const out = [], p = new THREE.Vector3(), st = E.world.start;
  for (let i = -8; i <= 8; i++) for (let j = -10; j <= 2; j++) {
    const x = st.x + i * 97, z = st.z + j * 131, h = E.gridH(x, z);
    p.set(x, h + 9, z);
    out.push(+h.toFixed(4), +Math.min(99, E.treeClear(p)).toFixed(4), +Math.min(99, E.boxClear(p)).toFixed(4));
  }
  return JSON.stringify(out) + SW.worldHooks.map(f => String(f).length);
})()`;

const part = process.argv[2];
if (part) {
  PARTS[part]()
    .catch(e => check('the test ran to its end', false, e.stack))
    .then(() => process.exit(failed ? 1 : 0));
} else {
  const run = name =>
    new Promise(done => {
      const child = spawn(process.execPath, [__filename, name]);
      let text = '';
      child.stdout.on('data', d => (text += d));
      child.stderr.on('data', d => (text += d));
      child.on('close', code => done({ name, code, lines: text.split('\n') }));
    });
  Promise.all(Object.keys(PARTS).map(run)).then(results => {
    const worlds = {};
    for (const { name, code, lines } of results) {
      console.log(`\n${name}`);
      for (const line of lines)
        if (line.startsWith('WORLD ')) worlds[name] = line;
        else if (line) console.log(line);
      if (code) failed++;
    }
    console.log('\nboth orders');
    check('Lookout is the same whether it loads before or after the hills', !!worlds.alone && worlds.alone === worlds.after);
    console.log(failed ? `\n${failed} parts or checks FAILED` : '\nAll checks of the training hills passed');
    process.exit(failed ? 1 : 0);
  });
}
