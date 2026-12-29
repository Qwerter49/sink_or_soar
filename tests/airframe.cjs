/* The open frame under a single surface wing (src/render/airframe.js): the Falcon shows its crossbar, front tubes, keel and battens, the gliders with an
   undersail only the end of their keel, the other pilots' gliders match yours, nothing pokes through the cloth, and a crash that folds the wing folds the frame with it and
   leaves it whole for the next flight. How the wing flies is not touched (tests/controls.cjs).
   Run: npm run airframe. What it can't show: how it looks (tests/playtest). */
'use strict';
const H = require('./harness.cjs')();
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
function check(what, ok, got) {
  if (!ok) bad++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0');`);

for (const [key, open] of [
  ['falcon', true],
  ['sport', false],
  ['rx', false]
]) {
  H.run(`applyGlider('${key}'); resetRun(); SW.rivals.styleModels();`);
  // (without the open frame only the keel is left: nothing wider than 5 cm)
  const wide = H.run(`(() => { const g = SW.airframe.mesh.geometry; g.computeBoundingBox(); return g.boundingBox.max.x; })()`);
  check(
    `${key}: the open frame ${open ? 'shows' : 'does not show'}`,
    wide > 2 === open && (open || wide < 0.05) && H.run('SW.airframe.single()') === open,
    wide
  );
  check(
    `${key}: and so on the other pilots' gliders`,
    H.run(`SW.rivals.list.every(r => r.mesh.getObjectByName('airframe').geometry === SW.airframe.mesh.geometry)`)
  );
}

H.run(`applyGlider('falcon'); resetRun();`);
// Along every batten and across every bay: the sheet lies over the underside of its sleeve, and nothing is NaN.
const cloth =
  H.run(`(() => { const A = SW.airframe, a = new THREE.Vector3(), b = new THREE.Vector3(); let least = 9, thick = 0, fine = true;
  for (let i = -40; i <= 40; i++) for (let j = 0; j <= 40; j++) { const u = i / 40, c = j / 40; A.cloth(1, u, c, a); A.cloth(-1, u, c, b);
    fine = fine && [a, b].every(p => isFinite(p.x + p.y + p.z)); if (c <= A.sleeveEnd(Math.abs(u))) { least = Math.min(least, a.y - b.y); thick = Math.max(thick, a.y - b.y); } }
  return { least, thick, fine }; })()`);
check('the cloth has a height everywhere', cloth.fine);
check('the sleeve is closed round the front tube, and no thicker than 25 cm', cloth.least > -0.001 && cloth.thick < 0.25, cloth);
const bar = H.run(`(() => { const A = SW.airframe, p = new THREE.Vector3(), q = new THREE.Vector3(); let room = 9;
  for (let t = -0.95; t <= 0.951; t += 0.05) { A.cross(t, p); const u = p.x / 5.3, s = Math.abs(u), z0 = -2.5 + 2.9 * s, c = (p.z - z0) / (0.98 - 0.1 * s - z0);
    room = Math.min(room, A.cloth(c < A.sleeveEnd(s) ? -1 : 1, u, c, q).y - p.y - A.TUBE); }
  return room; })()`);
check('the crossbar hangs clear under the cloth', bar > 0, bar);

// The game's own model (Phone, Low, High): in calm air and with a stalled wing's flutter every point of the frame lies under the sail, none beside it.
H.run(`var under = () => { const A = SW.airframe.mesh.geometry.attributes.position.array, P = sailGeo.attributes.position.array, I = sailGeo.index.array; let over = -9, beside = 0;
  for (let i = 0; i < A.length; i += 3) { const x = A[i], z = A[i + 2]; let y = null;
    for (let k = 0; k < I.length; k += 3) { const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, d = (P[b + 2] - P[c + 2]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 2] - P[c + 2]);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((P[b + 2] - P[c + 2]) * (x - P[c]) + (P[c] - P[b]) * (z - P[c + 2])) / d, v = ((P[c + 2] - P[a + 2]) * (x - P[c]) + (P[a] - P[c]) * (z - P[c + 2])) / d;
      if (u > -1e-6 && v > -1e-6 && u + v < 1 + 1e-6) y = Math.max(y === null ? -9 : y, u * P[a + 1] + v * P[b + 1] + (1 - u - v) * P[c + 1]); }
    if (y !== null) over = Math.max(over, A[i + 1] - y); else if (Math.abs(x) > 0.1) beside++; } // (the keel stands out in front and behind)
  return { over, beside }; };`);
for (const stalled of [false, true]) {
  const u =
    H.run(`(() => { S.stalled = ${stalled}; S.v = 12; const was = SW.gfx.quality; SW.gfx.quality = 'high'; let over = -9, beside = 0;
    for (let k = 0; k < 6; k++) { updatePilot(k * 0.05); const r = under(); over = Math.max(over, r.over); beside = Math.max(beside, r.beside); }
    SW.gfx.quality = was; S.stalled = false; return { over, beside }; })()`);
  check(`the plain sail covers the whole frame${stalled ? ' when it flutters in a stall' : ''}`, u.over < 0 && u.beside === 0, u);
}

// A crash that folds the wing, as hard as it gets
const fold =
  H.run(`(() => { const G = () => SW.airframe.mesh.geometry, whole = G(), before = Float32Array.from(whole.attributes.position.array);
  state = 'flying'; S.pos.y = E.gridH(S.pos.x, S.pos.z) + 2; S.vel.set(0, -22, -30); S.v = 37; S.airT = 20; crashCause = 'ground'; crash(); const tier = S.crashTier, locked = sailLocked;
  for (let i = 0; i < 90; i++) CRASH.step(1 / 60);
  let moved = 0; if (G() !== whole) { const now = G().attributes.position.array; for (let i = 0; i < now.length; i++) moved = Math.max(moved, Math.abs(now[i] - before[i])); }
  const kept = whole.attributes.position.array.every((v, i) => v === before[i]); resetRun(); return { tier, locked, moved, kept, back: G() === whole && !sailLocked }; })()`);
check('a wreck folds the sail', fold.tier === 3 && fold.locked, fold);
check('and the frame with it', fold.moved > 0.5, fold.moved);
check('the next flight has a whole one again', fold.kept && fold.back, fold);
console.log(bad ? `${bad} FAILED` : 'airframe OK');
process.exit(bad ? 1 : 0);
