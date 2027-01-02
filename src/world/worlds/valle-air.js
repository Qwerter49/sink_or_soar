/* The air of the Valle de Bravo map (worlds/valle.js, docs/VALLE.md, "The air"): what 186 pilots' tracks of the El Peñón Classic Race 2024 show. Where they climbed, how
   fast, how high; the wind that carried them while they circled; and the wind off the lake into which they landed there.
   Two kinds of flight (SKIES, picked in the menu): the afternoon of the race, and the glass-off at the end of the day, when the warm lowland lets go of its air: a wide, smooth,
   gentle rise over all the sunny slopes, weak wide thermals, hardly a bump.

     windAtLaunch(facing, lake)    the wind profile of a launch (sim/wind.js); lake: it stands in the wind off the lake
     localWind(P, out, steady)     the wind at a place (world.localWind): off the lake over its shore, the south-west wind elsewhere
     SKIES, sky(), morning()       the two kinds of flight, the one picked, and the hours for its light (render/day-light.js; null: the world's own)
     make(api, opts)               once per world build: the lift of the slopes, the thermals and the glass-off. opts: { site, height, water, cover, sun, square: { x0, z0, size } }, and
                                   strong: the thermals' strength as a share of the race's hour (1)
                                   Returns { info, heatAt, turb, lift, rivalThermals, newFlight }
   To change the day: BASE, SPOTS, FIELD, EVENING, LAKE below.
   Uses: util/util.js (at load); sim/wind.js, ui/menus.js (SW.skyOf), worlds/jungfrau-air.js, jungfrau-thermals.js (in make).
   Used by: worlds/valle.js. */
