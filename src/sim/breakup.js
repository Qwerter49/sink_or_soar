/* A glider that breaks in the air: how strong it is, when it gives way, the fall, and the parachute. docs/PHYSICS.md section 2, Breaking up.

   Structural integrity (integrity(), 0..100) = the glider's own strength (GL.strength in config/gliders.js, with a new sail and the wires it comes with)
     x its sail (career mode: SAIL at bagged out .. 1 new; new everywhere else) x its wires (WIRES, picked in the workshop: config/glider-setup.js).
   It breaks
     - stalled upside down: at once. In a wingover that is running out of speed past UPSIDE of bank (slowest())
     - with a worn sail, banked past what it bears (safeBank()): by chance, the likelier the farther past it, the weaker the glider (RISK) and the more
       worn the sail (wear()). With a new sail never, whatever the glider and its wires. Loops don't count as bank
   It creaks (strain(), 0..1: audio/sound-engine.js A.strain) as either of the two comes near.
   Then the wing folds up (render/crash-fx.js foldInAir), the sim goes to 1x, the camera backs off (render/breakup-cam.js) and it falls. Under the full parachute time speeds up (sim/chute-ride.js). A tap, Space or A
     throws the parachute (render/parachute.js), in career mode only if you own one. Touching down slower than HURT_V leaves you unhurt. The glider is totaled
     either way: scoring.js crash() with the cause 'breakup'.
   Never at the training hills, on the Alpha, or in the first seconds off the ramp. The other pilots' gliders don't break.

     fly(dt)       after each flight step (app/main-loop.js): does it break now?
     fall(dt)      in place of the flight step once it is broken. true: it is down
     on()          it broke, until the next flight
     tapped()      a tap: true if the breakup took it
     cue(tap)      [what the screen says, is it good news], or null
     words()       for the results
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: util/util.js, sim/flight-state.js, sim/wingover.js, sim/wind.js, config/gliders.js, config/glider-setup.js, modes/career.js, render/crash-fx.js,
     render/parachute.js, audio/audio.js, ui/hud.js, sim/autopilot.js, app/run-state.js, app/main-loop.js, THREE (three.js r128, loaded from index.html).
   Used by: app/main-loop.js, app/run-state.js, sim/scoring.js, sim/launch.js, input/devices.js, audio/audio.js, render/breakup-cam.js, render/camera.js,
     modes/highlights.js, config/gliders.js, ui/menus.js, ui/career-ui.js. */
