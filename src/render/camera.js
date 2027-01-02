/* Chase camera, look-around, FOV, shake, streak and sun updates.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: render/gfx-options.js, config/gliders.js, sim/flight-state.js, app/run-state.js, app/shared.js, input/input-state.js,
     render/gforce.js, render/turn-view.js, util/util.js, render/glider-model.js, render/own-body.js, render/vario.js, ui/setup-area.js, sim/wingover.js, sim/landing.js, render/speed-streaks.js, sim/scoring.js,
     THREE (three.js r128, loaded from index.html).
   Used by: render/glider-model.js, input/devices.js, audio/audio.js, app/run-state.js, ui/scoreboard-ui.js, dev/dev-tools.js,
     dev/dev-screen.js, modes/spectate.js, render/crash-fx.js, modes/highlights.js, app/main-loop.js.
*/
'use strict';
/* ---------- Camera ---------- */
/* Speed feel: the wind sound, speed streaks, FOV and buzz are set on one scale for every glider. feelV() maps each glider's own speed
     range onto that scale: its trim reads as 13 m/s and its fast speed (Va + 8 mph) as 40 m/s. */
function feelV() {
  return !GL.vFast ? S.v : Math.max(0, 13 + ((S.v - GL.vTrim) * 27) / Math.max(3, GL.vFast - GL.vTrim));
}
// Stall hush, 0..1: up over 0.25 s as the wing stalls, held, then gone by ~1.8 s as the nose drops and the air comes rushing back.
function stallHush() {
  const t = S.stalled && state === 'flying' ? S.stallT || 0 : 0;
  return t > 0 ? U.smooth(0, 0.25, t) * (1 - U.smooth(1.0, 1.8, t)) : 0;
}
// Bar pressure (push-out): how hard the bar is held out, 0..1 (not upright / flaring).
function barPush() {
  return state === 'flying' && !S.upright && !S.stalled ? U.smooth(0.15, 0.9, -input.pitch) : 0;
}
/* At 5x / 10x a thermal turn sweeps the heading round 5-10x as fast on screen, and a plain slerp would lag tens of degrees behind the turn.
     slerpKeepYaw eases cur toward tgt in pitch and bank only: the heading always follows at once. (Near vertical, where there is no heading:
     plain.) */
const _kyF = new V3(),
  _kyA = new THREE.Quaternion(),
  _kyB = new THREE.Quaternion(),
  _kyL = new THREE.Quaternion();
const yawOf = (q, out) => {
  _kyF.set(0, 0, -1).applyQuaternion(q);
  return Math.abs(_kyF.y) > 0.92 ? null : out.setFromAxisAngle(AY, Math.atan2(-_kyF.x, -_kyF.z));
};
// How far into the 5x / 10x look we are, 0..1: eased over ~0.6 s when the speed is toggled. visFastS = the fast speed last used. On a portrait
// phone the heading follows at once (slerpKeepYaw) and only pitch and bank are smoothed; PC and landscape keep the full smoothed look.
let visFastK = 0,
  visFastS = 5;
const CAM_FAST_TRACK = 4; // 1/s of real time: how fast the 5x / 10x chase cam turns after the glider's heading
const visPortrait = () => window.innerHeight > window.innerWidth * 1.1;
function visSlerp(cur, tgt, k) {
  return visPortrait() ? slerpKeepYaw(cur, tgt, k) : cur.slerp(tgt, k);
}
function slerpKeepYaw(cur, tgt, k) {
  if (!yawOf(cur, _kyA) || !yawOf(tgt, _kyB)) return cur.slerp(tgt, k);
  _kyL.copy(_kyA).invert().multiply(cur);
  _kyA.copy(_kyB).invert().multiply(tgt); // both as attitudes relative to their own heading
  _kyL.slerp(_kyA, k);
  return cur.copy(_kyB).multiply(_kyL);
}
const _runDir = new V3();
const camPos = new V3(),
  desired = new V3(),
  look = new V3(),
  camUp = new V3(0, 1, 0),
  upT = new V3(),
  _p = new V3();
