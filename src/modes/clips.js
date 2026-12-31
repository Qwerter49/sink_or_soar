/* Photos and recordings in flight: the two buttons at the top of the screen (keys K and R). Off until switched on on the DEV screen (RECORDING,
   saved as clipsOn): off, there are no buttons, keys or MY CLIPS, except on a career flight at a site with places to find, which has the photo's
   button and key (modes/discovery.js), and MY CLIPS once a photo was taken there (saved as careerPhotos). Both take the picture the game draws, so none of
   the display is in it: the HUD is page elements over the picture. The floating names of turnpoints and other pilots are part of the drawn
   world, so they are switched off while recording and in a photo (SW.labels: modes/rivals.js, modes/xc.js).
   - A photo is the next picture drawn, at its full size.
   - A recording runs until the button is tapped again, or until the flight's results, the set-up area or the menu come up. Each picture is
     copied to a 2D canvas of one fixed size (the video can't change size when the phone turns or the graphics level drops) and recorded with
     the game's sound. It stands still while the game is paused or in the background. A second at a time it goes to services/clip-store.js;
     when there is no room left it stops there and keeps what it has.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: services/clip-store.js, util/util.js, app/shared.js (store), app/run-state.js, ui/hud.js (showFlash), modes/discovery.js, input/devices.js (typing), audio/sound-engine.js, world/engine-world.js.
   Used by: app/main-loop.js (before and frame, round the render), ui/clips-page.js.
*/
'use strict';
(() => {
  const FPS = 30,
    LONG = SW.PHONE ? 960 : 1280, // px, the video's longer side at most
    VIDEO_BPS = SW.PHONE ? 2500000 : 4500000,
    HELD_MOST = SW.PHONE ? 150e6 : 400e6, // bytes of clips that are only in memory before a recording stops
    ROOM_LEAST = 50e6, // bytes free before a recording may start
    // (a recording goes on through these: everything you see in a flight, the crash and the landing too)
    FLIGHT = ['ready', 'launch', 'flying', 'finished', 'landed', 'crashed', 'ended', 'paused', 'watch'];
  const recBtn = $('btnRec'),
    photoBtn = $('btnPhoto'),
    box = $('capBtns'),
    time = $('recTime');
  let job = null, // the recording under way
    starting = false,
    on = store.get('clipsOn') === '1', // the DEV screen's switch
    shot = false, // a photo is wanted
    clean = false, // the names are off
    made = 0; // clips made since the page loaded

  const flightOn = () => result.hidden && FLIGHT.includes(state);
  // A career flight at a site with places to find has the photo button too (src/modes/discovery.js)
  const career = () => !!SW.discovery && SW.discovery.here();
  const mayPhoto = () => on || career();
  // MY CLIPS is there with the switch on, and for who has taken a photo in career mode
  const mayShow = () => on || store.get('careerPhotos') === '1';
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const where = () => (E.world && E.world.name) || '';
  const newClip = (type, mime) => ({ id: `${Date.now()}-${type}`, type, mime, at: Date.now(), secs: 0, bytes: 0, where: where() });
  function counted(n) {
    made += n;
    $('btnResClips').hidden = !mayShow() || made <= 0;
  }
  // A small first picture for a video that hasn't been played yet.
  function poster(cv) {
    const small = document.createElement('canvas');
    small.width = 480;
    small.height = Math.round((480 * cv.height) / cv.width);
    small.getContext('2d').drawImage(cv, 0, 0, small.width, small.height);
    return small.toDataURL('image/jpeg', 0.7);
  }

  /* ---------- recording ---------- */
  const secsOf = j => j.before + (j.since ? (performance.now() - j.since) / 1000 : 0);
  function button() {
    const on = !!job;
    recBtn.setAttribute('aria-pressed', String(on));
    recBtn.setAttribute('aria-label', on ? 'Stop recording' : 'Record video');
    box.classList.toggle('rec', on);
    time.textContent = on ? clock(secsOf(job)) : '';
  }
  // The video stands still while the game does.
  function run(j, on) {
    if (on === !!j.since) return;
    if (on) {
      j.since = performance.now();
      if (j.rec.state === 'paused') j.rec.resume();
    } else {
      j.before = secsOf(j);
      j.since = 0;
      if (j.rec.state === 'recording') j.rec.pause();
    }
  }
  function draw(j) {
    const src = SW.engine.renderer.domElement,
      W = j.cv.width,
      H = j.cv.height,
      k = Math.max(W / src.width, H / src.height), // fill the frame: a turned phone is cropped, not squashed
      w = src.width * k,
      h = src.height * k;
    j.cx.drawImage(src, (W - w) / 2, (H - h) / 2, w, h);
  }
  async function start() {
    const mime = SW.clipStore.videoMime();
    if (!on || job || starting || !mime) return;
    starting = true;
    const room = await SW.clipStore.room();
    starting = false;
    if (room < ROOM_LEAST) return showFlash('NO ROOM LEFT: DELETE A CLIP FIRST', 'bad');
    if (!flightOn()) return;
    let j = null;
    try {
      const src = SW.engine.renderer.domElement,
        k = Math.min(1, LONG / Math.max(src.width, src.height)),
        cv = document.createElement('canvas');
      cv.width = Math.round(src.width * k) & ~1;
      cv.height = Math.round(src.height * k) & ~1;
      const cx = cv.getContext('2d', { alpha: false });
      cx.fillStyle = '#000';
      cx.fillRect(0, 0, cv.width, cv.height);
      const stream = cv.captureStream(FPS),
        ac = SW.audio.ctx(),
        out = SW.audio.out();
      j = {
        cv,
        cx,
        stream,
        dst: null,
        meta: newClip('video', mime.split(';')[0]),
        n: 0,
        before: 0,
        since: 0,
        last: 0,
        write: Promise.resolve()
      };
      if (ac && out) {
        j.dst = ac.createMediaStreamDestination();
        out.connect(j.dst);
        const track = j.dst.stream.getAudioTracks()[0];
        if (track) stream.addTrack(track);
      }
      j.rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: VIDEO_BPS, audioBitsPerSecond: 96000 });
      j.rec.ondataavailable = e => data(j, e.data);
      j.rec.onstop = () => done(j);
      j.rec.onerror = () => stop('RECORDING FAILED: KEPT UP TO HERE', 'bad');
      j.rec.start(1000);
    } catch (e) {
      if (j) release(j);
      return showFlash('CANNOT RECORD HERE', 'bad');
    }
    j.since = performance.now();
    // (a menu on a phone may draw no pictures: this ends the recording there too)
    j.watch = setInterval(() => {
      if (!flightOn()) stop();
    }, 500);
    job = j;
    counted(1);
    button();
  }
  // A second of video: write it, and stop if there is no more room.
  function data(j, blob) {
    if (!blob || !blob.size) return;
    const n = j.n++;
    j.meta.bytes += blob.size;
    j.meta.secs = secsOf(j);
    j.write = j.write.then(async () => {
      const how = await SW.clipStore.put(j.meta, n, blob);
      if (j === job && (how === 'full' || (how === 'memory' && SW.clipStore.heldBytes() > HELD_MOST))) {
        j.meta.cut = true;
        stop('NO ROOM LEFT: THE CLIP IS KEPT UP TO HERE', 'bad');
      }
    });
  }
  function release(j) {
    clearInterval(j.watch);
    for (const t of j.stream.getTracks()) t.stop();
    if (j.dst) {
      try {
        SW.audio.out().disconnect(j.dst);
      } catch (e) {
        /* gone */
      }
    }
  }
  function stop(words, kind) {
    const j = job;
    if (!j) return;
    job = null;
    j.meta.secs = j.final = secsOf(j);
    button();
    try {
      j.rec.stop(); // (the last data comes, then done)
    } catch (e) {
      done(j);
    }
    if (!hud.hidden) showFlash(words || `CLIP SAVED TO MY CLIPS · ${clock(j.final)}`, kind || 'trick');
  }
  async function done(j) {
    if (job === j) stop();
    release(j);
    await j.write;
    if (!j.n) {
      counted(-1);
      return;
    }
    j.meta.secs = j.final ?? j.meta.secs;
    await SW.clipStore.update(j.meta);
    SW.clipStore.askToKeep();
  }

  /* ---------- photo ---------- */
  function photo() {
    const found = SW.discovery ? SW.discovery.photo() : '';
    if (career()) {
      store.set('careerPhotos', '1');
      $('btnClips').hidden = false;
    }
    const src = SW.engine.renderer.domElement,
      cv = document.createElement('canvas');
    cv.width = src.width;
    cv.height = src.height;
    cv.getContext('2d', { alpha: false }).drawImage(src, 0, 0);
    const meta = newClip('photo', 'image/jpeg');
    cv.toBlob(
      async blob => {
        if (!blob) return showFlash('CANNOT TAKE A PHOTO HERE', 'bad');
        meta.bytes = blob.size;
        counted(1);
        const how = await SW.clipStore.put(meta, 0, blob);
        showFlash(
          how === 'full' ? 'NO ROOM LEFT: SAVE THE PHOTO BEFORE YOU LEAVE' : found || 'PHOTO IN MY CLIPS',
          how === 'full' ? 'bad' : 'trick'
        );
        SW.clipStore.askToKeep();
      },
      meta.mime,
      0.92
    );
  }

  /* ---------- round the render (app/main-loop.js) ---------- */
  function before() {
    const want = !!job || shot;
    if (want === clean && !want) return;
    clean = want;
    for (const m of SW.labels || []) m.visible = !want;
  }
  // The two buttons: both with the switch on; only the photo's on a career flight without it
  function buttons() {
    const hide = !mayPhoto();
    if (box.hidden !== hide) box.hidden = hide;
    const noRec = !on || !SW.clipStore.videoMime();
    if (recBtn.hidden !== noRec) recBtn.hidden = noRec;
  }
  function frame() {
    buttons();
    if (shot) {
      shot = false;
      if (flightOn()) photo();
    }
    const j = job;
    if (!j) return;
    if (!flightOn()) return stop();
    run(j, state !== 'paused' && !document.hidden);
    const now = performance.now();
    if (!j.since || now - j.last < 1000 / FPS - 4) return;
    j.last = now;
    draw(j);
    if (!j.meta.poster && secsOf(j) > 1) j.meta.poster = poster(j.cv);
    const t = clock(secsOf(j));
    if (time.textContent !== t) time.textContent = t;
  }
  document.addEventListener('visibilitychange', () => {
    if (job && document.hidden) run(job, false); // (no pictures are drawn there; frame() carries on when you are back)
  });

  const toggle = () => (job ? stop() : start());
  const snap = () => {
    if (mayPhoto() && flightOn() && state !== 'paused') shot = true;
  };
  function set(to) {
    on = to;
    if (!on) stop();
    store.set('clipsOn', on ? '1' : '0');
    $('optClips').checked = on;
    $('btnClips').hidden = !mayShow();
    buttons();
    counted(0);
  }
  $('optClips').addEventListener('change', () => set($('optClips').checked));
  set(on);
  recBtn.addEventListener('click', () => {
    recBtn.blur(); // (so Space stays the flight's)
    toggle();
  });
  photoBtn.addEventListener('click', () => {
    photoBtn.blur();
    snap();
  });
  window.addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || hud.hidden || state === 'paused' || typing(e)) return;
    if (e.code === 'KeyR' && !SW.race.here() && on && !recBtn.hidden && flightOn()) toggle();
    else if (e.code === 'KeyK') snap();
  });
  SW.clips = { before, frame, recording: () => !!job, forget: () => counted(-1) };
})();
