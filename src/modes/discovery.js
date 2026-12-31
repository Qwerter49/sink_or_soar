/* Career mode's discovery: places to notice from the air. Flying over one for the first time gives discovery points, and a photo with it in the
   picture pays once (career.js discover, photoPay). The places are the world's `sights` ([{ key, name, x, z, h, r, see, points }], see
   world/worlds/lookout.js): another site joins by having its own. A key is saved with the career: do not change it, and keep it unlike any other site's.
     h       m over the ground that a photo must show
     r       m over the ground from its middle that count as flying over it
     see     m from the camera at the most for a photo of it
     points  discovery points for the first time over it
   The photo is taken with the photo button (modes/clips.js), which a career flight at a site with places has even when RECORDING is off.
   Uses: util/util.js, modes/career.js, ui/hud.js (showFlash), world/engine-world.js, app/run-state.js.
   Used by: app/main-loop.js (step), sim/free-score.js (reset), modes/career.js, modes/clips.js. */
'use strict';
SW.discovery = (() => {
  const FRAME = 0.85, // of the half picture: a place this near its edge is not "in it"
    CLEAR = 20, // steps of the look along the line to a place, for ground in the way
    OVER = 3; // m the ground may stand over that line
  let flown = [], // found on this flight
    paid = []; // photographed on this flight

  // The places of the site you are on, on a career flight
  const sights = () => (SW.career.on() && !(SW.dream && SW.dream.on()) && E.world && E.world.sights) || [];
  const here = () => sights().length > 0;
  function reset() {
    flown = [];
    paid = [];
  }
  function step() {
    if (S.airT <= 0) return;
    const { x, z } = S.pos;
    for (const p of sights()) {
      if (Math.abs(x - p.x) > p.r || Math.abs(z - p.z) > p.r || Math.hypot(x - p.x, z - p.z) > p.r) continue;
      if (!SW.career.discover(p.key, p.points)) continue;
      flown.push(p);
      const more = SW.career.shot(p.key) ? '' : ` · A PHOTO PAYS $${SW.career.PHOTO_PAY}`;
      showFlash(`NEW PLACE: ${p.name.toUpperCase()} +${p.points}${more}`, 'trick');
    }
  }
  function hidden(from, to) {
    for (let i = 1; i < CLEAR; i++) {
      const f = i / CLEAR;
      if (f > 0.92) break; // (the place stands on the ground itself)
      const y = U.lerp(from.y, to.y, f);
      if (E.world.height(U.lerp(from.x, to.x, f), U.lerp(from.z, to.z, f)) > y + OVER) return true;
    }
    return false;
  }
  /* A photo is being taken: the place nearest the middle of it that has not paid yet pays now. Returns the words for it, or '' */
  function photo() {
    if (S.airT <= 0) return '';
    const cam = E.camera,
      v = new V3();
    let best = null,
      off = Infinity;
    cam.updateMatrixWorld();
    for (const p of sights()) {
      if (SW.career.shot(p.key)) continue;
      const at = new V3(p.x, E.world.height(p.x, p.z) + p.h, p.z);
      if (cam.position.distanceTo(at) > p.see) continue;
      v.copy(at).applyMatrix4(cam.matrixWorldInverse);
      if (v.z >= 0) continue; // behind you
      v.applyMatrix4(cam.projectionMatrix);
      const d = Math.hypot(v.x, v.y);
      if (Math.abs(v.x) > FRAME || Math.abs(v.y) > FRAME || d >= off || hidden(cam.position, at)) continue;
      best = p;
      off = d;
    }
    if (!best || !SW.career.photoPay(best.key)) return '';
    paid.push(best);
    return `PHOTO OF ${best.name.toUpperCase()}: $${SW.career.PHOTO_PAY}`;
  }
  // What this flight found, for the results ('' nothing)
  function words() {
    const out = [],
      points = flown.reduce((n, p) => n + p.points, 0);
    if (flown.length) out.push(`New ${flown.length > 1 ? 'places' : 'place'}: ${flown.map(p => p.name).join(', ')}. +${points} discovery.`);
    if (paid.length) out.push(`Photos of ${paid.map(p => p.name).join(', ')}: $${paid.length * SW.career.PHOTO_PAY}.`);
    return out.join(' ');
  }
  return { here, reset, step, photo, words };
})();