let orbitA = 0.6,
  camMode = store.get('cam') === 'helmet' ? 'helmet' : 'chase';
function toggleCam() {
  if (SW.igcView?.top(false)) return; // (back down from the view from above: src/modes/igc-view.js)
  camMode = camMode === 'chase' ? 'helmet' : 'chase';
  store.set('cam', camMode);
  showFlash(camMode === 'helmet' ? 'HELMET CAM' : 'CHASE CAM', false);
}
const _hp = new V3();
let finK = 0; // 0..1: how far the chase camera has moved into its final-approach framing
/* Wingover framing: while wingovers are on (and for a moment after, so linked ones don't pump the camera) the chase cam
     eases back and up, follows a slow, level track direction instead of the swinging flight path, rolls only a little with the
     wing and looks at the glider rather than past its nose: the whole half-pipe stays in view and the swivel doesn't whip it. */
const WO_TRACK = 0.55, // 1/s: how fast the slow track turns after the flight path in a wingover: lower swings the view less
  WO_TRACK_IN = 4; // the track slows down this many times sooner than the rest of the framing, so the first swing doesn't whip it either
let woCamK = 0,
  woCamHold = 0;
const camTrack = new V3(0, 0, 1),
  _ct = new V3();
// chaseSnap: the next chase frame puts the camera straight on its chase spot and FOV (no glide in from a stale spot). Set by a reset and
// while the helmet cam is on, so switching helmet -> chase doesn't zoom in from far out.
let chaseSnap = true;
const snapCamera = () => {
  camPos.copy(S.pos).addScaledVector(S.heading, -12);
  camPos.y += 3;
  camUp.set(0, 1, 0);
  camTrack.set(S.heading.x, 0, S.heading.z).normalize();
  chaseSnap = true;
};
// A view's own field of view (deg) with the player's FIELD OF VIEW added (render/gfx-options.js): for the views from your glider and from another
// pilot's (modes/spectate.js). The reel, the crash, the analysis and the fly-in to a trip keep their own framing.
const WIDEST = 120; // deg: more would bend the edges of the picture out of shape
const widened = fov => Math.min(WIDEST, fov + SW.gfxOptions.get('fov'));
// Ease the camera's field of view toward fov (deg); at once with snap.
function easeFov(fov, dt, snap) {
  if (Math.abs(camera.fov - fov) <= 0.05) return;
  camera.fov = snap ? fov : lerp(camera.fov, fov, Math.min(1, dt * 3));
  camera.updateProjectionMatrix();
}
/* The chase cam (follow cam) keeps the glider and the pilot near the middle of the picture, wherever the camera is.
     mid     m below the hang point, along the glider's own down: the middle of the wing and the pilot under it. Looking around, the camera
             circles this point and looks straight at it
     ahead   m ahead of the glider, along its nose, that the camera looks at with nobody looking around: more shows more of the way ahead and
             puts the glider lower in the picture, and off to the side in a turn (4 to 8). Less on a phone held upright, which shows less to the
             sides (updateCamera)
     low     how far under the glider looking up takes the camera, high: how far over it looking down does (rad from level; nearer to 90 deg the
             picture starts to spin)
     blend   the look-around over which the aim moves from the point ahead to the glider (rad)
     clear   m the camera stays above the ground, and clear of the trees when it goes down to look up
     soon    s ahead that it looks for ground and trees in its way under the glider
     rise, fall   1/s: how fast it goes up out of their way, and down again after them */
const CHASE = { mid: 0.7, ahead: 5, low: -65 * DEG, high: 77 * DEG, blend: 0.3, clear: 1.5, soon: 0.4, rise: 6, fall: 2 };
const _mid = new V3(),
  _knees = new V3(), // the pilot's, standing: what has to stay in sight
  _onWay = new V3();
