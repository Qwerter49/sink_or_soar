/* The trees below launch as they move: pictures one after the other from the ramp, to be made into a clip (src/render/ultra/tree-air.js).
   Movement does not show in one picture. This saves a row of them, and says for each second what the air does and what the leaves show.
   Run: xvfb-run -a node leaves.cjs <game folder> <picture folder> [name=value ...]     (set up: PLAYTEST.md)
     level=ultra     ultra or max
     wind=2          wind level, 0 None .. 4 Very strong
     thermal=no      yes: moves the wind clock to when one of this flight's own thermals comes up through the trees in front of the ramp
                     (not every flight has a good one: with wind=1, seed=2 has)
     cam=chase       chase, helmet, or slope: from over the ramp, looking down on the trees
     seconds=8  fps=10  size=640x360  seed=1
     speed=1         how many times as fast the air goes, as the sim speed button does (the leaves keep their own pace)
     start=0         s the air has gone on before the first picture
   Then: ffmpeg -framerate 10 -i <picture folder>/%04d.jpg -pix_fmt yuv420p leaves.mp4
   Uses: playtest.cjs, look.cjs. */
'use strict';
const { start } = require('./playtest.cjs'),
  { freeFlight } = require('./look.cjs');

const [root, out, ...rest] = process.argv.slice(2),
  opt = { level: 'ultra', wind: 2, thermal: 'no', cam: 'chase', seconds: 8, fps: 10, size: '640x360', seed: 1, speed: 1, start: 0 };
for (const a of rest) {
  const [k, v] = a.split('=');
  opt[k] = typeof opt[k] === 'number' ? +v : v;
}

/* Moves the wind clock to `before` seconds ahead of the moment when a thermal comes up in front of the ramp, on a slope that had none.
   Returns its time and place. The thermals of a flight are sums of the wind clock, so all that will come can be looked up. */
const FIND = `(before) => {
  const A = SW.ultra.treeAir, z0 = E.world.start.z, t0 = wind.t;
  const strongest = (t, wide) => {
    let b = { v: 0 };
    wind.t = t;
    for (let x = -wide; x <= wide; x += 20)
      for (let d = 60; d <= 200; d += 20) {
        const v = A.liftOver(x, z0 - d).thermal;
        if (v > b.v) b = { v, x, d };
      }
    return b;
  };
  for (let t = t0 + 60; t < t0 + 9000; t += 10) {
    if (strongest(t, 40).v < 1 || strongest(t - 40, 180).v > 0.6) continue;
    const { v, x, d } = strongest(t + 40, 40); // (grown by then)
    if (v < 1.5) continue;
    wind.t = t - 40 - before;
    return 'thermal at ' + x + ' m along the ridge, ' + d + ' m out, ' + v.toFixed(1) + ' m/s, starts after clock ' + (t - 40);
  }
  wind.t = t0;
  return 'no thermal found';
}`;
// What the air does over a few places down the slope, and what the leaves there show.
const SAY = `(() => {
  const A = SW.ultra.treeAir, z = E.world.start.z, f = v => v.toFixed(2);
  const launchWind = 'clock ' + f(wind.t) + ', launch wind ' + f(LW.speed) + ' m/s from ' + LW.from.toFixed(0) + ' | ';
  return launchWind + [60, 100, 140, 180, 260].map(d => {
    const l = A.liftOver(0, z - d), s = A.shows(0, z - d) || { ridge: NaN, thermal: NaN };
    return d + ' m: ridge ' + f(l.ridge) + ' thermal ' + f(l.thermal) + ' shown ' + f(s.ridge) + ' ' + f(s.thermal);
  }).join(' | ');
})()`;

(async () => {
  const [width, height] = opt.size.split('x').map(Number),
    P = start({ root, out, width, height, gfx: 'full', level: opt.level, seed: opt.seed, saved: { windLevel: opt.wind } });
  if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
  await freeFlight(P);
  if (opt.thermal === 'yes') console.log(P.run(FIND)(5));
  if (opt.cam === 'helmet') P.hold('KeyC', 0.1);
  P.run(`simSpeed = ${opt.speed}`);
  P.tick(0.5 + opt.start / opt.speed);
  P.run('SW.ultra.treeAir.forget()');
  const view = opt.cam === 'slope' ? { at: [0, 45, -5], look: [0, -20, 110], fov: 60 } : undefined,
    n = Math.round(opt.seconds * opt.fps),
    steps = Math.round(60 / opt.fps);
  for (let i = 0; i < n; i++) {
    if (i % opt.fps === 0) console.log(P.run(SAY));
    P.shot(String(i).padStart(4, '0'), view, i ? 1 : undefined);
    for (let k = 1; k < steps; k++) {
      P.tick(1 / 60);
      P.run('SW.ultra.treeAir.frame(1 / 60)'); // (the pictures in between are not drawn here, but in the game each one asks the air)
    }
  }
  if (P.errors.length) console.log('Errors:\n' + P.errors.join('\n'));
})();
