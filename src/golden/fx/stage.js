/* Golden Hour effects: the wiring. Listens to the mode's events (SW.golden.on), builds every piece of this folder from SW.golden.course
   when a run starts, moves them each picture, and takes them away when the mode goes off. The mode needs nothing but this folder's
   script tags.
   Uses: SW.golden (golden/core.js: events, run, course, cfg), every other file in this folder (FX = SW.goldenFx), SW.engine (scene, camera,
     renderer, groundAt, treeClear), SW.gfx.level(), and the game's globals S (flight state), SPAN (half span, m).
   Load order: last of this folder, after golden/core.js. Loads without doing anything when SW.golden is not there (the Arcade, a test page).

   What is drawn when (to stay near 40 draw calls):
     always, one or two draw calls each   lights, rings, thermals, ridge streaks, bursts, hawks, trails, speed lines, dust, the beacon's light
     only the two nearest                 camp gates (the next camp's and the one just crossed)
     only within CAMP_SEEN / TOWER_SEEN   the camps' tents and fire, the beacon's stone tower
   Numbers to tune are in TUNE; the lead can change them at run time through SW.goldenFx.tune. */
(() => {
  'use strict';
  const FX = SW.goldenFx,
    GH = SW.golden;
  if (!FX || !GH || !GH.on) return;

  const TUNE = (FX.tune = {
    hdrGain: 2.2, // how much brighter the glowing shaders draw on Ultra and Max (their picture turns light above white into glow)
    trail: { idle: 0.22, skim: 0.75, boost: 1 }, // wingtip trail brightness
    rush: { from: 24, full: 44, most: 0.3 }, // speed lines without a boost: none below `from` m/s, `most` at `full` m/s
    dust: 0.55, // dust in the air at the start of a run; it rises to 1 as the daylight runs out
    ridgeStep: 12, // m of course between two ridge streaks (phones: x 2.5)
    campSeen: 1500, // m: a camp's tents and fire are drawn within this
    towerSeen: 4000, // m: the beacon's stone tower is drawn within this
    hawks: 3, // in each thermal
    fireworks: 16, // s of fireworks at the finish
    nextLight: 1 // brightness of the marker on the next light to take (0 = none)
  });

  const E = SW.engine;
  let P = null, // the pieces, made on the first run
    course = null,
    gates = [],
    camps = [],
    boosting = false,
    won = false,
    dusk = 0; // 0 by day, eases to 1 after the sun has set
  let sunDown = false;
  const quality = () => (SW.gfx && SW.gfx.level && SW.gfx.level() !== 'low' ? 'high' : 'phone');
  const hdr = () => !!(SW.gfx && SW.gfx.level && (SW.gfx.level() === 'ultra' || SW.gfx.level() === 'max'));
  const flying = () => (typeof S !== 'undefined' ? S : null);
  const halfSpan = () => (typeof SPAN !== 'undefined' ? SPAN : 5.3);

  /* ---------- Building ---------- */
  function pieces() {
    if (P) return P;
    const o = { parent: E.scene, quality: quality() };
    P = {
      orbs: FX.orbs(o),
      rings: FX.rings(o),
      lift: FX.lift(o),
      bursts: FX.bursts(o),
      birds: FX.birds(o),
      trails: FX.trails(o),
      boost: FX.boost(o),
      gust: FX.gust(o),
      motes: FX.motes(o),
      fireworks: FX.fireworks(o),
      next: FX.pillar({ radius: 1.1, height: 46, color: FX.COLORS.gold, minPx: 2.5, nearFade: false }), // the beam through the next light
      best: FX.pillar({ radius: 5, height: 260, color: new THREE.Color(1.0, 0.36, 0.55), minPx: 6 }), // the mark to beat (below)
      beacon: null
    };
    for (const m of [P.next, P.best]) {
      m.dispose = () => {
        E.scene.remove(m);
        m.geometry.dispose();
        m.material.dispose();
      };
      m.visible = false;
      E.scene.add(m);
    }
    return P;
  }

  // The feet of the ridge streaks: along the whole rim, out where the lift band is, low on the face so that they climb past the rim.
  function ridgeFeet(C) {
    const feet = [],
      rnd = FX.rand(5),
      at = {},
      step = TUNE.ridgeStep * (quality() === 'phone' ? 2.5 : 1);
    for (let s = 0; s < C.len; s += step) {
      const strength = 1 - (C.dead ? C.dead(s) : 0);
      if (strength < 0.08) continue;
      C.at(s, at);
      const out = 12 + rnd() * 75,
        x = at.x + at.nx * out,
        z = at.z + at.nz * out,
        ground = E.groundAt ? E.groundAt(x, z) : at.y - 200;
      feet.push({ x, y: Math.max(ground + 4, at.y - 150 + rnd() * 90), z, nx: at.nx, nz: at.nz, strength });
    }
    return feet;
  }

  // A level, treeless spot for a camp's tents near (x, z), a little back from the rim; null when there is none.
  function campSpot(c) {
    if (!E.groundAt) return null;
    const p = new THREE.Vector3();
    let best = null,
      bestSlope = 0.18; // the most the ground may rise or fall over 8 m, as a share
    for (let back = 14; back <= 70; back += 8)
      for (let along = -48; along <= 48; along += 12) {
        const x = c.x - c.nx * back + c.tx * along,
          z = c.z - c.nz * back + c.tz * along,
          y = E.groundAt(x, z);
        const slope = Math.max(Math.abs(E.groundAt(x + 8, z) - y), Math.abs(E.groundAt(x, z + 8) - y)) / 8;
        if (slope >= bestSlope) continue;
        if (E.treeClear && E.treeClear(p.set(x, y + 2, z)) < 7) continue;
        bestSlope = slope;
        best = { x, y, z };
      }
    return best;
  }

  function clearCourse() {
    gates.forEach(g => g.dispose());
    camps.forEach(c => c.dispose());
    gates = [];
    camps = [];
    if (P && P.beacon) {
      P.beacon.dispose();
      P.beacon = null;
    }
    course = null;
  }

  function build(C) {
    const p = pieces(),
      o = { parent: E.scene, quality: quality() };
    clearCourse();
    course = C;
    p.orbs.clear();
    C.lights.forEach((l, i) => {
      l.fx = p.orbs.add(l.x, l.y, l.z, 'mote');
    });
    p.rings.set(C.rings);
    C.rings.forEach((r, i) => (r.fx = i));
    p.lift.setThermals(C.thermals);
    p.lift.setRidge(ridgeFeet(C));
    p.bursts.set(C.bursts);
    C.bursts.forEach((b, i) => (b.fx = i));
    p.birds.setThermals(C.thermals, TUNE.hawks);
    C.camps.forEach((c, i) => {
      gates.push(FX.gate(Object.assign({ x: c.x, y: c.y, z: c.z, nx: c.nx, nz: c.nz, span: 300 }, o)));
      const spot = campSpot(c);
      if (spot)
        camps.push(
          FX.camp(Object.assign({ x: spot.x, y: spot.y, z: spot.z, seed: i + 1, heading: Math.atan2(c.tx, c.tz), beam: false }, o))
        );
      else camps.push(null);
    });
    camps = camps.map(c => c || { group: new THREE.Group(), setLit() {}, update() {}, dispose() {} });
    if (C.finish) {
      const f = C.finish,
        ground = E.groundAt ? E.groundAt(f.x, f.z) : f.y;
      p.beacon = FX.beacon(Object.assign({ x: f.x, y: ground, z: f.z }, o));
    }
  }

  function reset() {
    if (!P || !course) return;
    P.orbs.reset();
    P.bursts.reset();
    P.trails.reset();
    P.fireworks.stop();
    gates.forEach(g => g.reset());
    camps.forEach(c => c.setLit(false));
    if (P.beacon) P.beacon.reset();
    course.rings.forEach((r, i) => P.rings.state(i, 'wait'));
    boosting = won = false;
    dusk = 0;
    sunDown = false;
    unblink();
  }

  /* ---------- Each picture ---------- */
  const _cam = new THREE.Vector3();
  function ringStates() {
    const R = course.rings;
    let chain = -1,
      nextFound = false;
    for (let i = 0; i < R.length; i++) {
      const r = R[i];
      if (r.chain !== chain) {
        chain = r.chain;
        nextFound = false;
      }
      if (r.taken)
        P.rings.state(i, 'gone'); // (while it is still flashing, rings.js keeps the flash)
      else if (r.missed) P.rings.state(i, 'missed');
      else if (!nextFound) {
        nextFound = true;
        P.rings.state(i, r.last ? 'rich' : 'next');
      } else P.rings.state(i, 'wait');
    }
  }

  /* The next light to take: the first one ahead along the course that is not taken. It gets ripples of light round it (orbs.js) and a short beam
     through it, which glides from light to light, so that a new player sees which row to follow where rows weave or cross. */
  const _at = {},
    _goal = new THREE.Vector3();
  let nextTick = 0,
    nextShown = 0;
  function nextLight(st, dt) {
    if (--nextTick <= 0) {
      nextTick = 6; // looked for every 6th picture
      const s = course.locate ? course.locate(st.pos.x, st.pos.z, _at).s : GH.run.s;
      let best = null;
      for (const l of course.lights) if (!l.taken && l.s > s - 15 && (!best || l.s < best.s)) best = l;
      nextShown = best && best.s - s < 900 ? 1 : 0;
      if (best) _goal.set(best.x, best.y - 14, best.z);
      P.orbs.markNext(best && nextShown ? best.fx : -1, TUNE.nextLight);
    }
    const beam = P.next;
    if (beam.power < 0.02 && nextShown) beam.position.copy(_goal); // (appearing: no glide in from the last place)
    beam.position.lerp(_goal, Math.min(1, dt * 10));
    beam.power = beam.power + (nextShown * TUNE.nextLight * 2.2 - beam.power) * Math.min(1, dt * 6);
  }

  function frame(e) {
    if (!P || !course || GH.phase === 'off') return;
    const dt = Math.min(0.1, e.dt),
      cam = E.camera,
      run = GH.run,
      st = flying();
    FX.u.gain.value = hdr() ? TUNE.hdrGain : 1;
    FX.frame(dt, cam, E.renderer);
    _cam.copy(cam.position);

    P.orbs.update(dt, { pilot: st && st.pos });
    ringStates();
    P.rings.update(dt);
    P.bursts.update(dt);
    P.birds.update(dt, { pilot: st && st.pos });
    P.gust.update(dt, { pos: st && st.pos });
    P.fireworks.update(dt);
    thrown(dt);

    const inRun = GH.phase === 'run' || GH.phase === 'ending';
    if (st && inRun) {
      const skim = run.skimT > 0,
        strength = boosting ? TUNE.trail.boost : skim ? TUNE.trail.skim : TUNE.trail.idle;
      P.trails.update(dt, {
        pos: st.pos,
        quat: st.q,
        halfSpan: halfSpan(),
        strength: Math.min(1, strength + dusk * 0.3),
        boost: boosting ? 1 : 0
      });
      if (skim) skimSparks(st, dt);
      nextLight(st, dt);
      const R = TUNE.rush,
        rush = Math.max(0, Math.min(1, (st.v - R.from) / (R.full - R.from))) * R.most;
      P.boost.update(dt, { camera: cam, pos: st.pos, quat: st.q, vdir: st.vdir, speed: st.v, amount: boosting ? 1 : rush });
    } else {
      P.trails.group.visible = false;
      P.next.power = 0;
      P.orbs.markNext(-1, 0);
      P.boost.update(dt, { camera: cam, amount: 0 });
    }
    // the dust thickens as the daylight runs out
    const day = GH.cfg && GH.cfg.day ? Math.max(0, Math.min(1, run.daylight / GH.cfg.day.start)) : 1;
    // after sunset it is thick and slow, like fireflies; every camp along the ridge is lit by then (see 'sunset' below)
    dusk += ((sunDown ? 1 : 0) - dusk) * Math.min(1, dt * 0.5);
    P.motes.update(dt, { camera: cam, amount: TUNE.dust + (1 - TUNE.dust) * (1 - day) + dusk * 0.8 });

    // gates: the next camp's and the one just crossed; camps: within sight
    const next = Math.min(course.camps.length - 1, run.camp || 0);
    for (let i = 0; i < gates.length; i++) {
      gates[i].group.visible = i === next || i === next - 1;
      if (gates[i].group.visible) gates[i].update(dt);
      const c = camps[i],
        near = c.group.position.distanceTo(_cam) < TUNE.campSeen;
      c.group.visible = near;
      if (near) c.update(dt, null);
    }
    if (P.beacon) P.beacon.update(dt, { camera: cam, towerSeen: TUNE.towerSeen });
  }

  // Sparks torn off both wingtips while flying close to a cliff, the trees or the ground: a few each frame, thrown back and down.
  const _tip = new THREE.Vector3();
  function skimSparks(st, dt) {
    const n = quality() === 'phone' ? 1 : 2,
      half = halfSpan();
    if (Math.random() > dt * 60 * 0.6) return; // about 0.6 x n sparks a wingtip each 60th of a second
    for (let side = -1; side <= 1; side += 2)
      for (let k = 0; k < n; k++) {
        _tip
          .set(side * half * 0.97, 0.05, 1.5)
          .applyQuaternion(st.q)
          .add(st.pos);
        const back = -st.v * 0.35;
        P.fireworks.spark(
          _tip.x,
          _tip.y,
          _tip.z,
          st.vdir.x * back + (Math.random() - 0.5) * 6,
          st.vdir.y * back + (Math.random() - 0.3) * 5,
          st.vdir.z * back + (Math.random() - 0.5) * 6,
          FX.COLORS.gold,
          0.45 + Math.random() * 0.3
        );
      }
  }

  /* ---------- The events ---------- */
  /* A crash throws the glider. For a moment the one in the picture tumbles, a roll and a nod, and for as long as no hit counts it
     blinks. The picture only: the flight goes on from where the gust put the glider (flight.js), and the camera, placed before this,
     keeps its own line. */
  const THROWN = { tumble: 0.8, blink: 2.2 }; // s
  let tumbleT = 0,
    tumbleSide = 1,
    blinkT = 0,
    blinkWas = null; // whether the glider was to be seen before the blinking began
  const _tq = new THREE.Quaternion(),
    _tz = new THREE.Vector3(0, 0, 1),
    _tx = new THREE.Vector3(1, 0, 0);
  function unblink() {
    if (blinkWas !== null) glider.visible = blinkWas;
    blinkWas = null;
    blinkT = tumbleT = 0;
  }
  function thrown(dt) {
    if (typeof glider === 'undefined') return;
    if (GH.phase !== 'run') return unblink();
    if (tumbleT > 0) {
      tumbleT = Math.max(0, tumbleT - dt);
      const k = 1 - tumbleT / THROWN.tumble,
        out = 1 - (1 - k) ** 3;
      glider.quaternion
        .multiply(_tq.setFromAxisAngle(_tz, tumbleSide * out * Math.PI * 2))
        .multiply(_tq.setFromAxisAngle(_tx, Math.sin(k * Math.PI) * 0.7));
    }
    if (blinkT > 0) {
      if (blinkWas === null) blinkWas = glider.visible;
      blinkT = Math.max(0, blinkT - dt);
      if (blinkT <= 0) return unblink();
      glider.visible = blinkWas && Math.floor(blinkT * 12) % 3 !== 0; // (out for one beat in three)
    }
  }
  const safe = fn => e => {
    if (P && course) fn(e || {});
  };
  GH.on('runStart', e => {
    const C = (e && e.course && e.course.lights ? e.course : null) || GH.course;
    if (!C) return;
    if (C !== course) build(C);
    reset();
    // the mark to beat: a rose shaft beside the rim where the best run on this course so far ended (none on a first run, or once the end
    // was reached). It goes out when it is passed.
    const s = GH.run ? GH.run.bestS : 0;
    P.best.visible = s > 400 && s < C.len - 60;
    if (P.best.visible) {
      C.at(s, _at);
      P.best.position.set(_at.x + _at.nx * 45, _at.y - 50, _at.z + _at.nz * 45);
      P.best.power = 4;
    }
  });
  GH.on(
    'beat',
    safe(() => {
      P.best.visible = false;
    })
  );
  GH.on('frame', frame);
  GH.on(
    'light',
    safe(e => {
      if (e.item && e.item.fx != null) P.orbs.collect(e.item.fx);
    })
  );
  GH.on(
    'ring',
    safe(e => {
      if (e.item && e.item.fx != null) P.rings.flash(e.item.fx);
    })
  );
  GH.on(
    'burst',
    safe(e => {
      if (e.item && e.item.fx != null) P.bursts.use(e.item.fx);
    })
  );
  GH.on(
    'camp',
    safe(e => {
      const i = e.index != null ? e.index : course.camps.indexOf(e.camp);
      // (index may count from 1, as the camp's name does: light the gate that belongs to this camp object when it is given)
      const k = e.camp ? course.camps.indexOf(e.camp) : i;
      const at = k >= 0 ? k : i;
      if (gates[at]) gates[at].cross();
      if (camps[at]) camps[at].setLit(true);
      // three shells over the gate, ahead of the glider
      const c = course.camps[at];
      if (c)
        for (let k = 0; k < 3; k++)
          P.fireworks.shell(
            c.x + c.tx * (150 + k * 60) + c.nx * (60 + k * 50),
            c.y + 90 + k * 25,
            c.z + c.tz * (150 + k * 60) + c.nz * (60 + k * 50)
          );
    })
  );
  GH.on(
    'boost',
    safe(() => {
      boosting = true;
      const st = flying();
      if (st) P.boost.fire(st.pos, st.q);
    })
  );
  GH.on('boostEnd', () => (boosting = false));
  GH.on(
    'secondWind',
    safe(e => {
      P.gust.fire();
      sparks(e, 3); // (where it hit, before the gust took it away)
      tumbleT = THROWN.tumble;
      tumbleSide = Math.random() < 0.5 ? -1 : 1;
      blinkT = THROWN.blink;
    })
  );
  GH.on(
    'flowFull',
    safe(() => P.boost.pulse())
  );
  // topping out a thermal: one golden shell overhead, at the cloud
  GH.on(
    'thermalTop',
    safe(() => {
      const st = flying();
      if (st) P.fireworks.shell(st.pos.x + st.vdir.x * 60, st.pos.y + 30, st.pos.z + st.vdir.z * 60, FX.COLORS.gold);
    })
  );
  // A bump against the ground, the trees or a cliff: sparks and a puff of dust where it touched.
  GH.on(
    'scrape',
    safe(e => sparks(e, 1))
  );
  // many: x as many of them (a crash).
  function sparks(e, many) {
    {
      const st = flying();
      if (!st) return;
      const x = e.x == null ? st.pos.x : e.x,
        y = e.y == null ? st.pos.y - 1 : e.y,
        z = e.z == null ? st.pos.z : e.z,
        n = (quality() === 'phone' ? 12 : 30) * many,
        dust = new THREE.Color(0.5, 0.42, 0.3);
      for (let k = 0; k < n; k++) {
        const a = Math.random() * 6.283,
          v = 5 + Math.random() * 12,
          fwd = st.v * 0.5;
        // sparks: thrown forward with the glider, fanned out and up
        P.fireworks.spark(
          x,
          y,
          z,
          st.vdir.x * fwd + Math.cos(a) * v,
          2 + Math.random() * 9,
          st.vdir.z * fwd + Math.sin(a) * v,
          k % 3 ? FX.COLORS.amber : FX.COLORS.white,
          0.35 + Math.random() * 0.4,
          0.13
        );
        // dust: large, dim, slow, left behind
        if (k % 2 === 0)
          P.fireworks.spark(
            x,
            y,
            z,
            Math.cos(a) * v * 0.35,
            1 + Math.random() * 3,
            Math.sin(a) * v * 0.35,
            dust,
            0.9 + Math.random() * 0.6,
            0.9
          );
      }
    }
  }
  // The low sun: the gate ahead and the beacon call a little louder (the dust thickens by itself with the daylight).
  GH.on(
    'sunLow',
    safe(() => {
      const next = gates[Math.min(gates.length - 1, GH.run.camp || 0)];
      if (next) next.beckon();
    })
  );
  // Sunset is quiet: no flash. Every camp along the ridge lights its fire and lanterns, and the air fills with slow motes.
  GH.on(
    'sunset',
    safe(() => {
      sunDown = true;
      camps.forEach(c => c.setLit(true));
    })
  );
  GH.on(
    'runEnd',
    safe(e => {
      boosting = false;
      if (e.reason !== 'summit' || won) return;
      won = true;
      const f = course.finish;
      if (P.beacon) P.beacon.reach();
      if (f) P.fireworks.show(f.x, f.y + 60, f.z, TUNE.fireworks);
    })
  );
  GH.on('phase', e => {
    if (!e || e.to !== 'off' || !P) return;
    clearCourse();
    Object.values(P).forEach(p => p && p.dispose());
    P = null;
  });

  // For the console and the tests: the pieces as they are now.
  FX.stage = {
    get pieces() {
      return P;
    },
    get gates() {
      return gates;
    },
    get camps() {
      return camps;
    },
    build,
    reset
  };
})();
