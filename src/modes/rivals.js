/* Ground Horny: rival pilots for cross-country. Ten AI gliders launch with you and fly the same
   task: glide toward the next turnpoint, top up in thermals when they get low, and land in goal.
   Each has a skill level that sets glide speed, sink, how well they climb and how they pick thermals.
    Skills spread wide, so only about six make goal reliably. Every day each pilot has a form: on a bad day
   (much rarer for the best) they climb worse and miss more thermals. Any pilot can miss a thermal (arrive, find nothing, go on
   looking); get low with nothing in reach and they land out. Weaker pilots miss far more often.
   Every pilot is scored like you (src/sim/free-score.js): turnpoints, goal, placing, height gained, distance, furthest out,
   triangles, spot and landing. R.finishDay() flies the rest of the day fast when you land, so the result screen shows everyone.
   Rivals are drawn as copies of your glider in other sail colours, with a name tag above them.
   Uses: util/util.js, world/engine-world.js, world/worlds/lookout.js, world/worlds/hensons.js, sim/wind.js, world/cloud-base.js,
     world/birds.js, modes/xc.js, world/worlds/milk-run.js, THREE (three.js r128, loaded from index.html).
   Used by: render/glider-model.js, app/run-state.js, sim/scoring.js, sim/free-score.js, ui/hud.js, ui/menus.js, ui/analysis.js,
     modes/spectate.js, app/main-loop.js.
*/
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth } = U;
  const G = 9.81,
    DIVE_T = 1.4,
    DIVE_SINK = 8,
    TURN_RATE = 0.55,
    CIRCLE_SPEED = 13,
    MIN_CLEAR = 40;
  const PILOTS = [
    { name: 'MARA', skill: 0.98 },
    { name: 'JONAS', skill: 0.92 },
    { name: 'LIA', skill: 0.85 },
    { name: 'THEO', skill: 0.78 },
    { name: 'NINA', skill: 0.71 },
    { name: 'OSKAR', skill: 0.63 },
    { name: 'PAULA', skill: 0.5 },
    { name: 'RAFE', skill: 0.38 },
    { name: 'SUKI', skill: 0.26 },
    { name: 'BEN', skill: 0.14 }
  ].map((p, i) => ({ ...p, delay: 0.55 + 0.05 * (i % 4), side: (i % 2 ? 1 : -1) * 26 * (1 + (i >> 1)) }));
  /* Strategies (more separate strategies). racer: only strong climbs, leaves high, fast glides. gambler: straight down
     the line, glides deep before looking. cautious: takes any climb, tops out every one, leaves the start late. ridge: runs the brow
     when the leg follows the ridge. follower: waits after the start, then goes for the thermals other pilots are already circling in.
     minW: weakest climb taken (m/s); lowK: how early they start looking (x the skill's low point); leave: m below the top they leave;
     course: how much the line matters; quit: average climb (m/s) below which they give up a thermal; wait: s after the start;
     fast: glide speed factor (and sink with it). */
  const STYLES = {
    racer: { minW: 2.2, lowK: 1.0, leave: 250, course: 0.95, quit: 0.9, wait: 0, fast: 1.08 },
    gambler: { minW: 2.0, lowK: 0.8, leave: 200, course: 1.15, quit: 0.8, wait: 0, fast: 1.04 },
    cautious: { minW: 1.5, lowK: 1.45, leave: 70, course: 0.35, quit: 0.35, wait: 75, fast: 0.93 },
    ridge: { minW: 1.9, lowK: 1.0, leave: 150, course: 0.6, quit: 0.7, wait: 25, fast: 1, ridge: true },
    follower: { minW: 1.7, lowK: 1.1, leave: 150, course: 0.55, quit: 0.6, wait: 100, fast: 1, gaggle: true }
  };
  const STYLE_OF = {
    MARA: 'racer',
    JONAS: 'ridge',
    LIA: 'gambler',
    THEO: 'cautious',
    NINA: 'follower',
    OSKAR: 'racer',
    PAULA: 'ridge',
    RAFE: 'follower',
    SUKI: 'cautious',
    BEN: 'gambler'
  };
  // Day form: the chance of a bad day and of missing a thermal both fall steeply with skill.
  const BAD_DAY = s => 0.07 + 0.35 * Math.pow(1 - s, 1.3),
    MISS = s => 0.03 + 0.35 * Math.pow(1 - s, 1.5);
  const R = (SW.rivals = { list: [], factory: null, events: [] });
  const _p = new THREE.Vector3(),
    GEO = () => {
      const w = SW.engine.world;
      return !w
        ? null
        : w.key === 'lookout' && SW.lookoutLift
          ? SW.lookoutLift.geo
          : w.key === 'hensons' && SW.hensonsLift
            ? SW.hensonsLift.geo
            : null;
    }; // (the brow, for ridge soaring)
  let scene = null,
    shown = false;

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
    return sp;
  }

  // game.js calls this once the player's glider exists. factory(index) returns a glider copy.
  R.init = (sc, factory) => {
    scene = sc;
    R.factory = factory;
    R.list = PILOTS.map((p, i) => {
      const mesh = factory(i);
      mesh.visible = false;
      mesh.add(makeLabel(p.name));
      scene.add(mesh);
      const s = p.skill;
      return {
        ...p,
        style: STYLE_OF[p.name] || 'ridge',
        bx: 0,
        bz: 0,
        mesh,
        pos: new THREE.Vector3(),
        yaw: 0,
        bank: 0,
        mode: 'wait',
        th: null,
        phase: 0,
        rad: 0,
        next: 0,
        goalTime: 0,
        skip: [],
        track: [],
        tris: [],
        vG: 23 + 8 * s,
        sinkG: 1.3 - 0.4 * s,
        eff: 0.75 + 0.35 * s,
        lowAGL: 480 - 230 * s,
        leave: 200 + s * 250,
        course: 0.2 + 0.7 * s,
        miss: MISS(s),
        form: s,
        seed: 0.3 + 1.7 * i,
        vf: 1,
        air: 0
      };
    });
  };

  R.outNames = []; // competition: pilots not flying today (out for good, or missing days: src/modes/comp.js); run-state sets it each day
  R.reset = () => {
    if (R.styleModels) R.styleModels(); // the other gliders look like yours (src/render/glider-model.js)
    R.flying = false; // (a fly-out still running for the last flight is dropped: R.flyOut)
    // On the Wills Wing gliders (Lookout) the other pilots fly at flex-wing speeds and sink rates, not the arcade wing's.
    const flex = typeof GL !== 'undefined' && !GL.arcade;
    //  the open class Litespeed RX glides better than the Sport 3 these numbers were set for: scale the pilots' speed by its
    // best-glide speed and their sink by its glide (loose VG polars, GLIDERS in src/config/gliders.js). Sport 3 and Falcon: 1 and 1.
    const B = flex && GLIDERS[GL.key],
      SP = GLIDERS.sport,
      gV = B && B.vBG ? B.vBG / SP.vBG : 1,
      gS = B && B.LD ? (gV * SP.LD) / B.LD : 1;
    for (const r of R.list) {
      r.mode = 'wait';
      r.soft = false;
      r.injured = false;
      r.tier = 0;
      r.dnf = R.outNames.includes(r.name);
      r.vf = 1;
      r.air = 0;
      r.ridgeAvg = 1;
      r.placed = false;
      r.next = 0;
      r.goalTime = 0;
      r.th = null;
      r.bank = 0;
      r.disp = null;
      r.mesh.visible = false;
      r.path = []; // path: 3D track every 2 s of the day clock, for the post-flight analysis
      r.bad = Math.random() < BAD_DAY(r.skill); // a bad day: off the pace, and misses thermals
      const s = clamp(r.skill + (Math.random() - 0.5) * 0.12 - (r.bad ? 0.25 : 0), 0, 1);
      r.form = s;
      const St = STYLES[r.style] || STYLES.ridge;
      r.St = St;
      r.ridgeRun = !!St.ridge || Math.random() < 0.25; // (some pilots ride the ridge the whole way when the task follows it, no thermals) the ridge stylists always, a quarter of the rest on any day
      r.vG = (flex ? (11 + 2.5 * s) * gV : 23 + 8 * s) * St.fast;
      r.sinkG = (flex ? (1.35 - 0.25 * s) * gS : 1.3 - 0.4 * s) * St.fast * St.fast; // flex: 25-30 mph, glide ~8.5-11:1
      r.eff = 0.72 + 0.38 * s;
      r.lowAGL = (750 - 250 * s) * St.lowK - (r.bad ? 150 : 0); // (a bad day: pushes on too low before looking)
      r.leave = St.leave + 60 * (1 - s);
      r.course = (0.2 + 0.7 * s) * St.course;
      r.avgC = 0;
      r.inT = 0;
      r.miss = MISS(r.skill) * (r.bad ? 3 : 1);
      r.skip = [];
      r.sight = (700 + 1900 * s) * (r.bad ? 0.65 : 1); // how far away they spot a working thermal (m)
      r.fg = false;
      r.fgVf = 1;
      r.fgT = 0;
      r.fgSur = undefined;
      r.vg = hasVG() ? 0.25 : 0;
      r.vgWant = r.vg;
      r.vfWant = 1;
      r.L = null;
      r.tag = '';
      r.climbAvg = St.minW * 0.8;
      r.uw = 0;
      r.cw2 = 0;
      Object.assign(r, {
        y0: 0,
        maxY: 0,
        flown: 0,
        far: 0,
        lx: 0,
        lz: 0,
        x0: 0,
        z0: 0,
        track: [],
        triFrom: 0,
        tris: [],
        landKind: null,
        spotD: null,
        pts: 0,
        launched: false,
        lp: null,
        lt: 0
      });
    }
    for (const r of R.list)
      if (r.dnf) {
        r.mode = 'out';
        r.landKind = null;
        r.spotD = null;
      } // out of the competition, or missing days after a crash on an earlier day: doesn't fly
    R.events.length = 0;
    R.pre = true;
  };

  // Line up on the launch edge beside the player, then dive off together.
  function place(r) {
    const E = SW.engine,
      st = E.world.start,
      len = Math.hypot(st.dx, st.dz) || 1,
      dx = st.dx / len,
      dz = st.dz / len;
    let x = st.x - dz * r.side,
      z = st.z + dx * r.side;
    const d = U.findEdge(E.groundAt, x, z, dx, dz);
    if (d > 0) {
      x += dx * (d - 1.2);
      z += dz * (d - 1.2);
    }
    r.pos.set(x, E.groundAt(x, z) + 2.7, z);
    r.yaw = Math.atan2(-dx, -dz);
    r.placed = true;
  }
  /* Off the ramp like you ("they should be going through the same dive and come out that I have and having to catch lift"):
     the same launch dive as yours (src/sim/flight.js runLaunch/step: depth LD_G x the glider's ldK, eased in, held, eased out over ~1.4 s,
     shallower in a strong wind), flown as a point mass: the speed builds in the dive and is spent in the pull-out, with the pilot's own drag
     (sinkAt). Then it settles to trim and the normal flying takes over. A world without a ramp: your cliff dive (45 deg, held 1.4 s).
     No more lift to 40 m over the slope just off launch: under the launch they stay as low as they really are and have to find lift. */
  const D2R = Math.PI / 180;
  function launchDive(r) {
    const rp = SW.engine.world && SW.engine.world.ramp,
      vS = typeof V_STALL !== 'undefined' ? V_STALL : 10;
    if (!rp) return { t: 0, T: 2.8, v: 13, gam: -45 * D2R, G0: 45 * D2R, G1: 45 * D2R, wk: 0 };
    const wk = typeof launchWK === 'function' ? Math.min(1, launchWK()) : 0,
      dv = (2 + 2 * wk) * D2R,
      pa = clamp(20 * D2R, dv, 24 * D2R);
    const ldK = ((typeof GL !== 'undefined' && GL.ldK) || 1) * lerp(1, 0.45, wk),
      ldG = typeof LD_G !== 'undefined' ? LD_G : 26;
    return {
      t: 0,
      T: 3.4 + 0.8 * wk,
      v: Math.max(r.runV || RUN_V, vS * 1.25),
      gam: -pa,
      G0: Math.max(pa, dv + (2 + 7 * wk) * D2R),
      G1:
        (typeof launchDiveDeg === 'function'
          ? launchDiveDeg(wk, (typeof GL !== 'undefined' && GL.ldK) || 1)
          : Math.max(7 + 6 * wk, ldG * ldK)) * D2R,
      wk
    };
  }
  function launchStep(r, dt) {
    const L = r.lp,
      E = SW.engine,
      W = windNow(r.pos.y),
      n = Math.ceil(dt / 0.05),
      h = dt / n,
      vT = r.vG;
    for (let i = 0; i < n; i++) {
      L.t += h;
      const rem = L.T - L.t;
      let gT;
      if (rem > 0) {
        const out = smooth(0, 1.4, rem),
          dg = lerp(L.G0, L.G1, smooth(0, lerp(0.7, 1.1, L.wk), L.t)) * Math.min(1, out);
        gT = -dg;
      } else gT = clamp(-Math.atan(sinkAt(r, 1) / vT) + (0.5 * (L.v - vT)) / vT, -0.35, 0.25); // settling to trim: a little nose-up while still fast
      L.gam += clamp((gT - L.gam) * 1.4, -0.35, 0.35) * h;
      L.v = Math.max(vT * 0.8, L.v + (-G * Math.sin(L.gam) - (G * sinkAt(r, L.v / vT, 0)) / L.v) * h);
      _p.copy(r.pos);
      const air = E.liftAt(_p),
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
    r.diveT = 0;
    r.lt = 0;
    r.launched = true;
    r.y0 = r.maxY = r.pos.y;
    r.x0 = r.lx = r.pos.x;
    r.z0 = r.lz = r.pos.z;
    r.flown = 0;
    r.far = 0;
    r.track = [{ x: r.pos.x, z: r.pos.z }];
    r.triFrom = 0;
    r.tris = [];
  }
  /* A world with a launch ramp (Lookout): the pilots queue on the pad behind it, off to the side, and launch one at a time:
     each in turn walks to the top of the ramp, runs down it and flies off the end, about 15 s apart, the first ~10 s after you go. */
  /* Launch order (competition, src/modes/comp.js): the previous day's top score goes first. Pilots ahead of you have already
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
  function queue(r, i, rp) {
    const E = SW.engine,
      so = slotOf(r),
      x = rp.x + 11 + (so.q % 2) * 3,
      z = rp.zTop + 22 + 6 * so.q;
    r.pos.set(x, E.groundAt(x, z) + 2.7, z);
    r.yaw = 0;
    r.placed = true;
    r.slot = so.slot;
    r.runV = 0;
  }
  function rampStep(r, dt, t, rp) {
    // 'wait' in the queue -> 'walk' to the top of the ramp -> 'run' down it -> launch off the end
    const E = SW.engine;
    if (r.mode === 'wait') {
      if (t >= r.slot) r.mode = 'walk';
      return;
    }
    if (r.mode === 'walk') {
      const tx = rp.x,
        tz = rp.zTop + 3,
        dx = tx - r.pos.x,
        dz = tz - r.pos.z,
        d = Math.hypot(dx, dz),
        st = Math.min(d, 2.2 * dt);
      if (d > 0.3) {
        r.pos.x += (dx / d) * st;
        r.pos.z += (dz / d) * st;
        r.yaw = Math.atan2(-dx, -dz);
      } else {
        r.mode = 'run';
        r.yaw = 0;
      }
    } else {
      // run: straight down the ramp, faster and faster
      r.runV = Math.min(RUN_V, r.runV + RUN_A * dt);
      r.pos.z -= r.runV * dt;
      r.pos.x += (rp.x - r.pos.x) * Math.min(1, dt * 2);
      if (r.pos.z < rp.zEnd) {
        r.pos.y = E.groundAt(r.pos.x, r.pos.z) + 2.7;
        launch(r);
        return;
      }
    }
    r.pos.y = E.groundAt(r.pos.x, r.pos.z) + 2.7;
  }

  // Best thermal for this pilot: weak pilots take the nearest, strong ones weigh it against the course.
  // A world with its own lift (Lookout) lists its working thermals as { x, z, r, w (climb m/s), top } through world.rivalThermals(t).
  let thList = null,
    thAt = -1e9;
  const rivalThermals = () => {
    const w = SW.engine.world,
      t = SW.wind ? SW.wind.t : 0;
    if (!w || !w.rivalThermals) return SW.thermals;
    if (Math.abs(t - thAt) > 1) {
      thList = w.rivalThermals(t);
      thAt = t;
    }
    return thList;
  };
  // Where a thermal's core is at height y: it leans downwind with height (world.rivalThermals gives g0 and lk).
  const _vm = { x: 0, z: 0, speed: 0 },
    _c = [0, 0];
  function coreAt(t, y) {
    if (!SW.wind || !SW.wind.mean || (!t.lk && t.dage == null && !t.cd)) {
      _c[0] = t.x;
      _c[1] = t.z;
      return _c;
    }
    if (t.cd) {
      const V = SW.wind.mean(y, _vm),
        d = t.cd;
      _c[0] = d.ox + V.x * d.age * d.k;
      _c[1] = d.oz + (V.z * d.k + d.ana) * d.age;
      return _c;
    } // (cloud thermals)
    if (t.dage != null) {
      const V = SW.wind.mean(y, _vm);
      _c[0] = t.x + V.x * t.dage;
      _c[1] = t.z + V.z * t.dage;
      return _c;
    } // (drifts as a whole with the wind)
    const V = SW.wind.mean(y, _vm),
      k = t.lk * Math.max(0, y - (t.g0 || 0));
    _c[0] = t.x + V.x * k;
    _c[1] = t.z + V.z * k;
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
  const _mk = { w: 0, off: 0, by: '' };
  function reach(r, tx, tz, h) {
    // how far a glide from h metres above the ground carries toward (tx, tz) in this wind (their own feel for it)
    const W = windNow(r.pos.y);
    let ux = tx - r.pos.x,
      uz = tz - r.pos.z;
    const dl = Math.hypot(ux, uz) || 1;
    ux /= dl;
    uz /= dl;
    const uw = ux * W.x + uz * W.z,
      q = r.vG * r.vG - (W.x * W.x + W.z * W.z) + uw * uw;
    return q > 0 ? (h * (uw + Math.sqrt(q))) / r.sinkG : 0;
  }
  function sign(r, t, cx, cz, d) {
    if (!CFG.sign) {
      _mk.w = t.w;
      _mk.off = 0;
      _mk.by = 'all';
      return _mk;
    }
    const S0 = typeof S !== 'undefined' ? S : null,
      kx = Math.round(t.x / 150),
      kz = Math.round(t.z / 150),
      h = hash3(r.seed || 0, kx, kz);
    for (const q of R.list)
      if (
        q !== r &&
        q.mode === 'circle' &&
        q.avgC > 0.3 &&
        Math.hypot(q.pos.x - cx, q.pos.z - cz) < 260 &&
        Math.hypot(q.pos.x - r.pos.x, q.pos.z - r.pos.z) < 3500
      ) {
        _mk.w = q.avgC + r.sinkG * 1.02;
        _mk.off = 25;
        _mk.by = 'pilot';
        return _mk;
      }
    if (
      S0 &&
      S0.pos &&
      typeof state !== 'undefined' &&
      state === 'flying' &&
      Math.hypot(S0.pos.x - cx, S0.pos.z - cz) < 220 &&
      (S0.lift || 0) > 0.8 &&
      Math.hypot(S0.pos.x - r.pos.x, S0.pos.z - r.pos.z) < 3500
    ) {
      _mk.w = t.w;
      _mk.off = 30;
      _mk.by = 'you';
      return _mk;
    }
    const B = SW.birdMarks ? SW.birdMarks() : null;
    if (B)
      for (const F of B)
        if (Math.hypot(F.x - cx, F.z - cz) < 250 && Math.hypot(F.x - r.pos.x, F.z - r.pos.z) < 2200) {
          _mk.w = t.w * (0.75 + 0.5 * h);
          _mk.off = 50;
          _mk.by = 'birds';
          return _mk;
        }
    if (!SW.xc.started) {
      _mk.w = t.w * (0.7 + 0.6 * h);
      _mk.off = 60;
      _mk.by = 'local';
      return _mk;
    } // before the start: the house thermals by launch, everyone knows them (and watches the gaggle)
    const base = (SW.xc.task && SW.xc.task.base) || SW.cloudBase(SW.engine.world.key); // (the task's cloud base, as its cylinders are drawn)
    if (t.top >= base - 320 && r.pos.y < base - 40 && d < (SW.xc.started ? r.sight : 2600)) {
      _mk.w = t.w * (0.5 + 1.0 * h);
      _mk.off = (90 + 200 * hash3(r.seed || 0, kz, kx)) * (1.25 - 0.5 * r.form);
      _mk.by = 'cloud';
      return _mk;
    }
    return null;
  }
  function pickThermal(r, tp) {
    let best = null,
      bc = Infinity;
    const now = SW.wind ? SW.wind.t : 0,
      St = r.St || STYLES.ridge;
    for (const t of rivalThermals()) {
      if (t.ymin && r.pos.y < t.ymin + 50) continue; // (a cloud thermal's column starts well above the ground)
      const [cx, cz] = coreAt(t, r.pos.y),
        d = Math.hypot(cx - r.pos.x, cz - r.pos.z);
      if (d > (SW.xc.started ? r.sight : 2600) || t.top < r.pos.y + 200) continue; // (racing: only what this pilot can read from the sky)
      const mk = sign(r, t, cx, cz, d);
      if (!mk) continue; // nothing shows it's there
      if (SW.xc.started && mk.w < St.minW * (0.85 + 0.15 * r.form)) continue; // (racing: each strategy has its own idea of a climb worth stopping for)
      if (r.skip.some(q => q.until > now && Math.hypot(q.x - t.x, q.z - t.z) < 250)) continue; // missed it: looks elsewhere
      if (SW.xc.started && r.launchT <= 0 && 0.8 * reach(r, cx, cz, r.pos.y - SW.engine.groundAt(cx, cz) - 100) < d) continue; // out of glide reach (with a margin for sink on the way)
      let cost = d + r.course * Math.hypot(t.x - tp.x, t.z - tp.z) - r.course * 60 * mk.w;
      if (St.gaggle && R.list.some(q => q !== r && q.mode === 'circle' && q.th && Math.hypot(q.cx - cx, q.cz - cz) < 250)) cost -= 900; // others are climbing in it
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
      a = 6.283 * hash3((r.seed || 0) + 9, kx, kz),
      m = (r.pickOff || 40) * (0.4 + 0.6 * hash3(kz, (r.seed || 0) + 4, kx));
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
  /* Flying like a pilot, not a robot (rivals flew dead straight, untouched by sink, wind or bumps). On top of the AI's
     choices: speed-to-fly (faster in sink, slower in lift, sink from the polar's curve), the wind drifts them (they crab into it to hold
     their line), the same turbulence you feel (vertical gusts, heading and roll knocks), a wandering line and uneven circles. */
  const CFG = (SW.rivalCfg = { stf: 1, drift: 1, bumps: 1, sign: 1, slip: 1 }); // (test switches)
  const _wv = { x: 0, z: 0, speed: 0 };
  const windNow = y => (CFG.drift && SW.wind && SW.wind.mean ? SW.wind.mean(y, _wv) : ((_wv.x = _wv.z = 0), _wv));
  const noise = (k, t) =>
    (0.55 * Math.sin(t * 1.3 + k * 7.1) +
      0.4 * Math.sin(t * 2.7 + k * 3.3 + 1) +
      0.3 * Math.sin(t * 5.1 + k * 1.9 + 2) +
      0.2 * Math.sin(t * 9.7 + k * 5.5)) /
    0.54;
  function bumps(r) {
    // turbulence strength here (as the pilot's: wind level, low over the ground, the world's rough air), 0..~1.5
    const L = CFG.bumps && typeof WLEVELS !== 'undefined' && SW.wind ? WLEVELS[SW.wind.level] : null;
    if (!L || !L.turb) return 0;
    const E = SW.engine,
      agl = r.pos.y - E.groundAt(r.pos.x, r.pos.z),
      tw = E.world && E.world.turbAt ? E.world.turbAt(r.pos) : 0;
    return (1 + tw) * L.turb * 0.3 * (0.5 + 0.5 * smooth(300, 25, agl)) * (1 + 0.3 * Math.min(Math.abs(r.air || 0), 2.5));
  }
  /* Pitch and VG ("pilots should use pitch more in general, and do they use VG?"). The polar: sink at airspeed factor vf
     (x their trim speed), shaped like a flex wing's (Sport 3: ~1.8x the trim sink at 1.5x trim speed, VG loose). VG (only on a glider that
     has one, like yours): pulled on for the glides it cuts the sink at speed by up to ~21% (Sport 3 at 40 mph: 365 -> 290 fpm); they let it
     off to climb and to land (tight VG turns badly: wider, sinkier circles). */
  const hasVG = () => typeof GL !== 'undefined' && !!GL.vg;
  function sinkAt(r, vf, vg) {
    const d = vf - 1,
      k = d >= 0 ? 1 + 0.6 * d + 2.0 * d * d : 1 + 0.6 * d;
    return r.sinkG * k * (1 - 0.21 * (vg ?? r.vg ?? 0) * smooth(1.0, 1.5, vf));
  }
  const VF_MIN = 0.85,
    VF_MAX = 1.6,
    VF_FINAL = 1.75;
  /* Top speed (2026-12-15: rivals made a 37 km goal in ~20 min). A flex wing is flown no faster than ~85% of its VNE (Sport 3: ~45 mph),
     and the arcade wings have little speed range: they could reach 1.75x their trim before, over 100 mph on the Stunt Wing. */
  const vfTop = (r, k) => Math.min(k, typeof GL !== 'undefined' && !GL.arcade && GL.vne ? (0.85 * GL.vne) / r.vG : 1.25);
  /* Speed to fly (MacCready): the airspeed that makes the best speed over the ground toward where they are going, counting the climb they
     expect at the next thermal (mc), the air they are in now (faster in sink, slower in lift) and the wind along their line (faster into a
     headwind). Racers set a high mc, the cautious a low one; everyone lowers it when they get low. Weaker pilots get it less right (closer
     to trim). On final glide the speed comes from the height they have to spare (finalGlide). */
  function mcVf(r, air) {
    const uw = r.uw || 0,
      cw2 = r.cw2 || 0,
      mc = r.mc || 0;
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
    r.vgWant = !hasVG() ? 0 : r.fg ? 1 : smooth(0.98, 1.2, r.vfWant || 1) * 0.75 + 0.25; // VG: 1/4 slow, full once they're pulled in
    r.vg = lerp(r.vg ?? 0.25, r.vgWant, Math.min(1, dt * 0.4)); // (a few seconds to pull the rope)
    r.vf = lerp(r.vf || 1, r.vfWant || 1, Math.min(1, dt * 0.8));
    return sinkAt(r, r.vf);
  }
  function steer(r, ax, az, dt) {
    const t = SW.wind ? SW.wind.t : 0,
      k = r.seed || 0,
      v = r.vG * (r.vf || 1),
      W = windNow(r.pos.y);
    // the heading that holds the line to the target in this wind (crabbing), plus a slow wander and turbulence knocks
    let ux = ax - r.pos.x,
      uz = az - r.pos.z;
    const dl = Math.hypot(ux, uz) || 1;
    ux /= dl;
    uz /= dl;
    const uw = ux * W.x + uz * W.z,
      q = v * v - (W.x * W.x + W.z * W.z) + uw * uw,
      sp = q > 0 ? uw + Math.sqrt(q) : 0;
    const axv = ux * sp - W.x,
      azv = uz * sp - W.z;
    r.hw = -uw / Math.max(5, r.vG);
    r.uw = uw;
    r.cw2 = Math.max(0, W.x * W.x + W.z * W.z - uw * uw); // (headwind share, for the speed to fly)
    const wander =
      (0.1 + 0.12 * (1 - r.form)) * (0.6 * Math.sin(t * 0.071 + k) + 0.4 * Math.sin(t * 0.19 + 2.3 * k)) +
      0.05 * bumps(r) * noise(k + 2, t);
    const want = (q > 0 ? Math.atan2(-axv, -azv) : Math.atan2(-ux, -uz)) + wander;
    let e = want - r.yaw;
    while (e > Math.PI) e -= 2 * Math.PI;
    while (e < -Math.PI) e += 2 * Math.PI;
    const rate = clamp(e * 1.5, -TURN_RATE, TURN_RATE);
    r.yaw += rate * dt;
    r.pos.x += (-Math.sin(r.yaw) * v + W.x) * dt;
    r.pos.z += (-Math.cos(r.yaw) * v + W.z) * dt;
    return rate;
  }

  /* Final glide ("they don't need to hit goal at a certain altitude, so if they can make it they should pull in and speed
     towards it"). Every second: the height it takes to glide from here round the turnpoints left and into the goal cylinder, at each speed
     (with VG on), in this wind, with the pilot's own safety margin (racers cut it fine, the cautious and the weaker keep more). Once it is
     made they stop climbing and go, at the fastest speed the spare height allows (r.fgVf); if sink eats the margin they slow to best glide,
     and only give up the final glide (and look for a climb again) once they are clearly short. The line must clear the ground on the way. */
  const ARRIVE = { racer: 45, gambler: 35, cautious: 160, ridge: 90, follower: 110 },
    MARGIN = { racer: 0.05, gambler: 0.03, cautious: 0.2, ridge: 0.1, follower: 0.12 };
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
      vg = hasVG() ? 1 : 0;
    const arrive = (ARRIVE[r.style] ?? 90) + 90 * (1 - r.form),
      pm = (MARGIN[r.style] ?? 0.1) + 0.2 * (1 - r.form) + (r.bad ? 0.1 : 0);
    const have = r.pos.y - gG - arrive;
    /* The ground under the line (a ridge or hill on the way, e.g. the face below LAUNCH): sampled every 200 m once; at each speed the line
       must stay 45 m over it. (Mara climbed far too high before the last turnpoint. The check used to test only the
       fastest speed that made goal, and if that steep line clipped the ridge it gave up the final glide entirely, so they kept climbing
       until even a full-speed line cleared it. Now each speed is tried, and they go at the fastest one that clears the ground and makes goal.) */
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
    r.fgSur = bestSur;
    if (pick) {
      r.fg = true;
      r.fgVf = pick;
    } else if (r.fg && bestSur > -(30 + 0.04 * needPick))
      r.fgVf = bestVf; // a bit short: best glide and hope (or a climb on the way)
    else r.fg = false;
  }
  /* Landing in goal ("airplane approaches, downwind, base and final, and attempting to spot land"). The final runs into
     the wind (on the world's landing field, its long axis: the end the wind blows from), with the pattern on the side they come in from.
     Too high: steep 360s off to the side until they're at the height to start the pattern. Then: downwind leg ~100 m out beside the
     final line, turning base when (by their own judgement of the height) a base and final from here would just reach the spot; base
     across; final into the wind, using speed to steepen or stretch the glide to the spot. They land where they actually touch down:
     the judgement errors (bigger for the weaker pilots), the air and the bumps decide how close to the spot that is. VG off for the approach. */
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.41;
  function startLanding(r, field) {
    const E = SW.engine,
      w = E.world,
      X = SW.xc,
      goal = X.points[X.points.length - 1],
      s = r.form;
    let lz = field || (SW.milkRun && SW.milkRun.spot && SW.milkRun.spot()) || (w && w.lz) || null;
    if (!field && (!lz || Math.hypot(lz.x - goal.x, lz.z - goal.z) > 2500)) lz = { x: goal.x, z: goal.z };
    const g = E.groundAt(lz.x, lz.z),
      W = SW.wind && SW.wind.mean ? SW.wind.mean(g + 20, {}) : { x: 0, z: 0, speed: 0 },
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
  /* Landing out ("if any pilot gets too low to make it back they can try to land in a field"). Low, nothing to climb in and no
     glide to goal: they pick a field (world.landable: open, flat, no trees; in front of the ridge) within reach, the one furthest along the
     task they can still make with height for a pattern, and land in it the same way as in goal (downwind, base, final into the wind). With
     no field in reach they put it down where they can: into the trees or the slope, likely hurt. */
  const isField = (x, z) => {
    const w = SW.engine.world;
    if (!w) return true;
    if (w.landable && !w.landable(x, z)) return false;
    const c = w.canopy ? w.canopy(x, z) : 0;
    return !(c > 0.25);
  };
  function pickField(r) {
    const E = SW.engine,
      X = SW.xc,
      agl = r.pos.y - E.groundAt(r.pos.x, r.pos.z),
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
    const f = pickField(r);
    r.th = null;
    r.fg = false;
    r.mode = 'land';
    if (f) {
      startLanding(r, f);
      r.L.out = true;
    } else {
      startLanding(r, { x: r.pos.x - Math.sin(r.yaw) * 120, z: r.pos.z - Math.cos(r.yaw) * 120 });
      r.L.out = true;
      r.L.rough = true;
      r.L.ph = 'final';
    } // nowhere to go: straight ahead
  }
  const commitAGL = r => 110 + 70 * (1 - r.form) + ({ cautious: 60, gambler: -25, racer: -10 }[r.style] || 0);
  function landStep(r, dt, t) {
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
    r.vg = lerp(r.vg || 0, 0, Math.min(1, dt * 0.5));
    if (L.ph === 'burn') {
      if (aglS < L.hKey + 15) L.ph = 'key';
      else {
        const bx = L.x + L.lx * (L.off + 160) + L.fx * 120,
          bz = L.z + L.lz * (L.off + 160) + L.fz * 120;
        if (Math.hypot(bx - r.pos.x, bz - r.pos.z) > 140) {
          ax = bx;
          az = bz;
          vfW = 1.25;
        } else {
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
      ax = L.x + L.lx * L.off + L.fx * 70;
      az = L.z + L.lz * L.off + L.fz * 70;
      if (Math.hypot(ax - r.pos.x, az - r.pos.z) < 45 || (along < 70 && lat > L.off * 0.5)) L.ph = 'down';
      if (seen < 30) L.ph = 'final'; // low: straight in, whatever way they're facing
    }
    if (L.ph === 'down') {
      // downwind leg beside the final line, turning base when a base and final would just reach the spot
      ax = L.x + L.lx * L.off - L.fx * (Math.max(0, -along) + 200);
      az = L.z + L.lz * L.off - L.fz * (Math.max(0, -along) + 200);
      const a = Math.max(0, -along),
        need = (Math.abs(lat) / gsB + a / gsF) * sinkA + 6 + 4;
      if ((a > 50 && seen <= need) || a > 650) {
        L.ph = 'base';
        L.a = a;
      }
      if (agl < 40 + 20 * (1 - s)) L.ph = 'final'; // the ground is coming up under them (trees, rising ground): cut the pattern and head for the spot
    }
    if (L.ph === 'base') {
      // across, onto the final line
      const a = Math.max(L.a, 40);
      ax = L.x - L.fx * a;
      az = L.z - L.fz * a;
      ax -= L.lx * 40;
      az -= L.lz * 40; // (lead the turn: aim a little past the line)
      if (Math.abs(lat) < 25 || agl < 30 + 15 * (1 - s)) L.ph = 'final';
    }
    if (L.ph === 'final') {
      // into the wind at the spot, speed to make the glide come out at it
      {
        const k = Math.max(60, 0.5 * Math.abs(along));
        ax = L.x + L.lx * L.lat - L.fx * (along - k);
        az = L.z + L.lz * L.lat - L.fz * (along - k);
      } // (a point on the line through their aim point, a little ahead: they line up quickly and hold it)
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
      r.vf = lerp(r.vf || 1, vfW, Math.min(1, dt * 1.2));
      rate = steer(r, ax, az, dt);
    }
    _p.copy(r.pos);
    const air = clamp(E.liftAt(_p), -1.5, 1.5) * smooth(0, 60, agl),
      gust = 0.5 * bumps(r) * noise(r.seed || 0, (SW.wind ? SW.wind.t : t) + 11);
    r.air = air;
    r.pos.y += (air + gust - sinkAt(r, r.vf) - extra) * dt;
    r.tag = { burn: 'LOSING HEIGHT', key: 'JOINING THE PATTERN', down: 'DOWNWIND', base: 'BASE', final: 'FINAL' }[L.ph];
    r.flare = agl < 3;
    return rate;
  }

  function step(r, dt, t) {
    const X = SW.xc,
      E = SW.engine,
      base = (X.task && X.task.base) || SW.cloudBase(E.world.key);
    if (r.mode === 'down' || r.mode === 'out' || r.mode === 'wait' || r.mode === 'walk' || r.mode === 'run') return 0;
    r.lt = (r.lt || 0) + dt;
    if (r.lp) {
      // the launch dive and pull-out (launchStep): straight out from the ramp, like yours
      launchStep(r, dt);
      r.launchT -= dt;
      const g0 = E.groundAt(r.pos.x, r.pos.z);
      if (r.pos.y < g0 + 3) r.pos.y = g0 + 3;
      track(r);
      return 0;
    }
    const tp = X.points[Math.min(r.next, X.points.length - 1)];
    let rate = 0;
    if (r.mode !== 'land' && X.started && r.launchT <= 0 && !(t < X.START_T + (r.St ? r.St.wait : 0))) {
      r.fgT = (r.fgT || 0) - dt;
      if (r.fgT <= 0) {
        r.fgT = 1;
        finalGlide(r);
      }
    } else r.fg = false;
    if (r.mode !== 'land') r.tag = r.fg ? 'FINAL GLIDE' : '';
    // the climb they expect at the next thermal (MacCready): from their own climbs today, by style, lowered when they get low
    {
      const agl0 = r.pos.y - E.groundAt(r.pos.x, r.pos.z),
        MCK = { racer: 1, gambler: 0.85, cautious: 0.45, ridge: 0.7, follower: 0.65 };
      r.mc =
        Math.max(0, r.climbAvg || 1) *
        (MCK[r.style] ?? 0.7) *
        (0.6 + 0.4 * r.form) *
        (0.35 + 0.65 * smooth(r.lowAGL * 0.5, r.lowAGL * 1.4, agl0));
    }
    if (r.mode === 'circle') {
      /* Circling in the real air (the same lift you fly in, E.liftAt): a circle of ~35-60 m round a centre the pilot keeps moving toward
         the stronger side (probing the circle every ~1.5 s; better pilots shift more and circle tighter). The climb is the lift there
         less the sink of the turn. They leave at their own height below the top, or when the climb has died away. */
      const th = r.th,
        s = r.form;
      r.rad = lerp(r.rad, 35 + 25 * (1 - s), Math.min(1, dt * 0.8));
      const omega = CIRCLE_SPEED / Math.max(30, r.rad);
      r.phase += omega * dt;
      rate = omega;
      r.probeT = (r.probeT || 0) - dt;
      if (r.probeT <= 0) {
        r.probeT = 1.5 + 1.5 * (1 - s);
        let bx = 0,
          bz = 0,
          bL = -99;
        for (let k = 0; k < 4; k++) {
          const a = r.phase + (k * Math.PI) / 2;
          _p.set(r.cx + r.bx + Math.cos(a) * r.rad, r.pos.y, r.cz + r.bz - Math.sin(a) * r.rad);
          /* (their feel for the air is off by the bias: they settle off the core) */ const L =
            E.liftAt(_p) + 1.2 * bumps(r) * (Math.random() - 0.5);
          if (L > bL) {
            bL = L;
            bx = Math.cos(a);
            bz = -Math.sin(a);
          }
        } // (the bumps fool them now and then)
        r.lost = bL < 0.3 ? (r.lost || 0) + 1 : 0;
        if (r.lost >= 2) {
          // nothing anywhere round the circle twice running: searching, the circle wandering off in a slow spiral to find it again
          r.searchA = r.searchA === undefined ? Math.atan2(th.z - r.cz, th.x - r.cx) : r.searchA + 1.1 + 0.5 * Math.random();
          const m = 25 + 25 * Math.random() * (1.3 - s);
          r.mvx = (r.mvx || 0) + Math.cos(r.searchA) * m;
          r.mvz = (r.mvz || 0) + Math.sin(r.searchA) * m;
        } else {
          if (bL >= 0.3) r.searchA = undefined;
          const g = (0.25 + 0.55 * s) * r.rad * 0.6;
          r.mvx = (r.mvx || 0) + bx * g;
          r.mvz = (r.mvz || 0) + bz * g;
        }
        // Falling out: a surge, a bad turn or a knock in the bumps and the circle slides off the core; weaker pilots more often
        if (CFG.slip && Math.random() < (0.02 + 0.07 * (1 - s)) * (1 + bumps(r))) {
          const a = Math.random() * 6.283,
            m = 40 + 50 * Math.random();
          r.mvx = (r.mvx || 0) + Math.cos(a) * m;
          r.mvz = (r.mvz || 0) + Math.sin(a) * m;
          fallOut(r, E.groundAt(r.pos.x, r.pos.z));
        }
      }
      {
        const W = windNow(r.pos.y),
          dk = th.dage != null || th.cd ? 1 : clamp((th.lk || 0.1) * Math.max(0, r.avgC), 0, 1);
        r.cx += W.x * dk * dt;
        r.cz += W.z * dk * dt;
        const md = Math.hypot(r.mvx || 0, r.mvz || 0);
        if (md > 0.01) {
          const f = Math.min(1, (20 * dt) / md);
          r.cx += r.mvx * f;
          r.cz += r.mvz * f;
          r.mvx *= 1 - f;
          r.mvz *= 1 - f;
        }
      } // (the circle slides over to a new centre at up to 20 m/s: no jumps in the track) // the circle drifts with the wind as the core leans downwind with height (a drifting thermal: all of it)
      const tw = SW.wind ? SW.wind.t : t,
        k = r.seed || 0,
        bp = bumps(r);
      const rr = r.rad * (1 + (0.1 + 0.12 * (1 - s)) * Math.sin(r.phase + 0.7 * Math.sin(tw * 0.05 + k)) + 0.08 * bp * noise(k + 3, tw)); // uneven circles: flatter on one side, knocked about in the bumps
      r.pos.x = r.cx + Math.cos(r.phase) * rr;
      r.pos.z = r.cz - Math.sin(r.phase) * rr;
      r.yaw = r.phase;
      r.vf = lerp(r.vf || 1, 0.85, Math.min(1, dt * 0.7));
      r.vgWant = hasVG() ? 0.25 * (r.form > 0.6 ? 1 : 0) : 0;
      r.vg = lerp(r.vg ?? 0, r.vgWant, Math.min(1, dt * 0.4)); // (VG off, or 1/4 for the good ones, to turn and climb)
      _p.copy(r.pos);
      r.air = E.liftAt(_p);
      const climb = r.air + 0.75 * bp * noise(k, tw + k * 3) - r.sinkG * 1.02 * (1 + 0.1 * (r.vg || 0)); // circling slow, near min sink (below the cruise sink), plus the bank: about the cruise sink
      r.pos.y += climb * dt - fallOutStep(r, dt);
      r.inT += dt;
      r.avgC += (climb - r.avgC) * Math.min(1, dt / 20);
      // Before the start everyone tops out the same climb and waits; once racing, each leaves at their own height (or after their wait).
      const ceil = Math.min(X.started ? th.top - r.leave : th.top - 100, base - 120),
        waiting = !X.started || t < X.START_T + (r.St ? r.St.wait : 0);
      if (waiting) r.pos.y = Math.min(r.pos.y, ceil);
      else if (r.pos.y >= ceil || r.fg || (r.inT > 30 && r.avgC < (r.St ? r.St.quit : 0.6))) {
        if (r.inT > 40 && r.avgC > 0) r.climbAvg = lerp(r.climbAvg || 1, r.avgC, 0.4);
        r.mode = 'glide';
        r.th = null;
      } // (on final glide: off they go, no need to top out)
      if (waiting && r.inT > 45 && r.avgC < 0.2 && r.pos.y < ceil - 150) {
        r.mode = 'glide';
        r.th = null;
      } // the climb died before the start: find another
      if (r.mode === 'circle' && X.started && r.inT > 20 && r.avgC < 0.15 && r.pos.y - E.groundAt(r.pos.x, r.pos.z) < commitAGL(r) * 0.8) {
        landOut(r);
        return 0;
      } // scratching low and it isn't working: land
      if (r.mode === 'circle' && r.inT > 12 && r.avgC < -0.3) {
        r.mode = 'glide';
        r.th = null;
        r.skip.push({ x: th.x, z: th.z, until: (SW.wind ? SW.wind.t : 0) + 400 });
      } // sinking in it: nothing here
      const geo = GEO();
      if (r.mode === 'circle' && geo && r.cz - geo.rimZ(r.cx) > 150 && r.pos.y - E.groundAt(r.pos.x, r.pos.z) < 350) {
        r.mode = 'glide';
        r.th = null;
        r.skip.push({ x: th.x, z: th.z, until: (SW.wind ? SW.wind.t : 0) + 300 });
      } // drifting back over the top, low: back out in front
    } else if (r.mode === 'soar') {
      /* Ridge soaring: beats back and forth along the brow, 60 m out, in the ridge lift (the real air). From here they go to a thermal
         when one is worth it, or (racing) set off on course once high enough. With no wind there is no lift and they sink out. */
      const geo = GEO();
      r.beatT = (r.beatT || 0) - dt;
      if (Math.abs(r.pos.x - r.beatX) > 450) r.beatDir = Math.sign(r.beatX - r.pos.x);
      const nx = r.pos.x + r.beatDir * 250;
      rate = steer(r, nx, geo.rimZ(nx) - 60, dt);
      _p.copy(r.pos);
      r.air = E.liftAt(_p);
      {
        const vz = r.air + 0.75 * bumps(r) * noise(r.seed || 0, (SW.wind ? SW.wind.t : t) + 7) - stf(r, r.air, dt);
        r.pos.y += vz * dt;
        r.net = lerp(r.net ?? 0, vz, Math.min(1, dt / 15));
      } // (net: are they going up or down, over ~15 s)
      const agl = r.pos.y - E.groundAt(r.pos.x, r.pos.z),
        waiting = !X.started || t < X.START_T + (r.St ? r.St.wait : 0);
      if (r.fg) r.mode = 'glide';
      else if (X.started && agl < commitAGL(r) * 0.6 && (r.net ?? 0) < -0.3) {
        landOut(r);
        return 0;
      } // sinking out on the ridge: out to a field in the valley while there's height to get there
      else if (r.beatT <= 0) {
        r.beatT = 3;
        const th = pickThermal(r, X.started && !waiting ? tp : r.pos);
        if (th) {
          r.th = th;
          r.mode = 'go';
        } else if (!waiting && agl > r.lowAGL + 150) r.mode = 'glide';
      }
      if (r.mode === 'soar' && r.air > 1.8 && Math.random() < dt * (0.2 + 0.3 * r.form)) {
        // a thermal coming up the face: they feel it and turn in
        r.mode = 'circle';
        r.th = { x: r.pos.x, z: r.pos.z, r: 110, w: r.air, top: base - 100 };
        r.phase = r.yaw;
        r.rad = 40;
        r.cx = r.pos.x - Math.cos(r.phase) * 40;
        r.cz = r.pos.z + Math.sin(r.phase) * 40;
        r.mvx = r.mvz = 0;
        r.inT = 0;
        r.avgC = 0.5;
        r.probeT = 0;
        r.bx = r.bz = 0;
      }
    } else if (r.mode === 'land') {
      if (!r.L) startLanding(r);
      rate = landStep(r, dt, t);
    } else {
      const agl = r.pos.y - E.groundAt(r.pos.x, r.pos.z);
      const waiting = X.started && t < X.START_T + (r.St ? r.St.wait : 0);
      const geoR = GEO(),
        onRidgeLeg = !!(
          r.ridgeRun &&
          geoR &&
          X.started &&
          !waiting &&
          Math.abs(geoR.rimZ(r.pos.x) - r.pos.z) < 700 &&
          Math.abs(geoR.rimZ(tp.x) - tp.z) < 700
        );
      if (onRidgeLeg) r.ridgeAvg = lerp(r.ridgeAvg ?? 1, r.air - r.sinkG, Math.min(1, dt / 40)); // is the ridge holding them up?
      const runIt = onRidgeLeg && agl > 110 && (r.ridgeAvg ?? 1) > -0.6; // riding it: no thermals unless it gets low or the ridge stops working
      const wantClimb = X.started && !waiting ? !runIt && !r.fg && agl < r.lowAGL && r.pos.y < base - 300 : true;
      if (r.mode === 'go' && r.fg) {
        r.mode = 'glide';
        r.th = null;
      } // made the glide: forget the thermal, go
      if (
        X.started &&
        r.launchT <= 0 &&
        !r.fg &&
        !runIt &&
        agl < commitAGL(r) * (r.mode === 'go' ? 0.65 : 1) &&
        ((r.net ?? 0) < -0.25 || agl < 50)
      ) {
        landOut(r);
        return 0;
      } // too low and going down (not held up by the ridge): pick a field
      if (r.mode === 'glide' && r.launchT <= 0 && wantClimb) {
        let th = pickThermal(r, X.started && !waiting ? tp : r.pos);
        if (!th && agl < 250) th = nearestThermal(r); // low with nothing in reach: the nearest one anyway, the last chance
        if (th) {
          r.th = th;
          r.mode = 'go';
        } else if (GEO()) {
          const dz = GEO().rimZ(r.pos.x) - r.pos.z;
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
            const th = pickThermal(r, X.started && !waiting ? tp : r.pos) || nearestThermal(r);
            if (th) r.th = th;
          }
        }
        const c = coreAt(r.th, r.pos.y);
        ax = c[0] + (r.aimX || 0);
        az = c[1] + (r.aimZ || 0);
      } else if (r.ridgeRun && !r.fg && GEO()) {
        // ridge runner: along the brow while the leg follows the ridge
        const geo = GEO(),
          dz = geo.rimZ(r.pos.x) - r.pos.z,
          tz = geo.rimZ(tp.x) - tp.z;
        if (Math.abs(dz) < 700 && Math.abs(tz) < 700 && Math.abs(tp.x - r.pos.x) > 400) {
          const nx = r.pos.x + Math.sign(tp.x - r.pos.x) * 350;
          ax = nx;
          az = geo.rimZ(nx) - 70;
        }
      }
      rate = steer(r, ax, az, dt);
      _p.copy(r.pos);
      const air = r.diveT > 0 ? 0 : E.liftAt(_p);
      r.air = air; // the real air on the glide: ridge lift, sink, lee, thermals passed through
      const gust = r.diveT > 0 ? 0 : 0.75 * bumps(r) * noise(r.seed || 0, (SW.wind ? SW.wind.t : t) + (r.seed || 0) * 3);
      {
        const vz = air + gust - (r.diveT > 0 ? DIVE_SINK : stf(r, air, dt));
        r.pos.y += vz * dt;
        if (r.diveT <= 0) r.net = lerp(r.net ?? 0, vz, Math.min(1, dt / 15));
      }
      r.launchT -= dt;
      r.diveT -= dt;
      if (
        X.started &&
        r.launchT <= 0 &&
        air > 1.6 &&
        !r.fg &&
        (r.mode === 'glide' ? wantClimb : Math.hypot(ax - r.pos.x, az - r.pos.z) > 600) &&
        Math.random() < dt * (0.25 + 0.35 * r.form)
      ) {
        // flew into a good climb nobody marked: they feel it and turn in (or fly on through it, more often the weaker they are)
        r.mode = 'circle';
        r.th = { x: r.pos.x, z: r.pos.z, r: 110, w: air, top: base - 100 };
        r.phase = r.yaw;
        r.rad = 40;
        r.cx = r.pos.x - Math.cos(r.phase) * 40;
        r.cz = r.pos.z + Math.sin(r.phase) * 40;
        r.mvx = r.mvz = 0;
        r.inT = 0;
        r.avgC = 0.5;
        r.probeT = 0;
        r.bx = r.bz = 0;
      } else if (r.mode === 'go' && Math.hypot(ax - r.pos.x, az - r.pos.z) < r.th.r * 0.55) {
        const low = 1 + 1.5 * smooth(450, 150, r.pos.y - E.groundAt(r.pos.x, r.pos.z)); // low and anxious: easier to miss the core
        if (X.started && Math.random() < Math.min(0.6, r.miss * low * 1.5)) {
          // missed the core: nothing found, carry on looking (it is off their list for a while)
          r.skip.push({ x: r.th.x, z: r.th.z, until: (SW.wind ? SW.wind.t : 0) + 600 });
          r.th = null;
          r.mode = 'glide';
        } else {
          r.mode = 'circle';
          r.cx = ax;
          r.cz = az;
          r.mvx = r.mvz = 0;
          r.phase = Math.atan2(-(r.pos.z - az), r.pos.x - ax);
          r.rad = Math.max(30, Math.hypot(ax - r.pos.x, az - r.pos.z));
          r.inT = 0;
          r.avgC = 0.5;
          r.probeT = 0;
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
      if (r.launchT <= 0 && X.started)
        landOut(r); // too low: lands out (in a field if there is one)
      else if (r.launchT <= 0 && !pickThermal(r, tp)) {
        r.pos.y = g + 1.5;
        r.mode = 'out';
        r.soft = true;
        landed(r);
      } // (sank out before the start)
    }
    if (r.mode !== 'down' && r.mode !== 'out') track(r);
    // Turnpoints.
    if (X.started && r.next < X.points.length && Math.hypot(r.pos.x - tp.x, r.pos.z - tp.z) < tp.r) {
      if (tp.isGoal) {
        r.goalTime = X.raceTime(t);
        r.mode = 'land';
        r.L = null;
        r.goalAGL = r.pos.y - E.groundAt(r.pos.x, r.pos.z);
        r.next = X.points.length;
        R.events.push({ type: 'goal', name: r.name, t });
      } else r.next++;
    }
    return rate;
  }

  /* Smooth display ("so jerky when thermaling"; "they only need to look nice when near the real pilot or when being viewed
     in spectator mode"). The sim puts a circling pilot straight onto its circle, and the circle centre slides up to 20 m/s while they
     centre, the radius is uneven and the heading snaps onto a new circle: fine far away, jerky up close. So near the camera (or the pilot
     you are watching, R.focus) the glider is drawn on a smoothed path instead: a critically damped follow of the sim position (~0.5 s),
     heading from the smoothed motion through the air, bank from that heading's turn rate. The sim itself (r.pos, r.yaw) is untouched,
     so lift, scores and the analysis tracks don't change. Far away (or when nobody could see it) it is drawn where the sim has it. */
  const SM_NEAR = 1500,
    SM_TURN = 0.62; // m (camera distance for the smooth path), rad/s (~40 deg bank at circling speed)
  R.focus = null;
  function smoothPose(r, dt, flying) {
    const cam = SW.engine.camera,
      D = r.disp || (r.disp = { p: new THREE.Vector3().copy(r.pos), trk: r.yaw, spd: CIRCLE_SPEED, yaw: r.yaw, rate: 0, vy: 0, on: false });
    const near = r === R.focus || (cam && cam.position.distanceToSquared(r.pos) < SM_NEAR * SM_NEAR);
    if (!near || !flying || dt <= 0 || D.p.distanceToSquared(r.pos) > 150 * 150) {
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
      D.spd = r.mode === 'circle' ? CIRCLE_SPEED : r.vG * (r.vf || 1);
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
      let e = Math.atan2(-dx, -dz) - D.trk;
      while (e > Math.PI) e -= 2 * Math.PI;
      while (e < -Math.PI) e += 2 * Math.PI;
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
    let ey = Math.atan2(-ax, -az) - D.yaw;
    while (ey > Math.PI) ey -= 2 * Math.PI;
    while (ey < -Math.PI) ey += 2 * Math.PI;
    D.yaw += ey * Math.min(1, dt * 4);
    let dy = D.trk - y0;
    while (dy > Math.PI) dy -= 2 * Math.PI;
    while (dy < -Math.PI) dy += 2 * Math.PI;
    D.rate = lerp(D.rate, dy / dt, Math.min(1, dt * 3));
    return true;
  }
  function pose(r, rate, dt) {
    const flying = r.mode !== 'down' && r.mode !== 'out';
    const sm = smoothPose(r, dt, flying && r.mode !== 'wait' && r.mode !== 'walk' && r.mode !== 'run'),
      D = r.disp;
    const want = flying ? Math.atan((sm ? D.spd * D.rate : r.vG * rate) / G) : 0;
    const knock = flying ? (sm ? 0.06 : 0.12) * bumps(r) * noise((r.seed || 0) + 5, (SW.wind ? SW.wind.t : 0) * (sm ? 0.6 : 1.4)) : 0; // the wing knocked about in the bumps (slower, smaller up close)
    const fl = fallOutLook(r); // (a fall-out under way: a wobble and a short nose drop)
    r.bank = lerp(r.bank, clamp(want, -0.7, 0.7) + knock + fl[0], Math.min(1, dt * (sm ? 2 : 3)));
    r.mesh.position.copy(sm ? D.p : r.pos);
    // The pilot's body (SOS-176): standing on the ramp and on the ground, prone in the air (poseRivalPilot, src/render/glider-model.js)
    if (R.posePilot) {
      const ramp = r.mode === 'wait' || r.mode === 'walk' || r.mode === 'run',
        onGround = r.mode === 'down' || r.mode === 'out',
        g = SW.engine.groundAt(r.pos.x, r.pos.z),
        upWant = ramp || onGround || (r.mode === 'land' && r.pos.y - g < 12) ? 1 : 0;
      r.up = r.up == null ? upWant : lerp(r.up, upWant, Math.min(1, dt * 2)); // (about a second to swing prone or upright)
      if (Math.abs(r.up - upWant) < 0.002) r.up = upWant;
      if (onGround) r.mesh.position.y += Math.max(0, g + 2.7 - r.pos.y) * r.up; // landed: drawn standing (hang point 2.7 m up), not lying
    }
    const pitch = flying ? clamp(0.05 - 0.4 * ((r.vf || 1) - 1), -0.22, 0.12) + (r.flare ? 0.35 : 0) : 0; // pulled in: nose down; slow: nose up; the flare
    r.pitchD = lerp(r.pitchD ?? pitch, pitch, Math.min(1, dt * 2.5));
    r.mesh.rotation.set(
      r.mode === 'wait' || r.mode === 'walk' || r.mode === 'run' ? rampPose(r) : flying && r.lp ? r.lp.gam : r.pitchD + fl[1],
      sm ? D.yaw : r.yaw,
      r.bank,
      'YXZ'
    );
    if (R.posePilot) R.posePilot(r.mesh, r.up, r.mesh.rotation.x, r.mode === 'walk' ? 2.2 : r.mode === 'run' ? r.runV || 0 : 0, dt);
  }
  /* Falling out of a thermal (SOS-170): the same rough patch you get (FALLOUT in src/sim/wind.js), at their "falling out" step: sized by
     how strong the thermal was (their lift there) and faded out near the ground. It costs them FALLOUT.rivalM metres at full strength,
     spread over the patch, and shows as a wobble in bank and a short nose drop (pose). */
  function fallOut(r, ground) {
    if (typeof FALLOUT === 'undefined' || !SW.FEAT.thermalFallout || r.fo) return; // (held back from production: src/util/util.js)
    const A = falloutStrength(Math.max(0, r.air || 0), r.pos.y - ground);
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
    _fo[0] = f.A * env * 0.3 * Math.sin(f.t * 9 + (r.seed || 0));
    _fo[1] = dv > 0 && dv < 1 ? -f.A * 0.2 * Math.sin(Math.PI * dv) ** 2 : 0;
    return _fo;
  }
  /* On the ramp the other pilots hold the wing as you do (rampPitch, src/sim/flight.js): about level while they wait and walk up in calm
     air, nose down into a strong wind, coming down to the running angle on the run. Radians, nose up > 0. */
  function rampPose(r) {
    const rp = SW.engine.world && SW.engine.world.ramp;
    if (typeof rampPitch !== 'function') return 0.17; // (the game's flight scripts not loaded: the old fixed angle)
    const wk = typeof launchWK === 'function' ? Math.min(1, launchWK()) : 0,
      runLen = rp ? rp.zTop + 3 - rp.zEnd : 0,
      runD = r.mode === 'run' && rp ? rp.zTop + 3 - r.pos.z : 0;
    return rampPitch(runD, runLen, wk) * D2R;
  }
  R.drawYaw = r => (r.disp && r.disp.on ? r.disp.yaw : r.yaw); // (the spectator camera follows what is drawn: r.mesh.position and this)

  // active: cross-country run in progress. t: run clock (s).
  R.update = (dt, t, active) => {
    if (R.flying && !R.inFly) return; // the day is being flown out (R.flyOut): the frame loop leaves the pilots alone
    const X = SW.xc;
    shown = !!(active && X.task && !X.task.solo); // (solo tasks: no rivals)
    if (shown && R.pre) {
      // the pilots launching ahead of you (launch order): fly them off the ramp before you stand on it
      R.pre = false;
      const t0 = Math.min(
        0,
        ...R.list.map(r => {
          const rp = SW.engine.world && SW.engine.world.ramp;
          return rp ? slotOf(r).slot : 0;
        })
      );
      for (let tt = t0 - 1; tt < 0; tt += 0.25) R.update(0.25, tt, true);
    }
    for (const r of R.list) {
      if (!shown || r.dnf) {
        r.mesh.visible = false;
        continue;
      }
      const rp = SW.engine.world && SW.engine.world.ramp;
      if (rp && (r.mode === 'wait' || r.mode === 'walk' || r.mode === 'run')) {
        if (!r.placed) queue(r, R.list.indexOf(r), rp);
        rampStep(r, dt, t, rp);
      } else if (r.mode === 'wait') {
        if (!r.placed) place(r);
        if (t >= r.delay) launch(r);
      }
      r.mesh.visible = true;
      const rate = step(r, dt, t);
      // Far from the camera (over half a mile away there's no need to work out what they look like): just move the mesh.
      // Only the drawing is skipped: step() above still flies them, so where they go and how they score is unchanged.
      const cp = SW.engine.camera.position;
      if (R.inFly)
        r.disp = null; // flying out the rest of the day (R.flyOut): nothing to draw, so nothing is posed
      else if ((r.pos.x - cp.x) ** 2 + (r.pos.z - cp.z) ** 2 > 800 * 800 && r.mode !== 'wait' && r.mode !== 'walk' && r.mode !== 'run') {
        r.mesh.position.copy(r.pos);
        r.disp = null;
      } else pose(r, rate, dt);
      if (r.launched && r.path) {
        const L = r.path[r.path.length - 1],
          air = r.mode !== 'down' && r.mode !== 'out';
        if (!L || (air && t - L.t >= 2) || (!air && !L.end)) r.path.push({ t, x: r.pos.x, y: r.pos.y, z: r.pos.z, end: !air });
      }
    }
  };

  // Flight log: height gained, track flown, furthest from launch (for the analysis; the scores use the task: R.pointsOf).
  function track(r) {
    r.maxY = Math.max(r.maxY, r.pos.y);
    const st = Math.hypot(r.pos.x - r.lx, r.pos.z - r.lz);
    if (st >= 5) {
      r.flown += st;
      r.lx = r.pos.x;
      r.lz = r.pos.z;
    }
    r.far = Math.max(r.far, Math.hypot(r.pos.x - r.x0, r.pos.z - r.z0));
    const T = r.track,
      p = T[T.length - 1];
    if (!p || Math.hypot(r.pos.x - p.x, r.pos.z - p.z) >= 60) T.push({ x: r.pos.x, z: r.pos.z }); // (triangles no longer score in cross-country: scoring audit 2026-12-18)
  }
  const RIVAL_TOTALED = 0.25, // share of injuring crashes that also total the glider
    RIVAL_WHACK_TUBE = 0.33; // share of whacks that snap a tube
  function landed(r) {
    // landing and spot, by skill: in goal at the LZ the good ones land well and close to the spot
    const s = r.form,
      lz = (SW.milkRun && SW.milkRun.spot && SW.milkRun.spot()) || (quickSite || SW.engine.world || {}).lz; // (quickSite: R.quickDay at another site)
    /* How it went: an injury ends their competition (lawn dart, stall drop, trees, rough ground); a whack only costs points.
       Worse for weaker pilots, in the bumps, in a strange field, and far worse where there was no field at all. */
    const L = r.L,
      field =
        !!r.goalTime || r.soft || isField(r.pos.x, r.pos.z) || !!(L && L.out && !L.rough && Math.hypot(r.pos.x - L.x, r.pos.z - L.z) < 70),
      bp = bumps(r),
      out = !r.goalTime;
    const w0 = SW.engine.world,
      woods = !field && w0 && w0.canopy && w0.canopy(r.pos.x, r.pos.z) > 0.25;
    const pInj = woods || (L && L.rough) ? 0.25 : !field ? 0.06 : 0.002 + 0.012 * (1 - s) + 0.01 * Math.min(1, bp) + (out ? 0.008 : 0),
      pWh = 0.03 + 0.12 * (1 - s) + 0.08 * bp + (out ? 0.05 : 0);
    const roll = Math.random();
    r.injured = roll < pInj;
    /* Broken glider (crash tiers as yours, src/render/crash-fx.js; in a competition 1 and 2 cost a day for repairs, 3 ends it, src/modes/
       comp.js SW.recoveryOf): a quarter of the crashes that hurt them also total the glider and the rest break its control frame; a
       third of the whacks snap a tube. */
    const r2 = Math.random();
    r.tier = r.injured ? (r2 < RIVAL_TOTALED ? 3 : 2) : roll < pInj + pWh && r2 < RIVAL_WHACK_TUBE ? 1 : 0;
    r.landKind = r.injured
      ? 'injured'
      : roll < pInj + pWh
        ? 'whack'
        : Math.random() < 0.25 + 0.6 * s
          ? 'perfect'
          : Math.random() < 0.7
            ? 'firm'
            : 'runout';
    r.spotD = lz ? Math.hypot(r.pos.x - lz.x, r.pos.z - lz.z) : null;
    if (r.goalTime && r.L && r.L.x !== undefined)
      r.spotD = Math.hypot(r.pos.x - r.L.x, r.pos.z - r.L.z); // (in goal: where they really touched down, from the pattern they flew)
    else if (!r.goalTime) r.spotD = null; // (no spot out in a field)
    if (r.injured || r.landKind === 'whack' || (!r.goalTime && !r.soft && r.launched))
      R.events.push({ type: r.injured || r.landKind === 'whack' ? r.landKind : 'out', name: r.name, t: SW.wind ? SW.wind.t : 0 });
  }
  // Points, the same items as yours (FF_PTS in src/sim/free-score.js; placing from `place` of `n`).
  R.pointsOf = (r, place, n) => {
    const X = SW.xc,
      P = FF_PTS,
      tps = Math.min(r.next, X.points.length - 1),
      goal = !!r.goalTime;
    if (r.injured || r.dnf) return 0; // injured (like you, src/sim/landing.js): no points; out of the competition: didn't fly
    const spot = r.spotD === null ? 0 : Math.round(1000 * Math.pow(Math.max(0, 1 - r.spotD / 45), 1.3));
    const dist = goal ? X.total : X.progress(r.next, r.pos); // (scoring audit 2026-12-18: the task, as yours in ffParts)
    return Math.round(
      tps * P.tp +
        (goal ? P.goal : 0) +
        dist * P.task +
        xcSpeedPts(r.goalTime, X.task && X.task.ref) +
        (r.launched ? (n - place) * P.place : 0) +
        xcLandPts(spot, r.landKind === 'whack' ? P.crash.whack : P.land[r.landKind] || 0)
    );
  };
  // Fly the rest of the day quickly (when you land): until every pilot is down or the task closes. Thermals move on with the clock.
  R.finishDay = t0 => {
    const X = SW.xc;
    if (!X.task || X.task.solo || !R.list.length) return;
    const close = X.START_T + 3 * (X.task.ref || 1500),
      w = SW.wind,
      wt = w ? w.t : 0;
    let t = Math.max(t0 || 0, 0);
    const started = X.started; // (the race runs on without you; your own start state is put back below)
    const busy = () => R.list.some(r => r.mode !== 'down' && r.mode !== 'out');
    while (busy() && t < close) {
      t += 0.5;
      if (w) w.t += 0.5;
      X.started = t >= X.START_T;
      R.update(0.5, t, true);
    }
    for (const r of R.list)
      if (r.mode !== 'down' && r.mode !== 'out') {
        r.mode = 'out';
        r.soft = true;
        if (!r.launched) launch(r);
        landed(r);
      } // task closed (a plain landing wherever they are)
    if (w) w.t = wt;
    X.started = started;
  };
  /* Where the pilots still up would have got to, from how fast each has gone round the task so far (2026-12-17, docs/OPTIMIZATION.md: on a
     phone flying out the whole day took 8-16 s after a crash, the "freeze on crash"). Good pilots keep their pace better. Fast enough to
     finish before the task closes: goal, with the time at that pace; otherwise a field part of the way on. */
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
    const close = X.START_T + 3 * (X.task.ref || 1500),
      race = X.raceTime(t);
    for (const r of R.list) {
      if (r.mode === 'down' || r.mode === 'out' || !r.launched || r.goalTime || r.dnf || race < 60) continue;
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
     simDays), and flying them would take seconds per day on a PC and far longer on a phone. Each pilot's day comes from its form: goal chance and pace rise steeply
     with it (about six make goal on a good day), the rest land out part way round. */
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
      st = w0.start,
      ground = site
        ? (x, z) => {
            try {
              const h = site.height(x, z);
              return isFinite(h) ? h : 0;
            } catch (e) {
              return 0;
            }
          }
        : (x, z) => SW.engine.groundAt(x, z);
    for (const r of R.list) {
      if (r.dnf) continue;
      r.pos.set(st.x, ground(st.x, st.z) + 2.7, st.z);
      launch(r);
      r.next = 0;
      // (fo: falling out of thermals costs height in the flown day, src/sim/wind.js FALLOUT; measured over 42 flown days (Build 477) it
      // cost about 2% of goals and 3% on the time, so the quick day takes the same)
      const s = r.form,
        fo = typeof FALLOUT !== 'undefined' && SW.FEAT.thermalFallout ? FALLOUT.quickCost : 0,
        goal = Math.random() < (0.1 + 0.75 * s ** 1.6) * (1 - fo),
        d = goal ? X.total : X.total * (0.1 + 0.8 * Math.random() * Math.sqrt(s));
      advance(r, d);
      if (goal) {
        r.next = X.points.length;
        r.goalTime = ref * (1.25 - 0.45 * s) * (0.9 + 0.2 * Math.random()) * (1 + 1.5 * fo);
      }
      r.pos.y = ground(r.pos.x, r.pos.z);
      r.maxY = r.y0 + 300 + 900 * s * Math.random();
      r.flown = d * 1.3;
      r.far = Math.hypot(r.pos.x - r.x0, r.pos.z - r.z0);
      r.mode = goal ? 'down' : 'out';
      r.soft = true;
      r.L = null;
      landed(r);
    }
  }
  /* The same fly-out, a slice each frame ("far too long a delay after landing before the points screen"): it starts the
     moment you touch down. Bounded: it flies for at most budgetMs of wall time, in short slices (8 ms on a phone so the crash
     animation stays smooth, 25 ms on a PC), then estimates where everyone still up would have got to (R.estimateRest) and is done. The wind
     clock is the fly-out's own between slices. */
  R.flyOut = (t0, done, budgetMs) => {
    const X = SW.xc;
    if (!X.task || X.task.solo || !R.list.length) {
      done();
      return;
    }
    const close = X.START_T + 3 * (X.task.ref || 1500),
      w = SW.wind,
      busy = () => R.list.some(r => r.mode !== 'down' && r.mode !== 'out');
    const sliceMs = SW.PHONE ? 8 : 25,
      until = performance.now() + (budgetMs || 1500);
    let t = Math.max(t0 || 0, 0),
      wT = w ? w.t : 0;
    R.flying = true;
    const slice = () => {
      if (!R.flying) return; // a new flight started
      const wt = w ? w.t : 0,
        started = X.started,
        end = performance.now() + sliceMs;
      if (w) w.t = wT;
      R.inFly = true;
      while (busy() && t < close && performance.now() < end) {
        t += 0.5;
        if (w) w.t += 0.5;
        X.started = t >= X.START_T;
        R.update(0.5, t, true);
      }
      R.inFly = false;
      if (w) {
        wT = w.t;
        w.t = wt;
      }
      X.started = started;
      if (busy() && t < close && performance.now() < until) {
        setTimeout(slice, 0);
        return;
      }
      R.flying = false;
      if (busy() && t < close) {
        const st = X.started;
        X.started = t >= X.START_T;
        R.estimateRest(t);
        X.started = st;
      } // out of time: the rest estimated
      R.finishDay(t);
      done(); // (what is left: the task closed, everyone still up lands where they are)
    };
    slice();
  };
  // The day's results for everyone, best points first: [{ name, pts, status, you, goal, dist }]. you = { pts, dist, goalTime }.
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
  // Sitting the day out in a competition: why (src/modes/comp.js).
  const outStatusOf = name => (SW.outStatus && typeof isComp === 'function' && isComp() ? SW.outStatus(SW.comp.why(name)) : 'OUT');
  R.results = you => {
    const st = R.standings(you.dist, you.goalTime),
      n = st.length,
      X = SW.xc;
    return st
      .map((row, i) => {
        const r = R.list.find(q => q.name === row.name),
          place = i + 1;
        const pts = row.you ? you.pts : R.pointsOf(r, place, n);
        const m = Math.floor(row.goal / 60),
          sec = Math.floor(row.goal % 60),
          status = row.goal ? `GOAL ${m}:${sec < 10 ? '0' : ''}${sec}` : dist1(row.dist);
        return {
          name: row.name,
          you: !!row.you,
          pts,
          status:
            r && r.injured
              ? `INJURED · ${status}`
              : r && r.tier
                ? `${r.tier >= 3 ? 'GLIDER DESTROYED' : 'BROKE A TUBE'} · ${status}`
                : status,
          place,
          injured: !!(r && r.injured),
          ...(r && SW.recoveryOf ? SW.recoveryOf(r.injured, r.tier || 0) : {}) // (what it costs them in a competition: src/modes/comp.js)
        };
      })
      .concat(
        R.list
          .filter(r => r.dnf)
          .map(r => ({ name: r.name, you: false, pts: 0, status: outStatusOf(r.name), place: n + 1, dnf: true, sat: true }))
      )
      .sort((a, b) => b.pts - a.pts);
  };

  // Everyone's standing, best first: goal times, then distance flown.
  R.standings = (playerDist, playerGoalTime) => {
    const X = SW.xc;
    const rows = R.list
      .filter(r => !r.dnf && r.mode !== 'wait' && r.mode !== 'walk' && r.mode !== 'run')
      .map(r => ({ name: r.name, goal: r.goalTime || 0, dist: r.goalTime ? X.total : X.progress(r.next, r.pos), out: r.mode === 'out' }));
    rows.push({ name: 'YOU', you: true, goal: playerGoalTime || 0, dist: playerGoalTime ? X.total : playerDist });
    rows.sort((a, b) => (a.goal && b.goal ? a.goal - b.goal : a.goal ? -1 : b.goal ? 1 : b.dist - a.dist));
    return rows;
  };
  R.place = (playerDist, playerGoalTime) => R.standings(playerDist, playerGoalTime).findIndex(r => r.you) + 1;
  R.count = () => R.list.length + 1;
})();
