/* The full summer day at Lookout: its clock, and the weather by the hour (docs/FULL-DAY.md is the plan it follows).
   One file turns the time of day into numbers, so everything that changes through the day (sun, fog, cloud base, wind, thermals, the glass-off)
   reads the same clock. SW.day.now holds the numbers for the time it is.

   Two kinds of day:
     Midday     every flight but the full day. The clock stands still and `now` is MIDDAY: today's constants, so nothing changes and no random
                number is drawn (the order of the draws decides where the thermals are).
     Full day   SW.day.start(hour) sets the clock going; tick() moves it on; stop() goes back to Midday.

   To change the weather, edit a curve in BY_HOUR: each is a list of [hour, value], with straight lines between them. Hours are on the clock on
   the wall, 13.5 = 1:30 PM. tests/day.cjs holds the values the plan promises and fails when a curve leaves them.
   What sets one day apart from the next (the wind turning off the launch, clouds that over-develop) is bent into these numbers by src/sim/day-weather.js,
   and how warm it gets by src/sim/temperature.js.
   What reads it so far: the light and the shadows (render/day-light.js, hill-shade.js), the wind (sim/day-wind.js), and the thermals and clouds
   (sim/day-lift.js). The rest of the weather is hooked up step by step (docs/FULL-DAY.md).
   Uses: util/util.js, sim/day-weather.js, sim/temperature.js.
   Used by: modes/full-day.js, sim/day-wind.js, sim/day-lift.js, sim/wind.js, sim/launch.js, render/day-light.js, render/hill-shade.js,
     render/ultra/clouds.js, world/ridge-lift.js, world/cloud-detail.js, world/worlds/site-air.js, lookout.js and valley-thermals.js, ui/setup-area.js, ui/hud.js, ui/scoreboard-ui.js, input/devices.js, app/run-state.js, dev/dev-screen.js. */
