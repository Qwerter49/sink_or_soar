/* The storage boxes at the set-up area (src/ui/setup-area.js): three containers between the office and the shop, one for each glider you can have.
   Click or tap a box and its glider comes out in front of it (on DEV in its bag: ui/setup-stages.js); click it again and the glider goes back in (on DEV a set-up one is broken down first). All three can stand there at once.
   A click on a glider that stands there: you fly it from now on, and if you do already, it goes back in its box.

   Which glider is in which box: in career mode your own (SW.career.boxes: modes/career.js), else the three there are (stock).
   Which one you fly: the last one you took out, or the standing one you clicked. Until you take it out of its box, the glider you fly stands close to
   the ramp (`setup.glider` in world/worlds/lookout.js), ready to go. A competition day may bind you to one glider: the others can still be set up.
   What stands there is kept with the day (SW.fullDay.setUp) and is back in the boxes the next morning.

   How to press: a click or tap on the box or the glider itself, from as far as FAR; or the button at the bottom of the screen, G, and A on the
   controller for what is in the middle of the view within REACH.
   The shop past the boxes is pressed the same way: it opens the workshop, where you set up your glider (src/workshop/door.js).

     arrive()         you come to the set-up area: everything stands where the day has it
     spot()           where the glider you fly is parked: { x, z, yaw }
     standing()       the gliders in front of the boxes, for walking round them: [{ x, z, yaw, k (the scale of the rig) }]
     present(), way(i), sizeOf(key)   for ui/setup-stages.js: what stands there, how far one still is from its place, the scale of a rig
     frame(dt)        once a picture, after the camera is placed: moves gliders and doors, and says what you can press
     tap(x, y), press()   a tap at that place of the page; the button
   The one you fly is the game's own glider, the others are copies (render/parked-gliders.js).
   To change: SHOW_S and the parts of it in pose() (how a glider comes out), REACH, FAR; where the boxes stand is BOXES in world/worlds/lookout.js; the
   button is #boxAct in index.html and "The storage boxes" in styles.css.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: render/parked-gliders.js, render/glider-model.js, config/gliders.js, modes/career.js, modes/full-day.js, ui/career-ui.js, ui/menus.js (gliderOK), ui/setup-walk.js,
     ui/setup-area.js, workshop/door.js, input/input-state.js, input/devices.js (pad), audio/audio.js (beep), render/ground-shadow.js, world/engine-world.js, app/run-state.js, app/shared.js, util/util.js, THREE.
   Used by: ui/setup-area.js, ui/setup-walk.js, ui/career-ui.js, input/devices.js. */
