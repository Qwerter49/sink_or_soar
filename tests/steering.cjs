/* Steering switch test (SOS-180): with TILT picked only tilt flies the glider, with TOUCH picked only a finger does, and a device whose
   tilt is missing or refused is flown by touch. Also leaving the game and coming back (SOS-187): RESUME takes the way the phone is held as
   level, and no finger, key or old tilt reading from before keeps steering. Runs the real input files of the Simulator and of the Arcade on a small stand-in page, with
   made-up fingers and tilt readings. No packages needed.
   Run: node tests/steering.cjs [rootDir]
   Uses: src/input/input-state.js, devices.js and steering.js, and the Arcade's own devices.js. The rest of the game is stood in for below.
   What it can't show: a real sensor, a real finger, or how the switch looks (try those on a phone). */
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));

/* A page with only what the input files touch. device: { touch: has a touch screen, permission: what an iPhone's question
   answers, framed: the game is shown inside another page or app }. */
function startPage(folder, { touch = true, permission, framed = false, saved = {} } = {}) {
  const store = { ...saved },
    timers = [],
    listeners = {},
    elements = {},
    pageListeners = [],
    asked = { permission: 0 };
  function element(id = '') {
    const own = {},
      e = {
        id,
        hidden: false,
        dataset: {},
        style: {},
        children: [],
        firstChild: { style: {} },
        classList: { contains: () => false, toggle() {}, add() {}, remove() {} },
        attributes: {},
        setAttribute: (k, v) => (e.attributes[k] = v),
        append: c => e.children.push(c),
        addEventListener: (type, fn) => (own[type] = own[type] || []).push(fn),
        fire: (type, data) => (own[type] || []).forEach(fn => fn({ type, target: e, preventDefault() {}, stopPropagation() {}, ...data }))
      };
    return e;
  }
  const $ = id => (elements[id] = elements[id] || element(id));
  const pick = element(), // one switch and one note stand for the three menus' copies: steering.js treats every copy alike
    note = element(),
    row = element();
  const find = { '.steerPick': [pick], '.steerNote': [note], '.steerRow': [row], '.steerPick button': pick.children };
  const listen = (type, fn) => (listeners[type] = listeners[type] || new Set()).add(fn);
  const page = vm.createContext({
    console,
    Math,
    performance: { now: () => 0 },
    navigator: { maxTouchPoints: touch ? 5 : 0, getGamepads: () => [] },
    screen: { orientation: { angle: 0 } },
    matchMedia: () => ({ matches: touch }),
    addEventListener: listen,
    requestAnimationFrame() {},
    setTimeout: fn => timers.push(fn),
    clearTimeout: id => (timers[id - 1] = null),
    MutationObserver: function () {
      this.observe = () => {};
    },
    document: {
      body: element('body'),
      createElement: () => element(),
      querySelectorAll: s => find[s] || [],
      getElementById: $,
      hidden: false,
      addEventListener: (type, fn) => type === 'visibilitychange' && pageListeners.push(fn)
    },
    // The parts of the game that the input files read:
    $,
    store: { get: k => store[k] ?? null, set: (k, v) => (store[k] = String(v)) },
    DEG: Math.PI / 180,
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    lerp: (a, b, t) => a + (b - a) * t,
    U: { smooth: (a, b, x) => ((x = Math.max(0, Math.min(1, (x - a) / (b - a)))), x * x * (3 - 2 * x)) },
    state: 'flying',
    S: { airT: 60, agl: 500, upright: false },
    GL: { arcade: false },
    SW: {
      cold: { grip: 1 },
      snapPush: { watch: p => ({ p, fast: false }) }, // (tests/snap-push.cjs)
      fastTime: { on: () => false },
      autopilot: { holdsBar: () => false, on: () => false, tapped: () => false },
      keyBank: { roll: (key, r) => r, kept: () => 0 },
      breakup: { on: () => false },
      monkey: { bar: (r, p) => [r, p], toggle() {}, sink: () => 0, rough: I => I },
      launchStance: { keysHold: () => false, levelAgain() {} }
    },
    vgS: { v: 0, target: 0 },
    staysUpright: () => page.hills === true, // (at the training hills)
    VG_KEYS: {},
    invertPitch: false,
    launchTap() {
      page.taps = (page.taps || 0) + 1;
    },
    togglePause() {},
    toggleCam() {},
    setVG() {}
  });
  page.window = page;
  page.top = framed ? {} : page;
  if (permission !== undefined)
    page.DeviceOrientationEvent = { requestPermission: () => (asked.permission++, Promise.resolve(permission)) };
  for (const f of ['input-state.js', 'devices.js', 'steering.js']) {
    const own = path.join(root, folder, 'src/input', f), // (the Arcade shares the Simulator's input-state.js and steering.js)
      file = fs.existsSync(own) ? own : path.join(root, 'src/input', f);
    vm.runInContext(fs.readFileSync(file, 'utf8'), page, { filename: file });
  }
  const run = code => vm.runInContext(code, page),
    send = (type, data) => (listeners[type] || []).forEach(fn => fn({ timeStamp: 0, pointerType: 'touch', ...data }));
  return {
    run,
    page,
    asked,
    store,
    note,
    row,
    choose: how => pick.children.find(b => b.dataset.steer === how).fire('click'),
    switchShows: () => pick.children.find(b => b.attributes['aria-pressed'] === 'true').dataset.steer,
    // The sensor's angles for a phone held upright, 45 degrees back: roll and pitch in degrees from there.
    tiltTo: (roll, pitch = 0) => send('deviceorientation', { beta: 45 + pitch, gamma: roll }),
    fingerDown: (id, x, y) => $('c').fire('pointerdown', { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, timeStamp: 0 }),
    fingerTo: (id, x, y) => send('pointermove', { pointerId: id, clientX: x, clientY: y }),
    fingerUp: (id, x, y, t = 100) => send('pointerup', { type: 'pointerup', pointerId: id, clientX: x, clientY: y, timeStamp: t }),
    key: (code, on) => run(`keys.${code} = ${on}`),
    fly: (seconds = 3) => run(`for (let i = 0; i < ${seconds * 60}; i++) readInput(1 / 60); input.roll`),
    // As the game does it (src/ui/scoreboard-ui.js): leaving pauses the flight, and it stays paused on return until RESUME.
    leave: () => {
      page.document.hidden = true;
      pageListeners.forEach(fn => fn());
      run("state = 'paused'");
    },
    comeBack: () => {
      page.document.hidden = false;
      pageListeners.forEach(fn => fn());
    },
    resume: () => run("for (let i = 0; i < 60; i++) readInput(1 / 60); state = 'flying'"), // after a second on the pause menu
    pitch: () => run('input.pitch'),
    timeOut: () => timers.splice(0).forEach(fn => fn && fn())
  };
}

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok ? '' : ` (got ${got})`}`);
}
// TILT is picked but no reading reaches the game: touch flies, the switch still shows TILT and the note gives the reason.
const touchForNow = (g, reason) =>
  g.run('steering.by()') === 'touch' && g.switchShows() === 'tilt' && !g.note.hidden && reason.test(g.note.textContent);
const near0 = v => Math.abs(v) < 0.03;

async function testGame(name, folder) {
  console.log(`\n${name}`);
  let g = startPage(folder);
  g.tiltTo(0);
  check('new player with a sensor starts on TILT', g.switchShows() === 'tilt' && g.run('steering.by()') === 'tilt', g.switchShows());
  g.fly(0.1);
  g.tiltTo(20);
  const tilted = g.fly();
  check('TILT: tilting banks', tilted > 0.1, tilted);
  g.fingerDown(1, 400, 200);
  g.fingerTo(1, 100, 200); // a long drag to the left
  check('TILT: a drag changes nothing', Math.abs(g.fly() - tilted) < 1e-3, g.run('input.roll'));
  check('TILT: the finger looks around instead', g.run('camLook.id') === 1 && g.run('camLook.yaw') !== 0, g.run('camLook.id'));
  g.fingerUp(1, 100, 200);
  g.key('ArrowLeft', true);
  check('TILT: keys still fly', g.fly() < -0.5, g.run('input.roll'));
  g.key('ArrowLeft', false);

  g.choose('touch');
  check('the pick is saved', g.store.steer === 'touch', g.store.steer);
  check('TOUCH: tilting does nothing', near0(g.fly(5)), g.run('input.roll'));
  check('TOUCH: RECALIBRATE is hidden', g.run("$('btnCalib').hidden") === true);
  g.fingerDown(2, 400, 200);
  g.fingerTo(2, 550, 200);
  check('TOUCH: a drag to the right banks right', g.fly() > 0.2, g.run('input.roll'));
  g.fingerDown(3, 300, 200);
  g.fingerTo(3, 200, 200);
  check('TOUCH: a second finger looks around', g.run('camLook.id') === 3 && g.run('touch.id') === 2, g.run('camLook.id'));
  g.run("state = 'paused'");
  g.choose('tilt');
  check('switching drops the finger that was flying', g.run('touch.active') === false);
  g.tiltTo(12);
  g.fly(0.5); // paused: the level is not taken yet
  g.run("state = 'flying'");
  check('back on TILT: however the phone is held on resume is level', near0(g.fly()), g.run('input.roll'));
  g.tiltTo(32);
  check('and tilting from there banks', g.fly() > 0.1, g.run('input.roll'));

  g = startPage(folder, { saved: { steer: 'touch' }, permission: 'granted' });
  await g.run('enableSensors()');
  check('TOUCH picked before: an iPhone is not asked for motion access', g.asked.permission === 0, g.asked.permission);

  g = startPage(folder, { permission: 'denied' });
  check('iPhone: nothing is asked as the page opens', g.asked.permission === 0, g.asked.permission);
  await g.run('enableSensors()');
  check('tilt refused: touch steers, the switch stays on TILT, a note says why', touchForNow(g, /refused/), g.note.textContent);
  g.fingerDown(1, 400, 200);
  g.fingerTo(1, 550, 200);
  check('tilt refused: a drag banks', g.fly() > 0.2, g.run('input.roll'));

  // Missing, late and paused readings: the switch never moves by itself (the owner's phone, DEV Build 479: it went back to TOUCH).
  g = startPage(folder);
  g.choose('touch');
  g.choose('tilt');
  check('TILT picked, no reading yet: the switch is on TILT', g.switchShows() === 'tilt', g.switchShows());
  g.timeOut();
  check(
    'no reading after the wait: it stays on TILT, touch steers, a note says so',
    touchForNow(g, /No tilt readings/),
    g.note.textContent
  );
  g.run('togglePause(); steering.sync()'); // a menu opens and draws the switch again
  g.run("window.innerWidth = 400; state = 'menu'; state = 'flying'"); // the screen turns, back to the menu, a new flight
  await g.run('enableSensors()'); // LAUNCH asks for the sensor again
  g.timeOut();
  check('menus, a turned screen and a new launch leave it on TILT', touchForNow(g, /No tilt readings/), g.switchShows());
  check('the pick on TILT is saved', g.store.steer === 'tilt', g.store.steer);
  const again = startPage(folder, { saved: g.store });
  again.timeOut();
  check('and is still TILT after a reload', again.switchShows() === 'tilt' && again.store.steer === 'tilt', again.switchShows());
  g.fingerDown(1, 400, 200);
  g.fingerTo(1, 550, 200);
  const dragged = g.fly();
  g.tiltTo(15); // the first reading, long after the wait, with a finger still down
  check('a late first reading: tilt takes over from the finger, from level', dragged > 0.2 && near0(g.fly(5)), g.run('input.roll'));
  check('a late first reading: the note goes', g.switchShows() === 'tilt' && g.note.hidden, g.note.textContent);
  g.tiltTo(35);
  const before = g.fly();
  g.timeOut();
  g.fly(30); // readings pause: the app is in the background, or the screen turns
  check(
    'readings pause: tilt keeps steering, nothing switches',
    g.run('steering.by()') === 'tilt' && g.note.hidden && Math.abs(g.fly() - before) < 0.01
  );

  // Inside the Claude app, or any page that shows the game in a frame and keeps the sensor from it.
  for (const permission of [undefined, 'denied']) {
    g = startPage(folder, { framed: true, permission });
    await g.run('enableSensors()');
    g.timeOut();
    const link = g.note.children.at(-1);
    check(
      `in a frame${permission ? ', iPhone' : ''}: it stays on TILT and the note links to the game in a browser`,
      touchForNow(g, /browser/) && /^https:/.test(link.href),
      g.note.textContent
    );
  }

  /* Leaving the game and coming back. The owner's phone, Build 481r: after switching apps the glider slowly pushed out, stalled and dived,
     with almost no pitch control, until RECALIBRATE. The phone was held at another angle than at launch. */
  g = startPage(folder);
  g.tiltTo(0);
  g.fly(1);
  g.leave();
  g.comeBack();
  g.tiltTo(8, 30); // picked up again 30 degrees further back
  g.resume();
  check('back in the game on TILT: the new way of holding the phone is level', near0(g.fly(5)) && near0(g.pitch()), g.pitch());
  g.tiltTo(8, 10);
  g.fly();
  const pulled = g.pitch();
  g.tiltTo(8, 50);
  g.fly();
  check('and pitch works both ways from there', pulled > 0.3 && g.pitch() < -0.3, `${pulled}, ${g.pitch()}`);

  g = startPage(folder);
  g.tiltTo(0);
  g.fly(1);
  g.run("state = 'paused'"); // the pause button, without leaving the game
  g.tiltTo(0, 30);
  g.resume();
  check('a pause without leaving: the phone does not move the bar meanwhile', near0(g.pitch()), g.pitch());
  check('and RESUME sets the level too', near0(g.fly(5)) && near0(g.pitch()), g.pitch());

  g = startPage(folder);
  g.tiltTo(0, 30);
  g.fly(1);
  g.leave();
  g.comeBack();
  g.resume(); // no tilt reading since the return
  check('no new reading yet: the old one does not steer', near0(g.fly(3)) && near0(g.pitch()), g.pitch());
  g.timeOut();
  check('and if none comes, the note says touch steers', touchForNow(g, /No tilt readings/), g.note.textContent);
  g.tiltTo(0, -20);
  g.fly();
  check(
    'the first new reading is level and tilt steers again',
    near0(g.pitch()) && g.note.hidden && g.run('steering.by()') === 'tilt',
    g.pitch()
  );

  g = startPage(folder, { saved: { steer: 'touch' } });
  g.fingerDown(1, 400, 300);
  g.fingerTo(1, 400, 200); // a long drag up: full push out
  g.fly();
  const pushed = g.pitch();
  g.leave(); // the browser never says that the finger was lifted
  g.comeBack();
  g.resume();
  check('back in the game on TOUCH: the old drag is gone', pushed < -0.5 && near0(g.fly(5)) && near0(g.pitch()), g.pitch());
  g.fingerDown(2, 400, 200);
  g.fingerTo(2, 400, 300);
  g.fly();
  check('and a new finger flies', g.pitch() > 0.3, g.pitch());

  g = startPage(folder, { touch: false });
  check('computer without a touch screen: no switch', g.row.hidden === true);
}
(async () => {
  await testGame('Simulator', '.');
  await testGame('Arcade', 'arcade');

  // Simulator only: taps (run, prone, flare) work under both choices.
  const g = startPage('.');
  g.tiltTo(0);
  for (const how of ['tilt', 'touch']) {
    g.choose(how);
    const before = g.page.taps || 0;
    g.fingerDown(9, 300, 300);
    g.fingerUp(9, 303, 300);
    check(`${how.toUpperCase()}: a tap still launches, goes prone and flares`, g.page.taps === before + 1, g.page.taps);
  }
  // Simulator only: balancing the glider on the launch (src/sim/launch-stance.js). A finger is on the bar before the run already.
  {
    const b = startPage('.');
    b.choose('touch');
    b.run("state = 'ready'");
    b.fingerDown(1, 400, 200);
    b.fingerTo(1, 400, 280);
    b.fly();
    check('TOUCH: on the launch a finger pulls the bar in', b.pitch() > 0.3, b.pitch());
    b.fingerDown(2, 200, 300);
    check('...a second one looks around', b.run('camLook.id') === 2, b.run('camLook.id'));
    b.fingerUp(2, 201, 300);
    check('...and its tap starts the run', b.page.taps === 1, b.page.taps);
    b.run("state = 'launch'");
    b.fly();
    check('...with the bar still held', b.pitch() > 0.3, b.pitch());
    b.run("state = 'flying'; S.airT = 2; S.upright = true");
    b.fingerDown(3, 200, 300);
    b.fingerUp(3, 201, 300);
    check('...a tap of the second finger goes prone, with the first still on the bar', b.page.taps === 2, b.page.taps);
    b.run('S.airT = 60; S.upright = false');
    b.fingerDown(4, 200, 300);
    b.fingerUp(4, 201, 300);
    check('...but later in the flight it only looks around, as ever', b.page.taps === 2, b.page.taps);
    b.fingerUp(1, 400, 280, 3000);
    check('...and letting go of the bar is no tap', b.page.taps === 2, b.page.taps);
  }
  // At the training hills a lean to the side is no push or pull, and a phone a little back of level is still level; elsewhere tilt is as it was
  {
    const b = startPage('.'),
      lean = (roll, tip) => {
        b.tiltTo(roll, tip);
        b.fly();
        return b.pitch();
      };
    b.tiltTo(0);
    b.fly();
    const [side, back] = [lean(45, 0), lean(0, 4.5)];
    b.page.hills = true;
    check('TILT elsewhere: a big lean and 4.5 degrees back move the bar', Math.abs(side) > 0.05 && back < -0.02, [side, back]);
    check('TILT at the training hills: neither does', near0(lean(45, 0)) && near0(lean(0, 4.5)), b.pitch());
    check('TILT at the training hills: a flare is still all the way out', lean(0, 18) < -0.97, b.pitch());
    check('TILT at the training hills: a small pull-in is as elsewhere', lean(0, -10) > 0.1, b.pitch());
  }
  // Hands numb with cold (src/sim/cold.js): pulling in works in full, turning and pushing out don't
  {
    const b = startPage('.', { touch: false }),
      held = (code, axis) => {
        b.key(code, true);
        b.fly();
        const v = Math.abs(b.run(`input.${axis}`));
        b.key(code, false);
        b.fly();
        return v;
      },
      all = () => [held('KeyS', 'pitch'), held('KeyW', 'pitch'), held('KeyD', 'roll')];
    b.run("state = 'flying'; S.airT = 60; S.upright = false");
    const warm = all();
    b.page.SW.cold.grip = 0.12;
    const cold = all();
    check('frozen: pulling in as far as ever, pushing out and turning hardly', near0(cold[0] - warm[0]) && warm[0] > 0.9 && cold[1] < 0.3 * warm[1] && cold[2] < 0.3 * warm[2], [warm, cold]); // prettier-ignore
  }
  console.log(failed ? `\n${failed} FAILED` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();
