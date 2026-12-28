/* The weather report on the screen (what it says and how right it is: src/modes/forecast.js). It opens by itself as a Full day begins, once a day, and
   again with WEATHER REPORT at the set-up area. The day's clock stands still while it is open. When a day ends, the next day's report opens over the
   results, and again with TOMORROW'S WEATHER there; career mode also shows it where you pick how to rest. It uses career mode's overlay
   (src/ui/career-ui.js show).
   Uses: modes/forecast.js, modes/full-day.js, sim/day.js, sim/temperature.js, sim/cold.js, modes/career.js, ui/career-ui.js, ui/settings.js.
   Used by: ui/setup-area.js, ui/career-ui.js. */
'use strict';
SW.weatherReport = (() => {
  const { GLASS, LIFT, CALM } = SW.forecast,
    MPH = 0.44704;
  const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  // Where the wind comes from: the compass, and what it means at launch. [words, class]
  function way({ mph, from }) {
    if (mph < CALM) return ['-', ''];
    const off = Math.abs(from),
      point = POINTS[Math.round((((E.world.wind.compass + from) % 360) + 360) / 45) % 8];
    return off > 90 ? [`${point} from behind`, 'bad'] : off > 45 ? [`${point} cross`, 'warn'] : [`${point} up the hill`, ''];
  }
  const cell = ([words, cls]) => `<td class="${cls}">${words}</td>`;
  const row = (h, now) =>
    `<tr class="${h.hour === now ? 'you' : ''}">` +
    [
      [SW.day.text(h.hour).replace(':00', ''), ''],
      [h.mph < CALM ? 'calm' : `${spdF(h.mph * MPH)} ${spdU()}`, ''],
      way(h),
      [tempWords(h.temp), ''],
      [LIFT[h.lift], h.lift === GLASS || h.lift > 2 ? 'good' : ''],
      [`${h.cloud}%`, h.cloud > 75 ? 'bad' : '']
    ]
      .map(cell)
      .join('') +
    '</tr>';
  // Career mode: what to buy against the cold, if this day calls for it
  function clothes(hours) {
    if (!SW.cold.on()) return '';
    const kit = SW.career.clothes(),
      missing = Object.keys(SW.cold.WARMTH).filter(k => !kit[k]),
      top = SW.temperature.higher(Math.max(...hours.map(h => h.temp)), 1500); // (about as high as a good afternoon takes you)
    if (!missing.length) return ' Your gloves, pants and jacket keep the cold out.';
    if (top > SW.cold.comfort(kit)) return '';
    return ` You will get cold up high without ${missing.map(k => (k === 'jacket' ? 'a jacket' : k)).join(' and ')}. The shop sells them.`;
  }
  // The report as a table, with what goes with it. morning: the set hours of a school morning, or null
  function table(forecast, morning) {
    const hours = forecast.filter(h => !morning || (h.hour >= Math.floor(morning.from) && h.hour <= morning.to));
    return (
      '<table class="wxTable"><thead><tr><th>TIME</th><th>WIND</th><th>FROM</th><th>TEMP</th><th>THERMALS</th><th>CLOUDS</th></tr></thead><tbody>' +
      hours.map(h => row(h, state === 'setup' ? Math.floor(SW.day.hour) : null)).join('') +
      `</tbody></table><p class="fine">A forecast, so do not count on all of it. It gets ${imperial ? '3.6\u00b0F colder for every 1,000 ft' : '6.6\u00b0C colder for every 1,000 m'} you climb.${clothes(hours)}</p>`
    );
  }
  const show = (title, forecast, morning) =>
    SW.careerUi.show({
      tag: 'WEATHER REPORT',
      title,
      goal: '',
      html: table(forecast, morning),
      buttons: [['CLOSE', SW.careerUi.close]]
    });
  const open = () => show('Today at launch', SW.fullDay.forecast(), SW.fullDay.morning());
  // The evening report, on the results of a day. Returns whether there is one
  function openTomorrow() {
    const next = SW.fullDay.tomorrow();
    if (next) show('Tomorrow at launch', next.forecast, next.morning);
    return !!next;
  }
  return {
    open,
    openTomorrow,
    table,
    // As you arrive at the set-up area: the report of a day whose report you have not seen
    due() {
      if (SW.fullDay.told()) open();
    }
  };
})();
$('btnDayWeather').addEventListener('click', () => SW.weatherReport.openTomorrow());
$('btnWeather').addEventListener('click', () => state === 'setup' && !SW.careerUi.open() && SW.weatherReport.open());
