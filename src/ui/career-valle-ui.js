/* Career mode's pages of the trip to Valle de Bravo (the rules: src/modes/career-valle.js, docs/VALLE.md "In career mode"), on the overlay of ui/career-ui.js. The same
   functions as ui/career-rio-ui.js: ticket, go, site, map, inTheLog, POSTCARD. The results of its race are on the page of the Jungfrau Cup's (ui/career-alps-ui.js results).
   Uses: modes/career.js, modes/career-valle.js, ui/career-ui.js, app/shared.js. Used by: ui/career-ui.js, ui/talk-words.js. */
'use strict';
SW.careerValleUi = (() => {
  const C = SW.career,
    Valle = SW.careerValle,
    Ui = SW.careerUi,
    { line, button, head, money } = Ui.parts,
    LAUNCH = Valle.SITES.penon;

  const POSTCARD =
    '<img class="ccMap postcard" src="src/ui/pictures/postcard-valle.jpg" alt="A postcard: the steep round rock of El Peñón over the dry fields, with dark pine woods on the plateau behind it">';

  function ticket() {
    if (!C.valleOpen()) return '';
    const why = Valle.noTicket(C.look());
    return (
      head('THE RACE IN MEXICO') +
      line(
        'Valle de Bravo',
        why || 'Off the plateau at El Peñón, over pine woods to the lake, and the Classic Race. There and back, all your gliders on board',
        button('valle:1', `TICKET \u00b7 ${money(Valle.RULE.price)}`, !!why),
        'on'
      )
    );
  }
  function go() {
    if (!C.travel(true, 'valle')) return;
    Ui.show({
      tag: 'BOARDING CARD',
      title: 'Off to Valle de Bravo',
      goal: '',
      html:
        '<div class="boarding"><p><small>FROM</small><b>ATL</b><span>Atlanta</span></p><i aria-hidden="true">\u2708</i><p><small>TO</small><b>MEX</b><span>Mexico City</span></p></div>' +
        `<p class="lede">Then over the mountains to the lake, with your ${escHtml(C.WINGS[C.look().fly].name)} on the roof.</p>` +
        `<p class="fine">${money(Valle.RULE.price)} paid, ${money(C.look().money)} left. The way home is in it.</p>`,
      buttons: [['GOOD MORNING, MEXICO', Ui.flyAnew]]
    });
  }
  let leaving = null;
  const shown = () => Ui.open() && $('ccTitle').textContent === 'Another day at El Peñón?';
  function site() {
    const standing = C.on() && state === 'setup',
      stay = () => (standing ? Ui.close() : Ui.fly());
    leaving = leaving || twoTaps(site, shown);
    Ui.show({
      tag: 'WHERE TO FLY',
      title: 'Another day at El Peñón?',
      goal: `You have ${money(C.look().money)}.`,
      html:
        line(LAUNCH.name, LAUNCH.about, button('stay:1', 'STAY'), 'on') +
        line(
          'Home to Tennessee',
          `The next trip takes a new ticket, ${money(Valle.RULE.price)}`,
          button('home:1', leaving.armed() ? 'TAP AGAIN' : 'FLY HOME')
        ),
      act: {
        stay,
        home: () => leaving.tap(() => C.travel(false) && Ui.flyAnew())
      },
      buttons: [['BACK', stay, true]]
    });
  }
  const map = () => line(LAUNCH.name, LAUNCH.about, '<em>YOU ARE HERE</em>', 'on');

  function inTheLog(s) {
    const v = Valle.of(s);
    if (!v.trips) return '';
    const best = v.best ? `, best place in the Classic Race: ${v.best}` : '';
    return line(
      'Valle de Bravo',
      `${v.trips} trip${v.trips === 1 ? '' : 's'}, ${v.flights} flight${v.flights === 1 ? '' : 's'}, ${Valle.tasksDone(s)} of ${Valle.all().length} tasks${best}`,
      ''
    );
  }
  return { POSTCARD, ticket, go, site, map, inTheLog };
})();
