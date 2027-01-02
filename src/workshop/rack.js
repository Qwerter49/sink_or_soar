/* The workshop's menu: the card rack. Buttons for the parts along the top, and along the bottom a rack with a picture card for every choice; the glider in the
   garage behind it (stage.js) wears what you pick at once. The name of the glider stands over the rack on every page. The cards fold away, so the whole glider is in view.
   The gliders are sorted by their maker, and the page of gliders shows one maker's at a time.

     SW.workshop.rack.begin(root)    fills the workshop's page (door.js) and shows the glider you fly
     act(what)      does what a button says in its data-a: "part:2", "turn:1", "row:0", "pick:1:aero", "step:-1", "glider:1", "maker:Moyes", "fold", "buy",
                    "sail", "back", "done"
     key(e), pad(pressed, left, right)    the keyboard and the controller; both return true for what they used
     resize(), end()

   What there is to pick, what it does and where it is kept: config/glider-setup.js. In career mode a part of the shop can be tried on before it is yours: it hangs on the
   glider here until you buy it or leave. The school's Falcon stays as it is, but for your vario. A used glider's sail pages are closed until it has a new sail, which
   can be bought right there.
   To change: lay() and spots() say where everything goes, by the shape of the screen: 'wide', 'short' (a phone on its side) or 'tall' (held upright); the looks are in
     workshop.css.
   Uses: src/workshop/stage.js, config/glider-setup.js, gliders.js, modes/career.js, render/vario.js, sails.js, sim/vg.js, input/input-state.js, ui/menus.js (gliderOK), audio/feedback.js,
     app/shared.js, app/run-state.js, util/util.js. Used by: src/workshop/door.js. */
