/* Thermals, cloud streets and cumulus of the Florida map (worlds/florida.js; docs/FLORIDA.md, "The air"): big, strong thermals up to a cloud
   base of 7,500 ft, lined up in streets along the wind, over 80 x 80 km.

   The map is far too big to hold every thermal at once, so they are worked out where they are asked for. The land is cut into plots, LONG m
   along the wind and WIDE m across it, and every plot has one thermal. Everything about it (place, strength, size, timing) comes from the plot's
   own numbers and the flight's SALT, so a thermal is there whoever looks, and is the same each time. After each cycle it starts again at another
   place in its plot (gen). A place over water has none, and one over swamp has often none and else a weak one (opts.heat).
   Across the wind the thermals stay near their plot's middle line, the more the windier it is (streets): these lines are the cloud streets.
   High up the air rises gently along a street and sinks between two (STREET), so you can run under one without a turn.
   Each thermal has a cumulus of flat puffs and a shadow, as at the other sites. Only the clouds nearest to the camera are drawn (CLOUDS): a
   cloud's picture goes from a plot that is left behind to one that comes into view. Every new flight has a new SALT and the day's wind.

   make(api, opts), once per world build:
     opts.base          cloud base, m above sea level
     opts.height(x, z)  the ground, m
     opts.heat(x, z)    how well the ground there makes thermals: 0 water .. about 1 dry open ground
     opts.house         [{ x, z, S }]: thermals that stand there on every flight and work nearly always
   Returns { lift(P), strongOnes(t), newFlight() }: m/s of rise at P; the working thermals round the glider as the birds and the glide help
   see them (world.rivalThermals); and a new field for a new flight.
   To change the day: STRONG (m/s), SIZE, LONG and WIDE (how many), CYCLE, STREET.
   Uses: util/util.js, world/cloud-air.js, world/worlds/site-air.js (at load); sim/wind.js, sim/day.js, sim/day-lift.js, render/cloud-shade.js,
     world/engine-world.js (in flight); THREE.
   Used by: world/worlds/florida.js. */
