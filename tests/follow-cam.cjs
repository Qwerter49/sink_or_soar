/* The chase cam (follow cam) and looking around in it (CHASE, placeChase and updateCamera in src/render/camera.js), flown through the game's own frame():
   level, in a steep turn, diving, pushed out, low over the trees, on final, on the ramp and after a landing. In every one of them, while the view swings
   up, down, to both sides and back,
     - the middle of the glider and the pilot is in the middle of the picture while you look around, and not far from it when you don't
     - looking up takes the camera under the glider, wherever there is room for it
     - the camera is never in the ground, sees the pilot over the crest of the ramp, and moves and turns smoothly
   Run: node tests/follow-cam.cjs      (-v prints every number) */
'use strict';
const H = require('./harness.cjs')(undefined, 3, true);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const seen = [];
// what has to lie between lo and hi
const check = (when, what, v, lo, hi) => {
  seen.push(`${when.padEnd(34)}${what.padEnd(50)}${v.toFixed(3)}   (${lo} to ${hi})`);
  if (v >= lo && v <= hi) return;
  bad++;
  console.error(`${when}: ${what} ${v.toFixed(3)}, should be ${lo} to ${hi}`);
};

H.run(`store.set('mode', 'free'); store.set('windLevel', '0'); mode = 'free'; camMode = 'chase'; stillMenu.rest = () => false;
  var testClock = 1000, testHeld = [0, 0, 0, 0], testWas = null, testKeys = readInput;
  // The bar and the view held where a test wants them: [pull, shift, look sideways, look up], each -1..1 (the view to 1.2, as a finger can).
  readInput = dt => {
    testKeys(dt);
    const [pull, shift, yaw, pit] = testHeld;
    input.pitch = lerp(input.pitch, pull, Math.min(1, dt * 8));
    input.roll = lerp(input.roll, shift, Math.min(1, dt * 8));
    Object.assign(camLook, { mouse: yaw !== 0 || pit !== 0, yaw, pit });
  };
  var testFrame = () => {
    frame((testClock += 1000 / 60));
    result.hidden = true;
  };
  // Flies n frames and returns the worst of: off = how far the middle of the glider and the pilot is from the middle of the picture (1: at its edge),
  // agl = the camera over the ground, m, and in one frame: turn = how far the view turns, deg, jerk = the change of that, move = the camera beside the
  // glider, m. At the end: off now, and under = how far under the glider the camera is, deg.
  var testFly = n => {
    const w = { off: 0, agl: 1e9, turn: 0, jerk: 0, move: 0 }, p = new V3();
    let turned = null;
    for (let i = 0; i < n; i++) {
      testFrame();
      camera.updateMatrixWorld(true);
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      const now = { view: camera.getWorldDirection(new V3()), at: camera.position.clone().sub(S.pos) };
      p.copy(S.pos).addScaledVector(_u, -0.7).project(camera);
      w.now = Math.hypot(p.x, p.y);
      w.off = Math.max(w.off, w.now);
      w.agl = Math.min(w.agl, camera.position.y - E.groundAt(camera.position.x, camera.position.z));
      if (testWas && i) {
        const turn = now.view.angleTo(testWas.view) / DEG;
        w.turn = Math.max(w.turn, turn);
        if (turned !== null) w.jerk = Math.max(w.jerk, Math.abs(turn - turned));
        turned = turn;
        w.move = Math.max(w.move, now.at.distanceTo(testWas.at));
      }
      testWas = now;
      w.under = -Math.asin(now.at.y / now.at.length()) / DEG;
    }
    return w;
  };`);

const LOOKS = [
  ['no look', [0, 0]],
  ['up', [0, 1.2]],
  ['left and up', [-1.2, 1.2]],
  ['up again', [0, 1.2]],
  ['right and up', [1.2, 1.2]],
  ['right', [0.7, 0]],
  ['down', [0, -1.2]],
  ['up from down', [0, 1.2]],
  ['let go', [0, 0]]
];
/* Swings the view through LOOKS while the bar is held at [pull, shift]. room: is there room for the camera under the glider. ahead: how far from the
   middle the glider may be with nobody looking around. */
