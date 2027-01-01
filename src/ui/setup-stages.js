/* Setting up a glider (ui/setup-area.js): a glider that comes out of storage (a box, the van, the start of the day) lies on the grass in its bag,
   and three presses set it up: build the control frame and stand the bagged glider on it, unzip it and spread the wings, put in the battens.
   Each glider out there is set up by itself, and one that is set up stays so while others come out. A set-up glider out of a box breaks down
   the same way backwards (BREAK DOWN, ui/glider-boxes.js) until it lies in its bag, where it can be put away. SKIP finishes all that are under way;
   going to the ramp sets yours up. The shapes are render/setup-kit.js.

   A phone has the three presses. A PC plays the whole set-up, or the break-down, in one go from one press (render/setup-film.js), and a second
   press hurries it.

     arrive()     you come to the set-up area (from stand() in ui/setup-area.js)
     frame(dt)    once a picture, after ui/glider-boxes.js: shows each bag's stage and runs its movement
     packed(id)   that glider comes out of its box: in its bag
     bagged(id)   is it still to be set up, or on its way back into the bag?
     breakDown(id), canBreakDown(id), downing(id)   starts taking a set-up one apart; may it be; is that under way?
     hides()      your own glider is not drawn: it is still being set up
     pointed(ray, within)   the bag that the ray is on: { what: 'stage', i: its id, far (m) } or null (ui/glider-boxes.js)
     waiting()    yours, as the same, while it is still to be set up, or null
     offer(id)    its next step: { words, name, go }, or { words, name } while one is under way
     finish()     yours stands ready
     restart()    yours from the bag again (the DEV test menu)
     style()      'presses' (a phone) or 'keys' (the animation)

   On DEV only (SW_FEATURES.setupStages, index.html). The day keeps which gliders are set up (SW.fullDay.built).
   To change: STEPS (the words and how long each takes, s), HURRY (how much faster a second press plays the animation).
   Uses: render/setup-kit.js, setup-film.js, parked-gliders.js, modes/full-day.js, ui/glider-boxes.js, ui/van-home.js, ui/career-ui.js, render/glider-model.js,
     app/run-state.js, app/shared.js, util/util.js, audio/audio.js (beep), THREE (three.js r128, loaded from index.html).
   Used by: ui/setup-area.js, ui/glider-boxes.js, render/ground-shadow.js, testdrive/entries.js. */
