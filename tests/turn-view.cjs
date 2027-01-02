/* Fast turns in the chase cam (src/render/turn-view.js), flown through the game's own frame(): the view swings slower than the glider goes into a hard turn, the
   camera never gets far behind and comes back after it, a gentle turn is followed as ever, and the blur of the edges is there in fast turns only.
   Run: node tests/turn-view.cjs     What it can't show: the blur itself (tests/playtest/turn.cjs draws it). */
'use strict';
process.env.SW_CLEAN_SAVE = '1'; // (at the speed that players fly)
const H = require('./harness.cjs')(undefined, 3, true);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
function check(what, ok, got) {
  if (!ok) bad++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what} (${got})`);
}
H.run(`store.set('mode', 'free'); store.set('windLevel', '0'); mode = 'free'; camMode = 'chase'; stillMenu.rest = () => false;
  var testClock = 1000, testHeld = [0, 0], testKeys = readInput, testLook = 0;
  readInput = dt => {
    testKeys(dt);
    input.pitch = lerp(input.pitch, testHeld[0], Math.min(1, dt * 8));
    input.roll = lerp(input.roll, testHeld[1], Math.min(1, dt * 8));
    Object.assign(camLook, { mouse: testLook !== 0, yaw: testLook, pit: 0 });
  };
  // Flies s seconds. The fastest turn of the view and of the glider in any quarter of a second (deg/s), how far behind the camera got and is now (deg), the most
  // blur and the blur now, and how far the glider got from the middle of the picture (1: its edge).
  var testFly = s => {
    const o = { view: 0, glider: 0, most: 0, blur: 0, off: 0 }, views = [], ways = [], d = new V3();
    const turned = a => { let t = 0; for (let i = 1; i < a.length; i++) { const x = a[i] - a[i - 1]; t += x - Math.round(x / (2 * Math.PI)) * 2 * Math.PI; } return Math.abs(t) / DEG * 4; };
    for (let i = 0; i < s * 60; i++) {
      frame((testClock += 1000 / 60));
      result.hidden = true;
      camera.updateMatrixWorld(true);
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      camera.getWorldDirection(d);
      views.push(Math.atan2(d.x, d.z));
      ways.push(Math.atan2(S.vdir.x, S.vdir.z));
      if (views.length > 16) { views.shift(); ways.shift(); o.view = Math.max(o.view, turned(views)); o.glider = Math.max(o.glider, turned(ways)); }
      o.behind = Math.abs(SW.turnView.behind()) / DEG;
      o.most = Math.max(o.most, o.behind);
      o.now = SW.turnView.amount();
      o.blur = Math.max(o.blur, o.now);
      d.copy(S.pos).addScaledVector(_u, -0.7).project(camera);
      o.off = Math.max(o.off, Math.hypot(d.x, d.y));
    }
    return o;
  };`);
const fly = (s, pull, roll, look = 0) => H.run(`testHeld = [${pull}, ${roll}]; testLook = ${look}; testFly(${s})`);
const start = glider =>
  H.run(`applyGlider('${glider}'); freshRun(); startAirborne('l7500'); SW.tow.on = false; S.upright = false; S.pose = 1; testHeld = [0, 0]; testLook = 0; testFly(4)`);
const r = Math.round;

for (const glider of ['falcon', 'sport3']) {
  start(glider);
  const look = fly(0.7, 0, 0, 0.8);
  check(`${glider}: no blur while you look around in level flight`, look.blur === 0, look.blur);
  fly(2, 0, 0);
  const t = fly(2.5, 0.25, 1);
  check(`${glider}: the view swings at least a fifth slower than the glider`, t.view < 0.8 * t.glider, `${r(t.view)} of ${r(t.glider)} deg/s`);
  const most = H.run('SW.turnView.TRAIL.most / DEG');
  check(`${glider}: the camera gets behind, but not too far`, t.most > 15 && t.most <= most + 0.01, `${r(t.most)} deg`);
  check(`${glider}: the glider stays near the middle`, t.off < 0.3, t.off.toFixed(2));
  check(`${glider}: the edges are smeared`, t.now > 0.5, t.now.toFixed(2));
  H.run("SW.gfxOptions.set('turnBlur', false)");
  check(`${glider}: not with the setting off`, fly(0.1, 0.25, 1).now === 0, 'off');
  H.run("SW.gfxOptions.set('turnBlur', true); camMode = 'helmet'");
  check(`${glider}: nor in the helmet cam`, fly(0.1, 0.25, 1).now === 0, 'helmet');
  H.run("camMode = 'chase'");
  fly(1, 0.25, 1);
  const back = fly(4, 0, 0);
  check(`${glider}: wings level again, the camera is behind the glider and all is sharp`, back.behind < 3 && back.now === 0, `${back.behind.toFixed(1)} deg`);
}
start('falcon');
const easy = fly(2, 0, 0.1);
check('a gentle turn is followed as ever', easy.glider > 8 && easy.most < 1 && easy.blur < 0.05, `${r(easy.glider)} deg/s, ${easy.most.toFixed(1)} deg behind`);
console.log(bad ? `${bad} FAILED` : 'turn view OK');
process.exit(bad ? 1 : 0);
