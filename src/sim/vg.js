/* Variable geometry (VG) on the Sport 3: the rope on the right of the screen (drag it down to pull VG on), keys T Y U I O for
   loose, 1/4, 1/2, 3/4 and full. VG on tightens the sail: a stiffer, laggier glider in roll, a lighter and more sensitive bar
   in pitch, a faster trim, a higher stall speed, a better glide at speed, so it penetrates the wind better.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: config/gliders.js, app/shared.js, sim/flight-state.js, app/run-state.js, input/input-state.js.
   Used by: input/devices.js, app/run-state.js, app/main-loop.js.
*/
'use strict';
// VG runs from loose (no VG) to full. Hands-off trim goes 20 -> 30 mph. Loose uses the stock Sport 3 polar; full VG is a
// flatter, faster polar: about 189 fpm at its 30 mph trim (stock polar there: 249) and much less sink at speed.
// Full VG is stiff: less roll authority and a slower roll rate (turns are harder to start) and a lower turn rate (bigger turns).
const VG_TRIM = [20 * MPHs, 30 * MPHs],
  VG_DEFAULT = 0.25;
const VG_FULL = {
  polar: [27 * MPHs, 175 * FPMs, 40 * MPHs, 290 * FPMs],
  dStall: 0.45,
  dRecover: 0.45,
  roll: 0.5,
  rollMax: 0.58,
  turn: 0.72,
  bank: 0.92,
  pGain: 1.35,
  pRate: 1.15,
  dive: 1.2,
  kV: 1.25
};
const VG_RATE = 0.42; // pulling the rope end to end takes a bit over 2 s
/* Stunt wing VG: the wing as it was is FULL VG. Each quarter looser trims 5 mph slower (hands off ~56 mph full -> ~36 mph
     loose), stalls a little slower and handles like a loose sail: quicker roll and turn, a softer, less sensitive bar. The arcade trim comes
     from gravity vs drag at the hands-off attitude, so a slower trim is a drag scale: measured, trim goes as dragK^-0.433. */
const STUNT_FULL_TRIM = 52.6 * MPHs,
  STUNT_STEP = 5 * MPHs; // (the stock wing's measured hands-off speed)
