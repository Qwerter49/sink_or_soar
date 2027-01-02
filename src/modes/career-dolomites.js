/* Career mode's trip to the Dolomites (docs/DOLOMITES.md, "In career mode"): when the invitation comes, what the ticket costs, its two launches, and the tasks there.
   It works like the trips to Rio, Moab and Valle de Bravo and answers the same questions, so that career.js asks the one you are on. Like the Swiss trip it has a launch to
   pick in the morning: Col Rodella first, Duca d'Aosta over Cortina later. No hang gliding competition was found in these mountains, so there is none here either: the
   trip ends with the Fassa tour, the long round that pilots fly there.
   The rules only: career.js keeps the save, src/ui/career-dolomites-ui.js has the pages, src/scenes/alps-arrival.js the flight in.

   Its part of the save is s.dolomites, see fresh(). Its tasks are in s.done like all others, with keys that begin with 'dolo.'; the places found are in
   s.sights, with keys that begin with 'do_' (src/world/worlds/dolomites-career.js). A key is saved: do not change it.

   To change it: the numbers in RULE, the first flights in GUIDE, the tasks in TASKS and COURSE.
   Behind SW_FEATURES.dolomites, as the map is (docs/DEV-ONLY.md).
   Uses: util/util.js, modes/career-tasks.js, modes/career-alps.js, modes/career-rio.js (the flights of an older save), config/gliders.js (likeOf); once the game runs:
     sim/flight-state.js (S), world/engine-world.js (E), world/worlds/dolomites.js.
   Used by: modes/career.js, modes/career-tasks.js (step, reset, sum), ui/career-dolomites-ui.js, ui/talk-words.js, sim/free-score.js. Test: tests/career-dolomites.cjs. */
