/* Shared helpers and handles used by every game file: SW.util/SW.engine shortcuts, DOM $, number/time formatters, localStorage wrapper, seeded rand.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: util/util.js, world/engine-world.js, THREE (three.js r128, loaded from index.html).
   Used by: 35 other files (most of the game).
*/
'use strict';
const U = SW.util,
  E = SW.engine,
  { clamp, lerp, lin } = U;
const V3 = THREE.Vector3,
  Q = THREE.Quaternion,
  DEG = Math.PI / 180,
  G = 9.81;
const { scene, camera, renderer, sun, SUN_DIR, skyObj } = E;
const $ = id => document.getElementById(id);
const fmtN = n => Math.round(n).toLocaleString('en-US');
const fmt = t => {
  const m = Math.floor(t / 60),
    s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
};
const store = {
  get(k) {
    try {
      return localStorage.getItem('groundhorny.' + k);
    } catch (e) {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('groundhorny.' + k, String(v));
    } catch (e) {
      /* storage blocked */
    }
  }
};
// Fresh scoreboard: scores set before the sun, sport tasks and comp changes are cleared once on every device.
try {
  if (localStorage.getItem('groundhorny.scoresReset') !== '2026-12-13') {
    Object.keys(localStorage)
      .filter(k => k.startsWith('groundhorny.best.'))
      .forEach(k => localStorage.removeItem(k));
    localStorage.setItem('groundhorny.scoresReset', '2026-12-13');
  }
} catch (e) {
  /* storage blocked */
}
const rand = U.makeRand(99);
