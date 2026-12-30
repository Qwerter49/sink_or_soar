/* Hidden dev screen: tap the title 5 times (or ?dev=1) to turn dev mode on/off. Dev items carry .devOnly.
   On the DEV page (a plain build number: app/version.js) dev mode is always on, so every switch on the screen does what it says.
   Uses: app/shared.js, util/util.js, app/main-loop.js (SW.gameSpeed), sim/day.js, modes/full-day.js, sim/wind.js, ui/settings.js, ui/menus.js, render/gfx.js, app/run-state.js,
     render/camera.js,
     THREE (three.js r128, loaded from index.html).
   Used by: app/version.js (SW.devPage); else it hooks the title taps and the dev screen's own buttons.
*/
'use strict';
(() => {
  const $ = id => document.getElementById(id),
    scr = $('devScreen');
  let always = false; // the DEV page
  const setDev = on => {
    document.body.classList.toggle('dev', on || always);
    store.set('devMode', on ? '1' : '0');
    if (always) return;
    if (!on) {
      scr.hidden = true;
      const b = $('btnAutoWO');
      if (b && b.getAttribute('aria-pressed') === 'true') b.dispatchEvent(new MouseEvent('click', { detail: 0 }));
    }
  };
  const toast = t => {
    const d = document.createElement('div');
    d.id = 'devToast';
    d.textContent = t;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 1500);
  };
  setDev(/[?&]dev=1\b/.test(location.search) || store.get('devMode') === '1');
  SW.devPage = () => {
    always = true;
    document.body.classList.add('dev');
    $('btnDevOff').hidden = true; // (it could turn nothing off here)
  };
  let taps = [];
  $('gameTitle').addEventListener('click', () => {
    const t = performance.now();
    taps = taps.filter(x => t - x < 3000);
    taps.push(t);
    if (taps.length >= 5) {
      taps = [];
      if (always) {
        toast('Dev mode is always on here');
        return;
      }
      const on = !document.body.classList.contains('dev');
      setDev(on);
      toast(on ? 'Dev mode on' : 'Dev mode off');
    }
  });
  const open = from => {
    $('devInfo').textContent = [$('buildTag').textContent, ...['world', 'mode', 'glider', 'quality'].map(k => store.get(k))]
      .filter(Boolean)
      .join(' · ');
    $('btnDevFinal2').hidden = from !== 'menu';
    $('btnDevFinal').hidden = from !== 'pause';
    scr.dataset.from = from;
    $('menu').hidden = true;
    $('pauseMenu').hidden = true;
    scr.hidden = false;
  };
  const back = () => {
    scr.hidden = true;
    (scr.dataset.from === 'pause' ? $('pauseMenu') : $('menu')).hidden = false;
  };
  $('btnDev').addEventListener('click', () => open('menu'));
  $('btnDevPause').addEventListener('click', () => open('pause'));
  $('btnDevBack').addEventListener('click', back);
  $('btnDevOff').addEventListener('click', () => {
    setDev(false);
    toast('Dev mode off');
    back();
  });
  // FPS meter: dev only. Frame times from its own requestAnimationFrame loop; every 0.5 s shows the 5 s average fps and
  // the 1% low (fps of the slowest 1% of frames), the numbers docs/PERFORMANCE.md asks for. Off: no element, no loop.
  {
    const box = $('optFps');
    let el = null,
      ts = [],
      last = 0,
      shown = 0;
    const tick = t => {
      if (!el) return;
      if (last) ts.push(t - last);
      last = t;
      if (ts.length > 600) ts.shift();
      if (t - shown > 500 && ts.length > 10) {
        shown = t;
        let sum = 0,
          n = 0;
        const w = [];
        for (let i = ts.length - 1; i >= 0 && sum < 5000; i--) {
          sum += ts[i];
          n++;
          w.push(ts[i]);
        }
        w.sort((a, b) => b - a);
        const k = Math.max(1, Math.round(n / 100)),
          slow = w.slice(0, k).reduce((a, b) => a + b, 0) / k;
        el.firstChild.textContent = `${((1000 * n) / sum).toFixed(0)} FPS`;
        el.lastChild.textContent = `1% LOW ${(1000 / slow).toFixed(0)} · WORST ${(1000 / w[0]).toFixed(0)}${SW.gfxLevelName ? ' · ' + SW.gfxLevelName() : ''}`;
      }
      requestAnimationFrame(tick);
    };
    const set = on => {
      store.set('fpsMeter', on ? '1' : '0');
      box.checked = on;
      if (on && !el) {
        el = document.createElement('div');
        el.id = 'fpsMeter';
        el.className = 'devOnly'; // (its look and place: #fpsMeter in ui/styles.css)
        el.innerHTML = '<b>-- FPS</b> <span>measuring</span>';
        document.body.appendChild(el);
        shown = 0;
        ts = [];
        last = 0;
        requestAnimationFrame(tick);
      } else if (!on && el) {
        el.remove();
        el = null;
      }
    };
    box.addEventListener('change', () => set(box.checked));
    set(store.get('fpsMeter') === '1');
  }
  /* GAME SPEED: how fast you fly at 1x: the original speed, or custom, one speed to fly and one for tricks and landing (SW.gameSpeed, app/main-loop.js). Kept on this device. */
  {
    const show = () => {
      const row = $('devSpeed'),
        { LIST, CUSTOM, get, set } = SW.gameSpeed;
      row.innerHTML = '';
      for (const k of [...LIST, 'custom']) {
        const b = document.createElement('button');
        b.className = 'opt';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(k === get()));
        const custom = k === 'custom',
          name = custom ? `Custom ${CUSTOM.fly * 100} / ${CUSTOM.slow * 100}%` : 'Original',
          note = custom ? 'flying / wingovers, landing (default)' : '100% all the time';
        b.innerHTML = `<span class="opt-t">${name}</span><span class="opt-s">${note}</span>`;
        b.addEventListener('click', () => {
          set(k);
          show();
        });
        row.append(b);
      }
    };
    for (const id of ['btnDev', 'btnDevPause']) $(id).addEventListener('click', show);
  }
  /* TIME OF DAY: the slider is the clock of the full summer day (src/sim/day.js, docs/FULL-DAY.md).
       A Full day is under way (you paused it): the day is at that hour at once, and the screen gives way for a moment (class peek) so that you
       see the sun, the colors and the shadows move behind it.
       Any other time: the slider only picks an hour, and a button starts a Full day from there. A midday flight stays at midday.
     Under it stand the numbers of that hour. The slider stops a few minutes before dusk, because dusk ends the day. */
  {
    const PEEK_MS = 2500; // how long the screen stays out of the way after the last move
    const box = $('devDay'),
      fly = $('btnDevDay'),
      pct = share => `${Math.round(share * 100)}%`,
      times = x => `x ${x.toFixed(2)}`;
    const show = () => {
      const hour = +box.value,
        D = SW.day.at(hour),
        sun = SW.day.sunAt(hour),
        launch = windEase(WLEVELS[wind.level].mph * MPH), // m/s, the wind pick
        from =
          Math.abs(D.night) > 0.02
            ? `, and ${Math.abs(D.night / MPH).toFixed(1)} mph ${D.night > 0 ? 'from behind' : 'more up the hill'}`
            : '';
      $('devDayNow').textContent = [
        SW.day.text(hour),
        `sun ${Math.round(sun.el)}\u00b0 up, at ${Math.round(sun.az)}\u00b0`,
        `fog ${pct(D.fog)}`,
        `wind at launch ${pct(D.wind)} of the pick (${WLEVELS[wind.level].name}: ${spdF(launch * D.wind)} ${spdU()})${from}`,
        `landing field ${pct(D.valley)} of that, roughness ${times(D.field)}`,
        D.strength > 0 ? `cloud base ${fmtN(lenF(D.base - SW.day.LZ_ASL))} ${lenU()} over the landing field` : 'no thermals',
        D.strength > 0
          ? `thermals ${pct(D.strength)} strong, in ${pct(D.places)} of the places, ${pct(D.width)} wide, edges ${times(D.edges)}`
          : '',
        D.cover > 0 ? `clouds over ${pct(D.cover)} of the places, ${pct(D.cloud)} of full size` : 'no clouds',
        `glass-off ${pct(D.glass)}`,
        D.veer > 0.02 ? `wind turned ${pct(D.veer)} of the way to ${D.aim}\u00b0 off the launch` : '',
        D.grown > 0.02 ? `clouds over-developed ${pct(D.grown)}, sun shut out ${pct(D.grey)}` : ''
      ]
        .filter(Boolean)
        .join(' \u00b7 ');
      fly.hidden = SW.day.on;
      fly.textContent = `FLY THE DAY FROM ${SW.day.text(hour)}`;
    };
    let peek = 0; // the timer that brings the screen back
    const peekNow = () => {
      scr.classList.add('peek');
      clearTimeout(peek);
      peek = setTimeout(() => scr.classList.remove('peek'), PEEK_MS);
    };
    box.addEventListener('input', () => {
      if (SW.day.on) {
        SW.fullDay.setHour(+box.value);
        peekNow();
      }
      show();
    });
    // The slider stands where the day stands: the one under way, or the saved one that CONTINUE would go on with.
    const opened = () => {
      const saved = SW.fullDay.info();
      box.value = SW.day.on ? SW.day.hour : saved.started && !saved.over ? saved.hour : +box.value;
      scr.classList.remove('peek');
      show();
    };
    for (const id of ['btnDev', 'btnDevPause']) $(id).addEventListener('click', opened);
    // Start a Full day at the slider's hour, or go on with the saved one from there: its flights stay in it.
    fly.addEventListener('click', () => {
      if (state === 'loading') return;
      // (from a flight at a site that loads by itself, Lookout's map may have to be fetched first: BACK must then find the menu)
      if (state === 'paused') toMenu();
      if (worldKey !== 'lookout') switchWorld('lookout');
      if (!['comp', 'wing'].includes(store.get('dayKind'))) SW.fullDay.pick('full');
      pickMode('free');
      SW.fullDay.setHour(+box.value);
      scr.hidden = true;
      $('btnFly').click();
    });
  }
  /* WEATHER: what kind of Full day the next ones are, and at once the one under way (src/sim/day-weather.js). Under it stands the plan of that day. */
  {
    const KINDS = [
      ['chance', 'By chance', 'as players get it'],
      ['usual', 'Usual', 'windows come and go'],
      ['back', 'Over the back', 'wind from behind'],
      ['develops', 'Over-develops', 'clouds shut out the sun'],
      ['north', 'North wind', 'aerotow day'],
      ['south', 'South wind', 'aerotow day'],
      ['steady', 'Steady', 'nothing turns']
    ];
    const plan = w => {
      if (!w) return '';
      const t = SW.day.text,
        turns = w.spells.map(s => `${t(s.at)} to ${t(s.till)} ${Math.abs(s.aim) > 90 ? 'from behind' : 'cross'}`),
        { over } = w;
      return [
        `This day: ${KINDS.find(k => k[0] === w.kind)[1].toLowerCase()}`,
        turns.length ? `the wind turns ${turns.join(', ')}` : 'the wind stays',
        over ? `clouds grow from ${t(over.from)}, no sun from ${t(over.full)}${over.clears ? `, opens up from ${t(over.clears)}` : ''}` : ''
      ]
        .filter(Boolean)
        .join(' \u00b7 ');
    };
    const show = () => {
      const row = $('devWeather'),
        now = SW.fullDay.weatherPick();
      row.innerHTML = '';
      for (const [key, name, sub] of KINDS) {
        const b = document.createElement('button');
        b.className = 'opt';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(key === now));
        b.innerHTML = `<span class="opt-t">${name}</span><span class="opt-s">${sub}</span>`;
        b.addEventListener('click', () => {
          SW.fullDay.pickWeather(key);
          show();
        });
        row.append(b);
      }
      $('devWeatherNow').textContent = plan(SW.fullDay.weather());
    };
    for (const id of ['btnDev', 'btnDevPause']) $(id).addEventListener('click', show);
  }
  /* TEMPERATURE: how warm the next Full days get at launch, and at once the one under way (src/sim/temperature.js) */
  {
    const NAMES = { chance: 'By chance', cold: 'Cold', mild: 'Mild', hot: 'Hot' },
      { PICKS, WARM, warm } = SW.temperature;
    const show = () => {
      const row = $('devHigh'),
        now = SW.fullDay.highPick(),
        high = SW.fullDay.high();
      row.innerHTML = '';
      for (const [key, top] of Object.entries(PICKS)) {
        const b = document.createElement('button');
        b.className = 'opt';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(key === now));
        b.innerHTML = `<span class="opt-t">${NAMES[key]}</span><span class="opt-s">${top ? `up to ${tempWords(top)}` : 'as players get it'}</span>`;
        b.addEventListener('click', () => {
          SW.fullDay.pickHigh(key);
          show();
        });
        row.append(b);
      }
      $('devHighNow').textContent = high
        ? `This day: up to ${tempWords(high)} \u00b7 ${warm(high) ? 'warm enough for a glass-off' : `no glass-off (it takes ${tempWords(WARM)})`}`
        : '';
    };
    for (const id of ['btnDev', 'btnDevPause']) $(id).addEventListener('click', show);
  }
  /* Graphics level, phones only (computers have every level in SETTINGS): PHONE (the phone build), PC LOW, PC HIGH and PC HIGH + EFFECTS
     (PC High plus the glow and colour pass, whose scripts load only for it). PC Ultra and Max are too much for a phone. AUTO is the normal
     pick. A pick reloads the page (the build is chosen at start, index.html) and turns the FPS meter on; flight settings, bests and
     competitions are untouched. If a load with a picked level dies before 15 s of flying, the next open comes back on AUTO (index.html) and
     says so here. Only from the main menu: a reload mid-flight would drop the flight. */
  {
    $('gfxDevRow').hidden = window.SW_AUTO_PROFILE !== 'phone';
    const LV = [
      ['auto', 'AUTO', 'this device\u2019s normal'],
      ['phone', 'PHONE', 'the phone build'],
      ['pclow', 'PC LOW', 'PC build, Low'],
      ['pchigh', 'PC HIGH', 'PC build, High'],
      ['pcfx', 'PC HIGH + EFFECTS', 'High plus glow and colour, +24 KB']
    ];
    const cur = window.SW_GFX_DEV || 'auto',
      fx = () => !!(window.SW_GFX_FX && THREE.EffectComposer && SW.gfx.quality === 'high');
    SW.gfxLevelName = () =>
      (window.SW_PROFILE === 'phone'
        ? 'PHONE'
        : SW.ultra && SW.ultra.on
          ? SW.ultra.max
            ? 'PC MAX'
            : 'PC ULTRA'
          : SW.gfx.quality === 'high'
            ? fx()
              ? 'PC HIGH + FX'
              : 'PC HIGH'
            : 'PC LOW') + (cur === 'auto' ? ' (AUTO)' : '');
    // Copy one saved setting over another; a setting that is not saved clears the other.
    const copyKey = (from, to) => {
      const v = localStorage.getItem('groundhorny.' + from);
      if (v) localStorage.setItem('groundhorny.' + to, v);
      else localStorage.removeItem('groundhorny.' + to);
    };
    const pick = k => {
      if (scr.dataset.from !== 'menu') return;
      try {
        const ls = localStorage;
        if (k === 'auto') {
          ls.removeItem('groundhorny.gfxDev');
          ls.removeItem('groundhorny.gfxBoot');
          copyKey('gfxPrevProfile', 'profile');
          copyKey('gfxPrevQ', 'gfx');
          ls.removeItem('groundhorny.gfxPrevProfile');
          ls.removeItem('groundhorny.gfxPrevQ');
        } else {
          if (!ls.getItem('groundhorny.gfxDev')) {
            copyKey('profile', 'gfxPrevProfile'); // what to go back to
            copyKey('gfx', 'gfxPrevQ');
          }
          ls.setItem('groundhorny.gfxDev', k);
          ls.removeItem('groundhorny.gfxBoot');
          if (k !== 'phone') ls.setItem('groundhorny.gfx', k === 'pclow' ? 'low' : 'high');
        }
        store.set('fpsMeter', '1');
      } catch (e) {
        toast('Storage blocked: cannot change');
        return;
      }
      location.reload();
    };
    const draw = () => {
      const fromMenu = scr.dataset.from === 'menu';
      $('gfxDevNow').textContent = `Running: ${SW.gfxLevelName()}.`;
      const row = $('gfxDevPick');
      row.innerHTML = '';
      LV.forEach(([k, name, sub]) => {
        const b = document.createElement('button');
        b.className = 'opt';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(k === cur));
        b.disabled = !fromMenu || k === cur;
        b.innerHTML = `<span class="opt-t">${name}</span><span class="opt-s">${k === cur ? 'running now' : sub + ' \u00b7 reloads'}</span>`;
        b.addEventListener('click', () => pick(k));
        row.append(b);
      });
      const fell = store.get('gfxFell');
      $('gfxDevNote').textContent =
        (fell
          ? `The last load with ${(LV.find(x => x[0] === fell) || [0, fell])[1]} did not finish, so the game went back to AUTO. `
          : '') +
        (window.SW_GFX_FX && !fx() && SW.gfx.quality === 'high' ? 'The effects scripts did not load, so this is plain PC HIGH. ' : '') +
        (fromMenu
          ? 'A pick reloads the page; flight settings, bests and competitions stay as they are.'
          : 'Open DEV from the main menu to change the graphics level.');
      if (fell)
        try {
          localStorage.removeItem('groundhorny.gfxFell');
        } catch (e) {
          /* */
        } // (said once)
    };
    $('btnDev').addEventListener('click', draw);
    $('btnDevPause').addEventListener('click', draw);
    if (store.get('gfxFell')) {
      setDev(true);
      setTimeout(() => {
        toast(`Graphics back to normal: the last load did not finish`);
      }, 800);
    }
    if (window.SW_GFX_DEV) {
      let flown = 0,
        last = 0;
      const t = now => {
        const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
        last = now;
        if (typeof state !== 'undefined' && state === 'flying') flown += dt;
        if (flown >= 15) {
          try {
            localStorage.removeItem('groundhorny.gfxBoot');
            localStorage.removeItem('groundhorny.gfxFell');
          } catch (e) {
            /* */
          }
          return;
        }
        requestAnimationFrame(t);
      };
      requestAnimationFrame(t);
    }
  }
  /* A small panel of buttons over the flight, that moves something while you look at it. Dev only.
       box      the checkbox of the DEV screen that shows it; key: where that is saved
       rows     [value, name, step, less, more, words]: less and more are what is written on the two buttons, words(v) the value as shown
       values   the object that holds the values; step(value, d) changes one, reset() puts all back
       side()   'left' or 'right' edge of the screen
       copy()   the text of its COPY button (none: no such button)
     Hold a button and it goes on. */
  function nudgePanel({ id, box, key, title, rows, values, step, reset, side, copy }) {
    let el = null;
    const show = () => {
      el.style[side()] = '6px';
      el.style[side() === 'left' ? 'right' : 'left'] = 'auto';
      for (const [k, , , , , words] of rows) el.querySelector(`[data-v=${k}]`).textContent = words(values[k]);
    };
    const press = b => {
      if (b.dataset.do === 'reset') reset();
      else if (b.dataset.do === 'copy') {
        const text = copy();
        (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(
          () => toast('Copied'),
          () => toast(text)
        );
      } else {
        const [k, , by] = rows.find(r => r[0] === b.dataset.k);
        step(k, +b.dataset.d * by);
      }
      show();
    };
    // the first step at once, more while the button is held
    const hold = b => {
      press(b);
      if (!b.dataset.k) return;
      let timer = setTimeout(() => (timer = setInterval(press, 110, b)), 400);
      const stop = () => {
        clearTimeout(timer);
        clearInterval(timer);
        for (const e of ['pointerup', 'pointercancel']) window.removeEventListener(e, stop);
      };
      for (const e of ['pointerup', 'pointercancel']) window.addEventListener(e, stop);
    };
    const set = on => {
      store.set(key, on ? '1' : '0');
      box.checked = on;
      if (el && !on) {
        el.remove();
        el = null;
      }
      if (el || !on) return;
      el = document.createElement('div');
      el.id = id;
      el.className = 'devOnly nudge'; // (its look: .nudge in ui/styles.css)
      const button = (k, d, sign) => `<button data-k="${k}" data-d="${d}" aria-label="${title} ${sign}">${sign}</button>`;
      el.innerHTML =
        rows
          .map(
            ([k, name, , less, more]) =>
              `<div>${button(k, -1, less)}<span>${name}<br><b data-v="${k}"></b></span>${button(k, 1, more)}</div>`
          )
          .join('') + `<div><button data-do="reset">RESET</button>${copy ? '<button data-do="copy">COPY</button>' : ''}</div>`;
      el.querySelectorAll('button').forEach(b => {
        b.addEventListener('pointerdown', e => {
          e.stopPropagation();
          e.preventDefault();
          hold(b);
        });
        b.addEventListener('click', e => e.stopPropagation());
      });
      el.addEventListener('pointerdown', e => e.stopPropagation());
      document.body.appendChild(el);
      show();
    };
    box.addEventListener('change', () => set(box.checked));
    set(store.get(key) === '1');
  }
  // A value with the word for its direction: 2 in up, 5\u00b0 left. unit: 'in' or 'deg'.
  const toward = (unit, less, more) => v => `${Math.abs(v)}${unit === 'deg' ? '\u00b0' : ' in'}${v ? ' ' + (v < 0 ? less : more) : ''}`;
  // The helmet cam: tilt, field of view, forward / back and up / down, from today's setting (SW.helmetTilt, render/camera.js). Camera only, not the flying.
  nudgePanel({
    id: 'helmTilt',
    box: $('optHelmTilt'),
    key: 'helmTiltBtns',
    title: 'Helmet cam',
    rows: [
      ['deg', 'TILT', 2, '\u25b2', '\u25bc', toward('deg', 'up', 'down')],
      ['fov', 'FOV', 2, '\u2212', '+', toward('deg', 'narrower', 'wider')],
      ['fwd', 'FWD', 1, '\u2212', '+', toward('in', 'back', 'forward')],
      ['up', 'HIGH', 1, '\u25bc', '\u25b2', toward('in', 'down', 'up')]
    ],
    values: SW.helmetTilt,
    step: (k, d) => SW.helmetTilt.step(d, k),
    reset: () => SW.helmetTilt.reset(),
    side: () => 'left'
  });
  // The instrument on the bar: where it is and which way its glass looks (SW.vario.move, render/vario.js), on the other side of the screen from it.
  {
    const V = SW.vario,
      rows = [
        ['up', 'HEIGHT', 0.5, '\u25bc', '\u25b2', toward('in', 'down', 'up')],
        ['out', 'IN / OUT', 0.5, 'IN', 'OUT', toward('in', 'in', 'out')],
        ['side', 'SIDE', 0.5, '\u25c0', '\u25b6', toward('in', 'left', 'right')],
        ['tilt', 'TILT', 2, '\u25bc', '\u25b2', toward('deg', 'down', 'up')],
        ['turn', 'TURN', 2, '\u25c0', '\u25b6', toward('deg', 'left', 'right')],
        ['lean', 'LEAN', 2, '\u21ba', '\u21bb', toward('deg', 'left', 'right')]
      ];
    nudgePanel({
      id: 'varioMove',
      box: $('optVarioMove'),
      key: 'varioMoveBtns',
      title: 'Vario',
      rows,
      values: V.moved,
      step: V.move,
      reset: () => V.move(),
      side: () => (V.side === 'left' ? 'right' : 'left'),
      copy: () =>
        `Vario (${V.KINDS[V.kind] ? V.KINDS[V.kind].name : 'off'}, ${V.side}, ${GL.name}, Build ${SW_BUILD.n}): ` +
        rows.map(([k, name, , , , words]) => `${name.toLowerCase()} ${words(V.moved[k])}`).join(', ')
    });
  }
  // starting from the menu / pausing the flight closes the dev screen itself
  $('btnDevFinal2').addEventListener('click', () => {
    scr.hidden = true;
  });
  $('btnDevFinal').addEventListener('click', () => {
    scr.hidden = true;
  });
})();
