/* Input devices: device tilt, finger drag, look around, keyboard (WASD/arrows), controller, readInput().
   Whether tilt or touch flies the glider is the player's choice: input/steering.js.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, input/input-state.js, input/steering.js, app/main-loop.js, util/util.js, ui/settings.js.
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
/* Look around. PC: click and drag with the mouse; let go and the view eases back to straight ahead. Phone: slide a second finger when
     steering by touch, or one finger when steering by tilt; same easing back on release. The keys fly on PC. */
let tapStart = null; // a press that may turn out to be a tap
// Forget the fingers that fly the glider (steering.js calls this when the player switches between tilt and touch).
function dropFingers() {
  touch.id = hands.L.id = hands.R.id = null;
  touch.active = false;
}
$('c').addEventListener('pointerdown', e => {
  const isMouse = e.pointerType === 'mouse' || e.pointerType === 'pen';
  // Standing on launch: slide a finger (or drag the mouse) to look around without launching; only a quick tap starts the run.
  if (state === 'ready' || state === 'watch') {
    // (watching another pilot: one finger looks around too, src/modes/spectate.js)
    if (!tapStart) tapStart = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    if (camLook.id === null) {
      camLook.id = e.pointerId;
      camLook.x0 = e.clientX;
      camLook.y0 = e.clientY;
      camLook.yaw0 = camLook.yaw;
      camLook.pit0 = camLook.pit;
      try {
        e.target.setPointerCapture(e.pointerId);
      } catch (_) {
        /* fine */
      }
    }
    return;
  }
  // Going prone or upright in the air needs a real tap: a hold or a slide (flying the bar) does nothing.
  if (touch.id === null) tapStart = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
  const flyByTouch = steering.by() === 'touch';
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
    if (camLook.id === null) {
      camLook.id = e.pointerId;
      camLook.x0 = e.clientX;
      camLook.y0 = e.clientY;
      camLook.yaw0 = camLook.yaw;
      camLook.pit0 = camLook.pit;
      try {
        e.target.setPointerCapture(e.pointerId);
      } catch (_) {
        /* keep the drag if the mouse leaves the window */
      }
    }
    return;
  }
  if (touch.id === null) {
    touch.id = e.pointerId;
    touch.active = true;
    touch.mouse = false;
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
        launchTap();
    } // (a tap: under ~14 px of movement and under 0.45 s)
    if (e.pointerId === hands.L.id) hands.L.id = null;
    else if (e.pointerId === hands.R.id) hands.R.id = null;
    if (e.pointerId === touch.id) {
      touch.id = null;
      touch.active = false;
    } else if (e.pointerId === camLook.id) camLook.id = null;
  })
);
// Keyboard: arrow keys and WASD both fly the glider. Matched by physical key (code) and by the typed letter (so AZERTY/Dvorak layouts still get WASD), captured at the window so it works whatever has focus.
const KEYALIAS = {
  w: 'KeyW',
  a: 'KeyA',
  s: 'KeyS',
  d: 'KeyD',
  p: 'KeyP',
  c: 'KeyC',
  t: 'KeyT',
  y: 'KeyY',
  u: 'KeyU',
  i: 'KeyI',
  o: 'KeyO'
};
const keyName = e => KEYALIAS[(e.key || '').toLowerCase()] || e.code;
const FLYKEYS = /^(KeyW|KeyA|KeyS|KeyD|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Space)$/;
window.addEventListener(
  'keydown',
  e => {
    const c = keyName(e);
    keys[c] = true;
    if (c in VG_KEYS && !e.repeat && !(e.target && /input|textarea/i.test(e.target.tagName))) setVG(VG_KEYS[c]);
    if (FLYKEYS.test(c) && !(e.target && /input|textarea/i.test(e.target.tagName))) e.preventDefault();
    if (c === 'Space' && !e.repeat && !(e.target && /input|textarea/i.test(e.target.tagName))) launchTap();
    if ((c === 'Escape' && state !== 'watch') || c === 'KeyP') togglePause();
    /* (Esc while watching another pilot goes back to your glider: src/modes/spectate.js) */ if (
      c === 'KeyC' &&
      !(e.target && /input|textarea/i.test(e.target.tagName))
    )
      toggleCam();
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
// After a flight ("launch again off of one button"): Space or Enter on the results screen launches again, unless another
// button there has the focus (then Enter presses that one, as usual). On the controller A does it (LAUNCH AGAIN has the focus first).
window.addEventListener('keydown', e => {
  if (e.repeat || !/^(Space|Enter|NumpadEnter)$/.test(e.code)) return;
  const r = document.getElementById('result'),
    a = document.getElementById('btnAgain'),
    f = document.activeElement;
  if (!r || r.hidden || !a || a.hidden || (f && f !== a && f !== document.body && r.contains(f)) || (f === a && e.code !== 'Space')) return;
  /* another focused button keeps its keys; a focused LAUNCH AGAIN takes Enter itself (Space is held for the flight keys) */ e.preventDefault();
  a.click();
});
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
    tapStart = null;
    steering.pageLeft();
  } else steering.pageBack();
});
const dz = (v, d) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
const keyHold = { r: 0, p: 0, rs: 0, ps: 0, l: 0, ls: 0, rr: 0, rrs: 0 };
/* Drone-style rates ("small inputs should be more subtle but hard inputs just as hard ... slow starting and slow ending
     input"). Two parts, for phone (touch, tilt) and PC (keys):
     1. Expo curve on the stick amount: rcExpo(x, e) = x(1-e) + x^3 e. 0 stays 0 and full stays full, but the middle is flattened, so small
        drags, tilts and key taps move the bar much less (e 0.55: 20% stick -> 9% bar, 50% -> 29%, 80% -> 64%).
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
  fine: 0.12 // curve slope at centre (bar per unit of stick): lower = finer small inputs (Build 407)
};
/* Snap ("hard initial motions should cause the glider to react sharper than gradual progressive input"): how fast the
     stick itself is moving out (touch, tilt, controller; not keys, which always jump) sets input.snapR / snapP (0..1, held ~snapHold s).
     A quick, hard flick stiffens the move-out spring up to snapW x its full-step value (full roll ~0.17 s instead of ~0.3 s) and lets the
     sim answer faster (src/sim/flight.js roll / pitch rate caps); a slow, progressive input (under snapV[0]) is exactly as soft as before. */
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
/* Fine control near centre ("smaller inputs ... make smaller effects ... the minimum input, especially on touch
     controls, causes too much of an effect"). The old curve, x(1-e) + x^3 e, still answered the first pixels of a drag at (1-e) of linear
     (45% roll, 40% pull-in, 55% push-out, and push-out's touch drag is 1.6x shorter), so a thumb's smallest slide moved the bar a lot.
     Now y = F x + (1-F) x^n: the slope at centre is F (RC.fine, 0.12), 3-5x finer, and n is picked per e so 50% stick still gives the
     same bar as before (e 0.55: 50% -> 29%) and full stick is still full. Mid and hard inputs feel as they did; only the small end changes.
     Every path goes through here: touch, tilt, two thumbs, controller and roll key taps (keys hit the curve at 50%+, so they are unchanged). */
