/* The set-up area: where you stand between the flights of a Full day (src/modes/full-day.js), beside your own glider, looking out over the
   cliff. You can walk around there (ui/setup-walk.js), and take your gliders out of the storage boxes (ui/glider-boxes.js). The day goes by while you wait, faster while SPEED UP THE DAY is held; TO THE RAMP takes you to launch, SET-UP on the ramp back here,
   and END THE DAY closes the day and shows it.

   state 'setup' is this place. atSetup (src/app/run-state.js) stays true while the pause menu or the day's results lie over it, and becomes
   false when resetPilot() puts the pilot on the ramp. S.pos and S.q are the parked glider's meanwhile, so its shadow lies under it; the pilot
   is not drawn, because you look out of their eyes.

   How it hangs together:
     enter()       from beginCountdown (ui/scoreboard-ui.js) when a Full day is picked
     step()        once a frame from the frame loop: moves the day's clock, notes a launch, ends the day at dusk, draws the texts
     look()        the camera here (called by updateCamera, render/camera.js)
     refit()       you took another glider, or it was set up somewhere else: it is parked anew, and you stay where you are
     flightDone()  from the results screen (showResult, ui/menus.js): writes the flight down and shows the day so far
     again()       the results screen's first button: after the flight that ended a day it leads to the day's results (showDay)
     fadeTo(), endDay()   for the van (ui/van-home.js): a short fade to black, and the end of the day
     tap(), pad()  the keys and the controller (input/devices.js)
   To change it: the place is `setup` in the world's file (world/worlds/lookout.js), how fast the day goes PACE in sim/day.js, the looks
   "The set-up area" in styles.css, the buttons in index.html (#setup).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: ui/setup-walk.js, ui/setup-stages.js, ui/glider-boxes.js, render/parked-gliders.js, sim/day.js, sim/day-wind.js, modes/full-day.js, app/run-state.js, app/shared.js, input/input-state.js, input/devices.js, sim/launch.js, render/camera.js,
     render/glider-model.js, ui/menus.js, ui/hud.js, ui/weather-report.js, THREE (three.js r128, loaded from index.html).
   Used by: app/main-loop.js, render/camera.js, input/devices.js, ui/menus.js, ui/scoreboard-ui.js, ui/career-ui.js, ui/glider-boxes.js. */
