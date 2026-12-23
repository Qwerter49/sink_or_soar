/* Sweet Wings: shared maths, noise and course-path helpers.
   Uses: THREE (three.js r128, loaded from index.html).
   Used by: 63 other files (most of the game).
*/
(function () {
  'use strict';
  const SW = (window.SW = window.SW || {});
  SW.worlds = SW.worlds || {};
  SW.PHONE = window.SW_PROFILE === 'phone'; // the lighter phone build (tools/build-phone.mjs sets it): see docs/PERFORMANCE.md
  // A still picture behind the menus and no world until a flight is launched: phones and tablets (index.html decides; src/app/still-menu.js).
  SW.STILL_MENU = !!window.SW_STILL_MENU;
  // thermalFallout (2026-12-22: "hold back the thermals throwing you out from turbulence. That needs to be tested"): off unless a page sets
  // window.SW_FEATURES = { thermalFallout: true } (DEV does). Off = no fall-out rough patch for you or the other pilots, as in Build 476.
  // milkRun ("remove milk run from the production build"): off unless a page sets window.SW_FEATURES = { milkRun: true }
  // before this script (DEV does). Off = no Milk Run task in the menus, scoreboard or saved picks; the joined map and its lift are unchanged.
  // What the phone build leaves out, one switch each (window.SW_FEATURES, set by tools/build-phone.mjs, overrides): the desktop has all of them.
  SW.FEAT = Object.assign(
    {
      logDepth: !SW.PHONE,
      cloudShadows: !SW.PHONE,
      farTrees: !SW.PHONE,
      highGfx: !SW.PHONE,
      fineTiles: !SW.PHONE,
      nearTreesOnly: SW.PHONE,
      watch: true,
      highlights: true,
      realDetail: true,
      milkRun: false,
      thermalFallout: false // the rougher fall out of a thermal (SOS-170, src/sim/wind.js FALLOUT): on DEV only until the owner has tested it
    },
    window.SW_FEATURES || {}
  ); // (watch on the phone too since 2026-12-15: +16% while watching)
  /* Cloud base ("make lift practically die out at the base of a cloud ... impossible to fly in the middle of a cloud ...
     bring cloud base up to 6000ft"). Lookout, Henson's and the milk run: every cumulus sits at base (its soft bottom near base, its group
     drawn `up` metres higher), every thermal column reaches base, and the engine (cloudAir in engine-world.js) fades all lift out over
     the last `fade` metres below base. Above base you are in cloud: sinking, very rough air. A core still over `strong` m/s just under
     base (a few clouds a day) shakes you hard in the last few hundred feet and into the cloud, and carries you no higher. */
  SW.CLOUD = { base: 1829, up: 120, fade: 100, strong: 3.6 };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  // 1 inside [a,b], easing to 0 over `edge` metres outside.
  const bump = (x, a, b, edge) => smooth(a - edge, a, x) * smooth(b + edge, b, x);

  function hash(ix, iz) {
    let h = (Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function vnoise(x, z) {
    const ix = Math.floor(x),
      iz = Math.floor(z),
      fx = x - ix,
      fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx),
      uz = fz * fz * (3 - 2 * fz);
    const a = hash(ix, iz),
      b = hash(ix + 1, iz),
      c = hash(ix, iz + 1),
      d = hash(ix + 1, iz + 1);
    return (a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz) * 2 - 1;
  }
  function fbm(x, z, oct) {
    let s = 0,
      a = 0.5,
      f = 1;
    for (let i = 0; i < oct; i++) {
      s += a * vnoise(x * f, z * f);
      f *= 2.03;
      a *= 0.5;
    }
    return s;
  }
  function makeRand(seed) {
    let s = seed >>> 0 || 1;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  const lin = hex => new THREE.Color(hex).convertSRGBToLinear();

  // Piecewise-linear lookup through [[x, y], ...] sorted by x.
  function linear(pts) {
    return x => {
      if (x <= pts[0][0]) return pts[0][1];
      for (let i = 1; i < pts.length; i++) {
        if (x <= pts[i][0]) {
          const [x0, y0] = pts[i - 1],
            [x1, y1] = pts[i];
          return lerp(y0, y1, (x - x0) / (x1 - x0));
        }
      }
      return pts[pts.length - 1][1];
    };
  }

  // Monotone cubic (Fritsch-Carlson) through [[x, y], ...] sorted by x: smooth, no overshoot.
  function monotone(pts) {
    const n = pts.length,
      xs = pts.map(p => p[0]),
      ys = pts.map(p => p[1]),
      d = [],
      m = [];
    for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]);
    m[0] = d[0];
    m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (d[i] === 0) {
        m[i] = m[i + 1] = 0;
        continue;
      }
      const a = m[i] / d[i],
        b = m[i + 1] / d[i],
        s = a * a + b * b;
      if (s > 9) {
        const t = 3 / Math.sqrt(s);
        m[i] = t * a * d[i];
        m[i + 1] = t * b * d[i];
      }
    }
    return x => {
      if (x <= xs[0]) return ys[0];
      if (x >= xs[n - 1]) return ys[n - 1];
      let lo = 0,
        hi = n - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (xs[mid] > x) hi = mid;
        else lo = mid;
      }
      const h = xs[hi] - xs[lo],
        t = (x - xs[lo]) / h,
        t2 = t * t,
        t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[lo] + (t3 - 2 * t2 + t) * h * m[lo] + (-2 * t3 + 3 * t2) * ys[hi] + (t3 - t2) * h * m[hi];
    };
  }

  // Dense course path through control points [[x, z], ...]; z must decrease monotonically.
  function makePath(ctrl, step) {
    const curve = new THREE.CatmullRomCurve3(
      ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      false,
      'centripetal'
    );
    const n = Math.max(2, Math.ceil(curve.getLength() / step));
    const raw = curve.getSpacedPoints(n),
      pts = [];
    let s = 0;
    raw.forEach((p, i) => {
      if (i) s += Math.hypot(p.x - raw[i - 1].x, p.z - raw[i - 1].z);
      pts.push({ x: p.x, z: p.z, s });
    });
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b.x - a.x,
        dz = b.z - a.z,
        l = Math.hypot(dx, dz) || 1;
      p.tx = dx / l;
      p.tz = dz / l;
    });
    const last = pts.length - 1;
    const interp = (i, f) => {
      const a = pts[i],
        b = pts[Math.min(i + 1, last)];
      return { x: lerp(a.x, b.x, f), z: lerp(a.z, b.z, f), s: lerp(a.s, b.s, f), tx: lerp(a.tx, b.tx, f), tz: lerp(a.tz, b.tz, f) };
    };
    return {
      pts,
      length: s,
      atS(q) {
        q = clamp(q, 0, s);
        let lo = 0,
          hi = last;
        while (hi - lo > 1) {
          const m = (lo + hi) >> 1;
          if (pts[m].s > q) hi = m;
          else lo = m;
        }
        return interp(lo, (q - pts[lo].s) / (pts[hi].s - pts[lo].s || 1));
      },
      byZ(z) {
        if (z >= pts[0].z) return interp(0, 0);
        if (z <= pts[last].z) return interp(last, 0);
        let lo = 0,
          hi = last;
        while (hi - lo > 1) {
          const m = (lo + hi) >> 1;
          if (pts[m].z < z) hi = m;
          else lo = m;
        }
        return interp(lo, (pts[lo].z - z) / (pts[lo].z - pts[hi].z || 1));
      }
    };
  }

  // Launch cliff: cuts a sheer drop of C.drop metres just past the point (C.x, C.z) in direction (C.dx, C.dz),
  // easing back into the natural slope over C.len metres, across a front C.half metres either side.
  function launchCliff(h, x, z, C) {
    const ax = x - C.x,
      az = z - C.z,
      along = ax * C.dx + az * C.dz,
      side = Math.abs(ax * C.dz - az * C.dx);
    if (along < -2 || along > C.len || side > C.half) return h;
    return h - C.drop * smooth(0, 5, along) * smooth(C.len, C.len * 0.25, along) * smooth(C.half, C.half * 0.55, side);
  }
  // Distance (m) from (x, z) along (dx, dz) to the first edge where the ground drops away, or -1 if none within 200 m.
  function findEdge(groundAt, x, z, dx, dz) {
    for (let d = 0; d < 200; d += 0.5) {
      if (groundAt(x + dx * (d + 3), z + dz * (d + 3)) < groundAt(x + dx * d, z + dz * d) - 5) return d;
    }
    return -1;
  }

  SW.util = { launchCliff, findEdge, clamp, lerp, smooth, bump, hash, vnoise, fbm, makeRand, lin, linear, monotone, makePath };
})();
