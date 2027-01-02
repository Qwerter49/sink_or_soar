/* The menu on phones (src/app/still-menu.js, src/world/world-files.js): nothing of the world is loaded, built or running behind it, every menu
   page works from the sites' summary (site-cards.js), a launch loads the picked site, a weak signal never freezes the screen, and the world is
   the very same one a computer builds at start-up. Also the results screen moving a 14-day competition to the other site.
   Run: npm run phone-menu. Each part below opens its own page in its own process. Without three (npm install) only the menu part runs.
   What it can't show: how it looks, real loading times, and memory (try those on a phone). */
'use strict';
const fs = require('fs');
const { spawnSync } = require('child_process');
const { open } = require('./page.cjs');

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
const LOADED = "state === 'ready'"; // standing on launch
const onStillMenu = P => P.run("state === 'menu' && stillMenu.resting") && P.shows('#still') && P.shows('#menu') && !P.shows('#loading');
// Nothing happens on the page for 3 seconds: no frame is asked for and nothing is drawn.
async function nothingRuns(P) {
  const before = [P.frames, P.draws, P.run('wind.t')].join();
  await P.wait(3);
  return before === [P.frames, P.draws, P.run('wind.t')].join();
}
// Hold the bar as a pilot does on the launch run, then hands off (the test has no fingers on the screen).
const STEADY = `readInput = () => {
  input.pitch = state === 'launch' ? clamp(0.12 + S.lA / 12, -1, 1) : 0;
  input.roll = state === 'launch' ? clamp(-S.lB / 10, -1, 1) : 0;
}`;
// Pause the flight and go back to the main menu, as a player does.
async function quitToMenu(P) {
  await P.click('#btnPause');
  await P.click('#btnQuit');
  await P.wait(1.5);
}
/* Numbers that change if anything about the built world does: ground heights, and the clearance over trees, houses and cables, at points round
   launch and over the valley (the trees' layout comes from one long random sequence, so a single step out of place shows). */
const FINGERPRINT = `(() => {
  const out = [], p = new THREE.Vector3(), st = E.world.start;
  for (let i = -8; i <= 8; i++) for (let j = -10; j <= 2; j++) {
    const x = st.x + i * 97, z = st.z + j * 131, h = E.gridH(x, z);
    p.set(x, h + 9, z);
    out.push(+h.toFixed(4), +Math.min(99, E.treeClear(p)).toFixed(4), +Math.min(99, E.boxClear(p)).toFixed(4), +E.sampleH(x * 9, z * 9).toFixed(4));
  }
  return JSON.stringify(out) + SW.worldHooks.map(f => String(f).length);
})()`;

