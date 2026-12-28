/* Career mode, first structure (SOS-217): the order a new pilot goes through, and how far they are. Much of it is a placeholder.
     Day 1   the lessons at the training hills on the Alpha, then a morning at Lookout on it
     Day 2   the big hill on the Falcon, then the same morning at Lookout on the Falcon
   A morning at Lookout is a Full day (src/modes/full-day.js) that begins as the fog leaves and takes no launch after 10. The first flight is flown
   upright, in the apron. Land it on your feet and the flights after it are prone. A morning that ends with a prone landing on your feet moves you
   on; else the next morning is on the same glider, and what you were signed off for stays.
   On the Alpha the lessons are the tutorial's own, as far as they are built (src/modes/lessons.js): it sets them up and says when they are passed.
   The rest, and all on the Falcon, are placeholders: a hill, a wind, and whether it takes a landing on your feet. What each asks for (a turn, a
   speed run) is shown to the pilot and not yet checked. Career mode counts its own way through them: a new career begins at lesson 1.
   To change the order or a lesson: STEPS. The hour, wind and fog of a school morning: MORNING.
   This file is the rules and the save; src/ui/career-ui.js puts them on the screen.
   Saved on this device, in the game's store:
     career      { step (in STEPS), lesson, upright (signed off to fly prone), prone (prone landings on your feet this morning), day }
     careerBack  your own menu picks while a career flight is on, put back when you leave (also after the page was closed mid-flight)
   Uses: app/shared.js (store), modes/lessons.js.
   Used by: modes/full-day.js, app/run-state.js, sim/launch.js, ui/menus.js, ui/scoreboard-ui.js, ui/setup-area.js, ui/career-ui.js. */
