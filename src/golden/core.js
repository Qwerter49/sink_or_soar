/* Golden Hour: the mode's switchboard. Golden Hour is an arcade game of its own inside the simulator: you start in the air late in the
   afternoon and fly the whole mountain to the far end before the sun sets (docs/GOLDEN-HOUR.md is the design and the guide to its files).
   This file holds what every other file of the mode shares and nothing that draws or flies:
     SW.golden.cfg      every number of the game's balance, in one place
     SW.golden.run      the run being flown (daylight left, distance, light collected, flow, boosts...)
     SW.golden.save     what is kept between visits (bests, the gliders you have opened), under the saved key `golden`
     SW.golden.on/emit  the mode's events: the rules announce what happened, and the picture, the sound and the screens answer
   Classic script; everything is inside one function, and only SW.golden is added to the page.
   Uses: util/util.js (SW), app/shared.js (store). Used by: every file in src/golden/, app/main-loop.js (the hooks), ui/menus.js.
   Load order: first of the src/golden/ files, after app/shared.js.

   The phases (SW.golden.phase):
     'off'     the classic game is in charge; nothing of the mode runs
     'title'   the mode's home screen
     'run'     flying
     'ending'  the last seconds after a run is decided (the summit's turn, the last glide after sunset, a crash)
     'result'  the result screen
   SW.golden.active is true in every phase but 'off'.

   The events (name: what it carries). Listeners must not throw; one that does is reported once and the rest still run.
     phase       { from, to }
     runStart    { course, glider }
     runEnd      { reason: 'summit' | 'sunset' | 'landed' | 'crashed', result }   (result: see rules.js finish())
     step        h                 once a step of the flight, s of game time (rules and lift)
     frame       { dt, gdt, t }    once a picture: dt real s, gdt game s, t s since the page opened (everything that is drawn)
     light       { item, chain, value }      a light was collected; chain = how many in a row without a miss
     ring        { item, chain, last }       flown through a ring; last = it closed its chain
     ringMiss    { item }
     burst       { item }                    thrown up by an updraft burst
     thermalIn   { thermal }   thermalTop { thermal }   thermalOut { thermal }
     camp        { camp, index, bonus }      crossed a camp line; bonus = s of daylight given
     boost       { left }      boostEnd {}
     skim        { kind: 'cliff' | 'trees' | 'ground', secs, points }   one finished stretch of flying close
     trick       { name, points }
     secondWind  { left, cost }   (the gust: thrown back up beside the rim)
     scrape      { x, y, z, cost }   (a graze of the ground or the trees: bumped clear, flying on)
     sunLow      { left }      (daylight is down to cfg.day.warn s)      sunset {}
     flowFull    {}
     unlock      { glider } | { course }
     toast       { text, kind }   a line for the HUD to show for a moment; kind: 'good' | 'bad' | 'info'
*/
'use strict';
(() => {
  /* ---------- The balance: every number of the game ----------
     Times are seconds of real time unless marked (game s). Distances are metres, speeds m/s. */
  const cfg = {
    day: {
      start: 80, // s of daylight a run starts with
      max: 150, // s: the most the sun can be held back to
      camp: 36, // s given at each camp, all of it with `need` of the stage's lights taken (a ring counts as three)...
      need: 0.6,
      least: 0.25, // ...and this share of it with none
      light: 0.4, // s for each light collected...
      low: 2, // ...times this while the sun is low (under `warn` s left): the way back from the brink
      ring: 2, // s for each ring flown through
      chain: 5, // s more for a whole chain of rings
      top: 8, // s for topping out a thermal under its cloud
      warn: 20, // s left: the low sun warning
      afterglow: 9, // s the last glide lasts after the sun is down, if you stay in the air
      hourFull: 18.5, // the hour of the day (6:30 PM) the sky shows with cfg.day.max s left...
      hourSet: 19.8, // ...and with none left: the sun on the horizon
      hourDusk: 20.05 // ...and at the end of the last glide: the sun just down, the sky still light (real dusk is too dark to fly in)
    },
    flow: {
      light: 0.035, // share of one boost for each light
      ring: 0.2,
      skim: 0.22, // per s of flying close
      trick: 0.5,
      top: 0.5, // topping out a thermal
      most: 3, // boosts that can be held
      start: 1 // what a run starts with: one boost, so that Space does something from the first second
    },
    boost: {
      secs: 2.4, // game s a boost lasts
      push: 15, // m/s2 along the path while it lasts
      top: 1.3, // x the glider's top speed that a boost may reach
      lift: 1.5 // m/s of rising air with it, so that a boost low down is not a trap
    },
    pick: { light: 22, high: 26, burst: 36 }, // m: how close counts. A light: this far to the side and (high) above or below, which is the harder to judge
    skim: { near: 16, least: 0.6 }, // m to the ground, a cliff or the trees that counts as close; s a stretch must last to score
    ridge: {
      lift: 2.5, // m/s in the best of the band along the rim
      out: [-70, 15, 110, 300], // m out from the rim: none, full, full, none
      up: [-280, -150, 50, 190] // m over the rim: none, full, full, none
    },
    thermal: { climb: 20, r: 125, core: 0.6, over: 230, ease: 60, ladder: 90 }, // m/s in the core; radius m; the flat middle's share; top, m over the rim; fade under the top; m the ladder of lights climbs
    burst: { v: 20, secs: 2 }, // m/s of lift for (game) s after flying through one
    sink: 1.1, // m/s of sinking air out over the valley, beyond the ridge band and outside thermals: the valley is not a place to cruise
    secondWind: 1, // rescues a run: about to hit the ground, a gust throws you back up beside the rim
    score: { m: 0.1, light: 10, ring: 50, camp: 500, summit: 3000, left: 25, skim: 40, trick: 150 }, // points: per metre, each light...
    pace: { fly: 1.75, slow: 1.4 }, // the game's speed in the air and in tricks (app/main-loop.js setPace)
    // The gliders fly faster here than they really do. top: m/s; trim: the share of it flown hands off; sink: x the real sink at the matching
    // speed; turn: x the real rate of turn; roll: x the real roll rate; bank: the most degrees of bank the bar gives.
    tune: {
      top: { falcon: 36, malibu: 36, sport: 42, gecko: 45, rx: 48, t3: 52, alpha: 32 },
      trim: 0.62,
      sink: 0.85,
      turn: 0.55,
      roll: 2.2,
      bank: 46
    },
    touch: {
      cost: 8,
      bump: 3,
      flow: 0.6,
      free: 25,
      up: 45,
      out: 80,
      safe: 2.5,
      safeBump: 2,
      more: 3,
      most: 17,
      again: 6,
      under: 60,
      low: 240,
      far: 900,
      clear: 14,
      most: 34,
      keep: 0.85
    }, // touching the mountain: s of daylight it costs; s of a run in which it is free; m the gust lifts you over the rim and out from it; s nothing can touch you after; m below the rim and m out from it where the gust comes without a touch
    // The helping hand for a bar that is let go (golden/assist.js). line, height: 0 .. 1, how much of it there is for turning back to the trail
    // and for holding its height. dead: the bar counts as let go under this; wait, ease: s before the hand comes in, and over which it does.
    // gain: rad of bank per rad the trail is off the nose; bank, bankLost: the most degrees of bank it uses, and when the trail is well off the
    // nose. pull: how far it holds the bar in; slope: more of that per m/m the trail is below. near, reach, lights: it looks at up to `lights`
    // lights from near to reach m ahead; out, up: where the trail is beside the rim when there are none. arrow: degrees off the nose from
    // which the HUD points the way. keyIn, keyInP, keyBack: how fast the keys move the bar over (roll, pitch) and back to the middle, per s; keyUp, keyDown: how far Up and Down move it.
    // stages: the share of the turn back to the trail that is left in each stage; free: degrees off the nose within which the trail needs no
    // turn back in each stage (the hand keeps the glider near the trail, it does not fly from light to light). over: m above the lights that
    // it flies (they are caught from above as well).
    assist: {
      line: 1,
      height: 1,
      dead: 0.06,
      keyIn: 3.2,
      keyInP: 2.5,
      keyBack: 8,
      keyUp: 0.28,
      keyDown: 0.8,
      stages: [1, 0.8, 0.65, 0.5, 0.4],
      free: [8, 16, 20, 24, 24],
      wait: 0.25,
      ease: 0.6,
      gain: 0.5,
      bank: 8,
      bankLost: 34,
      pull: 0.3,
      slope: 4.5,
      near: 140,
      reach: 420,
      lights: 4,
      out: 55,
      up: 25,
      over: 8,
      arrow: 42,
      idle: 3, // s without a touch of the controls after which the hand lets go of the turn and the height...
      idleEase: 2, // ...and s over which it does: nobody steering means nobody steering
      work: 1, // s of real steering that bring the hand back (a blind tap on a key now and then does not)
      workFall: 0.15 // s of that steering forgotten in each s with the bar let go
    },
    start: { v: 0.8 } // a run starts on the trail, 120 m before its first light, at this share of the top speed (a course may give out and up)
  };
  const baseCfg = JSON.parse(JSON.stringify(cfg));
  // Fly with a course's own numbers: `over` holds what differs from the balance above, section by section ({ day: { start: 100 }, sink: 0.5 }).
  function useCfg(over) {
    const merge = (to, base, mine) => {
      for (const k in base) {
        const b = base[k],
          m = mine ? mine[k] : undefined;
        if (b && typeof b === 'object' && !Array.isArray(b)) merge(to[k], b, m);
        else to[k] = m != null ? m : Array.isArray(b) ? b.slice() : b;
      }
    };
    merge(cfg, baseCfg, over || {});
  }

  /* ---------- The gliders, in the order they open ----------
     need: what opens it, read by unlocked() below and shown as `how`. stats: 1..5, for the bars on the screen only. */
  const gliders = [
    {
      key: 'falcon',
      name: 'Falcon 4',
      line: 'Easy, forgiving, turns on a dime.',
      stats: { speed: 2, glide: 2, agile: 5 },
      need: null,
      how: ''
    },
    {
      key: 'sport',
      name: 'Sport 3',
      line: 'Faster and it glides further.',
      stats: { speed: 3, glide: 3, agile: 4 },
      need: { camp: 1 },
      how: 'Reach Camp 1'
    },
    {
      key: 'gecko',
      name: 'Gecko',
      line: 'Quick, slippery, loves a dive.',
      stats: { speed: 4, glide: 4, agile: 3 },
      need: { camp: 3 },
      how: 'Reach Camp 3'
    },
    {
      key: 'rx',
      name: 'Litespeed RX',
      line: 'A racing wing. It loops.',
      stats: { speed: 5, glide: 5, agile: 3 },
      need: { summit: 1 },
      how: 'Reach the end of the mountain'
    },
    {
      key: 't3',
      name: 'T3',
      line: 'The fastest wing there is.',
      stats: { speed: 5, glide: 5, agile: 4 },
      need: { summit: 1, left: 25 },
      how: 'Finish with 25 s of daylight left'
    }
  ];
  /* The courses, in the order they are offered. Each is a definition as docs/GOLDEN-HOUR.md describes it; more are added by the files in
     src/golden/courses/ with SW.golden.addCourse. world: its key in SW.worlds. need: as for the gliders. */
  const courses = [
    {
      key: 'lookout',
      world: 'lookout',
      name: 'The Long Ridge',
      place: 'Lookout Mountain',
      line: 'Ten miles of cliffs, from the ramp to the Point.',
      need: null,
      how: '',
      from: 150,
      to: 16100,
      rimNear: -160,
      rimMin: 470,
      stages: ['Rising Fawn', 'The Long Wall', 'The Saddle', 'High Rim', 'Sunset Rock'],
      finishName: 'The Point'
    }
  ];
  function addCourse(def) {
    const at = courses.findIndex(c => c.key === def.key);
    if (at >= 0) courses[at] = def;
    else courses.push(def);
  }

  /* ---------- What is kept between visits ---------- */
  const KEY = 'golden';
  const freshSave = () => ({
    v: 1,
    runs: 0,
    glider: 'falcon',
    course: 'lookout',
    best: {}, // by course key: { s (m), camp, summit (times), left (s, the most at a finish), score, time (s, the fastest finish) }
    seen: {} // hints shown once
  });
  function loadSave() {
    try {
      const got = JSON.parse(store.get(KEY) || 'null');
      if (got && got.v === 1) return Object.assign(freshSave(), got);
    } catch (e) {
      /* a broken save: start again */
    }
    return freshSave();
  }
  const bestOf = key => GH.save.best[key] || { s: 0, camp: 0, summit: 0, left: 0, score: 0, time: 0 };
  // The three stars of a course, from the best run on it so far: half of its camps reached, its end reached, and its end reached with
  // STAR_LEFT s of daylight to spare. [{ name, got }]
  const STAR_LEFT = 20;
  function starsOf(key) {
    const def = courses.find(c => c.key === key) || courses[0],
      b = bestOf(def.key),
      half = Math.max(1, Math.ceil(((def.stages ? def.stages.length : 5) - 1) / 2));
    return [
      { name: 'Reach Camp ' + half, got: b.camp >= half || b.summit > 0 },
      { name: 'Reach ' + (def.finishName || 'the end'), got: b.summit > 0 },
      { name: 'Get there with ' + STAR_LEFT + ' s of daylight left', got: b.left >= STAR_LEFT }
    ];
  }
  // Is this glider or course open? need: { camp, summit, left }, counted on any course (the first course for a course).
  function unlocked(thing) {
    const need = thing.need;
    if (!need) return true;
    const all = Object.values(GH.save.best);
    const most = k => all.reduce((m, b) => Math.max(m, b[k] || 0), 0);
    return most('camp') >= (need.camp || 0) && most('summit') >= (need.summit || 0) && most('left') >= (need.left || 0);
  }

  /* ---------- The run ---------- */
  const freshRun = () => ({
    t: 0, // s of real time flown
    s: 0, // m along the course (the furthest reached)
    at: 0, // m along the course now
    off: 0, // m out from the rim now (+ = over the valley)
    high: 0, // m over the rim now
    gained: 0, // s of daylight won back
    warned: false, // the low sun warning was given
    daylight: cfg.day.start, // s left
    sunDown: 0, // s since the sun set (the last glide)
    light: 0,
    chain: 0, // lights in a row
    dive: 0, // the next of the course's dive lines to call
    chainT: 0, // s since the last light
    bestChain: 0,
    rings: 0,
    flow: cfg.flow.start, // 0 .. cfg.flow.most: whole numbers are boosts ready
    boostT: 0, // game s of boost left
    boosts: 0, // boosts spent
    score: 0,
    kickT: 0, // game s of an updraft burst left
    camp: 0, // camps reached
    thermal: null, // the thermal you are in
    tops: 0, // thermals topped out
    skimT: 0, // s of the stretch of close flying under way
    skimKind: '',
    skimAll: 0, // s flown close in all
    tricks: 0,
    points: 0, // style points so far (lights, rings, skims, tricks)
    secondWind: cfg.secondWind,
    touches: 0, // times the mountain was touched
    safeT: 0, // s that nothing can touch you (after a gust)
    hitT: 0, // s left of the slow moment after a crash
    stageGot: 0, // lights taken since the last camp, a ring as three: what the next camp's pay goes by
    bestS: 0, // m: how far the best run on this course came before this one (the mark to beat), and whether this run is past it
    beat: false,
    bestSaid: false, // the mark to beat was pointed out
    bumpT: -99, // the run's time at the last bump, and how many there were in a row
    bumps: 0,
    crashes: 0, // hits that cost daylight: each costs more than the last
    unlocks: [], // what the camps of this run have opened: [{ glider } | { course }]
    offT: 0, // s flown away from the course
    topSpeed: 0,
    over: false,
    reason: ''
  });

  const hooks = {};
  const told = new Set();
  const GH = (SW.golden = {
    active: false,
    phase: 'off',
    cfg,
    gliders,
    courses,
    addCourse,
    useCfg,
    def: null, // the definition of the course being flown
    arcade: false, // the gliders fly with the mode's tune (flight.js)
    run: freshRun(),
    result: null, // the last run's result (rules.js)
    course: null, // the course being flown (course.js)
    save: null,
    errors: [],
    freshRun,
    bestOf,
    starsOf,
    unlocked,
    glider: key => gliders.find(g => g.key === key) || gliders[0],
    courseInfo: key => courses.find(c => c.key === key) || courses[0],
    // Listen for an event.
    on(name, fn) {
      (hooks[name] || (hooks[name] = [])).push(fn);
    },
    // Tell every listener. A listener that throws is reported once and does not stop the others or the game.
    emit(name, data) {
      const list = hooks[name];
      if (!list) return;
      for (let i = 0; i < list.length; i++) {
        try {
          list[i](data);
        } catch (e) {
          GH.fail(name, e);
        }
      }
    },
    fail(where, e) {
      const what = where + ': ' + ((e && e.message) || e);
      if (told.has(what)) return;
      told.add(what);
      GH.errors.push(what);
      console.error('[golden] ' + what, e);
    },
    setPhase(to) {
      const from = GH.phase;
      if (from === to) return;
      GH.phase = to;
      GH.active = to !== 'off';
      document.body.classList.toggle('golden', GH.active);
      document.body.dataset.goldenPhase = to;
      GH.emit('phase', { from, to });
    },
    toast(text, kind, secs) {
      GH.emit('toast', { text, kind: kind || 'info', secs });
    },
    keep() {
      store.set(KEY, JSON.stringify(GH.save));
    }
  });
  GH.save = loadSave();
  if (!unlocked(GH.glider(GH.save.glider))) GH.save.glider = 'falcon';
  if (!unlocked(GH.courseInfo(GH.save.course))) GH.save.course = 'lookout';
})();
