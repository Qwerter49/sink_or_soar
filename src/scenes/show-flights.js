/* How the pilots fly in the scene of a great flying day (scenes/great-day.js): one stunt pilot, and three who are parked in the ridge lift. All of it is a
   script. Nothing here reads the wind, the lift or the flight model of the game, and nothing in the game reads this, so a change to how gliders fly does
   not change the show.

   Places are metres from the middle of the ramp's red line (its end), at the height of the deck there: x to the right, y up, z back toward the road.

     SW.showFlights.stunt()       works the stunt flight out, once: { from, to, at(t, out) }. t: s, 0 is the moment that he crosses the top of the ramp
     SW.showFlights.parked        the three in the lift: a list of { glider (in GLIDERS), at(t, out) }, for any t
     SW.showFlights.pose()        an empty `out`
   out: p [x, y, z] the hang point, q [x, y, z, w] how the glider lies, v m/s through the air, and what its pilot does: load (g), pull (-1 the bar pushed
   out .. 1 pulled in), shift (the weight: -1 left .. 1 right), swing and sway (rad, how far the body lags behind the wing).

   The stunt flight is a point that flies: MOVES says how hard the wing pulls (load) and how it banks, and from these, the speed and gravity follow where it
   goes. So it speeds up in a dive, is slow over the top of the loop, and its bank always fits its turn. It is worked out from the top of the ramp, where place,
   speed and slope are fixed (TOP): forward through the loop and out, and backward to how he got there.

   To change it: the numbers in MOVES hang together. A new load early on moves everything after it, so change one move, then look at all that follow
   (tests/playtest/great-day.cjs draws the whole show, tests/great-day.cjs checks how close he comes to the ground and to the others). PARKED is free to
   change, as long as they stay out of his way.
   Uses: util/util.js. Used by: scenes/great-day.js. */