const rcPow = {},
  rcN = e => rcPow[e] || (rcPow[e] = Math.log((0.5 - 0.375 * e - 0.5 * RC.fine) / (1 - RC.fine)) / Math.log(0.5));
const rcExpo = (v, e) => {
  const a = Math.min(1, Math.abs(v));
  if (!(e > 0)) return Math.sign(v) * a;
  return Math.sign(v) * (RC.fine * a + (1 - RC.fine) * Math.pow(a, rcN(e)));
};
const PAD_FINE = 0.04,
  padN = {},
  padExpo = (v, e) => {
    const a = Math.min(1, Math.abs(v));
    if (!(e > 0)) return Math.sign(v) * a;
    const n = padN[e] || (padN[e] = Math.log((0.5 - 0.375 * e - 0.5 * PAD_FINE) / (1 - PAD_FINE)) / Math.log(0.5));
    return Math.sign(v) * (PAD_FINE * a + (1 - PAD_FINE) * Math.pow(a, n)) * lerp(0.4, 1, U.smooth(0, 0.25, a));
  }; // (Build 446: the first nudge past the deadzone 60% softer, back to the same curve by a quarter of the stick's travel)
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
/* Letting go of the bar ("far too jerky, rubber bandy", then "still releases far too hard ... makes an approach for landing
     difficult"): the bar eases back to trim on a slow, well damped spring. It starts gently (no jump at release), takes about 2 s (roll) to
     2.5 s (pitch), and does not swing past trim. Low down (final approach, upright) it is slower again. Keys, touch and tilt. */
function relSpring(ax, v, t, dt) {
  if (ax === 'p') bar.letGo = 0.15; // (the sim: the bar is on its way back, not a fresh pull-in: src/sim/flight.js vHold)
  const low = S.upright || (S.agl || 999) < 60 ? 0.85 : 1;
  return barSpring(ax, v, t, (ax === 'r' ? 2.6 : 3.4) * low, 0, dt); // critically damped, no overshoot: ~1.8 s (roll) / ~1.4 s (pitch) to 95%
}
/* One bar filter (SOS-23, epic 4 step 2). The bar moves in one of four ways, picked here and nowhere else:
     - let go (stick, keys or thumb back at centre): the slow release spring above (unchanged timing);
     - easing back while still holding (smaller input on the same side): a quick spring, about 0.35 s to 90%, so a held correction that is
       eased off follows the thumb instead of hanging on the 1.4-1.8 s release spring (Build 449 and before);
     - moving out or reversing: the move-out spring (stiffer for big steps and flicks; keys also capped in speed);
     - on the run, or at 5x / 10x: a plain first-order follow (k per frame), as before. */
