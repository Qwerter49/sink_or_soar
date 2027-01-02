/* Every map that the map maker made (docs/MAP-MAKER.md) in Node, on the computer's build and on the phone's, without a word about any one of them: each site builds, its launch falls
   away in front of the pilot, its fields are level and open, the wind stands on the slope and lifts, and a glider gets from the launch down to the field. A new map is tested by being in
   src/world/worlds/made/.
   Run: node tests/made.cjs [map] [--phone | --computer]    each build in a process of its own (the game's scripts load once into a process)
   Ends with code 1 when a check fails.
   Uses: tests/harness.cjs, tests/playtest/pilot-dolomites.js. */
'use strict';
const { spawn } = require('child_process'),
  fs = require('fs'),
  path = require('path');
const words = process.argv.slice(2),
  named = words.filter(w => !w.startsWith('--')),
  maps = fs
    .readdirSync(path.join(__dirname, '../src/world/worlds/made'))
    .filter(f => f.endsWith('.js') && !f.endsWith('-data.js'))
    .map(f => f.slice(0, -3))
    .filter(m => !named.length || named.includes(m));

if (!words.includes('--phone') && !words.includes('--computer')) {
  const run = (...args) => new Promise(done => spawn(process.execPath, [__filename, ...args], { stdio: 'inherit' }).on('exit', done));
  Promise.all(maps.flatMap(m => [run(m, '--computer'), run(m, '--phone')])).then(codes => process.exit(codes.some(c => c) ? 1 : 0));
} else {
  const phone = words.includes('--phone');
  global.SW_FEATURES = Object.fromEntries(maps.map(m => [m, true])); // (each map has a DEV switch of its own name: docs/DEV-ONLY.md)
  if (phone) global.SW_PROFILE = 'phone';
  const H = require('./harness.cjs')(undefined, 1, true),
    PILOT = require('./playtest/pilot-dolomites.js');
  let bad = H.errors.length;
  H.errors.forEach(e => console.error('LOAD ERROR', e));
  const get = code => JSON.parse(H.run(`JSON.stringify(${code})`));
  for (const site of maps.flatMap(m => get(`Object.values(SW.worlds).filter(w => w.made === '${m}').map(w => w.key)`))) {
    const check = (ok, what) => {
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${site}, ${phone ? 'phone' : 'computer'}: ${what}`);
      if (!ok) bad++;
    };
    const t0 = Date.now();
    H.run(
      `readInput = () => {}; store.set('mode', 'free'); store.set('windLevel', '2'); mode = 'free'; worldKey = '${site}'; E.loadWorld('${site}'); resetRun()`
    );
    const town = get(`E.world.town`);
    check(
      town.houses > 0 && town.roads > 0,
      `builds in ${((Date.now() - t0) / 1000).toFixed(1)} s, with ${town.houses} houses and ${town.roads} roads`
    );

    const run =
      get(`(() => { const W = E.world, s = W.start, at = (u, v = 0) => E.groundAt(s.x + s.dx * u - s.dz * v, s.z + s.dz * u + s.dx * v);
      let flat = 1e9, steep = 0, side = 0;
      for (let u = 0; u + 2 <= s.runLen; u += 2) { const f = (at(u) - at(u + 2)) / 2; flat = Math.min(flat, f); steep = Math.max(steep, f); }
      for (let u = 0; u <= s.runLen; u += 3) side = Math.max(side, at(u, 5) - at(u), at(u, -5) - at(u));
      let clear = 1e9; for (let u = 30; u < 150; u += 10) clear = Math.min(clear, at(0) + 2 - u / 5 - at(u));
      return { flat, steep, side, clear }; })()`);
    check(
      run.flat > 0.2 && run.steep < 0.6 && run.side < 1 && run.clear > 1,
      `the run falls ${run.flat.toFixed(2)} to ${run.steep.toFixed(2)}, and the first 150 m of a glide of 5 clear the ground by ${run.clear.toFixed(1)} m`
    );

    for (const F of get(`SW.made[E.world.made].FIELDS`)) {
      const f = get(`(() => { const W = E.world, x = ${F.x}, z = ${F.z}, r = ${F.r}; let worst = 0, open = true;
        for (let a = 0; a < 6.28; a += 0.4) for (const d of [0.3, 0.6, 0.9]) { const p = x + r * d * Math.cos(a), q = z + r * d * Math.sin(a); worst = Math.max(worst, SW.made[W.made].ground.slope(p, q, 5)); open = open && W.landable(p, q); }
        return { worst, open, name: W.lzAt(x, z).name }; })()`);
      check(f.worst < 0.12 && f.open && f.name === F.name, `${F.name} is open, at most ${(100 * f.worst).toFixed(0)}% steep`);
    }

    const air =
      get(`(() => { const W = E.world, s = W.start, V = new THREE.Vector3(), w = wind.meanAt(V.set(s.x, W.height(s.x, s.z), s.z), {}),
      rise = [20, 60].map(u => { const x = s.x + s.dx * u, z = s.z + s.dz * u; return W.air().lift(V.set(x, W.height(s.x, s.z) + 25, z)); });
      return { into: -(w.x * s.dx + w.z * s.dz) / w.speed, rise, thermals: W.rivalThermals(0).length }; })()`);
    check(
      air.into > 0.75 && Math.max(...air.rise) > 0.3 && Math.max(...air.rise) < 4,
      `the wind stands on the slope and rises at ${air.rise.map(r => r.toFixed(1)).join(' and ')} m/s in front of it; ${air.thermals} thermals at work`
    );

    // A site with one steady wind (src/sim/wind.js): whatever the menu's pick is, it blows, evenly, and the pick is kept for the other sites
    const one = get(`E.world.steadyWind || null`);
    if (one) {
      const s =
        get(`(() => { const o = launchAir(), site = worldKey, from = wind.meanAt(new THREE.Vector3(E.world.start.x, S.launchG + 3, E.world.start.z), {}).speed / MPH;
        worldKey = 'lookout'; const back = pickedWind(); worldKey = site; pickedWind(); return { ...o, felt: from, level: wind.level, cross: wind.dayCross, kept: store.get('windLevel'), back }; })()`);
      check(
        Math.abs(s.felt - one.mph) < 0.3 && s.gusty < 0.35 && s.swing < 12 && !s.cross && s.level === 3 && s.kept === '2' && s.back === 2,
        `one wind of ${s.felt.toFixed(1)} mph: on launch between ${(s.low / 0.447).toFixed(1)} and ${(s.high / 0.447).toFixed(1)} mph, swinging ${s.swing.toFixed(0)} deg; other sites keep their pick`
      );
    }

    const end = PILOT.fly(H.run, () => {}, 0);
    check(end.ok, end.text);
  }
  process.exit(bad ? 1 : 0);
}
