/* GLIDERS table, polar fit, derived speeds, applyGlider(), glider spec text.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, render/glider-model.js, sim/flight-state.js, util/util.js, ui/settings.js.
   Used by: 18 other files (most of the game).
*/
'use strict';
/* ---------- Gliders ----------
     'stunt' is the original arcade wing (loops, barrel rolls, fast). The Wills Wing gliders are built from the manufacturer's published
     specs: area, span, aspect ratio, weight, Vne, Va and Vms (min-sink speed) come from the spec pages, and the sink-rate curve is a fit
     through Wills Wing's two published polar points (V1/V2 in fpm @ mph, the "Falcon" row for the Falcon 4 and the "Sport 2" row for the
     Sport 3, which has no polar row of its own yet).  sink(v) = pa/v + pb*v^3   (induced + parasite).  Drag is taken straight from that curve,
     so steady glide angle at any speed is exactly sink/speed.  The bar commands airspeed (push out = slow, pull in = fast) and the nose
     follows: faster than commanded = zoom climb, slower = dive.  Loops are possible but hard (they need near top speed and a firm pull),
     wingovers can go nearly inverted with enough speed, and there are no barrel rolls. */
const MPHs = 0.44704,
  FPMs = 0.00508,
  KPH = 1 / 3.6;
const fitPolar = (v1, s1, v2, s2) => {
  const pb = (s2 * v2 - v1 * s1) / (v2 ** 4 - v1 ** 4);
  return { pa: v1 * (s1 - pb * v1 ** 3), pb };
};
/* ---------- How to tune a glider: the fields of each GLIDERS entry ----------
   Units: speeds in m/s (write mph as N * MPHs, km/h as N * KPH), angles in radians (write N * DEG), sink in m/s (fpm as N * FPMs).
   "In use" is the spread across the Falcon, Sport 3 and RX; staying inside it is known to fly well. After any change run
   node tests/controls.cjs: a failure means the feel changed (docs/PHYSICS.md section 5 says how to accept a change on purpose).

   Real specs (from the maker's spec page; applyGlider() derives trim, best-glide and top speed from them):
     area / areaFt, spanM / spanFt, ar, kg / lb   sail area, span, aspect ratio, weight. Shown on the glider card; area and spanM also size
                      the 3D wing, and spanM sets how fast a wingover can swing round. Weight and aspect ratio feed nothing else.
     vne, va, vms     never-exceed, manoeuvring and min-sink speeds. va sets where hard bank and wingovers open up; top speed is va + 8 mph.
     polar            two measured points [v1, sink1, v2, sink2]; fitPolar() turns them into pa, pb. This IS the glide performance:
                      move a point and the glide ratio at every speed moves with it.
   Speeds the pilot feels (m/s):
     vStall 7-8      stall speed. vSlow (in use 8.3-9.4) is the slowest the bar holds pushed out; keep it above vStall.
     vRecover 9-10   speed needed to fly out of a full stall.
     trimK 1.08      hands-off trim = best-glide speed x trimK + 7 mph. Higher = faster hands-off.
     dragHi 0.22-0.25  extra drag per m/s above the never-exceed speed: how hard the top speed is capped.
   Roll and turn:
     bankMax 74-78 deg      most bank in a normal turn. hardBank 115-135 deg: full roll at speed (leave out for no hard bank).
     rollGain 3.0-3.8       how fast the bank chases the target (per second). rollMax 1.9-2.2 rad/s: the fastest it ever rolls.
     turn 2.5-2.8           how quickly the heading follows the bank (1 = a textbook coordinated turn).
   Pitch (the bar asks for a speed; the nose finds the angle that gives it):
     kV 3.0, kVd 4.6        degrees of nose change per m/s too fast (kV) or too slow (kVd). Higher = twitchier speed hold.
     pGain 2.7-3.0          how fast the nose chases its target. pRate 1.25-1.45 rad/s: the fastest the nose moves.
     maxUp 50-55 deg, maxDn 58-62 deg   steepest climb and dive the bar can ask for.
     dive 40-46             extra dive, in degrees, at a full pull-in.
   Stalls and tricks:
     stallSink 2.0-2.2      extra sink while stalled, m/s.
     loopV 0.92-1.0         a loop needs speed above top speed x loopV. loopRate 1.75-2.1 rad/s: pitch rate in a loop. loopSkew 0.8-1.3: how
                            lopsided the loop is. canLoop / canRoll turn loops and barrel rolls on (RX only).
     woEasy                 wingovers start with less speed, bank and push (src/sim/wingover.js).
     ldK 0.75-1.1           how deep the dive off the ramp is.
   VG gliders (vg, vgDefault, vgTrim, vgFull): src/sim/vg.js blends these numbers between loose and full VG.
   The Stunt Wing (arcade: true) uses its own simpler model; only vStall, vRecover, runSpeed, turn, ldK, arcLD and the VG fields apply. */
