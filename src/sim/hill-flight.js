/* The training hills: their own launch run, a quicker answer to the bar, and landings on the wheels (docs/TRAINING-HILLS.md).
   Everything here counts only where everybody stays upright (staysUpright, sim/launch.js); the other sites keep their launch and landing.
     run     the feet leave the ground by airspeed, after the distance that the hill gives in calm air. No forced speed, no dive
     touch   the glider reached the ground: a real flare is carried by the feet; anything else goes onto the wheels. A flare that is too weak or too
             late drops the glider onto them: a belly flop
     step    rolling: the wheels carry the glider on, down the slope and across the field, until the grass has stopped it. Fast enough and pushed out it
             flies again
     drag    0 .. 1: how far the ground has pushed the pilot down flat behind the bar (render/pilot-pose.js: dragged)
   To change: LIFT, FLARE, GRASS and QUICK.
   Uses: util/util.js, sim/flight-state.js, launch.js, landing.js, scoring.js (land), collision.js (crashCause), render/lesson-gear.js, world/worlds/hills.js.
   Used by: sim/flight.js, sim/ground-effect.js, app/main-loop.js, app/run-state.js, render/glider-model.js.
*/
'use strict';
SW.hillFlight = (() => {
  const LIFT = 1.28, // x stall speed: the air over the wing that carries the pilot off the ground
    FEET = 2.7, // m: the hang point over the ground, standing
    WHEELS = 1.95, // m: the same with the wheels on the ground (as the body probe in sim/collision.js)
    FLARE = { real: 0.75, slow: 1.02, some: 0.15, sink: 2.6 }, // a push this hard and a speed under slow x stall lands on the feet; some: it was at least tried; sink: m/s, more is a flop
    GRASS = { mown: 0.95, tall: 2.2, air: 0.012 }, // m/s per s that rolling costs (the pilot's knees and feet drag too), and the air's part per (m/s)²
    HARD = { bank: 40 * DEG, sink: 7.5 }; // steeper or faster into the ground than this is still a crash
  /* How much sooner the glider answers the bar than elsewhere. Only the start of the answer: the fastest roll and pitch stay as they are
     (GL.rollMax, GL.pRate). */
  const QUICK = { roll: 1.3, pitch: 1.35, path: 8, pullE: 0.86, pullK: 1.25 };
  const on = () => staysUpright();

  /* ---------- The run ---------- */
  function run(dt) {
    const st = E.world.start,
      lift = V_STALL * LIFT,
      gain = (lift * lift) / (2 * st.runLen); // m/s per s: in calm air this gives lift after runLen metres
    S.v = Math.min(lift * 1.3, S.v + gain * dt);
    S.pos.addScaledVector(S.heading, S.v * dt);
    S.gs = S.v;
    S.runD = (S.runD || 0) + S.v * dt;
    const g = E.groundAt(S.pos.x, S.pos.z);
    if (!launchControl(dt, S.v)) return;
    const slope = downhill(S.heading.x, S.heading.z),
      air = S.v + LW.head;
    S.pos.y = g + FEET;
    S.agl = 0;
    S.launchG = g;
    // From about level to a little nose down, never as far as on a ramp
    const att = lerp(standAtt(), -6 + 0.5 * S.lA, U.smooth(0, st.runLen * 0.8, S.runD));
    S.runAtt = att;
    setAttitude(att * DEG, headYaw(), -S.lB * DEG);
    if (air < lift || S.runD < 2) return;
    takeOff();
    S.ldT = S.ldT0 = S.diveT = 0;
    S.lwK = 0;
    S.v = S.prevV = air;
    // the path follows the hill for a moment, a little flatter than it
    const down = clamp(slope * 0.45, 2 * DEG, 20 * DEG);
    S.vdir.copy(S.heading).multiplyScalar(Math.cos(down)).setY(-Math.sin(down)).normalize();
    setAttitude(-down, headYaw(), -0.6 * S.lB * DEG);
    showFlash('AIRBORNE', 'trick');
    beep(1040, 0.2, 0.14);
  }
  // How steeply the ground falls away in the direction (dx, dz), rad
  function downhill(dx, dz, r = 1.5) {
    return Math.atan2(E.groundAt(S.pos.x - dx * r, S.pos.z - dz * r) - E.groundAt(S.pos.x + dx * r, S.pos.z + dz * r), 2 * r);
  }

  /* ---------- Reaching the ground ---------- */
  // Each step in the air: how hard the last flare was, and the ground that pushes the pilot flat when the glider sinks to the wheels without one
  function low(dt) {
    S.flPk = Math.max(S.fl || 0, (S.flPk || 0) - dt * 0.6);
    const h = S.pos.y - E.groundAt(S.pos.x, S.pos.z),
      to = S.airT > 1 && S.flPk < FLARE.some ? U.smooth(2.6, 2.05, h) : 0;
    S.dragK = lerp(S.dragK || 0, to, Math.min(1, dt * 7));
  }
  // The glider touched something. True: it is dealt with (landed on the feet, or rolling); false: a crash like everywhere else
  function touch() {
    if (!on() || crashCause !== 'ground' || state !== 'flying') return false;
    axes();
    const bank = Math.abs(Math.atan2(-_r.y, _u.y)),
      sink = -S.vel.y;
    if (bank > HARD.bank || sink > HARD.sink) return false;
    const flare = S.flPk || 0;
    if (!S.dart && flare > FLARE.real && (S.flareSt > 0 || S.v < V_STALL * FLARE.slow)) {
      S.landKind = S.flareSt > 0 || S.v < V_STALL * 0.85 ? (sink < FLARE.sink ? 'perfect' : 'firm') : 'runout';
      land();
      return true;
    }
    const flop = flare > FLARE.some || sink > FLARE.sink;
    S.rolling = { t: 0, m: 0, flop };
    S.v = Math.max(1.5, Math.hypot(S.vel.x, S.vel.z) * (flop ? 0.75 : 0.96));
    S.vdir.set(S.vel.x, 0, S.vel.z);
    if (S.vdir.lengthSq() < 0.01) S.vdir.set(_f.x, 0, _f.z);
    S.vdir.normalize();
    S.stalled = S.dart = false;
    S.stallT = S.fl = S.flareSt = 0;
    showFlash(flop ? 'BELLY FLOP!' : 'ON THE WHEELS', flop ? 'bad' : 'trick');
    beep(flop ? 120 : 190, flop ? 0.25 : 0.12, 0.2);
    vibrate(flop ? [60, 30, 90] : 30);
    return true;
  }

  /* ---------- Rolling ---------- */
  function step(dt) {
    const R = S.rolling,
      G_ = SW.hillsGround;
    R.t += dt;
    S.airT += dt;
    const dir = S.vdir.setY(0).normalize(),
      steer = -0.5 * input.roll * Math.min(1, S.v / 5) * dt;
    dir.applyAxisAngle(AY, steer);
    const slope = downhill(dir.x, dir.z),
      grass = lerp(GRASS.mown, GRASS.tall, G_ && G_.tall ? clamp(G_.tall(S.pos.x, S.pos.z), 0, 1) : 0) * (R.flop && R.t < 0.7 ? 2 : 1);
    S.v = Math.max(0, S.v + (G * Math.sin(slope) - grass - GRASS.air * S.v * S.v) * dt);
    S.pos.addScaledVector(dir, S.v * dt);
    R.m += S.v * dt;
    SW.wheels.turn(S.v * dt);
    S.pos.y = E.groundAt(S.pos.x, S.pos.z) + WHEELS;
    S.vel.copy(dir).multiplyScalar(S.v);
    S.vel.y = -Math.tan(slope) * S.v;
    S.gs = S.prevV = S.v;
    S.climb = S.vario = S.vel.y;
    S.agl = 0;
    S.dragK = lerp(S.dragK || 0, 1, Math.min(1, dt * (R.flop ? 14 : 7)));
    // The wing lies level on its wheels: along the slope, the nose bobbing once after a flop
    const side = downhill(-dir.z, dir.x),
      bob = R.flop ? -9 * Math.exp(-R.t * 4) * Math.sin(R.t * 13) : 0;
    _to.setFromEuler(_e.set(-slope + (1 + bob) * DEG, Math.atan2(-dir.x, -dir.z), clamp(-side, -0.25, 0.25), 'YXZ'));
    S.q.slerp(_to, Math.min(1, dt * 9));
    if (R.t > 0.5 && input.pitch < -0.25 && S.v > V_STALL * 1.15 && slope > 4 * DEG) {
      // still fast on the slope and pushed out: the wing lifts the glider off again
      S.rolling = null;
      const down = slope * 0.55;
      S.pos.y += 0.12;
      S.vdir.copy(dir).multiplyScalar(Math.cos(down)).setY(-Math.sin(down));
      showFlash('FLYING AGAIN', 'trick');
      return;
    }
    const tree = E.treeClear(S.pos) < 1.2;
    if (tree) S.v = 0;
    if (S.v > 0.35) return;
    S.landKind = R.flop ? 'flop' : 'wheels';
    S.rolling = null;
    land();
  }
  const _to = new THREE.Quaternion(),
    _e = new THREE.Euler();

  return {
    on,
    QUICK,
    LIFT,
    WHEELS,
    run,
    low,
    touch,
    step,
    downhill,
    // On the ground after a roll the pilot gets up again (render/glider-model.js)
    getUp(dt) {
      if (state === 'landed' || state === 'ready') S.dragK = Math.max(0, (S.dragK || 0) - dt * 0.9);
      return S.dragK || 0;
    }
  };
})();
