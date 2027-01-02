/* Pictures of Point Park and the town of Lookout Mountain (docs/POINT-PARK.md), made from rio.cjs: fixed places only. Used while the work is going on.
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
  run: [15000, 760, 1080, 15740, 640, 1590, 65], // along the ridge, as a point run comes in
  point: [16080, 760, 1260, 15727, 640, 1590, 60], // the park and its cliffs from the north-west
  tip: [16150, 700, 1560, 15850, 620, 1545, 60], // Umbrella Rock and the museum from in front of the tip
  park: [15560, 730, 1480, 15740, 640, 1595, 65], // over the park lawn and the monument
  gate: [15560, 662, 1672, 15645, 642, 1682, 60], // the entrance gate from East Brow Road
  town: [15800, 850, 1350, 15200, 600, 1900, 65], // the town behind the park
  streets: [15300, 720, 1500, 15000, 630, 1900, 65], // low over the houses
  top: [15700, 1150, 1590, 15690, 600, 1600, 60] // straight down
};

// In the page: a picture from a fixed place
function view(v, width, height) {
  if (!E.world) E.loadWorld('lookout'); // (the phone's page has no world before a flight)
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
      saved: { ...(phone ? {} : { gfx: level, gfxUltra: 1 }), world: 'lookout', windLevel: 1, mode: 'free' }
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
