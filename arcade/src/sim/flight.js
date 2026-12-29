/* THE FLIGHT MODEL: stepLaunch() (ramp run) and step(dt) (one flight step). See docs/PHYSICS.md section 2.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, sim/flight-state.js, app/run-state.js, input/devices.js, input/input-state.js, audio/audio.js, config/gliders.js,
     sim/wind.js, world/thermals.js, util/util.js, THREE (three.js r128, loaded from index.html).
   Used by: audio/audio.js, app/main-loop.js.
*/
'use strict';
const K_DRAG = 0.0011, // drag of the wing (x speed squared), and in cross-country flights
  K_XC = 0.00045;
/* Cliff launch: the pilot stands on the very edge, leans the glider forward, takes two steps and
     dives off nose-down. The dive builds speed fast; then the glider flies out of it on its own. */
const LEAN_T = 0.55,
  LEAN_STEP = 2.2,
  DIVE_PITCH = 45 * DEG,
  DIVE_SPEED = 13,
  DIVE_HOLD = 1.4;
function stepLaunch(dt) {
  if (S.edgeD < 0) {
    runLaunch(dt);
    return;
  }
  S.launchT += dt;
  const k = clamp(S.launchT / LEAN_T, 0, 1),
    yaw = Math.atan2(-S.heading.x, -S.heading.z);
  // Lean and step until the ground has fallen away under the pilot (or 3 s, whichever first).
  const over = E.groundAt(S.pos.x, S.pos.z) < S.launchG - 3;
  if ((k < 1 || !over) && S.launchT < 3) {
    S.v = LEAN_STEP / LEAN_T;
    S.pos.addScaledVector(S.heading, S.v * dt);
    S.pos.y = Math.max(E.groundAt(S.pos.x, S.pos.z), S.launchG - 0.3 * k) + 2.7;
    S.q.setFromEuler(new THREE.Euler(lerp(10, -25, k * k) * DEG, yaw, 0, 'YXZ'));
    S.agl = 0;
    return;
  }
  state = 'flying';
  calibrate();
  touch.x0 = touch.x;
  touch.y0 = touch.y;
  input.roll = 0;
  input.pitch = 0;
  S.airT = 0;
  S.vario = 0; // same hand-over as the ramp launch (launch guard and assist start now)
  S.q.setFromEuler(new THREE.Euler(-DIVE_PITCH, yaw, 0, 'YXZ'));
  S.vdir.copy(S.heading).multiplyScalar(Math.cos(DIVE_PITCH)).setY(-Math.sin(DIVE_PITCH)).normalize();
  S.v = DIVE_SPEED;
  S.prevV = S.v;
  S.diveT = DIVE_HOLD;
  showFlash('CLIFF DIVE!', 'trick');
  beep(1040, 0.2, 0.14);
  vibrate(50);
}
function runLaunch(dt) {
  S.v = Math.min(RUN_SPEED, S.v + RUN_ACCEL * dt);
  S.pos.addScaledVector(S.heading, S.v * dt);
  S.gs = S.v;
  const g = E.groundAt(S.pos.x, S.pos.z),
    rl = E.world.start.runLen;
  S.runD = (S.runD || 0) + S.v * dt;
  if (rl ? S.runD >= rl : g < S.launchG - 3) {
    state = 'flying';
    calibrate();
    touch.x0 = touch.x;
    touch.y0 = touch.y;
    input.roll = 0;
    input.pitch = 0;
    S.airT = 0;
    S.prevV = S.v;
    S.vario = 0;
    const yaw = Math.atan2(-S.heading.x, -S.heading.z);
    S.q.setFromEuler(new THREE.Euler(-6 * DEG, yaw, 0, 'YXZ'));
    S.vdir.copy(S.heading);
    S.pos.y = Math.max(S.pos.y, g + 2.9);
    showFlash('AIRBORNE', 'trick');
    beep(1040, 0.2, 0.14);
  } else {
    S.launchG = Math.max(S.launchG, g);
    S.pos.y = g + 2.7;
    S.agl = 0;
  }
}
let rr_buf = 0,
  warnT = 0;
