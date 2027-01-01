/* What's new: one short card with the highlights of a release. It opens by itself once per release, on the main menu, for somebody who has
   played before; a brand new player never gets it, and it waits while anything else is up (the name, TILT or TOUCH, any other card). WHAT'S NEW
   on the main menu opens it any time.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js (store), util/util.js (SW.FEAT), app/run-state.js (state), ui/menus.js (menuPg), app/version.js.
   Used by: testdrive/entries.js. Page: #whatsNew, #btnWhatsNew.

   For the next release, change RELEASE only: a new id, and at most six items, the one a player notices first at the top. They have to fit an
   upright phone without scrolling. An item with `feat` shows only where that SW_FEATURES switch is on, so the card never promises what a build
   doesn't have. icon: the inside of a 24 x 24 line drawing. What has been seen is saved as 'whatsNewSeen'.
   Automated browsers don't get it by itself, so that tests can click the menu; a test sets SW.whatsNew.force to have it. */
'use strict';
SW.whatsNew = (() => {
  // v1.1.0 and v1.2.0 on one card: they came out a day or so apart (the owner, 2027-01-01: "only highlight the biggest things")
  const RELEASE = {
    id: 'v1.2.0',
    items: [
      {
        feat: 'rio',
        title: 'Rio, Moab, Swiss Alps',
        text: 'Three huge new places to fly.',
        icon: '<path d="M2 20 9 7l4 6 3-4 6 11zM7 11l2 2 2-1"/>'
      },
      {
        feat: 'vanHome',
        title: 'A career on the road',
        text: 'Live in your van and travel to all three.',
        icon: '<path d="M2 17V7h13l5 5h2v5h-2M16 17H9M5 17H2M13 7v5h7"/><circle cx="7" cy="17" r="2"/><circle cx="18" cy="17" r="2"/>'
      },
      {
        feat: 'tour',
        title: 'The Tour',
        text: 'A season of comps against rivals who talk back.',
        icon: '<path d="M7 3h10v7a5 5 0 0 1-10 0zM6 5H3q0 7 5 7m10-7h3q0 7-5 7M12 15v5m-4 1h8"/>'
      },
      {
        feat: 'golden',
        title: 'Golden Hour',
        text: 'Race the sunset, on its own tab.',
        icon: '<path d="M2 18h20M6 18a6 6 0 0 1 12 0M12 5v3M4 9l2 2M20 9l-2 2"/>'
      },
      {
        feat: 'aerotow',
        title: 'Aerotow',
        text: 'Get towed into the sky behind a tug plane.',
        icon: '<path d="M3 8h9M7 4v10M12 6v4M13 9l6 7M14 20l5-4 3 3z"/>'
      },
      {
        feat: 'music2',
        title: 'New music',
        text: 'By Static Music. Classic is under Sound.',
        icon: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'
      }
    ]
  };
  // Signs of an earlier visit: saves that only playing or choosing something leaves. Read now, at the start, before this visit adds any.
  const PLAYED = /^groundhorny\.((career|flights|lessons|steer|mode|callsign|setups|hill|compSel|soundMix)$|(best|track|date)\.)/;
  let played = false;
  try {
    played = Object.keys(localStorage).some(k => PLAYED.test(k));
  } catch (e) {
    /* storage blocked: nothing is remembered, so nothing opens by itself */
  }
  if (!played) store.set('whatsNewSeen', RELEASE.id);

  const box = $('whatsNew');
  const open = () => !box.hidden;
  function show() {
    $('whatsNewList').innerHTML = RELEASE.items
      .filter(i => !i.feat || SW.FEAT[i.feat])
      .map(i => `<li><svg viewBox="0 0 24 24" aria-hidden="true">${i.icon}</svg><div><b>${i.title}</b><span>${i.text}</span></div></li>`)
      .join('');
    if (typeof SW_BUILD.n !== 'number') box.querySelector('.eyebrow').textContent = `VERSION ${SW_BUILD.n}`; // (DEV has no versions)
    box.hidden = false;
    $('btnWhatsNewOk').focus({ preventScroll: true });
  }
  function close() {
    if (!open()) return;
    box.hidden = true;
    store.set('whatsNewSeen', RELEASE.id);
  }
  // Nothing else up: the home page of the main menu by itself
  const clear = () =>
    state === 'menu' && menuPg === 'home' && !$('menu').hidden && !document.querySelector('.overlay:not(#menu):not([hidden])');
  const due = () => store.get('whatsNewSeen') !== RELEASE.id && (!navigator.webdriver || SW.whatsNew.force);
  // Looked for twice a second until it has had its turn, since the cards before it come and go
  const timer = setInterval(() => {
    if (!played || store.get('whatsNewSeen') === RELEASE.id) clearInterval(timer);
    else if (!open() && due() && clear() && !(window.TEST_DRIVE && TEST_DRIVE.current)) show();
  }, 500);
  $('btnWhatsNew').addEventListener('click', show);
  $('btnWhatsNewOk').addEventListener('click', close);
  window.addEventListener(
    'keydown',
    e => {
      if (open() && e.code === 'Escape') {
        e.stopPropagation();
        close();
      }
    },
    true
  );
  return { show, close, open, force: false, release: RELEASE };
})();
