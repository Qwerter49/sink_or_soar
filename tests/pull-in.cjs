// Pull-in test: a light pull on the bar makes the glider a little faster and hardly moves the nose; a hard pull still dives. On every glider, loose
// and full VG, level and in a turn, in calm air with the lift off, high over Lookout; and with a finger on the screen, through the game's own touch
// input. What each number means: pullSpeed in src/sim/flight.js, pullE and pullK in src/config/gliders.js.
// Run: node tests/pull-in.cjs [rootDir]
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); store.set('steer', 'touch'); E.liftAt = () => 0;
  var piNose = () => { axes(); return Math.asin(clamp(_f.y, -1, 1)) / DEG; };
  // Fly s seconds; bar(t) sets the bar before each step. Returns the lowest nose angle on the way, deg.
  var piFly = (s, bar) => { let low = 90; for (let t = 0; t < s; t += 1 / 60) { bar(t); wind.t += 1 / 60; E.update(1 / 60, 0); step(1 / 60);
    low = Math.min(low, piNose()); } return low; };
  var piHold = (p, r) => () => { input.pitch = p; input.roll = r; };
  var piStart = (key, vg) => { applyGlider(key); resetRun(); startAirborne('l2000'); if (SW.tow && SW.tow.on) SW.tow.release();
    if (vgOn()) { vgS.v = vgS.target = vg; applyVG(); } S.pos.y += 6000; piFly(10, piHold(0, 0)); };
  // Bar held at p, r: [mph gained once settled, how far the nose went down at first, deg].
  var piPull = (key, vg, p, r) => { piStart(key, vg); piFly(20, piHold(0, r)); const v = S.v, nose = piNose(), low = piFly(3, piHold(p, r));
    piFly(25, piHold(p, r)); return [(S.v - v) / MPHs, nose - low]; };
  // A finger dragged px down the screen and held 6 s: the same two numbers.
  var piTouch = (key, px) => { piStart(key, 0); state = 'flying'; const v = S.v, nose = piNose(); Object.assign(touch, { active: true, x: 100, x0: 100,
    y0: 100, y: 100 + px }); const low = piFly(6, () => readInput(1 / 60)); touch.active = false; return [(S.v - v) / MPHs, nose - low]; };`);
const check = (ok, what) => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
const say = ([v, down]) => `+${v.toFixed(1)} mph, nose ${down.toFixed(1)} deg down`;
const PULLS = [0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1];
for (const [key, vg] of [
  ['falcon', 0],
  ['sport', 0],
  ['sport', 1],
  ['gecko', 0],
  ['gecko', 1],
  ['rx', 0],
  ['rx', 1],
  ['t3', 0],
  ['t3', 1]
]) {
  for (const roll of [0, 0.7]) {
    console.log(`${key}, VG ${vg}, ${roll ? 'in a steep turn' : 'level'}`);
    const got = PULLS.map(p => H.run(`piPull('${key}', ${vg}, ${p}, ${roll})`)),
      at = p => got[PULLS.indexOf(p)];
    check(at(0.1)[0] > 0.5 && at(0.1)[0] < 5 && at(0.1)[1] < 2.5, `bar 10% in: ${say(at(0.1))}`);
    check(at(0.2)[0] > 2 && at(0.2)[0] < 7 && at(0.2)[1] < 4, `bar 20% in: ${say(at(0.2))}`);
    check(at(0.3)[0] < 10 && at(0.3)[1] < 6.5, `bar 30% in: ${say(at(0.3))}`);
    check(
      got.every((g, i) => !i || g[0] > got[i - 1][0] - 0.1),
      'more bar never gives less speed'
    );
    check(at(1)[1] > 15 && at(1)[0] > 18, `bar right in still dives: ${say(at(1))}`);
  }
  if (vg) continue;
  const drags = [20, 40, 60, 110].map(px => H.run(`piTouch('${key}', ${px})`));
  check(drags[1][0] > 1 && drags[1][0] < 4 && drags[1][1] < 4, `a finger 40 px down: ${say(drags[1])}`);
  check(drags[2][0] < 10 && drags[2][1] < 9, `a finger 60 px down: ${say(drags[2])}`);
  check(drags[3][1] > 15, `a finger 110 px down: ${say(drags[3])}`);
}
process.exit(bad ? 1 : 0);
