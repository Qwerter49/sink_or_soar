/* The test copies of the web site: keeps each apart from the main game, and marks it with its name.
   GitHub Pages serves three copies of the game from one site: `main` at /sink_or_soar/, `dev` at /sink_or_soar/dev/ and `dev-no-arcade` at
   /sink_or_soar/no-arcade/ (.github/workflows/pages.yml). A browser gives them all the same localStorage, because they share one address, so
   without this file a test copy would read and overwrite the main game's settings, bests and competitions.
   What it does, only when the page's address has one of the folders in COPIES in it (anywhere else it does nothing):
   1. Saves: every key the copy reads or writes gets its prefix put in front. The game's own code keeps using the plain names.
   2. Name: the copy's name (DEV, NO ARCADE) beside the game's name on the menu, in the browser tab, and on a home screen shortcut.
   Must load before anything touches localStorage, so it is the first script in index.html (inside the head).
   Uses: nothing. Used by: index.html. Test: tests/dev-site.cjs.
   To change or add a copy: a line in COPIES. folder: the folder in its address. prefix: what its saved keys start with (changing it loses
   that copy's saves). name: how it is marked. manifest: its file in src/icons/. */
'use strict';
(() => {
  const COPIES = [
    { folder: '/dev/', prefix: 'dev:', name: 'DEV', manifest: 'manifest-dev.webmanifest' },
    { folder: '/no-arcade/', prefix: 'noarcade:', name: 'NO ARCADE', manifest: 'manifest-no-arcade.webmanifest' }
  ];
  const copy = COPIES.find(c => (location.pathname || '').includes(c.folder));
  if (!copy) return;
  const PREFIX = copy.prefix;

  /* ---------- 1. Its own saves ----------
     A stand-in for window.localStorage. It has the same methods, and Object.keys() on it lists this copy's keys (shared.js clears old
     scores that way), but it only ever sees keys that start with PREFIX. clear() removes this copy's keys and leaves the main game's. */
  try {
    const real = window.localStorage; // throws when the browser blocks storage: then nothing is saved in any copy
    const copyKeys = () =>
      Object.keys(real)
        .filter(k => k.startsWith(PREFIX))
        .map(k => k.slice(PREFIX.length));
    const methods = {
      getItem: k => real.getItem(PREFIX + k),
      setItem: (k, v) => real.setItem(PREFIX + k, v),
      removeItem: k => real.removeItem(PREFIX + k),
      key: i => copyKeys()[i] ?? null,
      clear: () => copyKeys().forEach(k => real.removeItem(PREFIX + k)),
      get length() {
        return copyKeys().length;
      }
    };
    const copyStorage = new Proxy(methods, {
      // Object.keys() asks for the names, then whether each one is an ordinary, listable property.
      ownKeys: () => copyKeys(),
      getOwnPropertyDescriptor: (_, k) =>
        copyKeys().includes(k) ? { value: real.getItem(PREFIX + k), enumerable: true, configurable: true } : undefined
    });
    Object.defineProperty(window, 'localStorage', { value: copyStorage, configurable: true });
  } catch (e) {
    /* storage blocked */
  }

  /* ---------- 2. Its own name ---------- */
  const manifest = document.querySelector('link[rel="manifest"]');
  if (manifest) manifest.href = manifest.href.replace('manifest.webmanifest', copy.manifest);
  // Once the whole page is in: the game's scripts set the tab's title while they load, so this has to come after them.
  document.addEventListener('DOMContentLoaded', () => {
    if (!document.title.endsWith(copy.name)) document.title += ' ' + copy.name;
    const name = document.querySelector('#menu h1');
    if (!name) return;
    const tag = document.createElement('small');
    tag.textContent = ' ' + copy.name;
    tag.style.cssText = 'font-size:.45em;letter-spacing:.1em;color:#ffd166';
    name.append(tag);
  });
})();
