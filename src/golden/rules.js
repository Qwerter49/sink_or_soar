/* Golden Hour: the rules. What a run is, from its first second to its result:
     daylight     run.daylight s are left, and they run out in real time. Lights, rings, thermals topped out and camps give some back
                  (cfg.day). At none the sun sets: the last glide (cfg.day.afterglow s) still counts for distance, and a camp reached in it
                  brings the sun back. The run ends when the last glide does.
     collecting   lights within cfg.pick.light m, rings flown through, updraft bursts, thermals entered and topped out
     flow         every one of those fills run.flow; each whole 1 is a boost to spend (SW.golden.action)
     camps        crossing a camp's line gives daylight and is kept as the furthest reached
     the finish   the end of the course: 'summit'
     touching     the mountain never ends a run before sunset: a gust throws the glider back up (flight.js), at a price in daylight
                  (free in the first seconds and once more after: the second wind)
   The main loop calls in (app/main-loop.js): SW.golden.step(h) once a step of the flight, SW.golden.touch() when the glider touches something,
   SW.golden.frame(dt, gdt, t) once a picture and SW.golden.pace(dt) for the game's speed. Everything else hears about it through the events
   (core.js).
   SW.golden.result, after a run: { reason, course, glider, s, len, share, camp, camps, summit, light, lights, rings, tops, touches, time,
     left, topSpeed, score, toGo, toName, best: { s, score, camp, time } (was any a new best), unlocks: [{ glider | course }] }
   Uses: golden/core.js, course.js, flight.js. Used by: golden/boot.js, hud.js. */
