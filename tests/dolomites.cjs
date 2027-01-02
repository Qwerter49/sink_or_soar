/* The Dolomites map (docs/DOLOMITES.md) in Node, on the computer's build and on the phone's: both sites build, the real places are as high as they are, each launch falls away
   in front of the pilot, the fields are level, the air does what docs/DOLOMITES.md says, and a glider gets from each launch to its field.
   Run: node tests/dolomites.cjs            both builds, each in a process of its own (the game's scripts load once into a process)
        node tests/dolomites.cjs --phone    the phone's build only; --computer the computer's
   Ends with code 1 when a check fails.
   Uses: tests/harness.cjs, tests/playtest/pilot-dolomites.js. */
'use strict';
const { spawn } = require('child_process');

if (!process.argv.includes('--phone') && !process.argv.includes('--computer')) {
  const run = build => new Promise(done => spawn(process.execPath, [__filename, build], { stdio: 'inherit' }).on('exit', done));
  Promise.all(['--computer', '--phone'].map(run)).then(codes => process.exit(codes.some(c => c) ? 1 : 0));
} else {
  const phone = process.argv.includes('--phone');
  global.SW_FEATURES = { dolomites: true }; // (the map is behind a DEV switch: docs/DEV-ONLY.md)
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
  for (const site of ['rodella', 'cortina']) {
    const t0 = Date.now(),
      key = H.run(
        `readInput = () => {}; store.set('mode', 'free'); mode = 'free'; worldKey = '${site}'; E.loadWorld('${site}'); E.world.key`
      );
    check(key === site, `${site} builds (${((Date.now() - t0) / 1000).toFixed(1)} s)`);

    // The towns, roads, lifts and waterfalls are there, and no house stands on a landing field
    const t = get('E.world.towns');
    check(
      t.houses > (phone ? 11000 : 30000) && t.churches > 100 && t.roads > 4000 && t.lifts > 200 && t.falls > 20,
      `${t.houses} houses, ${t.churches} churches, ${t.roads} roads, ${t.lifts} lifts, ${t.falls} waterfalls`
    );

    if (site === 'rodella') {
      // As high as the maps say. A phone's ground has a point every 40 m, which rounds a tower off
      const tops = get(`SW.dolomites.PLACES.filter(p => p.kind === 'peak').map(p => { let h = 0;
        for (let a = -100; a <= 100; a += 10) for (let b = -100; b <= 100; b += 10) h = Math.max(h, E.world.height(p.x + a, p.z + b), E.world.surface(p.x + a, p.z + b)); return [p.name, p.y, h]; })`);
      const off = tops
        .filter(([, real, h]) => Math.abs(h - real) > (phone ? 75 : 45))
        .map(([n, real, h]) => `${n} ${h.toFixed(0)} (really ${real})`);
      check(!off.length, `${tops.length} summits as high as they are${off.length ? ', but for ' + off.join(', ') : ''}`);
    }

    if (site === 'cortina') {
      // The Cinque Torri: what you see is what you hit
      const torri =
        get(`(() => { const T = SW.dolomitesTorri, g = (x, z) => E.groundAt(x, z), mesh = E.worldGroup.getObjectByName('cinque torri');
        const P = mesh.geometry.attributes.position; let out = 0;
        for (let i = 0; i < P.count; i++) if (P.getY(i) > g(P.getX(i), P.getZ(i)) + 12) out++;
        return { n: T.list.length, grande: g(22700, -1490), beside: g(22740, -1485), out: out / P.count }; })()`);
      check(
        torri.grande > 2320 && torri.beside < 2260 && torri.out < 0.02,
        `${torri.n} towers of the Cinque Torri: rock at ${torri.grande.toFixed(0)} m, ground beside it at ${torri.beside.toFixed(0)} m, ${(100 * torri.out).toFixed(1)}% of the rock drawn where none is hit`
      );
    }

    const run =
      get(`(() => { const W = E.world, s = W.start, at = (u, v = 0) => E.groundAt(s.x + s.dx * u - s.dz * v, s.z + s.dz * u + s.dx * v);
      let flat = 1e9, steep = 0, side = 0;
      for (let u = 0; u + 2 <= s.runLen; u += 2) { const f = (at(u) - at(u + 2)) / 2; flat = Math.min(flat, f); steep = Math.max(steep, f); }
      for (let u = 0; u <= s.runLen; u += 3) side = Math.max(side, at(u, 5) - at(u), at(u, -5) - at(u));
      let clear = 1e9; for (let u = 30; u < 600; u += 10) clear = Math.min(clear, at(0) + 2 - u / 5 - at(u));
      return { top: at(0), flat, steep, side, clear, lz: W.height(W.lz.x, W.lz.z), km: Math.hypot(W.lz.x - s.x, W.lz.z - s.z) / 1000 }; })()`);
    check(
      run.flat > 0.12 && run.steep < 0.75 && run.side < 2.5 && run.clear > 3,
      `the run from ${run.top.toFixed(0)} m falls ${run.flat.toFixed(2)} to ${run.steep.toFixed(2)}, and a glide of 5 clears the ground by ${run.clear.toFixed(0)} m; the field: glide ${((run.km * 1000) / (run.top - run.lz)).toFixed(1)}`
    );
    const land = get(`(() => { const W = E.world, L = W.lzAt(W.start.x, W.start.z); let lo = 1e9, hi = -1e9, open = true;
      for (let a = 0; a < 6.28; a += 0.5) for (const r of [0, L.r / 2, L.r * 0.95]) { const x = L.x + r * Math.cos(a), z = L.z + r * Math.sin(a), h = W.height(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); open = open && W.landable(x, z); }
      return { name: L.name, rise: hi - lo, open }; })()`);
    check(land.open && land.rise < 5, `${land.name} is level within ${land.rise.toFixed(1)} m`);

    // The air (docs/DOLOMITES.md, "Where the slopes lift" and "What the sources say")
    const air = get(`(() => { store.set('windLevel', '2'); resetRun(); const A = E.world.air(), V = new THREE.Vector3(), W = E.world;
      const most = (x, z, r) => { let m = -9; for (let a = -r; a <= r; a += 100) for (let b = -r; b <= r; b += 100) { const y = W.height(x + a, z + b); for (const up of [60, 200]) m = Math.max(m, A.lift(V.set(x + a, y + up, z + b))); } return m; };
      const T = W.rivalThermals(0), w = T.map(t => t.w).sort((a, b) => a - b);
      return { marmolada: most(7320, 7400, 700), tofana: most(22620, -4200, 700), n: T.length, weak: w[0], strong: w[w.length - 1],
        front: [0, 300, 600, 900, 1200, 1500].flatMap(s => W.rivalThermals(s)).filter(t => { const u = (t.x - W.start.x) * W.start.dx + (t.z - W.start.z) * W.start.dz; return u > 60 && u < 300 && Math.hypot(t.x - W.start.x, t.z - W.start.z) < 320; }).length, base: W.cloudBase }; })()`);
    check(
      air.marmolada > 1.3 && air.marmolada < 4.5 && air.tofana > 1.3,
      `the sunny walls lift: Marmolada ${air.marmolada.toFixed(1)} m/s, Tofana ${air.tofana.toFixed(1)}`
    );
    check(
      air.front >= 3 && air.n > 30 && air.strong > 4 && air.strong < 6,
      `${air.n} thermals at work, ${air.weak.toFixed(1)} to ${air.strong.toFixed(1)} m/s, one in front of the launch in ${air.front} looks of 6; cloud base ${air.base} m`
    );

    // The valley winds (docs/DOLOMITES.md): each valley its own, the launch's own wind round the launch, the high wind over them all, and air that rises where two of them meet
    const w =
      get(`(() => { wind.dayCross = 0; const V = new THREE.Vector3(), W = E.world, s = W.start, at = (x, z, up) => { const m = wind.meanAt(V.set(x, W.height(x, z) + up, z), {});
        return [Math.round(Math.atan2(-m.x, m.z) / DEG + 360) % 360, +(m.speed * 3.6).toFixed(1)]; };
      const lift = (x, z) => { let m = 0; wind.t = 0; for (let b = -300; b <= 300; b += 50) m = Math.max(m, W.turbAt(V.set(x, W.height(x, z) + 150, z + b))); return m; };
      const own = wind.mean(s.y || W.height(s.x, s.z) + 3, {}), here = wind.meanAt(V.set(s.x, W.height(s.x, s.z) + 3, s.z), {});
      // a thermal lifts where it says its middle is, all the way up
      const T = W.rivalThermals(wind.t).filter(t => t.w > 2.5).slice(0, 40); let in_ = 0, n = 0, side = 0;
      for (const t of T) for (const y of [t.g0 + 300, t.g0 + 900, t.g0 + 1500]) { if (y > t.top - 250) continue; const [x, z] = SW.rivals.coreAt(t, y); n++; side = Math.max(side, Math.hypot(x - t.x, z - t.z));
        if (E.liftAt(V.set(x, y, z)) > 1) in_++; }
      const out = { launch: [own.x - here.x, own.z - here.z].map(Math.abs), moena: at(-7467, 13340, 100), campitello: at(-632, 2210, 30), selva: at(225, -6575, 100), sella: at(118, -2600, 100), sellaS: at(300, -300, 100), badia: at(10350, -12000, 100),
        caprile: at(18400, 6450, 100), campo: at(28841, -2771, 30), high: at(5000, 5000, 2200), meet: lift(118, -1373), n, in_, side };
      store.set('windLevel', '0'); wind.level = 0; out.none = at(-632, 2210, 30)[1] + W.turbAt(V.set(118, W.height(118, -1373) + 150, -1373)); wind.level = 2; store.set('windLevel', '2'); return out; })()`);
    const from = ([a], want, by = 40) => Math.abs(((a - want + 540) % 360) - 180) <= by,
      k = site === 'rodella' ? 1 : 1 / 3,
      blows = ([, v], share) => Math.abs(v - share * 13 * k) < 2;
    check(
      w.launch.every(d => d < 1e-6) && from(w.high, 315) && Math.abs(w.high[1] - 10.5) < 1.5 && w.none === 0,
      `the launch has its own wind, over the mountains it blows from ${w.high[0]} degrees at ${w.high[1]} km/h, and with no wind nothing blows`
    );
    check(
      from(w.moena, 205) &&
        from(w.campitello, 240) &&
        from(w.selva, 300) &&
        from(w.sella, 5) &&
        from(w.sellaS, 180) &&
        from(w.badia, 350) &&
        from(w.caprile, 170, 60) &&
        from(w.campo, 170),
      `each valley has its wind: Moena ${w.moena}, Campitello ${w.campitello}, Selva ${w.selva}, north of the Sella Pass ${w.sella}, south of it ${w.sellaS}, Badia ${w.badia}, Caprile ${w.caprile}, Campo di Sotto ${w.campo} (degrees, km/h)`
    );
    check(
      blows(w.campitello, 1) && blows(w.campo, 0.7) && w.meet > (site === 'rodella' ? 0.35 : 0.1) && w.meet < 1.2,
      `as strong as it should be at this hour; on the Sella Pass, where two meet, the air is ${w.meet.toFixed(2)} rougher`
    );
    check(
      w.n > 20 && w.in_ / w.n > 0.8 && w.side < 900,
      `thermals bend with the winds they rise through, up to ${w.side.toFixed(0)} m aside, and lift where they say they are in ${w.in_} looks of ${w.n}`
    );

    // (A Falcon glides too short for the straight way over the woods under Duca d'Aosta: it climbs first)
    // prettier-ignore
    for (const [glider, wind, climb] of phone ? [['sport', 2, 0]] : site === 'rodella' ? [['falcon', 1, 0], ['rx', 3, 900]] : [['falcon', 1, 150], ['sport', 2, 450]]) {
      if (!H.run(`!!GLIDERS['${glider}']`)) { check(false, `no glider ${glider}`); continue; }
      H.run(`applyGlider('${glider}'); store.set('windLevel', '${wind}')`);
      const r = PILOT.fly(code => H.run(code), () => {}, climb);
      check(r.ok && r.lowest > 15, `${glider}, wind ${wind}, climb ${climb}: ${r.text}`);
    }
  }
  process.exit(bad ? 1 : 0);
}
