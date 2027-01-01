/* Career mode at the set-up area: small paper tags on the things around you, in place of a box of words at the top and of buttons at the bottom.
   The windsock says the wind now and what is forecast for 2 PM; the ramp and your van each say what a press does. The windsock's tag shows while
   the sock is in the picture; the ramp's and the van's, which you press, wait at the side of the picture they are on when you look away.
     SW.setupTags.frame(on, now, later, go)  once a picture. on: show them; now(), later(): the words for the wind (ui/setup-area.js);
                                             go: { words, shut }, what the ramp's tag says and whether you may not launch: a press then says why
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: render/streamer.js (the sock), ui/van-home.js, ui/career-ui.js, ui/setup-area.js, input/devices.js, app/shared.js, world/engine-world.js,
     THREE (three.js r128, loaded from index.html). Used by: ui/setup-area.js. */
'use strict';
SW.setupTags = (() => {
  const TOP = 64, // px kept free over a tag, for the time
    FOOT = 190; // px kept free under one, for the buttons
  function tag(cls, press) {
    const b = document.createElement('button');
    b.className = `setupTag ${cls}`;
    b.hidden = true;
    b.innerHTML = '<b></b><small></small>';
    if (press) b.addEventListener('click', press);
    $('setupTags').append(b);
    return b;
  }
  const sock = tag('sock'),
    ramp = tag('ramp', () => state === 'setup' && setupArea.toRamp()),
    van = tag('van', () => state === 'setup' && !SW.careerUi.open() && SW.vanHome.enter()),
    at = new V3(),
    seen = new V3();
  const EDGE = 0.5, // of the picture's height: where a tag waits at the side
    RAMP_UP = 1.6; // m: the ramp's tag over the ground you launch from
  const write = (el, text) => {
    if (el.textContent !== text) el.textContent = text;
  };
  /* Put it over the world's point `at`. When that point is not in the picture: hidden, or with `waits` at the side it is on, with an arrow.
     It goes below `under` (another tag's box) where they would cover each other. Returns its box, or null. */
  function put(b, words, small, waits, under) {
    const side = seen.copy(at).applyMatrix4(camera.matrixWorldInverse).x;
    at.project(camera);
    const w = window.innerWidth,
      h = window.innerHeight;
    let x = ((at.x + 1) / 2) * w,
      y = ((1 - at.y) / 2) * h;
    const inside = at.z < 1 && x > 0 && x < w && y > 0 && y < h;
    b.hidden = !inside && !waits;
    if (b.hidden) return null;
    if (!inside) {
      x = side < 0 ? 0 : w;
      y = h * EDGE;
      words = side < 0 ? `\u25c2 ${words}` : `${words} \u25b8`;
    }
    write(b.firstElementChild, words);
    write(b.lastElementChild, small);
    const wide = b.offsetWidth,
      high = b.offsetHeight,
      left = clamp(x - wide / 2, 6, w - wide - 6);
    let top = clamp(y - high - 6, TOP, Math.max(TOP, h - FOOT));
    if (under && left < under.left + under.wide && left + wide > under.left && top < under.top + under.high && top + high > under.top)
      top = under.top + under.high + 6;
    b.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
    return { left, top, wide, high };
  }
  // The small line of a tag you press: the controller's button, the keys, or a tap
  const how = (button, key, tap) => (pad.on ? button : coarseUI() ? tap : key);
  function frame(on, now, later, go) {
    if (!on || SW.careerUi.open()) {
      sock.hidden = ramp.hidden = van.hidden = true;
      return;
    }
    camera.updateMatrixWorld();
    if (sockAt(at)) put(sock, now(), later().replace(/^ \u00b7 /, ''));
    else sock.hidden = true;
    const { start } = E.world;
    at.set(start.x, E.groundAt(start.x, start.z) + RAMP_UP, start.z);
    ramp.classList.toggle('shut', go.shut);
    const why = how('A: why', 'Space or click: why', 'Tap to see why'),
      box = put(ramp, go.words, go.shut ? why : how('A', 'Space or click', 'Tap to go'), true);
    const v = SW.vanHome.on() && E.world.setup.van;
    if (v) {
      at.set(v.x, v.y + v.high, v.z);
      put(van, 'Your van', how('B', 'V or click to go in', 'Tap to go in'), true, box);
    } else van.hidden = true;
  }
  return { frame };
})();
