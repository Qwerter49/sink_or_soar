/* The launch cart of an aerotow: the dolly that the glider rides on until it flies. The pilot lies in the harness with the glider's base tube in the
   two cradles and the keel on the post at the back, and holds the two rope loops; when the wing lifts, the cart stays behind.
   A model only: how it rolls and when the glider leaves it is not here.

     SW.towCart.make()   returns a new THREE.Group of the cart. Forward is -z, up is +y, the origin is on the ground under the middle of the cradles.
       userData.cradleY   m over the ground: where the underside of the base tube lies
       userData.keel      { y, z }: the top of the keel post's fork, in the cart's own frame. With cradleY it gives how nose up the glider sits.
       userData.wheels    [front left, front right, rear]: each a group to turn around its x as the cart rolls (rotation.x)
       userData.casters   [front left, front right]: the forks of the front wheels, which swivel (rotation.y)
       userData.setKeel(y)   moves the keel fork up or down its post (carts are set for each glider this way)

   Built like the carts of the flight parks: welded steel tube painted yellow, two castering wheels in front under a wide beam, one wheel at the back.
   To change: the sizes are the constants at the top (m).
   Uses: THREE (three.js r128, loaded from index.html), the global SW.
   Used by: sim/aerotow.js, tests/playtest/tow.cjs. */