'use strict';
const setupArea = (() => {
  const box = $('setup'),
    cover = $('dayFade'),
    endBtn = $('btnDayEnd'),
    rushBtn = $('btnDayRush'),
    rampBtn = $('btnToRamp'),
    towBtn = $('btnTow'),
    vanBtn = $('btnToVan'),
    backBtn = $('btnSetup');
  const EYE = 1.7, // m: your eyes over the ground
    DOWN = 4 * DEG, // how far down you look at first, where the world's `you.up` does not say
    LOOKS = { yaw: 140 * DEG, up: 45 * DEG, down: 50 * DEG }, // how far one drag turns you each way, and how far up and down you look
    FADE_MS = 260, // must match #dayFade in styles.css
    KEEP_S = 5; // how often the clock is saved while you wait

  /* ---------- The place ---------- */
  const spot = new V3(),
    gaze = new V3();
  // Your glider rests on its base tube and the end of its keel, by the ramp or in front of its storage box (ui/glider-boxes.js).
  function park() {
    SW.parked.rest(gliderBoxes.spot(), rig.scale, S.pos, S.q);
    glider.position.copy(S.pos);
    glider.quaternion.copy(S.q);
  }
  // Another glider, or it stands somewhere else now; you stay where you are
  function refit() {
    park();
    setupWalk.refresh();
  }
  function stand() {
    camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0;
    gliderBoxes.arrive();
    park();
    setupStages.arrive();
    setupWalk.reset();
    SW.vanHome.arrive();
    SW.setSimSpeed(1); // (a flight sped up with 2x to 20x leaves no speed behind up here)
    atSetup = true;
    state = 'setup';
    if (SW.career.compHours()) setupStages.finish(); // (on a competition day your glider stands ready)
  }
  // The camera: your eyes, where you stand, rocking as you walk. The view stays where you leave it.
  function look(dt) {
    setPilotSelfVisible(true);
    body.visible = strap.visible = false; // (you are not on the glider)
    showArms(false);
    if (SW.vanHome.inside()) return SW.vanHome.look(dt); // (in the van: ui/van-home.js)
    setupWalk.update(dt, LOOKS); // walking and turning (ui/setup-walk.js)
    updateLook(dt, LOOKS, 0);
    const { at, sway } = setupWalk,
      yaw = at.heading + camLook.yawS, // clockwise from straight out
      { x, z, up = -DOWN } = E.world.setup.you,
      // (looking up at the sky from where you arrive goes over to looking at what stands around you in your first steps)
      pitch = camLook.pitS + lerp(up, -DOWN, U.smooth(0.5, 5, Math.hypot(at.x - x, at.z - z)));
    // (a step shifts your eyes to the side of where you face, not where you stand)
    spot.set(at.x + Math.cos(yaw) * sway.side, E.groundAt(at.x, at.z) + EYE + sway.up, at.z + Math.sin(yaw) * sway.side);
    gaze.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    camera.up.copy(AY);
    camera.position.copy(spot);
    camera.lookAt(gaze.add(spot));
    camera.rotateZ(-sway.roll);
    easeFov(widened(62), dt, true);
  }

  /* ---------- Between here and the ramp ---------- */
  let fading = false;
  // A short fade to black; `there` runs in the dark. Nothing happens when something else (the pause menu) came in between.
  function fadeTo(there) {
    if (fading) return;
    const from = state;
    fading = true;
    cover.classList.add('on');
    setTimeout(() => {
      fading = false;
      cover.classList.remove('on');
      if (state === from) there();
    }, FADE_MS);
  }
  // Nobody flies a glider that lies in its bag: the ramp button says so for a few seconds (SW_FEATURES.setupFirst; without it the glider is
  // simply stood up as you leave)
  const TELL_MS = 3000;
  let toldUntil = 0;
  function notSetUp() {
    if (!SW.FEAT.setupFirst) return (setupStages.finish(), false);
    const mine = gliderBoxes.present().find(g => g.yours);
    if (!mine || !setupStages.bagged(mine.id)) return false;
    toldUntil = performance.now() + TELL_MS;
    beep(220, 0.15, 0.12);
    draw();
    return true;
  }
  // anyway: you have read that the wind is bad there, and go all the same
  const toRamp = anyway => {
    if (SW.vanHome.inside()) return SW.vanHome.leave();
    if (SW.careerUi.open()) return;
    if (SW.career.stop()) return SW.careerUi.page('hours'); // (career mode: not now, not in this air or not with this gear: why, and when)
    if (!anyway && SW.career.warned()) return SW.careerUi.page('hours'); // (...or the air there is bad)
    const towDay = SW.fullDay.towDay(); // (the tow needs no setting up: your glider goes on the cart ready)
    if (!towDay && notSetUp()) return;
    fadeTo(() => {
      if (towDay) setupStages.finish();
      SW.dayWind.stepUp(wind.level); // (how close to the edge you stand goes by the wind of the hour)
      resetPilot();
      state = 'ready';
      // a north or south day of Daily flying: down in the landing field, on the cart behind the tug (sim/aerotow.js)
      if (SW.fullDay.towDay()) SW.aerotow.start();
      else {
        SW.career.takeOff(null);
        SW.controlsCard.due(); // (a rated pilot's first launch: how to steer)
      }
    });
  };
  // Career mode: up behind the tug with tow i of SW.career.TOWS, paid as the cart is set up
  const tow = i => {
    if (SW.careerUi.open() || SW.career.stop(i)) return;
    fadeTo(() => {
      setupStages.finish(); // (no setting up for a tow)
      resetPilot();
      state = 'ready';
      if (SW.aerotow.start(SW.career.TOWS[i])) SW.career.takeOff(i);
    });
  };
  // Is it something that the card at the ramp button can put right (the glider, no parachute)? i: the tow asked about, null for the ramp
  const fixable = i => ['wing', 'grounded'].includes((SW.career.blocked(i) || {}).kind);
  // AEROTOW: career mode picks how high first (ui/career-ui.js), after its launch hours
  const toTow = () => {
    if (SW.careerUi.open() || SW.vanHome.inside() || !SW.career.towOpen()) return;
    if (SW.career.timeShut() || fixable(0) || (SW.fullDay.towDay() && SW.career.stop())) return SW.careerUi.page('hours');
    SW.careerUi.page('tow');
  };
  // TO THE RAMP, which on a north or south day of a career is the tug too
  const ramp = () => (SW.fullDay.towDay() && SW.career.towOpen() ? toTow() : toRamp(false));
  const toSetup = () => fadeTo(stand);
  // Start the day or go on with it. `flying`: a DEV start puts the glider in the air itself (dev/dev-tools.js), so only the clock starts.
  function enter(flying) {
    dayToSee = false;
    SW.fullDay.begin();
    SW.careerUi.entered();
    if (flying) return;
    stand();
    SW.vanHome.wake();
    SW.weatherReport.due();
  }

  /* ---------- The clock ---------- */
  const held = new Set(); // what holds SPEED UP THE DAY: 'finger', 'key', 'pad'
  const hold = (by, on) => (on ? held.add(by) : held.delete(by));
  let aloft = false, // in the air a frame ago
    sinceKept = 0;
  function step(dt, reps) {
    if (SW.day.on && state !== 'paused' && !SW.careerUi.open() && !SW.golden.active) {
      // (Golden Hour sets the hour itself: src/golden/sky.js)
      const waiting = state === 'setup' || state === 'ready',
        up = ['launch', 'flying', 'finished'].includes(state);
      if (up && !aloft) SW.fullDay.launch();
      aloft = up;
      if (up) SW.day.tick(dt * reps, SW.day.PACE.air);
      if (waiting) {
        // (it stands still in the van: only what you do there takes time)
        if (!SW.vanHome.inside()) SW.day.tick(dt, state !== 'setup' ? SW.day.PACE.wait : held.size ? SW.day.PACE.rush : SW.day.PACE.setup);
        sinceKept += dt;
        if (sinceKept > KEEP_S) {
          sinceKept = 0;
          SW.fullDay.keepHour();
        }
        if (SW.day.hour >= SW.fullDay.lastLaunch()) endDay(); // (dusk, or 10 o'clock on a school day that is done)
      }
    }
    gliderBoxes.frame(dt);
    setupStages.frame(dt);
    SW.setupShop.frame();
    SW.setupPilots.frame(dt);
    SW.vanHome.frame(dt);
    draw();
  }

  /* ---------- The day's results ---------- */
  const { inAir } = SW.fullDay,
    flightsWord = n => `${n} flight${n === 1 ? '' : 's'}`,
    high = top => (top ? fAlt(top) : '-'); // (as the HUD and the analysis give heights: above sea level)
  const FLIGHT_COL = ['#ff4fd8', '#ffd400', '#33ccff', '#7dff3a', '#ff9e3d', '#b48bff', '#ff6f6f', '#22e0c8', '#d4ff5c', '#5fa8ff', '#e0c090', '#f2f2f2', '#c06bff']; // prettier-ignore
  const colour = i => FLIGHT_COL[i % FLIGHT_COL.length]; // a flight's color, in the day's table and in its analysis
  const rowHtml = (cells, cls = '') => `<tr class="${cls}">${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
  const layBtn = i =>
    SW.fullDay.track(i) ? `<button class="lay" data-flight="${i}" aria-label="Analysis of flight ${i + 1}">ANALYSIS</button>` : '';
  // Your flights of the day, each with a button for its analysis (where its track was kept), and what they add up to.
  function flightsHtml(title, d) {
    if (!d.flights.length) return '';
    if (SW.fullDay.weekend()) return weekendFlights(title, d);
    const comp = SW.fullDay.comp(), // (its days are not about a flight's points)
      cells = (air, top, how, pts) => [air, top, escHtml(how), ...(comp ? [] : [fmtN(pts)])];
    return (
      `<h3>${escHtml(title)}</h3><table class="dayFlights"><tbody>` +
      d.flights
        .map((f, i) =>
          rowHtml([
            `<i style="background:${colour(i)}"></i>${i + 1}`,
            SW.day.text(f.at),
            ...cells(inAir(f.air), high(f.top), f.how, f.pts),
            layBtn(i)
          ])
        )
        .join('') +
      rowHtml(['', 'All', ...cells(inAir(d.air), high(d.top), '', d.pts), ''], 'you') +
      '</tbody></table>'
    );
  }
  /* The same on a Wingman Weekend: what each flight scored for the flying and for the landing. The one that counts is marked. */
  function weekendFlights(title, d) {
    const best = d.flights.indexOf(d.bestFlight);
    return (
      `<h3>${escHtml(title)} \u00b7 THE BEST ONE COUNTS</h3><table class="dayFlights"><tbody>` +
      d.flights
        .map((f, i) =>
          rowHtml(
            [
              `<i style="background:${colour(i)}"></i>${i + 1}`,
              SW.day.text(f.at),
              wonWords(f),
              escHtml(f.how),
              `<b>${f.pts}</b>`,
              layBtn(i)
            ],
            i === best ? 'you' : ''
          )
        )
        .join('') +
      '</tbody></table>'
    );
  }
  const wonWords = f => `${escHtml(f.what)}: ${f.fly}, ${escHtml(f.where.toLowerCase())}: ${f.land}`; // "42 min: 42, 2nd ring: 30"
  // The weekend's pilots on one day: rows of SW.fullDay.rows(), best first.
  const dayHtml = (title, rows) =>
    `<h3>${escHtml(title)}</h3><table><tbody>` +
    rows
      .map((r, i) =>
        rowHtml(
          [i + 1, r.name + (r.up ? ' (flying)' : ''), r.what ? wonWords(r) : r.up ? '' : 'no flight', `<b>${r.pts}</b>`],
          r.you ? 'you' : ''
        )
      )
      .join('') +
    '</tbody></table>';
  // ...and over the days so far: the points of each day, and their sum.
  const totalsHtml = (title, all) =>
    `<h3>${escHtml(title)}</h3><table><tbody>` +
    all.map((r, i) => rowHtml([i + 1, r.name, r.days.join(' + '), `<b>${r.pts}</b>`], r.you ? 'you' : '')).join('') +
    '</tbody></table>';
  // The comp's pilots: rows of { name, you, air, top, pts }, best first. up: still in the air.
  const pilotsHtml = (title, rows) =>
    `<h3>${escHtml(title)}</h3><table><tbody>` +
    rows
      .map((r, i) => rowHtml([i + 1, r.name + (r.up ? ' (flying)' : ''), inAir(r.air), high(r.top), `${fmtN(r.pts)}`], r.you ? 'you' : ''))
      .join('') +
    '</tbody></table>';
  function fillTable(html) {
    const el = $('resTable');
    el.innerHTML = html;
    el.hidden = !html;
    el.querySelectorAll('[data-flight]').forEach(b =>
      b.addEventListener('click', () => {
        const track = SW.fullDay.track(+b.dataset.flight);
        SW.analysis.openSaved(track, 'result', `FLIGHT ${+b.dataset.flight + 1}`);
      })
    );
  }
  // All the day's flights in one analysis.
  $('btnDayAnalysis').addEventListener('click', () =>
    SW.analysis.openDay(
      SW.fullDay
        .info()
        .flights.map((f, i) => ({ ...f, name: `${i + 1} \u00b7 ${SW.day.text(f.at)}`, col: colour(i), track: SW.fullDay.track(i) }))
        .filter(f => f.track),
      'result'
    )
  );
  const WHY = {
    frame: 'The control frame is broken, and that ends the day.',
    totaled: 'The glider is destroyed, and that ends the day.',
    out: 'The glider is destroyed, and that ends your weekend.',
    tree: 'You hit a tree, and that ends the day.',
    hurt: 'You are hurt, and that ends the day.',
    repair: `The broken tube takes ${SW.fullDay.REPAIR_H} hours to mend, and it is dark before that.`,
    school: 'You did what this school day was for.',
    window: 'The competition’s flying window is shut for today.',
    bullseye: 'A bullseye on your feet: this morning is done, and you move on.'
  };
  const why = d => WHY[d.out ? 'out' : d.why] || '';
  // What the weather did to a whole day (src/sim/day-weather.js)
  const SKY = {
    back: ' The wind blew over the back from midday on.',
    develops: ' The clouds over-developed and shut out the sun.',
    north: ' The wind was from the north all day: no launching the mountain, an aerotow day.',
    south: ' The wind was from the south all day: no launching the mountain, an aerotow day.'
  };
  const HOW = ['', 'BROKE A TUBE', 'BROKE THE FRAME', 'GLIDER DESTROYED']; // by crash tier
  const DAY_OF = d => `DAY ${d.no} OF ${SW.fullDay.days()}`;
  let dayToSee = false; // the flight on the results screen ended the day: its first button leads to the day's results
  /* A flight is over (the results screen is being filled): write it down and show the day so far. how: LANDED, CRASHED... Returns { tag, note }, the line
     on top of the results and a sentence on what comes next, or null when this is no Full day. */
  function flightDone(pts, how) {
    dayToSee = false;
    if (!SW.day.on) return null;
    aloft = false;
    const crashed = state === 'crashed',
      tier = crashed ? S.crashTier || 0 : 0,
      tree = crashed && !!S.hitTree,
      comp = SW.fullDay.comp(),
      won = SW.wingman.on() ? SW.wingman.yours() : null,
      track = S.airT > 0 ? SW.analysis.pack() : null;
    SW.fullDay.recordFlight({
      pts,
      air: S.airT > 0 ? FF.air : 0,
      how:
        (won && state === 'ended' && 'NOT LANDED') ||
        (tree && 'HIT A TREE') ||
        HOW[tier] ||
        (S.injured ? 'INJURED' : /^launch/.test(crashCause) ? 'BLOWN LAUNCH' : how),
      safe: state === 'landed' && !S.injured,
      tricks: SW.careerTasks.sum(state, null).tricks,
      top: track ? FLOG.pts.reduce((top, p) => Math.max(top, p.y), 0) : 0,
      tier,
      hurt: S.injured,
      tree,
      track,
      won
    });
    const d = SW.fullDay.info();
    const everyone = at =>
      !comp || d.over
        ? ''
        : won
          ? dayHtml(`${DAY_OF(d)} \u00b7 BEST FLIGHTS SO FAR`, SW.fullDay.rows())
          : pilotsHtml(`${DAY_OF(d)} \u00b7 EVERYONE AT ${SW.day.text(at)}`, SW.fullDay.rows());
    const show = () => fillTable(flightsHtml(d.over ? 'YOUR DAY' : 'YOUR DAY SO FAR', d) + everyone(SW.day.hour));
    show();
    if (won) $('resTitle').dataset.day = `${won.pts} of 100 points`;
    else if (comp) {
      const f = d.flights[d.flights.length - 1];
      $('resTitle').dataset.day = `${inAir(f.air)} in the air`;
    }
    dayToSee = d.over;
    if (comp)
      SW.fullDay.flyOthers(() => won && !d.over && show()); // (the weekend: those who went after you are down now)
    else if (SW.fullDay.crew()) SW.fullDay.flyOthers(SW.careerUi.beaten); // (career mode: those still up when you landed come down)
    $('btnAgain').textContent = d.over ? 'SEE YOUR DAY' : 'BACK ON TOP';
    return d.over
      ? {
          tag: won
            ? `${DAY_OF(d)} OVER \u00b7 BEST FLIGHT ${d.bestFlight.pts}`
            : `DAY OVER \u00b7 ${inAir(d.air).toUpperCase()} IN THE AIR`,
          note: why(d)
        }
      : {
          tag: `FLIGHT ${d.flights.length} \u00b7 BACK ON TOP AT ${SW.day.text(d.hour)}`,
          note:
            (tier === 1 ? `Mending the tube takes ${SW.fullDay.REPAIR_H} hours. ` : '') +
            (won && d.bestFlight.pts > won.pts ? `Your best today is still ${d.bestFlight.pts}.` : '')
        };
  }
  // The results screen's first button. True: it led to the day's results.
  function again() {
    if (!dayToSee) return false;
    dayToSee = false;
    showDay();
    waitForOthers();
    return true;
  }
  // The comp: the others fly the rest of a day that is over for you, with their clock on the button, and then its results show.
  function waitForOthers() {
    if (!SW.fullDay.waiting()) return;
    if (SW.fullDay.toBegin()) return void backToResults(); // (the next of the days they fly without you)
    SW.fullDay.flyOthers(othersDown, hour => ($('btnAgain').textContent = `THEIR DAY: ${SW.day.text(Math.min(hour, SW.day.DUSK))}`));
  }
  function othersDown() {
    showDay();
    waitForOthers();
  }
  /* From the menu, to a day of the comp that was left while the others were still flying it (beginCountdown, ui/scoreboard-ui.js). True when there is one. */
  function backToResults() {
    if (!SW.fullDay.waiting()) return false;
    dayToSee = false; // (this is that day)
    resetRun();
    SW.fullDay.resumeOthers();
    menu.hidden = true;
    state = 'ended';
    stillMenu.wake();
    showDay();
    waitForOthers();
    return true;
  }
  // The day is over while you stand on top: at dusk, or by END THE DAY.
  function endDay() {
    SW.fullDay.end();
    state = 'ended';
    held.clear();
    showDay();
    waitForOthers();
    draw();
  }
  // The results screen with a whole day on it instead of one flight: the time in the air, every flight, and the analysis of them all.
  function showDay() {
    const d = SW.fullDay.info(),
      comp = SW.fullDay.comp(),
      week = SW.fullDay.weekend(),
      n = d.flights.length,
      wind = d.mph ? `${spdF(d.mph * MPH)} ${spdU()} of wind in the afternoon` : 'a calm day';
    hud.hidden = true;
    result.hidden = false;
    flightParts(false);
    $('btnDayAnalysis').hidden = !d.flights.some((f, i) => SW.fullDay.track(i));
    $('resTitle').textContent = !n ? 'No flights today' : week ? `${d.bestFlight.pts} of 100 points` : `${inAir(d.air)} in the air`;
    let sub = n
      ? `${flightsWord(n)}${week ? '' : `, highest ${high(d.top)}`}${comp ? '' : `, ${fmtN(d.pts)} points`}, ${wind}.`
      : `It was ${d.mph ? 'a day with ' : ''}${wind}.`;
    sub += SKY[SW.dayWeather.happened(SW.fullDay.weather(), d.hour)] || '';
    if (why(d)) sub += ` ${why(d)}`;
    $('btnAgain').disabled = SW.fullDay.waiting();
    if (SW.fullDay.waiting()) {
      $('resTag').textContent = d.out
        ? `YOUR WEEKEND IS OVER \u00b7 THE OTHERS FLY ${DAY_OF(d)}`
        : `${DAY_OF(d)} OVER \u00b7 THE OTHERS ARE STILL FLYING`;
      fillTable(flightsHtml('YOUR DAY', d));
      $('btnAgain').textContent = 'ONE MOMENT';
    } else if (week) sub += showWeekend(d);
    else if (comp) {
      const all = SW.fullDay.standings(),
        place = ordinal(all.findIndex(r => r.you) + 1),
        most = what => all.reduce((a, b) => (b[what] > a[what] ? b : a)),
        who = r => (r.you ? 'you' : r.name);
      $('resTag').textContent = d.compOver
        ? place === '1st'
          ? 'COMPETITION WINNER'
          : `COMPETITION OVER \u00b7 ${place}`
        : `${DAY_OF(d)} OVER \u00b7 ${place} OVERALL`;
      if (d.compOver)
        sub += ` Most time in the air in five days: ${who(most('air'))}, ${inAir(most('air').air)}. Highest: ${who(most('top'))}, ${high(most('top').top)}.`;
      fillTable(
        pilotsHtml(`${DAY_OF(d)} \u00b7 TIME IN THE AIR, HIGHEST, POINTS`, SW.fullDay.dayRows()) +
          (d.done > 1 ? pilotsHtml(d.compOver ? 'FINAL STANDINGS' : `TOTAL AFTER ${DAY_OF(d)}`, all) : '') +
          flightsHtml('YOUR DAY', d)
      );
      $('btnAgain').textContent = d.compOver ? 'NEW COMP' : `FLY DAY ${d.done + 1}`;
    } else {
      $('resTag').textContent = `DAY OVER${d.bestAir ? ' \u00b7 MOST TIME IN THE AIR' : ''}${d.best ? ' \u00b7 BEST DAY' : ''}`;
      if (n && d.mostAir > d.air) sub += ` Your longest day: ${inAir(d.mostAir)}.`;
      if (n && d.bestPts > d.pts) sub += ` Your best: ${fmtN(d.bestPts)} points.`;
      fillTable(flightsHtml('YOUR DAY', d));
      $('btnAgain').textContent = 'NEW DAY';
    }
    $('resSub').textContent = sub;
    refreshMenu();
    SW.careerUi.dayShown();
    $('btnAgain').focus();
    // The evening's report, over the results (after dayShown: career mode has moved on to the day it is about)
    $('btnDayWeather').hidden = !SW.weatherReport.openTomorrow();
  }

  /* The end of a day of the Wingman Weekend: everyone's best flight, the points so far, and after the last day the trophies. Returns more words for
     the sentence under the title. */
  function showWeekend(d) {
    const all = SW.fullDay.standings(),
      at = all.findIndex(r => r.you),
      place = ordinal(at + 1),
      course = SW.fullDay.dayTask(),
      won = d.compOver && at < 3 && all[at].pts > 0;
    $('resTag').textContent = !d.compOver
      ? `${DAY_OF(d)} OVER \u00b7 ${place} OVERALL`
      : at === 0
        ? 'WINGMAN WEEKEND WINNER'
        : `WINGMAN WEEKEND OVER \u00b7 ${place}`;
    fillTable(
      (d.done > 1 ? totalsHtml(d.compOver ? 'FINAL STANDINGS, OF 300' : `TOTAL AFTER ${DAY_OF(d)}`, all) : '') +
        dayHtml(`${DAY_OF(d)} \u00b7 EVERYONE'S BEST FLIGHT${course ? ` \u00b7 ${course.name.toUpperCase()}` : ''}`, SW.fullDay.dayRows()) +
        flightsHtml(d.out ? 'YOUR LAST DAY' : 'YOUR DAY', d)
    );
    $('btnAgain').textContent = d.compOver ? 'NEW WEEKEND' : `FLY DAY ${d.done + 1}`;
    if (!d.compOver) return '';
    $('resTitle').textContent = `${all[at].pts} of 300 points`;
    $('resTrophies').innerHTML = SW.trophies.podium(all.slice(0, 3));
    $('resTrophies').hidden = false;
    return (won ? ` You take home the ${SW.trophies.NAMES[at]}.` : '') + (d.bestWeekend ? ' Your best weekend so far.' : '');
  }

  /* ---------- Texts and buttons ---------- */
  const partOfDay = h => (h < 9 ? 'Early morning' : h < 12 ? 'Morning' : h < 14 ? 'Midday' : h < 17 ? 'Afternoon' : 'Evening');
  // The steady wind at launch in a few words: "3 mph from behind, risky", "8 mph up the hill, gusty".
  const RISK = { fine: '', risky: ', risky', no: ", don't launch" }; // (src/sim/tail-launch.js: for the glider you fly)
  const air = {};
  function airWords() {
    const { speed, from } = SW.dayWind.atLaunch(air),
      off = Math.abs(from);
    if (speed < 0.4) return 'calm';
    const way =
      off > 90 ? 'from behind' + RISK[SW.tailLaunch.grade(speed)] : off < 40 ? 'up the hill' : `from the ${from > 0 ? 'right' : 'left'}`;
    const strong =
      off > 90 ? '' : !SW.dayWind.launchable() ? ", too much across, don't launch" : speed > 9 ? ", too strong, don't launch" : '';
    return `${spdF(speed)} ${spdU()} ${way}${strong}${off < 90 && SW.day.now.gusts > 0.85 ? ', gusty' : ''}`;
  }
  // ...the fog in the valley (src/render/valley-fog.js: at its thickest it hides the landing field until FOG_LIFTS by wind pick, None .. Very strong)...
  const FOG_LIFTS = [9.6, 9.4, 9.2, 8.7, 8.2];
  function fogWords() {
    const h = SW.day.hour,
      { foggy } = SW.day,
      lifts = FOG_LIFTS[SW.wind.level] - (1 - foggy);
    if (!foggy || h > Math.min(lifts + 1, 10.25)) return '';
    return h > lifts
      ? ', fog lifting'
      : foggy > 0.75
        ? ', the valley full of fog'
        : foggy > 0.45
          ? ', fog in the valley'
          : ', a little fog in the valley';
  }
  // ...and what lifts: the thermals of the hour or the glass-off (src/sim/day-lift.js), or nothing to say.
  function liftWords() {
    const h = SW.day.hour,
      { strength, glass, grown, grey } = SW.day.now;
    if (grey > 0.6) return ', the clouds have shut out the sun: no lift';
    if (grown > 0.25) return ', the clouds are getting too big';
    if (glass > 0.3) return ', smooth lift along the ridge';
    if (strength < 0.1) return '';
    return h < 12.5 ? ', first thermals' : h < 13.5 ? ', thermals building' : strength > 0.8 ? ', strong thermals' : ', thermals fading';
  }
  // ...a north or south day, when the mountain is shut and the tug flies (src/sim/day-weather.js)...
  const towWords = () => (SW.fullDay.towDay() ? ` \u00b7 ${SW.fullDay.weather().kind} wind, an aerotow day` : '');
  // ...and in the morning, what the weather report has for 2 PM (src/modes/forecast.js: it can be wrong).
  function laterWords() {
    if (SW.day.hour >= 12) return '';
    const { mph } = SW.fullDay.forecast().find(h => h.hour === 14);
    return mph < SW.forecast.CALM ? ' \u00b7 calm by 2 PM' : ` \u00b7 ${spdF(mph * MPH)} ${spdU()} by 2 PM`;
  }
  // ...and what you have flown so far. On the weekend also your best flight, and the course of the day on the Sport 3.
  const todayWords = (d, n) =>
    !SW.wingman.on()
      ? n
        ? ` \u00b7 ${flightsWord(n)}, ${inAir(d.air)}`
        : ''
      : `${SW.wingman.task() ? ` \u00b7 task: ${SW.fullDay.course().sub}` : ''}${n ? ` \u00b7 ${flightsWord(n)}, best ${d.bestFlight.pts}` : ''}`;
  // Career mode's line under the time, mostly empty: the day of a comp, the weekend's task, being tired, and (with the card gone into the van) why
  // you may not go to the ramp.
  function leanWords(comp, d, n, why) {
    const tired = SW.career.look().energy < SW.tired.FROM ? 'Tired' : '',
      hours = SW.career.compHours(),
      task = SW.wingman.on() ? todayWords(d, n) : hours ? ` \u00b7 launch by ${SW.day.text(hours.to)}` : '';
    return [comp + task, tired, why || '']
      .map(s => s.replace(/^ \u00b7 /, ''))
      .filter(Boolean)
      .join(' \u00b7 ');
  }
  // What to press, for the way you play: [SPEED UP, TO THE RAMP, END THE DAY]
  const hints = () => (pad.on ? ['HOLD X', gliderBoxes.offers() ? 'Y' : 'A', 'B'] : coarseUI() ? ['HOLD', '', ''] : ['HOLD F', 'SPACE', 'E']);
  const write = (el, text) => {
    if (el.textContent !== text) el.textContent = text;
  };
  const endArm = twoTaps(draw, () => state === 'setup');
  function draw() {
    const here = state === 'setup';
    box.hidden = !here || SW.vanHome.inside();
    backBtn.hidden = !(SW.day.on && state === 'ready');
    document.body.classList.toggle('atSetup', atSetup);
    if (box.hidden) return;
    const home = SW.vanHome.on(), // (career mode: the report, the rest and the end of the day are in the van)
      // career mode has no box at the top: the time, and what stands around you says the rest (ui/setup-tags.js)
      lean = SW.career.on();
    box.classList.toggle('lean', lean);
    $('btnWeather').hidden = endBtn.hidden = home;
    // (career mode: the ramp and the van are tags in the scene, ui/setup-tags.js)
    rampBtn.hidden = lean;
    vanBtn.hidden = !home || lean;
    write(vanBtn.lastElementChild, pad.on ? 'B' : coarseUI() ? '' : 'V');
    const h = SW.day.hour,
      d = SW.fullDay.info(),
      n = d.flights.length,
      [rush, rampHint, end] = hints();
    const comp = SW.fullDay.comp() ? ` \u00b7 day ${d.no} of ${SW.fullDay.days()}` : '';
    write($('setupTime'), `${SW.day.text(h)}${lean ? '' : comp}`);
    $('setupSun').style.left = `${((h - SW.day.DAWN) / (SW.day.DUSK - SW.day.DAWN)) * 100}%`;
    write(rushBtn.lastElementChild, rush);
    write(rampBtn.lastElementChild, rampHint);
    const why = SW.careerUi.setupLine(), // (career mode: its own line and buttons)
      shut = SW.career.timeShut(),
      no = why ? SW.career.blocked() : SW.career.warned(); // (the ramp then says why, and a press when you can)
    write(
      $('setupLine'),
      lean
        ? leanWords(comp, d, n, home && why)
        : `${partOfDay(h)} \u00b7 ${tempWords(SW.day.now.temp)}, ${airWords()}${fogWords()}${liftWords()}${towWords()}${laterWords()}${todayWords(d, n)}`
    );
    const towDay = SW.fullDay.towDay(),
      towing = SW.career.towOpen();
    towBtn.hidden = !towing || towDay;
    towBtn.disabled = !shut && !!SW.career.stop(0) && !fixable(0);
    write(towBtn.lastElementChild, pad.on ? 'RB' : coarseUI() ? `from $${SW.career.TOWS[0].price}` : 'L');
    rampBtn.classList.toggle('shut', !!no);
    const words =
      performance.now() < toldUntil
        ? 'Set up your glider first'
        : no
          ? SW.careerUi.launchWords(no, SW.career.opensAt())
          : towDay
            ? `Aerotow from the field${SW.fullDay.towPrice() ? ` \u00b7 from $${SW.fullDay.towPrice()}` : ''}`
            : 'To the ramp';
    write(
      rampBtn.firstElementChild,
      words.replace(/^[^\u00b7]*/, head => head.toUpperCase())
    ); // (the price stays small)
    SW.setupTags.frame(lean, airWords, laterWords, { words, shut: !!no });
    write(endBtn.firstElementChild, endArm.armed() ? 'TAP AGAIN' : 'END THE DAY');
    write(endBtn.lastElementChild, end);
    rushBtn.classList.toggle('on', held.size > 0);
  }
  const askEnd = () => !SW.vanHome.on() && !SW.careerUi.open() && endArm.tap(endDay);
  rampBtn.addEventListener('click', ramp);
  towBtn.addEventListener('click', toTow);
  backBtn.addEventListener('click', toSetup);
  vanBtn.addEventListener('click', () => SW.vanHome.enter());
  endBtn.addEventListener('click', askEnd);
  // Held with a finger or the mouse, also when it slides off the button. A long press must not open the browser's own menu.
  rushBtn.addEventListener('pointerdown', e => {
    e.preventDefault();
    hold('finger', true);
  });
  for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, () => hold('finger', false));
  rushBtn.addEventListener('contextmenu', e => e.preventDefault());
  // Keys: hold F, Space to the ramp, E (twice) ends the day, G for the storage box or glider in front of you; B on the ramp goes back.
  window.addEventListener('keydown', e => {
    if (e.repeat || typing(e)) return;
    if (state === 'setup' && SW.vanHome.inside()) return;
    if (state === 'setup' && e.code === 'KeyV') SW.vanHome.enter();
    else if (state === 'setup' && e.code === 'KeyF') hold('key', true);
    else if (state === 'setup' && e.code === 'KeyE') SW.setupShop.close() || askEnd();
    else if (state === 'setup' && e.code === 'KeyL') toTow();
    else if (state === 'setup' && e.code === 'KeyG') gliderBoxes.press();
    else if (state === 'ready' && SW.day.on && e.code === 'KeyB') toSetup();
  });
  window.addEventListener('keyup', e => {
    if (e.code === 'KeyF') hold('key', false);
  });
  for (const t of ['blur', 'pagehide']) window.addEventListener(t, () => held.clear());
  document.addEventListener('visibilitychange', () => held.clear());
  // The controller here: A for what you look at (the button at the bottom, a tag in the middle of the picture), else to the ramp; Y to the ramp in any case; hold X; B (twice) ends the day (with the van: B goes into it).
  // pressed: the buttons pressed this frame, down(i): is button i down?
  function padHere(pressed, down) {
    hold('pad', down(2));
    if (pressed[0]) gliderBoxes.take() || SW.setupTags.press() || ramp();
    if (pressed[5]) toTow();
    // (where you live in the van, B goes in: the day is ended in there)
    if (pressed[1]) SW.setupShop.close() || (SW.vanHome.on() ? SW.vanHome.enter() : askEnd());
    if (pressed[3]) ramp();
  }
  return {
    enter,
    fadeTo,
    endDay,
    stand,
    park,
    refit,
    step,
    look,
    flightDone,
    again,
    backToResults,
    toRamp: ramp,
    anyway: () => toRamp(true),
    tow,
    toSetup,
    pad: padHere
  };
})();
