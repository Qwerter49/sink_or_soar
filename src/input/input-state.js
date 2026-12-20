/* Input state objects: input {roll,pitch}, tilt, touch, second-finger camLook, keys; clearOfLaunch().
   Game script part 4/20: all game parts share ONE global scope and must load in the order listed in index.html. */
'use strict';
  /* ---------- Input: tilt, touch, keyboard ---------- */
  const input = { roll: 0, pitch: 0, kb: false }; // kb: flown on the keyboard (PC)
  const tilt = { ok: false, roll: 0, pitch: 45, cRoll: 0, cPitch: 45 };
  const touch = { active: false, x0: 0, y0: 0, x: 0, y: 0, id: null };
  const camLook = { id: null, mouse: false, x0: 0, y0: 0, yaw0: 0, pit0: 0, yaw: 0, pit: 0, yawS: 0, pitS: 0 }; // look around: mouse drag (PC) or a second finger; yaw/pit are targets about -1..1
  const clearOfLaunch = () => state === 'flying' ? clamp((S.airT - 3) / 3, 0, 1) : 0; // proximity warnings stay off while the glider is still leaving the ramp and cliff
  const keys = {};