(function () {
  'use strict';
  const { linear } = SW.util;
  // The Full day is there only on a page that says window.SW_FEATURES = { fullDay: true }, as index.html does.
  SW.FEAT.fullDay = !!SW.FEAT.fullDay;
  const RAD = Math.PI / 180;

  const SUNRISE = 7,
    SUNSET = 20,
    DAWN = SUNRISE - 1 / 3, // the day begins 20 minutes before sunrise, in twilight...
    DUSK = SUNSET + 1 / 3; // ...and ends 20 minutes after sunset
  // How fast the day goes by, in seconds of the day for each real second.
  const PACE = {
    air: 1, // flying: real time
    setup: 2, // at the set-up area: a real minute is two minutes
    wait: 30, // on the ramp, before a launch: a real minute is half an hour
    rush: 1440 // holding SPEED UP THE DAY: an hour in 2.5 seconds
  };
  const LZ_ASL = 207.3; // m above sea level: the landing field. Heights through the day are measured from it
  const FT = 0.3048,
    MPH = 0.44704; // to m and m/s

  /* The weather by the hour.
       fog       0..1, how thick the valley's morning fog is on a day with all the fog there can be (SW.day.foggy says how much this day has)
       base      ft above the landing field: cloud base, and the height thermals reach
       wind      share of the wind pick at launch (the pick is the average from 2 to 4 PM)
       valley    share of the wind at launch that reaches the valley floor (at midday the site's own wind profile says that)
       night     0..1 of the morning's own air on the slope (SW.day.fromBehind): as a rule the night wind, which runs down the mountain and comes
                 from behind at launch
       field     how rough the landing field is, x today's flights
       gusts     how gusty launch and the open air are, x today's flights
       strength, places, width    thermals: how strong, how many of the places they start from are working, how wide; x today's flights
       cover     how many of those places have a cloud over them
       cloud, tall    how big the cumulus are, and how high for their width; x today's flights
       veil      how much of the thin ice cloud high up there is (on Ultra and Max), x today's flights
       edges     how rough the edge of a thermal is, x today's flights
       glass     0..1, the smooth evening lift along the ridge, where the sun is on it (sim/day-lift.js); only on a warm day without over-development */
  const ROUGH = [[9.5, 0], [10, 0.03], [10.5, 0.05], [11, 0.12], [11.5, 0.22], [12, 0.35], [12.5, 0.5], [13, 0.65], [13.5, 0.8], [14, 0.9], [14.5, 0.97], [15, 1], [15.5, 0.97], [16, 0.9], [16.5, 0.75], [17, 0.55], [17.5, 0.38], [18, 0.25], [18.5, 0.14], [19, 0.06], [19.5, 0.02], [20, 0]]; // prettier-ignore
  const FIELD_PEAK = 1.5; // the landing field at its roughest, x today's flights
  const BY_HOUR = {
    fog: [[8, 1], [8.5, 0.95], [9, 0.8], [9.5, 0.5], [10, 0.25], [10.5, 0.08], [11, 0]], // prettier-ignore
    base: [[11, 2500], [11.5, 2900], [13, 4000], [14, 4750], [15, 5500], [16, 6250], [17, 6900], [18, 7000]], // prettier-ignore
    wind: [[8, 0], [8.5, 0.05], [9, 0.1], [9.5, 0.22], [10, 0.38], [10.5, 0.46], [11, 0.55], [11.5, 0.65], [12, 0.75], [12.5, 0.83], [13, 0.9], [13.5, 0.96], [14, 1], [16, 1], [16.5, 0.93], [17, 0.85], [17.5, 0.78], [18, 0.7], [18.5, 0.65], [19, 0.6], [19.5, 0.5], [20, 0.4]], // prettier-ignore
    valley: [[10, 0], [11, 0.25], [12, 0.4], [13, 0.5], [14, 0.6], [16, 0.6], [17, 0.5], [18, 0.4], [19, 0.3], [20, 0.2]], // prettier-ignore
    night: [[7, 1], [7.5, 0.95], [8, 0.75], [8.5, 0.5], [9, 0.25], [9.5, 0.05], [10, 0]], // prettier-ignore
    field: ROUGH.map(([h, share]) => [h, share * FIELD_PEAK]),
    gusts: ROUGH,
    strength: [[10.99, 0], [11, 0.3], [11.5, 0.5], [12, 0.7], [13, 0.9], [14, 1], [15.5, 1], [16, 0.9], [17, 0.45], [18, 0.15], [18.5, 0]], // prettier-ignore
    places: [[11, 0], [11.5, 0.15], [12, 0.4], [13, 0.75], [14, 1], [15.5, 1], [16, 0.75], [17, 0.25], [18, 0.05], [18.5, 0]], // prettier-ignore
    width: [[11, 0.6], [11.5, 0.65], [12, 0.7], [13, 0.85], [14, 1], [15.5, 1], [16, 1.1], [17, 1.15]], // prettier-ignore
    cover: [[11, 0], [11.25, 0.03], [11.5, 0.08], [12, 0.25], [12.5, 0.42], [13, 0.6], [13.5, 0.82], [14, 1], [15.5, 1], [16, 0.75], [17, 0.28], [18, 0.09], [18.75, 0.03], [19, 0]], // prettier-ignore
    cloud: [[11, 0.25], [11.5, 0.42], [12, 0.58], [13, 0.85], [14, 1], [16, 1], [17, 0.8], [18, 0.45], [19, 0.3]], // prettier-ignore
    tall: [[11, 0.5], [12, 0.62], [13, 0.85], [14, 1], [15.5, 1], [16, 0.88], [17, 0.62], [18, 0.5]], // prettier-ignore
    veil: [
      [11.5, 0],
      [14, 1]
    ],
    edges: [[11, 1.05], [11.5, 1.45], [12, 1.5], [12.5, 1.45], [13, 1.25], [13.5, 1.1], [14, 1], [15, 0.95], [16, 0.8], [17, 0.5], [18, 0.2], [18.5, 0]], // prettier-ignore
    glass: [[17.75, 0], [18, 0.25], [18.25, 0.65], [18.5, 0.9], [18.75, 1], [19.25, 1], [19.5, 0.75], [19.75, 0.35], [19.9, 0]] // prettier-ignore
  };
  const curve = {};
  for (const name in BY_HOUR) curve[name] = linear(BY_HOUR[name]);

  /* The sun over Lookout at an hour: { az: compass degrees it stands at, el: degrees over the horizon }.
     It is the path of August 30, a day of exactly 13 hours, moved so that it rises at 7:00 and sets at 8:00. */
  const LATITUDE = 34.9 * RAD,
    DECLINATION = 9.17 * RAD, // how far north the sun stands that day; it gives the 13 hours
    NOON = (SUNRISE + SUNSET) / 2;
  function sunAt(hour) {
    const turn = (hour - NOON) * 15 * RAD; // the earth turns 15 degrees an hour
    const up = Math.sin(LATITUDE) * Math.sin(DECLINATION) + Math.cos(LATITUDE) * Math.cos(DECLINATION) * Math.cos(turn),
      north = Math.cos(LATITUDE) * Math.sin(DECLINATION) - Math.sin(LATITUDE) * Math.cos(DECLINATION) * Math.cos(turn),
      east = -Math.cos(DECLINATION) * Math.sin(turn);
    return { az: (Math.atan2(east, north) / RAD + 360) % 360, el: Math.asin(up) / RAD };
  }

  // Writes the numbers for an hour into `out`, in the units the simulation uses.
  function fill(hour, out) {
    out.hour = hour;
    for (const name in curve) out[name] = curve[name](hour);
    out.base = LZ_ASL + out.base * FT; // m above sea level, the game's own heights
    out.wind *= day.blow;
    out.night *= day.fromBehind; // m/s
    SW.dayWeather.shape(day.weather, hour, out);
    out.temp = SW.temperature.atLaunch(day.high, hour, out.grey);
    if (!SW.temperature.warm(day.high)) out.glass = 0;
    return out;
  }
  const at = hour => fill(hour, {});

  // Every other flight: what the simulation has always had. (hour: null, no time of day)
  const MIDDAY = Object.freeze({
    hour: null,
    fog: 0,
    base: SW.CLOUD.base,
    wind: 1,
    valley: 1, // (not read at midday)
    night: 0,
    field: 1,
    gusts: 1,
    strength: 1,
    places: 1,
    width: 1,
    cover: 1,
    cloud: 1,
    tall: 1,
    veil: 1,
    edges: 1,
    glass: 0,
    veer: 0, // (these four: src/sim/day-weather.js)
    aim: 0,
    grown: 0,
    grey: 0,
    temp: null // °F at launch (src/sim/temperature.js)
  });

  const day = (SW.day = {
    SUNRISE,
    SUNSET,
    DAWN,
    DUSK,
    PACE,
    MIDDAY,
    LZ_ASL,
    at,
    sunAt,
    blow: 1, // how much stronger than its wind level the day's own wind blows, x (modes/full-day.js begin)
    now: MIDDAY, // the numbers right now. Read from it every time: do not keep a copy
    // What kind of morning this Full day has. modes/full-day.js rolls both.
    foggy: 1, // how much fog: 0 none .. 1 the most there is (render/valley-fog.js draws it)
    weather: null, // the plan of this day (src/sim/day-weather.js); null: an ordinary, steady one
    high: SW.temperature.ORDINARY, // °F: the warmest this day gets at launch (src/sim/temperature.js)
    fromBehind: 3.5 * MPH, // m/s: the wind from behind at launch at sunrise; 0 calm, below 0 a light headwind (sim/day-wind.js)
    get on() {
      return day.now !== MIDDAY;
    },
    get hour() {
      return day.now.hour;
    },
    get over() {
      return day.on && day.hour >= DUSK;
    },
    // Set the clock (and start it, if this was Midday).
    start(hour) {
      day.now = at(SW.util.clamp(hour, DAWN, DUSK));
    },
    stop() {
      day.now = MIDDAY;
      day.blow = 1;
      day.weather = null;
      day.high = SW.temperature.ORDINARY;
    },
    // Move the clock on: seconds of real time at a pace (PACE). After dusk it stands still: a flight that is still up lands in the last light.
    tick(seconds, pace) {
      if (day.on) fill(Math.min(DUSK, day.hour + (seconds * pace) / 3600), day.now);
    },
    // "9:05 AM"
    text(hour) {
      const minutes = Math.floor(hour * 60 + 1e-6),
        h = Math.floor(minutes / 60);
      return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
    }
  });
})();
