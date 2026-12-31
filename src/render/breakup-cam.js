/* The camera when the glider breaks up in the air (sim/breakup.js): it lets go of the tumbling wing and backs off a long way, always upright and without
   turning along, so that the fall is easy on the stomach. Looking around still works. In the helmet cam too: nobody wants to be in there now.
     FAR   m from the glider: falling, under the parachute, on the ground;  EASE_S: s it takes to back off;  HIGH: rad over it
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: util/util.js, sim/breakup.js, sim/flight-state.js, input/input-state.js (camLook), render/camera.js (easeFov), THREE (three.js r128, loaded from index.html).
   Used by: render/camera.js. */
SW.breakupCam = (() => {
  'use strict';
  const FAR = { fall: 52, canopy: 36, down: 22 },
    EASE_S = 2.2,
    HIGH = [14 * DEG, 34 * DEG], // high up, and from LOW m over the ground down, where the trees would stand in the way
    LOW = 25,
    MOST = 70 * DEG, // the highest it goes to see over the trees
    FOV = 55;
  let t = -1, // s since it took over; -1: not on
    az = 0, // the side it films from, fixed
    far = 0,
    high = HIGH[0];
  const aim = new THREE.Vector3(),
    from = new THREE.Vector3(), // where the camera was, from the glider
    fromQ = new THREE.Quaternion(),
    spot = new THREE.Vector3(),
    onWay = new THREE.Vector3();
  const place = el =>
    spot.set(
      aim.x + Math.sin(az + turned()) * far * Math.cos(el),
      aim.y + far * Math.sin(el),
      aim.z + Math.cos(az + turned()) * far * Math.cos(el)
    );
  const turned = () => -(camLook.yawS || 0);
  // Clear of the ground and the trees, there and on the way to the glider
  function free() {
    for (const k of [0, 0.35, 0.65]) {
      onWay.copy(spot).lerp(aim, k);
      if (onWay.y < E.groundAt(onWay.x, onWay.z) + 2 || E.treeClear(onWay) < 4 - 5 * k) return false;
    }
    return true;
  }
  function frame(dt) {
    const down = state !== 'flying',
      open = SW.breakup.open();
    if (t < 0) {
      t = 0;
      from.copy(camera.position).sub(S.pos);
      if (from.length() > FAR.fall) from.setLength(FAR.fall);
      fromQ.copy(camera.quaternion);
      // stay on the side where it is; right behind the pilot's eyes: behind the way they flew
      const flat = Math.hypot(from.x, from.z) > 4 ? from : spot.copy(S.vel).negate();
      az = Math.atan2(flat.x, flat.z || 1e-3);
      far = Math.max(8, from.length());
      high = HIGH[0];
      aim.copy(S.pos);
    }
    t += dt;
    const want = down ? FAR.down : lerp(FAR.fall, FAR.canopy, open);
    far += (want - far) * (1 - Math.exp(-dt * (t < 3 ? 1.6 : 0.8)));
    aim.copy(S.pos);
    aim.y += down ? 0 : 4 * open; // the canopy and the pilot both in the picture
    let el = lerp(...HIGH, SW.util.smooth(4 * LOW, LOW, S.agl));
    while (place(el) && !free() && el < MOST) el += 7 * DEG;
    high += (el - high) * (1 - Math.exp(-dt * 1.5));
    place(clamp(high - (camLook.pitS || 0), 2 * DEG, 80 * DEG));
    spot.y = Math.max(spot.y, E.groundAt(spot.x, spot.z) + 2);
    const k = SW.util.smooth(0, EASE_S, t);
    camera.up.set(0, 1, 0);
    camera.position.copy(from).add(S.pos).lerp(spot, k);
    camera.lookAt(aim);
    if (k < 1) camera.quaternion.copy(fromQ.slerp(camera.quaternion, 1 - Math.exp(-dt * 3.5)));
    easeFov(FOV, dt);
  }
  return {
    frame,
    reset: () => (t = -1)
  };
})();
