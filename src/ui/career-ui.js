/* Career mode on the screen (the rules: src/modes/career.js; the words of its cards: src/ui/career-cards.js): the CAREER button on the home page, setting the
   game up for the next flight, the line and buttons at the set-up area, what the results say, and one overlay (#careerCard) for the cards, the shop, work,
   tasks, events, the logbook and the DEV jumps.
     fly()        CAREER, and the results screen's button: first how you rest after a day, then the cards that are due, then the next flight's site, glider and wind, then the countdown
     entered()    you stand at the set-up area (ui/setup-area.js): the course picked among the tasks is put up
     setupLine()  the line and buttons there, once a frame; returns why you may not go to the ramp, or ''
     show()       puts a page of its own on the overlay (ui/weather-report.js)
     The pilot's name (PAGES.name): asked at the very first start (SW_FEATURES.flightLog), else by the first CAREER; the LOGBOOK changes it
     hud()        the task and how far along it is, in the air (ui/hud.js); corner(): the next corner of the box pattern, for the marker
     judge()      from showResult (ui/menus.js), before the Full day writes the flight down: returns a function that puts the words on the results
     dayShown()   the results of a whole day (ui/setup-area.js)
     refit()      you took another glider at the set-up area, or bought something: the flight there is set up again with it (ui/glider-boxes.js)
     leave()      back to your own site, glider and mode (toMenu, ui/scoreboard-ui.js)
     cue()        the line over TAP TO RUN (sim/launch.js)
     open()       is the overlay open? The day's clock stands still meanwhile
   To change it: a page of the overlay is a function in PAGES; its looks are "Career mode" in styles.css.
   Uses: modes/career.js, modes/career-tasks.js, modes/lessons.js, modes/full-day.js, modes/wingman.js, modes/comp.js, modes/xc.js, render/vario.js, app/run-state.js,
     app/shared.js, config/gliders.js, input/devices.js (pad), services/scoreboard.js, workshop/door.js, ui/career-cards.js, ui/analysis.js (fAlt, fDist), ui/menus.js, ui/scoreboard-ui.js, ui/setup-area.js.
   Used by: ui/menus.js, ui/scoreboard-ui.js, ui/setup-area.js, ui/glider-boxes.js, ui/hud.js, sim/launch.js. */
