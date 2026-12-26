/* The trees tell the truth about the air (src/render/ultra/tree-air.js), and change nothing in it:
     map      what the leaves over the slope show is the lift that E.liftAt gives there, at both sites and in every wind, and a thermal
              that comes shows
     run      the launch wind that the trees upwind show now is the wind that blows at launch when it gets there
     flight   the same flight, step by step, with and without the leaves asking for the air
   Run: npm run tree-air. Needs three (npm install).
   What it can't show: the leaves themselves. tests/playtest/leaves.cjs draws them. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm'),
  { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
let bad = 0;
const check = (what, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${got === undefined ? '' : ` (${got})`}`);
};

/* The game without a picture (harness.cjs), with a stand-in for the core of the Ultra graphics, which needs a graphics card.
     airOn(s)   lets the air go on for some seconds with the camera over the launch, as while you wait on the ramp
     slope()    every place over the slope: [ridge lift the leaves show, that there is, thermal lift they show, that there is], each 0..1 */
function load() {
  const H = require('./harness.cjs')(root);
  H.run('SW.ultra = { parts: [], world() { for (const part of this.parts) part.world(); } }');
  vm.runInThisContext(fs.readFileSync(path.join(root, 'src/render/ultra/tree-air.js'), 'utf8'), { filename: 'tree-air.js' });
  H.run(`
    const TA = SW.ultra.treeAir;
    let RAMP = E.world.start;
    const cameraAt = (x, z) => Object.assign(E.camera.matrixWorld.elements, { 12: x, 14: z });
    const airOn = s => { for (let i = 0; i < s * 60; i++) { wind.t += 1 / 60; TA.frame(1 / 60); } };
    const middle = v => (Math.floor(v / TA.CELL) + 0.5) * TA.CELL; // of the map's cell
    const slope = () => {
      const all = [];
      for (let x = -400; x <= 400; x += TA.CELL)
        for (let d = 0; d <= 480; d += TA.CELL) {
          const shown = TA.shows(RAMP.x + x, RAMP.z - d),
            { ridge, thermal } = TA.liftOver(middle(RAMP.x + x), middle(RAMP.z - d));
          all.push(shown && [
            shown.ridge, clamp((ridge + Math.min(0, thermal)) / TA.FULL.ridge, 0, 1),
            shown.thermal, thermal > 0 ? 1 - Math.exp(-thermal / TA.FULL.thermal) : 0
          ]);
        }
      return all;
    };`);
  return H;
}
// A part of this test in a process of its own: a page needs the whole global scope.
const alone = (...args) => spawnSync(process.execPath, [__filename, ...args], { encoding: 'utf8', maxBuffer: 1e8 });
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;

