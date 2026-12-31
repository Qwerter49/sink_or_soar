/* Setting up your glider, at the first set-up of each day (ui/setup-area.js): it lies on the grass in its bag, and three presses set it up:
   build the control frame and stand the bagged glider on it, unzip it and spread the wings, put in the battens. SKIP SET-UP, going to the ramp, or taking a glider out of a
   storage box finishes it at once. The shapes are render/setup-kit.js.

     arrive()     you come to the set-up area (from stand() in ui/setup-area.js): the bag is there if the day's glider is not set up yet
     frame(dt)    once a picture: shows the stage and runs its movement
     hides()      the glider itself is not drawn: it is still being set up
     pointed(ray, within)   is the ray on it? { what: 'stage', i: -1 } or null (ui/glider-boxes.js, which also asks offer())
     offer()      the next step: { words, name, go }, or { words, name } while one is under way
     finish()     the glider stands ready
     restart()    from the bag again (the DEV test menu)

   On DEV only (SW_FEATURES.setupStages, index.html). The day keeps that it is done (SW.fullDay.built).
   To change: STEPS (the words and how long each takes, s).
   Uses: render/setup-kit.js, modes/full-day.js, ui/glider-boxes.js, render/glider-model.js, config/gliders.js, app/run-state.js, app/shared.js,
     audio/audio.js (beep), THREE (three.js r128, loaded from index.html).
   Used by: ui/setup-area.js, ui/glider-boxes.js, render/ground-shadow.js, testdrive/entries.js. */
'use strict';
const setupStages = (() => {
  const STEPS = [
    { words: 'BUILD THE CONTROL FRAME', takes: 2.4 },
    { words: 'SPREAD THE WINGS', takes: 2.4 },
    { words: 'PUT IN THE BATTENS', takes: 2.8 }
  ];
  const skipBtn = $('btnStageSkip');
  let stage = STEPS.length, // how many of the steps are done
    going = -1, // 0 .. 1 through the next one, or -1: waiting for a press
    kit = null,
    kitFor = '',
    hidden = false; // we hid your glider

  const wanted = () => !!(window.SW_FEATURES || {}).setupStages && !SW.fullDay.built();
  const active = () => stage < STEPS.length;
  // (only where the set-up area has its boxes: Lookout)
  const here = () => active() && SW.day.on && atSetup && !!(E.world.setup && E.world.setup.boxes);

  function drop() {
    if (kit) kit.remove();
    kit = null;
    if (hidden) glider.visible = true;
    hidden = false;
    skipBtn.hidden = true;
  }
  function arrive() {
    drop();
    going = -1;
    stage = wanted() ? 0 : STEPS.length;
  }
  function restart() {
    SW.fullDay.keepBuilt(false);
    arrive();
  }
  function finish() {
    if (!active()) return;
    stage = STEPS.length;
    going = -1;
    SW.fullDay.keepBuilt(true);
    drop();
  }
  function next() {
    if (!here() || going >= 0) return;
    going = 0;
    beep(440, 0.08, 0.1);
  }

  // The kit at stage, k (0..1) of the way to the next
  function show(k) {
    if (stage === 0) {
      kit.show('bag');
      kit.bag(k);
    } else if (stage === 1 && !k) {
      kit.show('bag'); // closed, up on its frame
      kit.bag(1);
    } else if (stage === 1) {
      kit.show('wing', true);
      kit.wing(k, 0);
      kit.battens(0);
    } else {
      // the battens go in one pair after another, then the sail is pulled tight
      kit.show('wing', true);
      kit.battens(k / 0.7);
      kit.wing(1, U.smooth(0.45, 1, k));
    }
  }
  function frame(dt) {
    if (!here()) return drop();
    const at = gliderBoxes.spot(),
      now = `${GL.key} ${at.x} ${at.z}`;
    if (!kit || kitFor !== now) {
      if (kit) kit.remove();
      kit = SW.setupKit.make(at);
      kitFor = now;
    }
    if (going >= 0 && state === 'setup') {
      going += dt / STEPS[stage].takes;
      if (going >= 1) {
        going = -1;
        if (++stage === STEPS.length) {
          beep(660, 0.12, 0.1);
          SW.fullDay.keepBuilt(true);
          return drop();
        }
      }
    }
    show(Math.max(0, going));
    glider.visible = false;
    hidden = true;
    skipBtn.hidden = state !== 'setup' || SW.careerUi.open();
  }

  const _at = new V3();
  const middle = () => (kit ? kit.middle(_at) : _at);
  function pointed(ray, within) {
    if (!here() || !kit) return null;
    middle();
    return ray.distanceToPoint(_at) < 1.8 && ray.origin.distanceTo(_at) < within ? { what: 'stage', i: -1 } : null;
  }
  const offer = () =>
    going < 0 && active()
      ? { words: STEPS[stage].words, name: `${GL.name}, step ${stage + 1} of ${STEPS.length}`, go: next }
      : { words: 'SETTING UP', name: GL.name };

  skipBtn.addEventListener('click', () => {
    finish();
    beep(330, 0.08, 0.1);
  });

  return { arrive, restart, finish, frame, pointed, middle, offer, hides: () => hidden, active: here, stage: () => stage };
})();
SW.setupStages = setupStages;
