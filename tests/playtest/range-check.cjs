/* Checks the Cloud Peak range (src/world/worlds/range.js) in Node, without a browser: what Golden Hour relies on, and what a flight relies on.
   Run: node tests/playtest/range-check.cjs        (ends with code 1 when a check fails)
   It prints: the course's line (how fast it moves sideways, the stages), how well golden.rimZ and rimY match the ground that was built, how
   long one height takes, how the built world's ground and tree tops answer (E.groundAt, E.treeClear), and the `golden` entry itself.
   Uses: tests/harness.cjs (the whole game in Node, with stand-ins for the browser). */
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const root = path.join(__dirname, '../..'),
  H = require('../harness.cjs')(root, 1, true);
if (!H.run('!!SW.worlds.range')) vm.runInThisContext(fs.readFileSync(path.join(root, 'src/world/worlds/range.js'), 'utf8'), { filename: 'range.js' });
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const check = (what, ok, more = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${more ? ': ' + more : ''}`);
  if (!ok) bad++;
};
const W = H.run('SW.worlds.range'),
  G = W.golden,
  h = W.height;

// 1. The line
let most = 0,
  mostAt = 0;
for (let x = G.from; x <= G.to - 250; x += 10) {
  const d = Math.abs(G.rimZ(x + 250) - G.rimZ(x));
  if (d > most) {
    most = d;
    mostAt = x;
  }
}
check('the rim line moves under 300 m sideways in 250 m', most < 300, `${most.toFixed(0)} m at x = ${mostAt}`);
check('the classic lists pass the range by', !Object.keys(H.run('SW.worlds')).includes('range') && W.hidden === true);

// 2. rimZ and rimY against the ground: the lip is where the ground has dropped 12 m under the rim's height, looking out from behind the line
let worstY = 0,
  worstZ = 0,
  sumZ = 0,
  count = 0,
  worstYAt = 0,
  worstZAt = 0;
for (let x = G.from; x <= G.to; x += 25) {
  const z0 = G.rimZ(x);
  let top = -1e9;
  for (let back = 0; back <= 60; back += 5) top = Math.max(top, h(x, z0 + back));
  // (the course builder's own measure: the highest ground from the line to 60 m behind it)
  let lip = null;
  for (let z = z0 + 120; z >= z0 - 40; z -= 1)
    if (h(x, z) < G.rimY(x) - 12) {
      lip = z;
      break;
    }
  const dy = Math.abs(top - G.rimY(x)),
    dz = lip === null ? 999 : Math.abs(lip - z0);
  if (dy > worstY) {
    worstY = dy;
    worstYAt = x;
  }
  if (dz > worstZ) {
    worstZ = dz;
    worstZAt = x;
  }
  sumZ += dz;
  count++;
}
check('rimY is the built rim, within 20 m', worstY < 20, `worst ${worstY.toFixed(1)} m at x = ${worstYAt}`);
console.log(`     the lip lies ${(sumZ / count).toFixed(1)} m behind rimZ on average, ${worstZ.toFixed(0)} m at most (x = ${worstZAt}): the line is that of the buttresses`);

// 3. The long profile, every 1 km
console.log('     x      rimZ   rimY  floor  face  cliff');
for (let x = 0; x <= 16000; x += 1000) {
  const z = G.rimZ(x);
  let floor = 1e9;
  for (let out = 600; out <= 2200; out += 50) floor = Math.min(floor, h(x, z - out));
  const foot = h(x, z - 80);
  console.log(
    `  ${String(x).padStart(6)} ${G.rimZ(x).toFixed(0).padStart(6)} ${G.rimY(x).toFixed(0).padStart(6)} ${floor.toFixed(0).padStart(6)} ${(G.rimY(x) - floor).toFixed(0).padStart(5)} ${(G.rimY(x) - foot).toFixed(0).padStart(6)}`
  );
}
const F = G.finish;
check('the summit is the highest ground', Math.abs(h(F.x, F.z) - F.y) < 6 && F.y > 1880 && F.y < 1920, `${h(F.x, F.z).toFixed(1)} m at (${F.x}, ${F.z})`);
let higher = 0;
for (let x = -2000; x <= 20000; x += 100) for (let z = -8000; z <= 4000; z += 100) if (h(x, z) > F.y + 1) higher++;
check('nothing is higher than the summit', higher === 0 && F.y < W.maxH, `${higher} points`);

// 4. Speed
{
  const n = 2e6;
  let s = 0;
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < n; i++) s += h(((i * 7919) % 18000) - 1000 + (i % 7) * 0.37, ((i * 104729) % 9000) - 6500);
  const ns = Number(process.hrtime.bigint() - t0) / n;
  check('one height takes under 400 ns', ns < 400, `${ns.toFixed(0)} ns (sum ${s.toFixed(0)})`);
}

// 5. The built world: the ground you hit is the ground that is drawn, and the tree tops are solid
{
  const t0 = Date.now();
  H.run("worldKey = 'range'; E.loadWorld('range'); E.setMode('free'); resetRun();");
  console.log(`     built in ${Date.now() - t0} ms (in Node, without the graphics)`);
  const E = H.run('E');
  // (the pictures' own test, a ray onto the drawn meshes, is in range-views.cjs; here: the engine asks the world, and the 40 m grid is not used)
  let worst = 0,
    at = '';
  for (let i = 0; i < 4000; i++) {
    const x = ((i * 7919) % 17000) - 500 + 0.3,
      z = G.rimZ(x) + ((i * 104729) % 2400) - 1800 + 0.7,
      d = Math.max(Math.abs(E.groundAt(x, z) - h(x, z)), Math.abs(E.sampleH(Math.round(x / 10) * 10, Math.round(z / 10) * 10) - E.groundAt(Math.round(x / 10) * 10, Math.round(z / 10) * 10)));
    if (x > W.near.x0 && x < W.near.x1 && z > W.near.z0 && z < W.near.z1) continue; // (the near ground is a grid of its own)
    if (d > worst) {
      worst = d;
      at = `${x.toFixed(0)}, ${z.toFixed(0)}`;
    }
  }
  check('E.groundAt is the world\'s height, and the drawn points lie on it', worst < 0.01, `worst ${worst.toFixed(3)} m at (${at})`);
  // over the woods of stage 1's top: clear above the canopy, inside it below
  const V = H.run('THREE.Vector3');
  let woods = null;
  for (let x = 900; x < 1800 && !woods; x += 37) {
    const z = G.rimZ(x) + 140;
    if (W.canopy(x, z) > 0.9) woods = { x, z };
  }
  check('there are woods on the first stage', !!woods);
  if (woods) {
    const g = E.groundAt(woods.x, woods.z),
      above = E.treeClear(new V(woods.x, g + 40, woods.z)),
      inside = E.treeClear(new V(woods.x, g + 3, woods.z));
    check('E.treeClear: clear 40 m over the woods, not 3 m over the ground in them', above > 15 && inside < 2, `${above.toFixed(1)} m and ${inside.toFixed(1)} m`);
  }
  const rockX = 2000,
    rockZ = G.rimZ(rockX) - 20;
  check('no woods on the cliff', W.canopy(rockX, rockZ) === 0);
  const P = { x: 1000, y: G.rimY(1000) + 30, z: G.rimZ(1000) - 40 };
  H.run("store.set('windLevel', '2'); resetRun();");
  const up = H.run(`E.liftAt(new THREE.Vector3(${P.x}, ${P.y}, ${P.z}), 0)`);
  console.log(`     ridge lift 40 m out and 30 m over the rim at x = 1000, High wind: ${typeof up === 'number' ? up.toFixed(2) : up} m/s`);
}

// 6. The entry for Golden Hour
console.log('\ngolden = ' + JSON.stringify({ ...G, path: `[${G.path.length} points, from ${JSON.stringify(G.path[0])} to ${JSON.stringify(G.path[G.path.length - 1])}]` }, (k, v) => (typeof v === 'function' ? 'function' : typeof v === 'number' ? +v.toFixed(4) : v), 1));
console.log(`start ${JSON.stringify(W.start)} at ${h(W.start.x, W.start.z).toFixed(0)} m, lz ${JSON.stringify(W.lz)} at ${h(W.lz.x, W.lz.z).toFixed(0)} m`);
process.exit(bad ? 1 : 0);
