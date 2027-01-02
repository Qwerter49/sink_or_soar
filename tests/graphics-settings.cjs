/* The separate graphics settings (src/render/gfx-options.js, the page in src/ui/graphics-settings.js, the frame rate limit in src/app/main-loop.js):
     phone, computer   what the page offers, a pick by hand and the way back to the level, what is saved, and that untouched settings change nothing
     phoneAuto         a phone's Auto resolution: starts at 100%, what counts as slow and what doesn't; phoneKept, phoneWeek: what a later visit starts at
     slow              a slow computer: the level steps down by itself, but not over settings picked by hand, and a limit is not taken for slowness
     ready             Max paints its big pictures a piece in each frame: how they are shared out, and that nobody flies meanwhile
     brake             150% on Ultra and Max goes down when the graphics card is too busy, and other picks don't
     flight            the same flight, step by step, with and without a frame rate limit
   Run: npm run graphics. The parts run side by side, each in a process of its own, because a page needs the whole global scope. Needs three (npm install).
   What it can't show: the pictures (tests/playtest/graphics.cjs draws them), the page's layout (src/dev/hud-sizes.html) and real frame rates. */
'use strict';
const { spawn } = require('child_process');

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
const openPage = o => require('./page.cjs').open({ saved: { world: 'lookout', mode: 'free', flights: 1, ...o.saved }, phone: o.phone });
const PAGE_DATE = 1766600000000; // ms: when every page of page.cjs starts
const launched = P => P.click('#btnFlyLast').then(() => P.wait(20, "state === 'ready'"));
// The settings page's lines and switches that show, by name.
const offers = P =>
  P.run(`[...$('gfxRows').querySelectorAll('.pick'), ...$('gfxEffects').querySelectorAll('.toggle')]
    .filter(e => !e.hidden).map(e => e.querySelector('span').textContent).join(', ')`);
const choicesOf = (P, name) =>
  P.run(`[...$('gfxRows').querySelector('[aria-label="${name}"]').querySelectorAll('.opt-t')].map(e => e.textContent).join(' ')`);
const press = (P, name, words) =>
  P.run(
    `[...$('gfxRows').querySelector('[aria-label="${name}"]').querySelectorAll('button')].find(b => b.textContent.startsWith('${words}')).click()`
  );
const savedPicks = P => JSON.parse(P.store.get('groundhorny.gfxOwn') || '{}');