(function () {
  'use strict';
  const V3 = THREE.Vector3;
  const WIDE = 2.0, // m: the front beam, wheel to wheel
    BEAM_Y = 0.36, // m over the ground
    CRADLE_X = 0.68, // m from the middle to each cradle: outside the hands, near the corners of the base tube (it is 1.5 m long)
    CRADLE_Y = 0.75, // where the base tube lies
    LONG = 3.05, // m from the front beam back to the rear wheel
    KEEL_Y = 2.25, // the keel fork, as it stands
    WHEEL_R = 0.2,
    R = 0.024; // the frame's tube
  const lambert = color => new THREE.MeshLambertMaterial({ color });
  let MAT = null;
  const materials = () => ({
    frame: lambert(0xe8b820),
    steel: lambert(0x54585e),
    tire: lambert(0x1b1b1d),
    hub: lambert(0xc9ccd0),
    pad: lambert(0x2a2d33), // the foam in the cradles
    rope: lambert(0xd8d2bc)
  });

  const _up = new V3(0, 1, 0);
  function tube(g, a, b, r, mat, sides = 8) {
    const A = new V3(...a),
      B = new V3(...b),
      m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), sides), mat);
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(_up, B.clone().sub(A).normalize());
    g.add(m);
    return m;
  }
  // A wheel that turns around x, in a group of its own at `at`
  function wheel(g, r, wide, at, M) {
    const w = new THREE.Group(),
      tire = new THREE.Mesh(new THREE.TorusGeometry(r - wide / 2, wide / 2, 8, 18), M.tire),
      hub = new THREE.Mesh(new THREE.CylinderGeometry(r - wide, r - wide, wide * 0.8, 14), M.hub);
    tire.rotation.y = Math.PI / 2;
    hub.rotation.z = Math.PI / 2;
    w.add(tire, hub);
    w.position.set(...at);
    g.add(w);
    return w;
  }
  // A caster: a fork that swivels around the upright at its top, with its wheel trailing behind
  function caster(g, x, M) {
    const c = new THREE.Group(),
      TRAIL = 0.12;
    c.position.set(x, BEAM_Y, 0);
    tube(c, [0, 0, 0], [0, -0.06, 0], 0.03, M.steel);
    for (const s of [-1, 1]) tube(c, [s * 0.075, -0.06, 0], [s * 0.075, WHEEL_R - BEAM_Y, TRAIL], 0.012, M.steel, 6);
    tube(c, [-0.075, -0.06, 0], [0.075, -0.06, 0], 0.012, M.steel, 6);
    const w = wheel(c, WHEEL_R, 0.1, [0, WHEEL_R - BEAM_Y, TRAIL], M);
    g.add(c);
    return { fork: c, wheel: w };
  }
  /* A cradle for the base tube: a low saddle on top of its upright, a strip of padding under the tube with a short lip in front and behind. Kept small and
     outside the pilot's hands: it is right under their eyes in the helmet cam. */
  function cradle(g, x, M) {
    const lip = (z, tilt) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 0.05), M.frame);
      m.position.set(x, CRADLE_Y - 0.012, z);
      m.rotation.x = tilt;
      g.add(m);
    };
    tube(g, [x, BEAM_Y, 0], [x, CRADLE_Y - 0.05, 0], R * 0.85, M.frame);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.014, 0.075), M.pad);
    pad.position.set(x, CRADLE_Y - 0.035, 0);
    g.add(pad);
    lip(-0.055, -0.9);
    lip(0.055, 0.9);
    tube(g, [x, BEAM_Y, 0], [x, BEAM_Y + 0.22, 0.3], R * 0.6, M.frame, 6); // its brace, back to the side rail
  }
  // A rope loop for a hand, hanging beside a cradle
  function loop(g, x, M) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 6, 14), M.rope);
    ring.position.set(x, CRADLE_Y - 0.2, 0.02);
    ring.rotation.y = Math.PI / 2;
    g.add(ring);
    tube(g, [x, CRADLE_Y - 0.13, 0.02], [x, CRADLE_Y - 0.06, 0], 0.006, M.rope, 5);
  }

  function make() {
    MAT = MAT || materials();
    const M = MAT,
      g = new THREE.Group();
    g.name = 'towCart';
    tube(g, [-WIDE / 2, BEAM_Y, 0], [WIDE / 2, BEAM_Y, 0], R, M.frame, 10); // the front beam
    const left = caster(g, -WIDE / 2, M),
      right = caster(g, WIDE / 2, M);
    for (const s of [-1, 1]) {
      cradle(g, s * CRADLE_X, M);
      loop(g, s * (CRADLE_X - 0.14), M);
      tube(g, [s * 0.75, BEAM_Y, 0], [0, BEAM_Y - 0.04, LONG - 0.25], R, M.frame, 10); // the two side rails, meeting at the back
    }
    tube(g, [-0.42, BEAM_Y - 0.02, 1.1], [0.42, BEAM_Y - 0.02, 1.1], R * 0.8, M.frame); // a cross tube half way
    // the back: the rear wheel in its fork, and the post with the keel's fork on top
    tube(g, [0, BEAM_Y - 0.04, LONG - 0.25], [0, BEAM_Y - 0.04, LONG - 0.12], R, M.frame);
    for (const s of [-1, 1]) tube(g, [s * 0.07, BEAM_Y - 0.04, LONG - 0.14], [s * 0.07, WHEEL_R, LONG], 0.014, M.steel, 6);
    tube(g, [-0.07, BEAM_Y - 0.04, LONG - 0.14], [0.07, BEAM_Y - 0.04, LONG - 0.14], 0.014, M.steel, 6);
    const rear = wheel(g, WHEEL_R, 0.1, [0, WHEEL_R, LONG], M);
    const POST_Z = LONG - 0.25;
    tube(g, [0, BEAM_Y - 0.04, POST_Z], [0, 1.6, POST_Z], R, M.frame, 10); // the post's outer tube
    tube(g, [0, BEAM_Y, POST_Z - 0.45], [0, 1.4, POST_Z], R * 0.6, M.frame, 6); // its brace
    const fork = new THREE.Group(); // the inner tube that slides in it, pinned at a height, with the padded V on top
    tube(fork, [0, -0.95, 0], [0, -0.05, 0], R * 0.7, M.steel);
    for (const s of [-1, 1]) tube(fork, [0, -0.06, 0], [s * 0.09, 0.07, 0], 0.02, M.pad, 6);
    fork.position.set(0, KEEL_Y, POST_Z);
    g.add(fork);
    const keel = { y: KEEL_Y - 0.03, z: POST_Z };
    Object.assign(g.userData, {
      cradleY: CRADLE_Y,
      keel,
      wheels: [left.wheel, right.wheel, rear],
      casters: [left.fork, right.fork],
      setKeel: y => {
        fork.position.y = y + 0.03;
        keel.y = y;
      }
    });
    return g;
  }

  SW.towCart = { make };
})();
