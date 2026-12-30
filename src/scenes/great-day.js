/* The scene of a great flying day at Lookout: you stand in the set-up area between two gliders that are ready to go, three pilots hang in the ridge lift over
   the launch, and a fourth on a Litespeed dives down the ramp, loops, does two wingovers and flies away along the ridge. It shows a new pilot what a good
   day looks like. You only watch: nobody flies here, and nothing of it is scored or saved.

     SW.greatDay.open({ back })   shows it, once the map is there. back: what happens when you leave; none: the main menu
     SW.greatDay.close()          leaves it, as BACK, Esc and the controller's B do
     SW.greatDay.frame(t, dt)     one picture (app/main-loop.js), while state is 'show'
     SW.greatDay.restart()        from the start
   Where to watch it now: the DEV screen, GREAT FLYING DAY. Career mode does not use it yet.

   How it works. Everything is a function of one clock (now, s): who flies where is in scenes/show-flights.js, where you walk and look is WALK and LOOKS here.
   So it is the same every time. When the stunt pilot is out of sight (LAP) he comes round again, for as long as you watch; the three in the lift never stop.
   The four pilots are the models of the other pilots in competitions (modes/rivals.js), the two that stand there are those of your own gliders at the storage
   boxes (render/parked-gliders.js). So the scene adds no models of its own, and the next flight dresses them again for itself (resetRun).

   To change: HOUR the light, STANDING the gliders that stand there, WALK your way, LOOKS what you look at and when.
   Pictures of it: tests/playtest/great-day.cjs. Test: tests/great-day.cjs.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html. Before input/devices.js, because its keys go first.
   Uses: scenes/show-flights.js, app/run-state.js, app/still-menu.js, ui/menus.js (ensureWorld, switchWorld), ui/scoreboard-ui.js (toMenu), modes/rivals.js, render/glider-model.js,
     render/parked-gliders.js, render/ground-shadow.js, render/streamer.js, render/camera.js, render/day-light.js, sim/launch.js (the wind at the windsock), sim/wind.js,
     sim/day.js, audio/audio.js, app/shared.js, util/util.js, THREE (three.js r128, loaded from index.html).
   Used by: app/main-loop.js, input/devices.js, audio/music.js, dev/dev-tools.js. */
