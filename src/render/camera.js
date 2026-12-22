/* Chase camera, look-around, FOV, shake, streak and sun updates.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: config/gliders.js, sim/flight-state.js, app/run-state.js, app/shared.js, input/input-state.js, render/gforce.js, util/util.js,
     render/glider-model.js, sim/wingover.js, sim/landing.js, render/speed-streaks.js, sim/scoring.js,
     THREE (three.js r128, loaded from index.html).
   Used by: render/glider-model.js, input/devices.js, audio/audio.js, app/run-state.js, ui/scoreboard-ui.js, dev/dev-tools.js,
     dev/dev-screen.js, modes/spectate.js, render/crash-fx.js, modes/highlights.js, app/main-loop.js.
*/
'use strict';
/* ---------- Camera ---------- */
/* Speed feel ("you should feel it more when you dive and when you push out... those thresholds were made for the stunt
     wing"): the wind sound, speed streaks, FOV and buzz were set on raw airspeed tuned for the Stunt Wing (streaks from 49 mph), so a Falcon
     diving flat out barely showed any. feelV() maps each glider's own speed range onto that scale: its trim reads as 13 m/s and its fast
     speed (Va + 8 mph) as 40 m/s. The Stunt Wing keeps raw speed. */
function feelV() {
  return GL.arcade || !GL.vFast ? S.v : Math.max(0, 13 + ((S.v - GL.vTrim) * 27) / Math.max(3, GL.vFast - GL.vTrim));
}
// Stall hush ("stalling it gets very quiet and goes very still for a moment"): 0..1, up over 0.25 s as the wing stalls,
// held, then gone by ~1.8 s as the nose drops and the air comes rushing back.
function stallHush() {
  const t = S.stalled && state === 'flying' ? S.stallT || 0 : 0;
  return t > 0 ? U.smooth(0, 0.25, t) * (1 - U.smooth(1.0, 1.8, t)) : 0;
}
// Bar pressure (push-out): how hard the bar is held out, 0..1 (not upright / flaring).
function barPush() {
  return state === 'flying' && !S.upright && !S.stalled ? U.smooth(0.15, 0.9, -input.pitch) : 0;
}
/* At 5x / 10x a thermal turn sweeps the heading round 5-10x as fast on screen ("the camera gets messed up" turning in
     thermals at speed): a plain slerp smoothing then lags tens of degrees behind the turn, and the drawn wing and the head cam pulled apart.
     This eases cur toward tgt in pitch and bank only: the heading always follows at once. (Near vertical, where there is no heading: plain.) */
const _kyF = new V3(),
  _kyA = new THREE.Quaternion(),
  _kyB = new THREE.Quaternion(),
  _kyL = new THREE.Quaternion(),
  _kyY = new V3(0, 1, 0);