'use strict';
(() => {
  const GH = SW.golden,
    cfg = GH.cfg,
    { clamp } = SW.util;
  const _l = {};
  const flying = () => GH.phase === 'run';
  let first = 0, // the first light that can still be near
    endT = 0; // s of the ending left

  /* ---------- A run begins ---------- */
  const built = {}; // by course key: { world, course }
  // The course of a definition, in the world that is built now.
  function courseOf(def) {
    const world = SW.engine.world,
      had = built[def.key];
    if (had && had.world === world && had.def === def) return had.course;
    const course = GH.buildCourse(world, def);
    built[def.key] = { world, def, course };
    return course;
  }
  // Start flying GH.def. The world is built, the classic run is reset (boot.js).
  GH.begin = () => {
    const def = GH.def;
    GH.useCfg(def.cfg);
    const C = (GH.course = courseOf(def));
    GH.resetCourse(C);
    for (const r of C.rings) r.d = null;
    first = 0;
    GH.run = GH.freshRun();
    GH.run.bestS = GH.bestOf(C.key).s;
    GH.result = null;
    GH.setArcade(true);
    const st = C.start;
    GH.place(st.x, st.y, st.z, st.hx, st.hz, GL.vMax * cfg.start.v);
    GH.setPhase('run');
    GH.emit('runStart', { course: C, glider: GL.key });
  };

  /* ---------- Giving ---------- */
  function addFlow(x) {
    const run = GH.run,
      had = Math.floor(run.flow + 1e-6);
    run.flow = Math.min(cfg.flow.most, run.flow + x);
    if (Math.floor(run.flow + 1e-6) > had) GH.emit('flowFull', { flow: run.flow });
  }
  function addDay(s) {
    const run = GH.run;
    if (run.daylight > 0) run.daylight = Math.min(cfg.day.max, run.daylight + s);
    run.gained += s;
  }

  /* ---------- One step of the flight (h: game s) ---------- */
  let boxN = 0; // (the houses are looked at every third step)
  GH.step = h => {
    if (!GH.active || !GH.course) return;
    const run = GH.run,
      C = GH.course,
      p = S.pos;
    if (run.boostT > 0) {
      run.boostT = Math.max(0, run.boostT - h);
      if (!run.boostT) GH.emit('boostEnd', {});
    }
    run.kickT = Math.max(0, run.kickT - h);
    C.locate(p.x, p.z, _l, run.at); // (from where it was: a line that comes back past itself must not swap sides)
    run.at = _l.s;
    run.off = _l.off;
    run.high = p.y - _l.y;
    GH.emit('step', h);
    if (!flying()) return;
    run.s = Math.max(run.s, clamp(_l.s, 0, C.len));
    run.topSpeed = Math.max(run.topSpeed, S.v);

    // lights (sorted by s)
    const L = C.lights,
      near = cfg.pick.light,
      near2 = near * near,
      high = cfg.pick.high;
    while (first < L.length && L[first].s < _l.s - 900) first++;
    for (let i = first; i < L.length; i++) {
      const l = L[i];
      if (l.s > _l.s + 900) break;
      if (l.taken) continue;
      const dx = l.x - p.x,
        dy = l.y - p.y,
        dz = l.z - p.z;
      if (dx * dx + dz * dz > near2 || Math.abs(dy) > high) continue;
      l.taken = true;
      run.light++;
      run.stageGot++;
      run.chain++;
      run.chainT = 0;
      run.bestChain = Math.max(run.bestChain, run.chain);
      const value = cfg.day.light * (run.daylight <= cfg.day.warn ? cfg.day.low : 1); // (a low sun: every light counts for more)
      addDay(value);
      addFlow(cfg.flow.light);
      run.points += cfg.score.light * GH.chainX(); // (a long chain makes every light worth more points)
      GH.emit('light', { item: l, chain: run.chain, value });
    }

    // rings: through the plane of one, inside it
    for (const r of C.rings) {
      if (r.taken || r.missed || Math.abs(r.s - _l.s) > 1500) continue;
      const dx = p.x - r.x,
        dy = p.y - r.y,
        dz = p.z - r.z,
        d = dx * r.nx + dy * r.ny + dz * r.nz; // m past its plane
      if (r.d != null && r.d < 0 && d >= 0) {
        const side = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - d * d));
        if (side < r.r + 4) {
          r.taken = true;
          run.rings++;
          run.stageGot += 3;
          const chain = C.rings.filter(o => o.chain === r.chain && o.taken).length,
            whole = r.last && chain === C.rings.filter(o => o.chain === r.chain).length;
          addDay(cfg.day.ring + (whole ? cfg.day.chain : 0));
          addFlow(cfg.flow.ring);
          run.points += cfg.score.ring * (whole ? 3 : 1);
          GH.emit('ring', { item: r, chain, last: r.last, whole });
          if (whole) GH.toast('RING CHAIN  +' + Math.round(cfg.day.chain + cfg.day.ring) + ' s', 'good');
        }
      }
      r.d = d;
      if (d > 70 && !r.taken) {
        r.missed = true;
        GH.emit('ringMiss', { item: r });
      }
    }

    // updraft bursts
    for (const b of C.bursts) {
      if (b.used || Math.abs(b.s - _l.s) > 400) continue;
      if (Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) > cfg.pick.burst) continue;
      b.used = true;
      run.kickT = cfg.burst.secs;
      addFlow(cfg.flow.ring);
      GH.emit('burst', { item: b });
    }

    // thermals
    let inside = null;
    for (const t of C.thermals) {
      if (Math.abs(t.s - _l.s) > 1500) continue;
      if (Math.hypot(t.x - p.x, t.z - p.z) < t.r && p.y > t.y0 && p.y < t.top + 60) inside = t;
    }
    if (inside !== run.thermal) {
      if (run.thermal) GH.emit('thermalOut', { thermal: run.thermal });
      run.thermal = inside;
      if (inside) GH.emit('thermalIn', { thermal: inside });
    }
    if (inside && !inside.topped && p.y > inside.top - 40) {
      inside.topped = true;
      run.tops++;
      addDay(cfg.day.top);
      addFlow(cfg.flow.top);
      run.points += cfg.score.trick;
      GH.emit('thermalTop', { thermal: inside });
      GH.toast('TOP OF THE THERMAL  +' + cfg.day.top + ' s', 'good');
    }

    // flying close
    const close = S.prox < cfg.skim.near && S.prox > 0 && S.v > GL.vTrim * 0.7 && run.safeT <= 0;
    if (close) {
      run.skimT += h;
      run.skimKind = S.proxKind === 'tree' ? 'trees' : run.off < 40 && run.high < 30 ? 'cliff' : 'ground';
      run.skimAll += h;
      addFlow(cfg.flow.skim * h);
    } else if (run.skimT > 0) {
      if (run.skimT >= cfg.skim.least) {
        const points = Math.round(cfg.score.skim * run.skimT);
        run.points += points;
        GH.emit('skim', { kind: run.skimKind, secs: run.skimT, points });
      }
      run.skimT = 0;
    }

    // into a house or the like (the game's own flight goes through them): a crash
    if (run.safeT <= 0 && (boxN = (boxN + 1) % 3) === 0 && SW.engine.boxClear && SW.engine.boxClear(p) < 1.2) {
      GH.touch(true);
      return;
    }

    // sunk far below the rim, or far out over the valley: no long way down, the gust comes now
    if ((run.high < -cfg.touch.low || run.off > cfg.touch.far) && run.safeT <= 0 && !inside) {
      GH.touch();
      return;
    }

    // a dive line comes up
    const dive = C.dives && C.dives[run.dive];
    if (dive && run.s > dive.s - 80) {
      run.dive++;
      if (run.s < dive.s + 60) GH.toast('DIVE LINE · ' + (SW.PHONE ? 'NOSE DOWN' : '↓') + ' FOR SPEED', 'info', 2.6);
    }

    // the mark of the best run so far comes up
    if (!run.bestSaid && !run.beat && run.bestS > 900 && run.s > run.bestS - 520 && run.s < run.bestS - 150) {
      run.bestSaid = true;
      GH.toast('YOUR BEST: THE ROSE LIGHT AHEAD', 'info', 2.8);
    }

    // past the mark of the best run so far
    if (!run.beat && run.bestS > 400 && run.s > run.bestS && run.bestS < C.len - 60) {
      run.beat = true;
      GH.emit('beat', { s: run.bestS });
    }

    // camps and the finish (near the course only: no cutting across the valley)
    const next = C.camps[run.camp];
    if (next && _l.s >= next.s && Math.abs(_l.off) < 1200) {
      const bonus = GH.campPay().bonus,
        saved = !(run.daylight > 0);
      run.camp++;
      run.stageGot = 0;
      if (saved) {
        run.daylight = bonus * 0.6; // the sun comes back up
        run.sunDown = 0;
        run.warned = false;
      } else addDay(bonus);
      run.points += cfg.score.camp;
      const opened = newlyOpen(() => keepBest(false)).opened; // (a camp is kept at once: what it opens is said here, where it is won)
      run.unlocks.push(...opened);
      GH.emit('camp', { camp: next, index: run.camp, bonus, whole: bonus >= cfg.day.camp, saved, unlocks: opened });
    }
    const F = C.finish;
    if (F.r ? Math.hypot(F.x - p.x, F.y - p.y, F.z - p.z) < F.r : _l.s >= C.len - 2) finish('summit');
  };

  /* ---------- Once a picture (dt: real s) ---------- */
  GH.frame = (dt, gdt, t) => {
    if (!GH.active) return;
    const run = GH.run;
    if (state !== 'paused') {
      if (flying()) {
        run.t += dt;
        run.safeT = Math.max(0, run.safeT - dt);
        run.hitT = Math.max(0, run.hitT - dt);
        run.chainT += dt;
        if (run.chainT > 3.5 && run.chain) {
          if (run.chain >= 8) GH.emit('chainBreak', { chain: run.chain });
          run.chain = 0;
        }
        if (run.daylight > 0) {
          run.daylight -= dt;
          if (run.daylight <= cfg.day.warn && !run.warned) {
            run.warned = true;
            GH.emit('sunLow', { left: run.daylight });
          }
          if (run.daylight > cfg.day.warn + 8) run.warned = false;
          if (run.daylight <= 0) {
            run.daylight = 0;
            GH.emit('sunset', {});
            GH.toast('THE SUN IS DOWN · ONE LAST GLIDE', 'bad');
          }
        } else {
          run.sunDown += dt;
          if (run.sunDown >= cfg.day.afterglow) finish('sunset');
        }
      } else if (GH.phase === 'ending') {
        endT -= dt;
        if (endT <= 0) GH.setPhase('result');
      }
    }
    GH.emit('frame', { dt, gdt, t });
  };

  // The game's speed (x real time), or 0 to leave it to the classic game.
  let pace = 1;
  GH.pace = dt => {
    if (!GH.active || GH.phase === 'title') return 0;
    const to = GH.phase === 'run' ? (typeof WO !== 'undefined' && WO.on ? cfg.pace.slow : cfg.pace.fly) : GH.phase === 'ending' ? 0.6 : 1;
    pace += clamp(to - pace, -dt * 1.2, dt * 0.8);
    if (GH.run.hitT > 0) pace = Math.min(pace, GH.run.hitT > 0.36 ? 0.08 : 0.55); // (a crash: time stops for a beat, then runs up again)
    return pace;
  };

  // What the next camp pays as things stand: all of cfg.day.camp once cfg.day.need of its stage's lights are taken (a ring counts as three),
  // less with fewer, cfg.day.least of it with none. { bonus: s, part: 0 .. 1 }
  const _pay = { bonus: 0, part: 0 };
  GH.campPay = () => {
    const C = GH.course,
      run = GH.run,
      D = cfg.day,
      next = C.camps[run.camp];
    if (!next) return _pay;
    if (next.lights == null) {
      const from = run.camp ? C.camps[run.camp - 1].s : 0;
      next.lights = C.lights.filter(l => l.s > from && l.s <= next.s).length;
    }
    _pay.part = next.lights ? clamp(run.stageGot / (D.need * next.lights), 0, 1) : 1;
    _pay.bonus = Math.round(D.camp * (D.least + (1 - D.least) * _pay.part));
    return _pay;
  };

  // What a light is worth in points, x: one more for every ten lights in a row, up to five.
  GH.chainX = () => Math.min(5, 1 + Math.floor(GH.run.chain / 10));

  /* ---------- Touching the mountain ---------- */
  // hard: it flew into something that a lift clear of the ground does not get it out of (a house): the gust at once.
  GH.touch = hard => {
    if (!GH.active || GH.phase === 'title') return false;
    const run = GH.run,
      T = cfg.touch;
    if (!flying()) {
      GH.gust(run.at);
      return true;
    }
    if (!(run.daylight > 0)) {
      finish('sunset'); // the last glide ends where it touches down
      GH.gust(run.at);
      return true;
    }
    // A graze of the ground or the trees is a bump: lifted clear where it is, flying on. Deep in, against a wall, far down the slope under
    // the rim or scraping again and again, the gust takes it back up beside the rim.
    const again = run.t - run.bumpT < T.again;
    run.bumps = again ? run.bumps + 1 : 1;
    const bumped = hard !== true && run.high > -T.under && run.bumps < 3 && GH.bump(run.at);
    if (run.safeT > 0) {
      if (!bumped) GH.gust(run.at);
      return true; // (still inside the last touch: nothing more is lost)
    }
    run.touches++;
    // A scrape costs a little. A crash costs more each time (T.cost, then T.more on top for each one before, up to T.most), and all of
    // the boost. The first seconds of a run are free, and so is one crash before the first camp.
    let cost = bumped ? T.bump : Math.min(T.most, T.cost + T.more * run.crashes);
    const early = run.t < T.free;
    if (early) cost = 0;
    else if (!bumped && run.secondWind > 0 && run.camp === 0) {
      run.secondWind--;
      cost = 0;
    }
    if (!bumped && cost) run.crashes++;
    run.daylight = Math.max(1, run.daylight - cost);
    if (run.chain >= 8) GH.emit('chainBreak', { chain: run.chain });
    run.chain = 0;
    run.flow = bumped || !cost ? Math.max(0, run.flow - cfg.touch.flow) : 0; // (hitting the hill pays nothing: the boost goes too)
    if (bumped) {
      GH.emit('scrape', { x: S.pos.x, y: S.pos.y, z: S.pos.z, cost });
      if (cost) GH.toast('SCRAPE  −' + cost + ' s', 'bad');
      run.safeT = T.safeBump;
      run.bumpT = run.t;
    } else {
      GH.emit('secondWind', { left: run.secondWind, cost, early, x: S.pos.x, y: S.pos.y, z: S.pos.z });
      GH.gust(run.at);
      run.safeT = T.safe;
      run.bumps = 0;
      run.hitT = 0.5;
      run.skimT = 0; // (the scrape along the wall that ended in it earns nothing)
    }
    return true;
  };

  /* ---------- Boost ---------- */
  // Space, a tap, pad A while flying. true: a boost was spent.
  GH.boost = () => {
    const run = GH.run;
    if (!flying() || run.boostT > 0) return false;
    if (run.flow < 1) {
      // (a bar that looks full is full)
      if (run.flow < 0.9) {
        GH.emit('noBoost', {});
        return false;
      }
      run.flow = 1;
    }
    run.flow -= 1;
    run.boostT = cfg.boost.secs;
    run.boosts++;
    GH.emit('boost', { left: Math.floor(run.flow + 1e-6) });
    return true;
  };

  /* ---------- The end of a run ---------- */
  // Keep what this run reached. whole: the run is over (counts the run, the score and a finish).
  function keepBest(whole) {
    const run = GH.run,
      key = GH.course.key,
      best = (GH.save.best[key] = Object.assign({ s: 0, camp: 0, summit: 0, left: 0, score: 0, time: 0 }, GH.save.best[key])),
      was = Object.assign({}, best);
    best.s = Math.max(best.s, Math.round(run.s));
    best.camp = Math.max(best.camp, run.camp);
    if (whole) {
      GH.save.runs++;
      best.score = Math.max(best.score, run.score);
      if (run.reason === 'summit') {
        best.summit++;
        best.left = Math.max(best.left, Math.floor(run.daylight));
        best.time = best.time ? Math.min(best.time, Math.round(run.t)) : Math.round(run.t);
      }
    }
    GH.keep();
    return was;
  }
  // What a change of the best results opens: { was: what change() gave back, opened: [{ glider } | { course }] }.
  function newlyOpen(change) {
    const open = thing => GH.unlocked(thing),
      had = { gliders: GH.gliders.filter(open), courses: GH.courses.filter(open) },
      was = change(),
      opened = [];
    for (const g of GH.gliders) if (!had.gliders.includes(g) && open(g)) opened.push({ glider: g });
    for (const c of GH.courses) if (!had.courses.includes(c) && open(c)) opened.push({ course: c });
    return { was, opened };
  }
  function finish(reason) {
    const run = GH.run,
      C = GH.course;
    if (run.over) return;
    run.over = true;
    run.reason = reason;
    const summit = reason === 'summit',
      K = cfg.score;
    run.score = Math.round(
      run.s * K.m + run.points + (summit ? K.summit + Math.floor(run.daylight) * K.left : 0) // (lights, rings, camps and style are in points)
    );
    const { was, opened } = newlyOpen(() => keepBest(true)),
      now = GH.save.best[C.key],
      unlocks = run.unlocks.concat(opened); // (with what the camps of this run opened)
    const next = C.camps[run.camp];
    GH.result = {
      reason,
      course: C.key,
      glider: GL.key,
      s: run.s,
      len: C.len,
      share: run.s / C.len,
      camp: run.camp,
      camps: C.camps.length,
      summit,
      light: run.light,
      lights: C.lights.length,
      rings: run.rings,
      tops: run.tops,
      touches: run.touches,
      time: run.t,
      left: run.daylight,
      topSpeed: run.topSpeed,
      bestChain: run.bestChain,
      score: run.score,
      toGo: summit ? 0 : (next ? next.s : C.len) - run.s, // m short of the next camp, or of the finish
      toName: next ? next.name : C.finish.name,
      best: {
        s: run.s > was.s + 1,
        score: run.score > was.score,
        camp: run.camp > was.camp,
        time: summit && (!was.time || run.t < was.time)
      },
      was,
      now,
      unlocks
    };
    endT = summit ? 6 : 2.6;
    GH.setPhase('ending');
    GH.emit('runEnd', { reason, result: GH.result });
    for (const u of unlocks) GH.emit('unlock', u);
  }
  GH.finish = finish;
})();
