// Cloud lift test: the air round the cumulus does what docs/CLOUDS.md says, at both sites and every wind level (src/world/cloud-air.js).
// Run: node tests/cloud-lift.cjs           both sites at once
//      node tests/cloud-lift.cjs lookout   one site, with its numbers
'use strict';
const site = process.argv[2];
if (!site) {
  const { spawn } = require('child_process');
  let bad = 0;
  for (const s of ['lookout', 'hensons'])
    spawn(process.execPath, [__filename, s], { stdio: 'inherit' }).on('exit', code => {
      if (code) bad = 1;
      process.exitCode = bad;
    });
  return;
}
Date.now = () => 1766600000000; // (the thermals north of Lookout start from the clock too: this way every run has the same sky)
const H = require('./harness.cjs')(undefined, 3);
H.errors.forEach(e => console.error('LOAD ERROR', e));

// In the game: the mean climb of the air (m/s) at set places round every full-grown cloud that stands alone.
H.run(`store.set('mode','free'); mode='free'; worldKey='${site}'; if (!E.world || E.world.key !== '${site}') E.loadWorld('${site}');
var CA = SW.cloudAir, base = E.world.cloudBase, at = new V3(), mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
var weather = (level, t) => { wind.level = level; wind.dayCross = wind.dayOff = 0; wind.t = t; E.update(1/60, 1/60); };
var measure = level => {
  const M = {}, add = (k, v) => (M[k] = M[k] || []).push(v);
  for (const t of [700, 1100]) {
    weather(level, t);
    const V = wind.mean(base, {}), ux = V.speed ? V.x / V.speed : 1, uz = V.speed ? V.z / V.speed : 0;
    for (const c of CA.list) {
      if (c.k < 0.95 || !c.band) continue;
      const R = c.R * c.size, top = base + c.H * c.size * c.tall;
      // n m upwind of the cloud's middle, m m across the wind, height y
      const air = (n, m, y) => E.liftAt(at.set(c.x - ux * n - uz * m, y, c.z - uz * n + ux * m));
      if (c.S > 2) {
        const core = y => c.lk * (SW.CLOUD.up - Math.min(0, y - base)) * V.speed + c.fwd;
        // building (young), or built and dying (old); the ones half way between count for neither
        const age = c.young > 0.95 ? 'young' : c.young < 0.05 ? 'old' : '';
        if (age) {
          add(age, 1);
          add(age + 'Low', air(core(base - CA.REACH), 0, base - CA.REACH));
          add(age + 'Under', air(core(base - 120), 0, base - 120));
          add(age + 'AtBase', air(core(base), 0, base));
          add(age + 'InCloud', air(core(base + 1), 0, base + 0.4 * c.H * c.size * c.tall));
          for (let a = 0; a < 6; a++) add(age + 'Edge', air(0.6 * R * Math.cos(a), 0.6 * R * Math.sin(a), base - 200));
        }
        if (age) add('overTop', air(core(base + 1), 0, top + 60));
      }
      if (CA.list.some(q => q !== c && q.k > 0.02 && Math.hypot(q.x - c.x, q.z - c.z) < 4 * R + q.R * q.size)) continue;
      add('side', air(R * (1 + CA.SIDE.out), 0, base + 150));
      add('sideHigh', air(R * (1 + CA.SIDE.out), 0, top + CA.SIDE.over[1] + 20));
      // The shell: from the cloud's real edge out to 20% of its width
      for (const [k, n, m] of [['up', 1, 0], ['down', -1, 0], ['across', 0, 1], ['across', 0, -1]]) {
        let edge = 2 * R;
        while (edge > 0 && CA.depth(at.set(c.x - (ux * n + uz * m) * edge, base + 80, c.z - (uz * n - ux * m) * edge), base) < 0.15) edge -= 10;
        for (let q = 0.05; q <= 0.4; q += 0.05) add(k, air(n * (edge + 15 + q * R), m * (edge + 15 + q * R), base + 80));
      }
    }
  }
  return Object.fromEntries(Object.entries(M).map(([k, a]) => [k, k === 'young' || k === 'old' ? a.length : mean(a)]));
};`);

let bad = H.errors.length;
const NAMES = ['None', 'Weak', 'Medium', 'High', 'Very strong'],
  f = v => (v >= 0 ? '+' : '') + v.toFixed(2);
const check = (what, v, lo, hi) => {
  if (v >= lo && v <= hi) return;
  bad++;
  console.error(`${site}: ${what}: ${f(v)}, wanted ${lo} .. ${hi}`);
};

