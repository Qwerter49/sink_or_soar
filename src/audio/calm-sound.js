/* The calm mode's own soundscape, music and sound effects, all made in code (WebAudio oscillators and noise), so there are no sound
   files and nothing to license. Three parts:
   - the place: birdsong near trees, a stream near water, crickets toward evening, a soft breath of air in lift;
   - the music: quiet background music that never loops. It moves between two kinds of passage: single soft piano notes over a warm
     chord with room to breathe, and a flowing passage where a soft plucked pattern carries a slow piano tune. No drums;
   - the effects: quiet, tuned to the music, never a warning.
   Classic script: defines SW.calmSound. Nothing here runs or sounds until begin() or title() is called, so other modes are unchanged.
   Uses: audio/sound-engine.js (SW.audio.ctx, SW.audio.out), audio/feedback.js (SW.feedback.mix: the Music, Wind and Gear sliders).
   Used by: the calm mode (the calls below), audio/music.js (SW.calmSound.on rests the recorded "air" track),
     src/dev/calm-sound.html (a page to hear it all), tests/calm-sound.cjs.

   How the mode uses it. Every call is safe at any time: before the first click, when muted, and in any order.
     begin({ seed, hour })  a flight starts. seed (any number) picks the notes; hour is the time of day (24 h), 10 if left out.
     end()                  leaving the mode: everything fades and the normal music comes back.
     title() / titleEnd()   the same music and place under the start screen; titleEnd() stops it unless a flight has begun.
     frame(o)               each frame while flying. All fields are optional:
                              dt      s, the frame time
                              height  m above the ground (birds, crickets and the stream fade with height)
                              lift    m/s the air is rising where you are
                              speed   m/s
                              trees   0..1 how near trees are (left out: taken from the height)
                              water   0..1 how near a stream or lake is
                              hour    time of day, 24 h (birds by day, crickets from about 18:30, quiet at night)
                              climb   0..1 how far up the current climb is (the climbing music rises with it)
                              home    0..1 how near the landing field is (the harmony comes home as you close in)
     collect(n)             something picked up or reached; n = 0, 1, 2 ... climbs the scale
     goal()                 a target or checkpoint reached
     thermal()              entered lift
     climbStart()           a climb begins: the music blooms into a slow rising pattern for as long as it lasts
     climbEnd(topped)       the climb is over; topped = it went all the way up, which gets a bright last chord
     reach()                the landing field comes within reach: three clear notes, heard without looking
     plan()                 the look-around begins (circling at the top of a climb, choosing where to go, no hurry): the music
                            thins to a chord that comes and goes, and waits
     aim()                  the player looks at another target: a very soft tick
     go()                   the player commits to a target: the music sets off again
     sight(n)               a sight worth seeing is found (n = 0, 1, 2 ... counts up through the day)
     page()                 the journal page opens
     arrive(quality)        the end of a leg, quality 0..1 (1 = touched down on the spot): brighter the better, never a failure
     breeze()               came down short and a breeze carries you back up
     legIntro(n)            the flyover that opens leg n (1, 2, 3 ...): each leg has its own key, so the day keeps changing
     setOff()               the player takes over after a flyover
     dayDone()              the end of the whole day: the closing phrase and a last bright run
     land(quality)          touched down; quality 0..1 makes it brighter
     done()                 a flight is over: a slow closing phrase, and no new music until begin(), legIntro() or setOff()
     unlock()               something new opened
     tap()                  a button in the mode's own menus

   To change the feel: LEVEL (linear gains: how loud each part is), PACE (seconds between notes and between phrases), CHORDS and
   NEXT (the harmony and which chord may follow which), BIRDS (the calls). Keep everything well under the air's own sound.
*/
'use strict';
SW.calmSound = (() => {
  /* ---------- Tuning ---------- */
  // Linear gains. music, place and fx are the three buses (Music, Wind and Gear sliders); the rest are single sounds within them.
  const LEVEL = {
    music: 1,
    place: 1,
    fx: 0.9,
    piano: 0.085,
    guitar: 0.05,
    bass: 0.05,
    pad: 0.012,
    bird: 0.03,
    cricket: 0.006,
    stream: 0.03,
    air: 0.028
  };
  // Seconds: between two notes of a phrase, the silence after a phrase, and how long a chord swells in, holds and goes.
  const PACE = { note: [0.7, 2.1], rest: [2, 5], swell: 4, hold: 5, fade: 5 };
  /* Chords in semitones above C3 (MIDI 48): the notes the piano may take, and the bass. All from C major, so nothing clashes.
     NEXT lists which chords may follow each one; the music walks through them at random and never loops. */
  const C3 = 48;
  const CHORDS = {
    C: { bass: 0, tones: [12, 16, 19, 23, 26] },
    Am: { bass: -3, tones: [9, 12, 16, 19, 23] },
    F: { bass: -7, tones: [5, 9, 12, 16, 19] },
    G: { bass: -5, tones: [7, 12, 14, 16, 21] },
    Em: { bass: -8, tones: [4, 7, 11, 14, 19] },
    Dm: { bass: -10, tones: [2, 5, 9, 12, 16] }
  };
  const NEXT = { C: ['Am', 'F', 'Em'], Am: ['F', 'Dm', 'C'], F: ['C', 'G', 'Dm'], G: ['C', 'Am', 'Em'], Em: ['F', 'Am'], Dm: ['G', 'F'] };
  // C major pentatonic (C D E G A) for the effects: every note of it sits well on every chord above.
  const PENTA = [0, 2, 4, 7, 9];
  const penta = i => PENTA[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);
  /* Bird calls: each a list of whistles [start s, from Hz, to Hz, long s]. Played at a random pitch (x 0.85..1.2) from a random side.
     None is a real species' call note for note; they are the shapes small songbirds make: a falling whistle, two notes, a trill, a rise. */
  const BIRDS = [
    [[0, 4200, 2900, 0.16], [0.24, 4100, 2800, 0.16], [0.48, 4000, 2700, 0.2]], // prettier-ignore
    [[0, 3300, 3350, 0.22], [0.3, 2600, 2550, 0.32]], // prettier-ignore
    [[0, 5200, 4700, 0.05], [0.08, 5200, 4700, 0.05], [0.16, 5200, 4700, 0.05], [0.24, 5200, 4700, 0.05], [0.32, 5300, 4300, 0.09]], // prettier-ignore
    [[0, 2400, 3600, 0.12], [0.16, 3600, 3500, 0.2], [0.42, 2500, 3700, 0.12], [0.58, 3700, 3600, 0.24]], // prettier-ignore
    [[0, 3000, 4400, 0.3]]
  ];

  /* ---------- State ---------- */
  let ctx = null,
    musicBus,
    placeBus,
    fxBus,
    noise,
    stream,
    air,
    timer = 0;
  const run = {
    on: false,
    mode: 'off', // 'play' while it sounds, 'pending' while waiting for the first click
    seed: 1,
    chord: 'C',
    nextPhrase: 0,
    nextBird: 0,
    nextCricket: 0,
    closing: false, // done() was called: no new phrases until begin() or title()
    hour: 10,
    height: 60,
    lift: 0,
    trees: -1, // -1: not given, taken from the height
    water: 0,
    home: 0,
    key: 0, // semitones above C, from LEG_KEYS
    flowShape: 0, // which of FLOW.shapes this flowing passage uses
    flowGap: 0.47, // s between its steps
    planning: false, // plan() was called: only the chord, until go()
    section: 'sparse', // 'sparse': single phrases; 'flow': the plucked pattern with a tune (see flowNotes)
    sectionLeft: 2, // phrases left in a sparse passage, or bars left in a flowing one
    flowAt: 0, // audio time of the next step of the flowing passage
    flowStep: 0,
    tuneNote: 2, // where the piano's tune is in the chord
    climb: 0,
    climbing: false,
    climbAt: 0, // audio time of the next note of the climbing pattern
    climbNote: 0
  };
  // The music's own random numbers, so the same seed gives the same notes and the simulation's numbers are left alone.
  function random() {
    run.seed = (Math.imul(run.seed, 1664525) + 1013904223) >>> 0;
    return run.seed / 4294967296;
  }
  const between = ([a, b]) => a + (b - a) * random();
  const clamp01 = x => Math.max(0, Math.min(1, x || 0));
  /* The key of each leg, in semitones above C: the whole day's music and effects move with it, so every leg has its own colour and
     a long day does not tire (C, F, E flat, B flat, D, and home to C for the last leg). legIntro(n) sets it. */
  const LEG_KEYS = [0, 5, 3, -2, 2, 0];
  const root = () => C3 + run.key;
  const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);
  const mix = () => SW.feedback?.mix || { music: 42, wind: 85, gear: 78, muted: false };
  // How much of the day's sounds there is at this hour: birds 0..1 (dawn chorus to dusk), crickets 0..1 (evening and night).
  const birdsAt = hour => clamp01((hour - 5) / 1.5) * clamp01((20.5 - hour) / 1.5);
  const cricketsAt = hour => Math.max(clamp01((hour - 18.5) / 1.5), clamp01((5.5 - hour) / 1.5));
  // How much of the ground's sounds reach the pilot: all of it low down, none from about 250 m up.
  const nearGround = () => clamp01(1 - run.height / 250);

  /* ---------- The sound graph ----------
     Three buses into the game's master, sharing one long soft reverb (made here from decaying noise). The stream and the air in lift
     are two noise layers that always run at zero volume and are turned up by frame(). */
  function attach(audioContext, destination) {
    ctx = audioContext;
    const reverb = ctx.createConvolver(),
      wet = ctx.createGain();
    reverb.buffer = reverbTail(3.6);
    wet.gain.value = 0.9;
    reverb.connect(wet).connect(destination);
    const bus = send => {
      const g = ctx.createGain(),
        s = ctx.createGain();
      g.gain.value = 0;
      s.gain.value = send;
      g.connect(destination);
      g.connect(s).connect(reverb);
      return g;
    };
    musicBus = bus(0.55);
    placeBus = bus(0.35);
    fxBus = bus(0.45);
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let s = 60013;
    for (let i = 0; i < data.length; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      data[i] = s / 2147483648 - 1;
    }
    stream = noiseLayer('bandpass', 1700, 0.6);
    air = noiseLayer('bandpass', 520, 0.7);
    // The stream babbles: two slow wobbles of its filter that never line up.
    for (const [rate, depth] of [
      [0.31, 420],
      [0.83, 260]
    ]) {
      // prettier-ignore
      const o = ctx.createOscillator(),
        g = ctx.createGain();
      o.frequency.value = rate;
      g.gain.value = depth;
      o.connect(g).connect(stream.f.frequency);
      o.start();
    }
  }
  function noiseLayer(type, freq, q) {
    const src = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain();
    src.buffer = noise;
    src.loop = true;
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.value = 0;
    src.connect(f).connect(g).connect(placeBus);
    src.start();
    return { f, g };
  }
  // A stereo reverb tail of the given length (s): noise that dies away, darker towards the end.
  function reverbTail(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds),
      buf = ctx.createBuffer(2, len, ctx.sampleRate);
    let s = 8123;
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < len; i++) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        const k = i / len;
        last += (s / 2147483648 - 1 - last) * (0.6 - 0.5 * k); // a one-pole lowpass that closes with time
        d[i] = last * Math.pow(1 - k, 3) * 0.45;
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

  /* ---------- Instruments: each plays one sound at audio time t into a bus ---------- */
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
    p.pan.value = Math.max(-1, Math.min(1, where));
    return node.connect(p).connect(out);
  }
  // Volume shape: up to vol in rise s, then dying away over life s.
  function shape(g, t, vol, rise, life) {
    g.gain.setValueAtTime(0.00001, t);
    g.gain.linearRampToValueAtTime(vol, t + rise);
    g.gain.exponentialRampToValueAtTime(0.00001, t + rise + life);
  }
  // A soft piano note, as if with the felt down: two sines a hair apart, an octave above it quietly, and a lowpass that closes as it rings.
  function piano(t, midi, vol, bus = musicBus, where = 0) {
    const g = ctx.createGain(),
      f = ctx.createBiquadFilter(),
      top = ctx.createGain(),
      life = 4.2 - 0.03 * (midi - 60),
      end = t + life + 0.1;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(2200, t);
    f.frequency.exponentialRampToValueAtTime(600, t + 1.2);
    top.gain.value = 0.22;
    shape(g, t, vol, 0.008, life);
    for (const cents of [-3, 3]) osc('sine', hz(midi), t, end, cents).connect(f);
    osc('triangle', hz(midi + 12), t, end)
      .connect(top)
      .connect(f);
    f.connect(g);
    pan(g, where, bus);
  }
  // A soft plucked string, like a nylon guitar far off: a triangle behind a lowpass that closes fast.
  function guitar(t, midi, vol, where = 0) {
    const g = ctx.createGain(),
      f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1800, t);
    f.frequency.exponentialRampToValueAtTime(420, t + 0.5);
    shape(g, t, vol, 0.005, 1.5);
    osc('triangle', hz(midi), t, t + 1.6).connect(f);
    f.connect(g);
    pan(g, where, musicBus);
  }
  // A low soft note under a bar: a sine that swells a little and goes. long in s.
  function bass(t, midi, long) {
    const g = ctx.createGain();
    shape(g, t, LEVEL.bass, 0.06, long);
    osc('sine', hz(midi), t, t + long + 0.1).connect(g);
    g.connect(musicBus);
  }
  // A thumb piano (kalimba) note for the effects: a sine with a short bright tick on top.
  function kalimba(t, midi, vol, where = 0, life = 1.1) {
    const g = ctx.createGain(),
      tick = ctx.createGain();
    shape(g, t, vol, 0.004, life);
    shape(tick, t, 0.35, 0.002, 0.05);
    osc('sine', hz(midi), t, t + life + 0.05).connect(g);
    osc('sine', hz(midi) * 5.4, t, t + 0.08)
      .connect(tick)
      .connect(g);
    pan(g, where, fxBus);
  }
  // A held chord note that swells in and goes: two triangles a few cents apart behind a low lowpass.
  function pad(t, midi, vol, swell, hold, fade, bus = musicBus) {
    const g = ctx.createGain(),
      f = ctx.createBiquadFilter(),
      end = t + swell + hold + fade * 4;
    f.type = 'lowpass';
    f.frequency.value = 650;
    f.Q.value = 0.3;
    g.gain.setValueAtTime(0.00001, t);
    g.gain.linearRampToValueAtTime(vol, t + swell);
    g.gain.setTargetAtTime(0, t + swell + hold, fade / 2.5);
    for (const cents of [-6, 6]) osc('triangle', hz(midi), t, end, cents).connect(f);
    f.connect(g);
    pan(g, ((midi % 5) - 2) * 0.2, bus);
  }
  // One whistle of a bird: a sine sliding from hz0 to hz1.
  function whistle(t, hz0, hz1, long, vol, where) {
    const g = ctx.createGain(),
      o = osc('sine', hz0, t, t + long + 0.03);
    o.frequency.exponentialRampToValueAtTime(hz1, t + long);
    g.gain.setValueAtTime(0.00001, t);
    g.gain.linearRampToValueAtTime(vol, t + long * 0.25);
    g.gain.linearRampToValueAtTime(vol * 0.7, t + long * 0.7);
    g.gain.linearRampToValueAtTime(0.00001, t + long);
    o.connect(g);
    pan(g, where, placeBus);
  }
  // A burst of filtered noise: the filter runs from hz0 to hz1 over the life.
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
    src.start(t, (t * 0.41) % 2);
    src.stop(t + rise + life + 0.05);
  }

  /* ---------- The music: one phrase at a time ----------
     A phrase is a chord that swells in and goes, and a few piano notes from it. In lift there are more notes and they climb; in the
     evening they sit lower and come slower. One phrase in five is the chord alone. */
  function phrase(t) {
    nextChord();
    const c = CHORDS[run.chord],
      rising = clamp01(run.lift / 2.5),
      evening = run.hour >= 19 || run.hour < 6,
      slow = evening ? 1.35 : 1;
    for (const tone of [c.bass + 12, c.tones[1] - 12, c.tones[2] - 12, c.tones[3] - 12])
      pad(t, root() + tone, LEVEL.pad, PACE.swell, PACE.hold, PACE.fade);
    let at = t + 1.2 + random(),
      count = random() < 0.2 ? 0 : 3 + Math.floor(random() * 3) + Math.round(2 * rising),
      i = Math.floor(random() * 3);
    for (let n = 0; n < count; n++) {
      const tone = c.tones[i % c.tones.length] + 12 * Math.floor(i / c.tones.length) - (evening ? 12 : 0);
      piano(at, root() + 12 + tone, LEVEL.piano * (0.7 + 0.3 * random()), musicBus, random() * 0.6 - 0.3);
      at += between(PACE.note) * slow * (1 - 0.3 * rising);
      i = rising > 0.4 || random() < 0.6 ? i + 1 : Math.max(0, i - 1 - Math.floor(random() * 2));
      i = Math.min(7, i);
    }
    run.nextPhrase = Math.max(at, t + PACE.swell + PACE.hold) + between(PACE.rest) * slow;
    // After two or three phrases the music moves into a flowing passage of four to eight bars.
    if (--run.sectionLeft <= 0) startFlow(run.nextPhrase - 1, 4 + Math.floor(random() * 5));
  }
  /* The flowing passage: a bar is eight even steps (FLOW.gap s apart, drawn for each passage, slower in the evening) on one chord. A soft plucked string
     rocks through the chord (one of FLOW.shapes), a low note opens each bar, and the piano plays a slow tune on a few of the steps: it moves
     by one or two notes of the chord at a time, so it sings rather than jumps. Then the music goes back to single phrases. */
  const FLOW = {
    gap: [0.42, 0.53],
    shapes: [
      [0, 2, 1, 2, 3, 2, 1, 2],
      [0, 1, 2, 3, 4, 3, 2, 1],
      [0, 2, 3, 2, 0, 2, 4, 2],
      [0, 3, 2, 1, 0, 3, 2, 4]
    ],
    tuneAt: [0, 3, 4, 6]
  };
  // Begin a flowing passage of so many bars at audio time t. Each one draws its own pattern and pace, so no two sound alike.
  function startFlow(t, bars) {
    Object.assign(run, { section: 'flow', sectionLeft: bars, flowAt: t, flowStep: 0 });
    run.flowShape = Math.floor(random() * FLOW.shapes.length);
    run.flowGap = between(FLOW.gap);
  }
  function flowNotes(now) {
    const gap = run.flowGap * (run.hour >= 19 || run.hour < 6 ? 1.15 : 1);
    while (run.flowAt < now + 0.35) {
      const t = Math.max(run.flowAt, now + 0.02),
        inBar = run.flowStep % 8;
      if (inBar === 0) {
        if (run.sectionLeft-- <= 0) {
          Object.assign(run, { section: 'sparse', sectionLeft: 2 + Math.floor(random() * 2), nextPhrase: t + between(PACE.rest) });
          piano(t, root() + 12 + CHORDS[run.chord].tones[0], LEVEL.piano * 0.8); // the passage comes to rest on the chord's own note
          return;
        }
        nextChord();
        const c = CHORDS[run.chord];
        for (const tone of [c.bass + 12, c.tones[1] - 12, c.tones[2] - 12]) pad(t, root() + tone, LEVEL.pad, 1.2, gap * 8 - 2, 2.5);
        bass(t, root() + c.bass, gap * 6);
        run.tuneNote = Math.max(1, Math.min(6, run.tuneNote + Math.round(random() * 2 - 1)));
      }
      const c = CHORDS[run.chord];
      guitar(t, root() + c.tones[FLOW.shapes[run.flowShape][inBar]], LEVEL.guitar * (inBar % 4 ? 0.7 : 1), inBar % 2 ? 0.35 : -0.35);
      if (FLOW.tuneAt.includes(inBar) && random() < (inBar ? 0.55 : 0.85)) {
        const i = run.tuneNote;
        piano(
          t,
          root() + 12 + c.tones[i % c.tones.length] + 12 * Math.floor(i / c.tones.length),
          LEVEL.piano * (0.65 + 0.3 * random()),
          musicBus,
          0.1
        );
        run.tuneNote = Math.max(1, Math.min(7, i + (random() < 0.5 ? 1 : -1) * (random() < 0.75 ? 1 : 2)));
      }
      run.flowStep++;
      run.flowAt += gap;
    }
  }
  // Walk on to a chord that may follow this one. Close to the landing field the walk comes home: C or F.
  function nextChord() {
    const options = run.home > 0.6 ? (run.chord === 'C' ? ['F'] : ['C']) : NEXT[run.chord];
    run.chord = options[Math.floor(random() * options.length)];
  }
  /* The climb: while circling up, a slow even pattern of piano notes (CLIMB.gap s apart) rocks up through the chord, and the whole
     pattern sits higher the further up the climb is. A new chord swells in every CLIMB.bar notes. Phrases wait until it is over. */
  const CLIMB = { gap: 0.46, bar: 12, shape: [0, 1, 2, 1, 2, 3] };
  function climbNotes(now) {
    while (run.climbAt < now + 0.35) {
      const t = Math.max(run.climbAt, now + 0.02),
        n = run.climbNote++;
      if (n % CLIMB.bar === 0) {
        if (n) nextChord();
        const c = CHORDS[run.chord];
        for (const tone of [c.bass + 12, c.tones[1] - 12, c.tones[2] - 12, c.tones[3] - 12])
          pad(t, root() + tone, LEVEL.pad * 1.2, 1.5, CLIMB.gap * CLIMB.bar - 2.5, 3);
      }
      const c = CHORDS[run.chord],
        i = CLIMB.shape[n % CLIMB.shape.length] + Math.round(4 * clamp01(run.climb)),
        tone = c.tones[i % c.tones.length] + 12 * Math.floor(i / c.tones.length);
      piano(t, root() + 12 + tone, LEVEL.piano * (n % 3 ? 0.6 : 0.85), musicBus, n % 2 ? 0.3 : -0.3);
      run.climbAt += CLIMB.gap;
    }
    run.nextPhrase = run.climbAt + 4;
    Object.assign(run, { section: 'sparse', sectionLeft: 1 }); // after a climb: one phrase, then a flowing passage
  }
  // While the player looks around: the chord swells in and goes, about every nine seconds, with one quiet high note. Nothing else.
  function waitChord(now) {
    if (now < run.nextPhrase) return;
    nextChord();
    const c = CHORDS[run.chord];
    for (const tone of [c.bass + 12, c.tones[1] - 12, c.tones[2] - 12, c.tones[3] - 12])
      pad(now + 0.1, root() + tone, LEVEL.pad * 1.2, 3, 3, 4);
    piano(now + 2.5 + 2 * random(), root() + 24 + c.tones[Math.floor(random() * 3)], LEVEL.piano * 0.5, musicBus, random() * 0.6 - 0.3);
    run.nextPhrase = now + 8 + 3 * random();
  }
  /* ---------- The place ---------- */
  // One bird call, from one side, at its own pitch.
  function bird(t, loud) {
    const call = BIRDS[Math.floor(random() * BIRDS.length)],
      pitch = 0.85 + 0.35 * random(),
      where = random() * 1.8 - 0.9,
      times = random() < 0.3 ? 2 : 1; // now and then it says it twice
    let longest = 0;
    for (const [start, , , long] of call) longest = Math.max(longest, start + long);
    for (let k = 0; k < times; k++)
      for (const [start, from, to, long] of call)
        whistle(t + k * (longest + 0.25) + start, from * pitch, to * pitch, long, LEVEL.bird * loud, where);
  }
  // One cricket chirp: three short pulses of a high note.
  function cricket(t, loud) {
    const where = random() * 1.6 - 0.8,
      note = 4300 + 500 * random();
    for (let k = 0; k < 3; k++) whistle(t + k * 0.045, note, note, 0.03, LEVEL.cricket * loud, where);
  }
  // Called by the timer: start whatever is due, and let the buses follow the sliders.
  function pump() {
    if (!run.on || !ctx || run.mode !== 'play' || document.hidden) return;
    const now = ctx.currentTime,
      m = mix(),
      off = m.muted ? 0 : 1;
    musicBus.gain.setTargetAtTime((off * LEVEL.music * m.music) / 42, now, 0.3);
    placeBus.gain.setTargetAtTime((off * LEVEL.place * m.wind) / 85, now, 0.3);
    fxBus.gain.setTargetAtTime((off * LEVEL.fx * m.gear) / 78, now, 0.05);
    if (run.climbing) climbNotes(now);
    else if (run.planning) waitChord(now);
    else if (run.closing) run.section = 'sparse';
    else if (run.section === 'flow') flowNotes(now);
    else if (now >= run.nextPhrase) phrase(now + 0.1);
    const ground = nearGround(),
      trees = run.trees < 0 ? 0.6 : run.trees,
      birds = birdsAt(run.hour) * ground * trees,
      crickets = cricketsAt(run.hour) * ground;
    if (now >= run.nextBird) {
      if (birds > 0.03) bird(now + 0.05, 0.4 + 0.6 * birds);
      run.nextBird = now + (2.5 + 7 * random()) / Math.max(0.15, birds); // a call every few seconds among trees, rare high up
    }
    if (now >= run.nextCricket) {
      if (crickets > 0.05) cricket(now + 0.05, crickets);
      // Crickets chirp in runs and then stop for a while, so it never becomes one long tone.
      run.nextCricket = now + (random() < 0.8 ? 0.45 + 0.1 * random() : 2 + 4 * random());
    }
    stream.g.gain.setTargetAtTime(LEVEL.stream * clamp01(run.water) * ground, now, 0.8);
    air.g.gain.setTargetAtTime(LEVEL.air * clamp01(run.lift / 4), now, 1.2);
    air.f.frequency.setTargetAtTime(480 + 260 * clamp01(run.lift / 4), now, 1.2);
  }

  /* ---------- What the mode calls ---------- */
  function start(seed, hour) {
    run.on = true;
    run.seed = (seed || 1) >>> 0 || 1;
    run.hour = Number.isFinite(hour) ? hour : 10;
    if (!timer)
      timer = setInterval(() => {
        if (run.mode === 'pending' && ready()) start(run.seed, run.hour);
        pump();
      }, 100);
    if (!ready()) {
      run.mode = 'pending'; // no sound yet (no click so far): start as soon as there is
      return;
    }
    const now = ctx.currentTime;
    Object.assign(run, {
      mode: 'play',
      chord: 'C',
      closing: false,
      lift: 0,
      water: 0,
      trees: -1,
      height: 60,
      home: 0,
      key: 0,
      planning: false,
      climb: 0,
      climbing: false,
      section: 'sparse',
      sectionLeft: 2
    });
    Object.assign(run, { nextPhrase: now + 0.6, nextBird: now + 1.5, nextCricket: now + 1 });
    for (const b of [musicBus, placeBus, fxBus]) b.gain.cancelScheduledValues(now);
    pump();
    SW.music?.sync?.();
  }
  const begin = (o = {}) => start(o.seed, o.hour);
  const title = (o = {}) => run.mode === 'off' && start(o.seed || Date.now(), o.hour);
  function end() {
    run.on = false;
    run.mode = 'off';
    clearInterval(timer);
    timer = 0;
    if (ctx) for (const b of [musicBus, placeBus]) b.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
    SW.music?.sync?.();
  }
  let flying = false; // a flight has begun since title(): titleEnd() then leaves the sound alone
  const titleEnd = () => !flying && end();
  function frame(o = {}) {
    if (!run.on) return;
    if (Number.isFinite(o.hour)) run.hour = o.hour;
    if (Number.isFinite(o.height)) run.height = o.height;
    run.lift = o.lift || 0;
    run.water = o.water || 0;
    run.trees = Number.isFinite(o.trees) ? o.trees : -1;
    run.home = o.home || 0;
    run.climb = o.climb || 0;
  }
  // True when an effect may sound now.
  function live() {
    if (!ready() || mix().muted) return false;
    fxBus.gain.setTargetAtTime((LEVEL.fx * mix().gear) / 78, ctx.currentTime, 0.02);
    return true;
  }
  const soon = () => ctx.currentTime + 0.015;
  const chord = () => CHORDS[run.chord];

  // Something picked up or reached: one thumb piano note; n climbs the scale over two octaves and then stays near the top.
  function collect(n = 0) {
    if (!live()) return;
    const i = Math.max(0, Math.floor(n)),
      step = i <= 10 ? i : 8 + (i % 3);
    kalimba(soon(), root() + 24 + penta(step), 0.13, ((i % 3) - 1) * 0.3);
  }
  // A target reached: two notes a fifth apart that ring on, with a piano note under them.
  function goal() {
    if (!live()) return;
    const t = soon(),
      c = chord();
    kalimba(t, root() + 24 + c.tones[0] - 12, 0.14, -0.25, 1.8);
    kalimba(t + 0.16, root() + 24 + c.tones[2] - 12, 0.15, 0.25, 2.2);
    piano(t, root() + c.tones[0], 0.08, fxBus);
  }
  // Into lift: three piano notes climbing the chord, and a breath of rising air.
  function thermal() {
    if (!live()) return;
    const t = soon(),
      c = chord();
    [0, 2, 4].forEach((tone, n) => piano(t + n * 0.22, root() + 12 + c.tones[tone], 0.07, fxBus, -0.3 + 0.3 * n));
    hiss(t, 'bandpass', 0.6, 380, 1100, 0.045, 0.9, 1.4, fxBus);
  }
  function climbStart() {
    if (!run.on || !ctx || run.mode !== 'play') return;
    Object.assign(run, { climbing: true, closing: false, climbAt: ctx.currentTime + 0.4, climbNote: 0, climb: 0 });
  }
  // The climb is over. Topped out: the chord opens wide with a bright run on top. Left early: the pattern just comes to rest.
  function climbEnd(topped) {
    if (!run.climbing) return;
    run.climbing = false;
    if (!live()) return;
    const t = Math.max(run.climbAt, soon()),
      c = chord();
    run.nextPhrase = t + 9;
    if (!topped) return piano(t, root() + 12 + c.tones[0], LEVEL.piano, musicBus);
    for (const tone of [c.bass, c.bass + 7, c.tones[1], c.tones[2], c.tones[4]]) pad(t, root() + tone, LEVEL.pad * 1.5, 0.8, 2.5, 4);
    c.tones.forEach((tone, n) => kalimba(t + n * 0.11, root() + 24 + tone, 0.1, -0.5 + n / 4, n === 4 ? 2.6 : 1.2));
    piano(t, root() + 12 + c.tones[0], LEVEL.piano, musicBus);
  }
  // The landing field comes within reach: three clear rising notes (G, C, E), each doubled an octave up so they carry.
  function reach() {
    if (!live()) return;
    const t = soon();
    [7, 12, 16].forEach((note, n) => {
      kalimba(t + n * 0.13, root() + 24 + note, 0.15, -0.3 + 0.3 * n, n === 2 ? 2 : 1);
      kalimba(t + n * 0.13, root() + 36 + note, 0.06, -0.3 + 0.3 * n, 0.8);
    });
  }
  /* How well a leg ended, level 0..3 (arrive() and dayDone() use it). Each level climbs higher and longer; 0 is a warm third, a nod. Every one ends on a note of
     the C chord, and from 1 up a chord swells under it. */
  const REWARD = [[0, 4], [4, 7, 12], [0, 4, 7, 12, 16], [0, 4, 7, 12, 16, 19, 24, 28]]; // prettier-ignore
  function reward(level) {
    if (!live()) return;
    const t = soon(),
      k = Math.max(0, Math.min(3, Math.round(level))),
      up = REWARD[k],
      last = t + up.length * 0.12;
    up.forEach((note, n) => kalimba(t + n * 0.12, root() + 24 + note, 0.13, -0.4 + (0.8 * n) / up.length, n === up.length - 1 ? 2.2 : 1));
    if (k) for (const note of [0, 7, 16, 19]) pad(last, root() + note, LEVEL.pad * (1 + 0.25 * k), 0.6, 1.5, 3, fxBus);
    if (k >= 2) hiss(last, 'highpass', 0.7, 5000, 9000, 0.02, 0.5, 1.2, fxBus);
    piano(last, root() + 12, 0.07, fxBus);
  }
  // Came down short: a breeze lifts you back. A breath of air and two notes up.
  function breeze() {
    if (!live()) return;
    const t = soon();
    hiss(t, 'bandpass', 0.6, 320, 900, 0.06, 0.8, 1.2, fxBus);
    piano(t + 0.3, root() + 19, 0.07, fxBus, -0.2);
    piano(t + 0.65, root() + 24, 0.07, fxBus, 0.2);
  }
  // The flyover of a leg: the home chord swells in and three piano notes open it, starting a step higher for each leg.
  function legIntro(n = 1) {
    if (run.on && ctx && run.mode === 'play') {
      run.closing = false;
      run.climbing = false;
      run.planning = false;
      run.nextPhrase = ctx.currentTime + 7;
      run.key = LEG_KEYS[(Math.max(1, Math.floor(n)) - 1) % LEG_KEYS.length];
    }
    if (!live()) return;
    const t = soon() + 0.1,
      i = (Math.max(1, Math.floor(n)) - 1) % 5;
    for (const note of [0, 7, 16]) pad(t, root() + note, LEVEL.pad * 1.3, 1.5, 3, 4);
    [i, i + 2, i + 1].forEach((step, k) => piano(t + 0.6 + k * 0.55, root() + 12 + penta(step), 0.085, musicBus, -0.3 + 0.3 * k));
  }
  // The player takes over: one thumb piano note and a soft puff of air.
  function setOff() {
    if (run.on && ctx && run.mode === 'play') run.closing = run.planning = false;
    if (!live()) return;
    kalimba(soon(), root() + 24 + 7, 0.11, 0, 1.2);
    hiss(soon(), 'bandpass', 0.7, 500, 1400, 0.05, 0.25, 0.6, fxBus);
  }
  // The end of a leg: quality 0..1, 1 = touched down on the spot.
  const arrive = (quality = 0.5) => reward(Math.round(3 * clamp01(quality)));
  // The end of the day: the closing phrase, then the brightest run on top of its last chord.
  function dayDone() {
    done();
    if (ready()) setTimeout(() => run.on && reward(3), 3600);
  }
  // The look-around begins: the music thins to a chord that comes and goes (waitChord) until go().
  function plan() {
    if (!run.on || !ctx || run.mode !== 'play') return;
    if (run.climbing) climbEnd(false);
    Object.assign(run, { planning: true, closing: false, nextPhrase: ctx.currentTime + 2.5 });
  }
  // Looking at another target: one very soft low tick, a different note each time.
  function aim() {
    if (!live()) return;
    kalimba(soon(), root() + 12 + penta(Math.floor(random() * 5)), 0.045, 0, 0.35);
  }
  // The target is chosen: two notes stepping up, a soft push of air, and the music sets off into a flowing passage.
  function go() {
    if (run.on && ctx && run.mode === 'play') {
      Object.assign(run, { planning: false, closing: false });
      startFlow(ctx.currentTime + 1.2, 4 + Math.floor(random() * 4));
    }
    if (!live()) return;
    const t = soon(),
      c = chord();
    kalimba(t, root() + 24 + c.tones[0] - 12, 0.11, -0.2, 1);
    kalimba(t + 0.14, root() + 24 + c.tones[2] - 12, 0.12, 0.2, 1.6);
    hiss(t, 'bandpass', 0.7, 450, 1300, 0.04, 0.3, 0.7, fxBus);
  }
  // A sight for the journal: two notes a third apart with a little shimmer; n climbs the scale through the day.
  function sight(n = 0) {
    if (!live()) return;
    const t = soon(),
      i = Math.max(0, Math.floor(n)) % 10;
    kalimba(t, root() + 24 + penta(i), 0.12, -0.25, 1.6);
    kalimba(t + 0.12, root() + 24 + penta(i + 2), 0.12, 0.25, 2.2);
    piano(t, root() + 12 + penta(i), 0.05, fxBus);
    hiss(t + 0.1, 'highpass', 0.7, 6000, 9000, 0.012, 0.3, 0.9, fxBus);
  }
  // The journal opens: a page turning, and three quiet notes of the chord.
  function page() {
    if (!live()) return;
    const t = soon(),
      c = chord();
    hiss(t, 'bandpass', 0.9, 1800, 4200, 0.07, 0.08, 0.22, fxBus, -0.2);
    hiss(t + 0.2, 'bandpass', 1.2, 3600, 1500, 0.04, 0.03, 0.18, fxBus, 0.2);
    [0, 1, 2].forEach(n => piano(t + 0.35 + n * 0.2, root() + 12 + c.tones[n], 0.055, fxBus, -0.2 + 0.2 * n));
  }
  // Touched down: soft feet on grass, then a warm chord. A good landing (quality towards 1) adds a bright note on top.
  function land(quality = 0.5) {
    if (!live()) return;
    const t = soon(),
      q = clamp01(quality);
    hiss(t, 'lowpass', 0.7, 700, 180, 0.12, 0.01, 0.22, fxBus);
    hiss(t + 0.19, 'lowpass', 0.7, 600, 160, 0.08, 0.01, 0.2, fxBus);
    for (const [at, note] of [[0.45, 0], [0.6, 7], [0.75, 16]]) piano(t + at, root() + 12 + note, 0.08, fxBus); // prettier-ignore
    if (q > 0.6) kalimba(t + 0.95, root() + 36 + (q > 0.85 ? 7 : 4), 0.1 * q, 0.2, 2);
  }
  // The end of a flight: a slow phrase coming home to C, a last chord, and no new phrases (the place goes on).
  function done() {
    run.closing = true;
    if (!live()) return;
    const t = soon() + 0.2;
    [[0, 19], [0.7, 16], [1.4, 14], [2.3, 12]].forEach(([at, note]) => piano(t + at, root() + 12 + note, 0.09, musicBus)); // prettier-ignore
    for (const note of [0, 7, 16, 19]) pad(t + 2.3, root() + note, LEVEL.pad * 1.3, 2, 3, 5);
    piano(t + 3.4, root() + 36, 0.05, musicBus);
  }
  // Something new opened: five thumb piano notes turning upward, like a music box.
  function unlock() {
    if (!live()) return;
    const t = soon();
    [7, 9, 12, 16, 19].forEach((note, n) => kalimba(t + n * 0.14, root() + 24 + note, 0.11, n % 2 ? 0.35 : -0.35, n === 4 ? 2.2 : 0.9));
  }
  function tap() {
    if (!live()) return;
    kalimba(soon(), root() + 24 + penta(Math.floor(random() * 3)), 0.08, 0, 0.5);
  }

  return {
    get on() {
      return run.on;
    },
    begin(o) {
      flying = true;
      begin(o);
    },
    end() {
      flying = false;
      end();
    },
    title,
    titleEnd,
    frame,
    collect,
    goal,
    thermal,
    land,
    done,
    climbStart,
    climbEnd,
    reach,
    plan,
    aim,
    go,
    sight,
    page,
    arrive,
    breeze,
    legIntro,
    setOff,
    dayDone,
    unlock,
    tap,
    // For the test and the listening page: the state, and a way to play into another audio context.
    state: () => ({ on: run.on, mode: run.mode, chord: run.chord, hour: run.hour, closing: run.closing, section: run.section }),
    attach,
    pump
  };
})();
