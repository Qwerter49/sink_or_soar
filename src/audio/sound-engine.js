/* Ground Horny: sound. Three wind layers (low rumble, sail whistle, terrain hiss) driven by
   speed and proximity,
   a sail flutter when stalled, a whoosh when you skim past something, and short blips.
   Uses: util/util.js.
   Used by: audio/audio.js, render/gforce.js, render/crash-fx.js, modes/highlights.js, sim/breakup.js.
*/
(function () {
  'use strict';
  const A = (SW.audio = {});
  let ac = null,
    master = null,
    dimmed = 0, // A.dim
    windBus,
    gearBus,
    rumble = null,
    whistle = null,
    hiss = null,
    flutter = null,
    creak = null,
    creakLfo = null;
  let lastProx = 99,
    whooshT = 0;
  /* Air and wind sound: the tuning numbers in one place. Gains are linear (0..1 into the master); the noise layers sum, so keep the
     loudest case (fast, into a strong headwind) near the old maximum (rumble about 0.65) so nothing clips.
     - AIR.whistleBase: a steady breath of air in the whistle at any flying speed, so normal flight at trim is not near silent
       (the speed part, speed squared x 0.16, is close to nothing at trim).
     - The headwind cue (o.air, -1 straight downwind .. +1 straight into the wind, already scaled by how strong the wind is: see airCue()
       in src/audio/audio.js): into the wind the rumble and whistle swell and the whistle brightens, downwind they soften and dull. In
       steady air the airspeed is the same all round a circle, so this is a feel cue layered on top of the airspeed sound, not physics.
       It fades out as the speed rises (x (1 - AIR.cueFastCut x speed)), where the speed sound is loud already.
     - AIR.cueRumble, cueWhistle: how much louder at a full headwind (x (1 + k)) and how much softer downwind (x (1 - k / 2)).
       cueFreq: how many Hz brighter the whistle is into the wind (half that duller downwind).
     - AIR.gustRumble: a little extra rumble in gusty air (o.bumps 0..1), fading out at speed like the cue.
     At the top speed the loudest rumble is about 0.76; at normal speeds every layer stays well under that. */
  const AIR = { whistleBase: 0.035, cueRumble: 0.6, cueWhistle: 1.1, cueFreq: 320, cueFastCut: 0.8, gustRumble: 0.12 };
  const cueGain = (cue, k) => (cue >= 0 ? 1 + k * cue : 1 + 0.5 * k * cue);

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
  function layer(type, freq, q, bus = windBus) {
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ac.createGain();
    g.gain.value = 0;
    noiseSource().connect(f).connect(g).connect(bus);
    return { f, g };
  }
  // Make a layer's volume wobble at hz: returns the oscillator and the gain that sets how deep.
  function wobble(on, type, hz) {
    const osc = ac.createOscillator(),
      depth = ac.createGain();
    osc.type = type;
    osc.frequency.value = hz;
    depth.gain.value = 0;
    osc.connect(depth).connect(on.g.gain);
    osc.start();
    return { osc, depth };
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
      windBus = ac.createGain();
      gearBus = ac.createGain();
      windBus.connect(master);
      gearBus.connect(master);
      A.mix(SW.feedback?.mix);
      rumble = layer('lowpass', 220, 0.7);
      whistle = layer('bandpass', 1400, 2.5);
      hiss = layer('highpass', 2500, 0.7);
      flutter = layer('bandpass', 380, 1.2, gearBus);
      creak = layer('bandpass', 520, 9, gearBus); // sail and frame creaking under load
      flutter.lfo = wobble(flutter, 'sine', 9).depth;
      const creakWobble = wobble(creak, 'sawtooth', 3.1);
      creak.lfo = creakWobble.depth;
      creakLfo = creakWobble.osc;
    } catch (e) {
      ac = null;
    }
  };
  // Volume envelope: from silence at t up to vol over up s, back to silence by down s.
  function fade(g, t, vol, up, down) {
    g.gain.setValueAtTime(0.0001, t);
    // (an exponential ramp cannot end at 0: a sound asked for at no volume would throw)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), t + up);
    g.gain.exponentialRampToValueAtTime(0.0001, t + down);
  }
  A.beep = (f, dur, vol, type) => {
    if (!ac) return;
    const t = ac.currentTime,
      o = ac.createOscillator(),
      g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.value = f;
    fade(g, t, vol || 0.12, 0.01, dur || 0.12);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + (dur || 0.12) + 0.02);
  };
  // One short noise burst from t (s, audio clock): a filter sweeping through hz [[Hz, s from t], ...], up to vol over up s, silent by down s. Returns the filter.
  function burst(t, type, q, hz, vol, up, down, bus = gearBus) {
    const src = noiseSource(),
      f = ac.createBiquadFilter(),
      g = ac.createGain();
    f.type = type;
    f.Q.value = q;
    hz.forEach(([to, s], i) => (i ? f.frequency.exponentialRampToValueAtTime(to, t + s) : f.frequency.setValueAtTime(to, t)));
    fade(g, t, vol, up, down);
    src.connect(f).connect(g).connect(bus);
    src.stop(t + down + 0.05);
    return f;
  }
  const whoosh = strength =>
    burst(
      ac.currentTime,
      'bandpass',
      1.4,
      [
        [600, 0],
        [2600, 0.18],
        [500, 0.45]
      ],
      0.25 * strength,
      0.12,
      0.5,
      windBus
    );
  /* A crash (src/render/crash-fx.js): a thud, and with crack > 0 that many sharp snaps of breaking aluminium tubes, a few ms apart. */
  A.crunch = (strength, crack) => {
    if (!ac) return;
    const t = ac.currentTime,
      s = Math.max(0.2, Math.min(1, strength || 0.5));
    const thud = [
      [900, 0],
      [120, 0.35]
    ];
    burst(t, 'lowpass', 0.8, thud, 0.7 * s, 0.008, 0.45);
    for (let i = 0; i < (crack || 0); i++) {
      const at = t + 0.02 + i * (0.05 + 0.04 * Math.random());
      burst(at, 'bandpass', 3, [], 0.5 * s, 0.003, 0.09).frequency.value = 1800 + Math.random() * 1600;
    }
  };
  /* The frame of a glider close to breaking (src/sim/breakup.js), k 0..1: a creak is a slow run of clicks, as a tube sticks and slips in its fitting, ringing
     in two notes of the metal. They come closer together, louder and higher as k grows; from CREAK.ping on a wire pings as well. */
  const CREAK = { from: 0.06, gap: [0.95, 0.16], vol: [0.5, 1.5], clicks: [26, 60], ping: 0.6 };
  let nextCreak = 0;
  A.strain = k => {
    if (!ac || k < CREAK.from || ac.currentTime < nextCreak) return;
    const t = ac.currentTime,
      mid = ([a, b]) => a + (b - a) * k,
      long = 0.16 + 0.3 * Math.random(),
      o = ac.createOscillator(),
      g = ac.createGain(),
      hz = mid(CREAK.clicks) * (0.8 + 0.4 * Math.random());
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(hz * (Math.random() < 0.6 ? 1.7 : 0.6), t + long);
    fade(g, t, mid(CREAK.vol), 0.03, long);
    for (const ring of [430 + 260 * k, 1150 + 700 * k]) {
      const f = ac.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 9;
      f.frequency.value = ring * (0.9 + 0.2 * Math.random());
      o.connect(f).connect(g);
    }
    g.connect(gearBus);
    o.start(t);
    o.stop(t + long + 0.02);
    if (k > CREAK.ping && Math.random() < 0.6) A.beep(1900 + 900 * Math.random(), 0.12, 0.05 * k, 'triangle');
    nextCreak = t + long * 0.5 + mid(CREAK.gap) * (0.6 + 0.8 * Math.random());
  };
  // It breaks: tubes go one after the other, a wire twangs, the sail tears
  A.snap = () => {
    if (!ac) return;
    const t = ac.currentTime;
    A.crunch(1, 6);
    A.beep(170, 0.7, 0.2, 'sawtooth');
    burst(t + 0.08, 'bandpass', 0.9, [[900, 0], [3800, 0.5], [1500, 0.8]], 0.6, 0.05, 0.85); // prettier-ignore
  };
  /* A launch that goes wrong (src/render/launch-fall.js). k 0..1: how loud. */
  // A wingtip dragged over the ground, for as long as it is called every 0.16 s or so
  A.scrape = k => {
    if (!ac) return;
    const hz = 500 + 700 * Math.random();
    burst(ac.currentTime, 'bandpass', 1.6, [[hz, 0], [hz * 1.8, 0.1], [hz * 0.7, 0.24]], 0.28 * k, 0.03, 0.26); // prettier-ignore
  };
  // A sail that flogs in strong wind: one heavy flap a call
  A.thunder = k => {
    if (!ac) return;
    burst(ac.currentTime, 'lowpass', 0.9, [[520 + 200 * Math.random(), 0], [110, 0.22]], 0.5 * k, 0.012, 0.3, windBus); // prettier-ignore
  };
  // A slack sail fills
  A.sailSnap = () => {
    if (!ac) return;
    const t = ac.currentTime;
    burst(t, 'lowpass', 0.8, [[700, 0], [160, 0.16]], 0.45, 0.006, 0.2, windBus); // prettier-ignore
    burst(t, 'bandpass', 2.2, [[2600, 0], [1200, 0.08]], 0.22, 0.003, 0.09, windBus); // prettier-ignore
  };
  // The parachute runs out and fills
  A.chute = () => {
    if (!ac) return;
    burst(ac.currentTime, 'bandpass', 1.1, [[2400, 0], [700, 0.6]], 0.4, 0.08, 0.7); // prettier-ignore
    burst(ac.currentTime + 1, 'lowpass', 0.8, [[1400, 0], [160, 0.5]], 0.8, 0.12, 0.7); // prettier-ignore
  };
  /* The pull-out thump (render/gforce.js): a short low boom as the wing loads up after a dive. */
  A.thump = k => {
    if (!ac) return;
    const t = ac.currentTime,
      o = ac.createOscillator(),
      g = ac.createGain();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.3);
    fade(g, t, 0.5 * (0.3 + 0.7 * (k || 0.5)), 0.02, 0.38);
    o.connect(g).connect(gearBus);
    o.start(t);
    o.stop(t + 0.42);
  };
  // The game's own vario (src/audio/audio.js) and the highlight recorder share this context and output.
  A.ctx = () => ac;
  A.out = () => master;
  A.gear = () => gearBus;
  // Everything fades together, music too: eyes closing on the dream (scenes/dream-flight.js). k: 0 as usual .. 1 nearly silent
  A.dim = k => {
    if (k === dimmed) return;
    const up = k < dimmed;
    dimmed = k;
    if (ac && !SW.feedback?.mix?.muted) master.gain.setTargetAtTime(0.9 * (1 - 0.92 * k), ac.currentTime, up ? 0.25 : 0.05);
  };
  A.mix = mix => {
    if (!ac || !mix) return;
    const t = ac.currentTime;
    master.gain.setTargetAtTime(mix.muted ? 0 : 0.9 * (1 - 0.92 * dimmed), t, 0.012);
    windBus.gain.setTargetAtTime(mix.wind / 100, t, 0.025);
    gearBus.gain.setTargetAtTime(mix.gear / 100, t, 0.025);
  };
  // o: { flying, v (m/s, the glider's feel speed: feelV in camera.js), prox (m), stalled, hush 0..1, push 0..1, dt,
  //      strain (0..1, how close the glider is to breaking), air (-1..1, the headwind cue: airCue() in src/audio/audio.js), bumps (0..1, how rough the air is) }
  /* The wind layers' targets for one frame, from the same inputs as A.update: { rumble, rumbleHz, whistle, whistleHz, cue } (gains 0..1, Hz).
     Pure, so tests can log the levels without an audio device (A.update applies them). */
  A.windLevels = o => {
    const v = o.flying ? o.v : o.running ? o.v * 0.5 : 0,
      sp = Math.min(1, Math.max(0, v) / 55),
      hu = (1 - 0.85 * (o.hush || 0)) * (1 - 0.8 * (o.gFloat || 0)) * (1 + 0.35 * (o.gLoad || 0)),
      pu = o.push || 0; // hush: a stall goes quiet for a moment; push: bar held out, the sail moans low
    const cue = o.flying ? Math.max(-1, Math.min(1, o.air || 0)) * (1 - AIR.cueFastCut * sp) : 0, // headwind cue (AIR above)
      gust = o.flying ? AIR.gustRumble * Math.max(0, Math.min(1, o.bumps || 0)) * (1 - 0.8 * sp) : 0;
    return {
      rumble: v ? (0.05 + sp * 0.35 + 0.08 * pu + gust) * cueGain(cue, AIR.cueRumble) * hu : 0,
      rumbleHz: 140 + Math.max(0, v) * 6 - 40 * pu + 40 * cue,
      whistle: v ? (AIR.whistleBase * (o.flying ? 1 : 0.4) + sp * sp * 0.16) * cueGain(cue, AIR.cueWhistle) * hu : 0,
      whistleHz: 700 + Math.max(0, v) * 45 + AIR.cueFreq * (cue >= 0 ? cue : 0.5 * cue),
      cue,
      sp
    };
  };
  A.update = o => {
    if (!ac) return;
    const t = ac.currentTime,
      v = o.flying ? o.v : o.running ? o.v * 0.5 : 0,
      close = o.flying ? Math.max(0, Math.min(1, 1 - o.prox / 25)) : 0,
      Lv = (A.levels = A.windLevels(o)),
      sp = Lv.sp;
    rumble.f.frequency.setTargetAtTime(Lv.rumbleHz, t, 0.1);
    rumble.g.gain.setTargetAtTime(Lv.rumble, t, o.hush > 0.5 ? 0.08 : 0.15);
    whistle.f.frequency.setTargetAtTime(Lv.whistleHz, t, 0.12);
    whistle.g.gain.setTargetAtTime(Lv.whistle, t, 0.15);
    if (creak) {
      const ck = o.flying ? o.gCreak || 0 : 0;
      creak.f.frequency.setTargetAtTime(480 + 260 * ck, t, 0.2);
      creakLfo.frequency.setTargetAtTime(2.4 + 3 * ck, t, 0.3);
      creak.lfo.gain.setTargetAtTime(0.16 * ck * (1 - (o.gFloat || 0)), t, 0.1);
      creak.g.gain.setTargetAtTime(0.04 * ck, t, 0.1);
    }
    A.strain(o.flying ? o.strain || 0 : 0);
    hiss.g.gain.setTargetAtTime(close * close * 0.22 * (0.4 + sp), t, 0.06);
    flutter.lfo.gain.setTargetAtTime(o.stalled && o.flying ? 0.35 * (1 - 0.8 * (o.hush || 0)) : 0, t, 0.08);
    if (o.flying && o.prox < 9 && lastProx - o.prox > 2.5 && whooshT <= 0) {
      whoosh(Math.min(1, v / 35));
      whooshT = 0.35;
    }
    whooshT -= o.dt;
    lastProx = o.prox;
  };
})();
