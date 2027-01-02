/* Pictures of a site that the map maker made (docs/MAP-MAKER.md) in a hidden browser (browser.cjs), from places that the script works out by itself: behind the launch, the slope from the air,
   each landing field, the whole hill, the highest mountain near, and from high up. Then a flight from the launch to a landing (fly).
   Run: node tests/playtest/made.cjs <picture folder> <site> [view ...] [--level ultra|max|high|low] [--size 1200x675] [--phone]
   Prints what each picture cost and every error of the page, and FAILED when the flight does not end in a landing. Then look at every picture.
   Uses: browser.cjs, pilot-dolomites.js. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { open } = require('./browser.cjs'),
  PILOT = require('./pilot-dolomites.js');

// In the page: name: [from x, y, z, to x, y, z, field of view]. y is metres above the sea; the camera never goes under the ground
function views() {
  if (!E.world) E.loadWorld(store.get('world'));
  const W = E.world,
    s = W.start,
    y = W.height(s.x, s.z),
    M = SW.made[W.made],
    at = (u, v, h) => [s.x + s.dx * u - s.dz * v, y + h, s.z + s.dz * u + s.dx * v], // u m out from the launch, v m to its right, h m over it
    peak = M.PLACES.filter(p => p.kind === 'peak').sort((a, b) => b.y - a.y)[0],
    out = {
      launch: [...at(-38, 8, 9), ...at(200, 0, -60), 70],
      slope: [...at(260, -120, -10), ...at(0, 0, -15), 60],
      hill: [...at(1500, 700, 450), ...at(0, 0, -40), 60],
      high: [...at(-3000, 1500, 2200), ...at(1500, 0, -100), 70],
      ...(peak ? { peak: [...at(0, 0, 500), peak.x, peak.y - 200, peak.z, 45] } : {})
    };
  M.FIELDS.forEach((F, i) => {
    const h = W.height(F.x, F.z);
    out['field' + i] = [F.x + s.dx * 190 + 60, h + 90, F.z + s.dz * 190 + 60, F.x, h, F.z, 60];
  });
  return out;
}
// In the page: a picture from a fixed place
function view(v, width, height) {
  if (!E.world) E.loadWorld(store.get('world')); // (the phone's page has no world before a flight)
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
// In the page: off the slope and down to the field. pilot: the text of pilot-dolomites.js's fly()
function fly(pilot, width, height) {
  if (!E.world) E.loadWorld(store.get('world'));
  const shots = [],
    shot = name => {
      P.tick(0.6); // (the camera catches up with the glider)
      shots.push({ name, picture: P.shot({ width, height, quality: 0.9 }) });
    };
  const end = new Function('run', 'shot', `return (${pilot})(run, shot, 40)`)(P.run, shot);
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
    [width, height] = option('size', '1200x675').split('x').map(Number),
    [out, site, ...wanted] = words;
  if (!site) throw new Error('node made.cjs <picture folder> <site> [view ...]');
  fs.mkdirSync(out, { recursive: true });
  const browser = await open({ root: path.join(__dirname, '../..'), width, height }),
    save = (name, picture) => fs.writeFileSync(path.join(out, name + '.jpg'), Buffer.from(picture.split(',')[1], 'base64'));
  try {
    const page = await browser.load({
      seed: 1,
      gfx: phone ? 'phone' : 'full', // (the page's address decides the profile)
      saved: { ...(phone ? {} : { gfx: level, gfxUltra: 1 }), world: site, windLevel: 2, mode: 'free' }
    });
    const VIEWS = await page.call(views),
      names = wanted.length ? wanted : [...Object.keys(VIEWS), 'fly'];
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
