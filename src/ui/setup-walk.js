/* Walking around the set-up area (src/ui/setup-area.js): where you stand there and which way you face, the virtual joystick of touch screens,
   and what stands in your way.

   W A S D, the controller's left stick and the joystick walk, the way you face. The arrow keys left and right and the right stick turn you,
   up and down look up and down. A drag turns your head, and where you let go is the way you face from then on.
   Walking is a waddle: the view rocks from foot to foot and bounces with each step, in time with the ground you cover.

     reset()    back to the place the world gives, facing the valley (each time you arrive at the set-up area)
     put(x, z, heading)  stand there instead (out of the van: ui/van-home.js)
     refresh()  the gliders there have moved (ui/glider-boxes.js): walk round them where they are now. If one is set up where you stand, you step aside
     update()   once a frame, before the camera is placed
     free(x, z, from)  can you step there from `from`? (for tests)
     footprint, inGlider   the ground a parked glider takes, and whether a place is on it
     at         { x, z, heading }: where you stand (world m) and which way you face (rad clockwise from straight out over the valley)
     sway       { side, up, roll }: the waddle, for the camera: m to your right, m up, rad leaning to your right. All 0 standing still
   To change it: how fast you walk is SPEED, the waddle STRIDE, SWAY, BOUNCE and ROLL, how close you come to things BODY. Where you can go is `setup.walk` in the world's file
   (world/worlds/lookout.js): the strip from the drop to the road, and the fence. Buildings and trees stop you by themselves.
   The looks: "Walking at the set-up area" in styles.css; the joystick and the hint are in index.html (#setup).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: input/input-state.js, input/devices.js, render/camera.js, render/glider-model.js, ui/glider-boxes.js, app/run-state.js, app/shared.js.
   Used by: ui/setup-area.js, modes/pilot-gliders.js. */
