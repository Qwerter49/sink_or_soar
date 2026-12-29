/* The wind of a Full day at Lookout (src/sim/day-wind.js) does what the plan says (docs/FULL-DAY.md, "Wind and roughness"), and a midday flight
   has the wind it always had.
   Run: node tests/day-wind.cjs [rootDir]
   Uses: harness.cjs. */
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const check = (what, ok) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${what}`);
};
const near = (a, b, share) => Math.abs(a - b) <= share * Math.abs(b),
  mph = v => (v * 2.237).toFixed(1);

// The air at an hour (null: midday) with a wind pick, over a quarter of an hour of the wind's clock: m/s, averages
H.run(`store.set('mode', 'free'); mode = 'free'; worldKey = 'lookout'; readInput = () => {};
  var setHour = (pick, hour) => { store.set('windLevel', String(pick)); resetRun(); wind.level = pick; wind.dayCross = wind.dayOff = 0;
    if (hour === null) SW.day.stop(); else SW.day.start(hour); };
  var air = (pick, hour) => { setHour(pick, hour); const lz = E.world.lz, g = E.groundAt(lz.x, lz.z), o = {}, f = {}; let head = 0, field = 0, bumps = 0, n = 0;
    for (let t = 0; t < 900; t += 0.5, n++) { wind.t = t; launchWindIn(0, o); head += o.speed * Math.cos(o.from * DEG);
      field += windAt(g + 10, f).speed; S.pos.set(lz.x, g + 25, lz.z); S.agl = 25; S.airT = 60; S.lift = 0; updateWind(); turbulence(); bumps += turb.I; }
    return { head: head / n, field: field / n, bumps: bumps / n }; };`);
const air = (pick, hour) => H.run(`air(${pick}, ${hour})`);

// 1. By the hour, for every pick
for (const pick of [0, 1, 2, 3, 4]) {
  const name = H.run(`WLEVELS[${pick}].name`),
    [mid, dawn, ten, peak, eve] = [null, 7, 10, 15, 18].map(h => air(pick, h));
  check(
    `${name}: at 7 AM ${mph(-dawn.head)} mph from behind, and none on the landing field`,
    -dawn.head > 1.3 && -dawn.head < 1.8 && dawn.field < 0.05
  );
  if (!pick) {
    check(
      'None: calm for the rest of the day',
      [ten, peak, eve].every(a => Math.abs(a.head) < 0.01 && a.field === 0 && a.bumps === 0)
    );
    continue;
  }
  check(`...at 3 PM the average of the pick, ${mph(peak.head)} mph (midday ${mph(mid.head)})`, near(peak.head, mid.head, 0.03));
  check(
    `...at 10 AM ${mph(ten.head)} mph and at 6 PM ${mph(eve.head)}, up the hill`,
    near(ten.head, 0.38 * mid.head, 0.12) && near(eve.head, 0.7 * mid.head, 0.1)
  );
  check(`...the landing field at 3 PM gets ${mph(peak.field)} mph, about 60% of launch`, near(peak.field, 0.62 * peak.head, 0.15));
  check(
    `...and is ${(peak.bumps / mid.bumps).toFixed(1)} times as rough as at midday, smooth at 10 AM`,
    near(peak.bumps, 1.55 * mid.bumps, 0.12) && ten.bumps < 0.1 * mid.bumps
  );
}

// 2. The night wind lies on the slope only, and sinks with it
const over = (x, z, up) =>
  H.run(`setHour(2, 7); wind.t = 0; S.pos.set(${x}, E.gridH(${x}, ${z}) + ${up}, ${z});
    [updateWind().speed, SW.ridgeLift.inst.lookout.info(S.pos).sink]`);
const [low, sinks] = over(0, -400, 20),
  [high, still] = over(0, -400, 150),
  [valley] = over(0, -1500, 20);
check(
  `7 AM, 20 m over Lookout's slope: ${mph(low)} mph downhill, sinking at ${Math.round(sinks * 196.85)} ft a minute`,
  low > 1.2 && sinks > 0.3 && sinks < 0.9
);
check('...150 m over it and over the valley: calm', high < 0.05 && still < 0.05 && valley < 0.05);

// 3. The line on the ramp
const says = hour => H.run(`setHour(2, ${hour}); resetPilot(); wind.t = 5; updateLaunchWind(0); launchWindGrade()`);
check(`7:30 AM: "${says(7.5)[0]}"`, says(7.5)[0].startsWith('FROM BEHIND') && !says(7.5)[1]);
check(`9:05 AM: "${says(9.08)[0]}"`, says(9.08)[0] === 'CALM');
check(`6 PM: "${says(18)[0]}"`, says(18)[1]);

// 4. A morning with a light headwind instead, and a calm one (which kind it is: modes/full-day.js; launching in it: tail-launch.cjs)
const morning = (mph, hour) => {
  H.run(`SW.day.fromBehind = ${mph} * MPH`);
  const a = air(0, hour);
  H.run('SW.day.fromBehind = 3.5 * MPH');
  return +mph && a.head / 0.44704;
};
check(
  `a headwind morning of 4 mph: ${morning(-4, 7).toFixed(1)} mph up the hill at 7, gone by 10`,
  near(morning(-4, 7), 4, 0.1) && Math.abs(morning(-4, 10)) < 0.01
);
check('a calm morning is calm', Math.abs(morning(0, 7)) < 0.01);
const puffs = H.run(`(() => { setHour(0, 7); const v = []; for (let t = 0; t < 300; t += 0.5) { wind.t = t; launchWindIn(0, {}); updateLaunchWind(0); v.push(-LW.head / MPH); } return [Math.min(...v), Math.max(...v)]; })()`); // prettier-ignore
check(
  `the wind from behind comes in puffs: ${puffs.map(v => v.toFixed(1)).join(' to ')} mph`,
  puffs[0] < 0.8 * 3.5 && puffs[1] > 1.2 * 3.5
);

// 5. A midday flight
const same = H.run(
  `setHour(3, null); wind.t = 123; const a = windAt(700, {}), b = windHere(new V3(0, 700, -100), {}); [a.x === b.x, a.z === b.z, SW.dayWind.swell(), E.world.start.back]`
);
check('midday: no night wind, all of the swells, and the place on the ramp by the wind pick', same.join() === 'true,true,1,3');
process.exit(bad ? 1 : 0);
