/* The aerotow's models in the game's own light: the tow plane (src/render/tow-plane.js) and the launch cart (src/render/tow-cart.js), standing in
   Lookout's landing field by the north pavilion, the glider on the cart behind the plane, and the plane in the air.
   Run: xvfb-run -a node tow.cjs <game folder> <picture folder> [high | ultra]   (set up: PLAYTEST.md)
   Uses: playtest.cjs, look.cjs. The two model files are loaded here, so this works before index.html lists them. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm'),
  { start } = require('./playtest.cjs'),
  { launch, freeFlight } = require('./look.cjs');
const [root, out = '/tmp/tow', level = 'high'] = process.argv.slice(2);

(async () => {
  const P = start({ root, out, width: 1280, height: 720, gfx: 'full', level, saved: { glider: 'sport', windLevel: 0, world: 'lookout' } });
  if (P.errors.length) throw new Error(P.errors.join('\n'));
  for (const f of ['tow-plane.js', 'tow-cart.js'])
    if (!P.run('SW.' + (f === 'tow-plane.js' ? 'towPlane' : 'towCart')))
      vm.runInThisContext(fs.readFileSync(path.join(root, 'src/render', f), 'utf8'));
  await freeFlight(P, 'Sport 3');
  console.log(launch(P));
  P.tick(3);
  P.down('Space');
  P.up('Space');
  P.tick(4);
  // The field: the plane 14 m from the north pavilion, facing down the field; the cart 60 m of rope behind it... shown at 12 m here, to fit a picture
  P.run(`(() => {
    const [n, s] = E.world.places.gazebos, d = new THREE.Vector3(s.x - n.x, 0, s.z - n.z).normalize(), yaw = Math.atan2(-d.x, -d.z);
    const at = m => { const x = n.x + d.x * m, z = n.z + d.z * m; return new THREE.Vector3(x, E.groundAt(x, z), z); };
    const T = (globalThis.TOWPIC = { d, yaw, at });
    const plane = (T.plane = SW.towPlane.make()); plane.position.copy(at(40)); plane.rotation.set(SW.towPlane.GROUND_PITCH, yaw, 0, 'YXZ'); scene.add(plane);
    const cart = (T.cart = SW.towCart.make()); cart.position.copy(at(26)); cart.rotation.y = yaw; scene.add(cart);
    const alone = (T.alone = SW.towCart.make()); alone.position.copy(at(26)).addScaledVector(new THREE.Vector3(-d.z, 0, d.x), 7); alone.rotation.y = yaw + 0.5; scene.add(alone);
    // the glider on the cart: its base tube in the cradles, its keel on the fork
    const k = glider.scale, base = { y: (CORNERS.BL.y - 0.03) * k.y, z: CORNERS.BL.z * k.z }, keel = { y: -0.075 * k.y, z: SW.wing.keelEnd(GL.key) * k.z };
    const long = Math.hypot(keel.y - base.y, keel.z - base.z), rise = cart.userData.keel.y - cart.userData.cradleY;
    const noseUp = Math.atan2(keel.y - base.y, keel.z - base.z) - Math.asin(rise / long);
    const up = -(base.y * Math.cos(noseUp) - base.z * Math.sin(noseUp)), back = -(base.y * Math.sin(noseUp) + base.z * Math.cos(noseUp));
    T.hang = cart.position.clone().addScaledVector(d, -back); T.hang.y += cart.userData.cradleY + up;
    T.q = new THREE.Quaternion().setFromEuler(new THREE.Euler(noseUp, yaw, 0, 'YXZ'));
    T.noseUp = noseUp;
    // the rope, from the bridle to the pilot's shoulders
    const a = plane.localToWorld(plane.userData.towPoint.clone()), b = T.hang.clone(); b.y -= 1.15; b.addScaledVector(d, 0.6);
    const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: 0xffffff })); scene.add(rope);
  })()`);
  const put = () => P.run('glider.position.copy(TOWPIC.hang); glider.quaternion.copy(TOWPIC.q); glider.updateMatrixWorld(true)');
  console.log('nose up on the cart, deg:', (P.run('TOWPIC.noseUp') * 180) / Math.PI);
  const o = n => P.run('TOWPIC.' + n);
  put();
  P.shot('plane-front', { object: o('plane'), at: [-5.5, 2.4, 7], look: [0, 1.3, 0.5], fov: 40 });
  P.shot('plane-side', { object: o('plane'), at: [-11, 1.6, -0.6], look: [0, 1.3, -0.6], fov: 34 });
  P.shot('plane-rear', { object: o('plane'), at: [4.5, 2.6, -8], look: [0, 1.2, -1], fov: 40 });
  P.shot('plane-above', { object: o('plane'), at: [-3, 11, 2], look: [0, 1, -0.5], fov: 50 });
  P.shot('plane-pilot', { object: o('plane'), at: [-2.6, 1.9, 3.4], look: [0, 1.5, 1.2], fov: 36 });
  P.shot('cart', { object: o('alone'), at: [-3.2, 1.9, 3.6], look: [0, 0.6, -1.2], fov: 40 });
  P.shot('cart-glider', { object: o('cart'), at: [-6, 2.2, 5.5], look: [0, 1.1, -0.8], fov: 44 });
  P.shot('cart-glider-side', { object: o('cart'), at: [-7.5, 1.3, -1], look: [0, 1.1, -1], fov: 36 });
  P.shot('lineup', { object: o('cart'), at: [-9, 3.2, -9], look: [0, 1.2, 8], fov: 46 });
  P.shot('pilot-view', { object: o('cart'), at: [0, 1.25, -0.3], look: [0, 1.6, 12], fov: 62 });
  // in the air: level, the propeller a blur, the pilot's arm up for the wave
  P.run(
    `(() => { const T = TOWPIC, p = T.plane; p.position.y += 300; p.rotation.set(0.06, T.yaw, -0.18, 'YXZ'); p.userData.arm.rotation.z = -2.4; p.userData.arm.rotation.x = -0.4; })()`
  );
  P.shot('air', { object: o('plane'), at: [-5, 1.2, -9], look: [0, 1.5, 0], fov: 38 });
  P.shot('air-front', { object: o('plane'), at: [4, -0.5, 8], look: [0, 1.5, 0], fov: 38 });
  process.exit();
})().catch(e => {
  console.error(e.stack || e);
  process.exit(1);
});
