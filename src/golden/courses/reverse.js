/* Golden Hour course: Into the Sun. Lookout the other way: from Covenant College back to the ramp, 6.7 km south-west along the same
   cliffs, with the low sun ahead and the valley on the right. (pointrun.js is the long version, from the Point.) It is the evening after the main course: the ridge has little lift left, so the run is flown from
   thermal to thermal, and the stretches of cliff between them are for diving along, not for climbing.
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
    '6600,1109 6400,1136 6200,1165 6000,1217 5800,1302 5600,1226 5400,1028 5200,920 5000,815 4800,745 4600,723 4400,688 4200,681 4000,674 ' +
    '3800,653 3600,617 3400,554 3200,480 3000,423 2800,353 2600,277 2400,240 2200,206 2000,167 1800,135 1600,95 1400,76 1200,72 1000,36 ' +
    '800,3 600,-35 400,-53 200,-54 0,-66';
  /* One thermal a stage from the second on, further out each time, and the dead stretches of cliff grow: by the last stage the rim gives
     almost nothing. Each thermal's rings dive back to the rim. */
  const PLAN = [
    [
      { kind: 'rim', len: 300, out: 55, up: 10, weave: 12 },
      { kind: 'burst', up: 40 },
      { kind: 'rim', len: 260, out: 60, up: 10, weave: 10 }
    ],
    [
      { kind: 'top', len: 280 },
      { kind: 'thermal', out: 300 }
    ],
    [
      { kind: 'dead', len: 500, lift: 0.3 },
      { kind: 'rim', len: 380, out: 38, up: -18, weave: 12 },
      { kind: 'thermal', out: 380 }
    ],
    [
      { kind: 'rim', len: 340, out: 40, up: -10, weave: 12 },
      { kind: 'burst', up: 40 },
      { kind: 'dead', len: 700, lift: 0.2 },
      { kind: 'thermal', out: 440 }
    ],
    [
      { kind: 'dead', len: 700, lift: 0.15 },
      { kind: 'thermal', out: 460 },
      { kind: 'top', len: 300 },
      { kind: 'rim', len: 480, out: 45, up: 15, weave: 12 }
    ]
  ];
  GH.addCourse({
    key: 'reverse',
    world: 'lookout',
    name: 'Into the Sun',
    place: 'Lookout Mountain',
    line: 'From Covenant College back to the ramp, thermal to thermal, straight into the sunset.',
    need: { summit: 1 },
    how: 'Reach the Point on the Long Ridge',
    path: LINE.split(' ').map(p => p.split(',').map(Number)),
    valley: 'right',
    stages: ['Covenant', 'The Notch', 'The Long Brow', 'Last Light', 'Home Stretch'],
    plan: PLAN,
    start: { out: 70, up: 60 },
    finishName: 'The Ramp',
    // Later in the evening than the main course: weaker ridge, less daylight, the sun nearly down from the first second.
    cfg: { day: { start: 55, camp: 22, hourFull: 18.6, hourSet: 20.3 }, ridge: { lift: 2 }, sink: 0.9 }
  });
})();
