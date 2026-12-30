/* Wingovers: a graceful climbing turn that swings over the top and dives back out the other way, separate from the loop.
   How it is flown in a real hang glider: carry some speed, roll into a turn and push out so the nose climbs as the bank steepens; the wing
   slows toward the stall at the top, the high wing swings over and the glider pivots round its low tip (the "swivel"), then the nose falls
   through into a dive that gives the speed back. Roll the other way and push out again at the bottom and the next one goes up the other
   side: linked wingovers, like riding a half pipe.
   While one is on, the glider flies as a point mass, so the energy is real: the climb trades speed for height and the dive trades it back.
     d(gamma)/dt = g (n cos(bank) - cos(gamma)) / v      path angle: the lift has to hold the nose up; steeply banked, it can't
     d(heading)/dt = g n sin(bank) / (v cos(gamma))     the banked lift swings the heading round, fastest when slow (the swivel)
   n (the load factor) comes from the bar: neutral holds the wing near trim (so speed alone makes it climb), pushing out pulls more g, and the
   wing can never pull more than it can hold at the speed (n <= (v / v_stall)^2). Over the top the wing is unloaded (n well under 1), and an
   unloaded wing flies below its 1 g stall speed, so it gets close to the stall but does not stall, unless it is left hanging wings-level.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: config/gliders.js, sim/flight-state.js, app/shared.js, app/run-state.js, input/input-state.js, sim/wind.js,
     THREE (three.js r128, loaded from index.html).
   Used by: app/run-state.js, sim/flight.js, render/camera.js.
*/
'use strict';
// The wingover under way. on; t: s since it started; psi, gam, phi: heading, path angle and bank (rad); n: load factor; calm: s near level at
// its end; up, turned, bankMax: highest path angle, heading swung through and most bank so far (for scoring); chain: linked wingovers; lastT:
// when the last one counted, on clock; vStall: the stall speed at this load; mom: extra entry speed, 0..1.
// entryV: speed going into this climb (m/s), arc: how far the bank can open (0..1), rollRate: bank rate (rad/s).
const WO = { vStall: 7, on: false, t: 0, gam: 0, n: 1, calm: 0, chain: 0, lastT: -99, clock: 0 }; // (the rest are set as one starts)
const WO_N = { falcon: 3.0, sport: 3.0, rx: 3.0, t3: 3.0 }; // most g the pilot can pull with the bar
// Speed needed to start one, m/s. GL.woEasy (the Sport 3): less speed, less bank and less push.
const woVEntry = () => (GL.woEasy ? Math.max(GL.vTrim * 1.08, V_STALL * 1.65) : Math.max(GL.vTrim * 1.12, V_STALL * 1.75));
// On the keys a wingover needs a deliberate entry, clearly more speed (dive for it first) and a firmer push out, so a pushed-out thermal
// turn stays a turn. Touch and tilt use the entry above.
const woVEntryKb = () => (GL.woEasy ? Math.max(GL.vTrim * 1.2, V_STALL * 1.8) : Math.max(GL.vTrim * 1.3, V_STALL * 2.0));
const WO_FAST_V = 1.5,
  WO_EASE_BANK = 12 * DEG,
  WO_EASE_PUSH = 0.18,
  WO_EASE_ROLL = 0.08,
  WO_BANK_MIN = 22 * DEG,
  WO_PUSH_MIN = 0.06; // faster = easier entry (see wingover())
const WO_PUSH = 0.3,
  WO_PUSH_KB = 0.55; // how far the bar must be pushed out to start one (touch / tilt: 0.1 less)
// The manoeuvre runs this much faster than the raw point-mass rates: about 3.5 s per linked wingover on the Sport 3 and Falcon.
// Speed and height still come from step().
const WO_TS = { falcon: 1.2, sport: 1.2, rx: 1.2, t3: 1.2 };
const WO_DOWN = -80 * DEG,
  WO_UP = 62 * DEG;
const WO_FAST = 1.12, // the whole manoeuvre's speed, on top of WO_TS
  WO_LOAD = 0.95, // a little less lift while climbing: lower climbs, deeper and faster dives, more height lost
  WO_PIVOT = 1.0, // rad/s: the swivel round the low tip at the top
  WO_TIP = 0.6; // the swing never turns tighter than round the low wingtip (radius WO_TIP x span)