(function () {
  'use strict';
  const { smooth, clamp, lerp } = SW.util,
    RAD = Math.PI / 180;

  /* ---------- The wind ---------- */
  /* From the south-west (225 degrees) on all six days of the race. The pick in the menu is the wind at the launch (13 km/h on Medium); down to the lowland it stays
     the same, and over 2,700 m it fades to less than half, as the circling gliders drifted: 9 km/h below 2,700 m, 4 above 3,000. */
  const MAIN = 225;
  /* The wind off the lake, which the pilots who land at the shore turn into: 19 km/h from 285 degrees, in 28 landings, up to 400 m over the water. full, none: m above the
     sea, the height it reaches with all its strength, and where it ends (ours); blows: its strength as a share of the south-west wind's. Ours too: how far inland it
     reaches (spread, m). */
  const LAKE = { from: 285, blows: 1.45, full: 2300, none: 2800, spread: 2000, box: { x0: -14000, z0: -20000, x1: 1000, z1: -8500 } };
  /* The wind profile of a launch that faces `facing`. At the lake (lake: true) the pick in the menu is the lake's wind, for the launch asks the profile alone (sim/launch.js);
     localWind turns it back to the south-west wind away from there. */
  const windAtLaunch = (facing, lake) => ({
    alt0: 2500,
    alt1: 3100,
    mph0: 8,
    mph1: 3.6,
    from0: (lake ? LAKE.from : MAIN) - facing,
    from1: (lake ? LAKE.from : MAIN) + 5 - facing,
    compass: facing,
    lake: !!lake
  });
  const CELL = 250; // m
  let shore = null; // how much of the lake's wind blows at each corner of a grid, 0..1
  // Worked out once from where the water is: the share of water in a circle upwind of a place
  function mapShore(water) {
    const B = LAKE.box,
      nx = (B.x1 - B.x0) / CELL + 1,
      nz = (B.z1 - B.z0) / CELL + 1,
      wet = new Uint8Array(nx * nz),
      K = new Float32Array(nx * nz),
      r = Math.round(LAKE.spread / CELL);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) wet[j * nx + i] = water(B.x0 + i * CELL, B.z0 + j * CELL) ? 1 : 0;
    for (let j = 1; j < nz - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        let n = 0,
          all = 0;
        for (let b = -r; b <= r; b++)
          for (let a = -r; a <= r; a++) {
            if (a * a + b * b > r * r) continue;
            all++;
            const u = i + a - 2, // (500 m upwind)
              v = j + b;
            if (u >= 0 && u < nx && v >= 0 && v < nz) n += wet[v * nx + u];
          }
        K[j * nx + i] = smooth(0.01, 0.12, n / all);
      }
    shore = { nx, nz, K };
  }
  function lakeWind(x, y, z) {
    const B = LAKE.box;
    if (!shore || y >= LAKE.none || x <= B.x0 || x >= B.x1 || z <= B.z0 || z >= B.z1) return 0;
    const u = (x - B.x0) / CELL,
      v = (z - B.z0) / CELL,
      i = Math.min(u | 0, shore.nx - 2),
      j = Math.min(v | 0, shore.nz - 2),
      { K, nx } = shore,
      c = j * nx + i,
      at = lerp(lerp(K[c], K[c + 1], u - i), lerp(K[c + nx], K[c + nx + 1], u - i), v - j);
    return at * smooth(LAKE.none, LAKE.full, y);
  }
  /* Turns the wind `out`, which is the same all over the map, to what blows at P. The gusts and the day's own swing stay in it. Each launch has its own profile
     (windAtLaunch, which out is made from), so the turn and the strength are counted from that. */
  function localWind(P, out) {
    const own = SW.engine.world.wind,
      k = lakeWind(P.x, P.y, P.z),
      turn = (MAIN + (LAKE.from - MAIN) * k - own.compass - own.from0) * RAD,
      blows = lerp(1, LAKE.blows, k) / (own.lake ? LAKE.blows : 1);
    if (!turn && blows === 1) return out;
    const c = Math.cos(turn) * blows,
      s = Math.sin(turn) * blows,
      { x, z } = out;
    out.x = x * c - z * s;
    out.z = x * s + z * c;
    out.speed *= blows;
    out.from += turn / RAD;
    return out;
  }

  /* ---------- The thermals ---------- */
  const BASE = 3600; // m above the sea: the best tenth of the climbs ended at 3,175 to 3,660 m, day by day
  /* Where the pilots climbed in 2024: [x, z, the middle height of the climbs there (m), S (m/s of rising air in the middle: their climb, 1.2 for their own sink, and some
     for the slow foot and top of a thermal), top (m)].
     The places are those of the climbs; the thermal leans with the wind, so it leaves the ground upwind of there (rooted). */
  const LEAN = 0.24, // m downwind per m of height: jungfrau-thermals.js in this wind
    rooted = (x, z, up) => {
      const g = SW.valleGround.height(x, z),
        d = Math.max(0, up - g) * LEAN;
      return { x: x + Math.sin(MAIN * RAD) * d, z: z - Math.cos(MAIN * RAD) * d };
    };
  const CLIMBS = [
    [-161, 408, 2600, 3.5, 3350, 'house thermal'],
    [-4561, -232, 3300, 3.5, BASE, 'the mesa’s rim'],
    [-2710, 164, 2950, 3.4, 3450, 'the rock'],
    [-6122, 665, 3100, 3.5, 3550, 'the Espinazo'],
    [-8738, -2734, 3050, 3.4, 3500, 'Maguey'],
    [-11206, -4126, 2900, 3.4, 3350, 'the Three Kings'],
    [7928, -9864, 3500, 3.5, BASE, 'Saucos'],
    [-1461, 1507, 2600, 3.2, 3150, 'the Piano'],
    [-7726, 1807, 2750, 3.6, 3250, ''],
    [-4612, 803, 2900, 3.5, 3400, ''],
    [1104, -4016, 3150, 2.9, 3550, 'Sacamecate'],
    [2178, -5711, 3250, 3.1, 3550, 'Casas Viejas'],
    [-14208, -5613, 2800, 3.3, 3250, ''],
    [5374, -6769, 3350, 3.4, 3550, '']
  ];
  const FIELD = {
      box: { x0: -18000, z0: -19500, x1: 16000, z1: 9000 },
      count: SW.PHONE ? 140 : 210,
      seed: 71,
      reach: 1100,
      strong: 1.05,
      // Not measured: Divisadero, San Agustín, Peñitas, Monarcas, La Torre, La Pila
      house: [[-16650, -7380], [-430, -5950], [2500, -3470], [13990, -12370], [-2420, -13610], [-16400, 4110]] // prettier-ignore
    },
    /* The evening: thermals as shares of the afternoon's (jungfrau-thermals.js, now()). rise: m/s of the glass-off over the sunniest slopes; it holds up to `full` m over the
       crest there and ends at `none`. calm: what is left of the bumps */
    EVENING = { strong: 0.62, wide: 1.5, tall: 0.75, rise: 2.3, full: 250, none: 650, calm: 0.3 };

  /* ---------- The two kinds of flight ---------- */
  const SKIES = [
      { key: 'day', name: 'Afternoon', sub: 'the race’s hour, thermals to 11,800 ft' },
      { key: 'evening', name: 'Evening', sub: 'the glass-off: smooth, gentle lift', hours: [18.2, 18.5] }
    ],
    sky = site => (SW.skyOf ? SW.skyOf(site) : null) || 'day',
    morning = site => SKIES.find(s => s.key === sky(site)).hours;

  function make(api, { site, height, water, cover, sun, square, strong = 1 }) {
    mapShore(water);
    const evening = () => sky(site) === 'evening';
    const slopes = SW.jungfrauAir.make({
      ...square,
      height,
      sun,
      cover,
      wind: (P, out, steady) => localWind(P, steady ? SW.wind.mean(P.y, out) : SW.wind.at(P.y, out))
    });
    /* The glass-off, on a grid: how much sun the slopes within WIDE m have had (their mean), and the height of the crests there */
    const STEP = 400,
      WIDE = 800,
      n = Math.round(square.size / STEP) + 1,
      warm = new Float32Array(n * n),
      crest = new Float32Array(n * n);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        let sum = 0,
          most = -1e9;
        for (let a = -WIDE; a <= WIDE; a += STEP)
          for (let b = -WIDE; b <= WIDE; b += STEP) {
            const x = square.x0 + i * STEP + a,
              z = square.z0 + j * STEP + b;
            sum += slopes.heatAt(x, z);
            most = Math.max(most, height(x, z));
          }
        warm[j * n + i] = smooth(0.05, 0.35, sum / 25);
        crest[j * n + i] = most;
      }
    const read = (F, x, z) => {
      const u = clamp((x - square.x0) / STEP, 0, n - 1.001),
        v = clamp((z - square.z0) / STEP, 0, n - 1.001),
        i = u | 0,
        j = v | 0,
        c = j * n + i;
      return lerp(lerp(F[c], F[c + 1], u - i), lerp(F[c + n], F[c + n + 1], u - i), v - j);
    };
    // How much of the glass-off there is: all of it in the evening picked in the menu; on a day with a clock (career mode) as the hour and the day have it (sim/day.js)
    const glow = () => (evening() ? 1 : SW.day.on ? SW.day.now.glass : 0);
    function glass(P, k) {
      const top = read(crest, P.x, P.z);
      const L =
        k *
        EVENING.rise *
        read(warm, P.x, P.z) *
        smooth(top + EVENING.none, top + EVENING.full, P.y) *
        smooth(5, 60, P.y - height(P.x, P.z));
      if (SW.liftDbg) SW.liftDbg.ridge += L; // (no thermal: src/sim/flight.js thermLift)
      return L;
    }
    // (in the evening the larger of the two: the slopes' own lift is part of the glass-off)
    const lift = P => {
      const own = slopes.lift(P),
        k = glow();
      return k ? own + Math.max(0, glass(P, k) - Math.max(0, own)) : own;
    };
    api.setLift(lift);
    const therm = SW.jungfrauThermals.make(api, {
      ...FIELD,
      spots: CLIMBS.map(([x, z, up, S, top], i) => ({ ...rooted(x, z, up), S, top, fresh: !i })),
      now: () => (evening() ? EVENING : { strong }),
      base: BASE,
      height,
      warmth: slopes.heatAt,
      water
    });
    api.setLift(P => therm.lift(P));
    return {
      info: slopes.info,
      heatAt: slopes.heatAt,
      turb: P => lerp(1, EVENING.calm, glow()) * (1 + slopes.turb(P)) - 1,
      lift,
      rivalThermals: therm.strongOnes,
      newFlight: therm.newFlight
    };
  }
  SW.valleAir = { windAtLaunch, BASE, CLIMBS, SKIES, LAKE, EVENING, sky, morning, localWind, lakeWind, make };
})();
