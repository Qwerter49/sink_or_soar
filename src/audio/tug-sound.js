/* The sound of the tow plane: the drone of a two-stroke pusher and the beat of its propeller, made from oscillators (no recording).

   Uses SW.audio (src/audio/sound-engine.js: its sound device and its master volume, so SOUND off and a paused game silence it too).
   Used by src/sim/aerotow.js, which says each frame how hard the engine works and how far away it is.

     SW.tugSound.set(rev, dist)   rev: 0 off, IDLE at idle, 1 full power. dist: m from the pilot to the tug.

   The layers: the propeller's blades (a sawtooth at BLADE Hz at full power), the engine an octave and a bit above it, a deep square under both,
   all through a low-pass that opens with the power, and a beat at a share of the blade rate that makes it throb. Nothing is built before the
   first call with rev > 0, and nothing at all without a sound device. */
(() => {
  const BLADE = 82, // Hz of the blades at full power
    IDLE = 0.45, // rev at idle
    VOL = 0.11, // the gain at NEAR m, at full power
    NEAR = 60, // m: about the rope's length
    MOST = 2.2, // times VOL at the most, right next to it
    EASE = 0.25; // s to follow a change
  let n = null;
  function build(ac) {
    const out = ac.createGain(),
      tone = ac.createBiquadFilter(),
      beat = ac.createOscillator(),
      depth = ac.createGain(),
      layer = (type, vol) => {
        const osc = ac.createOscillator(),
          g = ac.createGain();
        osc.type = type;
        g.gain.value = vol;
        osc.connect(g).connect(tone);
        osc.start();
        return osc;
      };
    out.gain.value = 0;
    tone.type = 'lowpass';
    tone.Q.value = 0.7;
    tone.connect(out).connect(SW.audio.out());
    beat.type = 'sine';
    depth.gain.value = 0;
    beat.connect(depth).connect(out.gain);
    beat.start();
    return { out, tone, beat, depth, blades: layer('sawtooth', 0.5), engine: layer('sawtooth', 0.28), deep: layer('square', 0.22) };
  }
  function set(rev, dist) {
    const ac = SW.audio && SW.audio.ctx();
    if (!ac || !SW.audio.out() || (!n && !(rev > 0))) return;
    if (!n) n = build(ac);
    const t = ac.currentTime,
      hz = BLADE * Math.max(IDLE, rev),
      vol = rev > 0 ? VOL * Math.min(MOST, NEAR / Math.max(1, dist)) * (0.35 + 0.65 * rev) : 0,
      to = (param, v) => param.setTargetAtTime(v, t, EASE);
    to(n.blades.frequency, hz);
    to(n.engine.frequency, hz * 2.52);
    to(n.deep.frequency, hz / 2);
    to(n.beat.frequency, hz / 6);
    to(n.tone.frequency, 260 + 900 * rev);
    to(n.out.gain, vol);
    to(n.depth.gain, vol * 0.3);
  }
  SW.tugSound = { set, IDLE };
})();
