/* The training hills: their own launch run, a quicker answer to the bar, and landings on the wheels (docs/TRAINING-HILLS.md).
   Everything here counts only where everybody stays upright (staysUpright, sim/launch.js); the other sites keep their launch and landing.
     run     the feet leave the ground by airspeed, after the distance that the hill gives in calm air. No forced speed, no dive
     touch   the glider reached the ground: a real flare is carried by the feet; anything else goes onto the wheels. A flare that is too weak or too
             late drops the glider onto them: a belly flop. A wingtip that catches the grass turns the glider round: a ground loop. Only a steep dive
             and the trees are a crash, which bends one downtube and hurts nobody
     step    rolling: a few feet on the wheels, then the pilot's drag on the grass has stopped it
     drag    0 .. 1: how far the ground has pushed the pilot down flat behind the bar (render/pilot-pose.js: dragged)
   To change: LIFT, FLARE, ROLL and QUICK.
   Uses: util/util.js, sim/flight-state.js, launch.js, landing.js, scoring.js (land), collision.js (crashCause), render/lesson-gear.js, world/worlds/hills.js.
   Used by: sim/flight.js, sim/ground-effect.js, app/main-loop.js, app/run-state.js, render/glider-model.js.
*/
'use strict';
SW.hillFlight = (() => {
  const LIFT = 1.32, // x stall speed: the air over the wing that carries the pilot off the ground
    FEET = 2.7, // m: the hang point over the ground, standing
    WHEELS = 1.95, // m: the same with the wheels on the ground (as the body probe in sim/collision.js)
    FLARE = { real: 0.9, slow: 1.02, some: 0.15, sink: 2.9, push: [0.7, 0.98], high: [2.6, 1.5], slope: [12 * DEG, 7 * DEG], quick: 3.2 },
    /* A flare lands on the feet when it was real: this full, slower than slow x stall, and not from so high that the glider drops faster than sink (m/s).
       some: it was at least tried. push: how far out the bar begins to flare .. flares fully. high: only this low (m, the wheels over the ground).
       slope: not over the hillside, where a push-out only slows the glider. quick: how fast it builds up (per s), so one begun too late stays weak. */
    ROLL = { wheels: 1.25, flop: 0.95 }, // m: how far it rolls. The pilot drags over the grass, so that is soon over
    HARD = 7.5, // m/s: faster down into the ground than this is a crash
    TIP = 25 * DEG, // banked more than this when it touches, a wingtip has caught the grass
    LOOP = { far: 3, turn: 110 * DEG, tip: 16 * DEG }; // the ground loop: m to a stop, how far round it swings, how far it leans on the tip
  /* How much sooner the glider answers the bar than elsewhere. Only the start of the answer: the fastest roll and pitch stay as they are
     (GL.rollMax, GL.pRate). */
  // Medium wind: x the calm run, how far down the slope you run; deg of nose over level, from which on it is not pulled in enough .. not at all
  const WIND = { run: 1.7, fast: 1.2, nose: [4, 9] };
  const QUICK = { roll: 1.3, pitch: 1.35, path: 8, pullE: 0.86, pullK: 1.25 };
  const on = () => staysUpright();

  /* ---------- The run ---------- */
  function run(dt) {
    const st = E.world.start,
      lift = V_STALL * LIFT,
      gain = (lift * lift) / (2 * st.runLen); // m/s per s: in calm air this gives lift after runLen metres
    // (into medium wind no faster than gives WIND.fast x the lift-off speed over the wing: you push down the slope against it)
    const hill = on(); // (else a launch on a slope elsewhere: src/sim/launch-trouble.js)
    const top = lerp(lift * 1.3, Math.max(2.5, lift * WIND.fast - Math.max(0, LW.head) * gradientFactor(FEET)), SW.launchStance.windy());
    S.v = S.v > top ? Math.max(top, S.v - 3 * dt) : Math.min(top, S.v + gain * dt);
    S.pos.addScaledVector(S.heading, S.v * dt);
    S.gs = S.v;
    S.runD = (S.runD || 0) + S.v * dt;
    const g = E.groundAt(S.pos.x, S.pos.z);
    if (!launchControl(dt, S.v)) return;
    const slope = downhill(S.heading.x, S.heading.z),
      share = hill ? gradientFactor(FEET) : 1, // of the launch wind that is left this low (sim/ground-effect.js)
      air = S.v + LW.head * share;
    S.pos.y = g + FEET - SW.launchTrouble.stoop();
    S.agl = 0;
    S.launchG = g;
    // From about level to a little nose down, never as far as on a ramp
    // (elsewhere the wind has the wing flying after a few steps, and it leaves with the nose where it is)
    const att = hill
      ? lerp(standAtt(), -6 + 0.5 * S.lA, U.smooth(0, st.runLen * 0.8, S.runD))
      : lerp(standAtt(), -8 + 0.7 * S.lA, U.smooth(0, 2, S.runD));
    S.runAtt = att;
    setAttitude(att * DEG, headYaw(), -S.lB * DEG);
    /* In wind the wing would fly after two steps, on the flat top. Pulled in it cuts through instead: you run on down the slope and leave it with speed
       to spare. With the nose let up it lifts off at once, too slow, and sinks back. */
    const held = U.smooth(WIND.nose[1], WIND.nose[0], S.lA),
      far = st.runLen * WIND.run * SW.launchStance.windy() * held;
    if (air < lift || S.runD < Math.max(2, far)) return;
    takeOff();
    S.ldT = S.ldT0 = S.diveT = 0;
    if (!hill) S.ldT0 = 1; // (just off a launch, as at the other sites, but with no launch dive)
    S.gradK = share;
    S.lwK = 0;
    S.v = air;
    S.v = S.prevV = air - SW.launchStance.slowed();
    // the path follows the hill for a moment, a little flatter than it
    const down = clamp(slope * 0.2, 1 * DEG, 20 * DEG);
    S.vdir.copy(S.heading).multiplyScalar(Math.cos(down)).setY(-Math.sin(down)).normalize();
    setAttitude(hill ? -down : att * DEG, headYaw(), -0.6 * S.lB * DEG);
    if (!hill && SW.launchTrouble.leave()) return;
    showFlash('AIRBORNE', 'trick');
    beep(1040, 0.2, 0.14);
  }
  // How steeply the ground falls away in the direction (dx, dz), rad
  function downhill(dx, dz, r = 1.5) {
    return Math.atan2(E.groundAt(S.pos.x - dx * r, S.pos.z - dz * r) - E.groundAt(S.pos.x + dx * r, S.pos.z + dz * r), 2 * r);
  }

  // m/s: wind that comes at a slope runs up it. Low down it carries the glider over the ground it flies above; nothing in calm air
  const UP = [6, 20]; // m over the ground: all of it up to the first, none from the second on
  function upflow() {
    if (!on() || state !== 'flying') return 0;
    const speed = Math.hypot(wind.x, wind.z);
    if (speed < 0.05) return 0;
    const rise = -Math.tan(downhill(wind.x / speed, wind.z / speed, 3));
    return Math.max(0, rise) * speed * (S.gradK || 0) * U.smooth(UP[1], UP[0], S.hw || 0);
  }

  /* ---------- Reaching the ground ---------- */
  // How hard the pilot flares, 0 .. 1 (sim/landing.js flareAmount)
  function flare(p) {
    const h = S.pos.y - E.groundAt(S.pos.x, S.pos.z) - WHEELS;
    return h > FLARE.high[0] || S.airT < 1.5
      ? 0
      : U.smooth(...FLARE.push, -p) * U.smooth(...FLARE.high, h) * U.smooth(...FLARE.slope, downhill(S.vdir.x, S.vdir.z, 3));
  }
  // Each step in the air: how hard the last flare was, and the ground that pushes the pilot flat when the glider sinks to the wheels without one
  function low(dt) {
    S.flPk = Math.max(S.fl || 0, (S.flPk || 0) - dt * 0.6);
    const h = S.pos.y - E.groundAt(S.pos.x, S.pos.z),
      to = S.airT > 1 && S.flPk < FLARE.some ? U.smooth(2.6, 2.05, h) : 0;
    S.dragK = lerp(S.dragK || 0, to, Math.min(1, dt * 7));
    SW.lessons.track(); // (a lesson judges the way you flew: src/modes/lessons.js)
  }
  // The glider touched something. True: it is dealt with (landed on the feet, or rolling); false: a crash (scoring.js crash)
  function touch() {
    if (!on() || state !== 'flying') return false;
    axes();
    const bank = Math.atan2(-_r.y, _u.y), // (more than 0: the right wing is down)
      sink = -S.vel.y,
      wing = [2, 3, 4, 5].includes(S.hitProbe); // (sim/collision.js: the probes along the wing)
    if (crashCause !== 'ground' || sink > HARD) {
      S.hitTree = crashCause === 'tree';
      crashCause = 'downtube';
      return false;
    }
    if (Math.abs(bank) > TIP || (wing && Math.abs(bank) > 8 * DEG)) {
      down({ loop: Math.sign(bank), far: LOOP.far, keeps: 0.9 });
      showFlash('GROUND LOOP!', 'bad');
      beep(140, 0.3, 0.2);
      vibrate([40, 30, 60, 30, 90]);
      return true;
    }
    const flare = S.flPk || 0;
    if (!S.dart && flare > FLARE.real && sink < FLARE.sink && (S.flareSt > 0 || S.v < V_STALL * FLARE.slow)) {
      S.landKind = S.flareSt > 0 || S.v < V_STALL * 0.85 ? (sink < 2.1 ? 'perfect' : 'firm') : 'runout';
      S.landSink = sink; // (how hard: what the instructor says, ui/hill-result.js)
      land();
      return true;
    }
    const flop = flare > FLARE.some || sink > FLARE.sink;
    S.flop = !flop ? null : S.flareSt > 0 || S.dart || S.stalled || flare > FLARE.real ? 'early' : 'late'; // (what the instructor says: ui/hill-result.js)
    down({ flop, far: flop ? ROLL.flop : ROLL.wheels, keeps: flop ? 0.75 : 0.96 });
    showFlash(flop ? 'BELLY FLOP!' : 'ON THE WHEELS', flop ? 'bad' : 'trick');
    beep(flop ? 120 : 190, flop ? 0.25 : 0.12, 0.2);
    vibrate(flop ? [60, 30, 90] : 30);
    return true;
  }

  // On the ground and moving. far: m until it stops; keeps: the share of its speed that is left after the touch
  function down({ flop = false, loop = 0, far, keeps }) {
    S.v = Math.max(1.5, Math.hypot(S.vel.x, S.vel.z) * keeps);
    S.rolling = { t: 0, m: 0, flop, loop, far, yaw: 0, stop: (S.v * S.v) / (2 * far) }; // (stop: m/s per s)
    S.vdir.set(S.vel.x, 0, S.vel.z);
    if (S.vdir.lengthSq() < 0.01) S.vdir.set(_f.x, 0, _f.z);
    S.vdir.normalize();
    S.stalled = S.dart = false;
    S.stallT = S.fl = S.flareSt = 0;
  }

  /* ---------- Rolling ---------- */
  function step(dt) {
    const R = S.rolling;
    R.t += dt;
    S.airT += dt;
    const dir = S.vdir.setY(0).normalize(),
      steer = -0.5 * input.roll * Math.min(1, S.v / 5) * dt;
    dir.applyAxisAngle(AY, steer);
    const slope = downhill(dir.x, dir.z);
    S.v = Math.max(0, S.v - R.stop * dt);
    S.pos.addScaledVector(dir, S.v * dt);
    R.m += S.v * dt;
    SW.wheels.turn(S.v * dt);
    S.pos.y = E.groundAt(S.pos.x, S.pos.z) + WHEELS;
    S.vel.copy(dir).multiplyScalar(S.v);
    S.vel.y = -Math.tan(slope) * S.v;
    S.gs = S.prevV = S.v;
    S.climb = S.vario = S.vel.y;
    S.agl = 0;
    S.dragK = lerp(S.dragK || 0, 1, Math.min(1, dt * 14));
    // The wing lies level on its wheels: along the slope, the nose bobbing once after a flop
    const side = downhill(-dir.z, dir.x),
      bob = R.flop ? -9 * Math.exp(-R.t * 4) * Math.sin(R.t * 13) : 0;
    // In a ground loop the nose swings round the wingtip that caught, while the glider slides on the way it was going
    const done = Math.min(1, R.m / R.far);
    R.yaw = -R.loop * LOOP.turn * U.smooth(0, 1, done);
    const lean = -R.loop * LOOP.tip * U.smooth(1, 0.6, done);
    _to.setFromEuler(
      _e.set(R.loop ? 1 * DEG : -slope + (1 + bob) * DEG, Math.atan2(-dir.x, -dir.z) + R.yaw, clamp(-side, -0.25, 0.25) + lean, 'YXZ')
    );
    S.q.slerp(_to, Math.min(1, dt * 9));
    const tree = E.treeClear(S.pos) < 1.2;
    if (tree) S.v = 0;
    if (S.v > 0.35) return;
    S.landKind = R.loop ? 'loop' : R.flop ? 'flop' : 'wheels';
    if (R.loop) dir.applyAxisAngle(AY, R.yaw); // (it stays the way it ended up)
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
    upflow,
    flare,
    // It takes a moment to build up
    build: (fl, dt) => (S.flB = Math.min(fl, (S.flB || 0) + FLARE.quick * dt)),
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
