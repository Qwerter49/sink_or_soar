/* Golden Hour course: The Long Way Home. The long version of Into the Sun (reverse.js): all of Lookout the other way, from the Point
   back to the ramp, 16 km south-west along the same cliffs, with the low sun ahead and the valley on the right. It is the evening
   after the main course: the ridge has little lift left, so the run is flown from thermal to thermal, and the stretches of cliff between them are for diving along, not for climbing.
   The line is the rim that golden/course.js finds for the main course, written down every 200 m (LINE: "x,z" in metres), so that it can be
   flown from the far end. To move it, change the pairs; to change what there is to fly for, change PLAN (the beats are those of PLAN in
   golden/course.js).
   Uses: golden/core.js (SW.golden.addCourse). Used by: golden/course.js (builds it), golden/hud.js (the course pick).
   Load order: after golden/course.js. */
'use strict';
(() => {
  const GH = window.SW && SW.golden;
  if (!GH || !GH.addCourse) return;
  const LINE =
    '15800,1533 15600,1568 15400,1578 15200,1605 15000,1619 14800,1582 14600,1510 14400,1429 14200,1365 14000,1339 13800,1354 13600,1391 ' +
    '13400,1423 13200,1447 13000,1481 12800,1539 12600,1595 12400,1586 12200,1635 12000,1689 11800,1693 11600,1672 11400,1592 11200,1542 ' +
    '11000,1529 10800,1515 10600,1480 10400,1466 10200,1454 10000,1423 9800,1404 9600,1373 9400,1372 9200,1399 9000,1396 8800,1324 ' +
    '8600,1265 8400,1220 8200,1196 8000,1175 7800,1157 7600,1142 7400,1108 7200,1105 7000,1094 6800,1087 6600,1109 6400,1136 6200,1165 ' +
    '6000,1217 5800,1302 5600,1226 5400,1028 5200,920 5000,815 4800,745 4600,723 4400,688 4200,681 4000,674 3800,653 3600,617 3400,554 ' +
    '3200,480 3000,423 2800,353 2600,277 2400,240 2200,206 2000,167 1800,135 1600,95 1400,76 1200,72 1000,36 800,3 600,-35 400,-53 ' +
    '200,-54 0,-66';
  /* Most stages end on a thermal's rings, so a camp is reached in a dive. The dead stretches grow: by the last stage the cliff gives almost
     nothing, and the thermals stand further out. */
  const PLAN = [
    [
      { kind: 'rim', len: 420, out: 55, up: 10, weave: 12 },
      { kind: 'thermal', out: 240 },
      { kind: 'rim', len: 460, out: 45, up: 0, weave: 12 },
      { kind: 'burst', up: 40 },
      { kind: 'rim', len: 380, out: 60, up: 10, weave: 12 }
    ],
    [
      { kind: 'top', len: 380 },
      { kind: 'dead', len: 700, lift: 0.3 },
      { kind: 'rim', len: 460, out: 38, up: -18, weave: 12 },
      { kind: 'thermal', out: 380 },
      { kind: 'rim', len: 300, out: 60, up: -5, weave: 12 },
      { kind: 'burst', up: 40 }
    ],
    [
      { kind: 'rim', len: 420, out: 40, up: -10, weave: 12 },
      { kind: 'dead', len: 1000, lift: 0.2 },
      { kind: 'rim', len: 520, out: 36, up: -20, weave: 12 },
      { kind: 'burst', up: 40 },
      { kind: 'top', len: 420 },
      { kind: 'thermal', out: 440 }
    ],
    [
      { kind: 'dead', len: 1200, lift: 0.15 },
      { kind: 'rim', len: 380, out: 34, up: -25, weave: 12 },
      { kind: 'burst', up: 40 },
      { kind: 'rim', len: 340, out: 70, up: 10, weave: 10 },
      { kind: 'rim', len: 420, out: 36, up: -20, weave: 12 },
      { kind: 'thermal', out: 500 }
    ],
    [
      { kind: 'dead', len: 1500, lift: 0.1 },
      { kind: 'thermal', out: 480 },
      { kind: 'rim', len: 400, out: 40, up: -15, weave: 12 },
      { kind: 'top', len: 400 },
      { kind: 'burst', up: 40 },
      { kind: 'thermal', out: 420 },
      { kind: 'rim', len: 700, out: 45, up: 15, weave: 12 }
    ]
  ];
  GH.addCourse({
    key: 'pointrun',
    world: 'lookout',
    name: 'The Long Way Home',
    place: 'Lookout Mountain',
    line: 'All ten miles back from the Point, thermal to thermal. The longest run there is.',
    need: { summit: 1 },
    how: 'Reach the Point on the Long Ridge',
    path: LINE.split(' ').map(p => p.split(',').map(Number)),
    valley: 'right',
    stages: ['The Point', 'Sunset Rock', 'Covenant', 'The Long Brow', 'Home Stretch'],
    plan: PLAN,
    start: { out: 70, up: 60 },
    finishName: 'The Ramp',
    // Later in the evening than the main course: weaker ridge, a little more daylight to start with, and the sun nearly down from the first second.
    cfg: { day: { start: 90, camp: 38, hourFull: 18.6, hourSet: 20.3 }, ridge: { lift: 2 }, sink: 0.9 }
  });
})();
