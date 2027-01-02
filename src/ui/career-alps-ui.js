/* Career mode's pages of the trip to the Swiss Alps (the rules: src/modes/career-alps.js, docs/ALPS-TRIP.md), on the overlay of ui/career-ui.js:
     ticket()        the lines on the page WHERE TO FLY at home: the trip, what it costs and what is missing for it. '' before the invitation
     go()            the ticket is bought: the boarding card, then off
     site()          WHERE TO FLY over there: the launches, and home
     results(then)   the standings of the Jungfrau Cup after each of its days, with the trophies after the last; also those of the race at Valle de Bravo (C.race)
     inTheLog()      the trip in the logbook
     POSTCARD        Lena's card, as html
   Uses: modes/career.js, modes/career-alps.js, ui/career-ui.js, ui/trophies.js, app/shared.js, ui/rival-words.js, ui/tour-ui.js. Used by: ui/career-ui.js, ui/talk-words.js. */
'use strict';
SW.careerAlpsUi = (() => {
  const C = SW.career,
    Alps = SW.careerAlps,
    Ui = SW.careerUi,
    { line, button, head, money } = Ui.parts;

  const POSTCARD =
    '<img class="ccMap postcard" src="src/ui/pictures/postcard-alps.jpg" alt="A postcard: a hang glider over the Lauterbrunnen valley, with the Eiger, the Mönch and the Jungfrau behind it">';

  function ticket() {
    if (!C.tripOpen()) return '';
    const why = Alps.noTicket(C.look());
    return (
      head('THE BIG TRIP') +
      line(
        'The Swiss Alps',
        why ||
          'The Niederhorn over Lake Thun, then the valleys under the Eiger, Mönch and Jungfrau. There and back, all your gliders on board, and you stay as long as you like',
        button('ticket:1', `TICKET \u00b7 ${money(Alps.RULE.price)}`, !!why),
        'on'
      )
    );
  }
  // Two gates: you leave today, and wake up there
  function go() {
    if (!C.travel(true)) return;
    Ui.show({
      tag: 'BOARDING CARD',
      title: 'Off to Interlaken',
      goal: '',
      html:
        '<div class="boarding"><p><small>FROM</small><b>ATL</b><span>Atlanta</span></p><i aria-hidden="true">\u2708</i><p><small>TO</small><b>ZRH</b><span>Zürich</span></p></div>' +
        `<p class="lede">Night flight, then three trains and a gondola. ${escHtml(C.WINGS[C.look().fly].name)} on the roof the whole way. You sleep like a stone.</p>` +
        `<p class="fine">${money(Alps.RULE.price)} paid, ${money(C.look().money)} left. The way home is in it.</p>`,
      buttons: [['GOOD MORNING, SWITZERLAND', Ui.flyAnew]]
    });
  }
  let leaving = null;
  const shown = () => Ui.open() && $('ccTitle').textContent === 'Which launch today?';
  function site() {
    const s = C.look(),
      standing = C.on() && state === 'setup',
      pick = key => {
        const stay = standing && key === C.site();
        C.pickSite(key);
        if (stay) return Ui.close();
        if (standing) return Ui.flyAnew();
        Ui.fly();
      };
    leaving = leaving || twoTaps(site, shown);
    Ui.show({
      tag: 'WHERE TO FLY',
      title: 'Which launch today?',
      goal: `You have ${money(s.money)}.`,
      html:
        Object.entries(Alps.SITES)
          .map(([key, { name, about }]) => {
            const shut = Alps.needs(s, key);
            return line(name, shut || about, button(`go:${key}`, 'FLY HERE', !!shut), key === C.site() && standing ? 'on' : '');
          })
          .join('') +
        line(
          'Home to Tennessee',
          `The next trip takes a new ticket, ${money(Alps.RULE.price)}`,
          button('home:1', leaving.armed() ? 'TAP AGAIN' : 'FLY HOME')
        ),
      act: {
        go: pick,
        home: () => leaving.tap(() => C.travel(false) && Ui.flyAnew())
      },
      buttons: [['BACK', () => (standing ? Ui.close() : pick(C.site())), true]]
    });
  }

  // The table of the Cup: place, name, the points of each day, all together
  function table(rows, days) {
    const cells = list => list.map(v => `<td>${v}</td>`).join('');
    return (
      `<table class="wxTable cupTable"><thead><tr><th></th><th>PILOT</th>${Array.from({ length: days }, (_, i) => `<th>DAY ${i + 1}</th>`).join('')}<th>TOTAL</th></tr></thead><tbody>` +
      rows
        .map(
          (r, i) =>
            `<tr${r.you ? ' class="you"' : ''}><td>${i + 1}</td><td>${escHtml(r.name)}</td>${cells(r.days)}<td><b>${fmtN(r.pts)}</b></td></tr>`
        )
        .join('') +
      '</tbody></table>'
    );
  }
  let words = []; // what one of the Tour's pilots says this evening
  // After a day of the Cup: the day at a glance first (ui/tour-ui.js summary) and what one of them says; everybody's days on a view of its own
  function results(then, all) {
    const race = C.race(),
      { CUP } = race,
      cup = C.cup(),
      rows = Alps.standings(cup),
      n = cup.days.length,
      at = rows.findIndex(r => r.you),
      mine = cup.days[n - 1].rows.find(r => r.you),
      dayAt = cup.days[n - 1].rows.indexOf(mine) + 1,
      last = !!cup.over,
      was = n > 1 ? Alps.standings({ days: cup.days.slice(0, -1) }).findIndex(r => r.you) + 1 : 0,
      won = cup.won || {},
      today = Object.fromEntries(cup.days[n - 1].rows.map(r => [r.name, r.pts])),
      daily = !last && n > 1;
    if (!all && !last) words = SW.rivalWords.cupEvening(cup);
    const cups = last && at < 3, // (on the podium, the cups say who came where)
      sum = SW.tourUi.summary({
        cols: daily ? ['DAY', 'TOTAL'] : ['POINTS'],
        rows: (cups ? [] : rows).map(r => ({
          name: r.name,
          you: r.you,
          cells: daily ? [fmtN(today[r.name]), fmtN(r.pts)] : [fmtN(r.pts)]
        })),
        changed: last
          ? [...(won.points ? [['Tour points', `+${won.points}`]] : []), ...(won.rec ? [['Recognition', `+${fmtN(won.rec)}`]] : [])]
          : [[CUP.inIt || 'In the Cup', was && was !== at + 1 ? `${ordinal(at + 1)}, was ${ordinal(was)}` : ordinal(at + 1)]],
        cash: last
          ? [
              ['Prize', won.prize ? `+${money(won.prize)}` : money(0)],
              ['In the bank', money(C.look().money), 'sum']
            ]
          : []
      });
    Ui.show({
      tag: `${CUP.name.toUpperCase()} \u00b7 ${last ? 'PRIZE GIVING' : `DAY ${n} OF ${CUP.days}`}`,
      title: last ? (at === 0 ? 'You won' : `${ordinal(at + 1)} place`) : `${ordinal(dayAt)} today`,
      goal: last ? '' : `${fmtN(mine.pts)} points. Tomorrow: ${race.tomorrow(cup)}.`,
      // the day at a glance, and what a pilot of the Tour says (at the end the cups, and Lena has the word after)
      html: all
        ? table(rows, n)
        : `${cups ? `<div class="podium">${SW.trophies.podium(rows.slice(0, 3))}</div>` : ''}${sum}${last ? '' : words.map(SW.tourUi.quote).join('')}`,
      buttons: [
        [all ? 'BACK' : 'ALL POINTS', () => results(then, !all), true],
        [
          last ? 'DONE' : 'GO ON',
          () => {
            C.cupRead();
            if (!last) return then();
            SW.talk.show(SW.talkWords[CUP.words || 'cupOver'](at + 1), then);
          }
        ]
      ]
    });
  }

  function inTheLog(s) {
    const a = C.alpsOf();
    if (!a.trips) return '';
    const best = a.best ? `, best place in the Cup: ${a.best}` : '';
    return line(
      'The Swiss Alps',
      `${a.trips} trip${a.trips === 1 ? '' : 's'}, ${a.flights} flights, ${Alps.tasksDone(s)} Alpine tasks${best}`,
      ''
    );
  }
  return { POSTCARD, ticket, go, site, results, inTheLog };
})();
