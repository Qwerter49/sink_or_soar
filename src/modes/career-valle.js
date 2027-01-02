/* Career mode's trip to Valle de Bravo in Mexico (docs/VALLE.md, "In career mode"): when the invitation comes, what the ticket costs, the tasks there, and the El Peñón Classic
   Race, three days of cross-country with the tasks of the real race of 2024. It works like the trips to Rio and Moab and answers the same questions, so that career.js asks the one
   you are on; its race is flown by the rules of the Jungfrau Cup (modes/career-alps.js). It is the last of the trips.
   The rules only: career.js keeps the save, src/ui/career-valle-ui.js has the pages, src/scenes/alps-arrival.js the flight in.

   Its part of the save is s.valle, see fresh(). Its tasks are in s.done like all others, with keys that begin with 'valle.'; the places found are in
   s.sights, with keys that begin with 'va_' (src/world/worlds/valle-career.js). A key is saved: do not change it.

   To change it: the numbers in RULE and CUP, the first flight in GUIDE, the tasks in TASKS and COURSES, the other pilots in PILOTS, the race's days in drawn().
   Behind SW_FEATURES.valle, as the map is (docs/DEV-ONLY.md).
   Uses: util/util.js, modes/career-tasks.js, modes/career-alps.js, modes/career-rio.js (the flights of an older save), config/gliders.js (likeOf); once the game runs:
     sim/flight-state.js (S), world/engine-world.js (E), world/worlds/valle.js.
   Used by: modes/career.js, modes/career-tasks.js (step, reset, sum), modes/cup-pilots.js, ui/career-valle-ui.js, ui/talk-words.js, sim/free-score.js. Test: tests/career-valle.cjs. */
