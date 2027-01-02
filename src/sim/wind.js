/* Wind levels (WLEVELS), wind profile windAt/wind.mean (SW.wind), turbulence channels.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, world/engine-world.js, util/util.js, sim/day.js, sim/day-wind.js, world/ridge-lift.js, ui/settings.js.
   Used by: 14 other files (most of the game).
*/
'use strict';
/* ---------- Wind ----------
     Menu picks a level: None / Weak / Medium / High / Very strong = 0 / 5 / 10 / 15 / 27 mph at launch altitude (eased by windEase: about 0 / 5 / 8 / 11 mph). The world's wind profile gives the SHAPE (weaker low,
     stronger high, veering with height); the level scales it so the wind at launch altitude is exactly the chosen speed.
     wind.at(y) = the wind at altitude y (m above sea level), gusts and lulls included: {x, z, speed, from}. x/z = the way the air is moving (m/s);
     from = degrees clockwise from the launch heading that the wind blows FROM (0 = dead headwind, 90 = from the right).
     wind.mean(y) = the same without the cycles (the steady wind thermals drift with). wind.t = wind clock in seconds.
     windHere(P, out) = the wind at a place: the same, plus the night wind that runs down the slopes on the morning of a Full day.
     A world whose valleys have winds of their own gives localWind(P, out, steady): it changes out.x, out.z and out.speed, the wind at P's height, to the wind at P
     (worlds/valle-air.js). windHere asks it, and so does wind.meanAt(P, out), the steady wind at a place without the night wind.
     In a Full day the wind pick is the average from 2 to 4 PM, and every other hour has its own share of it (src/sim/day-wind.js).
     windAt(y, out, false, ahead) = the wind that will blow `ahead` seconds from now (launchWindIn, src/sim/launch.js).
     A world supplies  world.wind = { alt0, alt1, mph0, mph1, from0, from1, compass }; no profile = steady wind at the chosen speed at every height.
     A world with  world.steadyWind = { mph, gusts }  (Point of the Mountain) has one wind outside a Full day: mph at launch as it is felt, and the share of the
     ordinary swells, gusts, swings and bumps that it has. Nothing is picked there: it counts as level STEADY (windRow, wind.gustK). How steady the air is at a launch: launchAir, sim/launch.js.
     The profile ends at alt1. Over the clouds of a world with a cloud base the wind picks up again (ALOFT), as fast as it did on average from
     the valley to cloud base (wind.shear()): that is what makes the side lift by the clouds (src/world/cloud-air.js). */
const MPH = 0.44704;
// Each level: mph at launch before windEase, cyc how much the wind ebbs and flows (share), dir how far it swings (deg), turb how rough it is.
const WLEVELS = [
  { key: '0', name: 'None', mph: 0, cyc: 0, dir: 0, turb: 0 },
  { key: '1', name: 'Weak', mph: 5, cyc: 0.55, dir: 14, turb: 0.15 },
  { key: '2', name: 'Medium', mph: 10, cyc: 0.45, dir: 11, turb: 0.25 },
  { key: '3', name: 'High', mph: 15, cyc: 0.4, dir: 8, turb: 0.3 },
  { key: '4', name: 'Very strong', mph: 27, cyc: 0.38, dir: 7, turb: 0.36 }
];
/* Wind 25% lighter, on a log scale so it bites harder the stronger the wind: 15 mph -> 11.3 (-25%), 25 mph -> 16.9
     (-32%), 10 mph -> 8.0 (-20%), 5 mph -> 4.7 (-7%); under ~3.5 mph unchanged. Applied to the whole profile in windAt (so ridge lift,
     drift and the launch wind all follow). */
const windEase = sp => (sp > 0 ? sp * Math.min(1, 0.75 * Math.pow(sp / (15 * MPH), -0.2)) : sp);
// What mph a level needs, so that windEase leaves `felt` mph of it (over 3.5 mph)
const windBeforeEase = felt => Math.pow(felt / (0.75 * Math.pow(15, 0.2)), 1.25);
const STEADY = 3; // the level that a steady wind counts as, for all that goes by level (thermals, how the glider stands on launch)
// The row of a site's one steady wind, or null. site: a world or its card in the menu
const steadyRow = site =>
  site && site.steadyWind ? { ...WLEVELS[STEADY], name: 'Steady', mph: windBeforeEase(site.steadyWind.mph) } : null;
