/* Cloud detail: what the clouds look like round the camera. Four things, all for the eye only (no lift, no bumps, no shadows):
     - Cumulus close up: within NEAR metres the worlds' flat cumulus puffs give way to many small sunlit ones, with an uneven base and torn edges.
     - Wisps at cloud base: shreds that form, stretch and fade, some hanging under each cumulus and some in the clear air beside them.
     - Low cloud: tiny cumulus far below cloud base, shreds on the wooded slopes and thin fog in the valley's hollows. Only at a site that asks
       for it (world.lowCloud: Lookout), and more on some flights than on others.
     - The white-out: inside a cloud the view goes white with distance.
   Real cumulus always stand on working lift; what this file adds never does, and the other pilots and the birds do not see it.
   How it all fits together, what it costs and how to tune it: docs/CLOUDS.md. The drawing itself: src/render/cloud-puffs.js.

   Four versions, picked by the graphics level (see LEVELS):
     ultra   PC Ultra. The wisps and the low cloud. Its cumulus are volumetric already, close up and from inside (render/ultra/clouds.js), so the
             small puffs and the white-out would only draw them twice.
     max     PC Max. As ultra, and the tiny low cumulus are volumetric too (render/ultra/clouds-max.js draws what is put into its low).
     full    PC High. Everything above.
     light   phones and PC Low. A few plain wisps and tiny low cumulus; the big cumulus stay as the worlds draw them.
   Uses: util/util.js, render/cloud-puffs.js, render/cloud-shade.js, world/engine-world.js, render/gfx.js (all at load); sim/wind.js (in flight), THREE.
   Used by: render/gfx.js (frame(), once a frame just before drawing), dev/dev-screen.js.

   Nothing here draws from Math.random or from the thermals' random numbers. Every small cloud
   belongs to a square of the map and to a turn of that square's clock; hashing the two gives its place, size and shape. So clouds need no
   list that is kept up to date: any frame can work out what is there. */
