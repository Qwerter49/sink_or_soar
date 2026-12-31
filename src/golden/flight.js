/* Golden Hour: how the gliders fly. The mode flies the simulator's own gliders with the simulator's own flight model (sim/flight.js), and
   changes only its numbers and its failure cases, and only while a run is on (SW.golden.arcade):
     the tune        every glider flies faster than it really does (cfg.tune): its speeds are scaled to a top speed of the mode's choosing, its
                     polar is stretched to match (the same sink at the matching speed, so it glides further), and it turns and rolls as quickly
                     as it does at its real speeds. The entries of GLIDERS are never changed: useGlider (sim/vg.js) is handed a copy.
     no stall        the wing never stalls or spins; too slow, it only sinks
     no breaking     the glider bears any load
     boost           cfg.boost: a push along the path for a few seconds, past the glider's top speed
     the start       a run starts in the air, already flying (SW.golden.place)
     the gust        touching the mountain does not end a run: a gust throws the glider back up beside the rim (rules.js decides what it costs)
   It wraps five functions of the simulator, each of which runs unchanged when no run is on: useGlider (sim/vg.js), updateStall, updateSpeed
   (sim/flight.js), thermalFallout (sim/wind.js) and SW.breakup.fly.
   Uses: golden/core.js, course.js, sim/vg.js (useGlider, applyVG), sim/flight.js, config/gliders.js (derivePolar), dev/dev-tools.js
   (placeFlying, steadyFlight). Used by: golden/rules.js, boot.js. Load order: after sim/vg.js, sim/flight.js and dev/dev-tools.js. */
