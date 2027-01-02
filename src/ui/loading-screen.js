/* The loading screen: what is being built, and the first time (the map downloads) the step, a progress bar, and what to do when
   it fails. ensureWorld (src/ui/menus.js) drives it.
     open(site)             show "BUILDING <SITE>"
     step(text, part)       a line under it, and the bar at part (0..1); no part: no bar
     cancelable(fn)         show BACK; fn runs when it is pressed
     failed(text, retry, back, words)   something went wrong: the text, TRY AGAIN (or words) and BACK
     close()
   Styles: "Loading screen" in styles.css.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js.
   Used by: ui/menus.js, app/still-menu.js.
*/
'use strict';
const loadingScreen = (() => {
  const box = $('loading'),
    bar = $('loadBar'),
    line = $('loadStep'),
    buttons = $('loadBtns'),
    retryBtn = $('btnLoadRetry'),
    backBtn = $('btnLoadBack');
  let onRetry = null,
    onBack = null;
  const press = fn => {
    const go = fn();
    if (go) go();
  };
  retryBtn.addEventListener('click', () => press(() => onRetry));
  backBtn.addEventListener('click', () => press(() => onBack));

  const api = {
    open(site) {
      $('loadingVerb').textContent = 'BUILDING';
      $('loadingW').textContent = site.toUpperCase();
      bar.hidden = line.hidden = buttons.hidden = true;
      onRetry = onBack = null;
      box.hidden = false;
    },
    step(text, part) {
      line.hidden = false;
      if (line.textContent !== text) line.textContent = text;
      bar.hidden = part === undefined;
      if (part === undefined) return;
      const percent = Math.round(100 * part);
      bar.firstElementChild.style.width = percent + '%';
      bar.setAttribute('aria-valuenow', percent);
    },
    cancelable(fn) {
      onBack = fn;
      retryBtn.hidden = true;
      buttons.hidden = !fn;
    },
    failed(text, retry, back, words = 'TRY AGAIN') {
      $('loadingVerb').textContent = 'COULD NOT LOAD';
      api.step(text);
      onRetry = retry;
      retryBtn.textContent = words;
      onBack = back;
      retryBtn.hidden = buttons.hidden = false;
      retryBtn.focus();
    },
    close() {
      box.hidden = true;
    }
  };
  return api;
})();
