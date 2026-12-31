/* Golden Hour course: Canyon Sprint. The short one: off Lookout's ramp the other way, south-west along the brow toward Cloudland Canyon,
   4.6 km and about two minutes. The cliff is high and unbroken for the first half, then drops in steps toward the canyon, where the lift
   thins and one thermal carries you to the end.
   The line is the rim as golden/course.js would find it, written down every 200 m (LINE: "x,z" in metres). It runs toward -x, so the
   valley is on the right. To change what there is to fly for, change PLAN (the beats are those of PLAN in golden/course.js).
   Uses: golden/core.js (SW.golden.addCourse). Used by: golden/course.js (builds it), golden/hud.js (the course pick).
   Load order: after golden/course.js. */
'use strict';
(() => {
  const GH = window.SW && SW.golden;
  if (!GH || !GH.addCourse) return;
  const LINE =
    '-100,-84 -200,-90 -400,-85 -600,-96 -800,-105 -1000,-101 -1200,-104 -1400,-103 -1600,-122 -1800,-145 -2000,-134 -2200,-108 -2400,-108 ' +
    '-2600,-140 -2800,-178 -3000,-188 -3200,-208 -3400,-243 -3600,-280 -3800,-213 -4000,-174 -4200,-94 -4400,48 -4600,61';
  const PLAN = [
    [
      { kind: 'rim', len: 300, out: 55, up: 8, weave: 10 },
      { kind: 'burst', up: 40 }
    ],
    [
      { kind: 'rim', len: 300, out: 60, up: 15, weave: 8 },
      { kind: 'top', len: 260 }
    ],
    [
      { kind: 'rim', len: 360, out: 36, up: -15, weave: 16 },
      { kind: 'burst', up: 40 },
      { kind: 'rim', len: 260, out: 50, up: 10, weave: 10 }
    ],
    [
      { kind: 'rim', len: 300, out: 34, up: -20, weave: 18 },
      { kind: 'thermal', out: 260 }
    ],
    [
      { kind: 'dead', len: 500, lift: 0.3 },
      { kind: 'rim', len: 380, out: 40, up: -10, weave: 16 },
      { kind: 'burst', up: 40 },
      { kind: 'rim', len: 420, out: 50, up: 10, weave: 12 }
    ]
  ];
  GH.addCourse({
    key: 'canyon',
    world: 'lookout',
    name: 'Canyon Sprint',
    place: 'Lookout Mountain',
    line: 'Two minutes flat out along the brow to Cloudland Canyon.',
    need: { camp: 1 },
    how: 'Reach Camp 1 on the Long Ridge',
    path: LINE.split(' ').map(p => p.split(',').map(Number)),
    valley: 'right',
    stages: ['The Ramp', 'The Brow', 'The Steps', 'Canyon Mouth', 'Cloudland'],
    shares: [0.16, 0.18, 0.2, 0.22, 0.24],
    plan: PLAN,
    start: { out: 60, up: 40 },
    finishName: 'Cloudland Canyon',
    // A sprint: little daylight and small gifts at the camps, with the main course's lift.
    cfg: { day: { start: 45, camp: 16, hourFull: 18.0, hourSet: 20.3 } }
  });
})();
