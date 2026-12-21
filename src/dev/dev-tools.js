/* Dev tools (pause menu): skip to final approach, and show the lift as particles (thermals and ridge lift, separately).
   Game script part: all game parts share ONE global scope and must load in the order listed in index.html. */
'use strict';
  /* ---------- Dev tools ---------- */
  SW.liftDbg = { ridge: 0, false: 0, cloud: 0 }; // worlds add their ridge, false-thermal and cloud-thermal lift here while liftAt runs, so the viewer can tell them apart
  // (Jay, 2026-12-18: the visual ridge lift and thermals are off by default at Lookout and Henson's): every visit starts with both off;
  // the DEV screen switches last only until the page is reloaded (they used to be saved as devTherm / devRidge).
  const devOpt = { therm: false, ridge: false };
  /* Lift split into [real thermal, ridge, false thermal, cloud thermal] parts at p (m/s). */
  function liftParts(p) { const D = SW.liftDbg; D.ridge = 0; D.false = 0; D.cloud = 0; const L = E.liftAt(p); return [L - D.ridge - D.false - D.cloud, D.ridge, D.false, D.cloud]; }

  /* Skip to final: put the glider prone, about 65 ft up and 150 m out from a landing spot, on the world's final approach (else into the wind), at trim speed. */
  function findLandingSpot() {
    const w = E.world;
    if (w.lz) return Object.assign({}, w.lz);
    const st = w.start, r = U.makeRand(7);
    let best = null, bd = 1e9;
    for (let k = 0; k < 1500; k++) {
      const x = st.x + (r() - 0.5) * 7000, z = st.z + (r() - 0.5) * 7000, g = E.groundAt(x, z);
      let flat = true;
      for (const [dx, dz] of [[40, 0], [-40, 0], [0, 40], [0, -40], [28, 28], [-28, -28]]) if (Math.abs(E.groundAt(x + dx, z + dz) - g) > 2) { flat = false; break; }
      if (!flat || E.treeClear(new V3(x, g + 3, z)) < 12) continue;
      const d = Math.hypot(x - st.x, z - st.z) + (g - E.gridH(st.x, st.z)) * -0.5; // prefer near the start and low (the valley)
      if (d < bd) { bd = d; best = { x, z }; }
    }
    return best || { x: st.x, z: st.z };
  }
  const FINAL_OUT = 150;
  function skipToFinal() {
    const spot = findLandingSpot(), W = SW.wind.mean(E.groundAt(spot.x, spot.z) + 20, {}); // (the steady wind, not a passing gust)
    const cmp = E.world.wind && typeof E.world.wind.compass === 'number' ? E.world.wind.compass : 0, st = E.world.start; // compass bearing of the start heading
    let h;
    if (typeof spot.hx === 'number') { // the world gives the final's line (e.g. the field's long axis): fly it into the wind (Jay, 2026-12-10)
      h = new V3(spot.hx, 0, spot.hz).normalize();
      if (W.speed > 0.3 && h.x * W.x + h.z * W.z > 0) h.negate(); // from whichever end is downwind; calm: the world's default end
    }
    else if (typeof spot.from === 'number') { // the world names the final approach: fly in FROM that compass bearing
      const a = (spot.from + 180 - cmp) * DEG, f = new V3(st.dx, 0, st.dz).normalize(); // turn the start heading clockwise by a
      h = new V3(f.x * Math.cos(a) - f.z * Math.sin(a), 0, f.z * Math.cos(a) + f.x * Math.sin(a));
    } else h = W.speed > 0.5 ? new V3(-W.x, 0, -W.z).normalize() : new V3(spot.x - st.x, 0, spot.z - st.z).normalize(); // land into the wind
    if (!(h.lengthSq() > 0)) h.set(0, 0, -1);
    beginCountdown(); // fresh run (score, gates, launch state)
    const out = spot.out || FINAL_OUT, hgt = spot.hgt || 20;
    const x = spot.x - h.x * out, z = spot.z - h.z * out, gs = E.groundAt(spot.x, spot.z);
    S.heading.copy(h); S.pos.set(x, Math.max(gs + 1.9 + hgt, E.groundAt(x, z) + 1.9 + 12), z); // hgt (default 20 m) over the landing spot (at least 12 m over the ground here)
    const yaw = Math.atan2(-h.x, -h.z);
    S.q.setFromEuler(new THREE.Euler(-4 * DEG, yaw, 0, 'YXZ')); S.vdir.copy(h);
    S.v = GL.vTrim || 15; S.prevV = S.v; S.vHold = 0; S.airT = 30; S.upright = false; S.stalled = false; S.spin = 0; S.diveT = 0;
    state = 'flying'; hintShown = true; snapCamera();
    showFlash('FINAL · TAP TO GO UPRIGHT', 'trick');
  }

  /* Airborne starts (Jay, 2026-12-21): begin the flight already flying, 1000 or 2000 ft over launch or just under cloud base there (a little out in front of it,
     heading out the launch direction) or 3000 ft over the landing zone (into the wind), prone at trim speed. Works on any world:
     launch = the world's start, LZ = the world's lz or the landing spot skip-to-final finds. */
  const FT = 0.3048;
  function covenantTP() { // the 'COVENANT COLLEGE' turnpoint of any of this world's cross-country tasks
    const w = E.world; if (!w) return null;
    for (const k in w) { const t = w[k]; if (t && Array.isArray(t.tps)) { const p = t.tps.find(q => q && /COVENANT/i.test(q.name || '')); if (p) return p; } }
    return null;
  }
  /* Control trace (SOS-21, Build 433): dev-only recorder of the bar and how the glider answers, for the feel work (Epic 4). In the browser
     console: SW.ctlTrace.on = true, fly, then copy(SW.ctlTrace.dump()). Off by default; when off it costs one test a frame.
     tests/controls.cjs records the same columns headless and compares them with tests/golden/controls.json. */
  SW.ctlTrace = { on: false, max: 6000, buf: [], cols: ['t', 'pitchIn', 'rollIn', 'bank', 'gamma', 'v', 'vy', 'x', 'y', 'z'],
    row() { axes(); const r4 = x => Math.round(x * 1e4) / 1e4; return [S.airT, input.pitch, input.roll, Math.atan2(-_r.y, _u.y) / DEG, Math.asin(clamp(_f.y, -1, 1)) / DEG, S.v, S.vel.y, S.pos.x, S.pos.y, S.pos.z].map(r4); },
    rec() { if (!this.on || state !== 'flying') return; this.buf.push(this.row()); if (this.buf.length > this.max) this.buf.shift(); },
    clear() { this.buf = []; }, dump() { return JSON.stringify({ cols: this.cols, build: window.SW_BUILD && SW_BUILD.n, glider: GL.key, rows: this.buf }); } };
  function startAirborne(where) {
    const st = E.world.start, overLZ = where === 'lz', cov = where === 'cov', atBase = where === 'base' || cov, ft = overLZ ? 3000 : where === 'l2000' ? 2000 : 1000;
    const cb = (SW.xc.task && SW.xc.task.base) || SW.cloudBase(E.world.key); // cloud base (m, world height): the day's task base, else the world's
    let x, z, base, h;
    if (overLZ) {
      const spot = findLandingSpot(), W = SW.wind.mean(E.groundAt(spot.x, spot.z) + 20, {});
      x = spot.x; z = spot.z; base = E.groundAt(x, z);
      h = W.speed > 0.5 ? new V3(-W.x, 0, -W.z).normalize() : new V3(st.x - x, 0, st.z - z).normalize(); // into the wind (calm: toward launch)
    } else if (cov) { // Covenant College (Lookout): the cross-country turnpoint in the ridge lift in front of Carter Hall
      const tp = covenantTP(); if (!tp) { showFlash('NO COVENANT ON THIS MAP', 'trick'); return; }
      h = new V3(st.dx, 0, st.dz).normalize(); x = tp.x; z = tp.z; base = E.groundAt(x, z); // facing out from the ridge, like launch
    } else {
      h = new V3(st.dx, 0, st.dz).normalize();
      base = E.gridH(st.x, st.z); x = st.x + h.x * 150; z = st.z + h.z * 150; // 150 m out from launch, height counted from launch
    }
    if (!(h.lengthSq() > 0)) h.set(0, 0, -1);
    beginCountdown(); // fresh run (score, gates, launch state)
    S.heading.copy(h); S.pos.set(x, Math.max(atBase ? cb - 30 : base + ft * FT, E.groundAt(x, z) + 30), z); // cloud base: 30 m (100 ft) under it
    S.q.setFromEuler(new THREE.Euler(-4 * DEG, Math.atan2(-h.x, -h.z), 0, 'YXZ')); S.vdir.copy(h);
    S.v = GL.vTrim || 15; S.prevV = S.v; S.vHold = 0; S.airT = 30; S.upright = false; S.stalled = false; S.spin = 0; S.diveT = 0;
    state = 'flying'; hintShown = true; snapCamera();
    showFlash(atBase ? 'CLOUD BASE OVER ' + (cov ? 'COVENANT' : 'LAUNCH') : ft + ' FT OVER ' + (overLZ ? 'LZ' : 'LAUNCH'), 'trick');
  }
  document.querySelectorAll('button[data-air]').forEach(b => b.addEventListener('click', () => {
    if (state === 'loading') return;
    if (b.dataset.air === 'cov' && !covenantTP()) { const t = b.textContent; b.textContent = 'NOT ON THIS MAP'; setTimeout(() => { b.textContent = t; }, 1500); return; } // (Lookout only)
    $('devScreen').hidden = true; pauseMenu.hidden = true; initAudio(); startAirborne(b.dataset.air);
  }));

  /* Lift viewer: particles that drift with the wind and rise with the lift, kept where the lift is, coloured by strength only
     (blue weak .. red 1500 fpm; Jay 2026-12-13 dropped the per-kind colours). Redesigned (Jay, 2026-12-13) so strong lift stands out from weak: particles are placed
     with a chance that grows with the lift there (so a core holds many times more than the thermal's edge), rise faster than linearly
     with it, and are drawn bigger the stronger it is. */
  const LV_N = 2400, LV_BOX = 420, LV_LO = 200, LV_HI = 260, LV_MAX = 4, LV_SIZE = 10; // LV_MAX m/s = full density; LV_SIZE m/s = full size
  const LV_STOPS = [[0, 0x2a5cff], [1, 0x19c8ff], [2, 0x2ee86a], [3.5, 0xffe81a], [5, 0xff8a10], [7.6, 0xff1e1e]]; // m/s: 0, 200, 400, 700, 1000, 1500 fpm
  const _lc = new THREE.Color(), _lc2 = new THREE.Color();
  function lvColor(w, out, j) {
    let k = 1; while (k < LV_STOPS.length - 1 && w > LV_STOPS[k][0]) k++;
    const [a, ca] = LV_STOPS[k - 1], [b, cb] = LV_STOPS[k], f = clamp((w - a) / (b - a), 0, 1);
    _lc.setHex(ca).lerp(_lc2.setHex(cb), f); out[j] = _lc.r; out[j + 1] = _lc.g; out[j + 2] = _lc.b;
  }
  const lvPos = new Float32Array(LV_N * 3), lvCol = new Float32Array(LV_N * 3), lvSize = new Float32Array(LV_N), lvA = new Float32Array(LV_N), lvLift = new Float32Array(LV_N * 4), lvAge = new Float32Array(LV_N);
  const lvGeo = new THREE.BufferGeometry();
  lvGeo.setAttribute('position', new THREE.BufferAttribute(lvPos, 3)); lvGeo.setAttribute('color', new THREE.BufferAttribute(lvCol, 3)); lvGeo.setAttribute('size', new THREE.BufferAttribute(lvSize, 1)); lvGeo.setAttribute('alpha', new THREE.BufferAttribute(lvA, 1));
  const lvMat = new THREE.ShaderMaterial({ // points with their own size (world metres, shrinking with distance) and a soft round edge; the logdepthbuf chunks are needed because the renderer uses a logarithmic depth buffer (without them every particle in front of terrain failed the depth test)
    uniforms: { uScale: { value: 400 } }, transparent: true, depthWrite: false, vertexColors: true, // normal blending so the colour scale reads true (additive turned overlaps white)
    vertexShader: 'attribute float size; attribute float alpha; uniform float uScale; varying vec3 vC; varying float vA;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(1.5, size * uScale / -mv.z); gl_Position = projectionMatrix * mv;\n#include <logdepthbuf_vertex>\n}',
    fragmentShader: 'varying vec3 vC; varying float vA;\n#include <logdepthbuf_pars_fragment>\nvoid main(){\n#include <logdepthbuf_fragment>\nvec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(vC, vA * (1.0 - r * r)); }',
  });
  const lvPts = new THREE.Points(lvGeo, lvMat);
  lvPts.frustumCulled = false; lvPts.visible = false; scene.add(lvPts);
  const _lp = new V3(), _lw2 = {};
  let lvRR = 0, lvOn = false;
  const shownOf = (t, r, f, c) => (devOpt.therm ? Math.max(0, t) + Math.max(0, f) + Math.max(0, c) : 0) + (devOpt.ridge ? Math.max(0, r) : 0);
  const shown = (i) => shownOf(lvLift[i * 4], lvLift[i * 4 + 1], lvLift[i * 4 + 2], lvLift[i * 4 + 3]);
  const keepP = v => (v < 0.25 ? 0 : 0.03 + 0.97 * Math.pow(Math.min(1, v / LV_MAX), 1.6)); // chance a spot keeps a particle: density grows with lift
  function lvSpawn(i) { // random spots, each kept with chance keepP(lift); if none is kept, the strongest one tried
    let best = -1, bx = 0, by = 0, bz = 0, bt = 0, br = 0, bf = 0, bc = 0;
    for (let k = 0; k < 8; k++) {
      const C = lvC(); _lp.set(C.x + (Math.random() - 0.5) * 2 * LV_BOX, 0, C.z + (Math.random() - 0.5) * 2 * LV_BOX);
      const g = E.groundAt(_lp.x, _lp.z);
      _lp.y = Math.max(g + 5, C.y - LV_LO + Math.random() * (LV_LO + LV_HI));
      const [t, r, f, c] = liftParts(_lp), v = shownOf(t, r, f, c), keep = Math.random() < keepP(v);
      if (v > best || keep) { best = v; bx = _lp.x; by = _lp.y; bz = _lp.z; bt = t; br = r; bf = f; bc = c; }
      if (keep) break;
    }
    lvPos[i * 3] = bx; lvPos[i * 3 + 1] = by; lvPos[i * 3 + 2] = bz; lvLift[i * 4] = bt; lvLift[i * 4 + 1] = br; lvLift[i * 4 + 2] = bf; lvLift[i * 4 + 3] = bc; lvAge[i] = 0;
  }
  // Centred on you, or on the pilot you are watching (Jay, 2026-12-14; src/modes/spectate.js)
  const lvC = () => (WATCH.on ? watchFocus() : S.pos);
  function updateLiftViewer(dt) {
    const on = (devOpt.therm || devOpt.ridge) && state !== 'menu' && state !== 'loading';
    lvPts.visible = on;
    if (!on) { lvOn = false; return; }
    if (!lvOn) { for (let i = 0; i < LV_N; i++) lvSpawn(i); lvOn = true; }
    lvMat.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * DEG / 2));
    for (let k = 0; k < 240; k++) { // refresh the lift under a slice of the particles each frame; weak spots give theirs up
      const i = lvRR; lvRR = (lvRR + 1) % LV_N;
      _lp.set(lvPos[i * 3], lvPos[i * 3 + 1], lvPos[i * 3 + 2]);
      const [t, r, f, c] = liftParts(_lp); lvLift[i * 4] = t; lvLift[i * 4 + 1] = r; lvLift[i * 4 + 2] = f; lvLift[i * 4 + 3] = c;
      if (Math.random() > keepP(shown(i)) * 1.5 + 0.1) lvSpawn(i);
    }
    const C = lvC();
    for (let i = 0; i < LV_N; i++) {
      const j = i * 3, y = lvPos[j + 1];
      windAt(y, _lw2);
      const up = shown(i);
      lvPos[j] += _lw2.x * dt; lvPos[j + 2] += _lw2.z * dt; lvPos[j + 1] += up * (2 + 0.9 * up) * dt; // rises faster than the air, more so the stronger it is (1 m/s x2.9, 4 m/s x5.6)
      lvAge[i] += dt;
      if (Math.abs(lvPos[j] - C.x) > LV_BOX || Math.abs(lvPos[j + 2] - C.z) > LV_BOX || y > C.y + LV_HI || y < C.y - LV_LO - 50 || lvAge[i] > 40) lvSpawn(i);
      const tt = devOpt.therm ? Math.max(0, lvLift[i * 4]) : 0, rr = devOpt.ridge ? Math.max(0, lvLift[i * 4 + 1]) : 0, ff = devOpt.therm ? Math.max(0, lvLift[i * 4 + 2]) : 0, cc = devOpt.therm ? Math.max(0, lvLift[i * 4 + 3]) : 0, sum = tt + rr + ff + cc;
      // One colour scale for all lift (Jay, 2026-12-13), by strength: blue weak, cyan, green, yellow, orange, red at 1500 fpm and up
      lvColor(sum, lvCol, j); lvA[i] = U.smooth(0.15, 0.5, sum) * (0.45 + 0.5 * Math.min(1, sum / 4));
      lvSize[i] = 2.5 + 9.5 * Math.pow(Math.min(1, sum / LV_SIZE), 1.2); // metres: weak lift small dots, cores bigger (Jay: what was the size at 600 fpm is now 1500 fpm's)
    }
    lvGeo.attributes.position.needsUpdate = true; lvGeo.attributes.color.needsUpdate = true; lvGeo.attributes.size.needsUpdate = true; lvGeo.attributes.alpha.needsUpdate = true;
  }

  $('btnDevFinal').addEventListener('click', () => { pauseMenu.hidden = true; skipToFinal(); });
  $('btnDevFinal2').addEventListener('click', () => { if (state === 'loading') return; initAudio(); skipToFinal(); });
  [['therm', 'liftTherm'], ['ridge', 'liftRidge']].forEach(([k, sk]) => {
    devOpt[k] = store.get(sk) === '1';
    const els = document.querySelectorAll('input[data-lift="' + k + '"]');
    els.forEach(el => { el.checked = devOpt[k]; el.addEventListener('change', () => { devOpt[k] = el.checked; store.set(sk, el.checked ? '1' : '0'); els.forEach(e => { e.checked = el.checked; }); lvOn = false; }); });
  });
