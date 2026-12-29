/* Menu options: invert dive, imperial units (spdF/lenF/spdU/lenU/applyUnits), vario sound toggle.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js.
   Used by: sim/wind.js, input/devices.js, audio/audio.js, config/gliders.js, ui/hud.js, ui/menus.js.
*/
'use strict';
let invertPitch = store.get('invert') === '1';
$('optInvert').checked = invertPitch;
$('optInvert').addEventListener('change', e => {
  invertPitch = e.target.checked;
  store.set('invert', invertPitch ? '1' : '0');
});
let imperial = store.get('imperial') === '1';
const spdF = v => Math.round(imperial ? v * 2.23694 : v * 3.6),
  lenF = m => (imperial ? m * 3.28084 : m),
  spdU = () => (imperial ? 'mph' : 'km/h'),
  lenU = () => (imperial ? 'ft' : 'm');
const applyUnits = () => {
  for (const [id, u] of [
    ['uSpd', spdU()],
    ['uAgl', lenU()],
    ['uAlt', lenU()],
    ['vUnit', imperial ? 'fpm' : 'm/s'],
    ['uWind', spdU()],
    ['uGs', spdU()]
  ]) {
    const e = $(id);
    if (e) e.textContent = u;
  }
};
$('optImperial').checked = imperial;
applyUnits();
$('optImperial').addEventListener('change', e => {
  imperial = e.target.checked;
  store.set('imperial', imperial ? '1' : '0');
  applyUnits();
  refreshGliderSpec();
  if (typeof refreshWindSubs === 'function') refreshWindSubs();
});
let varioOn = store.get('vario') !== '0';
const syncVario = () => {
  $('optVario').checked = varioOn;
  $('vSnd').textContent = varioOn ? '\u266a' : '\u00d7';
  $('vario').classList.toggle('mute', !varioOn);
};
const setVario = on => {
  varioOn = on;
  store.set('vario', on ? '1' : '0');
  syncVario();
};
$('optVario').addEventListener('change', e => setVario(e.target.checked));
$('vario').addEventListener('pointerdown', e => {
  e.stopPropagation();
  setVario(!varioOn);
}); // tap the gauge to mute or unmute
syncVario();
