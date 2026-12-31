/* The Wingman Weekend: three days in a row at Lookout against ten other pilots, a flight type of its own (docs/DAILY-FLYING.md). This file is what a
   flight there is worth, and the course of the day; the days themselves are src/modes/full-day.js and the other pilots src/modes/day-rivals.js.

   The rules:
     - Only the best flight of each day counts. It is worth up to 100 points, so a perfect weekend is 300.
     - Falcon: 1 point for every full minute in the air, up to 60 (AIR_MOST).
     - Sport 3: a sport class task, another one each day. Every turnpoint, and goal, is worth the same share of 60 points (TASK_MOST).
     - The landing, on either glider: 40 on the bullseye, less on each ring round it, 5 for a safe landing anywhere else (RINGS, SAFE).
       A crash gets nothing for the landing, and an injury nothing for the flight.
     - The Litespeed RX does not fly here (GLIDERS_IN).

   While a day of the weekend is on, enter() has put up the day's task and opened its start at once: here nobody races, so there is no climb window
   (SW.xc.START_T). leave() puts both back; resetRun (app/run-state.js) calls it.
   To change what things are worth, edit the numbers below; tests/wingman.cjs holds the owner's.
   Uses: util/util.js, modes/xc.js, modes/comp.js; once the game runs: config/gliders.js (GL), app/run-state.js (state, mode), sim/free-score.js (FF).
   Used by: modes/full-day.js, modes/day-rivals.js, app/run-state.js, sim/scoring.js, ui/hud.js, ui/menus.js, ui/scoreboard-ui.js, ui/setup-area.js. */
(function () {
  'use strict';
  const SITE = 'lookout',
    DAYS = 3,
    GLIDERS_IN = ['falcon', 'malibu', 'sport', 'gecko'],
    AIR_MOST = 60, // points, and minutes
    TASK_MOST = 60,
    SAFE = 5; // a safe landing off the rings
  /* The landing target's rings, from the middle out: [radius m, points, what it is called]. The radii are those of the rings painted on the landing
     field (targetRings in world/worlds/lookout.js): change both together. */
  const RINGS = [
    [1.76, 40, 'BULLSEYE'],
    [4.4, 30, '2ND RING'],
    [7.92, 20, '3RD RING'],
    [11.43, 10, 'OUTER RING']
  ];
  // The courses the days are drawn from: the seven that the 7-day sport competition flies here.
  const courses = () => SW.COMP_TASKS.t7[SITE].sport.filter(k => SW.worlds[SITE].xcTasks[k]);

  // A course for each day, no two the same.
  function drawTasks(random = Math.random) {
    const left = courses();
    return Array.from({ length: DAYS }, () => left.splice(Math.floor(random() * left.length), 1)[0]);
  }
  // What the menu and the set-up area call it: "south ridge", "south brow, valley south, launch, 10 km".
  function taskWords(key, site = SITE) {
    const t = SW.worlds[site].xcTasks[key];
    return t ? { name: t.name.replace(/^(Lookout|Henson.s) (sport class: )?/, ''), sub: t.sub, stops: t.tps.length + 1 } : null;
  }

  /* What a flight is worth. f: { task (flown for the turnpoints, not for time), air (s in the air), made (turnpoints and goal reached), stops (how many
     there are), spot (m from the bullseye), safe (landed, nothing broken), hurt,
     ended (in the air, from the pause menu) }.
     Returns { fly, land, pts, what, where }: the points for the flying, for the landing and together, and both in words. */
  function points(f) {
    const ring = f.safe && f.spot !== null ? RINGS.find(([r]) => f.spot <= r) : null,
      minutes = Math.floor(f.air / 60 + 1e-6);
    const fly = f.hurt ? 0 : f.task ? Math.round((TASK_MOST * f.made) / f.stops) : Math.min(AIR_MOST, minutes),
      land = f.hurt || !f.safe ? 0 : ring ? ring[1] : SAFE;
    return {
      fly,
      land,
      pts: fly + land,
      what: f.task ? (f.made >= f.stops ? 'whole task' : `${f.made} of ${f.stops}`) : `${minutes} min`,
      where: f.hurt ? 'INJURED' : f.ended ? 'NOT LANDED' : !f.safe ? 'CRASHED' : ring ? ring[2] : 'SAFE'
    };
  }
  // The better of two results { pts, land, air }: more points, then the better landing, then the longer time in the air. For sort(): best first.
  const better = (a, b) => b.pts - a.pts || b.land - a.land || b.air - a.air;

  /* ---------- While one is flown ---------- */
  let on = null; // { task: the course's key, or null on the Falcon, solo: no weekend, only the course }
  const stops = () => SW.xc.points.length;
  // solo: only the course, flown for a task of career mode: none of the weekend's points (src/ui/career-ui.js)
  function enter(key, solo) {
    leave(); // (the glider can change between flights in career mode: put the last course away first)
    on = { task: likeOf(GL.key) === 'falcon' && !solo ? null : key, solo: !!solo };
    if (!on.task) return;
    SW.xc.select(key);
    SW.xc.showOnly(key);
    SW.xc.START_T = 0;
    SW.xc.reset();
  }
  const CLIMB_WINDOW = SW.xc.START_T;
  function leave() {
    if (!on) return;
    if (on.task) {
      SW.xc.START_T = CLIMB_WINDOW;
      SW.xc.select('xc');
      SW.xc.showOnly(mode);
      pip.hidden = true; // (the turnpoint pointer, ui/hud.js)
    }
    on = null;
  }
  // Your flight: as it stands while you are up, or as it ended.
  const yours = () =>
    points({
      task: on.task,
      air: S.airT > 0 ? FF.air : 0,
      made: SW.xc.next + (SW.xc.reachedGoal ? 1 : 0),
      stops: stops(),
      spot: FF.spotD,
      safe: state === 'landed',
      hurt: !!S.injured,
      ended: state === 'ended'
    });
  // The same as rows for the results screen: [[what, points, how much]].
  function parts() {
    const p = yours();
    return [
      on.task ? ['Turnpoints and goal', p.fly, p.what] : ['Time in the air', p.fly, `${p.what}, ${AIR_MOST} count`],
      ['Landing', p.land, FF.spotD === null || !p.land ? p.where : `${p.where}, ${lenF(FF.spotD).toFixed(1)} ${lenU()} out`]
    ];
  }

  SW.wingman = {
    DAYS,
    GLIDERS: GLIDERS_IN,
    RINGS,
    SAFE,
    AIR_MOST,
    courses,
    drawTasks,
    taskWords,
    points,
    better,
    enter,
    leave,
    on: () => !!on && !on.solo,
    solo: () => (on && on.solo ? on.task : null), // the course flown alone
    task: () => !!(on && on.task), // a day of the weekend with turnpoints to fly
    yours,
    parts,
    // What the turnpoint just reached is worth, for its message.
    turnpoint: () => TASK_MOST / stops()
  };
})();
