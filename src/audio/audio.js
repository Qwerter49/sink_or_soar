/* WebAudio: wind noise, vario tones, beeps, stall warning, vibration.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: audio/sound-engine.js, util/util.js, input/input-state.js, render/gforce.js, ui/settings.js, app/shared.js.
   Used by: sim/flight.js, sim/launch.js, sim/landing.js, sim/tricks.js, sim/scoring.js, sim/free-score.js, modes/freestyle.js,
     ui/menus.js, ui/scoreboard-ui.js, dev/dev-tools.js, modes/highlights.js, app/main-loop.js.
*/
'use strict';
/* ---------- Audio ----------
     Wind layers, whoosh, stall flutter and blips come from the sound engine (src/audio/sound-engine.js, SW.audio).
     The vario (climb beeps, sink tone, lift ticks) stays here (the near-stall warning beeps were removed). */
let ac = null,
  sinkOsc = null,
  sinkGain = null,
  nextTick = 0;
function initAudio() {
  SW.audio.init();
  if (ac || !(ac = SW.audio.ctx())) return;
  try {
    sinkOsc = ac.createOscillator();
    sinkOsc.type = 'sawtooth';
    sinkOsc.frequency.value = 200;
    const sf = ac.createBiquadFilter();
    sf.type = 'lowpass';
    sf.frequency.value = 650;
    sinkGain = ac.createGain();
    sinkGain.gain.value = 0;
    sinkOsc.connect(sf).connect(sinkGain).connect(ac.destination);
    sinkOsc.start();
  } catch (e) {
    ac = null;
  }
}
const beep = (f, dur, vol, type) => SW.audio.beep(f, dur, vol, type);
/* The headwind cue for the wind sound (src/audio/sound-engine.js, AIR): +1 flying straight into the wind, -1 straight downwind, 0 across
   it or on a calm day; scaled by the wind's strength at this height, full at AIR_CUE_FULL m/s. So a circle swells into the wind and
   softens downwind, more on a windy day and not at all on a calm one. Recorded with the highlights, so the reel sounds the same. */
const AIR_CUE_FULL = 9, // m/s (about 20 mph): the wind that gives the full swell
  _airW = {};
function airCue() {
  const W = windAt(S.pos.y, _airW, true),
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
  const G = windAt(S.pos.y, _airG),
    W = windAt(S.pos.y, _airW, true);
  return Math.min(1, Math.hypot((G.x || 0) - (W.x || 0), (G.z || 0) - (W.z || 0)) / 3);
}
function updateAudio(dt) {
  if (!ac) return;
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
    climb: S.climb,
    stalled: S.stalled,
    hush: stallHush(),
    push: barPush(),
    gLoad: SW.gf.load,
    gCreak: SW.gf.creak,
    gFloat: SW.gf.float,
    air: flying ? airCue() : 0,
    bumps: flying ? airBumps() : 0,
    vario: false,
    dt: dt || 1 / 60
  });
  varioAudio();
}
/* Vario sound: rising climb beeps (faster and higher the stronger the lift), a low continuous sink tone,
     and soft ticks in rising air while you are still sinking, so weak thermals can be found by ear. */
const SINK_ALARM = 3.5;
function varioAudio() {
  const live = varioOn && (state === 'flying' || state === 'finished'),
    t = ac.currentTime,
    vz = S.vario;
  if (sinkGain) {
    const sink = live && vz < -SINK_ALARM,
      over = -vz - SINK_ALARM;
    sinkGain.gain.setTargetAtTime(sink ? Math.min(0.09, 0.035 + over * 0.01) : 0, t, 0.08);
    if (sink) sinkOsc.frequency.setTargetAtTime(Math.max(110, 230 - over * 16), t, 0.1);
  }
  if (!live || t < nextTick) return;
  if (vz > 0.1) {
    const k = clamp((vz - 0.1) / 4.4, 0, 1),
      period = lerp(0.6, 0.1, k);
    beep(430 + k * 650, period * 0.55, 0.22);
    nextTick = t + period;
  } else if (S.lift > 0.2 && state === 'flying') {
    const period = lerp(1.2, 0.6, clamp(S.lift / 1.5, 0, 1));
    beep(250 + S.lift * 70, 0.07, 0.09, 'triangle');
    nextTick = t + period;
  }
}
