/* Daily flying at Lookout, three flight types that fly the day from dawn to dusk (docs/FULL-DAY.md, docs/DAILY-FLYING.md):
     Daily flying   one day, as many flights as you like
     Daily comp     five such days in a row against five other pilots (modes/day-rivals.js), for the most time in the air and the greatest height
     Wingman Weekend   three such days against ten, who launch when you do. The best flight of each day counts (modes/wingman.js says what one is worth)
   This file is their rules and their records; the clock and the weather are src/sim/day.js, the place you wait between flights, its buttons and the
   results are src/ui/setup-area.js. In the code a day with a clock is a "Full day" for all of them, and one against other pilots a `contest`.

   The rules:
     - LAUNCH starts the day at dawn, or goes on with the one under way.
     - Every day has a wind of its own, drawn from a bell curve (WIND): mostly weak to high, seldom calm or very strong.
     - ...a warmest hour that is warmer or colder (src/sim/temperature.js), and a plan for how that wind turns during the day, and whether the clouds over-develop (src/sim/day-weather.js).
     - You fly as often as you like. After a flight you are back on top an hour later (BACK_UP_H), or four hours later when it broke a tube
       (REPAIR_H, crash tier 1 in src/render/crash-fx.js). Anything worse, an injury, or
       hitting a tree ends the day.
     - The day is over at dusk, or when you press END THE DAY.
     - A flight that you leave from the pause menu never happened: you are back where the clock stood when you launched.
     - In the comp each day gives up to 1,000 points for time in the air and 1,000 for height over launch, each against the best of that day (score).
       The glider is mended overnight, so whatever ended a day, you fly the next.

     - When a day ends, the next one's weather is drawn and its report shown (tomorrow()).

   Saved on this device, in the game's store:
     dayKind   'full' (Daily flying), 'comp' (Daily comp), 'wing' (Wingman Weekend) or 'mid' (an ordinary free flight): what is picked in the menu
     dayWeather   the kind of weather picked on the DEV screen for new days (SW.dayWeather.PICKS)
     dayHigh   how warm new days get, picked there too (SW.temperature.PICKS)
     dayFog    'chance', 'thick', 'light' or 'none': the morning fog picked in the menu for Daily flying (FOG)
     fullDay, dayComp, dayWing   the day under way of each: { hour, over, why, wind: { mph, level, cross }, morning: { pick, kind, foggy, fromBehind },
               weather (the day's plan, src/sim/day-weather.js), high (how warm it gets, src/sim/temperature.js), forecast (its weather report,
               src/modes/forecast.js), told (you have seen it), next (the next day as drawn for the evening report: its wind, morning, weather, high,
               forecast, and in career mode `day`, the career day it is for), built (the gliders that are set up) and had (the one last by your side), both ui/setup-stages.js, setUp (the gliders that stand in front of their storage boxes, by the
               names of ui/glider-boxes.js), flights }: the clock
               (13.5 = 1:30 PM), whether the day is over and what ended it, the wind at launch from 2 to 4 PM (the speed, the wind level it is flown
               on and its direction in deg), the fog pick with the morning it gave (rollMorning).
               flights: [{ at, air, pts, how, top, tube }]: launched at, seconds in the air, points, how it ended, highest point (m above sea level), whether it
               broke a tube. dayComp also has others (the other pilots' day, modes/day-rivals.js snapshot) and done: [{ mph, rows: [{ name, you, air, top, n, pts }] }], the days flown.
               dayWing's flights also have { fly, land, what, where } (SW.wingman.points), as do its rows; it keeps tasks (a course for each day) and
               glider (the one the weekend is flown on) too, from its first day to its last.
     dayTracks.full, .comp, .wing   that day's flight tracks (ui/analysis.js packTrack), one for each flight, null where there is none
     best.lookout.free.v2.day        the best single flight (ui/menus.js bestKey)
     best.lookout.free.v2.wing, .wing.total   the best flight of a Wingman Weekend and the best weekend
     wingTrophies   [gold, silver, bronze]: how many of each you have won
     best.lookout.free.v2.day.total  the best whole day, .air the most time in the air in one (s)
   Uses: util/util.js, sim/day.js, sim/temperature.js, modes/forecast.js, modes/wingman.js, modes/day-rivals.js; once the game runs: app/shared.js (store), app/run-state.js (mode, worldKey), sim/wind.js.
   Used by: app/run-state.js, ui/menus.js, ui/scoreboard-ui.js, ui/setup-area.js, ui/hud.js, dev/dev-screen.js, modes/comp.js, modes/day-rivals.js. */
