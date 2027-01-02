/* Career mode's pages of the trip to the Dolomites (the rules: src/modes/career-dolomites.js, docs/DOLOMITES.md "In career mode"), on the overlay of ui/career-ui.js. The same
   functions as ui/career-rio-ui.js: ticket, go, site, map, inTheLog, POSTCARD; site() has two launches to pick from, as the Swiss one.
   Uses: modes/career.js, modes/career-dolomites.js, ui/career-ui.js, app/shared.js. Used by: ui/career-ui.js, ui/talk-words.js. */
'use strict';
SW.careerDolomitesUi = (() => {
  const C = SW.career,
    Dolo = SW.careerDolomites,
    Ui = SW.careerUi,
    { line, button, head, money } = Ui.parts;

  const POSTCARD =
    '<img class="ccMap postcard" src="src/ui/pictures/postcard-dolomites.jpg" alt="A postcard: the pale towers of the Sassolungo over the green meadows of Col Rodella">';

  function ticket() {
    if (!C.dolomitesOpen()) return '';
    const why = Dolo.noTicket(C.look());
    return (
      head('THE PALE MOUNTAINS') +
      line(
        'The Dolomites',
        why || 'Off Col Rodella, between rock towers a mile high, and later from over Cortina. There and back, all your gliders on board',
        button('dolomites:1', `TICKET \u00b7 ${money(Dolo.RULE.price)}`, !!why),
        'on'
      )
    );
  }
  function go() {
    if (!C.travel(true, 'dolomites')) return;
    Ui.show({
      tag: 'BOARDING CARD',
      title: 'Off to the Dolomites',
      goal: '',
      html:
        '<div class="boarding"><p><small>FROM</small><b>ATL</b><span>Atlanta</span></p><i aria-hidden="true">\u2708</i><p><small>TO</small><b>VCE</b><span>Venice</span></p></div>' +
        `<p class="lede">Then up into the mountains, one hairpin after another, with your ${escHtml(C.WINGS[C.look().fly].name)} on the roof.</p>` +
        `<p class="fine">${money(Dolo.RULE.price)} paid, ${money(C.look().money)} left. The way home is in it.</p>`,
      buttons: [['GOOD MORNING, ITALY', Ui.flyAnew]]
    });
  }
  let leaving = null;
  const shown = () => Ui.open() && $('ccTitle').textContent === 'Another day in the Dolomites?';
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
      title: 'Another day in the Dolomites?',
      goal: `You have ${money(s.money)}.`,
      html:
        Object.entries(Dolo.SITES)
          .map(([key, { name, about }]) => {
            const shut = Dolo.needs(s, key);
            return line(name, shut || about, button(`go:${key}`, 'FLY HERE', !!shut), key === C.site() && standing ? 'on' : '');
          })
          .join('') +
        line(
          'Home to Tennessee',
          `The next trip takes a new ticket, ${money(Dolo.RULE.price)}`,
          button('home:1', leaving.armed() ? 'TAP AGAIN' : 'FLY HOME')
        ),
      act: {
        go: pick,
        home: () => leaving.tap(() => C.travel(false) && Ui.flyAnew())
      },
      buttons: [['BACK', () => (standing ? Ui.close() : pick(C.site())), true]]
    });
  }
  const map = () =>
    Object.entries(Dolo.SITES)
      .map(([key, { name, about }]) => line(name, about, key === C.site() ? '<em>YOU ARE HERE</em>' : '', key === C.site() ? 'on' : ''))
      .join('');

  function inTheLog(s) {
    const d = Dolo.of(s);
    if (!d.trips) return '';
    return line(
      'The Dolomites',
      `${d.trips} trip${d.trips === 1 ? '' : 's'}, ${d.flights} flight${d.flights === 1 ? '' : 's'}, ${Dolo.tasksDone(s)} of ${Dolo.all().length} tasks`,
      ''
    );
  }
  return { POSTCARD, ticket, go, site, map, inTheLog };
})();
