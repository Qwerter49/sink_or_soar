/* What sets one Full day apart from the next (src/sim/day-weather.js; docs/FULL-DAY.md, "No two days alike"): how often the wind is off by the hour,
   the days that blow over the back, the days that over-develop, and what each does to the launch, the lift and the light.
   Run: node tests/day-weather.cjs [rootDir]
   Uses: harness.cjs. */
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const check = (what, ok) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${what}`);
};
const pct = share => `${Math.round(100 * share)}%`,
  near = (a, b, by) => Math.abs(a - b) <= by;

// 1. The draw, over 20,000 days with random numbers in a fixed order
H.run(`var seeded = n => { let a = n >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  var W = SW.dayWeather, dice = seeded(7), days = Array.from({ length: 20000 }, () => W.draw('chance', dice)),
    share = kind => days.filter(d => d.kind === kind).length / days.length,
    off = (list, h) => list.filter(d => W.shape(d, h, {}).veer > 0.5).length / list.length,
    usual = days.filter(d => d.kind === 'usual'), back = days.filter(d => d.kind === 'back'), over = days.filter(d => d.kind === 'develops');`);
check(`${pct(H.run(`share('develops')`))} of the days over-develop, one in five`, near(H.run(`share('develops')`), 0.2, 0.01));
check(`${pct(H.run(`share('back')`))} blow over the back`, near(H.run(`share('back')`), 0.15, 0.01));
const byHour = [9, 10.5, 12, 14, 16, 19].map(h => H.run(`off(usual, ${h})`));
check(
  `on the others the wind is off at 9, 10:30, 12, 2, 4 and 7: ${byHour.map(pct).join(', ')}`,
  byHour[0] === 0 && [1, 2, 3, 4].every(i => byHour[i] > byHour[i - 1]) && byHour[4] > 0.3 && byHour[4] < 0.55 && byHour[5] < 0.2
);
check(
  '...and no two of its spells touch',
  H.run('days.every(d => d.spells.every((s, i) => s.till > s.at && (!i || s.at > d.spells[i - 1].till)))')
);
check('a day over the back has it from behind all through the peak', H.run('[13, 14, 15, 16, 16.5].every(h => off(back, h) === 1)'));
const peak = H.run('over.filter(d => d.over.from >= 12.75 && d.over.from <= 14.75).length / over.length');
check(`${pct(peak)} of the over-developed days begin it at the peak`, peak > 0.85 && peak < 1);
check('steady stays steady', H.run(`W.draw('steady').spells.length`) === 0);

// 2. What it does. A Medium day of each kind, over a quarter of an hour of the wind's clock
H.run(`store.set('mode', 'free'); mode = 'free'; worldKey = 'lookout'; readInput = () => {}; resetRun();
  var put = (plan, hour) => { wind.level = 2; wind.dayCross = wind.dayOff = 0; SW.day.weather = plan; SW.day.start(hour); };
  var turned = aim => ({ kind: 'usual', spells: [{ at: 12, till: 16, aim }], over: null }),
    grown = { kind: 'develops', spells: [], over: { from: 13, full: 14, clears: 17 } };
  var ramp = () => { let good = 0, head = 0, n = 0; for (let t = 0; t < 900; t += 0.5, n++) { wind.t = t; updateLaunchWind(0); good += launchWindGrade()[1] ? 1 : 0; head += LW.head / MPH; }
    return { good: good / n, head: head / n, can: SW.dayWind.launchable() }; };
  var ridge = () => { let sum = 0, n = 0; for (let t = 0; t < 300; t += 5, n++) { wind.t = t; sum += SW.ridgeLift.inst.lookout.lift(new V3(0, S.launchG + 40, E.world.start.z - 60)); } return sum / n; };
  var lifts = () => E.world.rivalThermals(500).filter(q => !q.ymin && q.w > 1).length;`);
const ramp = (plan, hour) => H.run(`put(${plan}, ${hour}); ramp()`),
  plain = ramp('null', 14),
  cross = ramp('turned(60)', 14),
  far = ramp('turned(-85)', 14),
  behind = ramp('turned(150)', 14);
check(`2 PM, Medium: a good moment to launch ${pct(plain.good)} of the time`, plain.good > 0.5 && plain.can);
check(`...with the wind 60 degrees off ${pct(cross.good)}: hard, not hopeless`, cross.good > 0.03 && cross.good < 0.6 * plain.good);
check(`...85 degrees off ${pct(far.good)}, and nobody goes`, far.good < 0.1 && !far.can);
check(
  `...from behind ${pct(behind.good)}, ${(-behind.head).toFixed(1)} mph on the tail`,
  behind.good === 0 && behind.head < -4 && !behind.can
);
check('...and it is back before and after', H.run('[11.9, 16.1].every(h => (put(turned(150), h), SW.dayWind.launchable()))'));
check(
  'the nearest hour to launch round 2 PM is found',
  H.run('put(turned(150), 14); const h = SW.dayWind.launchHour(14); (h < 12.2 || h > 15.8) && SW.day.hour === 14')
);
// An autopilot that waits up to two minutes for a good moment and holds the wings level: how many of 12 launches fly away
H.run(`var launches = aim => { let away = 0; for (let i = 0; i < 12; i++) { resetRun(); put(aim === null ? null : turned(aim), 14); resetPilot(); newLaunchCycle(); LW.ph = [i, 3 * i, 7 * i, 11 * i]; state = 'ready'; wind.t = i * 37;
    for (let w = 0; w < 480 && !launchWindGrade()[1]; w++) { wind.t += 0.25; updateLaunchWind(0.25); }
    updateLaunchWind(0); state = 'launch'; S.lA = S.lB = 0;
    for (let t = 0; t < 12 && (state === 'launch' || state === 'flying'); t += 1 / 60) { const run = state === 'launch'; input.pitch = run ? clamp(0.12 + S.lA / 12, -1, 1) : 0; input.roll = run ? clamp(-S.lB / 10, -1, 1) : 0;
      wind.t += 1 / 60; flyStep(1 / 60, 0); }
    if (state === 'flying') away++; } state = 'ready'; return away / 12; };`);
const away = [null, 60, 80, 150].map(aim => H.run(`launches(${aim})`));
check(`launches that fly away: ${away.map(pct).join(', ')} (as ever, 60 and 80 degrees across, from behind)`, away[0] > 0.75 && away[1] > 0 && away[1] < 0.8 && away[2] < 0.3 && away[3] < 0.2); // prettier-ignore
const face = [H.run('put(null, 14); ridge()'), H.run('put(turned(150), 14); ridge()')];
check(
  `the ridge lifts ${face[0].toFixed(1)} m/s, and sinks ${(-face[1]).toFixed(1)} with the wind over the back`,
  face[0] > 0.4 && face[1] < -0.3
);

const sky = (plan, hour) => H.run(`put(${plan}, ${hour}); ({ ...SW.day.now, lifts: lifts(), ridge: ridge() })`),
  before = sky('grown', 12.9),
  was = sky('null', 12.9),
  on = sky('grown', 14.5),
  normal = sky('null', 14.5),
  after = sky('grown', 18.75);
check(
  'before it begins an over-developing day is like any other',
  ['cloud', 'strength', 'wind', 'grey', 'lifts'].every(k => before[k] === was[k])
);
check(
  `at 2:30 PM its clouds are ${on.cloud} times as big, ${on.lifts} thermals work (${normal.lifts} on another day), the ridge gives ${on.ridge.toFixed(2)} m/s (${normal.ridge.toFixed(2)})`,
  on.cloud === 2 && on.cover === 1 && on.lifts === 0 && normal.lifts > 10 && on.ridge < 0.4 * normal.ridge && on.grey === 1
);
check('no glass-off that evening, also when the sky has opened', after.grey === 0 && after.glass === 0 && sky('null', 18.75).glass === 1);

// 2b. North and south days, where there is a tug (src/sim/aerotow.js)
H.run(`var dice2 = seeded(7), towDays = Array.from({ length: 20000 }, () => W.draw('chance', dice2, true)),
    share2 = kind => towDays.filter(d => d.kind === kind).length / towDays.length;
  var alongField = y => { const [n, s] = E.world.places.gazebos, L = Math.hypot(n.x - s.x, n.z - s.z), w = SW.wind.mean(y, {}); return (w.x * (s.x - n.x) + w.z * (s.z - n.z)) / L / w.speed; };`);
check('without a tug no day is a north or south day', H.run(`share('north') + share('south')`) === 0);
const [north, south] = [H.run(`share2('north')`), H.run(`share2('south')`)];
check(`with one ${pct(north)} are north days and ${pct(south)} south days`, near(north, 0.1, 0.01) && near(south, 0.1, 0.01));
check(
  '...taken from the usual days: as many over-develop or blow over the back as before',
  near(H.run(`share2('develops')`), 0.2, 0.01) && near(H.run(`share2('back')`), 0.15, 0.01)
);
for (const [kind, way] of [
  ['north', 1],
  ['south', -1]
]) {
  // prettier-ignore
  const at = H.run(`put(W.draw('${kind}'), 13); [alongField(E.world.places.gazebos[0].y + 10), alongField(S.launchG), alongField(1500), SW.day.now.veer, SW.dayWind.launchable()]`);
  check(
    `a ${kind} day blows along the landing field, in the field, at launch and high up`,
    at.slice(0, 3).every(a => a * way > 0.97) && at[3] === 1,
    at
      .slice(0, 3)
      .map(a => a.toFixed(2))
      .join(' ')
  );
  check('...from dawn to dusk', H.run(`[7, 10, 16, 20].every(h => W.shape(W.draw('${kind}'), h, {}).veer === 1)`));
  check('...and the day is told by its name', H.run(`W.happened(W.draw('${kind}'), 9)`) === kind && H.run(`W.towDay(W.draw('${kind}'))`));
}
check('a north day has too much wind across the launch', !H.run(`put(W.draw('north'), 14); SW.dayWind.launchable()`));
check('...a south day has it from behind', H.run(`put(W.draw('south'), 14); ramp().head`) < -2);

// 3. Every other flight
check('midday knows nothing of it', H.run(`SW.day.stop(); const m = SW.day.now; [m.veer, m.grey, m.grown, SW.day.weather === null].join()`) === '0,0,0,true'); // prettier-ignore
process.exit(bad ? 1 : 0);
