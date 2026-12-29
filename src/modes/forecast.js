/* The weather report of a Full day: what the wind, the temperature, the thermals and the clouds will do at launch, for every hour (docs/FULL-DAY.md,
   "The weather report"). It is made once, as the day begins, and kept with the day (src/modes/full-day.js).

   It is a forecast, so some of it is wrong: make() works out the real day by the hour (truth), and then changes at least one number in five, up to two
   in five (WRONG). Mistakes run on for a few hours, all in the same direction.
   An hour of a report: { hour, mph, from, temp, lift, cloud }
     mph     the steady wind at launch, whole mph
     from    where it comes from, deg clockwise from the launch heading
     temp    °F, whole
     lift    how much the thermals give, an index into LIFT; GLASS: the glass-off
     cloud   % of the sky under cloud
   Uses: util/util.js, sim/day.js, sim/day-wind.js (atLaunch).
   Used by: modes/full-day.js, ui/weather-report.js. Tests: tests/temperature.cjs. */
(function () {
  'use strict';
  const { clamp, lerp } = SW.util,
    { day } = SW;
  const HOURS = Array.from({ length: 14 }, (_, i) => 7 + i), // 7 AM to 8 PM
    WHAT = ['mph', 'from', 'temp', 'lift', 'cloud'],
    WRONG = [0.2, 0.4], // the share of its numbers that is wrong, from the least to the most
    SINCE = { lift: [10, 19], cloud: [9, 20] }, // the hours at which a mistake in these can be: nobody foretells thermals at dawn
    RUN = { mph: 2, from: 2, temp: 4, lift: 2, cloud: 3 }, // h that a mistake lasts, at most
    CALM = 1, // mph: under this it has no direction
    LIFT = ['none', 'weak', 'fair', 'good', 'strong', 'glass-off'],
    GLASS = 5,
    STEPS = [0.08, 0.3, 0.55, 0.85], // the energy at which `lift` goes up one
    FAIR_SKY = 45, // % of the sky under cloud on an ordinary afternoon
    MPH = 0.44704;

  // The real numbers of an hour of the day under way, whose clock has been set to it
  function truthNow() {
    const { hour, strength, places, glass, cover, grey, grown, temp } = day.now,
      { speed, from } = SW.dayWind.atLaunch({}),
      energy = strength * Math.sqrt(places);
    return {
      hour,
      mph: Math.round(speed / MPH),
      from: Math.round(from),
      temp: Math.round(temp),
      lift: glass > 0.3 ? GLASS : STEPS.filter(s => energy >= s).length,
      cloud: 5 * Math.round(lerp(cover * FAIR_SKY, 100, Math.max(grey, 0.6 * grown)) / 5)
    };
  }
  // The day under way as it really goes, by the hour. The clock is left where it was.
  function truth() {
    const at = day.hour,
      all = HOURS.map(hour => {
        day.start(hour);
        return truthNow();
      });
    day.start(at);
    return all;
  }
  const turn = deg => ((((deg + 180) % 360) + 360) % 360) - 180, // -180..180
    between = ([least, most], random) => least + (most - least) * random();
  // A mistake in one number: `by` 0..1 is its size, `way` -1 or 1 its direction
  const MISTAKE = {
    mph: (v, way, by) => (v + way * (3 + 3 * by) < CALM ? v + 3 + 3 * by : v + way * (3 + 3 * by)),
    from: (v, way, by) => turn(v + way * (55 + 100 * by)),
    temp: (v, way, by) => v + way * (4 + 5 * by),
    lift(v, way, by) {
      if (v === GLASS) return by < 0.5 ? 0 : 1;
      const to = v + way * (by < 0.6 ? 1 : 2);
      return to < 0 || to > 4 ? clamp(v - way, 0, 4) : to;
    },
    cloud(v, way, by) {
      const off = 5 * Math.round(4 + 5 * by);
      return clamp(v + (v + way * off < 0 || v + way * off > 100 ? -way : way) * off, 0, 100);
    }
  };
  const counts = (h, what) => what !== 'from' || h.mph >= CALM; // (a calm has no direction to be wrong about)
  // A report of a day that really goes like `real`
  function make(real, random = Math.random) {
    const told = real.map(h => ({ ...h })),
      may = ({ hour }, what) => !SINCE[what] || (hour >= SINCE[what][0] && hour <= SINCE[what][1]),
      counted = real.flatMap((h, i) => WHAT.filter(w => counts(h, w)).map(w => [i, w])),
      open = new Set(counted.filter(([i, w]) => may(real[i], w)).map(([i, w]) => `${i} ${w}`));
    let left = Math.ceil(counted.length * between(WRONG, random));
    while (left > 0) {
      const all = [...open],
        [first, what] = all[Math.floor(random() * all.length)].split(' '),
        way = random() < 0.5 ? -1 : 1,
        size = random(),
        long = 1 + Math.floor(random() * RUN[what]);
      for (let i = +first; i < +first + long && left > 0; i++) {
        if (!open.delete(`${i} ${what}`)) break;
        told[i][what] = Math.round(MISTAKE[what](real[i][what], way, size));
        left--;
      }
    }
    return told;
  }
  // How much of a report is right, 0..1
  function right(told, real) {
    let good = 0,
      n = 0;
    real.forEach((h, i) => {
      for (const w of WHAT) {
        if (!counts(h, w)) continue;
        n++;
        good += told[i][w] === h[w] ? 1 : 0;
      }
    });
    return good / n;
  }

  SW.forecast = { make, truth, right, HOURS, LIFT, GLASS, CALM };
})();
