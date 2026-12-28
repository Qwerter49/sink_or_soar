/* Max graphics: the shadows of trees and houses farther off. The world's own shadow picture (render/gfx.js) ends about 110 m from you; from there to
   FAR.reach (sunlight.js) this coarse one takes over: 40 cm a pixel, trees as plain lumps.

   Trees, houses and the sun stand still, so a picture stays good while you fly on: a new one is begun when you are STEP m from the middle of the
   last, or when more trees have been planted, and drawn over some frames, A_FRAME things at a time, beside the one that shows. That is why there are
   two (ROOM in sunlight.js). After a jump (a new flight, a cut to somewhere else) the whole picture is drawn at once.
   Higher than HIGH m over the ground nothing within reach is near enough to need it. With the player's SHADOWS on Low or Off there is none
   (render/gfx-options.js).

   To change: STEP, A_FRAME; how far and how soft: FAR and swFarShade in sunlight.js.
   Uses: render/ultra/core.js, sunlight.js (piece, U, ROOM, FAR), forest.js (eachCaster), world/engine-world.js (worldGroup, SUN_DIR, groundAt), THREE.
   Used by: nothing; it registers itself with core.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    V3 = THREE.Vector3,
    M4 = THREE.Matrix4,
    { U, ROOM, FAR, piece } = X.sunlight;
  const REACH = FAR.reach[0],
    STEP = 25, // m
    A_FRAME = 20, // draw calls
    JUMP = 150, // m: farther than this from the middle of the last picture: all at once
    HIGH = 380, // m
    DEEP = 1800, // m along the sun's rays
    LOOK = 0.5, // s between two counts of the trees
    SUN_STEP = Math.cos((0.5 * Math.PI) / 180); // how far the sun may move from one picture to the next: half a degree, its own width
  const thing = () =>
    new THREE.ShaderMaterial({
      vertexShader: `void main() { vec4 p = vec4(position, 1.0);
#ifdef USE_INSTANCING
  p = instanceMatrix * p;
#endif
  gl_Position = projectionMatrix * modelViewMatrix * p; }`,
      fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
      side: THREE.DoubleSide
    });
  const TREES = thing(), // (one for each, or three.js would make its shader again and again)
    HOUSES = thing();
  TREES.name = HOUSES.name = 'max far shade';

  const bag = new THREE.Scene(), // holds what is drawn now, without being its parent
    cam = new THREE.OrthographicCamera(-REACH, REACH, REACH, -REACH, 0, DEEP),
    toRoom = new M4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1),
    shown = new M4(), // from the world to the picture that shows: 0..1
    next = new M4(),
    at = new V3(1e9, 0, 0), // the middle of the last picture begun
    sunThen = new V3(0, 1, 0), // and its sun
    c = new V3(),
    x = new V3(),
    y = new V3(),
    p = new V3(),
    _m = new M4();
  bag.autoUpdate = false;
  cam.matrixAutoUpdate = false;
  cam.updateProjectionMatrix();
  let houses = [], // [{ o, x, z, r }]
    built = -1, // how many things the world had when they were listed
    job = null, // { list: [[object, shape or null]], i }
    side = 0, // which of the two pictures shows
    count = 0, // trees in the last picture begun (as instanced meshes)
    looked = 0;

  function listHouses() {
    houses = [];
    built = E.worldGroup.children.length;
    E.worldGroup.updateMatrixWorld(true);
    E.worldGroup.traverseVisible(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.castShadow) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const b = o.geometry.boundingSphere;
      p.copy(b.center).applyMatrix4(o.matrixWorld);
      houses.push({ o, x: p.x, z: p.z, r: b.radius * o.matrixWorld.getMaxScaleOnAxis() });
    });
  }
  const countTrees = () => {
    let n = 0;
    X.forest.eachCaster(c.x, c.z, REACH, () => n++);
    return n;
  };
  function begin() {
    if (E.worldGroup.children.length !== built) listHouses();
    const list = [];
    X.forest.eachCaster(c.x, c.z, REACH, (im, lumps) => list.push([im, lumps]));
    count = list.length;
    for (const h of houses) if (Math.hypot(h.x - c.x, h.z - c.z) - h.r < REACH) list.push([h.o, null]);
    at.copy(c);
    sunThen.copy(E.SUN_DIR);
    // the sun's view of the ground under the camera, on whole pixels, so that the shadows' edges stay where they are from picture to picture
    const s = E.SUN_DIR,
      px = (2 * REACH) / ROOM.far;
    p.set(c.x, E.groundAt(c.x, c.z), c.z);
    x.set(0, 1, 0).cross(s).normalize();
    y.crossVectors(s, x);
    p.addScaledVector(x, Math.round(p.dot(x) / px) * px - p.dot(x)).addScaledVector(y, Math.round(p.dot(y) / px) * px - p.dot(y));
    cam.matrix.makeBasis(x, y, s).setPosition(p.addScaledVector(s, DEEP / 2));
    cam.matrixWorld.copy(cam.matrix);
    next.copy(cam.matrixWorld).invert().premultiply(cam.projectionMatrix).premultiply(toRoom);
    job = { list, i: 0 };
  }
  function draw(most) {
    const r = E.renderer,
      auto = r.autoClear,
      { list, i } = job,
      to = piece((1 - side) * ROOM.far, 0, ROOM.far, ROOM.far),
      part = list.slice(i, i + most);
    r.autoClear = false;
    r.setRenderTarget(to);
    if (!i) r.clear(false, true, false);
    for (const trees of [true, false]) {
      const now = part.filter(t => !!t[1] === trees);
      if (!now.length) continue;
      const keep = now.map(([o, shape]) => {
        const k = [o, o.geometry, o.count];
        o.updateWorldMatrix(true, false);
        if (shape) {
          o.geometry = shape;
          o.count = o.userData.n || o.count; // (forest.js sets it to 0 behind you)
        }
        return k;
      });
      bag.children = now.map(t => t[0]);
      bag.overrideMaterial = trees ? TREES : HOUSES;
      r.render(bag, cam);
      for (const [o, g, n] of keep) {
        o.geometry = g;
        if (trees) o.count = n;
      }
    }
    bag.children = [];
    r.setRenderTarget(null);
    r.autoClear = auto;
    job.i += most;
    if (job.i < list.length) return;
    job = null;
    side = 1 - side;
    shown.copy(next);
    Object.assign(U.uFarK.value, { x: side * ROOM.far, y: 1, z: FAR.bias / DEEP });
  }
  function reset() {
    job = null;
    at.set(1e9, 0, 0);
    built = -1;
    U.uFarK.value.y = 0;
  }
  X.parts.push({
    set: reset,
    world: reset,
    frame() {
      if (!X.max || !E.world || !E.worldGroup) return;
      c.setFromMatrixPosition(E.camera.matrixWorld);
      if (['off', 'low'].includes(SW.gfxOptions.get('shadows')) || c.y - E.groundAt(c.x, c.z) > HIGH) return reset();
      const gone = Math.hypot(c.x - at.x, c.z - at.z);
      if (gone > JUMP) begin();
      // (the sun moves in a Full day: the picture is drawn again whenever it has gone SUN_STEP on)
      else if (
        !job &&
        (gone > STEP || sunThen.dot(E.SUN_DIR) < SUN_STEP || (X.t0 - looked > LOOK && ((looked = X.t0), countTrees() !== count)))
      )
        begin();
      if (job) draw(gone > JUMP ? 1e9 : A_FRAME);
      if (U.uFarK.value.y) U.uFarS.value.set(_m.multiplyMatrices(shown, E.camera.matrixWorld).elements);
    }
  });
})();
