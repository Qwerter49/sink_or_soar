/* Setting up a glider (ui/setup-area.js): a glider that comes out of storage (a box, the van, the start of the day) lies on the grass in its bag,
   and three presses set it up: build the control frame and stand the bagged glider on it, unzip it and spread the wings, put in the battens.
   Each glider out there is set up by itself, and one that is set up stays so while others come out. SKIP SET-UP finishes all that lie there;
   going to the ramp finishes yours. The shapes are render/setup-kit.js.

   On a PC there is a second way to choose: ANIMATED plays the whole set-up in one go from one press (render/setup-film.js), and a second press
   hurries it. The three presses are what you get until you choose it; #btnStageStyle and the DEV test menu switch. A phone always has the presses.

     arrive()     you come to the set-up area (from stand() in ui/setup-area.js)
     frame(dt)    once a picture, after ui/glider-boxes.js: shows each bag's stage and runs its movement
     packed(id)   that glider comes out of its box: in its bag
     bagged(id)   is it still to be set up?
     hides()      your own glider is not drawn: it is still being set up
     pointed(ray, within)   the bag that the ray is on: { what: 'stage', i: its id, far (m) } or null (ui/glider-boxes.js)
     waiting()    yours, as the same, while it is still to be set up, or null
     offer(id)    its next step: { words, name, go }, or { words, name } while one is under way
     finish()     yours stands ready
     restart()    yours from the bag again (the DEV test menu)
     style()      'presses' or 'keys' (the animation); setStyle(name) keeps it, and the bags that lie there start over

   On DEV only (SW_FEATURES.setupStages, index.html). The day keeps which gliders are set up (SW.fullDay.built).
   To change: STEPS (the words and how long each takes, s), HURRY (how much faster a second press plays the animation).
   Uses: render/setup-kit.js, setup-film.js, parked-gliders.js, modes/full-day.js, ui/glider-boxes.js, ui/van-home.js, ui/career-ui.js, render/glider-model.js,
     app/run-state.js, app/shared.js, util/util.js, audio/audio.js (beep), THREE (three.js r128, loaded from index.html).
   Used by: ui/setup-area.js, ui/glider-boxes.js, render/ground-shadow.js, testdrive/entries.js. */
