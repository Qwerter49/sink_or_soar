/* Pictures of the Jungfrau map (docs/JUNGFRAU.md) from this computer's own graphics card, in a hidden browser (browser.cjs): the mountains from
   fixed places, then a flight off the launch of the picked site.
   Run: node tests/playtest/jungfrau.cjs <picture folder> [view ...] [--level ultra|max|high|low] [--site murren] [--size 1600x900] [--short]
   Without a view: all of VIEWS, then the flight (fly). A view is a place to stand and a place to look at, in the map's metres (x east,
   y up, z south); to add one, add a line to VIEWS. Prints every error of the page and how long the map took to build.
   The flight's log has a line for each leg and for each second of the final. A flight that did not start, fly or land ends the run
   with FAILED and exit code 1. --short: at Mürren too, straight on for two minutes and land (no wall, no thermal).
   Then look at every picture.
   Uses: browser.cjs, look.cjs (launch, menus and keys; loaded into the page). */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { open } = require('./browser.cjs');

// name: [from x, y, z, to x, y, z, field of view]. y is metres above the sea; the camera never goes under the ground.
const VIEWS = {
  launch: [-4952, 1626, 3462, -1500, 2200, 4400, 70], // what the pilot sees from the deck at Mürren
  rim: [-4690, 1590, 2850, -4790, 1560, 3150, 75], // on Golden Hour's line, 50 m out from the wall north of Mürren, looking along it
  face: [-4640, 1500, 3000, -4760, 1480, 3040, 75], // square at the wall from 100 m out
  monk: [-3960, 1215, 4900, -3760, 1300, 5300, 75], // the other side: along the wall under the Black Monk, from 100 m out
  deck: [-4700, 1700, 3300, -4930, 1622, 3464, 50], // the launch deck from the air
  ramp: [-4850, 1640, 3400, -4930, 1618, 3464, 60], // and from 100 m off, a little above it
  lip: [-4800, 1660, 3560, -4960, 1600, 3440, 60], // the wall's lip at the launch from ahead: where the rock meets the meadow
  crags: [-4740, 1893, 3300, -5100, 1500, 2700, 65], // from over the launch, north-west onto the woods and crags above the wall
  village: [-4750, 1740, 3850, -5250, 1640, 3550, 55], // Mürren's houses on the terrace, from over the wall's lip
  floor: [-3700, 1050, 300, -4050, 800, -500, 60], // Lauterbrunnen on the valley floor, from 250 m over it
  valley: [-4000, 1700, -3200, -4300, 900, 4500, 55], // up the Lauterbrunnen valley from over the village
  wall: [-3700, 1150, 2700, -4900, 1350, 3700, 60], // the wall under Mürren from over the valley floor
  jungfrau: [-5200, 1750, 3300, 200, 3300, 5900, 50], // the Jungfrau from Mürren
  eiger: [-600, 2250, -900, 3450, 3300, 1360, 55], // the Eiger's north face from over Kleine Scheidegg
  trio: [-1600, 2500, -3000, 2000, 3200, 3500, 60], // Eiger, Mönch and Jungfrau from Männlichen
  grindelwald: [6500, 1900, -6500, 5000, 2600, 1500, 60], // over Grindelwald toward the Eiger and the Fiescherhorn wall
  high: [-9000, 4300, -9000, 1000, 2000, 4000, 60], // from high over Interlaken's side
  lakes: [-4000, 2600, -6000, -7000, 560, -13000, 60], // back north, to Interlaken and its lakes
  edge: [-2000, 3600, -9000, -2000, 1500, -22000, 60], // north past the edge of the map, from near cloud base
  west: [-6000, 3400, 3000, -22000, 2000, 5000, 60] // west past the edge, from over Mürren
};

const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const PAGE_SCRIPTS = `window.FLYING = ((require, module) => { ${read('look.cjs')}
return module.exports; })(() => ({}), {});`;

