/* Input devices: device tilt, pointer drag, look around, keyboard (WASD/arrows), readInput().
   Whether tilt or touch flies the glider is the player's choice: input/steering.js.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, input/input-state.js, input/steering.js, ui/settings.js.
   Used by: input/steering.js, sim/flight.js, ui/scoreboard-ui.js, app/main-loop.js.
*/
'use strict';
const screenAngle = () => {
  const so = screen.orientation;
  return so && typeof so.angle === 'number' ? so.angle : Number(window.orientation) || 0;
};
// Up-vector in device frame rotated into screen frame -> steering angle + screen tilt from flat.
function onOrient(e) {
  if (e.beta == null || e.gamma == null) return;
  const b = e.beta * DEG,
    g = e.gamma * DEG;
  const ux = -Math.sin(g) * Math.cos(b),
    uy = Math.sin(b),
    uz = Math.cos(b) * Math.cos(g),
    a = screenAngle() * DEG;
  const sx = ux * Math.cos(a) - uy * Math.sin(a),
    sy = ux * Math.sin(a) + uy * Math.cos(a);
  tilt.roll = Math.asin(clamp(-sx, -1, 1)) / DEG;
  tilt.pitch = Math.atan2(sy, uz) / DEG;
  if (!tilt.ok) {
    tilt.ok = true;
    steering.sync(); // the first reading: tilt works here (src/input/steering.js)
  }
}
/* The way the device is held now becomes level flight: all tilt steering is measured from here. Taken at launch, by RECALIBRATE, and by
   readInput() after every pause (RESUME) and whenever there is no level yet. */
const calibrate = () => {
  tilt.cRoll = tilt.roll;
  tilt.cPitch = tilt.pitch;
  tilt.levelled = tilt.ok;
};
// Start listening to the tilt sensor. Does nothing while the player steers by touch, so they are never asked for motion access.
// steering.js is told when the browser refuses (noTilt) and watches for a first reading (waitForTilt).
function enableSensors() {
  if (!steering.wantsTilt()) return Promise.resolve();
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      return DeviceOrientationEvent.requestPermission()
        .then(r => {
          if (r !== 'granted') return steering.noTilt('refused');
          window.addEventListener('deviceorientation', onOrient);
          steering.waitForTilt();
        })
        .catch(() => steering.noTilt('refused'));
    }
    window.addEventListener('deviceorientation', onOrient);
    steering.waitForTilt();
  } catch (e) {
    /* sensors unavailable: touch/keyboard fallback */
  }
  return Promise.resolve();
}
// Forget the finger that flies the glider (steering.js calls this when the player switches between tilt and touch).
function dropFingers() {
  touch.id = null;
  touch.active = false;
}
// Steering by touch, the first finger flies and a second one looks around. Steering by tilt, one finger looks around.
$('c').addEventListener('pointerdown', e => {
  if (steering.by() === 'touch' && touch.id === null) {
    touch.id = e.pointerId;
    touch.active = true;
    touch.mouse = e.pointerType === 'mouse' || e.pointerType === 'pen';
    touch.x0 = touch.x = e.clientX;
    touch.y0 = touch.y = e.clientY;
  } else if (camLook.id === null && e.pointerId !== touch.id) {
    camLook.id = e.pointerId;
    camLook.x0 = e.clientX;
    camLook.y0 = e.clientY;
    camLook.yaw0 = camLook.yaw;
    camLook.pit0 = camLook.pit;
  }
});
window.addEventListener('pointermove', e => {
  if (e.pointerId === touch.id) {
    touch.x = e.clientX;
    touch.y = e.clientY;
  } else if (e.pointerId === camLook.id) {
    // slide the second finger to look around; it eases back when released
    camLook.yaw = clamp(camLook.yaw0 - (e.clientX - camLook.x0) * 0.00074, -0.87, 0.87); // very gentle: a slight pan, 50 deg limit
    camLook.pit = clamp(camLook.pit0 - (e.clientY - camLook.y0) * 0.00074, -0.87, 0.87);
  }
});
['pointerup', 'pointercancel'].forEach(t =>
  window.addEventListener(t, e => {
    if (e.pointerId === touch.id) {
      touch.id = null;
      touch.active = false;
    } else if (e.pointerId === camLook.id) camLook.id = null;
  })
);
// Keyboard: arrow keys and WASD both fly the glider. Matched by physical key (code) and by the typed letter (so AZERTY/Dvorak layouts still get WASD), captured at the window so it works whatever has focus.
const KEYALIAS = { w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', p: 'KeyP', c: 'KeyC' };
const keyName = e => KEYALIAS[(e.key || '').toLowerCase()] || e.code;
const FLYKEYS = /^(KeyW|KeyA|KeyS|KeyD|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Space)$/;
window.addEventListener(
  'keydown',
  e => {
    const c = keyName(e);
    keys[c] = true;
    if (FLYKEYS.test(c) && !(e.target && /input|textarea/i.test(e.target.tagName))) e.preventDefault();
    if (c === 'Escape' || c === 'KeyP') togglePause();
    if (c === 'KeyC' && !(e.target && /input|textarea/i.test(e.target.tagName))) toggleCam();
  },
  true
);
window.addEventListener(
  'keyup',
  e => {
    keys[keyName(e)] = false;
  },
  true
);
window.addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
});
/* Leaving the game (another app or tab, the phone locked) and coming back. Nothing held before may keep steering after:
   - Keys and fingers count as let go. Some browsers never say that a finger was lifted while the game was away; without this its old drag
     would fly on, and a new finger would only look around.
   - The last tilt reading is dropped: the phone may be held quite differently on return (src/input/steering.js, pageLeft and pageBack). */
