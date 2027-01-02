/* The other pilots in cross-country. Ten gliders launch with you and fly the same task: glide toward the next turnpoint, top up in
   thermals when they get low, and land in goal. Each has a skill level that sets glide speed, sink, how well they climb and how they pick
   thermals, and a strategy (STYLES).
   Skills spread wide, so only about six make goal reliably. Every day each pilot has a form: on a bad day
   (much rarer for the best) they climb worse and miss more thermals. Any pilot can miss a thermal (arrive, find nothing, go on
   looking); get low with nothing in reach and they land out. Weaker pilots miss far more often.
   Every pilot is scored like you (src/sim/free-score.js): turnpoints, goal, placing, distance, spot and landing. R.finishDay() flies
   the rest of the day fast when you land, so the result screen shows everyone.
   Rivals are drawn as copies of your glider in other sail colours, with a name tag above them.
   Free flying (R.free, set by src/modes/day-rivals.js for the Daily comp): the same pilots without a task. They stay near launch, climb in what they find,
   soar the ridge, and go to the landing field when they get low. Everything about how they fly is shared; `free` below marks what differs.
   The Wingman Weekend (R.spot, set there too) flies either way, and everybody who can lands on the landing field's target, because it pays.
   Uses: util/util.js, world/engine-world.js, world/worlds/lookout.js, world/worlds/hensons.js, sim/wind.js, sim/launch.js, sim/flight.js,
     sim/coring.js, modes/launch-line.js, app/main-loop.js (simSpeed), config/gliders.js, world/cloud-base.js, world/birds.js, modes/xc.js, THREE (three.js r128, loaded from index.html).
   Used by: render/glider-model.js, app/run-state.js, sim/scoring.js, sim/free-score.js, ui/hud.js, ui/menus.js, ui/analysis.js,
     modes/spectate.js, modes/day-rivals.js, app/main-loop.js. Tests: tests/rival-circles.cjs, tests/airframe.cjs.
*/
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth } = U;
  const G = 9.81,
    TURN_RATE = 0.55,
    CIRCLE_SPEED = 13,
    SLIDE_S = 2, // s: how long a circle takes to move over to a new center...
    EASE_S = 1.5, // ...and to change its speed
    MIN_CLEAR = 40, // m over the ground, but for landing...
    OFF_RIDGE = 60, // m over the slope: flying free and sinking on the ridge, they leave for the landing field with this much left
    HELD_S = 6; // ...and for how long, sinking, that may hold them up over the slope when they fly free: then they go and land
  const PILOTS = [
    { name: 'MARA', skill: 0.98, style: 'racer' },
    { name: 'JONAS', skill: 0.92, style: 'ridge' },
    { name: 'LIA', skill: 0.85, style: 'gambler' },
    { name: 'THEO', skill: 0.78, style: 'cautious' },
    { name: 'NINA', skill: 0.71, style: 'follower' },
    { name: 'OSKAR', skill: 0.63, style: 'racer' },
    { name: 'PAULA', skill: 0.5, style: 'ridge' },
    { name: 'RAFE', skill: 0.38, style: 'follower' },
    { name: 'SUKI', skill: 0.26, style: 'cautious' },
    { name: 'BEN', skill: 0.14, style: 'gambler' }
  ];
  /* Strategies. racer: only strong climbs, leaves high, fast glides. gambler: straight down
     the line, glides deep before looking. cautious: takes any climb, tops out every one, leaves the start late. ridge: runs the brow
     when the leg follows the ridge. follower: waits after the start, then goes for the thermals other pilots are already circling in.
     minW: weakest climb taken (m/s); lowK: how early they start looking (x the skill's low point); leave: m below the top they leave;
     course: how much the line matters; quit: average climb (m/s) below which they give up a thermal; wait: s after the start;
     fast: glide speed factor (and sink with it). How careful each is stands in CAUTION; a pilot's r.St holds both. */
  const STYLES = {
    racer: { minW: 2.2, lowK: 1.0, leave: 250, course: 0.95, quit: 0.9, wait: 0, fast: 1.08 },
    gambler: { minW: 2.0, lowK: 0.8, leave: 200, course: 1.15, quit: 0.8, wait: 0, fast: 1.04 },
    cautious: { minW: 1.5, lowK: 1.45, leave: 70, course: 0.35, quit: 0.35, wait: 75, fast: 0.93 },
    ridge: { minW: 1.9, lowK: 1.0, leave: 150, course: 0.6, quit: 0.7, wait: 25, fast: 1, ridge: true },
    follower: { minW: 1.7, lowK: 1.1, leave: 150, course: 0.55, quit: 0.6, wait: 100, fast: 1, gaggle: true }
  };
  /* mc: share of their usual climb they expect next (speed to fly, mcVf); arrive, margin: height (m) and share of the glide kept in hand on
     final glide (finalGlide); commit: how much higher (m) they give up and pick a field (commitAGL). */
  const CAUTION = {
    racer: { mc: 1, arrive: 45, margin: 0.05, commit: -10 },
    gambler: { mc: 0.85, arrive: 35, margin: 0.03, commit: -25 },
    cautious: { mc: 0.45, arrive: 160, margin: 0.2, commit: 60 },
    ridge: { mc: 0.7, arrive: 90, margin: 0.1, commit: 0 },
    follower: { mc: 0.65, arrive: 110, margin: 0.12, commit: 0 }
  };
  // Day form: the chance of a bad day and of missing a thermal both fall steeply with skill.
  const BAD_DAY = s => 0.07 + 0.35 * Math.pow(1 - s, 1.3),
    MISS = s => 0.03 + 0.35 * Math.pow(1 - s, 1.5);
  const R = (SW.rivals = { list: [], events: [], PILOTS, BAD_DAY });
  // Free flying: null, or { home: { x, y, z } (where they glide back to between climbs; y: the height of launch), down (true: everybody goes to land) }.
  R.free = null;
  R.spot = false; // true: the landing field's target counts whatever else they did. r.goLand sends a pilot down to it
  R.topUp = false; // free flying, just off the ramp: they climb out in the house thermals first, as before the start of a task
  const live = () => SW.xc.started || (!!R.free && !R.topUp); // choosing their own climbs: past the start of a task, or free flying
  const pace = () => (SW.day.on ? clamp(SW.day.now.strength, 0.3, 1) : 1); // a day with a clock: a climb worth taking is a weaker one while the day's thermals are weak
  const _p = new THREE.Vector3();
  let shown = false;
  // The brow of the ridge of the world being flown (for ridge soaring), or null.
  const GEO = () => {
    const w = SW.engine.world,
      lift = w && { lookout: SW.lookoutLift, hensons: SW.hensonsLift }[w.key];
    return lift ? lift.geo : null;
  };
  // Not launched yet (queueing, walking up or running down the ramp), and landed (in goal or out).
  const onRamp = r => r.mode === 'wait' || r.mode === 'walk' || r.mode === 'run';
  const isDown = r => r.mode === 'down' || r.mode === 'out';
  const aglOf = r => r.pos.y - SW.engine.groundAt(r.pos.x, r.pos.z); // height over the ground (m)
  /* The real air where they are: lift > 0, sink < 0 (m/s). They stay out of the clouds: over the last 100 m under base they pull in and take
     less and less of the lift, and at base none. */
  const airAt = r => {
    const L = SW.engine.liftAt(_p.copy(r.pos)),
      b = SW.cloudBase(SW.engine.world.key);
    return L > 0 ? L * smooth(b + 10, b - SW.CLOUD.fade, r.pos.y) : L;
  };
  // An angle brought into -PI..PI.
  const wrap = a => {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  };

  function makeLabel(name) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 64;
    const g = cv.getContext('2d');
    if (g && g.fillRect) {
      g.fillStyle = 'rgba(12,24,40,.75)';
      g.fillRect(0, 0, 256, 64);
      g.fillStyle = '#fff';
      g.font = 'bold 40px "Barlow Condensed", Arial Narrow, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(name, 128, 34);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false, fog: false })
    );
    sp.scale.set(0.15, 0.0375, 1);
    sp.position.set(0, 2.8, 0);
    sp.renderOrder = 6;
    (SW.labels = SW.labels || []).push(sp.material); // (off in photos and recordings: modes/clips.js)
    return sp;
  }

  R.makeLabel = makeLabel; // (the name tags of the Jungfrau Cup's pilots: src/modes/cup-pilots.js)

  // glider-model.js calls this once the player's glider exists. factory(index) returns a glider copy. R.reset sets the day's values.
  R.init = (scene, factory) => {
    R.list = PILOTS.map((p, i) => {
      const mesh = factory(i);
      mesh.visible = false;
      mesh.add(makeLabel(p.name));
      scene.add(mesh);
      const St = { ...STYLES[p.style], ...CAUTION[p.style] };
      return {
        ...p,
        base: p.skill,
        St0: St,
        St,
        mesh,
        pos: new THREE.Vector3(),
        yaw: 0,
        net: 0,
        mode: 'wait',
        next: 0,
        goalTime: 0,
        seed: 0.3 + 1.7 * i
      };
    });
  };

  // How a pilot flies today, from their form (0..1, their skill as the day finds it), bad day and ridge running. R.reset rolls these.
  R.setForm = (r, { form: s, bad, ridgeRun }) => {
    /* The glider they fly: one of their own (r.gear: { key, eff }, src/modes/day-rivals.js), in the Wingman Weekend of career mode the same as yours, as worn
       as yours is, and else one like yours as it comes from the maker */
    const base = GLIDERS[r.gear ? r.gear.key : GL.key],
      B = (r.wing = r.gear ? SW.career.withGear(base, r.gear.eff, true) : SW.wingman.on() ? SW.career.worn(base) : base),
      SP = GLIDERS.sport,
      gV = B.vBG ? B.vBG / SP.vBG : 1,
      gS = B.LD ? (gV * SP.LD) / B.LD : 1,
      St = r.St;
    Object.assign(r, { form: s, bad, ridgeRun });
    // Gliders differ from the Sport 3 these numbers were set for: scale the pilots' speed by its best-glide speed and
    // their sink by its glide (loose VG polars, GLIDERS in src/config/gliders.js). A Sport 3 and a Falcon as they come: about 1 and 1.
    r.vG = (11 + 2.5 * s) * gV * St.fast;
    r.sinkG = (1.35 - 0.25 * s) * gS * St.fast * St.fast; // 25-30 mph, glide ~8.5-11:1
    r.lowAGL = ((750 - 250 * s) * St.lowK - (r.bad ? 150 : 0)) * ((SW.engine.world && SW.engine.world.lookEarly) || 1); // (a bad day: pushes on too low before looking)
    r.leave = St.leave + 60 * (1 - s);
    r.course = (0.2 + 0.7 * s) * St.course;
    r.miss = MISS(r.skill) * (r.bad ? 3 : 1);
    r.sight = (700 + 1900 * s) * (r.bad ? 0.65 : 1) * ((SW.engine.world && SW.engine.world.seeFar) || 1); // how far away they spot a working thermal (m)
    r.vg = r.vgWant = hasVG(r) ? 0.25 : 0;
    r.climbAvg = St.minW * 0.8;
  };
  // On top, ready to launch, with nothing of the last flight left.
  R.readyUp = r => {
    Object.assign(r, { mode: 'wait', dnf: false, goLand: false, placed: false, launched: false, lp: null, lt: 0, next: 0, goalTime: 0 });
    Object.assign(r, { s: null, turn: 0, walkV: 0, lift: 1, stood: null }); // the line for the ramp (launch-line.js)
    Object.assign(r, { soft: false, injured: false, tier: 0, landKind: null, spotD: null, L: null, tag: '' }); // the landing
    Object.assign(r, { th: null, avgC: 0, inT: 0, skip: [], ridgeAvg: 1, fg: false, fgVf: 1, fgT: 0 }); // climbs and final glide
    Object.assign(r, { held: 0, vf: 1, vfWant: 1, air: 0, uw: 0, cw2: 0, bank: 0, disp: null }); // the flying and the drawing
  };
  R.outNames = []; // competition: pilots not flying today (out for good, or missing days: src/modes/comp.js); run-state sets it each day
  R.reset = () => {
    R.styleModels(); // the other gliders look like yours (src/render/glider-model.js)
    R.flying = false; // (a fly-out still running for the last flight is dropped: R.flyOut)
    for (const r of R.list) {
      const out = R.outNames.includes(r.name); // out of the competition, or missing days after a crash on an earlier day: doesn't fly
      R.readyUp(r);
      if (out) r.mode = 'out';
      r.dnf = out;
      r.path = []; // 3D track every 2 s of the day clock, for the post-flight analysis
      r.mesh.visible = false;
      const T = SW.tour, // (none in the Arcade)
        skill = T ? T.skillOf(r.name, r.base) : r.base; // (in career mode's Tour they get better, and have moods: modes/tour.js)
      r.skill = skill;
      if (T) r.St = T.mood(r.name, r.St0);
      const bad = Math.random() < BAD_DAY(r.skill); // a bad day: off the pace, and misses thermals
      const s = clamp(r.skill + (Math.random() - 0.5) * 0.12 - (bad ? 0.25 : 0), 0, 1);
      const ridgeRun = !!r.St.ridge || Math.random() < 0.25; // rides the ridge the whole way when the task follows it: the ridge stylists always, a quarter of the rest on any day
      R.setForm(r, { form: s, bad, ridgeRun });
    }
    R.events.length = 0;
    R.pre = true;
  };

  /* Off the ramp like you: the same launch dive as yours (src/sim/flight.js runLaunch/step: depth launchDiveDeg, eased in, held, eased out
     over ~1.4 s, shallower in a strong wind), flown as a point mass: the speed builds in the dive and is spent in the pull-out, with the
     pilot's own drag (sinkAt). Then it settles to trim and the normal flying takes over. */
  const D2R = Math.PI / 180;
  function launchDive(r) {
    const wk = Math.min(1, launchWK()),
      dv = (2 + 2 * wk) * D2R,
      pa = clamp(20 * D2R, dv, 24 * D2R);
    return {
      t: 0,
      T: 3.4 + 0.8 * wk,
      v: Math.max(r.runV || RUN_V, V_STALL * 1.25),
      gam: -pa,
      G0: Math.max(pa, dv + (2 + 7 * wk) * D2R),
      G1: launchDiveDeg(wk, r.wing.ldK || 1) * D2R,
      wk
    };
  }
  function launchStep(r, dt) {
    const L = r.lp,
      W = windNow(r.pos.y),
      n = Math.ceil(dt / 0.05),
      h = dt / n,
      vT = r.vG;
    for (let i = 0; i < n; i++) {
      L.t += h;
      const rem = L.T - L.t;
      let gT;
      if (rem > 0) gT = -(lerp(L.G0, L.G1, smooth(0, lerp(0.7, 1.1, L.wk), L.t)) * Math.min(1, smooth(0, 1.4, rem)));
      else gT = clamp(-Math.atan(sinkAt(r, 1) / vT) + (0.5 * (L.v - vT)) / vT, -0.35, 0.25); // settling to trim: a little nose-up while still fast
      L.gam += clamp((gT - L.gam) * 1.4, -0.35, 0.35) * h;
      L.v = Math.max(vT * 0.8, L.v + (-G * Math.sin(L.gam) - (G * sinkAt(r, L.v / vT, 0)) / L.v) * h);
      const air = airAt(r),
        vh = L.v * Math.cos(L.gam);
      r.pos.x += (-Math.sin(r.yaw) * vh + W.x) * h;
      r.pos.z += (-Math.cos(r.yaw) * vh + W.z) * h;
      r.pos.y += (L.v * Math.sin(L.gam) + air) * h;
      r.air = air;
    }
    r.vf = (L.v * Math.cos(L.gam)) / vT;
    r.pitchD = L.gam;
    if (L.t > L.T + 2.5) {
      r.lp = null;
      r.vf = clamp(r.vf, VF_MIN, VF_MAX);
    } // trimmed out: the normal flying takes over
  }
  function launch(r) {
    r.mode = 'glide';
    r.lp = launchDive(r);
    r.launchT = r.lp.T + 2.5;
    r.lt = 0;
    r.launched = true;
    r.y0 = r.pos.y;
  }
  /* The pilots stand in line behind the ramp (modes/launch-line.js) and launch one at a time: each in turn walks to the top of the ramp, runs
     down it and flies off the end, about 15 s apart, the first ~10 s after you go.
     Launch order (competition, src/modes/comp.js): the previous day's top score goes first. Pilots ahead of you have already
     launched by the time you stand on the ramp (flown through quickly when the day starts: R.pre); the rest follow you. */
  const RAMP_GAP = 15,
    RAMP_FIRST = 10,
    RUN_A = 3.2,
    RUN_V = 11;
  R.order = null; // names in launch order, 'YOU' among them; null = you first, then the list order
  function slotOf(r) {
    const o = R.order,
      names = o && o.includes('YOU') ? o.filter(n => n === 'YOU' || R.list.some(q => q.name === n)) : null;
    const k = names && names.includes(r.name) ? names.indexOf(r.name) : null,
      me = names ? names.indexOf('YOU') : -1;
    if (k === null) {
      const i = R.list.indexOf(r);
      return { q: i, slot: RAMP_FIRST + RAMP_GAP * i };
    }
    return k < me ? { q: k, slot: -RAMP_GAP * (me - k) - 45 } : { q: k - 1, slot: RAMP_FIRST + RAMP_GAP * (k - me - 1) };
  }
  const line = SW.launchLine;
  function queue(r) {
    const so = slotOf(r);
    line.place(r, so.q);
    r.slot = so.slot;
  }
  /* The q-th in line (0 first), to follow you off the ramp: their runs begin FOLLOW_GAP s apart, the first one that long after yours. slot: when each
     has to start walking for that, in s after you went (the clock that freeStep is given). */
  const FOLLOW_GAP = 5;
  R.lineUp = (r, q) => {
    line.place(r, q);
    r.slot = FOLLOW_GAP * (q + 1) - line.spotOf(0) / line.WALK;
  };
  // How near the ramp r may come behind those who are walking up to it
  function behind(r) {
    let to = 0;
    for (const o of R.list) if (o !== r && o.mode === 'walk' && o.s != null && r.s != null && o.s < r.s) to = Math.max(to, o.s + 4);
    return to;
  }
  /* A site with no launch on foot (world.towOnly): they are towed up one after the other, TOW_GAP s apart, and you see each from where the tug lets
     go, TOW_UP m over the field, near a house thermal. */
  const TOW_FIRST = 40,
    TOW_GAP = 40,
    TOW_UP = 762;
  function towStep(r, t) {
    const { q } = slotOf(r);
    if (t < TOW_FIRST + TOW_GAP * q) return;
    const { lz } = SW.engine.world,
      a = q * 2.4;
    r.pos.set(lz.x + Math.sin(a) * 700, 0, lz.z + Math.cos(a) * 700);
    r.pos.y = SW.engine.groundAt(r.pos.x, r.pos.z) + TOW_UP;
    r.yaw = wrap(a + Math.PI / 2);
    r.runV = RUN_V;
    launch(r);
    r.lp = null; // (off the tug: no dive)
    r.launchT = 0;
  }
  function rampStep(r, dt, t) {
    // 'wait' in the line, moving up -> 'walk' to the top of the ramp -> 'run' down it -> launch off the end
    const E = SW.engine,
      rp = E.world.ramp;
    if (r.mode === 'wait' && t >= r.slot) r.mode = 'walk';
    if (r.mode === 'wait') return void line.walk(r, dt, R.list);
    if (r.mode === 'walk') {
      const to = behind(r);
      if (line.walk(r, dt, R.list, to) && !to && !R.list.some(o => o.mode === 'run')) {
        r.mode = 'run';
        r.yaw = 0;
      }
      return;
    }
    // run: straight down the ramp, faster and faster
    r.runV = Math.min(RUN_V, r.runV + RUN_A * dt);
    r.pos.z -= r.runV * dt;
    r.pos.x += (rp.x - r.pos.x) * Math.min(1, dt * 2);
    r.pos.y = E.groundAt(r.pos.x, r.pos.z) + 2.7;
    if (r.pos.z < rp.zEnd) launch(r);
  }

  // A world lists its working thermals as { x, z, r, w (climb m/s), top } through world.rivalThermals(t).
  let thList = null,
    thAt = -1e9;
  const rivalThermals = () => {
    const w = SW.engine.world,
      t = SW.wind.t;
    if (!w || !w.rivalThermals) return SW.thermals;
    if (Math.abs(t - thAt) > 1) {
      thList = w.rivalThermals(t);
      thAt = t;
    }
    return thList;
  };
  /* Where a thermal's core is at height y, as [x, z] (one array, reused). Three kinds (world.rivalThermals): cd = a cloud thermal, drawn out
     from its cloud's origin; dage = drifts as a whole with the wind; lk = leans downwind with height above g0;
     at(y, out) = knows its own place, as it bends through the winds of several valleys (worlds/jungfrau-thermals.js). */
  const _vm = { x: 0, z: 0, speed: 0 },
    _c = [0, 0];
  function coreAt(t, y) {
    if (t.at) return t.at(y, _c);
    _c[0] = t.x;
    _c[1] = t.z;
    if (!t.lk && t.dage == null && !t.cd) return _c;
    const V = SW.wind.mean(y, _vm),
      d = t.cd;
    if (d) {
      _c[0] = d.ox + V.x * d.age * d.k;
      _c[1] = d.oz + (V.z * d.k + d.ana) * d.age;
    } else {
      const k = t.dage ?? t.lk * Math.max(0, y - (t.g0 || 0));
      _c[0] = t.x + V.x * k;
      _c[1] = t.z + V.z * k;
    }
    return _c;
  }
  /* What a pilot can see of a thermal (no beelines to the best lift without a sign of it). A thermal is only a choice if
     something marks it: another pilot circling in it (they can see it works and about how well), a flock of birds circling (where, roughly
     how strong), or its cumulus (only a rough place: the core is somewhere under it, upwind or down, and the cloud says little about the
     climb). Returns null for an unmarked thermal, else { w: the climb they expect, off: how far off their aim is (m) }. */
  const hash3 = (a, b, c) => {
    const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
    return v - Math.floor(v);
  };
  const _mk = { w: 0, off: 0 };
  const mark = (w, off) => {
    _mk.w = w;
    _mk.off = off;
    return _mk;
  };
  /* The line from a pilot to (tx, tz) at airspeed v in this wind, in one reused object: ux, uz its direction, uw the tailwind along it, ok
     whether they can hold it at all, sp the speed over the ground along it when crabbing (0 when not). */
  const _to = { ux: 0, uz: 0, uw: 0, ok: false, sp: 0 };
  function lineTo(r, tx, tz, v, W) {
    const dx = tx - r.pos.x,
      dz = tz - r.pos.z,
      dl = Math.hypot(dx, dz) || 1;
    _to.ux = dx / dl;
    _to.uz = dz / dl;
    const uw = (_to.uw = _to.ux * W.x + _to.uz * W.z),
      q = v * v - (W.x * W.x + W.z * W.z) + uw * uw;
    _to.ok = q > 0;
    _to.sp = q > 0 ? uw + Math.sqrt(q) : 0;
    return _to;
  }
  // How far a glide from h metres above the ground carries toward (tx, tz) in this wind (their own feel for it).
  const reach = (r, tx, tz, h) => (h * lineTo(r, tx, tz, r.vG, windNow(r.pos.y)).sp) / r.sinkG;
  function sign(r, t, cx, cz, d) {
    if (!CFG.sign) return mark(t.w, 0);
    const kx = Math.round(t.x / 150),
      kz = Math.round(t.z / 150),
      h = hash3(r.seed, kx, kz);
    // is p within `core` m of the thermal and `sight` m of this pilot?
    const near = (p, core, sight) => Math.hypot(p.x - cx, p.z - cz) < core && Math.hypot(p.x - r.pos.x, p.z - r.pos.z) < sight;
    for (const q of R.list)
      if (q !== r && q.mode === 'circle' && q.avgC > 0.3 && near(q.pos, 260, 3500)) return mark(q.avgC + r.sinkG * 1.02, 25);
    if (state === 'flying' && (S.lift || 0) > 0.8 && near(S.pos, 220, 3500)) return mark(t.w, 30); // you, climbing in it
    const B = SW.birdMarks ? SW.birdMarks() : [];
    for (const F of B) if (near(F, 250, 2200)) return mark(t.w * (0.75 + 0.5 * h), 50);
    if (!live()) return mark(t.w * (0.7 + 0.6 * h), 60); // before the start: the house thermals by launch, everyone knows them (and watches the gaggle)
    const base = (SW.xc.task && SW.xc.task.base) || SW.cloudBase(SW.engine.world.key); // (the task's cloud base, as its cylinders are drawn)
    if (t.top >= base - 320 && r.pos.y < base - 40 && d < r.sight)
      return mark(t.w * (0.5 + 1.0 * h), (90 + 200 * hash3(r.seed, kz, kx)) * (1.25 - 0.5 * r.form));
    return null;
  }
  // The best thermal for this pilot on the way to tp, or null: weak pilots take the nearest, strong ones weigh it against the course.
  function pickThermal(r, tp) {
    let best = null,
      bc = Infinity;
    const now = SW.wind.t,
      St = r.St;
    for (const t of rivalThermals()) {
      if (R.free && tooFarBack(t.x, r.pos.y, t.z)) continue;
      if (t.ymin && r.pos.y < t.ymin + 50) continue; // (a cloud thermal's column starts well above the ground)
      const [cx, cz] = coreAt(t, r.pos.y),
        d = Math.hypot(cx - r.pos.x, cz - r.pos.z);
      if (d > (live() ? r.sight : 2600) || t.top < r.pos.y + 200) continue; // (racing: only what this pilot can read from the sky)
      const mk = sign(r, t, cx, cz, d);
      if (!mk) continue; // nothing shows it's there
      if (live() && mk.w < pace() * St.minW * (0.85 + 0.15 * r.form)) continue; // (racing: each strategy has its own idea of a climb worth stopping for)
      if (r.skip.some(q => q.until > now && Math.hypot(q.x - t.x, q.z - t.z) < 250)) continue; // missed it: looks elsewhere
      if (live() && r.launchT <= 0 && 0.8 * reach(r, cx, cz, r.pos.y - SW.engine.groundAt(cx, cz) - 100) < d) continue; // out of glide reach (with a margin for sink on the way)
      let cost = d + r.course * Math.hypot(t.x - tp.x, t.z - tp.z) - r.course * 60 * mk.w;
      if (St.gaggle && R.list.some(q => q !== r && q.mode === 'circle' && q.th && Math.hypot(q.cx - cx, q.cz - cz) < 250)) cost -= 900; // others are climbing in it
      if (St.shadow && state === 'flying' && (S.lift || 0) > 0.8 && Math.hypot(S.pos.x - cx, S.pos.z - cz) < 250) cost -= 1400; // you are: your shadow in the Tour
      if (St.minW < 1.8) cost -= 150 * mk.w; // (cautious: the strongest nearby, not the best placed)
      if (cost < bc) {
        bc = cost;
        best = t;
        r.pickOff = mk.off;
      }
    }
    if (best) setAim(r, best);
    return best;
  }
  function setAim(r, t) {
    // where they think the core is: off by the sign's error, the same way each time they look at that thermal
    const kx = Math.round(t.x / 150),
      kz = Math.round(t.z / 150),
      a = 6.283 * hash3(r.seed + 9, kx, kz),
      m = (r.pickOff || 40) * (0.4 + 0.6 * hash3(kz, r.seed + 4, kx));
    r.aimX = Math.cos(a) * m;
    r.aimZ = Math.sin(a) * m;
  }

  function nearestThermal(r) {
    let best = null,
      bd = 1e9;
    for (const t of rivalThermals()) {
      if (t.ymin && r.pos.y < t.ymin) continue;
      const [cx, cz] = coreAt(t, r.pos.y),
        d = Math.hypot(cx - r.pos.x, cz - r.pos.z);
      if (d < bd && d < 2500) {
        const mk = sign(r, t, cx, cz, Math.min(d, 2500));
        if (mk) {
          bd = d;
          best = t;
          r.pickOff = mk.off;
        }
      }
    }
    if (best) setAim(r, best);
    return best;
  }
  /* Flying like a pilot, not a robot. On top of the AI's choices: speed-to-fly (faster in sink, slower in lift, sink from the polar's
     curve), the wind drifts them (they crab into it to hold their line), the same turbulence you feel (vertical gusts, heading and roll
     knocks), a wandering line and uneven circles. */
  const CFG = (SW.rivalCfg = { stf: 1, drift: 1, bumps: 1, sign: 1, slip: 1 }); // (test switches)
  const _wv = { x: 0, z: 0, speed: 0 };
  const windNow = y => (CFG.drift ? SW.wind.mean(y, _wv) : ((_wv.x = _wv.z = 0), _wv));
  const noise = (k, t) =>
    (0.55 * Math.sin(t * 1.3 + k * 7.1) +
      0.4 * Math.sin(t * 2.7 + k * 3.3 + 1) +
      0.3 * Math.sin(t * 5.1 + k * 1.9 + 2) +
      0.2 * Math.sin(t * 9.7 + k * 5.5)) /
    0.54;
  function bumps(r) {
    // turbulence strength here (as the pilot's: wind level, low over the ground, the world's rough air), 0..~1.5
    const L = CFG.bumps ? windRow() : null;
    if (!L || !L.turb) return 0;
    const agl = aglOf(r),
      w = SW.engine.world,
      tw = w.turbAt ? w.turbAt(r.pos) : 0; // (none over the flat land of Florida)
    return (SW.wind.gustK() + tw) * L.turb * 0.3 * (0.5 + 0.5 * smooth(300, 25, agl)) * (1 + 0.3 * Math.min(Math.abs(r.air), 2.5));
  }
  /* Pitch and VG. The polar: sink at airspeed factor vf
     (x their trim speed), shaped like a flex wing's (Sport 3: ~1.8x the trim sink at 1.5x trim speed, VG loose). VG (only on a glider that
     has one): pulled on for the glides it cuts the sink at speed by up to ~21% (Sport 3 at 40 mph: 365 -> 290 fpm); they let it
     off to climb and to land (tight VG turns badly: wider, sinkier circles). */
  const hasVG = r => !!r.wing.vg;
  function sinkAt(r, vf, vg) {
    const d = vf - 1,
      k = d >= 0 ? 1 + 0.6 * d + 2.0 * d * d : 1 + 0.6 * d;
    return r.sinkG * k * (1 - 0.21 * (vg ?? r.vg) * smooth(1.0, 1.5, vf));
  }
  const VF_MIN = 0.85,
    VF_MAX = 1.6,
    VF_FINAL = 1.75;
  /* Top speed. A flex wing is flown no faster than ~85% of its VNE (Sport 3: ~45 mph). */
  const vfTop = (r, k) => Math.min(k, r.wing.vne ? (0.85 * r.wing.vne) / r.vG : 1.25);
  /* Speed to fly (MacCready): the airspeed that makes the best speed over the ground toward where they are going, counting the climb they
     expect at the next thermal (mc), the air they are in now (faster in sink, slower in lift) and the wind along their line (faster into a
     headwind). Racers set a high mc, the cautious a low one; everyone lowers it when they get low. Weaker pilots get it less right (closer
     to trim). On final glide the speed comes from the height they have to spare (finalGlide). */
  function mcVf(r, air) {
    const { uw, cw2, mc } = r;
    let best = 1,
      bv = -1e9;
    for (let vf = VF_MIN, top = vfTop(r, VF_MAX); vf <= top + 1e-6; vf += 0.05) {
      const v = r.vG * vf,
        q = v * v - cw2;
      if (q <= 0) continue;
      const gs = uw + Math.sqrt(q),
        den = sinkAt(r, vf, r.vgWant) - air + mc;
      const val = den > 0.05 ? gs / den : 1e6 - vf; // (lift stronger than the sink: fly slow and take it)
      if (val > bv) {
        bv = val;
        best = vf;
      }
    }
    return lerp(1, best, 0.45 + 0.55 * r.form);
  }
  function stf(r, air, dt) {
    if (!CFG.stf) return r.sinkG;
    r.stfT = (r.stfT || 0) - dt;
    if (r.stfT <= 0) {
      r.stfT = 0.5;
      r.vfWant = r.fg ? r.fgVf : mcVf(r, air);
    }
    r.vgWant = !hasVG(r) ? 0 : r.fg ? 1 : smooth(0.98, 1.2, r.vfWant) * 0.75 + 0.25; // VG: 1/4 slow, full once they're pulled in
    r.vg = lerp(r.vg, r.vgWant, Math.min(1, dt * 0.4)); // (a few seconds to pull the rope)
    r.vf = lerp(r.vf, r.vfWant, Math.min(1, dt * 0.8));
    return sinkAt(r, r.vf);
  }
  function steer(r, ax, az, dt) {
    const t = SW.wind.t,
      k = r.seed,
      v = r.vG * r.vf,
      W = windNow(r.pos.y);
    // the heading that holds the line to the target in this wind (crabbing), plus a slow wander and turbulence knocks
    const { ux, uz, uw, ok, sp } = lineTo(r, ax, az, v, W);
    const axv = ux * sp - W.x,
      azv = uz * sp - W.z;
    r.uw = uw;
    r.cw2 = Math.max(0, W.x * W.x + W.z * W.z - uw * uw); // (headwind share, for the speed to fly)
    const wander =
      (0.1 + 0.12 * (1 - r.form)) * (0.6 * Math.sin(t * 0.071 + k) + 0.4 * Math.sin(t * 0.19 + 2.3 * k)) +
      0.05 * bumps(r) * noise(k + 2, t);
    const want = (ok ? Math.atan2(-axv, -azv) : Math.atan2(-ux, -uz)) + wander;
    const rate = clamp(wrap(want - r.yaw) * Math.min(1.5, 1 / dt), -TURN_RATE, TURN_RATE);
    r.yaw += rate * dt;
    r.pos.x += (-Math.sin(r.yaw) * v + W.x) * dt;
    r.pos.z += (-Math.cos(r.yaw) * v + W.z) * dt;
    return rate;
  }

  /* Final glide. Every second: the height it takes to glide from here round the turnpoints left and into the goal cylinder, at each speed
     (with VG on), in this wind, with the pilot's own safety margin (racers cut it fine, the cautious and the weaker keep more). Once it is
     made they stop climbing and go, at the fastest speed the spare height allows (r.fgVf); if sink eats the margin they slow to best glide,
     and only give up the final glide (and look for a climb again) once they are clearly short. The line must clear the ground on the way. */
  const _legs = [],
    _samp = [],
    _drop = [];
  function finalGlide(r) {
    const X = SW.xc,
      P = X.points,
      E = SW.engine;
    if (!X.started || r.next >= P.length || !P.length) {
      r.fg = false;
      return;
    }
    let x = r.pos.x,
      z = r.pos.z,
      n = 0;
    for (let i = r.next; i < P.length; i++) {
      // legs to the edge of each cylinder (a little inside), from wherever the last one was tagged
      const p = P[i],
        dx = p.x - x,
        dz = p.z - z,
        D = Math.hypot(dx, dz) || 1,
        e = Math.min(D, p.r * 0.8),
        d = D - e;
      if (d > 0) {
        _legs[n++] = dx / D;
        _legs[n++] = dz / D;
        _legs[n++] = d;
      }
      x = p.x - (dx / D) * e;
      z = p.z - (dz / D) * e;
    }
    const goal = P[P.length - 1],
      gG = E.groundAt(goal.x, goal.z),
      W = windNow(r.pos.y),
      ww = W.x * W.x + W.z * W.z,
      vg = hasVG(r) ? 1 : 0;
    const arrive = r.St.arrive + 90 * (1 - r.form),
      pm = r.St.margin + 0.2 * (1 - r.form) + (r.bad ? 0.1 : 0);
    const have = r.pos.y - gG - arrive;
    /* The ground under the line (a ridge or hill on the way, e.g. the face below LAUNCH): sampled every 200 m once; at each speed the line
       must stay 45 m over it. Every speed is tried, and they go at the fastest one that clears the ground and makes goal. */
    let ns = 0,
      acc = 0;
    {
      let px = r.pos.x,
        pz = r.pos.z;
      for (let k = 0; k < n; k += 3) {
        const ux = _legs[k],
          uz = _legs[k + 1],
          d = _legs[k + 2];
        for (let s0 = 200; s0 < d && ns < 240; s0 += 200) {
          _samp[ns++] = k / 3;
          _samp[ns++] = acc + s0;
          _samp[ns++] = E.groundAt(px + ux * s0, pz + uz * s0);
        }
        px += ux * d;
        pz += uz * d;
        acc += d;
      }
    }
    let pick = 0,
      bestSur = -1e9,
      bestVf = 1,
      needPick = 0;
    for (let vf = Math.max(1, vfTop(r, VF_FINAL)); vf >= 0.95 - 1e-6; vf -= 0.05) {
      const v = r.vG * vf,
        sk = sinkAt(r, vf, vg);
      let need = 0;
      for (let k = 0; k < n; k += 3) {
        const uw = _legs[k] * W.x + _legs[k + 1] * W.z,
          q = v * v - ww + uw * uw,
          gs = q > 0 ? uw + Math.sqrt(q) : 0;
        _drop[k / 3] = gs > 1 ? (sk / gs) * (1 + pm) : 1e3;
        need += gs > 1 ? (_legs[k + 2] * sk) / gs : 1e6;
      }
      let sur = have - need * (1 + pm);
      for (let q = 0, leg = 0, y = r.pos.y, done = 0; q < ns; q += 3) {
        // height over the ground along the line at this speed
        while (leg < _samp[q]) {
          y -= _drop[leg] * _legs[leg * 3 + 2];
          done += _legs[leg * 3 + 2];
          leg++;
        }
        const clear = y - _drop[leg] * (_samp[q + 1] - done) - _samp[q + 2] - 45;
        if (clear < sur) sur = clear;
      }
      if (sur > bestSur) {
        bestSur = sur;
        bestVf = vf;
      }
      if (!pick && sur >= 0) {
        pick = vf;
        needPick = need;
      }
    }
    if (pick) {
      r.fg = true;
      r.fgVf = pick;
    } else if (r.fg && bestSur > -(30 + 0.04 * needPick))
      r.fgVf = bestVf; // a bit short: best glide and hope (or a climb on the way)
    else r.fg = false;
  }
  /* Landing in goal, like an airplane: downwind, base and final, aiming at a spot. The final runs into
     the wind (on the world's landing field, its long axis: the end the wind blows from), with the pattern on the side they come in from.
     Too high: steep 360s off to the side until they're at the height to start the pattern. Then: downwind leg ~100 m out beside the
     final line, turning base when (by their own judgement of the height) a base and final from here would just reach the spot; base
     across; final into the wind, using speed to steepen or stretch the glide to the spot. They land where they actually touch down:
     the judgement errors (bigger for the weaker pilots), the air and the bumps decide how close to the spot that is. VG off for the approach. */
  const BEST_FIELD = 0.7; // form: from here on they land at world.lzBest, where a site has one
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.41;
  function startLanding(r, field) {
    const E = SW.engine,
      w = E.world,
      X = SW.xc,
      goal = R.free ? w.lz : X.points[X.points.length - 1],
      s = r.form;
    let lz = field || (w && ((s > BEST_FIELD && w.lzBest) || w.lz)) || null; // (lzBest: a harder place to land, for the best of them)
    if (!field && (!lz || Math.hypot(lz.x - goal.x, lz.z - goal.z) > 2500)) lz = { x: goal.x, z: goal.z };
    const g = E.groundAt(lz.x, lz.z),
      W = SW.wind.mean(g + 20, {}),
      ws = Math.hypot(W.x, W.z);
    let fx, fz;
    if (typeof lz.hx === 'number') {
      const l = Math.hypot(lz.hx, lz.hz) || 1;
      fx = lz.hx / l;
      fz = lz.hz / l;
      if (ws > 0.3 && fx * W.x + fz * W.z > 0) {
        fx = -fx;
        fz = -fz;
      }
    } else if (ws > 0.5) {
      fx = -W.x / ws;
      fz = -W.z / ws;
    } else {
      const dx = lz.x - r.pos.x,
        dz = lz.z - r.pos.z,
        l = Math.hypot(dx, dz) || 1;
      fx = dx / l;
      fz = dz / l;
    }
    const lx = -fz,
      lzv = fx,
      side = Math.sign((r.pos.x - lz.x) * lx + (r.pos.z - lz.z) * lzv) || 1;
    const hwF = -(W.x * fx + W.z * fz); // headwind on final
    r.L = {
      x: lz.x,
      z: lz.z,
      g,
      fx,
      fz,
      lx: lx * side,
      lz: lzv * side,
      hwF,
      off: 85 + 35 * (1 - s) + 15 * Math.random(),
      hKey: 75 + 25 * (1 - s),
      a: 0,
      judge: gauss() * (0.04 + 0.16 * (1 - s)),
      lat: gauss() * (1 + 7 * (1 - s)),
      aim: gauss() * (2 + 12 * (1 - s)),
      ph: 'burn'
    };
    r.fg = false;
    r.vgWant = 0;
    r.tag = 'LOSING HEIGHT';
    if (field) {
      // a land-out: a tight pattern from wherever they are, or straight in when low
      r.L.hKey = Math.min(r.L.hKey, Math.max(35, r.pos.y - g - 40));
      r.L.off = Math.min(r.L.off, 70);
      if (r.pos.y - g < 70 || Math.hypot(r.pos.x - lz.x, r.pos.z - lz.z) > 6 * (r.pos.y - g)) r.L.ph = 'final';
    }
  }
  /* Landing out. Low, nothing to climb in and no
     glide to goal: they pick a field (world.landable: open, flat, no trees; in front of the ridge) within reach, the one furthest along the
     task they can still make with height for a pattern, and land in it the same way as in goal (downwind, base, final into the wind). With
     no field in reach they put it down where they can: into the trees or the slope, likely hurt. */
  const isField = (x, z) => {
    const w = SW.engine.world;
    return w.landable(x, z) && !(w.canopy(x, z) > 0.25);
  };
  function pickField(r) {
    const E = SW.engine,
      X = SW.xc,
      p0 = X.started ? X.progress(r.next, r.pos) : 0;
    let best = null,
      bs = -1e9;
    for (let d = 120; d <= 2400; d += 140)
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * 6.283 + d * 0.01,
          x = r.pos.x + Math.cos(a) * d,
          z = r.pos.z + Math.sin(a) * d,
          gz = E.groundAt(x, z);
        if (0.9 * reach(r, x, z, r.pos.y - gz - 45) < d) continue; // (height left for a short pattern)
        if (!isField(x, z) || !isField(x + 30, z) || !isField(x - 30, z) || !isField(x, z + 30) || !isField(x, z - 30)) continue;
        const sc = (X.started ? X.progress(r.next, { x, z }) - p0 : 0) * (0.5 + 0.5 * r.form) - 0.35 * d; // further along the task, but not a stretch
        if (sc > bs) {
          bs = sc;
          best = { x, z };
        }
      }
    return best;
  }
  function landOut(r) {
    r.th = null;
    r.fg = false;
    r.mode = 'land';
    if ((R.free || R.spot) && lzInReach(r, 0.9)) return startLanding(r);
    const f = pickField(r);
    if (f) {
      startLanding(r, f);
    } else {
      // nowhere to go: straight ahead
      startLanding(r, { x: r.pos.x - Math.sin(r.yaw) * 120, z: r.pos.z - Math.cos(r.yaw) * 120 });
      r.L.rough = true;
      r.L.ph = 'final';
    }
    r.L.out = true;
  }
  // Free flying they want a climb nearly all the time, so they look round for one every 2 s and not at every step.
  function look(r, dt) {
    r.lookT = (r.lookT || 0) - dt;
    if (r.lookT > 0) return false;
    r.lookT = 2;
    return true;
  }
  // Free flying: is (x, z) too far behind the edge of the mountain for this height? A quarter of the height over launch is as far back as they go.
  const tooFarBack = (x, y, z) => {
    const geo = GEO();
    return !!geo && z - geo.rimZ(x) > 0.25 * Math.max(0, y - R.free.home.y);
  };
  /* Free flying: does a glide from here still reach the landing field with height for a pattern, at the best speed for the wind (into a headwind they pull in)?
     part: the share of that glide they count on. */
  function lzInReach(r, part) {
    const { lz } = SW.engine.world,
      W = windNow(r.pos.y),
      h = r.pos.y - SW.engine.groundAt(lz.x, lz.z) - 40;
    let far = 0;
    for (let vf = 1, top = vfTop(r, 1.45); vf <= top; vf += 0.15)
      far = Math.max(far, (h * lineTo(r, lz.x, lz.z, r.vG * vf, W).sp) / sinkAt(r, vf, hasVG(r) ? 0.75 : 0));
    return part * far > Math.hypot(lz.x - r.pos.x, lz.z - r.pos.z);
  }
  // How low over the ground they give up and go to land. Free flying they stay over the slope as long as the landing field is in reach (step).
  const commitAGL = r => (R.free ? 45 : 110 + 70 * (1 - r.form) + r.St.commit);
  // What the watch screen calls each part of the landing (r.L.ph).
  const LEG_TAG = { burn: 'LOSING HEIGHT', key: 'JOINING THE PATTERN', down: 'DOWNWIND', base: 'BASE', final: 'FINAL' };
  function landStep(r, dt) {
    const E = SW.engine,
      L = r.L,
      s = r.form,
      g = E.groundAt(r.pos.x, r.pos.z),
      agl = r.pos.y - g,
      aglS = r.pos.y - L.g;
    const vA = r.vG * 1.12,
      gsF = Math.max(3, vA - L.hwF),
      gsB = Math.sqrt(Math.max(9, vA * vA - L.hwF * L.hwF)),
      sinkA = sinkAt(r, 1.12, 0);
    const rx = r.pos.x - L.x,
      rz = r.pos.z - L.z,
      along = rx * L.fx + rz * L.fz,
      lat = rx * L.lx + rz * L.lz; // along: + past (upwind of) the spot; lat: + on the pattern side
    const seen = aglS * (1 + L.judge); // their judgement of the height
    let ax = L.x,
      az = L.z,
      vfW = 1.12,
      rate = 0,
      extra = 0;
    // steer for the point `side` m out on the pattern side and `ahead` m past the spot along the final line
    const goFor = (side, ahead) => {
      ax = L.x + L.lx * side + L.fx * ahead;
      az = L.z + L.lz * side + L.fz * ahead;
    };
    r.vg = lerp(r.vg, 0, Math.min(1, dt * 0.5));
    if (L.ph === 'burn') {
      if (aglS < L.hKey + 15) L.ph = 'key';
      else {
        goFor(L.off + 160, 120);
        if (Math.hypot(ax - r.pos.x, az - r.pos.z) > 140) vfW = 1.25;
        else {
          // steep 360s, off to the side of the pattern
          const W = windNow(r.pos.y),
            v = r.vG * 1.05;
          r.yaw += 0.62 * dt * (L.lx * L.fz - L.lz * L.fx > 0 ? 1 : -1);
          r.pos.x += (-Math.sin(r.yaw) * v + W.x) * dt;
          r.pos.z += (-Math.cos(r.yaw) * v + W.z) * dt;
          rate = 0.62;
          extra = r.sinkG * 1.6;
          r.vf = lerp(r.vf, 1.05, dt);
        }
      }
    }
    if (L.ph === 'key') {
      // to the start of the downwind leg, abeam the spot
      goFor(L.off, 70);
      if (Math.hypot(ax - r.pos.x, az - r.pos.z) < 45 || (along < 70 && lat > L.off * 0.5)) L.ph = 'down';
      if (seen < 30) L.ph = 'final'; // low: straight in, whatever way they're facing
    }
    if (L.ph === 'down') {
      // downwind leg beside the final line, turning base when a base and final would just reach the spot
      const a = Math.max(0, -along);
      goFor(L.off, -(a + 200));
      const need = (Math.abs(lat) / gsB + a / gsF) * sinkA + 6 + 4;
      if ((a > 50 && seen <= need) || a > 650) {
        L.ph = 'base';
        L.a = a;
      }
      if (agl < 40 + 20 * (1 - s)) L.ph = 'final'; // the ground is coming up under them (trees, rising ground): cut the pattern and head for the spot
    }
    if (L.ph === 'base') {
      // across, onto the final line
      const a = Math.max(L.a, 40);
      ax = L.x - L.fx * a - L.lx * 40;
      az = L.z - L.fz * a - L.lz * 40; // (lead the turn: aim a little past the line)
      if (Math.abs(lat) < 25 || agl < 30 + 15 * (1 - s)) L.ph = 'final';
    }
    if (L.ph === 'final') {
      // into the wind at the spot, speed to make the glide come out at it
      goFor(L.lat, -(along - Math.max(60, 0.5 * Math.abs(along)))); // (a point on the line through their aim point, a little ahead: they line up quickly and hold it)
      const dist = -along + L.aim,
        slope = Math.max(0, seen - 1.5) / Math.max(5, dist);
      let bv = 1,
        be = 1e9;
      for (let vf = 0.95, top = vfTop(r, 1.6); vf <= top + 1e-6; vf += 0.05) {
        const e = Math.abs(sinkAt(r, vf, 0) / Math.max(2, r.vG * vf - L.hwF) - slope);
        if (e < be) {
          be = e;
          bv = vf;
        }
      }
      vfW = dist > 5 ? lerp(1.1, bv, 0.6 + 0.4 * s) : 1.0; // (past the spot: slow, float it out)
    }
    if (!rate) {
      r.vf = lerp(r.vf, vfW, Math.min(1, dt * 1.2));
      rate = steer(r, ax, az, dt);
    }
    const air = clamp(airAt(r), -1.5, 1.5) * smooth(0, 60, agl),
      gust = 0.5 * bumps(r) * noise(r.seed, SW.wind.t + 11);
    r.air = air;
    r.pos.y += (air + gust - sinkAt(r, r.vf) - extra) * dt;
    r.tag = LEG_TAG[L.ph];
    r.flare = agl < 3;
    return rate;
  }

  // Begin circling round (cx, cz), at angle phase of a circle of rad metres.
  function startCircle(r, cx, cz, phase, rad) {
    Object.assign(r, {
      mode: 'circle',
      cx,
      cz,
      phase,
      rad,
      mvx: 0,
      mvz: 0,
      inT: 0,
      avgC: 0.5,
      probeT: 0,
      bx: 0,
      bz: 0,
      core: null,
      cvx: 0,
      cvz: 0
    });
  }
  // Moves the circle toward a speed of (vx, vz) m/s, easing into it: no jerks in their track, at any sim speed.
  function moveCircle(r, vx, vz, dt) {
    const f = 1 - Math.exp(-dt / EASE_S);
    r.cvx += (vx - r.cvx) * f;
    r.cvz += (vz - r.cvz) * f;
    r.cx += r.cvx * dt;
    r.cz += r.cvz * dt;
  }
  /* Keeps the circle on the thermal it is in, so that a circling pilot shows you where the lift is. Call it right after the lift at the pilot was
     asked for: the thermals have then reported their middle at that height (src/sim/coring.js). The circle moves along with that middle, up its lean
     and along its drift, and slides over to it, the better pilots faster. (r.bx, r.bz): how far off they have it, m; they work that out over CORE.settle
     seconds. In lift without a middle (the ridge, a cloud street) r.core is null and they feel their way about instead (step). */
  const CORE = {
    least: 0.3, // m/s: a thermal weaker than this has nothing to center on
    jump: 15, // m/s: a middle that moves faster than this has started again somewhere else
    pull: [0.1, 0.25], // share of the way to the middle they slide each second, newest pilot .. best
    most: 7, // m/s: but no faster than this
    settle: [25, 8] // s in which they get rid of most of an error, newest pilot .. best
  };
  function centerOn(r, dt) {
    const b = SW.coring.core,
      s = r.form;
    if (!b.of || b.climb < CORE.least) {
      r.core = null;
      return;
    }
    const c = r.core || (r.core = { of: null, x: 0, z: 0 });
    let vx = 0, // m/s: how the circle should move
      vz = 0;
    if (dt > 0 && c.of === b.of && Math.hypot(b.x - c.x, b.z - c.z) < CORE.jump * dt) {
      vx = (b.x - c.x) / dt;
      vz = (b.z - c.z) / dt;
    }
    c.of = b.of;
    c.x = b.x;
    c.z = b.z;
    const keep = Math.exp(-dt / lerp(...CORE.settle, s));
    r.bx *= keep;
    r.bz *= keep;
    const dx = b.x + r.bx - r.cx,
      dz = b.z + r.bz - r.cz,
      k = Math.min(lerp(...CORE.pull, s), CORE.most / Math.max(0.01, Math.hypot(dx, dz)));
    moveCircle(r, vx + dx * k, vz + dz * k, dt);
  }
  // Turn into lift they flew into that nobody marked: a circle to the side of where they are.
  function feltClimb(r, base) {
    r.th = { x: r.pos.x, z: r.pos.z, r: 110, w: r.air, top: base - 100 };
    startCircle(r, r.pos.x - Math.cos(r.yaw) * 40, r.pos.z + Math.sin(r.yaw) * 40, r.yaw, 40);
  }
  // Leave a thermal and glide on. skipFor: seconds before they look at it again (left out: any time).
  function leaveThermal(r, skipFor) {
    if (skipFor) r.skip.push({ x: r.th.x, z: r.th.z, until: SW.wind.t + skipFor });
    r.mode = 'glide';
    r.th = null;
  }
  function step(r, dt, t) {
    const X = SW.xc,
      E = SW.engine,
      base = (X.task && X.task.base) || SW.cloudBase(E.world.key);
    if (isDown(r) || onRamp(r)) return 0;
    r.lt += dt;
    if (r.lp) {
      // the launch dive and pull-out (launchStep): straight out from the ramp, like yours
      launchStep(r, dt);
      r.launchT -= dt;
      const g0 = E.groundAt(r.pos.x, r.pos.z);
      if (r.pos.y < g0 + 3) r.pos.y = g0 + 3;
      return 0;
    }
    const tp = R.free ? R.free.home : X.points[Math.min(r.next, X.points.length - 1)];
    const racing = !!R.free || (X.started && t >= X.START_T + r.St.wait); // past the start, and past the wait of this pilot's strategy
    let rate = 0;
    if (r.mode !== 'land' && racing && r.launchT <= 0) {
      r.fgT -= dt;
      if (r.fgT <= 0) {
        r.fgT = 1;
        finalGlide(r);
      }
    } else r.fg = false;
    if (r.mode !== 'land') r.tag = r.fg ? 'FINAL GLIDE' : '';
    // the climb they expect at the next thermal (MacCready): from their own climbs today, by style, lowered when they get low
    const agl0 = aglOf(r); // height over the ground as this step begins
    r.mc = Math.max(0, r.climbAvg) * r.St.mc * (0.6 + 0.4 * r.form) * (0.35 + 0.65 * smooth(r.lowAGL * 0.5, r.lowAGL * 1.4, agl0));
    // Free flying: time to go and land when the last light goes, or when the landing field is about to get out of reach. While the ridge holds them
    // they work their way back along it instead.
    // Those of a Wingman Weekend's task do the same while they climb out: the landing field pays, the trees below launch don't.
    if ((R.free || (R.spot && R.topUp)) && r.mode !== 'land' && r.launchT <= 0) {
      const sinking = r.mode === 'circle' ? r.inT > 20 && r.avgC < 0.2 : r.net < 0,
        down = (!!R.free && R.free.down) || r.goLand;
      if (down || (sinking && !lzInReach(r, 0.88 + 0.12 * r.form))) {
        const geo = GEO(),
          out = geo ? geo.rimZ(r.pos.x) - r.pos.z : -1; // m in front of the edge
        if (!down && out > -100 && out < 500 && r.air > 0.6 * r.sinkG && agl0 > 45) {
          if (r.mode !== 'soar') Object.assign(r, { mode: 'soar', th: null, beatDir: Math.sign(tp.x - r.pos.x) || 1, beatT: 3 });
          r.beatX = tp.x;
        } else {
          landOut(r);
          return 0;
        }
      }
    }
    if (r.goLand && !R.free && r.mode !== 'land' && r.launchT <= 0) {
      landOut(r); // on a task, and it is getting dark
      return 0;
    }
    if (r.mode === 'circle') {
      /* Circling in the real air (the same lift you fly in, E.liftAt): a circle of ~35-60 m, tighter for the better pilots, that stays with the
         middle of the thermal (centerOn). Where the lift has no middle they keep moving the circle toward the stronger side, probing it every
         ~1.5 s. The climb is the lift there less the sink of the turn. They leave at their own height below the top, or when the climb has
         died away. */
      const th = r.th,
        s = r.form;
      r.rad = lerp(r.rad, 35 + 25 * (1 - s), Math.min(1, dt * 0.8));
      const omega = CIRCLE_SPEED / Math.max(30, r.rad);
      r.phase += omega * dt;
      rate = omega;
      r.probeT = (r.probeT || 0) - dt;
      if (r.probeT <= 0) {
        r.probeT = 1.5 + 1.5 * (1 - s);
        if (r.core) {
          r.lost = 0;
          r.searchA = undefined;
          r.mvx = r.mvz = 0;
        } else {
          let bx = 0,
            bz = 0,
            bL = -99;
          for (let k = 0; k < 4; k++) {
            const a = r.phase + (k * Math.PI) / 2;
            _p.set(r.cx + r.bx + Math.cos(a) * r.rad, r.pos.y, r.cz + r.bz - Math.sin(a) * r.rad);
            const L = E.liftAt(_p) + 1.2 * bumps(r) * (Math.random() - 0.5); // (the bumps fool them now and then)
            if (L > bL) {
              bL = L;
              bx = Math.cos(a);
              bz = -Math.sin(a);
            }
          }
          r.lost = bL < 0.3 ? (r.lost || 0) + 1 : 0;
          if (r.lost >= 2) {
            // nothing anywhere round the circle twice running: searching, the circle wandering off in a slow spiral to find it again
            r.searchA = r.searchA === undefined ? Math.atan2(th.z - r.cz, th.x - r.cx) : r.searchA + 1.1 + 0.5 * Math.random();
            const m = 25 + 25 * Math.random() * (1.3 - s);
            r.mvx += Math.cos(r.searchA) * m;
            r.mvz += Math.sin(r.searchA) * m;
          } else {
            if (bL >= 0.3) r.searchA = undefined;
            const g = (0.25 + 0.55 * s) * r.rad * 0.6;
            r.mvx += bx * g;
            r.mvz += bz * g;
          }
        }
        // Falling out: a surge, a bad turn or a knock in the bumps and the circle slides off the core; weaker pilots more often
        if (CFG.slip && Math.random() < (0.02 + 0.07 * (1 - s)) * (1 + bumps(r))) {
          const a = Math.random() * 6.283,
            m = 40 + 50 * Math.random();
          if (r.core) {
            r.bx += Math.cos(a) * m;
            r.bz += Math.sin(a) * m;
          } else {
            r.mvx += Math.cos(a) * m;
            r.mvz += Math.sin(a) * m;
          }
          fallOut(r);
        }
      }
      if (!r.core) {
        // No middle to go by: the circle drifts with the wind (as a leaning column does with height, or all of it in air that drifts), and eases over
        // to a new center.
        const W = windNow(r.pos.y),
          dk = th.dage != null || th.cd ? 1 : clamp((th.lk || 0.1) * Math.max(0, r.avgC), 0, 1),
          left = Math.exp(-dt / SLIDE_S);
        moveCircle(r, W.x * dk + r.mvx / SLIDE_S, W.z * dk + r.mvz / SLIDE_S, dt);
        r.mvx *= left;
        r.mvz *= left;
      }
      const tw = SW.wind.t,
        k = r.seed,
        bp = bumps(r);
      // uneven circles: flatter on one side, knocked about in the bumps (not at 5x and faster: it would only flicker), from a true circle as they turn in
      const uneven =
          (0.1 + 0.12 * (1 - s)) * Math.sin(r.phase + 0.7 * Math.sin(tw * 0.05 + k)) + (isFast() ? 0 : 0.08 * bp * noise(k + 3, tw)),
        rr = r.rad * (1 + uneven * smooth(0, 8, r.inT));
      r.pos.x = r.cx + Math.cos(r.phase) * rr;
      r.pos.z = r.cz - Math.sin(r.phase) * rr;
      r.yaw = r.phase;
      r.vf = lerp(r.vf, 0.85, Math.min(1, dt * 0.7));
      r.vgWant = hasVG(r) ? 0.25 * (r.form > 0.6 ? 1 : 0) : 0;
      r.vg = lerp(r.vg, r.vgWant, Math.min(1, dt * 0.4)); // (VG off, or 1/4 for the good ones, to turn and climb)
      SW.coring.begin();
      r.air = airAt(r);
      centerOn(r, dt);
      const climb = r.air + 0.75 * bp * noise(k, tw + k * 3) - r.sinkG * 1.02 * (1 + 0.1 * r.vg); // circling slow, near min sink (below the cruise sink), plus the bank: about the cruise sink
      r.pos.y += climb * dt - fallOutStep(r, dt);
      r.inT += dt;
      r.avgC += (climb - r.avgC) * Math.min(1, dt / 20);
      // Before the start everyone tops out the same climb and waits; once racing, each leaves at their own height (or after their wait).
      const ceil = Math.min(live() ? th.top - r.leave : th.top - 100, base - 120);
      if (!racing) r.pos.y = Math.min(r.pos.y, ceil);
      else if (r.pos.y >= ceil || r.fg || (r.inT > 30 && r.avgC < pace() * r.St.quit)) {
        if (r.inT > 40 && r.avgC > 0) r.climbAvg = lerp(r.climbAvg, r.avgC, 0.4);
        leaveThermal(r);
      } // (on final glide: off they go, no need to top out)
      if (!racing && r.inT > 45 && r.avgC < 0.2 && r.pos.y < ceil - 150) leaveThermal(r); // the climb died before the start: find another
      if (r.mode === 'circle' && live() && r.inT > 20 && r.avgC < 0.15 && aglOf(r) < commitAGL(r) * 0.8) {
        landOut(r);
        return 0;
      } // scratching low and it isn't working: land
      if (r.mode === 'circle' && r.inT > 12 && r.avgC < -0.3) leaveThermal(r, 400); // sinking in it: nothing here
      // Free flying: back out in front while the glide to the landing field still has a good margin, so nobody drifts off over the back.
      if (R.free && r.mode === 'circle' && (tooFarBack(r.cx, r.pos.y, r.cz) || !lzInReach(r, 0.7 + 0.12 * r.form))) leaveThermal(r, 200);
      const geo = GEO();
      if (r.mode === 'circle' && geo && r.cz - geo.rimZ(r.cx) > 150 && aglOf(r) < 350) leaveThermal(r, 300); // drifting back over the top, low: back out in front
    } else if (r.mode === 'soar') {
      /* Ridge soaring: beats back and forth along the brow, 60 m out, in the ridge lift (the real air). From here they go to a thermal
         when one is worth it, or (racing) set off on course once high enough. With no wind there is no lift and they sink out. */
      const geo = GEO();
      r.beatT = (r.beatT || 0) - dt;
      if (Math.abs(r.pos.x - r.beatX) > 450) r.beatDir = Math.sign(r.beatX - r.pos.x);
      const nx = r.pos.x + r.beatDir * 250;
      rate = steer(r, nx, geo.rimZ(nx) - 60, dt);
      r.air = airAt(r);
      const vz = r.air + 0.75 * bumps(r) * noise(r.seed, SW.wind.t + 7) - stf(r, r.air, dt);
      r.pos.y += vz * dt;
      r.net = lerp(r.net, vz, Math.min(1, dt / 15)); // (net: are they going up or down, over ~15 s)
      const agl = aglOf(r);
      if (r.fg) r.mode = 'glide';
      else if ((R.free ? agl < OFF_RIDGE : live() && agl < commitAGL(r) * 0.6) && r.net < -0.3) {
        landOut(r);
        return 0;
      } // sinking out on the ridge: out to a field in the valley while there's height to get there
      else if (r.beatT <= 0) {
        r.beatT = 3;
        const th = pickThermal(r, racing ? tp : r.pos);
        if (th) {
          r.th = th;
          r.mode = 'go';
        } else if (racing && !R.free && agl > r.lowAGL + 150) r.mode = 'glide';
      }
      if (r.mode === 'soar' && r.air > 1.8 && Math.random() < dt * (0.2 + 0.3 * r.form)) {
        feltClimb(r, base); // a thermal coming up the face: they feel it and turn in
      }
    } else if (r.mode === 'land') {
      if (!r.L) startLanding(r);
      rate = landStep(r, dt);
    } else {
      const agl = agl0,
        geoR = GEO(),
        onRidgeLeg = !!(
          r.ridgeRun &&
          geoR &&
          racing &&
          !R.free &&
          Math.abs(geoR.rimZ(r.pos.x) - r.pos.z) < 700 &&
          Math.abs(geoR.rimZ(tp.x) - tp.z) < 700
        );
      if (onRidgeLeg) r.ridgeAvg = lerp(r.ridgeAvg, r.air - r.sinkG, Math.min(1, dt / 40)); // is the ridge holding them up?
      const runIt = onRidgeLeg && agl > 110 && r.ridgeAvg > -0.6; // riding it: no thermals unless it gets low or the ridge stops working
      const wantClimb = R.free
        ? r.pos.y < base - 250 && look(r, dt)
        : racing
          ? !runIt && !r.fg && agl < r.lowAGL && r.pos.y < base - 300
          : true;
      if (r.mode === 'go' && r.fg) leaveThermal(r); // made the glide: forget the thermal, go
      if (live() && r.launchT <= 0 && !r.fg && !runIt && agl < commitAGL(r) * (r.mode === 'go' ? 0.65 : 1) && (r.net < -0.25 || agl < 50)) {
        landOut(r);
        return 0;
      } // too low and going down (not held up by the ridge): pick a field
      if (r.mode === 'glide' && r.launchT <= 0 && wantClimb) {
        let th = pickThermal(r, racing ? tp : r.pos);
        if (!th && agl < 250) th = nearestThermal(r); // low with nothing in reach: the nearest one anyway, the last chance
        if (th) {
          r.th = th;
          r.mode = 'go';
        } else if (geoR) {
          const dz = geoR.rimZ(r.pos.x) - r.pos.z;
          if (dz > -150 && dz < 900) {
            r.mode = 'soar';
            r.beatX = r.pos.x;
            r.beatDir = Math.random() < 0.5 ? -1 : 1;
            r.beatT = 3;
          }
        } // nothing in reach, but the ridge is: soar it
      }
      let ax = tp.x,
        az = tp.z;
      if (r.mode === 'go') {
        // on the way to a thermal: every few seconds, check it is still reachable and still working; if not, think again
        r.recheck = (r.recheck || 0) - dt;
        if (r.recheck <= 0) {
          r.recheck = 5;
          const c = coreAt(r.th, r.pos.y),
            d = Math.hypot(c[0] - r.pos.x, c[1] - r.pos.z);
          const alive = rivalThermals().some(q => Math.hypot(q.x - r.th.x, q.z - r.th.z) < 60);
          if (!alive || 0.85 * reach(r, c[0], c[1], r.pos.y - E.groundAt(c[0], c[1]) - 60) < d) {
            const th = pickThermal(r, racing ? tp : r.pos) || nearestThermal(r);
            if (th) r.th = th;
          }
        }
        const c = coreAt(r.th, r.pos.y);
        ax = c[0] + (r.aimX || 0);
        az = c[1] + (r.aimZ || 0);
      } else if (r.ridgeRun && !r.fg && geoR) {
        // ridge runner: along the brow while the leg follows the ridge
        const dz = geoR.rimZ(r.pos.x) - r.pos.z,
          tz = geoR.rimZ(tp.x) - tp.z;
        if (Math.abs(dz) < 700 && Math.abs(tz) < 700 && Math.abs(tp.x - r.pos.x) > 400) {
          const nx = r.pos.x + Math.sign(tp.x - r.pos.x) * 350;
          ax = nx;
          az = geoR.rimZ(nx) - 70;
        }
      }
      rate = steer(r, ax, az, dt);
      const air = (r.air = airAt(r)); // the real air on the glide: ridge lift, sink, lee, thermals passed through
      const vz = air + 0.75 * bumps(r) * noise(r.seed, SW.wind.t + r.seed * 3) - stf(r, air, dt);
      r.pos.y += vz * dt;
      r.net = lerp(r.net, vz, Math.min(1, dt / 15));
      r.launchT -= dt;
      if (
        live() &&
        r.launchT <= 0 &&
        air > 1.6 &&
        !r.fg &&
        (r.mode === 'glide' ? wantClimb || !!R.free : Math.hypot(ax - r.pos.x, az - r.pos.z) > 600) &&
        Math.random() < dt * (0.25 + 0.35 * r.form)
      ) {
        // flew into a good climb nobody marked: they feel it and turn in (or fly on through it, more often the weaker they are)
        feltClimb(r, base);
      } else if (r.mode === 'go' && Math.hypot(ax - r.pos.x, az - r.pos.z) < r.th.r * 0.55) {
        const low = 1 + 1.5 * smooth(450, 150, aglOf(r)); // low and anxious: easier to miss the core
        if (live() && Math.random() < Math.min(0.6, r.miss * low * 1.5)) {
          // missed the core: nothing found, carry on looking (it is off their list for a while)
          leaveThermal(r, 600);
        } else {
          startCircle(r, ax, az, Math.atan2(-(r.pos.z - az), r.pos.x - ax), Math.max(30, Math.hypot(ax - r.pos.x, az - r.pos.z)));
          /* Not every climb gets centred: each time a pilot settles some way off the best lift, further the weaker they are;
             and sometimes they just cannot find it and make do with what they have. */
          const lost = Math.random() < 0.15 + 0.35 * (1 - r.form),
            m = lost ? 60 + 50 * Math.random() : Math.pow(Math.random(), 1.5) * (15 + 60 * (1 - r.form)),
            ba = Math.random() * 6.283;
          r.bx = Math.cos(ba) * m;
          r.bz = Math.sin(ba) * m;
        }
      }
    }
    // Terrain: ride up over ridges instead of hitting them; land out if stuck low with no thermal.
    const g = E.groundAt(r.pos.x, r.pos.z);
    if (r.mode === 'land') {
      if (r.pos.y <= g + 1.5) {
        r.pos.y = g + 1.5;
        r.mode = r.goalTime ? 'down' : 'out';
        landed(r);
      }
    } else if (r.pos.y < g + (r.lt < 45 ? 4 : MIN_CLEAR)) {
      // (the first 45 s off launch: no lift up to 40 m over the slope)
      r.pos.y = g + (r.lt < 45 ? 4 : MIN_CLEAR);
      r.held = r.lt >= 45 && r.net < -0.25 ? (r.held || 0) + dt : 0; // (not while they are only 4 m up: turning to land there puts them on the slope)
      if ((R.free || (R.spot && R.topUp)) && lzInReach(r, 0.95)) {
        if (r.held > HELD_S && r.launchT <= 0)
          landOut(r); // (the air here does not carry them: only this rule does)
        else if (r.mode === 'circle' || r.mode === 'go') leaveThermal(r, 120); // (free flying, low over the brow: back out in front, the valley is open)
      } else if (r.launchT <= 0 && (live() || R.spot))
        landOut(r); // too low: lands out (in a field if there is one)
      else if (r.launchT <= 0 && !pickThermal(r, tp)) {
        r.pos.y = g + 1.5;
        r.mode = 'out';
        r.soft = true;
        landed(r);
      } // (sank out before the start)
    }
    // Turnpoints.
    if (X.started && r.next < X.points.length && Math.hypot(r.pos.x - tp.x, r.pos.z - tp.z) < tp.r) {
      if (tp.isGoal) {
        r.goalTime = X.raceTime(t);
        r.mode = 'land';
        r.L = null;
        r.next = X.points.length;
        R.events.push({ type: 'goal', name: r.name, t });
      } else r.next++;
    }
    return rate;
  }

  /* Smooth display. The sim puts a circling pilot straight onto its circle, and the circle moves while they center,
     the radius is uneven and the heading snaps onto a new circle: fine far away, jerky up close. So near the camera (or the pilot
     you are watching, R.focus) the glider is drawn on a smoothed path instead: a critically damped follow of the sim position (~0.5 s),
     heading from the smoothed motion through the air, bank from that heading's turn rate. The sim itself (r.pos, r.yaw) is untouched,
     so lift, scores and the analysis tracks don't change. Far away (or when nobody could see it) it is drawn where the sim has it.
     At more than 2x (fastPose) one picture covers up to 20 steps, too many for that follow, and they turn a circle in a second or three. There the
     glider is drawn on the sim's own circle, which has no jumps, and what is left over from a change (into a circle, out of it, from the smoothed
     path) fades out in the time you see. */
  const SM_NEAR = 1500,
    SM_TURN = 0.62; // m (camera distance for the smooth path), rad/s (~40 deg bank at circling speed)
  R.focus = null;
  R.fast = false; // the day runs faster than real time (day-rivals.js): draw them where they are
  const FAST = { over: 2, fade: 5, turn: 6, bank: 5 }; // above this sim speed; per second you see: how quickly what is left over fades, the heading and the bank follow
  const isFast = () => simSpeed > FAST.over;
  // The seconds you see in dt of the flight's.
  const seen = dt => dt / Math.max(1, simSpeed * gamePace);
  function fastPose(r, D, rate, dt) {
    if (!D.fast) D.off = D.p.clone().sub(D.sim || r.pos); // from where it was drawn until now
    D.fast = D.on = true;
    D.off.multiplyScalar(Math.exp(-seen(dt) * FAST.fade));
    D.p.copy(r.pos).add(D.off);
    // the turn itself is known: only the difference is smoothed, so the nose does not trail in the circle
    D.yaw += rate * dt;
    D.yaw += wrap(r.yaw - D.yaw) * (1 - Math.exp(-seen(dt) * FAST.turn));
    D.trk = D.yaw;
    D.spd = r.mode === 'circle' ? CIRCLE_SPEED : r.vG * r.vf;
    D.rate = rate;
    D.vy = 0;
    return true;
  }
  function smoothPose(r, rate, dt, flying) {
    const cam = SW.engine.camera,
      D =
        r.disp ||
        (r.disp = {
          p: new THREE.Vector3().copy(r.pos),
          trk: r.yaw,
          spd: CIRCLE_SPEED,
          yaw: r.yaw,
          rate: 0,
          vy: 0,
          on: false,
          fast: false,
          off: null,
          sim: null
        });
    if (flying && !R.fast && dt > 0 && isFast() && D.p.distanceToSquared(r.pos) < 150 * 150) {
      fastPose(r, D, rate, dt);
      D.sim = (D.sim || new THREE.Vector3()).copy(r.pos);
      return true;
    }
    D.fast = false;
    D.sim = (D.sim || new THREE.Vector3()).copy(r.pos);
    const near = r === R.focus || (cam && cam.position.distanceToSquared(r.pos) < SM_NEAR * SM_NEAR);
    if (!near || !flying || R.fast || dt <= 0 || D.p.distanceToSquared(r.pos) > 150 * 150) {
      // far, on the ground, or a jump (fast-forward): draw it where it is
      D.p.copy(r.pos);
      D.trk = D.yaw = r.yaw;
      D.spd = CIRCLE_SPEED;
      D.rate = 0;
      D.vy = 0;
      D.on = false;
      return false;
    }
    if (!D.on) {
      D.on = true;
      D.trk = D.yaw = r.yaw;
      D.spd = r.mode === 'circle' ? CIRCLE_SPEED : r.vG * r.vf;
    }
    const W = windNow(r.pos.y),
      y0 = D.trk;
    for (let left = dt; left > 1e-6;) {
      // a glider of its own chasing the sim position: steady speed, bounded turn rate (sub-steps: fine at 5x / 10x)
      const h = Math.min(0.05, left);
      left -= h;
      const dx = r.pos.x - D.p.x,
        dz = r.pos.z - D.p.z,
        d = Math.hypot(dx, dz);
      const e = wrap(Math.atan2(-dx, -dz) - D.trk);
      if (d > 2) D.trk += clamp(e * 1.6, -SM_TURN, SM_TURN) * h;
      const vt = clamp(CIRCLE_SPEED + 0.35 * (d * Math.cos(e) - 6), 7, 50);
      D.spd += clamp(vt - D.spd, -4 * h, 4 * h); // catches up / eases off gently
      D.p.x += -Math.sin(D.trk) * D.spd * h;
      D.p.z += -Math.cos(D.trk) * D.spd * h;
      D.vy += ((r.pos.y - D.p.y) * 4 - 2 * 2 * D.vy) * h;
      D.p.y += D.vy * h; // (height: critically damped, ~0.5 s)
    }
    const ax = -Math.sin(D.trk) * D.spd - W.x,
      az = -Math.cos(D.trk) * D.spd - W.z; // the nose points along the air track (crabbing in the wind)
    D.yaw += wrap(Math.atan2(-ax, -az) - D.yaw) * Math.min(1, dt * 4);
    const dy = wrap(D.trk - y0);
    D.rate = lerp(D.rate, dy / dt, Math.min(1, dt * 3));
    return true;
  }
  function pose(r, rate, dt) {
    const flying = !isDown(r),
      ramp = onRamp(r),
      sm = smoothPose(r, rate, dt, flying && !ramp),
      D = r.disp;
    const want = flying ? Math.atan((sm ? D.spd * D.rate : r.vG * rate) / G) : 0;
    const quick = D.fast, // (many steps in one picture: no knocks, they would only flicker, and the wing moves in the time you see)
      ease = (perS, most) => (quick ? 1 - Math.exp(-seen(dt) * most) : Math.min(1, dt * perS));
    const knock = flying && !quick ? (sm ? 0.06 : 0.12) * bumps(r) * noise(r.seed + 5, SW.wind.t * (sm ? 0.6 : 1.4)) : 0; // the wing knocked about in the bumps (slower, smaller up close)
    const fl = fallOutLook(r); // (a fall-out under way: a wobble and a short nose drop)
    if (quick) fl[0] = fl[1] = 0;
    r.bank = lerp(r.bank, clamp(want, -0.7, 0.7) + knock + fl[0], ease(sm ? 2 : 3, FAST.bank));
    r.mesh.position.copy(sm ? D.p : r.pos);
    // The pilot's body: standing on the ramp and on the ground, prone in the air (poseRivalPilot, src/render/glider-model.js)
    const g = SW.engine.groundAt(r.pos.x, r.pos.z),
      upWant = ramp || !flying || (r.mode === 'land' && r.pos.y - g < 12) ? 1 : 0;
    // (an even change, in the time it takes you: glider-model.js)
    r.up = r.up == null ? upWant : r.up < upWant ? Math.min(1, r.up + dt / UPRIGHT_S) : Math.max(0, r.up - dt / PRONE_S);
    if (!flying) r.mesh.position.y += Math.max(0, g + 2.7 - r.pos.y) * r.up; // landed: drawn standing (hang point 2.7 m up), not lying
    const pitch = flying ? clamp(0.05 - 0.4 * (r.vf - 1), -0.22, 0.12) + (r.flare ? 0.35 : 0) : 0; // pulled in: nose down; slow: nose up; the flare
    r.pitchD = lerp(r.pitchD ?? pitch, pitch, ease(2.5, FAST.bank));
    const held = ramp && r.lift < 1 && r.stood ? smooth(0, 1, r.lift) : 1; // (picking it up off the ground: launch-line.js)
    if (held < 1) r.mesh.position.y = lerp(r.stood.y, r.mesh.position.y, held);
    r.mesh.rotation.set(
      ramp ? lerp(held < 1 ? r.stood.pitch : 0, rampPose(r), held) : flying && r.lp ? r.lp.gam : r.pitchD + fl[1],
      sm ? D.yaw : r.yaw,
      r.bank,
      'YXZ'
    );
    const speed = r.mode === 'walk' || r.mode === 'wait' ? r.walkV || 0 : r.mode === 'run' ? r.runV || 0 : flying ? r.vG : 0;
    R.posePilot(r.mesh, { up: r.up, speed: r.up ? speed : 0, push: r.mode === 'run', ramp: ramp || !!(flying && r.lp), flying }, dt);
  }
  /* Falling out of a thermal: the same rough patch you get (FALLOUT in src/sim/wind.js), at their "falling out" step: sized by
     how strong the thermal was (their lift there) and faded out near the ground. It costs them FALLOUT.rivalM metres at full strength,
     spread over the patch, and shows as a wobble in bank and a short nose drop (pose). */
  function fallOut(r) {
    if (!SW.FEAT.thermalFallout || r.fo) return; // (held back from production: src/util/util.js)
    const A = falloutStrength(Math.max(0, r.air), aglOf(r));
    if (A > 0.05) r.fo = { t: 0, A };
  }
  // Height lost this step to a fall-out under way (m); ends it when done.
  function fallOutStep(r, dt) {
    const f = r.fo;
    if (!f) return 0;
    f.t += dt;
    if (f.t >= FALLOUT.T) r.fo = null;
    return (FALLOUT.rivalM * f.A * dt) / FALLOUT.T;
  }
  // The look of it: [bank knock, nose drop] in radians, 0 when there is none.
  const _fo = [0, 0];
  function fallOutLook(r) {
    if (r.fo && r.mode !== 'circle') r.fo = null; // (left the thermal: over)
    const f = r.fo;
    _fo[0] = _fo[1] = 0;
    if (!f) return _fo;
    const env = Math.sin((Math.PI * f.t) / FALLOUT.T) ** 2,
      dv = (f.t - FALLOUT.diveAt) / FALLOUT.diveT;
    _fo[0] = f.A * env * 0.3 * Math.sin(f.t * 9 + r.seed);
    _fo[1] = dv > 0 && dv < 1 ? -f.A * 0.2 * Math.sin(Math.PI * dv) ** 2 : 0;
    return _fo;
  }
  /* On the ramp the other pilots hold the wing as you do (rampPitch, src/sim/flight.js): about level while they wait and walk up in calm
     air, nose down into a strong wind, coming down to the running angle on the run. Radians, nose up > 0. */
  function rampPose(r) {
    const rp = SW.engine.world.ramp,
      top = rp.zTop + 3;
    return rampPitch(r.mode === 'run' ? top - r.pos.z : 0, top - rp.zEnd, Math.min(1, launchWK()), Math.min(1, standWK())) * D2R;
  }
  R.drawYaw = r => (r.disp && r.disp.on ? r.disp.yaw : r.yaw); // (the spectator camera follows what is drawn: r.mesh.position and this)

  // Draw a pilot after a step. rate: the turn rate step() gave.
  function show(r, rate, dt) {
    // Far from the camera (over half a mile away there's no need to work out what they look like): just move the mesh.
    // Only the drawing is skipped: step() above still flies them, so where they go and how they score is unchanged.
    const cp = SW.engine.camera.position;
    if (R.inFly)
      r.disp = null; // flying out the rest of the day (R.flyOut): nothing to draw, so nothing is posed
    else if ((r.pos.x - cp.x) ** 2 + (r.pos.z - cp.z) ** 2 > 800 * 800 && !onRamp(r)) {
      r.mesh.position.copy(r.pos);
      r.mesh.rotation.y = r.yaw;
      r.disp = null;
    } else pose(r, rate, dt);
  }
  /* Free flying, one step of dt s for a pilot: off the ramp, then flying. draw: s since they were last drawn, or 0 when nobody looks.
     now: they go straight off the end of the ramp, without the walk (when you stand on it). t: s since you went, for those who follow you
     (R.lineUp); on a task it is their clock too. */
  R.freeStep = (r, dt, draw, now, t = 0) => {
    if (onRamp(r)) {
      if (now) {
        const rp = SW.engine.world.ramp;
        r.pos.set(rp.x, SW.engine.groundAt(rp.x, rp.zEnd - 1) + 2.7, rp.zEnd - 1);
        r.yaw = 0;
        r.runV = RUN_V;
        r.placed = true;
        launch(r);
      } else {
        if (!r.placed) {
          queue(r);
          r.slot = -1e9;
        }
        rampStep(r, dt, t);
      }
    }
    const rate = step(r, dt, t);
    if (draw) show(r, rate, draw);
  };
  R.isDown = isDown;
  R.onRamp = onRamp;

  // active: cross-country run in progress. t: run clock (s).
  R.update = (dt, t, active) => {
    if (R.flying && !R.inFly) return; // the day is being flown out (R.flyOut): the frame loop leaves the pilots alone
    const X = SW.xc;
    shown = !!(active && X.task && !X.solo()); // (solo tasks: no rivals)
    if (shown && R.pre) {
      // the pilots launching ahead of you (launch order): fly them off the ramp before you stand on it
      R.pre = false;
      const t0 = Math.min(0, ...R.list.map(r => slotOf(r).slot));
      if (!SW.engine.world.towOnly) for (let tt = t0 - 1; tt < 0; tt += 0.25) R.update(0.25, tt, true);
    }
    for (const r of R.list) {
      if (!shown || r.dnf) {
        r.mesh.visible = false;
        continue;
      }
      if (onRamp(r)) {
        if (SW.engine.world.towOnly) {
          towStep(r, t);
          r.mesh.visible = false;
          if (onRamp(r)) continue; // (still behind the tug)
        } else {
          if (!r.placed) queue(r);
          rampStep(r, dt, t);
        }
      }
      r.mesh.visible = true;
      const rate = step(r, dt, t);
      show(r, rate, dt);
      if (r.launched && r.path) {
        const L = r.path[r.path.length - 1],
          air = !isDown(r);
        if (!L || (air && t - L.t >= 2) || (!air && !L.end)) r.path.push({ t, x: r.pos.x, y: r.pos.y, z: r.pos.z, end: !air });
      }
    }
  };

  const RIVAL_TOTALED = 0.25, // share of injuring crashes that also total the glider
    RIVAL_WHACK_TUBE = 0.33; // share of whacks that snap a tube
  function landed(r) {
    // landing and spot, by skill: in goal at the LZ the good ones land well and close to the spot
    const s = r.form,
      lz = (quickSite || SW.engine.world).lz; // (quickSite: R.quickDay at another site)
    /* How it went: an injury ends their competition (lawn dart, stall drop, trees, rough ground); a whack only costs points.
       Worse for weaker pilots, in the bumps, in a strange field, and far worse where there was no field at all. */
    const L = r.L,
      field =
        !!r.goalTime || r.soft || isField(r.pos.x, r.pos.z) || !!(L && L.out && !L.rough && Math.hypot(r.pos.x - L.x, r.pos.z - L.z) < 70),
      bp = bumps(r),
      out = !r.goalTime && !((R.free || R.spot) && L && !L.out); // (free flying: down on the landing field is where they meant to be)
    const w0 = SW.engine.world,
      woods = !field && w0.canopy(r.pos.x, r.pos.z) > 0.25;
    const pInj = woods || (L && L.rough) ? 0.25 : !field ? 0.06 : 0.002 + 0.012 * (1 - s) + 0.01 * Math.min(1, bp) + (out ? 0.008 : 0),
      pWh = 0.03 + 0.12 * (1 - s) + 0.08 * bp + (out ? 0.05 : 0);
    const roll = Math.random();
    r.injured = roll < pInj;
    r.woods = woods;
    const whack = !r.injured && roll < pInj + pWh;
    /* Broken glider (crash tiers as yours, src/render/crash-fx.js; in a competition 1 and 2 cost a day for repairs, 3 ends it, src/modes/
       comp.js SW.recoveryOf): a quarter of the crashes that hurt them also total the glider and the rest break its control frame; a
       third of the whacks snap a tube. */
    const r2 = Math.random();
    r.tier = r.injured ? (r2 < RIVAL_TOTALED ? 3 : 2) : whack && r2 < RIVAL_WHACK_TUBE ? 1 : 0;
    r.landKind = r.injured
      ? 'injured'
      : whack
        ? 'whack'
        : Math.random() < 0.25 + 0.6 * s
          ? 'perfect'
          : Math.random() < 0.7
            ? 'firm'
            : 'runout';
    // From the spot, in goal only: the one their pattern aimed at, else the landing field's.
    const spot = L || lz;
    r.spotD = r.goalTime && spot ? Math.hypot(r.pos.x - spot.x, r.pos.z - spot.z) : null;
    if (r.injured || whack || (!r.goalTime && !r.soft && r.launched))
      R.events.push({ type: r.injured || whack ? r.landKind : 'out', name: r.name, t: SW.wind.t });
  }
  // Points, the same items as yours (FF_PTS in src/sim/free-score.js; placing from `place` of `n`).
  R.pointsOf = (r, place, n) => {
    const X = SW.xc,
      P = FF_PTS,
      tps = Math.min(r.next, X.points.length - 1),
      goal = !!r.goalTime;
    if (r.injured || r.dnf) return 0; // injured (like you, src/sim/landing.js): no points; out of the competition: didn't fly
    const spot = r.spotD === null ? 0 : Math.round(1000 * Math.pow(Math.max(0, 1 - r.spotD / 45), 1.3));
    const dist = goal ? X.total : X.progress(r.next, r.pos); // (the task, as yours in ffParts)
    return Math.round(
      tps * P.tp +
        (goal ? P.goal : 0) +
        dist * P.task +
        xcSpeedPts(r.goalTime, X.task && X.task.ref) +
        (r.launched ? (n - place) * P.place : 0) +
        xcLandPts(spot, r.landKind === 'whack' ? P.crash.whack : P.land[r.landKind] || 0)
    );
  };
  const flyingStill = () => R.list.some(r => !isDown(r));
  const closeTime = () => SW.xc.START_T + 3 * (SW.xc.task.ref || 1500); // when the task closes (run clock, s)
  /* Fly everyone on for up to forMs of wall time, 0.5 s a step from run clock t, until all are down or the
     task closes (run clock close). The race runs on
     without you: your own start state and the wind clock are put back. wT: where the wind clock starts. Returns the clocks reached { t, wT }. */
  function flyAhead(t, wT, forMs, close) {
    const X = SW.xc,
      w = SW.wind,
      keep = { t: w.t, started: X.started },
      end = performance.now() + forMs;
    w.t = wT;
    while (flyingStill() && t < close && performance.now() < end) {
      t += 0.5;
      w.t += 0.5;
      X.started = t >= X.START_T;
      R.update(0.5, t, true);
    }
    wT = w.t;
    w.t = keep.t;
    X.started = keep.started;
    return { t, wT };
  }
  // Fly the rest of the day quickly (when you land): until every pilot is down or the task closes.
  R.finishDay = t0 => {
    const X = SW.xc;
    if (!X.task || X.solo() || !R.list.length) return;
    const keep = SW.wind.t;
    SW.wind.t = flyAhead(Math.max(t0 || 0, 0), keep, Infinity, closeTime()).wT;
    for (const r of R.list)
      if (!isDown(r)) {
        r.mode = 'out';
        r.soft = true;
        if (!r.launched) launch(r);
        landed(r);
      } // task closed (a plain landing wherever they are)
    SW.wind.t = keep;
  };
  /* Where the pilots still up would have got to, from how fast each has gone round the task so far: flying out the whole day takes a phone
     8-16 s. Good pilots keep their pace better. Fast enough to finish before the task closes: goal, with the time at that pace; otherwise a
     field part of the way on. */
  function advance(r, dist) {
    // move a pilot along the task by dist m (turnpoint to turnpoint)
    const X = SW.xc;
    while (dist > 0 && r.next < X.points.length) {
      const p = X.points[r.next],
        dx = p.x - r.pos.x,
        dz = p.z - r.pos.z,
        d0 = Math.hypot(dx, dz) || 1,
        d = Math.max(0, d0 - p.r);
      if (d > dist) {
        r.pos.x += (dx / d0) * dist;
        r.pos.z += (dz / d0) * dist;
        return;
      }
      r.pos.x += (dx / d0) * d;
      r.pos.z += (dz / d0) * d;
      dist -= d;
      if (p.isGoal) return;
      r.next++;
    }
  }
  R.estimateRest = t => {
    const X = SW.xc;
    if (!X.task || !X.started) return;
    const close = closeTime(),
      race = X.raceTime(t);
    for (const r of R.list) {
      if (isDown(r) || !r.launched || r.goalTime || r.dnf || race < 60) continue;
      const done = X.progress(r.next, r.pos),
        pace = (done / race) * (0.6 + 0.4 * r.form),
        left = X.total - done;
      if (pace > 0.5 && t + left / pace <= close) {
        r.goalTime = X.raceTime(t + left / pace);
        advance(r, left + 1e6);
        r.next = X.points.length;
        const g = X.points[X.points.length - 1],
          a = Math.random() * 6.28,
          off = 5 + 40 * (1 - r.form) * Math.random();
        r.pos.x = g.x + Math.cos(a) * off;
        r.pos.z = g.z + Math.sin(a) * off;
        r.mode = 'down';
      } else {
        advance(r, pace * Math.max(0, close - t) * (0.2 + 0.4 * Math.random()));
        r.mode = 'out';
        r.soft = true;
      }
      r.pos.y = E.groundAt(r.pos.x, r.pos.z);
      r.L = null;
      landed(r);
      if (r.path) r.path.push({ t, x: r.pos.x, y: r.pos.y, z: r.pos.z, end: true });
    }
  };
  /* A whole day for everyone without flying it: when you are out injured the remaining days are worked out at once (src/ui/menus.js
     simDays), and flying them would take seconds per day on a PC and far longer on a phone. Each pilot's day comes from its form: goal
     chance and pace rise steeply with it (about six make goal on a good day), the rest land out part way round. */
  // site: the site the day is at, when it is not the one loaded (a 14-day competition's Henson's Gap days worked out at Lookout, with the
  // task set up by SW.xc.useData). The ground there comes from that site's own height function, or 0 where it cannot be read.
  let quickSite = null;
  R.quickDay = site => {
    quickSite = site || null;
    try {
      quickDayAt(site);
    } finally {
      quickSite = null;
    }
  };
  function quickDayAt(site) {
    const X = SW.xc,
      w0 = site || SW.engine.world;
    if (!X.task || !X.points.length || !w0) return;
    const ref = X.task.ref || 1500,
      st = w0.start;
    const ground = (x, z) => {
      if (!site) return SW.engine.groundAt(x, z);
      try {
        const h = site.height(x, z);
        return isFinite(h) ? h : 0;
      } catch (e) {
        return 0;
      }
    };
    for (const r of R.list) {
      if (r.dnf) continue;
      r.pos.set(st.x, ground(st.x, st.z) + 2.7, st.z);
      launch(r);
      r.next = 0;
      // (fo: falling out of thermals costs height in the flown day, src/sim/wind.js FALLOUT: about 2% of goals and 3% on the time)
      const s = r.form,
        fo = SW.FEAT.thermalFallout ? FALLOUT.quickCost : 0,
        goal = Math.random() < (0.1 + 0.75 * s ** 1.6) * (1 - fo),
        d = goal ? X.total : X.total * (0.1 + 0.8 * Math.random() * Math.sqrt(s));
      advance(r, d);
      if (goal) {
        r.next = X.points.length;
        r.goalTime = ref * (1.25 - 0.45 * s) * (0.9 + 0.2 * Math.random()) * (1 + 1.5 * fo);
      }
      r.pos.y = ground(r.pos.x, r.pos.z);
      r.maxY = r.y0 + 300 + 900 * s * Math.random();
      r.mode = goal ? 'down' : 'out';
      r.soft = true;
      r.L = null;
      landed(r);
    }
  }
  /* The same fly-out, a slice each frame, from the moment you touch down. Bounded: it flies for at most budgetMs of wall time, in short
     slices (8 ms on a phone so the crash animation stays smooth, 25 ms on a PC), then estimates where everyone still up would have got to
     (R.estimateRest) and is done. The wind clock is the fly-out's own between slices. */
  R.flyOut = (t0, done, budgetMs) => {
    const X = SW.xc;
    if (!X.task || X.solo() || !R.list.length) {
      done();
      return;
    }
    const close = closeTime(),
      until = performance.now() + (budgetMs || 1500);
    let clock = { t: Math.max(t0 || 0, 0), wT: SW.wind.t };
    const unfinished = () => flyingStill() && clock.t < close;
    R.flying = true;
    const slice = () => {
      if (!R.flying) return; // a new flight started
      R.inFly = true;
      clock = flyAhead(clock.t, clock.wT, SW.PHONE ? 8 : 25, close);
      R.inFly = false;
      if (unfinished() && performance.now() < until) {
        setTimeout(slice, 0);
        return;
      }
      R.flying = false;
      if (unfinished()) {
        const st = X.started;
        X.started = clock.t >= X.START_T;
        R.estimateRest(clock.t);
        X.started = st;
      } // out of time: the rest estimated
      R.finishDay(clock.t);
      done(); // (what is left: the task closed, everyone still up lands where they are)
    };
    slice();
  };
  /* Save and put back the other pilots as they are now (where each one is, how their day went), so the rest of a competition can be
     worked out in the background without changing the day just flown: its results screen, ANALYSIS and HIGHLIGHTS (src/ui/menus.js
     simDays). Positions are copied; everything else is kept by reference, which is enough because a new day replaces those
     values rather than changing them in place. */
  const copyVal = v => (v && v.isVector3 ? v.clone() : Array.isArray(v) ? v.slice() : v);
  R.saveDay = () => ({
    own: Object.fromEntries(
      Object.entries(R)
        .filter(([, v]) => typeof v !== 'function')
        .map(([k, v]) => [k, copyVal(v)])
    ),
    pilots: R.list.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, copyVal(v)])))
  });
  R.restoreDay = saved => {
    for (const [k, v] of Object.entries(saved.own)) if (k !== 'list') R[k] = copyVal(v);
    R.list.forEach((r, i) => {
      for (const [k, v] of Object.entries(saved.pilots[i])) {
        if (v && v.isVector3 && r[k] && r[k].isVector3) r[k].copy(v);
        else r[k] = copyVal(v);
      }
    });
  };
  // The day's results for everyone, best points first: [{ name, pts, status, you, place, ... }]. you = { pts, dist, goalTime }.
  R.results = you => {
    const st = R.standings(you.dist, you.goalTime),
      n = st.length;
    return st
      .map((row, i) => {
        const r = R.list.find(q => q.name === row.name), // (none for you)
          place = i + 1,
          sec = Math.floor(row.goal % 60);
        let status = row.goal ? `GOAL ${Math.floor(row.goal / 60)}:${sec < 10 ? '0' : ''}${sec}` : dist1(row.dist);
        if (!r) return { name: row.name, you: true, pts: you.pts, status, place, injured: false };
        if (r.injured) status = `INJURED · ${status}`;
        else if (r.tier) status = `${r.tier >= 3 ? 'GLIDER DESTROYED' : 'BROKE A TUBE'} · ${status}`;
        const cost = SW.recoveryOf(r.injured, r.tier); // what it costs them in a competition: src/modes/comp.js
        return { name: r.name, you: false, pts: R.pointsOf(r, place, n), status, place, injured: r.injured, ...cost };
      })
      .concat(
        R.list
          .filter(r => r.dnf)
          .map(r => ({
            name: r.name,
            you: false,
            pts: 0,
            status: isComp() ? SW.outStatus(SW.comp.why(r.name)) : 'OUT',
            place: n + 1,
            dnf: true,
            sat: true
          }))
      )
      .sort((a, b) => b.pts - a.pts);
  };

  // Everyone's standing, best first: goal times, then distance flown.
  R.standings = (playerDist, playerGoalTime) => {
    const X = SW.xc;
    const rows = R.list
      .filter(r => !r.dnf && !onRamp(r))
      .map(r => ({ name: r.name, goal: r.goalTime || 0, dist: r.goalTime ? X.total : X.progress(r.next, r.pos), out: r.mode === 'out' }));
    rows.push({ name: 'YOU', you: true, goal: playerGoalTime || 0, dist: playerGoalTime ? X.total : playerDist });
    rows.sort((a, b) => (a.goal && b.goal ? a.goal - b.goal : a.goal ? -1 : b.goal ? 1 : b.dist - a.dist));
    return rows;
  };
  R.place = (playerDist, playerGoalTime) => R.standings(playerDist, playerGoalTime).findIndex(r => r.you) + 1;
  R.count = () => R.list.length + 1;
  R.coreAt = coreAt; // (src/sim/glide-cruise.js looks for the next thermal with it)
})();