const EASE_W = 11; // critically damped: 90% of the step in ~0.35 s
function barFilter(ax, v, t, mode, kb, k, dt, sn) {
  if (mode) return lerp(v, t, k);
  if (t === 0) return relSpring(ax, v, t, dt);
  if (Math.abs(t) < Math.abs(v) - 1e-3 && Math.sign(t) === Math.sign(v))
    return barSpring(ax, v, t, EASE_W, kb ? (ax === 'r' ? RC.kbCapR : RC.kbCapP) : 0, dt);
  const r = ax === 'r';
  return outSpring(ax, v, t, kb ? (r ? RC.kbR : RC.kbP) : r ? RC.outR : RC.outP, kb ? (r ? RC.kbCapR : RC.kbCapP) : 0, dt, sn);
}

/* ---------- Gamepad (PC; GameSir Nova = standard XInput layout) ----------
     Left stick flies the bar (X roll, Y pitch, up = same as W), right stick looks around (eases back like the mouse), A = the tap
     (run / prone / upright / resume), Start pauses (B resumes), X changes camera, LB / RB loosen / tighten the VG, D-pad up / down 5x / 10x.
     Held while flying prone: A = 2x, B = 5x, Y = 10x (PAD_HOLD below).
     Optional TWIN STICK (Settings): left stick Y = left hand, right stick Y = right hand, mixed by handMix(); D-pad looks.
     The sticks are polled once a frame by padTick (only while a pad is connected) and read by readInput like keys and touch. */
const PAD_HOLD = [
    [0, 2], // A held: 2x
    [1, 5], // B held: 5x
    [3, 10] // Y held: 10x
  ],
  PAD_HOLD_S = 0.3; // seconds a button must be held before it counts as a hold (a shorter press is a tap)
const devOn = () => document.body.classList.contains('dev'); // the two-hand bar and twin stick are dev-screen options for now
// (SOS-30, Build 434) A standard gamepad now works without dev mode: left stick flies, A runs / prone / upright / flare, X camera, Start
// pauses, LB / RB VG. Twin stick stays a dev option (twinOn) until the controller settings screen (SOS-31).
const hands = { L: { id: null, y0: 0, y: 0, u: 0 }, R: { id: null, y0: 0, y: 0, u: 0 }, on: store.get('bar2') === '1' };
const bar2On = () => hands.on && devOn();
const coarse = !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
const syncBar2 = () => {
  document.body.classList.toggle('bar2', bar2On());
  document.body.classList.toggle('coarse', coarse);
};
// (SOS-22) Returns bar values: both hands up (pushed out) = p < 0; one hand pushed out further turns you away from it, as on a real bar
// (right hand out shifts your weight left): r = uL - uR. Every caller adds r and p as they are (thumbs, two-hand keys, twin stick).
const handMix = (uL, uR) => ({ r: clamp(uL - uR, -1, 1), p: -(uL + uR) / 2 }); // hand values are 'up' amounts (key Up / W, drag up); right hand up more than left rolls right // up = same as W (+1). Right hand pushed out more than the left rolls right.
const pad = {
  on: false,
  name: '',
  x: 0,
  y: 0,
  lx: 0,
  ly: 0,
  rx: 0,
  ry: 0,
  act: 0,
  look: false,
  prev: [],
  sens: store.get('padSens') || 'normal',
  twin: store.get('padTwin') === '1'
};
const twinOn = () => pad.twin; // (controller options, twin stick included, are in SETTINGS for everyone, no longer dev only)
const PAD_EXPO = { soft: 1.35, normal: 1, sharp: 0.6 },
  PAD_DZ = 0.12;
