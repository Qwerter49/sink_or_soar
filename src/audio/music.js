/* The background music: the first set, and on DEV a second one to choose in the sound mix (SW_FEATURES.music2, audio/music/second/).
   Only the chosen set's files are downloaded. Uses SW.audio, SW.feedback.mix, SW.workshop, util/kept-files.js and run-state.js.
   Synced by audio.js, workshop/door.js and the mixer. No audio work before the first gesture. */
'use strict';
SW.music = (() => {
  // Who the second set is by, as the sound mix shows it (the menu's credit line says it too: app/version.js)
  const CREDIT = 'Static Music';
  /* The second set. loop: where its file goes round, in seconds (what lies before it plays once); no loop: played once. */
  const SECOND = {
    menu: { level: 0.55, loop: [0.05, 34.959] },
    shop: { level: 0.49, loop: [0.05, 46.315] },
    air: { level: 0.23, loop: [35.184, 105.002] },
    race: { level: 0.2, loop: [0.05, 61.49] },
    landing: { level: 0.3 }
  };
  const TRACKS = {};
  for (const [key, level] of Object.entries({ menu: 0.55, walk: 0.41, shop: 0.49, air: 0.23 })) TRACKS[key] = { file: key, level };
  for (const [key, t] of Object.entries(SECOND)) TRACKS['second/' + key] = { ...t, file: 'second/' + key };
  // Remember playback position without retaining decoded audio while a scene is away.
  const positions = {};
  let wanted = '',
    current = null,
    request = null,
    generation = 0,
    volume = -1;
  function scene(s, workshop) {
    if (workshop) return 'shop';
    if (s === 'menu') return 'menu';
    if (s === 'setup' || s === 'ready' || s === 'show') return 'walk';
    if (s === 'launch' || s === 'flying' || s === 'finished') return 'air';
    return '';
  }

  /* The track for a scene: the second set has its own for competitions and for the walk away from a landing. It has none for the set-up area and
     the great day's scene (state 'show'): the workshop's piece plays there too (the only one with singing stood there, the owner: too much). */
  function track(s, workshop) {
    if (!SW.feedback.mix.set || !window.SW_FEATURES?.music2) return scene(s, workshop);
    let key = scene(s, workshop);
    if (key === 'air' && (racing() || isComp())) key = 'race';
    if (!key && s === 'landed') key = 'landing';
    // Its flight pieces start from the top at the next launch (a pause or the workshop keeps their place)
    if (!workshop && (key === 'menu' || key === 'walk')) for (const k of ['air', 'race', 'landing']) delete positions['second/' + k];
    if (key === 'walk') key = 'shop';
    return key && 'second/' + key;
  }
  // Where a source that has played for `t` seconds stands in its recording
  function place(source, t) {
    const { loop, loopStart: a, loopEnd: b, buffer } = source;
    if (!loop) return Math.min(t, buffer.duration);
    if (b > a) return t < b ? t : a + ((t - a) % (b - a));
    return t % buffer.duration;
  }

  // Only the playing and incoming recordings occupy decoded memory. Ignore late decodes after a quick back or mute.
  function fadeOut(ctx) {
    if (!current) return;
    const { source, gain, key, started } = current;
    positions[key] = place(source, ctx.currentTime - started);
    current = null;
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.22);
    source.stop(ctx.currentTime + 1.5);
  }
  async function start(ctx, key, id) {
    try {
      request = new AbortController();
      const bytes = await SW.keptFile('src/audio/music/' + TRACKS[key].file + '.mp3', { signal: request.signal }),
        data = await ctx.decodeAudioData(bytes.buffer);
      if (id !== generation) return;
      const source = ctx.createBufferSource(),
        gain = ctx.createGain();
      source.buffer = data;
      const { loop, level } = TRACKS[key],
        once = key === 'second/landing';
      source.loop = !once;
      if (loop) [source.loopStart, source.loopEnd] = loop;
      gain.gain.value = 0;
      source.connect(gain).connect(SW.audio.out());
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (current?.source !== source) return;
        positions[key] = data.duration; // played through: not again until the next flight
        current = null;
      };
      fadeOut(ctx);
      const offset = positions[key] || 0;
      if (once && offset >= data.duration) return;
      current = { source, gain, key, started: ctx.currentTime - offset };
      gain.gain.setTargetAtTime((level * volume) / 100, ctx.currentTime, 0.36);
      source.start(0, offset);
    } catch (err) {
      if (id !== generation) return;
      fadeOut(ctx);
      console.warn('No background music for ' + key, err);
    } finally {
      if (generation === id) request = null;
    }
  }
  function sync() {
    const ctx = SW.audio.ctx();
    if (!ctx) return;
    const mix = SW.feedback.mix;
    // Golden Hour and Scenic Route play their own music (src/audio/golden-sound.js, calm-sound.js)
    const own = (SW.goldenSound && SW.goldenSound.on) || (SW.calmSound && SW.calmSound.on);
    const key = document.hidden || mix.muted || !mix.music || own ? '' : track(state, SW.workshop.isOpen);
    if (volume !== mix.music) {
      volume = mix.music;
      if (current) current.gain.gain.setTargetAtTime((TRACKS[current.key].level * volume) / 100, ctx.currentTime, 0.04);
    }
    if (key === wanted) return;
    wanted = key;
    generation++;
    request?.abort();
    request = null;
    if (!key) fadeOut(ctx);
    else if (current?.key !== key) start(ctx, key, generation);
  }
  document.addEventListener('visibilitychange', sync);
  return { sync, scene, credit: CREDIT, active: () => !!(current || request) };
})();
