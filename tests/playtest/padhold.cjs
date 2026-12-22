/* Controller holds: with a made-up gamepad, checks that holding A, B or Y sets 2x, 5x or 10x flying prone, that the faster of two wins,
   that letting go goes back to the speed from before, that a quick tap on A changes no speed, and that holds do nothing on the ramp or
   upright just off launch. Also a controller without the standard layout, read through a saved button map (Y on another button).
   Run: xvfb-run -a node padhold.cjs <game folder> <picture folder>
   Uses: playtest.cjs, look.cjs. */
'use strict';
const { start } = require('./playtest.cjs'),
  { freeFlight } = require('./look.cjs');
const [root, out, mapped] = process.argv.slice(2);
// A standard pad: buttons 0 A, 1 B, 3 Y. Mapped: a non-standard pad whose Y is raw button 7, set up in SETTINGS > CONTROLLER.
const Y_RAW = mapped ? 7 : 3;
const storage = mapped
  ? { ['groundhorny.padMap:Test pad']: JSON.stringify({ 0: 0, 1: 1, 2: 2, 3: Y_RAW, 9: 9 }) }
  : {};
const P = start({ root, out, saved: { glider: 'falcon', windLevel: 1 }, storage });
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
P.run(`window.__pad = { id: 'Test pad', index: 0, connected: true, mapping: '${mapped ? '' : 'standard'}', axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => [window.__pad];
  window.dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: window.__pad }));`);
const btn = (i, on) => P.run(`window.__pad.buttons[${i}] = { pressed: ${on}, value: ${on ? 1 : 0} }`);
const speed = () => P.run('simSpeed');
const report = [];
const check = (what, got, want) => report.push((got === want ? 'ok   ' : 'FAIL ') + what + ': ' + got + (got === want ? '' : ' (want ' + want + ')'));
(async () => {
  await freeFlight(P);
  P.run("typeof padTick === 'function' && !pad.on && padTick()"); // (in case the connect event was missed)
  // On the ramp: holding A starts the run (a tap) and sets no speed.
  btn(0, true);
  P.tick(0.6);
  check('ramp, A held: state', P.run('state'), 'launch');
  check('ramp, A held: speed', speed(), 1);
  btn(0, false);
  P.tick(4, "state !== 'launch'");
  P.tick(0.5);
  check('just off launch upright, B held: speed', (btn(1, true), P.tick(0.6), speed()), 1);
  btn(1, false);
  P.tick(0.2);
  // Prone (a tap on A goes prone off launch).
  btn(0, true);
  P.tick(0.1);
  btn(0, false);
  P.tick(4);
  check('prone', P.run('S.upright'), false);
  check('quick tap on A: speed', (btn(0, true), P.tick(0.15), btn(0, false), P.tick(0.3), speed()), 1);
  btn(0, true);
  P.tick(0.6);
  check('A held', speed(), 2);
  btn(0, false);
  P.tick(0.1);
  check('A let go', speed(), 1);
  btn(1, true);
  P.tick(0.6);
  check('B held', speed(), 5);
  btn(Y_RAW, true);
  P.tick(0.6);
  check('B and Y held', speed(), 10);
  btn(Y_RAW, false);
  P.tick(0.1);
  check('Y let go, B still held', speed(), 5);
  btn(1, false);
  P.tick(0.1);
  check('all let go', speed(), 1);
  btn(Y_RAW, true);
  btn(0, true);
  P.tick(0.6);
  check('A and Y held', speed(), 10);
  btn(Y_RAW, false);
  btn(0, false);
  P.tick(0.1);
  check('both let go', speed(), 1);
  console.log((mapped ? 'Mapped pad' : 'Standard pad') + '\n' + report.join('\n'));
})();
