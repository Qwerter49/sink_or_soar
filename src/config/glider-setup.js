/* How your gliders are set up: which parts are on them and what colors they have, picked in the workshop (src/workshop/). Each glider of yours has its own
   setup. It shows on the glider wherever it is drawn: in flight, by the storage boxes and in the workshop, on every graphics level.

     PARTS, COLORS       all there is to pick, in the order of the workshop
     now                 the setup of the glider that is being drawn: that of the one you fly, or of another one inside as()
     of(key, wing)       the whole setup of glider `key` (of GLIDERS). wing: its name in career mode (WINGS in modes/career.js), else null
     rows(part, key)     the rows of a part that this glider has: a single sheet has no undersail, the Litespeed no kingpost
     lack(row, id)       career mode: what you have to buy first to pick this (an id of its shop), or null
     change(row, id)     picks it for the glider you fly, saves it and puts it on; '' takes a color or a painting off again
     as(setup, fn)       runs fn as if that were `now`
     colors(setup, picked)   the colors and the painting of its sail over `picked` (the colors of the menu): what drawSail and Ultra's pictures take
     tuned(g)            glider numbers g with your trim
     frame(setup)        names what the shape of the frame depends on, for whoever keeps shapes

   What flies differently: `trim` alone (TRIM, below). In career mode the speed base tube, the aero down tubes and the aero king post help as ever once you
   own them (modes/career.js), whatever you hang on the glider. All else is looks.
   Saved: in free flight under `setups`, in career mode with the glider in the career's own save. Only what differs from the glider as it comes is kept, so a
   new default reaches everybody who has not picked that part.

   To add something to pick: give it a line in PARTS, then draw it: the frame in render/glider-model.js (dressFrame), render/ultra/craft.js and
     craft-frame.js, a painting in render/sail-paint.js, its picture in workshop/samples.js.
   Uses: app/shared.js (store), util/util.js (mph), modes/career.js, render/sail-paint.js, sails.js; once the game runs: config/gliders.js.
   Used by: config/gliders.js, sim/vg.js, render/glider-model.js, base-tube.js, sails.js, lesson-gear.js, parked-gliders.js, vario.js, render/ultra/craft.js,
     craft-frame.js, craft-max.js, src/workshop/. */
