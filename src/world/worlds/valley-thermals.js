/* Thermals north of Lookout: the air beyond the site's own valley, along Lookout Mountain to Covenant College and Point Park, over Sand
   Mountain, Raccoon Mountain and the Tennessee River gorge, up to Henson's Gap. Lookout's own lift (lookout.js) stops about 5 km north of
   launch; this file adds a field of cycling thermals, each with its cumulus and its shadow, where the long courses fly (Point Park).
   Only where Lookout has no thermals of its own, so the rest of the site flies as before.

   How it works: roll() places up to N thermals along two lines of places (lines): first a cloud street, a strong thermal every 650-850 m,
   then scattered ones round it, more over fields and towns than over woods and none over water. Each lives a cycle of T seconds (cyc) and
   leans with the wind (lean). A new flight rolls a new field.
   To change it: N (how many), the strengths S in roll() (m/s of rising air), TOP (how high they reach), RO_K (strength by wind level).
   It has its own random numbers (rnd): asking for one more or fewer moves every thermal after it, but nothing else in the game.
   Everything is in Lookout's frame: origin 34.89604 N -85.44618 W, x = metres along compass 30, z = metres along compass 120.
   Uses: util/util.js, world/cloud-air.js, world/worlds/joined.js, world/worlds/region-data.js, world/worlds/site-air.js, world/engine-world.js,
     sim/wind.js, render/cloud-shade.js, world/worlds/lookout.js, THREE (three.js r128, loaded from index.html).
   Used by: world/engine-world.js (SW.worldHooks), modes/rivals.js and world/birds.js (through Lookout's rivalThermals).
*/
(function () {
  'use strict';
  const L = SW.worlds.lookout,
    J = SW.joined,
    RG = SW.regionData;
  if (!L || !J || !RG) return;
  const { smooth, clamp } = SW.util;

  /* ---------- Where: land cover and the lines the thermals follow ---------- */
  const lcB = RG.lc;
  // Land cover of the region (150 m cells): 0 forest, 1 open, 2 built, 3 water
  const cover = (x, z) => {
    const ia = Math.round((x - RG.a0) / RG.step),
      ic = Math.round((z - RG.c0) / RG.step);
    if (ia < 0 || ic < 0 || ia >= RG.na || ic >= RG.nc) return 0;
    const k = ic * RG.na + ia;
    return (lcB[k >> 2] >> ((k & 3) * 2)) & 3;
  };
  const COVER_K = [0.9, 1.05, 1.12, 0], // how strong a thermal is over each kind of land
    X_COMPASS = 30, // the compass direction of +x, degrees
    POINT_X = 16000; // m: where Lookout Mountain ends, at Point Park

  const LL = (lat, lon) => {
    // latitude and longitude to this frame
    const n = (lat - 34.89604) * 111132,
      e = (lon + 85.44618) * 111320 * Math.cos((34.89604 * Math.PI) / 180);
    return { x: n * 0.8660254 + e * 0.5, z: -n * 0.5 + e * 0.8660254 };
  };
  const WALDEN = LL(35.235, -85.345), // Walden Ridge
    FAIRMOUNT = LL(35.176143, -85.33319), // a town on the ridge
    SIGNAL = LL(35.1226, -85.3439), // Signal Mountain
    RACCOON = LL(35.03, -85.412), // Raccoon Mountain
    RESERVOIR = { x: 16814, z: -4713 }, // the water on Raccoon Mountain's plateau
    q = { x: 0, z: 0 },
    HENSONS = J.H2L(0, -40, { x: 0, z: 0 });
  // A turnpoint of one of Lookout's courses, or the given place when the course has none by that name.
  const turnpoint = (key, name, other) => {
    const t = L.xcTasks && L.xcTasks[key],
      p = t && t.tps.find(p => p.name === name);
    return p ? { x: p.x, z: p.z } : other;
  };
  const along = (a, b, f) => ({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f });
  // Henson's Gap down Walden Ridge, over the gorge and Raccoon Mountain to Covenant College and launch; and launch over Sand Mountain to the gorge.
  function lines() {
    const covenant = turnpoint('xcp', 'COVENANT COLLEGE', { x: 6543, z: -330 }),
      sand = turnpoint('xcs', 'SAND MTN NORTH', { x: 2600, z: -3700 }),
      northBrow = turnpoint('xs2', 'NORTH BROW', { x: 3400, z: -250 }),
      launch = { x: 0, z: -400 },
      gorge = along(SIGNAL, RACCOON, 3000 / Math.hypot(RACCOON.x - SIGNAL.x, RACCOON.z - SIGNAL.z));
    return [
      [
        HENSONS,
        along(HENSONS, WALDEN, 1 / 3),
        along(HENSONS, WALDEN, 2 / 3),
        WALDEN,
        FAIRMOUNT,
        SIGNAL,
        gorge,
        RESERVOIR,
        RACCOON,
        along(RACCOON, covenant, 0.52),
        covenant,
        northBrow,
        launch
      ],
      [launch, along({ x: 0, z: -80 }, sand, 0.5), sand, along(sand, RACCOON, 0.42), RACCOON]
    ];
  }
  // Where a site has thermals of its own: Lookout's stop short of Sand Mountain's far side, Henson's fill its own box.
  const own = (x, z) => (x < 5000 && z > -7000) || J.HW(J.L2H(x, z, q).x, q.z) > 0.8;

  /* ---------- The field of thermals ---------- */
  const N = 200,
    // m, going by cloud base now (src/sim/day.js): where the columns end (from base on their clouds carry the lift, cloud-air.js), and the middle
    // of a full-grown cloud
    base = () => SW.day.now.base,
    colTop = () => base() + 120,
    cloudY = () => base() + SW.CLOUD.up,
    RO_K = [1, 1, 1.05, 0.8, 0.65], // strength by wind level, None .. Very strong
    LEAN = 0.3 / 2.8; // metres downwind per metre of height and m/s of wind
  // x, z: place (1e9: not used); g0: ground there, m; S: strength, m/s; R: radius, m; T: cycle, s; ph: where in the cycle it starts;
  // on0: the part of the cycle it works
  const F = Array.from({ length: N }, () => ({ x: 1e9, z: 1e9, g0: 0, S: 0, R: 120, T: 600, ph: 0, on0: 0.65 }));
  let seed = 7,
    api = null; // the world engine's building tools, while Lookout is the world
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  function roll() {
    const pts = [],
      segs = [];
    for (const l of lines())
      for (let i = 1; i < l.length; i++) segs.push({ a: l[i - 1], b: l[i], len: Math.hypot(l[i].x - l[i - 1].x, l[i].z - l[i - 1].z) });
    const tot = segs.reduce((s, g) => s + g.len, 0);
    const near = (x, z, d) => pts.some(p => Math.hypot(p.x - x, p.z - z) < d);
    // 1) A cloud street down every leg: strong thermals 650-850 m apart.
    for (const g of segs) {
      const ux = (g.b.x - g.a.x) / g.len,
        uz = (g.b.z - g.a.z) / g.len,
        o0 = (rnd() - 0.5) * 700;
      for (let d = 300 * rnd(); d < g.len; d += 650 + 200 * rnd()) {
        const o = o0 + (rnd() - 0.5) * 260,
          x = g.a.x + ux * d - uz * o,
          z = g.a.z + uz * d + ux * o;
        if (own(x, z) || near(x, z, 450)) continue;
        pts.push({ x, z, S: 3.0 + 0.6 * rnd(), street: true });
      }
    }
    // 2) Scattered ones: most within about 1.5 km of a line, a few out to 4 km.
    for (let k = 0; k < 4000 && pts.length < N; k++) {
      let u = rnd() * tot,
        g = segs[0];
      for (const sg of segs) {
        g = sg;
        if (u < sg.len) break;
        u -= sg.len;
      }
      const s = u / g.len,
        off = (rnd() + rnd() + rnd() - 1.5) * 2600,
        dx = (g.b.x - g.a.x) / g.len,
        dz = (g.b.z - g.a.z) / g.len;
      const x = g.a.x + (g.b.x - g.a.x) * s - dz * off,
        z = g.a.z + (g.b.z - g.a.z) * s + dx * off;
      if (own(x, z)) continue;
      const c = COVER_K[cover(x, z)];
      if (!c) continue; // never over the river or a lake
      if (rnd() > (c < 1 ? 0.7 : 1)) continue; // fields and towns trigger more of them than the forest
      if (near(x, z, 520)) continue;
      pts.push({ x, z, S: (2.5 + 0.8 * rnd()) * c });
    }
    F.forEach((f, i) => {
      const p = pts[i];
      if (!p) {
        f.x = f.z = 1e9;
        f.S = 0;
        return;
      }
      f.x = p.x;
      f.z = p.z;
      f.S = p.S;
      f.on0 = p.street ? 0.85 : 0.65;
      f.R = 110 + 45 * rnd();
      f.T = 480 + 300 * rnd();
      f.ph = rnd() * f.T;
      f.g0 = api.gridH(f.x, f.z);
    });
    SW.dayLift.deal(F, heat, f => (f.x < POINT_X ? SW.lookoutLift.onLookout(f) : 0), X_COMPASS);
  }
  // How hard a sun ([x, y, z] toward it) bakes the ground where thermal f starts: how squarely it hits the slope there, and the kind of land.
  function heat(f, sun) {
    const e = 75, // m: half the span the slope is measured over
      gx = (api.gridH(f.x + e, f.z) - api.gridH(f.x - e, f.z)) / (2 * e),
      gz = (api.gridH(f.x, f.z + e) - api.gridH(f.x, f.z - e)) / (2 * e);
    return (Math.max(0.1, sun[1] - gx * sun[0] - gz * sun[2]) / Math.sqrt(1 + gx * gx + gz * gz)) * COVER_K[cover(f.x, f.z)];
  }
  const { cycle, col, columnShape } = SW.siteAir,
    cyc = (f, t) => cycle(f, t, f.on0); // where thermal f is in its cycle at time t (s)
  // The middle of thermal f at height y, leaning with the mean wind Vm.
  const lean = (f, y, Vm) => {
    const s = LEAN * Math.max(0, y - f.g0);
    return [f.x + Vm.x * s, f.z + Vm.z * s];
  };
  const windLevel = () => (SW.wind ? clamp(SW.wind.level | 0, 0, 4) : 1);
  const ww = { x: 0, z: 0, speed: 0 };
  const meanWind = y => (SW.wind && SW.wind.mean ? SW.wind.mean(y, ww) : ww);
  function lift(P) {
    const top = colTop();
    if (P.y >= top) return 0;
    let L0 = 0;
    const t = SW.wind ? SW.wind.t : 0,
      [hx, hz] = SW.siteAir.highLean(P.y),
      x = P.x - hx,
      z = P.z - hz;
    for (const f of F) {
      if (Math.abs(x - f.x) > 1500 || Math.abs(z - f.z) > 1500) continue;
      cyc(f, t);
      if (!f.on) continue;
      const agl = P.y - f.g0;
      if (agl < 6) continue;
      if (!columnShape(f, P, lean(f, P.y, meanWind(P.y)), top, 0.55, 0.25)) continue;
      L0 += f.S * RO_K[windLevel()] * f.life * smooth(6, 45, agl) * smooth(top, top - 220, P.y) * (col.core * col.lo * col.hi);
    }
    return L0;
  }
  // The same thermals as the rival pilots and the birds see them: place, radius, strength (m/s), top (m), ground (m) and lean.
  function strongOnes(t) {
    const out = [],
      k = RO_K[windLevel()];
    for (const g of F) {
      cyc(g, t);
      if (g.on && g.life > 0.3 && g.S * k * g.life >= 1.5)
        out.push({ x: g.x, z: g.z, r: g.R * SW.day.now.width, w: g.S * k * g.life, top: base() - 30, g0: g.g0, lk: LEAN });
    }
    return out;
  }

  /* ---------- Clouds and their shadows ---------- */
  const shadows = [];
  function makeCloud(f) {
    const { THREE } = api;
    const c = {
        f,
        grp: new THREE.Group(),
        mat: new THREE.SpriteMaterial({ map: api.cloudTex, transparent: true, opacity: 0, depthWrite: false, fog: false }),
        shadow: { x: 0, z: 0, r: 1, op: 0 },
        air: null // what it does to the air (cloud-air.js)
      },
      puffs = [];
    c.mat.color.setScalar(1.3);
    for (let j = 0; j < 3; j++) {
      const sp = new THREE.Sprite(c.mat),
        s = 300 + rnd() * 220;
      sp.scale.set(s, s * 0.58, 1);
      sp.position.set((rnd() - 0.5) * 320, (rnd() - 0.1) * 100, (rnd() - 0.5) * 260);
      puffs.push([sp.position.x, sp.position.z, s / 2]);
      c.grp.add(sp);
    }
    c.air = SW.cloudAir.make(puffs);
    c.grp.visible = false;
    api.add(c.grp);
    shadows.push(c.shadow);
    return c;
  }
  // Grows, moves and fades one cloud with its thermal; cp: where the camera is. Clouds over 16 km away are not drawn.
  function poseCloud(c, t, Vm, cp) {
    const f = cyc(c.f, t),
      k = f.on ? smooth(0.08, 0.16, f.a) * smooth(f.on0, f.on0 - 0.08, f.a) * SW.dayLift.cloud(f) : 0,
      SUN = api.SUN_DIR;
    if (k <= 0.01 || Math.abs(f.x - cp.x) > 16000 || Math.abs(f.z - cp.z) > 16000) {
      c.grp.visible = false;
      c.shadow.op = 0;
      c.air.k = 0;
      return;
    }
    const [cx, cz] = lean(f, cloudY(), Vm),
      { cloud, tall } = SW.day.now, // (small in the morning of a Full day, flat in its evening)
      size = (0.45 + 0.55 * k) * cloud,
      down = (cloudY() - f.g0) / Math.max(0.2, SUN.y); // how far along the sun's ray the ground is
    c.grp.visible = true;
    c.grp.position.set(cx, base() + SW.CLOUD.up * cloud * tall, cz);
    c.grp.scale.set(size, size * tall, size);
    c.mat.opacity = 0.95 * k;
    // (lift() drops a thermal 1500 m from its source: one that leans farther before it gets near base has no lift there, and its cloud none either)
    const [bx, bz] = lean(f, base() - SW.cloudAir.REACH, Vm),
      works = Math.abs(bx - f.x) <= 1500 && Math.abs(bz - f.z) <= 1500;
    SW.cloudAir.set(c.air, cx, cz, size, k, works ? f.S * f.life * RO_K[windLevel()] : 0, f.R * SW.day.now.width, LEAN, 0, tall);
    c.shadow.x = cx - SUN.x * down;
    c.shadow.z = cz - SUN.z * down;
    c.shadow.r = 220 * size;
    c.shadow.op = k;
  }

  /* ---------- Into the world: runs after Lookout is built ---------- */
  SW.worldHooks = SW.worldHooks || [];
  SW.worldHooks.push((a, world) => {
    api = null;
    shadows.length = 0;
    if (world !== L) return;
    api = a;
    seed = 7;
    roll();
    const clouds = F.map(makeCloud),
      cp = new a.THREE.Vector3();
    a.onUpdate(() => {
      const t = SW.wind ? SW.wind.t : 0,
        Vm = meanWind(cloudY());
      a.camera.getWorldPosition(cp);
      for (const c of clouds) poseCloud(c, t, Vm, cp);
    });
    a.setLift(lift);
    // The rival pilots and the birds see these thermals too, and a new flight rolls a new field. (The site sets both again at every build.)
    const siteThermals = L.rivalThermals,
      siteNewFlight = L.newFlight;
    L.rivalThermals = t => siteThermals(t).concat(strongOnes(t));
    L.newFlight = () => {
      siteNewFlight();
      seed = (Date.now() ^ (seed * 31)) >>> 0;
      roll();
    };
  });
  // Their shadows go in with the site's (cloud-shade.js keeps the nearest 16).
  const setShade = SW.cloudShade.set;
  SW.cloudShade.set = (list, cam) =>
    setShade(SW.FEAT.cloudShadows && shadows.length && SW.engine.world === L ? list.concat(shadows) : list, cam);
})();
