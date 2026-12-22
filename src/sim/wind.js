/* Wind levels (WLEVELS), wind profile windAt/wind.mean (SW.wind), turbulence channels.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, world/engine-world.js, util/util.js, world/ridge-lift.js, ui/settings.js.
   Used by: 14 other files (most of the game).
*/
'use strict';
/* ---------- Wind ----------
     Menu picks a level: None / Weak / Medium / High / Very strong = 0 / 5 / 10 / 15 / 27 mph at launch altitude (eased by windEase: about 0 / 5 / 8 / 11 mph). The world's wind profile gives the SHAPE (weaker low,
     stronger high, veering with height); the level scales it so the wind at launch altitude is exactly the chosen speed.
     wind.at(y) = the wind at altitude y (m above sea level), gusts and lulls included: {x, z, speed, from}. x/z = the way the air is moving (m/s);
     from = degrees clockwise from the launch heading that the wind blows FROM (0 = dead headwind, 90 = from the right).
     wind.mean(y) = the same without the cycles (the steady wind thermals drift with). wind.t = wind clock in seconds.
     A world supplies  world.wind = { alt0, alt1, mph0, mph1, from0, from1, compass }; no profile = steady wind at the chosen speed at every height. */
const MPH = 0.44704;
// turb ("too much turbulence at high winds, 70% less; in general too high"): was 0.35 / 0.7 / 1.0, now 0.15 / 0.25 / 0.3
// (-57% / -64% / -70%). Cloud turbulence (E.cloudTurb) is separate and unchanged.
const WLEVELS = [
  { key: '0', name: 'None', mph: 0, cyc: 0, dir: 0, turb: 0 },
  { key: '1', name: 'Weak', mph: 5, cyc: 0.55, dir: 14, turb: 0.15 },
  { key: '2', name: 'Medium', mph: 10, cyc: 0.45, dir: 11, turb: 0.25 },
  { key: '3', name: 'High', mph: 15, cyc: 0.4, dir: 8, turb: 0.3 },
  // Very strong ("one more wind setting for 18 mph at launch"): 27 mph before windEase = 18 mph at launch after it.
  { key: '4', name: 'Very strong', mph: 27, cyc: 0.38, dir: 7, turb: 0.36 }
];
/* Wind 25% lighter, on a log scale so it bites harder the stronger the wind: 15 mph -> 11.3 (-25%), 25 mph -> 16.9
     (-32%), 10 mph -> 8.0 (-20%), 5 mph -> 4.7 (-7%); under ~3.5 mph unchanged. Applied to the whole profile in windAt (so ridge lift,
     drift and the launch wind all follow). */
const windEase = sp => (sp > 0 ? sp * Math.min(1, 0.75 * Math.pow(sp / (15 * MPH), -0.2)) : sp);
const storedW = store.get('windLevel');
let wlev = storedW !== null && WLEVELS[+storedW] ? +storedW : store.get('wind') === '0' ? 0 : 2;
const wind = (SW.wind = { x: 0, z: 0, speed: 0, from: 0, level: wlev, on: wlev > 0, t: 0 });
/* Cross days ("the possibility of more cross winds on stronger and stronger wind days ... both to the north and south ...
     they shouldn't always be more cross, just have the ability to. Part of each day's randomization"). Each flight rolls the day's overall
     wind direction: most days straight up the ridge as before, some days swung off to one side, more often and further the stronger the
     wind. dayCross (deg, + = from the right) is how far the launch wind sits off the usual side (windAt turns the whole column by dayOff); the launch cycles still come straight up the slope now and then
     (launch.js). Per level None..Very strong: chance of a cross day, and the most it swings. */
