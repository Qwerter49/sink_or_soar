/* Ideas being tried out, each with its own switch on the DEV screen (TRY OUT), so that they can be flown one by one or together. The ideas and
   how they work: docs/EASY-SOARING.md. A file that brings an idea registers it; with its switch off the game flies as it did without that file.
     SW.tryouts.add(key, name, note)   puts a switch on the DEV screen
     SW.tryouts.on(key)                is it switched on? They all are until the player switches one off
   Uses: app/shared.js (store, $). Used by: the files named in docs/EASY-SOARING.md. The tests start with all of them off (tests/harness.cjs). */
(() => {
  'use strict';
  const list = [];
  const on = key => (store.get('try.' + key) ?? store.get('tryouts')) !== '0';
  const row = () => {
    const box = $('devTry');
    box.innerHTML = '';
    for (const { key, name, note } of list) {
      const label = document.createElement('label'),
        tick = document.createElement('input');
      label.className = 'toggle';
      tick.type = 'checkbox';
      tick.checked = on(key);
      tick.addEventListener('change', () => store.set('try.' + key, tick.checked ? '1' : '0'));
      label.append(tick, ` ${name}: ${note}`);
      box.append(label);
    }
  };
  SW.tryouts = {
    list,
    on,
    set: (key, yes) => store.set('try.' + key, yes ? '1' : '0'),
    add: (key, name, note) => list.push({ key, name, note })
  };
  for (const id of ['btnDev', 'btnDevPause']) $(id).addEventListener('click', row);
})();