(function () {
  'use strict';
  const FT = 0.3048,
    MIN = 60,
    MILE = 1609.3,
    { makeRand } = SW.util,
    Alps = SW.careerAlps,
    { task } = SW.careerTasks;

  const RULE = {
      price: 250, // $: there and back
      after: 20, // flights on anything above the Falcon and the Malibu
      soon: 5, // ...and the goal line counts the last of them
      race: 5 // tasks done that open the race, one of them a course
    },
    SITE = 'penon',
    FIELD = { piano: 300, lake: 120 }; // m from the middle of a landing field that count as in it
  const SITES = {
    [SITE]: {
      name: 'El Peñón',
      about: 'A wide slope of green turf on the edge of the high plateau, 1,870 ft over the big field at the Piano'
    }
  };
  const CUP = {
      name: 'El Peñón Classic Race',
      inIt: 'In the race', // (for its page of results)
      words: 'raceOver', // ...and who speaks after it (ui/talk-words.js)
      days: 3,
      entry: 100,
      prize: [1200, 600, 300],
      rec: [250, 150, 100], // XC recognition for the first three, and `rest` for everybody else
      rest: 40,
      hours: Object.freeze({ from: 12, to: 16 }), // a race day is the best soaring hours alone: your clock starts at `from`, no launch after `to`
      again: 7 // days from the end of one to the next
    },
    // The others: [name, how good: 0..1]. All made up; Lupe, Greg, Bia and Cody are the ones you know
    PILOTS = [
      ['Lupe', 0.9],
      ['Nacho', 0.86],
      ['Ximena', 0.8],
      ['Greg', 0.76],
      ['Rafa', 0.72],
      ['Cody', 0.68],
      ['Bia', 0.62],
      ['Marisol', 0.54],
      ['Beto', 0.47],
      ['Chucho', 0.38]
    ];

  const fresh = () => ({
    big: 0, // flights on a glider above the Falcon and the Malibu
    there: 0, // 1: you are in Valle de Bravo
    trips: 0,
    arrived: 0, // the trip whose flight in you have seen
    flights: 0, // flown there
    guided: 0, // 1: Lupe's points are flown, down to a field
    cup: null, // the race under way: see enter()
    cupEnd: 0, // the career day the last one ended on
    cups: 0, // flown to the end
    best: 0 // your best place, 0: none
  });
  const feat = () => !!(window.SW_FEATURES || {}).valle,
    isSite = key => key === SITE,
    // (a career from before the trip was there did not count: modes/career-rio.js before)
    of = s => s.valle || (s.valle = { ...fresh(), big: SW.careerRio.before(s) }),
    there = s => feat() && !!of(s).there;
  // A mountain flight on this glider (its key in GLIDERS) is about to be added to s.flights
  function count(s, glider) {
    const v = of(s);
    if (!['falcon', 'alpha'].includes(likeOf(glider))) v.big++;
  }

  /* ---------- The ticket ---------- */
  const togo = s => Math.max(0, RULE.after - of(s).big);
  const invited = s => feat() && (!togo(s) || of(s).trips > 0 || !!s.seen.valle);
  const noTicket = s => Alps.noTicket(s, RULE.price);
  // Off to Mexico, or home (modes/career.js travel). Nobody leaves in the middle of the race
  function travel(s, out) {
    const v = of(s);
    if (out) {
      if (!invited(s) || v.there || noTicket(s)) return false;
      s.money -= RULE.price;
      v.trips++;
      Alps.pack(s);
    } else {
      if (!v.there || v.cup) return false;
      s.site = 'lookout';
      s.siteDay = s.day + 1;
    }
    v.there = out ? 1 : 0;
    return true;
  }

  /* ---------- Your first flight there ---------- */
  // The points of Lupe's chalk talk (ui/chalk-talk.js), as GUIDE in modes/career-alps.js
  const GUIDE = [
    { name: 'HOUSE THERMAL', kind: 'climb', x: -161, z: 408, r: 400, up: 150, say: 'Straight out over the bowl. Circle there and climb' },
    { name: 'THE ROCK', kind: 'pass', x: -2050, z: 520, r: 500, say: 'Along the edge to the rock, on your right. Stay out in front of it' },
    { name: 'THE PIANO', kind: 'land', say: 'Land at the Piano, the big straw-colored field below, into the south-west wind' }
  ];
  const guide = (s, site) => (there(s) && isSite(site) && !of(s).guided && !cupOn(s) ? GUIDE : null);
  // A flight over there is behind you (modes/career.js). f: the flight as careerTasks.sum gives it
  function flew(s, site, f) {
    of(s).flights++;
    if (f.landed && f.valle && f.valle.field) of(s).guided = 1;
  }

  /* ---------- Tasks ---------- */
  // Where to fly over: x, z, and the height (m above the sea) that a pass has to be over
  const OVER = {
      rock: { x: -2434, z: 90, y: 2445 }, // El Peñón itself
      kings: { x: -11275, z: -1730, y: 2115 }, // Los Tres Reyes
      gordo: { x: -5726, z: -6668, y: 2620 }, // Cerro Gordo
      town: { x: -4150, z: -14600, y: 0 }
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
  // The landing field you stand in: 'piano', 'lake', or ''
  function fieldAt(x, z) {
    const { landable, lzAt } = SW.worlds[SITE],
      near = lzAt(x, z),
      key = near === SW.valle.LAKE ? 'lake' : 'piano';
    return Math.hypot(x - near.x, z - near.z) < FIELD[key] && landable(x, z) ? key : '';
  }
  // For careerTasks.sum: what the flight did here, or null anywhere else
  const flown = () => (typeof E !== 'undefined' && E.world && isSite(E.world.key) ? { ...A, field: fieldAt(S.pos.x, S.pos.z) } : null);

  const down = f => f.landed,
    home = f => f.landed && !!f.valle.field,
    off = v => (v < 1e6 ? `${(v / MILE).toFixed(1)} mi off at the nearest` : ''),
    inFeet = (v, most) => `${SW.util.clamp(Math.floor(v / FT / 10) * 10, 0, most)} of ${most} ft`;
  // after: the task that opens it
  const valle = (key, name, rec, pay, text, test, more) =>
    task(`valle.${key}`, name, rec, pay, text, f => !!f.valle && test(f), { valle: true, ...more });
  const TASKS = [
    valle('first', 'Tacos at the Piano', 15, 20, 'Fly off El Peñón and land on your feet at the Piano.', f => home(f) && f.feet),
    valle('over1000', 'The house thermal', 20, 30, 'Climb 1,000 ft over launch and land safely.', f => down(f) && f.over >= 1000 * FT, {
      upTo: f => inFeet(f.over, 1000)
    }),
    valle(
      'spot',
      'On the rings',
      15,
      25,
      'Land on your feet within 75 ft of a target.',
      f => f.feet && f.spot !== null && f.spot <= 75 * FT
    ),
    valle(
      'rock',
      'Over the Devil’s Rock',
      20,
      30,
      'Fly over the top of El Peñón, the rock beside the launch, and land safely.',
      f => down(f) && f.valle.rock < 300,
      { upTo: f => off(f.valle.rock) }
    ),
    valle(
      'evening',
      'The glass-off',
      20,
      30,
      'On a warm day, launch after 5:30 PM, stay up 20 minutes in the smooth evening air and land in a field.',
      f => home(f) && f.hour !== null && f.hour >= 17.5 && f.air >= 20 * MIN,
      { after: 'first', upTo: f => `${Math.floor(Math.min(f.air / MIN, 20))} of 20 min` }
    ),
    valle('high', 'Up to the clouds', 25, 40, 'Climb to 11,000 ft above sea level and land safely.', f => down(f) && f.top >= 11000 * FT, {
      after: 'over1000',
      upTo: f => inFeet(f.top, 11000)
    }),
    valle(
      'kings',
      'The Three Kings',
      30,
      45,
      'Follow the edge 7 miles west, over the hills of Los Tres Reyes, and land safely.',
      f => down(f) && f.valle.kings < 700,
      { after: 'rock', upTo: f => off(f.valle.kings) }
    ),
    valle(
      'gordo',
      'The round volcano',
      30,
      45,
      'Turn north over the pine woods, fly over the top of Cerro Gordo and land safely.',
      f => down(f) && f.valle.gordo < 500,
      { after: 'high', upTo: f => off(f.valle.gordo) }
    ),
    valle(
      'lake',
      'Down to the lake',
      45,
      70,
      'Fly the 9 miles north and land in the small field on the shore of the lake. Come in low over the bay.',
      f => down(f) && f.valle.field === 'lake',
      { after: 'high', upTo: f => off(f.valle.town) }
    )
  ];
  /* The map's courses (world.xcTasks, worlds/valle-tasks.js). [mode key, rec and pay, its name and its line: the map is not loaded at home]. The first is open to any glider; the
     others want one above the Falcon and the Malibu, a goal on the one before, and the open class's a goal on a sport one longer than the first. */
  const COURSE = {
    xc: ['Down to the Piano', 30, 'The rock, and goal at the Piano, 2.5 miles.'],
    xs2: ['To the lake', 60, 'Over the woods to goal at the lake, 9 miles.'],
    xs3: ['Round the mesa', 60, 'Maguey, the Espinazo, and goal at the Piano, 12 miles.'],
    xs4: ['Classic task 6, sport', 80, 'A task of the race of 2024, 30 miles, goal at the Piano.'],
    xs5: ['Classic task 1, sport', 90, 'A task of the race of 2024, 35 miles, goal at the lake.'],
    xco: ['Classic task 6', 90, 'A task of the race of 2024, 36 miles, goal at the Piano.'],
    xcp: ['Classic task 3', 100, 'A task of the race of 2024, 40 miles, goal at the lake.'],
    xcs: ['Classic task 2', 110, 'A task of the race of 2024, 43 miles, goal at the Piano.'],
    xcr: ['Classic task 4', 110, 'A task of the race of 2024, 47 miles, goal at the lake.'],
    xct: ['Classic task 1', 120, 'A task of the race of 2024, 52 miles, goal at the lake.']
  };
  const isOpen = k => SW.OPEN.includes(k),
    COURSES = Object.entries(COURSE).map(([k, [name, worth, text]]) =>
      valle(`course.${k}`, `Course: ${name}`, worth, worth, `${text} Land safely.`, f => down(f) && f.course === k && f.goal, {
        course: k,
        open: isOpen(k),
        site: SITE
      })
    ),
    made = (s, ...keys) => keys.some(k => s.done[`valle.course.${k}`]);
  // Why a course is not open yet, '' when it is
  function closed(s, { course: k }) {
    if (k === 'xc') return s.done['valle.first'] ? '' : `Opens after ${TASKS[0].name}.`;
    if (!Alps.bigWing(s.fly)) return 'Needs a Sport 3 or better.';
    if (k === 'xs2' || k === 'xs3') return made(s, 'xc') ? '' : `Opens after ${COURSE.xc[0]}.`;
    return made(s, 'xs2', 'xs3', 'xs4', 'xs5') ? '' : `Opens after ${COURSE.xs2[0]} or ${COURSE.xs3[0]}.`;
  }
  const all = () => [...TASKS, ...COURSES],
    left = s => all().filter(t => !s.done[t.key]),
    tasksDone = s => all().length - left(s).length;
  // Every task that can be done today; on a day of the race only its course
  const todo = s => (cupOn(s) ? [cupTask(s)] : left(s).filter(t => (t.course ? !closed(s, t) : !t.after || s.done[`valle.${t.after}`])));
  // The courses that are not open yet, for the TASKS page: [{ task, why }]
  const shut = s =>
    cupOn(s)
      ? []
      : left(s)
          .filter(t => t.course)
          .map(t => ({ task: t, why: closed(s, t) }))
          .filter(q => q.why);

  /* ---------- The El Peñón Classic Race ---------- */
  const coursesDone = s => COURSES.filter(t => s.done[t.key]).length,
    cupOpen = s => tasksDone(s) >= RULE.race && coursesDone(s) > 0,
    cupIn = s => (of(s).cupEnd ? Math.max(0, of(s).cupEnd + CUP.again - s.day) : 0), // days until the next one
    cupOn = s => there(s) && !!of(s).cup && !of(s).cup.over;
  // For EVENTS: { why (you can't enter), sub }, or null before it is open
  function cupOffer(s) {
    if (!there(s) || of(s).cup || !cupOpen(s)) return null;
    return {
      name: `${CUP.name}, ${Alps.classOf(s)} class`,
      price: CUP.entry,
      sub: `Three days, a task a day, noon to 4 PM. $${fmtN(CUP.prize[0])}, $${CUP.prize[1]} and $${CUP.prize[2]} for the first three`,
      why: Alps.entryWhy(s, CUP.entry, cupIn(s))
    };
  }
  // The courses of its three days, each longer than the one before
  function drawn(cls, rand) {
    const one = (...keys) => keys[Math.floor(rand() * keys.length)];
    return cls === 'open' ? ['xco', 'xcp', one('xcs', 'xcr', 'xct')] : [one('xs2', 'xs3'), 'xs4', 'xs5'];
  }
  // It begins the next morning (career.js ends the day)
  function enter(s, seed = 1 + Math.floor(Math.random() * 1e9)) {
    const offer = cupOffer(s);
    if (!offer || offer.why) return false;
    const cls = Alps.classOf(s),
      rand = makeRand(seed);
    for (let i = 0; i < 3; i++) rand(); // (the first numbers of neighbouring seeds run alike)
    s.money -= CUP.entry;
    // (as the Jungfrau Cup's in modes/career-alps.js, with pilots of its own)
    of(s).cup = {
      cls,
      seed,
      field: PILOTS,
      tasks: drawn(cls, rand).map(k => [SITE, k]),
      best: null,
      days: [],
      unread: false,
      over: ''
    };
    return true;
  }
  const courseOn = (cup, day) => COURSES.find(t => t.course === cup.tasks[Math.min(day, CUP.days - 1)][1]);
  function cupTask(s) {
    const { cup } = of(s);
    return {
      ...courseOn(cup, cup.days.length),
      key: 'valle.cup',
      name: `${CUP.name}, day ${cup.days.length + 1}`,
      rec: 0,
      pay: 0,
      cup: true,
      test: () => false // (it is scored, not done)
    };
  }
  const closeDay = (s, earn = (q, pay) => (q.money += pay)) => {
    if (cupOn(s)) Alps.closeRace(s, of(s), CUP, earn);
  };

  // The next thing to go for over there, in a few words
  function goal(s) {
    const { cup, best } = of(s);
    if (cup && !cup.over) return `win the race, day ${cup.days.length + 1} of ${CUP.days}`;
    if (!s.done['valle.first']) return 'land on your feet at the Piano';
    const n = RULE.race - tasksDone(s);
    if (n > 0) return `${n} more task${n === 1 ? '' : 's'} here to enter the ${CUP.name}`;
    if (!cupOpen(s)) return `fly a course to goal to enter the ${CUP.name}`;
    const wait = cupIn(s);
    if (wait) return `the next ${CUP.name} in ${wait} day${wait === 1 ? '' : 's'}`;
    return best === 1 ? `win the ${CUP.name} again` : `win the ${CUP.name}: enter under EVENTS`;
  }
  // Before the trip: how far the invitation is once it is near, or '' (as in modes/career-rio.js)
  function goalHome(s) {
    const n = togo(s);
    if (!feat() || of(s).trips || invited(s) || n > RULE.soon) return '';
    return `${n} more flight${n === 1 ? '' : 's'} on a Sport 3 or better to an invitation to Valle de Bravo`;
  }

  SW.careerValle = {
    RULE,
    SITES,
    CUP,
    PILOTS,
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
    siteOf: () => SITE,
    choice: () => false, // (one launch: nothing to pick in the morning)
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
    cupOpen,
    cupOn,
    cupOffer,
    enter,
    others: Alps.others,
    cupFlight: (s, f) => Alps.raceFlight(of(s).cup, CUP.name, f),
    closeDay,
    read: s => Alps.readRace(of(s)),
    tomorrow: cup => courseOn(cup, cup.days.length).name.replace('Course: ', '')
  };
})();