'use strict';
const setupStages = (() => {
  const STEPS = [
    { words: 'BUILD THE CONTROL FRAME', back: 'PACK THE BAG', takes: 2.4 },
    { words: 'SPREAD THE WINGS', back: 'FOLD THE WINGS', takes: 2.4 },
    { words: 'PUT IN THE BATTENS', back: 'TAKE OUT THE BATTENS', takes: 2.8 }
  ];
  const HURRY = 3;
  const skipBtn = $('btnStageSkip');
  // glider id -> { stage (steps done), down (it is being broken down), going (0..1 through the step under way, or -1), kit, place (what the kit was
  //   made for), name, out, yours; animated: film (render/setup-film.js), t (s into it), rate (0: not started) }
  const bags = new Map();
  const pc = window.SW_PROFILE !== 'phone';
  const style = () => (pc ? 'keys' : 'presses');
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
    skipBtn.hidden = true;
  }
  const fresh = () => ({ stage: 0, down: false, going: -1, kit: null, film: null, t: 0, rate: 0, place: '' });
  const canBreakDown = id => here() && SW.fullDay.built(id);
  const downing = id => !!(bags.get(id) && bags.get(id).down);
  // From ready back into the bag. The press that asks for it starts the first step, or the whole animation
  function breakDown(id) {
    if (!canBreakDown(id)) return;
    SW.fullDay.keepBuilt(id, false);
    remove(id);
    const film = style() === 'keys';
    bags.set(id, {
      ...fresh(),
      down: true,
      out: 1,
      name: (gliderBoxes.present().find(g => g.id === id) || {}).name,
      stage: film ? 0 : STEPS.length,
      going: film ? -1 : 0,
      t: film ? SW.setupFilm.LONG : 0,
      rate: film ? 1 : 0
    });
    beep(440, 0.08, 0.1);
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
    if (mine) {
      ready(mine.id);
      SW.fullDay.keepHad(mine.id); // (or the next frame takes it for another glider, and bags it again)
    }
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
  // It lies in its bag again, to be put away or set up once more
  function packedUp(bag) {
    Object.assign(bag, { down: false, stage: 0, going: -1, t: 0, rate: 0 });
    beep(330, 0.12, 0.1);
  }
  // The glider g (as gliderBoxes.present() gives it) in its bag, moved on by dt
  function step(g, dt) {
    let bag = bags.get(g.id);
    if (!bag) bags.set(g.id, (bag = fresh()));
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
      if (state === 'setup') bag.t += dt * bag.rate * (bag.down ? -1 : 1);
      if (bag.t >= SW.setupFilm.LONG && !bag.down) {
        beep(660, 0.12, 0.1);
        return ready(g.id);
      }
      if (bag.t <= 0 && bag.down) packedUp(bag);
      bag.film.at(bag.t);
    } else if (bag.going >= 0 && state === 'setup') {
      bag.going += dt / STEPS[bag.down ? bag.stage - 1 : bag.stage].takes;
      if (bag.going >= 1) {
        bag.going = -1;
        bag.stage += bag.down ? -1 : 1;
        if (bag.stage === STEPS.length) {
          beep(660, 0.12, 0.1);
          return ready(g.id);
        }
        if (bag.down && !bag.stage) packedUp(bag);
      }
    }
    // (a step backwards is the same step, run from its end)
    if (!bag.film) {
      if (bag.down && bag.going >= 0) draw({ kit: bag.kit, stage: bag.stage - 1 }, 1 - bag.going);
      else draw(bag, Math.max(0, bag.going));
    }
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
    const words = [...bags.values()].some(b => b.down) ? 'SKIP BREAK-DOWN' : 'SKIP SET-UP';
    if (skipBtn.textContent !== words) skipBtn.textContent = words;
  }

  const _at = new V3();
  const target = id => ({ what: 'stage', i: id });
  function pointed(ray, within) {
    let best = null;
    if (here())
      for (const [id, { kit }] of bags) {
        if (!kit) continue; // (made a moment ago: nothing to see yet)
        const far = ray.origin.distanceTo(kit.middle(_at));
        if (ray.distanceToPoint(_at) < 1.8 && far < (best ? best.far : within)) best = { ...target(id), far };
      }
    return best;
  }
  const waiting = () => (here() && yours() ? target(yours()[0]) : null);
  function offer(id) {
    const bag = bags.get(id);
    if (!bag) return { words: 'SET UP', name: 'Ready' };
    const busy = { words: bag.down ? 'BREAKING DOWN' : 'SETTING UP', name: bag.name };
    if (bag.film) {
      if (bag.out < 1 || bag.rate >= HURRY) return busy;
      return { words: bag.rate ? 'HURRY UP' : 'SET UP THE GLIDER', name: bag.name, go: () => next(id) };
    }
    if (bag.going >= 0 || bag.out < 1) return busy;
    const n = bag.down ? STEPS.length - bag.stage : bag.stage;
    return {
      words: bag.down ? STEPS[bag.stage - 1].back : STEPS[bag.stage].words,
      name: `${bag.name}, step ${n + 1} of ${STEPS.length}`,
      go: () => next(id)
    };
  }

  // SKIP: break-downs under way are over at once; else every glider that lies there is set up
  skipBtn.addEventListener('click', () => {
    const down = [...bags.keys()].filter(downing);
    if (down.length) for (const id of down) remove(id);
    else {
      for (const id of [...bags.keys()]) ready(id);
      show(false);
      skipBtn.hidden = true;
    }
    beep(330, 0.08, 0.1);
  });

  return {
    arrive: drop,
    restart,
    finish,
    frame,
    packed,
    bagged,
    breakDown,
    canBreakDown,
    downing,
    pointed,
    waiting,
    offer,
    hides: () => hidden,
    active: () => !!waiting(),
    style,
    // how many steps of yours are done
    stage: () => (yours() ? yours()[1].stage : STEPS.length)
  };
})();
SW.setupStages = setupStages;
