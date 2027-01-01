/* Sweet Wings: shared maths, noise and course-path helpers.
   Uses: THREE (three.js r128, loaded from index.html).
   Used by: 63 other files (most of the game).
*/
(function () {
  'use strict';
  const SW = (window.SW = window.SW || {});
  SW.worlds = SW.worlds || {};
  /* What goes behind the address of every file the game loads by itself: '?v=' and the build on the web site, nothing elsewhere. Publishing puts
     the same behind the files in index.html (.github/workflows/pages.yml), so a browser never mixes files it kept from an older build with new ones. */
  SW.fresh = ((document.currentScript && document.currentScript.src) || '').match(/\?v=\w+$|$/)[0];
  SW.PHONE = window.SW_PROFILE === 'phone'; // the lighter phone build (index.html sets it on phones): see docs/PERFORMANCE.md
  // A still picture behind the menus and no world until a flight is launched (index.html decides; src/app/still-menu.js).
  SW.STILL_MENU = !!window.SW_STILL_MENU;
  // thermalFallout (2026-12-22: "hold back the thermals throwing you out from turbulence. That needs to be tested"): off unless a page sets
  // window.SW_FEATURES = { thermalFallout: true } (DEV does). Off = no fall-out rough patch for you or the other pilots, as in Build 476.
  // What the phone build leaves out, one switch each (a page can override them with window.SW_FEATURES): the desktop has all of them.
  SW.FEAT = Object.assign(
    {
      logDepth: !SW.PHONE,
      cloudShadows: !SW.PHONE,
      farTrees: !SW.PHONE,
      highGfx: !SW.PHONE,
      fineTiles: !SW.PHONE,
      nearTreesOnly: SW.PHONE,
      online: false, // the shared scoreboard (src/services/online.js): on DEV only until the owner has tried it
      thermalFallout: false // the rougher fall out of a thermal (SOS-170, src/sim/wind.js FALLOUT): on DEV only until the owner has tested it
    },
    window.SW_FEATURES || {}
  );
  /* Cloud base, 6,000 ft. Lookout and Henson's: every cumulus sits at base (its soft bottom near base, its group drawn `up` metres higher) and
     every thermal column reaches base. Over the last `fade` metres below base the clouds take over the lift (src/world/cloud-air.js): a strong
     thermal pulls on up into its cloud, where the air is very rough, and without a cloud over it the lift ends at base. A core over `strong`
     m/s just under base (a few clouds a day) shakes you hard in the last few hundred feet. */
  SW.CLOUD = { base: 1829, up: 120, fade: 100, strong: 3.6 };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  // 0 up to e0, 1 from e1 on, eased between. (Asked for some 50 million times while a mountain is built, so it calls nothing itself.)
  const smooth = (e0, e1, x) => {
    const t = (x - e0) / (e1 - e0);
    return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  };
  // 1 inside [a,b], easing to 0 over `edge` metres outside.
  const bump = (x, a, b, edge) => smooth(a - edge, a, x) * smooth(b + edge, b, x);

  function hash(ix, iz) {
    let h = (Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  // Smooth noise, -1..1: hash() at the four corners of the cell, eased between them. The ground asks for it millions of times while a world
  // is built, so hash() is written out here, its products worked out once for the two columns and the two rows.
  function vnoise(x, z) {
    const ix = Math.floor(x),
      iz = Math.floor(z),
      fx = x - ix,
      fz = z - iz,
      ux = fx * fx * (3 - 2 * fx),
      uz = fz * fz * (3 - 2 * fz),
      x0 = Math.imul(ix, 374761393),
      x1 = (x0 + 374761393) | 0,
      z0 = Math.imul(iz, 668265263),
      z1 = (z0 + 668265263) | 0;
    let a = (x0 + z0) | 0,
      b = (x1 + z0) | 0,
      c = (x0 + z1) | 0,
      d = (x1 + z1) | 0;
    a = Math.imul(a ^ (a >>> 13), 1274126177);
    b = Math.imul(b ^ (b >>> 13), 1274126177);
    c = Math.imul(c ^ (c >>> 13), 1274126177);
    d = Math.imul(d ^ (d >>> 13), 1274126177);
    const A = ((a ^ (a >>> 16)) >>> 0) / 4294967296,
      B = ((b ^ (b >>> 16)) >>> 0) / 4294967296,
      C = ((c ^ (c >>> 16)) >>> 0) / 4294967296,
      D = ((d ^ (d >>> 16)) >>> 0) / 4294967296;
    return (A + (B - A) * ux + (C - A) * uz + (A - B - C + D) * ux * uz) * 2 - 1;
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
  /* The normals of a mesh with an index, as three.js's computeVertexNormals() works them out, to the last digit, but on the plain numbers: the ground, the
     woods and the cliffs have some 200,000 points, and three.js makes each a vector several times over. */
  function normals(geo) {
    const P = geo.attributes.position.array,
      I = geo.index.array,
      N = new Float32Array(P.length);
    for (let i = 0; i < I.length; i += 3) {
      const a = 3 * I[i],
        b = 3 * I[i + 1],
        c = 3 * I[i + 2],
        bx = P[b],
        by = P[b + 1],
        bz = P[b + 2],
        ux = P[c] - bx,
        uy = P[c + 1] - by,
        uz = P[c + 2] - bz,
        vx = P[a] - bx,
        vy = P[a + 1] - by,
        vz = P[a + 2] - bz,
        x = uy * vz - uz * vy,
        y = uz * vx - ux * vz,
        z = ux * vy - uy * vx;
      N[a] += x;
      N[a + 1] += y;
      N[a + 2] += z;
      N[b] += x;
      N[b + 1] += y;
      N[b + 2] += z;
      N[c] += x;
      N[c + 1] += y;
      N[c + 2] += z;
    }
    for (let i = 0; i < N.length; i += 3) {
      const k = 1 / (Math.sqrt(N[i] * N[i] + N[i + 1] * N[i + 1] + N[i + 2] * N[i + 2]) || 1);
      N[i] *= k;
      N[i + 1] *= k;
      N[i + 2] *= k;
    }
    geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    return geo;
  }
  const lin = hex => new THREE.Color(hex).convertSRGBToLinear();

  /* Remembers the last answers of a slow function of one number, such as the brow line rimZ(x): a world is built row by row, so the same few
     hundred x values come back for every row. Only for functions that always give the same answer for the same x. SLOTS (a power of two) is how
     many answers are kept; two x values that share a slot just push each other out. */
  function memo(fn) {
    const SLOTS = 4096,
      askedX = new Float64Array(SLOTS).fill(NaN),
      answers = new Float64Array(SLOTS);
    return x => {
      const i = Math.imul((x * 64) | 0, 0x9e3779b1) >>> 20; // (>>> 20 leaves 12 bits: 0..SLOTS - 1)
      if (askedX[i] !== x) {
        answers[i] = fn(x); // (first the answer: fn may use this memo itself)
        askedX[i] = x;
      }
      return answers[i];
    };
  }

  /* Points { x, z, ... } sorted into square cells of `size` metres, to find what is near a place quickly.
     near(x, z): the points of the cell that holds (x, z) and of the 8 cells round it, always in the same order. It holds every point within
     `size` metres, and some farther ones. */
  function pointGrid(points, size) {
    const cell = v => Math.floor(v / size);
    // The cells from one before the first that holds a point to one after the last, row by row; outside them nothing is near
    let i0 = Infinity,
      i1 = -Infinity,
      j0 = Infinity,
      j1 = -Infinity;
    for (const p of points) {
      i0 = Math.min(i0, cell(p.x) - 1);
      i1 = Math.max(i1, cell(p.x) + 1);
      j0 = Math.min(j0, cell(p.z) - 1);
      j1 = Math.max(j1, cell(p.z) + 1);
    }
    const wide = j1 - j0 + 1,
      cells = new Map(),
      around = new Map(),
      none = [];
    for (const p of points) {
      const k = (cell(p.x) - i0) * wide + cell(p.z) - j0;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(p);
    }
    let lastK = -1,
      last = none; // (the same cell is mostly asked for many times in a row)
    return {
      near(x, z) {
        const i = Math.floor(x / size),
          j = Math.floor(z / size);
        if (!(i >= i0 && i <= i1 && j >= j0 && j <= j1)) return none;
        const k = (i - i0) * wide + j - j0;
        if (k === lastK) return last;
        let found = around.get(k);
        if (!found) {
          found = [];
          for (let a = -1; a <= 1; a++)
            for (let b = -1; b <= 1; b++)
              if (i + a >= i0 && i + a <= i1 && j + b >= j0 && j + b <= j1) found.push(...(cells.get(k + a * wide + b) || []));
          around.set(k, found);
        }
        lastK = k;
        return (last = found);
      }
    };
  }
  // The nearest of some points and how far it is: { d: metres (1e9 when there are none), p: the point or null }. Reused: read it at once.
  const nearest = { d: 1e9, p: null };
  function nearestOf(points, x, z) {
    let d = 1e9,
      d2 = 1e18,
      best = null;
    for (const p of points) {
      const dx = p.x - x,
        dz = p.z - z;
      if (dx * dx + dz * dz > d2) continue; // (plainly farther: no need for the slow exact distance)
      const e = Math.hypot(dx, dz);
      if (e < d) {
        d = e;
        d2 = e * e * (1 + 1e-12);
        best = p;
      }
    }
    nearest.d = d;
    nearest.p = best;
    return nearest;
  }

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

  SW.util = {
    launchCliff,
    findEdge,
    clamp,
    lerp,
    smooth,
    bump,
    hash,
    vnoise,
    fbm,
    makeRand,
    lin,
    linear,
    monotone,
    makePath,
    memo,
    normals,
    pointGrid,
    nearestOf
  };
})();
