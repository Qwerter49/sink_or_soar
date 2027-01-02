/* Career mode at the set-up area: small paper tags on the things around you, in place of a box of words at the top and of buttons at the bottom.
   The windsock says the wind now and what is forecast for 2 PM; the ramp and your van each say what a press does. The windsock's tag shows while
   the sock is in the picture; the ramp's and the van's, which you press, wait at the side of the picture they are on when you look away.
   PLACES: where your gliders, the used ones for sale and the gear are. A press takes you there. Each shows while it is in the picture and you are not
   there yet; with none of them in it, and away from all, one tag at the side says which way they are. What is for sale has yellow tags like the price
   tags there, with how much there is and how much of it you can buy now; they pulse until you have been there once.
     SW.setupTags.frame(on, now, later, go)  once a picture. on: show them; now(), later(): the words for the wind (ui/setup-area.js);
                                             go: { words, shut }, what the ramp's tag says and whether you may not launch: a press then says why
     SW.setupTags.press()                    the controller's A: presses the tag in the middle of the picture (it is lit); false if none is
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: render/streamer.js (the sock), ui/setup-shop.js, ui/setup-walk.js, ui/van-home.js, ui/career-ui.js, ui/setup-area.js, input/devices.js, app/shared.js, world/engine-world.js,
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
  /* name; at(setup): the spot { x, z, up (m over the ground) } its tag stands over; from: [m along the brow, m toward the road] from there to where a press
     puts you, looking at it */
  const NEAR = 7, // m: this close you see for yourself, and the tag goes
    PLACES = [
      {
        name: 'Used gliders',
        sale: 0, // its place in SW.setupShop.count().can
        at: ({ sales }) => sales && { x: -46.6, z: sales.wall.z, up: 3.4 },
        from: [0, 4]
      },
      { name: 'Gear', sale: 1, at: ({ sales }) => sales && { x: -39.9, z: sales.porch.rim + 9.5, up: 2.4 }, from: [0.5, 2.4] },
      {
        name: 'Your gliders',
        at({ boxes }) {
          const b = boxes && boxes[Math.floor(boxes.length / 2)];
          return b && { x: b.x, z: b.z + b.half[1], up: b.high };
        },
        from: [4, 8]
      }
    ].map(p => ({ ...p, el: tag(p.sale === undefined ? 'place' : 'place sale', () => goTo(p)) }));
  function goTo({ at: where, from }) {
    const p = where(E.world.setup);
    if (state !== 'setup' || SW.careerUi.open() || !p) return;
    const x = p.x + from[0],
      z = p.z + from[1];
    setupArea.fadeTo(() => setupWalk.put(x, z, Math.atan2(p.x - x, z - p.z)));
  }
  const EDGE = 0.5, // of the picture's height: where a tag waits at the side
    RAMP_UP = 1.6; // m: the ramp's tag over the ground you launch from
  const write = (el, text) => {
    if (el.textContent !== text) el.textContent = text;
  };
  /* Put it over the world's point `at`. When that point is not in the picture: hidden, or with `waits` at the side it is on, with an arrow.
     It goes below the tags put up before it in this picture (`up`) where they would cover each other. */
  let up = [];
  function put(b, words, small, waits) {
    const side = seen.copy(at).applyMatrix4(camera.matrixWorldInverse).x;
    at.project(camera);
    const w = window.innerWidth,
      h = window.innerHeight;
    let x = ((at.x + 1) / 2) * w,
      y = ((1 - at.y) / 2) * h;
    const inside = at.z < 1 && x > 0 && x < w && y > 0 && y < h;
    b.hidden = !inside && !waits;
    if (b.hidden) return;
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
    for (const o of up.sort((p, q) => p.top - q.top))
      if (left < o.left + o.wide && left + wide > o.left && top < o.top + o.high && top + high > o.top) top = o.top + o.high + 6;
    b.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
    up.push({ b, left, top, wide, high, inside });
  }
  // The small line of a tag for what is sold: how much, and how much of it you can buy now
  function forSale(sale) {
    if (sale === undefined) return '';
    const { ads, goods, can } = SW.setupShop.count();
    return `${[ads, goods][sale]} for sale${can[sale] ? `, ${can[sale]} you can buy` : ''}`;
  }
  // Your gliders, the used ones and the gear
  function places() {
    const fresh = !store.get('saleSeen');
    let first = null, // the first that is there at all: it waits at the side for all of them
      there = false; // you stand at one of them
    for (const { name, sale, at: where, el } of PLACES) {
      const p = where(E.world.setup);
      el.hidden = true;
      el.classList.toggle('fresh', fresh);
      if (!p) continue;
      if (Math.hypot(p.x - setupWalk.at.x, p.z - setupWalk.at.z) < NEAR) {
        there = true;
        if (fresh && sale !== undefined) store.set('saleSeen', 1);
        continue;
      }
      const over = () => at.set(p.x, E.groundAt(p.x, p.z) + p.up, p.z);
      over();
      put(el, name, aimed === el ? 'A: go there' : forSale(sale), false);
      first = first || { el, over };
    }
    if (!first || there || PLACES.some(({ el }) => !el.hidden)) return;
    first.over();
    put(first.el, 'Gliders & gear', forSale(0) && 'For sale', true);
  }
  /* With a controller: the tag you look at, which A presses. None while the button at the bottom has something for A (ui/glider-boxes.js). */
  const AIM = [0.12, 0.35]; // how far from the middle it may be: of the picture's width and height
  let aimed = null;
  function aim() {
    const w = window.innerWidth,
      h = window.innerHeight;
    let near = Infinity,
      now = null;
    if (pad.on && !gliderBoxes.offers())
      for (const t of up) {
        const x = Math.abs(t.left + t.wide / 2 - w / 2) / w,
          y = Math.abs(t.top + t.high / 2 - h / 2) / h;
        if (t.inside && t.b !== sock && x < AIM[0] && y < AIM[1] && x < near) [near, now] = [x, t.b];
      }
    if (now === aimed) return;
    if (aimed) aimed.classList.remove('aimed');
    if (now) now.classList.add('aimed');
    aimed = now;
  }
  function press() {
    if (!aimed || aimed.hidden) return false;
    aimed.click();
    return true;
  }
  // The small line of a tag you press: the controller's button, the keys, or a tap
  const how = (button, key, tap) => (pad.on ? button : coarseUI() ? tap : key);
  function frame(on, now, later, go) {
    if (!on || SW.careerUi.open()) {
      up = [];
      aim();
      for (const { el } of [{ el: sock }, { el: ramp }, { el: van }, ...PLACES]) el.hidden = true;
      return;
    }
    up = [];
    camera.updateMatrixWorld();
    if (sockAt(at)) put(sock, now(), later().replace(/^ \u00b7 /, ''));
    else sock.hidden = true;
    const { start } = E.world;
    at.set(start.x, E.groundAt(start.x, start.z) + RAMP_UP, start.z);
    ramp.classList.toggle('shut', go.shut);
    const button = gliderBoxes.offers() || (aimed && aimed !== ramp) ? 'Y' : 'A', // (A is for what you look at)
      why = how(`${button}: why`, 'Space or click: why', 'Tap to see why');
    put(ramp, go.words, go.shut ? why : how(button, 'Space or click', 'Tap to go'), true);
    const v = SW.vanHome.on() && E.world.setup.van;
    if (v) {
      at.set(v.x, v.y + v.high, v.z);
      put(van, 'Your van', how(aimed === van ? 'A' : 'B', 'V or click to go in', 'Tap to go in'), true);
    } else van.hidden = true;
    places();
    aim();
  }
  return { frame, press };
})();
