/* Pictures of the Florida map (docs/FLORIDA.md) from this computer's own graphics card, in a hidden browser (browser.cjs): the airfield and
   the country from fixed places, then a tow and the climb to cloud base (fly).
   Run: node tests/playtest/florida.cjs <picture folder> [view ...] [--level ultra|max|high|low] [--size 1600x900] [--phone]
   Without a view: all of VIEWS, then the flight. A view is a place to stand and a place to look at, in the map's metres (x east, y up,
   z south); to add one, add a line to VIEWS. Prints every error of the page. A flight that does not reach cloud base ends the run with
   FAILED and exit code 1. Then look at every picture.
   Uses: browser.cjs. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { open } = require('./browser.cjs');

// name: [from x, y, z, to x, y, z, field of view]. y is metres above the sea; the camera never goes under the ground.
const VIEWS = {
  field: [330, 330, 560, 0, 30, -60, 60], // the airfield from the south-east, 300 m over it
  photo: [-20, 1230, -79, -20, 30, -80, 50], // straight down, to lay beside the aerial photo (project files, paradise/field-photo-2025-1500m.jpg)
  club: [-20, 70, -40, 85, 33, -170, 60], // the clubhouse, the flag hangar and the campers, as a pilot sees them on final
  grass: [30, 35.5, -100, 75, 36, -170, 65], // standing where gliders are broken down
  road: [-40, 75, -60, 50, 34, -330, 60], // the road through the runway, and the trailers north of it
  runway: [-40, 36, -215, -25, 36, 100, 65], // at the road, looking south: where a tow south starts
  slot: [-300, 42, 122, 0, 36, 132, 65], // in the slot, looking east: where a tow east starts
  north: [-14, 38, 378, -40, 36, 0, 65], // the south end, looking north
  tow: [-300, 800, -900, 300, 100, 1200, 65], // where the tug lets go: over the field, looking south
  base: [0, 2150, 0, -6000, 900, 9000, 70], // from cloud base over the field, south-west over the Green Swamp
  lakes: [2000, 2150, 1500, 9000, 500, -3500, 65], // from cloud base, north-east to Clermont and its lakes
  mickey: [-1600, 420, -300, -1270, 28, -1240, 60], // Big Bear Lake, the pilots' Mickey Mouse lake, from low over its south
  shore: [-1150, 40, -850, -1300, 28, -1240, 65], // its water from a few metres up
  plan: [6000, 9000, -490, 6000, 0, -500, 60], // the lakes round Clermont straight down, 10 km across, to hold against a photo
  swamp: [-12000, 2100, 12000, -20000, 300, 24000, 65], // over the middle of the swamp
  streets: [-9000, 2000, 16000, -9000, 2150, 0, 65], // along the cloud streets, back north
  down: [-3000, 2150, 9000, -3500, 0, 10500, 65], // the ground from cloud base
  low: [-8000, 350, 9000, -10000, 60, 11000, 65], // and from low over the swamp
  harris: [-2000, 2150, -17000, 4000, 300, -28000, 65], // north to Lake Harris and Leesburg
  panasoffkee: [-25000, 2100, -18000, -28000, 200, -28000, 65], // the goal and turnpoint in the north-west
  wallaby: [13500, 1200, 29000, 15754, 50, 31095, 65], // the goal at Wallaby Ranch
  edge: [25000, 2000, 10000, 57000, 1000, 12000, 65] // east past the edge of the map
};

// In the page: a picture from a fixed place.
function view(v, width, height) {
  const [x, y, z, tx, ty, tz, fov] = v,
    eye = { position: new THREE.Vector3(x, Math.max(y, E.groundAt(x, z) + 2), z), quaternion: new THREE.Quaternion() };
  E.camera.position.copy(eye.position);
  E.loadWorld(E.world.key); // (the woods are made in full only at a world's start, round the camera)
  E.camera.position.copy(eye.position);
  E.camera.updateMatrixWorld(true);
  for (let i = 0; i < 4; i++) E.update(0.5, 0); // (the clouds are dealt round the camera)
  const t0 = performance.now();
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
// In the page: a tow, then up the nearest thermals to cloud base. The controls are set as tests/florida-tasks.cjs does.
async function fly(width, height) {
  const shots = [],
    shot = (name, v) => shots.push({ name, picture: P.shot({ view: v, width, height, quality: 0.9 }) }),
    log = [],
    A = SW.aerotow.state,
    dt = 1 / 60;
  P.run(
    `readInput = () => {}; store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '1'); applyGlider('rx'); beginCountdown();`
  );
  P.tick(2);
  shot('fly-1-on-the-cart');
  P.run('launchTap()');
  const settle = () => P.tick(1.5), // (the camera catches up with the glider: flyStep does not move it)
    follow = most => {
      for (let t = 0; t < most && SW.aerotow.on() && P.run('state') === 'flying'; t += dt) {
        P.run('input').roll = Math.max(-1, Math.min(1, -A.bank * 3 - A.x * 0.08));
        P.run('input').pitch = A.phase === 'roll' ? 0 : Math.max(-1, Math.min(1, A.y * 0.3));
        P.run('flyStep(1 / 60, 0)');
      }
      settle();
    };
  follow(14);
  shot('fly-2-off-the-ground');
  follow(60);
  shot('fly-3-behind-the-tug');
  follow(260);
  log.push(`off the rope at ${S.pos.y.toFixed(0)} m, ${P.run('state')} ${P.run('crashCause') || ''}`);
  shot('fly-4-off-the-rope');
  let half = false;
  for (let t = 0, f = null; t < 2400 && S.pos.y < 2130 && P.run('state') === 'flying'; t += dt) {
    if (((t * 60) | 0) % 60 === 0) {
      const near = E.world
        .rivalThermals(SW.wind.t)
        .filter(q => q.w > 2.5)
        .sort((a, b) => Math.hypot(a.x - S.pos.x, a.z - S.pos.z) - Math.hypot(b.x - S.pos.x, b.z - S.pos.z));
      f = near[0] || f;
    }
    if (f) {
      const V = SW.wind.mean(S.pos.y, {}),
        lean = f.lk * (S.pos.y - f.g0),
        dx = f.x + V.x * lean - S.pos.x,
        dz = f.z + V.z * lean - S.pos.z,
        yaw = Math.atan2(_f.x, _f.z),
        off = Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw));
      P.run('input').roll = Math.hypot(dx, dz) > 0.3 * f.r ? Math.max(-0.6, Math.min(0.6, -off * 1.1)) : 0.35;
      P.run('input').pitch = 0;
    }
    P.run('flyStep(1 / 60, 0)');
    if (!half && S.pos.y > 1400) {
      half = true;
      settle();
      shot('fly-5-climbing');
      log.push(`1,400 m ${t.toFixed(0)} s after the rope`);
    }
  }
  settle();
  shot('fly-6-cloud-base');
  shot('fly-7-cloud-base-ahead', { at: [5, 3, 14], look: [0, -0.5, 0] });
  log.push(`${S.pos.y.toFixed(0)} m, ${P.run('state')}`);
  if (S.pos.y < 2100) log.push('FAILED: cloud base not reached');
  return { shots, log };
}

async function main() {
  const words = process.argv.slice(2),
    option = (name, otherwise) => {
      const i = words.indexOf('--' + name);
      return i < 0 ? otherwise : words.splice(i, 2)[1];
    },
    level = option('level', 'ultra'),
    phone = words.includes('--phone') && !!words.splice(words.indexOf('--phone'), 1),
    [width, height] = option('size', '1600x900').split('x').map(Number),
    [out, ...wanted] = words;
  if (!out) throw new Error('Say where the pictures go: node florida.cjs <picture folder> [view ...]');
  fs.mkdirSync(out, { recursive: true });
  const names = wanted.length ? wanted : [...Object.keys(VIEWS), 'fly'],
    browser = await open({ root: path.join(__dirname, '../..'), width, height }),
    save = (name, picture) => fs.writeFileSync(path.join(out, name + '.jpg'), Buffer.from(picture.split(',')[1], 'base64'));
  try {
    const t0 = Date.now(),
      page = await browser.load({
        seed: 1,
        saved: { ...(phone ? { profile: 'phone' } : { gfx: level, gfxUltra: 1 }), world: 'paradise', windLevel: 1, mode: 'free' }
      });
    console.log(
      `page loaded in ${((Date.now() - t0) / 1000).toFixed(1)} s: ` + (await page.evaluate(`E.world ? E.world.key : 'no world'`))
    );
    for (const name of names.filter(n => n !== 'fly')) {
      if (!VIEWS[name]) throw new Error(`No view "${name}": ${Object.keys(VIEWS).join(', ')}, fly`);
      const t = Date.now(),
        { picture, cost } = await page.call(view, VIEWS[name], width, height);
      save(name, picture);
      console.log(`${name}: ${cost}, ${((Date.now() - t) / 1000).toFixed(1)} s`);
    }
    if (names.includes('fly')) {
      const { shots, log } = await page.call(fly, width, height);
      for (const s of shots) save(s.name, s.picture);
      console.log(log.join('\n'));
      if (log.some(l => /^FAILED/.test(l))) process.exitCode = 1;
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