let lowest = null; // rad from level: the lowest that looking up may take the camera at the moment (null: nobody looks up)
// Puts the camera on its circle of r metres round _mid: az = the direction from there to the camera, el = how high over it (rad).
function onCircle(az, el, r) {
  const flat = r * Math.cos(el);
  return camera.position.set(_mid.x + Math.sin(az) * flat, _mid.y + r * Math.sin(el), _mid.z + Math.cos(az) * flat);
}
const overGround = (p, by) => p.y >= E.groundAt(p.x, p.z) + by;
// Would the camera, where it is now, see the pilot t seconds from now: is it clear, with no rise of the ground and no tree between the two?
function seesPilot(t) {
  for (let k = 0; k < 0.9; k += 0.2) {
    _onWay.copy(camera.position).lerp(_knees, k).addScaledVector(S.vel, t);
    const by = k ? 0.2 : CHASE.clear;
    if (!overGround(_onWay, by) || E.treeClear(_onWay) < by) return false;
  }
  return true;
}
// How far down its circle the camera can go from el0 before something is in the way, eased, so that a passing tree lifts it gently.
function easeLowest(az, el0, r, dt) {
  const good = el => (onCircle(az, el, r), seesPilot(0) && seesPilot(CHASE.soon));
  let free = good(CHASE.low) ? CHASE.low : el0; // (high up nothing is in the way: one look is enough)
  while (free > CHASE.low) {
    const next = Math.max(free - 8 * DEG, CHASE.low);
    if (good(next)) {
      free = next;
      continue;
    }
    const half = (free + next) / 2; // (near enough: it is eased)
    if (good(half)) free = half;
    break;
  }
  lowest = lowest === null ? free : lerp(lowest, free, 1 - Math.exp(-dt * (free > lowest ? CHASE.rise : CHASE.fall)));
}
/* The chase cam's place for this frame: on its chase spot (from), or on the circle round the glider from there, as far as the player looks around.
   Looking up swings the camera down and under the glider, looking down lifts it over. Returns how high it stands over the glider (rad from level). */
function placeChase(dt, from) {
  _p.copy(from).sub(_mid);
  const r = _p.length() || 1,
    el0 = Math.asin(clamp(_p.y / r, -1, 1)),
    az = Math.atan2(_p.x, _p.z) - camLook.yawS;
  let el = clamp(el0 - camLook.pitS, Math.min(el0, CHASE.low), Math.max(el0, CHASE.high)); // (a dive or a loop can hold it past low or high already)
  if (camLook.pitS > 0.01) {
    easeLowest(az, el0, r, dt);
    el = Math.max(el, Math.min(el0, lowest));
  } else lowest = null;
  // Never in the ground: up the circle, at the same distance, until it is just out.
  const out = a => overGround(onCircle(az, a, r), CHASE.clear);
  if (!out(el)) {
    let under = el;
    while ((el += 4 * DEG) < 85 * DEG && !out(el)) under = el;
    for (let i = 0; i < 8; i++) {
      const half = (under + el) / 2;
      if (out(half)) el = half;
      else under = half;
    }
    onCircle(az, el, r);
  }
  return el;
}
const _viewQ = new THREE.Quaternion(),
  _from = new V3();
/* The chase position eases after its spot at k (1/s of flight). At 5x to 20x the spot moves several metres from one picture to the next, and with a plain
   ease the camera would hang back by more after a late picture and less after an early one, which shows as a jerk of the glider. There it is
   worked out as if the spot had moved evenly in between, so the camera stays as far behind whatever the time between two pictures. */