// 1. Round the clouds, by wind level: side lift only when the wind grows with height, sink as measured by aircraft, and a core that goes on up.
const SIDE = [0, 0, 1.8, 2, 2.8];
for (let level = 0; level < 5; level++) {
  const m = H.run(`measure(${level})`);
  console.log(
    `${site} ${NAMES[level]}: ` +
      Object.entries(m)
        .map(([k, v]) => `${k} ${f(v)}`)
        .join('  ')
  );
  check(`${NAMES[level]} wind, side lift`, m.side, 0.75 * SIDE[level] - 0.1, 1.05 * SIDE[level] + 0.05);
  check(`${NAMES[level]} wind, side lift far over the cloud`, m.sideHigh, -0.05, 0.05);
  check(`${NAMES[level]} wind, sink downwind`, m.down, level < 3 ? -1 : -1.6, -0.5); // (more in strong wind: the air comes down again there)
  check(`${NAMES[level]} wind, sink across the wind`, m.across, -1.1, -0.5);
  if (level === 1) check('Weak wind, sink upwind', m.up, -0.6, -0.1);
  // A cloud that is building pulls on; any other has weak lift from side to side, and that ends at base.
  check(`${NAMES[level]} wind, a building cloud's core at base against 120 m under it`, m.youngAtBase / m.youngUnder, 0.8, 2.2);
  check(`${NAMES[level]} wind, a building cloud's core inside it`, m.youngInCloud, 2, 6.5);
  check(`${NAMES[level]} wind, 120 m under a built cloud, against the thermal lower down`, m.oldUnder / m.oldLow, 0.4, 0.9);
  check(`${NAMES[level]} wind, a built cloud's core at base`, m.oldAtBase, 1, 2.4);
  check(`${NAMES[level]} wind, a built cloud's core inside it`, m.oldInCloud, -0.6, 1.2);
  check(`${NAMES[level]} wind, out toward the edge under a built cloud`, m.oldEdge, 1, 2.6);
  check(`${NAMES[level]} wind, built and dying clouds for each one that is building`, m.old / m.young, 1.5, 5);
  check(`${NAMES[level]} wind, over the cloud's top`, m.overTop, -0.6, 3);
}

// 2. Lower down nothing changes but for the weak lift under a cloud; far from any cloud the air over base is still and smooth; and there are no steps anywhere.
const r = H.run(`(() => {
  const rnd = U.makeRand(5), list = CA.list.slice(), res = { low: 0, still: 0, stillN: 0, rough: 0, step: 0 };
  const spot = (y0, y1) => at.set((rnd() - 0.5) * 9000, y0 + (y1 - y0) * rnd(), -5000 + 6000 * rnd());
  for (const level of [0, 3]) {
    weather(level, 900);
    for (let i = 0; i < 2500; i++) {
      spot(600, base - CA.REACH);
      const L = E.liftAt(at);
      CA.list.length = 0;
      const own = E.liftAt(at);
      // (between the two heights a cloud may only add weak lift)
      if (at.y <= base - CA.WEAK.all[0] ? own !== L : L < own - 1e-9 || L > Math.max(own, CA.WEAK.most)) res.low++;
      CA.list.push(...list);
    }
    // (few places are clear of every cloud, and how many are hit goes with the sky, which one more 3D object in the game is enough to change)
    for (let i = 0; i < 10000; i++) {
      spot(base + 1, base + 900);
      if (CA.list.some(c => c.k > 0 && Math.hypot(c.x - at.x, c.z - at.z) < 4 * c.R * c.size + 260)) continue;
      res.stillN++;
      res.still = Math.max(res.still, Math.abs(E.liftAt(at)));
      res.rough = Math.max(res.rough, E.cloudTurb(at));
    }
    const near = CA.list.filter(c => c.k > 0.3);
    for (let i = 0; i < 240; i++) {
      const c = near[Math.floor(rnd() * near.length)], a = rnd() * 6.283, s = (rnd() - 0.5) * 900, up = (rnd() - 0.5) * 1.6;
      let last = null;
      for (let q = -900; q < 900; q += 2) {
        at.set(c.x + Math.cos(a) * q - Math.sin(a) * s, base + 150 + up * q * 0.5, c.z + Math.sin(a) * q + Math.cos(a) * s);
        const L = E.liftAt(at),
          step = last === null ? 0 : Math.abs(L - last) / 2;
        last = L;
        if (step <= res.step) continue;
        // (some of the sites' own lift stops at a line: only what the clouds add counts)
        CA.list.length = 0;
        const own = E.liftAt(at);
        at.set(c.x + Math.cos(a) * (q - 2) - Math.sin(a) * s, base + 150 + up * (q - 2) * 0.5, c.z + Math.sin(a) * (q - 2) + Math.cos(a) * s);
        const ownStep = Math.abs(own - E.liftAt(at)) / 2;
        CA.list.push(...list);
        res.step = Math.max(res.step, step - ownStep);
      }
    }
  }
  return res; })()`);