'use strict';
const setupStages = (() => {
  const STEPS = [
    { words: 'BUILD THE CONTROL FRAME', takes: 2.4 },
    { words: 'SPREAD THE WINGS', takes: 2.4 },
    { words: 'PUT IN THE BATTENS', takes: 2.8 }
  ];
  const HURRY = 3;
  const skipBtn = $('btnStageSkip'),
    styleBtn = $('btnStageStyle');
  // glider id -> { stage (steps done), going (0..1 through the next, or -1), kit, place (what the kit was made for), name, out, yours;
  //   animated: film (render/setup-film.js), t (s into it), rate (0: not started) }
  const bags = new Map();
  const pc = window.SW_PROFILE !== 'phone';
  let chosen = store.get('setupStyle') === 'keys' ? 'keys' : 'presses';
  const style = () => (pc ? chosen : 'presses');
  let hidden = false; // we hid your glider

  const feature = () => !!(window.SW_FEATURES || {}).setupStages;
  // (where the set-up area has storage boxes: Lookout and Henson's Gap)
  const here = () => feature() && SW.day.on && atSetup && !SW.fullDay.over() && !!(E.world && E.world.setup && E.world.setup.boxes);
  const bagged = id => here() && !SW.fullDay.built(id);
  const yours = () => [...bags].find(([, bag]) => bag.yours) || null;

  function unmake(bag) {
    if (bag.film) bag.film.remove();
    if (bag.kit) bag.kit.remove();
    bag.film = bag.kit = null;
  }
  function remove(id) {
    const bag = bags.get(id);
    if (bag) unmake(bag);
    bags.delete(id);
  }
  function show(on) {
    if (!on && hidden) glider.visible = true;
    hidden = on;
  }
  function drop() {
    for (const id of [...bags.keys()]) remove(id);
    show(false);
    skipBtn.hidden = styleBtn.hidden = true;
  }
  function setStyle(name) {
    chosen = name === 'keys' ? 'keys' : 'presses';
    store.set('setupStyle', chosen);
    for (const id of [...bags.keys()]) remove(id);
  }
  function packed(id) {
    if (!feature() || !SW.day.on) return;
    SW.fullDay.keepBuilt(id, false);
    remove(id);
  }
  function ready(id) {
    SW.fullDay.keepBuilt(id, true);
    remove(id);
  }
  function finish() {
    if (!here()) return;
    const mine = gliderBoxes.present().find(g => g.yours);
    if (mine) ready(mine.id);
    show(false);
  }
  function restart() {
    const mine = gliderBoxes.present().find(g => g.yours);
    if (mine) packed(mine.id);
  }
  function next(id) {
    const bag = bags.get(id);
    if (!bag || bag.out < 1) return;
    if (bag.film) {
      if (bag.rate >= HURRY) return;
      bag.rate = bag.rate ? HURRY : 1;
    } else {
      if (bag.going >= 0) return;
      bag.going = 0;
    }
    beep(440, 0.08, 0.1);
  }

  // The kit of a bag at its stage, k (0..1) of the way to the next
  function draw({ kit, stage }, k) {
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
  // The glider g (as gliderBoxes.present() gives it) in its bag, moved on by dt
  function step(g, dt) {
    let bag = bags.get(g.id);
    if (!bag) bags.set(g.id, (bag = { stage: 0, going: -1, kit: null, film: null, t: 0, rate: 0, place: '' }));
    Object.assign(bag, { name: g.name, out: g.out, yours: g.yours });
    const place = `${g.key} ${g.at.x} ${g.at.z}`;
    if (bag.place !== place) {
      unmake(bag);
      // (one that is not yours wears the sail of its copy, which gliderBoxes has just dressed)
      bag.kit = SW.setupKit.make(
        g.at,
        g.yours ? undefined : { key: g.key, scale: gliderBoxes.sizeOf(g.key), sail: SW.parked.list[g.box].cloth }
      );
      if (style() === 'keys') bag.film = SW.setupFilm.make(bag.kit);
      bag.place = place;
    }
    const way = g.box >= 0 && g.out < 1 ? gliderBoxes.way(g.box) : { x: 0, y: 0, z: 0 };
    bag.kit.slide(way.x, way.y, way.z);
    if (bag.film) {
      if (state === 'setup') bag.t += dt * bag.rate;
      if (bag.t >= SW.setupFilm.LONG) {
        beep(660, 0.12, 0.1);
        return ready(g.id);
      }
      bag.film.at(bag.t);
    } else if (bag.going >= 0 && state === 'setup') {
      bag.going += dt / STEPS[bag.stage].takes;
      if (bag.going >= 1) {
        bag.going = -1;
        if (++bag.stage === STEPS.length) {
          beep(660, 0.12, 0.1);
          return ready(g.id);
        }
      }
    }
    if (!bag.film) draw(bag, Math.max(0, bag.going));
    if (!g.yours) SW.parked.hide(g.box);
  }

  function frame(dt) {
    if (!here()) return drop();
    const there = gliderBoxes.present(),
      mine = there.find(g => g.yours);
    // Another glider is by your side than before, and it did not come from a box that stands open (the van's garage, the workshop, a new one):
    // it comes in its bag
    if (mine && SW.fullDay.had() !== mine.id) {
      if (!SW.fullDay.setUp().includes(mine.id)) packed(mine.id);
      SW.fullDay.keepHad(mine.id);
    }
    const waiting = there.filter(g => bagged(g.id));
    for (const id of [...bags.keys()]) if (!waiting.some(g => g.id === id)) remove(id);
    for (const g of waiting) step(g, dt);
    const own = yours();
    if (own) glider.visible = false;
    show(!!own);
    skipBtn.hidden = !bags.size || state !== 'setup' || SW.careerUi.open() || SW.vanHome.inside();
    styleBtn.hidden = skipBtn.hidden || !pc;
    const words = style() === 'keys' ? 'SET-UP: ANIMATED' : 'SET-UP: 3 PRESSES';
    if (styleBtn.textContent !== words) styleBtn.textContent = words;
  }

  const _at = new V3();
  const target = id => ({ what: 'stage', i: id });
  function pointed(ray, within) {
    let best = null;
    if (here())
      for (const [id, { kit }] of bags) {
        const far = ray.origin.distanceTo(kit.middle(_at));
        if (ray.distanceToPoint(_at) < 1.8 && far < (best ? best.far : within)) best = { ...target(id), far };
      }
    return best;
  }
  const waiting = () => (here() && yours() ? target(yours()[0]) : null);
  function offer(id) {
    const bag = bags.get(id);
    if (!bag) return { words: 'SET UP', name: 'Ready' };
    if (bag.film) {
      if (bag.out < 1 || bag.rate >= HURRY) return { words: 'SETTING UP', name: bag.name };
      return { words: bag.rate ? 'HURRY UP' : 'SET UP THE GLIDER', name: bag.name, go: () => next(id) };
    }
    return bag.going < 0 && bag.out >= 1
      ? { words: STEPS[bag.stage].words, name: `${bag.name}, step ${bag.stage + 1} of ${STEPS.length}`, go: () => next(id) }
      : { words: 'SETTING UP', name: bag.name };
  }

  skipBtn.addEventListener('click', () => {
    for (const id of [...bags.keys()]) ready(id);
    show(false);
    skipBtn.hidden = styleBtn.hidden = true;
    beep(330, 0.08, 0.1);
  });
  styleBtn.addEventListener('click', () => {
    setStyle(style() === 'keys' ? 'presses' : 'keys');
    beep(440, 0.08, 0.1);
  });

  return {
    arrive: drop,
    restart,
    finish,
    frame,
    packed,
    bagged,
    pointed,
    waiting,
    offer,
    hides: () => hidden,
    active: () => !!waiting(),
    style,
    setStyle,
    // how many steps of yours are done
    stage: () => (yours() ? yours()[1].stage : STEPS.length)
  };
})();
SW.setupStages = setupStages;
