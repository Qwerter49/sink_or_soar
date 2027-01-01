/* Dev tools (pause menu): skip to final approach, and show the lift as particles (thermals and ridge lift, separately).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: util/util.js, app/shared.js, world/engine-world.js, sim/wind.js, ui/scoreboard-ui.js, sim/flight-state.js, config/gliders.js, render/glider-model.js (poseAtOnce),
     app/run-state.js, render/camera.js, ui/hud.js, input/input-state.js, modes/xc.js, world/cloud-base.js, sim/free-score.js,
     ui/menus.js, audio/audio.js, THREE (three.js r128, loaded from index.html).
   Used by: world/ridge-lift.js, world/worlds/lookout.js, world/worlds/hensons.js, sim/launch.js, ui/scoreboard-ui.js, app/main-loop.js.
*/
'use strict';
/* ---------- Dev tools ---------- */
// worlds add their ridge, false-thermal and cloud-thermal lift here while liftAt runs, so the viewer can tell them apart. edge: how close to a
// thermal's edge the point was, 0..1 (a Full day: src/sim/day-lift.js)
SW.liftDbg = { ridge: 0, false: 0, cloud: 0, edge: 0 };
/* Lift viewer switches (Show thermals / Show ridge lift). They are on the DEV screen only, off until switched on there, and saved
   (liftTherm / liftRidge). The lift is drawn only while dev mode is on. */
const devOpt = { therm: false, ridge: false };
const liftDevOn = () => document.body.classList.contains('dev');
/* Lift split into [real thermal, ridge, false thermal, cloud thermal] parts at p (m/s). */
function liftParts(p) {
  const D = SW.liftDbg;
  D.ridge = 0;
  D.false = 0;
  D.cloud = 0;
  const L = E.liftAt(p);
  return [L - D.ridge - D.false - D.cloud, D.ridge, D.false, D.cloud];
}

/* Skip to final: put the glider prone, about 65 ft up and 150 m out from a landing spot, on the world's final approach (else into the wind), at trim speed. */
const FLAT_AT = [
  [40, 0],
  [-40, 0],
  [0, 40],
  [0, -40],
  [28, 28],
  [-28, -28]
]; // m from the spot: the ground there must be within 2 m of the spot's height
function findLandingSpot() {
  const w = E.world;
  if (w.lz) return Object.assign({}, w.lz);
  const st = w.start,
    r = U.makeRand(7);
  let best = null,
    bd = 1e9;
  for (let k = 0; k < 1500; k++) {
    const x = st.x + (r() - 0.5) * 7000,
      z = st.z + (r() - 0.5) * 7000,
      g = E.groundAt(x, z);
    const flat = FLAT_AT.every(([dx, dz]) => Math.abs(E.groundAt(x + dx, z + dz) - g) <= 2);
    if (!flat || E.treeClear(new V3(x, g + 3, z)) < 12) continue;
    const d = Math.hypot(x - st.x, z - st.z) + (g - E.gridH(st.x, st.z)) * -0.5; // prefer near the start and low (the valley)
    if (d < bd) {
      bd = d;
      best = { x, z };
    }
  }
  return best || { x: st.x, z: st.z };
}
/* The DEV starts skip the ramp. freshRun: a fresh run (score, gates, launch state), without the aerotow a free flight may be set to.
   placeFlying: then put the glider in the air at x, y, z, prone at trim speed, flying along h (a level direction, length 1). */
