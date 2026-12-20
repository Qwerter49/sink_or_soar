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
  // starting from the menu / pausing the flight closes the dev screen itself
  $('btnDevFinal2').addEventListener('click', () => { scr.hidden = true; });
  $('btnDevFinal').addEventListener('click', () => { scr.hidden = true; });
})();
