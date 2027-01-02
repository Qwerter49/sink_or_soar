/* Thermals and cumulus of the Jungfrau map (worlds/jungfrau.js): columns of rising air that leave the ground at the crests over sunlit
   slopes. The slope lift of worlds/jungfrau-air.js ends a few hundred metres over a crest; these carry on from there, which is how you
   get from the wall at Mürren to the height of the Eiger.

   As in the high Alps (docs/JUNGFRAU.md, "The weather"), how high a thermal goes depends on where it starts: opts.reach m over its
   ground at the most. One from a valley floor ends far under cloud base, in clear air; one from a high crest reaches cloud base and
   has a cumulus and a shadow. So the clouds stand over the high ground, the valleys are blue, and the way up to the big peaks is in
   steps: climb over the terrace, glide on to a higher crest, climb again. The ones from high rock are also the stronger ones (HIGH).

   How it works, as in worlds/valley-thermals.js: roll() places up to opts.count thermals (N unless given). First the house thermals of a site (opts.house: places
   that work on most days), then the rest where the sun warms steep ground (opts.warmth), each moved up its slope to the crest or
   shoulder where the warm air lets go. Each lives a cycle of T seconds (SW.siteAir.cycle) and leans with the wind (LEAN). Its cumulus is a
   group of flat puffs; the engine merges them, and Ultra and Max draw them as volumes in the same places (world/engine-world.js mergePuffs,
   render/ultra/clouds.js). What the air does at and in the clouds is world/cloud-air.js. A new flight rolls a new field.
   To change it: N (how many), the strengths S in roll() (m/s of rising air), HIGH (stronger over high ground), RO_K (strength by wind
   level), the puffs in makeCloud().
   It has its own random numbers (rnd): asking for one more or fewer moves every thermal after it, but nothing else in the game.
   A map can have more than one field, each over its own part of the ground with its own reach and its own random numbers
   (worlds/jungfrau.js: the high Alps, and the lower country north of them). The fields know nothing of each other.

   make(api, opts), once per world build:
     opts.box            { x0, z0, x1, z1 }: where thermals may stand, m
     opts.base           cloud base, m above sea level
     opts.reach          m: how far over the ground it starts from a thermal climbs at the most
     opts.height(x, z)   the ground, m
     opts.warmth(x, z)   how much air the sun sends up there (jungfrau-air.js heatAt)
     opts.water(x, z)    is it a lake?
     opts.house          [[x, z], ...]: where the house thermals start their way up the slope
     opts.front          [[x, z], ...]: house thermals that stay where they are put: the ones in front of a launch. They have just
                         begun to work when a flight starts
     opts.spots          [{ x, z, S, top, fresh }, ...]: thermals whose place, strength (m/s) and top (m above the sea) are known. They stay where they are put and work
                         like house thermals; fresh: this one has just begun to work when a flight starts
     opts.now()          { strong, wide, tall }: the kind of day at the start of a flight (an evening has weak, wide, low ones), each as a share of the above
     opts.strong         how strong its thermals are, as a share of what roll() and HIGH give (1 unless given)
     opts.count          how many thermals at the most (N unless given)
     opts.seed           where its random numbers start (46 unless given): a second field of a map takes another
     opts.wind(P, out, steady)  the wind at a place, for a map whose valleys have winds of their own: a column then bends with the winds it rises through. Not given:
                         it leans with SW.wind's at each height
     opts.shadows        the list of another field of the same map: this field adds its clouds' shadows to it, and that field hands
                         the whole list on (render/cloud-shade.js takes one list a frame). Not given: a list of its own
   Returns { lift(P), strongOnes(t), newFlight(), shadows }: m/s of rise at P; the working thermals as the birds and the glide help
   see them (world.rivalThermals); a new field for a new flight; and the list of its clouds' shadows.
   Uses: util/util.js, world/cloud-air.js, world/worlds/site-air.js (at load); sim/wind.js, sim/day.js, sim/day-lift.js, render/cloud-shade.js,
     world/engine-world.js (in flight); THREE.
   Used by: world/worlds/jungfrau.js. */
