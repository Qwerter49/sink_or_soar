/* The Rio map (docs/RIO.md) in Node, on the computer's build and on the phone's: the site builds, the real places are where they belong and as high as
   they are, the sea is sea and the beach is a beach, the ramp falls away in front and no woods stand on it, the slope under the rock carries, and a
   glider flown from the ramp lands on the beach.
   Run: node tests/rio.cjs            both builds, each in a process of its own (the game's scripts load once into a process)
        node tests/rio.cjs --phone    the phone's build only; --computer the computer's
   Ends with code 1 when a check fails. About 10 s.
   Uses: tests/harness.cjs, tests/playtest/pilot-rio.js. */
'use strict';
const { spawn } = require('child_process');

if (!process.argv.includes('--phone') && !process.argv.includes('--computer')) {
  const run = build => new Promise(done => spawn(process.execPath, [__filename, build], { stdio: 'inherit' }).on('exit', done));
  Promise.all(['--computer', '--phone'].map(run)).then(codes => process.exit(codes.some(c => c) ? 1 : 0));
} else {
  const phone = process.argv.includes('--phone');
  global.SW_FEATURES = { rio: true }; // (the map is behind a DEV switch: docs/DEV-ONLY.md)
  if (phone) global.SW_PROFILE = 'phone';
  const H = require('./harness.cjs')(undefined, 1, true),
    PILOT = require('./playtest/pilot-rio.js');
  let bad = H.errors.length;
  H.errors.forEach(e => console.error('LOAD ERROR', e));
  const check = (ok, what) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${phone ? 'phone' : 'computer'}: ${what}`);
    if (!ok) bad++;
  };
  const get = code => JSON.parse(H.run(`JSON.stringify(${code})`));
  check(
    H.run(`readInput = () => {}; store.set('mode', 'free'); mode = 'free'; worldKey = 'rio'; E.loadWorld('rio'); E.world.key`) === 'rio',
    'the world builds'
  );

  // The mountains: as high as the maps say
  for (const p of get(`SW.rio.PLACES.filter(p => p.kind === 'peak').map(p => ({ ...p, h: E.world.height(p.x, p.z) }))`))
    check(Math.abs(p.h - p.y) < 8, `${p.name} is ${p.h.toFixed(0)} m high (really ${p.y})`);
  const top = get(
    `(() => { const C = SW.rio.CHRIST; return [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]].map(([x, z]) => E.world.height(C.x + x, C.z + z)); })()`
  );
  check(Math.max(...top) - Math.min(...top) < 0.1, 'the platform for the statue on Corcovado is level');

  // The skies of the menu: the morning is the map's own light, the other two stand at an hour with the sun low, and only one has the cloud
  const skies = get(`(() => { const out = {}, cloud = () => { let on = 0; E.update(0.02, 0.02);
      E.scene.traverse(m => { if (m.material && m.material.uniforms && m.material.uniforms.uCover && m.visible) on++; }); return on; };
    for (const s of SW.rio.SKIES) { store.set('sky.rio', s.key); const h = E.world.morning;
      out[s.key] = { sky: SW.skyOf('rio'), sun: h ? h.map(x => SW.day.sunAt(x).el) : null, cloud: cloud(), top: SW.rio.MIST_TOP }; }
    mode = 'xc'; out.task = SW.skyOf('rio'); mode = 'free'; store.set('sky.rio', 'day'); return out; })()`),
    low = s => s.sun && s.sun.every(el => el > 2 && el < 12);
  check(
    skies.day.sun === null &&
      skies.day.cloud === 0 &&
      low(skies.sunset) &&
      skies.sunset.cloud === 0 &&
      low(skies.clouds) &&
      skies.clouds.cloud >= 2,
    `three skies: the morning as it was, a sunset with the sun ${skies.sunset.sun.map(x => x.toFixed(0)).join(' to ')} degrees up, a sunrise over ${skies.clouds.cloud} sheets of cloud`
  );
  check(
    skies.clouds.top < 507 - 60 && skies.task === null,
    `the cloud's top (${skies.clouds.top} m) is under the ramp, and a task has no sky to pick`
  );

  // The statue: 30 m on a base of 8 m, its arms 28 m wide, and it looks east
  const statue =
    get(`(() => { const g = SW.rioChrist.figure(); g.computeBoundingBox(); const b = g.boundingBox, C = SW.rio.CHRIST; let solid = 0;
    E.scene.updateMatrixWorld(true);
    const nose = new THREE.Vector3(0, 30, 10); let group = null; E.scene.traverse(m => { if (m.userData.rioChrist) group = m; });
    return { tall: b.max.y - b.min.y, wide: b.max.x - b.min.x, east: group ? group.localToWorld(nose).x - C.x : -1 }; })()`);
  check(
    Math.abs(statue.tall - 38) < 0.6 && Math.abs(statue.wide - 28) < 0.3 && statue.east > 9,
    `the statue is ${statue.tall.toFixed(1)} m high with its base and ${statue.wide.toFixed(1)} m wide, and looks east`
  );

  // The sea and the beach
  const shore =
    get(`(() => { const W = E.world, L = SW.rio.LZ; return { sea: W.landable(L.x, L.z + 200), lagoon: W.landable(7097, -1741), lz: W.height(L.x, L.z),
    open: [[0, 0], [-60, 15], [60, -12], [150, -35]].every(([x, z]) => W.landable(L.x + x, L.z + z)) }; })()`);
  check(!shore.sea && !shore.lagoon, 'nobody lands on the sea or on the lagoon');
  check(shore.open && shore.lz > 1 && shore.lz < 6, `the landing spot is open sand, ${shore.lz.toFixed(1)} m over the sea`);

  // The launch: planks to run down, then a slope that falls away, without woods
  const run =
    get(`(() => { const W = E.world, s = W.start, at = u => { const x = s.x + s.dx * u, z = s.z + s.dz * u; return Math.max(W.height(x, z), W.surface(x, z)); };
    let flat = 1e9, steep = 0, trees = 0;
    for (let u = 0; u + 2 <= s.runLen; u += 2) { const f = (at(u) - at(u + 2)) / 2; flat = Math.min(flat, f); steep = Math.max(steep, f); }
    for (let u = -20; u <= 120; u += 10) trees = Math.max(trees, W.canopy(s.x + s.dx * u, s.z + s.dz * u));
    return { top: at(0), flat, steep, trees, ahead: at(0) - at(s.runLen + 40), far: at(0) - at(s.runLen + 150) }; })()`);
  check(
    run.flat > 0.1 && run.steep < 0.6 && run.trees < 0.3 && run.ahead > 20 && run.far > 60,
    `the run from ${run.top.toFixed(0)} m falls ${run.flat.toFixed(2)} to ${run.steep.toFixed(2)}, then ${run.ahead.toFixed(0)} m at 40 m and ${run.far.toFixed(0)} m at 150 m ahead; woods ${run.trees.toFixed(2)}`
  );

  // The city: solid where the real buildings stand, and nothing of it where you launch, land and come in
  const town =
    get(`(() => { const all = E.siteParts().boxes.filter(b => b.kind === 'building'), L = SW.rio.LZ, near = (x, z, r) => all.filter(b => Math.hypot(b.x - x, b.z - z) < r + b.r).length;
    let over = 0;
    for (let d = 0; d <= 240; d += 20) over += all.filter(b => Math.hypot(b.x - (L.x - 0.985 * d), b.z - (L.z + 0.174 * d)) < 15 + b.r && b.y1 > 4 + d * 0.07).length;
    const hotel = all.find(b => Math.hypot(b.x - 2249, b.z - 1092) < 12);
    return { n: all.length, ramp: near(0, 0, 80), lz: near(L.x, L.z, 45), over, christ: near(SW.rio.CHRIST.x, SW.rio.CHRIST.z, 30), rocinha: near(3148, 60, 400), hotel: hotel ? hotel.y1 - hotel.y0 : 0,
      bad: all.filter(b => !(b.y1 > b.y0) || !(b.hw > 0)).length }; })()`);
  check(
    town.n > (phone ? 9000 : 28000) && !town.bad && town.rocinha > 200 && town.hotel > 100,
    `${town.n} buildings stand, ${town.rocinha} of them in the heart of Rocinha`
  );
  check(
    !town.ramp && !town.lz && !town.over && !town.christ,
    `none at the ramp, on the landing field, in the final or at the statue (${town.ramp} ${town.lz} ${town.over} ${town.christ})`
  );

  // From the ramp to the beach. The phone's build flies one of them: the ground is the same
  for (const [glider, wind] of phone
    ? [['falcon', 1]]
    : [
        ['falcon', 0],
        ['falcon', 1],
        ['falcon', 3],
        ['sport', 2],
        ['rx', 1]
      ]) {
    // prettier-ignore
    H.run(`applyGlider('${glider}'); store.set('windLevel', '${wind}')`);
    const r = PILOT.fly(
      code => H.run(code),
      () => {}
    );
    check(r.ok && r.lowest > 8, `${glider}, wind ${wind}: ${r.text}`);
  }

  // The air: in a medium wind the east side of Pedra da Gávea and Pedra Bonita carries, and no air over the way to the beach sinks hard
  const air =
    get(`(() => { store.set('windLevel', '2'); resetRun(); const lift = SW.rio.air().lift, V = new THREE.Vector3(); let up = 0, n = 0, worst = 0;
    for (let z = -100; z <= 1000; z += 100) { up += lift(V.set(z > 600 ? 50 : -50, 600, z)); n++; }
    for (let k = 0; k <= 1; k += 0.05) worst = Math.min(worst, lift(V.set(706 * k, 520 - 400 * k, 1487 * k)));
    return { up: up / n, worst }; })()`);
  check(
    air.up > 0.9 && air.up < 3 && air.worst > -0.5,
    `wind 2: the slope lifts ${air.up.toFixed(1)} m/s, the worst air on the glide is ${air.worst.toFixed(1)}`
  );
  process.exit(bad ? 1 : 0);
}
