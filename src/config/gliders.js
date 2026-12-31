/* GLIDERS table, polar fit, derived speeds, applyGlider(), glider spec text.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, render/glider-model.js, sim/flight-state.js, util/util.js, ui/settings.js.
   Used by: 18 other files (most of the game).
*/
'use strict';
/* ---------- Gliders ----------
     The Wills Wing gliders are built from the manufacturer's published
     specs: area, span, aspect ratio, weight, Vne, Va and Vms (min-sink speed) come from the spec pages, and the sink-rate curve is a fit
     through Wills Wing's two published polar points (V1/V2 in fpm @ mph, the "Falcon" row for the Falcon 4 and the "Sport 2" row for the
     Sport 3, which has no polar row of its own yet).  sink(v) = pa/v + pb*v^3   (induced + parasite).  Drag is taken straight from that curve,
     so steady glide angle at any speed is exactly sink/speed.  The bar commands airspeed (push out = slow, pull in = fast) and the nose
     follows: faster than commanded = zoom climb, slower = dive. */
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
     vne, va, vms     never-exceed, manoeuvring and min-sink speeds. va sets where hard bank and wingovers open up; vne is
                      also the top speed (vMax). From the owner's manuals: docs/PHYSICS.md section 3.
     polar            two measured points [v1, sink1, v2, sink2]; fitPolar() turns them into pa, pb. This IS the glide performance:
                      move a point and the glide ratio at every speed moves with it.
   Speeds the pilot feels (m/s):
     vStall 7-8      stall speed. vSlow (in use 8.3-9.4) is the slowest the bar holds pushed out; keep it above vStall.
     vRecover 9-10   speed needed to fly out of a full stall.
     trimK 1.08      hands-off trim = best-glide speed x trimK + 7 mph. Higher = faster hands-off.
     vMax             top speed: no dive goes past it (updateSpeed in src/sim/flight.js). It is the glider's own vne.
   Roll and turn:
     bankMax 74-78 deg      most bank in a normal turn. hardBank 115-135 deg: full roll at speed (the same as bankMax for no hard bank).
     rollGain 3.0-3.8       how fast the bank chases the target (per second). rollMax 1.9-2.2 rad/s: the fastest it ever rolls.
     rollTrim 0.35-0.6      share of that roll rate left at trim speed: higher = less lag. rollSlowV 0.88-0.93, rollFullV 1.3-1.4: times trim
                      speed, below which there is next to no roll and above which there is all of it (rollAuthority in src/sim/flight.js).
     vgTwitch 0-1           how twitchy the roll gets at full VG in a dive (src/sim/vg-twitch.js). Sport 3 0.3, T3 0.7, Gecko and Litespeed RX 1; none when not given.
     turn 2.5-2.8           how quickly the heading follows the bank (1 = a textbook coordinated turn).
   Pitch (the bar asks for a speed; the nose finds the angle that gives it):
     kV 3.0, kVd 4.6        degrees of nose change per m/s too fast (kV) or too slow (kVd). Higher = twitchier speed hold.
     pullE 1.3-1.35, pullK 1.8-2   the light pull-in (pullSpeed in src/sim/flight.js). pullE: higher = less speed for the first part of the bar's
                      travel. pullK: degrees of nose for each m/s asked for; lower = a flatter nose and a slower gain of speed.
     pGain 2.7-3.0          how fast the nose chases its target. pRate 1.25-1.45 rad/s: the fastest the nose moves.
     maxUp 50-55 deg       steepest climb the bar can ask for.
     maxDn 30 deg           steepest dive: the nose-down limit in all three owner's manuals (limitDive in src/sim/flight.js).
     dive 40-46             extra dive, in degrees, at a full pull-in, up to maxDn: higher reaches the limit with less bar.
   Stalls and tricks:
     stallSink 2.0-2.2      extra sink while stalled, m/s.
     noSpin           no flat spin, and a stalled wing levels faster.   stallTime: s a full stall lasts at least (2.4 when not given; src/sim/flight.js).
     loopV            a loop needs a dive to vFast (va + 8 mph) x loopV (loopEntry, src/sim/flight.js). loopRate rad/s: pitch rate in a loop. loopSkew: how lopsided the loop is.
                      canLoop / canRoll turn loops and barrel rolls on. All five on the RX and the T3 only.
     woEasy                 wingovers start with less speed, bank and push (src/sim/wingover.js).
     woBankMax              bank limit in a wingover. The Sport 3 and RX reach it with full roll and push after a fast dive.
     ldK 0.75-1.1           how deep the dive off the ramp is.
     strength 46-90         structural integrity with a new sail and stock wires, of 100: lower breaks sooner in steep wingovers (src/sim/breakup.js).
   A glider for lessons (the Alpha):
     tame             no wingover, no slipping turn, no full stall outside a flare, and bankMax and maxUp hold whatever happens (src/sim/flight.js).
     uprightSink      m/s of extra sink with the pilot upright, when it isn't UPRIGHT_SINK (src/sim/launch.js).
     sites            the only sites that offer it (src/ui/menus.js).   wheels: big wheels on the base tube (src/render/lesson-gear.js).
   VG gliders (vg, vgDefault, vgTrim, vgFull): src/sim/vg.js blends these numbers between loose and full VG. vgFull.vMax: a top speed of its own
     with the VG full (the Gecko).
   Classes and frame:
     open             an open class glider: it flies the open class tasks and competitions, the others the sport class (src/ui/menus.js, modes/career.js).
     topless          no kingpost (src/render/glider-model.js, render/ultra/craft-frame.js, the workshop). */