const DAYX = { p: [0, 0.2, 0.3, 0.45, 0.55], max: [0, 15, 22, 32, 40] };
wind.dayCross = 0;
wind.dayOff = 0; // dayOff: what windAt actually adds (see there)
wind.rollDay = (lv, straight) => {
  const r = Math.random;
  wind.dayCross = straight || !DAYX.p[lv] || r() >= DAYX.p[lv] ? 0 : (r() < 0.5 ? -1 : 1) * DAYX.max[lv] * (0.45 + 0.55 * r());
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
const _wh = new V3();
function windAt(y, out, steady) {
  out = out || {};
  const prof = E.world && E.world.wind,
    st = E.world && E.world.start,
    L = WLEVELS[wind.level];
  const h = st && (st.dx || st.dz) ? _wh.set(st.dx, 0, st.dz).normalize() : S.heading; // the wind is set relative to the world's start heading (not the pilot's: the dev final turned the wind with it)
  let sp = 0,
    from = 0;
  if (L.mph > 0) {
    if (prof) {
      const f = v => clamp((v - prof.alt0) / (prof.alt1 - prof.alt0), 0, 1),
        ya = launchAlt(),
        ref = lerp(prof.mph0, prof.mph1, f(ya === null ? prof.alt0 : ya));
      sp = ((L.mph * lerp(prof.mph0, prof.mph1, f(y))) / ref) * MPH;
      from = lerp(prof.from0, prof.from1, f(y));
      // a cross day to the side the launch wind usually leans away from swings past straight-in first (else it would just straighten launch)
      const b = lerp(prof.from0, prof.from1, f(ya === null ? prof.alt0 : ya));
      wind.dayOff = wind.dayCross * b < 0 ? wind.dayCross - b : wind.dayCross;
    } else {
      sp = L.mph * MPH;
      wind.dayOff = wind.dayCross;
    }
    sp = windEase(sp);
    from += wind.dayOff;
    if (!steady) {
      // the wind ebbs and flows: ~40 s swells, ~24 s and ~9 s gusts, a slow swing in direction; higher air lags a little
      const p = wind.t - y * 0.03;
      sp *= Math.max(
        0.15,
        1 + L.cyc * (0.55 * Math.sin(p * 0.153 + 1.1) + 0.3 * Math.sin(p * 0.265 + 2.4) + 0.15 * Math.sin(p * 0.68 + 0.3))
      );
      from += L.dir * (0.6 * Math.sin(p * 0.201 + 0.7) + 0.4 * Math.sin(p * 0.47 + 2));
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
/* The wind a glider would feel at a point near the ground (a windsock): the gusty wind at that height plus the same
     horizontal turbulence the flight model adds there (the world's rotor included), without the pilot-only parts (lift, time since launch). */
const _gp = new V3();
wind.ground = (x, y, z, out) => {
  out = windAt(y, out);
  const L = WLEVELS[wind.level];
  if (!L.turb) return out;
  const t = wind.t + x * 0.011 + z * 0.007,
    g = 0.5 * Math.sin(wind.t * 0.043 + 1.3) + 0.3 * Math.sin(wind.t * 0.071 + 4.1) + 0.2 * Math.sin(wind.t * 0.117 + 2.2);
  const burst = wind.level >= 3 ? U.smooth(0.55, 0.93, g) : 0,
    tw = E.world && E.world.turbAt ? E.world.turbAt(_gp.set(x, y, z)) : 0;
  const I = (1 + tw) * L.turb * (0.3 + 0.7 * burst) * (0.7 + (0.3 * out.speed) / Math.max(L.mph * MPH, 1));
  out.x += I * 1.2 * tn(4, t);
  out.z += I * 1.2 * tn(5, t);
  out.speed = Math.hypot(out.x, out.z);
  return out;
};
const updateWind = () => windAt(S.pos.y, wind);
// Turbulence: smooth random channels (vertical gust, roll, pitch, two horizontal). Felt as bumps in the vario, a wobbling wing and a drifting ground track.
const tn = (k, t) =>
  (0.55 * Math.sin(t * 1.3 + k * 7.1) +
    0.4 * Math.sin(t * 2.7 + k * 3.3 + 1) +
    0.3 * Math.sin(t * 5.1 + k * 1.9 + 2) +
    0.2 * Math.sin(t * 9.7 + k * 5.5)) /
  0.54;
const turb = { w: 0, roll: 0, pitch: 0, x: 0, z: 0, I: 0 };
function turbulence() {
  const L = WLEVELS[wind.level],
    t = wind.t + S.pos.x * 0.011 + S.pos.z * 0.007;
  // everyday chop is 30% of the old strength; the full old strength only arrives as rare, slow-building gust fronts, and only in High wind
  const g = 0.5 * Math.sin(wind.t * 0.043 + 1.3) + 0.3 * Math.sin(wind.t * 0.071 + 4.1) + 0.2 * Math.sin(wind.t * 0.117 + 2.2),
    burst = wind.level >= 3 ? U.smooth(0.55, 0.93, g) : 0;
  turb.burst = burst;
  if (SW.ridgeLift) SW.ridgeLift.rot = 0; // (turbAt sets it again where there is rotor)
  const tw = E.world && E.world.turbAt ? E.world.turbAt(S.pos) : 0; // a world can make some air rougher (Lookout: the rotor behind the brow)
  turb.I =
    (1 + tw) *
    L.turb *
    (0.3 + 0.7 * burst) *
    (0.5 + 0.5 * U.smooth(300, 25, S.agl)) *
    (1 + 0.3 * Math.min(Math.abs(S.lift), 2.5)) *
    clamp((S.airT - 3) / 4, 0, 1) *
    (0.7 + (0.3 * wind.speed) / Math.max(L.mph * MPH, 1)); // low and in strong lift or sink is rougher; calm at takeoff
  if (wind.level >= 3 && GL.hiWindK) turb.I *= GL.hiWindK; // the Falcon rides the strongest wind ~40% calmer
  if (E.cloudTurb) turb.I += E.cloudTurb(S.pos) * clamp((S.airT - 3) / 4, 0, 1); // in cloud, or a very strong core punching into it (engine-world.js), whatever the wind
  turb.w = turb.I * 0.75 * tn(1, t);
  turb.roll = turb.I * 0.4 * tn(2, t);
  turb.pitch = turb.I * 0.16 * tn(3, t);
  turb.x = turb.I * 1.2 * tn(4, t);
  turb.z = turb.I * 1.2 * tn(5, t);
  /* Rotor hits (Build 427): in the lee rotor, at the foot of a steep face and in the shadow over a plateau the air does not just chop, it
       hits: every ~0.85 s a chance of a short (~0.4 s) blow, mostly a sudden drop, with a kick in bank and pitch. More and harder hits the
       stronger the rotor (ridge-lift.js: it grows faster than the wind). */
  const rot = ((SW.ridgeLift && SW.ridgeLift.rot) || 0) * clamp((S.airT - 3) / 4, 0, 1) * (wind.level >= 3 && GL.hiWindK ? GL.hiWindK : 1);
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
const rotHash = n => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const WIND_SUB = lvl => {
  const m = Math.round(windEase(lvl.mph * MPH) / MPH);
  return lvl.mph ? `${imperial ? m + ' mph' : Math.round(m * 1.609) + ' km/h'} at launch` : 'calm air';
};