// In the page: a picture from a fixed place.
function view(v, width, height) {
  const [x, y, z, tx, ty, tz, fov] = v,
    eye = { position: new THREE.Vector3(x, Math.max(y, E.groundAt(x, z) + 3), z), quaternion: new THREE.Quaternion() };
  E.camera.position.copy(eye.position);
  E.loadWorld(E.world.key); // the woods' sheet of treetops is made in full only at a world's start, round the camera (world/canopy.js)
  E.camera.position.copy(eye.position);
  const before = E.tiles.stats(),
    t0 = performance.now();
  E.tiles.settle(1e9); // the ground for this place, all of it
  SW.jungfrauRock.settle(); // and the rock faces round it
  const after = E.tiles.stats(),
    picture = P.shot({
      view: { object: eye, at: [0, 0, 0], look: [tx - x, ty - eye.position.y, z - tz], fov },
      width,
      height,
      quality: 0.9
    }),
    drawn = E.tiles.stats();
  return {
    picture,
    rock: JSON.stringify(SW.jungfrauRock.stats()),
    cost: `${after.built - before.built} tiles built in ${((performance.now() - t0) / 1000).toFixed(1)} s; drawn: ${drawn.drawn} tiles, ${Math.round(drawn.verts / 1000)}k vertices, ${Math.round(E.renderer.info.render.triangles / 1000)}k triangles in the picture`
  };
}
// In the page: the ground tiles' split distance (world.tiles.k), for trying one out: builds the world again.
function splitAt(k) {
  E.world.tiles.k = k;
  E.loadWorld(E.world.key);
}
// In the page: a flight off the launch. Returns [{ name, picture }] and what happened.
async function fly(width, height, short) {
  const shots = [],
    shot = (name, v) => shots.push({ name, picture: P.shot({ view: v, width, height, quality: 0.9 }) }),
    log = [];
  await FLYING.freeFlight(P);
  log.push(`standing at ${S.pos.x.toFixed(0)}, ${S.pos.y.toFixed(0)}, ${S.pos.z.toFixed(0)}, ${P.run('state')}`);
  shot('fly-1-ready');
  shot('fly-2-ready-side', { at: [9, 2, -6], look: [0, -1, 3] });
  // (a gust can lift a wing and blow the launch, as it can for a player: stand again and wait for the next)
  for (let tries = 1, went = ''; tries <= 5 && went !== 'flying'; tries++) {
    went = FLYING.launch(P);
    log.push(`launch ${tries}: ${went}`);
    if (went !== 'flying') {
      P.tick(4);
      P.down('Space');
      P.up('Space');
      P.tick(3 + 2 * tries, "state === 'ready'");
      P.tick(2 * tries);
    }
  }
  // Where the glider is, its heading (degrees from north), speed, height over the ground and the air's rise, into the log
  const where = what =>
    log.push(
      `${what}: ${S.pos.x.toFixed(0)}, ${S.pos.y.toFixed(0)}, ${S.pos.z.toFixed(0)}, heading ${(((Math.atan2(S.vel.x, -S.vel.z) * 180) / Math.PI + 360) % 360).toFixed(0)}, ` +
        `${Math.hypot(S.vel.x, S.vel.z).toFixed(1)} m/s, ${S.agl.toFixed(0)} m up, air ${P.run('S.lift || 0').toFixed(2)} m/s, ${P.run('state + " " + crashCause')}`
    );
  // Fly to a place with the arrow keys, for `seconds` at most: bank until the track over the ground points at it, 25 degrees at most.
  const flyTo = (x, z, seconds) => {
    for (let i = 0; i < seconds * 20 && P.run('state') === 'flying' && Math.hypot(x - S.pos.x, z - S.pos.z) > 60; i++) {
      const track = (Math.atan2(S.vel.x, -S.vel.z) * 180) / Math.PI,
        aim = (Math.atan2(x - S.pos.x, -(z - S.pos.z)) * 180) / Math.PI,
        off = ((aim - track + 540) % 360) - 180,
        want = Math.max(-25, Math.min(25, off * 0.8)),
        bank = (Math.atan2(-_r.y, _u.y) * 180) / Math.PI; // (more than 0: the right wing is down)
      FLYING.steer(P, null, bank < want - 4 ? 'ArrowRight' : bank > want + 4 ? 'ArrowLeft' : null);
      P.tick(1 / 20);
    }
    FLYING.steer(P, null, null);
  };
  // Wings level for `seconds`, then hands off for 4 s more
  // (the DEV screen's skip to final keeps some of the glider's turn: skipped to out of a thermal's circle, the glider swings 150 degrees
  // in its first two seconds on final, lands with the wind and crashes; skipped to right after the last press of a key, 70 degrees)
  const level = seconds => {
    for (let i = 0; i < seconds * 20 && P.run('state') === 'flying'; i++) {
      const bank = (Math.atan2(-_r.y, _u.y) * 180) / Math.PI;
      FLYING.steer(P, null, bank < -4 ? 'ArrowRight' : bank > 4 ? 'ArrowLeft' : null);
      P.tick(1 / 20);
    }
    FLYING.steer(P, null, null);
    P.tick(4);
  };
  // The working thermals (world.rivalThermals), nearest first, and where the core of one is at the glider's height (it leans with the wind).
  const wind = { x: 0, z: 0, speed: 0 },
    thermals = () =>
      E.world.rivalThermals(SW.wind.t).sort((a, b) => Math.hypot(a.x - S.pos.x, a.z - S.pos.z) - Math.hypot(b.x - S.pos.x, b.z - S.pos.z)),
    coreOf = f => {
      const lean = f.lk * Math.max(0, S.pos.y - f.g0),
        w = SW.wind.mean(S.pos.y, wind);
      return [f.x + w.x * lean, f.z + w.z * lean];
    };
  // Circle to the right round the core of thermal f for `seconds` at most, 45 m out, or until `upTo` metres above sea level.
  const circle = (f, seconds, upTo) => {
    for (let i = 0; i < seconds * 20 && P.run('state') === 'flying' && S.pos.y < upTo; i++) {
      const [cx, cz] = coreOf(f),
        far = Math.hypot(cx - S.pos.x, cz - S.pos.z),
        track = (Math.atan2(S.vel.x, -S.vel.z) * 180) / Math.PI,
        aim = (Math.atan2(cx - S.pos.x, -(cz - S.pos.z)) * 180) / Math.PI,
        off = ((aim - track + 540) % 360) - 180,
        want = far > 130 ? Math.max(-25, Math.min(25, off * 0.8)) : Math.max(18, Math.min(45, 32 + 0.5 * (far - 45))),
        bank = (Math.atan2(-_r.y, _u.y) * 180) / Math.PI;
      FLYING.steer(P, null, bank < want - 4 ? 'ArrowRight' : bank > want + 4 ? 'ArrowLeft' : null);
      P.tick(1 / 20);
    }
    FLYING.steer(P, null, null);
  };
  // The Lauterbrunnen wall's face at z: the first ground under 1,250 m going east from Mürren's side
  const wallX = z => {
    for (let x = -5600; x < -3800; x += 10) if (SW.jungfrau.height(x, z) < 1250) return x;
    return -4800;
  };
  // Along the wall to z, `out` metres in front of its face, a waypoint every 150 m
  const alongWall = (toZ, out) => {
    for (let z = S.pos.z; Math.abs(toZ - z) > 1 && P.run('state') === 'flying';) {
      z += Math.sign(toZ - z) * Math.min(150, Math.abs(toZ - z));
      flyTo(wallX(z) + out, z, 40);
    }
  };
  P.tick(2.5);
  shot('fly-3-off');
  where('2 s');
  P.down('Space');
  P.up('Space');
  P.tick(4);
  shot('fly-4-prone');
  shot('fly-5-from-ahead', { at: [14, 5, 22], look: [0, -1, 0] });
  where('6 s');
  // At the other sites: straight on for two minutes
  if (E.world.key !== 'murren' || short) {
    for (let t = 20; t <= 120 && P.run('state') === 'flying'; t += 20) {
      P.tick(20);
      shot(`fly-6-after-${t}-s`);
      where(`${t + 6} s`);
    }
    return land();
  }
  // At Mürren: south along the wall, back north along it past the Staubbach, then out over the valley
  alongWall(4100, 110);
  shot('fly-6-south-along-the-wall');
  where('south along the wall');
  alongWall(3300, 110);
  shot('fly-7-north-along-the-wall');
  where('north, back at the launch');
  log.push(`sim speed ${P.run('simSpeed')}`);
  // Up the nearest thermal toward cloud base
  // (one that is still building, so it lasts, over ground that the glider can clear: the plateau behind the launch is as high as it flies)
  const below = thermals().filter(f => f.g0 < S.pos.y - 250),
    up = below.filter(f => f.young > 0.6 && f.w > 2.2)[0] || below[0];
  if (up) {
    log.push(
      `thermal at ${up.x.toFixed(0)}, ${up.z.toFixed(0)}: ${up.w.toFixed(1)} m/s, from ${up.g0.toFixed(0)} m to ${up.top.toFixed(0)} m, ${Math.hypot(up.x - S.pos.x, up.z - S.pos.z).toFixed(0)} m away`
    );
    circle(up, 120, 1e9);
    shot('fly-8-in-the-thermal');
    where('2 min in the thermal');
    for (let i = 0; i < 5 && S.pos.y < up.top - 150 && P.run('state') === 'flying'; i++) {
      circle(up, 120, up.top - 150);
      where(`${4 + 2 * i} min in the thermal, sim speed ${P.run('simSpeed')}`);
    }
    shot('fly-9-near-cloud-base');
  }
  return land();
  // The landing: the DEV screen's skip to final, then straight in with a flare
  function land() {
    level(8);
    where('level, before the skip to final');
    P.run('skipToFinal()');
    P.tick(0.5);
    shot('fly-10-final');
    where('on final');
    // (each second of it: where the nose points and the bank, beside the track over the ground, and the steady wind there)
    let ticks = 0;
    const deg = r => ((r * 180) / Math.PI + 360) % 360,
      end = FLYING.land(P, 2.2, () => {
        if (ticks++ % 60) return;
        const w = SW.wind.mean(S.pos.y, wind);
        where(
          `  final, ${(ticks / 60) | 0} s upright: nose ${deg(Math.atan2(_f.x, -_f.z)).toFixed(0)}, bank ${((Math.atan2(-_r.y, _u.y) * 180) / Math.PI).toFixed(0)}, ` +
            `wind ${w.speed.toFixed(1)} m/s toward ${deg(Math.atan2(w.x, -w.z)).toFixed(0)}`
        );
      });
    log.push('landing: ' + end);
    P.tick(2);
    shot('fly-11-landed');
    where('landed');
    return { shots, log };
  }
}

