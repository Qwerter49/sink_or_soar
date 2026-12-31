/* The scene of a great flying day at Lookout, some 30 s of film and then a dream you fly: you come to the set-up area, and Dusty (scenes/dusty.js) sees you, jumps, and says hello on a card. You close it, stand
   there by two gliders that are ready to go, and look up at three pilots who hang in the ridge lift over the launch. A fourth on a Litespeed glides in beside them, banks into a dive down the ramp, loops and flies straight out
   into the evening; you follow him out over the valley, the game's name comes up in the sky over him, and then you are him: you fly the Litespeed and try some tricks
   (scenes/dream-flight.js). Then you wake up in your van
   at sunrise, and Dusty stands there (without SW_FEATURES.vanHome he pops up in front of you in the air): on to the training hills, or, for a pilot who already has a rating, to the
   mountain. It shows a new pilot what a good day looks like. Nothing of it is scored or saved. SKIP during the film goes to the last picture and its card,
   with nothing flown.

     SW.greatDay.open({ skip, sleep, rated })   shows it, once the map is there. sleep: what comes after the night, once the scene is put away; none: the next
                                  lesson at the training hills. rated: what comes after the night for a pilot with a rating; with it, Dusty's last card asks
                                  and has a button for each, and one for an H3 rating,
                                  which asks which glider: rated(wing), wing: 'usedSport' or 'usedGecko' for an H3, none otherwise. skip: true: the button in the corner is SKIP and goes on to that card; none: it is BACK, to the main menu
     SW.greatDay.close()          the button in the corner, as Esc and the controller's B
     SW.greatDay.sleep()          the last card's first button: a fade to black, and on
     SW.greatDay.frame(t, dt)     one picture (app/main-loop.js), while state is 'show'
     SW.greatDay.restart()        from the start
   Where it shows: a new career opens with it (ui/career-ui.js fly). The DEV screen has it too, GREAT FLYING DAY.

   How it works. After Dusty's hello, which waits for you, everything is a function of one clock (now, s), so it is the same every time: who flies where is in scenes/show-flights.js, where you stand and
   look is worked out here. The stunt pilot has a clock of his own (stuntTime), which is 0 at the top of the ramp; the times below named "s of his" are on it.
   The view turns no more than it must: it looks where he is on average over a second or two (FOLLOW), and he moves about in the picture.
   The four pilots are the models of the other pilots in competitions (modes/rivals.js), the two that stand there are those of your own gliders at the storage
   boxes (render/parked-gliders.js). So the scene adds no models of its own, and the next flight dresses them again for itself (resetRun).

   To change: MEET and HELLO what Dusty does and says, HOURS the light, STANDING the gliders that stand there, STAND and OPENING the first view, FOLLOW how the view follows him, CHASE the flight out
   behind him, ENDING the last picture, WORDS when the name and the card come.
   Pictures of it: tests/playtest/great-day.cjs. Test: tests/great-day.cjs.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html. Before input/devices.js, because its keys go first.
   Uses: scenes/show-flights.js, scenes/dusty.js, app/run-state.js, app/still-menu.js, ui/menus.js (ensureWorld, switchWorld, SW.lessons.start), ui/scoreboard-ui.js (toMenu, SW.pilot),
     scenes/dream-flight.js, ui/van-home.js, modes/rivals.js, modes/lessons.js, render/glider-model.js, render/parked-gliders.js, render/ground-shadow.js, render/streamer.js, render/camera.js,
     render/day-light.js, sim/launch.js (the wind at the windsock), sim/wind.js, sim/day.js, audio/audio.js, input/devices.js (enableSensors), app/shared.js,
     util/util.js, THREE (three.js r128, loaded from index.html).
   Used by: app/main-loop.js, ui/career-ui.js, input/devices.js, audio/music.js, dev/dev-tools.js. */
