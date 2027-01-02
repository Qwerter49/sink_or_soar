/* Real flights, part 1: reads an IGC file (the track of a real flight from a vario or a phone), finds the map it was flown on and works out how the
   glider moved. Part 2 plays it: modes/igc-play.js. Details and numbers: docs/IGC-REPLAY.md.

     SW.igcFile.read(text)          -> { fixes: [{ t (s), lat, lon, gps, baro (m, 0: not recorded) }], date } or null when it is no IGC file
     SW.igcFile.place(fixes)        -> { map, site (the nearest launch in this build), pts: [{ t, x, z, gps, baro }] } or null: no map there
     SW.igcFile.flight(pts, ground, wing)  -> the longest flight in it, ready to play (see there), or null. ground(x, z): height of the map, m

   What the file has: a place and a height every second or so. What it has not, and is worked out here: the wind (from how the speed over the ground changes
   with the direction), the airspeed, where the nose points, the bank (from how tight the turn is) and the pitch (from the airspeed).
   Nothing of a file is saved or sent anywhere.
   To add a map: a line in MAPS. Uses: util/util.js. Used by: modes/igc-play.js, tests/igc.cjs. */
(function () {
  'use strict';
  const { clamp } = SW.util,
    RAD = Math.PI / 180,
    G = 9.81;

  /* ---------- From degrees to the metres of a map: [x, z] ---------- */
  const A = 6378137,
    E2 = 0.00669438;
  // m from the equator along a meridian
  const meridian = p =>
    A *
    ((1 - E2 / 4 - (3 * E2 * E2) / 64) * p -
      ((3 * E2) / 8 + (3 * E2 * E2) / 32) * Math.sin(2 * p) +
      ((15 * E2 * E2) / 256) * Math.sin(4 * p));
  // Most maps: a transverse Mercator on the map's own 0,0, x east, z south
  const mercator = (lat0, lon0) => (lat, lon) => {
    const p = lat * RAD,
      N = A / Math.sqrt(1 - E2 * Math.sin(p) ** 2),
      T = Math.tan(p) ** 2,
      C = (E2 / (1 - E2)) * Math.cos(p) ** 2,
      a = (lon - lon0) * RAD * Math.cos(p);
    return [N * (a + ((1 - T + C) * a ** 3) / 6), -(meridian(p) - meridian(lat0 * RAD) + N * Math.tan(p) * (a * a) * 0.5)];
  };
  // Lookout and Henson's: x along the ridge, toward the compass direction `way`; z into the mountain, `back` m from the edge to 0 (tools/cliff/make.py)
  const ridge = (lat0, lon0, way, back) => (lat, lon) => {
    const n = (lat - lat0) * 111132,
      e = (lon - lon0) * 111320 * Math.cos(lat0 * RAD),
      s = Math.sin(way * RAD),
      c = Math.cos(way * RAD);
    return [e * s + n * c, e * c - n * s - back];
  };
  // The Swiss Alps: the Swiss grid (tools/jungfrau/frame.mjs)
  const swiss = (lat, lon) => {
    const p = (lat * 3600 - 169028.66) / 10000,
      l = (lon * 3600 - 26782.5) / 10000;
    return [
      2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l ** 3 - 2640000,
      1160000 - (1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p ** 3)
    ];
  };
  // Florida: a degree has one length each way (tools/florida/frame.mjs)
  const florida = (lat, lon) => {
    const mid = (28.5342 - 23960 / 110850) * RAD;
    return [
      (lon + 81.8466) * (111412.84 * Math.cos(mid) - 93.5 * Math.cos(3 * mid)),
      (28.5342 - lat) * (111132.92 - 559.82 * Math.cos(2 * mid))
    ];
  };
  /* name; to: degrees to metres; box: the map's ground [x0, z0, x1, z1]; sites: its launches, where they are */
  const MAPS = [
    { name: 'Lookout Mountain', to: ridge(34.89604, -85.44618, 30, 90), box: [-20000, -20000, 20000, 20000], sites: { lookout: [0, -85] } },
    { name: 'Henson’s Gap', to: ridge(35.349393, -85.331656, 50, 0), box: [-20000, -20000, 20000, 20000], sites: { hensons: [0, 17] } },
    {
      name: 'Swiss Alps',
      to: swiss,
      box: [-20480, -20480, 20480, 20480],
      sites: { murren: [-5567, 3798], schilthorn: [-9588, 3714], mannlichen: [-1386, -2560], niederhorn: [-14404, -13263] }
    },
    { name: 'Florida', to: florida, box: [-54000, -36000, 27920, 45920], sites: { paradise: [-38, -192] } },
    { name: 'Rio de Janeiro', to: mercator(-22.98794, -43.27904), box: [-20000, -20000, 20000, 20000], sites: { rio: [-5, -8] } },
    {
      name: 'Moab',
      to: mercator(38.4668, -109.6279),
      box: [-20000, -20000, 28000, 28000],
      sites: { moab: [-151, 152], wilson: [22777, 21842] }
    },
    {
      name: 'Dolomites',
      to: mercator(46.49615, 11.75606),
      box: [-12500, -20500, 31500, 23500],
      sites: { rodella: [-454, 134], cortina: [25359, -4482] }
    },
    {
      name: 'Valle de Bravo',
      to: mercator(19.06162, -100.09058),
      box: [-19000, -21000, 17000, 15000],
      sites: { penon: [14, -14], torre: [-2436, -13612] }
    },
    {
      name: 'Point of the Mountain',
      to: mercator(40.4567, -111.9027),
      box: [-20000, -20000, 20000, 20000],
      sites: { pomsouth: [0, 0], pomnorth: [835, -1964] }
    }
  ];
  const inside = (b, x, z) => x > b[0] && x < b[2] && z > b[1] && z < b[3];

  /* ---------- The file ---------- */
  // Extra decimals of the minutes that some instruments add at the end of a B record (I record: LAD, LOD): { lad: [from, to], lod } in characters
  function extras(line) {
    const out = {};
    for (const [, from, to, code] of line.slice(3).matchAll(/(\d\d)(\d\d)([A-Z]{3})/g))
      if (code === 'LAD' || code === 'LOD') out[code] = [+from - 1, +to];
    return out;
  }
  function read(text) {
    const fixes = [],
      sure = [];
    let more = {},
      date = '',
      day = 0, // s added after midnight
      last = -1;
    for (const line of String(text).split(/\r?\n/)) {
      if (line[0] === 'I') more = extras(line);
      const d = /^HFDTE(?:DATE:)?\s*(\d\d)(\d\d)(\d\d)/.exec(line);
      if (d) date = `20${d[3]}-${d[2]}-${d[1]}`;
      const b = /^B(\d\d)(\d\d)(\d\d)(\d\d)(\d{5})([NS])(\d{3})(\d{5})([EW])([AV])([-\d]\d{4})([-\d]\d{4})/.exec(line);
      if (!b) continue;
      const fine = code => (more[code] ? +`0.${line.slice(...more[code]).replace(/\D/g, '') || 0}` : 0),
        lat = (+b[4] + (+b[5] + fine('LAD')) / 60000) * (b[6] === 'S' ? -1 : 1),
        lon = (+b[7] + (+b[8] + fine('LOD')) / 60000) * (b[9] === 'W' ? -1 : 1);
      let t = +b[1] * 3600 + +b[2] * 60 + +b[3] + day;
      if (t < last - 43200) t += 86400, (day += 86400); // prettier-ignore
      if (t <= last || (!lat && !lon) || Math.abs(lat) > 89 || Math.abs(lon) > 180) continue; // (a second fix in the same second, or none yet)
      last = t;
      fixes.push({ t, lat, lon, baro: +b[11], gps: b[10] === 'A' ? +b[12] : 0 });
      if (b[10] === 'A') sure.push(fixes[fixes.length - 1]);
    }
    // V: the satellites were lost and the last place is repeated. (Some instruments write V all the time: then it says nothing.)
    const kept = sure.length > fixes.length / 2 ? sure : fixes;
    return kept.length > 1 ? { fixes: kept, date } : null;
  }

  /* The map that holds the most of the flight, if that is at least a third of it (the rest flies over the map's far ground), and the launch on it that is
     nearest to where the track begins. */
  function place(fixes) {
    let best = null;
    for (const map of MAPS) {
      const sites = Object.keys(map.sites).filter(k => SW.worlds[k]);
      if (!sites.length) continue;
      const pts = fixes.map(f => {
          const [x, z] = map.to(f.lat, f.lon);
          return { t: f.t, x, z, gps: f.gps, baro: f.baro };
        }),
        on = pts.filter(p => inside(map.box, p.x, p.z)).length / pts.length;
      if (on < 1 / 3 || (best && on <= best.on)) continue;
      const far = k => Math.hypot(map.sites[k][0] - pts[0].x, map.sites[k][1] - pts[0].z);
      best = { map: map.name, box: map.box, on, pts, site: sites.sort((a, b) => far(a) - far(b))[0] };
    }
    return best;
  }

  /* ---------- Rows of numbers ---------- */
  // Smoothed by a bell s samples wide
  function smooth(row, s) {
    const n = row.length,
      r = Math.ceil(3 * s),
      w = [],
      out = new Float64Array(n);
    for (let k = -r; k <= r; k++) w.push(Math.exp((-k * k) / (2 * s * s)));
    for (let i = 0; i < n; i++) {
      let sum = 0,
        all = 0;
      for (let k = Math.max(-r, -i), e = Math.min(r, n - 1 - i); k <= e; k++) {
        sum += row[i + k] * w[k + r];
        all += w[k + r];
      }
      out[i] = sum / all;
    }
    return out;
  }
  const slope = (row, h) =>
    row.map((_, i) => (row[Math.min(row.length - 1, i + 1)] - row[Math.max(0, i - 1)]) / (h * (i && i < row.length - 1 ? 2 : 1)));
  const median = list => {
    const s = [...list].sort((a, b) => a - b);
    return s.length ? s[s.length >> 1] : NaN;
  };
  /* The fixes at every h seconds: a curve through them, straight across a gap of more than GAP s. keys: what to take along. */
  const GAP = 12;
  function even(pts, h, keys) {
    const n = Math.max(2, Math.floor((pts[pts.length - 1].t - pts[0].t) / h) + 1),
      out = Object.fromEntries(keys.map(k => [k, new Float64Array(n)])),
      way = (i, k) => {
        // the slope at a fix: of the line past its two neighbours, where they are near
        const a = pts[Math.max(0, i - 1)],
          b = pts[Math.min(pts.length - 1, i + 1)];
        return b.t - a.t > 2 * GAP ? null : (b[k] - a[k]) / (b.t - a.t);
      };
    for (let j = 0, i = 0; j < n; j++) {
      const t = pts[0].t + j * h;
      while (i < pts.length - 2 && pts[i + 1].t <= t) i++;
      const a = pts[i],
        b = pts[i + 1],
        d = b.t - a.t,
        f = clamp((t - a.t) / d, 0, 1);
      for (const k of keys) {
        const line = (b[k] - a[k]) / d,
          ma = (d > GAP ? line : (way(i, k) ?? line)) * d,
          mb = (d > GAP ? line : (way(i + 1, k) ?? line)) * d;
        out[k][j] =
          (2 * f ** 3 - 3 * f * f + 1) * a[k] + (f ** 3 - 2 * f * f + f) * ma + (3 * f * f - 2 * f ** 3) * b[k] + (f ** 3 - f * f) * mb;
      }
    }
    return out;
  }
  // Without the fixes no glider could have reached (a jump of the GPS). Five in a row that agree on a new place are believed.
  const FASTEST = 70; // m/s
  function believable(pts) {
    const out = [pts[0]];
    let doubted = 0;
    for (const p of pts.slice(1)) {
      const q = out[out.length - 1];
      if (Math.hypot(p.x - q.x, p.z - q.z) > FASTEST * (p.t - q.t) && ++doubted < 5) continue;
      doubted = 0;
      out.push(p);
    }
    return out;
  }
  /* One height from two: the pressure height is smooth but off by the day's pressure, the GPS height is right on average but wanders. So the pressure height
     says how it changes from second to second, and the GPS height where it is over some minutes. */
  const SETTLES = 120; // s
  // The pressure height jumps when the phone loses the vario and goes on with its own sensor (seen: by 400 m): the jump is taken out
  const JUMP = { m: 30, rate: 20 }; // m, and m/s more than a glider climbs or dives
  function oneSource(row, pts) {
    let off = 0;
    return row.map((v, i) => {
      const d = i ? v - row[i - 1] : 0;
      if (i && Math.abs(d) > JUMP.m + JUMP.rate * (pts[i].t - pts[i - 1].t)) off -= d;
      return v + off;
    });
  }
  function heights(pts) {
    const has = k => pts.filter(p => p[k]).length > pts.length * 0.9 && pts.some(p => p[k] !== pts[0][k]),
      baro = has('baro'),
      gps = has('gps');
    const fill = k => {
      let was = (pts.find(p => p[k]) || { [k]: 0 })[k];
      return pts.map(p => (was = p[k] || was));
    };
    if (!baro || !gps) return baro ? oneSource(fill('baro'), pts) : fill('gps');
    const B = oneSource(fill('baro'), pts),
      D = fill('gps').map((g, i) => g - B[i]),
      every = (pts[pts.length - 1].t - pts[0].t) / (pts.length - 1),
      off = smooth(D, Math.max(1, SETTLES / every));
    return B.map((b, i) => b + off[i]);
  }

  /* ---------- The wind ---------- */
  /* Over the ground a glider goes at its speed in the air plus the wind. In the WINDOW s round a moment it has gone several ways, and the wind is what makes
     the speeds in the air come out alike. Where it only went one way that says little, so the answer is held near `likely`: no wind, trim speed. */
  const WINDOW = 300, // s
    EVERY = 30, // s between two answers
    SURE = { fix: 1.5, n: 10, wind: 4, speed: 1.5 }; // m/s: how far one speed is off, over how many readings that evens out; how far the wind and the speed in the air may be from likely
  function winds(vx, vz, h, trim) {
    const out = [],
      step = Math.round(5 / h),
      reach = Math.round(WINDOW / 2 / h);
    for (let i = 0; i < vx.length; i += Math.round(EVERY / h)) {
      let wx = 0,
        wz = 0,
        v = trim;
      for (let round = 0; round < 8; round++) {
        // least squares for the changes of (wx, wz, v)
        const k = 1 / (SURE.fix * SURE.fix * SURE.n),
          pw = 1 / (SURE.wind * SURE.wind * 1),
          pv = 1 / (SURE.speed * SURE.speed);
        const M = [pw, 0, 0, pw, 0, pv],
          R = [-wx * pw, -wz * pw, (trim - v) * pv];
        for (let j = Math.max(0, i - reach); j < Math.min(vx.length, i + reach); j += step) {
          const ax = vx[j] - wx,
            az = vz[j] - wz,
            a = Math.hypot(ax, az) || 1e-6,
            off = a - v,
            jx = ax / a,
            jz = az / a;
          M[0] += jx * jx * k;
          M[1] += jx * jz * k;
          M[2] += jx * k;
          M[3] += jz * jz * k;
          M[4] += jz * k;
          M[5] += k;
          R[0] += jx * off * k;
          R[1] += jz * off * k;
          R[2] += off * k;
        }
        const [dx, dz, dv] = solve(M, R);
        wx += dx;
        wz += dz;
        v += dv;
      }
      const s = Math.hypot(wx, wz),
        cut = s > 15 ? 15 / s : 1;
      out.push([wx * cut, wz * cut]);
    }
    return (i, c) => {
      const p = (i * h) / (Math.round(EVERY / h) * h),
        a = Math.min(out.length - 1, Math.floor(p)),
        b = Math.min(out.length - 1, a + 1);
      return out[a][c] + (out[b][c] - out[a][c]) * (p - Math.floor(p));
    };
  }
  // Three equations, the same both ways across: M = [xx, xz, xv, zz, zv, vv]
  function solve([a, b, c, d, e, f], [r, s, t]) {
    const A1 = d * f - e * e,
      B1 = c * e - b * f,
      C1 = b * e - c * d,
      D1 = a * f - c * c,
      E1 = b * c - a * e,
      F1 = a * d - b * b,
      det = a * A1 + b * B1 + c * C1 || 1e-9;
    return [(A1 * r + B1 * s + C1 * t) / det, (B1 * r + D1 * s + E1 * t) / det, (C1 * r + E1 * s + F1 * t) / det];
  }

  /* ---------- Where the flight begins and ends ---------- */
  const STILL = { v: 1.2, s: 15 }, // m/s and s: standing on the ground
    HIGH = 20, // m over the ground: surely flying
    DIP = 90; // s: lower than that for less long is still the same flight
  /* y: height, g: ground, v: speed over the ground, each once a second. -> { a, b (s: takes off, is down), offA, offB (m to add to the height), down (it
     landed in the recording) } or null. The height is off by some metres to some tens of metres; it is set right where the pilot stands on the ground. */
  function bounds(y, g, v) {
    const n = y.length,
      still = new Uint8Array(n);
    for (let i = 0, from = 0; i <= n; i++)
      if (i === n || v[i] > STILL.v) {
        if (i - from >= STILL.s) still.fill(1, from, i);
        from = i + 1;
      }
    const off = (from, to) => {
      const d = [];
      for (let i = Math.max(0, from); i < Math.min(n, to); i++) if (still[i]) d.push(g[i] - y[i]);
      return d.length ? median(d) : NaN;
    };
    const first = still.indexOf(1);
    let rough = first >= 0 && first < 600 ? off(first, first + 120) : g[0] - y[0];
    if (!(Math.abs(rough) < 250)) rough = 0;
    let best = null,
      run = null;
    for (let i = 0; i < n; i++) {
      if (y[i] + rough - g[i] <= HIGH) continue;
      if (run && i - run.b > DIP) run = null;
      if (run && i - run.b > 20 && still.subarray(run.b, i).some(Boolean)) run = null;
      if (!run) run = { a: i, b: i };
      run.b = i;
      if (!best || run.b - run.a > best.b - best.a) best = run;
    }
    if (!best || best.b - best.a < 20) {
      // never high: a hop down a training hill. The longest time on the move
      best = null;
      for (let i = 0, from = -1; i <= n; i++) {
        if (i < n && v[i] > 4) {
          if (from < 0) from = i;
        } else if (from >= 0) {
          if (!best || i - 1 - from > best.b - best.a) best = { a: from, b: i - 1 };
          from = -1;
        }
      }
      if (!best || best.b - best.a < 5) return null;
    }
    let { a, b } = best;
    while (a > 0 && best.a - a < 60 && v[a - 1] > 3) a--;
    while (b < n - 1 && b - best.b < 180 && v[b + 1] > 2) b++;
    const down = b < n - 1 || y[b] + rough - g[b] < 25;
    let offA = off(a - 300, a),
      offB = down ? off(b, b + 60) : NaN; // (soon after: the GPS height wanders by 20 m and more in some minutes)
    if (!(Math.abs(offA) < 250)) offA = a === 0 && Math.abs(g[0] - y[0]) < 80 ? g[0] - y[0] : NaN;
    if (!(Math.abs(offB) < 250)) offB = down ? g[b] - y[b] : NaN;
    // (on a launch over a cliff a few metres to the side are many down: then the landing field knows better)
    if (Math.abs(offA - offB) > 60) offA = offB;
    if (Number.isNaN(offA)) offA = Number.isNaN(offB) ? rough : offB;
    if (Number.isNaN(offB)) offB = offA;
    return { a, b, offA, offB, down };
  }

  /* ---------- The flight ---------- */
  const STEP = 0.5, // s between two samples of what flight() gives
    SOFT = 0.9, // s: how wide the track is smoothed. A file says where you are to 2 m, which would throw the glider about
    ROOM = 2.7, // m: the glider is kept this high over the ground, where it is when the pilot stands
    BANK = 65 * RAD,
    SLOWEST = 6; // m/s: in the air no glider is slower
  /* The game's launches do not stand to the metre where the real ones do (Lookout's: 50 m off), and a track that begins beside one begins in the air or in
     the rock. So a take-off NEAR the launch is moved onto it, and the track is back where it was flown EASE s later. */
  const NEAR = 150, // m
    FIELD = 400, // m from the spot: on its landing field
    EASE = 90; // s
  function toRamp(pts, a, ramp) {
    const at = pts.find(p => p.t >= pts[0].t + a),
      dx = ramp.x - at.x,
      dz = ramp.z - at.z;
    if (Math.hypot(dx, dz) > NEAR) return false;
    for (const p of pts) {
      const k = SW.util.smooth(EASE, 0, p.t - at.t);
      p.x += dx * k;
      p.z += dz * k;
    }
    return true;
  }
  // The same at the landing, on a map whose field is laid out a little off: the track comes over to it in the last EASE s. field: { x, z, map: { x, z } }
  function toField(pts, b, field) {
    const at = pts.find(p => p.t >= pts[0].t + b) || pts[pts.length - 1],
      { x, z } = field.map;
    if (Math.hypot(x - at.x, z - at.z) > FIELD) return;
    for (const p of pts) {
      const k = SW.util.smooth(-EASE, 0, p.t - at.t);
      p.x += (field.x - x) * k;
      p.z += (field.z - z) * k;
    }
  }
  /* -> { dt, n, row: { x, y, z, vx, vy, vz, head (rad, clockwise from -z), bank (rad, right wing down +), pitch (rad), v (airspeed), wx, wz, far (m from take-off),
     gain (m, the highest so far over take-off) }, secs, down (it ends on the ground), off: [m, m] what was added to the heights }. wing: { trim (m/s) }. ramp: { x, z }, the launch of the
     site. field: its landing spot (world.lz), which has `map` if it stands elsewhere than its place in degrees says. */
  function flight(raw, ground, wing, ramp, field) {
    const pts = believable(raw);
    if (pts.length < 10) return null;
    heights(pts).forEach((y, i) => (pts[i].y = y));
    const look = () => {
      const sec = even(pts, 1, ['x', 'y', 'z']),
        vel = k => slope(smooth(sec[k], 2), 1),
        sx = vel('x'),
        sz = vel('z');
      return bounds(
        sec.y,
        Array.from(sec.x, (x, i) => ground(x, sec.z[i])),
        sx.map((v, i) => Math.hypot(v, sz[i]))
      );
    };
    let B = look();
    if (!B) return null;
    if (field && field.map && B.down) toField(pts, B.b, field);
    if (ramp && toRamp(pts, B.a, ramp)) B = look() || B;
    const all = even(pts, STEP, ['x', 'y', 'z']),
      from = Math.round(B.a / STEP),
      n = Math.min(all.x.length - from, Math.round((B.b - B.a) / STEP) + 1),
      cut = row => smooth(row, SOFT / STEP).slice(from, from + n),
      x = cut(all.x),
      z = cut(all.z),
      y = cut(all.y).map((h, i) => h + B.offA + ((B.offB - B.offA) * i) / Math.max(1, n - 1));
    // never in the ground: lifted over it, softly
    const g = Float64Array.from(x, (v, i) => ground(v, z[i])),
      short = y.map((h, i) => Math.max(0, g[i] + ROOM - h)),
      reach = Math.round(4 / STEP),
      most = short.map((_, i) => Math.max(...short.subarray(Math.max(0, i - reach), i + reach + 1))),
      lift = short.some(Boolean) ? smooth(most, 1.5 / STEP) : most;
    for (let i = 0; i < n; i++) y[i] = Math.max(y[i] + lift[i], g[i] + ROOM);

    const vx = slope(x, STEP),
      vz = slope(z, STEP),
      vy = smooth(slope(y, STEP), 1 / STEP),
      windAt = winds(vx, vz, STEP, wing.trim),
      row = { x, y, z, vx, vy, vz };
    for (const k of ['head', 'bank', 'pitch', 'v', 'wx', 'wz', 'far', 'gain']) row[k] = new Float64Array(n);
    let turned = 0,
      was = 0;
    for (let i = 0; i < n; i++) {
      row.wx[i] = windAt(i, 0);
      row.wz[i] = windAt(i, 1);
      const ax = vx[i] - row.wx[i],
        az = vz[i] - row.wz[i],
        h = Math.atan2(ax, -az);
      turned += i ? Math.atan2(Math.sin(h - was), Math.cos(h - was)) : h;
      was = h;
      row.head[i] = turned;
      row.v[i] = Math.max(SLOWEST, Math.hypot(ax, az));
      row.far[i] = Math.hypot(x[i] - x[0], z[i] - z[0]);
      row.gain[i] = Math.max(i ? row.gain[i - 1] : 0, y[i] - y[0]);
    }
    row.head = smooth(row.head, 0.5 / STEP);
    row.v = smooth(row.v, 1.5 / STEP);
    const rate = slope(row.head, STEP);
    for (let i = 0; i < n; i++) {
      row.bank[i] = clamp(Math.atan((row.v[i] * rate[i]) / G), -BANK, BANK);
      row.pitch[i] = clamp(-4 - (row.v[i] - wing.trim) * 1.5, -28, 8) * RAD; // (faster: the nose lower)
    }
    row.bank = smooth(row.bank, 0.5 / STEP);
    row.vy20 = smooth(vy, 10 / STEP); // the climb over some 20 s
    return { dt: STEP, n, row, secs: (n - 1) * STEP, down: B.down, off: [B.offA, B.offB] };
  }
  // One of the rows at t seconds: a curve through its samples, so that nothing jerks between them
  function at(F, key, t) {
    const r = F.row[key],
      p = clamp(t / F.dt, 0, F.n - 1),
      i = Math.min(F.n - 2, Math.floor(p)),
      f = p - i,
      a = r[Math.max(0, i - 1)],
      b = r[i],
      c = r[i + 1],
      d = r[Math.min(F.n - 1, i + 2)];
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
  }
  // The names of the maps there are in this build
  const maps = () => MAPS.filter(m => Object.keys(m.sites).some(k => SW.worlds[k])).map(m => m.name);
  SW.igcFile = { read, place, flight, at, maps, MAPS, ROOM };
})();
