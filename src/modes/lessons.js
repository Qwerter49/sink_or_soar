/* The training hills' lessons (docs/TUTORIAL-PLAN.md): what each one sets, when it is passed, and how far you are. So far lessons 1 and 2, on the
   small hill.
   A lesson sets the hill, the wind, the glider (the Alpha) and the hour. It is flown until it is passed: a try costs nothing.
   To add or change a lesson: LESSONS. To change what passes: passes().
   This file is the rules and the save. src/ui/menus.js starts a lesson (SW.lessons.start), lists them on the hills' page and shows the result.

   For whoever sends a pilot here (a career, say):
     SW.lessons.start(n)    fly lesson n (0 is the first). Without n: the first one not passed
     SW.lessons.passed(n)   has lesson n been passed?
     SW.lessons.done()      has the whole course been passed? (the course is TOTAL lessons; not all of them are built yet)
     SW.lessons.onPass      set to fn(n, done): called when a flight passes lesson n

   Saved on this device, in the game's store: lessons = how many have been passed, in order from the first.
   Uses: app/shared.js (store); once a flight is over: sim/flight-state.js (S), app/run-state.js (state, landed).
   Used by: app/run-state.js, render/day-light.js, sim/launch.js, ui/hud.js, ui/menus.js, ui/scoreboard-ui.js. */
(function () {
  'use strict';
  // wind: the wind level (0 calm, 1 weak), straight up the slope. hour: on the clock, 8.25 = 8:15. task: what you read before the run
  const LESSONS = [
    {
      name: 'First flight',
      hill: 'small',
      wind: 0,
      hour: 8,
      task: 'Wings level, bar in a little, and run. Just above the grass, push all the way out and land on your feet.'
    },
    {
      name: 'A little wind',
      hill: 'small',
      wind: 1,
      hour: 8.25,
      task: 'A light wind up the slope: it lifts you off sooner. Land on your feet again.'
    }
  ];
  const TOTAL = 9; // the lessons of the whole course, as planned
  const ON_FEET = ['perfect', 'firm', 'runout'];

  let flying = null, // the number of the lesson that is set up, null: a flight that is no lesson
    after = null; // the lesson that the next try flies, once this one is passed

  const passedCount = () => Math.min(LESSONS.length, Math.max(0, parseInt(store.get('lessons') || '0', 10) || 0));
  const lesson = () => (flying === null ? null : LESSONS[flying]);
  const passes = kind => kind !== 'crash' && (state === 'landed' || landed) && ON_FEET.includes(S.landKind);

  SW.lessons = {
    LESSONS,
    onPass: null,
    on: () => flying !== null,
    current: () => flying,
    passed: n => n < passedCount(),
    done: () => passedCount() >= TOTAL,
    // The first lesson not passed yet; all passed: the last one
    next: () => Math.min(passedCount(), LESSONS.length - 1),
    // A lesson can be flown when the one before it is passed
    open: n => n >= 0 && n < LESSONS.length && n <= passedCount(),
    // What the lesson that is set up asks of the flight; null outside a lesson
    hill: () => (lesson() ? lesson().hill : null),
    wind: () => (lesson() ? lesson().wind : null),
    hour: () => (lesson() ? lesson().hour : null),
    task: () => (lesson() ? `LESSON ${flying + 1}: ${lesson().task}` : ''),
    // Set lesson n up (SW.lessons.start in menus.js flies it), or none
    set(n) {
      flying = SW.lessons.open(n) ? n : null;
      after = null;
    },
    leave() {
      flying = after = null;
    },
    // The next try begins: after a pass it is the next lesson
    again() {
      if (after !== null) flying = after;
      after = null;
    },
    // The flight of a lesson is over. kind: showResult's. Returns { tag, title, button, note } for the results screen; null outside a lesson
    judge(kind) {
      if (!lesson()) return null;
      const n = flying,
        tag = `LESSON ${n + 1} · ${lesson().name.toUpperCase()}`;
      if (!passes(kind)) return { tag, title: 'Try again', button: 'TRY AGAIN', note: '' };
      store.set('lessons', String(Math.max(passedCount(), n + 1)));
      const more = n + 1 < LESSONS.length;
      if (more) after = n + 1;
      if (SW.lessons.onPass) SW.lessons.onPass(n, SW.lessons.done());
      return {
        tag,
        title: 'Passed',
        button: more ? 'NEXT LESSON' : 'FLY IT AGAIN',
        note: more ? '' : 'Those are all the lessons so far.'
      };
    }
  };
})();
