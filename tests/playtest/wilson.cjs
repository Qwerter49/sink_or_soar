/* Pictures of Wilson Arch (docs/MOAB.md) in a hidden browser (browser.cjs): the launch, the arch from all sides and the two fields from fixed places, then the flight through it (fly).
   Run: node tests/playtest/wilson.cjs <picture folder> [view ...] [--level ultra|max|high|low] [--size 1600x900] [--phone]
   Without a view: all of VIEWS, then the flight. Works as moab.cjs beside it does.
   Uses: browser.cjs, pilot-wilson.js. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { open } = require('./browser.cjs'),
  PILOT = require('./pilot-wilson.js');

// name: [from x, y, z, to x, y, z, field of view]. y is metres above the sea; the camera never goes under the ground
const VIEWS = {
  edge: [22784, 1943.5, 21848, 22422, 1888, 21544, 60], // behind the pilot: the arch across the basin
  launch: [22735, 1950, 21790, 22775, 1936, 21840, 60], // the launch from in front of it
  front: [22475, 1890, 21597, 22422, 1888, 21544, 65], // the arch from your side, at the height you fly
  close: [22441, 1887, 21563, 22420, 1888, 21542, 75], // in its mouth
  back: [22372, 1872, 21500, 22422, 1890, 21544, 65], // from the far side, looking back
  side: [22330, 1890, 21700, 22430, 1885, 21540, 60], // from the south, along the fin
  above: [22520, 1990, 21640, 22420, 1880, 21540, 60], // from over it
  road: [22360, 1853, 21480, 22302, 1847, 21422, 65], // the field by the road
  field: [22130, 1850, 21690, 22060, 1833, 21728, 65], // the field across the highway
  all: [23000, 2250, 22050, 22350, 1850, 21650, 60] // all of it
};

// In the page: a picture from a fixed place
function view(v, width, height) {
  if (!E.world) E.loadWorld('wilson'); // (the phone's page has no world before a flight)
  const [x, y, z, tx, ty, tz, fov] = v,
    eye = { position: new THREE.Vector3(x, Math.max(y, E.groundAt(x, z) + 2), z), quaternion: new THREE.Quaternion() };
  E.camera.position.copy(eye.position);
  E.loadWorld(E.world.key); // (the woods are made in full only at a world's start, round the camera)
  E.camera.position.copy(eye.position);
  E.camera.updateMatrixWorld(true);
  for (let i = 0; i < 4; i++) E.update(0.02, 0.02);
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
// In the page: off the edge, down to the field. pilot: the text of pilot-moab.js's fly()
function fly(pilot, width, height) {
  if (!E.world) E.loadWorld('wilson');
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
    phone = words.includes('--phone') && !!words.splice(words.indexOf('--phone'), 1),
    [width, height] = option('size', '1600x900').split('x').map(Number),
    [out, ...wanted] = words;
  if (!out) throw new Error('Say where the pictures go: node wilson.cjs <picture folder> [view ...]');
  fs.mkdirSync(out, { recursive: true });
  const names = wanted.length ? wanted : [...Object.keys(VIEWS), 'fly'],
    browser = await open({ root: path.join(__dirname, '../..'), width, height }),
    save = (name, picture) => fs.writeFileSync(path.join(out, name + '.jpg'), Buffer.from(picture.split(',')[1], 'base64'));
  try {
    const page = await browser.load({
      seed: 1,
      gfx: phone ? 'phone' : 'full', // (the page's address decides the profile)
      saved: { ...(phone ? {} : { gfx: level, gfxUltra: 1 }), world: 'wilson', windLevel: 1, mode: 'free', glider: 'rx' }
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
