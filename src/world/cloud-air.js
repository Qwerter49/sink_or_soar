/* Cloud air: what the air does close under, inside, beside and above a cumulus. docs/CLOUDS.md tells it in plain words, with the sources.

   Four things, all measured from the clouds you can see:
   - cloud suck: a thermal does not stop at cloud base. Under a strong one the lift grows over the last SUCK.from metres, carries on into the
     cloud and dies out at its top. The core stands a little upwind of the cloud's middle.
   - side lift: when the wind grows with height, it has to climb over the slower cloud. That makes a band of smooth lift in the clear air on the
     upwind side, best a little under one cloud radius out from the edge, from under base to well over the top. Downwind the air comes down again.
     No wind, no band.
   - the skirt: sinking air round the cloud, thin and weak on the upwind side, wide and stronger downwind.
   - everywhere else above base the air is still.

   How it works: the sites (site-air.js, valley-thermals.js) make one entry per cumulus with make(), from the same puffs that are drawn, and keep
   its place, size and thermal up to date with set() every frame. engine-world.js asks lift() for the climb of the air (m/s) and rough() for the
   turbulence. Lower than REACH under base nothing here changes the air.

   To tune it: SUCK, SIDE and SKIRT below. Lengths named "radii" grow with the cloud (a big one is about 400 m from middle to edge).
   Uses: util/util.js (at load); sim/wind.js, sim/coring.js (in flight). Load it before the worlds.
   Used by: world/engine-world.js, world/worlds/site-air.js, world/worlds/valley-thermals.js, tests/cloud-lift.cjs.
*/
(function () {
  'use strict';
  const { clamp, lerp, smooth, monotone } = SW.util;

  const SUCK = {
      from: 250, // m under base where the pull starts
      core: [2.2, 3.6], // m/s: a thermal of the first strength is not pulled at all, one of the second fully
      under: 0.2, // how much stronger the core is at base (share of its strength)...
      inside: 0.3, // ...and how much more on top of that from the middle of the cloud up
      wide: 1.25, // how much wider the core is in the cloud
      rest: 0.4, // m/s: the cloud round the core still rises a little
      most: 6.5 // m/s: never stronger than this
    },
    SIDE = {
      // [m/s of wind gained per km of height, m/s of lift in the best part]. Kuettner's flights measured peaks of 2 m/s at 4 and 3 m/s at 7.
      // Medium, High and Very strong wind are 3.4, 4.6 and 7.3 here.
      byShear: [
        [2.4, 0],
        [3.2, 1.75],
        [3.4, 1.8],
        [4.6, 2],
        [7.3, 2.8],
        [10, 3]
      ],
      out: 0.75, // radii from the cloud's upwind edge to the best lift (so that it joins on to the lift under the cloud)
      deep: 1.5, // radii from there to where it ends, upwind and back toward the cloud
      wide: 2.2, // radii from there to where it ends, across the wind
      under: [300, 50], // m under base: it starts at the first and is full at the second
      over: [50, 400], // m over the cloud's top: full up to the first, gone at the second
      behind: 0.6 // the air comes down again behind the cloud: sink there, as a share of the lift, in a band of the same size
    },
    // Sinking air round the cloud. s: m/s at its strongest; w: radii from the edge to where it ends. calm: all round a cloud without wind.
    SKIRT = {
      calm: { s: 0.9, w: 0.7 },
      up: { s: 0.8, w: 0.35 },
      cross: { s: 0.98, w: 1 },
      down: { s: 0.75, w: 1.2 }
    },
    REACH = 350, // m under base where all this starts
    FADE = SW.CLOUD.fade, // m: over the last FADE metres under base the clouds take over from the thermals' own lift
    LEE_ROUGH = 0.6, // turbulence in the downwind sink (inside a cloud it is ROUGH)
    ROUGH = 1.8;
  const sideLift = monotone(SIDE.byShear),
    [SHEAR0] = SIDE.byShear[0],
    [SHEAR1] = SIDE.byShear[SIDE.byShear.length - 1];

  /* ---------- The clouds ---------- */
  const list = [];
  /* A cumulus from its puffs, [x, z, half its width] each, in m from the cloud's middle. The body of a puff is a dome on cloud base: 0.84 of the
     half width across and 1.5 of it high, which is close to what every graphics level draws. band: false for a cloud of a street: it makes no side
     lift, and shares its lift with the other clouds of the line. */
  function make(puffs, band = true) {
    const n = puffs.length,
      c = {
        n,
        at: Float32Array.from(puffs.flatMap(([x, z]) => [x, z])), // as placed
        off: new Float32Array(n * 2), // the same, turned (turn())
        r: Float32Array.from(puffs, p => p[2] * 0.84),
        h: Float32Array.from(puffs, p => p[2] * 1.5),
        R: 0, // its radius...
        H: 0, // ...and height, both at full size
        band,
        x: 0,
        z: 0,
        size: 1, // how big it is drawn, share of full size
        tall: 1, // how high it is for its width, share of full height (a Full day's evening clouds are flat)
        k: 0, // how grown it is, 0 (not there) .. 1
        S: 0, // its thermal: strength (m/s)...
        cr: 1, // ...core radius (m)...
        lk: 0, // ...how much its column leans, m downwind per m of height and m/s of wind...
        fwd: 0 // ...or, for one that does not lean, how far upwind of the cloud's middle it stands, m
      };
    c.off.set(c.at);
    for (let a = 0; a < 12; a++) {
      const ux = Math.cos((a * Math.PI) / 6),
        uz = Math.sin((a * Math.PI) / 6);
      let far = 0;
      for (let i = 0; i < n; i++) far = Math.max(far, c.at[i * 2] * ux + c.at[i * 2 + 1] * uz + c.r[i]);
      c.R += far / 12;
    }
    for (const h of c.h) c.H = Math.max(c.H, h);
    list.push(c);
    return c;
  }
  // Turns the cloud so that its own x runs along (dx, dz) (a cloud street along the wind).
  function turn(c, dx, dz) {
    for (let i = 0; i < c.n * 2; i += 2) {
      c.off[i] = c.at[i] * dx - c.at[i + 1] * dz;
      c.off[i + 1] = c.at[i] * dz + c.at[i + 1] * dx;
    }
  }
  /* Where cloud c is now (x, z: its middle, m), how big (size) and how grown (k), and its thermal: S m/s in the core, cr m its radius, lk and
     fwd: where the core stands (make()). tall: how high it is for its width, share of full height. */
  function set(c, x, z, size, k, S, cr, lk, fwd = 0, tall = 1) {
    c.x = x;
    c.z = z;
    c.size = size;
    c.k = k;
    c.S = S;
    c.cr = cr;
    c.lk = lk;
    c.fwd = fwd;
    c.tall = tall;
  }
  const clear = () => (list.length = 0);
  /* How far downwind of its thermal's core at base a cloud's middle is, m, for a cloud that drifts with its thermal (site-air.js, cloud
     thermals); the leaning columns do this by themselves. speed: the wind at base, m/s; R: the cloud's radius. */
  const ahead = (speed, R) => Math.min(0.3 * R, ((0.3 * SW.CLOUD.up) / 2.8) * speed);

  /* ---------- The wind, once a step ---------- */
  const V = { x: 0, z: 0, speed: 0 }, // the steady wind at base
    W = { t: NaN, base: NaN, level: -1, off: NaN, world: null, ux: 0, uz: 0, k: 0, side: 0 }; // (ux, uz): downwind; k: 0 calm .. 1 windy; side: m/s of side lift
  function readWind(b) {
    const w = SW.wind,
      world = SW.engine.world;
    if (!w || !w.mean) return;
    if (W.t === w.t && W.base === b && W.level === w.level && W.off === w.dayCross && W.world === world) return;
    W.t = w.t;
    W.base = b;
    W.off = w.dayCross;
    W.level = w.level;
    W.world = world;
    w.mean(b, V);
    W.ux = V.speed > 0.1 ? V.x / V.speed : 0;
    W.uz = V.speed > 0.1 ? V.z / V.speed : 0;
    W.k = smooth(1, 4, V.speed);
    const shear = w.shear() * 1000;
    W.side = shear > SHEAR0 ? sideLift(Math.min(shear, SHEAR1)) : 0;
  }

  /* ---------- One cloud at one point ---------- */
  // How far p, dx and dz from the cloud's middle and up m over base, is outside the cloud's edge (about, in m; under 0: inside).
  function edge(c, dx, dz, up) {
    let e = 1e9;
    for (let i = 0; i < c.n; i++) {
      const r = c.r[i] * c.size,
        far = Math.hypot(dx - c.off[i * 2] * c.size, dz - c.off[i * 2 + 1] * c.size) / r;
      e = Math.min(e, (Math.hypot(far, up / (c.h[i] * c.size * c.tall)) - 1) * r);
    }
    return e;
  }
  // 0 outside .. 1 well inside the cloud (e: from edge(); y: height; b: cloud base).
  const inside = (c, e, y, b) => (e > 25 ? 0 : smooth(0.05, 0.4, c.k) * smooth(25, -60, e) * smooth(b - 25, b + 40, y));

  // The skirt's sink (m/s, 0 and up). a: 1 on the upwind side .. -1 downwind. R: the cloud's radius now.
  function skirt(e, a, R) {
    const up = a > 0 ? a * a : 0,
      down = a < 0 ? a * a : 0,
      cross = 1 - a * a,
      by = key => lerp(SKIRT.calm[key], up * SKIRT.up[key] + cross * SKIRT.cross[key] + down * SKIRT.down[key], W.k),
      from = -0.2 * down * W.k * R, // (downwind it starts inside the cloud)
      t = (e - from) / (by('w') * R - from);
    return t <= 0 || t >= 1 ? 0 : by('s') * smooth(0, 0.25, t) * smooth(1, 0.35, t);
  }

  /* ---------- The air ---------- */
  const sinks = [], // for lift(): the sink of each cloud near by...
    depths = []; // ...and how deep in it the point is
  /* The climb of the air at p, m/s. b: cloud base, m. raw: what the thermals, the ridges and the rest give there, before cloud base counts (0
     from base up). D: the dev sums (SW.liftDbg) or undefined: side lift counts as ridge lift there. */
  function lift(p, b, raw, D) {
    const y = p.y;
    if (y <= b - REACH) return raw;
    readWind(b);
    const h = smooth(b - FADE, b, y), // 0: the thermals' own lift .. 1: the clouds'
      up = Math.max(0, y - b);
    let core = 0, // m/s, from the clouds' thermals
      heart = 0, // 0..1: how deep in a core
      street = 0, // m/s: the strongest core of a cloud street here (its clouds share one long band of lift)...
      streetOwn = 0, // ...and what of that the street's own lift already gives
      inC = 0, // 0..1: how deep in a cloud
      side = 0,
      n = 0; // clouds near enough to count
    for (const c of list) {
      if (c.k < 0.02) continue;
      const dx = p.x - c.x,
        dz = p.z - c.z,
        R = c.R * c.size,
        far = R * (1 + SIDE.out + SIDE.deep) + 250;
      if (Math.abs(dx) > far || Math.abs(dz) > far) continue;
      const top = b + c.H * c.size * c.tall,
        e = edge(c, dx, dz, up),
        i = inside(c, e, y, b);
      let down = 0; // the sink this cloud makes here
      inC = Math.max(inC, i);
      // The core: in line with the leaning column up to base, straight up from there.
      const back = c.lk * (SW.CLOUD.up - Math.min(0, y - b)) * V.speed + c.fwd, // m upwind of the cloud's middle
        d = Math.hypot(dx + W.ux * back, dz + W.uz * back) / c.cr,
        own = smooth(1, 0.55, d);
      if (d < SUCK.wide) {
        const pull = smooth(...SUCK.core, c.S),
          near = smooth(b - SUCK.from, b, y),
          x = up / (top - b),
          v = (1 + pull * (SUCK.under * near + SUCK.inside * smooth(0, 0.6, x))) * smooth(1.1, 0.8, x),
          grown = smooth(0, 0.5, c.k),
          open = lerp(1, smooth(60, -60, e), smooth(b, b + 80, y)); // (over base only in the cloud, and a little way out of its side)
        const wide = smooth(1, 0.55, d / lerp(1, SUCK.wide, near));
        if (c.band) core += c.S * grown * (wide * v * open - own * (1 - h));
        else {
          street = Math.max(street, c.S * grown * wide * v * open);
          streetOwn = Math.max(streetOwn, c.S * grown * own * (1 - h));
        }
        heart = Math.max(heart, wide * grown);
        // (from base up; lower down the thermals tell of themselves)
        if (c.band && y >= b) SW.coring.note(c, c.x - W.ux * back, c.z - W.uz * back, c.cr, c.S * grown * v * open, d);
      }
      // The skirt
      const ahead = -(dx * W.ux + dz * W.uz), // m upwind of the cloud's middle
        a = ahead / Math.hypot(dx, dz, 0.3 * R); // (eased near the middle, where upwind turns into downwind)
      if (e < 1.3 * R) down = skirt(e, a, R) * smooth(0.05, 0.4, c.k) * smooth(b - 120, b + 20, y) * smooth(top + 40, top - 60, y);
      // Side lift, and the sink behind: out m from the cloud's edge, up or down the wind, and m m across it from the cloud's middle
      if (W.side > 0 && c.band) {
        const out = Math.abs(ahead) - R,
          m = dx * W.uz - dz * W.ux,
          q2 = ((out - SIDE.out * R) / (SIDE.deep * R)) ** 2 + (m / (SIDE.wide * R)) ** 2;
        if (q2 < 1) {
          const high = smooth(b - SIDE.under[0], b - SIDE.under[1], y) * smooth(top + SIDE.over[1], top + SIDE.over[0], y),
            w = W.side * (1 - q2) * high * smooth(0.2, 0.9, c.k);
          if (ahead > 0) side = Math.max(side, w);
          else down = Math.max(down, SIDE.behind * w);
        }
      }
      sinks[n] = down;
      depths[n++] = i;
    }
    // The most sink of any cloud. Inside another cloud the sink round this one does not count.
    let sink = 0;
    for (let j = 0; j < n; j++) {
      if (sinks[j] <= sink) continue;
      let other = 0;
      for (let q = 0; q < n; q++) if (q !== j) other = Math.max(other, depths[q]);
      sink = Math.max(sink, sinks[j] * (1 - other));
    }
    sink *= 1 - heart;
    side *= 1 - inC;
    if (D) {
      D.ridge = D.ridge * (1 - h) + side;
      D.false *= 1 - h;
      D.cloud *= 1 - h;
    }
    core += Math.max(0, street - streetOwn);
    return Math.min(SUCK.most, raw * (1 - h) + core + SUCK.rest * inC * h * (1 - heart) + side - sink);
  }

  /* How rough a cloud makes the air at p (added to the turbulence strength, src/sim/wind.js): very rough inside, a little in the sink
     downwind of it. The side lift is smooth. */
  function rough(p, b) {
    const y = p.y;
    if (y < b - 60) return 0;
    readWind(b);
    let out = 0;
    for (const c of list) {
      const R = c.R * c.size,
        dx = p.x - c.x,
        dz = p.z - c.z;
      if (c.k < 0.02 || Math.abs(dx) > 2.3 * R || Math.abs(dz) > 2.3 * R) continue;
      const e = edge(c, dx, dz, Math.max(0, y - b)),
        a = -(dx * W.ux + dz * W.uz) / Math.hypot(dx, dz, 0.3 * R);
      out = Math.max(out, ROUGH * inside(c, e, y, b + 30)); // (a little later than the lift: on phones the cloud is drawn higher up)
      if (a < 0 && e < 1.2 * R)
        out = Math.max(out, LEE_ROUGH * W.k * a * a * smooth(0.05, 0.4, c.k) * smooth(1.2 * R, 0, e) * smooth(b - 60, b + 40, y));
    }
    return out;
  }
  // 0 .. 1: how deep in a cloud p is.
  function depth(p, b) {
    let out = 0;
    for (const c of list) if (c.k >= 0.02) out = Math.max(out, inside(c, edge(c, p.x - c.x, p.z - c.z, Math.max(0, p.y - b)), p.y, b));
    return out;
  }

  SW.cloudAir = { list, make, turn, set, clear, ahead, lift, rough, depth, REACH, SUCK, SIDE, SKIRT };
})();
