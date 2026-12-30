/* Menu options: invert dive, imperial units (spdF/lenF/spdU/lenU/applyUnits), vario sound toggle.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, render/gforce.js, render/vario.js, util/util.js.
   Used by: 15 other files (most of the game).
*/
'use strict';
let invertPitch = store.get('invert') === '1';
// Invert pull in / push out: flips the pitch of every input (drag, tilt and keys). One setting, shown in the main menu and the pause menu.
['optInvert', 'optInvert2'].forEach(id => {
  $(id).checked = invertPitch;
  $(id).addEventListener('change', e => {
    invertPitch = e.target.checked;
    store.set('invert', invertPitch ? '1' : '0');
    $('optInvert').checked = $('optInvert2').checked = invertPitch;
  });
});
// Controls setting: REALISTIC (default, the layered bar model) or SIMPLISTIC (the original game's input + bar-to-bank / bar-to-pitch law, on the same glider physics).
let ctlMode = store.get('ctl') === 'simple' ? 'simple' : 'real';
const simpleCtl = () => ctlMode === 'simple';
const setCtlMode = m => {
  ctlMode = m === 'simple' ? 'simple' : 'real';
  store.set('ctl', ctlMode);
};
let imperial = store.get('imperial') !== '0'; // imperial unless switched off (imperial on first launch)
const spdF = v => Math.round(imperial ? v * 2.23694 : v * 3.6),
  lenF = m => (imperial ? m * 3.28084 : m),
  spdU = () => (imperial ? 'mph' : 'km/h'),
  lenU = () => (imperial ? 'ft' : 'm'),
  tempWords = f => `${Math.round(imperial ? f : (f - 32) / 1.8)}\u00b0${imperial ? 'F' : 'C'}`; // from °F
// Distances (km or miles) and climb rates (m/s or fpm) follow the units setting too
const distF = m => (imperial ? m / 1609.344 : m / 1000),
  distU = () => (imperial ? 'mi' : 'km'),
  dist1 = m => `${distF(m).toFixed(1)} ${distU()}`,
  vzS = w => (imperial ? `${Math.round(w * 196.85)} fpm` : `${w.toFixed(1)} m/s`);
const applyUnits = () => {
  for (const [id, u] of [
    ['uSpd', spdU()],
    ['uAgl', lenU()],
    ['uAlt', lenU()],
    ['vUnit', imperial ? 'fpm' : 'm/s'],
    ['uWind', spdU()],
    ['uGs', spdU()]
  ]) {
    $(id).textContent = u;
  }
};
$('optImperial').checked = imperial;
applyUnits();
$('optImperial').addEventListener('change', e => {
  imperial = e.target.checked;
  store.set('imperial', imperial ? '1' : '0');
  applyUnits();
  refreshGliderSpec();
  refreshWindSubs();
});
let varioOn = store.get('vario') !== '0';
const syncVario = () => {
  $('optVario').checked = varioOn;
  $('vSnd').textContent = varioOn ? '\u266a' : '\u00d7';
  $('vario').classList.toggle('mute', !varioOn);
  $('vario').setAttribute('aria-pressed', String(varioOn));
};
const setVario = on => {
  varioOn = on;
  store.set('vario', on ? '1' : '0');
  syncVario();
};
$('optVario').addEventListener('change', e => setVario(e.target.checked));
/* The gauge on the HUD: tap it to mute or unmute; hold it to look at the instrument on the bar for as long as the finger is down (helmet cam:
   src/render/vario.js). */
{
  const TAP_MS = 300;
  let since = 0,
    timer = 0;
  $('vario').addEventListener('pointerdown', e => {
    e.stopPropagation();
    since = performance.now();
    clearTimeout(timer);
    timer = setTimeout(() => (SW.vario.held = true), TAP_MS);
  });
  for (const t of ['pointerup', 'pointercancel'])
    window.addEventListener(t, () => {
      if (!since) return;
      clearTimeout(timer);
      if (t === 'pointerup' && performance.now() - since < TAP_MS) setVario(!varioOn);
      since = 0;
      SW.vario.held = false;
    });
}
syncVario();
{
  const ov = $('optVib');
  if (ov) {
    ov.checked = SW.gf ? SW.gf.vibOn : store.get('vib') !== '0';
    ov.addEventListener('change', e => {
      if (SW.gf) SW.gf.setVib(e.target.checked);
      else store.set('vib', e.target.checked ? '1' : '0');
    });
  }
} // g-force vibration (render/gforce.js loads later; both read store 'vib')
