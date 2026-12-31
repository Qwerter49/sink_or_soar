/* Near the ground: the wind gradient, ground effect and the round-out. All three work from the wing's real height over the terrain.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, sim/flight-state.js, app/run-state.js, config/gliders.js, sim/landing.js, sim/wind.js, sim/wingover.js, input/input-state.js.
   Used by: sim/flight.js.
*/
'use strict';
/* 1. Wind gradient. Friction slows the wind near the ground; in neutral air it follows a log law of height. Below GRAD_TOP the wind is
      ln(h / GRAD_Z0) / ln(GRAD_TOP / GRAD_Z0) of the wind up there: about 87% at 10 m, 57% at 2 m over GRAD_Z0 = 0.1 (rough pasture).
      The glider's momentum does not change with the wind, so sinking into a weaker headwind takes the same amount off its airspeed (and a
      weaker tailwind adds it), here times GRAD_GAIN. Come in with speed to spare. Only where you can land (landArea), so ridge soaring is left alone.
   2. Ground effect. The ground cuts the wing's downwash, so the induced drag (GL.pa / v) falls. Wieselsberger's formula for h / b
      (wing height over span): 1 - (1 - 1.32 h/b) / (1.05 + 7.4 h/b). About 0.72 of free-air induced drag at touchdown height, 0.93 at
      half a span, 1 from about 3/4 of a span up. Parasite drag (GL.pb v^3) is unchanged, so it matters most when slow.
   3. Round-out. With flying speed and the bar not hard in, the cushion of air turns the approach into a level run with the feet about
      RO_H up, where the speed bleeds off. Pull hard and you still fly into the ground; run out of speed and you settle. This part is a
      game aid on top of the physics. A hard push out is still the flare (src/sim/landing.js). */
const GRAD_TOP = 20, // m: no gradient from this wing height up
  GRAD_GAIN = 4, // airspeed lost for each m/s the wind drops: 1 = textbook, which the landing areas' light winds make too faint to feel
  GRAD_Z0 = 0.1, // m: roughness of the ground; more = a stronger gradient
  GRAD_MIN_H = 1, // m: the wind stops dropping below this wing height
  WING_H = 1.9, // m: the wing over the pilot's feet
  RO_H = 1.1, // m: feet height of the level run (the bottom of the flare window)
  RO_RATE = 0.9, // 1/s: the most sink allowed is this x the height left above RO_H; less = a higher, earlier round-out
  RO_CLIMB = 2 * DEG, // steepest climb in the level run short of a flare, so easing the bar out does not balloon
  RO_CUSHION = 0.8, // m/s: the most extra sink (upright, mushing) the cushion holds off
  NG_FROM = 8, // s after take-off: none of this before (the launch is untouched)
  NG_EASE = 3; // s: then it fades in over this
const inducedFactor = (h, span) => {
  const r = Math.max(h / span, 0.1);
  return clamp(1 - (1 - 1.32 * r) / (1.05 + 7.4 * r), 0, 1);
};
const gradientFactor = h => clamp(Math.log(Math.max(h, GRAD_MIN_H) / GRAD_Z0) / Math.log(GRAD_TOP / GRAD_Z0), 0, 1);
// The glider's sink (polar) with ground effect taken off its induced part.
const nearSink = v => polarSink(v) - ((1 - (S.ge || 1)) * GL.pa) / v + SW.monkey.sink(v); // (standing on the bar: more)
/* Once a step, before the speed is worked out: S.hw (wing height, m), S.ge (induced drag factor) and S.gradK (share of the wind that is
   left this low). The change in gradK changes the airspeed. */
// 0 .. 1: how much of it there is, s after take-off. The training hills have it from the start: their flights last 8 s
const nearFrom = () => (staysUpright() ? U.smooth(0.3, 1.2, S.airT) : U.smooth(NG_FROM, NG_FROM + NG_EASE, S.airT));
function nearGround(dt) {
  const on = state === 'flying' ? nearFrom() : 0;
  S.hw = S.pos.y - E.groundAt(S.pos.x, S.pos.z);
  S.ge = lerp(1, inducedFactor(S.hw, GL.spanM), on);
  // (the training hills: you take off inside the slow air near the ground, sim/hill-flight.js run, so there is none to fall into after it)
  const slowAir = staysUpright() && state === 'flying' ? 1 : on,
    tgt = slowAir && landArea() ? lerp(1, gradientFactor(S.hw), slowAir) : 1;
  if (!slowAir) {
    S.gradK = 1;
    return;
  }
  const was = S.gradK == null ? tgt : S.gradK;
  S.gradK = was + (tgt - was) * Math.min(1, dt / 0.25); // (eased, so the edge of a landing area is no step)
  windHere(S.pos, wind);
  S.v = Math.max(5, S.v - (wind.x * S.vdir.x + wind.z * S.vdir.z) * (S.gradK - was) * GRAD_GAIN);
}
/* After the pitch rate is chosen: round out onto the level run. Sets S.roK (0..1, how much the cushion is holding). Returns pr. */
function roundOut(pr, gam, fl, woOn) {
  S.roK = 0;
  if (state !== 'flying' || nearFrom() <= 0 || S.hw > 30 || S.stalled || S.loopOn || woOn || fl > 0 || _u.y < 0.7 || !landArea()) return pr;
  const feet = S.hw - WING_H,
    k = U.smooth(V_STALL * 1.1, V_STALL * 1.35, S.v) * (1 - pullDive(input.pitch)) * nearFrom();
  if (k <= 0) return pr;
  S.roK = k;
  const rate = G_RO => clamp((G_RO - gam) * GL.pGain * 1.6, -GL.pRate * 1.5, GL.pRate * 1.5),
    floor =
      -Math.asin(clamp((Math.max(0, feet - RO_H) * RO_RATE) / S.v, 0, 0.9)) -
      (staysUpright() ? Math.max(0, SW.hillFlight.downhill(S.vdir.x, S.vdir.z, 3)) : 0); // (level with the slope, not with the horizon)
  let out = Math.max(pr, rate(floor));
  if (input.pitch > -0.55) out = lerp(out, Math.min(out, rate(RO_CLIMB)), U.smooth(4, 2, feet));
  return lerp(pr, out, k);
}
// Extra m/s of climb that holds off the sink of hanging upright (or mushing) in the level run. It only cancels sink, it never lifts.
const groundCushion = () =>
  S.roK > 0 ? Math.min(RO_CUSHION * S.roK * U.smooth(2.5, 1.2, S.hw - WING_H), Math.max(0, S.vdir.y * S.v - S.vel.y)) : 0;
