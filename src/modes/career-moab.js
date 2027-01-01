/* Career mode's trip to Moab, Utah (docs/MOAB.md, "In career mode"): when the invitation comes, what the ticket costs, which gliders go, and the tasks there.
   It works like the trip to Rio (modes/career-rio.js) and answers the same questions, so that career.js asks the one you are on.
   The rules only: career.js keeps the save, src/ui/career-moab-ui.js has the pages, src/scenes/alps-arrival.js the flight in.

   The invitation is for the glider you fly: a topless one brings it at once, a Gecko sooner than a Sport 3, a Falcon or a Malibu never (RULE.worth). On the cliff
   the single-surface gliders do not fly at all (flies).
   Its part of the save is s.moab, see fresh(). Its tasks are in s.done like all others, with keys that begin with 'moab.'; the places found are in
   s.sights, with keys that begin with 'mo_' (src/world/worlds/moab-career.js). A key is saved: do not change it.

   To change it: the numbers in RULE, the first flight in GUIDE, the tasks in TASKS.
   Behind SW_FEATURES.moab, as the map is (docs/DEV-ONLY.md).
   Uses: util/util.js, modes/career-tasks.js, modes/career-alps.js, modes/career-rio.js (the flights of an older save); once the game runs: sim/flight-state.js (S), world/engine-world.js (E).
   Used by: modes/career.js, modes/career-tasks.js (step, reset, sum), ui/career-moab-ui.js, ui/talk-words.js, sim/free-score.js. Test: tests/career-moab.cjs. */
