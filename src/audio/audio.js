/* WebAudio: wind noise, vario beeps, beeps, stall warning, vibration.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: audio/sound-engine.js, audio/feedback.js, audio/music.js, util/util.js, input/input-state.js, render/gforce.js, ui/settings.js, app/shared.js.
   Used by: sim/flight.js, sim/launch.js, sim/landing.js, sim/tricks.js, sim/scoring.js, sim/free-score.js, modes/freestyle.js,
     ui/menus.js, ui/scoreboard-ui.js, dev/dev-tools.js, modes/highlights.js, app/main-loop.js.
*/
'use strict';
/* ---------- Audio ----------
     Wind layers, whoosh, stall flutter and blips come from the sound engine (src/audio/sound-engine.js, SW.audio).
     The vario (climb beeps, lift ticks) stays here (the near-stall warning beeps were removed). */
let ac = null,
  nextTick = 0;
function initAudio() {
  SW.audio.init();
  if (!ac) ac = SW.audio.ctx();
  if (ac) SW.music.sync();
}
const beep = (f, dur, vol, type) => SW.audio.beep(f, dur, vol, type);
/* The headwind cue for the wind sound (src/audio/sound-engine.js, AIR): +1 flying straight into the wind, -1 straight downwind, 0 across
   it or on a calm day; scaled by the wind's strength at this height, full at AIR_CUE_FULL m/s. So a circle swells into the wind and
   softens downwind, more on a windy day and not at all on a calm one. Recorded with the highlights, so the reel sounds the same. */
const AIR_CUE_FULL = 9, // m/s (about 20 mph): the wind that gives the full swell
  _airW = {};
function airCue() {
  const W = windHere(S.pos, _airW, true),
    ws = Math.hypot(W.x || 0, W.z || 0),
    hx = S.vdir.x,
    hz = S.vdir.z,
    hl = Math.hypot(hx, hz);
  if (ws < 0.3 || hl < 1e-3) return 0;
  return (-(W.x * hx + W.z * hz) / (ws * hl)) * Math.min(1, ws / AIR_CUE_FULL);
}
// How gusty the air is right now, 0..1: the gusty wind's difference from the steady wind at this height, full at 3 m/s (a little extra rumble).
const _airG = {};
function airBumps() {
  const G = windHere(S.pos, _airG),
    W = windHere(S.pos, _airW, true);
  return Math.min(1, Math.hypot((G.x || 0) - (W.x || 0), (G.z || 0) - (W.z || 0)) / 3);
}
function updateAudio(dt) {
  if (!ac) return;
  SW.music.sync();
  SW.feedback.frame(state);
  const rp = state === 'replay' ? hlAudio() : null; // the highlight reel: the wind and the swoop hiss from the recording (src/modes/highlights.js)
  if (rp) {
    SW.audio.update(Object.assign(rp, { dt: dt || 1 / 60 }));
    varioAudio();
    return;
  }
  const flying = state === 'flying' || state === 'finished';
  const near = flying ? 25 - (25 - Math.min(25, Math.max(0, S.prox))) * clearOfLaunch() : 99; // no terrain hiss right off the launch
  SW.audio.update({
    flying,
    running: state === 'launch',
    v: flying ? feelV() : S.v,
    prox: near,
    stalled: S.stalled,
    hush: Math.max(stallHush(), SW.dream ? SW.dream.shut() : 0),
    push: barPush(),
    gLoad: SW.gf.load,
    gCreak: SW.gf.creak,
    strain: SW.breakup.strain(),
    gFloat: SW.gf.float,
    air: flying ? airCue() : 0,
    bumps: flying ? airBumps() : 0,
    dt: dt || 1 / 60
  });
  varioAudio();
}
/* Vario sound: rising climb beeps (faster and higher the stronger the lift) and soft ticks in rising air while you are still sinking, so
     weak thermals can be found by ear. Sink makes no sound. */
function varioAudio() {
  const live = varioOn && !SW.career.noVario() && (state === 'flying' || state === 'finished'),
    t = ac.currentTime,
    vz = S.vario;
  const level = SW.feedback.mix.vario / 100;
  if (!live || !level || t < nextTick) return;
  if (vz > 0.1) {
    const k = clamp((vz - 0.1) / 4.4, 0, 1),
      period = lerp(0.6, 0.1, k);
    beep(430 + k * 650, period * 0.55, 0.22 * level);
    nextTick = t + period;
  } else if (S.lift > 0.2 && state === 'flying') {
    const period = lerp(1.2, 0.6, clamp(S.lift / 1.5, 0, 1));
    beep(250 + S.lift * 70, 0.07, 0.09 * level, 'triangle');
    nextTick = t + period;
  }
}