// Seamless entry: the wingover flies the nose along its flight path, but in normal flight the nose leads the path (pushed out and rolling in:
// ~5 deg higher, ~8 deg further round). So the nose keeps its attitude and turn rate at entry and settles onto the path on a critically damped
// spring (WO.off / WO.offV: the nose's offset from the path as an axis-angle vector in the path frame). Only the drawn / camera attitude S.q
// has it: the path, speed and height do not.
const WO_DIVE_N = 0.75,
  WO_DIVE_DEG = 32 * DEG; // the dive after the top: unloaded to WO_DIVE_N down to WO_DIVE_DEG nose down (less load or more degrees: a longer dive)
// In a wingover the Falcon's stall speed is 1/1.2 of the usual, so it takes about 20% more slowing to stall.
const WO_STALL_K = { falcon: 1 / 1.2 };
const WO_OFF_W = 5; // spring rate, rad/s (normal flight's path lags the nose at about this rate)
const _woPQ = new THREE.Quaternion(),
  _woOQ = new THREE.Quaternion(),
  _woQ0 = new THREE.Quaternion(),
  _woV0 = new THREE.Vector3(),
  _woE = new THREE.Euler(0, 0, 0, 'YXZ'),
  _woA = new THREE.Vector3(),
  _woB = new THREE.Vector3();
let _woSnapT = -99;
WO.off = new THREE.Vector3();
WO.offV = new THREE.Vector3();
WO.qPred = new THREE.Quaternion();
WO.seed = false;
function woPathQ(out, vd, bk) {
  _woE.set(Math.asin(clamp(vd.y, -1, 1)), Math.atan2(-vd.x, -vd.z), -bk);
  return out.setFromEuler(_woE);
}
function woQVec(q, out) {
  const s = q.w < 0 ? -1 : 1,
    sn = Math.hypot(q.x, q.y, q.z),
    k = sn > 1e-9 ? ((2 * Math.atan2(sn, q.w * s)) / sn) * s : 2 * s;
  return out.set(q.x * k, q.y * k, q.z * k);
} // rotation -> axis * angle (shortest way)
function woVecQ(v, out) {
  const a = v.length();
  if (a < 1e-9) return out.set(0, 0, 0, 1);
  _woA.copy(v).divideScalar(a);
  return out.setFromAxisAngle(_woA, a);
}
function woReset() {
  WO.on = false;
  WO.chain = 0;
  WO.lastT = -99;
  WO.clock = 0;
  WO.off.set(0, 0, 0);
  WO.offV.set(0, 0, 0);
  WO.seed = false;
}
// A deep wingover is a carve over the top, not a roll onto the back and a roll back: the bank opens through the climb and closes
// through the dive at WO_OPEN and WO_CLOSE (share of the way per second), never faster than WO_ROLL_RATE.
const WO_ROLL_RATE = 115 * DEG, // rad/s, the fastest a deep wingover's bank changes
  WO_ROLL_ACCEL = 920 * DEG, // rad/s², including changes of direction
  WO_DEEP_ACCEL = 400 * DEG, // rad/s², the same in a deep one
  WO_OPEN = 0.65,
  WO_CLOSE = 0.65;
// Between these banks a deep wingover unloads (to WO_CREST_N g): up to there the loaded wing swings the heading round.
const WO_CARVE = [90 * DEG, 130 * DEG],
  WO_CREST_N = 0.6;
