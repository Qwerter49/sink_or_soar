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
