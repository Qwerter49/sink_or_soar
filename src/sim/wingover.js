/* Wingovers (Jay, 2026-12-10): a graceful climbing turn that swings over the top and dives back out the other way, separate from the loop.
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
   Game script part: all game parts share ONE global scope and must load in the order listed in index.html. */
'use strict';
const WO = {
  vStall: 7,
  on: false,
  t: 0,
  psi: 0,
  gam: 0,
  phi: 0,
  n: 1,
  calm: 0,
  up: 0,
  turned: 0,
  bankMax: 0,
  chain: 0,
  lastT: -99,
  clock: 0
};
const WO_N = { falcon: 3.0, sport: 3.0, stunt: 3.6, rx: 3.0 }; // (the Falcon flies like a loose Sport 3 since 2026-12-10) // most g the pilot can pull with the bar
// (the Sport 3, GL.woEasy, Jay 2026-12-15: "should be easier to do wingovers in": less speed, less bank and less push to start one)
const woVEntry = () => (GL.arcade ? 15 : GL.woEasy ? Math.max(GL.vTrim * 1.08, V_STALL * 1.65) : Math.max(GL.vTrim * 1.12, V_STALL * 1.75)); // speed needed to start one
// PC keyboard (Jay, 2026-12-14: "too easy to enter a wingover while trying to push out and turn in a thermal"): on the keys a wingover
// needs a deliberate entry: clearly more speed (dive for it first) and a firmer push out, so a pushed-out thermal turn stays a turn.
// Touch and tilt keep the entry above.
const woVEntryKb = () => (GL.arcade ? 18.5 : GL.woEasy ? Math.max(GL.vTrim * 1.2, V_STALL * 1.8) : Math.max(GL.vTrim * 1.3, V_STALL * 2.0));
const WO_FAST_V = 1.5,
  WO_EASE_BANK = 12 * DEG,
  WO_EASE_PUSH = 0.18,
  WO_EASE_ROLL = 0.08,
  WO_BANK_MIN = 22 * DEG,
  WO_PUSH_MIN = 0.06; // faster = easier entry (see wingover())
const WO_PUSH = 0.3,
  WO_PUSH_KB = 0.55; // (touch / tilt, Jay 2026-12-16 "easier to input on mobile": 0.1 less push, 4 deg less bank, 0.25 roll)
// The manoeuvre runs this much faster than the raw point-mass rates (Jay, 2026-12-14: "goes a little too slow"): about 3.5 s per linked
// wingover on the Sport 3 and Falcon instead of 4.2, and 4.2 s on the stunt wing instead of 5.3. Speed and height still come from step(),
// where a Wills Wing in a wingover now has less induced drag (0.4 instead of 0.6 of the extra load), so the quicker swing still climbs
// about as high as before (peak ~45 deg nose up on linked ones) instead of flattening out.
const WO_TS = { falcon: 1.2, sport: 1.2, stunt: 1.35, rx: 1.2 };
const WO_FAST = 1.12,
  /* (flight.js: a wingover also has 40% more base drag, Jay 12-16 "lose slightly more altitude") */ WO_LOAD = 0.95,
  WO_PIVOT = 1.0,
  WO_TIP = 0.6; // smoother swoops (Jay, 2026-12-16 evening: "they spin, like a pirouette"; 12-17: "rotating with the wingtip as the fixed point"): the swing never turns tighter than round the low wingtip (radius WO_TIP x span), a lazier roll, a little less bank over the top
// Seamless entry (Jay, 2026-12-18: "a slight disconnect when starting a wingover, more apparent in helmet cam"): the wingover flies the
// nose along its flight path, but in normal flight the nose leads the path (pushed out and rolling in: ~5 deg higher, ~8 deg further round),
// so the wing used to jump onto the path in one frame (and the helmet eye, 1.3 m under the wing, moved ~20 cm). Now the nose keeps its
// attitude and turn rate at entry and settles onto the path on a critically damped spring (WO.off / WO.offV: the nose's offset from the
// path as an axis-angle vector in the path frame). Only the drawn / camera attitude S.q has it: the path, speed and height are unchanged.
const WO_DIVE_N = 0.75,
  WO_DIVE_DEG = 32 * DEG; // the dive after the top: unloaded to WO_DIVE_N down to WO_DIVE_DEG nose down (stable-329: 0.4 and 60; Build 398: 0.32 and 68; Jay 12-19 "dive way too long, ~8x": now 0.75 and 32 = a short dive)