const storedW = store.get('windLevel');
let wlev = storedW !== null && WLEVELS[+storedW] ? +storedW : store.get('wind') === '0' ? 0 : 2;
const wind = (SW.wind = { x: 0, z: 0, speed: 0, from: 0, level: wlev, on: wlev > 0, t: 0 });
/* Cross days: each flight rolls the day's overall wind direction: most days straight up the ridge, some days swung off to one side, more
     often and further the stronger the wind. dayCross (deg, + = from the right) is how far the launch wind sits off the usual side (windAt
     turns the whole column by dayOff); the launch cycles still come straight up the slope now and then (launch.js). DAYX, per level
     None..Very strong: the chance of a cross day, and the most it swings (deg). */
const DAYX = { p: [0, 0.2, 0.3, 0.45, 0.55], max: [0, 15, 22, 32, 40] };
// The site's one steady wind is blowing
const steadyOn = () => !!(E.world && E.world.steadyWind) && wind.level === STEADY && !SW.day.on;
let sRow = null,
  sFor = null;
// The row of the wind that blows now
function windRow() {
  if (!steadyOn()) return WLEVELS[wind.level];
  if (sFor !== E.world) sRow = steadyRow((sFor = E.world));
  return sRow;
}
// The share of the ordinary swells, gusts, swings and bumps that this wind has: 1, but for a steady wind. (The rotor behind a hill is as rough as ever)
wind.gustK = () => (steadyOn() ? E.world.steadyWind.gusts : 1);
wind.dayCross = 0;
wind.dayOff = 0; // dayOff: what windAt actually adds (see there)
wind.rollDay = lv => {
  const r = Math.random;
  wind.dayCross = !DAYX.p[lv] || r() >= DAYX.p[lv] ? 0 : (r() < 0.5 ? -1 : 1) * DAYX.max[lv] * (0.45 + 0.55 * r());
  if (E.world && E.world.rollDay) wind.dayCross = E.world.rollDay(wind.dayCross); // (a site whose wind comes from several ways: worlds/florida.js)
  if (E.world && E.world.steadyWind) wind.dayCross = 0;
  wind.dayOff = wind.dayCross;
  return wind.dayCross;
};
let wRef = null,
  wRefWorld = null;
