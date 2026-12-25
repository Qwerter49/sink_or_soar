/* Hidden dev screen: tap the title 5 times (or ?dev=1) to turn dev mode on/off. Dev items carry .devOnly.
   On the DEV page (a plain build number: app/version.js) dev mode is always on, so every switch on the screen does what it says.
   Uses: app/shared.js, util/util.js, render/gfx.js, app/run-state.js, render/camera.js, THREE (three.js r128, loaded from index.html).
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
  /* Graphics level. Every level the
     game has, on any device: PHONE (the phone build), PC LOW, PC HIGH, PC HIGH + EFFECTS (PC High plus the glow and colour pass, whose
     scripts load only for it), PC ULTRA and PC MAX. AUTO is this device's normal pick. A pick reloads the page (the build is chosen at start, index.html) and
     turns the FPS meter on; flight settings, bests and competitions are untouched. If a load with a picked level dies before 15 s of
     flying, the next open comes back on AUTO (index.html) and says so here. Only from the main menu: a reload mid-flight would drop the flight. */
  {
    const LV = [
      ['auto', 'AUTO', 'this device\u2019s normal'],
      ['phone', 'PHONE', 'the phone build'],
      ['pclow', 'PC LOW', 'PC build, Low'],
      ['pchigh', 'PC HIGH', 'PC build, High'],
      ['pcfx', 'PC HIGH + EFFECTS', 'High plus glow and colour, +24 KB'],
      ['pcultra', 'PC ULTRA', 'PC build, Ultra'],
      ['pcmax', 'PC MAX', 'PC build, Max']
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
          if (k !== 'phone') ls.setItem('groundhorny.gfx', { pclow: 'low', pcultra: 'ultra', pcmax: 'max' }[k] || 'high');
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
  /* Clouds near the camera (src/world/cloud-detail.js): which version is drawn, and how much low cloud the flight has. AUTO is what players
     get. A pick shows at once, also in the air, so a level can be compared with the FPS meter on. The full version can be tried on a phone here. */
  {
    const C = SW.cloudDetail,
      ROWS = {
        look: [
          ['auto', 'AUTO'],
          ['old', 'OLD LOOK'],
          ['light', 'LIGHT'],
          ['full', 'FULL']
        ],
        low: [
          ['auto', 'BY THE DAY'],
          ['none', 'NO LOW CLOUD'],
          ['some', 'SOME'],
          ['lots', 'LOTS']
        ]
      },
      KEYS = { look: 'cloudLook', low: 'cloudLow' };
    const draw = () => {
      for (const what of ['look', 'low']) {
        const row = $(what === 'look' ? 'cloudLookPick' : 'cloudLowPick');
        row.innerHTML = '';
        for (const [key, name] of ROWS[what]) {
          const b = document.createElement('button');
          b.className = 'opt';
          b.setAttribute('role', 'radio');
          b.setAttribute('aria-checked', String(C.pick[what] === key));
          b.innerHTML = `<span class="opt-t">${name}</span>`;
          b.addEventListener('click', () => {
            C.pick[what] = key;
            store.set(KEYS[what], key);
            draw();
          });
          row.append(b);
        }
      }
    };
    for (const what of ['look', 'low']) {
      const saved = store.get(KEYS[what]);
      if (ROWS[what].some(r => r[0] === saved)) C.pick[what] = saved;
    }
    draw();
  }
  // Helmet cam buttons (tilt, field of view, forward / back and up / down). Dev only, on the left edge. Each row
  // shows its value from today's setting (SW.helmetTilt, render/camera.js); RESET puts all four back. Camera only, not the flying.
  {
    const box = $('optHelmTilt');
    let el = null;
    const ROWS = [
      ['deg', 'TILT', 2, v => `${v > 0 ? '+' : ''}${v}° ${v > 0 ? 'down' : v < 0 ? 'up' : ''}`, 'down', 'up'],
      ['fov', 'FOV', 2, v => `${v > 0 ? '+' : ''}${v}°`, 'wider', 'narrower'],
      ['fwd', 'FWD', 1, v => `${v > 0 ? '+' : ''}${v} in`, 'forward', 'back'],
      ['up', 'HIGH', 1, v => `${v > 0 ? '+' : ''}${v} in`, 'up', 'down']
    ];
    const show = () => {
      if (el)
        ROWS.forEach(([k, , , f]) => {
          el.querySelector('[data-v=' + k + ']').textContent = f(SW.helmetTilt[k]);
        });
    };
    const set = on => {
      store.set('helmTiltBtns', on ? '1' : '0');
      box.checked = on;
      if (on && !el) {
        el = document.createElement('div');
        el.id = 'helmTilt';
        el.className = 'devOnly';
        el.style.cssText =
          'position:fixed;left:6px;top:30%;z-index:30;display:flex;flex-direction:column;gap:4px;font:600 11px system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.35);padding:5px;border-radius:8px';
        el.innerHTML =
          ROWS.map(
            ([k, n, , , p, m]) =>
              `<div style="display:flex;align-items:center;gap:4px"><button data-k="${k}" data-d="-1" aria-label="Helmet cam ${n} ${m}">−</button><span style="width:74px;text-align:center">${n}<br><b data-v="${k}"></b></span><button data-k="${k}" data-d="1" aria-label="Helmet cam ${n} ${p}">+</button></div>`
          ).join('') + '<button data-reset="1" style="height:26px">RESET</button>';
        el.querySelectorAll('button').forEach(b => {
          b.style.cssText +=
            ';min-width:34px;height:' +
            (b.dataset.reset ? 26 : 34) +
            'px;border-radius:7px;border:0;background:rgba(0,0,0,.5);color:#fff;font-size:15px';
          b.addEventListener('pointerdown', e => {
            e.stopPropagation();
            e.preventDefault();
            if (b.dataset.reset) SW.helmetTilt.reset();
            else {
              const r = ROWS.find(x => x[0] === b.dataset.k);
              SW.helmetTilt.step(+b.dataset.d * r[2], r[0]);
            }
            show();
          });
          b.addEventListener('click', e => e.stopPropagation());
        });
        el.addEventListener('pointerdown', e => e.stopPropagation());
        document.body.appendChild(el);
        show();
      } else if (!on && el) {
        el.remove();
        el = null;
      }
    };
    box.addEventListener('change', () => set(box.checked));
    set(store.get('helmTiltBtns') === '1');
  }
  // starting from the menu / pausing the flight closes the dev screen itself
  $('btnDevFinal2').addEventListener('click', () => {
    scr.hidden = true;
  });
  $('btnDevFinal').addEventListener('click', () => {
    scr.hidden = true;
  });
})();
