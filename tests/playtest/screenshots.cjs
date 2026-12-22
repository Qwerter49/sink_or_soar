/* Takes the pictures of the game that the README shows (docs/screenshots/), so they can be made again after the game's look changes.
   Each scene flies the real game to a moment worth showing and puts the camera there. Nothing is painted in or retouched: a picture is
   only drawn large and scaled down, which smooths the edges. In the shared-thermal and launch-swoop scenes the player is set down near
   the others and then flown with the keys, and the name tags and the course's turnpoint columns are hidden, as they cover the view.

   Run: xvfb-run -a node screenshots.cjs <game folder> <picture folder> [scene ...]   (set up: PLAYTEST.md; no scene = all of them)
   Then look at every picture before using it. The two thermal scenes save a few to choose from (thermal-lookout-1.jpg, -2 ...).
   Uses: playtest.cjs (runs the game), look.cjs (launch, menus and keys), @napi-rs/canvas (scaling).
   To add a scene: write a function in SCENES. It gets the game P (see playtest.cjs) and take(name, camera).
   Places are world metres: at Lookout the ramp is at x = 0, its red line at z = -90, the valley toward -z and the office toward -x. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { spawnSync } = require('child_process'),
  { createCanvas, loadImage } = require('@napi-rs/canvas'),
  { start } = require('./playtest.cjs'),
  { launch, steer, freeFlight } = require('./look.cjs');

const WIDTH = 1600, // the saved picture, px
  HEIGHT = 900,
  DRAW_SCALE = 1.6, // drawn this much larger, then scaled down: higher is smoother and slower
  QUALITY = 84; // JPEG quality: 84 keeps a picture around 200 to 300 KB
const FRAME = 1 / 60,
  WINGSPAN = 10; // metres, near enough for every glider here
const PARKED = 'S.pos.set(-900, 1150, -900)'; // where the player waits, high and out of the way, while the other pilots fly

/* ---------- The scenes ---------- */
// options: what start() in playtest.cjs takes. seed picks the day (weather and pilots), scheme the sail colours.
const SCENES = {
  // Off the ramp at Lookout, seen from the trees beside the office.
  'launch-lookout': {
    options: { seed: 3, saved: { glider: 'sport', windLevel: 1, scheme: 'ember' } },
    async play(P, take) {
      await freeFlight(P);
      launch(P);
      P.tick(4, 'S.pos.z < -96'); // 6 m past the red line
      const g = readJson(P, 'S.pos');
      take('launch-lookout', { at: [-34, 626, -97], look: [g.x + 2, g.y - 0.5, g.z + 1], fov: 34 });
    }
  },

  // A dive along the ridge and past the ramp, just as another pilot launches.
  'launch-swoop': {
    options: { seed: 5, saved: { glider: 'sport', windLevel: 1, scheme: 'ember' } },
    async play(P, take) {
      await competitionDay(P, 'Lookout');
      wait(P, 52); // the moment a pilot is about to run
      const line = -97; // z of the pass, 7 m out from the red line
      putPlayer(P, { at: [115, 662, line], pitch: -0.42, yaw: Math.PI / 2, speed: 22 });
      hideMarkers(P);
      flySwoop(P, line, -6);
      const g = readJson(P, 'S.pos');
      take('launch-swoop', { at: [-34, 627, -103], look: [g.x + 2, g.y + 1.6, g.z - 1], fov: 38 });
    }
  },

  // Several pilots circling in one thermal, at each site.
  'thermal-lookout': {
    options: { seed: 2, saved: { glider: 'sport', windLevel: 1, scheme: 'ember' } },
    play: (P, take) => sharedThermal(P, take, { site: 'Lookout', name: 'thermal-lookout', from: 85, minScore: 1.8, pictures: 3 })
  },
  'thermal-hensons': {
    options: { seed: 20, saved: { glider: 'sport', windLevel: 1, scheme: 'ember' } },
    play: (P, take) => sharedThermal(P, take, { site: 'Henson', name: 'thermal-hensons', from: 55, minScore: 1.9, pictures: 3 })
  },

  // What the pilot sees: along the brow at Lookout with the bar in hand.
  'helmet-cam': {
    options: { seed: 5, saved: { glider: 'sport', windLevel: 2, scheme: 'ember' } },
    async play(P, take) {
      await freeFlight(P);
      launch(P);
      goProne(P);
      putPlayer(P, { at: [250, 677, -150], pitch: -0.05, yaw: 1.35, speed: 13 });
      P.tick(3);
      P.hold('KeyC', 0.1);
      P.tick(0.5);
      P.hold('ArrowLeft', 0.7); // a gentle turn toward launch
      take('helmet-cam');
    }
  },

  // A wingover above the brow: dive for speed, then push out and roll.
  wingover: {
    options: { seed: 5, saved: { glider: 'sport', windLevel: 2, scheme: 'ember' } },
    async play(P, take) {
      await freeFlight(P);
      launch(P);
      goProne(P);
      putPlayer(P, { at: [200, 757, -210], pitch: -0.3, yaw: 1.35, speed: 18 });
      P.hold('ArrowDown', 2.5);
      P.down('ArrowUp');
      P.down('ArrowLeft');
      P.tick(2.4);
      take('wingover', { beside: true, at: [-15, 3, 13], look: [0, -0.3, 0], fov: 40 });
    }
  },

  // Upright on final over the landing field at Lookout, with the launch far above.
  'final-lookout': {
    options: { seed: 5, saved: { glider: 'falcon', windLevel: 2, scheme: 'ember' } },
    async play(P, take) {
      await freeFlight(P);
      launch(P);
      P.run('skipToFinal()'); // the DEV screen's jump to the final approach
      P.tick(0.5);
      P.tick(60, 'S.agl < 14');
      goUpright(P);
      P.tick(20, 'S.agl < 8');
      take('final-lookout', { beside: true, at: [-6, 0.2, 10], look: [0.6, 0.6, 0], fov: 46 });
    }
  }
};

