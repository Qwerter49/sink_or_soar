/* Golden Hour course: Henson's Gap Run. A sprint: off the ramp at Henson's Gap and south-west down the Sequatchie Valley's wall to the
   South Brow, 6.5 km of the tallest cliffs in the game. The ridge lift is strong here and the daylight is short, so the run is flown low
   and fast along the rock; there is one thermal a stage at most.
   The line is the rim of the escarpment as golden/course.js would find it, written down every 200 m (LINE: "x,z" in metres). It runs
   toward -x, so the valley is on the right. To change what there is to fly for, change PLAN (the beats are those of PLAN in golden/course.js).
   Uses: golden/core.js (SW.golden.addCourse). Used by: golden/course.js (builds it), golden/hud.js (the course pick).
   Load order: after golden/course.js. */
'use strict';
(() => {
  const GH = window.SW && SW.golden;
  if (!GH || !GH.addCourse) return;
  const LINE =
    '0,14 -200,26 -400,44 -600,92 -800,137 -1000,136 -1200,143 -1400,187 -1600,254 -1800,334 -2000,412 -2200,492 -2400,624 -2600,766 ' +
    '-2800,901 -3000,988 -3200,1035 -3400,1050 -3600,1060 -3800,1105 -4000,1181 -4200,1265 -4400,1358 -4600,1457 -4800,1513 -5000,1539 ' +
    '-5200,1575 -5400,1615 -5600,1640 -5800,1652 -6000,1692 -6200,1757';
  const PLAN = [
    [
      { kind: 'rim', len: 300, out: 50, up: 5, weave: 10 },
      { kind: 'burst', up: 40 },
      { kind: 'rim', len: 260, out: 60, up: 15, weave: 8 }
    ],
    [
      { kind: 'rim', len: 320, out: 34, up: -20, weave: 16 },
      { kind: 'top', len: 260 },
      { kind: 'thermal', out: 240 }
    ],
    [
      { kind: 'rim', len: 380, out: 30, up: -30, weave: 18 },
      { kind: 'burst', up: 40 },
      { kind: 'top', len: 300 },
      { kind: 'dead', len: 350, lift: 0.3 },
      { kind: 'rim', len: 360, out: 40, up: -10, weave: 14 }
    ],
    [
      { kind: 'top', len: 280 },
      { kind: 'thermal', out: 300 },
      { kind: 'rim', len: 420, out: 28, up: -35, weave: 18 },
      { kind: 'burst', up: 40 }
    ],
    [
      { kind: 'rim', len: 360, out: 30, up: -25, weave: 20 },
      { kind: 'dead', len: 400, lift: 0.25 },
      { kind: 'thermal', out: 280 },
      { kind: 'rim', len: 480, out: 40, up: 10, weave: 14 }
    ]
  ];
  GH.addCourse({
    key: 'hensons',
    world: 'hensons',
    name: 'Henson\u2019s Gap Run',
    place: 'Sequatchie Valley',
    line: 'A sprint down the tallest cliffs in the game. Stay low, stay fast.',
    need: { camp: 2 },
    how: 'Reach Camp 2 on the Long Ridge',
    path: LINE.split(' ').map(p => p.split(',').map(Number)),
    valley: 'right',
    stages: ['The Ramp', 'South Ridge', 'The Bowl', 'High Brow', 'South Brow'],
    shares: [0.14, 0.18, 0.22, 0.22, 0.24],
    plan: PLAN,
    start: { out: 60, up: 40 },
    finishName: 'South Brow',
    // Short daylight and small gifts at the camps, a strong ridge and a valley that sinks: speed along the rock is what wins here.
    cfg: { day: { start: 45, camp: 15, hourFull: 18.2, hourSet: 20.3 }, ridge: { lift: 3.2 }, sink: 1.4 }
  });
})();
