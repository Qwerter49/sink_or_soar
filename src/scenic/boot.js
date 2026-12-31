/* Scenic Route: the way in and out. Puts the mode's tile on the home page, opens its first screen, starts a trip, and hands the page back
   to the simulator when the player leaves, from the first screen, from the journal after the last leg, or from the pause menu's QUIT.
   Only on a page with SW_FEATURES.scenic (SW.FEAT.scenic): without it nothing here runs, and the mode has no tile and no way in.
   Uses: scenic/core.js, scenic/rules.js, scenic/hud.js; ui/menus.js (menuPage), audio/audio.js (initAudio), ui/scoreboard-ui.js
     (tryFullscreen, requestWake), app/shared.js ($). Load it last of the src/scenic/ files. */
'use strict';
(() => {
  const N = SW.scenic;
  if (!SW.FEAT.scenic) return; // (the mode is not offered on this page: no tile and no way in; docs/DEV-ONLY.md)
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
  // The tile on the home page, after the simulator's own.
  function tile() {
    const rack = $('cardSim');
    if (!rack || !rack.append || $('btnScenic')) return;
    const b = document.createElement('button');
    b.id = 'btnScenic';
    b.className = 'rackTile';
    b.innerHTML = '<span class="rackPrint"></span><span class="flyT">SCENIC ROUTE</span><span class="opt-s">A slow day in the sky</span>';
    b.addEventListener('click', open);
    rack.append(b);
  }
  tile();
  // The pause menu's QUIT, and the result screen's MENU, lead out of the simulator's flight: the mode goes with it.
  for (const id of ['btnQuit', 'btnMenu']) {
    const b = $(id);
    if (b && b.addEventListener) b.addEventListener('click', () => N.active && N.rules.leave(false));
  }
  N.boot = { open, play, close };
})();