function freshRun() {
  const was = SW._towing;
  SW._towing = true;
  try {
    beginCountdown();
  } finally {
    SW._towing = was;
  }
}
// The glider's attitude flying level along h, nose 4 degrees down.
const levelAlong = h => new THREE.Euler(-4 * DEG, Math.atan2(-h.x, -h.z), 0, 'YXZ');
function placeFlying(h, x, y, z) {
  S.heading.copy(h);
  S.pos.set(x, y, z);
  S.q.setFromEuler(levelAlong(h));
  S.vdir.copy(h);
  S.v = S.prevV = GL.vTrim || 15;
  S.airT = 30;
  steadyFlight();
  poseAtOnce();
  state = 'flying';
  snapCamera();
}
// No stall, spin, dive or held speed left over from before.
function steadyFlight() {
  S.vHold = S.spin = S.diveT = 0;
  S.stalled = false;
  S.upright = staysUpright();
}
const FINAL_OUT = 150;
function skipToFinal() {
  const spot = findLandingSpot(),
    W = SW.wind.mean(E.groundAt(spot.x, spot.z) + 20, {}); // (the steady wind, not a passing gust)
  const cmp = E.world.wind && typeof E.world.wind.compass === 'number' ? E.world.wind.compass : 0,
    st = E.world.start; // compass bearing of the start heading
  let h;
  if (typeof spot.hx === 'number') {
    // the world gives the final's line (e.g. the field's long axis): fly it into the wind
    h = new V3(spot.hx, 0, spot.hz).normalize();
    if (W.speed > 0.3 && h.x * W.x + h.z * W.z > 0) h.negate(); // from whichever end is downwind; calm: the world's default end
  } else if (typeof spot.from === 'number') {
    // the world names the final approach: fly in FROM that compass bearing
    const a = (spot.from + 180 - cmp) * DEG,
      f = new V3(st.dx, 0, st.dz).normalize(); // turn the start heading clockwise by a
    h = new V3(f.x * Math.cos(a) - f.z * Math.sin(a), 0, f.z * Math.cos(a) + f.x * Math.sin(a));
  } else h = W.speed > 0.5 ? new V3(-W.x, 0, -W.z).normalize() : new V3(spot.x - st.x, 0, spot.z - st.z).normalize(); // land into the wind
  if (!(h.lengthSq() > 0)) h.set(0, 0, -1);
  freshRun();
  const out = spot.out || FINAL_OUT,
    hgt = spot.hgt || 20;
  const x = spot.x - h.x * out,
    z = spot.z - h.z * out,
    gs = E.groundAt(spot.x, spot.z);
  placeFlying(h, x, Math.max(gs + 1.9 + hgt, E.groundAt(x, z) + 1.9 + 12), z); // hgt (default 20 m) over the landing spot (at least 12 m over the ground here)
  showFlash(staysUpright() ? 'FINAL' : 'FINAL · TAP TO GO UPRIGHT', 'trick');
}

/* Airborne starts: begin the flight already flying, 1000, 2000 or 7500 ft over launch or just under cloud base there (a little out in front of
     it, heading out the launch direction) or 3000 ft over the landing zone (into the wind), prone at trim speed. Works on any world:
     launch = the world's start, LZ = the world's lz or the landing spot skip-to-final finds.
     7500 ft is about 2,300 ft over the cloud tops, for looking down on them: there the tug heads so that your shadow crosses the nearest
     cloud below. Let go and come down to within 1,500 ft of it to see the pilot's glory round the shadow (render/glory.js). */
const FT = 0.3048,
  OVER_LAUNCH = { l1000: 1000, l2000: 2000, l7500: 7500 }; // ft
/* The heading h, straight and level from p (V3) at the tow speed, that takes your shadow over the grown cloud below it can reach first, and after
     how many seconds t; null when there is none. The clouds drift with the wind at their height, you with the wind at yours. */
