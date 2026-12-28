/* Career mode on the screen (the rules: src/modes/career.js): the CAREER button on the home page, setting the game up for the next flight, and
   what the results say after it.
     fly()      CAREER, and the results screen's button: the next flight's site, glider and wind, then the countdown
     judge()    from showResult (ui/menus.js), before the Full day writes the flight down: returns a function that puts the words on the results
     leave()    back to your own site, glider and mode (toMenu, ui/scoreboard-ui.js)
     cue()      the line over TAP TO RUN (sim/launch.js)
   Uses: modes/career.js, modes/lessons.js, modes/full-day.js, app/run-state.js, app/shared.js, config/gliders.js, ui/menus.js, ui/scoreboard-ui.js, ui/setup-area.js.
   Used by: ui/menus.js, ui/scoreboard-ui.js, ui/setup-area.js, sim/launch.js. */
'use strict';
SW.careerUi = (() => {
  let back = null; // the site, mode and glider you had before

  let passedLesson = null; // the lesson of the tutorial that the last flight passed
  SW.lessons.onPass = n => (passedLesson = n);

  // The game's picks for the flight that is set up
  function apply(f) {
    if (f.real) SW.lessons.set(f.lesson);
    else SW.lessons.leave();
    passedLesson = null;
    mode = 'free';
    if (worldKey !== f.site) switchWorld(f.site);
    applyGlider(f.glider);
    drawModes();
    refreshMenu();
    if (E.world && !SW.menuWorld) E.setMode(mode); // (a world that still has to be built gets it then)
  }
  function fly() {
    if (state === 'loading') return;
    if (!SW.career.on()) back = { world: worldKey, mode, glider: GL.key };
    const f = SW.career.begin();
    if (!f) return toMenu(); // (nothing left to fly)
    apply(f);
    ensureWorld(beginCountdown, toMenu); // (BACK on the loading screen)
  }
  function leave() {
    if (!SW.career.on() && !back) return;
    SW.career.leave();
    if (back) {
      if (worldKey !== back.world) switchWorld(back.world);
      mode = back.mode;
      applyGlider(back.glider);
      back = null;
      drawModes();
      refreshMenu();
    }
    draw();
  }
  function judge() {
    const f = SW.career.on() && SW.career.current();
    if (!f) return () => {};
    // A morning's flight counts at once; a lesson after the tutorial has had its say (ui/menus.js showResult)
    const early = f.lesson === undefined ? SW.career.judge(state, S.landKind) : null;
    return () => {
      const word = early || SW.career.judge(state, S.landKind, passedLesson === f.lesson);
      passedLesson = null;
      if (!word) return;
      if (word.button) {
        if (!f.real) $('resTag').textContent = word.passed ? 'LESSON PASSED' : 'NOT YET';
        $('btnAgain').textContent = word.button;
      }
      $('resSub').textContent = `${$('resSub').textContent.replace(' Those are all the lessons so far.', '')} ${word.note}`;
      $('btnHowRes').hidden = true;
    };
  }
  // The results of a whole morning: the button flies on instead of starting a new day of your own
  function dayShown() {
    if (!SW.career.on()) return;
    const f = SW.career.next();
    $('btnAgain').textContent = !f ? 'DONE' : f.site === 'hills' ? 'BACK TO THE TRAINING HILL' : 'ANOTHER MORNING';
    $('resTag').textContent = !f ? 'CAREER SO FAR: DONE' : 'SCHOOL IS OVER FOR TODAY';
  }
  const cue = () => {
    const f = SW.career.current();
    return f ? `${f.title.toUpperCase()}<br>${f.real ? '' : `${f.task}<br>`}` : ''; // (the tutorial shows its own sentence)
  };

  /* ---------- The home page ---------- */
  const restart = twoTaps(draw, () => menuPg === 'home');
  function draw() {
    $('careerRow').hidden = !SW.FEAT.career;
    if (!SW.FEAT.career) return;
    const f = SW.career.next();
    $('careerSub').textContent = f ? `Day ${f.day} · ${f.title}` : 'Done so far. More is coming.';
    $('btnCareer').disabled = !f;
    $('btnCareerRestart').hidden = !SW.career.started();
    $('btnCareerRestart').textContent = restart.armed() ? 'TAP AGAIN' : 'RESTART';
    $('btnCareerSkip').hidden = !f;
  }
  $('btnCareer').addEventListener('click', () => {
    if (state === 'loading') return;
    const perm = enableSensors();
    initAudio();
    tryFullscreen();
    requestWake();
    perm.then(fly);
  });
  $('btnCareerRestart').addEventListener('click', () =>
    restart.tap(() => {
      SW.career.restart();
      SW.fullDay.forgetCareer();
      draw();
    })
  );
  $('btnCareerSkip').addEventListener('click', () => {
    SW.career.skip();
    SW.fullDay.forgetCareer(); // (a morning half flown is left behind)
    draw();
  });
  draw();

  return { fly, leave, judge, dayShown, cue, draw };
})();
