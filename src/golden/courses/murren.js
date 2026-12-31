/* Golden Hour course: The Lauterbrunnen Wall. The real valley (world/worlds/jungfrau.js), flown from the lip of the wall at Mürren:
   south along the rim past the launch deck, down the shoulder to Gimmelwald and across the mouth of the Sefinen valley, round the head of
   the valley over Stechelberg, and back north along the other side, under the Black Monk and the Jungfrau and along the wall under
   Wengen, to Lauterbrunnen. 13.4 km and about five minutes, 530 m down from start to finish, with the valley floor 700 m under the start.
   The sun sets behind the Mürren side, so the far side, where the course ends, is the last in the light.
   The line is not a rim here but a height along each wall: LINE is "x,z,y" in the map's metres every 150 m, where y is the line's own
   height. It was laid by walking out from the middle of the valley to where each wall reaches that height (1,565 m at Mürren down to
   1,240 m at the head of the valley, and 1,235 m down to 1,035 m on the way back), straight across the mouths of the side valleys, with
   half a circle round the head of the valley. The valley stays on the left all the way.
   To change what there is to fly for, change PLAN (the beats are those of PLAN in golden/course.js).
   Uses: golden/core.js (SW.golden.addCourse), util/util.js (SW.FEAT.jungfrau: the map's own switch). Used by: golden/course.js (builds
   it), golden/hud.js (the course pick). Load order: after golden/course.js. */
'use strict';
(() => {
  const GH = window.SW && SW.golden;
  if (!GH || !GH.addCourse || !SW.FEAT.jungfrau) return;
  const LINE =
    '-4420,1500,1565 -4442,1650,1565 -4464,1800,1565 -4502,1950,1565 -4575,2100,1565 -4610,2250,1565 -4635,2400,1565 ' +
    '-4651,2550,1565 -4741,2700,1565 -4742,2850,1565 -4725,3000,1565 -4783,3150,1565 -4836,3300,1565 -4894,3450,1565 ' +
    '-4946,3600,1527 -4980,3750,1488 -5034,3900,1450 -5002,4050,1414 -5048,4200,1378 -5009,4350,1342 -4995,4500,1323 ' +
    '-5064,4650,1311 -4996,4800,1300 -4954,4950,1294 -4895,5100,1289 -4837,5250,1283 -4778,5400,1278 -4720,5550,1272 ' +
    '-4661,5700,1267 -4592,5850,1261 -4560,6000,1255 -4535,6150,1248 -4505,6300,1242 -4431,6490,1239 -4230,6621,1238 ' +
    '-3980,6593,1237 -3826,6423,1235 -3790,6250,1233 -3775,6100,1230 -3753,5950,1226 -3766,5800,1223 -3770,5650,1220 ' +
    '-3790,5500,1216 -3784,5350,1213 -3818,5200,1210 -3877,5050,1207 -3892,4900,1203 -3932,4750,1200 -3973,4600,1196 ' +
    '-3963,4450,1193 -3972,4300,1189 -3986,4150,1185 -3955,4000,1181 -3956,3850,1178 -3918,3700,1174 -3852,3550,1170 ' +
    '-3786,3400,1166 -3720,3250,1163 -3654,3100,1159 -3588,2950,1155 -3541,2800,1151 -3475,2650,1146 -3409,2500,1140 ' +
    '-3343,2350,1134 -3365,2200,1128 -3375,2050,1122 -3352,1900,1116 -3360,1750,1110 -3333,1600,1104 -3302,1450,1098 ' +
    '-3283,1300,1093 -3289,1150,1088 -3295,1000,1083 -3297,850,1078 -3269,700,1073 -3236,550,1068 -3275,400,1063 ' +
    '-3290,250,1058 -3323,100,1053 -3382,-50,1049 -3448,-200,1045 -3469,-350,1041 -3445,-500,1038 -3401,-600,1035';
  const PLAN = [
    [
      // Mürren: the rim, the launch deck, and the first thermal out over 700 m of air
      { kind: 'rim', len: 500, out: 55, up: 14, weave: 8 },
      { kind: 'burst', up: 40 },
      { kind: 'rim', len: 380, out: 60, up: 12, weave: 8 },
      { kind: 'thermal', out: 240 }
    ],
    [
      // Gimmelwald: down the shoulder, then out over the mouth of the Sefinen valley, where the wall is gone
      { kind: 'rim', len: 520, out: 45, up: 0, weave: 14 },
      { kind: 'burst', up: 40 },
      { kind: 'dead', len: 800, lift: 0.3 },
      { kind: 'thermal', out: 220 }
    ],
    [
      // Stechelberg: into the head of the valley and round it
      { kind: 'rim', len: 500, out: 40, up: 0, weave: 12 },
      { kind: 'burst', up: 40 },
      { kind: 'rim', len: 900, out: 30, up: 5, weave: 6 },
      { kind: 'rim', len: 500, out: 42, up: 0, weave: 14 }
    ],
    [
      // The Black Monk: under a kilometre and a half of rock, past the Trümmelbach gorge
      { kind: 'rim', len: 600, out: 40, up: -8, weave: 16 },
      { kind: 'thermal', out: 280 },
      { kind: 'dead', len: 700, lift: 0.3 },
      { kind: 'rim', len: 450, out: 36, up: -12, weave: 14 },
      { kind: 'burst', up: 45 },
      { kind: 'rim', len: 400, out: 44, up: 0, weave: 12 }
    ],
    [
      // Staubbach: along the wall under Wengen, with the falls across the valley, to Lauterbrunnen
      { kind: 'rim', len: 600, out: 36, up: -10, weave: 18 },
      { kind: 'thermal', out: 300 },
      { kind: 'rim', len: 500, out: 44, up: 0, weave: 14 },
      { kind: 'burst', up: 50 },
      { kind: 'rim', len: 450, out: 40, up: 5, weave: 16 },
      { kind: 'thermal', out: 280 },
      { kind: 'rim', len: 600, out: 40, up: 10, weave: 14 }
    ]
  ];
  GH.addCourse({
    key: 'murren',
    world: 'murren',
    name: 'The Lauterbrunnen Wall',
    place: 'Mürren, Switzerland',
    line: 'The real valley, 700 m deep: down one wall, round its head and back under the Jungfrau.',
    path: LINE.split(' ').map(p => p.split(',').map(Number)),
    valley: 'left',
    stages: ['Mürren', 'Gimmelwald', 'Stechelberg', 'The Black Monk', 'Staubbach'],
    shares: [0.18, 0.15, 0.18, 0.23, 0.26],
    plan: PLAN,
    finishName: 'Lauterbrunnen',
    // An earlier hour than on the ridge: the sun has to clear the Schilthorn to reach the far wall, which the way back flies along.
    // Less daylight for a camp and a light: the trail is straighter than the ridge's.
    cfg: { day: { camp: 26, light: 0.33, hourFull: 17.3, hourSet: 19.8 } }
  });
})();
