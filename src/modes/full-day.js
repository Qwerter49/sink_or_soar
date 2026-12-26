/* Full day: the free flight at Lookout that lasts from just before sunrise to just after sunset (docs/FULL-DAY.md). This file is its rules and its record; the clock
   and the weather are src/sim/day.js, the place you wait between flights and its buttons are src/ui/setup-area.js.

   How it goes, a little like a competition:
     - LAUNCH starts the day at dawn, or goes on with the one under way.
     - You fly as often as you like. After a flight, landed or crashed, you are back on top an hour later (BACK_UP_S).
     - The day is over at dusk, or when you press END THE DAY. Its points are the flights' points added up.
     - A flight that you leave from the pause menu never happened: you are back where the clock stood when you launched.

   Saved on this device, in the game's store:
     dayKind   'full' or 'mid': which day is picked in the menu
     dayFog    'chance', 'thick', 'light' or 'none': the morning fog picked in the menu (FOG)
     fullDay   { hour, over, wind: { level, cross }, fog: { pick, foggy }, flights: [{ at, air, pts, how }] }: the clock (13.5 = 1:30 PM), whether
               the day is over, the wind pick with its direction for the day (deg), the fog pick with how foggy the day is (0..1), and each
               flight: launched at, seconds in the air, points, how it ended
     best.lookout.free.v2.day        the best single flight (ui/menus.js bestKey)
     best.lookout.free.v2.day.total  the best whole day
   Uses: util/util.js, sim/day.js; once the game runs: app/shared.js (store), app/run-state.js (mode, worldKey), sim/wind.js.
   Used by: ui/menus.js, ui/scoreboard-ui.js, ui/setup-area.js, ui/hud.js, dev/dev-screen.js. */
(function () {
  'use strict';
  const SITE = 'lookout',
    MODE = 'free',
    BACK_UP_S = 3600, // of the day: from a landing to standing on top again
    BEST_DAY = `best.${SITE}.${MODE}.v2.day.total`;
  /* How foggy the morning is, 0 none .. 1 the most there is (render/valley-fog.js), for each pick in the menu. By chance: 7 days in 10 have fog,
     anywhere from a few banks to a full valley. To change the chance: CHANCE; how little a foggy day can have: LEAST. */
  const CHANCE = 0.7,
    LEAST = 0.2;
  const FOG = {
    chance: (random = Math.random) => (random() < CHANCE ? LEAST + (1 - LEAST) * random() : 0),
    thick: () => 1,
    light: () => 0.35,
    none: () => 0
  };

  const day = SW.day;
  let rec = null, // the record, once read
    launched = null; // the hour of the launch, while a flight is on
  const fresh = () => ({ hour: day.DAWN, over: false, wind: null, fog: null, flights: [] });
  function record() {
    if (rec) return rec;
    try {
      rec = JSON.parse(store.get('fullDay'));
    } catch (e) {
      rec = null;
    }
    if (!rec || !Array.isArray(rec.flights) || !(rec.hour >= day.DAWN)) rec = fresh();
    return rec;
  }
  const save = () => store.set('fullDay', JSON.stringify(record()));
  const sum = (flights, what) => flights.reduce((total, f) => total + f[what], 0);

  // One wind direction for the whole day: the first flight's, until another wind is picked.
  function keepWind() {
    const r = record();
    if (r.wind && r.wind.level === wind.level) wind.dayCross = wind.dayOff = r.wind.cross;
    else r.wind = { level: wind.level, cross: wind.dayCross };
  }

  // And one morning's fog, until another one is picked.
  function keepFog() {
    const r = record(),
      pick = SW.fullDay.fogPick();
    if (!r.fog || r.fog.pick !== pick) r.fog = { pick, foggy: FOG[pick]() };
    day.foggy = r.fog.foggy;
  }

  // Close the day, and keep its points when they are the best so far.
  function close() {
    const r = record(),
      total = sum(r.flights, 'pts');
    r.over = true;
    r.best = total > 0 && total > (parseFloat(store.get(BEST_DAY)) || 0);
    if (r.best) {
      store.set(BEST_DAY, String(total));
      store.set('date.' + BEST_DAY, new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' }));
    }
  }

  SW.fullDay = {
    // It exists in free flight at Lookout, on DEV only while it is being built (SW.FEAT.fullDay, sim/day.js)...
    offered: () => SW.FEAT.fullDay && typeof mode !== 'undefined' && mode === MODE && worldKey === SITE,
    // ...and is flown when it is picked there. Midday is what you get if you change nothing.
    picked: () => SW.fullDay.offered() && store.get('dayKind') === 'full',
    pick(full) {
      store.set('dayKind', full ? 'full' : 'mid');
    },
    FOG,
    fogPick: () => (FOG[store.get('dayFog')] ? store.get('dayFog') : 'chance'),
    pickFog: pick => store.set('dayFog', pick),
    // Start the day, or go on with the one under way. Call it after resetRun(), which stops the clock and rolls the wind.
    begin() {
      if (record().over) rec = fresh();
      keepWind();
      keepFog();
      day.start(rec.hour);
      launched = null;
      save();
    },
    // The DEV screen's slider: put the clock at an hour, of the day under way or of the next one to be flown (then a finished day is cleared away).
    setHour(hour) {
      if (record().over) rec = fresh();
      rec.hour = hour;
      if (day.on) day.start(hour);
      save();
    },
    // Waiting on top: remember the time now and then, so that closing the game loses nothing.
    keepHour() {
      record().hour = day.hour;
      save();
    },
    launch() {
      launched = day.hour;
      SW.fullDay.keepHour();
    },
    /* A flight is over. how: a few words on how it ended. You are back on top an hour later: the clock moves on when you stand there again (begin),
       so that the results, the analysis and the highlight reel keep the light you landed in. */
    recordFlight(pts, airSeconds, how) {
      const r = record();
      r.flights.push({ at: launched === null ? day.hour : launched, air: Math.round(airSeconds), pts: Math.round(pts), how });
      launched = null;
      r.hour = Math.min(day.DUSK, day.hour + BACK_UP_S / 3600);
      if (r.hour >= day.DUSK) close();
      save();
    },
    end() {
      SW.fullDay.keepHour();
      close();
      save();
    },
    // What the menu and the results show.
    info() {
      const r = record();
      return {
        started: r.flights.length > 0 || r.hour > day.DAWN,
        over: r.over,
        hour: r.hour,
        flights: r.flights,
        pts: sum(r.flights, 'pts'),
        air: sum(r.flights, 'air'),
        best: !!r.best, // the best day so far
        bestPts: parseFloat(store.get(BEST_DAY)) || 0
      };
    }
  };
})();
