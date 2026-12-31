/* Pictures of what stands at Henson's Gap (src/world/worlds/hensons-site.js): the launch, the two launches next door, the landing field, the power lines.
   Run: xvfb-run -a node hensons.cjs <game folder> <picture folder> [names, comma separated] [low, high, ultra or max]
   Uses: playtest.cjs, look.cjs (freeFlight's way through the menus). */
'use strict';
const { start } = require('./playtest.cjs');
const { freeFlight } = require('./look.cjs');
const [root, out, only, level] = process.argv.slice(2);

// name: [camera x, m over the ground, z], [looks at x, m over the ground, z], fov
const VIEWS = {
  'launch-above': [[-75, 60, -45], [0, 0, 50], 60],
  'ramp-front': [[-15, 48, -14], [0, 12, 20], 45],
  'ramp-top': [[-10, 70, -16], [0, 6, 22], 40],
  'ramp-side': [[14, 4, 32], [0, -3, 18], 65],
  'on-ramp': [[0, 3, 40], [0, -6, 0], 70],
  setup: [[2, 1.7, 67], [0, 2, 40], 75],
  'setup-back': [[1, 1.7, 36], [-4, 2, 70], 75],
  boxes: [[-18, 1.7, 50], [-28, 1.5, 72], 70],
  clubhouse: [[-12, 1.7, 53], [-25, 2.5, 41], 65],
  porch: [[-6, 6, 22], [-25, 2, 38], 60],
  parking: [[14, 5, 92], [-16, 1, 80], 65],
  drive: [[30, 6, 150], [12, 1, 100], 65],
  paragliders: [[-30, 14, 72], [-56, 0, 44], 60],
  burnside: [[95, 7, 82], [78, 0, 20], 65],
  'field-above': [[388, 170, -1625], [388, 0, -2145], 65],
  'field-upper': [[318, 9, -1940], [198, 2, -2205], 65],
  'field-lower': [[578, 9, -2135], [663, 1, -2185], 65],
  davis: [[388, 10, -1880], [328, 1, -1841], 65],
  wires: [[-2, 60, -2125], [188, 14, -2415], 65],
  bowl: [[288, 60, -1985], [58, 0, -2045], 65]
}; // prettier-ignore

(async () => {
  const P = start({ root, out, saved: { world: 'hensons', glider: 'falcon', windLevel: 1 }, ...(level && { gfx: 'full', level }) });
  if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
  P.tick(1);
  await freeFlight(P);
  console.log('World: ' + P.run('E.world.key'));
  P.tick(4);
  const y = (x, h, z) => [x, P.run(`E.groundAt(${x}, ${z})`) + h, z];
  for (const [name, [at, look, fov]] of Object.entries(VIEWS))
    if (!only || only.split(',').includes(name)) P.shot(name, { world: true, at: y(...at), look: y(...look), fov });
  console.log(P.errors.length ? P.errors.join('\n') : 'No errors.');
  process.exit(P.errors.length ? 1 : 0);
})();