const _wasDesired = new V3();
function followFlight(to, k, dt, moved) {
  const plain = 1 - Math.exp(-dt * k);
  if (visFastK < 0.005 || moved <= 0) {
    camPos.lerp(to, plain);
    return;
  }
  const left = Math.exp(-moved * k),
    late = (1 - left) / (moved * k) - left; // how much of the spot's own move the camera is still to make up
  _p.subVectors(to, _wasDesired).multiplyScalar(-late * visFastK);
  camPos.lerp(to, lerp(plain, 1 - left, visFastK)).add(_p);
}
// moved: the s of flight since the last picture, where dt stops at a quarter of a second.
function updateCamera(dt, moved = dt) {
  SW.gf.update(dt); // g-force load for the helmet sink, grey edges, sound and vibration (render/gforce.js)
  if (state === 'menu' || state === 'loading') {
    setPilotSelfVisible(true);
    orbitA += dt * 0.08;
    camera.up.set(0, 1, 0);
    camera.position.set(S.pos.x + Math.sin(orbitA) * 26, S.pos.y + 6, S.pos.z + Math.cos(orbitA) * 26);
    camera.lookAt(S.pos.x, S.pos.y - 1, S.pos.z);
    camera.fov = 60;
    camera.updateProjectionMatrix();
    return;
  }
  axes();
  if (visFastK > 0.005 && state === 'flying') {
    _f.set(0, 0, -1).applyQuaternion(glider.quaternion);
    _u.set(0, 1, 0).applyQuaternion(glider.quaternion);
    _r.set(1, 0, 0).applyQuaternion(glider.quaternion);
  } // 5x / 10x: the camera goes with the wing as it is drawn (smoothed: main-loop.js)
  else if (SW.launchStance.view(_viewQ.copy(S.q))) {
    _f.set(0, 0, -1).applyQuaternion(_viewQ);
    _u.set(0, 1, 0).applyQuaternion(_viewQ);
    _r.set(1, 0, 0).applyQuaternion(_viewQ);
  } // balancing on the launch: the wing moves, the view stays level (src/sim/launch-stance.js)
  // Phones have no logarithmic depth, so their near plane lies farther out. In the helmet cam your own arms are close to it (render/own-body.js).
  const own = SW.ownBody.NEAR,
    near = camMode === 'helmet' ? (SW.FEAT.logDepth ? own.computer : own.phone) : SW.FEAT.logDepth ? 0.3 : 1;
  if (camera.near !== near) {
    camera.near = near;
    camera.updateProjectionMatrix();
  }
  setPilotSelfVisible(camMode !== 'helmet');
  if (atSetup) {
    setupArea.look(dt); // standing at the set-up area of a Full day (src/ui/setup-area.js)
    return;
  }
  updateLook(dt / gamePace); // (you look around in real time, at any game speed)
  if (SW.breakup.on()) {
    setPilotSelfVisible(true);
    chaseSnap = true;
    SW.breakupCam.frame(dt / gamePace);
    return;
  } // broken in the air: from far off (src/render/breakup-cam.js)
  if (SW.launchFall.camOn()) {
    setPilotSelfVisible(true);
    chaseSnap = true;
    SW.launchFall.camera(dt / gamePace);
    return;
  } // a launch that is lost: from out in front of the launch (src/render/launch-fall.js)
  if (CRASH.camOn()) {
    setPilotSelfVisible(true);
    CRASH.camera(dt);
    return;
  } // a crash that tumbles: the crash camera (src/render/crash-fx.js)
  if (camMode === 'helmet') {
    chaseSnap = true;
    helmetView(dt);
    return;
  }
  helmetQ.w = 2;
  // (a stalled wing swings about more than its path does: the same calm framing for it, sooner, and in a flat spin the view does not turn along)
  const lost = state === 'flying' && !S.upright && (S.stalled || S.spin),
    woLive = lost || (state === 'flying' && typeof WO !== 'undefined' && WO.on);
  woCamHold = woLive ? 2.5 : Math.max(0, woCamHold - dt);
  woCamK = lerp(woCamK, woCamHold > 0 ? 1 : 0, 1 - Math.exp(-dt * (lost ? 4 : woCamHold > 0 ? 1.2 : 0.8))); // eases in over ~2 s, out a bit slower
  // 5x / 10x: the same calm framing as a wingover, following the glider's heading at CAM_FAST_TRACK per REAL second (dt here is sim-scaled, so
  // rates are divided by spF).
  const spF = 1 + (visFastS - 1) * visFastK,
    kk = Math.max(woCamK, visFastK);
  _ct.set(S.vdir.x, 0, S.vdir.z);
  const track = lost ? lerp(6, 0.9, woCamK) : lerp(6, WO_TRACK, Math.min(1, woCamK * WO_TRACK_IN)); // 1/s
  if (_ct.lengthSq() > 1e-4 && !S.spin)
    camTrack.lerp(_ct.normalize(), 1 - Math.exp(-dt * lerp(track, CAM_FAST_TRACK / spF, visFastK))).normalize();
  upT
    .set(0, 1, 0)
    .lerp(_u, lerp(1, 0.4, U.smooth(0.25, 0.45, _u.y))) // (a steep bank: the wing's own up, eased over to, so the view doesn't jolt)
    .normalize();
  if (kk > 0.001) upT.lerp(_hp.set(0, 1, 0).lerp(_u, 0.3).normalize(), kk).normalize(); // only ~30% of the wing's roll
  if (chaseSnap) camUp.copy(upT);
  else camUp.lerp(upT, 1 - Math.exp(-dt * 4)).normalize();
  const flying = state !== 'ready' && state !== 'launch';
  const onEdge = !flying && S.edgeD >= 0; // cliff launch only; the ramp run (Lookout) keeps the normal chase view
  // Coming in to land: over the landing area from ~200 ft down the chase camera slowly sinks to about the glider's own height,
  // looking along the ground, so you can judge your height over it.
  finK = lerp(finK, state === 'flying' && S.airT > 8 && landArea() ? U.smooth(60, 12, S.agl) : 0, 1 - Math.exp(-dt * 0.7));
  // On the run the camera follows the real path down the ramp, so at take-off, where the path carries on into the flight direction, it doesn't
  // jump. Standing still it takes the slope of the ramp behind the pilot, so it starts where it will be once the run starts.
  if (!flying) {
    const gs = onEdge
      ? 0
      : Math.atan2(Math.max(0, E.groundAt(S.pos.x - S.heading.x * 4, S.pos.z - S.heading.z * 4) - E.groundAt(S.pos.x, S.pos.z)), 4);
    const ra = Math.min(24 * DEG, Math.max(gs, Math.atan2(Math.max(0, -(S.runVy || 0)), Math.max(S.v, 1))));
    _runDir.copy(S.heading).multiplyScalar(Math.cos(ra)).setY(-Math.sin(ra)).normalize();
  }
  desired
    .copy(S.pos)
    .addScaledVector(flying ? S.vdir : _runDir, -(onEdge ? 9 : 10.5 + S.v * 0.1))
    .addScaledVector(camUp, onEdge ? 6 : 2.8 - 2.5 * finK + (SW.aerotow && SW.aerotow.on() ? SW.aerotow.CAM_UP : 0)); // (on tow: the tug in view just over the wing)
  if (kk > 0.001) {
    // pan out: further back along the slow track, higher
    _hp
      .copy(S.pos)
      .addScaledVector(camTrack, -(13 + S.v * 0.1))
      .addScaledVector(camUp, 4.5);
    desired.lerp(_hp, kk);
  }
  // On the launch edge: a little to the side and higher, so you see the glider standing over the drop.
  if (onEdge) ((desired.x += S.heading.z * 4), (desired.z -= S.heading.x * 4));
  // A fast turn: the camera comes round after the glider (src/render/turn-view.js).
  if (chaseSnap || !flying) SW.turnView.rest();
  const back = flying ? SW.turnView.trail(dt / gamePace, (1 - kk) * (1 - finK)) : 0;
  if (back) desired.sub(S.pos).applyAxisAngle(AY, -back).add(S.pos);
  if (chaseSnap) camPos.copy(desired);
  else followFlight(desired, lerp(6, 3.2, kk), dt, moved); // the chase position; looking around never feeds back into it
  _wasDesired.copy(desired);
  _mid.copy(S.pos).addScaledVector(_u, -CHASE.mid);
  _knees.copy(S.pos).addScaledVector(_u, -2.2);
  // circling: farther out, at one angle (src/render/calm-cam.js); a launch and a landing: from the side (src/render/cine-cam.js)
  const calm = Math.max(SW.calmCam.blend(_from.copy(camPos), _mid), SW.cineCam.blend(_from, _mid));
  const el = placeChase(dt, _from),
    looking = U.smooth(0, CHASE.blend, Math.hypot(camLook.yawS, camLook.pitS));
  if (state === 'flying') {
    const sh = Math.max(0, S.v - 28) * 0.004 + Math.max(0, 10 - S.prox) * 0.012 * clearOfLaunch() * (1 - calm);
    camera.position.x += (Math.random() - 0.5) * sh;
    camera.position.y += (Math.random() - 0.5) * sh;
  }
  camera.up
    .copy(camUp)
    .lerp(AY, calm)
    .lerp(AY, looking * U.smooth(0.6, 1.05, Math.abs(el))); // (steeply up or down a leaning camera would spin)
  // on the ramp run the chase cam looks along the glider's nose, down the ramp, as it does once flying.
  look
    .copy(S.pos)
    .addScaledVector(flying || !onEdge ? _f : S.heading, CHASE.ahead * clamp(camera.aspect, 0.4, 1))
    .addScaledVector(camUp, -0.2 - 0.3 * finK);
  if (back) look.sub(S.pos).applyAxisAngle(AY, -back).add(S.pos);
  if (kk > 0.001) look.lerp(_hp.copy(S.pos).addScaledVector(camTrack, 4).addScaledVector(camUp, -0.5), kk); // the glider, a little ahead on the track
  look.lerp(_mid, Math.max(looking, calm)); // while looking around the glider is the centre of the view
  camera.lookAt(look);
  const fov = lerp(clamp(60 + (feelV() - 17) * 0.65, 58, 92), 64, kk); // steady FOV in wingovers: no zoom pumping
  easeFov(widened(lerp(fov, SW.calmCam.CALM.fov, calm)), dt, chaseSnap);
  chaseSnap = false;
}
/* yaw > 0 looks right, pit > 0 looks up. Look-around targets (camLook.yaw/pit, about -1..1, from the mouse or a second finger) become smooth
     view angles (yawS/pitS): the input is first squeezed through a soft limit (it slows into its end stop), then eased toward. */