const PARTS = {
  async phone() {
    const P = openPage({ phone: true });
    await P.click('SETTINGS');
    await P.click('#btnGfxMenu');
    check('the page opens over the menu', P.shows('#gfxSet') && !P.shows('#menu'));
    check(
      'a phone has the settings that do something on its graphics',
      offers(P) === 'RESOLUTION, SHADOWS, TREE DISTANCE, FRAME RATE, BRIGHTNESS, FIELD OF VIEW, CLOUDS, Anti-aliasing, Dark corners, Blur in fast turns',
      offers(P)
    );
    check('no 150% and no High shadows on a phone', /100%$/.test(choicesOf(P, 'RESOLUTION')) && /Medium$/.test(choicesOf(P, 'SHADOWS')));
    check('all of it is as the level has it', P.text('#gfxNow') === 'Everything as in PHONE GRAPHICS.', P.text('#gfxNow'));
    press(P, 'SHADOWS', 'Off');
    press(P, 'BRIGHTNESS', '+');
    check('a pick is saved', JSON.stringify(savedPicks(P)) === '{"shadows":"off","brightness":110}', savedPicks(P));
    check('and named', P.text('#gfxNow') === 'PHONE GRAPHICS with your changes: shadows.', P.text('#gfxNow'));
    await P.click('#btnGfxLevel');
    check('back to the level: your brightness stays', JSON.stringify(savedPicks(P)) === '{"brightness":110}', savedPicks(P));
    press(P, 'RESOLUTION', '50%');
    await P.click('#btnGfxBack');
    check('BACK shows the menu again', P.shows('#menu') && !P.shows('#gfxSet'));
    await P.click('#btnStepBack');
    check('a flight starts with the picks', await launched(P), P.errors);
    await P.click('#btnPause');
    await P.click('#btnGfx');
    check('the pause menu opens the page too', P.shows('#gfxSet') && !P.shows('#pauseMenu'));
    // (counted in the 3D scene: the tiles of trees that are drawn)
    const treesDrawn = () =>
        P.run(`(() => { let n = 0; SW.engine.scene.traverse(o => { if (o.isInstancedMesh && o.visible) n++; }); return n; })()`),
      before = treesDrawn();
    P.run("SW.gfxOptions.set('trees', 'near')");
    await P.wait(5, 'false');
    check('a shorter tree distance shows while paused', treesDrawn() < before, [before, treesDrawn()]);
    await P.click('#btnGfxBack');
    check('and gets it back', P.shows('#pauseMenu'));
    check('no errors', !P.errors.length, P.errors);
  },

  async computer() {
    const P = openPage({ phone: false, saved: { gfx: 'high', gfxUltra: '1', gfxOwn: '{"trees":"far","shadows":"huge","nonsense":1}' } }),
      O = 'SW.gfxOptions';
    check(
      'saved picks come back, without what does not exist',
      P.run(`${O}.byHand().join()`) === 'trees' && P.run(`${O}.get('shadows')`) === 'medium'
    );
    check('SETTINGS names them', P.text('#gfxMix') === 'HIGH with your changes: tree distance.', P.text('#gfxMix'));
    await P.click('SETTINGS');
    await P.click('#btnGfxMenu');
    await P.click('[data-q=high]');
    check('picking the level again puts them back', P.run(`${O}.byHand().length`) === 0 && P.run("$('gfxMix').hidden"));
    const size = () => P.run('sun.shadow.mapSize.x');
    check('High has shadows of 2048', size() === 2048, size());
    P.run(`${O}.set('shadows', 'high')`);
    check('by hand: 4096', size() === 4096, size());
    P.run('setQuality("low")');
    check('they stay when only the level moves', size() === 4096 && P.run(`${O}.get('trees')`) === 'normal', size());
    await P.click('[data-q=high]');
    check('until a level is picked', size() === 2048, size());
    P.run(`${O}.set('aa', false)`);
    check('no reload is asked for before the first flight', !P.run(`${O}.needsReload()`));
    await P.click('#btnGfxBack');
    await P.click('#btnStepBack');
    check('launches', await launched(P), P.errors);
    P.run(`${O}.set('aa', true)`);
    await P.click('#btnPause');
    await P.click('#btnGfx');
    check(
      'anti-aliasing says that it needs one now',
      P.shows('#btnGfxReload') && /ends this flight/.test(P.text('#gfxNote')),
      P.text('#gfxNote')
    );
    const greyed = () => P.run("[...$('quality').querySelectorAll('button')].filter(b => b.disabled).map(b => b.dataset.q).join()");
    check('in a flight the levels that reload are greyed out', greyed() === 'fx,phone', greyed());
    await P.click('[data-q=low]');
    check(
      'another level is picked without ending the flight',
      P.run('SW.gfx.level() + " " + state') === 'low paused',
      P.run('SW.gfx.level() + " " + state')
    );
    await P.click('[data-q=high]');
    // the shadows off: no picture of them, and every place is outside it
    P.run(`${O}.set('shadows', 'off')`);
    const shade = P.run('new THREE.Vector4(S.pos.x, S.pos.y, S.pos.z, 1).applyMatrix4(sun.shadow.matrix).x');
    check('SHADOWS off', shade === 2 && P.run('sun.shadow.autoUpdate') === false, shade);
    P.run(`${O}.set('shadows', 'low')`);
    check('and on again', P.run('sun.shadow.autoUpdate') === true && size() === 1024);
    const fov = () => P.run('camera.fov');
    P.run('state = "flying"; for (let i = 0; i < 300; i++) updateCamera(1 / 60)');
    const usual = fov();
    P.run(`${O}.set('fov', 0); for (let i = 0; i < 300; i++) updateCamera(1 / 60)`);
    const before = fov();
    check('FIELD OF VIEW starts 30 degrees wider than the built-in view', Math.abs(usual - before - 30) < 0.2, [before, usual]);
    P.run(`${O}.set('fov', 15); for (let i = 0; i < 300; i++) updateCamera(1 / 60)`);
    check('FIELD OF VIEW adds to the camera', Math.abs(fov() - before - 15) < 0.2, [before, fov()]);
    P.run(`${O}.set('fov', 50); for (let i = 0; i < 300; i++) updateCamera(1 / 60)`);
    check('and goes up to 50 degrees more', Math.abs(fov() - before - 50) < 0.2, [before, fov()]);
    check('no errors', !P.errors.length, P.errors);
  },

  async slow() {
    const P = openPage({ phone: false, saved: { gfx: 'high', gfxUltra: '1' } });
    // so many seconds of flying at so many frames a second, from a fresh start
    P.run(`var said = [], flying = (fps, seconds) => { state = 'flying'; autoDone = false; fpsT = fpsN = fpsGoes = 0; said = [];
      for (let i = 0; i < fps * seconds; i++) autoQuality(1 / fps); state = 'menu'; return quality; };
      showFlash = t => said.push(t);`);
    const O = 'SW.gfxOptions';
    check('fast enough: High stays', P.run('flying(40, 7)') === 'high');
    P.run(`${O}.set('fps', 30)`);
    check('a limit of 30 is not slowness', P.run('flying(28, 7)') === 'high');
    check('but 20 with it is', P.run('flying(20, 7)') === 'low', P.run('quality'));
    P.run(`${O}.set('fps', 0); setQuality('high'); ${O}.set('trees', 'far')`);
    check(
      'with a pick by hand the level stays, and the game says so once',
      P.run('flying(15, 20)') === 'high' && P.run('said.length') === 1,
      P.run('said')
    );
    check('and the page says what helps', /ran slowly/.test(P.run('SW.gfxPage.sync(); $("gfxNote").textContent')));
    P.run(`${O}.set('trees', 'normal'); ${O}.set('brightness', 120)`);
    check('brightness is no such pick', P.run('flying(15, 7)') === 'low');
  },

  async phoneAuto() {
    const P = openPage({ phone: true });
    P.run('window.devicePixelRatio = 4; SW.gfxPage.sync()');
    const says = P.run("$('gfxRows').querySelector('.opt-s').textContent");
    check('a phone starts at 100%', says === '100%', says);
    check('launches', await launched(P), P.errors);
    // so many seconds at so many pictures a second. fps: a number, or f(share) for a phone whose speed goes with the pixels
    P.run(`var auto = SW.gfxOptions.phoneAuto, at = 1e6, picture = dt => autoQuality(Math.min(dt, 0.05), (at += 1000 * dt)), other = s => { state = s; picture(0.05); },
      flying = (fps, seconds) => { const was = state; state = 'flying';
        for (let t = 0; t < seconds; ) { const dt = 1 / (fps.call ? fps(auto.share()) : fps); picture(dt); t += dt; }
        state = was; return auto.share(); };`);
    check('and the picture is drawn that way', P.run('SW.gfx.autoRatio()') === 4, P.run('SW.gfx.autoRatio()'));
    check('60 a second is not slow, on a screen that can do 120', P.run('flying(60, 60)') === 1);
    check('nor are the first seconds of a flight', P.run("other('launch'); flying(20, 7)") === 1);
    check('nor is standing on the ramp', P.run("for (let i = 0; i < 900; i++) other('ready'); auto.share()") === 1);
    check('nor is 10x', P.run('simSpeed = 10; flying(20, 60); simSpeed = 1; auto.share()') === 1);
    check('nor is one long gap', P.run('flying(60, 9); picture(600); flying(60, 7)') === 1);
    P.run("SW.gfxOptions.set('fps', 30)");
    check('nor is a limit of 30', P.run('flying(29, 30)') === 1);
    P.run("SW.gfxOptions.set('fps', 0)");
    check('a phone that shows 30 whatever it draws goes back up', P.run('flying(30, 60)') === 1, P.run('auto.share()'));
    check('and nothing is kept of it', !P.store.get('groundhorny.phoneRes'), P.store.get('groundhorny.phoneRes'));
    P.run("SW.gfxOptions.set('resolution', 'auto')");
    check('a bit slow: one step', P.run('flying(s => 35 / s / s, 60)') === 0.75, P.run('auto.share()'));
    check('which is kept', /^0.75 /.test(P.store.get('groundhorny.phoneRes')), P.store.get('groundhorny.phoneRes'));
    P.run("SW.gfxOptions.set('resolution', 'auto')");
    check('picking Auto again starts at the top', P.run('auto.share()') === 1 && !P.store.get('groundhorny.phoneRes'));
    check('very slow: straight to the lowest', P.run('flying(s => 5 / s / s, 30)') === 0.25, P.run('auto.share()'));
    P.run("SW.gfxOptions.set('resolution', 1)");
    P.run('flying(15, 60)');
    check('a pick by hand stays', P.run("SW.gfxOptions.get('resolution')") === 1 && !P.store.get('groundhorny.phoneRes'));
    check('no errors', !P.errors.length, P.errors);
  },

  async phoneKept() {
    const P = openPage({ phone: true, saved: { phoneRes: `0.5 ${PAGE_DATE - 3600 * 1000}` } });
    P.run('window.devicePixelRatio = 3');
    check('the next visit starts at what worked', P.run('SW.gfx.autoRatio()') === 1.5, P.run('SW.gfx.autoRatio()'));
  },

  async phoneWeek() {
    const P = openPage({ phone: true, saved: { phoneRes: `0.5 ${PAGE_DATE - 8 * 24 * 3600 * 1000}` } });
    P.run('window.devicePixelRatio = 3');
    check('a week later it tries 100% again', P.run('SW.gfx.autoRatio()') === 3, P.run('SW.gfx.autoRatio()'));
  },

  async ready() {
    const P = openPage({ phone: false, saved: { gfx: 'high', gfxUltra: '1' } });
    check('launches', await launched(P), P.errors);
    // the queue (X.work in render/ultra/core.js)
    P.run(require('fs').readFileSync(require('path').join(__dirname, '../src/render/ultra/core.js'), 'utf8'));
    P.run(`var W = SW.ultra.work, did = [], E0 = SW.engine.renderer;
      SW.engine.renderer = { getContext: () => ({ flush() {} }), setRenderTarget() {} };
      for (const n of [1, 2, 3, 4]) W.add('a', () => did.push(n), 0.5); W.last('a', () => did.push('end')); W.add('b', () => did.push('b'));`);
    const step = () => P.run('did.length = 0; [W.step(), did.join()].join(" ")');
    check('a frame paints its share', step() === 'false 1,2' && step() === 'false 3,4,end' && step() === 'true b' && step() === 'true ');
    P.run(
      "W.add('a', () => did.push('no'), 1); W.last('a', () => did.push('given back')); W.add('b', () => did.push('b')); did.length = 0; W.drop('a')"
    );
    check(
      'what is dropped is not painted, only given back',
      P.run('W.finish() + " " + did.join()') === 'true given back,b',
      P.run('did.join()')
    );
    // the frame loop while there is more to come
    P.run(`SW.engine.renderer = E0; SW.ultra = null; freshRun(); placeFlying(new THREE.Vector3(0, 0, -1), 0, 900, -900);
      var left = 5, drawn = 0, clock = last; SW.gfx.prepare = () => (SW.gfx.preparing = --left > 0); SW.gfx.render = () => drawn++;
      requestAnimationFrame = () => 0; nextPicture = 0;`);
    const air = () => P.run('frame(clock += 1000 / 60); [drawn, S.airT, S.pos.y].join(" ")'),
      first = air(),
      held = [air(), air(), air()];
    check('nobody flies and nothing is drawn while Max gets ready', /^0 /.test(first) && held.every(h => h === first), [first, held]);
    air();
    air();
    check('then the flight goes on', P.run('drawn > 0') && P.run('S.airT') > +first.split(' ')[1], [P.run('drawn'), P.run('S.airT')]);
    // the limit Max starts with
    const fps = l => P.run(`SW.gfx.level = () => '${l}'; SW.gfxOptions.get('fps')`);
    check('FRAME RATE starts at 60 on Max, without a limit below it', fps('max') === 60 && fps('ultra') === 0 && fps('high') === 0);
    P.run("SW.gfx.level = () => 'max'; SW.gfxOptions.set('fps', 0)");
    check('and No limit can be picked there', P.run("SW.gfxOptions.get('fps')") === 0);
    check('no errors', !P.errors.length, P.errors);
  },

  async brake() {
    const P = openPage({ phone: false, saved: { gfx: 'high', gfxUltra: '1' } }),
      source = f => require('fs').readFileSync(require('path').join(__dirname, '../src/render/ultra', f), 'utf8');
    check('launches', await launched(P), P.errors);
    P.run(source('core.js'));
    P.run('SW.ultra.pass = () => ({ uniforms: {} });');
    P.run(source('post.js'));
    /* A card that needs full ms for the whole picked resolution, for s seconds: a picture every 1000 / fps ms, or as often as it can.
       pixels: the screen's own to one of the page's, which Auto's 1.5 at the most depends on. Gives the lowest share drawn, and the last. */
    P.run(`SW.gfx.level = () => 'max';
      var card = (pick, full, s, fps = 60, pixels = 1, from = 1) => {
        SW.gfxOptions.get = key => (key === 'resolution' ? pick : key === 'fps' ? fps : true);
        SW.gfx.autoRatio = () => Math.min(1.5, pixels);
        SW.engine.renderer.getPixelRatio = () => (pick === 'auto' ? Math.min(1.5, pixels) : pick * pixels);
        SW.ultra.scale = from; SW.ultra.gpuMs = 0;
        let low = 1;
        for (let t = 0; t < s * 1000; ) {
          const ms = full * SW.ultra.drawnShare() ** 2, frame = Math.max(1000 / fps, ms);
          SW.ultra.adapt(ms, frame);
          low = Math.min(low, SW.ultra.drawnShare());
          t += frame;
        }
        return [low, SW.ultra.drawnShare()].map(x => +x.toFixed(2)).join(' ');
      };`);
    const card = (...a) => P.run(`card(${a.map(x => JSON.stringify(x)).join(', ')})`),
      is = (what, got, want) => check(what, got === want, got);
    is('150% stays in full on a card that has room', card(1.5, 9, 30), '1 1');
    const busy = card(1.5, 15, 60).split(' ');
    check(
      'a card at 90% of its time draws less, also when no picture is late, and it settles',
      busy[0] === busy[1] && busy[0] > 0.67 && busy[0] < 1,
      busy
    );
    is('a card that is far too slow comes down to the pixels of Auto', card(1.5, 80, 30), '0.67 0.67');
    is('on a screen with 2 x 2 pixels to one too', card(1.5, 95, 60, 60, 2), '0.5 0.5');
    is('at 3 pictures a second it takes three pictures', card(1.5, 330, 0.9), '0.67 0.67');
    is('and if it still crawls, three more to the lowest of Auto', card(1.5, 330, 1.5), '0.4 0.4');
    is('Auto comes down as quickly', card('auto', 330, 0.9), '0.6 0.6');
    is('but 100% stays as picked there too', card(1, 330, 9), '1 1');
    is('with room again it goes back up', card(1.5, 6, 40, 60, 1, 0.67).split(' ')[1], '1');
    is('a limit of 30 gives the card twice the time', card(1.5, 20, 30, 30), '1 1');
    is('100% stays as picked', card(1, 80, 30), '1 1');
    is('Auto stays in full while no picture is late', card('auto', 15, 30), '1 1');
    is('and goes down to 60% on a slow card', card('auto', 80, 60), '0.6 0.6');
    check('no errors', !P.errors.length, P.errors);
  },

  /* One flight for each limit and screen: launch, prone, turns, pulling in and pushing out, with the same chance numbers. What is drawn takes
     its chance numbers from another list, since fewer pictures would take fewer of them. */
  async flight(limit, screen) {
    const H = require('./harness.cjs')(undefined, 1, true); // (own ids: a new object in the world draws no other sky)
    const log = H.run(`(() => {
      SW.gfxOptions.set('fps', ${limit}); store.set('mode', 'free'); mode = 'free'; stillMenu.rest = () => false;
      applyGlider('sport'); resetRun(); state = 'ready'; result.hidden = true;
      const chance = Math.random, picture = drawPicture; let pictures = 0, k = 1;
      const others = () => (k = (k * 48271) % 2147483647) / 2147483647;
      drawPicture = (...a) => { pictures++; Math.random = others; picture(...a); Math.random = chance; };
      readInput = () => {
        const t = S.airT, run = state === 'launch';
        input.pitch = run ? clamp(0.12 + S.lA / 12, -1, 1) : t < 8 ? 0 : [0.5, 0, -0.3, 0][Math.floor(t / 3) % 4];
        input.roll = run ? clamp(-S.lB / 10, -1, 1) : t < 8 ? 0 : [0.5, 0, -0.5, 0][Math.floor(t / 2) % 4];
      };
      let clock = last = 1000; const log = [], steps = s => { for (let i = 0; i < s * ${screen}; i++) frame(clock += 1000 / ${screen}); };
      steps(1); startLaunch(); steps(6); S.pos.y += 600; // (well clear of the trees)
      for (let i = 0; i < 8; i++) { steps(5); log.push([state, S.pos.x, S.pos.y, S.pos.z, S.v, S.airT].join(' ')); }
      return JSON.stringify({ pictures, log });
    })()`);
    console.log('FLIGHT ' + log);
  }
};