SW.workshop.rack = (() => {
  'use strict';
  const { stage } = SW.workshop,
    { clamp } = SW.util,
    setups = SW.gliderSetup,
    C = SW.career;
  let root = null, // the page of the workshop
    menu = null,
    part = 0, // of parts()
    row = 0,
    tried = {}, // career mode: { row: choice } that is not yours yet
    folded = false, // the cards are put away: only the name stays, and the camera shows the whole glider
    coming = null, // the glider that the hoist is bringing
    maker = null, // whose gliders are looked through; null: the maker of the one on the stand
    form = 'wide',
    u = 17, // px: the measure of everything on a computer
    plan = null; // lay()

  /* ---------- What there is to pick ---------- */
  const free = () => !C.on(),
    wing = () => setups.now.wing,
    isSchools = () => wing() === 'school';
  const parts = () => setups.PARTS.filter(p => setups.rows(p.id).length);
  const partNow = () => parts()[part];
  // A page of the sail that came with a used glider: nothing on it can be changed
  const closed = () => ['top', 'under', 'mylar'].includes(partNow().id) && setups.sewn();
  // The rows of the part that is open. On the school's glider you can only take another one, and set your vario
  const rows = () => {
    if (closed()) return [];
    const list = setups.rows(partNow().id);
    return isSchools()
      ? list.filter(r => ['glider', 'vario', 'varioAt', 'model', 'harness', 'stripe', 'libero', 'helmet'].includes(r.id))
      : list;
  };
  // The new sail of the shop, offered on a closed page
  const newSail = () => (closed() && C.offHours() && C.shop().find(i => i.id === 'sail')) || null;
  const MAKERS = ['Wills Wing', 'Moyes'],
    makerOf = g => GLIDERS[g.key].maker;
  // The gliders you can put on the stand, one maker after the other: [{ id, name, note, key, off }]
  const gliders = () => owned().sort((a, b) => MAKERS.indexOf(makerOf(a)) - MAKERS.indexOf(makerOf(b)));
  function owned() {
    if (free()) {
      const keys = ['falcon', 'malibu', 'sport', 'gecko', 'rx', 't3'];
      if (!keys.includes(GL.key)) keys.unshift(GL.key); // (the school's Alpha, while the Training Hills are the site)
      return keys.map(key => ({
        id: key,
        name: GLIDERS[key].name,
        note: GLIDERS[key].sub.split(' \u00b7 ').slice(1).join(', '),
        key,
        off: state === 'setup' && !gliderOK(key)
      }));
    }
    const { wings, fly } = C.look();
    return Object.keys(wings)
      .filter(k => k === fly || (k !== 'school' && wings[k].broken < C.TOTAL))
      .map(k => ({ id: k, name: C.WINGS[k].name, note: C.WINGS[k].about, key: C.WINGS[k].GL, wing: k, off: k !== fly && !C.mayFly(k) }));
  }
  const gliderNow = () => coming || (free() ? GL.key : C.look().fly),
    nameNow = () => gliders().find(g => g.id === gliderNow()).name;
  // The colours the sail has without a pick, by the row that changes each
  function stockColors() {
    const { now } = setups,
      bare = { ...baseColors(), ...(now.wing ? SW.sails.ofWing(now.wing) : null) },
      sc = setups.colors(now, bare),
      U = SW.sails.UNDER[now.key] || {};
    return { edge: bare.le, main: bare.body, back: bare.te, tip: sc.le, under1: sc[U.front], under2: sc[U.stripe], under3: sc[U.back] };
  }
  const makerShown = () => maker || makerOf(gliders().find(g => g.id === gliderNow()));
  // The cards of a row: of the gliders only those of the maker that is shown
  const cardsOf = r => (r.id === 'glider' ? gliders().filter(g => makerOf(g) === makerShown()) : choices(r));
  const STOCK = 'stock';
  function choices(r) {
    if (r.id === 'glider') return gliders();
    if (r.color)
      return [
        { id: STOCK, name: 'Stock', color: r.stock === undefined ? stockColors()[r.id] : r.stock },
        ...(r.colors || setups.COLORS).map(([name, color]) => ({ id: color, name, color }))
      ];
    return r.list;
  }
  function value(r) {
    if (r.id === 'glider') return gliderNow();
    if (r.color) return setups.value(r.id) || STOCK;
    return tried[r.id] || setups.value(r.id);
  }
  // What hangs on the stand: your setup, with what you only try on
  const setupNow = () => ({ ...setups.now, ...tried }),
    varioNow = () => ({ kind: tried.vario || SW.vario.kind, side: SW.vario.side });
  // Prices, of career mode's shop
  function price(r, choice) {
    const need = !r.color && r.id !== 'glider' && setups.lack(r.id, choice.id),
      item = need && C.shop().find(i => i.id === need);
    return item ? { need, ...item } : null;
  }
  const bill = () => Object.entries(tried).map(([id, choice]) => ({ row: setups.rowOf(id), ...price(setups.rowOf(id), { id: choice }) }));

  /* ---------- Picking ---------- */
  const SAIL_ROWS = [...setups.SAIL, 'set', 'mylarMain', 'mylarSwoosh', 'mylarShade', 'mylarOuter', 'mylarBack', 'load'];
  function pick(r, id) {
    setups.said = '';
    if (r.id === 'glider') return bring(id);
    if (price(r, { id })) tried[r.id] = id;
    else {
      delete tried[r.id];
      if (value(r) !== id) setups.change(r.id, id === STOCK ? '' : id);
    }
    SW.workshop.changed();
    SW.feedback.play('fit', 2);
    stage.dress(setupNow(), varioNow(), partNow().id === 'gear' ? '' : SAIL_ROWS.includes(r.id) ? 'sail' : 'frame');
  }
  // Another glider: the hoist brings it, and from then on you fly it
  function bring(id) {
    const to = gliders().find(g => g.id === id);
    if (!to || to.off || id === gliderNow()) return;
    coming = id;
    maker = null;
    tried = {};
    stage.swap(() => {
      if (coming !== id) return; // (another one was picked meanwhile)
      coming = null;
      const open = partNow().id;
      if (!free()) C.flyWith(id);
      applyGlider(to.key);
      resetVG();
      part = Math.max(
        0,
        parts().findIndex(p => p.id === open)
      );
      row = Math.min(row, Math.max(0, rows().length - 1));
      SW.workshop.changed(true);
      stage.dress(setupNow(), varioNow());
      stage.go(viewNow(), true);
      draw();
    });
  }
  function buySail() {
    if (!newSail() || !C.buy('sail')) return;
    SW.workshop.changed();
    SW.feedback.play('go', 2);
    stage.dress(setupNow(), varioNow(), 'sail');
  }
  function buy() {
    const all = bill();
    if (!all.length) return buySail(); // (the button of a closed page, by key or controller)
    if (!C.offHours() || all.reduce((sum, i) => sum + i.price, 0) > C.look().money) return;
    for (const { row: r, need } of all) {
      if (!C.buy(need)) continue;
      const id = tried[r.id];
      delete tried[r.id];
      if (r.id === 'vario') SW.vario.limit(C.bestVario());
      setups.change(r.id, id);
    }
    SW.workshop.changed();
    SW.feedback.play('go', 2);
    stage.dress(setupNow(), varioNow());
  }
  const viewNow = () => {
    if (folded) return 'main';
    const { id } = partNow(),
      r = rows()[row];
    if (id === 'mylar') return 'top';
    if (id === 'saved') return 'main';
    return id === 'bar' && r && ['vario', 'varioAt'].includes(r.id) ? 'vario' : id; // (the vario is looked at from the pilot's side)
  };
  const ACTS = {
    part(i) {
      part = (+i + parts().length) % parts().length;
      row = 0;
      maker = null;
    },
    turn: by => ACTS.part(part + +by),
    row(i) {
      row = clamp(+i, 0, Math.max(0, rows().length - 1));
      maker = null;
    },
    maker: name => (maker = name),
    pick(i, id) {
      row = +i;
      pick(rows()[row], id);
    },
    step(by) {
      const r = rows()[row];
      if (!r) return;
      // (cards that do something are not tried one by one: the focus moves over them, and Enter or A takes one)
      if (r.act) {
        const cards = [...menu.querySelectorAll('.card:not(:disabled)')],
          i = cards.indexOf(document.activeElement);
        if (cards.length) cards[(Math.max(i, by > 0 ? -1 : 0) + +by + cards.length) % cards.length].focus();
        return;
      }
      // (left and right go through every maker's gliders, or through those of another maker that is being looked at)
      const own = cardsOf(r).some(o => o.id === value(r)),
        list = (own ? choices(r) : cardsOf(r)).filter(o => !o.off),
        i = list.findIndex(o => o.id === value(r));
      if (list.length) pick(r, list[i < 0 && by < 0 ? list.length - 1 : (i + +by + list.length) % list.length].id);
    },
    glider(by) {
      const list = gliders().filter(g => !g.off || g.id === gliderNow()),
        i = list.findIndex(g => g.id === gliderNow());
      bring(list[(i + +by + list.length) % list.length].id);
    },
    buy,
    sail: buySail,
    fold() {
      const was = plan.rackHigh;
      folded = !folded;
      lay(true);
      slide = plan.rackHigh - was;
    },
    back() {
      if (part || row) ACTS.part(0);
      else SW.workshop.close();
    },
    done: () => SW.workshop.close()
  };
  // What asks for the cards while they are away only brings them back
  const CARDS = ['part', 'turn', 'row', 'pick', 'step', 'back', 'buy', 'sail'];
  function act(what) {
    let [name, ...args] = what.split(':');
    const before = viewNow();
    if (folded && CARDS.includes(name)) {
      ACTS.fold();
      if (['step', 'back', 'buy', 'sail'].includes(name)) name = '';
    }
    if (name) ACTS[name](...args);
    SW.feedback.play(name === 'back' || !root ? 'back' : 'pick');
    if (!root) return; // (closed)
    draw();
    if (viewNow() !== before) stage.go(viewNow());
    else stage.settle();
  }

  /* ---------- Where everything goes ---------- */
  // glide: the camera goes to its new place instead of being there at once
  function lay(glide) {
    const { innerWidth: w, innerHeight: h } = window;
    form = w < h * 0.8 ? 'tall' : h < 520 ? 'short' : 'wide';
    u = clamp(Math.min(w / 75, h / 42), 14, 34);
    const open = form === 'tall' ? clamp(h * 0.47, 320, 420) : form === 'short' ? 164 : clamp(h * 0.34, 215, 430),
      shut = form === 'wide' ? 2.6 * u : 40, // (only the name and the way back to the cards)
      rackHigh = Math.round(folded ? shut : open),
      top = form === 'tall' ? 132 : form === 'short' ? 44 : 3.2 * u,
      gap = form === 'wide' ? 1.4 * u : 14; // (the name stands up out of the rack)
    root.dataset.form = form;
    root.style.setProperty('--u', `${u}px`);
    root.style.setProperty('--h', `${rackHigh}px`);
    plan = { w, h, rackHigh };
    stage.size(w, h);
    stage.free({ x: 0, y: top, w, h: h - rackHigh - top - gap }, glide);
  }
  const at = (x, y, w, h) => `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px`;
  /* The rows that have a tab now. When there are more than there is room for, they go on pages: { from, shown, next (the first row of the next page, or -1) } */
  function tabPage() {
    const { w: wide, rackHigh: high } = plan,
      all = rows().length,
      room = form === 'wide' ? Math.floor((high - 3.9 * u) / (1.85 * u)) : Math.floor((wide - 15) / 89),
      fit = Math.max(3, room);
    if (all <= fit) return { from: 0, shown: all, next: -1 };
    const each = fit - 1, // (the last place turns the page)
      from = Math.floor(row / each) * each;
    return { from, shown: Math.min(each, all - from), next: from + each < all ? from + each : 0 };
  }
  const makersOpen = () => rows()[row] && rows()[row].id === 'glider';
  /* The places in the rack, px from its corner, for n cards: { tab(i), card(i), stats ('': no room) }. color: small cards of plain cloth. */
  function spots(n, color) {
    const { w: wide, rackHigh: high } = plan,
      page = tabPage(),
      tabs = page.shown + (page.next < 0 ? 0 : 1) || 1;
    if (form === 'wide') {
      const pad = 1.2 * u,
        y = 3.2 * u,
        low = 1.1 * u,
        tabHigh = Math.min(2.5 * u, (high - y - low + 0.4 * u) / tabs),
        x = pad + 11.5 * u,
        stats = 16 * u,
        room = wide - x - stats - 2 * pad,
        columns = color ? Math.max(7, Math.ceil(n / 2)) : n, // (two lines of them)
        lines = Math.ceil(n / columns),
        gap = (color ? 0.5 : 0.85) * u,
        w = Math.min(color ? Infinity : 15.5 * u, (room - gap * (columns - 1)) / columns),
        h = (high - y - low - gap * (lines - 1)) / lines;
      return {
        tab: i => at(pad, y + i * tabHigh, 10.3 * u, tabHigh - 0.35 * u),
        card: i => at(x + (i % columns) * (w + gap), y + Math.floor(i / columns) * (h + gap), w, h),
        stats: at(wide - pad - stats, y, stats, high - y - low)
      };
    }
    const pad = 10,
      upright = form === 'tall',
      line = 40, // the tabs
      under = upright && makersOpen() ? 38 : 0, // the makers, between the tabs and the cards
      y0 = upright ? 42 : 2,
      tabWide = Math.min(upright ? Infinity : 104, (wide - 2 * pad - 5 * (tabs - 1)) / tabs),
      y = y0 + line + 12 + under,
      columns = color ? (upright ? 5 : 13) : upright ? 3 : 6,
      lines = Math.ceil(n / columns),
      gap = color ? 6 : 10,
      w = Math.min(color ? Infinity : 150, (wide - 2 * pad - gap * (columns - 1)) / columns),
      h = Math.min((high - y - pad - gap * (lines - 1)) / lines, upright ? 150 : Infinity),
      left = high - y - (h + gap) * lines, // under the cards
      beside = wide - 2 * pad - (w + gap) * Math.min(n, columns); // and beside them
    return {
      tab: i => at(pad + i * (tabWide + 5), y0 + 6, tabWide, line - 6),
      card: i => at(pad + (i % columns) * (w + gap), y + Math.floor(i / columns) * (h + gap), w, h),
      stats:
        upright && left > 100
          ? at(pad, high - left + 4, wide - 2 * pad, left - 14)
          : !upright && beside > 200
            ? at(wide - pad - Math.min(beside, 260), y, Math.min(beside, 260), high - y - pad)
            : ''
    };
  }

  /* ---------- Drawing it ---------- */
  const esc = text => String(text).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  // o: { cls, label, on (is it the one that is picked), style, off }
  const button = (what, html, { cls = '', label = '', on, style = '', off } = {}) =>
    `<button type="button" data-a="${what}" class="${cls}"${label ? ` aria-label="${esc(label)}"` : ''}${on === undefined ? '' : ` aria-pressed="${on}"`}${style ? ` style="${style}"` : ''}${off ? ' disabled' : ''}>${html}</button>`;
  const arrow = (what, d, label) =>
    button(
      what,
      `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d < 0 ? 'M13.5 2 5 10l8.500 8' : 'M6.500 2 15 10l-8.500 8'}"/></svg>`,
      { cls: 'ar', label }
    );
  const NOTHING =
    '<svg viewBox="0 0 60 40" fill="none" stroke="#6f6654" stroke-width="3" aria-hidden="true"><path d="M30 4v8a7 7 0 1 1-7 7"/></svg>'; // an empty hook
  // The pictures on the cards, each taken once
  const pictures = new Map();
  function pictureOf(r, o) {
    const own = r.id === 'glider',
      setup = own ? setups.of(o.key, o.wing || null) : setupNow(),
      vario = varioNow(),
      look = r.act
        ? JSON.stringify(setups.preview(o.id, setup.key))
        : own || SAIL_ROWS.includes(r.id)
          ? JSON.stringify(setup)
          : ['downFinish', 'barFinish', 'kingFinish', 'down', 'king', 'bar', 'edge', 'wheels'].map(k => setup[k]).join(),
      id = `${r.id} ${o.id} ${setup.key} ${schemeKey} ${look} ${vario.kind}`;
    if (!pictures.has(id)) pictures.set(id, stage.picture(r.id, o.id, setup, vario));
    return pictures.get(id);
  }
  function card(r, o, i, style) {
    const on = o.id === value(r);
    if (r.color)
      return button(`pick:${row}:${o.id}`, `<span class="cloth" style="--c:${o.color || '#8a8272'}"></span><b>${o.name}</b>`, {
        cls: 'card color',
        on,
        style
      });
    const picture = pictureOf(r, o),
      cost = price(r, o),
      note = cost ? `<em class="cost">$${cost.price}</em>` : on ? '<em>On</em>' : '';
    return button(
      `pick:${row}:${o.id}`,
      `<span class="shot">${picture ? `<img src="${picture}" alt="">` : NOTHING}</span><b>${esc(o.name)}</b>${note}`,
      {
        cls: 'card',
        on,
        style,
        off: o.off
      }
    );
  }
  // The best glide: with VG that is with all of it pulled
  function bestGlide() {
    if (!GL.vg) return (GL.pub || GL).LD;
    const { pa, pb } = fitPolar(...(GL.vgFull || VG_FULL).polar);
    return 1 / (2 * Math.sqrt(pa * pb));
  }
  /* How it flies, in the glider's own numbers: [name, words, 0..1 of the bar]. Hands off and roll are with the VG that you launch with. */
  function numbers() {
    const vne = (GL.vgFull && GL.vgFull.vMax) || GL.vMax, // (the top speed that the game flies, not a card's published one)
      glide = bestGlide(),
      roll = GL.rollMax * GL.rollTrim, // rad/s, at the speed it flies by itself
      speed = v => `${spdF(v)} ${spdU()}`,
      share = (v, low, high) => clamp((v - low) / (high - low), 0.06, 1);
    return [
      ['Glide', `${glide.toFixed(0)}:1`, share(glide, 4, 16)],
      ['Top speed', speed(vne), share(vne, 14, 30)],
      ['Hands off', speed(GL.vTrim), share(GL.vTrim, 6, 14)],
      ['Roll', `${Math.round((roll * 180) / Math.PI)}\u00b0/s`, share(roll, 0.3, 1.5)]
    ];
  }
  const bars = () =>
    numbers()
      .map(([name, words, k]) => `<li><span>${name}</span><b><i style="width:${(100 * k).toFixed(0)}%"></i></b><em>${words}</em></li>`)
      .join('');
  // Money, and what you only try on
  function till() {
    if (free()) return '';
    const { money } = C.look(),
      all = bill();
    if (!all.length) return `<p>You have <em>$${fmtN(money)}</em></p>`;
    const sum = all.reduce((n, i) => n + i.price, 0),
      names = all.map(({ row: r }) => choices(r).find(o => o.id === tried[r.id]).name).join(', '),
      list = form === 'wide' ? `Trying on: ${esc(names)}` : ''; // (no room for it on a phone)
    if (!C.offHours()) return `<p>${list && `${list}. `}The shop is closed today</p>`;
    return (
      `<p>${list}</p>` +
      button('buy', sum > money ? `$${sum}, you have $${fmtN(money)}` : `Buy for $${sum}`, { cls: 'buy', off: sum > money })
    );
  }
  const HINT = [
    ['Q E', 'part'],
    ['\u2191 \u2193', 'line'],
    ['\u2190 \u2192', 'pick'],
    ['G', 'glider'],
    ['C', 'cards'],
    ['Esc', 'back']
  ];
  const PAD_HINT = [
    ['LT RT', 'part'],
    ['D-pad', 'pick'],
    ['Y', 'glider'],
    ['View', 'cards'],
    ['B', 'back']
  ];
  // Whose gliders the cards show. A maker that you have no glider of is greyed
  function makers(note) {
    const mine = gliders().map(makerOf),
      chips = MAKERS.map(name => button(`maker:${name}`, name, { cls: 'maker', on: name === makerShown(), off: !mine.includes(name) }));
    return `<nav class="makers" aria-label="Maker">${chips.join('')}<span>${esc(note)}</span></nav>`;
  }
  // The tab on the rack that puts the cards away and brings them back
  const fold = () =>
    button(
      'fold',
      `${folded ? 'Show' : 'Hide'} cards<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${folded ? 'M3 13l7-7 7 7' : 'M3 7l7 7 7-7'}"/></svg>`,
      { cls: 'fold' }
    );
  let slide = 0; // px: how far the rack that is drawn next comes to its place
  function draw() {
    const all = parts(),
      p = partNow(),
      list = rows(),
      r = list[row],
      options = r ? cardsOf(r) : [],
      spot = spots(options.length, r && r.color),
      on = tabPage(),
      now = r && options.find(o => o.id === value(r)),
      had = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.a : '',
      hint = (pad.on ? PAD_HINT : HINT).map(([k, what]) => `<kbd>${k}</kbd> ${what}`).join(' ');
    menu.innerHTML =
      `<nav class="parts" aria-label="Parts">${arrow('turn:-1', -1, 'The part before')}${all.map((q, i) => button(`part:${i}`, q.name, { cls: 'chip', on: i === part })).join('')}${arrow('turn:1', 1, 'The next part')}</nav>` +
      button('done', 'Done', { cls: 'done' }) +
      `<p class="hint">${hint}</p>` +
      `<section class="rack${slide ? ' slid' : ''}" aria-label="${esc(p.name)}" style="--slide:${slide}px"><h1>${esc(nameNow())}</h1>` +
      fold() +
      (folded ? '</section>' : cards());
    function cards() {
      return (
        (makersOpen()
          ? makers((now && now.note) || '')
          : `<p class="what">${r && r.act ? `<b>${esc(setups.said || p.name)}</b>` : !now || r.color ? `<b>${esc(p.name)}</b>` : `<b>${esc(now.name)}</b> ${esc(now.note || '')}`}</p>`) +
        `<div class="money">${till()}</div>` +
        (list.length
          ? list
              .slice(on.from, on.from + on.shown)
              .map((q, i) => button(`row:${on.from + i}`, q.name, { cls: 'tab', on: on.from + i === row, style: spot.tab(i) }))
              .join('') +
            (on.next < 0 ? '' : button(`row:${on.next}`, 'More \u25b8', { cls: 'tab more', style: spot.tab(on.shown) })) +
            options.map((o, i) => card(r, o, i, spot.card(i))).join('')
          : closed()
            ? sewnWords()
            : '<p class="none">This one belongs to the school and stays as it is. Buy a glider of your own in the shop, and set it up here.</p>') +
        (spot.stats && !closed() ? `<ul class="stats" aria-label="How it flies" style="${spot.stats}">${bars()}</ul>` : '') +
        '</section>'
      );
    }
    function sewnWords() {
      const sail = newSail(),
        words = 'This sail came with the glider and stays as it is. Put a new sail on to pick your own design and colors.';
      return `<p class="none">${words}${sail ? `<br><br>${button('sail', `New sail $${fmtN(sail.price)}`, { cls: 'buy', off: !sail.can })}` : ''}</p>`;
    }
    slide = 0;
    const again = had && [...menu.querySelectorAll('[data-a]')].find(b => b.dataset.a === had);
    if (again) again.focus({ preventScroll: true });
  }

  /* ---------- Hands ---------- */
  const KEYS = {
    ArrowLeft: 'step:-1',
    ArrowRight: 'step:1',
    KeyA: 'step:-1',
    KeyD: 'step:1',
    KeyQ: 'turn:-1',
    KeyE: 'turn:1',
    PageUp: 'turn:-1',
    PageDown: 'turn:1',
    KeyG: 'glider:1',
    KeyC: 'fold',
    KeyB: 'buy',
    Escape: 'back'
  };
  // Up and down go from line to line, and on to the next part at the ends
  function line(by) {
    if (folded) return act('fold');
    const next = row + by;
    if (next >= 0 && next < rows().length) act(`row:${next}`);
    else {
      act(`turn:${by}`);
      if (by < 0) act(`row:${rows().length - 1}`);
    }
  }
  function key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return false;
    if (KEYS[e.code]) act(KEYS[e.code]);
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') line(-1);
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') line(1);
    else return false;
    return true;
  }
  const PAD = { 1: 'back', 2: 'buy', 3: 'glider:1', 4: 'turn:-1', 5: 'turn:1', 6: 'turn:-1', 7: 'turn:1', 8: 'fold', 9: 'done', 14: 'step:-1', 15: 'step:1' }; // by button number
  let again = 0; // ms: when the held stick steps on
  // pressed: the buttons that went down just now; left, right: the sticks, [x, y] -1..1. The right one turns the glider
  function controller(pressed, left, right) {
    for (const [i, what] of Object.entries(PAD)) if (pressed[i] && root) act(what);
    if (!root) return;
    if (pressed[12]) line(-1);
    if (pressed[13]) line(1);
    if (pressed[0] && !folded) {
      const held = document.activeElement;
      if (rows()[row] && rows()[row].act && held && menu.contains(held)) held.click();
      else if (Object.keys(tried).length) act('buy');
    }
    if (right[0] || right[1]) stage.drag(right[0] * 0.035, right[1] * 0.025);
    const now = performance.now();
    if (Math.hypot(...left) < 0.6) again = 0;
    else if (now > again) {
      again = now + (again ? 180 : 350);
      if (Math.abs(left[0]) > Math.abs(left[1])) act(`step:${Math.sign(left[0])}`);
      else line(Math.sign(left[1]));
    }
  }
  // A finger or the mouse on the garage turns the glider, two fingers or the wheel come closer
  function listen(canvas) {
    const held = new Map();
    let apart = 0;
    canvas.addEventListener('pointerdown', e => {
      canvas.setPointerCapture(e.pointerId);
      held.set(e.pointerId, [e.clientX, e.clientY]);
      apart = 0;
    });
    canvas.addEventListener('pointermove', e => {
      const was = held.get(e.pointerId);
      if (!was) return;
      held.set(e.pointerId, [e.clientX, e.clientY]);
      if (held.size === 1) return stage.drag((e.clientX - was[0]) * 0.006, (e.clientY - was[1]) * 0.004);
      const [a, b] = [...held.values()],
        now = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (apart) stage.zoom(apart / now);
      apart = now;
    });
    for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => held.delete(e.pointerId));
    canvas.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        stage.zoom(Math.exp(e.deltaY * 0.001));
      },
      { passive: false }
    );
    menu.addEventListener('click', e => {
      const b = e.target.closest('[data-a]');
      if (b) act(b.dataset.a);
    });
  }

  function begin(page, first = 'main') {
    root = page;
    menu = page.querySelector('.menu');
    tried = {};
    coming = null;
    maker = null;
    folded = false;
    slide = 0;
    part = Math.max(
      0,
      parts().findIndex(p => p.id === first)
    );
    row = 0;
    listen(page.querySelector('canvas'));
    if (state === 'setup') applyVG();
    else resetVG(); // (the numbers beside the cards are with the VG that you launch with)
    stage.dress(setupNow(), varioNow());
    lay();
    stage.go(viewNow(), true);
    draw();
  }
  function resize() {
    lay();
    draw();
  }
  function end() {
    root = menu = null;
    pictures.clear();
  }
  return { begin, end, act, key, pad: controller, resize };
})();
