/* Pictures of the Rio map (docs/RIO.md) in a hidden browser (browser.cjs): the launch, the beach, the mountains and the coast from fixed places, then a
   flight from the ramp to a landing on the beach (fly).
   Run: node tests/playtest/rio.cjs <picture folder> [view ...] [--level ultra|max|high|low] [--sky day|sunset|clouds] [--size 1600x900] [--phone]
   Without a view: all of VIEWS, then the flight. A view is a place to stand and a place to look at, in the map's metres (x east, y up, z south); to add
   one, add a line to VIEWS. Prints every error of the page, and FAILED when the flight does not end in a landing. Then look at every picture.
   Uses: browser.cjs, pilot-rio.js. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { open } = require('./browser.cjs'),
  PILOT = require('./pilot-rio.js');

// name: [from x, y, z, to x, y, z, field of view]. y is metres above the sea; the camera never goes under the ground
const VIEWS = {
  deck: [-16, 529, -19, 600, 250, 1300, 70], // from the set-up deck down the ramp to the beach
  ramp: [34, 527, 6, -12, 521, -10, 60], // the ramp from in front of it
  rampfar: [170, 560, 190, -40, 530, -40, 55], // the launch and Pedra Bonita behind it, from the air
  gavea: [700, 620, 300, -400, 560, 1200, 65], // Pedra da Gávea from in front of the ramp
  beach: [1500, 260, 2100, 900, 0, 1300, 65], // the beach from over the sea
  landing: [900, 22, 1470, 640, 3, 1480, 65], // the landing spot, from the beach
  surf: [760, 5, 1505, 1400, 2, 1390, 65], // along the surf
  coast: [900, 900, 1300, 7000, 300, -2500, 65], // east along the coast to Corcovado
  christ: [7500, 800, -3400, 7021, 690, -3984, 60], // Corcovado and the statue from the air
  statue: [7120, 720, -3955, 7031, 728, -3989, 55], // the statue from in front of it
  head: [7056, 739, -3980, 7026, 737.5, -3988.5, 30], // its head and breast from close
  face: [7087, 736, -3977, 7031, 730, -3989, 50], // nearer, at the height of its arms
  behind: [6965, 743, -4015, 7031, 728, -3989, 50], // from behind it, over the city
  glow: [7230, 722, -3950, 7021, 724, -3984, 40], // the statue against the western sky (for --sky sunset)
  isles: [150, 640, 250, 7021, 520, -3984, 60], // from over the ramp east to Corcovado (for --sky clouds)
  club: [690, 9.5, 1466, 655, 2, 1432, 65], // the gliders by the club, from the landing field
  camp: [1010, 4.5, 1378, 1060, 1, 1362, 60], // sunshades and people on the sand
  walk: [1190, 9, 1318, 1260, 3, 1306, 65], // the promenade and a kiosk
  wall: [1150, 6, 1375, 1230, 5, 1330, 65], // the sea wall, from the sand
  town: [300, 330, 700, 1700, 20, 1000, 65], // the town of São Conrado on the way to the beach
  towers: [1500, 120, 1500, 2300, 30, 900, 60], // the towers behind the beach and the golf course, from over the surf
  streets: [1350, 75, 1150, 1000, 5, 1230, 65], // low over the houses
  final: [330, 45, 1560, 760, 3, 1470, 65], // the final, with the town on the left
  rocinha: [2250, 330, 700, 3250, 120, 0, 60], // Rocinha from over the golf course
  brick: [2900, 210, 420, 3250, 130, 60, 60], // Rocinha from close
  leblon: [4300, 480, 900, 6800, 0, -500, 65], // round Dois Irmãos to Leblon and Ipanema
  ipanema: [6900, 260, 500, 8300, 10, -350, 65], // along Ipanema from over the water
  blocks: [7000, 150, -50, 7800, 10, -250, 65], // low over Ipanema's streets
  copacabana: [9500, 500, -900, 10400, 0, -3300, 65],
  home: [6300, 800, -2500, 2000, 100, 800, 60], // the way back from Corcovado
  sugarloaf: [10300, 420, -2400, 12603, 200, -4253, 60], // over Copacabana to the Sugarloaf
  lagoon: [7000, 900, -3700, 7600, 0, -400, 75], // from Corcovado down on the lagoon and Ipanema
  west: [1200, 1000, 400, -6000, 100, 2500, 65], // west past the rock to Barra
  high: [3000, 2600, 6000, 4000, 0, -3000, 65] // all of it from over the sea
};

// In the page: a picture from a fixed place
function view(v, width, height) {
  if (!E.world) E.loadWorld('rio'); // (the phone's page has no world before a flight)
  const [x, y, z, tx, ty, tz, fov] = v,
    eye = { position: new THREE.Vector3(x, Math.max(y, E.groundAt(x, z) + 2), z), quaternion: new THREE.Quaternion() };
  E.camera.position.copy(eye.position);
  E.loadWorld(E.world.key); // (the woods are made in full only at a world's start, round the camera)
  E.camera.position.copy(eye.position);
  SW.dayLight.newMorning(); // (the hour of the picked sky)
  E.camera.updateMatrixWorld(true);
  for (let i = 0; i < 4; i++) E.update(0.5, 0);
  SW.dayLight.frame(); // (the main loop does this for each picture)
  for (let i = 0; i < 2; i++) E.update(0.5, 0);
  E.update(0.02, 0.02); // (the world's own moving things: the sea, the sea of cloud)
  E.tiles.settle(1e9);
  const picture = P.shot({
      view: { object: eye, at: [0, 0, 0], look: [tx - x, ty - eye.position.y, z - tz], fov },
      width,
      height,
      quality: 0.9
    }),
    drawn = E.tiles.stats();
  return {
    picture,
    cost: `${drawn.drawn} tiles, ${Math.round(E.renderer.info.render.triangles / 1000)}k triangles, ${E.renderer.info.render.calls} draw calls`
  };
}
// In the page: off the ramp, down to the beach. pilot: the text of pilot-rio.js's fly()
function fly(pilot, width, height) {
  const shots = [],
    shot = name => {
      P.tick(0.6); // (the camera catches up with the glider)
      shots.push({ name, picture: P.shot({ width, height, quality: 0.9 }) });
    };
  const end = new Function('run', 'shot', `return (${pilot})(run, shot)`)(P.run, shot);
  shot('fly-6-down');
  return { shots, log: end };
}

async function main() {
  const words = process.argv.slice(2),
    option = (name, otherwise) => {
      const i = words.indexOf('--' + name);
      return i < 0 ? otherwise : words.splice(i, 2)[1];
    },
    level = option('level', 'high'),
    sky = option('sky', 'day'), // day | sunset | clouds (SKIES in rio.js)
    phone = words.includes('--phone') && !!words.splice(words.indexOf('--phone'), 1),
    [width, height] = option('size', '1600x900').split('x').map(Number),
    [out, ...wanted] = words;
  if (!out) throw new Error('Say where the pictures go: node rio.cjs <picture folder> [view ...]');
  fs.mkdirSync(out, { recursive: true });
  const names = wanted.length ? wanted : [...Object.keys(VIEWS), 'fly'],
    browser = await open({ root: path.join(__dirname, '../..'), width, height }),
    save = (name, picture) => fs.writeFileSync(path.join(out, name + '.jpg'), Buffer.from(picture.split(',')[1], 'base64'));
  try {
    const page = await browser.load({
      seed: 1,
      gfx: phone ? 'phone' : 'full', // (the page's address decides the profile)
      saved: { ...(phone ? {} : { gfx: level, gfxUltra: 1 }), world: 'rio', windLevel: 1, mode: 'free', 'sky.rio': sky }
    });
    for (const name of names.filter(n => n !== 'fly')) {
      if (!VIEWS[name]) throw new Error(`No view "${name}": ${Object.keys(VIEWS).join(', ')}, fly`);
      const t = Date.now(),
        { picture, cost } = await page.call(view, VIEWS[name], width, height);
      save(name, picture);
      console.log(`${name}: ${cost}, ${((Date.now() - t) / 1000).toFixed(1)} s`);
    }
    if (names.includes('fly')) {
      const { shots, log } = await page.call(fly, PILOT.fly.toString(), width, height);
      for (const s of shots) save(s.name, s.picture);
      console.log(log.text);
      if (!log.ok) {
        console.log('FAILED: no landing');
        process.exitCode = 1;
      }
    }
    if (page.errors.length) {
      console.log('errors in the page:\n' + page.errors.join('\n'));
      process.exitCode = 1;
    }
    await page.close();
  } finally {
    await browser.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
