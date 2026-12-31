/* Scenic Route: the way in and out. Puts the mode's button on the DEV screen, opens its first screen, starts a trip, and hands the page back
   to the simulator when the player leaves, from the first screen, from the journal after the last leg, or from the pause menu's QUIT.
   Only on a page with SW_FEATURES.scenic (SW.FEAT.scenic): without it nothing here runs, and the mode has no button and no way in.
   Uses: scenic/core.js, scenic/rules.js, scenic/hud.js; ui/menus.js (menuPage), audio/audio.js (initAudio), ui/scoreboard-ui.js
     (tryFullscreen, requestWake), app/shared.js ($),
     app/run-state.js (state). Load it last of the src/scenic/ files. */
'use strict';
(() => {
  const N = SW.scenic;
  if (!SW.FEAT.scenic) return; // (the mode is not offered on this page: no button and no way in; docs/DEV-ONLY.md)
  // The mode's first screen, over the home page's picture.
  function open() {
    if (N.active || !N.hud.build()) return;
    initAudio();
    $('menu').hidden = true;
    N.setPhase('title');
    N.sound('title');
  }
  // From the first screen: a trip. again: go on with the one that was under way.
  function play(again) {
    N.sound('titleEnd');
    tryFullscreen();
    requestWake();
    N.rules.startTrip(N.save.route, again);
  }
  // Back to the home page, from wherever the mode is.
  function close() {
    N.sound('titleEnd');
    if (N.trip) return N.rules.leave(true);
    N.setPhase('off');
    $('menu').hidden = false;
    menuPage('home');
  }
  // The way in, on the DEV screen: the mode is not offered on the home page (docs/DEV-ONLY.md).
  function devButton() {
    const near = $('btnGreatDay'),
      row = near && near.closest && near.closest('.row');
    if (!row || !row.after || $('btnScenic')) return;
    const own = document.createElement('div');
    own.className = 'row';
    own.innerHTML =
      '<span class="eyebrow">MODES</span><button class="btn ghost" id="btnScenic" title="The calm mode: a slow day in the sky">SCENIC ROUTE</button>';
    row.after(own);
    $('btnScenic').addEventListener('click', () => {
      if (state === 'loading') return;
      $('devScreen').hidden = true;
      toMenu(); // (from the pause menu too: the flight is put away, and leaving the mode comes back to the home page)
      open();
    });
  }
  devButton();
  // The pause menu's QUIT, and the result screen's MENU, lead out of the simulator's flight: the mode goes with it.
  for (const id of ['btnQuit', 'btnMenu']) {
    const b = $(id);
    if (b && b.addEventListener) b.addEventListener('click', () => N.active && N.rules.leave(false));
  }
  N.boot = { open, play, close };
})();