function towToCloud(p) {
  const MID = 150, // m over cloud base: about where the shadow falls on a cloud
    base = E.world.cloudBase,
    down = (p.y - base - MID) / SUN_DIR.y; // m along the sun's rays from the glider to there
  if (!base || !(down > 0)) return null;
  const shadow = p.clone().addScaledVector(SUN_DIR, -down),
    here = windAt(p.y, {}, true),
    there = windAt(base, {}, true),
    drift = new V3(there.x - here.x, 0, there.z - here.z), // of the clouds, as seen from the glider
    to = new V3();
  let best = null,
    soonest = 180; // s: a cloud farther off has faded by then
  for (const { mesh, mat } of E.puffSets) {
    const ball = mesh.geometry.boundingSphere;
    if (mat.opacity < 0.6 || ball.radius > 1500) continue; // (too young or nearly gone; a cloud street is many clouds in one)
    mesh.updateWorldMatrix(true, false);
    to.copy(ball.center).applyMatrix4(mesh.matrixWorld).sub(shadow).setY(0);
    // the time it takes to meet it: |to + drift t| = tow speed x t, by going back and forth between the two sides
    let t = 0;
    for (let i = 0; i < 12; i++) t = Math.hypot(to.x + drift.x * t, to.z + drift.z * t) / TOW.v;
    if (!(t < soonest)) continue;
    soonest = t;
    best = to.clone().addScaledVector(drift, t);
  }
  return best && best.lengthSq() > 1 ? { h: best.normalize(), t: soonest } : null;
}
function covenantTP() {
  // the 'COVENANT COLLEGE' turnpoint of any of this world's cross-country tasks
  const w = E.world || SW.worlds[worldKey]; // (phones before the first launch: the site's summary)
  for (const t of Object.values(w.xcTasks || {})) {
    if (t && Array.isArray(t.tps)) {
      const p = t.tps.find(q => q && /COVENANT/i.test(q.name || ''));
      if (p) return p;
    }
  }
  return null;
}
/* Control trace: dev-only recorder of the bar and how the glider answers. In the browser
     console: SW.ctlTrace.on = true, fly, then copy(SW.ctlTrace.dump()). Off by default; when off it costs one test a frame.
     tests/controls.cjs records the same columns headless and compares them with tests/golden/controls.json. */
SW.ctlTrace = {
  on: false,
  max: 6000,
  buf: [],
  cols: ['t', 'pitchIn', 'rollIn', 'bank', 'gamma', 'v', 'vy', 'x', 'y', 'z'],
  row() {
    axes();
    const r4 = x => Math.round(x * 1e4) / 1e4;
    return [
      S.airT,
      input.pitch,
      input.roll,
      Math.atan2(-_r.y, _u.y) / DEG,
      Math.asin(clamp(_f.y, -1, 1)) / DEG,
      S.v,
      S.vel.y,
      S.pos.x,
      S.pos.y,
      S.pos.z
    ].map(r4);
  },
  rec() {
    if (!this.on || state !== 'flying') return;
    this.buf.push(this.row());
    if (this.buf.length > this.max) this.buf.shift();
  },
  clear() {
    this.buf = [];
  },
  dump() {
    return JSON.stringify({ cols: this.cols, build: window.SW_BUILD && SW_BUILD.n, glider: GL.key, rows: this.buf });
  }
};
function startAirborne(where) {
  const st = E.world.start,
    overLZ = where === 'lz',
    cov = where === 'cov',
    atBase = where === 'base' || cov,
    ft = overLZ ? 3000 : OVER_LAUNCH[where];
  const cb = (SW.xc.task && SW.xc.task.base) || SW.cloudBase(E.world.key); // cloud base (m, world height): the day's task base, else the world's
  let x, z, base, h;
  if (overLZ) {
    const spot = findLandingSpot(),
      W = SW.wind.mean(E.groundAt(spot.x, spot.z) + 20, {});
    x = spot.x;
    z = spot.z;
    base = E.groundAt(x, z);
    h = W.speed > 0.5 ? new V3(-W.x, 0, -W.z).normalize() : new V3(st.x - x, 0, st.z - z).normalize(); // into the wind (calm: toward launch)
  } else if (cov) {
    // Covenant College (Lookout): the cross-country turnpoint in the ridge lift in front of Carter Hall
    const tp = covenantTP();
    if (!tp) {
      showFlash('NO COVENANT ON THIS MAP', 'trick');
      return;
    }
    h = new V3(st.dx, 0, st.dz).normalize();
    x = tp.x;
    z = tp.z;
    base = E.groundAt(x, z); // facing out from the ridge, like launch
  } else {
    h = new V3(st.dx, 0, st.dz).normalize();
    base = E.gridH(st.x, st.z);
    x = st.x + h.x * 150;
    z = st.z + h.z * 150; // 150 m out from launch, height counted from launch
  }
  if (!(h.lengthSq() > 0)) h.set(0, 0, -1);
  freshRun();
  if (where === 'l7500') {
    E.update(0, 0.6); // (freshRun rolled the day's wind: this builds its clouds and puts them where they are)
    const p = new V3(x, base + ft * FT, z);
    let cloud = towToCloud(p);
    // With a long way to go, start up to 800 m nearer: from this high that is still over launch, and the cloud may be gone a minute later.
    if (cloud && cloud.t > 25) cloud = towToCloud(p.addScaledVector(cloud.h, Math.min((cloud.t - 25) * TOW.v, 800))) || cloud;
    if (cloud) ({ h, x, z } = { h: cloud.h, x: p.x, z: p.z });
  }
  placeFlying(h, x, Math.max(atBase ? cb - 30 : base + ft * FT, E.groundAt(x, z) + 30), z); // cloud base: 30 m (100 ft) under it
  towStart(h); // on tow behind the Dragonfly until a tap releases
  showFlash(
    'ON TOW · ' +
      (atBase ? 'CLOUD BASE OVER ' + (cov ? 'COVENANT' : 'LAUNCH') : ft + ' FT OVER ' + (overLZ ? 'LZ' : 'LAUNCH')) +
      ' · PRESS RELEASE TO LET GO',
    'trick'
  );
}

