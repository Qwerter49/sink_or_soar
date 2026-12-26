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
     fullDay   { hour, over, wind: { level, cross }, morning: { pick, kind, foggy, fromBehind }, flights: [{ at, air, pts, how }] }: the clock
               (13.5 = 1:30 PM), whether the day is over, the wind pick with its direction for the day (deg), the fog pick with the morning it
               gave (rollMorning), and each flight: launched at, seconds in the air, points, how it ended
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
  let rec = null, // the record, once read
    launched = null; // the hour of the launch, while a flight is on
  const fresh = () => ({ hour: day.DAWN, over: false, wind: null, morning: null, flights: [] });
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

  // And one morning, until another fog is picked.
  function keepMorning() {
    const r = record(),
      pick = SW.fullDay.fogPick();
    if (!r.morning || r.morning.pick !== pick) r.morning = rollMorning(pick);
    day.foggy = r.morning.foggy;
    day.fromBehind = r.morning.fromBehind;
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
    MORNINGS,
    rollMorning,
    fogPick: () => (store.get('dayFog') in FOG ? store.get('dayFog') : 'chance'),
    pickFog: pick => store.set('dayFog', pick),
    // Start the day, or go on with the one under way. Call it after resetRun(), which stops the clock and rolls the wind.
    begin() {
      if (record().over) rec = fresh();
      keepWind();
      keepMorning();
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
