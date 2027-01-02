/* Career mode's trip to Rio de Janeiro (docs/RIO.md, "In career mode"): when the invitation comes, what the ticket costs, and the tasks there, with the
   Christ Run as the last and biggest. It works like the trip to the Swiss Alps (modes/career-alps.js) and answers the same questions, so that career.js
   asks the one you are on; it has one launch, no competition, and comes before the Alps.
   The rules only: career.js keeps the save, src/ui/career-rio-ui.js has the pages, src/scenes/alps-arrival.js the flight in.

   Its part of the save is s.rio, see fresh(). Its tasks are in s.done like all others, with keys that begin with 'rio.'; the places found are in
   s.sights, with keys that begin with 'ri_' (src/world/worlds/rio-career.js). A key is saved: do not change it.

   To change it: the numbers in RULE, the first flight in GUIDE, the tasks in TASKS and RUN.
   Behind SW_FEATURES.rio, as the map is (docs/DEV-ONLY.md).
   Uses: util/util.js, modes/career-tasks.js, modes/career-alps.js; once the game runs: sim/flight-state.js (S), world/engine-world.js (E).
   Used by: modes/career.js, modes/career-tasks.js (step, reset, sum), ui/career-rio-ui.js, ui/talk-words.js, sim/free-score.js. Test: tests/career-rio.cjs. */