/* Aerotow: the airborne dev starts begin on tow behind a Moyes Dragonfly tug, 60 m of rope, the tug a little low.
     The tug flies straight and level at 30 mph through the air; the glider is held on the rope (its own flight model does not steer it)
     until a tap releases (launch.js launchTap). After release the tug turns away and goes down, and is gone after 40 s. */
// Tug height: the horizon is at the pilot's eye, which hangs 1.3 m under the keel (ownEye), so the tug flies 2.4 m BELOW the
// glider's keel (up): eye level then crosses the tug at its cockpit, about 1.1 m above its wheels and 0.8 m under its wing. Same for every
// glider. v: tow speed (m/s), rope: its length (m), after: seconds since the release.
const TOW = (SW.tow = { on: false, v: 13.4, rope: 60, up: -2.4, h: new V3(), tug: null, line: null, after: 0 });
function buildTug() {
  const g = new THREE.Group(),
    m = c => new THREE.MeshLambertMaterial({ color: c }),
    white = m(0xf4f4f0),
    yel = m(0xf2c230),
    dark = m(0x333333);
  const bx = (w, h, d, x, y, z, mt) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mt);
    o.position.set(x, y, z);
    g.add(o);
    return o;
  };
  bx(9.8, 0.12, 1.5, 0, 1.9, 0.1, white); // high wing (forward is -z)
  bx(0.8, 0.9, 2.1, 0, 0.75, -0.7, yel); // open cockpit pod
  bx(0.08, 0.08, 4.6, 0, 1.35, 2.5, white); // tail boom
  bx(3.0, 0.05, 0.8, 0, 1.35, 4.6, white);
  bx(0.05, 1.1, 0.9, 0, 1.9, 4.6, yel); // tailplane and fin
  for (const sx of [-1, 1]) {
    const st = bx(2.4, 0.05, 0.05, sx * 1.4, 1.3, -0.1, dark);
    st.rotation.z = sx * 0.54;
  } // wing struts
  bx(1.6, 0.05, 0.05, 0, 0.25, -0.6, dark); // landing gear axle
  const prop = new THREE.Group();
  prop.position.set(0, 1.35, 0.45);
  g.add(prop); // pusher prop behind the wing root
  const bl = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 0.04), dark);
  prop.add(bl);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.85, 20),
    new THREE.MeshBasicMaterial({ color: 0x888888, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
  );
  prop.add(disc);
  g.userData.prop = prop;
  g.visible = false;
  scene.add(g);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xffffff }));
  line.frustumCulled = false;
  line.visible = false;
  scene.add(line);
  TOW.tug = g;
  TOW.line = line;
}
const towGap = () => Math.sqrt(TOW.rope * TOW.rope - TOW.up * TOW.up); // m along the ground between tug and glider
function towStart(h) {
  if (!TOW.tug) buildTug();
  TOW.h.copy(h);
  TOW.on = true;
  TOW.after = 0;
  TOW.tug.position.copy(S.pos).addScaledVector(h, towGap());
  TOW.tug.position.y += TOW.up;
  TOW.tug.rotation.set(0, Math.atan2(-h.x, -h.z), 0);
  TOW.tug.visible = true;
  TOW.line.visible = true;
  towHold();
}
const _tw = {};
function towHold() {
  // the glider on the end of the rope, level, at the tow speed
  S.pos.copy(TOW.tug.position).addScaledVector(TOW.h, -towGap());
  S.pos.y -= TOW.up;
  S.heading.copy(TOW.h);
  S.vdir.copy(TOW.h);
  S.q.setFromEuler(levelAlong(TOW.h));
  windAt(S.pos.y, _tw);
  S.vel.set(TOW.h.x * TOW.v + (_tw.x || 0), 0, TOW.h.z * TOW.v + (_tw.z || 0));
  S.v = S.prevV = TOW.v;
  steadyFlight();
  S.loopAcc = S.rollAcc = 0;
}
function towRelease() {
  if (!TOW.on) return;
  TOW.on = false;
  TOW.after = 0;
  TOW.line.visible = false;
  ffReset(); // free-flight points (height gained, distance, airtime) count from the release, not from the ramp
  showFlash('RELEASED', 'trick');
}
TOW.release = towRelease;
/* main-loop.js calls this right after each flight step */
SW.towStep = dt => {
  if (!TOW.on) return;
  if (state !== 'flying') {
    TOW.on = false;
    return;
  }
  windAt(TOW.tug.position.y, _tw);
  TOW.tug.position.x += TOW.h.x * TOW.v * dt + (_tw.x || 0) * dt;
  TOW.tug.position.z += TOW.h.z * TOW.v * dt + (_tw.z || 0) * dt;
  towHold();
};
function towFrame(dt) {
  // the tug and rope each frame (also after release)
  if (!TOW.tug || !TOW.tug.visible) return;
  const g = TOW.tug,
    gone = state !== 'flying' && state !== 'paused' && state !== 'finished';
  if (gone || (!TOW.on && TOW.after > 40)) {
    g.visible = false;
    TOW.line.visible = false;
    TOW.on = false;
    return;
  }
  g.userData.prop.rotation.z += dt * 60;
  if (!TOW.on) {
    // free of the glider: bank away to the left and descend (tugs turn left)
    TOW.after += dt;
    const turn = Math.min(1, TOW.after / 3) * 0.25 * dt;
    g.rotation.y += turn;
    g.rotation.z = 0.35 * Math.min(1, TOW.after / 3);
    const fx = -Math.sin(g.rotation.y),
      fz = -Math.cos(g.rotation.y);
    g.position.x += fx * TOW.v * 1.3 * dt;
    g.position.z += fz * TOW.v * 1.3 * dt;
    g.position.y -= 2.5 * dt * Math.min(1, TOW.after / 3);
    return;
  }
  // the rope, from the tug's tail to the glider
  const rope = TOW.line.geometry.attributes.position;
  rope.setXYZ(0, g.position.x - TOW.h.x * 4.7, g.position.y + 1.3, g.position.z - TOW.h.z * 4.7);
  rope.setXYZ(1, S.pos.x, S.pos.y, S.pos.z);
  rope.needsUpdate = true;
}
document.querySelectorAll('button[data-air]').forEach(b =>
  b.addEventListener('click', () => {
    if (state === 'loading') return;
    if (b.dataset.air === 'cov' && !covenantTP()) {
      const t = b.textContent;
      b.textContent = 'NOT ON THIS MAP';
      setTimeout(() => {
        b.textContent = t;
      }, 1500);
      return;
    } // (Lookout only)
    $('devScreen').hidden = true;
    pauseMenu.hidden = true;
    initAudio();
    ensureWorld(
      () => startAirborne(b.dataset.air),
      () => (menu.hidden = false)
    ); // (the site may not be loaded yet)
  })
);