function step(dt) {
  axes();
  const bank = Math.atan2(-_r.y, _u.y),
    gam = Math.asin(clamp(_f.y, -1, 1));
  // too slow, or too slow for the attitude (steep nose-up, or over the top / upside down): the wing stalls
  if ((S.v < V_STALL || (!GL.arcade && S.v < V_STALL * 1.45 && (Math.abs(bank) > 105 * DEG || gam > 58 * DEG))) && !S.stalled) {
    S.stalled = true;
    S.stallT = 0;
    showFlash('STALL', 'bad');
    beep(300, 0.3, 0.12);
  }
  if (S.stalled) S.stallT = (S.stallT || 0) + dt;
  if (S.stalled && S.v > V_RECOVER && gam < -10 * DEG && (GL.arcade || S.stallT > 2.4)) S.stalled = false; // a real stall: the nose drops and the wing mushes for a couple of seconds before it flies again
  // Stall while banked, still holding the turn hard and pulling the nose up: the glider drops into a flat spin.
  if (S.stalled && !S.spin && Math.abs(bank) > SPIN_BANK && input.roll * Math.sign(bank) > 0.65 && input.pitch < -0.35) {
    S.spin = Math.sign(bank);
    S.spinRec = 0;
    S.spinAcc = 0;
    showFlash('FLAT SPIN · CENTRE + PUSH TO RECOVER', 'bad');
    beep(180, 0.5, 0.14);
    vibrate([80, 40, 80]);
  }
  if (S.spin) {
    stepSpin(dt);
    return;
  }
  const ia = clamp(((S.airT = (S.airT || 0) + dt) - 0.8) / 2.2, 0, 1),
    lg = state === 'flying' ? clamp(1 - (S.airT - 5) / 3, 0, 1) : 0; // launch guard: for the first 5 s off the ramp you cannot dive or bank hard (eases off by 8 s)
  const r = clamp((S.stalled ? input.roll * 0.4 : input.roll) * ia, -1 + 0.65 * lg, 1 - 0.65 * lg),
    p = Math.min(input.pitch * ia, 1 - 0.8 * lg); // launch assist: controls fade in over the first 3 s
  // Wills Wing gliders can loop, but only with a lot of speed and a firm pull: it has to start near top speed, and the climb bleeds off about 2g/rate of speed, so a late or lazy pull runs out of energy over the top.
  if (!GL.arcade) {
    if (S.loopOn) {
      if (p > -0.5 || Math.abs(r) > 0.6 || S.v < GL.vFast * 0.4 || S.stalled) S.loopOn = false;
    } else if (S.hardP > 0.3 && Math.abs(r) < 0.3 && !S.stalled && S.v > GL.vFast * GL.loopV && _u.y > 0.5) S.loopOn = true;
  } // a loop is a straight pull; add roll and it becomes a wingover
  const mush = S.stalled ? 0 : U.smooth(V_STALL * 1.5, V_STALL * 1.08, S.v),
    ma = 1 - 0.6 * mush; // near the stall the wing goes mushy: slow to respond, sinking
  S.hardR = Math.abs(r) > HARD ? (S.hardR || 0) + dt : 0;
  S.hardP = p < -HARD ? (S.hardP || 0) + dt : 0; // how long the control has been held at its limit
  const looping = GL.arcade ? !S.stalled && S.hardP > 0.3 && S.v > 12 : !!S.loopOn;
  const sk0 = 1,
    sk = 1; // the Wills Wing gliders use the stunt wing's control feel, scaled down per model (see GLIDERS)
  S.warn = state === 'flying' && !S.stalled && S.airT > 3 ? clamp((V_STALL * 1.3 - S.v) / (V_STALL * 0.3), 0, 1) : 0; // approaching the stall: HUD warning, beeps and a wing buffet
  turbulence();
  // Wingover: with full roll while fast (above manoeuvring speed Va) the wing can be thrown past vertical, up to 140 deg of bank; as the speed bleeds off in the turn the limit eases back to 86 deg and the wing rolls out
  S.vPeak = Math.max(S.v, (S.vPeak || S.v) - 5 * dt);
  const vEff = S.vPeak; // the speed you rolled in with counts for a moment while it bleeds off, so a wingover can be carried over the top
  const wo = GL.arcade || S.stalled ? 0 : U.smooth(0.5, 0.8, Math.abs(r)),
    bankCap = GL.arcade
      ? 0
      : lerp(
          lerp(Math.min(GL.bankMax * (1 + (0.12 * (sk0 - 1)) / 0.6), 86 * DEG), 140 * DEG, wo * U.smooth(GL.va * 0.74, GL.va * 0.92, vEff)),
          176 * DEG,
          wo * U.smooth(GL.va * 0.78, GL.va * 1.0, vEff)
        );
  const rs = 1 - 0.5 * U.smooth(0.3, 0.8, -p) * U.smooth(115 * DEG, 80 * DEG, Math.abs(bank)); // pulling while rolling in: the roll-in is a little slower so the nose can climb before the wing is thrown over
  const rr = !GL.arcade
    ? (looping ? r * 0.6 + turb.roll + GL.loopSkew * 0.55 * Math.sin(S.loopAcc * 0.5 + 0.6) : 0) +
      (looping ? 0 : 0) +
      (looping ? 0 : clamp((r * bankCap - bank) * GL.rollGain * sk, -GL.rollMax * sk * rs * ma, GL.rollMax * sk * rs * ma) + turb.roll)
    : !S.stalled && S.hardR > 0.3 && S.v > 12
      ? Math.sign(r) * 2.5 * Math.min(1, S.v / 18)
      : looping
        ? r * 1.2
        : clamp((r * 80 * DEG - bank) * 3, -2.4 * ma, 2.4 * ma);
  let pr;
  if (S.stalled) pr = clamp((-38 * DEG - gam) * 3, -2.2, 2.2) * (_u.y < 0 ? -1 : 1) - 0.4;
  else if (looping)
    pr = GL.arcade
      ? 1.65 * Math.min(1, S.v / 22)
      : GL.loopRate * Math.min(1, S.v / (GL.vFast * 0.6)) * (1 - 0.3 * GL.loopSkew * Math.sin(S.loopAcc * 0.9 + 0.4)); // a Wills Wing loop is lopsided: the pull is uneven and the wing leans, never a perfect circle
  else if (GL.arcade)
    pr =
      clamp(((p >= 0 ? -4 - p * 48 : -4 - p * 22 * (1 - mush)) * DEG - gam - (p > -0.4 ? 20 * DEG * mush : 0)) * 2.4, -1.6, 1.6 * ma) *
      _u.y; // mushy and slow: the nose will not come up; let go and it dives to regain speed
  else {
    // bar commands airspeed; nose-up is capped so there is no loop
    const pe = p < 0 ? -Math.pow(-p, 0.7) : p; // a partial pull already takes most of the bar travel
    const g0 = Math.asin(clamp(polarSink(Math.max(S.v, 5)) / Math.max(S.v, 5), 0, 0.9)); // the glide angle at the current speed: the attitude that just holds this speed
    const vc0 = pe < 0 ? lerp(lerp(GL.vTrim, GL.vSlow, -pe), GL.vSlow - 3.2, U.smooth(0.62, 0.84, -pe)) : GL.vTrim; // bar out: slower; bar fully out and held: below stall speed
    if (p > 0.2) S.vHold = Math.max(S.vHold || 0, S.v * Math.min(1, p * 1.4)); // speed built up in a dive is remembered
    S.vHold = Math.max(vc0, (S.vHold || vc0) - 1.3 * dt); // ...and bleeds away only slowly once you let go
    const vc = pe < -0.1 ? vc0 : S.vHold;
    let gt = clamp(
      -g0 + (S.v - vc) * (S.v < vc ? GL.kVd * (1 + 0.8 * mush) : GL.kV * (1 + 2 * Math.max(0, -pe))) * DEG,
      -GL.maxDn,
      Math.min(GL.maxUp, 74 * DEG)
    ); // pulling in at speed zooms steeply (up to ~75 deg) and the climb eases off as the speed bleeds away
    if (p > 0) gt = lerp(gt, Math.min(gt, -(Math.min(g0, 10 * DEG) + p * GL.dive * DEG)), U.smooth(0.08, 0.35, p)); // pushing the bar in is a dive angle like the stunt wing: held as long as you hold it, not just until a target speed is reached
    if (gt > 0) gt *= U.smooth(V_STALL * 1.5, V_STALL * 2.6, S.v); // the zoom tops out gracefully as the speed runs low instead of pitching into a stall
    pr =
      clamp((gt - gam) * GL.pGain * sk, -GL.pRate * sk, GL.pRate * sk * ma) *
        (gt > gam ? clamp(_u.y * 1.2 + 0.4, 0, 1) : Math.max(_u.y, 0)) +
      turb.pitch; // a pull-up keeps most of its authority into a banked climbing turn (the front half of a wingover)
    pr += -1.1 * Math.max(0, Math.sin(gam)) * U.smooth(70 * DEG, 115 * DEG, Math.abs(bank)) * clamp(_u.y / 0.3, -1, 1); // over the top of a wingover (banked past vertical) the wing no longer holds the nose up: it falls through toward the ground
  }
  // Cliff dive: hold the nose down for a moment after leaving the edge, unless the pilot pulls out.
  if (S.diveT > 0) {
    S.diveT -= dt;
    if (p > -0.4 && !S.stalled) pr = clamp((-DIVE_PITCH - gam) * 3, -2, 2) * _u.y;
  }
  if (S.warn > 0) {
    rr_buf = 0.4 * S.warn * Math.sin(S.airT * 23);
    pr += 0.3 * S.warn * Math.sin(S.airT * 17 + 1);
  } else rr_buf = 0;
  _qa.setFromAxisAngle(AX, pr * dt);
  S.q.multiply(_qa);
  _qa.setFromAxisAngle(AZ, -(rr + rr_buf) * dt);
  S.q.multiply(_qa);
  _qa.setFromAxisAngle(AY, ((-G * -_r.y) / Math.max(S.v, 7)) * TURN * sk * dt);
  S.q.premultiply(_qa);
  S.q.normalize();
  axes();
  S.vdir.lerp(_f, 1 - Math.exp(-dt * (S.stalled ? 2.5 : 5))).normalize();
  let drag;
  if (GL.arcade) {
    const load = 1 + ((Math.abs(pr) * S.v) / G) * 0.2 + Math.abs(_r.y) * 0.4;
    drag = (xcMode() ? K_XC : K_DRAG) * S.v * S.v * load;
    if (S.v > 40) drag += (S.v - 40) * 0.6;
  } else {
    // drag straight off the glider's own polar; banking and pulling up load the wing and raise the induced part
    const n2 = 1 + 1.0 * _r.y * _r.y + ((Math.abs(pr) * S.v) / G) * 0.25;
    drag = (G * ((GL.pa * n2) / S.v + GL.pb * (1 - 0.35 * U.smooth(GL.vTrim, GL.vFast, S.v)) * S.v * S.v * S.v)) / S.v; // a clean wing at speed: less drag, so a dive's energy lasts through a wingover
    if (S.v > GL.vneSim) drag += (S.v - GL.vneSim) * GL.dragHi;
  }
  S.v = clamp(S.v + (-G * S.vdir.y - drag) * dt, 5, 66);
  S.vel.copy(S.vdir).multiplyScalar(S.v);
  S.lift = E.liftAt(S.pos);
  S.vel.y += S.lift + turb.w - (xcMode() && GL.arcade ? 0.2 : 0);
  if (!racing()) SW.thermalPull(S.pos, S.climb, dt);
  if (S.stalled) S.vel.y -= GL.arcade ? 3 : GL.stallSink;
  else S.vel.y -= (GL.arcade ? 1.5 : 1.1) * mush;
  S.pos.addScaledVector(S.vel, dt);
  if (state === 'flying' && S.airT < 8 && S.prox < 6) S.pos.y += Math.min((6 - S.prox) * 2, 3) * clamp(1 - (S.airT - 4) / 4, 0, 1) * dt; // launch cushion: for the first few seconds the air under the lip holds you off the slope and trees
  windAt(S.pos.y, wind);
  S.pos.x += (wind.x + turb.x) * dt;
  S.pos.z += (wind.z + turb.z) * dt;
  S.gs = Math.hypot(S.vel.x + wind.x + turb.x, S.vel.z + wind.z + turb.z); // the whole air mass carries you
  S.climb = S.vel.y;
  {
    // total-energy vario: vertical speed plus the height-equivalent of speed gained or lost, so pulling up or diving does not fake lift
    const te = clamp(S.vel.y + (S.v * (S.v - S.prevV)) / Math.max(dt, 1e-3) / G, -15, 15);
    S.prevV = S.v;
    S.vario += (te - S.vario) * (1 - Math.exp(-dt / 0.6));
  }
  if (state === 'flying') {
    S.maxV = Math.max(S.maxV, S.v);
    trackTricks(dt, pr, rr);
  }
}
/* Flat spin: nose near level, glider rotating about its vertical axis and dropping fast.
     Holding the turn keeps it spinning; centre the roll and push the nose down for about a second to break out
     into a steep dive (still stalled until the speed is back). */
