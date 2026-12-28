/* Feet on the ground: measures how far each drawn sole is above the drawn ground (a ray straight down onto the scene's meshes) while
   standing, on the launch run, in the flare, at touchdown and after it, and takes pictures from the side. A sole well below 0 is sunk
   into the ground; a big jump between two lines after touchdown is the pilot jumping.
   Run: xvfb-run -a node feet.cjs <game folder> <picture folder> [lookout | hensons]   (FLARE=2.6 sets the flare height, m)
   Each line: the two soles as "drawn-ground gap / gap to E.groundAt" (m), the hang point's height, the knees' bend and how slack the hang strap is.
   Uses: playtest.cjs, look.cjs. */
'use strict';
const { start } = require('./playtest.cjs'),
  { launch, land, freeFlight, SIDE } = require('./look.cjs');

// The two soles against the ground, as one line of text (see the header).
function measure(P) {
  return P.run(`(() => {
    glider.updateMatrixWorld(true);
    const rc = new THREE.Raycaster(), out = [];
    rc.camera = camera; // (sprites need one)
    if (!LEGS.g.visible) return 'legs hidden';
    for (const l of LEGS.l) {
      const p = new THREE.Vector3();
      l.so.getWorldPosition(p);
      rc.set(new THREE.Vector3(p.x, p.y + 3, p.z), new THREE.Vector3(0, -1, 0));
      rc.far = 8;
      // the ground and the ramp: not the glider itself, sprites, or the flat shadow plane under the glider
      const hit = rc.intersectObjects(scene.children, true).find(h => h.object.visible && h.object.isMesh && !h.object.isSprite &&
        h.object.geometry.type !== 'PlaneGeometry' && !glider.getObjectById(h.object.id));
      const sole = p.y - 0.04; // (the shoe is 0.08 m high)
      out.push((hit ? (sole - hit.point.y).toFixed(3) : 'no hit') + ' / ' + (sole - E.groundAt(p.x, p.z)).toFixed(3));
    }
    return out.join('   ') + '   hang ' + (glider.position.y - E.groundAt(glider.position.x, glider.position.z)).toFixed(2) + ' m   knees ' + PILOT.legs.map(l => (l.kap / DEG).toFixed(0)).join(' ') + ' deg   strap slack ' + PILOT.slack.toFixed(2);
  })()`);
}

(async () => {
  const [root, out, world = 'lookout'] = process.argv.slice(2);
  const P = start({ root, out, saved: { glider: 'falcon', windLevel: 1, world } });
  if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
  P.tick(0.5);
  await freeFlight(P);
  console.log('standing     ' + measure(P));
  P.shot('feet-1-standing', SIDE);
  launch(P, i => {
    if (i % 10 === 0) console.log(('run ' + i).padEnd(13) + measure(P));
    if (i === 20) P.shot('feet-2-run', SIDE);
  });
  P.tick(0.6);
  P.shot('feet-3-off-the-ramp', SIDE);
  P.run('skipToFinal()');
  P.tick(0.5);
  let shotFlare = false;
  const end = land(P, +(process.env.FLARE || 2.6), agl => {
    if (agl < 0.6) console.log(('flare ' + agl.toFixed(2)).padEnd(13) + measure(P));
    if (!shotFlare && P.run('S.fl') > 0.7) {
      shotFlare = true;
      P.shot('feet-4-flare', SIDE);
    }
  });
  console.log('landing: ' + end);
  for (let i = 0; i < 6; i++) {
    console.log(('after ' + i).padEnd(13) + measure(P));
    if (i === 0) P.shot('feet-5-touchdown', SIDE);
    P.tick(0.12);
  }
  P.shot('feet-6-standing-after', SIDE);
})();
