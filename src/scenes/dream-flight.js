/* The dream: the part of the great flying day (scenes/great-day.js) that you fly. After the stunt pilot's loop you are him: a Litespeed RX out over the valley,
   real flight physics, and a small card with three things to try, two wingovers and a loop. It is a dream, so nothing in it counts and nothing is saved: no
   flight, no money, no damage, no records. You can't break the glider or hit anything: the air holds you up near the ground, and a touchdown or a crash only
   wakes you. When all three are done, or after a while, or on SKIP, your eyes close (a slow blink, then shut, the sound fading with them, while the glider
   flies on), and only then does Dusty wake you (great-day.js).

     SW.dream.start(from, done)   take over at from = { x, y, z, q, v }, done() when you wake
     SW.dream.on()                is it being flown?
     SW.dream.step(h)             after each flight step of h s (app/main-loop.js)
     SW.dream.wake()              start to wake: SKIP, Esc, Start on a controller, a touchdown (sim/scoring.js)
     SW.dream.shut()              how far your eyes are shut, 0..1 (audio/audio.js hushes the air by it)
     SW.dream.end()               put your glider and the flight type back

   To change: TRY what it asks for, HOLD the air that holds you up, LASTS and AFTER when Dusty comes, EYES how the eyes close.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: dev/dev-tools.js (placeFlying), render/camera.js, render/glider-model.js, config/gliders.js, app/run-state.js, sim/flight-state.js, input/steering.js, input/input-state.js,
     sim/wind.js, audio/audio.js. Used by: scenes/great-day.js, app/main-loop.js, sim/scoring.js, sim/breakup.js, sim/launch.js, sim/autopilot.js,
     ui/scoreboard-ui.js, input/devices.js. */
