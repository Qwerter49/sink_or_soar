/* Sink or Soar: the Lookout LZ (Lookout Mountain Flight Park, Lookout Valley) laid out from the owner's satellite photo.
   Everything here is in the LZ's own frame (lookout.js lzUV / lzXZ): u runs up the field to its north end, v points east, toward the
   mountain (the creek side); the non-launch side is v < 0. Positions are read off the photo in pixels and turned into the frame by P():
   the photo's field axis is lined up with u, its scale set so the field is the game's 610 m long, and each point is shifted by the photo
   field's own centre line at that u, so things keep their distance from the field's edges. The field's half width (halfW) comes from the
   same photo, so the field is narrow at the north end (the neck by the hangars), widest in the middle and tighter again at the south end.
   lookout.js asks this file for: halfW, the canopy and single trees around the field (woods right up to its ends), the ground colours
   (pastures, hay, lawns, gravel), the creek line, and build() draws the buildings, roads, creek and the mown field.
   Uses: util/util.js, THREE (three.js r128, loaded from index.html).
   Used by: world/worlds/lookout.js.
*/
(function () {
  'use strict';
  const U = SW.util,
    { smooth, clamp, lerp } = U;

  // ---- Photo (1496 x 1219 px, north up) to the field frame ----
  const S = 0.612,
    OX = 699.3,
    OY = 692,
    NX = 0.1157,
    NY = -0.9933,
    EX = 0.9933,
    EY = 0.1157; // 0.612 m a pixel; field axis 6.6 deg east of north
  const raw = (px, py) => {
    const dx = px - OX,
      dy = py - OY;
    return [S * (dx * NX + dy * NY), S * (dx * EX + dy * EY)];
  };
  // The mown field's west and east edges across the photo [y, west x, east x] (west: Creek Rd and the park; east: the creek woods)
  const EDGES = [
    [250, 655, 830],
    [300, 650, 815],
    [350, 645, 835],
    [400, 618, 855],
    [425, 612, 860],
    [470, 590, 862],
    [530, 565, 865],
    [600, 545, 875],
    [650, 535, 880],
    [750, 585, 880],
    [850, 590, 870],
    [950, 572, 830],
    [1050, 552, 740],
    [1100, 543, 700],
    [1150, 530, 650]
  ];
  const HW = [],
    CC = [];
  for (const [y, w, e] of EDGES) {
    const a = raw(w, y),
      b = raw(e, y),
      u = (a[0] + b[0]) / 2;
    HW.push([u, (b[1] - a[1]) / 2]);
    CC.push([u, (a[1] + b[1]) / 2]);
  }
  HW.sort((a, b) => a[0] - b[0]);
  CC.sort((a, b) => a[0] - b[0]);
  const tab = (T, u) => {
    if (u <= T[0][0]) return T[0][1];
    for (let i = 1; i < T.length; i++)
      if (u <= T[i][0]) {
        const [u0, a] = T[i - 1],
          [u1, b] = T[i];
        return a + ((b - a) * (u - u0)) / (u1 - u0);
      }
    return T[T.length - 1][1];
  };
  const halfW = u => tab(HW, u);
  const P = (px, py) => {
    const [u, v] = raw(px, py);
    return [u, v - tab(CC, u)];
  };
  const PL = a => a.map(p => P(p[0], p[1]));
  const fieldEdge = u => halfW(u) * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(u) / 305), 6)), 1 / 6); // where the mown grass ends (lzM = 1)

  // ---- The photo's features (pixels) ----
  const CREEK = PL([
    [1195, 40],
    [1205, 120],
    [1150, 185],
    [1080, 215],
    [1000, 255],
    [930, 290],
    [902, 330],
    [893, 370],
    [895, 420],
    [904, 470],
    [914, 520],
    [922, 560],
    [935, 610],
    [945, 660],
    [955, 720],
    [962, 790],
    [955, 850],
    [940, 900],
    [930, 950],
    [932, 1010],
    [940, 1070],
    [950, 1130],
    [948, 1219]
  ]);
  // Creek Rd south of the photo (field frame): down the valley between the two big fields to where Burkhalter Gap Rd comes off the
  // mountain, almost as far south as Trenton. Its last point is Burkhalter's (lookout.js BG_SPEC ends there).
  const CREEK_S = [
    [-420, -85],
    [-520, -100],
    [-650, -105],
    [-800, -100],
    [-1000, -95],
    [-1300, -110],
    [-1600, -150],
    [-2000, -250],
    [-2400, -360],
    [-2800, -470],
    [-3200, -560],
    [-3550, -620],
    [-3850, -650]
  ];
  const ROADS = [
    // [points, width m, colour, kind]
    [
      PL([
        [600, 134],
        [575, 155],
        [562, 210],
        [558, 300],
        [556, 370],
        [538, 425],
        [522, 470],
        [515, 510],
        [496, 545],
        [482, 600],
        [470, 660],
        [474, 720],
        [505, 748],
        [524, 770],
        [526, 820],
        [524, 862],
        [522, 950],
        [512, 1000],
        [505, 1040],
        [498, 1065],
        [490, 1108],
        [484, 1153],
        [478, 1195],
        [470, 1219]
      ]),
      5,
      0x9c917b,
      'creek'
    ], // Creek Rd: behind every building on the west side
    [
      PL([
        [600, 134],
        [660, 133],
        [720, 138],
        [780, 150],
        [840, 168],
        [890, 198],
        [915, 232]
      ]),
      5,
      0x9c917b,
      'creekN'
    ], // Creek Rd along the north end, behind the townhouses
    [
      [
        [300, -800],
        [297, -720],
        [292, -640],
        [283, -545],
        [292, -440],
        [265, -372],
        [205, -332],
        [145, -318],
        [92, -312]
      ].concat(
        PL([
          [195, 570],
          [208, 620],
          [218, 680],
          [238, 745],
          [253, 780],
          [266, 820],
          [282, 850],
          [305, 860],
          [400, 861],
          [470, 862],
          [524, 862]
        ])
      ),
      6,
      0x56585c,
      'ne'
    ], // New England Rd: from Creek Rd west over the foothills, north of the red clay top; it ends at Creek Rd
    [
      PL([
        [240, 762],
        [190, 765],
        [150, 768]
      ]),
      4.5,
      0x5e5f62,
      'side'
    ],
    [
      PL([
        [565, 205],
        [530, 190],
        [500, 180],
        [470, 168]
      ]),
      4,
      0x8f8672,
      'fagan'
    ], // Fagan Dr
    [
      PL([
        [1385, 580],
        [1300, 632],
        [1228, 700],
        [1170, 775],
        [1152, 850],
        [1143, 915],
        [1140, 1000]
      ]),
      3.5,
      0x9b8a6a,
      'julene'
    ], // Julene Ln, past the red-roof house
    [
      PL([
        [640, 1175],
        [700, 1110],
        [760, 1045],
        [820, 975],
        [870, 905],
        [905, 870]
      ]),
      3,
      0xa8946f,
      'track'
    ], // the dirt track across the south end
    [
      PL([
        [485, 1195],
        [560, 1190],
        [640, 1175]
      ]),
      3.5,
      0xa8946f,
      'south'
    ],
    [[P(470, 1219)].concat(CREEK_S), 5, 0x9c917b, 'creekS']
  ]; // Creek Rd on south through the valley, between the two big fields, to Burkhalter Gap Rd
  const OPEN = [
    // [polygon, ground kind]: everything else in the LZ area is woods
    [
      PL([
        [540, 150],
        [890, 190],
        [905, 240],
        [870, 300],
        [700, 250],
        [660, 300],
        [650, 1185],
        [560, 1196],
        [480, 1200],
        [480, 1100],
        [495, 880],
        [475, 720],
        [470, 560],
        [500, 480],
        [535, 380],
        [548, 250]
      ]),
      'lawn'
    ], // the flight park: the strip between Creek Rd and the field
    [
      PL([
        [930, 335],
        [1000, 290],
        [1100, 245],
        [1190, 222],
        [1235, 235],
        [1285, 300],
        [1330, 385],
        [1350, 470],
        [1375, 550],
        [1385, 575],
        [1300, 630],
        [1225, 700],
        [1180, 745],
        [1100, 748],
        [1050, 745],
        [990, 650],
        [950, 530],
        [905, 430],
        [905, 360]
      ]),
      'pasture'
    ], // the big field before Lookout (east of the creek)
    [
      PL([
        [1040, 770],
        [1110, 776],
        [1150, 790],
        [1215, 740],
        [1265, 760],
        [1290, 800],
        [1280, 900],
        [1160, 915],
        [1040, 905],
        [1015, 850]
      ]),
      'pasture'
    ], // and its south field by the red-roof house
    [
      PL([
        [1240, 40],
        [1300, 20],
        [1400, 10],
        [1420, 30],
        [1400, 100],
        [1370, 180],
        [1320, 260],
        [1290, 290],
        [1250, 260],
        [1230, 200],
        [1240, 120]
      ]),
      'hay'
    ],
    [
      PL([
        [160, 990],
        [240, 975],
        [470, 1000],
        [490, 1050],
        [478, 1219],
        [160, 1219],
        [150, 1100]
      ]),
      'pasture'
    ], // west of Creek Rd, south of New England Rd
    [
      PL([
        [210, 868],
        [480, 868],
        [495, 985],
        [220, 975]
      ]),
      'hay'
    ],
    [
      PL([
        [245, 560],
        [345, 555],
        [360, 700],
        [250, 705]
      ]),
      'pasture'
    ],
    [
      PL([
        [300, 705],
        [470, 712],
        [470, 765],
        [300, 760]
      ]),
      'lawn'
    ],
    [
      PL([
        [150, 755],
        [240, 755],
        [250, 830],
        [150, 840]
      ]),
      'lawn'
    ],
    [
      PL([
        [600, 1150],
        [680, 1142],
        [690, 1180],
        [600, 1190]
      ]),
      'lawn'
    ], // south tandem parking by the south pavilion
    [
      [
        [-296, -62],
        [-296, 62],
        [-338, 62],
        [-344, 0],
        [-338, -62]
      ],
      'lawn'
    ], // mown grass from the field's south end back to the tree row, only as wide as the field (the woods start behind the row)
    [
      [
        [-470, -515],
        [-468, -400],
        [-472, -300],
        [-466, -245],
        [-640, -238],
        [-800, -232],
        [-800, -560],
        [-640, -540]
      ],
      'pasture'
    ], // the two big fields south of the LZ, reaching further north: only a narrow band of woods
    [
      [
        [-470, 22],
        [-466, 120],
        [-472, 212],
        [-640, 220],
        [-800, 226],
        [-800, 8],
        [-640, 14]
      ],
      'hay'
    ], //   between them and the LZ's tree row (the small field that was here is woods again)
    [
      PL([
        [815, 250],
        [850, 300],
        [862, 400],
        [880, 470],
        [892, 530],
        [860, 530],
        [850, 450],
        [835, 360],
        [800, 290]
      ]),
      'lawn'
    ]
  ]; // the neck's east side: open, only the creek's trees (too thick)
  const PAVED = [
    // flat draped slabs: [polygon, colour]
    [
      PL([
        [568, 215],
        [640, 222],
        [636, 372],
        [568, 380]
      ]),
      0xb2a58a
    ], // RV park gravel (west of the field edge)
    [
      PL([
        [495, 555],
        [536, 557],
        [538, 622],
        [495, 624]
      ]),
      0x6c6c6a
    ], // clubhouse parking lot
    [
      PL([
        [522, 660],
        [535, 660],
        [535, 690],
        [522, 690]
      ]),
      0xc98a5a
    ]
  ]; // clay court

  // ---- Buildings (field frame): b = { k: kind, u, v, phi (deg from +u toward +v), ... } ----
  const B = [],
    HOUSES = [];
  const at = (px, py, o) => {
    const [u, v] = P(px, py);
    B.push(Object.assign({ u, v, phi: 0 }, o));
  };
  {
    // townhouses along the north end, behind the north pavilion
    const a = P(682, 160),
      b = P(768, 188),
      phi = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI,
      L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let i = 0; i < 6; i++) {
      const f = (i + 0.5) / 6;
      B.push({ k: 'town', u: lerp(a[0], b[0], f), v: lerp(a[1], b[1], f), phi, w: L / 6 - 0.3, d: 12, i });
    }
  }
  at(660, 212, { k: 'bunk', phi: 120 }); // the white bunkhouse shaped like a hang glider (from above), nose toward the field
  B.push({ k: 'pav', u: 282, v: 8, phi: 90 }, { k: 'pav', u: -300, v: 2, phi: 90 }); // a pavilion at each end, in the middle of the end
  // RV park: a column of RVs on the field side, rows among the trees
  for (let y = 306; y <= 366; y += 12) at(624, y, { k: 'rv', phi: 90 });
  for (const [x, y] of [
    [577, 228],
    [589, 229],
    [601, 231],
    [613, 233],
    [620, 276],
    [630, 277],
    [578, 324],
    [592, 326],
    [607, 328],
    [604, 352],
    [618, 354],
    [583, 293]
  ])
    at(x, y, { k: 'rv', phi: 0 });
  at(574, 390, { k: 'hangar', w: 15, d: 20, h: 7 });
  at(572, 424, { k: 'hangar', w: 18, d: 24, h: 8 });
  at(560, 456, { k: 'hangar', w: 13, d: 17, h: 6.5 }); // (w along the field, d across: doors face the field)
  at(548, 478, { k: 'tall', tone: 0 });
  at(547, 491, { k: 'tall', tone: 1 }); // two tall skinny houses, side by side, gable ends facing the field
  at(538, 536, { k: 'club' });
  {
    const [u] = P(538, 536);
    B.push({ k: 'fire', u, v: -fieldEdge(u) + 15, phi: 0 });
  } // a big fire pit built up with wood, ~50 ft into the field from the clubhouse
  for (const [x, y, c] of [
    [500, 565, 0xb8262a],
    [500, 575, 0x2a3e6b],
    [500, 590, 0xd8d8d4],
    [500, 600, 0x222326],
    [530, 570, 0x8a8f96],
    [530, 585, 0x6b2a20],
    [530, 605, 0xe8e6de],
    [515, 615, 0x34503a]
  ])
    at(x, y, { k: 'car', c, phi: 90 });
  at(495, 643, { k: 'hangar', w: 19, d: 13, h: 6.5, white: true });
  at(503, 678, { k: 'bath' });
  at(527, 716, { k: 'pool' });
  // the row of houses along Creek Rd south of the pool
  for (const [x, y] of [
    [552, 752],
    [549, 766],
    [547, 780],
    [549, 794],
    [552, 808],
    [555, 822],
    [554, 838],
    [537, 948],
    [536, 971],
    [533, 992],
    [531, 1015],
    [525, 1038],
    [519, 1063],
    [515, 1087],
    [511, 1108],
    [508, 1132],
    [505, 1153]
  ]) {
    const [u, v] = P(x, y);
    HOUSES.push({ u, v, phi: 90, w: 12, d: 6, h: 3.6, wood: false });
  }
  // New England Rd and the houses around it; Fagan Dr and the furniture shop at the top of the photo
  for (const [x, y, big, wood] of [
    [87, 420, 1, 0],
    [70, 392, 0, 1],
    [15, 495, 1, 0],
    [160, 771, 0, 0],
    [178, 798, 1, 0],
    [322, 792, 1, 0],
    [290, 702, 0, 1],
    [437, 645, 1, 0],
    [410, 628, 0, 1],
    [370, 634, 0, 0],
    [460, 790, 1, 0],
    [440, 772, 0, 0],
    [258, 885, 1, 0],
    [285, 884, 0, 1],
    [118, 890, 1, 0],
    [385, 935, 1, 0],
    [232, 908, 0, 0],
    [30, 985, 1, 1],
    [500, 440, 1, 1],
    [486, 452, 0, 0],
    [505, 196, 1, 0],
    [478, 172, 0, 1],
    [515, 78, 1, 0],
    [560, 100, 1, 0],
    [495, 120, 0, 0],
    [305, 150, 1, 1],
    [180, 690, 0, 1],
    [150, 610, 1, 0],
    [330, 830, 0, 0],
    [420, 840, 1, 1]
  ]) {
    const [u, v] = P(x, y);
    HOUSES.push({ u, v, phi: ((x * 7 + y * 3) % 40) - 20, w: big ? 13 : 9, d: big ? 10 : 7.5, h: big ? 5.5 : 4.2, wood: !!wood });
  }
  at(1137, 762, { k: 'red' });
  at(1206, 790, { k: 'shed' }); // the red-roof house in the field before Lookout, and its shed

  // ---- Geometry queries (field frame) ----
  const segD = (pts, u, v) => {
    let d = 1e9,
      d2 = 1e18;
    for (let i = 1; i < pts.length; i++) {
      const [au, av] = pts[i - 1],
        [bu, bv] = pts[i],
        du = bu - au,
        dv = bv - av,
        l2 = du * du + dv * dv,
        t = l2 ? clamp(((u - au) * du + (v - av) * dv) / l2, 0, 1) : 0,
        eu = u - au - t * du,
        ev = v - av - t * dv;
      if (eu * eu + ev * ev > d2) continue; // (plainly farther: no need for the slow exact distance)
      d = Math.min(d, Math.hypot(eu, ev));
      d2 = d * d * (1 + 1e-12);
    }
    return d;
  };
  const inPoly = (pts, u, v) => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ui, vi] = pts[i],
        [uj, vj] = pts[j];
      if (vi > v !== vj > v && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) c = !c;
    }
    return c;
  };
  // A 5 m grid over the LZ area, made once: how open the ground is (fields, lawns, roads, house lots), its kind, and the creek line
  const G0U = -780,
    G0V = -720,
    GC = 5,
    GNU = 312,
    GNV = 250,
    KINDS = ['wood', 'pasture', 'hay', 'lawn'];
  let gOpen = null,
    gKind = null,
    gCreek = null;
  function makeGrid() {
    gOpen = new Float32Array(GNU * GNV);
    gKind = new Uint8Array(GNU * GNV);
    gCreek = new Float32Array(GNU * GNV).fill(1e3);
    const cellUV = (i, j) => [G0U + i * GC, G0V + j * GC];
    OPEN.forEach(([poly, kind], pi) => {
      let u0 = 1e9,
        u1 = -1e9,
        v0 = 1e9,
        v1 = -1e9;
      for (const [u, v] of poly) {
        u0 = Math.min(u0, u);
        u1 = Math.max(u1, u);
        v0 = Math.min(v0, v);
        v1 = Math.max(v1, v);
      }
      for (let i = Math.max(0, Math.floor((u0 - G0U) / GC)); i <= Math.min(GNU - 1, Math.ceil((u1 - G0U) / GC)); i++)
        for (let j = Math.max(0, Math.floor((v0 - G0V) / GC)); j <= Math.min(GNV - 1, Math.ceil((v1 - G0V) / GC)); j++) {
          const [u, v] = cellUV(i, j);
          if (inPoly(poly, u, v)) {
            gOpen[i * GNV + j] = 1;
            gKind[i * GNV + j] = KINDS.indexOf(kind);
          }
        }
    });
    const stamp = (u, v, r, fn) => {
      for (let i = Math.max(0, Math.floor((u - r - G0U) / GC)); i <= Math.min(GNU - 1, Math.ceil((u + r - G0U) / GC)); i++)
        for (let j = Math.max(0, Math.floor((v - r - G0V) / GC)); j <= Math.min(GNV - 1, Math.ceil((v + r - G0V) / GC)); j++) {
          const [cu, cv] = cellUV(i, j);
          fn(i * GNV + j, Math.hypot(cu - u, cv - v));
        }
    };
    const along = (pts, step, fn) => {
      for (let k = 1; k < pts.length; k++) {
        const [au, av] = pts[k - 1],
          [bu, bv] = pts[k],
          n = Math.max(1, Math.ceil(Math.hypot(bu - au, bv - av) / step));
        for (let s = 0; s <= n; s++) fn(lerp(au, bu, s / n), lerp(av, bv, s / n));
      }
    };
    for (const [pts, w, , kd] of ROADS) {
      const cl = kd === 'ne' ? 14 : kd === 'creekS' ? 9 : 4;
      along(pts, 3, (u, v) =>
        stamp(u, v, w / 2 + cl + 2, (c, d) => {
          if (d < w / 2 + cl) {
            gOpen[c] = Math.max(gOpen[c], 1);
            if (!gKind[c]) gKind[c] = 3;
          }
        })
      );
    } // (a wider gap in the woods for New England Rd over the foothills)
    for (const h of HOUSES.concat(B))
      stamp(h.u, h.v, 18, (c, d) => {
        if (d < 15) {
          gOpen[c] = 1;
          if (!gKind[c]) gKind[c] = 3;
        }
      });
    along(CREEK, 3, (u, v) =>
      stamp(u, v, 30, (c, d) => {
        if (d < gCreek[c]) gCreek[c] = d;
      })
    );
  }
  const sample = (g, u, v, out) => {
    // bilinear
    const fu = (u - G0U) / GC,
      fv = (v - G0V) / GC;
    if (fu < 0 || fv < 0 || fu >= GNU - 1 || fv >= GNV - 1) return out;
    const i = Math.floor(fu),
      j = Math.floor(fv),
      a = fu - i,
      b = fv - j,
      k = i * GNV + j;
    return (g[k] * (1 - b) + g[k + 1] * b) * (1 - a) + (g[k + GNV] * (1 - b) + g[k + GNV + 1] * b) * a;
  };
  const kindAt = (u, v) => {
    const i = Math.round((u - G0U) / GC),
      j = Math.round((v - G0V) / GC);
    return i < 0 || j < 0 || i >= GNU || j >= GNV ? 0 : gKind[i * GNV + j];
  };
  // How much of the LZ area's own layout applies here (1 inside, fading out to the old hand-made valley around it)
  const zoneK = (u, v) => smooth(780, 680, Math.abs(u)) * smooth(-720, -620, v) * smooth(470, 400, v);
  const openAt = (u, v) => {
    if (!gOpen) makeGrid();
    return sample(gOpen, u, v, 0);
  };
  // The creek line: a ragged band of tall trees either side of the water
  const creekEnv = (u, v) => {
    if (!gOpen) makeGrid();
    const d = sample(gCreek, u, v, 1e3);
    if (d > 40) return 0;
    const nk = smooth(60, 110, u) * smooth(300, 250, u),
      wv = lerp(13 + 7 * U.vnoise(u * 0.012 + 3, 5), 4, nk); // at the neck: one row of tall trees on the creek
    return (
      smooth(wv + lerp(10, 3, nk), wv - lerp(4, 2, nk), d) *
      (0.6 + 0.4 * (U.vnoise(u * 0.035 + 1, v * 0.06) * 0.5 + 0.5)) *
      smooth(780, 640, Math.abs(u))
    );
  };
  const fieldK = m => smooth(1.06, 1.0, m); // 1 on the mown field
  // canopy (solid woods) in the LZ area: everywhere that is not open ground, the field or the creek's single trees
  const canopy = (u, v, m) => {
    const o = openAt(u, v);
    if (o >= 1 || m < 1.08) return 0;
    if (creekEnv(u, v) > 0.08) return 0;
    return (1 - o) * smooth(1.08, 1.25, m);
  };
  // single trees: the creek line, a few in the yards and fields, and a ragged fringe along the edge of the woods
  const trees = (u, v, m) => {
    if (m < 1.1) return 0;
    const re = creekEnv(u, v),
      o = openAt(u, v);
    const fringe = o > 0 && o < 1 ? 4 * o * (1 - o) : 0; // (0 deep in the woods and out in the open)
    return Math.max(0.7 * re, 0.35 * fringe, o >= 1 ? 0.003 : 0);
  };
  const ground = (u, v) => {
    if (!gOpen) makeGrid();
    const o = sample(gOpen, u, v, 0);
    const kd = kindAt(u, v);
    return o <= 0 ? null : { kind: kd ? KINDS[kd] : 'lawn', k: o };
  };

  // ---- Building ----
  function build(ctx) {
    const { THREE, add, addBox, gridH, lzXZ, TH, mat, LZY } = ctx;
    const toW = (u, v) => lzXZ(u, v),
      rotOf = phi => TH - (phi * Math.PI) / 180;
    const lin = c => new THREE.Color(c).convertSRGBToLinear();
    // all the solid buildings go into one vertex-coloured mesh (one draw call)
    const pos = [],
      nor = [],
      col = [],
      mtx = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      sc = new THREE.Vector3(),
      up = new THREE.Vector3(0, 1, 0),
      nm = new THREE.Matrix3();
    const put = (geo, hex, x, y, z, rot) => {
      const g = geo.index ? geo.toNonIndexed() : geo;
      q.setFromAxisAngle(up, rot);
      mtx.compose(new THREE.Vector3(x, y, z), q, sc.set(1, 1, 1));
      nm.getNormalMatrix(mtx);
      g.applyMatrix4(mtx);
      const p = g.attributes.position,
        n = g.attributes.normal,
        c = lin(hex);
      for (let i = 0; i < p.count; i++) {
        pos.push(p.getX(i), p.getY(i), p.getZ(i));
        nor.push(n.getX(i), n.getY(i), n.getZ(i));
        col.push(c.r, c.g, c.b);
      }
    };
    const loc = (u, v, phi, du, dv) => {
      const r = (phi * Math.PI) / 180,
        c = Math.cos(r),
        s = Math.sin(r);
      return toW(u + du * c - dv * s, v + du * s + dv * c);
    }; // a point du along the building's axis, dv across
    const boxAt = (u, v, phi, du, dv, w, h, d, hex, y0) => {
      const p = loc(u, v, phi, du, dv);
      put(new THREE.BoxGeometry(w, h, d), hex, p.x, y0 + h / 2, p.z, rotOf(phi));
    };
    const gable = (w, d, h) => {
      // a roof prism, ridge along x, base d wide, h high
      const g = new THREE.BufferGeometry(),
        hw = w / 2,
        hd = d / 2,
        P6 = [
          [-hw, 0, -hd],
          [hw, 0, -hd],
          [hw, h, 0],
          [-hw, h, 0],
          [-hw, 0, hd],
          [hw, 0, hd]
        ];
      const T = [
          [0, 3, 2],
          [0, 2, 1],
          [4, 5, 2],
          [4, 2, 3],
          [0, 4, 3],
          [1, 2, 5],
          [0, 1, 5],
          [0, 5, 4]
        ],
        a = [];
      for (const t of T) for (const k of t) a.push(...P6[k]);
      g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
      g.computeVertexNormals();
      return g;
    };
    const roofAt = (u, v, phi, du, dv, w, d, h, hex, y0) => {
      const p = loc(u, v, phi, du, dv);
      put(gable(w, d, h), hex, p.x, y0, p.z, rotOf(phi));
    };
    const solid = (u, v, phi, w, d, y0, y1, kind) => {
      const p = toW(u, v);
      addBox(p.x, p.z, w / 2, d / 2, y0, y1, rotOf(phi), kind);
    };
    const g0 = (u, v) => {
      const p = toW(u, v);
      return gridH(p.x, p.z);
    };
    for (const b of B) {
      const { u, v, phi } = b,
        y = g0(u, v) - 0.3;
      if (b.k === 'town') {
        // two-storey townhouse units, alternating siding, one long roof
        boxAt(u, v, phi, 0, 0, b.w, 7.2, b.d, [0xdcd2bf, 0xcfc4ae, 0xe4ddcd][b.i % 3], y);
        roofAt(u, v, phi, 0, 0, b.w + 0.2, b.d + 1, 2.6, 0x5d6168, y + 7.2);
        solid(u, v, phi, b.w, b.d, y - 2, y + 9.8, 'townhouses');
      } else if (b.k === 'bunk') {
        // hang glider planform from above: nose, leading edges out to the tips, a lightly scalloped trailing edge
        const sh = new THREE.Shape();
        sh.moveTo(0, 7);
        sh.lineTo(18, -2.2);
        sh.lineTo(16.5, -3.6);
        sh.lineTo(9, -4.2);
        sh.lineTo(4.5, -5.3);
        sh.lineTo(0, -6.2);
        sh.lineTo(-4.5, -5.3);
        sh.lineTo(-9, -4.2);
        sh.lineTo(-16.5, -3.6);
        sh.lineTo(-18, -2.2);
        sh.lineTo(0, 7);
        const eg = new THREE.ExtrudeGeometry(sh, { depth: 4.4, bevelEnabled: false });
        eg.rotateX(-Math.PI / 2); // shape y -> -z (forward), extruded up
        eg.rotateY(-Math.PI / 2); // nose along +x (the building's axis)
        const p = toW(u, v);
        put(eg, 0xf6f6f2, p.x, y, p.z, rotOf(phi));
        const keel = new THREE.BoxGeometry(13, 0.6, 0.9);
        put(keel, 0xe2e2de, loc(u, v, phi, 0.5, 0).x, y + 4.6, loc(u, v, phi, 0.5, 0).z, rotOf(phi)); // the keel line on the roof
        solid(u, v, phi, 11, 34, y - 2, y + 5.2, 'bunkhouse');
      } else if (b.k === 'pav') {
        // open picnic pavilion: posts and a hip-ish roof
        for (const du of [-4.6, 0, 4.6]) for (const dv of [-3.2, 3.2]) boxAt(u, v, phi, du, dv, 0.3, 3.2, 0.3, 0x6b4a32, y);
        roofAt(u, v, phi, 0, 0, 11, 8, 2.2, 0x3f5a3a, y + 3.2);
        boxAt(u, v, phi, 0, 0, 2.2, 0.8, 5, 0x7a5a3c, y); // a picnic table
        solid(u, v, phi, 11, 8, y - 2, y + 5.4, 'pavilion');
      } else if (b.k === 'rv') {
        boxAt(u, v, phi, 0, 0, 10, 3.2, 2.6, 0xefeeea, y);
        boxAt(u, v, phi, 0, 0, 9.6, 0.35, 2.66, 0x7a6a58, y + 1.3);
        solid(u, v, phi, 10, 2.6, y - 2, y + 3.2, 'RV');
      } else if (b.k === 'hangar') {
        const wall = b.white ? 0xe9e9e5 : 0xb3b7bb,
          roof = b.white ? 0xdcdcd8 : 0x9aa0a6;
        boxAt(u, v, phi, 0, 0, b.w, b.h, b.d, wall, y);
        roofAt(u, v, phi, 0, 0, b.w + 0.4, b.d + 0.6, 1.8, roof, y + b.h);
        boxAt(u, v, phi, 0, b.d / 2 + 0.05, b.w * 0.7, b.h * 0.8, 0.2, 0x5d6166, y); // the big door, facing the field
        solid(u, v, phi, b.w, b.d, y - 2, y + b.h + 1.8, 'hangar');
      } else if (b.k === 'tall') {
        boxAt(u, v, phi, 0, 0, 5.6, 10.5, 8, b.tone ? 0xc9b79c : 0x8b6a4e, y);
        roofAt(u, v, phi + 90, 0, 0, 8.4, 6.2, 3, 0x4e4a48, y + 10.5);
        boxAt(u, v, phi, 0, 4.05, 1.4, 2.2, 0.15, 0x5a4636, y);
        boxAt(u, v, phi, 0, 4.05, 2.6, 1.2, 0.12, 0xdfe6ea, y + 5.5); // door and a big window toward the field
        solid(u, v, phi, 5.6, 8, y - 2, y + 13.5, 'house');
      } else if (b.k === 'club') {
        boxAt(u, v, phi, 0, 0, 20, 5.5, 12, 0xd8d2c4, y);
        roofAt(u, v, phi, 0, 0, 20.6, 12.8, 3.2, 0x5b4b40, y + 5.5);
        boxAt(u, v, phi, 0, 8.6, 18, 0.3, 5, 0x5b4b40, y + 3.2);
        for (const du of [-8.5, 0, 8.5]) boxAt(u, v, phi, du, 10.8, 0.3, 3.2, 0.3, 0x6b4a32, y); // the porch facing the field
        solid(u, v, phi, 20, 12, y - 2, y + 8.7, 'clubhouse');
      } else if (b.k === 'car') {
        boxAt(u, v, phi, 0, 0, 4.4, 1.0, 1.8, b.c, y + 0.35);
        boxAt(u, v, phi, -0.2, 0, 2.4, 0.6, 1.6, b.c, y + 1.35);
      } else if (b.k === 'bath') {
        boxAt(u, v, phi, 0, 0, 9, 3.4, 7, 0xcfc3ad, y);
        roofAt(u, v, phi, 0, 0, 9.6, 7.6, 1.6, 0x6b625a, y + 3.4);
        solid(u, v, phi, 9, 7, y - 2, y + 5, 'bathhouse');
      } else if (b.k === 'pool') {
        boxAt(u, v, phi, 0, 0, 20, 0.5, 15, 0xd9d7d0, y);
        boxAt(u, v, phi, 0, 0, 12, 0.56, 6, 0x3fa9d8, y + 0.01);
        boxAt(u, v, phi, -8, 6, 4, 2.8, 3, 0xe6e1d4, y + 0.5); // pump house
      } else if (b.k === 'red') {
        // white farmhouse with a red roof
        boxAt(u, v, phi, 0, 0, 15, 5, 9, 0xebe8e0, y);
        roofAt(u, v, phi, 0, 0, 15.8, 10, 3.4, 0xa8322a, y + 5);
        solid(u, v, phi, 15, 9, y - 2, y + 8.4, 'farmhouse');
      } else if (b.k === 'fire') {
        // a stone ring with a big teepee of logs stacked in it
        const p = toW(u, v);
        put(new THREE.CylinderGeometry(3.2, 3.4, 0.6, 20), 0x6f6c66, p.x, y + 0.3, p.z, 0);
        put(new THREE.CylinderGeometry(2.6, 2.6, 0.64, 18), 0x2b2724, p.x, y + 0.31, p.z, 0);
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2 + (i & 1) * 0.1,
            L = 3.6 + 0.6 * Math.sin(i * 2.3),
            r0 = i & 1 ? 1.1 : 1.6,
            lg = new THREE.CylinderGeometry(0.15, 0.22, L, 6);
          lg.translate(0, L / 2, 0);
          lg.rotateZ(i & 1 ? -0.33 : -0.45);
          lg.translate(r0, 0, 0);
          lg.rotateY(a);
          put(lg, i % 3 ? 0x6e5236 : 0x8a6a48, p.x, y + 0.45, p.z, 0);
        }
        for (let i = 0; i < 12; i++) {
          const lg = new THREE.CylinderGeometry(0.2, 0.2, 4.6, 6);
          lg.rotateZ(Math.PI / 2);
          lg.translate(0, 0.75 + (i >> 1) * 0.38, (i & 1 ? 1 : -1) * 1.85);
          lg.rotateY(((i >> 1) * Math.PI) / 2);
          put(lg, (i >> 1) & 1 ? 0x5e4630 : 0x735638, p.x, y, p.z, 0);
        } // a log crib built up round the teepee
        solid(u, v, 0, 6, 6, y - 2, y + 4, 'fire pit');
      } else if (b.k === 'shed') {
        boxAt(u, v, phi, 0, 0, 7, 3, 5, 0x9db8c4, y);
        roofAt(u, v, phi, 0, 0, 7.4, 5.6, 1.2, 0x8aa4b0, y + 3);
        solid(u, v, phi, 7, 5, y - 2, y + 4.2, 'shed');
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })), true, true);

    // roads and the creek: ribbons draped on the ground
    const ribbon = (pts, w, hex, lift) => {
      const P2 = [],
        I = [];
      let n = 0;
      const dense = [];
      for (let k = 1; k < pts.length; k++) {
        const [au, av] = pts[k - 1],
          [bu, bv] = pts[k],
          m = Math.max(1, Math.ceil(Math.hypot(bu - au, bv - av) / 6));
        for (let s = k === 1 ? 0 : 1; s <= m; s++) dense.push([lerp(au, bu, s / m), lerp(av, bv, s / m)]);
      }
      dense.forEach((p, i) => {
        const a = dense[Math.max(0, i - 1)],
          b = dense[Math.min(dense.length - 1, i + 1)],
          tu = b[0] - a[0],
          tv = b[1] - a[1],
          l = Math.hypot(tu, tv) || 1,
          nu = ((-tv / l) * w) / 2,
          nv = ((tu / l) * w) / 2;
        const L = toW(p[0] + nu, p[1] + nv),
          R = toW(p[0] - nu, p[1] - nv);
        P2.push(L.x, gridH(L.x, L.z) + lift, L.z, R.x, gridH(R.x, R.z) + lift, R.z);
        if (i) {
          const q0 = (i - 1) * 2;
          I.push(q0, q0 + 1, q0 + 2, q0 + 1, q0 + 3, q0 + 2);
        }
        n++;
      });
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3));
      rg.setIndex(I);
      rg.computeVertexNormals();
      add(
        new THREE.Mesh(rg, mat(hex, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
        false,
        true
      );
    };
    for (const [pts, w, hex] of ROADS) ribbon(pts, w, hex, 0.3);
    ribbon(CREEK, 6, 0x33504f, 0.12); // Lookout Creek (muddy green), under its trees
    // gravel and asphalt slabs
    for (const [poly, hex] of PAVED) {
      const sh = new THREE.Shape(poly.map(([u, v]) => new THREE.Vector2(u, v))),
        sg = new THREE.ShapeGeometry(sh),
        p = sg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const w = toW(p.getX(i), p.getY(i));
        p.setXYZ(i, w.x, gridH(w.x, w.z) + 0.22, w.z);
      }
      sg.computeVertexNormals();
      add(
        new THREE.Mesh(sg, mat(hex, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
        false,
        true
      );
    }
  }
  // The berm behind the windsock: the field's east side, where the windsock stands, is ~5 ft above the rest; a short bank just west of
  // the sock, and a slight slope down to the west below it (flat again by the spot). Height above LZY on the field (lookout.js height() adds it).
  const SOCK_V = 45,
    fieldRise = (u, v) => -(1.5 * smooth(SOCK_V - 16, SOCK_V - 5, v) + 0.3 * smooth(10, SOCK_V - 16, v)) * smooth(310, 250, Math.abs(u));
  // The mown field's stripe overlay: follows the field's outline (was a 610 x 136 m rectangle) and the ground (fieldRise)
  function fieldGeo(THREE, lzXZ, y) {
    const P2 = [],
      UV = [],
      I = [],
      NC = 41;
    let k = 0;
    for (let u = -305; u <= 305.01; u += 5, k++) {
      const e = Math.max(0.5, fieldEdge(u));
      for (let j = 0; j < NC; j++) {
        const f = j / (NC - 1),
          v = lerp(-e, e, f),
          a = lzXZ(u, v);
        P2.push(a.x, y + fieldRise(u, v), a.z);
        UV.push(u / 128, f);
      }
      if (k) {
        const q = (k - 1) * NC;
        for (let j = 0; j < NC - 1; j++) I.push(q + j, q + NC + j, q + j + 1, q + j + 1, q + NC + j, q + NC + j + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    {
      const [a, b, c] = [I[0], I[1], I[2]].map(i => new THREE.Vector3(P2[i * 3], P2[i * 3 + 1], P2[i * 3 + 2]));
      if (b.sub(a).cross(c.sub(a)).y < 0)
        for (let i = 0; i < I.length; i += 3) {
          const t = I[i + 1];
          I[i + 1] = I[i + 2];
          I[i + 2] = t;
        }
    } // (face up, so it is drawn and lit)
    g.setIndex(I);
    g.computeVertexNormals();
    return g;
  }
  // Houses for the engine's chalets (world positions filled in by lookout.js)
  const houses = (lzXZ, TH, gridH) =>
    HOUSES.map(h => {
      const p = lzXZ(h.u, h.v);
      return { x: p.x, y: gridH(p.x, p.z), z: p.z, w: h.w, d: h.d, h: h.h, rot: TH - (h.phi * Math.PI) / 180, wood: h.wood };
    });
  // Extra single trees from their own seed: in the RV park, along the back of the house row, and in the yards
  const handTrees = (rr, lzXZ) => {
    const out = [],
      free = (u, v, r) =>
        B.every(b => Math.hypot(b.u - u, b.v - v) > r) &&
        HOUSES.every(h => Math.hypot(h.u - u, h.v - v) > r) &&
        ROADS.every(([pts, w]) => segD(pts, u, v) > w / 2 + 3);
    const add2 = (u, v, s) => {
      const p = lzXZ(u, v);
      out.push({ x: p.x, z: p.z, s, s2: s * (0.9 + 0.2 * rr()) });
    };
    for (const [x, y] of [
      [575, 262],
      [590, 276],
      [612, 262],
      [604, 306],
      [626, 314],
      [584, 346],
      [617, 340],
      [570, 300],
      [596, 360],
      [630, 250],
      [655, 250]
    ]) {
      const [u, v] = P(x + (rr() - 0.5) * 6, y + (rr() - 0.5) * 6);
      if (free(u, v, 7)) add2(u, v, 0.75 + 0.35 * rr());
    }
    for (let v = -170; v <= 170; v += 7 + rr() * 2) {
      // one row of trees behind the south pavilion, closing off the field; its west end curves away into the woods behind Creek Rd
      const u = -333 - 0.003 * v * v - 0.012 * Math.max(0, Math.abs(v) - 55) ** 2 + (rr() - 0.5) * 3;
      if (free(u, v, 4)) add2(u, v, 1.05 + 0.3 * rr());
    }
    for (let k = 0, m = 0; k < 900 && m < 160; k++) {
      // the yards west of the field: a tree here and there
      const u = lerp(-330, 330, rr()),
        v = -halfW(u) - 20 - rr() * 70;
      if (openAt(u, v) < 0.9 || !free(u, v, 10)) continue;
      if (rr() < 0.45) {
        add2(u, v, 0.7 + 0.5 * rr());
        m++;
      }
    }
    return out;
  };

  // New England Rd past the west edge of the LZ area, and Creek Rd south of it (where the old valley's woods take over): a gap in the trees
  const roadGap = (u, v) =>
    (v < -630 && v > -830 && u > 230 && u < 360 && segD(ROADS[2][0], u, v) < 18) ||
    (u < -700 && u > -3900 && v < 0 && v > -700 && segD(CREEK_S, u, v) < 15);
  const neDist = (u, v) => (u > 120 && u < 420 && v > -720 && v < -360 ? segD(ROADS[2][0], u, v) : 1e9); // (lookout.js cuts the foothills' saddle along it)
  const roadNear = (u, v, r) => ROADS.some(([pts, w]) => segD(pts, u, v) < w / 2 + r);
  SW.lookoutLZ = {
    roadNear,
    P,
    halfW,
    fieldRise,
    roadGap,
    neDist,
    CREEK_S,
    fieldEdge,
    zoneK,
    canopy,
    trees,
    creekEnv,
    ground,
    build,
    fieldGeo,
    houses,
    handTrees,
    openAt
  };
})();
