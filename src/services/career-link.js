/* One career on several devices: the saves of career mode are kept on a small server too (tools/careers/worker.js), and every linked device takes them from
   there. Linking takes a code: one device shows it (code), the other types it (join, then accept). The page for it is src/ui/career-link-ui.js.
     on()          can devices be linked here? Only with SW_FEATURES.careerLink, a server address, and on the game's own web addresses
     linked()      is this device linked?          status()   { linked, devices, at (last heard from the server), waiting, old, clash }
     code()        Promise of { code, until }: shares this device's career first if it isn't yet
     join(code)    Promise of an offer { mine, theirs (what each career holds: about), keep: 'mine' | 'theirs' }, or null for a wrong code
     accept(offer) / refuse(offer)
     sync(wait)    save, and take what another device saved. Never while you fly: only on the menu. wait: ms at the most
     settle(which) after a clash: keep 'mine' or 'theirs'
     leave()       unlink this device, which keeps its career
     backups()     careers that were replaced on this device, the newest first; restore(i) puts one back, and the career of now among the backups
   Which career wins
     Linking       the further one along: more mountain flights flown, then airtime, step, lesson, day and money (ahead). A rated pilot's head start does
                   not count. Level: the computer's over the phone's, two of a kind the one of the device that shows the code. A device without a career takes
                   the other's
     Later         the newest save. Each device says which save it had seen, so one that was away can't overwrite a newer one
     A clash       both devices flew without hearing of each other: you are asked. If one of them has no flight, day or money more than the save both know, the
                   other one wins without a question
     Whatever loses goes to the backups first, on the device where it was, unless the new one simply goes on from it.
   What is shared: KEYS below, the career and the pilot's name, nothing else. The DEV page, the game and TEST CHANGES each have their own careers and codes.
   Without a connection nothing changes: the career is saved on the device as ever, and goes out later.
   Saved on this device, in the game's store:
     careerLink      { copy, token, rev, hash, mark, sent, over, devices, at }: the key, the save both sides know, and what it held
     careerBackups   [{ at, why, data }]
   Uses: util/util.js (SW.FEAT), app/shared.js (store), app/run-state.js (state), modes/career.js, modes/full-day.js and modes/comp.js (forget what they have read),
     ui/scoreboard-ui.js (SW.pilot), ui/career-ui.js (draw). Used by: ui/career-link-ui.js, ui/career-ui.js. Test: npm run career-link. */
