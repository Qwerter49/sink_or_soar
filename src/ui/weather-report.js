/* The weather report on the screen (what it says and how right it is: src/modes/forecast.js). It opens by itself as a Full day begins, once a day, and
   again with WEATHER REPORT at the set-up area; in career mode it is on the radio in the van (ui/van-home.js) instead. The day's clock stands still while it is open. When a day ends, the next day's report opens over the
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
    return off > 90 ? [`${point} behind`, 'bad'] : off > 45 ? [`${point} cross`, 'warn'] : [`${point} uphill`, ''];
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
    if (!missing.length) return ' Your warm clothes keep the cold out.';
    if (top > SW.cold.comfort(kit)) return '';
    return ` Cold up high without ${missing.map(k => (k === 'jacket' ? 'a jacket' : k)).join(' and ')}: see the shop.`;
  }
  const note = hours =>
    `Only a forecast. It gets ${imperial ? '3.6\u00b0F colder every 1,000 ft' : '6.6\u00b0C colder every 1,000 m'} up.${clothes(hours)}`;
  // foot: whether the note stands under the table
  function table(hours, foot = true) {
    return (
      '<table class="wxTable"><thead><tr><th>TIME</th><th>WIND</th><th>FROM</th><th>TEMP</th><th>THERMALS</th><th>CLOUDS</th></tr></thead><tbody>' +
      hours.map(h => row(h, state === 'setup' ? Math.floor(SW.day.hour) : null)).join('') +
      `</tbody></table>${foot ? `<p class="fine">${note(hours)}</p>` : ''}`
    );
  }
  /* When to fly, in one line and a sentence: { hours, why }. The hours are those of the report with no wind from behind to speak of, none strong across
     and none too strong; in career mode also inside your launch hours and your wind. Of these the ones with lift worth flying for, if there are any. */
  const FLY = { behind: 2, cross: 6.7, most: 18, lift: 2 }; // mph, mph, mph, and an index into LIFT
  // tow: is it a day for the tug?
  function when(all, tow) {
    const C = SW.career,
      daily = C.on() && C.daily(),
      limit = daily && C.limits(),
      text = h => SW.day.text(h).replace(':00', '');
    if (tow) return { hours: 'Any hour, behind the tug', why: 'The wind is wrong for the mountain all day.' };
    const behind = h => h.mph >= CALM && Math.abs(h.from) > 90,
      safe = all.filter(
        h =>
          !(behind(h) && h.mph > FLY.behind) &&
          !(Math.abs(h.from) > 45 && h.mph > FLY.cross) &&
          h.mph <= (limit ? limit.wind : FLY.most) &&
          !(daily && C.shutAt(h.hour)) &&
          h.hour + 1 <= SW.day.DUSK
      ),
      lifted = safe.filter(h => h.lift >= FLY.lift),
      good = lifted.length ? lifted : safe,
      runs = [];
    for (const { hour } of good) {
      const last = runs[runs.length - 1];
      if (last && last[1] === hour) last[1]++;
      else runs.push([hour, hour + 1]);
    }
    runs.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
    const top = lifted.filter(h => h.lift !== GLASS).reduce((a, b) => (a && a.lift >= b.lift ? a : b), null),
      glass = safe.find(h => h.lift === GLASS),
      late = all.filter(h => h.hour < 13 && behind(h) && h.mph > FLY.behind).pop();
    return {
      hours: runs.length
        ? runs
            .slice(0, 2)
            .sort((a, b) => a[0] - b[0])
            .map(([a, b]) => `${text(a)} to ${text(b)}`)
            .join(', and ')
        : 'Not today',
      why: [
        late && `Wind from behind until ${text(late.hour + 1)}.`,
        top && `Best lift around ${text(top.hour)}.`,
        glass && `Smooth lift along the ridge from ${text(glass.hour)}.`,
        !top && !glass && (runs.length ? 'Little lift: a glide to the field.' : 'Too windy, or from the wrong side.')
      ]
        .filter(Boolean)
        .join(' ')
    };
  }
  // day: a word such as 'tomorrow'
  const whenHtml = ({ forecast, tow }, day = '') => {
    const { hours: at, why } = when(forecast, tow);
    return `<div class="wxWhen"><b>When to fly${day && ` ${day}`}: ${at}</b><small>${why}</small></div>`;
  };
  const show = (title, { forecast, tow }) =>
    SW.careerUi.show({
      tag: 'WEATHER REPORT',
      title,
      goal: note(forecast), // (under the title: the table alone fills a page of the notebook)
      html: whenHtml({ forecast, tow }) + table(forecast, false), // (the short answer first: on a phone nobody turns a page for it)
      buttons: [['CLOSE', SW.careerUi.close]]
    });
  const today = () => ({ forecast: SW.fullDay.forecast(), tow: SW.fullDay.towDay() });
  const open = () => {
    SW.fullDay.told();
    show('Today at launch', today());
  };
  // The evening report, on the results of a day. Returns whether there is one
  function openTomorrow() {
    const next = SW.fullDay.tomorrow();
    if (next) show('Tomorrow at launch', next);
    return !!next;
  }
  return {
    open,
    when: () => when(SW.fullDay.forecast(), SW.fullDay.towDay()),
    whenHtml,
    openTomorrow,
    table,
    // As you arrive at the set-up area: the report of a day whose report you have not seen
    due() {
      if (SW.vanHome.on()) return; // (career mode: the radio in the van has it)
      if (SW.fullDay.told()) open();
    }
  };
})();
$('btnDayWeather').addEventListener('click', () => SW.weatherReport.openTomorrow());
$('btnWeather').addEventListener('click', () => state === 'setup' && !SW.careerUi.open() && SW.weatherReport.open());
