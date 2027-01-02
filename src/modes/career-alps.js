/* Career mode's trip to the Swiss Alps (docs/ALPS-TRIP.md): when the invitation comes, what the ticket costs, which launches are open, the tasks
   there, and the Jungfrau Cup, a competition of three days. The rules only: career.js keeps the save and asks this file, src/ui/career-alps-ui.js
   puts it on the screen, src/scenes/alps-arrival.js is the flight in, src/ui/alps-guide.js shows the points of your first flight off each launch.

   All of it takes the career's save `s`. Its part of the save is s.alps, see fresh(). Alpine tasks are in s.done like all others, with keys
   that begin with 'alp.'; the places found are in s.sights, with keys that begin with 'ju_' (src/world/worlds/jungfrau-career.js).

   The Cup: s.alps.cup while it is on. Each day has a launch and a course, and the best flight of the day counts (points). When the day ends
   (closeDay) the other pilots' day is worked out from their skill and the day's luck, drawn from the Cup's own seed. After DAYS days it is over:
   cup.over holds the words on it, and the Cup is put away once its results have been read (read).
   The race of another trip (modes/career-valle.js) is flown by the same rules: entryWhy, raceFlight, closeRace, readRace, others, standings and score are for both.

   To change it: the numbers in RULE and CUP, the first flights in GUIDE, the tasks in TASKS, the other pilots in PILOTS. A task's key is saved: do not change it.
   Uses: util/util.js, modes/career-tasks.js; once the game runs: sim/flight-state.js (S), sim/free-score.js (FF), modes/xc.js, sim/day.js,
     config/gliders.js, world/engine-world.js (E).
   Used by: modes/career.js, modes/career-tasks.js (step, reset, sum), modes/full-day.js, ui/alps-guide.js, sim/free-score.js, ui/career-ui.js,
     ui/career-alps-ui.js, ui/talk-words.js, testdrive/entries.js. Tests: tests/career-alps.cjs. */
