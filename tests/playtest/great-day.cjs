/* The scene of a great flying day (src/scenes/great-day.js) as pictures: what you see at each of the seconds you name.
   Run: xvfb-run -a node great-day.cjs <game folder> <picture folder> [level: phone, tall (a phone held upright), low, high, ultra or max] [seconds: 0,5,17 or
        15:20:0.25 for a row of them] [side: from beside the stunt pilot instead, to see how he lies in the air]
   Prints the draw calls of the busiest picture.
   Uses: playtest.cjs. */
'use strict';
const { start } = require('./playtest.cjs');

const SECONDS =
  '0,3,6,9,11.5,13,14.5,15.5,16.2,16.7,17.1,17.6,18.5,19.5,20.5,21.3,22,23,24,25,26,27,27.8,28.6,29.4,30.5,32,33,34,36,40,46,54,63';
async function main() {
  const [root, out, level = 'phone', seconds = SECONDS, from = 'eyes'] = process.argv.slice(2),
    tall = level === 'tall',
    phone = level === 'phone' || tall;
  const P = start({
    root,
    out,
    width: tall ? 412 : phone ? 915 : 960,
    height: tall ? 915 : phone ? 412 : 540,
    gfx: phone ? 'phone' : 'full',
    level: phone ? null : level,
    saved: { world: 'lookout' }
  });
  if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
  P.tick(0.5);
  P.run('SW.greatDay.open()');
  await new Promise(setImmediate);
  P.tick(1);
  const times = seconds.split(',').flatMap(part => {
    const [a, b = a, step = 1] = part.split(':').map(Number);
    return Array.from({ length: Math.round((b - a) / step) + 1 }, (_, i) => a + i * step);
  });
  let most = 0;
  for (const s of times) {
    P.run(`SW.greatDay.now = ${Math.max(0, s - 0.1 - 1 / 60)}`);
    P.tick(0.1); // (what follows its own speed, like the pilots' bodies, gets going)
    const beside = { object: P.run('SW.greatDay.fliers[0].mesh'), at: [-9, 1.5, 9], look: [0, 0, 0], fov: 60 };
    P.shot(`${from}-${s.toFixed(2).padStart(5, '0')}`, from === 'side' ? beside : undefined);
    most = Math.max(most, P.run('E.renderer.info.render.calls'));
  }
  console.log(`${times.length} pictures, ${most} draw calls at most`);
}
main();
