/* The workshop (src/workshop/) and what can be changed on a glider (src/config/glider-setup.js): the rules for each glider, what is saved and what flies
   differently; every page and every card of the rack on all three gliders; keys and controller; the ways in and what waits meanwhile; and career mode, where
   a part has to be bought before you can keep it.
   Run: node tests/workshop.cjs            every part, each in its own process
        node tests/workshop.cjs rack
   Uses: page.cjs, three (npm install). What it can't show: how it looks (tests/playtest/workshop.cjs takes the pictures). */
'use strict';
const { spawn } = require('child_process');
let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
const open = (saved = {}, more = {}) =>
  require('./page.cjs').open({
    saved: { flights: 3, world: 'lookout', mode: 'free', glider: 'falcon', dayWeather: 'steady', windLevel: 1, ...saved },
    ...more
  });

const hands = P => ({
  shown: `SW.workshop.stage && SW.workshop.stage.shown && !!document.querySelector('#workshop .rack')`,
  async in() {
    check('...and the garage opens', await P.wait(10, this.shown));
  },
  async act(...all) {
    for (const what of all) {
      P.run(`SW.workshop.rack.act('${what}')`);
      await P.wait(what.startsWith('glider') || what.startsWith('step') || what.startsWith('pick:0') ? 1.5 : 0.1); // (the hoist brings another glider)
    }
  },
  async key(code) {
    P.run(
      `window.dispatchEvent({ type: 'keydown', code: '${code}', key: '', preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} })`
    );
    await P.wait(1.5);
  },
  name: () => P.run(`document.querySelector('#workshop h1').textContent`),
  part: () => P.run(`document.querySelector('#workshop .rack').getAttribute('aria-label')`),
  on: () => P.run(`(document.querySelector('#workshop .card[aria-pressed="true"]') || { textContent: '' }).textContent`),
  parts: () => P.run(`[...document.querySelectorAll('#workshop .chip')].map(b => b.textContent).join()`),
  setup: () => P.run('SW.gliderSetup.now')
});

