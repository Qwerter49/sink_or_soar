/* Ground Horny: shared scoreboard. One document per pilot at pilots/<viewer id> holding a
   callsign and the best run per board ("world.mode"). Everyone reads; each pilot writes only
   their own document. Works only inside the claude.ai artifact viewer; elsewhere it reports
   'offline' and the game keeps local bests.
   Uses: nothing from the other game files.
   Used by: ui/scoreboard-ui.js.
*/
(function () {
  'use strict';
  const SW = window.SW;
  const B = (SW.board = { status: 'offline', uid: null, mine: null, canWrite: false });
  let db = null,
    writing = Promise.resolve();
  // A pilot's name as it is kept and shown: letters, digits, spaces and . ' _ - only, 16 at most (others will read it)
  B.cleanCallsign = s =>
    Array.from(
      String(s || '')
        .replace(/\s+/g, ' ')
        .replace(/[^\p{L}\p{M}\p{N} .'\u2019_-]/gu, '')
        .trim()
    )
      .slice(0, 16)
      .join('')
      .trim();

  B.init = async function () {
    const c = window.claude;
    if (!c || typeof c.use !== 'function') {
      B.status = 'offline';
      return;
    }
    B.status = 'loading';
    let user = null;
    try {
      db = await c.use('db');
      user = await c.use('user');
    } catch (e) {
      db = null;
    }
    if (!db) {
      B.status = 'offline';
      return;
    }
    try {
      B.uid = user ? await user.id() : null;
      const w = user ? await user.can('data.write') : null;
      B.canWrite = !!B.uid && w !== false;
    } catch (e) {
      B.canWrite = false;
    }
    db.collection('pilots').onSnapshot(
      snap => {
        const d = snap.docs.find(d => d.exists && d.id === B.uid);
        if (d) B.mine = { id: d.id, ...d.data() };
        B.status = B.canWrite ? 'live' : 'readonly';
      },
      err => {
        B.status = err && err.code === 'revoked' ? 'offline' : 'error';
      }
    );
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
        await db.doc('pilots/' + B.uid).set(body);
        B.mine = { id: B.uid, ...body };
        return { posted: better, reason: better ? '' : 'notbest' };
      })
      .catch(e => {
        if (e && e.code === 'invalid_argument') {
          B.canWrite = false;
          B.status = 'readonly';
        }
        return { posted: false, reason: (e && e.code) || 'error' };
      });
    return writing;
  };
})();
