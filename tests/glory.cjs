// Pilot's glory test: the rings are where measured ones are, they show only within 1,500 ft of a cloud that your shadow lies on, the wing's shadow
// lies where the sun puts it, and the DEV start 7,500 ft over launch begins on tow at that height and takes your shadow over a cloud
// (src/render/glory.js, src/dev/dev-tools.js).
// Run: node tests/glory.cjs           both sites at once
//      node tests/glory.cjs lookout   one site, with its numbers
// It can't see colours or clouds: tests/playtest/glory.cjs takes pictures.
'use strict';
const site = process.argv[2];
if (!site) {
  const { spawn } = require('child_process');
  let bad = 0;
  for (const s of ['lookout', 'hensons'])
    spawn(process.execPath, [__filename, s], { stdio: 'inherit' }).on('exit', code => {
      if (code) bad = 1;
      process.exitCode = bad;
    });
  return;
}
Date.now = () => 1766600000000; // (a new flight's weather is drawn from the clock: this way every run has the same)
const H = require('./harness.cjs')(undefined, 5, true);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const check = (what, v, lo, hi) => {
  if (v >= lo && v <= hi) return;
  bad++;
  console.error(`${site}: ${what}: ${v}, wanted ${lo} .. ${hi}`);
};

/* 1. The rings. The reddest places lie 24 and 37 degrees, divided by the drops' radius in thousandths of a mm, from the middle (Laven 2005: at each
      wavelength the light comes back brightest at angles that grow with it, so red is outside and blue inside). */
const { TABLE, U } = SW.glory,
  pixels = U.tGloRings.value.image.data,
  places = pixels.length / 4,
  more = i => pixels[i * 4] - pixels[i * 4 + 2], // red over blue
  reddest = [];
for (let i = 3; i < places - 3; i++)
  // (nearer than 10: the red spot in the middle, which the shadow hides)
  if ((i / (places - 1)) * TABLE.angle * TABLE.drops > 10 && more(i) > 20 && more(i) > more(i - 1) && more(i) >= more(i + 1))
    reddest.push((i / (places - 1)) * TABLE.angle);
check('first red ring, degrees x radius', reddest[0] * TABLE.drops, 17, 25);
check('second red ring, degrees x radius', reddest[1] * TABLE.drops, 34, 39);

/* 2. The 7,500 ft start, on days of every wind. */
H.run(`store.set('mode','free'); mode='free'; worldKey='${site}'; if (!E.world || E.world.key !== '${site}') E.loadWorld('${site}');
  // Is the glider's shadow on a grown cloud now? The clouds' puffs as balls; the shadow taken 150 m over their base.
  var onCloud = () => { const s = E.SUN_DIR, k = (S.pos.y - E.world.cloudBase - 150) / s.y, x = S.pos.x - s.x * k, z = S.pos.z - s.z * k, p = new V3();
    return E.puffSets.some(set => { if (set.mat.opacity < 0.3) return false; set.grp.updateWorldMatrix(true, false);
      for (let i = 0; i < set.at.length; i += 4) { p.set(set.at[i], set.at[i + 1], set.at[i + 2]).applyMatrix4(set.grp.matrixWorld);
        if (Math.hypot(p.x - x, p.z - z) < set.at[i + 3] * 0.8) return true; }
      return false; }); };`);
let sum = '';
for (let level = 0; level < 5; level++) {
  const r = H.run(`(() => { store.set('windLevel','${level}'); wind.level = ${level}; startAirborne('l7500');
    const start = E.world.start, ft = (S.pos.y - E.gridH(start.x, start.z)) / 0.3048, tow = SW.tow.on, dt = 1 / 30;
    let met = -1;
    for (let t = 0; t < 90 && met < 0; t += dt) { wind.t += dt; E.update(dt, dt); step(dt); if (onCloud()) met = t; }
    return { ft, tow, met, still: SW.tow.on, state }; })()`);
  check(`wind ${level}: height over launch, ft`, r.ft, 7450, 7550);
  check(`wind ${level}: on tow at the start and still when the shadow meets the cloud`, +(r.tow && r.still && r.state === 'flying'), 1, 1);
  check(`wind ${level}: seconds until the shadow meets a cloud`, r.met, 0, 60);
  sum += ` ${r.met.toFixed(0)}`;
}

/* 3. When it shows. The glider is moved along the sunbeam that ends on a cloud, to m metres from where the cloud begins, or far off to the side. */
H.run(`E.world.lowCloud = null; // (only the big clouds)
  var reach = m => { const R = SW.glory.LOOK.RANGE, was = R[1]; R[1] = 3000; const d = SW.glory.toCloud(); R[1] = was; return d - (m || 0); };
  var move = (m, side = 0) => { S.pos.addScaledVector(E.SUN_DIR, -m); S.pos.x += side; glider.position.copy(S.pos); glider.updateMatrixWorld(true); };
  var showing = () => { state = 'menu'; SW.glory.frame(); state = 'flying'; SW.glory.frame(); return SW.glory.U.uGloEye.value.w; }; // (a break first: then it does not fade in)`);
H.run(`wind.level = 1; startAirborne('l7500');
  for (let i = 0; i < 90 * 30; i++) { if (i % 15 === 0) { move(0); if (reach() < 2000) break; } wind.t += 1 / 30; E.update(1 / 30, 1 / 30); step(1 / 30); }`);
check('cloud down the sunbeam from the start, m', H.run('reach()'), 460, 2000);
check('no glory from the start, high over the clouds', H.run('showing()'), 0, 0);
for (const [ft, lo, hi] of [
  [1600, 0, 0],
  [1300, 0.2, 0.9],
  [1000, 1, 1],
  [400, 1, 1]
])
  check(`glory ${ft} ft from the cloud`, H.run(`move(reach(${ft * 0.3048})); showing()`), lo, hi);

/* 4. The shadow. A sunbeam that passes 3 m right of the hang point and 0.5 m behind it must read as just that 300 m farther on, at any bank; far off
      the shadow is drawn larger, so that it stays LOOK.WIDE to the eye. */
for (const bank of [0, 0.6, -0.8]) {
  const [x, z, w] =
    H.run(`(() => { S.q.setFromEuler(new THREE.Euler(0.1, 0.7, ${bank}, 'YXZ')); glider.quaternion.copy(S.q); showing(); const U = SW.glory.U,
    larger = Math.max(1, U.uGloWing.value.w * SW.glory.LOOK.WIDE * DEG / (2 * SPAN)), p = new V3(3, 0, 0.5).applyQuaternion(glider.quaternion).addScaledVector(E.SUN_DIR, -300);
    return [p.dot(U.uGloX.value) * larger, p.dot(U.uGloZ.value) * larger, U.uGloEye.value.w]; })()`);
  check(`bank ${bank}: across the wing, m`, x, 2.99, 3.01);
  check(`bank ${bank}: along the wing, m`, z, 0.49, 0.51);
  check(`bank ${bank}: the glory shows`, w, 1, 1);
}
check('no glory with the shadow beside every cloud', H.run('for (let i = 0; i < 400 && reach() < 460; i++) move(0, 50); showing()'), 0, 0);
check('no glory under the clouds', H.run('S.pos.y = E.world.cloudBase - 600; move(0); showing()'), 0, 0);
console.log(
  `${site}: reddest rings at ${reddest.map(a => a.toFixed(1)).join(', ')} degrees; the shadow meets a cloud after (s, wind None to Very strong):${sum}`
);
console.log(bad ? `${site}: ${bad} FAILED` : `${site}: glory OK`);
process.exit(bad ? 1 : 0);
