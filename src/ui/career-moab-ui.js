/* Career mode's pages of the trip to Moab (the rules: src/modes/career-moab.js, docs/MOAB.md "In career mode"), on the overlay of ui/career-ui.js. The same
   functions as ui/career-rio-ui.js: ticket, go, site, map, inTheLog, POSTCARD.
   Uses: modes/career.js, modes/career-moab.js, ui/career-ui.js, app/shared.js. Used by: ui/career-ui.js, ui/talk-words.js. */
'use strict';
SW.careerMoabUi = (() => {
  const C = SW.career,
    Moab = SW.careerMoab,
    Ui = SW.careerUi,
    { line, button, head, money } = Ui.parts,
    CLIFF = Moab.SITES.moab;

  const POSTCARD =
    '<img class="ccMap postcard" src="src/ui/pictures/postcard-moab.jpg" alt="A postcard: the red cliff of Anticline Overlook over the canyons, with the snowy La Sal Mountains behind">';

  function ticket() {
    if (!C.moabOpen()) return '';
    const why = Moab.noTicket(C.look());
    return (
      head('A TRIP TO THE DESERT') +
      line(
        'Moab, Utah',
        why || 'Off the cliff they call Antichrist, over red canyons. There and back. Falcons and Malibus stay home',
        button('moab:1', `TICKET \u00b7 ${money(Moab.RULE.price)}`, !!why),
        'on'
      )
    );
  }
  function go() {
    if (!C.travel(true, 'moab')) return;
    Ui.show({
      tag: 'BOARDING CARD',
      title: 'Off to Moab',
      goal: '',
      html:
        '<div class="boarding"><p><small>FROM</small><b>ATL</b><span>Atlanta</span></p><i aria-hidden="true">\u2708</i><p><small>TO</small><b>CNY</b><span>Moab</span></p></div>' +
        `<p class="lede">Then a long dirt road across the mesa with your ${escHtml(C.WINGS[C.look().fly].name)} on the roof.</p>` +
        `<p class="fine">${money(Moab.RULE.price)} paid, ${money(C.look().money)} left. The way home is in it.</p>`,
      buttons: [['GOOD MORNING, MOAB', Ui.flyAnew]]
    });
  }
  let leaving = null;
  const shown = () => Ui.open() && $('ccTitle').textContent === 'Another day in Moab?';
  function site() {
    const standing = C.on() && state === 'setup',
      stay = () => (standing ? Ui.close() : Ui.fly());
    leaving = leaving || twoTaps(site, shown);
    Ui.show({
      tag: 'WHERE TO FLY',
      title: 'Another day in Moab?',
      goal: `You have ${money(C.look().money)}.`,
      html:
        line(CLIFF.name, CLIFF.about, button('stay:1', 'STAY'), 'on') +
        line(
          'Home to Tennessee',
          `The next trip takes a new ticket, ${money(Moab.RULE.price)}`,
          button('home:1', leaving.armed() ? 'TAP AGAIN' : 'FLY HOME')
        ),
      act: {
        stay,
        home: () => leaving.tap(() => C.travel(false) && Ui.flyAnew())
      },
      buttons: [['BACK', stay, true]]
    });
  }
  const map = () => line(CLIFF.name, CLIFF.about, '<em>YOU ARE HERE</em>', 'on');

  function inTheLog(s) {
    const m = Moab.of(s);
    if (!m.trips) return '';
    return line(
      'Moab',
      `${m.trips} trip${m.trips === 1 ? '' : 's'}, ${m.flights} flight${m.flights === 1 ? '' : 's'}, ${Moab.tasksDone(s)} of ${Moab.all().length} tasks`,
      ''
    );
  }
  return { POSTCARD, ticket, go, site, map, inTheLog };
})();