SW.gliderSetup = (() => {
  'use strict';
  const o = (id, name, note = '', needs = null) => ({ id, name, note, needs }); // needs: what career mode sells it as
  const FINISH = [o('raw', 'Raw aluminum'), o('black', 'Black')];
  const COLORS = [
    ['White', '#f1ede2'],
    ['Red', '#b8202a'],
    ['Orange', '#d9581c'],
    ['Gold', '#e0a21c'],
    ['Lime', '#9bc53d'],
    ['Green', '#2f7d3b'],
    ['Teal', '#1f8f96'],
    ['Sky', '#19a3d6'],
    ['Navy', '#1b2a45'],
    ['Purple', '#6a3aa0'],
    ['Pink', '#e0457b'],
    ['Black', '#1a1a1c']
  ];
  const PARTS = [
    {
      id: 'main',
      name: 'Whole glider',
      rows: [
        { id: 'glider', name: 'Glider' }, // (its list: the gliders you own, workshop/rack.js)
        {
          id: 'trim',
          name: 'Trim speed',
          list: [
            o('slow', 'Slow', 'Hang loop back a notch: it flies slower hands off'),
            o('stock', 'Stock', 'The middle notch'),
            o('fast', 'Fast', 'Hang loop up a notch: it flies faster hands off')
          ]
        }
      ]
    },
    {
      id: 'down',
      name: 'Down tubes',
      rows: [
        { id: 'down', name: 'Tubes', list: [o('round', 'Round', 'Easy to bend back'), o('aero', 'Streamlined', 'Less drag', 'down')] },
        { id: 'downFinish', name: 'Finish', list: FINISH },
        {
          id: 'wires',
          name: 'Wires',
          list: [o('thin', '5/64 in', 'Thin'), o('stock', '3/32 in', 'As it comes'), o('heavy', '1/8 in', 'For hard use')]
        }
      ]
    },
    {
      id: 'bar',
      name: 'Control bar',
      rows: [
        {
          id: 'bar',
          name: 'Base tube',
          list: [
            o('straight', 'Straight', 'Plain round tube'),
            o('speed', 'Speed bar', 'Bent forward, so you can pull in farther', 'speed'),
            o('aero', 'Aero speed bar', 'The same bend with a wing section', 'speed')
          ]
        },
        { id: 'barFinish', name: 'Finish', list: FINISH },
        {
          id: 'wheels',
          name: 'Wheels',
          list: [o('none', 'No wheels'), o('slim', 'Slim', '8 inch, hard'), o('big', 'Big and fat', '12 inch, soft')]
        },
        {
          id: 'vario',
          name: 'Vario',
          list: [
            o('off', 'No vario'),
            o('classic', 'Classic', 'Climb and height', 'vario'),
            o('thermal', 'Thermal Nav', 'With a map and the thermal assistant', 'nav')
          ]
        },
        {
          id: 'varioAt',
          name: 'Vario mount',
          list: [o('left', 'Left pod'), o('right', 'Right pod'), o('tube', 'Down tube', 'On the left one, inside the frame')]
        }
      ]
    },
    {
      id: 'under',
      name: 'Undersail',
      rows: [
        {
          id: 'under',
          name: 'Design',
          list: [
            o('panels', 'Panels', 'As its maker sews it'),
            o('plain', 'Plain'),
            o('stripes', 'Stripes'),
            o('arrows', 'Arrows'),
            o('checks', 'Checkers')
          ]
        },
        { id: 'under1', name: 'Front', color: true },
        { id: 'under2', name: 'Stripe', color: true },
        { id: 'under3', name: 'Back', color: true }
      ]
    },
    {
      id: 'top',
      name: 'Topsail',
      rows: [
        {
          id: 'top',
          name: 'Design',
          list: [
            o('panels', 'Panels'),
            o('monarch', 'Monarch'),
            o('front', 'Big front'),
            o('sunburst', 'Sunburst'),
            o('halves', 'Half and half'),
            o('tiedye', 'Tie-dye')
          ]
        },
        { id: 'edge', name: 'Leading edge', color: true },
        { id: 'main', name: 'Main sail', color: true },
        { id: 'back', name: 'Trailing edge', color: true }
      ]
    },
    {
      id: 'king',
      name: 'Kingpost',
      rows: [
        { id: 'king', name: 'Post', list: [o('round', 'Round'), o('aero', 'Streamlined', 'Less drag', 'king')] },
        { id: 'kingFinish', name: 'Finish', list: FINISH },
        {
          id: 'telltale',
          name: 'Telltale',
          list: [o('none', 'Bare'), o('yarn', 'Red yarn', 'Shows which way the air comes'), o('flags', 'Prayer flags')]
        }
      ]
    }
  ];
  /* Each glider as it comes. COMMON holds for all of them, STOCK for one. The Alpha of the training hills stays as it is: nobody owns it.
     The colors are left out: without a pick a sail has those of the menu, or its own design in career mode. */
  const COMMON = {
    trim: 'stock',
    down: 'round',
    downFinish: 'raw',
    wires: 'stock',
    bar: 'speed',
    barFinish: 'raw',
    wheels: 'none',
    under: 'panels',
    top: '',
    king: 'round',
    kingFinish: 'raw',
    telltale: 'none'
  };
  const BLACK = { down: 'aero', downFinish: 'black', bar: 'aero', barFinish: 'black', king: 'aero', kingFinish: 'black' };
  const STOCK = { falcon: {}, sport: BLACK, rx: BLACK, alpha: { bar: 'straight', wheels: 'big' } };
  // Without the part in career mode: [the row, what it is on then]
  const BARE = { speed: ['bar', 'straight'], down: ['down', 'round'], king: ['king', 'round'] };
  const TRIM = { slow: -1.5, stock: 0, fast: 2 }; // mph of the speed it flies hands off

  const allRows = PARTS.flatMap(p => p.rows),
    rowOf = id => allRows.find(r => r.id === id),
    itemOf = (id, value) => (rowOf(id).list || []).find(i => i.id === value),
    fits = (id, value) => rowOf(id) && (rowOf(id).color ? /^#[0-9a-f]{6}$/i.test(value) : !!itemOf(id, value)),
    stock = key => ({ ...COMMON, ...STOCK[key] });

  /* ---------- What is saved ---------- */
  const career = () => SW.career;
  function savedFree() {
    try {
      return JSON.parse(store.get('setups')) || {};
    } catch (e) {
      return {}; // (nothing saved yet, or broken)
    }
  }
  const saved = (key, wing) => (wing ? career().lookOf(wing) : savedFree()[key]) || {};
  function save(key, wing, picks) {
    if (wing) career().setLook(wing, picks);
    else store.set('setups', JSON.stringify({ ...savedFree(), [key]: picks }));
  }
  function of(key, wing = null) {
    const setup = { key, wing, ...stock(key) };
    if (key === 'alpha') return setup;
    const has = part => !wing || career().hasPart(wing, part);
    for (const [part, [row, bare]] of Object.entries(BARE)) if (!has(part)) setup[row] = bare;
    for (const [row, value] of Object.entries(saved(key, wing))) {
      if (!fits(row, value)) continue; // (from another build)
      const { needs } = itemOf(row, value) || {};
      if (!needs || has(needs)) setup[row] = value;
    }
    return setup;
  }

  /* ---------- What is on a glider ---------- */
  const X = { PARTS, COLORS, now: null, of, rows, value, lack, change, wear, as, colors, frame, tuned, rowOf };
  // The glider you fly changed, or a part on it (config/gliders.js applyGlider)
  function wear(key) {
    X.now = of(key, career().flying(key));
  }
  function as(setup, fn) {
    const was = X.now;
    X.now = setup;
    try {
      return fn();
    } finally {
      X.now = was;
    }
  }
  function rows(part, key = GL.key) {
    if (part === 'under' && !SW.wing.of(key)) return [];
    if (part === 'king' && key === 'rx') return [];
    const mounted = SW.vario.kind !== 'off',
      bought = part === 'top' && X.now.wing && SW.sails.ofWing(X.now.wing); // (a used glider comes with a painting of its own)
    return PARTS.find(p => p.id === part)
      .rows.filter(r => r.id !== 'varioAt' || mounted)
      .map(r => (r.id === 'top' && bought ? { ...r, list: [o('', bought.name || 'As it came', 'The sail it came with'), ...r.list] } : r));
  }
  // The vario is yours and goes from glider to glider: which one, and where it hangs, is kept by render/vario.js
  function value(row) {
    if (row === 'vario') return SW.vario.kind;
    if (row === 'varioAt') return SW.vario.side;
    return row === 'top' ? paintingOf(X.now) || (X.now.wing && SW.sails.ofWing(X.now.wing) ? '' : 'panels') : X.now[row];
  }
  function lack(row, id) {
    const { needs } = itemOf(row, id) || {};
    return needs && X.now.wing && !career().hasPart(X.now.wing, needs) ? needs : null;
  }
  function change(row, id) {
    const { key, wing } = X.now;
    if ((id !== '' && !fits(row, id)) || lack(row, id) || wing === 'school' || key === 'alpha') return false; // (those two are not yours)
    if (row === 'vario' || row === 'varioAt') SW.vario.pick(row === 'vario' ? 'kind' : 'side', id);
    else {
      const picks = { ...saved(key, wing), [row]: id };
      if (id === '' || id === stock(key)[row]) delete picks[row]; // (as it comes: nothing to keep)
      save(key, wing, picks);
      applyGlider(key);
      applyVG(); // (applyGlider leaves the numbers without VG)
    }
    return true;
  }
  // Glider numbers g (an entry of GLIDERS, or what sim/vg.js and career mode made of it) with your trim
  function tuned(g) {
    const more = TRIM[X.now.trim] * MPHs;
    return more ? { ...g, vTrim: g.vTrim + more, vSlow: Math.min(g.vSlow, g.vTrim + more - 0.5) } : g;
  }
  function frame(setup = X.now) {
    return ['down', 'downFinish', 'barFinish', 'king', 'kingFinish'].map(k => setup[k]).join(' ');
  }

  /* ---------- Its sail ----------
     picked: { le, body, te, tip, ... }, the colors of the menu, and what a career glider's own design makes of them (render/sails.js). Without a design or a
     color of its own a sail keeps all of that. */
  const paintingOf = setup => setup.top || (setup.edge || setup.main || setup.back ? 'panels' : ''); // ('': as it comes)
  function colors(setup, picked) {
    const c = { ...picked },
      own = { le: setup.edge, body: setup.main, te: setup.back, tip: setup.edge };
    for (const [k, v] of Object.entries(own)) if (v) c[k] = v;
    const top = paintingOf(setup);
    if (top) c.paint = SW.sailPaint.TOPS[top] ? (g, w, h) => SW.sailPaint.TOPS[top](g, w, h, c) : undefined;
    const under = { front: setup.under1, stripe: setup.under2, back: setup.under3 },
      design = SW.sailPaint.UNDERS[setup.under];
    c.under = design ? { ...under, paint: design } : under;
    return c;
  }
  X.now = of('falcon');
  return X;
})();