const yawOf = (q, out) => {
  _kyF.set(0, 0, -1).applyQuaternion(q);
  return Math.abs(_kyF.y) > 0.92 ? null : out.setFromAxisAngle(_kyY, Math.atan2(-_kyF.x, -_kyF.z));
};
// How far into the 5x / 10x look we are, 0..1: eased over ~0.6 s when the speed is toggled, so the cameras no longer jerk across
//. visFastS = the fast speed last used. Portrait phone ("looks very bad on vertical phone"): the heading follows at
// once (slerpKeepYaw) and only pitch and bank are smoothed; PC and landscape keep the full smoothed look the owner likes.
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
  camMode = camMode === 'chase' ? 'helmet' : 'chase';
  store.set('cam', camMode);
  showFlash(camMode === 'helmet' ? 'HELMET CAM' : 'CHASE CAM', false);
}
const _hp = new V3();
let finK = 0; // 0..1: how far the chase camera has moved into its final-approach framing
/* Wingover framing: while wingovers are on (and for a moment after, so linked ones don't pump the camera) the chase cam
     eases back and up, follows a slow, level track direction instead of the swinging flight path, rolls only a little with the
     wing and looks at the glider rather than past its nose: the whole half-pipe stays in view and the swivel doesn't whip it. */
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
function updateCamera(dt) {
  SW.gf.update(dt); // g-force load for the helmet sink, grey edges, sound and vibration (render/gforce.js)
  if (state === 'menu' || state === 'loading') {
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
  {
    const nw = !SW.FEAT.logDepth && camMode !== 'helmet' ? 1 : 0.3;
    if (camera.near !== nw) {
      camera.near = nw;
      camera.updateProjectionMatrix();
    }
  } // phone: no log depth, so a 1 m near plane in the chase cam (engine-world.js)
  setPilotSelfVisible(camMode !== 'helmet');
  updateLook(dt);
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
  _hpQ.w = 2; // (re-seeded when helmet cam comes back on)
  const woLive = state === 'flying' && typeof WO !== 'undefined' && WO.on;
  woCamHold = woLive ? 2.5 : Math.max(0, woCamHold - dt);
  woCamK = lerp(woCamK, woCamHold > 0 ? 1 : 0, 1 - Math.exp(-dt * (woCamHold > 0 ? 1.2 : 0.8))); // eases in over ~2 s, out a bit slower
  // 5x / 10x (hates the camera while coring thermals): the chase cam uses the same calm framing as a wingover but its track
  // heading is smoothed over ~2.5 REAL seconds (dt here is sim-scaled, so rates are divided by spF), so it stops whipping round the circle.
  // ("the camera orientation doesn't move at all relative to the glider" at 5x / 10x: the old 2.5 s average
  // (0.4/s) left it pointing one way while the glider circled; it now follows at CAM_FAST_TRACK per real second.)
  const spF = 1 + (visFastS - 1) * visFastK,
    kk = Math.max(woCamK, visFastK);
  _ct.set(S.vdir.x, 0, S.vdir.z);
  if (_ct.lengthSq() > 1e-4)
    camTrack.lerp(_ct.normalize(), 1 - Math.exp(-dt * lerp(lerp(6, 0.9, woCamK), CAM_FAST_TRACK / spF, visFastK))).normalize(); // (5x / 10x: follows the glider round a thermal with ~0.25 s of lag, real time)
  upT
    .set(0, 1, 0)
    .lerp(_u, _u.y > 0.35 ? 0.4 : 1)
    .normalize();
  if (kk > 0.001) upT.lerp(_hp.set(0, 1, 0).lerp(_u, 0.3).normalize(), kk).normalize(); // only ~30% of the wing's roll
  if (chaseSnap) camUp.copy(upT);
  else camUp.lerp(upT, 1 - Math.exp(-dt * 4)).normalize();
  const flying = state !== 'ready' && state !== 'launch';
  const onEdge = !flying && S.edgeD >= 0; // cliff launch only; the ramp run (Lookout) keeps the normal chase view
  // Coming in to land: over the landing area from ~200 ft down the chase camera slowly sinks to about the glider's own height,
  // looking along the ground, so you can judge your height over it (it was raised and looking down before).
  finK = lerp(finK, state === 'flying' && S.airT > 8 && landArea() ? U.smooth(60, 12, S.agl) : 0, 1 - Math.exp(-dt * 0.7));
  // On the run the camera follows the real path down the ramp (not a level heading), so at take-off, where the path carries on into
  // the flight direction, it doesn't jump ("the jolt immediately after launch").
  // Standing still the run path is level (runVy 0), so it also takes the slope of the ramp behind the pilot: the camera starts where
  // it will be once the run starts ("starts in a different spot than when motion starts").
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
    .addScaledVector(camUp, onEdge ? 6 : 2.8 - 2.5 * finK);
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
  if (chaseSnap) camPos.copy(desired);
  else camPos.lerp(desired, 1 - Math.exp(-dt * lerp(6, 3.2, kk))); // the chase position; looking around never feeds back into it
  // Look around: orbit the chase position around the glider at the same distance (no zoom), glider dead centre.
  _p.copy(camPos).sub(S.pos);
  const R = _p.length() || 1,
    lookK = U.smooth(0, 0.12, Math.abs(camLook.yawS) + Math.abs(camLook.pitS));
  if (lookK > 0) {
    const hl0 = Math.hypot(_p.x, _p.z) || 1e-3,
      el0 = Math.atan2(_p.y, hl0),
      az0 = Math.atan2(_p.x, _p.z);
    const az = az0 - camLook.yawS,
      el = clamp(el0 - Math.min(0, camLook.pitS), -0.35, 1.35),
      hl = R * Math.cos(el); // (looking up tilts the view instead: below)
    _p.set(Math.sin(az) * hl, R * Math.sin(el), Math.cos(az) * hl);
  }
  camera.position.copy(S.pos).add(_p);
  const gh = E.groundAt(camera.position.x, camera.position.z) + 1.5;
  if (camera.position.y < gh) {
    // under the ground: slide up the sphere (same distance) instead of squashing in
    const dy = Math.min(gh - S.pos.y, R * 0.98);
    _p.y = dy;
    const h = Math.sqrt(Math.max(1e-6, R * R - dy * dy)),
      hl = Math.hypot(_p.x, _p.z) || 1;
    _p.x *= h / hl;
    _p.z *= h / hl;
    camera.position.copy(S.pos).add(_p);
    if (camera.position.y < gh) camera.position.y = gh;
  }
  if (state === 'flying') {
    const sh = Math.max(0, S.v - 28) * 0.004 + Math.max(0, 10 - S.prox) * 0.012 * clearOfLaunch();
    camera.position.x += (Math.random() - 0.5) * sh;
    camera.position.y += (Math.random() - 0.5) * sh;
  }
  camera.up.copy(camUp);
  // on the ramp run the chase cam looks along the glider's nose, down the ramp, as it does once flying (was a level look).
  look
    .copy(S.pos)
    .addScaledVector(flying || !onEdge ? _f : S.heading, 10)
    .addScaledVector(camUp, 0.4 - 0.9 * finK);
  if (kk > 0.001) look.lerp(_hp.copy(S.pos).addScaledVector(camTrack, 4).addScaledVector(camUp, -0.5), kk); // the glider, a little ahead on the track
  look.lerp(_hp.copy(S.pos).addScaledVector(camUp, 0.4), lookK); // while looking around the glider is the centre of the view
  if (camLook.pitS > 0.001) {
    // looking up: the camera stays put and the view tilts up past the glider to the sky and the sail above
    _p.subVectors(look, camera.position);
    const dl = _p.length() || 1,
      hl = Math.hypot(_p.x, _p.z) || 1e-3,
      el = Math.min(Math.atan2(_p.y, hl) + camLook.pitS, 82 * DEG);
    look.set(
      camera.position.x + (_p.x / hl) * Math.cos(el) * dl,
      camera.position.y + Math.sin(el) * dl,
      camera.position.z + (_p.z / hl) * Math.cos(el) * dl
    );
  }
  camera.lookAt(look);
  const fov = lerp(clamp(60 + (feelV() - 17) * 0.65, 58, 92), 64, kk); // steady FOV in wingovers: no zoom pumping
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov = chaseSnap ? fov : lerp(camera.fov, fov, Math.min(1, dt * 3));
    camera.updateProjectionMatrix();
  }
  chaseSnap = false;
}
/* yaw > 0 looks right, pit > 0 looks up. Look-around targets (camLook.yaw/pit, about -1..1, from the mouse or a second finger) become smooth view angles (yawS/pitS): the input is first
     squeezed through a soft limit (it slows into its end stop and stops there, never past it, never bouncing back), then eased toward. */
