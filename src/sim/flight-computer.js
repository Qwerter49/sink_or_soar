/* The flight computer: what the instrument on the bar works out from your flight. It only listens: nothing here changes the flying, and
   nothing here draws (the screens are in src/render/vario-screen.js). What real instruments do, with sources: docs/VARIO.md.

   What it keeps, on SW.computer:
     trail     where you were, one sample every SAMPLE seconds, with the climb there. The Thermal Nav draws them as bubbles.
     avg       average climb over the last AVG_S seconds, m/s
     glide     metres over the ground for each metre of height lost over the last GLIDE_S seconds; Infinity while you climb, NaN too early to say
     circling  are you turning in a thermal
     thermal   the climb you are in: { y0, gain, secs, avg, turns }, or null
     core      where the lift is strongest, as far as the last two circles tell: { x, z, pull }, or null. pull 0..1: how lopsided the climb is
     last      the last thermal you left: { x, z, avg, gain }, or null
   and task(), wind(), bank(), above() for the numbers that are read at once.

   The thermal assistant. While you circle, every bubble drifts downwind with the air it stands for, so the bubbles of the last few turns lie
   where that lift is now and not where you met it. Straight flight leaves them on the ground track, because ridge lift stays with its hill.
   In real air a bubble drifts with the whole wind. The game's thermals take on only a part of it (world/worlds/site-air.js: a leaning column
   0.3, a cloud's thermal 0.5), so CORE.drift is what fits them.

   To change: the numbers below (s, m, rad), each on its own.
   Uses: app/shared.js, sim/flight-state.js (S), app/run-state.js (state, elapsed), sim/wind.js, config/gliders.js (GL), modes/xc.js,
     ui/hud.js (glideTarget), world/engine-world.js (E).
   Used by: render/vario-screen.js, ui/hud.js (the GLIDE box), app/main-loop.js, tests/vario.cjs.
*/
'use strict';
SW.computer = (() => {
  const SAMPLE = 1, // s between two samples
    KEEP_S = 170, // s of trail
    AVG_S = 20,
    GLIDE_S = 15,
    TURN_IN = { s: 20, rad: 220 * DEG }, // this much turning one way in this time: you are circling
    TURN_OUT = { s: 9, rad: 40 * DEG }, // less than this in this time: you have left
    // drift: the share of the wind that the bubbles take on. The core: the last s seconds count, from least samples on; wide: how broad a
    // thermal is taken to be (m). tests/vario.cjs says how well a pilot who goes by it climbs
    CORE = { drift: 0.25, s: 42, least: 14, wide: 90 },
    WORTH = 25; // m gained: less is not kept as the last thermal

  const X = {
    CORE,
    trail: [],
    avg: 0,
    glide: NaN,
    circling: false,
    thermal: null,
    core: null,
    last: null,
    step,
    reset,
    task,
    wind: windNow,
    bank,
    above
  };
  let since = 0, // s since the last sample
    clock = null, // elapsed when step() last ran
    turned = 0, // rad turned since the start, right +
    heading = null;
  const steady = { x: 0, z: 0, speed: 0, from: 0 };

  function reset() {
    X.trail.length = 0;
    Object.assign(X, { avg: 0, glide: NaN, circling: false, thermal: null, core: null, last: null });
    since = turned = 0;
    clock = heading = null;
  }

  // Once a frame, after the flying. It goes by the flight's own clock, so 5x and 10x and a pause need nothing special.
  function step() {
    if (state === 'ready' || state === 'menu') {
      if (X.trail.length || X.last) reset();
      return;
    }
    if (state !== 'flying' && state !== 'finished') return;
    const dt = clock === null ? 0 : elapsed - clock;
    clock = elapsed;
    if (dt < 0 || dt > 5) return reset(); // (another flight, or a jump on the DEV screen)
    // how far you have turned
    const h = Math.atan2(S.vdir.x, -S.vdir.z);
    if (heading !== null) turned += Math.atan2(Math.sin(h - heading), Math.cos(h - heading));
    heading = h;
    // the air carries the bubbles along
    const W = wind.meanAt(S.pos, steady);
    for (const b of X.trail)
      if (b.loose) {
        b.x += W.x * CORE.drift * dt;
        b.z += W.z * CORE.drift * dt;
      }
    if (X.last) {
      X.last.x += W.x * CORE.drift * dt;
      X.last.z += W.z * CORE.drift * dt;
    }
    since += dt;
    if (since < SAMPLE) return;
    since %= SAMPLE;
    // x, z: the bubble's place; px, pz: where you were (they part once it drifts); w: climb; air: climb of the air itself, m/s
    X.trail.push({
      t: elapsed,
      x: S.pos.x,
      z: S.pos.z,
      px: S.pos.x,
      pz: S.pos.z,
      y: S.pos.y,
      w: S.vario,
      air: S.vario + sinkNow(),
      turned,
      loose: X.circling
    });
    while (elapsed - X.trail[0].t > KEEP_S) X.trail.shift();
    averages();
    circle();
  }
  // The glider's own sink at this speed and bank, m/s (its polar: config/gliders.js).
  function sinkNow() {
    const v = clamp(S.v, 6, 45),
      load = 1 / Math.max(0.4, Math.cos(bank()));
    return v * ((GL.pa * load * load) / (v * v) + GL.pb * v * v);
  }
  // The sample from s seconds ago (or the oldest).
  function ago(s) {
    const T = X.trail;
    let i = T.length - 1;
    while (i > 0 && elapsed - T[i].t < s) i--;
    return T[i];
  }
  function averages() {
    const now = X.trail[X.trail.length - 1],
      a = ago(AVG_S),
      g = ago(GLIDE_S);
    X.avg = now.t > a.t ? (now.y - a.y) / (now.t - a.t) : S.vario;
    let run = 0;
    for (let i = X.trail.indexOf(g) + 1; i < X.trail.length; i++)
      run += Math.hypot(X.trail[i].px - X.trail[i - 1].px, X.trail[i].pz - X.trail[i - 1].pz);
    const lost = g.y - now.y;
    X.glide = now.t - g.t < 3 ? NaN : lost > 0.3 ? run / lost : Infinity;
  }

  /* ---------- The thermal assistant ---------- */
  function circle() {
    const now = X.trail[X.trail.length - 1];
    if (!X.circling) {
      const a = ago(TURN_IN.s);
      if (Math.abs(now.turned - a.turned) < TURN_IN.rad) return;
      X.circling = true;
      // the turn that gave it away belongs to the thermal too: let its bubbles go, and move them to where they would be by now
      const from = X.trail.indexOf(a),
        W = steady;
      let low = now;
      for (let i = from; i < X.trail.length; i++) {
        const b = X.trail[i];
        if (!b.loose) {
          b.loose = true;
          b.x += W.x * CORE.drift * (elapsed - b.t);
          b.z += W.z * CORE.drift * (elapsed - b.t);
        }
        if (b.y < low.y) low = b;
      }
      X.thermal = { t0: low.t, y0: low.y, turned0: a.turned, gain: 0, secs: 0, avg: 0, turns: 0 };
    }
    const T = X.thermal;
    if (now.y < T.y0) Object.assign(T, { t0: now.t, y0: now.y }); // (no climb yet)
    T.gain = now.y - T.y0;
    T.secs = now.t - T.t0;
    T.avg = T.secs > 1 ? T.gain / T.secs : 0;
    T.turns = Math.abs(now.turned - T.turned0) / (2 * Math.PI);
    findCore();
    if (Math.abs(now.turned - ago(TURN_OUT.s).turned) > TURN_OUT.rad) return;
    // out of it: remember it if it was worth something
    if (T.gain > WORTH) {
      const at = X.core || now;
      X.last = { x: at.x, z: at.z, avg: T.avg, gain: T.gain };
    }
    X.circling = false;
    X.thermal = X.core = null;
  }
  /* The core. A plane is laid through the climb of the last turns (least squares): it slopes up toward the stronger side. In a thermal shaped
     like a bell, slope / climb = distance / width^2, which gives the distance; it is never taken to be more than twice your circle's
     radius away. */
  function findCore() {
    const B = X.trail.filter(b => b.loose && elapsed - b.t < CORE.s),
      n = B.length;
    X.core = null;
    if (n < CORE.least) return;
    let cx = 0,
      cz = 0,
      mean = 0;
    for (const b of B) ((cx += b.x / n), (cz += b.z / n), (mean += b.air / n));
    let xx = 1e-6,
      zz = 1e-6,
      xz = 0,
      wx = 0,
      wz = 0;
    for (const b of B) {
      const dx = b.x - cx,
        dz = b.z - cz,
        w = b.air - mean;
      xx += dx * dx;
      zz += dz * dz;
      xz += dx * dz;
      wx += w * dx;
      wz += w * dz;
    }
    const det = xx * zz - xz * xz;
    if (det < 1e-3 * xx * zz) return; // (all in one line: no circle)
    const gx = (wx * zz - wz * xz) / det, // m/s for each metre
      gz = (wz * xx - wx * xz) / det,
      slope = Math.hypot(gx, gz),
      radius = Math.sqrt((xx + zz) / n);
    const away = Math.min(2 * radius, (CORE.wide * CORE.wide * slope) / Math.max(0.6, mean));
    X.core = {
      x: cx + (slope > 1e-6 ? (gx / slope) * away : 0),
      z: cz + (slope > 1e-6 ? (gz / slope) * away : 0),
      pull: clamp((slope * radius) / Math.max(0.6, mean), 0, 1)
    };
  }

  /* ---------- Read at once ---------- */
  const _right = new V3();
  // Bank, rad, right wing down +.
  function bank() {
    return -Math.asin(clamp(_right.set(1, 0, 0).applyQuaternion(S.q).y, -1, 1));
  }
  // Heights, m: above the sea, above take-off (ATL), above the ground under you.
  function above() {
    return { alt: S.pos.y, atl: S.pos.y - (S.launchG || 0), agl: Math.max(0, S.agl || 0) };
  }
  function windNow() {
    return SW.igc.on() ? SW.igc.wind(steady) : wind.meanAt(S.pos, steady);
  }
  /* The next point to fly to: { name, dist (m to the edge of its cylinder), x, z, arrive (m above the ground there at your trim speed in this
     wind), more (m still to fly to goal after it), start (s until the race starts, or 0) }, or null. On a free flight it is the landing field. */
  function task() {
    const t = typeof glideTarget === 'function' ? glideTarget() : null;
    if (!t) return null;
    const dx = t.x - S.pos.x,
      dz = t.z - S.pos.z,
      far = Math.hypot(dx, dz),
      dist = Math.max(0, far - t.r),
      W = windNow(),
      tail = far > 1 ? (W.x * dx + W.z * dz) / far : 0,
      v = GL.vTrim,
      sink = v * (GL.pa / (v * v) + GL.pb * v * v),
      ratio = Math.max(0.5, v + tail) / sink, // over the ground
      racing_ = onTask();
    let more = 0;
    if (racing_) for (let i = SW.xc.next + 1; i < SW.xc.points.length; i++) more += SW.xc.legs[i];
    return {
      name: t.name,
      x: t.x,
      z: t.z,
      r: t.r,
      dist,
      ratio,
      arrive: S.pos.y - dist / ratio - E.groundAt(t.x, t.z),
      more,
      start: racing_ && !SW.xc.started ? Math.max(0, SW.xc.START_T - elapsed) : 0
    };
  }
  return X;
})();