const [part, ...args] = process.argv.slice(2);
if (part) {
  PARTS[part](...args)
    .catch(e => check('the test ran to its end', false, e.stack))
    .then(() => process.exit(failed ? 1 : 0));
} else
  (async () => {
    const start = (...what) =>
      new Promise(done => {
        const child = spawn(process.execPath, [__filename, ...what]);
        let out = '';
        child.stdout.on('data', d => (out += d));
        child.stderr.on('data', d => (out += d));
        child.on('close', code => done({ out, code }));
      });
    const FLIGHTS = [
      [0, 60],
      [30, 60],
      [0, 144],
      [60, 144],
      [0, 75],
      [30, 75]
    ]; // limit, the screen's own rate
    const pages = ['phone', 'phoneAuto', 'phoneKept', 'phoneWeek', 'computer', 'slow', 'ready', 'brake'],
      [flights, results] = await Promise.all([
        Promise.all(FLIGHTS.map(([limit, screen]) => start('flight', limit, screen))),
        Promise.all(pages.map(name => start(name)))
      ]);
    results.forEach((r, i) => {
      console.log(`\n${pages[i]}\n${r.out.trim()}`);
      if (r.code) failed++;
    });
    console.log('\nflight');
    const logs = flights.map(f => {
      const line = f.out.split('\n').find(l => l.startsWith('FLIGHT '));
      return line ? JSON.parse(line.slice(7)) : { log: [f.out], pictures: 0 };
    });
    for (let i = 0; i < FLIGHTS.length; i += 2) {
      const [free, limited] = [logs[i], logs[i + 1]],
        [limit, screen] = FLIGHTS[i + 1],
        rate = limited.pictures / 47; // (47 s in all)
      check(
        `a ${screen} Hz screen, limit ${limit}: the same flight to the last digit`,
        /^flying/.test(free.log[7]) && free.log.join() === limited.log.join(),
        [free.log, limited.log]
      );
      check(`and about ${limit} pictures a second`, Math.abs(rate - limit) < limit * 0.05, rate);
    }
    console.log(failed ? `\n${failed} parts or checks FAILED` : '\nAll graphics settings checks passed');
    process.exit(failed ? 1 : 0);
  })();