(function () {
  'use strict';
  const E = SW.engine,
    { clamp, lerp, smooth, hash, vnoise, lin } = SW.util,
    { scene, camera } = E;

  /* ---------- Numbers to tune ----------
     Distances in m. chance: how likely a square of the map holds one (low cloud: on a flight with lots of it). */
  const LEVELS = {
    full: {
      fine: true,
      max: 3600, // the most puffs in one frame (the fullest views need about 2,650; past it the low clouds, added last, would go missing)
      near: [1700, 2400], // cumulus are drawn close-up under the first, as distant ones over the second
      base: { cell: 380, range: 2400, chance: 0.8, puffs: 4, len: [90, 380], top: 40, deep: 340 }, // len: m; from `top` m over cloud base to `deep` m lower
      under: { range: 2600, chance: 0.6, puffs: 3 }, // chance: of each of the two places for a shred under every big puff
      low: { cell: 750, range: 5600, chance: 0.5, puffs: 9 },
      slope: { cell: 260, range: 3600, chance: 1, puffs: 3 },
      fog: { cell: 420, range: 5200, chance: 1 },
      white: true
    },
    light: {
      fine: false,
      max: 160,
      near: null,
      base: { cell: 600, range: 1700, chance: 0.4, puffs: 2, len: [80, 340], top: 45, deep: 260 },
      under: null,
      low: { cell: 1000, range: 3600, chance: 0.3, puffs: 4 },
      slope: { cell: 380, range: 1900, chance: 0.8, puffs: 1 },
      fog: null,
      white: false
    }
  };
  LEVELS.ultra = { ...LEVELS.full, near: null, white: false };
  // solid: the scraps at cloud base and the tiny low cumulus are volumetric too, and torn cloud hangs under the cumulus anyway (render/ultra/clouds-max.js)
  LEVELS.max = { ...LEVELS.ultra, solid: true, under: null, base: { ...LEVELS.full.base, chance: 0.4, len: [120, 420] } };
  const KIDS = 7, // the most small puffs drawn for each big one of a cumulus
    ROLL = [40, 15], // m: how far the base of a cumulus rolls up and down, in waves of about 400 and 140 m
    LAYERS = 6.5, // about how many small puffs lie behind each other in the middle of a cumulus: more looks fuller and costs more
    WHITE = { fog: 0.017, color: new THREE.Color(0.83, 0.84, 0.86) }; // inside a cloud: how thick (about 90 m of sight) and its colour, as shown on screen
  // How much low cloud a flight gets, by wind level None .. Very strong: the chance of none and of some; the rest is lots. Wind mixes it away.
  const LOW_DAYS = [
    [0.15, 0.6],
    [0.15, 0.6],
    [0.3, 0.75],
    [0.55, 0.95],
    [0.85, 1]
  ];
  const LOW_K = { none: 0, some: 0.45, lots: 1 };
  // When the picture runs slow with a lot of cloud on screen, the full version thins itself out (see guard()).
  const SLOW = { ms: 36, seconds: 2.5, step: 0.6, least: 0.2 }; // 36 ms: 28 frames a second, as autoQuality in src/ui/menus.js

  /* ---------- State ---------- */
  const X = (SW.cloudDetail = {
    pick: { look: 'auto', low: 'auto' }, // the DEV screen's picks: look 'auto' | 'old' | 'light' | 'full'; low 'auto' | 'none' | 'some' | 'lots'
    salt: 1, // this flight's pattern: another number, another sky
    low: 'some', // this flight's low cloud
    detail: 1, // 1 = all of it; under 1 after the picture ran slow
    drawn: 0, // puffs in the last frame
    inside: 0 // how much cloud the camera was in then: 0 none, 1 well inside one
  });
  const cam = camera.position,
    wind = { x: 0, z: 0, speed: 0 };
  let layer = null, // the mesh of puffs (cloud-puffs.js) of the version now in use
    level = null, // its LEVELS entry
    lowBase = 600, // m above sea level: where this flight's low cumulus have their bases
    amount = 0; // this flight's low cloud, 0..1

  // Fixed random numbers 0..1 for square (i, j), its turn k and number q.
  const pick = (i, j, k, q) => hash(i * 131 + k * 977 + q * 7919 + X.salt, j * 173 + k * 379 + q * 104729 - X.salt * 3);
  const meanWind = y => (SW.wind && SW.wind.mean ? SW.wind.mean(y, wind) : wind);

  /* ---------- Each flight ---------- */
  function rollFlight() {
    X.salt = Date.now() % 1000003;
    const r = q => hash(X.salt, q * 57 + 5),
      days = LOW_DAYS[clamp((SW.wind ? SW.wind.level : 1) | 0, 0, 4)],
      a = r(1);
    X.low = a < days[0] ? 'none' : a < days[1] ? 'some' : 'lots';
  }
  X.roll = rollFlight; // (for the tests)
  SW.worldHooks = SW.worldHooks || [];
  SW.worldHooks.push((api, world) => {
    // (a world makes its newFlight anew every time it is built, so it is wrapped once each time)
    const siteFlight = world.newFlight;
    world.newFlight = () => {
      if (siteFlight) siteFlight();
      rollFlight();
    };
    grounds.clear();
    setLevel(wanted()); // (the textures are made here, behind the loading screen)
  });

  /* ---------- Cumulus close up ----------
     Each merged cumulus (E.puffSets) gets its small puffs worked out once, the first time it comes near: where they sit, how big they are and
     how much sun reaches them through the rest of the cloud. */
  const DROP = [0, 5, 3, 6, 1, 2, 4]; // which of the small puffs go first when the detail goes down: the highest numbers
  const shapes = new WeakMap(), // a cumulus's mesh -> { big, kids, n, sun: where the sun stood when its light was worked out }
    SUN_STEP = Math.cos((6 * Math.PI) / 180); // how far the sun may move (a Full day) before a cloud's light is worked out again
  const BIG = 5, // numbers per big puff: x, y, z, width, height (m, in the cloud's own frame)
    KID = 10; // per small one: x, y, z, width, height, tile, turn, streak, light, random number
  // How much cloud lies at a point of the cloud made of these big puffs: about 1 in the middle of one, more where several overlap.
  function thickness(big, x, y, z) {
    let sum = 0;
    for (let o = 0; o < big.length; o += BIG) {
      const w = big[o + 3] * 0.4,
        dx = (x - big[o]) / w;
      if (dx > 1 || dx < -1) continue;
      const dy = (y - big[o + 1]) / (big[o + 4] * 0.45),
        dz = (z - big[o + 2]) / w,
        d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 1) sum += 1 - d2;
    }
    return sum;
  }
  let lit = false; // a cloud got new light in this frame
  function cumulusShape(set) {
    let shape = shapes.get(set.mesh);
    if (shape && (lit || shape.sun.dot(E.SUN_DIR) > SUN_STEP)) return shape;
    if (shape) lit = true; // (one cloud a frame: it takes a few ms)
    const at = set.mesh.geometry.attributes,
      n = at.position.count / 4,
      big = new Float32Array(n * BIG),
      kids = [];
    for (let i = 0; i < n; i++) {
      big[i * BIG] = at.position.getX(i * 4);
      big[i * BIG + 1] = at.position.getY(i * 4);
      big[i * BIG + 2] = at.position.getZ(i * 4);
      big[i * BIG + 3] = 2 * Math.abs(at.corner.getX(i * 4));
      big[i * BIG + 4] = 2 * Math.abs(at.corner.getY(i * 4));
    }
    // The sun's direction in the cloud's own frame (cloud streets are turned along the wind).
    const m = set.mesh.matrixWorld.elements,
      s = Math.hypot(m[0], m[1], m[2]) || 1,
      S = E.SUN_DIR,
      sun = [0, 4, 8].map(c => (m[c] * S.x + m[c + 1] * S.y + m[c + 2] * S.z) / s);
    const bottom = -SW.CLOUD.up; // cloud base in the cloud's own frame (its middle is drawn `up` metres over base)
    const sunlight = (x, y, z) => {
      let inWay = 0;
      for (const far of [35, 90, 165, 260]) inWay += thickness(big, x + sun[0] * far, y + sun[1] * far, z + sun[2] * far);
      return (0.16 + 0.84 * Math.exp(-0.45 * inWay)) * lerp(0.5, 1, smooth(0, 170, y - bottom));
    };
    // The middle of the cloud and how far it reaches (m); a cloud street is many clouds in one, so there the nearest 400 m count.
    const ball = set.mesh.geometry.boundingSphere,
      street = ball.radius > 1500,
      reach = street ? 260 : ball.radius * 0.75;
    /* In the bigger clouds the big puffs lie on top of one another. Small ones for all of them would be drawn and never seen, so the more
       crowded the cloud, the smaller the share that is made. crowd: how many big puffs lie behind each other, on average, seen from the side. */
    let area = 0,
      top = -1e9,
      low = 1e9;
    for (let i = 0; i < n * BIG; i += BIG) {
      area += big[i + 3] * big[i + 4];
      top = Math.max(top, big[i + 1] + big[i + 4] / 2);
      low = Math.min(low, big[i + 1] - big[i + 4] / 2);
    }
    const crowd = street ? 2 : area / (1.7 * reach * (top - low)),
      keep = clamp((LAYERS / crowd - 0.78) / 2.1, 0.2, 1);
    const rnd = (i, q) => hash(i * 71 + n * 13 + 5, q * 37 + Math.round(big[i * BIG + 3] * 10));
    for (let i = 0; i < n; i++) {
      const [x, y, z, w, h] = big.subarray(i * BIG, i * BIG + BIG),
        cx = street ? x : ball.center.x,
        cz = street ? 0 : ball.center.z;
      for (let j = 0; j < KIDS; j++) {
        // (a puff left out keeps its place in the list, with no size)
        if (j && rnd(i, j + 120) > keep) {
          kids.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
          continue;
        }
        /* 0: the big puff's body. 1..3: a ring low down, all standing on the cloud's flat base. 4..6: smaller heads heaped on top. The heads
           grow higher over the middle of the cloud than over its edge. */
        const a = j * 2.09 + rnd(i, j) * 1.4,
          head = j > 3,
          size = w * (j ? (head ? 0.46 : 0.56) : 0.78) * (0.82 + 0.36 * rnd(i, j + 40)),
          out = j ? w * (head ? 0.2 : 0.36) * (0.7 + 0.5 * rnd(i, j + 60)) : 0,
          kx = x + out * Math.cos(a),
          kz = z + out * Math.sin(a),
          tall = 0.35 + 0.65 * smooth(1.05, 0.2, Math.hypot(kx - cx, kz - cz) / reach),
          ky = head ? Math.max(bottom + size * 0.4, y + tall * h * (0.1 + 0.36 * rnd(i, j + 20))) : bottom + size * (j ? 0.27 : 0.33);
        kids.push(kx, ky, kz, size, size * (head ? 0.86 : 0.74), (i + j) & 3, rnd(i, j + 60) * 6.28, 0, sunlight(kx, ky, kz), rnd(i, j + 80));
      }
      // a torn shred at the big puff's side, low down, where a cumulus frays
      const a = rnd(i, 101) * 6.28,
        len = w * (0.35 + 0.3 * rnd(i, 102)),
        sx = x + 0.5 * w * Math.cos(a),
        sy = bottom + lerp(-45, 70, rnd(i, 103)),
        sz = z + 0.5 * w * Math.sin(a);
      kids.push(sx, sy, sz, len, len * 0.36, 4 + (i & 3), a + 1.2, 1, 0.75 * sunlight(sx, sy + 40, sz), rnd(i, 104));
    }
    shape = { big, kids: new Float32Array(kids), n, sun: E.SUN_DIR.clone() };
    shapes.set(set.mesh, shape);
    return shape;
  }
  const shownAll = o => {
    for (; o; o = o.parent) if (!o.visible) return false;
    return true;
  };
  // Puts every cumulus near the camera in the layer. Returns how much cloud the camera is in, 0 .. about 1.
  const middle = new THREE.Vector3();
  function addCumulus() {
    const [full, none] = level.near,
      base = E.world.cloudBase;
    let inside = 0;
    lit = false;
    for (const set of E.puffSets) {
      const strength = set.mat.opacity,
        mesh = set.mesh;
      if (strength < 0.02 || !shownAll(mesh)) continue;
      mesh.updateWorldMatrix(true, false);
      const ball = mesh.geometry.boundingSphere,
        e = mesh.matrixWorld.elements;
      middle.copy(ball.center).applyMatrix4(mesh.matrixWorld);
      if (middle.distanceTo(cam) > none + ball.radius) continue;
      const { big, kids, n } = cumulusShape(set),
        scale = Math.hypot(e[0], e[1], e[2]),
        high = SW.day.on ? Math.hypot(e[4], e[5], e[6]) : scale, // (a Full day's evening clouds are flatter than they are wide)
        streakTurn = Math.atan2(e[2], e[0]), // how far the cloud is turned
        up = SW.CLOUD.up;
      for (let i = 0; i < n; i++) {
        const o = i * BIG,
          bx = e[0] * big[o] + e[8] * big[o + 2] + e[12],
          bz = e[2] * big[o] + e[10] * big[o + 2] + e[14],
          by = e[13] + high * big[o + 1],
          d = Math.hypot(bx - cam.x, by - cam.y, bz - cam.z);
        if (d > none) continue;
        const k = strength * smooth(none, full, d); // (the engine fades the distant picture of this puff the other way)
        const count = Math.ceil(KIDS * X.detail);
        for (let j = 0; j <= KIDS; j++) {
          if (j < KIDS && DROP[j] >= count) continue; // (the last one, j = KIDS, is the shred)
          const q = (i * (KIDS + 1) + j) * KID,
            x = kids[q],
            z = kids[q + 2],
            // The ring low down hides behind the body from far off, so it fades out with distance and the body grows a little instead.
            far = j > 0 && j < 4 ? smooth(1500, 900, d) : 1,
            wide = (j ? 1 : lerp(1.2, 1, smooth(1500, 900, d))) * (count < KIDS ? 1.15 : 1);
          if (!kids[q + 3]) continue;
          const px = e[0] * x + e[8] * z + e[12],
            pz = e[2] * x + e[10] * z + e[14],
            // The base is not flat: it rolls. The waves stand still in the air and the cloud drifts through them, so its underside keeps flowing.
            roll = scale * (ROLL[0] * vnoise(px / 400, pz / 400) + ROLL[1] * vnoise(px / 140, pz / 140)),
            under = base + roll * smooth(260, 40, up + kids[q + 1]), // (only the low puffs, not the heads)
            py = under + (up + kids[q + 1]) * high; // (a small cumulus keeps its base at cloud base)
          layer.put(
            px,
            py,
            pz,
            kids[q + 3] * scale * wide,
            kids[q + 4] * high * wide,
            kids[q + 5],
            kids[q + 6] + (kids[q + 7] ? streakTurn : 0),
            kids[q + 7],
            k * far * (kids[q + 7] ? 0.6 : 0.92),
            kids[q + 8],
            kids[q + 7] ? -1e4 : under,
            kids[q + 9],
            -1e4,
            0,
            0,
            0
          );
        }
        // Is the camera inside this big puff?
        const half = big[o + 3] * scale * 0.42,
          r = Math.hypot((cam.x - bx) / half, (cam.y - by) / (big[o + 4] * high * 0.5), (cam.z - bz) / half);
        if (r < 1) inside += k * smooth(1, 0.35, r);
      }
    }
    return inside * smooth(base - 20, base + 50, cam.y);
  }

  /* ---------- Small clouds, square by square ----------
     Calls fn(i, j, k, age, life) for every square of the map in range that holds a cloud now. age: s since its middle age (drift counts from
     there, so a cloud passes over its square); life: 0..1, how fully formed it is. turnS: s one cloud lasts. speed: m/s it
     drifts. which: tells the grids apart. */
  function squares({ cell, range, chance }, share, turnS, speed, which, fn) {
    const t = SW.wind ? SW.wind.t : 0,
      far = range + 0.65 * turnS * speed, // (a cloud can have drifted into range from a square outside it)
      i0 = Math.floor((cam.x - far) / cell),
      i1 = Math.floor((cam.x + far) / cell),
      j0 = Math.floor((cam.z - far) / cell),
      j1 = Math.floor((cam.z + far) / cell);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const T = turnS * (0.75 + 0.5 * pick(i, j, which, 1)),
          tt = t + 5000 + pick(i, j, which, 2) * T,
          k = Math.floor(tt / T) * 8 + which;
        if (pick(i, j, k, 3) > chance * share) continue;
        const a = tt / T - Math.floor(tt / T);
        fn(i, j, k, (a - 0.5) * T, smooth(0, 0.25, a) * smooth(1, 0.7, a));
      }
  }
  // 1 well inside the range, 0 at its end.
  const inRange = (x, z, range) => smooth(range, range * 0.75, Math.hypot(x - cam.x, z - cam.z));

  /* A shred of n puffs round (x, y, z): len m long, thick m high, lying along turn (rad). kind: 1 a torn wisp, 2 soft fog. q: its own hash
     numbers. ground: null or { h, gx, gz } under it. */
  function addShred(x, y, z, len, thick, turn, n, alpha, light, q, ground, haze, kind = 1) {
    const dx = Math.cos(turn),
      dz = Math.sin(turn);
    for (let p = 0; p < n; p++) {
      const along = n > 1 ? (p / (n - 1) - 0.5) * 0.75 * len : 0,
        aside = (q(20 + p) - 0.5) * len * 0.22,
        px = x + dx * along - dz * aside,
        pz = z + dz * along + dx * aside,
        size = n > 1 ? len * ((kind === 1 && level.fine ? 0.72 : 0.5) + 0.3 * q(30 + p)) : len; // (wisps overlap well, so that they read as one shred)
      layer.put(
        px,
        y + (q(40 + p) - 0.5) * thick * 0.9 + (ground ? ground.gx * (px - x) + ground.gz * (pz - z) : 0),
        pz,
        size,
        thick * (0.75 + 0.5 * q(50 + p)),
        (kind === 1 ? 4 : 0) + Math.floor(q(60 + p) * 4),
        turn + (q(70 + p) - 0.5) * 0.7,
        kind,
        alpha * (0.7 + 0.3 * q(80 + p)),
        kind === 2 ? light * E.air.low : light, // (fog lies on the ground and gets no more sun than that)
        -1e4,
        q(90 + p),
        ground ? ground.h + ground.gx * (px - x) + ground.gz * (pz - z) : -1e4,
        ground ? ground.gx : 0,
        ground ? ground.gz : 0,
        haze
      );
    }
  }

  /* ---------- Wisps at cloud base ---------- */
  function addBaseWisps() {
    const b = E.world.cloudBase,
      { range, puffs, len: long, top, deep } = level.base;
    if (!b || cam.y < b - 1500) return; // (too small to see from lower down)
    const V = meanWind(b),
      vx = V.x,
      vz = V.z,
      shear = Math.atan2(vz, vx); // shreds stretch along the wind
    // (in a Full day there are as many as there are clouds)
    squares(level.base, lerp(0.5, 1, X.detail) * SW.day.now.cover, 110, Math.hypot(vx, vz), 1, (i, j, k, age, life) => {
      const q = n => pick(i, j, k, n),
        x = (i + q(4)) * level.base.cell + vx * age,
        z = (j + q(5)) * level.base.cell + vz * age,
        near = inRange(x, z, range);
      if (near <= 0) return;
      const under = q(6) * q(6), // most of them close to base, a few well under it
        len = lerp(...long, q(7) * q(8)) * (0.8 + 0.4 * life);
      if (level.solid) return SW.ultra.clouds.scrap(x, z, len * 0.5, lerp(60, 130, q(9)), near * life * lerp(0.6, 0.95, q(12)));
      addShred(
        x,
        b + top - deep * under,
        z,
        len,
        len * lerp(0.26, 0.5, q(9)),
        shear + (q(10) - 0.5) * 1.3,
        q(11) < 0.3 ? 1 : puffs,
        near * life * lerp(0.6, 1, q(12)),
        lerp(0.72, 0.98, q(13)),
        q,
        null,
        0
      );
    });
  }

  /* Torn cloud under the cumulus: two places for a shred under every big puff of a cloud, each with a clock of its own. A shred forms, is drawn
     up toward the base while it stretches, and fades; it travels with its cloud. */
  function addUnderWisps() {
    const b = E.world.cloudBase;
    if (!b || !level.under || cam.y < b - 1500) return;
    const { range, chance, puffs } = level.under,
      t = SW.wind ? SW.wind.t : 0,
      V = meanWind(b),
      shear = Math.atan2(V.z, V.x),
      share = chance * lerp(0.4, 1, X.detail);
    for (const { mat, grp, mesh, at } of E.puffSets) {
      const strength = mat.opacity;
      if (strength < 0.15 || !shownAll(grp)) continue;
      const e = grp.matrixWorld.elements,
        scale = Math.hypot(e[0], e[1], e[2]),
        ball = mesh.geometry.boundingSphere;
      if (Math.hypot(e[12] - cam.x, e[14] - cam.z) > range + (ball ? ball.center.length() + ball.radius : 3000) * scale) continue;
      for (let i = 0; i < at.length; i += 4) {
        const bx = e[0] * at[i] + e[8] * at[i + 2] + e[12],
          bz = e[2] * at[i] + e[10] * at[i + 2] + e[14],
          near = inRange(bx, bz, range);
        if (near <= 0) continue;
        for (let c = 0; c < 2; c++) {
          const T = 100 + 70 * pick(mesh.id, i + c, 5, 1), // s: how long a shred lasts
            tt = (t + 5000) / T + pick(mesh.id, i + c, 5, 2),
            k = Math.floor(tt) * 8 + 5,
            a = tt - Math.floor(tt),
            q = n => pick(mesh.id, i + c, k, n);
          if (q(3) > share) continue;
          const life = smooth(0, 0.3, a) * smooth(1, 0.65, a),
            r = at[i + 3] * scale,
            out = r * 0.95 * Math.sqrt(q(4)),
            way = q(5) * 6.28,
            low = q(6) * q(6), // most of them just under the base, a few well below it
            len = lerp(110, 330, q(7) * q(8)) * (0.75 + 0.5 * a);
          addShred(
            bx + out * Math.cos(way),
            b - lerp(5, 230, low) + 50 * (a - 0.5),
            bz + out * Math.sin(way),
            len,
            len * lerp(0.32, 0.62, q(9)),
            shear + (q(10) - 0.5) * 1.6,
            puffs,
            near * life * strength * lerp(0.55, 0.95, q(12)),
            lerp(0.5, 0.8, q(13)) + 0.15 * low,
            q,
            null,
            0
          );
        }
      }
    }
  }

  /* ---------- Low cloud ---------- */
  // The ground under a square's cloud: { x, z, h: height (m), gx, gz: slope, slope: how steep, woods 0..1 }, kept while its turn lasts.
  const grounds = new Map();
  function groundAt(key, x, z) {
    let g = grounds.get(key);
    if (g) return g;
    if (grounds.size > 1500) grounds.clear();
    const H = E.sampleH,
      e = 45, // m: half the span the slope is measured over
      w = E.world;
    g = { x, z, h: H(x, z), gx: (H(x + e, z) - H(x - e, z)) / (2 * e), gz: (H(x, z + e) - H(x, z - e)) / (2 * e), slope: 0, woods: w.canopy ? w.canopy(x, z) : 0 };
    g.slope = Math.hypot(g.gx, g.gz);
    grounds.set(key, g);
    return g;
  }
  // 0 over the launch, the air just in front of it and the landing field, 1 well away from them: low cloud never hides where you fly from and to.
  function clearOf(x, z) {
    // (the morning fog of a Full day does come close: it may pass right in front of the cliff)
    if (SW.day.on) return smooth(60, 160, Math.hypot(x - E.world.start.x, z - E.world.start.z));
    const { start, lz } = E.world,
      out = 350; // m in front of launch
    let k = 1;
    if (start) k = smooth(420, 800, Math.hypot(x - start.x - start.dx * out, z - start.z - start.dz * out));
    if (lz) k *= smooth(420, 900, Math.hypot(x - lz.x, z - lz.z));
    return k;
  }
  function addLowCloud() {
    const site = E.world.lowCloud;
    if (!site || (amount <= 0 && !SW.day.on)) return;
    // Tiny cumulus: a few round puffs on a flat base. They all share the flight's low base, as real ones do, a little higher or lower.
    const V = meanWind(lowBase),
      vx = V.x,
      vz = V.z;
    const thin = amount * lerp(0.5, 1, X.detail),
      solid = level.solid ? SW.ultra.clouds.low : null;
    // (none in a Full day, whose clouds follow the hour: src/sim/day.js)
    squares(level.low, SW.day.on ? 0 : thin, 260, 0.6 * Math.hypot(vx, vz), 2, (i, j, k, age, life) => {
      const q = n => pick(i, j, k, n),
        x0 = (i + q(4)) * level.low.cell,
        z0 = (j + q(5)) * level.low.cell,
        x = x0 + vx * age * 0.6,
        z = z0 + vz * age * 0.6,
        near = inRange(x, z, level.low.range) * clearOf(x, z);
      if (near <= 0) return;
      const g = groundAt(`c${i},${j},${k}`, x0, z0),
        base = lowBase + (q(6) - 0.5) * 110;
      if (g.h > base - 55) return; // (it would sit on the ground)
      const wide = lerp(110, 330, q(7) * q(8)) * (0.6 + 0.4 * life),
        n = Math.max(2, Math.round(level.low.puffs * (0.6 + 0.4 * q(9))));
      for (let p = 0; p < n; p++) {
        const a = p * 2.4 + q(20) * 6,
          out = wide * 0.42 * Math.sqrt(p / n),
          size = wide * lerp(0.62, 0.36, p / n) * (0.8 + 0.4 * q(30 + p)),
          heap = n > 4 ? 0.3 : 0.1, // (few puffs lie side by side; many can stand on one another)
          rise = size * 0.24 + wide * heap * q(40 + p) * (1 - p / n);
        if (solid) {
          solid.put(x + out * Math.cos(a), z + out * Math.sin(a) * 0.8, size * 0.62, size * lerp(0.45, 0.95, q(40 + p)) * lerp(1.0, 0.45, p / n), near * life);
          continue;
        }
        layer.put(
          x + out * Math.cos(a),
          base + rise,
          z + out * Math.sin(a) * 0.8,
          size,
          size * (n > 4 ? 0.8 : 0.62),
          p & 3,
          q(50 + p) * 6.28,
          0,
          near * life * 0.9,
          lerp(0.45, 1, smooth(0, wide * 0.4, rise)),
          base,
          q(60 + p),
          -1e4,
          0,
          0,
          1
        );
      }
      if (!solid) addShred(x + wide * 0.4, base - 8, z, wide * 0.9, wide * 0.24, q(12) * 6.28, 1, near * life * 0.5, 0.7, q, null, 1);
    });
    /* Fog and shreds come in banks a kilometre or two long with clear air between them, not evenly spread: bank() is 0 between the banks and
       1 inside one. The more low cloud the flight has, the wider the banks.
       In a Full day the clock says where the shreds hang and how many there are, and render/valley-fog.js draws the fog in the valley (byHour). */
    const byHour = SW.day.on,
      drift = X.salt % 977,
      bank = (x, z) => smooth(0.38, 0.62, 0.5 + 0.5 * vnoise(x / 1500 + drift, z / 800 - drift) + 0.3 * (amount - 0.75));
    // Shreds on the wooded slopes: damp air off the trees, lying along the hillside just over the treetops.
    squares(level.slope, lerp(0.5, 1, X.detail), 300, 0, 3, (i, j, k, age, life) => {
      const q = n => pick(i, j, k, n),
        lucky = byHour ? 1.6 : bank((i + 0.5) * level.slope.cell, (j + 0.5) * level.slope.cell);
      if (q(9) * 1.6 > lucky) return;
      const g = groundAt(`s${i},${j},${k}`, (i + q(4)) * level.slope.cell, (j + q(5)) * level.slope.cell);
      if (g.slope < site.slope || g.woods < 0.3) return;
      const hangs = byHour ? smooth(0.85 * q(10), 0.85 * q(10) + 0.15, SW.valleyFog.shred(g.x, g.z, g.h)) : 1,
        near = hangs && hangs * inRange(g.x, g.z, level.slope.range) * clearOf(g.x, g.z);
      if (near <= 0) return;
      const len = lerp(200, 480, q(6)),
        across = Math.atan2(g.gx, -g.gz), // level along the hillside
        rise = g.h + 30 + 20 * q(7) + 0.05 * (age + 150),
        show = near * life * lerp(0.6, 0.95, q(8));
      if (byHour) {
        // (longer and flatter: what is left of a sheet of fog, not damp air rising)
        addShred(g.x, rise - 8, g.z, len * 1.5, len * 0.2, across, level.slope.puffs + 2, 0.6 * show, 1.3, q, g, 1, 2);
        addShred(g.x + len * 0.3 * Math.cos(across), rise + 12, g.z + len * 0.3 * Math.sin(across), len * 0.8, len * 0.12, across, 2, 0.45 * show, 1.25, q, g, 1);
        return;
      }
      addShred(g.x, rise, g.z, len, len * 0.27, across, level.slope.puffs, 0.8 * show, 0.8, q, g, 1, 2);
      addShred(g.x, rise + len * 0.12, g.z, len * 0.8, len * 0.3, across, 1, show, 0.9, q, g, 1);
    });
    // Thin fog on the valley floor.
    if (level.fog && !byHour)
      squares(level.fog, X.detail, 900, 0, 4, (i, j, k, age, life) => {
        const q = n => pick(i, j, k, n),
          thick = bank((i + 0.5) * level.fog.cell, (j + 0.5) * level.fog.cell);
        if (thick < 0.05) return;
        const g = groundAt(`f${i},${j},${k}`, (i + q(4)) * level.fog.cell, (j + q(5)) * level.fog.cell);
        if (g.h > site.fogUnder || g.slope > 0.09) return;
        const near = inRange(g.x, g.z, level.fog.range) * clearOf(g.x, g.z);
        // (turn: along the valley, give or take)
        if (near > 0)
          addShred(g.x, g.h + 24, g.z, lerp(520, 900, q(6)), lerp(60, 105, q(7)), site.valley + (q(8) - 0.5) * 0.8, 3, near * life * thick * 0.62, 0.88, q, g, 1, 2);
      });
  }

  /* ---------- The white-out ----------
     Inside a cloud the haze of the world thickens and turns white, so the ground and other gliders fade with distance; a white sheet behind
     everything covers the sky, which has no haze of its own. white: 0..1, eased over about half a second. */
  let white = 0;
  const haze = new THREE.Color(),
    inCloud = new THREE.Color(); // the colour in there now
  const sheet = (() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); // one triangle over the whole screen
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: inCloud }, uK: { value: 0 } },
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.99999, 1.0); }', // (at the far end, so everything solid covers it)
        fragmentShader: 'uniform vec3 uColor; uniform float uK;\nvoid main() { gl_FragColor = vec4(uColor, uK); }',
        transparent: true,
        depthWrite: false
      })
    );
    m.frustumCulled = false;
    m.visible = false;
    m.name = 'white-out';
    m.renderOrder = -0.4; // (after the distant clouds, -0.5 in engine-world.js, and before everything else that is see-through)
    scene.add(m);
    return m;
  })();
  const shadeK = SW.cloudShade.uniforms.uCSk.value;
  function showWhite(inside, dt) {
    const want = 1 - Math.exp(-1.6 * inside);
    white += (want - white) * Math.min(1, dt * 4);
    if (white < 0.003) white = 0;
    scene.fog.density = lerp(E.air.fog, WHITE.fog, white * white);
    inCloud.copy(WHITE.color).multiply(E.air.cloudLit); // (white at midday, golden in the evening)
    scene.fog.color.copy(haze).lerp(inCloud, white);
    sheet.visible = white > 0;
    sheet.material.uniforms.uK.value = white;
    SW.cloudShade.uniforms.uCSk.value = shadeK * E.air.shadows * (1 - white); // (the clouds' shadows on the ground are drawn over the haze: they go too)
  }

  /* ---------- Each frame ---------- */
  function setLevel(want) {
    const next = LEVELS[want] || null;
    if (next === level) return;
    if (layer) {
      scene.remove(layer.mesh);
      layer.dispose();
      layer = null;
    }
    level = next;
    if (level) {
      layer = SW.cloudPuffs.make(level.max, level.fine);
      scene.add(layer.mesh);
    }
  }
  /* A slow computer thins the clouds out instead of dropping frames: after SLOW.seconds under 28 frames a second with a lot of cloud drawn,
     the detail goes down a step, and stays there for the rest of the visit. */
  let slowFor = 0,
    lastReal = 0;
  function guard() {
    const now = performance.now(),
      ms = now - lastReal;
    lastReal = now;
    if (ms > 400 || ms <= 0 || X.pick.look !== 'auto') return; // (a pause, or a level picked on the DEV screen)
    slowFor = ms > SLOW.ms && X.drawn > 150 ? slowFor + ms / 1000 : Math.max(0, slowFor - ms / 500);
    if (slowFor < SLOW.seconds) return;
    slowFor = 0;
    if (X.detail > SLOW.least) X.detail = Math.max(SLOW.least, X.detail * SLOW.step);
  }
  // The version for this graphics level, or the one picked on the DEV screen.
  const wanted = () => {
    const look = X.pick.look !== 'auto' ? X.pick.look : SW.gfx.quality === 'high' ? 'full' : 'light';
    return look === 'full' && SW.ultra && SW.ultra.on ? (SW.ultra.max ? 'max' : 'ultra') : look;
  };
  let clock = 0;
  X.frame = () => {
    const w = E.world,
      off = !w || !w.cloudBase || !scene.fog.density; // (the flight analysis switches the haze off: it shows the plain sky)
    setLevel(wanted());
    if (SW.ultra && SW.ultra.max) SW.ultra.clouds.startSmall(lowBase); // (also on a flight or a DEV screen level without any, or the last ones would stay)
    E.puffNear.value.set(...(!off && level && level.near ? level.near : [-2, -1]));
    if (layer) layer.mesh.visible = false;
    sheet.visible = false;
    if (off) return;
    haze.copy(E.air.haze);
    const t = SW.wind ? SW.wind.t : 0,
      dt = clamp(t - clock, 0, 0.5);
    clock = t;
    if (!level || !level.white) showWhite(0, 10); // (no white-out: the world's own haze)
    if (!level) {
      X.drawn = 0;
      return;
    }
    const low = X.pick.low === 'auto' ? X.low : X.pick.low;
    amount = LOW_K[low];
    if (w.lowCloud) lowBase = lerp(w.lowCloud.base[0], w.lowCloud.base[1], hash(X.salt, 91));
    if (level.solid) SW.ultra.clouds.low.base = lowBase;
    if (level.fine) guard();
    layer.start();
    const inside = (X.inside = level.near ? addCumulus() : 0);
    addBaseWisps();
    addUnderWisps();
    addLowCloud();
    X.drawn = layer.count();
    layer.finish(camera, t, E.SUN_DIR, haze, E.air.fog);
    if (level.white) showWhite(inside, dt);
  };
  X.layer = () => layer; // (for the tests)
})();
