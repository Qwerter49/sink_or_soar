/* Scenic Route, things drawn in the world: the wiring. Listens to the mode's events (SW.scenic.on), builds the pieces of this folder,
   moves them each picture and takes them away when the mode goes off. The mode needs nothing but this folder's script tags.
   Uses: SW.scenic (N: active, phase, leg, air.thermals, route.sights, view, on), every other file in this folder (FX = SW.scenicFx),
     SW.engine (scene, camera, renderer, groundAt), SW.gfx.level(), and the game's globals S (flight state) and windHere (sim/wind.js).
   Load order: last of this folder, after the mode's own files. Loads without doing anything when SW.scenic is not there.

   What is read, and when:
     legStart      the landing field moves to N.leg.field (field.own: the site's own target and windsock stand there, ours stay away);
                   the leg's thermals are laid; the sights are built the first time (and again if their number changes)
     frame         the planned line (to N.leg.aim while planning, to N.leg.target while flying or climbing), the ring at N.leg.reach,
                   the brighter thermal (the one nearest a cloud that is aimed at or picked), the windsock, the sights; the hawks
                   beside the glider on the long middle of a glide (N.leg.t, N.leg.look, tune.company; N.toast names the first, once a day)
     touch         the touchdown puff          lift    the leaves
     dayEnd        dusk
   A sight may carry water: false (a pond where the map has water already: no water of ours is laid there).
   The time of day comes from the leg's hour (N.leg.hour, 24 h): mist in the morning, dusk in the evening (tune.hours), and dusk after
   dayEnd. A leg without an hour: mist on the first leg, dusk on the last (N.route.legs gives the number of legs).
   The mode can also set it itself: SW.scenicFx.stage.setDusk(0..1) and
   setMist(0..1) override that until the next legStart. Numbers to tune: SW.scenicFx.tune. */
