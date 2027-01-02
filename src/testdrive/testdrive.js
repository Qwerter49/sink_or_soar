/* TEST THE CHANGES: a DEV playtest run through the new changes, one at a time, each in the situation that shows it, noting which are good.
   Temporary: it goes away once everything is confirmed (docs/DEV-ONLY.md, Removing the test menu). Never on production.
   The run goes group by group (GROUPS), and in each by the entry's order. START or CONTINUE takes the next step that is not marked; PHONE STEPS
   and TO DECIDE run only the entries marked phone: true, or with a choice Claude made (chose). Marks are kept per device: COPY RESULTS on each.
   Fixed since you tried it: a mark keeps the build it was made in. Once the entry names a newer build (builds: 'Builds 719, 753'), the step is to
   do again, comes in a group of its own (not one of 'must') and shows the earlier mark and note. COPY RESULTS puts what is new since the last copy first.
   Graphics: a step loads in High, which is quick, unless it is marked max: true (or names a level, gfx); those come last, in a group of their own.
   A phone never gets them, and CONTINUE takes them only when nothing else is left to do.
   Only the in-memory copy is set, so your own setting is what you have again outside a step. A level picked during a step is kept for that step.

   Your saves are never touched. While a test is open (a mark in sessionStorage) the whole page runs on a copy of localStorage that lives in memory
   and is thrown away with the page: the game reads and writes it as usual. Every test, and EXIT, loads the page afresh. Only the marks you give are
   written to the real store (RESULTS).
     PLAYTEST       on the main menu and the DEV screen; or open the DEV page with ?test at the end of its address
   The list of changes and how each is set up: testdrive/entries.js (TEST_CHANGES). Looks: testdrive/testdrive.css.
   Must load after app/dev-site.js and before anything else touches localStorage.
   Uses: testdrive/entries.js (when the page is in); of the game: app/version.js (SW_BUILD), app/run-state.js (state, togglePause).
   Used by: index.html. */
