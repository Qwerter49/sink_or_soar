/* Golden Hour: the mode's own music and sound effects, all made in code (WebAudio oscillators and noise), so there are no sound files
   and nothing to license. The music is a small band that plays itself: soft chords, a plucked pattern, a bass, a light beat and now and
   then a bell tune. It grows with the run (frame()), and the effects are tuned to it, so picking up light plays in key.
   Classic script: defines SW.goldenSound. Nothing here runs or sounds until begin() is called, so other modes are unchanged.
   Uses: audio/sound-engine.js (SW.audio.ctx, SW.audio.out), audio/feedback.js (SW.feedback.mix: the Music and Gear sliders).
   Used by: the Golden Hour mode (begin, end, frame and the one-shot calls below), audio/music.js (SW.goldenSound.on quiets the
     recorded "air" track), src/dev/golden-sound.html (a page to hear it all), tests/golden-sound.cjs.

   How the mode uses it. Every call is safe at any time: before the first click, when muted, and in any order.
     begin({ seed })   a run starts: the music starts. seed (any number) picks the bell tunes, so a daily run can sound the same for all.
     end()             leaving the mode: everything fades out and the normal music comes back.
     frame(o)          each frame while flying. All fields are optional:
                         dt        s, the frame time
                         progress  0..1 along the ridge
                         sun       0..1 daylight left (1 at the start, 0 = sunset)
                         lift      m/s the air is rising where you are
                         cliff     0..1 how close you hug the cliff
                         boost     0..1 while boosting
                         speed     m/s
                       When frame() stops coming (pause, a menu) the music settles and plays on quietly.
     light(streak)     a light picked up; streak 0, 1, 2 ... climbs the scale
     streakLost()      the streak ended
     sunGain(k)        daylight won back, k 0..1 how much
     boost()           a boost fired
     thermal()         entered lift under a cloud
     gate()            a checkpoint or a section of the ridge passed
     nearMiss()        skimmed past rock or a tree
     scrape()          bumped rock or a tree: a dull knock and a fizz of sparks
     sunLow()          once, when daylight gets short: the music tightens (no alarm)
     countdown(n)      3, 2, 1 before the start, and 0 for go
     win(medal)        reached the Point; medal 0..3 adds a note per medal. The music ends on a chord, then a calm afterglow.
     lose()            the sun set first: a soft falling end, then the afterglow
     result(kind, medal)  the same by the mode's reason: 'summit' = win, 'sunset' = lose, 'landed' and 'crashed' = lose with a thud
     tap()             a button in the mode's own menus
     ring(n, last)     a ring flown: n its place in the chain (0..3); last closes the chain with a chord
     burst()           thrown up by an updraft burst
     thermalTop()      topped out under the cloud
     camp()            a camp reached: a fanfare, and the band moves up a key
     flowFull()        a boost is ready
     boostEnd()        the boost ran out
     secondWind()      the rescue gust
     sunset()          the sun is down: the beat drops out for the last glide
     chainBreak()      the same as streakLost(); count(n) the same as countdown(n)
     unlock()          a new glider or course
     title()           the calm music under the start screen; titleEnd() stops it (begin() takes over by itself)

   To change the feel: TEMPO, the chords in SONG, LAYER (when each instrument joins, on the 0..1 intensity) and LEVEL (how loud each
   part is, linear gains). Intensity comes from mood(). Measured through the game's master at the default sliders: the band flat out
   is about as loud as the vario's climb beeps (RMS 0.027, peak 0.22) and a little over the wind at 30 m/s; with lights picked up five
   a second it peaks near 0.3, and with every effect piled on top near 0.65. Keep it there: the two limiters are only a safety net.
*/
'use strict';
SW.goldenSound = (() => {
  /* ---------- Tuning ---------- */
  // Beats per minute at rest and the extra at full intensity. A step is a 16th note.
  const TEMPO = { base: 100, extra: 14 };
  // Linear gains. music and fx are the two buses; the rest are single notes within the music bus.
  const LEVEL = { music: 0.9, fx: 0.6, pad: 0.03, pluck: 0.14, bass: 0.13, kick: 0.3, snap: 0.11, shaker: 0.035, bell: 0.1, paused: 0.55 };
  // The intensity (0..1) at which each instrument joins.
  const LAYER = { bass: 0.2, bassBusy: 0.5, lead: 0.3, kick: 0.45, shaker: 0.55, snap: 0.62, four: 0.8 };
  /* Chords, in semitones above D3 (MIDI 50), two bars each. bass is the root, also from D3 (played an octave down).
     Part A is home (D, B minor, G, A), part B lifts (G, A, B minor, F sharp minor, G, A, D, D). The song goes A A B and round again. */
  const D3 = 50;
  const chord = (bass, tones) => ({ bass, tones });
  const PART_A = [chord(0, [0, 4, 7, 14]), chord(-3, [-3, 0, 4, 7]), chord(-7, [-7, -3, 0, 4]), chord(-5, [-5, 0, 2, 7])];
  const PART_B = [
    chord(-7, [5, 9, 12, 14]),
    chord(-5, [7, 11, 14, 16]),
    chord(-3, [9, 12, 16, 19]),
    chord(-8, [4, 7, 11, 14]),
    chord(-7, [5, 9, 12, 14]),
    chord(-5, [7, 11, 14, 16]),
    chord(0, [0, 4, 7, 14]),
    chord(0, [0, 7, 14, 16])
  ];
  const SONG = [...PART_A, ...PART_A, ...PART_B];
  const CHORD_STEPS = 32; // two bars of 16ths
  // D major pentatonic (D E F# A B): every note of it sits well on every chord above, so tunes and pickups can't clash.
  const PENTA = [0, 2, 4, 7, 9];
  const penta = i => PENTA[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);
  // How early in the intensity each 16th of a bar starts to sound in the plucked pattern: the beats first, the off-beats last.
  const PLUCK_AT = [0, 0.85, 0.5, 0.92, 0.25, 0.8, 0.45, 0.7, 0.1, 0.88, 0.4, 0.95, 0.25, 0.75, 0.55, 0.65];
  const PLUCK_WALK = [0, 1, 2, 3, 2, 1, 3, 2]; // which chord tone each sounding pluck takes, round and round

  /* ---------- State ---------- */
  let ctx = null,
    musicBus,
    fxBus,
    padBus,
    pluckBus,
    drumBus,
    noise,
    timer = 0;
  const run = {
    on: false,
    mode: 'off', // 'run' while flying, 'glow' the calm music (title screen, the last glide after sunset, after a run), 'hold' a silent gap before it
    step: 0,
    next: 0, // audio time of the next step
    holdTill: 0,
    intensity: 0.3,
    target: 0.3,
    lift: 0,
    low: false,
    lastFrame: -9,
    boostTill: 0,
    walk: 0,
    tune: null,
    key: 0, // semitones the whole band is moved up; keyNext takes over at the next chord
    keyNext: 0,
    camps: 0,
    want: 'run', // what to start once there is sound: 'run' or 'glow'
    seed: 1
  };
  // The run's own random numbers, so the same seed gives the same tunes and the simulation's numbers are left alone.
  function random() {
    run.seed = (Math.imul(run.seed, 1664525) + 1013904223) >>> 0;
    return run.seed / 4294967296;
  }
  const clamp01 = x => Math.max(0, Math.min(1, x || 0));
  // The note everything is counted from: D3, moved up by the run's key (camp() lifts it).
  const root = () => D3 + run.key;
  const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);
  const mix = () => SW.feedback?.mix || { music: 42, gear: 78, muted: false };

  /* ---------- The sound graph ----------
     music bus: pads, plucks, drums -> a limiter -> the game's master. fx bus: the one-shots -> the master.
     Plucks and bells also feed an echo (a dotted 8th) and everything tuned feeds a soft reverb (made here from decaying noise). */
  function attach(audioContext, destination) {
    ctx = audioContext;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.2;
    limiter.connect(destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0;
    musicBus.connect(limiter);
    fxBus = ctx.createGain();
    fxBus.gain.value = 0;
    // The effects have a limiter of their own, so a pile of them at once (a camp, a boost and a ring together) stays under the master's top.
    const fxLimiter = ctx.createDynamicsCompressor();
    fxLimiter.threshold.value = -12;
    fxLimiter.ratio.value = 8;
    fxLimiter.attack.value = 0.003;
    fxLimiter.release.value = 0.15;
    fxBus.connect(fxLimiter).connect(destination);
    const reverb = ctx.createConvolver();
    reverb.buffer = reverbTail(2.4);
    const echo = ctx.createDelay(1),
      echoBack = ctx.createGain(),
      echoTone = ctx.createBiquadFilter();
    echo.delayTime.value = (60 / TEMPO.base) * 0.75;
    echoBack.gain.value = 0.34;
    echoTone.type = 'lowpass';
    echoTone.frequency.value = 2400;
    echo.connect(echoTone).connect(echoBack).connect(echo);
    const send = (from, to, level) => {
      const g = ctx.createGain();
      g.gain.value = level;
      from.connect(g).connect(to);
    };
    const bus = (reverbLevel, echoLevel, out) => {
      const g = ctx.createGain();
      g.connect(out);
      if (reverbLevel) send(g, reverb, reverbLevel);
      if (echoLevel) send(g, echo, echoLevel);
      return g;
    };
    send(reverb, musicBus, 0.9);
    send(echoTone, musicBus, 0.8);
    padBus = bus(0.5, 0, musicBus);
    pluckBus = bus(0.35, 0.3, musicBus);
    drumBus = bus(0.08, 0, musicBus);
    // The effects share the music's reverb, but their dry sound goes out past the Music slider.
    const fxWet = ctx.createGain();
    fxWet.gain.value = 0.3;
    fxBus.connect(fxWet).connect(reverb);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let s = 90211;
    for (let i = 0; i < data.length; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      data[i] = s / 2147483648 - 1;
    }
  }
  // A stereo reverb tail of the given length (s): noise that dies away, darker towards the end.
  function reverbTail(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds),
      buf = ctx.createBuffer(2, len, ctx.sampleRate);
    let s = 4711;
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < len; i++) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        const k = i / len,
          white = s / 2147483648 - 1;
        last += (white - last) * (0.75 - 0.6 * k); // a one-pole lowpass that closes with time
        d[i] = last * Math.pow(1 - k, 2.6) * 0.5;
      }
    }
    return buf;
  }
  function ready() {
    if (ctx) return true;
    const ac = SW.audio?.ctx?.();
    if (!ac) return false;
    attach(ac, SW.audio.out());
    return true;
  }

  /* ---------- Instruments: each plays one note at audio time t into a bus ---------- */
  // Volume shape: up to vol in rise s, then dying away over life s.
  function shape(g, t, vol, rise, life) {
    g.gain.setValueAtTime(0.00001, t);
    g.gain.linearRampToValueAtTime(vol, t + rise);
    g.gain.exponentialRampToValueAtTime(0.00001, t + rise + life);
  }
  function osc(type, freq, t, stopAt, detune) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (detune) o.detune.value = detune;
    o.start(t);
    o.stop(stopAt);
    return o;
  }
  // Left to right, -1..1 (plain centre where the browser has no panner).
  function pan(node, where, out) {
    if (!ctx.createStereoPanner) return node.connect(out);
    const p = ctx.createStereoPanner();
    p.pan.value = where;
    return node.connect(p).connect(out);
  }
  // A soft held chord note: two triangles a few cents apart behind a lowpass that opens with the intensity. long in s.
  function pad(t, midi, long, vol, bright) {
    const g = ctx.createGain(),
      f = ctx.createBiquadFilter(),
      end = t + long + 2.2;
    f.type = 'lowpass';
    f.frequency.value = 500 + 1900 * bright;
    f.Q.value = 0.4;
    g.gain.setValueAtTime(0.00001, t);
    g.gain.linearRampToValueAtTime(vol, t + 1.1);
    g.gain.setTargetAtTime(vol * 0.7, t + 1.1, 1.5);
    g.gain.setTargetAtTime(0, t + long, 0.55);
    for (const cents of [-7, 7]) osc('triangle', hz(midi), t, end, cents).connect(f);
    f.connect(g);
    pan(g, ((midi % 5) - 2) * 0.22, padBus);
  }
  // A plucked string: a triangle with a sine an octave up, the lowpass closing as it rings.
  function pluck(t, midi, vol, bright, where = 0, bus = pluckBus) {
    const g = ctx.createGain(),
      f = ctx.createBiquadFilter(),
      life = 0.34 + 0.25 * bright,
      top = ctx.createGain();
    f.type = 'lowpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(1400 + 3600 * bright, t);
    f.frequency.exponentialRampToValueAtTime(500, t + life);
    shape(g, t, vol, 0.004, life);
    top.gain.value = 0.3;
    osc('triangle', hz(midi), t, t + life + 0.05).connect(f);
    osc('sine', hz(midi + 12), t, t + life + 0.05)
      .connect(top)
      .connect(f);
    f.connect(g);
    pan(g, where, bus);
  }
  // A bell: a sine whose pitch is shaken by a faster sine (FM), the shake dying before the note does. life in s.
  function bell(t, midi, vol, life = 1.1, bus = pluckBus, where = 0) {
    const f0 = hz(midi),
      g = ctx.createGain(),
      shake = ctx.createGain(),
      carrier = osc('sine', f0, t, t + life + 0.1);
    shake.gain.setValueAtTime(f0 * 1.6, t);
    shake.gain.exponentialRampToValueAtTime(f0 * 0.05, t + life * 0.6);
    osc('sine', f0 * 3.5, t, t + life + 0.1)
      .connect(shake)
      .connect(carrier.frequency);
    shape(g, t, vol, 0.003, life);
    carrier.connect(g);
    pan(g, where, bus);
  }
  function bass(t, midi, long, vol) {
    const g = ctx.createGain(),
      f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    shape(g, t, vol, 0.012, long);
    osc('triangle', hz(midi), t, t + long + 0.1).connect(f);
    osc('sine', hz(midi), t, t + long + 0.1).connect(f);
    f.connect(g).connect(drumBus);
  }
  function kick(t, vol, bus = drumBus) {
    const g = ctx.createGain(),
      o = osc('sine', 118, t, t + 0.3);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    shape(g, t, vol, 0.003, 0.24);
    o.connect(g).connect(bus);
  }
  // A burst of filtered noise: the filter runs from hz0 to hz1 over the life. Used for the shaker, the snap and every whoosh.
  function hiss(t, type, q, hz0, hz1, vol, rise, life, bus, where = 0) {
    const src = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain();
    src.buffer = noise;
    src.loop = true;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(hz0, t);
    f.frequency.exponentialRampToValueAtTime(hz1, t + rise + life);
    shape(g, t, vol, rise, life);
    src.connect(f).connect(g);
    pan(g, where, bus);
    src.start(t, (t * 0.37) % 1.5);
    src.stop(t + rise + life + 0.05);
  }

  /* ---------- The band: what sounds on each 16th ---------- */
  const chordAt = step => SONG[Math.floor(step / CHORD_STEPS) % SONG.length];
  // A new bell tune: 4 to 7 notes wandering the pentatonic scale, as [steps from now, scale index].
  function newTune() {
    const notes = [],
      count = 4 + Math.floor(random() * 4);
    let at = 0,
      i = 5 + Math.floor(random() * 4);
    for (let n = 0; n < count; n++) {
      notes.push([at, i]);
      at += random() < 0.35 ? 4 : random() < 0.6 ? 2 : 3;
      i += Math.round((random() - 0.45) * 4);
      i = Math.max(3, Math.min(12, i));
    }
    return notes;
  }
  function playStep(step, t) {
    const I = run.intensity,
      glow = run.mode === 'glow',
      inBar = step % 16,
      inChord = step % CHORD_STEPS,
      c = chordAt(step),
      rising = clamp01(run.lift / 3);
    if (inChord === 0) {
      run.key = run.keyNext;
      const long = (CHORD_STEPS * 60) / tempo() / 4;
      for (const tone of c.tones) pad(t, root() + tone, long, LEVEL.pad * (glow ? 1.3 : 1.1 - 0.4 * I), I);
      if (I >= LAYER.bass || glow) bass(t, root() - 12 + c.bass, long * 0.42, LEVEL.bass * (glow ? 0.6 : 1));
    }
    if (PLUCK_AT[inBar] <= (glow ? 0.3 : I + 0.15 * rising)) {
      const tone = c.tones[PLUCK_WALK[run.walk++ % PLUCK_WALK.length]],
        up = rising > 0.3 && run.walk % 2 ? 12 : 0; // in lift every other note jumps an octave: the music climbs with you
      pluck(t, root() + 12 + tone + up, LEVEL.pluck * (inBar % 4 ? 0.7 : 1), 0.25 + 0.6 * I, run.walk % 2 ? -0.35 : 0.35);
    }
    if (glow) return;
    if (I >= LAYER.bassBusy && (inBar === 6 || inBar === 10 || (inChord === 28 && I > 0.7)))
      bass(t, root() - 12 + c.bass + (inBar === 10 ? 7 : 0), 0.22, LEVEL.bass * 0.7);
    if (run.low && inBar % 2 === 0 && inBar % 4 !== 0) bass(t, root() - 12 + c.bass, 0.14, LEVEL.bass * 0.55); // short of daylight: the bass pulses
    const four = I >= LAYER.four || t < run.boostTill;
    if (I >= LAYER.kick && (inBar === 0 || inBar === 8 || (four && inBar % 4 === 0) || (I > 0.6 && inBar === 11))) kick(t, LEVEL.kick);
    if (I >= LAYER.snap && (inBar === 4 || inBar === 12)) {
      hiss(t, 'bandpass', 0.9, 1900, 1300, LEVEL.snap, 0.002, 0.13, drumBus);
      pluck(t, root() + 24 + c.tones[1], LEVEL.pluck * 0.35, 0.9, 0, drumBus);
    }
    if (I >= LAYER.shaker && (inBar % 2 === 0 || I > 0.75))
      hiss(t, 'highpass', 0.7, 7000, 6000, LEVEL.shaker * (inBar % 4 === 2 ? 1.5 : inBar % 2 ? 0.6 : 1), 0.002, 0.045, drumBus, 0.25);
    // A bell tune starts on some four-bar marks, more often as the run heats up.
    if (step % 64 === 0 && I >= LAYER.lead && random() < 0.45 + 0.4 * I) run.tune = { from: step, notes: newTune() };
    if (run.tune) {
      for (const [at, i] of run.tune.notes)
        if (run.tune.from + at === step) bell(t, root() + 12 + penta(i), LEVEL.bell, 1.2, pluckBus, 0.15);
      if (step > run.tune.from + 40) run.tune = null;
    }
    // In strong lift a few high bells sparkle on top.
    if (rising > 0.4 && inBar % 4 === 2 && random() < rising)
      bell(t, root() + 24 + penta(5 + Math.floor(random() * 5)), LEVEL.bell * 0.45 * rising, 0.7, pluckBus, random() * 1.2 - 0.6);
  }
  const tempo = () => TEMPO.base + TEMPO.extra * (run.mode === 'glow' ? -0.4 : run.intensity);
  // Schedule every step that starts within the next quarter second. Called by a timer, so the music keeps time when frames stutter.
  function pump() {
    if (!run.on || !ctx || document.hidden) return;
    const now = ctx.currentTime;
    settle(now);
    if (run.mode === 'hold') {
      if (now < run.holdTill) return;
      run.mode = 'glow';
      run.step = 0;
      run.next = now + 0.05;
    }
    if (run.next < now - 0.3) run.next = now + 0.05; // after a sleeping tab or a long hitch: pick up from now
    while (run.next < now + 0.25) {
      playStep(run.step, Math.max(run.next, now + 0.005));
      run.step++;
      run.next += 60 / tempo() / 4;
    }
  }
  /* The intensity follows its target (up in about 1.5 s, down in about 4 s), and the two buses follow the sliders.
     With no frame() for half a second (pause, menus) the target drops and the music plays on at LEVEL.paused. */
  function settle(now) {
    const m = mix(),
      away = run.mode === 'run' && now - run.lastFrame > 0.5,
      target = away ? 0.25 : run.target,
      dt = Math.min(0.3, Math.max(0, now - (settle.last || now)));
    settle.last = now;
    run.intensity += (target - run.intensity) * Math.min(1, dt / (target > run.intensity ? 1.5 : 4));
    if (away) run.lift = 0;
    const off = m.muted ? 0 : 1;
    musicBus.gain.setTargetAtTime(((off * LEVEL.music * m.music) / 42) * 0.5 * (away ? LEVEL.paused : 1), now, 0.25);
    fxBus.gain.setTargetAtTime((off * LEVEL.fx * m.gear) / 78, now, 0.05);
  }
  /* How hard the band plays, 0..1, from the run: it builds along the ridge and as daylight runs out, and jumps for a boost, a cliff
     hugged or strong lift. While daylight is short (sunLow(), or sun under 0.25, until it is back over 0.35) it stays high. */
  function mood(o) {
    const sun = o.sun === undefined ? 1 : clamp01(o.sun);
    if (sun < 0.25) run.low = true;
    else if (sun > 0.35) run.low = false; // daylight won back at a camp: the band relaxes again
    const base =
      0.3 + 0.3 * clamp01(o.progress) + 0.22 * (1 - sun) + 0.35 * clamp01(o.boost) + 0.15 * clamp01(o.cliff) + 0.1 * clamp01(o.lift / 4);
    return clamp01(Math.max(base, run.low ? 0.82 : 0));
  }

  /* ---------- What the mode calls ---------- */
  // Start the band in a mode ('run' or 'glow'). With no sound yet (no click so far) it waits and starts as soon as there is.
  function start(mode, seed) {
    run.on = true;
    run.want = mode;
    run.seed = (seed || 1) >>> 0 || 1;
    startTimer();
    if (!ready()) {
      run.mode = 'pending';
      return;
    }
    const now = ctx.currentTime;
    Object.assign(run, {
      mode,
      step: 0,
      next: now + 0.08,
      intensity: mode === 'run' ? 0.3 : 0.2,
      target: 0.3,
      lift: 0,
      low: false,
      lastFrame: now
    });
    Object.assign(run, { boostTill: 0, walk: 0, tune: null, key: 0, keyNext: 0, camps: 0 });
    musicBus.gain.cancelScheduledValues(now);
    settle(now);
    SW.music?.sync?.();
  }
  const begin = (o = {}) => start('run', o.seed);
  // The start screen: the calm music. titleEnd() stops it unless a run has begun since.
  const title = () => run.mode !== 'glow' && start('glow', Date.now());
  const titleEnd = () => run.mode !== 'run' && end();
  function startTimer() {
    if (!timer)
      timer = setInterval(() => {
        if (run.mode === 'pending' && ready()) start(run.want, run.seed);
        pump();
      }, 50);
  }
  function end() {
    run.on = false;
    run.mode = 'off';
    clearInterval(timer);
    timer = 0;
    if (ctx) {
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
    }
    SW.music?.sync?.();
  }
  function frame(o = {}) {
    if (!run.on || !ctx || run.mode !== 'run') return;
    run.lastFrame = ctx.currentTime;
    run.target = mood(o);
    run.lift = o.lift || 0;
    pump();
  }
  // True when an effect may sound now; t is a moment just ahead, so a burst of calls can't click.
  const live = () => ready() && !mix().muted && (settle(ctx.currentTime), true);
  const soon = () => ctx.currentTime + 0.012;

  /* A light picked up: a bell that climbs the scale with the streak (two octaves, then it stays on top with a fifth added), a pluck
     under it and a breath of sparkle. */
  function light(streak = 0) {
    if (!live()) return;
    const t = soon(),
      i = Math.min(10, Math.max(0, Math.floor(streak))),
      note = root() + 24 + penta(i);
    bell(t, note, 0.2, 0.7, fxBus, ((i % 3) - 1) * 0.3);
    pluck(t, note - 12, 0.13, 0.9, 0, fxBus);
    if (streak >= 10) bell(t + 0.05, note + 7, 0.1, 0.6, fxBus);
    hiss(t, 'highpass', 0.7, 6500, 9500, 0.035, 0.004, 0.12, fxBus);
  }
  function streakLost() {
    if (!live()) return;
    const t = soon();
    pluck(t, root() + 16, 0.11, 0.3, 0, fxBus);
    pluck(t + 0.09, root() + 9, 0.11, 0.2, 0, fxBus);
  }
  // Daylight won back: a quick run up the scale, longer the more you won.
  function sunGain(k = 0.5) {
    if (!live()) return;
    const t = soon(),
      count = 3 + Math.round(3 * clamp01(k));
    for (let n = 0; n < count; n++) bell(t + n * 0.055, root() + 24 + penta(n + 2), 0.09, 0.5, fxBus, -0.5 + n / count);
    hiss(t, 'bandpass', 0.8, 2500, 8000, 0.05, 0.12, 0.3, fxBus);
  }
  // A boost: air rushing up and past, a low thump, a rising pair of notes, and four bars of driving beat.
  function boost() {
    if (!live()) return;
    const t = soon();
    hiss(t, 'bandpass', 1.1, 350, 3800, 0.34, 0.22, 0.75, fxBus, -0.2);
    hiss(t + 0.05, 'highpass', 0.7, 3000, 9000, 0.09, 0.3, 0.6, fxBus, 0.3);
    kick(t, 0.5, fxBus);
    const c = chordAt(run.step);
    pluck(t, root() + 12 + c.tones[0], 0.14, 1, -0.3, fxBus);
    pluck(t + 0.09, root() + 12 + c.tones[2], 0.14, 1, 0.3, fxBus);
    pluck(t + 0.18, root() + 24 + c.tones[0], 0.16, 1, 0, fxBus);
    run.boostTill = t + (16 * 60) / tempo();
  }
  // Into lift under a cloud: three soft notes going up through the chord and a breath of rising air.
  function thermal() {
    if (!live()) return;
    const t = soon(),
      c = chordAt(run.step);
    [0, 2, 3].forEach((tone, n) => bell(t + n * 0.13, root() + 12 + c.tones[tone], 0.1, 1.3, fxBus, -0.4 + 0.4 * n));
    hiss(t, 'bandpass', 0.6, 500, 1900, 0.09, 0.5, 0.9, fxBus);
  }
  // A checkpoint: a bright fifth, low then high, with a small swell.
  function gate() {
    if (!live()) return;
    const t = soon();
    bell(t, root() + 24, 0.16, 0.9, fxBus, -0.25);
    bell(t + 0.11, root() + 31, 0.18, 1.3, fxBus, 0.25);
    pluck(t, root() + 12, 0.14, 1, 0, fxBus);
    hiss(t, 'highpass', 0.7, 4000, 9000, 0.05, 0.25, 0.5, fxBus);
  }
  function nearMiss() {
    if (!live()) return;
    const t = soon(),
      side = run.walk % 2 ? -0.7 : 0.7;
    hiss(t, 'bandpass', 2.2, 2600, 500, 0.3, 0.05, 0.3, fxBus, side);
    kick(t + 0.03, 0.22, fxBus);
  }
  // A bump on rock or a tree: a short dull knock, then a fizz of sparks (a few bright ticks dying away). No note, so it never sounds like a score.
  function scrape() {
    if (!live()) return;
    const t = soon(),
      side = run.walk % 2 ? -0.5 : 0.5;
    hiss(t, 'lowpass', 1.2, 520, 140, 0.4, 0.004, 0.16, fxBus, side);
    kick(t, 0.3, fxBus);
    hiss(t + 0.02, 'highpass', 0.8, 5200, 8500, 0.09, 0.01, 0.32, fxBus, side);
    for (let n = 0; n < 5; n++)
      hiss(
        t + 0.05 + n * 0.045 + 0.02 * random(),
        'bandpass',
        6,
        5000 + 3500 * random(),
        4000,
        0.07 * (1 - n / 6),
        0.002,
        0.04,
        fxBus,
        side
      );
  }
  // Daylight is short: two warm falling notes, and from now the band plays tight (see mood()).
  function sunLow() {
    run.low = true;
    if (!live()) return;
    const t = soon();
    for (const [at, note] of [
      [0, root() + 9],
      [0.32, root() + 4]
    ]) {
      // prettier-ignore
      pad(t + at, note, 0.5, 0.11, 0.5);
      bell(t + at, note + 12, 0.07, 1.2, fxBus);
    }
    kick(t, 0.3, fxBus);
    kick(t + 0.32, 0.3, fxBus);
  }
  function countdown(n) {
    if (!live()) return;
    const t = soon();
    if (n > 0) return pluck(t, root() + 12, 0.2, 0.5, 0, fxBus);
    pluck(t, root() + 24, 0.22, 1, 0, fxBus);
    bell(t, root() + 24, 0.14, 1, fxBus);
    hiss(t, 'bandpass', 1, 600, 3000, 0.16, 0.1, 0.5, fxBus);
  }
  // The band stops; after gap s the calm afterglow starts.
  function finish(gap) {
    if (!run.on) return;
    run.mode = 'hold';
    run.holdTill = ctx.currentTime + gap;
    run.tune = null;
    run.low = false;
    run.lift = 0;
    run.target = run.intensity = 0.2;
  }
  // The Point reached: a run up the D chord, a note more for each medal, into a long open chord.
  function win(medal = 0) {
    if (!live()) return void (ctx && finish(5));
    const t = soon() + 0.05,
      up = [0, 4, 7, 12, 14, 16, 19].concat([24, 26, 28].slice(0, Math.max(0, Math.min(3, medal))));
    up.forEach((note, n) => {
      pluck(t + n * 0.085, root() + 12 + note, 0.16, 1, n % 2 ? 0.3 : -0.3, fxBus);
      bell(t + n * 0.085, root() + 12 + note, 0.08, 0.9, fxBus);
    });
    const land = t + up.length * 0.085;
    for (const note of [0, 7, 12, 16, 19, 26]) pad(land, root() + note, 2.6, 0.06, 0.9);
    bell(land, root() + 36, 0.13, 2.4, fxBus);
    kick(land, 0.5, fxBus);
    hiss(land - 0.5, 'highpass', 0.7, 3000, 9000, 0.1, 0.5, 1.6, fxBus);
    finish(land - ctx.currentTime + 4.5);
  }
  // The sun set first: three bells falling into a soft B minor.
  function lose() {
    if (!live()) return void (ctx && finish(5));
    const t = soon() + 0.05;
    [19, 16, 14].forEach((note, n) => bell(t + n * 0.3, root() + 12 + note, 0.12, 1.5, fxBus));
    for (const note of [-3, 4, 9, 12]) pad(t + 0.9, root() + note, 2.4, 0.06, 0.25);
    hiss(t, 'lowpass', 0.7, 1400, 200, 0.12, 0.3, 1.6, fxBus);
    finish(5.5);
  }
  /* A ring flown: n is its place in the chain (0..3), each a step higher; the last one closes the chain with a full chord. */
  function ring(n = 0, last = false) {
    if (!live()) return;
    const t = soon(),
      c = chordAt(run.step),
      tone = c.tones[Math.min(3, Math.max(0, Math.floor(n)))];
    bell(t, root() + 24 + tone, 0.17, 1, fxBus, -0.3 + 0.2 * n);
    pluck(t, root() + 12 + tone, 0.15, 1, 0, fxBus);
    hiss(t, 'bandpass', 3, 900, 5200, 0.16, 0.03, 0.22, fxBus);
    if (!last) return;
    c.tones.forEach((x, i) => bell(t + 0.07 + i * 0.05, root() + 24 + x, 0.11, 1.5, fxBus, -0.5 + i / 3));
    kick(t + 0.07, 0.35, fxBus);
    hiss(t + 0.07, 'highpass', 0.7, 4000, 9500, 0.07, 0.2, 0.6, fxBus);
  }
  // Thrown up by an updraft burst: a deep push of air and three quick notes leaping up.
  function burst() {
    if (!live()) return;
    const t = soon();
    hiss(t, 'lowpass', 1.5, 180, 2600, 0.4, 0.12, 0.55, fxBus);
    kick(t, 0.45, fxBus);
    [0, 7, 12].forEach((note, n) => pluck(t + 0.04 + n * 0.06, root() + 12 + note, 0.14, 1, 0, fxBus));
  }
  // Topped out under the cloud: a bright rising run that hangs in the air.
  function thermalTop() {
    if (!live()) return;
    const t = soon();
    [5, 6, 7, 8, 10].forEach((i, n) => bell(t + n * 0.07, root() + 12 + penta(i), 0.11, n === 4 ? 2 : 0.8, fxBus, -0.5 + n / 4));
    hiss(t, 'highpass', 0.7, 2500, 9000, 0.07, 0.4, 0.9, fxBus);
  }
  /* A camp reached, the biggest "well done" inside a run: a short fanfare (two steps up and a leap), a held chord under it, and from
     the next chord the whole band plays a step higher (KEYS, by the number of camps so far). */
  const KEYS = [0, 2, 4, 5, 7];
  function camp() {
    run.camps++;
    run.keyNext = KEYS[run.camps % KEYS.length];
    run.low = false;
    if (!live()) return;
    const t = soon(),
      k = D3 + run.keyNext; // already in the new key, so it leads the band there
    for (const [at, note, life] of [
      [0, 12, 0.3],
      [0.14, 14, 0.3],
      [0.28, 16, 0.3],
      [0.46, 19, 1.6],
      [0.46, 24, 1.8]
    ]) {
      // prettier-ignore
      pluck(t + at, k + note, 0.2, 1, 0, fxBus);
      bell(t + at, k + note + 12, 0.1, life + 0.4, fxBus, at - 0.25);
    }
    for (const note of [0, 7, 12, 16]) pad(t + 0.46, k + note, 1.4, 0.07, 0.9);
    kick(t, 0.4, fxBus);
    kick(t + 0.46, 0.5, fxBus);
    hiss(t + 0.1, 'highpass', 0.7, 3000, 9500, 0.09, 0.36, 1.2, fxBus);
    run.boostTill = t + (8 * 60) / tempo();
  }
  // A boost is ready: two quick bright notes, a fourth apart, that cut through without looking.
  function flowFull() {
    if (!live()) return;
    const t = soon();
    pluck(t, root() + 31, 0.2, 1, -0.4, fxBus);
    pluck(t + 0.08, root() + 36, 0.22, 1, 0.4, fxBus);
    bell(t + 0.08, root() + 36, 0.1, 0.8, fxBus);
  }
  function boostEnd() {
    if (!live()) return;
    hiss(soon(), 'bandpass', 1, 2600, 500, 0.12, 0.05, 0.5, fxBus);
    run.boostTill = 0;
  }
  // The rescue gust: a big breath of air scooping up, and a rising fifth.
  function secondWind() {
    if (!live()) return;
    const t = soon();
    hiss(t, 'bandpass', 0.8, 250, 3200, 0.42, 0.4, 0.9, fxBus);
    kick(t + 0.1, 0.4, fxBus);
    [0, 7, 12, 19].forEach((note, n) => bell(t + 0.15 + n * 0.09, root() + 12 + note, 0.12, 1.2, fxBus, -0.4 + 0.27 * n));
  }
  // The sun is down: two low bells, the beat and bass drop out, and the calm music carries the last glide.
  function sunset() {
    if (run.on && ctx) {
      Object.assign(run, { mode: 'glow', low: false, lift: 0, tune: null, boostTill: 0 });
      run.target = run.intensity = 0.2;
    }
    if (!live()) return;
    const t = soon();
    bell(t, root() + 9, 0.14, 2.4, fxBus);
    bell(t + 0.5, root() + 4, 0.14, 3, fxBus);
    hiss(t, 'lowpass', 0.7, 1800, 220, 0.12, 0.4, 2, fxBus);
  }
  // A new glider or course opened: a little turn of five notes ending high, like a music box.
  function unlock() {
    if (!live()) return;
    const t = soon();
    [7, 9, 12, 16, 19].forEach((note, n) => bell(t + n * 0.1, root() + 24 + note, 0.12, n === 4 ? 1.8 : 0.6, fxBus, n % 2 ? 0.4 : -0.4));
  }
  // A plain end on the ground: a low thud (harder for a crash) under the falling end.
  function land(hard) {
    if (live()) {
      kick(soon(), hard ? 0.6 : 0.3, fxBus);
      hiss(soon(), 'lowpass', 0.8, hard ? 2400 : 900, 150, hard ? 0.4 : 0.15, 0.01, 0.4, fxBus);
    }
    lose();
  }
  // The end of a run, by the mode's reason; medal as in win().
  function result(kind, medal) {
    if (kind === 'summit') win(medal);
    else if (kind === 'sunset') lose();
    else land(kind === 'crashed');
  }
  function tap() {
    if (!live()) return;
    pluck(soon(), root() + 24 + penta(Math.floor(random() * 3)), 0.12, 0.6, 0, fxBus);
  }

  return {
    get on() {
      return run.on;
    },
    begin,
    end,
    title,
    titleEnd,
    frame,
    light,
    streakLost,
    sunGain,
    boost,
    thermal,
    gate,
    nearMiss,
    scrape,
    sunLow,
    countdown,
    win,
    lose,
    tap,
    ring,
    burst,
    thermalTop,
    camp,
    flowFull,
    boostEnd,
    secondWind,
    sunset,
    chainBreak: streakLost,
    unlock,
    result,
    count: countdown,
    // For the test and the listening page: the band's state, and a way to play into another audio context.
    state: () => ({ on: run.on, mode: run.mode, step: run.step, intensity: run.intensity, target: run.target, low: run.low }),
    attach,
    pump
  };
})();
