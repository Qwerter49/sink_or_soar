/* G-force feel. Visual / audio / vibration only: nothing here feeds back into the sim (golden unchanged).
   The load factor n is read from the flight's own acceleration (S.vel change + gravity, along the wing's up), smoothed ~0.15 s.
   Outputs on SW.gf: n, load 0..1 (1 g -> 4 g), float 0..1 (under ~0.35 g, the top of a wingover), vig 0..1 (grey edges past ~3 g, never a blackout).
   Used by camera.js (helmet sink / float + FOV), audio.js -> sound-engine.js (creak, heavier wind, quiet float, thump) and the vibration below.
   Uses: util/util.js, app/shared.js, input/devices.js, app/run-state.js, sim/flight-state.js, audio/sound-engine.js,
     THREE (three.js r128, loaded from index.html).
   Used by: ui/settings.js, audio/audio.js, render/camera.js.
*/
(function () {
  'use strict';
  const G0 = 9.81,
    gf = (SW.gf = { n: 1, load: 0, float: 0, vig: 0, creak: 0, vibOn: store.get('vib') !== '0' });
  const pv = new THREE.Vector3(),
    _up = new THREE.Vector3(),
    _a = new THREE.Vector3();
  let have = false,
    floatS = 0,
    vigS = 0,
    vibT = 0,
    thumpT = 0,
    nPrev = 1,
    sinceHigh = 9,
    vigEl = null;
  const clampK = (x, a, b) => Math.max(a, Math.min(b, x));
  const sm = (a, b, x) => {
    const t = clampK((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  function vibrate(p) {
    if (gf.vibOn)
      try {
        if (navigator.vibrate) navigator.vibrate(p);
      } catch (e) {
        /* unsupported */
      }
    if (typeof padPulse === 'function') padPulse(p);
  } // (controller rumble has its own switch: src/input/devices.js)
  gf.setVib = on => {
    gf.vibOn = on;
    store.set('vib', on ? '1' : '0');
    const c = document.getElementById('optVib');
    if (c) c.checked = on;
    if (!on)
      try {
        navigator.vibrate && navigator.vibrate(0);
      } catch (e) {}
  };
  gf.reset = () => {
    have = false;
    gf.n = 1;
    gf.load = gf.float = gf.vig = gf.creak = 0;
    floatS = vigS = 0;
    applyVig();
  };
  function applyVig() {
    if (!vigEl) vigEl = document.getElementById('gVig');
    if (!vigEl) return;
    const v = gf.vig;
    if (v < 0.01) {
      if (vigEl.style.opacity !== '0') vigEl.style.opacity = '0';
      return;
    }
    vigEl.style.opacity = '1'; // clear centre shrinks 78% -> 38%; the edge is a dim grey, at most 85% (the middle always stays visible)
    vigEl.style.background = `radial-gradient(ellipse at center, rgba(70,72,76,0) ${(78 - 40 * v).toFixed(1)}%, rgba(70,72,76,${(0.85 * v).toFixed(2)}) 100%)`;
  }
  gf.update = dt => {
    const live = state === 'flying' && dt > 0 && !(typeof simSpeed !== 'undefined' && simSpeed > 1) && !S.upright;
    if (!live) {
      if (gf.n !== 1 || gf.vig) gf.reset();
      have = false;
      return;
    }
    if (!have) {
      pv.copy(S.vel);
      have = true;
      sinceHigh = 9;
      return;
    }
    _a.copy(S.vel)
      .sub(pv)
      .multiplyScalar(1 / dt);
    pv.copy(S.vel);
    if (_a.lengthSq() > 60 * 60) return; // a jump (reset, teleport), not a load
    _a.y += G0;
    _up.set(0, 1, 0).applyQuaternion(S.q);
    const nRaw = clampK(_a.dot(_up) / G0, -2, 6);
    gf.n += (nRaw - gf.n) * (1 - Math.exp(-dt / 0.15));
    const n = gf.n;
    gf.load = sm(1.1, 4, n);
    floatS += ((n < 0.4 && S.airT > 3 && !S.stalled ? 1 : 0) - floatS) * (1 - Math.exp(-dt / 0.2));
    gf.float = floatS;
    vigS += (sm(2.6, 4.5, n) * 1 - vigS) * (1 - Math.exp(-dt / (n > 3 ? 0.9 : 1.6))); // builds slowly, clears slowly (sustained g tunnels it)
    gf.vig = Math.min(1, vigS);
    gf.creak = sm(1.5, 3.2, n);
    applyVig();
    // Phone: a rumble that grows with g, and a thump when the pull-out bites after a dive.
    sinceHigh += dt;
    vibT -= dt;
    thumpT -= dt;
    if (nPrev < 2 && n >= 2 && thumpT <= 0 && S.vario < -2) {
      vibrate([45, 25, 70]);
      gf.thump = (gf.thump || 0) + 1;
      thumpT = 1.5;
      if (SW.audio.thump) SW.audio.thump(sm(2, 4, n));
    }
    if (n > 1.6 && vibT <= 0) {
      vibrate(Math.round(14 + 40 * gf.load));
      vibT = 0.12 + 0.18 * (1 - gf.load);
    }
    nPrev = n;
  };
})();
