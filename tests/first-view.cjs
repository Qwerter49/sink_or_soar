// On a phone a flight starts before all of its map is built: what the camera sees comes first, the rest in the next seconds (E.completeView in
// src/world/engine-world.js). Nobody may ever see a hole, wherever they look and however fast they turn round.
//   ahead     what the first picture needs is there, and no more: else a launch takes longer
//   turned    looking round at once, every place on the ground has ground drawn over it, painted near launch
//   later     after some seconds all of it is built, and nothing waits any more
// Usage: npm install, then: node tests/first-view.cjs
'use strict';
global.SW_PROFILE = 'phone';
// A clock of its own: 16 ms a frame, and a little for every look at it, so that what has some ms a frame gets them
let clock = 1000;
performance.now = () => (clock += 0.05);
const H = require('./harness.cjs')();
let bad = H.errors.length;
H.errors.forEach(e => console.log('LOAD ERROR', e));
const check = (what, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${what}${got === undefined ? '' : ` (${got})`}`);
};
global.frameGone = () => (clock += 16);
H.run(`
  const tileStats = () => E.siteParts().tiles.stats();

  // How many of the places that the camera sees on the ground have none drawn over them, or no colour yet
  function holesSeen() {
    const view = new THREE.Frustum(), { ground, near, group } = E.siteParts(), at = new THREE.Vector3(), cam = E.camera, drawn = [], map = E.world.tiles, side = map.cell * 32 * 2 ** (map.levels - 1);
    cam.updateMatrixWorld();
    view.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorld.clone().invert()));
    group.children.forEach(o => {
      if (o.matrixAutoUpdate || !o.userData.sys || !o.visible) return; // (the tiles of the ground stand still)
      const { min, max } = o.geometry.boundingBox;
      drawn.push([min.x, min.z, max.x, max.z]);
    });
    const out = { seen: 0, bare: 0, black: 0 };
    for (let d = 20; d < 30000; d *= 1.25) for (let a = 0; a < 360; a += 4) {
      const x = cam.position.x + d * Math.sin(a / 57.3), z = cam.position.z + d * Math.cos(a / 57.3);
      if (x < map.x0 || z < map.z0 || x > map.x0 + map.roots[0] * side || z > map.z0 + map.roots[1] * side) continue;
      if (!view.containsPoint(at.set(x, E.groundAt(x, z), z))) continue;
      out.seen++;
      if (x > near.x0 + 20 && x < near.x1 - 20 && z > near.z0 + 20 && z < near.z1 - 20) {
        const i = Math.round((z - near.z0) / near.sz) * (near.gx + 1) + Math.round((x - near.x0) / near.sx);
        if (!(near.cols[3 * i] + near.cols[3 * i + 1] + near.cols[3 * i + 2] > 0)) out.black++;
      } else if (!drawn.some(([a, b, c, d]) => x >= a && z >= b && x <= c && z <= d)) out.bare++;
    }
    return out;
  }
  function lookFrom(turn, up) {
    const { x, z } = E.world.start, cam = E.camera;
    cam.position.set(x, E.groundAt(x, z) + up, z);
    cam.rotation.set(-0.15, turn, 0, 'YXZ');
    cam.updateMatrixWorld();
  }`);
for (const site of ['lookout', 'hensons', 'hills']) {
  H.run(
    `worldKey = '${site}'; E.loadWorld('${site}'); E.camera.aspect = 844 / 390; E.camera.updateProjectionMatrix(); lookFrom(0, 5); E.completeView()`
  );
  const first = H.run('({ ...tileStats(), ...holesSeen() })');
  check(
    `${site}: the first picture has no hole`,
    first.seen > 100 && !first.bare && !first.black,
    `${first.bare} bare, ${first.black} unpainted of ${first.seen}`
  );
  check(`${site}: only what it needs is built`, first.built < first.cached, `${first.built} of ${first.cached} tiles`);
  H.run('lookFrom(Math.PI, 40)');
  const before = H.run('holesSeen()'),
    turned = H.run('E.completeView(); holesSeen()');
  check(
    `${site}: nor has it after turning round at once`,
    turned.seen > 100 && !turned.bare && !turned.black,
    `${before.bare + before.black} before, ${turned.bare + turned.black} drawn`
  );
  H.run(
    'lookFrom(0, 5); for (let i = 0; i < 4000; i++) { frameGone(); E.update(0.016); if (i % 500 === 499 && tileStats().built >= tileStats().cached) break; }'
  );
  const end = H.run(
    '({ ...tileStats(), paint: E.siteParts().near.cols.filter((v, i, c) => i % 3 === 0 && !(v + c[i + 1] + c[i + 2] > 0)).length })'
  );
  check(
    `${site}: after a while all of it is built`,
    end.built >= end.cached && !end.queued && !end.paint,
    `${end.built} of ${end.cached} tiles, ${end.paint} points unpainted`
  );
}
process.exit(bad ? 1 : 0);
