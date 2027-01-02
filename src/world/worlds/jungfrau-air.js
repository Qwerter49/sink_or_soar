/* The air of the Jungfrau map (worlds/jungfrau.js): where it rises and sinks over ground this large.
   The ridge lift of the other sites (world/ridge-lift.js) is tuned for a ridge of 400 m. Over a wall of 700 m and slopes of 1,500 m it leaves
   its range (a whole valley of sink at 10 m/s), so this map has air of its own, read from the ground on a grid of CELL metres:
   - Sun: a steep face that the sun shines on warms the air against it, and that air climbs the face. The more squarely the sun hits it and
     the taller it stands, the more; bare rock more than woods, snow least.
   - Wind: where the wind blows up a slope the air rises with it, and behind the crest, where it blows down, the air sinks and churns.
   - Both spread a few hundred metres out from the face (REACH) and reach from its foot to a ceiling over its crest (TOP0, TOP_R).
   make(opts), once per world build:
     opts.x0, opts.z0, opts.size   the square it covers, m
     opts.height(x, z)             the ground, m
     opts.sun()                    { az, elev } in degrees (compass), or null for no sun
     opts.cover(x, z, y)           how well the ground at height y warms: 1 bare rock or grass .. 0 none, optional
     opts.wind(P, out, steady)     the wind at a place, for a map whose valleys have winds of their own; SW.wind's at that height unless given
   Returns { lift(P), turb(P), info(P), heatAt(x, z) }: m/s of rise at P, the extra roughness there (src/sim/wind.js turbAt), the parts of
   the lift, and how much air the sun sends up at a place.
   Uses: util/util.js (at load); sim/wind.js, dev/dev-tools.js (in flight).
   Used by: world/worlds/jungfrau.js, world/worlds/jungfrau-thermals.js (through it). Tune and method: docs/JUNGFRAU.md. */