const LOOK = { chase: { yaw: 150 * DEG, up: 85 * DEG, down: 60 * DEG }, helmet: { yaw: 110 * DEG, up: 35 * DEG, down: 70 * DEG } };
const softLim = (v, lo, hi) => (v >= 0 ? hi * Math.tanh(v / hi) : lo * Math.tanh(v / lo));
/* A controller's stick can be thrown from the middle to the stop in one frame, which a mouse or a finger can't. Its view goes in three steps:
     an aim point that moves no faster than speed (rad/s, yaw and pitch together, so a diagonal goes straight), then two plain eases of k (1/s)
     each, so it starts and stops softly and never passes where the stick points. */
const PAD_LOOK = { speed: 160 * DEG, k: 13 };
const stickView = { y: 0, p: 0, y1: 0, p1: 0, atY: 0, atP: 0 }; // the aim point, the first ease, and the view as it was left
function padLook(ty, tp, dt) {
  const v = stickView;
  // Somebody else moved the view (a mouse, a new flight): carry on from there.
  if (camLook.yawS !== v.atY || camLook.pitS !== v.atP) {
    v.y = v.y1 = camLook.yawS;
    v.p = v.p1 = camLook.pitS;
  }
  const dy = ty - v.y,
    dp = tp - v.p,
    go = Math.min(1, (PAD_LOOK.speed * dt) / (Math.hypot(dy, dp) || 1)),
    k = 1 - Math.exp(-dt * PAD_LOOK.k);
  v.y += dy * go;
  v.p += dp * go;
  v.y1 += (v.y - v.y1) * k;
  v.p1 += (v.p - v.p1) * k;
  camLook.yawS += (v.y1 - camLook.yawS) * k;
  camLook.pitS += (v.p1 - camLook.pitS) * k;
  v.atY = camLook.yawS;
  v.atP = camLook.pitS;
}
// L: how far the view turns (as in LOOK). back: how fast it eases back when let go (1/s; 0 = it stays).
function updateLook(dt, L = LOOK[camMode === 'helmet' ? 'helmet' : 'chase'], back = 2) {
  if (camLook.id === null && !camLook.mouse) {
    camLook.yaw *= Math.exp(-dt * back);
    camLook.pit *= Math.exp(-dt * back);
  } // let go and the view eases back
  const ty = softLim(camLook.yaw * L.yaw * 1.25, L.yaw, L.yaw),
    tp = softLim(camLook.pit * (camLook.pit >= 0 ? L.up : L.down) * 1.25, L.down, L.up);
  if (camLook.pad) return padLook(ty, tp, dt);
  const k = 1 - Math.exp(-dt * 4.5); // (a little softer: smoother sweeps)
  camLook.yawS += (ty - camLook.yawS) * k;
  camLook.pitS += (tp - camLook.pitS) * k;
}
/* Helmet cam: the head of a pilot lying prone. It turns far to the sides, looks well down at the ground, only a little up at the sail,
     and tilts as it turns (the head rolls toward the shoulder it turns to). */
