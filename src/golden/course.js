/* Golden Hour: the course. Finds the rim of the mountain in the built world, lays the run along it (stages, camps, the finish) and
   places everything there is to fly for: the trail of lights, the thermals, the rings and the updraft bursts.
   A course is a definition (SW.golden.courses, docs/GOLDEN-HOUR.md): the world it is flown in, and its line, which is either
     from, to, rimNear, rimMin    the rim of the mountain, found in the terrain: it runs along +x from x = from to x = to (m), with the valley toward
                                  -z; rimNear is the rim's z at x = from, and ground lower than rimMin (m) is never the rim
     path: [[x, z], ...]          or a line of its own, in any direction, with `valley: 'left' | 'right'` saying which side the valley is on;
                                  [[x, z, y], ...] gives the line its own heights too (a line along a face, not along a rim)
     lineY                        optional: a number or (x, z) => m, the line's height instead of the ground's (a course in the sky)
   and stages (five names), shares, plan (the beats, as PLAN below), build(C, tools), start, finish, finishName, cfg.
   SW.golden.course, after SW.golden.buildCourse(world, def):
     len                      m along the rim, start to finish
     at(s, out)               the rim at s: { x, z, y (rim height), tx, tz (along the course), nx, nz (out toward the valley) }
     locate(x, z, out)        where a point is: { s, off (m out from the rim, + = over the valley), y (rim height there) }
     stages [{ name, s0, s1 }]   camps [{ s, x, y, z, name }]   finish { s, x, y, z, r, name }
     lights [{ x, y, z, taken }]   rings [{ x, y, z, nx, ny, nz, r, taken, chain, last }]
     bursts [{ x, y, z, used }]    thermals [{ x, z, r, y0, top, s }]
     dead(s)                  0 .. 1: how much of the ridge lift is missing at s (the coves and gaps of the later stages)
   Uses: golden/core.js, world/engine-world.js (SW.engine: groundAt, treeClear), util/util.js. Used by: golden/world.js, rules.js, fx.js, hud.js.
   To change the layout: PLAN below is the whole level, stage by stage, in metres along the rim. */