// ("the largest input on the sticks should be more significant") Past 88% of the throw counts as full, and the round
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
/* Non-standard controllers (the owner's pad over Bluetooth on an Android tablet said "needs the standard layout"; on PC with
     its dongle it is standard). Any connected pad is now used. One with the standard layout is read as it is; any other is read through a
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
const padMaps = {},
  padMapOf = g => {
    const k = padMapKey(g);
    if (!(k in padMaps)) {
      try {
        padMaps[k] = JSON.parse(store.get(k) || 'null');
      } catch (e) {
        padMaps[k] = null;
      }
    }
    return padMaps[k];
  };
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
    const c = m ? m[i] : i,
      v = m ? srcVal(g, c) : srcVal(g, i);
    buttons.push({ pressed: v > 0.5, value: v });
  }
  return { id: g.id, index: g.index, connected: true, mapping: 'standard', axes, buttons, vibrationActuator: g.vibrationActuator, raw: g };
}
function padRaw() {
  const l = navigator.getGamepads ? navigator.getGamepads() : [];
  let any = null;
  for (const g of l) {
    if (!g || !g.connected) continue;
    if (g.mapping === 'standard') return g;
    any = any || g;
  }
  return any;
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
  let i = 0,
    rest = null,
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
    wait = true;
    if (i >= PAD_SLOTS.length) {
      const k = padMapKey(g0);
      store.set(k, JSON.stringify(map));
      padMaps[k] = map;
      end('Buttons saved for this controller');
    } else show();
  };
  $('padWizSkip').onclick = next;
  $('padWizX').onclick = () => end('Button setup cancelled');
  $('padWizClear').onclick = () => {
    const k = padMapKey(g0);
    store.set(k, '');
    padMaps[k] = null;
    end('Controller back to its default layout');
  };
  padWiz.on = true;
  show();
  const loop = () => {
    if (!padWiz.on) return;
    requestAnimationFrame(loop);
    const l = navigator.getGamepads ? navigator.getGamepads() : [],
      g = l[g0.index];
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
    const slot = PAD_SLOTS[i][1];
    if (typeof slot === 'string') {
      if (ai < 0) return;
      map[slot] = { a: ai, rest: 0, mid: 0, at: Math.sign(s.a[ai] - rest.a[ai]) };
    } // a stick: its axis and which way is right / down
    else if (bi >= 0) map[slot] = bi;
    else if (ai >= 0)
      map[slot] = { a: ai, rest: rest.a[ai], at: s.a[ai] }; // a trigger or D-pad that reads as an axis
    else return;
    next();
  };
  requestAnimationFrame(loop);
}
const padSync = () => {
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
    pad.x = pad.y = pad.lx = pad.ly = pad.rx = pad.ry = 0;
    padRaf = 0;
    padSync();
    return;
  }
  padRaf = requestAnimationFrame(padTick);
  const ax = g.axes,
    b = i => !!(g.buttons[i] && g.buttons[i].pressed);
  const L = padDz(ax[0] || 0, ax[1] || 0),
    R = padDz(ax[2] || 0, ax[3] || 0);
  const dUp = b(12),
    dDn = b(13),
    dLf = b(14),
    dRt = b(15);
  pad.lx = L[0];
  pad.ly = L[1];
  pad.rx = R[0];
  pad.ry = R[1];
  // look: right stick (twin stick: D-pad instead), the camera code eases it back on its own once camLook.id is free and nothing is held
  let lx = R[0],
    ly = R[1];
  if (twinOn()) {
    lx = (dRt ? 1 : 0) - (dLf ? 1 : 0);
    ly = (dDn ? 1 : 0) - (dUp ? 1 : 0);
  }
  if (camLook.id === null && (lx || ly)) {
    camLook.yaw = clamp(lx * 1.2, -1.2, 1.2);
    camLook.pit = clamp(-ly * 1.2, -1.2, 1.2);
    pad.look = true;
  }
  pad.act = L[0] || L[1] || (twinOn() && (R[0] || R[1])) ? 1 : 0;
  const press = [];
  for (let i = 0; i < 16; i++) {
    const d = b(i);
    press[i] = d && !pad.prev[i];
    pad.prev[i] = d;
  }
  if (padMenu(b, press, L)) return; // a menu or screen is open: the controller moves through it (below)
  if (press[0]) {
    if (state === 'paused') togglePause();
    else launchTap();
  } // A (tap: run, prone, upright, flare)
  /* Hold a face button for faster time, only while held (PAD_HOLD: button number -> speed). A tap on A still runs, goes prone, upright
     and flares, so a hold counts only after PAD_HOLD_S seconds, flying prone (never on the ramp, the run, just off launch upright, or
     upright on final). B still resumes from pause. Two held: the faster wins. Letting go goes back to the speed from before. */
  {
    const dt = 1 / 60;
    pad.hold = pad.hold || {};
    let want = 0;
    for (const [i, x] of PAD_HOLD) {
      pad.hold[i] = b(i) ? (pad.hold[i] || 0) + dt : 0;
      if (pad.hold[i] > PAD_HOLD_S) want = Math.max(want, x);
    }
    if (!(state === 'flying' && !S.upright)) want = 0;
    if (want && pad.held !== want) {
      if (!pad.held) pad.was = simSpeed;
      pad.held = want;
      SW.setSimSpeed(want);
    } else if (!want && pad.held) {
      pad.held = 0;
      SW.setSimSpeed(pad.was || 1);
    }
  }
  if (press[9] || (press[1] && state === 'paused')) {
    if (!document.getElementById('menu').hidden) {
      /* menus: leave to the mouse */
    } else togglePause();
  } // Start; B resumes
  if (press[2] && state !== 'paused') toggleCam(); // X
  if (press[8]) {
    const hb = document.getElementById('btnHowPause');
    if (state === 'paused' && hb) hb.click();
  } // Back: How to fly (from pause)
  if (state === 'flying' || state === 'ready' || state === 'launch') {
    if (press[4]) setVG(vgS.target - 0.25); // LB: one click looser (a quarter)
    if (press[5]) setVG(vgS.target + 0.25); // RB: one click tighter
    // LT / RT held: the VG runs looser / tighter for as long as the trigger is held, like pulling the rope; a full
    // squeeze goes end to end in about 2.5 s, a light squeeze slower.
    {
      const now = performance.now(),
        fdt = Math.min(0.05, (now - (pad.tVG || now)) / 1000),
        tv = i => (g.buttons[i] && g.buttons[i].value) || 0;
      pad.tVG = now;
      if (tv(6) > 0.05) setVG(vgS.target - 0.4 * tv(6) * fdt);
      if (tv(7) > 0.05) setVG(vgS.target + 0.4 * tv(7) * fdt);
    }
    if (!twinOn()) {
      if (press[12]) document.getElementById('btnSpeed5').click();
      if (press[13]) document.getElementById('btnSpeed10').click();
      if (press[14]) document.getElementById('btnSpeed2').click();
    } // D-pad up 5x, down 10x, left 2x (toggles)
  }
}
/* Menus with the controller ("it should be able to move through the menus"). While any screen is open (main menu,
     settings, pause, results, HOW TO FLY, HUD settings, bests, dev), the D-pad or left stick moves a highlight to the nearest button
     that way, A presses it (ticks a box, steps a dropdown), B goes back (or resumes from pause), Start still pauses / resumes. */