function swing(when, [pull, shift], { room = false, ahead = 0.25, frames = 60 } = {}) {
  for (const [name, to] of LOOKS) {
    H.run(`testHeld = [${[pull, shift, ...to]}]`);
    const w = H.run(`testFly(${frames})`),
      at = `${when}, ${name}`,
      around = to.some(Boolean);
    check(at, 'the glider from the middle at the end', w.now, 0, around ? 0.02 : ahead);
    check(at, 'and at the worst', w.off, 0, Math.max(ahead, 0.25));
    check(at, 'the camera over the ground, m', w.agl, 1.2, 1e9);
    check(at, 'the view turns in one frame, deg', w.turn, 0, 15);
    check(at, 'the change of that, deg', w.jerk, 0, 8);
    check(at, 'the camera moves in one frame, m', w.move, 0, 3.4);
    if (room && to[1] > 1) check(at, 'the camera under the glider, deg', w.under, 15, 70);
  }
}
// 16 m over the treetops below launch, along the ridge
const overTrees = `{ const st = E.world.start, x = st.x + st.dx * 150, z = st.z + st.dz * 150;
  placeFlying(new V3(-st.dz, 0, st.dx).normalize(), x, Math.max(E.groundAt(x, z), E.world.canopyTop(x, z)) + 16, z); }`;

for (const glider of ['falcon', 'rx']) {
  H.run(
    `applyGlider('${glider}'); freshRun(); startAirborne('l7500'); SW.tow.on = false; S.upright = false; S.pose = 1; testHeld = [0, 0, 0, 0]; testFly(200)`
  );
  swing(`${glider}, level`, [0, 0], { room: true });
  swing(`${glider}, in a turn`, [0, 1], { room: true, ahead: 0.45 });
  H.run('testHeld = [0, 0, 0, 0]; testFly(700)'); // (hands off near trim the wing takes its time to level out of the turn)
  swing(`${glider}, bar pulled in`, [1, 0], { ahead: 0.3 });
}
H.run(`testHeld = [0, 0, 0, 0]; ${overTrees} testFly(5)`);
swing('low over the trees', [0, 0], { ahead: 0.3, frames: 40 });
H.run('testHeld = [0, 0, 0, 0]; skipToFinal(); SW.tow.on = false; testFly(5)');
swing('on final', [0, 0], { ahead: 0.35, frames: 40 });
// Down to the ground, upright and with a flare, and standing there: once looking ahead, once looking up all the way.
for (const pit of [0, 1.2]) {
  H.run(`testHeld = [0, 0, 0, ${pit}]; skipToFinal(); SW.tow.on = false; testFly(90); S.upright = true`);
  const when = pit ? 'landing, looking up' : 'landing',
    worst = { off: 0, agl: 9, turn: 0, jerk: 0 };
  for (let i = 0; i < 300 && (i < 60 || H.run("state === 'flying'")); i++) {
    H.run('testHeld[0] = S.agl < 2.2 ? -1 : 0');
    const w = H.run('testFly(6)');
    if (H.run("state === 'flying'")) for (const k of ['off', 'turn', 'jerk']) worst[k] = Math.max(worst[k], w[k]); // (touching down levels the wing at once)
    worst.agl = Math.min(worst.agl, w.agl);
  }
  check(when, 'landed (1: yes)', +(H.run('state') === 'landed'), 1, 1);
  const w = H.run('testFly(120)');
  check(when, 'the glider from the middle, standing', w.now, 0, pit ? 0.02 : 0.45);
  check(when, 'at the worst', worst.off, 0, 0.45);
  check(when, 'the camera over the ground, m', Math.min(worst.agl, w.agl), 1.45, 1e9);
  check(when, 'the view turns in one frame, deg', worst.turn, 0, 2);
  check(when, 'the change of that, deg', worst.jerk, 0, 1);
}
H.run('testHeld = [0, 0, 0, 0]; beginCountdown(); testFly(90)');
check('on the ramp', 'standing there (1: yes)', +(H.run('state') === 'ready'), 1, 1);
swing('on the ramp', [0, 0], { ahead: 0.45 });
H.run('testHeld = [0, 0, 0, 1.2]; testFly(90)');
check('on the ramp, up', 'the pilot in sight (1: yes)', +H.run('seesPilot(0)'), 1, 1);

if (process.argv.includes('-v')) console.log(seen.join('\n'));
console.log(bad ? `${bad} FAILED` : 'follow cam OK');
process.exit(bad ? 1 : 0);