(function () {
  'use strict';
  const FT = 0.3048,
    MIN = 60,
    MILE = 1609.3,
    Alps = SW.careerAlps,
    { task } = SW.careerTasks;

  const RULE = {
      price: 150, // $: there and back
      need: 16, // points that bring the invitation
      worth: { sport: 1, gecko: 2, rx: 16, t3: 16 } // points of a career flight, by glider (its key in GLIDERS). Not in here: it does not fly off this cliff
    },
    NAMES = { sport: 'Sport 3', gecko: 'Gecko', rx: 'Litespeed', t3: 'T3' },
    SITE = 'moab',
    FIELD = 300; // m from the middle of one of the two fields: you are in it
  const SITES = {
    [SITE]: { name: 'Antichrist', about: 'A bare cliff edge 1,800 ft over the Colorado River, with the red canyons of Moab all round' }
  };

  const fresh = () => ({
    points: 0, // see RULE.worth
    there: 0, // 1: you are in Moab
    trips: 0,
    arrived: 0, // the trip whose flight in you have seen
    flights: 0, // flown there
    guided: 0 // 1: the points of the first flight are flown, down to a field
  });
  const feat = () => !!(window.SW_FEATURES || {}).moab,
    isSite = key => key === SITE,
    // (a career from before the trip was there has its flights on a Sport 3 or a Gecko in the count for Rio; which of the two it was is not known)
    of = s => s.moab || (s.moab = { ...fresh(), points: SW.careerRio.of(s).big * RULE.worth.sport }),
    there = s => feat() && !!of(s).there;
  // A mountain flight on this glider is about to be added to s.flights, and to the count for Rio after this
  function count(s, glider) {
    of(s).points += RULE.worth[glider] || 0;
  }
  // Does glider k (in career.js WINGS) fly off this cliff?
  const flies = k => SW.career.WINGS[k].GL in RULE.worth,
    ready = (s, k) => k !== 'school' && flies(k) && s.wings[k].broken < 3;

  /* ---------- The ticket ---------- */
  const togo = s => Math.max(0, RULE.need - of(s).points);
  const invited = s => feat() && (!togo(s) || of(s).trips > 0 || !!s.seen.moab);
  const noTicket = s =>
    Object.keys(s.wings).some(k => ready(s, k))
      ? Alps.noTicket(s, RULE.price)
      : 'You need a Sport 3, a Gecko, a Litespeed or a T3 in one piece';
  // Off to Moab, or home (modes/career.js travel)
  function travel(s, out) {
    const m = of(s);
    if (out) {
      if (!invited(s) || m.there || noTicket(s)) return false;
      s.money -= RULE.price;
      m.trips++;
      if (!ready(s, s.fly))
        s.fly = ['rx', 'usedRx', 't3', 'usedT3', 'gecko', 'usedGecko', 'sport', 'usedSport'].find(k => s.wings[k] && ready(s, k));
    } else {
      if (!m.there) return false;
      s.site = 'lookout';
      s.siteDay = s.day + 1;
    }
    m.there = out ? 1 : 0;
    return true;
  }

  /* ---------- Your first flight there ---------- */
  // The points of Cody's chalk talk (ui/chalk-talk.js), as GUIDE in modes/career-alps.js
  const GUIDE = [
    { name: 'THE CLIFF', kind: 'climb', x: -560, z: -170, r: 350, up: 150, say: 'Circle out in front of the cliff and climb' },
    { name: 'LAND', kind: 'land', say: 'High: round the end of the mesa to Kane Creek. Low: straight ahead to the field by the river' }
  ];
  const guide = (s, site) => (there(s) && isSite(site) && !of(s).guided ? GUIDE : null);
  // A flight over there is behind you (modes/career.js). f: the flight as careerTasks.sum gives it
  function flew(s, site, f) {
    of(s).flights++;
    if (f.landed && f.moab && f.moab.field) of(s).guided = 1;
  }

  /* ---------- Tasks ---------- */
  // Where to fly over: x, z
  const OVER = { ponds: { x: -4650, z: -2600 }, town: { x: 6806, z: -11825 } },
    A = {}; // how near this flight came to each, m
  function reset() {
    for (const k in OVER) A[k] = Infinity;
  }
  reset();
  function step() {
    if (!isSite(E.world.key)) return;
    for (const k in OVER) A[k] = Math.min(A[k], Math.hypot(S.pos.x - OVER[k].x, S.pos.z - OVER[k].z));
  }
  // The landing field you stand in: 'river', 'creek', or ''
  function fieldAt(x, z) {
    const { landable, lzAt } = SW.worlds[SITE],
      near = lzAt(x, z);
    return Math.hypot(x - near.x, z - near.z) < FIELD && landable(x, z) ? (near.name === 'RIVER' ? 'river' : 'creek') : '';
  }
  // For careerTasks.sum: what the flight did here, or null anywhere else
  const flown = () => (typeof E !== 'undefined' && E.world && isSite(E.world.key) ? { ...A, field: fieldAt(S.pos.x, S.pos.z) } : null);

  const down = f => f.landed,
    home = f => f.landed && !!f.moab.field,
    off = v => (v < 1e6 ? `${(v / MILE).toFixed(1)} mi off at the nearest` : ''),
    climb = (f, ft) => `${SW.util.clamp(Math.floor(f.over / FT / 10) * 10, 0, ft)} of ${ft} ft`;
  // after: the task that opens it
  const moab = (key, name, rec, pay, text, test, more) =>
    task(`moab.${key}`, name, rec, pay, text, f => !!f.moab && test(f), { moab: true, ...more });
  const TASKS = [
    moab('first', 'Red dust', 15, 20, 'Run off the cliff and land on your feet in either field.', f => home(f) && f.feet),
    moab('up20', 'Desert air', 15, 25, '20 minutes in the air, then land in one of the fields.', f => home(f) && f.air >= 20 * MIN, {
      upTo: f => `${Math.floor(Math.min(f.air / MIN, 20))} of 20 min`
    }),
    moab(
      'spot',
      'On the rings',
      15,
      25,
      'Land on your feet within 75 ft of a target.',
      f => f.feet && f.spot !== null && f.spot <= 75 * FT
    ),
    moab('over2000', 'Over the rim', 20, 30, 'Climb 2,000 ft over launch and land safely.', f => down(f) && f.over >= 2000 * FT, {
      upTo: f => climb(f, 2000)
    }),
    moab(
      'creek',
      'Round the mesa',
      25,
      35,
      'Fly round the end of the mesa and land in the Kane Creek field.',
      f => down(f) && f.moab.field === 'creek',
      {
        after: 'first'
      }
    ),
    moab(
      'ponds',
      'The blue ponds',
      25,
      40,
      'Cross the river, fly over the potash ponds and land safely.',
      f => down(f) && f.moab.ponds < 500,
      {
        after: 'over2000',
        upTo: f => off(f.moab.ponds)
      }
    ),
    moab('over4000', 'Thin air', 30, 45, 'Climb 4,000 ft over launch and land safely.', f => down(f) && f.over >= 4000 * FT, {
      after: 'over2000',
      upTo: f => climb(f, 4000)
    }),
    moab(
      'town',
      'Lunch in Moab',
      60,
      80,
      'Fly the 8 miles to the town of Moab and land safely near it or beyond.',
      f => down(f) && f.moab.town < 1000,
      {
        after: 'creek',
        upTo: f => off(f.moab.town)
      }
    )
  ];
  const TOWN = 'moab.town',
    left = s => TASKS.filter(t => !s.done[t.key]),
    todo = s => left(s).filter(t => !t.after || s.done[`moab.${t.after}`]);

  // The next thing to go for over there, in a few words
  function goal(s) {
    if (!s.done['moab.first']) return 'land on your feet in a field';
    if (!s.done['moab.creek']) return 'land at Kane Creek: it opens the flight to Moab';
    if (!s.done[TOWN]) return 'fly to the town of Moab';
    const n = left(s).length;
    return n ? `${n} more Moab task${n === 1 ? '' : 's'}` : 'fly as you like: the way home is under SITE';
  }
  // Before the trip: how far the invitation is on the glider you fly, or '' (as in modes/career-rio.js)
  function goalHome(s) {
    const { GL } = SW.career.WINGS[s.fly],
      worth = RULE.worth[GL];
    if (!feat() || of(s).trips || invited(s) || !worth) return '';
    const n = Math.ceil(togo(s) / worth);
    return `${n} more flight${n === 1 ? '' : 's'} on a ${NAMES[GL]} to an invitation to Moab`;
  }

  SW.careerMoab = {
    RULE,
    SITES,
    GUIDE,
    TASKS,
    fresh,
    feat,
    isSite,
    of,
    there,
    count,
    flies,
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
    shut: () => [], // (no courses)
    all: () => TASKS,
    tasksDone: s => TASKS.length - left(s).length,
    goal,
    goalHome,
    // No competition here
    cupOn: () => false,
    cupOffer: () => null
  };
})();