(function () {
  'use strict';
  const FT = 0.3048,
    MIN = 60,
    MILE = 1609.3,
    { clamp, makeRand } = SW.util;

  const RULE = {
    price: 300, // $: there and back
    after: 10, // flights after the first Sport 3 or Gecko
    hensons: 5, // ...and flights at Henson's Gap
    oldFrom: 25, // a save that already had such a glider: as if bought at this flight
    // What opens the other launches: Alpine tasks done (murren, mannlichen), places found (schilthorn)
    opens: { murren: 2, mannlichen: 5, schilthorn: 14 },
    early: { murren: 0, mannlichen: 3, schilthorn: 10 }, // ...in a career whose first trip was before the Niederhorn was there: nothing closes again
    cup: 8 // Alpine tasks that open the Cup, one of them a course
  };
  // The launches, in the order they open: the first is the main one, where every trip begins. field: the valley you land in
  const SITES = {
    niederhorn: {
      name: 'Niederhorn',
      field: 'lehn',
      about: 'A wooden ramp on the cliff, Lake Thun at your feet and the high Alps round the corner'
    },
    murren: { name: 'Mürren', field: 'lauterbrunnen', about: 'A meadow over the Lauterbrunnen valley, the Jungfrau straight ahead' },
    mannlichen: { name: 'Männlichen', field: 'grindelwald', about: 'The ridge between the two valleys, under the Eiger’s north face' },
    schilthorn: { name: 'Schilthorn', field: 'lauterbrunnen', about: 'The summit, 9,700 ft up, and nearly 7,000 ft down to the field' }
  };
  const MAIN = 'niederhorn',
    FIELD = 420, // m from the middle of a landing field that count as in it
    LANDED = { lehn: 'niederhorn', lauterbrunnen: 'murren', grindelwald: 'mannlichen' }; // whose world.lz each field is

  const fresh = () => ({
    from: null, // flights behind you when you first owned a Sport 3 or a Gecko
    there: 0, // 1: you are in the Alps
    trips: 0,
    arrived: 0, // the trip whose flight in you have seen
    main: 0, // 1: the first trip began at the Niederhorn. 0 in a career that was there before it (RULE.early)
    site: MAIN,
    siteDay: 0, // the day you last picked the launch on
    flights: 0, // flown there
    cup: null, // the Cup under way: see enter()
    cupEnd: 0, // the career day the last one ended on
    cups: 0, // flown to the end
    best: 0, // your best place, 0: none
    guided: {} // site -> 1: you have flown Lena's points there and landed in a field
  });

  /* ---------- What is open ---------- */
  const feat = () => !!(window.SW_FEATURES || {}).alpsCareer && !!SW.FEAT.jungfrau,
    isSite = key => key in SITES,
    of = s => s.alps || (s.alps = fresh()),
    there = s => feat() && !!of(s).there,
    count = (o, start) => Object.keys(o || {}).filter(k => k.startsWith(start)).length;
  const tasksDone = s => count(s.done, 'alp.'),
    coursesDone = s => count(s.done, 'alp.course.'),
    places = s => count(s.sights, 'ju_');
  const early = s => of(s).trips > 0 && !of(s).main;
  // What is left until a launch opens: tasks, or places for the Schilthorn
  const left = (s, site) =>
    site === MAIN ? 0 : Math.max(0, (early(s) ? RULE.early : RULE.opens)[site] - (site === 'schilthorn' ? places(s) : tasksDone(s)));
  const open = (s, site) => !left(s, site),
    choice = s => Object.keys(SITES).filter(site => open(s, site)).length > 1; // is there a launch to pick?
  // What a launch still waits for, in words; '' when it is open
  function needs(s, site) {
    const n = left(s, site);
    if (!n) return '';
    return site === 'schilthorn'
      ? `Opens after ${n} more place${n === 1 ? '' : 's'} found`
      : `Opens after ${n} more Alpine task${n === 1 ? '' : 's'}`;
  }
  // Is glider k (in WINGS) one that starts the count? Above the Falcon and the Malibu
  const bigWing = k => likeOf(SW.career.WINGS[k].GL) !== 'falcon';
  const ownsBig = s => Object.keys(s.wings).some(k => k !== 'school' && bigWing(k));
  // You have a glider now (career.js take): the count begins with the first big one
  function got(s, k) {
    const a = of(s);
    if (a.from === null && k !== 'school' && bigWing(k)) a.from = s.flights;
  }
  const since = s => {
    const { from } = of(s);
    return from !== null ? from : ownsBig(s) ? Math.min(RULE.oldFrom, s.flights) : null;
  };
  // Flights still to fly before the invitation: { flights, hensons }, or null without a big glider
  function togo(s) {
    const from = since(s);
    if (!feat() || from === null) return null;
    return {
      flights: Math.max(0, from + RULE.after - s.flights),
      hensons: (window.SW_FEATURES || {}).hensonsCareer ? Math.max(0, RULE.hensons - (s.hensonsFlights || 0)) : 0
    };
  }
  const invited = s => {
    if (!feat()) return false;
    if (of(s).trips || s.seen.alps) return true;
    const t = togo(s);
    return !!t && !t.flights && !t.hensons;
  };
  // Why you can't fly there now, '' when you can. price: another trip's ticket (modes/career-rio.js)
  function noTicket(s, price = RULE.price) {
    const own = Object.keys(s.wings).some(k => k !== 'school' && s.wings[k].broken < 3);
    if (!own || !s.kit.pod || !s.kit.helmet || !s.kit.chute) return 'You need your own glider, a pod, a full face helmet and a parachute';
    return s.money < price ? `$${price - s.money} short` : '';
  }
  // On a trip you fly a glider of your own that is in one piece
  function pack(s) {
    if (s.fly === 'school' || s.wings[s.fly].broken >= 3) s.fly = Object.keys(s.wings).find(k => k !== 'school' && s.wings[k].broken < 3);
  }
  // Off to Switzerland, or home. Both ways you sleep on the plane and fly the next morning
  function travel(s, out) {
    const a = of(s);
    if (out) {
      if (!invited(s) || a.there || noTicket(s)) return false;
      s.money -= RULE.price;
      if (!a.trips) a.main = 1;
      a.trips++;
      a.site = MAIN;
      a.siteDay = s.day + 1;
      pack(s);
    } else {
      if (!a.there || a.cup) return false;
      s.site = 'lookout';
      s.siteDay = s.day + 1;
    }
    a.there = out ? 1 : 0;
    return true;
  }
  function siteOf(s) {
    const a = of(s);
    if (a.cup && !a.cup.over) return cupDay(s)[0];
    return a.arrived >= a.trips && open(s, a.site) ? a.site : MAIN; // (the flight in ends at the main one)
  }

  /* ---------- Your first flight off each launch ---------- */
  /* The points of Lena's chalk talk (ui/chalk-talk.js), in its order, flown as task points on your first flight there (ui/alps-guide.js).
     kind: 'climb' (circle within r until up m over launch), 'pass' (fly through within r), 'land' (the field, the last one). say: the line on
     the screen while it is the next one. They stay until you have landed in a landing field from that launch. */
  const GUIDE = {
    niederhorn: [
      {
        name: 'THE CLIFF',
        kind: 'climb',
        x: -14809,
        z: -13192,
        r: 350,
        up: 150,
        say: 'Circle in front of the ramp until you are well over the top'
      },
      { name: 'THE CORNER', kind: 'pass', x: -14700, z: -11900, r: 400, say: 'Turn left, round the corner' },
      {
        name: 'BEATENBERG',
        kind: 'pass',
        x: -12762,
        z: -11921,
        r: 450,
        say: 'Along the sunny side over Beatenberg. Downwind of a crest the air sinks'
      },
      { name: 'LEHN', kind: 'land', say: 'Land at Lehn, by the lake, into the west wind. Never come in low over the water' }
    ],
    murren: [
      {
        name: 'THE WALL',
        kind: 'climb',
        x: -5117,
        z: 3798,
        r: 350,
        up: 150,
        say: 'Circle over the sunny rock and climb in steps. Snow gives you nothing'
      },
      { name: 'STECHELBERG', kind: 'land', say: 'Keep your height off the crests. Land at Stechelberg, into the north wind' }
    ],
    mannlichen: [
      {
        name: 'THE SHOULDER',
        kind: 'climb',
        x: -1041,
        z: -2499,
        r: 350,
        up: 100,
        say: 'Circle over the shoulder of the meadow and climb before you go'
      },
      { name: 'THE WAY OUT', kind: 'pass', x: 2000, z: -2900, r: 500, say: 'Toward Grindelwald. Take the lift on the way' },
      { name: 'GRUND', kind: 'land', say: 'Land at Grund, into the west wind' }
    ],
    schilthorn: [
      { name: 'THE BIRG', kind: 'pass', x: -7906, z: 3113, r: 500, say: 'Down past the Birg. Climb on sunny rock, never over snow' },
      { name: 'THE BIG WALL', kind: 'pass', x: -5400, z: 3600, r: 500, say: 'Over Mürren, then out over the big wall' },
      { name: 'STECHELBERG', kind: 'land', say: 'There is time. Land at Stechelberg, into the north wind' }
    ]
  };
  // The points still to be flown at `site`, or null. Never on a day of the Cup
  const guide = (s, site) => {
    const a = of(s);
    if (!there(s) || !GUIDE[site] || (a.guided || {})[site] || (a.cup && !a.cup.over)) return null;
    return GUIDE[site];
  };
  // A flight over there is behind you (modes/career.js). f: the flight as careerTasks.sum gives it
  function flew(s, site, f) {
    const a = of(s);
    a.flights++;
    if (f.landed && f.alps && f.alps.field) a.guided = { ...a.guided, [site]: 1 };
  }

  /* ---------- Tasks ---------- */
  const PEAKS = {
      eiger: { x: 3427, z: 1373 },
      joch: { x: 1471, z: 4667 },
      schilthorn: { x: -9608, z: 3699 },
      kleine: { x: 36, z: 564 },
      lake: { x: -14500, z: -9200 },
      crest: { x: -11881, z: -15646 } // the Gemmenalphorn
    },
    A = {}; // what this flight did there
  function reset() {
    Object.assign(A, { eiger: Infinity, joch: Infinity, schilthorn: Infinity, kleine: Infinity, lake: Infinity, crest: Infinity });
  }
  reset();
  const HIGH = { eiger: 2700, joch: 3480, schilthorn: 2990, kleine: 0, lake: 0, crest: 2061 }; // m above sea level that a pass has to be over
  function step() {
    if (!isSite(E.world.key)) return;
    for (const k in PEAKS) if (S.pos.y > HIGH[k]) A[k] = Math.min(A[k], Math.hypot(S.pos.x - PEAKS[k].x, S.pos.z - PEAKS[k].z));
  }
  // The landing field you stand in: a key of LANDED, or ''
  const fieldAt = (x, z) =>
    Object.keys(LANDED).find(k => {
      const { lz } = SW.worlds[LANDED[k]];
      return !!lz && Math.hypot(x - lz.x, z - lz.z) < FIELD;
    }) || '';
  // For careerTasks.sum: what the flight did here, or null anywhere else
  const flown = () =>
    typeof E !== 'undefined' && E.world && isSite(E.world.key) ? { ...A, site: E.world.key, field: fieldAt(S.pos.x, S.pos.z) } : null;

  const { task } = SW.careerTasks;
  const down = f => f.landed,
    home = f => f.landed && !!f.alps.field, // in any of the landing fields
    inFeet = (v, most) => `${SW.util.clamp(Math.floor(v / FT / 10) * 10, 0, most)} of ${most} ft`,
    inMin = (v, most) => `${Math.floor(Math.min(v / MIN, most))} of ${most} min`,
    inMiles = v => (v < 1e6 ? `${(v / MILE).toFixed(1)} mi off at the nearest` : '');
  // at: only from this launch. inner: far from the Niederhorn, so it is on the list there only once Männlichen is open. after: the task that opens it (in place of the career's own order)
  const alp = (key, name, rec, pay, text, test, more) =>
    task(`alp.${key}`, name, rec, pay, text, f => !!f.alps && test(f), { alps: true, ...more });
  const TASKS = [
    alp(
      'first',
      'First Alpine flight',
      15,
      20,
      'Fly off your first launch here and land on your feet in the landing field, far below.',
      f => home(f) && f.feet
    ),
    alp('up15', 'A quarter of an hour', 15, 25, '15 minutes in the air, then land in a landing field.', f => home(f) && f.air >= 15 * MIN, {
      upTo: f => inMin(f.air, 15)
    }),
    alp('over1000', 'Over the terrace', 20, 30, 'Climb 1,000 ft over launch and land safely.', f => down(f) && f.over >= 1000 * FT, {
      upTo: f => inFeet(f.over, 1000)
    }),
    alp(
      'spot',
      'Swiss precision',
      15,
      25,
      'Land on your feet within 75 ft of the target.',
      f => f.feet && f.spot !== null && f.spot <= 75 * FT
    ),
    alp(
      'lake',
      'Over the lake',
      15,
      25,
      'Fly out over the middle of Lake Thun, within half a mile, and land safely.',
      f => down(f) && f.alps.lake < MILE / 2,
      {
        upTo: f => inMiles(f.alps.lake)
      }
    ),
    alp(
      'crest',
      'Along the crest',
      20,
      35,
      'From the Niederhorn, fly along the ridge and over the top of the Gemmenalphorn, and land safely.',
      f => down(f) && f.alps.crest < 500,
      { at: 'niederhorn', after: 'over1000', upTo: f => inMiles(f.alps.crest) }
    ),
    alp('high', 'Ten thousand feet', 25, 40, 'Climb to 10,000 ft above sea level and land safely.', f => down(f) && f.top >= 10000 * FT, {
      after: 'over1000',
      upTo: f => inFeet(f.top, 10000)
    }),
    alp(
      'scheidegg',
      'Kleine Scheidegg',
      20,
      30,
      'Fly over the pass under the Eiger, within half a mile, and land safely.',
      f => down(f) && f.alps.kleine < MILE / 2,
      {
        inner: true,
        after: 'up15',
        upTo: f => inMiles(f.alps.kleine)
      }
    ),
    alp('hour', 'Forty five minutes', 25, 40, '45 minutes in the air, then land in a landing field.', f => home(f) && f.air >= 45 * MIN, {
      after: 'up15',
      upTo: f => inMin(f.air, 45)
    }),
    alp(
      'eiger',
      'The north face',
      35,
      60,
      'Pass within a mile of the Eiger’s summit, over 8,900 ft, and land safely.',
      f => down(f) && f.alps.eiger < MILE,
      {
        inner: true,
        after: 'scheidegg',
        upTo: f => inMiles(f.alps.eiger)
      }
    ),
    alp(
      'valley',
      'The other valley',
      35,
      50,
      'Launch over one valley and land in the landing field of another: Lehn, Stechelberg or Grund.',
      f => home(f) && f.alps.field !== SITES[f.alps.site].field,
      { after: 'scheidegg' }
    ),
    alp(
      'summit',
      'Down from the summit',
      20,
      30,
      'Fly off the Schilthorn and land on your feet in the field, nearly 7,000 ft below.',
      f => home(f) && f.feet,
      {
        at: 'schilthorn'
      }
    ),
    alp(
      'back',
      'Back over the summit',
      40,
      60,
      'From another launch, fly over the summit of the Schilthorn and land safely.',
      f => down(f) && f.alps.site !== 'schilthorn' && f.alps.schilthorn < 500,
      { inner: true, after: 'high', upTo: f => inMiles(f.alps.schilthorn) }
    ),
    alp(
      'joch',
      'Over the Jungfraujoch',
      60,
      100,
      'Fly over the pass between Mönch and Jungfrau, 11,360 ft up, and land safely.',
      f => down(f) && f.alps.joch < 700,
      {
        inner: true,
        after: 'eiger',
        upTo: f => inMiles(f.alps.joch)
      }
    )
  ];
  /* The courses of a launch are the map's (world.xcTasks). open: an open class one, which waits for goal on a sport one there */
  const courseKeys = (site, cls) => {
    const all = (SW.worlds[site] && SW.worlds[site].xcTasks) || {};
    return Object.keys(all).filter(k => !cls || (cls === 'open') === isOpen(k));
  };
  const isOpen = k => SW.OPEN.includes(k);
  const PAY = { sport: { rec: 60, pay: 60 }, open: { rec: 90, pay: 90 } };
  const courses = site =>
    courseKeys(site).map(k => {
      const t = SW.worlds[site].xcTasks[k],
        big = isOpen(k),
        { rec, pay } = PAY[big ? 'open' : 'sport'];
      return task(
        `alp.course.${site}.${k}`,
        `Course: ${t.short || t.name}`,
        rec,
        pay,
        `The ${big ? 'open' : 'sport'} class course to goal: ${t.sub}. Land safely.`,
        f => down(f) && f.course === k && f.goal,
        { alps: true, course: k, open: big, site }
      );
    });
  const sportMade = (s, site) =>
    courseKeys(site, 'sport').some(k => s.done[`alp.course.${site}.${k}`]) || !courseKeys(site, 'sport').length;
  // Every task that can be done today, and its courses once you have done your first two tasks; on a day of the Cup only its course
  function todo(s) {
    const site = siteOf(s),
      cup = of(s).cup;
    if (cup && !cup.over) return [cupTask(s)];
    const list = TASKS.filter(
      t =>
        !s.done[t.key] &&
        (!t.at || t.at === site) &&
        (!t.inner || site !== MAIN || open(s, 'mannlichen')) &&
        (!t.after || s.done[`alp.${t.after}`])
    );
    if (tasksDone(s) < 2 || !bigWing(s.fly)) return list;
    return [...list, ...courses(site).filter(t => !s.done[t.key] && (!t.open || sportMade(s, site)))];
  }
  // The courses of this launch that are not open yet, for the TASKS page: [{ task, why }]
  function shut(s) {
    if (cupOn(s)) return [];
    const site = siteOf(s),
      n = 2 - tasksDone(s);
    return courses(site)
      .filter(t => !s.done[t.key])
      .map(t => ({
        task: t,
        why:
          n > 0
            ? `Opens after ${n === 1 ? 'one more Alpine task' : 'two Alpine tasks'}.`
            : !bigWing(s.fly)
              ? 'Needs a Sport 3 or better.'
              : t.open && !sportMade(s, site)
                ? 'Opens once you make goal on a sport course here.'
                : ''
      }))
      .filter(q => q.why);
  }
  const all = () => [...TASKS, ...Object.keys(SITES).flatMap(courses)];

  /* ---------- The Jungfrau Cup ---------- */
  const CUP = {
      name: 'Jungfrau Cup',
      days: 3,
      entry: 100,
      prize: [1500, 750, 400],
      rec: [300, 180, 120], // XC recognition for the first three, and `rest` for everybody else
      rest: 40,
      hours: Object.freeze({ from: 12, to: 16 }), // a Cup day is the best soaring hours alone: your clock starts at `from`, no launch after `to`
      longest: 4000, // s: no course that takes a good pilot longer (the long ones over the high peaks), unless its class has no shorter one there
      again: 7 // days from the end of one to the next
    },
    POINTS = { dist: 500, goal: 100, speed: 300, land: 100 };
  // The others: [name, how good: 0..1]. Lena flies too
  const PILOTS = [
    ['Lena', 0.9],
    ['Reto', 0.86],
    ['Anouk', 0.8],
    ['Greg', 0.76],
    ['Silvan', 0.72],
    ['Vreni', 0.66],
    ['Marco', 0.6],
    ['Urs', 0.54],
    ['Elin', 0.48],
    ['Luca', 0.38]
  ];
  // Who flies: with the Tour (modes/tour.js) its six stars, then Lena and the best of the locals
  // (field: the race of another trip has its own)
  const pilotsOf = cup => cup.field || (cup.stars ? [...cup.stars, ...PILOTS.slice(0, PILOTS.length - cup.stars.length)] : PILOTS);
  // The class you fly in is that of your glider
  const classOf = s => (GLIDERS[SW.career.WINGS[s.fly].GL].open ? 'open' : 'sport');
  const flyable = () => Object.keys(SITES).some(site => courseKeys(site).length), // are there courses at all?
    cupOpen = s => tasksDone(s) >= RULE.cup && (coursesDone(s) > 0 || !flyable()),
    cupIn = s => (of(s).cupEnd ? Math.max(0, of(s).cupEnd + CUP.again - s.day) : 0); // days until the next one
  // For EVENTS: { why (you can't enter), sub }, or null before it is open
  function cupOffer(s) {
    if (!there(s) || of(s).cup || !cupOpen(s)) return null;
    return {
      name: `${CUP.name}, ${classOf(s)} class`,
      price: CUP.entry,
      sub: `Three days, three launches, a course a day, noon to 4 PM. $${fmtN(CUP.prize[0])}, $${CUP.prize[1]} and $${CUP.prize[2]} for the first three${SW.tour && SW.tour.on() ? '. Counts for the Tour' : ''}`,
      why: entryWhy(s, CUP.entry, cupIn(s))
    };
  }
  // Why you can't enter a race now, '' when you can. wait: days until the next one
  function entryWhy(s, entry, wait) {
    const w = s.wings[s.fly];
    return wait
      ? `The next one is in ${wait} day${wait === 1 ? '' : 's'}.`
      : !bigWing(s.fly)
        ? 'You need a Sport 3 or better: take it in the SHOP.'
        : w.broken || w.torn
          ? 'Your glider is broken.'
          : s.money < entry
            ? `It costs $${entry} to enter.`
            : '';
  }
  // The launches of a Cup, by day: the main one first, then two of the others, the lower before the higher
  function cupSites(rand) {
    const rest = Object.keys(SITES).filter(k => k !== MAIN);
    rest.splice(Math.floor(rand() * rest.length), 1);
    return [MAIN, ...rest];
  }
  // It begins the next morning (career.js ends the day)
  function enter(s, seed = 1 + Math.floor(Math.random() * 1e9)) {
    const offer = cupOffer(s);
    if (!offer || offer.why) return false;
    const cls = classOf(s),
      rand = makeRand(seed);
    s.money -= CUP.entry;
    of(s).cup = {
      cls,
      seed,
      stars: SW.tour && SW.tour.on() ? SW.tour.cupField(s, cls) : null, // [name, how good] of the Tour's pilots who came
      // [launch, course] of each day
      tasks: cupSites(rand).map(site => {
        const ref = k => SW.worlds[site].xcTasks[k].ref,
          keys = courseKeys(site, cls).sort((a, b) => ref(a) - ref(b)),
          from = keys.filter((k, i) => !i || ref(k) <= CUP.longest);
        return [site, from[Math.floor(rand() * from.length)] || null];
      }),
      best: null, // your best flight today
      days: [], // [{ rows: [{ name, pts, what, you }] }], best first
      unread: false, // a day's results are still to be shown
      over: ''
    };
    return true;
  }
  const cupOn = s => there(s) && !!of(s).cup && !of(s).cup.over;
  const cupDay = s => of(s).cup.tasks[Math.min(of(s).cup.days.length, CUP.days - 1)];
  function cupTask(s) {
    const [site, key] = cupDay(s),
      t = courses(site).find(q => q.course === key);
    return {
      ...(t || task('alp.cup', 'Free distance', 0, 0, 'Fly as far from launch as you can and land safely.', () => false)),
      key: 'alp.cup',
      name: `${CUP.name}, day ${of(s).cup.days.length + 1}`,
      rec: 0,
      pay: 0,
      cup: true,
      test: () => false // (it is scored, not done)
    };
  }
  // Points of a flight: made: the share of the course; time: s to goal, 0 for none; ref: s that a good pilot takes; safe: landed
  function score({ made, time, ref, safe }) {
    const goal = time > 0;
    const pts =
      POINTS.dist * clamp(made, 0, 1) +
      (goal ? POINTS.goal + POINTS.speed * clamp(1 - (time - 0.7 * ref) / (1.6 * ref), 0, 1) : 0) +
      (safe ? POINTS.land * (goal ? 1 : 0.5) : 0);
    return Math.round(pts);
  }
  const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`,
    how = (made, time) => (time ? `goal in ${clock(time)}` : `${Math.round(100 * made)}% of the course`);
  // Your flight on a Cup day: kept when it is the best of the day. f: careerTasks.sum. Returns it in words
  const cupFlight = (s, f) => raceFlight(of(s).cup, CUP.name, f);
  function raceFlight(cup, name, f) {
    const X = SW.xc,
      raced = !!X.task && !!f.course,
      made = raced ? X.distance(S.pos) / X.total : Math.min(1, f.far / 15000),
      time = raced && X.reachedGoal ? Math.max(1, X.goalTime) : 0,
      pts = S.injured ? 0 : score({ made, time, ref: (raced && X.task.ref) || 1800, safe: f.landed }),
      better = !cup.best || pts > cup.best.pts;
    if (better) cup.best = { pts, what: how(made, time) };
    return `${name}: ${pts} points, ${how(made, time)}.${better ? '' : ` Your best today stays ${cup.best.pts}.`}`;
  }
  /* The others' day: how good they are, how good the day is, and luck: [{ name, pts, what, made, time }]. src/modes/cup-pilots.js flies it for you to see */
  function others(cup, day) {
    const rand = makeRand(cup.seed + 7919 * (day + 1));
    for (let i = 0; i < 3; i++) rand(); // (the first numbers of neighbouring seeds run alike)
    const good = 0.75 + 0.3 * rand(), // the day
      [site, key] = cup.tasks[day],
      ref = (key && SW.worlds[site].xcTasks[key].ref) || 1800;
    return pilotsOf(cup).map(([name, skill]) => {
      const form = clamp(skill * good + 0.24 * (rand() - 0.5), 0.05, 1),
        goal = rand() < form,
        time = goal ? ref * (1.75 - 0.75 * form + 0.3 * (rand() - 0.5)) : 0,
        made = goal ? 1 : clamp(0.25 + 0.6 * form * (0.6 + 0.6 * rand()), 0.1, 0.97),
        safe = rand() < 0.86 + 0.13 * form;
      return { name, pts: score({ made, time, ref, safe }), what: how(made, time), made, time };
    });
  }
  // Everybody's points so far, best first: [{ name, you, days: [points], pts }]
  function standings(cup) {
    const by = new Map();
    for (const { rows } of cup.days)
      for (const { name, you, pts } of rows) {
        const t = by.get(name) || { name, you: !!you, days: [], pts: 0 };
        t.days.push(pts);
        t.pts += pts;
        by.set(name, t);
      }
    return [...by.values()].sort((a, b) => b.pts - a.pts || (b.you ? 1 : 0) - (a.you ? 1 : 0));
  }
  // A career day ends (career.js dayPasses): on a day of the Cup its results are written down, and after the last the prizes given
  function closeDay(s, earn = (q, pay) => (q.money += pay)) {
    if (cupOn(s)) closeRace(s, of(s), CUP, earn);
  }
  // a: the trip's part of the save, with the race as a.cup; R: its days, prize, rec and rest
  function closeRace(s, a, R, earn) {
    const { cup } = a,
      mine = cup.best || { pts: 0, what: 'did not fly' };
    cup.days.push({ rows: [{ name: 'YOU', you: true, ...mine }, ...others(cup, cup.days.length)].sort((p, q) => q.pts - p.pts) });
    cup.best = null;
    cup.unread = true;
    if (cup.days.length < R.days) return;
    const table = standings(cup),
      at = table.findIndex(r => r.you),
      scored = table[at].pts > 0,
      prize = scored ? R.prize[at] || 0 : 0,
      rec = scored ? R.rec[at] || R.rest : 0;
    earn(s, prize); // (what is late on a payment plan comes out of it)
    s.xc += rec;
    a.cupEnd = s.day;
    a.cups++;
    if (scored) a.best = a.best ? Math.min(a.best, at + 1) : at + 1;
    cup.place = at + 1;
    const points = cup.stars ? SW.tour.cupOver(s, cup.cls, table) : 0;
    cup.won = { prize, rec, points }; // (for its page of the prize giving)
    cup.over = `${prize ? `You win $${fmtN(prize)}. ` : ''}${rec ? `+${rec} XC recognition.` : 'No points, no recognition.'}${points ? ` +${points} Tour points.` : ''}`;
  }
  // The day's results have been read
  const read = s => readRace(of(s));
  function readRace(a) {
    if (!a.cup) return;
    a.cup.unread = false;
    if (a.cup.over) a.cup = null;
  }

  // The next thing to go for over there, in a few words
  function goal(s) {
    const { cup } = of(s);
    if (cup && !cup.over) return `win the ${CUP.name}, day ${cup.days.length + 1} of ${CUP.days}`;
    const more = n => `${n} more Alpine task${n === 1 ? '' : 's'}`;
    for (const site of ['murren', 'mannlichen']) if (!open(s, site)) return `${more(left(s, site))} to fly from ${SITES[site].name}`;
    const n = left(s, 'schilthorn');
    if (n && n <= RULE.opens.schilthorn / 2) return `${n} more place${n === 1 ? '' : 's'} to fly from the Schilthorn`;
    if (tasksDone(s) < RULE.cup) return `${more(RULE.cup - tasksDone(s))} to enter the ${CUP.name}`;
    if (!cupOpen(s)) return `fly a course to goal to enter the ${CUP.name}`;
    if (cupIn(s)) return `the next ${CUP.name} in ${cupIn(s)} day${cupIn(s) === 1 ? '' : 's'}`;
    return of(s).best === 1 ? `win the ${CUP.name} again` : `win the ${CUP.name}: enter under EVENTS`;
  }
  // Before the trip: how far the invitation is, or '' when there is nothing to say yet
  function goalHome(s) {
    if (invited(s)) return of(s).trips ? '' : `save $${RULE.price} for the ticket to the Swiss Alps: the map, in the morning`;
    const t = togo(s);
    if (!t) return '';
    const n = (v, where = '') => `${v} more flight${v === 1 ? '' : 's'}${where}`;
    return t.flights
      ? `${n(t.flights)} to an invitation to the Swiss Alps`
      : `${n(t.hensons, ' at Henson\u2019s Gap')} to an invitation to the Swiss Alps`;
  }

  SW.careerAlps = {
    GUIDE,
    guide,
    flew,
    RULE,
    SITES,
    CUP,
    TASKS,
    PILOTS,
    fresh,
    feat,
    isSite,
    of,
    there,
    tasksDone,
    places,
    open,
    early,
    choice,
    needs,
    got,
    togo,
    invited,
    noTicket,
    pack,
    travel,
    siteOf,
    todo,
    shut,
    all,
    fieldAt,
    reset,
    step,
    flown,
    cupOpen,
    cupOffer,
    cupOn,
    cupFlight,
    entryWhy,
    raceFlight,
    closeRace,
    readRace,
    // (for its page of results: what tomorrow brings)
    tomorrow: cup => SITES[cup.tasks[cup.days.length][0]].name,
    classOf,
    bigWing,
    enter,
    closeDay,
    others,
    standings,
    score,
    read,
    goal,
    goalHome
  };
})();