console.log(`${site}: ${r.low} places changed lower down, ${r.stillN} places in clear air, steepest change ${r.step.toFixed(3)} m/s per m`);
check('places changed lower down', r.low, 0, 0);
check('places in clear air over base', r.stillN, 20, 1e9);
check('the climb of clear air over base', r.still, 0, 0.001);
check('how rough clear air over base is', r.rough, 0, 0.001);
check('the steepest change of the lift, m/s per m', r.step, 0, 0.2); // (the edge of a thermal's core is about 0.15)

// 3. A cloud and its thermal belong together: no lift in a cloud whose thermal does not get there, and a thermal that is strong 350 m under base
// goes on up into its cloud while that is building. High and Very strong wind, straight in and from one side: there the columns lean most.
const pair = H.run(`(() => {
  const res = { n: 0, dead: 0, strong: 0, stops: 0 };
  for (const level of [3, 4])
    for (const cross of [0, -40]) {
      wind.level = level;
      wind.dayCross = cross;
      wind.t = 900;
      E.update(1/60, 1/60);
      const V = wind.mean(base, {});
      for (const c of CA.list) {
        if (c.k < 0.95 || !c.band) continue;
        const core = y => { const back = c.lk * (SW.CLOUD.up - Math.min(0, y - base)) + c.fwd / V.speed; return E.liftAt(at.set(c.x - V.x * back, y, c.z - V.z * back)); },
          low = core(base - CA.REACH);
        if (c.S >= 1) {
          res.n++;
          if (low < 0.3 * c.S) res.dead++;
        }
        if (low >= 1.5 && c.young > 0.95) {
          res.strong++;
          if (core(base) < 0.5 * low) res.stops++;
        }
      }
    }
  return res; })()`);
console.log(
  `${site}: strong wind, ${pair.n} clouds with lift, ${pair.dead} of them with none under them; ${pair.strong} strong thermals, ${pair.stops} of them stop at base`
);
check('clouds with lift but none under them, share', pair.dead / pair.n, 0, 0.03);
check('strong thermals that stop at their cloud, share', pair.stops / pair.strong, 0, 0.03);

// 4. Straight over the middle of the clouds, where upwind turns into downwind, nothing jumps. A thermal's core can have its edge there, which is
// steep (0.14 in 60 skies) but smooth, so the limit is that of part 2. What finds a jump is the short step: 0.1 m, over which 0.02 m/s is too much.
const mid = H.run(`(() => {
  let most = 0;
  weather(3, 900);
  for (const c of CA.list) {
    if (c.k < 0.3) continue;
    for (const up of [60, 250]) {
      const y = base + up;
      for (let i = -80; i < 80; i++) {
        const q = i / 10, a = E.liftAt(at.set(c.x + q, y, c.z + q)), ta = E.cloudTurb(at), b = E.liftAt(at.set(c.x + q + 0.1, y, c.z + q + 0.1)), tb = E.cloudTurb(at);
        most = Math.max(most, Math.abs(a - b) / 0.141, Math.abs(ta - tb) / 0.141);
      }
    }
  }
  return most; })()`);
console.log(`${site}: steepest change over the middle of a cloud ${mid.toFixed(3)} m/s per m`);
check('the steepest change over the middle of a cloud, m/s per m', mid, 0, 0.2);

// 5. Under a cloud street the lift is even: nearly as strong at base as lower down (its clouds are built ones), and about as strong between two clouds as under those two.
const st = H.run(`(() => {
  wind.level = 2;
  Math.random = U.makeRand(11);
  for (let i = 0; i < 40 && !CA.list.some(c => !c.band); i++) E.world.newFlight();
  weather(2, 900);
  const line = CA.list.filter(c => !c.band && c.k > 0.5), M = { under: [], low: [], gap: [] };
  for (const c of line) {
    M.low.push(E.liftAt(at.set(c.x, base - 200, c.z)));
    M.under.push(E.liftAt(at.set(c.x, base, c.z)));
    const next = line.find(q => { const d = Math.hypot(q.x - c.x, q.z - c.z); return d > 300 && d < 500; });
    if (next) M.gap.push(E.liftAt(at.set((c.x + next.x) / 2, base, (c.z + next.z) / 2)) / mean([c, next].map(q => E.liftAt(at.set(q.x, base, q.z)))));
  }
  return { n: line.length, low: mean(M.low), under: mean(M.under), gap: mean(M.gap) }; })()`);
console.log(
  `${site}: cloud street of ${st.n} clouds, lift 200 m under base ${f(st.low)}, at base ${f(st.under)}, between two clouds ${st.gap.toFixed(2)} of that under them`
);
check('clouds in a street', st.n, 5, 1000);
check('a street at base against 200 m lower', st.under / st.low, 0.65, 1.1);
check('a street between two clouds against under them', st.gap, 0.5, 1.3);
console.log(bad ? `${site}: ${bad} wrong` : `${site}: all well`);
process.exit(bad ? 1 : 0);
