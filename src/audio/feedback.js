/* Card Rack button sounds, launch steps and sound controls. Uses util/store, the shared audio engine and music.js.
   Called by audio.js each frame, workshop/rack.js, scoreboard-ui.js and menu controls in index.html. */
'use strict';
SW.feedback = (() => {
  const labels = { music: 'Music', menu: 'Buttons', wind: 'Wind', gear: 'Gear', vario: 'Vario' };
  const mix = { music: 42, menu: 75, wind: 85, gear: 78, vario: 100, kit: 0, tracks: 1, flight: true, muted: false };
  try {
    const saved = JSON.parse(store.get('soundMix') || '{}');
    for (const key of Object.keys(labels)) if (Number.isFinite(saved[key])) mix[key] = clamp(saved[key], 0, 100);
    if ([0, 1, 2].includes(saved.kit)) mix.kit = saved.kit;
    mix.muted = saved.muted === true;
    mix.flight = saved.flight !== false;
    if ([0, 1, 2, 3].includes(saved.tracks)) mix.tracks = saved.tracks; // (not saved.set, which DEV wrote as 0 before anybody picked)
  } catch {
    /* keep defaults for a damaged save */
  }
  let master,
    noiseBuffer,
    last = -1,
    previous = '',
    nextStep = 0,
    step = 0;
  // Keep incidental sound variation independent of the simulation's random numbers.
  let seed = 3137;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function prepare() {
    if (!ac || mix.muted) return false;
    if (!master) {
      master = ac.createGain();
      master.gain.value = 1.4;
      master.connect(SW.audio.out());
      noiseBuffer = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
    }
    return true;
  }
  function strike(bus, t, hz, end, life, vol, type = 'sine', rise = 0.001) {
    const osc = ac.createOscillator(),
      g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + life);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + rise);
    g.gain.exponentialRampToValueAtTime(0.00001, t + life);
    osc.connect(g).connect(bus);
    osc.start(t);
    osc.stop(t + life + 0.002);
  }
  function brush(bus, t, f, end, dur, level, rise = 0.001, q = 1) {
    const src = ac.createBufferSource(),
      g = ac.createGain(),
      bp = ac.createBiquadFilter();
    src.buffer = noiseBuffer;
    src.loop = true;
    bp.type = 'bandpass';
    bp.Q.value = q;
    bp.frequency.setValueAtTime(f, t);
    bp.frequency.exponentialRampToValueAtTime(end, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + rise);
    g.gain.exponentialRampToValueAtTime(0.00001, t + dur);
    src.connect(bp).connect(g).connect(bus);
    src.start(t, random() * 2);
    src.stop(t + dur + 0.004);
  }
  function click(kit, kind) {
    if (!mix.menu || !prepare()) return;
    const b = master,
      t = ac.currentTime + 0.006;
    const back = kind === 'back',
      go = kind === 'go',
      soft = kind === 'pick';
    const v = ((soft ? 0.76 : 1) * mix.menu) / 100,
      p = (back ? 0.76 : go ? 0.92 : 1) * (0.97 + random() * 0.06);
    const hit = (offset, hz, end, dur, amp, type) => strike(b, t + offset, hz * p, end * p, dur, v * amp, type);
    const tap = (offset, hz, end, dur, amp, rise, q) => brush(b, t + offset, hz * p, end * p, dur, v * amp, rise, q);
    if (kit === 0) {
      tap(0, 4800, 1200, 0.042, 0.43, 0.001, 1.45);
      hit(0.001, 980, 520, 0.038, 0.19, 'triangle');
      hit(0.002, 342, 146, 0.093, 0.46);
      hit(0.003, 161, 86, 0.132, 0.23);
      tap(0.023, 2100, 730, 0.052, 0.37, 0.001, 1.15);
      hit(0.024, 650, 410, 0.062, 0.14);
      hit(0.025, 2160, 2110, 0.056, 0.036);
    } else if (kit === 1) {
      tap(0, 1150, 5600, 0.155, 0.34, 0.018, 0.88);
      tap(0.031, 5600, 1050, 0.181, 0.31, 0.034, 1.45);
      for (let i = 0; i < 8; i++) tap(0.01 + i * 0.01, 3200, 1560, 0.014, 0.11, 0.001, 0.7);
      hit(0.002, 520, 180, 0.067, 0.135);
      hit(0.061, 246, 113, 0.131, 0.39);
      tap(0.061, 980, 430, 0.137, 0.39, 0.001, 0.84);
    } else {
      hit(0, 390, 257, 0.094, 0.23);
      tap(0, 4200, 2400, 0.032, 0.34, 0.001, 1);
      for (let [f, amp, d] of [
        [1285, 0.135, 0.24],
        [1770, 0.077, 0.141],
        [3090, 0.064, 0.23],
        [4480, 0.036, 0.11]
      ])
        hit(0.002, f, f * 0.997, d, amp);
      tap(0.053, 3900, 1450, 0.052, 0.45, 0.001, 0.87);
      hit(0.054, 540, 328, 0.094, 0.28, 'triangle');
      hit(0.055, 192, 125, 0.149, 0.3);
      hit(0.057, 2170, 2150, 0.26, 0.071);
      hit(0.065, 1230, 1220, 0.186, 0.063);
    }
    if (kind === 'open') {
      tap(0.013, 950, 3950, 0.14, 0.14, 0.042, 0.94);
      tap(0.044, 3100, 850, 0.145, 0.115, 0.018, 1.9);
    }
    if (kind === 'fit') {
      for (let i = 0; i < 6; i++) tap(0.023 + i * 0.014, 2850 - 140 * i, 1400, 0.02, 0.22, 0.001, 1.5);
      hit(0.12, 420, 160, 0.16, 0.39);
      hit(0.12, 1785, 1760, 0.23, 0.064);
      tap(0.122, 4600, 800, 0.07, 0.34, 0.001, 0.85);
    }
    if (back) tap(0.012, 3200, 340, 0.19, 0.18, 0.019, 0.82);
    if (go) {
      tap(0.03, 440, 2100, 0.26, 0.24, 0.034, 0.75);
      hit(0.074, 170, 64, 0.25, 0.44);
      tap(0.076, 1500, 500, 0.12, 0.36, 0.002, 1);
    }
  }

  function play(kind = 'pick', kit = mix.kit) {
    if (!ac || mix.muted || ac.currentTime - last < 0.032) return;
    last = ac.currentTime;
    click(kit, kind);
  }
  function frame(s) {
    const t = ac.currentTime,
      bus = SW.audio.gear();
    if (s !== previous) {
      if (s === 'launch') {
        nextStep = t;
        step = 0;
      }
      if (s === 'flying' && previous === 'launch' && prepare()) {
        for (let i = 0; i < 7; i++) brush(bus, t + i * 0.072, 680 + i * 58, 430, 0.26, 0.32, 0.016, 1.25);
        for (const x of [0.17, 0.2, 0.27]) {
          strike(bus, t + x, 640, 480, 0.085, 0.08, 'triangle');
          strike(bus, t + x, 2190, 2120, 0.12, 0.025);
        }
      }
      if (s === 'landed' && prepare()) {
        strike(bus, t, 130, 54, 0.22, 0.28);
        brush(bus, t, 1720, 320, 0.4, 0.39, 0.021, 0.8);
      }
      previous = s;
    }
    if (s === 'launch' && t >= nextStep && prepare()) {
      const x = step++;
      strike(bus, t, 116, 56, 0.19, 0.29 + 0.06 * Math.sin(11 * x));
      brush(bus, t, 870 + 250 * Math.cos(19 * x), 240, 0.19, 0.42, 0.006, 0.8);
      brush(bus, t + 0.03, 2800, 760, 0.23, 0.18, 0.019, 1.1);
      nextStep = t + Math.max(0.18, 0.3 - x * 0.025);
    }
  }
  const panel = $('soundMix'),
    more = $('rackMore'),
    mute = $('mixMute');
  let opener;
  // The Vario row stands at 0 and says so while a tap on the HUD's vario has muted it (varioOn, ui/settings.js). Its slider brings the sound back.
  const rows = {};
  function showLevel(key) {
    const off = key === 'vario' && !varioOn;
    rows[key].querySelector('input').value = off ? 0 : mix[key];
    rows[key].querySelector('output').textContent = off ? 'Muted' : mix[key] + '%';
  }
  function refresh() {
    showLevel('vario');
    mute.textContent = mix.muted ? 'Unmute' : 'Mute all';
    mute.setAttribute('aria-pressed', String(mix.muted));
    $('mixFlight').textContent = 'Flight music: ' + (mix.flight ? 'on' : 'off');
    $('mixFlight').setAttribute('aria-pressed', String(mix.flight));
    $('clickKits')
      .querySelectorAll('button')
      .forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.kit === mix.kit)));
    const fresh = !!SW.music?.hasNew(),
      tracks = (mix.tracks === 2 && !window.SW_FEATURES?.musicLime) || (mix.tracks === 3 && !fresh) ? 1 : mix.tracks;
    $('mixSet').querySelector('[data-set="3"]').hidden = !fresh;
    $('mixSong').hidden = tracks !== 3;
    $('mixCredit').hidden = tracks === 3; // (it speaks of Mix, and a phone held sideways needs the room)
    $('mixSong').textContent = fresh ? SW.music.songTitle() + ' · next ›' : '';
    $('mixSet')
      .querySelectorAll('button')
      .forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.set === tracks)));
  }
  function save() {
    store.set('soundMix', JSON.stringify(mix));
    SW.audio.mix(mix);
    SW.music.sync();
  }
  for (const [key, name] of Object.entries(labels)) {
    const row = document.createElement('label');
    row.innerHTML =
      '<span>' + name + '</span><input type="range" min="0" max="100" step="1" value="' + mix[key] + '"><output>' + mix[key] + '%</output>';
    rows[key] = row;
    $('mixLevels').append(row);
    row.addEventListener('input', e => {
      mix[key] = Number(e.target.value);
      if (key === 'vario' && !varioOn) setVario(true);
      showLevel(key);
      save();
    });
    if (key === 'menu') row.addEventListener('change', () => play());
  }
  $('clickKits').addEventListener('click', e => {
    if (e.target.dataset.kit === undefined) return;
    mix.kit = Number(e.target.dataset.kit);
    refresh();
    save();
    play('open');
  });
  // The music sets: which one plays, and who Mix is by. Lime and New are DEV only.
  $('mixSet').hidden = !window.SW_FEATURES?.music2;
  $('mixSet').querySelector('[data-set="2"]').hidden = !window.SW_FEATURES?.musicLime;
  $('mixSet').addEventListener('click', e => {
    if (e.target.dataset.set === undefined) return;
    mix.tracks = Number(e.target.dataset.set);
    refresh();
    save();
  });
  $('mixCredit').textContent = SW.music?.credit ? 'Mix music by ' + SW.music.credit : '';
  $('mixSong').addEventListener('click', () => {
    SW.music.skip();
    refresh();
  });
  $('mixFlight').addEventListener('click', () => {
    mix.flight = !mix.flight;
    refresh();
    save();
  });
  mute.addEventListener('click', () => {
    mix.muted = !mix.muted;
    refresh();
    save();
    play();
  });
  for (const id of ['btnSound', 'btnSoundSettings', 'btnSoundPause'])
    $(id).addEventListener('click', () => {
      opener = $(id);
      refresh();
      panel.hidden = false;
      opener.closest('.overlay').inert = true;
      $('mixDone').focus({ preventScroll: true });
    });
  $('mixDone').addEventListener('click', () => {
    panel.hidden = true;
    opener.closest('.overlay').inert = false;
    opener.focus();
  });
  function unlock() {
    if (!ac || ac.state === 'suspended' || ac.state === 'interrupted') initAudio();
  }
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  document.addEventListener(
    'click',
    e => {
      const b = e.target.closest?.('button,summary,a,[role=radio],input[type=checkbox]');
      if (more.open && (!more.contains(e.target) || b?.id === 'btnCareerDev')) more.open = false;
      if (!b || b.disabled || b.closest('#workshop,#clickKits') || b === mute) return;
      unlock();
      const kind = /back|close|done|resume/i.test(b.id)
        ? 'back'
        : /btnFly|btnCompGo|btnAgain/.test(b.id)
          ? 'go'
          : b.classList.contains('rackTile')
            ? 'open'
            : 'pick';
      play(kind);
    },
    true
  );
  return { mix, frame, play };
})();