(() => {
  'use strict';
  const FX = SW.scenicFx,
    N = SW.scenic;
  if (!FX || !N || !N.on) return;

  const TUNE = (FX.tune = {
    hdrGain: 2.2, // how much brighter the glowing shaders draw on Ultra and Max
    line: { plan: 0.9, fly: 0.45 }, // the planned line while planning, and once under way (fainter: the choice is made)
    mist: { morning: 0.7, day: 0, dusk: 0.35 },
    // 24 h: the morning mist lifts between the first two, the evening comes on between the last two
    hours: { mist: [9, 11], dusk: [17.5, 19.5] },
    sightSeen: 9000, // m: a sight is drawn within this of the camera
    /* Hawks beside the glider on a glide (birds.js): only this far or more from the place it flies to, where there is little else to
       look at, and not with less than `low` m of air under the glider (they fly below its wing); the first after this many s of the
       glide, the second after `second`. */
    company: { far: 380, low: 50, after: 5, second: 16 }
  });

  const E = SW.engine;
  let P = null,
    sights = [],
    builtSights = -1,
    dusk = 0,
    duskWant = 0,
    mistWant = 0,
    hailed = null; // the trip on which the hawk beside the glider has been named
  const quality = () => (SW.gfx && SW.gfx.level && SW.gfx.level() !== 'low' ? 'high' : 'phone');
  const hdr = () => !!(SW.gfx && SW.gfx.level && (SW.gfx.level() === 'ultra' || SW.gfx.level() === 'max'));
  const flying = () => (typeof S !== 'undefined' ? S : null);
  const groundAt = (x, z) => (E.groundAt ? E.groundAt(x, z) : 0);

  function pieces() {
    if (P) return P;
    const o = { parent: E.scene, quality: quality(), groundAt };
    P = {
      field: FX.field(o),
      line: FX.line(o),
      lift: FX.lift(o),
      reach: FX.reach(o),
      puff: FX.puff(o),
      leaves: FX.leaves(o),
      mist: FX.mist(o),
      flies: FX.fireflies(o)
    };
    if (N.view) N.view.plain = false; // the mode's stand-in shapes are not needed any more
    return P;
  }

  function buildWorld() {
    const th = (N.air && N.air.thermals) || [],
      si = (N.route && N.route.sights) || [];
    P.lift.setThermals(th); // every leg has its own clouds
    if (si.length !== builtSights) {
      sights.forEach(s => s.dispose());
      sights = si.map((s, i) =>
        FX.sights.place(s.kind, s.x, s.z, { parent: E.scene, quality: quality(), groundAt, seed: i + 1, water: s.water })
      );
      builtSights = si.length;
    }
  }

  function legCount() {
    const legs = (N.route && N.route.legs) || N.legs;
    return Array.isArray(legs) ? legs.length : typeof legs === 'number' ? legs : 0;
  }

  // The thermal under a cloud that is aimed at or picked: the nearest one within its own radius x 2, or -1.
  function thermalOf(target) {
    const th = (N.air && N.air.thermals) || [];
    if (!target || target.kind !== 'cloud') return -1;
    let best = -1,
      bestD = 1e9;
    for (let i = 0; i < th.length; i++) {
      const d = Math.hypot(th[i].x - target.x, th[i].z - target.z);
      if (d < bestD && d < th[i].r * 2 + 150) {
        best = i;
        bestD = d;
      }
    }
    return best;
  }

  const _wind = new THREE.Vector3(),
    _at = new THREE.Vector3(),
    _to = new THREE.Vector3();
  function windAt(p) {
    if (typeof windHere !== 'function') return null;
    try {
      windHere(p, _wind, true);
      return _wind;
    } catch (e) {
      return null;
    }
  }

  function frame(e) {
    if (!P || N.phase === 'off') return;
    const dt = Math.min(0.1, (e && e.dt) || 1 / 60),
      cam = E.camera,
      st = flying(),
      leg = N.leg || {},
      phase = N.phase;
    FX.u.gain.value = hdr() ? TUNE.hdrGain : 1;
    FX.frame(dt, cam, E.renderer);
    dusk += (duskWant - dusk) * Math.min(1, dt * 0.25); // the evening comes on over several seconds

    // the planned line, and which thermal is the one
    const planning = phase === 'plan',
      under = phase === 'fly' || phase === 'climb',
      goal = planning ? leg.aim : under ? leg.target : null;
    if (st && goal)
      P.line.update(dt, {
        from: st.pos,
        to: _to.set(goal.x, goal.y, goal.z),
        camera: cam,
        strength: planning ? TUNE.line.plan : TUNE.line.fly,
        warm: planning ? 0 : 1
      });
    else P.line.update(dt, { from: st && st.pos, to: null, camera: cam });
    P.lift.setTarget(thermalOf(goal));
    // on the long middle of a glide a hawk comes up beside the glider, then a second: something to look at where the ground is far
    const C = TUNE.company,
      far = st && goal && phase === 'fly' && !leg.look ? Math.hypot(goal.x - st.pos.x, goal.z - st.pos.z) : 0,
      company = far > C.far && leg.t > C.after && !(st.agl < C.low) ? (leg.t > C.second ? 2 : 1) : 0;
    if (company && leg.t > C.after + 4 && hailed !== N.trip) {
      hailed = N.trip; // (said once a day)
      if (N.toast) N.toast('A hawk comes alongside');
    }
    P.lift.update(dt, { pilot: st && st.pos, vel: st && st.vel, company });
    P.reach.update(dt, { at: leg.reach, reaches: !!leg.reaches, show: (planning || phase === 'fly') && !!leg.reach, camera: cam });

    const field = leg.field;
    P.field.update(dt, { wind: field ? windAt(_at.set(field.x, field.y + 6, field.z)) : null, dusk });
    P.puff.update(dt);
    P.leaves.update(dt, { pos: st && st.pos });
    P.mist.update(dt, { amount: mistWant, dusk, camera: cam });
    P.flies.update(dt, { amount: dusk });
    for (const s of sights) {
      const near = s.group.position.distanceTo(cam.position) < TUNE.sightSeen;
      s.group.visible = near;
      if (near) s.update(dt, { dusk, wind: null });
    }
  }

  const safe = fn => e => {
    if (P) fn(e || {});
  };
  N.on('legStart', e => {
    pieces();
    buildWorld();
    const leg = (e && e.leg) || N.leg,
      n = (e && e.n) || 1,
      f = leg && leg.field;
    if (f) {
      P.field.moveTo(f.x, f.z, { own: !!f.own, from: leg.start }); // own: the site has its target and windsock there already
      P.mist.moveTo(f.x, f.z);
      P.flies.moveTo(f.x, groundAt(f.x, f.z), f.z);
    }
    // the time of day: from the leg's hour when it has one, else from where the leg is in the day
    const hour = leg && typeof leg.hour === 'number' ? leg.hour : null,
      last = legCount() > 1 && n >= legCount(),
      ramp = (a, b, v) => Math.max(0, Math.min(1, (v - a) / (b - a)));
    if (hour !== null) {
      duskWant = ramp(TUNE.hours.dusk[0], TUNE.hours.dusk[1], hour);
      mistWant = Math.max(TUNE.mist.morning * (1 - ramp(TUNE.hours.mist[0], TUNE.hours.mist[1], hour)), TUNE.mist.dusk * duskWant);
    } else {
      duskWant = last ? 1 : 0;
      mistWant = n <= 1 ? TUNE.mist.morning : last ? TUNE.mist.dusk : TUNE.mist.day;
    }
  });
  N.on('frame', frame);
  N.on(
    'touch',
    safe(e => {
      const st = flying();
      if (st) P.puff.fire(st.pos.x, groundAt(st.pos.x, st.pos.z), st.pos.z, e.soft !== false);
    })
  );
  N.on(
    'lift',
    safe(() => P.leaves.fire())
  );
  N.on(
    'dayEnd',
    safe(() => {
      duskWant = 1;
      mistWant = TUNE.mist.dusk;
    })
  );
  N.on('phase', e => {
    if (!e || e.to !== 'off' || !P) return;
    sights.forEach(s => s.dispose());
    sights = [];
    Object.values(P).forEach(p => p && p.dispose());
    P = null;
    builtSights = -1;
    dusk = duskWant = mistWant = 0;
  });

  // For the mode, the console and the tests.
  FX.stage = {
    get pieces() {
      return P;
    },
    get sights() {
      return sights;
    },
    get dusk() {
      return dusk;
    },
    setDusk(k) {
      duskWant = Math.max(0, Math.min(1, k));
    },
    setMist(k) {
      mistWant = Math.max(0, Math.min(1, k));
    }
  };
})();