const launchAlt = () => {
  const w = E.world;
  if (!w) return null;
  if (wRefWorld !== w) {
    wRefWorld = w;
    wRef = w.start ? E.gridH(w.start.x, w.start.z) : null;
  }
  return wRef;
};
const ALOFT = { from: 150, most: 1200 }; // m over midday's cloud base where the wind starts to grow again, and for how many metres
const _wh = new V3();
/* The steady speed (m/s) that the wind pick has at height y at midday, by the world's wind profile. */
wind.picked = y => {
  const L = windRow(),
    prof = E.world && E.world.wind;
  if (!prof || !L.mph) return windEase(L.mph * MPH);
  const mph = at => lerp(prof.mph0, prof.mph1, clamp((at - prof.alt0) / (prof.alt1 - prof.alt0), 0, 1)),
    ya = launchAlt();
  return windEase(((L.mph * mph(y)) / mph(ya === null ? prof.alt0 : ya)) * MPH);
};
/* How much the steady wind grows with height between the valley and cloud base, m/s per m (0 without a profile or a cloud base). */
wind.shear = () => {
  const w = E.world,
    prof = w && w.wind,
    L = windRow();
  if (!prof || !w.cloudBase || !L.mph) return 0;
  const ya = launchAlt(),
    f = clamp(((ya === null ? prof.alt0 : ya) - prof.alt0) / (prof.alt1 - prof.alt0), 0, 1),
    ref = lerp(prof.mph0, prof.mph1, f),
    speed = mph => windEase(((L.mph * mph) / ref) * MPH);
  return (Math.max(0, speed(prof.mph1) - speed(prof.mph0)) / (SW.CLOUD.base - prof.alt0)) * SW.day.now.wind; // (the wind's own heights stay: they don't climb with the clouds of a Full day)
};
function windAt(y, out, steady, ahead = 0) {
  out = out || {};
  const prof = E.world && E.world.wind,
    st = E.world && E.world.start,
    L = windRow();
  const h = st && (st.dx || st.dz) ? _wh.set(st.dx, 0, st.dz).normalize() : S.heading; // the wind is set relative to the world's start heading (not the pilot's: the dev final turned the wind with it)
  let sp = 0,
    from = 0;
  if (L.mph > 0) {
    if (prof) {
      const f = v => clamp((v - prof.alt0) / (prof.alt1 - prof.alt0), 0, 1),
        ya = launchAlt();
      sp = wind.picked(y);
      if (SW.day.on)
        sp = SW.dayWind.speedAt(sp, wind.picked(ya), wind.picked(prof.alt0), 1 - clamp((y - prof.alt0) / (ya - prof.alt0), 0, 1));
      from = lerp(prof.from0, prof.from1, f(y));
      // a cross day to the side the launch wind usually leans away from swings past straight-in first (else it would just straighten launch)
      const b = lerp(prof.from0, prof.from1, f(ya === null ? prof.alt0 : ya));
      wind.dayOff = wind.dayCross * b < 0 ? wind.dayCross - b : wind.dayCross;
      // a Full day: the wind swings round to a cross or a tail wind at launch for a while (src/sim/day-weather.js)
      const { veer, aim, all } = SW.day.now;
      if (veer) wind.dayOff += veer * (aim - b - wind.dayOff);
      if (veer && all) from = lerp(from, b, veer); // a north or south day: from there at every height, down to the landing field
    } else {
      sp = windEase(L.mph * MPH);
      wind.dayOff = wind.dayCross;
    }
    const aloft = prof && E.world.cloudBase ? y - SW.CLOUD.base - ALOFT.from : 0;
    if (aloft > 0) sp += wind.shear() * Math.min(aloft, ALOFT.most);
    from += wind.dayOff;
    if (!steady) {
      // the wind ebbs and flows: ~40 s swells, ~24 s and ~9 s gusts, a slow swing in direction; higher air lags a little
      const p = wind.t + ahead - y * 0.03,
        swell = SW.dayWind.swell() * wind.gustK(); // (1, but for the calm hours of a Full day and a steady wind)
      sp *= Math.max(
        0.15,
        1 + swell * L.cyc * (0.55 * Math.sin(p * 0.153 + 1.1) + 0.3 * Math.sin(p * 0.265 + 2.4) + 0.15 * Math.sin(p * 0.68 + 0.3))
      );
      from += swell * L.dir * (0.6 * Math.sin(p * 0.201 + 0.7) + 0.4 * Math.sin(p * 0.47 + 2));
    }
  }
  const a = from * DEG,
    dx = Math.cos(a) * h.x - Math.sin(a) * h.z,
    dz = Math.cos(a) * h.z + Math.sin(a) * h.x; // unit vector the wind comes from
  out.x = -dx * sp;
  out.z = -dz * sp;
  out.speed = sp;
  out.from = from;
  return out;
}
wind.at = windAt;
wind.mean = (y, out) => windAt(y, out, true);
wind.meanAt = (P, out) => {
  out = windAt(P.y, out, true);
  if (E.world && E.world.localWind) E.world.localWind(P, out, true);
  return out;
};
// The wind at a place P: what windAt says for its height, and near a slope the night wind of a Full day's morning on top.
function windHere(P, out, steady) {
  out = windAt(P.y, out, steady);
  if (E.world && E.world.localWind) E.world.localWind(P, out, steady);
  return SW.day.now.night ? SW.dayWind.addNight(out, P.x, P.y, P.z, wind.t) : out;
}
/* The wind a glider would feel at a point near the ground (a windsock): the gusty wind at that height plus the same
     horizontal turbulence the flight model adds there (the world's rotor included), without the pilot-only parts (lift, time since launch). */
