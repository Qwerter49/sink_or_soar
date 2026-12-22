/* Ground Horny: sound. Three wind layers (low rumble, sail whistle, terrain hiss) driven by
   speed and proximity, a vario that beeps faster and higher as you climb, a sink tone,
   a sail flutter when stalled, a whoosh when you skim past something, and short blips.
   Uses: util/util.js.
   Used by: audio/audio.js, render/gforce.js, render/crash-fx.js, modes/highlights.js.
*/
(function () {
  'use strict';
  const A = (SW.audio = {});
  let ac = null,
    master = null,
    rumble = null,
    whistle = null,
    hiss = null,
    flutter = null,
    creak = null,
    creakLfo = null,
    flutterLfo = null,
    sinkOsc = null,
    sinkGain = null;
  let varioT = 0,
    lastProx = 99,
    whooshT = 0;

  function noiseSource() {
    const len = ac.sampleRate * 2,
      buf = ac.createBuffer(1, len, ac.sampleRate),
      d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.start();
    return src;
  }
  function layer(type, freq, q) {
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ac.createGain();
    g.gain.value = 0;
    noiseSource().connect(f).connect(g).connect(master);
    return { f, g };
  }
  A.init = () => {
    if (ac) {
      ac.resume();
      return;
    }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain();
      master.gain.value = 0.9;
      master.connect(ac.destination);
      rumble = layer('lowpass', 220, 0.7);
      whistle = layer('bandpass', 1400, 2.5);
      hiss = layer('highpass', 2500, 0.7);
      flutter = layer('bandpass', 380, 1.2);
      flutterLfo = ac.createOscillator();
      flutterLfo.frequency.value = 9;
      const lfoGain = ac.createGain();
      lfoGain.gain.value = 0;
      flutterLfo.connect(lfoGain).connect(flutter.g.gain);
      flutterLfo.start();
      flutter.lfo = lfoGain;
      creak = layer('bandpass', 520, 9);
      creakLfo = ac.createOscillator();
      creakLfo.type = 'sawtooth';
      creakLfo.frequency.value = 3.1; // sail and frame creaking under load
      const cg = ac.createGain();
      cg.gain.value = 0;
      creakLfo.connect(cg).connect(creak.g.gain);
      creakLfo.start();
      creak.lfo = cg;
      sinkOsc = ac.createOscillator();
      sinkOsc.type = 'sine';
      sinkOsc.frequency.value = 220;
      sinkGain = ac.createGain();
      sinkGain.gain.value = 0;
      sinkOsc.connect(sinkGain).connect(master);
      sinkOsc.start();
    } catch (e) {
      ac = null;
    }
  };
  A.beep = (f, dur, vol, type) => {
    if (!ac) return;
    const t = ac.currentTime,
      o = ac.createOscillator(),
      g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.12));
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + (dur || 0.12) + 0.02);
  };
  function whoosh(strength) {
    const t = ac.currentTime,
      src = noiseSource(),
      f = ac.createBiquadFilter(),
      g = ac.createGain();
    f.type = 'bandpass';
    f.Q.value = 1.4;
    f.frequency.setValueAtTime(600, t);
    f.frequency.exponentialRampToValueAtTime(2600, t + 0.18);
    f.frequency.exponentialRampToValueAtTime(500, t + 0.45);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25 * strength, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    src.connect(f).connect(g).connect(master);
    src.stop(t + 0.55);
  }
  /* A crash (src/render/crash-fx.js): a thud, and with crack > 0 the sharp snap of breaking aluminium tubes. */
  A.crunch = (strength, crack) => {
    if (!ac) return;
    const t = ac.currentTime,
      s = Math.max(0.2, Math.min(1, strength || 0.5));
    const src = noiseSource(),
      f = ac.createBiquadFilter(),
      g = ac.createGain();
    f.type = 'lowpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(120, t + 0.35);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.7 * s, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    src.connect(f).connect(g).connect(master);
    src.stop(t + 0.5);
    for (let i = 0; i < (crack || 0); i++) {
      // each snap: a short bright crack, a few ms apart
      const t0 = t + 0.02 + i * (0.05 + 0.04 * Math.random()),
        c = noiseSource(),
        hf = ac.createBiquadFilter(),
        cg = ac.createGain();
      hf.type = 'bandpass';
      hf.Q.value = 3;
      hf.frequency.value = 1800 + Math.random() * 1600;
      cg.gain.setValueAtTime(0.0001, t0);
      cg.gain.exponentialRampToValueAtTime(0.5 * s, t0 + 0.003);
      cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
      c.connect(hf).connect(cg).connect(master);
      c.stop(t0 + 0.12);
    }
  };
  /* The pull-out thump (render/gforce.js): a short low boom as the wing loads up after a dive. */
  A.thump = k => {
    if (!ac) return;
    const t = ac.currentTime,
      o = ac.createOscillator(),
      g = ac.createGain(),
      s = 0.3 + 0.7 * (k || 0.5);
    o.type = 'sine';
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5 * s, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.42);
  };
  // The game's own vario and stall-warning sounds share this context and output.
  A.ctx = () => ac;
  A.out = () => master;
  // o: { flying, v (m/s, the glider's feel speed: feelV in camera.js), prox (m), climb (m/s), stalled, hush 0..1, push 0..1, vario (bool), dt }
  A.update = o => {
    if (!ac) return;
    const t = ac.currentTime,
      v = o.flying ? o.v : o.running ? o.v * 0.5 : 0,
      close = o.flying ? Math.max(0, Math.min(1, 1 - o.prox / 25)) : 0;
    const sp = Math.min(1, Math.max(0, v) / 55),
      hu = (1 - 0.85 * (o.hush || 0)) * (1 - 0.8 * (o.gFloat || 0)) * (1 + 0.35 * (o.gLoad || 0)),
      pu = o.push || 0; // hush: a stall goes quiet for a moment; push: bar held out, the sail moans low
    rumble.f.frequency.setTargetAtTime(140 + Math.max(0, v) * 6 - 40 * pu, t, 0.1);
    rumble.g.gain.setTargetAtTime(v ? (0.05 + sp * 0.35 + 0.08 * pu) * hu : 0, t, o.hush > 0.5 ? 0.08 : 0.15);
    whistle.f.frequency.setTargetAtTime(700 + Math.max(0, v) * 45, t, 0.1);
    whistle.g.gain.setTargetAtTime(v ? sp * sp * 0.16 * hu : 0, t, 0.15);
    if (creak) {
      const ck = o.flying ? o.gCreak || 0 : 0;
      creak.f.frequency.setTargetAtTime(480 + 260 * ck, t, 0.2);
      creakLfo.frequency.setTargetAtTime(2.4 + 3 * ck, t, 0.3);
      creak.lfo.gain.setTargetAtTime(0.16 * ck * (1 - (o.gFloat || 0)), t, 0.1);
      creak.g.gain.setTargetAtTime(0.04 * ck, t, 0.1);
    }
    hiss.g.gain.setTargetAtTime(close * close * 0.22 * (0.4 + sp), t, 0.06);
    flutter.lfo.gain.setTargetAtTime(o.stalled && o.flying ? 0.35 * (1 - 0.8 * (o.hush || 0)) : 0, t, 0.08);
    if (o.flying && o.prox < 9 && lastProx - o.prox > 2.5 && whooshT <= 0) {
      whoosh(Math.min(1, v / 35));
      whooshT = 0.35;
    }
    whooshT -= o.dt;
    lastProx = o.prox;
    varioT -= o.dt;
    const c = o.climb;
    if (o.vario && o.flying && c > 0.25 && varioT <= 0) {
      A.beep(520 + c * 110, 0.08, 0.07);
      varioT = Math.max(0.1, 0.55 - c * 0.08);
    }
    sinkGain.gain.setTargetAtTime(o.vario && o.flying && c < -3 ? Math.min(0.04, (-c - 3) * 0.01) : 0, t, 0.2);
    sinkOsc.frequency.setTargetAtTime(240 + c * 12, t, 0.2);
  };
})();
