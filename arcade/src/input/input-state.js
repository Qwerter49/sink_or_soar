/* Input state objects: input {roll,pitch}, tilt, touch, second-finger camLook, keys; clearOfLaunch().
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js.
   Used by: input/devices.js, audio/audio.js, app/run-state.js, sim/flight.js, sim/scoring.js, render/camera.js, ui/hud.js,
     ui/scoreboard-ui.js, app/main-loop.js.
*/
'use strict';
/* ---------- Input: tilt, touch, keyboard ---------- */
const input = { roll: 0, pitch: 0 };
// tilt.ok: a reading has come. tilt.levelled: level flight (cRoll, cPitch) was taken from a real reading
// (calibrate in devices.js); a pause and leaving the game clear it, so RESUME takes it anew.
const tilt = { ok: false, levelled: false, roll: 0, pitch: 45, cRoll: 0, cPitch: 45 };
const touch = { active: false, x0: 0, y0: 0, x: 0, y: 0, id: null };
const camLook = { id: null, x0: 0, y0: 0, yaw0: 0, pit0: 0, yaw: 0, pit: 0, yawS: 0, pitS: 0 }; // second finger: look around the glider
const clearOfLaunch = () => (state === 'flying' ? clamp((S.airT - 3) / 3, 0, 1) : 0); // proximity warnings stay off while the glider is still leaving the ramp and cliff
const keys = {};