function stepSpin(dt) {
  axes();
  const hold = input.roll * S.spin,
    rate = SPIN_RATE * (0.8 + 0.4 * clamp(hold, 0, 1));
  S.spinRec = hold < 0.2 && input.pitch > 0.3 ? S.spinRec + dt : Math.max(0, S.spinRec - dt * 0.5);
  let yaw = Math.atan2(-_f.x, -_f.z) - S.spin * rate * dt;
  const wob = Math.sin(elapsed * 7) * 4 * DEG,
    out = S.spinRec >= SPIN_EXIT;
  S.q.setFromEuler(new THREE.Euler(out ? -55 * DEG : -14 * DEG + wob, yaw, -S.spin * 18 * DEG + wob, 'YXZ'));
  axes();
  _hf.set(_f.x, 0, _f.z).normalize();
  S.vel.copy(_hf).multiplyScalar(3).setY(-SPIN_SINK);
  S.lift = E.liftAt(S.pos);
  S.vel.y += S.lift;
  S.v = out ? 14 : 8;
  S.vdir.copy(S.vel).normalize();
  S.pos.addScaledVector(S.vel, dt);
  S.climb = S.vel.y;
  S.gs = Math.hypot(S.vel.x, S.vel.z);
  S.vario += (S.vel.y - S.vario) * (1 - Math.exp(-dt / 0.6));
  S.prevV = S.v;
  if (out) {
    S.spin = 0;
    S.vdir.copy(_f);
    showFlash('RECOVERED', 'trick');
    beep(660, 0.12, 0.12);
    return;
  }
  if (state !== 'flying') return;
  S.spinAcc += rate * dt;
  if (S.spinAcc > Math.PI * 2) {
    S.spinAcc -= Math.PI * 2;
    if (!xcMode()) award('FLAT SPIN', 600, 1);
  }
}
const _hf = new V3();