const GLIDERS = {
  // The Falcon's published numbers; the rest of its flight numbers are the Sport 3's (see below the table).
  falcon: {
    key: 'falcon',
    name: 'Falcon 4 170',
    single: true, // one sheet of cloth, no undersail: its crossbar and battens show from below (src/render/airframe.js)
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
    ldK: 0.75,
    strength: 90
  },
  /* The Moyes Malibu 2 166, a single surface beginner's glider. From moyes.com.au's spec page: 15.4 m2, 9.2 m span, AR 5.5, nose angle 120.5
     degrees, 23 kg, Vne 85 kph, Va 55 kph, best glide 9.5:1 at 38 kph, stall 22 kph. It flies as the Falcon (the owner, 2026-12-30): every
     flight number that is not in this entry is copied from the Falcon below the table. Only the card shows Moyes' speeds and glide. */
  malibu: {
    key: 'malibu',
    like: 'falcon', // (what goes by the glider's key treats it as this one)
    name: 'Malibu 2 166',
    single: true,
    wrap: true, // the cloth round its front tube has a color of its own from below (render/airframe.js)
    sub: 'Moyes · 5.5 AR',
    maker: 'Moyes',
    area: 15.4,
    areaFt: 166,
    spanM: 9.2,
    spanFt: 30,
    ar: 5.5,
    kg: 23,
    lb: 51,
    strength: 90
  },
  sport: {
    key: 'sport',
    name: 'Sport 3 155',
    sub: 'Wills Wing · 6.4 AR · VG',
    maker: 'Wills Wing',
    vg: true,
    woEasy: true, // woEasy: wingovers start more easily (src/sim/wingover.js) // VG: src/sim/vg.js (these are the loose numbers)
    woBankMax: 145 * DEG,
    vgTwitch: 0.3,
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
    rollTrim: 0.45,
    rollSlowV: 0.89,
    rollFullV: 1.37,
    pullE: 1.35,
    pullK: 2,
    pRate: 1.45,
    pGain: 2.7,
    kV: 3.0,
    kVd: 4.6,
    dive: 44,
    maxUp: 55 * DEG,
    maxDn: 30 * DEG,
    vSlow: 8.5,
    stallSink: 2.0,
    trimK: 1.08,
    ldK: 1,
    strength: 84
  },
  /* The Moyes Gecko 155, a kingposted intermediate between the Malibu and the Litesport. From moyes.com.au's spec page and the owner's manual
       (version 3, December 2016): 14.4 m2, 9.66 m span, AR 6.5, nose angle 124 degrees, 29.5 kg, Vne 85 kph, Va 74 kph, trim 32 kph, stall 26 kph,
       best glide 13:1 at 40 kph, top speed "90+ kph". On paper it is the Sport 3's twin, so with the VG loose it IS the Sport 3 here: every flight
       number that is not in this entry is copied from the Sport 3 below the table. What is its own: the VG does more (the makers and every review
       single out the change from loose to full), so full VG trims 5 mph faster than the Sport 3's (35 mph), tops out 5 mph faster (vgFull.vMax; the
       published gap is 3 mph), glides a little better at speed and is a little stiffer in roll; and wingovers stop 5 degrees of bank earlier.
       docs/GECKO.md has the sources and what is the owner's wish and not a published number. */
  gecko: {
    key: 'gecko',
    like: 'sport', // (what goes by the glider's key treats it as this one: the extra sink and pull in a wingover)
    name: 'Gecko 155',
    sub: 'Moyes · 6.5 AR · VG',
    maker: 'Moyes',
    vg: true,
    woEasy: true,
    woBankMax: 140 * DEG,
    strength: 46, // (how much aerobatics it takes, of 100: the least of them; a field of its own, so that the Sport 3's is not copied)
    vgTwitch: 1, // (how twitchy the roll gets with the VG full in a dive, 0 to 1: its own for the same reason)
    area: 14.4,
    areaFt: 155,
    spanM: 9.66,
    spanFt: 31.7,
    ar: 6.5,
    kg: 29.5,
    lb: 65,
    vne: 85 * KPH,
    va: 74 * KPH,
    vms: 32 * KPH,
    vgTrim: [20 * MPHs, 35 * MPHs],
    vgFull: {
      polar: [27 * MPHs, 174 * FPMs, 45 * MPHs, 367 * FPMs],
      vMax: 85 * KPH + 5 * MPHs,
      dStall: 0.45,
      dRecover: 0.45,
      roll: 0.46,
      rollMax: 0.55,
      turn: 0.7,
      bank: 0.92,
      pGain: 1.35,
      pRate: 1.15,
      dive: 1.2,
      kV: 1.25
    }
  },
  /* Open class glider: the Moyes Litespeed RX 4, from moyes.com.au's spec page: 13.9 m2, 10.27 m span, AR 7.6, 33-35 kg,
       Vne 100 kph, Va 74 kph, trim 37 kph, stall 29 kph, best glide 15:1 at 48 kph, 10:1 at 77 kph. Those two glide points are the FULL VG
       polar (30 mph 176 fpm, 48 mph 422 fpm: 15:1 and 10:1); loose VG (the polar here) floats a little better slow and sinks much more fast
       (13:1 at 27 mph). VG trims 23 mph loose to 33 mph full (src/sim/vg.js vgTrim/vgFull). It is a kingposted performance wing: heavier and
       slower in roll than the Sport 3, a wider turn, a higher stall, a much better glide at speed. It loops (GL.canLoop): dive past vFast*loopV and push out hard.
       Vne 100 kph (62 mph) is the truck-tested figure in Moyes' specification table; the placard in the same manual says 85 kph (53 mph). */
  rx: {
    key: 'rx',
    name: 'Litespeed RX 4',
    sub: 'Moyes · 7.6 AR · VG · open class',
    maker: 'Moyes',
    open: true,
    topless: true,
    vg: true,
    vgDefault: 0.25,
    canLoop: true,
    woBankMax: 179 * DEG,
    canRoll: true, // loops; barrel rolls (freestyle, src/sim/flight.js S.rollOn)
    vgTwitch: 1,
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
    rollTrim: 0.35,
    rollSlowV: 0.93,
    rollFullV: 1.4,
    pullE: 1.35,
    pullK: 2,
    pRate: 1.35,
    pGain: 2.7,
    kV: 3.0,
    kVd: 4.6,
    dive: 46,
    loopRate: 2.1,
    loopV: 0.84,
    loopSkew: 0.8,
    maxUp: 55 * DEG,
    maxDn: 30 * DEG,
    vSlow: 9.4,
    stallSink: 2.2,
    trimK: 1.08,
    ldK: 1.06,
    strength: 77
  }, // ldK: launch dive depth (src/sim/flight.js)
  /* Open class glider: the Wills Wing T3 144, the topless competition wing that flies against the Litespeed RX. From Wills Wing's spec page: 13.4 m2,
       10.0 m span, AR 7.6, nose angle 127 to 132 degrees, 92% double surface, 32.2 kg, Vne 85 kph, Va 74 kph, Vms 34 kph, Vd 113 kph. Wills Wing
       publishes no polar for it, so it is the RX's with what the maker and the T2C manual say of it: every flight number that is not in this entry is
       copied from the RX below the table. Its own: it flies a little slower before it stalls (Vms 34 kph against 37) and sinks a touch less there
       (the raked tips; "climb is unquestionably improved"), it gives the RX about 2% of glide at speed, and it rolls a little more willingly, above
       all with the VG full (the bearing tips: "handling at full VG comparable to a T2C at VG 50%"), where it also gets less twitchy than the RX.
       It tops out at the RX's 100 kph, so that neither wins a glide on a placard: the placard's 85 kph (the same as on the RX's) is in pub for the
       spec readout. docs/T3.md has the sources and what is a choice. */
  t3: {
    key: 't3',
    name: 'T3 144',
    sub: 'Wills Wing · 7.6 AR · VG · open class',
    maker: 'Wills Wing',
    open: true,
    topless: true,
    vgTwitch: 0.7,
    area: 13.4,
    areaFt: 144,
    spanM: 10.0,
    spanFt: 32.8,
    ar: 7.6,
    kg: 32.2,
    lb: 71,
    vne: 100 * KPH,
    va: 74 * KPH,
    vms: 34 * KPH,
    polar: [25 * MPHs, 169 * FPMs, 45 * MPHs, 488 * FPMs],
    vStall: 7.9,
    vRecover: 9.75,
    vSlow: 9.25,
    vgFull: {
      polar: [30 * MPHs, 175 * FPMs, 48 * MPHs, 430 * FPMs],
      dStall: 0.45,
      dRecover: 0.45,
      roll: 0.7,
      rollMax: 0.72,
      turn: 0.78,
      bank: 0.92,
      pGain: 1.3,
      pRate: 1.15,
      dive: 1.2,
      kV: 1.25
    },
    rollGain: 3.1,
    rollTrim: 0.38
  },
  /* The training glider: the Wills Wing Alpha 235. Published: size, weight, the speed of least sink (17 mph) and Vne (45 mph; the manual says 42 to 44).
     All else is ours (docs/TRAINING-HILLS.md). Its polar is that of a pilot who hangs upright, as everybody does at the hills: 300 ft/min at trim (5 to 1),
     about 5.4 to 1 at best, less than an upright Falcon. From the Lookout ramp it reaches the landing field at trim with about 430 ft to spare. vSlow lies under the stall on purpose: upright the bar reaches only part of the way there, and it can't stall. */
  alpha: {
    key: 'alpha',
    name: 'Alpha 235',
    single: true,
    tame: true,
    noSpin: true,
    wheels: true,
    sites: ['hills'],
    sub: 'Wills Wing · 4.6 AR · first glider',
    maker: 'Wills Wing',
    area: 21.8,
    areaFt: 235,
    spanM: 10.03,
    spanFt: 32.9,
    ar: 4.6,
    kg: 23.6,
    lb: 52,
    vne: 45 * MPHs,
    va: 35 * MPHs,
    vms: 17 * MPHs,
    polar: [17 * MPHs, 300 * FPMs, 34 * MPHs, 850 * FPMs],
    uprightSink: 0,
    vStall: 14 * MPHs,
    vRecover: 18 * MPHs,
    vSlow: 12.4 * MPHs,
    trimK: 0.5,
    turn: 2.3,
    bankMax: 35 * DEG,
    hardBank: 35 * DEG,
    rollGain: 3.0,
    rollMax: 1.5,
    rollTrim: 0.5,
    rollSlowV: 0.84,
    rollFullV: 1.3,
    pullE: 1.3,
    pullK: 1.8,
    pRate: 1.0,
    pGain: 2.4,
    kV: 3.0,
    kVd: 4.6,
    dive: 34,
    maxUp: 10 * DEG,
    maxDn: 30 * DEG,
    stallSink: 1.2,
    mushHi: 1.2,
    warnHi: 1.1,
    ldK: 0.5,
    hiWindK: 0.8
  }
};
// The T3 is the RX in all that its own entry leaves out (pitch, bank, trim, loops and rolls, strength). Before the polars are fitted: its own goes in there.
for (const [k, v] of Object.entries(GLIDERS.rx)) if (!(k in GLIDERS.t3)) GLIDERS.t3[k] = v;
// The speeds and glide that follow from a glider's polar (pa, pb): best-glide speed, best glide ratio, min sink and its speed.
function derivePolar(g) {
  g.vBG = (g.pa / g.pb) ** 0.25;
  g.LD = 1 / (2 * Math.sqrt(g.pa * g.pb));
  g.minSink = 4 * g.pb * (g.pa / (3 * g.pb)) ** 0.75;
  g.vMinSink = (g.pa / (3 * g.pb)) ** 0.25;
}
for (const g of Object.values(GLIDERS))
  if (g.polar) {
    derivePolar(Object.assign(g, fitPolar(...g.polar)));
    // the game trims and dives 5-10 mph faster than the published numbers, which stay as the spec readout
    g.vTrim = g.vBG * g.trimK + 7 * MPHs;
    g.vFast = g.va + 8 * MPHs;
    g.vMax = g.vne;
    g.runSpeed = g.vTrim * 1.12;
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
  derivePolar(g);
}
setMinSink(GLIDERS.sport, 272 * FPMs); // (in the sim the wing flies a little off min-sink speed, so 272 reads ~280 on the vario)
// The Gecko with its VG loose is the Sport 3: all that its own entry leaves out (the polar, stall, roll, pitch and what follows from them).
for (const [k, v] of Object.entries(GLIDERS.sport)) if (!(k in GLIDERS.gecko)) GLIDERS.gecko[k] = v;
// The maker's own speeds of the T3, for the spec readout (it flies to the RX's top speed)
GLIDERS.t3.pub = { vne: 85 * KPH, va: GLIDERS.t3.va, minSink: GLIDERS.t3.minSink, LD: GLIDERS.t3.LD, vBG: GLIDERS.t3.vBG };
/* The Falcon flies almost exactly like the Sport 3 with its VG loose: it takes the Sport's flight numbers and the loose-VG
     trim (20 mph) and near-stall bands from src/sim/vg.js. Its own published specs stay in pub for the spec readout. */
