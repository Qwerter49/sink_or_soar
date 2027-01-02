/* Ground shadow of the glider, for judging height near the ground. A soft dark delta laid on the ground where the sun
   casts it. High up it is faint, wide and blurry; coming down it darkens, shrinks to the glider's size and sharpens, and it slides in
   toward the glider (the sun is not overhead), touching it at touchdown. Not shown in the menu or while very high.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, app/run-state.js, render/gfx.js, render/ultra/sunlight.js (Max), util/util.js, sim/flight-state.js, render/glider-model.js,
     THREE (three.js r128, loaded from index.html).
   Used by: app/main-loop.js, render/parked-gliders.js.
*/
'use strict';
const gShadow = (() => {
  const mk = blur => {
    // a delta wing planform with soft edges, drawn once per blur level
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    if (g && g.beginPath) {
      if ('filter' in g) g.filter = `blur(${blur}px)`;
      g.fillStyle = '#000';
      g.beginPath();
      g.moveTo(64, 18);
      g.lineTo(122, 96);
      g.lineTo(64, 84);
      g.lineTo(6, 96);
      g.closePath();
      g.fill();
      g.fillRect(60, 84, 8, 22); // the pilot hanging under the bar
    }
    return new THREE.CanvasTexture(cv);
  };
  const sharp = mk(1.5),
    soft = mk(7);
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = map =>
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      map,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6
    });
  const mS = new THREE.Mesh(geo, mat(sharp)),
    mB = new THREE.Mesh(geo, mat(soft)); // a sharp and a blurred copy, cross-faded with height
  for (const m of [mS, mB]) {
    m.renderOrder = 2;
    m.frustumCulled = false;
    scene.add(m);
  }
  // The same shadow for a glider that stands on the ground (render/parked-gliders.js): sharp, at its full strength
  const forParked = () => {
    const m = new THREE.Mesh(geo, mat(sharp));
    m.renderOrder = 2;
    return m;
  };
  return {
    mS,
    mB,
    p: new THREE.Vector3(),
    d: new THREE.Vector3(),
    lean: new THREE.Quaternion(),
    slope: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0),
    forParked,
    dark: 0
  };
})();
const SHADOW_DARK = 0.62, // of a glider on the ground
  SHADOW_LONG = 5.2; // m from nose to tail, for a rig as built
// Where the shadow of a glider with its hang point at `from` falls: into gShadow.p, 8 cm over the ground
function shadowUnder(from) {
  const { p, d } = gShadow;
  d.set(SUN_DIR.x, SUN_DIR.y + 2.6, SUN_DIR.z).normalize(); // a steeper sun than the real one: the shadow stays near the glider, in view
  // follow the sun's ray down from the glider to the ground (two refinements are plenty on these slopes)
  let t = Math.max(0, from.y - E.groundAt(from.x, from.z)) / Math.max(0.2, d.y);
  for (let i = 0; i < 3; i++) {
    p.copy(from).addScaledVector(d, -t);
    const gy = E.groundAt(p.x, p.z);
    t = Math.max(0, t + (p.y - gy) / Math.max(0.2, d.y));
  }
  p.copy(from).addScaledVector(d, -t);
  p.y = E.groundAt(p.x, p.z) + 0.08;
  return p;
}
// How the ground at p leans, over the width of a wing: the shadow lies on a slope, where level it would sink into it on one side
function leanOfGround(p) {
  const { lean, slope, up } = gShadow,
    R = 4; // m
  slope.set(E.groundAt(p.x - R, p.z) - E.groundAt(p.x + R, p.z), 2 * R, E.groundAt(p.x, p.z - R) - E.groundAt(p.x, p.z + R)).normalize();
  return slope.y > 0.8 ? lean.setFromUnitVectors(up, slope) : lean.identity(); // (by a wall or over an edge: level, as it was)
}
function updateGroundShadow() {
  const on = !['menu', 'loading'].includes(state) && !CRASH.fell && !(SW.setupStages && SW.setupStages.hides()) && !(SW.gfx && SW.gfx.quality === 'off');
  const { mS, mB } = gShadow,
    p = shadowUnder(S.pos);
  const h = Math.max(0, S.pos.y - 2.7 - p.y + 0.08); // height of the pilot's feet above the shadow
  const cue = SW.ultra && SW.ultra.max && SW.gfx.shadowsOn ? SW.ultra.sunlight.painted() : 1; // (Max draws the true shadow sharp: this one only fills in for it)
  gShadow.dark = on ? SHADOW_DARK * cue : 0;
  const a = gShadow.dark * U.smooth(90, 3, h),
    sharpK = U.smooth(14, 2, h);
  mS.visible = mB.visible = a > 0.005;
  if (!mS.visible) return;
  axes();
  const yaw = Math.atan2(-_f.x, -_f.z),
    bank = Math.atan2(-_r.y, _u.y),
    grow = 1 + h / 35, // blurrier and bigger the higher you are
    lean = leanOfGround(p);
  const sx = SPAN * 2 * Math.max(0.25, Math.abs(Math.cos(bank))) * grow,
    sz = SHADOW_LONG * rig.scale.z * grow;
  for (const m of [mS, mB]) {
    m.position.copy(p);
    m.rotation.set(0, yaw, 0);
    m.quaternion.premultiply(lean);
    m.scale.set(sx, 1, sz);
  }
  mS.material.opacity = a * sharpK;
  mB.material.opacity = a * (1 - sharpK) * 0.9;
}
