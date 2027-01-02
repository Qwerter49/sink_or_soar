/* The winds of the Dolomites map (worlds/dolomites.js, docs/DOLOMITES.md, "The valley winds"): each valley has its own, blowing up it in the afternoon, and over them all a light
   north-west wind. Where two valley winds meet on a pass the air rises a little and is rough.
     profile(facing, launchY, up)   the wind profile of a launch (sim/wind.js): up its slope from `up` degrees at the launch and below it, the high wind from HIGH.from up
     make({ height, start, profile, early })   once per world build; early: how far the valley winds have got, 0..1 of the afternoon's strength (on a day with a clock, career
       mode, they grow with the morning: GROWN)
       Returns { localWind(P, out, steady), wind(P, out, steady), lift(P), turb(P) }: world.localWind; the whole wind at a place, for jungfrau-air.js and
       jungfrau-thermals.js; the rise (m/s) and the roughness where two winds meet, and on a career day the smooth lift of the evening (EVENING)
   The launch itself asks the profile alone (sim/launch.js), so localWind leaves it as it is round the launch (LAUNCH). Everything scales with the pick in the menu.
   To change a valley: VALLEYS. To change where two winds meet: MEET.
   Uses: util/util.js (at load); sim/wind.js, sim/day.js (in flight). Used by: worlds/dolomites.js, tests/dolomites.cjs. */