const woSteep = () => GL.woBankMax > 115 * DEG;
function woBank(dt, kT, r, push, power, over) {
  const v = Math.max(S.v, 6),
    vs = V_STALL;
  // Ordinary wingovers bank further as speed bleeds away. The Falcon keeps this envelope.
  const slow = U.smooth(Math.max(woVEntry() * 0.9, vs * 2.15), vs * 1.7, v),
    bCap = lerp(38 * DEG, 104 * DEG, Math.max(slow, 0.35 * U.smooth(10 * DEG, 45 * DEG, WO.gam))); // (the wing banks on as the nose comes up, so it turns into the climb)
  let phT = clamp(r * 112 * DEG, -bCap, bCap);
  if (WO.gam > 0 && Math.abs(r) > 0.2)
    phT =
      Math.sign(r) *
      Math.max(Math.abs(phT), lerp(0, 94 * DEG, GL.woEasy ? U.smooth(vs * 2.2, vs * 1.6, v) : U.smooth(vs * 1.85, vs * 1.4, v))); // close to the stall (sooner on the Sport 3) the high wing swings over by itself

  // A committed climbing turn can roll past the ordinary limit before the speed bleeds off.
  // Build the bank through the climb, carry it over the crest, then unwind it through the dive. The pilot still controls the direction and depth throughout.
  const effort = U.smooth(0.3, 1, Math.abs(r)) * U.smooth(0.12, 0.8, push);
  const high = power * effort;
  if (power > 0) {
    const rise = Math.max(U.smooth(4 * DEG, 24 * DEG, WO.gam), U.smooth(0.25, 0.5, WO.arc));
    WO.arc = clamp(WO.arc + dt * (WO.gam > 0 ? rise * WO_OPEN : -WO_CLOSE), 0, 1);
    const b = lerp(38 * DEG, GL.woBankMax, U.smooth(0, 1, WO.arc));
    phT = lerp(phT, Math.sign(r) * b, high);
  }
  // Limit acceleration through reversals. Convert the ordinary rate from the wingover clock
  // to flight seconds so the faster roll stays bounded even when the nose swings through.
  const rate = GL.rollMax * (woSteep() ? 0.5 : 0.6) * clamp(v / (1.6 * vs), 0.6, 1.15);
  const boost = Math.max(high * U.smooth(0, 0.3, WO.arc), over);
  const limit = lerp(rate * kT, WO_ROLL_RATE, boost);
  const wanted = clamp((phT - WO.phi) * lerp(2.2 * kT, 7, boost), -limit, limit);
  const change = lerp(WO_ROLL_ACCEL, WO_DEEP_ACCEL, boost) * dt;
  WO.rollRate += clamp((wanted - WO.rollRate) * (1 - Math.exp(-dt * 21)), -change, change);
  WO.phi += WO.rollRate * dt + turb.roll * dt * kT * 0.5;
  WO.phi = clamp(WO.phi, -GL.woBankMax, GL.woBankMax);
}