// The scene of a great flying day (src/scenes/great-day.js), from the DEV screen's SCENES row
$('btnGreatDay').addEventListener('click', () => {
  if (state === 'loading') return;
  $('devScreen').hidden = true;
  initAudio();
  SW.greatDay.open();
});

/* Lift viewer: particles that drift with the wind and rise with the lift, kept where the lift is, coloured by strength only
     (blue weak .. red 1500 fpm). Strong lift stands out from weak: particles are placed
     with a chance that grows with the lift there (so a core holds many times more than the thermal's edge), rise faster than linearly
     with it, and are drawn bigger the stronger it is. */
const LV_N = 2400,
  LV_BOX = 420,
  LV_LO = 200,
  LV_HI = 260,
  LV_MAX = 4,
  LV_SIZE = 10; // LV_MAX m/s = full density; LV_SIZE m/s = full size
const LV_STOPS = [
  [0, 0x2a5cff],
  [1, 0x19c8ff],
  [2, 0x2ee86a],
  [3.5, 0xffe81a],
  [5, 0xff8a10],
  [7.6, 0xff1e1e]
]; // m/s: 0, 200, 400, 700, 1000, 1500 fpm
const _lc = new THREE.Color(),
  _lc2 = new THREE.Color();
function lvColor(w, out, j) {
  let k = 1;
  while (k < LV_STOPS.length - 1 && w > LV_STOPS[k][0]) k++;
  const [a, ca] = LV_STOPS[k - 1],
    [b, cb] = LV_STOPS[k],
    f = clamp((w - a) / (b - a), 0, 1);
  _lc.setHex(ca).lerp(_lc2.setHex(cb), f);
  out[j] = _lc.r;
  out[j + 1] = _lc.g;
  out[j + 2] = _lc.b;
}
const lvPos = new Float32Array(LV_N * 3),
  lvCol = new Float32Array(LV_N * 3),
  lvSize = new Float32Array(LV_N),
  lvA = new Float32Array(LV_N),
  lvLift = new Float32Array(LV_N * 4),
  lvAge = new Float32Array(LV_N);
