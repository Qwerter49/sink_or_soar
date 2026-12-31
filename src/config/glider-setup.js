/* How your gliders are set up: which parts are on them and what colors they have, picked in the workshop (src/workshop/). Each glider of yours has its own
   setup. It shows on the glider wherever it is drawn: in flight, by the storage boxes and in the workshop, on every graphics level.

     PARTS, COLORS       all there is to pick, in the order of the workshop
     now                 the setup of the glider that is being drawn: that of the one you fly, or of another one inside as()
     preview(id, key)    the setup of a saved design ('d0', ...), for its picture; else that of now
     said                what the last tap on a saved design did, in words
     of(key, wing)       the whole setup of glider `key` (of GLIDERS). wing: its name in career mode (WINGS in modes/career.js), else null
     rows(part, key)     the rows of a part that this glider has: a single sheet has no undersail, the Litespeed no kingpost
     lack(row, id)       career mode: what you have to buy first to pick this (an id of its shop), or null
     sewn()              career mode: the glider still has the sail it came with (a used one), so nothing about its sail can be changed
     change(row, id)     picks it for the glider you fly, saves it and puts it on; '' takes a color or a painting off again
     as(setup, fn)       runs fn as if that were `now`
     colors(setup, picked)   the colors and the painting of its sail over `picked` (baseColors in render/glider-model.js): what drawSail and Ultra's pictures take
     tuned(g)            glider numbers g with your trim
     gear()              what you wear, over the colors that SCHEMES gives (render/glider-model.js): { pod, stripe, helmet }, those you picked; harness: 'libero' or 'tenax' for those
     frame(setup)        names what the shape of the frame depends on, for whoever keeps shapes

   What flies differently: `trim` alone (TRIM, below). `wires` count for how much the glider bears before it breaks (src/sim/breakup.js) and, in career
   mode, for its efficiency (modes/career.js). There the speed base tube, the aero down tubes and the aero king post help as ever once you own them,
   whatever you hang on the glider. All else is looks.
   Saved: in free flight under `setups`, in career mode with the glider in the career's own save. Only what differs from the glider as it comes is kept, so a
   new default reaches everybody who has not picked that part. The harness and the helmet are yours and go from glider to glider: `gear`.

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
  const only = (key, item) => ({ ...item, only: key }); // on one glider

  /* Mylar, on the Litespeed RX alone: panel by panel on the top, the main sail and the trailing edge. [the row, the color row of its panel, its name] */
  const CLOTHS = [o('dacron', 'Cloth'), o('mylar', 'Mylar', 'See-through')],
    MYLAR = [
      ['mylarMain', 'main', 'Main sail'],
      ['mylarSwoosh', 'swoosh', 'Swoosh'],
      ['mylarShade', 'shade', 'Swoosh shade'],
      ['mylarOuter', 'outer', 'Outer section'],
      ['mylarBack', 'back', 'Trailing edge']
    ];

  /* The ready-made looks on the first page: what each one picks. One with no picks is the sail as it comes. */
  const SETS = [
    { id: 'own', name: 'As it comes', picks: {} },
    { ...only('falcon', { id: 'monarch', name: 'Monarch' }), picks: { top: 'monarch' } },
    {
      ...only('sport', { id: 'monarch', name: 'Monarch' }),
      picks: { under: 'monarch', edge: '#b8202a', main: '#1a1a1c', back: '#1a1a1c' }
    },
    { ...only('sport', { id: 'whoosh', name: 'Whoosh' }), picks: { under: 'whoosh', edge: '#1a1a1c', main: '#f1ede2', back: '#1b2a45' } },
    { ...only('rx', { id: 'moyes', name: 'Moyes' }), picks: { top: 'moyes', under: 'moyes' } }
  ];
  // Every row that holds a color of the sail
  const COLOR_IDS = ['edge', 'main', 'back', 'tip', 'under1', 'under2', 'under3', 'panel1', 'panel2', 'panel3', 'panel4', 'panel5', 'outer', 'swoosh', 'shade', 'boom', 'tapes']; // prettier-ignore
  const SAIL = ['top', 'under', 'logo', ...COLOR_IDS];
  // What you wear: [the row, its name, the color of SCHEMES that it replaces]
  const GEAR = [
    ['harness', 'Harness color', 'pod'],
    ['stripe', 'Harness stripe', 'stripe'],
    ['libero', 'Side stripe', 'stripe'], // (the Libero's)
    ['helmet', 'Helmet', 'helmet']
  ];
  const HARNESSES = [
    o('', 'Race pod', 'Pick its color and its stripe'),
    o('libero', 'Woody Valley Libero', 'Slim black pod with a colored side stripe'),
    o('tenax', 'Woody Valley Tenax 4', 'Racing pod with a long tail. Career: 2 points of efficiency', 'tenax')
  ];
  // The Tenax 4 as its maker shows it, until you pick other colors: black with a red top
  const TENAX = { pod: '#17181a', stripe: '#c8202c' };
  // The Libero is black, and its maker sews the side stripe in one of these; the first is the one it comes with
  const LIBERO_BLACK = '#17181a',
    LIBERO_SIDES = [
      ['Red', '#c8202c'],
      ['Turquoise', '#14a9b5'],
      ['Orange', '#ee6a14'],
      ['Lime green', '#8cc63f'],
      ['White', '#f1ede2'],
      ['Blue', '#1e5fb4'],
      ['Grey', '#8d9093']
    ];
  // Gliders that get their maker's own designs and colors alone
  const MAKERS = ['gecko', 'malibu', 't3'];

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
          list: [
            o('thin', '5/64 in', 'Breaks sooner. Career: +1 efficiency'),
            o('stock', '3/32 in', 'As it comes'),
            o('heavy', '1/8 in', 'Strongest. Career: -1 efficiency')
          ]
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
            only('sport', o('monarch', 'Monarch', 'As Wills Wing cuts it')),
            only('sport', o('whoosh', 'Whoosh', 'As Wills Wing cuts it')),
            only('rx', o('moyes', 'Moyes', 'As Moyes lays it out')),
            only('gecko', o('technora', 'Technora', 'Film on top, one panel underneath')),
            only('gecko', o('flash', 'Flash', 'Film on top, a flash underneath')),
            only('gecko', o('asym', 'Asymmetric', 'Film on top, two panels and the Moyes bird underneath')),
            only('gecko', o('dacron', 'Dacron', 'Cloth all over')),
            only('malibu', o('rim', 'Moyes', 'As Moyes sews it')),
            only('t3', o('w', 'The W', 'Film on top, the W underneath')),
            o('plain', 'Plain'),
            o('stripes', 'Stripes'),
            o('arrows', 'Arrows'),
            o('checks', 'Checkers')
          ]
        }
      ]
    },
    {
      id: 'top',
      name: 'Topsail',
      rows: [
        only('gecko', {
          id: 'logo',
          name: 'Print',
          list: [o('name', 'Gecko name', 'On the left wing'), o('bird', 'Moyes bird', 'Across the keel')]
        }),
        {
          id: 'top',
          name: 'Design',
          list: [
            o('panels', 'Panels'),
            only('falcon', o('monarch', 'Monarch')),
            only('rx', o('moyes', 'Moyes', 'As Moyes lays it out')),
            o('front', 'Big front'),
            o('sunburst', 'Sunburst'),
            o('halves', 'Half and half'),
            o('tiedye', 'Tie-dye')
          ]
        }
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
  PARTS.push(
    { id: 'mylar', name: 'Mylar', rows: MYLAR.map(([id, , name]) => ({ id, name, list: CLOTHS })) },
    {
      id: 'gear',
      name: 'Gear',
      rows: [
        { id: 'model', name: 'Harness', list: HARNESSES },
        ...GEAR.map(([id, name]) => ({ id, name, color: true, ...(id === 'libero' ? { colors: LIBERO_SIDES.slice(1) } : {}) }))
      ]
    },
    { id: 'saved', name: 'Designs', rows: [] } // (its rows: designRows)
  );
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
    logo: 'name',
    mylarMain: 'dacron',
    mylarSwoosh: 'dacron',
    mylarShade: 'dacron',
    mylarOuter: 'dacron',
    mylarBack: 'dacron',
    king: 'round',
    kingFinish: 'raw',
    telltale: 'none'
  };
  const BLACK = { down: 'aero', downFinish: 'black', bar: 'aero', barFinish: 'black', king: 'aero', kingFinish: 'black' };
  const STOCK = {
    falcon: {},
    sport: BLACK,
    gecko: { ...BLACK, under: 'technora' },
    malibu: { under: 'rim' },
    rx: BLACK,
    t3: { ...BLACK, under: 'w' },
    alpha: { bar: 'straight', wheels: 'big' }
  };
  const USED = { usedGecko: { under: 'dacron' }, usedT3: { under: 'w', tapes: '#141416', under1: '#b8202a', under3: '#f1ede2' } }; // the sail that a used glider of career mode comes with, where it is one of these designs
  // Without the part in career mode: [the row, what it is on then]
  const BARE = { speed: ['bar', 'straight'], down: ['down', 'round'], king: ['king', 'round'] };
  const TRIM = { slow: -1.5, stock: 0, fast: 2 }; // mph of the speed it flies hands off

  const allRows = PARTS.flatMap(p => p.rows),
    rowOf = id =>
      allRows.find(r => r.id === id) ||
      (DESIGN_ROWS[id] ? designRows().find(r => r.id === id) : id === 'set' ? { id, list: SETS } : COLOR_IDS.includes(id) ? { id, color: true } : undefined), // prettier-ignore
    itemOf = (id, value) => ((rowOf(id) || {}).list || []).find(i => i.id === value),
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
    const worn = wing && career().sailSet(wing); // (its old sail: nothing of the sail was picked)
    if (worn) Object.assign(setup, career().paintOf(wing) || USED[wing]);
    for (const [row, value] of Object.entries(current(saved(key, wing), key))) {
      if (!fits(row, value) || (worn && ofSail(row))) continue; // (from another build)
      const { needs } = itemOf(row, value) || {};
      if (!needs || has(needs)) setup[row] = value;
    }
    return setup;
  }

  function gearPicks() {
    try {
      return JSON.parse(store.get('gear')) || {};
    } catch (e) {
      return {};
    }
  }
  // The harness that is worn: '' the race pod, 'libero', 'tenax'. In career mode the Tenax must be bought first
  function model() {
    const picked = gearPicks().model || '',
      C = career();
    return picked === 'tenax' && C && C.on() && !C.look().kit.tenax ? '' : picked;
  }
  // Put a harness on (modes/career.js, when one is bought)
  function wearModel(id) {
    const { model: was, ...others } = gearPicks();
    store.set('gear', JSON.stringify(id ? { ...others, model: id } : others));
    wearGear();
  }
  const gear = () => {
    const picks = gearPicks();
    const worn_ = model(),
      libero = worn_ === 'libero',
      worn = GEAR.filter(([id]) => fits(id, picks[id]) && id !== 'libero').map(([id, , part]) => [part, picks[id]]);
    return {
      ...(worn_ === 'tenax' ? { harness: 'tenax', ...TENAX } : {}),
      ...Object.fromEntries(worn),
      ...(libero ? { harness: 'libero', pod: LIBERO_BLACK, stripe: fits('libero', picks.libero) ? picks.libero : LIBERO_SIDES[0][1] } : {})
    };
  };

  // Picks of an earlier build, as they are kept now: a whole sail of film is film on the main sail and the trailing edge
  function current(picks, key) {
    const { cloth, ...rest } = picks;
    return cloth === 'mylar' && key === 'rx' ? { mylarMain: 'mylar', mylarBack: 'mylar', ...rest } : rest;
  }

  /* ---------- Saved designs ----------
     A design: { name, key (the glider), picks (as a setup is kept) }. In career mode they are in the career's save, MOST of them; else under `designs`, as
     many as you like. Its rows in the workshop: load (first card: save this one), copy as text, delete. */
  const MOST = 3,
    EACH = 4, // cards of designs on a page
    DESIGN_ROWS = { load: 'Saved', copy: 'Copy as text', drop: 'Delete' };
  let page = 0,
    armed = ''; // the design that a second tap deletes
  function designs() {
    if (X.now.wing) return career().designs();
    try {
      return JSON.parse(store.get('designs')) || [];
    } catch (e) {
      return [];
    }
  }
  const keepDesigns = list => (X.now.wing ? career().setDesigns(list) : store.set('designs', JSON.stringify(list)));
  // The ones that show: of this glider, and in career mode all of them
  const shownDesigns = () => designs().map((d, at) => ({ ...d, at })).filter(d => X.now.wing || d.key === X.now.key); // prettier-ignore
  const same = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => a[k] === b[k]);
  const lookNow = () => current(saved(X.now.key, X.now.wing), X.now.key);
  // The setup that a design puts on, for its picture
  const preview = (id, key) => {
    const d = id[0] === 'd' && designs()[+id.slice(1)];
    return d ? { ...stock(d.key), ...d.picks, key: d.key, wing: null } : { ...X.now, key };
  };
  function designRows() {
    const list = shownDesigns(),
      pages = Math.max(1, Math.ceil(list.length / EACH));
    page %= pages;
    const cards = row =>
        list.slice(page * EACH, (page + 1) * EACH).map(d => ({
          ...o(
            `d${d.at}`,
            row === 'drop' && armed === `d${d.at}` ? 'Tap again' : d.name,
            d.key === X.now.key ? '' : `For the ${GLIDERS[d.key].name}`
          ),
          off: row === 'load' && d.key !== X.now.key
        })),
      more = pages > 1 ? [o('more', 'More', `Page ${page + 1} of ${pages}`)] : [],
      full = X.now.wing && designs().length >= MOST,
      first = { ...o('new', full ? `${MOST} of ${MOST} saved` : 'Save this one', full ? 'Delete one to make room' : ''), off: full };
    return Object.entries(DESIGN_ROWS)
      .filter(([id]) => id === 'load' || list.length)
      .map(([id, name]) => ({ id, name, act: true, list: [...(id === 'load' ? [first] : []), ...cards(id), ...more] }));
  }
  // A tap on a card of those rows
  function designPick(row, id) {
    const { key, wing } = X.now,
      list = designs(),
      d = id[0] === 'd' && list[+id.slice(1)],
      sure = armed === id;
    armed = '';
    X.said = '';
    if (id === 'more') page++;
    else if (id === 'new') {
      if (wing && list.length >= MOST) return false;
      let n = 1;
      while (list.some(other => other.name === `Design ${n}`)) n++;
      keepDesigns([...list, { name: `Design ${n}`, key, picks: lookNow() }]);
      X.said = `Saved as Design ${n}`;
      page = Math.floor((shownDesigns().length - 1) / EACH);
    } else if (!d) return false;
    else if (row === 'load') {
      if (d.key !== key) return false;
      const picks = Object.entries(d.picks).filter(([r, v]) => fits(r, v) && !lack(r, v));
      // (a sail that is sewn keeps what it has: only the rest of the design goes on)
      const kept = sewn() ? Object.entries(saved(key, wing)) : [],
        others = picks.filter(([r]) => !sewn() || !ofSail(r));
      save(key, wing, Object.fromEntries([...others, ...kept.filter(([r]) => ofSail(r))]));
      applyGlider(key);
      applyVG();
    } else if (row === 'copy') copy(d);
    else if (sure) keepDesigns(list.filter(other => other !== d));
    else armed = id;
    return true;
  }
  // As text, to keep or to send: on the clipboard, or in a box to copy it from
  function copy({ name, key, picks }) {
    const text = JSON.stringify({ name, key, picks }),
      box = () => window.prompt('Copy this design', text);
    X.said = `${name} copied`;
    if (navigator.clipboard) navigator.clipboard.writeText(text).catch(box);
    else box();
  }

  /* ---------- What is on a glider ---------- */
  const isGear = row => row === 'model' || GEAR.some(([id]) => id === row),
    ofSail = row => row === 'set' || SAIL.includes(row) || MYLAR.some(([id]) => id === row),
    sewn = () => !!X.now.wing && career().sailSet(X.now.wing),
    // A vario is yours, so it goes on the school's glider too. All else of that one, and of the Alpha, stays as it is
    fixed = (row, key, wing) => key === 'alpha' || (wing === 'school' && !['vario', 'varioAt'].includes(row)) || (ofSail(row) && sewn()); // prettier-ignore
  // For the picture of a set: its picks, and a setup with its own sail
  const setPicks = (id, key) => SETS.find(s => s.id === id && (!s.only || s.only === key)).picks,
    bare = setup => ({
      ...Object.fromEntries(Object.entries(setup).filter(([row]) => !SAIL.includes(row))),
      under: stock(setup.key).under,
      top: ''
    });
  const X = {
    PARTS,
    COLORS,
    SAIL,
    now: null,
    said: '',
    preview,
    of,
    randomSail,
    forSale,
    rows,
    value,
    lack,
    sewn,
    change,
    wear,
    as,
    colors,
    frame,
    gear,
    model,
    wearModel,
    tuned,
    rowOf,
    setPicks,
    bare
  };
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
    if (part === 'saved') return key === 'alpha' || X.now.wing === 'school' ? [] : designRows();
    if (part === 'gear') {
      const stock = SCHEMES[schemeKey]; // (without a harness of your own you fly in the school's apron)
      const own = !career().on() || career().look().kit.pod,
        libero = model() === 'libero',
        shown = id => id === 'helmet' || (own && (id === 'model' || (id === 'libero') === libero));
      return PARTS.find(p => p.id === 'gear')
        .rows.filter(r => shown(r.id))
        .map(r => {
          if (!r.color) return r;
          const part = GEAR.find(([id]) => id === r.id)[2],
            own = r.id === 'libero' ? LIBERO_SIDES[0][1] : model() === 'tenax' && TENAX[part];
          return { ...r, stock: own || stock[part] };
        });
    }
    if (part === 'mylar') return key === 'rx' ? mylarRows(key) : [];
    if (part === 'under' && !SW.wing.of(key)) return [];
    if (part === 'king' && GLIDERS[key].topless) return [];
    const mounted = SW.vario.kind !== 'off',
      bought = part === 'top' && X.now.wing && SW.sails.ofWing(X.now.wing), // (a used glider comes with a painting of its own)
      own = MAKERS.includes(key),
      fitting = (list, on) => list.filter(o => (own ? o.only === key : !o.only || o.only === key) || o.id === on),
      list = PARTS.find(p => p.id === part)
        .rows.filter(r => (r.id !== 'varioAt' || mounted) && (!r.only || r.only === key) && !(own && r.id === 'top')) // (its top goes with its undersail)
        .map(r => {
          if (r.id !== 'top' && r.id !== 'under') return r;
          const own = fitting(r.list, value(r.id)); // (a design that you have keeps its card)
          return { ...r, list: r.id === 'top' && bought ? [o('', bought.name || 'As it came', 'The sail it came with'), ...own] : own };
        });
    if (part === 'main') {
      const sets = fitting(SETS);
      return sets.length > 1 && !sewn() ? [...list, { id: 'set', name: 'Colors', list: sets }] : list;
    }
    if (part === 'under') return [...list, ...colorRows(part, key)];
    if (part !== 'top') return list;
    return [...list, ...colorRows(part, key)];
  }
  // A row for every panel of the top that can be film: those of the maker's design, else the main sail and the trailing edge
  function mylarRows(key) {
    const layout = layoutOf('top', X.now, key),
      has = panel =>
        layout ? layout.rows.some(([id, , stock]) => id === panel && (X.now[id] || stock)) : ['main', 'back'].includes(panel),
      { rows: all } = PARTS.find(p => p.id === 'mylar');
    return all.filter((r, i) => has(MYLAR[i][1])).map(r => (layout && r.id === 'mylarMain' ? { ...r, name: 'Inner section' } : r));
  }
  // Where the top is film, as white on black: a painting for render/sails.js mylar, or null
  function mylarOf(setup) {
    const on = MYLAR.filter(([id]) => setup[id] === 'mylar').map(([, panel]) => panel);
    if (setup.key !== 'rx' || !on.length) return null;
    const layout = layoutOf('top', setup),
      white = panel => (on.includes(panel) ? '#fff' : '#000');
    return (g, w, h) => {
      if (layout) {
        const tones = layout.rows.map(([id, , stock]) => [id, setup[id] || stock ? white(id) : '']);
        return layout.paint(g, w, h, Object.fromEntries(tones));
      }
      // no panels of a maker: the trailing edge behind the main sail, between the front edge and the back
      for (const [panel, from, to] of [
        ['', 0, 0.23],
        ['main', 0.23, 0.72],
        ['back', 0.72, 1]
      ]) {
        g.fillStyle = white(panel);
        g.fillRect(0, h * from, w, h * (to - from));
      }
    };
  }
  // The design of a maker on the top or the undersail (render/sail-layouts.js), if it has one
  function layoutOf(part, setup, key = setup.key) {
    if (MAKERS.includes(key)) {
      // one design for the whole sail: its undersail's, with a top of its own
      const whole = SW.sailLayouts[key + setup.under[0].toUpperCase() + setup.under.slice(1)];
      return whole ? (part === 'top' ? { ...whole, paint: whole.top } : whole) : null;
    }
    const design = setup[part],
      name = design === 'monarch' ? (part === 'under' ? 'monarchSport' : key === 'falcon' && 'monarchFalcon') : design;
    return SW.sailLayouts[name] || null;
  }
  // The rows of color under the design: one for every panel of it
  function colorRows(part, key) {
    const layout = layoutOf(part, X.now, key),
      row = ([id, name, stock, colors]) => ({ id, name, stock, colors, color: true }); // colors: its maker's own, else COLORS
    if (layout) return layout.rows.filter(([, , , , tab]) => !tab || tab === part).map(row);
    if (part === 'under') return [row(['under1', 'Front']), row(['under2', 'Stripe']), row(['under3', 'Back'])];
    const tips = key === 'sport' && value('top') === 'panels' ? [row(['tip', 'Raked tips'])] : [];
    return [row(['edge', 'Leading edge']), row(['main', 'Main sail']), row(['back', 'Trailing edge']), ...tips];
  }
  // The set of colors that is on, or ''
  function setOn() {
    const { key, wing } = X.now,
      picks = saved(key, wing),
      on = SAIL.filter(id => picks[id]),
      same = s => Object.keys(s.picks).length === on.length && on.every(id => s.picks[id] === picks[id]),
      found = SETS.find(s => (!s.only || s.only === key) && same(s));
    return found ? found.id : '';
  }
  // The vario is yours and goes from glider to glider: which one, and where it hangs, is kept by render/vario.js
  function value(row) {
    if (row === 'load') {
      const picks = lookNow(),
        d = shownDesigns().find(d => d.key === X.now.key && same(d.picks, picks));
      return d ? `d${d.at}` : '';
    }
    if (DESIGN_ROWS[row]) return '';
    if (row === 'vario') return SW.vario.kind;
    if (row === 'varioAt') return SW.vario.side;
    if (row === 'set') return setOn();
    if (row === 'model') return model();
    if (isGear(row)) return gearPicks()[row] || '';
    return row === 'top' ? paintingOf(X.now) || (X.now.wing && SW.sails.ofWing(X.now.wing) ? '' : 'panels') : X.now[row];
  }
  function lack(row, id) {
    const { needs } = itemOf(row, id) || {};
    return needs && X.now.wing && !career().hasPart(X.now.wing, needs) ? needs : null;
  }
  function change(row, id) {
    const { key, wing } = X.now;
    if (row === 'set') return putOn(SETS.find(s => s.id === id && (!s.only || s.only === key)));
    if (isGear(row)) {
      if (id !== '' && (!fits(row, id) || lack(row, id))) return false;
      if (row === 'model') wearModel(id);
      else {
        const { [row]: was, ...others } = gearPicks();
        store.set('gear', JSON.stringify(id ? { ...others, [row]: id } : others));
        wearGear();
      }
      if (row === 'model') {
        applyGlider(key); // (the Tenax flies better)
        applyVG();
      }
      return true;
    }
    if (DESIGN_ROWS[row]) return wing !== 'school' && key !== 'alpha' && designPick(row, id);
    if ((id !== '' && !fits(row, id)) || lack(row, id) || fixed(row, key, wing)) return false;
    if (row === 'vario' || row === 'varioAt') SW.vario.pick(row === 'vario' ? 'kind' : 'side', id);
    else {
      const picks = { ...current(saved(key, wing), key), [row]: id };
      if (id === '' || id === stock(key)[row]) delete picks[row]; // (as it comes: nothing to keep)
      save(key, wing, picks);
      applyGlider(key);
      applyVG(); // (applyGlider leaves the numbers without VG)
    }
    return true;
  }
  // A whole look at once: what was picked for the sail goes, and the set's picks come
  function putOn(set) {
    const { key, wing } = X.now;
    if (!set || fixed('set', key, wing)) return false;
    const others = Object.entries(saved(key, wing)).filter(([row]) => !SAIL.includes(row));
    save(key, wing, { ...Object.fromEntries(others), ...set.picks });
    applyGlider(key);
    applyVG();
    return true;
  }
  /* A sail nobody picked, for a used glider for sale (modes/career.js): one of the designs its kind can wear and a color for every panel of it, drawn
     with rand (0..1). Returns picks, as a setup keeps them. */
  function randomSail(key, rand) {
    const one = list => list[Math.floor(rand() * list.length)],
      own = MAKERS.includes(key),
      designs = part =>
        PARTS.find(p => p.id === part)
          .rows.find(r => r.id === part)
          .list.filter(i => (own ? i.only === key : !i.only || i.only === key)),
      picks = { under: SW.wing.of(key) ? one(designs('under')).id : stock(key).under };
    if (!own) picks.top = one(designs('top').filter(i => i.id !== 'tiedye' || rand() < 0.3)).id;
    as({ key, wing: null, ...stock(key), ...picks }, () => {
      for (const part of SW.wing.of(key) ? ['top', 'under'] : ['top'])
        for (const row of colorRows(part, key)) picks[row.id] = one(row.colors || COLORS)[1];
    });
    return picks;
  }
  // The setup of a glider that is for sale, not yours: its sail, and the parts that it has
  function forSale(key, picks, parts) {
    const setup = { key, wing: null, ...stock(key), ...picks };
    for (const [part, [row, bare]] of Object.entries(BARE)) if (!parts[part]) setup[row] = bare;
    return setup;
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
     picked: { le, body, te, tip, ... }, the colors under it all, and what a career glider's own design makes of them (render/sails.js). Without a design or a
     color of its own a sail keeps all of that. */
  const paintingOf = setup => setup.top || (['edge', 'main', 'back', 'tip'].some(k => setup[k]) ? 'panels' : ''); // ('': as it comes)
  // A maker's design with your colors over its own: { colors, paint(g, w, h) }
  function laidOut(layout, setup, part) {
    const colors = Object.fromEntries(layout.rows.map(([id, , stock]) => [id, setup[id] || stock]));
    return { colors, paint: (g, w, h) => layout.paint(g, w, h, colors, setup, part) };
  }
  function colors(setup, picked) {
    const c = { ...picked },
      own = { le: setup.edge, body: setup.main, te: setup.back, tip: setup.tip || setup.edge };
    if (setup.model === 'tenax' && c.harness !== 'tenax') Object.assign(c, { harness: 'tenax' }, TENAX, gear()); // (only tried on, in the workshop)
    if (setup.model === 'tenax') c.harness = 'tenax';
    for (const [k, v] of Object.entries(own)) if (v) c[k] = v;
    const top = paintingOf(setup),
      above = layoutOf('top', setup),
      below = layoutOf('under', setup);
    if (above) {
      const { colors: all, paint } = laidOut(above, setup, 'top'),
        of_ = above.tones ? above.tones(all) : all; // (a design without such rows says what they are)
      c.le = c.tip = of_.edge;
      c.body = of_.main;
      c.te = of_.back || of_.main;
      c.paint = paint;
      c.battens = !!above.top; // (it draws its own: render/glider-model.js drawTop)
    } else if (top) c.paint = SW.sailPaint.TOPS[top] ? (g, w, h) => SW.sailPaint.TOPS[top](g, w, h, c) : undefined;
    const under = { front: setup.under1, stripe: setup.under2, back: setup.under3 },
      design = SW.sailPaint.UNDERS[setup.under];
    c.mylar = mylarOf(setup);
    c.film = !!c.mylar; // (see-through: render/sails.js film)
    c.under = below ? { full: true, paint: laidOut(below, setup, 'under').paint } : design ? { ...under, paint: design } : under;
    return c;
  }
  X.now = of('falcon');
  return X;
})();