SW.dream = (() => {
  'use strict';
  const HOLD = { full: 100, none: 150, climb: 7 }, // m over the ground: under `full` the air lifts you at `climb` m/s, less up to `none`
    LASTS = 150, // s: Dusty comes then, whatever you have done
    AFTER = 3.5, // s of glory after the last one
    TOLD = 9; // s: the card's first line goes then
  // Waking: [s, how far the eyes are shut]. A slow blink, then shut, and a moment of black
  const EYES = [
    [0, 0],
    [0.55, 0.65],
    [0.9, 0.25],
    [1.7, 1],
    [2, 1]
  ];
  // what to try: done(), and what to do
  const TRY = [
    { name: 'A wingover', how: 'Pull in for speed. Then roll to one side and push out.', done: () => score.wos >= 1 },
    { name: 'Another one', how: 'At the bottom, roll the other way and push out again.', done: () => score.wos >= 2 },
    { name: 'A loop', how: 'Dive as fast as she goes. Wings level, then push right out.', done: () => score.loops >= 1 }
  ];
  const coarse = () => !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
  // How to move the bar, on what you fly with
  function controls() {
    if (pad.on) return 'Left stick: down pulls in, up pushes out, sideways rolls.';
    if (steering.by() === 'tilt') return 'Lean the phone to roll. Tip it to pull in or push out.';
    if (coarse()) return 'Drag your thumb: down pulls in, up pushes out, sideways rolls.';
    return 'Down arrow pulls in, up pushes out, left and right roll.';
  }

  let flying = false,
    before = null, // your glider and flight type
    woke = null, // done()
    t = 0,
    over = 0, // s since the last of TRY
    closing = -1, // s since your eyes began to close; -1: they are open
    shutness = 0, // how far they are shut, 0..1
    ticked = []; // which of TRY are done

  // The two lids, over everything, and the sound with them. open: they open again over the next moment
  function lids(k, open = false) {
    shutness = k;
    const box = $('eyelids');
    box.hidden = !k && !open;
    box.classList.toggle('opening', open);
    box.firstElementChild.style.transform = `translateY(${(k - 1) * 100}%)`;
    box.lastElementChild.style.transform = `translateY(${(1 - k) * 100}%)`;
    SW.audio.dim(k);
  }
  function start({ x, y, z, q, v }, done) {
    before = { glider: GL.key, stored: store.get('glider'), mode };
    woke = done;
    t = over = 0;
    closing = -1;
    lids(0);
    ticked = TRY.map(() => false);
    Object.assign(score, { banked: 0, combo: 0, mult: 1, loops: 0, rolls: 0, wos: 0 });
    mode = 'free';
    E.setMode(mode);
    setWind(0);
    wind.dayCross = wind.dayOff = 0;
    applyGlider('rx');
    // the sail he wears in the film (the colors of the first of the other pilots, whose model he is)
    ownScheme = { ...SCHEMES[RIVAL_SAILS[0]], picked: baseColors() };
    sailMat.map.dispose();
    sailMat.map = drawSail(ownScheme, 'rx');
    sailMat.needsUpdate = true;
    const h = new V3(0, 0, -1).applyQuaternion(q).setY(0).normalize();
    placeFlying(h, x, y, z);
    S.v = S.prevV = v;
    // the chase camera flies on from where you are looking, rather than jumping
    camPos.copy(camera.position);
    chaseSnap = false;
    tilt.levelled = false; // (level is how you hold the phone now)
    SW.setSimSpeed(1);
    hud.hidden = false;
    $('dream').hidden = false;
    document.body.classList.add('dream');
    flying = true;
    $('dreamCard').classList.remove('brief');
    draw();
  }
  function draw() {
    const next = ticked.indexOf(false);
    $('dreamList').replaceChildren(
      ...TRY.map((goal, i) => {
        const li = document.createElement('li');
        li.textContent = goal.name;
        li.className = ticked[i] ? 'done' : i === next ? 'next' : '';
        return li;
      })
    );
    $('dreamHow').textContent = next < 0 ? 'What a pilot!' : TRY[next].how;
    $('dreamBar').textContent = next < 0 ? '' : controls();
  }
  function step(h) {
    if (!flying) return;
    t += h;
    if (t > TOLD) $('dreamCard').classList.add('brief'); // (read by now: the card gets smaller)
    // the air holds you up: no ground to hit unless you aim for it
    const low = clamp((HOLD.none - S.agl) / (HOLD.none - HOLD.full), 0, 1);
    S.pos.y += HOLD.climb * low * h;
    let news = false;
    TRY.forEach((goal, i) => {
      if (ticked[i] || !goal.done()) return;
      ticked[i] = news = true;
    });
    if (news) {
      beep(1320, 0.14, 0.16);
      setTimeout(() => beep(1760, 0.22, 0.16), 120);
      draw();
    }
    if (ticked.every(Boolean)) over += h;
    if (over > AFTER || t > LASTS) wake();
    if (closing >= 0) shut(h);
  }
  function shut(h) {
    // (nothing to fly into while you can't see)
    S.pos.y = Math.max(S.pos.y, E.groundAt(S.pos.x, S.pos.z) + 3);
    closing += h / gamePace; // (by the clock on the wall, whatever the game's speed)
    const i = EYES.findIndex(([at]) => at > closing);
    if (i < 0) return awake();
    const [[a, from], [b, to]] = [EYES[i - 1], EYES[i]];
    lids(from + (to - from) * U.smooth(a, b, closing));
  }
  function wake() {
    if (flying && closing < 0) closing = 0;
  }
  // Shut: Dusty is there when they open
  function awake() {
    flying = false;
    closing = -1;
    lids(0, true);
    $('dream').hidden = true;
    hud.hidden = true;
    state = 'show';
    woke();
  }
  function end() {
    if (!before) return;
    flying = false;
    closing = -1;
    lids(0);
    $('dream').hidden = true;
    hud.hidden = true;
    document.body.classList.remove('dream');
    mode = before.mode;
    ownScheme = null; // (your own sail is drawn anew)
    applyGlider(before.glider);
    if (before.stored !== null) store.set('glider', before.stored);
    before = null;
  }

  $('btnDreamSkip').addEventListener('click', wake);
  window.addEventListener(
    'keydown',
    e => {
      if (!flying || e.code !== 'Escape') return;
      e.stopImmediatePropagation();
      wake();
    },
    true
  );
  return { start, step, wake, end, on: () => flying, shut: () => shutness };
})();
