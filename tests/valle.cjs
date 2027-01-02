/* The Valle de Bravo map (docs/VALLE.md) in Node, on the computer's build and on the phone's: it builds, the real places are as high as they are, the launch falls away in
   front of the pilot, the fields are level, the lake is flat water, the air does what docs/VALLE.md says, and a glider gets from El Peñón to the Piano, and from La Torre in over the
   water to the lake field.
   Run: node tests/valle.cjs            both builds, each in a process of its own (the game's scripts load once into a process)
        node tests/valle.cjs --phone    the phone's build only; --computer the computer's
   Ends with code 1 when a check fails.
   Uses: tests/harness.cjs, tests/playtest/pilot-dolomites.js. */
'use strict';
const { spawn } = require('child_process');

if (!process.argv.includes('--phone') && !process.argv.includes('--computer')) {
  const run = build => new Promise(done => spawn(process.execPath, [__filename, build], { stdio: 'inherit' }).on('exit', done));
  Promise.all(['--computer', '--phone'].map(run)).then(codes => process.exit(codes.some(c => c) ? 1 : 0));
} else {
  const phone = process.argv.includes('--phone');
  global.SW_FEATURES = { valle: true }; // (the map is behind a DEV switch: docs/DEV-ONLY.md)
  if (phone) global.SW_PROFILE = 'phone';
  const H = require('./harness.cjs')(undefined, 1, true),
    PILOT = require('./playtest/pilot-dolomites.js');
  let bad = H.errors.length;
  H.errors.forEach(e => console.error('LOAD ERROR', e));
  const check = (ok, what) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${phone ? 'phone' : 'computer'}: ${what}`);
    if (!ok) bad++;
  };
  const get = code => JSON.parse(H.run(`JSON.stringify(${code})`));
  const t0 = Date.now(),
    key = H.run(`readInput = () => {}; store.set('mode', 'free'); mode = 'free'; worldKey = 'penon'; E.loadWorld('penon'); E.world.key`);
  check(key === 'penon', `builds (${((Date.now() - t0) / 1000).toFixed(1)} s)`);

  // As high as the maps say (the Nevado lies on the coarse far ground). A phone has a point every 40 m outside the launch bowl and the town
  const tops = get(`SW.valle.PLACES.filter(p => p.kind === 'peak' && p.x < 20000).map(p => { let h = 0;
    for (let a = -150; a <= 150; a += 10) for (let b = -150; b <= 150; b += 10) h = Math.max(h, E.world.height(p.x + a, p.z + b)); return [p.name, p.y, h]; })`);
  const off = tops
    .filter(([, real, h]) => Math.abs(h - real) > (phone ? 30 : 20))
    .map(([n, real, h]) => `${n} ${h.toFixed(0)} (really ${real})`);
  check(!off.length, `${tops.length} summits as high as they are${off.length ? ', but for ' + off.join(', ') : ''}`);

  const lake = get(`(() => { const W = E.world, out = []; for (const [x, z] of [[-5000, -13300], [-7000, -14500], [-4400, -13000], [-3910, -13400]]) out.push([E.groundAt(x, z), SW.valleGround.isWater(x, z), W.landable(x, z)]); return out; })()`); // prettier-ignore
  check(
    lake.every(([h, wet, land]) => Math.abs(h - 1779.4) < 1 && wet && !land),
    `the lake lies at ${lake.map(l => l[0].toFixed(1)).join(', ')} m and is no place to land`
  );

  const run =
    get(`(() => { const W = E.world, s = W.start, at = (u, v = 0) => E.groundAt(s.x + s.dx * u - s.dz * v, s.z + s.dz * u + s.dx * v);
    let flat = 1e9, steep = 0, side = 0;
    for (let u = 0; u + 2 <= s.runLen; u += 2) { const f = (at(u) - at(u + 2)) / 2; flat = Math.min(flat, f); steep = Math.max(steep, f); }
    for (let u = 0; u <= s.runLen; u += 3) side = Math.max(side, at(u, 5) - at(u), at(u, -5) - at(u));
    let clear = 1e9; for (let u = 30; u < 600; u += 10) clear = Math.min(clear, at(0) + 2 - u / 5 - at(u));
    return { top: at(0), flat, steep, side, clear, lz: W.height(W.lz.x, W.lz.z), km: Math.hypot(W.lz.x - s.x, W.lz.z - s.z) / 1000 }; })()`);
  check(
    run.flat > 0.25 && run.steep < 0.5 && run.side < 1 && run.clear > 3 && Math.abs(run.top - 2340) < 10,
    `the run from ${run.top.toFixed(0)} m falls ${run.flat.toFixed(2)} to ${run.steep.toFixed(2)}, and a glide of 5 clears the ground by ${run.clear.toFixed(0)} m; the Piano: glide ${((run.km * 1000) / (run.top - run.lz)).toFixed(1)}`
  );
  for (const name of ['PIANO', 'LAKE']) {
    const f =
      get(`(() => { const W = E.world, L = SW.valle.${name}, [a, b] = L.half || [L.r * 0.7, L.r * 0.7]; let lo = 1e9, hi = -1e9, open = true;
      for (let i = -0.9; i <= 0.9; i += 0.3) for (let j = -0.9; j <= 0.9; j += 0.3) { const x = L.x + a * i, z = L.z + b * j, h = W.height(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); open = open && W.landable(x, z) && W.canopy(x, z) < 0.3; }
      return { rise: hi - lo, open }; })()`);
    check(f.open && f.rise < 5, `${name}: open, level within ${f.rise.toFixed(1)} m`);
  }

  // The lake shore (docs/VALLE.md, step 3): the field stands over the water on its tongue of land; no house on it or in the lake; upright and flare work on the way in over the
  // water, but the water itself stays no landing
  const shore = get(`(() => { const W = E.world, L = SW.valle.LAKE, H = SW.valleHouses.shore.list; let wet = 0, on = 0;
    for (let i = 0; i < H.length; i += 6) { if (SW.valleGround.isWater(H[i], H[i + 1])) wet++; if (SW.valleShore.onField(H[i], H[i + 1]) < 1) on++; }
    const P = [[L.x, L.z], [L.x + 17, L.z + 100], [-5000, -13300]].map(([x, z]) => { S.pos.set(x, W.height(x, z) + 3, z); return [landArea(), overFinal()]; });
    return { over: W.height(L.x, L.z) - 1779.4, houses: H.length / 6, wet, on, P }; })()`);
  check(
    shore.over > 3 && shore.over < 6 && shore.houses > 2000 && shore.wet < 9 && !shore.on,
    `Santa María: the field ${shore.over.toFixed(1)} m over the water, ${shore.houses} houses, ${shore.wet} of them on rafts in the lake (left out) and ${shore.on} on the field`
  );
  check(
    JSON.stringify(shore.P) === '[[true,false],[true,true],[false,false]]',
    `upright and flare over the water on the way in, and only there: ${JSON.stringify(shore.P)}`
  );

  // The launch bowl (docs/VALLE.md): the rock's sheer side, its houses, and no tree in the way out from the launch
  const bowl = get(`(() => { const W = E.world, s = W.start, H = SW.valleHouses, drop = W.height(-2620, 135) - W.height(-2655, 75);
    let top = 0; for (let u = 0; u < 100; u += 5) for (const v of [-15, 0, 15]) top = Math.max(top, W.canopy(s.x + s.dx * u - s.dz * v, s.z + s.dz * u + s.dx * v));
    return { drop, top, houses: H.list.length / 5, inside: H.list.every((n, i) => i % 5 || SW.valleBowl.hasHouses(n, H.list[i + 1])) }; })()`);
  check(
    bowl.drop > 75 && bowl.top < 0.3 && bowl.houses > 500 && bowl.inside,
    `the rock falls ${bowl.drop.toFixed(0)} m within 70 m on its north-west side; ${bowl.houses} houses; the way out from the launch is clear of woods`
  );

  // The air (docs/VALLE.md, "As built")
  const air = get(`(() => { store.set('windLevel', '2'); resetRun(); const A = E.world.air(), V = new THREE.Vector3(), W = E.world;
    const most = (x, z, r) => { let m = -9; for (let a = -r; a <= r; a += 100) for (let b = -r; b <= r; b += 100) { const y = W.height(x + a, z + b); for (const up of [60, 200]) m = Math.max(m, A.lift(V.set(x + a, y + up, z + b))); } return m; };
    const T = W.rivalThermals(0), w = T.map(t => t.w).sort((a, b) => a - b);
    return { rock: most(-2434, 250, 300), wall: most(-3300, -450, 500), lake: most(-7000, -14500, 300), n: T.length, weak: w[0], strong: w[w.length - 1],
      front: [0, 300, 600, 900, 1200, 1500].flatMap(s => W.rivalThermals(s)).filter(t => Math.hypot(t.x + 230, t.z - 477) < 60).length, base: W.cloudBase }; })()`);
  check(
    air.rock > 1.3 && air.wall > 1.3 && air.rock < 4.5 && air.lake < 0.3,
    `the slopes lift: the rock ${air.rock.toFixed(1)} m/s, the Wall ${air.wall.toFixed(1)}; the lake ${air.lake.toFixed(1)}`
  );
  check(
    air.front >= 3 && air.n > 30 && air.strong > 3.5 && air.strong < 5.5 && air.base === 3600,
    `${air.n} thermals at work, ${air.weak.toFixed(1)} to ${air.strong.toFixed(1)} m/s, one in front of the launch in ${air.front} looks of 6; cloud base ${air.base} m`
  );

  // The wind by place: south-west at the launch and over the ridge, weaker high up, off the lake at the field there. And La Torre's profile, which starts from the lake's wind
  const wind = get(`(() => { wind.dayCross = 0; const V = new THREE.Vector3(), own = E.world.wind, out = {},
    at = (x, y, z) => { const w = wind.meanAt(V.set(x, y, z), {}); return [Math.round(Math.atan2(-w.x, w.z) / DEG + 360) % 360, +(w.speed * 3.6).toFixed(1)]; },
    all = () => ({ launch: at(0, 2350, 0), high: at(0, 3200, 0), field: at(-3910, 1800, -13482), torre: at(-2436, 2210, -13612), past: at(-3910, 2900, -13482) });
    out.penon = all();
    E.world.wind = SW.valleAir.windAtLaunch(225, true); out.lake = all(); E.world.wind = own; return out; })()`);
  const from = (w, deg) => Math.abs(w[0] - deg) < 7;
  check(
    ['penon', 'lake'].every(k => {
      const w = wind[k];
      return (
        from(w.launch, 225) &&
        from(w.field, 285) &&
        from(w.torre, 285) &&
        from(w.past, 230) &&
        w.high[1] < 0.6 * w.launch[1] &&
        w.field[1] > 1.3 * w.launch[1]
      );
    }),
    `the wind: ${Object.entries(wind.penon)
      .map(([k, w]) => `${k} ${w[0]} degrees, ${w[1]} km/h`)
      .join('; ')}`
  );

  // The evening: thermals weaker and wider, a smooth rise all over the sunny slopes, and the low sun's light only then; a task is flown in the afternoon
  const eve =
    get(`(() => { const W = E.world, V = new THREE.Vector3(), out = {}, rise = () => [[-350, 350], [-700, -100], [-2500, 350]].map(([x, z]) => W.air().lift(V.set(x, W.height(x, z) + 300, z)));
    for (const k of ['day', 'evening']) { store.set('sky.penon', k); resetRun(); out[k] = { rise: rise(), strong: Math.max(...W.rivalThermals(wind.t).map(t => t.w)), rough: W.air().turb(V.set(-350, W.height(-350, 350) + 300, 350)), hour: SW.dayLight.morning }; }
    mode = 'xc'; out.task = W.morning || null; mode = 'free'; store.set('sky.penon', 'day'); resetRun(); return out; })()`);
  check(
    eve.evening.rise.every(l => l > 1.8 && l < 2.8) &&
      eve.evening.strong < 0.75 * eve.day.strong &&
      eve.evening.rough < -0.5 &&
      eve.evening.hour > 18 &&
      !eve.task,
    `the evening: ${eve.evening.rise.map(l => l.toFixed(1)).join(', ')} m/s 300 m over the slopes, thermals to ${eve.evening.strong.toFixed(1)} m/s (afternoon ${eve.day.strong.toFixed(1)})`
  );

  const fly = (glider, wind, climb, shot = () => {}) => {
    H.run(`applyGlider('${glider}'); store.set('windLevel', '${wind}')`);
    return PILOT.fly(code => H.run(code), shot, climb);
  };
  // prettier-ignore
  for (const [glider, wind, climb] of phone ? [['sport', 2, 450]] : [['falcon', 1, 0], ['sport', 2, 450], ['rx', 3, 900]]) {
    const r = fly(glider, wind, climb);
    check(r.ok && r.lowest > 15, `${glider}, wind ${wind}, climb ${climb}: ${r.text}`);
  }
  // La Torre, the second launch: the run falls away, and the way in to the lake field is a circle over the bay, then north over the water
  const torre =
    get(`(() => { worldKey = 'torre'; E.loadWorld('torre'); const W = E.world, s = W.start, at = u => E.groundAt(s.x + s.dx * u, s.z + s.dz * u);
    let clear = 1e9; for (let u = 25; u < 600; u += 5) clear = Math.min(clear, at(0) + 2 - u / 4 - Math.max(at(u), W.height(s.x + s.dx * u, s.z + s.dz * u) + W.canopy(s.x + s.dx * u, s.z + s.dz * u)));
    return { key: W.key, top: at(0), falls: (at(0) - at(s.runLen)) / s.runLen, clear }; })()`);
  check(
    torre.key === 'torre' && Math.abs(torre.top - 2206) < 8 && torre.falls > 0.25 && torre.clear > 0,
    `La Torre: the run from ${torre.top.toFixed(0)} m falls ${torre.falls.toFixed(2)}, and a glide of 4 clears woods and ground by ${torre.clear.toFixed(0)} m`
  );
  H.run(`globalThis.PILOT_UP = SW.valle.LAKE.up; globalThis.PILOT_OVER_WATER = { back: 120, glide: 6, turn: 20, aim: 60 };
    E.world.lz = { ...E.world.lz, x: SW.valle.LAKE.x, z: SW.valle.LAKE.z }`);
  // prettier-ignore
  for (const [glider, wind] of phone ? [['falcon', 1]] : [['falcon', 1], ['sport', 2], ['rx', 2]]) {
    H.run(`PILOT_OVER_WATER.aim = ${glider === 'falcon' ? 45 : 60}`); // (the slow Falcon comes down shorter)
    const r = fly(glider, wind, 0);
    check(r.ok && r.lowest > 15, `La Torre to the lake field, ${glider}, wind ${wind}: ${r.text}`);
  }
  process.exit(bad ? 1 : 0);
}