// hardBank: the most bank full roll reaches at speed, gentler down the range (RX 135, Sport 3 115, Falcon slips at 62;
// the Stunt Wing keeps its own arcade bank). src/sim/flight.js bankCap.
const GLIDERS = {
  // Stunt wing VG: its stock setup is FULL VG and it launches at full (src/sim/vg.js).
  stunt: {
    key: 'stunt',
    name: 'Stunt Wing',
    sub: 'original · loops and rolls · VG',
    arcade: true,
    vg: true,
    vgDefault: 0.25,
    arcLD: 16,
    arcLDLoose: 14.5,
    span: 5.3,
    vStall: 10,
    vRecover: 17,
    runSpeed: 17,
    turn: 3.0,
    ldK: 1.1
  },
  falcon: {
    key: 'falcon',
    name: 'Falcon 4 170',
    sub: 'Wills Wing · 5.5 AR',
    maker: 'Wills Wing',
    area: 15.8,
    areaFt: 170,
    spanM: 9.3,
    spanFt: 30.6,
    ar: 5.5,
    kg: 22.2,
    lb: 49,
    vne: 77 * KPH,
    va: 68 * KPH,
    vms: 29 * KPH,
    polar: [19 * MPHs, 215 * FPMs, 34 * MPHs, 530 * FPMs],
    vStall: 7.0,
    vRecover: 9.0,
    turn: 2.5,
    bankMax: 74 * DEG,
    rollGain: 3.8,
    rollMax: 1.9,
    pRate: 1.25,
    pGain: 3.0,
    kV: 3.0,
    kVd: 4.6,
    dive: 40,
    dragHi: 0.25,
    loopRate: 1.75,
    loopV: 1.0,
    loopSkew: 1.3,
    maxUp: 50 * DEG,
    maxDn: 58 * DEG,
    vSlow: 8.3,
    stallSink: 2.2,
    trimK: 1.08,
    ldK: 0.75
  },
  sport: {
    key: 'sport',
    name: 'Sport 3 155',
    sub: 'Wills Wing · 6.4 AR · VG',
    maker: 'Wills Wing',
    vg: true,
    woEasy: true, // woEasy: wingovers start more easily (src/sim/wingover.js) // VG: src/sim/vg.js (these are the loose numbers)
    area: 14.4,
    areaFt: 155,
    spanM: 9.6,
    spanFt: 31.5,
    ar: 6.4,
    kg: 26.3,
    lb: 58,
    vne: 85 * KPH,
    va: 74 * KPH,
    vms: 30 * KPH,
    polar: [22 * MPHs, 185 * FPMs, 40 * MPHs, 445 * FPMs],
    vStall: 7.15,
    vRecover: 9.0,
    turn: 2.8,
    bankMax: 78 * DEG,
    hardBank: 115 * DEG,
    rollGain: 3.4,
    rollMax: 2.2,
    pRate: 1.45,
    pGain: 2.7,
    kV: 3.0,
    kVd: 4.6,
    dive: 44,
    dragHi: 0.25,
    loopRate: 2.1,
    loopV: 0.92,
    loopSkew: 0.8,
    maxUp: 55 * DEG,
    maxDn: 62 * DEG,
    vSlow: 8.5,
    stallSink: 2.0,
    trimK: 1.08,
    ldK: 1
  },
  /* Open class glider: the Moyes Litespeed RX 4, from moyes.com.au's spec page: 13.9 m2, 10.27 m span, AR 7.6, 33-35 kg,
       Vne 100 kph, Va 74 kph, trim 37 kph, stall 29 kph, best glide 15:1 at 48 kph, 10:1 at 77 kph. Those two glide points are the FULL VG
       polar (30 mph 176 fpm, 48 mph 422 fpm: 15:1 and 10:1); loose VG (the polar here) floats a little better slow and sinks much more fast
       (13:1 at 27 mph). VG trims 23 mph loose to 33 mph full (src/sim/vg.js vgTrim/vgFull). It is a kingposted performance wing: heavier and
       slower in roll than the Sport 3, a wider turn, a higher stall, a much better glide at speed. It loops (GL.canLoop): dive past vFast*loopV and pull hard. */
  rx: {
    key: 'rx',
    name: 'Litespeed RX 4',
    sub: 'Moyes · 7.6 AR · VG · open class',
    maker: 'Moyes',
    vg: true,
    vgDefault: 0.25,
    canLoop: true,
    canRoll: true, // loops; barrel rolls (freestyle, src/sim/flight.js S.rollOn)
    area: 13.9,
    areaFt: 150,
    spanM: 10.27,
    spanFt: 33.7,
    ar: 7.6,
    kg: 34,
    lb: 75,
    vne: 100 * KPH,
    va: 74 * KPH,
    vms: 37 * KPH,
    polar: [26 * MPHs, 175 * FPMs, 45 * MPHs, 480 * FPMs],
    vStall: 8.05,
    vRecover: 9.9,
    vgTrim: [23 * MPHs, 33 * MPHs],
    vgFull: {
      polar: [30 * MPHs, 176 * FPMs, 48 * MPHs, 422 * FPMs],
      dStall: 0.45,
      dRecover: 0.45,
      roll: 0.6,
      rollMax: 0.65,
      turn: 0.75,
      bank: 0.92,
      pGain: 1.3,
      pRate: 1.15,
      dive: 1.2,
      kV: 1.25
    },
    turn: 2.55,
    bankMax: 76 * DEG,
    hardBank: 135 * DEG,
    rollGain: 3.0,
    rollMax: 1.9,
    pRate: 1.35,
    pGain: 2.7,
    kV: 3.0,
    kVd: 4.6,
    dive: 46,
    dragHi: 0.22,
    loopRate: 2.1,
    loopV: 0.92,
    loopSkew: 0.8,
    maxUp: 55 * DEG,
    maxDn: 62 * DEG,
    vSlow: 9.4,
    stallSink: 2.2,
    trimK: 1.08,
    ldK: 1.06
  } // ldK: launch dive depth (src/sim/flight.js)
};
for (const g of Object.values(GLIDERS))
  if (g.polar) {
    Object.assign(g, fitPolar(...g.polar));
    g.vBG = (g.pa / g.pb) ** 0.25;
    g.LD = 1 / (2 * Math.sqrt(g.pa * g.pb));
    g.vTrim = g.vBG * g.trimK + 7 * MPHs;
    g.vFast = g.va + 8 * MPHs;
    g.vneSim = g.vne + 9 * MPHs;
    g.runSpeed = g.vTrim * 1.12; // the game trims and dives 5-10 mph faster than the published numbers, which stay as the spec readout
    g.minSink = 4 * g.pb * (g.pa / (3 * g.pb)) ** 0.75;
    g.vMinSink = (g.pa / (3 * g.pb)) ** 0.25;
  }
