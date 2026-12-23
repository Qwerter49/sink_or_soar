/* Spectator mode: follow another pilot's flight without flying it. The first step toward AFK flying.
   WATCH (gate bar) or V, in cross-country with the other pilots: from the start (you sit out and the day runs on), in the air (your glider
   waits where it is while your race clock runs on) or just after you land (the result waits until you come back).
   While watching: ◀ ▶ (or the arrow keys, A/D, [ ]) pick a pilot, AUTO follows the race leader, BACK / V / Esc goes back to your glider.
   5x / 10x and the camera button work as usual (CAM: chase or the pilot's own view). Drag looks around the pilot.
   A dev option: offered only with DEV > Watch other pilots ticked (off by default). Players see no button, and V does nothing.
   FREE (G): no pilot, a free camera flying anywhere over the map ("like the analysis but godmode controls"):
   arrows / WASD fly along the view, drag the mouse to look, Q / E (PageDown / PageUp) down / up, wheel = speed (starts at 400 m/s, 10..6000; the owner: "way too slow"), Shift = 5x.
   Every pilot in the air leaves a trail of their flight path while watching (from r.path, every 2 s of the day, plus where they are now).
   State lives in WATCH (src/app/run-state.js); state === 'watch' while on. Loads after the camera, HUD and menus (shared global scope).
   Uses: app/shared.js, util/util.js, app/run-state.js, modes/xc.js, modes/rivals.js, sim/flight-state.js, input/input-state.js,
     ui/hud.js, render/camera.js, ui/menus.js, render/glider-model.js, ui/settings.js, config/gliders.js,
     THREE (three.js r128, loaded from index.html).
   Used by: dev/dev-tools.js, app/main-loop.js.
*/
'use strict';
const wEl = { box: $('watchBox'), btn: $('btnWatch'), name: $('wName'), l1: $('wLine1'), l2: $('wLine2'), auto: $('wAuto') };
const wCam = { pos: new V3(), dir: new V3(0, 0, -1), up: new V3(0, 1, 0), vz: 0, lastY: null, snap: true },
  _wp = new V3(),
  _wl = new V3(),
  _wd = new V3();
const W_AIR = r => r.mode !== 'down' && r.mode !== 'out' && r.mode !== 'wait' && r.mode !== 'walk' && r.mode !== 'run';
const W_MODE = {
  wait: 'WAITING TO LAUNCH',
  walk: 'WALKING UP THE RAMP',
  run: 'LAUNCHING',
  circle: 'CLIMBING',
  glide: 'GLIDING',
  go: 'GLIDING TO A THERMAL',
  soar: 'RIDGE SOARING',
  land: 'LANDING IN GOAL',
  down: 'LANDED',
  out: 'LANDED OUT'
};
const W_STYLE = { racer: 'racer', gambler: 'gambler', cautious: 'cautious', ridge: 'ridge runner', follower: 'follower' };
/* The DEV screen switch, saved as 'devWatch'. It counts while the DEV screen can be reached: in dev mode, and always on a DEV build (a plain
   build number, src/app/version.js), so a tick left over from dev mode shows a player nothing. To give WATCH back
   to every player, make watchAllowed return true (and put V back into src/ui/howto.js and the README's key list). */