SW.greatDay = (() => {
  'use strict';
  const { showFlights } = SW,
    { lerp, smooth, clamp } = SW.util,
    RAD = Math.PI / 180;

  /* ---------- What is in it ---------- */
  const HOURS = { from: 18.4, to: 19.45, over: [8, 36] }, // the time of day (sim/day.js): the evening goes by from 6:24 to 7:27 PM, between these s
    WIND = 2, // the wind level that the windsock and the streamers show
    EYE = 1.7; // m
  // Places are x and z in metres from the middle of the ramp's red line, z back toward the road. turn: rad to the left
  const STANDING = [
    { key: 'rx', wing: 'usedRx', x: -13.6, z: 12.2, turn: -0.1 },
    { key: 'falcon', wing: 'falcon', x: -17.2, z: 19.6, turn: 0.08 }
  ];
  /* You take a few slow steps toward the fence. from and to: x and z; over: from when to when, s of his. Not before he banks: from where you stand
     until then, he comes in under the tip of the windsock and not behind it */
  const STAND = { from: [-21.8, 10], to: [-16.4, 3], over: [-6.5, 7] };
  /* Dusty: where he floats (x and z), the way he looks before he sees you (rad, as in scenes/dusty.js), when he does and when his card comes (s), and your view
     of him (degrees). turn: s for your eyes to go from him to OPENING */
  const MEET = { x: -21.2, z: 6.9, away: 2.7, sees: 1.4, card: 2.8, view: { aside: 4, up: -8, fov: 46, tallFov: 58 }, turn: 4 };
  // The last card: with no question (from the DEV screen), and as a new career asks it
  const SEE_YOU = 'What a day. Tomorrow it is your turn: first light, on the training hills.',
    ASK =
      'Welcome! Lessons are in the morning, down on the training hills. But do you already have a rating? If so, we can start on the mountain.';
  // ...and after the dream, when he wakes you
  const WAKE =
      'Hey! HEY! Are you dreaming? You have not had one lesson, and you are throwing a topless wing around. Wake up, it is time for the training hills!',
    WAKE_ASK = `${WAKE} Got a rating already? Then we skip the hills and your first 4 mountain flights.`;
  const H3_ASK = 'An H3! Then you fly your own wing, with all your gear. I have a used one for you, free. Which will it be?';
  const SLEEP = 'SLEEP TILL THE TRAINING HILLS',
    GET_UP = 'WAKE UP: TO THE TRAINING HILLS';
  const HELLO = name =>
    `Hey, you made it${name ? `, ${name}` : ''}! I’m Dusty. I teach down on the training hills. Now look up. This is what a great day looks like.`;
  // The first view, of the three in the lift and the glider under them. yaw: degrees to the right of straight out, up: degrees over level, fov: degrees up and down
  const OPENING = { yaw: 66, up: 10, fov: 58, tall: { up: 11, fov: 74 } }; // (tall: on a phone held upright)
  /* From him you see. from, to: s of his, from the first view to him; soft: s, over how long a stretch of his way the view takes the average; share: how far
     from the middle toward the edge of the picture he may be; least, most: the field of view, degrees; calm: s, over how long a stretch the zoom is evened out */
  const FOLLOW = { from: -10.5, to: -5.5, soft: 1.2, share: 0.7, least: 26, most: 62, tallMost: 88, calm: 1.6 };
  // Out over the valley behind him. from, to: s of his; behind: m, at first and then slowly more; below: m under his wing
  const CHASE = { from: 8.5, to: 19, behind: [14, 21], drift: [19, 46], below: 1.2 };
  // The last picture: looking the way he flies (yaw as above), with the horizon low (share of half the picture under the middle) and the sky for the name
  const ENDING = { yaw: -30, horizon: 0.3, fov: 44, tallHorizon: 0.16, tallFov: 70, from: 12, to: 19.5 };
  const WORDS = { name: 10, card: 23.5 }; // s of his. (card: the last picture's, when the film was skipped)
  const FLY = 15; // s of his: you take over from him
  const POP = { ahead: 3.4, aside: 1.1, down: 1.25, card: 1.3 }; // m from your eyes, to where Dusty pops up after the dream, and s until his card
  const VAN = { at: [0.02, 0.2, -1.35], turn: 0.05, hour: 7.4 }; // ...or in your van: where he floats (x, y, z in render/van-inside.js; over the card), the way he looks, rad, and the hour
  const RUSH = { far: [55, 16], until: [4, 2.5] }; // the sound of his swoop: from how far away to where it is full (m), and when it is gone (s of his)
  const SPAN = 10; // m: a glider

  /* ---------- Getting ready ---------- */
  const page = $('show'),
    lip = new V3(); // the middle of the red line: every place above is from here
  let stunt = null, // his flight, worked out once
    now = 0, // s
    next = null, // what comes after the night
    rating = null, // ...and for a pilot with a rating; none: not asked
    skips = false, // the button in the corner is SKIP
    dusty = null,
    hello = 0, // s since you came
    meeting = false, // until you close his card
    air = 0, // s: the clock of the three in the lift, which never waits
    asleep = false, // the picture is fading to black
    inVan = false, // ...and are in your van
    woke = -1, // s since Dusty woke you from the dream; -1: you have not flown it
    before = null, // what to put back
    shadow = null; // the stunt pilot's, soft, on the ground
  const fliers = []; // the four who fly: { mesh, pose }

  function open({ skip = false, sleep: after = null, rated = null } = {}) {
    if (state === 'show' || state === 'loading') return;
    before = { world: worldKey, wind: wind.level };
    skips = skip;
    $('btnShowBack').textContent = skip ? 'SKIP' : 'BACK';
    next = after || (() => SW.lessons.start());
    rating = rated;
    if (worldKey !== 'lookout') switchWorld('lookout');
    ensureWorld(begin, () => {
      restore();
      menu.hidden = false;
    });
  }
  function begin() {
    resetRun();
    for (const el of [menu, result, pauseMenu, hud, $('devScreen')]) el.hidden = true;
    // (from the set-up area of a Full day: its clock and buttons only go by themselves while a flight is on, ui/setup-area.js)
    $('setup').hidden = true;
    atSetup = false;
    document.body.classList.remove('atSetup');
    page.hidden = false;
    state = 'show';
    E.setMode('free'); // (no turnpoints in the picture)
    SW.day.start(HOURS.from);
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
    if (!dusty) scene.add((dusty = SW.dusty.make()).mesh);
    dusty.mesh.visible = true;
    dusty.mesh.position.set(lip.x + MEET.x, E.groundAt(lip.x + MEET.x, lip.z + MEET.z), lip.z + MEET.z);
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
  const near = a => Math.atan2(Math.sin(a), Math.cos(a)); // an angle, brought into -PI..PI
  function restart() {
    now = air = hello = 0;
    meeting = true;
    asleep = false;
    woke = -1;
    $('showWho').hidden = !rating;
    askWing(false);
    $('btnShowSleep').textContent = SLEEP;
    $('btnShowBack').hidden = false;
    page.classList.remove('named', 'asleep');
    $('showTalk').hidden = $('showCard').hidden = true;
    camLook.id = null;
    camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0;
  }

  // WATCH IT AGAIN: from Dusty's hello. After the dream the scene has to be set out anew
  function again() {
    if (woke < 0) return restart();
    SW.dream.end();
    leaveVan();
    dusty.mesh.children[1].visible = true;
    begin();
  }

  /* ---------- Leaving ---------- */
  function close() {
    if (state !== 'show' || asleep || woke >= 0) return; // (after the dream the card has the ways on)
    if (skips) return skipOn();
    page.hidden = true;
    putAway();
    toMenu();
  }
  function putAway() {
    still();
    SW.dream.end();
    leaveVan();
    for (const { mesh } of fliers) {
      mesh.visible = false;
      tagOf(mesh).visible = true;
    }
    castShadows(fliers[0].mesh, false);
    shadow.visible = dusty.mesh.visible = false;
    dusty.mesh.children[1].visible = true;
    STANDING.forEach((_, i) => SW.parked.hide(i));
    glider.visible = true;
    restore();
  }
  function leaveVan() {
    if (!inVan) return;
    inVan = false;
    SW.vanHome.unlodge();
    scene.add(dusty.mesh); // (back from the van's own scene)
  }
  const NIGHT = 1.4; // s of fading to black (#showNight in ui/styles.css)
  // SKIP: straight to the last picture and its card, which the next picture puts up
  function skipOn() {
    if (stuntTime() >= WORDS.card) return;
    begins();
    now = air = WORDS.card - stunt.from;
    hello = 99;
  }
  function sleep(then = next) {
    if (state !== 'show' || asleep) return;
    asleep = true;
    // What the next flight asks the browser for has to be asked in the click itself
    enableSensors();
    initAudio();
    tryFullscreen();
    setTimeout(() => {
      if (state !== 'show') return;
      putAway();
      toMenu();
      then();
      morning();
    }, NIGHT * 1000);
  }
  // It stays dark behind the cards and the loading screen, until the next flight or the menu is there
  function morning() {
    if (state === 'loading' || SW.careerUi.open()) return void setTimeout(morning, 100);
    if (state !== 'show') page.hidden = true;
  }
  function restore() {
    setWind(before.wind);
    if (E.world) E.setMode(mode);
    if (worldKey !== before.world) switchWorld(before.world);
  }

  /* ---------- The dream (scenes/dream-flight.js) ---------- */
  // You take over from him, where and how he flies now
  function dreamOn() {
    const [{ pose }] = fliers,
      [x, y, z] = pose.p;
    for (const { mesh } of fliers) {
      mesh.visible = false;
      tagOf(mesh).visible = true;
    }
    castShadows(fliers[0].mesh, false);
    shadow.visible = dusty.mesh.visible = false;
    glider.visible = true;
    page.hidden = true;
    page.classList.remove('named');
    state = 'flying';
    SW.dream.start({ x: lip.x + x, y: lip.y + y, z: lip.z + z, q: new THREE.Quaternion(...pose.q).normalize(), v: pose.v }, dreamOver);
  }
  // ...and wake up in your van, with Dusty in it
  const popAt = new V3(),
    fwd = new V3();
  function dreamOver() {
    woke = 0;
    still();
    page.hidden = false;
    $('showTalk').hidden = $('showCard').hidden = true;
    $('btnShowBack').hidden = true;
    $('showWho').hidden = false;
    askWing(false);
    $('btnShowSleep').textContent = GET_UP;
    dusty.mesh.visible = true;
    inVan = SW.vanHome.lodge(dusty.mesh);
    if (inVan) {
      dusty.mesh.position.set(...VAN.at);
      STANDING.forEach((_, i) => SW.parked.hide(i)); // (they would stand right before its door)
      SW.day.start(VAN.hour);
      return;
    }
    // (no van here: he pops up in front of you)
    camera.getWorldDirection(fwd);
    popAt.copy(camera.position).addScaledVector(fwd, POP.ahead);
    popAt.x -= fwd.z * POP.aside * (tall() ? 0 : 1);
    popAt.z += fwd.x * POP.aside * (tall() ? 0 : 1);
    popAt.y -= window.innerHeight < 500 ? POP.down / 2 : POP.down; // (higher on a phone held sideways, over the card)
    dusty.mesh.position.copy(popAt);
    dusty.mesh.children[1].visible = false; // (no ground under him up here)
  }
  function wokeFrame(t, dt) {
    woke += dt;
    wind.t += dt;
    E.update(dt, dt);
    const toYou = inVan ? VAN.turn : Math.atan2(camera.position.x - popAt.x, camera.position.z - popAt.z),
      talks = woke > POP.card && woke < POP.card + 3;
    // (no jump in the van: its roof is low)
    dusty.pose({ t: woke, saw: inVan ? SW.dusty.HELLO : woke, from: toYou + 2.6, to: toYou, talks });
    if (inVan) SW.vanHome.look(dt);
    SW.dayLight.frame();
    updateSun();
    SW.music.sync();
    SW.audio.update({ flying: false, v: 0, prox: 25, push: 0, hush: 1, dt });
    page.classList.toggle('asleep', asleep);
    if (woke >= POP.card && $('showCard').hidden && !asleep) {
      $('showCard').hidden = false;
      $('btnShowSleep').focus({ preventScroll: true });
      SW.audio.beep(PITCH, 0.12, 0.08, 'square');
    }
    SW.gfx.render();
    if (inVan) SW.vanHome.draw(); // (over the world outside)
  }

  /* ---------- Those who fly ---------- */
  const stuntTime = () => stunt.from + now,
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
    stunt.at(t, first.pose);
    first.mesh.visible = !meeting; // (until then he is a dot, far out)
    hang(first, dt);
    others.forEach((f, i) => {
      showFlights.parked[i].at(air, f.pose);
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

  /* ---------- Dusty ---------- */
  const LETTER_MS = 24,
    PITCH = 210; // Hz, his voice
  let words = '', // on his card
    typing = 0; // the timer that writes them
  function still() {
    clearInterval(typing);
    typing = 0;
  }
  function talk() {
    let at = 0;
    const put = () => {
      $('showSaid').textContent = words.slice(0, at);
      $('showRest').textContent = words.slice(at); // (there already, unseen, so that nothing moves)
    };
    words = HELLO(SW.pilot.name());
    put();
    $('showTalk').hidden = false;
    $('btnShowLook').focus({ preventScroll: true });
    still();
    typing = setInterval(() => {
      at++;
      put();
      if (at % 3 === 1 && /\S/.test(words[at - 1])) SW.audio.beep(PITCH * (0.92 + 0.16 * Math.random()), 0.05, 0.05, 'square');
      if (at >= words.length) still();
    }, LETTER_MS);
  }
  // You close his card, and the show begins
  function begins() {
    if (!meeting) return;
    still();
    $('showTalk').hidden = true;
    meeting = false;
  }
  function moveDusty() {
    const { p } = fliers[0].pose,
      toYou = Math.atan2(STAND.from[0] - MEET.x, STAND.from[1] - MEET.z),
      toHim = Math.atan2(p[0] - MEET.x, p[2] - MEET.z), // (after his hello he watches too)
      k = smooth(0.4, 2.2, now);
    dusty.pose({ t: air, saw: hello - MEET.sees, from: MEET.away, to: toYou + near(toHim - toYou) * k, talks: !!typing });
    if (meeting && hello >= MEET.card && $('showTalk').hidden) talk();
  }

  /* ---------- Your eyes ---------- */
  const eye = new V3(),
    seen = new V3(),
    his = showFlights.pose(),
    tall = () => camera.aspect < 1;
  function stand() {
    const k = smooth(...STAND.over, stuntTime()),
      x = lip.x + lerp(STAND.from[0], STAND.to[0], k),
      z = lip.z + lerp(STAND.from[1], STAND.to[1], k),
      t = stuntTime();
    eye.set(x, E.groundAt(x, z) + EYE, z);
    if (t <= CHASE.from) return;
    // off the edge and after him, to a place right behind him
    const { behind, drift, below } = CHASE,
      yaw = ENDING.yaw * RAD,
      back = lerp(...behind, smooth(...drift, t)) * (tall() ? 1.15 : 1),
      { p } = stunt.at(t, his);
    seen.set(lip.x + p[0] - Math.sin(yaw) * back, lip.y + p[1] - below, lip.z + p[2] + Math.cos(yaw) * back);
    eye.lerp(seen, smooth(CHASE.from, CHASE.to, t));
  }
  // Which way (yaw: rad to the right of straight out, up: rad) you look to see him at a moment on his clock, and how much of the view he takes (half: rad)
  function toHim(t) {
    const { p } = stunt.at(t, his);
    seen.set(lip.x + p[0], lip.y + p[1], lip.z + p[2]).sub(eye);
    const far = seen.length();
    return { yaw: Math.atan2(seen.x, -seen.z), up: Math.asin(seen.y / far), half: Math.atan(SPAN / 2 / far) };
  }
  const STEPS = 8; // places on his way to each side of now
  function following(t) {
    // the average, near ones counting more
    const soft = FOLLOW.soft * (tall() ? 0.55 : 1) * (1 - 0.7 * smooth(CHASE.from, CHASE.to, t)),
      way = [];
    let yaw = 0,
      up = 0,
      sum = 0;
    for (let i = -STEPS; i <= STEPS; i++) {
      const at = { ...toHim(t + (soft * i) / STEPS), w: Math.cos((Math.PI / 2) * (i / (STEPS + 1))) ** 2 };
      if (way.length) at.yaw = way[0].yaw + near(at.yaw - way[0].yaw);
      way.push(at);
      yaw += at.yaw * at.w;
      up += at.up * at.w;
      sum += at.w;
    }
    yaw /= sum;
    up /= sum;
    // and as wide as it takes to keep him in the picture all along that stretch. (A sum of high powers is a maximum without corners.)
    let most = 0;
    for (const at of way) {
      const across = Math.tan(Math.min(1.2, (Math.abs(at.yaw - yaw) * Math.cos(up) + at.half) / FOLLOW.share)) / camera.aspect,
        high = Math.tan(Math.min(1.2, (Math.abs(at.up - up) + at.half) / FOLLOW.share));
      most += (at.w / sum) * (across ** 6 + high ** 6);
    }
    const fov = (2 * Math.atan(most ** (1 / 6))) / RAD;
    return { yaw, up, fov: clamp(fov, FOLLOW.least, tall() ? FOLLOW.tallMost : FOLLOW.most) };
  }
  function followed(t) {
    let fov = 0;
    for (let i = -3; i <= 3; i++) fov += following(t + (FOLLOW.calm * i) / 3).fov / 7;
    return { ...following(t), fov };
  }
  const between = (a, b, k) => ({ yaw: a.yaw + near(b.yaw - a.yaw) * k, up: lerp(a.up, b.up, k), fov: lerp(a.fov, b.fov, k) });
  function looking() {
    const t = stuntTime(),
      first = { ...OPENING, ...(tall() ? OPENING.tall : null) };
    let him = { yaw: first.yaw * RAD, up: first.up * RAD, fov: first.fov };
    if (now < MEET.turn) {
      const { aside, up, fov, tallFov } = MEET.view,
        yaw = Math.atan2(MEET.x - STAND.from[0], STAND.from[1] - MEET.z) + aside * RAD;
      him = between({ yaw, up: up * RAD, fov: tall() ? tallFov : fov }, him, smooth(0, MEET.turn, now));
    }
    if (t > FOLLOW.from) him = between(him, followed(t), smooth(FOLLOW.from, FOLLOW.to, t));
    if (t <= ENDING.from) return him;
    const fov = tall() ? ENDING.tallFov : ENDING.fov,
      ending = { yaw: ENDING.yaw * RAD, up: Math.atan((tall() ? ENDING.tallHorizon : ENDING.horizon) * Math.tan((fov / 2) * RAD)), fov };
    return between(him, ending, smooth(ENDING.from, ENDING.to, t));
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
    if (woke >= 0) return wokeFrame(t, dt);
    const was = stuntTime();
    air += dt;
    hello += dt;
    if (!meeting) now += dt;
    SW.day.start(lerp(HOURS.from, HOURS.to, smooth(...HOURS.over, now)));
    wind.t += dt;
    E.update(dt, dt);
    updateLaunchWind(dt);
    updateGroundShadow(); // (how dark shadows are now)
    gShadow.mS.visible = gShadow.mB.visible = false;
    stand();
    moveAll(dt);
    moveDusty();
    look(dt);
    SW.dayLight.frame();
    updateSun();
    updateStreamer(t / 1000);
    sound(dt);
    titles();
    SW.gfx.render();
    if (was < FLY && stuntTime() >= FLY) dreamOn(); // (not after a jump of the clock: SKIP goes past it)
  }
  // The name in the sky, and then the card
  function titles() {
    const name = stuntTime() >= WORDS.name,
      card = stuntTime() >= WORDS.card && !asleep;
    page.classList.toggle('named', name);
    page.classList.toggle('asleep', asleep);
    $('btnShowBack').hidden = skips && stuntTime() >= WORDS.card; // (nothing left to skip)
    if ($('showCard').hidden === !card) return;
    $('showCard').hidden = !card;
    if (card) $('btnShowSleep').focus({ preventScroll: true });
  }
  // The rush of the air as the stunt pilot swoops by, and no other wind: before and after it there is only the music. rush(): how much of it now, 0..1
  const rush = () => (meeting ? 0 : smooth(...RUSH.far, fliers[0].mesh.position.distanceTo(eye)) * smooth(...RUSH.until, stuntTime()));
  function sound(dt) {
    if (!ac) return;
    SW.music.sync();
    SW.feedback.frame(state);
    const [{ mesh, pose }] = fliers,
      far = mesh.position.distanceTo(eye),
      close = rush();
    SW.audio.update({
      flying: close > 0,
      v: close > 0 ? 1.15 * pose.v : 0,
      prox: lerp(25, 6, smooth(34, 14, far) * close),
      push: 0,
      hush: 1 - close,
      dt
    });
  }

  $('btnShowBack').addEventListener('click', close);
  $('btnShowAgain').addEventListener('click', again);
  $('btnShowSleep').addEventListener('click', () => sleep());
  $('btnShowRated').addEventListener('click', () => sleep(() => rating()));
  /* The last card asks which glider (on: true), or what it asked before. An H3 is given the one picked (modes/career.js H3) */
  function askWing(on) {
    $('showCard').classList.toggle('wings', on);
    for (const id of ['btnShowSleep', 'btnShowAgain']) $(id).hidden = on;
    for (const id of ['btnShowRated', 'btnShowH3']) $(id).hidden = on || !rating;
    for (const id of ['btnShowSport', 'btnShowGecko', 'btnShowNo']) $(id).hidden = !on;
    $('showWords').textContent = on ? H3_ASK : woke < 0 ? (rating ? ASK : SEE_YOU) : rating ? WAKE_ASK : WAKE;
  }
  $('btnShowH3').addEventListener('click', () => askWing(true));
  $('btnShowNo').addEventListener('click', () => askWing(false));
  $('btnShowSport').addEventListener('click', () => sleep(() => rating('usedSport')));
  $('btnShowGecko').addEventListener('click', () => sleep(() => rating('usedGecko')));
  $('btnShowLook').addEventListener('click', begins);
  // The game's keys mean nothing here; Tab and Enter still move to the buttons and press them
  window.addEventListener(
    'keydown',
    e => {
      if (state !== 'show' || page.hidden) return;
      e.stopImmediatePropagation();
      if (e.code === 'Escape') close();
    },
    true
  );
  return {
    open,
    close,
    sleep,
    restart: again,
    frame,
    // The controller, once a picture (input/devices.js): B or Start is the button in the corner; A is the one on a card. On the last card the D-pad moves
    // between its buttons and X shows it all again
    pad(press) {
      if (state !== 'show' || page.hidden) return false;
      if (press[1] || press[9]) close();
      else if (!$('showTalk').hidden) {
        if (press[0]) begins();
      } else if (!$('showCard').hidden) {
        const buttons = [...$('showCard').querySelectorAll('.btn:not([hidden])')],
          at = buttons.indexOf(document.activeElement);
        if (press[0]) (buttons[at] || buttons[0]).click();
        else if (press[2]) again();
        else if (press[12] || press[13]) buttons[(at + (press[13] ? 1 : buttons.length - 1)) % buttons.length].focus();
      }
      return true;
    },
    begins, // Dusty's card is closed
    // (for tests and pictures: the clock, from when his card is closed, and where everybody is)
    get now() {
      return now;
    },
    set now(s) {
      begins();
      now = air = s;
      hello = 99;
    },
    fliers,
    lip,
    rush,
    WORDS,
    CHASE,
    FLY
  };
})();
