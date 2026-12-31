/* Golden Hour course: Cloud Street. A course in the sky: no cliff at all. It leaves Lookout high over the ramp, swings out across the
   valley under a street of clouds, and comes back in a long dive onto Covenant College on the brow. The line of the course is the street
   itself: a narrow band of gentle lift runs along it at LEVEL, and the thermals stand a little to either side of it, so a run is a slalom
   from column to column, 600 m over the fields.
   The line goes through TURNS (x, z in metres), rounded off (round()); its height is lineY(): LEVEL until the last 4 km, then down to the
   college at about 7 degrees, which every glider can follow. To change what there is to fly for, change PLAN (the beats are those of PLAN in golden/course.js; here `out` and `up` are from
   the line in the sky, and a thermal with a negative `out` stands on the other side of it).
   Uses: golden/core.js (SW.golden.addCourse). Used by: golden/course.js (builds it), golden/hud.js (the course pick).
   Load order: after golden/course.js. */
'use strict';
(() => {
  const GH = window.SW && SW.golden;
  if (!GH || !GH.addCourse) return;
  const LEVEL = 1150, // m above sea level: the street (the brow is at about 600, the valley floor at 210)
    END = { x: 6543, y: 640, z: 1190 }, // Carter Hall, Covenant College, on the brow
    DIVE = [300, 4300]; // m from the end: the line is down at the college, and still at LEVEL
  const TURNS = [
    [300, -320],
    [1700, -1350],
    [3500, -2250],
    [5400, -2300],
    [7000, -1500],
    [7700, -200],
    [7250, 800],
    [END.x, END.z]
  ];
  // A smooth line through TURNS (Catmull-Rom), a point about every 100 m.
  function round(pts) {
    const out = [],
      at = i => pts[Math.max(0, Math.min(pts.length - 1, i))];
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)],
        n = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 100));
      for (let j = 0; j < n; j++) {
        const t = j / n,
          t2 = t * t,
          t3 = t2 * t,
          f = k =>
            0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - 3 * c[k] + d[k] - a[k]) * t3);
        out.push([Math.round(f(0)), Math.round(f(1))]);
      }
    }
    out.push(pts[pts.length - 1].slice());
    return out;
  }
  function lineY(x, z) {
    const k = Math.min(1, Math.max(0, (Math.hypot(x - END.x, z - END.z) - DIVE[0]) / (DIVE[1] - DIVE[0])));
    return END.y + (LEVEL - END.y) * k * k * (3 - 2 * k);
  }
  /* The thermals change sides, further out each stage. Stage five has only one: after it the line dives to the college, and its rings
     and the last row of lights lead down the dive. */
  const PLAN = [
    [
      { kind: 'rim', len: 360, out: 0, up: -10, weave: 12 },
      { kind: 'thermal', out: 160 },
      { kind: 'rim', len: 300, out: 0, up: 0, weave: 12 }
    ],
    [
      { kind: 'thermal', out: -200 },
      { kind: 'rim', len: 380, out: 20, up: -20, weave: 12 },
      { kind: 'burst', up: 40 },
      { kind: 'thermal', out: 220 }
    ],
    [
      { kind: 'rim', len: 400, out: -20, up: -30, weave: 12 },
      { kind: 'thermal', out: -260 },
      { kind: 'gap', len: 150 },
      { kind: 'thermal', out: 260 },
      { kind: 'rim', len: 360, out: 0, up: -10, weave: 12 }
    ],
    [
      { kind: 'thermal', out: 300 },
      { kind: 'dead', len: 800, lift: 0.2 },
      { kind: 'rim', len: 420, out: 30, up: -40, weave: 12 },
      { kind: 'thermal', out: -300 },
      { kind: 'burst', up: 40 },
      { kind: 'rim', len: 340, out: 0, up: 0, weave: 12 }
    ],
    [
      { kind: 'thermal', out: -240 },
      { kind: 'rim', len: 500, out: 0, up: 0, weave: 12 },
      { kind: 'burst', up: 40 },
      { kind: 'rim', len: 900, out: 0, up: 5, weave: 12 }
    ]
  ];
  GH.addCourse({
    key: 'street',
    world: 'lookout',
    name: 'Cloud Street',
    place: 'Over Lookout Valley',
    line: 'No cliffs. Hop from cloud to cloud across the valley, then dive home.',
    need: { camp: 3 },
    how: 'Reach Camp 3 on the Long Ridge',
    path: round(TURNS),
    valley: 'left',
    lineY,
    stages: ['Off the Top', 'Over the Fields', 'The Far Side', 'Turning Home', 'The Dive'],
    shares: [0.14, 0.19, 0.23, 0.24, 0.2],
    plan: PLAN,
    start: { out: 0, up: 30 },
    finishName: 'Covenant College',
    /* The street: a narrow band of lift along the line in place of the ridge's. It is strongest under the line and gone a little over it,
       so a glider that has sunk under the trail is carried back up to it, and nobody climbs away over it. Little sink beside it, because
       the whole course is over the valley. */
    cfg: {
      day: { start: 55, camp: 20, hourFull: 17.9, hourSet: 20.3 },
      ridge: { lift: 1.7, out: [-150, -60, 60, 150], up: [-320, -220, 20, 80] },
      sink: 0.5
    }
  });
})();