(function () {
  'use strict';
  const { clamp, lerp, smooth } = SW.util,
    RAD = Math.PI / 180,
    G = 9.81,
    TRIM = 14, // m/s: a Litespeed at trim
    GLIDE = 21, // drag: half of what it is at trim is 1 / (2 x this) of the weight. A clean glider, and a little better than a real one
    WIND = 9, // m/s, straight up the hill, where they soar
    HZ = 60;

  /* ---------- Arrows ---------- */
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    plus = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
    unit = a => {
      const long = Math.hypot(a[0], a[1], a[2]);
      return [a[0] / long, a[1] / long, a[2] / long];
    };
  // heading: rad to the right of straight out, climb: rad over level
  const along = (heading, climb) => [Math.sin(heading) * Math.cos(climb), Math.sin(climb), -Math.cos(heading) * Math.cos(climb)];
  // The way up from the wing for a glider that flies along f, banked to the right by `bank`
  function wingUp(f, bank) {
    const right = unit(cross(f, [0, 1, 0])),
      up = cross(right, f);
    return [0, 1, 2].map(i => up[i] * Math.cos(bank) + right[i] * Math.sin(bank));
  }
  const headingOf = f => Math.atan2(f[0], -f[2]);
  // Along a list of values, evenly spaced over k 0..1, going softly from one to the next
  function through(list, k) {
    const x = clamp(k * (list.length - 1), 0, list.length - 1.000001),
      i = Math.floor(x);
    return lerp(list[i], list[i + 1], smooth(0, 1, x - i));
  }
  // The same, as one curve without a corner or a halt at the values (a Catmull-Rom spline)
  function curve(list, k) {
    const last = list.length - 1,
      x = clamp(k, 0, 1) * last,
      i = Math.min(Math.floor(x), last - 1),
      t = x - i,
      at = j => list[clamp(j, 0, last)],
      [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  }

  /* ---------- The stunt flight ---------- */
  // At the top of the ramp: the hang point (his chest is some 0.6 m over the concrete), how steep the way down is, m/s
  const TOP = { p: [0, 7.3, 10], climb: -18 * RAD, v: 25.5 };
  /* secs: how long a move takes. load: g, evenly spaced over the move. bank: degrees, to the right. */
  const MOVES = {
    /* backward from the top of the ramp, to where he rolls in out of his glide: one diving turn to the right. The wings bank once and stay banked, and
       the way down gets steeper and steeper until he pulls out along the deck. nose: degrees, the way he flies over level; bank: degrees. Both evenly
       spaced over it, from the ramp back; the load follows from them */
    entry: { secs: 4.2, nose: [-18, -26, -30, -22, -9, -4, -3], bank: [0, 5, 49, 66, 60, 30, 0] },
    ramp: { secs: 0.55, load: 0.85 }, // down along the deck and out over its end
    carve: { secs: 2.158, load: [0.8, 2.366, 2.241, 1.8], bank: -50.4 }, // to the left, so that the loop is seen from the side
    loop: [2.022, 3.252, 3.106, 1.171, 0.639, 0.825, 2.644, 3.181, 2.088] // the load, evenly spaced over the round
  };
  const ARRIVES = 16, // s before the top of the ramp that the show begins: he is far out over the valley, on his way in
    LEAVES = 150, // s after it that the script ends. By then he has been parked in the sky for long, and drifts to and fro over the last DRIFTS s of it
    DRIFTS = 60;
  // One step of dt s (below 0: back in time). bank: rad, or null: the wing goes straight on over the top (the loop). drift: m/s of wind that carries him
  function fly(s, load, bank, dt, drift) {
    if (bank !== null) s.u = wingUp(s.f, bank);
    const pull = [s.u[0] * load * G, s.u[1] * load * G - G, s.u[2] * load * G],
      ahead = dot(pull, s.f),
      drag = (G * ((s.v / TRIM) ** 2 + (load * TRIM) ** 2 / s.v ** 2)) / (2 * GLIDE);
    s.p = plus(s.p, s.f, s.v * dt);
    s.p[2] += drift * dt;
    s.f = unit(plus(s.f, plus(pull, s.f, -ahead), dt / s.v));
    s.v = Math.max(6, s.v + (ahead - drag) * dt);
    if (bank === null) s.u = unit(plus(s.u, s.f, -dot(s.u, s.f)));
    s.load = load;
    s.t += dt;
  }
  const DRIFT = 5.5, // m/s of wind in front of the launch, where he loops: it carries him back toward you. None low over the ramp
    drifting = t => DRIFT * smooth(0.6, 3.1, t);

  /* After the loop he flies straight out: the speed left over becomes height, and he flies away over the valley toward the low sun, held up by the lift. This part steers itself.
     nose: his heading; lift: m/s, less and less toward `top` (m). Into the wind that he meets out there he slows down over the ground until he is all
     but parked (`stands`: from and to, s after the loop; crawl: what is left of his speed over the ground). */
  const AWAY = { nose: -30 * RAD, lift: 4.6, top: 34, stands: [15, 40], crawl: 0.12 };
  function leave(s, hold, dt) {
    const since = (hold.t += dt),
      calm = smooth(0, 3, since),
      idle = 0.02 * Math.sin(0.83 * since) + 0.016 * Math.sin(1.37 * since), // rad: the wings are never quite still
      heading = headingOf(s.f),
      climb = Math.asin(s.f[1]),
      toBank = clamp((AWAY.nose - heading) * 1.1, -48 * RAD, 48 * RAD) + idle,
      toClimb = clamp(0.055 * (s.v - TRIM) - 1 / GLIDE, -0.12, 0.42);
    hold.bank += (toBank - hold.bank) * (1 - Math.exp(-dt * 1.4));
    const turnUp = Math.cos(climb) / Math.cos(hold.bank) + clamp((toClimb - climb) * 1.6, -0.8, 1.4);
    hold.load += (turnUp - hold.load) * (1 - Math.exp(-dt * 3.5));
    const from = s.p.slice();
    fly(s, hold.load, hold.bank, dt, DRIFT);
    s.p[1] += lerp(AWAY.lift, -Math.min(0, s.f[1] * s.v), smooth(AWAY.top - 14, AWAY.top, s.p[1])) * calm * dt;
    const share = lerp(1, AWAY.crawl, smooth(...AWAY.stands, since));
    for (const i of [0, 2]) s.p[i] = lerp(from[i], s.p[i], share);
  }

  // The whole flight as a list of moments, 1 / HZ s apart
  function workOut() {
    const dt = 1 / HZ,
      f = along(0, TOP.climb),
      top = { p: TOP.p, f, u: wingUp(f, 0), v: TOP.v, load: 1.3, t: 0 },
      keep = s => ({ p: s.p.slice(), f: s.f, u: s.u, v: s.v, load: s.load }),
      before = [],
      after = [];
    const steps = (secs, fn) => {
      for (let i = 0, n = Math.round(secs * HZ); i < n; i++) fn(i / n);
    };

    // back in time: the diving turn, and before it his glide in from the valley, straight and a little downhill
    let s = { ...top };
    const { secs, nose, bank } = MOVES.entry,
      EPS = 0.004;
    steps(secs, k => {
      // the load that turns his way down as fast as `nose` says, at this bank
      const dropping = ((curve(nose, k - EPS) - curve(nose, k + EPS)) * RAD) / (2 * EPS * secs), // rad/s
        banked = curve(bank, k) * RAD,
        load = clamp((Math.sqrt(1 - s.f[1] ** 2) + (s.v / G) * dropping) / Math.cos(banked), 0.3, 2.6);
      fly(s, load, banked, -dt, WIND * smooth(1, 3.5, -s.t));
      before.push(keep(s));
    });
    const gliding = { f: s.f, u: s.u, v: s.v, over: [s.f[0] * s.v, s.f[1] * s.v, s.f[2] * s.v + WIND] };
    steps(ARRIVES - secs, () => {
      s.p = plus(s.p, gliding.over, -dt);
      before.push({ p: s.p.slice(), ...gliding, load: 1 });
    });

    // and on from the top of the ramp
    s = { ...top };
    after.push(keep(s));
    const go = (load, bank) => {
      fly(s, load, bank, dt, drifting(s.t));
      after.push(keep(s));
    };
    steps(MOVES.ramp.secs, () => go(MOVES.ramp.load, 0));
    steps(MOVES.carve.secs, k => go(through(MOVES.carve.load, k), MOVES.carve.bank * RAD * Math.sin(Math.PI * k)));
    s.u = wingUp(s.f, 0);
    for (let round = 0; round < 360;) {
      const load = through(MOVES.loop, round / 360);
      round += ((load - s.u[1]) * G * dt) / s.v / RAD;
      go(load, null);
    }
    const hold = { t: 0, bank: 0, load: s.load };
    while (s.t < LEAVES) {
      leave(s, hold, dt);
      after.push(keep(s));
    }
    return before.reverse().concat(after);
  }

  /* ---------- What the pilot does ---------- */
  const LAG = 0.14, // rad: the body never lags farther behind the wing than this
    lag = turn => LAG * Math.tanh(turn / 3 / LAG);
  // The nose stands a little over the way he goes: more when slow and pulling hard, below it when fast
  const noseOver = (load, v) => clamp(-3 + 6 * load * (TRIM / v) ** 2, -4, 11) * RAD;
  function quaternion(f, about, up, q) {
    const u = unit(plus(about, f, -dot(about, f))); // (square to f)
    // The axes of the glider: x right, y up, z back. up: how far its nose stands over f
    const c = Math.cos(up),
      s = Math.sin(up),
      z = [0, 1, 2].map(i => -(f[i] * c + u[i] * s)),
      y = [0, 1, 2].map(i => u[i] * c - f[i] * s),
      x = cross(y, z),
      w = Math.sqrt(Math.max(0, 1 + x[0] + y[1] + z[2])) / 2,
      way = (big, sign) => (Math.sqrt(Math.max(0, big)) / 2) * (sign < 0 ? -1 : 1);
    q[0] = way(1 + x[0] - y[1] - z[2], y[2] - z[1]);
    q[1] = way(1 - x[0] + y[1] - z[2], z[0] - x[2]);
    q[2] = way(1 - x[0] - y[1] + z[2], x[1] - y[0]);
    q[3] = w;
  }
  const pose = () => ({ p: [0, 0, 0], q: [0, 0, 0, 1], v: TRIM, load: 1, pull: 0, shift: 0, swing: 0, sway: 0 });

  // The stunt flight with everything that is drawn, ready to be read at any moment
  function stunt() {
    const list = workOut(),
      n = list.length,
      near = i => list[clamp(i, 0, n - 1)];
    const moments = list.map((m, i) => {
      const out = pose(),
        a = near(i - 3),
        b = near(i + 3),
        secs = 6 / HZ,
        right = cross(m.f, m.u),
        pitching = dot(plus(b.f, a.f, -1), m.u) / secs, // rad/s, nose up
        rolling = dot(plus(b.u, a.u, -1), right) / secs; // rad/s, to the right
      out.p = m.p;
      out.v = m.v;
      out.load = m.load;
      quaternion(m.f, m.u, noseOver(m.load, m.v), out.q);
      if (i && out.q.reduce((sum, v, k) => sum + v * list[i - 1].q[k], 0) < 0) out.q = out.q.map(v => -v);
      m.q = out.q;
      out.pull = clamp((m.v - TRIM) / 13 - (m.load - 1) * 0.55, -0.9, 1);
      out.shift = clamp(rolling / 1.4, -1, 1);
      out.swing = lag(pitching);
      out.sway = lag(rolling);
      return out;
    });
    // Nobody moves as abruptly as those numbers: each is the average over `secs` around it, and the bar moves a little before the wing does
    const soften = (what, secs, early) => {
      const half = Math.round((secs * HZ) / 2),
        ahead = Math.round(early * HZ),
        raw = moments.map(m => m[what]),
        at = i => raw[clamp(i, 0, n - 1)];
      for (let pass = 0; pass < 2; pass++) {
        let sum = 0;
        for (let k = -half; k <= half; k++) sum += at(k + (pass ? 0 : ahead));
        const soft = [];
        for (let i = 0; i < n; i++) {
          const mid = i + (pass ? 0 : ahead);
          soft.push(sum / (2 * half + 1));
          sum += at(mid + half + 1) - at(mid - half);
        }
        soft.forEach((v, i) => (raw[i] = v));
      }
      raw.forEach((v, i) => (moments[i][what] = v));
    };
    soften('pull', 0.5, 0.15);
    soften('shift', 0.35, 0.2);
    soften('swing', 0.25, 0);
    soften('sway', 0.25, 0);
    soften('load', 0.25, 0);
    const from = -ARRIVES,
      NUMBERS = ['v', 'load', 'pull', 'shift', 'swing', 'sway'];
    return {
      from,
      to: from + (n - 1) / HZ,
      at(t, out) {
        // (past its end the last DRIFTS s of it run back and forth, slower and slower at the turns: he hangs there)
        const over = t - (LEAVES - DRIFTS / 2),
          when = over > 0 ? LEAVES - DRIFTS / 2 + (DRIFTS / 2) * Math.sin(over / (DRIFTS / 2)) : t,
          x = clamp((when - from) * HZ, 0, n - 1.001),
          i = Math.floor(x),
          k = x - i,
          a = moments[i],
          b = moments[i + 1];
        for (let j = 0; j < 3; j++) out.p[j] = lerp(a.p[j], b.p[j], k);
        for (let j = 0; j < 4; j++) out.q[j] = lerp(a.q[j], b.q[j], k); // (so close together that this is as good as a slerp; the reader makes it length 1)
        for (const what of NUMBERS) out[what] = lerp(a[what], b[what], k);
        return out;
      }
    };
  }

  /* ---------- Parked in the lift ----------
     Into a wind as fast as they fly they hardly move over the ground: up to 3 mph, slowly to and fro along the ridge, 50 to 100 ft over the launch.
     over: the middle of where they hang (m, as above; the lawn by the launch lies 2.4 m over the red line). wide, deep, high: how far they go to each side of
     it, along the ridge, out and up; round: s for once to and fro; from: where in that they begin, 0..1; v: m/s, how fast the glider flies.
     The bank is a sum of slow waves (WAVES: rad, how many rad/s), and the turn and the slide to the side that belong to it are worked out from it. */
  const PARKED = [
      { glider: 'falcon', over: [9, 22, -13], wide: 17, deep: 2, high: 1.6, round: 26, from: 0.05, v: 10.2 },
      { glider: 'sport', over: [54, 20.5, -14], wide: 18, deep: 3, high: 1.8, round: 29, from: 0.55, v: 10.8 },
      { glider: 'gecko', over: [30, 29.5, -12], wide: 7, deep: 2, high: 1.5, round: 97, from: 0.3, v: 11 }
    ],
    WAVES = [
      [0.028, 0.83],
      [0.026, 1.31],
      [0.013, 0.47]
    ],
    TWO_PI = 2 * Math.PI;
  const parked = PARKED.map((P, i) => ({
    glider: P.glider,
    at(t, out) {
      const w = TWO_PI / P.round,
        a = TWO_PI * P.from + w * t,
        [x, y, z] = P.over;
      let bank = 0,
        rolling = 0,
        turned = 0,
        aside = 0;
      WAVES.forEach(([most, w2], k) => {
        const b = w2 * t * (1 + 0.07 * i) + i * 2.1 + k * 1.7,
          rate = w2 * (1 + 0.07 * i);
        bank += most * Math.sin(b);
        rolling += most * rate * Math.cos(b);
        turned -= ((most * G) / (P.v * rate)) * Math.cos(b);
        aside -= ((most * G) / rate ** 2) * Math.sin(b);
      });
      const over = P.wide * w * Math.cos(a), // m/s over the ground, to the right
        heading = Math.asin(clamp((1.1 * over) / P.v, -0.6, 0.6)) + 0.55 * turned,
        rising = 0.7 * P.high * w * 2.3 * Math.cos(2.3 * a + i); // m/s
      // (at each end of a crab the wing leans into the way back)
      bank -= (P.wide * w * w * Math.sin(a)) / G;
      rolling -= (P.wide * w ** 3 * Math.cos(a)) / G;
      out.p[0] = x + P.wide * Math.sin(a) + aside;
      out.p[1] = y + P.high * Math.sin(2.3 * a + i);
      out.p[2] = z + P.deep * Math.sin(2 * a + i);
      const nose = 0.012 * Math.sin(0.71 * t + i * 2) + 0.05 * rising,
        f = along(heading, nose);
      quaternion(f, wingUp(f, bank), 1.5 * RAD, out.q);
      out.v = P.v;
      out.load = 1;
      // the pilot's weight goes ahead of the wing's roll, and the hands never quite rest
      out.shift = clamp(rolling * 5 + bank * 1.2, -0.6, 0.6);
      out.pull = -0.08 - nose * 4 + 0.05 * Math.sin(0.6 * t + i);
      out.swing = 0;
      out.sway = lag(rolling);
      return out;
    }
  }));

  SW.showFlights = { stunt, parked, pose, WIND };
})();
