/* Career mode (SOS-217): the way of a new pilot, from the training hill to competitions, and how far they are.
     School                 Alpha lessons at the hills, then straight to the Lookout ramp on the Alpha and Falcon.
                            For each wing pass the upright task first, then the prone one. The full day begins on the Falcon after four mountain flights.
     Then daily flying      whole days at Lookout (a day you fly on pays DAILY as it ends), as many flights as the day and your limits (LIMITS) allow. In between you work for money (WAGE, GIGS), and buy,
                            mend and improve gear (PRICE). Every flight has a task (src/modes/career-tasks.js), which earns recognition (XC or aero) and money.
     Energy                 a flight, its time in the air and every hour of work take some (ENERGY); after each day you pick how you rest (REST)
     Mishaps                landing out costs a ride back (RIDE) but never hurts you, a tree breaks something (treeTier) and can tear the sail (treeTear), a destroyed glider is gone for good (never the school's: worst), and
                            all three cost recognition (LOSS). After Greg's talk on cross-country (card 'xc') landing out costs none
     Your first glider      a bagged out used Falcon is given to you once the school's flights are behind you (firstGlider)
     Your gliders           stay yours until you sell them (sellPrice) or total them; you fly whichever you pick (flyWith). You can have BOXES of them, one for each
                            storage box at the set-up area (boxesOf, src/ui/glider-boxes.js). A used one comes with its sail as it is (sailSet): the workshop paints
                            it only once you have put a new sail on
     Henson's Gap           after HENSONS's flights a membership (paid once) lets you fly a day there instead of at Lookout: you pick at the start of a
                            day, or at the set-up area until your first flight. Events are flown at Lookout. Behind SW_FEATURES.hensonsCareer
     The Swiss Alps         a trip that opens some flights after your first Sport 3 or Gecko: a ticket, three launches, tasks and a Cup of their own
                            (modes/career-alps.js, docs/ALPS-TRIP.md). While you are there only that file's tasks and events count. Behind SW_FEATURES.alpsCareer
     Rio de Janeiro         a shorter, cheaper trip of the same kind, before the Alps: after five flights on a Sport 3 or a Gecko (modes/career-rio.js, docs/RIO.md).
                            Behind SW_FEATURES.rio
     Moab                   a trip of the same kind for the better gliders: at once on a topless one, sooner on a Gecko than on a Sport 3 (modes/career-moab.js, docs/MOAB.md).
                            Behind SW_FEATURES.moab
     Valle de Bravo         the last of the trips: the El Peñón Classic Race, three days of cross-country (modes/career-valle.js, docs/VALLE.md). Behind SW_FEATURES.valle
     The Dolomites          a trip with two launches, over the Val di Fassa and over Cortina (modes/career-dolomites.js, docs/DOLOMITES.md). Behind SW_FEATURES.dolomites
     Payment plans          half now and the rest by the day, one at a time (PLAN).
     Better gliders         the shop sells the Sport 3 and the Gecko after SPORT_CLASS's flights and hours in the air, and the open class gliders,
                            the Litespeed and the T3, after OPEN_CLASS's. After SENIOR's you are a hill instructor, with better pay
     Sponsor                the maker of the glider you fly on your first decent flight pays you to fly its wings (SPONSOR)
     The Tour               those competitions as a season with rivals: modes/tour.js, behind SW_FEATURES.tour
     Events                 the Wingman Weekend after WEEKEND_AT flights and again every few days (WEEKEND_EVERY), and competitions, which cost ENTRY and pay PRIZE;
                            each competition day you fly earns recognition (DAY_REC) on top of what the place at the end does (COMP_REC)
   A flight counts once it has left a ramp, at Lookout or Henson's Gap. The training hills count for none.

   Efficiency: how well your glider flies, 0 (the school's) to EFF_MOST (better than the same glider elsewhere in the game). Up to SAIL_PTS for the sail, which loses one
     every SAIL_H hours (a used glider comes with USED_H on it), and a point each for the speed base tube, the aero down tubes, the aero king post, a pod and a full face helmet.
     The wires picked in the workshop: thin ones a point more, thick ones a point less (WIRE_PTS), and the glider breaks sooner or later (src/sim/breakup.js).
     Less of it makes the glider sink more (worn, SINK); without a speed base tube the nose does not go down as far.

   This file is the rules and the save; src/ui/career-ui.js puts them on the screen, src/ui/career-cards.js has the words and pictures.
   To change the order or a lesson: STEPS. Limits, prices, wages, prizes, recognition: the tables below. Tasks: career-tasks.js.
   Saved on this device, in the game's store:
     career      see fresh()
     callsign    the pilot's name (ui/scoreboard-ui.js). Not part of the career: starting it again keeps it
     careerBack  your own menu picks while a career flight is on, put back when you leave (also after the page was closed mid-flight)
   Uses: app/shared.js (store), modes/lessons.js, modes/career-tasks.js, modes/career-alps.js, modes/career-rio.js, modes/career-moab.js, modes/career-valle.js, modes/career-dolomites.js, config/gliders.js (derivePolar), sim/day.js, sim/day-wind.js.
   Used by: config/gliders.js, sim/vg.js (worn), render/sails.js, modes/full-day.js, modes/comp.js, modes/lessons.js, app/run-state.js, app/main-loop.js, sim/launch.js, audio/audio.js,
     sim/tired.js, render/vario.js, render/day-light.js, ui/hud.js, ui/menus.js, ui/scoreboard-ui.js, ui/setup-area.js, ui/career-ui.js. */
