/* Career mode's home: the van you live in, parked beside the set-up area (src/ui/setup-area.js). What a day needs is decided in here: the weather, sleep, work,
   where to fly, tasks, the shop and your gliders. Out there is for flying. Each career day of daily flying begins in it, at sunrise, and you can go in at
   any hour, with TO THE VAN or a click on it. The day's clock stands still in here; only what you do takes time.

   You are still at the set-up area then (state 'setup'); the camera stands in the van, the world is drawn as ever, and the van's inside over it.
     on()        is there a van to live in: a career day of daily flying or a Wingman Weekend, at a site that has one (setup.van in the world's file)
     inside()    are you in it?
     arrive()    you come to the set-up area (stand() in ui/setup-area.js): outside, unless you moved the van itself (stay())
     wake()      the day is set up: the first time each day you wake up in it, your eyes open, and somebody may say one thing
     keeps(key)  does this career card wait in here?
     enter(), leave()   in and out, through a short fade
     stay()      the career is about to be set up anew, at another site: you are still in the van after that
     lodge(guest), unlodge()   for a scene (scenes/great-day.js): you stand in it with somebody, outside career mode too. false: there is no van here
     look(dt), frame(dt), draw()   the camera; the texts and tags; the picture. Once a frame each, in that order
     tap(x, y)   a tap on that place of the page
   To change: SPOTS says what each thing is called and which page it opens (ui/career-ui.js PAGES), HOME where you stand and look. What it looks like is
   render/van-inside.js, its tags and card "The van" in styles.css, the page's parts #van in index.html.
   Behind SW_FEATURES.vanHome (docs/DEV-ONLY.md); without it career mode has its buttons at the set-up area.
   Uses: render/van-inside.js, ui/setup-area.js, ui/setup-walk.js, ui/career-ui.js, ui/weather-report.js, modes/career.js, modes/full-day.js, sim/day.js, render/camera.js (updateLook),
     input/input-state.js (camLook), app/run-state.js, app/shared.js, world/engine-world.js, THREE.
   Used by: scenes/great-day.js, ui/setup-area.js, ui/glider-boxes.js, ui/career-ui.js, ui/weather-report.js, modes/career.js, input/devices.js, app/main-loop.js. */