'use strict';
(() => {
  const GH = SW.golden,
    cfg = GH.cfg,
    { smooth } = SW.util;

  /* ---------- The tune ---------- */
  const SPEEDS = ['vStall', 'vSlow', 'vTrim', 'va', 'vFast', 'vMax', 'vne', 'vRecover', 'vms', 'runSpeed'];
  // Glider numbers g as the mode flies them: a copy.
  function tuned(g) {
    const T = cfg.tune,
      top = T.top[g.key] || T.top[g.like] || T.top.sport,
      k = top / g.vMax, // how many times faster than it really is
      a = Object.assign({}, g);
    for (const name of SPEEDS) if (g[name] != null) a[name] = g[name] * k;
    a.vTrim = Math.max(a.vTrim, top * T.trim);
    a.vSlow = Math.min(a.vSlow, a.vTrim - 1);
    a.pa = g.pa * k * T.sink; // sink = pa / v + pb v^3: the same curve at k times the speed
    a.pb = (g.pb * T.sink) / (k * k * k);
    if (g.pa0) a.pa0 = g.pa0 * k * T.sink;
    derivePolar(a);
    a.turn = g.turn * k * T.turn; // (the rate of turn falls with the speed: this keeps it)
    a.rollGain = g.rollGain * T.roll;
    a.rollMax = g.rollMax * T.roll;
    // The whole bar banks this far and no further: a held turn key makes a firm turn, not a wingover, and the wings are level again soon
    // after it is let go.
    a.bankMax = Math.min(g.bankMax, T.bank * DEG);
    a.hardBank = a.bankMax;
    if (g.slipBank) a.slipBank = Math.min(g.slipBank, a.bankMax);
    if (g.pullK) a.pullK = g.pullK / k; // (degrees of nose for each m/s that is missing)
    a.noSpin = true;
    a.stallSink = 0;
    a.golden = true;
    return a;
  }
  const useReal = useGlider;
  useGlider = g => useReal(GH.arcade ? tuned(g) : g);
  // Switch the tune on or off: the glider's numbers are made again (with the VG where it is).
  GH.setArcade = on => {
    GH.arcade = !!on;
    applyVG();
  };

  /* ---------- No stall, no breaking ---------- */
  const stallReal = updateStall;
  updateStall = function (dt, bank, gam, fastSim) {
    if (!GH.arcade) return stallReal(dt, bank, gam, fastSim);
    S.stalled = false;
    S.lightSt = 0;
    S.lightStall = S.swoopDive = false;
    S.spin = 0;
    // Too slow to fly, a real wing would stall and drop its nose to get its speed back. Here it is simply given the speed back, or it would hang
    // there, held back by the drag of a wing that slow.
    if (S.v < V_STALL) S.v = Math.min(V_STALL, S.v + 9 * dt);
  };
  const breakReal = SW.breakup.fly;
  SW.breakup.fly = h => (GH.arcade ? undefined : breakReal(h));
  const fallReal = thermalFallout; // (the rough patch on the way out of a thermal: sim/wind.js)
  thermalFallout = (dt, woOn) => (GH.arcade ? undefined : fallReal(dt, woOn));

  /* ---------- Boost ---------- */
  const speedReal = updateSpeed;
  updateSpeed = function (dt, pr, fl, woOn) {
    const run = GH.run;
    if (!GH.arcade || !(run.boostT > 0)) return speedReal(dt, pr, fl, woOn);
    // the top speed is higher while it lasts, and comes back down over its last half second
    const real = GL.vMax,
      k = smooth(0, 0.5, run.boostT);
    GL.vMax = real * (1 + (cfg.boost.top - 1) * k);
    speedReal(dt, pr, fl, woOn);
    S.v = Math.min(GL.vMax, S.v + cfg.boost.push * k * dt);
    S.vel.copy(S.vdir).multiplyScalar(S.v);
    GL.vMax = real;
  };

  // The keys: no bank is kept when a turn key is let go (input/key-bank.js keeps it in the classic game, for circling in a thermal). Here a
  // turn ends when the key does, and the wings level.
  const keptReal = SW.keyBank.roll;
  SW.keyBank.roll = (key, r, dt, others) => keptReal(key, r, dt, others || GH.arcade);

  /* ---------- The start and the gust ---------- */
  const _h = new THREE.Vector3(),
    _e = new THREE.Euler();
  // Put the glider in the air at x, y, z, flying level along (hx, hz) at v m/s. soft: where it already is (the camera is not moved).
  GH.place = (x, y, z, hx, hz, v, soft) => {
    const d = Math.hypot(hx, hz) || 1;
    _h.set(hx / d, 0, hz / d);
    if (soft) {
      // (a bump: the same as placeFlying, but the camera is left to follow by itself)
      S.heading.copy(_h);
      S.pos.set(x, y, z);
      S.q.setFromEuler(_e.set(-2 * DEG, Math.atan2(-_h.x, -_h.z), 0, 'YXZ'));
      S.vdir.copy(_h);
      steadyFlight();
    } else placeFlying(_h, x, y, z);
    S.v = S.prevV = v;
    S.vel.copy(S.vdir).multiplyScalar(v);
    S.vHold = v;
    S.upright = false;
  };
  /* The bump: the glider has grazed the ground or the trees at s m along the course. It is lifted clear right there (moved out from the
     mountain a little if that is what it takes), turned to fly on along the course, and keeps most of its speed. false: it is too deep in
     for that (a wall, the middle of the woods), and the gust has to take it. */
  const _p = {},
    RING = [1, 0, 0.7, 0.7, 0, 1, -0.7, 0.7, -1, 0, -0.7, -0.7, 0, -1, 0.7, -0.7];
  GH.bump = s => {
    const C = GH.course,
      T = cfg.touch,
      eng = SW.engine,
      p = C.at(Math.max(0, Math.min(C.len, s)), _p),
      y0 = S.pos.y;
    for (let out = 0; out <= 32; out += 8) {
      const x = S.pos.x + p.nx * out,
        z = S.pos.z + p.nz * out;
      let y = Math.max(y0, eng.groundAt(x, z) + T.clear);
      for (let i = 0; i < 8 && eng.treeClear(_h.set(x, y, z)) < T.clear * 0.7; i++) y += 3;
      if (y - y0 > T.most) continue;
      let open = eng.treeClear(_h.set(x, y, z)) >= T.clear * 0.7;
      for (let i = 0; open && i < RING.length; i += 2) open = eng.groundAt(x + RING[i] * 16, z + RING[i + 1] * 16) < y - 4; // (no wall beside it)
      if (!open) continue;
      // on along the course, and a little out from the mountain
      let hx = S.vdir.x,
        hz = S.vdir.z;
      const d = Math.hypot(hx, hz) || 1,
        along = (hx * p.tx + hz * p.tz) / d;
      hx = along > 0.3 ? hx / d + p.tx * 0.7 : p.tx;
      hz = along > 0.3 ? hz / d + p.tz * 0.7 : p.tz;
      const v = Math.max(GL.vTrim, S.v * T.keep);
      GH.place(x, y, z, hx + p.nx * 0.25, hz + p.nz * 0.25, v, true);
      return true;
    }
    return false;
  };
  // The gust: back up beside the rim at s m along the course, flying on along it.
  GH.gust = s => {
    const C = GH.course,
      T = cfg.touch,
      p = C.at(Math.max(0, Math.min(C.len, s)) + 40, _p),
      x = p.x + p.nx * T.out,
      z = p.z + p.nz * T.out;
    let y = Math.max(p.y + T.up, SW.engine.groundAt(x, z) + 60);
    for (let i = 0; i < 6 && SW.engine.treeClear(_h.set(x, y, z)) < 30; i++) y += 15;
    GH.place(x, y, z, p.tx, p.tz, GL.vTrim * 1.15);
  };
})();
