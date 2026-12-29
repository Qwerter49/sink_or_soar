/* The temperature of a Full day at Lookout, °F (docs/FULL-DAY.md, "Temperature and cold"). A day has one number of its own, the warmest it gets at
   launch (`high`, drawn when the day begins and kept with it by src/modes/full-day.js). From that follow the temperature at launch at any hour, low in
   the morning, highest just after midday and lower again in the evening, and the one at any height: 3.6 degrees less for every 1,000 ft up (LAPSE).

   What it does so far: it makes a pilot without warm clothes cold (src/sim/cold.js), and only a warm day has a glass-off (WARM).
   To change: how warm the days are in DAYS, how the day warms up in SHARE, how much between morning and midday in SWING.
   Uses: util/util.js.
   Used by: sim/day.js, sim/cold.js, modes/full-day.js, modes/forecast.js, dev/dev-screen.js, ui/setup-area.js, ui/career-ui.js, ui/weather-report.js. Tests: tests/temperature.cjs. */
(function () {
  'use strict';
  const { linear, clamp } = SW.util;
  const DAYS = { middle: 74, spread: 10, least: 50, most: 92 }, // the days' highs: a bell curve round `middle`, `spread` its standard deviation
    WARM = 68, // a day at least this warm has a glass-off: about 7 in 10
    ORDINARY = 78, // the high while nobody has said another
    SCHOOL = 82, // a school day: nobody gets cold there
    SWING = 20, // from the coldest of the morning to the warmest of the day
    OVERCAST = 6, // how much cooler it is once over-developed clouds have shut out the sun
    LAPSE = 3.6, // for every 1,000 ft up
    FT = 0.3048;
  // How far the day has warmed up by the hour, 0..1
  const SHARE = linear([[7, 0], [8, 0.12], [9, 0.32], [10, 0.54], [11, 0.74], [12, 0.9], [13, 1], [14, 1], [15, 0.96], [16, 0.88], [17, 0.76], [18, 0.62], [19, 0.47], [20, 0.35]]); // prettier-ignore
  // DEV > TEMPERATURE: the high of each pick; null: by chance
  const PICKS = { chance: null, cold: 54, mild: 70, hot: 88 };

  // The high of a new day. pick: one of PICKS.
  function draw(pick = 'chance', random = Math.random) {
    if (PICKS[pick]) return PICKS[pick];
    const bell = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()); // (the Box-Muller rule)
    return Math.round(clamp(DAYS.middle + DAYS.spread * bell, DAYS.least, DAYS.most));
  }
  // At launch, on a day with this high. grey 0..1: how much of the sun the clouds shut out (src/sim/day-weather.js).
  const atLaunch = (high, hour, grey = 0) => high - SWING * (1 - SHARE(hour)) - OVERCAST * grey;
  // The same air at another height. over: m over launch
  const higher = (temp, over) => temp - (LAPSE * over) / FT / 1000;

  SW.temperature = { draw, atLaunch, higher, warm: high => high >= WARM, DAYS, WARM, ORDINARY, SCHOOL, LAPSE, PICKS };
})();