document.addEventListener('visibilitychange', () => {
  for (const k in keys) keys[k] = false;
  if (document.hidden) {
    dropFingers();
    camLook.id = null;
    steering.pageLeft();
  } else steering.pageBack();
});
const dz = (v, d) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
const keyHold = { r: 0, p: 0, rs: 0, ps: 0 };
function readInput(dt) {
  let r = 0,
    p = 0;
  const kr = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
  const kp = (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0);
  if (kr && Math.sign(kr) === keyHold.rs) keyHold.r += dt;
  else {
    keyHold.r = kr ? dt : 0;
    keyHold.rs = Math.sign(kr);
  }
  if (kp && Math.sign(kp) === keyHold.ps) keyHold.p += dt;
  else {
    keyHold.p = kp ? dt : 0;
    keyHold.ps = Math.sign(kp);
  }
  // Tilt or touch, never both (input/steering.js). Keys add to either.
  const byTilt = steering.by() === 'tilt',
    byDrag = !byTilt && touch.active;
  /* Tilt steers from the way the phone is held at launch or at the last RESUME. A pause forgets that level, and the first frame of flying
     after it takes a new one, so a phone picked up at another angle doesn't hold the bar pushed out or pulled in. The same line serves a
     switch to tilt and a first reading that comes late. Until there is a level, tilt leaves the bar at the centre. */
  if (state === 'paused') tilt.levelled = false;
  else if (byTilt && !tilt.levelled) calibrate();
  const amtOf = t => lerp(0.5, 1, U.smooth(0, 1.6, t)); // a tap is gentle; holding a key builds the input up to full over about 1.5 s
  if (byDrag) {
    r = (touch.x - touch.x0) / (touch.mouse ? 550 : 220);
    p = (touch.y - touch.y0) / 110;
    if (invertPitch) p = -p;
  } // drag up = climb, down = dive; bank needs a long drag (mouse 550 px, finger 220 px for full bank)
  if (kr || kp) {
    r = clamp(r + kr * amtOf(keyHold.r), -1, 1);
    p = clamp(p + kp * amtOf(keyHold.p), -1, 1);
  } // WASD / arrows add to (and can be mixed with) a mouse or touch drag
  else if (byTilt && tilt.levelled) {
    r = dz(clamp((tilt.roll - tilt.cRoll) / 35, -1, 1), 0.05);
    p = dz(clamp((tilt.cPitch - tilt.pitch) / 24, -1, 1), 0.06);
    if (invertPitch) p = -p;
  }
  const k = Math.min(1, dt * 10);
  input.roll = lerp(input.roll, clamp(r, -1, 1), k);
  input.pitch = lerp(input.pitch, clamp(p, -1, 1), k);
}
