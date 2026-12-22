/* Steering switch test (SOS-180): with TILT picked only tilt flies the glider, with TOUCH picked only a finger does, and a device whose
   tilt is missing or refused is flown by touch. Runs the real input files of the Simulator and of the Arcade on a small stand-in page, with
   made-up fingers and tilt readings. No packages needed.
   Run: node tests/steering.cjs [rootDir]
   Uses: src/input/input-state.js, devices.js and steering.js, and the Arcade's copies. The rest of the game is stood in for below.
   What it can't show: a real sensor, a real finger, or how the switch looks (try those on a phone). */
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));

/* A page with only what the input files touch. device: { touch: has a touch screen, permission: what an iPhone's question answers }. */
function startPage(folder, { touch = true, permission, saved = {} } = {}) {
  const store = { ...saved },
    timers = [],
    listeners = {},
    elements = {},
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
      addEventListener() {}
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
    vgS: { v: 0, target: 0 },
    VG_KEYS: {},
    invertPitch: false,
    simpleCtl: () => false,
    launchTap() {
      page.taps = (page.taps || 0) + 1;
    },
    togglePause() {},
    toggleCam() {},
    setVG() {}
  });
  page.window = page;
  if (permission !== undefined)
    page.DeviceOrientationEvent = { requestPermission: () => (asked.permission++, Promise.resolve(permission)) };
  for (const f of ['input-state.js', 'devices.js', 'steering.js']) {
    const file = path.join(root, folder, 'src/input', f);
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
    timeOut: () => timers.splice(0).forEach(fn => fn && fn())
  };
}

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok ? '' : ` (got ${got})`}`);
}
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
  check(
    'tilt refused: touch steers, the switch says so',
    g.run('steering.by()') === 'touch' && g.switchShows() === 'touch' && !g.note.hidden,
    g.switchShows()
  );
  g.fingerDown(1, 400, 200);
  g.fingerTo(1, 550, 200);
  check('tilt refused: a drag banks', g.fly() > 0.2, g.run('input.roll'));

  g = startPage(folder);
  g.timeOut();
  check(
    'no sensor: touch steers, the switch says so',
    g.run('steering.by()') === 'touch' && g.switchShows() === 'touch' && !g.note.hidden,
    g.switchShows()
  );
  g.tiltTo(0);
  check('a late first reading brings tilt back', g.switchShows() === 'tilt' && g.note.hidden, g.switchShows());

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
  console.log(failed ? `\n${failed} FAILED` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();
