/* Hidden dev screen: tap the title 5 times (or ?dev=1) to turn dev mode on/off. Dev items carry .devOnly. (Friends release Phase 1) */
'use strict';
(() => {
  const $ = id => document.getElementById(id), scr = $('devScreen');
  const setDev = on => {
    document.body.classList.toggle('dev', on); store.set('devMode', on ? '1' : '0');
    if (!on) { scr.hidden = true; const b = $('btnAutoWO'); if (b && b.getAttribute('aria-pressed') === 'true') b.dispatchEvent(new MouseEvent('click', { detail: 0 })); }
  };
  const toast = t => { const d = document.createElement('div'); d.id = 'devToast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 1500); };
  const q = /[?&]dev=1\b/.test(location.search);
  setDev(q || store.get('devMode') === '1');
  let taps = [];
  $('gameTitle').addEventListener('click', () => {
    const t = performance.now(); taps = taps.filter(x => t - x < 3000); taps.push(t);
    if (taps.length >= 5) { taps = []; const on = !document.body.classList.contains('dev'); setDev(on); toast(on ? 'Dev mode on' : 'Dev mode off'); }
  });
  const open = from => {
    $('devInfo').textContent = [$('buildTag').textContent, ...['world', 'mode', 'glider', 'quality'].map(k => store.get(k))].filter(Boolean).join(' · ');
    $('btnDevFinal2').hidden = from !== 'menu'; $('btnDevFinal').hidden = from !== 'pause';
    scr.dataset.from = from; $('menu').hidden = true; $('pauseMenu').hidden = true; scr.hidden = false;
  };
  const back = () => { scr.hidden = true; (scr.dataset.from === 'pause' ? $('pauseMenu') : $('menu')).hidden = false; };
  $('btnDev').addEventListener('click', () => open('menu'));
  $('btnDevPause').addEventListener('click', () => open('pause'));
  $('btnDevBack').addEventListener('click', back);
  $('btnDevOff').addEventListener('click', () => { setDev(false); toast('Dev mode off'); back(); });
  // FPS meter (SOS-8, Build 432): dev only. Frame times from its own requestAnimationFrame loop; every 0.5 s shows the 5 s average fps and
  // the 1% low (fps of the slowest 1% of frames), the numbers docs/PERFORMANCE.md asks for. Off: no element, no loop.
  { const box = $('optFps'); let el = null, ts = [], last = 0, shown = 0;
    const tick = t => { if (!el) return; if (last) ts.push(t - last); last = t; if (ts.length > 600) ts.shift();
      if (t - shown > 500 && ts.length > 10) { shown = t; let sum = 0, n = 0; const w = []; for (let i = ts.length - 1; i >= 0 && sum < 5000; i--) { sum += ts[i]; n++; w.push(ts[i]); }
        w.sort((a, b) => b - a); const k = Math.max(1, Math.round(n / 100)), slow = w.slice(0, k).reduce((a, b) => a + b, 0) / k;
        el.textContent = `${(1000 * n / sum).toFixed(0)} FPS · 1% LOW ${(1000 / slow).toFixed(0)}`; }
      requestAnimationFrame(tick); };
    const set = on => { store.set('fpsMeter', on ? '1' : '0'); box.checked = on;
      if (on && !el) { el = document.createElement('div'); el.id = 'fpsMeter'; el.className = 'devOnly'; el.style.cssText = 'position:fixed;left:6px;top:6px;z-index:99;font:600 11px/1.2 system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.45);padding:2px 6px;border-radius:4px;pointer-events:none'; document.body.appendChild(el); ts = []; last = 0; requestAnimationFrame(tick); }
      else if (!on && el) { el.remove(); el = null; } };
    box.addEventListener('change', () => set(box.checked)); set(store.get('fpsMeter') === '1'); }
  // Helmet cam buttons (Jay, Build 438: tilt; Build 455: also field of view, forward / back and up / down). Dev only, on the left edge. Each row
  // shows its value from today's setting (SW.helmetTilt, render/camera.js); RESET puts all four back. Camera only, not the flying.
  { const box = $('optHelmTilt'); let el = null;
    const ROWS = [['deg', 'TILT', 2, v => `${v > 0 ? '+' : ''}${v}° ${v > 0 ? 'down' : v < 0 ? 'up' : ''}`, 'down', 'up'], ['fov', 'FOV', 2, v => `${v > 0 ? '+' : ''}${v}°`, 'wider', 'narrower'],
      ['fwd', 'FWD', 1, v => `${v > 0 ? '+' : ''}${v} in`, 'forward', 'back'], ['up', 'HIGH', 1, v => `${v > 0 ? '+' : ''}${v} in`, 'up', 'down']];
    const show = () => { if (el) ROWS.forEach(([k, , , f]) => { el.querySelector('[data-v=' + k + ']').textContent = f(SW.helmetTilt[k]); }); };
    const set = on => { store.set('helmTiltBtns', on ? '1' : '0'); box.checked = on;
      if (on && !el) { el = document.createElement('div'); el.id = 'helmTilt'; el.className = 'devOnly';
        el.style.cssText = 'position:fixed;left:6px;top:30%;z-index:30;display:flex;flex-direction:column;gap:4px;font:600 11px system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.35);padding:5px;border-radius:8px';
        el.innerHTML = ROWS.map(([k, n, , , p, m]) => `<div style="display:flex;align-items:center;gap:4px"><button data-k="${k}" data-d="-1" aria-label="Helmet cam ${n} ${m}">−</button><span style="width:74px;text-align:center">${n}<br><b data-v="${k}"></b></span><button data-k="${k}" data-d="1" aria-label="Helmet cam ${n} ${p}">+</button></div>`).join('')
          + '<button data-reset="1" style="height:26px">RESET</button>';
        el.querySelectorAll('button').forEach(b => { b.style.cssText += ';min-width:34px;height:' + (b.dataset.reset ? 26 : 34) + 'px;border-radius:7px;border:0;background:rgba(0,0,0,.5);color:#fff;font-size:15px';
          b.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); if (b.dataset.reset) SW.helmetTilt.reset(); else { const r = ROWS.find(x => x[0] === b.dataset.k); SW.helmetTilt.step(+b.dataset.d * r[2], r[0]); } show(); });
          b.addEventListener('click', e => e.stopPropagation()); });
        el.addEventListener('pointerdown', e => e.stopPropagation()); document.body.appendChild(el); show(); }
      else if (!on && el) { el.remove(); el = null; } };
    box.addEventListener('change', () => set(box.checked)); set(store.get('helmTiltBtns') === '1'); }
  // starting from the menu / pausing the flight closes the dev screen itself
  $('btnDevFinal2').addEventListener('click', () => { scr.hidden = true; });
  $('btnDevFinal').addEventListener('click', () => { scr.hidden = true; });
})();
