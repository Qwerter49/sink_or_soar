/* Ideas being tried out, each with its own switch on the DEV screen (TRY OUT), so that they can be flown one by one or together. The ideas and
   how they work: docs/EASY-SOARING.md. A file that brings an idea registers it; with its switch off the game flies as it did without that file.
     SW.tryouts.add(key, name, note, atFirst)   puts a switch on the DEV screen. atFirst: false for one that starts switched off
     SW.tryouts.on(key)                is it switched on? They are until the player switches one off, but for those that start off
   Over all of them stands the player's own setting, Thermal assistant control (SETTINGS and the pause menu; SW.tryouts.assist(), setAssist(yes)):
   off, none of them does anything, whatever the DEV screen says.
   Uses: app/shared.js (store, $). Used by: the files named in docs/EASY-SOARING.md. The tests start with all of them off (tests/harness.cjs). */
(() => {
  'use strict';
  const list = [];
  const off = new Set(); // the ones that are off until they are picked
  const picked = key => (store.get('try.' + key) ?? store.get('tryouts') ?? (off.has(key) ? '0' : '1')) !== '0'; // its own switch
  const assist = () => store.get('assist') !== '0';
  const on = key => assist() && picked(key);
  const ticks = ['optAssist', 'optAssist2'].map($);
  const show = () => ticks.forEach(t => (t.checked = assist()));
  const setAssist = yes => {
    store.set('assist', yes ? '1' : '0');
    show();
  };
  for (const t of ticks) t.addEventListener('change', () => setAssist(t.checked));
  show();
  const row = () => {
    const box = $('devTry');
    box.innerHTML = '';
    for (const { key, name, note } of list) {
      const label = document.createElement('label'),
        tick = document.createElement('input');
      label.className = 'toggle';
      tick.type = 'checkbox';
      tick.checked = picked(key);
      tick.addEventListener('change', () => store.set('try.' + key, tick.checked ? '1' : '0'));
      label.append(tick, ` ${name}: ${note}`);
      box.append(label);
    }
  };
  SW.tryouts = {
    list,
    on,
    assist,
    setAssist,
    set: (key, yes) => store.set('try.' + key, yes ? '1' : '0'),
    add(key, name, note, atFirst = true) {
      list.push({ key, name, note });
      if (!atFirst) off.add(key);
    }
  };
  for (const id of ['btnDev', 'btnDevPause']) $(id).addEventListener('click', row);
})();
