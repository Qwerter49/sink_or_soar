/* The Tour on the screen (career mode, src/modes/tour.js), on the pages of ui/career-ui.js:
     SW.tourUi.morning(fly)   the page before each day of a comp: the course, the standings so far, FLY and DROP OUT. fly: what FLY does
     SW.tourUi.quote(line)    a line of ui/rival-words.js on a page, as html
     SW.tourUi.line()         its line for the lists of the phone and the logbook, '' while there is no Tour yet
     SW.tourUi.table()        the Tour standings after a comp, for the results screen
     SW.tourUi.summary(x)     the end of a day or a comp at a glance: short standings (none for no rows), what changed, the money. As html
     SW.tourUi.dayResults(x)  puts that first on the results screen after a day of a comp, the full tables and notes on the pages after
     page 'tour'              the season: standings, its comps, your rival and records, NEXT SEASON, seasons before
   The looks of the summary: ui/journal.css (.tsum).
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

  /* ---------- The end of a day or a comp, at a glance ---------- */
  const signed = v => `${v < 0 ? '\u2212' : '+'}${money(Math.abs(v))}`;
  /* The top five, you with whoever is next to you, and your rival; on a short screen (a small phone, or one held sideways) the top three and you.
     A line of dots stands for the others. rows: best first, [{ name, you, cells: [..] }] */
  function short(cols, rows) {
    const low = innerHeight < 700,
      top = low ? 3 : 5,
      me = rows.findIndex(r => r.you),
      rival = T.on() ? T.look().rival : '',
      is = r => !!rival && r.name.toUpperCase() === rival,
      keep = rows.map((r, i) => rows.length <= top + 1 || i < top || r.you || (!low && (Math.abs(i - me) < 2 || is(r))));
    let gap = false;
    if (!rows.length) return '';
    return (
      `<table class="tsTable"><thead><tr><th></th><th></th>${cols.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>` +
      rows
        .map((r, i) => {
          if (!keep[i]) {
            const dots = gap ? '' : `<tr class="gap"><td></td><td colspan="${cols.length + 1}">\u00b7\u00b7\u00b7</td></tr>`;
            gap = true;
            return dots;
          }
          gap = false;
          return `<tr class="${r.you ? 'you' : is(r) ? 'rival' : ''}"><td>${i + 1}</td><td>${escHtml(proper(r.name.toUpperCase()))}</td>${r.cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
        })
        .join('') +
      '</tbody></table>'
    );
  }
  // A small box of [label, value] lines; '' with none
  const box = (title, lines) =>
    lines.length
      ? `<div class="tsBox"><h3>${title}</h3>${lines.map(([a, v, c]) => `<p class="${c || ''}"><span>${escHtml(a)}</span><b>${escHtml(v)}</b></p>`).join('')}</div>`
      : '';
  // cols and rows: of short(); changed and cash: lines of box()
  const summary = ({ cols, rows, changed = [], cash = [] }) =>
    `<div class="tsum">${short(cols, rows)}<div class="tsBoxes">${box('WHAT CHANGED', changed)}${box('MONEY', cash)}</div></div>`;
  const moved = (now, was) => (was && was !== now ? `${ordinal(now)}, was ${ordinal(was)}` : ordinal(now));
  /* The money lines of a comp's day. got: all you gained or lost since before the flight; parts: the ones that have a name; the rest is one line */
  function cashLines(got, parts) {
    const named = parts.filter(([, v]) => v),
      rest = got - named.reduce((sum, [, v]) => sum + v, 0);
    if (rest) named.push([rest > 0 ? 'Other pay' : 'Costs', rest]);
    const out = named.map(([a, v]) => [a, signed(v)]);
    if (out.length > 1) out.push(['Today', signed(got), 'sum']);
    out.push(['In the bank', money(C.look().money), 'sum']);
    return out;
  }
  // Where you stand in the Tour now (in a class), 0 before anybody has points
  const tourPlace = kind => {
    const rows = T.table({ ...C.look(), tour: T.look() }, kind);
    return rows.some(r => r.pts) ? placeOf(rows) : 0;
  };
  /* After a day of a comp of the Tour (ui/career-ui.js compDay; the tables of ui/menus.js showDayTable are on the screen).
     was: { money, xc, tour (your place) } before the flight; kind: the class; done: the comp is over; place: yours on the day, 0 for none;
     notes: the other things the day brought, as one text */
  function dayResults({ was, kind, done, place, notes }) {
    const e = C.look().event,
      name = T.stopOf(e).name,
      all = SW.comp.days,
      flown = all.length,
      n = SW.comp.nDays(),
      totals = SW.comp.totals(),
      at = placeOf(totals),
      mine = [...all].reverse().find(d => d.rows.some(r => r.name === 'YOU' && !r.sat)),
      me = mine && mine.rows.find(r => r.name === 'YOU'),
      last = Object.fromEntries(all[flown - 1].rows.map(r => [r.name, r.pts])),
      before = SW.comp
        .totals()
        .map(r => ({ you: r.you, pts: r.pts - (last[r.name] || 0) }))
        .sort((a, b) => b.pts - a.pts),
      res = (done && e.result) || null,
      over = res && res.season,
      daily = !done && flown > 1,
      plan = C.planned();
    const changed = [
        ...(res ? [['Tour points', `+${res.points}`]] : []),
        ...(over
          ? [
              ['Your season', ordinal(over.place)],
              ['Tour champion', proper(over.champ)]
            ]
          : res
            ? [['On the Tour', moved(tourPlace(kind), was.tour)]]
            : []),
        ...(!done && flown > 1 ? [['In this comp', moved(at, placeOf(before))]] : []),
        ...(C.look().xc > was.xc ? [['Recognition', `+${fmtN(C.look().xc - was.xc)}`]] : [])
      ],
      cash = cashLines(C.look().money - was.money, [
        ['Comp prize', res ? res.prize : 0],
        ['Season prize', over ? over.prize : 0],
        ['Bet won', res && res.bet && res.bet.won ? 2 * res.bet.stake : 0],
        ['Day pay', C.paidFor()],
        ['Payment plan', plan ? -plan.paid : 0]
      ]);
    if (res && res.bet && !res.bet.won) changed.push([`Bet with ${proper(res.bet.who)}`, `Lost ${money(res.bet.stake)}`]);
    const table = $('resTable');
    $('resTag').textContent = /OUT OF|BACK ON/.test($('resTag').textContent)
      ? $('resTag').textContent
      : `${name} \u00b7 ${done ? 'FINAL' : `DAY ${flown} OF ${n}`}`;
    $('resTitle').textContent = done
      ? at === 1 && me && me.pts
        ? 'You won'
        : `${ordinal(at)} place`
      : place
        ? `${ordinal(place)} today`
        : 'No points';
    $('resSub').textContent = [me && me.status, me && me.pts ? `${fmtN(me.pts)} day points` : ''].filter(Boolean).join(' \u00b7 ');
    const also = notes.split(/(?<=[.!?])\s+(?=[A-Z\u2212+$\d-])/).filter(Boolean),
      top = summary({
        cols: daily ? ['DAY', 'TOTAL'] : ['POINTS'],
        rows: totals.map(r => ({ name: r.name, you: r.you, cells: daily ? [fmtN(last[r.name] || 0), fmtN(r.pts)] : [fmtN(r.pts)] })),
        changed,
        cash
      });
    table.innerHTML =
      top +
      table.innerHTML.replace('<h3>', '<h3 class="tsBreak">') +
      (also.length ? `<h3>ALSO TODAY</h3><ul class="tsNotes">${also.map(t => `<li>${escHtml(t)}</li>`).join('')}</ul>` : '');
    table.classList.add('tsRes');
    table.hidden = false;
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
      { kind } = C.look().event,
      name = T.stopOf(C.look().event).name,
      at = placeOf(totals),
      was = { money: C.look().money, xc: C.look().xc, tour: tourPlace(kind) };
    C.eventOver(at, totals[at - 1].pts > 0, totals);
    const { result, tour } = C.look().event,
      over = result.season,
      after = SW.rivalWords.afterComp(result, totals);
    SW.comp.end();
    show({
      tag: `${name} \u00b7 YOU DROPPED OUT`,
      title: `${ordinal(at)} place`,
      goal: 'The others flew the rest without you.',
      html:
        summary({
          cols: ['POINTS'],
          rows: totals.map(r => ({ name: r.name, you: r.you, cells: [fmtN(r.pts)] })),
          changed: [
            ['Tour points', `+${result.points}`],
            ...(over
              ? [
                  ['Your season', ordinal(over.place)],
                  ['Tour champion', proper(over.champ)]
                ]
              : [['On the Tour', moved(tourPlace(kind), was.tour)]]),
            ...(C.look().xc > was.xc ? [['Recognition', `+${fmtN(C.look().xc - was.xc)}`]] : []),
            ...(result.bet && !result.bet.won ? [[`Bet with ${proper(result.bet.who)}`, `Lost ${money(result.bet.stake)}`]] : [])
          ],
          cash: cashLines(C.look().money - was.money, [
            ['Comp prize', result.prize],
            ['Season prize', over ? over.prize : 0],
            ['Bet won', result.bet && result.bet.won ? 2 * result.bet.stake : 0]
          ])
        }) + after.map(quote).join(''),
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
  return { morning, quote, line: tourLine, table: resultTable, summary, dayResults, tourPlace };
})();