const lvGeo = new THREE.BufferGeometry();
lvGeo.setAttribute('position', new THREE.BufferAttribute(lvPos, 3));
lvGeo.setAttribute('color', new THREE.BufferAttribute(lvCol, 3));
lvGeo.setAttribute('size', new THREE.BufferAttribute(lvSize, 1));
lvGeo.setAttribute('alpha', new THREE.BufferAttribute(lvA, 1));
const lvMat = new THREE.ShaderMaterial({
  // points with their own size (world metres, shrinking with distance) and a soft round edge; the logdepthbuf chunks are needed because the renderer uses a logarithmic depth buffer (without them every particle in front of terrain failed the depth test)
  uniforms: { uScale: { value: 400 } },
  transparent: true,
  depthWrite: false,
  vertexColors: true, // normal blending so the colour scale reads true (additive turned overlaps white)
  vertexShader:
    'attribute float size; attribute float alpha; uniform float uScale; varying vec3 vC; varying float vA;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(1.5, size * uScale / -mv.z); gl_Position = projectionMatrix * mv;\n#include <logdepthbuf_vertex>\n}',
  fragmentShader:
    'varying vec3 vC; varying float vA;\n#include <logdepthbuf_pars_fragment>\nvoid main(){\n#include <logdepthbuf_fragment>\nvec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(vC, vA * (1.0 - r * r)); }'
});
/* Ultra lights the scene in high dynamic range and lays its clouds over the finished picture: there the dots would come out pale and vanish
   behind any cloud. So on Ultra they are drawn last, with its labels, in the same colours as on High (SW.ultra.over, render/ultra/post.js), and
   find out themselves whether the ground, a tree or a glider stands in front of them. Clouds do not hide them. */
