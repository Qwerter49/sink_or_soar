/* The chase cam (follow cam) with the player looking around: up, down, to both sides and in between, as one sheet of small pictures for each moment:
   on the ramp, in level flight, in a turn, low over the trees, on final close to the ground, and standing after the landing. A cross marks the middle of
   every picture: the glider and the pilot should be on it in every one that looks around, and close to it in the first, where nobody does.
   Run: xvfb-run -a node follow.cjs <game folder> <picture folder> [glider=falcon] [level=phone | low | high | ultra | max] [size=400x300]
          [only=level,turn]: just these moments, by their names in MOMENTS
   Uses: playtest.cjs, look.cjs. To change: LOOKS (how far the finger has gone: [sideways, up], 1.2 is all the way) and MOMENTS. */
'use strict';
const path = require('path'),
  fs = require('fs'),
  { createCanvas, loadImage } = require('@napi-rs/canvas'),
  { start } = require('./playtest.cjs'),
  { launch, land } = require('./look.cjs');

const [root, out, ...words] = process.argv.slice(2),
  opt = Object.assign({ glider: 'falcon', level: 'phone', size: '400x300', only: '' }, Object.fromEntries(words.map(w => w.split('=')))),
  [width, height] = opt.size.split('x').map(Number),
  full = opt.level !== 'phone';
const LOOKS = {
  'no look': [0, 0],
  'up, half way': [0, 0.5],
  'up, all the way': [0, 1.2],
  down: [0, -1.2],
  left: [-0.7, 0],
  right: [0.7, 0],
  'left and up': [-0.7, 1.2],
  behind: [1.2, 0.3]
};
const P = start({
  root,
  out: path.join(out, 'frames'),
  width,
  height,
  gfx: full ? 'full' : 'phone',
  level: full ? opt.level : null,
  saved: { glider: opt.glider, windLevel: 1 }
});
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
P.run(`
  var looking = [0, 0], bank = 0, keysInput = readInput;
  readInput = dt => {
    keysInput(dt);
    if (bank) input.roll = bank; // (a steady turn)
    Object.assign(camLook, { mouse: looking[0] !== 0 || looking[1] !== 0, yaw: looking[0], pit: looking[1] });
  };`);

const sheets = [];
// All the looks at one moment. The game stands still for them, and only the camera moves: hold keeps the glider in its place.
function look(moment) {
  if (opt.only && !opt.only.split(',').includes(moment)) return;
  const files = [];
  for (const [name, to] of Object.entries(LOOKS)) {
    P.run(`looking = [${to}]; Object.assign(camLook, { mouse: ${to.some(Boolean)}, yaw: ${to[0]}, pit: ${to[1]} })`);
    for (let i = 0; i < 120; i++) P.run('updateLook(1 / 60)');
    P.run('updateCamera(1e-6)');
    files.push([name, P.shot(`${moment}-${name}`.replace(/[^\w]+/g, '-'))]);
  }
  P.run('looking = [0, 0]; Object.assign(camLook, { mouse: false, yaw: 0, pit: 0, yawS: 0, pitS: 0 })');
  sheets.push([moment, files]);
}

const MOMENTS = {
  ramp() {},
  level() {
    P.run("startAirborne('l2000'); SW.tow.on = false; S.upright = false; S.pose = 1");
    P.tick(4);
  },
  turn() {
    P.run('bank = 0.6');
    P.tick(4);
  },
  trees() {
    // level again, then put 12 m over the treetops below launch
    P.run('bank = 0');
    P.tick(3);
    P.run(`{ const st = E.world.start;
      placeFlying(new V3(-st.dz, 0, st.dx).normalize(), st.x + st.dx * 150, Math.max(E.groundAt(st.x + st.dx * 150, st.z + st.dz * 150), treeTop(st.x + st.dx * 150, st.z + st.dz * 150)) + 12, st.z + st.dz * 150); }`);
    P.tick(1);
  },
  final() {
    P.run('skipToFinal(); SW.tow.on = false');
    P.tick(0.5);
    P.tick(60, "state !== 'flying' || S.agl < 14");
  },
  landed() {
    console.log('landing: ' + land(P, 2.2, agl => agl < 6 && !sheets.some(s => s[0] === 'low') && look('low')));
    P.tick(3);
    P.run('result.hidden = true');
  }
};

(async () => {
  P.tick(0.5);
  P.run(`var treeTop = (x, z) => (E.world.canopyTop ? E.world.canopyTop(x, z) : -1e9);
    applyGlider('${opt.glider}'); mode = 'free'; E.setMode('free'); menu.hidden = true; result.hidden = true; camMode = 'chase'; beginCountdown();`);
  P.tick(1.5);
  for (const [name, go] of Object.entries(MOMENTS)) {
    go();
    look(name);
  }
  for (const [moment, files] of sheets) {
    const across = 4,
      cv = createCanvas(width * across, height * Math.ceil(files.length / across)),
      c = cv.getContext('2d');
    for (const [i, [name, file]] of files.entries()) {
      const x = (i % across) * width,
        y = Math.floor(i / across) * height;
      c.drawImage(await loadImage(file), x, y);
      c.strokeStyle = 'rgba(255, 40, 40, 0.8)';
      c.strokeRect(x + width / 2 - 12, y + height / 2, 24, 0);
      c.strokeRect(x + width / 2, y + height / 2 - 12, 0, 24);
      c.fillStyle = '#fff';
      c.font = '16px sans-serif';
      c.fillText(`${moment}: ${name}`, x + 8, y + 20);
    }
    fs.writeFileSync(path.join(out, `${opt.glider}-${opt.level}-${moment}.jpg`), cv.toBuffer('image/jpeg', 85));
  }
})();