const _gp = new V3();
// Everyday chop is 30% of full strength; the rest only arrives as rare, slow-building gust fronts (0..1), and only in High wind and up.
function gustFront() {
  const g = 0.5 * Math.sin(wind.t * 0.043 + 1.3) + 0.3 * Math.sin(wind.t * 0.071 + 4.1) + 0.2 * Math.sin(wind.t * 0.117 + 2.2);
  return wind.level >= 3 ? wind.gustK() * U.smooth(0.55, 0.93, g) : 0;
}
wind.ground = (x, y, z, out) => {
  out = windHere(_gp.set(x, y, z), out);
  const L = windRow();
  if (!L.turb) return out;
  const t = wind.t + x * 0.011 + z * 0.007,
    burst = gustFront(),
    tw = E.world && E.world.turbAt ? E.world.turbAt(_gp.set(x, y, z)) : 0;
  const I = (wind.gustK() + tw) * L.turb * (0.3 + 0.7 * burst) * (0.7 + (0.3 * out.speed) / Math.max(L.mph * MPH, 1)) * SW.day.now.gusts;
  out.x += I * 1.2 * tn(4, t);
  out.z += I * 1.2 * tn(5, t);
  out.speed = Math.hypot(out.x, out.z);
  return out;
};
const updateWind = () => windHere(S.pos, wind);
// Turbulence: smooth random channels (vertical gust, roll, pitch, two horizontal). Felt as bumps in the vario, a wobbling wing and a drifting ground track.
const tn = (k, t) =>
  (0.55 * Math.sin(t * 1.3 + k * 7.1) +
    0.4 * Math.sin(t * 2.7 + k * 3.3 + 1) +
    0.3 * Math.sin(t * 5.1 + k * 1.9 + 2) +
    0.2 * Math.sin(t * 9.7 + k * 5.5)) /
  0.54;