const STUNT_LOOSE = { dStall: 0.45, roll: 1.45, turn: 1.3, pitch: 0.75, input: 0.71 };
const vgS = { v: 0, target: 0, drag: false, cache: null, shown: null };
const vgOn = () => !!GLIDERS[GL.key].vg;
function setVG(x) {
  if (vgOn()) vgS.target = clamp(x, 0, 1);
}
function resetVG() {
  const b = GLIDERS[GL.key];
  vgS.v = vgS.target = vgOn() ? (b.vgDefault != null ? b.vgDefault : VG_DEFAULT) : 0;
  applyVG();
}
function applyVG() {
  const b = GLIDERS[GL.key];
  if (!b.vg) {
    // no VG on this glider
    if (GL !== b) {
      GL = b;
      TURN = b.turn;
      V_STALL = b.vStall;
      V_RECOVER = b.vRecover;
    }
    return;
  }
  const g = vgS.cache || (vgS.cache = {}),
    k = vgS.v,
    F = b.vgFull || VG_FULL,
    fp = fitPolar(...F.polar),
    VT = b.vgTrim || VG_TRIM; // (each glider can bring its own VG: the Litespeed RX)
  for (const key in g) delete g[key];
  Object.assign(g, b);
  if (b.arcade) {
    // the stunt wing: full VG is its stock setup
    const l = 1 - k,
      L = STUNT_LOOSE,
      vT = STUNT_FULL_TRIM - STUNT_STEP * 4 * l;
    g.dragK = (STUNT_FULL_TRIM / vT) ** 2.31;
    g.vTrimVG = vT;
    g.arcLD = lerp(b.arcLDLoose, b.arcLD, k); // glide: 14.5:1 loose to 16:1 full
    g.vStall = b.vStall - L.dStall * l;
    g.vRecover = b.vRecover - L.dStall * l;
    g.rollK = lerp(L.roll, 1, k);
    g.turn = b.turn * lerp(L.turn, 1, k);
    g.pitchK = lerp(L.pitch, 1, k);
    g.inputK = lerp(L.input, 1, k);
    GL = g;
    TURN = g.turn;
    V_STALL = g.vStall;
    V_RECOVER = g.vRecover;
    return;
  }
  g.pa = lerp(b.pa, fp.pa, k);
  g.pb = lerp(b.pb, fp.pb, k);
  g.vBG = (g.pa / g.pb) ** 0.25;
  g.LD = 1 / (2 * Math.sqrt(g.pa * g.pb));
  g.vTrim = lerp(VT[0], VT[1], k);
  g.minSink = 4 * g.pb * (g.pa / (3 * g.pb)) ** 0.75;
  g.vMinSink = (g.pa / (3 * g.pb)) ** 0.25;
  g.vStall = b.vStall + F.dStall * k;
  g.vRecover = b.vRecover + F.dRecover * k;
  g.vSlow = Math.min(b.vSlow, g.vStall * 1.08 + 0.75 * (g.vTrim - g.vStall * 1.08)); // bar out still slows you below trim
  g.rollGain = b.rollGain * lerp(1, F.roll, k);
  g.rollMax = b.rollMax * lerp(1, F.rollMax, k);
  g.turn = b.turn * lerp(1, F.turn, k);
  g.bankMax = b.bankMax * lerp(1, F.bank, k);
  g.pGain = b.pGain * lerp(1, F.pGain, k);
  g.pRate = b.pRate * lerp(1, F.pRate, k);
  g.dive = b.dive * lerp(1, F.dive, k);
  g.kV = b.kV * lerp(1, F.kV, k);
  g.mushHi = lerp(1.18, 1.5, U.smooth(0, 0.6, k));
  g.warnHi = lerp(1.12, 1.3, U.smooth(0, 0.6, k)); // at 20 mph trim the wing is only ~1.25x stall: no mush or stall warning at trim
  GL = g;
  TURN = g.turn;
  V_STALL = g.vStall;
  V_RECOVER = g.vRecover;
}
function updateVG(dt) {
  if (!vgOn()) {
    if (vgS.v) resetVG();
    return;
  }
  if (state === 'paused') return;
  const d = vgS.target - vgS.v;
  if (d) {
    vgS.v += clamp(d, -VG_RATE * dt, VG_RATE * dt);
    if (Math.abs(vgS.target - vgS.v) < 1e-4) vgS.v = vgS.target;
    applyVG();
  }
}
/* The rope: hangs from the top of its track; pull it down for more VG. Drag it (finger or mouse) or use the keys. */
const vgEl = { box: $('vgRope'), track: $('vgTrack'), rope: $('vgLine'), knot: $('vgKnot'), val: $('vgVal'), tgt: $('vgTgt') };
const vgFromY = y => {
  const r = vgEl.track.getBoundingClientRect();
  return clamp((y - r.top) / Math.max(1, r.height), 0, 1);
};
vgEl.box.addEventListener('pointerdown', e => {
  if (!vgOn()) return;
  e.preventDefault();
  e.stopPropagation();
  vgS.drag = e.pointerId;
  try {
    vgEl.box.setPointerCapture(e.pointerId);
  } catch (_) {
    /* old browsers */
  }
  setVG(vgFromY(e.clientY));
});
vgEl.box.addEventListener('pointermove', e => {
  if (vgS.drag === e.pointerId) setVG(vgFromY(e.clientY));
});
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t =>
  vgEl.box.addEventListener(t, e => {
    if (vgS.drag === e.pointerId) vgS.drag = false;
  })
);
const VG_KEYS = { KeyT: 0, KeyY: 0.25, KeyU: 0.5, KeyI: 0.75, KeyO: 1 };
function updateVGUI(t) {
  const on = vgOn() && !['menu', 'loading'].includes(state);
  if (vgEl.box.hidden === on) vgEl.box.hidden = !on;
  if (!on) return;
  const pull = vgS.target - vgS.v,
    sway = Math.sin(t * 1.7) * 1.2 + input.roll * 3 - pull * 18; // the rope swings with the glider and leans while it is being pulled
  vgEl.rope.style.height = vgS.v * 100 + '%';
  vgEl.knot.style.top = vgS.v * 100 + '%';
  vgEl.rope.style.transform = vgEl.knot.style.transform = `rotate(${sway.toFixed(2)}deg)`;
  vgEl.tgt.style.top = vgS.target * 100 + '%';
  vgEl.tgt.hidden = Math.abs(pull) < 0.01;
  const txt = vgS.v < 0.02 ? 'LOOSE' : vgS.v > 0.98 ? 'FULL' : Math.round(vgS.v * 100) + '%';
  if (vgS.shown !== txt) {
    vgEl.val.textContent = txt;
    vgS.shown = txt;
  }
}
