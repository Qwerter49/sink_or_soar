/* Keeps the editor's test flights out of the game's saves. The editor and the game share one browser storage when both are opened from the
   same address, and a test flight picks a site, a mode and a wind. Here everything reads as usual, but only the editor's own keys
   (KEEP: the edits and the tools' settings) are written for real; the rest lasts until the page closes.
   Must load before any game script. Uses: nothing. Used by: editor/page.mjs. */
'use strict';
(() => {
  const KEEP = 'sosEditor.';
  try {
    const real = window.localStorage, // (throws when the browser blocks storage: then nothing is saved at all)
      here = new Map(); // key -> text, or null when removed
    const names = () => [...new Set([...Object.keys(real), ...here.keys()])].filter(k => methods.getItem(k) !== null);
    const methods = {
      getItem: k => (here.has(k) ? here.get(k) : real.getItem(k)),
      setItem: (k, v) => void (k.startsWith(KEEP) ? real.setItem(k, v) : here.set(k, String(v))),
      removeItem: k => void (k.startsWith(KEEP) ? real.removeItem(k) : here.set(k, null)),
      key: i => names()[i] ?? null,
      clear: () => names().forEach(k => methods.removeItem(k)),
      get length() {
        return names().length;
      }
    };
    const value = new Proxy(methods, {
      ownKeys: names,
      getOwnPropertyDescriptor: (_, k) => ({ value: methods.getItem(k), enumerable: true, configurable: true })
    });
    Object.defineProperty(window, 'localStorage', { value, configurable: true });
  } catch (e) {
    /* storage blocked */
  }
})();
