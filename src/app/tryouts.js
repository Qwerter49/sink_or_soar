/* Ideas being tried out, each with its own switch on the DEV screen (TRY OUT), so that they can be flown one by one or together. The ideas and
   how they work: docs/EASY-SOARING.md. A file that brings an idea registers it; with its switch off the game flies as it did without that file.
     SW.tryouts.add(key, name, note, atFirst, flies)   puts a switch on the DEV screen. atFirst: false for one that starts switched off; flies: true for
                                       one that flies the glider, which in career mode takes the thermal assistant vario (sim/thermal-skill.js)
     SW.tryouts.on(key)                is it switched on? They are until the player switches one off, but for those that start off
   Over all of them stands the player's own setting, Thermal assistant control (SETTINGS and the pause menu; SW.tryouts.assist(), setAssist(yes)):
   off, none of them does anything, whatever the DEV screen says.
   Uses: app/shared.js (store, $); sim/thermal-skill.js once the game runs. Used by: the files named in docs/EASY-SOARING.md. The tests start with all of them off (tests/harness.cjs). */
(() => {
  'use strict';
  const list = [];
  const off = new Set(); // the ones that are off until they are picked
  const flying = new Set(); // the ones that need the vario in career mode
  const picked = key => (store.get('try.' + key) ?? store.get('tryouts') ?? (off.has(key) ? '0' : '1')) !== '0'; // its own switch
  const assist = () => store.get('assist') !== '0';
  const on = key => assist() && picked(key) && !(flying.has(key) && !SW.thermalSkill.level());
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
  // THERMAL ASSISTANT LEVEL on the DEV screen
  const levels = () => {
    const { LEVELS, fixed, fix } = SW.thermalSkill,
      box = $('devLevel');
    box.innerHTML = '';
    for (let n = 0; n <= LEVELS.length; n++) {
      const b = document.createElement('button');
      b.className = 'opt';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(n === fixed()));
      b.innerHTML = `<span class="opt-t">${n || 'By itself'}</span>`;
      b.addEventListener('click', () => {
        fix(n);
        levels();
      });
      box.append(b);
    }
  };
  SW.tryouts = {
    list,
    on,
    assist,
    setAssist,
    set: (key, yes) => store.set('try.' + key, yes ? '1' : '0'),
    add(key, name, note, atFirst = true, flies = false) {
      list.push({ key, name, note });
      if (!atFirst) off.add(key);
      if (flies) flying.add(key);
    }
  };
  for (const id of ['btnDev', 'btnDevPause'])
    $(id).addEventListener('click', () => {
      row();
      levels();
    });
})();