// Called by step() every frame. Returns true when the wingover flies the glider this frame (step() then skips its own attitude update).
function wingover(dt, r, p, bank, gam) {
  WO.clock += dt;
  if (GL.tame || S.stalled || S.spin || S.upright || S.fl > 0 || S.diveT > 0 || state !== 'flying') {
    WO.on = false;
    return false;
  }
  const push = Math.max(0, -p);
  if (!WO.on) {
    const sim = typeof simSpeed !== 'undefined' ? simSpeed : 1,
      x2 = sim === 2 && !WOA.on && !input.kb;
    const kb = !!input.kb || (sim > 1 && !WOA.on && !x2); // the deliberate entry (woVEntryKb): on the keys, and at 5x / 10x, where a thermal turn with a little push-out would tip over
    const xc = typeof xcMode === 'function' && xcMode(),
      xk = xc ? 1.12 : 1; // (harder to start one in cross country: more speed, more bank and a firmer push)
    // Faster = easier: from the bare entry speed to WO_FAST_V x that speed the bank, push and roll needed ease off (WO_EASE_*), never below
    // the floors.
    // At 2x the bar sets a glide speed, and a banked turn's speed is held up to ~1.72 x stall at the 62 deg cap (flight.js). So at 2x the
    // touch / tilt bank, push and roll gate applies, but the speed gate sits clearly above any thermal turn's speed there (1.15 x trim,
    // 1.9 x stall): a thermal turn with some push-out stays a turn; dive for speed first, then roll in and push out.
    const vE = (kb ? woVEntryKb() : x2 ? Math.max(woVEntry(), GL.vTrim * 1.15, V_STALL * 1.9) : woVEntry()) * xk,
      fk = U.smooth(1, WO_FAST_V, S.v / vE);
    const ez = !!GL.woEasy,
      go =
        S.v > vE &&
        Math.abs(bank) > Math.max(WO_BANK_MIN, (ez ? 32 : 38) * DEG - (kb ? 0 : 4 * DEG) + (xc ? 8 * DEG : 0) - WO_EASE_BANK * fk) &&
        push > Math.max(WO_PUSH_MIN, (kb ? WO_PUSH_KB : WO_PUSH - 0.1) - (ez ? 0.1 : 0) + (xc ? 0.15 : 0) - WO_EASE_PUSH * fk) &&
        Math.abs(r) > (kb ? 0.3 : 0.25) - WO_EASE_ROLL * fk &&
        Math.sign(r) === Math.sign(bank) &&
        gam > -55 * DEG &&
        gam < 40 * DEG &&
        !S.loopOn &&
        !SW.settle.due(); // (a small push out calms a rocking glider: src/sim/settle.js)
    if (!go) {
      _woQ0.copy(S.q);
      _woV0.copy(S.vdir);
      _woSnapT = WO.clock;
      return false;
    } // (last frame's attitude and path: the nose's turn rate at entry)
    Object.assign(WO, {
      on: true,
      t: 0,
      psi: Math.atan2(-S.vdir.x, -S.vdir.z),
      gam: Math.asin(clamp(S.vdir.y, -1, 1)),
      phi: bank,
      entryV: S.v,
      arc: 0,
      rollRate: 0,
      n: 1,
      calm: 0,
      up: 0,
      turned: 0,
      bankMax: 0,
      mom: U.smooth(1.05, 1.4, S.v / (kb ? woVEntryKb() : woVEntry()))
    });
    if (WO.clock - WO.lastT > 7) WO.chain = 0;
    woQVec(
      _woOQ
        .copy(woPathQ(_woPQ, S.vdir, bank))
        .invert()
        .multiply(S.q),
      WO.off
    );
    WO.offV.set(0, 0, 0); // the nose's offset from the path now
    // This frame the nose turns on as it did last frame; the spring starts from there (WO.seed: the block below works out the offset's rate).
    WO.seed = true;
    WO.qPred.copy(S.q);
    if (WO.clock - _woSnapT < dt * 1.5 && dt > 0) WO.qPred.multiply(_woOQ.copy(_woQ0).invert().multiply(S.q)); // S.q x (last frame's rotation)
  }
  WO.t += dt;
  const v = Math.max(S.v, 6),
    vs = V_STALL,
    vt = GL.vTrim;

  // Keep the speed at the bottom through the climb. Update it on the next pull-out.
  if (WO.gam < 0 && Math.abs(WO.phi) < 45 * DEG) {
    WO.entryV = v;
    WO.arc = 0;
  }
  const power = woSteep() ? U.smooth(0.54, 0.91, WO.entryV / GL.vMax) : 0;
  const over = power * U.smooth(60 * DEG, 105 * DEG, Math.abs(WO.phi));
  // The roll-in, climb and dive run 45% quicker; near the top (slow and nose up or swinging over) the clock eases back.
  const peak = U.smooth(vs * 2.3, vs * 1.7, v) * U.smooth(-5 * DEG, 20 * DEG, WO.gam);
  const dt1 = dt;
  // Ease off the accelerated clock as the wing rolls past vertical, even on a fast entry.
  const kT = (WO_TS[likeOf(GL.key)] || 1) * lerp(1.45, 1, peak * (1 - 0.85 * WO.mom)) * (1 + 0.2 * WO.mom) * WO_FAST * (1 - 0.4 * over);
  dt *= kT;
  const nMax = Math.min(GL.woN || WO_N[likeOf(GL.key)] || 2.8, 0.93 * (v / vs) ** 2),
    nNeu = Math.min((v / vt) ** 2, nMax);
  const light = U.smooth(vs * 1.45, vs * 2.25, v); // near the top the bar goes light: the slow wing can't be loaded up
  let nCmd = p > 0 ? nNeu * (1 - 0.85 * Math.min(p, 1)) : lerp(nNeu, nMax, U.smooth(0, 1, push) * light);
  // After the top, on the way down, the wing stays unloaded longer, so the nose falls further before the pull-out at the bottom.
  if (WO.up > 15 * DEG && WO.gam < 5 * DEG)
    nCmd *= lerp(
      1,
      WO_DIVE_N,
      U.smooth(-WO_DIVE_DEG, -20 * DEG, WO.gam) * U.smooth(5 * DEG, -10 * DEG, WO.gam) * U.smooth(35 * DEG, 60 * DEG, Math.abs(WO.phi))
    ); // (only while still banked over from the top: once rolled toward level / the next side it pulls out again)
  nCmd *= WO.gam > 0 ? WO_LOAD : 1;
  // On release, ease the nose back toward level. At dive speed the usual neutral load
  // would pull straight into a second climb even with the wings level.
  const settle = 1 - U.smooth(0.05, 0.35, Math.max(Math.abs(r), Math.abs(p)));
  nCmd = lerp(nCmd, clamp(1 - WO.gam * 2, 0.4, 2.3), settle);
  nCmd = lerp(nCmd, WO_CREST_N, power * U.smooth(WO_CARVE[0], WO_CARVE[1], Math.abs(WO.phi))); // unload through the crest so the nose can arc into the dive
  WO.n = Math.min(WO.n + (nCmd - WO.n) * (1 - Math.exp(-dt * 4)), nMax); // (never more than the wing can hold at this speed)
  WO.vStall = vs * Math.sqrt(Math.max(WO.n, 0.3)) * (WO_STALL_K[likeOf(GL.key)] || 1); // the stall speed at this load (step() checks it)
  woBank(dt1, kT, r, push, power, over);
  // Rolling against the bank without pushing out to link, or pulling in on the climb, damps the swing.
  const counter = r * WO.phi < 0 ? U.smooth(0.1, 0.4, Math.abs(r)) : 0;
  const resist = U.smooth(0.25, 0.05, push) * Math.max(counter, WO.gam > 0 ? U.smooth(0.1, 0.4, p) : 0);
  const cg = Math.max(Math.cos(WO.gam), 0.2);
  const dGam = (G * (WO.n * Math.cos(WO.phi) - Math.cos(WO.gam))) / v + turb.pitch * 0.4 - 1.6 * resist * WO.gam;
  const pivot =
    Math.sign(WO.phi) *
    WO_PIVOT *
    U.smooth(vs * 1.65, vs * 1.15, v) *
    U.smooth(-15 * DEG, 20 * DEG, WO.gam) *
    U.smooth(35 * DEG, 75 * DEG, Math.abs(WO.phi)); // the swivel: slow at the top, the glider pivots round its low tip
  const tipW = v / (WO_TIP * (GL.spanM || 9.5) * kT); // the fastest the glider can swing round with its low tip as the (rough) fixed point: speed / radius, in the wingover's own clock
  const dPsi = clamp((G * WO.n * Math.sin(WO.phi)) / (v * cg) + pivot, -tipW, tipW); // (capped so the diving wing never corkscrews in place)
  // Ease into the path limits on successive swings, when there can still be plenty of pitch rate left.
  const pitch = clamp(dGam, (WO_DOWN - WO.gam) * 4, (WO_UP - WO.gam) * 4);
  WO.gam = clamp(WO.gam + pitch * dt, WO_DOWN, WO_UP);
  WO.psi -= dPsi * dt; // (yaw is counter-clockwise: a right bank turns it down)
  _woE.set(WO.gam, WO.psi, -WO.phi);
  _woPQ.setFromEuler(_woE);
  S.vdir.set(0, 0, -1).applyQuaternion(_woPQ); // the flight path
  if (WO.seed) {
    // entry frame: the nose turns on as it was; the offset's rate comes from that
    WO.seed = false;
    S.q.copy(WO.qPred).normalize();
    woQVec(_woOQ.copy(_woPQ).invert().multiply(S.q), _woB);
    WO.offV.copy(_woB).sub(WO.off).divideScalar(Math.max(dt1, 1e-4));
    if (WO.offV.length() > 3) WO.offV.setLength(3);
    WO.off.copy(_woB);
  } else if (WO.off.lengthSq() > 1e-10 || WO.offV.lengthSq() > 1e-10) {
    // the nose settles onto it (seamless entry, see WO_OFF_W), in real time
    const w = WO_OFF_W,
      h = Math.min(dt1, 0.05);
    WO.offV.addScaledVector(WO.offV, -2 * w * h).addScaledVector(WO.off, -w * w * h);
    WO.off.addScaledVector(WO.offV, h);
    if (WO.off.lengthSq() < 1e-10 && WO.offV.lengthSq() < 1e-8) (WO.off.set(0, 0, 0), WO.offV.set(0, 0, 0));
    // Fade the last trace of the entry offset before the crest, so the drawn wing shares the bank limit.
    _woB.copy(WO.off).multiplyScalar(1 - U.smooth(0.5, 1, WO.arc));
    S.q.copy(_woPQ).multiply(woVecQ(_woB, _woOQ)).normalize();
  } else S.q.copy(_woPQ);
  axes();
  // scoring: climbed, swung round and now diving out
  WO.up = Math.max(WO.up, WO.gam);
  WO.turned += Math.abs(dPsi) * dt;
  WO.bankMax = Math.max(WO.bankMax, Math.abs(WO.phi));
  const pastPeak = Math.abs(WO.phi) < WO.bankMax - 1 * DEG; // (it pays for the most bank, which a deep one reaches just after the crest)
  if (WO.up > 22 * DEG && WO.gam < -12 * DEG && WO.turned > 2.1 && WO.bankMax > 62 * DEG && pastPeak) {
    WO.chain = WO.clock - WO.lastT < 7 ? WO.chain + 1 : 1;
    WO.lastT = WO.clock;
    WO.up = WO.gam;
    WO.turned = 0;
    awardWingover(WO.chain, WO.bankMax);
    WO.bankMax = 0;
  }
  // it ends once the wing is back near level flight and the bar is let off (or near the stall the normal wing takes over)
  WO.calm = Math.abs(WO.phi) < (30 + 12 * resist) * DEG && Math.abs(WO.gam) < (18 + 8 * resist) * DEG && push < 0.3 ? WO.calm + dt1 : 0;
  if (WO.calm > 0.5 - 0.3 * resist || (S.v < vs * 0.8 * (WO_STALL_K[likeOf(GL.key)] || 1) && Math.abs(WO.phi) < 45 * DEG)) {
    WO.on = false; // (hung up slow with the wings level, it falls out of the sky like any stall)
    if (woSteep()) {
      // the speed left from the dive bleeds off gently, as after any dive that is let go (commandedSpeed, sim/flight.js): no jerk up
      S.vHold = Math.max(S.vHold || 0, S.v);
      S.vhRel = 2;
    }
  }
  return true;
}

