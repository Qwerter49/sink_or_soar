/* The other pilots of a Full day. First the five of the Daily comp (src/modes/full-day.js): five days in a row at Lookout for the most time in the air and the greatest height.
   They are pilots of the cross-country competitions (src/modes/rivals.js): the same skills, styles and good and bad days, flying copies of your glider through the air
   that you fly in. You see them launch off the ramp, circle in the thermals, soar the ridge and land. This file is their day: when they launch, what a
   landing costs them, and what they have flown so far.

   They live by your rules: an hour from a landing to being back on top, four for a broken tube, and a worse crash, an injury or coming down in the trees ends the day.

   Their clock follows the day's. While you fly it runs in real time (or at the sim speed you pick), on top it runs as fast as the day does. Over a
   gap (your hour from landing to launch, or the rest of a day you end early) catchUp() flies them on without drawing: the same flying, only quicker.

   The Wingman Weekend (src/modes/wingman.js) has all ten of them, and they launch when you do: launch() sends everybody who is on top down the ramp
   behind you, 5 s apart (SW.rivals.lineUp). While you stand on the ramp they stand in line beside it. They are back on top for your next launch, unless
   they are still in the air, mend a tube (four hours, as you) or are out for the day. On the Falcon they fly for an hour and come down to the target;
   on the Sport 3 they fly the day's task. What each flight is worth is worked out as yours is.

   Career mode (src/modes/career.js company) has pilots of its own on its days of daily flying (CREW), each on a glider and with gear of their own (GEAR):
     learn    two beginners who glide down in the gentle air of the morning, and again in the evening. They are there from your first day of it
     midday   five good ones who try the midday air, one flight each, so that you see where it goes up. When one gets over the ridge, the others
              get in line at once
     aero     three who fly aerobatics (src/modes/aero-pilots.js) when the air of a morning or an evening is calm
   Somebody always flies just what you fly. In its Wingman Weekend everybody does (setForm in rivals.js). Beating the midday and the aerobatics pilots gives recognition (src/modes/full-day.js beaten).

   To change: who flies in WHO, when they launch in soarable(), the size of the steps in STEP.
     tests/daily.cjs and tests/wingman.cjs print and check what they get out of a day.
   Uses: util/util.js, sim/day.js, modes/wingman.js, modes/xc.js, modes/aero-pilots.js; once the game runs: modes/rivals.js, sim/wind.js, sim/day-wind.js, world/engine-world.js, app/run-state.js.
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
    RAMP_GAP = 40, // s between two of them on the ramp
    CHECKS = 180, // s that they stand in line at least: a hang check and a look at the air
    YOURS = 90, // s that they leave you the ramp when you stand on it. After that they go past you
    GIVE_UP = 0.3, // h: when the air won't be right for that long they take the glider out of the line again
    GONE = 600, // s that a pilot stands on the landing field before the glider is packed up
    ENOUGH = SW.wingman.AIR_MOST * 60, // s in the air after which a Falcon of the weekend comes down: more counts for nothing
    CLIMB = 180, // s off the ramp that they climb near launch before they set out, as in a cross-country's climb window
    NOBODY = 14, // the hour they launch on a day of the weekend that you end without flying, or the nearest to it with a wind to launch in
    LAST = day.DUSK - 0.4, // no launch after this
    LAND_BY = day.SUNSET + 0.05; // and this late they go and land

  /* Career mode's pilots. midday: the hours they try, one each; aero: how many wingovers and loops (on the Litespeed) each flies, in the morning and in the
     evening again. Hours are spread by up to `spread`. */
  const CREW = {
    midday: [
      ['OSKAR', 12.5],
      ['MARA', 13.5],
      ['LIA', 14],
      ['NINA', 14.5],
      ['PAULA', 15]
    ],
    until: 17, // midday: no try after this
    aero: [
      ['RAFE', 5, 1],
      ['THEO', 8, 1],
      ['JONAS', 12, 2]
    ],
    learn: [['SUKI'], ['BEN']],
    calm: 3, // mph at launch: calm enough for aerobatics...
    gentle: 6, // ...and for the beginners
    parts: { am: [7.4, 10], pm: [18, 19.8] }, // their first and last launch
    fog: { thick: 0.45, until: 8.9 }, // on a morning with that much fog (SW.day.foggy) or more, not before this hour: nobody would see them
    apart: 0.35, // h between two of them...
    after: 25, // ...or s, when you launch and they come along
    spread: 0.05,
    behind: 2, // mph from behind: nobody launches for the midday air
    again: 1 / 12, // h until they look at the wind again
    up: 30, // m over launch: that is over the ridge...
    upAfter: 60 // ...this many s off the ramp (the dive off it is none)
  };

  /* What career mode's pilots fly: [glider (its key in GLIDERS), efficiency (0 .. SW.career.EFF_FULL)]; none here: what you fly. PAULA and RAFE
     always do; BEN too while you are on a Falcon, or PAULA is not there yet. */
  const GEAR = {
    SUKI: ['falcon', 0], // the school's
    BEN: ['falcon', 3],
    LIA: ['rx', 8],
    MARA: ['rx', 13],
    NINA: ['sport', 8],
    OSKAR: ['sport', 13],
    THEO: ['sport', 11],
    JONAS: ['rx', 13]
  };
  function gearOf(name, crew) {
    const yours = SW.career.yourGear();
    if (!GEAR[name] || (name === 'BEN' && (likeOf(yours.key) === 'falcon' || !crew.midday))) return yours;
    const [key, eff] = GEAR[name];
    return { key, eff };
  }

  /* The day: { hour (their clock), ramp (hour the ramp is free again), week (it is one of the Wingman Weekend), task (...with turnpoints), crew (career mode's own), dt (s since the last picture, 0 while it stands still), pilots }. A pilot: { r (the one in rivals.js), form, bad, ridgeRun (how they fly today),
     ready (hour they are back on top), keen (how good it must look before they launch), out (their day is over), down (hour of the last landing),
     now (the flight under way: { at, top }, or null), flights: [{ at, air (s), top (m above sea level), how }] }.
     The weekend's flights under way also have { went (hour of your launch), q (place in line) }, its flown ones { pts, fly, land, what, where } (SW.wingman.points). */
  let D = null;
  // Where the launch you are at is, m above sea level: LAUNCH, or the world's own (Henson's Gap)
  const launchAlt = () => (SW.engine.world && SW.engine.world.launchAlt) || LAUNCH;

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
    if (!SW.dayWind.launchable()) return false; // (strong across)
    return speed > (8 + 2 * keen) * MPH || day.now.glass > 0.4 + 0.4 * keen || (day.now.glass < 0.1 && thermalsNear() >= 2 + 4 * keen);
  }

  // On top with a mended glider, not on the ramp yet.
  function onTop(p) {
    R().readyUp(p.r);
    p.now = null;
    p.r.home = true;
  }
  function takeOff(p) {
    Object.assign(p.r, { line: null, mode: 'wait', slot: -1e9 }); // (they walk from their place in line)
    p.joined = null;
    if (p.aero) p.fig = SW.aeroPilots.begin(p.aero[0], GLIDERS[p.r.gear.key].canLoop ? p.aero[1] : 0);
    Object.assign(p.r, { home: false, net: 0 });
    p.now = { at: D.hour, top: 0 };
    D.ramp = D.hour + RAMP_GAP / 3600;
  }
  /* ---------- The line for the ramp ----------
     Whoever wants to go and has their glider set up takes it from where it stands (modes/pilot-gliders.js) to the end of the line (modes/launch-line.js), and
     goes when the ramp is free and those in front are gone. While nobody looks they are simply in it. */
  function join(p) {
    const { r } = p,
      spot = R().inFly ? null : SW.pilotGliders.take(p),
      turn = 1 + Math.max(-1, ...D.pilots.map(o => (o.r.line == null ? -1 : o.r.line)));
    R().readyUp(r);
    if (spot) SW.launchLine.join(r, spot, turn);
    else SW.launchLine.place(r, inLine().length);
    Object.assign(r, { home: false, net: 0, line: turn, turn, slot: Infinity });
    p.joined = D.hour;
  }
  function leave(p) {
    p.r.line = p.joined = null;
    p.still = true; // (the glider stays set up)
    onTop(p);
  }
  const inLine = () => D.pilots.filter(p => p.r.line != null).sort((a, b) => a.r.line - b.r.line);
  // May they launch into this air at all? What makes them want to is soarable() or goes()
  function launchableAir() {
    const { speed, from } = SW.dayWind.atLaunch(wind);
    return !(Math.abs(from) > 70 && speed > 0.7) && SW.dayWind.launchable();
  }
  const busy = p => !R().inFly && SW.pilotGliders.busy(p); // still setting up
  let yours = 0; // the hour you stepped on the ramp, or 0
  function runLine() {
    if (state !== 'ready' || atSetup) yours = 0;
    else if (!yours || yours > D.hour) yours = D.hour;
    if (D.crew) lineForLift();
    for (const p of D.pilots)
      if (!p.now && !p.out && p.joined == null && !busy(p) && D.hour >= p.ready && D.hour < LAST && (D.crew ? goes(p) : soarable(p.keen)))
        join(p);
    for (const p of inLine()) {
      if (D.hour >= LAST || (D.crew ? p.ready > D.hour + GIVE_UP : D.hour > p.joined + GIVE_UP && !launchableAir())) {
        leave(p);
        continue;
      }
      const held = !R().inFly && yours && (D.hour - yours) * 3600 < YOURS;
      if (held || D.hour < D.ramp || D.hour < p.joined + (p.along ? 0 : CHECKS / 3600)) continue;
      if (!R().inFly && !SW.launchLine.first(p.r, R().list)) continue; // (nobody passes the ones in front)
      if (D.crew ? D.hour >= p.ready && goes(p) : launchableAir()) takeOff(p);
      else if (D.crew && inLine().length > 1) leave(p); // (the others may want to)
    }
  }

  /* ---------- Career mode's pilots ---------- */
  const NEVER = 99;
  // The next hour an aerobatics pilot or a beginner goes, after a flight or a part of the day that was too windy; the midday ones have one flight
  function nextTry(p) {
    if (p.role === 'midday' || p.part === 'pm') return NEVER;
    p.part = 'pm';
    return CREW.parts.pm[0] + p.spread;
  }
  // They are due: do they go in this air?
  function goes(p) {
    const { speed, from } = SW.dayWind.atLaunch(wind),
      noon = p.role === 'midday',
      last = noon ? CREW.until : CREW.parts[p.part][1];
    if (D.hour > last) p.ready = nextTry(p);
    else if (!noon && day.foggy >= CREW.fog.thick && D.hour < CREW.fog.until) p.ready = CREW.fog.until + p.spread / 2;
    else if (!SW.dayWind.launchable()) p.ready = D.hour + CREW.again;
    else if (p.aero ? speed <= CREW.calm * MPH : (Math.abs(from) < 90 || speed < CREW.behind * MPH) && (noon || speed <= CREW.gentle * MPH))
      return true;
    else p.ready = D.hour + CREW.again;
    return false;
  }
  // One of the five is over the ridge: whoever has not flown yet gets in line
  function lineForLift() {
    const five = D.pilots.filter(p => p.role === 'midday'),
      over = p => (p.now ? p.now.top : 0) > launchAlt() + CREW.up;
    if (five.some(p => p.now && !R().onRamp(p.r) && (D.hour - p.now.at) * 3600 > CREW.upAfter && over(p)))
      for (const p of five) if (!p.now && !p.flights.length && !p.out && p.ready < NEVER) p.ready = Math.min(p.ready, D.hour);
    if (D.hour >= 12)
      for (const p of five) if (!p.now && !p.out && p.joined == null && !busy(p) && p.ready <= D.hour && D.hour < LAST) join(p);
  }
  // You launch into calm air: those of the aerobatics crew and the beginners who have not flown in this part of the day come along
  function follow() {
    if (!D || !D.crew) return;
    let q = 0;
    for (const p of D.pilots) {
      if (p.role === 'midday' || p.now || p.out || p.ready === NEVER) continue;
      const [first, last] = CREW.parts[p.part];
      if (D.hour >= first - 0.7 && D.hour <= last) {
        p.ready = Math.min(p.ready, D.hour + (++q * CREW.after) / 3600);
        p.along = true; // (they stood right behind you)
      }
    }
  }
  const crewOf = r => {
    if (!D.crew) return {};
    const i = D.crew.midday ? CREW.midday.findIndex(([n]) => n === r.name) : -1,
      l = CREW.learn.findIndex(([n]) => n === r.name),
      a = CREW.aero.findIndex(([n]) => n === r.name),
      by = CREW.spread * (Math.random() * 2 - 1);
    if (l >= 0)
      return {
        role: 'learn',
        aero: null,
        part: 'am',
        spread: (l + 0.5) * CREW.apart + by,
        ready: CREW.parts.am[0] + (l + 0.5) * CREW.apart + by
      };
    return i >= 0
      ? { role: 'midday', aero: null, ready: CREW.midday[i][1] + by, beat: {} }
      : {
          role: 'aero',
          aero: CREW.aero[a].slice(1),
          part: 'am',
          spread: a * CREW.apart + by,
          ready: CREW.parts.am[0] + a * CREW.apart + by,
          beat: {}
        };
  };

  // The weekend: you go, and everybody who is on top goes after you. hour: when, if not now.
  const onTopToo = p => !p.now && !p.out && D.hour >= p.ready;
  function launch(hour = D.hour) {
    D.hour = hour;
    D.pilots.filter(onTopToo).forEach((p, q) => {
      R().readyUp(p.r);
      R().lineUp(p.r, q);
      Object.assign(p.r, { home: false, net: 0, line: null });
      p.now = { at: hour, top: 0, went: hour, q };
    });
  }
  // While you stand on the ramp they stand in line for it; back at the set-up area they are out of sight again.
  function lineUp() {
    let q = 0;
    for (const p of D.pilots) {
      const { r } = p;
      if (state === 'ready' && onTopToo(p)) {
        if (r.line !== q) {
          R().readyUp(r);
          R().lineUp(r, q);
          Object.assign(r, { home: false, line: q });
        }
        q++;
      } else if (r.line != null) {
        r.line = null;
        onTop(p);
      }
    }
  }
  function flightOver(p) {
    const { r, now } = p,
      tube = r.tier === 1 && !r.injured && !r.woods;
    if (D.week) return weekFlightOver(p);
    p.flights.push({
      at: now.at,
      air: Math.round((D.hour - now.at) * 3600),
      top: Math.round(now.top),
      how: r.woods ? 'IN THE TREES' : r.injured ? 'INJURED' : tube ? 'BROKE A TUBE' : 'LANDED',
      ...(p.aero ? { part: p.part, tricks: p.fig.pts } : {})
    });
    p.now = null;
    p.along = false;
    p.down = D.hour;
    p.out = r.woods || r.injured || r.tier >= 2;
    p.ready = D.crew ? nextTry(p) : D.hour + (tube ? SW.fullDay.REPAIR_H : SW.fullDay.BACK_UP_H);
  }
  function weekFlightOver(p) {
    const { r, now } = p,
      { lz } = SW.engine.world,
      air = (D.hour - now.at) * 3600,
      stops = SW.xc.points.length;
    const won = SW.wingman.points({
      task: D.task,
      air,
      made: Math.min(r.next, stops),
      stops,
      spot: Math.hypot(r.pos.x - lz.x, r.pos.z - lz.z),
      safe: !r.injured && !r.woods && !r.tier && r.landKind !== 'whack',
      hurt: r.injured
    });
    const how = r.woods ? 'IN THE TREES' : r.injured ? 'INJURED' : r.tier ? 'BROKE A TUBE' : won.where;
    p.flights.push({ at: now.at, air: Math.round(air), top: Math.round(now.top), how, ...won, where: how });
    p.now = null;
    p.down = D.hour;
    p.out = r.woods || r.injured || r.tier >= 2;
    p.ready = D.hour + (r.tier === 1 ? SW.fullDay.REPAIR_H : 0);
  }
  /* Fly everybody on by dt s of the day. draw: s since they were last drawn, 0 when nobody looks. */
  function step(dt, draw) {
    const rivals = R(),
      busy = atSetup || state === 'setup' ? false : state === 'ready' || state === 'launch'; // you stand on the ramp: they go off its end past you
    D.hour += dt / 3600;
    const { started } = SW.xc;
    if (rivals.free) rivals.free.down = D.hour > LAND_BY;
    if (!D.week) runLine();
    for (const p of D.pilots) {
      const { r } = p;
      if (!p.now) {
        const waits = r.line != null;
        if (!r.home && !waits && D.hour - p.down > GONE / 3600) onTop(p);
        if (!r.home && (draw || waits) && !rivals.inFly) rivals.freeStep(r, waits ? dt : 0, draw, false, waits ? -Infinity : 0); // (in line, or where they came down)
        r.mesh.visible = !r.home;
        continue;
      }
      r.mesh.visible = true;
      if (!draw && r.mode !== 'land' && r.launchT <= 0 && r.launched && r.pos.y > launchAlt() + 150) {
        // high up and nobody looks: every other step, twice as long
        p.late = (p.late || 0) + dt;
        if (p.late < 2 * STEP.unseen) continue;
      }
      const long = dt + (p.late && p.late > dt ? p.late - dt : 0);
      p.late = 0;
      const ramp = rivals.onRamp(r);
      if (D.week) {
        r.goLand = D.hour > LAND_BY || (!D.task && !ramp && (D.hour - p.now.at) * 3600 > ENOUGH);
        const setOut = !ramp && (D.hour - p.now.at) * 3600 > CLIMB;
        rivals.topUp = !setOut;
        SW.xc.started = D.task && setOut; // (each has a start of their own, whatever you are doing)
        rivals.freeStep(r, long, draw, false, (D.hour - p.now.went) * 3600);
      } else {
        const aloft = p.fig && r.launched && r.launchT <= 0;
        if (!aloft || !SW.aeroPilots.step(r, p.fig, long, draw)) {
          if (aloft) r.goLand = true; // (their figures are flown)
          rivals.freeStep(r, long, draw, ramp && (busy || !draw));
        }
      }
      if (ramp) p.now.at = D.hour; // (time in the air counts from the end of the ramp)
      p.now.top = Math.max(p.now.top, r.pos.y);
      if (rivals.isDown(r)) flightOver(p);
    }
    SW.xc.started = started;
    rivals.topUp = false;
  }

  /* Fly them on to an hour without drawing; after the last launch only until everybody is down. The day's clock, and with it the weather, goes along
     and is put back; so is the wind's clock, which moves the thermals. ms: stop after that much work. Returns true when they are there. */
  const nobodyUp = () => D.pilots.every(p => !p.now),
    allDown = () => D.hour > LAST && nobodyUp();
  const there = hour => !D || D.hour >= hour - 1e-6 || allDown();
  let gapT = 0; // s the wind's clock has gone ahead of yours over this gap
  function catchUp(hour, ms = Infinity) {
    if (D && D.week && nobodyUp()) D.hour = Math.max(D.hour, Math.min(hour, 24)); // (they wait for you)
    if (there(hour)) return true;
    const w = SW.wind,
      keep = { hour: day.hour, t: w.t, seen: R().inFly },
      until = performance.now() + ms;
    R().inFly = true;
    w.t += gapT;
    const settled = () => there(hour) || (D.week && nobodyUp());
    for (let n = 0; !settled() && (n % 10 || performance.now() < until); n++) {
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
    if (!D.week)
      inLine().forEach(({ r }, q) => {
        SW.launchLine.place(r, q); // (where they have got to)
        Object.assign(r, { turn: r.line, slot: Infinity });
      });
    w.t = keep.t;
    day.start(keep.hour);
    if (!settled()) return false;
    if (D.week && nobodyUp()) D.hour = Math.max(D.hour, Math.min(hour, 24));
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
  // A copy, and begin() works on a copy of it: what they do from here on does not change what was kept.
  const copy = kept => JSON.parse(JSON.stringify(kept));
  const snapshot = () =>
    D &&
    copy({
      hour: D.hour,
      pilots: D.pilots.map(({ r, now, ...p }) => ({
        ...p,
        name: r.name,
        now: now && {
          ...now,
          x: Math.round(r.pos.x),
          y: Math.round(r.pos.y),
          z: Math.round(r.pos.z),
          yaw: r.yaw,
          ramp: R().onRamp(r),
          next: r.next,
          goal: r.goalTime
        }
      }))
    });

  /* The pilots of a day, new (kept: nothing) or as they were kept, flown on to `hour`. Call it after resetRun() and with the day's clock and wind set. */
  function begin(kept, hour) {
    const rivals = R(),
      { start } = SW.engine.world,
      week = SW.wingman.on(),
      task = week && SW.wingman.task(),
      crew = SW.career.company(),
      names = crew ? [...CREW.learn, ...(crew.midday ? CREW.midday : []), ...(crew.aero ? CREW.aero : [])].map(c => c[0]) : WHO,
      flies = r => week || names.includes(r.name);
    rivals.free = task ? null : { home: { x: start.x, y: launchAlt(), z: start.z - 350 }, down: false };
    rivals.spot = week;
    const all = rivals.list.filter(flies);
    for (const r of rivals.list) if (!flies(r)) Object.assign(r, { mode: 'out', dnf: true });
    for (const r of rivals.list) r.gear = crew && flies(r) ? gearOf(r.name, crew) : null;
    rivals.styleModels(); // (each looks like the glider it is)
    const own = kept && copy(kept),
      saved = name => (own ? own.pilots.find(p => p.name === name) : null);
    D = {
      hour: kept ? kept.hour : day.DAWN,
      ramp: 0,
      week,
      task,
      crew
    };
    Object.assign(D, {
      pilots: all.map(r => {
        const mine = crewOf(r),
          { name, ...before } = saved(r.name) || {},
          was = before.role === mine.role ? before : {}; // (kept by an older build, with another part to play)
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
          ...mine,
          ...was,
          r
        };
        rivals.setForm(r, p);
        rivals.readyUp(r);
        r.home = !p.now;
        r.line = p.joined = null; // (whoever stood in line gets in line again)
        p.rig = null;
        if (week && p.now && p.now.ramp) rivals.lineUp(r, p.now.q);
        if (p.now && !p.now.ramp) {
          r.pos.set(p.now.x, p.now.y, p.now.z);
          Object.assign(r, { mode: 'glide', placed: true, launched: true, launchT: 0, lt: 100, yaw: p.now.yaw, y0: launchAlt() });
          if (task) Object.assign(r, { next: p.now.next || 0, goalTime: p.now.goal || 0, mode: p.now.goal ? 'land' : 'glide' });
        }
        return p;
      })
    });
    catchUp(hour);
  }

  // Once a picture, while a day of the comp is on: they fly as far as the day's clock has come.
  function frame(dt) {
    if (!D) return;
    const hidden = ['menu', 'loading', 'analysis'].includes(state),
      paused = state === 'paused' || hidden,
      still = ['landed', 'crashed', 'ended', 'replay'].includes(state); // (your flight is over: catchUpSoon flies them on)
    if (D.week && !paused && !still) lineUp();
    const late = D.week && day.over && ['launch', 'flying', 'finished'].includes(state); // (the day's clock has stopped, and you are still up: so are they)
    const go = paused || still ? 0 : late ? dt : Math.max(0, (day.hour - D.hour) * 3600);
    R().fast = go > dt * 1.5 + 0.01;
    const steps = D.week && go && nobodyUp() ? 1 : Math.ceil(go / (go > 5 ? STEP.unseen : STEP.seen)), // (nobody up: only the clock moves)
      until = performance.now() + BUDGET / 2; // (while the day is rushed on a slow phone they fall behind a little, and catch up after)
    for (let i = 1; i <= steps; i++) {
      const last = i === steps || performance.now() > until;
      step(go / steps, last && !hidden ? Math.max(dt, 0.001) : 0);
      if (last) break;
    }
    if (hidden) {
      for (const p of D.pilots) p.r.mesh.visible = false;
      SW.pilotGliders.clear();
    } else {
      D.dt = go ? dt : 0;
      SW.pilotGliders.frame(D.pilots, D);
    }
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
        how: now || !last ? '' : last.how,
        ...(D.week ? { best: flights.length ? [...flights].sort(SW.wingman.better)[0] : null } : {})
      };
    });

  /* The day's pilots and what each is up to, for the set-up area (ui/setup-pilots.js). here: standing on top. ready: the hour they go next, NEVER
     or more: not again today. */
  const plans = () =>
    D
      ? D.pilots.map(({ r, now, ready, out, flights, role }) => ({
          name: r.name,
          here: !now && r.home && r.line == null,
          ready: ready < NEVER ? ready : null,
          out,
          flights,
          role,
          glider: r.gear ? r.gear.key : GL.key
        }))
      : [];

  SW.dayRivals = {
    plans,
    get LAUNCH() {
      return launchAlt();
    },
    WHO,
    NOBODY,
    on: () => !!D,
    begin,
    launch,
    follow,
    flown: () => !!D && D.pilots.some(p => p.now || p.flights.length), // has any of them been up today?
    CREW,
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
      SW.pilotGliders.clear();
      D = null;
      soon++;
      gapT = 0;
      const rivals = R();
      rivals.free = null;
      rivals.spot = false;
      rivals.fast = false;
      for (const r of rivals.list) Object.assign(r, { home: false, line: null, gear: null });
    }
  };
})();
