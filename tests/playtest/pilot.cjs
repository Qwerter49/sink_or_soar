/* The pilot from the ramp to the ground, as sheets of small pictures: waiting, leaning into the run, pushing off, hanging on the strap, going
   prone, coming upright on final, the flare, the touchdown and standing after it. Each sheet is one view; the time is written on every picture.
   Run: xvfb-run -a node pilot.cjs <game folder> <picture folder> [what=launch,final] [view=side,front,chase,helmet,down] [glider=falcon]
          [wind=0..4] [world=lookout] [level=phone | low | high | ultra | max] [flare=2.2] [size=400x300]
          [only=waiting,run_0.45]: just these moments, by the names written on the pictures (for Max, where each takes a while)
   Uses: playtest.cjs, look.cjs. To change: the times in LAUNCH and FINAL (seconds), and the camera places in VIEWS. */
'use strict';
const path = require('path'),
  fs = require('fs'),
  { createCanvas, loadImage } = require('@napi-rs/canvas'),
  { start } = require('./playtest.cjs'),
  { launch, steer } = require('./look.cjs');

const [root, out, ...words] = process.argv.slice(2),
  opt = Object.assign(
    {
      what: 'launch,final',
      view: 'side',
      glider: 'falcon',
      wind: '0',
      world: 'lookout',
      level: 'phone',
      flare: '2.2',
      size: '400x300',
      only: '',
      tag: ''
    },
    Object.fromEntries(words.map(w => w.split('=')))
  );
const VIEWS = {
    side: { at: [6.4, -0.9, 0.2], look: [0, -1.35, 0.2], fov: 34 }, // m: right, up, ahead of the hang point
    left: { at: [-6.4, -0.9, 0.2], look: [0, -1.35, 0.2], fov: 34 },
    front: { at: [1.6, -0.9, 6], look: [0, -1.35, 0], fov: 34 },
    behind: { at: [-2, -0.4, -6], look: [0, -1.35, 0], fov: 34 },
    arms: { at: [2.6, -0.95, 2.4], look: [0, -1.4, 0.2], fov: 30 }, // close by, for the shoulders, elbows and hands...
    elbows: { at: [2.4, -1.1, -2.6], look: [0, -1.4, 0.2], fov: 30 }, // ...and from behind
    chase: null, // what the player sees...
    helmet: null, // ...in the helmet cam...
    down: null // ...and looking down there
  },
  DOWN = 50; // deg

// s after the run began; s after take-off; s after the tap that goes prone
const LAUNCH = {
    run: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.05, 1.2, 1.35],
    air: [0, 0.1, 0.2, 0.35, 0.5, 0.75, 1, 1.4, 1.8],
    prone: [0, 0.2, 0.4, 0.6, 0.8, 1, 1.15, 1.3, 1.5, 1.65, 1.8, 2.1]
  },
  FINAL = { up: [0, 0.25, 0.5, 0.75, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.6], down: [0, 0.1, 0.2, 0.35, 0.5, 0.75, 1, 1.5, 2, 3] };

const [w, h] = opt.size.split('x').map(Number),
  full = opt.level !== 'phone';
const P = start({
  root,
  out: path.join(out, 'frames'),
  width: w,
  height: h,
  gfx: full ? 'full' : 'phone',
  level: full ? opt.level : null,
  saved: { glider: opt.glider, windLevel: opt.wind, world: opt.world }
});
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));

const views = opt.view.split(','),
  sheets = Object.fromEntries(views.map(v => [v, []]));
