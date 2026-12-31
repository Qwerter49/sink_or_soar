/* The Tour: career mode's competitions as a season, and the pilots to beat in it (the career's end game). Behind SW_FEATURES.tour; without it career mode has
   its single five-day competitions.
     A season      the three comps of STOPS, one after the other: 1, 2 and 3 days in the sport class, 1, 3 and 7 in the open class. They are at Lookout, Henson's Gap
                   and in Florida. Each class has a season of its own. The next comp opens
                   GAP days after the last one and waits for you: none is missed. The place in a comp pays Tour points (POINTS x the comp's weight), which add up over
                   the season. After the last one the pilot on top is champion, and a new season begins. NEXT SEASON starts one at any time between two comps.
     The pilots    all ten of src/modes/rivals.js; the six of STARS have a character (words and faces: src/ui/rival-words.js). How they fly is their style
                   there. In a comp of the Tour a STAR also has a mood (mood), and after each season you won they all fly better (skillOf).
     Rivalry       your record against each pilot by comps (vs), and heat: ending next to each other, passing each other and bets add to it, time takes from it.
                   The hottest one is your rival.
     Bets          before a comp one of them may bet on ending in front of you. Your stake is paid at once and comes back double.
     Dropping out  the days you don't fly are worked out from the pilots' form, as in rivals.js quickDay, and you score nothing on them.
   All of it is in the career's save (career.js), as s.tour: see of(). The comp under way is s.event, with { tour: { stop, season, site, tasks, days } }, and its days
   are modes/comp.js's as ever.
   To change the season: STOPS, COURSES, GAP, POINTS, CHAMPION. Prices and prizes are on each comp. Who bets, and how much: BETS, stake.
   Uses: util/util.js; once the game runs: modes/comp.js, modes/rivals.js, modes/career.js. Used by: modes/career.js, modes/comp.js, modes/rivals.js, ui/career-ui.js,
     ui/tour-ui.js, ui/rival-words.js, testdrive/entries.js. Test: npm run tour. */
