/* Pictures of the Valle de Bravo map (docs/VALLE.md) in a hidden browser (browser.cjs): the launch, the rock, both landing fields and the country
   round them from fixed places, then a flight from El Peñón to a landing at the Piano (fly).
   Run: node tests/playtest/valle.cjs <picture folder> [view ...] [--level ultra|max|high|low] [--size 1600x900] [--phone] [--sky evening]
   Without a view: all of VIEWS, then the flight. A view is a place to stand and a place to look at, in the map's metres (x east, y up, z south); to add
   one, add a line to VIEWS. Prints every error of the page, and FAILED when the flight does not end in a landing. Then look at every picture.
   Uses: browser.cjs, pilot-dolomites.js. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { open } = require('./browser.cjs'),
  PILOT = require('./pilot-dolomites.js');

// name: [from x, y, z, to x, y, z, field of view, site (else penon)]. y is metres above the sea; the camera never goes under the ground
const VIEWS = {
  launch: [24, 2351, -24, -250, 2240, 160, 70], // behind the gliders, over the dry lowland
  slope: [-190, 2330, 190, 20, 2340, -20, 60], // the launch from the air in front of it
  rock: [-900, 2420, 900, -2450, 2300, 0, 60], // the rock and the Wall
  face: [-1900, 2330, 620, -2430, 2290, 120, 60], // the rock from close by, as you soar it
  dome: [-1560, 1778, 1960, -2430, 2150, 200, 45], // from the fields at the Piano, as in the best known photo
  sheer: [-3150, 2380, -150, -2520, 2270, 120, 60], // its north-west side
  wall: [-3300, 2480, 150, -3800, 2480, -600, 65], // the Wall, flying along it
  meadow: [60, 2352, -30, -10, 2340, 20, 70], // where the gliders are set up
  village: [-2300, 1990, 1500, -2000, 1800, 900, 65], // the houses under the rock
  bowl: [700, 2900, -700, -1500, 1900, 1100, 65], // the launch, the rock and the Piano in one look
  piano: [-800, 1960, 1500, -1500, 1775, 2150, 65], // the landing field from the air
  field: [-1400, 1778, 2120, -1700, 1800, 1500, 70], // standing on it, looking back at the edge
  lake: [-3790, 1830, -13150, -3925, 1782, -13520, 60], // the lake field, as on the way in over the water
  shore: [-3921, 1786, -13533, -3915, 1782, -13380, 70], // standing at its north end
  santamaria: [-4180, 1900, -13250, -3960, 1790, -13700, 65], // the field, the piers, the boats and the church from over the lake
  water: [-4050, 1783, -13350, -3915, 1786, -13520, 60], // from a boat
  school: [-4150, 1791, -13903, -4116, 1789, -13907, 65], // the Wills Wing school's board
  above: [-3915, 2150, -13250, -3960, 1780, -13650, 65], // straight down on Santa María
  torre: [-2405, 2212, -13606, -3900, 1800, -13500, 70, 'torre'], // behind the launch of La Torre
  ramp: [-2475, 2206, -13590, -2436, 2205, -13612, 60, 'torre'], // the launch from the air
  ridge: [-3300, 2150, -13100, -2400, 2150, -13700, 60, 'torre'], // Monte Alto from over the lake
  town: [-6800, 2250, -12600, -4200, 1800, -14800, 65], // the lake and the town
  gordo: [-1500, 3000, -3500, -5700, 2500, -6700, 60], // over the mesa, Cerro Gordo and the lake behind it
  nevado: [-6000, 3300, -2000, 20000, 3000, -4600, 50], // the Nevado de Toluca
  west: [-1500, 3300, -1500, -12000, 2000, 1500, 65], // the edge toward the Spine and the Three Kings
  high: [2500, 4600, 5500, -3500, 1900, -6500, 70]
};

// In the page: a picture from a fixed place
function view(v, width, height) {
  if (!E.world) E.loadWorld(store.get('world', 'penon')); // (the phone's page has no world before a flight)
  const [x, y, z, tx, ty, tz, fov, site = 'penon'] = v,
    eye = { position: new THREE.Vector3(x, Math.max(y, E.groundAt(x, z) + 2), z), quaternion: new THREE.Quaternion() };
  E.camera.position.copy(eye.position);
  E.loadWorld(site); // (the woods are made in full only at a world's start, round the camera)
  E.camera.position.copy(eye.position);
  E.camera.updateMatrixWorld(true);
  SW.dayLight.newMorning(); // (the picked sky's hour)
  SW.dayLight.frame();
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
// In the page: off the slope, up, and down to the field. pilot: the text of pilot-dolomites.js's fly()
function fly(pilot, width, height) {
  if (!E.world) E.loadWorld(store.get('world', 'penon'));
  const shots = [],
    shot = name => {
      P.tick(0.6); // (the camera catches up with the glider)
      shots.push({ name, picture: P.shot({ width, height, quality: 0.9 }) });
    };
  const end = new Function('run', 'shot', `return (${pilot})(run, shot, 450)`)(P.run, shot);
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
    sky = option('sky', 'day'),
    [width, height] = option('size', '1600x900').split('x').map(Number),
    [out, ...wanted] = words;
  if (!out) throw new Error('Say where the pictures go: node valle.cjs <picture folder> [view ...]');
  fs.mkdirSync(out, { recursive: true });
  const names = wanted.length ? wanted : [...Object.keys(VIEWS), 'fly'],
    browser = await open({ root: path.join(__dirname, '../..'), width, height }),
    save = (name, picture) => fs.writeFileSync(path.join(out, name + '.jpg'), Buffer.from(picture.split(',')[1], 'base64'));
  try {
    const page = await browser.load({
      seed: 1,
      gfx: phone ? 'phone' : 'full', // (the page's address decides the profile)
      saved: { ...(phone ? {} : { gfx: level, gfxUltra: 1 }), world: 'penon', windLevel: 1, mode: 'free', 'sky.penon': sky }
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