/* Min sink: Sport 3 with the VG loose 280 fpm, Falcon 290 fpm. Only the slow end of the polar rises: the fast point
     (polar[2], polar[3]) is kept and pa (the slow, induced part) grows until the polar's minimum sink is the target. */
function setMinSink(g, target) {
  const v2 = g.polar[2],
    s2 = g.polar[3],
    ms = pa => {
      const pb = (s2 - pa / v2) / (v2 * v2 * v2);
      return 4 * pb * (pa / (3 * pb)) ** 0.75;
    };
  g.pa0 = g.pa; // (the published polar's slow part: wingovers keep its induced drag, flight.js)
  let lo = g.pa,
    hi = s2 * v2 * 0.999;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (ms(m) < target) lo = m;
    else hi = m;
  }
  g.pa = lo;
  g.pb = (s2 - g.pa / v2) / (v2 * v2 * v2);
  g.vBG = (g.pa / g.pb) ** 0.25;
  g.LD = 1 / (2 * Math.sqrt(g.pa * g.pb));
  g.minSink = 4 * g.pb * (g.pa / (3 * g.pb)) ** 0.75;
  g.vMinSink = (g.pa / (3 * g.pb)) ** 0.25;
}
setMinSink(GLIDERS.sport, 272 * FPMs); // the polar minimum sits a bit below the vario reading: in the sim the wing flies a little off min-sink speed, so 272 reads ~280
/* The Falcon flies almost exactly like the Sport 3 with its VG loose: it takes the Sport's flight numbers and the loose-VG
     trim (20 mph) and near-stall bands from src/sim/vg.js. Its own published specs stay in pub for the spec readout. */