const watchBox = $('optWatch');
watchBox.checked = store.get('devWatch') === '1';
watchBox.addEventListener('change', () => store.set('devWatch', watchBox.checked ? '1' : '0'));
const watchAllowed = () => watchBox.checked && (document.body.classList.contains('dev') || typeof SW_BUILD.n === 'number');
const watchable = () => watchAllowed() && SW.FEAT.watch && xcMode() && !!SW.xc.task && !SW.xc.task.solo && SW.rivals.list.length > 0;
const afterFlight = () => state === 'landed' || (state === 'crashed' && S.airT > 0); // (not a blown launch: that puts you back on the ramp)
const canWatch = () => watchable() && (state === 'ready' || state === 'flying' || afterFlight());
const watched = () => SW.rivals.list[WATCH.i] || SW.rivals.list[0];
const youDist = () => (WATCH.from === 'ready' ? 0 : SW.xc.distance(S.pos));
function leader() {
  // best placed pilot still in the air (else the best placed one)
  const st = SW.rivals.standings(youDist(), SW.xc.reachedGoal ? SW.xc.goalTime : 0).filter(q => !q.you),
    L = SW.rivals.list;
  const row =
    st.find(q => {
      const r = L.find(p => p.name === q.name);
      return r && W_AIR(r);
    }) || st[0];
  const i = row ? L.findIndex(p => p.name === row.name) : -1;
  if (i >= 0) return i;
  const air = L.findIndex(W_AIR);
  return air >= 0 ? air : 0; // (nobody launched yet: the first one in the air, else the first in the queue)
}
function pick(i, snap) {
  const n = SW.rivals.list.length;
  WATCH.i = ((i % n) + n) % n;
  wCam.lastY = null;
  wCam.vz = 0;
  if (snap) wCam.snap = true;
  WATCH.leadT = 0;
}
function startWatch() {
  if (WATCH.on || !canWatch()) return;
  WATCH.on = true;
  WATCH.from = state;
  WATCH.started = SW.xc.started;
  WATCH.leadT = 0;
  if (state === 'ready') WATCH.dayOn = true; // sitting out: the day's clock starts now and keeps running when you come back to the ramp
  state = 'watch';
  document.body.classList.add('watching');
  WATCH.free = false;
  $('wFree').classList.remove('on');
  camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0;
  pick(WATCH.auto ? leader() : WATCH.i, true);
  showFlash(`WATCHING ${watched().name}`, false);
}
function stopWatch() {
  if (!WATCH.on) return;
  if (WATCH.free) setFree(false);
  WATCH.on = false;
  document.body.classList.remove('watching');
  SW.rivals.focus = null;
  SW.xc.started = WATCH.started; // your own start (updateXC sets it again when your clock reaches it)
  state = WATCH.from;
  camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0;
  snapCamera();
  const p = WATCH.pending;
  WATCH.pending = null;
  if (p) showResult(p[0], p[1]); // you had landed: the result screen you skipped
}
/* One sim step while watching (inside the sim-speed loop). Your glider waits: no physics. The day clock (rivalT) runs in the main loop;
     your own clock runs with it unless you have already landed, and the race start opens for the pilots on time. */
function watchStep(dt) {
  if (WATCH.from === 'ready' || WATCH.from === 'flying') elapsed += dt;
  SW.xc.started = WATCH.started || rivalT >= SW.xc.START_T;
}
function watchFocus() {
  return WATCH.free ? camera.position : watched().mesh.position;
}
// Chase camera behind the pilot (or the pilot's own view in helmet mode), smoothed so circling doesn't whip it around.
function watchCamera(dt) {
  if (WATCH.free) {
    freeCamera();
    return;
  }
  const r = watched();
  SW.rivals.focus = r; // (drawn smoothly: rivals.js smoothPose)
  const p = r.mesh.position,
    k = dt > 0 ? 1 - Math.exp(-dt * 3) : 0;
  if (wCam.lastY !== null && dt > 0) wCam.vz = lerp(wCam.vz, (p.y - wCam.lastY) / dt, 1 - Math.exp(-dt * 1.5)); // (vario, ~1 s smoothing)
  wCam.lastY = p.y;
  {
    const yw = SW.rivals.drawYaw(r);
    _wd.set(-Math.sin(yw), 0, -Math.cos(yw));
  } // heading as drawn (forward = -Z)
  updateLook(dt);
  {
    const nw = !SW.FEAT.logDepth && camMode !== 'helmet' ? 1 : 0.3;
    if (camera.near !== nw) {
      camera.near = nw;
      camera.updateProjectionMatrix();
    }
  } // (as updateCamera)
  if (camMode === 'helmet') {
    // the pilot's view: at the head, looking along the heading, rolled with the wing; their glider hidden
    camera.position.copy(p).addScaledVector(_wd, -0.4);
    camera.position.y += 0.4;
    _wl.copy(_wd).applyAxisAngle(wCam.up.set(0, 1, 0), -camLook.yawS);
    _wl.y = Math.sin(camLook.pitS) - 0.15;
    wCam.up.set(0, 1, 0).applyAxisAngle(_wd, -r.bank * 0.8);
    camera.up.copy(wCam.up);
    camera.lookAt(_wp.copy(camera.position).add(_wl));
    r.mesh.visible = false;
    wCam.snap = true; // (the rivals' update shows it again every frame)
  } else {
    const air = W_AIR(r),
      back = air ? 14 : 10,
      up = air ? 4 : 3;
    if (wCam.snap) {
      wCam.dir.copy(_wd);
      wCam.snap = false;
    } else wCam.dir.lerp(_wd, 1 - Math.exp(-dt * (r.mode === 'circle' ? 0.9 : 2))).normalize();
    _wp.copy(p).addScaledVector(wCam.dir, -back);
    _wp.y += up;
    if (k === 0 || wCam.pos.distanceToSquared(p) > 250000) wCam.pos.copy(_wp);
    else wCam.pos.lerp(_wp, k);
    _wl.copy(wCam.pos).sub(p); // orbit the pilot with look-around (drag), same distance
    const R = _wl.length() || 1;
    if (Math.abs(camLook.yawS) + Math.abs(camLook.pitS) > 1e-3) {
      const hl0 = Math.hypot(_wl.x, _wl.z) || 1e-3,
        el = clamp(Math.atan2(_wl.y, hl0) - camLook.pitS, -0.35, 1.35),
        az = Math.atan2(_wl.x, _wl.z) - camLook.yawS;
      _wl.set(Math.sin(az) * R * Math.cos(el), R * Math.sin(el), Math.cos(az) * R * Math.cos(el));
    }
    camera.position.copy(p).add(_wl);
    const gh = E.groundAt(camera.position.x, camera.position.z) + 1.5;
    if (camera.position.y < gh) camera.position.y = gh;
    camera.up.set(0, 1, 0);
    camera.lookAt(_wp.copy(p).addScaledVector(_wd, 3));
  }
  const fov = camMode === 'helmet' ? 78 : 62;
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov = lerp(camera.fov, fov, Math.min(1, dt * 3 + 0.02));
    camera.updateProjectionMatrix();
  }
}
/* Free camera: flies where you point it, at its own speed (real time, whatever the sim speed), never into the ground. */
const FC = { pos: new V3(), yaw: 0, pit: -0.25, spd: 400, t: 0, drag: null },
  _fv = new V3(),
  _fr = new V3();
