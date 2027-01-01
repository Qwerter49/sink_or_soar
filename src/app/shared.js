/* Shared helpers and handles used by every game file: SW.util/SW.engine shortcuts, DOM $, number/time formatters, localStorage wrapper, seeded rand.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: util/util.js, services/save-room.js, world/engine-world.js, THREE (three.js r128, loaded from index.html).
   Used by: 35 other files (most of the game).   Short names every file uses: U = SW.util (maths and noise), E = SW.engine (the world: ground height, lift, scene), clamp / lerp / lin,
   V3 / Q (three.js vector and quaternion), DEG (degrees to radians: write 30 * DEG), G (gravity, 9.81 m/s2). Defined elsewhere:
   S (the flight state, sim/flight-state.js), GL (the glider being flown, config/gliders.js), state (the game state, app/run-state.js).
*/
'use strict';
const U = SW.util,
  E = SW.engine,
  { clamp, lerp, lin } = U;
const V3 = THREE.Vector3,
  Q = THREE.Quaternion,
  DEG = Math.PI / 180,
  G = 9.81;
const { scene, camera, sun, SUN_DIR, skyObj } = E;
const $ = id => document.getElementById(id);
const fmtN = n => Math.round(n).toLocaleString('en-US');
const fmt = t => {
  const m = Math.floor(t / 60),
    s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
};
const unsaved = new Map(); // saves that found no room (services/save-room.js): they count until the page closes
const store = {
  get(k) {
    if (unsaved.has(k)) return unsaved.get(k);
    try {
      return localStorage.getItem('groundhorny.' + k);
    } catch (e) {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('groundhorny.' + k, String(v));
      unsaved.delete(k);
    } catch (e) {
      // (otherwise storage is blocked, and nothing is saved at all)
      if (SW.saveRoom.make('groundhorny.' + k, String(v), e)) unsaved.delete(k);
      else if (SW.saveRoom.full(e)) unsaved.set(k, String(v));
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