// In the page: how fast the air rises (m/s) on a section across the map at z, for each height in ys and each x in xs; and the ground there.
function air(z, xs, ys) {
  const p = new THREE.Vector3();
  return { ground: xs.map(x => E.groundAt(x, z)), rise: ys.map(y => xs.map(x => E.liftAt(p.set(x, y, z)))) };
}

async function main() {
  const words = process.argv.slice(2),
    option = (name, otherwise) => {
      const i = words.indexOf('--' + name);
      return i < 0 ? otherwise : words.splice(i, 2)[1];
    };
  const level = option('level', 'ultra'),
    site = option('site', 'murren'),
    sectionZ = +option('z', 3464),
    k = +option('k', 0),
    phone = words.includes('--phone') && !!words.splice(words.indexOf('--phone'), 1), // the phone's lighter build (index.html's profile)
    short = words.includes('--short') && !!words.splice(words.indexOf('--short'), 1), // fly: at Mürren too, straight on and land (no wall, no thermal)
    bare = words.includes('--bare') && !!words.splice(words.indexOf('--bare'), 1), // the ground without the rock faces' skin (worlds/jungfrau-rock.js)
    [width, height] = option('size', '1600x900').split('x').map(Number),
    [out, ...wanted] = words;
  if (!out) throw new Error('Say where the pictures go: node jungfrau.cjs <picture folder> [view ...]');
  fs.mkdirSync(out, { recursive: true });
  const names = wanted.length ? wanted : [...Object.keys(VIEWS), 'fly'],
    browser = await open({ root: path.join(__dirname, '../..'), width, height }),
    save = (name, picture) => {
      const data = Buffer.from(picture.split(',')[1], 'base64');
      fs.writeFileSync(path.join(out, name + '.jpg'), data);
      console.log(`${name}.jpg  ${Math.round(data.length / 1024)} KB`);
    };
  try {
    const t0 = Date.now(),
      page = await browser.load({
        seed: 1,
        saved: phone ? { profile: 'phone', world: site, windLevel: 2 } : { gfx: level, gfxUltra: 1, world: site, windLevel: 2 } // (gfxUltra: or ui/menus.js starts a saved High on Ultra)
      });
    console.log(`page loaded and ${site} built in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await page.evaluate(PAGE_SCRIPTS + '\n;1');
    console.log(
      'built: ' +
        (await page.evaluate(
          `(SW.PHONE ? 'phone build, ' : '') + (E.world ? E.world.key + ', ' + JSON.stringify(E.tiles.stats()) : 'no world yet')`
        ))
    );
    if (k) await page.call(splitAt, k);
    if (bare) await page.evaluate('SW.jungfrauRock.hide(true); 1');
    for (const name of names.filter(n => n !== 'fly' && n !== 'air')) {
      if (!VIEWS[name]) throw new Error(`No view "${name}": ${Object.keys(VIEWS).join(', ')}, fly`);
      const t = Date.now();
      const { picture, cost, rock } = await page.call(view, VIEWS[name], width, height);
      save(name, picture);
      console.log('  ' + cost + (rock ? '; rock faces: ' + rock : ''));
      console.log(`  ${((Date.now() - t) / 1000).toFixed(1)} s`);
    }
    if (names.includes('fly')) {
      const { shots, log } = await page.call(fly, width, height, short);
      for (const s of shots) save(site === 'murren' ? s.name : s.name.replace('fly', site), s.picture);
      console.log(log.join('\n'));
      // A flight that never left the menu, never flew or did not land is a failed run, said in so many words
      const failed = [
        [!log.some(l => /^standing at .*ready$/.test(l)), 'the flight did not start: the page was not standing ready on the launch'],
        [!log.some(l => /^launch \d+: flying/.test(l)), 'no launch flew'],
        [!log.some(l => /^landing: landed/.test(l)), 'the glider did not land']
      ].filter(f => f[0]);
      for (const f of failed) console.log('FAILED: ' + f[1]);
      if (failed.length) process.exitCode = 1;
    }
    if (names.includes('air')) {
      // The air across the Lauterbrunnen valley at the launch, west to east, every 100 m; ground heights on the last line
      if (!names.includes('fly')) await page.call(() => FLYING.freeFlight(P)); // (the world is built by then)
      const xs = Array.from({ length: 23 }, (_, i) => -5400 + 100 * i),
        ys = Array.from({ length: 16 }, (_, i) => 2400 - 100 * i),
        { ground, rise } = await page.call(air, sectionZ, xs, ys),
        row = (head, cells) => String(head).padStart(5) + cells.map(c => String(c).padStart(5)).join('');
      console.log(row('x', xs));
      rise.forEach((cells, i) =>
        console.log(
          row(
            ys[i],
            cells.map((c, j) => (ys[i] < ground[j] ? '#' : c.toFixed(1)))
          )
        )
      );
      console.log(
        row(
          'gnd',
          ground.map(g => g.toFixed(0))
        )
      );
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