const LOOK = { chase: { yaw: 150 * DEG, up: 75 * DEG, down: 55 * DEG }, helmet: { yaw: 110 * DEG, up: 35 * DEG, down: 70 * DEG } };
const softLim = (v, lo, hi) => (v >= 0 ? hi * Math.tanh(v / hi) : lo * Math.tanh(v / lo));
function updateLook(dt) {
  const L = LOOK[camMode === 'helmet' ? 'helmet' : 'chase'];
  if (camLook.id === null && !camLook.mouse) {
    camLook.yaw *= Math.exp(-dt * 2);
    camLook.pit *= Math.exp(-dt * 2);
  } // let go and the view eases back
  const ty = softLim(camLook.yaw * L.yaw * 1.25, L.yaw, L.yaw),
    tp = softLim(camLook.pit * (camLook.pit >= 0 ? L.up : L.down) * 1.25, L.down, L.up);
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
const _hpQ = new THREE.Quaternion(0, 0, 0, 2); // the attitude the head's position hangs from (lags pitch and bank a little)
// Helmet tilt: the view sits 5 deg lower by default, and a dev option adds HUD buttons that step it further (SW.helmetTilt.deg,
// + = down toward the ground, saved). Camera only: nothing in the flight reads it.
// The same dev panel also sets the helmet cam's field of view (fov, degrees added to today's), and moves the eye forward /
// back (fwd, inches, + = forward) and up / down (up, inches, + = up) from today's spot. Camera only: nothing here touches the flying.
const HT_LIM = { deg: [-20, 30], fov: [-20, 20], fwd: [-12, 12], up: [-12, 12] };
// ("+10 degrees down, +10 degrees FOV, +1 inch forward ... the standard now for everybody") Those are now the built-in view
// (HELM_BASE), so the panel reads 0 there. Its offsets are saved under new names (…2), so values saved by Build 455's panel (the owner's own
// +10 / +10 / +1 among them) are not added on top again; RESET returns to the new default.
const HELM_BASE = { deg: 15, fov: 10, fwd: 1 }; // tilt down (deg, was 5), FOV added (deg), eye forward (inches) from the Build 438 spot
const HT_KEY = { deg: 'helmetTilt2', fov: 'helmetFov2', fwd: 'helmetFwd2', up: 'helmetUp2' };
const helmetTilt = (SW.helmetTilt = {
  deg: +(store.get(HT_KEY.deg) || 0) || 0,
  fov: +(store.get(HT_KEY.fov) || 0) || 0,
  fwd: +(store.get(HT_KEY.fwd) || 0) || 0,
  up: +(store.get(HT_KEY.up) || 0) || 0,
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
function helmetView(dt) {
  // On the ramp run and the first seconds of the launch dive the head looks a further 10 deg down the ramp, easing out by ~2.5 s.
  const lnod = state === 'ready' || state === 'launch' ? 1 : state === 'flying' && S.ldT0 ? 1 - U.smooth(0.6, 2.5, S.airT) : 0;
  const yw = camLook.yawS,
    pt = camLook.pitS - 10 * DEG * lnod - (HELM_BASE.deg + helmetTilt.deg) * DEG;
  // The head hangs with the pilot: it moves with the weight shift and the bar (helmetEyeLocal, glider-model.js), past the base tube when
  // pulled in, and the glider, its bar and wing, moves around it. The neck turns the head a little sideways.
  // Less "bobble head" ("especially pitch, especially on PC"): the eye hangs 1.3 m under the keel, so every pitch twitch of
  // the wing swung the head through the air, and the bar slid it forward and back 1:1 with the input. Now the head hangs like the pilot does:
  // its position follows the wing's pitch and bank over ~0.3 s (heading at once: slerpKeepYaw) and its slide with the bar eases over ~0.45 s.
  // Where it looks is unchanged (still the wing's own attitude, steadied by helmetQ below).
  S.eyeP = dt > 0 && S.eyeP != null ? lerp(S.eyeP, input.pitch || 0, 1 - Math.exp(-dt * 2.2)) : input.pitch || 0;
  if (_hpQ.w === 2 || dt <= 0 || state !== 'flying') _hpQ.copy(S.q);
  else slerpKeepYaw(_hpQ, S.q, 1 - Math.exp(-dt * 3));
  helmetEyeLocal(_hlR);
  _hlR.x += 0.12 * Math.sin(yw);
  _hp
    .copy(_hlR)
    .applyQuaternion(visFastK > 0.005 && state === 'flying' ? glider.quaternion : _hpQ)
    .add(S.pos); // (5x / 10x: the wing as drawn, smoothed)
  // Upright (final, flare, landing) the head is the pilot's own helmet: the flare pitches the wing and swings the body (src/sim/landing.js),
  // so take the eye from the body itself, blended in as the pilot comes upright. Never below the ground.
  const upK = 1 - U.smooth(0.2, 0.9, S.pose || 0);
  if (upK > 0.001) {
    glider.updateMatrixWorld(true);
    _hlR.set(0, -0.2, -1.05);
    body.localToWorld(_hlR);
    _hp.lerp(_hlR, upK);
  }
  _hp.add(_hlR.set(0, helmetTilt.up * 0.0254, -(HELM_BASE.fwd + helmetTilt.fwd) * 0.0254).applyQuaternion(glider.quaternion)); // (dev, Build 455: the eye moved forward / up, inches, prone and upright)
  const gy = E.groundAt(_hp.x, _hp.z) + 0.5;
  if (_hp.y < gy) _hp.y = gy;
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
  camera.position.copy(_hp);
  camera.up.copy(_hlU);
  {
    const gf = SW.gf,
      sk = (0.11 * gf.load - 0.09 * gf.float) * (1 - stallHush());
    if (sk) camera.position.addScaledVector(_hlU, -sk);
  } // g-force: the head sinks into the harness under load, floats up when light
  if (state === 'flying' && !(typeof simSpeed !== 'undefined' && simSpeed > 1)) {
    const hu = 1 - stallHush(),
      sh = (Math.max(0, feelV() - 28) * 0.002 + Math.max(0, 8 - S.prox) * 0.008) * hu,
      tt = S.airT || 0;
    camera.position.x += 0.5 * Math.sin(tt * 31) * sh;
    camera.position.y += 0.5 * Math.sin(tt * 23 + 1) * sh;
  } // a smooth buzz, not a random jitter
  else if (launchFlutterK > 0.001) {
    const sh = 0.012 * launchFlutterK,
      tt = launchFlutterT;
    camera.position.x += 0.5 * Math.sin(tt * 31) * sh;
    camera.position.y += 0.5 * Math.sin(tt * 23 + 1) * sh;
  } // (standing and on the run: the wind's pressure on the wing, main-loop.js)
  camera.lookAt(_hlR.copy(camera.position).addScaledVector(_hlD, 30));
  // The head steadies the view a little: it follows the wing's every twitch only over ~0.1 s, so turbulence and key taps no longer jerk it.
  if (helmetQ.w === 2 || dt <= 0) helmetQ.copy(camera.quaternion);
  else if (visFastK > 0.005) visSlerp(helmetQ, camera.quaternion, 1 - Math.exp(-dt * lerp(11, 3.5, visFastK)));
  else helmetQ.slerp(camera.quaternion, 1 - Math.exp(-dt * 11)); // (5x / 10x: much steadier)
  camera.quaternion.copy(helmetQ);
  const hf = clamp(66 + (feelV() - 17) * 0.45, 64, 87) + HELM_BASE.fov + helmetTilt.fov - 7 * SW.gf.load + 5 * SW.gf.float; // (8 deg narrower than before, so the bar shows more: the owner, Build 438) // (g-force: the view narrows under load, widens when light)
  if (Math.abs(camera.fov - hf) > 0.05) {
    camera.fov = lerp(camera.fov, hf, Math.min(1, dt * 3));
    camera.updateProjectionMatrix();
  }
}
function updateStreaks() {
  const op = state === 'flying' ? clamp((feelV() - 22) / 25, 0, 0.5) * (1 - stallHush()) : 0;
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