/* Pilots sharing a thermal. The day runs until enough of them circle close together. Then the player joins in a real banked turn, and
   bestCamera() looks for the spot that shows the most gliders. Saves up to o.pictures moments, 9 s or more apart.
   o.from: start looking this long after launch (s). o.minScore: how good the view must be (see bestCamera). */
async function sharedThermal(P, take, o) {
  const CLOSE = 90, // pilots count as together within this many metres across ...
    CLOSE_UP = 60, // ... and this many up or down
    MIN_PILOTS = 3,
    GIVE_UP = 220; // s after launch: by then they have spread out along the course
  const random = ownRandom(o.name.length); // (the game's own random numbers stay untouched, so the day plays the same)
  await competitionDay(P, o.site);
  wait(P, o.from);
  for (let t = o.from, saved = 0; t < GIVE_UP && saved < o.pictures; t += 3) {
    wait(P, 3);
    const group = largestGroup(otherPilots(P), CLOSE, CLOSE_UP);
    if (group.length < MIN_PILOTS) continue;
    const mid = middle(group);
    if (!bestCamera(P, group, mid, 2500, random, o.minScore - 0.45)) continue; // a quick look first: no good view near
    putPlayer(P, { at: [mid.x + 30, mid.y + 4, mid.z], pitch: -0.05, roll: 0.5, yaw: 0, speed: 13 });
    circleLeft(P, 3);
    const cam = bestCamera(P, [...otherPilots(P), readJson(P, 'S.pos')], mid, 15000, random, o.minScore);
    if (!cam) continue;
    hideMarkers(P);
    take(`${o.name}-${++saved}`, cam);
    t += 9;
    wait(P, 6);
  }
}

/* Try many camera spots around a group of gliders and return the best as { at, look, fov }, or null when none scores minScore.
   The score: each glider that is big enough to see adds 0.25 plus twice its share of the picture's width. A glider cut by the edge,
   one that fills the picture and two that overlap take points off. The camera stays level or looks a little down, for the valley. */
