/* Site air: the parts of the lift that the two flying sites share: one-shot thermal pockets, cycling columns, cloud thermals, cumulus and
   their shadows, cloud streets, picking thermal sources, and the sun's place in the sky.
   Lookout and Henson's Gap each call SW.siteAir.make() once per world build and add their own places, numbers and mix (docs/PHYSICS.md).
   Uses: util/util.js (at load); world/cloud-air.js, sim/wind.js, sim/coring.js, render/cloud-shade.js (in flight); THREE. Load it before the worlds.
   Used by: world/worlds/lookout.js, world/worlds/hensons.js, world/worlds/valley-thermals.js.

   A thermal here is one of two kinds:
   - a pocket (thermal()): fixed source, builds and fades on a sin^2 cycle and drifts downwind as it ages;
   - a column (cycle() or slotState()): grows from the ground up, holds, dies from the ground up, and leans downwind with height.
   Every flight must repeat exactly from its seed, so the random draws have to stay in the same order: add new draws only at the end of a
   site's rollThermals(). The order of the multiplications matters too: another order rounds differently and the recorded test flights move. */
(function () {
  'use strict';
  const { clamp, lerp, smooth, monotone, makeRand } = SW.util;
  const level = () => (SW.wind ? SW.wind.level : 2); // the wind setting: 0 None .. 3 High
  const now = () => (SW.wind ? SW.wind.t : 0); // s, the weather's clock
  const meanWind = (y, out) => (SW.wind && SW.wind.mean ? SW.wind.mean(y, out) : out); // the steady wind at height y, m/s
  const windBox = () => ({ x: 0, z: 0, speed: 0 }); // for meanWind to write into: each use needs its own
  // Cloud base now, m above sea level: the height every thermal reaches (6,000 ft; in a Full day it climbs, src/sim/day.js), and the height the
  // middle of a full-grown cumulus is drawn at.
  const base = () => SW.day.now.base,
    cloudY = () => base() + SW.CLOUD.up;

  // Pocket sizes and strengths (the fields: thermal() below) that both sites use.
  const SPECS = {
    WEAK: { radius: [24, 12], strength: [0.22, 0.18], sinkRing: 0.7, cycleS: [70, 60], floor: 0.35 }, // broad weak spots off launch (~50 fpm)
    PUNCH: { radius: [9, 3], strength: [2.7, 0.9], sinkRing: 0.4, cycleS: [55, 40], floor: 0.55 }, // tiny punchy ones there (500+ fpm)
    FALSE: { radius: [16, 4], strength: 0.9, sinkRing: 0.45, cycleS: [60, 30], floor: 0.5 }, // false thermals on the ridge
    GAP: { radius: 22, strength: 1, sinkRing: 0.45, cycleS: [60, 30], floor: 0.5 }, // the false thermal in the gap
    OVER_LAUNCH: { radius: 130, strength: 1, sinkRing: 0.2, cycleS: 200, floor: 0.75 } // the big one over launch
  };

  /* The wind into the face of the ridge as a fraction of High wind (6 m/s), 0..1.2, for a brow at height rim (m) whose line slopes by sl: the
     steady wind plus a third of the gusts, so that the lift is steady. */
  function faceWindAt(rim) {
    const gusty = windBox(),
      steady = windBox();
    return sl => {
      if (!SW.wind || !SW.wind.at) return 0;
      const into = w => clamp((w.z - w.x * sl) / Math.sqrt(1 + sl * sl) / 6.0, 0, 1.4),
        g = into(SW.wind.at(rim, gusty)),
        s = into(SW.wind.mean(rim, steady));
      return Math.min(1.2, s + 0.35 * (g - s));
    };
  }

  /* Picks the sun for a soaring day between April and September, some time between noon and 2 pm Eastern Daylight Time, by NOAA's approximate
     solar position. Writes the date, hour, elevation and azimuth (degrees) to info, and the direction to dir ([x, y, z], game frame).
     lat, lon: the site, degrees; xCompass: the compass direction of the game's +x axis, degrees. */
  function rollSun(info, dir, lat, lon, xCompass) {
    const doy = (info.doy = 91 + Math.floor(Math.random() * 183)),
      hour = (info.hour = 12 + 2 * Math.random());
    const LAT = (lat * Math.PI) / 180,
      g = ((2 * Math.PI) / 365) * (doy - 1 + (hour + 4 - 12) / 24);
    const eq =
      229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const dec =
      0.006918 -
      0.399912 * Math.cos(g) +
      0.070257 * Math.sin(g) -
      0.006758 * Math.cos(2 * g) +
      0.000907 * Math.sin(2 * g) -
      0.002697 * Math.cos(3 * g) +
      0.00148 * Math.sin(3 * g);
    const tst = hour * 60 + eq + 4 * lon + 240,
      ha = ((tst / 4 - 180) * Math.PI) / 180;
    const el = Math.asin(clamp(Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(ha), -1, 1));
    const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(LAT) - Math.tan(dec) * Math.cos(LAT)) + Math.PI; // from north, clockwise
    info.elev = (el * 180) / Math.PI;
    info.az = (az * 180) / Math.PI;
    const h = Math.cos(el),
      b = az - (xCompass * Math.PI) / 180;
    dir[0] = h * Math.cos(b);
    dir[1] = Math.sin(el);
    dir[2] = h * Math.sin(b);
  }

  /* Where lifts overlap they do not simply add up: above a knee (3/4 of the ceiling) the total L is squeezed toward a ceiling that grows with
     height above the ground (agl, m): about 3.6 m/s low down to 6.2 m/s from 1,100 m, and 1 m/s lower near the brow (rimOff: m from it). */
  function liftCap(L, agl, rimOff) {
    if (L <= 0) return L;
    const nearR = smooth(600, 150, Math.abs(rimOff)) * smooth(1000, 350, agl);
    const cap = lerp(3.6, 6.2, smooth(150, 1100, agl)) - 1.0 * nearR,
      knee = 0.75 * cap;
    return L <= knee ? L : knee + (cap - knee) * Math.tanh((L - knee) / (cap - knee));
  }

  /* Is a column whose source is at x = from (m, ground at g0) too far along x from P to matter? A quick look before its shape is worked out: it goes
     by where the column has leaned to at P's height in the wind Vm, so a strong wind never cuts one off on its way up. */
  const ASIDE = 700; // m: more than the widest column and its ring of sink
  const aside = (P, from, g0, Vm, climb = 2.8) => Math.abs(P.x - from - (Vm.x * 0.3 * Math.max(0, P.y - g0)) / climb) > ASIDE;

  /* How far a column leans, [x, z] in m, between SW.cloudAir.REACH under cloud base and height y, for a climb rate (m/s). Lookout ends its lift
     past Point Park; near base it shifts that limit by this much, so that a thermal still working at REACH under base gets to its cloud.
     0 lower down. */
  const highWind = windBox(),
    high = [0, 0];
  function highLean(y, climb = 2.8) {
    const s = (0.3 * Math.max(0, y - (base() - SW.cloudAir.REACH))) / climb,
      Vm = s > 0 ? meanWind(y, highWind) : highWind;
    high[0] = s > 0 ? Vm.x * s : 0;
    high[1] = s > 0 ? Vm.z * s : 0;
    return high;
  }

  // The rotor low over a landing field: m = place in the field (1 = its edge, lzM), y and lzY in m. In direct proportion to the wind there.
  // In a Full day it is midday's rotor, made rougher or calmer by the hour (src/sim/day-wind.js), whatever wind blows down there.
  const lzWind = windBox();
  function lzRotor(m, y, lzY) {
    if (m >= 1.8 || y >= lzY + 220) return null;
    const speed = SW.day.on ? SW.wind.picked(lzY + 30) : meanWind(lzY + 30, lzWind).speed,
      inField = smooth(1.8, 1.1, m),
      low = smooth(lzY + 220, lzY + 45, y),
      rotor = 4 * clamp(speed / 1.7, 0, 1.6) * inField * low;
    return SW.day.on ? SW.dayWind.fieldRotor(rotor, inField * low) : rotor;
  }

  // Lift over the landing field (m/s) by height above it (m): none below 200 ft, a nuisance to 500 ft, enough to climb out from 700 ft,
  // strongest at 1,500 ft and gone by 2,000 ft.
  const LZ_PROF = monotone([
    [61, 0],
    [100, 0.5],
    [152, 1.2],
    [213, 2.4],
    [300, 2.8],
    [457, 3.3],
    [520, 2.2],
    [610, 0]
  ]);
  // ag: height above the field, m; m: place in the field (lzM). The column widens a little with height.
  const LZ_TURN = { starts: 0.1, stops: 0.15 }; // (open valley: it starts early in a Full day and is among the last, src/sim/day-lift.js)
  function lzLift(ag, m) {
    const wide = 1.5 + 0.5 * smooth(61, 457, ag);
    return m < wide && ag > 61 && ag < 610 ? LZ_PROF(ag) * smooth(wide, wide - 0.5, m) * SW.dayLift.works(LZ_TURN) : 0;
  }

  // Where a column f is at time t: up for the share on of its cycle f.T (0..1). life: strength 0..1 (in a Full day less by the hour, day-lift.js);
  // top, bot: how far up it has grown and died.
  function cycle(f, t, on = 0.65) {
    const a = ((t + f.ph) % f.T) / f.T;
    f.a = a;
    f.done = a / on; // (how far it is through its working time: the stage of its cloud, cloud-air.js)
    f.on = a < on && f.S > 0;
    f.life = smooth(0, 0.1, a) * smooth(on, on - 0.1, a) * SW.dayLift.works(f);
    f.top = smooth(0, 0.15, a);
    f.bot = smooth(on - 0.1, on, a);
    return f;
  }
  /* The shape of column f, centred at [cx, cz] there, at P: false outside it, else col.core (1 in the core .. 0 at R, sink of sinkK in the ring out to 1.6 R) and col.lo,
     col.hi (0..1: inside the part between its bottom and its top). coreK: full strength out to this share of R. top: m, where it ends.
     R: f.R, narrower in the morning of a Full day and wider in its evening. */
  const col = { core: 0, lo: 0, hi: 0 };
  function columnShape(f, P, [cx, cz], top, coreK, sinkK) {
    const dx = P.x - cx,
      dz = P.z - cz,
      R = f.R * SW.day.now.width,
      d2 = dx * dx + dz * dz;
    if (d2 > 2.56 * R * R) return false;
    const u = Math.sqrt(d2) / R;
    col.core = u <= 1 ? smooth(1, coreK, u) : -sinkK * Math.pow(Math.sin((Math.PI * (u - 1)) / 0.6), 2);
    live(f, f.g0, top + 40, P.y);
    feelEdge(u, f.S * f.life, col.lo * col.hi);
    SW.coring.note(f, cx, cz, R, f.S * f.life * col.lo * col.hi, u);
    return true;
  }
  // col.lo, col.hi for a column from ground g to top (m), grown to f.top and died to f.bot (0..1).
  function live(f, g, top, y) {
    const yt = g + (top - g) * f.top,
      yb = g + (top - g) * f.bot - 30;
    col.lo = smooth(yb - 40, yb + 40, y);
    col.hi = smooth(yt + 40, yt - 60, y);
  }

  // A Full day: notes how close to the edge of a thermal the point is that the lift was asked for (u: radii from its middle; climb: m/s in its
  // core; there: 0 above or below it .. 1 well inside its height), for src/sim/flight.js, as the parts of the lift are noted.
  function feelEdge(u, climb, there) {
    if (!SW.day.on) return;
    const D = SW.liftDbg;
    D.edge = Math.max(D.edge || 0, SW.dayLift.nearEdge(u, climb) * there);
  }

  /* The air tools for one build of a site. What the site gives:
       api        the engine's builder tools (engine-world.js)
       seed       the first thermal layout's seed
       sunDir     [x, y, z] toward the sun
       cover      (x, z, out): the land cover weights into out: woods, fields, towns, water
       surface    (sunK, sum, total): heat of the ground from how squarely the sun hits it and the weighted land cover (sum / total)
       heatK      (x, z): how much the sun changes a thermal's strength there, about 0.7 .. 1.3
       lowK       (x, z): 1 on the valley floor .. 0 on the mountain tops (thermals lean toward low ground)
       leanS      (height, climb): seconds of drift for a column at a height (m) above its source, for a climb rate (m/s): 0.3 x height / climb
       cloudSpot  (o, h): where cloud thermals start: sets o.x and o.z from h(1), h(2), h(7) (0..1)
       cloudN     how many cloud thermals
       cloudGrow  [m, m]: the heights between which a cloud thermal gets from 3/4 to full strength */
  function make({ api, seed, sunDir, cover, surface, heatK, lowK, leanS, cloudSpot, cloudN, cloudGrow }) {
    const { gridH } = api;
    let draw = makeRand(seed),
      SALT = 0; // the pattern of the cycling thermals: a new one every flight
    const rand = () => draw(); // the thermal layout's random numbers, 0..1
    const between = (a, b) => lerp(a, b, draw());
    const hash = (a, b) => {
      const v = Math.sin((a + SALT) * 127.1 + b * 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    const sunLen = Math.hypot(sunDir[0], sunDir[1], sunDir[2]),
      SUNV = sunDir.map(v => v / sunLen);

    /* How hard the sun bakes the ground at (x, z), about 1 for flat open ground: slopes turned to the sun get more; fields and towns heat
       best, woods less, water hardly at all. sun: [x, y, z] toward it. */
    const cov = [0, 0, 0, 0];
    function sunHeat(x, z, sun = SUNV) {
      const e = 12, // m, half the span the slope is measured over
        gx = (gridH(x + e, z) - gridH(x - e, z)) / (2 * e),
        gz = (gridH(x, z + e) - gridH(x, z - e)) / (2 * e);
      const sunK = clamp((-gx * sun[0] + sun[1] - gz * sun[2]) / Math.sqrt(1 + gx * gx + gz * gz) / sun[1], 0.3, 1.6); // vs flat ground
      cover(x, z, cov);
      const total = cov[0] + cov[1] + cov[2] + cov[3] || 1;
      return surface(sunK, 0.85 * cov[0] + 1.1 * cov[1] + 1.2 * cov[2] + 0.2 * cov[3], total);
    }

    /* ---------- Pockets ---------- */
    const weak = [], // broad weak spots off launch
      pockets = [], // punchy false thermals off launch
      therm = [], // everything over the valley and the ridge, the big ones included
      big = []; // the wide approach thermals
    // Lift (fraction of core strength) at squared distance d2 from the centre: full in the inner 45%, nothing at R, sink from R to 2.2 R.
    function pocket(d2, R, sink) {
      const u2 = d2 / (R * R);
      if (u2 >= 4.84) return 0;
      if (u2 <= 1) return smooth(1, 0.45, Math.sqrt(u2));
      const w = Math.sin((Math.PI * (Math.sqrt(u2) - 1)) / 1.2);
      return -sink * w * w;
    }
    // The same for a big thermal: full to 70% of R, sink out to 1.6 R.
    function bigCore(d2, R, sink) {
      if (d2 > 2.56 * R * R) return 0;
      const u = Math.sqrt(d2) / R,
        k = u <= 1 ? smooth(1, 0.7, u) : -Math.pow(Math.sin(Math.PI * Math.min(1, (u - 1) / 0.6)), 2);
      return k > 0 ? k : k * sink;
    }
    // Each pocket slowly builds, peaks and fades. Wind (wsp, m/s) takes the floor away, so a drifting pocket has faded out before it re-forms
    // over its source.
    function life(th, t, wsp) {
      const s = Math.sin(Math.PI * (((t + th.ph) % th.T) / th.T)),
        fl = th.floor * smooth(1.5, 0.3, wsp || 0);
      return fl + (1 - fl) * s * s;
    }
    /* One pocket at (x, z), m. kind: 'weak' | 'punch' | 'hot' | 'gen' | 'big' picks how its lift is shaped with height (pocketLift).
       k multiplies its strength. spec holds the numbers, each fixed or [least, spread] for a random one:
         radius    m: the lifting core; a ring of sink lies outside it
         strength  climb in the core, m/s, before the sun's heating (heatK) scales it
         sinkRing  how strong the sink ring is, as a fraction of the core's climb
         cycleS    s: about half its life; it builds, peaks and fades over 2 x cycleS
         floor     0..1: how much lift is left between cycles in calm air
       The returned object has the short names the lift code reads. */
    const pickNumber = v => (Array.isArray(v) ? v[0] + v[1] * draw() : v);
    function thermal(kind, x, z, spec, k = 1) {
      const R = pickNumber(spec.radius),
        S = k * pickNumber(spec.strength) * heatK(x, z),
        cycleS = pickNumber(spec.cycleS);
      return { x, z, R, S, kind, sink: spec.sinkRing, T: cycleS * 2, ph: draw() * cycleS * 2, floor: spec.floor };
    }
    // Puts up to n big thermals where spot() says, each more than apart (m) from the others (200 tries).
    function addBig(n, spec, spot, apart = 0) {
      for (let k = 0, tries = 0; k < n && tries < 200; tries++) {
        const p = spot();
        if (!big.every(q => Math.hypot(q.x - p.x, q.z - p.z) > apart)) continue;
        big.push(thermal('big', p.x, p.z, spec));
        k++;
      }
    }
    // n pockets around (x, z), scattered over width m. k: strength factor.
    function scatter(kind, n, x, z, width, spec, k) {
      for (let i = 0; i < n; i++) therm.push(thermal(kind, x + (draw() - 0.5) * width, z + (draw() - 0.5) * width, spec, k));
    }
    // The patchy air right off launch: [how many, x0, x1] weak spots and punchy pockets, on the slope below the brow (rimZ).
    function rollLaunchAir(rimZ, [weakN, w0, w1], [punchN, p0, p1]) {
      for (let n = 0; n < weakN; n++) {
        const x = between(w0, w1),
          r = -30 + Math.pow(draw(), 1.4) * 560;
        weak.push(thermal('weak', x, rimZ(x) - r, SPECS.WEAK));
      }
      for (let n = 0; n < punchN; n++) {
        const x = between(p0, p1),
          r = 30 + draw() * 620;
        pockets.push(thermal('punch', x, rimZ(x) - r, SPECS.PUNCH));
      }
    }
    // The big thermal over launch (on the brow at z, m) with its base at y0: only reachable by riding the ridge lift up to it.
    function addOverLaunch(z, y0) {
      big.push({ ...thermal('big', 0, z, SPECS.OVER_LAUNCH), y0 });
    }
    // The biggest groups of 3 or more houses in 160 m squares: { x, z: summed positions, n: how many }, biggest first.
    function houseClumps(houses, most) {
      const cells = new Map();
      houses.forEach(h => {
        const k = Math.floor(h.x / 160) + ',' + Math.floor(h.z / 160),
          c = cells.get(k) || { x: 0, z: 0, n: 0 };
        c.x += h.x;
        c.z += h.z;
        c.n++;
        cells.set(k, c);
      });
      return [...cells.values()]
        .filter(c => c.n >= 3)
        .sort((a, b) => b.n - a.n)
        .slice(0, most);
    }
    // Strength by altitude: points [m above sea level, m/s], fading out over the last soft metres under cloud base.
    function heightCap(points, soft) {
      const prof = monotone(points),
        y0 = points[0][0],
        y1 = points[points.length - 1][0];
      return y => (y >= base() ? 0 : prof(clamp(y, y0, y1)) * smooth(base(), base() - soft, y));
    }
    // The same for the big thermals: 1.6 m/s at y0 to 2.4 m/s from rise metres higher.
    const bigHeightCap = (y0, rise, soft) => y =>
      y >= base() ? 0 : lerp(1.6, 2.4, clamp((y - y0) / rise, 0, 1)) * smooth(base(), base() - soft, y);

    // The patchy air near launch (8 to 360 m above the ground), added to the running total L: the weak spots and the punchy pockets.
    function launchAirLift(L, P, t, agl, wallK) {
      if (agl <= 8 || agl >= 360) return L;
      const eW = smooth(12, 50, agl) * smooth(330, 210, agl) * wallK,
        eP = smooth(15, 60, agl) * smooth(260, 160, agl) * wallK;
      const near = (list, k, reach2) => {
        for (const w of list) {
          const dx = P.x - w.x,
            dz = P.z - w.z,
            d2 = dx * dx + dz * dz;
          if (d2 < reach2) L += k * w.S * life(w, t) * pocket(d2, w.R, w.sink) * SW.dayLift.works(w);
        }
      };
      near(weak, eW, 7000);
      near(pockets, eP, 900);
      return L;
    }
    /* The valley pockets and the big thermals (therm) at P. Sums are capped where pockets overlap. Returns { big, small }, m/s: the big
       approach thermals and the rest. caps: { gen, hot, big }: strength by altitude (heightCap); drift(th, age): seconds of wind drift from
       the source; fade(th, age, Vm): extra weakening, 0..1; extra(cap): more generic lift, as a fraction of the cap. */
    const pw = windBox(),
      sums = { big: 0, small: 0 };
    function pocketLift(P, t, agl, caps, drift, fade, extra) {
      sums.big = sums.small = 0;
      const cap = caps.gen(P.y);
      if (cap <= 0) return sums;
      const hc = caps.hot(P.y),
        widen = (1 + 0.15 * clamp((P.y - 300) / 1100, 0, 1)) * SW.day.now.width, // pockets broaden a little with height
        Vm = meanWind(P.y, pw);
      let pos = 0,
        neg = 0,
        hpos = 0,
        hneg = 0,
        bpos = 0,
        bneg = 0;
      for (const th of therm) {
        const age = (t + th.ph) % th.T,
          dr = drift(th, age),
          R = th.R * widen,
          cx = th.x + Vm.x * dr,
          cz = th.z + Vm.z * dr,
          dx = P.x - cx,
          dz = P.z - cz,
          d2 = dx * dx + dz * dz;
        if (d2 > 4.84 * R * R) continue;
        if (th.y0 && P.y < th.y0) continue; // a thermal with a base (over launch)
        const k = fade(th, age, Vm) * (th.y0 ? smooth(th.y0, th.y0 + 50, P.y) : 1) * th.S * life(th, t, Vm.speed),
          works = SW.dayLift.works(th),
          v = k * (th.kind === 'big' ? bigCore(d2, R, th.sink) : pocket(d2, R, th.sink)) * works;
        SW.coring.note(th, cx, cz, R, k * works * (th.kind === 'big' ? caps.big(P.y) : th.kind === 'hot' ? hc : cap), Math.sqrt(d2) / R);
        if (th.kind === 'big') {
          feelEdge(Math.sqrt(d2) / R, 2 * th.S * life(th, t, Vm.speed) * SW.dayLift.works(th), 1);
          if (v > 0) bpos += v;
          else bneg += v;
        } else if (th.kind === 'hot') {
          if (v > 0) hpos += v;
          else hneg += v;
        } else if (v > 0) pos += v;
        else neg += v;
      }
      if (extra) pos += extra(cap);
      sums.big = (Math.min(bpos, 1) + Math.max(bneg, -0.5)) * caps.big(P.y) * smooth(5, 60, agl);
      sums.small =
        (Math.min(pos, 1) * cap + Math.max(neg, -0.5) * cap + Math.min(hpos, 1) * hc + Math.max(hneg, -0.5) * hc) * smooth(15, 220, agl); // (weaker right near the ground)
      return sums;
    }

    /* ---------- Columns ---------- */
    /* A slot runs two staggered columns (sl.inst, j = 0 or 1), so one is always up; each new cycle takes the hottest of three spots. kind:
         seeds       [slot, instance] steps for the hash, so that kinds of slots differ
         on, off     the column fades from off to on (shares of the cycle); born, up: full strength and full height by then
         spot        (h, q, sl): [x, z, chance] of try q (0..2); h(n) gives fixed random numbers for the cycle
         size        (o, h, sl): sets o.S (m/s) and o.R (m) from the spot
       sl.starts, sl.stops: its turn in a Full day (src/sim/day-lift.js) */
    function slotState(sl, j, t, kind) {
      const o = sl.inst[j],
        tt = t + sl.ph + j * sl.T * 0.5,
        k = Math.floor(tt / sl.T),
        a = (tt - k * sl.T) / sl.T;
      o.a = a;
      o.src = sl; // (whose cycle it is: sim/thermal-ride.js)
      o.on = a < kind.on;
      o.done = a / kind.on;
      o.life = smooth(0, kind.born, a) * smooth(kind.on, kind.off, a) * SW.dayLift.works(sl);
      o.top = smooth(0, kind.up, a);
      o.bot = smooth(kind.off, kind.on, a);
      if (o.kc !== k || o.salt !== SALT) {
        o.kc = k;
        o.salt = SALT;
        const h = q => hash(sl.i * kind.seeds[0] + j * kind.seeds[1] + q, k);
        let hottest = -1;
        for (let q = 0; q < 3; q++) {
          const [x, z, chance] = kind.spot(h, q, sl),
            v = sunHeat(x, z) + chance;
          if (v > hottest) {
            hottest = v;
            o.x = x;
            o.z = z;
          }
        }
        o.g0 = gridH(o.x, o.z);
        kind.size(o, h, sl);
      }
      return o;
    }
    // Ridge thermals: n slots on the slope below the brow (rimZ), x0 to x1 m along the ridge. Returns { slots, state(slot, j, t), roll() }.
    // In a Full day the face warms up last: the first of them starts shortly before 1 PM. They are the last to stop, too (src/sim/day-lift.js).
    function ridgeSlots(n, x0, x1, rimZ) {
      const times = sl => {
        sl.T = 600 + draw() * 240;
        sl.ph = draw() * 900;
        return sl;
      };
      const slots = Array.from({ length: n }, (_, i) => times({ i, inst: [{}, {}], starts: 0.68 + 0.06 * i, stops: 0.02 + 0.1 * i }));
      const kind = {
        seeds: [13.1, 5.7],
        on: 0.7,
        off: 0.6,
        born: 0.1,
        up: 0.14,
        spot: (h, q) => {
          const x = lerp(x0, x1, h(1 + 10 * q));
          return [x, rimZ(x) - (50 + 170 * h(2 + 10 * q)), 0.25 * h(8 + 10 * q)];
        },
        size: (o, h) => {
          o.S = (2.7 + 0.8 * h(3)) * heatK(o.x, o.z);
          o.R = 85 + 45 * h(4);
        }
      };
      return { slots, state: (sl, j, t) => slotState(sl, j, t, kind), roll: () => slots.forEach(times) };
    }
    // Where a column's centre is at height y: it leans downwind. climb: m/s, how fast its air rises (slower leans more).
    function lean(f, y, Vm, climb) {
      const s = leanS(Math.max(0, y - f.g0), climb);
      return [f.x + Vm.x * s, f.z + Vm.z * s];
    }
    // columnShape() for a column that leans with the wind Vm.
    const inColumn = (f, P, Vm, top, coreK, sinkK, climb) => columnShape(f, P, lean(f, P.y, Vm, climb), top, coreK, sinkK);

    /* ---------- Cumulus and their shadows ---------- */
    const BRIGHT = 1.3; // how white a cumulus is
    const shadowers = []; // every cumulus's shadow: { x, z, r, op }, drawn by the ground, canopy and tree shaders (render/cloud-shade.js)
    // Soft puffs in one material, extra bright and without fog so that you can see them from launch.
    const puffMaterial = (opacity, bright) => {
      const mat = new THREE.SpriteMaterial({ map: api.cloudTex, transparent: true, opacity, depthWrite: false, fog: false });
      mat.color.setScalar(bright);
      return mat;
    };
    /* A cumulus of n puffs, s0 to s0 + s1 m wide (flat: height / width), in a box of sx x sy x sz m. rnd: its random numbers.
       Returns { grp, mat, cs: its shadow, air: what it does to the air (cloud-air.js) }. */
    function cloudGroup(n, s0, s1, sx, sy, sz, flat = 0.58, rnd = rand) {
      const c = { grp: new THREE.Group(), mat: puffMaterial(0, BRIGHT), cs: { x: 0, z: 0, r: 1, op: 0 }, air: null },
        puffs = [];
      for (let j = 0; j < n; j++) {
        const sp = new THREE.Sprite(c.mat),
          size = s0 + rnd() * s1;
        sp.scale.set(size, size * flat, 1);
        sp.position.set((rnd() - 0.5) * sx, (rnd() - 0.1) * sy, (rnd() - 0.5) * sz);
        puffs.push([sp.position.x, sp.position.z, size / 2]);
        c.grp.add(sp);
      }
      c.air = SW.cloudAir.make(puffs);
      api.add(c.grp);
      shadowers.push(c.cs);
      return c;
    }
    // Sets shadow s of radius r (m) and darkness op (0..1) from a cloud at (x, z), followed down the sun's rays to the ground.
    function castShadow(s, x, z, r, op) {
      s.op = 0;
      if (op <= 0.005 || !SW.FEAT.cloudShadows) return;
      // The sun of midday, or where it stands now in a Full day. (A low sun throws no shadow farther than five times the cloud's height)
      const [sx, sy, sz] = SW.day.on ? api.SUN_DIR.toArray() : SUNV,
        up = (cloudY() - gridH(x, z)) / Math.max(0.2, sy);
      s.x = x - sx * up;
      s.z = z - sz * up;
      s.r = r;
      s.op = op;
    }
    /* Puts cloud c over (x, z) on cloud base, sc wide and `high` high for its width (shares of full: cloudAir.look()). In a Full day clouds are
       small in the morning and flat in the evening (`cloud` and `tall` in src/sim/day.js). Returns the size it has now. */
    function placeCloud(c, x, z, sc, high) {
      const { cloud, tall } = SW.day.now,
        size = sc * cloud;
      c.grp.position.set(x, base() + SW.CLOUD.up * size * tall * high, z);
      c.grp.scale.set(size, size * tall * high, size);
      return size;
    }
    // Shows cloud c over the column f, grown to k (0..1); size: m across when full. K: how strong the wind lets such columns be (0..1.2).
    function showColumnCloud(c, f, k, Vm, climb, size, K) {
      c.grp.visible = k > 0.01;
      c.cs.op = 0;
      c.air.k = 0;
      if (!c.grp.visible) return;
      const [x, z] = lean(f, cloudY(), Vm, climb),
        { wide, tall, solid, bright } = SW.cloudAir.look(f.done),
        sc = placeCloud(c, x, z, wide * (0.6 + 0.4 * k), tall);
      c.mat.opacity = 0.95 * k * solid;
      c.mat.color.setScalar(BRIGHT * bright);
      SW.cloudAir.set(c.air, x, z, sc, k, f.S * f.life * K, f.R * SW.day.now.width, leanS(1, climb), 0, SW.day.now.tall * tall);
      SW.cloudAir.age(c.air, f.done, f.S * K * SW.day.now.strength);
      castShadow(c.cs, x, z, size * sc * 0.5, k);
    }
    // How grown the cloud over a column is, 0..1: it shows from born and shrinks from full to gone (shares of the column's cycle).
    // source: what has the column's turn in a Full day (o itself, or the slot it belongs to).
    const cloudK = (o, full = 0.57, gone = 0.65, born = 0.08, source = o) =>
      o.on ? smooth(born, born + 0.08, o.a) * smooth(gone, full, o.a) * SW.dayLift.cloud(source) : 0;

    /* ---------- Cloud thermals: the strongest lift, under cumulus ----------
       Each forms over a trigger point, grows, drifts with the wind and decays over 9-13 min; then a new one forms somewhere else. About a third
       are disconnected: only broken lift below 250-450 m above the ground. */
    const DRIFT = 0.5, // the share of the wind they drift with
      upslope = () => 1.2 * [0.08, 0.6, 1, 1, 1][level()]; // m/s toward the ridge: almost none in calm air
    const cloudTimes = c => {
      c.T = 540 + draw() * 240;
      c.ph = draw() * 780;
      return c;
    };
    // Their turns in a Full day (src/sim/day-lift.js): they drift from the valley up to the mountain, so they come in the second half of the line.
    const turn = (i, first, last) => lerp(first, last, i / (cloudN - 1)),
      clouds = Array.from({ length: cloudN }, (_, i) => cloudTimes({ i, st: {}, starts: turn(i, 0.5, 0.9), stops: turn(i, 0.9, 0.2) }));
    // Where and how strong cloud c's cycle is. top, bot: the column forms from the ground up over the first 35% and dies from the ground up over
    // the last 35%; f: the cloud's own size, 0..1.
    function cloudState(c, t) {
      const tt = t + c.ph,
        k = Math.floor(tt / c.T),
        o = c.st;
      o.src = c; // (whose cycle it is: sim/thermal-ride.js)
      o.age = tt - k * c.T;
      o.a = o.age / c.T;
      o.top = smooth(0, 0.35, o.a);
      o.bot = smooth(0.65, 1, o.a);
      o.f = smooth(0.3, 0.42, o.a) * smooth(1, 0.9, o.a);
      o.done = lerp(-0.25, 1, o.a); // (its cloud shows from 0.3 of the cycle on, and that is 0.125 here)
      o.S0 = 0.75 + 0.25 * Math.sin(Math.PI * o.a);
      if (o.kc !== k || o.salt !== SALT) {
        o.kc = k;
        o.salt = SALT;
        const h = j => hash(c.i * 7.3 + j, k);
        cloudSpot(o, h);
        o.S = (3.3 + 0.9 * h(3)) * heatK(o.x, o.z);
        o.R = 170 + 60 * h(4);
        o.dis = h(5) < 0.35;
        o.yU = o.dis ? 250 + 200 * h(6) : 60;
      }
      return o;
    }
    // Where the column of cloud thermal o has drifted to in wind Vm: [x, z].
    const drifted = (o, Vm) => [o.x + Vm.x * o.age * DRIFT, o.z + (Vm.z * DRIFT + upslope()) * o.age];
    const cw = windBox();
    // The cloud thermals' lift at P, m/s. Call it from 15 m above the ground (agl).
    function cloudLift(P, t, agl) {
      const top = smooth(base() + 80, base() - 60, P.y) * lerp(0.75, 1, smooth(cloudGrow[0], cloudGrow[1], P.y)); // (to base: the engine fades it out under the cloud)
      if (top <= 0) return 0;
      const Vm = meanWind(P.y, cw),
        ground = P.y - agl;
      let L = 0;
      for (const c of clouds) {
        const o = cloudState(c, t);
        if (o.top <= 0 || o.bot >= 1) continue;
        const [cx, cz] = drifted(o, Vm),
          dx = P.x - cx,
          dz = P.z - cz,
          R = o.R * SW.day.now.width,
          d2 = dx * dx + dz * dz;
        if (d2 > 2.56 * R * R) continue;
        const u = Math.sqrt(d2) / R,
          core = u <= 1 ? smooth(1, 0.55, u) : -0.25 * Math.pow(Math.sin((Math.PI * (u - 1)) / 0.6), 2);
        const low = o.dis ? lerp(0.15 * (0.5 + 0.5 * Math.sin(t * 1.7 + c.i * 3)), 1, smooth(o.yU, o.yU + 100, agl)) : smooth(20, 90, agl);
        live(o, ground, base() + 60, P.y);
        const works = SW.dayLift.works(c);
        feelEdge(u, o.S * works, col.lo * col.hi);
        SW.coring.note(o, cx, cz, R, o.S * o.S0 * low * top * col.lo * col.hi * works, u);
        L += o.S * o.S0 * core * low * top * col.lo * col.hi * works;
      }
      return L;
    }
    // Moves and fades the cumulus (from cloudGroup, in the order of clouds) over the cloud thermals, the middle a little downwind of the core.
    const cw2 = windBox();
    function showCloudThermals(groups, t) {
      const Vm = meanWind(base(), cw2);
      groups.forEach((c, i) => {
        const o = cloudState(clouds[i], t),
          [cx, cz] = drifted(o, Vm),
          k = SW.dayLift.cloud(clouds[i]), // (how much of it there is at this hour of a Full day)
          { wide, tall, solid, bright } = SW.cloudAir.look(o.done),
          grown = wide * (0.6 + 0.4 * o.f),
          fwd = SW.cloudAir.ahead(Vm.speed, c.air.R * grown * SW.day.now.cloud),
          x = cx + (Vm.speed > 0 ? Vm.x / Vm.speed : 0) * fwd,
          z = cz + (Vm.speed > 0 ? Vm.z / Vm.speed : 0) * fwd;
        const sc = placeCloud(c, x, z, grown, tall);
        SW.cloudAir.set(
          c.air,
          x,
          z,
          sc,
          o.f * k,
          o.S * o.S0 * o.f * SW.dayLift.works(clouds[i]),
          o.R * SW.day.now.width,
          0,
          fwd,
          SW.day.now.tall * tall
        );
        SW.cloudAir.age(c.air, o.done, o.S * SW.day.now.strength);
        c.mat.opacity = smooth(0, 0.25, o.f) * k * solid;
        c.mat.color.setScalar(BRIGHT * bright);
        castShadow(c.cs, x, z, 620 * sc * 0.5, smooth(0, 0.35, o.f) * k);
      });
    }

    /* ---------- Cloud streets ----------
       Lines of cumulus along the wind at cloud base: a band of lift under each (350 m either side, 1.8-2.8 m/s, strongest under the puffs) and
       sink between them (0.9-1.4 m/s). Most days have none, some one or two; on about 1 day in 12 with Medium or High wind the sky is mostly
       streets. centre: [x, z] of the country they lie over; spread: m, how far a lone street can lie from it; calm(rnd, seed): takes ordinary
       thermals away on a street day. */
    function streets(centre, spread, calm) {
      const ST = { day: 'none', list: [], dx: 0, dz: 1 }, // dx, dz: along the wind
        WIDE = 350,
        LEN = 9000,
        PUFFS = 0.92, // how solid their puffs are
        STREET_STAGE = 0.6, // their clouds are built ones (cloud-air.js, STAGE): no cloud suck
        TURN = { starts: 0.7, stops: 0.5 }, // in a Full day they line up after 1 PM and break up after 4 (src/sim/day-lift.js)
        w = windBox(),
        groups = [];
      // Points ST along the wind; null (no streets) under 1.5 m/s.
      function wind() {
        const V = meanWind(base() - 200, w);
        if (V.speed < 1.5) return null;
        ST.dx = V.x / V.speed;
        ST.dz = V.z / V.speed;
        return V;
      }
      function roll(seed) {
        const rr = makeRand((seed ^ 0x51ee7) >>> 0),
          wl = level(),
          d = rr();
        ST.day = wl === 0 ? 'none' : d < 0.08 && wl >= 2 ? 'streets' : d < 0.4 ? 'some' : 'none';
        ST.list = [];
        if (!wind()) ST.day = 'none';
        if (ST.day !== 'none') {
          const all = ST.day === 'streets',
            span = 3000 * (0.87 + 0.26 * rr()), // m between two streets
            n = all ? 8 : 1 + (rr() < 0.4 ? 1 : 0),
            c0 = centre[0] * -ST.dz + centre[1] * ST.dx, // across the wind
            first = all ? c0 - span * 3.5 + span * rr() : c0 + (rr() - 0.5) * spread;
          for (let i = 0; i < n; i++)
            ST.list.push({ c: first + i * span, S: 1.8 + 1.0 * rr(), sink: 0.9 + 0.5 * rr(), ph: rr() * 100, half: span / 2 });
          if (all) calm(rr, seed);
        }
        // the puffs you see (and their shadows): rebuilt for the day
        groups.forEach(g => {
          if (g.grp.parent) g.grp.parent.remove(g.grp);
          g.mat.dispose();
          g.cs.forEach(c => {
            const i = shadowers.indexOf(c);
            if (i >= 0) shadowers.splice(i, 1);
          });
          g.air.forEach(q => SW.cloudAir.list.splice(SW.cloudAir.list.indexOf(q.c), 1));
        });
        groups.length = 0;
        ST.list.forEach(st => {
          const grp = new THREE.Group(),
            mat = puffMaterial(PUFFS, 1.25),
            g = { st, grp, mat, cs: [], air: [] };
          for (let a = -LEN; a <= LEN; a += 420) {
            const k = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(a / 700 + st.ph));
            if (k < 0.62 && rr() < 0.5) continue; // gaps in the line
            const puffs = [];
            for (let q = 0; q < 3; q++) {
              const sp = new THREE.Sprite(mat),
                size = (260 + rr() * 220) * k;
              sp.scale.set(size, size * 0.55, 1);
              sp.position.set(a + (rr() - 0.5) * 200, (rr() - 0.2) * 90, (rr() - 0.5) * 260);
              puffs.push([sp.position.x - a, sp.position.z, size / 2]);
              grp.add(sp);
            }
            g.air.push({ a, c: SW.cloudAir.make(puffs, false) }); // (no side lift: the wind blows along the line)
            if (Math.round(a / 420) % 2 === 0) {
              const c = { x: 0, z: 0, r: 1, op: 0, a, k };
              shadowers.push(c);
              g.cs.push(c);
            }
          }
          api.add(grp);
          groups.push(g);
        });
      }
      // How strong street st is a m along its line now, m/s: strongest under the puffs, which drift along it with the wind.
      const streetLift = (st, a) => st.S * (0.55 + 0.45 * (0.5 + 0.5 * Math.sin((a - w.speed * 0.6 * now()) / 700 + st.ph)));
      // Lift (+) or sink (-) from the streets at P, m/s.
      function lift(P) {
        const V = ST.list.length ? wind() : null,
          works = SW.dayLift.works(TURN);
        if (!V || !works) return 0;
        const agl = P.y - gridH(P.x, P.z);
        if (agl < 60 || P.y > base() + 120) return 0;
        const c = P.x * -ST.dz + P.z * ST.dx,
          a = P.x * ST.dx + P.z * ST.dz;
        let best = null,
          bd = 1e9;
        for (const st of ST.list) {
          const d = Math.abs(c - st.c);
          if (d < bd) {
            bd = d;
            best = st;
          }
        }
        if (Math.abs(a) > LEN + 1500) return 0;
        const endK = smooth(LEN + 1500, LEN, Math.abs(a)),
          top = smooth(base() + 120, base() - 100, P.y); // (at base the street's clouds take over)
        if (bd < WIDE) {
          // under the street: the puffs drift along it with the wind
          const puff = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin((a - V.speed * 0.6 * now()) / 700 + best.ph));
          return best.S * puff * (1 - (bd / WIDE) ** 2) * smooth(80, 450, agl) * top * endK * works;
        }
        const lone = ST.list.length === 1,
          half = lone ? 1300 : best.half; // (a lone street has sink only beside it)
        if (bd > half) return 0;
        const f = clamp((bd - WIDE) / (half - WIDE), 0, 1); // 0 at the street's edge .. 1 half way to the next (or 1.3 km out from a lone one)
        return -best.sink * (lone ? Math.sin(Math.PI * f) : Math.sin((Math.PI / 2) * f)) * smooth(60, 250, agl) * top * endK * works;
      }
      // Every frame: the puffs sit at cloud base along each line, with their shadows on the ground.
      function show() {
        if (!groups.length) return;
        const k = wind() ? SW.dayLift.cloud(TURN) : 0,
          on = k > 0.01,
          works = SW.dayLift.works(TURN);
        for (const g of groups) {
          g.grp.visible = on;
          if (on) {
            g.grp.position.set(-ST.dz * g.st.c, cloudY(), ST.dx * g.st.c);
            g.grp.rotation.set(0, Math.atan2(ST.dx, ST.dz) - Math.PI / 2, 0); // the sprites' local x runs along the wind
            g.mat.opacity = PUFFS * k;
          }
          for (const { a, c } of g.air) {
            SW.cloudAir.turn(c, ST.dx, ST.dz);
            SW.cloudAir.set(c, ST.dx * a - ST.dz * g.st.c, ST.dz * a + ST.dx * g.st.c, 1, on ? k : 0, streetLift(g.st, a) * works, WIDE, 0);
            SW.cloudAir.age(c, STREET_STAGE, (streetLift(g.st, a) * works) / SW.cloudAir.WEAK.share); // (as strong as the street itself, up to WEAK.most)
          }
          for (const c of g.cs)
            castShadow(c, -ST.dz * g.st.c + ST.dx * c.a, ST.dx * g.st.c + ST.dz * c.a, 260 * c.k, on ? 0.55 * c.k * k : 0);
        }
      }
      return { ST, WIDE, LEN, wind, roll, lift, show, works: () => SW.dayLift.works(TURN) };
    }

    /* ---------- Picking thermal sources ----------
       For the thermals along the cross-country routes: where to put them, leaning toward the hottest and lowest ground. All draw from rnd, so
       the order of the calls matters. apart: m between the sources of one pick().
         spot(x0, x1, zAt, S0, S1, ok, miss)  a source: x between x0 and x1, z = zAt(x), strength S0 to S0 + S1 m/s; miss (null) if not ok(x, z)
         best(gen, low)                       the hottest of 6 tries of gen; low: how much low ground counts
         pick(n, tries, gen, near)            up to n sources from gen, apart from each other and from those in near */
    function sources(rnd, apart) {
      const spot =
        (x0, x1, zAt, S0, S1, ok, miss = null) =>
        () => {
          const x = lerp(x0, x1, rnd()),
            z = zAt(x);
          return !ok || ok(x, z) ? { x, z, S: S0 + S1 * rnd() } : miss;
        };
      const best = (gen, low) => () => {
        let b = null,
          hottest = -1;
        for (let k = 0; k < 6; k++) {
          const p = gen(),
            v = sunHeat(p.x, p.z) + 0.2 * rnd() + low * lowK(p.x, p.z);
          if (v > hottest) {
            hottest = v;
            b = p;
          }
        }
        return b;
      };
      const pick = (n, tries, gen, near = []) => {
        const out = [],
          clear = p => q => Math.hypot(q.x - p.x, q.z - p.z) > apart;
        for (let k = 0; k < tries && out.length < n; k++) {
          const p = gen();
          if (p && near.every(clear(p)) && out.every(clear(p))) out.push(p);
        }
        return out;
      };
      // Puts source p on the route thermal f with a new size (m) and cycle (s); without p the thermal is off.
      const place = (f, p) => {
        f.S = 0;
        f.x = f.z = 1e9;
        if (!p) return;
        f.x = p.x;
        f.z = p.z;
        f.S = p.S * heatK(p.x, p.z);
        f.g0 = gridH(p.x, p.z);
        f.R = 105 + 45 * rnd();
        f.T = 480 + 300 * rnd();
        f.ph = rnd() * f.T;
      };
      return { spot, best, pick, place, between: (a, b) => lerp(a, b, rnd()) };
    }
    const routeThermals = n => Array.from({ length: n }, (_, i) => ({ i, x: 1e9, z: 1e9, g0: 0, S: 0, R: 100, T: 600, ph: 0 }));

    /* ---------- What the other pilots and the birds see (src/modes/rivals.js) ----------
       Each: x, z, r (m), w: climb (m/s), top (m); young: 1 while its cloud is building .. 0 (the glide looks for those, src/sim/glide-cruise.js); g0 and lk: how the column leans downwind (centre at height y = source + wind x lk x (y - g0)). */
    const seeColumn = (out, o, K, climb) => {
      if (o.on && o.life > 0.3)
        out.push({
          x: o.x,
          z: o.z,
          r: o.R * SW.day.now.width,
          w: o.S * K * o.life,
          top: base() - 30,
          young: SW.cloudAir.building(o.done),
          g0: o.g0,
          lk: 0.3 / climb
        });
    };
    // The cloud thermals (cd: they move with the air at each height; ymin: only from their base up) and the big ones (dage: s of drift).
    const sw = windBox();
    function seeCloudsAndBig(out, t, bigTop) {
      const Vm = meanWind(base(), sw);
      for (const c of clouds) {
        const o = cloudState(c, t);
        if (o.top <= 0.5 || o.bot >= 0.3 || o.dis) continue;
        const [x, z] = drifted(o, Vm),
          g = gridH(x, z);
        out.push({
          x,
          z,
          r: o.R * SW.day.now.width,
          w: o.S * o.S0 * SW.dayLift.works(c),
          top: base() - 60,
          young: SW.cloudAir.building(o.done),
          ymin: g + (base() + 60 - g) * o.bot + 60,
          cd: { ox: o.x, oz: o.z, age: o.age, k: DRIFT, ana: upslope() }
        });
      }
      for (const th of big) {
        const k = life(th, t);
        if (k > 0.5 && !th.y0)
          out.push({
            x: th.x,
            z: th.z,
            r: th.R * SW.day.now.width,
            w: 2.0 * th.S * k * SW.dayLift.works(th),
            top: bigTop,
            dage: ((t + th.ph) % th.T) - th.T / 2
          });
      }
    }

    return {
      rand,
      between,
      reseed: n => {
        draw = makeRand(n);
        weak.length = pockets.length = therm.length = big.length = 0;
      },
      // New timings for the cloud thermals and a new pattern for everything that cycles.
      rollClouds: () => {
        SALT = draw() * 1000;
        clouds.forEach(cloudTimes);
      },
      SUNV,
      sunHeat,
      weak,
      pockets,
      therm,
      big,
      thermal,
      addBig,
      addOverLaunch,
      scatter,
      rollLaunchAir,
      houseClumps,
      heightCap,
      bigHeightCap,
      launchAirLift,
      pocketLift,
      cycle,
      slotState,
      ridgeSlots,
      col,
      inColumn,
      shadowers,
      cloudGroup,
      showColumnCloud,
      cloudK,
      clouds,
      cloudLift,
      showCloudThermals,
      streets,
      sources,
      routeThermals,
      seeColumn,
      seeCloudsAndBig
    };
  }

  SW.siteAir = {
    ...SPECS,
    level,
    now,
    meanWind,
    windBox,
    faceWindAt,
    rollSun,
    liftCap,
    aside,
    highLean,
    lzRotor,
    lzLift,
    cycle,
    col,
    columnShape,
    make
  };
})();
