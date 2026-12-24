/* Ground Horny: shared scoreboard. One document per pilot at pilots/<viewer id> holding a
   callsign and the best run per board ("world.mode"). Everyone reads; each pilot writes only
   their own document. Works only inside the claude.ai artifact viewer; elsewhere it reports
   'offline' and the game keeps local bests.
   Uses: nothing from the other game files.
   Used by: ui/scoreboard-ui.js. The Arcade loads this file too and sets window.SW_PILOTS to keep a list of its own.
*/
(function () {
  'use strict';
  const SW = window.SW,
    PILOTS = window.SW_PILOTS || 'pilots'; // the online list the scores go to
  const B = (SW.board = { status: 'offline', docs: [], uid: null, mine: null, canWrite: false });
  const listeners = new Set();
  let db = null,
    writing = Promise.resolve();
  const emit = () =>
    listeners.forEach(f => {
      try {
        f();
      } catch (e) {
        /* listener errors must not stop others */
      }
    });
  B.onChange = f => listeners.add(f);

  B.cleanCallsign = s =>
    String(s || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 16);

  B.init = async function () {
    const c = window.claude;
    if (!c || typeof c.use !== 'function') {
      B.status = 'offline';
      emit();
      return;
    }
    B.status = 'loading';
    emit();
    let user = null;
    try {
      db = await c.use('db');
      user = await c.use('user');
    } catch (e) {
      db = null;
    }
    if (!db) {
      B.status = 'offline';
      emit();
      return;
    }
    try {
      B.uid = user ? await user.id() : null;
      const w = user ? await user.can('data.write') : null;
      B.canWrite = !!B.uid && w !== false;
    } catch (e) {
      B.canWrite = false;
    }
    const timer = setTimeout(() => {
      if (B.status === 'loading') {
        B.status = 'slow';
        emit();
      }
    }, 10000);
    db.collection(PILOTS).onSnapshot(
      snap => {
        B.docs = snap.docs.filter(d => d.exists).map(d => ({ id: d.id, ...d.data() }));
        if (!snap.metadata.fromCache) clearTimeout(timer);
        B.mine = B.docs.find(d => d.id === B.uid) || B.mine;
        B.status = B.canWrite ? 'live' : 'readonly';
        emit();
      },
      err => {
        clearTimeout(timer);
        B.status = err && err.code === 'revoked' ? 'offline' : 'error';
        emit();
      }
    );
  };

  // Best entry per pilot for one board, highest score first.
  B.entries = key =>
    B.docs
      .map(d => ({ id: d.id, callsign: B.cleanCallsign(d.callsign) || 'Pilot', ...((d.boards && d.boards[key]) || {}) }))
      .filter(e => typeof e.score === 'number' && isFinite(e.score))
      .sort((a, b) => b.score - a.score);

  B.rankOf = key => {
    const i = B.entries(key).findIndex(e => e.id === B.uid);
    return i < 0 ? null : i + 1;
  };

  // Saves the run if it beats this pilot's best on that board (or the callsign changed).
  B.submit = function (key, entry, callsign) {
    if (!db || !B.canWrite) return Promise.resolve({ posted: false, reason: B.status });
    writing = writing
      .then(async () => {
        const cur = B.mine || {},
          boards = { ...(cur.boards || {}) },
          prev = boards[key];
        const better = !prev || entry.score > prev.score;
        if (!better && cur.callsign === callsign) return { posted: false, reason: 'notbest' };
        if (better) boards[key] = { ...entry, ts: Date.now() };
        const body = { callsign, boards };
        await db.doc(PILOTS + '/' + B.uid).set(body);
        B.mine = { id: B.uid, ...body };
        return { posted: better, reason: better ? '' : 'notbest' };
      })
      .catch(e => {
        if (e && e.code === 'invalid_argument') {
          B.canWrite = false;
          B.status = 'readonly';
          emit();
        }
        return { posted: false, reason: (e && e.code) || 'error' };
      });
    return writing;
  };
})();