const PARTS = {
  // What can be on which glider, and what it changes
  async rules() {
    const P = open(),
      now = () => P.run('SW.gliderSetup.now'),
      change = (row, id) => P.run(`SW.gliderSetup.change('${row}', '${id}')`),
      fly = key => P.run(`applyGlider('${key}')`),
      trim = () => P.run('GL.vTrim / MPHs');
    fly('falcon');
    check('the Falcon has no undersail to change', P.run(`SW.gliderSetup.rows('under').length`) === 0);
    check('...round raw tubes and a kingpost', now().down === 'round' && now().downFinish === 'raw' && P.run(`SW.gliderSetup.rows('king').length`) > 0); // prettier-ignore
    fly('rx');
    check(
      'the RX has an undersail and no kingpost',
      P.run(`SW.gliderSetup.rows('under').length > 0 && !SW.gliderSetup.rows('king').length`)
    );
    check(
      '...streamlined black tubes and an aero bar',
      now().down === 'aero' && now().barFinish === 'black' && now().bar === 'aero',
      now()
    );
    fly('sport');
    P.run('resetVG()');
    const before = trim();
    check('a part that does not exist is refused', change('bar', 'gold') === false && now().bar === 'aero');
    check('a part is changed and kept', change('bar', 'straight') && now().bar === 'straight' && /straight/.test(P.store.get('groundhorny.setups'))); // prettier-ignore
    check('...on that glider alone', (fly('rx'), now().bar) === 'aero' && (fly('sport'), now().bar) === 'straight');
    change('bar', 'aero');
    check('as it came: nothing is kept', !/bar/.test(P.store.get('groundhorny.setups')), P.store.get('groundhorny.setups'));
    P.run('resetVG()');
    change('trim', 'fast');
    check('fast trim: 2 mph faster hands off, with VG too', Math.abs(trim() - before - 2) < 0.01, [before, trim()]);
    P.run('setVG(1)');
    await P.wait(0.1);
    change('trim', 'slow');
    P.run('resetVG()');
    check('slow trim: 1.5 mph slower', Math.abs(trim() - before + 1.5) < 0.01, [before, trim()]);
    const numbers = () => P.run(`JSON.stringify(Object.entries(GL).filter(([k, v]) => typeof v === 'number' && k !== 'vTrim' && k !== 'vSlow'))`), // prettier-ignore
      flies = numbers();
    for (const [row, id] of Object.entries({
      bar: 'straight',
      down: 'round',
      wheels: 'big',
      wires: 'heavy',
      king: 'round',
      top: 'tiedye',
      edge: '#b8202a'
    }))
      // prettier-ignore
      change(row, id);
    check('nothing else changes how it flies', numbers() === flies);
    const sail = () =>
      P.run(`(() => { const c = SW.gliderSetup.colors(SW.gliderSetup.now, {}); return [typeof c.paint, !!c.under.full]; })()`);
    fly('sport');
    check('a set of colors puts the whole look on', change('set', 'whoosh') && now().under === 'whoosh' && P.run(`SW.gliderSetup.value('set')`) === 'whoosh' && sail()[1], now()); // prettier-ignore
    check('...with a row for every panel', P.run(`SW.gliderSetup.rows('under').filter(r => r.color).length`) === 5);
    change('under3', '#b8202a');
    check('...and one of your own makes it no set', P.run(`SW.gliderSetup.value('set')`) === '', now());
    check('As it comes takes it all off', change('set', 'own') && now().under === 'panels' && !now().edge && !now().under3, now());
    fly('rx');
    change('set', 'moyes');
    check('the Litespeed has its layout on top and below, eight colors', sail().join() === 'function,true' && P.run(`SW.gliderSetup.rows('top').filter(r => r.color).length`) === 8, sail()); // prettier-ignore
    change('set', 'own');
    const mylar = () => P.run(`SW.gliderSetup.rows('mylar').map(r => r.name).join()`),
      film = () => P.run('!!SW.gliderSetup.colors(SW.gliderSetup.now, {}).mylar');
    fly('sport');
    check('no Mylar on the Sport 3', mylar() === '' && change('mylarMain', 'mylar') && !film());
    fly('rx');
    check('the Litespeed: main sail and trailing edge', mylar() === 'Main sail,Trailing edge' && !film(), mylar());
    change('mylarBack', 'mylar');
    check('...one panel at a time', film() && now().mylarMain === 'dacron');
    change('mylarBack', 'dacron');
    change('set', 'moyes');
    check('...a row for every panel of the Moyes top', mylar() === 'Inner section,Swoosh,Outer section,Trailing edge', mylar());
    change('set', 'own');
    P.run(`store.set('setups', '{"rx":{"cloth":"mylar"},"sport":{"cloth":"mylar"}}')`);
    fly('rx');
    check('a sail of Mylar from before: main sail and trailing edge', now().mylarMain === 'mylar' && now().mylarBack === 'mylar');
    change('mylarMain', 'dacron');
    change('mylarBack', 'dacron');
    check('...which can be taken off', !film(), now());
    fly('sport');
    check('...and the Sport 3 has none', !film());
    fly('falcon');
    change('set', 'monarch');
    check("the Falcon's monarch: seven colors", P.run(`SW.gliderSetup.rows('top').filter(r => r.color).length`) === 7 && sail()[0] === 'function'); // prettier-ignore
    change('set', 'own');
    fly('alpha');
    check("the hills' Alpha stays as it is", change('bar', 'aero') === false && now().bar === 'straight' && now().wheels === 'big');
    P.run(`store.set('setups', '{"falcon":{"bar":"nonsense","edge":"red","nothing":1}}')`);
    fly('falcon');
    // What you wear goes from glider to glider, over the colors picked in the menu of earlier builds
    const worn = () => P.run('[ownScheme.pod, ownScheme.stripe, ownScheme.helmet, helmetMat.color.getHexString()].join()');
    P.run("applyScheme('ember')");
    const before_ = worn();
    check('a harness and a helmet of your own colors', change('helmet', '#9bc53d') && change('harness', '#6a3aa0') && worn() !== before_ && P.run("ownScheme.helmet === '#9bc53d' && ownScheme.pod === '#6a3aa0' && ownScheme.stripe === SCHEMES.ember.stripe"), worn()); // prettier-ignore
    check('...on every glider', (fly('falcon'), P.run("ownScheme.helmet")) === '#9bc53d' && P.run("SW.gliderSetup.value('helmet')") === '#9bc53d', worn()); // prettier-ignore
    check('...and stock again', change('helmet', '') && change('harness', '') && worn() === before_, worn());
    const bands = () => P.run("FIGURE.getObjectByName('sideStripe').visible + ' ' + FIGURE.getObjectByName('raceStripe').visible");
    check('the Libero: black, a red side stripe of its own', change('model', 'libero') && P.run("ownScheme.pod === '#17181a' && ownScheme.stripe === '#c8202c'") && bands() === 'true false', worn()); // prettier-ignore
    check('...in a color of its maker', change('libero', '#14a9b5') && P.run("ownScheme.stripe === '#14a9b5'"), worn());
    check('...with its own rows on the page', P.run("SW.gliderSetup.rows('gear').map(r => r.id).join()") === 'model,libero,helmet');
    check('...and the race pod again as it was', change('model', '') && change('libero', '') && worn() === before_ && bands() === 'false true', worn() + ' ' + bands()); // prettier-ignore
    check('the Tenax 4: black with a red top and a long tail', change('model', 'tenax') && P.run("ownScheme.harness === 'tenax' && ownScheme.pod === '#17181a' && ownScheme.stripe === '#c8202c' && FIGURE.getObjectByName('longTail').visible && FIGURE.getObjectByName('topDeck').visible") && bands() === 'false false', worn()); // prettier-ignore
    check(
      '...off with the race pod',
      change('model', '') && !P.run("FIGURE.getObjectByName('longTail').visible") && worn() === before_,
      worn()
    );
    check('a color that is none is refused', change('helmet', 'red') === false && worn() === before_);
    check('a broken save is ignored', now().bar === 'speed' && !now().edge, now());
    check('no errors', !P.errors.length, P.errors);
  },

  // Saved designs: saving, loading, copying, deleting, and three at most in career mode
  async designs() {
    const P = open(),
      change = (row, id) => P.run(`SW.gliderSetup.change('${row}', '${id}')`),
      cards = () => P.run(`SW.gliderSetup.rows('saved')[0].list.map(c => c.id).join()`),
      now = () => P.run('SW.gliderSetup.now');
    P.run(`applyGlider('falcon')`);
    change('wheels', 'big');
    change('load', 'new');
    change('wheels', 'slim');
    change('load', 'new');
    check('two designs are saved', cards() === 'new,d0,d1' && P.run(`SW.gliderSetup.value('load')`) === 'd1', cards());
    change('load', 'd0');
    check('one of them is put on', now().wheels === 'big');
    P.run(`globalThis.got = ''; window.prompt = (a, text) => (got = text)`);
    change('copy', 'd0');
    await P.wait(0.2);
    check('...and copied as text', /"key":"falcon".*"wheels":"big"/.test(P.run('got') || P.run('SW.gliderSetup.said')), P.run('got'));
    change('drop', 'd0');
    check('one tap does not delete', cards() === 'new,d0,d1');
    change('drop', 'd0');
    check('two do', cards() === 'new,d0', cards());
    for (let i = 0; i < 6; i++) change('load', 'new');
    check('as many as you like, on pages', cards().endsWith('more'), cards());
    P.run(`applyGlider('rx')`);
    check('each glider has its own', cards() === 'new', cards());
    check('no errors', !P.errors.length, P.errors);
  },

  // Every page and card, on a computer and on a phone
  async rack(phone = false) {
    const P = open({}, { phone }),
      A = hands(P);
    const files = () => P.run(`[...document.querySelectorAll('script')].filter(s => /workshop|craft/.test(s.src || '')).length`);
    check('nothing of the garage is downloaded before you open it', files() === 0 && P.run('!SW.workshop.rack'));
    check('WORKSHOP is on the home page', P.shows('#btnWorkshop'));
    await P.click('#btnWorkshop');
    await A.in();
    const shown = () => P.run(`[...document.querySelectorAll('#workshop .card')].map(b => b.dataset.a.split(':')[2]).join()`);
    const chip = () => P.run(`document.querySelector('#workshop .maker[aria-pressed="true"]').textContent`);
    await A.act('part:0');
    check("the gliders of your glider's maker", chip() === 'Wills Wing' && shown() === 'falcon,sport,t3', [chip(), shown()]);
    await A.act('maker:Moyes');
    check("Moyes: Moyes' gliders, and you keep yours", chip() === 'Moyes' && shown() === 'malibu,gecko,rx' && P.run('GL.key') === 'falcon', [chip(), shown(), P.run('GL.key')]); // prettier-ignore
    await A.act('step:1');
    check('right: the first of them', P.run('GL.key') === 'malibu' && chip() === 'Moyes', [P.run('GL.key'), chip()]);
    await A.act('step:-1');
    check('left: back to the one before, and its maker', P.run('GL.key') === 't3' && chip() === 'Wills Wing', [P.run('GL.key'), chip()]); // prettier-ignore
    await A.act('pick:0:falcon');
    const PAGES = {
      falcon: 'Whole glider,Down tubes,Control bar,Topsail,Kingpost,Gear,Designs',
      sport: 'Whole glider,Down tubes,Control bar,Undersail,Topsail,Kingpost,Gear,Designs',
      rx: 'Whole glider,Down tubes,Control bar,Undersail,Topsail,Mylar,Gear,Designs'
    };
    for (const [key, pages] of Object.entries(PAGES)) {
      await A.act('part:0', `pick:0:${key}`);
      check(`${key} is on the stand, and you fly it`, P.run('GL.key') === key && /On$/.test(A.on()), [P.run('GL.key'), A.on()]);
      check('...its pages', A.parts() === pages, A.parts());
      const names = [],
        wrong = [];
      for (let p = 0; p < pages.split(',').length; p++) {
        await A.act(`part:${p}`);
        names.push(A.name());
        const list = P.run(`SW.gliderSetup.rows(SW.gliderSetup.PARTS.filter(p => SW.gliderSetup.rows(p.id).length)[${p}].id).length`);
        for (let r = 0; r < list; r++) {
          await A.act(`row:${r}`);
          if (!p && !r) continue; // (the gliders: above)
          if (A.part() === 'Designs') continue; // (their cards do things: in designs)
          const cards = P.run(`[...document.querySelectorAll('#workshop .card')].map(b => b.dataset.a)`);
          for (const card of cards) {
            await A.act(card);
            const it = P.run(`(document.querySelector('#workshop .card[aria-pressed="true"]') || { dataset: {} }).dataset.a`);
            if (it !== card) wrong.push([card, it]);
          }
          if (cards.length < 2) wrong.push([A.part(), r, 'no cards']);
        }
      }
      check('...its name on every page', new Set(names).size === 1 && names[0] === P.run('GL.name'), names);
      check('...every card can be picked', !wrong.length, wrong);
    }
    check('no errors', !P.errors.length, P.errors);
    check('nothing had to be downloaded for the parts twice', files() === new Set(P.run(`[...document.querySelectorAll('script')].map(s => s.src).filter(s => /workshop|craft/.test(s || ''))`)).size); // prettier-ignore
  },
  phone: () => PARTS.rack(true),

  // Keys, the controller, and leaving
  async keys() {
    const P = open({ glider: 'sport' }),
      A = hands(P);
    P.run(`applyGlider('sport')`);
    await P.click('#btnWorkshop');
    await A.in();
    const frames = () => P.run('elapsed');
    await A.key('KeyE');
    check('E: the next part', A.part() === 'Down tubes', A.part());
    await A.key('ArrowRight');
    check('right: the next card', A.setup().down === 'round', A.setup().down);
    await A.key('KeyS');
    await A.key('KeyD');
    check('S and D: the next line, the next card', A.setup().downFinish === 'raw', A.setup());
    await A.key('KeyQ');
    await A.key('KeyQ');
    check('Q past the first part: the last one', A.part() === 'Designs', A.part());
    await A.key('KeyQ');
    await A.key('KeyQ');
    await A.key('KeyG');
    check('G: the next glider of the same maker, and a page that it has', P.run('GL.key') === 't3' && A.part() === 'Whole glider', [P.run('GL.key'), A.part()]); // prettier-ignore
    await A.key('KeyG');
    check("G again: on to the other maker's", P.run('GL.key') === 'malibu' && A.part() === 'Whole glider', [P.run('GL.key'), A.part()]); // prettier-ignore
    await A.key('KeyG');
    const pad = async (i, right = [0, 0]) => {
      P.run(`(() => { const p = []; if (${i} >= 0) p[${i}] = true; SW.workshop.pad(p, [0, 0], ${JSON.stringify(right)}); })()`);
      await P.wait(1.5);
    };
    await pad(5);
    check('RB: the next part', A.part() === 'Down tubes', A.part());
    await pad(15);
    check('D-pad right: the next card', A.setup().down === 'round', A.setup().down);
    await pad(-1, [1, 0.5]);
    await pad(3);
    check('Y: the next glider', P.run('GL.key') === 'rx', P.run('GL.key'));
    await pad(-1);
    await pad(3);
    check('Y again: round to the first one', P.run('GL.key') === 'falcon', P.run('GL.key'));
    const was = frames();
    await P.wait(1);
    check('the game waits meanwhile', frames() === was && P.run('state') === 'menu');
    await pad(1);
    check('B: back to the whole glider', A.part() === 'Whole glider' && P.run('SW.workshop.isOpen'));
    const cards = () => P.run(`document.querySelectorAll('#workshop .card').length`);
    await A.key('KeyE');
    await A.key('KeyC');
    check('C: the cards fold away, the name stays', !cards() && !!A.name(), cards());
    await pad(8);
    check('View: they come back, on the same part', cards() > 0 && A.part() === 'Down tubes', A.part());
    await pad(8);
    await A.key('Escape');
    check('Esc with the cards away: they come back first', cards() > 0 && P.run('SW.workshop.isOpen'));
    await pad(8);
    await A.act('part:0');
    check('a part picked with the cards away brings them', cards() > 0);
    await A.key('Escape');
    check('Esc: out', !P.run('SW.workshop.isOpen') && P.run(`document.querySelector('#workshop').hidden`) && P.run('state') === 'menu');
    check('...the glider of the garage is the one you fly', P.run('GL.key') === 'falcon' && P.store.get('groundhorny.glider') === 'falcon', P.store.get('groundhorny.glider')); // prettier-ignore
    await P.click('#btnWorkshop');
    await A.in();
    P.run(`document.querySelector('#workshop .done').click()`);
    check('it opens again, and DONE leaves', !P.run('SW.workshop.isOpen'));
    check('no errors', !P.errors.length, P.errors);
  },

  // A download that fails, and leaving while it loads
  async offline() {
    const P = open(),
      A = hands(P);
    await P.click('#btnWorkshop');
    P.run('SW.workshop.close()');
    await P.wait(3);
    check('closed while it loads: it stays closed', !P.run('SW.workshop.isOpen') && P.run(`document.querySelector('#workshop').hidden`));
    P.net.mode = 'offline';
    await P.click('#btnWorkshop');
    check('without the light it opens all the same', await P.wait(10, A.shown));
    P.run('SW.workshop.close()');
    check('no errors', !P.errors.length, P.errors);
  },
  async no3D() {
    const P = open({}, { webgl: false });
    await P.click('#btnWorkshop');
    await P.wait(3);
    const words = P.run(`document.querySelector('#workshop').textContent`);
    check('without 3D it says so', /can't show it in 3D/.test(words) && /WebGL/.test(words), words);
    P.run(`document.querySelector('#workshop button').click()`);
    check('...and Back leaves', !P.run('SW.workshop.isOpen'));
  },

  // The shop at the set-up area
  async shop() {
    const P = open(),
      A = hands(P);
    for (const button of ['CUSTOM FLIGHT', 'Tennessee', 'Lookout', 'Daily flying', '#btnFly']) await P.click(button);
    await P.wait(60, "state === 'setup'");
    P.run('SW.careerUi.close()');
    // `ahead` m beside its door, looking at it
    P.run(`(() => { const s = E.world.setup.shop, a = setupWalk.at; a.x = s.x + s.half[0] + 8; a.z = Math.max(E.world.setup.walk.edge(a.x), s.z + 2);
      a.heading = Math.atan2(s.x - a.x, a.z - s.z); camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0; })()`);
    await P.wait(0.5);
    check('in front of the shop the button says WORKSHOP', /^WORKSHOP/.test(P.text('#boxAct')), P.text('#boxAct'));
    const hour = P.run('SW.day.hour'),
      at = P.run('setupWalk.at.x');
    P.run('gliderBoxes.tap(window.innerWidth / 2, window.innerHeight / 2)');
    check('a click on the shop opens it', P.run('SW.workshop.isOpen'));
    await A.in();
    await A.act('pick:0:rx', 'part:1', 'pick:0:round', 'part:3', 'pick:0:arrows', 'done');
    await P.wait(1);
    check('you are back where you stood', P.run('state') === 'setup' && Math.abs(P.run('setupWalk.at.x') - at) < 0.01);
    check('...at the same hour', Math.abs(P.run('SW.day.hour') - hour) < 0.05, [hour, P.run('SW.day.hour')]);
    check('...with that glider, set up like that', P.run('GL.key') === 'rx' && A.setup().down === 'round' && A.setup().under === 'arrows', A.setup()); // prettier-ignore
    P.run(`window.dispatchEvent({ type: 'keydown', code: 'KeyG', key: 'g', preventDefault() {}, stopPropagation() {} })`);
    check('G does the same as the click', P.run('SW.workshop.isOpen'));
    await A.in();
    await A.act('done');
    check('no errors', !P.errors.length, P.errors);
  },

  // Career mode: the school's glider, trying on, buying
  async career() {
    const P = open({ glider: 'sport' }),
      A = hands(P);
    await P.click('#btnCareer');
    P.run(`SW.careerUi.page('dev'); document.querySelector('[data-act="jump:six"]').click()`);
    for (let i = 0; i < 12 && P.run('SW.careerUi.open()'); i++) {
      P.run(`$('ccBtns').lastElementChild.click()`);
      await P.wait(1);
    }
    await P.wait(20, "state === 'setup'");
    // (every card waiting for you is read first: one left over would come up after the next card closes)
    P.run('SW.careerUi.close()');
    for (let i = 0; i < 12; i++) {
      await P.wait(1);
      if (!P.run('SW.careerUi.open()')) break;
      P.run(`$('ccBtns').lastElementChild.click()`);
    }
    P.run(`SW.career.flyWith('school'); SW.careerUi.refit(); SW.workshop.open()`); // (past the school you also have the free used Falcon)
    await A.in();
    const words = () => P.run(`document.querySelector('#workshop .rack').textContent`),
      money = () => P.run('SW.career.look().money');
    await A.act('part:1');
    check("the school's Falcon can't be changed", /belongs to the school/.test(words()), words());
    await A.act('done');
    P.run(
      // (a used Falcon, as it comes off the office wall: tests/sales.cjs)
      `SW.career.dev.add('money', 200 - SW.career.look().money); { const s = SW.career.progress(); s.wings.usedFalcon = { h: 60, broken: 0 }; s.money -= 100; store.set('career', JSON.stringify(s)); SW.career.flyWith('usedFalcon'); } SW.careerUi.refit()`
    );
    P.run('SW.workshop.open()');
    await A.in();
    check('your own glider goes by its own name', A.name() === 'Used Falcon', A.name());
    await A.act('part:2', 'pick:0:aero');
    check('a part of the shop can be tried on', /Aero speed bar/.test(A.on()) && /Buy for \$50/.test(words()), [A.on(), words()]);
    check('...and is not yours yet', A.setup().bar === 'straight' && money() === 100, [A.setup().bar, money()]);
    await A.act('done');
    check('...so it is gone when you leave', A.setup().bar === 'straight');
    P.run('SW.workshop.open()');
    await A.in();
    await A.act('part:2', 'pick:0:aero', 'buy');
    check(
      'BUY: it is yours, for $50',
      A.setup().bar === 'aero' && money() === 50 && P.run('SW.career.progress().wings.usedFalcon.speed') === 1,
      [A.setup().bar, money()]
    );
    await A.act('part:5', 'part:4', 'pick:0:aero', 'buy');
    check('a king post for $100 is too much now', money() === 50 && A.setup().king === 'round', [money(), A.setup().king]);
    // The sail a used glider came with stays until it has a new one
    await A.act('part:3');
    check(
      'a used sail can\u2019t be painted',
      /came with the glider/.test(words()) && !P.run(`document.querySelector('#workshop .card')`),
      words()
    );
    check('...by no way round it', !P.run(`SW.gliderSetup.change('top', 'tiedye') || SW.gliderSetup.change('edge', '#6a3aa0') || SW.gliderSetup.change('set', 'monarch')`)); // prettier-ignore
    check(
      '...while tubes and wires are yours to change',
      P.run(`SW.gliderSetup.change('wires', 'heavy') && SW.gliderSetup.change('downFinish', 'black')`)
    );
    check('...and a new sail too dear is not sold', /New sail \$250/.test(words()) && P.run(`document.querySelector('#workshop .buy').disabled`), words()); // prettier-ignore
    P.run(`SW.career.dev.add('money', 250)`);
    await A.act('sail');
    check('a new sail bought there opens it', money() === 50 && !P.run('SW.gliderSetup.sewn()'), [money(), words()]);
    await A.act('pick:0:tiedye', 'row:1', 'pick:1:#6a3aa0');
    check('paint is free', money() === 50 && A.setup().top === 'tiedye' && A.setup().edge === '#6a3aa0');
    await A.act('row:0');
    check('the sail it came with is a card too', P.run(`document.querySelector('#workshop .card b').textContent`) === 'Red front', words());
    await A.act('pick:0:', 'done');
    check('...and can be put on again', A.setup().top === '' && !P.run('SW.workshop.isOpen'));
    P.run(`for (let i = 0; i < 4; i++) SW.gliderSetup.change('load', 'new')`);
    check('three saved designs at most', P.run('SW.career.designs().length') === 3 && P.run(`SW.gliderSetup.rows('saved')[0].list[0].off`) === true, P.run('SW.career.designs()')); // prettier-ignore
    // A used glider of an earlier build that had its sail replaced there can be painted, and one that did not cannot
    check('an old save with a new sail is not sewn', P.run(`(() => { const s = SW.career.progress(); delete s.wings.usedFalcon.newSail; s.wings.usedFalcon.h = 12; store.set('career', JSON.stringify(s)); return !SW.career.sailSet('usedFalcon'); })()`)); // prettier-ignore
    check('...one with its used sail is', P.run(`(() => { const s = SW.career.progress(); s.wings.usedFalcon.h = 61; store.set('career', JSON.stringify(s)); return SW.career.sailSet('usedFalcon'); })()`)); // prettier-ignore
    // Loading a design onto it puts on all but the sail
    P.run(`SW.gliderSetup.change('wires', 'thin'); SW.gliderSetup.change('load', 'd0')`);
    check('a saved design leaves a sewn sail alone', A.setup().wires !== 'thin' && A.setup().top === '', A.setup());
    // On the school's Falcon the vario is still yours to set
    P.run(`SW.career.flyWith('school'); SW.careerUi.refit(); SW.workshop.open('bar')`);
    await A.in();
    check("on the school's glider the vario shows", /Vario/.test(words()) && !/belongs to the school/.test(words()), words());
    await A.act('pick:0:classic');
    check('...can be tried on', /Buy for \$50/.test(words()), words());
    await A.act('part:1');
    check('...and the rest is still the school\u2019s', /belongs to the school/.test(words()), words());
    await A.act('done');
    // A new glider goes straight to the workshop
    P.run(
      `SW.career.sell('usedFalcon'); SW.career.dev.add('money', 300); SW.careerUi.page('shop'); document.querySelector('[data-act="buy:falcon"]').click()`
    ); // (one of each kind)
    await A.in();

    check('a new glider opens the workshop on it', A.name() === 'Falcon' && !P.run('SW.careerUi.open()') && !P.run('SW.gliderSetup.sewn()'), [A.name()]); // prettier-ignore
    await A.act('done');
    P.run('SW.careerUi.leave()');
    P.run(`applyGlider('falcon')`);
    check('outside career mode your Falcon has kept nothing of it', A.setup().bar === 'speed' && !A.setup().edge, A.setup());
    check('no errors', !P.errors.length, P.errors);
  }
};

const only = process.argv[2];
if (only)
  PARTS[only]().then(
    () => (process.exitCode = failed ? 1 : 0),
    e => {
      console.error(e);
      process.exitCode = 1;
    }
  );
else
  for (const part of Object.keys(PARTS))
    spawn(process.execPath, [__filename, part], { stdio: ['ignore', 'pipe', 'inherit'] })
      .on('exit', code => (process.exitCode = process.exitCode || code))
      .stdout.on('data', text => process.stdout.write(String(text).replace(/^(ok   |FAIL )/gm, `$1${part}: `)));