'use strict';
(() => {
  const CAREERS_URL = 'https://sinkorsoar-careers.sinkorsoar.workers.dev', // the Worker's address, without a slash at the end (tools/careers/README.md)
    HOSTS = ['sinkorsoar.com', 'www.sinkorsoar.com', 'qwerter49.github.io'],
    // (as localStorage has them: a competition's save has no 'groundhorny.' in front)
    KEYS =
      /^(groundhorny\.(career|callsign|lessons|dayCareer|dayCareerWing|dayTracks\.(career|careerWing)|(date\.|track\.)?best\.[\w.-]+\.career)|career\.comp\.[\w.-]+)$/,
    CAREER = 'groundhorny.career',
    LESSONS = 'groundhorny.lessons',
    CALLSIGN = 'groundhorny.callsign',
    TRACKS = /dayTracks\.|^groundhorny\.track\./, // drawings of flights: left out when a career is too big
    MOST = 150000, // characters: the server takes 200,000
    BACKUPS = 3,
    WAIT = 10000, // ms for an answer
    LOOK = 10000, // ms between looks for a career that changed
    REST = 30000; // ms between two saves at the least
  const url = () => window.SW_CAREERS_URL || (typeof location !== 'undefined' && HOSTS.includes(location.hostname) ? CAREERS_URL : '');
  const testing = () => typeof sessionStorage !== 'undefined' && !!sessionStorage.getItem('sw.testdrive'); // (TEST CHANGES: src/testdrive)
  const copy = () => (testing() ? 'test' : typeof location !== 'undefined' && location.pathname.includes('/dev/') ? 'dev' : 'main');
  const kind = () => (window.SW_PROFILE === 'phone' || (window.matchMedia && matchMedia('(pointer: coarse)').matches) ? 'phone' : 'pc');
  const on = () => !!(SW.FEAT.careerLink && url() && typeof fetch === 'function');

  const parsed = text => {
    try {
      return JSON.parse(text);
    } catch (e) {
      return null;
    }
  };
  function link() {
    const l = parsed(store.get('careerLink'));
    return l && l.token && l.copy === copy() ? l : null;
  }
  const keep = l => store.set('careerLink', l ? JSON.stringify(l) : '');
  const patch = more => link() && keep({ ...link(), ...more });

  /* ---------- The saves ---------- */
  const mineKeys = () => Object.keys(localStorage).filter(k => KEYS.test(k));
  function collect() {
    const data = {};
    try {
      // (an empty save says the same as none)
      for (const k of mineKeys().sort()) if (localStorage.getItem(k)) data[k] = localStorage.getItem(k);
    } catch (e) {
      /* storage blocked */
    }
    if (JSON.stringify(data).length > MOST) for (const k of Object.keys(data)) if (TRACKS.test(k)) delete data[k];
    return data;
  }
  // What came from outside: only a career's own keys, and nothing that could be read as a piece of a page
  const cleaned = data =>
    Object.fromEntries(
      Object.entries(data || {})
        .filter(([k, v]) => KEYS.test(k) && typeof v === 'string' && v)
        .map(([k, v]) => [k, v.replace(/<|\\u003c/gi, '')])
    );
  function hash(data) {
    let a = 0xdeadbeef,
      b = 0x41c6ce57;
    for (const c of JSON.stringify(
      Object.keys(data)
        .sort()
        .map(k => [k, data[k]])
    )) {
      a = Math.imul(a ^ c.charCodeAt(0), 2654435761);
      b = Math.imul(b ^ c.charCodeAt(0), 1597334677);
    }
    return (a >>> 0).toString(36) + (b >>> 0).toString(36);
  }
  // What a career holds, for the player to tell two apart; null for none
  function about(data) {
    const s = parsed(data[CAREER]);
    if (!s) return null;
    const n = v => Number(v) || 0,
      given = s.headStart || {};
    return {
      day: n(s.day) || 1,
      flights: n(s.flights),
      money: n(s.money),
      step: n(s.step),
      lesson: n(s.lesson),
      air: n(s.air),
      flown: n(s.flights) - n(given.flights), // (what you flew yourself: without a rated pilot's head start)
      flownAir: n(s.air) - n(given.air)
    };
  }
  // Which of two careers is further along: more than 0 for a, less for b, 0 when they are level
  const ahead = (a, b) => ['flown', 'flownAir', 'step', 'lesson', 'day', 'money'].reduce((d, k) => d || a[k] - b[k], 0);
  // (the save both sides know, as a link stored it before the head start was left out, still matches)
  const mark = data => JSON.stringify(about(data), (k, v) => (k === 'flown' || k === 'flownAir' ? undefined : v));
  // Does career b go on from where a is, or at least as far? Otherwise a is worth keeping
  function further(a, b) {
    const [x, y] = [about(a), about(b)];
    return !x || (!!y && y.day >= x.day && y.flights >= x.flights && y.air >= x.air && y.step >= x.step);
  }
  const tooNew = data => ((parsed(data[CAREER]) || {}).rules || 0) > SW.career.RULES; // saved by a newer build than this one

  const backups = () => parsed(store.get('careerBackups')) || [];
  function backUp(data, why) {
    if (!about(data)) return;
    const small = Object.fromEntries(Object.entries(data).filter(([k]) => !TRACKS.test(k)));
    store.set('careerBackups', JSON.stringify([{ at: Date.now(), why, data: small }, ...backups()].slice(0, BACKUPS)));
  }
  // Put a career in place of this device's. False, and nothing changed, when there is no room for it
  function put(data) {
    const before = Object.fromEntries(mineKeys().map(k => [k, localStorage.getItem(k)]));
    const write = saves => {
      mineKeys().forEach(k => localStorage.removeItem(k));
      Object.entries(saves).forEach(([k, v]) => localStorage.setItem(k, v));
    };
    const lessons = Math.max(parseInt(before[LESSONS], 10) || 0, parseInt(data[LESSONS], 10) || 0),
      name = data[CALLSIGN] || before[CALLSIGN];
    try {
      write({ ...data, ...(lessons ? { [LESSONS]: String(lessons) } : {}), ...(name ? { [CALLSIGN]: name } : {}) });
    } catch (e) {
      write(before);
      return false;
    }
    if (data[CALLSIGN]) SW.pilot.setName(data[CALLSIGN]);
    SW.fullDay.rereadCareer();
    SW.compReread();
    SW.careerUi.draw();
    return true;
  }

  /* ---------- The server ---------- */
  async function call(job, body, ms = WAIT) {
    const stop = new AbortController(),
      timer = setTimeout(() => stop.abort(), ms),
      text = JSON.stringify(body);
    try {
      // (plain text, so the browser sends it without asking the server first)
      const r = await fetch(url() + job, {
        method: 'POST',
        headers: { 'content-type': 'text/plain' },
        body: text,
        signal: stop.signal,
        keepalive: text.length < 60000 // (goes out even as the page closes; a browser allows no more than 64 KB)
      });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error('careers ' + r.status);
      return await r.json();
    } finally {
      clearTimeout(timer);
    }
  }

  let clash = null, // { theirs, rev, kind }: both devices flew
    old = false, // the shared career comes from a newer build
    waiting = false, // the last try didn't reach the server
    lastTry = -REST,
    lastCareer = store.get('career');
  // May the saves change under the game? Only on the menu, with no career page open but the one for linking
  const idle = () => state === 'menu' && !SW.career.on() && ($('careerCard').hidden || SW.careerLinkUi.open());

  const known = (data, rev, more) => patch({ rev, hash: hash(data), mark: mark(data), at: Date.now(), ...more });
  // Take the shared career. always: keep a backup even if it goes on from this one
  function take(theirs, rev, always) {
    const mine = collect();
    if (hash(mine) !== hash(theirs)) {
      if (always || !further(mine, theirs)) backUp(mine, 'replaced');
      if (!put(theirs)) return 'full';
    }
    clash = null;
    known(theirs, rev, { over: false });
    return 'taken';
  }

  async function exchange() {
    old = false;
    for (let round = 0; round < 4; round++) {
      const l = link();
      if (!l) return 'none';
      if (clash && idle()) return 'clash'; // (waits for your answer)
      const mine = collect(),
        h = hash(mine),
        dirty = l.over || h !== l.hash;
      if (dirty) patch({ sent: h });
      const r = await call('/sync', { token: l.token, rev: l.rev, kind: kind(), ...(dirty ? { data: mine, over: !!l.over } : {}) });
      if (!link() || link().token !== l.token) return 'none'; // (unlinked meanwhile)
      if (!r) {
        keep(null); // (deleted there: this device goes on alone)
        return 'gone';
      }
      patch({ devices: r.devices, at: Date.now() });
      if (!r.data) {
        if (dirty) known(mine, r.rev, { over: false });
        return 'saved';
      }
      const theirs = cleaned(r.data);
      // (this device's own save, whose answer never came, or the same career)
      if (hash(theirs) === l.sent || hash(theirs) === hash(collect())) {
        known(theirs, r.rev);
        continue;
      }
      if (l.over) {
        patch({ rev: r.rev }); // (this one was picked over whatever is there)
        continue;
      }
      if (tooNew(theirs)) {
        old = true;
        return 'old';
      }
      if (!idle()) return 'later';
      if (r.over > l.rev) return take(theirs, r.rev, true);
      const now = collect();
      if (hash(now) === l.hash || mark(now) === l.mark) return take(theirs, r.rev);
      if (mark(theirs) === l.mark) {
        patch({ rev: r.rev });
        continue;
      }
      clash = { theirs, rev: r.rev, kind: r.kind };
      return 'clash';
    }
    return 'later';
  }
  // One exchange at a time. Asked during one, a second follows it, with what has changed since
  let job = null,
    following = null;
  function start() {
    lastTry = performance.now();
    lastCareer = store.get('career');
    job = exchange()
      .then(
        how => ((waiting = false), how),
        () => ((waiting = true), 'offline')
      )
      .then(how => ((job = null), SW.careerLinkUi.heard(how), how));
    return job;
  }
  function sync(wait) {
    if (!on() || !link()) return Promise.resolve('none');
    if (job && !following) following = job.then(() => ((following = null), start()));
    const done = following || start();
    return wait ? Promise.race([done, new Promise(late => setTimeout(late, wait, 'slow'))]) : done;
  }

  /* ---------- Linking ---------- */
  async function code() {
    if (!link()) {
      const data = collect(),
        r = await call('/create', { copy: copy(), kind: kind(), data });
      if (!r) throw new Error('careers');
      keep({ copy: copy(), token: r.token, devices: 1 });
      known(data, r.rev);
    } else await sync();
    const l = link(),
      c = l && (await call('/code', { token: l.token }));
    if (!c) throw new Error('careers');
    return c;
  }
  async function join(words) {
    const r = await call('/join', { code: words, copy: copy() });
    if (!r) return null;
    const theirs = cleaned(r.data),
      mine = collect(),
      [a, b] = [about(mine), about(theirs)];
    const lead = a && b ? ahead(a, b) : 0,
      keepMine = !b || (!!a && (lead > 0 || (!lead && kind() === 'pc' && r.kind === 'phone')));
    return {
      token: r.token,
      rev: r.rev,
      data: theirs,
      kind: r.kind,
      mine: a,
      theirs: b,
      keep: keepMine ? 'mine' : 'theirs',
      old: tooNew(theirs)
    };
  }
  async function accept(offer) {
    keep({ copy: copy(), token: offer.token, rev: offer.rev, hash: '', mark: '', over: offer.keep === 'mine', devices: 2, at: Date.now() });
    if (offer.keep === 'theirs' && take(offer.data, offer.rev, true) === 'full') {
      await leave();
      return 'full';
    }
    return sync();
  }
  const refuse = offer => call('/leave', { token: offer.token }).catch(() => {});
  async function leave() {
    const l = link();
    keep(null);
    clash = null;
    if (l) await call('/leave', { token: l.token }).catch(() => {});
  }

  function settle(which) {
    if (!clash) return Promise.resolve('none');
    const { theirs, rev } = clash;
    if (which === 'theirs') {
      const how = take(theirs, rev, true);
      return how === 'full' ? Promise.resolve(how) : sync();
    }
    backUp(theirs, 'other');
    clash = null;
    patch({ rev, over: true });
    return sync();
  }
  function restore(i) {
    const list = backups(),
      [b] = list.splice(i, 1);
    if (!b) return Promise.resolve('none');
    const mine = collect();
    if (!put(b.data)) return Promise.resolve('full');
    store.set('careerBackups', JSON.stringify(list));
    backUp(mine, 'restored');
    clash = null;
    patch({ over: true });
    return sync();
  }

  /* ---------- When ---------- */
  setInterval(() => {
    if (!link() || performance.now() - lastTry < REST) return;
    if (waiting || store.get('career') !== lastCareer) sync();
  }, LOOK);
  document.addEventListener('visibilitychange', () => {
    if (!link()) return;
    if (document.visibilityState === 'hidden' ? hash(collect()) !== link().hash : idle()) sync();
  });

  SW.careerLink = {
    on,
    linked: () => on() && !!link(),
    status: () => {
      const l = link() || {};
      return {
        linked: !!l.token,
        devices: l.devices || 0,
        at: l.at || 0,
        waiting,
        old,
        clash: clash && { mine: about(collect()), theirs: about(clash.theirs), kind: clash.kind }
      };
    },
    kind,
    code,
    join,
    accept,
    refuse,
    sync,
    settle,
    leave,
    backups: () => backups().map(b => ({ at: b.at, why: b.why, about: about(b.data) })),
    restore,
    // RESTART CAREER: the old one stays among the backups of a linked device
    restarting: () => on() && link() && backUp(collect(), 'restarted')
  };
})();