'use strict';
(() => {
  const GH = SW.golden,
    U = SW.util,
    { clamp, lerp, smooth } = U;
  const STEP = 50, // m between the points of the rim line
    SPACING = 27, // m between lights on the trail
    RING_R = 17; // m: a ring's radius (a wing is 10 m wide)

  /* The level. Each stage is a list of beats, flown in order. A beat takes `len` metres of the line; what a stage has left over is shared
     among its rim, top and gap beats (and a stage that is too short squeezes them all).
       rim      lights beside the cliff: out m from the rim, up m over it; weave = how far they swing in and out
       dive     a rim beat that swoops `depth` m down the face and back up: a line to dive for speed (the HUD calls it when it comes)
       top      lights over the trees on the rim's edge
       burst    an updraft burst on the trail: it throws you up, and the lights after it rise `up` m in an arc and come back down
       thermal  a thermal `out` m over the valley (len: THERMAL_LEN unless given): a row of lights leads out to it, a ladder of lights climbs
                straight through it (the lift does the climbing: no circling needed), and a chain of rings dives from there back to the rim
       dead     the next `len` m of ridge have little lift (lift = the share that is left); it takes no room itself
       gap      nothing to collect
     Later stages have less ridge lift and their thermals further out. */
  const PLAN = [
    [
      { kind: 'rim', len: 600, out: 60, up: 12, weave: 12 },
      { kind: 'burst', up: 40 },
      { kind: 'rim', len: 350, out: 65, up: 15, weave: 8 },
      { kind: 'thermal', out: 240 }
    ],
    [
      { kind: 'dive', len: 550, out: 95, up: 0, weave: 6, depth: 70 },
      { kind: 'top', len: 380 },
      { kind: 'burst', up: 45 },
      { kind: 'rim', len: 350, out: 60, up: 10, weave: 10 },
      { kind: 'thermal', out: 300 },
      { kind: 'rim', len: 420, out: 38, up: -8, weave: 12 }
    ],
    [
      { kind: 'rim', len: 500, out: 45, up: 0, weave: 12 },
      { kind: 'thermal', out: 340 },
      { kind: 'dead', len: 900, lift: 0.3 },
      { kind: 'rim', len: 450, out: 50, up: -15, weave: 12 },
      { kind: 'burst', up: 45 },
      { kind: 'top', len: 400 },
      { kind: 'rim', len: 450, out: 36, up: -10, weave: 12 }
    ],
    [
      { kind: 'top', len: 420 },
      { kind: 'rim', len: 520, out: 34, up: -15, weave: 12 },
      { kind: 'dead', len: 800, lift: 0.25 },
      { kind: 'thermal', out: 380 },
      { kind: 'dive', len: 480, out: 100, up: -10, weave: 6, depth: 80 },
      { kind: 'burst', up: 50 },
      { kind: 'rim', len: 380, out: 60, up: 10, weave: 10 },
      { kind: 'thermal', out: 360 }
    ],
    [
      { kind: 'rim', len: 600, out: 36, up: -12, weave: 12 },
      { kind: 'dead', len: 1000, lift: 0.2 },
      { kind: 'thermal', out: 420 },
      { kind: 'top', len: 450 },
      { kind: 'burst', up: 50 },
      { kind: 'rim', len: 500, out: 44, up: 5, weave: 12 },
      { kind: 'thermal', out: 380 },
      { kind: 'rim', len: 650, out: 40, up: 10, weave: 12 }
    ]
  ];
  const THERMAL_LEN = 1100, // m of the line a thermal takes: the way out to it, the pass through it and the rings back
    BURST_LEN = 60;
  const SHARES = [0.125, 0.175, 0.2125, 0.2375, 0.25];

  /* ---------- 1. The line ---------- */
  // The ground's height, with the real rock that Lookout lays over its terrain (world.standing, optional)
  const solid = world => (world.standing ? (x, z) => Math.max(world.height(x, z), world.standing(x, z)) : world.height);
  // The rim's z at each x: where the ground rises most steeply toward +z, then up that rise to where the top flattens out.
  function findRim(world, G) {
    const h = solid(world),
      xs = [],
      zs = [];
    let z = G.rimNear || 0;
    for (let x = G.from; x <= G.to + STEP * 0.5; x += STEP) {
      let best = -1e9,
        at = z;
      for (let c = z - 280; c <= z + 280; c += 10) {
        const top = h(x, c + 60),
          rise = top - h(x, c - 60) - Math.abs(c - z) * 0.05; // (a little in favour of staying where the rim was)
        if (top > G.rimMin && rise > best) {
          best = rise;
          at = c;
        }
      }
      let edge = at;
      while (edge < at + 160 && h(x, edge + 20) - h(x, edge) > 4) edge += 10;
      z = edge;
      xs.push(x);
      zs.push(z);
    }
    for (let pass = 0; pass < 3; pass++) smoothLine(zs);
    return { xs, zs };
  }
  // A line given as corners [[x, z], ...] or, with its own heights, [[x, z, y], ...]: a point every STEP m along it, its corners rounded a
  // little.
  function alongPath(path) {
    const xs = [],
      zs = [],
      ys = path[0].length > 2 ? [] : null;
    let left = 0; // m to go to the next point
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az, ay] = path[i],
        [bx, bz, by] = path[i + 1],
        d = Math.hypot(bx - ax, bz - az);
      let at = left;
      for (; at <= d; at += STEP) {
        xs.push(lerp(ax, bx, at / d));
        zs.push(lerp(az, bz, at / d));
        if (ys) ys.push(lerp(ay, by, at / d));
      }
      left = at - d;
    }
    const end = path[path.length - 1];
    if (Math.hypot(end[0] - xs[xs.length - 1], end[1] - zs[zs.length - 1]) > STEP * 0.3) {
      xs.push(end[0]);
      zs.push(end[1]);
      if (ys) ys.push(end[2]);
    }
    for (let pass = 0; pass < 2; pass++) {
      smoothLine(xs);
      smoothLine(zs);
      if (ys) smoothLine(ys);
    }
    return { xs, zs, ys };
  }
  function smoothLine(v) {
    const was = v.slice(),
      n = v.length;
    for (let i = 0; i < n; i++) {
      const a = was[Math.max(0, i - 2)],
        b = was[Math.max(0, i - 1)],
        d = was[Math.min(n - 1, i + 1)],
        e = was[Math.min(n - 1, i + 2)];
      v[i] = (a + 2 * b + 3 * was[i] + 2 * d + e) / 9;
    }
  }

  /* ---------- 2. The course object ---------- */
  function buildCourse(world, def) {
    const G = def || world.golden;
    if (!G) return null;
    const h = solid(world),
      { xs, zs, ys: own } = G.path ? alongPath(G.path) : findRim(world, G),
      side = G.valley === 'right' ? -1 : 1, // the valley is to the left of the line, or to its right
      n = xs.length,
      ss = new Array(n),
      ys = own || new Array(n);
    ss[0] = 0;
    for (let i = 1; i < n; i++) ss[i] = ss[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
    for (let i = 0; i < n && !own; i++) {
      if (G.lineY != null) {
        ys[i] = typeof G.lineY === 'function' ? G.lineY(xs[i], zs[i]) : G.lineY;
        continue;
      }
      // the highest ground from the line to 60 m back from it, on the mountain's side
      const j = Math.min(n - 2, i),
        dx = xs[j + 1] - xs[j],
        dz = zs[j + 1] - zs[j],
        d = Math.hypot(dx, dz) || 1,
        bx = (-side * dz) / d,
        bz = (side * dx) / d;
      let top = -1e9;
      for (let back = 0; back <= 60; back += 15) top = Math.max(top, h(xs[i] + bx * back, zs[i] + bz * back));
      ys[i] = top;
    }
    if (G.lineY == null && !own) for (let pass = 0; pass < 2; pass++) smoothLine(ys);
    const len = ss[n - 1];
    let last = 0; // where locate() found the glider last: the search starts there
    const C = {
      key: G.key || world.key,
      world: world.key,
      def: G,
      name: G.name,
      side,
      len,
      xs,
      zs,
      ys,
      ss,
      stages: [],
      camps: [],
      lights: [],
      rings: [],
      bursts: [],
      thermals: [],
      deadZones: [],
      dives: [], // { s }: where each dive line begins
      at(s, out) {
        out = out || {};
        // (points are evenly spaced in x or along a path, not in s: find the pair that holds s, from a first guess)
        let j = Math.min(n - 2, Math.floor(clamp(s / len, 0, 1) * (n - 1)));
        while (j > 0 && ss[j] > s) j--;
        while (j < n - 2 && ss[j + 1] < s) j++;
        const kk = clamp((s - ss[j]) / (ss[j + 1] - ss[j] || 1), 0, 1),
          dx = xs[j + 1] - xs[j],
          dz = zs[j + 1] - zs[j],
          d = Math.hypot(dx, dz) || 1;
        out.x = lerp(xs[j], xs[j + 1], kk);
        out.z = lerp(zs[j], zs[j + 1], kk);
        out.y = lerp(ys[j], ys[j + 1], kk);
        out.tx = dx / d;
        out.tz = dz / d;
        out.nx = (side * dz) / d; // out toward the valley
        out.nz = (-side * dx) / d;
        return out;
      },
      locate(x, z, out, near) {
        out = out || {};
        // the nearest point of the rim line, looked for near the last one found (the whole line when that is far off). With `near`, an s:
        // within 700 m of the line from there, for a line that comes back past itself (a valley flown up one side and down the other).
        let bi = -1,
          bd = 1e18,
          bk = 0;
        if (near != null) {
          last = Math.min(n - 2, Math.floor(clamp(near / len, 0, 1) * (n - 1)));
          while (last > 0 && ss[last] > near) last--;
          while (last < n - 2 && ss[last + 1] < near) last++;
        }
        const span = near == null && Math.hypot(x - xs[last], z - zs[last]) > 600 ? n : 14,
          i0 = span === n ? 0 : Math.max(0, last - span),
          i1 = span === n ? n - 2 : Math.min(n - 2, last + span);
        for (let i = i0; i <= i1; i++) {
          const ax = xs[i],
            az = zs[i],
            bx = xs[i + 1] - ax,
            bz = zs[i + 1] - az,
            k = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz), 0, 1),
            px = ax + bx * k - x,
            pz = az + bz * k - z,
            d = px * px + pz * pz;
          if (d < bd) {
            bd = d;
            bi = i;
            bk = k;
          }
        }
        last = bi;
        const dx = xs[bi + 1] - xs[bi],
          dz = zs[bi + 1] - zs[bi],
          d = Math.hypot(dx, dz) || 1,
          px = x - lerp(xs[bi], xs[bi + 1], bk),
          pz = z - lerp(zs[bi], zs[bi + 1], bk);
        out.s = lerp(ss[bi], ss[bi + 1], bk);
        out.off = (side * (px * dz - pz * dx)) / d; // along the out normal
        out.y = lerp(ys[bi], ys[bi + 1], bk);
        // before the start and past the end, count the distance along the course's line too
        if (bi === 0 && bk === 0) out.s = (px * dx + pz * dz) / d;
        else if (bi === n - 2 && bk === 1) out.s = len + (px * dx + pz * dz) / d;
        return out;
      },
      dead(s) {
        let most = 0;
        for (const zone of C.deadZones) most = Math.max(most, (1 - zone.lift) * U.bump(s, zone.s0, zone.s1, 150));
        return most;
      },
      stageAt(s) {
        for (let i = C.stages.length - 1; i >= 0; i--) if (s >= C.stages[i].s0) return i;
        return 0;
      }
    };
    layStages(C, G);
    layBeats(C, G);
    C.finish = makeFinish(C, G);
    if (G.build) G.build(C, { lifted, layThermal: (s, room, out) => layThermal(C, s, room, out, {}, {}), SPACING, RING_R, STEP });
    C.lights.sort((a, b) => a.s - b.s);
    C.start = makeStart(C, G);
    return C;
  }

  /* ---------- 3. Stages, camps and the finish ---------- */
  function layStages(C, G) {
    const shares = G.shares || SHARES,
      names = G.stages || ['One', 'Two', 'Three', 'Four', 'Five'];
    let s = 0;
    const p = {};
    shares.forEach((share, i) => {
      const s1 = i === shares.length - 1 ? C.len : s + share * C.len;
      C.stages.push({ name: names[i], s0: s, s1 });
      if (i > 0) {
        C.at(s, p);
        C.camps.push({ s, x: p.x, y: p.y, z: p.z, nx: p.nx, nz: p.nz, tx: p.tx, tz: p.tz, name: 'Camp ' + i });
      }
      s = s1;
    });
  }
  function makeFinish(C, G) {
    const p = C.at(C.len, {});
    if (G.finish) return { s: C.len, x: G.finish.x, y: G.finish.y, z: G.finish.z, r: G.finish.r || 90, name: G.finishName || 'The Summit' };
    return { s: C.len, x: p.x, y: p.y + 40, z: p.z, r: 0, name: G.finishName || 'The End' };
  }

  // Where a run starts: { x, y, z, hx, hz } (hx, hz: the level direction flown). start: { out, up } from the line at s = 0, or { x, y, z, hdg }
  // (hdg: compass-like, rad from -z toward -x, as the glider's yaw).
  function makeStart(C, G) {
    const S0 = G.start || {},
      p = C.at(0, {});
    if (S0.x != null)
      return { x: S0.x, y: S0.y, z: S0.z, hx: S0.hdg != null ? -Math.sin(S0.hdg) : p.tx, hz: S0.hdg != null ? -Math.cos(S0.hdg) : p.tz };
    if (S0.out != null || S0.up != null || !C.lights.length) {
      const x = p.x + p.nx * (S0.out != null ? S0.out : 60),
        z = p.z + p.nz * (S0.out != null ? S0.out : 60);
      return { x, y: lifted(x, p.y + (S0.up != null ? S0.up : 30), z, 30), z, hx: p.tx, hz: p.tz };
    }
    // On the trail: 120 m before the first light, at its height and as far out from the rim, flying at it. Hands off, the first lights
    // are caught.
    const l = C.lights[0],
      at = C.locate(l.x, l.z, {}),
      q = C.at(Math.max(0, at.s - 120), {}),
      x = q.x + q.nx * at.off,
      z = q.z + q.nz * at.off,
      d = Math.hypot(l.x - x, l.z - z) || 1;
    return { x, y: lifted(x, l.y, z, 24), z, hx: (l.x - x) / d, hz: (l.z - z) / d };
  }

  /* ---------- 4. The beats: lights, thermals, rings and bursts ---------- */
  const E = () => SW.engine;
  // Keep a point clear of the ground, the trees and the buildings: raise it until it is `clear` m from them all.
  const _p = new THREE.Vector3();
  function lifted(x, y, z, clear) {
    const eng = E();
    y = Math.max(y, eng.groundAt(x, z) + clear);
    for (let i = 0; i < 6; i++) {
      const room = Math.min(eng.treeClear(_p.set(x, y, z)), eng.boxClear(_p)); // (trees, and houses and the like)
      if (room >= clear) break;
      y += clear - room + 1;
    }
    return y;
  }
  // How far the trail is lifted d m after a burst that throws `up` m: up quickly, then back down over some 300 m.
  const arc = (d, up) => (d < 0 ? 0 : up * smooth(0, 70, d) * smooth(380, 120, d));
  function layBeats(C, G) {
    const p = {},
      q = {};
    C.stages.forEach((stage, si) => {
      const plan = G.plan || PLAN,
        beats = plan[si % plan.length],
        hard = beats.reduce((sum, b) => sum + (b.kind === 'thermal' ? b.len || THERMAL_LEN : b.kind === 'burst' ? BURST_LEN : 0), 0),
        soft = beats.reduce(
          (sum, b) => sum + (b.kind === 'rim' || b.kind === 'dive' || b.kind === 'top' || b.kind === 'gap' ? b.len || 0 : 0),
          0
        ),
        room = stage.s1 - stage.s0 - 260, // (the first 130 m and the last 130 m of a stage are the camp's)
        tight = room < hard + soft * 0.5, // a short stage: everything is squeezed
        kHard = tight ? room / (hard + soft * 0.5) : 1,
        kSoft = tight ? 0.5 * kHard : soft ? (room - hard) / soft : 1;
      let s = stage.s0 + 130,
        burstAt = -1e9, // where the last burst was, and how far it throws
        burstUp = 0;
      for (const b of beats) {
        if (b.kind === 'dead') {
          C.deadZones.push({ s0: s, s1: s + (b.len || 0) * kSoft, lift: b.lift });
          continue;
        }
        if (b.kind === 'gap') {
          s += (b.len || 0) * kSoft;
          continue;
        }
        if (b.kind === 'burst') {
          C.at(s, p);
          const bx = p.x + p.nx * 60,
            bz = p.z + p.nz * 60;
          C.bursts.push({ x: bx, y: lifted(bx, p.y + 8, bz, 22), z: bz, s, used: false });
          burstAt = s;
          burstUp = b.up || 40;
          s += BURST_LEN * kHard;
          continue;
        }
        if (b.kind === 'thermal') {
          const len = (b.len || THERMAL_LEN) * kHard;
          layThermal(C, s, len, b.out, p, q);
          s += len;
          continue;
        }
        // 'rim', 'dive' and 'top': a row of lights
        const blen = (b.len || 0) * kSoft,
          count = Math.max(2, Math.round(blen / SPACING));
        if (b.kind === 'dive') C.dives.push({ s });
        for (let i = 0; i < count; i++) {
          const at = s + (i + 0.5) * (blen / count);
          C.at(at, p);
          // (a 'top' beat comes in over the rim and goes back out over it across its first and last 90 m, at its full height: the
          // trail does not jump the rim's trees between two lights)
          const wave = Math.sin((at / 190) * Math.PI * 2),
            inland = smooth(0, 90, at - s) * smooth(0, 90, s + blen - at),
            out = b.kind === 'top' ? lerp(24, -26 + 10 * wave, inland) : b.out + (b.weave || 0) * wave,
            high =
              b.kind === 'top'
                ? 34 + 6 * Math.cos((at / 140) * Math.PI * 2)
                : b.up +
                  (b.weave || 0) * 0.4 * Math.cos((at / 230) * Math.PI * 2) -
                  (b.kind === 'dive' ? (b.depth || 70) * smooth(0, 0.35 * blen, at - s) * smooth(blen, 0.65 * blen, at - s) : 0),
            x = p.x + p.nx * out,
            z = p.z + p.nz * out;
          C.lights.push({
            x,
            y: lifted(x, p.y + high + arc(at - burstAt, burstUp), z, b.kind === 'top' ? 32 : 28),
            z,
            s: at,
            taken: false
          });
        }
        s += blen;
      }
    });
  }
  /* A thermal at s, `out` m over the valley, in `room` m of the line. From beside the rim a row of lights leads out to it; a ladder of lights
     climbs straight through its middle, at the angle its lift carries a glider up; and from where that comes out a chain of rings dives back
     to the rim, with lights between them. The thermal goes on up to its top (cfg.thermal.over m over the rim) for whoever turns in it. */
  function layThermal(C, s, room, out, p, q) {
    const T = GH.cfg.thermal,
      r = T.r,
      wayOut = clamp(room * 0.3, 200, 420), // m of the line the way out takes
      sAt = s + wayOut + r, // the middle of the thermal
      rise = T.ladder != null ? T.ladder : 110; // m the ladder climbs
    C.at(sAt, p);
    const x = p.x + p.nx * out,
      z = p.z + p.nz * out,
      y0 = E().groundAt(x, z),
      low = Math.max(p.y - 25, y0 + 90), // the height it is entered at
      thermal = { x, z, r, y0, top: p.y + T.over, s: sAt, rim: p.y, low, on: true };
    C.thermals.push(thermal);
    // the way out: from beside the rim to where the ladder starts
    C.at(s, q);
    const fx = q.x + q.nx * 50,
      fz = q.z + q.nz * 50,
      fy = q.y + 5,
      ax = x - p.tx * r * 0.85, // the foot of the ladder
      az = z - p.tz * r * 0.85,
      lead = Math.max(3, Math.round(Math.hypot(ax - fx, az - fz) / SPACING));
    for (let i = 0; i < lead; i++) {
      const k = (i + 0.5) / lead,
        lx = lerp(fx, ax, k),
        lz = lerp(fz, az, k);
      C.lights.push({ x: lx, y: lifted(lx, lerp(fy, low, k), lz, 14), z: lz, s: lerp(s, sAt - r, k), taken: false });
    }
    // the ladder: along the line through the middle, climbing
    const steps = 9;
    for (let i = 0; i < steps; i++) {
      const k = i / (steps - 1),
        along = lerp(-0.85, 0.85, k) * r;
      C.lights.push({
        x: x + p.tx * along,
        y: low + rise * smooth(0, 1, k),
        z: z + p.tz * along,
        s: sAt + along,
        taken: false,
        spiral: true
      });
    }
    // the rings: from where the ladder comes out, down to beside the rim at the end of the room
    const sBack = s + room - 40;
    C.at(sBack, q);
    const bx = x + p.tx * (r + 90), // the first ring
      bz = z + p.tz * (r + 90),
      by = low + rise + 6,
      ex = q.x + q.nx * 55,
      ez = q.z + q.nz * 55,
      ey = q.y + 30,
      dx = ex - bx,
      dy = ey - by,
      dz = ez - bz,
      d = Math.hypot(dx, dy, dz) || 1,
      chain = C.rings.length,
      spots = [0, 0.3, 0.6, 0.9];
    spots.forEach((k, i) => {
      const rx = bx + dx * k,
        rz = bz + dz * k;
      C.rings.push({
        x: rx,
        y: lifted(rx, by + dy * k, rz, RING_R + 8),
        z: rz,
        nx: dx / d,
        ny: dy / d,
        nz: dz / d,
        r: RING_R,
        s: lerp(sAt + r + 90, sBack, k),
        taken: false,
        missed: false,
        chain,
        last: i === spots.length - 1
      });
    });
    // lights down the same dive, between the rings and on to the rim (none within 30 m of a ring: its middle is its own)
    const n = Math.max(2, Math.round(d / (SPACING * 1.5)));
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      if (spots.some(o => Math.abs(o - k) * d < 30)) continue;
      const lx = bx + dx * k,
        lz = bz + dz * k;
      C.lights.push({ x: lx, y: lifted(lx, by + dy * k, lz, 14), z: lz, s: lerp(sAt + r + 90, sBack, k), taken: false });
    }
  }

  // Put every light, ring and burst back for a new run.
  function resetCourse(C) {
    for (const l of C.lights) l.taken = false;
    for (const r of C.rings) r.taken = r.missed = false;
    for (const b of C.bursts) b.used = false;
    for (const t of C.thermals) t.topped = false;
  }
  GH.buildCourse = buildCourse;
  GH.resetCourse = resetCourse;
  GH.RING_R = RING_R;
})();
