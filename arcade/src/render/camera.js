/* Chase camera, look-around, FOV, shake, streak and sun updates.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, sim/flight-state.js, app/run-state.js, render/glider-model.js, input/input-state.js, render/speed-streaks.js,
     sim/scoring.js.
   Used by: input/devices.js, app/run-state.js, ui/scoreboard-ui.js, app/main-loop.js.
*/
'use strict';
/* ---------- Camera ---------- */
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
const snapCamera = () => {
  camPos.copy(S.pos).addScaledVector(S.heading, -12);
  camPos.y += 3;
  camUp.set(0, 1, 0);
};
function updateCamera(dt) {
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
  body.visible = camMode !== 'helmet';
  if (camMode === 'helmet') {
    _hp.copy(S.pos).addScaledVector(_u, -1.3).addScaledVector(_f, -0.7);
    camera.position.copy(_hp);
    camera.up.copy(_u);
    if (state === 'flying') {
      const sh = Math.max(0, S.v - 28) * 0.002 + Math.max(0, 8 - S.prox) * 0.008;
      camera.position.x += (Math.random() - 0.5) * sh;
      camera.position.y += (Math.random() - 0.5) * sh;
    }
    camera.lookAt(_hp.addScaledVector(_f, 30));
    const hf = clamp(74 + (S.v - 17) * 0.45, 72, 95);
    if (Math.abs(camera.fov - hf) > 0.05) {
      camera.fov = lerp(camera.fov, hf, Math.min(1, dt * 3));
      camera.updateProjectionMatrix();
    }
    return;
  }
  upT
    .set(0, 1, 0)
    .lerp(_u, _u.y > 0.35 ? 0.4 : 1)
    .normalize();
  camUp.lerp(upT, 1 - Math.exp(-dt * 4)).normalize();
  const flying = state !== 'countdown' && state !== 'launch';
  const onEdge = !flying && S.edgeD >= 0; // cliff launch only; the ramp run (Lookout) keeps the normal chase view
  desired
    .copy(S.pos)
    .addScaledVector(flying ? S.vdir : S.heading, -(onEdge ? 9 : 10.5 + S.v * 0.1))
    .addScaledVector(camUp, onEdge ? 6 : 2.8);
  // On the launch edge: a little to the side and higher, so you see the glider standing over the drop.
  if (onEdge) ((desired.x += S.heading.z * 4), (desired.z -= S.heading.x * 4));
  camPos.lerp(desired, 1 - Math.exp(-dt * 6));
  if (camLook.id === null) {
    camLook.yaw *= Math.exp(-dt * 2.5);
    camLook.pit *= Math.exp(-dt * 2.5);
  } // let go and the view eases back behind the glider
  const kl = 1 - Math.exp(-dt * 12);
  camLook.yawS += (camLook.yaw - camLook.yawS) * kl;
  camLook.pitS += (camLook.pit - camLook.pitS) * kl;
  const lookMag = Math.min(1, Math.abs(camLook.yawS) * 1.2 + Math.abs(camLook.pitS) * 1.5);
  if (lookMag > 0.002) {
    // orbit the camera around the pilot: slide right to look right, down to look from above
    _p.copy(camPos).sub(S.pos);
    const cy = Math.cos(camLook.yawS),
      sy = Math.sin(camLook.yawS),
      x = _p.x * cy + _p.z * sy,
      z = -_p.x * sy + _p.z * cy;
    _p.x = x;
    _p.z = z;
    const hl = Math.hypot(_p.x, _p.z) || 1,
      cp = Math.cos(camLook.pitS),
      sp = Math.sin(camLook.pitS),
      hh = hl * cp + _p.y * sp,
      yy = -hl * sp + _p.y * cp;
    _p.x *= hh / hl;
    _p.z *= hh / hl;
    _p.y = yy;
    camPos.copy(S.pos).add(_p);
  }
  const gh = E.groundAt(camPos.x, camPos.z) + 1.5;
  if (camPos.y < gh) camPos.y = gh;
  camera.position.copy(camPos);
  if (state === 'flying') {
    const sh = Math.max(0, S.v - 28) * 0.004 + Math.max(0, 10 - S.prox) * 0.012 * clearOfLaunch();
    camera.position.x += (Math.random() - 0.5) * sh;
    camera.position.y += (Math.random() - 0.5) * sh;
  }
  camera.up.copy(camUp);
  look
    .copy(S.pos)
    .addScaledVector(flying ? _f : S.heading, 10)
    .addScaledVector(camUp, 0.4);
  if (lookMag > 0.002) look.lerp(_p.copy(S.pos).addScaledVector(camUp, 0.4), Math.min(1, lookMag * 10)); // while looking around the glider stays dead centre
  camera.lookAt(look);
  const fov = clamp(60 + (S.v - 17) * 0.65, 58, 92);
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov = lerp(camera.fov, fov, Math.min(1, dt * 3));
    camera.updateProjectionMatrix();
  }
}
function updateStreaks() {
  const op = state === 'flying' ? clamp((S.v - 22) / 25, 0, 0.5) : 0;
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
