/* The morning fog of a Full day at Lookout (src/render/valley-fog.js) comes and goes as the plan says (docs/FULL-DAY.md, "How the fog leaves the
   mountain"), a day can have less of it or none (modes/full-day.js), 7 days in 10 of a competition there have the last of it (modes/comp.js), and
   no other flight has any.
   Run: node tests/day-fog.cjs
   Uses: page.cjs, three (npm install). How it looks: tests/playtest/full-day.cjs. */
'use strict';
const { open } = require('./page.cjs');
let bad = 0;
const check = (what, ok) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${what}`);
};
const PICKS = ['None', 'Weak', 'Medium', 'High', 'Very strong'];

(async () => {
  // (with a 7-day competition as an earlier build saved it, on its second day)
  const begun = { day: 1, days: [{ task: 'xco', w: 'lookout', rows: [] }], order: [], winds: [1, 2], out: [], tasks: ['xco', 'xcp', 'xcs', 'xcr', 'xct', 'xc7', 'xc9'].map(task => ['lookout', task]) }; // prettier-ignore
  const P = open({
    saved: { flights: 3, world: 'lookout', mode: 'free', windLevel: 2, dayKind: 'full', glider: 'falcon' },
    storage: { 'comp7.open.v1.lookout': JSON.stringify(begun) }
  });
  await P.wait(2);
  await P.click('CUSTOM FLIGHT');
  await P.click('Lookout');
  await P.click('Free flight');
  await P.click('Full day');
  await P.click('Thick'); // all the fog there can be
  await P.click('#btnFly');
  await P.wait(60, "state === 'setup'");
  /* In the game. fogAt(hour, pick) puts a Full day there and gives, each 0..1 on average,
       valley   how much of the flat floor has fog
       foot     how much of Lookout's foot, up to 80 m over the landing field, has
       shaded   how much fog clings to Lookout's west slope where the sun comes after 9:15...
       sunny    ...and where it comes before 8:45
       launch   the most there is within 40 m of launch and higher than 20 m below it
     and seen (how much of the landing field you see from launch through the fog), top (m over the landing field, the highest over the floor) and
     thick (1/m). The page has no graphics chip: it is told that it has one that can hold the map of the hills' shadows, which tells the fog when the
     sun gets where. */
  P.run(`E.renderer.capabilities = { isWebGL2: true, maxVertexTextures: 16, getMaxAnisotropy: () => 1 };
  var floor = [], foot = [], slope = [], top0 = SW.day.LZ_ASL, Fog = SW.valleyFog;
  for (let x = -4000; x <= 4000; x += 200) for (let z = -5000; z <= 300; z += 100) {
    const h = E.gridH(x, z), on = SW.lookoutLift.onLookout({ x, z });
    if (on < 0.05 && h < top0 + 80) floor.push([x, z]);
    if (on > 0.6 && h < top0 + 80) foot.push([x, z]);
    if (on > 0.9 && h > top0 + 150 && h < top0 + 280) slope.push([x, z, h]);
  }
  var mean = (list, what) => list.reduce((sum, [x, z]) => sum + Fog.at(x, z)[what], 0) / list.length;
  var throughFog = (a, b) => { // the share of the light that gets from a to b, [x, y, z]
    let sum = 0; const N = 400, m = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / N;
    for (let i = 0; i < N; i++) { const [x, y, z] = [0, 1, 2].map(k => a[k] + ((b[k] - a[k]) * (i + 0.5)) / N), f = Fog.at(x, z);
      sum += f.amount * SW.util.smooth(0, Fog.FOG.soft, f.top - y) * m; }
    return Math.exp(-sum * Fog.uniforms.uValleyFog.value.x); };
  var fogAt = (hour, pick) => {
    wind.level = pick; SW.day.start(hour); SW.dayLight.frame(); SW.hillShade.settle(SW.day.hour, E.SUN_DIR);
    Fog.off(); Fog.frame(SW.day.hour, E.SUN_DIR, SW.dayLight.now, 1e9);
    const s = E.world.start, lz = E.world.lz; let launch = 0, top = 0;
    for (let a = 0; a < 6.2; a += 0.5) for (const r of [0, 40]) { const f = Fog.at(s.x + r * Math.cos(a), s.z + r * Math.sin(a)); if (f.top > E.gridH(s.x, s.z) - 20) launch = Math.max(launch, f.amount, f.clings); }
    for (const [x, z] of floor) top = Math.max(top, Fog.at(x, z).top - top0);
    const sunAt = ([x, z, h]) => SW.hillShade.firstSun(x, h, z);
    return { valley: mean(floor, 'amount'), foot: mean(foot, 'amount'), shaded: mean(slope.filter(p => sunAt(p) > 9.25), 'clings'),
      sunny: mean(slope.filter(p => sunAt(p) < 8.75), 'clings'), launch, top, thick: Fog.uniforms.uValleyFog.value.x,
      seen: throughFog([s.x, E.gridH(s.x, s.z) + 2, s.z], [lz.x, E.gridH(lz.x, lz.z) + 1, lz.z]) };
  };`);
  const at = (hour, pick = 2) => P.run(`fogAt(${hour}, ${pick})`),
    pct = v => `${Math.round(v * 100)}%`.padStart(6),
    time = hour => P.run(`SW.day.text(${hour})`),
    day = {};
  console.log('Medium    valley   foot  slope: shaded  sunny   landing field seen   sight in it');
  for (const hour of [7, 8, 8.5, 9, 9.25, 9.5, 10, 10.5, 10.9]) {
    const f = (day[hour] = at(hour));
    console.log(
      `${time(hour).padStart(8)}  ${pct(f.valley)} ${pct(f.foot)}  ${pct(f.shaded).padStart(13)} ${pct(f.sunny)} ${pct(f.seen).padStart(20)} ${(f.thick ? Math.round(3 / f.thick) + ' m' : '-').padStart(13)}`
    );
  }
  // From when on you see the landing field from launch, for each wind pick (at least a fifth of its light gets through)
  const shows = PICKS.map((name, pick) => {
    let hour = 7;
    while (hour < 11 && at(hour, pick).seen < 0.2) hour += 1 / 12;
    console.log(`${name.padStart(12)}: the landing field shows from ${time(hour)}`);
    return hour;
  });

  // 1. By the hour, with Medium wind
  check('at sunrise and at 8 it fills the whole valley', day[7].valley > 0.99 && day[8].valley > 0.99 && day[8].foot > 0.99);
  check('its top is 400 to 500 ft over the landing field', day[7].top > 120 && day[7].top < 155);
  check('it is as thick as a cloud: you see about 90 m', 3 / day[7].thick > 80 && 3 / day[7].thick < 100);
  check('it opens after 9', day[9].valley > 0.8 && day[9.5].valley < 0.5);
  check('it holds out longest along Lookout', day[9.5].foot > day[9.5].valley);
  check('more of it clings to the slope where the sun comes last', day[8.5].shaded > 1.3 * day[8.5].sunny && day[9.5].shaded > 3 * day[9.5].sunny && day[9].shaded > 0.4); // prettier-ignore
  check('it is as good as gone by 10:30', day[10.5].valley < 0.01 && day[10.5].shaded < 0.15 && day[10.9].thick === 0);
  check(
    'launch is never in it',
    Object.values(day).every(f => f.launch < 0.02)
  );
  // 2. By the wind pick: more wind, less fog
  check('the landing field is hidden until 8 at least, whatever the wind', Math.min(...shows) >= 8);
  check('and until about 9 or later up to Medium', shows[2] >= 8.9 && shows[2] < 9.8);
  check(
    'the more wind, the sooner it shows',
    shows.every((hour, pick) => !pick || hour < shows[pick - 1])
  );
  const thick = PICKS.map((_, pick) => at(8, pick).thick);
  check(
    'the more wind, the thinner the fog',
    thick.every((k, pick) => !pick || k < thick[pick - 1])
  );
  // 3. How foggy the day is: by chance 7 in 10, each its own amount; less fog is thinner and gone sooner
  const lot = P.run('SW.day.foggy') === 1,
    days = P.run('Array.from({ length: 4000 }, () => SW.fullDay.FOG.chance())'),
    foggy = days.filter(f => f > 0);
  check('Thick has all of it', lot);
  check('by chance 7 days in 10 have fog', Math.abs(foggy.length / days.length - 0.7) < 0.04);
  check('from a little to all there can be', Math.min(...foggy) > 0.15 && Math.min(...foggy) < 0.25 && Math.max(...foggy) > 0.95 && Math.max(...foggy) <= 1); // prettier-ignore
  const less = {};
  for (const f of [0, 0.35, 0.7, 1]) {
    P.run(`SW.day.foggy = ${f}`);
    less[f] = { early: at(7.5), late: at(9) };
  }
  P.run('SW.day.foggy = 1');
  check('less of it is thinner', less[0.35].early.thick < less[0.7].early.thick && less[0.7].early.thick < less[1].early.thick);
  check('less of it is gone sooner', less[0.35].late.valley < 0.3 * less[0.7].late.valley && less[0.7].late.valley < less[1].late.valley);
  check('with None there is none', less[0].early.thick === 0);

  // 4. None in any other flight, nor later in the day
  check('none at 1 PM and at 7:30 PM', at(13).thick === 0 && at(19.5).thick === 0);
  at(8);
  P.run('SW.day.stop(); SW.dayLight.frame()');
  check('none in a midday flight', P.run('Fog.uniforms.uValleyFog.value.x') === 0 && !P.run('Fog.now'));

  // 5. A competition: each day at Lookout has its own chance, kept for that day; at midday only the last of it is there, less and less in flight
  const comp = P.run(`mode = 'comp'; (() => {
    const rolled = []; let kept = true;
    for (let i = 0; i < 80; i++) {
      SW.comp.reset();
      for (let day = 0; day < SW.comp.nDays(); day++) {
        resetRun(); const foggy = SW.day.foggy; resetRun(); // flown again: the same day
        kept = kept && SW.day.foggy === foggy;
        rolled.push(foggy); SW.comp.recordDay([]);
      }
    }
    return { rolled, kept };
  })()`);
  check('a competition day has fog 7 times in 10, each its own amount', Math.abs(comp.rolled.filter(f => f > 0).length / comp.rolled.length - 0.7) < 0.1 && new Set(comp.rolled).size > 200); // prettier-ignore
  check('and keeps it when it is flown again', comp.kept);
  // On the thickest day, at launch and after half an hour and an hour in the air
  const left = [0, 1800, 3600].map(seconds =>
    P.run(
      `SW.day.foggy = 1; elapsed = ${seconds}; Fog.off(); SW.dayLight.frame(); ({ now: Fog.now, valley: Fog.now ? mean(floor, 'amount') : 0, lz: Fog.now ? Fog.at(E.world.lz.x, E.world.lz.z).amount : 0 })`
    )
  );
  console.log(
    'Fog left at midday:',
    left.map(f => pct(f.valley).trim()).join(', '),
    'of the valley at launch, after 30 minutes, after an hour'
  );
  check('at midday only banks are left, and they burn off in flight', left[0].valley > 0.1 && left[0].valley < 0.4 && left[1].valley < 0.3 * left[0].valley && !left[2].valley); // prettier-ignore
  check('the landing field is clear', left[0].lz < 0.2);
  const old = P.run("SW.compKind = 't7'; resetRun(); ({ day: SW.comp.day, foggy: SW.day.foggy })");
  check('a competition begun before there was fog goes on without', old.day === 1 && old.foggy === 0);
  P.run("mode = 'free'; elapsed = 0; resetRun(); SW.dayLight.frame()");
  check('a free flight at midday after it has none', P.run('SW.day.foggy') === 0 && !P.run('Fog.now'));

  if (bad) {
    console.error(`${bad} problem(s)`);
    process.exit(1);
  }
  console.log('PASS');
})();