'use strict';
SW.vanHome = (() => {
  const C = SW.career,
    I = SW.vanInside,
    T = SW.talkWords,
    box = $('van');
  const page = name => () => SW.careerUi.page(name);
  // cards: those of career mode (CARDS in modes/career.js) that wait there, told one at a time as you use it. name: what it says, short: on the buttons of an upright phone, open: what a press does, off: is it not to be used now? dot: is there something new?, at: how
  // far its tag stands from it, in window heights across and down; tallAt: the same on an upright phone
  const SPOTS = {
    door: {
      cards: ['spot'], // (if he could not say it after the landing of flight 10: ui/career-ui.js)
      name: 'GO OUTSIDE',
      open: () => leave(),
      say: () => T.outside(SW.careerUi.soloPicked),
      at: [0, 0.05],
      tallAt: [0.03, 0.02],
      main: true
    },
    radio: {
      name: 'WEATHER',
      open: () => SW.weatherReport.open(),
      cards: ['daily', 'thermals'],
      say: () => T.radio(SW.careerUi.skipTo),
      dot: () => !SW.fullDay.heard(),
      at: [0, -0.07],
      tallAt: [0, 0.055]
    },
    stove: { name: 'BREAKFAST', short: 'STOVE', open: page('stove'), at: [0, -0.1], tallAt: [0, -0.05] },
    bed: {
      name: 'SLEEP',
      open: page('bed'),
      cards: ['dayRest'],
      dot: () => C.look().energy < C.ENERGY.flight || SW.day.hour >= 18,
      at: [0.04, -0.01],
      tallAt: [0, 0]
    },
    work: {
      name: 'WORK',
      open: page('work'),
      cards: ['promoted'],
      off: () => !C.offHours(),
      dot: () => C.gigs(SW.day.hour).length > 0,
      at: [0, 0.1],
      tallAt: [0, 0.03]
    },
    map: {
      name: 'WHERE TO FLY',
      short: 'MAP',
      open: page('map'),
      cards: ['rio', 'moab', 'alps', 'valle', 'dolomites'],
      dot: () => C.siteOpen() && !C.look().seen.hensons,
      at: [0.04, -0.06],
      tallAt: [0, -0.04]
    },
    book: {
      name: 'TASKS & LOGBOOK',
      short: 'TASKS',
      open: () => SW.careerUi.page(C.event() ? 'log' : 'tasks'),
      cards: ['dayTasks', 'ten', 'aero', 'monkey', 'free', 'xc'],
      at: [0, -0.015],
      tallAt: [-0.03, 0.02]
    },
    phone: {
      name: 'PHONE',
      open: page('phone'),
      cards: ['sport3', 'weekend', 'comps', 'open'],
      off: () => !C.offHours(),
      dot: () => C.events().some(e => !e.why),
      at: [0.06, -0.02],
      tallAt: [0.03, 0.02]
    },
    gear: {
      name: 'GLIDER & GEAR',
      short: 'GLIDER',
      open: page('garage'),
      cards: ['gift', 'vario'],
      off: () => !C.offHours(),
      dot: () => !!wing().broken || !!wing().torn,
      at: [0, -0.01],
      tallAt: [0, 0]
    }
  };
  const HOME = { eye: [0, 1.42, 0.62], aim: [-0.06, 1.03, -2.2], fov: 58, wide: 52 }, // m in the van; deg: the view, and that on a very wide screen
    // On an upright screen you stand farther back, and the view is as wide as it takes to see everything from the door to the radio: across, deg
    TALL = { eye: [0, 1.6, 1.55], aim: [-0.06, 0.95, -2.2], across: 47, least: 60 },
    FLOOR = 0.62, // m: its floor over the ground it stands on
    MIDDLE = 1, // m: how far the origin of its inside is in front of its middle
    OUT = 2.1, // m from its middle to where you stand when you step out
    TURN = 0.75, // rad: how far you look to either side
    RISE = 0.5, // m: how far you get up as a scene wakes you in it
    EASE = 6, // 1/s: how fast you turn to what you use
    WAKE_MS = 2600; // your eyes opening in the morning: must match #eyelids.waking in styles.css
  const wing = () => C.look().wings[C.look().fly] || {};
  const isTall = () => window.innerWidth < window.innerHeight,
    home = () => (isTall() ? TALL : HOME);
  const place = () => E.world && E.world.setup && E.world.setup.van;
  const on = () => !!SW.FEAT.vanHome && C.on() && SW.day.on && !!place() && !!place().body && (C.daily() || C.event() === 'wing');
  let within = false,
    staying = false,
    using = null, // the spot whose page is open
    under = null, // ...and the one the mouse is on
    mouse = null,
    turned = { x: 0, y: 0 }; // rad: how far you have turned from straight back
  const inside = () => within && atSetup && on();

  /* ---------- In and out ---------- */
  function be(isIn) {
    within = isIn;
    using = under = null;
    turned = { x: 0, y: 0 };
    camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0;
    if (isIn) {
      I.build();
      eye = eye || new THREE.PerspectiveCamera(HOME.fov, 1, 0.05, 60);
      eye.position.set(...home().eye);
      gaze.set(...home().aim);
    }
    const v = place();
    if (v && v.body) v.body.visible = !isIn;
  }
  const arrive = () => {
    be(staying && on());
    staying = false;
  };
  function wake() {
    if (!on() || !C.wakes()) return;
    be(true);
    // (one page at the most as you wake up: the rest waits at the things in here)
    SW.talk.queue(T.morning(SW.careerUi.skipTo));
    openEyes(SW.talk.flush);
  }
  // Your eyes open: a slow blink, as they closed on the dream (scenes/dream-flight.js). The movement is #eyelids.waking in styles.css
  function openEyes(then) {
    const lids = $('eyelids');
    for (const lid of lids.children) lid.style.transform = ''; // (as the dream left them)
    lids.hidden = false;
    lids.classList.add('waking');
    const open = () => {
      lids.hidden = true;
      lids.classList.remove('waking');
      then();
    };
    // (counted from after the first picture in the van, which can take a while: the movement only starts once it is there)
    setTimeout(() => setTimeout(open, WAKE_MS), 100);
  }
  const enter = () => {
    if (!on() || inside() || state !== 'setup' || SW.careerUi.open()) return;
    setupArea.fadeTo(() => be(true));
  };
  const leave = () => {
    if (!inside() || state !== 'setup' || SW.careerUi.open()) return;
    setupArea.fadeTo(stepOut);
  };
  // For a scene: you get up in it, and `guest` (a mesh) is in there with you. The scene calls look() and draw()
  let lodged = false;
  function lodge(guest) {
    const v = place();
    if (!SW.FEAT.vanHome || !v || !v.body) return false;
    be(true);
    eye.position.y -= RISE;
    I.guest(guest);
    return (lodged = true);
  }
  function unlodge() {
    if (!lodged) return;
    lodged = false;
    I.guest(null);
    be(false);
  }
  // You stand before its door, looking at your glider
  function stepOut() {
    const v = place(),
      { glider } = E.world.setup,
      x = v.x + Math.sin(v.yaw) * OUT,
      z = v.z + Math.cos(v.yaw) * OUT;
    be(false);
    setupWalk.put(x, z, Math.atan2(glider.x - x, z - glider.z));
  }

  /* ---------- The camera ---------- */
  let eye = null; // in the van's own frame, from the first time you go in
  const gaze = new V3(...HOME.aim),
    turn = new THREE.Quaternion(),
    _to = new V3(),
    _at = new V3(),
    _sun = new V3();
  function look(dt) {
    const v = place(),
      w = window.innerWidth || 1,
      h = window.innerHeight || 1,
      tall = isTall(),
      s = using && I.spots[using];
    // a drag turns your head, and it stays where you let go
    updateLook(dt, { yaw: 1, up: 0.5, down: 0.5 }, 0);
    if (camLook.id === null && (camLook.yaw || camLook.pit)) {
      turned.x = clamp(turned.x + camLook.yawS, -TURN, TURN);
      turned.y = clamp(turned.y + camLook.pitS, -0.5, 0.4);
      camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0;
    }
    if (s) {
      _to.copy(s.cam);
      _at.copy(s.at);
    } else {
      const a = clamp(turned.x + camLook.yawS, -TURN, TURN),
        [ex, ey, ez] = home().eye,
        [ax, ay, az] = home().aim,
        dz = az - ez;
      _to.set(ex, ey, ez);
      _at.set(
        ex + ax * Math.cos(a) - dz * Math.sin(a),
        ay + clamp(turned.y + camLook.pitS, -0.5, 0.4) * 3 - (h < 480 ? 0.24 : 0),
        ez + dz * Math.cos(a) + ax * Math.sin(a)
      );
    }
    const k = 1 - Math.exp(-dt * EASE);
    eye.position.lerp(_to, k);
    if (s || camLook.id === null) gaze.lerp(_at, k);
    else gaze.copy(_at);
    eye.up.set(0, 1, 0);
    eye.lookAt(gaze);
    eye.aspect = w / h;
    eye.fov = tall
      ? Math.max(TALL.least, (2 * Math.atan(Math.tan((TALL.across * DEG) / 2) / eye.aspect)) / DEG)
      : w / h > 2
        ? HOME.wide
        : HOME.fov;
    eye.updateProjectionMatrix();
    eye.updateMatrixWorld();
    // the game's camera at the same place in the world
    turn.setFromAxisAngle(AY, Math.PI / 2 + v.yaw);
    camera.up.copy(AY);
    camera.position.copy(eye.position);
    camera.position.z += MIDDLE;
    camera.position.applyQuaternion(turn);
    camera.position.x += v.x;
    camera.position.y += v.y + FLOOR;
    camera.position.z += v.z;
    camera.quaternion.copy(turn).multiply(eye.quaternion);
    camera.fov = eye.fov;
    camera.updateProjectionMatrix();
  }

  /* ---------- The tags, the card and the line at the bottom ---------- */
  const write = (el, text) => {
    if (el.textContent !== text) el.textContent = text;
  };
  const tags = {};
  for (const [key, { name, short, main }] of Object.entries(SPOTS)) {
    const b = document.createElement('button');
    b.className = main ? 'vanTag main' : 'vanTag';
    b.dataset.spot = key;
    b.innerHTML = `<span><i>${name.replace('&', '&amp;')}</i><u>${short || name}</u></span>`;
    b.addEventListener('click', () => use(key));
    b.addEventListener('pointerenter', () => (under = key));
    b.addEventListener('pointerleave', () => (under = null));
    $('vanTags').append(b);
    tags[key] = b;
  }
  const waiting = (cards = []) => C.cards().find(key => cards.includes(key));
  const may = key => !SPOTS[key].off || !SPOTS[key].off();
  function use(key) {
    if (!inside() || state !== 'setup' || SW.careerUi.open() || !may(key)) return;
    const { open, cards = [], say } = SPOTS[key],
      due = waiting(cards),
      go = () => {
        open();
        if (key !== 'door' && SW.careerUi.open()) using = key;
      };
    using = key === 'door' ? null : key;
    // A site you have not flown: its guru draws it on the chalk board before you go out (ui/chalk-talk.js)
    const site = key === 'door' && C.talkDue();
    if (site && site !== 'lookout') return SW.chalk.show(site, () => (C.readTalk(site), go()));
    // What somebody has to say about it comes first, one thing each time you use it
    if (due) return SW.careerUi.tell(due, go);
    const words = say ? say() : [];
    if (words.length) SW.talk.show(words, go);
    // (Lookout's own board can wait for a time out of the door when nobody has anything else to say)
    else if (site) SW.chalk.show(site, () => (C.readTalk(site), go()));
    else go();
  }
  const ray = new THREE.Raycaster();
  function pick(x, y) {
    ray.setFromCamera({ x: (x / window.innerWidth) * 2 - 1, y: 1 - (y / window.innerHeight) * 2 }, eye);
    const key = I.pick(ray.ray);
    return key && may(key) ? key : null;
  }
  const tap = (x, y) => {
    const key = pick(x, y);
    if (key) use(key);
  };
  $('c').addEventListener('pointermove', e => (mouse = e.pointerType === 'mouse' ? [e.clientX, e.clientY] : null));
  $('c').addEventListener('pointerleave', () => (mouse = null));
  $('btnVanOut').addEventListener('click', () => use('door'));

  // What stands in the way of a flight, else when to fly
  function plan() {
    const stop = C.stop();
    if (stop) return stop;
    if (!SW.fullDay.heard()) return 'You haven\u2019t heard the weather yet.';
    return `When to fly: ${SW.weatherReport.when().hours}.`;
  }
  let planned = { at: -1, words: '' };
  function place2d(key, w, h) {
    const b = tags[key],
      at = SPOTS[key][w < h ? 'tallAt' : 'at'];
    _to.copy(I.spots[key].at).project(eye);
    const wide = b.offsetWidth,
      x = clamp(((_to.x + 1) / 2) * w - wide / 2 + at[0] * h, 6, w - wide - 6),
      y = clamp(((1 - _to.y) / 2) * h - 22 + at[1] * h, 6, h - (h < 480 || w < h ? 100 : 130));
    b.style.transform = _to.z < 1 ? `translate(${Math.round(x)}px,${Math.round(y)}px)` : 'translate(-999px,0)';
  }
  function frame() {
    const here = inside(),
      show = here && state === 'setup' && !SW.careerUi.open() && $('steerAsk').hidden;
    box.hidden = !show;
    document.body.classList.toggle('inVan', here);
    if (!here) {
      if (within && !atSetup && !lodged) be(false); // (the career was left)
      return;
    }
    if (!SW.careerUi.open()) using = null;
    if (!show) return void (under = null);
    const s = C.look(),
      w = window.innerWidth,
      h = window.innerHeight;
    write($('vanTime'), `Day ${s.day} \u00b7 ${SW.day.text(SW.day.hour)}`);
    write($('vanEnergy'), `Energy ${s.energy} of ${C.ENERGY.most}`);
    write($('vanMoney'), `$${fmtN(s.money)}`);
    box.querySelector('.ccBar i').style.width = `${(100 * s.energy) / C.ENERGY.most}%`;
    if (--planned.at < 0) planned = { at: 20, words: plan() }; // (three times a second is enough)
    write($('vanPlan'), planned.words);
    const over = mouse && camLook.id === null ? pick(...mouse) : null;
    if (mouse) under = over;
    $('c').style.cursor = over ? 'pointer' : '';
    for (const [key, b] of Object.entries(tags)) {
      b.hidden = !may(key);
      if (b.hidden) continue;
      b.classList.toggle('dot', !!waiting(SPOTS[key].cards) || (!!SPOTS[key].dot && SPOTS[key].dot()));
      place2d(key, w, h);
    }
  }
  function draw() {
    if (!lodged && (!inside() || ['menu', 'loading'].includes(state))) return;
    const h = SW.day.hour;
    turn.setFromAxisAngle(AY, Math.PI / 2 + place().yaw);
    I.light(h, _sun.copy(E.SUN_DIR).applyQuaternion(turn.invert()));
    I.live({
      t: performance.now() / 1000,
      brew: !lodged && h < 11 && !C.eaten('coffee'),
      eggs: !lodged && C.eaten('eggs') && h < 11,
      lit: using || under
    });
    I.draw(eye);
  }
  // Is this card one that waits in here (or at the tug), and not in the way of the day? 'site': where to fly, which is on the map
  const KEEPS = ['site', 'tow', ...Object.values(SPOTS).flatMap(s => s.cards || [])];
  const keeps = key => !!SW.FEAT.vanHome && !C.abroad() && KEEPS.includes(key);
  return {
    on,
    keeps,
    inside,
    arrive,
    wake,
    enter,
    leave,
    stepOut,
    lodge,
    unlodge,
    stay: () => (staying = inside()),
    look,
    frame,
    draw,
    tap,
    use,
    spots: SPOTS
  };
})();
