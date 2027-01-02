/* Landing: go upright on final (a tap below 50 ft), then flare (push out hard) just before touchdown.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, sim/flight-state.js, app/run-state.js, audio/audio.js, render/glider-model.js, config/gliders.js, ui/settings.js,
     sim/launch.js, modes/race.js, THREE (three.js r128, loaded from index.html).
   Used by: sim/flight.js, sim/launch.js, sim/scoring.js, render/camera.js, ui/hud.js, app/main-loop.js.
*/
'use strict';
/* ---------- Landing ----------
     Below 50 ft a tap swings the pilot upright in the harness (S.upright, the same pose as just after launch: a little extra sink).
     Upright and low, pushing the bar out hard is a flare: the wing balloons up with whatever speed is left and the speed bleeds off fast.
       on time (about 1 to 2 m up): the nose goes almost straight up, the speed is gone and the wing floats you down onto your feet.
       a little weak / late       : you touch down with some speed left and run it out.
       too late (or no flare)     : you arrive with flying speed: the nose goes in, a whack.
       too early                  : you balloon up, run out of speed and stall in from height.
     Landing prone (never went upright) is a belly landing on the base bar: a crash. */
const INJURE_VY = 8.5; // m/s: a lawn dart that hits the ground descending faster than this injures the pilot (0 points)
const FINAL_AGL = 15.24, // m (50 ft): below this a tap goes upright
  FLARE_AGL = 8, // m: below this a hard push-out is a flare
  FLARE_DRAG = 0.45, // 1/s: how fast a full flare bleeds the speed off
  FLARE_LIFT = 0.12, // the balloon: m/s of climb per m/s of speed left over 0.7 x stall
  FLARE_SINK0 = 1.26, // m/s: the parachuting sink of a stalled, held flare: at first...
  FLARE_SINKG = 1.8, // ...m/s more per second...
  FLARE_SINKMAX = 4.1, // ...up to this
  FLARE_GAM = 4 * DEG; // the path the flare rounds out to
const quietWarn = () => S.upright && S.agl < FINAL_AGL * 2; // upright low down (final, flare, just off launch): no stall warnings, you are meant to be slow
/* Landing only happens where the world allows it (Lookout lands in the valley only, never on the ridge); worlds without landableland anywhere. */
const landArea = () => {
  const w = E.world;
  return !w || !w.landable || w.landable(S.pos.x, S.pos.z) || overFinal();
};
/* On the way in to a field that can only be reached low over the water (Valle de Bravo's lake field: world.finalOver). The pilot goes upright and flares there as over
   the field itself; touching down there is still no landing (canLand, src/sim/scoring.js). */
const overFinal = () => !!E.world && !!E.world.finalOver && E.world.finalOver(S.pos.x, S.pos.z);
// Racing low through the gates (src/modes/race.js) is no final: only a pilot who slows down, or has passed the last gate, means to land.
const racingLow = () => SW.race.here() && nextGate < E.gates.length && S.v > V_STALL * 1.4;
const onFinal = () => state === 'flying' && !S.upright && S.airT > 8 && S.agl < FINAL_AGL && landArea() && !racingLow();
function goUpright() {
  if (!onFinal()) return;
  S.upright = true;
  beep(600, 0.08, 0.1);
  vibrate(20);
}
/* How hard the pilot is flaring right now (0..1): only upright and low. */
const flareAmount = p =>
  staysUpright()
    ? state === 'flying'
      ? SW.hillFlight.flare(p)
      : 0
    : S.upright && state === 'flying' && S.agl < FLARE_AGL && landArea()
      ? U.smooth(0.55, 0.9, -p)
      : 0;
/* Touchdown on landable ground: was it a landing? Sets crashCause when it was not. */
function landingOk() {
  if (!S.upright) {
    crashCause = 'belly';
    return false;
  }
  if (S.dart) {
    crashCause = 'lawndart';
    S.landAnim = { kind: 'whack', t: 0 };
    S.injured = S.vel.y < -INJURE_VY && !SW.career.landedOut(); // (landing out never hurts in career mode)
    return false;
  } // ballooned, stalled and lawn darted: nose first (hard enough: injured)
  if (S.vel.y < -(S.flareSt > 0 ? FLARE_SINKMAX + 0.3 : 3.8)) {
    crashCause = 'balloon';
    return false;
  } // dropped in: flared too high, stalled (a held flare parachuting down at its own capped sink lands firm)
  if (S.v > V_STALL * 1.3) {
    crashCause = 'whack';
    S.landAnim = { kind: 'whack', t: 0 };
    return false;
  } // still flying: flared too late
  S.landKind = S.v > V_STALL * 0.85 ? 'runout' : S.vel.y > -2.6 ? 'perfect' : 'firm'; // a weak flare leaves speed to run off
  return true;
}
/* Flare and landing animation (visual only; the physics never sees it). S.noseUp pitches the wing about the hang point; the pilot under it stands,
     hangs or runs on their own (src/render/pilot-pose.js). Flaring: the nose goes up with the push, almost straight up in a full flare. After touchdown:
       perfect: the wing comes down from vertical while the pilot stands; runout: the pilot runs it out, the wing settling;
       whack: the nose slams into the ground and the pilot is thrown forward onto the bar.
     Returns how far the pilot is thrown forward, 0..1. */
