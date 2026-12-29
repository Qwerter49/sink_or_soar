/* The full summer day's clock (src/sim/day.js) says what the plan promises (docs/FULL-DAY.md), and every other flight stays at Midday.
   Run: node tests/day.cjs
   Uses: harness.cjs. */
'use strict';
const H = require('./harness.cjs')();
let bad = H.errors.length;
const check = (what, ok) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${what}`);
};
const D = H.run('SW.day'),
  near = (a, b, by) => Math.abs(a - b) <= by,
  feet = m => (m - D.LZ_ASL) / 0.3048; // height over the landing field

// 1. Midday: what the simulation always had, and the clock stands still.
check('no full day is running at the start', !D.on && D.now === D.MIDDAY);
check('Midday has the cloud base the game had', D.now.base === H.run('SW.CLOUD.base'));
check(
  'Midday leaves wind, gusts, landing field and thermals alone',
  ['wind', 'gusts', 'field', 'strength', 'places', 'width', 'edges'].every(k => D.now[k] === 1)
);
check('Midday has no fog, night wind or glass-off', !D.now.fog && !D.now.night && !D.now.glass);
D.tick(3600, D.PACE.rush);
check('the clock does not move at Midday', D.now === D.MIDDAY);

// 2. The plan's table: hour, cloud base (ft over the landing field), wind (share of the pick), thermal strength, places, width, edges
const PLAN = [
  [11.5, 2900, 0.65, 0.5, 0.15, 0.65, 1.45],
  [12, null, 0.75, 0.7, 0.4, 0.7, 1.5],
  [13, 4000, 0.9, 0.9, 0.75, 0.85, 1.25],
  [14, 4750, 1, 1, 1, 1, 1],
  [15, 5500, 1, 1, 1, 1, 0.95],
  [16, 6250, 1, 0.9, 0.75, 1.1, 0.8],
  [17, 6900, 0.85, 0.45, 0.25, 1.15, 0.5],
  [18, 7000, 0.7, 0.15, 0.05, 1.15, 0.2]
];
for (const [hour, base, wind, strength, places, width, edges] of PLAN) {
  const n = D.at(hour);
  check(
    `${D.text(hour)} as planned`,
    (base === null || near(feet(n.base), base, 1)) &&
      Object.entries({ wind, strength, places, width, edges }).every(([k, v]) => near(n[k], v, 1e-9))
  );
}
const hours = [];
for (let h = D.SUNRISE; h <= D.SUNSET; h += 0.25) hours.push([h, D.at(h)]);
check('no thermals before 11 or after 6:30', hours.every(([h, n]) => (h >= 11 && h < 18.5) || n.strength * n.places === 0)); // prettier-ignore
check('the wind from behind is gone by 10, the fog by 11', D.at(10).night === 0 && D.at(9).night > 0 && D.at(11).fog === 0 && D.at(7).fog === 1); // prettier-ignore
check(
  'the landing field is roughest at 3 PM',
  hours.every(([, n]) => n.field <= D.at(15).field)
);
check('the glass-off is after 6 PM', D.at(17.5).glass === 0 && D.at(18.75).glass > 0.8 && D.at(20).glass === 0);
check(
  'every number is a number all day',
  hours.every(([, n]) => Object.values(n).every(Number.isFinite))
);

// 3. The sun: up at 7 behind launch, highest at 1:30, down at 8 over Sand Mountain
const rise = D.sunAt(7),
  noon = D.sunAt(13.5),
  set = D.sunAt(20);
check(`sunrise at 7:00 (${rise.el.toFixed(2)} deg up at ${rise.az.toFixed(0)})`, near(rise.el, -0.83, 0.1) && near(rise.az, 78, 1.5));
check(`highest at 1:30 PM (${noon.el.toFixed(1)} deg)`, near(noon.el, 64, 1) && near(noon.az, 180, 0.5));
check(`sunset at 8:00 (${set.el.toFixed(2)} deg up at ${set.az.toFixed(0)})`, near(set.el, -0.83, 0.1) && near(set.az, 282, 1.5));

// 4. The clock: real time in the air, half an hour a minute on top, an hour in two and a half seconds with the button held, and it stops at dusk, 20 minutes after sunset
D.start(12);
D.tick(60, D.PACE.air);
check('a minute of flying is a minute', near(D.hour, 12 + 1 / 60, 1e-9));
D.start(12);
D.tick(60, D.PACE.wait);
check('a minute of waiting on the ramp is half an hour', near(D.hour, 12.5, 1e-9));
D.tick(60, D.PACE.setup);
check('a minute at the set-up area is two minutes', near(D.hour, 12.5 + 2 / 60, 1e-9));
D.start(12);
for (let i = 0; i < 150; i++) D.tick(1 / 60, D.PACE.rush);
check('two and a half seconds with the button held is an hour', near(D.hour, 13, 1e-6));
check('the numbers follow the clock', near(D.now.base, D.at(13).base, 0.01));
D.start(19.99);
D.tick(60, D.PACE.air);
check('sunset does not end the day yet', D.hour > D.SUNSET && !D.over);
D.tick(3600, D.PACE.air);
check('the clock stops at 8:20 PM', D.hour === D.DUSK && near(D.DUSK, 20 + 1 / 3, 1e-9) && D.over);
D.start(0);
check('the day begins at 6:40 AM', D.hour === D.DAWN && D.text(D.DAWN) === '6:40 AM' && D.sunAt(D.DAWN).el < -4 && D.sunAt(D.DUSK).el < -4);
D.stop();
check('stop() goes back to Midday', D.now === D.MIDDAY && !D.on && !D.over);
check('the time in words', [7, 11.999, 12, 13.5, 20].map(D.text).join() === '7:00 AM,11:59 AM,12:00 PM,1:30 PM,8:00 PM');

process.exit(bad ? 1 : 0);
