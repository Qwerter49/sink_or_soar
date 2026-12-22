/* GLIDERS table, polar fit, derived speeds, applyGlider(), glider spec text.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, render/glider-model.js, sim/flight-state.js, ui/settings.js.
   Used by: ui/settings.js, sim/flight.js, sim/tricks.js, sim/scoring.js, ui/menus.js, ui/scoreboard-ui.js, app/main-loop.js.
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
const GLIDERS = {
  stunt: {
    key: 'stunt',
    name: 'Stunt Wing',
    sub: 'original · loops and rolls',
    arcade: true,
    span: 5.3,
    vStall: 10,
    vRecover: 17,
    runSpeed: 17,
    turn: 3.0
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
    trimK: 1.08
  },
  sport: {
    key: 'sport',
    name: 'Sport 3 155',
    sub: 'Wills Wing · 6.4 AR',
    maker: 'Wills Wing',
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
    trimK: 1.08
  }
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
let GL = GLIDERS[GLIDERS[store.get('glider')] ? store.get('glider') : 'stunt'];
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
  document.querySelectorAll('[data-glider]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.glider === GL.key)));
  refreshGliderSpec();
}
function refreshGliderSpec() {
  const e = $('gliderSpec');
  if (!e) return;
  const th = $('trickHint');
  if (GL.arcade) {
    e.textContent = 'Original arcade wing. Fast, forgiving, loops and barrel rolls.';
    if (th) th.textContent = 'Tilt hard back for a loop, hard sideways to roll. ';
    return;
  }
  const sp = v => `${spdF(v)} ${spdU()}`,
    a = imperial ? `${GL.areaFt} ft²` : `${GL.area} m²`,
    w = imperial ? `${GL.spanFt} ft` : `${GL.spanM} m`,
    m = imperial ? `${GL.lb} lb` : `${GL.kg} kg`;
  const sink = imperial ? `${Math.round(GL.minSink / FPMs)} fpm` : `${GL.minSink.toFixed(1)} m/s`;
  e.textContent = `${GL.maker} ${GL.name}: ${a}, ${w} span, aspect ratio ${GL.ar}, ${m}. Vne ${sp(GL.vne)}, Va ${sp(GL.va)}, min sink at ${sp(GL.vms)} (about ${sink}). Best glide about ${GL.LD.toFixed(1)}:1 at ${sp(GL.vBG)}. Dive for speed: hard bank gives big wingovers, and a firm pull at top speed can carry a loop.`;
  if (th)
    th.textContent = 'On the Wills Wing gliders: dive for speed, then bank hard for a wingover, or pull hard at top speed for a loop. ';
}