(function () {
  'use strict';
  const { clamp } = SW.util;
  const on = () => !!SW.FEAT.tour;

  // days, price ($ to enter), prize ($ for the first three), weight (of its Tour points)
  // sites: the first of them that there is (the DEV switch of its map is on). The big ones are away: their price has the trip in it
  const stop = (name, sites, days, price, prize, weight) => ({ name, sites, days, price, prize, weight });
  const SWAMP = SW.FEAT.florida ? 'Green Swamp Open' : 'Three Day Open'; // (no Florida names where its map is off: it is flown at Henson's)
  // Short seasons (the owner's wish): an average player finishes the sport one before moving up, in about 6 hours of play, and the open one in about 8
  const STOPS = {
    sport: [
      stop('Season Opener', ['lookout'], 1, 50, [300, 150, 75], 1), // (cheap and short: a way in for everybody)
      stop('Two Day Sprint', ['hensons'], 2, 150, [500, 250, 125], 1.25),
      stop(SWAMP, ['paradise', 'hensons'], 3, 350, [1400, 700, 350], 2)
    ],
    open: [
      stop('One Day Shootout', ['hensons'], 1, 100, [300, 150, 75], 1),
      stop(SWAMP, ['paradise', 'hensons'], 3, 350, [1400, 700, 350], 2),
      stop('Tour Final', ['lookout'], 7, 600, [2500, 1250, 600], 3)
    ]
  };
  /* The comp of the Alps is the Jungfrau Cup of the trip there (modes/career-alps.js), with its own rules, entry and prizes. The STARS fly in it, and it pays
     Tour points, once a season, whenever you are over there. A season without the trip goes on without it: nobody gets its points. */
  const AWAY = { name: 'Jungfrau Cup', where: 'the Swiss Alps', days: 3, weight: 3.5 };
  // The courses there are for a comp, by site and class
  const COURSES = {
    ...SW.COMP_TASKS.t7,
    paradise: { sport: ['xc', 'xs3', 'xs4', 'xs2', 'xs5'], open: ['xcr', 'xcp', 'xcs', 'xct', 'xco'] }
  };
  const SITE_NAMES = { lookout: 'Lookout', hensons: 'Henson\u2019s Gap', paradise: 'Paradise Airsports, Florida' };
  const GAP = 3, // days from the end of one comp to the first day of the next, at the least
    POINTS = [100, 80, 66, 55, 46, 38, 31, 25, 20, 16, 12], // by place, all eleven
    CHAMPION = { sport: [600, 300, 150], open: [1200, 600, 300] }, // $ for the first three of a season
    CLASSES = { sport: 'Sport class', open: 'Open class' },
    STARS = ['MARA', 'JONAS', 'LIA', 'THEO', 'NINA', 'OSKAR'],
    FIELD = [...STARS, 'PAULA', 'RAFE', 'SUKI', 'BEN'],
    BETTER = 0.12, // of what a pilot lacks to TOP, for each season you won...
    MOST_BETTER = 5, // ...up to this many
    TOP = 0.99,
    RIVAL_AT = 3, // heat that makes a rival
    KEEP = 8; // seasons kept in the history

  /* ---------- The save ---------- */
  const freshSeason = n => ({ n, stop: 0, pts: {}, places: [] }); // pts: { name: Tour points }, 'YOU' is you; places: yours in each comp so far; cup: yours in the Jungfrau Cup, once flown
  function of(s) {
    if (!s.tour)
      s.tour = {
        sport: freshSeason(1),
        open: freshSeason(1),
        won: { sport: 0, open: 0 }, // seasons you won
        next: 0, // the career day the next comp can begin on
        vs: {}, // { name: { w, l (comps you ended in front of them, and behind), run (the same one over and over: + you, - them) } }
        heat: {},
        rival: '',
        bet: null, // { who, stake }, for the comp under way
        told: { day: -1, said: [], met: {} }, // what they said: src/ui/rival-words.js
        past: [] // seasons that are over, the last one first: { n, cls, place, pts, champ, cut (1: you went on before its end) }
      };
    // (a season of a save from when they were longer: on to its last comp)
    for (const cls of ['sport', 'open']) s.tour[cls].stop = Math.min(s.tour[cls].stop, STOPS[cls].length - 1);
    return s.tour;
  }
  // The comp that an event is, of STOPS
  const stopOf = e => STOPS[e.kind][Math.min(e.tour.stop, STOPS[e.kind].length - 1)];
  const look = () => of({ tour: null, ...SW.career.look() });

  /* ---------- The season ---------- */
  const there = site => !!SW.worlds[site] && (!SW.worlds[site].feature || !!SW.FEAT[SW.worlds[site].feature]),
    siteOf = (cls, i) => STOPS[cls][i].sites.find(there) || 'lookout';
  // The courses of a comp: `days` of the ones at the site, beginning at another each season
  function tasksOf(cls, season, i) {
    const site = siteOf(cls, i),
      all = COURSES[site][cls],
      from = (season * 3 + i * 2) % all.length;
    return Array.from({ length: STOPS[cls][i].days }, (_, d) => [site, all[(from + d) % all.length]]);
  }
  // The comp that is next in a class: { ...of STOPS, i, season, site, wait (days until you can enter) }
  function nextStop(s, cls) {
    const t = of(s),
      { n, stop: i } = t[cls];
    return { ...STOPS[cls][i], i, season: n, site: siteOf(cls, i), wait: Math.max(0, t.next - 1 - s.day) };
  }
  // What s.event holds of it
  const eventOf = (s, cls) => {
    const { i, season, site, days } = nextStop(s, cls);
    return { stop: i, season, site, days, tasks: tasksOf(cls, season, i) };
  };
  // The Tour standings of a class, best first, all eleven: [{ name, pts, you }]
  function table(s, cls) {
    const { pts } = of(s)[cls];
    return ['YOU', ...FIELD].map(name => ({ name, pts: pts[name] || 0, you: name === 'YOU' })).sort((a, b) => b.pts - a.pts);
  }

  // Your record against a pilot after a comp that you ended at `at` and they at `i`
  function against(t, name, at, i) {
    const v = (t.vs[name] = t.vs[name] || { w: 0, l: 0, run: 0 }),
      ahead = at < i;
    v[ahead ? 'w' : 'l']++;
    v.run = ahead ? Math.max(0, v.run) + 1 : Math.min(0, v.run) - 1;
    heat(t, name, Math.abs(at - i) === 1 ? 2 : Math.abs(at - i) === 2 ? 1 : 0);
  }
  /* A comp is over. totals: [{ name, pts, you }], best first (comp.js totals). Writes down the points, the records, the bet and, after the last one,
     the season. Returns what it came to: { prize, season (null, or { place, champ, prize }), bet (null, or { who, stake, won }), points } */
  function close(s, totals) {
    const t = of(s),
      e = s.event,
      cls = e.kind,
      { weight, prize } = stopOf(e),
      S = t[cls],
      at = totals.findIndex(r => r.you),
      got = i => (totals[i].pts > 0 ? Math.round((POINTS[i] || POINTS[POINTS.length - 1]) * weight) : 0),
      out = { prize: at >= 0 && totals[at].pts > 0 ? prize[at] || 0 : 0, season: null, bet: null, points: at >= 0 ? got(at) : 0 };
    totals.forEach((r, i) => (S.pts[r.name] = (S.pts[r.name] || 0) + got(i)));
    S.places.push(at + 1);
    totals.forEach((r, i) => {
      if (!r.you) against(t, r.name, at, i);
    });
    if (t.bet) {
      const { who, stake } = t.bet,
        won = at < totals.findIndex(r => r.name === who);
      out.bet = { who, stake, won };
      t.bet = null;
      heat(t, who, 1);
    }
    cool(t);
    t.next = s.day + GAP;
    if (++S.stop >= STOPS[cls].length) {
      const all = table(s, cls),
        place = all.findIndex(r => r.you) + 1;
      out.season = { place, champ: all[0].name, prize: all[place - 1].pts > 0 ? CHAMPION[cls][place - 1] || 0 : 0 };
      if (place === 1) t.won[cls]++;
      endSeason(s, cls);
    }
    return out;
  }
  // Does the Cup count? Not without the trip's switch
  const away = () => on() && SW.careerAlps.feat();
  // The STARS as the Cup has them: [name, how good]. Its scale ends at 0.9, Lena's
  const cupField = (s, cls) =>
    SW.rivals.PILOTS.filter(p => STARS.includes(p.name)).map(({ name, skill }) => [
      name[0] + name.slice(1).toLowerCase(),
      0.92 * better(skill, of(s).won[cls])
    ]);
  /* The Cup is over. rows: its standings, best first: [{ name, pts, you }]. The pilots of the Tour take its points in the order they came in, the locals
     between them take none. Returns yours, 0 when it has already counted this season */
  function cupOver(s, cls, rows) {
    const t = of(s),
      S = t[cls],
      list = rows.map(r => ({ ...r, name: r.name.toUpperCase() })).filter(r => r.you || STARS.includes(r.name)),
      at = list.findIndex(r => r.you);
    list.forEach((r, i) => {
      if (!r.you) against(t, r.name, at, i);
    });
    cool(t);
    if (S.cup) return 0;
    S.cup = rows.findIndex(r => r.you) + 1;
    const got = i => (list[i].pts > 0 ? Math.round(POINTS[i] * AWAY.weight) : 0);
    list.forEach((r, i) => (S.pts[r.name] = (S.pts[r.name] || 0) + got(i)));
    return got(at);
  }
  function endSeason(s, cls, cut) {
    const t = of(s),
      all = table(s, cls),
      place = all.findIndex(r => r.you) + 1;
    t.past.unshift({ n: t[cls].n, cls, place, pts: all[place - 1].pts, champ: cut ? '' : all[0].name, ...(cut ? { cut: 1 } : {}) });
    t.past.length = Math.min(t.past.length, KEEP);
    t[cls] = freshSeason(t[cls].n + 1);
  }
  // NEXT SEASON: everybody from 0 again, records against the pilots stay. Not during a comp, nor before the season's first one
  const mayCut = (s, cls) => !s.event && (of(s)[cls].stop > 0 || !!of(s)[cls].cup);
  function cut(s, cls) {
    if (!mayCut(s, cls)) return false;
    endSeason(s, cls, true);
    return true;
  }

  /* ---------- Rivalry ---------- */
  const heat = (t, name, by) => STARS.includes(name) && (t.heat[name] = (t.heat[name] || 0) + by);
  // After each comp: old quarrels fade, and the hottest one is the rival. The one you have stays unless another is clearly hotter
  function cool(t) {
    for (const name of STARS) t.heat[name] = Math.round((t.heat[name] || 0) * 7.5) / 10;
    const top = STARS.reduce((a, b) => (t.heat[b] > t.heat[a] ? b : a));
    if (t.heat[top] >= RIVAL_AT * 0.75 && (!t.rival || t.heat[top] > t.heat[t.rival] + 0.5)) t.rival = top;
    else if (t.rival && t.heat[t.rival] < 0.5) t.rival = '';
  }
  // Somebody went past you in a comp's standings, or you past them
  const passed = names => SW.career.edit(s => names.forEach(name => heat(of(s), name, 1)));

  /* ---------- Bets ---------- */
  const BETS = { LIA: 0.6, OSKAR: 0.35, JONAS: 0.3, MARA: 0.15 }, // how likely each is to offer one before a comp, in this order
    STAKE = [20, 1000]; // $, the least and the most
  // $ to the next ten: 5% of what you have
  const stake = s => clamp(Math.round((s.money * 0.05) / 10) * 10, ...STAKE);
  // { who, stake } or null: nobody, or not the money
  function offer(s, rand = Math.random) {
    if (of(s).bet || s.money < stake(s)) return null;
    const who = Object.keys(BETS).find(name => of(s).told.met[name] && rand() < BETS[name] + (of(s).rival === name ? 0.3 : 0));
    return who ? { who, stake: stake(s) } : null;
  }
  const bet = b =>
    SW.career.edit(s => {
      if (of(s).bet || s.money < b.stake) return;
      s.money -= b.stake;
      of(s).bet = { who: b.who, stake: b.stake };
    });

  /* ---------- How they fly ---------- */
  // The comp of the Tour under way, or null
  const event = () => {
    if (!on() || !SW.career || !SW.career.on() || !SW.career.comp()) return null;
    const e = SW.career.look().event;
    return e && !e.over && e.tour ? e : null;
  };
  const better = (skill, won) => skill + Math.max(0, TOP - skill) * BETTER * Math.min(won, MOST_BETTER);
  // A pilot's skill today: with the seasons you won in this class, they train
  function skillOf(name, skill) {
    const e = event();
    return e ? better(skill, look().won[e.kind]) : skill;
  }
  /* What the comp does to a STAR: changes to the numbers of their style (rivals.js STYLES, CAUTION), or null. bold: glides lower and gives up later, faster and
     more often out; safe: the opposite. shadow: goes where you climb.
     Your rival is bold. On a later day the leader plays it safe, LIA and OSKAR go for it when they are behind, THEO never does. NINA is always your shadow. */
  const BOLD = { fast: 1.03, lowK: 0.88, margin: 0.6, arrive: 0.7, commit: -15 },
    SAFE = { fast: 0.98, lowK: 1.12, margin: 1.4, arrive: 1.3, commit: 15 };
  function moodOf(name, { rival, day, place }) {
    if (!STARS.includes(name)) return null;
    const shadow = name === 'NINA';
    if (day > 0 && place === 1 && name !== 'LIA') return { ...SAFE, shadow };
    if (name === 'THEO') return null;
    if (name === rival || (day > 0 && place > 3 && (name === 'LIA' || name === 'OSKAR'))) return { ...BOLD, shadow };
    return shadow ? { fast: 1, lowK: 1, margin: 1, arrive: 1, commit: 0, shadow } : null;
  }
  function mood(name, St) {
    const e = event();
    if (!e) return St;
    const totals = SW.comp.totals(),
      m = moodOf(name, { rival: look().rival, day: SW.comp.day, place: totals.findIndex(r => r.name === name) + 1 });
    return m
      ? {
          ...St,
          fast: St.fast * m.fast,
          lowK: St.lowK * m.lowK,
          margin: St.margin * m.margin,
          arrive: St.arrive * m.arrive,
          commit: St.commit + m.commit,
          shadow: m.shadow
        }
      : St;
  }

  /* ---------- Dropping out ---------- */
  // The points of `days` days without you, by form alone (the chances of rivals.js quickDay): { name: points }
  function without(days, won, rand = Math.random) {
    const sum = {};
    for (let d = 0; d < days; d++) {
      const day = SW.rivals.PILOTS.map(({ name, skill }) => {
        const k = clamp(better(skill, won) + (rand() - 0.5) * 0.12 - (rand() < SW.rivals.BAD_DAY(skill) ? 0.25 : 0), 0, 1),
          goal = rand() < 0.1 + 0.75 * k ** 1.6;
        return { name, at: goal ? 10 - (1.25 - 0.45 * k) * (0.9 + 0.2 * rand()) : rand() * Math.sqrt(k) };
      }).sort((a, b) => b.at - a.at);
      day.forEach((r, i) => (sum[r.name] = (sum[r.name] || 0) + (day.length + 1 - i) * 1000 + Math.round(400 + 500 * rand())));
    }
    return sum;
  }
  // The final standings when you fly no more of the comp under way
  function dropOut(s) {
    const { kind, tour } = s.event,
      flown = SW.compOf('t5', kind, tour.site),
      rest = without(tour.days - flown.day, of(s).won[kind]),
      had = Object.fromEntries(flown.totals().map(r => [r.name, r.pts]));
    return ['YOU', ...FIELD]
      .map(name => ({ name, pts: (had[name] || 0) + (rest[name] || 0), you: name === 'YOU' }))
      .sort((a, b) => b.pts - a.pts);
  }

  // DEV: a season with its first `stops` comps behind it, worked out by form with you as a pilot of skill `you`
  function played(s, cls, stops, you = 0.85) {
    const t = of(s);
    for (let i = 0; i < stops; i++) {
      const sum = without(STOPS[cls][i].days, 0),
        mine = STOPS[cls][i].days * 1000 * (4 + Math.round(8 * you * Math.random()));
      s.event = { kind: cls, tour: eventOf(s, cls) };
      close(
        s,
        [{ name: 'YOU', pts: mine, you: true }, ...FIELD.map(name => ({ name, pts: sum[name], you: false }))].sort((a, b) => b.pts - a.pts)
      );
      s.day += STOPS[cls][i].days + GAP;
    }
    s.event = null;
    if (!stops) return;
    t.told.willie = 1;
    for (const name of STARS) t.told.met[name] = 1;
  }

  SW.tour = {
    on,
    STOPS,
    AWAY,
    away,
    cupField,
    cupOver,
    SITE_NAMES,
    GAP,
    POINTS,
    CHAMPION,
    CLASSES,
    STARS,
    FIELD,
    of,
    look,
    siteOf,
    stopOf,
    nextStop,
    eventOf,
    table,
    close,
    mayCut,
    cut,
    passed,
    offer,
    bet,
    event,
    skillOf,
    moodOf,
    mood,
    without,
    dropOut,
    played
  };
})();