'use strict';
SW.careerUi = (() => {
  const C = SW.career,
    box = $('careerCard'),
    WORK_MS = 2600, // how long the picture of a job stands
    CYCLE_S = 5; // how long each open task shows in the air
  let back = null; // the site, mode and glider you had before
  let passedLesson = null; // the lesson of the tutorial that the last flight passed
  SW.lessons.onPass = n => (passedLesson = n);
  // How many flights you have, and what comes next: on every career screen
  const tally = () => `Mountain flights: ${C.look().flights}. Next goal: ${C.goal()}.`;
  const money = n => `${n < 0 ? '-' : ''}$${fmtN(Math.abs(n))}`;
  const inComp = () => C.on() && C.comp();
  // Your best flights: [{ name, v (in words, '' for none yet), day ('Day 12' of the career; '' when it was flown before the days were kept) }]
  function bests() {
    const { best, bestDay } = C.look();
    return [
      ['air', 'Time in air', SW.fullDay.inAir],
      ['top', 'Altitude', fAlt],
      ['dist', 'Distance', fDist],
      ['tricks', 'Trick points', fmtN]
    ].map(([k, name, words]) => ({ name, v: best[k] ? words(best[k]) : '', day: bestDay[k] ? `Day ${bestDay[k]}` : '' }));
  }

  /* ---------- Setting up a flight ---------- */
  // What you own changes the glider and what hangs on it
  function gear(f) {
    applyGlider(f.glider);
    SW.vario.limit(C.bestVario());
    document.body.classList.toggle('noVario', C.noVario());
  }
  // The game's picks for the flight that is set up. fresh: an event that was just entered
  function apply(f, fresh) {
    if (f.real) SW.lessons.set(f.tutor, f.from);
    else SW.lessons.leave();
    passedLesson = null;
    mode = f.event === 'sport' ? 'comps' : f.event === 'open' ? 'comp' : 'free';
    if (worldKey !== f.site) switchWorld(f.site);
    if (fresh) {
      SW.fullDay.forgetCareer();
      if (inComp()) SW.comp.reset();
    }
    gear(f);
    drawModes();
    refreshMenu();
    if (E.world && !SW.menuWorld) E.setMode(mode); // (a world that still has to be built gets it then)
  }
  function fly() {
    if (state === 'loading') return;
    if (!SW.pilot.name()) return PAGES.name(fly); // (once: before a new career, or the next flight of one that has none)
    if ((C.cup() || {}).unread) return SW.careerAlpsUi.results(fly); // (a day of the Jungfrau Cup, or of the race at Valle de Bravo)
    // The evening after the school's last flight: a few words from Dusty, and the night, before you wake up in your van
    if (C.cards().includes('debrief')) return tell('debrief', () => (C.restPicks().length ? fly() : sleep(fly)));
    if (C.restPicks().length) return PAGES.rest();
    C.rest('night'); // (after a day that leaves nothing to pick)
    // (what waits at a thing in the van is told there: ui/van-home.js; and the daily one at the set-up area: entered)
    const first = C.cards().find(key => !SW.vanHome.keeps(key)),
      due = first === 'daily' ? null : first;
    // A new career opens at the set-up area: Dusty's hello and the great flying day (src/scenes/great-day.js), then a night, and on
    const { step, lesson, seen } = C.progress();
    if (due === 'welcome' && !step && !lesson && !seen.greatDay) {
      close();
      return SW.greatDay.open({
        skip: true,
        sleep() {
          C.readCard('greatDay');
          fly();
        },
        rated(soaring) {
          C.readCard('greatDay');
          C.skipSchool(soaring);
          fly();
        }
      });
    }
    const up = C.next();
    // Build Lookout before Dusty's mountain briefing. BACK leaves the briefing unread.
    if ((due === 'mountain' || (!due && isSchool(up))) && (worldKey !== 'lookout' || !E.world || SW.menuWorld)) {
      close();
      if (!C.on() && !back) back = { world: worldKey, mode, glider: GL.key };
      if (worldKey !== 'lookout') switchWorld('lookout');
      return ensureWorld(fly, toMenu);
    }
    if (due) return showCard(due);
    if (C.sitePickDue() && !SW.vanHome.keeps('site')) return PAGES.site();
    const words = up.real ? SW.talkWords.brief(up.tutor) : isSchool(up) ? SW.talkWords.school(up) : [];
    if (words.length) return SW.talk.show(words, fly);
    close();
    if (!C.on() && !back) back = { world: worldKey, mode, glider: GL.key };
    const f = C.begin();
    apply(f, C.freshEvent());
    // (the first morning of a trip: the flight in first, src/scenes/alps-arrival.js)
    const arriving = C.abroad() && C.trip().arrived !== C.trip().trips;
    const go = () => {
      close();
      ensureWorld(arriving ? arrive : towAway, toMenu); // (BACK on the loading screen)
    };
    if (SW.tour.event()) return SW.tourUi.morning(go);
    go();
  }
  // Off to the flight. Where there is no set-up area (a site you only tow at), the chalk talk comes here
  function towAway() {
    const site = !E.world.setup && C.talkDue();
    if (site) return SW.chalk.show(site, () => (C.readTalk(site), beginCountdown()));
    beginCountdown();
  }
  function arrive() {
    C.seenArrival();
    SW.alpsArrival.open(beginCountdown);
  }
  // From the set-up area to another part of the career: everything is set up anew
  function flyAnew() {
    SW.vanHome.stay();
    close();
    toMenu();
    fly();
  }
  function leave() {
    SW.talk.clear();
    close();
    SW.vario.limit('thermal');
    document.body.classList.remove('noVario');
    if (!C.on() && !back) return;
    C.leave();
    if (back) {
      if (worldKey !== back.world) switchWorld(back.world);
      mode = back.mode;
      applyGlider(back.glider);
      back = null;
      drawModes();
      refreshMenu();
    }
    draw();
    SW.careerLink.sync();
  }
  function entered() {
    if (SW.vanHome.on()) return course(); // (they talk to you in there: ui/van-home.js)
    const site = C.talkDue();
    if (site) {
      SW.talk.queue(SW.chalk.pages(site), () => C.readTalk(site)); // (a new site comes before the day's other words)
      setTimeout(SW.talk.flush);
    }
    if (C.event() === 'wing') {
      SW.talk.queue(SW.talkWords.wingDay());
      setTimeout(SW.talk.flush); // (after the weather report, if that opens: close() then brings Roxy)
    }
    if (!C.daily()) return;
    if (C.card() === 'daily') SW.talk.queue(SW.talkWords.daySystem(), () => C.readCard('daily'));
    SW.talk.queue(SW.talkWords.today(skipTo)); // (a weather day, the ridge, a glass-off)
    if (C.soloChoice() && !C.look().seen.solo) SW.talk.queue(SW.talkWords.solo(soloPicked), () => C.readCard('solo'));
    setTimeout(SW.talk.flush); // (after the weather report, as above)
    course();
  }
  function course() {
    if (!C.daily()) return;
    const c = C.course(),
      f = C.current();
    // (your first flight off a launch on a trip follows the points of its chalk talk, ui/alps-guide.js, unless you picked a course yourself)
    const guided = f && SW.FEAT.alpsGuide && C.guide(f.site) && c && C.look().course !== c.key;
    if (c && !guided) SW.wingman.enter(c.course, true);
    else SW.wingman.leave();
  }
  // Dusty moves the clock on to the hour of a weather day; the other pilots fly on meanwhile
  function skipTo(hour) {
    const hours = hour - SW.day.hour;
    if (!(hours > 0)) return;
    if (SW.dayRivals.on()) SW.dayRivals.catchUpSoon(hour, () => {});
    SW.fullDay.pass(hours);
  }
  // Who flies you to the field from now on. The flight that is set up is set up anew
  function soloPicked(on) {
    C.readCard('solo'); // (first: setting the flight up anew asks again what is still to be said)
    C.setSolo(on);
    refit();
  }
  // You bought something or took another glider: it stands there now, and you stay where you are
  function refit() {
    if (!C.on() || state !== 'setup') return;
    gear(C.begin());
    SW.fullDay.keepHour();
    SW.fullDay.begin(); // (new gear can bring other pilots out, and those there fly copies of your glider)
    entered();
    setupArea.refit();
  }

  /* ---------- What the results say ---------- */
  function judge() {
    const f = C.on() && C.current();
    if (!f) return () => {};
    // what you had before this flight, for the summary of a day of a comp (ui/tour-ui.js)
    const tourComp = SW.tour.event(),
      was = tourComp && { money: C.look().money, xc: C.look().xc, tour: SW.tourUi.tourPlace(tourComp.kind) };
    // A flight at Lookout counts at once; a lesson after the tutorial has had its say (ui/menus.js showResult)
    const early = f.lesson === undefined ? C.judge(state, S.landKind) : null,
      flight = inComp() ? compFlight() : null; // (the results screen goes on to the next day's task)
    return () => {
      const shown = $('resSub').textContent; // (what stood there before career mode had its say)
      const word = early || C.judge(state, S.landKind, passedLesson === f.tutor);
      passedLesson = null;
      if (word && word.button) {
        if (!f.real) $('resTag').textContent = word.passed ? 'LESSON PASSED' : 'NOT YET';
        $('btnAgain').textContent = word.button;
      } else if (word && word.passed) $('resTag').textContent = `TASK DONE \u00b7 ${$('resTag').textContent}`;
      if (word) say(word.note);
      if (word && word.more) sayMore(word.more);
      beaten();
      if (!f.real) sayMore(tally());
      if (C.mountain(f.site) && !C.event()) brief();
      // (Dusty after each of the first ten mountain flights)
      if (C.mountain(f.site) && !C.event() && FF.air > 0 && C.look().flights <= 10)
        SW.talk.queue(SW.talkWords.afterFlight(state, S.landKind, C.landedOut()));
      if (C.mountain(f.site) && !C.event() && FF.air > 0 && state === 'landed' && C.landedOut() && !C.look().seen.xc)
        SW.talk.queue(SW.talkWords.landOut()); // (after Greg's talk it is fine)
      if (word && word.first) SW.talk.queue(SW.talkWords.tasks(word.first));
      if (word && word.signed) SW.talk.queue(SW.talkWords.sponsor(word.signed));
      if (f.towed && FF.air > 0) {
        C.towDone();
        SW.talk.queue(SW.talkWords.afterTow(SW.aerotow.state.why, C.look().tows)); // (Jordan, after the first few)
      }
      // (Dusty on spot landings, as the target comes to the field. After a bad landing, or when somebody else talks, it waits at the van's door)
      if (state === 'landed' && C.cards().includes('spot') && SW.talk.aside(SW.talkWords.card('spot'))) C.readCard('spot');
      // (Suki: only when nobody else has something to say; her hello then waits for the next landing)
      if (word && SW.talk.aside(SW.talkWords.suki(word.suki, word.off)) && word.suki === 'hello') C.readCard('suki');
      if (C.event() === 'wing' && SW.wingman.on()) {
        const flown = SW.fullDay.info().flights; // (this one is written down by now: ui/setup-area.js)
        SW.talk.queue(SW.talkWords.wingFlight(SW.wingman.yours(), flown.length ? flown[flown.length - 1].at : SW.day.hour));
      }
      $('btnHowRes').hidden = true;
      if (flight) compDay(flight, was && { ...was, shown });
    };
  }
  const say = words =>
    ($('resSub').textContent = `${$('resSub').textContent.replace(' Those are all the lessons so far.', '')} ${words}`.trim());
  // What can wait: behind DETAILS, except in an event, whose results are about it
  const sayMore = words => (C.event() ? say(words) : ($('resMore').textContent = `${$('resMore').textContent} ${words}`.trim()));
  /* The results of a flight on the mountain in two lines: how long, what happened and what it brought. The points, the tables and the rest wait
     behind DETAILS (#result.brief in styles.css) */
  function brief() {
    if (FF.air > 0) {
      sayMore(`${$('resTitle').textContent}.`);
      $('resTitle').textContent = `${SW.fullDay.inAir(FF.air)} in the air`;
    }
    result.classList.add('brief');
    $('btnResMore').hidden = false;
  }
  $('btnResMore').addEventListener('click', () => {
    result.classList.remove('brief');
    $('btnResMore').hidden = true;
    $('btnAgain').focus();
  });
  // Which of the day's other pilots you beat, on the results: at once for those who are down, and again when the rest have landed
  function beaten() {
    const won = SW.fullDay.beaten();
    if (won.length) sayMore(C.beat(won));
  }
  const paid = () => `${C.paidFor() ? `${money(C.paidFor())} for the day.` : 'No flying, no pay for the day.'} ${planNews()}`.trim();
  // What the day's end did to your payment plan
  function planNews() {
    const d = C.planned();
    if (!d) return '';
    const taken = d.paid ? `${money(d.paid)} paid on your ${d.name}${d.left ? '' : ': it is all yours now'}.` : '';
    return `${taken} ${d.late ? `${money(d.late)} of your payment is late and comes out of your next pay.` : ''}`.trim();
  }
  // What buying on a plan comes to, in words
  const planWords = p => `${money(p.now)} now and ${money(p.each)} a day for ${p.days} days`;
  // The plan you are on, with PAY OFF; '' without one
  function planLine(s) {
    const p = s.plan;
    if (!p) return '';
    const days = Math.ceil((p.left - p.late) / p.each),
      late = p.late ? ` ${money(p.late)} is late and comes out of your next pay.` : '';
    return (
      head('PAYMENT PLAN') +
      line(
        p.name,
        `${money(p.left)} still to pay, ${money(p.each)} a day${days ? ` for ${days} more day${days > 1 ? 's' : ''}` : ''}.${late} One plan at a time`,
        button('payoff:1', `PAY OFF ${money(p.left)}`, s.money < p.left),
        'on'
      )
    );
  }
  // What a competition day's recognition goes by, of the flight that just ended
  function compFlight() {
    const { air, over, goal } = SW.careerTasks.sum(state, S.landKind);
    return { air, over, goal, dist: SW.xc.distance(S.pos) };
  }
  // Your place on the day you just flew (1 = first), or 0 with no points for it (hurt)
  function dayPlace() {
    // (the days you must miss are already written down after it)
    const day = [...SW.comp.days].reverse().find(d => d.rows.some(r => r.name === 'YOU' && !r.sat)),
      me = day && day.rows.find(r => r.name === 'YOU');
    return me && me.pts > 0 ? 1 + day.rows.filter(r => r.pts > me.pts).length : 0;
  }
  // A day of a competition is written down. was (a comp of the Tour): what you had before the flight, and the results' text
  function compDay(flight, was) {
    const place = flight.air > 0 ? dayPlace() : 0,
      tour = SW.tour.event();
    // (a comp of the Tour shows points and money in its summary, not in words)
    const dayWords = place ? C.compDayRec(flight, place) : '';
    C.dayOver();
    if (!tour) say(`${dayWords} ${paid()}`);
    else if ((C.planned() || {}).late) say(planNews());
    const done = SW.comp.over();
    if (done) {
      const { place: at, pts } = SW.comp.info(),
        totals = SW.comp.totals(),
        words = C.eventOver(at, pts > 0, totals);
      if (!tour) say(words);
      else {
        SW.talk.aside(SW.rivalWords.afterComp(C.look().event.result, totals));
        $('resTable').innerHTML += SW.tourUi.table();
      }
      $('btnAgain').textContent = 'BACK TO LOOKOUT';
    } else if (tour) SW.talk.aside(SW.rivalWords.afterDay({ place, goal: flight.goal, hurt: youInjured() }));
    if (tour) {
      const notes = $('resSub').textContent.slice(was.shown.length).trim();
      SW.tourUi.dayResults({ was, kind: tour.kind, done, place, notes });
      // (what happened to you stays up front; the rest is on the last page)
      const why = was.shown.replace(/^Landed safely(, short of goal)?\.\s*/, '').trim();
      if (why) $('resSub').textContent = `${$('resSub').textContent}\n${why}`;
      $('resSub').style.whiteSpace = 'pre-line';
    }
  }
  // The results of a whole day: the button flies on instead of starting a new day of your own
  function dayShown() {
    if (!C.on() || SW.fullDay.waiting()) return;
    say(paid());
    if (C.event() === 'wing') {
      if (!SW.fullDay.info().compOver) return;
      const all = SW.fullDay.standings(),
        at = all.findIndex(r => r.you);
      say(C.eventOver(at + 1, all[at].pts > 0));
      $('btnAgain').textContent = 'BACK TO LOOKOUT';
      return;
    }
    const { day } = C.look(),
      cup = C.cup();
    $('btnAgain').textContent = cup && cup.unread ? 'SEE THE STANDINGS' : C.restPicks().length ? 'GET SOME REST' : `DAY ${day}`;
    $('resTag').textContent = `DAY ${day - 1} OVER`;
  }

  /* ---------- In the air and on the ramp ---------- */
  // Who is up, as seen from the hill
  function upWords() {
    if (!SW.fullDay.crew() || !SW.dayRivals.on()) return '';
    const up = SW.dayRivals.pilots().filter(p => p.now && !SW.rivals.onRamp(p.r)),
      line = SW.dayRivals.pilots().filter(p => p.r.line != null).length;
    const how = ({ r, aero }) => {
      const name = `${r.name} (${C.WINGS[r.gear.key].name})`;
      if (aero) return `${name} is flying aerobatics`;
      const over = Math.round(lenF(r.pos.y - S0()) / 50) * 50;
      return `${name} is ${over > 0 ? `${fmtN(over)} ${lenU()} over` : over < 0 ? `${fmtN(-over)} ${lenU()} under` : 'level with'} launch`;
    };
    return [...up.map(how), ...(line ? [`${line} in line for the ramp`] : [])].join('. ');
  }
  // The places you have flown over, for the logbook ('photo' beside one that has paid for its picture): Lookout's, and Henson's once you are a member
  function placesWords(s) {
    const list = (site, title) => {
      const all = (SW.worlds[site] && SW.worlds[site].sights) || [],
        found = all.filter(p => s.sights[p.key]),
        named = p => escHtml(p.name[0].toUpperCase() + p.name.slice(1)) + (s.shots[p.key] ? ' (photo)' : '');
      return (
        head(`${title}: ${found.length} OF ${all.length}`) + (found.length ? `<p class="fine">${found.map(named).join(', ')}</p>` : '')
      );
    };
    return (
      list('lookout', 'PLACES FOUND') +
      (s.hensons ? list('hensons', 'FOUND AT HENSON\u2019S GAP') : '') +
      (C.rioTrips() ? list('rio', 'FOUND IN RIO') : '') +
      (C.moabTrips() ? list('moab', 'FOUND AT MOAB') : '') +
      (C.valleTrips() ? list('penon', 'FOUND AT VALLE DE BRAVO') : '') +
      (C.dolomitesTrips() ? list('rodella', 'FOUND IN THE DOLOMITES') : '') +
      (C.alpsOf().trips ? list('murren', 'FOUND IN THE ALPS') : '') +
      `<p class="fine">Fly over a place for discovery points. A photo of one (the button at the top, or K) pays $${C.PHOTO_PAY} once.</p>`
    );
  }
  // The thermal assistant's level and the way to the next, for the logbook; '' without its vario
  function assistantWords(s) {
    const { LEVELS, EVERY, MOST } = SW.thermalSkill,
      n = C.thermalLevel();
    if (!n) return '';
    const togo = Math.ceil((n * EVERY - s.navAir / 3600) * 10) / 10;
    return (
      head('THERMAL ASSISTANT') +
      `<p><b>Level ${n} of ${MOST}.</b> ${LEVELS[n - 1].does}</p>` +
      `<p class="fine">${(s.navAir / 3600).toFixed(1)} hours flown with it${n < MOST ? `. ${togo} more to level ${n + 1}` : ''}. Bank and turn one full circle in a thermal to start it.</p>`
    );
  }
  const S0 = () => SW.dayRivals.LAUNCH;
  // The open tasks by name, as many as a line holds
  const openWords = all =>
    all.length
      ? `Open tasks: ${all
          .slice(0, 3)
          .map(t => t.name)
          .join(', ')}${all.length > 3 ? ` and ${all.length - 3} more` : ''}`
      : 'All tasks done. Fly as you like.';
  const taskWords = f => f.task || (f.daily ? openWords(C.tasks()) : '');
  // A school flight at Lookout: Dusty says what the flight is, so the screen doesn't
  const isSchool = f => !!f && f.site === 'lookout' && !f.daily && !f.event;
  const quiet = () => SW.lessons.on() || (C.on() && isSchool(C.current()));
  const cue = () => {
    if (quiet()) return '';
    const f = C.current();
    return f ? [f.title.toUpperCase(), !f.real && taskWords(f)].filter(Boolean).join(' · ') : ''; // (the tutorial shows its own sentence)
  };
  const atLookout = () => C.on() && C.mountain(C.current().site) && !C.event(); // (or at Henson's Gap)
  /* Below LOW_FT over the landing field the box pattern's corners give way to the DOWNWIND, BASE and FINAL markers
     (ui/approach-marks.js), while a task asks for the box. On the instructor's flights they are there from the start. */
  const LOW_FT = 300,
    FIELD_M = 600; // ...this near the target
  const overField = () => {
    const lz = E.world && E.world.lz;
    return !!lz && S.pos.y - E.groundAt(lz.x, lz.z) < LOW_FT * 0.3048 && Math.hypot(S.pos.x - lz.x, S.pos.z - lz.z) < FIELD_M;
  };
  const boxAsked = () => atLookout() && C.tasks().some(t => t.box);
  /* The next corner of the box, while a task asks for it and you are still high enough; else the training hills, while that is the task.
     The HUD's marker goes to `mark` */
  function corner() {
    if (!atLookout()) return null;
    if (boxAsked()) return overField() ? null : SW.careerTasks.target();
    const hills = C.tasks().some(t => t.key === 'hills') && E.world && E.world.places && E.world.places.hills;
    return hills ? { name: 'TRAINING HILLS', mark: hills } : null;
  }
  const pattern = () => boxAsked() && overField();
  // What the cold does to you, before anything else the line in the air could say
  function coldWords() {
    const { level } = SW.cold;
    if (state !== 'flying' || level < 0.15) return '';
    const how = level < 0.35 ? 'GETTING COLD' : level < 0.65 ? 'YOUR HANDS GO NUMB, FLY LOWER' : 'FROZEN HANDS, GET BELOW THE RIDGE';
    return `${tempWords(SW.cold.temp())} \u00b7 ${how}`;
  }
  function hud() {
    const cold = coldWords();
    if (cold) return cold;
    if (!atLookout() || !['launch', 'flying'].includes(state)) return '';
    const all = C.tasks().filter(t => !t.course),
      at = SW.wingman.solo() && SW.xc.target(),
      course = SW.wingman.solo()
        ? [at ? `${at.isGoal ? 'GOAL' : `TP ${SW.xc.next + 1}`} \u00b7 ${at.name}` : 'COURSE DONE \u00b7 LAND IT']
        : [],
      n = all.length + course.length;
    if (!n) return '';
    const i = Math.floor(Math.max(0, S.airT) / CYCLE_S) % n;
    if (i < course.length) return course[i];
    const t = all[i - course.length],
      to = t.box && corner();
    const far = to ? `NEXT: ${to.name}` : t.upTo ? t.upTo(SW.careerTasks.sum(state, null)) : '';
    return `${t.name.toUpperCase()}${far ? ` \u00b7 ${far}` : ''}`;
  }

  /* ---------- At the set-up area ---------- */
  // What the ramp says when you may not launch, or should not: no: SW.career.blocked() or warned(), at: the hour it opens today, or null
  function launchWords({ kind }, at) {
    const till = at ? `until ${SW.day.text(at)}` : 'today';
    return {
      hours: at ? `No launch ${till}` : 'No more launches today',
      wind: `Too windy ${till}`,
      behind: `Wind from behind ${till}`,
      tail: `Wind from behind ${till}`,
      cross: `Strong crosswind ${till}`,
      strong: `Too windy ${till}`,
      tired: 'Too tired to fly',
      wing: 'Your glider can\u2019t fly',
      grounded: 'Grounded: no parachute',
      money: 'No money for a tow'
    }[kind];
  }
  const write = (el, text) => {
    if (el.textContent !== text) el.textContent = text;
  };
  let cardShut = !!window.matchMedia?.('(max-width: 620px), (max-height: 480px)').matches; // the set-up card is closed (CLOSE), until SHOW CARD opens it again
  $('careerHide').addEventListener('click', () => (cardShut = true));
  $('careerShow').addEventListener('click', () => (cardShut = false));
  $('btnChalk').addEventListener('click', () => state === 'setup' && !open() && SW.chalk.show(C.site()));
  function setupLine() {
    const on = C.on(),
      s = on && C.look();
    const van = on && SW.vanHome.on(); // (the card's matter is in the van: its notebook, map and job board)
    $('setupCareer').hidden = !on || van || cardShut;
    $('careerShow').hidden = !on || van || !cardShut;
    $('btnChalk').hidden = !on || van || !SW.chalk.has(C.site());
    if (!on) return '';
    const f = C.current(),
      daily = C.daily(),
      free = C.offHours(),
      stop = C.stop();
    write(
      $('careerLine'),
      `DAY ${s.day} \u00b7 ${f.title.toUpperCase()}${free ? ` \u00b7 ${money(s.money)} \u00b7 XC ${s.xc} \u00b7 AERO ${s.aero}` : ''}`
    );
    drawEnergy(s.energy);
    const tug = stop && C.towOpen() && !SW.fullDay.towDay() && !C.stop(0) ? ' The tug can still take you up.' : '';
    write($('careerNow'), stop ? stop + tug : taskWords(f));
    write($('careerGoal'), tallyNow());
    write($('careerUp'), upWords());
    $('careerNow').classList.toggle('stop', !!stop);
    for (const b of $('careerBtns').children) {
      const page = b.dataset.career;
      b.hidden = ['work', 'shop', 'workshop'].includes(page)
        ? !free
        : page === 'site'
          ? !C.siteOpen()
          : page === 'events'
            ? !daily || !someEvent()
            : page === 'tasks'
              ? !!f.event
              : false;
    }
    const work = $('careerBtns').querySelector('[data-career="work"]'),
      big = !work.hidden && C.gigs(SW.day.hour).length > 0;
    write(work, big ? 'WORK: BIG JOB' : 'WORK');
    work.classList.toggle('new', big);
    return stop;
  }
  // How much energy you have, and what it does to your hands
  function drawEnergy(n) {
    const row = $('careerEnergy'),
      { most, flight } = C.ENERGY,
      how = n < flight ? ': too tired to fly' : n <= flight ? ': exhausted, slow hands' : n < SW.tired.FROM ? ': tired, slower hands' : '';
    write(row.firstElementChild, `ENERGY ${n} of ${most}${how}`);
    row.querySelector('i').style.width = `${(100 * n) / most}%`;
    row.classList.toggle('low', n < SW.tired.FROM);
  }
  // (asked every frame: only when the save has changed)
  let tallyFor = null,
    tallyIs = '';
  function tallyNow() {
    if (tallyFor !== C.look()) {
      tallyFor = C.look();
      tallyIs = tally();
    }
    return tallyIs;
  }
  let eventsFor = null,
    eventsAre = false;
  function someEvent() {
    if (eventsFor !== C.look()) {
      eventsFor = C.look();
      eventsAre = C.events().length > 0;
    }
    return eventsAre;
  }
  $('careerBtns').addEventListener('click', e => {
    const b = e.target.closest('[data-career]');
    if (!b || state !== 'setup') return;
    if (b.dataset.career === 'workshop') SW.workshop.open();
    else page(b.dataset.career);
  });

  /* ---------- The overlay ---------- */
  let timer = 0;
  const open = () => !box.hidden;
  function close() {
    clearTimeout(timer);
    box.hidden = true;
    setTimeout(SW.talk.flush); // (what a person still has to say)
  }
  /* Show a page: tag, title, html, buttons [[words, act, ghost]], goal: the yellow line (career mode's next goal). acts: what a click on data-act="name:value" in the html does, { name: value => } */
  let acts = {};
  function show({ tag, title, html, buttons, act = {}, goal = C.started() ? tally() : '', tab = '' }) {
    const turned = box.hidden || $('ccTag').textContent !== tag;
    clearTimeout(timer);
    $('ccTag').textContent = tag;
    $('ccTitle').textContent = title;
    $('ccGoal').textContent = goal;
    $('ccBody').innerHTML = html;
    acts = act;
    $('ccBtns').innerHTML = '';
    for (const [words, go, ghost] of buttons) {
      const b = document.createElement('button');
      b.className = `btn${ghost ? ' ghost' : ''}`;
      b.textContent = words;
      b.addEventListener('click', go);
      $('ccBtns').append(b);
    }
    tabs(tab);
    if (box.hidden) box.scrollTop = 0;
    box.classList.remove('naming', 'typing');
    box.classList.toggle('jTalk', html.startsWith('<div class="talk"')); // (somebody talking: a smaller, plainer page)
    box.hidden = false;
    if (turned) $('ccBody').scrollTop = $('ccBody').scrollLeft = 0; // (a new page of the notebook starts at its first leaf)
    if ($('ccBtns').lastElementChild) $('ccBtns').lastElementChild.focus({ preventScroll: true });
  }
  // The notebook's tabs: from a page you opened at the set-up area, to the others you can open there. tab: the page that is open
  function tabs(tab) {
    const nav = $('ccTabs');
    nav.innerHTML = '';
    nav.hidden = !tab || state !== 'setup' || !C.on() || SW.vanHome.on(); // (in the van each thing opens its own page)
    if (nav.hidden) return;
    for (const from of $('careerBtns').children) {
      const name = from.dataset.career;
      if (from.hidden || name === 'dev') continue;
      const b = document.createElement('button');
      b.textContent = name === 'log' ? 'LOG' : name.toUpperCase();
      if (name === tab) b.setAttribute('aria-current', 'page');
      else b.addEventListener('click', () => page(name));
      nav.append(b);
    }
  }
  $('ccBody').addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const [name, value] = b.dataset.act.split(':');
    acts[name](value);
  });
  const CLOSE = ['BACK', close];
  const page = (name, ...more) => PAGES[name](...more);
  // A career card that is due: a person tells it (ui/talk-words.js)
  function showCard(key) {
    // The mountain is talked through as you fly it (ui/flight-talk.js), not before
    if (key === 'mountain') {
      C.readCard(key);
      SW.talkWords.startTour();
      return fly();
    }
    tell(key, () => (key === 'h2' ? sleep(fly) : fly()));
  }
  // ...and then
  function tell(key, then) {
    const words = key === 'daily' ? SW.talkWords.daySystem() : SW.talkWords.card(key);
    if (key !== 'daily') words[words.length - 1].button = SW.careerCards.button(key);
    SW.talk.show(words, () => {
      C.readCard(key);
      then();
    });
  }

  // The night before your first mountain flight
  const SLEEP_MS = 3200;
  function sleep(then) {
    let up = false;
    const wake = () => {
      if (up) return;
      up = true;
      then();
    };
    show({
      tag: 'THAT NIGHT',
      title: 'Zzz...',
      goal: '',
      html: SW.careerCards.SLEEP,
      buttons: [['WAKE UP', wake]]
    });
    setTimeout(() => open() && $('ccTag').textContent === 'THAT NIGHT' && wake(), SLEEP_MS);
  }

  // A line of a list: words, small words, and what stands on the right
  const line = (name, sub, right, cls = '') =>
    `<div class="ccLine ${cls}"><span><b>${escHtml(name)}</b>${sub ? `<small>${escHtml(sub)}</small>` : ''}</span>${right || ''}</div>`;
  const button = (act, words, off) =>
    `<button class="btn ghost ccDo" data-act="${act}"${off ? ' disabled' : ''}>${escHtml(words)}</button>`;
  const head = words => `<h3>${words}</h3>`;
  const rec = t => (t.cup ? '' : recOf(t)),
    recOf = t => `<em>+${t.rec} ${C.KIND_NAME[t.kind]} \u00b7 $${t.pay}</em>`;

  const openTasks = new Set(); // tasks whose description was asked for

  // SELL takes two taps. selling: the glider it was last tapped for
  let selling = '',
    sale = null;
  const shopShown = () => open() && /^SHOP/.test($('ccTag').textContent);
  // One of your gliders in the shop, with what you can do with it
  function gliderLine(s, k, sales = true) {
    const w = s.wings[k],
      wreck = w.broken >= C.TOTAL,
      flown = s.fly === k,
      price = C.sellPrice(k),
      state = wreck ? 'Totaled. ' : `${w.broken ? 'Broken. ' : ''}${w.torn ? 'Torn. ' : ''}`,
      parts = C.PARTS.filter(id => w[id]).map(id => C.PART_NAME[id].toLowerCase()),
      box = SW.worlds.lookout.setup.boxes[C.boxOf(k)],
      kept = wreck ? '' : box ? `In the ${box.name} box. ` : k === 'school' ? '' : 'Kept in the shop. ',
      strong = SW.breakup.of(C.WINGS[k].GL, C.sailLeft(k), SW.gliderSetup.of(C.WINGS[k].GL, k).wires),
      owed = !!s.plan && s.plan.k === k,
      sub = `${kept}${k === 'school' ? 'A rental, free' : [`${Math.floor(w.h)} hours`, ...parts].join(', ')}${wreck ? '' : `. Integrity ${strong} of 100`}${owed ? '. Not paid off yet' : ''}`,
      sure = selling === k && sale.armed();
    return line(
      C.WINGS[k].name,
      state + sub,
      button(`fly:${k}`, flown ? 'FLYING IT' : 'FLY IT', flown || !C.mayFly(k)) +
        (!sales
          ? ''
          : price
            ? button(`sell:${k}`, sure ? 'TAP AGAIN' : `SELL ${money(price)}`, !!C.event())
            : owed
              ? button('sell:', 'SELL', true)
              : ''),
      flown ? 'on' : ''
    );
  }

  const REST_WORDS = {
    night: { name: 'Get up early', sub: () => 'The whole day is yours' },
    sleep: {
      name: 'Sleep in',
      sub: () =>
        `The day starts at ${SW.day.text(C.LATE)}${C.lateLaunch() > C.LATE ? `, and you can launch from ${SW.day.text(C.lateLaunch())}` : ''}`
    },
    off: { name: 'Take a day off', sub: () => 'All of tomorrow goes by without you' }
  };
  // What work takes, and whether you have it
  const workTakes = h => {
    const n = C.ENERGY.work * h;
    return C.canWork(h) ? `${n} energy` : `Takes ${n} energy, you have ${C.look().energy}`;
  };

  /* ---------- The pilot's name ---------- */
  // A controller has no keys to type with: it gets the letters as buttons
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const letterKeys = () =>
    `<div class="ccKeys">${[...LETTERS].map(c => button(`key:${c}`, c)).join('')}${button('key:space', 'SPACE')}${button('key:del', 'DELETE')}</div>`;
  // Typed letters follow the ones before: a capital starts a word
  const typed = (name, key) =>
    key === 'del' ? name.slice(0, -1) : key === 'space' ? `${name} ` : name + (!name || name.endsWith(' ') ? key : key.toLowerCase());
  const MAX_NAME = 16;
  const nameShown = () => open() && box.classList.contains('naming');
  // (a phone's keyboard covers the lower half: while it is up only the box and the buttons stand, at the top)
  $('ccBody').addEventListener('focusin', e => {
    if (e.target.matches('.ccName .field') && matchMedia('(pointer: coarse)').matches) box.classList.add('typing');
  });
  $('ccBody').addEventListener('focusout', () => box.classList.remove('typing'));
  // (a tap on a button must not take the keyboard away first: the button would move from under the finger)
  $('ccBtns').addEventListener('mousedown', e => {
    if (box.classList.contains('typing')) e.preventDefault();
  });

  /* Why you are kept on the ground, when money or another glider of yours ends it: the reason, what you need, and one button for all of it.
     no: SW.career.blocked(), bill: SW.career.needs(), at: the hour from which you may launch without buying anything, or null */
  function billPage(no, bill, at) {
    const s = C.look(),
      { items, total, short, plan, other } = bill,
      mine = s.fly === 'school' ? C.WINGS.school.name : `Your ${C.WINGS[s.fly].name}`,
      from = at && SW.day.text(at),
      noon = SW.day.text(C.MIDDAY[0]),
      five = SW.day.text(C.MIDDAY[1]),
      wreck = s.wings[s.fly].broken >= C.TOTAL,
      whole = !items.some(i => ['fix', 'patch', 'sail'].includes(i.id)),
      chute = 'flew above the ridge without a parachute, so you are grounded until you have one.',
      why = {
        grounded: `You ${chute}`,
        wing: wreck
          ? `${mine} is destroyed and can\u2019t be mended.`
          : whole
            ? no.words.split('. ')[0] + '.'
            : `${mine} is damaged. Nobody launches on a damaged glider.`,
        hours: `From ${noon} to ${five} the air is rough, and you may launch only with all your own gear. You don\u2019t have all of it yet.`,
        tired: no.words
      }[no.kind],
      also = s.grounded && no.kind !== 'grounded' ? ` You also ${chute}` : no.kind === 'tired' ? ' You need this too before you fly:' : '',
      wage = C.wage(),
      hours = Math.ceil(short / wage),
      earn = C.offHours() && C.canWork(1),
      pays = short
        ? ` All of it costs ${money(total)}, so you are ${money(short)} short. ` +
          (plan
            ? `You can pay ${planWords(plan)}.`
            : earn
              ? `That is ${hours} hour${hours > 1 ? 's' : ''} of work.`
              : C.offHours()
                ? 'Get some rest, then work for it.'
                : '')
        : '',
      wait = at ? `It costs nothing to wait: from ${from} you may launch as you are.` : '',
      get = onPlan => () => {
        if (!C.getNeeds(onPlan)) return;
        refit();
        SW.feedback.play('go', 2);
        // (the next thing in the way, the wind perhaps, or off you go)
        if (C.blocked() || C.warned()) {
          PAGES.hours();
          $('ccBody').insertAdjacentHTML('afterbegin', `<p class="lede"><b>Done: you have all you need.</b> Only this is left:</p>`);
          return;
        }
        show({
          tag: 'READY TO FLY',
          title: 'You can fly again',
          goal: `You have ${money(C.look().money)}.`,
          html: `<p class="lede">That\u2019s everything: nothing keeps you on the ground now.</p>${items.map(i => line(i.name, '', '<em>\u2713</em>')).join('')}`,
          buttons: [
            ['BACK', close, true],
            ['TO THE RAMP', () => (close(), setupArea.toRamp())]
          ]
        });
      },
      main = !short
        ? [
            total ? `BUY IT ALL \u00b7 ${money(total)}` : items[0].id === 'take' ? items[0].name.toUpperCase() : 'FIX IT \u00b7 FREE',
            get(false)
          ]
        : plan
          ? [`GET IT ALL \u00b7 ${money(plan.now)} NOW`, get(true)]
          : earn
            ? ['WORK', PAGES.work]
            : SW.vanHome.on()
              ? ['TO THE VAN', () => (close(), SW.vanHome.enter())]
              : null;
    show({
      tag: 'NOT READY TO FLY',
      title: no.kind === 'grounded' ? 'You are grounded' : no.kind === 'hours' ? 'Midday takes your own gear' : launchWords(no, at),
      goal: `You have ${money(s.money)}.${pays}`, // (beside the list, so that it is in sight on a phone too)
      html:
        `<p class="lede">${why}${also}</p>` +
        items.map(i => line(i.name, i.why, `<em>${i.price ? money(i.price) : 'FREE'}</em>`, 'on')).join('') +
        (wait ? `<p class="fine">${wait}</p>` : ''),
      buttons: [
        ['BACK', close, true],
        ...(other && !s.grounded
          ? [[`FLY ${C.WINGS[other].name.toUpperCase()}`, () => (C.flyWith(other), refit(), C.blocked() ? PAGES.hours() : close()), true]]
          : []),
        ...(at ? [[`REST UNTIL ${from}`, () => restTill(at), true]] : []),
        ...(main ? [main] : [])
      ]
    });
  }

  const PAGES = {
    // Who are you? then: where to go once the name is kept. BACK keeps none
    name(then, first) {
      const old = SW.pilot.name();
      const save = () => {
        const words = SW.board.cleanCallsign($('pilotName').value);
        if (!words) {
          $('pilotNote').textContent = 'Type a name first, or take a suggested one.';
          return;
        }
        $('pilotName').blur();
        SW.pilot.setName(words);
        if (first) SW.online.visit(); // (the name is on the owner's page at once)
        then();
      };
      const put = words => ($('pilotName').value = words.slice(0, MAX_NAME));
      show({
        tag: 'PILOT',
        title: old ? 'Your name' : 'Who are you?',
        goal: '',
        html:
          '<p class="lede ccAsk">What should we call you?</p>' +
          `<div class="ccName"><input id="pilotName" class="field" maxlength="${MAX_NAME}" autocomplete="nickname" autocapitalize="words" spellcheck="false" enterkeyhint="done" placeholder="Pilot name" aria-label="Pilot name">` +
          `${button('suggest:1', 'SUGGEST ONE')}</div>` +
          (pad.on ? letterKeys() : '') +
          `<p class="fine ccAsk" id="pilotNote">Other pilots will see it${first ? ', and your flights are recorded under it' : ''}. You can change it in SETTINGS or the LOGBOOK.</p>`,
        buttons: [
          ...(first ? [] : [['BACK', old ? then : close, true]]),
          ...(!old && !C.started() && SW.careerLink.on() ? [['TYPE A CODE', () => SW.careerLinkUi.enter(), true]] : []),
          [old ? 'SAVE' : "THAT'S ME", save]
        ],
        act: {
          suggest() {
            const names = SW.careerCards.CALL_NAMES.filter(n => n !== $('pilotName').value);
            put(names[Math.floor(Math.random() * names.length)]);
          },
          key(k) {
            put(typed($('pilotName').value, k));
          }
        }
      });
      box.classList.add('naming');
      const input = $('pilotName');
      input.value = old;
      // (its keys are letters, not the game's)
      input.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.repeat && nameShown()) {
          e.preventDefault();
          save();
        }
      });
      // (a keyboard at hand: type at once. A phone's comes up with a tap, and a controller picks letters)
      if (!pad.on && matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
    },

    // A day is over: how do you rest?
    rest() {
      const { day, energy } = C.look(),
        { most, flight, per, work } = C.ENERGY,
        picks = C.restPicks(),
        next = SW.fullDay.restReport(),
        rest = how => {
          C.rest(how);
          fly();
        };
      show({
        tag: `DAY ${day - 1} OVER`,
        title: `Energy: ${energy} of ${most}`,
        html:
          `<div class="ccBar"><i style="width:${(100 * energy) / most}%"></i></div>` +
          (next ? SW.weatherReport.whenHtml(next, 'tomorrow') : '') +
          picks
            .map(p =>
              line(
                REST_WORDS[p.how].name,
                `${REST_WORDS[p.how].sub()}. You will have ${p.energy}`,
                button(`rest:${p.how}`, `+${C.REST[p.how]} ENERGY`)
              )
            )
            .join('') +
          (next ? head('TOMORROW AT LAUNCH') + SW.weatherReport.table(next.forecast) : '') +
          `<p class="fine">A flight takes ${flight} energy, and 1 more for every ${per / 60} minutes in the air. An hour of work takes ${work}. Below ${SW.tired.FROM} your hands get slow on the bar, and below ${flight} you can’t fly.</p>`,
        act: { rest },
        buttons: [['GET UP EARLY', () => rest('night')]]
      });
    },

    // You tried to launch outside your hours
    // AEROTOW at the set-up area: how high? Before the first tow Jordan teaches it (ui/talk-words.js)
    tow() {
      if (!C.towOpen()) return close();
      if (SW.vanHome.keeps('tow') && C.cards().includes('tow')) return tell('tow', PAGES.tow); // (Jordan says hello, the first time)
      const { money: has } = C.look(),
        lines = C.TOWS.map((t, i) => {
          const why = C.stop(i);
          return line(
            `${fmtN(t.ft)} ft over ${t.from === 'launch' ? 'launch' : 'the field'}`,
            why,
            button(`tow:${i}`, `TOW \u00b7 $${t.price}`, !!why)
          );
        });
      show({
        tag: 'AEROTOW',
        title: 'How high?',
        goal: `You have ${money(has)}.`,
        html: lines.join('') + '<p class="fine">Height the tug gives you doesn\u2019t count for tasks.</p>',
        buttons: [CLOSE],
        act: {
          tow(i) {
            close();
            const go = () => setupArea.tow(Number(i)),
              words = SW.talkWords.towLesson();
            if (words.length) SW.talk.show(words, go);
            else go();
          }
        }
      });
    },
    // Why you can't launch, and when you can: what a press on the ramp button brings then
    hours() {
      const rough = C.warned(),
        no = C.blocked() || rough;
      if (!no) return close();
      const s = C.look(),
        now = C.limits(),
        at = C.opensAt(),
        from = at && SW.day.text(at),
        evening = SW.day.text(C.MIDDAY[1]),
        van = SW.vanHome.on(),
        toVan = ['TO THE VAN', () => (close(), SW.vanHome.enter())],
        title = launchWords(no, at);
      // (nothing forbids it, but the ramp would say: don't launch)
      if (rough)
        return show({
          tag: 'THE WIND AT LAUNCH',
          title,
          goal: '',
          html:
            `<p class="lede">It is ${SW.day.text(SW.day.hour)}. ${rough.words} ${from ? `It is better from about ${from}.` : 'That lasts until dark. Sleep, and try in the morning.'}</p>` +
            `<p class="fine">You have the flights to decide for yourself.${from ? ` Resting gives ${C.NAP} energy an hour, same day.` : ''}</p>`,
          buttons: [
            ['BACK', close, true],
            ['TO THE RAMP ANYWAY', () => (close(), setupArea.anyway()), true],
            ...(at ? [[`REST UNTIL ${from}`, () => restTill(at)]] : van ? [toVan] : [])
          ]
        });
      // What money can do about it: all of it on one card, for one press
      const bill = no.kind !== 'money' && C.needs();
      if (bill && bill.items.length) return billPage(no, bill, at);
      // (the clock doesn't help: a tired pilot, no glider for this cliff)
      if (!['hours', 'wind', 'behind'].includes(no.kind))
        return show({
          tag: 'NOT READY TO FLY',
          title,
          goal: '',
          html: `<p class="lede">${no.words}</p>`,
          buttons: [['BACK', close, true], ...(van ? [toVan] : C.offHours() && no.kind !== 'tired' ? [['SHOP', PAGES.shop]] : [])]
        });
      const mph = Math.ceil(SW.dayWind.atLaunch({}).speed / 0.44704),
        flight = `On flight ${s.flights + 1} you`,
        why = {
          hours: `${flight} are rated for the calmer hours.`,
          wind: now && `The wind is ${mph} mph. ${flight} may launch in up to ${now.wind} mph.`,
          behind: 'The wind blows from behind, down the mountain.'
        }[no.kind],
        when = !at
          ? `That lasts until dark. Sleep, and try in the morning${now ? `, before ${SW.day.text(now.to)}` : ''}.`
          : no.kind === 'hours'
            ? at > C.MIDDAY[1] + 0.05 && now
              ? `The hours open at ${evening}, but the wind is over your ${now.wind} mph until about ${from}.`
              : `You can launch from ${from}.`
            : `You can launch from about ${from}.`,
        tug = C.towOpen() && !SW.fullDay.towDay() && !C.stop(0) ? ' The tug can still take you up.' : '',
        top = C.LIMITS[C.LIMITS.length - 1].flights,
        mine = now && C.LIMITS.find(l => s.flights < l.flights),
        row = (you, words) => `<li>${you ? `<b>You: ${words}</b>` : words}</li>`,
        rows = C.LIMITS.map((l, i) => {
          const { to, wind } = l === mine ? now : l; // (a weather day allows more)
          return row(
            l === mine,
            `Flights ${i ? C.LIMITS[i - 1].flights + 1 : 1}\u2013${l.flights}: before ${SW.day.text(to)}, up to ${wind} mph`
          );
        });
      rows.push(row(!now, `From ${top + 1}: any time, midday with all your own gear`));
      show({
        tag: 'WHEN YOU CAN LAUNCH',
        title,
        goal: '',
        html:
          `<p class="lede">It is ${SW.day.text(SW.day.hour)}. ${why} ${when}${tug}</p>` +
          `<ul class="ccList">${rows.join('')}</ul>` +
          `<p class="fine">From ${evening} the hours are open to everyone, but your wind limit still counts.${at ? ` Resting gives ${C.NAP} energy an hour, same day.` : ''}</p>`,
        buttons: [
          ['BACK', close, true],
          ...(van ? [at ? [...toVan, true] : toVan] : [['WORK', PAGES.work, true]]),
          ...(at ? [[`REST UNTIL ${from}`, () => restTill(at)]] : [])
        ]
      });
    },

    // Where to fly today. A membership at Henson's Gap is bought here, once
    site() {
      if (C.abroad())
        return (
          C.inRio()
            ? SW.careerRioUi
            : C.inMoab()
              ? SW.careerMoabUi
              : C.inValle()
                ? SW.careerValleUi
                : C.inDolomites()
                  ? SW.careerDolomitesUi
                  : SW.careerAlpsUi
        ).site();
      const s = C.look(),
        { flights, price } = C.HENSONS,
        member = !!s.hensons,
        standing = C.on() && state === 'setup', // (opened with SITE at the set-up area)
        go = site => {
          const stay = standing && site === C.site();
          C.pickSite(site);
          if (stay) return close();
          if (standing) return flyAnew();
          fly();
        };
      show({
        tag: 'WHERE TO FLY',
        title: member || C.rioOpen() || C.moabOpen() || C.valleOpen() || C.dolomitesOpen() ? 'Which hill today?' : 'Henson\u2019s Gap',
        goal: `You have ${money(s.money)}.`,
        html:
          (member
            ? line('Lookout Mountain', 'Home. The aerotow, the office and the events are here', button('go:lookout', 'FLY HERE'))
            : `<p class="lede">${flights} flights behind you: the Tennessee Tree Toppers will have you at Henson\u2019s Gap, over the Sequatchie Valley.</p>`) +
          (!member && !C.sitesOpen()
            ? ''
            : line(
                'Henson\u2019s Gap',
                member
                  ? 'A radial ramp, 1,420 ft over a big field, with tasks and courses of its own. Set up under the trees. No tow here'
                  : `Membership ${money(price)}, paid once. New places to find, and a short, punchy ridge`,
                member ? button('go:hensons', 'FLY HERE') : button('join:1', `JOIN \u00b7 ${money(price)}`, s.money < price)
              )) +
          SW.careerRioUi.ticket() +
          SW.careerMoabUi.ticket() +
          SW.careerAlpsUi.ticket() +
          SW.careerValleUi.ticket() +
          SW.careerDolomitesUi.ticket() +
          (member
            ? ''
            : `<p class="fine">You can join any morning: ${SW.vanHome.on() ? 'the map in your van' : 'SITE at the set-up area'}.</p>`),
        act: {
          go,
          ticket: SW.careerAlpsUi.go,
          rio: SW.careerRioUi.go,
          moab: SW.careerMoabUi.go,
          valle: SW.careerValleUi.go,
          dolomites: SW.careerDolomitesUi.go,
          join() {
            if (C.joinHensons()) PAGES.site();
          }
        },
        buttons: [[member ? 'BACK' : 'NOT TODAY', member ? close : () => go('lookout'), true]]
      });
    },

    /* ---------- In the van (ui/van-home.js) ---------- */
    // The bed: an hour, the evening, or the night
    bed() {
      const h = SW.day.hour,
        evening = C.MIDDAY[1],
        gain = hours => `+${Math.min(C.ENERGY.most - C.look().energy, Math.round(C.NAP * hours))} ENERGY`;
      show({
        tag: 'THE BED',
        title: h >= 18 ? 'Call it a day?' : 'Lie down a while?',
        goal: `Energy: ${C.look().energy} of ${C.ENERGY.most}`,
        html:
          line('Rest an hour', `Until ${SW.day.text(h + 1)}`, button('rest:1', gain(1), h + 1 >= SW.fullDay.lastLaunch())) +
          (h < evening
            ? line('Rest until the evening', `Up at ${SW.day.text(evening)}, when the air goes smooth`, button('rest:0', gain(evening - h)))
            : '') +
          line('End the day', 'See your day, then pick how you sleep', button('end:1', 'TURN IN')),
        act: {
          rest(n) {
            const hours = +n || evening - h;
            close();
            setupArea.fadeTo(() => {
              C.restFor(hours);
              pass(hours);
            });
          },
          end() {
            close();
            setupArea.endDay();
          }
        },
        buttons: [CLOSE]
      });
    },

    // The stove: each thing once a day
    stove() {
      show({
        tag: 'THE STOVE',
        title: 'Something hot',
        goal: `Energy: ${C.look().energy} of ${C.ENERGY.most}. You have ${money(C.look().money)}.`,
        html: Object.entries(C.FOOD)
          .map(([key, f]) => {
            const had = C.eaten(key);
            return line(
              f.name,
              `${Math.round(f.hours * 60)} minutes, once a day`,
              button(`eat:${key}`, had ? 'HAD IT' : `${money(f.price)} \u00b7 +${f.energy} ENERGY`, had || C.look().money < f.price)
            );
          })
          .join(''),
        act: {
          eat(key) {
            if (!C.eat(key)) return;
            pass(C.FOOD[key].hours);
            PAGES.stove();
          }
        },
        buttons: [CLOSE]
      });
    },

    // The map on the wall: where to fly, while the day still lets you choose
    map() {
      if (C.siteOpen()) return PAGES.site();
      // (the chalk board of the site you are on, to see again)
      const again = SW.chalk.has(C.site()) ? [['CHALK TALK', () => SW.chalk.show(C.site(), PAGES.map), true]] : [];
      if (C.abroad())
        return show({
          tag: 'THE MAP',
          title: 'Where to fly',
          html: C.inRio()
            ? SW.careerRioUi.map()
            : C.inMoab()
              ? SW.careerMoabUi.map()
              : C.inValle()
                ? SW.careerValleUi.map()
                : C.inDolomites()
                  ? SW.careerDolomitesUi.map()
                  : Object.entries(SW.careerAlps.SITES)
                      .map(([key, { name, about }]) =>
                        line(name, about, key === C.site() ? '<em>YOU ARE HERE</em>' : '', key === C.site() ? 'on' : '')
                      )
                      .join(''),
          goal:
            C.inRio() || C.inMoab() || C.inValle()
              ? 'The way home is here in the morning, before your first flight.'
              : 'You pick the launch in the morning, before your first flight. The way home is there too.',
          buttons: [CLOSE, ...again]
        });
      const { flights } = C.HENSONS,
        now = C.site() === 'hensons',
        s = C.look();
      show({
        tag: 'THE MAP',
        title: 'Where to fly',
        html:
          line('Lookout Mountain', 'Home', now ? '' : '<em>YOU ARE HERE</em>', now ? '' : 'on') +
          line(
            'Henson\u2019s Gap',
            C.event()
              ? 'Not during an event'
              : s.hensons || s.flights >= flights
                ? 'You have flown today. Pick again tomorrow morning'
                : `Opens after ${flights} mountain flights. You have ${s.flights}`,
            now ? '<em>YOU ARE HERE</em>' : '',
            now ? 'on' : ''
          ) +
          (C.rioOpen()
            ? line('Rio de Janeiro', C.event() ? 'Not during an event' : 'You have flown today. The plane to Rio leaves in the morning', '')
            : '') +
          (C.moabOpen()
            ? line('Moab', C.event() ? 'Not during an event' : 'You have flown today. The plane to Moab leaves in the morning', '')
            : '') +
          (C.tripOpen()
            ? line(
                'The Swiss Alps',
                C.event() ? 'Not during an event' : 'You have flown today. The plane to Switzerland leaves in the morning',
                ''
              )
            : '') +
          (C.valleOpen()
            ? line(
                'Valle de Bravo',
                C.event() ? 'Not during an event' : 'You have flown today. The plane to Mexico leaves in the morning',
                ''
              )
            : '') +
          (C.dolomitesOpen()
            ? line(
                'The Dolomites',
                C.event() ? 'Not during an event' : 'You have flown today. The plane to Italy leaves in the morning',
                ''
              )
            : ''),
        buttons: [CLOSE, ...again]
      });
    },

    // Your phone: events, and the shop
    phone() {
      const s = C.look(),
        next = C.events().find(e => !e.why);
      show({
        tag: 'YOUR PHONE',
        title: 'What\u2019s on?',
        goal: `You have ${money(s.money)}.`,
        html:
          line(
            'Events',
            next ? `${next.name}: you can enter now` : 'Nothing to enter yet',
            button('go:events', 'LOOK', !C.events().length),
            next ? 'on' : ''
          ) +
          SW.tourUi.line() +
          line('The shop', 'New gliders, new sails, and selling yours', button('go:shop', 'OPEN')) +
          planLine(s),
        act: {
          go: name => PAGES[name](),
          tour: () => PAGES.tour(),
          payoff() {
            if (!C.payOff()) return;
            refit();
            PAGES.phone();
          }
        },
        buttons: [CLOSE]
      });
    },

    // Under the bed: your gliders, what mends them, and the workshop
    garage() {
      const s = C.look(),
        fixes = C.shop().filter(i => i.group === 'REPAIRS');
      show({
        tag: 'THE GARAGE UNDER THE BED',
        title: `${C.WINGS[s.fly].name}: ${C.efficiency()} of ${C.EFF_MOST}`,
        goal: `You have ${money(s.money)}.`,
        html:
          fixes.map(i => line(i.name, i.sub, button(`buy:${i.id}`, i.price ? money(i.price) : 'FREE', !i.can), 'on')).join('') +
          line('The workshop', 'Try on tubes, bars and varios, and paint the sail', button('work:main', 'OPEN')) +
          Object.keys(s.wings)
            .map(k => gliderLine(s, k, false))
            .join(''),
        act: {
          work(part) {
            close();
            SW.workshop.open(part);
          },
          buy(id) {
            const sewn = id === 'sail' && C.sailSet(C.look().fly);
            if (!C.buy(id)) return;
            refit();
            if (!sewn) return PAGES.garage();
            close();
            SW.workshop.open('top'); // (your own sail now: paint it)
          },
          fly(k) {
            C.flyWith(k);
            refit();
            PAGES.garage();
          }
        },
        buttons: [CLOSE]
      });
    },

    tasks() {
      const all = C.tasks(),
        s = C.look(),
        flown = C.course(),
        of = kind => all.filter(t => t.kind === kind && !t.course),
        courses = all.filter(t => t.course),
        shut = C.shutCourses(),
        few = s.flights < C.FREE_AT, // (a new pilot reads what the one or two tasks ask)
        told = t => (few || openTasks.has(t.key) ? t.text : ''),
        more = t => (few ? '' : button(`more:${t.key}`, openTasks.has(t.key) ? 'LESS' : 'WHAT?').replace('ccDo', 'ccDo ccWhat')),
        list = ts => ts.map(t => line(t.name, told(t), rec(t) + more(t))).join('');
      const T = SW.careerTasks,
        done = [
          ...T.SCHOOL,
          ...T.GUIDED,
          ...T.OPEN,
          ...T.EXTRA,
          T.HILLS_TASK,
          ...SW.careerAlps.all(),
          ...SW.careerRio.all(),
          ...SW.careerMoab.all(),
          ...SW.careerValle.all(),
          ...SW.careerDolomites.all()
        ].filter(t => s.done[t.key]),
        extras = C.extras();
      const open = s.flights >= C.FREE_AT;
      show({
        tag: 'TASKS',
        tab: 'tasks',
        title: open ? 'Open tasks' : 'Next task',
        html:
          (all.length || extras.length ? '' : '<p class="lede">Nothing left to do here. Fly as you like.</p>') +
          (C.soloChoice()
            ? line(
                C.solo() ? 'You fly the whole flight' : 'Dusty flies you to the field',
                C.solo() ? 'He can take you over again.' : 'You can have the bar from launch to landing instead.',
                button(`solo:${C.solo() ? 0 : 1}`, C.solo() ? 'FLY ME OVER' : 'FLY IT MYSELF'),
                'on'
              )
            : '') +
          (open && of('xc').length ? head('XC RECOGNITION') : '') +
          list(of('xc')) +
          (of('aero').length ? head('AERO RECOGNITION') + list(of('aero')) : '') +
          (courses.length
            ? head('COURSES') +
              courses
                .map(t => {
                  const off = t.rx && !GLIDERS[C.WINGS[s.fly].GL].open,
                    on = flown === t;
                  return line(
                    t.name,
                    off ? `${t.text} On an open class glider.` : t.text,
                    rec(t) + button(`course:${t.course}`, on ? 'FLYING IT' : 'FLY IT', off || on),
                    on ? 'on' : ''
                  );
                })
                .join('')
            : '') +
          (shut.length
            ? head('COURSES THAT OPEN LATER') + shut.map(q => line(q.task.name, `${q.task.text} ${q.why}`, rec(q.task))).join('')
            : '') +
          (open && !C.abroad()
            ? `<p class="fine">Each midday pilot you beat on time in the air or on height: +${C.BEAT.air} XC, once a day.${s.flights >= C.CREW_AT ? ` Each aerobatics pilot you beat on trick points in the calm hours: +${C.BEAT.tricks} aero.` : ''}</p>`
            : '') +
          (extras.length ? head('ALSO, ON ANY FLIGHT') + extras.map(t => line(t.name, t.text, `$${t.pay}`)).join('') : '') +
          (done.length ? head(`DONE: ${done.length}`) + `<p class="fine">${done.map(t => escHtml(t.name)).join(', ')}</p>` : ''),
        act: {
          more(key) {
            if (!openTasks.delete(key)) openTasks.add(key);
            PAGES.tasks();
          },
          solo(on) {
            soloPicked(on === '1');
            PAGES.tasks();
          },
          course(key) {
            C.pickCourse(key);
            refit();
            PAGES.tasks();
          }
        },
        buttons: SW.vanHome.inside() ? [CLOSE, ['LOG', PAGES.log, true]] : [CLOSE]
      });
    },

    work() {
      const hours = C.workHours(SW.day.hour),
        wage = C.wage(),
        big = C.gigs(SW.day.hour);
      show({
        tag: C.senior() && !C.abroad() ? 'HILL INSTRUCTOR' : 'ODD JOBS',
        tab: 'work',
        goal: '', // (it stands on the set-up card, TASKS and the LOGBOOK)
        title: 'Work',
        html:
          `<p class="lede">${C.inRio() ? 'Bia knows everybody on the beach: chairs to carry, boards to wax, coconuts to open.' : C.inMoab() ? 'Cody knows everybody in town: bikes to fix, rafts to load, sand to sweep.' : C.inValle() ? 'Lupe knows everybody by the lake: sails to fold, boats to paint, lunch to carry up to the launch.' : C.inDolomites() ? 'Nives knows everybody in the valley: hay to turn, skis to wax for the winter, soup to carry out at the hut.' : C.abroad() ? 'Lena knows everybody in the village: hay to turn, chalets to paint, bags to carry to the cable car.' : C.senior() ? 'New pilots are waiting at the training hills.' : 'There is always something to do around the flight park.'} It pays $${wage} and takes ${C.ENERGY.work} energy an hour, and the day goes on without you. You have ${C.look().energy} energy.</p>` +
          (big.length ? head('BIG JOBS') : '') +
          big
            .map(g =>
              line(
                SW.careerCards.gig(g.key).name,
                `${g.hours} hours, until ${SW.day.text(SW.day.hour + g.hours)}. ${workTakes(g.hours)}. Gone at ${SW.day.text(g.to)}`,
                button(`gig:${g.key}`, `EARN ${money(g.pay)}`, !C.canWork(g.hours)),
                'on'
              )
            )
            .join('') +
          (big.length && hours.length ? head('BY THE HOUR') : '') +
          (hours.length
            ? hours
                .map(h =>
                  line(
                    h === 8 ? '8 hour shift' : `${h} hour${h > 1 ? 's' : ''}`,
                    `Until ${SW.day.text(SW.day.hour + h)}. ${workTakes(h)}`,
                    button(`work:${h}`, `EARN ${money(h * wage)}`, !C.canWork(h))
                  )
                )
                .join('')
            : '<p class="lede">It is too late for work today.</p>'),
        act: { work: h => atWork(+h), gig: key => atWork(big.find(g => g.key === key).hours, key) },
        buttons: [CLOSE]
      });
    },

    shop() {
      const s = C.look(),
        groups = {};
      for (const i of C.shop()) if (!i.porch) (groups[i.group] = groups[i.group] || []).push(i); // (the rest lies under the office porch)
      const own = Object.keys(s.wings),
        eff = C.efficiency();
      show({
        tag: `SHOP \u00b7 YOU HAVE ${money(s.money)}`,
        tab: 'shop',
        goal: '',
        title: `${C.WINGS[s.fly].name}: ${eff} of ${C.EFF_MOST}`,
        html:
          line('The workshop', 'Try on tubes, bars and varios, and paint the sail', button('garage:main', 'OPEN'), 'on') +
          `<p class="fine">Gear, parts and spares are under the office porch. Used gliders are on the office wall, over the bench.</p>` +
          `<div class="ccBar"><i style="width:${(100 * eff) / C.EFF_MOST}%"></i></div>` +
          planLine(s) +
          head(`YOUR GLIDERS${C.owned() <= C.BOXES ? `: ${C.owned()} OF ${C.BOXES}` : ''}`) +
          own.map(k => gliderLine(s, k)).join('') +
          Object.entries(groups)
            .map(
              ([g, items]) =>
                head(g) +
                items
                  .map(i =>
                    line(
                      i.name,
                      i.plan ? `${i.sub.replace(/\.$/, '')}. Or ${planWords(i.plan)}` : i.sub,
                      button(`buy:${i.id}`, i.price ? money(i.price) : 'FREE', !i.can) +
                        (i.plan ? button(`plan:${i.id}`, `${money(i.plan.now)} NOW`) : '')
                    )
                  )
                  .join('')
            )
            .join('') +
          // (what the bar over the list is made of: at the end, so that the things to buy come first)
          `<p class="fine">Efficiency: ${C.effParts()
            .map(([what, n, most]) => `${escHtml(what)} ${n}/${most}`)
            .join(
              ', '
            )}, wires ${['-1', '0', '+1'][C.wirePts() + 1]}. The sail loses 1 every 10 flying hours. Thin wires give 1 but break sooner, thick ones cost 1 and hold longer: change them in the workshop.</p>`,
        act: {
          garage(part) {
            close();
            SW.workshop.open(part);
          },
          payoff() {
            if (!C.payOff()) return;
            refit();
            PAGES.shop();
          },
          plan(id) {
            this.buy(id, true);
          },
          buy(id, onPlan) {
            const sewn = id === 'sail' && C.sailSet(C.look().fly);
            if (!C.buy(id, onPlan)) return;
            refit();
            // A new glider, or the first new sail of a used one: straight to the workshop to make it yours
            const fresh = C.WINGS[id] && !C.WINGS[id].used;
            if (!fresh && !sewn) return PAGES.shop();
            close();
            SW.workshop.open(fresh ? 'main' : 'top');
          },
          fly(k) {
            C.flyWith(k);
            refit();
            PAGES.shop();
          },
          sell(k) {
            if (selling !== k) sale = twoTaps(PAGES.shop, shopShown);
            selling = k;
            sale.tap(() => {
              const flown = C.look().fly === k;
              C.sell(k);
              if (flown) refit();
              PAGES.shop();
            });
          }
        },
        buttons: [CLOSE]
      });
    },

    events() {
      show({
        tag: 'EVENTS',
        tab: 'events',
        goal: '',
        title: 'Enter',
        html:
          SW.tourUi.line() +
          C.events()
            .map(e =>
              line(
                e.name,
                e.why || `${e.sub}. Begins tomorrow morning`,
                button(`enter:${e.kind}`, e.price ? money(e.price) : 'ENTER', !!e.why)
              )
            )
            .join(''),
        act: { enter: kind => C.enter(kind) && flyAnew(), tour: () => PAGES.tour() },
        buttons: [CLOSE]
      });
    },

    log() {
      const s = C.look(),
        cell = (what, v) => `<div><dt>${what}</dt><dd>${v}</dd></div>`,
        { inAir } = SW.fullDay;
      show({
        tag: 'LOGBOOK',
        tab: 'log',
        title: `Day ${s.day}`,
        html:
          line('Pilot', SW.pilot.name() || 'No name yet', button('name:1', 'CHANGE')) +
          (SW.careerLink.on()
            ? line(
                'Phone and computer',
                SW.careerLink.linked() ? 'Linked: one career on both' : 'One career on both: LINK A DEVICE in the main menu, under More',
                ''
              )
            : '') +
          `<dl class="stats">${cell('FLIGHTS', s.flights)}${cell('TOTAL AIRTIME', inAir(s.air))}${cell('MONEY', money(s.money))}${cell('ENERGY', s.energy)}` +
          `${cell('XC RECOGN.', s.xc)}${cell('AERO RECOGN.', s.aero)}${cell('TASKS DONE', Object.keys(s.done).length)}${cell('DISCOVERY', s.disc)}</dl>` +
          (s.sponsor ? line('Sponsor', `${s.sponsor}: ${money(s.sponsorPaid)} so far. Pays for flights on its wings`, '') : '') +
          SW.careerRioUi.inTheLog(s) +
          SW.careerMoabUi.inTheLog(s) +
          SW.careerValleUi.inTheLog(s) +
          SW.careerDolomitesUi.inTheLog(s) +
          SW.careerAlpsUi.inTheLog(s) +
          SW.tourUi.line() +
          assistantWords(s) +
          placesWords(s) +
          head('YOUR BEST FLIGHTS') +
          `<dl class="stats">${bests()
            .map(({ name, v, day }) => cell(name.toUpperCase(), v ? v + (day ? ` <small>${day}</small>` : '') : '-'))
            .join('')}</dl>` +
          `<p class="fine">Flights at Lookout Mountain, Henson\u2019s Gap${C.rioTrips() ? ', in Rio' : ''}${C.moabTrips() ? ', at Moab' : ''}${C.valleTrips() ? ', at Valle de Bravo' : ''}${C.dolomitesTrips() ? ', in the Dolomites' : ''} and in the Alps. Altitude is above sea level.</p>`,
        act: { name: () => PAGES.name(PAGES.log), tour: () => PAGES.tour() },
        buttons: SW.vanHome.inside() && !C.event() ? [CLOSE, ['TASKS', PAGES.tasks, true]] : [CLOSE]
      });
    },

    dev() {
      const s = C.look(),
        again = fn => v => {
          fn(v);
          if (C.on()) refit();
          else draw();
          PAGES.dev();
        },
        step = (what, by, words) =>
          `<span class="ccStep">${words}${button(`add:${what} ${-by}`, `-${by}`)}${button(`add:${what} ${by}`, `+${by}`)}</span>`;
      show({
        tag: 'DEV \u00b7 CAREER',
        title: 'Jump to',
        html:
          `<div class="ccGrid">${C.dev.STAGES.map(([key, name]) => button(`jump:${key}`, name)).join('')}</div>` +
          head('CHANGE') +
          `<p class="fine">Now: day ${s.day}, ${s.flights} flights, ${(s.air / 3600).toFixed(1)} hours in the air, ${money(s.money)}, XC ${s.xc}, aero ${s.aero}, ${C.WINGS[s.fly].name} with ${Math.round(s.wings[s.fly].h)} hours, efficiency ${C.efficiency()}</p>` +
          `<div class="ccGrid">${step('money', 100, 'Money')}${step('energy', 10, 'Energy')}${step('flights', 5, 'Flights')}${step('xc', 100, 'XC')}${step('aero', 50, 'Aero')}${step('hours', 10, 'Glider hours')}${step('airtime', 1, 'Hours in the air')}${step('nav', 5, 'Hours with the thermal assistant')}</div>` +
          `<div class="ccGrid">${button('do:taskDone', 'First task done')}${button('do:allGear', 'All gear and gliders')}${button('do:noGear', 'No gear')}${button('do:break', 'Break the glider')}${button('do:tear', 'Tear the sail')}${button('do:total', 'Total the glider')}</div>` +
          (C.on() && C.daily()
            ? head('THE DAY') +
              `<div class="ccGrid">${button('hour:7.3', '7:20 AM')}${button('hour:12.4', '12:25 PM')}${button('hour:17.9', '5:55 PM')}${button('calm:1', 'No wind today')}</div>`
            : '') +
          (C.on() && C.event() ? `<div class="ccGrid">${button('win:1', 'Win the event')}${button('win:4', 'Come 4th')}</div>` : ''),
        act: {
          jump(key) {
            toMenu();
            C.dev.jump(key);
            SW.fullDay.forgetCareer();
            fly();
          },
          add: again(v => {
            const [what, n] = v.split(' ');
            C.dev.add(what, +n);
          }),
          do: again(v => C.dev[v]()),
          // (back in the day: their day begins again)
          hour(h) {
            SW.fullDay.devHour(+h);
            flyAnew();
          },
          calm() {
            SW.fullDay.calmDay();
            flyAnew();
          },
          win(place) {
            C.eventOver(+place, true);
            flyAnew();
          }
        },
        buttons: [CLOSE]
      });
    }
  };

  function pass(hours) {
    if (SW.dayRivals.on()) SW.dayRivals.catchUpSoon(SW.day.hour + hours, () => {}); // (the others fly on meanwhile)
    SW.fullDay.pass(hours);
  }
  function restTill(at) {
    const hours = C.nap(at);
    if (hours) pass(hours);
    close();
  }

  // Off to work: the picture of the job while the hours go by, then what you made
  // gig: the key of a big job, none for work by the hour
  function atWork(hours, gig) {
    const job = gig ? SW.careerCards.gig(gig) : SW.careerCards.job(C.senior() && !C.abroad());
    show({
      tag: 'LOADING',
      title: job.doing,
      html: `${job.svg}<div class="ccBar run"><i style="animation-duration:${WORK_MS}ms"></i></div><p class="fine">${hours} hour${hours > 1 ? 's' : ''} of work</p>`,
      buttons: []
    });
    if (SW.dayRivals.on()) SW.dayRivals.catchUpSoon(SW.day.hour + hours, () => {}); // (as in pass)
    timer = setTimeout(() => {
      const late = () => (C.plan() ? C.plan().late : 0),
        wasLate = late(),
        earned = gig ? C.workGig(gig) : C.work(hours),
        toPlan = wasLate - late();
      SW.fullDay.pass(hours);
      show({
        tag: 'PAYDAY',
        title: `+${money(earned)}`,
        html: `${job.svg}<p class="lede">It is ${SW.day.text(SW.day.hour)}, and you have ${money(C.look().money)} and ${C.look().energy} energy.${toPlan > 0 ? ` ${money(toPlan)} of it went to your payment plan.` : ''}</p>`,
        buttons: [
          ...(SW.vanHome.inside()
            ? [['BACK', close]]
            : [
                ['TO THE SHOP', PAGES.shop, true],
                ['BACK TO THE HILL', close]
              ])
        ]
      });
    }, WORK_MS);
  }

  /* ---------- The home page ---------- */
  const restart = twoTaps(draw, () => menuPg === 'home');
  function draw() {
    const f = C.next();
    const { flights } = C.look();
    const lesson = f.title.match(/lesson \d+ of \d+/i);
    $('careerSub').textContent = `Day ${f.day} · ${lesson ? lesson[0] : f.title.split(',')[0]}`;
    $('btnCareer').title = f.title + (flights ? ' · ' + flights + ' flown' : '');
    $('btnCareer').classList.toggle('continued', C.started());
    $('btnCareerRestart').hidden = !C.started();
    $('btnCareerRestart').textContent = restart.armed() ? 'TAP AGAIN' : 'RESTART CAREER';
  }
  $('btnCareer').addEventListener('click', () => {
    if (state === 'loading') return;
    const perm = enableSensors();
    initAudio();
    tryFullscreen();
    requestWake();
    perm.then(() => SW.careerLinkUi.before(fly)); // (first what a linked device flew)
  });
  $('btnCareerRestart').addEventListener('click', () =>
    restart.tap(() => {
      SW.careerLink.restarting();
      C.restart();
      SW.fullDay.forgetCareer();
      draw();
      SW.careerLink.sync();
    })
  );
  $('btnCareerSkip').addEventListener('click', () => {
    C.skip();
    SW.fullDay.forgetCareer(); // (a day half flown is left behind)
    draw();
  });
  $('btnCareerDev').addEventListener('click', () => PAGES.dev());
  draw();

  return {
    parts: { line, button, head, money }, // (ui/career-alps-ui.js)
    flyAnew,
    bests,
    fly,
    leave,
    judge,
    beaten,
    dayShown,
    cue,
    quiet,
    draw,
    entered,
    skipTo,
    soloPicked,
    tell,
    refit,
    planWords,
    setupLine,
    launchWords,
    hud,
    corner,
    pattern,
    open,
    show,
    letters: () => (pad.on ? letterKeys() : ''),
    close,
    page,
    // For pages in files of their own (ui/tour-ui.js)
    addPages: pages => Object.assign(PAGES, pages),
    kit: { show, line, button, head, money, CLOSE, flyAnew }
  };
})();
// The very first start asks who you are, so that every flight has a pilot's name (not under a test driver, which has nobody to ask)
if (SW.FEAT.flightLog && !SW.pilot.name() && !navigator.webdriver) SW.careerUi.page('name', SW.careerUi.close, true);