'use strict';
const gliderBoxes = (() => {
  // Outside career mode, by box. The first holds the Malibu, and the middle one the Gecko, when that is the glider you picked last, else the Sport 3; the last one the T3 or the Litespeed
  const stock = () => [
      store.get('glider') === 'malibu' ? 'malibu' : 'falcon',
      store.get('glider') === 'gecko' && GLIDERS.gecko ? 'gecko' : 'sport',
      store.get('glider') === 't3' && GLIDERS.t3 ? 't3' : 'rx'
    ],
    SHOW_S = 1.7, // s that a glider takes to come out and be set up, or to be put away
    REACH = 16, // m: what the button is about
    FAR = 70, // m: how far away a click still counts
    DOOR = 110 * DEG, // how far the doors open
    FOLDED = { across: 0.07, tall: 0.2, up: 0.9, in: 3.2, out: 2.9 }; // a folded glider: its share of the span and of its height, m over the ground, m inside the door, m in front of it before it unfolds on the way to its place
  const chip = $('boxAct'),
    [chipDo, chipWhat, chipKey] = chip.children,
    canvas = $('c');
  const places = () => (E.world && E.world.setup && E.world.setup.boxes) || [];

  /* ---------- What is in them ---------- */
  // Box i holds holds[i]: { id, key (in GLIDERS), wing (its name in career mode), name }, or null. out[i]: 0 in the box .. 1 set up in front of it
  let holds = [],
    from = null; // what they were read from: when that changes they are read again (read)
  const out = [0, 0, 0];
  function contents() {
    if (!places().length) return [];
    const C = SW.career;
    if (!C.on()) return stock().map(key => (GLIDERS[key] ? { id: key, key, wing: null, name: GLIDERS[key].name } : null));
    const alpha = C.current().glider === 'alpha'; // (a school day on the training glider)
    return C.boxes().map(id => {
      if (!id) return null;
      return alpha
        ? { id, key: 'alpha', wing: 'alpha', name: 'The school\u2019s Alpha' }
        : { id, key: C.WINGS[id].GL, wing: id, name: C.WINGS[id].name };
    });
  }
  const flown = () => (SW.career.on() ? SW.career.look().fly : GL.key),
    isOut = i => !!holds[i] && SW.fullDay.setUp().includes(holds[i].id),
    isFlown = i => !!holds[i] && holds[i].id === flown(),
    // the box in front of which the glider you fly stands, or -1: it is by the ramp
    flownAt = () => holds.findIndex((h, i) => isFlown(i) && (isOut(i) || out[i] > 0));
  // May you fly the glider of box i? In a competition that has begun only the one you entered with
  const mayFly = i => (SW.career.on() ? SW.career.mayFly(holds[i].id) : gliderOK(holds[i].id));

  /* ---------- Taking them out, putting them away ---------- */
  function setUp(i, on) {
    const { id } = holds[i],
      others = SW.fullDay.setUp().filter(q => q !== id);
    SW.fullDay.keepSetUp(on ? [...others, id] : others);
    if (on) {
      setupStages.packed(id); // (it comes out in its bag)
      fly(i);
    }
    setupArea.refit();
    beep(on ? 440 : 330, 0.08, 0.1);
  }
  // From now on you fly the glider of box i, if you may
  function fly(i) {
    if (isFlown(i) || !mayFly(i)) return;
    const { id } = holds[i];
    if (SW.career.on()) {
      SW.career.flyWith(id);
      SW.careerUi.refit();
      return;
    }
    applyGlider(id);
    SW.fullDay.keepHour();
    SW.fullDay.begin(); // (the other pilots of a Daily comp fly copies of your glider)
    setupArea.refit();
  }
  const busy = i => typeof i === 'number' && i >= 0 && out[i] !== (isOut(i) ? 1 : 0); // (-1: the shop; words: something for sale)

  /* ---------- Where they stand ---------- */
  function arrive() {
    from = null;
    read();
    holds.forEach((h, i) => (out[i] = isOut(i) ? 1 : 0));
  }
  // You bought or sold a glider: the boxes hold what you have now
  function read() {
    const now = SW.career.on() ? SW.career.look() : stock().join();
    if (now === from) return;
    from = now;
    const before = holds;
    holds = contents();
    const stay = SW.fullDay.setUp().filter(id => holds.some(h => h && h.id === id)); // (one that you sold is gone)
    if (stay.length < SW.fullDay.setUp().length) SW.fullDay.keepSetUp(stay);
    holds.forEach((h, i) => {
      if ((h && h.id) !== (before[i] && before[i].id)) out[i] = isOut(i) ? 1 : 0;
    });
  }
  function spot() {
    read();
    const i = flownAt();
    return i < 0 ? E.world.setup.glider : places()[i].glider;
  }
  const sizes = {}; // glider -> the scale of its rig
  const sizeOf = key => sizes[key] || (sizes[key] = sizeRig(GLIDERS[key], new V3()));
  /* The gliders that stand at the set-up area: those out of a box, and the one you fly where it waits by the ramp.
     { id, key, name, box (its number, -1: by the ramp), at: { x, z, yaw }, out (0 in the box .. 1 in its place), yours } */
  function present() {
    read();
    const list = [];
    holds.forEach((h, i) => {
      if (h && (isOut(i) || out[i] > 0))
        list.push({ id: h.id, key: h.key, name: h.name, box: i, at: places()[i].glider, out: out[i], yours: isFlown(i) });
    });
    if (!list.some(g => g.yours))
      list.push({ id: flown(), key: GL.key, name: GL.name, box: -1, at: E.world.setup.glider, out: 1, yours: true });
    return list;
  }
  // On the way out of box i: how far from its place in front of it the glider still is, { x, y, z } m
  function way(i) {
    const b = places()[i],
      left = 1 - U.smooth(0.15, 0.95, out[i]),
      deep = b.half[1] - FOLDED.in, // m from the middle of the box toward its door
      x = b.x - Math.sin(b.yaw) * deep,
      z = b.z - Math.cos(b.yaw) * deep;
    return {
      x: (x - b.glider.x) * left,
      y: (E.gridH(x, z) - E.gridH(b.glider.x, b.glider.z) + 0.4) * left,
      z: (z - b.glider.z) * left
    };
  }
  const standing = () => places().flatMap((b, i) => (isOut(i) ? [{ ...b.glider, k: sizeOf(holds[i].key) }] : []));

  /* ---------- Coming out ---------- */
  const _pos = new V3(),
    _q = new THREE.Quaternion(),
    _in = new V3(),
    _flat = new THREE.Quaternion(),
    _size = { across: 1, tall: 1 };
  /* The glider of box i at out[i]: the doors open, it slides out folded, nose first, and unfolds as it rises to stand on its bar and keel.
     Sets _pos, _q and _size. Returns how far the doors are open, 0..1. */
  function pose(i) {
    const k = out[i],
      b = places()[i],
      slid = U.smooth(0.15, 0.55, k),
      open = U.smooth(0.5, 1, k);
    if (holds[i]) {
      SW.parked.rest(b.glider, sizeOf(holds[i].key), _pos, _q, holds[i].key);
      if (open < 1) {
        const far = lerp(-FOLDED.in, FOLDED.out, slid); // m in front of the door
        _in.set(b.x - Math.sin(b.yaw) * (b.half[1] + far), 0, b.z - Math.cos(b.yaw) * (b.half[1] + far));
        _in.y = E.gridH(_in.x, _in.z) + FOLDED.up;
        _pos.lerpVectors(_in, _pos, open);
        _q.copy(_flat.setFromAxisAngle(AY, b.yaw).slerp(_q, open));
      }
    }
    _size.across = lerp(FOLDED.across, 1, open);
    _size.tall = lerp(FOLDED.tall, 1, open);
    return U.smooth(0, 0.2, k);
  }
  function move(dt) {
    places().forEach((b, i) => {
      const to = isOut(i) ? 1 : 0;
      if (out[i] !== to) {
        out[i] = to ? Math.min(1, out[i] + dt / SHOW_S) : Math.max(0, out[i] - dt / SHOW_S);
        if (!out[i] && isFlown(i)) setupArea.park(); // (it is back in the box: the one you fly waits by the ramp again)
      }
      const doors = pose(i),
        yours = isFlown(i) && atSetup;
      for (const d of b.doors) d.rotation.y = d.userData.shut - d.userData.side * doors * DOOR;
      if (out[i] > 0 && yours) {
        glider.position.copy(_pos);
        glider.quaternion.copy(_q);
        glider.scale.set(_size.across, _size.tall, 1);
        if (out[i] < 1) {
          gShadow.mS.position.copy(shadowUnder(_pos));
          gShadow.mS.scale.x *= _size.across;
        }
      }
      if (out[i] > 0 && holds[i] && !isFlown(i)) {
        SW.parked.dress(i, holds[i]);
        SW.parked.place(i, _pos, _q, _size);
      } else SW.parked.hide(i);
    });
  }

  /* ---------- What you point at ---------- */
  const ray = new THREE.Ray(),
    _hit = new V3(),
    _o = new V3(),
    _d = new V3();
  // How far along the ray it enters the box b, or Infinity
  function toBox({ x, z, yaw, half, high }) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      into = (v, w, px, pz) => w.set((v.x - px) * c - (v.z - pz) * s, v.y, (v.x - px) * s + (v.z - pz) * c); // the box's own frame
    into(ray.origin, _o, x, z).y -= E.gridH(x, z);
    into(ray.direction, _d, 0, 0);
    let near = 0,
      far = Infinity;
    for (const [axis, least, most] of [
      ['x', -half[0], half[0]],
      ['y', 0, high],
      ['z', -half[1], half[1]]
    ]) {
      const a = (least - _o[axis]) / _d[axis],
        b = (most - _o[axis]) / _d[axis];
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
    }
    return near < far ? near : Infinity;
  }
  // The same for the glider in front of box i: its sail, its control frame, or `slack` m round its middle
  const CORNERS = { nose: [0, -0.05, -2.45], left: [-5.3, -0.16, 0.5], right: [5.3, -0.16, 0.5], tail: [0, 0.1, 0.95], top: [0, 0, -0.5] },
    FACES = [
      ['nose', 'left', 'tail'],
      ['nose', 'tail', 'right'],
      ['top', 'barL', 'barR']
    ],
    at = {};
  for (const name of [...Object.keys(CORNERS), 'barL', 'barR']) at[name] = new V3();
  function toGlider(i, slack) {
    pose(i);
    for (const name in CORNERS) at[name].set(...CORNERS[name]);
    at.barL.copy(FRAME.BL);
    at.barR.copy(FRAME.BR);
    for (const v of Object.values(at)) v.multiply(sizeOf(holds[i].key)).applyQuaternion(_q).add(_pos);
    let near = Infinity;
    for (const [a, b, c] of FACES)
      if (ray.intersectTriangle(at[a], at[b], at[c], false, _hit)) near = Math.min(near, _hit.distanceTo(ray.origin));
    const middle = at.top.lerp(at.barL.lerp(at.barR, 0.5), 0.3);
    return near < Infinity || ray.distanceToPoint(middle) > slack ? near : middle.distanceTo(ray.origin);
  }
  // Is there a wall within `far` m along the ray?
  function walled(far) {
    for (let d = 0.5; d < far - 0.4;) {
      const clear = E.boxClear(ray.at(d, _hit));
      if (clear < 0.05) return true;
      d += clamp(clear, 0.15, 8);
    }
    return false;
  }
  // What is at (x, y) of the picture (-1..1, the middle is 0, 0) within `reach` m: { what: 'box', 'glider' or 'shop', i: which box }, or null
  function pointed(x, y, reach, slack) {
    ray.origin.copy(camera.position);
    ray.direction.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
    let best = null,
      near = reach;
    const see = (what, i, far) => {
      if (far < near) [best, near] = [{ what, i }, far];
    };
    const { shop } = E.world.setup;
    if (shop) see('shop', -1, toBox(shop));
    if (SW.vanHome.on()) see('van', -1, toBox(E.world.setup.van));
    places().forEach((b, i) => {
      see('box', i, toBox(b));
      if (isOut(i) && !setupStages.bagged(holds[i].id)) see('glider', i, toGlider(i, slack));
    });
    for (const p of SW.setupPilots.spots()) see('pilot', p.name, toPilot(p));
    const mine = setupStages.pointed(ray, near);
    // (a pilot who stands in front of a bag comes first)
    if (mine && mine.far < near && !walled(mine.far - 0.8)) return mine;
    // (the posters and the gear lie close to the office's walls: the look for a wall in the way stops short of them)
    const sale = SW.setupShop.pointed(ray, near);
    if (sale && !walled(sale.far - 0.8)) return sale;
    return best && !walled(near) ? best : null;
  }
  // How far along the ray a pilot is (an upright post round them), or Infinity
  function toPilot({ x, z, y }) {
    const { origin: o, direction: d } = ray,
      level = d.x * d.x + d.z * d.z,
      t = level ? ((x - o.x) * d.x + (z - o.z) * d.z) / level : 0,
      up = o.y + d.y * t - y;
    return t > 0 && Math.hypot(o.x + d.x * t - x, o.z + d.z * t - z) < 0.8 && up > -0.4 && up < 2.3 ? t : Infinity;
  }
  // The same at a place of the page (px), which the picture fills
  const pointedOnPage = (px, py) => pointed((px / window.innerWidth) * 2 - 1, 1 - (py / window.innerHeight) * 2, FAR, 0.6);

  /* ---------- Pressing ---------- */
  // What a press on it does: { words, name, go } (go: none when there is nothing to do)
  function offer({ what, i }) {
    if (what === 'stage') return setupStages.offer(i);
    if (what === 'ad' || what === 'good') return SW.setupShop.offer(what, i);
    if (what === 'pilot')
      return { words: SW.setupPilots.talking() === i ? 'NEXT' : 'TALK', name: SW.setupPilots.title(i), go: () => SW.setupPilots.talk(i) };
    if (what === 'van') return { words: 'GO IN', name: 'Your van', go: SW.vanHome.enter };
    if (what === 'shop') return { words: 'WORKSHOP', name: 'Set up your glider', go: () => SW.workshop.open() };
    const glider = holds[i],
      box = `${places()[i].name} box`;
    if (!glider) return { words: 'EMPTY', name: `The ${box}` };
    const { name } = glider,
      // (one that stands set up is broken down first: ui/setup-stages.js)
      away = note =>
        setupStages.canBreakDown(glider.id)
          ? { words: 'BREAK DOWN', name: `${name}, ${note}`, go: () => setupStages.breakDown(glider.id) }
          : { words: 'PUT AWAY', name: `${name}, ${note}`, go: () => setUp(i, false) };
    if (what === 'box') {
      if (!isOut(i)) return { words: 'SET UP', name: `${name}, ${box}`, go: () => setUp(i, true) };
      return setupStages.downing(glider.id) ? setupStages.offer(glider.id) : away(box);
    }
    if (isFlown(i)) return away('the one you fly');
    return mayFly(i) ? { words: 'FLY THIS ONE', name, go: () => fly(i) } : away('not flown in this competition');
  }
  // (a set-up area without boxes still has pilots to talk to, and your glider to set up)
  const here = () =>
    state === 'setup' &&
    !SW.vanHome.inside() &&
    !SW.careerUi.open() &&
    (places().length > 0 || SW.setupPilots.spots().length > 0 || setupStages.active());
  function use(target) {
    if (!target || !here() || (target.what !== 'stage' && busy(target.i))) return;
    const { go } = offer(target);
    if (go) go();
  }
  // (a tap past an open poster pins it back, and does nothing else)
  // While a pilot talks, a tap anywhere on the picture goes on with them; a tap on another pilot turns to that one
  function tap(px, py) {
    if (!here() || SW.setupShop.pinBack()) return;
    const on = pointedOnPage(px, py);
    if (SW.setupPilots.talking() && !(on && on.what === 'pilot')) SW.setupPilots.next();
    else use(on);
  }

  let mouse = null, // where the mouse is on the picture: [x, y] of the page
    held = false, // it is on the button: that goes on being about the same thing
    target = null;
  const press = () => use(target);
  // Is there something to press, on the button at the bottom?
  const offers = () => !chip.hidden && !chip.disabled;
  // The controller's A: what the button says, or the next line of the pilot who talks. False if it is free for something else
  function take() {
    if (!here()) return false;
    if (SW.setupPilots.talking() && !(target && target.what === 'pilot')) return (SW.setupPilots.next(), true);
    if (!offers()) return false;
    press();
    return true;
  }
  canvas.addEventListener('pointermove', e => (mouse = e.pointerType === 'mouse' ? [e.clientX, e.clientY] : null));
  canvas.addEventListener('pointerleave', () => (mouse = null));
  chip.addEventListener('pointerenter', e => (held = e.pointerType === 'mouse'));
  chip.addEventListener('pointerleave', () => (held = false));
  chip.addEventListener('click', press);

  const write = (el, text) => {
    if (el.textContent !== text) el.textContent = text;
  };
  function draw() {
    const on = here();
    let pointing = false;
    if (!on) target = null;
    else if (!held || !target) {
      const under = mouse && camLook.id === null ? pointedOnPage(...mouse) : null;
      pointing = !!under;
      // (with your glider still to set up, the next step is always on offer)
      target = under || pointed(0, 0, REACH, 1.4) || setupStages.waiting();
    }
    canvas.style.cursor = pointing ? 'pointer' : '';
    chip.hidden = !target || (target.what !== 'stage' && busy(target.i));
    if (chip.hidden) return void (held = false);
    const { words, name, go } = offer(target);
    write(chipDo, words);
    write(chipWhat, name);
    write(chipKey, !go ? '' : pad.on ? 'A' : coarseUI() ? '' : 'G');
    chip.disabled = !go;
  }

  let shown = false; // something of all this is on the screen
  function frame(dt) {
    glider.scale.set(1, 1, 1);
    if (!SW.day.on || !(E.world && E.world.setup)) {
      if (!shown) return;
      shown = false;
      out.fill(0);
      holds = [];
      from = null;
    } else {
      shown = true;
      read();
    }
    move(state === 'setup' ? dt : 0);
    draw();
  }
  return { arrive, spot, standing, present, way, sizeOf, frame, tap, press, offers, take, pointed, offer, holds: () => holds, out };
})();
