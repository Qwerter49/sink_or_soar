/* Pictures of the Moab map (docs/MOAB.md) in a hidden browser (browser.cjs): the launch, the cliffs, the landing field and the country from fixed places, then a
   flight from the cliff edge to a landing on the field (fly).
   Run: node tests/playtest/moab.cjs <picture folder> [view ...] [--level ultra|max|high|low] [--size 1600x900] [--phone]
   Without a view: all of VIEWS, then the flight. A view is a place to stand and a place to look at, in the map's metres (x east, y up, z south); to add
   one, add a line to VIEWS. Prints every error of the page, and FAILED when the flight does not end in a landing. Then look at every picture.
   Uses: browser.cjs, pilot-moab.js. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { open } = require('./browser.cjs'),
  PILOT = require('./pilot-moab.js');

// name: [from x, y, z, to x, y, z, field of view]. y is metres above the sea; the camera never goes under the ground
const VIEWS = {
  edge: [-138, 1745.5, 172, -700, 1500, -430, 70], // behind the gliders, over the edge
  launch: [-215, 1752, 92, -140, 1738, 160, 60], // the launch from in front of it
  cliff: [-620, 1690, -60, -60, 1650, 60, 60], // the north-west cliff
  wall: [-420, 1660, 200, -230, 1660, 230, 65], // close along it
  rim: [-420, 1740, 330, -250, 1690, 400, 65], // where the fine ground ends on the cliff
  tip: [-700, 2000, -900, 0, 1650, 0, 60], // the end of the overlook from the north
  potash: [-400, 1800, 0, -4700, 1250, -2400, 65], // the river and the ponds
  ridge: [100, 1700, -100, 1262, 1260, -3070, 65], // from the tip to the landing field
  field: [1600, 1330, -2800, 1240, 1255, -3090, 65], // the landing field from the air
  river: [-2250, 1310, -130, -2490, 1238, -270, 65], // the nearer field, by the river
  stand: [1310, 1262, -3010, 1230, 1262, -3120, 70], // standing on it
  lasals: [-600, 2000, 300, 30000, 2600, 800, 50], // the La Sal Mountains
  south: [-400, 1900, -500, 200, 1700, 1500, 65], // Hatch Point, which the overlook is the end of
  moab: [3500, 2000, -7000, 6800, 1230, -12000, 60], // the town
  arches: [8000, 2300, -22000, 11181, 1480, -30736, 60], // over Arches
  castle: [17000, 2200, -17500, 22642, 1900, -20502, 50], // Castleton Tower
  high: [-3000, 3600, 5000, 2000, 1200, -6000, 70] // all of the flying area
};

// In the page: a picture from a fixed place
function view(v, width, height) {
  if (!E.world) E.loadWorld('moab'); // (the phone's page has no world before a flight)
  const [x, y, z, tx, ty, tz, fov] = v,
    eye = { position: new THREE.Vector3(x, Math.max(y, E.groundAt(x, z) + 2), z), quaternion: new THREE.Quaternion() };
  E.camera.position.copy(eye.position);
  E.loadWorld(E.world.key); // (the woods are made in full only at a world's start, round the camera)
  E.camera.position.copy(eye.position);
  E.camera.updateMatrixWorld(true);
  for (let i = 0; i < 4; i++) E.update(0.5, 0);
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
  if (!E.world) E.loadWorld('moab');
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
  if (!out) throw new Error('Say where the pictures go: node moab.cjs <picture folder> [view ...]');
  fs.mkdirSync(out, { recursive: true });
  const names = wanted.length ? wanted : [...Object.keys(VIEWS), 'fly'],
    browser = await open({ root: path.join(__dirname, '../..'), width, height }),
    save = (name, picture) => fs.writeFileSync(path.join(out, name + '.jpg'), Buffer.from(picture.split(',')[1], 'base64'));
  try {
    const page = await browser.load({
      seed: 1,
      gfx: phone ? 'phone' : 'full', // (the page's address decides the profile)
      saved: { ...(phone ? {} : { gfx: level, gfxUltra: 1 }), world: 'moab', windLevel: 1, mode: 'free' }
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
