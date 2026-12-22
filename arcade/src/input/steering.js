/* Steering choice for phones and tablets: TILT (lean the device) or TOUCH (drag a finger). Only the chosen one flies the glider.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html (after input/devices.js).
   Uses: app/shared.js, input/input-state.js, input/devices.js. Page: every element with the class steerPick or steerNote.
   Used by: input/devices.js, ui/scoreboard-ui.js. (Copy of the Simulator's file, without the taps and the VG rope: the Arcade shares no code.)

   How it works
   - steering.want is what the player picked. It is saved as 'steer' in the game's settings; a new player starts on TILT.
   - steering.by() is what flies the glider now. It is 'tilt' only when TILT is picked AND the device has sent a tilt reading. In every
     other case it is 'touch', so a device with no tilt sensor, or a browser that refuses it, can still be flown.
     readInput() and the finger handling in input/devices.js ask steering.by(), so the two can never steer together.
   - Keys are not part of this choice and work with both. Looking around: under TILT
     one finger slides the view, under TOUCH a second finger does.
   - Each menu holds an empty <span class="steerPick"> for the switch and a <p class="steerNote"> for the reason TILT is not working.
     This file fills them in and keeps them all showing the same thing. To add the switch to another screen, add those two elements there.

   To change it
   - The choice a new player starts with: START_WITH.
   - How long to wait for a first tilt reading before saying there is none: TILT_WAIT_MS. Phones answer within about 0.2 s; under 500 a slow
     phone may be told it has no sensor (it corrects itself when the reading comes).
   - How far to tilt or drag for full input: readInput() in input/devices.js.
*/
'use strict';
const steering = (() => {
  const START_WITH = 'tilt',
    TILT_WAIT_MS = 1500;
  const WHY_NO_TILT = {
    none: 'No tilt reading from this device, so touch steers.',
    refused: 'The browser refused tilt, so touch steers. Allow motion access for this page, then pick TILT again.'
  };
  const saved = store.get('steer');
  let want = saved === 'tilt' || saved === 'touch' ? saved : START_WITH,
    problem = '', // why TILT is picked but can't be used: '' (no problem known), 'none' or 'refused'
    waiting = 0; // the timer that waits for a first tilt reading

  const by = () => (want === 'tilt' && tilt.ok ? 'tilt' : 'touch');
  // What the switch shows: the player's pick, or TOUCH once it is known that tilt does not work here.
  const shown = () => (want === 'tilt' && problem && !tilt.ok ? 'touch' : want);

  // Make every switch and note on the page match, and offer RECALIBRATE only while tilt is steering.
  function sync() {
    document.querySelectorAll('.steerPick button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.steer === shown())));
    document.querySelectorAll('.steerNote').forEach(note => {
      note.hidden = shown() === want;
      note.textContent = WHY_NO_TILT[problem] || '';
    });
    for (const id of ['btnCalib', 'calibNote']) if ($(id)) $(id).hidden = by() !== 'tilt';
  }

  // The sensor was asked for (enableSensors): if no reading comes, say so. The first reading (onOrient) calls sync() itself.
  function waitForTilt() {
    clearTimeout(waiting);
    waiting = setTimeout(() => {
      if (!tilt.ok) noTilt('none');
    }, TILT_WAIT_MS);
  }
  function noTilt(why) {
    clearTimeout(waiting);
    problem = why;
    sync();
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
  // A computer with no touch screen steers by keys, mouse or controller, so the switch stays hidden there.
  const hasTouch = navigator.maxTouchPoints > 0 || !!(window.matchMedia && matchMedia('(any-pointer:coarse)').matches);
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

  // Where no permission is needed (most Android browsers), look for the sensor as the page opens, so the menu can say if there is none.
  // Elsewhere the first LAUNCH asks (scoreboard-ui.js), because an iPhone only allows it from a tap.
  function lookEarly() {
    const asksFirst = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
    if (hasTouch && want === 'tilt' && !asksFirst) enableSensors();
  }

  return {
    by,
    sync,
    lookEarly,
    waitForTilt,
    noTilt,
    wantsTilt: () => want === 'tilt',
    tiltFailed: () => want === 'tilt' && !!problem && !tilt.ok
  };
})();
steering.lookEarly();