SW.greatDay = (() => {
  'use strict';
  const { showFlights } = SW,
    { lerp, smooth, clamp } = SW.util,
    RAD = Math.PI / 180;

  /* ---------- What is in it ---------- */
  const HOUR = 16.6, // the time of day (sim/day.js): 4:36 PM
    WIND = 2, // the wind level that the windsock and the streamers show
    LAP = 70, // s from one dive down the ramp to the next
    EYE = 1.7; // m
  // Places are x and z in metres from the middle of the ramp's red line, z back toward the road. turn: rad to the left
  const STANDING = [
    { key: 'rx', wing: 'usedRx', x: -26.4, z: 9.8, turn: -0.06 },
    { key: 'falcon', wing: 'falcon', x: -20.3, z: 17.6, turn: 0.1 }
  ];
  /* You stand still at first, then stroll between the two gliders to the fence beside the ramp. from, to: s; along: [x, z] where it begins, the corner that it
     bends round, and where it ends. */
  const WALK = {
    from: 4,
    to: 13,
    along: [
      [-29.6, 22.6],
      [-26.6, 12],
      [-17.6, 5.3]
    ]
  };
  /* What you look at. at: s of the lap from when on; over: s that the eyes take to get there; what: 'launch' (the whole place, at first), 'near' or 'far' (one
     or two of the pilots in the lift), 'stunt'; fov: degrees up and down, none: as close as the stunt pilot's distance asks for.
     Only the first lap has the ones with `once`. */
  const LOOKS = [
    { at: -10, over: 1, what: 'far', fov: 56 }, // (from the lap before)
    { at: 0, over: 0, what: 'launch', fov: 64, once: true },
    { at: 5.2, over: 3.6, what: 'far', fov: 56 },
    { at: 10.2, over: 2.4, what: 'stunt' },
    { at: 46, over: 6, what: 'near', fov: 52 },
    { at: 56, over: 7, what: 'far', fov: 56 }
  ];
  const SPAN = 10, // m: a glider
    CLOSE = { share: 0.26, least: 25, most: 56 }; // the share of the picture's width or height that the stunt pilot fills, and the field of view for it (deg)

  /* ---------- Getting ready ---------- */
  const page = $('show'),
    lip = new V3(); // the middle of the red line: every place above is from here
  let stunt = null, // his flight, worked out once
    now = 0, // s
    leave = null,
    before = null, // what to put back
    shadow = null; // the stunt pilot's, soft, on the ground
  const fliers = []; // the four who fly: { mesh, pose }

  function open({ back = null } = {}) {
    if (state === 'show' || state === 'loading') return;
    before = { world: worldKey, wind: wind.level };
    leave = back;
    if (worldKey !== 'lookout') switchWorld('lookout');
    ensureWorld(begin, () => {
      restore();
      menu.hidden = false;
    });
  }
  function begin() {
    resetRun();
    for (const el of [menu, result, pauseMenu, hud, $('devScreen')]) el.hidden = true;
    page.hidden = false;
    state = 'show';
    E.setMode('free'); // (no turnpoints in the picture)
    SW.day.start(HOUR);
    setWind(WIND);
    wind.dayCross = wind.dayOff = 0;
    const { x, zEnd } = E.world.ramp;
    lip.set(x, E.groundAt(x, zEnd + 0.05), zEnd);
    stunt = stunt || showFlights.stunt();
    glider.visible = false; // (nobody flies yours)
    dress();
    restart();
    stillMenu.wake();
  }
  function dress() {
    fliers.length = 0;
    ['rx', ...showFlights.parked.map(p => p.glider)].forEach((key, i) => {
      const { mesh } = SW.rivals.list[i];
      styleCopy(mesh, key);
      mesh.visible = true;
      tagOf(mesh).visible = false;
      fliers.push({ mesh, pose: showFlights.pose() });
    });
    castShadows(fliers[0].mesh, SW.gfx.quality === 'high'); // (a true shadow races down the ramp with him, where the graphics have those)
    if (!shadow) scene.add((shadow = gShadow.forParked()));
    const size = new V3(),
      pos = new V3(),
      q = new THREE.Quaternion();
    STANDING.forEach(({ key, wing, x, z, turn }, i) => {
      sizeRig(GLIDERS[key], size);
      SW.parked.rest({ x: lip.x + x, z: lip.z + z, yaw: turn }, size, pos, q, key);
      SW.parked.dress(i, { key, wing });
      stands[i] = { pos: pos.clone(), q: q.clone() };
    });
  }
  const stands = [],
    tagOf = mesh => mesh.children.find(o => o.isSprite),
    castShadows = (mesh, on) => mesh.traverse(o => o.isMesh && (o.castShadow = on));
  function restart() {
    now = 0;
    camLook.id = null;
    camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0;
  }

  /* ---------- Leaving ---------- */
  function close() {
    if (state !== 'show') return;
    page.hidden = true;
    for (const { mesh } of fliers) {
      mesh.visible = false;
      tagOf(mesh).visible = true;
    }
    castShadows(fliers[0].mesh, false);
    shadow.visible = false;
    STANDING.forEach((_, i) => SW.parked.hide(i));
    glider.visible = true;
    restore();
    if (leave) {
      state = 'menu';
      resetRun();
      leave();
    } else toMenu();
  }
  function restore() {
    setWind(before.wind);
    if (E.world) E.setMode(mode);
    if (worldKey !== before.world) switchWorld(before.world);
  }

  /* ---------- Those who fly ---------- */
  // s on the stunt pilot's own clock, where 0 is the top of the ramp
  const stuntTime = () => stunt.from + (now % LAP),
    _down = new V3(),
    _tilt = new THREE.Quaternion();
  function hang({ mesh, pose }, dt) {
    const { p, q } = pose;
    mesh.position.set(lip.x + p[0], lip.y + p[1], lip.z + p[2]);
    mesh.quaternion.set(q[0], q[1], q[2], q[3]).normalize();
    SW.rivals.posePilot(mesh, { up: 0, speed: 0, flying: true, hang: pose }, dt);
  }
  function moveAll(dt) {
    const [first, ...others] = fliers,
      t = stuntTime();
    first.mesh.visible = t < stunt.to;
    stunt.at(t, first.pose);
    hang(first, dt);
    others.forEach((f, i) => {
      showFlights.parked[i].at(now, f.pose);
      hang(f, dt);
    });
    stands.forEach(({ pos, q }, i) => SW.parked.place(i, pos, q, { across: 1, tall: 1 }));
    dropShadow(first);
  }
  // His soft shadow on the ground under him, lying on the slope as it is there
  function dropShadow({ mesh, pose }) {
    const high = mesh.position.y - E.groundAt(mesh.position.x, mesh.position.z),
      dark = mesh.visible ? gShadow.dark * smooth(32, 3, high) : 0;
    shadow.visible = dark > 0.01;
    if (!shadow.visible) return;
    const at = shadowUnder(mesh.position),
      ground = (x, z) => E.groundAt(at.x + x, at.z + z),
      size = mesh.getObjectByName('rig').scale;
    shadow.position.copy(at);
    _down.set(ground(-1.5, 0) - ground(1.5, 0), 3, ground(0, -1.5) - ground(0, 1.5)).normalize();
    shadow.quaternion.setFromUnitVectors(AY, _down);
    const { q } = pose;
    shadow.quaternion.multiply(_tilt.setFromAxisAngle(AY, Math.atan2(2 * (q[3] * q[1] + q[0] * q[2]), 1 - 2 * (q[1] ** 2 + q[0] ** 2))));
    const grow = 1 + high / 35;
    shadow.scale.set(2 * SPAN_HALF * size.x * grow, 1, SHADOW_LONG * size.z * grow);
    shadow.material.opacity = dark;
  }
  const SPAN_HALF = 5.3; // m, for a rig as built

  /* ---------- Your eyes ---------- */
  const eye = new V3(),
    seen = new V3();
  function stand() {
    const k = now < LAP ? smooth(WALK.from, WALK.to, now) : 1,
      [a, b, c] = WALK.along,
      on = i => (1 - k) ** 2 * a[i] + 2 * k * (1 - k) * b[i] + k ** 2 * c[i],
      x = lip.x + on(0),
      z = lip.z + on(1);
    eye.set(x, E.groundAt(x, z) + EYE, z);
  }
  // Which way (yaw: rad to the right of straight out, up: rad) and how wide (fov) you look for one of LOOKS
  function view({ what, fov }) {
    const [first, right, farRight, over] = fliers.map(f => f.mesh.position);
    if (what === 'launch') {
      // slowly from the glider ahead to the one on the right; a phone held upright shows less at once, so there the eyes go farther
      const [a, b] = camera.aspect < 1 ? [-2, 46] : [12, 22];
      return { yaw: lerp(a, b, smooth(0.5, 6, now)) * RAD, up: 11 * RAD, fov };
    }
    if (what === 'near') seen.copy(over);
    else if (what === 'far') seen.lerpVectors(right, farRight, 0.5);
    else seen.copy(first);
    seen.sub(eye);
    const far = seen.length(),
      low = what === 'stunt' ? 0 : 5 * RAD; // (the ones in the lift stand a little over the middle, with the valley under them)
    const look = { yaw: Math.atan2(seen.x, -seen.z), up: Math.asin(seen.y / far) - low, fov };
    if (!fov) {
      // On a phone held upright the width is what counts
      const most = Math.min(1, camera.aspect);
      look.fov = clamp((2 * Math.atan(SPAN / (2 * CLOSE.share * most * far))) / RAD, CLOSE.least / Math.sqrt(most), CLOSE.most);
    }
    return look;
  }
  const near = a => Math.atan2(Math.sin(a), Math.cos(a)); // an angle, brought into -PI..PI
  function looking() {
    const t = now % LAP,
      list = LOOKS.filter(l => !l.once || now < LAP);
    let i = list.length - 1;
    while (list[i].at > t) i--;
    // from the look before this one, while the eyes are still under way
    const to = view(list[i]),
      k = list[i].over ? smooth(0, list[i].over, t - list[i].at) : 1;
    if (k === 1 || !i) return to;
    const from = view(list[i - 1]);
    return { yaw: from.yaw + near(to.yaw - from.yaw) * k, up: lerp(from.up, to.up, k), fov: lerp(from.fov, to.fov, k) };
  }
  const DRAG = { yaw: 140 * RAD, up: 60 * RAD, down: 40 * RAD }; // how far a drag turns your head; let go, and you look on
  function look(dt) {
    updateLook(dt, DRAG);
    const { yaw, up, fov } = looking(),
      a = yaw + camLook.yawS,
      b = clamp(up + camLook.pitS, -80 * RAD, 80 * RAD);
    camera.up.copy(AY);
    camera.position.copy(eye);
    camera.lookAt(seen.set(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)).add(eye));
    const closest = SW.FEAT.logDepth ? 0.3 : 0.5; // m
    if (Math.abs(camera.fov - fov) > 0.01 || camera.near !== closest) {
      camera.fov = fov;
      camera.near = closest;
      camera.updateProjectionMatrix();
    }
  }

  /* ---------- One picture ---------- */
  function frame(t, dt) {
    now += dt;
    wind.t += dt;
    E.update(dt, dt);
    updateLaunchWind(dt);
    updateGroundShadow(); // (how dark shadows are now)
    gShadow.mS.visible = gShadow.mB.visible = false;
    stand();
    moveAll(dt);
    look(dt);
    SW.dayLight.frame();
    updateSun();
    updateStreamer(t / 1000);
    sound(dt);
    SW.gfx.render();
  }
  // The wind where you stand, and the rush of the stunt pilot as he comes past
  function sound(dt) {
    if (!ac) return;
    SW.music.sync();
    SW.feedback.frame(state);
    const [{ mesh, pose }] = fliers,
      far = mesh.visible ? mesh.position.distanceTo(eye) : 999,
      close = smooth(70, 12, far);
    SW.audio.update({ flying: true, v: lerp(12, 1.15 * pose.v, close), prox: lerp(25, 6, smooth(34, 14, far)), push: 0, dt });
  }

  $('btnShowBack').addEventListener('click', close);
  $('btnShowAgain').addEventListener('click', restart);
  // The game's keys mean nothing here; Tab and Enter still move to the buttons and press them
  window.addEventListener(
    'keydown',
    e => {
      if (state !== 'show') return;
      e.stopImmediatePropagation();
      if (e.code === 'Escape') close();
    },
    true
  );
  return {
    open,
    close,
    restart,
    frame,
    // The controller, once a picture (input/devices.js): B or Start leaves, A shows it again
    pad(press) {
      if (state !== 'show') return false;
      if (press[1] || press[9]) close();
      else if (press[0]) restart();
      return true;
    },
    // (for tests and pictures: the clock, and where everybody is)
    get now() {
      return now;
    },
    set now(s) {
      now = s;
    },
    fliers,
    lip,
    LAP
  };
})();
