/* Career mode's pages of the trip to Rio de Janeiro (the rules: src/modes/career-rio.js, docs/RIO.md "In career mode"), on the overlay of ui/career-ui.js,
   as ui/career-alps-ui.js has them for the Alps:
     ticket()     the lines on the page WHERE TO FLY at home. '' before the invitation
     go()         the ticket is bought: the boarding card, then off
     site()       WHERE TO FLY over there: the ramp, and home
     map()        the lines of the van's map over there, once you have flown that day
     inTheLog(s)  the trip in the logbook
     POSTCARD     Bia's card, as html
   Uses: modes/career.js, modes/career-rio.js, ui/career-ui.js, app/shared.js. Used by: ui/career-ui.js, ui/talk-words.js. */
'use strict';
SW.careerRioUi = (() => {
  const C = SW.career,
    Rio = SW.careerRio,
    Ui = SW.careerUi,
    { line, button, head, money } = Ui.parts,
    RAMP = Rio.SITES.rio;

  const POSTCARD =
    '<img class="ccMap postcard" src="src/ui/pictures/postcard-rio.jpg" alt="A postcard: the beach of São Conrado with its surf and sunshades, under the rock of Pedra da Gávea">';

  function ticket() {
    if (!C.rioOpen()) return '';
    const why = Rio.noTicket(C.look());
    return (
      head('A TRIP TO THE BEACH') +
      line(
        'Rio de Janeiro',
        why ||
          'Off the ramp at Pedra Bonita, down to the sand. There and back, all your gliders on board, and you stay as long as you like',
        button('rio:1', `TICKET \u00b7 ${money(Rio.RULE.price)}`, !!why),
        'on'
      )
    );
  }
  function go() {
    if (!C.travel(true, 'rio')) return;
    Ui.show({
      tag: 'BOARDING CARD',
      title: 'Off to Rio',
      goal: '',
      html:
        '<div class="boarding"><p><small>FROM</small><b>ATL</b><span>Atlanta</span></p><i aria-hidden="true">\u2708</i><p><small>TO</small><b>GIG</b><span>Rio de Janeiro</span></p></div>' +
        `<p class="lede">Night flight, then up through the forest with your ${escHtml(C.WINGS[C.look().fly].name)} on the roof.</p>` +
        `<p class="fine">${money(Rio.RULE.price)} paid, ${money(C.look().money)} left. The way home is in it.</p>`,
      buttons: [['GOOD MORNING, RIO', Ui.flyAnew]]
    });
  }
  let leaving = null;
  const shown = () => Ui.open() && $('ccTitle').textContent === 'Another day in Rio?';
  function site() {
    const standing = C.on() && state === 'setup',
      stay = () => (standing ? Ui.close() : Ui.fly());
    leaving = leaving || twoTaps(site, shown);
    Ui.show({
      tag: 'WHERE TO FLY',
      title: 'Another day in Rio?',
      goal: `You have ${money(C.look().money)}.`,
      html:
        line(RAMP.name, RAMP.about, button('stay:1', 'STAY'), 'on') +
        line(
          'Home to Tennessee',
          `The next trip takes a new ticket, ${money(Rio.RULE.price)}`,
          button('home:1', leaving.armed() ? 'TAP AGAIN' : 'FLY HOME')
        ),
      act: {
        stay,
        home: () => leaving.tap(() => C.travel(false) && Ui.flyAnew())
      },
      buttons: [['BACK', stay, true]]
    });
  }
  const map = () => line(RAMP.name, RAMP.about, '<em>YOU ARE HERE</em>', 'on');

  function inTheLog(s) {
    const r = Rio.of(s);
    if (!r.trips) return '';
    const run = s.done[Rio.RUN.key] ? ', the Christ Run flown' : '';
    return line(
      'Rio de Janeiro',
      `${r.trips} trip${r.trips === 1 ? '' : 's'}, ${r.flights} flight${r.flights === 1 ? '' : 's'}, ${Rio.tasksDone(s)} of ${Rio.all().length} tasks${run}`,
      ''
    );
  }
  return { POSTCARD, ticket, go, site, map, inTheLog };
})();
