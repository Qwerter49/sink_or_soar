/* Original looping score. Uses SW.audio, SW.feedback.mix, SW.workshop and run-state.js.
   Synced by audio.js, workshop/door.js and the mixer. No audio work before the first gesture. */
'use strict';
SW.music = (() => {
  const levels = { menu: 0.55, walk: 0.41, shop: 0.49, air: 0.23 };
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

  // Only the playing and incoming recordings occupy decoded memory. Ignore late decodes after a quick back or mute.
  function fadeOut(ctx) {
    if (!current) return;
    const { source, gain, key, started } = current;
    positions[key] = (ctx.currentTime - started) % source.buffer.duration;
    current = null;
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.22);
    source.stop(ctx.currentTime + 1.5);
  }
  async function start(ctx, key, id) {
    try {
      request = new AbortController();
      const response = await fetch('src/audio/music/' + key + '.mp3', { signal: request.signal });
      if (!response.ok) throw Error('HTTP ' + response.status);
      const data = await ctx.decodeAudioData(await response.arrayBuffer());
      if (id !== generation) return;
      const source = ctx.createBufferSource(),
        gain = ctx.createGain();
      source.buffer = data;
      source.loop = true;
      gain.gain.value = 0;
      source.connect(gain).connect(SW.audio.out());
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      fadeOut(ctx);
      const offset = (positions[key] || 0) % data.duration;
      current = { source, gain, key, started: ctx.currentTime - offset };
      gain.gain.setTargetAtTime((levels[key] * volume) / 100, ctx.currentTime, 0.36);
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
    const key = document.hidden || mix.muted || !mix.music || own ? '' : scene(state, SW.workshop.isOpen);
    if (volume !== mix.music) {
      volume = mix.music;
      if (current) current.gain.gain.setTargetAtTime((levels[current.key] * volume) / 100, ctx.currentTime, 0.04);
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
  return { sync, scene, active: () => !!(current || request) };
})();
