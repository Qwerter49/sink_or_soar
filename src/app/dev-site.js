/* The dev copy of the web site: keeps it apart from the main game, and marks it as DEV.
   GitHub Pages serves two copies of the game from one site: `main` at /sink_or_soar/ and `dev` at /sink_or_soar/dev/
   (.github/workflows/pages.yml). A browser gives both the same localStorage, because they share one address, so without this file the
   dev copy would read and overwrite the main game's settings, bests and competitions.
   What it does, only when the page's address has a /dev/ folder in it (anywhere else it does nothing):
   1. Saves: every key the dev copy reads or writes gets "dev:" put in front. The game's own code keeps using the plain names.
   2. Name: DEV beside the game's name on the menu, in the browser tab, and on a home screen shortcut.
   Must load before anything touches localStorage, so it is the first script in index.html and arcade/index.html (inside the head).
   Uses: nothing. Used by: index.html, arcade/index.html. Test: tests/dev-site.cjs.
   To change: DEV_FOLDER is the folder that makes a copy the dev one; PREFIX is what its saved keys start with. */
'use strict';
(() => {
  const DEV_FOLDER = '/dev/',
    PREFIX = 'dev:';
  if (!(location.pathname || '').includes(DEV_FOLDER)) return;

  /* ---------- 1. Its own saves ----------
     A stand-in for window.localStorage. It has the same methods, and Object.keys() on it lists the dev copy's keys (shared.js clears old
     scores that way), but it only ever sees keys that start with PREFIX. clear() removes the dev copy's keys and leaves the main game's. */
  try {
    const real = window.localStorage; // throws when the browser blocks storage: then nothing is saved in either copy
    const devKeys = () =>
      Object.keys(real)
        .filter(k => k.startsWith(PREFIX))
        .map(k => k.slice(PREFIX.length));
    const methods = {
      getItem: k => real.getItem(PREFIX + k),
      setItem: (k, v) => real.setItem(PREFIX + k, v),
      removeItem: k => real.removeItem(PREFIX + k),
      key: i => devKeys()[i] ?? null,
      clear: () => devKeys().forEach(k => real.removeItem(PREFIX + k)),
      get length() {
        return devKeys().length;
      }
    };
    const devStorage = new Proxy(methods, {
      // Object.keys() asks for the names, then whether each one is an ordinary, listable property.
      ownKeys: () => devKeys(),
      getOwnPropertyDescriptor: (_, k) =>
        devKeys().includes(k) ? { value: real.getItem(PREFIX + k), enumerable: true, configurable: true } : undefined
    });
    Object.defineProperty(window, 'localStorage', { value: devStorage, configurable: true });
  } catch (e) {
    /* storage blocked */
  }

  /* ---------- 2. Its own name ---------- */
  const manifest = document.querySelector('link[rel="manifest"]');
  if (manifest) manifest.href = manifest.href.replace('manifest.webmanifest', 'manifest-dev.webmanifest');
  // Once the whole page is in: the game's scripts set the tab's title while they load, so this has to come after them.
  document.addEventListener('DOMContentLoaded', () => {
    if (!/DEV$/.test(document.title)) document.title += ' DEV';
    const name = document.querySelector('#menu h1');
    if (!name) return;
    const tag = document.createElement('small');
    tag.textContent = ' DEV';
    tag.style.cssText = 'font-size:.45em;letter-spacing:.1em;color:#ffd166';
    name.append(tag);
  });
})();