// Falcon (Jay, 2026-12-21: "too hard to do wingovers in a falcon without stalling, make stalling take about 20% more effort"): in a
// wingover its stall speed is 1/1.2 of the usual, so it takes about 20% more slowing to stall. Only while a wingover is on: normal flight,
// thermalling and the other gliders are unchanged.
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
function woBankOf(q) {
  const ry = _woA.set(1, 0, 0).applyQuaternion(q).y,
    uy = _woA.set(0, 1, 0).applyQuaternion(q).y;
  return Math.atan2(-ry, uy);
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
function woEnd() {
  WO.on = false;
}
// Called by step() every frame. Returns true when the wingover flies the glider this frame (step() then skips its own attitude update).
function wingover(dt, r, p, bank, gam) {
  WO.clock += dt;
  if (S.stalled || S.spin || S.upright || S.fl > 0 || S.diveT > 0 || state !== 'flying') {
    if (WO.on) woEnd();
    return false;
  }
  const push = Math.max(0, -p);
  if (!WO.on) {
    const sim = typeof simSpeed !== 'undefined' ? simSpeed : 1,
      x2 = sim === 2 && !WOA.on && !GL.arcade && !input.kb; // (2x sim speed, Jay 2026-12-21: "should be able to do wingovers at 2x speed", without making thermals harder to core)
    const kb = !!input.kb || (sim > 1 && !WOA.on && !x2); // (flown on the keys: see woVEntryKb. 5x / 10x too, Jay 2026-12-16: a thermal turn with a little push-out kept tipping into wingovers there)
    const xc = typeof xcMode === 'function' && xcMode(),
      xk = xc ? 1.12 : 1; // (Jay, 2026-12-16 evening: harder to start one in cross country: more speed, more bank and a firmer push)
    // Faster = easier (Jay, 2026-12-18: "wing overs should be easier to enter the faster you are going"): at the bare entry speed the gate
    // is as before; from there to WO_FAST_V x that speed the bank, push and roll needed ease off (WO_EASE_*), never below the floors.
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
        !(GL.arcade && (S.hardR > 0.3 || S.hardP > 0.3)); // (the stunt wing's hard roll and hard pull stay a barrel roll and a loop)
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
    // This frame the nose carries on turning as it was (its last frame's rotation again), so its turn rate doesn't step either; the spring
    // starts from there (WO.seed: the per-frame block below works out the offset's rate from it).
    WO.seed = true;
    WO.qPred.copy(S.q);
    if (WO.clock - _woSnapT < dt * 1.5 && dt > 0) WO.qPred.multiply(_woOQ.copy(_woQ0).invert().multiply(S.q)); // S.q x (last frame's rotation)
  }
  WO.t += dt;
  const v = Math.max(S.v, 6),
    vs = GL.arcade ? V_STALL * 0.72 : V_STALL,
    vt = GL.arcade ? 16 : GL.vTrim; // (the stunt wing has a generous arcade stall speed)
  // Faster wingovers (Jay, 2026-12-16: "should happen faster, only the peak at the current speed"): the roll-in, climb and dive run
  // 45% quicker; near the top (slow and nose up or swinging over) the clock eases back to today's pace.
  const peak = U.smooth(vs * 2.3, vs * 1.7, v) * U.smooth(-5 * DEG, 20 * DEG, WO.gam);
  const dt1 = dt;
  dt *= (WO_TS[GL.key] || 1) * lerp(1.45, 1, peak * (1 - 0.85 * (WO.mom || 0))) * (1 + 0.2 * (WO.mom || 0)) * WO_FAST; // (WO_FAST: Jay, 2026-12-16 evening, "slightly faster") // (Jay, 2026-12-16: entered with more momentum it goes over the top faster too; only a bare-minimum entry slows at the peak like this) // (the wingover's own clock: see WO_TS)
  const nMax = Math.min(GL.woN || WO_N[GL.key] || 2.8, 0.93 * (v / vs) ** 2),
    nNeu = Math.min((v / vt) ** 2, nMax);
  const light = U.smooth(vs * 1.45, vs * 2.25, v); // near the top the bar goes light: the slow wing can't be loaded up
  let nCmd = p > 0 ? nNeu * (1 - 0.85 * Math.min(p, 1)) : lerp(nNeu, nMax, U.smooth(0, 1, push) * light);
  // Dive more (Jay, 2026-12-15): after the top, on the way down, the wing stays unloaded longer, so the nose falls further (steeper and
  // deeper dive) before the pull-out at the bottom. Until about 60 deg nose down the load is held back.
  if (WO.up > 15 * DEG && WO.gam < 5 * DEG)
    nCmd *= lerp(
      1,
      WO_DIVE_N,
      U.smooth(-WO_DIVE_DEG, -20 * DEG, WO.gam) * U.smooth(5 * DEG, -10 * DEG, WO.gam) * U.smooth(35 * DEG, 60 * DEG, Math.abs(WO.phi))
    ); // (only while still banked over from the top: once rolled toward level / the next side it pulls out again)
  nCmd *= WO.gam > 0 ? WO_LOAD : 1; // (a little less lift all the way round: lower climbs, deeper and faster dives, more height lost per wingover)
  WO.n = Math.min(WO.n + (nCmd - WO.n) * (1 - Math.exp(-dt * 4)), nMax); // (never more than the wing can hold at this speed)
  WO.vStall = vs * Math.sqrt(Math.max(WO.n, 0.3)) * (WO_STALL_K[GL.key] || 1); // the stall speed at this load (step() checks it)
  // bank: the bar sideways sets it (past vertical with full roll); the roll is lazier when slow
  // While fast the bank is held to ~40 deg, so pushing out climbs the nose steeply first (and at the bottom of the dive pulls it back up the
  // next wall); as the speed bleeds off toward the stall the wing is let over (up to 112 deg with full roll) and swivels round.
  const bTop = Math.min(104 * DEG, GL.woBankMax ? GL.woBankMax - 10 * DEG : 104 * DEG); // (the Falcon's smaller wingovers)
  const slow = U.smooth(Math.max(woVEntry() * 0.9, vs * 2.15), vs * 1.7, v),
    bCap = lerp(38 * DEG, bTop, Math.max(slow, 0.35 * U.smooth(10 * DEG, 45 * DEG, WO.gam))); // (Jay, 2026-12-16: no slow-down as it starts: the wing banks on as the nose comes up, so it turns into the climb instead of zooming straight up)
  let phT = clamp(r * 112 * DEG, -bCap, bCap);
  if (WO.gam > 0 && Math.abs(r) > 0.2)
    phT =
      Math.sign(r) *
      Math.max(
        Math.abs(phT),
        lerp(0, Math.min(94 * DEG, bTop), GL.woEasy ? U.smooth(vs * 2.2, vs * 1.6, v) : U.smooth(vs * 1.85, vs * 1.4, v))
      ); // (the Sport 3 swings over sooner: it no longer hangs at the top and stalls) // close to the stall the high wing swings over by itself
  const rate = (GL.arcade ? 2.4 : GL.rollMax) * 0.6 * clamp(v / (1.6 * vs), 0.6, 1.15);
  WO.phi += clamp((phT - WO.phi) * 2.2, -rate, rate) * dt + turb.roll * dt * 0.5;
  const bMax = GL.woBankMax || 125 * DEG;
  WO.phi = clamp(WO.phi, -bMax, bMax); // (Falcon: never past 115 deg)
  // Settling out (Jay, 2026-12-16 evening: "if you resist the movement of the diving and climbing it should settle out"): rolling against the
  // bank without pushing out to link, or pulling in on the climb, damps the swing back toward level flight and ends the wingover sooner.
  const resist =
    push < 0.15
      ? Math.max(Math.sign(r) !== Math.sign(WO.phi) ? U.smooth(0.1, 0.4, Math.abs(r)) : 0, WO.gam > 0 ? U.smooth(0.1, 0.4, p) : 0)
      : 0;
  const cg = Math.max(Math.cos(WO.gam), 0.2);
  const dGam = (G * (WO.n * Math.cos(WO.phi) - Math.cos(WO.gam))) / v + turb.pitch * 0.4 - 1.6 * resist * WO.gam;
  const pivot =
    Math.sign(WO.phi) *
    WO_PIVOT *
    U.smooth(vs * 1.65, vs * 1.15, v) *
    U.smooth(-15 * DEG, 20 * DEG, WO.gam) *
    U.smooth(35 * DEG, 75 * DEG, Math.abs(WO.phi)); // the swivel: slow at the top, the glider pivots round its low tip
  const kT = dt / Math.max(dt1, 1e-6),
    tipW = v / (WO_TIP * (GL.spanM || 9.5) * kT); // the fastest the glider can swing round with its low tip as the (rough) fixed point: speed / radius, in the wingover's own clock
  const dPsi = clamp((G * WO.n * Math.sin(WO.phi)) / (v * cg) + pivot, -tipW, tipW); // (the heading turn spins the whole wing about the vertical: capped so the diving wing never corkscrews in place)
  WO.gam = clamp(WO.gam + dGam * dt, -80 * DEG, 62 * DEG);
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
    S.q.copy(_woPQ).multiply(woVecQ(WO.off, _woOQ)).normalize();
  } else S.q.copy(_woPQ);
  axes();
  // scoring: climbed, swung round and now diving out
  WO.up = Math.max(WO.up, WO.gam);
  WO.turned += Math.abs(dPsi) * dt;
  WO.bankMax = Math.max(WO.bankMax, Math.abs(WO.phi));
  if (WO.up > 22 * DEG && WO.gam < -12 * DEG && WO.turned > 2.1 && WO.bankMax > 62 * DEG) {
    WO.chain = WO.clock - WO.lastT < 7 ? WO.chain + 1 : 1;
    WO.lastT = WO.clock;
    WO.up = WO.gam;
    WO.turned = 0;
    WO.bankMax = 0;
    awardWingover(WO.chain);
  }
  // it ends once the wing is back near level flight and the bar is let off (or near the stall the normal wing takes over)
  WO.calm = Math.abs(WO.phi) < (30 + 12 * resist) * DEG && Math.abs(WO.gam) < (18 + 8 * resist) * DEG && push < 0.3 ? WO.calm + dt1 : 0;
  if (WO.calm > 0.5 - 0.3 * resist || (S.v < vs * 0.8 * (WO_STALL_K[GL.key] || 1) && Math.abs(WO.phi) < 45 * DEG)) woEnd(); // (hung up slow with the wings level, it falls out of the sky like any stall)
  return true;
}

/* Dev autopilot (Jay, 2026-12-10): the AUTO WO button (bottom right) flies linked wingovers the way the player should: dive for speed if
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
    input.pitch = 0.6;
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
