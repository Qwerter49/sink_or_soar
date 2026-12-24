/* The level editor's screen: tools, panels, saving, test flights. Development only: the game's own page never loads it (editor/page.mjs adds
   it to a copy of that page).
   It runs on the real game (same engine, same sites), so what you see is what you fly. All it changes is the edit layer
   (level-editor/src/world/site-edits.js).
   Shares the game's one global scope; everything here sits in one block. It replaces the game's frame() while you edit.
   Uses: what needs.js lists. Used by: editor/page.mjs. Test: npm run editor. */
'use strict';
SW.editorNeeds.check(); // (stops here, and says why, on a phone or when this build lacks something)
{
  const SE = SW.siteEdits,
    PCS = SW.pieces,
    { smooth, vnoise } = SW.util,
    ED = (window.SOS_EDITOR = { ready: false });
  const el = (tag, o = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const k in o) {
      if (k === 'on') for (const n in o.on) e.addEventListener(n, o.on[n]);
      else if (k === 'cls') e.className = o.cls;
      else if (k === 'style') e.style.cssText = o.style;
      else if (k in e && k !== 'list') e[k] = o[k];
      else e.setAttribute(k, o[k]);
    }
    for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c);
    return e;
  };
  const btn = (t, f, o = {}) => el('button', Object.assign({ type: 'button', textContent: t, on: { click: f } }, o));
  const clone = o => JSON.parse(JSON.stringify(o, (k, v) => (k[0] === '_' ? undefined : v))),
    kmF = m => (m / 1000).toFixed(m < 10000 ? 2 : 1) + ' km',
    FTM = 3.28084;
  const cv = $('c'),
    KEY = 'sosEditor.v1.';

  /* ---------- Screen ---------- */
  const root = el('div', { id: 'ed', hidden: true }),
    top = el('div', { id: 'edTop', cls: 'pn' }),
    toolsEl = el('div', { id: 'edTools', cls: 'pn' }),
    panel = el('div', { id: 'edPanel', cls: 'pn' }),
    bar = el('div', { id: 'edBar', cls: 'pn' }),
    pins = el('div', { id: 'edPins' }),
    boxEl = el('div', { id: 'edBox', hidden: true }),
    dlg = el('div', { id: 'edDlg', hidden: true }),
    toastEl = el('div', { id: 'edToast', cls: 'pn', hidden: true, role: 'status' });
  root.append(pins, boxEl, top, toolsEl, panel, bar, toastEl, dlg);
  document.body.append(root);
  const back = btn('BACK TO THE EDITOR (F2)', () => ED.edit(), { id: 'edBack', hidden: true });
  document.body.append(back);
  let toastT = 0;
  const toast = t => {
    toastEl.textContent = t;
    toastEl.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => {
      toastEl.hidden = true;
    }, 3200);
  };
  const dialog = (title, ...body) => {
      dlg.replaceChildren(el('div', { cls: 'pn', role: 'dialog', 'aria-label': title }, el('h3', { textContent: title }), ...body));
      dlg.hidden = false;
      const f = dlg.querySelector('button,input,textarea');
      if (f) f.focus();
    },
    closeDlg = () => {
      dlg.hidden = true;
    };
  dlg.addEventListener('pointerdown', e => {
    if (e.target === dlg) closeDlg();
  });
  const ask = (title, text, yes, f) =>
    dialog(
      title,
      el('p', { textContent: text }),
      el(
        'div',
        { cls: 'edRow' },
        btn(
          yes,
          () => {
            closeDlg();
            f();
          },
          { cls: 'go' }
        ),
        btn('Cancel', closeDlg)
      )
    );

  const TOOLS = [
    ['select', 'Select', 'V', 'Click anything to select it, also what the map already has. Drag to move. Shift adds, Shift-drag boxes.'],
    ['piece', 'Pieces', 'B', 'Pick a piece on the right, then click the ground. R turns it.'],
    ['line', 'Lines', 'P', 'Click points along the line. Enter finishes, Esc drops it.'],
    null,
    ['ground', 'Ground', 'G', 'Hold the mouse and brush. [ and ] change the size.'],
    ['forest', 'Forest', 'F', 'Hold and brush to cut or plant woods.'],
    ['paint', 'Ground colour', 'C', 'Hold and brush a ground colour.'],
    ['erase', 'Erase', 'X', 'Hold and brush over what should go.'],
    null,
    ['task', 'Turnpoints', 'T', 'Click to add turnpoints in order. The last one is goal.'],
    ['gate', 'Race gates', 'K', 'Click to add gates in the order they are flown.'],
    ['lift', 'Lift', 'L', 'Click to place lift or sink.'],
    null,
    ['find', 'Find problems', 'N', 'Checks this map for things that look wrong.']
  ];
  const tb = {};
  for (const t of TOOLS) {
    if (!t) {
      toolsEl.append(el('hr'));
      continue;
    }
    toolsEl.append(
      (tb[t[0]] = el('button', { type: 'button', title: t[3], on: { click: () => setTool(t[0]) } }, t[1], el('i', { textContent: t[2] })))
    );
  }

  /* ---------- State ---------- */
  let tool = 'select',
    sel = [],
    hover = null,
    cur = { hit: false, x: 0, y: 0, z: 0, sx: 0, sy: 0 },
    down = null,
    linePts = null,
    ghostR = 0,
    running = false,
    hideWoods = false,
    findOpen = false,
    findRes = null;
  const opt = {
    piece: 'house',
    group: '',
    q: '',
    rnd: true,
    scatter: false,
    dens: 6,
    ground: 'raise',
    gR: 40,
    gS: 8,
    forest: 'cut',
    fR: 30,
    paint: 1,
    pR: 25,
    eR: 25,
    eB: true,
    eT: true,
    eM: false,
    eP: true,
    line: 'road',
    lift: 'thermal',
    gate: 'ring',
    wind: 2,
    slow: false
  };
  try {
    Object.assign(opt, JSON.parse(localStorage.getItem(KEY + 'opt') || '{}'));
  } catch (e) {
    /* no storage */
  }
  const keepOpt = () => {
    try {
      localStorage.setItem(KEY + 'opt', JSON.stringify(opt));
    } catch (e) {
      /* no storage */
    }
  };
  const cam = { x: 0, y: 700, z: -400, yaw: 0, pit: -0.5, top: false },
    kd = {};

  /* ---------- Undo: every change is one step; brush grids keep only the chunks they touched ---------- */
  const undo = [],
    redo = [];
  let txn = null;
  const GR = ['ground', 'forest', 'paint'];
  const snapItems = () => JSON.stringify([SE.items.map(clone), SE.task]);
  function begin(name) {
    if (txn) commit();
    txn = { name, a: snapItems(), g: {} };
    for (const k of GR) SE[k].log = txn.g[k] = new Map();
  }
  function changedRects(rec) {
    const A = JSON.parse(rec.a)[0],
      B = JSON.parse(rec.b)[0],
      mA = new Map(A.map(i => [i.id, i])),
      mB = new Map(B.map(i => [i.id, i])),
      R = [];
    for (const [id, i] of mA) {
      const j = mB.get(id);
      if (!j || JSON.stringify(i) !== JSON.stringify(j)) {
        R.push([i, SE.bounds(i)]);
        if (j) R.push([j, SE.bounds(j)]);
      }
    }
    for (const [id, j] of mB) if (!mA.has(id)) R.push([j, SE.bounds(j)]);
    return R.filter(([i]) => i.t !== 'tp' && i.t !== 'lift').map(r => r[1]);
  }
  const gridRects = rec =>
    GR.flatMap(k =>
      [...rec.g[k].keys()].map(c => {
        const [i, j] = c.split(',').map(Number),
          s = 320;
        return [i * s - 10, j * s - 10, (i + 1) * s, (j + 1) * s];
      })
    );
  function commit(o = {}) {
    if (!txn) return;
    const rec = txn;
    txn = null;
    rec.b = snapItems();
    rec.g2 = {};
    let any = rec.a !== rec.b;
    for (const k of GR) {
      SE[k].log = null;
      rec.g2[k] = new Map();
      for (const [c] of rec.g[k]) {
        const m = SE[k].m.get(c);
        rec.g2[k].set(c, m ? m.slice() : null);
        any = true;
      }
    }
    if (!any) return;
    undo.push(rec);
    if (undo.length > 200) undo.shift();
    redo.length = 0;
    if (o.refresh !== false) refreshRec(rec);
    changed();
    drawTop();
  }
  function refreshRec(rec, r) {
    const R = [...changedRects(rec), ...(r || gridRects(rec))];
    if (R.length) SE.refresh(R);
    else SE.itemsChanged();
  }
  function restore(rec, side) {
    const sid = new Set(sel.map(i => i.id)),
      [it, task] = JSON.parse(side === 'a' ? rec.a : rec.b);
    SE.items = it;
    SE.task = task;
    SE.nextId = Math.max(SE.nextId, ...it.map(i => i.id + 1), 1);
    const g = side === 'a' ? rec.g : rec.g2;
    for (const k of GR)
      for (const [c, a] of g[k])
        if (a) SE[k].m.set(c, a.slice());
        else SE[k].m.delete(c);
    sel = SE.items.filter(i => sid.has(i.id));
    refreshRec(rec);
    changed();
    drawPanel();
    drawTop();
  }
  ED.undo = () => {
    if (txn) commit();
    const r = undo.pop();
    if (!r) return;
    redo.push(r);
    restore(r, 'a');
    toast('Undone: ' + r.name);
  };
  ED.redo = () => {
    const r = redo.pop();
    if (!r) return;
    undo.push(r);
    restore(r, 'b');
    toast('Redone: ' + r.name);
  };
  const tx = (name, f) => {
    begin(name);
    const r = f();
    commit();
    return r;
  };
  const add = it => {
    it.id = SE.nextId++;
    delete it._new;
    SE.items.push(it);
    return it;
  };

  /* ---------- Saving: this browser after every change; the page's own store (and a file) on Save ---------- */
  let db = null,
    dbTried = false,
    dl = null,
    head = null,
    dirty = false,
    autoT = 0,
    saving = false,
    baseTs = 0;
  const say = t => {
    const e = $('edSave');
    if (e) {
      e.textContent = t;
      e.title = t;
    }
  };
  function changed() {
    dirty = true;
    clearTimeout(autoT);
    autoT = setTimeout(autosave, 500);
    say('Not saved yet');
  }
  function autosave() {
    clearTimeout(autoT);
    if (!SE.on) return true;
    try {
      localStorage.setItem(KEY + SE.site, JSON.stringify({ at: Date.now(), base: baseTs, dirty, doc: SE.toJSON() }));
      say(dirty ? (db ? 'Kept in this browser. Press Save to store it.' : 'Kept in this browser') : 'Saved');
      return true;
    } catch (e) {
      say('This browser is full: export a file');
      return false;
    }
  }
  ED.autosave = autosave;
  const PART = 180000,
    readDb = async (site, ts, n) => {
      const P = await Promise.all(Array.from({ length: n }, (_, i) => db.doc(`parts/${site}~${ts}~${i}`).get()));
      if (P.some(p => !p.exists)) throw new Error('missing part');
      return JSON.parse(P.map(p => p.data().d).join(''));
    };
  async function openStores() {
    if (dbTried) return;
    dbTried = true;
    if (!(window.claude && claude.use)) return; // (the store can answer late, so nothing waits on it)
    claude.use('downloads').then(
      v => {
        dl = v;
      },
      () => {}
    );
    try {
      db = await claude.use('db');
    } catch (e) {
      db = null;
    }
    if (!db) {
      say('Kept in this browser. Use File to keep a copy.');
      return;
    }
    await openCloud();
  }
  const readHead = async site => {
    const h = await Promise.race([db.doc('heads/' + site).get(), new Promise((r, j) => setTimeout(() => j(new Error('slow')), 12000))]);
    if (!h.exists && h.metadata && h.metadata.fromCache) throw new Error('no answer yet');
    return h.exists ? JSON.parse(JSON.stringify(h.data())) : { list: [] };
  };
  async function openCloud() {
    // on opening a site: the stored copy, unless this browser holds newer unsaved work
    if (!db) return;
    const site = SE.site;
    try {
      const h = await readHead(site);
      if (site !== SE.site) return;
      head = h;
    } catch (e) {
      say('Kept in this browser (the store did not answer)');
      return;
    }
    const last = head.list[0];
    if (!last || last.ts === baseTs) {
      say(dirty ? 'Kept in this browser. Press Save to store it.' : last ? 'Saved' : 'Nothing saved yet');
      return;
    }
    if (dirty || (!SE.empty() && baseTs === 0)) {
      toast('Your unsaved work from this browser is open. Versions holds a newer save.');
      return;
    }
    try {
      const d = await readDb(site, last.ts, last.n);
      if (site === SE.site && !dirty) {
        baseTs = last.ts;
        openDoc(d);
        say('Saved');
      }
    } catch (e) {
      toast('The stored copy could not be read.');
    }
  }
  async function save(name) {
    if (saving) return;
    if (txn) commit();
    autosave();
    if (!db) {
      dirty = false;
      autosave();
      toast(dbTried ? 'Kept in this browser. Use File to keep a copy elsewhere.' : 'Kept in this browser. Still connecting to the store.');
      return;
    }
    saving = true;
    say('Saving');
    const site = SE.site,
      doc = JSON.stringify(SE.toJSON()),
      ts = Date.now(),
      n = Math.ceil(doc.length / PART);
    try {
      head = await readHead(site); // (another window may have saved since)
      for (let i = 0; i < n; i++) await db.doc(`parts/${site}~${ts}~${i}`).set({ d: doc.slice(i * PART, (i + 1) * PART) });
      const list = [{ ts, n, name: name || '', items: SE.items.length, size: doc.length }, ...head.list],
        gone = list.splice(40);
      await db.doc('heads/' + site).set({ list });
      head = { list };
      for (const g of gone)
        for (let i = 0; i < g.n; i++)
          db.doc(`parts/${site}~${g.ts}~${i}`)
            .delete()
            .catch(() => {});
      baseTs = ts;
      dirty = JSON.stringify(SE.toJSON()) !== doc;
      autosave();
      toast('Saved');
    } catch (e) {
      say('Not stored: ' + (e && e.code === 'quota_exceeded' ? 'the store is full' : 'try again') + '. Kept in this browser.');
      toast('The save did not go through. Your work is still kept in this browser.');
    }
    saving = false;
  }
  ED.save = save;
  function openDoc(d) {
    undo.length = redo.length = 0;
    txn = null;
    sel = [];
    const R = SE.allRects();
    SE.fromJSON(d);
    SE.refresh([...R, ...SE.allRects(), [1e9, 1e9, 1e9, 1e9]]);
    findRes = null;
    drawPanel();
    drawTop();
  }
  function versions() {
    if (!db) {
      dialog(
        'Versions',
        el('p', { textContent: 'Versions need the page store, and this view does not have it. Use File to keep copies.' }),
        btn('Close', closeDlg)
      );
      return;
    }
    const L = (head && head.list) || [];
    dialog(
      'Saved versions',
      el('p', {
        textContent: L.length
          ? 'Opening one replaces what is on screen. Save first if you want to keep that.'
          : 'No saves of this site yet.'
      }),
      el(
        'ul',
        { cls: 'edL' },
        L.map(v =>
          el(
            'li',
            {},
            el('span', { cls: 'nm', textContent: `${new Date(v.ts).toLocaleString()}${v.name ? ' · ' + v.name : ''} · ${v.items} items` }),
            btn('Open', async () => {
              try {
                const d = await readDb(SE.site, v.ts, v.n);
                closeDlg();
                openDoc(d);
                dirty = v !== L[0];
                baseTs = v.ts;
                changed();
                toast('Opened. Press Save to make it the current one.');
              } catch (e) {
                toast('That version could not be read.');
              }
            })
          )
        )
      ),
      btn('Close', closeDlg)
    );
  }
  const fileName = () => `${SE.site}-edits.json`;
  async function exportFile() {
    const text = JSON.stringify(SE.toJSON(), null, 1);
    if (dl) {
      try {
        await dl.save({ filename: fileName(), data: text });
        toast('File saved');
        return;
      } catch (e) {
        if (e && e.code === 'declined') return;
      }
    }
    const ta = el('textarea', { value: text, readOnly: true, rows: 10, style: 'width:100%' });
    dialog(
      'Copy the edits',
      el('p', { textContent: 'This view cannot save files. Copy the text and keep it, or paste it to Claude.' }),
      ta,
      el(
        'div',
        { cls: 'edRow' },
        btn(
          'Copy',
          () => {
            ta.select();
            navigator.clipboard.writeText(text).then(
              () => toast('Copied'),
              () => toast('Press Ctrl+C to copy')
            );
          },
          { cls: 'go' }
        ),
        btn('Close', closeDlg)
      )
    );
  }
  function importText(t) {
    let d;
    try {
      d = JSON.parse(t);
    } catch (e) {
      toast('That is not an edits file.');
      return;
    }
    const bad = SE.check(d);
    if (bad) {
      toast(bad);
      return;
    }
    const go = () => {
      closeDlg();
      openDoc(d);
      changed();
      toast('Opened');
    };
    if (d.site !== SE.site) switchSite(d.site, go);
    else go();
  }
  function fileDlg() {
    const f = el('input', {
      type: 'file',
      accept: '.json,application/json',
      on: {
        change: () => {
          const x = f.files[0];
          if (x) x.text().then(importText);
        }
      }
    });
    dialog(
      'File',
      el('p', { textContent: 'One file holds every edit of this site. The game reads the same file.' }),
      el(
        'div',
        { cls: 'edRow' },
        btn(
          'Save as a file',
          () => {
            closeDlg();
            exportFile();
          },
          { cls: 'go' }
        )
      ),
      el('h4', { textContent: 'Open a file' }),
      f,
      el('h4', { textContent: 'Start over' }),
      el('p', { textContent: 'Takes every edit off this site. You can undo it.' }),
      el(
        'div',
        { cls: 'edRow' },
        btn(
          'Remove all edits',
          () => {
            closeDlg();
            tx('remove all edits', () => {
              SE.items = [];
              for (const k of GR)
                for (const c of [...SE[k].m.keys()]) {
                  const [i, j] = c.split(',').map(Number);
                  for (let a = 0; a < 32; a++) for (let b = 0; b < 32; b++) SE[k].set(i * 32 + a, j * 32 + b, 0);
                }
            });
            sel = [];
            drawPanel();
          },
          { cls: 'bad' }
        ),
        btn('Close', closeDlg)
      )
    );
  }

  /* ---------- Looking at the ground under the mouse ---------- */
  const rO = new V3(),
    rD = new V3(),
    solidH = (x, z) => Math.max(SE.api.drawnH(x, z), SW.worlds[SE.site].surface(x, z));
  const ray = (sx, sy) => {
    rO.copy(camera.position);
    rD.set((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1, 0.5)
      .unproject(camera)
      .sub(rO)
      .normalize();
  };
  function groundHit(sx, sy, out) {
    ray(sx, sy);
    let t = 0,
      pt = 0;
    const at = q => rO.y + rD.y * q - solidH(rO.x + rD.x * q, rO.z + rD.z * q);
    for (let i = 0; i < 400 && t < 30000; i++) {
      const h = at(t);
      if (h < 0) {
        let a = pt,
          b = t;
        for (let k = 0; k < 18; k++) {
          const m = (a + b) / 2;
          if (at(m) < 0) b = m;
          else a = m;
        }
        out.hit = true;
        out.t = b;
        out.x = rO.x + rD.x * b;
        out.z = rO.z + rD.z * b;
        out.y = solidH(out.x, out.z);
        return out;
      }
      pt = t;
      t += Math.max(1.5, h * (rD.y < -0.3 ? 0.7 : 0.45));
    }
    out.hit = false;
    out.t = 1e9;
    return out;
  }
  function rayBox(b) {
    // distance along the ray to an upright turned box, or -1
    const ox = rO.x - b.x,
      oz = rO.z - b.z,
      lx = ox * b.c - oz * b.s,
      lz = ox * b.s + oz * b.c,
      dx = rD.x * b.c - rD.z * b.s,
      dz = rD.x * b.s + rD.z * b.c;
    let a = 0,
      c = 1e9;
    for (const [o, d, lo, hi] of [
      [lx, dx, -b.hw, b.hw],
      [rO.y, rD.y, b.y0, b.y1],
      [lz, dz, -b.hd, b.hd]
    ]) {
      if (Math.abs(d) < 1e-9) {
        if (o < lo || o > hi) return -1;
        continue;
      }
      let p = (lo - o) / d,
        q = (hi - o) / d;
      if (p > q) [p, q] = [q, p];
      a = Math.max(a, p);
      c = Math.min(c, q);
      if (a > c) return -1;
    }
    return a;
  }
  const NICE = { chalet: 'House', office: 'Flight park office', shop: 'Shop', container: 'Container', RV: 'RV', cliff: '' };
  /* What is under the mouse: an added piece, or something the site built (as a new, not yet stored record). */
  function pick(sx, sy, trees) {
    const g = groundHit(sx, sy, {}),
      P = SE.parts;
    let best = g.t + 6,
      r = null;
    for (const b of P.parts.boxes) {
      if (b.fn || b.gate || b.y1 < -1e8) continue;
      const t = rayBox(b);
      if (t >= 0 && t < best) {
        best = t;
        r = b;
      }
    }
    let it = null;
    if (r) it = r.item || origOf(r);
    for (const o of SE.items) {
      if (o.t !== 'obj' || o.off) continue;
      const pc = PCS.byKey[o.k];
      if (!pc || Array.isArray(pc.solid)) continue;
      const bs = PCS.geometry(o.k).boundingSphere,
        s = o.s || 1,
        y = E.gridH(o.x, o.z) + bs.center.y * s,
        dx = o.x - rO.x,
        dy = y - rO.y,
        dz = o.z - rO.z,
        t = dx * rD.x + dy * rD.y + dz * rD.z,
        d2 = dx * dx + dy * dy + dz * dz - t * t;
      if (t > 0 && t < best && d2 < (bs.radius * s * 0.75) ** 2) {
        best = t;
        it = o;
      }
    }
    if (trees && !hideWoods)
      for (const q of P.trees) {
        if (q.t.y < -1e6) continue;
        const dx = q.x - rO.x,
          dz = q.z - rO.z,
          h = P.parts.treeH * q.t.s2,
          y = q.t.y + h * 0.45,
          t = dx * rD.x + (y - rO.y) * rD.y + dz * rD.z;
        if (t <= 0 || t >= best || t > 900) continue;
        const ex = rO.x + rD.x * t - q.x,
          ey = rO.y + rD.y * t - y,
          ez = rO.z + rD.z * t - q.z;
        if (Math.hypot(ex, ez) < 1.9 * q.t.s && Math.abs(ey) < h * 0.5) {
          best = t;
          it = { t: 'orig', tree: true, off: true, x: q.x, z: q.z, name: 'Tree', hw: 1, hd: 1, y0: q.t.y, y1: q.t.y + h, _new: true };
        }
      }
    return it;
  }
  function origOf(b) {
    // a record for something the site built; boxes of the same building that touch are taken together
    const ex = SE.items.find(
      i =>
        i.t === 'orig' &&
        !i.tree &&
        (i.nx === undefined
          ? SE.inFoot(i, b.x, b.z, 0.5)
          : Math.hypot(b.x - i.nx, b.z - i.nz) < Math.max(i.hw, i.hd) * (i.ns || 1) + 0.5) &&
        !i.off
    );
    if (ex) return ex;
    const q = SE.parts.boxes.find(q => q.b === b);
    if (!q || q.b.fn) return null;
    if (b.kind === 'cliff') return null;
    const it = {
      t: 'orig',
      x: q.x,
      z: q.z,
      hw: q.hw,
      hd: q.hd,
      rot: Math.atan2(q.s, q.c),
      y0: q.y0,
      y1: q.y1,
      name: NICE[b.kind] || b.kind[0].toUpperCase() + b.kind.slice(1),
      _new: true
    };
    if (b.kind !== 'chalet')
      for (let n = 0; n < 3; n++)
        for (const o of SE.parts.boxes) {
          if (o === q || o.b.fn || o.b.kind !== b.kind || Math.hypot(o.x - it.x, o.z - it.z) > o.r + Math.hypot(it.hw, it.hd) + 1.5)
            continue; // grow the footprint over its neighbours, in the first box's own turn
          const c = Math.cos(it.rot),
            s = Math.sin(it.rot);
          let u0 = -it.hw,
            u1 = it.hw,
            v0 = -it.hd,
            v1 = it.hd;
          for (const [i, j] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1]
          ]) {
            const x = o.x + o.c * o.hw * i + o.s * o.hd * j - it.x,
              z = o.z - o.s * o.hw * i + o.c * o.hd * j - it.z,
              u = c * x - s * z,
              v = s * x + c * z;
            u0 = Math.min(u0, u);
            u1 = Math.max(u1, u);
            v0 = Math.min(v0, v);
            v1 = Math.max(v1, v);
          }
          if (u1 - u0 > 120 || v1 - v0 > 120) continue;
          const mu = (u0 + u1) / 2,
            mv = (v0 + v1) / 2;
          it.x += c * mu + s * mv;
          it.z += -s * mu + c * mv;
          it.hw = (u1 - u0) / 2;
          it.hd = (v1 - v0) / 2;
          it.y0 = Math.min(it.y0, o.y0);
          it.y1 = Math.max(it.y1, o.y1);
        }
    return it;
  }
  ED.pick = pick;
  ED.origOf = origOf;
  const posOf = it =>
    it.t === 'orig'
      ? { x: it.nx === undefined ? it.x : it.nx, z: it.nz === undefined ? it.z : it.nz }
      : it.t === 'path'
        ? { x: it.pts.reduce((a, p) => a + p[0], 0) / it.pts.length, z: it.pts.reduce((a, p) => a + p[1], 0) / it.pts.length }
        : it;
  const nameOf = it =>
    it.t === 'orig'
      ? it.name || 'Building'
      : it.t === 'tp'
        ? it.name
        : it.t === 'gate'
          ? `Gate ${it.n}`
          : it.t === 'lift'
            ? { thermal: 'Thermal', sink: 'Sink', zone: 'Lift area' }[it.k]
            : it.t === 'ramp'
              ? it.bare
                ? 'Launch spot'
                : 'Launch ramp'
              : it.t === 'wipe'
                ? 'Erased patch'
                : (PCS.byKey[it.k] || { name: it.k }).name;
  // make sure a picked original is a stored item before it changes
  const store1 = it => {
    if (it._new) add(it);
    return it;
  };

  /* ---------- Doing things to the selection ---------- */
  function del() {
    if (!sel.length) return;
    const L = sel;
    tx('delete', () => {
      for (const it of L) {
        if (it.t === 'orig') {
          store1(it);
          it.off = true;
        } else SE.items.splice(SE.items.indexOf(it), 1);
      }
      renum();
    });
    toast(L.length === 1 ? nameOf(L[0]) + (L[0].t === 'orig' ? ' hidden' : ' deleted') : `${L.length} things removed`);
    sel = [];
    drawPanel();
  }
  function putAt(it, x, z) {
    if (it.t === 'orig') {
      it.nx = x;
      it.nz = z;
      if (it.nr === undefined) it.nr = 0;
    } else if (it.t === 'path') {
      const c = posOf(it),
        dx = x - c.x,
        dz = z - c.z;
      it.pts = it.pts.map(p => [p[0] + dx, p[1] + dz]);
    } else {
      it.x = x;
      it.z = z;
    }
  }
  const settleY = it => {
    if (it.t === 'land' && it.shape === 'level') {
      const y0 = it.y,
        k = SE.items.indexOf(it);
      if (k >= 0) SE.items.splice(k, 1);
      SE.reindex();
      it.y = SE.groundH(it.x, it.z);
      if (k >= 0) SE.items.splice(k, 0, it);
      SE.reindex();
      return y0;
    }
  };
  function turn(a) {
    if (tool === 'piece') {
      ghostR += a;
      return;
    }
    if (!sel.length) return;
    tx('turn', () => {
      const c = sel.reduce(
          (s, i) => {
            const p = posOf(i);
            return [s[0] + p.x / sel.length, s[1] + p.z / sel.length];
          },
          [0, 0]
        ),
        C = Math.cos(a),
        S1 = Math.sin(a);
      for (const it of sel) {
        if (it.tree) continue;
        store1(it);
        const p = posOf(it),
          dx = p.x - c[0],
          dz = p.z - c[1],
          nx = c[0] + C * dx + S1 * dz,
          nz = c[1] - S1 * dx + C * dz;
        if (it.t === 'orig') {
          putAt(it, nx, nz);
          it.nr = (it.nr || 0) + a;
        } else if (it.t === 'path')
          it.pts = it.pts.map(([x, z]) => {
            const ex = x - c[0],
              ez = z - c[1];
            return [c[0] + C * ex + S1 * ez, c[1] - S1 * ex + C * ez];
          });
        else {
          if (sel.length > 1) putAt(it, nx, nz);
          it.r = (it.r || 0) + a;
        }
      }
    });
    drawPanel();
  }
  function dup() {
    const L = sel.filter(i => i.t !== 'orig' && i.t !== 'wipe');
    if (!L.length) {
      toast('Pieces you added can be copied. Things the map built cannot.');
      return;
    }
    tx('duplicate', () => {
      sel = L.map(i => {
        const c = clone(i);
        if (c.pts) c.pts = c.pts.map(p => [p[0] + 12, p[1] + 12]);
        else {
          c.x += 12;
          c.z += 12;
        }
        if (c.t === 'tp' || c.t === 'gate') c.n = seqOf(c.t).length + 1;
        if (c.launch) c.launch = false;
        settleY(c);
        return add(c);
      });
    });
    drawPanel();
  }
  const seqOf = t => (t === 'gate' ? SE.gates() : SE.tps()),
    renum = () => {
      for (const t of ['tp', 'gate'])
        seqOf(t).forEach((q, n) => {
          q.n = n + 1;
        });
    };
  let clip = null;
  const copy = () => {
    clip = sel.filter(i => i.t !== 'orig' && i.t !== 'wipe').map(clone);
    if (clip.length) toast(`${clip.length} copied`);
  };
  function paste() {
    if (!clip || !clip.length || !cur.hit) return;
    const c = clip.map(posOf).reduce((s, p) => [s[0] + p.x / clip.length, s[1] + p.z / clip.length], [0, 0]);
    tx('paste', () => {
      sel = clip.map(i => {
        const n = clone(i),
          p = posOf(n);
        putAt(n, cur.x + p.x - c[0], cur.z + p.z - c[1]);
        if (n.t === 'tp' || n.t === 'gate') n.n = seqOf(n.t).length + 1;
        settleY(n);
        return add(n);
      });
    });
    drawPanel();
  }
  const setItems = (pc, x, z, r) =>
    pc.set.map(([k, u, v, d = 0, s = 1, c]) => {
      const w = SE.toWorld({ x, z, r }, u, v),
        q = PCS.byKey[k],
        it = { t: 'obj', k, x: w.x, z: w.z, r: r + (d * Math.PI) / 180, s };
      if (c !== undefined) it.c = c;
      else if (q.tint !== undefined) it.c = q.tint;
      return it;
    });
  function placePiece(x, z) {
    const pc = PCS.byKey[opt.piece];
    if (!pc) return;
    let it;
    if (pc.set) {
      tx('place ' + pc.name.toLowerCase(), () => {
        sel = setItems(pc, x, z, ghostR).map(add);
      });
      drawPanel();
      return sel;
    }
    if (pc.land) {
      it = Object.assign({ t: 'land', k: pc.key, x, z, r: ghostR, seed: Math.floor(Math.random() * 900) + 1 }, pc.land);
      if (pc.land.shape === 'level') it.y = SE.groundH(x, z);
    } else if (pc.ramp) it = Object.assign({ t: 'ramp', x, z, r: ghostR, launch: false }, pc.ramp);
    else {
      it = { t: 'obj', k: pc.key, x, z, r: ghostR, s: 1 };
      if (pc.tint !== undefined) it.c = pc.tint;
      if (pc.scatter && opt.rnd) {
        it.r = Math.random() * 6.283;
        it.s = 0.75 + Math.random() * 0.55;
      }
    }
    tx('place ' + pc.name.toLowerCase(), () => add(it));
    if (!pc.scatter) {
      sel = [it];
      drawPanel();
    }
    return it;
  }

  /* ---------- Brushes ---------- */
  const brushR = () => ({ ground: opt.gR, forest: opt.fR, paint: opt.pR, erase: opt.eR })[tool] || 0,
    CELL = SE.CELL;
  const cells = (x, z, R, f) => {
    for (let i = Math.floor((x - R) / CELL); i <= Math.ceil((x + R) / CELL); i++)
      for (let j = Math.floor((z - R) / CELL); j <= Math.ceil((z + R) / CELL); j++) {
        const d = Math.hypot(i * CELL - x, j * CELL - z) / R;
        if (d < 1) f(i, j, d);
      }
  };
  let st = null; // the stroke under way: { rect, y0, last, t }
  const grow = (x, z, R) => {
    const r = st.rect;
    r[0] = Math.min(r[0], x - R);
    r[1] = Math.min(r[1], z - R);
    r[2] = Math.max(r[2], x + R);
    r[3] = Math.max(r[3], z + R);
  };
  function dab(x, z, dt) {
    const R = brushR(),
      rect = [x - R - 12, z - R - 12, x + R + 12, z + R + 12];
    grow(x, z, R + 14);
    if (tool === 'ground') {
      const G = SE.ground,
        k = opt.gS * dt,
        new_ = [];
      cells(x, z, R, (i, j, d) => {
        const w = smooth(1, 0.25, d),
          X = i * CELL,
          Z = j * CELL,
          g = G.get(i, j),
          h = SE.groundH(X, Z);
        let v = g;
        if (opt.ground === 'raise') v = g + k * w;
        else if (opt.ground === 'lower') v = g - k * w;
        else if (opt.ground === 'flat') v = g + (st.y0 - h) * Math.min(1, k * 0.5) * w;
        else if (opt.ground === 'rough')
          v = g + k * 0.35 * w * (vnoise(X * 0.045 + st.seed, Z * 0.045) + 0.5 * vnoise(X * 0.11, Z * 0.11 + st.seed));
        else if (opt.ground === 'smooth') {
          let s = 0;
          for (const [a, b] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
            [-1, -1],
            [1, 1],
            [-1, 1],
            [1, -1]
          ])
            s += SE.groundH(X + a * CELL, Z + b * CELL);
          v = g + (s / 8 - h) * Math.min(1, k * 0.8) * w;
        } else if (opt.ground === 'undo') v = g * (1 - Math.min(1, k * 0.6) * w);
        new_.push([i, j, v]);
      });
      for (const [i, j, v] of new_) G.set(i, j, v);
      SE.refresh([rect], { live: true });
    } else if (tool === 'forest')
      cells(x, z, R + 6, (i, j, d) => {
        const F = SE.forest,
          f = F.get(i, j),
          w = smooth(1, 0.75, d);
        F.set(i, j, opt.forest === 'cut' ? Math.min(f, -w) : opt.forest === 'plant' ? Math.max(f, w) : w > 0.4 ? 0 : f);
      });
    else if (tool === 'paint') cells(x, z, R + 3, (i, j) => SE.paint.set(i, j, opt.paint));
    else if (tool === 'erase') {
      if (opt.eT) cells(x, z, R + 6, (i, j, d) => SE.forest.set(i, j, Math.min(SE.forest.get(i, j), -smooth(1, 0.75, d))));
      if (opt.eB)
        for (const q of SE.parts.boxes) {
          if (q.b.fn || q.b.gate || q.b.kind === 'cliff' || q.b.y1 < -1e8 || Math.hypot(q.b.x - x, q.b.z - z) > R) continue;
          const it = origOf(q.b);
          if (it) {
            store1(it);
            it.off = true;
            q.b.y1 = q.b.y0 = -1e9;
          }
        }
      if (opt.eP)
        for (const it of SE.items.filter(i => (i.t === 'obj' || i.t === 'ramp') && Math.hypot(i.x - x, i.z - z) < R))
          SE.items.splice(SE.items.indexOf(it), 1);
      if (opt.eM && (!st.lw || Math.hypot(st.lw[0] - x, st.lw[1] - z) > R * 0.6)) {
        st.lw = [x, z];
        add({ t: 'wipe', x, z, rad: R });
      }
    }
  }
  function strokeStep(dt) {
    if (!st || !cur.hit) return;
    const cont = tool === 'ground',
      L = st.last,
      R = brushR();
    if (!cont && L && Math.hypot(cur.x - L[0], cur.z - L[1]) < R * 0.25) return;
    if (L && !cont) {
      const d = Math.hypot(cur.x - L[0], cur.z - L[1]),
        n = Math.min(12, Math.ceil(d / (R * 0.5)));
      for (let i = 1; i < n; i++) dab(lerp(L[0], cur.x, i / n), lerp(L[1], cur.z, i / n), dt);
    }
    dab(cur.x, cur.z, dt);
    st.last = [cur.x, cur.z];
    st.any = true;
    st.t += dt;
    if (st.t > (cont ? 0.4 : 0.22)) {
      st.t = 0;
      const N = SE.parts.parts.near,
        r = st.rect,
        inN = r[0] > N.x0 + 20 && r[2] < N.x1 - 20 && r[1] > N.z0 + 20 && r[3] < N.z1 - 20;
      if (!cont || !inN) SE.refresh([st.rect.slice()]);
      st.rect = [1e9, 1e9, -1e9, -1e9];
      grow(cur.x, cur.z, R + 14);
    }
  }

  /* ---------- Mouse and keys ---------- */
  const evHit = e => {
    cur.sx = e.clientX;
    cur.sy = e.clientY;
    groundHit(e.clientX, e.clientY, cur);
  };
  const isBrush = () => ['ground', 'forest', 'paint', 'erase'].includes(tool);
  cv.addEventListener(
    'pointerdown',
    e => {
      if (!running) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      try {
        cv.setPointerCapture(e.pointerId);
      } catch (x) {
        /* gone */
      }
      evHit(e);
      if (e.button === 2 || (e.button === 0 && e.altKey)) {
        down = {
          m: e.altKey && cur.hit ? 'orbit' : 'look',
          x: e.clientX,
          y: e.clientY,
          p: cur.hit ? { x: cur.x, y: cur.y, z: cur.z } : null
        };
        document.body.classList.add('navigating');
        return;
      }
      if (e.button === 1 || (e.button === 0 && kd.Space)) {
        down = { m: 'pan', x: e.clientX, y: e.clientY, d: cur.hit ? cur.t : 500 };
        document.body.classList.add('navigating');
        return;
      }
      if (e.button !== 0) return;
      if (isBrush()) {
        if (!cur.hit) return;
        begin({ ground: 'shape ground', forest: 'forest brush', paint: 'ground colour', erase: 'erase' }[tool]);
        st = { rect: [1e9, 1e9, -1e9, -1e9], y0: SE.groundH(cur.x, cur.z), last: null, t: 0, seed: Math.random() * 100 };
        down = { m: 'brush' };
        strokeStep(0.03);
        return;
      }
      if (tool === 'piece') {
        const pc = PCS.byKey[opt.piece];
        if (!cur.hit || !pc) return;
        if (pc.scatter && opt.scatter) {
          begin('scatter ' + pc.name.toLowerCase());
          down = { m: 'scatter', last: null };
          scatter();
          return;
        }
        placePiece(cur.x, cur.z);
        return;
      }
      if (tool === 'line') {
        if (!cur.hit) return;
        linePts = linePts || [];
        linePts.push([cur.x, cur.z]);
        drawPanel();
        return;
      }
      if (tool === 'task') {
        if (!cur.hit) return;
        tx('add turnpoint', () => {
          sel = [add({ t: 'tp', n: SE.tps().length + 1, name: 'TP ' + (SE.tps().length + 1), x: cur.x, z: cur.z, rad: 250 })];
        });
        drawPanel();
        return;
      }
      if (tool === 'gate') {
        if (!cur.hit) return;
        tx('add gate', () => {
          sel = [
            add(
              Object.assign(
                { t: 'gate', k: opt.gate, n: SE.gates().length + 1, x: cur.x, z: cur.z },
                opt.gate === 'ring' ? { rad: 22, up: 45 } : { w: 40, h: 22 }
              )
            )
          ];
        });
        drawPanel();
        return;
      }
      if (tool === 'lift') {
        if (!cur.hit) return;
        const D = { thermal: { rad: 110, s: 3.5 }, sink: { rad: 130, s: -2.5 }, zone: { rad: 300, s: 1.5 } }[opt.lift];
        tx('add lift', () => {
          sel = [add(Object.assign({ t: 'lift', k: opt.lift, x: cur.x, z: cur.z }, D))];
        });
        drawPanel();
        return;
      }
      // select
      const it = pick(e.clientX, e.clientY, true),
        same = it && sel.find(i => i === it || (it._new && i.t === 'orig' && Math.hypot(i.x - it.x, i.z - it.z) < 0.5));
      if (!it && e.shiftKey) {
        down = { m: 'box', x: e.clientX, y: e.clientY };
        return;
      }
      if (e.shiftKey) sel = same ? sel.filter(i => i !== same) : [...sel, it];
      else if (!same) sel = it ? [it] : [];
      drawPanel();
      if (it && cur.hit) startMove(e, it);
    },
    true
  );
  function startMove(e, it) {
    down = { m: 'move', x: e.clientX, y: e.clientY, on: false, g: { x: cur.x, z: cur.z }, from: null, it };
  }
  function moveSel(nx, nz) {
    if (!down.from) {
      down.from = sel.map(posOf).map(p => ({ x: p.x, z: p.z }));
      begin('move');
      sel.forEach(store1);
      down.seen = sel.map(i => (i.t === 'tp' || i.t === 'lift' ? null : SE.bounds(i))).filter(Boolean);
    }
    const dx = nx - down.g.x,
      dz = nz - down.g.z;
    sel.forEach((it, k) => {
      if (!it.tree) putAt(it, down.from[k].x + dx, down.from[k].z + dz);
    });
    const heavy = sel.some(i => i.t === 'land' || i.t === 'path' || i.t === 'ramp');
    if (!heavy) {
      const R = sel.filter(i => i.t !== 'tp' && i.t !== 'lift').map(SE.bounds);
      SE.refresh([...down.seen, ...R, [1e9, 1e9, 1e9, 1e9]], { itemsOnly: true });
    }
  }
  let mvQ = null;
  window.addEventListener(
    'pointermove',
    e => {
      if (!running) return;
      const onCv = e.target === cv || down;
      if (onCv) evHit(e);
      else cur.hit = false;
      if (!down) return;
      const dx = e.clientX - (down.x || 0),
        dy = e.clientY - (down.y || 0);
      if (down.m === 'look') {
        cam.yaw -= dx * 0.0045;
        cam.pit = clamp(cam.pit - dy * 0.0045, -1.55, 1.2);
        cam.top = false;
        down.x = e.clientX;
        down.y = e.clientY;
      } else if (down.m === 'orbit') {
        const p = down.p,
          a = -dx * 0.006,
          C = Math.cos(a),
          S1 = Math.sin(a),
          ex = cam.x - p.x,
          ez = cam.z - p.z;
        cam.x = p.x + C * ex + S1 * ez;
        cam.z = p.z - S1 * ex + C * ez;
        cam.yaw += a;
        const ny = clamp(cam.pit - dy * 0.004, -1.5, 0.1),
          d = Math.hypot(cam.x - p.x, cam.y - p.y, cam.z - p.z),
          hd = Math.hypot(cam.x - p.x, cam.z - p.z) || 1,
          el0 = Math.asin(clamp((cam.y - p.y) / d, -1, 1)),
          el1 = clamp(el0 - (ny - cam.pit), 0.05, 1.5),
          k = (d * Math.cos(el1)) / hd;
        cam.x = p.x + (cam.x - p.x) * k;
        cam.z = p.z + (cam.z - p.z) * k;
        cam.y = p.y + d * Math.sin(el1);
        cam.pit -= el1 - el0;
        cam.top = false;
        down.x = e.clientX;
        down.y = e.clientY;
      } else if (down.m === 'pan') {
        const k = (down.d * 2 * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight,
          C = Math.cos(cam.yaw),
          S1 = Math.sin(cam.yaw),
          f = (dy * k) / Math.max(0.35, Math.sin(-cam.pit));
        cam.x += -dx * k * C - f * S1;
        cam.z += dx * k * S1 - f * C;
        down.x = e.clientX;
        down.y = e.clientY;
      } else if (down.m === 'move') {
        if (!down.on && Math.hypot(dx, dy) < 5) return;
        down.on = true;
        if (cur.hit) mvQ = [cur.x, cur.z];
      } else if (down.m === 'pt') {
        down.on = true;
        if (cur.hit) {
          if (!txn) begin('move point');
          down.it.pts[down.i] = [cur.x, cur.z];
        }
      } else if (down.m === 'box') {
        Object.assign(boxEl.style, {
          left: Math.min(e.clientX, down.x) + 'px',
          top: Math.min(e.clientY, down.y) + 'px',
          width: Math.abs(dx) + 'px',
          height: Math.abs(dy) + 'px'
        });
        boxEl.hidden = false;
      }
    },
    true
  );
  window.addEventListener(
    'pointerup',
    e => {
      if (!running || !down) return;
      const d = down;
      down = null;
      document.body.classList.remove('navigating');
      if (d.m === 'brush') {
        const s = st;
        st = null;
        commit({ refresh: false });
        if (s && undo.length) refreshRec(undo[undo.length - 1]);
        drawPanel();
      } else if (d.m === 'scatter') {
        commit();
        drawPanel();
      } else if (d.m === 'move' && d.from) {
        if (mvQ) {
          down = d;
          moveSel(...mvQ);
          down = null;
          mvQ = null;
        }
        sel.forEach(settleY);
        commit();
        drawPanel();
      } else if (d.m === 'pt' && txn) {
        commit();
        drawPanel();
      } else if (d.m === 'box') {
        boxEl.hidden = true;
        boxSelect(Math.min(d.x, e.clientX), Math.min(d.y, e.clientY), Math.max(d.x, e.clientX), Math.max(d.y, e.clientY));
      }
    },
    true
  );
  const prj = new V3(),
    toScreen = (x, y, z) => {
      prj.set(x, y, z).project(camera);
      return { x: ((prj.x + 1) / 2) * innerWidth, y: ((1 - prj.y) / 2) * innerHeight, ok: prj.z < 1 && prj.z > -1 };
    };
  function boxSelect(x0, y0, x1, y1) {
    const inn = (x, y, z) => {
        const s = toScreen(x, y, z);
        return s.ok && s.x > x0 && s.x < x1 && s.y > y0 && s.y < y1;
      },
      L = [],
      near = q => Math.hypot(q.x - cam.x, q.z - cam.z) < 4000;
    for (const it of SE.items) {
      if (it.off || it.t === 'wipe' || it.t === 'lay') continue;
      const p = posOf(it);
      if (inn(p.x, solidH(p.x, p.z) + 2, p.z)) L.push(it);
    }
    for (const q of SE.parts.boxes)
      if (!q.b.fn && !q.b.gate && q.b.y1 > -1e8 && q.b.kind !== 'cliff' && near(q.b) && inn(q.b.x, q.b.y0 + 3, q.b.z)) {
        const o = origOf(q.b);
        if (o && !L.some(i => i === o || (i.t === 'orig' && Math.hypot(i.x - o.x, i.z - o.z) < 0.5))) L.push(o);
      }
    sel = [...sel, ...L.filter(i => !sel.includes(i))].slice(0, 600);
    drawPanel();
  }
  ED.boxSelect = boxSelect;
  function scatter() {
    const pc = PCS.byKey[opt.piece],
      L = down.last;
    if (!cur.hit || (L && Math.hypot(L[0] - cur.x, L[1] - cur.z) < opt.dens)) return;
    down.last = [cur.x, cur.z];
    const a = Math.random() * 6.283,
      r = Math.random() * opt.dens * 0.6,
      it = add({
        t: 'obj',
        k: pc.key,
        x: cur.x + Math.cos(a) * r,
        z: cur.z + Math.sin(a) * r,
        r: Math.random() * 6.283,
        s: 0.75 + Math.random() * 0.55
      });
    if (pc.tint !== undefined) it.c = pc.tint;
    SE.itemsChanged();
  }
  cv.addEventListener(
    'wheel',
    e => {
      if (!running) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      evHit(e);
      const d = cur.hit ? cur.t : 800,
        k = 1 - Math.exp(-Math.abs(e.deltaY) * 0.0014 * (e.deltaMode ? 20 : 1)),
        m = (e.deltaY < 0 ? 1 : -1.15) * d * k;
      ray(e.clientX, e.clientY);
      cam.x += rD.x * m;
      cam.y += rD.y * m;
      cam.z += rD.z * m;
    },
    { capture: true, passive: false }
  );
  window.addEventListener(
    'contextmenu',
    e => {
      if (running && !/input|textarea/i.test(e.target.tagName)) e.preventDefault();
    },
    true
  );
  const finishLine = () => {
    if (linePts && linePts.length > 1) {
      const k = opt.line,
        pts = linePts,
        ln = PCS.byKey[k].line;
      linePts = null;
      tx('add ' + PCS.byKey[k].name.toLowerCase(), () => {
        sel = [add(Object.assign({ t: 'path', k, pts, seed: Math.floor(Math.random() * 900) + 1 }, ln.w ? { w: ln.w } : {}))];
      });
    }
    linePts = null;
    drawPanel();
  };
  window.addEventListener(
    'keydown',
    e => {
      if (e.code === 'F2') {
        e.preventDefault();
        if (running) ED.fly('launch');
        else if (!back.hidden) ED.edit();
        return;
      }
      if (!running) return;
      const typing = /^(input|textarea|select)$/i.test(e.target.tagName) && !/range|checkbox/.test(e.target.type),
        mod = e.ctrlKey || e.metaKey;
      e.stopImmediatePropagation();
      if (!dlg.hidden) {
        if (e.code === 'Escape') closeDlg();
        return;
      }
      if (typing) {
        if (e.code === 'Escape') e.target.blur();
        if (mod && e.code === 'KeyS') {
          e.preventDefault();
          e.target.blur();
          save();
        }
        return;
      }
      if (mod) {
        const f = {
          KeyZ: () => (e.shiftKey ? ED.redo() : ED.undo()),
          KeyY: ED.redo,
          KeyS: () => save(),
          KeyD: dup,
          KeyC: copy,
          KeyV: paste
        }[e.code];
        if (f) {
          e.preventDefault();
          f();
        }
        return;
      }
      kd[e.code] = true;
      if (/^(Arrow|Space|Page)/.test(e.code)) e.preventDefault();
      if (e.repeat && !/^(Bracket|Page)/.test(e.code)) return;
      const t = TOOLS.find(q => q && 'Key' + q[2] === e.code);
      if (t) {
        setTool(t[0]);
        return;
      }
      const a = e.shiftKey ? Math.PI / 2 : Math.PI / 12;
      (
        ({
          Delete: del,
          Backspace: del,
          KeyR: () => turn(a),
          Comma: () => turn(Math.PI / 36),
          Period: () => turn(-Math.PI / 36),
          Enter: finishLine,
          Escape: () => {
            if (linePts) {
              linePts = null;
              drawPanel();
            } else if (sel.length) {
              sel = [];
              drawPanel();
            } else setTool('select');
          },
          KeyH: toggleWoods,
          KeyM: topView,
          KeyJ: focusSel,
          BracketLeft: () => sizeBrush(1 / 1.2),
          BracketRight: () => sizeBrush(1.2),
          PageUp: () => lift1(0.5),
          PageDown: () => lift1(-0.5)
        })[e.code] || (() => {})
      )();
    },
    true
  );
  window.addEventListener(
    'keyup',
    e => {
      kd[e.code] = false;
      if (running) e.stopImmediatePropagation();
    },
    true
  );
  window.addEventListener('blur', () => {
    for (const k in kd) kd[k] = false;
  });
  const lift1 = d => {
    const L = sel.filter(i => (i.t === 'obj' || i.t === 'orig' || i.t === 'ramp') && !i.tree);
    if (L.length)
      tx('height', () => {
        for (const it of L) {
          store1(it);
          const k = it.t === 'obj' ? 'dy' : it.t === 'ramp' ? 'lift' : 'ny';
          it[k] = (it[k] || 0) + d;
        }
      });
    drawPanel();
  };
  const sizeBrush = k => {
    const n = { ground: 'gR', forest: 'fR', paint: 'pR', erase: 'eR' }[tool];
    if (n) {
      opt[n] = clamp(Math.round(opt[n] * k), 8, 400);
      keepOpt();
      drawPanel();
    }
  };
  function toggleWoods() {
    hideWoods = !hideWoods;
    applyWoods();
    drawTop();
    toast(hideWoods ? 'Woods hidden, only here in the editor' : 'Woods shown');
  }
  function applyWoods() {
    if (SW.canopy) SW.canopy.mat.visible = !(hideWoods || findOpen);
    const T = SE.parts && SE.parts.parts.treeTiles[0];
    if (T) T.im.material.visible = !(hideWoods || findOpen);
  }
  const setOpen = v => {
    if (findOpen !== v) {
      findOpen = v;
      applyWoods();
    }
  }; // the woods step aside while you go through a check, or you would look at leaves
  function topView() {
    cam.top = !cam.top;
    if (cam.top) {
      const g = groundHit(innerWidth / 2, innerHeight / 2, {});
      if (g.hit) {
        cam.x = g.x;
        cam.z = g.z;
        cam.y = Math.max(g.y + 900, cam.y);
      }
      cam.pit = -1.55;
      cam.yaw = 0;
    } else cam.pit = -0.7;
  }
  const goTo = (x, z, d = 260, yaw) => {
    const g = solidH(x, z);
    if (yaw !== undefined) cam.yaw = yaw;
    cam.pit = -0.5;
    cam.top = false;
    cam.x = x + Math.sin(cam.yaw) * d * 0.88;
    cam.z = z + Math.cos(cam.yaw) * d * 0.88;
    cam.y = Math.max(g + d * 0.48, solidH(cam.x, cam.z) + 25);
  };
  ED.goTo = goTo;
  function focusSel() {
    if (!sel.length) return;
    const p = posOf(sel[0]),
      b = SE.bounds(sel[0]);
    goTo(p.x, p.z, clamp((b[2] - b[0]) * 1.3, 60, 2600));
  }

  /* ---------- Lines drawn over the scene: outlines, brush, ghost ---------- */
  const LN = 60000,
    lp = new Float32Array(LN * 3),
    lc = new Float32Array(LN * 3),
    lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  lg.setAttribute('color', new THREE.BufferAttribute(lc, 3));
  const lines = new THREE.LineSegments(
    lg,
    new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, fog: false, toneMapped: false })
  );
  lines.frustumCulled = false;
  lines.renderOrder = 50;
  lines.visible = false;
  scene.add(lines);
  let ln = 0;
  const C3 = {
    sel: [1, 0.42, 0.17],
    hov: [1, 1, 1],
    br: [1, 0.95, 0.6],
    tp: [1, 0.72, 0.1],
    goal: [0.3, 0.9, 0.5],
    up: [1, 0.35, 0.25],
    dn: [0.3, 0.6, 1],
    ar: [0.8, 0.5, 1],
    land: [0.75, 0.95, 0.7]
  };
  const seg = (ax, ay, az, bx, by, bz, c) => {
    if (ln + 2 > LN) return;
    const i = ln * 3;
    lp[i] = ax;
    lp[i + 1] = ay;
    lp[i + 2] = az;
    lp[i + 3] = bx;
    lp[i + 4] = by;
    lp[i + 5] = bz;
    lc[i] = lc[i + 3] = c[0];
    lc[i + 1] = lc[i + 4] = c[1];
    lc[i + 2] = lc[i + 5] = c[2];
    ln += 2;
  };
  const poly = (P, c, close) => {
    for (let i = 1; i < P.length + (close ? 1 : 0); i++) {
      const a = P[i - 1],
        b = P[i % P.length],
        n = Math.min(24, Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 25)));
      let px = a[0],
        pz = a[1],
        py = solidH(px, pz) + 1;
      for (let q = 1; q <= n; q++) {
        const x = lerp(a[0], b[0], q / n),
          z = lerp(a[1], b[1], q / n),
          y = solidH(x, z) + 1;
        seg(px, py, pz, x, y, z, c);
        px = x;
        pz = z;
        py = y;
      }
    }
  };
  const ring = (x, z, r, c, n = 48) =>
    poly(
      Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.2832) * r, z + Math.sin((i / n) * 6.2832) * r]),
      c,
      true
    );
  const cage = (x, z, hw, hd, rot, y0, y1, c) => {
    const C = Math.cos(rot),
      S1 = Math.sin(rot),
      P = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ].map(([i, j]) => [x + C * hw * i + S1 * hd * j, z - S1 * hw * i + C * hd * j]);
    for (let i = 0; i < 4; i++) {
      const a = P[i],
        b = P[(i + 1) % 4];
      seg(a[0], y0, a[1], b[0], y0, b[1], c);
      seg(a[0], y1, a[1], b[0], y1, b[1], c);
      seg(a[0], y0, a[1], a[0], y1, a[1], c);
    }
  };
  const local = (it, L) =>
    L.map(([u, v]) => {
      const p = SE.toWorld(it, u, v);
      return [p.x, p.z];
    });
  function gateLines(it, c) {
    // drawn square to the way it is flown, as the game stands it
    const L = SE.gates(),
      i = L.indexOf(it),
      s = SW.worlds[SE.site].start,
      a = i > 0 ? L[i - 1] : s,
      b = L[i + 1] || { x: it.x * 2 - a.x, z: it.z * 2 - a.z };
    let dx = b.x - a.x,
      dz = b.z - a.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    const rx = -dz,
      rz = dx,
      g = E.gridH(it.x, it.z);
    if (it.k === 'ring') {
      let p = null;
      for (let q = 0; q <= 32; q++) {
        const t = (q / 32) * 6.2832,
          n = [it.x + rx * Math.cos(t) * it.rad, g + it.up + Math.sin(t) * it.rad, it.z + rz * Math.cos(t) * it.rad];
        if (p) seg(...p, ...n, c);
        p = n;
      }
      seg(it.x, g, it.z, it.x, g + it.up - it.rad, it.z, c);
    } else {
      const P = [-1, 1].map(k => [it.x + (rx * k * it.w) / 2, it.z + (rz * k * it.w) / 2]);
      for (const [x, z] of P) {
        const y = E.gridH(x, z);
        seg(x, y, z, x, y + it.h, z, c);
      }
      seg(P[0][0], E.gridH(...P[0]) + it.h, P[0][1], P[1][0], E.gridH(...P[1]) + it.h, P[1][1], c);
    }
    for (const k of [-4, 4]) seg(it.x + dx * 10, g + 1, it.z + dz * 10, it.x + rx * k + dx * 3, g + 1, it.z + rz * k + dz * 3, c);
  }
  function outline(it, c) {
    if (it.t === 'orig') {
      const p = posOf(it),
        k = it.ns || 1,
        y =
          it._new || it.tree
            ? it.y0
            : (it.seat || it.as ? SE.seatY(it) : E.gridH(p.x, p.z)) + (it.ny || 0) - (SE.solid0(it.x, it.z) - it.y0) * k;
      cage(p.x, p.z, it.hw * k, it.hd * k, (it.rot || 0) + (it.nr || 0), y, y + (it.y1 - it.y0) * k, c);
    } else if (it.t === 'obj') {
      const pc = PCS.byKey[it.k];
      if (!pc || !pc.build) return;
      const bb = PCS.geometry(it.k).boundingBox,
        s = it.s || 1,
        y = E.gridH(it.x, it.z) + (it.dy || 0),
        sx = s * (it.sx || 1),
        sz = s * (it.sz || 1),
        p = SE.toWorld(it, ((bb.min.x + bb.max.x) / 2) * sx, ((bb.min.z + bb.max.z) / 2) * sz);
      cage(p.x, p.z, ((bb.max.x - bb.min.x) / 2) * sx, ((bb.max.z - bb.min.z) / 2) * sz, it.r || 0, y, y + bb.max.y * s * (it.sy || 1), c);
    } else if (it.t === 'land') {
      if (['level', 'drape'].includes(it.shape) && !it.round)
        poly(
          local(it, [
            [-it.a, -it.b],
            [it.a, -it.b],
            [it.a, it.b],
            [-it.a, it.b]
          ]),
          c,
          true
        );
      else
        poly(
          local(
            it,
            Array.from({ length: 48 }, (_, i) => [Math.cos((i / 48) * 6.2832) * it.a, Math.sin((i / 48) * 6.2832) * it.b])
          ),
          c,
          true
        );
      poly(
        local(it, [
          [0, 0],
          [0, -it.b]
        ]),
        c
      );
    } else if (it.t === 'ramp') {
      const L = local(it, [
        [-it.w / 2, 0],
        [it.w / 2, 0],
        [it.w / 2, it.len],
        [-it.w / 2, it.len]
      ]);
      poly(L, c, true);
      poly(
        local(it, [
          [0, 0],
          [0, -14]
        ]),
        c
      );
      poly(
        local(it, [
          [-3, -10],
          [0, -14],
          [3, -10]
        ]),
        c
      );
    } else if (it.t === 'path') poly(it.pts, c);
    else if (it.t === 'tp') ring(it.x, it.z, it.rad, c);
    else if (it.t === 'gate') gateLines(it, c);
    else if (it.t === 'lift') {
      ring(it.x, it.z, it.rad, c);
      if (it.k !== 'zone') {
        const y = solidH(it.x, it.z),
          t = it.top || SW.CLOUD.base,
          b = it.bot || 0;
        if (b > y) {
          for (let i = 0; i < 24; i++) {
            const a = (i / 24) * 6.2832,
              e = ((i + 1) / 24) * 6.2832;
            seg(
              it.x + Math.cos(a) * it.rad,
              b,
              it.z + Math.sin(a) * it.rad,
              it.x + Math.cos(e) * it.rad,
              b,
              it.z + Math.sin(e) * it.rad,
              c
            );
            seg(
              it.x + Math.cos(a) * it.rad,
              t,
              it.z + Math.sin(a) * it.rad,
              it.x + Math.cos(e) * it.rad,
              t,
              it.z + Math.sin(e) * it.rad,
              c
            );
          }
        }
        for (let i = 0; i < 8; i++) {
          const a = i * 0.785,
            x = it.x + Math.cos(a) * it.rad,
            z = it.z + Math.sin(a) * it.rad;
          seg(x, Math.max(y, b), z, x, b > y ? t : Math.min(t, y + 500), z, c);
        }
      }
    } else if (it.t === 'wipe') ring(it.x, it.z, it.rad, c);
  }
  function drawLines() {
    ln = 0;
    const S1 = new Set(sel);
    for (const it of SE.items) {
      if (it.off || S1.has(it)) continue;
      if (it.t === 'tp' && (tool === 'task' || tool === 'select')) outline(it, C3.tp);
      if (it.t === 'lift' && (tool === 'lift' || tool === 'select')) outline(it, it.k === 'zone' ? C3.ar : it.s > 0 ? C3.up : C3.dn);
    }
    if (tool === 'gate' || tool === 'select') {
      const Q = SE.gates();
      for (const g of Q) if (!S1.has(g)) outline(g, C3.ar);
      if (Q.length && tool === 'gate') {
        const s = SW.worlds[SE.site].start;
        poly([[s.x, s.z], ...Q.map(t => [t.x, t.z])], C3.ar);
      }
    }
    const T = SE.tps();
    if (T.length && tool === 'task') {
      const s = SW.worlds[SE.site].start;
      poly([[s.x, s.z], ...T.map(t => [t.x, t.z])], C3.tp);
    }
    for (const it of sel.slice(0, 200)) outline(it, C3.sel);
    if (hover && !S1.has(hover)) outline(hover, C3.hov);
    if (cur.hit && !(down && /look|orbit|pan/.test(down.m))) {
      if (isBrush()) {
        ring(cur.x, cur.z, brushR(), C3.br);
        ring(cur.x, cur.z, brushR() * 0.3, C3.br, 20);
      }
      if (tool === 'piece') {
        const pc = PCS.byKey[opt.piece];
        if (pc) {
          if (pc.set) for (const q of setItems(pc, cur.x, cur.z, ghostR)) outline(q, C3.br);
          else if (pc.land) outline(Object.assign({ t: 'land', x: cur.x, z: cur.z, r: ghostR }, pc.land), C3.br);
          else if (pc.ramp) outline(Object.assign({ t: 'ramp', x: cur.x, z: cur.z, r: ghostR }, pc.ramp), C3.br);
          else if (pc.build) {
            outline({ t: 'obj', k: pc.key, x: cur.x, z: cur.z, r: ghostR, s: 1 }, C3.br);
            poly(
              [
                [cur.x, cur.z],
                [cur.x - Math.sin(ghostR) * 9, cur.z - Math.cos(ghostR) * 9]
              ],
              C3.br
            );
          }
        }
      }
      if (tool === 'line') {
        if (linePts) poly([...linePts, [cur.x, cur.z]], C3.br);
        ring(cur.x, cur.z, 3, C3.br, 12);
      }
      if (tool === 'task') ring(cur.x, cur.z, 250, C3.br);
      if (tool === 'gate') ring(cur.x, cur.z, opt.gate === 'ring' ? 22 : 20, C3.br);
      if (tool === 'lift') ring(cur.x, cur.z, { thermal: 110, sink: 130, zone: 300 }[opt.lift], C3.br);
    }
    lg.setDrawRange(0, ln);
    lg.attributes.position.needsUpdate = lg.attributes.color.needsUpdate = true;
  }
  /* Name tags on things without a body to click: ground pieces, ramps, turnpoints, lift, line points. */
  const pinEls = [];
  let pinL = [];
  function drawPins() {
    pinL = [];
    for (const it of SE.items) {
      if (it.off || !['land', 'ramp', 'tp', 'gate', 'lift', 'path', 'wipe'].includes(it.t)) continue;
      const s = sel.includes(it);
      if (it.t === 'path') {
        if (s) it.pts.forEach((p, i) => pinL.push({ it, i, x: p[0], z: p[1] }));
        if (!s || it.pts.length) {
          const m = it.pts[Math.floor(it.pts.length / 2)];
          if (!s) pinL.push({ it, x: m[0], z: m[1] });
        }
      } else pinL.push({ it, x: it.x, z: it.z, s });
    }
    let n = 0;
    for (const p of pinL) {
      const d = Math.hypot(p.x - cam.x, p.z - cam.z);
      if (d > 14000 || (p.it.t === 'wipe' && d > 1500) || n > 260) continue;
      const s = toScreen(p.x, solidH(p.x, p.z) + (p.i === undefined ? Math.min(30, d * 0.02) : 1), p.z);
      if (!s.ok || s.x < 0 || s.y < 0 || s.x > innerWidth || s.y > innerHeight) continue;
      let e = pinEls[n];
      if (!e) {
        e = pinEls[n] = el('button', { type: 'button', tabIndex: -1 });
        e.addEventListener('pointerdown', ev => pinDown(ev, e._p));
        pins.append(e);
      }
      e._p = p;
      const dot = p.i !== undefined,
        t = dot ? '' : p.it.t === 'tp' ? `${SE.tps().indexOf(p.it) + 1} ${p.it.name}` : nameOf(p.it);
      if (e._t !== t) {
        e.textContent = e._t = t;
      }
      const cl = dot ? 'dot' : p.s ? 'sel' : '';
      if (e.className !== cl) e.className = cl;
      e.title = dot ? 'Drag to move. Alt-click removes it.' : '';
      e.style.transform = `translate(${Math.round(s.x)}px,${Math.round(s.y)}px) translate(-50%,-50%)`;
      e.hidden = false;
      n++;
    }
    for (; n < pinEls.length; n++) pinEls[n].hidden = true;
  }
  function pinDown(e, p) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    groundHit(e.clientX, e.clientY, cur);
    if (p.i !== undefined) {
      if (e.altKey && p.it.pts.length > 2) {
        tx('remove point', () => p.it.pts.splice(p.i, 1));
        return;
      }
      down = { m: 'pt', it: p.it, i: p.i, x: e.clientX, y: e.clientY };
      return;
    }
    if (e.shiftKey) sel = sel.includes(p.it) ? sel.filter(i => i !== p.it) : [...sel, p.it];
    else if (!sel.includes(p.it)) sel = [p.it];
    if (p.it.t !== 'tp' && p.it.t !== 'gate' && !['lift', 'task', 'gate'].includes(tool)) setTool('select', true);
    drawPanel();
    startMove(e, p.it);
    down.g = { x: p.x, z: p.z };
  }

  /* ---------- Finding what looks wrong ---------- */
  const CHECKS = {
    big: {
      name: 'Oversized houses',
      why: 'Large footprints from the map data drawn as houses, with roofs up to 70 m tall.',
      fix: 'Swap for a flat roof',
      f: it => {
        it.as = 'flat';
      }
    },
    float: {
      name: 'Floating or buried',
      why: 'Buildings more than 2 m off the ground you see.',
      fix: 'Sit it on the ground',
      f: it => {
        it.seat = true;
      }
    },
    steep: {
      name: 'On a steep slope',
      why: 'Houses with more than 5 m of slope under them.',
      fix: 'Sit it on the ground',
      f: it => {
        it.seat = true;
      }
    },
    overlap: {
      name: 'Houses inside each other',
      why: 'Two buildings share the same spot.',
      fix: 'Hide the smaller one',
      f: it => {
        it.off = true;
      }
    },
    road: {
      name: 'Houses on a road',
      why: 'A road runs through the footprint.',
      fix: 'Hide it',
      f: it => {
        it.off = true;
      }
    },
    wide: {
      name: 'Very big houses',
      why: 'Houses 20 to 28 m wide. Most are shops or farm sheds in real life.',
      fix: 'Make it a big house',
      f: it => {
        it.as = 'bighouse';
        it.ah = 9.5;
      }
    },
    woods: {
      name: 'Houses in thick woods',
      why: 'The solid woods grow right through these.',
      fix: 'Clear the trees round it',
      ground: true
    },
    gap: {
      name: 'Roads off the ground',
      why: 'Road that hangs in the air or sinks under the ground you see. Real bridges show up here too, so look before you fix them all.',
      fix: 'Lay it on the ground',
      ground: true
    },
    treeroad: {
      name: 'Trees on roads',
      why: 'Single trees standing on the road surface.',
      fix: 'Remove the tree',
      f: it => {
        it.off = true;
      }
    },
    treefield: {
      name: 'Trees in landing fields',
      why: 'Single trees standing in the main landing field.',
      fix: 'Remove the tree',
      f: it => {
        it.off = true;
      }
    },
    tree: {
      name: 'Trees through houses',
      why: 'Single trees standing in a building.',
      fix: 'Remove the tree',
      f: it => {
        it.off = true;
      }
    },
    bump: {
      name: 'Sharp steps in the ground',
      why: 'Spikes and seams in the 10 m ground near launch, away from the cliff.',
      fix: 'Smooth it',
      ground: true
    }
  };
  const isRoad = g => !g.o.isLine && !g.o.material.transparent && g.o.material.polygonOffset === true;
  function findProblems() {
    const P = SE.parts,
      R = {},
      H = solidH,
      stilts = b => P.small.some(s => s.y < b.y0 + 1 && s.y > b.y0 - 5 && Math.hypot(s.x - b.x, s.z - b.z) < Math.max(3, b.hw)),
      foot = q => {
        const w = q.b.hw / 0.62,
          d = q.b.hd / 0.575;
        return [w, d];
      };
    for (const k in CHECKS) R[k] = [];
    const recs = SE.items.filter(i => i.t === 'orig' && !i.tree),
      done = q => recs.some(r => SE.inFoot(r, q.x, q.z, 0.5)),
      B = P.boxes.filter(q => q.b.kind === 'chalet' && !q.b.fn && q.b.y1 > -1e8 && !done(q)),
      cell = new Map(),
      ck = (x, z) => Math.floor(x / 60) + ',' + Math.floor(z / 60),
      nearB = (x, z, f) => {
        const i = Math.floor(x / 60),
          j = Math.floor(z / 60);
        for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of cell.get(i + a + ',' + (j + b)) || []) f(q);
      };
    for (const q of B) {
      const k = ck(q.b.x, q.b.z);
      if (!cell.has(k)) cell.set(k, []);
      cell.get(k).push(q);
    }
    const inB = (q, x, z, m) => {
      const dx = x - q.b.x,
        dz = z - q.b.z;
      return Math.abs(dx * q.b.c - dz * q.b.s) < q.b.hw / 1.24 + m && Math.abs(dx * q.b.s + dz * q.b.c) < q.b.hd / 1.15 + m;
    };
    for (const q of B) {
      const b = q.b,
        [w, d] = foot(q),
        at = { x: b.x, z: b.z, q };
      if (w > 28) {
        R.big.push(
          Object.assign({ v: b.y1 - b.y0, t: `${Math.round(w)} x ${Math.round(d)} m, ${Math.round(b.y1 - b.y0 - 2)} m tall` }, at)
        );
        continue;
      }
      if (w > 20) R.wide.push(Object.assign({ v: w, t: `${Math.round(w)} x ${Math.round(d)} m` }, at));
      {
        const cv = SW.worlds[SE.site].canopy;
        if (cv && Math.min(cv(b.x + b.c * w * 0.3, b.z - b.s * w * 0.3), cv(b.x - b.c * w * 0.3, b.z + b.s * w * 0.3)) > 0.5)
          R.woods.push(Object.assign({ v: w, t: `${Math.round(w)} x ${Math.round(d)} m, trees through it` }, at));
      }
      let lo = 1e9,
        hi = -1e9;
      for (const [i, j] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ]) {
        const h = H(b.x + ((b.c * w) / 2) * i + ((b.s * d) / 2) * j, b.z - ((b.s * w) / 2) * i + ((b.c * d) / 2) * j);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
      const y = b.y0 + 2,
        gap = y - H(b.x, b.z);
      if (Math.abs(gap) > 2 && !(gap > 0 && gap < 6 && stilts(b)))
        R.float.push(
          Object.assign({ v: Math.abs(gap), t: `${Math.abs(gap).toFixed(1)} m ${gap > 0 ? 'up in the air' : 'under the ground'}` }, at)
        );
      else if (hi - lo > 5 && Math.abs(gap) <= 2)
        R.steep.push(Object.assign({ v: hi - lo, t: `${(hi - lo).toFixed(1)} m of slope under it` }, at));
      nearB(b.x, b.z, o => {
        if (o === q || !(o.b.r < b.r || (o.b.r === b.r && o.x < q.x))) return;
        if (Math.hypot(o.b.x - b.x, o.b.z - b.z) < 0.7 * (Math.min(b.hw, b.hd) / 1.2 + Math.min(o.b.hw, o.b.hd) / 1.2))
          R.overlap.push({ x: o.b.x, z: o.b.z, q: o, v: o.b.r, t: 'Two buildings in one spot' });
      });
    }
    const onRoad = new Set();
    const rc = new Map(),
      rk = (x, z) => Math.floor(x / 12) + ',' + Math.floor(z / 12);
    for (const g of P.big) {
      const m = g.o.material;
      if (m.vertexColors || m.map || g.o.userData.kind === 'wire') continue;
      const A = g.o.geometry.attributes.position.array,
        fl = isRoad(g);
      if (fl)
        for (let v = 0; v < A.length; v += 3) {
          const k = rk(A[v], A[v + 2]);
          if (!rc.has(k)) rc.set(k, []);
          rc.get(k).push([A[v], A[v + 1], A[v + 2]]);
        }
      for (let v = 0; v < A.length; v += 3)
        nearB(A[v], A[v + 2], q => {
          if (!onRoad.has(q) && inB(q, A[v], A[v + 2], -0.5) && Math.abs(A[v + 1] - q.b.y0 - 2) < 6) onRoad.add(q);
        });
    }
    {
      const seen = [];
      const C = [];
      for (const L of rc.values())
        for (const [x, y, z] of L) {
          const gp = y - solidH(x, z);
          if ((gp > 1.5 || gp < -0.6) && !SE.laid(x, z)) C.push([Math.abs(gp), x, z, gp]);
        }
      C.sort((a, b) => b[0] - a[0]);
      const near = new Map();
      for (const [v, x, z, gp] of C) {
        const i = Math.floor(x / 50),
          j = Math.floor(z / 50);
        let hit = false;
        for (let a = -1; a < 2 && !hit; a++) for (let b = -1; b < 2 && !hit; b++) hit = near.has(i + a + ',' + (j + b));
        if (hit) continue;
        near.set(i + ',' + j, 1);
        R.gap.push({ x, z, v, t: `${v.toFixed(1)} m ${gp > 0 ? 'above' : 'under'} the ground` });
        if (R.gap.length >= 1500) break;
      }
    }
    {
      const rd = (x, z) => {
          for (let a = -1; a < 2; a++)
            for (let b = -1; b < 2; b++)
              for (const q of rc.get(rk(x + a * 12, z + b * 12)) || []) if (Math.hypot(q[0] - x, q[2] - z) < 2.6) return true;
          return false;
        },
        lw = SW.worlds[SE.site];
      for (const t of P.trees) {
        if (t.t.y < -1e6) continue;
        if (rd(t.x, t.z)) R.treeroad.push({ x: t.x, z: t.z, tree: t, v: 1, t: 'Tree on the road' });
        else if (lw.lz && Math.abs(t.x - lw.lz.x) < (lw.lz.hx || 60) && Math.abs(t.z - lw.lz.z) < (lw.lz.hz || 60))
          R.treefield.push({ x: t.x, z: t.z, tree: t, v: 1, t: 'Tree in a field' });
      }
    }
    for (const q of onRoad) R.road.push({ x: q.b.x, z: q.b.z, q, v: 1, t: 'Road through the house' });
    for (const t of P.trees) {
      if (t.t.y < -1e6) continue;
      nearB(t.x, t.z, q => {
        if (inB(q, t.x, t.z, 0.3) && t.t.y + 4 > q.b.y0) R.tree.push({ x: t.x, z: t.z, tree: t, v: 1, t: 'Tree inside a house' });
      });
    }
    {
      const N = P.parts.near,
        W = N.gx + 1,
        w = SW.worlds[SE.site],
        pts = [];
      for (let b = 3; b < N.gz - 2; b++)
        for (let a = 3; a < N.gx - 2; a++) {
          const i = b * W + a,
            l = Math.abs(N.h[i] - (N.h[i - 1] + N.h[i + 1] + N.h[i - W] + N.h[i + W]) / 4);
          if (l < 1.6) continue;
          const x = N.x0 + a * N.sx,
            z = N.z0 + b * N.sz;
          let cliff = false;
          for (const [dx, dz] of [
            [0, 0],
            [0, 25],
            [0, -25],
            [0, 50],
            [0, -50],
            [30, 0],
            [-30, 0]
          ])
            if (w.surface(x + dx, z + dz) > -1e8) cliff = true;
          if (!cliff) pts.push([l, x, z]);
        }
      pts.sort((a, b) => b[0] - a[0]);
      for (const [l, x, z] of pts) {
        if (R.bump.some(r => Math.hypot(r.x - x, r.z - z) < 60)) continue;
        R.bump.push({ x, z, v: l, t: `${l.toFixed(1)} m step` });
        if (R.bump.length > 80) break;
      }
    }
    const ref = { x: cam.x, z: cam.z };
    for (const k in R)
      R[k].sort((a, b) =>
        opt.fSort === 'worst' ? b.v - a.v : Math.hypot(a.x - ref.x, a.z - ref.z) - Math.hypot(b.x - ref.x, b.z - ref.z)
      );
    return R;
  }
  ED.find = () => (findRes = { R: findProblems(), k: findRes ? findRes.k : null, i: 0 });
  function fixOne(k, r) {
    const C = CHECKS[k];
    if (k === 'woods') {
      const b = r.q.b,
        R0 = Math.max(b.hw, b.hd) * 0.85 + 9;
      cells(r.x, r.z, R0 + 8, (i, j) => {
        const d = Math.hypot(i * CELL - r.x, j * CELL - r.z);
        SE.forest.set(i, j, Math.min(SE.forest.get(i, j), -smooth(R0 + 8, R0, d)));
      });
      return;
    }
    if (k === 'gap') {
      add({ t: 'lay', x: r.x, z: r.z, rad: 90 });
      return;
    }
    if (C.ground) {
      const G = SE.ground;
      for (let n = 0; n < 5; n++) {
        const nw = [];
        cells(r.x, r.z, 45, (i, j, d) => {
          const X = i * CELL,
            Z = j * CELL;
          let s = 0;
          for (const [a, b] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1]
          ])
            s += SE.groundH(X + a * CELL, Z + b * CELL);
          nw.push([i, j, G.get(i, j) + (s / 4 - SE.groundH(X, Z)) * smooth(1, 0.3, d)]);
        });
        for (const [i, j, v] of nw) G.set(i, j, v);
      }
      return;
    }
    if (r.tree) {
      add({ t: 'orig', tree: true, off: true, x: r.tree.x, z: r.tree.z, name: 'Tree', hw: 1, hd: 1, y0: 0, y1: 0 });
      return;
    }
    const it = origOf(r.q.b);
    if (it) {
      store1(it);
      C.f(it);
    }
  }
  ED.fix = (k, L) => {
    tx('fix: ' + CHECKS[k].name.toLowerCase(), () => {
      for (const r of L) fixOne(k, r);
    });
  };

  /* ---------- Panels ---------- */
  const num = (label, get, set, min, max, step, name, unit) => {
    // slider + number, one undo step per drag
    const r = el('input', { type: 'range', min, max, step, value: get(), 'aria-label': label }),
      n = el('input', {
        type: 'number',
        step,
        value: +(+get()).toFixed(2),
        title: unit || '',
        'aria-label': label + (unit ? ' in ' + unit : '')
      });
    let q = 0;
    const live = v => {
        if (!isFinite(v)) return;
        if (!txn && name) begin(name);
        set(v);
        if (name && !q)
          q = requestAnimationFrame(() => {
            q = 0;
            if (!txn) return;
            const L = sel.filter(i => i.t !== 'tp' && i.t !== 'lift');
            if (L.some(i => i.t === 'land')) return;
            SE.refresh([...L.map(SE.bounds), [1e9, 1e9, 1e9, 1e9]], { itemsOnly: true });
          });
      },
      end = () => {
        if (name) commit();
      };
    r.addEventListener('input', () => {
      n.value = r.value;
      live(+r.value);
    });
    r.addEventListener('change', () => {
      live(+r.value);
      end();
    });
    n.addEventListener('change', () => {
      r.value = n.value;
      live(+n.value);
      end();
    });
    return el('label', { cls: 'edF' }, el('span', { textContent: label }), r, n);
  };
  const pickRow = (L, val, set) =>
    el(
      'div',
      { cls: 'edRow' },
      L.map(([k, t]) =>
        btn(
          t,
          () => {
            set(k);
            keepOpt();
            drawPanel();
          },
          { cls: k === val ? 'on' : '', 'aria-pressed': String(k === val) }
        )
      )
    );
  const check = (t, get, set) => {
    const c = el('input', {
      type: 'checkbox',
      checked: !!get(),
      on: {
        change: () => {
          set(c.checked);
          keepOpt();
        }
      }
    });
    return el('label', { cls: 'edC' }, c, t);
  };
  const text = (label, get, set, name) => {
    const i = el('input', {
      type: 'text',
      cls: 'w2',
      value: get(),
      maxLength: 40,
      on: {
        change: () => {
          tx(name, () => set(i.value.trim() || get()));
          drawPanel();
        }
      }
    });
    return el('label', { cls: 'edF' }, el('span', { textContent: label }), i);
  };
  const hex = c => '#' + (c || 0).toString(16).padStart(6, '0'),
    colour = it => {
      const c = el('input', {
        type: 'color',
        value: hex(it.c),
        style: 'padding:2px;width:60px',
        on: {
          change: () => {
            tx('colour', () => {
              it.c = parseInt(c.value.slice(1), 16);
            });
          }
        }
      });
      return el('label', { cls: 'edF' }, el('span', { textContent: 'Colour' }), c);
    };
  const deg = it =>
    num(
      'Turned',
      () => Math.round(((((((it.t === 'orig' ? it.nr : it.r) || 0) * 180) / Math.PI) % 360) + 360) % 360),
      v => {
        const a = (v * Math.PI) / 180;
        if (it.t === 'orig') {
          store1(it);
          if (it.nx === undefined) {
            it.nx = it.x;
            it.nz = it.z;
          }
          it.nr = a;
        } else it.r = a;
      },
      0,
      359,
      1,
      'turn',
      'degrees'
    );
  const f = (it, k, l, a, b, s, u, d = 0) =>
    num(
      l,
      () => (it[k] === undefined ? d : it[k]),
      v => {
        store1(it);
        it[k] = v;
      },
      a,
      b,
      s,
      'change ' + l.toLowerCase(),
      u
    );
  function inspector(it) {
    const o = [],
      one = (...x) => o.push(...x);
    if (it.t === 'obj') {
      const pc = PCS.byKey[it.k];
      one(deg(it), f(it, 's', 'Size', 0.3, 4, 0.05, 'times', 1));
      if (pc && !pc.tree)
        one(
          f(it, 'sx', 'Width', 0.3, 6, 0.05, 'times', 1),
          f(it, 'sz', 'Depth', 0.3, 6, 0.05, 'times', 1),
          f(it, 'sy', 'Tall', 0.3, 4, 0.05, 'times', 1)
        );
      one(f(it, 'dy', 'Raise', -20, 60, 0.1, 'metres'));
      if (it.c !== undefined) one(colour(it));
    }
    if (it.t === 'land') {
      one(deg(it));
      one(f(it, 'a', 'Half width', 10, 2000, 5, 'metres'), f(it, 'b', 'Half length', 10, 2000, 5, 'metres'));
      if (it.shape === 'level')
        one(
          f(it, 'y', 'Level at', Math.floor(it.y - 60), Math.ceil(it.y + 60), 0.5, 'metres above sea level'),
          f(it, 'soft', 'Soft edge', 2, 200, 1, 'metres'),
          f(it, 'tilt', 'Slope', -0.6, 0.6, 0.01, 'rise over run', 0),
          ...(it.round
            ? [
                f(it, 'rough', 'Uneven shore', 0, 1, 0.05, '', 0),
                btn('Another shape', () =>
                  tx('new shape', () => {
                    it.seed = Math.floor(Math.random() * 900) + 1;
                  })
                )
              ]
            : [])
        );
      else if (it.shape !== 'drape') {
        one(f(it, 'h', 'Height', it.h < 0 ? -120 : 1, it.h < 0 ? -1 : 500, 1, 'metres'), f(it, 'rough', 'Roughness', 0, 1, 0.05, ''));
        if (it.shape === 'ridge') one(f(it, 'steep', 'Steep front', 0, 0.9, 0.05, ''));
        one(
          btn('Another shape', () =>
            tx('new shape', () => {
              it.seed = Math.floor(Math.random() * 900) + 1;
            })
          )
        );
      }
      one(
        el('h4', { textContent: 'Trees on it' }),
        pickRow(
          [
            ['keep', 'As it was'],
            ['clear', 'None'],
            ['woods', 'Woods']
          ],
          it.trees || 'keep',
          v =>
            tx('trees', () => {
              it.trees = v;
            })
        )
      );
      one(
        el('h4', { textContent: 'Ground colour' }),
        swatches(it.paint || 0, v => {
          tx('ground colour', () => {
            it.paint = v;
          });
          drawPanel();
        }),
        check(
          'You can land here',
          () => it.land,
          v =>
            tx('landable', () => {
              it.land = v;
            })
        )
      );
    }
    if (it.t === 'ramp')
      one(
        deg(it),
        ...(it.bare
          ? [f(it, 'w', 'Width', 4, 30, 0.5, 'metres')]
          : [
              f(it, 'len', 'Length', 5, 40, 0.5, 'metres'),
              f(it, 'w', 'Width', 4, 30, 0.5, 'metres'),
              f(it, 'slope', 'Slope', 0, 0.8, 0.02, 'rise over run'),
              f(it, 'lift', 'Raise', -2, 12, 0.1, 'metres')
            ]),
        f(it, 'clear', 'Open ahead', 0, 300, 5, 'metres cleared of trees', 80),
        el('p', {
          textContent: it.bare
            ? 'The arrow is the way the pilot runs. The ground has to fall away in front.'
            : 'The red edge is where the pilot leaves the ground.'
        }),
        el(
          'div',
          { cls: 'edRow' },
          btn(it.bare ? 'Fly from this spot' : 'Fly off this ramp', () => ED.fly('ramp', it), { cls: 'go' })
        ),
        check(
          'Use it as this site\u2019s launch',
          () => it.launch,
          v =>
            tx('launch spot', () => {
              for (const r of SE.items) if (r.t === 'ramp') r.launch = false;
              it.launch = v;
            })
        )
      );
    if (it.t === 'path') {
      const L = PCS.byKey[it.k].line;
      if (L.w) one(f(it, 'w', 'Width', 1, 40, 0.5, 'metres'));
      one(
        el('p', { textContent: `${it.pts.length} points. Drag the dots to move them, Alt-click one to remove it.` }),
        btn('Add a point at the end', () => {
          const n = it.pts.length,
            a = it.pts[n - 2],
            b = it.pts[n - 1];
          tx('add point', () => it.pts.push([b[0] * 2 - a[0], b[1] * 2 - a[1]]));
          drawPanel();
        })
      );
    }
    if (it.t === 'tp')
      one(
        text(
          'Name',
          () => it.name,
          v => {
            it.name = v;
          },
          'rename turnpoint'
        ),
        f(it, 'rad', 'Radius', 50, 1500, 10, 'metres')
      );
    if (it.t === 'gate') {
      if (it.k === 'ring') one(f(it, 'rad', 'Radius', 8, 80, 1, 'metres'), f(it, 'up', 'Height', 5, 400, 1, 'metres above the ground'));
      else one(f(it, 'w', 'Width', 10, 150, 1, 'metres'), f(it, 'h', 'Tall', 6, 80, 1, 'metres'));
      one(
        pickRow(
          [
            ['ring', 'Ring'],
            ['poles', 'Two poles']
          ],
          it.k,
          v => {
            tx('gate type', () => {
              it.k = v;
              if (v === 'ring') {
                it.rad = it.rad || 22;
                it.up = it.up || 45;
              } else {
                it.w = it.w || 40;
                it.h = it.h || 22;
              }
            });
          }
        ),
        el('p', { textContent: 'It turns by itself to face the way from the gate before to the gate after.' })
      );
    }
    if (it.t === 'lift') {
      one(f(it, 'rad', 'Radius', 30, 1500, 5, 'metres'));
      if (it.k === 'zone')
        one(
          f(it, 's', 'Lift times', 0, 3, 0.05, 'times'),
          el('p', { textContent: 'Below 1 weakens the lift that is already there, above 1 strengthens it.' })
        );
      else
        one(
          f(it, 's', it.s < 0 ? 'Sink' : 'Strength', it.s < 0 ? -8 : 0.5, it.s < 0 ? -0.5 : 8, 0.1, 'metres a second'),
          el('p', { textContent: `${Math.round(it.s * 197)} fpm in the middle.` })
        );
      const B = [
          f(it, 'bot', 'From', 0, 2500, 10, 'metres above sea level', 0),
          f(it, 'top', 'Up to', 100, 3000, 10, 'metres above sea level', it.k === 'zone' ? 3000 : SW.CLOUD.base)
        ],
        gy = Math.round(solidH(it.x, it.z));
      one(
        el('h4', { textContent: 'Height band' }),
        ...B,
        el('p', { textContent: `The ground here is at ${gy} m (${Math.round(gy * FTM)} ft). At 0, From means it starts at the ground.` }),
        btn('Whole height', () => {
          tx('height band', () => {
            delete it.bot;
            delete it.top;
          });
          drawPanel();
        })
      );
    }
    if (it.t === 'orig' && it.tree) one(el('p', { textContent: 'A tree the map planted. Delete removes it.' }));
    else if (it.t === 'orig') {
      one(
        el('p', {
          textContent: `Built by the map. ${Math.round(it.hw * 2)} x ${Math.round(it.hd * 2)} m, ${Math.round(it.y1 - it.y0)} m tall.`
        }),
        deg(it),
        f(it, 'ns', 'Size', 0.2, 3, 0.05, 'times', 1),
        f(it, 'ny', 'Raise', -30, 30, 0.1, 'metres')
      );
      const swap = el(
        'select',
        {
          cls: 'w2',
          on: {
            change: () => {
              tx('swap building', () => {
                store1(it);
                if (swap.value) it.as = swap.value;
                else delete it.as;
              });
              drawPanel();
            }
          }
        },
        el('option', { value: '', textContent: 'As the map built it' }),
        PCS.list
          .filter(p => p.group === 'Buildings' && p.solid)
          .map(p => el('option', { value: p.key, textContent: p.name, selected: it.as === p.key }))
      );
      one(el('label', { cls: 'edF' }, el('span', { textContent: 'Show as' }), swap));
      if (it.as) one(f(it, 'ah', 'Tall', 3, 40, 0.5, 'metres', 8));
      one(
        check(
          'Sit on the ground I see',
          () => it.seat,
          v =>
            tx('sit on ground', () => {
              store1(it);
              it.seat = v;
            })
        )
      );
      if (!it._new)
        one(
          btn('Put it back as it was', () => {
            tx('put back', () => SE.items.splice(SE.items.indexOf(it), 1));
            sel = [];
            drawPanel();
          })
        );
    }
    return o;
  }
  const swatches = (v, set) =>
    el(
      'div',
      { cls: 'edSw' },
      PCS.PAINT.map((p, i) =>
        el(
          'button',
          { type: 'button', cls: v === i ? 'on' : '', on: { click: () => set(i) } },
          el('i', { style: `background:${p ? hex(p[1]) : 'transparent;border:1px dashed currentColor'}` }),
          p ? p[0] : 'As it was'
        )
      )
    );
  function pieceList() {
    const box = el('div'),
      q = opt.q.toLowerCase(),
      draw = () => {
        const G = {};
        for (const p of PCS.list) {
          if (p.line || (q0() && !(p.name + p.group).toLowerCase().includes(q0()))) continue;
          (G[p.group] = G[p.group] || []).push(p);
        }
        box.replaceChildren(
          ...Object.entries(G).flatMap(([g, L]) => [
            el('h4', { textContent: g }),
            el(
              'div',
              { cls: 'edGrid' },
              L.map(p =>
                btn(
                  p.name,
                  () => {
                    opt.piece = p.key;
                    keepOpt();
                    drawPanel();
                  },
                  { cls: opt.piece === p.key ? 'on' : '', title: p.note || '' }
                )
              )
            )
          ])
        );
      },
      q0 = () => opt.q.toLowerCase(),
      i = el('input', {
        type: 'text',
        id: 'edQ',
        placeholder: 'Search pieces',
        value: q ? opt.q : '',
        style: 'width:100%',
        'aria-label': 'Search pieces',
        on: {
          input: () => {
            opt.q = i.value;
            draw();
          }
        }
      });
    draw();
    return [i, box];
  }
  function drawPanel() {
    setOpen(tool === 'find' && !!findRes && !!findRes.k && !/^tree/.test(findRes.k) && opt.fOpen !== false);
    const sc = panel.scrollTop,
      o = [],
      T = TOOLS.find(t => t && t[0] === tool);
    for (const k in tb) {
      tb[k].classList.toggle('on', k === tool);
      tb[k].setAttribute('aria-pressed', String(k === tool));
    }
    $('edHint').textContent = T[3];
    const h = t => o.push(el('h3', { textContent: t })),
      p = t => o.push(el('p', { textContent: t }));
    if (tool === 'select' || (sel.length && ['lift', 'piece', 'line'].includes(tool))) {
      if (!sel.length) {
        h('Nothing selected');
        p(
          'Click a building, a tree or a piece you added. What the map built can be moved, turned, resized, swapped or hidden, and always put back.'
        );
        const n = SE.items.filter(i => i.t === 'orig' && i.off).length;
        if (n)
          o.push(
            el('h4', { textContent: `Hidden here: ${n}` }),
            btn('Bring back hidden things', () =>
              tx('bring back', () => {
                SE.items = SE.items.filter(i => !(i.t === 'orig' && i.off));
              })
            )
          );
        const Y = SE.items.filter(i => i.t === 'lay').length;
        if (Y)
          o.push(
            btn(`Let go of ${Y} roads laid on the ground`, () =>
              tx('let go of roads', () => {
                SE.items = SE.items.filter(i => i.t !== 'lay');
              })
            )
          );
        const W = SE.items.filter(i => i.t === 'wipe').length;
        if (W)
          o.push(
            btn(`Bring back ${W} erased patches`, () =>
              tx('bring back', () => {
                SE.items = SE.items.filter(i => i.t !== 'wipe');
              })
            )
          );
      } else {
        h(sel.length === 1 ? nameOf(sel[0]) : `${sel.length} selected`);
        if (sel.length === 1) o.push(...inspector(sel[0]));
        else if (sel.some(i => i.t === 'orig' && !i.tree))
          o.push(
            btn('Sit them on the ground', () =>
              tx('sit on ground', () =>
                sel.forEach(i => {
                  if (i.t === 'orig' && !i.tree) {
                    store1(i);
                    i.seat = true;
                  }
                })
              )
            ),
            btn('Swap for flat roofs', () =>
              tx('swap buildings', () =>
                sel.forEach(i => {
                  if (i.t === 'orig' && !i.tree) {
                    store1(i);
                    i.as = 'flat';
                  }
                })
              )
            )
          );
        o.push(
          el(
            'div',
            { cls: 'edRow', style: 'margin-top:14px' },
            btn('Turn', () => turn(Math.PI / 12)),
            btn('Copy', dup, { disabled: !sel.some(i => i.t !== 'orig' && i.t !== 'wipe') }),
            btn('Look at it', focusSel),
            btn('Delete', del, { cls: 'bad' })
          )
        );
      }
    }
    if (tool === 'piece') {
      if (sel.length) o.push(el('hr', { style: 'border-color:var(--ln)' }));
      h('Pieces');
      const pc = PCS.byKey[opt.piece];
      if (pc) {
        p(`${pc.name}${pc.note ? '. ' + pc.note + '.' : ' is ready to place.'}`);
        if (pc.scatter)
          o.push(
            check(
              'Random turn and size',
              () => opt.rnd,
              v => {
                opt.rnd = v;
              }
            ),
            check(
              'Scatter: hold the mouse and brush',
              () => opt.scatter,
              v => {
                opt.scatter = v;
              }
            ),
            num(
              'Spacing',
              () => opt.dens,
              v => {
                opt.dens = v;
                keepOpt();
              },
              2,
              40,
              1
            )
          );
      }
      o.push(...pieceList());
    }
    if (tool === 'line') {
      h('Lines');
      o.push(
        el(
          'div',
          { cls: 'edGrid' },
          PCS.list
            .filter(q => q.line)
            .map(q =>
              btn(
                q.name,
                () => {
                  opt.line = q.key;
                  keepOpt();
                  drawPanel();
                },
                { cls: opt.line === q.key ? 'on' : '', title: q.note || '' }
              )
            )
        )
      );
      p(PCS.byKey[opt.line].note + '.');
      if (linePts)
        o.push(
          el(
            'div',
            { cls: 'edRow' },
            btn(`Finish (${linePts.length} points)`, finishLine, { cls: 'go', disabled: linePts.length < 2 }),
            btn('Drop it', () => {
              linePts = null;
              drawPanel();
            })
          )
        );
    }
    if (tool === 'ground') {
      h('Ground');
      o.push(
        pickRow(
          [
            ['raise', 'Raise'],
            ['lower', 'Lower'],
            ['smooth', 'Smooth']
          ],
          opt.ground,
          v => {
            opt.ground = v;
          }
        ),
        pickRow(
          [
            ['flat', 'Flatten'],
            ['rough', 'Roughen'],
            ['undo', 'Put back']
          ],
          opt.ground,
          v => {
            opt.ground = v;
          }
        ),
        num(
          'Size',
          () => opt.gR,
          v => {
            opt.gR = v;
            keepOpt();
          },
          15,
          400,
          1
        ),
        num(
          'Strength',
          () => opt.gS,
          v => {
            opt.gS = v;
            keepOpt();
          },
          0.5,
          40,
          0.5
        )
      );
      p(
        {
          raise: 'Builds the ground up while you hold.',
          lower: 'Digs down while you hold.',
          smooth: 'Evens out bumps, steps and seams.',
          flat: 'Pulls the ground to the height where you started.',
          rough: 'Adds natural unevenness.',
          undo: 'Brings the map\u2019s own ground back.'
        }[opt.ground]
      );
      p(
        'Flying, landing and ridge lift all feel the change. Houses, roads and trees ride along. More than about 1.7 km from launch the ground is drawn in 20 to 40 m steps, so use a size of 60 or more there.'
      );
    }
    if (tool === 'forest') {
      h('Forest');
      o.push(
        pickRow(
          [
            ['cut', 'Cut'],
            ['plant', 'Plant'],
            ['undo', 'Put back']
          ],
          opt.forest,
          v => {
            opt.forest = v;
          }
        ),
        num(
          'Size',
          () => opt.fR,
          v => {
            opt.fR = v;
            keepOpt();
          },
          10,
          400,
          1
        )
      );
      p('Cutting takes the thick woods and single trees. Planting grows solid woods you can hit.');
    }
    if (tool === 'paint') {
      h('Ground colour');
      o.push(
        swatches(opt.paint, v => {
          opt.paint = v;
          keepOpt();
          drawPanel();
        }),
        num(
          'Size',
          () => opt.pR,
          v => {
            opt.pR = v;
            keepOpt();
          },
          8,
          300,
          1
        )
      );
      p('Colour only. It shows under the woods, so cut them first.');
    }
    if (tool === 'erase') {
      h('Erase');
      o.push(
        num(
          'Size',
          () => opt.eR,
          v => {
            opt.eR = v;
            keepOpt();
          },
          5,
          300,
          1
        ),
        check(
          'Buildings the map made',
          () => opt.eB,
          v => {
            opt.eB = v;
          }
        ),
        check(
          'Trees and woods',
          () => opt.eT,
          v => {
            opt.eT = v;
          }
        ),
        check(
          'Pieces you added',
          () => opt.eP,
          v => {
            opt.eP = v;
          }
        ),
        check(
          'Roads, lines and rock faces',
          () => opt.eM,
          v => {
            opt.eM = v;
          }
        )
      );
      p('Nothing is lost: undo it, or bring it back from Select with nothing selected.');
    }
    if (tool === 'lift') {
      h('Lift');
      o.push(
        pickRow(
          [
            ['thermal', 'Thermal'],
            ['sink', 'Sink'],
            ['zone', 'Lift area']
          ],
          opt.lift,
          v => {
            opt.lift = v;
          }
        ),
        check(
          'Show the lift in the air',
          () => devOpt.therm,
          v => {
            devOpt.therm = devOpt.ridge = v;
          }
        )
      );
      p('A lift area makes the lift already there stronger or weaker. Ridge lift follows the ground by itself.');
    }
    if (tool === 'task') {
      h('Turnpoints');
      const L = SE.tps();
      o.push(
        text(
          'Task name',
          () => SE.task.name,
          v => {
            SE.task.name = v;
          },
          'rename task'
        )
      );
      let tot = 0,
        pr = SW.worlds[SE.site].start;
      for (const t of L) {
        tot += Math.hypot(t.x - pr.x, t.z - pr.z);
        pr = t;
      }
      const swap = (i, j) => {
        tx('reorder', () => {
          const n = L[i].n;
          L[i].n = L[j].n;
          L[j].n = n;
        });
        drawPanel();
      };
      o.push(
        el(
          'ul',
          { cls: 'edL' },
          L.map((t, i) =>
            el(
              'li',
              {},
              el('span', { cls: 'n', textContent: i === L.length - 1 && i ? 'Goal' : String(i + 1) }),
              el('button', {
                type: 'button',
                cls: 'nm',
                textContent: `${t.name} · ${Math.round(t.rad)} m`,
                on: {
                  click: () => {
                    sel = [t];
                    focusSel();
                    drawPanel();
                  }
                }
              }),
              btn('Up', () => swap(i, i - 1), { disabled: !i }),
              btn(
                'X',
                () => {
                  tx('delete turnpoint', () => {
                    SE.items.splice(SE.items.indexOf(t), 1);
                    SE.tps().forEach((q, n) => {
                      q.n = n + 1;
                    });
                  });
                  sel = [];
                  drawPanel();
                },
                { cls: 'bad', 'aria-label': 'Delete ' + t.name }
              )
            )
          )
        )
      );
      if (L.length) {
        p(`${kmF(tot)} from launch.`);
        o.push(
          el(
            'div',
            { cls: 'edRow' },
            btn('Fly this task', () => ED.fly('task'), { cls: 'go' })
          )
        );
      } else p('No turnpoints yet. Click the map to start, or begin from a task the site already has.');
      const W = SW.worlds[SE.site],
        keys = Object.keys(W.xcTasks || {}).filter(k => W.xcTasks[k]);
      if (keys.length) {
        const s = el(
          'select',
          {
            style: 'width:100%',
            on: {
              change: () => {
                const t = W.xcTasks[s.value];
                if (!t) return;
                tx('start from a task', () => {
                  SE.items = SE.items.filter(i => i.t !== 'tp');
                  [...t.tps, t.goal].forEach((q, i) => add({ t: 'tp', n: i + 1, name: q.name, x: q.x, z: q.z, rad: q.r }));
                  SE.task.name = 'My ' + (t.name || 'task').replace(/^.*?: /, '');
                });
                sel = [];
                drawPanel();
              }
            }
          },
          el('option', { value: '', textContent: 'Start from a built-in task' }),
          keys.map(k => el('option', { value: k, textContent: W.xcTasks[k].name }))
        );
        o.push(el('h4', { textContent: 'Copy one' }), s);
      }
      if (sel.length === 1 && sel[0].t === 'tp') o.push(el('h4', { textContent: 'This turnpoint' }), ...inspector(sel[0]));
    }
    if (tool === 'gate') {
      h('Race gates');
      const L = SE.gates();
      o.push(
        pickRow(
          [
            ['ring', 'Ring'],
            ['poles', 'Two poles']
          ],
          opt.gate,
          v => {
            opt.gate = v;
          }
        )
      );
      let tot = 0,
        pr = SW.worlds[SE.site].start;
      for (const t of L) {
        tot += Math.hypot(t.x - pr.x, t.z - pr.z);
        pr = t;
      }
      const swap = (i, j) => {
        tx('reorder', () => {
          const n = L[i].n;
          L[i].n = L[j].n;
          L[j].n = n;
        });
        drawPanel();
      };
      o.push(
        el(
          'ul',
          { cls: 'edL' },
          L.map((t, i) =>
            el(
              'li',
              {},
              el('span', { cls: 'n', textContent: i === L.length - 1 && i ? 'End' : String(i + 1) }),
              el('button', {
                type: 'button',
                cls: 'nm',
                textContent: t.k === 'ring' ? `Ring, ${Math.round(t.up)} m up` : `Poles, ${Math.round(t.w)} m wide`,
                on: {
                  click: () => {
                    sel = [t];
                    focusSel();
                    drawPanel();
                  }
                }
              }),
              btn('Up', () => swap(i, i - 1), { disabled: !i }),
              btn(
                'X',
                () => {
                  tx('delete gate', () => {
                    SE.items.splice(SE.items.indexOf(t), 1);
                    renum();
                  });
                  sel = [];
                  drawPanel();
                },
                { cls: 'bad', 'aria-label': 'Delete gate ' + (i + 1) }
              )
            )
          )
        )
      );
      const S0 = SE.siteGates();
      if (L.length) {
        p(`${L.length} gates, ${kmF(tot)} from launch.`);
        o.push(
          el(
            'div',
            { cls: 'edRow' },
            btn('Fly this race', () => ED.fly('race'), { cls: 'go' })
          ),
          check(
            'Show Race in the game\u2019s menu',
            () => !!SE.task.race,
            v =>
              tx('race in the menu', () => {
                SE.task.race = v;
              })
          )
        );
      } else p('No gates of your own yet, so this site keeps the race it came with.');
      if (S0.length)
        o.push(
          btn(L.length ? 'Start over from the site\u2019s race' : `Start from the site\u2019s race (${S0.length} gates)`, () => {
            tx('start from the site\u2019s race', () => {
              SE.items = SE.items.filter(i => i.t !== 'gate');
              S0.forEach((g, i) =>
                add(
                  Object.assign(
                    { t: 'gate', k: g.type, n: i + 1, x: g.x, z: g.z },
                    g.type === 'ring' ? { rad: g.r, up: g.y - E.gridH(g.x, g.z) } : { w: g.width, h: g.h }
                  )
                )
              );
            });
            sel = [];
            drawPanel();
          })
        );
      if (sel.length === 1 && sel[0].t === 'gate') o.push(el('h4', { textContent: 'This gate' }), ...inspector(sel[0]));
    }
    if (tool === 'find') {
      h('Find problems');
      if (!findRes) {
        p('Looks over the whole site for things the map data got wrong, and offers a fix for each.');
        o.push(
          btn(
            'Check this map',
            () => {
              ED.find();
              drawPanel();
            },
            { cls: 'go' }
          )
        );
      } else if (!findRes.k) {
        const tot = Object.values(findRes.R).reduce((a, l) => a + l.length, 0);
        p(tot ? `${tot} spots to look at.` : 'Nothing left on these checks.');
        o.push(
          el(
            'ul',
            { cls: 'edL' },
            Object.entries(CHECKS).map(([k, C]) =>
              el(
                'li',
                {},
                el('span', { cls: 'n', textContent: String(findRes.R[k].length) }),
                btn(
                  C.name,
                  () => {
                    findRes.k = k;
                    findRes.i = 0;
                    showFind();
                  },
                  { cls: 'nm', disabled: !findRes.R[k].length }
                )
              )
            )
          )
        );
        o.push(
          btn('Check again', () => {
            ED.find();
            drawPanel();
          })
        );
      } else {
        const k = findRes.k,
          C = CHECKS[k],
          L = findRes.R[k],
          r = L[findRes.i];
        o.push(
          btn('All checks', () => {
            findRes.k = null;
            sel = [];
            drawPanel();
          }),
          el('h4', { textContent: C.name })
        );
        p(C.why);
        if (!/^tree/.test(k))
          o.push(
            check(
              'Hide the woods while I look',
              () => opt.fOpen !== false,
              v => {
                opt.fOpen = v;
                drawPanel();
              }
            )
          );
        o.push(
          pickRow(
            [
              ['near', 'Nearest first'],
              ['worst', 'Worst first']
            ],
            opt.fSort || 'near',
            v => {
              opt.fSort = v;
              ED.find();
              findRes.k = k;
              showFind();
            }
          )
        );
        if (r) {
          o.push(
            el('p', { style: 'color:var(--tx)', textContent: `${findRes.i + 1} of ${L.length}: ${r.t}` }),
            el(
              'div',
              { cls: 'edRow' },
              btn('Back', () => {
                findRes.i = (findRes.i + L.length - 1) % L.length;
                showFind();
              }),
              btn('Next', () => {
                findRes.i = (findRes.i + 1) % L.length;
                showFind();
              })
            ),
            el(
              'div',
              { cls: 'edRow' },
              btn(
                C.fix,
                () => {
                  ED.fix(k, [r]);
                  L.splice(findRes.i, 1);
                  if (findRes.i >= L.length) findRes.i = 0;
                  showFind();
                },
                { cls: 'go' }
              )
            ),
            el(
              'div',
              { cls: 'edRow' },
              btn(`Fix all ${L.length}`, () =>
                ask(`${C.fix}: all ${L.length}?`, 'This is one step, so one undo brings them all back.', `Fix all ${L.length}`, () => {
                  const n = L.length;
                  ED.fix(k, L);
                  ED.find();
                  findRes.k = null;
                  sel = [];
                  drawPanel();
                  toast(`${n} fixed`);
                })
              )
            )
          );
        } else p('All done here.');
      }
    }
    panel.replaceChildren(...o);
    panel.scrollTop = sc;
  }
  function showFind() {
    const r = findRes.R[findRes.k][findRes.i];
    if (r) {
      goTo(r.x, r.z, r.q ? clamp(r.q.b.r * 5, 70, 500) : 150);
      sel = r.q ? [origOf(r.q.b)].filter(Boolean) : [];
    }
    drawPanel();
  }
  function setTool(t, quiet) {
    if (t === tool && !quiet) return;
    if (linePts && t !== 'line') linePts = null;
    tool = t;
    if (!quiet && !['select', 'task', 'gate', 'lift'].includes(t)) sel = [];
    if (t === 'gate') sel = sel.filter(i => i.t === 'gate');
    if (t === 'task') sel = sel.filter(i => i.t === 'tp');
    panel.scrollTop = 0;
    drawPanel();
  }
  ED.tool = setTool;
  ED.opt = opt;

  /* ---------- Top bar ---------- */
  const PLACES = {
    lookout: [
      ['Launch', 0, -90],
      ['Landing field', 0, -1538],
      ['Burkhalter Gap', 1250, -300],
      ['Cloudland Canyon', -5300, -100],
      ['Covenant College', 6543, -100],
      ['Point Park', 15613, 0]
    ],
    hensons: [
      ['Launch', 0, -40],
      ['Landing field', 250, -2075]
    ]
  };
  function drawTop() {
    const site = el(
      'select',
      { 'aria-label': 'Site', on: { change: () => switchSite(site.value) } },
      Object.values(SW.worlds)
        .filter(w => w.height)
        .map(w => el('option', { value: w.key, textContent: w.name, selected: w.key === SE.site }))
    );
    const go = el(
        'select',
        {
          'aria-label': 'Go to',
          on: {
            change: () => {
              const q = (PLACES[SE.site] || [])[go.value];
              if (q) goTo(q[1], q[2], 420, 0);
              go.value = '';
              go.blur();
            }
          }
        },
        el('option', { value: '', textContent: 'Go to' }),
        (PLACES[SE.site] || []).map((q, i) => el('option', { value: i, textContent: q[0] }))
      ),
      s = $('edSave') ? $('edSave').textContent : '';
    top.replaceChildren(
      el('b', { textContent: 'Sink or Soar editor' }),
      site,
      go,
      btn('Undo', ED.undo, { disabled: !undo.length, title: undo.length ? undo[undo.length - 1].name + ' (Ctrl+Z)' : '' }),
      btn('Redo', ED.redo, { disabled: !redo.length, title: 'Ctrl+Shift+Z' }),
      btn('Top view', topView, { title: 'M' }),
      btn(hideWoods ? 'Show woods' : 'Hide woods', toggleWoods, { title: 'H' }),
      el('span', { cls: 'sp' }),
      el('span', { id: 'edSave', textContent: s, title: s }),
      btn('Save', () => save(), { title: 'Ctrl+S' }),
      btn('Versions', versions),
      btn('File', fileDlg),
      btn('Keys', keysDlg),
      btn('Fly', flyDlg, { cls: 'go', title: 'F2 flies from launch' })
    );
  }
  bar.append(el('span', { id: 'edHint' }), el('span', { id: 'edPos', cls: 'm' }), el('span', { id: 'edFps', cls: 'm' }));
  function keysDlg() {
    dialog(
      'Keys and mouse',
      el(
        'table',
        {},
        el(
          'tbody',
          {},
          [
            ['W A S D', 'Move over the map. Shift goes faster.'],
            ['Q, E', 'Down, up'],
            ['Right-drag', 'Look around'],
            ['Alt + drag', 'Circle the spot you grabbed'],
            ['Middle-drag, or Space + drag', 'Slide the map'],
            ['Wheel', 'Zoom to the mouse'],
            ['M', 'Top view'],
            ['H', 'Hide or show the woods'],
            ['J', 'Look at what is selected'],
            ['R, Shift + R', 'Turn 15 or 90 degrees'],
            [', and .', 'Turn 5 degrees'],
            ['Page Up, Page Down', 'Raise or lower by half a metre'],
            ['[ and ]', 'Brush size'],
            ['Shift + drag', 'Select everything in a box'],
            ['Delete', 'Remove, or hide what the map built'],
            ['Ctrl + Z, Ctrl + Shift + Z', 'Undo, redo'],
            ['Ctrl + D, C, V', 'Duplicate, copy, paste at the mouse'],
            ['Ctrl + S', 'Save'],
            ['F2', 'Fly, and back again']
          ].map(([a, b]) => el('tr', {}, el('td', { textContent: a }), el('td', { textContent: b })))
        )
      ),
      btn('Close', closeDlg)
    );
  }
  function flyDlg() {
    const w = el(
        'select',
        {
          on: {
            change: () => {
              opt.wind = +w.value;
              keepOpt();
            }
          }
        },
        WLEVELS.map((l, i) => el('option', { value: i, textContent: l.name, selected: i === opt.wind }))
      ),
      g = el(
        'select',
        { on: { change: () => applyGlider(g.value) } },
        Object.values(GLIDERS).map(x => el('option', { value: x.key, textContent: x.name, selected: x.key === GL.key }))
      );
    dialog(
      'Test flight',
      el('div', { cls: 'edF' }, el('span', { textContent: 'Wind' }), w),
      el('div', { cls: 'edF' }, el('span', { textContent: 'Glider' }), g),
      el(
        'div',
        { cls: 'edRow' },
        btn('From launch', () => ED.fly('launch'), { cls: 'go' }),
        btn('From here, in the air', () => ED.fly('here')),
        btn('My task', () => ED.fly('task'), { disabled: !SE.tps().length }),
        btn('My race', () => ED.fly('race'), { disabled: !SE.gates().length })
      ),
      el('p', { textContent: 'F2 or the button at the top brings you back. Nothing you fly changes your edits.' }),
      btn('Close', closeDlg)
    );
  }

  /* ---------- Flying and coming back ---------- */
  const START_T = SW.xc.START_T; // the game's own climb window, s
  ED.fly = (how, it) => {
    if (!SE.on || (how === 'task' && !SE.tps().length) || (how === 'race' && !SE.gates().length)) return;
    {
      const W = SW.worlds[SE.site];
      if (how === 'race' && !W.race) W.race = W._edRace = { name: 'Race', sub: 'test' };
    }
    if (txn) commit();
    autosave();
    closeDlg();
    running = false;
    root.hidden = true;
    lines.visible = false;
    document.body.classList.remove('editing');
    back.hidden = false;
    glider.visible = true;
    if (hideWoods || findOpen) {
      hideWoods = findOpen = false;
      applyWoods();
    }
    SE.launchFrom = how === 'ramp' ? it : null;
    SE.setStart();
    mode = how === 'task' ? SE.TASK : how === 'race' ? 'race' : 'free';
    E.setMode(mode);
    if (how === 'task') SW.xc.select(SE.TASK);
    SW.xc.START_T = how === 'task' ? 5 : START_T; // (a test flight does not wait out the climb window)
    store.set('windLevel', opt.wind);
    wind.level = opt.wind;
    wind.on = opt.wind > 0;
    initAudio();
    beginCountdown();
    if (how === 'here') {
      const h = new V3(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
      S.heading.copy(h);
      S.pos.set(cam.x, Math.max(cam.y, E.groundAt(cam.x, cam.z) + 60), cam.z);
      S.q.setFromEuler(new THREE.Euler(-4 * DEG, cam.yaw, 0, 'YXZ'));
      S.vdir.copy(h);
      S.v = GL.vTrim || 15;
      S.prevV = S.v;
      S.vHold = 0;
      S.airT = 30;
      S.upright = false;
      S.stalled = false;
      S.spin = 0;
      S.diveT = 0;
      state = 'flying';
      snapCamera();
    }
  };
  ED.edit = () => {
    SW.xc.START_T = START_T;
    {
      const W = SW.worlds[SE.site];
      if (W && W._edRace) {
        if (W.race === W._edRace) delete W.race;
        delete W._edRace;
      }
      if (mode !== 'free') {
        mode = 'free';
        E.setMode('free');
      }
    }
    if (state === 'replay' && typeof hlStop === 'function') {
      try {
        hlStop();
      } catch (e) {
        /* not in a replay */
      }
    }
    SW.setSimSpeed(1);
    WATCH.on = false;
    document.body.classList.remove('watching');
    SE.launchFrom = null;
    SE.setStart();
    state = 'edit';
    hud.hidden = true;
    result.hidden = true;
    pauseMenu.hidden = true;
    count.hidden = true;
    menu.hidden = true;
    running = true;
    back.hidden = true;
    root.hidden = false;
    lines.visible = true;
    glider.visible = false;
    document.body.classList.add('editing');
    camera.up.set(0, 1, 0);
    if (camera.fov !== 60) {
      camera.fov = 60;
    }
    camera.near = 0.5;
    camera.updateProjectionMatrix();
    drawTop();
    drawPanel();
  };
  function switchSite(k, then) {
    if (txn) commit();
    autosave();
    say('Building ' + SW.worlds[k].name);
    toast('Building ' + SW.worlds[k].name);
    running = false;
    SE.data[SE.site] = SE.toJSON();
    setTimeout(() => {
      worldKey = k;
      store.set('world', k);
      mode = 'free';
      loadLocal(k);
      E.loadWorld(k);
      E.setMode('free');
      undo.length = redo.length = 0;
      sel = [];
      findRes = null;
      head = null;
      resetRun();
      applyWoods();
      ED.edit();
      goTo(PLACES[k] ? PLACES[k][0][1] : 0, PLACES[k] ? PLACES[k][0][2] : 0, 420, 0);
      say(dirty ? 'Kept in this browser' : '');
      if (then) then();
      else if (dbTried) openCloud();
      else openStores();
    }, 60);
  }
  ED.switchSite = switchSite;
  function loadLocal(k) {
    dirty = false;
    baseTs = 0;
    try {
      const L = JSON.parse(localStorage.getItem(KEY + k) || 'null');
      if (L && L.doc && !SE.check(L.doc)) {
        SE.data[k] = L.doc;
        dirty = !!L.dirty;
        baseTs = L.base || 0;
      }
    } catch (e) {
      /* nothing kept */
    }
  }

  /* ---------- Every frame while editing ---------- */
  const gameFrame = frame;
  let hovT = 0,
    posT = 0,
    fpsN2 = 0,
    fpsT2 = 0;
  function editFrame(t) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000));
    last = t;
    wind.t += dt;
    {
      const agl = Math.max(15, cam.y - solidH(cam.x, cam.z)),
        v = clamp(agl * 1.1, 18, 1500) * (kd.ShiftLeft || kd.ShiftRight ? 3 : 1) * dt,
        f1 = (kd.KeyW || kd.ArrowUp ? 1 : 0) - (kd.KeyS || kd.ArrowDown ? 1 : 0),
        r = (kd.KeyD || kd.ArrowRight ? 1 : 0) - (kd.KeyA || kd.ArrowLeft ? 1 : 0),
        u = (kd.KeyE ? 1 : 0) - (kd.KeyQ ? 1 : 0),
        C = Math.cos(cam.yaw),
        S1 = Math.sin(cam.yaw);
      cam.x += (-S1 * f1 + C * r) * v;
      cam.z += (-C * f1 - S1 * r) * v;
      cam.y += u * v * 0.7;
      cam.y = clamp(cam.y, solidH(cam.x, cam.z) + 2, 9000);
      if (f1 || r || u) groundHit(cur.sx, cur.sy, cur);
    }
    camera.position.set(cam.x, cam.y, cam.z);
    camera.rotation.set(cam.pit, cam.yaw, 0, 'YXZ');
    camera.updateMatrixWorld();
    if (down && down.m === 'brush') strokeStep(dt);
    else if (down && down.m === 'scatter') scatter();
    else if (mvQ && down && down.m === 'move') {
      const q = mvQ;
      mvQ = null;
      moveSel(q[0], q[1]);
    }
    hovT += dt;
    if (hovT > 0.12) {
      hovT = 0;
      hover = !down && tool === 'select' && cur.hit ? pick(cur.sx, cur.sy, false) : null;
    }
    const g = Math.min(900, Math.max(60, (cam.y - solidH(cam.x, cam.z)) * 1.2));
    S.pos.set(cam.x - Math.sin(cam.yaw) * g, 0, cam.z - Math.cos(cam.yaw) * g);
    S.pos.y = solidH(S.pos.x, S.pos.z) + 160; // the sun's shadow box and the lift viewer follow what you look at
    E.update(dt, dt);
    updateSun();
    updateLiftViewer(dt);
    drawLines();
    drawPins();
    SW.gfx.render();
    posT += dt;
    fpsN2++;
    fpsT2 += dt;
    if (posT > 0.1) {
      posT = 0;
      const h = cur.hit ? cur.y : 0,
        sl = cur.hit ? (Math.atan(E.slopeAt(cur.x, cur.z)) * 180) / Math.PI : 0;
      $('edPos').textContent = cur.hit
        ? `x ${Math.round(cur.x)}  z ${Math.round(cur.z)}  ${Math.round(h)} m (${Math.round(h * FTM)} ft)  slope ${Math.round(sl)}\u00b0`
        : '';
      if (fpsT2 > 1) {
        $('edFps').textContent = `${Math.round(fpsN2 / fpsT2)} fps`;
        fpsN2 = fpsT2 = 0;
      }
    }
  }
  frame = function (t) {
    if (running) {
      editFrame(t);
      return;
    }
    gameFrame(t);
    if (!back.hidden && state === 'menu') ED.edit();
  }; // (leaving a flight to the menu comes back here)

  /* ---------- Start ---------- */
  ED.boot = () => {
    loadLocal(worldKey);
    if (!SE.on) {
      SE.editor = true;
      mode = 'free';
      E.loadWorld(worldKey);
    }
    E.setMode('free');
    resetRun();
    goTo(0, -90, 420, 0);
    ED.edit();
    say(dirty ? 'Your unsaved work is back' : '');
    ED.ready = true;
    openStores();
  };
  window.addEventListener('beforeunload', () => autosave());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) autosave();
  });
  root.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => {
    if (!running) return;
    e.preventDefault();
    const x = e.dataTransfer.files[0];
    if (x) x.text().then(importText);
  });
  ED.importText = importText;
  ED.dbg = () => ({ sel, tool, undo, redo, cam, cur, down, dirty, txn, linePts });
  ED.setSel = L => {
    sel = L;
    drawPanel();
  };
  ED.place = placePiece;
  ED.tx = tx;
  ED.add = add;
  ED.del = del;
  ED.turn = turn;
  ED.dup = dup;
  ED.hit = groundHit;
  const waiting = setInterval(() => {
    if (state === 'loading' || !E.world) return;
    clearInterval(waiting);
    ED.boot();
  }, 30);
}