const _hlQ = new THREE.Quaternion(),
  _hlD = new V3(),
  _hlU = new V3(),
  _hlR = new V3();
const helmetQ = new THREE.Quaternion(0, 0, 0, 2); // (w = 2: not set yet)
// Helmet view settings: HELM_BASE is the built-in view, and a dev panel adds to it (SW.helmetTilt, saved): deg tilts it down toward the ground
// (+ = down), fov widens it (deg), fwd and up move the eye out of the pilot's head (inches). Camera only: nothing in the flight reads it.
const HT_LIM = { deg: [-20, 30], fov: [-20, 20], fwd: [-12, 12], up: [-12, 12] };
const HELM_BASE = { deg: 15, fov: 10 }; // tilt down (deg), FOV added (deg)
const HT_KEY = { deg: 'helmetTilt2', fov: 'helmetFov2', fwd: 'helmetFwd2', up: 'helmetUp2' }; // where each is saved
const helmetTilt = (SW.helmetTilt = {
  step(d, k = 'deg') {
    this[k] = clamp(Math.round((this[k] + d) * 10) / 10, HT_LIM[k][0], HT_LIM[k][1]);
    store.set(HT_KEY[k], String(this[k]));
  },
  reset() {
    for (const k in HT_LIM) {
      this[k] = 0;
      this.step(0, k);
    }
  }
});
for (const k in HT_KEY) helmetTilt[k] = +(store.get(HT_KEY[k]) || 0) || 0;
/* The buzz of the helmet cam, a smooth one and not a random jitter: what the control frame shakes by in the view, m to each side of where it is, half of it.
     fast    in flight, for every m/s over 28 (on the scale of feelV): 7 mm to each side at about 80 mph
     low     in flight, for every metre closer to the ground than 8
   (The owner, 2026-12-26: 80% less in flight than before, when fast was 0.002 and low 0.008.) */