// High wind and up: gusts, chop and crosses reach the wing x GL.hiWindK (the Falcon rides it ~40% calmer).
const hiWindK = () => (wind.level >= 3 && GL.hiWindK ? GL.hiWindK : 1);
const turb = { w: 0, roll: 0, pitch: 0, x: 0, z: 0, I: 0 };
function turbulence() {
  const L = windRow(),
    t = wind.t + S.pos.x * 0.011 + S.pos.z * 0.007;
  const burst = gustFront();
  turb.burst = burst;
  if (SW.ridgeLift) SW.ridgeLift.rot = 0; // (turbAt sets it again where there is rotor)
  const tw = E.world && E.world.turbAt ? E.world.turbAt(S.pos) : 0; // a world can make some air rougher (Lookout: the rotor behind the brow)
  turb.I =
    (wind.gustK() + tw) *
    L.turb *
    (0.3 + 0.7 * burst) *
    (0.5 + 0.5 * U.smooth(300, 25, S.agl)) *
    (1 + 0.3 * Math.min(Math.abs(S.lift), 2.5)) *
    clamp((S.airT - 3) / 4, 0, 1) *
    (0.7 + (0.3 * wind.speed) / Math.max(L.mph * MPH, 1)); // low and in strong lift or sink is rougher; calm at takeoff
  turb.I *= hiWindK() * SW.day.now.gusts; // (gusts: 1, but for the smooth hours of a Full day)
  if (SW.day.on) turb.I += SW.dayLift.edgeRough(S.thermEdge || 0) * clamp((S.airT - 3) / 4, 0, 1) * hiWindK(); // the rough edges of the morning's thermals, on every wind pick
  if (E.cloudTurb) turb.I += E.cloudTurb(S.pos) * clamp((S.airT - 3) / 4, 0, 1); // in cloud, or a very strong core punching into it (engine-world.js), whatever the wind
  turb.I = SW.monkey.rough(turb.I); // (feet on the bar, every bump counts)
  turb.w = turb.I * 0.75 * tn(1, t);
  turb.roll = turb.I * 0.4 * tn(2, t);
  turb.pitch = turb.I * 0.16 * tn(3, t);
  turb.x = turb.I * 1.2 * tn(4, t);
  turb.z = turb.I * 1.2 * tn(5, t);
  /* Rotor hits: in the lee rotor, at the foot of a steep face and in the shadow over a plateau the air does not just chop, it
       hits: every ~0.85 s a chance of a short (~0.4 s) blow, mostly a sudden drop, with a kick in bank and pitch. More and harder hits the
       stronger the rotor (ridge-lift.js: it grows faster than the wind). */
  const rot = ((SW.ridgeLift && SW.ridgeLift.rot) || 0) * clamp((S.airT - 3) / 4, 0, 1) * hiWindK();
  turb.rot = rot;
  if (rot > 0.02) {
    const D = 0.85,
      n = Math.floor(t / D),
      u = t / D - n,
      a = rotHash(n),
      b = rotHash(n + 17.3),
      c = rotHash(n + 41.9);
    if (a < 0.3 + 0.5 * Math.min(1, rot) && u < 0.45) {
      const A = rot * (0.55 + 0.45 * b) * Math.pow(Math.sin((Math.PI * u) / 0.45), 2);
      turb.w += A * (c < 0.7 ? -2.4 : 1.4);
      turb.roll += A * (rotHash(n + 5.1) < 0.5 ? -0.9 : 0.9);
      turb.pitch += A * 0.5 * (c < 0.7 ? -1 : 1);
    }
  }
}
/* Falling out of a thermal. Circling, the circle slides off the core and the thermal's lift under the glider drops away fast:
   a short burst of bumps (height, bank and pitch, mostly down), then a brief nose drop that recovers by itself. Pushing out holds it off.
   It never stalls or spins the wing on its own, and it fades out near the ground, so it is not felt just off launch or on final.
   Detection, once a step (thermalFallout, from step() in src/sim/flight.js):
   - circling: the average turn rate (FO.turn, over ~3 s) is at least FALLOUT.circle;
   - in a thermal: the slow average of the thermal lift under the glider (FO.slow, ~5 s) is at least FALLOUT.inLift;
   - fell out: the fast average (FO.fast, ~0.6 s) has dropped below the slow one by FALLOUT.dropK of it (and at least FALLOUT.dropMin)
     and is under FALLOUT.outLift. (The thermals' edges are soft: the lift dies over 40-60 m, a few seconds of flying.)
   Only thermal lift counts (S.thermLift: ridge lift and the small false-thermal pockets are left out), so a ridge ending does not set it
   off. Not while the thermal holds the circle (src/sim/coring.js), upright, in a wingover, stalled, spinning, or in the first
   FALLOUT.afterLaunch seconds; FALLOUT.cooldown seconds between two.
   Strength A (0..1) grows with how strong the thermal was (FO.slow; FALLOUT.liftFull for full), times the height factor near the ground.
   The other pilots use the same numbers at their "falling out" step (src/modes/rivals.js fallOut).
   Only with SW.FEAT.thermalFallout on (DEV for now, src/util/util.js).
   Make it rougher or gentler with bumpW / bumpRoll / bumpPitch / dive; more or less often with dropK, dropMin and outLift. */
