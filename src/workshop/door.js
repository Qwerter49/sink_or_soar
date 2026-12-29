/* The way into the workshop, the garage in the shop where you set up your glider (Tony Hawk style): the camera swings from part to part, and you swap parts and colors.
   This file comes with the page. Everything else about the workshop (FILES, PARTS_3D, its light and its looks) is downloaded when it is first opened, about
   400 KB, also on phones, which have nothing of Ultra.

     SW.workshop.open(part)    opens it over whatever is on the screen; part: 'main', 'down', 'bar', 'under', 'top' or 'king' (config/glider-setup.js PARTS)
     close()                   back to where you were; at the set-up area the glider you fly stands there as you left it here
     isOpen                    true from the first tap until it is closed: the game waits meanwhile (app/main-loop.js)
     changed(other)            something on the glider was changed; other: it is another glider now (rack.js)
     pad(pressed, left, right) the controller, once a picture (input/devices.js)
   Ways in: the card on the home page, the shop's page in career mode, and the shop itself when you walk up to it (ui/glider-boxes.js).
   While it is open it takes every key before the game does, so this file has to be loaded before input/devices.js.

   Its files, each with its own words on what it does: room.js and room-pictures.js the garage, glider.js the glider in it, samples.js the parts on the cards,
   stage.js the camera and the pictures, rack.js the menu. What there is to pick: config/glider-setup.js.
   Uses: app/run-state.js, ui/setup-area.js, ui/career-ui.js, modes/career.js, modes/full-day.js. Used by: ui/menus.js, ui/career-ui.js, ui/glider-boxes.js, input/devices.js, app/main-loop.js. */
SW.workshop = (() => {
  'use strict';
  const FOLDER = 'src/workshop/',
    ULTRA = 'src/render/ultra/',
    PARTS_3D = ['craft-shapes', 'craft-slots', 'sail-picture', 'craft-frame'], // the glider's fine parts: Ultra has loaded them already
    FILES = ['room-pictures', 'room', 'glider', 'samples', 'stage', 'rack'],
    LIGHT = 'room-light.bin',
    FONT = 'https://fonts.googleapis.com/css2?family=Bowlby+One&display=swap',
    FONT_MS = 1500; // how long the pictures wait for it
  let page = null, // its element, from the first time on
    loading = null,
    light = null,
    isChanged = false,
    isOther = false,
    before = null; // what had the focus

  function build() {
    page = document.createElement('div');
    page.id = 'workshop';
    page.hidden = true;
    page.setAttribute('role', 'dialog');
    page.setAttribute('aria-label', 'Workshop');
    for (const href of [`${FOLDER}workshop.css`, FONT])
      document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href }));
    document.body.append(page);
  }
  const script = src =>
    new Promise((done, fail) => {
      const s = document.createElement('script');
      Object.assign(s, { src, async: false, onload: done, onerror: () => fail(new Error(src)) });
      document.head.append(s);
    });
  async function load() {
    const files = [...(SW.ultra ? [] : PARTS_3D.map(f => `${ULTRA}${f}.js`)), ...FILES.map(f => `${FOLDER}${f}.js`)],
      font = document.fonts
        ? Promise.race([document.fonts.load('40px "Bowlby One"'), new Promise(done => setTimeout(done, FONT_MS))])
        : null;
    const [bytes] = await Promise.all([
      fetch(FOLDER + LIGHT)
        .then(r => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null), // (without it the garage is lit evenly)
      ...files.map(script),
      Promise.resolve(font).catch(() => {})
    ]);
    light = bytes && new Uint8Array(bytes);
  }

  async function open(part) {
    if (X.isOpen) return;
    X.isOpen = true;
    isChanged = isOther = false;
    before = document.activeElement;
    if (!page) build();
    page.innerHTML = '<p class="wait" role="status">Opening the garage</p>';
    page.hidden = false;
    let isLoaded = false;
    try {
      await (loading = loading || load());
      isLoaded = true;
      await new Promise(next => setTimeout(next, 30)); // (the line above gets drawn: building the garage takes a moment)
      if (!X.isOpen) return;
      page.innerHTML = '<canvas aria-label="The garage with your glider. Drag to look around it."></canvas><div class="menu"></div>';
      X.stage.start(page.querySelector('canvas'), light);
      X.rack.begin(page, part);
      last = performance.now();
      requestAnimationFrame(loop);
    } catch (e) {
      console.error(e);
      if (!isLoaded) loading = null; // (the next try downloads again)
      if (!X.isOpen) return;
      const why = isLoaded ? "This device can't show it in 3D just now." : 'Check your connection and try again.';
      page.innerHTML = `<p class="wait">The garage did not open. ${why}<small></small><button type="button" class="done">Back</button></p>`;
      page.querySelector('small').textContent = e.message; // (what went wrong, for whoever looks into it)
      page.querySelector('button').addEventListener('click', close);
    }
  }
  function close() {
    if (!X.isOpen) return;
    X.isOpen = false;
    if (X.rack) X.rack.end();
    if (X.stage) X.stage.stop();
    page.hidden = true;
    page.innerHTML = '';
    if (before && before.focus) before.focus({ preventScroll: true });
    if (isChanged && state === 'setup') backToSetup();
  }
  // Its own pictures: on the menu the game draws none
  let last = 0; // ms
  function loop(t) {
    if (!X.isOpen || !X.stage.shown) return;
    requestAnimationFrame(loop);
    X.stage.frame(Math.min(0.05, Math.max(0, t - last) / 1000));
    last = t;
  }
  // The glider beside you is the one you left in the garage
  function backToSetup() {
    if (SW.career.on()) return SW.careerUi.refit();
    if (isOther) {
      SW.fullDay.keepHour();
      SW.fullDay.begin(); // (the other pilots of a Daily comp fly copies of your glider)
    }
    setupArea.refit();
  }

  const X = {
    open,
    close,
    isOpen: false,
    changed(other) {
      isChanged = true;
      isOther = isOther || !!other;
    },
    pad(pressed, left, right) {
      if (!X.isOpen) return false;
      if (X.stage && X.stage.shown) X.rack.pad(pressed, left, right);
      else if (pressed[1]) close();
      return true;
    }
  };
  // Every key is the workshop's while it is open; Tab and Enter still move to and press its buttons
  window.addEventListener(
    'keydown',
    e => {
      if (!X.isOpen) return;
      e.stopImmediatePropagation();
      if (X.stage && X.stage.shown) {
        if (X.rack.key(e)) e.preventDefault();
      } else if (e.code === 'Escape') close();
    },
    true
  );
  window.addEventListener('resize', () => X.isOpen && X.stage && X.stage.shown && X.rack.resize());
  return X;
})();
