/* The background music, chosen in the sound mix: Mix (audio/music/second/, what you get) or Classic, the first set (SW_FEATURES.music2), and on
   DEV also Lime (SW_FEATURES.musicLime, audio/music/lime/) and New (SW_FEATURES.musicNew, audio/music/new/: whole songs, one after the other).
   Only the chosen set's files are downloaded. Uses SW.audio, SW.feedback.mix, SW.workshop, util/kept-files.js and run-state.js.
   Synced by audio.js, workshop/door.js and the mixer. No audio work before the first gesture. */
'use strict';
SW.music = (() => {
  // Who Mix and Lime are by, as the sound mix shows it (the menu's credit line says it too: app/version.js)
  const CREDIT = 'Static Music';
  /* Mix and Lime, mix.tracks 1 and 2 (0 is Classic): the clean parts of two songs ('second': the only two no voice was found in), and all from one song ('lime').
     loop: where a file goes round, in seconds (what lies before it plays once); no loop: played once. file: another set's file. */
  const LEVELS = { menu: 0.55, walk: 0.41, shop: 0.49, air: 0.23, race: 0.2, landing: 0.3 };
  const SETS = {
    second: {
      menu: { loop: [0.05, 34.959] },
      walk: { loop: [0.05, 34.959] },
      shop: { loop: [0.05, 46.315] },
      air: { loop: [35.184, 105.002] },
      race: { loop: [0.05, 31.786] },
      landing: {}
    },
    lime: {
      menu: { loop: [0.05, 34.749] },
      walk: { loop: [0.05, 34.749] },
      shop: { loop: [0.05, 46.315], file: 'second/shop' },
      air: { loop: [11.616, 69.448] },
      race: { loop: [0.05, 42.109] },
      landing: {}
    }
  };
  // New, mix.tracks 3: the songs uploaded for the game, as they are (docs/MUSIC-UPLOADS.md). tools/add-music.mjs writes this list, newest first
  const UPLOADS = [];
  const TRACKS = {};
  for (const key of ['menu', 'walk', 'shop', 'air']) TRACKS[key] = { file: key, level: LEVELS[key] };
  for (const [set, keys] of Object.entries(SETS))
    for (const [key, t] of Object.entries(keys)) TRACKS[set + '/' + key] = { file: set + '/' + key, level: LEVELS[key], ...t };
  for (const { id } of UPLOADS) TRACKS['new/' + id] = { file: 'new/' + id };
  const hasNew = () => !!window.SW_FEATURES?.musicNew && UPLOADS.length > 0;
  let song = 0, // which of UPLOADS
    place = 'menu'; // a new song plays on from place to place, at each place's own level
  const loud = key => ((TRACKS[key].level ?? LEVELS[place]) * volume) / 100;
  // Remember playback position without retaining decoded audio while a scene is away.
  const positions = {};
  let wanted = '',
    current = null,
    request = null,
    generation = 0,
    volume = -1,
    level = 0; // what the playing recording was last set to
  function scene(s, workshop) {
    if (workshop) return 'shop';
    if (s === 'menu') return 'menu';
    if (s === 'setup' || s === 'ready' || s === 'show') return 'walk';
    if (s === 'launch' || s === 'flying' || s === 'finished') return 'air';
    return '';
  }

  // The track for a scene: the other sets have their own for competitions and for the walk away from a landing
  function track(s, workshop) {
    // "Flight music: off" in the sound mix: from the launch run until you are down, only the wind and the vario
    if (SW.feedback.mix.flight === false && !workshop && scene(s) === 'air') return '';
    let set = window.SW_FEATURES?.music2 && ['', 'second', 'lime', 'new'][SW.feedback.mix.tracks];
    if (!set) return scene(s, workshop);
    if (set === 'lime' && !window.SW_FEATURES.musicLime) set = 'second'; // (Lime picked on DEV, where this page has no Lime)
    if (set === 'new' && !hasNew()) set = 'second';
    let key = scene(s, workshop);
    if (key === 'air' && (racing() || isComp())) key = 'race';
    if (!key && s === 'landed') key = 'landing';
    if (set === 'new') {
      if (key) place = key;
      return key && 'new/' + UPLOADS[song].id;
    }
    // Their flight pieces start from the top at the next launch (a pause or the workshop keeps their place)
    if (!workshop && (key === 'menu' || key === 'walk')) for (const k of ['air', 'race', 'landing']) delete positions[set + '/' + k];
    return key && set + '/' + key;
  }
  // Where a source that has played for `t` seconds stands in its recording
  function standing(source, t) {
    const { loop, loopStart: a, loopEnd: b, buffer } = source;
    if (!loop) return Math.min(t, buffer.duration);
    if (b > a) return t < b ? t : a + ((t - a) % (b - a));
    return t % buffer.duration;
  }

  // Only the playing and incoming recordings occupy decoded memory. Ignore late decodes after a quick back or mute.
  function fadeOut(ctx) {
    if (!current) return;
    const { source, gain, key, started } = current;
    positions[key] = standing(source, ctx.currentTime - started);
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
      const { loop } = TRACKS[key],
        once = key.endsWith('/landing');
      source.loop = !once && !(key.startsWith('new/') && UPLOADS.length > 1);
      if (loop) [source.loopStart, source.loopEnd] = loop;
      gain.gain.value = 0;
      source.connect(gain).connect(SW.audio.out());
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (current?.source !== source) return;
        if (key.startsWith('new/')) {
          current = null;
          if (key === wanted) skip();
          return;
        }
        positions[key] = data.duration; // played through: not again until the next flight
        current = null;
      };
      fadeOut(ctx);
      const offset = positions[key] || 0;
      if (once && offset >= data.duration) return;
      current = { source, gain, key, started: ctx.currentTime - offset };
      level = loud(key);
      gain.gain.setTargetAtTime(level, ctx.currentTime, 0.36);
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
      if (current) current.gain.gain.setTargetAtTime((level = loud(current.key)), ctx.currentTime, 0.04);
    } else if (current && current.key === key && loud(key) !== level) current.gain.gain.setTargetAtTime((level = loud(key)), ctx.currentTime, 0.5);
    if (key === wanted) return;
    wanted = key;
    generation++;
    request?.abort();
    request = null;
    if (!key) fadeOut(ctx);
    else if (current?.key !== key) start(ctx, key, generation);
  }
  // The next uploaded song, from its start
  function skip() {
    if (!UPLOADS.length) return;
    song = (song + 1) % UPLOADS.length;
    delete positions['new/' + UPLOADS[song].id];
    sync();
  }
  document.addEventListener('visibilitychange', sync);
  return { sync, skip, hasNew, songTitle: () => UPLOADS[song]?.title || '', scene, credit: CREDIT, active: () => !!(current || request) };
})();