(function () {
  'use strict';
  const FT = 0.3048,
    MIN = 60,
    MILE = 1609.3,
    Alps = SW.careerAlps,
    { task } = SW.careerTasks;

  const RULE = {
      price: 300, // $: there and back
      after: 30, // flights on anything above the Falcon and the Malibu
      soon: 5, // ...and the goal line counts the last of them
      east: 5 // tasks done that open Duca d'Aosta; the flight across to Cortina opens it at once
    },
    MAIN = 'rodella',
    EAST = 'cortina',
    FIELD = 300; // m from the middle of a landing field that count as in it
  const SITES = {
    [MAIN]: {
      name: 'Col Rodella',
      about: 'A steep meadow under the towers of the Sassolungo, 3,200 ft over Campitello'
    },
    [EAST]: {
      name: 'Duca d’Aosta',
      about: 'Under the red walls of the Tofane, over Cortina. It faces east: best around noon'
    }
  };

  const fresh = () => ({
    big: 0, // flights on a glider above the Falcon and the Malibu
    there: 0, // 1: you are in the Dolomites
    trips: 0,
    arrived: 0, // the trip whose flight in you have seen
    site: MAIN,
    siteDay: 0, // the day you last picked the launch on
    flights: 0, // flown there
    guided: {} // site -> 1: Nives's points there are flown, down to a field
  });
  const feat = () => !!(window.SW_FEATURES || {}).dolomites,
    isSite = key => key in SITES,
    // (a career from before the trip was there did not count: modes/career-rio.js before)
    of = s => s.dolomites || (s.dolomites = { ...fresh(), big: SW.careerRio.before(s) }),
    there = s => feat() && !!of(s).there;
  // A mountain flight on this glider (its key in GLIDERS) is about to be added to s.flights
  function count(s, glider) {
    const d = of(s);
    if (!['falcon', 'alpha'].includes(likeOf(glider))) d.big++;
  }

  /* ---------- The ticket ---------- */
  const togo = s => Math.max(0, RULE.after - of(s).big);
  const invited = s => feat() && (!togo(s) || of(s).trips > 0 || !!s.seen.dolomites);
  const noTicket = s => Alps.noTicket(s, RULE.price);
  // Off to Italy, or home (modes/career.js travel)
  function travel(s, out) {
    const d = of(s);
    if (out) {
      if (!invited(s) || d.there || noTicket(s)) return false;
      s.money -= RULE.price;
      d.trips++;
      d.site = MAIN;
      d.siteDay = s.day + 1;
      Alps.pack(s);
    } else {
      if (!d.there) return false;
      s.site = 'lookout';
      s.siteDay = s.day + 1;
    }
    d.there = out ? 1 : 0;
    return true;
  }

  /* ---------- The two launches ---------- */
  const ACROSS = `dolo.course.${MAIN}.xco`; // the flight across to Cortina
  // Tasks left until a launch opens
  const left = (s, site) => (site === MAIN || s.done[ACROSS] ? 0 : Math.max(0, RULE.east - tasksDone(s))),
    open = (s, site) => isSite(site) && !left(s, site),
    choice = s => open(s, EAST); // is there a launch to pick in the morning?
  // What a launch still waits for, in words; '' when it is open
  function needs(s, site) {
    const n = left(s, site);
    return n ? `Opens after ${n} more task${n === 1 ? '' : 's'} here, or once you fly across to Cortina` : '';
  }
  function siteOf(s) {
    const d = of(s);
    return d.arrived >= d.trips && open(s, d.site) ? d.site : MAIN; // (the flight in ends at Col Rodella)
  }

  /* ---------- Your first flight off each ---------- */
  // The points of Nives's chalk talks (ui/chalk-talk.js), as GUIDE in modes/career-alps.js
  const GUIDE = {
    [MAIN]: [
      { name: 'THE SHOE BOX', kind: 'climb', x: -430, z: 232, r: 350, up: 150, say: 'The house thermal, right in front of the launch. Circle there and climb' },
      { name: 'WEST FLANK', kind: 'pass', x: -1150, z: 500, r: 400, say: 'Turn right, along the sunny side of Col Rodella' },
      { name: 'CAMPITELLO', kind: 'land', say: 'Land at Campitello, by the river, into the wind that blows up the valley' }
    ],
    [EAST]: [
      { name: 'THE MEADOW', kind: 'climb', x: 25600, z: -4460, r: 350, up: 150, say: 'Straight out over the sunny slope. Climb before you go: it is a long way down' },
      { name: 'CAMPO DI SOTTO', kind: 'land', say: 'Past the town to Campo di Sotto, on the valley floor. Land into the south wind' }
    ]
  }; // prettier-ignore
  const guide = (s, site) => (there(s) && GUIDE[site] && !of(s).guided[site] ? GUIDE[site] : null);
  // A flight over there is behind you (modes/career.js). f: the flight as careerTasks.sum gives it
  function flew(s, site, f) {
    const d = of(s);
    d.flights++;
    if (f.landed && f.dolomites && f.dolomites.field) d.guided = { ...d.guided, [site]: 1 };
  }

  /* ---------- Tasks ---------- */
  // Where to fly: x, z, and the height (m above the sea) that a pass has to be over
  const OVER = {
      fingers: { x: -1470, z: -1910, y: 2650 }, // the Cinque Dita
      sasso: { x: -1610, z: -3190, y: 3181 }, // the Sassolungo's summit
      pordoi: { x: 3970, z: -480, y: 2950 }, // the Sass Pordoi
      marmolada: { x: 7320, z: 6840, y: 3100 },
      torri: { x: 22700, z: -1460, y: 2361 }, // the Cinque Torri
      pelmo: { x: 29110, z: 8400, y: 2300 }
    },
    A = {}; // how near this flight came to each, m
  function reset() {
    for (const k in OVER) A[k] = Infinity;
  }
  reset();
  function step() {
    if (!isSite(E.world.key)) return;
    for (const k in OVER) if (S.pos.y > OVER[k].y) A[k] = Math.min(A[k], Math.hypot(S.pos.x - OVER[k].x, S.pos.z - OVER[k].z));
  }
  // The landing field you stand in: 'campitello', 'sotto', or ''
  function fieldAt(x, z) {
    const { landable, lzAt } = SW.worlds[MAIN],
      near = lzAt(x, z);
    return Math.hypot(x - near.x, z - near.z) < FIELD && landable(x, z) ? (near.name === 'CAMPITELLO' ? 'campitello' : 'sotto') : '';
  }
  // For careerTasks.sum: what the flight did here, or null anywhere else
  const flown = () =>
    typeof E !== 'undefined' && E.world && isSite(E.world.key) ? { ...A, site: E.world.key, field: fieldAt(S.pos.x, S.pos.z) } : null;

  const down = f => f.landed,
    home = f => f.landed && !!f.dolomites.field,
    off = v => (v < 1e6 ? `${(v / MILE).toFixed(1)} mi off at the nearest` : ''),
    inFeet = (v, most) => `${SW.util.clamp(Math.floor(v / FT / 10) * 10, 0, most)} of ${most} ft`;
  // after: the task that opens it. at: only from this launch
  const dolo = (key, name, rec, pay, text, test, more) =>
    task(`dolo.${key}`, name, rec, pay, text, f => !!f.dolomites && test(f), { dolomites: true, ...more });
  const TASKS = [
    dolo('first', 'Over the Val di Fassa', 15, 20, 'Fly off Col Rodella and land on your feet in a landing field.', f => home(f) && f.feet),
    dolo(
      'over1000',
      'The shoe box',
      20,
      30,
      'The house thermal’s nickname. Climb 1,000 ft over launch and land safely.',
      f => down(f) && f.over >= 1000 * FT,
      { upTo: f => inFeet(f.over, 1000) }
    ),
    dolo(
      'spot',
      'On the rings',
      15,
      25,
      'Land on your feet within 75 ft of a target.',
      f => f.feet && f.spot !== null && f.spot <= 75 * FT
    ),
    dolo(
      'fingers',
      'The Five Fingers',
      20,
      30,
      'Fly up to the Cinque Dita, the towers behind Col Rodella, over 8,700 ft and within a third of a mile. Land safely.',
      f => down(f) && f.dolomites.fingers < MILE / 3,
      { upTo: f => off(f.dolomites.fingers) }
    ),
    dolo(
      'evening',
      'The mountains glow',
      20,
      30,
      'People here call it enrosadira: at sunset the walls turn pink. Launch after 5:30 PM, stay up 10 minutes and land in a field.',
      f => home(f) && f.hour !== null && f.hour >= 17.5 && f.air >= 10 * MIN,
      { after: 'first', upTo: f => `${Math.floor(Math.min(f.air / MIN, 10))} of 10 min` }
    ),
    dolo('high', 'Eleven thousand feet', 25, 40, 'Climb to 11,000 ft above sea level and land safely.', f => down(f) && f.top >= 11000 * FT, {
      after: 'over1000',
      upTo: f => inFeet(f.top, 11000)
    }),
    dolo(
      'sasso',
      'Over the long stone',
      30,
      45,
      'Fly over the summit of the Sassolungo, 10,440 ft, and land safely.',
      f => down(f) && f.dolomites.sasso < 400,
      { after: 'fingers', upTo: f => off(f.dolomites.sasso) }
    ),
    dolo(
      'pordoi',
      'Across the pass',
      30,
      45,
      'Cross the Sella Pass to the big walls and fly over the Sass Pordoi, 9,680 ft. Land safely.',
      f => down(f) && f.dolomites.pordoi < 500,
      { after: 'over1000', upTo: f => off(f.dolomites.pordoi) }
    ),
    dolo(
      'marmolada',
      'The Queen of the Dolomites',
      45,
      70,
      'Reach the Marmolada, the highest of them all: within half a mile of its summit, over 10,200 ft. Land safely.',
      f => down(f) && f.dolomites.marmolada < MILE / 2,
      { after: 'high', upTo: f => off(f.dolomites.marmolada) }
    ),
    dolo(
      'torri',
      'The Five Towers',
      25,
      40,
      'From Duca d’Aosta, fly over the Cinque Torri and land safely.',
      f => down(f) && f.dolomites.site === EAST && f.dolomites.torri < 500,
      { at: EAST, upTo: f => off(f.dolomites.torri) }
    ),
    dolo(
      'pelmo',
      'The Lord’s armchair',
      45,
      70,
      'That is what people here call Monte Pelmo. From Duca d’Aosta, fly within a mile of it and land safely.',
      f => down(f) && f.dolomites.site === EAST && f.dolomites.pelmo < MILE,
      { at: EAST, after: 'torri', upTo: f => off(f.dolomites.pelmo) }
    )
  ]; // prettier-ignore
  /* The map's courses (world.xcTasks, worlds/dolomites-tasks.js). [launch, mode key, rec and pay, its name and its line: the map is not loaded at home]. after: what opens it,
     a task or the course of this launch with that mode key. All but the first want a glider above the Falcon and the Malibu. */
  const COURSE = [
    [MAIN, 'xc', 30, 'Over to Belvedere', 'Belvedere, and back to goal at Campitello, 4 miles.', 'dolo.first'],
    [MAIN, 'xs2', 60, 'Round the Sella side', 'The Sassolungo, the Piz Boè, and goal at Campitello, 11 miles.', `dolo.course.${MAIN}.xc`],
    [MAIN, 'xco', 100, 'Across to Cortina', 'The Piz Boè, the Falzarego Pass, the Cinque Torri, and goal at Cortina, 19 miles.', `dolo.course.${MAIN}.xs2`],
    [MAIN, 'xcp', 120, 'The Fassa tour', 'Right round the valley: Sassolungo, Vajolet towers, Marmolada, Piz Boè, and goal at Campitello, 30 miles.', `dolo.course.${MAIN}.xs2`],
    [EAST, 'xc', 50, 'Tofana and the towers', 'The Tofana’s south wall, the Cinque Torri, and goal at Campo di Sotto, 7 miles.', ''],
    [EAST, 'xco', 100, 'Civetta and back', 'The Cinque Torri, the Civetta, and goal at Campo di Sotto, 22 miles.', `dolo.course.${EAST}.xc`]
  ]; // prettier-ignore
  const COURSES = COURSE.map(([site, k, worth, name, text, after]) =>
    dolo(
      `course.${site}.${k}`,
      `Course: ${name}`,
      worth,
      worth,
      `${text} Land safely.`,
      f => down(f) && f.dolomites.site === site && f.course === k && f.goal,
      { course: k, open: SW.OPEN.includes(k), site, after }
    )
  );
  const TOUR = `dolo.course.${MAIN}.xcp`; // the big one
  // Why a course is not open yet, '' when it is
  function closed(s, t) {
    if (!(t.site === MAIN && t.course === 'xc') && !Alps.bigWing(s.fly)) return 'Needs a Sport 3 or better.';
    return !t.after || s.done[t.after]
      ? ''
      : `Opens after ${all()
          .find(q => q.key === t.after)
          .name.replace('Course: ', '')}.`;
  }
  const all = () => [...TASKS, ...COURSES],
    undone = s => all().filter(t => !s.done[t.key]),
    tasksDone = s => all().length - undone(s).length;
  // Every task that can be done today, from the launch you are at
  const todo = s => {
    const site = siteOf(s);
    return undone(s).filter(t =>
      t.course ? t.site === site && !closed(s, t) : (!t.at || t.at === site) && (!t.after || s.done[`dolo.${t.after}`])
    );
  };
  // The courses of this launch that are not open yet, for the TASKS page: [{ task, why }]
  const shut = s => {
    const site = siteOf(s);
    return undone(s)
      .filter(t => t.course && t.site === site)
      .map(t => ({ task: t, why: closed(s, t) }))
      .filter(q => q.why);
  };

  // The next thing to go for over there, in a few words
  function goal(s) {
    if (!s.done['dolo.first']) return 'land on your feet at Campitello';
    const n = left(s, EAST);
    if (n) return `${n} more task${n === 1 ? '' : 's'} here to open the launch over Cortina`;
    if (!s.done[TOUR]) return 'fly the Fassa tour from Col Rodella, right round the valley';
    const more = undone(s).length;
    return more ? `${more} more task${more === 1 ? '' : 's'} in the Dolomites` : 'fly as you like: the way home is under SITE';
  }
  // Before the trip: how far the invitation is once it is near, or '' (as in modes/career-rio.js)
  function goalHome(s) {
    const n = togo(s);
    if (!feat() || of(s).trips || invited(s) || n > RULE.soon) return '';
    return `${n} more flight${n === 1 ? '' : 's'} on a Sport 3 or better to an invitation to the Dolomites`;
  }

  SW.careerDolomites = {
    RULE,
    SITES,
    EAST,
    TOUR,
    GUIDE,
    TASKS,
    COURSES,
    fresh,
    feat,
    isSite,
    of,
    there,
    count,
    togo,
    invited,
    noTicket,
    travel,
    siteOf,
    open,
    needs,
    choice,
    guide,
    flew,
    fieldAt,
    reset,
    step,
    flown,
    todo,
    shut,
    all,
    tasksDone,
    goal,
    goalHome,
    // No competition here
    cupOn: () => false,
    cupOffer: () => null
  };
})();
