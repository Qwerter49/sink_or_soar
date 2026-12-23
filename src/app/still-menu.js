/* The still menu (phones and tablets: SW.STILL_MENU, src/util/util.js): a picture behind the menus instead of the live world, and nothing
   running there. The frame loop (src/app/main-loop.js) stops while the main menu is open: no simulation, thermals, other pilots, drawing or
   wind sound. A world that was already built stays in memory, so launching the same site again needs no loading.
   Computers keep the live world behind the menu; there every function here does nothing.

   How it hangs together:
     - rest() is asked at the start of every frame. On the main menu it shows the picture, lets the sound fade, and answers true: the loop
       then does not ask for another frame.
     - wake() starts the loop again. Everything that leaves the main menu for the 3D view must call it: a launch (beginCountdown in
       src/ui/scoreboard-ui.js, also used by the DEV starts) and the flight analysis (startAnalysis in src/ui/analysis.js).
     - The picture also stays up while a world loads, because the loop is still stopped then.
   To change the picture: src/ui/pictures/menu-wide.jpg (sideways) and menu-tall.jpg (upright), set at #still in src/ui/styles.css. They were
   cut from docs/screenshots/launch-swoop.jpg; keep each under about 90 KB, since every phone downloads one before its first menu.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: util/util.js, app/shared.js, app/run-state.js, audio/audio.js, app/main-loop.js (startFrames).
   Used by: app/main-loop.js, ui/menus.js, ui/scoreboard-ui.js, ui/analysis.js.
*/
'use strict';
const stillMenu = (() => {
  const picture = $('still'),
    FADE_MS = 700; // the wind sound's fade before the sound device is switched off
  let resting = false;

  // Fade every flying sound, then switch the sound device off: silent sound layers still cost battery. initAudio (audio.js) switches it on
  // again when a launch button is pressed.
  function hush() {
    if (!ac) return;
    updateAudio(1 / 60); // (on the menu every sound's level is 0)
    setTimeout(() => {
      if (resting && state === 'menu' && ac.state === 'running') ac.suspend();
    }, FADE_MS);
  }
  return {
    get resting() {
      return resting;
    },
    hush,
    rest() {
      if (!SW.STILL_MENU || state !== 'menu') return false;
      resting = true;
      picture.hidden = false;
      hush();
      return true;
    },
    wake() {
      if (!resting) return;
      resting = false;
      picture.hidden = true;
      startFrames();
    }
  };
})();
