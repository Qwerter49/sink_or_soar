/* The page ONE CAREER, on career mode's overlay: link this device with another by a code, see that they are linked, pick between two careers after both
   devices flew apart, and put back a career that was replaced. The rules and the saves: src/services/career-link.js.
     show()         the page: LINK A DEVICE on the home page, under More
     enter()        the page to type a code: also a button on "Who are you?", for a device without a career
     before(then)   CAREER was pressed: first the newest save from the other devices (START_MS at the most), or the choice between two careers, then `then`
     heard(how)     from career-link.js: the server answered
     open()         is this page up?
   Uses: services/career-link.js, ui/career-ui.js (show, close, letters), app/shared.js. Used by: services/career-link.js, ui/career-ui.js. */
'use strict';
SW.careerLinkUi = (() => {
  const L = SW.careerLink,
    UI = SW.careerUi,
    TAG = 'ONE CAREER',
    START_MS = 3000,
    POLL_MS = 4000, // while a code is shown: did the other device come in?
    LETTERS = 8,
    WHAT = { phone: 'phone', pc: 'computer' };
  let polling = 0,
    page = ''; // which of the pages below is up
  const open = () => !$('careerCard').hidden && $('ccTag').textContent === TAG;
  function put(name, title, html, buttons, act) {
    clearInterval(polling);
    page = name;
    UI.show({ tag: TAG, title, html, buttons, act, goal: '' });
  }
  const p = (words, cls = 'fine') => `<p class="${cls}">${words}</p>`,
    act = (what, words) => `<button class="btn ghost ccDo" data-act="${what}">${words}</button>`,
    line = (name, sub, right = '') => `<div class="ccLine"><span><b>${name}</b><small>${sub}</small></span>${right}</div>`,
    CLOSE = ['BACK', UI.close, true];
  const said = a =>
    a ? `Day ${fmtN(a.day)}, ${fmtN(a.flights)} mountain flight${a.flights === 1 ? '' : 's'}, $${fmtN(a.money)}` : 'No career yet';
  const when = at => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const WHY = {
    replaced: 'Replaced by the shared career',
    other: 'From the other device',
    restored: 'Before you put back another',
    restarted: 'Before you restarted'
  };
  const sorry = () =>
    put('sorry', 'No connection', p('The server could not be reached. Your career is safe on this device. Try again in a while.', 'lede'), [
      ['BACK', show]
    ]);
  const full = () =>
    put('sorry', 'No room', p('This browser has no room left for the other career. Nothing was changed.', 'lede'), [['BACK', show]]);
  // Wait for the server, unless you have gone to another page meanwhile
  async function ask(words, promise, then) {
    put('wait', words, p('One moment.'), [CLOSE]);
    try {
      const got = await promise;
      if (page === 'wait' && open()) then(got);
      return got;
    } catch (e) {
      if (page === 'wait' && open()) sorry();
      return null;
    }
  }

  /* ---------- Linked or not ---------- */
  function show() {
    const s = L.status();
    if (s.clash) return choose(show);
    const old = L.backups(),
      kept = old.length
        ? '<h3>KEPT CAREERS</h3>' +
          old.map((b, i) => line(said(b.about), `${WHY[b.why] || ''}, ${when(b.at)}`, act(`back:${i}`, 'PUT BACK'))).join('')
        : '';
    const acts = { code: showCode, enter, back: i => putBack(+i), unlink };
    if (!s.linked)
      return put(
        'main',
        'Phone and computer',
        p('Fly the same career on your phone and your computer. One shows a code, the other types it.', 'lede') +
          `<div class="ccGrid">${act('code:1', 'SHOW A CODE')}${act('enter:1', 'TYPE A CODE')}</div>` +
          p(
            'If both have a career, the one further along is kept and the other is put aside, so you can go back to it. No account needed: your career and pilot name are saved online.'
          ) +
          kept,
        [CLOSE],
        acts
      );
    const state = s.old
      ? 'The other device has a newer version of the game. Reload this page to go on with its career.'
      : s.waiting
        ? 'No connection. What you fly is saved here and goes out later.'
        : `Saved online: ${when(s.at)}.`;
    put(
      'main',
      s.devices > 1 ? 'Linked' : 'Waiting for the other device',
      p(state, 'lede') +
        `<div class="ccGrid">${act('code:1', 'LINK ANOTHER')}${act('unlink:1', 'UNLINK THIS DEVICE')}</div>` +
        p('Your career is saved online after each flight. Restarting it restarts it on every linked device.') +
        kept,
      [CLOSE],
      acts
    );
  }
  function unlink() {
    put('unlink', 'Unlink this device?', p('Both devices keep the career as it is now. From then on each has its own.', 'lede'), [
      ['NO', show, true],
      ['UNLINK', () => ask('Unlinking', L.leave(), show)]
    ]);
  }
  function putBack(i) {
    const b = L.backups()[i];
    if (!b) return show();
    put(
      'back',
      'Put this one back?',
      p(said(b.about), 'lede') +
        p(`It replaces your career of now${L.linked() ? ' on every linked device' : ''}, which is kept here instead.`),
      [
        ['NO', show, true],
        ['PUT BACK', () => ask('Putting it back', L.restore(i), how => (how === 'full' ? full() : show()))]
      ]
    );
  }

  /* ---------- The code ---------- */
  function showCode() {
    ask('Getting a code', L.code(), ({ code, until }) => {
      const before = L.status().devices;
      put(
        'code',
        `${code.slice(0, 4)} ${code.slice(4)}`,
        p('On the other device: press CAREER or LINK A DEVICE, then TYPE A CODE.', 'lede') +
          p(
            `It works once, until ${new Date(until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}. Anybody who types it gets your career, so show it to nobody else.`
          ),
        [['DONE', show]]
      );
      polling = setInterval(() => {
        if (page !== 'code' || !open() || Date.now() > until) return clearInterval(polling);
        L.sync().then(() => page === 'code' && open() && L.status().devices > before && show());
      }, POLL_MS);
    });
  }
  function enter(note = '') {
    const go = () => {
      const words = $('linkCode')
        .value.toUpperCase()
        .replace(/[^A-Z]/g, '');
      if (words.length !== LETTERS) return ($('linkNote').textContent = `The code has ${LETTERS} letters.`);
      $('linkCode').blur();
      ask('Looking', L.join(words), offer =>
        offer ? confirm(offer) : enter('No such code. It works once, for 15 minutes: show a new one if you need to.')
      );
    };
    const typing = v => ($('linkCode').value = v.toUpperCase().slice(0, LETTERS + 1));
    put(
      'enter',
      'Type the code',
      `<div class="ccName"><input id="linkCode" class="field" maxlength="${LETTERS + 1}" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done" placeholder="ABCD EFGH" aria-label="Code from the other device"></div>` +
        UI.letters() +
        p('On the other device: main menu, More, LINK A DEVICE, then SHOW A CODE.', 'fine ccAsk') +
        '<p class="fine" id="linkNote"></p>',
      [
        ['BACK', show, true],
        ['LINK', go]
      ],
      { key: k => typing(k === 'del' ? $('linkCode').value.slice(0, -1) : k === 'space' ? $('linkCode').value : $('linkCode').value + k) }
    );
    $('linkNote').textContent = typeof note === 'string' && note.length > 1 ? note : '';
    $('careerCard').classList.add('naming');
    const input = $('linkCode');
    // (its keys are letters, not the game's)
    input.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.repeat) {
        e.preventDefault();
        go();
      }
    });
    if (!pad.on && matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
  }
  // The other device's career has come: say which one stays before anything is changed
  function confirm(offer) {
    const no = () => {
      L.refuse(offer);
      show();
    };
    if (offer.old) {
      L.refuse(offer);
      return put(
        'sorry',
        'Reload first',
        p('The other device has a newer version of the game. Reload this page, then link again.', 'lede'),
        [['BACK', show]]
      );
    }
    const here = WHAT[L.kind()],
      there = WHAT[offer.kind],
      stays = offer.keep === 'mine';
    put(
      'confirm',
      'Link these two?',
      line(`This ${here}`, said(offer.mine), stays ? '<em>STAYS</em>' : '') +
        line(here === there ? `The other ${there}` : `The ${there}`, said(offer.theirs), stays ? '' : '<em>STAYS</em>') +
        (offer.mine && offer.theirs ? p('The other career is put aside on its own device, and you can put it back from there.') : ''),
      [
        ['CANCEL', no, true],
        ['LINK', () => ask('Linking', L.accept(offer), how => (how === 'full' ? full() : show()))]
      ]
    );
  }

  /* ---------- Two careers ---------- */
  // Both devices flew without hearing of each other. then: where to go once one is picked
  function choose(then) {
    const { mine, theirs, kind } = L.status().clash,
      pick = which => () => ask('One moment', L.settle(which), how => (how === 'full' ? full() : then()));
    put(
      'choose',
      'Which career goes on?',
      p('Both devices flew without a connection.', 'lede') +
        line('On this device', said(mine)) +
        line(kind === L.kind() ? `On the other ${WHAT[kind]}` : `On the ${WHAT[kind]}`, said(theirs)) +
        p('The one you leave is kept under LINK A DEVICE.'),
      [
        ['THE OTHER', pick('theirs'), true],
        ['THIS DEVICE', pick('mine')]
      ]
    );
  }
  let asking = false; // CAREER was pressed and the server is being asked
  async function before(then) {
    if (!L.linked()) return then();
    if (asking) return;
    asking = true;
    $('careerSub').textContent = 'Getting your newest save';
    const how = await L.sync(START_MS);
    asking = false;
    UI.draw();
    if (state !== 'menu') return;
    if (how === 'clash') return choose(then);
    if (how === 'old') return show();
    then();
  }
  function heard() {
    if (open() && page === 'main') show();
  }

  $('btnCareerLink').hidden = !L.on();
  $('btnCareerLink').addEventListener('click', () => show());
  return { show, enter, before, heard, open };
})();
SW.careerLink.sync();
