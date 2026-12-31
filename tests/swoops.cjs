// Swoops: a finger (or stick) eases a full dive evenly, and the swoop assist (src/sim/swoop-assist.js) skims what a small change of course can clear,
// while head on stays a crash. The slopes, trees, roofs and cables here are made up, so that the angles are known. Every glider, calm air.
// Run: node tests/swoops.cjs [rootDir]
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); store.set('steer', 'touch'); E.liftAt = () => 0;
  E.world.landable = () => false;
  E.groundAt = () => -1e4; E.treeClear = E.boxClear = E.cableClear = () => 1e9;
  var swNose = () => { axes(); return Math.asin(clamp(_f.y, -1, 1)) / DEG; };
  var swFly = (s, bar) => { for (let t = 0; t < s; t += 1 / 60) { bar(t); wind.t += 1 / 60; step(1 / 60); } };
  var swStart = key => { applyGlider(key); resetRun(); startAirborne('l2000'); if (SW.tow && SW.tow.on) SW.tow.release(); state = 'flying';
    S.pos.set(0, 5000, 0); swFly(4, () => { input.pitch = input.roll = 0; }); };
  // A finger slides px down for a full dive, then back px up and stays: the nose 1.5 s later, deg.
  var swFinger = (key, down, back) => { swStart(key); Object.assign(touch, { active: true, id: 1, x: 100, x0: 100, y0: 100, y: 100 });
    swFly(4, t => { touch.y = 100 + down * Math.min(1, t / 0.3); readInput(1 / 60); });
    swFly(1.5, t => { touch.y = 100 + down - back * Math.min(1, t / 0.3); readInput(1 / 60); });
    touch.active = false; touch.id = null; const nose = swNose(); swFly(3, () => readInput(1 / 60)); return nose; };
  /* Dive with the bar right in at something. thing(L) puts it there: L gives a place as s (m ahead), x (m to the side) and y (m up) from the start of
     the dive, whose path goes 30 deg down. Returns whether it flew on, how far the course was bent and how close it came. */
  var swDive = (key, thing, assist) => { swStart(key); swFly(5, () => { input.pitch = 1; }); axes();
    const o = S.pos.clone(), l = Math.hypot(S.vdir.x, S.vdir.z), hx = S.vdir.x / l, hz = S.vdir.z / l, keep = [E.groundAt, E.treeClear, E.boxClear, E.cableClear],
      real = SW.swoopAssist.step;
    thing(p => ({ s: (p.x - o.x) * hx + (p.z - o.z) * hz, x: (p.z - o.z) * hx - (p.x - o.x) * hz, y: p.y - o.y }), o.y);
    if (!assist) SW.swoopAssist.step = () => {};
    let ok = true, bent = 0, least = 1e9;
    for (let t = 0; t < 6 && ok; t += 1 / 60) { input.pitch = 1; input.roll = 0; step(1 / 60); bent = Math.max(bent, SW.swoopAssist.bent() / DEG);
      const d = measureProx(); ok = d >= 0; if (ok) least = Math.min(least, d); }
    [E.groundAt, E.treeClear, E.boxClear, E.cableClear] = keep; SW.swoopAssist.step = real; return { ok, bent, least }; };
  var AT = 90, swS = AT * 0.866, swY = -AT * 0.5; // the path meets it AT m along
  var swSlope = deg => (L, y) => { E.groundAt = (x, z) => y + swY - (L({ x, y: 0, z }).s - swS) * Math.tan(deg * DEG); };
  var swTree = aside => L => { E.treeClear = p => { const l = L(p); return Math.hypot(l.s - swS, l.x - aside) - 2.5; }; };
  var swRoof = up => L => { E.boxClear = p => { const l = L(p); E.lastKind = 'roof';
    return Math.hypot(Math.max(0, Math.abs(l.s - swS) - 4), Math.max(0, Math.abs(l.x) - 6), Math.max(0, l.y - swY - up)); }; };
  var swCable = up => L => { E.cableClear = p => { const l = L(p); return Math.hypot(l.s - swS, l.y - swY - up) - 0.4; }; };`);
const check = (ok, what) => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
for (const key of ['falcon', 'sport', 'gecko', 'rx']) {
  console.log(key);
  for (const down of [110, 170]) {
    const steps = [0, 0.1, 0.2, 0.3, 0.45, 0.6, 0.75].map(k => H.run(`swFinger('${key}', ${down}, ${down * k})`)),
      moves = steps.slice(1).map((n, i) => n - steps[i]);
    check(
      moves.every(m => m > 0.5 && m < 7),
      `a finger ${down} px down eases the dive evenly: nose ${steps.map(n => n.toFixed(0)).join(', ')} deg`
    );
  }
  const dive = (what, on = true) => H.run(`swDive('${key}', ${what}, ${on})`);
  for (const [name, what] of [
    ['a slope met at 5 deg', 'swSlope(25)'],
    ['a slope met at 10 deg', 'swSlope(20)'],
    ['a tree under the wing', 'swTree(5)'],
    ['a roof just under the path', 'swRoof(-1)'],
    ['a cable just under the path', 'swCable(-1.5)']
  ]) {
    const off = dive(what, false),
      on = dive(what);
    check(
      !off.ok && on.ok && on.bent < 16,
      `${name} is skimmed: ${on.least.toFixed(1)} m off, course bent ${on.bent.toFixed(0)} deg (a crash without)`
    );
  }
  for (const [name, what] of [
    ['flat ground', 'swSlope(0)'],
    ['a slope that rises', 'swSlope(-20)'],
    ['a tree in the middle', 'swTree(0)'],
    ['a wall', 'swRoof(8)']
  ])
    check(!dive(what).ok, `${name} met head on is a crash`);
  const clear = dive('swTree(11)');
  check(clear.ok && clear.bent === 0, 'a tree that would be passed anyway changes nothing');
}
process.exit(bad ? 1 : 0);