(function () {
  'use strict';
  SW.FEAT.career = !!(SW.FEAT.career && SW.FEAT.fullDay && SW.FEAT.trainingHills);

  // A lesson: which hill, the wind level (0 calm, 1 weak), whether only a landing on your feet passes it, and what the pilot is told to do
  const lesson = (name, hill, wind, feet, task) => ({ name, hill, wind, feet, task });
  const SMALL_HILL = [
    lesson('First flight', 'small', 0, true, 'Run it off, hands light, and land on your feet.'),
    lesson('A little wind', 'small', 1, true, 'The same with a light wind up the slope.')
  ];
  const BIG_HILL = [
    lesson('From the big hill', 'big', 0, false, 'Fly straight at the middle barrel.'),
    lesson('45 left', 'big', 0, false, 'Turn to the barrel 45 degrees left.'),
    lesson('45 right', 'big', 0, false, 'Turn to the barrel 45 degrees right.'),
    lesson('90 left', 'big', 0, false, 'Turn to the barrel 90 degrees left.'),
    lesson('90 right', 'big', 0, false, 'Turn to the barrel 90 degrees right.'),
    lesson('S turn', 'big', 0, false, 'Turn 45 left, then 45 right.'),
    lesson('Speed run', 'big', 0, false, 'Keep the bar pulled in, then let it out to land.')
  ];
  const STEPS = [
    { site: 'hills', glider: 'alpha', tutorial: true, lessons: [...SMALL_HILL, ...BIG_HILL] },
    { site: 'lookout', glider: 'alpha' },
    { site: 'hills', glider: 'falcon', lessons: BIG_HILL },
    { site: 'lookout', glider: 'falcon' }
  ];
  /* A school morning: from the hour the landing field comes out of the fog to the last launch; a light, calm one with no wind from behind.
     wind: mph in the afternoon (in the morning only a share of it blows) and its wind level. */
  const MORNING = { from: 8.25, to: 10, wind: { mph: 5, level: 1, cross: 0 }, fog: 0.15 }; // (a thin fog: more hides the field until 9)
  const ON_FEET = ['perfect', 'firm', 'runout'],
    DOWN = [...ON_FEET, 'wheels', 'flop']; // where a safe landing will do. A ground loop ('loop') is none

  const fresh = () => ({ step: 0, lesson: 0, upright: false, prone: 0, day: 1 });
  function read() {
    try {
      const s = JSON.parse(store.get('career'));
      if (s && s.step >= 0 && s.step <= STEPS.length) return { ...fresh(), ...s };
    } catch (e) {
      /* a broken save starts over */
    }
    return fresh();
  }
  const write = s => store.set('career', JSON.stringify(s));

  // The tutorial's lessons that are built
  const built = () => (SW.lessons ? SW.lessons.LESSONS : []);
  // A step's lessons; on the Alpha the built ones stand in for the placeholders. real: the tutorial's own (src/modes/lessons.js)
  const lessonsOf = step =>
    step.tutorial
      ? step.lessons.map((l, i) => {
          const b = built()[i];
          return b ? lesson(b.name, b.hill, b.wind, !!b.feet, b.task) : l;
        })
      : step.lessons;

  let current = null; // the flight that is set up, null outside career mode. Kept as it is until the next one is set up

  // The flight the save asks for: { site, glider, hill, wind, upright, day, title, task }; null when there is nothing left to fly.
  function next() {
    const s = read(),
      step = STEPS[s.step];
    if (!step) return null;
    const glider = step.glider === 'alpha' ? 'Alpha' : 'Falcon';
    if (step.lessons) {
      const list = lessonsOf(step),
        n = Math.min(s.lesson, list.length - 1);
      return {
        ...list[n],
        real: !!step.tutorial && n < built().length,
        site: step.site,
        glider: step.glider,
        upright: false, // (at the hills everybody is upright anyway: uprightOnly)
        lesson: n,
        step: s.step,
        day: s.day,
        title: `Training hills, ${glider}: lesson ${n + 1} of ${list.length}, ${list[n].name}`
      };
    }
    return {
      site: step.site,
      glider: step.glider,
      step: s.step,
      hill: null,
      upright: !s.upright,
      day: s.day,
      title: `Lookout morning on the ${glider}: ${s.upright ? 'prone flight' : 'upright, in the apron'}`,
      task: s.upright ? 'Go prone after launch, and land on your feet.' : 'Stay upright all the way and land on your feet.'
    };
  }

  // Forget one step's progress and go to the next one
  function advance(s) {
    Object.assign(s, { step: s.step + 1, lesson: 0, upright: false, prone: 0 });
  }

  /* The flight that was set up is over. state: 'landed', 'crashed'...; landKind: S.landKind (sim/landing.js, sim/hill-flight.js).
     lessonPassed: what the tutorial said about one of its own lessons.
     Returns { passed, note, button }: what the results say, and for a lesson the words of the button that flies on. */
  function judge(state, landKind, lessonPassed) {
    if (!current) return null;
    const s = read(),
      step = STEPS[s.step];
    if (!step || s.step !== current.step) return null; // (flown again after it moved you on: it counts for nothing)
    const feet = state === 'landed' && ON_FEET.includes(landKind);
    if (step.lessons) {
      const passed = current.real ? !!lessonPassed : state === 'landed' && (current.feet ? feet : DOWN.includes(landKind));
      if (!passed)
        return { passed, note: current.feet ? 'Land on your feet to pass.' : 'Land it safely to pass.', button: 'TRY AGAIN' };
      s.lesson = Math.max(s.lesson, current.lesson + 1);
      const done = s.lesson >= step.lessons.length;
      if (done) advance(s);
      write(s);
      const after = next();
      return {
        passed,
        note: after ? `Next: ${after.title}.` : 'That is all of the career so far.',
        button: !after ? 'DONE' : done ? 'TO LOOKOUT' : 'NEXT LESSON'
      };
    }
    if (current.upright) {
      if (feet) s.upright = true;
      write(s);
      return { passed: feet, note: feet ? 'Signed off: your next flight is prone.' : 'Land on your feet to fly prone.' };
    }
    if (feet) s.prone++;
    write(s);
    return { passed: feet, note: feet ? 'A clean prone flight.' : 'Land on your feet to move on.' };
  }

  // A morning at Lookout is over (SW.fullDay closes it): on to the next step when a prone flight ended on your feet.
  function morningOver() {
    const s = read(),
      step = STEPS[s.step];
    if (!step || step.lessons) return;
    if (s.prone > 0) advance(s);
    s.prone = 0;
    s.day++;
    write(s);
  }

  /* ---------- Your own menu picks, while a career flight is on ---------- */
  const PICKS = ['world', 'mode', 'glider', 'gliderHills'];
  function putBack() {
    let old = null;
    try {
      old = JSON.parse(store.get('careerBack'));
    } catch (e) {
      /* nothing to put back */
    }
    if (!old) return;
    for (const k of PICKS)
      if (old[k] != null) store.set(k, old[k]);
      else if (k === 'glider' || k === 'gliderHills') store.set(k, '');
    store.set('careerBack', '');
  }
  putBack(); // (the page was closed in the middle of a career flight)

  SW.career = {
    STEPS,
    MORNING,
    ON_FEET,
    on: () => !!current,
    current: () => current,
    upright: () => !!(current && current.upright),
    hill: () => (current && current.hill) || null,
    next,
    judge,
    morningOver,
    progress: read,
    // Set up the next flight. Returns it, or null when there is none (career mode is then off)
    begin() {
      if (!current) {
        const picks = {};
        for (const k of PICKS) picks[k] = store.get(k);
        store.set('careerBack', JSON.stringify(picks));
      }
      current = next();
      if (!current) putBack();
      return current;
    },
    leave() {
      current = null;
      putBack();
    },
    started: () => !!store.get('career'),
    restart() {
      store.set('career', '');
    },
    // DEV, while the lessons are placeholders: count the next flight as done
    skip() {
      const s = read(),
        step = STEPS[s.step];
      if (!step) return;
      if (step.lessons) {
        // (the tutorial opens a lesson of its own only after the one before it)
        if (step.tutorial && s.lesson < built().length)
          store.set('lessons', String(Math.max(s.lesson + 1, parseInt(store.get('lessons') || '0', 10) || 0)));
        if (++s.lesson >= step.lessons.length) advance(s);
      } else if (!s.upright) s.upright = true;
      else {
        advance(s);
        s.day++;
      }
      write(s);
    }
  };
})();
