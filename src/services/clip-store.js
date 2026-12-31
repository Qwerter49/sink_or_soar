/* Where the player's photos and recordings are kept, and how a video or picture is saved to a file. There is no server: they stay in this
   browser (IndexedDB), on this device.
   - A clip is one entry in `clips` (what it is, when, how long, how big, a small first picture) and its data in `parts`. A recording arrives a
     second at a time and each part is written at once, so a closed tab or a crash of the browser loses no more than the last second.
   - Where IndexedDB can't be used (some private windows, app frames) or a write fails (no room), the part is held in memory instead: the clip
     can still be watched and saved until the page closes (`temp` on the entry).
   - The DEV copy of the web site has its own database, as it has its own saves (app/dev-site.js).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: the DOM only. Used by: modes/clips.js, ui/clips-page.js, modes/highlights.js (saveFile, videoMime).
*/
'use strict';
(() => {
  const DB_NAME = ((location.pathname || '').includes('/dev/') ? 'dev:' : '') + 'sink-or-soar-clips';
  const held = new Map(); // id -> { meta, parts: Map(n -> Blob) }: what is only in memory
  let opening = null; // the database, once asked for (null inside: this browser has none)
  const open = () =>
    (opening =
      opening ||
      new Promise(done => {
        try {
          const ask = window.indexedDB.open(DB_NAME, 1);
          ask.onupgradeneeded = () => {
            ask.result.createObjectStore('clips', { keyPath: 'id' });
            ask.result.createObjectStore('parts', { keyPath: ['id', 'n'] });
          };
          ask.onsuccess = () => done(ask.result);
          ask.onerror = ask.onblocked = () => done(null);
        } catch (e) {
          done(null);
        }
      }));
  // Run fn(clips, parts) in one transaction; resolves with what fn's request found once it is written.
  const work = (db, mode, fn) =>
    new Promise((done, fail) => {
      const tx = db.transaction(['clips', 'parts'], mode),
        req = fn(tx.objectStore('clips'), tx.objectStore('parts'));
      tx.oncomplete = () => done(req && req.result);
      tx.onerror = tx.onabort = () => fail(tx.error);
    });
  const partsOf = id => IDBKeyRange.bound([id, 0], [id, Infinity]);
  const hold = meta => {
    let h = held.get(meta.id);
    if (!h) held.set(meta.id, (h = { meta, parts: new Map() }));
    h.meta = meta;
    return h;
  };

  // Write part n of a clip, with its entry as it is now. 'kept' (written), 'memory' (no database here) or 'full' (the write failed).
  async function put(meta, n, blob) {
    const db = await open();
    if (db && !held.has(meta.id)) {
      try {
        await work(db, 'readwrite', (clips, parts) => {
          clips.put({ ...meta });
          parts.put({ id: meta.id, n, blob });
        });
        return 'kept';
      } catch (e) {
        hold(meta).parts.set(n, blob);
        return 'full';
      }
    }
    hold(meta).parts.set(n, blob);
    return db ? 'full' : 'memory';
  }
  // The entry alone (a recording's final length, its first picture).
  async function update(meta) {
    if (held.has(meta.id)) hold(meta);
    const db = await open();
    if (db)
      await work(db, 'readwrite', clips => {
        clips.put({ ...meta });
      }).catch(() => hold(meta));
  }
  // Every clip, newest first.
  async function list() {
    const db = await open(),
      found = new Map();
    if (db) for (const m of (await work(db, 'readonly', clips => clips.getAll()).catch(() => [])) || []) found.set(m.id, m);
    for (const [id, h] of held) found.set(id, { ...h.meta, temp: true });
    return [...found.values()].sort((a, b) => b.at - a.at);
  }
  // A clip's video or picture as one Blob (null: gone).
  async function blob(meta) {
    const db = await open(),
      all = new Map();
    if (db)
      for (const p of (await work(db, 'readonly', (c, parts) => parts.getAll(partsOf(meta.id))).catch(() => [])) || [])
        all.set(p.n, p.blob);
    const h = held.get(meta.id);
    if (h) for (const [n, b] of h.parts) all.set(n, b);
    const data = [...all].sort((a, b) => a[0] - b[0]).map(p => p[1]);
    return data.length ? new Blob(data, { type: meta.mime }) : null;
  }
  async function remove(id) {
    held.delete(id);
    const db = await open();
    if (db)
      await work(db, 'readwrite', (clips, parts) => {
        clips.delete(id);
        parts.delete(partsOf(id));
      }).catch(() => {});
  }
  // Bytes of room left for this site (Infinity: the browser doesn't say).
  async function room() {
    try {
      const e = await navigator.storage.estimate();
      return e.quota ? e.quota - e.usage : Infinity;
    } catch (e) {
      return Infinity;
    }
  }
  // Ask the browser not to clear the clips by itself. (Firefox would put a question on screen, so it isn't asked.)
  function askToKeep() {
    if (navigator.storage && navigator.storage.persist && !/Firefox/.test(navigator.userAgent)) navigator.storage.persist().catch(() => {});
  }
  const heldBytes = () => [...held.values()].reduce((s, h) => s + [...h.parts.values()].reduce((t, b) => t + b.size, 0), 0);
  const kept = async () => !!(await open());

  // The best video format this browser records ('' for none).
  const videoMime = () =>
    (window.MediaRecorder &&
      !!HTMLCanvasElement.prototype.captureStream &&
      [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm'
      ].find(m => MediaRecorder.isTypeSupported(m))) ||
    '';

  /* Save a Blob to a file, and return { ok, words } to show. In the artifact frame (which refuses downloads) by claude.use('downloads'),
     which needs the capability declared on the artifact; with share, by the phone's own sheet (Save to Photos on an iPhone); else by a plain
     download link. */
  async function saveFile(data, name, what, share) {
    try {
      const inApp = window.claude && window.claude.use,
        dl = inApp ? await window.claude.use('downloads') : null;
      if (inApp && !dl) return { ok: false, words: 'SAVING IS ONLY FOR THE OWNER IN THIS APP: USE THE PC BUILD' };
      if (dl) {
        await dl.save({ filename: name, data });
        return { ok: true, words: `${what} SAVED` };
      }
      if (share && navigator.canShare) {
        const files = [new File([data], name, { type: data.type })];
        if (navigator.canShare({ files })) {
          try {
            await navigator.share({ files });
            return { ok: true, words: `${what} SHARED` };
          } catch (e) {
            if (e && e.name === 'AbortError') return { ok: false, words: 'SAVE CANCELLED' };
          }
        }
      }
      const u = URL.createObjectURL(data),
        a = document.createElement('a');
      a.href = u;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 60000);
      return { ok: true, words: `${what} SAVED TO DOWNLOADS` };
    } catch (e) {
      const why = { declined: 'SAVE CANCELLED', host_unavailable: 'THIS APP CANNOT SAVE FILES: OPEN IT IN A BROWSER' };
      return { ok: false, words: why[e && e.code] || 'SAVE FAILED' };
    }
  }
  SW.clipStore = { put, update, list, blob, remove, room, askToKeep, heldBytes, kept, videoMime, saveFile };
})();