const BUZZ = { fast: 0.0004, low: 0.0016 }; // (none on the ramp: the wing tips there instead, main-loop.js)
function helmetView(dt) {
  // On the ramp run and the first seconds of the launch dive the head looks a further 10 deg down the ramp, easing out by ~2.5 s.
  const lnod = state === 'ready' || state === 'launch' ? 1 : state === 'flying' && S.ldT0 ? 1 - U.smooth(0.6, 2.5, S.airT) : 0;
  const yw = camLook.yawS,
    pt = camLook.pitS - 10 * DEG * lnod - (HELM_BASE.deg + helmetTilt.deg) * DEG;
  // First where the head looks: along the wing, turned by the player.
  _hlD.copy(_f);
  _hlU.copy(_u);
  _hlR.copy(_r);
  _hlQ.setFromAxisAngle(_u, -yw);
  _hlD.applyQuaternion(_hlQ);
  _hlR.applyQuaternion(_hlQ); // turn
  _hlQ.setFromAxisAngle(_hlR, pt);
  _hlD.applyQuaternion(_hlQ);
  _hlU.applyQuaternion(_hlQ); // nod up / down
  _hlQ.setFromAxisAngle(_hlD, 0.2 * yw);
  _hlU.applyQuaternion(_hlQ); // tilt with the turn
  camera.up.copy(_hlU);
  camera.lookAt(_hlR.copy(camera.position).add(_hlD));
  // The head steadies the view a little: it follows the wing's every twitch only over ~0.1 s, so turbulence and key taps no longer jerk it.
  if (helmetQ.w === 2 || dt <= 0) helmetQ.copy(camera.quaternion);
  else if (visFastK > 0.005) visSlerp(helmetQ, camera.quaternion, 1 - Math.exp(-dt * lerp(11, 3.5, visFastK)));
  else helmetQ.slerp(camera.quaternion, 1 - Math.exp(-dt * 11)); // (5x / 10x: much steadier)
  camera.quaternion.copy(helmetQ);
  const hf = clamp(66 + (feelV() - 17) * 0.45, 64, 87) + HELM_BASE.fov + helmetTilt.fov - 7 * SW.gf.load + 5 * SW.gf.float; // (g-force: the view narrows under load, widens when light)
  SW.vario.unzoom();
  easeFov(widened(hf), dt);
  glider.updateMatrixWorld(true);
  SW.vario.look(dt, eyesTo); // a trigger, Q or E: the head turns to the instrument on the bar (render/vario.js)
  eyesTo();
  let sh = 0, // (BUZZ)
    tt = 0;
  if (state === 'flying' && !(typeof simSpeed !== 'undefined' && simSpeed > 1)) {
    sh = (Math.max(0, feelV() - 28) * BUZZ.fast + Math.max(0, 8 - S.prox) * BUZZ.low) * (1 - stallHush());
    tt = S.airT || 0;
  }
  camera.position.x += 0.5 * Math.sin(tt * 31) * sh;
  camera.position.y += 0.5 * Math.sin(tt * 23 + 1) * sh;
}
/* Puts the camera where the pilot's eyes are when the head is turned the way the camera points now (ownEye, glider-model.js). The body moves with the bar, the
   strap and the g-force (hangOwnPilot there, pilot-pose.js), and the camera only because the head does. Never below the ground. */