const PAD_BACK = ['btnHowtoBack', 'btnDevBack', 'btnHudBack', 'btnBoardClose', 'btnResume', 'btnStepBack'];
const padVis = el => !!el && !el.hidden && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
let padFoc = null;
function padMenu(b, press, L) {
  const ovs = Array.from(document.querySelectorAll('.overlay')).filter(padVis);
  if (!ovs.length) {
    if (padFoc) {
      padFoc.classList.remove('padFocus');
      padFoc = null;
    }
    return false;
  }
  const ov = ovs[ovs.length - 1]; // the one drawn on top
  if (press[9]) {
    if (state === 'paused' || state === 'flying') togglePause();
    return true;
  } // Start
  const items = Array.from(ov.querySelectorAll('button, a[href], input, select, [role=radio], [tabindex]:not([tabindex="-1"])')).filter(
    e => padVis(e) && !e.disabled
  );
  if (!items.length) return true;
  if (!items.includes(padFoc)) {
    if (padFoc) padFoc.classList.remove('padFocus');
    padFoc =
      (items.includes(document.activeElement) && document.activeElement) ||
      items.find(e => e.getAttribute('aria-checked') === 'true') ||
      items[0];
    /* (Build 453: start where the page put focus, e.g. LAUNCH AGAIN after a flight) */ padFoc.classList.add('padFocus');
    padFoc.focus({ preventScroll: true });
  }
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
      padFoc.classList.remove('padFocus');
      padFoc = best;
      padFoc.classList.add('padFocus');
      padFoc.focus({ preventScroll: true });
      padFoc.scrollIntoView({ block: 'nearest' });
    }
  }
  if (press[0]) {
    // A
    if (padFoc.tagName === 'SELECT') {
      padFoc.selectedIndex = (padFoc.selectedIndex + 1) % padFoc.options.length;
      padFoc.dispatchEvent(new Event('change'));
    } else padFoc.click();
  }
  if (press[1]) {
    const back = PAD_BACK.map(id => document.getElementById(id)).find(e => padVis(e) && ov.contains(e));
    if (back) back.click();
  } // B
  return true;
}
/* Controller rumble: the controller rumbles exactly when the phone vibrates ("based off what makes the phone
     vibrate"): every vibrate() call in hud.js and gforce.js also pulses the pad, as long as that pulse. Gamepad vibration API (Chrome /
     Edge; others may ignore it). SETTINGS > CONTROLLER > Rumble turns it off. */
