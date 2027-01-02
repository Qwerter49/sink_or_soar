/* Point Park and the town of Lookout Mountain (world/worlds/lookout-point.js, lookout-point-park.js): the ground is the lidar's, the cliffs stand on both
   sides, the houses and trees stand on the ground, and the turnpoint is at the real memorial. Run: node tests/point.cjs.
   Uses: tests/harness.cjs. Used by: tests/sets.json. */
'use strict';
let bad = 0;
const check = (name, ok, more = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more === '' ? '' : ` (${more})`}`);
  if (!ok) bad++;
};
const H = require('./harness.cjs')();
H.errors.forEach(e => check(`LOAD ERROR ${e}`, false));
H.run(`worldKey = 'lookout'; E.loadWorld('lookout');`);
const r = H.run(`(() => {
  const w = E.world, D = SW.pointData, G = D.ground, [A, C] = SW.lookoutPointPark.MEMORIAL,
    off = x => w.rimZ(x) - 90, // (near enough: browC wanders by 8 m)
    out = { off: 0, under: 0, n: 0, high: 0, holes: 0, float: 0, woods: 0 };
  const turn = Object.values(w.xcTasks).flatMap(t => Object.values(t).filter(Array.isArray).flat()).find(p => p && p.name === 'POINT PARK');
  const mem = w.places.point;
  out.memorial = mem && Math.abs(mem.x - A);
  out.turn = turn && Math.hypot(turn.x - mem.x, turn.z - mem.z);
  out.memY = E.groundAt(mem.x, mem.z);
  // the top between the cliffs, from the memorial to the far end of the town: no holes, never under the drawn ground of the map
  for (let x = 14400; x < 15800; x += 20) {
    const z = mem.z;
    for (let d = -40; d <= 40; d += 20) {
      const y = w.standing(x, z + d + (x < 15500 ? 200 : 0));
      out.n++;
      if (y < -1e8) out.holes++;
      else out.under = Math.max(out.under, w.height(x, z + d + (x < 15500 ? 200 : 0)) - y);
    }
  }
  // the east cliff: how far it goes down in 60 m
  for (let x = 14500; x < 15800; x += 50) {
    let best = 0;
    for (let z = mem.z - 200; z < mem.z + 900; z += 4) best = Math.max(best, E.groundAt(x, z) - E.groundAt(x, z + 60));
    out.high += best > 25 ? 1 : 0;
  }
  const trees = E.siteParts().trees.filter(t => t.x > 14300 && t.x < 15950 && w.standing(t.x, t.z) > -1e8);
  out.trees = trees.length;
  for (const t of trees) if (Math.abs(t.y - E.groundAt(t.x, t.z)) > 2.5) out.float++;
  for (const t of trees) if (w.canopy(t.x, t.z) > 0.6) out.woods++;
  return out;
})()`);
check('the memorial stands where it really does', r.memorial < 1, r.memorial);
check('POINT PARK turnpoint is at the memorial', r.turn < 1, r.turn);
check('the ground there is the real 638 m', Math.abs(r.memY - 638.3) < 1.5, r.memY.toFixed(1));
check('no hole in the top', r.holes === 0, `${r.holes} of ${r.n}`);
check("the map's coarse ground stays under it", r.under < 0.3, r.under.toFixed(2));
check('the east cliff stands along the town', r.high > 18, `${r.high} of 26 places`);
check('the town has its trees', r.trees > 3500, r.trees);
check('they stand on the ground', r.float < 20, r.float);
check('and not inside the woods', r.woods < r.trees * 0.05, r.woods);
console.log(bad ? `\n${bad} failed` : '\nall good');
process.exit(bad ? 1 : 0);
