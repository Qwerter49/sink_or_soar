/* Steering choice for phones and tablets: TILT (lean the device) or TOUCH (drag a finger). Only the chosen one flies the glider.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html (after input/devices.js).
   Uses: app/shared.js, input/input-state.js, input/devices.js. Page: #steerAsk, and every element with the class steerPick or steerNote.
   Used by: input/devices.js, sim/launch.js, ui/scoreboard-ui.js.

   How it works
   - want is what the player picked. It is saved as 'steer' in the game's settings; a new player starts on TILT.
   - On a phone or tablet the first start asks for TILT or TOUCH (#steerAsk) before anything else. It asks until one is picked, and never
     someone who has picked before or has progress here (saves moved from the old address are in place by then: app/move.js).
   - steering.by() is what flies the glider now. It is 'tilt' only when TILT is picked AND the device has sent a tilt reading. In every
     other case it is 'touch', so a device with no tilt sensor, or a browser that refuses it, can still be flown.
     readInput() and the finger handling in input/devices.js ask steering.by(), so the two can never steer together.
   - Only the player changes the pick: the switch always shows it. While TILT is picked and no reading has come, a note under the switch says
     that touch steers for now and why; the first reading, however late, hands over to tilt. Once readings have come, a pause in them (the
     screen turning) changes nothing.
   - Leaving the game and coming back (another app, the phone locked) starts tilt afresh: it steers again from the first new reading, which
     is there within moments. If none comes, touch steers and the note shows, as for a first reading.
   - Taps (run, prone, flare), the VG rope, keys and controllers are not part of this choice and work with both. Looking around: under TILT
     one finger slides the view, under TOUCH a second finger does.
   - Each menu holds an empty <span class="steerPick"> for the switch and a <p class="steerNote"> for the reason TILT is not working.
     This file fills them in and keeps them all showing the same thing. To add the switch to another screen, add those two elements there.

   To change it
   - The choice a new player starts with: START_WITH.
   - How long to wait for a first tilt reading before the note shows: TILT_WAIT_MS. Phones answer within about 0.2 s. It changes the note only.
   - Where the note sends players whose app or page keeps the motion sensor from the game: TILT_LINK. The Claude app and other pages that show
     the game in a frame do that; a browser on the game's own address does not.
   - How far to tilt or drag for full input: readInput() in input/devices.js.
*/
'use strict';
const steering = (() => {
  const START_WITH = 'tilt',
    TILT_WAIT_MS = 1500,
    TILT_LINK = 'https://qwerter49.github.io/sink_or_soar/';
  const WHY_NO_TILT = {
    none: 'No tilt readings yet, so touch steers until they come.',
    framed: 'Tilt can’t reach the game inside this app or page, so touch steers here. For tilt, open it in your phone’s browser: ',
    refused: 'The browser refused tilt, so touch steers. Allow motion access for this page, then press TILT again.'
  };
  const inFrame = !!window.top && window.top !== window; // shown inside another page or app
  const saved = store.get('steer');
  let want = saved === 'tilt' || saved === 'touch' ? saved : START_WITH,
    problem = '', // why TILT is picked but no reading has come: '' (no problem known) or a key of WHY_NO_TILT
    waiting = 0, // the timer that waits for a first tilt reading
    tiltBeforeLeaving = false; // tilt readings were coming when the player left the game

  const by = () => (want === 'tilt' && tilt.ok ? 'tilt' : 'touch');
  const tiltFailed = () => want === 'tilt' && !!problem && !tilt.ok;

  // A computer with no touch screen steers by keys, mouse or controller, so the switch stays hidden there.
  const hasTouch = navigator.maxTouchPoints > 0 || !!(window.matchMedia && matchMedia('(any-pointer:coarse)').matches);

  // Make every switch show the player's pick and every note say why tilt is not steering yet, if so. RECALIBRATE only while tilt steers.
  function sync() {
    document.querySelectorAll('.steerPick button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.steer === want)));
    document.querySelectorAll('.steerNote').forEach(note => {
      note.hidden = !hasTouch || !tiltFailed();
      note.textContent = WHY_NO_TILT[problem] || '';
      if (problem === 'framed') note.append(tiltLink());
    });
    for (const id of ['btnCalib', 'calibNote']) if ($(id)) $(id).hidden = by() !== 'tilt';
  }

  function tiltLink() {
    const a = document.createElement('a');
    a.href = TILT_LINK;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = 'PLAY WITH TILT';
    return a;
  }

  // The sensor was asked for (enableSensors): if no reading comes, say so. The first reading (onOrient) calls sync() itself.
  function waitForTilt() {
    clearTimeout(waiting);
    waiting = setTimeout(() => {
      if (!tilt.ok) noTilt('none');
    }, TILT_WAIT_MS);
  }
  // why: 'none', 'framed' or 'refused'. A refusal inside a frame is the frame's doing, not the player's.
  function noTilt(why) {
    clearTimeout(waiting);
    problem = inFrame ? 'framed' : why;
    sync();
  }

  // The game went to the background: the last reading says nothing about how the device is held on return, so forget it and its level.
  function pageLeft() {
    if (tilt.ok) tiltBeforeLeaving = true;
    tilt.ok = false;
    tilt.levelled = false;
  }
  // The game is back in view. Readings start again by themselves (onOrient in devices.js); say so if they don't.
  function pageBack() {
    if (tiltBeforeLeaving && want === 'tilt') waitForTilt();
    tiltBeforeLeaving = false;
  }

  function choose(how) {
    want = how;
    problem = '';
    store.set('steer', how);
    dropFingers(); // a finger that is down stops flying the glider
    tilt.levelled = false; // back on tilt: however the device is held when the flight goes on is level
    if (how === 'tilt') enableSensors(); // (an iPhone asks for permission here, and only from a tap)
    sync();
  }

  /* ---------- The switch on the page ---------- */
  document.querySelectorAll('.steerPick').forEach(box => {
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Steering');
    for (const how of ['tilt', 'touch']) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt opt-t';
      b.dataset.steer = how;
      b.textContent = how.toUpperCase();
      b.addEventListener('click', () => choose(how));
      box.append(b);
    }
  });
  document.querySelectorAll('.steerRow').forEach(row => {
    row.hidden = !hasTouch;
  });
  sync();

  /* ---------- The question at the first start ---------- */
  // Flights flown, a career, a name, a glider or a score: someone who plays already and knows their way to the switch.
  function played() {
    try {
      return Object.keys(localStorage).some(
        k =>
          /groundhorny\.(flights|career|callsign|designs|best\.|arcade\.medal\.)/.test(k) ||
          (/comp\./.test(k) && /"days":\s*\[\s*\{/.test(localStorage.getItem(k) || ''))
      );
    } catch (e) {
      return false; // storage blocked: nothing is remembered, so ask
    }
  }
  const ask = () => ($('steerAsk').hidden = false);
  for (const b of document.querySelectorAll('#steerAsk [data-first]'))
    b.addEventListener('click', () => {
      choose(b.dataset.first); // (from the tap itself, so that an iPhone can ask for motion access)
      $('steerAsk').hidden = true;
    });
  // Phones and tablets only: a computer with a touch screen is steered by its mouse and keys.
  const handheld = hasTouch && !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
  if (handheld && !saved && !played()) ask();

  // Where no permission is needed (most Android browsers), look for the sensor as the page opens, so the menu can say if there is none.
  // Elsewhere the first LAUNCH asks (scoreboard-ui.js), because an iPhone only allows it from a tap.
  function lookEarly() {
    const asksFirst = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
    if (hasTouch && want === 'tilt' && !asksFirst) enableSensors();
  }

  return {
    ask,
    by,
    sync,
    lookEarly,
    waitForTilt,
    noTilt,
    pageLeft,
    pageBack,
    wantsTilt: () => want === 'tilt',
    tiltFailed
  };
})();
steering.lookEarly();
