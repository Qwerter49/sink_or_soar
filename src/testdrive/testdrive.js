/* TEST THE CHANGES: a DEV menu that shows the new changes one at a time, each in the situation that shows it, and notes which are good. Temporary: it
   goes away once everything is confirmed (docs/DEV-ONLY.md, Removing the test menu). Never on production.

   Your saves are never touched. While a test is open (a mark in sessionStorage) the whole page runs on a copy of localStorage that lives in memory
   and is thrown away with the page: the game reads and writes it as usual. Every test, and EXIT, loads the page afresh. Only the marks you give are
   written to the real store (RESULTS).
     TEST CHANGES   on the main menu and the DEV screen; or open the DEV page with ?test at the end of its address
   The list of changes and how each is set up: testdrive/entries.js (TEST_CHANGES). Looks: testdrive/testdrive.css.
   Must load after app/dev-site.js and before anything else touches localStorage.
   Uses: testdrive/entries.js (when the page is in); of the game: app/version.js (SW_BUILD), app/run-state.js (state, togglePause).
   Used by: index.html. */
'use strict';
(() => {
  const MARK = 'sw.testdrive', // sessionStorage: the id of the test that is open
    OPEN = 'sw.testdrive.list', // sessionStorage: show the list after this load
    RESULTS = 'groundhorny.testdrive.results', // { id: { ok, note, build } }
    real = (() => {
      try {
        return window.localStorage;
      } catch (e) {
        return null;
      }
    })();
  if (!real || typeof sessionStorage === 'undefined') return; // (storage blocked, or a test's stand-in page: nothing to keep apart)
  const session = {
    get: k => sessionStorage.getItem(k),
    set: (k, v) => (v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v))
  };
  const id = session.get(MARK);

  // The copy the game runs on while a test is open. false: it could not be put in place, and no test may run.
  function sandbox() {
    const copy = new Map();
    for (let i = 0; i < real.length; i++) {
      const k = real.key(i);
      copy.set(k, real.getItem(k));
    }
    const methods = {
      getItem: k => (copy.has(k) ? copy.get(k) : null),
      setItem: (k, v) => copy.set(k, String(v)),
      removeItem: k => copy.delete(k),
      key: i => [...copy.keys()][i] ?? null,
      clear: () => copy.clear(),
      get length() {
        return copy.size;
      }
    };
    const stand = new Proxy(methods, {
      ownKeys: () => [...copy.keys()],
      getOwnPropertyDescriptor: (_, k) => (copy.has(k) ? { value: copy.get(k), enumerable: true, configurable: true } : undefined)
    });
    try {
      Object.defineProperty(window, 'localStorage', { value: stand, configurable: true });
    } catch (e) {
      return false;
    }
    return window.localStorage === stand;
  }
  const safe = id ? sandbox() : false;
  if (id && !safe) session.set(MARK, null);

  const results = () => {
    try {
      return JSON.parse(real.getItem(RESULTS)) || {};
    } catch (e) {
      return {};
    }
  };
  function mark(key, ok, note) {
    const all = results();
    if (ok == null) delete all[key];
    else all[key] = { ok, note: note || '', build: window.SW_BUILD && SW_BUILD.n };
    real.setItem(RESULTS, JSON.stringify(all));
  }

  const TD = (window.TEST_DRIVE = { current: safe ? id : null, results, mark });
  // Load the page again: on test `key`, or (none) as it normally is.
  function go(key, list) {
    session.set(MARK, key || null);
    session.set(OPEN, list ? '1' : null);
    const url = location.href.replace(/([?&])test(=[^&#]*)?(&|$)/, '$1').replace(/[?&]$/, '');
    if (url === location.href) location.reload();
    else location.replace(url);
  }
  TD.go = go;

  // The game's settings for test `key`, written into the copy before the game reads them (entries.js calls this as it loads).
  TD.prepare = changes => {
    const t = TD.current && changes.find(c => c.id === TD.current);
    if (!t) return;
    const s = window.localStorage,
      g = 'groundhorny.';
    // every test starts from the same place: no career, no whole day or competition under way, the game's own assists and speed
    for (const k of Object.keys(s))
      if (/^groundhorny\.(career|careerBack|day[A-Z].*|dayTracks.*|tryouts|flySpeed|thermalLevel|designs|compSel)$|^comp\./.test(k))
        s.removeItem(k);
    // (career mode asks a pilot without a name who they are)
    if (!s.getItem(g + 'callsign')) s.setItem(g + 'callsign', 'Test Pilot');
    for (const [k, v] of Object.entries({ world: 'lookout', mode: 'free', dayKind: 'mid', windLevel: 1, glider: 'sport', ...t.saved }))
      s.setItem(g + k, String(v));
  };

  /* ---------- The screens ---------- */
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const button = (words, click, cls = '') => {
    const b = el('button', cls, words);
    b.type = 'button';
    b.addEventListener('click', click);
    return b;
  };

  function start() {
    const changes = window.TEST_CHANGES;
    if (!changes || !window.SW_BUILD || typeof SW_BUILD.n !== 'number') return; // (a plain build number is the DEV page)
    const css = el('link');
    css.rel = 'stylesheet';
    css.href = 'src/testdrive/testdrive.css';
    document.head.append(css);

    const veil = el('div'),
      sheet = el('div'),
      chip = button('', () => panel(), '');
    veil.id = 'tdVeil';
    sheet.id = 'tdSheet';
    chip.id = 'tdChip';
    veil.hidden = true;
    veil.append(sheet);
    document.body.append(veil, chip);

    let page = 0,
      paused = false,
      ran = false;
    const at = changes.findIndex(c => c.id === TD.current),
      here = changes[at],
      markOf = c => {
        const r = results()[c.id];
        return !r ? '' : r.ok ? '✓' : '✗';
      };
    const shut = () => {
      veil.hidden = true;
      sheet.replaceChildren();
      if (paused && state === 'paused') togglePause();
      paused = false;
    };
    const show = (...parts) => {
      sheet.replaceChildren(...parts);
      veil.hidden = false;
    };
    const hold = () => {
      if (!paused && ['flying', 'ready', 'launch', 'setup'].includes(state)) {
        togglePause();
        paused = true;
      }
    };

    // The list: as many to a page as fit, never scrolling
    function list() {
      if (here) hold();
      const cols = innerWidth >= 620 ? 2 : 1,
        rows = Math.max(3, Math.floor((Math.min(innerHeight, 760) - 190) / 46)),
        per = cols * rows,
        pages = Math.ceil(changes.length / per),
        done = changes.filter(c => results()[c.id]).length;
      page = Math.max(0, Math.min(page, pages - 1));
      const grid = el('div', 'tdGrid');
      grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
      for (const c of changes.slice(page * per, (page + 1) * per)) {
        const b = button('', () => go(c.id), c === here ? 'tdItem tdNow' : 'tdItem');
        const m = markOf(c);
        b.append(el('i', m === '✗' ? 'tdBad' : 'tdGood', m), el('span', '', c.title), el('small', '', c.builds));
        grid.append(b);
      }
      const turn = el('div', 'tdRow');
      const back = button('‹ TURN BACK', () => (page--, list()), 'tdBtn'),
        on = button('TURN OVER ›', () => (page++, list()), 'tdBtn');
      back.disabled = page === 0;
      on.disabled = page >= pages - 1;
      turn.append(back, el('span', 'tdSmall', `PAGE ${page + 1} OF ${pages}`), on);
      const foot = el('div', 'tdRow');
      foot.append(
        button('COPY RESULTS', e => copy(e.target), 'tdBtn tdMain'),
        button(here ? 'BACK TO THE TEST' : 'CLOSE', here ? () => panel() : shut, 'tdBtn')
      );
      if (here) foot.append(button('EXIT', () => go(), 'tdBtn'));
      else if (done) foot.append(button('CLEAR MARKS', () => (real.removeItem(RESULTS), list()), 'tdBtn'));
      show(
        el('div', 'tdEyebrow', `DEV BUILD ${SW_BUILD.n} · ${done} OF ${changes.length} MARKED`),
        el('h2', '', 'Test the changes'),
        el('p', 'tdSmall', 'Each one opens in a copy of your game. Your career, saves and settings stay as they are.'),
        grid,
        turn,
        foot
      );
    }

    function report() {
      const all = results(),
        line = c => `${all[c.id].ok ? 'GOOD' : 'NOT GOOD'} · ${c.builds} ${c.title}${all[c.id].note ? ': ' + all[c.id].note : ''}`,
        marked = changes.filter(c => all[c.id]),
        left = changes.filter(c => !all[c.id]);
      return [
        `Test results, DEV Build ${SW_BUILD.n}`,
        ...marked.filter(c => !all[c.id].ok).map(line),
        ...marked.filter(c => all[c.id].ok).map(line),
        left.length ? `Not tried (${left.length}): ${left.map(c => c.title).join('; ')}` : 'All tried.'
      ].join('\n');
    }
    function copy(btn) {
      const text = report(),
        said = () => (btn.textContent = 'COPIED'),
        byHand = () => {
          const box = el('textarea');
          box.value = text;
          box.rows = 8;
          show(
            el('h2', '', 'Copy this'),
            box,
            button('BACK', () => list(), 'tdBtn')
          );
          box.select();
        };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(said, byHand);
      else byHand();
    }

    // One test: what to do, what to look for, and the marks
    function panel() {
      if (!here) return list();
      hold();
      const next = changes[at + 1],
        before = changes[at - 1],
        was = results()[here.id];
      const note = el('input');
      note.type = 'text';
      note.placeholder = 'What is wrong? (optional)';
      note.value = (was && was.note) || '';
      note.addEventListener('keydown', e => e.stopPropagation());
      note.addEventListener('change', () => results()[here.id] && mark(here.id, results()[here.id].ok, note.value));
      const judge = ok => {
        mark(here.id, ok, note.value);
        if (ok && next) go(next.id);
        else if (ok) list();
        else panel();
      };
      const run = () => {
        ran = true;
        shut();
        try {
          if (typeof enableSensors === 'function') enableSensors();
          if (typeof initAudio === 'function') initAudio();
          here.run();
        } catch (e) {
          console.error(e);
          show(
            el('h2', '', 'This one did not open'),
            el('p', '', String(e.message || e)),
            button('BACK', () => panel(), 'tdBtn')
          );
        }
      };
      const marks = el('div', 'tdRow'),
        nav = el('div', 'tdRow');
      marks.append(
        button('✓ GOOD', () => judge(true), was && was.ok ? 'tdBtn tdOn' : 'tdBtn'),
        button('✗ NOT GOOD', () => judge(false), was && !was.ok ? 'tdBtn tdOn' : 'tdBtn')
      );
      const prev = button('‹ PREV', () => go(before.id), 'tdBtn'),
        fwd = button('NEXT ›', () => go(next.id), 'tdBtn');
      prev.disabled = !before;
      fwd.disabled = !next;
      nav.append(
        prev,
        button('LIST', () => list(), 'tdBtn'),
        fwd,
        button('EXIT', () => go(), 'tdBtn')
      );
      const head = el('div', 'tdRow');
      head.append(
        ran ? button('BACK TO IT', shut, 'tdBtn tdMain') : button('GO', run, 'tdBtn tdMain'),
        ...(ran ? [button('START OVER', () => go(here.id), 'tdBtn')] : [])
      );
      show(
        el('div', 'tdEyebrow', `${at + 1} OF ${changes.length} · ${here.builds}`),
        el('h2', '', here.title),
        el('p', '', here.do),
        el('p', 'tdLook', 'Look for: ' + here.look),
        head,
        marks,
        note,
        nav
      );
    }

    TD.list = list;
    TD.panel = panel;
    TD.report = report;
    chip.textContent = here ? `TEST ${at + 1}/${changes.length} ▾` : 'TEST CHANGES';
    chip.title = here ? here.title : 'Test the changes, one at a time';
    chip.classList.toggle('tdIn', !!here);
    // (with no test open the chip is only for the main menu)
    const watch = () => {
      chip.hidden = !here && state !== 'menu';
      chip.classList.toggle('tdMenu', state === 'menu'); // (on the menu it stands at the left, clear of Sound and Settings)
      requestAnimationFrame(watch);
    };
    watch();
    const dev = document.getElementById('devScreen');
    if (dev) {
      const b = button(
        'TEST THE CHANGES',
        () => {
          document.getElementById('btnDevBack').click();
          list();
        },
        'btn ghost'
      );
      const row = el('div', 'row');
      row.append(b);
      dev.querySelector('#devInfo').after(row);
    }
    if (here) panel();
    else if (session.get(OPEN) || /[?&]test(=|&|$)/.test(location.search)) {
      session.set(OPEN, null);
      list();
    }
  }
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start);
})();
