/* Career mode at the set-up area: small paper tags on the things around you, in place of a box of words at the top. The windsock says the wind
   now and what is forecast for 2 PM; your van says that a tap goes in. A tag shows while its thing is in the picture.
     SW.setupTags.frame(on, now, later)  once a picture. on: show them; now(), later(): the words for the wind (ui/setup-area.js)
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: render/streamer.js (the sock), ui/van-home.js, ui/career-ui.js, app/shared.js, world/engine-world.js, THREE (three.js r128, loaded from
     index.html). Used by: ui/setup-area.js. */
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
    van = tag('van', () => state === 'setup' && !SW.careerUi.open() && SW.vanHome.enter()),
    at = new V3();
  const write = (el, text) => {
    if (el.textContent !== text) el.textContent = text;
  };
  // Put it over the world's point `at`. Returns false (and hides it) when that point is not in the picture
  function put(b, words, small) {
    at.project(camera);
    const w = window.innerWidth,
      h = window.innerHeight,
      x = ((at.x + 1) / 2) * w,
      y = ((1 - at.y) / 2) * h;
    b.hidden = !(at.z < 1 && x > 0 && x < w && y > 0 && y < h);
    if (b.hidden) return;
    write(b.firstElementChild, words);
    write(b.lastElementChild, small);
    const left = clamp(x - b.offsetWidth / 2, 6, w - b.offsetWidth - 6),
      top = clamp(y - b.offsetHeight - 6, TOP, Math.max(TOP, h - FOOT));
    b.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
  }
  function frame(on, now, later) {
    if (!on || SW.careerUi.open()) {
      sock.hidden = van.hidden = true;
      return;
    }
    camera.updateMatrixWorld();
    if (sockAt(at)) put(sock, now(), later().replace(/^ \u00b7 /, ''));
    else sock.hidden = true;
    const v = SW.vanHome.on() && E.world.setup.van;
    if (v) {
      at.set(v.x, v.y + v.high, v.z);
      put(van, 'Your van', 'Tap to go in');
    } else van.hidden = true;
  }
  return { frame };
})();