(function () {
  'use strict';
  const { smooth, clamp, lerp } = SW.util;
  const { cycle, col, columnShape } = SW.siteAir;
  const LONG = 1700, // m along the wind between two thermals of a street
    WIDE = 3400, // m between two streets
    STRONG = [3.4, 8.1], // m/s of rising air in the core over the best ground: the best few climb at 1,500 ft a minute (tests/florida-climb.cjs)
    SIZE = [220, 360], // m: a core's radius
    CYCLE = [1400, 2200], // s from one start to the next...
    WORKS = 0.75, // ...and the share of it that it works
    STREET = { up: 0.9, down: 0.55, half: 480, from: 350, full: 1300 }, // m/s up along a street and down between two; m from its middle line; m over the ground
    RO_K = [1, 1, 1.05, 0.95, 0.8], // strength by wind level, None .. Very strong
    LEAN = 0.3 / 2.8, // metres downwind per metre of height and m/s of wind
    CLOUDS = SW.PHONE ? 80 : 190, // drawn at most
    SEEN = 21000, // m from the camera: no cloud is drawn further out
    RE_DEAL = 1.2; // s between looks at which clouds are the nearest

  function make(api, opts) {
    const { THREE } = api,
      { base, height, heat, house } = opts,
      colTop = base + 120, // m: where the columns end (from base on their clouds carry the lift, cloud-air.js)
      cloudY = base + SW.CLOUD.up; // m: the middle of a full-grown cloud
    let SALT = 0.37,
      ux = 0, // the way the wind goes, high up: the streets lie along it
      uz = -1,
      lined = 0; // 0 no streets (a calm day) .. 1 clear ones
    const plots = new Map(), // the thermals worked out so far
      ww = { x: 0, z: 0, speed: 0 };
    const now = () => (SW.wind ? SW.wind.t : 0),
      windLevel = () => (SW.wind ? clamp(SW.wind.level | 0, 0, 4) : 1),
      meanWind = y => (SW.wind && SW.wind.mean ? SW.wind.mean(y, ww) : ww);
    // A number 0..1 that belongs to plot (i, j), one for each n
    const hash = (i, j, n) => {
      const v = Math.sin(i * 127.1 + j * 311.7 + n * 74.7 + SALT * 951.3) * 43758.5453;
      return v - Math.floor(v);
    };

    /* ---------- The thermals ---------- */
    // Places thermal f of plot (i, j) for its cycle number gen
    function place(f, gen) {
      const { i, j } = f,
        r = n => hash(i, j, n + 10 * gen),
        u = (i + 0.5 + (j & 1 ? 0.25 : -0.25) + (r(1) - 0.5) * 0.6) * LONG,
        v = (j + 0.5 + (r(2) - 0.5) * lerp(0.95, 0.2, lined)) * WIDE;
      f.gen = gen;
      f.x = u * ux - v * uz;
      f.z = u * uz + v * ux;
      f.g0 = height(f.x, f.z);
      const warm = heat(f.x, f.z);
      f.S = r(3) * 0.8 < warm ? lerp(STRONG[0], STRONG[1], r(4) ** 1.7) * Math.min(1.1, warm) : 0;
      f.R = lerp(SIZE[0], SIZE[1], r(5));
    }
    const plot = (i, j) => {
      const key = i * 4096 + j;
      let f = plots.get(key);
      if (!f) {
        const T = lerp(CYCLE[0], CYCLE[1], hash(i, j, 6));
        f = { key, i, j, x: 0, z: 0, g0: 0, S: 0, R: 1, T, ph: hash(i, j, 7) * T, on0: WORKS, gen: -1 };
        plots.set(key, f);
      }
      return f;
    };
    // Thermal f at time t: at its place for this cycle, and where in the cycle it is
    function at(f, t) {
      const gen = Math.floor((t + f.ph) / f.T);
      if (f.gen !== gen && f.i !== undefined) place(f, gen);
      return cycle(f, t, f.on0);
    }
    const houses = house.map((h, n) => ({
      key: -1 - n,
      x: h.x,
      z: h.z,
      g0: height(h.x, h.z),
      S: h.S,
      R: 260,
      T: 1500,
      ph: 300 + 400 * n,
      on0: 0.92
    }));
    // Calls fn(f) for the thermals that start within `reach` m of (x, z)
    function around(x, z, reach, t, fn) {
      const u = x * ux + z * uz,
        v = -x * uz + z * ux;
      for (let j = Math.floor((v - reach) / WIDE); j <= Math.floor((v + reach) / WIDE); j++)
        for (let i = Math.floor((u - reach) / LONG); i <= Math.floor((u + reach) / LONG); i++) {
          const f = at(plot(i, j), t);
          if (f.S > 0) fn(f);
        }
      for (const f of houses) if (Math.abs(f.x - x) < reach && Math.abs(f.z - z) < reach) fn(at(f, t));
    }
    const strength = f => f.S * RO_K[windLevel()];

    const lean = [0, 0];
    function lift(P) {
      if (P.y >= colTop) return 0;
      const t = now(),
        V = meanWind(P.y),
        Vx = V.x,
        Vz = V.z,
        g = height(P.x, P.z),
        agl = P.y - g;
      if (agl < 6) return 0;
      const s0 = LEAN * agl,
        x = P.x - Vx * s0, // where the air here left the ground
        z = P.z - Vz * s0;
      let L = 0;
      around(x, z, 1.6 * SIZE[1] + 60, t, f => {
        if (!f.on) return;
        const s = LEAN * Math.max(0, P.y - f.g0);
        lean[0] = f.x + Vx * s;
        lean[1] = f.z + Vz * s;
        if (!columnShape(f, P, lean, colTop, 0.55, 0.22)) return;
        L += strength(f) * f.life * smooth(6, 60, agl) * smooth(colTop, colTop - 220, P.y) * (col.core * col.lo * col.hi);
      });
      return L + street(x, z, agl);
    }
    // The gentle air of the streets, m/s, over the ground point (x, z) that the air came from
    function street(x, z, agl) {
      if (lined <= 0 || agl < STREET.from) return 0;
      const v = (-x * uz + z * ux) / WIDE,
        off = Math.abs(v - Math.floor(v) - 0.5) * WIDE, // m from the street's middle line
        near = Math.exp(-((off / STREET.half) ** 2)),
        between = smooth(0.24 * WIDE, 0.42 * WIDE, off);
      return lined * smooth(STREET.from, STREET.full, agl) * (STREET.up * near * Math.min(1, heat(x, z)) - STREET.down * between);
    }
    // The thermals as the birds and the glide help see them: place, radius, strength (m/s), top (m), ground (m) and lean
    function strongOnes(t) {
      const out = [],
        p = typeof S !== 'undefined' && S.pos ? S.pos : api.camera.position;
      around(p.x, p.z, 11000, t, f => {
        if (f.on && f.life > 0.3 && strength(f) * f.life >= 1.5)
          out.push({
            x: f.x,
            z: f.z,
            r: f.R * SW.day.now.width,
            w: strength(f) * f.life,
            top: base - 30,
            young: SW.cloudAir.building(f.done),
            g0: f.g0,
            lk: LEAN
          });
      });
      return out;
    }

    /* ---------- Clouds and their shadows ---------- */
    let seed = 71;
    const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const shadows = [];
    function makeCloud() {
      const c = {
          f: null, // the thermal it stands over
          grp: new THREE.Group(),
          mat: new THREE.SpriteMaterial({ map: api.cloudTex, transparent: true, opacity: 0, depthWrite: false, fog: false }),
          shadow: { x: 0, z: 0, r: 1, op: 0 },
          air: null // what it does to the air (cloud-air.js)
        },
        puffs = [];
      for (let j = 0; j < 5; j++) {
        const sp = new THREE.Sprite(c.mat),
          s = 400 + rnd() * 300;
        sp.scale.set(s, s * 0.58, 1);
        sp.position.set((rnd() - 0.5) * 560, (rnd() - 0.1) * 120, (rnd() - 0.5) * 460);
        puffs.push([sp.position.x, sp.position.z, s / 2]);
        c.grp.add(sp);
      }
      c.air = SW.cloudAir.make(puffs);
      c.grp.visible = false;
      api.add(c.grp);
      shadows.push(c.shadow);
      return c;
    }
    const hide = c => {
      c.grp.visible = false;
      c.shadow.op = 0;
      c.air.k = 0;
    };
    // Grows, moves and fades one cloud with its thermal; cp: where the camera is
    function poseCloud(c, t, Vm, cp) {
      if (!c.f) return hide(c);
      const f = at(c.f, t),
        k = f.on ? smooth(0.08, 0.16, f.a) * smooth(f.on0, f.on0 - 0.08, f.a) * SW.dayLift.cloud(f) : 0,
        s = LEAN * (cloudY - f.g0),
        cx = f.x + Vm.x * s,
        cz = f.z + Vm.z * s,
        far = Math.hypot(cx - cp.x, cz - cp.z);
      if (k <= 0.01 || far > SEEN) return hide(c);
      const SUN = api.SUN_DIR,
        { cloud, tall } = SW.day.now,
        look = SW.cloudAir.look(f.done), // (building, built or dying)
        high = tall * look.tall,
        size = look.wide * (0.6 + 0.4 * k) * cloud * (0.75 + 0.1 * f.S), // (a strong thermal makes a big cloud)
        down = (cloudY - height(cx, cz)) / Math.max(0.2, SUN.y); // how far along the sun's ray the ground is
      c.grp.visible = true;
      c.grp.position.set(cx, base + SW.CLOUD.up * size * high, cz);
      c.grp.scale.set(size, size * high, size);
      c.mat.opacity = 0.95 * k * look.solid * smooth(SEEN, SEEN - 3000, far);
      c.mat.color.setScalar(1.3 * look.bright);
      SW.cloudAir.set(c.air, cx, cz, size, k, strength(f) * f.life, f.R * SW.day.now.width, LEAN, 0, high);
      SW.cloudAir.age(c.air, f.done, strength(f) * SW.day.now.strength);
      c.shadow.x = cx - SUN.x * down;
      c.shadow.z = cz - SUN.z * down;
      c.shadow.r = 330 * size;
      c.shadow.op = k;
    }
    // Gives the clouds to the thermals nearest to the camera. One that keeps its thermal stays as it is.
    function deal(cp, t, Vm) {
      const s = LEAN * cloudY,
        x = cp.x - Vm.x * s,
        z = cp.z - Vm.z * s,
        near = [];
      around(x, z, SEEN, t, f => near.push([(f.x - x) ** 2 + (f.z - z) ** 2, f]));
      near.sort((a, b) => a[0] - b[0]);
      const want = new Map(near.slice(0, CLOUDS).map(([, f]) => [f.key, f])),
        free = [];
      for (const c of clouds) {
        if (c.f && want.get(c.f.key) === c.f) want.delete(c.f.key);
        else free.push(c);
      }
      for (const c of free) {
        c.f = null;
        for (const [key, f] of want) {
          c.f = f;
          want.delete(key);
          break;
        }
      }
      // (a long flight: plots left far behind are worked out again when asked for)
      if (plots.size > 6000) for (const [key, f] of plots) if (Math.hypot(f.x - x, f.z - z) > SEEN + 6000) plots.delete(key);
    }

    function newFlight() {
      SALT = Math.random();
      plots.clear();
      const V = meanWind(base),
        calm = V.speed < 0.5,
        a = SALT * Math.PI * 2;
      ux = calm ? Math.cos(a) : V.x / V.speed;
      uz = calm ? Math.sin(a) : V.z / V.speed;
      lined = smooth(1, 4.5, V.speed);
      wait = 0;
    }
    const clouds = Array.from({ length: CLOUDS }, makeCloud),
      cp = new THREE.Vector3();
    let wait = 0,
      looked = NaN; // where the clouds were dealt last, for a jump
    newFlight();
    api.onUpdate(dt => {
      const t = now(),
        Vm = { ...meanWind(cloudY) };
      api.camera.getWorldPosition(cp);
      if ((wait -= dt) <= 0 || Math.abs(cp.x - looked) > 1500) {
        wait = RE_DEAL;
        looked = cp.x;
        deal(cp, t, Vm);
      }
      for (const c of clouds) poseCloud(c, t, Vm, cp);
      SW.cloudShade.set(shadows, api.camera);
    });
    return { lift, strongOnes, newFlight, streets: () => ({ ux, uz, lined }) };
  }
  SW.floridaAir = { make };
})();
