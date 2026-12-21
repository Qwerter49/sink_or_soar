/* Input devices: device tilt, pointer drag + second-finger look, keyboard (WASD/arrows), readInput().
   Game script part 7/20: all game parts share ONE global scope and must load in the order listed in index.html. */
'use strict';
  const screenAngle = () => { const so = screen.orientation; return so && typeof so.angle === 'number' ? so.angle : Number(window.orientation) || 0; };
  // Up-vector in device frame rotated into screen frame -> steering angle + screen tilt from flat.
  function onOrient(e) {
    if (e.beta == null || e.gamma == null) return;
    const b = e.beta * DEG, g = e.gamma * DEG;
    const ux = -Math.sin(g) * Math.cos(b), uy = Math.sin(b), uz = Math.cos(b) * Math.cos(g), a = screenAngle() * DEG;
    const sx = ux * Math.cos(a) - uy * Math.sin(a), sy = ux * Math.sin(a) + uy * Math.cos(a);
    tilt.roll = Math.asin(clamp(-sx, -1, 1)) / DEG; tilt.pitch = Math.atan2(sy, uz) / DEG; tilt.ok = true;
  }
  const calibrate = () => { tilt.cRoll = tilt.roll; tilt.cPitch = tilt.pitch; };
  function enableSensors() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        return DeviceOrientationEvent.requestPermission().then(r => { if (r === 'granted') window.addEventListener('deviceorientation', onOrient); }).catch(() => {});
      }
      window.addEventListener('deviceorientation', onOrient);
    } catch (e) { /* sensors unavailable: touch/keyboard fallback */ }
    return Promise.resolve();
  }
  /* Look around. PC: click and drag with the mouse; let go and the view eases back to straight ahead. Touch: slide a second finger,
     same easing back on release. The keys fly on PC. */
  let tapStart = null; // a press that may turn out to be a tap
  $('c').addEventListener('pointerdown', e => {
    const isMouse = e.pointerType === 'mouse' || e.pointerType === 'pen';
    // Standing on launch (Jay, 2026-12-11): slide a finger (or drag the mouse) to look around without launching; only a quick tap starts the run.
    if (state === 'ready' || state === 'watch') { // (watching another pilot: one finger looks around too, src/modes/spectate.js)
      if (!tapStart) tapStart = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
      if (camLook.id === null) { camLook.id = e.pointerId; camLook.x0 = e.clientX; camLook.y0 = e.clientY; camLook.yaw0 = camLook.yaw; camLook.pit0 = camLook.pit; try { e.target.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } }
      return;
    }
    // Going prone or upright in the air needs a real tap (Jay, 2026-12-10): a hold or a slide (flying the bar) does nothing.
    if (touch.id === null) tapStart = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    if (bar2On() && !isMouse && state !== 'ready' && state !== 'watch') { // two thumbs, one per half of the screen: each is one hand on the bar
      const h = hands[e.clientX < (window.innerWidth || 1) / 2 ? 'L' : 'R'];
      if (h.id === null) { h.id = e.pointerId; h.y0 = h.y = e.clientY; }
      return;
    }
    if (isMouse) { if (camLook.id === null) { camLook.id = e.pointerId; camLook.x0 = e.clientX; camLook.y0 = e.clientY; camLook.yaw0 = camLook.yaw; camLook.pit0 = camLook.pit; try { e.target.setPointerCapture(e.pointerId); } catch (_) { /* keep the drag if the mouse leaves the window */ } } return; } // on PC dragging the mouse looks around and the keys fly
    if (touch.id === null) { touch.id = e.pointerId; touch.active = true; touch.mouse = false; touch.x0 = touch.x = e.clientX; touch.y0 = touch.y = e.clientY; }
    else if (camLook.id === null && e.pointerId !== touch.id) { camLook.id = e.pointerId; camLook.x0 = e.clientX; camLook.y0 = e.clientY; camLook.yaw0 = camLook.yaw; camLook.pit0 = camLook.pit; }
  });
  window.addEventListener('pointermove', e => {
    if (e.pointerId === hands.L.id) hands.L.y = e.clientY; else if (e.pointerId === hands.R.id) hands.R.y = e.clientY;
    if (e.pointerId === touch.id) { touch.x = e.clientX; touch.y = e.clientY; }
    else if (e.pointerId === camLook.id) { // drag the mouse or slide the second finger: about half a screen sweeps to the end of the range, which it eases into
      const W = window.innerWidth || 1, H = window.innerHeight || 1;
      camLook.yaw = clamp(camLook.yaw0 + (e.clientX - camLook.x0) / (W * 0.45), -1.2, 1.2);
      camLook.pit = clamp(camLook.pit0 - (e.clientY - camLook.y0) / (H * 0.45), -1.2, 1.2);
    }
  });
  ['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, e => {
    if (tapStart && e.pointerId === tapStart.id) { const T = tapStart; tapStart = null; if (t === 'pointerup' && Math.hypot(e.clientX - T.x, e.clientY - T.y) < 14 && e.timeStamp - T.t < (state === 'ready' ? 600 : 450)) launchTap(); } // (a tap: under ~14 px of movement and under 0.45 s)
    if (e.pointerId === hands.L.id) hands.L.id = null; else if (e.pointerId === hands.R.id) hands.R.id = null;
    if (e.pointerId === touch.id) { touch.id = null; touch.active = false; }
    else if (e.pointerId === camLook.id) camLook.id = null;
  }));
  // Keyboard: arrow keys and WASD both fly the glider. Matched by physical key (code) and by the typed letter (so AZERTY/Dvorak layouts still get WASD), captured at the window so it works whatever has focus.
  const KEYALIAS = { w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', p: 'KeyP', c: 'KeyC', t: 'KeyT', y: 'KeyY', u: 'KeyU', i: 'KeyI', o: 'KeyO' };
  const keyName = e => KEYALIAS[(e.key || '').toLowerCase()] || e.code;
  const FLYKEYS = /^(KeyW|KeyA|KeyS|KeyD|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Space)$/;
  window.addEventListener('keydown', e => { const c = keyName(e); keys[c] = true; if (c in VG_KEYS && !e.repeat && !(e.target && /input|textarea/i.test(e.target.tagName))) setVG(VG_KEYS[c]); if (FLYKEYS.test(c) && !(e.target && /input|textarea/i.test(e.target.tagName))) e.preventDefault(); if (c === 'Space' && !e.repeat && !(e.target && /input|textarea/i.test(e.target.tagName))) launchTap(); if ((c === 'Escape' && state !== 'watch') || c === 'KeyP') togglePause(); /* (Esc while watching another pilot goes back to your glider: src/modes/spectate.js) */ if (c === 'KeyC' && !(e.target && /input|textarea/i.test(e.target.tagName))) toggleCam(); }, true);
  window.addEventListener('keyup', e => { keys[keyName(e)] = false; }, true);
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  document.addEventListener('visibilitychange', () => { for (const k in keys) keys[k] = false; });
  const dz = (v, d) => Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d);
  const keyHold = { r: 0, p: 0, rs: 0, ps: 0, l: 0, ls: 0, rr: 0, rrs: 0 };
  /* Drone-style rates (Jay, 2026-12-18: "small inputs should be more subtle but hard inputs just as hard ... slow starting and slow ending
     input"). Two parts, for phone (touch, tilt) and PC (keys):
     1. Expo curve on the stick amount: rcExpo(x, e) = x(1-e) + x^3 e. 0 stays 0 and full stays full, but the middle is flattened, so small
        drags, tilts and key taps move the bar much less (e 0.55: 20% stick -> 9% bar, 50% -> 29%, 80% -> 64%).
     2. The bar follows the stick on a critically damped spring (second order) instead of a first-order lerp: it starts moving gently,
        speeds up, and settles into place without a jump at either end. Small corrections use a slow spring; a big, hard input uses a stiff one
        so a full-stick slam still reaches full about as fast as before (~0.3 s roll, ~0.5 s pitch to 95%). Letting go uses the slower release
        spring below. One velocity per axis is kept across out / back / reversal, so switching never jerks. All numbers live in RC. */
  const RC = {
    expoR: 0.55, expoP: 0.6, expoPush: 0.45,           // roll, pull-in, push-out (push-out is milder: it must still reach full for wingovers)
    outR: [6, 16], outP: [5, 9],                         // touch / tilt spring W (1/s): [tiny correction, full-stick step]
    kbR: [6, 12], kbP: [5, 9], kbCapR: 2.2, kbCapP: 1.6, // keyboard spring W and travel speed cap (bar units/s)
    snapV: [2.5, 7], snapW: 1.7, snapHold: 0.3,          // snap: stick speed (units/s) from soft to full snap, spring x at full snap, decay (s)
    fine: 0.12,                                          // curve slope at centre (bar per unit of stick): lower = finer small inputs (Build 407)
  };
  /* Snap (Jay, 2026-12-18: "hard initial motions should cause the glider to react sharper than gradual progressive input"): how fast the
     stick itself is moving out (touch, tilt, controller; not keys, which always jump) sets input.snapR / snapP (0..1, held ~snapHold s).
     A quick, hard flick stiffens the move-out spring up to snapW x its full-step value (full roll ~0.17 s instead of ~0.3 s) and lets the
     sim answer faster (src/sim/flight.js roll / pitch rate caps); a slow, progressive input (under snapV[0]) is exactly as soft as before. */
  const snapS = { r: 0, p: 0, tr: null, tp: null };
  function snapOf(ax, t, v, dt) {
    const k = ax === 'r' ? 'tr' : 'tp', tp = snapS[k]; snapS[k] = t;
    const out = Math.abs(t) > Math.abs(v) || Math.sign(t) === -Math.sign(v); // moving out or reversing (not easing back)
    const hit = tp == null || !(dt > 0) || !out ? 0 : U.smooth(RC.snapV[0], RC.snapV[1], Math.abs(t - tp) / dt);
    snapS[ax] = Math.max(snapS[ax] * Math.exp(-dt / RC.snapHold), hit);
    return snapS[ax];
  }
  /* Fine control near centre (Jay, 2026-12-21, Build 407: "smaller inputs ... make smaller effects ... the minimum input, especially on touch
     controls, causes too much of an effect"). The old curve, x(1-e) + x^3 e, still answered the first pixels of a drag at (1-e) of linear
     (45% roll, 40% pull-in, 55% push-out, and push-out's touch drag is 1.6x shorter), so a thumb's smallest slide moved the bar a lot.
     Now y = F x + (1-F) x^n: the slope at centre is F (RC.fine, 0.12), 3-5x finer, and n is picked per e so 50% stick still gives the
     same bar as before (e 0.55: 50% -> 29%) and full stick is still full. Mid and hard inputs feel as they did; only the small end changes.
     Every path goes through here: touch, tilt, two thumbs, controller and roll key taps (keys hit the curve at 50%+, so they are unchanged). */
  const rcPow = {}, rcN = e => rcPow[e] || (rcPow[e] = Math.log((0.5 - 0.375 * e - 0.5 * RC.fine) / (1 - RC.fine)) / Math.log(0.5));
  const rcExpo = (v, e) => { const a = Math.min(1, Math.abs(v)); if (!(e > 0)) return Math.sign(v) * a; return Math.sign(v) * (RC.fine * a + (1 - RC.fine) * Math.pow(a, rcN(e))); };
  const barV = { r: 0, p: 0 }; // bar velocity per axis (shared by the move-out and release springs)
  function barSpring(ax, v, t, W, cap, dt) {
    for (let i = 0, n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n; i < n; i++) {
      barV[ax] += (W * W * (t - v) - 2 * W * barV[ax]) * h;
      if (cap) barV[ax] = clamp(barV[ax], -cap, cap);
      v += barV[ax] * h;
    }
    if (Math.abs(v) >= 1) { v = Math.sign(v); barV[ax] = 0; }
    return v;
  }
  // Moving out: the bigger the step from where the bar is to where the stick asks, the stiffer the spring (hard inputs stay hard).
  const outSpring = (ax, v, t, Ws, cap, dt, sn) => barSpring(ax, v, t, lerp(lerp(Ws[0], Ws[1], U.smooth(0, 1, Math.abs(t - v))), Ws[1] * RC.snapW, sn || 0), cap, dt);
  /* Letting go of the bar (Jay, 2026-12-16: "far too jerky, rubber bandy", then "still releases far too hard ... makes an approach for landing
     difficult"): the bar eases back to trim on a slow, well damped spring. It starts gently (no jump at release), takes about 2 s (roll) to
     2.5 s (pitch), and does not swing past trim. Low down (final approach, upright) it is slower again. Keys, touch and tilt. */
  function relSpring(ax, v, t, dt) {
    if (ax === 'p') input.rel = 0.15; // (the sim: the bar is on its way back, not a fresh pull-in: src/sim/flight.js vHold)
    const low = S.upright || (S.agl || 999) < 60 ? 0.85 : 1;
    return barSpring(ax, v, t, (ax === 'r' ? 2.6 : 3.4) * low, 0, dt); // critically damped, no overshoot: ~1.8 s (roll) / ~1.4 s (pitch) to 95%
  }

  /* ---------- Gamepad (PC, Jay 2026-12-18; GameSir Nova = standard XInput layout) ----------
     Left stick flies the bar (X roll, Y pitch, up = same as W), right stick looks around (eases back like the mouse), A = the tap
     (run / prone / upright / resume), Start or B pauses, X changes camera, LB / RB loosen / tighten the VG, D-pad up / down 5x / 10x.
     Optional TWIN STICK (Settings): left stick Y = left hand, right stick Y = right hand, mixed by handMix(); D-pad looks.
     The sticks are polled once a frame by padTick (only while a pad is connected) and read by readInput like keys and touch. */
  const devOn = () => document.body.classList.contains('dev'); // the two-hand bar and twin stick are dev-screen options for now (Jay, 2026-12-18)
  // (SOS-30, Build 434) A standard gamepad now works without dev mode: left stick flies, A runs / prone / upright / flare, X camera, Start
  // pauses, LB / RB VG. Twin stick stays a dev option (twinOn) until the controller settings screen (SOS-31).
  const hands = { L: { id: null, y0: 0, y: 0, u: 0 }, R: { id: null, y0: 0, y: 0, u: 0 }, on: store.get('bar2') === '1' };
  const bar2On = () => hands.on && devOn();
  const coarse = !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
  const syncBar2 = () => { document.body.classList.toggle('bar2', bar2On()); document.body.classList.toggle('coarse', coarse); };
  const handMix = (uL, uR) => ({ r: clamp(uR - uL, -1, 1), p: (uL + uR) / 2 }); // hand values are 'up' amounts (key Up / W, drag up); right hand up more than left rolls right // up = same as W (+1). Right hand pushed out more than the left rolls right.
  const pad = { on: false, name: '', x: 0, y: 0, lx: 0, ly: 0, rx: 0, ry: 0, act: 0, look: false, prev: [], sens: store.get('padSens') || 'normal', twin: store.get('padTwin') === '1' };
  const twinOn = () => pad.twin && devOn();
  const PAD_EXPO = { soft: 1.35, normal: 1, sharp: 0.6 }, PAD_DZ = 0.12;
  const padDz = (x, y) => { const m = Math.hypot(x, y); if (m < PAD_DZ) return [0, 0]; const k = Math.min(1, (m - PAD_DZ) / (1 - PAD_DZ)) / m; return [x * k, y * k]; };
  const padToast = t => { let d = document.getElementById('padToast'); if (!d) { d = document.createElement('div'); d.id = 'padToast'; d.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);background:rgba(0,0,0,.72);color:#fff;padding:8px 16px;border-radius:8px;font:14px system-ui,sans-serif;z-index:99;pointer-events:none;transition:opacity .4s'; document.body.append(d); } d.textContent = t; d.style.opacity = 1; clearTimeout(d._t); d._t = setTimeout(() => { d.style.opacity = 0; }, 2600); };
  let padRaf = 0;
  function padPick() { const l = navigator.getGamepads ? navigator.getGamepads() : []; for (const g of l) if (g && g.connected && g.mapping === 'standard') return g; return null; }
  const padSync = () => { const e = document.getElementById('padStat'); if (e) e.textContent = pad.on ? 'Connected: ' + pad.name : 'No controller found. Press a button on it.'; };
  function padTick() {
    const g = padPick();
    if (!g) { pad.on = false; pad.x = pad.y = pad.lx = pad.ly = pad.rx = pad.ry = 0; padRaf = 0; padSync(); return; }
    padRaf = requestAnimationFrame(padTick);
    const ax = g.axes, b = i => !!(g.buttons[i] && g.buttons[i].pressed);
    const L = padDz(ax[0] || 0, ax[1] || 0), R = padDz(ax[2] || 0, ax[3] || 0);
    const dUp = b(12), dDn = b(13), dLf = b(14), dRt = b(15);
    pad.lx = L[0]; pad.ly = L[1]; pad.rx = R[0]; pad.ry = R[1];
    // look: right stick (twin stick: D-pad instead), the camera code eases it back on its own once camLook.id is free and nothing is held
    let lx = R[0], ly = R[1];
    if (twinOn()) { lx = (dRt ? 1 : 0) - (dLf ? 1 : 0); ly = (dDn ? 1 : 0) - (dUp ? 1 : 0); }
    if (camLook.id === null && (lx || ly)) { camLook.yaw = clamp(lx * 1.2, -1.2, 1.2); camLook.pit = clamp(-ly * 1.2, -1.2, 1.2); pad.look = true; }
    pad.act = (L[0] || L[1] || (twinOn() && R[1])) ? 1 : 0;
    const press = [];
    for (let i = 0; i < 16; i++) { const d = b(i); press[i] = d && !pad.prev[i]; pad.prev[i] = d; }
    if (press[0]) { if (state === 'paused') togglePause(); else launchTap(); }                       // A
    if (press[9] || (press[1] && state === 'paused')) { if (!document.getElementById('menu').hidden) { /* menus: leave to the mouse */ } else togglePause(); } // Start; B resumes
    if (press[2] && state !== 'paused') toggleCam();                                                // X
    if (press[3] && state === 'flying' && state !== 'paused') { /* Y: reserved */ }
    if (press[8]) { const hb = document.getElementById('btnHowPause'); if (state === 'paused' && hb) hb.click(); }  // Back: How to fly (from pause)
    if (state === 'flying' || state === 'ready' || state === 'launch') {
      if (press[4]) setVG(vgS.target - 0.25);                                                       // LB looser
      if (press[5]) setVG(vgS.target + 0.25);                                                       // RB tighter
      if (!twinOn()) { if (press[12]) document.getElementById('btnSpeed5').click(); if (press[13]) document.getElementById('btnSpeed10').click(); }
    }
  }
  function padStart(g) { pad.on = true; pad.name = (g && g.id || 'Controller').replace(/\s*\(.*$/, '').slice(0, 40); padToast('Controller connected: ' + pad.name); padSync(); if (!padRaf) padRaf = requestAnimationFrame(padTick); }
  window.addEventListener('gamepadconnected', e => { if (e.gamepad.mapping === 'standard') padStart(e.gamepad); else padToast('Controller not supported (needs the standard layout)'); });
  window.addEventListener('gamepaddisconnected', () => { if (!padPick()) { pad.on = false; padToast('Controller disconnected'); padSync(); if (state === 'flying') togglePause(); } });
  { const g0 = padPick(); if (g0) padStart(g0); }
  for (const id of ['h2L', 'h2R']) { const d = document.createElement('div'); d.id = id; d.append(document.createElement('i')); document.body.append(d); }
  $('optBar2').checked = hands.on; $('optBar2').addEventListener('change', e => { hands.on = e.target.checked; store.set('bar2', hands.on ? '1' : '0'); syncBar2(); });
  new MutationObserver(syncBar2).observe(document.body, { attributes: true, attributeFilter: ['class'] }); syncBar2();
  $('padSens').value = pad.sens; $('padSens').addEventListener('change', e => { pad.sens = e.target.value; store.set('padSens', pad.sens); });
  $('optPadTwin').checked = pad.twin; $('optPadTwin').addEventListener('change', e => { pad.twin = e.target.checked; store.set('padTwin', pad.twin ? '1' : '0'); });
  // Stick -> bar, same expo as touch. Returns {r,p} in the keys' convention (W = +1 pitch).
  function padBar() {
    const eK = PAD_EXPO[pad.sens] || 1, ex = (v, e) => rcExpo(v, clamp(e * eK, 0, 0.95));
    if (twinOn()) { const m = handMix(-pad.ly, -pad.ry); return { r: ex(m.r, RC.expoR), p: ex(m.p, m.p < 0 ? RC.expoPush : RC.expoP) }; }
    const p = -pad.ly; // stick up = +1 = W
    return { r: ex(pad.lx, RC.expoR), p: ex(p, p < 0 ? RC.expoPush : RC.expoP) };
  }
  function readInput(dt) {
    input.rel = Math.max(0, (input.rel || 0) - dt);
    let r = 0, p = 0;
    let kr = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
    let kp = ((keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0)) * (invertPitch ? -1 : 1); // down arrow / S dives (pull in, p > 0), up arrow / W climbs (push out); owner decision 2026-12-07, fixed 2026-12-20
    const b2 = bar2On(); let b2key = false;
    if (b2) { kr = 0; kp = 0; } // (A / D and the arrows' left / right are free in two-hand mode)
    if (kr && Math.sign(kr) === keyHold.rs) keyHold.r += dt; else { keyHold.r = kr ? dt : 0; keyHold.rs = Math.sign(kr); }
    if (kp && Math.sign(kp) === keyHold.ps) keyHold.p += dt; else { keyHold.p = kp ? dt : 0; keyHold.ps = Math.sign(kp); }
    const onRun = state === 'ready' || state === 'launch';
    if (simpleCtl()) { // SIMPLISTIC controls (menu CONTROLS): the original game's input, linear and lightly smoothed, no expo, bar springs or flicks
      const amtS = t => lerp(0.5, 1, U.smooth(0, 1.6, t)); // a tap is gentle; holding a key builds up to full over about 1.5 s
      if (touch.active) { r = (touch.x - touch.x0) / (touch.mouse ? 550 : 220); p = (touch.y - touch.y0) / 110; if (invertPitch) p = -p; }
      if (kr || kp) { r = clamp(r + kr * amtS(keyHold.r), -1, 1); p = clamp(p + kp * amtS(keyHold.p), -1, 1); }
      else if (!touch.active && tilt.ok) { r = dz(clamp((tilt.roll - tilt.cRoll) / 35, -1, 1), 0.05); p = dz(clamp((tilt.cPitch - tilt.pitch) / 24, -1, 1), 0.06); if (invertPitch) p = -p; }
      if (pad.on && (pad.lx || pad.ly || pad.rx || pad.ry)) { const q = padBar(), pp = invertPitch ? -q.p : q.p; r = clamp(r + q.r, -1, 1); p = clamp(p + pp, -1, 1); }
      const ks = Math.min(1, dt * 10);
      barV.r = barV.p = 0; input.snapR = input.snapP = 0; input.kb = false;
      input.roll = lerp(input.roll, clamp(r, -1, 1), ks); input.pitch = lerp(input.pitch, clamp(p, -1, 1), ks);
      return;
    }
    // In flight a tap is gentle and holding a key builds the input up to full over about 1.5 s. On the launch run the bar needs fine,
    // small corrections, so a key starts from nothing and leans in gradually (about 0.4 after half a second, 0.85 at most).
    // Roll keys go through the expo too: a tap is ~0.29 bank input (was 0.5), a long hold still reaches full.
    const amtOf = onRun ? (t => 0.85 * U.smooth(0, 1.3, t)) : (t => rcExpo(lerp(0.5, 1, U.smooth(0, 1.6, t)), RC.expoR));
    // Pitch (Jay, 2026-12-10): a tap on a pitch key is a small, gentle bar movement (15%) and holding it builds smoothly to full.
    const amtP = onRun ? (t => 0.85 * U.smooth(0, 1.3, t)) : (t => lerp(0.15, 1, U.smooth(0, 1.6, t)));
    const expo = v => rcExpo(v, RC.expoP); // small drags / tilts move the bar a little, big ones still reach full
    // Push-out (p < 0) is easier to reach than pull-in on a phone (Jay, 2026-12-14: "you cant push out enough" for wingovers): full push at a
    // shorter drag / smaller tilt, and a gentler curve, so a thumb near the top of the screen still gets there. Pull-in is unchanged.
    // (Build 407: the push-out boost now builds in with the drag instead of multiplying from the first pixel, so a tiny push is as fine as a
    // tiny pull; full push still comes at the same short drag / tilt.)
    const pushK = (v, kPush) => (v < 0 ? Math.max(-1, v * (1 + (kPush - 1) * U.smooth(0, 1 / kPush, -v))) : v), expoP = v => (v < 0 ? rcExpo(v, RC.expoPush) : expo(v));
    if (touch.active) { r = rcExpo(clamp((touch.x - touch.x0) / (touch.mouse ? 550 : 220), -1, 1), RC.expoR); let dy = clamp((touch.y - touch.y0) / 110, -1, 1); if (invertPitch) dy = -dy; p = touch.mouse ? expo(dy) : expoP(pushK(dy, 1.6)); }  // drag up = climb, down = dive; bank needs a long drag (mouse 550 px, finger 220 px for full bank)
    if (kr || kp) { r = clamp(r + kr * amtOf(keyHold.r), -1, 1); p = clamp(p + kp * amtP(keyHold.p), -1, 1); } // WASD / arrows add to (and can be mixed with) a mouse or touch drag
    else if (touch.active) { /* drag only */ }
    else if (tilt.ok && !(b2 && (hands.L.id !== null || hands.R.id !== null))) {
      r = rcExpo(dz(clamp((tilt.roll - tilt.cRoll) / 35, -1, 1), 0.05), RC.expoR);
      p = expoP(pushK(dz(clamp((tilt.cPitch - tilt.pitch) / 24, -1, 1), 0.06), 1.5));
      if (invertPitch) p = -p;
    }
    if (b2) { // two-hand bar (dev option): each hand pushes out (up) or pulls in (down); the pair mixes into pitch and roll (handMix)
      const sg = invertPitch ? -1 : 1, uL = ((keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0)) * sg, uR = ((keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0)) * sg;
      if (uL && Math.sign(uL) === keyHold.ls) keyHold.l += dt; else { keyHold.l = uL ? dt : 0; keyHold.ls = Math.sign(uL); }
      if (uR && Math.sign(uR) === keyHold.rrs) keyHold.rr += dt; else { keyHold.rr = uR ? dt : 0; keyHold.rrs = Math.sign(uR); }
      if (uL || uR) { const m = handMix(uL * amtP(keyHold.l), uR * amtP(keyHold.rr)); r = clamp(r + rcExpo(m.r, RC.expoR), -1, 1); p = clamp(p + m.p, -1, 1); b2key = true; }
      const hu = h => { if (h.id === null) return 0; let dy = clamp((h.y - h.y0) / 110, -1, 1); if (invertPitch) dy = -dy; dy = pushK(dy, 1.6); return -(dy < 0 ? rcExpo(dy, RC.expoPush) : rcExpo(dy, RC.expoP)); }; // hand 'up' = drag up
      hands.L.u = hu(hands.L); hands.R.u = hu(hands.R);
      if (hands.L.id !== null || hands.R.id !== null) { const m = handMix(hands.L.u, hands.R.u); r = clamp(r - rcExpo(m.r, RC.expoR), -1, 1); p = clamp(p - m.p, -1, 1); } // (roll sign flipped for thumbs, Jay: drag up = p < 0 is opposite to the keys, so the pair rolls the other way; drag up = push out = p < 0, like one finger)
      if (coarse) { const a = $('h2L'), c = $('h2R'); if (a) { a.firstChild.style.top = (50 - hands.L.u * 45) + '%'; c.firstChild.style.top = (50 - hands.R.u * 45) + '%'; } }
    }
    if (pad.on && (pad.lx || pad.ly || pad.rx || pad.ry)) { const q = padBar(), g = onRun ? 0.85 : 1, pp = invertPitch ? -q.p : q.p; r = clamp(r + q.r * g, -1, 1); p = clamp(p + pp * g, -1, 1); }
    const k = Math.min(1, dt * (onRun && !touch.active && !tilt.ok ? 4 : 10)); // keyboard on the run: softer onset and release
    if (GL.arcade) p *= GL.inputK || 1; // stunt wing: looser VG = less sensitive bar (src/sim/vg.js)
    else if (vgS.v > 0) p *= 1 + 0.4 * vgS.v; // VG on: a tight sail answers small pitch inputs with bigger movements (src/sim/vg.js); roll gets stiffer instead
    r = clamp(r, -1, 1); p = clamp(p, -1, 1);
    const fastSim = typeof simSpeed !== 'undefined' && simSpeed > 1; // (5x / 10x: the bar must answer quickly, or the wing drifts for 5-10x as long in sim time: Jay 2026-12-16)
    // Back toward centre (smaller, same side, or let go): the slow release spring. Moving out or reversing: the move-out spring.
    const back = (v, t) => !fastSim && (Math.abs(t) < Math.abs(v) - 1e-3 && Math.sign(t) !== -Math.sign(v) || t === 0);
    if (kr || kp || b2key) keyHold.kb = 0.6; else keyHold.kb = Math.max(0, (keyHold.kb || 0) - dt);
    input.kb = !onRun && !touch.active && keyHold.kb > 0; // the bar is being flown on the keys (PC): wingovers need a firmer entry (src/sim/wingover.js)
    const kbS = keyHold.kb > 0 && !touch.active, sR = kbS ? 0 : snapOf('r', r, input.roll, dt), sP = kbS ? 0 : snapOf('p', p, input.pitch, dt);
    input.snapR = onRun || fastSim ? 0 : sR; input.snapP = onRun || fastSim ? 0 : sP;
    if (onRun) { barV.r = barV.p = 0; input.roll = lerp(input.roll, r, k); input.pitch = lerp(input.pitch, p, k); return; }
    if (fastSim) { barV.r = barV.p = 0; input.roll = lerp(input.roll, r, k); input.pitch = lerp(input.pitch, p, Math.min(1, dt * 5)); return; }
    // Keyboard in flight (Jay, 2026-12-13: jerky, worst in helmet cam): a key jumps from nothing to its amount, so the bar's travel speed is
    // also capped on the keys (about 0.4 s to half bank, 0.6 s to a small pitch tap and back).
    const kb = keyHold.kb > 0 && !touch.active;
    input.roll = back(input.roll, r) ? relSpring('r', input.roll, r, dt) : outSpring('r', input.roll, r, kb ? RC.kbR : RC.outR, kb ? RC.kbCapR : 0, dt, sR);
    input.pitch = back(input.pitch, p) ? relSpring('p', input.pitch, p, dt) : outSpring('p', input.pitch, p, kb ? RC.kbP : RC.outP, kb ? RC.kbCapP : 0, dt, sP);
  }