(() => {
  const f = GLIDERS.falcon,
    s = GLIDERS.sport;
  f.pub = { vne: f.vne, va: f.va, minSink: f.minSink, LD: f.LD, vBG: f.vBG };
  const shared =
    'polar pa pb vBG LD minSink vMinSink vStall vRecover turn bankMax rollGain rollMax pRate pGain kV kVd dive maxUp maxDn vSlow ' +
    'stallSink trimK vne va vFast runSpeed';
  for (const k of shared.split(' ')) f[k] = s[k];
  // the Falcon is the gentle one. No aggressive bank (past 62 deg more roll makes a slipping turn, flight.js), no flat
  // spin (any stall recovers as a dive back to trim), and only small wingovers that never pass 115 deg of bank (wingover.js woBankMax).
  Object.assign(f, { noSpin: true, stallTime: 1.2, slipBank: 62 * DEG, hardBank: 90 * DEG, woBankMax: 115 * DEG, woN: 2.5, hiWindK: 0.6 }); // hiWindK: High wind upsets it 40% less
  f.pa = s.pa0;
  setMinSink(f, 281 * FPMs);
  f.pub.minSink = 290 * FPMs; // reads ~290 fpm on the vario (see setMinSink)
  f.vMax = f.pub.vne; // (its own top speed, 77 km/h, not the Sport 3's)
  f.vTrim = 20 * MPHs;
  // It rolls in and out with the least lag, and has the finest light pull-in.
  Object.assign(f, { rollTrim: 0.62, rollSlowV: 0.88, rollFullV: 1.3, pullE: 1.3, pullK: 1.8 });
  f.vSlow = Math.min(s.vSlow, f.vStall * 1.08 + 0.75 * (f.vTrim - f.vStall * 1.08));
  f.uprightSink = 0.28; // m/s at trim, more with speed: hanging upright costs an old single surface glider most when it is pulled in
  f.mushHi = 1.18;
  f.warnHi = 1.12;
})();
// The Malibu flies as the Falcon: all that its own entry leaves out. Its card has Moyes' published speeds and glide.
for (const [k, v] of Object.entries(GLIDERS.falcon)) if (!(k in GLIDERS.malibu)) GLIDERS.malibu[k] = v;
GLIDERS.malibu.pub = { ...GLIDERS.falcon.pub, vne: 85 * KPH, va: 55 * KPH, LD: 9.5, vBG: 38 * KPH };
// The key that the Falcon's and the other gliders' own numbers go by (wingovers, flare, the Falcon's tasks)
const likeOf = key => (GLIDERS[key] && GLIDERS[key].like) || key;
{
  const a = GLIDERS.alpha; // (a slower trim than the rule for the others gives)
  a.vTrim = 17 * MPHs;
  a.runSpeed = a.vTrim * 1.12;
}
// Dev testing glider: with dev mode on, every visit starts on the Litespeed RX (pick another in the menu for that visit)
const devGL = (store.get('devMode') === '1' || /[?&]dev=1\b/.test(location.search)) && GLIDERS.rx ? 'rx' : null;
// No glider picked yet (or one that is gone): start on the Sport 3, and on the Falcon in a first competition (src/ui/menus.js).
const newPilot = !GLIDERS[store.get('glider')];
let GL = GLIDERS[devGL || (newPilot ? 'sport' : store.get('glider'))];
const polarSink = v => GL.pa / v + GL.pb * v * v * v;
// The size of a glider's sail and frame, x what the wing is modelled at: ~10.6 m span and ~20.7 m2
function sizeRig(g, out) {
  const sx = g.spanM / 10.6;
  return out.set(sx, 1, g.area / 20.7 / sx);
}
function applyGlider(key) {
  const glider = GLIDERS[key] || GLIDERS.sport;
  SW.gliderSetup.wear(glider.key); // (what is on it: src/config/glider-setup.js)
  GL = SW.gliderSetup.tuned(SW.career.worn(glider)); // (career mode: as worn as yours is)
  SPAN = GL.spanM / 2;
  sizeRig(GL, rig.scale);
  wearSail(); // (render/glider-model.js)
  TURN = GL.turn;
  V_STALL = GL.vStall;
  V_RECOVER = GL.vRecover;
  RUN_SPEED = GL.runSpeed;
  // The hills keep their own pick, so that a lesson does not change the glider you fly elsewhere
  if (GL.sites || worldKey === 'hills') store.set('gliderHills', GL.key);
  else store.set('glider', GL.key);
  if (SW.baseTube) SW.baseTube.set(GL.key); // each glider's own base tube (src/render/base-tube.js)
  if (SW.airframe) SW.airframe.set(GL.key); // the frame under a single surface wing, or the keel (src/render/airframe.js)
  if (SW.setWing) SW.setWing(GL.key); // its sail, its wires, and a kingpost on all but the RX (src/render/glider-model.js)
  if (SW.wheels) SW.wheels.refit(); // (src/render/lesson-gear.js)
  document.querySelectorAll('[data-glider]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.glider === GL.key)));
  refreshGliderSpec();
}
function refreshGliderSpec() {
  const e = $('gliderSpec');
  if (!e) return;
  const th = $('trickHint');
  const P = GL.pub || GL,
    sp = v => `${spdF(v)} ${spdU()}`,
    a = imperial ? `${GL.areaFt} ft²` : `${GL.area} m²`,
    w = imperial ? `${GL.spanFt} ft` : `${GL.spanM} m`,
    m = imperial ? `${GL.lb} lb` : `${GL.kg} kg`;
  const sink = imperial ? `${Math.round(P.minSink / FPMs)} fpm` : `${P.minSink.toFixed(1)} m/s`;
  e.textContent = `${GL.maker} ${GL.name}: ${a}, ${w} span, aspect ratio ${GL.ar}, ${m}. Vne ${sp(P.vne)}, Va ${sp(P.va)}, min sink at ${sp(GL.vms)} (about ${sink}). Best glide about ${P.LD.toFixed(1)}:1 at ${sp(P.vBG)}.${GL.tame ? '' : ` Structural integrity ${SW.breakup.integrity()} of 100.`} ${GL.tame ? 'Slow and forgiving: it does no wingovers.' : 'Dive for speed: hard bank gives big wingovers.'}`;
  if (th && GL.tame)
    th.textContent = 'Slow and steady: it does no wingovers, and pushed all the way out it mushes down with its wings level. ';
  else if (th)
    th.textContent =
      'On the flex wings: with speed, bank and push out for a wingover; at the bottom of the dive roll the other way and push out to link the next.' +
      (GL.canLoop ? ' Dive hard, then push the bar all the way out to loop.' : '') +
      (GL.canRoll ? ' Dive past Va and hold full roll to barrel roll.' : '') +
      ' ';
}