(function () {
  'use strict';
  const { smooth, clamp, lerp } = SW.util,
    RAD = Math.PI / 180;
  /* Each valley's floor, the way its wind blows: [x, z] from its mouth up. share: its strength as a share of the wind picked at the launch. Fassa's and Gardena's ways over the
     Sella Pass are described by pilots; the strengths of the last three are ours. */
  const VALLEYS = [
    { name: 'Fassa', share: 1, line: [[-7817, 13940], [-6600, 11100], [-5381, 8062], [-3850, 4200], [-1557, 2818], [559, 2201], [2100, 3450], [3400, 4400], [8300, 4300]] },
    { name: 'Fassa, to the Sella Pass', share: 1, line: [[-200, 2200], [500, 500], [150, -1300]] },
    { name: 'Fassa, to the Pordoi Pass', share: 0.8, line: [[559, 2201], [2200, 1300], [4295, 904]] },
    { name: 'Gardena', share: 0.7, line: [[-7036, -8591], [-2050, -7100], [-375, -6725], [1000, -5500], [600, -3600], [118, -1450]] },
    { name: 'Gardena, to its pass', share: 0.7, line: [[1000, -5500], [3800, -5954]] },
    { name: 'Badia', share: 0.7, line: [[10350, -14500], [10800, -12000], [9900, -9000], [9207, -6626], [7600, -6100], [4000, -5954]] },
    { name: 'Cordevole', share: 0.6, line: [[19919, 10800], [18900, 7500], [17800, 6000], [16650, 3500], [13000, 1000], [9708, -268]] },
    { name: 'Boite', share: 0.7, line: [[31500, 1000], [30500, -1100], [29291, -2171], [29070, -4400], [27900, -8900], [27500, -12000]] }
  ]; // prettier-ignore
  const NEAR = 1400, // m from a valley's line: its wind has all its strength this near...
    FAR = 3400, // ...and none from here on
    FULL = 400, // m over the valley floor: full strength up to here
    GONE = 2800, // m above the sea: over this only the high wind blows (over a pass from OVER m above it)
    OVER = 700,
    HIGH = { from: 315, kmh: 10, at: 13 }, // the high wind: 10 km/h from the north-west where the launch has 13 (Medium). Ours
    LAUNCH = [500, 1400]; // m from the launch: its own slope wind, and where that ends
  // A wind is squeezed over a pass: this much faster there near the ground, within `wide` m
  const PASSES = [[118, -1373], [4295, 904], [3907, -5954], [19410, -2571], [22801, 1452]], // prettier-ignore
    SQUEEZE = { more: 0.35, wide: 700, high: 300 };
  /* Where two winds meet: a band across the pass, half m to each side of its line, long m along it. (dx, dz): the way one of them blows. rise: m/s at the most; rough: the most extra
     roughness (turbAt). Both grow with the wind up to `at` m/s in the valley. */
  const MEET = { half: 200, long: 1100, rise: 1, rough: 0.6, at: 3.5, top: 700, lines: [[118, -1373, 0, 1], [3907, -5954, 1, 0]] }; // prettier-ignore

  /* On a day with a clock the valley winds begin at GROWN[0] and are all there at GROWN[1] (pilots: calm until 11, full from 13 on). The day's own wind (sim/day.js) rises and falls
     on top of it, so that at 11 they have a bit over a quarter of the afternoon's strength. */
  const GROWN = [9, 13];
  /* The evening at Col Rodella, on a day with a clock: smooth lift in front of the Sassolungo until sunset, as pilots describe it. How strong is our guess. A band along the line, full
     within wide[0] m of it and none at wide[1]; rise: m/s, up to top[0] m above the sea and none at top[1]. sim/day.js says when (glass). */
  const EVENING = { line: [[-700, 450], [-1900, -800], [-3000, -1750]], wide: [350, 800], rise: 1.8, top: [2850, 3250] }; // prettier-ignore

  const launchFrom = (from, facing) => ((from - facing + 540) % 360) - 180; // degrees to the right of the way the launch faces, -180..180
  const profile = (facing, launchY, up) => ({
    alt0: Math.round(launchY) + 10,
    alt1: GONE,
    mph0: HIGH.at,
    mph1: HIGH.kmh,
    from0: launchFrom(up, facing),
    from1: launchFrom(HIGH.from, facing),
    compass: facing
  });

  /* The valley winds on a grid: at each corner ux, uz (the way the air moves there, as long as its share of the picked wind), y (the valley floor, m) and k (0..1, by the distance from
     the valley's line). Made once: both sites have the same valleys. */
  const BOX = { x0: -12500, z0: -20500, size: 44000 },
    CELL = 250,
    N = BOX.size / CELL + 1,
    SOFT = 500; // m: how far the winds of two lines mix
  let grid = null;
  function map(height) {
    const pts = [];
    for (const { share, line } of VALLEYS)
      for (let i = 1; i < line.length; i++) {
        const [ax, az] = line[i - 1],
          [bx, bz] = line[i],
          long = Math.hypot(bx - ax, bz - az),
          n = Math.ceil(long / 200);
        for (let s = 0; s <= n; s++) {
          const x = lerp(ax, bx, s / n),
            z = lerp(az, bz, s / n);
          pts.push([x, z, ((bx - ax) / long) * share, ((bz - az) / long) * share, height(x, z)]);
        }
      }
    const g = { ux: new Float32Array(N * N), uz: new Float32Array(N * N), y: new Float32Array(N * N), k: new Float32Array(N * N) };
    const d2 = new Float64Array(pts.length);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const x = BOX.x0 + i * CELL,
          z = BOX.z0 + j * CELL,
          c = j * N + i;
        let least = 1e18,
          sum = 0;
        for (let q = 0; q < pts.length; q++) least = Math.min(least, (d2[q] = (pts[q][0] - x) ** 2 + (pts[q][1] - z) ** 2));
        if (least > (FAR + CELL) ** 2) continue;
        for (let q = 0; q < pts.length; q++) {
          const w = Math.exp((least - d2[q]) / (SOFT * SOFT));
          if (w < 1e-4) continue;
          sum += w;
          g.ux[c] += w * pts[q][2];
          g.uz[c] += w * pts[q][3];
          g.y[c] += w * pts[q][4];
        }
        g.ux[c] /= sum;
        g.uz[c] /= sum;
        g.y[c] /= sum;
        g.k[c] = smooth(FAR, NEAR, Math.sqrt(least));
      }
    return g;
  }

  function make({ height, start, profile: own, early = 1 }) {
    grid = grid || map(height);
    const grown = () => (SW.day.on ? smooth(GROWN[0], GROWN[1], SW.day.hour) : early);
    const v = { x: 0, z: 0, k: 0, y: 0 }; // the valley wind at a place, as shares of the picked wind, how much of it there is, and the valley floor
    function valley(P) {
      v.k = 0;
      if (P.y >= GONE + OVER || P.x <= BOX.x0 || P.x >= BOX.x0 + BOX.size || P.z <= BOX.z0 || P.z >= BOX.z0 + BOX.size) return v;
      const u = (P.x - BOX.x0) / CELL,
        w = (P.z - BOX.z0) / CELL,
        i = Math.min(u | 0, N - 2),
        j = Math.min(w | 0, N - 2),
        c = j * N + i,
        // (only corners that a valley reaches count: the others hold no wind and no floor)
        a = (1 - u + i) * (1 - w + j) * grid.k[c],
        b = (u - i) * (1 - w + j) * grid.k[c + 1],
        d = (1 - u + i) * (w - j) * grid.k[c + N],
        e = (u - i) * (w - j) * grid.k[c + N + 1],
        k = a + b + d + e;
      if (k <= 0) return v;
      const read = F => (a * F[c] + b * F[c + 1] + d * F[c + N] + e * F[c + N + 1]) / k;
      v.y = read(grid.y);
      v.k = k * smooth(Math.max(GONE, v.y + OVER), v.y + FULL, P.y);
      if (v.k <= 0) return v;
      let more = grown();
      for (const [x, z] of PASSES) {
        const far = Math.hypot(P.x - x, P.z - z);
        if (far < SQUEEZE.wide)
          more *= 1 + SQUEEZE.more * smooth(SQUEEZE.wide, 0, far) * smooth(v.y + 2 * SQUEEZE.high, v.y + SQUEEZE.high, P.y);
      }
      v.x = read(grid.ux) * more;
      v.z = read(grid.uz) * more;
      return v;
    }
    const aloft = { x: -Math.sin(HIGH.from * RAD), z: Math.cos(HIGH.from * RAD) }, // the way the high wind blows
      high = HIGH.kmh / HIGH.at;
    /* Turns the profile's wind `out` to what blows at P. The gusts, the lulls and the day's swing stay in it: it is turned by the angle, and made stronger by the share, between the
       steady wind of the profile at that height and the wind wanted. */
    function localWind(P, out) {
      if (!(out.speed > 0)) return out;
      const mine = smooth(LAUNCH[1], LAUNCH[0], Math.hypot(P.x - start.x, P.z - start.z));
      if (mine >= 1 || P.y >= GONE + OVER) return out;
      valley(P);
      if (v.k <= 0 && P.y >= GONE) return out;
      const W = SW.wind,
        f = clamp((P.y - own.alt0) / (own.alt1 - own.alt0), 0, 1),
        a = (own.compass + lerp(own.from0, own.from1, f)) * RAD,
        share = W.picked(P.y) / W.picked(own.alt0),
        px = -Math.sin(a) * share, // the profile's steady wind here
        pz = Math.cos(a) * share,
        tx = lerp(lerp(aloft.x * high, v.x, v.k), px, mine),
        tz = lerp(lerp(aloft.z * high, v.z, v.k), pz, mine),
        p2 = share * share,
        re = (tx * px + tz * pz) / p2, // (tx, tz) / (px, pz) as complex numbers
        im = (tz * px - tx * pz) / p2,
        { x, z } = out;
      out.x = x * re - z * im;
      out.z = x * im + z * re;
      out.speed *= Math.hypot(re, im);
      out.from += Math.atan2(im, re) / RAD;
      return out;
    }
    const wind = (P, out, steady) => localWind(P, steady ? SW.wind.mean(P.y, out) : SW.wind.at(P.y, out));
    // How much two valley winds meet at P, 0..1
    function meeting(P) {
      let most = 0;
      for (const [x, z, dx, dz] of MEET.lines) {
        const ax = P.x - x,
          az = P.z - z,
          off = Math.abs(ax * dx + az * dz),
          along = Math.abs(ax * dz - az * dx);
        if (off >= MEET.half * 1.5 || along >= MEET.long) continue;
        const g = height(x, z);
        most = Math.max(
          most,
          smooth(MEET.half * 1.5, MEET.half * 0.5, off) *
            smooth(MEET.long, MEET.long * 0.5, along) *
            smooth(g + MEET.top, g + MEET.top * 0.5, P.y)
        );
      }
      return most && most * grown() * clamp(SW.wind.picked(own.alt0) / MEET.at, 0, 1);
    }
    // The evening's lift at P, m/s
    function evening(P) {
      const k = SW.day.on ? SW.day.now.glass : 0;
      if (!k || P.y > EVENING.top[1]) return 0;
      let far = Infinity;
      for (let i = 1; i < EVENING.line.length; i++) {
        const [ax, az] = EVENING.line[i - 1],
          [bx, bz] = EVENING.line[i],
          t = clamp(((P.x - ax) * (bx - ax) + (P.z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
        far = Math.min(far, Math.hypot(P.x - lerp(ax, bx, t), P.z - lerp(az, bz, t)));
      }
      if (far >= EVENING.wide[1]) return 0;
      const L =
        k *
        EVENING.rise *
        smooth(EVENING.wide[1], EVENING.wide[0], far) *
        smooth(EVENING.top[1], EVENING.top[0], P.y) *
        smooth(5, 60, P.y - height(P.x, P.z));
      if (SW.liftDbg) SW.liftDbg.ridge += L; // (no thermal: src/sim/flight.js thermLift)
      return L;
    }
    return {
      localWind,
      wind,
      meeting,
      lift: P => MEET.rise * meeting(P) * smooth(10, 80, P.y - height(P.x, P.z)) + evening(P),
      turb: P => MEET.rough * meeting(P)
    };
  }
  SW.dolomitesAir = { VALLEYS, MEET, PASSES, HIGH, EVENING, profile, make };
})();