const FALLOUT = {
  circle: 0.12, // rad/s: average turn rate that counts as circling (a 60 m circle at trim turns ~0.2 rad/s)
  inLift: 0.8, // m/s: thermal lift (slow average) that counts as being in the thermal
  dropK: 0.4, // the fast average must fall below the slow one by this share of it...
  dropMin: 0.5, // ...and by at least this (m/s)
  outLift: 0.5, // m/s: ...and the fast average must be below this
  liftFull: 3.5, // m/s: a thermal this strong (slow average) gives a full-strength fall-out
  minA: 0.25, // the weakest fall-out still felt
  T: 1.6, // s: how long the rough patch lasts
  diveAt: 0.35, // s into it the nose drops...
  diveT: 0.55, // s: ...for this long
  bumpW: 1.4, // m/s: vertical bumps at full strength (biased down)
  bumpRoll: 0.45, // rad/s: roll kicks at full strength
  bumpPitch: 0.2, // rad/s: pitch bumps at full strength
  dive: 1.0, // rad/s: nose-down pitch rate of the dive at full strength
  cooldown: 8, // s between two
  afterLaunch: 10, // s after take-off before it can happen
  lowNone: 40, // m above the ground: none below this...
  lowFull: 150, // ...full from this height up
  rivalM: 6, // the other pilots: metres lost at full strength (the dive and the bumps)
  quickCost: 0.02 // a quickly simulated day (rivals.js quickDayAt): goal chance x (1 - this), goal time x (1 + 1.5 x this)
};
const FO = {};
const resetFallout = () => Object.assign(FO, { fast: 0, slow: 0, turn: 0, turnS: 0, hd: null, cd: 0, t: -1, A: 0 }); // a new flight (resetPilot)
resetFallout();
// Strength of a fall-out from the thermal's climb (m/s) and the height above the ground (m): 0 (none) or minA..1.
const falloutStrength = (lift, agl) => clamp(lift / FALLOUT.liftFull, FALLOUT.minA, 1) * U.smooth(FALLOUT.lowNone, FALLOUT.lowFull, agl);
function thermalFallout(dt, woOn) {
  if (dt <= 0 || !SW.FEAT.thermalFallout) return; // (held back from production: SW.FEAT.thermalFallout, src/util/util.js)
  // the averages
  const hd = Math.atan2(S.vdir.x, S.vdir.z);
  if (FO.hd != null) {
    let d = hd - FO.hd;
    d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
    FO.turnS += (d / dt - FO.turnS) * Math.min(1, dt / 3); // signed, so the wobble of a wing in the bumps averages out
    FO.turn = Math.abs(FO.turnS);
  }
  FO.hd = hd;
  const L = S.thermLift || 0;
  FO.fast += (L - FO.fast) * Math.min(1, dt / 0.6);
  FO.slow += (L - FO.slow) * Math.min(1, dt / 5);
  FO.cd -= dt;
  // start one
  if (
    FO.t < 0 &&
    FO.cd <= 0 &&
    FO.turn >= FALLOUT.circle &&
    FO.slow >= FALLOUT.inLift &&
    FO.slow - FO.fast >= Math.max(FALLOUT.dropMin, FALLOUT.dropK * FO.slow) &&
    FO.fast < FALLOUT.outLift &&
    S.airT > FALLOUT.afterLaunch &&
    SW.coring.held() < 0.5 &&
    !S.upright &&
    !woOn &&
    !S.stalled &&
    !S.spin
  ) {
    const A = falloutStrength(FO.slow, S.agl);
    if (A > 0.05) {
      FO.t = 0;
      FO.A = A;
      FO.cd = FALLOUT.cooldown;
      FO.slow = FO.fast; // (out of the thermal now: start the next one fresh)
    }
  }
  // the rough patch (added to the turbulence for this step)
  if (FO.t < 0) return;
  if (woOn || S.stalled || S.spin || S.upright || FO.t > FALLOUT.T) {
    FO.t = -1;
    return;
  }
  const u = FO.t / FALLOUT.T,
    env = Math.pow(Math.sin(Math.PI * u), 2) * U.smooth(FALLOUT.lowNone, FALLOUT.lowFull, S.agl),
    q = wind.t * 3.1,
    A = FO.A * env;
  turb.w += A * FALLOUT.bumpW * (0.6 * tn(6, q) - 0.55);
  turb.roll += A * FALLOUT.bumpRoll * tn(7, q);
  turb.pitch += A * FALLOUT.bumpPitch * tn(8, q);
  const dv = (FO.t - FALLOUT.diveAt) / FALLOUT.diveT;
  if (dv > 0 && dv < 1)
    turb.pitch -= FO.A * FALLOUT.dive * Math.pow(Math.sin(Math.PI * dv), 2) * U.smooth(FALLOUT.lowNone, FALLOUT.lowFull, S.agl);
  FO.t += dt;
}
const rotHash = n => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const WIND_SUB = lvl => {
  const m = Math.round(windEase(lvl.mph * MPH) / MPH);
  return lvl.mph ? `${imperial ? m + ' mph' : Math.round(m * 1.609) + ' km/h'} at launch` : 'calm air';
};
