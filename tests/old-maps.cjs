// Flying at another site lets go of the map before it: its shapes must leave the memory, or a long visit fills a phone.
// Usage: npm install, then: node tests/old-maps.cjs
'use strict';
const nextTurn = setImmediate; // (the harness replaces the timers)
require('v8').setFlagsFromString('--expose_gc');
const collect = require('vm').runInNewContext('gc');
const H = require('./harness.cjs')();
const sites = ['lookout', 'hensons', 'lookout', 'hensons'];
const MOST = 0.25; // how much of an old map may stay: what a site's file still names from its last build (about 6 MB; it does not add up)
const maps = [];
// What the shapes of a mesh take (bytes).
function bytes(mesh) {
  const { attributes, index } = mesh.geometry;
  return [...Object.values(attributes), index, mesh.instanceMatrix].reduce(
    (sum, a) => sum + ((a && a.array && a.array.byteLength) || 0),
    0
  );
}
function load(key) {
  H.run(`SW.engine.loadWorld('${key}')`);
  const parts = [];
  H.run('SW.engine.worldGroup').traverse(o => {
    if (o.geometry) parts.push({ name: `${o.type} ${o.geometry.type}`, size: bytes(o), ref: new WeakRef(o) });
  });
  maps.push({ key, parts });
}
const total = parts => parts.reduce((sum, p) => sum + p.size, 0);
(async () => {
  for (const key of sites) {
    load(key);
    await new Promise(done => nextTurn(done));
  }
  collect();
  let bad = 0;
  maps.forEach(({ key, parts }, i) => {
    const played = i === maps.length - 1,
      held = parts.filter(p => p.ref.deref()),
      share = total(held) / total(parts),
      ok = played ? share > 0.99 : share < MOST;
    if (!ok) bad++;
    console.log(
      `${ok ? 'OK  ' : 'FAIL'} map ${i + 1}, ${key}${played ? ', in play' : ''}: ${(total(held) / 1e6).toFixed(1)} of ${(total(parts) / 1e6).toFixed(1)} MB in memory`
    );
  });
  // The map in play still changes its ground with the graphics level.
  const changed = H.run(`(() => {
    const ground = () => { const all = []; SW.engine.worldGroup.traverse(o => o.material && all.push(o.material)); return all; };
    SW.gfx.setQuality('low');
    const low = ground();
    SW.gfx.setQuality('high');
    return ground().filter((m, i) => m !== low[i]).length;
  })()`);
  if (changed < 1) bad++;
  console.log(`${changed < 1 ? 'FAIL' : 'OK  '} High dresses ${changed} parts of the map in play`);
  console.log(bad ? `${bad} failed` : 'all passed');
  process.exit(bad ? 1 : 0);
})();