function bestCamera(P, gliders, mid, tries, random, minScore) {
  const SEEN = 0.05, // smallest width that counts, as a share of the picture's (half) width
    cam = new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 0.3, 9999),
    v = new THREE.Vector3(),
    found = [];
  const between = (a, b) => a + (b - a) * random(),
    one = () => gliders[Math.floor(random() * gliders.length)];
  for (let i = 0; i < tries; i++) {
    const angle = between(0, 2 * Math.PI),
      away = between(20, 220),
      a = one(),
      b = one(),
      at = [mid.x + Math.cos(angle) * away, mid.y + between(-10, 40), mid.z + Math.sin(angle) * away],
      look = [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2];
    cam.fov = between(16, 46);
    cam.position.set(...at);
    cam.lookAt(...look);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const pitch = Math.asin(cam.getWorldDirection(v).y) * (180 / Math.PI);
    if (pitch > cam.fov * 0.2 || pitch < -18) continue;

    const viewWidth = Math.tan((cam.fov * Math.PI) / 360) * 2 * cam.aspect, // metres across the picture for each metre away
      seen = [];
    let score = 0,
      count = 0;
    for (const g of gliders) {
      const width = WINGSPAN / (v.set(g.x, g.y, g.z).distanceTo(cam.position) * viewWidth);
      v.project(cam); // now -1 to 1 across and up the picture
      if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
      if (Math.abs(v.x) > 0.97 - width || Math.abs(v.y) > 0.94 - width * 1.2) {
        score -= width * 4; // cut by the edge
        continue;
      }
      seen.push({ x: v.x, y: v.y, width });
      if (width > 0.3) score -= 2;
      if (width > SEEN) {
        count++;
        score += 0.25 + 2 * Math.min(width, 0.2);
      }
    }
    seen.forEach((p, k) => {
      for (const q of seen.slice(0, k)) if (Math.hypot(p.x - q.x, (p.y - q.y) / cam.aspect) < p.width + q.width) score -= 0.5;
    });
    if (count > 2 && score >= minScore) found.push({ score, at, look, fov: cam.fov });
  }
  found.sort((p, q) => q.score - p.score);
  return found.find(c => P.run(`E.groundAt(${c.at[0]}, ${c.at[2]})`) < c.at[1] - 15) || null; // (not among the trees)
}

/* ---------- Setting up a moment ---------- */
// Start day 1 of a competition and launch, so that the other pilots launch too and fly the task.
async function competitionDay(P, site) {
  P.tick(0.5);
  await P.click('COMPETITION');
  await P.click(site);
  await P.click('START');
  P.tick(2);
  launch(P);
  P.tick(1);
  goProne(P);
}
// Space swaps the hands between the base bar (prone) and the uprights (standing up to land).
const goProne = P => P.run('S.upright') && tapSpace(P),
  goUpright = P => !P.run('S.upright') && tapSpace(P);
function tapSpace(P) {
  P.down('Space');
  P.up('Space');
}
// Let the others fly for some seconds with the player parked out of the way.
function wait(P, seconds) {
  for (let s = 0; s < seconds; s++) {
    P.run(PARKED);
    P.tick(1);
  }
}
// Set the player down in the air, flying: at in world metres, pitch / roll / yaw in radians (yaw 0 = toward -z), speed in m/s.
function putPlayer(P, { at, pitch, yaw, roll = 0, speed }) {
  P.run(`{
    S.q.setFromEuler(new THREE.Euler(${pitch}, ${yaw}, ${roll}, 'YXZ'));
    S.pos.set(${at.join(', ')});
    S.vdir.set(0, 0, -1).applyQuaternion(S.q);
    S.heading.copy(S.vdir).setY(0).normalize();
    S.v = S.prevV = ${speed};
    snapCamera();
  }`);
}
const bankOf = P => P.run("new THREE.Euler().setFromQuaternion(S.q, 'YXZ').z"); // radians, left is positive
// The keys that bring the bank to a wanted angle and hold it there.
const rollKey = (P, want) => (bankOf(P) > want + 0.06 ? 'ArrowRight' : bankOf(P) < want - 0.06 ? 'ArrowLeft' : null);
function circleLeft(P, seconds) {
  for (let i = 0; i < seconds * 60; i++) {
    steer(P, null, rollKey(P, 0.58));
    P.tick(FRAME);
  }
  steer(P, null, null);
}
// Dive along the line z = line, level out beside the ramp and roll away toward the valley. Stops when the player passes x = untilX.
function flySwoop(P, line, untilX) {
  const PASS_HEIGHT = 621.5, // world metres, about the height of the ramp's lip
    clampTo = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  for (let i = 0; i < 60 * 9 && P.run('state') === 'flying'; i++) {
    const g = readJson(P, 'S.pos');
    if (g.x < untilX) break;
    const path = PASS_HEIGHT + Math.max(0, g.x - 22) * 0.4, // the height to be at here
      climb = clampTo((path - g.y) * 0.05 + (g.x > 30 ? -0.36 : 0), -0.6, 0.35), // the slope to fly (up is positive)
      slope = P.run('S.vdir.y'),
      bank = g.x < 16 ? -0.75 : clampTo((g.z - line) * 0.03, -0.2, 0.2);
    steer(P, slope > climb + 0.03 ? 'ArrowDown' : slope < climb - 0.03 ? 'ArrowUp' : null, rollKey(P, bank));
    P.tick(FRAME);
  }
  steer(P, null, null);
}
// Hide the other pilots' name tags and the course's turnpoint columns.
function hideMarkers(P) {
  P.run('SW.rivals.list.forEach(r => r.mesh.children.forEach(part => part.isSprite && (part.visible = false)))');
  P.run('Object.values(SW.xc.tasks).forEach(task => (task.group.visible = false))');
}

