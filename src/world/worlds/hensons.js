/* World: Henson's Gap (Tennessee Tree Toppers, Walden Ridge above the Sequatchie Valley near Dunlap TN). Built from the TTT site guide:
   radial ramp at 35.349393 N, -85.331656 W, 2,380 ft MSL / ~1,420 ft over the LZ, preferred wind 320 (280-350 ok), ideal 5-10 mph, max 20;
   LZ a 40+ acre field north of Davis Loop and south of Henson Gap Rd, glide ~4.4:1; a venturi in the gap north of the ramp as the wind
   picks up; "extremely thermic" noon to 4 pm in spring and summer. The terrain is a real scan (hensons-data.js): AWS Terrain Tiles
   (USGS 1/3 arc-second) and ESA WorldCover, in an unwarped frame centred on the ramp (+x = compass 50 along the ridge, -z = compass 320).
   Lift: like Lookout's system, with ~50% more thermals, steady "house" thermals over the foothills in front of launch,
   and a much shorter stretch of ridge that works (about launch +-1.2 km; the escarpment bends away at Henson Gap).
   Uses: util/util.js, world/worlds/site-parts.js, world/worlds/hensons-data.js, world/worlds/open-data/hvalley-detail.js, world/worlds/open-data/hridge-detail.js,
     world/worlds/open-data/hlaunch-detail.js, world/worlds/hensons-lz-data.js, world/engine-world.js, sim/wind.js,
     render/cloud-shade.js, world/ridge-lift.js, world/worlds/joined.js, dev/dev-tools.js, THREE (three.js r128, loaded from index.html).
   Used by: modes/rivals.js.
*/
(function () {
  'use strict';
  const U = SW.util,
    { lerp, smooth, fbm, vnoise, clamp } = U;
  const D = SW.hensonsData,
    PARTS = SW.siteParts,
    { points, bilinear, boxK } = PARTS;
  const HI = { ...D.hi, B: D.hi.cells },
    MD = { ...D.mid, B: D.mid.cells },
    FR = { ...D.far, B: D.far.cells },
    LCD = { ...D.lc, B: D.lc.cells };
  const bil = (G, x, z, k0, k1) => {
    // the value of grid G at (x, z) as k0 + k1 * v, NaN outside it
    const fx = (x - G.x0) / G.step,
      fz = (z - G.z0) / G.step;
    if (!(fx >= 0 && fz >= 0 && fx < G.nx - 1 && fz < G.nz - 1)) return NaN;
    return k0 + k1 * bilinear(G.B, G.nx, fx, fz);
  };
  const edgeK = (G, x, z, n) => {
    const fx = (x - G.x0) / G.step,
      fz = (z - G.z0) / G.step;
    return clamp(Math.min(fx, fz, G.nx - 1 - fx, G.nz - 1 - fz) / n, 0, 1);
  };
  function realH(x, z) {
    // the scanned ground (m): 15 m inside the launch/LZ box, 50 m over the valley, 150 m beyond
    let h = bil(FR, x, z, 170, 3);
    if (h !== h) h = 200;
    const m = bil(MD, x, z, 170, 3);
    if (m === m) h = lerp(h, m, edgeK(MD, x, z, 6));
    const hi = bil(HI, x, z, 150, 0.25);
    if (hi === hi) h = lerp(h, hi, edgeK(HI, x, z, 8));
    return h;
  }
  function coverAt(x, z, out) {
    // [forest, open, built, water] weights, blended between 50 m cells
    PARTS.blendCover(LCD, (x - LCD.x0) / LCD.step, (z - LCD.z0) / LCD.step, out);
    if (!HDS.length) return out;
    const treeH = hdChm(x, z);
    return hdW > 0 ? PARTS.lidarForest(out, treeH, hdW) : out;
  }
  /* Real map detail, from the launch outwards along the ridge and into the valley. Sets in open-data/h*-detail.js
     (map-detail/tools/build_hensons_detail.py), each a box in this frame (a = x, c = z): chm (tree heights, USGS lidar), dem (ground, USGS
     1 m lidar DEM) and bld (Overture, ODbL). Finer sets blend over coarser ones; each fades out over its box's edge (fade m). Hand-made
     things (ramp, pad, roads, the LZ lidar, the launch clearing, the lip) still win. */
  const HDS = [SW.hvalleyDetail, SW.hridgeDetail, SW.hlaunchDetail]
    .filter(Boolean)
    .map(D => ({ ...PARTS.detailSet(D), f: D.fade || 200 }))
    .sort((p, q) => q.D.step - p.D.step); // coarse first: finer sets blend over them
  let hdDW = 0; // how much of the last hdDem point was real ground
  function hdDem(x, z, h) {
    hdDW = 0;
    for (const S of HDS) {
      const w = S.dem ? boxK(S.demBox, x, z, S.f) : 0;
      if (w <= 0) continue;
      h = lerp(h, PARTS.groundHeight(S, x, z), w);
      hdDW = hdDW + (1 - hdDW) * w;
    }
    return h;
  }
  let hdW = 0; // how much of the last hdChm point was real
  function hdChm(x, z) {
    // real tree height (m), normalised over the sets that cover the point
    let h = 0;
    hdW = 0;
    for (const S of HDS) {
      const w = boxK(S.box, x, z, S.f);
      if (w <= 0) continue;
      h = lerp(h, PARTS.treeHeight(S, x, z), w);
      hdW = hdW + (1 - hdW) * w;
    }
    return hdW > 0 ? h / hdW : 0;
  }
  const canopyHAt = HDS.length
    ? (x, z, def) => {
        const h = hdChm(x, z);
        return hdW <= 0 || h < 4 ? def : lerp(def, Math.min(h, 34), hdW);
      }
    : null; // (canopy.js)

  /* ---- The site ---- */
  const X_COMPASS = 50, // the compass direction of the game's +x, along the ridge
    RIM = 716,
    PADY = 716,
    LZY = 244;
  // The brow (the lip of the escarpment) traced from the scan: z of the lip for each x along the ridge. Straight and square to the ramp
  // close in; to the south-west it swings back into the mountain; north-east it curls back into Henson Gap (the notch at x ~1,300-1,800).
  const BROWT = U.monotone(
    points(`
    -4000,1110 -3600,1000 -3200,980 -3000,900 -2800,820 -2600,630 -2400,490 -2200,350 -2000,330 -1800,230 -1600,160 -1400,75
    -1200,55 -1000,75 -800,70 -600,40 -400,5 -200,-5 0,0 200,30 400,60 600,80 800,120 1000,160 1200,250 1400,300 1600,330 1800,650
    2000,890`)
  );
  const rimRaw = x => BROWT(x) + 22,
    RZ0 = 12;
  const rimZ = U.memo(x => lerp(rimRaw(x), RZ0, smooth(90, 40, Math.abs(x))));
  const GAP = { x0: 1150, x1: 2000 }; // Henson Gap: the notch north-east of the ramp (Henson Gap Rd climbs through it)
  // The stretch of ridge that works (much smaller than Lookout): full from 1.2 km south-west to 0.9 km north-east of launch, then gone.
  let RLk = null; // this build's terrain ridge lift (ridge-lift.js), for turbAt
  const ridgeK = x => smooth(-2300, -1300, x) * smooth(1200, 900, x);
  // A wooden fan, narrow at the top and wide at the lip, that steepens down its length: slope 0.30 at the top (s1) to 0.48 at the red line
  // (s0), 17 -> 26 deg, 7.2 m of fall over the 18 m. Keep the lip under 0.5: the take-off check (flight.js: ground falling away faster than
  // 0.5) must fire only past the red line.
  const RAMP = { zE: RZ0, zB: RZ0 + 18, wB: 5, wF: 18, slope: 0.36, s0: 0.48, s1: 0.3 };
  const RAMP_C = (RAMP.s0 - RAMP.s1) / (2 * (RAMP.zB - RAMP.zE));
  const rampY = z => {
    const d = Math.min(z, RAMP.zB) - RAMP.zE;
    return PADY + RAMP.s0 * d - RAMP_C * d * d;
  };
  const { halfW: rampHW, weight: rampW } = PARTS.fanRamp(RAMP);
  // The LZ: the real 44-acre field, rounded like a baseball field, from USGS 1 m lidar
  // and Sentinel-2 (hensons-lz-data.js). Mostly taller grass; one well-mown strip down the middle (~2.5 glider spans, 25 m, along compass ~31),
  // a narrower mown strip along the tree row on its upper (south-west) side, the left side flying in from launch, and the field falls away
  // from that row 8-15 m to the main strip. lzUV / lzXZ: u along the main strip (toward its north-north-east end), v across it (+v toward launch).
  const LZD = SW.hensonsLZ,
    LZH = { ...LZD, B: LZD.h },
    LZS = { x0: LZD.x0, z0: LZD.z0, step: LZD.step * 2, nx: LZD.snx, nz: LZD.snz, B: LZD.sd };
  const lzH = (x, z) => bil(LZH, x, z, 150, 1 / 16); // the lidar ground (NaN outside its box)
  const lzBoxK = (x, z) => (lzH(x, z) === lzH(x, z) ? edgeK(LZH, x, z, 24) : 0); // 1 inside, fading to the scan over the box's last 120 m
  const lzSD = (x, z) => {
    const v = bil(LZS, x, z, -256, 2);
    return v === v ? v : 999;
  }; // metres outside the field edge (negative inside)
  const [MA, MB] = LZD.main,
    LZC = { x: (MA[0] + MB[0]) / 2, z: (MA[1] + MB[1]) / 2 },
    TH = Math.atan2(-(MA[1] - MB[1]), MA[0] - MB[0]);
  const { LX, LZ: LZv, uv: lzUV, xz: lzXZ } = PARTS.lzFrame(LZC, TH),
    STRIP_HL = Math.hypot(MA[0] - MB[0], MA[1] - MB[1]) / 2 + 20,
    STRIP_HW = 12.5;
  const lzM = (x, z) => Math.max(0, 1 + lzSD(x, z) / 150); // < 1 in the field; 1.5 is 75 m outside it
  const lzY = (x, z) => {
    const h = lzH(x, z);
    return h === h ? h : LZY;
  };
  // The small strip: along the tree row, 16 m in from the field's edge, over the middle of the row.
  const [EA, EB] = LZD.edge,
    ELEN = Math.hypot(EB[0] - EA[0], EB[1] - EA[1]),
    ETX = (EB[0] - EA[0]) / ELEN,
    ETZ = (EB[1] - EA[1]) / ELEN;
  const EIN = Math.sign((LZC.x - EA[0]) * -ETZ + (LZC.z - EA[1]) * ETX) || 1,
    ENX = -ETZ * EIN,
    ENZ = ETX * EIN; // unit normal into the field
  const edgeUV = (x, z) => {
    const dx = x - EA[0],
      dz = z - EA[1];
    return [dx * ETX + dz * ETZ, dx * ENX + dz * ENZ];
  }; // [along the row, in from it]
  const SM = { s0: 0.22 * ELEN, s1: 0.78 * ELEN, n: 16, hw: 6 };
  const onStrip = (x, z) => {
    // 0..1: on a mown strip (main or small)
    const [u, v] = lzUV(x, z),
      a = smooth(STRIP_HW + 1.5, STRIP_HW - 1.5, Math.abs(v)) * smooth(STRIP_HL + 4, STRIP_HL - 4, Math.abs(u));
    const [s, n] = edgeUV(x, z),
      b = smooth(SM.hw + 1.5, SM.hw - 1.5, Math.abs(n - SM.n)) * smooth(SM.s0 - 4, SM.s0 + 4, s) * smooth(SM.s1 + 4, SM.s1 - 4, s);
    return Math.max(a, b);
  };
  const treeRow = (x, z) => {
    const [s, n] = edgeUV(x, z);
    return smooth(-30, 10, s) * smooth(ELEN + 30, ELEN - 10, s) * smooth(-24, -18, n) * smooth(0, -6, n);
  }; // just outside the edge
  const TGT = lzXZ(-25, 0); // the spot: on the main strip, a little short of its middle from the south-south-west end
  // The foothills in front of launch (local tops in the scan, 30-80 m over their surroundings): the house thermal sources. The one on the
  // approach right before the LZ is 50% bigger than the real one (baked into hensons-lz-data.js) with a stronger house thermal (x1.3, wider).
  const KNOBS = [
    [-300, -1280, 81],
    [400, -1550, 95, 1.3],
    [-760, -1460, 39],
    [1000, -1920, 70],
    [-1200, -1600, 30],
    [-780, -1740, 34],
    [-1720, -1660, 28],
    [1900, -2600, 65]
  ];
  // Roads (traced along the scan): Henson Gap Rd from the valley past the LZ and up through the gap; the lane on the plateau to launch;
  // Davis Loop south of the LZ; the valley road through Dunlap.
  const HGR = U.makePath(
    points(`
      1900,1250 2000,900 1880,650 1700,420 1560,200 1420,0 1300,-300 1120,-500 960,-700 900,-1000 820,-1400 740,-1750 710,-1930
      695,-2020 645,-2160 615,-2335 470,-2485 415,-2650 270,-2710 60,-2860`),
    6
  ); // (along the LZ's far side, as the lidar shows)
  const LANE = U.makePath(points('1780,560 1300,470 800,330 400,190 120,110 0,80'), 6);
  const DAVIS = U.makePath(
    points('900,-1900 700,-1870 480,-1872 300,-1872 170,-1880 95,-2080 25,-2330 -200,-2400 -700,-2250 -1100,-2100'),
    6
  ); // (round the LZ's near end and outside its tree row)
  const VALLEY_RD = U.makePath(points('9000,-9300 5000,-8000 2000,-6600 -500,-5800 -2520,-5307 -5000,-4700 -9000,-3900'), 20);
  const segs = []; // the roads as a point every 6 m, w = road width
  for (const [P, w] of [
    [HGR, 6],
    [LANE, 5],
    [DAVIS, 5]
  ])
    for (let q = 0; q <= P.length; q += 6) {
      const p = P.atS(q);
      segs.push({ x: p.x, z: p.z, w });
    }
  const RH = U.pointGrid(segs, 40);
  const roadDist = (x, z) => U.nearestOf(RH.near(x, z), x, z).d; // metres to the nearest road, right up to 40 m (1e9 far from any)

  /* ---- Ground ---- */
  function height(x, z) {
    let h = realH(x, z);
    if (HDS.length) h = hdDem(x, z, h); // (the lidar ground where a set covers it)
    const r = rimZ(x) - z;
    h +=
      (0.6 + 1.4 * smooth(0, 120, Math.abs(r))) *
      fbm(x * 0.03 + 3, z * 0.03, 3) *
      smooth(4000, 2500, Math.hypot(x, z + 1000)) *
      (1 - 0.8 * hdDW); // (the lidar already holds most of it) // rock- and gully-scale detail the 15 m scan can't hold
    h = lerp(h, rampY(z) - 0.15, rampW(x, z) * smooth(RAMP.zE + 2, RAMP.zE + 8, z)); // ramp earth (the front stands out over the drop on posts)
    const pad = smooth(32, 22, Math.hypot(x, z - (RAMP.zB + 24)));
    h = lerp(h, rampY(RAMP.zB) - 0.2, pad); // the setup area behind the ramp
    const rd = roadDist(x, z);
    if (rd < 14) {
      const p = smooth(14, 5, rd);
      h = lerp(h, h - 0.6 * fbm(x * 0.05, z * 0.05, 1), p);
    }
    const lk = lzBoxK(x, z);
    return lk > 0 ? lerp(h, lzH(x, z), lk) : h; // the lidar around the LZ (and the bigger knob on the approach)
  }
  const _cv = [0, 0, 0, 0],
    _cv2 = [0, 0, 0, 0];
  let C = null;
  function color(x, y, z, ny, out) {
    if (!C) {
      C = PARTS.fieldColors({ rock: 0x8f8676, rock2: 0x6f6a5e, tall: 0x8f9c4c, tall2: 0x75873c, pad: 0x6f9f45 });
    }
    const n = vnoise(x * 0.02, z * 0.02) * 0.5 + 0.5,
      r = rimZ(x) - z,
      cv = coverAt(x, z, _cv);
    PARTS.forestFloor(C, x, z, out);
    const farm = smooth(0.35, 0.75, cv[1] + cv[2] * 0.4);
    out.lerp(PARTS.cropColor(C, x, z), farm * 0.85 * (0.85 + 0.15 * n));
    out.lerp(C.built, smooth(0.3, 0.8, cv[2]) * (0.55 + 0.35 * U.hash(Math.floor(x / 30), Math.floor(z / 30))));
    out.lerp(C.water, smooth(0.35, 0.7, cv[3]));
    // the sandstone cap rock: bare rock where the brow breaks over steeply, talus and scrub below it
    const steep = smooth(0.82, 0.6, ny),
      lip = U.bump(r, -6, 40, 12) * smooth(-2600, -1900, x) * smooth(1700, 1300, x);
    out.lerp(vnoise(x * 0.1, z * 0.1) > 0 ? C.rock : C.rock2, Math.min(1, steep * (0.35 + 0.65 * lip)) * 0.85);
    out.lerp(C.talus, U.bump(r, 40, 110, 30) * steep * 0.4).lerp(C.scrub, U.bump(r, 20, 160, 40) * 0.25 * (1 - n));
    const pd = smooth(30, 20, Math.hypot(x, z - (RAMP.zB + 24)));
    if (pd > 0) out.lerp(C.pad, pd * 0.6); // the mown setup area behind the ramp
    const sd = lzSD(x, z);
    if (sd < 6) {
      // the field: taller grass, patchy, and the mown strips (striped across, to judge height on the flare)
      out
        .lerp(C.tall, smooth(6, -4, sd) * 0.9)
        .lerp(C.tall2, smooth(-0.25, 0.45, fbm(x * 0.06 + 7, z * 0.06, 2)) * 0.45 * smooth(6, -4, sd)); // (wind-flattened patches)
      const st = onStrip(x, z);
      if (st > 0) out.lerp(Math.floor(lzUV(x, z)[0] / 12) & 1 ? C.lz : C.lzD, st);
    }
    return out.multiplyScalar(1.1 * (0.9 + n * 0.2));
  }
  // What lies at (x, z), as in lookout.js: [open fields, built up, water, own]; own: the LZ, the set-up area and the bare lip by launch
  const _cvL = [0, 0, 0, 0];
  function land(x, z, out) {
    const cv = coverAt(x, z, _cvL);
    out[0] = cv[1];
    out[1] = cv[2];
    out[2] = cv[3];
    out[3] = Math.max(
      smooth(16, 6, lzSD(x, z)),
      smooth(110, 80, Math.hypot(x, z - (RAMP.zB + 24))),
      U.bump(rimZ(x) - z, -8, 42, 14) * smooth(1800, 1600, Math.abs(x))
    );
    return out;
  }
  // launch clearing and the air in front of the ramp
  const clearing = (x, z) => Math.hypot(x, z - 40) < 60 || (Math.abs(x) < 26 && z > RAMP.zE - 30 && z < RAMP.zB + 50);
  const openField = (x, z) => PARTS.openField({ rimZ, height, canopyCover, treeDensity }, x, z);
  function treeDensity(x, y, z, slope) {
    if (slope > 1.1 || lzSD(x, z) < 4 || clearing(x, z) || roadDist(x, z) < 9) return 0;
    const row = treeRow(x, z);
    if (row > 0.3) return 0.95 * row; // the tree row along the field's upper side
    {
      const sd = lzSD(x, z);
      if (sd < 30) return 0.6 * smooth(4, 9, sd) * smooth(30, 20, sd) * smooth(-0.3, 0.2, vnoise(x * 0.03 + 5, z * 0.03));
    } // tree lines round the rest of it, with gaps
    const r = rimZ(x) - z;
    if (r > -6 && r < 14 && Math.abs(x) < 1700) return 0.1; // the bare lip
    const cv = coverAt(x, z, _cv2),
      cc = canopyCover(x, z),
      solid = 1 - smooth(0.5, 0.85, cc);
    const hedge = PARTS.hedgerow(x, z) * cv[1];
    return Math.max(
      Math.min(1, 0.75 * cv[0]) * solid,
      (0.05 * cv[1] * smooth(-0.2, 0.3, fbm(x * 0.012 + 20, z * 0.012, 2)) + hedge) * solid
    );
  }
  // stunted trees just under the lip so the ramp stays clear
  const treeScaleAt = (x, y, z) => lerp(0.55, 1, smooth(10, 90, rimZ(x) - z) + smooth(-10, -60, rimZ(x) - z));
  function canopyCover(x, z) {
    const r = rimZ(x) - z;
    if (Math.abs(x) < 1800 && r > -14 && r < 30) return 0; // the lip and its rock stay single trees
    if (lzSD(x, z) < 6 || treeRow(x, z) > 0.2 || clearing(x, z) || Math.hypot(x, z - 40) < 110) return 0;
    if (roadDist(x, z) < 12) return 0;
    return PARTS.woodsCover(coverAt(x, z, _cv2)[0], x, z);
  }
  function surface(x, z) {
    return z > RAMP.zE - 1 && z < RAMP.zB + 6 && rampW(x, z) > 0.5 ? rampY(z) - 0.1 : -1e9;
  } // the pilot stands exactly on the deck
  // The top of the drawn deck (boards 0.06 m thick centred 0.03 m over rampY, see build), m, or -1e9 off it: where the drawn feet stand
  // (src/render/glider-model.js drawnGround). The physics stands 0.1 m under rampY (surface above).
  const standTop = (x, z) => (surface(x, z) > -1e8 ? rampY(z) + 0.08 : -1e9); // (+0.08: the boards' top, and a little for their tilt)
  const LINE = points('0,-40 60,-600 150,-1100 220,-1600 250,-1950');
  function gates() {
    const path = U.makePath(LINE, 4),
      out = [],
      rz = -1150,
      rp = path.byZ(rz);
    for (let s = 260; s < path.length - 30; s += 120) {
      const p = path.atS(s);
      if (Math.abs(p.z - rz) > 60) out.push({ type: 'poles', x: p.x, z: p.z, width: 36, h: 26 });
    }
    out.push({ type: 'ring', x: rp.x, y: height(rp.x, rz) + 30, z: rz, r: 20 });
    {
      const g = lzXZ(-STRIP_HL + 30, 0);
      out.push({ type: 'poles', x: g.x, z: g.z, width: 40, h: 18 });
    } // over the near end of the main strip
    return out.sort((a, b) => b.z - a.z);
  }

  function build(api) {
    SW.worlds.hensons.lz = { x: TGT.x, z: TGT.z, hx: LX, hz: LZv, out: 300, hgt: 40 };
    const { THREE, lin, add, gridH, rand } = api,
      H = api.sampleH,
      {
        mat,
        decal,
        quad,
        box,
        houseList,
        dropHouses,
        rockBand,
        road,
        draped,
        pathPoints,
        targetRings,
        mowStripes,
        stripeOverlay,
        windsock
      } = PARTS.builder(api);
    const concrete = mat(0xb9b5ad),
      wood = mat(0x7a6248);
    // The radial ramp: a deck with the red line at its lip; the front stands out over the drop on posts.
    {
      // The deck: boards laid across the fan, 22 cm wide with 3 cm gaps, each tilted to the curve; a dark underlay keeps the ground from
      // showing through the gaps; stringers along both edges; the last board painted red (the red line); timber posts under the front.
      const BW = 0.22,
        GAP = 0.03,
        n = Math.floor((RAMP.zB - RAMP.zE) / (BW + GAP));
      const tones = [0x9a7b55, 0x8c6e4a, 0xa4855d, 0x937352].map(h => new THREE.Color(lin(h))),
        dm = new THREE.Object3D();
      const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.06, BW), new THREE.MeshLambertMaterial(), n);
      for (let i = 0; i < n; i++) {
        const z = RAMP.zE + (i + 0.5) * (BW + GAP),
          sl = RAMP.s0 - 2 * RAMP_C * (z - RAMP.zE);
        dm.position.set(0, rampY(z) + 0.03, z);
        dm.rotation.set(Math.atan(sl), 0, 0);
        dm.scale.set(2 * rampHW(z), 1, 1);
        dm.updateMatrix();
        slats.setMatrixAt(i, dm.matrix);
        slats.setColorAt(i, i === 0 ? new THREE.Color(lin(0xd01818)) : tones[(i * 7) % 4]);
      }
      add(slats, true, true);
      const zs = [];
      for (let k = 0; k <= 9; k++) zs.push(RAMP.zE + ((RAMP.zB - RAMP.zE) * k) / 9);
      for (let k = 0; k + 1 < zs.length; k++)
        quad(zs[k], zs[k + 1], rampHW(zs[k]), rampHW(zs[k + 1]), rampY(zs[k]) - 0.04, rampY(zs[k + 1]) - 0.04, 0x2e251c, 2); // underlay
      for (const sd of [-1, 1])
        for (let k = 0; k + 1 < zs.length; k++) {
          // edge stringers
          const za = zs[k],
            zb = zs[k + 1],
            xa = sd * rampHW(za),
            xb = sd * rampHW(zb),
            ya = rampY(za),
            yb = rampY(zb),
            l = Math.hypot(xb - xa, yb - ya, zb - za);
          const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.3, l), wood);
          m.position.set((xa + xb) / 2, (ya + yb) / 2 - 0.1, (za + zb) / 2);
          m.lookAt(xb, yb - 0.1, zb);
          add(m, true);
        }
      for (const fx of [-1, -0.55, 0, 0.55, 1])
        for (const pz of [RAMP.zE + 0.5, RAMP.zE + 5, RAMP.zE + 10]) {
          // posts and the cross beam under the front
          const px = fx * (rampHW(pz) - 0.4),
            top = rampY(pz),
            g = gridH(px, pz),
            hgt = Math.max(0.5, top - g + 1),
            m = new THREE.Mesh(new THREE.BoxGeometry(0.35, hgt, 0.35), wood);
          m.position.set(px, top - hgt / 2 - 0.05, pz);
          add(m, true);
        }
      const b = new THREE.Mesh(new THREE.BoxGeometry(RAMP.wF * 2, 0.4, 0.4), wood);
      b.position.set(0, rampY(RAMP.zE) - 0.3, RAMP.zE + 0.5);
      add(b, true);
    }
    box(-46, 70, 12, 4, 8, 'launch shelter', 0.1, 0x8a6d50); // the TTT launch shelter and benches
    {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(14, 0.6, 10), mat(0x4a4a4e));
      roof.position.set(-46, gridH(-46, 70) + 3.9, 70);
      roof.rotation.y = 0.1;
      add(roof, true);
    }
    box(38, 64, 5, 1, 2, 'bench', 0, 0x7a6248);
    box(-28, 40, 5, 1, 2, 'bench', 0, 0x7a6248);
    // Sandstone cap rock along the working face: a broken band of weathered grey-brown rock just under the lip, none at the ramp.
    const brow = [];
    for (let x = -2400; x <= 1400; x += 6) {
      const sl = (rimZ(x + 3) - rimZ(x - 3)) / 6,
        l = Math.hypot(1, sl);
      brow.push({ x, z: rimZ(x), nx: sl / l, nz: -1 / l, gap: Math.abs(x) < 24 || vnoise(x * 0.006 + 2, 3.3) < -0.35 });
    }
    rockBand(brow, {
      colors: [0x857a63, 0x625c50],
      back: 6,
      front: 35,
      lift: 0.5,
      minDrop: 14,
      minTop: 0,
      height: 16,
      share: 0.45,
      out: 1,
      lean: 3,
      rough: 1.5,
      noise: () => [1, 2]
    });
    // Roads
    const onGround = hex => mat(hex, { side: THREE.DoubleSide, ...decal(-3) });
    for (const [path, w, hex] of [
      [HGR, 6, 0x55565a],
      [LANE, 4.5, 0x6a665e],
      [DAVIS, 5, 0x5a5a5c]
    ])
      road(pathPoints(path, 6), w, onGround(hex), draped(0.35));
    // The valley road through Dunlap, on the coarse ground: level across, over the highest of its middle and 5 m to either side
    road(pathPoints(VALLEY_RD, 40), 9, onGround(0x5b5c5f), p => {
      const y = Math.max(H(p.x - p.nx * 5, p.z - p.nz * 5), H(p.x + p.nx * 5, p.z + p.nz * 5), H(p.x, p.z)) + 1.5;
      return [y, y];
    });
    // Houses: along the roads near the LZ and on the plateau, and wherever the land cover is built up (Dunlap, the valley farms).
    const { all, put: mk } = houseList((x, z) => lzM(x, z) < 1.25 || clearing(x, z));
    for (const [P, n, off] of [
      [HGR, 40, 16],
      [DAVIS, 22, 16],
      [LANE, 12, 18]
    ])
      for (let s = 30; s < P.length - 20; s += P.length / n) {
        const p = P.atS(s + rand() * 20),
          side = rand() < 0.5 ? -1 : 1,
          o = off + rand() * 30,
          x = p.x - p.tz * side * o,
          z = p.z + p.tx * side * o;
        if (api.slopeAt(x, z) < 0.3) mk(x, z, Math.atan2(p.tx, p.tz), rand() < 0.5, false);
      }
    {
      const cv = [0, 0, 0, 0];
      let nB = 0;
      for (let k = 0; k < 60000 && nB < 700; k++) {
        const x = lerp(-8800, 8800, rand()),
          z = lerp(-8800, 4300, rand());
        coverAt(x, z, cv);
        if (cv[2] < 0.55 || api.slopeAt(x, z) > 0.3) continue;
        if (mk(x, z, rand() * 3.14, rand() < 0.35, rand() < 0.5)) nB++;
      }
    }
    for (let k = 0, n = 0; k < 600 && n < 40; k++) {
      const x = lerp(-1500, 1500, rand()),
        z = rimZ(x) + 120 + rand() * 700;
      if (api.slopeAt(x, z) < 0.18 && mk(x, z, rand() * 3.1, rand() < 0.5, true)) n++;
    } // homes on the plateau behind launch
    if (HDS.some(S => S.D.bld && S.D.bld.length)) {
      // real buildings: inside a set's box the seeded houses give way to Overture footprints (ODbL, OpenStreetMap)
      const inBox = (x, z) => HDS.some(S => boxK(S.box, x, z, S.f) > 0.5);
      dropHouses(all, h => inBox(h.x, h.z));
      const seen = new Set(); // (the same building in two sets: one per 6 m cell)
      for (const S of HDS.slice().reverse())
        for (const [x, z, w, d, rot, hh] of S.D.bld) {
          // finest set first
          if (boxK(S.box, x, z, S.f) <= 0.5 || lzM(x, z) < 1.25 || clearing(x, z)) continue;
          const r = rimZ(x) - z;
          if (Math.abs(x) < 300 && r > -40 && r < 75) continue; // the brow by launch stays clear (as at Lookout)
          if (Math.hypot(x + 46, z - 70) < 25) continue; // the hand-placed launch shelter stands in for the real one
          const key = Math.round(x / 6) + ',' + Math.round(z / 6);
          if (seen.has(key)) continue;
          seen.add(key);
          all.push({ x, y: gridH(x, z), z, w, d, h: hh, rot: -rot, wood: (Math.abs(x * 7 + z * 3) | 0) % 5 === 0, real: true });
        }
    }
    const club = { x: EB[0] + ETX * 40 - ENX * 30, z: EB[1] + ETZ * 40 - ENZ * 30 };
    box(club.x, club.z, 22, 6, 12, 'TTT clubhouse', Math.atan2(-ETZ, ETX), 0xc9bca4); // the club's pavilion past the top of the tree row
    api.chalets(all, 0x4a4a4e);
    {
      // Mown stripes across the LZ: bands of a known size to judge height on the flare
      const tex = mowStripes();
      const strip = (L, W, at) => {
        // a mown strip L x W on the ground (at(a, b) -> world point; a along it, b across), stripes across it every 8 m
        const t = tex.clone();
        t.needsUpdate = true;
        t.repeat.set(L / 128, 1);
        const gg = new THREE.PlaneGeometry(L, W, Math.ceil(L / 10), 4);
        gg.rotateX(-Math.PI / 2);
        const pa = gg.attributes.position;
        for (let i = 0; i < pa.count; i++) {
          const p = at(pa.getX(i), -pa.getZ(i));
          pa.setXYZ(i, p.x, gridH(p.x, p.z) + 0.05, p.z);
        }
        gg.computeVertexNormals();
        add(stripeOverlay(gg, t), false, true);
      };
      strip(2 * STRIP_HL, 2 * STRIP_HW, lzXZ); // the main strip
      strip(SM.s1 - SM.s0, 2 * SM.hw, (a, b) => {
        const s = (SM.s0 + SM.s1) / 2 + a,
          n = SM.n + b;
        return { x: EA[0] + ETX * s + ENX * n, z: EA[1] + ETZ * s + ENZ * n };
      }); // the small one by the tree row
    }
    targetRings([7.62, 5.28, 2.93, 1.17], TGT.x, gridH(TGT.x, TGT.z), TGT.z);
    const ws = lzXZ(-60, STRIP_HW + 25);
    windsock(ws.x, ws.z, concrete);

    buildLift(api, all);
  }

  /* ---- Lift (docs/PHYSICS.md): src/world/worlds/site-air.js has the machinery; here are Henson's places, numbers and mix ---- */
  const AIR = SW.siteAir;
  function buildLift(api, houses) {
    const { gridH } = api,
      { level, meanWind, windBox } = AIR;
    const heatK = (x, z) => clamp(1 + 0.5 * (air.sunHeat(x, z) / 0.9 - 1), 0.7, 1.25);
    const air = AIR.make({
        api,
        seed: 2026,
        sunDir: SW.worlds.hensons.sun,
        cover: coverAt,
        surface: (sunK, sum, total) => (sunK * sum) / total,
        heatK,
        lowK: () => 0,
        leanS: (h, climb) => (0.3 / climb) * h,
        cloudSpot: (o, h) => {
          o.x = lerp(-3200, 3600, h(1));
          o.z = h(7) < 0.8 ? lerp(-1400, -4800, h(2)) : lerp(rimZ(o.x) - 250, rimZ(o.x) - 1200, h(2));
        },
        cloudN: 9,
        cloudGrow: [450, 1200]
      }),
      { rand, between, therm, big, thermal, col, cycle, inColumn, cloudGroup } = air;
    const CB = SW.CLOUD.base,
      COL_TOP = CB + 120, // m: every column reaches cloud base; from there on its cloud carries the lift (cloud-air.js)
      RT_TOP = CB + 150;
    const clumps = air.houseClumps(
      houses.filter(h => Math.hypot(h.x, h.z + 1500) <= 4500),
      24
    );

    /* 1) House thermals over the foothills off launch: one slot per knob (KNOBS), always working. The source is the sunniest of three spots
       within ~80 m of the knob's top. Wide smooth cores, 2.5-3.3 m/s (S), from ~50 ft above the ground to cloud base. */
    const HOUSE_K = [0.95, 1.05, 1, 0.85, 0.7], // strength by wind level
      house = KNOBS.map(([x, z, h, k], i) => ({ i, kx: x, kz: z, h, k: k || 1, T: 520, ph: 0, inst: [{}, {}] })),
      HOUSE = {
        seeds: [17.3, 3.1],
        on: 0.75,
        off: 0.66,
        born: 0.08,
        up: 0.12,
        spot: (h, q, sl) => {
          const an = h(1 + q) * (Math.PI * 2),
            d = 80 * Math.sqrt(h(4 + q));
          return [sl.kx + Math.cos(an) * d, sl.kz + Math.sin(an) * d, 0.2 * h(7 + q)];
        },
        size: (o, h, sl) => {
          o.S = (2.5 + 0.8 * clamp(sl.h / 80, 0, 1) * (0.6 + 0.4 * h(9))) * heatK(o.x, o.z) * sl.k;
          o.R = (120 + 40 * h(10)) * (sl.k > 1 ? 1.2 : 1); // (sl.k: the bigger knob before the LZ)
        }
      },
      houseState = (sl, j, t) => air.slotState(sl, j, t, HOUSE);

    // 2) Ridge thermals, only along the short working ridge. By wind level: RT_N slots, RT_K strength.
    const RT_N = [3, 5, 6, 3, 3],
      RT_K = [0.85, 1, 1.15, 0.75, 0.6],
      ridge = air.ridgeSlots(6, -1800, 1000, rimZ);

    /* 3) Valley and plateau thermals (for flying away from the site and the cross-country courses), re-picked every flight, leaning toward the
       hottest ground. A row: [how many, tries, where]. Every course needs lift on and off its line; add rows at the end. */
    const RO_K = [1, 1, 1.05, 0.8, 0.65],
      roTherms = air.routeThermals(190),
      src = air.sources(rand, 450),
      ROUTE = (() => {
        const { spot, best, between: b } = src,
          NOWHERE = { x: 1e9, z: 1e9, S: 0 }; // a try on the wrong ground (dropped in rollRoute)
        // the hottest of 6 spots in a box, or along the line (x0, z0)-(x1, z1), up to wx and wz m wide; S0 to S0 + S1 m/s
        const box = (x0, x1, z0, z1, S0, S1, ok) =>
            best(
              spot(x0, x1, () => b(z0, z1), S0, S1, ok, NOWHERE),
              0
            ),
          line = (x0, x1, wx, z0, z1, wz) =>
            best(() => {
              const k = rand(),
                x = lerp(x0, x1, k) + wx * (rand() - 0.5),
                z = lerp(z0, z1, k) + wz * (rand() - 0.5);
              return { x, z, S: 2.8 + 0.7 * rand() };
            }, 0),
          foot = x => {
            const r = 250 + 900 * rand();
            return rimZ(Math.max(-4000, Math.min(1600, x))) - r - (x > 1600 ? 1300 : 0);
          };
        return [
          [30, 240, box(-8500, 8500, -8500, -2300, 2.7, 0.8, (x, z) => gridH(x, z) < 330)], // the valley floor
          [14, 160, spot(-6000, 6000, foot, 2.7, 0.8, (x, z) => gridH(x, z) < 520)], // the foot of the escarpment
          [18, 160, box(-6000, 7000, 600, 4200, 2.9, 0.8, (x, z) => gridH(x, z) > 560)], // the plateau behind launch
          [12, 120, box(-9000, 9000, -9000, -6500, 2.8, 0.8)], // the far side of the valley
          [8, 80, box(1600, 4500, -1800, 600, 2.8, 0.7)], // the spur north-east of the gap
          [8, 80, box(-4000, 2600, -3000, -2100, 2.6, 0.8)], // the fields around the LZ
          // For the cross-country courses
          [10, 100, box(-4500, 3500, 1300, 3200, 2.9, 0.7)], // the plateau right behind launch
          [10, 100, box(3800, 8800, -2300, -7200, 2.8, 0.7)], // the valley north-east
          [8, 100, box(-3800, 300, -4800, -8200, 2.8, 0.7)], // Dunlap to the west side
          [6, 80, box(-1200, 3800, -4600, -7000, 2.7, 0.7)], // the middle of the valley
          [4, 60, box(3200, 5800, -900, -2400, 2.8, 0.7)], // the north spur and its bench
          [6, 60, line(4000, 7200, 900, -2400, -5400, 900)], // the spur-to-valley line
          [6, 60, box(-4200, -1800, -7600, -500, 2.8, 0.7)], // the west side of the valley, south toward the brow
          [4, 60, box(-3200, -1300, -7900, -5800, 2.8, 0.7)], // around the west turnpoint
          [4, 60, box(4300, 6200, -2000, -3900, 2.8, 0.7)], // off the end of the north spur
          // Across the valley: the far rim, its plateau and the valley floor out to it
          [
            18,
            140,
            best(
              spot(-1500, 10500, x => -8800 - 0.33 * x + (rand() - 0.6) * 2600, 2.9, 0.7),
              0
            )
          ],
          [10, 120, box(-5500, 10000, -9800, -6500, 2.8, 0.7)],
          [6, 80, box(-5500, -1500, -8000, -6000, 2.8, 0.7)],
          [8, 100, line(8800, 6200, 1400, -11500, -3000, 900)] // back across from the north range
        ];
      })();
    function rollRoute() {
      const pts = ROUTE.flatMap(row => src.pick(...row)).filter(p => p.S > 0);
      roTherms.forEach((f, i) => src.place(f, pts[i]));
    }
    // 4) Cloud streets. On a street day most of the ordinary valley thermals do not get going.
    const ST = air.streets([0, -2000], 10000, rr =>
      roTherms.forEach(f => {
        if (rr() < 0.6) f.S = 0;
      })
    );

    /* rollThermals(seed): a new layout of every thermal for one flight. The parts draw random numbers in this order: add new draws only at
       the end. */
    function rollThermals(seed) {
      air.reseed(seed);
      air.rollLaunchAir(rimZ, [39, -900, 1000], [18, -700, 900]);
      rollValleyThermals();
      rollBigThermals();
      rollRidgeFalseThermals();
      air.rollClouds();
      ridge.roll();
      house.forEach(sl => {
        sl.T = 440 + rand() * 200;
        sl.ph = rand() * sl.T;
      });
      rollRoute();
      ST.roll(seed);
      giveTurns();
    }
    // Every thermal gets its turn in a Full day (src/sim/day-lift.js), which draws no random numbers. The house thermals are dealt as their slots.
    function giveTurns() {
      const onFace = f => smooth(1300, 700, rimZ(f.x) - f.z), // 1 on the mountain and its slope .. 0 out over the valley
        slots = house.map(sl => ({ x: sl.kx, z: sl.kz, S: 1, sl }));
      for (const list of [roTherms, therm, air.weak, air.pockets, slots])
        SW.dayLift.deal(list, (f, sun) => air.sunHeat(f.x, f.z, sun), onFace, X_COMPASS);
      for (const { sl, starts, stops } of slots) Object.assign(sl, { starts, stops });
    }
    const EVENING = { height: (x, z) => SW.worlds.hensons.height(x, z), rimZ, xCompass: X_COMPASS };
    const ridgeX = () => between(-1500, 900); // a random spot along the working ridge, m
    // Pockets over the house clumps, and small hot pockets around each foothill house thermal (KNOBS).
    function rollValleyThermals() {
      const CLUMP = { radius: [24, 7], strength: [0.6, 0.4], sinkRing: 0.3, cycleS: [80, 60], floor: 0.25 },
        KNOB = { radius: [26, 7], strength: [0.75, 0.25], sinkRing: 0.32, cycleS: [85, 60], floor: 0.3 };
      clumps.forEach(c => air.scatter('gen', 2, c.x / c.n, c.z / c.n, 120, CLUMP));
      KNOBS.forEach(([x, z]) => air.scatter('hot', 3, x, z, 220, KNOB));
    }
    // The big approach thermals.
    function rollBigThermals() {
      const BIG = { radius: [120, 40], strength: [0.9, 0.1], sinkRing: 0.25, cycleS: [180, 60], floor: 0.65 };
      const slope = () => {
        const x = between(-1300, 1100),
          f = 0.3 + 0.4 * rand();
        return { x, z: lerp(rimZ(x), LZC.z, f) };
      };
      const offBrow = (x, r0, r1) => ({ x, z: rimZ(x) - (r0 + r1 * rand()) });
      air.addBig(5, BIG, slope, 300); // the slope below launch
      air.addBig(3, BIG, () => lzXZ((rand() - 0.5) * 1400, -(200 + 300 * rand())), 350); // the flat land by the LZ
      air.addBig(3, BIG, () => offBrow(ridgeX(), 130, 70), 400); // just off the brow
      air.addBig(2, BIG, () => offBrow((rand() < 0.5 ? -1 : 1) * (150 + rand() * 500), 40, 40), 250); // close in on the ridge
      air.addOverLaunch(RZ0 - 40, RIM + 100);
      therm.push(...big);
    }
    // False thermals: four on the ridge, and one in Henson Gap.
    function rollRidgeFalseThermals() {
      for (let n = 0; n < 4; n++) {
        const x = ridgeX(),
          r = 90 + 50 * rand();
        therm.push(thermal('hot', x, rimZ(x) - r, AIR.FALSE));
      }
      therm.push(thermal('hot', 1450, 120, AIR.GAP));
    }

    // The cumulus over each kind of thermal; both: a cloud for each of a slot's two columns.
    const both = (sl, make) => [0, 1].map(j => ({ sl, j, c: make() })),
      cloudVis = air.clouds.map(() => cloudGroup(14, 320, 260, 460, 130, 360)),
      ridgeVis = ridge.slots.flatMap(sl => both(sl, () => cloudGroup(12, 300, 220, 360, 110, 300))),
      houseVis = house.flatMap(sl => both(sl, () => cloudGroup(10, 300, 220, 340, 110, 280))),
      routeVis = roTherms.map(f => ({ f, c: cloudGroup(8, 280, 200, 320, 100, 260) })),
      visWind = windBox();
    api.onUpdate(() => {
      const t = AIR.now(),
        n = RT_N[level()];
      air.showCloudThermals(cloudVis, t);
      const Vm = meanWind(CB + SW.CLOUD.up, visWind);
      for (const { sl, j, c } of ridgeVis) {
        const o = ridge.state(sl, j, t);
        air.showColumnCloud(c, o, sl.i < n ? air.cloudK(o, 0.62, 0.7) : 0, Vm, 2.5, 520, RT_K[level()]);
      }
      for (const { sl, j, c } of houseVis) {
        const o = houseState(sl, j, t);
        air.showColumnCloud(c, o, air.cloudK(o, 0.67, 0.75, 0.06), Vm, 2.8, 480, HOUSE_K[level()]);
      }
      for (const { f, c } of routeVis) air.showColumnCloud(c, f, air.cloudK(cycle(f, t)), Vm, 2.8, 440, RO_K[level()]);
      ST.show();
      SW.cloudShade.set(air.shadowers, api.camera);
    });

    // Strength by altitude (m above sea level -> peak core lift, m/s), set on Henson's valley (LZY) and launch (RIM)
    const CAPS = {
      gen: air.heightCap(
        [
          [LZY, 0.25],
          [RIM, 1.27],
          [1105, 2.3],
          [1472, 3.0]
        ],
        230
      ),
      hot: air.heightCap(
        [
          [LZY, 0.55],
          [456, 2.0],
          [RIM, 3.1],
          [1105, 3.6],
          [1472, 3.8]
        ],
        230
      ),
      big: air.bigHeightCap(LZY, RIM - LZY, 230)
    };
    const RL = (RLk = SW.ridgeLift.make({
      height: (x, z) => SW.worlds.hensons.height(x, z),
      xCompass: X_COMPASS,
      sun: () => SUN,
      cover: canopyCover,
      share: (x, z) => (SW.joined ? SW.joined.HA(x, z) : 1)
    }));
    SW.ridgeLift.inst.hensons = RL; // (audits, dev viewer)
    const faceWind = AIR.faceWindAt(RIM),
      drift = (th, age) => age - th.T / 2, // the pockets drift downwind with their age (s), over their source half way through
      fade = () => 1;
    api.setLift(P => {
      const t = AIR.now(),
        r = rimZ(P.x) - P.z,
        wf = faceWind((rimZ(P.x + 5) - rimZ(P.x - 5)) / 10),
        agl = P.y - gridH(P.x, P.z),
        D = SW.liftDbg; // (the dev lift viewer's sums)
      // Ridge lift, lee sink and rotor from the terrain itself (ridge-lift.js; it adds itself to SW.liftDbg.ridge)
      const wallL = RL.lift(P);
      let L = wallL;
      // The venturi in Henson Gap: as the wind picks up the air rushes through the notch, sinking and rough (TTT site guide).
      if (wf > 0 && P.x > GAP.x0 - 150 && P.x < GAP.x1 + 150 && P.z > -700 && P.z < 900 && agl < 450)
        L -= 1.2 * wf * wf * smooth(GAP.x0 - 150, GAP.x0 + 100, P.x) * smooth(GAP.x1 + 150, GAP.x1 - 100, P.x) * smooth(450, 150, agl);
      // in Medium and High wind the face air swamps the random pockets and sink rings near launch
      const wallK = 1 - 0.8 * smooth(0.45, 0.8, wf) * smooth(320, 160, r) * smooth(-20, 20, r) * ridgeK(P.x);
      L = air.launchAirLift(L, P, t, agl, wallK);
      const q = air.pocketLift(P, t, agl, CAPS, drift, fade); // valley pockets and the big approach thermals
      L += q.big;
      L += q.small;
      const lzL = AIR.lzLift(P.y - lzY(P.x, P.z), lzM(P.x, P.z));
      L += lzL;
      const cloudL = agl > 15 ? air.cloudLift(P, t, agl) : 0;
      L += cloudL;
      if (D) D.cloud += cloudL;
      const columns = agl > 6 ? columnsLift(P, t, agl) : 0;
      L += columns;
      L += ST.lift(P);
      if (D) D.false += L - wallL - (q.big + lzL + columns) - cloudL;
      // The glass-off, in the evening of a Full day (it counts as ridge lift: it is no thermal to circle in)
      if (SW.day.now.glass > 0) {
        const glass = SW.dayLift.glassOff(EVENING, P.x, r, P.y - RIM, agl, t);
        L += glass;
        if (D) D.ridge += glass;
      }
      return L;
    });
    // The house, ridge and valley thermals: m/s at P. Called above 6 m.
    const colWind = windBox();
    function columnsLift(P, t, agl) {
      const w = level(),
        Vm = meanWind(P.y, colWind);
      let L = 0;
      if (P.y < COL_TOP) {
        const capY = smooth(6, 40, agl) * smooth(COL_TOP, COL_TOP - 220, P.y);
        for (const sl of house) {
          for (let j = 0; j < 2; j++) {
            const o = houseState(sl, j, t);
            if (AIR.aside(P, o.x, o.g0, Vm)) continue;
            if (o.on && o.life > 0 && inColumn(o, P, Vm, COL_TOP, 0.6, 0.22, 2.8))
              L += o.S * HOUSE_K[w] * o.life * capY * (col.core * col.lo * col.hi);
          }
        }
      }
      if (P.y < RT_TOP && agl > 8) {
        const capY = smooth(8, 50, agl) * smooth(RT_TOP, RT_TOP - 200, P.y);
        for (let s = 0; s < RT_N[w]; s++)
          for (let j = 0; j < 2; j++) {
            const o = ridge.state(ridge.slots[s], j, t);
            if (!o.on || o.life <= 0 || !inColumn(o, P, Vm, RT_TOP, 0.6, 0.2, 2.5)) continue;
            const rag = w === 3 ? 0.7 + 0.3 * Math.sin(t * 0.9 + s * 2.1 + j) * Math.sin(t * 0.37 + s) : 1; // High wind tears at them
            L += o.S * RT_K[w] * rag * o.life * capY * (col.core * col.lo * col.hi);
          }
      }
      if (P.y < COL_TOP) {
        const capY = smooth(6, 45, agl) * smooth(COL_TOP, COL_TOP - 220, P.y);
        for (const f of roTherms) {
          if (AIR.aside(P, f.x, f.g0, Vm) || !cycle(f, t).on) continue;
          if (inColumn(f, P, Vm, COL_TOP, 0.55, 0.25, 2.8)) L += f.S * RO_K[w] * f.life * capY * (col.core * col.lo * col.hi);
        }
      }
      return L;
    }

    rollThermals(2026); // the first layout; then a new one every flight
    SW.worlds.hensons.newFlight = () => rollThermals(Math.floor(Math.random() * 1e9));
    // The thermals working at time t, for the birds and the other cross-country pilots (the same ones you fly): those worth stopping for.
    SW.worlds.hensons.rivalThermals = t => {
      const out = [],
        w = level();
      for (const sl of house) for (let j = 0; j < 2; j++) air.seeColumn(out, houseState(sl, j, t), HOUSE_K[w], 2.8);
      for (const f of roTherms) air.seeColumn(out, cycle(f, t), RO_K[w], 2.8);
      for (let s = 0; s < RT_N[w]; s++) for (let j = 0; j < 2; j++) air.seeColumn(out, ridge.state(ridge.slots[s], j, t), RT_K[w], 2.5);
      air.seeCloudsAndBig(out, t, CB - 130);
      // the glass-off along the working ridge, where the evening sun still reaches. A few places a call may still have to be worked out
      if (SW.day.now.glass > 0) {
        let fresh = 3;
        for (let x = -1200; x <= 900; x += 420) {
          if (!SW.dayLift.sunKnown(EVENING, x) && fresh-- <= 0) continue;
          out.push({ x, z: rimZ(x) - 150, r: 120, w: SW.dayLift.glassOff(EVENING, x, 150, 100, 100, t), top: RIM + 250 });
        }
      }
      return out.filter(q => q.w >= 1.5);
    };
    SW.hensonsLift = { sun: SUN, geo: { rimZ, ridgeK, lzM, crestY: x => realH(x, rimZ(x) + 25) } }; // for the launch prompt and the other pilots
  }

  // The sun over the Sequatchie Valley, picked when the world loads.
  const SUN = { doy: 152, hour: 13, elev: 70, az: 160 },
    rollSun = () => AIR.rollSun(SUN, SW.worlds.hensons.sun, 35.35, -85.33, 50);
  const turbW = {};
  /* ---- The set-up area of a Full day (src/ui/setup-area.js; career days only here) ----
     On the flat pad behind the ramp. No storage boxes and no shop building: your glider is parked, the others stay at Lookout.
     The fields are those of lookout-launch.js `setup`. */
  const SETUP = {
    you: { x: 9, z: 60, look: -0.25, up: -0.05 },
    glider: { x: -6, z: 42, yaw: 0 },
    boxes: [],
    pilots: [
      { x: -4, z: 46 },
      { x: 9.5, z: 54 },
      { x: -3.5, z: 64 }
    ], // where other pilots stand (ui/setup-pilots.js) // prettier-ignore
    // the other pilots' gliders (modes/pilot-gliders.js) and the line for the ramp (modes/launch-line.js)
    rigs: [
      [-9, 49],
      [14, 43.5],
      [-9, 54.5],
      [14, 49],
      [-9, 60]
    ].map(([x, z]) => ({ x, z, yaw: 0 })),
    line: [
      [0, RAMP.zB + 3],
      [2, 38],
      [3, 44],
      [3, 50],
      [2, 56],
      [0, 62],
      [-4, 68]
    ],
    walk: { x: [-30, 30], edge: () => RAMP.zB + 4, back: () => 72, fences: [] }
  };

  /* Places for career discovery (src/modes/discovery.js, the fields are explained there). Keys are saved with the career: do not change them. */
  const sights = (() => {
    let all = null;
    return () => {
      if (all) return all;
      const NEAR = { h: 4, r: 130, see: 900, points: 1 },
        MID = { h: 10, r: 220, see: 1500, points: 2 },
        FAR = { h: 10, r: 350, see: 2200, points: 3 },
        s = (key, name, at, kind, more) => ({ key, name, x: at.x, z: at.z, ...kind, ...more }),
        brow = x => ({ x, z: rimZ(x) - 20 }),
        knob = i => ({ x: KNOBS[i][0], z: KNOBS[i][1] });
      all = [
        s('hg_shelter', 'the launch shelter', { x: -46, z: 70 }, NEAR, { r: 45 }),
        s('hg_lz', 'the landing field', TGT, NEAR, { h: 1, r: 90 }),
        s('hg_knob', 'the big knob by the landing field', knob(1), NEAR, { r: 200 }),
        s('hg_west', 'the west knob', knob(6), MID),
        s('hg_hill', 'the hill before the gap', knob(3), MID),
        s('hg_gap', 'Henson Gap', { x: 1500, z: 200 }, MID, { h: 4 }),
        s('hg_north', 'the north spur', { x: 3000, z: -1660 }, MID, { r: 300 }),
        s('hg_south', 'the south brow', brow(-2400), MID),
        s('hg_plateau', 'the farms on the plateau', { x: 800, z: 2600 }, FAR),
        s('hg_dunlap', 'Dunlap', { x: -2520, z: -5307 }, FAR, { r: 400 }),
        s('hg_far', 'the far rim of the valley', { x: 2000, z: -9850 }, FAR, { r: 500 }),
        s('hg_range', 'the north range', { x: 9000, z: -11850 }, FAR, { r: 500 })
      ];
      return all;
    };
  })();

  SW.worlds.hensons = {
    key: 'hensons',
    setup: SETUP,
    get sights() {
      return sights();
    },
    launchAlt: PADY, // m above sea level (modes/day-rivals.js)
    lzM, // how far out from the middle of the landing field: 1 on its edge
    slopeAt: (x, z) => RLk && RLk.sample(x, z),
    name: 'Henson’s Gap',
    sub: '2,380 ft · 1,420 ft AGL',
    tag: 'HENSON GAP · TN',
    cloudBase: SW.CLOUD.base, // where the clouds take over the lift (engine-world.js cloudAir / cloudTurb, cloud-air.js)
    blurb:
      'Run off the Tree Toppers’ radial ramp on Walden Ridge, work the short ridge and the house thermals over the foothills, and glide out over the Sequatchie Valley to the big field below.',
    seed: 47,
    near: { x0: -1900, x1: 2100, z0: -2700, z1: 500, gx: 400, gz: 320 },
    mid: { x0: -9000, x1: 9000, z0: -9000, z1: 4500, gx: 450, gz: 338 },
    far: { x0: -20000, x1: 20000, z0: -21000, z1: 11000, gx: 364, gz: 290 },
    maxH: 900,
    sun: [0.5, 0.55, 0.35],
    rollSun,
    sunColor: 0xfff0d8,
    sunInt: 3.0,
    hemi: [0xc4dcff, 0x5d5a40, 1.1],
    skyGrad: { top: 0x2b66c4, mid: 0x5b93d8, hor: 0xb4cde4 },
    haze: 0xb4cde4,
    fog: 0.00016,
    exposure: 0.62,
    sky: { turbidity: 5, rayleigh: 1.4, mie: 0.006, g: 0.82 },
    shadowTint: [0.45, 0.5, 0.64],
    snowyTrees: false,
    treeCount: 20000,
    farTrees: 5000,
    treeScale: 0.6,
    corridorScale: 0.2,
    // Start on the ramp: 9 / 7 / 5 / 3 m behind (even calm starts halfway down the 18 m ramp) the red line for None / Weak / Medium / High (as Lookout).
    ramp: { x: 0, zTop: RAMP.zB, zEnd: RAMP.zE, wF: RAMP.wF, wB: RAMP.wB },
    start: {
      x: 0,
      dx: 0,
      dz: -1,
      get back() {
        const lv = SW.wind ? SW.wind.level : 2;
        return [9, 7, 5, 3, 2][lv] == null ? 5 : [9, 7, 5, 3, 2][lv];
      },
      get z() {
        return RAMP.zE + this.back;
      },
      get runLen() {
        return this.back + 0.4;
      }
    },
    timeBase: 75,
    // Wind (site guide: preferred 320, 280-350): 3 mph from the north on the valley floor veering to 25 mph from the NW (320) at ~4,300 ft.
    wind: { alt0: LZY, alt1: 1300, mph0: 3, mph1: 25, from0: 40, from1: 0, compass: 320 },
    // Cross-country: seven sport class and seven open class tasks (src/modes/comp.js says which fly in each competition). As at Lookout: the first
    // turnpoint is on the working ridge (SOUTH RIDGE, 60 m out), the last is back over LAUNCH, goal is the LZ. Sport ~11-13 km;
    // open 19-31 km. Coordinates checked against the scan (valley floor 205-250 m, NE escarpment brow z ~ -1,600..-2,000, west side of the valley ~450 m).
    xcTasks: (() => {
      const R = { x: -700, z: rimZ(-700) - 60, r: 200, name: 'SOUTH RIDGE' },
        L = { x: 0, z: rimZ(0) - 40, r: 250, name: 'LAUNCH' },
        G = { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' };
      const t = (short, name, sub, ref, tps) => ({ short, name, sub, ref, base: 1830, tps: [R, ...tps, L], goal: G });
      const p = (x, z, r, name) => ({ x, z, r, name });
      return {
        xc: t('Valley loop', 'Henson\u2019s sport class: valley loop', 'valley south, LZ fields east, launch, 11 km', 900, [
          p(-1200, -3000, 250, 'VALLEY SOUTH'),
          p(1200, -2800, 250, 'LZ FIELDS EAST')
        ]),
        xs2: t('Across the gap', 'Henson\u2019s sport class: across the gap', 'north spur, valley north, launch, 12 km', 950, [
          p(3000, -1660, 250, 'NORTH SPUR'),
          p(1800, -3000, 250, 'VALLEY NORTH')
        ]),
        xs3: t('South brow', 'Henson\u2019s sport class: south brow', 'south brow, valley south-west, launch, 11 km', 900, [
          p(-2400, 450, 250, 'SOUTH BROW'),
          p(-2600, -2400, 250, 'VALLEY SW')
        ]),
        xs4: t('Valley triangle', 'Henson\u2019s sport class: valley triangle', 'triangle north, triangle south, launch, 12 km', 950, [
          p(1600, -2900, 250, 'TRIANGLE NORTH'),
          p(-1500, -2900, 250, 'TRIANGLE SOUTH')
        ]),
        xs5: t('Over the back', 'Henson\u2019s sport class: over the back', 'plateau, plateau east, launch, 11 km', 900, [
          p(800, 2600, 300, 'PLATEAU'),
          p(2600, 1800, 300, 'PLATEAU EAST')
        ]),
        xco: t('Dunlap', 'Henson\u2019s open class: Dunlap and the far side', 'Dunlap, west ridge, launch, 19 km', 1550, [
          p(-2520, -5307, 300, 'DUNLAP'),
          p(-1000, -7700, 300, 'WEST RIDGE')
        ]),
        xcp: t('Up the Sequatchie', 'Henson\u2019s open class: up the Sequatchie', 'north spur, valley north-east, launch, 24 km', 1900, [
          p(4500, -1900, 300, 'NORTH SPUR'),
          p(8000, -6500, 300, 'VALLEY NE')
        ]),
        xcs: t('Plateau tour', 'Henson\u2019s open class: plateau tour', 'plateau north-east, plateau south-west, launch, 21 km', 1700, [
          p(4000, 2000, 300, 'PLATEAU NE'),
          p(-4000, 2600, 300, 'PLATEAU SW')
        ]),
        xcr: t('Escarpment', 'Henson\u2019s open class: escarpment north and south', 'north brow, south brow, launch, 26 km', 2100, [
          p(6000, -1720, 300, 'NORTH BROW'),
          p(-5000, 1410, 300, 'SOUTH BROW')
        ]),
        xct: t('Big triangle', 'Henson\u2019s open class: big triangle', 'valley north-east, west ridge, south brow, launch, 31 km', 2500, [
          p(5000, -4500, 300, 'TRIANGLE NE'),
          p(-2500, -7500, 300, 'TRIANGLE WEST'),
          p(-4000, 1070, 300, 'TRIANGLE SOUTH')
        ]),
        // The XC day across the valley ("tasks going into the north ranges across the valley and back"): out over the
        // Sequatchie to the far wall (the Cumberland Plateau's rim, ~600 m, its brow traced at the 480 m contour of the scan), up it to the
        // north-east, and back. The far wall faces south-east, so in the usual north-west wind it is in the lee: thermals only over there.
        xs6: t('Across the valley', 'Henson\u2019s sport class: across the valley', 'far rim south, launch, 18 km', 1500, [
          p(-4000, -7100, 400, 'FAR RIM SOUTH')
        ]),
        xcn: t('North ranges', 'Henson\u2019s open class: north ranges', 'far rim, north range, north brow, launch, 37 km', 3000, [
          p(2000, -9850, 400, 'FAR RIM'),
          p(9000, -11850, 400, 'NORTH RANGE'),
          p(6000, -1720, 300, 'NORTH BROW')
        ]),
        // SOS-165: a seventh task for each class, so a seven-day competition here flies seven different tasks.
        // Sport: out to the town of Dunlap on the valley floor and straight back. Open: down the escarpment to the south brow, across the
        // Sequatchie to the far rim, and home. To change a course, move or add turnpoints with p(x, z, radius, name); x runs north-east along
        // the ridge, -z is out over the valley (see the coordinates note above xcTasks).
        xs7: t('Dunlap and back', 'Henson\u2019s sport class: Dunlap and back', 'Dunlap, launch, 14 km', 1100, [
          p(-2520, -5307, 300, 'DUNLAP')
        ]),
        xc7: t(
          'South brow and far rim',
          'Henson\u2019s open class: south brow and far rim',
          'south brow, far rim south, launch, 24 km',
          1900,
          [p(-5000, 1410, 300, 'SOUTH BROW'), p(-4000, -7100, 400, 'FAR RIM SOUTH')]
        )
      };
    })(),
    noGrass: (x, z) => onStrip(x, z) > 0.5 || (Math.abs(x) < RAMP.wF + 12 && z > RAMP.zE - 8 && z < RAMP.zB + 50),
    liftCap: (P, L) => AIR.liftCap(L, P.y - height(P.x, P.z), rimZ(P.x) - P.z),
    /* Landing (final prompt, upright, flare, touchdown): down in the valley, never on the ridge, and (landing
       out) any open, flat field in front of the ridge, wherever the flight ends up: no trees or woods, gentle slope. Not on the mountain behind launch. */
    landable: (x, z) => height(x, z) < LZY + 70 || openField(x, z),
    openField,
    height,
    surface,
    standTop,
    color,
    land,
    treeDensity,
    treeScaleAt,
    gates,
    build,
    canopy: canopyCover,
    canopyH: 10.5,
    canopyHAt,
    turbAt(P) {
      // the LZ rotor, the rotor back over the top of the brow, and the venturi in the gap
      if (!SW.wind || !SW.wind.at) return 0;
      const lz = AIR.lzRotor(lzM(P.x, P.z), P.y, LZY);
      if (lz !== null) return lz;
      const W = SW.wind.at(RIM, turbW),
        wf = clamp(W.z / 6, 0, 1.4);
      if (P.x > GAP.x0 - 150 && P.x < GAP.x1 + 150 && P.z > -700 && P.z < 900 && P.y < RIM + 250)
        return 3 * wf * smooth(RIM + 250, RIM - 100, P.y);
      return RLk ? RLk.turb(P) : 0; // the lee rotor behind every ridge and the wind shadow over the top behind the brow (ridge-lift.js)
    }
  };
})();
