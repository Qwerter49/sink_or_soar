/* The moments in the pictures of the game that the README and the menu show. Runs inside the game page (screenshots.cjs puts it there), so it
   can use the page's THREE and the player P (browser.cjs), and the launch and the keys of look.cjs (FLYING).
   Each scene flies the real game to a moment worth showing and puts the camera there. Nothing is painted in or retouched: a picture is only
   drawn large and scaled down, which smooths the edges. In some scenes the player is set down in the air and then flown with the keys, and the
   name tags, the course's turnpoint columns and the thin speed lines are hidden, as they cover the view.
   To add a scene: write one in SCENES. play gets the game P and take(name, camera, { width, height, quality }). camera: nothing = what the
   player sees; { at, look, fov } in world metres; with beside: true, metres from the glider ([right, up, ahead]).
   Places are world metres: at Lookout the ramp is at x = 0, its red line at z = -90, the valley toward -z and the office toward -x.
   Uses: P (browser.cjs), FLYING (look.cjs), THREE. Used by: screenshots.cjs. */
'use strict';
window.SCENES = (() => {
  const { launch, steer, freeFlight } = FLYING;
  const WIDTH = 1600, // of the usual picture, px
    HEIGHT = 900,
    QUALITY = 0.84; // JPEG quality: keeps a picture around 300 to 400 KB
  const FRAME = 1 / 60,
    WINGSPAN = 10; // metres, near enough for every glider here
  const PARKED = 'S.pos.set(-900, 1150, -900)'; // where the player waits, high and out of the way, while the other pilots fly

  /* ---------- The scenes ---------- */
  // options: what load() in browser.cjs takes. seed picks the day (weather and pilots), scheme the sail colours.
  const SCENES = {
    // The set-up area at Lookout as you stand there while the day goes by: the pictures behind the game's menu.
    menu: {
      options: { seed: 3, saved: { glider: 'sport', windLevel: 2, dayKind: 'full', dayFog: 'light', scheme: 'ember' } },
      async play(P, take) {
        P.tick(0.5);
        for (const button of ['CUSTOM FLIGHT', 'NEXT', 'NEXT', 'DAILY FLYING', 'NEXT', 'START DAY']) await P.click(button);
        P.run('SW.day.start(8.4)'); // the sun on the ridge, the fog still in the valley
        P.tick(2);
        if (P.run('state') !== 'setup') throw new Error('Not at the set-up area: ' + P.run('state'));
        take('menu-large', undefined, { width: 1920, height: 1080, quality: 0.8 });
        take('menu-wide', undefined, { width: 1280, height: 720, quality: 0.7 });
        take('menu-tall', undefined, { width: 720, height: 1280, quality: 0.7 });
      }
    },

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
        waitForLaunch(P, 2.8, () => P.run(`(${inSun})(0, 620, -95)`)); // the dive takes about this long
        const line = -101; // z of the pass, 11 m out from the red line
        putPlayer(P, { at: [115, 662, line], pitch: -0.42, yaw: Math.PI / 2, speed: 22 });
        hideMarkers(P);
        flySwoop(P, line, -6);
        const g = readJson(P, 'S.pos');
        take('launch-swoop', { at: [-34, 627, -103], look: [g.x + 2, g.y + 1.6, g.z + 2], fov: 38 });
      }
    },

    // Several pilots circling in one thermal, at each site.
    'thermal-lookout': {
      options: { seed: 9, saved: { glider: 'sport', windLevel: 1, scheme: 'ember' } },
      play: (P, take) => sharedThermal(P, take, { site: 'Lookout', name: 'thermal-lookout', from: 145, minScore: 1.6, pictures: 3 })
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

    // The same beside a big cumulus, a little over cloud base, on the side the sun shines on.
    'wingover-cloud': {
      options: { seed: 11, saved: { glider: 'rx', windLevel: 1, scheme: 'ember' } },
      async play(P, take) {
        await freeFlight(P);
        launch(P);
        goProne(P);
        P.run(PARKED);
        P.tick(2);
        const c = readJson(P, `(${bigCloud})()`),
          along = Math.atan2(-c.sun[1], c.sun[0]), // flying past the cloud: its sunny side on the left
          out = c.r + 70,
          ahead = [-Math.sin(along), -Math.cos(along)],
          from = [c.x + c.sun[0] * out - ahead[0] * 95, c.base + 330, c.z + c.sun[1] * out - ahead[1] * 95];
        putPlayer(P, { at: from, pitch: -0.3, yaw: along, speed: 20 });
        P.hold('ArrowDown', 2.5);
        P.down('ArrowUp');
        P.down('ArrowLeft');
        P.tick(2.2);
        const g = readJson(P, 'S.pos');
        const at = [g.x + c.sun[0] * 15 - ahead[0] * 6, g.y + 1.5, g.z + c.sun[1] * 15 - ahead[1] * 6],
          // aim: metres back along the glider's way (left in the picture) and above it that the middle of the picture shows
          aim = (left, up) => [g.x - ahead[0] * left, g.y + up, g.z - ahead[1] * left];
        take('wingover-cloud', { at, look: aim(0, 1.2), fov: 48 });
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

  // In the game: is this place in the sun, past the shadows of the cumulus?
  function inSun(x, y, z) {
    const k = (E.world.cloudBase + 60 - y) / Math.max(0.15, E.SUN_DIR.y),
      sx = x + E.SUN_DIR.x * k,
      sz = z + E.SUN_DIR.z * k,
      p = new THREE.Vector3();
    return !E.puffSets.some(q => {
      if (!q.grp.visible || !q.grp.parent || q.mat.opacity < 0.1) return false;
      for (let i = 0; i < q.at.length; i += 4) {
        p.set(q.at[i], q.at[i + 1], q.at[i + 2]).applyMatrix4(q.grp.matrixWorld);
        if (Math.hypot(p.x - sx, p.z - sz) < q.at[i + 3] * 1.05) return true;
      }
      return false;
    });
  }
  // In the game: the biggest cumulus near launch, { x, z, r (how far it reaches, m), base (m), sun: the way to the sun over the ground }.
  function bigCloud() {
    const s = E.world.start,
      flat = Math.hypot(E.SUN_DIR.x, E.SUN_DIR.z);
    const list = E.puffSets
      .filter(q => q.grp.visible && q.grp.parent && q.mat.opacity > 0.8 && q.mesh.geometry.boundingSphere.radius < 1500)
      .map(q => {
        const b = q.mesh.geometry.boundingSphere,
          c = b.center.clone().applyMatrix4(q.mesh.matrixWorld);
        return { x: c.x, z: c.z, r: b.radius };
      })
      .filter(c => Math.hypot(c.x - s.x, c.z - s.z) < 7000 && Math.hypot(c.x, c.z) > 60);
    const c = list.sort((p, q) => q.r - p.r)[0];
    return { ...c, base: E.world.cloudBase, sun: [E.SUN_DIR.x / flat, E.SUN_DIR.z / flat] };
  }

  /* ---------- Setting up a moment ---------- */
  /* Let the day run until another pilot will leave the ramp in `lead` seconds, at a moment good() likes. The first pilot shows how long the
     run down the ramp takes. */
  function waitForLaunch(P, lead, good = () => true) {
    const now = () => P.run('rivalT'),
      running = () => P.run("SW.rivals.list.some(r => r.mode === 'run')"),
      until = done => {
        for (let i = 0; i < 4000; i++) {
          if (done()) return;
          P.run(PARKED);
          P.tick(0.05);
        }
        throw new Error('No launch was good enough: try another --seed');
      };
    until(running);
    let from = now();
    until(() => !running());
    const takes = now() - from;
    if (takes < lead) throw new Error(`The run takes only ${takes.toFixed(1)} s`);
    for (;;) {
      until(running);
      from = now();
      until(() => now() - from >= takes - lead);
      if (good()) return;
      until(() => !running());
    }
  }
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
        bank = g.x < 16 ? -0.75 : clampTo((line - g.z) * 0.05 - P.run('S.vel.z') * 0.06, -0.45, 0.45); // (left, toward the hill, is positive)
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

  /* ---------- Taking a picture ---------- */
  // A camera in world metres, as P.shot() wants it: beside an object that stands still at the camera's own spot.
  function worldView({ at, look, fov }) {
    const stand = { position: new THREE.Vector3(...at), quaternion: new THREE.Quaternion() };
    return { object: stand, at: [0, 0, 0], look: [look[0] - at[0], look[1] - at[1], at[2] - look[2]], fov };
  }
  // Plays one scene; returns [{ name, picture (a data: address) }].
  async function play(name) {
    const pictures = [];
    function take(name, camera, { width = WIDTH, height = HEIGHT, quality = QUALITY } = {}) {
      P.run('streaks.visible = false');
      const view = !camera || camera.beside ? camera : worldView(camera);
      pictures.push({ name, picture: P.shot({ view, width, height, quality }) });
    }
    if (!SW.ultra || !SW.ultra.on) throw new Error('Ultra graphics are not on');
    await SCENES[name].play(P, take);
    return pictures;
  }
  return { names: Object.keys(SCENES), options: name => SCENES[name].options, play };
})();