(function () {
  'use strict';
  const MPH = 0.44704; // m/s

  // A lesson: which hill, the wind level (0 calm, 1 weak), whether only a landing on your feet passes it, and what the pilot is told to do
  const lesson = (name, hill, wind, feet, task) => ({ name, hill, wind, feet, task });
  const SMALL_HILL = [lesson('First flight', 'small', 0, true, 'Run it off, hands light, and land on your feet.')];
  const BIG_HILL = [
    lesson('From the big hill', 'big', 0, false, 'Fly straight at the middle barrel.'),
    lesson('90 left', 'big', 0, false, 'Turn to the barrel 90 degrees left.'),
    lesson('90 right', 'big', 0, false, 'Turn to the barrel 90 degrees right.'),
    lesson('S turn', 'big', 0, false, 'Turn 45 left, then 45 right.')
  ];
  // tasks: of a morning's upright flight and its prone one (career-tasks.js SCHOOL)
  const STEPS = [
    { site: 'hills', glider: 'alpha', tutorial: true, lessons: [...SMALL_HILL, ...BIG_HILL] },
    { site: 'lookout', glider: 'alpha', tasks: ['straight', 'bar'] },
    {}, // reserved for older saves that repeated the big hill on the Falcon
    { site: 'lookout', glider: 'falcon', tasks: ['falcon', 'turn360'] },
    { site: 'lookout', daily: true }
  ];
  const LESSON_EARLIER = 1; // h: career lessons begin at 7, the tutorial's own at 8 (src/modes/lessons.js)
  const ON_FEET = ['perfect', 'firm', 'runout'],
    DOWN = [...ON_FEET, 'wheels', 'flop']; // where a safe landing will do. A ground loop ('loop') is none

  /* When you may launch: with fewer than `flights` behind you, up to `wind` mph up the hill and until the hour `to`. The first row that fits counts;
     with more flights than the last row there is no limit. The evening, from the end of the midday hours (MIDDAY) on, is always open, in the same wind. */
  const LIMITS = [
    { flights: 4, wind: 4, to: 10 },
    { flights: 10, wind: 6, to: 11 },
    { flights: 20, wind: 8, to: 12 }
  ];
  const FIRST_AERO = ['wo1', 'wo3', 'monkey']; // the aerobatics tasks of flights AERO_AT to FREE_AT, in order
  const GUIDE_FLIGHTS = 10, // the instructor takes you to the field on your first flights (src/sim/school-ferry.js)...
    SOLO_AT = 4; // ...and after this many you may fly them all yourself
  const BEHIND = 1, // mph from behind at the most, as long as you have limits
    CALM = 0.5, // mph
    TEN_AT = 10, // flights before Dusty says how things work from here, and about thermals the flight after. Until then the landing field has no target (noTarget)
    SUKI_AT = 11, // ...before Suki comes over after a landing in the field, up to FREE_AT, and bets on the next one (after Dusty on spot landings: card 'spot')
    VARIO_AT = 18, // ...before he says to get a vario
    FREE_AT = 20, // ...before the open tasks begin, and any hour
    AERO_AT = 14, // ...before Joe comes over and his first wingovers are on the list (FIRST_AERO)
    CREW_AT = 22, // ...before the rest of the aero tasks, and the aerobatics crew flies with you
    WEEKEND_AT = 30, // ...before the first Wingman Weekend
    WEEKEND_EVERY = { closed: 4, open: 10 }, // days from the last day of one to day 1 of the next: until the competitions take you, and after
    MIDDAY = [12, 17], // hours in which you need all your own gear
    OVER = 15; // m over launch: flying over the ridge, which takes a parachute

  /* ---------- Payment plans ---------- */
  /* Buy a thing for half its price and pay off the rest, a part as each day ends (nextDay): over PLAN.short days up to PLAN.most $, over PLAN.long
     above it. One plan at a time. What a day's payment can't get is late, and is taken from the next money you earn (earn). Nothing is taken back, and
     a glider with something on it that isn't paid off can't be sold (sellPrice). */
  const PLAN = { most: 500, short: 7, long: 28 };
  const plansOn = () => !!(window.SW_FEATURES || {}).payPlans;
  // What a plan on a price comes to: { now, rest, days, each }
  function planTerms(price) {
    const now = Math.ceil(price / 2),
      days = price > PLAN.most ? PLAN.long : PLAN.short;
    return { now, rest: price - now, days, each: Math.ceil((price - now) / days) };
  }
  // The terms offered on a price, or null: you have a plan already, or not the first half
  function planFor(s, price, may = true) {
    if (!plansOn() || s.plan || !may || price < 2) return null;
    const terms = planTerms(price);
    return s.money >= terms.now ? terms : null;
  }
  const startPlan = (s, name, k, { rest, each }) => {
    s.plan = { name, k, left: rest, each, late: 0 };
  };
  // Takes $ of what is owed out of your money, as far as it goes, and returns what it took
  function payDown(s, most) {
    const paid = Math.max(0, Math.min(most, s.plan.left, s.money));
    s.money -= paid;
    s.plan.left -= paid;
    return paid;
  }
  // Money you earned. What is late comes out of it first
  function earn(s, pay) {
    s.money += pay;
    if (!s.plan || !s.plan.late) return;
    s.plan.late -= payDown(s, Math.min(s.plan.late, pay));
    if (s.plan.left <= 0) s.plan = null;
  }
  // A day ends: its payment, and whatever is late
  function chargePlan(s) {
    if (!s.plan) return;
    const due = Math.min(s.plan.left, s.plan.late + s.plan.each),
      paid = payDown(s, due);
    s.plan.late = due - paid;
    s.planDay = { day: s.day, name: s.plan.name, paid, late: s.plan.late, left: s.plan.left };
    if (s.plan.left <= 0) s.plan = null;
  }
  // Pays all that is left at once; returns whether you could
  const payOff = () =>
    change(s => {
      if (!s.plan || s.money < s.plan.left) return false;
      s.money -= s.plan.left;
      s.plan = null;
      return true;
    });

  /* ---------- Sites ---------- */
  const HENSONS = { flights: 20, price: 100 }; // flights behind you, and $ once
  // The trips. All five files answer the same questions (siteOf, todo, goal, ...): away(s) is the one you are on, while abroad(s)
  const Alps = SW.careerAlps,
    Rio = SW.careerRio,
    Moab = SW.careerMoab,
    Valle = SW.careerValle,
    Dolo = SW.careerDolomites,
    TRIPS = { alps: Alps, rio: Rio, moab: Moab, valle: Valle, dolomites: Dolo },
    tripTo = site => Object.values(TRIPS).find(t => t.isSite(site)), // the trip a launch belongs to
    far = site => !!tripTo(site),
    mountain = site => site === 'lookout' || site === 'hensons' || far(site),
    away = s => [Rio, Moab, Valle, Dolo].find(t => t.there(s)) || Alps,
    abroad = s => daily(s) && away(s).there(s),
    tripOn = s => Object.keys(TRIPS).find(k => TRIPS[k] === away(s)), // its key in TRIPS
    cupOn = s => away(s).cupOn(s); // a day of the Jungfrau Cup, or of the race at Valle de Bravo
  const sitesOpen = s =>
    !!(window.SW_FEATURES || {}).hensonsCareer && daily(s) && !(s.event && !s.event.over) && (!!s.hensons || s.flights >= HENSONS.flights);
  // Where the day is flown
  const siteOf = s =>
    s.event && !s.event.over && s.event.tour
      ? s.event.tour.site
      : abroad(s)
        ? away(s).siteOf(s)
        : s.site === 'hensons' && s.hensons && sitesOpen(s)
          ? 'hensons'
          : 'lookout';
  // May you still go to the other site today? Until your first flight of the day
  const siteOpen = s => s.flew !== s.day && (abroad(s) ? !cupOn(s) : sitesOpen(s) || Object.values(TRIPS).some(t => tripOpen(s, t)));
  const tripOpen = (s, trip = Alps) => daily(s) && !(s.event && !s.event.over) && trip.invited(s);
  // Is the day to start with the question? Once a day for a member, and once to tell you about it
  const sitePickDue = s =>
    siteOpen(s) &&
    (abroad(s) ? away(s).choice(s) && away(s).of(s).siteDay !== s.day : s.siteDay !== s.day && (!!s.hensons || !s.seen.hensons));
  const joinHensons = () =>
    change(s => {
      if (s.hensons || !sitesOpen(s) || s.money < HENSONS.price) return false;
      s.money -= HENSONS.price;
      s.hensons = 1;
      return true;
    });
  const pickSite = site =>
    change(s => {
      if (abroad(s)) {
        const trip = away(s),
          a = trip.of(s);
        if (!trip.open) return; // (one launch)
        if (trip.open(s, site)) a.site = site;
        a.siteDay = s.day;
        return;
      }
      s.site = site === 'hensons' && s.hensons ? 'hensons' : 'lookout';
      s.siteDay = s.day;
      s.seen.hensons = 1;
    });

  // To trip (a key of TRIPS), or home again: you land the next morning, rested. Returns whether you went
  const travel = (out, trip = 'alps') =>
    change(s => {
      if (!daily(s) || (s.event && !s.event.over) || (out && abroad(s))) return false;
      if (!(out ? TRIPS[trip] : away(s)).travel(s, out)) return false;
      nextDay(s);
      s.energy = Math.min(ENERGY.most, s.energy + REST.sleep);
      s.night = false;
      return true;
    });

  /* ---------- Energy ---------- */
  /* The training hills take none. Below `flight` you may not launch, and the closer to it the slower your hands get (src/sim/tired.js).
     per: s in the air that take one more. */
  const ENERGY = { most: 200, flight: 10, per: 600, work: 10 }, // work: an hour
    REST = { night: 60, sleep: 120, off: 200 }, // what you get back: up early, sleeping in until LATE, or the whole next day off
    NAP = 5, // an hour of rest at the flight park, waiting for the evening
    LATE = 12;
  const flightTakes = air => ENERGY.flight + Math.floor(air / ENERGY.per),
    canWork = (s, hours) => s.energy >= ENERGY.work * hours;
  // A day you flew on pays (dayPay) as it ends. s.flew: the last day with a flight or a lesson
  function nextDay(s) {
    if (s.flew === s.day) earn(s, dayPay(s));
    chargePlan(s);
    s.day++;
  }
  function recover(s, how) {
    s.energy = Math.min(ENERGY.most, s.energy + REST[how]);
    s.night = false;
    if (how === 'off') nextDay(s);
    if (how === 'sleep') s.late = s.day;
  }
  // The day is over. How you rest is picked before the next one (restPicks); a night nobody was asked about was an ordinary one
  function dayPasses(s) {
    if (s.night) recover(s, 'night');
    if (cupOn(s)) away(s).closeDay(s, earn); // (the day is scored)
    nextDay(s);
    s.night = true;
  }
  /* The ways to rest that you can pick now: [{ how, energy (what you will have) }], the most last. Empty when there is nothing to pick: an ordinary night
     fills you up, or the next day is one of a competition, which has no clock. An event waits for nobody, so it has no day off. */
  function restPicks() {
    const s = read();
    if (!s.night || s.energy + REST.night >= ENERGY.most) return [];
    const { site, event } = next();
    if (event && event !== 'wing') return [];
    return Object.keys(REST)
      .filter(how => how === 'night' || (how === 'sleep' ? mountain(site) : !event && !cupOn(s)))
      .map(how => ({ how, energy: Math.min(ENERGY.most, s.energy + REST[how]) }));
  }
  const rest = how => read().night && change(s => recover(s, how));
  // After sleeping in: may you launch as soon as you are up, or only once the midday hours are over?
  function lateLaunch() {
    const s = read(),
      f = next();
    return f.event || (f.daily && !limitsOf(s) && fullKit(s)) ? LATE : MIDDAY[1];
  }
  // What you have right now, also in the middle of a flight, whose time in the air already counts. Only at Lookout: the hills don't tire you
  function energyNow() {
    if (!current || !mountain(current.site)) return ENERGY.most;
    return Math.max(0, look().energy - (state === 'flying' ? FF.air / ENERGY.per : 0));
  }

  /* ---------- Money ---------- */
  const WAGE = { odd: 15, hill: 25 }, // $ an hour: for odd jobs, and as a hill instructor (senior)
    DAILY = { odd: 40, hill: 80 }, // $ for every day that passes (nextDay)
    SENIOR = { flights: 50, air: 10 }, // flights, and hours in the air, before you are a hill instructor
    SPORT_CLASS = { flights: 25, air: 3 }, // the same, before the shop sells you a Sport 3 or a Gecko
    OPEN_CLASS = { flights: 75, air: 15 }, // the same, before the shop sells you an open class glider (openWing)
    HOURS = [1, 2, 4, 8], // how long you can work at a time
    WORK_TO = 20, // no work after this hour
    ENTRY = 100,
    RIDE = 10, // back to the field when you land out
    TOW_AT = 5, // flights before the tug takes you
    /* The aerotows you can buy: ft is where the tug pilot lets go, over launch (from: 'launch') or over the landing field, and price in $ */
    TOWS = [
      { ft: 1000, from: 'launch', price: 10 },
      { ft: 3500, from: 'field', price: 20 }
    ],
    PRIZE = [1000, 500, 250];
  /* Every glider there is to fly, in the order of the shop: GL (its key in config/gliders.js), name, used (it comes with USED_H on the sail), and in $: price, sail (a new
     one put on). A tear costs a share of the price (TEAR). `about` is a word on it in the shop. parts: the share of PRICE that its parts cost. You can have one of each, and BOXES in all. */
  const SAILS = { falcon: 250, malibu: 300, sport: 700, gecko: 900, rx: 1600, t3: 1600 }, // $ for a new sail
    TEAR = [0.25, 0.4]; // the share of the glider's price that patching a small and a long tear costs
  const glider = (GL, name, used, price, about = '', parts = 1) => ({ GL, name, used, price, about, parts, sail: SAILS[GL] });
  const VG = 'Double surface, with VG',
    VG_MORE = 'Double surface, with a VG that does more: faster with it pulled',
    OPENS = 'Opens the open class tasks and competitions';
  const WINGS = {
    school: glider('falcon', "The school's Falcon", false, 0),
    usedFalcon: glider('falcon', 'Used Falcon', true, 100, '', 0.5),
    falcon: glider('falcon', 'Falcon', false, 300),
    usedMalibu: glider('malibu', 'Used Malibu', true, 150, '', 0.5),
    malibu: glider('malibu', 'Malibu', false, 450),
    usedSport: glider('sport', 'Used Sport 3', true, 400, VG),
    sport: glider('sport', 'Sport 3', false, 2000, VG),
    usedGecko: glider('gecko', 'Used Gecko', true, 700, VG_MORE),
    gecko: glider('gecko', 'Gecko', false, 2800, VG_MORE),
    usedRx: glider('rx', 'Used Litespeed', true, 1500, OPENS),
    rx: glider('rx', 'Litespeed', false, 4000, OPENS),
    usedT3: glider('t3', 'Used T3', true, 1500, OPENS),
    t3: glider('t3', 'T3', false, 4000, OPENS)
  };
  // Made hill instructor, and may buy the gliders above the Falcon? advanced: the open class ones too?
  const flown = (s, { flights, air }) => s.flights >= flights && s.air >= air * 3600,
    senior = s => flown(s, SENIOR),
    advanced = s => flown(s, OPEN_CLASS),
    wage = s => (senior(s) ? WAGE.hill : WAGE.odd),
    dayPay = s => (senior(s) ? DAILY.hill : DAILY.odd);
  const TOTAL = 3,
    owns = (s, k) => !!s.wings[k] && s.wings[k].broken < TOTAL, // have it, and it is not a wreck
    openWing = k => !!GLIDERS[WINGS[k].GL].open, // an open class glider: the Litespeed, the T3
    ownsRx = s => Object.keys(WINGS).some(k => openWing(k) && owns(s, k));
  // $. The speed base tube, the down tubes and the king post: partPrice says what one costs on a glider. FIX, the same on every glider: by crash tier, a tube (base or down), or the control frame (all three); a destroyed glider (tier TOTAL) can't be mended
  const FIX = [50, 150],
    SPARES = ['tube', 'frame'], // spare parts for a competition, by crash tier; each costs what that repair does (FIX)
    SPARE_MOST = 2, // of each that you can carry
    PRICE = {
      speed: 100,
      down: 100,
      king: 200,
      pod: 50,
      tenax: 300,
      helmet: 30,
      chute: 100,
      vario: 50,
      nav: 300,
      gloves: 20,
      pants: 30,
      jacket: 100
    },
    partPrice = (k, id) => PRICE[id] * WINGS[k].parts,
    RESALE = 0.5, // the share of the price of a glider and of its parts that you get when you sell it...
    SCRAP = 0.1; // ...and the share that one in need of mending still brings at the least
  const USED_H = 60, // hours on a used glider: 2 points are left of its sail
    PARTS = ['speed', 'down', 'king'],
    KIT = ['pod', 'helmet', 'chute'], // what midday and events ask for
    CLOTHES = ['gloves', 'pants', 'jacket'], // against the cold (src/sim/cold.js)
    WORN = [...KIT, ...CLOTHES, 'tenax', 'vario', 'nav']; // all you carry from glider to glider. nav: the vario with the thermal assistant
  /* What a soaring rated pilot starts with (skipSchool): a log of `flights` mountain flights and `air` hours, past the beginner's limits and enough to be
     sold a Sport 3 or a Gecko; the glider `wing`, used, with `h` hours on a sail drawn by chance (half its efficiency is left) and no parts; and no gear
     but `gear` */
  const SOARING = {
    flights: SPORT_CLASS.flights,
    air: SPORT_CLASS.air,
    wing: 'usedFalcon',
    h: 40,
    gear: ['pod', 'helmet', 'chute', 'vario']
  };
  const SAIL_PTS = 8,
    SAIL_H = 10, // hours of flight that cost a point
    WIRE_PTS = { thin: 1, heavy: -1 },
    TENAX_PTS = 2, // the Tenax 4, worn in place of the pod harness with its 1
    EFF_FULL = SAIL_PTS + PARTS.length + 2, // everything the shop sells for the race pod, on the wires a glider comes with
    EFF_MOST = EFF_FULL + TENAX_PTS - 1 + WIRE_PTS.thin;
  /* How much a glider sinks by its efficiency, times the game's own numbers: [slow, fast] (the induced and the parasite part), from none to EFF_FULL, and as much again for each point over it. In an event
     nobody has better than the game's own. dive: without a speed base tube this share of the steepest dive.
     The Alpha is the bottom of the ladder: from the ramp to the landing field at trim it has about 430 ft to spare, the school's Falcon 570 prone (enough for
     the whole box pattern and a landing), and a new one with everything 710. */
  const SINK = { none: [1.04, 1.08], full: [0.88, 0.8], dive: 0.85, upright: 0.16 }; // upright: m/s that hanging upright costs a Falcon

  /* ---------- Sponsorship ---------- */
  /* The maker of the glider you fly on your first decent flight (your own flying, a landing on your feet after SPONSOR.air) signs you. From then on
     every flight of yours on one of its gliders that ends safely pays: points for the flying, times 1 + recognition / SPONSOR.rec (up to twice that
     much recognition), and never more than SPONSOR.most dollars. */
  const SPONSOR = { air: 5 * 60, rec: 500, most: 40 };
  function sponsorPay(s, f) {
    const points =
      Math.min(6, f.air / 300) + // one for each 5 minutes
      Math.min(4, Math.max(0, f.over) / 152.4) + // for each 500 ft over launch
      Math.min(4, f.far / 1609) + // for each mile from it
      Math.min(3, f.tricks / 300) +
      (f.spot === null ? 0 : f.spot <= 15 ? 2 : f.spot <= 45 ? 1 : 0); // a spot landing
    return Math.min(SPONSOR.most, Math.round(points * (1 + Math.min(2 * SPONSOR.rec, s.xc + s.aero) / SPONSOR.rec)));
  }

  /* ---------- Recognition ---------- */
  const SPORT_AT = 180, // XC recognition that opens the sport class comps; winning a weekend does too
    WEEKEND_REC = [180, 140, 115, 95, 80, 70, 60, 50, 45, 40, 35], // by place, all eleven, with or without points
    LOSS = { out: 5, tree: [0, 10, 20, 40], total: 40 }, // XC recognition you lose: landing out, hitting a tree (by crash tier), any other crash that destroys the glider
    FULL_COMP = 5, // days of a comp that pays all of COMP_REC, below
    COMP_REC = { sport: [200, 120, 80], open: [300, 180, 120] }; // at the end of a competition; the rest: 25
  /* Each day of a competition you fly. For the flying: km of the course made, each 10 minutes in the air, each 1,000 ft of your highest point over launch,
     and making goal. For the standing: by your place on the day, all eleven. The open class gives OPEN times as much for both. */
  const DAY_REC = { km: 1, tenMin: 1, kft: 2, goal: 15, place: [40, 32, 26, 21, 17, 14, 12, 10, 9, 8, 7], OPEN: 1.5 };

  const fresh = () => ({
    rules: RULES,
    step: 0, // in STEPS
    lesson: 0,
    upright: false, // signed off to fly prone, this morning's step
    day: 1,
    flew: 0, // the last day you flew on
    solo: 0, // 1: you told the instructor to leave the bar alone
    sponsor: '', // the maker that pays you to fly its wings (GLIDERS maker)
    sponsorPaid: 0, // $ from them so far
    streak: 0, // landings on your feet in the field, one after the other
    flights: 0,
    tows: 0, // aerotows flown
    falconFlights: 0,
    spares: {}, // { tube, frame }: how many of each you carry
    money: 0,
    plan: null, // what you are still paying off: { name, k (the glider it is on, '' for gear), left ($), each ($ a day), late ($ of left that was missed) }
    planDay: null, // the last day it was charged: { day, paid, late }
    energy: ENERGY.most,
    night: false, // a day is over, and how you rest is still to be picked
    late: 0, // the day you slept in for
    xc: 0, // recognition
    aero: 0,
    done: {}, // tasks done: { key: 1 }
    disc: 0, // discovery points (src/modes/discovery.js)
    sights: {}, // places flown over: { key: 1 }
    shots: {}, // places whose photo has paid: { key: 1 }
    woke: 0, // the day you last woke up on in the van
    ate: null, // what you had from its stove: { day, eggs: 1, coffee: 1 }
    course: null, // the course picked among the open tasks
    hensons: 0, // 1: a member at Henson's Gap
    hensonsFlights: 0, // flown there
    alps: Alps.fresh(), // the trip to the Swiss Alps (modes/career-alps.js)
    rio: null, // the trip to Rio (modes/career-rio.js fresh), from your first mountain flight on
    moab: null, // the trip to Moab (modes/career-moab.js fresh), likewise
    valle: null, // the trip to Valle de Bravo (modes/career-valle.js fresh), likewise
    dolomites: null, // the trip to the Dolomites (modes/career-dolomites.js fresh), likewise
    site: 'lookout', // where you fly your days
    siteDay: 0, // the day you last picked it on
    kit: {}, // { pod, helmet, chute, vario, nav, gloves, pants, jacket }: 1 when you own it
    wings: { school: { h: 0, broken: 0 } }, // gliders you can fly: { h: hours on the sail, broken: crash tier to mend, torn: the sail's tear (TEARS), speed, down, king: 1 with that part, newSail: 1 once you replaced the sail, look: how you set it up (config/glider-setup.js) }
    fly: 'school', // the one you fly
    boxes: [], // your gliders by storage box (boxesOf)
    gigs: { day: 0, list: [] }, // the big jobs of that day (drawGigs)
    grounded: false, // caught over the ridge without a parachute
    event: null, // { kind: 'wing' | 'sport' | 'open', over: words on how it ended }
    ads: { seed: 0, set: -1, taken: 0, list: [] }, // the used gliders for sale on the office wall (ads)
    gift: 0, // 1 once the school's flights are behind you: then you got your first Falcon, if you had no glider (firstGlider)
    tour: null, // the seasons, your record against the others: modes/tour.js
    weekendEnd: 0, // the career day your last Wingman Weekend ended on; 0: none yet
    weekendWon: false,
    compsOpen: false, // competitions stay open once you had the recognition for them
    seen: {}, // cards read
    glassFlown: 0, // 1 once you were up in a glass-off with TEN_AT flights or more
    wxDone: {}, // the weather days of a new career that are behind you (modes/career-weather.js): { key: 1 }
    wxDays: {}, // ...and the career days you flew on each: { key: [days] }
    best: { air: 0, top: 0, dist: 0, tricks: 0 }, // in one flight: s, m above sea level, m, points
    bestDay: {}, // the day of the career each of them was flown on
    air: 0, // s, all flights
    navAir: 0 // s, flown with the thermal assistant vario: its level (sim/thermal-skill.js)
  });
  /* Saves of older builds have no `rules`.
     Before Build 566 a vario came for free after ten flights: who had it keeps a vario.
     Before Build 694 the hills had nine lessons (modes/lessons.js): the place in them is turned into the place among the five.
     Before Build 565 a save had one glider of each make, { used: 1 } when it was bought used, and called the aero down tubes `base`. */
  const RULES = 707,
    STILL = [0, 2, 5, 6, 7]; // the old lessons that are still here
  function upToDate(s) {
    if (s.rules >= RULES) return s;
    const old = !s.rules,
      nineHills = !(s.rules >= 694);
    s.rules = RULES;
    if (nineHills && s.step === 0) s.lesson = Math.min(STILL.filter(n => n < s.lesson).length, STILL.length - 1); // (the last one is always still to fly)
    if (!old) return s;
    if (s.flights >= TEN_AT) s.kit.vario = 1;
    for (const [k, w] of Object.entries(s.wings)) {
      if ('base' in w) {
        w.down = w.base;
        delete w.base;
      }
      if (!w.used) continue;
      const as = Object.keys(WINGS).find(q => WINGS[q].used && WINGS[q].GL === k);
      delete w.used;
      delete s.wings[k];
      s.wings[as] = w;
      if (s.fly === k) s.fly = as;
    }
    return s;
  }
  function read() {
    let found = null;
    try {
      const s = JSON.parse(store.get('career'));
      if (s && s.step >= 0 && s.step < STEPS.length) {
        // Old saves only counted mountain flights together. Assume two Alpha flights before the Falcon.
        if (s.falconFlights == null) s.falconFlights = s.step >= 3 ? Math.max(0, (s.flights || 0) - 2) : 0;
        if (s.step === 2) Object.assign(s, { step: 3, lesson: 0, upright: false });
        const save = { ...fresh(), ...upToDate({ ...fresh(), rules: 0, ...s }) },
          rental = save.wings.school;
        if (rental && rental.broken >= TOTAL) rental.broken = 0; // (totaled in an older build: the school has it in one piece again)
        found = save;
      }
    } catch (e) {
      /* a broken save starts over */
    }
    return found ? firstGlider(found) : fresh();
  }
  /* With the school's flights behind you, you are given your first Falcon: a used one with a bagged out sail (GIFT_H) and no parts, yours to fly, break
     or sell. Once in a career, and not to who already has a glider. During an event it waits for the end. */
  const GIFT_H = 80; // hours on its sail: no efficiency left in it
  function firstGlider(s) {
    if (s.gift || !daily(s) || (s.event && !s.event.over)) return s;
    s.gift = 1;
    if (Object.keys(s.wings).some(k => k !== 'school')) return s;
    s.wings = { ...s.wings, usedFalcon: { h: GIFT_H, broken: 0, gift: 1 } };
    take(s, 'usedFalcon');
    return s;
  }
  /* The hours of a competition day that is not a whole day, { from, to }, or null: the Jungfrau Cup and the race at Valle de Bravo fly the best soaring hours. The Tour's other
     comps have no clock at all (modes/comp.js), and the Wingman Weekend is a whole day: its landings are for the morning. */
  const compHours = () => {
    const s = look();
    return current && cupOn(s) && abroad(s) ? away(s).CUP.hours : null;
  };
  // Have you only ever had the school's Falcon and the bagged out one you were given, with its old sail?
  const firstWingOnly = () => Object.entries(look().wings).every(([k, w]) => k === 'school' || (!!w.gift && !w.newSail));
  // The same for looking only, for what is asked every frame
  let seenAs = null,
    seen = null;
  function look() {
    const raw = store.get('career');
    if (!seen || raw !== seenAs) {
      seenAs = raw;
      seen = read();
    }
    return seen;
  }
  let asked = false; // the browser, to keep this site's data (once a page)
  function write(s) {
    store.set('career', JSON.stringify(s));
    if (asked || !s.flights) return;
    asked = true;
    SW.saveRoom.keep();
  }
  const change = fn => {
    const s = read(),
      out = fn(s);
    write(s);
    return out;
  };
  // A retry counts too. Finish any remaining Falcon tasks during daily flying.
  const daily = s => !!STEPS[s.step].daily || (s.step === 3 && s.flights >= LIMITS[0].flights);

  // The tutorial's lessons that are built
  const built = () => (SW.lessons ? SW.lessons.LESSONS : []);
  // The lesson number in the tutorial (src/modes/lessons.js)
  const tutorNo = (step, i) => i + (step.first || 0);
  // A step's lessons; the built ones stand in for the placeholders. real: the tutorial's own
  const lessonsOf = step =>
    step.tutorial
      ? step.lessons.map((l, i) => {
          const b = built()[tutorNo(step, i)];
          return b ? lesson(b.name, b.hill, b.wind, !!b.feet, b.task) : l;
        })
      : step.lessons;

  let current = null; // the flight that is set up, null outside career mode. Kept as it is until the next one is set up

  /* ---------- What to fly next ---------- */
  // With TEN_AT flights behind you, the school tasks that are about flying out and finding lift come first,
  // and the first landing by the target, which Dusty has just explained
  const FROM_TEN = ['look', 'spot150', 'lift', 'circle', 'six', 'climb150'];
  // Is the aerobatics crew's first task open? (a career that met Joe earlier, before Build 809, keeps it)
  const metJoe = s => s.flights >= AERO_AT || !!s.seen.aero;
  // What limits you now. A weather day of a new career allows more (modes/career-weather.js)
  function limitsOf(s) {
    const l = LIMITS.find(q => s.flights < q.flights) || null,
      day = SW.careerWeather.today();
    return l && day ? { ...l, wind: Math.max(l.wind, day.wind), to: Math.max(l.to, day.to) } : l;
  }
  /* How hard a crosswind lifts a wing on your launch run, x (sim/launch.js launchControl). While you have limits you feel only a share of it (EASE),
     so that a run with a late lean or none still gets away. 1: all of it, as outside career mode. The training hills keep all of it too */
  const EASE = 0.25;
  const launchEase = () => (current && current.lesson === undefined && limitsOf(look()) ? EASE : 1);
  // Greg's first cross-country flight: after his talk, and never before your limits end
  const hillsDue = s => !!s.seen.xc && !s.done.hills && s.flights >= FREE_AT;
  // Is it a day on which you keep the bar, however new you are?
  const barDay = () => !!(SW.careerWeather.today() || {}).bar;
  // Does the instructor fly you to the field on the next flight?
  const guidedNext = s => s.flights < GUIDE_FLIGHTS && !s.solo && !barDay();
  // May you tell the instructor to leave the bar alone (or to take it again)? From your fifth mountain flight
  const soloChoice = s => daily(s) && s.flights >= SOLO_AT && s.flights < GUIDE_FLIGHTS && !barDay();
  /* On your first TEN_AT mountain flights nothing is about the landing field's target: get there and land safely is the job. The rings are not drawn
     (world/worlds/lookout.js), the results don't count them (sim/free-score.js) and no task asks for them. Then Dusty explains them (card 'spot') */
  const noTarget = s => s.flights < TEN_AT;
  // The side jobs that count on the next flight
  const extrasOf = s =>
    STEPS[s.step].lessons
      ? []
      : SW.careerTasks.EXTRA.filter(
          t => !s.done[t.key] && !(t.solo && guidedNext(s)) && (!t.met || s.seen[t.met]) && !(t.target && noTarget(s))
        );
  // Tasks that the next flight can do
  function tasksOf(s) {
    const T = SW.careerTasks,
      step = STEPS[s.step];
    if (s.event || step.lessons) return [];
    if (abroad(s)) return away(s).todo(s);
    if (step.tasks) return [T.get(step.tasks[s.upright ? 1 : 0])];
    // A new pilot's first crosswind has a task of its own (modes/career-weather.js)
    const day = SW.careerWeather.today();
    if (day && day.task && !s.done[day.task] && s.flights < TEN_AT) return [T.get(day.task)];
    // After Greg's talk the training hills come first: no other XC task until you have landed there
    if (hillsDue(s) && siteOf(s) === 'lookout') return [T.HILLS_TASK, ...openTasks(s).filter(t => t.kind === 'aero')];
    if (guidedNext(s) && likeOf(WINGS[s.fly].GL) === 'falcon') {
      const [t] = T.GUIDED.filter(q => !s.done[q.key]);
      if (t) return [t];
    }
    if (s.flights < FREE_AT) {
      const left = T.SCHOOL.filter(t => !s.done[t.key] && !(t.target && noTarget(s)) && !STEPS.some(q => (q.tasks || []).includes(t.key))),
        rank = t => FROM_TEN.indexOf(t.key) + 1 || FROM_TEN.length + 1;
      if (s.flights >= TEN_AT) left.sort((a, b) => rank(a) - rank(b));
      // (once you know the aerobatics crew, their first wingovers count on top of the school task, one at a time)
      const aero = !metJoe(s) ? [] : T.OPEN.filter(t => FIRST_AERO.includes(t.key) && !s.done[t.key] && told(s, t)).slice(0, 1);
      return [...left.slice(0, 1), ...aero];
    }
    return openTasks(s);
  }
  // Every open task that is unlocked and not done; none before FREE_AT
  const openTasks = s =>
    s.flights < FREE_AT
      ? []
      : SW.careerTasks.OPEN.filter(
          t =>
            !s.done[t.key] &&
            told(s, t) &&
            (!t.site || t.site === siteOf(s)) &&
            (!t.after || s.done[t.after]) &&
            (!t.rx || ownsRx(s)) &&
            (t.kind !== 'aero' || s.flights >= CREW_AT || (metJoe(s) && FIRST_AERO.includes(t.key)))
        );
  // The course among them that is flown: the one you picked, else the first
  function courseOf(s) {
    const all = tasksOf(s).filter(t => t.course && (!t.rx || (openWing(s.fly) && owns(s, s.fly))));
    return all.find(t => t.course === s.course) || all[0] || null;
  }
  // The monkey bar's tasks wait until Joe has told you about it (CARDS)
  const told = (s, t) => !t.key.startsWith('monkey') || !!s.seen.monkey;
  const EVENTS = { wing: 'Wingman Weekend', sport: 'Sport class competition', open: 'Open class competition' };

  const eventName = e => (e.tour ? SW.tour.stopOf(e).name : EVENTS[e.kind]);

  /* The flight the save asks for: { site, glider (its key in GLIDERS), step, day, title, task }. A lesson also has lesson, hill, wind, feet, real (the tutorial's own), tutor (its number there), from (which of them is number 1 here);
     a flight at Lookout upright and apron (what you wear), daily, event. */
  function next() {
    const s = read(),
      step = STEPS[s.step];
    if (step.lessons) {
      const glider = step.glider === 'alpha' ? 'Alpha' : 'Falcon',
        list = lessonsOf(step),
        n = Math.min(s.lesson, list.length - 1);
      return {
        ...list[n],
        real: !!step.tutorial && tutorNo(step, n) < built().length,
        tutor: tutorNo(step, n),
        from: step.first || 0,
        site: step.site,
        glider: step.glider,
        upright: false, // (at the hills everybody is upright anyway: uprightOnly)
        lesson: n,
        step: s.step,
        day: s.day,
        title: `Training hills, ${glider}: lesson ${n + 1} of ${list.length}, ${list[n].name}`
      };
    }
    const at = { site: siteOf(s), step: s.step, day: s.day, hill: null, upright: false, apron: !s.kit.pod };
    if (s.event && !s.event.over) return { ...at, glider: WINGS[s.fly].GL, event: s.event.kind, title: eventName(s.event), task: '' };
    const [task] = tasksOf(s);
    if (step.tasks) {
      // The school's glider for these flights, until you have bought one of your own: that one is flown from the very next launch
      const glider = daily(s) || s.fly !== 'school' ? WINGS[s.fly].GL : step.glider;
      return {
        ...at,
        glider,
        daily: daily(s),
        upright: !s.upright && step.glider !== 'falcon', // (the first Falcon flight is flown prone)
        apron: !s.kit.pod,
        title: `Flight ${s.flights + 1}, ${glider === 'alpha' ? 'Alpha' : 'Falcon'}: ${s.upright || step.glider === 'falcon' ? 'prone' : 'upright, in the apron'}`,
        task: task.text
      };
    }
    return {
      ...at,
      glider: WINGS[s.fly].GL,
      daily: true,
      title:
        cupOn(s) && abroad(s)
          ? `${away(s).CUP.name}, day ${away(s).of(s).cup.days.length + 1} of ${away(s).CUP.days}, ${away(s).SITES[at.site].name}`
          : `Flight ${s.flights + 1}${at.site === 'hensons' ? ' at Henson\u2019s Gap' : abroad(s) ? `, ${away(s).SITES[at.site].name}` : ''}`,
      task: s.flights >= FREE_AT ? '' : task ? task.text : 'You have done all the school tasks. Fly as you like.'
    };
  }

  // Forget one step's progress and go to the next one
  function advance(s) {
    Object.assign(s, { step: s.step === 1 ? 3 : s.step + 1, lesson: 0, upright: false });
  }

  /* The flight that was set up is over. state: 'landed', 'crashed'...; landKind: S.landKind (sim/landing.js, sim/hill-flight.js).
     lessonPassed: what the tutorial said about one of its own lessons.
     Returns { passed, note, more, button }: what the results say, what they keep behind DETAILS, and for a lesson the words of the button that flies on. */
  function judge(state, landKind, lessonPassed) {
    if (!current) return null;
    const s = read(),
      step = STEPS[s.step];
    if (s.step !== current.step) return null; // (flown again after it moved you on: it counts for nothing)
    if (step.lessons) return judgeLesson(s, step, state, landKind, lessonPassed);
    return judgeFlight(s, step, state, landKind);
  }
  function judgeLesson(s, step, state, landKind, lessonPassed) {
    const feet = state === 'landed' && ON_FEET.includes(landKind),
      passed = current.real ? !!lessonPassed : state === 'landed' && (current.feet ? feet : DOWN.includes(landKind));
    if (!passed) {
      const down = state === 'landed' && (current.feet ? feet : DOWN.includes(landKind)); // (then the tutorial says what was wrong)
      return { passed, note: down ? '' : current.feet ? 'Land on your feet to pass.' : 'Land it safely to pass.', button: 'TRY AGAIN' };
    }
    s.lesson = Math.max(s.lesson, current.lesson + 1);
    s.flew = s.day;
    const done = s.lesson >= step.lessons.length;
    if (done) {
      advance(s);
      dayPasses(s); // (the lessons fill a morning)
    }
    write(s);
    return {
      passed,
      note: `${done ? `$${dayPay(s)} for the day. ` : ''}Next: ${next().title}.`,
      button: done ? 'TO LOOKOUT' : 'NEXT LESSON'
    };
  }
  /* A pilot who has a rating skips all the training (src/scenes/great-day.js asks): the hills and the school's flights at Lookout, two on the Alpha and
     two on the Falcon. The save is as if each had been passed, a day for each of the three steps, so daily flying is next. seen.rated: how you got there.
     soaring: a soaring rated pilot (SOARING), else a rating with nothing more */
  function skipSchool(soaring) {
    change(s => {
      if (STEPS[s.step].site !== 'hills') return;
      const school = STEPS.filter(step => step.tasks);
      for (const key of school.flatMap(step => step.tasks)) {
        const t = SW.careerTasks.SCHOOL.find(q => q.key === key);
        s[t.kind] += t.rec;
        s.money += t.pay;
        s.done[key] = 1;
        s.flights++;
      }
      s.falconFlights = school.filter(step => step.glider === 'falcon').flatMap(step => step.tasks).length;
      s.step = STEPS.findIndex(step => step.daily);
      for (let day = 0; day <= school.length; day++) {
        s.flew = s.day;
        dayPasses(s); // (the hills' morning, then one for each glider)
      }
      for (const key of ['welcome', 'h1', 'h2', 'rated']) s.seen[key] = 1; // (cards about the hills)
      // A rated pilot flies the whole flight, and is not asked who flies to the field (TASKS can still hand the bar to the instructor)
      s.solo = s.seen.solo = 1;
      store.set('lessons', String(built().length)); // (the hills' own page ticks them all)
      if (soaring === true) rateSoaring(s);
      s.headStart = { flights: s.flights, air: s.air, day: s.day }; // (not flown by you: linking two devices leaves it out, src/services/career-link.js)
    });
  }
  // The soaring rated pilot's log, gear and glider, on a save that is past the school
  function rateSoaring(s) {
    const { wing: k, h } = SOARING;
    s.flights = SOARING.flights;
    s.air = SOARING.air * 3600;
    for (const id of SOARING.gear) s.kit[id] = 1;
    s.wings = { ...s.wings, [k]: { ...newWing(k), h, paint: SW.gliderSetup.randomSail(WINGS[k].GL, U.makeRand(Date.now() % 1e9)) } };
    take(s, k);
    s.gift = 1; // (no free Falcon: you have a glider)
    // (cards about what this pilot knows or already has. Jordan and Joe still say hello: docs/CAREER-TIMELINE.md)
    for (const key of ['spot', 'ten', 'thermals', 'vario', 'free']) s.seen[key] = 1;
    for (const key of ['xLog10', 'xHour1']) s.done[key] = 1; // (side jobs about a log this one has: not paid)
  }
  /* Down on a field that is not the landing field, and not at a course's goal? On the landing field: up to OUT_M times as far out from its middle as its edge. */
  const OUT_M = 1.3;
  function landedOut() {
    if (!current || !mountain(current.site) || SW.xc.reachedGoal || !landArea()) return false;
    if (far(current.site)) return !tripTo(current.site).fieldAt(S.pos.x, S.pos.z); // (either valley's field will do, and all of the beach)
    return E.world.lzM(S.pos.x, S.pos.z) > OUT_M;
  }
  const ON_GROUND = ['ground', 'belly', 'whack', 'balloon', 'lawndart']; // crashes that are a bad landing
  /* What a tree does to the glider, a crash tier: 1 a tube, 2 the control frame, 3 destroyed. A matter of luck, worse the faster you hit it.
     v: m/s; the chances of the first two at TREE_V[0] and at TREE_V[1], the rest is a destroyed glider. */
  const TREE_V = [8, 18],
    TREE_ODDS = [
      [0.6, 0.3],
      [0.15, 0.35]
    ];
  /* What it does to the sail: 0 nothing, 1 a small tear, 2 a long one, 3 it takes a new sail. The chances of the first three at TREE_V[0] and at TREE_V[1]. */
  const TEAR_ODDS = [
      [0.5, 0.3, 0.15],
      [0.2, 0.25, 0.3]
    ],
    TEARS = ['', 'A small tear in the sail', 'A long tear in the sail', 'The sail is torn beyond mending'];
  function treeTear(v) {
    const fast = U.smooth(TREE_V[0], TREE_V[1], v);
    let luck = Math.random(),
      tear = 0;
    while (tear < 3 && (luck -= TEAR_ODDS[0][tear] + (TEAR_ODDS[1][tear] - TEAR_ODDS[0][tear]) * fast) >= 0) tear++;
    return tear;
  }
  let tear = 0; // of the crash into a tree that is not judged yet
  function treeTier(v) {
    tear = treeTear(v);
    const fast = U.smooth(TREE_V[0], TREE_V[1], v),
      [tube, frame] = [0, 1].map(i => TREE_ODDS[0][i] + (TREE_ODDS[1][i] - TREE_ODDS[0][i]) * fast),
      luck = Math.random();
    return luck < tube ? 1 : luck < tube + frame ? 2 : TOTAL;
  }
  // How well the thermal assistant circles, 1 to 4; 0 without its vario
  const thermalLevel = s => (s.kit.nav ? SW.thermalSkill.ofHours(s.navAir / 3600) : 0);
  // Suki, a new pilot too: 'hello' with her bet, 'beaten' by the flight that just ended, 'not yet', or ''
  const feetOff = f => Math.round(f.spot / 0.3048); // ft from the target
  function sukiSays(s, f, extras) {
    if (!f.landed || f.spot === null || !current.daily || s.event || landedOut()) return '';
    if (extras.some(t => t.key === 'xSuki')) return s.done.xSuki ? 'beaten' : 'not yet';
    return !s.seen.suki && !abroad(s) && !!s.seen.spot && s.flights >= SUKI_AT && s.flights < FREE_AT ? 'hello' : '';
  }
  function judgeFlight(s, step, state, landKind) {
    const f = SW.careerTasks.sum(state, landKind),
      tier = state === 'crashed' ? S.crashTier || 0 : 0,
      torn = state === 'crashed' && S.hitTree && tier < TOTAL ? tear : 0,
      notes = [],
      small = []; // what the results keep behind DETAILS
    tear = 0;
    f.streak = f.feet && f.spot !== null ? s.streak + 1 : 0;
    const tasks = tasksOf(s),
      ferried = !current.towed && guidedNext(s) && (current.glider === 'alpha' || likeOf(current.glider) === 'falcon'),
      done = f.air > 0 ? tasks.filter(t => t.test(f)) : [],
      extras = f.air > 0 ? extrasOf(s) : [];
    if (f.air > 0) {
      const takes = Math.min(s.energy, flightTakes(f.air));
      s.energy -= takes;
      small.push(`-${takes} energy, ${s.energy} left.`);
      s.flew = s.day;
      Moab.count(s, current.glider); // (before Rio's: an older save's points come from that count)
      Valle.count(s, current.glider);
      Dolo.count(s, current.glider);
      Rio.count(s, current.glider); // (before s.flights: what an older save has flown is worked out from it)
      s.flights++;
      if (current.site === 'hensons') s.hensonsFlights++;
      if (Alps.isSite(current.site)) Alps.flew(s, current.site, f);
      if (Rio.isSite(current.site)) Rio.flew(s, current.site, f);
      if (Moab.isSite(current.site)) Moab.flew(s, current.site, f);
      if (Valle.isSite(current.site)) Valle.flew(s, current.site, f);
      if (Dolo.isSite(current.site)) Dolo.flew(s, current.site, f);
      if (likeOf(current.glider) === 'falcon') s.falconFlights++;
      s.air += f.air;
      s.streak = f.streak;
      Object.assign(f, { logged: s.flights, logAir: s.air });
      if (SW.day.on && SW.day.now.glass > 0.3 && s.flights > TEN_AT) s.glassFlown = 1;
      if (SW.day.on) SW.careerWeather.flown(s);
      if (s.kit.nav) {
        const was = thermalLevel(s);
        s.navAir += f.air;
        const now = thermalLevel(s);
        if (now > was) notes.push(`Thermal assistant level ${now}! ${SW.thermalSkill.LEVELS[now - 1].does}`);
      }
      for (const k of ['air', 'top', 'dist', 'tricks'])
        if (f[k] > s.best[k]) {
          s.best[k] = f[k];
          s.bestDay[k] = current.day;
        }
      if (current.daily || current.event) s.wings[s.fly].h += f.air / 3600;
    }
    const first = done.filter(t => !s.done[t.key]); // (for those who say well done: ui/talk-words.js)
    const wasLate = (s.plan && s.plan.late) || 0; // (before this flight's pay)
    for (const t of done) {
      if (!s.done[t.key]) {
        s[t.kind] += t.rec;
        earn(s, t.pay);
        notes.push(`${t.name}: done, +${t.rec} ${KIND_NAME[t.kind]} recognition and $${t.pay}.`);
      } else notes.push(`${t.name}: done.`);
      s.done[t.key] = 1;
    }
    for (const t of extras.filter(q => q.test(f))) {
      earn(s, t.pay);
      s.done[t.key] = 1;
      notes.push(`${t.name}: done, $${t.pay}.`);
    }
    if (f.air > 0 && abroad(s) && cupOn(s)) notes.push(away(s).cupFlight(s, f));
    const suki = sukiSays(s, f, extras);
    if (suki === 'not yet') notes.push(`Not closer than Suki yet: you ${feetOff(f)} ft, she ${SW.careerTasks.SUKI_FT} ft.`);
    let signed = '';
    // Your sponsor: not on a school flight, nor one the instructor flew part of
    if (f.air > 0 && f.landed && !ferried && (current.daily || current.event)) {
      const { maker } = GLIDERS[current.glider];
      if (!s.sponsor && f.feet && f.air >= SPONSOR.air) s.sponsor = signed = maker;
      const pay = s.sponsor === maker ? sponsorPay(s, f) : 0;
      if (pay) {
        earn(s, pay);
        s.sponsorPaid += pay;
        small.push(`${maker} pays you $${pay} for that flight.`);
      }
    }
    if (step.tasks && !current.event) {
      if (!done.length) notes.push(`Not yet: ${tasks[0].text}`);
      else if (!s.upright) {
        s.upright = true;
        notes.push(step.glider === 'alpha' ? 'Signed off: your next flight is prone.' : 'Signed off: one more on the Falcon.');
      } else {
        advance(s);
        if (step.glider === 'alpha') notes.push('Next up, the Falcon at Lookout.');
      }
      if (!current.daily) {
        if (daily(s)) notes.push('Your first full day is next.');
        if (daily(s) || s.step !== current.step || s.energy < ENERGY.flight) dayPasses(s);
      }
    }
    if (current.daily || current.event) {
      const spare = useSpare(s, tier);
      current.spared = !!spare; // (src/ui/menus.js: then the break costs no day)
      if (spare) notes.push(`Your spare ${SPARE_NAME[spare]} mends the glider overnight, so you miss no day for it.`);
      else if (tier) {
        s.wings[s.fly].broken = Math.max(s.wings[s.fly].broken, tier);
        notes.push(
          tier >= TOTAL ? `The glider is totaled. ${newOne(s)}` : `${BROKEN[tier]}: ${costs(fixPrice(s, s.fly))} to fix in the ${garage()}.`
        );
      }
      if (torn) {
        s.wings[s.fly].torn = Math.max(s.wings[s.fly].torn || 0, torn);
        notes.push(`${TEARS[torn]}: ${costs(tearPrice(s, s.fly))} for ${torn < 3 ? 'a patch' : 'a new one'} in the ${garage()}.`);
      }
      const out = (state === 'landed' || (state === 'crashed' && ON_GROUND.includes(crashCause))) && f.air > 0 && landedOut(),
        tree = state === 'crashed' && S.hitTree,
        loss = tree ? LOSS.tree[tier] : Math.max(out && !s.seen.xc ? LOSS.out : 0, tier >= TOTAL ? LOSS.total : 0); // (after Greg's talk, landing out is cross-country)
      if (out) {
        s.money -= RIDE;
        notes.push(`You landed out: $${RIDE} for the ride back${s.money < 0 ? ', which you owe until you work' : ''}.`);
      }
      if (s.xc >= SPORT_AT) s.compsOpen = true;
      const lost = Math.min(s.xc, loss);
      s.xc -= lost;
      if (lost) notes.push(`-${lost} XC recognition.`);
      if (SW.career.noChute(f.over)) {
        s.grounded = true;
        notes.push(
          `You were seen flying above the ridge without a parachute, so you are grounded until you have one ($${chuteCost(s)}). Go to launch and you can buy it right there.`
        );
      }
      const school = tasks.filter(t => !FIRST_AERO.includes(t.key)); // (the wingovers on top can wait: no 'not yet' for them)
      if (!step.tasks && !s.event && !abroad(s) && !done.length && school.length === 1) notes.push(`Not yet: ${school[0].text}`);
    }
    const toPlan = wasLate - ((s.plan && s.plan.late) || 0);
    if (toPlan > 0) notes.push(`$${toPlan} of your pay went to your payment plan.`);
    write(s);
    const seen = SW.discovery.words();
    if (seen) small.push(seen);
    return { passed: done.length > 0, note: notes.join(' '), more: small.join(' '), first, signed, suki, off: feetOff(f) };
  }
  /* ---------- Discovery (src/modes/discovery.js) ---------- */
  const PHOTO_PAY = 5; // $ for the first photo of a place
  // Both write at once, and are true the first time only
  const discover = (key, points) => {
    if (look().sights[key]) return false;
    change(s => {
      s.sights = { ...s.sights, [key]: 1 };
      s.disc += points;
    });
    return true;
  };
  const photoPay = key => {
    if (look().shots[key]) return false;
    change(s => {
      s.shots = { ...s.shots, [key]: 1 };
      earn(s, PHOTO_PAY);
    });
    return true;
  };
  const SPARE_NAME = { tube: 'tube', frame: 'control frame' };
  // In a competition a spare part mends a broken tube or control frame at once. Uses it up, and returns which; null: you had none to fit
  function useSpare(s, tier) {
    const part = SPARES[tier - 1];
    if (!part || !inEvent(s) || s.event.kind === 'wing' || !(s.spares || {})[part]) return null;
    s.spares[part]--;
    return part;
  }
  const KIND_NAME = { xc: 'XC', aero: 'aero' },
    BROKEN = ['', 'A broken tube', 'A broken control frame', 'The glider is destroyed'];

  // What to do about a destroyed glider
  const newOne = s =>
    onWeekend(s) && s.fly !== 'school'
      ? `Take the school’s rental Falcon in the ${garage()}.`
      : yours(s).length
        ? `Take another one in the ${garage()}, or buy one.`
        : `Take the school’s rental Falcon in the ${garage()}, or buy a new one.`;

  /* ---------- May you launch? ---------- */
  const lent = () => !!(SW.careerWeather.today() || {}).reserve; // the school's parachute, on some weather days
  // $ until you have a parachute: it goes on a harness of your own
  const chuteCost = s => (s.kit.pod ? 0 : PRICE.pod) + PRICE.chute;
  const fullKit = s => KIT.every(k => s.kit[k]) && s.fly !== 'school';
  const _air = {};
  /* Is it the hour that keeps you on the ground? { words, gear: it is your gear that is missing for midday }, or null. The evening, from
     MIDDAY[1] on, is open to everybody, in the wind they may fly in. */
  function hoursShut(s, hour) {
    const l = limitsOf(s);
    if (l && hour >= l.to && hour < MIDDAY[1])
      return {
        gear: false,
        words: `Flight ${s.flights + 1}: no launches from ${SW.day.text(l.to)} to ${SW.day.text(MIDDAY[1])}. Work, or rest until then.`
      };
    const day = SW.careerWeather.today(),
      signedOff = !!(day && day.midday && l && hour < l.to);
    if (hour >= MIDDAY[0] && hour < MIDDAY[1] && !fullKit(s) && !signedOff)
      return {
        gear: true,
        words: `Midday air takes your own glider, a pod, a full face helmet and a parachute. Fly before ${SW.day.text(MIDDAY[0])}${l ? '' : ` or after ${SW.day.text(MIDDAY[1])}`}.`
      };
    return null;
  }
  // The same, only when the hour is the first thing in the way
  function timeShut() {
    const why = stop(SW.fullDay.towDay() ? 0 : null),
      shut = why && hoursShut(look(), SW.day.hour);
    return shut && shut.words === why ? shut : null;
  }
  // Rest at the flight park until the hour `till`, without ending the day. Returns the hours it takes (the caller moves the clock on)
  function nap(till) {
    const hours = till - SW.day.hour + 1e-6; // (never a hair before it)
    if (!(hours > 0)) return 0;
    change(s => (s.energy = Math.min(ENERGY.most, s.energy + Math.round(NAP * hours))));
    return hours;
  }
  // An hour or more of rest in the van. Returns the energy it gave (the caller moves the clock on)
  const restFor = hours =>
    change(s => {
      const had = s.energy;
      s.energy = Math.min(ENERGY.most, had + Math.round(NAP * hours));
      return s.energy - had;
    });

  /* ---------- The van you live in (src/ui/van-home.js) ---------- */
  // What the stove makes, each once a day: name, price ($), energy, hours it takes
  const FOOD = {
    eggs: { name: 'Eggs and potatoes', price: 6, energy: 20, hours: 1 / 3 },
    coffee: { name: 'Coffee', price: 2, energy: 10, hours: 1 / 6 }
  };
  const eaten = (s, key) => !!s.ate && s.ate.day === s.day && !!s.ate[key];
  // Eat or drink it; false when you had it today or can't pay
  const eat = key =>
    change(s => {
      const { price, energy } = FOOD[key];
      if (eaten(s, key) || s.money < price) return false;
      if (!s.ate || s.ate.day !== s.day) s.ate = { day: s.day };
      s.ate[key] = 1;
      s.money -= price;
      s.energy = Math.min(ENERGY.most, s.energy + energy);
      return true;
    });
  // True once a day: you wake up in it
  const wakes = () => !compHours() && look().woke !== look().day && change(s => ((s.woke = s.day), true));
  // Where you mend, change and buy things
  const garage = () => (SW.vanHome && SW.vanHome.on() ? 'van' : 'shop');

  /* Why you may not launch right now: { kind, words }, or null when you may. kind: 'tired', 'wing' (the glider), 'grounded', 'hours', 'money' (for a
     tow), 'behind' or 'wind'. In an event the air is your own
     call; the Wingman Weekend still asks for a glider in one piece, as its days leave time to work and to repair (a competition's don't). */
  /* tow: the number of the aerotow asked about (TOWS), null for the ramp. A tow leaves the mountain's wind behind, but not a wind that is
     too strong for a new pilot (on a north or south day the wind limits don't count at all). */
  function blocked(tow = SW.fullDay.towDay() ? 0 : null) {
    if (!current || (current.event && current.event !== 'wing') || !mountain(current.site) || !SW.day.on) return null;
    const s = look(),
      hour = SW.day.hour,
      no = (kind, words) => ({ kind, words });
    if (s.energy < ENERGY.flight)
      return no('tired', `Too tired: a flight takes ${ENERGY.flight} energy, you have ${s.energy}. End the day and rest.`);
    const wing = s.wings[s.fly],
      { speed, from } = SW.dayWind.atLaunch(_air),
      head = (speed * Math.cos((from * Math.PI) / 180)) / MPH,
      l = limitsOf(s);
    if (!goesHere(s, s.fly))
      return no(
        'wing',
        `No ${WINGS[s.fly].GL === 'malibu' ? 'Malibu' : 'Falcon'} off this cliff. Take another glider, or fly home in the morning.`
      );
    if (wing.broken >= TOTAL) return no('wing', `Totaled. ${newOne(s)}`);
    const rental = s.fly !== 'school' && mayFly(s, 'school') ? ' Or take the school’s Falcon there.' : '';
    if (wing.broken) return no('wing', `Broken: fix the glider in the ${garage()} first (${costs(fixPrice(s, s.fly))}).${rental}`);
    if (wing.torn)
      return no(
        'wing',
        `Torn: ${wing.torn < 3 ? 'patch the sail' : 'buy a new sail'} in the ${garage()} first (${costs(tearPrice(s, s.fly))}).${rental}`
      );
    if (current.event) return null;
    if (s.grounded)
      return no('grounded', `Grounded: you flew above the ridge without a parachute. Get one ($${chuteCost(s)}), and you can fly again.`);
    const shut = hoursShut(s, hour);
    if (shut) return no('hours', shut.words);
    // (a north or south day: the mountain is shut whatever it blows, and the tug flies from the landing field)
    if (tow !== null) {
      const { price } = TOWS[tow];
      if (s.money < price) return no('money', `A tow costs $${price}: work first.`);
      if (SW.fullDay.towDay()) return null; // (the mountain is shut whatever it blows, and the tug flies along the field)
    } else if (l && head < -BEHIND) return no('behind', 'Wind from behind: wait until it turns.');
    if (l && speed > Math.max(CALM, l.wind) * MPH) return no('wind', `Too windy for flight ${s.flights + 1}: ${l.wind} mph at the most.`);
    return null;
  }

  /* The air at launch that the ramp itself warns of (launchWindGrade in sim/launch.js), for a pilot who may launch all the same: { kind, words }
     like blocked(), or null. kind: 'tail', 'cross' or 'strong'. It is said at the set-up area, before the walk to the ramp; you may still go. */
  const ROUGH = { side: 60, least: 1.5, strong: 9 }; // degrees off and m/s from there: a strong cross; m/s: more is gusting
  function warned() {
    if (!current || current.event || !mountain(current.site) || !SW.day.on || SW.fullDay.towDay() || blocked()) return null;
    const { speed, from } = SW.dayWind.atLaunch(_air),
      head = speed * Math.cos((from * Math.PI) / 180),
      mph = Math.round(speed / MPH);
    if (head < 0 && SW.tailLaunch.grade(-head) === 'no')
      return { kind: 'tail', words: `The wind is ${mph} mph from behind: the wing won\u2019t fly off the edge.` };
    if (head >= 0 && (!SW.dayWind.launchable() || (Math.abs(from) >= ROUGH.side && speed > ROUGH.least)))
      return {
        kind: 'cross',
        words: `The wind is ${mph} mph and across, from the ${from > 0 ? 'right' : 'left'}: it will lift a wing on the run.`
      };
    if (speed > ROUGH.strong)
      return { kind: 'strong', words: `The wind is ${mph} mph, with gusts on top: it can blow you back over the edge.` };
    return null;
  }

  // The same in words alone, '' when you may
  const stop = tow => (blocked(tow) || { words: '' }).words;
  /* The hour today from which you may launch, for OPEN_H at least, when only the clock can help (the hours, the wind); null: not today. After a
     warning: the hour without one. It tries the hours ahead on the day's own weather, and keeps the answer: this is asked once a frame (ui/setup-area.js). */
  const OPEN_H = 0.25, // h
    EVERY = 12; // tries an hour
  let opens = { key: '', from: 0, at: null };
  function opensAt() {
    const b = blocked(),
      rough = !b && warned();
    if (!rough && (!b || !['hours', 'behind', 'wind'].includes(b.kind))) return null;
    const s = look(),
      { hour, blow, fromBehind } = SW.day,
      key = [!!rough, s.day, s.flights, s.fly, s.energy, current.site, blow, fromBehind, JSON.stringify(SW.day.weather)].join();
    if (opens.key === key && hour >= opens.from && (opens.at === null || hour < opens.at)) return opens.at;
    const open = h => (SW.day.start(h), !blocked() && !(rough && warned())),
      last = SW.fullDay.lastLaunch() - OPEN_H;
    let at = null;
    for (let i = Math.floor(hour * EVERY) + 1; at === null && i / EVERY <= last; i++)
      if (open(i / EVERY) && open(i / EVERY + OPEN_H)) at = i / EVERY;
    SW.day.start(hour);
    opens = { key, from: hour, at };
    return at;
  }

  // Aerotow: the tug pilot takes you once you have TOW_AT flights (docs/AEROTOW.md), and each tow is paid before the cart rolls
  const mayTow = () => look().flights >= TOW_AT,
    // ...and offers it at the set-up area now: a day of daily flying at Lookout, not an event
    towOpen = () =>
      !!(SW.aerotow && SW.aerotow.feat()) && !!current && current.site === 'lookout' && !!current.daily && !current.event && mayTow();
  // The cart is about to roll with tow i: pay it, and nobody flies you to the field after it. null: you are going off the ramp
  function takeOff(i) {
    if (!current) return;
    current.towed = i !== null;
    if (i !== null) change(s => (s.money -= TOWS[i].price));
  }
  // A tow of this career is behind you: how many, this one counted
  const towDone = () => change(s => (s.tows = (s.tows || 0) + 1));

  /* ---------- Gear ---------- */
  const sailPts = w => Math.max(0, SAIL_PTS - Math.floor(w.h / SAIL_H + 1e-9)),
    has = (w, part) => (w[part] ? 1 : 0);
  const PART_NAME = { speed: 'Speed base tube', down: 'Aero down tubes', king: 'Aero king post' };
  // [[what, points now, the most]], for the shop
  const effParts = (s = look()) => {
    const w = s.wings[s.fly],
      own = s.fly !== 'school',
      tenax = s.kit.tenax && SW.gliderSetup.model() === 'tenax';
    return [
      ['Sail', own ? sailPts(w) : 0, SAIL_PTS],
      ...PARTS.map(id => [PART_NAME[id], has(w, id), 1]),
      tenax ? ['Tenax 4 harness', TENAX_PTS, TENAX_PTS] : ['Pod harness', s.kit.pod ? 1 : 0, 1],
      ['Full face helmet', s.kit.helmet ? 1 : 0, 1]
    ];
  };
  // What the wires on your glider give or cost
  const wirePts = (s = look()) => WIRE_PTS[(s.wings[s.fly].look || {}).wires] || 0;
  const efficiency = s => Math.max(0, effParts(s).reduce((sum, [, n]) => sum + n, 0) + wirePts(s));
  // The school mends its own Falcon (the rental) for nothing: a tube, the control frame and the sail
  const fixPrice = (s, k) => (k !== 'school' && s.wings[k] && s.wings[k].broken && owns(s, k) ? FIX[s.wings[k].broken - 1] : 0);
  const tearPrice = (s, k) => {
    const { torn } = s.wings[k];
    return k === 'school' || !torn || !owns(s, k) ? 0 : torn < 3 ? Math.round(WINGS[k].price * TEAR[torn - 1]) : WINGS[k].sail;
  };
  const costs = price => (price ? `$${price}` : 'free');
  /* What you get for a glider of yours: RESALE of what it and its parts cost, less what it takes to mend it (fixPrice, tearPrice), but no less than
     SCRAP of it. Its hours don't matter. 0: it is not for sale (the school's, or a wreck) */
  function sellPrice(s, k) {
    if (k === 'school' || !owns(s, k) || (s.plan && s.plan.k === k)) return 0;
    const whole = PARTS.reduce((sum, id) => sum + has(s.wings[k], id) * partPrice(k, id), WINGS[k].price);
    return Math.max(Math.round(SCRAP * whole), RESALE * whole - fixPrice(s, k) - tearPrice(s, k));
  }
  /* Glider g (an entry of GLIDERS, or what src/sim/vg.js made of it) as you own it: the same one with another sink, and a flatter steepest dive without a speed base tube. The Alpha
     and the training hills keep theirs, and so does everything outside career mode. */
  let made = null;
  // Glider g with `eff` points of efficiency, and with or without a speed base tube. least: no less than this share of the game's own sink
  function withGear(g, eff, bar, least = 0) {
    const lack = 1 - eff / EFF_FULL,
      [slow, fast] = [0, 1].map(i => Math.max(SINK.full[i] + (SINK.none[i] - SINK.full[i]) * lack, least)),
      dive = bar ? 1 : SINK.dive,
      w = { ...g, pa: g.pa * slow, pb: g.pb * fast, maxDn: g.maxDn * dive, dive: g.dive * dive };
    derivePolar(w);
    return w;
  }
  // Which of your gliders (in WINGS) you are on when you fly glider `key` (of GLIDERS); null outside career mode (src/render/sails.js)
  const flying = key => (current && WINGS[look().fly].GL === key ? look().fly : null);
  // A used glider still has the sail it came with, which can't be painted: `paint`, the sail it was advertised with, or on one of before the wall's
  // posters USED_H hours and no newSail. (The hours count there too: saves of before newSail had a new one at 0)
  const sailSet = k => {
    const w = look().wings[k];
    return !!w && WINGS[k].used && !w.newSail && (!!w.paint || w.h >= USED_H);
  };
  const paintOf = k => (sailSet(k) && look().wings[k].paint) || null; // the picks of that sail (config/glider-setup.js)
  // What the workshop asks (config/glider-setup.js): whether glider k (in WINGS) has a part of the shop, or you have a vario; and how you set k up
  const hasPart = (k, part) => {
      const s = look();
      if (part === 'tenax') return !!s.kit.tenax;
      return part === 'vario' ? !!(s.kit.vario || s.kit.nav) : part === 'nav' ? !!s.kit.nav : !!has(s.wings[k] || {}, part);
    },
    lookOf = k => (look().wings[k] || {}).look || null,
    designs = () => look().designs || [], // saved in the workshop (config/glider-setup.js)
    setDesigns = list =>
      change(s => {
        s.designs = list;
      }),
    setLook = (k, picks) =>
      change(s => {
        if (s.wings[k]) s.wings[k].look = picks;
      });
  // What you fly, as the other pilots' gear is told: { key (in GLIDERS), eff }
  const yourGear = () => ({ key: WINGS[look().fly].GL, eff: efficiency() });
  function worn(g) {
    if (!current || !mountain(current.site) || g.key === 'alpha') return g;
    const save = store.get('career') + store.get('gear'); // (the harness that is worn counts too)
    if (made && made.g === g && made.save === save && !g.vg) return made.w; // (vg.js fills one object over and over)
    const s = look(),
      w = withGear(g, efficiency(s), has(s.wings[s.fly], 'speed'), current.event ? 1 : 0);
    if (g.uprightSink) w.uprightSink = Math.min(g.uprightSink, SINK.upright);
    made = { g, w, save };
    return w;
  }

  // What the shop sells you now: [{ id, name, sub, price, why (you can't buy it) }]
  function shop() {
    const s = read(),
      w = s.wings[s.fly],
      own = s.fly !== 'school' && owns(s, s.fly),
      mine = owns(s, s.fly),
      name = WINGS[s.fly].name,
      list = [];
    const add = (id, title, sub, price, group, may = true) =>
      // (free: also with money owed. porch: sold under the office porch and not in the SHOP card)
      list.push({
        id,
        name: title,
        sub,
        price,
        group,
        porch: PORCH_GROUPS.includes(group),
        can: may && (!price || s.money >= price),
        plan: id === 'fix' || id === 'patch' ? null : planFor(s, price, may) // (a mend is paid for in full)
      });
    if (w.broken && owns(s, s.fly))
      add('fix', `Fix: ${name}`, `${BROKEN[w.broken]}. You can't fly it before that`, fixPrice(s, s.fly), 'REPAIRS');
    if (mine && (w.torn === 1 || w.torn === 2))
      add('patch', `Patch the sail: ${name}`, `${TEARS[w.torn]}. You can't fly it before that`, tearPrice(s, s.fly), 'REPAIRS');
    if ((own && sailPts(w) < SAIL_PTS) || (mine && w.torn === 3))
      add(
        'sail',
        `New sail: ${name}`,
        (w.torn === 3 ? `${TEARS[3]}.` : `${Math.floor(w.h)} hours on this one.`) +
          (own && sailPts(w) < SAIL_PTS ? ` +${SAIL_PTS - sailPts(w)} efficiency.` : '') +
          (sailSet(s.fly) ? ' And you pick its design and colors' : ''),
        s.fly === 'school' ? 0 : WINGS[s.fly].sail,
        'REPAIRS'
      );
    if (own)
      for (const id of PARTS)
        if (!w[id])
          add(
            id,
            `${PART_NAME[id]}: ${name}`,
            id === 'speed' ? '+1 efficiency, and the nose goes down farther' : '+1 efficiency',
            partPrice(s.fly, id),
            'PARTS'
          );
    if (!s.kit.pod) add('pod', 'Pod harness', '+1 efficiency', PRICE.pod, 'GEAR');
    else if (!s.kit.tenax)
      add('tenax', 'Tenax 4 harness', `Racing pod: ${TENAX_PTS} efficiency in place of the pod's 1`, PRICE.tenax, 'GEAR');
    if (!s.kit.helmet) add('helmet', 'Full face helmet', '+1 efficiency', PRICE.helmet, 'GEAR');
    if (!s.kit.chute) {
      const sub = s.kit.pod ? 'You need one over the ridge' : 'Buy your own harness first';
      add('chute', 'Parachute', sub, PRICE.chute, 'GEAR', !!s.kit.pod);
    }
    if (!s.kit.vario && !s.kit.nav) add('vario', 'Vario', 'Beeps when you climb, and shows how fast', PRICE.vario, 'GEAR');
    if (!s.kit.nav)
      add(
        'nav',
        'Thermal assistant vario',
        'Maps the strongest lift and circles up in it for you. Gets better as you fly',
        PRICE.nav,
        'GEAR'
      );
    const coldDay = 'Cold hands lose their grip on the bar';
    if (!s.kit.gloves) add('gloves', 'Gloves', coldDay, PRICE.gloves, 'WARM CLOTHES');
    if (!s.kit.pants) add('pants', 'Warm pants', 'Warmer than gloves', PRICE.pants, 'WARM CLOTHES');
    if (!s.kit.jacket) add('jacket', 'Warm jacket', 'Half the warmth. All three keep out all cold', PRICE.jacket, 'WARM CLOTHES');
    if (compsOpen(s))
      for (const [i, part] of SPARES.entries()) {
        const n = (s.spares || {})[part] || 0;
        add(
          `spare-${part}`,
          `Spare ${SPARE_NAME[part]}`,
          `You have ${n}. Mends one in a competition, with no day missed`,
          FIX[i],
          'SPARES',
          n < SPARE_MOST
        );
      }
    if (inEvent(s)) return list; // (an event is flown to its end on the glider you entered with, or the school's)
    for (const [k, { name: what, used, price, about }] of Object.entries(WINGS)) {
      if (used || k === 'school' || owns(s, k)) continue;
      const needs = notYet(s, k);
      add(k, `New ${what}`, needs || `Your own sail design, no parts yet. ${about}`.trim(), price, 'GLIDERS', !needs);
    }
    return list;
  }
  // Why glider k (in WINGS) is not sold to you now, or ''. You can have one of each kind, used or new, and BOXES in all
  function notYet(s, k) {
    const { GL: key } = WINGS[k],
      gate = likeOf(key) === 'falcon' ? null : openWing(k) ? OPEN_CLASS : SPORT_CLASS,
      has = yours(s).find(q => WINGS[q].GL === key);
    if (gate && !flown(s, gate)) return `You need ${gate.flights} flights and ${gate.air} hours in the air to buy one`;
    if (inEvent(s)) return 'You finish this competition on the glider you entered with';
    if (has) return `You have a ${WINGS[has].name.replace('Used ', '')}. Sell it first`;
    return yours(s).length >= BOXES ? 'Your storage boxes are full. Sell a glider first' : '';
  }

  /* ---------- Used gliders: the posters on the office wall ----------
     AD_COUNT of them are up, at least one of each kind of glider and one or two Falcons more. Every AD_DAYS days of the career they are all new. One
     that you bought stays in its place, marked, for AD_DAYS days from that day. An advert: { id, sold (the day you bought it), k (a used one in WINGS), h (hours on its sail), speed, down, king (the parts it has), patched, paint (its sail:
     the picks of config/glider-setup.js) }. All of it is drawn from the save's own seed, so it takes nothing from the game's random numbers. */
  const AD_COUNT = 8,
    AD_DAYS = 3,
    AD_H = [20, 80], // hours on the sail
    AD_PATCH = { odds: 0.2, price: 0.85 }, // how many have had a patch, and what that leaves of the price
    AD_PART_ODDS = 0.3, // that it has each of the parts
    AD_PARTS_WORTH = 0.6; // ...which cost this share of what they do in the shop, and the whole advert at least this share of all it has (RESALE is under it)
  const usedKinds = () => Object.keys(WINGS).filter(k => WINGS[k].used);
  // $: the price of its kind, more for few hours on the sail and less for many, and its parts
  function adPrice(a) {
    const base = WINGS[a.k].price,
      parts = PARTS.reduce((sum, id) => sum + (a[id] ? partPrice(a.k, id) : 0), 0),
      own = base * (1 + (50 - a.h) / 100) * (a.patched ? AD_PATCH.price : 1),
      price = Math.max(own + AD_PARTS_WORTH * parts, AD_PARTS_WORTH * (base + parts)),
      step = price < 1000 ? 5 : 50;
    return Math.round(price / step) * step;
  }
  function drawAd(rand, k, id) {
    const a = { id, k, h: Math.round(U.lerp(...AD_H, rand())) };
    for (const part of PARTS) if (rand() < AD_PART_ODDS) a[part] = 1;
    if (rand() < AD_PATCH.odds) a.patched = 1;
    a.paint = SW.gliderSetup.randomSail(WINGS[k].GL, rand);
    return a;
  }
  // Puts up what is due: all but the bought ones after AD_DAYS days, and a bought one's place AD_DAYS days after you bought it
  function putUp(s) {
    const set = Math.floor((s.day - 1) / AD_DAYS),
      ads = s.ads || (s.ads = fresh().ads),
      turned = ads.set !== set,
      stays = a => !!a && (a.sold ? s.day < a.sold + AD_DAYS : !turned);
    if (!turned && ads.list.length >= AD_COUNT && ads.list.every(stays)) return false;
    ads.seed = ads.seed || (Date.now() % 1e9) + 1;
    if (turned) Object.assign(ads, { set, taken: 0 });
    const list = Array.from({ length: AD_COUNT }, (_, i) => (stays(ads.list[i]) ? ads.list[i] : null)),
      kinds = usedKinds();
    for (let i = 0; i < AD_COUNT; i++) {
      if (list[i]) continue;
      const no = turned ? i : AD_COUNT + ads.taken++, // (taken: the places filled again since the set went up)
        rand = U.makeRand(ads.seed + 977 * set + 31 * no),
        missing = kinds.filter(k => !list.some(a => a && !a.sold && a.k === k)),
        k = missing.length ? missing[0] : ['usedFalcon', 'usedFalcon', 'usedMalibu', 'usedSport'][Math.floor(rand() * 4)];
      for (let j = 0; j < 4; j++) rand(); // (the first numbers of neighbouring seeds run alike)
      list[i] = drawAd(rand, k, `${set}-${no}`);
    }
    ads.list = list;
    return true;
  }
  // The posters: the advert with its name, price, words on the kind, why you can't buy it, and can
  function ads() {
    const s = read();
    if (putUp(s)) write(s);
    return s.ads.list.map(a => {
      const why = a.sold ? 'You bought this one' : notYet(s, a.k),
        price = adPrice(a);
      const plan = planFor(s, price, !why);
      return { ...a, key: WINGS[a.k].GL, name: WINGS[a.k].name, about: WINGS[a.k].about, price, why, can: !why && s.money >= price, plan };
    });
  }
  // Buys the glider of the poster with this id, onPlan: on a payment plan; returns whether you did
  function buyAd(id, onPlan) {
    onPlan = onPlan === true;
    const ad = ads().find(a => a.id === id);
    if (!ad || !(onPlan ? ad.plan : ad.can)) return false;
    change(s => {
      s.money -= onPlan ? ad.plan.now : ad.price;
      const { k, h, paint } = s.ads.list.find(a => a.id === id),
        w = { h, broken: 0, paint };
      for (const part of PARTS) if (ad[part]) w[part] = 1;
      s.wings[k] = w;
      take(s, k);
      freeOf(s, k);
      if (onPlan) startPlan(s, ad.name, k, ad.plan);
      s.ads.list.find(a => a.id === id).sold = s.day;
    });
    return true;
  }

  /* ---------- Gear: what lies under the porch ----------
     Every piece of gear, part and spare, also those you have: { id, name, sub, price, own: you have it, can: you may buy it now, why: if not, gain:
     points of efficiency it adds }. What can be bought is what shop() sells, so buy(id) buys it. */
  const PORCH_GROUPS = ['PARTS', 'GEAR', 'WARM CLOTHES', 'SPARES'];
  function goods() {
    const s = read(),
      sold = new Map(shop().map(i => [i.id, i])),
      w = s.wings[s.fly],
      own = s.fly !== 'school' && owns(s, s.fly),
      name = WINGS[s.fly].name;
    return GOODS.map(([id, title, about]) => {
      const item = sold.get(id),
        part = PARTS.includes(id),
        spare = id.startsWith('spare-'),
        mine = part ? !!(own && w[id]) : spare ? false : id === 'libero' ? !!s.kit.pod : !!s.kit[id] || (id === 'vario' && !!s.kit.nav);
      const price = part ? partPrice(s.fly, id) : spare ? FIX[SPARES.indexOf(id.slice(6))] : id === 'libero' ? 0 : PRICE[id];
      let why = '';
      if (!item && !mine) {
        if (part) why = 'Parts go on a glider of your own';
        else if (spare) why = 'Spares are for competitions, once you fly them';
        else if (id === 'tenax' || id === 'libero') why = 'Buy your own harness first';
      } else if (item && !item.can) why = s.money < item.price ? `$${item.price - s.money} short` : item.sub;
      return {
        id,
        name: part ? `${title} for your ${name}` : title,
        sub: spare && item ? item.sub : about,
        price,
        own: mine,
        can: !!(item && item.can),
        plan: (item && item.plan) || null,
        why,
        gain: ['speed', 'down', 'king', 'pod', 'helmet', 'tenax'].includes(id) && !mine ? 1 : 0
      };
    });
  }
  const GOODS = [
    ['pod', 'Pod harness', '+1 efficiency, and you need it over the ridge'],
    ['tenax', 'Tenax 4 harness', 'Woody Valley racing pod with a long tail: 2 efficiency in place of the pod\u2019s 1'],
    ['libero', 'Libero harness', 'Black, with one colored stripe down each side. Flies as the pod does'],
    ['helmet', 'Full face helmet', '+1 efficiency, and midday air asks for it'],
    ['chute', 'Parachute', 'You need one over the ridge'],
    ['vario', 'Vario', 'Beeps when you climb, and shows how fast'],
    ['nav', 'Thermal assistant vario', 'Maps the strongest lift and circles up in it for you'],
    ['gloves', 'Gloves', 'Cold hands lose their grip on the bar'],
    ['pants', 'Warm pants', 'Warmer than gloves'],
    ['jacket', 'Warm jacket', 'Half the warmth. With gloves and pants, no cold gets in'],
    ['speed', 'Speed base tube', '+1 efficiency, and the nose goes down farther'],
    ['down', 'Aero down tubes', '+1 efficiency'],
    ['king', 'Aero king post', '+1 efficiency'],
    ['spare-tube', 'Spare tube', 'Mends one in a competition, with no day missed'],
    ['spare-frame', 'Spare control frame', 'Mends one in a competition, with no day missed']
  ];

  // A glider from the shop is bare: its speed base tube, down tubes and king post are its own (PARTS), so each glider needs them bought anew. What you wear (KIT) stays yours
  const newWing = k => ({ h: WINGS[k].used ? USED_H : 0, broken: 0 }),
    withParts = k => ({ ...newWing(k), speed: 1, down: 1, king: 1 });
  // Buys one, onPlan: on a payment plan; returns whether you did
  function buy(id, onPlan) {
    onPlan = onPlan === true; // (a list's own `every` hands over an index here)
    const item = shop().find(i => i.id === id);
    if (!item || !(onPlan ? item.plan : item.can)) return false;
    change(s => {
      const w = s.wings[s.fly],
        on = PARTS.includes(id) || id === 'sail' ? s.fly : WINGS[id] ? id : ''; // the glider it goes on
      s.money -= onPlan ? item.plan.now : item.price;
      if (id === 'fix') w.broken = 0;
      else if (id === 'patch') w.torn = 0;
      else if (id === 'sail') {
        w.h = w.torn = 0;
        w.newSail = 1;
      } else if (PARTS.includes(id)) w[id] = 1;
      else if (id.startsWith('spare-')) {
        const part = id.slice(6);
        s.spares = { ...s.spares, [part]: ((s.spares || {})[part] || 0) + 1 };
      } else if (WORN.includes(id)) {
        s.kit[id] = 1;
        if (id === 'chute') s.grounded = false;
      } else {
        s.wings[id] = newWing(id);
        take(s, id);
        freeOf(s, id);
      }
      if (onPlan) startPlan(s, item.name, on, item.plan);
    });
    if (id === 'tenax') SW.gliderSetup.wearModel('tenax'); // (bought: put it on)
    return true;
  }
  // A glider new to you owes nothing, whatever is still being paid on one you had before it
  const freeOf = (s, k) => {
    if (s.plan && s.plan.k === k) s.plan.k = '';
  };
  // Fly glider k from now on. A wreck of your own that you leave behind is thrown away
  function take(s, k) {
    const was = boxesOf(s);
    if (k !== 'school' && !was.includes(k) && was.includes(s.fly)) was[was.indexOf(s.fly)] = k; // (it had no box: it gets that of the one you flew)
    if (s.fly !== 'school' && !owns(s, s.fly)) {
      freeOf(s, s.fly);
      delete s.wings[s.fly];
    }
    s.fly = k;
    Alps.got(s, k);
    s.boxes = was;
    s.boxes = boxesOf(s);
  }
  /* The storage boxes: [the glider (in WINGS) in each, or null]. A glider keeps its box for as long as it is yours. A box with none of yours holds the
     school's Falcon, which you rent. BOXES is how many gliders you can have. Who bought more before Build 594, when there was no such limit, keeps them all:
     those without a box are kept in the shop, and the one you pick to fly there gets one. */
  const BOXES = 3,
    yours = s => Object.keys(s.wings).filter(k => k !== 'school' && owns(s, k));
  function boxesOf(s) {
    const mine = yours(s),
      list = Array.from({ length: BOXES }, (_, i) => (mine.includes(s.boxes[i]) ? s.boxes[i] : null));
    for (const k of mine) if (!list.includes(k) && list.includes(null)) list[list.indexOf(null)] = k;
    if (mine.includes(s.fly) && !list.includes(s.fly)) list[BOXES - 1] = s.fly;
    if (list.includes(null)) list[list.indexOf(null)] = 'school';
    return list;
  }
  // During an event you stay on the glider you entered with, and sell none
  const inEvent = s => !!s.event && !s.event.over,
    onWeekend = s => inEvent(s) && s.event.kind === 'wing';
  /* The school lends its Falcon for the rest of a Wingman Weekend when yours is totaled, or is broken or torn and you can't pay to mend it */
  function rentalDue(s) {
    if (!onWeekend(s) || s.fly === 'school') return false;
    const w = s.wings[s.fly];
    return w.broken >= TOTAL || (!!(w.broken || w.torn) && s.money < fixPrice(s, s.fly) + tearPrice(s, s.fly));
  }
  // May you take glider k now? In an event: only the school's when it is due, and from it back to the one you entered with (s.event.own)
  // On a day of the Jungfrau Cup or the race at Valle de Bravo: one of the class you entered in
  const cupWing = (s, k) => !cupOn(s) || (Alps.bigWing(k) && openWing(k) === (away(s).of(s).cup.cls === 'open'));
  const goesHere = (s, k) => !(abroad(s) && Moab.there(s)) || Moab.flies(k); // (no single-surface glider off the cliff at Moab)
  const mayFly = (s, k) =>
    !inEvent(s)
      ? cupWing(s, k) && goesHere(s, k) && owns(s, k)
      : s.fly !== k && (k === 'school' ? rentalDue(s) : k === s.event.own && owns(s, k));
  const flyWith = k =>
    change(s => {
      if (!mayFly(s, k)) return false;
      if (!inEvent(s)) take(s, k);
      else {
        if (k === 'school') {
          s.event.own = s.fly;
          s.wings.school = { ...s.wings.school, broken: 0, torn: 0 }; // (it is lent in one piece)
        }
        s.fly = k; // (yours waits for you, also as a wreck)
      }
      return true;
    });
  /* ---------- All you need to fly now, in one go ----------
     What money or another glider of yours can do about blocked(): { items: [{ id, k (the glider), name, why, price }], total ($), mends ($ of it for
     repairs), short ($ you lack), plan (the terms, when you lack the money for all but can pay that way: repairs in full, half of the rest), other (a glider in one piece
     that you could fly instead of a damaged one, for nothing, or '') }.
     id: 'take' (fly glider k), 'ad:' and a poster's id, or one of shop(). It covers everything at once, so that no second thing stops you at the ramp: a
     glider in one piece that may fly here, the parachute if you are grounded and, in the midday hours, all your own gear. */
  function needs() {
    const s = look(),
      midday = !current.event && !!(hoursShut(s, SW.day.hour) || {}).gear,
      fits = k => owns(s, k) && goesHere(s, k) && !(midday && k === 'school'),
      mend = k => fixPrice(s, k) + tearPrice(s, k),
      spare = yours(s)
        .filter(k => fits(k) && mayFly(s, k))
        .sort((a, b) => mend(a) - mend(b) || WINGS[b].price - WINGS[a].price),
      items = [],
      add = (id, name, why, price = 0, k = '') => items.push({ id, k, name, why, price });
    const k = fits(s.fly) ? s.fly : spare[0] || (fits('school') && mayFly(s, 'school') ? 'school' : ''),
      w = s.wings[k];
    if (k && k !== s.fly)
      add(
        'take',
        `Take ${k === 'school' ? 'the school\u2019s Falcon' : `your ${WINGS[k].name}`}`,
        'In place of the one you have now',
        0,
        k
      );
    if (!k && midday && goesHere(s, 'falcon')) {
      const [ad] = ads()
        .filter(a => WINGS[a.k].GL === 'falcon' && !a.why)
        .sort((a, b) => a.price - b.price);
      if (ad) add(`ad:${ad.id}`, ad.name, 'Midday takes a glider of your own', ad.price, ad.k);
      else if (!notYet(s, 'falcon')) add('falcon', 'New Falcon', 'Midday takes a glider of your own', WINGS.falcon.price, 'falcon');
    }
    if (w && w.broken) add('fix', `Fix the ${WINGS[k].name.replace('The school', 'school')}`, `${BROKEN[w.broken]}`, fixPrice(s, k), k);
    if (w && w.torn) add(w.torn < 3 ? 'patch' : 'sail', w.torn < 3 ? 'Patch the sail' : 'New sail', TEARS[w.torn], tearPrice(s, k), k);
    const mends = items.reduce((sum, i) => sum + (i.id === 'fix' || i.id === 'patch' ? i.price : 0), 0),
      chute = s.grounded && !s.kit.chute;
    if (!s.kit.pod && (chute || midday))
      add('pod', 'Pod harness', chute ? 'The parachute goes on a harness of your own' : 'Your own, for midday', PRICE.pod);
    if (!s.kit.helmet && midday) add('helmet', 'Full face helmet', 'For the rough air of midday', PRICE.helmet);
    if (!s.kit.chute && (chute || midday))
      add('chute', 'Parachute', chute ? 'Then you are not grounded any more' : 'For the rough air of midday', PRICE.chute);
    const whole = q => q !== s.fly && !s.wings[q].broken && !s.wings[q].torn,
      other = k === s.fly && mend(k) ? spare.find(whole) || (fits('school') && mayFly(s, 'school') && whole('school') ? 'school' : '') : '';
    const total = items.reduce((sum, i) => sum + i.price, 0),
      short = total ? Math.max(0, total - s.money) : 0, // (what is free you get with money owed, too)
      terms = short && plansOn() && !s.plan && total - mends > 1 ? planTerms(total - mends) : null;
    return { items, total, mends, short, other, plan: terms && s.money >= mends + terms.now ? { ...terms, now: mends + terms.now } : null };
  }
  // Gets all of needs(), onPlan: on one payment plan. All or nothing: returns whether you did
  function getNeeds(onPlan) {
    const { items, short, plan } = needs(),
      before = read();
    if (!items.length || (onPlan ? !plan : short)) return false;
    if (onPlan) change(s => (s.money += plan.rest)); // (lent for the moment, so that each can be paid)
    const got = items.every(({ id, k }) => (id === 'take' ? flyWith(k) : id.startsWith('ad:') ? buyAd(id.slice(3)) : buy(id)));
    if (!got) {
      write(before);
      return false;
    }
    if (onPlan) {
      const wing = items.find(i => i.id === 'falcon' || i.id === 'sail' || i.id.startsWith('ad:'));
      change(s => startPlan(s, 'Flying gear', wing ? wing.k : '', plan));
    }
    return true;
  }
  // Sell glider k; if you fly it you go on with the best one you have left, or the school's. Returns what you got for it
  function sell(k) {
    return change(s => {
      const price = inEvent(s) || cupOn(s) ? 0 : sellPrice(s, k);
      if (!price) return 0;
      s.money += price;
      s.boxes = boxesOf(s); // (the others stay in theirs)
      delete s.wings[k];
      if (s.fly === k) s.fly = BEST.find(q => owns(s, q)) || 'school';
      return price;
    });
  }

  /* ---------- Work ---------- */
  // The hours you can still work from `hour` on
  const workHours = hour => HOURS.filter(h => hour + h <= WORK_TO);
  /* Big jobs: one sum for many hours, better paid than an hourly wage. Each morning of daily flying it is drawn which of them come up that day and when (GIG);
     one that is not taken in time is gone. hours, pay ($, more for a hill instructor: gigPay); the words and pictures are in src/ui/career-cards.js (GIGS), by the same key. */
  const GIGS = {
    fence: { hours: 5, pay: 100 },
    clubhouse: { hours: 6, pay: 130 },
    steps: { hours: 8, pay: 180 },
    truck: { hours: 10, pay: 240 },
    festival: { hours: 12, pay: 300 } // (more than ENERGY.most pays for is no job)
  };
  // chance: that one comes up in each of the parts of the day; from: the hours it can come up in; open: how many hours it stays
  const GIG = { chance: 0.5, from: [[SW.day.DAWN, 8], [9.5, 13]], open: [0.75, 2] }; // prettier-ignore
  const between = ([a, b]) => a + (b - a) * Math.random();
  // The big jobs of a day: [{ key, from, to }], the hours between which each can be taken
  function drawGigs() {
    const list = [];
    if (abroad(look())) return list; // (they are jobs at home)
    for (const part of GIG.from) {
      const from = between(part),
        fits = Object.keys(GIGS).filter(k => from + GIG.open[0] + GIGS[k].hours <= WORK_TO && !list.some(g => g.key === k));
      if (Math.random() >= GIG.chance || !fits.length) continue;
      const key = fits[Math.floor(Math.random() * fits.length)];
      list.push({ key, from, to: Math.min(from + between(GIG.open), WORK_TO - GIGS[key].hours) });
    }
    return list;
  }
  const gigPay = (s, key) => Math.round((GIGS[key].pay * wage(s)) / WAGE.odd / 10) * 10;
  // Those you can take at `hour`: [{ key, hours, pay, to }]
  const gigs = hour =>
    current && current.daily && look().gigs.day === look().day
      ? look()
          .gigs.list.filter(g => hour >= g.from && hour <= g.to)
          .map(g => ({ key: g.key, to: g.to, ...GIGS[g.key], pay: gigPay(look(), g.key) }))
      : [];
  // A big job is done: paid, and off the list. Returns what it paid, 0 when you are too tired for it
  const workGig = key =>
    change(s => {
      const { hours } = GIGS[key],
        pay = gigPay(s, key);
      if (!canWork(s, hours)) return 0;
      s.energy -= ENERGY.work * hours;
      s.gigs.list = s.gigs.list.filter(g => g.key !== key);
      earn(s, pay);
      return pay;
    });
  const work = hours =>
    change(s => {
      if (!canWork(s, hours)) return 0;
      const pay = wage(s) * hours;
      s.energy -= ENERGY.work * hours;
      earn(s, pay);
      return pay;
    });

  /* ---------- Events ---------- */
  const compsOpen = s => daily(s) && (s.xc >= SPORT_AT || s.compsOpen || s.weekendWon);
  // Days until you can enter the Wingman Weekend, 0 when you can now; once you have the flights for your first one
  function weekendIn(s) {
    if (!s.weekendEnd) return 0;
    const gap = WEEKEND_EVERY[compsOpen(s) ? 'open' : 'closed'];
    return Math.max(0, s.weekendEnd + gap - 1 - s.day); // (entered today, it begins tomorrow)
  }
  const weekendDue = s => s.flights >= WEEKEND_AT && !weekendIn(s);
  /* ---------- What to go for next ---------- */
  // The next milestone, in a few words
  function goal() {
    const s = read(),
      step = STEPS[s.step],
      n = to => `${to - s.flights} more flight${to - s.flights === 1 ? '' : 's'}`;
    if (step.lessons) {
      const small = s.lesson < SMALL_HILL.length,
        left = (small ? SMALL_HILL.length : step.lessons.length) - s.lesson,
        what = small ? 'become an H1 pilot' : 'become an H2 pilot';
      return `${left} more lesson${left === 1 ? '' : 's'} to ${what}`;
    }
    if (step.tasks) {
      if (!s.upright) return 'do this task, and you fly prone';
      if (daily(s)) return 'land on your feet to finish Falcon training';
      return step.glider === 'alpha' ? 'do this task, and you move up to the Falcon' : 'do this task, and daily flying begins';
    }
    if (hillsDue(s) && !s.event && !abroad(s)) return 'fly to the training hills, 5 miles south-west, and land there';
    if (abroad(s)) return away(s).goal(s);
    if (s.event && !s.event.over) {
      if (s.event.kind !== 'wing') return s.event.tour ? `win the ${eventName(s.event)}` : 'win the competition';
      return compsOpen(s) ? 'win the weekend' : 'win the weekend: it opens the sport class competitions';
    }
    if (s.flights < LIMITS[0].flights) return `${n(LIMITS[0].flights)} to launch until ${SW.day.text(LIMITS[1].to)}`;
    if (s.flights < LIMITS[1].flights) return `${n(LIMITS[1].flights)} to launch until ${SW.day.text(LIMITS[2].to)}`;
    if (!metJoe(s)) return `${n(AERO_AT)} to meet the aerobatics crew`;
    if (s.flights < FREE_AT) return `${n(FREE_AT)} to launch in any wind, and at midday with your own gear`;
    const lacks = [
      [s.fly === 'school' || !owns(s, s.fly), 'your own glider'],
      [!s.kit.pod, 'a pod'],
      [!s.kit.helmet, 'a full face helmet'],
      [!s.kit.chute, 'a parachute']
    ].filter(([no]) => no);
    const trip =
      (Alps.invited(s) && Alps.goalHome(s)) ||
      Rio.goalHome(s) ||
      Moab.goalHome(s) ||
      Alps.goalHome(s) ||
      Valle.goalHome(s) ||
      Dolo.goalHome(s);
    if (trip && !lacks.length) return trip;
    if (lacks.length) return `get ${lacks.map(([, what]) => what).join(', ')}, and you fly at midday`;
    // What is still to fly for a gate (SPORT_CLASS, SENIOR, OPEN_CLASS), in words
    const lacking = gate => {
      const left = Math.ceil((gate.air - s.air / 3600) * 10) / 10;
      return [s.flights < gate.flights && `${n(gate.flights)}`, left > 0 && `${left} more hour${left === 1 ? '' : 's'} in the air`]
        .filter(Boolean)
        .join(' and ');
    };
    const sportGoal = () => `${lacking(SPORT_CLASS)} to buy a Sport 3 or a Gecko`;
    if (s.flights < WEEKEND_AT && !flown(s, SPORT_CLASS)) return sportGoal();
    if (s.flights < WEEKEND_AT) return `${n(WEEKEND_AT)} to enter the Wingman Weekend`;
    if (!compsOpen(s)) {
      const days = weekendIn(s),
        need = `${SPORT_AT - s.xc} more XC recognition`;
      return days
        ? `${need} to enter competitions. Next Wingman Weekend in ${days} day${days === 1 ? '' : 's'}`
        : `${need}, or win the Wingman Weekend, to enter competitions`;
    }
    if (!flown(s, SPORT_CLASS)) return sportGoal();
    if (!senior(s)) return `${lacking(SENIOR)} to become a hill instructor`;
    if (SW.tour.on() && (ownsRx(s) || !advanced(s))) return `win the ${ownsRx(s) ? 'open' : 'sport'} class Tour`;
    if (ownsRx(s)) return 'win an open class competition';
    return advanced(s)
      ? 'win a sport class competition, and save for a Litespeed or a T3'
      : `${lacking(OPEN_CLASS)} to buy a Litespeed or a T3`;
  }

  const BEST = ['rx', 'usedRx', 't3', 'usedT3', 'gecko', 'usedGecko', 'sport', 'usedSport', 'malibu', 'usedMalibu', 'falcon', 'usedFalcon'];
  // Which glider flies an event: yours if it may, else the best you have that may
  const eventWing = (s, kind) => [s.fly, ...BEST].find(k => k !== 'school' && openWing(k) === (kind === 'open') && owns(s, k)) || null;
  // What there is to enter: [{ kind, name, sub, price, why: what is missing, or '' }]
  function events() {
    const s = read();
    if (!daily(s) || s.event) return [];
    const list = [];
    if (abroad(s)) {
      const cup = away(s).cupOffer(s);
      return cup ? [{ kind: 'cup', ...cup }] : [];
    }
    const missing = (kind, price = ENTRY) =>
      !eventWing(s, kind)
        ? kind === 'open'
          ? 'You need a Litespeed or a T3.'
          : 'You need your own Falcon or Sport 3.'
        : !KIT.every(k => s.kit[k])
          ? 'You need a pod, a full face helmet and a parachute.'
          : s.wings[eventWing(s, kind)].broken || s.wings[eventWing(s, kind)].torn
            ? 'Your glider is broken.'
            : kind !== 'wing' && s.money < price
              ? `It costs $${price} to enter.`
              : '';
    if (weekendDue(s))
      list.push({
        kind: 'wing',
        name: EVENTS.wing,
        sub: 'Three days, your own gear, your best flight each day counts',
        price: 0,
        why: missing('wing')
      });
    if (compsOpen(s) && SW.tour.on()) {
      for (const kind of ownsRx(s) ? ['sport', 'open'] : ['sport']) {
        const t = SW.tour.nextStop(s, kind),
          { days, price, prize, wait } = t;
        list.push({
          kind,
          name: `${t.name}, ${kind} class`,
          sub: `${days === 1 ? 'One day' : `${days} days`} at ${SW.tour.SITE_NAMES[t.site]}. $${prize.join(', $')} for the first three`,
          price,
          stop: t,
          why: wait ? `Begins in ${wait + 1} days: enter ${wait === 1 ? 'tomorrow' : `in ${wait} days`}.` : missing(kind, price)
        });
      }
    } else if (compsOpen(s)) {
      const { tube = 0, frame = 0 } = s.spares || {},
        sub = `Five days, a task a day. $${PRIZE[0]}, $${PRIZE[1]} and $${PRIZE[2]} for the first three. Spares: ${tube} tube, ${frame} frame`;
      list.push({ kind: 'sport', name: EVENTS.sport, sub, price: ENTRY, why: missing('sport') });
      if (ownsRx(s)) list.push({ kind: 'open', name: EVENTS.open, sub, price: ENTRY, why: missing('open') });
    }
    return list;
  }
  // Enter one; it begins the next morning
  function enter(kind) {
    const e = events().find(q => q.kind === kind);
    if (!e || e.why) return false;
    if (kind === 'cup')
      return change(s => {
        dayPasses(s);
        return away(s).enter(s);
      });
    change(s => {
      s.money -= e.price;
      s.fly = eventWing(s, kind);
      s.event = { kind, fresh: true, ...(e.stop ? { tour: SW.tour.eventOf(s, kind) } : {}) };
      dayPasses(s);
    });
    return true;
  }
  /* The event is over: your place (1 = first), and whether you scored at all. totals: the final standings of a comp of the Tour, best first.
     Returns what you take home, in words; again: the same words */
  function eventOver(place, scored, totals) {
    return change(s => {
      const e = s.event;
      if (!e) return '';
      if (e.over) return e.over;
      const i = place - 1,
        wing = e.kind === 'wing',
        // everybody who was in a Wingman Weekend is known for it afterwards; a competition takes points
        tour = e.tour && totals ? SW.tour.close(s, totals) : null,
        share = e.tour ? Math.min(1, e.tour.days / FULL_COMP) : 1, // (a short comp is worth less recognition)
        rec = wing ? WEEKEND_REC[i] || WEEKEND_REC[WEEKEND_REC.length - 1] : scored ? Math.round((COMP_REC[e.kind][i] || 25) * share) : 0,
        prize = tour ? tour.prize : !wing && scored ? PRIZE[i] || 0 : 0;
      s.xc += rec;
      earn(s, prize);
      if (e.own && s.wings[e.own]) s.fly = e.own; // (the rental goes back to the school)
      if (wing) {
        s.weekendEnd = s.day - 1; // (its last day is over)
        if (place === 1 && scored) s.weekendWon = true;
      }
      e.over = `${prize ? `You win $${prize}. ` : ''}${rec ? `+${rec} XC recognition.` : 'No points, no recognition.'}`;
      if (tour) {
        const { points, bet, season } = tour;
        if (bet && bet.won) earn(s, 2 * bet.stake);
        if (season) earn(s, season.prize);
        e.result = tour;
        e.over += ` +${points} Tour points.${bet ? ` The bet: you ${bet.won ? 'win' : 'lose'} $${bet.stake}.` : ''}`;
        if (season)
          e.over += ` The season is over: ${season.place === 1 ? 'you are the Tour champion' : `you came ${ordinal(season.place)}`}${season.prize ? `, and that pays $${season.prize}` : ''}.`;
      }
      return e.over;
    });
  }

  /* A day of a sport or open competition is flown. flight: { dist (m along the course), air (s), over (m above launch, the highest), goal };
     place: yours on the day, 1 = first. Returns it in words */
  function compDayRec(flight, place) {
    return change(s => {
      const kind = s.event && s.event.kind;
      if (!COMP_REC[kind]) return '';
      const times = kind === 'open' ? DAY_REC.OPEN : 1,
        { dist, air, over, goal } = flight,
        stats =
          (DAY_REC.km * dist) / 1000 + (DAY_REC.tenMin * air) / 600 + (DAY_REC.kft * Math.max(0, over)) / 304.8 + (goal ? DAY_REC.goal : 0),
        flying = Math.round(times * stats),
        standing = Math.round(times * (DAY_REC.place[place - 1] || DAY_REC.place[DAY_REC.place.length - 1]));
      s.xc += flying + standing;
      return `+${flying + standing} XC recognition for the day: ${flying} for your flying, ${standing} for your place.`;
    });
  }

  /* ---------- The other pilots of a day ---------- */
  // Who flies on a day of daily flying (src/modes/day-rivals.js): midday, once you may fly at midday yourself; aero, once their crew came over. null: nobody
  function company() {
    if (!current || !current.daily || far(current.site)) return null; // (in daily flying there are always the beginners)
    const s = look(),
      midday = !limitsOf(s) && fullKit(s),
      aero = s.flights >= CREW_AT;
    return { midday, aero };
  }
  const BEAT = { air: 3, top: 3, tricks: 5 }, // recognition for each pilot you beat, once a day: XC, and aero for the tricks
    BEAT_WORDS = { air: 'time in the air', top: 'height', tricks: 'trick points' };
  // You beat them: list of { name, what (a key of BEAT) }. Returns it in words
  const beat = list =>
    change(s =>
      Object.keys(BEAT)
        .map(what => {
          const names = list.filter(b => b.what === what).map(b => b.name),
            kind = what === 'tricks' ? 'aero' : 'xc',
            won = BEAT[what] * names.length;
          if (!won) return '';
          s[kind] += won;
          return `You beat ${names.join(', ')} on ${BEAT_WORDS[what]}: +${won} ${KIND_NAME[kind]} recognition.`;
        })
        .filter(Boolean)
        .join(' ')
    );

  /* ---------- Cards: what is due to be read before the next flight. All of them in order, and who says what: docs/CAREER-TIMELINE.md ---------- */
  // A pilot with a rating who has just come to the mountain (skipSchool): what the school would have told is told in the van, a card at each thing
  // (and a new pilot hears the same about tasks and the bed: newHere)
  const VAN_NEW = 5, // flights for which that goes on
    SPORT_WAITS = 3, // days after which a rated start hears that the Sport 3 and the Gecko are for sale
    JOE_WAITS = 2; // ...and after which Joe comes over, if the log was long enough for him from the start
  const begun = s => (s.headStart || { flights: 0 }).flights,
    newHere = s => daily(s) && !!SW.FEAT.vanHome && s.flights < (begun(s) || SOLO_AT) + VAN_NEW,
    ratedNew = s => newHere(s) && !!s.seen.rated && !!s.headStart;
  const CARDS = [
    ['welcome', () => true],
    ['h1', s => s.step > 0 || s.lesson >= SMALL_HILL.length],
    ['h2', s => s.step > 0],
    ['mountain', s => s.step > 0],
    ['debrief', s => daily(s) && !!SW.FEAT.vanHome && s.night && !s.seen.van && !s.seen.rated], // (Dusty, the evening after the school's last flight)
    ['gift', s => !!(s.wings.usedFalcon || {}).gift], // (your first glider, before the day is explained)
    ['daily', daily],
    ['dayTasks', newHere], // (Dusty on tasks...
    ['dayRest', newHere], // ...and on energy and the end of a day)
    ['tow', s => daily(s) && s.flights >= TOW_AT && !!(SW.aerotow && SW.aerotow.feat())], // (Jordan and the tug)
    ['spot', s => daily(s) && s.flights >= TEN_AT && s.flights < FREE_AT], // (Dusty on spot landings: after the landing of flight 10, else at the van's door)
    ['ten', s => daily(s) && s.flights >= TEN_AT && s.flights < FREE_AT],
    ['thermals', s => daily(s) && s.flights >= TEN_AT + 2 && s.flights < FREE_AT], // (the day of the first thermals: career-weather.js)
    ['aero', s => daily(s) && s.flights >= AERO_AT && (s.flights >= begun(s) + JOE_WAITS || !!s.done.wo1 || !!s.done.wo3)],
    ['monkey', s => daily(s) && !!s.done.wo3],
    ['vario', s => daily(s) && s.flights >= VARIO_AT && s.flights < FREE_AT && !s.kit.vario && !s.kit.nav],
    ['free', s => daily(s) && s.flights >= FREE_AT],
    ['sport3', s => daily(s) && flown(s, SPORT_CLASS) && !senior(s) && s.day >= ((s.headStart || {}).day || 0) + SPORT_WAITS], // (the Sport 3 and the Gecko are for sale)
    ['rio', s => daily(s) && Rio.invited(s)], // (Dusty brings Bia's postcard)
    ['moab', s => daily(s) && Moab.invited(s)], // (...and Cody's)
    ['weekend', s => daily(s) && s.flights >= WEEKEND_AT],
    ['xc', s => compsOpen(s) && s.flights >= FREE_AT], // (Greg comes over: cross-country, no sooner than his first task opens: hillsDue)
    ['comps', s => compsOpen(s) && !!s.seen.xc], // (...and then his invitation)
    ['promoted', s => daily(s) && senior(s)],
    ['open', s => daily(s) && advanced(s) && !ownsRx(s)], // (Greg: the open class gliders are for sale)
    ['alps', s => daily(s) && Alps.invited(s)], // (Greg brings Lena's postcard)
    ['valle', s => daily(s) && Valle.invited(s)], // (Willie, who runs the comps, brings Lupe's)
    ['dolomites', s => daily(s) && Dolo.invited(s)] // (Greg brings Nives's)
  ];
  // Over there only Lena talks
  const ALPS_CARDS = [
    ['alpsNieder', s => Alps.early(s)], // (you were here before the Niederhorn was)
    ['alpsWall', s => !Alps.early(s) && Alps.open(s, 'murren')],
    ['alpsRidge', s => Alps.open(s, 'mannlichen')],
    ['alpsSummit', s => Alps.open(s, 'schilthorn')],
    ['alpsCup', s => Alps.cupOpen(s)]
  ];
  // ...and in Rio Bia
  const RIO_CARDS = [
    ['rioRun', s => Rio.runOpen(s) && !s.done[Rio.RUN.key]],
    ['rioDone', s => !!s.done[Rio.RUN.key]]
  ];
  // ...and in Moab Cody
  const MOAB_CARDS = [['moabDone', s => !!s.done['moab.town']]];
  // ...and at Valle de Bravo Lupe
  const VALLE_CARDS = [['valleRace', s => Valle.cupOpen(s)]];
  // ...and in the Dolomites Nives
  const DOLO_CARDS = [
    ['doloEast', s => Dolo.open(s, Dolo.EAST)],
    ['doloDone', s => !!s.done[Dolo.TOUR]]
  ];
  const cardsOf = s =>
    !abroad(s) ? CARDS : { rio: RIO_CARDS, moab: MOAB_CARDS, valle: VALLE_CARDS, dolomites: DOLO_CARDS, alps: ALPS_CARDS }[tripOn(s)];
  function cards() {
    const s = look();
    if (s.event && !s.event.over) return [];
    return cardsOf(s)
      .filter(([key, when]) => !s.seen[key] && when(s))
      .map(([key]) => key);
  }
  const card = () => cards()[0] || null;
  /* The chalk talk that is due: the site you are at, the first time you are there (ui/chalk-talk.js). Lookout's is Dusty's to give in the
     air (ui/flight-talk.js), and his board comes once, in your first days in the van (ui/van-home.js) */
  const talkDue = () => {
    const s = look(),
      site = siteOf(s);
    return (site !== 'lookout' || (newHere(s) && SW.chalk.has(site))) && !s.seen[`talk_${site}`] ? site : null;
  };

  /* ---------- Your own menu picks, while a career flight is on ---------- */
  const PICKS = ['world', 'mode', 'glider', 'gliderHills'];
  function putBack() {
    let old = null;
    try {
      old = JSON.parse(store.get('careerBack'));
    } catch (e) {
      /* nothing to put back */
    }
    if (!old) return;
    for (const k of PICKS)
      if (old[k] != null) store.set(k, old[k]);
      else if (k === 'glider' || k === 'gliderHills') store.set(k, '');
    store.set('careerBack', '');
  }
  putBack(); // (the page was closed in the middle of a career flight)

  const event = () => (current && current.event) || null;

  /* ---------- DEV: straight to a part of the career ---------- */
  // name, and what the save is there. Cards from before it count as read; the ones it is about still come up
  const RICH = { kit: { pod: 1, helmet: 1, chute: 1, vario: 1 }, money: 500 },
    ownFalcon = () => ({ school: { h: 0, broken: 0 }, falcon: withParts('falcon') });
  const ALPS_AT = {
      ...{ step: 4, day: 45, flights: 40, hensonsFlights: 6, air: SPORT_CLASS.air * 3600, xc: SPORT_AT, weekendEnd: 44 },
      hensons: 1
    },
    ALPS_IN = { from: 28, there: 1, trips: 1, main: 1, siteDay: 45 },
    RIO_AT = { step: 4, day: 24, flights: 29, air: 4.5 * 3600, xc: 130 },
    RIO_IN = { ...Rio.fresh(), big: 5, there: 1, trips: 1 },
    VALLE_AT = { step: 4, day: 55, flights: 50, air: 9 * 3600, xc: SPORT_AT, weekendEnd: 54 },
    VALLE_IN = { ...Valle.fresh(), big: Valle.RULE.after, there: 1, trips: 1 },
    DOLO_AT = { step: 4, day: 65, flights: 60, air: 12 * 3600, xc: SPORT_AT, weekendEnd: 64 },
    DOLO_IN = { ...Dolo.fresh(), big: Dolo.RULE.after, there: 1, trips: 1, siteDay: 65 };
  const STAGES = [
    ['start', 'The welcome card', {}],
    ['h1', 'H1, the big hill', { lesson: 1 }],
    ['h2', 'H2, first mountain flight', { step: 1, day: 2 }],
    ['prone', 'First prone flight', { step: 1, day: 2, upright: true, flights: 1 }],
    ['falcon', 'The Falcon at Lookout', { step: 3, day: 3, flights: 2 }],
    ['daily', 'Daily flying, flight 5', { step: 4, day: 4, flights: 4 }],
    ['six', 'Flight 6', { step: 4, day: 6, flights: 5 }],
    ['spot', 'Flight 10, then spot landings', { step: 4, day: 8, flights: 9 }],
    ['ten', 'Flight 11, ten behind you', { step: 4, day: 9, flights: 10, money: 50 }],
    ['suki', 'Flight 11, then Suki', { step: 4, day: 9, flights: 10, money: 50 }],
    ['aero', 'Flight 15, the aero crew', { step: 4, day: 12, flights: 14, xc: 60 }],
    ['monkey', 'The monkey bar', { step: 4, day: 12, flights: 14, xc: 60, done: { wo1: 1, wo3: 1 } }],
    ['vario', 'Flight 19, the vario', { step: 4, day: 14, flights: 18, money: 50 }],
    ['free', 'Flight 21, open tasks', { step: 4, day: 15, flights: 20, xc: 100 }],
    ['sport', 'Sport 3 and Gecko', { step: 4, day: 18, flights: SPORT_CLASS.flights, air: SPORT_CLASS.air * 3600, xc: 110 }],
    ['weekend', 'Wingman Weekend', { step: 4, day: 22, flights: 30, xc: 120 }],
    ['comps', 'Competitions', { step: 4, day: 30, flights: 40, xc: SPORT_AT, weekendEnd: 29 }],
    ['promoted', 'Hill instructor', { step: 4, day: 38, flights: SENIOR.flights, air: SENIOR.air * 3600, xc: SPORT_AT, weekendEnd: 37 }],
    [
      'open',
      'Open class gliders',
      { step: 4, day: 50, flights: OPEN_CLASS.flights, air: OPEN_CLASS.air * 3600, xc: SPORT_AT, weekendEnd: 49 }
    ],
    ['rioSoon', 'Rio: one flight before the invitation', { ...RIO_AT, rio: { ...Rio.fresh(), big: 4 } }],
    ['rio', 'Rio: invited', { ...RIO_AT, rio: { ...Rio.fresh(), big: 5 } }],
    ['rioDay', 'In Rio, the Christ Run open', { ...RIO_AT, rio: RIO_IN, done: { 'rio.first': 1, 'rio.rocinha': 1 } }],
    ['moab', 'Moab: invited', { ...RIO_AT, moab: { ...Moab.fresh(), points: Moab.RULE.need } }],
    ['moabDay', 'In Moab', { ...RIO_AT, moab: { ...Moab.fresh(), points: Moab.RULE.need, there: 1, trips: 1 } }],
    ['alps', 'The Swiss Alps: invited', { ...ALPS_AT }],
    ['alpsDay', 'On the Niederhorn', { ...ALPS_AT, alps: { ...Alps.fresh(), ...ALPS_IN } }],
    [
      'alpsCup',
      'The Jungfrau Cup',
      {
        ...ALPS_AT,
        done: Object.fromEntries(Alps.TASKS.slice(0, Alps.RULE.cup).map(t => [t.key, 1])),
        alps: { ...Alps.fresh(), ...ALPS_IN },
        alpsCup: 1
      }
    ],
    ['valle', 'Valle de Bravo: invited', { ...VALLE_AT, valle: { ...Valle.fresh(), big: Valle.RULE.after } }],
    ['valleDay', 'At Valle de Bravo', { ...VALLE_AT, valle: VALLE_IN }],
    [
      'valleRace',
      'The El Peñón Classic Race',
      {
        ...VALLE_AT,
        done: Object.fromEntries([...Valle.TASKS.slice(0, Valle.RULE.race - 1), Valle.COURSES[0]].map(t => [t.key, 1])),
        valle: { ...VALLE_IN, guided: 1 }
      }
    ],
    ['dolomites', 'The Dolomites: invited', { ...DOLO_AT, dolomites: { ...Dolo.fresh(), big: Dolo.RULE.after } }],
    ['dolomitesDay', 'At Col Rodella', { ...DOLO_AT, dolomites: DOLO_IN }],
    [
      'dolomitesEast',
      'Over Cortina, at Duca d’Aosta',
      {
        ...DOLO_AT,
        done: Object.fromEntries(Dolo.TASKS.slice(0, Dolo.RULE.east).map(t => [t.key, 1])),
        dolomites: { ...DOLO_IN, site: Dolo.EAST, guided: { rodella: 1 } }
      }
    ],
    ['tour', 'The Tour, before its first comp', { step: 4, day: 40, flights: 60, air: 12 * 3600, xc: 600, weekendEnd: 38, tourAt: 0 }],
    [
      'tourFinal',
      'The Tour, before the Final',
      { step: 4, day: 40, flights: 90, air: 30 * 3600, xc: 2000, weekendEnd: 38, tourAt: 2, tourIn: 'open' }
    ]
  ];
  // The first of CARDS that is still to be read there
  const BEFORE = {
    start: 'welcome',
    h1: 'h1',
    h2: 'h2',
    prone: 'daily',
    falcon: 'daily',
    daily: 'daily',
    six: 'spot',
    spot: 'spot',
    suki: 'thermals',
    ten: 'ten',
    vario: 'vario',
    free: 'free',
    aero: 'aero',
    monkey: 'monkey',
    sport: 'sport3',
    weekend: 'weekend',
    comps: 'xc', // (Greg on cross-country, then the comps card)
    promoted: 'promoted',
    open: 'open',
    rioSoon: 'rio',
    rio: 'rio',
    rioDay: 'rio',
    moab: 'moab',
    moabDay: 'moab',
    alps: 'alps',
    alpsDay: 'alps',
    alpsCup: 'alps',
    valle: 'valle',
    valleDay: 'valle',
    valleRace: 'valle',
    dolomites: 'dolomites',
    dolomitesDay: 'dolomites',
    dolomitesEast: 'dolomites',
    tour: 'open',
    tourFinal: 'open'
  };
  // No card can have been heard before it was due: takes those out of `seen` that a jump or a step of the test list put there too early, or the
  // person would never come (and an invitation counts as open once it was read)
  function unhear(s) {
    for (const [key, when] of [...CARDS, ...ALPS_CARDS, ...RIO_CARDS, ...MOAB_CARDS, ...VALLE_CARDS, ...DOLO_CARDS]) {
      if (!s.seen[key] || key === 'gift') continue; // (the free Falcon comes as the save is read)
      s.seen[key] = 0;
      if (when(s)) s.seen[key] = 1;
    }
    return s;
  }
  function jump(key) {
    const [, , at] = STAGES.find(q => q[0] === key),
      s = { ...fresh(), ...JSON.parse(JSON.stringify(at)) };
    s.falconFlights = Math.max(0, s.flights - 2);
    if (s.flights >= FREE_AT) Object.assign(s, JSON.parse(JSON.stringify(RICH)), { wings: ownFalcon(), fly: 'falcon' });
    if (key.startsWith('alps')) {
      Object.assign(s, { money: 800, wings: { ...ownFalcon(), sport: withParts('sport') }, fly: 'sport' });
      s.kit.nav = 1;
      s.done.hills = 1;
      if (key !== 'alps') s.seen.alps = 1;
      if (s.alpsCup) {
        for (const card of ['talk_niederhorn', 'alpsWall', 'alpsRidge']) s.seen[card] = 1;
        const [course] = Object.keys(Alps.SITES).flatMap(site => Alps.all().filter(t => t.course && t.site === site));
        if (course) s.done[course.key] = 1;
        s.alps.arrived = 1;
        delete s.alpsCup;
      }
    }
    if (key.startsWith('rio')) {
      Object.assign(s, { money: 450, wings: { ...ownFalcon(), sport: withParts('sport') }, fly: 'sport' });
      s.done.hills = 1;
      if (key === 'rioDay') {
        s.seen.rio = 1;
        s.rio.arrived = s.rio.guided = 1;
      }
    }
    if (key.startsWith('moab')) {
      Object.assign(s, { money: 450, wings: { ...ownFalcon(), gecko: withParts('gecko') }, fly: 'gecko' });
      s.done.hills = 1;
      if (key === 'moabDay') s.seen.moab = s.moab.arrived = 1;
    }
    if (key.startsWith('valle')) {
      Object.assign(s, { money: 800, wings: { ...ownFalcon(), sport: withParts('sport') }, fly: 'sport' });
      s.kit.nav = 1;
      s.done.hills = 1;
      if (key !== 'valle') s.seen.valle = s.valle.arrived = 1;
      if (key === 'valleRace') s.seen.talk_penon = 1;
    }
    if (key.startsWith('dolomites')) {
      Object.assign(s, { money: 800, wings: { ...ownFalcon(), sport: withParts('sport') }, fly: 'sport' });
      s.kit.nav = 1;
      s.done.hills = 1;
      if (key !== 'dolomites') s.seen.dolomites = s.dolomites.arrived = 1;
      if (key === 'dolomitesEast') s.seen.talk_rodella = s.seen.doloEast = 1;
    }
    if ('tourAt' in at) {
      delete s.tourAt;
      Object.assign(s, { money: 3000, wings: { school: { h: 0, broken: 0 }, sport: withParts('sport') }, fly: 'sport' });
      Object.assign(s.seen, { open: 1 });
      const { tourAt, tourIn = 'sport' } = at;
      delete s.tourIn;
      if (tourIn === 'open') Object.assign(s, { wings: { ...s.wings, rx: withParts('rx') }, fly: 'rx' });
      SW.tour.played(s, tourIn, tourAt);
    }
    const due = CARDS.findIndex(([card]) => card === BEFORE[key]);
    for (const [card] of CARDS.slice(0, due)) s.seen[card] = 1;
    unhear(s);
    // ...and what is no card: Dusty in the air on the guided flights flown, in the van, and on the ridge
    if (s.step > 0 && s.flights) {
      const air = ['launch', 'mine', 'downwind', 'base', 'final', 'land'];
      if (s.flights > 1) air.push('yours', 'yourBase', 'yourFinal');
      if (s.flights > 2) air.push('box');
      for (const said of ['tour', ...air.map(id => `tour:${id}`)]) s.seen[said] = 1;
    }
    if (s.flights > SOLO_AT) s.seen.van = 1;
    if (s.flights >= FREE_AT) s.seen.ridge = 1;
    const { SCHOOL, GUIDED } = SW.careerTasks;
    const T = [...SCHOOL.slice(0, 4), ...GUIDED, ...SCHOOL.slice(4)];
    for (const t of T.slice(0, s.step < 4 ? Math.min(s.flights, 4) : s.flights)) s.done[t.key] = 1;
    // (the tutorial opens a lesson only after the one before it)
    const passed = s.step > 0 ? built().length : s.lesson;
    if (passed) store.set('lessons', String(Math.max(passed, parseInt(store.get('lessons') || '0', 10) || 0)));
    write(s);
  }
  const dev = {
    STAGES,
    jump,
    unhear,
    // what: 'money', 'energy', 'xc', 'aero', 'flights', 'hours' (on the glider you fly), 'airtime' (hours in the air) or 'nav' (hours with the thermal assistant vario)
    add: (what, n) =>
      change(s => {
        if (what === 'hours') s.wings[s.fly].h = Math.max(0, s.wings[s.fly].h + n);
        else if (what === 'airtime') s.air = Math.max(0, s.air + n * 3600);
        else if (what === 'nav') s.navAir = Math.max(0, s.navAir + n * 3600);
        else s[what] = U.clamp(s[what] + n, 0, what === 'energy' ? ENERGY.most : Infinity);
      }),
    // Every glider and all the gear, new
    allGear: () =>
      change(s => {
        s.kit = { pod: 1, helmet: 1, chute: 1, vario: 1, nav: 1, gloves: 1, pants: 1, jacket: 1 };
        for (const k of ['falcon', 'malibu', 'sport', 'gecko', 'rx', 't3']) s.wings[k] = withParts(k);
        s.grounded = false;
      }),
    noGear: () =>
      change(s => {
        s.kit = {};
        s.wings = { school: { h: 0, broken: 0 } };
        s.fly = 'school';
      }),
    break: () => change(s => (s.wings[s.fly].broken = 1)),
    total: () => change(s => (s.wings[s.fly].broken = TOTAL)),
    tear: () => change(s => (s.wings[s.fly].torn = 1)),
    // The first task you have counts as done
    taskDone: () =>
      change(s => {
        const [t] = tasksOf(s);
        if (!t || daily(s) === false) return '';
        s.done[t.key] = 1;
        s[t.kind] += t.rec;
        return t.name;
      })
  };

  SW.career = {
    HENSONS,
    mountain,
    sitesOpen: () => sitesOpen(look()),
    siteOpen: () => siteOpen(look()),
    sitePickDue: () => sitePickDue(look()),
    joinHensons,
    pickSite,
    travel,
    // Are you on a trip (modes/career-alps.js, career-rio.js, career-moab.js, career-valle.js, career-dolomites.js)? inRio, inMoab, inValle, inDolomites: on that one. trip: your part of its save
    abroad: () => abroad(look()),
    inRio: () => abroad(look()) && Rio.there(look()),
    inMoab: () => abroad(look()) && Moab.there(look()),
    inValle: () => abroad(look()) && Valle.there(look()),
    inDolomites: () => abroad(look()) && Dolo.there(look()),
    trip: () => away(look()).of(look()),
    // The points of a first flight at `site` that are still to be flown (ui/alps-guide.js), or null
    guide: site => (tripTo(site) || Alps).guide(look(), site),
    alpsOf: () => Alps.of(look()),
    tripOpen: () => tripOpen(look()),
    rioTrips: () => Rio.feat() && Rio.of(look()).trips,
    rioOpen: () => tripOpen(look(), Rio),
    moabTrips: () => Moab.feat() && Moab.of(look()).trips,
    moabOpen: () => tripOpen(look(), Moab),
    valleTrips: () => Valle.feat() && Valle.of(look()).trips,
    valleOpen: () => tripOpen(look(), Valle),
    dolomitesTrips: () => Dolo.feat() && Dolo.of(look()).trips,
    dolomitesOpen: () => tripOpen(look(), Dolo),
    // The race of the trip you are on: its rules (modes/career-alps.js, career-valle.js), and how it stands, or null
    race: () => away(look()),
    cup: () => away(look()).of(look()).cup || null,
    seenArrival: () => change(s => (away(s).of(s).arrived = away(s).of(s).trips)),
    cupRead: () => change(s => away(s).read(s)),
    site: () => siteOf(look()),
    PHOTO_PAY,
    discover,
    photoPay,
    shot: key => !!look().shots[key],
    STEPS,
    LIMITS,
    ON_FEET,
    PRIZE,
    PRICE,
    PARTS,
    PART_NAME,
    FIX,
    WAGE,
    DAILY,
    SENIOR,
    SPORT_CLASS,
    OPEN_CLASS,
    SPONSOR,
    SOLO_AT,
    WINGS,
    EFF_MOST,
    EFF_FULL,
    SPORT_AT,
    SINK,
    FREE_AT,
    TEN_AT,
    VARIO_AT,
    WEEKEND_AT,
    KIND_NAME,
    // The kind of weather day to draw next in daily flying, or null (modes/career-weather.js, modes/full-day.js)
    weatherDue: () => (current && current.daily ? SW.careerWeather.due(look()) : null),
    on: () => !!current,
    current: () => current,
    upright: () => !!(current && current.upright),
    apron: () => !!(current && current.apron),
    hill: () => (current && current.hill) || null,
    // The best instrument you own, as src/render/vario.js calls them; without one there is no gauge on the screen and no sound either
    bestVario: () => (look().kit.nav ? 'thermal' : look().kit.vario ? 'classic' : 'off'),
    thermalLevel: () => thermalLevel(look()),
    noVario: () => !!current && !look().kit.vario && !look().kit.nav,
    senior: () => senior(look()),
    advanced: () => advanced(look()),
    wage: () => wage(look()),
    dayPay: () => dayPay(look()),
    lessonEarlier: () => (current ? LESSON_EARLIER : 0),
    landedOut,
    treeTier,
    // The worst a crash can do to the glider you are on: the school's Falcon breaks its control frame at the most, so it can always be mended
    worst: () => (current && look().fly === 'school' ? TOTAL - 1 : TOTAL),
    treeTear,
    withGear,
    yourGear,
    TOTAL,
    LOSS,
    RIDE,
    TOWS,
    TOW_AT,
    mayTow,
    towOpen,
    takeOff,
    towDone,
    ENERGY,
    REST,
    LATE,
    restPicks,
    rest,
    lateLaunch,
    energyNow,
    canWork: hours => canWork(look(), hours),
    // The hour the day begins for you when you slept in, else null (src/modes/full-day.js)
    late: () => (look().late === look().day ? LATE : null),
    school: () => !!current && !current.daily && !!STEPS[current.step].tasks,
    guided: () =>
      !!current &&
      !current.towed &&
      current.site === 'lookout' &&
      (current.glider === 'alpha' || likeOf(current.glider) === 'falcon') &&
      guidedNext(look()),
    // Is the landing field without its target on this flight?
    noTarget: () => !!current && current.lesson === undefined && !current.event && current.site === 'lookout' && noTarget(look()),
    soloChoice: () => soloChoice(look()),
    solo: () => !!look().solo,
    setSolo: on => change(s => (s.solo = on ? 1 : 0)),
    extras: () => extrasOf(look()),
    // What the day that just ended paid: nothing without a flight
    paidFor: () => (look().flew === look().day - 1 ? dayPay(look()) : 0),
    daily: () => !!(current && current.daily),
    // Has Joe told you about the monkey bar (src/sim/monkey-bar.js)?
    monkey: () => !!look().seen.monkey,
    // May the game speak of loops? In career mode only once you own a Litespeed
    loops: () => !current || ownsRx(look()),
    // Is there time to work and to go to the shop? In daily flying, and between the flights of a Wingman Weekend
    offHours: () => !!(current && (current.daily || current.event === 'wing')),
    event,
    // The competition's own save, beside the ones flown outside career mode (src/modes/comp.js)
    comp: () => ['sport', 'open'].includes(event()),
    // Its courses, day by day, when it is one of the Tour
    compTasks: () => ((look().event || {}).tour || {}).tasks || null,
    edit: change,
    compsOpen: () => compsOpen(look()),
    next,
    goal,
    tasks: () => tasksOf(look()),
    shutCourses: () => (abroad(look()) ? away(look()).shut(look()) : []), // (courses over there that open later)
    course: () => courseOf(look()),
    pickCourse: key => change(s => (s.course = key)),
    judge,
    company,
    BEAT,
    AERO_AT,
    CREW_AT,
    beat,
    dayOver: () => change(dayPasses),
    blocked,
    warned,
    stop,
    opensAt,
    timeShut,
    nap,
    NAP,
    MIDDAY,
    GUIDE_FLIGHTS,
    limits: () => limitsOf(look()),
    launchEase,
    // Over the ridge without a parachute? over: m over launch
    noChute: over => !!current && !!current.daily && over > OVER && !look().kit.chute && !lent(),
    fullKit: () => fullKit(look()),
    // For src/sim/breakup.js: what is left of the sail of glider k, 0 bagged out (the school's) .. 1 new, and whether you have a parachute to throw
    sailLeft: (k = look().fly) => (k === 'school' || !look().wings[k] ? 0 : sailPts(look().wings[k]) / SAIL_PTS),
    hasChute: () => !current || !!look().kit.chute || lent(),
    // The warm clothes you wear, for src/sim/cold.js: { gloves, pants, jacket }, 1 for each you own
    clothes: () => look().kit,
    worn,
    flying,
    hasPart,
    sailSet,
    paintOf,
    lookOf,
    setLook,
    designs,
    setDesigns,
    efficiency: () => efficiency(look()),
    effParts: () => effParts(),
    wirePts: () => wirePts(),
    shop,
    buy,
    ads,
    buyAd,
    needs,
    getNeeds,
    planTerms,
    payOff,
    FOOD,
    eat,
    eaten: key => eaten(look(), key),
    restFor,
    wakes,
    firstWingOnly,
    compHours,
    shutAt: hour => !!hoursShut(look(), hour), // do your launch hours keep you down then?
    // What you are paying off, or null
    plan: () => look().plan,
    // What the day that just ended did to the plan: { name, paid, late, left }, or null
    planned: () => (look().planDay && look().planDay.day === look().day - 1 ? look().planDay : null),
    sailLeftOf: h => sailPts({ h }),
    SAIL_PTS,
    goods,
    AD_DAYS,
    sellPrice: k => sellPrice(look(), k),
    sell,
    flyWith,
    mayFly: k => mayFly(look(), k),
    BOXES,
    owned: () => yours(look()).length,
    boxes: () => (daily(look()) ? boxesOf(look()) : ['school', null, null]), // (at school there is one glider, the school's)
    boxOf: k => boxesOf(look()).indexOf(k), // the number of its box, -1: none
    // Flying a glider of your own, so there is still the school's to fall back on (src/modes/full-day.js)
    hasRental: () => look().fly !== 'school',
    spared: () => !!(current && current.spared),
    workHours,
    gigs,
    workGig,
    work,
    events,
    enter,
    compDayRec,
    eventOver,
    // True once for an event that was just entered
    freshEvent: () =>
      change(s => {
        const is = !!(s.event && s.event.fresh);
        if (is) delete s.event.fresh;
        return is;
      }),
    dev,
    card,
    cards,
    skipSchool,
    readCard: key => change(s => (s.seen[key] = 1)),
    talkDue,
    ratedNew: () => ratedNew(look()),
    readTalk: site => change(s => (s.seen[`talk_${site}`] = 1)),
    progress: read,
    look, // the same, not to be changed
    // Set up the next flight, and return it
    begin() {
      if (!current) {
        const picks = {};
        for (const k of PICKS) picks[k] = store.get(k);
        store.set('careerBack', JSON.stringify(picks));
      }
      if ((read().event || {}).over) change(s => (s.event = null));
      current = next();
      if (current.daily && look().gigs.day !== current.day) change(s => (s.gigs = { day: s.day, list: drawGigs() }));
      return current;
    },
    leave() {
      current = null;
      putBack();
    },
    RULES, // the newest saves this build knows (services/career-link.js)
    started: () => !!store.get('career'),
    restart() {
      store.set('career', '');
      store.set('dayCareerWing', '');
    },
    // DEV: count the next flight as done
    skip() {
      const s = read(),
        step = STEPS[s.step];
      if (step.lessons) {
        // (the tutorial opens a lesson of its own only after the one before it)
        if (step.tutorial && s.lesson < built().length)
          store.set('lessons', String(Math.max(s.lesson + 1, parseInt(store.get('lessons') || '0', 10) || 0)));
        if (++s.lesson >= step.lessons.length) {
          advance(s);
          dayPasses(s);
        }
      } else if (!s.event) {
        for (const t of tasksOf(s).slice(0, 1)) {
          if (!s.done[t.key]) s[t.kind] += t.rec;
          s.done[t.key] = 1;
        }
        s.flights++;
        if (likeOf(next().glider) === 'falcon') s.falconFlights++;
        if (!step.tasks) dayPasses(s);
        else if (!s.upright) s.upright = true;
        else {
          advance(s);
          dayPasses(s);
        }
      }
      write(s);
    }
  };
})();