pad.vib = store.get('padVib') !== '0';
const padAct = () => {
  const g = padPick();
  return pad.vib && g && g.vibrationActuator && g.vibrationActuator.playEffect ? g.vibrationActuator : null;
};
function padRumble(strong, weak, ms) {
  const a = padAct();
  if (!a) return;
  try {
    a.playEffect('dual-rumble', {
      startDelay: 0,
      duration: ms,
      strongMagnitude: clamp(strong, 0, 1),
      weakMagnitude: clamp(weak, 0, 1)
    }).catch(() => {});
  } catch (e) {
    /* unsupported */
  }
}
function padPulse(p) {
  const on = Array.isArray(p) ? p.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0) : +p || 0;
  if (on > 0) {
    pad.pulseT = performance.now() + Math.min(600, on);
    padRumble(clamp(on / 300, 0.25, 0.9), 0.5, Math.min(600, on));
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
$('optBar2').checked = hands.on;
$('optBar2').addEventListener('change', e => {
  hands.on = e.target.checked;
  store.set('bar2', hands.on ? '1' : '0');
  syncBar2();
});
new MutationObserver(syncBar2).observe(document.body, { attributes: true, attributeFilter: ['class'] });
syncBar2();
$('padSens').value = pad.sens;
$('padSens').addEventListener('change', e => {
  pad.sens = e.target.value;
  store.set('padSens', pad.sens);
});
$('optPadVib').checked = pad.vib;
$('optPadVib').addEventListener('change', e => {
  pad.vib = e.target.checked;
  store.set('padVib', pad.vib ? '1' : '0');
});
{
  const b = $('btnPadSetup');
  if (b) b.addEventListener('click', padSetup);
}
$('optPadTwin').checked = pad.twin;
$('optPadTwin').addEventListener('change', e => {
  pad.twin = e.target.checked;
  store.set('padTwin', pad.twin ? '1' : '0');
});
// Stick -> bar, same expo as touch. Returns {r,p} in the keys' convention (W = +1 pitch).
function padBar() {
  // (the smallest stick inputs a bit smaller still) The stick curve starts at a third of the slope of touch (0.04, was 0.12).
  const eK = PAD_EXPO[pad.sens] || 1,
    ex = (v, e) => padExpo(v, clamp(e * eK, 0, 0.95));
  // Twin stick: the sticks are two hands on one bar, and it takes both to fly it.
  // - Both sticks sideways shift your weight: both left = a left turn at 90% roll, one stick alone half that.
  // - Twisting the bar banks harder: left stick down (left hand in) and right stick up (right hand out) = full roll left, which at speed
  //   goes on into the hard bank, beyond what both sticks left give. The two add up, capped at full.
  // - Both down = pull in, both up = push out; one stick alone gives half. Opposite up / down cancel in pitch (it is a twist, not a pull).
  // - The J (both pulled in, then both swept round and up to one side) banks and pushes out together: the wingover entry that way.
  if (twinOn()) {
    // (each hand gets the stick curve first, then the hands are mixed, so the mix itself stays linear)
    const eR = padRollE(),
      hx = v => ex(v, eR),
      hy = v => ex(v, v < 0 ? RC.expoPush : RC.expoP);
    const lat = (hx(pad.lx) + hx(pad.rx)) / 2,
      twist = (hy(pad.ly) - hy(pad.ry)) / 2;
    return { r: clamp(0.9 * lat - twist, -1, 1), p: clamp((hy(pad.ly) + hy(pad.ry)) / 2, -1, 1) };
  }
  const p = pad.ly; // (SOS-22) stick up = push out (p < 0), like W; stick down = pull in, like S
  return { r: ex(pad.lx, padRollE()), p: ex(p, p < 0 ? RC.expoPush : RC.expoP) };
}
// (on the controller roll was too sharp in the middle; full stick felt right.) A softer roll curve for the stick:
// half stick gives 20% roll (was 29%), and 16% on the run and for the first ~3 s off launch, easing back by 6 s. Full stick is still full.
const padRollE = () => {
  const off = state === 'ready' || state === 'launch' ? 1 : state === 'flying' && S.ldT0 ? 1 - U.smooth(3, 6, S.airT) : 0;
  return lerp(0.8, 0.9, off);
};
function readInput(dt) {
  bar.letGo = Math.max(0, bar.letGo - dt);
  let r = 0,
    p = 0;
  let kr = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
  let kp = ((keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0)) * (invertPitch ? -1 : 1); // down arrow / S dives (pull in, p > 0), up arrow / W climbs (push out); owner decision 2026-12-07, fixed 2026-12-20
  const b2 = bar2On();
  let b2key = false;
  if (b2) {
    kr = 0;
    kp = 0;
  } // (A / D and the arrows' left / right are free in two-hand mode)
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
  const onRun = state === 'ready' || state === 'launch';
  // Tilt or touch, never both (input/steering.js). Keys and controllers add to either.
  const byTilt = steering.by() === 'tilt',
    byDrag = !byTilt && touch.active;
  /* Tilt steers from the way the phone is held at launch or at the last RESUME. A pause forgets that level, and the first frame of flying
     after it takes a new one, so a phone picked up at another angle doesn't hold the bar pushed out or pulled in. The same line serves a
     switch to tilt and a first reading that comes late. Until there is a level, tilt leaves the bar at the centre. */
  if (state === 'paused') tilt.levelled = false;
  else if (byTilt && !tilt.levelled) calibrate();
  if (simpleCtl()) {
    // SIMPLISTIC controls (menu CONTROLS): the original game's input, linear and lightly smoothed, no expo, bar springs or flicks
    const amtS = t => lerp(0.5, 1, U.smooth(0, 1.6, t)); // a tap is gentle; holding a key builds up to full over about 1.5 s
    if (byDrag) {
      r = (touch.x - touch.x0) / (touch.mouse ? 550 : 220);
      p = (touch.y - touch.y0) / 110;
      if (invertPitch) p = -p;
    }
    if (kr || kp) {
      r = clamp(r + kr * amtS(keyHold.r), -1, 1);
      p = clamp(p + kp * amtS(keyHold.p), -1, 1);
    } else if (byTilt && tilt.levelled) {
      r = dz(clamp((tilt.roll - tilt.cRoll) / 35, -1, 1), 0.05);
      p = dz(clamp((tilt.cPitch - tilt.pitch) / 24, -1, 1), 0.06);
      if (invertPitch) p = -p;
    }
    if (pad.on && (pad.lx || pad.ly || pad.rx || pad.ry)) {
      const q = padBar(),
        pp = invertPitch ? -q.p : q.p;
      r = clamp(r + q.r, -1, 1);
      p = clamp(p + pp, -1, 1);
    }
    const ks = Math.min(1, dt * 10);
    barV.r = barV.p = 0;
    input.snapR = input.snapP = 0;
    input.kb = false;
    input.roll = lerp(input.roll, clamp(r, -1, 1), ks);
    input.pitch = lerp(input.pitch, clamp(p, -1, 1), ks);
    return;
  }
  // In flight a tap is gentle and holding a key builds the input up to full over about 1.5 s. On the launch run the bar needs fine,
  // small corrections, so a key starts from nothing and leans in gradually (about 0.4 after half a second, 0.85 at most).
  // Roll keys go through the expo too: a tap is ~0.29 bank input (was 0.5), a long hold still reaches full.
  const amtOf = onRun ? t => 0.85 * U.smooth(0, 1.3, t) : t => rcExpo(lerp(0.5, 1, U.smooth(0, 1.6, t)), RC.expoR);
  // Pitch: a tap on a pitch key is a small, gentle bar movement (15%) and holding it builds smoothly to full.
  const amtP = onRun ? t => 0.85 * U.smooth(0, 1.3, t) : t => lerp(0.15, 1, U.smooth(0, 1.6, t));
  const expo = v => rcExpo(v, RC.expoP); // small drags / tilts move the bar a little, big ones still reach full
  // Push-out (p < 0) is easier to reach than pull-in on a phone ("you cant push out enough" for wingovers): full push at a
  // shorter drag / smaller tilt, and a gentler curve, so a thumb near the top of the screen still gets there. Pull-in is unchanged.
  // (Build 407: the push-out boost now builds in with the drag instead of multiplying from the first pixel, so a tiny push is as fine as a
  // tiny pull; full push still comes at the same short drag / tilt.)
  const pushK = (v, kPush) => (v < 0 ? Math.max(-1, v * (1 + (kPush - 1) * U.smooth(0, 1 / kPush, -v))) : v),
    expoP = v => (v < 0 ? rcExpo(v, RC.expoPush) : expo(v));
  if (byDrag) {
    r = rcExpo(clamp((touch.x - touch.x0) / (touch.mouse ? 550 : 220), -1, 1), RC.expoR);
    let dy = clamp((touch.y - touch.y0) / 110, -1, 1);
    if (invertPitch) dy = -dy;
    p = touch.mouse ? expo(dy) : expoP(pushK(dy, 1.6));
  } // drag up = climb, down = dive; bank needs a long drag (mouse 550 px, finger 220 px for full bank)
  if (kr || kp) {
    r = clamp(r + kr * amtOf(keyHold.r), -1, 1);
    p = clamp(p + kp * amtP(keyHold.p), -1, 1);
  } // WASD / arrows add to (and can be mixed with) a mouse or touch drag
  else if (byTilt && tilt.levelled) {
    r = rcExpo(dz(clamp((tilt.roll - tilt.cRoll) / 35, -1, 1), 0.05), RC.expoR);
    p = expoP(pushK(dz(clamp((tilt.cPitch - tilt.pitch) / 24, -1, 1), 0.06), 1.5));
    if (invertPitch) p = -p;
  }
  if (b2) {
    // two-hand bar (dev option): each hand pushes out (up) or pulls in (down); the pair mixes into pitch and roll (handMix)
    const sg = invertPitch ? -1 : 1,
      uL = ((keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0)) * sg,
      uR = ((keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0)) * sg;
    if (uL && Math.sign(uL) === keyHold.ls) keyHold.l += dt;
    else {
      keyHold.l = uL ? dt : 0;
      keyHold.ls = Math.sign(uL);
    }
    if (uR && Math.sign(uR) === keyHold.rrs) keyHold.rr += dt;
    else {
      keyHold.rr = uR ? dt : 0;
      keyHold.rrs = Math.sign(uR);
    }
    if (uL || uR) {
      const m = handMix(uL * amtP(keyHold.l), uR * amtP(keyHold.rr));
      r = clamp(r + rcExpo(m.r, RC.expoR), -1, 1);
      p = clamp(p + m.p, -1, 1);
      b2key = true;
    }
    const hu = h => {
      if (h.id === null) return 0;
      let dy = clamp((h.y - h.y0) / 110, -1, 1);
      if (invertPitch) dy = -dy;
      dy = pushK(dy, 1.6);
      return -(dy < 0 ? rcExpo(dy, RC.expoPush) : rcExpo(dy, RC.expoP));
    }; // hand 'up' = drag up
    hands.L.u = hu(hands.L);
    hands.R.u = hu(hands.R);
    if (hands.L.id !== null || hands.R.id !== null) {
      const m = handMix(hands.L.u, hands.R.u);
      r = clamp(r + rcExpo(m.r, RC.expoR), -1, 1);
      p = clamp(p + m.p, -1, 1);
    } // (roll sign flipped for thumbs, the owner: drag up = p < 0 is opposite to the keys, so the pair rolls the other way; drag up = push out = p < 0, like one finger)
    if (coarse) {
      const a = $('h2L'),
        c = $('h2R');
      if (a) {
        a.firstChild.style.top = 50 - hands.L.u * 45 + '%';
        c.firstChild.style.top = 50 - hands.R.u * 45 + '%';
      }
    }
  }
  if (pad.on && (pad.lx || pad.ly || pad.rx || pad.ry)) {
    const q = padBar(),
      g = onRun ? 0.85 : 1,
      pp = invertPitch ? -q.p : q.p;
    r = clamp(r + q.r * g, -1, 1);
    p = clamp(p + pp * g, -1, 1);
  }
  const k = Math.min(1, dt * (onRun && !byDrag && !byTilt ? 4 : 10)); // keyboard on the run: softer onset and release
  if (GL.arcade)
    p *= GL.inputK || 1; // stunt wing: looser VG = less sensitive bar (src/sim/vg.js)
  else if (vgS.v > 0) p *= 1 + 0.4 * vgS.v; // VG on: a tight sail answers small pitch inputs with bigger movements (src/sim/vg.js); roll gets stiffer instead
  r = clamp(r, -1, 1);
  p = clamp(p, -1, 1);
  const fastSim = typeof simSpeed !== 'undefined' && simSpeed > 1; // (5x / 10x: the bar must answer quickly, or the wing drifts for 5-10x as long in sim time)
  // Back toward centre (smaller, same side, or let go): the slow release spring. Moving out or reversing: the move-out spring.

  if (kr || kp || b2key) keyHold.kb = 0.6;
  else keyHold.kb = Math.max(0, (keyHold.kb || 0) - dt);
  input.kb = !onRun && !byDrag && keyHold.kb > 0; // the bar is being flown on the keys (PC): wingovers need a firmer entry (src/sim/wingover.js)
  const kbS = keyHold.kb > 0 && !byDrag,
    sR = kbS ? 0 : snapOf('r', r, input.roll, dt),
    sP = kbS ? 0 : snapOf('p', p, input.pitch, dt);
  // (the first bit of stick input gave a small jerk) A quick thumb onto the stick read as a hard flick and stiffened the
  // bar; on the controller a small input now gets little of that snap, a big one all of it.
  const padK = pad.on && pad.act ? v => U.smooth(0.05, 0.35, Math.abs(v)) : () => 1;
  input.snapR = onRun || fastSim ? 0 : sR * padK(r);
  input.snapP = onRun || fastSim ? 0 : sP * padK(p);
  // One bar filter (SOS-23, side build): every path (run, 5x/10x, keys, touch, tilt, controller) goes through barFilter.
  const kb = keyHold.kb > 0 && !byDrag,
    mode = onRun ? 'run' : fastSim ? 'fast' : null;
  if (mode) barV.r = barV.p = 0;
  input.roll = barFilter('r', input.roll, r, mode, kb, k, dt, sR * padK(r));
  input.pitch = barFilter('p', input.pitch, p, mode, kb, onRun ? k : Math.min(1, dt * 5), dt, sP * padK(p));
}