const LV_PLAIN = { vert: lvMat.vertexShader, frag: lvMat.fragmentShader };
let lvUltra = false;
function lvSetUltra(on) {
  lvUltra = on;
  if (on) Object.assign(lvMat.uniforms, SW.ultra.over.uniforms);
  lvMat.vertexShader = on
    ? LV_PLAIN.vert
        .replace('void main(){', 'varying float vZ;\nvoid main(){')
        .replace('gl_Position = projectionMatrix * mv;', 'gl_Position = projectionMatrix * mv; vZ = -mv.z;')
    : LV_PLAIN.vert;
  lvMat.fragmentShader = on
    ? LV_PLAIN.frag.replace(
        'void main(){',
        'uniform sampler2D tDepth; uniform float uFar; uniform vec2 uPx; varying float vZ;\nvoid main(){\nif (vZ > pow(uFar + 1.0, texture2D(tDepth, gl_FragCoord.xy * uPx).r) - 1.0) discard;'
      )
    : LV_PLAIN.frag;
  lvMat.depthTest = !on;
  lvMat.needsUpdate = true;
  lvPts.layers.set(on ? SW.ultra.over.layer : 0);
}
const lvPts = new THREE.Points(lvGeo, lvMat);
lvPts.frustumCulled = false;
lvPts.visible = false;
scene.add(lvPts);
const _lp = new V3(),
  _lw2 = {};
let lvRR = 0,
  lvOn = false;
