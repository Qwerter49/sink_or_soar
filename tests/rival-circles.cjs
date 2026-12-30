/* The other pilots as markers for lift (src/modes/rivals.js): their circles stay on the middle of the thermal, in every wind and not upwind of it, and at
   5x, 10x and 20x they are drawn on even circles, without jumps in place, heading or bank.
   Run: node tests/rival-circles.cjs         everything, side by side
        node tests/rival-circles.cjs wind 3  the circles in one wind (1 Weak .. 3 High), or: speed 20  the drawing at one sim speed */
'use strict';
const [part, value] = process.argv.slice(2);
if (!part) {
  const { spawn } = require('child_process');
  for (const args of [
    ['wind', 1],
    ['wind', 2],
    ['wind', 3],
    ['speed', 5],
    ['speed', 10],
    ['speed', 20]
  ])
    spawn(process.execPath, [__filename, ...args], { stdio: 'inherit' }).on('exit', code => {
      if (code) process.exitCode = 1;
    });
  return;
}
Date.now = () => 1766600000000; // (the thermals north of Lookout start from the clock too: this way every run has the same sky)
// (own ids: otherwise each new object in the world gives this test other thermals. See harness.cjs)
const H = require('./harness.cjs')(undefined, 3, true);
H.errors.forEach(e => console.error('LOAD ERROR', e));
let bad = H.errors.length;
const check = (what, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${part} ${value}: ${what} (${got})`);
};
H.run(`worldKey = 'lookout'; mode = 'xcp'; if (E.world.key !== 'lookout') E.loadWorld('lookout');
const R = SW.rivals, day = { t: 0 };
const start = level => { wind.level = level; wind.on = true; resetRun(); wind.level = level; wind.dayCross = wind.dayOff = 0; wind.t = 900; E.update(1 / 60, 0);
  SW.xc.started = true; day.t = SW.xc.START_T; };
const fly = dt => { wind.t += dt; day.t += dt; R.update(dt, day.t, true); };
const settled = () => R.list.filter(r => r.mode === 'circle' && r.inT > 25);`);

if (part === 'wind') {
  // Their circle's middle against the middle of the thermal at their height, once a second for 25 minutes.
  const o = H.run(`(() => { start(${value}); E.camera.position.set(1e6, 0, 0);
    const o = { n: 0, off: 0, share: 0, down: 0 }, P = new V3();
    for (let i = 0; i < 15000; i++) { fly(0.1); if (i % 10) continue;
      for (const r of settled()) { SW.coring.begin(); E.liftAt(P.set(r.cx, r.pos.y, r.cz)); const b = SW.coring.core; if (!b.of || b.climb < 1) continue;
        const V = wind.mean(r.pos.y, {}), dx = r.cx - b.x, dz = r.cz - b.z, d = Math.hypot(dx, dz);
        o.n++; o.off += d; o.share += d / b.r; o.down += (dx * V.x + dz * V.z) / Math.hypot(V.x, V.z); } }
    return { n: o.n, off: o.off / o.n, share: o.share / o.n, down: o.down / o.n }; })()`);
  check('enough of them circled', o.n > 800, `${o.n} s`);
  check('they circle round the middle of the thermal', o.share < 0.22, `${o.off.toFixed(0)} m off, ${o.share.toFixed(2)} radii`);
  check('neither upwind nor downwind of it', Math.abs(o.down) < 8, `${o.down.toFixed(1)} m downwind`);
} else {
  /* How uneven the drawing is from one picture to the next: the change of the change of the step (a third difference) of the place (m) and of the bank, and
     the change of the turn (degrees). even: what a perfect circle gives. Now and then a pilot hops a little as the lift under them shifts, so the
     worst picture in fifty is left out of the place, and measured by itself. */
  const o =
    H.run(`(() => { start(2); const F = ${value} / 60, o = { n: 0, place: [], turn: 0, bank: 0 }, was = new Map(), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    for (let tries = 0; o.n < 1200 && tries < 40; tries++) {
      simSpeed = 1; E.camera.position.set(1e6, 0, 0); was.clear();
      for (let k = 0; k < 200 || (k < 4000 && !settled().length); k++) fly(0.25);
      simSpeed = ${value};
      for (let i = 0; i < 200; i++) { const f = settled()[0]; if (!f) break;
        E.camera.position.set(f.cx + 300, f.pos.y, f.cz); fly(F);
        for (const r of R.list) { if (!settled().includes(r) || r.pos.distanceTo(E.camera.position) > 500) { was.delete(r); continue; }
          const h = was.get(r) || [], m = r.mesh; was.set(r, h); h.push([m.position.x, m.position.z, m.rotation.y, m.rotation.z]); if (h.length < 30) continue; // (settled in)
          const [a, b, c, d] = h.slice(-4), third = k => d[k] - 3 * c[k] + 3 * b[k] - a[k];
          o.n++; o.place.push(third(0) ** 2 + third(1) ** 2); o.bank += third(3) ** 2; o.turn += (wrap(d[2] - c[2]) - wrap(c[2] - b[2])) ** 2; } }
    }
    simSpeed = 1;
    const few = Math.ceil(o.n / 50), p = o.place.sort((a, b) => b - a);
    return { n: o.n, hop: Math.sqrt(p[0]), place: Math.sqrt(p.slice(few).reduce((a, b) => a + b, 0) / (o.n - few)), turn: Math.sqrt(o.turn / o.n) / DEG, bank: Math.sqrt(o.bank / o.n) / DEG }; })()`);
  const even = 42 * ((13 / 42) * (value / 60)) ** 3;
  check('enough pictures', o.n >= 1000, o.n);
  check('drawn on even circles', o.place < 0.005 + 3 * even, `${o.place.toFixed(3)} m a picture, a perfect circle ${even.toFixed(3)}`);
  check('no hop anyone would see', o.hop < 2, `${o.hop.toFixed(2)} m at most`);
  check('the heading turns evenly', o.turn < 0.1, `${o.turn.toFixed(2)} degrees`);
  check('the bank holds still', o.bank < 0.1, `${o.bank.toFixed(2)} degrees`);
}
process.exit(bad ? 1 : 0);
