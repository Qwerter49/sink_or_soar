/* The MY CLIPS page: the photos and recordings, one at a time, newest first. Watch, save to a file (the share sheet on phones) or delete.
   Opened from the main menu and, once there is a clip from this visit, from a flight's results; only with recording switched on (modes/clips.js).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: services/clip-store.js, modes/clips.js, util/util.js.
   Used by: index.html; input/devices.js presses btnClipsBack for B on a controller.
*/
'use strict';
(() => {
  const page = $('clips'),
    view = $('clipsView'),
    title = $('clipsTitle'),
    note = $('clipsNote'),
    say = $('clipsSay'),
    newer = $('btnClipsNewer'),
    older = $('btnClipsOlder'),
    save = $('btnClipSave'),
    del = $('btnClipDel');
  let all = [],
    at = 0,
    from = null, // the page to go back to
    url = '',
    data = null, // the Blob on screen
    turn = 0, // counts what was asked for, so that a slow load doesn't land on the next clip
    sure = 0; // DELETE was tapped once

  const size = b => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(0.1, b / 1e6).toFixed(1)} MB`);
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const when = t => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  function clear() {
    view.textContent = '';
    if (url) URL.revokeObjectURL(url);
    url = '';
    data = null;
  }
  function disarm() {
    clearTimeout(sure);
    sure = 0;
    del.textContent = 'DELETE';
  }
  async function show() {
    const mine = ++turn,
      c = all[at];
    disarm();
    clear();
    say.textContent = '';
    for (const b of [save, del, newer, older]) b.hidden = !c;
    if (!c) {
      title.textContent = 'Nothing here yet';
      note.textContent = 'In flight, the two buttons at the top take a photo or record a video, without the display.';
      return;
    }
    newer.disabled = at === 0;
    older.disabled = at === all.length - 1;
    save.disabled = true;
    title.textContent = c.type === 'photo' ? 'Photo' : `Video · ${clock(c.secs)}`;
    note.textContent = [
      c.where,
      when(c.at),
      size(c.bytes),
      `${at + 1} of ${all.length}`,
      all.length > 1 && `${size(all.reduce((sum, a) => sum + a.bytes, 0))} in all`
    ]
      .filter(Boolean)
      .join(' · ');
    if (c.temp) say.textContent = 'This one is only kept until you close the game: save it now.';
    else if (c.cut) say.textContent = 'The recording stopped here: there was no room left.';
    const got = await SW.clipStore.blob(c);
    if (mine !== turn) return;
    if (!got) {
      say.textContent = 'This clip can’t be read.';
      return;
    }
    data = got;
    url = URL.createObjectURL(got);
    const el = document.createElement(c.type === 'photo' ? 'img' : 'video');
    if (c.type === 'photo') el.alt = 'Your photo';
    else {
      el.controls = true;
      el.playsInline = true;
      el.preload = 'metadata';
      if (c.poster) el.poster = c.poster;
      // (a recorded webm doesn't say how long it is until it has been sought to the end once)
      el.addEventListener('loadedmetadata', () => {
        if (el.duration !== Infinity) return;
        el.currentTime = 1e7;
        el.addEventListener('timeupdate', () => (el.currentTime = 0), { once: true });
      });
    }
    el.src = url;
    view.append(el);
    save.disabled = false;
  }
  async function load() {
    all = await SW.clipStore.list();
    at = Math.min(at, Math.max(0, all.length - 1));
    await show();
  }
  async function openPage(card) {
    from = card;
    card.hidden = true;
    page.hidden = false;
    at = 0;
    await load();
    $('btnClipsBack').focus();
  }
  function close() {
    turn++;
    disarm();
    clear();
    page.hidden = true;
    if (from) from.hidden = false;
  }
  const step = by => {
    at = Math.max(0, Math.min(all.length - 1, at + by));
    show();
  };
  newer.addEventListener('click', () => step(-1));
  older.addEventListener('click', () => step(1));
  save.addEventListener('click', async () => {
    const c = all[at];
    if (!c || !data) return;
    const d = new Date(c.at),
      two = n => String(n).padStart(2, '0'),
      stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`,
      ext = c.type === 'photo' ? 'jpg' : c.mime === 'video/mp4' ? 'mp4' : 'webm';
    save.disabled = true;
    const r = await SW.clipStore.saveFile(data, `sink-or-soar-${stamp}.${ext}`, c.type === 'photo' ? 'PHOTO' : 'VIDEO', SW.PHONE);
    save.disabled = false;
    say.textContent = r.words;
  });
  del.addEventListener('click', async () => {
    const c = all[at];
    if (!c) return;
    if (!sure) {
      del.textContent = 'TAP AGAIN TO DELETE';
      sure = setTimeout(disarm, 3000);
      return;
    }
    await SW.clipStore.remove(c.id);
    SW.clips.forget();
    await load();
  });
  $('btnClips').addEventListener('click', () => openPage($('menu')));
  $('btnResClips').addEventListener('click', () => openPage(result));
  $('btnClipsBack').addEventListener('click', close);
  window.addEventListener(
    'keydown',
    e => {
      if (page.hidden) return;
      if (e.key === 'Escape' || e.code === 'KeyP') {
        e.stopImmediatePropagation();
        close();
      }
    },
    true
  );
})();