function eyesTo() {
  ownEye(_hp, _hlQ.copy(glider.quaternion).conjugate().multiply(camera.quaternion));
  _hp.y += helmetTilt.up * 0.0254; // (the dev panel's offsets)
  _hp.z -= helmetTilt.fwd * 0.0254;
  camera.position.copy(glider.localToWorld(_hp));
  const floor = E.groundAt(_hp.x, _hp.z) + 0.5;
  if (camera.position.y < floor) camera.position.y = floor;
}
function updateStreaks() {
  const op = state === 'flying' && !SW.breakup.on() ? clamp((feelV() - 22) / 25, 0, 0.5) * (1 - stallHush()) : 0;
  streakMat.opacity = op;
  if (op <= 0) return;
  camera.getWorldDirection(tmp);
  const len = S.v * 0.09;
  for (let i = 0; i < STREAKS; i++) {
    const p = streakP[i];
    _p.subVectors(p, camera.position);
    if (_p.dot(tmp) < 2 || _p.lengthSq() > 14400) {
      const a = rand() * Math.PI * 2,
        rr = 4 + rand() * 22;
      p.copy(camera.position).addScaledVector(tmp, 25 + rand() * 80);
      p.x += Math.cos(a) * rr;
      p.y += Math.sin(a) * rr * 0.7;
      p.z += Math.sin(a + 1.3) * rr * 0.4;
    }
    streakPos.set([p.x, p.y, p.z, p.x - S.vdir.x * len, p.y - S.vdir.y * len, p.z - S.vdir.z * len], i * 6);
  }
  streakGeo.attributes.position.needsUpdate = true;
}