(function () {
  'use strict';
  const SITE = 'lookout',
    MODE = 'free',
    BACK_UP_H = 1, // hours from a landing to standing on top again
    REPAIR_H = 4, // the same after a broken tube
    COMP_DAYS = 5,
    BEST_WEEKEND = `best.${SITE}.${MODE}.v2.wing.total`,
    BEST_DAY = `best.${SITE}.${MODE}.v2.day.total`,
    BEST_AIR = `best.${SITE}.${MODE}.v2.day.air`;
  /* The day's wind, mph at launch from 2 to 4 PM: a bell curve round `middle`, `spread` its standard deviation. Under about 2 mph is a calm day,
     over 14 a very strong one: about 8 and 6 days in 100. */
  const WIND = { middle: 8, spread: 4, most: 20 };
  /* What kind of morning it is: how the air moves at launch at sunrise, and how foggy the valley is. The two belong together, as in life: a clear,
     still night lets cold air run down the mountain into the valley, where it fills up with fog, and a breeze from the valley stirs that fog away.
       chance  how many mornings are like this (together 1)
       foggy   how many of those have fog. Over all mornings that is 0.7
       fog     how much fog those have, from the least to the most: 0 none .. 1 all there can be (render/valley-fog.js)
       behind  mph: the wind from behind at launch at sunrise, from the least to the most; below 0 a headwind. Gone by 10 (`night` in sim/day.js) */
  const MORNINGS = {
    downhill: { chance: 0.5, foggy: 0.85, fog: [0.4, 1], behind: [2, 6] }, // the night wind runs down the mountain
    calm: { chance: 0.3, foggy: 0.75, fog: [0.2, 1], behind: [0, 0] },
    headwind: { chance: 0.2, foggy: 0.25, fog: [0.2, 0.5], behind: [-2, -5] } // a light one
  };
  const FOG = { chance: null, thick: 1, light: 0.35, none: 0 }; // the picks in the menu: how much fog, or null: by chance
  const MPH = 0.44704; // m/s

  const between = ([least, most], random) => least + (most - least) * random();
  /* A morning for a fog pick. By chance: the kinds as often as their `chance`. With a picked fog the kinds that go with it come up more often:
     with fog 6 in 10 have the night wind and hardly any a headwind, without fog half have a headwind. */
  function rollMorning(pick, random = Math.random) {
    const picked = FOG[pick],
      kinds = Object.keys(MORNINGS),
      often = kinds.map(kind => {
        const { chance, foggy } = MORNINGS[kind];
        return chance * (picked === null ? 1 : picked > 0 ? foggy : 1 - foggy);
      });
    let left = random() * often.reduce((sum, share) => sum + share, 0),
      i = 0;
    while (i < kinds.length - 1 && (left -= often[i]) >= 0) i++;
    const m = MORNINGS[kinds[i]],
      foggy = picked !== null ? picked : random() < m.foggy ? between(m.fog, random) : 0;
    return { pick, kind: kinds[i], foggy, fromBehind: between(m.behind, random) * MPH };
  }

  const day = SW.day;
  const KINDS = { full: 'fullDay', comp: 'dayComp', wing: 'dayWing', career: 'dayCareer', careerWing: 'dayCareerWing' }, // where each keeps its record
    DAYS = { full: 1, comp: COMP_DAYS, wing: SW.wingman.DAYS, career: 1, careerWing: SW.wingman.DAYS };
  // A day of career mode (modes/career.js) has a record of its own, whatever is picked in the menu, and so has its Wingman Weekend
  const school = () => !!(SW.career && SW.career.on());
  const recs = {}, // the records, once read
    tracks = {}; // and the tracks of their flights
  let launched = null; // the hour of the launch, while a flight is on
  const kind = () =>
      school()
        ? SW.career.event() === 'wing'
          ? 'careerWing'
          : 'career'
        : ['comp', 'wing'].includes(store.get('dayKind'))
          ? store.get('dayKind')
          : 'full',
    contest = () => kind() === 'comp' || weekend(), // against other pilots, over several days
    weekend = () => kind() === 'wing' || kind() === 'careerWing';
  const parsed = key => {
    try {
      return JSON.parse(store.get(key));
    } catch (e) {
      return null;
    }
  };
  const late = () => (school() ? SW.career.late() : null); // the hour you got up in career mode, when you slept in
  const fresh = () => ({
    hour: late() || day.DAWN,
    over: false,
    wind: null,
    morning: null,
    weather: null,
    high: null,
    forecast: null,
    told: false,
    flights: []
  });
  // A competition day of career mode that is not a whole day has hours of its own, { from, to }, or null (SW.career.compHours)
  const compDay = () => (kind() === 'career' ? SW.career.compHours() : null);
  const lastLaunch = () => (compDay() || {}).to || day.DUSK;
  function record() {
    const k = kind();
    if (recs[k]) return recs[k];
    let r = parsed(KINDS[k]);
    if (!r || r.morning?.pick === 'career' || !Array.isArray(r.flights) || !(r.hour >= day.DAWN)) r = fresh();
    if (k !== 'full' && !Array.isArray(r.done)) r.done = [];
    if (weekend() && !Array.isArray(r.tasks)) r.tasks = SW.wingman.drawTasks();
    return (recs[k] = r);
  }
  const save = () => store.set(KINDS[kind()], JSON.stringify(record()));
  const crew = () => kind() === 'career' && !!SW.career.company(), // career mode's days have other pilots too, but nobody keeps a score of them
    others = () => contest() || crew();
  // A contest: how the other pilots stand now, written down with your clock.
  const keepOthers = () => {
    if (others() && SW.dayRivals.on()) record().others = SW.dayRivals.snapshot();
  };
  const sum = (flights, what) => flights.reduce((total, f) => total + (f[what] || 0), 0);
  const highest = flights => flights.reduce((top, f) => Math.max(top, f.top || 0), 0);
  const compOver = r => !!r.done && r.done.length >= DAYS[kind()];

  function trackList() {
    const k = kind();
    if (!tracks[k]) {
      const list = parsed('dayTracks.' + k);
      tracks[k] = Array.isArray(list) ? list : [];
    }
    return tracks[k];
  }
  function keepTracks(list) {
    tracks[kind()] = list;
    store.set('dayTracks.' + kind(), JSON.stringify(list));
  }

  // The course of the weekend's day under way.
  const taskOf = r => r.tasks[Math.min(r.done.length, r.tasks.length - 1)];
  // A contest's other pilots, as they were kept, in the weather of that day and hour.
  function startOthers(r) {
    if (weekend()) SW.wingman.enter(taskOf(r));
    const unflown = r.away && !r.others;
    setAir(r);
    day.start(r.hour);
    SW.dayRivals.begin(r.others, r.over ? 0 : r.hour);
    if (unflown) withoutYou();
  }
  // The weekend's others launch on a day that you don't fly
  function withoutYou() {
    SW.dayRivals.launch(SW.dayWind.launchHour(SW.dayRivals.NOBODY));
    keepOthers(); // (so that they are on their way too when you leave now and come back)
  }
  // A day that is over makes way for a new one: the next day of the contest, or day 1 of a new one after its last.
  function nextDay() {
    const r = record();
    if (!r.over) return;
    while (r.closing) {
      // left before the others were down: they fly the rest of that day now, and after a totaled glider the rest of the weekend
      if (r.away && !r.others) {
        SW.dayRivals.stop();
        SW.rivals.reset();
      }
      if (!SW.dayRivals.on()) startOthers(r);
      SW.dayRivals.catchUp(24);
      finishDay();
    }
    const next = fresh();
    if (forecasted(r)) Object.assign(next, weatherOf(r.next)); // (the day the evening report was about)
    if (contest()) next.done = compOver(r) ? [] : r.done;
    if (weekend()) Object.assign(next, compOver(r) ? { tasks: SW.wingman.drawTasks() } : { tasks: r.tasks, glider: r.glider });
    recs[kind()] = next;
    keepTracks([]);
    save();
  }

  /* ---------- Tomorrow ---------- */
  /* The weather of the next day is drawn when a day ends, for the evening's report, and kept with the day that is over (`next`) until the next one
     begins with it. In career mode it is for one day of the career: after a day off another day is flown, with weather of its own. */
  const weatherOf = ({ wind, morning, weather, high, forecast, lesson }) => ({ wind, morning, weather, high, forecast, lesson });
  const forecasted = r => !!r.next && (!school() || r.next.day === SW.career.look().day);
  // Is there a next day with weather to tell about? Not after the last day of a competition, nor before the training hills or a comp flown outside this file
  function hasTomorrow(r) {
    if (!r.over || r.closing || (contest() && compOver(r))) return false;
    if (!school()) return true;
    const { site, event } = SW.career.next();
    return !!site && site !== 'hills' && event === (weekend() ? 'wing' : undefined);
  }
  // Draws the next day, with its report. The air on the hill is put back as it was: the results are still seen in it
  // What the evening tells of the next day: its report, and whether it is one for the tug
  const forNext = r => ({ forecast: r.next.forecast, tow: hasTug() && SW.dayWeather.towDay(r.next.weather) });
  function drawTomorrow() {
    const t = fresh(),
      was = {
        hour: day.hour,
        blow: day.blow,
        high: day.high,
        weather: day.weather,
        foggy: day.foggy,
        fromBehind: day.fromBehind,
        level: wind.level,
        cross: wind.dayCross,
        off: wind.dayOff
      };
    if (!t.wind) {
      const mph = drawWind(),
        level = nearest(mph);
      t.wind = { mph: level ? mph : 0, level, cross: wind.rollDay(level) };
      t.weather = SW.dayWeather.draw(weatherPick(), Math.random, hasTug());
    }
    t.high = t.high || SW.temperature.draw(highPick());
    t.morning = t.morning || rollMorning(contest() || school() ? 'chance' : SW.fullDay.fogPick());
    lessonDay(t);
    compAir(t);
    blowAs(t);
    day.foggy = t.morning.foggy;
    day.fromBehind = t.morning.fromBehind;
    t.forecast = SW.forecast.make(SW.forecast.truth());
    const { level, cross, off, hour, ...air } = was;
    setWind(level);
    Object.assign(wind, { dayCross: cross, dayOff: off });
    Object.assign(day, air);
    day.start(hour);
    return { ...weatherOf(t), ...(school() ? { day: SW.career.look().day } : {}) };
  }

  /* ---------- The day's wind ---------- */
  const speedOf = level => windEase(WLEVELS[level].mph * MPH) / MPH; // mph at launch
  // A draw from the bell curve, by the Box-Muller rule: 1 - random() is never 0.
  const drawWind = (random = Math.random) =>
    SW.util.clamp(WIND.middle + WIND.spread * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()), 0, WIND.most);
  const nearest = mph =>
    WLEVELS.reduce((best, _, level) => (Math.abs(speedOf(level) - mph) < Math.abs(speedOf(best) - mph) ? level : best), 0);
  /* The day's wind, drawn the first time it is asked for. The game's air has five levels; the day is flown on the nearest one, made as much stronger
     or weaker as it takes to blow at the day's own speed (day.blow). */
  function windOf(r) {
    if (!r.wind) {
      const mph = drawWind(),
        level = nearest(mph);
      r.wind = { mph: level ? mph : 0, level, cross: wind.rollDay(level) };
      r.weather = SW.dayWeather.draw(weatherPick(), Math.random, hasTug());
      save();
    }
    if (r.wind.mph === undefined) r.wind.mph = speedOf(r.wind.level); // (a day saved by an older build, with a wind picked in the menu)
    return r.wind;
  }

  const highPick = () => (store.get('dayHigh') in SW.temperature.PICKS ? store.get('dayHigh') : 'chance');
  // How warm the day gets, drawn the first time it is asked for
  const highOf = r => r.high || (r.high = SW.temperature.draw(highPick()));
  // The day's weather report, made the first time it is asked for. The day has to be under way.
  const forecastOf = r => r.forecast || (r.forecast = SW.forecast.make(SW.forecast.truth()));
  // DEV: something of the day under way was changed. Its report is made anew
  function changed(r) {
    r.forecast = null;
    if (day.on) {
      day.weather = r.weather;
      day.high = highOf(r);
      day.start(day.hour);
      forecastOf(r);
    }
    save();
  }
  // Is there a tug to fly behind on this kind of day? Then some days blow from the north or south (sim/day-weather.js). In career mode from
  // the flight the tug pilot takes you (SW.career.mayTow); not in a competition or a Wingman Weekend.
  const hasTug = () =>
    !!(SW.aerotow && SW.aerotow.feat()) && worldKey === SITE && (kind() === 'full' || (kind() === 'career' && SW.career.mayTow()));
  // A career day away from Lookout (Henson's Gap), where there is no tug
  const away = () => school() && typeof worldKey !== 'undefined' && worldKey !== SITE;
  /* A career day that was drawn, or left, at the other site: its weather comes with you, its other pilots and tracks don't. A north or south
     day is one for the tug, so where there is none the weather is drawn anew. */
  function moveTo(r) {
    if (!school() || (r.site || SITE) === worldKey) return void (r.site = worldKey);
    r.site = worldKey;
    delete r.others;
    keepTracks([]);
    if (away() && r.weather && SW.dayWeather.towDay(r.weather)) {
      r.weather = SW.dayWeather.draw(weatherPick(), Math.random, false);
      r.forecast = null;
    }
  }
  const weatherPick = () => (SW.dayWeather.PICKS.includes(store.get('dayWeather')) ? store.get('dayWeather') : 'chance');
  // Puts the day's air on the hill: its wind, its morning and its weather. The clock starts after it.
  function setAir(r) {
    windOf(r);
    highOf(r);
    if (!r.flights.length && !r.told) lessonDay(r);
    compAir(r);
    blowAs(r);
    keepMorning();
  }
  /* A day of a new career that is given one kind of weather on purpose (modes/career-weather.js). What the DEV screen picked for new days stays.
     The cross wind keeps the side it was first drawn from. */
  function lessonDay(r) {
    if (kind() !== 'career' || weatherPick() !== 'chance' || highPick() === 'cold') return;
    const lesson = SW.career.weatherDue();
    if (!lesson || r.lesson === lesson.key) return;
    r.lesson = lesson.key;
    r.high = Math.max(highOf(r), lesson.high || 0);
    const level = nearest(lesson.mph);
    const side = Math.random() < 0.5 ? -1 : 1;
    r.wind = { mph: lesson.mph, level, cross: side * (lesson.cross || 0) };
    r.weather = SW.careerWeather.plan(lesson);
    r.forecast = null;
  }
  // A competition day with hours of its own has no weather that shuts them: no wind over the back, no over-development
  function compAir(r) {
    if (!compDay() || weatherPick() !== 'chance' || !r.weather || r.weather.comp) return;
    r.weather = { kind: 'usual', spells: [], over: null, comp: 1 };
    r.forecast = null;
  }
  // The wind, the warmth and the weather of a day that has them
  function blowAs({ wind: { mph, level, cross }, high, weather }) {
    setWind(level);
    wind.dayCross = wind.dayOff = cross;
    day.blow = level ? mph / speedOf(level) : 1;
    day.high = high;
    day.weather = weather || null; // (none: a day saved by an older build stays steady)
  }

  // One morning for the whole day, until another fog is picked. A contest's comes by chance.
  function keepMorning() {
    const r = record(),
      pick = contest() || school() ? 'chance' : SW.fullDay.fogPick();
    if (!r.morning || r.morning.pick !== pick) r.morning = rollMorning(pick);
    day.foggy = r.morning.foggy;
    day.fromBehind = r.morning.fromBehind;
  }

  /* ---------- The comp ---------- */
  const overLaunch = top => Math.max(0, top - SW.dayRivals.LAUNCH);
  // The day's points: 1,000 for the most time in the air and 1,000 for the most height over launch, the others their share of it. Best first.
  function score(rows) {
    const most = Math.max(1, ...rows.map(r => r.air)),
      high = Math.max(1, ...rows.map(r => overLaunch(r.top)));
    return rows
      .map(r => ({ ...r, pts: Math.round((1000 * r.air) / most) + Math.round((1000 * overLaunch(r.top)) / high) }))
      .sort((a, b) => b.pts - a.pts || b.air - a.air);
  }
  // Everybody's day so far.
  function rows() {
    const r = record(),
      flights = r.away ? [] : r.flights;
    if (weekend()) {
      // your best flight of the day against theirs
      const row = (name, best, more) => ({ name, pts: 0, fly: 0, land: 0, air: 0, what: '', where: '', ...best, ...more });
      return [
        row('YOU', [...flights].sort(SW.wingman.better)[0], { you: true, n: flights.length, up: false }),
        ...SW.dayRivals.rows().map(({ name, best, n, up }) => row(name, best, { n, up }))
      ].sort(SW.wingman.better);
    }
    const you = { name: 'YOU', you: true, air: sum(flights, 'air'), top: highest(flights), n: flights.length, up: false };
    return score([you, ...SW.dayRivals.rows()]);
  }
  // The days flown added up: [{ name, you, air, top, pts }], best first. The weekend: { name, you, days: [points of each], pts, land, air }.
  function standings() {
    const all = new Map();
    if (weekend()) {
      for (const d of record().done)
        for (const { name, you, pts, land, air } of d.rows) {
          const t = all.get(name) || { name, you: !!you, days: [], pts: 0, land: 0, air: 0 };
          t.days.push(pts);
          t.pts += pts;
          t.land += land;
          t.air += air;
          all.set(name, t);
        }
      return [...all.values()].sort(SW.wingman.better);
    }
    for (const d of record().done || [])
      for (const { name, you, air, top, pts } of d.rows) {
        const t = all.get(name) || { name, you: !!you, air: 0, top: 0, pts: 0 };
        t.air += air;
        t.pts += pts;
        t.top = Math.max(t.top, top);
        all.set(name, t);
      }
    return [...all.values()].sort((a, b) => b.pts - a.pts || b.air - a.air);
  }

  // Keep a value when it is the best so far, with its date. Returns whether it is.
  function better(key, value) {
    if (!(value > (parseFloat(store.get(key)) || 0))) return false;
    store.set(key, String(value));
    store.set('date.' + key, new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' }));
    return true;
  }
  // Close the day, and keep its points and its time in the air when they are the best so far. In a contest the others fly on until all are down first.
  function close(why) {
    const r = record();
    r.over = true;
    r.why = why || '';
    if (contest()) r.closing = true; // (the others fly on: finishDay)
    if (weekend()) {
      // a day you never flew, or only in a wind they stayed on top for: they had to go without you
      if (SW.dayRivals.on() && !SW.dayRivals.flown()) withoutYou();
      return;
    }
    if (kind() === 'career') return SW.career.dayOver(); // (its days are not among your best ones)
    r.best = better(BEST_DAY, sum(r.flights, 'pts'));
    r.bestAir = better(BEST_AIR, sum(r.flights, 'air'));
  }
  // A contest's day is over for you and now everybody is down: write the day's results down.
  function finishDay() {
    const r = record();
    if (!r.closing) return;
    r.done.push({
      mph: windOf(r).mph,
      ...(weekend() ? { task: likeOf(r.glider) === 'falcon' ? null : taskOf(r) } : {}),
      rows: rows().map(({ name, you, air, top, n, pts, fly, land, what, where }) => ({
        name,
        ...(you ? { you: true } : {}),
        ...(weekend() ? { fly, land, what, where } : { top }),
        air,
        n,
        pts
      }))
    });
    if (weekend() && compOver(r)) {
      const all = standings(),
        place = all.findIndex(t => t.you);
      r.bestWeekend = !school() && better(BEST_WEEKEND, all[place].pts);
      if (place < 3 && all[place].pts > 0) {
        const won = trophies();
        won[place]++;
        store.set('wingTrophies', JSON.stringify(won));
      }
    }
    delete r.closing;
    delete r.others;
    /* A totaled glider ends the weekend for you, and the others fly the days that are left: a day at a time, each closing like any other. Your last
       day's flights stay for the results; `away` holds the wind you had, as each of the others' days draws its own. */
    if (r.out && !compOver(r))
      Object.assign(r, {
        closing: true,
        away: r.away || { mph: windOf(r).mph },
        wind: null,
        morning: null,
        weather: null,
        high: null,
        forecast: null
      });
    save();
    if (school()) SW.career.dayOver();
  }

  // [gold, silver, bronze]: how many of each you have won.
  function trophies() {
    const won = parsed('wingTrophies');
    return [0, 1, 2].map(i => (won && won[i]) || 0);
  }

  SW.fullDay = {
    BACK_UP_H,
    REPAIR_H,
    COMP_DAYS,
    WIND,
    drawWind,
    lastLaunch,
    // Career mode starts over, or enters an event: the day under way there is forgotten
    forgetCareer() {
      for (const k of ['career', 'careerWing']) {
        delete recs[k];
        delete tracks[k];
        store.set(KINDS[k], '');
        store.set('dayTracks.' + k, '');
      }
    },
    // Career mode's saves were changed from outside (services/career-link.js): read them again
    rereadCareer() {
      for (const k of ['career', 'careerWing']) {
        delete recs[k];
        delete tracks[k];
      }
    },
    // The clock jumps ahead while you are away from the hill (work, in career mode)
    pass(hours) {
      day.start(day.hour + hours);
      SW.fullDay.keepHour();
    },
    nearest,
    score,
    // It exists in free flight at Lookout, and on a career day at Henson's Gap or in the Swiss Alps...
    offered: () => typeof mode !== 'undefined' && mode === MODE && (worldKey === SITE || (school() && SW.career.mountain(worldKey))),
    // ...and is flown when one of its flight types is picked there.
    picked: () => !SW.igc.on() && SW.fullDay.offered() && (school() ? SW.career.offHours() : ['full', 'comp', 'wing'].includes(store.get('dayKind'))),
    comp: () => SW.fullDay.picked() && contest(), // one against other pilots: the Daily comp or the Wingman Weekend
    weekend: () => SW.fullDay.picked() && weekend(),
    days: () => DAYS[kind()], // how many days it has
    trophies,
    /* The gliders the picked flight type flies, or null for all of them. A weekend keeps the glider of its first flight: the two are not scored alike. */
    gliders() {
      if (!SW.fullDay.weekend()) return null;
      const r = record();
      return !school() && r.glider && !compOver(r) && (r.flights.length || r.done.length || r.over) ? [r.glider] : SW.wingman.GLIDERS;
    },
    // The course of the weekend's day under way, or of the next: { name, sub, stops }.
    course: () => SW.wingman.taskWords(taskOf(record())),
    // 'full', 'comp', 'wing' or 'mid'
    pick(k) {
      store.set('dayKind', k);
    },
    MORNINGS,
    rollMorning,
    fogPick: () => (store.get('dayFog') in FOG ? store.get('dayFog') : 'chance'),
    pickFog: pick => store.set('dayFog', pick),
    weatherPick,
    // DEV: the weather of new days, and of the day under way at once
    pickWeather(pick) {
      store.set('dayWeather', pick);
      const r = record();
      delete r.next;
      save();
      if (!r.wind || r.over) return;
      r.weather = SW.dayWeather.draw(pick, Math.random, hasTug());
      delete r.lesson;
      changed(r);
    },
    highPick,
    // DEV: how warm new days get, and the day under way at once
    pickHigh(pick) {
      store.set('dayHigh', pick);
      const r = record();
      delete r.next;
      save();
      if (!r.wind || r.over) return;
      r.high = SW.temperature.draw(pick);
      changed(r);
    },
    // The gliders you have set up in front of the storage boxes on the day under way (src/ui/glider-boxes.js)
    setUp: () => record().setUp || [],
    keepSetUp(list) {
      record().setUp = list;
      save();
    },
    // Which gliders are set up on the day under way, and which was last by your side (ui/setup-stages.js). id: as setUp holds them
    built: id => [].concat(record().built || []).includes(id),
    keepBuilt(id, yes) {
      const others = [].concat(record().built || []).filter(q => typeof q === 'string' && q !== id);
      record().built = yes ? [...others, id] : others;
      save();
    },
    had: () => record().had || null,
    keepHad(id) {
      record().had = id;
      save();
    },
    over: () => !!record().over,
    // How warm the day under way gets, °F, or null
    high: () => record().high || null,
    // Its weather report (src/modes/forecast.js), and whether you still have to see it: told() says so once a day
    forecast: () => forecastOf(record()),
    heard: () => !!record().told, // (the same, without counting as told)
    told() {
      const r = record();
      if (r.told || r.over) return false;
      r.told = true;
      save();
      return true;
    },
    /* The evening of a day that is over: the next day's report, { forecast }, or null when there is none.
       The first call draws that day (drawTomorrow) */
    tomorrow() {
      const r = record();
      if (!hasTomorrow(r)) return null;
      if (!forecasted(r)) {
        r.next = drawTomorrow();
        save();
      }
      return forNext(r);
    },
    /* The same for the page on which you pick how to rest (career mode), which can be opened from the menu: only a day already drawn is told. */
    restReport() {
      const k = SW.career.event() === 'wing' ? 'careerWing' : 'career',
        r = recs[k] || parsed(KINDS[k]);
      return r && r.over && r.next && r.next.day === SW.career.look().day ? forNext(r) : null;
    },
    // In career mode: the key of the weather day under way (modes/career-weather.js), or null
    lesson: () => (kind() === 'career' ? record().lesson || null : null),
    // The plan of the day under way (src/sim/day-weather.js), or null
    weather: () => record().weather || null,
    // a north or south day with a tug: nobody launches the mountain, the start is from the cart in the landing field (ui/setup-area.js)
    towDay: () => hasTug() && SW.dayWeather.towDay(record().weather),
    towPrice: () => (kind() === 'career' ? SW.career.TOWS[0].price : 0), // what the cheapest tow costs on this kind of day
    // The wind level the day is flown on. resetRun (app/run-state.js) asks it.
    windLevel: () => windOf(record()).level,
    nextDay,
    // Start the day, or go on with the one under way. Call it after resetRun(), which stops the clock and rolls the wind.
    begin() {
      nextDay();
      moveTo(record());
      setAir(record());
      if (compDay()) record().hour = Math.max(record().hour, compDay().from);
      day.start(record().hour);
      forecastOf(record());
      if (weekend() && (school() || (!record().flights.length && !record().done.length))) record().glider = GL.key; // (career mode may lend you another)
      if (others()) startOthers(record()); // (they have flown on while you were on your way back up)
      launched = null;
      keepOthers();
      save();
    },
    // The DEV screen's slider: put the clock at an hour, of the day under way or of the next one to be flown (then a finished day is cleared away).
    setHour(hour) {
      nextDay();
      record().hour = hour;
      if (day.on) day.start(hour);
      save();
    },
    // Waiting on top: remember the time now and then, so that closing the game loses nothing.
    keepHour() {
      record().hour = day.hour;
      keepOthers();
      save();
    },
    launch() {
      launched = day.hour;
      SW.fullDay.keepHour();
      if (crew()) SW.dayRivals.follow();
      if (weekend() && SW.dayRivals.on() && SW.dayWind.launchable()) SW.dayRivals.launch(day.hour); // (kept first: a flight you leave never happened for them either)
    },
    /* A flight is over. f: { pts, air (s), how (a few words on how it ended), top (m above sea level), tier (of the crash, 0 none), hurt, tree (hit one), track, won (the weekend: SW.wingman.yours) }.
       The clock moves on when you stand on top again (begin), so that the results, the analysis and the highlight reel keep the light you landed in. */
    recordFlight(f) {
      const r = record(),
        ends = f.tier >= 2 || f.hurt || f.tree,
        tube = f.tier === 1 && !ends;
      r.flights.push({
        at: launched === null ? day.hour : launched,
        air: Math.round(f.air),
        pts: Math.round(f.pts),
        how: f.how,
        top: Math.round(f.top || 0),
        ...(tube ? { tube } : {}),
        ...(school() ? { safe: !!f.safe, tricks: f.tricks || 0 } : {}),
        ...(f.won ? { pts: f.won.pts, fly: f.won.fly, land: f.won.land, what: f.won.what, where: f.won.where } : {})
      });
      const list = trackList().slice(0, r.flights.length - 1);
      while (list.length < r.flights.length - 1) list.push(null);
      keepTracks([...list, f.track || null]);
      launched = null;
      keepOthers();
      if (f.tier >= 3 && weekend() && !(school() && SW.career.hasRental())) r.out = true; // (as in a competition: src/modes/comp.js; career mode lends a rental)
      if (ends) {
        r.hour = day.hour;
        close(f.tree ? 'tree' : f.hurt ? 'hurt' : f.tier >= 3 ? 'totaled' : 'frame');
      } else {
        r.hour = Math.min(day.DUSK, day.hour + (tube ? REPAIR_H : BACK_UP_H));
        if (r.hour >= lastLaunch()) close(compDay() ? 'window' : tube ? 'repair' : 'sunset');
      }
      save();
    },
    end() {
      if (record().over) return;
      SW.fullDay.keepHour();
      close(day.hour >= lastLaunch() ? (compDay() ? 'window' : 'sunset') : 'ended');
      save();
    },
    // Seconds in the air as a clock, to the second, so that the flights of a day visibly add up to its total: "0:48", "25:10", "2:05:33".
    inAir(s) {
      const all = Math.round(s),
        two = n => String(n).padStart(2, '0'),
        h = Math.floor(all / 3600),
        min = Math.floor(all / 60) % 60;
      return h ? `${h}:${two(min)}:${two(all % 60)}` : `${min}:${two(all % 60)}`;
    },
    rows,
    crew,
    /* Career mode: which of the day's pilots your flights have beaten since you last asked: [{ name, what: 'air', 'top' or 'tricks' }]. Your safe flights
       from noon to 6 PM against the midday pilots, those of the same calm hours against the aerobatics crew. */
    beaten() {
      const won = [];
      if (!crew() || !SW.dayRivals.on()) return won;
      const mine = record().flights.filter(f => f.safe),
        part = f => (f.at < 12 ? 'am' : f.at >= 17 ? 'pm' : '');
      for (const p of SW.dayRivals.pilots().filter(q => q.beat))
        // (not the beginners)
        for (const theirs of p.flights) {
          const against = mine.filter(f => (p.aero ? part(f) === theirs.part : f.at >= 12 && f.at < 18));
          for (const what of p.aero ? ['tricks'] : ['air', 'top']) {
            const key = p.aero ? theirs.part : what;
            if (p.beat[key] || !against.some(f => f[what] > theirs[what])) continue;
            p.beat[key] = 1;
            won.push({ name: p.r.name, what });
          }
        }
      keepOthers();
      save();
      return won;
    },
    // DEV: this day at another hour, its other pilots from the start
    devHour(hour) {
      Object.assign(record(), { hour, over: false, others: null });
      save();
    },
    // DEV: a day without any wind
    calmDay() {
      Object.assign(record(), {
        wind: { mph: 0, level: 0, cross: 0 },
        weather: SW.dayWeather.steady(),
        morning: { ...record().morning, fromBehind: 0 },
        forecast: null
      });
      save();
    },
    /* The others fly on behind the results screen: to the hour you are back on top, or to the end of a day that is over (then its results are written
       down). done() when they are there. */
    flyOthers(done, tell) {
      const r = record();
      if (!others() || !SW.dayRivals.on()) return;
      SW.dayRivals.catchUpSoon(
        r.over ? 24 : r.hour,
        () => {
          if (r.closing) finishDay();
          else {
            keepOthers();
            save();
          }
          done();
        },
        tell
      );
    },
    // Back to a day that was left while the others were still flying it. Call it after resetRun().
    resumeOthers: () => startOthers(record()),
    waiting: () => !!record().closing, // the others are still flying a day that is over for you
    toBegin: () => !!record().closing && !!record().away && !record().others, // ...one that they have not begun (after you totaled your glider)
    dayRows: () => (record().done || []).slice(-1).flatMap(d => d.rows), // the results of the day flown last
    dayTask: () => SW.wingman.taskWords((record().done.slice(-1)[0] || {}).task), // and its course, on a weekend with one
    standings,
    // The track of each flight of the day, ready for the analysis (null where there is none).
    track: i => (trackList()[i] ? SW.analysis.unpack(trackList()[i]) : null),
    // Back to day 1 of the contest, with nothing flown.
    restartComp() {
      recs[kind()] = { ...fresh(), done: [], ...(weekend() ? { tasks: SW.wingman.drawTasks() } : {}) };
      keepTracks([]);
      save();
    },
    // What the menu and the results show.
    info() {
      const r = record(),
        done = r.done ? r.done.length : 0;
      return {
        started: r.flights.length > 0 || r.hour > day.DAWN,
        over: r.over,
        why: r.why || '',
        out: !!r.out, // you totaled your glider, and that ended your weekend
        hour: r.hour,
        flights: r.flights,
        pts: sum(r.flights, 'pts'),
        air: sum(r.flights, 'air'),
        top: highest(r.flights),
        mph: r.away ? r.away.mph : r.wind ? windOf(r).mph : null, // the day's wind, null until the day has begun
        best: !!r.best, // the best day so far
        bestAir: !!r.bestAir, // the most time in the air in a day so far
        bestPts: parseFloat(store.get(BEST_DAY)) || 0,
        mostAir: parseFloat(store.get(BEST_AIR)) || 0,
        bestFlight: weekend() ? [...r.flights].sort(SW.wingman.better)[0] || null : null, // the one that counts
        bestWeekend: !!r.bestWeekend, // the best weekend so far
        // the contest's day: the one under way, or the one just flown while its results show (1..)
        no: r.over && !r.closing ? done : done + 1,
        done,
        compOver: compOver(r)
      };
    }
  };
})();