function setFree(on) {
  if (!WATCH.on || WATCH.free === on) return;
  WATCH.free = on;
  $('wFree').classList.toggle('on', on);
  $('wFree').setAttribute('aria-pressed', String(on));
  wEl.auto.classList.toggle('on', !on && WATCH.auto); // (AUTO does nothing while free)
  if (on) {
    // start where the camera is, looking the same way
    camera.getWorldDirection(_fv);
    FC.pos.copy(camera.position);
    FC.yaw = Math.atan2(-_fv.x, -_fv.z);
    FC.pit = Math.asin(clamp(_fv.y, -0.99, 0.99));
    FC.t = 0;
    camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0;
    SW.rivals.focus = null;
    showFlash('FREE CAMERA', false);
  } else {
    wCam.snap = true;
    FC.drag = null;
    showFlash(`WATCHING ${watched().name}`, false);
  }
}
function freeCamera() {
  const now = performance.now(),
    dt = FC.t ? Math.min(0.1, (now - FC.t) / 1000) : 0;
  FC.t = now;
  const K = k => (keys[k] ? 1 : 0);
  const fwd = K('ArrowUp') + K('KeyW') - K('ArrowDown') - K('KeyS'),
    side = K('ArrowRight') + K('KeyD') - K('ArrowLeft') - K('KeyA');
  const up = K('KeyE') + K('PageUp') - K('KeyQ') - K('PageDown'),
    fast = keys.ShiftLeft || keys.ShiftRight ? 5 : 1;
  _fv.set(-Math.sin(FC.yaw) * Math.cos(FC.pit), Math.sin(FC.pit), -Math.cos(FC.yaw) * Math.cos(FC.pit)); // view direction
  _fr.set(Math.cos(FC.yaw), 0, -Math.sin(FC.yaw)); // right
  const v = FC.spd * fast * dt;
  FC.pos.addScaledVector(_fv, fwd * v).addScaledVector(_fr, side * v);
  FC.pos.y += up * v;
  const g = E.groundAt(FC.pos.x, FC.pos.z) + 3;
  if (FC.pos.y < g) FC.pos.y = g;
  if (FC.pos.y > 9000) FC.pos.y = 9000;
  camera.position.copy(FC.pos);
  camera.up.set(0, 1, 0);
  camera.lookAt(_wp.copy(FC.pos).add(_fv));
  {
    const nw = SW.FEAT.logDepth ? 0.3 : 1;
    if (camera.near !== nw) {
      camera.near = nw;
      camera.updateProjectionMatrix();
    }
  }
  if (Math.abs(camera.fov - 65) > 0.05) {
    camera.fov = lerp(camera.fov, 65, Math.min(1, dt * 3 + 0.02));
    camera.updateProjectionMatrix();
  }
}
const cv = $('c'); // mouse look while free: drag to turn and tilt (it stays where you leave it)
cv.addEventListener('pointerdown', e => {
  if (WATCH.on && WATCH.free && state === 'watch') FC.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
window.addEventListener('pointermove', e => {
  const D = FC.drag;
  if (!D || e.pointerId !== D.id || !WATCH.free) return;
  const k = 2.4 / (window.innerWidth || 1000);
  FC.yaw -= (e.clientX - D.x) * k * 1.4;
  FC.pit = clamp(FC.pit - (e.clientY - D.y) * k, -1.45, 1.45);
  D.x = e.clientX;
  D.y = e.clientY;
});
['pointerup', 'pointercancel'].forEach(t =>
  window.addEventListener(t, e => {
    if (FC.drag && e.pointerId === FC.drag.id) FC.drag = null;
  })
);
cv.addEventListener(
  'wheel',
  e => {
    if (!WATCH.on || !WATCH.free) return;
    e.preventDefault();
    FC.spd = clamp(FC.spd * (e.deltaY > 0 ? 0.75 : 1.33), 10, 6000);
  },
  { passive: false }
);

/* Trails: each pilot's flight path behind them, in their own colour: a 1.4 m wide ribbon (crossed, so it shows from any side) for near
     by, plus a thin line that still shows from far away. No fog, so the whole day's paths stay in view. */
const TR_MAX = 6000,
  TR_W = 0.7,
  trails = [];
const trIdx = (() => {
  const a = new Uint32Array((TR_MAX - 1) * 12);
  for (let i = 0; i < TR_MAX - 1; i++) {
    const v = 4 * i;
    a.set([v, v + 1, v + 5, v, v + 5, v + 4, v + 2, v + 3, v + 7, v + 2, v + 7, v + 6], i * 12);
  }
  return a;
})();
function trailsOn(on) {
  const L = SW.rivals.list;
  if (on && trails.length !== L.length) {
    for (const T of trails) {
      scene.remove(T.line);
      scene.remove(T.rib);
    }
    trails.length = 0;
    L.forEach((r, i) => {
      const col = new THREE.Color().setHSL(i / L.length, 0.9, 0.58);
      const lg = new THREE.BufferGeometry(),
        lp = new Float32Array(TR_MAX * 3);
      lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
      lg.setDrawRange(0, 0);
      const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: col, fog: false, toneMapped: false }));
      const rg = new THREE.BufferGeometry(),
        rp = new Float32Array(TR_MAX * 12);
      rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
      rg.setIndex(new THREE.BufferAttribute(trIdx, 1));
      rg.setDrawRange(0, 0);
      const rib = new THREE.Mesh(
        rg,
        new THREE.MeshBasicMaterial({
          color: col,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.7,
          depthWrite: false,
          fog: false,
          toneMapped: false
        })
      );
      for (const o of [line, rib]) {
        o.frustumCulled = false;
        o.renderOrder = 4;
        o.visible = false;
        scene.add(o);
      }
      trails.push({ line, rib, lp, rp, n: 0, r });
    });
  }
  if (!on) for (const T of trails) T.line.visible = T.rib.visible = false;
}
function trPut(T, i, x, y, z, px, pz) {
  // point i of the trail, with its sideways direction (px, pz)
  T.lp[i * 3] = x;
  T.lp[i * 3 + 1] = y;
  T.lp[i * 3 + 2] = z;
  T.rp.set([x, y + TR_W, z, x, y - TR_W, z, x + px * TR_W, y, z + pz * TR_W, x - px * TR_W, y, z - pz * TR_W], i * 12);
}
function updateTrails() {
  for (const T of trails) {
    const r = T.r,
      P = r.path || [];
    if (!r.launched || !P.length) {
      T.line.visible = T.rib.visible = false;
      T.n = 0;
      continue;
    }
    T.line.visible = T.rib.visible = true;
    if (P.length < T.n) T.n = 0; // a new day
    const m = Math.min(P.length, TR_MAX - 1),
      G = r.mesh.position,
      pt = i => (i >= m ? G : P[i]);
    for (let i = Math.max(0, T.n - 1); i <= m; i++) {
      // new points, and the last fixed one again (its direction now has a next point)
      const a = pt(Math.max(0, i - 1)),
        b = pt(Math.min(m, i + 1));
      let dx = b.x - a.x,
        dz = b.z - a.z;
      const d = Math.hypot(dx, dz) || 1;
      dx /= d;
      dz /= d;
      const q = pt(i);
      trPut(T, i, q.x, q.y, q.z, -dz, dx);
    }
    T.n = m; // (point m is the glider as drawn, rewritten every frame)
    T.line.geometry.setDrawRange(0, m + 1);
    T.line.geometry.attributes.position.needsUpdate = true;
    const own = !WATCH.free && r === watched(); // (the one you follow: the ribbon stops ~3 points back so it doesn't run through the chase camera; the line goes on)
    T.rib.geometry.setDrawRange(0, Math.max(0, own ? m - 3 : m) * 12);
    T.rib.geometry.attributes.position.needsUpdate = true;
  }
}
// The WATCH button, the pilot panel and AUTO (switches to the leader when it has led for ~6 s, or ~3 s after the one you watch lands).
let wUiT = 0;
function updateWatchUI() {
  if (state === 'watch' && !watchAllowed()) stopWatch(); // switched off on the DEV screen while watching: back to your own glider
  const can = state === 'watch' || canWatch();
  if (wEl.btn.hidden === can) wEl.btn.hidden = !can;
  wEl.btn.classList.remove('hot'); // (no end-of-flight watch prompt any more)
  if (!WATCH.on) {
    if (trails.some(T => T.line.visible || T.rib.visible)) trailsOn(false);
    return;
  }
  trailsOn(true);
  updateTrails(); // (every frame: the trail ends at the glider)
  const now = performance.now();
  if (now - wUiT < 200) return;
  const step = Math.min(1, (now - wUiT) / 1000);
  wUiT = now;
  if (WATCH.free) {
    const up = SW.rivals.list.filter(W_AIR).length,
      g = E.groundAt(FC.pos.x, FC.pos.z);
    wEl.name.textContent = 'FREE CAMERA';
    wEl.l1.textContent = `ARROWS / WASD FLY · DRAG LOOK · Q E DOWN UP · WHEEL SPEED ${Math.round(spdF(FC.spd))} ${spdU()} · SHIFT 5×`;
    wEl.l2.textContent = `ALT ${fmtN(lenF(FC.pos.y))} ${lenU()} · AGL ${fmtN(lenF(FC.pos.y - g))} ${lenU()} · ${up} PILOT${up === 1 ? '' : 'S'} IN THE AIR · DAY ${fmt(rivalT).replace(/\.\d+$/, '')}`;
    return;
  }
  if (WATCH.auto && state === 'watch') {
    const li = leader(),
      cur = watched();
    WATCH.leadT = li !== WATCH.i ? (WATCH.leadT || 0) + step * (W_AIR(cur) ? 1 : 2) : 0;
    if (WATCH.leadT > 6) pick(li, true);
  }
  const r = watched(),
    X = SW.xc,
    L = SW.rivals.list;
  const st = SW.rivals.standings(youDist(), X.reachedGoal ? X.goalTime : 0),
    place = st.findIndex(q => q.name === r.name) + 1;
  const g = E.groundAt(r.pos.x, r.pos.z),
    agl = Math.max(0, r.pos.y - g),
    vz = W_AIR(r) ? wCam.vz : 0;
  wEl.name.textContent = `${r.name} · ${L.indexOf(r) + 1}/${L.length}`;
  const vzT = imperial
    ? `${vz < 0 ? '-' : '+'}${Math.round(Math.abs(vz) * 196.85)} fpm`
    : `${vz < 0 ? '-' : '+'}${Math.abs(vz).toFixed(1)} m/s`;
  const vgT =
    W_AIR(r) && r.launched && typeof GL !== 'undefined' && GL.vg
      ? ` · VG ${['LOOSE', '1/4', '1/2', '3/4', 'FULL'][Math.round(clamp(r.vg || 0, 0, 1) * 4)]}`
      : ''; // (do they use VG?)
  const spdT =
    W_AIR(r) && r.launched
      ? ` · ${imperial ? `${Math.round(r.vG * (r.vf || 1) * 2.237)} mph` : `${Math.round(r.vG * (r.vf || 1) * 3.6)} km/h`}${vgT}`
      : '';
  wEl.l1.textContent = `${r.tag || W_MODE[r.mode] || r.mode.toUpperCase()}${W_AIR(r) ? ` ${vzT}` : ''}${spdT} · ALT ${fmtN(lenF(r.pos.y))} ${lenU()} · AGL ${fmtN(lenF(agl))} ${lenU()}`;
  const tp = r.goalTime ? null : X.points[Math.min(r.next, X.points.length - 1)];
  const goalT = r.goalTime ? `GOAL ${fmt(r.goalTime).replace(/\.\d+$/, '')}` : '';
  const tpT = !r.launched
    ? ''
    : !X.started
      ? `START IN ${fmt(Math.max(0, X.START_T - rivalT)).replace(/\.\d+$/, '')}`
      : tp
        ? `${tp.isGoal ? 'GOAL' : `TP ${r.next + 1}/${X.points.length - 1}`} ${tp.name} ${(Math.max(0, Math.hypot(tp.x - r.pos.x, tp.z - r.pos.z) - tp.r) / 1000).toFixed(1)} km`
        : '';
  wEl.l2.textContent = [
    W_STYLE[r.style] || r.style,
    goalT || tpT,
    place ? `${ordinal(place)} of ${st.length}` : '',
    `DAY ${fmt(rivalT).replace(/\.\d+$/, '')}`
  ]
    .filter(Boolean)
    .join(' · ');
}
function toggleAuto() {
  WATCH.auto = !WATCH.auto;
  wEl.auto.classList.toggle('on', WATCH.auto);
  wEl.auto.setAttribute('aria-pressed', String(WATCH.auto));
  if (WATCH.auto && WATCH.on) pick(leader(), true);
}
const manual = d => {
  if (!WATCH.on) return;
  if (WATCH.free) setFree(false);
  if (WATCH.auto) toggleAuto();
  pick(WATCH.i + d, true);
  showFlash(`WATCHING ${watched().name}`, false);
};
const tapBtn = (b, f) => {
  b.addEventListener('pointerdown', e => {
    e.stopPropagation();
    e.preventDefault();
    f();
  });
  b.addEventListener('click', e => {
    e.stopPropagation();
    if (e.detail === 0) f();
  });
}; // (on the press: see the speed buttons)
tapBtn(wEl.btn, () => (WATCH.on ? stopWatch() : startWatch()));
tapBtn($('wPrev'), () => manual(-1));
tapBtn($('wNext'), () => manual(1));
tapBtn(wEl.auto, () => {
  setFree(false);
  toggleAuto();
});
tapBtn($('wFree'), () => setFree(!WATCH.free));
tapBtn($('wBack'), stopWatch);
wEl.box.addEventListener('pointerdown', e => e.stopPropagation()); // (no look-around drags or launch taps from the panel)
wEl.auto.classList.toggle('on', WATCH.auto);
window.addEventListener(
  'keydown',
  e => {
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    const c = e.code,
      k = (e.key || '').toLowerCase();
    if ((c === 'KeyV' || k === 'v') && !e.repeat) {
      if (WATCH.on && state === 'watch') stopWatch();
      else startWatch();
      return;
    }
    if (!WATCH.on || state !== 'watch') return;
    if (c === 'Escape') {
      e.stopImmediatePropagation();
      e.preventDefault();
      stopWatch();
      return;
    }
    if (e.repeat) return;
    if (c === 'KeyG' || k === 'g') {
      setFree(!WATCH.free);
      return;
    }
    if (WATCH.free) {
      if (/^(Arrow|Page)/.test(c)) e.preventDefault();
      return;
    } // (the keys fly the free camera)
    if (c === 'ArrowLeft' || c === 'KeyA' || c === 'BracketLeft' || k === 'a') manual(-1);
    else if (c === 'ArrowRight' || c === 'KeyD' || c === 'BracketRight' || k === 'd') manual(1);
    else if (c === 'KeyF' || k === 'f') toggleAuto();
  },
  true
);