SW.breakup = (() => {
  'use strict';
  /* How strong. LEAST: of a glider with no `strength` of its own. SAIL: the share left with a bagged out sail, by far the biggest part. */
  const LEAST = 64,
    SAIL = 0.6,
    WIRES = { thin: 0.88, stock: 1, heavy: 1.1 };
  /* When. A glider of FIRM integrity bears FIRM_BANK; each point more or less moves that by a degree. At `over` past it the chance to break is `most` per
     second, for a glider of FIRM integrity (one with 30 points less: twice that) with a bagged out sail. One crest of a wingover lasts about half a second. */
  const FIRM = 80,
    FIRM_BANK = 145 * DEG,
    RISK = { over: 35 * DEG, most: 0.25, power: 1.3, up: 2.2 },
    UPSIDE = 120 * DEG,
    STALLED = 0.55,
    AFTER_S = 8; // s after take-off: launches go wrong in their own ways
  // The creaking begins this much before the bank it bears, and this many times over the speed at which it breaks upside down
  const NEAR = { bank: 18 * DEG, past: 12 * DEG, slow: 1.35, stall: 2.1 };
  /* The fall. Speeds in m/s: FALL_V folded up, CANOPY_V under the open parachute. turn: rad/s round and round. */
  const FALL_V = 20,
    CANOPY_V = 5.6,
    HURT_V = 8.5,
    TURN_BY = { fall: 1.9, canopy: 0.28 },
    THROW = { wait: 0.35, out: 0.45, fill: 1.5 }, // s: before a tap counts; from the throw to the lines being out; and until it is full
    FEET = 2.7, // m from the hang point down to the feet
    LEAF = 0.6; // m: how close a treetop catches it

  const FRESH = {
    on: false,
    t: 0,
    sway: 0,
    down: false,
    downT: 0,
    soft: false,
    chuteT: null,
    open: 0,
    yaw: 0,
    side: 1,
    strain: 0,
    buzz: 0,
    late: false
  };
  const B = { ...FRESH },
    air = {},
    up = new THREE.Vector3(),
    rel = new THREE.Vector3(),
    foot = new THREE.Vector3(),
    way = new THREE.Quaternion(),
    turn = new THREE.Euler(0, 0, 0, 'YXZ');

  /* ---------- How strong it is ---------- */
  const of = (key, sail, wires) => {
    const own = GLIDERS[key].strength ?? LEAST;
    return Math.min(100, Math.round(own * lerp(SAIL, 1, sail) * (WIRES[wires] || 1)));
  };
  // The glider you fly now
  const integrity = () => of(GL.key, SW.career.on() ? SW.career.sailLeft() : 1, SW.gliderSetup.now.wires);
  const safeBank = (n = integrity()) => FIRM_BANK + (n - FIRM) * DEG;
  // How worn the sail is: 0 new .. 1 bagged out
  const wear = () => (SW.career.on() ? 1 - SW.career.sailLeft() : 0);
  /* x the stall speed: slower than this past UPSIDE of bank it breaks. A wingover unloads the wing, so it flies on below the usual stall speed: with a new
     sail down to STALLED, which linked wingovers don't come to, and with a worn one sooner. */
  const slowest = (n, worn) => lerp(STALLED, clamp(0.8 + (FIRM - n) * 0.005, 0.72, 1), Math.min(1, 2 * worn));

  /* ---------- Does it break? ---------- */
  const mayBreak = () =>
    state === 'flying' && !GL.tame && !S.upright && !S.rolling && S.airT > AFTER_S && worldKey !== 'hills' && !staysUpright();
  // How far over the wing is, 0 level .. 180 deg on its back
  const lean = () => (WO.on ? Math.abs(WO.phi) : Math.acos(clamp(_u.y, -1, 1)));
  function fly(dt) {
    if (SW.dream.on()) return; // (nothing breaks in a dream: scenes/dream-flight.js)
    if (!mayBreak()) {
      B.strain = 0;
      return;
    }
    axes();
    const l = lean(),
      inverted = _u.y < Math.cos(UPSIDE),
      slow = S.v / V_STALL;
    if (l < 60 * DEG && !B.strain) return;
    const n = integrity(),
      worn = wear(),
      safe = safeBank(n),
      limit = slowest(n, worn);
    if ((S.stalled && inverted) || (WO.on && l > UPSIDE && slow < limit)) return snap();
    let near = 0;
    if (!S.loopOn && worn > 0) {
      near = U.smooth(safe - NEAR.bank, safe + NEAR.past, l) * Math.min(1, 4 * worn);
      if (l > safe) {
        const weak = 1 + Math.max(-0.5, (FIRM - n) / 30),
          chance = RISK.most * worn * weak * Math.min(RISK.up, Math.pow((l - safe) / RISK.over, RISK.power));
        if (Math.random() < chance * dt) return snap();
      }
    }
    // too slow for upside down
    const runsOut = WO.on
      ? U.smooth(105 * DEG, UPSIDE, l) * U.smooth(limit * NEAR.slow, limit, slow)
      : U.smooth(100 * DEG, UPSIDE, l) *
        U.smooth(NEAR.stall * (attitudeStall() / V_STALL / ATTITUDE_STALL_K), attitudeStall() / V_STALL, slow);
    const to = Math.max(near, runsOut);
    B.strain += (to - B.strain) * (1 - Math.exp(-dt * (to > B.strain ? 9 : 2.5)));
    if (B.strain < 0.01) B.strain = 0;
    B.buzz -= dt;
    if (B.strain > 0.25 && B.buzz <= 0) {
      vibrate(Math.round(15 + 45 * B.strain)); // felt as well, for who plays without sound
      B.buzz = 0.4 - 0.25 * B.strain;
    }
  }

  /* ---------- It breaks ---------- */
  function snap() {
    axes();
    const lost = score.combo;
    Object.assign(B, FRESH, { on: true, side: _r.y > 0 ? -1 : 1, yaw: Math.atan2(-_f.x, -_f.z) });
    if (lost) {
      score.combo = 0;
      score.mult = 1;
    }
    SW.autopilot.stop();
    SW.monkey.fell();
    SW.setSimSpeed(1);
    woReset();
    SW.settle.reset();
    // nothing of the flight model goes on (it is not stepped any more, but the sound, the camera and the instruments read these)
    Object.assign(S, { stalled: false, spin: 0, loopOn: false, rollOn: false, lightSt: 0, lightStall: false, fl: 0, flareSt: 0, slip: 0 });
    S.upright = true; // hanging from the hang loop, hands off the base tube
    CRASH.foldInAir(B.side);
    if (SW.audio.snap) SW.audio.snap();
    showWhack('IT BROKE!');
    vibrate([200, 40, 300]);
  }
  const hasChute = () => SW.career.hasChute();

  /* ---------- The parachute ---------- */
  function tapped() {
    if (!B.on) return false;
    if (B.down || B.chuteT !== null || B.t < THROW.wait) return true;
    if (!hasChute()) {
      showFlash('NO PARACHUTE', 'bad');
      return true;
    }
    B.chuteT = 0;
    if (SW.audio.chute) SW.audio.chute();
    vibrate(40);
    return true;
  }

  /* ---------- The fall ---------- */
  function fall(dt) {
    if (B.down) return true;
    const seen = dt / SW.autopilot.pace(); // (under the parachute time may run faster, sim/chute-ride.js: it swings and turns as slowly as ever)
    B.t += dt;
    B.sway += seen;
    S.airT += dt;
    const was = B.open;
    if (B.chuteT !== null) {
      B.chuteT += dt;
      B.open = clamp((B.chuteT - THROW.out) / THROW.fill, 0, 1);
      if (was < 0.6 && B.open >= 0.6) {
        showFlash('PARACHUTE OPEN', 'trick');
        if (SW.audio.thump) SW.audio.thump(1);
        vibrate([80, 30, 60]);
      }
    }
    // Drag of the air it falls through, solved at the end of the step, so that the canopy can't throw it upward
    windHere(S.pos, air);
    const full = U.smooth(0.1, 1, B.open),
      most = 1 / Math.sqrt(lerp(1 / FALL_V ** 2, 1 / CANOPY_V ** 2, full)); // (the drag of the two adds up)
    rel.set(S.vel.x - (air.x || 0), S.vel.y - G * dt, S.vel.z - (air.z || 0));
    rel.multiplyScalar(1 / (1 + ((G * rel.length()) / most ** 2) * dt));
    S.vel.set(rel.x + (air.x || 0), rel.y, rel.z + (air.z || 0));
    S.pos.addScaledVector(S.vel, dt);
    S.v = S.prevV = rel.length();
    if (S.v > 0.1) S.vdir.copy(rel).divideScalar(S.v);
    S.gs = Math.hypot(S.vel.x, S.vel.z);
    S.climb = S.vario = S.vel.y;
    S.lift = 0;
    // Broken it turns over once, then goes round and round like a falling leaf; under the parachute it hangs and swings
    B.yaw += B.side * lerp(TURN_BY.fall, TURN_BY.canopy, full) * Math.min(1, B.t) * seen;
    const calm = 1 - 0.75 * full,
      t = B.sway;
    turn.set((-14 + 13 * Math.sin(t * 1.7) * calm) * DEG, B.yaw, B.side * (12 + 12 * Math.sin(t * 2.2 + 1)) * calm * DEG);
    S.q.slerp(way.setFromEuler(turn), 1 - Math.exp(-seen * lerp(0.8, 3, U.smooth(0, 2, B.t)))).normalize();
    S.agl = S.pos.y - FEET - E.groundAt(S.pos.x, S.pos.z);
    S.prox = Math.max(0, S.agl);
    if (touches()) {
      B.down = true;
      B.soft = B.open > 0.3 && -S.vel.y < HURT_V;
      B.late = B.chuteT !== null && !B.soft;
      return true;
    }
    return false;
  }
  // The feet on the ground, or anything of it in a tree or on a roof
  function touches() {
    if (S.agl <= 0) return true;
    foot.copy(S.pos).setY(S.pos.y - FEET);
    return E.treeClear(foot) < LEAF || E.treeClear(S.pos) < LEAF || E.boxClear(foot) < 0.2;
  }
  // Down (scoring.js crash): sets whether you are hurt, and returns the crash tier
  function landed() {
    crashCause = 'breakup';
    S.injured = !B.soft;
    S.hitTree = false;
    CRASH.landFolded(B.soft);
    if (B.soft) showFlash('DOWN SAFELY', 'trick');
    return SW.career.worst();
  }

  // Each picture (main-loop.js): the parachute over the glider, and coming down beside you once you are on the ground
  function draw(dt) {
    if (!B.on || B.chuteT === null) return;
    if (B.down) {
      B.downT += dt;
      SW.parachute.show(S.pos, AY, B.soft ? 1 : B.open, B.sway);
      up.set(air.x || 0, 0, air.z || 0);
      if (up.lengthSq() < 0.01) up.set(1, 0, 0);
      up.normalize(); // downwind
      foot.copy(S.pos).addScaledVector(up, 6);
      SW.parachute.collapse(U.smooth(0, 3.2, B.downT), up, S.agl > 1 ? 0 : S.pos.y - E.groundAt(foot.x, foot.z)); // (in a tree: over the branches beside you)
      return;
    }
    // It pulls against the air, more or less straight up, and swings
    up.copy(rel).multiplyScalar(-0.6 / Math.max(1, S.v));
    up.y = Math.max(0.4, up.y + 0.6);
    up.x += 0.07 * Math.sin(B.sway * 1.3);
    up.z += 0.07 * Math.sin(B.sway * 1.05 + 2);
    SW.parachute.show(S.pos, up.normalize(), 0.75 * B.open + 0.25 * Math.min(1, B.chuteT / THROW.out), B.sway);
  }

  function cue(tap) {
    if (!B.on || B.down || state !== 'flying') return null;
    if (B.chuteT !== null) return null;
    return hasChute() ? [`${tap} TO THROW YOUR PARACHUTE`, false] : ['NO PARACHUTE', false];
  }
  const words = () =>
    `Your glider broke in the air${B.soft ? ', and your parachute brought you down' : B.late ? ', and the parachute opened too late' : B.chuteT === null && hasChute() ? ', and you never threw your parachute' : ', and you had no parachute'}${SW.career.on() ? '' : '. It is totaled'}`; // (career mode says what that costs)
  function reset() {
    Object.assign(B, FRESH);
    SW.parachute.hide();
  }
  return {
    of,
    integrity,
    safeBank,
    fly,
    snap,
    fall,
    landed,
    draw,
    tapped,
    cue,
    words,
    reset,
    on: () => B.on,
    soft: () => B.soft,
    open: () => B.open,
    // 0 quiet .. 1 about to break
    strain: () => (state === 'flying' && !B.on ? B.strain : 0)
  };
})();