/* Dev autopilot: the AUTO WO button (bottom right) flies linked wingovers the way the player should: dive for speed if
     it is short, roll in and push out, hold it over the top, and at the bottom of the dive roll the other way and push out again. The label
     above the button shows what it is doing with the bar. It stops itself (wings level) if it gets low. */
const WOA = { on: false, side: 1, up: false, msg: '' };
function woAutopilot() {
  axes();
  const gam = Math.asin(clamp(_f.y, -1, 1)),
    ve = woVEntry(),
    R = 0.8,
    P = -0.7;
  input.kb = false; // (the autopilot flies like the phone bar: the standard entry)
  let what;
  if (S.agl < 150) {
    input.roll = 0;
    input.pitch = 0;
    what = 'too low: wings level';
  } else if (!WO.on && S.v < ve * 1.15) {
    input.roll = 0;
    input.pitch = 1;
    WOA.up = false;
    what = 'dive for speed';
  } else {
    if (WOA.up && gam < -25 * DEG && S.v > ve) {
      WOA.side = -WOA.side;
      WOA.up = false;
    }
    if (WO.on && gam > 15 * DEG) WOA.up = true;
    input.roll = WOA.side * R;
    input.pitch = P;
    what = !WO.on
      ? 'roll in, push out'
      : WO.gam > 8 * DEG && S.v > V_STALL * 1.6
        ? 'climbing'
        : WO.gam > -10 * DEG
          ? 'over the top (swivel)'
          : 'diving: roll the other way at the bottom';
  }
  const side = input.roll > 0 ? 'RIGHT' : input.roll < 0 ? 'LEFT' : '-',
    bar =
      input.pitch < 0
        ? `PUSH OUT ${Math.round(-input.pitch * 100)}%`
        : input.pitch > 0
          ? `PULL IN ${Math.round(input.pitch * 100)}%`
          : 'BAR NEUTRAL';
  WOA.msg = `AUTO WINGOVERS\nROLL ${side} ${Math.round(Math.abs(input.roll) * 100)}% · ${bar}\n${what}`;
}
{
  const btn = $('btnAutoWO'),
    lab = $('woaLabel');
  if (btn) {
    const flipWO = () => {
      WOA.on = !WOA.on;
      WOA.up = false;
      btn.classList.toggle('fast', WOA.on);
      btn.setAttribute('aria-pressed', String(WOA.on));
      if (!WOA.on) {
        input.roll = 0;
        input.pitch = 0;
      }
      lab.hidden = !WOA.on;
    };
    btn.addEventListener('pointerdown', e => {
      e.stopPropagation();
      e.preventDefault();
      flipWO();
    }); // on the press: works with a finger already flying
    btn.addEventListener('click', e => {
      e.stopPropagation();
      if (e.detail === 0) flipWO();
    });
    setInterval(() => {
      if (lab && !lab.hidden) lab.textContent = state === 'flying' ? WOA.msg : 'AUTO WINGOVERS: waiting for flight';
    }, 120);
  }
}
