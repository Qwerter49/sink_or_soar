/* Input state objects: input {roll,pitch}, tilt, touch, second-finger camLook, keys; clearOfLaunch().
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js.
   Used by: 17 other files (most of the game).
*/
'use strict';
/* ---------- Input: tilt, touch, keyboard ---------- */
/* The bar contract. input.pitch > 0 is pull-in (hands back: nose down, faster) and < 0 is push-out
     (hands forward: nose up, slower) on every input path: keys, touch, tilt, two-hand bar, gamepad and twin stick. input.roll > 0 banks right.
     bar.letGo counts down while the bar eases back to trim after a release, so the sim can tell that from a fresh pull-in. */
const input = { roll: 0, pitch: 0, kb: false, asksR: 0 }; // kb: flown on the keyboard (PC). asksR: the roll a controller's stick asks for, which the bar takes a while to reach (0: another input)
const bar = { letGo: 0 };
// tilt.ok: a reading has come. tilt.levelled: level flight (cRoll, cPitch) was taken from a real reading
// (calibrate in devices.js); a pause and leaving the game clear it, so RESUME takes it anew.
// pitchLo, pitchHi: the tips that a lean to the side could have made of this reading (tiltTip in devices.js).
const tilt = { ok: false, levelled: false, roll: 0, pitch: 45, pitchLo: 45, pitchHi: 45, cRoll: 0, cPitch: 45 };
const touch = { active: false, x0: 0, y0: 0, x: 0, y: 0, id: null };
const camLook = { id: null, mouse: false, x0: 0, y0: 0, yaw0: 0, pit0: 0, yaw: 0, pit: 0, yawS: 0, pitS: 0, pad: false }; // look around: mouse drag (PC) or a second finger; yaw/pit are targets about -1..1
const clearOfLaunch = () => (state === 'flying' ? clamp((S.airT - 3) / 3, 0, 1) : 0); // proximity warnings stay off while the glider is still leaving the ramp and cliff
const keys = {};