(function () {
  'use strict';
  const { clamp, smooth } = SW.util;
  const CELL = 80; // m
  // Every number can be changed live from the browser console as SW.jungfrauAirTune.<NAME> (rebuild the world for the ones marked "grid").
  const T = (SW.jungfrauAirTune = {
    SUN: 1.2, // m/s of rise over a broad slope that faces the sun squarely
    FLAT: 0.12, // rise per metre: ground flatter than this makes no slope lift of its own... (grid)
    SLOPE: 0.6, // ...and ground this steep or steeper makes all of it (grid)
    TALL: 3.5, // the most a cliff counts for more than a slope of the same footprint: its face is that many times larger (grid)
    PULSE: 0.3, // how much the sun's lift swells and fades along a face, as a share
    WIND: 0.32, // m/s of rise per m/s of wind blowing straight up a 45-degree slope
    STEEP: 2.5, // rise per metre: a face steeper than this turns no more wind upward (grid)
    LEE: 0.3, // m/s of sink per m/s of wind blowing straight down a 45-degree slope
    ROUGH: 0.5, // extra roughness per m/s of lee sink
    REACH: 2, // cells: how far a face's air spreads, as the radius of a box blur done twice (grid)
    CREST: 5, // cells: the crest of a place is the highest ground this near (grid)
    FOOT: 10, // cells: its foot is the lowest ground this near (grid)
    TOP0: 120, // m: the lift fades out from the crest up to this far above it, plus...
    TOP_R: 0.3, // ...this share of the height from foot to crest
    MOST: 4, // m/s: the most rise anywhere
    LEAST: -2 // m/s: the most sink anywhere
  });

  // A box blur of F (n x n) with radius r, done twice: close to a cone 2r cells wide.
  function blur(F, n, r) {
    const tmp = new Float32Array(n * n),
      pass = (src, dst, step, lines) => {
        for (let line = 0; line < n; line++) {
          const at = k => src[line * lines + k * step]; // (rows: lines = n, step = 1; columns: lines = 1, step = n)
          let sum = 0;
          for (let k = -r; k <= r; k++) sum += at(clamp(k, 0, n - 1));
          for (let k = 0; k < n; k++) {
            dst[line * lines + k * step] = sum / (2 * r + 1);
            sum += at(Math.min(n - 1, k + r + 1)) - at(Math.max(0, k - r));
          }
        }
      };
    for (let twice = 0; twice < 2; twice++) {
      pass(F, tmp, 1, n);
      pass(tmp, F, n, 1);
    }
    return F;
  }
  // The largest (sign 1) or smallest (sign -1) value of F within r cells, in a square.
  function extreme(F, n, r, sign) {
    const tmp = new Float32Array(n * n),
      out = new Float32Array(n * n),
      pass = (src, dst, step, lines) => {
        for (let line = 0; line < n; line++)
          for (let k = 0; k < n; k++) {
            let best = -Infinity;
            for (let d = Math.max(0, k - r); d <= Math.min(n - 1, k + r); d++) best = Math.max(best, sign * src[line * lines + d * step]);
            dst[line * lines + k * step] = sign * best;
          }
      };
    pass(F, tmp, 1, n);
    pass(tmp, out, n, 1);
    return out;
  }

  function make(opts) {
    const n = Math.round(opts.size / CELL) + 1,
      H = new Float32Array(n * n),
      Ux = new Float32Array(n * n), // the way uphill, as long as the slope is steep (up to STEEP): the wind's lift comes from these two
      Uz = new Float32Array(n * n),
      heat = new Float32Array(n * n), // how much air the sun sends up each cell
      s = opts.sun && opts.sun(),
      az = s ? (s.az * Math.PI) / 180 : 0,
      el = s ? (s.elev * Math.PI) / 180 : 0,
      sun = s ? [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)] : [0, 0, 0]; // toward the sun (x east, z south)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = opts.height(opts.x0 + i * CELL, opts.z0 + j * CELL);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const c = j * n + i,
          gx = (H[j * n + Math.min(n - 1, i + 1)] - H[j * n + Math.max(0, i - 1)]) / (2 * CELL),
          gz = (H[Math.min(n - 1, j + 1) * n + i] - H[Math.max(0, j - 1) * n + i]) / (2 * CELL),
          steep = Math.hypot(gx, gz),
          face = Math.sqrt(1 + steep * steep), // the cell's face over its footprint
          k = steep > 1e-4 ? Math.min(steep, T.STEEP) / steep : 0,
          lit = Math.max(0, (-gx * sun[0] + sun[1] - gz * sun[2]) / face);
        Ux[c] = gx * k;
        Uz[c] = gz * k;
        heat[c] =
          lit *
          smooth(T.FLAT, T.SLOPE, steep) *
          Math.min(face, T.TALL) *
          (opts.cover ? opts.cover(opts.x0 + i * CELL, opts.z0 + j * CELL, H[c]) : 1);
      }
    blur(Ux, n, T.REACH);
    blur(Uz, n, T.REACH);
    blur(heat, n, T.REACH);
    const crest = blur(extreme(H, n, T.CREST, 1), n, 1),
      foot = blur(extreme(H, n, T.FOOT, -1), n, 1);
    // F at (x, z), between its four cells
    let fx = 0,
      fz = 0,
      i0 = 0,
      j0 = 0;
    const place = (x, z) => {
        const u = clamp((x - opts.x0) / CELL, 0, n - 1.001),
          v = clamp((z - opts.z0) / CELL, 0, n - 1.001);
        i0 = Math.floor(u);
        j0 = Math.floor(v);
        fx = u - i0;
        fz = v - j0;
      },
      read = F => {
        const c = j0 * n + i0;
        return (F[c] * (1 - fx) + F[c + 1] * fx) * (1 - fz) + (F[c + n] * (1 - fx) + F[c + n + 1] * fx) * fz;
      };
    const gusty = { x: 0, z: 0, speed: 0 },
      steady = { x: 0, z: 0, speed: 0 },
      r = { lift: 0, sun: 0, wind: 0, lee: 0, band: 0, crest: 0, top: 0 };
    let lastX = NaN,
      lastY = 0,
      lastZ = 0,
      lastT = 0; // the last point asked about: lift and roughness ask for the same point each frame
    // The air at P in its parts: sun (m/s), wind (m/s, sink where negative), lee (m/s of sink), band (0..1 by height), crest, top, lift.
    function info(P) {
      const W = SW.wind,
        t = W ? W.t : 0;
      if (P.x === lastX && P.y === lastY && P.z === lastZ && t === lastT) return r;
      lastX = P.x;
      lastY = P.y;
      lastZ = P.z;
      lastT = t;
      place(P.x, P.z);
      r.crest = read(crest);
      r.top = r.crest + T.TOP0 + T.TOP_R * Math.max(0, r.crest - read(foot));
      r.band = 1 - smooth(r.crest, r.top, P.y);
      r.lift = r.sun = r.wind = r.lee = 0;
      if (r.band <= 0) return r;
      r.sun = T.SUN * read(heat) * (1 + T.PULSE * Math.sin(P.x * 0.009 + t * 0.06) * Math.sin(P.z * 0.011 - t * 0.045));
      if (W && W.at) {
        const g = opts.wind ? opts.wind(P, gusty, false) : W.at(P.y, gusty),
          m = opts.wind ? opts.wind(P, steady, true) : W.mean(P.y, steady),
          speed = m.speed + 0.35 * (g.speed - m.speed); // the steady wind plus a third of the gusts, as the other sites' ridge lift has it
        if (g.speed > 0.05) {
          const up = ((g.x * read(Ux) + g.z * read(Uz)) / g.speed) * speed; // m/s of wind up the slope (down it where negative)
          r.wind = up > 0 ? T.WIND * up : T.LEE * up;
          r.lee = Math.max(0, -r.wind);
        }
      }
      r.lift = clamp((r.sun + r.wind) * r.band, T.LEAST, T.MOST);
      return r;
    }
    function lift(P) {
      const L = info(P).lift;
      if (SW.liftDbg) SW.liftDbg.ridge += L; // (slope lift, not a thermal: src/sim/flight.js thermLift)
      return L;
    }
    const turb = P => T.ROUGH * info(P).lee * info(P).band;
    // How much air the sun sends up at (x, z), as lift() counts it before the height and the pulse: where thermals start (jungfrau-thermals.js)
    const heatAt = (x, z) => {
      place(x, z);
      return read(heat);
    };
    return { lift, turb, info, heatAt };
  }
  SW.jungfrauAir = { make, CELL };
})();