const PARTS = {
  /* ---------- The first start asks how to steer ---------- */
  async firstStart() {
    const P = open({ saved: { callsign: null } });
    check('a new player on a phone is asked: tilt or touch', P.shows('#steerAsk'));
    await P.click('#steerAsk [data-first="touch"]');
    check('the pick closes the question', !P.shows('#steerAsk'));
    check('the pick is saved', P.run("store.get('steer')") === 'touch', P.run("store.get('steer')"));
  },

  /* ---------- The menus, before any world exists ---------- */
  async menus() {
    const P = open({ saved: { flights: 3, world: 'lookout', mode: 'free' } });
    check('the page loads without an error', !P.errors.length, P.errors);
    await P.wait(1);
    check('the menu opens on the still picture', onStillMenu(P));
    check('someone who plays already is not asked how to steer', !P.shows('#steerAsk'));
    check(
      'no world and no 3D picture exist, and nothing of them was downloaded',
      !P.run('E.world') && !P.run('E.renderer') && !P.net.files.length
    );
    check('nothing runs behind it', await nothingRuns(P));
    check('FLY AGAIN names the last flight', /Lookout · Free flight/.test(P.text('#btnFlyLast')), P.text('#btnFlyLast'));

    const css = require('fs').readFileSync(require('path').join(__dirname, '../src/ui/card-rack.css'), 'utf8'),
      blank = JSON.parse(P.run('JSON.stringify(Object.keys(SW.worlds))')).filter(k => !css.includes(`[data-world='${k}']`));
    check('every site has a picture in Custom Flight', !blank.length, blank.join(' '));

    await P.click('CUSTOM FLIGHT');
    check('first the regions, no sites yet', P.shows('Tennessee') && P.shows('Swiss Alps') && !P.shows('Lookout'));
    await P.click('Tennessee');
    check('site page: both sites', P.shows('Lookout') && P.shows('Henson') && !P.shows('Niederhorn'));
    await P.click('Henson');
    check(
      'picking a site goes on to the flight type',
      P.run('menuPg') === 'type' && /Cross country/.test(P.text('#modes')),
      P.text('#modes')
    );
    await P.click('Cross country');
    check('task page: the site\u2019s own tasks', P.run('menuPg') === 'task' && /Across the gap/.test(P.text('#tasks')), P.text('#tasks'));
    await P.click('Open class');
    check('open class tasks', /Plateau tour/.test(P.text('#tasks')), P.text('#tasks'));
    await P.click('Plateau tour');
    check('last page: the class\u2019s glider and LAUNCH', /Litespeed/.test(P.text('#gliders')) && P.shows('#btnFly'));
    for (let i = 0; i < 5; i++) await P.click('#btnStepBack');
    check('BACK leads home, and FLY AGAIN shows the new pick', P.run('menuPg') === 'home' && /Plateau tour/.test(P.text('#btnFlyLast')));

    await P.click('#btnComp');
    await P.click('14 days');
    check('competition page: 14 days', /14 days, one task a day: Lookout first/.test(P.text('#compState')), P.text('#compState'));
    await P.click('7 days');
    await P.click('#compSite [data-csite=hensons]');
    check(
      'competition page: 7 days at Henson\u2019s',
      /^7 days/.test(P.text('#compState')) && /Henson/.test(P.text('#compHead')),
      P.text('#compHead')
    );
    await P.click('#btnStepBack');

    await P.click('MY BESTS');
    check('MY BESTS opens', /No flights saved/.test(P.text('#boardList')));
    await P.click('#btnBoardClose');
    await P.click('SETTINGS');
    check('SETTINGS: no PC graphics on a phone', P.run(`document.getElementById('quality').closest('.pick').hidden`));
    check(
      'SETTINGS: no second place for the vario',
      !P.run(`document.querySelector('[data-page=settings] .varioPick') || document.getElementById('optVario')`)
    );
    P.run(`globalThis.buzzed = 0; navigator.vibrate = () => ++buzzed; setVario(false)`);
    P.run('SW.gf.setVib(false); buzzed = 0; vibrate(50)');
    check('Vibration off: nothing vibrates', P.run('buzzed') === 0);
    P.run('SW.gf.setVib(true); vibrate(50)');
    check('Vibration on: it does', P.run('buzzed') === 1);
    await P.click('#btnSoundSettings');
    check('SOUND says that the vario is muted', /VarioMuted/.test(P.text('#mixLevels')), P.text('#mixLevels'));
    P.run(
      `(r => { r.value = 50; r.parentElement.dispatchEvent({ type: 'input', target: r }); })([...document.querySelectorAll('#mixLevels input')].pop())`
    );
    check('its slider brings it back', P.run('varioOn') && /Vario50%/.test(P.text('#mixLevels')), P.text('#mixLevels'));
    await P.click('#mixDone');
    await P.click('#btnGfxMenu');
    await P.click('Light');
    check(
      'GRAPHICS SETTINGS: the cloud choice is kept',
      P.store.get('groundhorny.cloudLook') === 'light',
      P.store.get('groundhorny.cloudLook')
    );
    await P.click('#btnGfxBack');
    await P.click('#btnHudMenu');
    await P.click('#btnHudBack');
    await P.click('#btnStepBack');
    await P.click('#btnHowHome');
    check('HOW TO FLY opens', P.shows('#howto'));
    await P.click('#btnHowtoBack');
    check(
      'still no world, no 3D picture, no download',
      !P.run('E.world') && !P.run('E.renderer') && !P.net.nonMusic.files.length && onStillMenu(P)
    );
    check('and still nothing runs', await nothingRuns(P));
    check('no errors on the way', !P.errors.length, P.errors);

    /* A weak signal: the launch says so and can be given up or tried again. */
    P.net.mode = 'offline';
    P.net.partly = 5;
    await P.click('#btnFlyLast');
    await P.wait(5); // (each file is tried again by itself first)
    check(
      'no signal: the loading screen says so',
      /did not finish downloading/.test(P.text('#loadStep')) && P.shows('TRY AGAIN') && P.shows('#btnLoadBack')
    );
    await P.click('#btnLoadBack');
    check('BACK: the menu again', onStillMenu(P) && P.shows('#btnFlyLast'));
    const kept = P.net.nonMusic.files.length;
    P.net.mode = 'stalled';
    await P.click('#btnFlyLast');
    await P.wait(5);
    check(
      'a signal that brings nothing: progress and BACK meanwhile',
      /Step 1 of 3: downloading the map, \d+%/.test(P.text('#loadStep')) && P.shows('#btnLoadBack'),
      P.text('#loadStep')
    );
    await P.click('#btnLoadBack');
    await P.click('#btnFlyLast');
    await P.wait(45);
    check('it is given up after a while', P.shows('TRY AGAIN'));
    if (!P.has3D) return;

    P.net.mode = 'ok';
    await P.click('TRY AGAIN');
    check('TRY AGAIN launches', await P.wait(20, LOADED), P.text('#loadStep') + P.errors);
    check('at the picked site', P.run('E.world.key') === 'hensons' && P.run('SW.xc.key') === 'xcs', P.run('E.world.key + SW.xc.key'));
    check('no file was downloaded twice', new Set(P.net.nonMusic.files).size === P.net.nonMusic.files.length && kept === 5, kept);
  },

  /* ---------- A phone's flights ---------- */
  async flights() {
    if (!hasThree()) return;
    const P = open({ saved: { world: 'lookout', mode: 'free', windLevel: 0, flights: 1 } });
    const sites = require('../tools/make-site-cards.cjs'),
      asLoaded = P.run('JSON.stringify([SW.worlds, SW.worldFileSizes])');
    await P.click('#btnFlyLast');
    check('a launch loads the world', await P.wait(20, LOADED), P.errors);
    await P.wait(0.5);
    check('the flight shows and draws', !P.shows('#still') && !P.shows('#loading') && !P.shows('#menu') && P.shows('#hud') && P.draws > 10);
    check('one 3D picture was made', P.renderers === 1);
    check(
      'one launch action on the ramp',
      P.shows('#launchCard') && !P.shows('#countS') && /^(TAP|SPACE) TO RUN$/.test(P.text('#launchAction'))
    );
    check('wind and stance on the launch card', /CALM/.test(P.text('#launchWind')) && !!P.text('#launchTrim'));
    // A second finger on the screen may never produce a click. Check the actual pointerdown route.
    const pressRate = id => P.run(`$('${id}').dispatchEvent({type:'pointerdown',preventDefault(){},stopPropagation(){}})`);
    const opened = () => P.run("$('btnRate').getAttribute('aria-expanded') === 'true'");
    pressRate('btnRate');
    check('compact HUD opens the speed choices', opened());
    pressRate('btnSpeed5');
    check('choosing 5x closes the choices and shows the speed', !opened() && P.run('simSpeed === 5') && P.text('#rateNow') === '5×');
    pressRate('btnRate');
    check('one tap restores real time', !opened() && P.run('simSpeed === 1') && P.text('#rateNow') === '1×');
    console.log('WORLD ' + P.run(FINGERPRINT));

    const [cards, sizes] = JSON.parse(asLoaded);
    const H = { run: P.run },
      real = sites.makeCards(H),
      realSizes = sites.fileSizes(H);
    if (P.run('SW.race.on')) delete cards.lookout.race; // (put there by run-state.js, not by the file)
    check('site-cards.js matches the real sites (else: node tools/make-site-cards.cjs)', JSON.stringify(cards) === JSON.stringify(real));
    check(
      'its file sizes are right to 10%',
      Object.entries(realSizes).every(([f, n]) => Math.abs(sizes[f] - n) < 0.1 * n)
    );

    P.run(STEADY);
    P.run('startLaunch()');
    check('the glider flies', await P.wait(12, "state === 'flying' && S.airT > 3"), P.run('state + crashCause'));
    check('launch card clears after takeoff', !P.shows('#launchCard'));
    check('with sound', P.sound.state === 'running');
    check('flight music requested', P.net.files.includes('src/audio/music/second/air.mp3'));
    await quitToMenu(P);
    check('MENU: the still picture again', onStillMenu(P));
    check('nothing runs behind it', await nothingRuns(P));
    check(
      'menu music requested with sound running',
      P.sound.state === 'running' && P.net.files.includes('src/audio/music/second/menu.mp3'),
      P.sound.state
    );

    const world = P.run('E.world'),
      bytes = P.net.nonMusic.files.length;
    P.run('__loads = 0; __load = E.loadWorld; E.loadWorld = k => { __loads++; __load(k); }');
    await P.click('#btnFlyLast');
    check('the same site again: at once', P.run(LOADED) && P.run('__loads') === 0 && P.run('E.world') === world);
    check('with sound and drawing', P.sound.state === 'running' && !P.shows('#still'));
    await quitToMenu(P);

    await P.click('CUSTOM FLIGHT');
    await P.click('Tennessee');
    await P.click('Henson');
    await P.click('Free flight');
    await P.click('#btnFly');
    check(
      'the other site: built, not downloaded again',
      (await P.wait(20, LOADED)) && P.run('E.world.key') === 'hensons' && P.net.nonMusic.files.length === bytes
    );
    P.run('startLaunch()');
    check('and flies', await P.wait(12, "state === 'flying' && S.airT > 3"), P.run('state + crashCause'));
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- A 14-day competition moves from Lookout to Henson's Gap after day 7 ---------- */
  async competition() {
    if (!hasThree()) return;
    const P = open({ saved: { compSel: 'lookout:open:rx:t14' } });
    P.run(
      `SW.compKind = 't14'; for (let d = 0; d < 6; d++) SW.compOf('t14', 'open').recordDay([{ name: 'YOU', pts: 9000 }, { name: 'B', pts: 100 }]); refreshComp()`
    );
    check(
      'home page: CONTINUE COMP',
      P.text('#btnComp').startsWith('CONTINUE COMP') && /day 7 of 14/.test(P.text('#compSub')),
      P.text('#btnComp')
    );
    await P.click('#btnComp');
    await P.click('#btnCompGo');
    check('day 7 launches at Lookout', (await P.wait(20, LOADED)) && P.run('E.world.key') === 'lookout', P.errors);
    await P.click('#btnPause');
    await P.click('#btnEnd');
    await P.wait(3);
    check('the results offer day 8', P.text('#btnAgain') === 'FLY DAY 8', P.text('#btnAgain'));
    await P.click('#btnAgain');
    check(
      'day 8 launches at Henson\u2019s Gap',
      (await P.wait(20, LOADED)) && P.run('E.world.key') === 'hensons' && P.shows('#hud'),
      P.run('state')
    );
    await quitToMenu(P);
    check('back to the still menu', onStillMenu(P) && (await nothingRuns(P)));
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- A saved flight's analysis from MY BESTS, before any launch ---------- */
  async analysis() {
    if (!hasThree()) return;
    const flight =
      'FLOG.pts = Array.from({ length: 60 }, (_, i) => ({ t: 2 * i, rt: 2 * i, x: 5 * i, y: 700, z: -100 - 9 * i, g: 300, v: 12, vz: 0, hd: 0 }))';
    const P = open({ saved: { world: 'lookout', mode: 'free', scoresReset: '2026-12-13', 'best.lookout.free.v2': 1234 } });
    P.run(`${flight}; store.set('track.best.lookout.free.v2', SW.analysis.pack()); FLOG.pts.length = 0`);
    await P.click('MY BESTS');
    await P.click('ANALYSIS');
    check('ANALYSIS loads the site first', await P.wait(20, "state === 'analysis'"), P.errors);
    await P.wait(0.5);
    check('and draws', !P.shows('#still') && !P.shows('#loading') && P.draws > 10);
    P.run('SW.analysis.close()');
    await P.wait(1.5);
    check('closing it stops the world again', P.run('stillMenu.resting') && P.shows('#still') && (await nothingRuns(P)));
    check('no errors on the way', !P.errors.length, P.errors);
  },

  /* ---------- A browser without 3D ---------- */
  async no3D() {
    if (!hasThree()) return;
    const P = open({ webgl: false, saved: { flights: 1, mode: 'free' } });
    await P.click('#btnFlyLast');
    await P.wait(5);
    check('no 3D: the loading screen says so', /could not start the 3D view/.test(P.text('#loadStep')), P.text('#loadStep'));
    await P.click('#btnLoadBack');
    check('BACK: the menu still works', onStillMenu(P));
  },

  /* ---------- A computer: the same menu, but the map downloads while it is open ---------- */
  async computer() {
    if (!hasThree()) return;
    const P = open({ phone: false, saved: { world: 'lookout', mode: 'free', windLevel: 0, flights: 1 } });
    await P.wait(1);
    check('a computer opens on the still picture too, with no world', onStillMenu(P) && !P.run('E.world') && !P.run('E.renderer'));
    P.run('SW.worldFiles.ahead()'); // (the page calls it when it has loaded)
    await P.wait(1);
    const files = P.run("SW.worldFiles.of('lookout').length"); // (those of the picked site)
    check(
      'the map downloads meanwhile, and nothing is built',
      P.net.nonMusic.files.length === files && !P.run('E.world'),
      P.net.nonMusic.files.length
    );
    check('nothing runs behind the menu', await nothingRuns(P));
    await P.click('#btnFlyLast');
    await P.wait(3);
    check('a launch builds the site and stands on the ramp', P.run(LOADED) && P.run("E.world.key === 'lookout'") && !P.shows('#still'));
    check('and downloads nothing twice', P.net.nonMusic.files.length === files, P.net.nonMusic.files.length);
    await quitToMenu(P);
    check('back on the menu nothing runs', onStillMenu(P) && (await nothingRuns(P)));
    check('no errors', !P.errors.length, P.errors);
  },
  // A page of tools (?menu=live) builds its world at start-up and shows it behind the menu.
  async liveMenu() {
    if (!hasThree()) return;
    const P = open({ phone: false, stillMenu: false, saved: { world: 'lookout', mode: 'free', windLevel: 0 } });
    await P.wait(1);
    check(
      'with ?menu=live the world is behind the menu',
      P.run("E.world.key === 'lookout' && state === 'menu'") && P.draws > 30 && !P.shows('#still')
    );
    check('and downloads nothing later', P.net.nonMusic.files.length === 0 && P.run('SW.worldFiles.ready()'));
    check('no errors', !P.errors.length, P.errors);
  },
  // The same phone page with the world loaded the old way, for the comparison below.
  async liveWorld() {
    if (!hasThree()) return;
    const P = open({ stillMenu: false, saved: { world: 'lookout', mode: 'free', windLevel: 0, flights: 1 } });
    await P.click('#btnFlyLast');
    console.log('WORLD ' + P.run(FINGERPRINT));
  }
};
function hasThree() {
  try {
    require.resolve('three');
    return true;
  } catch (e) {
    console.log('(skipped: needs three, npm install)');
    return false;
  }
}

const part = process.argv[2];
if (part) {
  PARTS[part]()
    .catch(e => check('the test ran to its end', false, e.stack))
    .then(() => process.exit(failed ? 1 : 0));
} else {
  const worlds = {};
  for (const name of Object.keys(PARTS)) {
    console.log(`\n${name}`);
    const r = spawnSync(process.execPath, [__filename, name], { encoding: 'utf8', maxBuffer: 1e8 });
    for (const line of (r.stdout + r.stderr).split('\n'))
      if (line.startsWith('WORLD ')) worlds[name] = line;
      else if (line) console.log(line);
    if (r.status) failed++;
  }
  if (worlds.flights || worlds.liveWorld) {
    console.log('\nthe two ways of loading');
    check('a world loaded at launch is the same as one loaded with the page', worlds.flights === worlds.liveWorld);
  }
  console.log(failed ? `\n${failed} parts or checks FAILED` : '\nAll phone menu checks passed');
  process.exit(failed ? 1 : 0);
}