(function () {
  'use strict';
  const FT = 0.3048,
    MIN = 60,
    MILE = 1609.3,
    Alps = SW.careerAlps,
    { task } = SW.careerTasks;

  const RULE = {
      price: 200, // $: there and back
      after: 5, // flights on one of GLIDERS_IN
      school: 2 // flights on the Alpha that an older save is taken to have (modes/career.js read)
    },
    GLIDERS_IN = ['sport', 'gecko'],
    SITE = 'rio',
    FIELD = 420; // m from the landing spot: sand this near counts as your beach
  const SITES = {
    [SITE]: { name: 'Pedra Bonita', about: 'The wooden ramp in the forest, 1,710 ft over the sea, and the beach of São Conrado to land on' }
  };

  const fresh = () => ({
    big: 0, // flights on a Sport 3 or a Gecko
    there: 0, // 1: you are in Rio
    trips: 0,
    arrived: 0, // the trip whose flight in you have seen
    flights: 0, // flown there
    guided: 0 // 1: Bia's points are flown, down to the beach
  });
  /* A career from before the trip was there (s.rio is null) did not count its flights by glider: all that were flown neither on a Falcon or a Malibu nor
     on the Alpha, and since it first owned a big glider where that is known. Flights on a Litespeed are among them, which can't be told apart. */
  function before(s) {
    const from = s.alps ? s.alps.from : null;
    if (from === null && !Object.keys(s.wings).some(k => k !== 'school' && Alps.bigWing(k))) return 0;
    const n = s.flights - (s.falconFlights || 0) - RULE.school;
    return Math.max(0, from === null ? n : Math.min(n, s.flights - from));
  }
  const feat = () => !!(window.SW_FEATURES || {}).rio,
    isSite = key => key === SITE,
    of = s => s.rio || (s.rio = { ...fresh(), big: before(s) }),
    there = s => feat() && !!of(s).there;
  // A mountain flight on this glider (its key in GLIDERS) is about to be added to s.flights
  function count(s, glider) {
    const r = of(s);
    if (GLIDERS_IN.includes(glider)) r.big++;
  }

  /* ---------- The ticket ---------- */
  const togo = s => Math.max(0, RULE.after - of(s).big);
  const invited = s => feat() && (!togo(s) || of(s).trips > 0 || !!s.seen.rio);
  const noTicket = s => Alps.noTicket(s, RULE.price);
  // Off to Rio, or home (modes/career.js travel)
  function travel(s, out) {
    const r = of(s);
    if (out) {
      if (!invited(s) || r.there || noTicket(s)) return false;
      s.money -= RULE.price;
      r.trips++;
      Alps.pack(s);
    } else {
      if (!r.there) return false;
      s.site = 'lookout';
      s.siteDay = s.day + 1;
    }
    r.there = out ? 1 : 0;
    return true;
  }

  /* ---------- Your first flight there ---------- */
  // The points of Bia's chalk talk (ui/chalk-talk.js), as GUIDE in modes/career-alps.js
  const GUIDE = [
    { name: 'THE SLOPE', kind: 'climb', x: 260, z: 420, r: 350, up: 100, say: 'Circle straight out in front of the ramp and climb' },
    { name: 'THE ROCK', kind: 'pass', x: 100, z: 1000, r: 350, say: 'Past Pedra da Gávea, on your right. The breeze climbs its face' },
    { name: 'THE BEACH', kind: 'land', say: 'Land on the sand by the club, along the beach to the east. Stay off the water' }
  ];
  const guide = (s, site) => (there(s) && isSite(site) && !of(s).guided ? GUIDE : null);
  // A flight over there is behind you (modes/career.js). f: the flight as careerTasks.sum gives it
  function flew(s, site, f) {
    of(s).flights++;
    if (f.landed && f.rio && f.rio.field) of(s).guided = 1;
  }

  /* ---------- Tasks ---------- */
  // Where to fly over: x, z, and the height (m above the sea) that a pass has to be over
  const OVER = {
      rock: { x: -580, z: 1050, y: 842 }, // Pedra da Gávea
      brothers: { x: 4020, z: 310, y: 534 }, // Dois Irmãos
      rocinha: { x: 3148, z: 60, y: 0 },
      leblon: { x: 5700, z: -400, y: 0 },
      christ: { x: 7036, z: -3989, y: 702 } // the statue's terrace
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
  // The landing field you stand in: 'beach', or ''
  function fieldAt(x, z) {
    const { lz, landable } = SW.worlds[SITE];
    return Math.hypot(x - lz.x, z - lz.z) < FIELD && landable(x, z) ? 'beach' : '';
  }
  // For careerTasks.sum: what the flight did here, or null anywhere else
  const flown = () => (typeof E !== 'undefined' && E.world && isSite(E.world.key) ? { ...A, field: fieldAt(S.pos.x, S.pos.z) } : null);

  const down = f => f.landed,
    home = f => f.landed && !!f.rio.field,
    off = v => (v < 1e6 ? `${(v / MILE).toFixed(1)} mi off at the nearest` : '');
  // after: the task that opens it
  const rio = (key, name, rec, pay, text, test, more) =>
    task(`rio.${key}`, name, rec, pay, text, f => !!f.rio && test(f), { rio: true, ...more });
  const TASKS = [
    rio('first', 'Feet in the sand', 15, 20, 'Fly off Pedra Bonita and land on your feet on the beach.', f => home(f) && f.feet),
    rio('up15', 'Hang around', 15, 25, '15 minutes in the air, then land on the beach.', f => home(f) && f.air >= 15 * MIN, {
      upTo: f => `${Math.floor(Math.min(f.air / MIN, 15))} of 15 min`
    }),
    rio(
      'spot',
      'By the sunshades',
      15,
      25,
      'Land on your feet within 75 ft of the target.',
      f => f.feet && f.spot !== null && f.spot <= 75 * FT
    ),
    rio('over1000', 'Over the forest', 20, 30, 'Climb 1,000 ft over launch and land safely.', f => down(f) && f.over >= 1000 * FT, {
      upTo: f => `${SW.util.clamp(Math.floor(f.over / FT / 10) * 10, 0, 1000)} of 1000 ft`
    }),
    rio(
      'rock',
      'On top of the rock',
      20,
      35,
      'Fly over the flat head of Pedra da Gávea, 2,762 ft up, and land safely.',
      f => down(f) && f.rio.rock < 300,
      {
        after: 'over1000',
        upTo: f => off(f.rio.rock)
      }
    ),
    rio(
      'rocinha',
      'Rocinha and back',
      25,
      40,
      'Fly over the houses of Rocinha and come back to land on your beach.',
      f => home(f) && f.rio.rocinha < 400,
      {
        after: 'first',
        upTo: f => off(f.rio.rocinha)
      }
    ),
    rio('brothers', 'Two brothers', 25, 40, 'Fly over the summit of Dois Irmãos and land safely.', f => down(f) && f.rio.brothers < 300, {
      after: 'rocinha',
      upTo: f => off(f.rio.brothers)
    }),
    rio('leblon', 'The next beach', 30, 45, 'Fly as far as Leblon and land safely.', f => down(f) && f.rio.leblon < 500, {
      after: 'rocinha',
      upTo: f => off(f.rio.leblon)
    }),
    rio(
      'christ',
      'Eye to eye',
      45,
      70,
      'Pass within half a mile of the Christ statue, higher than its terrace, and land safely. Leave it room.',
      f => down(f) && f.rio.christ < MILE / 2,
      { after: 'leblon', upTo: f => off(f.rio.christ) }
    )
  ];
  // The map's own course (world.xcTasks.xc), which opens after Rocinha
  const RUN = rio(
    'course.xc',
    'Course: The Christ Run',
    90,
    100,
    'Rocinha, Leblon, the Christ statue and home to the beach. Land safely.',
    f => down(f) && f.course === 'xc' && f.goal,
    { course: 'xc', site: SITE }
  );
  const all = () => [...TASKS, RUN],
    runOpen = s => !!s.done['rio.rocinha'],
    left = s => all().filter(t => !s.done[t.key]),
    tasksDone = s => all().length - left(s).length;
  const todo = s => left(s).filter(t => (t === RUN ? runOpen(s) : !t.after || s.done[`rio.${t.after}`]));
  // The course while it is not open yet, for the TASKS page: [{ task, why }]
  const shut = s => (runOpen(s) ? [] : [{ task: RUN, why: `Opens after ${TASKS.find(t => t.key === 'rio.rocinha').name}.` }]);

  // The next thing to go for over there, in a few words
  function goal(s) {
    if (!runOpen(s)) return s.done['rio.first'] ? 'fly to Rocinha and back: it opens the Christ Run' : 'land on your feet on the beach';
    if (!s.done[RUN.key]) return 'fly the Christ Run';
    const n = left(s).length;
    return n ? `${n} more Rio task${n === 1 ? '' : 's'}` : 'fly as you like: the way home is under SITE';
  }
  // Before the trip: how far the invitation is, or ''. Once invited the postcard and the map say so, and the line goes back to the
  // career's own goal: a trip nobody has to take must not hide the next class or the Wingman Weekend.
  function goalHome(s) {
    if (!feat() || of(s).trips || invited(s)) return '';
    const n = togo(s);
    return of(s).big || GLIDERS_IN.includes(SW.career.WINGS[s.fly].GL)
      ? `${n} more flight${n === 1 ? '' : 's'} on a Sport 3 or a Gecko to an invitation to Rio`
      : '';
  }

  SW.careerRio = {
    RULE,
    SITES,
    GUIDE,
    TASKS,
    RUN,
    fresh,
    before,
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
    runOpen,
    goal,
    goalHome,
    // No competition here
    cupOn: () => false,
    cupOffer: () => null
  };
})();
