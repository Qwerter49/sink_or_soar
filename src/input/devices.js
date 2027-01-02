/* Input devices: device tilt, finger drag, look around, keyboard (WASD/arrows), controller, readInput().
   Whether tilt or touch flies the glider is the player's choice: input/steering.js.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, input/input-state.js, input/steering.js, app/main-loop.js, util/util.js, ui/settings.js, ui/setup-area.js, ui/glider-boxes.js, workshop/door.js, scenes/great-day.js, sim/day.js.
   Used by: input/steering.js, sim/flight.js, sim/launch.js, render/gforce.js, ui/hud.js, ui/menus.js, ui/scoreboard-ui.js, app/main-loop.js.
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
  const up = Math.asin(clamp(sy, -1, 1)) / DEG,
    back = Math.acos(clamp(uz, -1, 1)) / DEG;
  tilt.pitchLo = up + 2 * Math.max(0, back - 90); // (the added parts: the phone past upright, and past flat)
  tilt.pitchHi = back + 2 * Math.min(0, up);
  if (!tilt.ok) {
    tilt.ok = true;
    steering.sync(); // the first reading: tilt works here (src/input/steering.js)
  }
}
/* How far the phone is tipped from level, deg, more than 0: the top away from you (pull in). Leaning a phone to the side tips it a little as well:
   turned like a wheel it reads as a pull-in, rolled over its long side as a push-out, up to 12 deg for a big lean. pitchLo .. pitchHi is every tip
   that such a lean could have made of the same reading; with no lean they are the same number. At the training hills only what lies outside that
   counts, so that a turn there is only a turn: a glider this slow stops answering when the bar goes out with it. */
function tiltTip() {
  if (!staysUpright()) return tilt.cPitch - tilt.pitch;
  return tilt.cPitch - clamp(tilt.cPitch, tilt.pitchLo, tilt.pitchHi);
}
/* In the air at the training hills the phone may come back this many deg short of level, toward you, before the bar goes out: after holding the nose
   down on the run nobody finds level to the degree, and a bar left a little out costs the speed that turns the glider. A full push is as far as elsewhere. */
const HILLS_REST = 5;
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
/* Look around. PC: click and drag with the mouse; let go and the view eases back to straight ahead. Phone: slide a second finger when
     steering by touch, or one finger when steering by tilt; same easing back on release. The keys fly on PC. */