/* ---------- Small helpers ---------- */
const readJson = (P, code) => JSON.parse(P.run(`JSON.stringify(${code})`)); // a copy of something in the game
const otherPilots = P =>
  readJson(
    P,
    `SW.rivals.list.filter(r => r.mesh.visible && ['circle', 'glide', 'go', 'soar'].includes(r.mode))
      .map(r => ({ x: r.mesh.position.x, y: r.mesh.position.y, z: r.mesh.position.z }))`
  );
// The most pilots that are near one of them.
function largestGroup(pilots, across, up) {
  const near = a => pilots.filter(b => Math.hypot(a.x - b.x, a.z - b.z) < across && Math.abs(a.y - b.y) < up);
  return pilots.map(near).reduce((best, g) => (g.length > best.length ? g : best), []);
}
function middle(list) {
  const mean = k => list.reduce((sum, p) => sum + p[k], 0) / list.length;
  return { x: mean('x'), y: mean('y'), z: mean('z') };
}
// Repeatable random numbers from 0 to 1 (Park-Miller).
function ownRandom(seed) {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

/* ---------- Taking and saving a picture ---------- */
/* camera: nothing = what the player sees; { at, look, fov } in world metres; with beside: true, metres from the glider
   ([right, up, ahead], as in playtest.cjs). */
function takeInto(P, out, waiting) {
  return (name, camera) => {
    const view = !camera || camera.beside ? camera : worldView(camera);
    waiting.push(shrink(P.shot(name, view), path.join(out, name + '.jpg')));
    console.log('Took ' + name);
  };
}
// playtest.cjs places cameras relative to an object: give it one that stands still at the camera's own spot.
function worldView({ at, look, fov }) {
  const stand = { position: new THREE.Vector3(...at), quaternion: new THREE.Quaternion() };
  return { object: stand, at: [0, 0, 0], look: [look[0] - at[0], look[1] - at[1], at[2] - look[2]], fov };
}
async function shrink(from, to) {
  const big = await loadImage(fs.readFileSync(from)),
    canvas = createCanvas(WIDTH, HEIGHT),
    c = canvas.getContext('2d');
  c.imageSmoothingQuality = 'high';
  c.drawImage(big, 0, 0, WIDTH, HEIGHT);
  fs.writeFileSync(to, canvas.toBuffer('image/jpeg', QUALITY));
}

async function main() {
  const [root, out, ...names] = process.argv.slice(2);
  if (names.length !== 1) {
    // The page's scripts share Node's global scope, so each scene needs a run of its own.
    for (const name of names.length ? names : Object.keys(SCENES))
      spawnSync(process.execPath, [__filename, root, out, name], { stdio: 'inherit' });
    return;
  }
  const scene = SCENES[names[0]];
  if (!scene) throw new Error(`No scene "${names[0]}". Scenes: ${Object.keys(SCENES).join(', ')}`);
  const P = start({ root, out, width: WIDTH * DRAW_SCALE, height: HEIGHT * DRAW_SCALE, gfx: 'full', ...scene.options });
  if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
  const waiting = [];
  await scene.play(P, takeInto(P, out, waiting));
  await Promise.all(waiting);
}
main();
