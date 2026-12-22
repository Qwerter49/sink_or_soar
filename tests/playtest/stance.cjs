/* Standing on launch: for each glider and wind, the glider's pitch (deg, + = nose up) and where the nose tip sits in the helmet cam,
   measured as the angle from the pilot's eye up to the tip of the nose against the horizon (+ = above the horizon). Also the pitch at the
   start of the run and just before the lip, so a change to the stance can be checked for a snap.
   Run: xvfb-run -a node stance.cjs <game folder> <picture folder> [lookout | hensons] [pictures]
   With 'pictures', a side picture, a chase cam picture and a helmet cam picture of the stance are saved for the Falcon in each wind.
   Uses: playtest.cjs, look.cjs. */
'use strict';
const { start } = require('./playtest.cjs'),
  { launch } = require('./look.cjs');
const [root, out, world = 'lookout', pics] = process.argv.slice(2);
const P = start({ root, out, saved: { glider: 'falcon', windLevel: 0, world, cam: 'helmet' } });
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
P.tick(0.5);
P.run("menuPage('home')");
const STAND_SIDE = { at: [8, 0.5, -0.5], look: [0, -1, -0.5], fov: 40 }; // (further out than look.cjs's SIDE: the ramp's rails hide a close view)
const WN = ['none', 'weak', 'medium', 'high', 'very strong'];
// The glider's pitch, and the eye-to-nose-tip angle (the tip = the point of the drawn glider furthest ahead).
const measure = () =>
  P.run(`(() => {
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(S.q), ahead = f.clone().setY(0).normalize();
    glider.updateMatrixWorld(true);
    const v = new THREE.Vector3(), tip = new THREE.Vector3();
    let best = -1e9;
    glider.traverse(o => {
      if (!o.isMesh || !o.visible || !o.geometry || !o.geometry.attributes.position) return;
      const a = o.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld);
        const d = v.dot(ahead);
        if (d > best) { best = d; tip.copy(v); }
      }
    });
    const eye = SW.engine.camera.position, dx = tip.clone().sub(eye);
    return [Math.asin(f.y) / DEG, Math.atan2(dx.y, Math.hypot(dx.x, dx.z)) / DEG];
  })()`);
const pitchNow = () => P.run('(() => { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(S.q); return Math.asin(f.y) / DEG; })()');
console.log(
  world +
    ': glider, wind | pitch standing, eye to nose tip standing (helmet cam, chase cam) | pitch at run start, 0.5 s in, just before the lip'
);
for (const g of ['falcon', 'sport', 'rx'])
  for (const w of [0, 1, 2, 3, 4]) {
    P.run(
      `store.set('windLevel', '${w}'); applyGlider('${g}'); mode = 'free'; E.setMode('free'); menu.hidden = true; result.hidden = true; beginCountdown();`
    );
    P.tick(1.5);
    const [pitch, tipA] = measure(),
      name = `stance-${world}-${WN[w].replace(' ', '-')}`;
    if (pics && g === 'falcon') P.shot(name + '-helmet');
    P.run("camMode = 'chase'");
    P.tick(0.5);
    const tipC = measure()[1];
    if (pics && g === 'falcon') {
      P.shot(name + '-chase');
      P.shot(name + '-side', STAND_SIDE);
    }
    P.run("camMode = 'helmet'");
    // The run, flown with the keys as a player does (look.cjs launch()): pitch on the first frame, half a second in and on the last frame.
    let p0 = null,
      p1 = null,
      pl = null;
    launch(P, i => {
      pl = pitchNow();
      if (i === 0) p0 = pl;
      if (i === 30) p1 = pl;
    });
    console.log(
      [g, WN[w]].join(' ').padEnd(18),
      '|',
      pitch.toFixed(1),
      tipA.toFixed(1),
      tipC.toFixed(1),
      '|',
      ...[p0, p1, pl].map(a => (a == null ? '-' : a.toFixed(1))),
      P.run('state')
    );
  }