'use strict';
(() => {
  const MARK = 'sw.testdrive', // sessionStorage: the id of the test that is open
    OPEN = 'sw.testdrive.list', // sessionStorage: show the list after this load
    RESULTS = 'groundhorny.testdrive.results', // { id: { ok, note, build } }
    AT = 'groundhorny.testdrive.at', // the step opened last, for CONTINUE
    COPIED = 'groundhorny.testdrive.copied', // { id: mark } as they were at the last COPY RESULTS
    PASS = 'sw.testdrive.pass', // sessionStorage: 'phone' or 'decide' while only those steps are run
    GFX = 'sw.testdrive.gfx', // sessionStorage: { id, values } the graphics picked by hand during the step that is open
    GFX_KEYS = ['gfx', 'gfxFx', 'gfxOwn', 'profile'].map(k => 'groundhorny.' + k),
    // the run's groups, in order. 'new' is for entries that name none, so that they are seen.
    GROUPS = [
      ['must', 'Must pass before a release'], // (fixed ones too)
      ['fixed', 'Fixed since you tried it'],
      ['new', 'Just landed'],
      ['career', 'Career, start to end'],
      ['world', 'Maps, modes, graphics'],
      ['flying', 'Flying and gliders'],
      ['max', 'Max graphics, computer only'] // (every entry with max: true, so that the level changes once)
    ],
    onPhone = window.SW_PROFILE === 'phone' || (!!window.matchMedia && matchMedia('(pointer: coarse)').matches),
    PASSES = { phone: c => c.phone, decide: c => c.chose },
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
    const copy = new Map(),
      // (a change of the graphics made while the step is open outlasts a reload of it: START OVER, or a level that needs one)
      picked = (k, v) => {
        if (!TD.watching || !GFX_KEYS.includes(k)) return;
        TD.picks[k] = v;
        sessionStorage.setItem(GFX, JSON.stringify({ id, values: TD.picks }));
      };
    for (let i = 0; i < real.length; i++) {
      const k = real.key(i);
      copy.set(k, real.getItem(k));
    }
    const methods = {
      getItem: k => (copy.has(k) ? copy.get(k) : null),
      setItem: (k, v) => (picked(k, String(v)), copy.set(k, String(v))),
      removeItem: k => (picked(k, null), copy.delete(k)),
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
  const TD = (window.TEST_DRIVE = { watching: false, picks: {} });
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

  Object.assign(TD, { current: safe ? id : null, results, mark });
  // Load the page again: on test `key`, or (none) as it normally is.
  function go(key, list) {
    session.set(MARK, key || null);
    if (key !== id) session.set(GFX, null);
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
      if (/^groundhorny\.(career|careerBack|fullDay|day[A-Z].*|dayTracks.*|tryouts|flySpeed|thermalLevel|designs|compSel|summitDrop)$|^comp\./.test(k))
        s.removeItem(k);
    // (career mode asks a pilot without a name who they are)
    if (!s.getItem(g + 'callsign')) s.setItem(g + 'callsign', 'Test Pilot');
    for (const [k, v] of Object.entries({ world: 'lookout', mode: 'free', dayKind: 'mid', windLevel: 1, glider: 'sport', ...t.saved }))
      s.setItem(g + k, String(v));
    // the step's graphics, over your own: the level as it comes, without settings changed by hand
    for (const k of ['gfxOwn', 'gfxDev', 'gfxBoot', 'profile']) s.removeItem(g + k);
    s.setItem(g + 'gfx', t.max && !onPhone ? 'max' : t.gfx || 'high');
    s.setItem(g + 'gfxFx', '0');
    s.setItem(g + 'gfxUltra', '1'); // (or a saved High becomes Ultra: ui/menus.js)
    let before = null;
    try {
      before = JSON.parse(session.get(GFX));
    } catch (e) {
      /* nothing picked */
    }
    TD.picks = before && before.id === t.id ? before.values : {};
    for (const [k, v] of Object.entries(TD.picks)) v == null ? s.removeItem(k) : s.setItem(k, v);
    if (document.readyState === 'complete') TD.watching = true;
    // (not before the game has read and tidied its own settings)
    else window.addEventListener('load', () => (TD.watching = true));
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

  // The newest build the entry names, and whether that is newer than the mark `r`
  const newest = c => Math.max(0, ...(String(c.builds).match(/\d+(?:\.\d+)?/g) || []).map(Number)),
    changed = (c, r) => !!r && newest(c) > parseFloat(r.build);
  const groupOf = (c, again) =>
      again && again.has(c.id) && c.group !== 'must' ? 'fixed' : c.max ? 'max' : c.group !== 'fixed' && GROUPS.some(g => g[0] === c.group) ? c.group : 'new',
    groupName = key => GROUPS.find(g => g[0] === key)[1],
    orderOf = c => (Number.isFinite(c.order) ? c.order : 1e9),
    minutes = list => list.reduce((sum, c) => sum + (c.mins || 2), 0);
  // All entries as the run takes them: group by group, then by order (ties stay as in entries.js)
  const inOrder = (changes, again) => {
    const at = c => GROUPS.findIndex(g => g[0] === groupOf(c, again));
    return [...changes].sort((a, b) => at(a) - at(b) || orderOf(a) - orderOf(b));
  };
  TD.inOrder = inOrder;

  function start() {
    if (!window.TEST_CHANGES || !window.SW_BUILD || typeof SW_BUILD.n !== 'number') return; // (a plain build number is the DEV page)
    // (what was fixed is settled as the page loads: a mark given now moves the step on the next page, not under your finger)
    const then = results(),
      again = new Set(window.TEST_CHANGES.filter(c => changed(c, then[c.id])).map(c => c.id)),
      // (a phone can't show Max: those steps wait for a computer. One that is open already stays, to be left.)
      changes = inOrder(
        window.TEST_CHANGES.filter(c => !c.max || !onPhone || c.id === TD.current),
        again
      ),
      group = c => groupOf(c, again),
      // the mark that still counts: none once a newer build has changed the step
      current = (c, marks = results()) => (changed(c, marks[c.id]) ? null : marks[c.id]);
    const css = el('link');
    css.rel = 'stylesheet';
    css.href = 'src/testdrive/testdrive.css';
    document.head.append(css);

    const veil = el('div', 'overlay'), // (an .overlay: the controller moves through it, and the game under it takes no input)
      sheet = el('div'),
      chip = button('', () => (here ? panel() : home()), '');
    veil.id = 'tdVeil';
    sheet.id = 'tdSheet';
    chip.id = 'tdChip';
    veil.hidden = true;
    veil.append(sheet);
    document.body.append(veil, chip);

    let page = 0,
      paused = false,
      ran = false,
      pass = PASSES[session.get(PASS)] ? session.get(PASS) : null;
    const here = changes.find(c => c.id === TD.current),
      markOf = c => {
        const r = current(c);
        return !r ? (again.has(c.id) ? '↻' : '') : r.ok ? '✓' : '✗';
      },
      // the steps of the run under way (a step opened from the list may be outside it: then all of them)
      run = () => {
        const some = pass ? changes.filter(PASSES[pass]) : changes;
        return here && !some.includes(here) ? changes : some;
      },
      // the first step of `steps` that is not marked, from step `from` on and round again
      unmarked = (steps, from = 0) => {
        const marks = results(),
          left = [...steps.slice(from), ...steps.slice(0, from)].filter(c => !current(c, marks));
        return left.find(c => !c.max) || (onPhone ? undefined : left[0]);
      };
    if (here) real.setItem(AT, here.id);
    const open = (c, only = pass) => {
      session.set(PASS, only);
      go(c.id);
    };
    const shut = () => {
      veil.hidden = true;
      sheet.replaceChildren();
      if (paused && state === 'paused') togglePause();
      paused = false;
    };
    // (the button for the main thing has the focus, so that Enter, Space and the controller's A take it)
    let back = shut;
    const show = (onBack, ...parts) => {
      back = onBack;
      sheet.replaceChildren(...parts);
      veil.hidden = false;
      const main = sheet.querySelector('.tdMain') || sheet.querySelector('button');
      if (main) main.focus({ preventScroll: true });
    };
    const hold = () => {
      if (!paused && ['flying', 'ready', 'launch', 'setup'].includes(state)) {
        togglePause();
        paused = true;
      }
    };
    // Keys stay with these screens: arrows move between the buttons, Esc goes back
    veil.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') return back();
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const all = [...sheet.querySelectorAll('button:not(:disabled), input')],
        at = all.indexOf(document.activeElement);
      all[(at + step + all.length) % all.length].focus();
    });

    const foot = (...parts) => {
      const row = el('div', 'tdRow');
      row.append(...parts);
      return row;
    };
    const eyebrow = () =>
      el('div', 'tdEyebrow', `DEV BUILD ${SW_BUILD.n} · ${changes.filter(c => current(c)).length} OF ${changes.length} MARKED`);

    // The first page: go on with the run, or pick a part of it
    function home() {
      if (here) hold();
      const last = changes.findIndex(c => c.id === real.getItem(AT)),
        // (what must pass before a release comes first, then what was fixed)
        next = unmarked(changes.filter(c => ['must', 'fixed'].includes(group(c)))) || unmarked(changes, Math.max(0, last)),
        started = changes.some(c => results()[c.id]) || last >= 0;
      const main = button(
        !next ? 'ALL MARKED · COPY RESULTS' : started ? `CONTINUE: ${next.title}` : 'START',
        e => (next ? open(next, null) : copy(e.target)),
        'tdBtn tdMain tdGo'
      );
      const grid = el('div', 'tdGroups');
      const part = (name, steps, only) => {
        if (!steps.length) return;
        const left = steps.filter(c => !current(c)),
          b = button('', () => open(unmarked(steps) || steps[0], only), 'tdItem tdGroup');
        b.append(el('span', '', name), el('small', '', left.length ? `${left.length} to do · about ${minutes(left)} min` : 'all marked ✓'));
        grid.append(b);
      };
      for (const [key, name] of GROUPS)
        part(
          name,
          changes.filter(c => group(c) === key),
          null
        );
      part('Phone steps only', changes.filter(PASSES.phone), 'phone');
      part('Claude chose: you decide', changes.filter(PASSES.decide), 'decide');
      show(
        here ? panel : shut,
        eyebrow(),
        el('h2', '', 'Playtest run'),
        el('p', 'tdSmall', 'Each step opens in a copy of your game: career, photos and settings stay as they are. Stop any time.'),
        main,
        grid,
        foot(
          button('COPY RESULTS', e => copy(e.target), 'tdBtn'),
          button('LIST', () => ((page = 0), list()), 'tdBtn'),
          button(here ? 'BACK TO THE STEP' : 'CLOSE', here ? panel : shut, 'tdBtn'),
          ...(here ? [button('EXIT', () => go(), 'tdBtn')] : [])
        )
      );
    }

    // The list: as many to a page as fit, never scrolling
    function list() {
      const cols = innerWidth >= 620 ? 2 : 1,
        rows = Math.max(3, Math.floor((Math.min(innerHeight, 760) - 160) / 46)),
        per = cols * rows,
        pages = Math.ceil(changes.length / per);
      page = Math.max(0, Math.min(page, pages - 1));
      const grid = el('div', 'tdGrid');
      grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
      for (const c of changes.slice(page * per, (page + 1) * per)) {
        const b = button('', () => open(c, null), c === here ? 'tdItem tdNow' : 'tdItem');
        const m = markOf(c);
        b.append(
          el('i', m === '✗' ? 'tdBad' : 'tdGood', m),
          el('span', '', c.title),
          el('small', '', `${groupName(group(c))} · ${c.builds}`)
        );
        grid.append(b);
      }
      const prev = button('‹ TURN BACK', () => (page--, list()), 'tdBtn'),
        on = button('TURN PAGE ›', () => (page++, list()), 'tdBtn');
      prev.dataset.turn = '-1';
      on.dataset.turn = '1';
      prev.disabled = page === 0;
      on.disabled = page >= pages - 1;
      show(
        home,
        eyebrow(),
        grid,
        foot(prev, el('span', 'tdSmall', `PAGE ${page + 1} OF ${pages}`), on),
        foot(
          button('BACK', home, 'tdBtn'),
          ...(changes.some(c => results()[c.id])
            ? [button('CLEAR MARKS', () => ([RESULTS, AT, COPIED].forEach(k => real.removeItem(k)), list()), 'tdBtn')]
            : [])
        )
      );
    }

    // a mark as one string, to see what is new since the last copy
    const sign = r => `${r.ok}|${r.note}|${r.build}`;
    function copied() {
      try {
        const kept = JSON.parse(real.getItem(COPIED));
        if (kept) return kept;
      } catch (e) {
        /* none yet */
      }
      // (the computer's marks up to Build 752 were sent before copies were remembered)
      if (window.SW_PROFILE === 'phone') return {};
      return Object.fromEntries(
        Object.entries(results())
          .filter(([, r]) => r.build <= 752)
          .map(([key, r]) => [key, sign(r)])
      );
    }
    function report() {
      const all = results(),
        sent = copied(),
        said = c => (!current(c) ? 'not tried' : (all[c.id].ok ? 'GOOD' : 'NOT GOOD') + (all[c.id].note ? ': ' + all[c.id].note : '')),
        line = c => `${all[c.id].ok ? 'GOOD' : 'NOT GOOD'} · ${c.builds} ${c.title}${all[c.id].note ? ': ' + all[c.id].note : ''}`,
        marked = changes.filter(c => current(c)),
        fresh = marked.filter(c => sent[c.id] !== sign(all[c.id])),
        rest = marked.filter(c => !fresh.includes(c)),
        refix = changes.filter(c => changed(c, all[c.id])),
        left = changes.filter(c => !all[c.id]),
        chosen = marked.filter(c => c.chose),
        badFirst = list => [...list.filter(c => !all[c.id].ok), ...list.filter(c => all[c.id].ok)].map(line);
      return [
        `Test results, DEV Build ${SW_BUILD.n}, ${window.SW_PROFILE === 'phone' ? 'phone' : 'computer'}`,
        `New since your last copy (${fresh.length}):`,
        ...badFirst(fresh),
        ...(rest.length ? [`Sent before (${rest.length}):`, ...badFirst(rest)] : []),
        ...(chosen.length ? ["Claude's choices:", ...chosen.map(c => `- ${c.chose} (${said(c)})`)] : []),
        ...(refix.length ? [`Fixed, to try again (${refix.length}): ${refix.map(c => c.title).join('; ')}`] : []),
        left.length ? `Not tried (${left.length}): ${left.map(c => c.title).join('; ')}` : 'All tried.'
      ].join('\n');
    }
    function copy(btn) {
      const text = report(),
        sent = Object.fromEntries(Object.entries(results()).map(([key, r]) => [key, sign(r)])),
        keep = () => real.setItem(COPIED, JSON.stringify(sent)),
        said = () => (keep(), (btn.textContent = 'COPIED')),
        byHand = () => {
          const box = el('textarea');
          box.value = text;
          box.rows = 8;
          show(
            home,
            el('h2', '', 'Copy this'),
            box,
            button('I COPIED IT', () => (keep(), home()), 'tdBtn tdMain'),
            button('BACK', home, 'tdBtn')
          );
          box.select();
        };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(said, byHand);
      else byHand();
    }

    // One step: what to do, what to look for, and the marks
    function panel() {
      if (!here) return home();
      hold();
      const steps = run(),
        at = steps.indexOf(here),
        next = steps[at + 1],
        before = steps[at - 1],
        was = current(here),
        old = again.has(here.id) ? then[here.id] : null,
        part = steps.filter(c => group(c) === group(here)),
        where = pass && steps !== changes ? (pass === 'phone' ? 'Phone steps' : 'To decide') : groupName(group(here)),
        count = pass && steps !== changes ? `${at + 1} OF ${steps.length}` : `${part.indexOf(here) + 1} OF ${part.length}`;
      const note = el('input');
      note.type = 'text';
      note.placeholder = 'What is wrong? (optional)';
      note.value = (was && was.note) || '';
      // (a note alone does not judge a fixed step again)
      note.addEventListener('change', () => current(here) && mark(here.id, current(here).ok, note.value));
      // (GOOD goes on to the next step still to do; NOT GOOD stays, for the note)
      const judge = ok => {
        mark(here.id, ok, note.value);
        if (!ok) return panel();
        const to = unmarked(steps, at + 1);
        if (to) go(to.id);
        else home();
      };
      const set = () => {
        ran = true;
        shut();
        try {
          if (typeof enableSensors === 'function') enableSensors();
          if (typeof initAudio === 'function') initAudio();
          here.run();
        } catch (e) {
          console.error(e);
          show(panel, el('h2', '', 'This one did not open'), el('p', '', String(e.message || e)), button('BACK', panel, 'tdBtn'));
        }
      };
      const prev = button('‹ PREV', () => go(before.id), 'tdBtn'),
        fwd = button(was ? 'NEXT ›' : 'SKIP ›', () => (next ? go(next.id) : home()), 'tdBtn');
      prev.disabled = !before;
      // what you said last time; a tap shows all of a long note
      let earlier = null;
      if (old) {
        const words = `You said (Build ${old.build}): ${old.ok ? 'GOOD' : 'NOT GOOD'}${old.note ? '. ' + old.note : ''}`;
        earlier = el('p', 'tdOld', words);
        earlier.addEventListener('click', () => earlier.classList.toggle('tdAll'));
      }
      const tags = [here.max && 'LOADS ON MAX', here.phone && 'TRY ON THE PHONE TOO'].filter(Boolean).join(' · ');
      show(
        ran ? shut : home,
        el('div', 'tdEyebrow', `${where.toUpperCase()} · ${count} · ${here.builds}${tags ? ' · ' + tags : ''}`),
        el('h2', '', here.title),
        el('p', '', here.do),
        el('p', 'tdLook', 'Look for: ' + here.look),
        ...(earlier ? [earlier] : []),
        ...(here.chose && !earlier
          ? [el('p', 'tdChose', `Claude chose without asking: ${here.chose} Keep it? If not, say so in the note.`)]
          : []),
        foot(
          ran ? button('BACK TO IT', shut, 'tdBtn tdMain') : button('GO', set, 'tdBtn tdMain'),
          ...(ran ? [button('START OVER', () => go(here.id), 'tdBtn')] : [])
        ),
        foot(
          button('✓ GOOD', () => judge(true), was && was.ok ? 'tdBtn tdOn' : 'tdBtn'),
          button('✗ NOT GOOD', () => judge(false), was && !was.ok ? 'tdBtn tdOn' : 'tdBtn')
        ),
        note,
        foot(
          prev,
          button('MENU', home, 'tdBtn'),
          fwd,
          button('STOP', () => go(), 'tdBtn')
        )
      );
    }

    TD.home = home;
    TD.list = list;
    TD.panel = panel;
    TD.report = report;
    chip.textContent = here ? `STEP ${run().indexOf(here) + 1}/${run().length} ▾` : 'PLAYTEST';
    chip.title = here ? here.title : 'Test the changes, one at a time';
    chip.classList.toggle('tdIn', !!here);
    // A long career step: its flight can be skipped (testdrive/entries.js)
    const quick = here && here.quick ? button('FLY IT FOR ME', () => window.TEST_QUICK_FLY(), '') : null;
    if (quick) {
      quick.id = 'tdQuick';
      document.body.append(quick);
    }
    // (with no test open the chip is only for the main menu)
    const watch = () => {
      if (quick) quick.hidden = !veil.hidden || !SW.career.on() || SW.careerUi.open() || !['setup', 'ready', 'flying'].includes(state);
      chip.hidden = !here && state !== 'menu';
      chip.classList.toggle('tdMenu', state === 'menu'); // (on the menu it stands at the left, clear of Sound and Settings)
      chip.classList.toggle('tdPlay', state !== 'menu');
      chip.classList.toggle('tdSetup', state === 'setup');
      requestAnimationFrame(watch);
    };
    watch();
    const dev = document.getElementById('devScreen');
    if (dev) {
      const b = button(
        'PLAYTEST RUN',
        () => {
          document.getElementById('btnDevBack').click();
          home();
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
      home();
    }
  }
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start);
})();