let tapStart = null; // a press that may turn out to be a tap
// Forget the fingers that fly the glider (steering.js calls this when the player switches between tilt and touch).
function dropFingers() {
  touch.id = hands.L.id = hands.R.id = null;
  touch.active = false;
}
// This finger (or the mouse) looks around, if no other one does. capture: keep the drag when it leaves the window.
function startLook(e, capture) {
  if (camLook.id !== null) return;
  camLook.id = e.pointerId;
  camLook.pad = false;
  camLook.x0 = e.clientX;
  camLook.y0 = e.clientY;
  camLook.yaw0 = camLook.yaw;
  camLook.pit0 = camLook.pit;
  if (!capture) return;
  try {
    e.target.setPointerCapture(e.pointerId);
  } catch (_) {
    /* the drag then ends at the window's edge */
  }
}
$('c').addEventListener('pointerdown', e => {
  const isMouse = e.pointerType === 'mouse' || e.pointerType === 'pen';
  // Standing on launch: slide a finger (or drag the mouse) to look around without launching; only a quick tap starts the run.
  // A finger that steers is on the bar already while you stand there (below), and a tap of a second one starts the run.
  const newest = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp },
    balancing = state === 'ready' && !isMouse && steering.by() === 'touch';
  if (balancing) tapStart = newest;
  else if (['ready', 'setup', 'watch', 'show'].includes(state)) {
    // (watching another pilot, src/modes/spectate.js, or a scene, src/scenes/great-day.js, or at the set-up area, src/ui/setup-area.js: one finger looks around too)
    if (!tapStart) tapStart = newest;
    startLook(e, true);
    return;
  }
  // Going prone or upright in the air needs a real tap: a hold or a slide (flying the bar) does nothing.
  // The finger that holds the bar through the launch stays down (src/sim/launch-stance.js): then a second one's tap goes prone.
  const heldOff = state === 'flying' && S.upright && S.airT <= 8;
  if (SW.breakup.on()) {
    SW.breakup.tapped(); // broken in the air: any press throws the parachute, however long it is held (src/sim/breakup.js), and looks around
    startLook(e, true);
    return;
  }
  if (touch.id === null || heldOff || SW.autopilot.on()) tapStart = newest; // (a tap ends the autopilot, with another finger on the bar too)
  const flyByTouch = steering.by() === 'touch';
  // While the instructor has the bar (sim/school-ferry.js), one finger looks around.
  if ((SW.ferry?.on() || SW.igc?.on()) && !isMouse && flyByTouch) {
    startLook(e, true);
    return;
  }
  if (bar2On() && !isMouse && flyByTouch) {
    // two thumbs, one per half of the screen: each is one hand on the bar
    const h = hands[e.clientX < (window.innerWidth || 1) / 2 ? 'L' : 'R'];
    if (h.id === null) {
      h.id = e.pointerId;
      h.y0 = h.y = e.clientY;
    }
    return;
  }
  // The mouse, and any finger while tilt flies the glider, looks around.
  if (isMouse || !flyByTouch) {
    startLook(e, true);
    return;
  }
  if (touch.id === null) {
    touch.id = e.pointerId;
    touch.active = true;
    touch.x0 = touch.x = e.clientX;
    touch.y0 = touch.y = e.clientY;
    farIn = DRAG_IN;
  } else if (e.pointerId !== touch.id) startLook(e);
});
window.addEventListener('pointermove', e => {
  // (a finger that was on the bar when the instructor took it looks around from where it is)
  if (e.pointerId === touch.id && camLook.id === null && SW.ferry?.on()) {
    touch.id = null;
    touch.active = false;
    startLook(e);
  }
  if (e.pointerId === hands.L.id) hands.L.y = e.clientY;
  else if (e.pointerId === hands.R.id) hands.R.y = e.clientY;
  if (e.pointerId === touch.id) {
    touch.x = e.clientX;
    touch.y = e.clientY;
  } else if (e.pointerId === camLook.id) {
    // drag the mouse or slide the second finger: about half a screen sweeps to the end of the range, which it eases into
    const W = window.innerWidth || 1,
      H = window.innerHeight || 1;
    camLook.yaw = clamp(camLook.yaw0 + (e.clientX - camLook.x0) / (W * 0.45), -1.2, 1.2);
    camLook.pit = clamp(camLook.pit0 - (e.clientY - camLook.y0) / (H * 0.45), -1.2, 1.2);
  }
});
['pointerup', 'pointercancel'].forEach(t =>
  window.addEventListener(t, e => {
    if (tapStart && e.pointerId === tapStart.id) {
      const T = tapStart;
      tapStart = null;
      if (t === 'pointerup' && Math.hypot(e.clientX - T.x, e.clientY - T.y) < 14 && e.timeStamp - T.t < (state === 'ready' ? 600 : 450))
        if (state === 'setup')
          SW.vanHome.inside() ? SW.vanHome.tap(e.clientX, e.clientY) : gliderBoxes.tap(e.clientX, e.clientY); // (at the set-up area: ui/glider-boxes.js)
        else if (!SW.autopilot.tapped() && !(SW.aerotow && SW.aerotow.pictureTap())) launchTap(); // (on a rope only RELEASE lets go)
    } // (a tap: under ~14 px of movement and under 0.45 s)
    if (e.pointerId === hands.L.id) hands.L.id = null;
    else if (e.pointerId === hands.R.id) hands.R.id = null;
    if (e.pointerId === touch.id) {
      touch.id = null;
      touch.active = false;
    } else if (e.pointerId === camLook.id) camLook.id = null;
  })
);
// Keyboard: arrow keys and WASD both fly the glider. Matched by physical key (code) and by the typed letter (so AZERTY/Dvorak layouts still
// get WASD), captured at the window so it works whatever has focus.
const keyName = e => (/^[wasdpctyuiom]$/i.test(e.key || '') ? 'Key' + e.key.toUpperCase() : e.code);
// A key typed into a text box is not a game key.
const typing = e => e.target && /input|textarea/i.test(e.target.tagName);
const FLYKEYS = /^(KeyW|KeyA|KeyS|KeyD|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Space)$/;
window.addEventListener(
  'keydown',
  e => {
    const c = keyName(e);
    if (!$('soundMix').hidden) {
      if (c === 'Escape') $('mixDone').click();
      return;
    }
    if (c === 'Escape' && $('rackMore').open) {
      $('rackMore').open = false;
      return;
    }
    keys[c] = true;
    if (!typing(e)) {
      if (c in VG_KEYS && !e.repeat) setVG(VG_KEYS[c]);
      if (FLYKEYS.test(c)) e.preventDefault();
      if (c === 'Space' && !e.repeat) {
        if (state === 'setup') setupArea.toRamp();
        else if (!SW.autopilot.tapped()) launchTap();
      }
    }
    if ((c === 'Escape' && state !== 'watch') || (c === 'KeyP' && !typing(e))) togglePause(); // (Esc while watching another pilot goes back to your glider: src/modes/spectate.js)
    if (c === 'KeyC' && !typing(e)) toggleCam();
    if (c === 'KeyM' && !typing(e) && !e.repeat) SW.monkey.toggle(); // (src/sim/monkey-bar.js)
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
// After a flight: Space or Enter on the results screen launches again, unless another
// button there has the focus (then Enter presses that one, as usual). On the controller A does it (LAUNCH AGAIN has the focus first).
window.addEventListener('keydown', e => {
  if (e.repeat || !/^(Space|Enter|NumpadEnter)$/.test(e.code)) return;
  const r = document.getElementById('result'),
    a = document.getElementById('btnAgain'),
    f = document.activeElement;
  // (a person talking over the results, ui/talk.js: Space presses its button. Enter does that by itself)
  const card = document.getElementById('careerCard');
  if (card && !card.hidden) {
    const next = document.getElementById('ccBtns').lastElementChild;
    // (over the results)
    if (e.code !== 'Space' || !next || !r || r.hidden) return;
    e.preventDefault();
    next.click();
    return;
  }
  if (!r || r.hidden || !a || a.hidden || (f && f !== a && f !== document.body && r.contains(f)) || (f === a && e.code !== 'Space')) return;
  // (another focused button keeps its keys; a focused LAUNCH AGAIN takes Enter itself, while Space is held for the flight keys)
  e.preventDefault();
  a.click();
});
const releaseKeys = () => {
  for (const k in keys) keys[k] = false;
};
window.addEventListener('blur', releaseKeys);
/* Leaving the game (another app or tab, the phone locked) and coming back. Nothing held before may keep steering after:
   - Keys and fingers count as let go. Some browsers never say that a finger was lifted while the game was away; without this its old drag
     would fly on, and a new finger would only look around.
   - The last tilt reading is dropped: the phone may be held quite differently on return (src/input/steering.js, pageLeft and pageBack). */
document.addEventListener('visibilitychange', () => {
  releaseKeys();
  if (document.hidden) {
    dropFingers();
    camLook.id = null;
    tapStart = null;
    steering.pageLeft();
  } else steering.pageBack();
});
const dz = (v, d) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
/* How long a key axis has been held one way, s: r / p the roll and pitch keys, l / rr the left and right hand's keys (two-hand bar).
   sign holds each one's direction (-1, 0, 1); kb counts down after the last key, s. */
const keyHold = { r: 0, p: 0, l: 0, rr: 0, kb: 0, sign: { r: 0, p: 0, l: 0, rr: 0 } };
function holdKey(axis, dir, dt) {
  if (dir && Math.sign(dir) === keyHold.sign[axis]) keyHold[axis] += dt;
  else {
    keyHold[axis] = dir ? dt : 0;
    keyHold.sign[axis] = Math.sign(dir);
  }
}
/* Drone-style rates: small inputs are subtle, hard inputs still hard. Two parts, for phone (touch, tilt) and PC (keys):
     1. Expo curve on the stick amount, rcExpo(x, e): 0 stays 0 and full stays full, but the middle is flattened, so small drags, tilts and
        key taps move the bar much less (e 0.55: 50% stick -> 29% bar).
     2. The bar follows the stick on a critically damped spring (second order) instead of a first-order lerp: it starts moving gently,
        speeds up, and settles into place without a jump at either end. Small corrections use a slow spring; a big, hard input uses a stiff one
        so a full-stick slam still reaches full about as fast as before (~0.3 s roll, ~0.5 s pitch to 95%). Letting go uses the slower release
        spring below. One velocity per axis is kept across out / back / reversal, so switching never jerks. All numbers live in RC. */
const RC = {
  expoR: 0.55,
  expoP: 0.6,
  expoPush: 0.45, // roll, pull-in, push-out (push-out is milder: it must still reach full for wingovers)
  outR: [6, 16],
  outP: [5, 9], // touch / tilt spring W (1/s): [tiny correction, full-stick step]
  kbR: [6, 12],
  kbP: [5, 9],
  kbCapR: 2.2,
  kbCapP: 1.6, // keyboard spring W and travel speed cap (bar units/s)
  snapV: [2.5, 7],
  snapW: 1.7,
  snapHold: 0.3, // snap: stick speed (units/s) from soft to full snap, spring x at full snap, decay (s)
  fine: 0.12 // curve slope at centre (bar per unit of stick): lower = finer small inputs
};
/* Snap: how fast the
     stick itself is moving out (touch and tilt; not keys, which always jump, nor a controller) sets input.snapR / snapP (0..1, held ~snapHold s).
     A quick, hard flick stiffens the move-out spring up to snapW x its full-step value (full roll ~0.17 s instead of ~0.3 s); a slow,
     progressive input (under snapV[0]) keeps the soft spring. */
const snapS = { r: 0, p: 0, tr: null, tp: null };
function snapOf(ax, t, v, dt) {
  const k = ax === 'r' ? 'tr' : 'tp',
    tp = snapS[k];
  snapS[k] = t;
  const out = Math.abs(t) > Math.abs(v) || Math.sign(t) === -Math.sign(v); // moving out or reversing (not easing back)
  const hit = tp == null || !(dt > 0) || !out ? 0 : U.smooth(RC.snapV[0], RC.snapV[1], Math.abs(t - tp) / dt);
  snapS[ax] = Math.max(snapS[ax] * Math.exp(-dt / RC.snapHold), hit);
  return snapS[ax];
}
/* The stick curve: y = F x + (1-F) x^n, x the amount 0..1. F (RC.fine) is the slope at centre, so a thumb's smallest slide moves the bar
     only a little; n is picked per e so 50% stick gives 0.5 - 0.375 e of the bar (e 0.55: 29%), and full stick is still full.
     Every path goes through here: touch, tilt, two thumbs, controller and roll key taps (keys hit the curve at 50%+). */
const stickCurve = fine => {
  const power = {}; // n for each e used
  return (v, e) => {
    const a = Math.min(1, Math.abs(v));
    if (!(e > 0)) return Math.sign(v) * a;
    const n = power[e] || (power[e] = Math.log((0.5 - 0.375 * e - 0.5 * fine) / (1 - fine)) / Math.log(0.5));
    return Math.sign(v) * (fine * a + (1 - fine) * Math.pow(a, n));
  };
};
const rcExpo = stickCurve(RC.fine);
// The controller's stick starts at a third of that slope (0.04), and its first nudge past the deadzone is softened a further 60%, back to
// the curve by a quarter of the stick's travel.
const padCurve = stickCurve(0.04),
  padExpo = (v, e) => (e > 0 ? padCurve(v, e) * lerp(0.4, 1, U.smooth(0, 0.25, Math.min(1, Math.abs(v)))) : padCurve(v, e));
const barV = { r: 0, p: 0 }; // bar velocity per axis (shared by the move-out and release springs)
function barSpring(ax, v, t, W, cap, dt) {
  for (let i = 0, n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n; i < n; i++) {
    barV[ax] += (W * W * (t - v) - 2 * W * barV[ax]) * h;
    if (cap) barV[ax] = clamp(barV[ax], -cap, cap);
    v += barV[ax] * h;
  }
  if (Math.abs(v) >= 1) {
    v = Math.sign(v);
    barV[ax] = 0;
  }
  return v;
}
// Moving out: the bigger the step from where the bar is to where the stick asks, the stiffer the spring (hard inputs stay hard).
const outSpring = (ax, v, t, Ws, cap, dt, sn) =>
  barSpring(ax, v, t, lerp(lerp(Ws[0], Ws[1], U.smooth(0, 1, Math.abs(t - v))), Ws[1] * RC.snapW, sn || 0), cap, dt);
/* Letting go of the bar: the bar eases back to trim on a slow, well damped spring. It starts gently (no jump at release), takes about 1.8 s
     (roll) / 1.4 s (pitch) to 95%, and does not swing past trim. Low down (final approach, upright) it is slower again. Keys, touch and tilt. */
function relSpring(ax, v, t, dt) {
  if (ax === 'p') bar.letGo = 0.15; // (the sim: the bar is on its way back, not a fresh pull-in: src/sim/flight.js vHold)
  const low = S.upright || (S.agl || 999) < 60 ? 0.85 : 1;
  return barSpring(ax, v, t, (ax === 'r' ? 2.6 : 3.4) * low, 0, dt);
}
/* The bar filter. The bar moves in one of four ways, picked here and nowhere else:
     - let go (stick, keys or thumb back at centre): the slow release spring above;
     - easing back while still holding (smaller input on the same side): a quick spring, about 0.35 s to 90%, so a held correction that is
       eased off follows the thumb;
     - moving out or reversing: the move-out spring (stiffer for big steps and flicks; keys also capped in speed);
     - on the run, or at 5x / 10x: a plain first-order follow (k per frame): direct is true. */
const EASE_W = 11; // critically damped: 90% of the step in ~0.35 s
/* The controller's roll. A thumb throws the stick over in a twentieth of a second, which a finger on the glass or a tilted phone can't. So here only
     how far the stick is over and how long it is held count, not how fast it got there: the bar leans in at a slow, even pace, and a short push
     is a small roll. Toward the centre it goes faster, so that a bank can be stopped in time. All of it goes by real seconds, so a faster game
     speed makes the stick no sharper, and neither does flying at 2x to 20x. */
const PAD_ROLL = {
  out: 0.5, // bar units/s, leaning in: the whole way takes a little over 2 s
  soft: 4, // spring W while leaning in: lower starts and ends more gently
  home: 1.4, // bar units/s, back to the centre with the stick held to the other side
  back: 5, // spring W with the stick eased back or let go: 95% in about 1 s
  off: 0.6 // the most roll just off the launch, where hanging upright swings the bar further (UPRIGHT_ROLL_BOOST, src/sim/flight.js)
};
function padFilter(v, t, direct, k, dt) {
  const other = t * v < 0 && Math.abs(v) > 0.02,
    cap = other ? PAD_ROLL.home : PAD_ROLL.out;
  if (t * v >= 0 && Math.abs(t) <= Math.abs(v)) return direct ? lerp(v, t, k) : barSpring('r', v, t, PAD_ROLL.back, 0, dt);
  return direct ? v + clamp((t - v) * k, -cap * dt, cap * dt) : barSpring('r', v, t, PAD_ROLL.soft, cap, dt);
}
function barFilter(ax, v, t, direct, kb, k, dt, sn, byPad) {
  if (byPad) return padFilter(v, t, direct, k, dt);
  if (direct) return lerp(v, t, k);
  if (t === 0) return relSpring(ax, v, t, dt);
  const r = ax === 'r',
    cap = !kb ? 0 : r ? RC.kbCapR : RC.kbCapP;
  if (Math.abs(t) < Math.abs(v) - 1e-3 && Math.sign(t) === Math.sign(v)) return barSpring(ax, v, t, EASE_W, cap, dt);
  return outSpring(ax, v, t, kb ? (r ? RC.kbR : RC.kbP) : r ? RC.outR : RC.outP, cap, dt, sn);
}

/* ---------- Gamepad (PC; GameSir Nova = standard XInput layout) ----------
     Left stick flies the bar (X roll, Y pitch, up = same as W), right stick looks around (eases back like the mouse), A = the tap
     (run / prone / upright / resume), Start pauses (B resumes), X changes camera, LB / RB loosen / tighten the VG, D-pad up / down one sim speed
     faster / slower (PAD_SPEEDS).
     LT / RT look at the instrument on that side of the bar, as far as they are squeezed (render/vario.js reads pad.trig).
     Held while flying prone: A = 2x, B = 5x, Y = 10x (PAD_HOLD below).
     Optional TWIN STICK (Settings): left stick Y = left hand, right stick Y = right hand, mixed by handMix(); D-pad looks.
     The sticks are polled once a frame by padTick (only while a pad is connected) and read by readInput like keys and touch. */
const PAD_HOLD = [
    [0, 2], // A held: 2x
    [1, 5], // B held: 5x
    [3, 10] // Y held: 10x
  ],
  PAD_SPEEDS = [1, 2, 5, 10, 20], // what D-pad up and down step through
  PAD_Y = 3,
  PAD_HOLD_S = 0.3; // seconds a button must be held before it counts as a hold (a shorter press is a tap)
const hands = { L: { id: null, y0: 0, y: 0, u: 0 }, R: { id: null, y0: 0, y: 0, u: 0 }, on: store.get('bar2') === '1' };
const bar2On = () => hands.on && document.body.classList.contains('dev'); // (the two-hand bar is a DEV screen option)
const coarse = !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
const syncBar2 = () => {
  document.body.classList.toggle('bar2', bar2On());
  document.body.classList.toggle('coarse', coarse);
};
// Two hands on one bar. uL, uR: how far each hand pushes out (key Up / W, drag up: +1). Returns bar values: both hands out = p < 0; one hand
// out further turns you away from it, as on a real bar (right hand out shifts your weight left): r = uL - uR.
const handMix = (uL, uR) => ({ r: clamp(uL - uR, -1, 1), p: -(uL + uR) / 2 });
const pad = {
  on: false,
  rolls: false, // the stick was the last to roll the wing
  name: '',
  lx: 0,
  ly: 0,
  rx: 0,
  ry: 0,
  act: 0,
  trig: [0, 0], // how far LT and RT are squeezed, 0..1
  prev: [],
  hold: {}, // seconds each PAD_HOLD button has been held
  sens: store.get('padSens') || 'normal',
  twin: store.get('padTwin') === '1',
  // Is a stick being held over? By the stick and not by the bar, because half a stick is still little bar
  steers: () => pad.on && Math.max(Math.hypot(pad.lx, pad.ly), pad.twin ? Math.hypot(pad.rx, pad.ry) : 0) > 0.15
};
const PAD_EXPO = { soft: 1.35, normal: 1, sharp: 0.6 },
  PAD_DZ = 0.12;
// Past 88% of the throw counts as full, and the round
// stick gate is squared off, so a diagonal (pull in and bank together) reaches full on both axes instead of ~70% each.
const PAD_OUT = 0.88;
const padDz = (x, y) => {
  const m = Math.hypot(x, y);
  if (m < PAD_DZ) return [0, 0];
  const mm = Math.min(1, (m - PAD_DZ) / (PAD_OUT - PAD_DZ)),
    sq = m / Math.max(Math.abs(x), Math.abs(y));
  return [clamp((x / m) * mm * sq, -1, 1), clamp((y / m) * mm * sq, -1, 1)];
};
const padToast = t => {
  let d = document.getElementById('padToast');
  if (!d) {
    d = document.createElement('div');
    d.id = 'padToast';
    d.style.cssText =
      'position:fixed;left:50%;top:14px;transform:translateX(-50%);background:rgba(0,0,0,.72);color:#fff;padding:8px 16px;border-radius:8px;font:14px system-ui,sans-serif;z-index:99;pointer-events:none;transition:opacity .4s';
    document.body.append(d);
  }
  d.textContent = t;
  d.style.opacity = 1;
  clearTimeout(d._t);
  d._t = setTimeout(() => {
    d.style.opacity = 0;
  }, 2600);
};
let padRaf = 0;
/* Any connected pad is used, whatever its layout. One with the standard layout is read as it is; any other is read through a
     button map: a saved one (SETTINGS > CONTROLLER > Set up buttons, kept per controller name) or, until then, the same numbers as
     standard. padPick returns a standard-shaped view, so everything below reads the pad the same way. */
const PAD_SLOTS = [
  ['Left stick: push RIGHT', 'ax0'],
  ['Left stick: push DOWN', 'ax1'],
  ['Right stick: push RIGHT', 'ax2'],
  ['Right stick: push DOWN', 'ax3'],
  ['A (bottom button)', 0],
  ['B (right button)', 1],
  ['X (left button)', 2],
  ['Y (top button)', 3],
  ['LB (left bumper)', 4],
  ['RB (right bumper)', 5],
  ['LT (left trigger)', 6],
  ['RT (right trigger)', 7],
  ['Back / Select', 8],
  ['Start / Menu', 9],
  ['D-pad UP', 12],
  ['D-pad DOWN', 13],
  ['D-pad LEFT', 14],
  ['D-pad RIGHT', 15]
];
const padMapKey = g => 'padMap:' + (g.id || '').slice(0, 80);
const padMaps = {}; // the button maps read so far, by key (null: none saved)
function padMapOf(g) {
  const k = padMapKey(g);
  if (!(k in padMaps)) {
    try {
      padMaps[k] = JSON.parse(store.get(k) || 'null');
    } catch (e) {
      padMaps[k] = null;
    }
  }
  return padMaps[k];
}
function savePadMap(g, map) {
  store.set(padMapKey(g), map ? JSON.stringify(map) : '');
  padMaps[padMapKey(g)] = map;
}
const PAD_LT = 6,
  PAD_RT = 7;
/* A trigger that reads as an axis runs from its rest to the far end of the axis. When it is set up it is caught on the way there (padSetup), so what
   is saved as `at` only says which way it goes: this puts the end of its travel there, or a trigger pulled part of the way would count as full. */
const fullTravel = c => (c && typeof c === 'object' && Math.abs(c.rest) <= 1.05 ? { ...c, at: Math.sign(c.at - c.rest) || 1 } : c);
const srcVal = (g, c) => {
  // a mapped control's value 0..1: a button, or an axis moved from rest toward where it was when set up
  if (c == null) return 0;
  if (typeof c === 'number') {
    const b = g.buttons[c];
    return b ? b.value || (b.pressed ? 1 : 0) : 0;
  }
  const v = g.axes[c.a];
  if (v == null) return 0;
  if (Math.abs(c.rest) > 1.05) return Math.abs(v - c.at) < 0.15 ? 1 : 0; // a hat switch (one axis for the whole D-pad)
  return clamp((v - c.rest) / (c.at - c.rest || 1), 0, 1);
};
function padView(g) {
  const m = padMapOf(g);
  if (!m && g.mapping === 'standard') return g;
  const axes = [0, 1, 2, 3].map(i => {
    const c = m && m['ax' + i];
    return c ? clamp((g.axes[c.a] - (c.mid || 0)) * Math.sign(c.at - c.rest), -1, 1) || 0 : g.axes[i] || 0;
  });
  const buttons = [];
  for (let i = 0; i < 17; i++) {
    const v = srcVal(g, m ? (i === PAD_LT || i === PAD_RT ? fullTravel(m[i]) : m[i]) : i);
    buttons.push({ pressed: v > 0.5, value: v });
  }
  return { id: g.id, axes, buttons, vibrationActuator: g.vibrationActuator };
}
const allPads = () => (navigator.getGamepads ? navigator.getGamepads() : []);
// The connected pad to use, as the browser gives it: one with the standard layout first.
function padRaw() {
  const on = Array.from(allPads()).filter(g => g && g.connected);
  return on.find(g => g.mapping === 'standard') || on[0] || null;
}
function padPick() {
  const g = padRaw();
  return g ? padView(g) : null;
}
/* Set up buttons: press each control in turn (on-screen Skip / Cancel / Clear). Saved for this controller's name. */
const padWiz = { on: false };
function padSetup() {
  const g0 = padRaw();
  if (!g0) {
    padToast('No controller found. Press a button on it first.');
    return;
  }
  const box = document.createElement('div');
  box.id = 'padWiz';
  box.style.cssText =
    'position:fixed;inset:0;z-index:99;background:rgba(0,0,0,.82);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font:600 18px system-ui;text-align:center;padding:20px';
  box.innerHTML =
    '<div id="padWizT"></div><div id="padWizS" style="font-weight:400;font-size:14px;opacity:.75"></div><div style="display:flex;gap:10px"><button id="padWizSkip">SKIP</button><button id="padWizClear">USE DEFAULT</button><button id="padWizX">CANCEL</button></div>';
  document.body.append(box);
  const map = {},
    snap = g => ({ a: Array.from(g.axes), b: g.buttons.map(b => b.pressed) });
  const TRIGGER_WAIT = 40; // frames
  let i = 0,
    rest = null,
    held = 0, // frames that a trigger's button has been down
    wait = true;
  const show = () => {
    $('padWizT').textContent = i + 1 + ' / ' + PAD_SLOTS.length + ': ' + PAD_SLOTS[i][0];
    $('padWizS').textContent = 'Controller: ' + (g0.id || '').slice(0, 60);
  };
  const end = msg => {
    padWiz.on = false;
    box.remove();
    if (msg) padToast(msg);
  };
  const next = () => {
    i++;
    held = 0;
    wait = true;
    if (i >= PAD_SLOTS.length) {
      savePadMap(g0, map);
      end('Buttons saved for this controller');
    } else show();
  };
  $('padWizSkip').onclick = next;
  $('padWizX').onclick = () => end('Button setup cancelled');
  $('padWizClear').onclick = () => {
    savePadMap(g0, null);
    end('Controller back to its default layout');
  };
  padWiz.on = true;
  show();
  const loop = () => {
    if (!padWiz.on) return;
    requestAnimationFrame(loop);
    const g = allPads()[g0.index];
    if (!g) return;
    const s = snap(g);
    if (wait) {
      if (s.b.every(x => !x) && (!rest || s.a.every((v, j) => Math.abs(v - rest.a[j]) < 0.3))) {
        wait = false;
        rest = rest || s;
      }
      return;
    } // everything let go: start listening
    const bi = s.b.findIndex((x, j) => x && !rest.b[j]);
    let ai = -1,
      dv = 0.5;
    s.a.forEach((v, j) => {
      const d = Math.abs(v - rest.a[j]);
      if (d > dv) {
        dv = d;
        ai = j;
      }
    });
    const slot = PAD_SLOTS[i][1],
      trigger = slot === PAD_LT || slot === PAD_RT;
    if (typeof slot === 'string') {
      if (ai < 0) return;
      map[slot] = { a: ai, rest: 0, mid: 0, at: Math.sign(s.a[ai] - rest.a[ai]) };
    } // a stick: its axis and which way is right / down
    // Many controllers report a trigger twice: as a button (on or off) and as an axis (how far). The axis is the better one, so wait a moment for it.
    else if (trigger && bi >= 0 && ai < 0 && ++held < TRIGGER_WAIT) return;
    else if (bi >= 0 && !(trigger && ai >= 0)) map[slot] = bi;
    else if (ai >= 0)
      map[slot] = { a: ai, rest: rest.a[ai], at: s.a[ai] }; // a trigger or D-pad that reads as an axis
    else return;
    next();
  };
  requestAnimationFrame(loop);
}
// What to do for a tap, in prompts that say TAP
const tapWord = () => (pad.on ? 'PRESS A' : 'TAP');
const padSync = () => {
  document.body.classList.toggle('padOn', pad.on); // (the buttons on the flight display then say which one of the controller's they are: data-pad)
  for (const id of ['btnRate', 'btnSpeed20']) $(id).dataset.pad = pad.twin ? '' : '\u2195'; // (one of the two is on the screen)
  const e = document.getElementById('padStat');
  if (e) e.textContent = pad.on ? 'Connected: ' + pad.name : 'No controller found. Press a button on it.';
};
function padTick() {
  if (padWiz.on) {
    padRaf = requestAnimationFrame(padTick);
    return;
  } // setting up buttons: the pad does nothing else
  const g = padPick();
  if (!g) {
    pad.on = false;
    pad.lx = pad.ly = pad.rx = pad.ry = pad.trig[0] = pad.trig[1] = 0;
    padRaf = 0;
    padSync();
    padCaps();
    return;
  }
  padRaf = requestAnimationFrame(padTick);
  const ax = g.axes,
    b = i => !!(g.buttons[i] && g.buttons[i].pressed);
  const L = padDz(ax[0] || 0, ax[1] || 0),
    R = padDz(ax[2] || 0, ax[3] || 0);
  [pad.lx, pad.ly] = L;
  [pad.rx, pad.ry] = R;
  pad.trig[0] = (g.buttons[PAD_LT] && g.buttons[PAD_LT].value) || 0;
  pad.trig[1] = (g.buttons[PAD_RT] && g.buttons[PAD_RT].value) || 0;
  // look: right stick (twin stick: D-pad instead), the camera code eases it back on its own once camLook.id is free and nothing is held
  const [lx, ly] = pad.twin ? [b(15) - b(14), b(13) - b(12)] : R;
  if (state !== 'setup' && camLook.id === null && (lx || ly)) {
    // (at the set-up area the right stick turns you: ui/setup-walk.js)
    camLook.pad = true; // (a smoother way round for a stick: padLook in render/camera.js)
    camLook.yaw = clamp(lx * 1.2, -1.2, 1.2);
    camLook.pit = clamp(-ly * 1.2, -1.2, 1.2);
  }
  pad.act = L[0] || L[1] || (pad.twin && (R[0] || R[1])) ? 1 : 0;
  const press = [];
  for (let i = 0; i < 16; i++) {
    const d = b(i);
    press[i] = d && !pad.prev[i];
    pad.prev[i] = d;
  }
  if (SW.workshop.pad(press, L, R)) return void padCaps(); // the garage is open (src/workshop/door.js)
  if (SW.dream.on() && press[9]) SW.dream.wake(); // Start: skip the dream (src/scenes/dream-flight.js)
  if (SW.alpsArrival.pad(press)) return void padCaps(); // the flight in (src/scenes/alps-arrival.js)
  if (SW.greatDay.pad(press)) return void padCaps(); // a scene to watch (src/scenes/great-day.js)
  if (padMenu(press, L)) return; // a menu or screen is open: the controller moves through it (below)
  if (state === 'setup') {
    setupArea.pad(press, b);
    if (press[9]) togglePause(); // Start
    return;
  }
  if (state === 'ready' && SW.day.on && press[1]) setupArea.toSetup(); // B on the ramp of a Full day: back to the set-up area
  if (press[0]) {
    if (state === 'paused') togglePause();
    else if (!SW.autopilot.tapped()) launchTap();
  } // A (tap: run, prone, upright, flare)
  /* Hold a face button for faster time, only while held (PAD_HOLD: button number -> speed). A tap on A still runs, goes prone, upright
     and flares, so a hold counts only after PAD_HOLD_S seconds, flying prone (never on the ramp, the run, just off launch upright, or
     upright on final). B still resumes from pause. Two held: the faster wins. Letting go goes back to the speed from before. */
  {
    const dt = 1 / 60;
    let want = 0;
    if (!b(PAD_Y) && pad.hold[PAD_Y] > 0 && pad.hold[PAD_Y] <= PAD_HOLD_S) SW.monkey.toggle(); // Y, a tap: the monkey bar (src/sim/monkey-bar.js)
    for (const [i, x] of PAD_HOLD) {
      pad.hold[i] = b(i) ? (pad.hold[i] || 0) + dt : 0;
      if (pad.hold[i] > PAD_HOLD_S) want = Math.max(want, x);
    }
    if (!(state === 'flying' && !S.upright)) want = 0;
    if (want && pad.held !== want) {
      if (!pad.held) pad.was = SW.autopilot.on() ? 1 : simSpeed;
      pad.held = want;
      SW.setSimSpeed(want);
    } else if (!want && pad.held) {
      pad.held = 0;
      SW.setSimSpeed(pad.was || 1);
    }
  }
  if (press[9] || (press[1] && state === 'paused')) {
    if (document.getElementById('menu').hidden) togglePause(); // (menus: leave to the mouse)
  } // Start; B resumes
  if (press[2] && state !== 'paused') toggleCam(); // X
  if (press[8]) {
    const hb = document.getElementById('btnHowPause');
    if (state === 'paused' && hb) hb.click();
  } // Back: How to fly (from pause)
  if (state === 'flying' || state === 'ready' || state === 'launch') {
    if (press[4]) setVG(vgS.target - 0.25); // LB: one click looser (a quarter)
    if (press[5]) setVG(vgS.target + 0.25); // RB: one click tighter
    // D-pad up: one sim speed faster, down: one slower (not while a face button holds one)
    if (!pad.twin && !pad.held && (press[12] || press[13])) {
      const next = press[12] ? PAD_SPEEDS.find(k => k > litSpeed) : PAD_SPEEDS.findLast(k => k < litSpeed);
      if (next) SW.setSimSpeed(next);
    }
  }
}
/* Menus with the controller. While any screen is open (main menu,
     settings, pause, results, HOW TO FLY, HUD settings, bests, dev), the D-pad or left stick moves a highlight to the nearest button
     that way, A presses it (ticks a box, steps a dropdown), B goes back (or resumes from pause), Start still pauses / resumes.
     The highlight stays on the page you see. LT / RT turn it, and D-pad left / right where there are pages: they press the buttons marked
     data-turn="-1" and "1" (ui/journal.js). Small caps on the buttons say what A, B, LT and RT do (padCaps).
     The highlighted button looks as it does under the mouse: give a :hover rule .padFocus too. */
const PAD_BACK = [
  'mixDone',
  'btnHowtoBack',
  'btnDevBack',
  'btnHudBack',
  'btnGfxBack',
  'btnBoardClose',
  'btnClipsBack',
  'igcBack',
  'btnResume',
  'btnStepBack',
  'btnVanOut'
];
const padVis = el => !!el && !el.hidden && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
let padFoc = null; // the button highlighted now
// Move the highlight to e (null: none).
function padFocus(e) {
  if (padFoc) padFoc.classList.remove('padFocus');
  padFoc = e;
  if (!e) return;
  e.classList.add('padFocus');
  e.focus({ preventScroll: true });
}
// Is e on the page of the notebook that is turned to?
function padOnPage(e) {
  const leaf = e.closest('.jLeaf');
  if (!leaf) return true;
  const page = leaf.getBoundingClientRect();
  return Array.from(e.getClientRects()).some(r => {
    const x = r.left + r.width / 2;
    return x > page.left && x < page.right;
  });
}
/* The caps: the controller's buttons, each on the corner of what it presses. on: { A, B, LT, RT }, each an element or nothing. */
const padCapEls = {};
function padCaps(on = {}) {
  for (const name of ['A', 'B', 'LT', 'RT']) {
    const e = on[name];
    let cap = padCapEls[name];
    if (!e) {
      if (cap) cap.hidden = true;
      continue;
    }
    if (!cap) {
      cap = padCapEls[name] = document.createElement('kbd');
      cap.className = 'padCap';
      cap.textContent = name;
      cap.setAttribute('aria-hidden', 'true');
      document.body.append(cap);
    }
    const r = e.getBoundingClientRect(),
      x = clamp(name === 'A' || name === 'RT' ? r.right : r.left, 14, window.innerWidth - 14),
      y = clamp(r.top, 12, window.innerHeight - 12);
    cap.hidden = false;
    cap.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`;
  }
}
function padBack(ov) {
  return (
    PAD_BACK.map(id => document.getElementById(id)).find(e => padVis(e) && ov.contains(e)) ||
    Array.from(ov.querySelectorAll('#ccBtns .btn')).find(e => /^(BACK|CLOSE)$/.test(e.textContent)) // (career mode's pages)
  );
}
function padMenu(press, L) {
  const ovs = Array.from(document.querySelectorAll('.overlay')).filter(padVis);
  if (!ovs.length) {
    padFocus(null);
    padCaps();
    return false;
  }
  const ov = ovs[ovs.length - 1]; // the one drawn on top
  if (press[9]) {
    if (ov.id === 'soundMix') $('mixDone').click();
    else if (state === 'paused' || state === 'flying') togglePause();
    return true;
  } // Start
  const items = Array.from(ov.querySelectorAll('button, a[href], input, select, [role=radio], [tabindex]:not([tabindex="-1"])'))
    .concat((ov.id !== 'tdVeil' && document.getElementById('tdChip')) || []) // (DEV: the playtest run's button lies over the screens: src/testdrive)
    .filter(e => padVis(e) && !e.disabled && !e.dataset.turn && padOnPage(e));
  const turner = way => Array.from(ov.querySelectorAll(`[data-turn="${way}"]`)).find(padVis),
    turners = { '-1': turner(-1), 1: turner(1) },
    paged = !!(turners[-1] || turners[1]),
    way = press[7] || (paged && press[15]) ? 1 : press[6] || (paged && press[14]) ? -1 : 0;
  if (way) {
    const b = turners[way];
    if (b && !b.disabled) {
      b.click();
      padFocus(null);
      pad.turned = true; // (the highlight starts on the new page)
    }
    return true;
  }
  const open = b => b && !b.disabled && b;
  if (!items.length) {
    padFocus(null);
    padCaps({ LT: open(turners[-1]), RT: open(turners[1]) });
    return true;
  }
  // Start where the page put focus (e.g. LAUNCH AGAIN after a flight), else on the option picked, else the first button.
  if (!items.includes(padFoc))
    padFocus(
      (pad.turned && items.find(e => e.closest('.jLeaf'))) ||
        items.find(e => e === document.activeElement) ||
        items.find(e => e.getAttribute('aria-checked') === 'true') ||
        items[0]
    );
  pad.turned = false;
  const back = padBack(ov);
  padCaps({ A: padFoc, B: back, LT: open(turners[-1]), RT: open(turners[1]) });
  // direction: D-pad edges, or the left stick past 60% with repeat every 0.25 s
  const now = performance.now();
  let dx = 0,
    dy = 0;
  if (press[12]) dy = -1;
  else if (press[13]) dy = 1;
  else if (press[14]) dx = -1;
  else if (press[15]) dx = 1;
  else if (Math.hypot(L[0], L[1]) > 0.6) {
    if (!pad.navT || now - pad.navT > 250) {
      pad.navT = now;
      if (Math.abs(L[0]) > Math.abs(L[1])) dx = Math.sign(L[0]);
      else dy = Math.sign(L[1]);
    }
  } else pad.navT = 0;
  if (dx && ov.id === 'soundMix' && padFoc.type === 'range') {
    padFoc.value = String(Number(padFoc.value) + dx * 5);
    padFoc.dispatchEvent(new Event('input', { bubbles: true }));
    padFoc.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  if (dx || dy) {
    const r0 = padFoc.getBoundingClientRect(),
      cx = r0.left + r0.width / 2,
      cy = r0.top + r0.height / 2;
    let best = null,
      bd = 1e9;
    for (const e of items) {
      if (e === padFoc) continue;
      const r = e.getBoundingClientRect(),
        ex = r.left + r.width / 2 - cx,
        ey = r.top + r.height / 2 - cy,
        along = ex * dx + ey * dy,
        across = Math.abs(ex * dy) + Math.abs(ey * dx);
      if (along <= 2) continue;
      const d = along + 2.5 * across;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    if (best) {
      padFocus(best);
      if (!paged || !best.closest('.jLeaf')) best.scrollIntoView({ block: 'nearest' }); // (never turns a page)
    }
  }
  if (press[0]) {
    // A
    if (padFoc.tagName === 'SELECT') {
      padFoc.selectedIndex = (padFoc.selectedIndex + 1) % padFoc.options.length;
      padFoc.dispatchEvent(new Event('change'));
    } else padFoc.click();
  }
  if (press[1] && back) back.click(); // B
  return true;
}
/* Controller rumble: the controller rumbles exactly when the phone vibrates: every vibrate() call (ui/hud.js) also pulses the pad,
     as long as that pulse. p: a vibrate() pattern (ms, or [on, off, on, ...]). Gamepad vibration API (Chrome / Edge; others may ignore it).
     SETTINGS > CONTROLLER > Rumble turns it off. */
pad.vib = store.get('padVib') !== '0';
function padPulse(p) {
  const on = Array.isArray(p) ? p.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0) : +p || 0,
    g = on > 0 && pad.vib ? padPick() : null,
    motor = g && g.vibrationActuator;
  if (!motor || !motor.playEffect) return;
  try {
    motor
      .playEffect('dual-rumble', {
        startDelay: 0,
        duration: Math.min(600, on),
        strongMagnitude: clamp(on / 300, 0.25, 0.9),
        weakMagnitude: 0.5
      })
      .catch(() => {});
  } catch (e) {
    /* unsupported */
  }
}
function padStart(g) {
  pad.on = true;
  pad.name = ((g && g.id) || 'Controller').replace(/\s*\(.*$/, '').slice(0, 40);
  padToast('Controller connected: ' + pad.name);
  padSync();
  if (!padRaf) padRaf = requestAnimationFrame(padTick);
}
window.addEventListener('gamepadconnected', e => {
  padStart(e.gamepad);
  if (e.gamepad.mapping !== 'standard' && !padMapOf(e.gamepad))
    setTimeout(() => padToast('If the buttons are wrong: SETTINGS > CONTROLLER > Set up buttons'), 2500);
});
window.addEventListener('gamepaddisconnected', () => {
  if (!padPick()) {
    pad.on = false;
    padToast('Controller disconnected');
    padSync();
    padCaps();
    if (state === 'flying') togglePause();
  }
});
{
  const g0 = padPick();
  if (g0) padStart(g0);
}
for (const id of ['h2L', 'h2R']) {
  const d = document.createElement('div');
  d.id = id;
  d.append(document.createElement('i'));
  document.body.append(d);
}
// A settings tick box: shows `on`, and saves '1' or '0' under key when changed, after set(ticked).
function tickBox(id, key, on, set) {
  $(id).checked = on;
  $(id).addEventListener('change', e => {
    set(e.target.checked);
    store.set(key, e.target.checked ? '1' : '0');
  });
}
tickBox('optBar2', 'bar2', hands.on, on => {
  hands.on = on;
  syncBar2();
});
new MutationObserver(syncBar2).observe(document.body, { attributes: true, attributeFilter: ['class'] });
syncBar2();
$('padSens').value = pad.sens;
$('padSens').addEventListener('change', e => {
  pad.sens = e.target.value;
  store.set('padSens', pad.sens);
});
tickBox('optPadVib', 'padVib', pad.vib, on => (pad.vib = on));
$('btnPadSetup').addEventListener('click', padSetup);
tickBox('optPadTwin', 'padTwin', pad.twin, on => ((pad.twin = on), padSync()));
// Stick -> bar, same expo as touch. Returns {r,p} in the keys' convention (W = +1 pitch).
function padBar() {
  const eK = PAD_EXPO[pad.sens] || 1,
    ex = (v, e) => padExpo(v, clamp(e * eK, 0, 0.95));
  // Twin stick: the sticks are two hands on one bar, and it takes both to fly it.
  // - Both sticks sideways shift your weight: both left = a left turn at 90% roll, one stick alone half that.
  // - Twisting the bar banks harder: left stick down (left hand in) and right stick up (right hand out) = full roll left, which at speed
  //   goes on into the hard bank, beyond what both sticks left give. The two add up, capped at full.
  // - Both down = pull in, both up = push out; one stick alone gives half. Opposite up / down cancel in pitch (it is a twist, not a pull).
  // - The J (both pulled in, then both swept round and up to one side) banks and pushes out together: the wingover entry that way.
  if (pad.twin) {
    // (each hand gets the stick curve first, then the hands are mixed, so the mix itself stays linear)
    const eR = padRollE(),
      hx = v => ex(v, eR),
      hy = v => ex(v, v < 0 ? RC.expoPush : RC.expoP);
    const lat = (hx(pad.lx) + hx(pad.rx)) / 2,
      twist = (hy(pad.ly) - hy(pad.ry)) / 2;
    return { r: clamp(0.9 * lat - twist, -1, 1), p: clamp((hy(pad.ly) + hy(pad.ry)) / 2, -1, 1) };
  }
  const p = pad.ly; // stick up = push out (p < 0), like W; stick down = pull in, like S
  return { r: ex(pad.lx, padRollE()), p: ex(p, p < 0 ? RC.expoPush : RC.expoP) };
}
// A softer roll curve for the stick:
// half stick gives 20% roll, and 16% on the run and for the first ~3 s off launch, easing back by 6 s.
const justOff = () => (state === 'flying' && S.ldT0 ? 1 - U.smooth(3, 6, S.airT) : 0); // 1 just off the launch .. 0
const padRollE = () => lerp(0.8, 0.9, state === 'ready' || state === 'launch' ? 1 : justOff());
/* How far the finger has slid for pitch: 0 where it went down, 1 at a full pull-in (DRAG_IN px), below 0 pushed out.
     A finger that slides on past a full pull-in in flight takes the end of the range with it (farIn), and on the way back the whole way counts:
     the bar comes out from the first pixel, and is at trim where the finger went down. It lasts until the finger is back there or lifted. */
const DRAG_IN = 110; // px
let farIn = DRAG_IN;
function dragPitch() {
  const px = (touch.y - touch.y0) * (invertPitch ? -1 : 1);
  if (px <= 0) farIn = DRAG_IN;
  else if (state === 'flying' && !S.upright) farIn = Math.max(farIn, px);
  return px / (px > 0 ? farIn : DRAG_IN);
}
function readInput(dt) {
  bar.letGo = Math.max(0, bar.letGo - dt);
  let r = 0,
    p = 0;
  let kr = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
  let kp = ((keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0)) * (invertPitch ? -1 : 1); // down arrow / S dives (pull in, p > 0), up arrow / W climbs (push out)
  const b2 = bar2On();
  let b2key = false;
  if (b2) kr = kp = 0; // (A / D and the arrows' left / right are free in two-hand mode)
  holdKey('r', kr, dt);
  holdKey('p', kp, dt);
  const onRun = state === 'ready' || state === 'launch',
    fast = SW.fastTime.on() && !SW.autopilot.holdsBar() ? SW.fastTime : null, // 10x and 20x: a finer bar (src/sim/fast-time.js)
    LS = SW.launchStance,
    keyIn = kp > 0 && LS.keysHold(); // a pull-in key on the launch holds the nose level, and builds up from there once you fly
  if (keyIn && !onRun) keyHold.p = Math.min(keyHold.p, 0.6);
  // Tilt or touch, never both (input/steering.js). Keys and controllers add to either.
  const byTilt = steering.by() === 'tilt',
    byDrag = !byTilt && touch.active;
  /* Tilt steers from the way the phone is held at launch or at the last RESUME. A pause forgets that level, and the first frame of flying
     after it takes a new one, so a phone picked up at another angle doesn't hold the bar pushed out or pulled in. The same line serves a
     switch to tilt and a first reading that comes late. Until there is a level, tilt leaves the bar at the centre. */
  if (state === 'paused') tilt.levelled = false;
  else if (byTilt && !tilt.levelled) {
    calibrate();
    LS.levelAgain(); // (standing on the launch: only once the phone is held still)
  }
  // In flight a tap is gentle and holding a key builds the input up to full over about 1.5 s. On the launch run the bar needs fine,
  // small corrections, so a key starts from nothing and leans in gradually (about 0.4 after half a second, 0.85 at most).
  // Roll keys go through the expo too: a tap is ~0.29 bank input, a long hold still reaches full.
  const amtOf = onRun
    ? t => 0.85 * U.smooth(0, 1.3, t)
    : t => rcExpo(lerp(fast ? fast.keyStart : 0.5, 1, U.smooth(0, 1.6, fast ? t * fast.keyRush : t)), RC.expoR);
  // Pitch: a tap on a pitch key is a small, gentle bar movement (15%) and holding it builds smoothly to full.
  const amtP = keyIn ? t => LS.keyPull(onRun ? t : 1) : onRun ? t => 0.85 * U.smooth(0, 1.3, t) : t => lerp(0.15, 1, U.smooth(0, 1.6, t));
  // Push-out (p < 0) is easier to reach than pull-in on a phone (wingovers need it): full push at a shorter drag / smaller tilt (kPush), and
  // a gentler curve. The boost builds in with the drag, so a tiny push is as fine as a tiny pull.
  const pushK = (v, kPush) => (v < 0 ? Math.max(-1, v * (1 + (kPush - 1) * U.smooth(0, 1 / kPush, -v))) : v),
    expoP = v => rcExpo(v, v < 0 ? RC.expoPush : RC.expoP);
  if (byDrag) {
    r = rcExpo(clamp((touch.x - touch.x0) / 220, -1, 1), RC.expoR);
    p = expoP(pushK(clamp(dragPitch(), -1, 1), 1.6));
  } // drag up = climb, down = dive; bank needs a long drag (220 px for full bank)
  if (kr || kp) {
    r = clamp(r + kr * amtOf(keyHold.r), -1, 1);
    p = clamp(p + kp * amtP(keyHold.p), -1, 1);
  } // WASD / arrows add to (and can be mixed with) a mouse or touch drag
  else if (byTilt && tilt.levelled) {
    r = rcExpo(dz(clamp((tilt.roll - tilt.cRoll) / 35, -1, 1), 0.05), RC.expoR);
    const tip = clamp(tiltTip() / 24, -1, 1),
      rest = tip < 0 && state === 'flying' && staysUpright() ? HILLS_REST / 24 : 0.06;
    p = expoP(pushK(dz(tip, rest), 1.5));
    if (invertPitch) p = -p;
  }
  if (b2) {
    // two-hand bar (dev option): each hand pushes out (up) or pulls in (down); the pair mixes into pitch and roll (handMix)
    const sg = invertPitch ? -1 : 1,
      uL = ((keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0)) * sg,
      uR = ((keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0)) * sg;
    holdKey('l', uL, dt);
    holdKey('rr', uR, dt);
    if (uL || uR) {
      const bothIn = uL < 0 && uR < 0 && LS.keysHold(); // (as one pull-in key)
      if (bothIn && !onRun) for (const h of ['l', 'rr']) keyHold[h] = Math.min(keyHold[h], 0.6);
      const amt = bothIn ? t => LS.keyPull(onRun ? t : 1) : amtP,
        m = handMix(uL * amt(keyHold.l), uR * amt(keyHold.rr));
      r = clamp(r + rcExpo(m.r, RC.expoR), -1, 1);
      p = clamp(p + m.p, -1, 1);
      b2key = true;
    }
    const hu = h => {
      if (h.id === null) return 0;
      let dy = clamp((h.y - h.y0) / 110, -1, 1);
      if (invertPitch) dy = -dy;
      return -expoP(pushK(dy, 1.6));
    }; // hand 'up' = drag up
    hands.L.u = hu(hands.L);
    hands.R.u = hu(hands.R);
    if (hands.L.id !== null || hands.R.id !== null) {
      const m = handMix(hands.L.u, hands.R.u);
      r = clamp(r + rcExpo(m.r, RC.expoR), -1, 1);
      p = clamp(p + m.p, -1, 1);
    }
    if (coarse) {
      const a = $('h2L'),
        c = $('h2R');
      a.firstChild.style.top = 50 - hands.L.u * 45 + '%';
      c.firstChild.style.top = 50 - hands.R.u * 45 + '%';
    }
  }
  if (pad.on && (pad.lx || pad.ly || pad.rx || pad.ry)) {
    const q = padBar(),
      g = onRun ? 0.85 : 1,
      pp = invertPitch ? -q.p : q.p;
    r = clamp(r + q.r * g * lerp(1, PAD_ROLL.off, justOff()), -1, 1);
    if (q.r) pad.rolls = true;
    p = clamp(p + pp * g, -1, 1);
  }
  if (kr || b2key || byDrag || (byTilt && !pad.steers())) pad.rolls = false;
  if (!b2) r = SW.keyBank.roll(kr, r, dt, byDrag || (pad.on && !!(pad.lx || (pad.twin && (pad.rx || pad.ly || pad.ry)))));
  const k = Math.min(1, dt * (fast ? fast.follow : onRun && !byDrag && !byTilt ? 4 : 10)); // keyboard on the run: softer onset and release
  if (fast) {
    r = fast.roll(clamp(r, -1, 1), dt, !!kr || b2key);
    p = fast.pitch(clamp(p, -1, 1));
  }
  // The bar thrown right out and pulled in (src/sim/snap-push.js). It goes by the way of the finger, the phone or the stick, before the curves above
  const way = byDrag
      ? dragPitch()
      : pad.on && pad.act
        ? (pad.twin ? (pad.ly + pad.ry) / 2 : pad.ly) * (invertPitch ? -1 : 1)
        : byTilt && tilt.levelled
          ? (tiltTip() / 24) * (invertPitch ? -1 : 1)
          : 0,
    snap = SW.snapPush.watch(p, clamp(way, -1, 1), b2 ? 0 : kp, dt);
  p = snap.p;
  r *= SW.cold.grip; // (numb hands: src/sim/cold.js. 1 as long as you are warm. Pulling in stays as it is)
  if (p < 0) p *= SW.cold.grip;
  // VG on: a tight sail answers small pitch inputs with bigger movements (src/sim/vg.js); roll gets stiffer instead. On the way out of a full
  // dive (S.deepK, src/sim/flight.js) that fades toward a full pull, so the bar answers there from the start as well.
  // A push gets less of it from 0.4 to 0.8 of the travel, so that the stall is as far out as with the VG loose.
  if (vgS.v > 0) p *= 1 + 0.4 * vgS.v * (p > 0 ? 1 - (S.deepK || 0) * Math.min(1, p) : 1 - U.smooth(0.4, 0.8, -p));
  r = clamp(r, -1, 1);
  p = clamp(p, -1, 1);
  [r, p] = SW.monkey.bar(r, p, dt); // feet on the bar: not much of it is left
  const fastSim = typeof simSpeed !== 'undefined' && simSpeed > 1; // (5x / 10x: the bar must answer quickly, or the wing drifts for 5-10x as long in sim time)
  if (kr || kp || b2key || SW.keyBank.kept()) keyHold.kb = 0.6;
  else keyHold.kb = Math.max(0, keyHold.kb - dt);
  const kb = keyHold.kb > 0 && !byDrag, // the bar is being flown on the keys (PC)
    direct = onRun || fastSim,
    even = kb || (pad.on && pad.act), // no flicks: on the keys, and on the controller, where every quick thumb would be one
    sR = even ? 0 : snapOf('r', r, input.roll, dt),
    sP = snap.fast ? 1 : even ? 0 : snapOf('p', p, input.pitch, dt);
  input.kb = !onRun && kb; // (wingovers need a firmer entry on the keys: src/sim/wingover.js)
  input.snapR = direct ? 0 : sR;
  input.snapP = direct ? 0 : sP;
  if (direct) barV.r = barV.p = 0;
  const byPad = pad.rolls && !onRun;
  input.asksR = byPad ? r : 0;
  input.roll = barFilter('r', input.roll, r, direct, kb, k, dt, sR, byPad);
  input.pitch = barFilter('p', input.pitch, p, direct, kb && !snap.fast, onRun ? k : Math.min(1, dt * 5), dt, sP);
}