(function () {
  'use strict';
  const { smooth, clamp, lerp } = SW.util;
  const { cycle, col, columnShape, aside } = SW.siteAir;
  const N = 140,
    RO_K = [1, 1, 1.05, 0.9, 0.75], // strength by wind level, None .. Very strong
    LEAN = 0.3 / 2.8, // metres downwind per metre of height and m/s of wind
    X_COMPASS = 90, // the compass direction of +x, degrees
    APART = 700, // m: no two thermals start nearer than this
    CYCLE = [1200, 1800], // s: from one start of a thermal to its next (long: a climb here is two to three times as tall as at Lookout)
    UNDER_BASE = 500, // m: ground nearer to cloud base than this starts no thermal
    HIGH = { from: 1000, to: 2800, k: [0.8, 1.25] }, // a thermal's strength by the height of the ground it starts from, m: times k[0] at `from` and below, k[1] from `to` up
    CLOUDED = 150, // m: a thermal that ends this near under cloud base, or at it, has a cloud
    BLUE_FADE = 60, // m: a thermal that ends in clear air goes on this far past its top, fading
    SEEN = 22000; // m: clouds further than this from the camera, along x or z, are not drawn

  function make(api, opts) {
    const { THREE } = api,
      { box, base, height } = opts,
      reach = opts.reach || 1e9,
      count = opts.count || N,
      cloudY = base + SW.CLOUD.up; // m: the middle of a full-grown cloud
    // x, z: place (1e9: not used); g0: ground there, m; S: strength, m/s; R: radius, m; T: cycle, s; ph: where in the cycle it starts;
    // on0: the part of the cycle it works; ceil: how high it climbs, m (top is the cycle's own: site-air.js); cloud: it reaches cloud base; end: where its column ends, m (with a
    // cloud that is over base: from base on the cloud carries the lift, cloud-air.js)
    const F = Array.from({ length: count }, () => ({
      x: 1e9,
      z: 1e9,
      g0: 0,
      S: 0,
      R: 140,
      T: 700,
      ph: 0,
      on0: 0.7,
      ceil: base,
      cloud: true,
      end: base + 120
    }));
    let seed = opts.seed || 46;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    // The slope of the ground at (x, z), measured over 2e metres: [rise per metre toward +x, toward +z].
    const grade = (x, z, e) => [(height(x + e, z) - height(x - e, z)) / (2 * e), (height(x, z + e) - height(x, z - e)) / (2 * e)];
    // From (x, z) up the slope, 80 m at a time, to where it flattens: warm air climbs a face and lets go at its crest or at a shoulder.
    function crest(x, z) {
      for (let i = 0; i < 10; i++) {
        const [gx, gz] = grade(x, z, 60),
          steep = Math.hypot(gx, gz);
        if (steep < 0.14) break;
        x += (gx / steep) * 80;
        z += (gz / steep) * 80;
      }
      return [clamp(x, box.x0, box.x1), clamp(z, box.z0, box.z1)];
    }
    function roll() {
      const pts = [],
        near = (x, z) => pts.some(p => Math.hypot(p.x - x, p.z - z) < APART),
        fits = (x, z) => height(x, z) < base - UNDER_BASE && !opts.water(x, z) && !near(x, z);
      // 0) The ones that are known
      for (const s of opts.spots || []) if (fits(s.x, s.z)) pts.push({ ...s, house: true, front: s.fresh, known: true });
      // 1) The house thermals: strong, and working for most of their cycle. First the ones in front of the launches, which stay where
      //    they are put (a pilot has to reach them from the launch, so they may not climb to a crest over it), then the others.
      for (const [x, z] of opts.front || []) if (fits(x, z)) pts.push({ x, z, S: 3.2 + 0.3 * rnd(), house: true, front: true });
      for (const [hx, hz] of opts.house) {
        const [x, z] = crest(hx, hz);
        if (fits(x, z)) pts.push({ x, z, S: 3.0 + 0.5 * rnd(), house: true });
      }
      // 2) The rest: more of them, and stronger, where the sun warms the ground more.
      for (let k = 0; k < 8000 && pts.length < count; k++) {
        const x0 = lerp(box.x0, box.x1, rnd()),
          z0 = lerp(box.z0, box.z1, rnd()),
          warm = opts.warmth(x0, z0);
        if (rnd() > clamp(warm / 0.8, 0.04, 1)) continue;
        const [x, z] = crest(x0, z0);
        if (fits(x, z)) pts.push({ x, z, S: (2.2 + 1.3 * rnd()) * clamp(0.8 + 0.3 * warm, 0.8, 1.15) });
      }
      const now = { strong: 1, wide: 1, tall: 1, ...(opts.now && opts.now()) };
      F.forEach((f, i) => {
        const p = pts[i];
        if (!p) {
          f.x = f.z = 1e9;
          f.S = 0;
          return;
        }
        f.x = p.x;
        f.z = p.z;
        f.on0 = p.house ? 0.85 : 0.7;
        f.R = (130 + 60 * rnd()) * now.wide;
        f.T = CYCLE[0] + (CYCLE[1] - CYCLE[0]) * rnd();
        // (one in front of a launch has just begun to work when the flight starts: a pilot who runs off into dead air has no way up)
        f.ph = p.front ? ((((0.12 + 0.2 * rnd()) * f.T - (SW.wind ? SW.wind.t : 0)) % f.T) + f.T) % f.T : rnd() * f.T;
        f.g0 = height(f.x, f.z);
        f.S = now.strong * (p.known ? p.S : (opts.strong || 1) * p.S * lerp(HIGH.k[0], HIGH.k[1], smooth(HIGH.from, HIGH.to, f.g0)));
        f.ceil = Math.min(base, f.g0 + now.tall * (p.known ? p.top - f.g0 : reach));
        f.cloud = f.ceil > base - CLOUDED;
        f.end = f.cloud ? base + 120 : f.ceil + BLUE_FADE;
      });
      SW.dayLift.deal(F, heat, () => 0, X_COMPASS);
    }
    // How hard a sun ([x, y, z] toward it) bakes the ground where thermal f starts: how squarely it hits the slope there (a Full day's turns).
    function heat(f, sun) {
      const [gx, gz] = grade(f.x, f.z, 75);
      return Math.max(0.1, sun[1] - gx * sun[0] - gz * sun[2]) / Math.sqrt(1 + gx * gx + gz * gz);
    }
    const cyc = (f, t) => cycle(f, t, f.on0); // where thermal f is in its cycle at time t (s)
    /* With opts.wind: how far f's column has drifted at each STEP m over its ground, added up from there through the steady winds on its way. Worked out again when the
       wind's pick or its side changes. */
    const STEP = 150,
      MANY = Math.ceil((cloudY + 400) / STEP),
      from = { x: 0, y: 0, z: 0 },
      there = { x: 0, z: 0, speed: 0 };
    function bend(f) {
      const level = SW.wind.level,
        off = SW.wind.dayCross;
      if (f.bentX === f.x && f.bentZ === f.z && f.bentAt === level && f.bentOff === off) return f.bent;
      f.bentX = f.x;
      f.bentZ = f.z;
      f.bentAt = level;
      f.bentOff = off;
      const B = (f.bent = f.bent || new Float32Array(2 * MANY + 2));
      from.x = f.x;
      from.z = f.z;
      for (let i = 1; i <= MANY; i++) {
        from.y = f.g0 + (i - 0.5) * STEP;
        const V = opts.wind(from, there, true);
        from.x += V.x * LEAN * STEP;
        from.z += V.z * LEAN * STEP;
        B[2 * i] = from.x - f.x;
        B[2 * i + 1] = from.z - f.z;
      }
      return B;
    }
    function bentTo(f, y, out) {
      const B = bend(f),
        u = clamp((y - f.g0) / STEP, 0, MANY - 0.001),
        i = u | 0;
      out[0] = f.x + lerp(B[2 * i], B[2 * i + 2], u - i);
      out[1] = f.z + lerp(B[2 * i + 1], B[2 * i + 3], u - i);
      return out;
    }
    const own = [0, 0];
    // The middle of thermal f at height y, leaning with the mean wind Vm.
    const lean = (f, y, Vm) => {
      if (opts.wind) return bentTo(f, y, own);
      const s = LEAN * Math.max(0, y - f.g0);
      return [f.x + Vm.x * s, f.z + Vm.z * s];
    };
    const windLevel = () => (SW.wind ? clamp(SW.wind.level | 0, 0, 4) : 1);
    const ww = { x: 0, z: 0, speed: 0 };
    const meanWind = y => (SW.wind && SW.wind.mean ? SW.wind.mean(y, ww) : ww);
    function lift(P) {
      let L0 = 0;
      const t = SW.wind ? SW.wind.t : 0,
        Vm = meanWind(P.y);
      for (const f of F) {
        if (P.y >= f.end || (opts.wind ? Math.abs(P.x - f.x) > 2000 || Math.abs(P.z - f.z) > 2000 : aside(P, f.x, f.g0, Vm))) continue; // (no column bends 2 km aside)
        cyc(f, t);
        if (!f.on) continue;
        const agl = P.y - f.g0;
        if (agl < 6) continue;
        if (!columnShape(f, P, lean(f, P.y, Vm), f.end, 0.55, 0.25)) continue;
        L0 += f.S * RO_K[windLevel()] * f.life * smooth(6, 45, agl) * smooth(f.end, f.end - 220, P.y) * (col.core * col.lo * col.hi);
      }
      return L0;
    }
    // The same thermals as the birds and the glide help see them: place, radius, strength (m/s), top (m), ground (m) and lean.
    const topOf = f => (f.cloud ? base - 30 : f.ceil - 30);
    function strongOnes(t) {
      const out = [],
        k = RO_K[windLevel()];
      for (const g of F) {
        cyc(g, t);
        if (g.on && g.life > 0.3 && g.S * k * g.life >= 1.5)
          out.push({
            x: g.x,
            z: g.z,
            r: g.R * SW.day.now.width,
            w: g.S * k * g.life,
            top: topOf(g),
            young: SW.cloudAir.building(g.done),
            g0: g.g0,
            lk: LEAN,
            at: opts.wind && ((y, out) => bentTo(g, y, out)) // (where its middle is at height y: modes/rivals.js, coreAt)
          });
      }
      return out;
    }

    /* ---------- Clouds and their shadows ---------- */
    const shadows = opts.shadows || [];
    function makeCloud(f) {
      const c = {
          f,
          grp: new THREE.Group(),
          mat: new THREE.SpriteMaterial({ map: api.cloudTex, transparent: true, opacity: 0, depthWrite: false, fog: false }),
          shadow: { x: 0, z: 0, r: 1, op: 0 },
          air: null // what it does to the air (cloud-air.js)
        },
        puffs = [];
      c.mat.color.setScalar(1.3);
      for (let j = 0; j < 4; j++) {
        const sp = new THREE.Sprite(c.mat),
          s = 320 + rnd() * 260;
        sp.scale.set(s, s * 0.58, 1);
        sp.position.set((rnd() - 0.5) * 380, (rnd() - 0.1) * 110, (rnd() - 0.5) * 320);
        puffs.push([sp.position.x, sp.position.z, s / 2]);
        c.grp.add(sp);
      }
      c.air = SW.cloudAir.make(puffs);
      c.grp.visible = false;
      api.add(c.grp);
      shadows.push(c.shadow);
      return c;
    }
    // Grows, moves and fades one cloud with its thermal; cp: where the camera is.
    function poseCloud(c, t, Vm, cp) {
      const f = cyc(c.f, t),
        k = f.on && f.cloud ? smooth(0.08, 0.16, f.a) * smooth(f.on0, f.on0 - 0.08, f.a) * SW.dayLift.cloud(f) : 0, // (none over one that ends in clear air)
        SUN = api.SUN_DIR;
      if (k <= 0.01 || Math.abs(f.x - cp.x) > SEEN || Math.abs(f.z - cp.z) > SEEN) {
        c.grp.visible = false;
        c.shadow.op = 0;
        c.air.k = 0;
        return;
      }
      const [cx, cz] = lean(f, cloudY, Vm),
        { cloud, tall } = SW.day.now, // (small in the morning of a Full day, flat in its evening)
        look = SW.cloudAir.look(f.done), // (building, built or dying)
        high = tall * look.tall,
        size = look.wide * (0.6 + 0.4 * k) * cloud,
        down = (cloudY - height(cx, cz)) / Math.max(0.2, SUN.y); // how far along the sun's ray the ground is
      c.grp.visible = true;
      c.grp.position.set(cx, base + SW.CLOUD.up * size * high, cz);
      c.grp.scale.set(size, size * high, size);
      c.mat.opacity = 0.95 * k * look.solid;
      c.mat.color.setScalar(1.3 * look.bright);
      SW.cloudAir.set(c.air, cx, cz, size, k, f.S * f.life * RO_K[windLevel()], f.R * SW.day.now.width, LEAN, 0, high);
      SW.cloudAir.age(c.air, f.done, f.S * RO_K[windLevel()] * SW.day.now.strength);
      c.shadow.x = cx - SUN.x * down;
      c.shadow.z = cz - SUN.z * down;
      c.shadow.r = 240 * size;
      c.shadow.op = k;
    }

    roll();
    const clouds = F.map(makeCloud),
      cp = new THREE.Vector3();
    api.onUpdate(() => {
      const t = SW.wind ? SW.wind.t : 0,
        Vm = meanWind(cloudY);
      api.camera.getWorldPosition(cp);
      for (const c of clouds) poseCloud(c, t, Vm, cp);
      if (!opts.shadows) SW.cloudShade.set(shadows, api.camera); // (the field that owns the list hands it on, with the shadows the others added)
    });
    return {
      lift,
      strongOnes,
      shadows,
      newFlight() {
        seed = ((Math.random() * 4294967296) ^ (seed * 31)) >>> 0;
        roll();
      }
    };
  }
  SW.jungfrauThermals = { make };
})();