'use strict';
const setupWalk = (() => {
  const SPEED = 6, // m/s at a full push
    TURN = 1.8, // rad/s with the keys or the right stick
    TILT = 0.7, // up and down with them: of the look range a second (camLook.pit)
    BODY = 0.35, // m: your half width
    STEEP = 0.9, // the steepest step: m up or down for each m
    DEAD = 0.12, // of the joystick's throw: a resting thumb does not walk
    STRIDE = 2.1, // m a step (some 3 steps a second at a full push)
    SWAY = 0.09, // m: how far you shift over each foot
    BOUNCE = 0.11, // m: how high you come up between footfalls
    ROLL = 3.5 * DEG; // how far you lean over each foot
  const stick = $('walkStick'),
    knob = stick.firstElementChild,
    hint = $('walkHint'),
    at = { x: 0, z: 0, heading: 0 },
    sway = { side: 0, up: 0, roll: 0 },
    calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)'), // (asked for less motion: you glide)
    probe = new V3(),
    hasTouch = navigator.maxTouchPoints > 0 || !!(window.matchMedia && matchMedia('(any-pointer:coarse)').matches),
    thumb = { id: null, x: 0, y: 0 }; // the finger on the joystick, and its push: x right, y ahead, each -1..1

  /* ---------- What stands in your way ---------- */
  // A glider on the ground takes the triangle under its sail: nose and wing tips, in its own frame (x right, z back).
  const NOSE = -2.4,
    TIP = [5, 1];
  function footprint(x, z, yaw, k = { x: 1, z: 1 }) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    return [
      [0, NOSE],
      [-TIP[0], TIP[1]],
      [TIP[0], TIP[1]]
    ].map(([px, pz]) => [x + c * px * k.x + s * pz * k.z, z - s * px * k.x + c * pz * k.z]);
  }
  // How far (x, z) is from the line between a and b, m
  function toLine(x, z, a, b) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
    return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
  }
  const sideOf = (x, z, a, b) => (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]);
  function inGlider(x, z, [a, b, c]) {
    const s = [sideOf(x, z, a, b), sideOf(x, z, b, c), sideOf(x, z, c, a)];
    if (s.every(v => v > 0) || s.every(v => v < 0)) return true;
    return Math.min(toLine(x, z, a, b), toLine(x, z, b, c), toLine(x, z, c, a)) < BODY;
  }
  let gliders = [], // yours and those in front of the storage boxes (ui/glider-boxes.js)
    aside = null; // [x, z]: where you step to, out of the way of a glider that is set up
  // Can you step from `from` (where you are) to (x, z)?
  function free(x, z, from = at) {
    const { walk } = E.world.setup;
    if (x < walk.x[0] || x > walk.x[1] || z < walk.edge(x) || z > walk.back(x)) return false;
    const y = E.groundAt(x, z);
    if (Math.abs(y - E.groundAt(from.x, from.z)) > STEEP * Math.hypot(x - from.x, z - from.z) + 0.02) return false;
    probe.set(x, y + 1, z);
    if (E.boxClear(probe) < BODY || E.treeClear(probe) < BODY) return false;
    if (walk.fences.some(([a, b]) => toLine(x, z, a, b) < BODY)) return false;
    return !SW.setupPilots.blocks(x, z, from) && !SW.pilotGliders.blocks(x, z, from) && !gliders.some(g => inGlider(x, z, g));
  }
  // The nearest place where you can stand, looked for in rings round you
  function clearPlace() {
    for (let far = 0.25; far < 12; far += 0.25)
      for (let i = 0; i < 24; i++) {
        const x = at.x + far * Math.sin((i * Math.PI) / 12),
          z = at.z + far * Math.cos((i * Math.PI) / 12);
        if (free(x, z, { x, z })) return [x, z];
      }
    return null;
  }
  function stepAside(dt) {
    const dx = aside[0] - at.x,
      dz = aside[1] - at.z,
      far = Math.hypot(dx, dz),
      part = Math.min(1, (SPEED * 1.5 * dt) / Math.max(far, 0.01));
    at.x += dx * part;
    at.z += dz * part;
    if (part === 1) aside = null;
  }
  // Ahead and across are pushes of -1..1. Along something in your way you slide.
  function step(dt, ahead, across) {
    const push = Math.hypot(ahead, across);
    if (!push) return;
    const far = (SPEED * dt) / Math.max(1, push),
      way = at.heading + camLook.yawS,
      dx = (Math.sin(way) * ahead + Math.cos(way) * across) * far,
      dz = (-Math.cos(way) * ahead + Math.sin(way) * across) * far;
    if (free(at.x + dx, at.z + dz)) {
      at.x += dx;
      at.z += dz;
    } else if (free(at.x + dx, at.z)) at.x += dx;
    else if (free(at.x, at.z + dz)) at.z += dz;
  }

  /* ---------- The joystick ---------- */
  function setThumb(x, y) {
    const push = Math.hypot(x, y),
      k = push > 1 ? 1 / push : 1;
    thumb.x = x * k;
    thumb.y = y * k;
    knob.style.transform = `translate(${thumb.x * 100}%, ${-thumb.y * 100}%)`;
  }
  function drop() {
    thumb.id = null;
    setThumb(0, 0);
  }
  function follow(e) {
    const r = stick.getBoundingClientRect(),
      half = r.width / 2 || 1;
    setThumb((e.clientX - r.left - half) / half, (r.top + half - e.clientY) / half);
  }
  stick.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (thumb.id !== null) return;
    thumb.id = e.pointerId;
    follow(e);
  });
  window.addEventListener('pointermove', e => {
    if (e.pointerId === thumb.id) follow(e);
  });
  for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, e => e.pointerId === thumb.id && drop());
  stick.addEventListener('contextmenu', e => e.preventDefault()); // (a long press)
  for (const t of ['blur', 'pagehide']) window.addEventListener(t, drop);
  document.addEventListener('visibilitychange', drop);

  /* ---------- The waddle ---------- */
  let phase = 0, // rad: half a turn each step
    swing = 0; // 0 standing still .. 1 waddling in full
  function waddle(dt, moved) {
    const going = moved > 0.001 && !(calm && calm.matches);
    swing += ((going ? Math.min(1, moved / (SPEED * dt * 0.5)) : 0) - swing) * (1 - Math.exp(-12 * dt));
    if (swing < 0.01 && !going) phase = swing = 0;
    else phase += (moved / STRIDE) * Math.PI;
    const foot = Math.sin(phase); // -1 on your left foot, +1 on your right
    sway.side = swing * SWAY * foot;
    sway.up = swing * BOUNCE * (Math.abs(foot) - 0.5);
    sway.roll = swing * ROLL * foot;
  }

  /* ---------- Each frame ---------- */
  function reset() {
    const { you } = E.world.setup;
    at.x = you.x;
    at.z = you.z;
    at.heading = you.look;
    refresh();
    drop();
    phase = swing = sway.side = sway.up = sway.roll = 0;
  }
  // Stand somewhere else: x, z (m) and the way you face
  function put(x, z, heading) {
    Object.assign(at, { x, z, heading });
    camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0;
    refresh();
    drop();
  }
  function refresh() {
    const yours = gliderBoxes.spot();
    gliders = [{ ...yours, k: rig.scale }, ...gliderBoxes.standing()].map(g => footprint(g.x, g.z, g.yaw, g.k));
    aside = gliders.some(g => inGlider(at.x, at.z, g)) ? clearPlace() : null;
  }
  const down = (a, b) => (keys[a] || keys[b] ? 1 : 0);
  const pushed = v => (Math.abs(v) < DEAD ? 0 : v);
  const write = text => {
    if (hint.textContent !== text) hint.textContent = text;
  };
  // range: how far a drag turns your head each way (as LOOK in render/camera.js)
  function update(dt, range) {
    stick.hidden = !hasTouch;
    hint.hidden = hasTouch && !pad.on;
    write(pad.on ? 'LEFT STICK WALKS' : 'W A S D WALKS \u00b7 ARROWS LOOK');
    if (state !== 'setup' || SW.careerUi.open()) return void (drop(), waddle(dt, 0)); // (a menu lies over the place)
    // a drag that has ended is the way you face from here on, so that you can turn all the way round
    if (camLook.id === null && camLook.yaw) {
      const turned = softLim(camLook.yaw * range.yaw * 1.25, range.yaw, range.yaw);
      at.heading += turned;
      camLook.yawS -= turned;
      camLook.yaw = 0;
    }
    const turn = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0) + (pad.on ? pad.rx : 0),
      tip = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0) - (pad.on ? pad.ry : 0);
    at.heading += turn * TURN * dt;
    camLook.pit = clamp(camLook.pit + tip * TILT * dt, -1.2, 1.2);
    const ahead = down('KeyW') - down('KeyS') - (pad.on ? pad.ly : 0) + pushed(thumb.y),
      across = down('KeyD') - down('KeyA') + (pad.on ? pad.lx : 0) + pushed(thumb.x);
    const { x, z } = at;
    if (aside) stepAside(dt);
    else step(dt, ahead, across);
    waddle(dt, Math.hypot(at.x - x, at.z - z));
  }
  return { at, sway, reset, put, refresh, update, free, footprint, inGlider };
})();
