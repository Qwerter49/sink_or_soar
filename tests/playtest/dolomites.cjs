/* Pictures of the Dolomites map (docs/DOLOMITES.md) in a hidden browser (browser.cjs): the launches, the walls and the landing fields from fixed places, then a
   flight from Col Rodella to a landing at Campitello (fly).
   Run: node tests/playtest/dolomites.cjs <picture folder> [view ...] [--level ultra|max|high|low] [--size 1600x900] [--phone] [--site rodella|cortina] [--mode xs2]
   Without a view: all of VIEWS, then the flight. A view is a place to stand and a place to look at, in the map's metres (x east, y up, z south); to add
   one, add a line to VIEWS. Prints every error of the page, and FAILED when the flight does not end in a landing. Then look at every picture.
   --site: whose sun, air and launch (views in the east look best with cortina's).
   --mode: a task of that launch (worlds/dolomites-tasks.js), with its cylinders.
   Uses: browser.cjs, pilot-dolomites.js. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { open } = require('./browser.cjs'),
  PILOT = require('./pilot-dolomites.js');

// name: [from x, y, z, to x, y, z, field of view]. y is metres above the sea; the camera never goes under the ground
const VIEWS = {
  launch: [-462, 2397, 105, -400, 2340, 400, 70], // Col Rodella: behind the gliders, over the Val di Fassa
  rodella: [-300, 2420, 420, -700, 2420, -600, 65], // the launch from the air, with the Sassolungo behind it
  sassolungo: [600, 2700, 300, -1700, 2750, -2700, 60],
  sella: [-300, 2700, 300, 4200, 2700, -700, 60], // the walls of the Sella and the Sass Pordoi
  marmolada: [2500, 2900, 1000, 7000, 2900, 6600, 50], // its north side with the glacier
  rosengarten: [-5500, 2600, 4000, -10300, 2700, 4300, 55],
  campitello: [300, 1700, 2500, -700, 1410, 2200, 65], // the landing field from the air
  field: [-560, 1413, 2200, -900, 1425, 2260, 70], // standing on it
  duca: [25345, 2046, -4478, 27500, 1700, -4300, 75], // Duca d'Aosta: behind the gliders, over Cortina
  tofana: [26600, 2300, -3600, 23300, 2700, -5200, 60], // the launch under the Tofane
  cortina: [27000, 2200, -2500, 29200, 1250, -5000, 65], // the town
  sotto: [28950, 1350, -2200, 28840, 1128, -2771, 65], // Campo di Sotto
  torri: [24200, 2500, -2800, 22600, 2300, -1200, 50], // the Cinque Torri, Averau and Nuvolau
  towers: [22930, 2330, -1290, 22660, 2270, -1530, 60], // the Cinque Torri close by
  dita: [-700, 2850, -700, -1500, 2800, -2000, 60], // the Cinque Dita and the Sassolungo, close by
  vajolet: [-10900, 2700, 3300, -9900, 2700, 3800, 55], // the Vajolet towers from the west
  parete: [6000, 3050, 9700, 7900, 2850, 7000, 60], // the south wall of the Marmolada
  pelmo: [26000, 2600, 3000, 29110, 2700, 8400, 50],
  high: [-2000, 4200, 9500, 3000, 2000, -2000, 70], // all of the western half
  canazei: [1700, 1750, 2700, 900, 1460, 2000, 65], // the town, its church and its roads
  pordoi: [4900, 2500, 1700, 4200, 2200, 700, 65], // the hairpins and lifts of the Pordoi Pass
  tasks: [-2500, 3500, 5500, 1500, 2700, -2000, 75], // over the landing field to the Sassolungo and the Sella (with --mode xs2)
  tasksEast: [28500, 3100, -1000, 22700, 2500, -2800, 60], // over Campo di Sotto to the Tofana and the Cinque Torri (--site cortina --mode xc)
  pisciadu: [6100, 2450, -5350, 5380, 2300, -4780, 55] // the highest waterfall
};

// In the page: a picture from a fixed place
function view(v, width, height) {
  if (!E.world) E.loadWorld(store.get('world', 'rodella')); // (the phone's page has no world before a flight)
  const [x, y, z, tx, ty, tz, fov] = v,
    eye = { position: new THREE.Vector3(x, Math.max(y, E.groundAt(x, z) + 2), z), quaternion: new THREE.Quaternion() };
  E.camera.position.copy(eye.position);
  E.loadWorld(E.world.key); // (the woods are made in full only at a world's start, round the camera)
  E.setMode(store.get('mode', 'free'));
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
// In the page: off the slope, up, and down to the field. pilot: the text of pilot-dolomites.js's fly()
function fly(pilot, width, height) {
  if (!E.world) E.loadWorld(store.get('world', 'rodella'));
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
    site = option('site', 'rodella'),
    mode = option('mode', 'free'),
    phone = words.includes('--phone') && !!words.splice(words.indexOf('--phone'), 1),
    [width, height] = option('size', '1600x900').split('x').map(Number),
    [out, ...wanted] = words;
  if (!out) throw new Error('Say where the pictures go: node dolomites.cjs <picture folder> [view ...]');
  fs.mkdirSync(out, { recursive: true });
  const names = wanted.length ? wanted : [...Object.keys(VIEWS), 'fly'],
    browser = await open({ root: path.join(__dirname, '../..'), width, height }),
    save = (name, picture) => fs.writeFileSync(path.join(out, name + '.jpg'), Buffer.from(picture.split(',')[1], 'base64'));
  try {
    const page = await browser.load({
      seed: 1,
      gfx: phone ? 'phone' : 'full', // (the page's address decides the profile)
      saved: { ...(phone ? {} : { gfx: level, gfxUltra: 1 }), world: site, windLevel: 1, mode }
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
