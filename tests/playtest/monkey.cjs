/* The pilot on the monkey bar (src/sim/monkey-bar.js) as pictures: how the body, the arms and the legs move through a dive, a push out, turns to both
   sides and rough air. A frame is saved every 1 / fps s, to be put together as a sheet or a clip.
   Run: xvfb-run -a node monkey.cjs <game folder> <picture folder> [view=side|front|behind|chase] [glider=falcon] [level=phone | low | high | ultra | max]
          [fps=2] [size=400x300] [wind=0]
   Uses: playtest.cjs. To change: the moves in MOVES (s, the keys held), and the camera places in VIEWS. */
'use strict';
const { start } = require('./playtest.cjs');
const [root, out, ...words] = process.argv.slice(2),
  opt = Object.assign(
    { view: 'side', glider: 'falcon', level: 'phone', fps: '2', size: '400x300', wind: '0' },
    Object.fromEntries(words.map(w => w.split('=')))
  );
const VIEWS = {
    side: { at: [4.6, -0.7, 0.6], look: [0, -1.25, 0.5], fov: 34 }, // m: right, up, ahead of the hang point
    front: { at: [0.9, -0.7, 5.4], look: [0, -1.2, 0], fov: 34 },
    behind: { at: [-1.2, -0.6, -4.6], look: [0, -1.2, 0.4], fov: 34 },
    chase: null
  },
  MOVES = [
    [2.5, 'up'],
    [1, 'trim'],
    [2, 'pull in', 'ArrowDown'],
    [2.5, 'push out', 'ArrowUp'],
    [1.5, 'let go'],
    [2.5, 'right', 'ArrowRight'],
    [2.5, 'left', 'ArrowLeft'],
    [1, 'level']
  ];
const [w, h] = opt.size.split('x').map(Number),
  full = opt.level !== 'phone';
const P = start({
  root,
  out,
  width: w,
  height: h,
  gfx: full ? 'full' : 'phone',
  level: full ? opt.level : null,
  saved: { glider: opt.glider, windLevel: opt.wind, world: 'lookout' }
});
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
P.tick(0.5);
P.run(
  `applyGlider('${opt.glider}'); mode = 'free'; E.setMode('free'); menu.hidden = true; result.hidden = true; resetRun(); startAirborne('l2000'); S.pos.y += 500; camMode = 'chase'; S.airT = 20; S.ldT = 0`
);
P.tick(2);
P.run('SW.monkey.toggle()');
let n = 0;
const every = Math.round(60 / Number(opt.fps));
for (const [long, name, key] of MOVES) {
  if (key) P.down(key);
  for (let i = 0; i < long * 60; i++) {
    P.tick(0.01); // (one frame)
    if (n++ % every === 0)
      P.shot(`${opt.view}-${String((n / every) | 0).padStart(4, '0')}-${name.replace(' ', '-')}`, VIEWS[opt.view] || undefined);
  }
  if (key) P.up(key);
}
console.log(P.run('state'), 'on the bar:', P.run('SW.monkey.on()'), `${n} steps`);