(() => {
  const f = GLIDERS.falcon,
    s = GLIDERS.sport;
  f.pub = { vne: f.vne, va: f.va, minSink: f.minSink, LD: f.LD, vBG: f.vBG };
  for (const k of [
    'polar',
    'pa',
    'pb',
    'vBG',
    'LD',
    'minSink',
    'vMinSink',
    'vStall',
    'vRecover',
    'turn',
    'bankMax',
    'rollGain',
    'rollMax',
    'pRate',
    'pGain',
    'kV',
    'kVd',
    'dive',
    'dragHi',
    'loopRate',
    'loopV',
    'loopSkew',
    'maxUp',
    'maxDn',
    'vSlow',
    'stallSink',
    'trimK',
    'vne',
    'va',
    'vFast',
    'vneSim',
    'runSpeed'
  ])
    f[k] = s[k];
  // the Falcon is the gentle one. No aggressive bank (past 62 deg more roll makes a slipping turn, flight.js), no flat
  // spin (any stall recovers as a dive back to trim), and only small wingovers that never pass 115 deg of bank (wingover.js woBankMax).
  Object.assign(f, { noSpin: true, slipBank: 62 * DEG, hardBank: 90 * DEG, woBankMax: 115 * DEG, woN: 2.5, hiWindK: 0.6 }); // hiWindK: High wind upsets it 40% less
  f.pa = s.pa0;
  setMinSink(f, 281 * FPMs);
  f.pub.minSink = 290 * FPMs; // reads ~290 fpm on the vario (see setMinSink)
  f.vTrim = 20 * MPHs;
  f.vSlow = Math.min(s.vSlow, f.vStall * 1.08 + 0.75 * (f.vTrim - f.vStall * 1.08));
  f.mushHi = 1.18;
  f.warnHi = 1.12;
})();
// Dev testing glider: with dev mode on, every visit starts on the Litespeed RX (pick another in the menu for that visit)
const devGL = (store.get('devMode') === '1' || /[?&]dev=1\b/.test(location.search)) && GLIDERS.rx ? 'rx' : null;
let GL = GLIDERS[devGL || (GLIDERS[store.get('glider')] ? store.get('glider') : 'stunt')];
const polarSink = v => GL.pa / v + GL.pb * v * v * v;
function applyGlider(key) {
  GL = GLIDERS[key] || GLIDERS.stunt;
  SPAN = GL.arcade ? 5.3 : GL.spanM / 2;
  const sx = SPAN / 5.3,
    sz = GL.arcade ? 1 : GL.area / 20.7 / sx; // the stock wing is ~10.6 m span and ~20.7 m2
  rig.scale.set(sx, 1, sz);
  TURN = GL.turn;
  V_STALL = GL.vStall;
  V_RECOVER = GL.vRecover;
  RUN_SPEED = GL.runSpeed;
  store.set('glider', GL.key);
  if (SW.setKing) SW.setKing(GL.key); // kingpost on the Falcon and Sport 3 (src/render/glider-model.js)
  document.querySelectorAll('[data-glider]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.glider === GL.key)));
  refreshGliderSpec();
}
function refreshGliderSpec() {
  const e = $('gliderSpec');
  if (!e) return;
  const th = $('trickHint');
  if (GL.arcade) {
    e.textContent = 'Original arcade wing. Fast, forgiving, loops and barrel rolls.';
    if (th)
      th.textContent =
        'Tilt hard back for a loop, hard sideways to roll. Bank and pull back partway for a wingover; reverse at the bottom to link them. ';
    return;
  }
  const P = GL.pub || GL,
    sp = v => `${spdF(v)} ${spdU()}`,
    a = imperial ? `${GL.areaFt} ft²` : `${GL.area} m²`,
    w = imperial ? `${GL.spanFt} ft` : `${GL.spanM} m`,
    m = imperial ? `${GL.lb} lb` : `${GL.kg} kg`;
  const sink = imperial ? `${Math.round(P.minSink / FPMs)} fpm` : `${P.minSink.toFixed(1)} m/s`;
  e.textContent = `${GL.maker} ${GL.name}: ${a}, ${w} span, aspect ratio ${GL.ar}, ${m}. Vne ${sp(P.vne)}, Va ${sp(P.va)}, min sink at ${sp(GL.vms)} (about ${sink}). Best glide about ${P.LD.toFixed(1)}:1 at ${sp(P.vBG)}. Dive for speed: hard bank gives big wingovers.`;
  if (th)
    th.textContent =
      'On the flex wings: with speed, bank and push out for a wingover; at the bottom of the dive roll the other way and push out to link the next.' +
      (GL.canLoop ? ' Dive hard and pull all the way back to loop.' : '') +
      (GL.canRoll ? ' Dive past Va and hold full roll to barrel roll.' : '') +
      ' ';
}