// One picture of every view, named by what happens at that moment.
const wanted = opt.only ? opt.only.split(',').map(n => n.replace(/_/g, ' ')) : null;
function look(name) {
  if (wanted && !wanted.includes(name)) return;
  for (const v of views) {
    if (!VIEWS[v]) {
      P.run(
        `camMode = '${v === 'down' ? 'helmet' : v}'; chaseSnap = true; helmetQ.w = 2; camLook.pitS = ${v === 'down' ? -DOWN : 0} * DEG`
      );
      P.run('updateCamera(0.0001); updatePilot(performance.now() / 1000); camLook.pitS = 0; helmetQ.w = 2'); // (helmetQ.w = 2: the head turns there at once)
    }
    const eye = v === 'helmet' ? P.run('[camera.position.y - glider.position.y, body.visible]') : null;
    const outside = VIEWS[v] && P.run('camMode') === 'helmet';
    if (outside) P.run("camMode = 'chase'; updateCamera(0.0001); updatePilot(performance.now() / 1000)");
    const file = P.shot(
      [opt.tag + opt.level, opt.glider, 'w' + opt.wind, v, name.replace(/[^\w.]+/g, '-')].join('-'),
      VIEWS[v] || undefined
    );
    sheets[v].push([name + (eye ? ` eye ${eye[0].toFixed(2)}` : ''), file]);
  }
}
// A row of moments: runs the game and takes a picture at each of the times (s), until stop() is true.
function row(times, name, step, stop = () => false) {
  let t = 0;
  for (const at of times) {
    while (t < at - 1e-6 && !stop()) {
      step();
      t += 1 / 60;
    }
    if (stop()) return;
    look(`${name} ${at.toFixed(2)}`);
  }
  while (!stop() && stop !== never && t < 12) {
    step();
    t += 1 / 60;
  }
}
const never = () => false;

(async () => {
  P.tick(0.5);
  P.run(`applyGlider('${opt.glider}'); mode = 'free'; E.setMode('free'); menu.hidden = true; result.hidden = true; beginCountdown();`);
  P.tick(1.5);
  const what = opt.what.split(',');
  if (what.includes('launch')) {
    look('waiting');
    // the run, with the keys, as a player flies it (look.cjs launch)
    const steerRun = () => {
      steer(P, P.run('S.lA') > -3 ? 'ArrowDown' : null, P.run('S.lB') > 3 ? 'ArrowLeft' : P.run('S.lB') < -3 ? 'ArrowRight' : null);
      P.tick(0.0166);
    };
    P.down('Space');
    P.up('Space');
    row(LAUNCH.run, 'run', steerRun, () => P.run("state !== 'launch'"));
    steer(P, null, null);
    console.log('launch:', P.run('state'), P.run('S.v').toFixed(1), 'm/s');
    row(LAUNCH.air, 'off', () => P.tick(0.0166), never);
    P.down('Space');
    P.up('Space');
    row(LAUNCH.prone, 'prone', () => P.tick(0.0166), never);
  }
  if (what.includes('final')) {
    if (P.run("state !== 'flying'")) launch(P);
    P.run('S.upright = false; skipToFinal()');
    P.tick(1.2);
    P.tick(60, "state !== 'flying' || S.agl < 14");
    P.down('Space');
    P.up('Space');
    const flare = +opt.flare,
      step = () => {
        steer(P, P.run('S.agl') < flare ? 'ArrowUp' : null, null);
        P.tick(0.0166);
      },
      down = () => P.run("state !== 'flying'");
    row(FINAL.up, 'upright', step, () => down() || P.run('S.agl') < flare);
    for (const agl of [flare, 1.2, 0.7, 0.5, 0.4, 0.3, 0.2, 0.1, 0.05]) {
      while (!down() && P.run('S.agl') > agl) step();
      if (!down()) look(`flare ${agl.toFixed(2)} m`);
    }
    while (!down()) step();
    steer(P, null, null);
    console.log('landing:', P.run('state + " " + (S.landKind || crashCause)'));
    P.run('result.hidden = true');
    row(FINAL.down, 'down', () => P.tick(0.0166), never);
  }
  // the sheets
  for (const v of views) {
    const cols = Math.min(6, Math.ceil(1920 / w)),
      list = sheets[v],
      rows = Math.ceil(list.length / cols),
      cv = createCanvas(cols * w, rows * h),
      c = cv.getContext('2d');
    for (let i = 0; i < list.length; i++) {
      const x = (i % cols) * w,
        y = Math.floor(i / cols) * h;
      c.drawImage(await loadImage(list[i][1]), x, y);
      c.fillStyle = 'rgba(0,0,0,.6)';
      c.fillRect(x, y, w, 20);
      c.fillStyle = '#fff';
      c.font = '14px sans-serif';
      c.fillText(list[i][0], x + 6, y + 15);
    }
    const file = path.join(out, [opt.tag + opt.level, opt.glider, 'w' + opt.wind, v, opt.what.replace(',', '-')].join('-') + '.jpg');
    fs.writeFileSync(file, cv.toBuffer('image/jpeg', 85));
    console.log(file);
  }
})();