const PARTS = {
  map() {
    const H = load();
    for (const site of ['hensons', 'lookout']) {
      H.run(`E.loadWorld('${site}'); RAMP = E.world.start; cameraAt(RAMP.x, RAMP.z)`);
      const ridgeBy = [];
      for (let level = 0; level < 5; level++) {
        H.run(`wind.level = ${level}; wind.t = 300; airOn(10)`);
        const all = H.run('slope()'),
          whole = all.every(Boolean),
          off = i => (whole ? mean(all.map(a => Math.abs(a[i] - a[i + 1]))) : 1);
        check(`${site}, wind ${level}: ridge lift as it is`, off(0) < 0.05, `off by ${off(0).toFixed(3)} of 1`);
        check(`${site}, wind ${level}: thermals as they are`, off(2) < 0.05, `off by ${off(2).toFixed(3)} of 1`);
        ridgeBy.push(whole ? mean(all.map(a => a[0])) : 0);
      }
      check(`${site}: no wind, no ridge lift in the leaves`, ridgeBy[0] < 0.02, ridgeBy[0].toFixed(3));
      const more = ridgeBy.every((v, i) => !i || v > ridgeBy[i - 1] * 1.15);
      check(`${site}: more wind, more movement`, more, ridgeBy.map(v => v.toFixed(2)).join(' '));
    }
    // a thermal of this flight's own that comes up in front of the ramp at Lookout
    const [x, d, t] = H.run(`(() => {
      wind.level = 1;
      const at = (t, x, d) => { wind.t = t; return TA.liftOver(x, RAMP.z - d).thermal; };
      for (let t = 100; t < 6000; t += 15)
        for (let x = -200; x <= 200; x += 40)
          for (let d = 60; d <= 220; d += 40) if (at(t, x, d) > 1.5 && at(t - 100, x, d) < 0.2) return [x, d, t];
    })()`);
    H.run(`wind.t = ${t} - 100; TA.forget(); airOn(2)`);
    const before = H.run(`TA.shows(${x}, RAMP.z - ${d}).thermal`);
    H.run(`wind.t = ${t}; airOn(8)`);
    const after = H.run(`TA.shows(${x}, RAMP.z - ${d}).thermal`);
    const grew = before < 0.2 && after > 0.65;
    check('a thermal comes: its patch of trees starts to toss', grew, `${before.toFixed(2)} to ${after.toFixed(2)}`);
    // the camera breathes on the line between two cells of the map, as it does on this very ramp: no tree may be left out
    const late = H.run(`(() => {
      wind.t = ${t} - 100; TA.forget(); airOn(2); wind.t = ${t};
      for (let i = 0; i < 150; i++) { cameraAt(Math.sin(i * i) * 0.01, RAMP.z); airOn(1 / 60); }
      cameraAt(RAMP.x, RAMP.z);
      let worst = 0;
      for (let x = -180; x <= 180; x += TA.CELL)
        for (let z = RAMP.z - 180; z <= RAMP.z + 180; z += TA.CELL) {
          const { thermal } = TA.liftOver(middle(x), middle(z)), is = thermal > 0 ? 1 - Math.exp(-thermal / TA.FULL.thermal) : 0;
          if (Math.hypot(x, z - RAMP.z) < 180) worst = Math.max(worst, Math.abs(TA.shows(x, z).thermal - is));
        }
      return worst;
    })()`);
    check('and every tree round the ramp feels it within 2.5 s', late < 0.3, `off by at most ${late.toFixed(2)} of 1`);
  },

  run() {
    const H = load();
    H.run('wind.level = 2; wind.t = 500; newLaunchCycle(); cameraAt(0, RAMP.z); airOn(1)');
    // What the shader reads for a tree so many metres upwind (swPush in tree-air.js), and in how many seconds that gets to the ramp.
    H.run(`const pushAt = up => {
        const { uRunNow, tRun } = TA.uniforms,
          { data, width } = tRun.value.image,
          along = (((uRunNow.value.x + up * uRunNow.value.y) % 1) + 1) % 1,
          n = Math.floor(along * width) * 4;
        return (Math.hypot(data[n] - 128, data[n + 1] - 128) / 127) * 2.5; // (STRONGEST in tree-air.js)
      },
      seconds = up => up * TA.uniforms.uRunNow.value.y * 256; // (SPAN)`);
    const off = [],
      atRamp = 'LW.speed / wind.mean(S.launchG + 3, {}).speed';
    for (const up of [0, 50, 100, 200, 400]) {
      const [now, then] = H.run(`[pushAt(${up}), launchWindIn(seconds(${up}), {}).speed / wind.mean(S.launchG + 3, {}).speed]`);
      off.push(Math.abs(now - then));
    }
    const worst = Math.max(...off);
    check('the trees upwind show the wind to come', worst < 0.12, `off by at most ${worst.toFixed(2)} of the steady wind`);
    const wait = H.run('seconds(100)'),
      seen = H.run('pushAt(100)');
    H.run(`airOn(${wait}); updateLaunchWind(1 / 60)`);
    check('and it gets to the ramp when they say', Math.abs(H.run(atRamp) - seen) < 0.12, `100 m in ${wait.toFixed(0)} s`);
    H.run('wind.level = 0; airOn(1)');
    check('no wind: nothing runs up the hill', H.run('pushAt(50)') < 0.02);
  },

  flight() {
    const [bare, leaves] = ['bare', 'leaves'].map(how => alone('fly', how).stdout),
      seconds = bare.split('\n').length - 1;
    check('the same flight with and without the leaves', bare === leaves && seconds > 40, `${seconds} s`);
  }
};

// One flight off the ramp in medium wind, up to 90 s, a line for every second: place, speed and the lift felt. (As in smoke.cjs.)
function fly(leaves) {
  const H = load();
  H.run(`wind.level = 2; applyGlider('falcon'); resetRun(); state = 'ready'; startLaunch();
    const picture = ${leaves} ? () => { cameraAt(S.pos.x, S.pos.z); TA.frame(1 / 60); } : () => {},
      dt = 1 / 60, track = [];
    for (let i = 0; i < 90 * 60 && (state === 'launch' || state === 'flying'); i++) {
      wind.t += dt;
      E.update(dt, 0);
      updateLaunchWind(dt);
      if (state === 'launch') {
        input.pitch = clamp(0.12 + S.lA / 12, -1, 1);
        input.roll = clamp(-S.lB / 10, -1, 1);
        stepLaunch(dt);
      } else {
        input.pitch = 0;
        input.roll = i < 20 * 60 ? 0 : 0.25; // out over the slope, then round and round
        step(dt);
        if (measureProx() < 0) break;
      }
      picture();
      if (i % 60 === 0) track.push([state, S.pos.x, S.pos.y, S.pos.z, S.v, S.lift, S.thermLift].join(' '));
    }`);
  console.log(H.run("track.join('\\n')"));
}

const part = process.argv[2];
if (part === 'fly') fly(process.argv[3] === 'leaves');
else if (part) PARTS[part]();
else
  for (const name of Object.keys(PARTS)) {
    const { stdout, stderr, status } = alone(name);
    process.stdout.write(stdout + stderr);
    if (status) bad++;
  }
if (part !== 'fly') process.exitCode = bad ? 1 : 0;
