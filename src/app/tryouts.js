/* The assists: what flies the glider for you or speeds up time by itself. The ideas and how they work: docs/EASY-SOARING.md. A file that brings one registers
   it, and asks on() whether it works at the moment; with all of them off the game flies as it does without those files.

     in career mode     they are part of the upgrades: those marked `vario` come with the thermal assistant vario, and get better with the hours flown with it
                        (sim/thermal-skill.js). The others help every career pilot. The player can switch all of them off: Thermal assistant control, in
                        SETTINGS and the pause menu
     everywhere else    they are off, but for those marked `on` (calm camera, thermal ride), which are on until switched off. The DEV screen has a
                        switch for each

     SW.tryouts.add(key, name, note, { career, custom, on })   career: 'all', 'vario' or 'no'. custom: false for one without a switch on the DEV
                                                       screen. on: true for one that is on in custom flights
     SW.tryouts.on(key)                does it work in this flight?
     SW.tryouts.set(key, yes)          the switch for custom flights. SW.tryouts.assist(), setAssist(yes): the career pilot's own setting
   Uses: app/shared.js (store, $); sim/thermal-skill.js and modes/career.js once the game runs. Used by: the files named in docs/EASY-SOARING.md.
   The tests start with all of them off, in career mode too (the save `tryouts` = 0: tests/harness.cjs, page.cjs). */
(() => {
  'use strict';
  const list = [];
  // Its switch for custom flights. The ones on by default are saved as `on.key`: a switch saved while they were off by default no longer counts.
  const saved = key => (list.find(q => q.key === key)?.byDefault ? 'on.' : 'try.') + key;
  const picked = key => {
    const byDefault = list.find(q => q.key === key)?.byDefault && store.get('tryouts') !== '0';
    return (store.get(saved(key)) ?? (byDefault ? '1' : '0')) === '1';
  };
  const assist = () => (store.get('assist') ?? store.get('tryouts')) !== '0';
  const on = key => {
    if (!SW.career.on()) return picked(key);
    const { career } = list.find(q => q.key === key);
    return assist() && (career === 'all' || (career === 'vario' && SW.thermalSkill.level() > 0));
  };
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
    for (const { key, name, note, custom } of list) {
      if (!custom) continue;
      const label = document.createElement('label'),
        tick = document.createElement('input');
      label.className = 'toggle';
      tick.type = 'checkbox';
      tick.checked = picked(key);
      tick.addEventListener('change', () => store.set(saved(key), tick.checked ? '1' : '0'));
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
    set: (key, yes) => store.set(saved(key), yes ? '1' : '0'),
    add(key, name, note, { career = 'all', custom = true, on: byDefault = false } = {}) {
      list.push({ key, name, note, career, custom, byDefault });
    }
  };
  for (const id of ['btnDev', 'btnDevPause'])
    $(id).addEventListener('click', () => {
      row();
      levels();
    });
})();
