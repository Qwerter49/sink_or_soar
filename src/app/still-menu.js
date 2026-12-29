/* The still menu (SW.STILL_MENU, src/util/util.js): a picture behind the menus instead of the live world, and nothing
   running there. The frame loop (src/app/main-loop.js) stops while the main menu is open: no simulation, thermals, other pilots, drawing or
   wind sound. A world that was already built stays in memory, so launching the same site again needs no loading.
   Pages of tools can keep the live world behind the menu (?menu=live, index.html); there every function here does nothing.

   How it hangs together:
     - rest() is asked at the start of every frame. On the main menu it shows the picture, lets the sound fade, and answers true: the loop
       then does not ask for another frame.
     - wake() starts the loop again. Everything that leaves the main menu for the 3D view must call it: a launch (beginCountdown in
       src/ui/scoreboard-ui.js, also used by the DEV starts) and the flight analysis (startAnalysis in src/ui/analysis.js).
     - The picture also stays up while a world loads, because the loop is still stopped then, and until the flight's first frame has been
       drawn: that one can take a while on a phone (the graphics chip gets every shader and texture). whenDrawn(fn) runs fn at that moment;
       the loading screen closes with it.
   To change the picture: src/ui/pictures/menu-wide.jpg (phones, sideways), menu-tall.jpg (upright) and menu-large.jpg (computers), set at
   #still in src/ui/styles.css. tests/playtest/screenshots.cjs takes them (scene menu: the view from the set-up area at Lookout). Keep the first two under about 90 KB, since
   every phone downloads one before its first menu, and the large one under about 400 KB.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: util/util.js, app/shared.js, app/run-state.js, audio/audio.js, app/main-loop.js (startFrames).
   Used by: app/main-loop.js, ui/menus.js, ui/scoreboard-ui.js, ui/analysis.js.
*/
'use strict';
const stillMenu = (() => {
  const picture = $('still'),
    FADE_MS = 700; // the wind sound's fade before the sound device is switched off
  let resting = false,
    frames = 0, // since the last wake()
    waiting = []; // to run once the first frame is on the screen

  // Fade every flying sound, then switch the sound device off: silent sound layers still cost battery. initAudio (audio.js) switches it on
  // again when a launch button is pressed.
  function hush() {
    if (!ac) return;
    updateAudio(1 / 60); // (on the menu every sound's level is 0)
    setTimeout(() => {
      if (resting && state === 'menu' && !SW.music.active() && ac.state === 'running') ac.suspend();
    }, FADE_MS);
  }
  return {
    get resting() {
      return resting;
    },
    hush,
    rest() {
      if (!SW.STILL_MENU) return false;
      if (state !== 'menu') {
        if (++frames === 2) {
          // (the start of the second frame: the first one is drawn)
          picture.hidden = true;
          waiting.splice(0).forEach(fn => fn());
        }
        return false;
      }
      resting = true;
      picture.hidden = false;
      hush();
      return true;
    },
    wake() {
      if (!resting) return;
      resting = false;
      frames = 0;
      startFrames();
    },
    // Once the 3D view is on the screen; at once where it already is.
    whenDrawn(fn) {
      if (SW.STILL_MENU && frames < 2) waiting.push(fn);
      else fn();
    }
  };
})();