const shownOf = (t, r, f, c) => (devOpt.therm ? Math.max(0, t) + Math.max(0, f) + Math.max(0, c) : 0) + (devOpt.ridge ? Math.max(0, r) : 0);
const shown = i => shownOf(lvLift[i * 4], lvLift[i * 4 + 1], lvLift[i * 4 + 2], lvLift[i * 4 + 3]);
const keepP = v => (v < 0.25 ? 0 : 0.03 + 0.97 * Math.pow(Math.min(1, v / LV_MAX), 1.6)); // chance a spot keeps a particle: density grows with lift
function lvSpawn(i) {
  // random spots, each kept with chance keepP(lift); if none is kept, the strongest one tried
  let best = -1,
    at = null, // where, and its lift parts
    lift = null;
  for (let k = 0; k < 8; k++) {
    const C = lvC();
    _lp.set(C.x + (Math.random() - 0.5) * 2 * LV_BOX, 0, C.z + (Math.random() - 0.5) * 2 * LV_BOX);
    const g = E.groundAt(_lp.x, _lp.z);
    _lp.y = Math.max(g + 5, C.y - LV_LO + Math.random() * (LV_LO + LV_HI));
    const [t, r, f, c] = liftParts(_lp),
      v = shownOf(t, r, f, c),
      keep = Math.random() < keepP(v);
    if (v > best || keep) {
      best = v;
      at = [_lp.x, _lp.y, _lp.z];
      lift = [t, r, f, c];
    }
    if (keep) break;
  }
  lvPos.set(at, i * 3);
  lvLift.set(lift, i * 4);
  lvAge[i] = 0;
}
// Centred on you, or on the pilot you are watching (src/modes/spectate.js)
const lvC = () => (WATCH.on ? watchFocus() : S.pos);
function updateLiftViewer(dt) {
  towFrame(dt); // (the aerotow tug, above)
  const on = liftDevOn() && (devOpt.therm || devOpt.ridge) && state !== 'menu' && state !== 'loading';
  lvPts.visible = on;
  if (!on) {
    lvOn = false;
    return;
  }
  const ultra = !!(SW.ultra && SW.ultra.on);
  if (ultra !== lvUltra) lvSetUltra(ultra);
  if (!lvOn) {
    for (let i = 0; i < LV_N; i++) lvSpawn(i);
    lvOn = true;
  }
  lvMat.uniforms.uScale.value = E.renderer.domElement.height / (2 * Math.tan((camera.fov * DEG) / 2));
  for (let k = 0; k < 240; k++) {
    // refresh the lift under a slice of the particles each frame; weak spots give theirs up
    const i = lvRR;
    lvRR = (lvRR + 1) % LV_N;
    _lp.set(lvPos[i * 3], lvPos[i * 3 + 1], lvPos[i * 3 + 2]);
    lvLift.set(liftParts(_lp), i * 4);
    if (Math.random() > keepP(shown(i)) * 1.5 + 0.1) lvSpawn(i);
  }
  const C = lvC();
  for (let i = 0; i < LV_N; i++) {
    const j = i * 3,
      y = lvPos[j + 1];
    windAt(y, _lw2);
    const up = shown(i);
    lvPos[j] += _lw2.x * dt;
    lvPos[j + 2] += _lw2.z * dt;
    lvPos[j + 1] += up * (2 + 0.9 * up) * dt; // rises faster than the air, more so the stronger it is (1 m/s x2.9, 4 m/s x5.6)
    lvAge[i] += dt;
    if (
      Math.abs(lvPos[j] - C.x) > LV_BOX ||
      Math.abs(lvPos[j + 2] - C.z) > LV_BOX ||
      y > C.y + LV_HI ||
      y < C.y - LV_LO - 50 ||
      lvAge[i] > 40
    )
      lvSpawn(i);
    const tt = devOpt.therm ? Math.max(0, lvLift[i * 4]) : 0,
      rr = devOpt.ridge ? Math.max(0, lvLift[i * 4 + 1]) : 0,
      ff = devOpt.therm ? Math.max(0, lvLift[i * 4 + 2]) : 0,
      cc = devOpt.therm ? Math.max(0, lvLift[i * 4 + 3]) : 0,
      sum = tt + rr + ff + cc;
    // One colour scale for all lift, by strength: blue weak, cyan, green, yellow, orange, red at 1500 fpm and up
    lvColor(sum, lvCol, j);
    lvA[i] = U.smooth(0.15, 0.5, sum) * (0.45 + 0.5 * Math.min(1, sum / 4));
    lvSize[i] = 2.5 + 9.5 * Math.pow(Math.min(1, sum / LV_SIZE), 1.2); // metres: weak lift small dots, cores bigger
  }
  for (const k of ['position', 'color', 'size', 'alpha']) lvGeo.attributes[k].needsUpdate = true;
}

$('btnDevFinal').addEventListener('click', () => {
  pauseMenu.hidden = true;
  skipToFinal();
});
$('btnDevFinal2').addEventListener('click', () => {
  if (state === 'loading') return;
  initAudio();
  ensureWorld(skipToFinal, () => (menu.hidden = false)); // (the site may not be loaded yet)
});
[
  ['therm', 'liftTherm'],
  ['ridge', 'liftRidge']
].forEach(([k, sk]) => {
  devOpt[k] = store.get(sk) === '1';
  const el = document.querySelector('input[data-lift="' + k + '"]');
  el.checked = devOpt[k];
  el.addEventListener('change', () => {
    devOpt[k] = el.checked;
    store.set(sk, el.checked ? '1' : '0');
    lvOn = false;
  });
});
