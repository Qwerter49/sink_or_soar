/* The Tour on the screen (career mode, src/modes/tour.js), on the pages of ui/career-ui.js:
     SW.tourUi.morning(fly)   the page before each day of a comp: the course, the standings so far, FLY and DROP OUT. fly: what FLY does
     SW.tourUi.quote(line)    a line of ui/rival-words.js on a page, as html
     SW.tourUi.line()         its line for the lists of the phone and the logbook, '' while there is no Tour yet
     SW.tourUi.table()        the Tour standings after a comp, for the results screen
     page 'tour'              the season: standings, its comps, your rival and records, NEXT SEASON, seasons before
   Uses: modes/tour.js, modes/comp.js, modes/career.js, ui/career-ui.js, ui/rival-words.js, ui/talk.js, ui/menus.js (twoTaps, escHtml), render/glider-model.js (ordinal).
   Used by: ui/career-ui.js. Test: npm run tour. */
'use strict';
SW.tourUi = (() => {
  const T = SW.tour,
    C = SW.career,
    { show, line, button, head, money, CLOSE, flyAnew } = SW.careerUi.kit;
  const proper = name => (name === 'YOU' ? 'You' : name[0] + name.slice(1).toLowerCase()),
    days = n => `${n} day${n === 1 ? '' : 's'}`;
  // rows: [{ name, pts, you }]
  const standings = rows =>
    `<table class="ccTable"><tbody>${rows
      .map(
        (r, i) =>
          `<tr class="${r.you ? 'you' : r.name === T.look().rival ? 'rival' : ''}"><td>${i + 1}</td><td>${escHtml(proper(r.name))}</td><td>${fmtN(r.pts)}</td></tr>`
      )
      .join('')}</tbody></table>`;
  const placeOf = rows => rows.findIndex(r => r.you) + 1;
  const open = () => T.on() && C.compsOpen();

  function tourLine() {
    if (!open()) return '';
    const s = C.look(),
      cls = seasonShown(s),
      t = T.of({ ...s }),
      at = t[cls].stop || t[cls].cup ? `You are ${ordinal(placeOf(T.table({ ...s, tour: t }, cls)))}` : 'It is about to begin';
    return line(`The Tour, season ${t[cls].n}`, `${at}. Next: ${T.STOPS[cls][t[cls].stop].name}`, button('tour:1', 'STANDINGS'));
  }
  // The class to show: the one of the comp under way, else the one flown last or that has begun
  function seasonShown(s) {
    const t = T.of({ ...s });
    if (s.event && s.event.tour) return s.event.kind;
    return t.open.stop > t.sport.stop ? 'open' : 'sport';
  }

  let cls = 'sport';
  const cutArm = twoTaps(
    () => tour(),
    () => $('ccTag').textContent === 'THE TOUR'
  );
  function tour(pickCls) {
    const s = C.look(),
      t = T.look();
    cls = typeof pickCls === 'string' ? pickCls : cls;
    const S = t[cls],
      rows = T.table({ ...s, tour: t }, cls),
      other = cls === 'sport' ? 'open' : 'sport',
      met = T.FIELD.filter(n => t.vs[n]);
    show({
      tag: 'THE TOUR',
      title: `${T.CLASSES[cls]}, season ${S.n}`,
      goal:
        S.stop || S.cup
          ? `You are ${ordinal(placeOf(rows))} with ${fmtN(rows[placeOf(rows) - 1].pts)} points.`
          : 'A new season. Everybody starts from zero.',
      html:
        head('STANDINGS') +
        standings(rows) +
        head('THE SEASON') +
        T.STOPS[cls]
          .map((q, i) =>
            line(
              q.name,
              `${days(q.days)} at ${T.SITE_NAMES[T.siteOf(cls, i)]}, ${Math.round(T.POINTS[0] * q.weight)} points to win`,
              i < S.stop ? `<em>${ordinal(S.places[i])}</em>` : '',
              i === S.stop ? 'on' : ''
            )
          )
          .join('') +
        (T.away()
          ? line(
              T.AWAY.name,
              `${days(T.AWAY.days)} in ${T.AWAY.where}, ${Math.round(T.POINTS[0] * T.AWAY.weight)} points to win. Any time in the season, once you are over there`,
              S.cup ? `<em>${ordinal(S.cup)}</em>` : ''
            )
          : '') +
        `<p class="fine">Season prizes: $${T.CHAMPION[cls].map(fmtN).join(', $')}.</p>` +
        (met.length ? head('YOU AGAINST THEM, BY COMPS') : '') +
        met
          .map(n => line(proper(n), n === t.rival ? 'Your rival' : '', `<em>${t.vs[n].w} : ${t.vs[n].l}</em>`, n === t.rival ? 'on' : ''))
          .join('') +
        (T.mayCut({ ...s, tour: t }, cls)
          ? line(
              'Start over',
              'Everybody goes back to zero points. Your records stay',
              button('cut:1', cutArm.armed() ? 'TAP AGAIN' : 'NEXT SEASON')
            )
          : '') +
        (t.past.length ? head('SEASONS BEFORE') : '') +
        t.past
          .map(p =>
            line(
              `${T.CLASSES[p.cls]}, season ${p.n}`,
              p.cut ? 'You went on before its end' : `Champion: ${proper(p.champ)}`,
              `<em>${ordinal(p.place)}</em>`
            )
          )
          .join(''),
      act: {
        cut: () =>
          cutArm.tap(() => {
            C.edit(q => T.cut(q, cls));
            tour();
          })
      },
      buttons: [
        CLOSE,
        ...(C.look().event || !C.events().some(e => e.kind === 'open')
          ? []
          : [[`${T.CLASSES[other].toUpperCase()}`, () => tour(other), true]])
      ]
    });
  }

  /* ---------- A day of a comp ---------- */
  const outArm = twoTaps(
    () => page(goOn),
    () => /^DAY \d/.test($('ccTag').textContent)
  );
  let goOn = null,
    words = null; // what one of them says on this page: rivalWords.before()
  // A line of theirs on a page: face, name and words
  function quote({ who, text }) {
    const p = SW.talk.PEOPLE[who];
    return `<div class="talk rivalSays">${p.face()}<p class="lede"><small>${escHtml(`${p.name} \u00b7 ${p.role}`)}</small>${escHtml(text)}</p></div>`;
  }
  function page(fly) {
    goOn = fly;
    const e = T.event(),
      { name, days: n } = T.stopOf(e),
      day = SW.comp.day,
      [site, key] = SW.comp.task(day),
      course = SW.worlds[site].xcTasks[key],
      { bet, rival, past } = T.look(),
      rows = SW.comp.totals(),
      offer = !bet && words && words.bet,
      isNew = !day && !e.tour.stop && !past.length;
    show({
      tag: `DAY ${day + 1} OF ${n}`,
      title: name,
      goal: day ? `You are ${ordinal(placeOf(rows))} after ${days(day)}.` : '',
      html:
        line(course.short || course.name, course.sub || '', '', 'on') +
        `<p class="fine">Wind: ${escHtml(WLEVELS[SW.comp.wind()].name)}.${bet ? ` Your bet: $${bet.stake} that you finish ahead of ${proper(bet.who)}.` : ''}${rival ? ` Your rival: ${proper(rival)}.` : ''}</p>` +
        (day ? head('STANDINGS') + standings(rows) : '') +
        (words ? quote(words) : '') +
        (isNew
          ? `<p class="fine">${T.STOPS[e.kind].length} comps make a season. Your place in each pays Tour points, and the most points at the end wins $${fmtN(T.CHAMPION[e.kind][0])}.</p>`
          : ''),
      buttons: [
        [outArm.armed() ? 'TAP AGAIN' : 'DROP OUT', () => outArm.tap(dropOut), true],
        ...(offer ? [[`BET $${offer.stake}`, () => (T.bet(offer), page(fly)), true]] : []),
        [`FLY DAY ${day + 1}`, fly] // (last: the button that Enter and a controller press)
      ]
    });
  }
  function morning(fly) {
    words = SW.rivalWords.before();
    page(fly);
  }
  function dropOut() {
    const totals = T.dropOut(C.look()),
      name = T.stopOf(C.look().event).name,
      at = placeOf(totals),
      won = C.eventOver(at, totals[at - 1].pts > 0, totals),
      after = SW.rivalWords.afterComp(C.look().event.result, totals);
    SW.comp.end();
    show({
      tag: 'YOU DROPPED OUT',
      title: name,
      goal: '',
      html: `<p class="lede">The others flew the rest without you. You came ${ordinal(at)}. ${escHtml(won)}</p>${after.map(quote).join('')}${standings(totals)}`,
      buttons: [['BACK TO LOOKOUT', flyAnew]]
    });
  }

  // After a comp, for the results screen (a table as those of ui/menus.js showDayTable). Its season may be over by now, and then it says so
  function resultTable() {
    const { event } = C.look(),
      t = T.look();
    if (!event || !event.tour || !event.result) return '';
    const over = event.result.season;
    if (over) return `<h3>SEASON ${event.tour.season} IS OVER. CHAMPION: ${escHtml(proper(over.champ).toUpperCase())}</h3>`;
    return (
      `<h3>THE TOUR AFTER ${t[event.kind].stop} OF ${T.STOPS[event.kind].length} COMPS</h3><table><tbody>` +
      T.table({ ...C.look(), tour: t }, event.kind)
        .map((r, i) => `<tr class="${r.you ? 'you' : ''}"><td>${i + 1}</td><td>${escHtml(r.name)}</td><td>${fmtN(r.pts)}</td></tr>`)
        .join('') +
      '</tbody></table>'
    );
  }
  SW.careerUi.addPages({ tour: () => tour(seasonShown(C.look())) });
  return { morning, quote, line: tourLine, table: resultTable };
})();
