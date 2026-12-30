/* The thermals, clouds and the glass-off of a Full day at Lookout (src/sim/day-lift.js) do what the plan says (docs/FULL-DAY.md, "Thermals and the glass-off"),
   and a midday flight has the ones it always had.
   Run: node tests/day-lift.cjs [rootDir]
   Uses: harness.cjs. */
'use strict';
Date.now = () => 1766600000000; // (the thermals north of Lookout start from the clock: this gives every run the same sky)
const H = require('./harness.cjs')(process.argv[2], 1, true); // (own ids: a new object in the world draws no other sky)
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const check = (what, ok) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${what}`);
};
const feet = m => Math.round((m - H.run('SW.day.LZ_ASL')) / 0.3048 / 10) * 10; // over the landing field

/* In the game. setHour(hour): that hour of a Full day (null: midday), Medium wind.
     clouds()   over the next half hour: how many cumulus there are at a time, how many of them stand over Lookout, how big and where their base is
     climbs()   an autopilot circles in the strongest thermals within 6 km of launch, 100 m over launch: its climb rates over 40 s, m/s, best first */
H.run(`store.set('mode', 'free'); mode = 'free'; worldKey = 'lookout'; readInput = () => {}; resetRun();
  var geo = SW.lookoutLift.geo, setHour = (hour, pick = 2) => { wind.level = pick; wind.dayCross = wind.dayOff = 0; wind.t = 0; if (hour === null) SW.day.stop(); else SW.day.start(hour); };
  var clouds = () => { const out = { all: 0, lookout: 0, size: 0, high: 0 }, times = 6;
    for (let i = 0; i < times; i++) { wind.t = 300 * i; E.update(1 / 60, 1 / 60);
      for (const c of SW.cloudAir.list) { if (c.k < 0.1 || c.x > 16000 || c.x < -13000) continue; out.all++; out.size += c.size; out.high += c.tall;
        if (geo.rimZ(c.x) - c.z < 700) out.lookout++; } }
    out.size /= out.all || 1; out.high /= out.all || 1; out.all /= times; out.lookout /= times; return out; };
  var ahead = new V3(0, 0, -1), wing = new V3();
  var circle = th => { const y = S.launchG + 100, V = wind.mean(y, {}), s = (th.lk || 0) * (y - (th.g0 || 0));
    placeFlying(ahead.clone(), th.x + V.x * s + 12, y, th.z + V.z * s); const from = S.pos.y; let t = 0;
    for (; t < 40 && state === 'flying'; t += 1 / 60) { wing.set(1, 0, 0).applyQuaternion(S.q); input.pitch = 0; input.roll = clamp((0.5 + Math.asin(clamp(wing.y, -1, 1))) * 3, -1, 1); flyStep(1 / 60, 0); }
    return (S.pos.y - from) / t; };
  var climbs = () => { const got = []; for (const t of [0, 400, 800]) { wind.t = t;
      const near = E.world.rivalThermals(t).filter(q => !q.ymin && Math.hypot(q.x, q.z) < 6000).sort((a, b) => b.w - a.w).slice(0, 4);
      for (const th of near) { wind.t = t; got.push(circle(th)); } }
    return got.sort((a, b) => b - a); };`);
const at = hour => H.run(`setHour(${hour}); [clouds(), climbs(), E.world.cloudBase]`),
  best = list => list.slice(0, 4).reduce((sum, v) => sum + v, 0) / 4,
  fpm = v => Math.round((v * 196.85) / 10) * 10;

// 1. By the hour
const midday = at(null);
for (const hour of [7, 9, 10.95]) {
  const [sky, lifts] = at(hour);
  check(`${H.run(`SW.day.text(${hour})`)}: an empty sky and no thermals`, sky.all === 0 && !lifts.length);
}
{
  const [sky, lifts, base] = at(11.25);
  check(
    `11:15 AM: the first clouds, ${sky.all.toFixed(0)} small ones, none over Lookout, base ${feet(base)} ft over the landing field, climbs ${fpm(best(lifts))} ft a minute`,
    sky.all > 1 && sky.all < 8 && sky.lookout === 0 && sky.size < 0.3 && best(lifts) < 1
  );
}
{
  const [sky, lifts] = at(12);
  check(
    `Noon: ${sky.all.toFixed(0)} clouds, ${sky.lookout.toFixed(0)} over Lookout, climbs ${fpm(best(lifts))}`,
    sky.all > 25 && sky.all < 60 && sky.lookout < 1 && best(lifts) < 0.75 * best(midday[1])
  );
}
{
  const [sky, , base] = at(13);
  check(
    `1 PM: ${sky.all.toFixed(0)} clouds, only ${sky.lookout.toFixed(0)} over Lookout yet, base ${feet(base)} ft`,
    sky.lookout < 0.15 * midday[0].lookout && feet(base) === 4000
  );
}
{
  const [sky, lifts] = at(14);
  check(
    `2 PM: as many as at midday (${sky.all.toFixed(0)}, ${midday[0].all.toFixed(0)}), climbs ${fpm(best(lifts))} (${fpm(best(midday[1]))})`,
    Math.abs(sky.all - midday[0].all) < 3 && Math.abs(best(lifts) - best(midday[1])) < 0.2
  );
}
{
  const [sky, lifts, base] = at(17);
  check(
    `5 PM: ${sky.all.toFixed(0)} flat clouds, base ${feet(base)} ft, climbs ${fpm(best(lifts))}`,
    sky.all < 0.4 * midday[0].all && sky.high < 0.65 * midday[0].high && feet(base) === 6900 && best(lifts) < 0.4 * best(midday[1])
  );
}
check('6 PM: no thermal worth a stop, a few scraps of cloud', !at(18)[1].length && at(18)[0].all > 2 && at(18)[0].size < 0.5);
check('7:05 PM: an empty sky', at(19.1)[0].all === 0);

/* 2. Rough edges: straight through the middle of a thermal in calm air, 100 m over launch. The strongest turbulence on the way, and the same half
   way in the core. */
const rough = hour =>
  H.run(`(() => { setHour(${hour}, 0); const y = S.launchG + 100, lasts = q => E.world.rivalThermals(40).some(p => p.w > 1 && Math.hypot(p.x - q.x, p.z - q.z) < 5), // (they come and go)
      th = E.world.rivalThermals(0).filter(q => !q.ymin && q.w > 1 && lasts(q)).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    placeFlying(ahead.clone(), th.x, y, th.z + 2 * th.r); let edge = 0, core = 0;
    for (let t = 0; t < 40 && S.pos.z > th.z - 2 * th.r; t += 1 / 60) { input.pitch = input.roll = 0; flyStep(1 / 60, 0); edge = Math.max(edge, turb.I); if (Math.abs(S.pos.z - th.z) < 0.2 * th.r) core = Math.max(core, turb.I); }
    return [edge, core]; })()`);
const [noonEdge, noonCore] = rough(12),
  [peakEdge] = rough(15),
  [lateEdge] = rough(17),
  [middayEdge] = rough(null);
check(
  `with no wind, the edges at noon are rough (${noonEdge.toFixed(2)}), the core is smooth (${noonCore.toFixed(2)})`,
  noonEdge > 0.3 && noonCore < 0.05
);
check(
  `...and at 3 PM, at 5 PM and at midday the edges are as smooth as they were (${[peakEdge, lateEdge, middayEdge].join(', ')})`,
  !peakEdge && !lateEdge && !middayEdge
);

/* 3. The glass-off: beats of 3 km along the ridge, 150 m out from the edge (or `out`), starting 60 m over launch. Returns the climb in feet a
   minute, the highest point over launch in feet, and the strongest turbulence. */
H.run(`var beat = (glider, pick, hour, minutes = 3, out = 150) => { applyGlider(glider); setHour(hour, pick); let way = 1, bumps = 0, top = 0, t = 0;
    placeFlying(new V3(1, 0, 0), 0, S.launchG + 60, geo.rimZ(0) - out); const from = S.pos.y;
    for (; t < minutes * 60 && state === 'flying'; t += 1 / 60) {
      if (Math.abs(S.pos.x) > 1500) way = -Math.sign(S.pos.x);
      const tooFar = geo.rimZ(S.pos.x) - S.pos.z - out, want = Math.atan2(clamp(tooFar / 150, -0.6, 0.6), way); let turn = want - Math.atan2(S.vdir.z, S.vdir.x);
      turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI; wing.set(1, 0, 0).applyQuaternion(S.q);
      input.pitch = 0; input.roll = clamp((clamp(turn * 0.9, -0.5, 0.5) + Math.asin(clamp(wing.y, -1, 1))) * 3, -1, 1); flyStep(1 / 60, 0);
      if (hour !== null) SW.day.tick(1 / 60, 1); bumps = Math.max(bumps, turb.I); top = Math.max(top, S.pos.y); }
    return { fpm: Math.round((S.pos.y - from) * 196.85 / t), top: Math.round((top - S.launchG) * 3.28), bumps }; };`);
const beat = (...how) => H.run(`beat(${how.map(v => JSON.stringify(v)).join()})`);
for (const glider of ['falcon', 'sport', 'rx']) {
  const { fpm: rate, bumps } = beat(glider, 0, 18.75, 10);
  check(
    `6:45 PM, no wind, ${glider}: ${rate} ft a minute flying up and down the ridge blindly, without a bump`,
    Math.abs(rate) < 70 && bumps < 0.01
  );
}
{
  const { fpm: rate, bumps } = beat('falcon', 2, 18.75);
  check(`...in Medium wind ${rate}, still smooth`, Math.abs(rate) < 200 && bumps < 0.03);
  const { fpm: valley } = beat('falcon', 0, 18.75, 3, 2500);
  check(`...out over the valley it sinks ${-valley}, slower than the 290 of still air`, valley > -240 && valley < -100);
  const { top } = beat('falcon', 0, 18.5, 40);
  check(`...and in 40 minutes gets ${top} ft over launch`, top > 300 && top < 1100);
  // In the best of it, and between two swells; and the sun decides where and when
  const land = 'SW.lookoutLift.evening',
    lift = (hour, x, over = 60, t = 0) => H.run(`(setHour(${hour}, 0), SW.dayLift.glassOff(${land}, ${x}, 150, ${over}, 200, ${t}))`),
    row = Array.from({ length: 40 }, (_, i) => lift(18.75, -2000 + 100 * i));
  check(
    `...it is uneven: ${Math.min(...row).toFixed(1)} to ${Math.max(...row).toFixed(1)} m/s along 4 km`,
    Math.min(...row) < 1.3 && Math.max(...row) > 1.9
  );
  const wait = Array.from({ length: 20 }, (_, i) => lift(18.75, 0, 60, 60 * i));
  check('...and changes while you stay in one place', Math.max(...wait) - Math.min(...wait) > 0.5);
  check('...nothing is left of it 1,640 ft over launch', lift(18.75, 0, 500) === 0 && lift(18.75, 0, 400) < 0.7);
  const leaves = H.run(`[-6000, 0].map(x => SW.dayLift.sunLeaves(${land}, x, ${land}.rimZ(x) - 160))`);
  check(
    `where a hill shades the face from ${H.run(`SW.day.text(${leaves[0]})`)} it stops there and then`,
    leaves[0] < 19 && lift(18.4, -6000) > 0.2 && lift(19.05, -6000) === 0
  );
  check(
    `at launch the sun leaves at ${H.run(`SW.day.text(${leaves[1]})`)}, and nothing is left`,
    leaves[1] > 19.75 && leaves[1] < 20 && lift(19.8, 0) > 0 && lift(19.93, 0) === 0
  );
  const [before, after] = [beat('falcon', 0, 17.5, 1), beat('falcon', 0, 19.93, 1)];
  check(`at 5:30 PM and just before sunset it only sinks (${-before.fpm}, ${-after.fpm})`, before.fpm < -240 && after.fpm < -150);
}

// 4. Every thermal has its turn, and at midday none is held back
const turns = H.run(
  `setHour(null); [SW.dayLift.works({}), SW.dayLift.cloud({}), SW.dayLift.edgeRough(1), S.thermEdge, SW.dayLift.glassOff(SW.lookoutLift.evening, 0, 100, 100, 100, 0)]`
);
check('midday: every thermal and its cloud at full, no rough edges added, no glass-off', turns.join() === '1,1,0,0,0');
process.exit(bad ? 1 : 0);