const _qn = new THREE.Quaternion();
function updateFlarePose(dt) {
  const A = S.landAnim;
  let tgt = 0,
    rate = 3,
    thrown = 0;
  if (state === 'flying' && S.dart) {
    tgt = 0;
    rate = 9;
  } // the lawn dart: the flare pitch drops out at once (the wing itself is nose down)
  else if (state === 'flying' && S.upright) tgt = (S.flareSt > 0 ? 76 : 74 * (S.fl || 0)) * DEG;
  else if (A && (state === 'landed' || state === 'crashed')) {
    A.t += dt;
    if (A.kind === 'perfect' || A.kind === 'firm') {
      tgt = lerp(70, 14, U.smooth(0.5, 2.2, A.t)) * DEG;
      rate = 2.5;
    } else if (A.kind === 'runout') {
      if (A.v > 0) {
        // run it out: the pilot keeps going, the speed bleeds off in a few strides
        S.pos.x += A.dx * A.v * dt;
        S.pos.z += A.dz * A.v * dt;
        A.v = Math.max(0, A.v - 3.2 * dt);
        S.pos.y = E.groundAt(S.pos.x, S.pos.z) + 2.7;
        glider.position.copy(S.pos);
      }
      tgt = lerp(35, 12, U.smooth(0, 2, A.t)) * DEG;
    } else if (A.kind === 'whack') {
      tgt = -38 * DEG + 6 * DEG * Math.exp(-A.t * 3) * Math.sin(A.t * 14);
      rate = 12;
      thrown = CRASH.swinging ? 0 : U.smooth(0, 0.35, A.t);
    } // (in a crash the pilot swings on the strap instead: src/render/crash-fx.js)
  }
  S.noseUp = lerp(S.noseUp || 0, tgt, Math.min(1, dt * rate));
  const a = S.noseUp;
  if (Math.abs(a) > 1e-4) glider.quaternion.multiply(_qn.setFromAxisAngle(AX, a));
  return thrown;
}
/* Height tape on final: the feet's height above the ground on a 0-12 m scale, with this glider's flare window in green. */
const dartAGL = () => 6.5; // m: stalling in a flare higher than this (a balloon) lawn darts (src/sim/flight.js); lower, the wing parachutes in
const FLARE_WIN = { falcon: [1.0, 1.6], sport: [1.0, 1.6], rx: [1.0, 1.6], t3: [1.0, 1.6] },
  FT_MAX = 12,
  ftEl = { box: $('flareTape'), band: $('ftBand'), mark: $('ftMark'), val: $('ftVal') };
function updateFlareTape() {
  const on = state === 'flying' && !SW.igc.on() && S.upright && S.airT > 8 && S.agl < FINAL_AGL && landArea();
  if (ftEl.box.hidden === on) ftEl.box.hidden = !on;
  if (!on) return;
  const w = FLARE_WIN[likeOf(GL.key)] || FLARE_WIN.falcon,
    y = v => (1 - Math.min(v, FT_MAX) / FT_MAX) * 100;
  ftEl.band.style.top = y(w[1]) + '%';
  ftEl.band.style.height = y(w[0]) - y(w[1]) + '%';
  ftEl.mark.style.top = y(Math.max(0, S.agl)) + '%';
  ftEl.val.textContent = Math.max(0, Math.round(lenF(S.agl)));
  ftEl.box.classList.toggle('now', S.agl >= w[0] && S.agl <= w[1]);
}
/* The final-approach prompt (shown in the middle of the screen, see updateLaunchUI). */
function landingCue(tap) {
  if (onFinal()) return [`FINAL · ${tap} TO GO UPRIGHT`, false];
  if (
    S.upright &&
    state === 'flying' &&
    !S.rolling &&
    S.airT > (staysUpright() ? 2 : 8) &&
    S.agl < (staysUpright() ? 5 : FINAL_AGL) &&
    landArea()
  )
    return ['UPRIGHT · PUSH OUT HARD TO FLARE JUST BEFORE TOUCHDOWN', true];
  return null;
}
