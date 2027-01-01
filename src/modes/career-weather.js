/* The weather days of a new career: before flight 21 the mountain is given one new kind of air at a time, on purpose, and Dusty says what to expect
   (ui/talk-words.js). A day is one of these when it is drawn (modes/full-day.js) and stays so. All other days come by chance, as ever.

     flights  flights behind you from which the day may come. They come in this order: the next one waits for the one before it
     mph      the day's wind at launch from 2 to 4 PM (mornings and evenings have a share of it: sim/day.js)
     high     °F, the day is at least this warm
     cross    deg off the launch heading that the wind comes from all day, to one side or the other (none: straight up the ramp). Keep it under
              about 20: from 22 deg on the launch pushes a wing up hard (sim/launch.js launchControl)
     air      what the day does to the numbers of sim/day.js, x (sim/day-weather.js)
     wind, to what you may launch in that day: up to `wind` mph and until the hour `to`, if LIMITS in modes/career.js allow less
     midday   1: no gear of your own needed from noon until `to`
     at       the hour Dusty offers to skip the clock to
     reserve  1: the school lends you a parachute
     task     the flight's task that day, until it is done: a key in modes/career-tasks.js (none: the task that was due anyway)
     bar      1: nobody flies you to the field, however few flights you have
     met      did the flight that just ended have it? { speed: mph up the ramp, across: mph, now: SW.day.now }

   A day is behind you after a flight that met it, or after DAYS days that you flew on it.
   To change: the rows of LESSONS. The last `flights` has to stay under FREE_AT (modes/career.js), where the limits end.
   Uses: modes/career.js (the save), modes/full-day.js (lesson), sim/day.js, sim/day-wind.js.
   Used by: modes/career.js, modes/full-day.js, ui/talk-words.js, testdrive/entries.js. Tests: tests/career.cjs. */
(function () {
  'use strict';
  const MPH = 0.44704,
    DAYS = 3, // days flown on a kind of day before the next one is given its turn all the same
    FREE = 20; // flights: from here the days are all by chance

  const LESSONS = [
    { key: 'cross', flights: 5, mph: 5, cross: 20, wind: 6, to: 11, at: 17, task: 'crossFirst', met: f => f.across >= 0.7 },
    { key: 'glass', flights: 8, mph: 9, high: 74, wind: 9, to: 12, at: 18.5, reserve: 1, bar: 1, met: f => f.now.glass > 0.3 },
    { key: 'ridge', flights: 10, mph: 13, wind: 12, to: 12, at: 17, reserve: 1, met: f => f.speed >= 6 },
    {
      key: 'thermals',
      flights: 12,
      mph: 6,
      high: 76,
      air: { strength: 0.75, gusts: 0.6, edges: 0.6, field: 0.6 },
      wind: 8,
      to: 14,
      at: 12,
      midday: 1,
      reserve: 1,
      met: f => f.now.strength > 0.2
    },
    {
      key: 'bumpy',
      flights: 16,
      mph: 10,
      high: 76,
      air: { gusts: 1.3, edges: 1.2 },
      wind: 11,
      to: 13,
      at: 12.5,
      midday: 1,
      reserve: 1,
      met: f => f.now.gusts > 0.2
    }
  ];
  const get = key => LESSONS.find(l => l.key === key) || null;

  /* The kind of day that a career save is due, or null. A day of it that you are flying on counts when it is over, not while it is under way
     (s.wxDays: the career days flown, by key). A glass-off that was already flown (s.glassFlown) is not set up again. */
  function due(s) {
    if (s.flights >= FREE) return null;
    const next = LESSONS.find(
      l => !s.wxDone[l.key] && !(l.key === 'glass' && s.glassFlown) && (s.wxDays[l.key] || []).filter(d => d !== s.day).length < DAYS
    );
    return next && s.flights >= next.flights ? next : null;
  }

  // The kind of day under way, or null
  const today = () => (SW.fullDay && SW.fullDay.lesson ? get(SW.fullDay.lesson()) : null);

  // A flight has ended on a day of a kind: write down in the save what it showed
  const _air = {};
  function flown(s) {
    const lesson = today();
    if (!lesson) return;
    const days = (s.wxDays[lesson.key] = s.wxDays[lesson.key] || []);
    if (!days.includes(s.day)) days.push(s.day);
    const { speed, from } = SW.dayWind.atLaunch(_air),
      a = (from * Math.PI) / 180,
      f = { speed: (speed * Math.cos(a)) / MPH, across: Math.abs(speed * Math.sin(a)) / MPH, now: SW.day.now };
    if (lesson.met(f)) s.wxDone[lesson.key] = 1;
  }

  // The plan of a day of this kind (sim/day-weather.js). side: 1 the cross wind comes from the right, -1 from the left
  const plan = lesson => ({
    kind: 'usual',
    spells: [],
    over: null,
    ...(lesson.air ? { air: lesson.air } : {})
  });

  SW.careerWeather = { LESSONS, DAYS, get, due, today, flown, plan };
})();
