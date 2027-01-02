/* Lookout's real cliffs away from launch (src/world/worlds/lookout-cliff.js and its lidar data):
     data    the ground you hit has the heights of the lidar, and no strip lies on the hand-made mile round launch
     drawn   the terrain grids stay under the strip, and no rock you see stands in front of or over the rock you hit
     joins   no step in the ground where the strip begins and ends, or along its sides
     woods   no tree stands on a rock face
     fine    the detail laid over the middle grid stands no higher over it than the sun's shadows count on (fineOver in lookout.js)
     lift    a run down the ridge has as much ridge lift as it is tuned for
     deck    every piece of the launch ramp looks up, or it lies striped in its own shadow (quad in site-parts.js)
   Run: npm run cliff. Needs three (npm install). What it can't show is how the rock looks: tests/playtest/look.cjs. */
'use strict';
let bad = 0;
const check = (what, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${got === undefined ? '' : ` (${got})`}`);
};
const H = require('./harness.cjs')();
H.errors.forEach(e => check(`LOAD ERROR ${e}`, false));
H.run(`worldKey = 'lookout'; E.loadWorld('lookout');`);
const r = H.run(`(() => {
  const w = E.world, D = SW.lookoutCliffData, out = { off: 0, over: 0, front: 0, back: 0, n: 0, step: 0, trees: 0, high: 0, launch: 0, fine: 0, lift: {} };
  // data: the lowest and highest ground of every 5th section
  for (const s of [D.s0, D.s1, D.s2]) for (let i = 30; i < s.n - 30; i += 5) {
    const x = s.x0 + i * D.step, h = Array.from(s.h.subarray(i * D.rows, (i + 1) * D.rows), v => 150 + v / 32);
    if (Math.abs(x) < 1850) continue;
    let lo = 1e9, hi = -1e9;
    for (let z = w.rimZ(x) - 700; z < w.rimZ(x) + 400; z++) { const y = w.standing(x, z); if (y < -1e8) continue; lo = Math.min(lo, y); hi = Math.max(hi, y);
      out.over = Math.max(out.over, w.height(x, z) - y); }
    // (the strip's sides fade into the ground around, so its middle points count)
    const mid = h.slice(6, 18), a = Math.min(...mid), b = Math.max(...mid);
    out.off = Math.max(out.off, lo - a, b - hi);
    out.high = Math.max(out.high, b - a);
  }
  for (let x = -1650; x <= 1650; x += 50) for (let z = -900; z <= 900; z += 50) if (w.standing(x, z) > -1e8) out.launch++;
  // fine: sampleH is the middle grid with world.fine over it. Places every 31 m, which fall between the grid's 40 m in every way
  const G = E.siteParts().mid, fine = w.fine;
  w.fine = (x, z, v) => { const h = fine(x, z, v); out.fine = Math.max(out.fine, h - v); return h; };
  for (let x = G.x0; x < G.x1; x += 31) for (let z = G.z0; z < G.z1; z += 31) E.sampleH(x, z);
  w.fine = fine;
  // drawn: every point of the rock that is always there
  E.scene.traverse(m => {
    if (!m.userData.crag || !m.geometry.index) return;
    const P = m.geometry.attributes.position.array, used = new Set(m.geometry.index.array);
    for (const v of used) {
      if (Math.abs(P[v * 3]) < 1700) continue; // (the launch cliff, which has a grid of its own)
      const over = P[v * 3 + 1] - E.groundAt(P[v * 3], P[v * 3 + 2]);
      out.n++;
      if (over > 0.6) out.front++;
      // (the ground 6 m out into the valley. Point Park's east cliff looks the other way: at the town either side will do)
      const out6 = d => E.groundAt(P[v * 3], P[v * 3 + 2] + d) > P[v * 3 + 1] + 1.5;
      if (out6(-6) && (P[v * 3] < 14200 || out6(6))) out.back++;
    }
  });
  // deck: flat pieces of four corners across the ramp
  out.deck = out.upsideDown = 0;
  E.scene.traverse(m => {
    const g = m.isMesh && m.geometry, n = g && g.attributes.normal, p = g && g.attributes.position;
    if (!g || !g.index || g.index.count !== 6 || p.count !== 4 || p.getX(0) !== -p.getX(1) || Math.abs(p.getZ(0) - w.ramp.zEnd) > 30) return;
    out.deck++;
    if (n.getY(0) < 0) out.upsideDown++;
  });
  // joins: the ground along the ridge, a metre at a time, over the ends of each stretch (the launch cliff ends in the woods at 1650 m)
  for (const x0 of [-11998, -6502, -5878, -1700, 1700, 14970, 15252, 15890])
    for (let x = x0 - 90; x < x0 + 90; x++) if (Math.abs(x) > 1652) for (let d = -100; d < 300; d += 20) {
      const z = w.rimZ(x0) - d;
      out.step = Math.max(out.step, Math.abs(E.groundAt(x + 1, z) - E.groundAt(x, z)));
    }
  for (const t of E.siteParts().trees) {
    if (w.standing(t.x, t.z) < -1e8) continue;
    const rise = Math.abs(w.standing(t.x, t.z + 2) - w.standing(t.x, t.z - 2)) / 4;
    if (rise > 1.6 && rise < 100) out.trees++;
  }
  // lift: the best over the brow in a High wind, 40 m up
  setWind(3); wind.dayCross = wind.dayOff = 0;
  const R = SW.ridgeLift.inst.lookout, P = new THREE.Vector3();
  for (const [name, a, b] of [['south-west', -5800, -1800], ['north-east', 1800, 8000]]) {
    let sum = 0, n = 0;
    for (let x = a; x <= b; x += 200) {
      const z = w.rimZ(x);
      let top = -1e9, best = -9;
      for (let q = -300; q < 150; q += 20) top = Math.max(top, w.height(x, z + q));
      for (let d = -60; d <= 400; d += 20) best = Math.max(best, R.lift(P.set(x, top + 40, z - d)));
      sum += best; n++;
    }
    out.lift[name] = sum / n;
  }
  return out;
})()`);
check('the ground has the heights of the lidar', r.off < 1, `at most ${r.off.toFixed(2)} m off`);
check('the tallest wall stands over 60 m', r.high > 60, `${r.high.toFixed(0)} m`);
check('none of it on the mile round launch', r.launch === 0);
check('the terrain grids stay under it', r.over < 0.3, `${r.over.toFixed(2)} m`);
check('no rock is drawn over the rock you hit', r.front < r.n * 0.002, `${r.front} of ${r.n} points`);
check('nor farther than 6 m behind it', r.back < r.n * 0.002, `${r.back} of ${r.n} points`);
check(
  'the fine ground stays within fineOver of the middle grid',
  r.fine > 5 && r.fine < H.run('E.world.fineOver'),
  `${r.fine.toFixed(1)} m`
);
check('every piece of the ramp looks up', r.deck > 10 && r.upsideDown === 0, `${r.upsideDown} of ${r.deck} do not`);
check('no step where the strip ends', r.step < 6, `${r.step.toFixed(1)} m in 1 m`);
check('no tree on a rock face', r.trees < 5, r.trees);
for (const [name, l] of Object.entries(r.lift)) check(`ridge lift ${name} as tuned`, l > 0.85 && l < 1.25, `${l.toFixed(2)} m/s`);
console.log(bad ? `\n${bad} failed` : '\nall good');
process.exit(bad ? 1 : 0);
