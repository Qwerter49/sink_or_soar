/* The five other pilots of the Daily comp (src/modes/full-day.js): five days in a row at Lookout for the most time in the air and the greatest height.
   They are pilots of the cross-country competitions (src/modes/rivals.js): the same skills, styles and good and bad days, flying copies of your glider through the air
   that you fly in. You see them launch off the ramp, circle in the thermals, soar the ridge and land. This file is their day: when they launch, what a
   landing costs them, and what they have flown so far.

   They live by your rules: an hour from a landing to being back on top, four for a broken tube, and a worse crash, an injury or coming down in the trees ends the day.

   Their clock follows the day's. While you fly it runs in real time (or at the sim speed you pick), on top it runs as fast as the day does. Over a
   gap (your hour from landing to launch, or the rest of a day you end early) catchUp() flies them on without drawing: the same flying, only quicker.

   To change: who flies in WHO, when they launch in soarable(), the size of the steps in STEP.
     tests/daily.cjs prints and checks what they get out of a day.
   Uses: util/util.js, sim/day.js; once the game runs: modes/rivals.js, sim/wind.js, sim/day-wind.js, world/engine-world.js, app/run-state.js.
   Used by: modes/full-day.js, app/main-loop.js, app/run-state.js. */
(function () {
  'use strict';
  const { clamp } = SW.util,
    day = SW.day,
    R = () => SW.rivals;
  const LAUNCH = day.LZ_ASL + 408, // m above sea level: launch at Lookout, 1,340 ft over the landing field
    WHO = ['MARA', 'LIA', 'NINA', 'PAULA', 'SUKI'], // every other one of the ten, best to newest: src/modes/rivals.js PILOTS
    STEP = { seen: 0.5, unseen: 1 }, // s: the longest step they are flown in, while you can see them and over a gap
    BUDGET = SW.PHONE ? 8 : 25, // ms of work at a time, so that the picture never stands still
    NEAR = 2300, // m from launch: thermals they count on when they decide to launch...
    WORTH = 1.7, // ...and how strong one has to be, m/s
    RAMP_GAP = 20, // s between two of them on the ramp
    GONE = 600, // s that a pilot stands on the landing field before the glider is packed up
    LAST = day.DUSK - 0.4, // no launch after this
    LAND_BY = day.SUNSET + 0.05; // and this late they go and land

  /* The day: { hour (their clock), ramp (hour the ramp is free again), pilots }. A pilot: { r (the one in rivals.js), form, bad, ridgeRun (how they fly today),
     ready (hour they are back on top), keen (how good it must look before they launch), out (their day is over), down (hour of the last landing),
     now (the flight under way: { at, top }, or null), flights: [{ at, air (s), top (m above sea level), how }] }. */
  let D = null;

  // Is it worth launching? By the ridge, the thermals round launch or the glass-off of the hour. keen 0..1: 0 goes for the first bubbles, 1 waits until it is good.
  const wind = {};
  let near = { at: -1, n: 0 }; // thermals worth a launch, counted once a minute
  function thermalsNear() {
    if (Math.abs(D.hour - near.at) > 1 / 60) {
      const { start } = SW.engine.world;
      near = {
        at: D.hour,
        n: SW.engine.world.rivalThermals(SW.wind.t).filter(t => !t.ymin && t.w > WORTH && Math.hypot(t.x - start.x, t.z - start.z) < NEAR)
          .length
      };
    }
    return near.n;
  }
  function soarable(keen) {
    const { speed, from } = SW.dayWind.atLaunch(wind);
    if (Math.abs(from) > 70 && speed > 0.7) return false; // (from behind)
    return speed > (8 + 2 * keen) * MPH || day.now.glass > 0.4 + 0.4 * keen || (day.now.glass < 0.1 && thermalsNear() >= 2 + 4 * keen);
  }

  // On top with a mended glider, not on the ramp yet.
  function onTop(p) {
    R().readyUp(p.r);
    p.now = null;
    p.r.home = true;
  }
  function takeOff(p) {
    R().readyUp(p.r);
    Object.assign(p.r, { home: false, net: 0 });
    p.now = { at: D.hour, top: 0 };
    D.ramp = D.hour + RAMP_GAP / 3600;
  }
  function flightOver(p) {
    const { r, now } = p,
      tube = r.tier === 1 && !r.injured && !r.woods;
    p.flights.push({
      at: now.at,
      air: Math.round((D.hour - now.at) * 3600),
      top: Math.round(now.top),
      how: r.woods ? 'IN THE TREES' : r.injured ? 'INJURED' : tube ? 'BROKE A TUBE' : 'LANDED'
    });
    p.now = null;
    p.down = D.hour;
    p.out = r.woods || r.injured || r.tier >= 2;
    p.ready = D.hour + (tube ? SW.fullDay.REPAIR_H : SW.fullDay.BACK_UP_H);
  }
  /* Fly everybody on by dt s of the day. draw: s since they were last drawn, 0 when nobody looks. */
  function step(dt, draw) {
    const rivals = R(),
      busy = atSetup || state === 'setup' ? false : state === 'ready' || state === 'launch'; // you stand on the ramp: they go off its end past you
    D.hour += dt / 3600;
    rivals.free.down = D.hour > LAND_BY;
    for (const p of D.pilots) {
      const { r } = p;
      if (!p.now) {
        if (!p.out && D.hour >= p.ready && D.hour < LAST && D.hour >= D.ramp && soarable(p.keen)) takeOff(p);
        else {
          if (!r.home && D.hour - p.down > GONE / 3600) onTop(p);
          if (!r.home && draw) rivals.freeStep(r, 0, draw); // (standing where they came down)
          r.mesh.visible = !r.home;
          continue;
        }
      }
      r.mesh.visible = true;
      if (!draw && r.mode !== 'land' && r.launchT <= 0 && r.launched && r.pos.y > LAUNCH + 150) {
        // high up and nobody looks: every other step, twice as long
        p.late = (p.late || 0) + dt;
        if (p.late < 2 * STEP.unseen) continue;
      }
      const long = dt + (p.late && p.late > dt ? p.late - dt : 0);
      p.late = 0;
      const ramp = rivals.onRamp(r);
      rivals.freeStep(r, long, draw, ramp && (busy || !draw));
      if (ramp) p.now.at = D.hour; // (time in the air counts from the end of the ramp)
      p.now.top = Math.max(p.now.top, r.pos.y);
      if (rivals.isDown(r)) flightOver(p);
    }
  }

  /* Fly them on to an hour without drawing; after the last launch only until everybody is down. The day's clock, and with it the weather, goes along
     and is put back; so is the wind's clock, which moves the thermals. ms: stop after that much work. Returns true when they are there. */
  const allDown = () => D.hour > LAST && D.pilots.every(p => !p.now);
  const there = hour => !D || D.hour >= hour - 1e-6 || allDown();
  let gapT = 0; // s the wind's clock has gone ahead of yours over this gap
  function catchUp(hour, ms = Infinity) {
    if (there(hour)) return true;
    const w = SW.wind,
      keep = { hour: day.hour, t: w.t, seen: R().inFly },
      until = performance.now() + ms;
    R().inFly = true;
    w.t += gapT;
    for (let n = 0; !there(hour) && (n % 10 || performance.now() < until); n++) {
      if (n % 30 === 0) day.start(D.hour);
      if (D.pilots.every(p => !p.now && (p.out || p.ready > D.hour + 1 / 60))) {
        D.hour = Math.min(hour, D.hour + 1 / 60); // (nobody up and nobody ready: a minute at once)
        day.start(D.hour);
        continue;
      }
      w.t += STEP.unseen;
      gapT += STEP.unseen;
      step(clamp((hour - D.hour) * 3600, 0.01, STEP.unseen), 0);
    }
    R().inFly = keep.seen;
    w.t = keep.t;
    day.start(keep.hour);
    if (!there(hour)) return false;
    gapT = 0;
    return true;
  }
  /* The same a slice at a time behind the results screen. done() runs when they are there, tell(hour) on the way; a new catchUpSoon, a new day or leaving it drops this one. */
  let soon = 0;
  function catchUpSoon(hour, done, tell) {
    const mine = ++soon,
      day0 = D;
    const slice = () => {
      if (mine !== soon || D !== day0) return;
      if (catchUp(hour, BUDGET)) {
        soon++;
        done();
      } else {
        if (tell) tell(D.hour);
        setTimeout(slice, 0);
      }
    };
    setTimeout(slice, 0);
  }

  // What is kept with the day (src/modes/full-day.js): everything but the pilots' meshes and the fine points of a climb under way.
  const snapshot = () =>
    D && {
      hour: D.hour,
      pilots: D.pilots.map(({ r, now, ...p }) => ({
        ...p,
        name: r.name,
        now: now && { ...now, x: Math.round(r.pos.x), y: Math.round(r.pos.y), z: Math.round(r.pos.z), yaw: r.yaw, ramp: R().onRamp(r) }
      }))
    };

  /* The pilots of a day, new (kept: nothing) or as they were kept, flown on to `hour`. Call it after resetRun() and with the day's clock and wind set. */
  function begin(kept, hour) {
    const rivals = R(),
      { start } = SW.engine.world;
    rivals.free = { home: { x: start.x, y: LAUNCH, z: start.z - 350 }, down: false };
    const all = rivals.list.filter(r => WHO.includes(r.name));
    for (const r of rivals.list) if (!WHO.includes(r.name)) Object.assign(r, { mode: 'out', dnf: true });
    const saved = name => (kept ? kept.pilots.find(p => p.name === name) : null);
    D = {
      hour: kept ? kept.hour : day.DAWN,
      ramp: 0,
      pilots: all.map(r => {
        const { name, ...was } = saved(r.name) || {};
        const p = {
          form: r.form,
          bad: r.bad,
          ridgeRun: r.ridgeRun,
          ready: day.DAWN,
          keen: clamp(1.1 - r.skill + 0.5 * (Math.random() - 0.5), 0, 1),
          out: false,
          down: 0,
          now: null,
          flights: [],
          ...was,
          r
        };
        rivals.setForm(r, p);
        rivals.readyUp(r);
        r.home = !p.now;
        if (p.now && !p.now.ramp) {
          r.pos.set(p.now.x, p.now.y, p.now.z);
          Object.assign(r, { mode: 'glide', placed: true, launched: true, launchT: 0, lt: 100, yaw: p.now.yaw, y0: LAUNCH });
        }
        return p;
      })
    };
    catchUp(hour);
  }

  // Once a picture, while a day of the comp is on: they fly as far as the day's clock has come.
  function frame(dt) {
    if (!D) return;
    const hidden = ['menu', 'loading', 'analysis'].includes(state),
      paused = state === 'paused' || hidden,
      still = ['landed', 'crashed', 'ended', 'replay'].includes(state); // (your flight is over: catchUpSoon flies them on)
    const go = paused || still ? 0 : Math.max(0, (day.hour - D.hour) * 3600);
    R().fast = go > dt * 1.5 + 0.01;
    const steps = Math.ceil(go / (go > 5 ? STEP.unseen : STEP.seen)),
      until = performance.now() + BUDGET / 2; // (while the day is rushed on a slow phone they fall behind a little, and catch up after)
    for (let i = 1; i <= steps; i++) {
      const last = i === steps || performance.now() > until;
      step(go / steps, last && !hidden ? Math.max(dt, 0.001) : 0);
      if (last) break;
    }
    if (hidden) for (const p of D.pilots) p.r.mesh.visible = false;
  }

  // How they stand now: [{ name, air (s), top (m above sea level, 0 before their first flight), n (flights), up (in the air now), how (the last one ended) }].
  const rows = () =>
    (D ? D.pilots : []).map(({ r, now, flights }) => {
      const last = flights[flights.length - 1];
      return {
        name: r.name,
        air: flights.reduce((s, f) => s + f.air, 0) + (now ? Math.round((D.hour - now.at) * 3600) : 0),
        top: Math.max(0, now ? now.top : 0, ...flights.map(f => f.top)),
        n: flights.length + (now ? 1 : 0),
        up: !!now,
        how: now || !last ? '' : last.how
      };
    });

  SW.dayRivals = {
    LAUNCH,
    WHO,
    on: () => !!D,
    begin,
    frame,
    rows,
    snapshot,
    catchUp,
    catchUpSoon,
    there,
    hour: () => (D ? D.hour : 0),
    pilots: () => (D ? D.pilots : []),
    // The day is left (resetRun, src/app/run-state.js): the pilots belong to the cross-country again.
    stop() {
      D = null;
      soon++;
      gapT = 0;
      const rivals = R();
      rivals.free = null;
      rivals.fast = false;
      for (const r of rivals.list) r.home = false;
    }
  };
})();
