/* World: Lookout (Lookout Mountain Flight Park, Rising Fawn GA). Built from published site numbers:
   launch 2,020 ft MSL / 1,340 ft AGL, NW-facing radial ramp, ridge runs SW-NE, LZ 2,000 ft long, ~1 mile out at ~680 ft.
   Uses: util/util.js, world/worlds/lookout-data.js, world/worlds/lookout-hidem.js, world/worlds/lookout-hidem2.js,
     world/worlds/region-data.js, world/worlds/milk-map.js, world/worlds/lookout-lz.js, world/worlds/open-data/lookout-detail.js,
     world/worlds/open-data/cloudland-detail.js, world/worlds/open-data/covenant-detail.js, world/worlds/open-data/pointpark-detail.js,
     world/worlds/open-data/backl-detail.js, world/worlds/open-data/backs-detail.js, world/worlds/open-data/backm-detail.js,
     world/worlds/open-data/backn-detail.js, world/engine-world.js, sim/wind.js, render/cloud-shade.js, world/ridge-lift.js,
     world/worlds/joined.js, dev/dev-tools.js, THREE (three.js r128, loaded from index.html).
   Used by: modes/rivals.js, world/worlds/milk-run.js, sim/launch.js.
*/
(function () {
  'use strict';
  const U = SW.util,
    { lerp, smooth, fbm, vnoise, clamp } = U;
  const CBASE = SW.CLOUD.base,
    CLOUD_Y = CBASE + SW.CLOUD.up; // cloud base 6,000 ft (cumulus were at 1,520-1,680 m): every column reaches it, the engine fades the lift out under it
  const RIM = 616,
    PADY = 616,
    LZY = 207,
    LZC = { x: 0, z: -1538 }; // LZ centre 0.9 mile (1,448 m) out from the launch brow
  // The brow line (2026-12-08, from USGS/SRTM elevation tiles of the real ridge): metres the brow sits out in front of (+) or back behind (-) the
  // launch brow, along the ridge (x, + = north-east). Straight to the south-west for 2.3 km then a deep cove; it swings steadily back to the north-east.
  const BROW = U.monotone([
    [-4000, -400],
    [-3000, -400],
    [-2800, -450],
    [-2600, -250],
    [-2400, 0],
    [-2250, 30],
    [-2000, 70],
    [-1750, 70],
    [-1500, 40],
    [-1250, 20],
    [-1000, 30],
    [-750, 30],
    [-500, 10],
    [-250, 20],
    [0, 0],
    [250, -20],
    [500, -30],
    [750, -60],
    [1000, -120],
    [1250, -110],
    [1500, -160],
    [1750, -200],
    [2000, -240],
    [2250, -300],
    [2500, -330],
    [2750, -450],
    [3000, -520],
    [4000, -600]
  ]);
  /* The real country around the flying site, from lookout-data.js (USGS/SRTM elevation, ESA WorldCover land cover), in the
     "real" frame: a = metres along the ridge (compass 30 deg) from the launch brow, c = metres across it (compass 120 deg, + into the mountain).
     Within ~2 km of launch the hand-built terrain stays exactly as it was; beyond it the mountain, its brow, Cloudland Canyon, the point at
     Point Park, the valley's fields and towns and Sand Mountain come from the real data. Along the ridge the real distances are stretched or
     squeezed so the landmarks sit where the owner placed them (Cloudland Canyon 3 mi south-west, Covenant College 6 mi and Point Park 9 mi north-east). */
  const LD = SW.lookoutData,
    unb64 = t => {
      const b = atob(t),
        o = new Uint8Array(b.length);
      for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
      return o;
    };
  const DEM = LD.dem,
    demB = unb64(DEM.b64),
    LCD = LD.lc,
    lcB = unb64(LCD.b64),
    BRD = LD.brow;
  // 30 m detail boxes: the open class route south (lookout-hidem.js) and the Point Park route north-east (lookout-hidem2.js).
  const HDS = [SW.lookoutHiDem, SW.lookoutHiDem2].filter(Boolean).map(d => ({ d, B: unb64(d.b64) }));
  function realH(a, c) {
    // real ground height (m)
    let h = null;
    for (const { d, B } of HDS) {
      const fx = (a - d.a0) / d.step,
        fz = (c - d.c0) / d.step;
      if (fx < 0 || fz < 0 || fx >= d.na - 1 || fz >= d.nc - 1) continue;
      const ix = fx | 0,
        iz = fz | 0,
        tx = fx - ix,
        tz = fz - iz,
        w = d.na,
        i = iz * w + ix;
      const hd = 170 + 2 * lerp(lerp(B[i], B[i + 1], tx), lerp(B[i + w], B[i + w + 1], tx), tz);
      const e = Math.min(fx, fz, d.na - 1 - fx, d.nc - 1 - fz); // blend into the 100 m grid (or the other box) over the last ~10 cells of a box
      if (h === null) h = realH100(a, c);
      h = lerp(h, hd, Math.min(1, e / 10));
    }
    return h === null ? realH100(a, c) : h;
  }
  // The region out to Henson's Gap (region-data.js, 150 m, same real frame): beyond Lookout's own 100 m grid, and blended in over its last 800 m.
  const RG = SW.regionData,
    rgB = RG ? unb64(RG.dem) : null,
    rgL = RG ? unb64(RG.lc) : null;
  const MM = SW.milkMap; // the milk run's real 40 m corridor (milk-map.js): first, when it is on
  function regionH(a, c) {
    if (MM && MM.on) {
      const v = MM.h(a, c);
      if (v === v) return v;
    }
    const fx = clamp((a - RG.a0) / RG.step, 0, RG.na - 1.001),
      fz = clamp((c - RG.c0) / RG.step, 0, RG.nc - 1.001),
      ix = fx | 0,
      iz = fz | 0,
      tx = fx - ix,
      tz = fz - iz,
      w = RG.na,
      i = iz * w + ix;
    return 130 + 3 * lerp(lerp(rgB[i], rgB[i + 1], tx), lerp(rgB[i + w], rgB[i + w + 1], tx), tz);
  }
  const rgLcAt = (ia, ic) => {
    if (ia < 0 || ic < 0 || ia >= RG.na || ic >= RG.nc) return 0;
    const k = ic * RG.na + ia;
    return (rgL[k >> 2] >> ((k & 3) * 2)) & 3;
  };
  const inDem = (a, c, m) =>
    a > DEM.a0 + m && c > DEM.c0 + m && a < DEM.a0 + (DEM.na - 1) * DEM.step - m && c < DEM.c0 + (DEM.nc - 1) * DEM.step - m;
  function realH100(a, c) {
    if (MM && MM.on) {
      const v = MM.h(a, c);
      if (v === v) return v;
    }
    if (!RG) return demH(a, c);
    const e = Math.min(a - DEM.a0, c - DEM.c0, DEM.a0 + (DEM.na - 1) * DEM.step - a, DEM.c0 + (DEM.nc - 1) * DEM.step - c);
    return e >= 800 ? demH(a, c) : e <= 0 ? regionH(a, c) : lerp(regionH(a, c), demH(a, c), e / 800);
  }
  function demH(a, c) {
    const fx = clamp((a - DEM.a0) / DEM.step, 0, DEM.na - 1.001),
      fz = clamp((c - DEM.c0) / DEM.step, 0, DEM.nc - 1.001),
      ix = fx | 0,
      iz = fz | 0,
      tx = fx - ix,
      tz = fz - iz,
      w = DEM.na,
      i = iz * w + ix;
    return 130 + 3 * lerp(lerp(demB[i], demB[i + 1], tx), lerp(demB[i + w], demB[i + w + 1], tx), tz);
  }
  const lcAt = (ia, ic) => {
    if (ia < 0 || ic < 0 || ia >= LCD.na || ic >= LCD.nc) return 0;
    const k = ic * LCD.na + ia;
    return (lcB[k >> 2] >> ((k & 3) * 2)) & 3;
  };
  function realCover(a, c, out) {
    // [forest, open (fields), built, water] weights, blended between 50 m cells
    out[0] = out[1] = out[2] = out[3] = 0;
    if (
      MM &&
      MM.on &&
      !(a > LCD.a0 + 60 && c > LCD.c0 + 60 && a < LCD.a0 + (LCD.na - 2) * LCD.step && c < LCD.c0 + (LCD.nc - 2) * LCD.step)
    ) {
      // the milk run corridor (40 m)
      const fx = (a - MM.a0) / MM.step,
        fz = (c - MM.c0) / MM.step,
        ix = Math.floor(fx),
        iz = Math.floor(fz),
        tx = fx - ix,
        tz = fz - iz;
      const k00 = MM.cover(ix, iz),
        k10 = MM.cover(ix + 1, iz),
        k01 = MM.cover(ix, iz + 1),
        k11 = MM.cover(ix + 1, iz + 1);
      if (k00 >= 0 && k10 >= 0 && k01 >= 0 && k11 >= 0) {
        out[k00] += (1 - tx) * (1 - tz);
        out[k10] += tx * (1 - tz);
        out[k01] += (1 - tx) * tz;
        out[k11] += tx * tz;
        return out;
      }
    }
    if (RG && !(a > LCD.a0 + 60 && c > LCD.c0 + 60 && a < LCD.a0 + (LCD.na - 2) * LCD.step && c < LCD.c0 + (LCD.nc - 2) * LCD.step)) {
      // the region (150 m cells)
      const fx = (a - RG.a0) / RG.step,
        fz = (c - RG.c0) / RG.step,
        ix = Math.floor(fx),
        iz = Math.floor(fz),
        tx = fx - ix,
        tz = fz - iz;
      out[rgLcAt(ix, iz)] += (1 - tx) * (1 - tz);
      out[rgLcAt(ix + 1, iz)] += tx * (1 - tz);
      out[rgLcAt(ix, iz + 1)] += (1 - tx) * tz;
      out[rgLcAt(ix + 1, iz + 1)] += tx * tz;
      return out;
    }
    const fx = (a - LCD.a0) / LCD.step,
      fz = (c - LCD.c0) / LCD.step,
      ix = Math.floor(fx),
      iz = Math.floor(fz),
      tx = fx - ix,
      tz = fz - iz;
    out[lcAt(ix, iz)] += (1 - tx) * (1 - tz);
    out[lcAt(ix + 1, iz)] += tx * (1 - tz);
    out[lcAt(ix, iz + 1)] += (1 - tx) * tz;
    out[lcAt(ix + 1, iz + 1)] += tx * tz;
    return out;
  }
  const brS = (arr, a) => {
    const f = clamp((a - BRD.a0) / BRD.step, 0, arr.length - 1.001),
      i = f | 0;
    return lerp(arr[i], arr[i + 1], f - i);
  };
  // REAL SCALE ("rebuild lookout to be closer to real life"): the game frame is now the real frame, no stretch along the ridge
  // and no squeeze across the valley. Game x = real a; game z = real c less ~90 m (the launch brow sits at z = RZ0). WARP_OLD was the old
  // stretch [game x, real a]; aOld() turns the old hand-placed x values (thermal areas, turnpoints) into real ones, so every course and lift
  // source stays over the same real ground it was placed on.
  const WARP_OLD = [
    [-16000, -17700],
    [-12000, -13270],
    [-4828, -5300],
    [-2000, -2000],
    [0, 0],
    [2000, 2000],
    [9656, 6543],
    [14484, 15613],
    [17500, 21300]
  ];
  const aOld = U.monotone(WARP_OLD),
    OX = x => Math.round(aOld(x));
  const aOf = x => x,
    xOfA = a => a;
  const wReal = x => smooth(1800, 2800, Math.abs(x)); // 0 = hand-built, 1 = real
  const browC = a => brS(BRD.L, a),
    sandC = a => brS(BRD.S, a);
  // + a little rock-scale wiggle away from launch
  const rimRaw = x => -89.9 - lerp(BROW(x), -browC(aOf(x)), wReal(x)) + 8 * Math.sin(x / 90) * Math.min(1, Math.abs(x) / 200);
  // Crest height along the ridge relative to launch (real: ~600-616 m to the south-west, sagging to ~570 m north-east of launch).
  const CREST0 = U.monotone([
    [-4000, 0],
    [300, 0],
    [500, -7],
    [750, -23],
    [1000, -30],
    [1250, -25],
    [1500, -31],
    [2000, -39],
    [2500, -50],
    [3000, -38],
    [4000, -38]
  ]);
  const CREST = x => lerp(CREST0(x), Math.max(brS(BRD.crest, aOf(x)), 300) + 14 - 616, wReal(x));
  const crestY = x => 616 + CREST(x);
  const RZ0 = rimRaw(0),
    rimZ = x => lerp(rimRaw(x), RZ0, smooth(80, 40, Math.abs(x))); // the brow runs straight and square to the ramp for 40 m either side of launch
  // Scenic Hwy along the west brow. ("the road should be right behind the launch ... about 10 feet [of grass] and then the
  // road"): along the launch stretch it runs 27.5 m back from the brow (its edge 6 m behind the ramp top), easing back out to 110 m beyond.
  // roadZ0 is the old line: the seeded house draws still use it so every later draw stays the same.
  const roadZ0 = x => rimZ(x) + 110;
  const roadZ = x => rimZ(x) + lerp(110, 27.5, smooth(-900, -560, x) * smooth(760, 420, x));
  // Two small foothills on the ridge slope between launch and LZ. North: 46% of the way, 400 ft north of the flight line, +150 ft. South:
  // 60% of the way, 400 ft south, +75 ft. (The foot of the slope is a flat quarter mile.)
  const HILLS = [
    [0.46, 1, 60, 150],
    [0.6, -1, 17, 100]
  ].map(([f, sg, H, sd]) => {
    const x0 = sg * 122 * Math.SQRT1_2,
      r0 = rimZ(x0) - (RZ0 + f * (LZC.z - RZ0) - sg * 122 * Math.SQRT1_2),
      x = x0 + 400;
    return { x, z: rimZ(x) - r0, H, s: sd };
  }); // shifted a quarter mile north along the ridge, same distance below the brow
  // (more of a slope, like the real ramp) 18 m at 36% (~20 deg); was 32 m at 22% // 32 m long, 22% grade, end of ramp at the brow
  const RAMP = { zE: RZ0, zB: RZ0 + 18, wB: 7, wF: 17, slope: 0.36 };
  // The lip is rounded ("should curve off the end of the mountain"): over the last 5 m the deck bends down, from 20 deg
  // to about 40 deg at the red line, instead of ending in a sharp edge.
  const RAMP_ROUND = 5,
    rampY = z => {
      const d = Math.max(0, RAMP_ROUND - (Math.min(z, RAMP.zB) - RAMP.zE));
      return PADY + RAMP.slope * (Math.min(z, RAMP.zB) - RAMP.zE) - 0.05 * d * d + 0.05 * RAMP_ROUND * RAMP_ROUND;
    };
  // Past the red line the ramp does not just end over the cliff ("it should become a steep slope there that goes down the
  // cliffside"): a concrete apron carries on down the face, steepening from ~40 to ~52 deg over 7 m, so the ground falls away under the
  // pilot as the wing lifts them off instead of the run stopping at an edge.
  // ("a steeper drop" after the red line): it now bends over much faster, ~40 deg at the line, ~55 by 2 m, ~70 deg by 7 m
  // (13 m down; was 0.03, ~52 deg and 7.5 m down). APRON_C is the bend; the rock face under it solves the same curve (Dm cut, below).
  const APRON = 7,
    APRON_C = 0.14,
    apronY = z => {
      const u = clamp(RAMP.zE - z, 0, APRON);
      return rampY(RAMP.zE) - 0.86 * u - APRON_C * u * u;
    };
  const rampW = (x, z) => {
    const hw = lerp(RAMP.wF, RAMP.wB, clamp((z - RAMP.zE) / (RAMP.zB - RAMP.zE), 0, 1));
    return smooth(hw + 4, hw, Math.abs(x)) * smooth(RAMP.zE - 3, RAMP.zE, z) * smooth(RAMP.zB + 4, RAMP.zB, z);
  };
  const prof = U.monotone([
    [-4200, 215],
    [-3600, 330],
    [-3400, 547],
    [-3000, 540],
    [-2000, 556],
    [-1500, 570],
    [-1000, 546],
    [-800, 550],
    [-400, 578],
    [-200, 598],
    [-60, 614],
    [-12, 616],
    [-11, 604],
    [0, 600],
    [30, 578],
    [80, 545],
    [110, 527],
    [400, 436],
    [800, 300],
    [1200, 207],
    [1600, 207]
    // (2026-12-08: from real elevation data: the top slopes gently down behind the brow; below the 12 m face the upper slope is steeper) //
    // sheer 12 m rock face (a rock mesh with box colliders, see build()); the terrain grid is lowered from 12 m behind the lip and the foot
    // blends into the ~18 deg ridge slope down to the LZ
  ]);
  const forestMask = (x, z) => smooth(-0.25, 0.15, fbm(x * 0.004 + 7, z * 0.004, 3));
  // LZ frame: long axis (u) nearly across the line of flight, tilted 15 deg toward north; v points toward the mountain.
  const TH = (15 * Math.PI) / 180,
    LX = Math.cos(TH),
    LZv = -Math.sin(TH),
    PX = Math.sin(TH),
    PZ = Math.cos(TH);
  const lzUV = (x, z) => {
    const dx = x - LZC.x,
      dz = z - LZC.z;
    return [dx * LX + dz * LZv, dx * PX + dz * PZ];
  };
  const lzXZ = (u, v) => ({ x: LZC.x + u * LX + v * PX, z: LZC.z + u * LZv + v * PZ });
  //  a second little hill, half the size of the north one (HILLS[0]): level with the field's south end, ~200 ft up the ridge slope past the creek
  const HILL_S = (() => {
    const q = lzXZ(-310, 285);
    return { x: q.x, z: q.z, H: 30, s: 75 };
  })();
  const halfW0 = u => lerp(76, 61, clamp((u + 305) / 610, 0, 1)); // (the old field's half width: still shapes the slope's foot, footR)
  const LZL = SW.lookoutLZ,
    halfW = LZL.halfW; // (the field, its buildings and woods laid out from the owner's satellite photo: lookout-lz.js)
  const lzM = (x, z) => {
    const [u, v] = lzUV(x, z);
    return Math.pow(Math.pow(Math.abs(u) / 305, 6) + Math.pow(Math.abs(v) / halfW(u), 6), 1 / 6);
  };
  // The slope meets the valley floor 400 m (a quarter mile) short of the LZ's mountain edge, then it is flat to the LZ. Below the cliff the
  // slope is defined in t = 0 (foot of the face) .. 1 (valley floor).
  const FLAT = 200,
    ROW0 = 10,
    ROW1 = 42; // flat approach length; the dense tree row (the creek) sits ROW0..ROW1 m out from the LZ edge
  const profG = U.monotone([
    [-4200, 215],
    [-3600, 330],
    [-3400, 547],
    [-3000, 540],
    [-2000, 556],
    [-1500, 570],
    [-1000, 546],
    [-800, 550],
    [-400, 578],
    [-200, 598],
    [-60, 612],
    [-20, 614],
    [0, 608],
    [30, 586],
    [80, 550],
    [110, 527],
    [400, 436],
    [800, 300],
    [1200, 207],
    [1600, 207]
  ]); // the brow where there is no cliff: a steep wooded slope instead of the rock face
  const prof2 = U.monotone([
    [0, 527],
    [0.078, 491],
    [0.165, 463],
    [0.252, 436],
    [0.426, 368],
    [0.6, 300],
    [0.774, 250],
    [0.86, 225],
    [0.948, 209],
    [1, 207.6],
    [1.1, 207],
    [4, 207]
  ]); // real profile, launch to LZ
  const footR = (x, z) => {
    const u = clamp(lzUV(x, z)[0], -420, 420),
      p = lzXZ(u, halfW0(u) + FLAT);
    return rimZ(p.x) - p.z;
  };
  const inRow = (uu, vv) => {
    const hw = halfW(uu);
    return vv > hw + ROW0 && vv < hw + ROW1 && Math.abs(uu) < 400;
  };
  const rowEnv = (x, z) => {
    const [uu, vv] = lzUV(x, z),
      w = LZL.zoneK(uu, vv);
    return w <= 0 ? rowEnv0(x, z) : w >= 1 ? LZL.creekEnv(uu, vv) : lerp(rowEnv0(x, z), LZL.creekEnv(uu, vv), w);
  }; // (the LZ area: the real creek's line)
  const rowEnv0 = (x, z) => {
    // the creek line: a ragged, uneven band of tall trees that fades into the rest of the forest along its ends and edges
    const [uu, vv] = lzUV(x, z),
      hw = halfW(uu),
      wv = 13 + 9 * vnoise(uu * 0.012 + 3, 5),
      c = hw + 26 + 5 * vnoise(uu * 0.02, 9);
    return (
      smooth(wv + 16, wv - 4, Math.abs(vv - c)) *
      smooth(520, 280, Math.abs(uu)) *
      (0.55 + 0.45 * (vnoise(uu * 0.035 + 1, vv * 0.06) * 0.5 + 0.5))
    );
  };
  // Burkhalter Gap Rd: climbs through a notch in the brow from the foothills to Scenic Hwy.
  const GAPX = 1250;
  let RLk = null;
  const shQ = { x: 0, z: 0 }; // this build's terrain ridge lift (src/world/ridge-lift.js): turbAt asks it for the lee rotor and the plateau wind shadow
  // Burkhalter Gap: a natural notch in the brow, far up-ridge (north-east) of launch
  const BG_TOP = [
    [1285, -120],
    [1252, -30],
    [1222, 60],
    [1284, 140],
    [1220, 200],
    [1270, 250],
    [1200, 262],
    [1100, 250],
    [900, 235],
    [650, 232],
    [400, 232],
    [150, 232],
    [0, 232],
    [-200, 250]
  ];
  const BG_LEN0 = U.makePath(
    BG_TOP.concat([
      [-400, 320],
      [-560, 450],
      [-640, 650],
      [-670, 880],
      [-660, 1100],
      [-650, 1260]
    ]).map(([x, r]) => [x, rimZ(x) - r]),
    5
  ).length; // (the old road, which came down just south of the LZ: the house draws along it keep their count)
  // the road now runs on along the ridge about 4x as far before it comes down, into the valley well south of the LZ's
  // fields, almost as far as Trenton, where Creek Rd meets it (lookout-lz.js CREEK_S ends at its last point).
  const BG_J = lzXZ(...SW.lookoutLZ.CREEK_S[SW.lookoutLZ.CREEK_S.length - 1]);
  const BG_SPEC = BG_TOP.concat([
    [-500, 262],
    [-900, 268],
    [-1300, 272],
    [-1700, 275],
    [-2100, 280],
    [-2500, 285],
    [-2900, 300],
    [-3200, 340],
    [-3420, 430],
    [-3580, 560],
    [-3700, 720],
    [-3780, 880],
    [BG_J.x, rimZ(BG_J.x) - BG_J.z]
  ]); // [x, distance in front of the brow]; the road crosses the line of flight about 15% of the way from launch to the LZ
  const BG_PTS = BG_SPEC.map(([x, r]) => [x, rimZ(x) - r]);
  const BG = U.makePath(BG_PTS, 5);
  const gpc = U.monotone([
    [-250, 616],
    [-100, 592],
    [0, 556],
    [100, 515],
    [250, 470],
    [420, 430],
    [650, 372],
    [900, 318],
    [1200, 255],
    [1600, 209]
  ]); // notch floor: only ever cuts, never fills
  const BGS = [],
    BGH = new Map();
  for (let q = 0; q <= BG.length; q += 6) {
    const p = BG.atS(q),
      o = { x: p.x, z: p.z, s: q },
      k = Math.floor(p.x / 40) + ',' + Math.floor(p.z / 40);
    BGS.push(o);
    if (!BGH.has(k)) BGH.set(k, []);
    BGH.get(k).push(o);
  }
  const BGW = new Map(); // coarse 420 m cells: lets the bench under the road find the road from up to 420 m away (see benchDist)
  for (const o of BGS) {
    const k = Math.floor(o.x / 420) + ',' + Math.floor(o.z / 420);
    if (!BGW.has(k)) BGW.set(k, []);
    BGW.get(k).push(o);
  }
  /* Cabins and tiny homes along Burkhalter Gap Rd (from the owner's satellite photo of the slope below launch): groups of rental
     cabins, tiny homes and treehouses beside the road, each a semi-reliable house thermal (strongest at the southern cabins). The photo is at
     the same 0.62 m a pixel as the LZ photo; each group sits as far along the game's road from where it passes launch as it does on the photo
     (the real road runs on along the slope; the game's bends down to the valley), on the same side (uphill / downhill), as far from the road. */
  let CABINS = null;
  function cabins() {
    if (CABINS) return CABINS;
    const ux = 0.738,
      uy = -0.674,
      PX0 = 300,
      PY0 = 1200,
      tL = 1669,
      K = 0.62; // the photo's road line (SW -> NE) and where launch is across it
    const s0 = (() => {
      let best = 1e9,
        bs = 0;
      for (let q = 0; q <= BG.length; q += 2) {
        const p = BG.atS(q);
        if (Math.abs(p.x) < best) {
          best = Math.abs(p.x);
          bs = q;
        }
      }
      return bs;
    })();
    const G = [
      // [name, thermal strength, [photo x, y, kind]...]; kind c cabin, t tiny home, h treehouse
      [
        'Treetop Escapes',
        0.6,
        [
          [1120, 75, 'h'],
          [1145, 95, 'c'],
          [1205, 105, 'c'],
          [1225, 70, 'h'],
          [1265, 45, 'c'],
          [1195, 32, 'c']
        ]
      ],
      [
        'Red White and Blue Views',
        0.5,
        [
          [1305, 305, 'c'],
          [1255, 245, 'c'],
          [1045, 415, 'c'],
          [995, 515, 'c']
        ]
      ],
      [
        'tiny homes',
        0.8,
        [
          [1160, 548, 't'],
          [1176, 539, 't'],
          [1192, 530, 't'],
          [1208, 523, 't'],
          [1224, 516, 't'],
          [1215, 535, 'c']
        ]
      ],
      [
        'slope cabins',
        0.5,
        [
          [1445, 540, 'c'],
          [1510, 420, 'c'],
          [1470, 470, 'c']
        ]
      ],
      [
        'Scenic View Log Cabins',
        1.15,
        [
          [800, 900, 'c'],
          [830, 860, 'c'],
          [780, 1015, 'c'],
          [700, 985, 'c'],
          [685, 1045, 'c'],
          [755, 1060, 'c'],
          [745, 1125, 'c'],
          [680, 1130, 'c'],
          [780, 1110, 'c'],
          [720, 1150, 't'],
          [650, 1180, 't']
        ]
      ],
      [
        'Canopy Treesort',
        0.95,
        [
          [560, 935, 'h'],
          [530, 960, 'h'],
          [595, 958, 'h'],
          [545, 990, 'c']
        ]
      ]
    ];
    CABINS = { list: [], groups: [] };
    for (const [name, S, pts] of G) {
      let gx = 0,
        gz = 0;
      for (const [px, py, kind] of pts) {
        const dx = px - PX0,
          dy = py - PY0,
          t = dx * ux + dy * uy,
          side = dy * ux - dx * uy; // side > 0: the launch (uphill) side
        const s = clamp(s0 + (tL - t) * K, 20, BG.length - 20),
          p = BG.atS(s),
          q = BG.atS(Math.min(BG.length, s + 3)),
          tx = q.x - p.x,
          tz = q.z - p.z,
          l = Math.hypot(tx, tz) || 1;
        let nx = -tz / l,
          nz = tx / l;
        if (rimZ(p.x + nx) - (p.z + nz) > rimZ(p.x) - p.z) {
          nx = -nx;
          nz = -nz;
        } // (nx, nz) points uphill, toward the brow
        const off = Math.max(14, Math.abs(side) * K) * Math.sign(side || 1),
          x = p.x + nx * off,
          z = p.z + nz * off;
        CABINS.list.push({ x, z, kind, rot: Math.atan2(tx, tz) + (((px * 13 + py * 7) % 50) - 25) * 0.01 });
        gx += x;
        gz += z;
      }
      CABINS.groups.push({ name, S, x: gx / pts.length, z: gz / pts.length, n: pts.length });
    }
    return CABINS;
  }
  const nearCabin = (x, z, d) => {
    const C = cabins();
    for (const c of C.list) if (Math.abs(c.x - x) < d && Math.abs(c.z - z) < d && Math.hypot(c.x - x, c.z - z) < d) return true;
    return false;
  };
  function benchDist(x, z) {
    // [distance to the road, nearest road point], exact out to 420 m
    let d = 1e9,
      bo = null;
    const i = Math.floor(x / 420),
      j = Math.floor(z / 420);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const c = BGW.get(i + a + ',' + (j + b));
        if (c)
          for (const o of c) {
            const e = (o.x - x) ** 2 + (o.z - z) ** 2;
            if (e < d) {
              d = e;
              bo = o;
            }
          }
      }
    return [Math.sqrt(d), bo];
  }
  function roadDist(x, z) {
    // [distance to Burkhalter Gap Rd, arc length of nearest point]
    let d = 1e9,
      sn = 0,
      bo = null;
    const i = Math.floor(x / 40),
      j = Math.floor(z / 40);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const c = BGH.get(i + a + ',' + (j + b));
        if (c)
          for (const o of c) {
            const e = Math.hypot(o.x - x, o.z - z);
            if (e < d) {
              d = e;
              sn = o.s;
              bo = o;
            }
          }
      }
    return [d, sn, bo];
  }
  // Foothill "dragon tail" past the LZ: runs along the LZ's long axis. Summits (above valley floor): ~200 ft at the south tail end,
  // ~700 ft directly ahead of launch (bulldozed red-clay top like a construction site), growing to ~1,050 ft at the north end.
  const rowDv = (u, v) => v - (-520 + 70 * Math.sin(u / 260));
  const KNOBS = [
    [-650, 26, 300, 130],
    [-400, 26, 300, 140],
    [-120, 60, 300, 165],
    [136, 116, 330, 205],
    [480, 185, 380, 225],
    [820, 212, 420, 250],
    [1250, 260, 450, 285]
  ] // [u, height m, sigma along, sigma across]
    .map(([u, h, a, c]) => [u, h * 0.4, a * 0.85, c * 0.8]); //  40% as tall as they were, a little tighter
  const CON = 3; // KNOBS[3] is the red construction hill, the strongest thermal source
  const peaky = q => 0.75 * Math.exp(-q) + 0.25 * Math.exp(-4 * q); // a rounded hill with a slightly more defined top
  const knobG = (k, u, dv) => peaky(((u - KNOBS[k][0]) / KNOBS[k][2]) ** 2 + (dv / KNOBS[k][3]) ** 2);
  const RED_R = 68,
    // the red clay: a round patch on the peak's top (round, ~75 m across, wooded all round)
    redG = (u, v) => Math.exp(-(((u - KNOBS[CON][0]) ** 2 + rowDv(u, v) ** 2) / (RED_R * RED_R)));
  function tail(x, z) {
    const [u, v] = lzUV(x, z),
      dv = rowDv(u, v);
    if (u < -1000 || u > 1900 || Math.abs(dv) > 900) return 0;
    let t = 0;
    for (let k = 0; k < KNOBS.length; k++) {
      const g = knobG(k, u, dv);
      t += KNOBS[k][1] * (k === CON ? Math.min(g, 0.88) / 0.88 : g);
    } // flat graded top on the construction hill
    {
      const nd = LZL.neDist(u, v);
      if (nd < 90) t *= 1 - 0.8 * smooth(90, 16, nd) * smooth(220, 80, Math.abs(dv));
    } // New England Rd goes through a saddle cut between the two peaks, not over them
    return t * smooth(1900, 1650, u) * smooth(-1000, -800, u);
  }
  // The same small foothills carry on along the valley, about 0.3 mile out past the LZ line, to the south-west and north-east of the tail.
  const CHAIN = (() => {
    const r0 = U.makeRand(77),
      out = [];
    for (let x = -7200; x <= 12500; x += 380 + r0() * 160) {
      if (x > -1150 && x < 2000) continue;
      out.push({ x: OX(x), off: (r0() - 0.5) * 220, h: 30 + r0() * 70, sa: 150 + r0() * 90, sc: 110 + r0() * 50 });
    }
    return out;
  })();
  const chainZ = x => Math.max(rimZ(x) - (RZ0 - LZC.z) - 480, -2560); // the line of the chain: as far out from the brow as the tail is, short of Sand Mountain
  function chain(x, z) {
    if (x < OX(-7700) || x > OX(13000)) return 0;
    let t = 0;
    const zc = chainZ(x);
    for (const k of CHAIN) {
      const dx = x - k.x;
      if (Math.abs(dx) > 3 * k.sa) continue;
      const dz = z - (zc + k.off);
      if (Math.abs(dz) > 3 * k.sc) continue;
      t += k.h * peaky((dx / k.sa) ** 2 + (dz / k.sc) ** 2);
    }
    return t;
  }
  /* The rest of the mountain: Lookout Mountain runs 9 miles north-east of launch and ends at Point Park on its northern tip;
     Covenant College sits on the brow 6 miles north-east; Cloudland Canyon cuts into the west side 3 miles south-west of launch. */
  const MI = 1609.34,
    X_END = OX(9 * MI),
    X_COV = OX(6 * MI); // real: Point Park 15.6 km (9.7 mi), Covenant College 6.5 km (4.1 mi)
  // The valley between Lookout and Sand Mountain. RF: the foot of Lookout's face (m out from the brow); SF: the foot of Sand Mountain's face
  // (m in front of its brow). The game's valley is narrower than the real one (Sand Mountain sits about a third closer): the valley floor
  // in between is squeezed across, keeping its fields, towns and I-59 in the same order.
  const RF = 1300,
    SF = 1000,
    SAND_K = 1,
    SAND_OLD = 0.668; // (real scale: Sand Mountain at its real distance; SAND_OLD for converting old spots)
  function frame(x, z, out) {
    // game (x, z) -> real [a, c, region]; region 0 Lookout, 1 valley, 2 Sand Mountain
    const a = aOf(x),
      cb = browC(a),
      rz = rimZ(x),
      r = rz - z,
      sc = sandC(a),
      zs = rz - SAND_K * (cb - sc);
    out[0] = a;
    if (r < RF) {
      out[1] = cb - r;
      out[2] = 0;
      return out;
    }
    const zLF = rz - RF,
      zSF = zs + SF;
    if (z < zSF) {
      out[1] = sc + (z - zs);
      out[2] = 2;
      return out;
    }
    out[1] = lerp(cb - RF, sc + SF, (zLF - z) / (zLF - zSF));
    out[2] = 1;
    return out;
  }
  function gameZ(a, c) {
    // real (a, c) -> game z (the inverse of frame, for tracing real lines such as I-59)
    const x = xOfA(a),
      cb = browC(a),
      rz = rimZ(x),
      sc = sandC(a),
      zs = rz - SAND_K * (cb - sc);
    if (c > cb - RF) return rz - (cb - c);
    if (c < sc + SF) return zs + (c - sc);
    return lerp(rz - RF, zs + SF, (cb - RF - c) / (cb - RF - (sc + SF)));
  }
  const _fr = [0, 0, 0],
    _cv = [0, 0, 0, 0];
  const sandBrowZ = x => {
    const a = aOf(x);
    return rimZ(x) - SAND_K * (browC(a) - sandC(a));
  }; // Sand Mountain's east brow in game z
  // A spot on Sand Mountain's plateau: from z0 on out (-z) to the first ground above 440 m, then `inn` m further in. The traced brow (sandC) is
  // coarse, and at real scale low ridges and coves sit in front of the plateau in places, so turnpoints are put on the real top this way.
  function onSand(x, z0, inn) {
    for (let z = z0 + 600; z > z0 - 4000; z -= 40) if (height(x, z) > 440) return z - inn;
    return z0 - inn;
  }
  // The sport class hop: the nearest bit of Sand Mountain's plateau across the valley from launch (at real scale it is ~5.5 km out, south-west)
  let HOP0 = null;
  const hop = () =>
    HOP0 ||
    (HOP0 = (() => {
      let b = null;
      for (let x = -3500; x <= 1000; x += 250) {
        const z = onSand(x, sandBrowZ(x), 200),
          d = Math.hypot(x, z - RZ0);
        if (!b || d < b.d) b = { x, z, d };
      }
      return { x: b.x, z: b.z };
    })());
  function OLD(x, z) {
    // a spot placed in the old (stretched, squeezed) game frame -> the same real spot in today's frame: { x, z }
    const a = aOld(x),
      rz = rimZ(a),
      r = rz - z,
      cb = browC(a),
      sc = sandC(a);
    if (r < RF) return { x: a, z: rz - r };
    const zs = rz - SAND_OLD * (cb - sc),
      zLF = rz - RF,
      zSF = zs + SF;
    const c = z < zSF ? sc + (z - zs) : lerp(cb - RF, sc + SF, (zLF - z) / (zLF - zSF));
    return { x: a, z: gameZ(a, c) };
  }

  const WALL = { x: 1650, back: -24, front: 0.5 };
  // ("the top of launch should not be a sharp edge. The concrete slab should reach a little lower than the pilot's head height and then
  // be a curved mound that blends into the grass up to the road"): the deck stops at DECK_Z (13.5 m up, ~1.6 m above the farthest-back start
  // at 9 m), then the earth rolls over down to the plateau by MOUND_Z, just short of the road, with rounded flanks.
  // ("the launch ramp is still too sharp at the top. That sharp concrete end should actually round out and go down towards
  // the road"): from ROLL_Z (11 m up, past every start spot) the top keeps the ramp's slope and bends over in one smooth Hermite curve to the
  // plateau (crest ~0.2 m higher, no kink), and the concrete itself follows it over the top and down the back to DECK_Z, where it meets the
  // grass flush by MOUND_Z.
  // ("the whole mound for launch can be lowered 3 feet, just make sure it's not too low to affect launch running for calm
  // wind"): the roll now starts right at the calm-wind start spot (9 m up, `start.back` level 0) and ends 3 m sooner, so the crest is ~0.73 m
  // (2.4 ft) lower; any lower would bend the ground under that start spot.
  const ROLL_Z = RAMP.zE + 9,
    MOUND_Z = RZ0 + 20,
    DECK_Z = MOUND_Z - 0.5;
  let PLAT0 = null;
  const earthY = z => {
    if (z <= ROLL_Z) return rampY(z);
    if (PLAT0 === null) PLAT0 = crestY(0) - 0.1;
    const L = MOUND_Z - ROLL_Z,
      t = clamp((z - ROLL_Z) / L, 0, 1),
      t2 = t * t,
      t3 = t2 * t,
      y0 = rampY(ROLL_Z);
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * L * RAMP.slope + (3 * t2 - 2 * t3) * PLAT0;
  };
  const rampHW = z => lerp(RAMP.wF, RAMP.wB, clamp((z - RAMP.zE) / (RAMP.zB - RAMP.zE), 0, 1));
  const moundW = (x, z) => {
    const hw = rampHW(z),
      fl = lerp(4, 7, smooth(RZ0 + 8, RZ0 + 14, z));
    return smooth(hw + fl, hw - 0.5, Math.abs(x)) * smooth(RAMP.zE - 3, RAMP.zE, z) * smooth(MOUND_Z + 2, MOUND_Z - 0.5, z);
  };
  const deckK = (x, z) => {
    const hw = rampHW(z);
    return smooth(hw + 0.6, hw + 0.1, Math.abs(x)) * smooth(DECK_Z + 0.6, DECK_Z + 0.1, z);
  };
  // top of the cliff strip: flat plateau, with the ramp wedge and its mound on it
  const wallTop = (x, z) => lerp(crestY(x) - 0.1, earthY(z) - 0.12, moundW(x, z));
  /* Sheer cliff along the whole brow (the ridge got less and less defined away from launch). Most of the ridgeline is a rock
     face; short stretches (150-400 m, never long) have no rock, just a steep wooded slope, and those make less ridge lift. By launch the
     hand-built 12 m face keeps its look but loses about 30% of its length to wooded slope (NEAR_GAPS). Away from launch (|x| > WALL.x) the face is
     cut into the real terrain: the ground is lowered from just behind the lip (the 40 m grid cannot hold a wall), surface() supplies the cliff-top
     strip at the plateau's height, and build() draws the rock face and the strip. No face where the real ground has no drop (Cloudland's mouth). */
  const NEAR_GAPS = [
    [-1250, -1000],
    [-650, -450],
    [450, 650],
    [1550, 1800]
  ];
  const gapIn = (x, G) => {
    let k = 1;
    for (const [a, b] of G) if (x > a - 40 && x < b + 40) k = Math.min(k, 1 - smooth(a - 30, a + 10, x) * smooth(b + 30, b - 10, x));
    return k;
  };
  const nearK = x => (Math.abs(x) > 1900 ? 1 : gapIn(x, NEAR_GAPS));
  // The paraglider slope (launch site, 2026-12-18; buildLaunchSite): right of the ramp the brow is a grass slope, no rock face, no trees.
  const PG = { a: 22, b: 40 }; // x from .. to (the ramp's front edge is at 17)
  // ("it should just be that small grassy slope to the side of the ramp. It should not have an effect on the ridgeline around it"):
  // the last ~24 m of the top right of the ramp tilts down 3 m to the lip as mown grass; the rock face below it stays as it is.
  const pgK = x => 1 - smooth(PG.a - 4, PG.a + 2, x) * smooth(PG.b + 4, PG.b - 2, x); // 0 on the slope .. 1 away from it
  const faceK = x => nearK(x); // where the brow has its rock face (the paraglider slope keeps it)
  const CL = { x0: OX(-11500), x1: X_END + 300, st: 10, k: null, hc: null, top: null, gaps: null };
  function clTable() {
    const rr = U.makeRand(4141),
      gaps = [[1550, 1800]];
    for (const dir of [1, -1]) {
      let x = dir > 0 ? 1800 : 1650;
      for (;;) {
        x += 600 + 1400 * rr();
        if (x > X_END - 100) break;
        const g = 150 + 250 * rr();
        gaps.push(dir > 0 ? [x, x + g] : [-(x + g), -x]);
        x += g;
      }
    }
    const n = Math.ceil((CL.x1 - CL.x0) / CL.st) + 1,
      raw = new Float32Array(n),
      k = new Float32Array(n),
      hc = new Float32Array(n),
      top = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = CL.x0 + i * CL.st,
        rz = rimZ(x);
      const t0 = Math.max(height0(x, rz + 20), height0(x, rz + 45), height0(x, rz + 70)),
        drop = t0 - height0(x, rz - 160);
      raw[i] = gapIn(x, gaps) * smooth(50, 90, drop);
      top[i] = t0;
      hc[i] = 14 + 16 * (vnoise(x * 0.003 + 5, 1.7) * 0.5 + 0.5);
    }
    for (let i = 0; i < n; i++) {
      let a = 0,
        c = 0;
      for (let j = -3; j <= 3; j++) {
        const q = raw[i + j];
        if (q !== undefined) {
          a += q;
          c++;
        }
      }
      k[i] = a / c;
    }
    Object.assign(CL, { k, hc, top, gaps });
  }
  const clAt = (arr, x) => {
    if (!CL.k) clTable();
    const f = clamp((x - CL.x0) / CL.st, 0, CL.k.length - 1.001),
      i = f | 0;
    return lerp(CL[arr][i], CL[arr][i + 1], f - i);
  };
  // (none where a dem set gives the real brow: Cloudland)
  const cliffK = x => (Math.abs(x) <= WALL.x || x <= CL.x0 || x >= CL.x1 ? 0 : clAt('k', x) * (1 - demX(x)));
  SW.lookoutCliff = {
    get CL() {
      if (!CL.k) clTable();
      return CL;
    },
    cliffK: x => cliffK(x),
    nearK: x => nearK(x)
  };
  const cliffTop = (x, z) => clAt('top', x) + 1.2 * fbm(x * 0.02, z * 0.02, 2) - 0.3; // the plateau strip behind the lip
  // A bigger cliff ("probably 2-3 times as big as currently but it should look rockier and less uniform"). By launch the
  // ground under the face drops a further 13-31 m below the old 12 m step, so the face stands ~25-45 m, its height wandering along the
  // brow; the extra depth fades out down the talus by ~170 m out. Away from launch the cut-in face is cut CL_GROW x as deep as before.
  const CL_GROW = 2;
  const nearDrop = x => 13 + 18 * clamp(0.5 + 0.6 * vnoise(x * 0.0055 + 2.3, 4.1) + 0.35 * vnoise(x * 0.019 + 7, 1.3), 0, 1);
  const nearDropK = x => faceK(x) * smooth(1680, 1560, Math.abs(x)) * smooth(95, 135, Math.abs(x - GAPX)); // none in the wooded gaps or the Gap
  const nearDropAt = (x, r) => (r < -12.5 || r > 175 ? 0 : nearDropK(x) * nearDrop(x) * smooth(-12.5, -10.5, r) * (1 - smooth(4, 175, r)));

  function surface(x, z) {
    // solid ground the 10 m grid cannot hold: the top of the cliff wall, which stands above the lowered terrain under it
    if (x < -WALL.x || x > WALL.x) {
      // away from launch: the cliff-top strip of the cut-in face
      if (cliffK(x) < 0.5) return -1e9;
      const r = rimZ(x) - z;
      return r > -88 && r < WALL.front ? cliffTop(x, z) : -1e9;
    }
    if (Math.abs(x - GAPX) < 112 || faceK(x) < 0.5) return -1e9;
    const r = rimZ(x) - z;
    let q = r > WALL.back && r < WALL.front ? wallTop(x, z) : -1e9;
    // (the deck only, toward the top: the mound beside it is lower)
    if (z < RZ0 + RAMP.zB - RZ0 + 6 && z > RAMP.zE - 1 && (z < RZ0 + 8 ? rampW(x, z) : deckK(x, z)) > 0.5) q = Math.max(q, earthY(z) - 0.1);
    // the apron down the face // the ramp itself: the pilot stands exactly on it, never in a grid cell's idea of it
    if (z <= RAMP.zE && z > RAMP.zE - APRON && Math.abs(x) < RAMP.wF) q = Math.max(q, apronY(z) - 0.1);
    return q;
  }

  /* The top of the drawn ramp (concrete deck and apron), m, or -1e9 off it. The physics stands the pilot on surface() above, 0.1 m under
     earthY; the deck is drawn 0.05 m over it, so drawn feet are set on this instead (src/render/glider-model.js poseLegs). Keep the +0.05
     in step with the deck's quads in build(). */
  function standTop(x, z) {
    if (Math.abs(x) > RAMP.wF + 1) return -1e9;
    if (z <= RAMP.zE && z > RAMP.zE - APRON && Math.abs(x) < RAMP.wF) return apronY(z) + 0.05; // the apron down the face
    if (z < RAMP.zB + 6 && z > RAMP.zE && (z < RZ0 + 8 ? rampW(x, z) : deckK(x, z)) > 0.5) return earthY(z) + 0.05; // the deck
    return -1e9;
  }

  function height(x, z) {
    const q = demGame(x, z),
      w = q.w,
      hq = q.h;
    if (w >= 1) return hq;
    const h = height1(x, z);
    return w > 0 ? lerp(h, hq, w) : h;
  } // (the real ground where a dem set covers it)
  function height1(x, z) {
    // the ground, with the cliff cut in along the brow away from launch (see cliffK)
    if (RG && (x < -16000 || x > 21000)) return regionH(x, z - rimZ(x) + browC(x)) + 2 * fbm(x * 0.02, z * 0.02, 2); // out in the region: just the real ground
    if (RG && !inDem(x, z - rimZ(x) + browC(x), 100)) {
      const c = z - rimZ(x) + browC(x);
      return realH100(x, c) + 2 * fbm(x * 0.02, z * 0.02, 2);
    }
    let h = height0(x, z);
    if ((x > WALL.x || x < -WALL.x) && x > CL.x0 && x < CL.x1) {
      const K = cliffK(x);
      if (K > 0.01) {
        const r = rimZ(x) - z;
        if (r > -52 && r < 360) h -= K * CL_GROW * clAt('hc', x) * smooth(-52, -44, r) * smooth(360, 110, r);
      }
    } else if (Math.abs(x) < 1700) h -= nearDropAt(x, rimZ(x) - z); // the taller face by launch
    if (x > PG.a - 4 && x < PG.b + 4) {
      const w = 1 - pgK(x),
        r = rimZ(x) - z;
      if (w > 0 && r > -26 && r < 1.5) h -= w * 3 * smooth(-26, -1, r);
    } // the paraglider slope
    if (Math.abs(x) < RAMP.wF + 14 && z < RAMP.zE + 1 && z > RAMP.zE - APRON - 14)
      // (nothing pokes up through the apron)
      h = Math.min(h, apronY(z) - 2.5 - 0.25 * Math.max(0, RAMP.zE - APRON - z) - 0.4 * Math.max(0, Math.abs(x) - RAMP.wF));
    return h;
  }
  function height0(x, z) {
    const r = rimZ(x) - z;
    const Rf = r > 60 ? footR(x, z) : 1100,
      t = (r - 110) / Math.max(300, Rf - 110),
      fl = 1 - smooth(0.7, 0.97, t); // fl: the slope's roughness dies out toward the flat valley floor
    const nk = r < 110 ? faceK(x) : 1;
    let h = r < 110 ? (nk < 1 ? lerp(profG(r), prof(r), nk) : prof(r)) : prof2(t); // (no cliff in the NEAR_GAPS: a wooded slope)
    h = LZY + (h - LZY) * (1 + CREST(x) / (PADY - LZY)); // the ridge is lower to the north-east
    h += smooth(40, -60, r) * smooth(-30, -90, r) * 6 * fbm(x * 0.004, z * 0.004, 3);
    const rid = 1 - Math.abs(fbm(x * 0.006 + 3, z * 0.006, 4));
    h += fl * U.bump(r, 60, 700, 60) * (5 * (rid * rid - 0.55) + 3 * fbm(x * 0.02, z * 0.02, 3));
    h += U.bump(r, 5, 60, 15) * 4 * fbm(x * 0.03 + 1, z * 0.03, 3);
    h += fl * U.bump(r, 560, 1350, 200) * 6 * Math.max(0, fbm(x * 0.005 + 11, z * 0.005, 3) + 0.2);
    for (const q of HILLS) h += q.H * Math.exp(-(((x - q.x) ** 2 + (z - q.z) ** 2) / (q.s * q.s))) * fl;
    h += HILL_S.H * Math.exp(-(((x - HILL_S.x) ** 2 + (z - HILL_S.z) ** 2) / (HILL_S.s * HILL_S.s)));
    {
      const q = HILLS[0],
        dx = x - q.x;
      if (Math.abs(dx) < 450 && r > 80) {
        const rq = rimZ(q.x) - q.z;
        h += 13 * Math.exp(-((dx / 120) ** 2)) * smooth(90, 280, r) * smooth(rq + 650, rq + 120, r) * fl;
      }
    } //  the north hill is the foot of a low wooded spur running down from the cliff
    {
      const [uu, vv] = lzUV(x, z);
      h += 3 * fbm(x * 0.004, z * 0.004, 2) * smooth(1300, 1700, r) * smooth(-halfW(uu) - 5, -halfW(uu) - 120, vv);
    } // valley swell, but never on the flat approach or the LZ
    // Burkhalter Gap: a notch cut through the brow (no fill)
    h = lerp(h, Math.min(h, gpc(r)), smooth(110, 40, Math.abs(x - GAPX)) * smooth(-260, -150, r) * smooth(700, 520, r));
    {
      const [d, bo] = benchDist(x, z);
      if (bo && d < 420) {
        const dr = r - (rimZ(bo.x) - bo.z),
          w = smooth(420, 250, d);
        h += w * 20 * (smooth(-70, 80, dr) - smooth(90, 520, dr));
      }
    } // a bench under the road: the slope flattens where it crosses, then runs on below it as a smooth slope a little steeper than the rest (no drop-off)
    h += tail(x, z) + chain(x, z);
    // ramp earth baked into the ground behind the cliff strip, rolling over into the mound (surface() supplies the exact deck and wall-top
    // ground)
    h = lerp(h, Math.max(h, earthY(z)), moundW(x, z) * smooth(RZ0 + 8, RZ0 + 12, z));
    const wR = wReal(x),
      a = aOf(x);
    if (wR > 0 && r < RF + 200) {
      // the real mountain: the plateau behind the brow (coves, Cloudland Canyon, the point) and the gullies down its face
      const hr = realH(a, browC(a) - r),
        hl = r < 0 ? hr + 3 * fbm(x * 0.02, z * 0.02, 2) : Math.min(h, Math.max(hr, LZY - 4));
      h = lerp(h, hl, wR * smooth(RF + 200, RF - 150, r));
    }
    {
      // The valley and Sand Mountain (real scale): the real ground everywhere out past the hand-built slope, LZ and foothills
      // in front of launch (|x| < ~2.3 km, < ~2.4 km out from the brow), blending in over the next ~900 m.
      const wV = (1 - smooth(3200, 2300, Math.abs(x)) * smooth(3300, 2400, r)) * smooth(RF - 150, RF + 200, r);
      if (wV > 0) h = lerp(h, realH(a, browC(a) - r) + 2 * fbm(x * 0.02, z * 0.02, 2) * smooth(RF + 200, RF + 600, r), wV);
    }
    const fk = smooth(1.5, 1.0, lzM(x, z));
    if (fk > 0) {
      const [fu, fv] = lzUV(x, z);
      return lerp(h, LZY + LZL.fieldRise(fu, fv), fk);
    } // (the berm behind the windsock: lookout-lz.js fieldRise)
    return h;
  }

  // the slope from launch to the LZ keeps its hand-made look
  const handMask = (x, r) => smooth(2700, 1900, Math.abs(x)) * smooth(-500, -250, r) * smooth(RF + 250, RF - 50, r);
  function coverAt(x, z, out) {
    frame(x, z, _fr);
    realCover(_fr[0], _fr[1], out);
    return RD ? rdCover(_fr[0], _fr[1], out) : out;
  }
  /* Real map detail ("go ahead with the map rework"): inside the test box round launch and the LZ the forest
     comes from USGS lidar (open-data/lookout-detail.js): where the trees really stand (their cover replaces WorldCover's forest weight)
     and how tall they really are (canopyHAt, for canopy.js). Everything hand-made still wins: the brow, the cliff, the paraglider slope,
     roads, the LZ and its photo layout all clear the canopy as before. Fades out over the last 300 m of the box. SW.FEAT.realDetail. */
  // Each set (open-data/*-detail.js: Lookout, Cloudland, the light Covenant College and Point Park sets, and the backside's three) covers a
  // box in the real frame: chm (tree heights), bld, pow, and optionally dem (ground). Cloudland
  // Canyon ("add the detailed map data to cloudland Canyon and 1 mile around it, emphasizing the Ridge. The Ridge never
  // looked right over there so don't prioritize previous Ridge work there"): its dem replaces the hand-made brow, face and cut-in cliff there.
  const RDS = SW.FEAT.realDetail
    ? [
        SW.lookoutDetail,
        SW.cloudlandDetail,
        SW.covenantDetail,
        SW.pointparkDetail,
        SW.backlDetail,
        SW.backsDetail,
        SW.backmDetail,
        SW.backnDetail
      ]
        .filter(Boolean)
        .map(D => {
          const S = { D, B: unb64(D.chm), a1: D.a0 + D.na * D.step, c1: D.c0 + D.nc * D.step, dem: null };
          if (D.dem) {
            const b = unb64(D.dem.b64),
              G = D.dem;
            S.dem = new Uint16Array(b.buffer, b.byteOffset, b.byteLength >> 1);
            S.db = { D: { a0: G.a0, c0: G.c0 }, a1: G.a0 + (G.na - 1) * G.step, c1: G.c0 + (G.nc - 1) * G.step };
          }
          return S;
        })
    : [];
  const RD = RDS.length ? RDS[0].D : null,
    DEMS = RDS.filter(S => S.dem);
  const DEMX = DEMS.length ? [Math.min(...DEMS.map(S => S.D.a0)), Math.max(...DEMS.map(S => S.a1))] : [1e9, -1e9];
  const boxW = (S, a, c, f) => {
    const e = Math.min(a - S.D.a0, S.a1 - a, c - S.D.c0, S.c1 - c);
    return e <= 0 ? 0 : smooth(0, f, e);
  };
  function rdBest(a, c) {
    let best = null,
      bw = 0;
    for (const S of RDS) {
      const w = boxW(S, a, c, 300);
      if (w > bw) {
        bw = w;
        best = S;
      }
    }
    _rdS = best;
    return bw;
  }
  let _rdS = null;
  function rdW(a, c) {
    return rdBest(a, c);
  }
  function rdChm(a, c) {
    // canopy height (m) of the set rdW last picked, bilinear between 8 m cells
    const S = _rdS,
      D = S.D,
      B = S.B;
    const fx = clamp((a - D.a0) / D.step - 0.5, 0, D.na - 1.001),
      fz = clamp((c - D.c0) / D.step - 0.5, 0, D.nc - 1.001),
      ix = fx | 0,
      iz = fz | 0,
      tx = fx - ix,
      tz = fz - iz,
      w = D.na,
      i = iz * w + ix;
    return 0.2 * lerp(lerp(B[i], B[i + 1], tx), lerp(B[i + w], B[i + w + 1], tx), tz);
  }
  function rdCover(a, c, out) {
    const w = rdW(a, c);
    if (w <= 0) return out;
    const f = lerp(out[0], smooth(3, 7, rdChm(a, c)), w),
      rest = 1 - out[0],
      k = rest > 1e-6 ? (1 - f) / rest : 0;
    out[1] = rest > 1e-6 ? out[1] * k : 1 - f;
    out[2] *= k;
    out[3] *= k;
    out[0] = f;
    return out;
  }
  const _fr2 = [0, 0, 0],
    _frD = [0, 0, 0];
  const canopyHAt = RD
    ? (x, z, def) => {
        frame(x, z, _fr2);
        const w = rdW(_fr2[0], _fr2[1]);
        if (w <= 0) return def;
        const h = rdChm(_fr2[0], _fr2[1]);
        return h < 4 ? def : lerp(def, Math.min(h, 34), w);
      }
    : null;
  // the real ground (dem sets): weight 0..1 (fades in over 400 m inside the box) and the height there, bilinear between 8 m cells
  const _dq = { w: 0, h: 0 };
  function demAt(a, c) {
    _dq.w = 0;
    let best = null,
      bw = 0;
    for (const S of DEMS) {
      const w = boxW(S.db, a, c, 400);
      if (w > bw) {
        bw = w;
        best = S;
      }
    } // (boxes overlap along the backside: the one a point is deepest inside)
    for (const S of best ? [best] : []) {
      const w = bw;
      const G = S.D.dem,
        A = S.dem,
        fx = clamp((a - G.a0) / G.step, 0, G.na - 1.001),
        fz = clamp((c - G.c0) / G.step, 0, G.nc - 1.001),
        ix = fx | 0,
        iz = fz | 0,
        tx = fx - ix,
        tz = fz - iz,
        n = G.na,
        i = iz * n + ix;
      _dq.w = w;
      _dq.h = 150 + lerp(lerp(A[i], A[i + 1], tx), lerp(A[i + n], A[i + n + 1], tx), tz) / 64;
      break;
    }
    return _dq;
  }
  const demGame = (x, z) => {
    if (x < DEMX[0] || x > DEMX[1]) {
      _dq.w = 0;
      return _dq;
    }
    frame(x, z, _frD);
    return demAt(_frD[0], _frD[1]);
  };
  // along the ridge, how much of the brow at x is real ground (the hand-made cut-in cliff, its rock face and its lift factor give way to it)
  const demX = x => (DEMS.length ? demAt(x, browC(x)).w : 0); // (the real ground's weight at the west brow itself: the backside sets never reach it)
  function realToGame(a, c) {
    let lo = -16000,
      hi = 9000;
    for (let i = 0; i < 44; i++) {
      const m = (lo + hi) / 2;
      frame(a, m, _fr2);
      if (_fr2[1] < c) lo = m;
      else hi = m;
    }
    return { x: a, z: (lo + hi) / 2 };
  }
  let C = null;
  function color(x, y, z, ny, out) {
    if (!C) {
      const l = U.lin;
      C = {
        forest: l(0x3f6b2c),
        dark: l(0x2f5527),
        sand: l(0xb4a78c),
        rock: l(0x8c887e),
        crop1: l(0x86a84a),
        crop2: l(0xb0b660),
        pasture: l(0x6f9a3d),
        lz: l(0x7dba45),
        lzD: l(0x6aa83a),
        red: l(0xb4532e),
        talus: l(0x6f6a58),
        scrub: l(0x5a6a3a),
        built: l(0x8d8a82),
        roof: l(0x6b625a),
        water: l(0x34575c),
        hay: l(0xa3a35e),
        plow: l(0x8c7350),
        field: l(0x76a046)
      };
    }
    const n = vnoise(x * 0.02, z * 0.02) * 0.5 + 0.5,
      r = rimZ(x) - z;
    out.copy(C.forest).lerp(C.dark, smooth(0, 0.6, fbm(x * 0.0025 + 9, z * 0.0025, 3)) * 0.5);
    const [uu, vv] = lzUV(x, z),
      tt = (r - 110) / Math.max(300, footR(x, z) - 110),
      flatA = smooth(0.93, 1.03, tt) * smooth(-halfW(uu), 0, vv) * smooth(1300, 900, Math.abs(uu));
    const hand = handMask(x, r),
      cv = coverAt(x, z, _cv),
      real = 1 - hand; // real fields, towns and water everywhere but the hand-built slope below launch
    const farm = Math.max(
      lerp(smooth(250, 225, y) * smooth(-0.2, 0.1, fbm(x * 0.003 + 3, z * 0.003, 3)), smooth(0.35, 0.75, cv[1] + cv[2] * 0.5), real),
      flatA
    );
    const fx = x + 60 * vnoise(x * 0.004, z * 0.004 + 3),
      fz = z + 60 * vnoise(x * 0.004 + 9, z * 0.004),
      cell = U.hash(Math.floor(fx / 230), Math.floor(fz / 170)); // field to field: crops, hay, pasture, plough
    out.lerp(
      cell < 0.2 ? C.crop1 : cell < 0.32 ? C.crop2 : cell < 0.75 ? C.field : cell < 0.9 ? C.pasture : cell < 0.96 ? C.hay : C.plow,
      farm * 0.85 * (0.85 + 0.15 * n)
    ); // mostly green hay and pasture, as in the real valley
    if (real > 0) {
      out.lerp(C.built, smooth(0.3, 0.8, cv[2]) * real * (0.55 + 0.35 * U.hash(Math.floor(x / 30), Math.floor(z / 30))));
      out.lerp(C.water, smooth(0.35, 0.7, cv[3]) * real);
    }
    // the foothills (and the real woods) wear forest, not bare scree
    out.lerp(C.sand, smooth(0.9, 0.62, ny) * 0.85 * (1 - 0.75 * smooth(4, 30, tail(x, z))) * (1 - 0.7 * real * smooth(0.2, 0.6, cv[0])));
    {
      const lt = smooth(2, -2, r) * smooth(-170, -130, r) * smooth(480, 380, Math.abs(x));
      if (lt > 0) out.lerp(C.pasture, lt * 0.92);
    } // ("remove the brown patches from the green grass at launch"): plain grass on top by launch (no plough/hay/built cells, no bare banks)
    // under the face: broken talus the same colour as the foot of the rock, patched with scrub, thinning out into the forest floor over ~80
    // m (no bare pale band)
    const tn = vnoise(x * 0.09 + 5, z * 0.09) * 0.5 + 0.5,
      tal = U.bump(r, -6, 12, 6) * 0.75 + 0.45 * U.bump(r, 12, 70, 50) * (0.35 + 0.65 * tn);
    out.lerp(C.talus, tal * (0.55 + 0.45 * tn)).lerp(C.scrub, smooth(8, 40, r) * smooth(110, 50, r) * 0.45 * (1 - tn));
    out.lerp(C.rock, 0.15 * U.bump(r, 20, 90, 40) * n);
    out.lerp(C.sand, smooth(0.97, 0.88, ny) * U.bump(r, 60, 420, 30) * 0.35);
    if (DEMS.length && ny < 0.8) {
      const q = demGame(x, z);
      if (q.w > 0) out.lerp(C.rock, q.w * smooth(0.78, 0.5, ny));
    } // the real bluffs (Cloudland): bare sandstone where the dem is steep
    {
      const pg = (1 - pgK(x)) * smooth(-30, -24, r) * smooth(1.5, 0, r);
      if (pg > 0) out.lerp(C.pasture, pg * 0.95);
    } // the paraglider slope: grass (launch site)
    {
      const g = cabins().groups[2],
        dd = Math.hypot(x - g.x, z - g.z);
      if (dd < 50) out.lerp(C.plow, smooth(50, 25, dd) * 0.85);
    } // the tiny homes' dirt clearing
    {
      const wz = LZL.zoneK(uu, vv);
      if (wz > 0) {
        const gk = LZL.ground(uu, vv);
        if (gk) out.lerp(C[gk.kind === 'hay' ? 'hay' : 'pasture'], gk.k * wz * 0.8);
        else out.lerp(C.forest, wz * 0.8);
      }
    } // the LZ area (photo): pastures, hay, lawns; woods elsewhere
    const rg = redG(uu, vv);
    if (rg > 0.3) out.lerp(C.red, smooth(0.3, 0.7, rg) * 0.9); // red clay, construction-site top (drawn over the LZ area's woods: the owner)
    const m = lzM(x, z);
    if (m < 1.15) out.lerp(Math.floor(lzUV(x, z)[0] / 22) & 1 ? C.lz : C.lzD, smooth(1.15, 0.95, m));
    return out.multiplyScalar(1.1 * (0.9 + n * 0.2));
  }

  const belowK = (x, r) =>
    1 +
    1.8 *
      (1 - 0.5 * smooth(15, 45, Math.abs(x)) * smooth(300, 160, Math.abs(x))) *
      smooth(4, 14, r) *
      smooth(320, 200, r) *
      smooth(560, 420, Math.abs(x)); // (2.8x: the owner, "still taller") // ("the trees below launch should be twice as tall and big")
  // (no stunted trees at the foot by launch) * (1 + 0.95 * rowEnv(x, z)) * belowK(x, rimZ(x) - z); // the creek-line trees stand about 75
  // ft; treeNarrow evens their heights out // stunted trees at the foot of the face so the treetops stay well below the ramp
  const treeScaleAt = (x, y, z) => lerp(0.5, 1, Math.max(smooth(8, 70, rimZ(x) - z), smooth(600, 420, Math.abs(x))));
  function treeDensity0(x, y, z, slope) {
    const r = rimZ(x) - z;
    if (slope > 0.9 || lzM(x, z) < 1.6) return 0;
    if (r > -10 && r < 8 && (x > WALL.x || x < -WALL.x) && cliffK(x) > 0.3) return 0; // the lip of the cut-in cliff
    if (roadDist(x, z)[0] < 14) return 0;
    const [uu, vv] = lzUV(x, z);
    if (redG(uu, vv) > 0.45) return 0; // bare construction pad
    if (tail(x, z) > 8) return Math.min(1, 0.7 + 0.4 * forestMask(x, z)) * 0.55;
    const hand = handMask(x, r);
    if (hand < 0.5) {
      const cv = coverAt(x, z, _cv2);
      return Math.min(1, 0.75 * cv[0] + 0.035 * cv[1] * smooth(-0.2, 0.3, fbm(x * 0.012 + 20, z * 0.012, 2)));
    } // the real woods (their edges: the canopy covers the rest) and a few trees out in the fields
    if (pgK(x) < 0.5 && r > -30 && r < 1) return 0; // the paraglider slope: grass
    if (r > -24 && r < 1) return nearK(x) > 0.5 ? 0 : 0.6; // the cliff wall strip (wooded where there is no cliff)
    if (r <= 1) return Math.abs(z - roadZ(x)) < 7 ? 0 : r > -300 ? 0.4 : 0.42; // ("more trees and less houses on top")
    const f = forestMask(x, z),
      edge = smooth(0, 9, r);
    if (r < 1450) {
      const dense = smooth(1100, 500, Math.abs(x));
      return edge * lerp(0.2 + 0.1 * f, 1, dense);
    } // unbroken forest from the foot of the cliff to the valley, thickest below launch
    return Math.max(0, f - 0.25) * 0.2;
  }

  function openField(x, z) {
    // a field you could land a hang glider in: in front of the brow, flat, no trees or woods
    if (rimZ(x) - z < 250) return false;
    const h = height(x, z),
      sl =
        (Math.abs(height(x + 15, z) - h) +
          Math.abs(height(x - 15, z) - h) +
          Math.abs(height(x, z + 15) - h) +
          Math.abs(height(x, z - 15) - h)) /
        60;
    return sl < 0.1 && canopyCover(x, z) < 0.2 && treeDensity(x, h, z, sl) < 0.12;
  }
  function treeDensity(x, y, z, slope) {
    const [uu, vv] = lzUV(x, z),
      w = LZL.zoneK(uu, vv);
    if (LZL.roadGap(uu, vv) || redG(uu, vv) > 0.3) return 0;
    if (w <= 0) return treeDensity1(x, y, z, slope);
    const t = LZL.trees(uu, vv, lzM(x, z));
    return w >= 1 ? t : lerp(treeDensity1(x, y, z, slope), t, w);
  }
  function treeDensity1(x, y, z, slope) {
    // open fields with scattered trees on the flat approach, and the ragged creek line of tall trees
    const [uu, vv] = lzUV(x, z),
      re = rowEnv(x, z);
    const r = rimZ(x) - z,
      clear =
        smooth(0.9, 0.97, (r - 110) / Math.max(300, footR(x, z) - 110)) *
        smooth(-halfW(uu) + 10, -halfW(uu) + 40, vv) *
        smooth(1300, 900, Math.abs(uu));
    const d = clear >= 1 ? 0 : treeDensity0(x, y, z, slope) * (1 - clear);
    if (lzM(x, z) < 1.6) return Math.max(d, 0.7 * re);
    const fx = ((x % 240) + 240) % 240,
      fz = ((z % 180) + 180) % 180,
      edgeD = Math.min(fx, 240 - fx, fz, 180 - fz); // field edges (the same 240 x 180 m fields as the crop colours)
    const hedge = smooth(7, 2, edgeD) * smooth(0.05, 0.35, vnoise(x * 0.02 + 40, z * 0.02 - 7)) * 0.3; // broken hedgerows: runs of trees with gaps
    const cc = canopyCover(x, z),
      solid = 1 - smooth(0.5, 0.85, cc); // inside the canopy there are no single trees, only along its edges
    // scattered trees, clumps and hedgerows out in the fields
    return Math.max(d * solid, 0.7 * re, clear * Math.max(0.075 * smooth(-0.2, 0.3, fbm(x * 0.012 + 20, z * 0.012, 2)), hedge) * solid);
  }
  // Forest canopy (see canopy.js): where the woods are solid they are one sheet of treetops instead of thousands of trees.
  function canopyCover(x, z) {
    const [uu, vv] = lzUV(x, z),
      w = LZL.zoneK(uu, vv);
    if (LZL.roadGap(uu, vv) || redG(uu, vv) > 0.25 || (x < -2000 && roadDist(x, z)[0] < 20)) return 0;
    if (w <= 0) return canopyCover0(x, z);
    const c = LZL.canopy(uu, vv, lzM(x, z));
    return w >= 1 ? c : lerp(canopyCover0(x, z), c, w);
  } // (the LZ area: woods right up to the field's ends)
  function canopyCover0(x, z) {
    const r = rimZ(x) - z;
    if (r > 60 && r < 1400 && x > -1000 && x < 1400 && nearCabin(x, z, 17)) return 0; // clearings round the Burkhalter cabins
    // the brow and its bluff (by launch: the cliff and the stunted trees at its foot stay single trees)
    if (Math.abs(x) < 1900 ? r > -40 && r < 75 && nearK(x) > 0.5 : r > -12 && r < 10) return 0;
    if (pgK(x) < 0.5 && r > -32 && r < 2) return 0; // the paraglider slope
    if (lzM(x, z) < 2.4) return 0;
    if (x < X_END + 120 && x > OX(-14600) && Math.abs(z - roadZ(x)) < 13) return 0; // Scenic Hwy
    const [uu, vv] = lzUV(x, z);
    if (Math.abs(uu) < 2200 && Math.abs(vv) < 2200) {
      if (redG(uu, vv) > 0.25 || rowEnv(x, z) > 0.08) return 0;
      if (x > -4100 && x < 1800 && roadDist(x, z)[0] < 15) return 0;
    }
    const hand = handMask(x, r);
    let f = 0;
    if (hand < 1) {
      const cv = coverAt(x, z, _cv2);
      f = clamp(cv[0] + 0.35 * vnoise(x * 0.03 + 4, z * 0.03 - 1) * cv[0] * (1 - cv[0]) * 4, 0, 1);
    }
    if (hand > 0) {
      const clear =
        smooth(0.88, 0.95, (r - 110) / Math.max(300, footR(x, z) - 110)) *
        smooth(-halfW(uu) + 10, -halfW(uu) + 60, vv) *
        smooth(1300, 900, Math.abs(uu));
      f = lerp(f, r < 0 ? 0 : 1 - clear, hand); // the whole face is wooded, down to the open fields of the approach
    }
    if (tail(x, z) > 8) f = Math.max(f, 0.8); // the foothills wear forest
    return f;
  }
  const _cv2 = [0, 0, 0, 0];
  const treeNarrow = (x, y, z) => rowEnv(x, z);
  const TGT = lzXZ(10, -5);
  /* The race ("a race mode to Lookout going through the most interesting and close to objects route"). 12 gates, 7.3 km:
     off the ramp and down past the Burkhalter Gap Rd cabins and treehouses, back up under the launch deck, along the brow houses, into the
     Burkhalter Gap notch, then north-east along the face in the ridge lift past the houses on the 2 km bend, across the cove and over the
     lip onto Covenant College's lawn: the finish line is in front of Carter Hall (fly it under 25 m). Each ring: [x, metres out in front of
     the brow, height above the brow top (or above the ground when agl is 1), agl, radius]. Checked in node: no ring and no straight line
     between rings goes into the ground. */
  const RACE = [
    [-215, 135, 32, 1, 20],
    [0, 70, -30, 0, 18],
    [560, 55, -10],
    [1260, 55, 0],
    [2200, 60, -15],
    [2900, 60, -15],
    [3600, 75, -15],
    [4250, 60, -15],
    [4900, 80, -12],
    [5550, 80, 20],
    [6100, 70, -5]
  ];
  const browTop = x => Math.max(height(x, rimZ(x) + 60), height(x, rimZ(x) + 40), height(x, rimZ(x) + 20), height(x, rimZ(x)));
  function gates() {
    const out = RACE.map(([x, d, h, agl, r]) => {
      const z = rimZ(x) - d;
      return { type: 'ring', x, z, y: (agl ? height(x, z) : browTop(x)) + h, r: r || 22 };
    });
    out.push({ type: 'poles', x: X_COV, z: rimZ(X_COV) + 75, width: 70, h: 22 }); // the finish line on Carter Hall's front lawn
    return out;
  }

  /* The launch site ("model the launch site closer to" the real Lookout Mountain Flight Park; the ramp itself unchanged).
     From the park's own pages: concrete radial ramp, a grassy paraglider launch slope beside it, an office with outside stairs, a flag
     in the parking lot. Laid out here (no RNG): the office on the brow left of the ramp (two storeys, wood, a small deck hanging over the
     cliff, stairs on its ramp side), three shipping containers and a big two-storey garage shop past it, a gravel lot toward Scenic Hwy, a mown set-up field behind the ramp top with gliders standing on their bars and picnic tables, dirt paths, a low rail
     fence along the brow, and the paraglider slope (PG, a grass slope where the rock face stops) to the right of the ramp. */
  let LAUNCH_HOUSES = []; // the houses build() placed (rowTrees keeps its extra trees clear of them)
  function buildLaunchSite(api, mat, box) {
    const { THREE, add, addBox, gridH } = api,
      Z0 = RZ0;
    const wood = mat(0x8a6446),
      woodD = mat(0x5e412c),
      roofM = mat(0x3e4a3b),
      deckM = mat(0x9c7a55),
      glass = mat(0x2a3440),
      trimM = mat(0xe6e0d2);
    const mk = (w, h, d, m, x, y, z) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      o.position.set(x, y, z);
      return add(o, true, true);
    };
    const tex = (w, h, draw) => {
      const t = api.canvasTex(w, h, draw, true);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    };
    const drape = (x0, x1, z0, z1, map, rep) => {
      // a decal that follows the ground (mown grass, gravel, dirt)
      const nx = Math.max(1, Math.ceil((x1 - x0) / 4)),
        nz = Math.max(1, Math.ceil((z1 - z0) / 4)),
        g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz);
      g.rotateX(-Math.PI / 2);
      const P = g.attributes.position,
        uv = g.attributes.uv;
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i) + (x0 + x1) / 2,
          z = P.getZ(i) + (z0 + z1) / 2;
        P.setXYZ(i, x, gridH(x, z) + 0.07, z);
        uv.setXY(i, uv.getX(i) * rep[0], uv.getY(i) * rep[1]);
      }
      g.computeVertexNormals();
      return add(
        new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
        false,
        true
      );
    };
    // ("the smooth grass behind launch should only extend about 10 feet and then the road"): no field or lot now; dirt paths to the road.
    // ("remove the brown patches from the green grass at launch"): no dirt paths
    {
      const lz0 = Math.max(rimZ(-150), rimZ(-132), rimZ(-114)) + 6; // a gravel parking lot past the shop, to the south
      drape(
        -150,
        -114,
        lz0,
        lz0 + 17,
        tex(32, 32, (c, w, h) => {
          c.fillStyle = '#8a857c';
          c.fillRect(0, 0, w, h);
          for (let i = 0; i < 90; i++) {
            c.fillStyle = i % 3 ? '#7d786f' : '#96918a';
            c.fillRect((i * 29) % w, (i * 47) % h, 2, 2);
          }
        }),
        [7, 3]
      );
    }
    // The office (round 2): on the brow left of the ramp, its front wall just back from the lip; a deck a third of its
    // width, centred, hanging out over the cliff on struts; outside stairs on its ramp side, climbing from the front toward the back.
    const ox = -44,
      W = 16,
      D = 11,
      oz = rimZ(ox) + 2 + D / 2,
      g0 = Math.max(gridH(ox - W / 2, oz + D / 2), gridH(ox + W / 2, oz + D / 2), gridH(ox, oz));
    mk(W + 0.6, 6, D + 0.6, mat(0x8f8a80), ox, g0 - 2.6, oz); // footing (deep at the front: the lip under it is ragged)
    mk(W, 6.4, D, wood, ox, g0 + 3.6, oz);
    mk(W + 0.1, 0.25, D + 0.1, trimM, ox, g0 + 3.5, oz);
    mk(W + 0.1, 0.25, D + 0.1, trimM, ox, g0 + 6.75, oz);
    const rh = 2.8,
      half = D / 2 + 0.9,
      len = Math.hypot(half, rh);
    for (const sd of [-1, 1]) {
      const o = mk(W + 1.4, 0.3, len, roofM, ox, g0 + 6.8 + rh / 2, oz + (sd * half) / 2);
      o.rotation.x = sd * Math.atan2(rh, half);
    }
    {
      const sh = new THREE.Shape();
      sh.moveTo(-D / 2, 0);
      sh.lineTo(D / 2, 0);
      sh.lineTo(0, rh);
      sh.lineTo(-D / 2, 0);
      const g = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: false });
      g.rotateY(Math.PI / 2);
      g.translate(-W / 2, 0, 0);
      const o = new THREE.Mesh(g, wood);
      o.position.set(ox, g0 + 6.8, oz);
      add(o, true, true);
    } // the gable ends
    for (const fy of [1.7, 5])
      for (const dx of [-5.5, -2, 2, 5.5]) {
        mk(2.2, 1.5, 0.12, glass, ox + dx, g0 + fy + 0.3, oz - D / 2 - 0.02);
        mk(2.2, 1.5, 0.12, glass, ox + dx, g0 + fy + 0.3, oz + D / 2 + 0.02);
      }
    for (const fy of [1.7, 5])
      for (const dz of [-2.5, 2.5]) {
        mk(0.12, 1.5, 2, glass, ox - W / 2 - 0.02, g0 + fy + 0.3, oz + dz);
        mk(0.12, 1.5, 2, glass, ox + W / 2 + 0.02, g0 + fy + 0.3, oz + dz);
      }
    mk(1.4, 2.3, 0.14, woodD, ox, g0 + 1.35, oz + D / 2 + 0.03); // door at the back
    const DW = W / 3,
      DD = 3.6,
      dy = g0 + 3.55,
      dz0 = oz - D / 2 - DD / 2; // the upper deck, out over the drop
    mk(DW, 0.2, DD, deckM, ox, dy, dz0);
    for (const sx of [-1, 1]) {
      const o = mk(0.18, 0.18, 4.4, woodD, ox + sx * (DW / 2 - 0.2), dy - 1.6, oz - D / 2 - 1.5);
      o.rotation.x = -0.75;
    } // struts back to the wall below
    mk(DW, 0.1, 0.1, woodD, ox, dy + 1.05, dz0 - DD / 2);
    for (const sx of [-1, 1]) mk(0.1, 0.1, DD, woodD, ox + (sx * DW) / 2, dy + 1.05, dz0);
    for (let i = 0; i <= 8; i++) mk(0.05, 1, 0.05, woodD, ox - DW / 2 + (i * DW) / 8, dy + 0.55, dz0 - DD / 2);
    for (const sx of [-1, 1])
      for (let i = 1; i < 5; i++) mk(0.05, 1, 0.05, woodD, ox + (sx * DW) / 2, dy + 0.55, dz0 - DD / 2 + (i * DD) / 5);
    for (let i = 0; i < 12; i++) {
      const t = i / 11;
      mk(1.2, 0.12, 0.34, deckM, ox + W / 2 + 0.75, lerp(g0 + 0.15, dy, t), lerp(oz - D / 2 + 1, oz + D / 2 - 0.8, t));
    } // the outside stairs: up from the front toward the back
    {
      const o = mk(0.12, 0.12, Math.hypot(dy - g0, D - 1.8) + 0.3, woodD, ox + W / 2 + 1.38, (dy + g0) / 2 + 0.6, oz + 0.1);
      o.rotation.x = -Math.atan2(dy - g0, D - 1.8);
    } // stair rail
    mk(1.3, 0.2, 1.6, deckM, ox + W / 2 + 0.75, dy, oz + D / 2 - 0.2); // landing at the top, by a side door
    addBox(ox, oz, W / 2 + 0.3, D / 2 + 0.3, g0 - 2, g0 + 6.8 + rh, 0, 'office');
    addBox(ox, dz0, DW / 2, DD / 2, dy - 0.5, dy + 1.1, 0, 'office');
    // Three shipping containers left of the office, and the big two-storey garage shop past them, toward the south.
    [
      [-62, 0.05, 0x8e3a2e],
      [-65, -0.02, 0x2f5f8a],
      [-68, 0.03, 0x3f6f4a]
    ].forEach(([cx, ry, hex], k) => {
      const cz = rimZ(cx) + 14 + k * 0.4,
        gy = gridH(cx, cz);
      const o = mk(2.44, 2.6, 12.2, mat(hex), cx, gy + 1.3, cz);
      o.rotation.y = ry;
      addBox(cx, cz, 1.22, 6.1, gy - 1, gy + 2.6, ry, 'container');
      for (let r = -5; r <= 5; r++) {
        const g = mk(2.5, 2.3, 0.08, mat(hex === 0x8e3a2e ? 0x7a3226 : hex === 0x2f5f8a ? 0x284f74 : 0x355e3e), cx, gy + 1.3, cz + r * 1.1);
        g.rotation.y = ry;
      }
    }); // corrugation ribs
    {
      const sx = -98,
        sz = Math.max(rimZ(sx - 12), rimZ(sx), rimZ(sx + 12)) + 7 + 15 / 2, // (not off the side of the cliff)
        SW_ = 24,
        SD = 15,
        gy = Math.max(
          gridH(sx - SW_ / 2, sz - SD / 2),
          gridH(sx + SW_ / 2, sz - SD / 2),
          gridH(sx - SW_ / 2, sz + SD / 2),
          gridH(sx + SW_ / 2, sz + SD / 2)
        );
      const metal = mat(0xb9bcbf),
        metalD = mat(0x6d7378);
      mk(SW_ + 0.4, 1.5, SD + 0.4, mat(0x9a958c), sx, gy - 0.5, sz);
      mk(SW_, 8.5, SD, metal, sx, gy + 4.25, sz);
      mk(SW_ + 0.1, 0.2, SD + 0.1, metalD, sx, gy + 4.3, sz);
      for (const sd of [-1, 1]) {
        const o = mk(SW_ + 1, 0.25, SD / 2 + 0.8, metalD, sx, gy + 8.5 + 0.9, sz + sd * (SD / 4 + 0.2));
        o.rotation.x = sd * 0.24;
      }
      {
        const sh = new THREE.Shape();
        sh.moveTo(-SD / 2, 0);
        sh.lineTo(SD / 2, 0);
        sh.lineTo(0, 1.9);
        sh.lineTo(-SD / 2, 0);
        const g = new THREE.ExtrudeGeometry(sh, { depth: SW_, bevelEnabled: false });
        g.rotateY(Math.PI / 2);
        g.translate(-SW_ / 2, 0, 0);
        const o = new THREE.Mesh(g, metal);
        o.position.set(sx, gy + 8.5, sz);
        add(o, true, true);
      }
      for (const dx of [-7, 0, 7]) mk(4.2, 4.4, 0.12, mat(0xdedfe0), sx + dx, gy + 2.2, sz - SD / 2 - 0.04); // roll-up doors (facing the brow)
      for (const dx of [-8, -3, 3, 8]) mk(2, 1.2, 0.12, glass, sx + dx, gy + 6.4, sz - SD / 2 - 0.04); // upper floor windows
      addBox(sx, sz, SW_ / 2, SD / 2, gy - 2, gy + 10.4, 0, 'shop');
    }
    // Hang gliders set up left of the ramp (none to its right), standing on their base bars, nose into the wind toward the brow.
    const sails = [
      ['#1e6fd0', '#f2f2f2'],
      ['#e8462a', '#ffd24a'],
      ['#2b2b30', '#9be03b'],
      ['#f2f2f2', '#d0214e']
    ];
    [
      [-19, Z0 + 9, 0.1],
      [-21, Z0 + 16, -0.08]
    ].forEach(([gx, gz, yaw], i) => {
      const grp = new THREE.Group(),
        g = new THREE.BufferGeometry(),
        N = [0, 2.5, -1.7],
        L = [-5, 1.8, 0.9],
        R = [5, 1.8, 0.9],
        K = [0, 2.25, 1.1];
      g.setAttribute('position', new THREE.Float32BufferAttribute([...N, ...L, ...K, ...N, ...K, ...R], 3));
      g.setAttribute(
        'color',
        new THREE.Float32BufferAttribute(
          [...Array(6)].flatMap((_, j) => {
            const c = new THREE.Color(j === 1 || j === 5 ? sails[i][1] : sails[i][0]).convertSRGBToLinear();
            return [c.r, c.g, c.b];
          }),
          3
        )
      );
      g.computeVertexNormals();
      grp.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
      const ln = new THREE.BufferGeometry();
      ln.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [
            0, 2.2, -0.2, -0.75, 0.05, -0.85, 0, 2.2, -0.2, 0.75, 0.05, -0.85, -0.75, 0.05, -0.85, 0.75, 0.05, -0.85, 0, 2.2, -0.2, 0, 3.3,
            -0.1, 0, 3.3, -0.1, -5, 1.8, 0.9, 0, 3.3, -0.1, 5, 1.8, 0.9, 0, 3.3, -0.1, 0, 2.5, -1.7
          ],
          3
        )
      );
      grp.add(new THREE.LineSegments(ln, new THREE.LineBasicMaterial({ color: 0x30343a })));
      grp.position.set(gx, gridH(gx, gz), gz);
      grp.rotation.y = yaw;
      add(grp, true);
    });
    // A low rail fence along the brow from the office to the ramp (none right of the ramp); posts every 2.5 m, two rails.
    {
      // ("a small net at the very bottom of the ramp"): a catch net on two poles across the foot of the apron
      const nz = RAMP.zE - APRON - 0.2,
        ny = apronY(RAMP.zE - APRON),
        W = 2 * RAMP.wF + 3,
        H = 3.5;
      const net = tex(64, 64, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.strokeStyle = 'rgba(30,32,30,0.95)';
        c.lineWidth = 3;
        for (let i = 0; i <= 8; i++) {
          c.beginPath();
          c.moveTo((i * w) / 8, 0);
          c.lineTo((i * w) / 8, h);
          c.stroke();
          c.beginPath();
          c.moveTo(0, (i * h) / 8);
          c.lineTo(w, (i * h) / 8);
          c.stroke();
        }
      });
      net.repeat.set(W / 2, H / 2); // ("the net should be perpendicular to the ramp and cliff"): it sticks straight out from the face, flat, H m deep
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(W, H),
        new THREE.MeshLambertMaterial({ map: net, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(0, ny - 0.5, nz - H / 2);
      add(m, false, true);
      for (const sx of [-1, 1]) mk(0.12, 0.12, H + 0.6, mat(0x3a3c3e), (sx * W) / 2, ny - 0.45, nz - H / 2 + 0.3); // side booms out from the face
      mk(W, 0.07, 0.07, mat(0x2a2c2e), 0, ny - 0.45, nz - H + 0.02); // the outer edge rope
    }
    const runs = [[-34.5, -21]],
      posts = []; // (to the office's ramp side; none on the paraglider slope)
    for (const [a, b] of runs)
      for (let x = a; x <= b + 0.01; x += 2.5) {
        const z = rimZ(x) + 4.5;
        /* (back from the ragged lip) */ posts.push([x, gridH(x, z), z]);
      }
    const dm = new THREE.Object3D(),
      pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), woodD, posts.length);
    posts.forEach(([x, y, z], i) => {
      dm.position.set(x, y + 0.45, z);
      dm.rotation.set(0, 0, 0);
      dm.scale.set(1, 1, 1);
      dm.updateMatrix();
      pm.setMatrixAt(i, dm.matrix);
    });
    add(pm, true);
    const segs = [];
    for (let i = 0; i + 1 < posts.length; i++) if (posts[i + 1][0] - posts[i][0] < 2.6) segs.push(i);
    const rm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 0.05), wood, segs.length * 2);
    segs.forEach((i, k) => {
      const p = posts[i],
        q = posts[i + 1],
        dx = q[0] - p[0],
        dyy = q[1] - p[1],
        dzz = q[2] - p[2],
        l = Math.hypot(dx, dyy, dzz);
      for (const hy of [0.45, 0.9]) {
        dm.position.set((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + hy, (p[2] + q[2]) / 2);
        dm.rotation.set(0, -Math.atan2(dzz, dx), Math.atan2(dyy, Math.hypot(dx, dzz)));
        dm.scale.set(l, 1, 1);
        dm.updateMatrix();
        rm.setMatrixAt(k * 2 + (hy > 0.5 ? 1 : 0), dm.matrix);
      }
    });
    add(rm, true);
  }
  function build(api) {
    // landing spot (dev: skip to final).: final up the field from its south end (runway 02 direction), 300 m out, same glide angle as
    // before
    SW.worlds.lookout.lz = { x: TGT.x, z: TGT.z, hx: LX, hz: LZv, out: 300, hgt: 40 };
    const { THREE, lin, add, addBox, gridH } = api,
      rand = api.rand;
    const mat = (hex, o) => new THREE.MeshLambertMaterial(Object.assign({ color: lin(hex) }, o || {}));
    const concrete = mat(0xb9b5ad),
      onTop = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
    // Ramp: top surface sits 5 cm above the baked-in ground. Red line at the end; takeoff triggers ~2 ft past it.
    const quad = (z0, z1, w0, w1, y0, y1, hex, off) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-w0, y0, z0, w0, y0, z0, -w1, y1, z1, w1, y1, z1], 3));
      g.setIndex([0, 2, 1, 1, 2, 3]);
      g.computeVertexNormals();
      add(
        new THREE.Mesh(
          g,
          mat(hex, Object.assign({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: off, polygonOffsetUnits: off }))
        ),
        false,
        true
      );
    };
    {
      const zs = [],
        hw = rampHW;
      for (let z = DECK_Z; z > ROLL_Z + 0.1; z -= 0.6) zs.push(z);
      zs.push(ROLL_Z, RAMP.zE + RAMP_ROUND, RAMP.zE + 3.5, RAMP.zE + 2.2, RAMP.zE + 1, RAMP.zE);
      for (let i = 0; i + 1 < zs.length; i++)
        // the deck, bending over at the lip and rolling over the top toward the road
        quad(zs[i], zs[i + 1], hw(zs[i]), hw(zs[i + 1]), earthY(zs[i]) + 0.05, earthY(zs[i + 1]) + 0.05, 0xb9b5ad, -2);
    }
    quad(RAMP.zE + 0.5, RAMP.zE, RAMP.wF, RAMP.wF, rampY(RAMP.zE + 0.5) + 0.07, rampY(RAMP.zE) + 0.07, 0xd01818, -4);
    for (let u = 0; u < APRON; u += 1)
      quad(RAMP.zE - u, RAMP.zE - u - 1, RAMP.wF, RAMP.wF, apronY(RAMP.zE - u) + 0.05, apronY(RAMP.zE - u - 1) + 0.05, 0xa9a59d, -2); // the apron down the face

    // Cliff: a ~25-45 m rock face along the brow by launch (12 m before 2026-12-16), deeper cut-in faces beyond. The terrain grid (10 m
    // cells) cannot hold a vertical wall, so the face is its own mesh: stepped
    // strata, vertical cracks and bulges, a flared talus foot that merges into the ridge, loose boulders. Collision is a row of boxes at the lip
    // (the rock is cut back 0-2.5 m from that plane, so a collision is always "just in front of" rock you can see).
    {
      const FRONT = WALL.front;
      const spans = (x0, x1, st, ok) => {
        const out = [];
        let a = null;
        for (let x = x0; x <= x1; x += st) {
          if (ok(x)) {
            if (a === null) a = x;
          } else if (a !== null) {
            if (x - st - a > 20) out.push([a, x - st]);
            a = null;
          }
        }
        if (a !== null && x1 - a > 20) out.push([a, x1]);
        return out;
      };
      const vis = spans(-1650, 1650, 3, x => Math.abs(x - GAPX) >= 112 && faceK(x) > 0.5); // the hand-built face by launch, minus its wooded gaps
      // the cut-in face along the rest of the ridge
      const far = [...spans(CL.x0, -WALL.x - 3, 6, x => cliffK(x) > 0.5), ...spans(WALL.x + 3, CL.x1, 6, x => cliffK(x) > 0.5)];
      const cA = lin(0x8d7e62),
        cB = lin(0x75726a),
        cC = lin(0xa89c80),
        cD = lin(0x7f6449),
        cMoss = lin(0x5c6140),
        cScar = lin(0xc9bb98),
        cTop = lin(0x56743a),
        cc = new THREE.Color(),
        cg = new THREE.Color();
      const nz = (a, b) => vnoise(a, b) * 0.5 + 0.5;
      // (bigger and "rockier and less uniform") Uneven bedding that wanders and thickens along the brow, deep joints and
      // chimneys, buttresses standing proud of recessed bays (the bays bite into the lip too, so the brow line is ragged), overhanging
      // roofs, and a talus foot only on the lowest ~30% of the face. Rock is always cut back behind the collision plane, never out in front.
      const Dm = (x, h, tv, hv, clean) => {
        // how far the rock is cut back from the lip plane (m, negative = flared out) at depth h below the top; tv = 0 top .. 1 foot; clean 1 = the ramp's lip
        const th = 1.7 + 2.6 * nz(x * 0.0045 + 9, 1.1),
          hb = h + 2.2 * vnoise(x * 0.011 + 4, 2.3) + 1.2 * vnoise(x * 0.05, 6.1),
          L = Math.max(0, hb) / th,
          k = Math.floor(L),
          fr = L - k;
        const bw = 2.5 + 6.5 * nz(k * 3.1 + 0.5, 0.4),
          bx = Math.floor((x + 17.3 * k) / bw),
          hb2 = nz(bx * 1.37 + k * 5.3 + 0.5, k * 0.91 + bx * 0.11 + 0.5); // each bed breaks into blocks 2.5-9 m wide
        // blocks stand proud or sit back; each juts at its top and steps back below
        let d = 0.15 + 1.1 * nz(x * 0.045 + k * 7.3, k * 2.1) + 2.6 * hb2 + (0.4 + 1.2 * hb2) * Math.pow(fr, 1.6);
        d +=
          2.6 * smooth(0.82, 0.95, hb2) +
          2.4 * smooth(0.6, 0.85, nz(x * 0.23, h * 0.04)) +
          1.3 * smooth(0.55, 0.8, nz(x * 0.085 + 1, h * 0.02)); // fallen-out blocks, cracks, chimneys, wider joints
        d += 1.5 * nz(x * 0.02 + 3, h * 0.06) + 1.2 * smooth(0.5, 0.9, nz(k * 5.1 + 2, x * 0.01)) * fr; // broad bulges; some beds undercut into roofs
        d = Math.max(0, d - 1.0) * (0.35 + 0.65 * smooth(0, 0.9, h)); // ragged lip
        d += 7.5 * smooth(0.36, 0.8, nz(x * 0.012 + 3, 0.7 + h * 0.006)) * (0.75 + 0.25 * nz(x * 0.06, h * 0.1)); // buttresses and bays
        d *= 1 - 0.75 * clean;
        const ft = smooth(0.66, 1, tv);
        // the foot flares out as talus and runs into the ridge slope
        return d * (1 - smooth(0.66, 0.97, tv)) - Math.min(9, 1.5 + 0.18 * hv) * Math.pow(ft, 1.4);
      };
      const jit = (x, h) => vnoise(x * 0.83 + 0.3, h * 0.71 + 5); // small faceting so the rock is not smooth
      const FP = [],
        FC = [],
        FI = [],
        TP = [],
        TC = [],
        TI = [];
      let cols = 0;
      for (const [a, b, isFar] of [...vis, ...far.map(([a2, b2]) => [a2, b2, true])]) {
        const base0 = FP.length / 3,
          tb0 = TP.length / 3,
          NR = isFar ? 26 : 44,
          BACKR = isFar ? -88 : WALL.back;
        let nx = 0;
        for (let x = a; x <= b + 0.01; x += isFar ? 5 : Math.abs(x) < 450 ? 1.5 : 2.5, nx++) {
          const rz = rimZ(x),
            zf = rz - FRONT,
            yTop = isFar ? cliffTop(x, zf) : wallTop(x, zf),
            yFoot = (isFar ? gridH(x, zf - 2.5) : api.sampleH(x, zf - 2.5)) - 2.5,
            hv = Math.max(yTop - (yFoot + 2.5), 4); // (the bare ground: under the ramp gridH would give the apron)
          const rampK = isFar ? 0 : smooth(70, 30, Math.abs(x)); // by the ramp the top of the face stays clean (rock below the apron is as rough as anywhere)
          color(x, yFoot, zf - 3, 1, cg); // the ground colour at the foot: the face fades into it
          let dPrev = 0,
            fzTop = zf;
          for (let j = 0; j <= NR; j++) {
            const f = j / NR;
            let y = lerp(yTop, yFoot, f);
            const h0 = yTop - y;
            if (j > 0 && j < NR) y += ((0.35 * (yTop - yFoot)) / NR) * jit(x * 1.3, h0);
            const h = yTop - y,
              tv = clamp(h / hv, 0, 1),
              clean = rampK * smooth(16, 11, h),
              d0 = Dm(x, h, tv, hv, clean) + (j > 0 && j < NR ? 0.35 * jit(x, h) * (1 - clean) : 0);
            // (by launch the 10 m ground grid behind the lip slopes down from ~12 m back: the rock never cuts back behind it)
            const d = isFar ? d0 : Math.min(d0, 10 - 10 * tv);
            let fz = zf + d;
            if (!isFar && Math.abs(x) < RAMP.wF + 2) {
              const drop = rampY(RAMP.zE) - y;
              if (drop > -0.5) {
                const u = clamp((-0.86 + Math.sqrt(0.7396 + 4 * APRON_C * Math.max(0, drop))) / (2 * APRON_C), 0, APRON + 4);
                fz = Math.max(fz, RAMP.zE - u + 0.6);
              }
            } // (under the apron: the rock stays behind it, the owner)
            if (j === 0) fzTop = fz;
            FP.push(x, y, fz);
            const L = Math.floor(Math.max(0, h + 2.2 * vnoise(x * 0.011 + 4, 2.3)) / 2.6),
              band = nz(L * 3.7 + 1, 5.5 + Math.floor(x / 7) * 0.37),
              under = j > 0 ? clamp((d - dPrev) / 1.2, 0, 1) : 0;
            dPrev = d;
            const ao = (1 - 0.22 * clamp(d / 4, 0, 1)) * (1 - 0.4 * under); // recesses, and the shade under each overhang
            cc.copy(band < 0.33 ? cA : band < 0.66 ? cB : cC)
              .lerp(cD, 0.45 * nz(x * 0.03 + L, 9))
              .multiplyScalar((0.82 + 0.36 * nz(x * 0.4, h * 0.8)) * ao);
            cc.lerp(cScar, 0.3 * smooth(0.64, 0.8, nz(x * 0.05 + 4, h * 0.07)) * (1 - smooth(0.5, 0.75, tv))); // pale fresh breaks where rock has fallen away
            cc.multiplyScalar(1 - 0.38 * smooth(0.58, 0.82, nz(x * 0.45 + 2, h * 0.012 + 1))); // dark water streaks running down from the lip
            // moss and dirt toward the foot, a little growth on the lip
            cc.lerp(cMoss, 0.45 * smooth(0.45, 1, tv) * (0.5 + 0.5 * nz(x * 0.1, 3))).lerp(cTop, 0.25 * smooth(0.5, 0, h) * nz(x * 0.2, 1));
            // vertical growth streaks lift the face out of flat grey
            cc.lerp(cMoss, 0.4 * smooth(0.55, 0.85, nz(x * 0.33, 3.1 + h * 0.02))).multiplyScalar(1.12);
            cc.lerp(cg, 0.85 * smooth(0.72, 1, tv)).lerp(cg, 0.2 * (1 - tv) * nz(x * 0.15, h * 0.3)); // the talus takes on the colour of the slope it runs into
            FC.push(cc.r, cc.g, cc.b);
          }
          for (let r2 = 0; r2 < 5; r2++) {
            // flat plateau strip behind the lip (the cliff-top ground); its front edge follows the ragged lip
            const zz = lerp(fzTop, zf + (FRONT - BACKR), r2 / 4),
              yy = isFar ? cliffTop(x, zz) : wallTop(x, zz);
            TP.push(x, yy + 0.02, zz);
            if (isFar) {
              color(x, yy, zz, 1, cc);
              cc.multiplyScalar(0.9 + 0.2 * nz(x * 0.05, zz * 0.05));
            } else cc.copy(cTop).multiplyScalar(0.8 + 0.4 * nz(x * 0.05, zz * 0.05));
            TC.push(cc.r, cc.g, cc.b);
          }
        }
        for (let c = 0; c < nx - 1; c++) {
          for (let j = 0; j < NR; j++) {
            const p0 = base0 / 1 + (c * (NR + 1) + j),
              p1 = p0 + 1,
              p2 = p0 + (NR + 1),
              p3 = p2 + 1;
            FI.push(p0, p1, p2, p1, p3, p2);
          }
          for (let r2 = 0; r2 < 4; r2++) {
            const q0 = tb0 + c * 5 + r2,
              q1 = q0 + 1,
              q2 = q0 + 5,
              q3 = q2 + 1;
            TI.push(q0, q2, q1, q1, q2, q3);
          }
        }
      }
      const mk = (P, C, I, side) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
        g.setIndex(I);
        g.computeVertexNormals();
        return add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side })), true, true);
      };
      mk(FP, FC, FI, THREE.DoubleSide);
      mk(TP, TC, TI, THREE.DoubleSide);
      // boulders at the foot and on the ledges
      const wr = U.makeRand(77),
        BP = [],
        BC = [],
        q = new THREE.Quaternion(),
        m4 = new THREE.Matrix4(),
        v3 = new THREE.Vector3(),
        sc = new THREE.Vector3(),
        eu = new THREE.Euler();
      for (const [a, b] of vis)
        for (let x = a; x < b; x += 5 + wr() * 6) {
          const zf = rimZ(x) - FRONT - 2 - wr() * 12,
            rad = 0.7 + Math.pow(wr(), 2) * 3.4; // (bigger blocks under the taller face)
          if (Math.abs(x) < RAMP.wF + 6) {
            wr();
            wr();
            wr();
            wr();
            wr();
            wr();
            wr();
            wr();
            continue;
          } // (none under the apron; the draws keep the rest where they were)
          const g = new THREE.IcosahedronGeometry(1, 0);
          eu.set(wr() * 6, wr() * 6, wr() * 6);
          sc.set(rad * (0.8 + wr() * 0.5), rad * (0.55 + wr() * 0.4), rad * (0.8 + wr() * 0.5));
          g.applyMatrix4(m4.compose(v3.set(x, gridH(x, zf) + rad * 0.15, zf), q.setFromEuler(eu), sc));
          const ng = g.toNonIndexed();
          ng.computeVertexNormals();
          const pa = ng.attributes.position.array,
            tone = 0.8 + wr() * 0.35,
            tint = wr() < 0.5 ? cB : cA;
          for (let i = 0; i < pa.length; i += 3) {
            BP.push(pa[i], pa[i + 1], pa[i + 2]);
            cc.copy(tint).multiplyScalar(tone);
            BC.push(cc.r, cc.g, cc.b);
          }
        }
      for (const [a, b] of vis)
        for (let x = a; x < b; x += 7 + wr() * 9) {
          // scattered rock debris thinning out down the slope, tying the face into the ridge
          const zf = rimZ(x) - FRONT - 8 - Math.pow(wr(), 1.6) * 70,
            rad = 0.35 + Math.pow(wr(), 3) * 1.4;
          if (Math.abs(x) < RAMP.wF + 6 && zf > RAMP.zE - APRON - 10) {
            wr();
            wr();
            wr();
            wr();
            wr();
            wr();
            wr();
            continue;
          }
          const g = new THREE.IcosahedronGeometry(1, 0);
          eu.set(wr() * 6, wr() * 6, wr() * 6);
          sc.set(rad * (0.8 + wr() * 0.5), rad * (0.55 + wr() * 0.4), rad * (0.8 + wr() * 0.5));
          g.applyMatrix4(m4.compose(v3.set(x, gridH(x, zf) + rad * 0.1, zf), q.setFromEuler(eu), sc));
          const ng = g.toNonIndexed();
          ng.computeVertexNormals();
          const pa = ng.attributes.position.array,
            tone = 0.75 + wr() * 0.3;
          color(x, 0, zf, 1, cg);
          for (let i = 0; i < pa.length; i += 3) {
            BP.push(pa[i], pa[i + 1], pa[i + 2]);
            cc.copy(cB).lerp(cg, 0.35).multiplyScalar(tone);
            BC.push(cc.r, cc.g, cc.b);
          }
        }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.Float32BufferAttribute(BP, 3));
      bg.setAttribute('color', new THREE.Float32BufferAttribute(BC, 3));
      bg.computeVertexNormals();
      add(new THREE.Mesh(bg, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })), true, true);
      // colliders
      for (let x0 = -1650; x0 < 1650; x0 += 14) {
        const xc = x0 + 7;
        if (Math.abs(xc - GAPX) < 112 || faceK(xc) < 0.5) continue;
        const rz = rimZ(xc),
          sl = (rimZ(xc + 4) - rimZ(xc - 4)) / 8,
          th = -Math.atan(sl),
          depth = 24 + FRONT,
          hw = 9.5,
          hd = depth / 2,
          zc = rz + (24 - FRONT) / 2,
          top = crestY(xc) - 0.1;
        const cs = Math.cos(th),
          sn = Math.sin(th);
        let lo = 1e9;
        for (const sx of [-1, 0, 1]) lo = Math.min(lo, gridH(xc + sx * hw * cs - (hd + 3) * sn, zc - sx * hw * sn - (hd + 3) * cs));
        const y0 = lo - 3;
        if (Math.abs(xc) < 40) {
          // square-on wedge under the ramp: clearance measured against the sloped top
          const cx = xc,
            hx = hw;
          api.addObstacle({
            x: xc,
            z: zc,
            r: Math.hypot(hw, hd) + 1,
            y0,
            y1: PADY + 8,
            kind: 'cliff',
            fn: p => {
              const lx = Math.max(0, Math.abs(p.x - cx) - hx),
                zz = clamp(p.z, RZ0 - WALL.front, RZ0 - WALL.back),
                dz = Math.abs(p.z - zz),
                dy = p.y - wallTop(clamp(p.x, cx - hx, cx + hx), zz);
              return lx > 0 || dz > 0 || dy > 0 ? Math.hypot(lx, dz, Math.max(dy, 0)) : dy;
            }
          });
        } else addBox(xc, zc, hw, hd, y0, top, th, 'cliff');
      }
    }
    const box = (x, z, w, h, d, label, rot, hex) => {
      const g = gridH(x, z),
        m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(hex || 0xb9b5ad));
      m.position.set(x, g + h / 2 - 0.5, z);
      m.rotation.y = rot || 0;
      add(m, true, true);
      addBox(x, z, w / 2, d / 2, g - 2, g + h, rot || 0, label);
    };
    buildLaunchSite(api, mat, box); // the flight park office, set-up field, fences and paraglider slope (was a big plain lodge at x -88)
    // (the old 'shop annex' box at x -136 is gone: the launch site's containers and shop stand there now)
    {
      // Covenant College, on the brow 6 miles north-east: Carter Hall (the long white "castle on the mountain" with its towers) and the campus behind it
      const cx = X_COV,
        cz = rimZ(cx) + 140,
        stone = 0xe9e4d8,
        roofC = 0x7a3a2c;
      box(cx, cz, 150, 18, 26, 'Carter Hall', 0, stone);
      for (const dx of [-75, -25, 25, 75]) {
        box(cx + dx, cz, 12, 30, 12, 'Carter Hall tower', 0, stone);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(8.5, 9, 4), mat(roofC));
        cap.rotation.y = Math.PI / 4;
        cap.position.set(cx + dx, gridH(cx + dx, cz) + 34, cz);
        add(cap, true);
      }
      [
        [-140, 120, 60, 12, 30],
        [10, 150, 70, 14, 34],
        [150, 110, 50, 12, 28],
        [-60, 240, 80, 10, 30],
        [110, 260, 46, 16, 46],
        [-190, 300, 40, 9, 24]
      ].forEach(([dx, dz, w, h, d], i) => box(cx + dx, cz + dz, w, h, d, 'Covenant College', 0, i % 2 ? 0xd8cbb4 : 0xc9b79b));
      const ch = new THREE.Mesh(new THREE.ConeGeometry(4, 22, 6), mat(0xf2f0ea));
      ch.position.set(cx + 110, gridH(cx + 110, cz + 260) + 27, cz + 260);
      add(ch, true); // the chapel spire
    }
    {
      // Point Park on the northern tip: the stone gate and the tall granite column of the peace memorial at the point
      const px = X_END,
        pz = rimZ(px) + 170,
        g = gridH(px, pz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(9, 11, 6, 16), mat(0xbdb8ad));
      base.position.set(px, g + 3, pz);
      add(base, true);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 28, 14), mat(0xd3cfc6));
      col.position.set(px, g + 20, pz);
      add(col, true);
      const top = new THREE.Mesh(new THREE.SphereGeometry(3, 10, 8), mat(0xc2bdb2));
      top.position.set(px, g + 35, pz);
      add(top, true);
      addBox(px, pz, 6, 6, g - 2, g + 36, 0, 'peace memorial');
      box(px - 40, pz + 420, 30, 9, 10, 'Point Park gate', 0, 0xa9a196);
    }
    // the flight park round the LZ, the creek, Creek Rd and New England Rd (lookout-lz.js; was one hangar and a lane)
    LZL.build({ THREE, add, addBox: api.addBox, gridH, lzXZ, TH, mat, LZY });

    // Houses: top of the ridge, slope/foothills, Burkhalter Gap Rd, Sand Mountain side of the LZ, resort cabins.
    const all = [],
      mk = (x, z, rot, wood, big) => {
        const y = gridH(x, z);
        if (all.some(h => Math.hypot(h.x - x, h.z - z) < 24)) return false;
        all.push({ x, y, z, w: (big ? 10 : 8) + rand() * 5, d: (big ? 11 : 9) + rand() * 6, h: 5 + rand() * 3, rot, wood });
        return true;
      };
    let n = 0;
    for (let k = 0; k < 900 && n < 120; k++) {
      // brow, both sides of Scenic Hwy
      const x = lerp(-1650, 1650, rand());
      if (x > -190 && x < 120) continue;
      const z = roadZ0(x) + (rand() < 0.6 ? -(20 + rand() * 75) : 18 + rand() * 90);
      if (api.slopeAt(x, z) < 0.2 && mk(x, z, Math.atan2(10, rimZ(x + 5) - rimZ(x - 5)), rand() < 0.4, true)) n++;
    }
    // no houses on the brow by launch or left of the office (the draws above are kept, so the rest stay where they were)
    for (let i = all.length - 1; i >= 0; i--) {
      const h = all[i];
      if (h.x > -480 && h.x < 330 && h.z < roadZ0(h.x) + 110) all.splice(i, 1);
    }
    for (const h of all) h.brow = true; // (re-laid below, after every seeded draw)
    LAUNCH_HOUSES = all;
    n = 0;
    for (let k = 0; k < 1500 && n < 45; k++) {
      // down the ridge to the LZ
      const x = lerp(-1650, 1650, rand()),
        z = rimZ(x) - lerp(120, 1400, rand());
      const [hu, hv] = lzUV(x, z);
      if (
        api.slopeAt(x, z) < 0.3 &&
        lzM(x, z) > 1.9 &&
        !(Math.abs(hu) < 440 && hv > halfW(hu) - 5 && hv < halfW(hu) + 70) &&
        Math.abs(x - BG.byZ(z).x) > 16 &&
        mk(x, z, rand() * 3.1, rand() < 0.5, false)
      )
        n++;
    }
    for (let s = 40; s < BG_LEN0 - 40; s += 85) {
      // along Burkhalter Gap Rd
      const p = BG.atS(s),
        side = rand() < 0.5 ? -1 : 1,
        off = 16 + rand() * 30;
      const x = p.x - p.tz * side * off,
        z = p.z + p.tx * side * off;
      if (api.slopeAt(x, z) < 0.35) mk(x, z, Math.atan2(p.tx, p.tz), rand() < 0.5, false);
    }
    for (let u = -300; u < 310; u += 38) {
      // Sand Mountain side of the LZ
      const q = lzXZ(u + rand() * 10, -(halfW(u) + 38 + rand() * 45));
      mk(q.x, q.z, Math.atan2(LX, LZv), rand() < 0.4, false);
    }

    // Roads: Scenic Hwy, Burkhalter Gap Rd, and a lane along the Sand Mountain side of the LZ.
    const ribbon = (pts, w, hex) => {
      const pos = [],
        idx = [];
      pts.forEach((p, i) => {
        pos.push(
          p.x - (p.nx * w) / 2,
          gridH(p.x - (p.nx * w) / 2, p.z - (p.nz * w) / 2) + 0.35,
          p.z - (p.nz * w) / 2,
          p.x + (p.nx * w) / 2,
          gridH(p.x + (p.nx * w) / 2, p.z + (p.nz * w) / 2) + 0.35,
          p.z + (p.nz * w) / 2
        );
        if (i) {
          const a = (i - 1) * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      add(new THREE.Mesh(g, mat(hex, { side: THREE.DoubleSide })), false, true);
    };
    const hw = [],
      bg = [],
      lane = [];
    for (let i = 0; i <= 170; i++) {
      const x = -1700 + (3400 * i) / 170;
      hw.push({ x, z: roadZ(x), nx: 0, nz: 1 });
    }
    for (let s = 0; s <= BG.length; s += 7) {
      const p = BG.atS(s);
      bg.push({ x: p.x, z: p.z, nx: -p.tz, nz: p.tx });
    }
    ribbon(hw, 7, 0x4d4f53);
    ribbon(bg, 6, 0x5a5a5c); // (the LZ lane is Creek Rd now, lookout-lz.js)

    /* ---- The country beyond the flying site  ---- */
    const H = api.sampleH; // the drawn ground (the 40 m ridge strip and the far terrain are coarser than the exact height)
    const farRibbon = (pts, w, hex, lift) => {
      // a road on the coarse ground: sits a little higher, drawn over the terrain
      if (pts.length < 2) return;
      const pos = [],
        idx = [];
      pts.forEach((p, i) => {
        const ax = p.x - (p.nx * w) / 2,
          az = p.z - (p.nz * w) / 2,
          bx = p.x + (p.nx * w) / 2,
          bz = p.z + (p.nz * w) / 2,
          y = Math.max(H(ax, az), H(bx, bz), H(p.x, p.z)) + lift;
        pos.push(ax, y, az, bx, y, bz);
        if (i) {
          const a = (i - 1) * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      add(
        new THREE.Mesh(g, mat(hex, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })),
        false,
        true
      );
    };
    const withNormals = pts =>
      pts.map((p, i) => {
        const a = pts[Math.max(0, i - 1)],
          b = pts[Math.min(pts.length - 1, i + 1)],
          dx = b.x - a.x,
          dz = b.z - a.z,
          l = Math.hypot(dx, dz) || 1;
        return { x: p.x, z: p.z, nx: -dz / l, nz: dx / l };
      });
    {
      // Burkhalter Gap Rd's long run down the valley is also drawn on the coarse far ground, so it never sinks under it
      const far = [];
      for (let q = 0; q <= BG.length; q += 10) {
        const p = BG.atS(q);
        if (p.x < -2200) far.push(p);
      }
      if (far.length > 1) farRibbon(withNormals(far.map(p => ({ x: p.x, z: p.z }))), 6, 0x5a5a5c, 1.5);
    }
    // Scenic Hwy carries on along the brow the length of the mountain (it leaves the brow where Cloudland Canyon cuts in), with houses along it.
    {
      let run = [],
        n2 = 0;
      const flush = () => {
        farRibbon(withNormals(run), 7, 0x4d4f53, 1.2);
        run = [];
      };
      for (let x = OX(-12000); x <= X_END - 150; x += 30) {
        if (Math.abs(x) < 1690) {
          if (run.length) flush();
          continue;
        }
        const z = roadZ(x),
          y = H(x, z);
        if (y < crestY(x) - 70) {
          if (run.length) flush();
          continue;
        } // (the canyon)
        run.push({ x, z });
        if (rand() < 0.22 && n2 < 260) {
          const side = rand() < 0.5 ? -1 : 1,
            hz = z + side * (18 + rand() * 50);
          if (api.slopeAt(x, hz) < 0.25 && H(x, hz) > crestY(x) - 70 && mk(x + rand() * 10, hz, rand() * 0.3, rand() < 0.4, true)) n2++;
        }
      }
      if (run.length) flush();
    }
    // I-59 down Lookout Valley and I-24 on to Chattanooga, traced from the satellite land cover (real [a, c]).
    {
      const I59 = [
        [-16500, -350],
        [-14500, -2250],
        [-12500, -3000],
        [-9000, -3875],
        [-6500, -4000],
        [-4000, -4125],
        [-1500, -4075],
        [250, -3950],
        [1500, -4875],
        [2250, -5125],
        [4250, -4675],
        [7000, -4375],
        [7500, -3000],
        [8500, -2200],
        [9500, -2000],
        [11000, -1625]
      ];
      const path = U.makePath(
          I59.map(([a, c]) => [a, c]),
          40
        ),
        pts = [];
      for (let q = 0; q <= path.length; q += 40) {
        const p = path.atS(q),
          x = xOfA(p.x);
        if (x < OX(-11900) || x > OX(17400)) continue;
        pts.push({ x, z: gameZ(p.x, p.z) });
      }
      const P = withNormals(pts);
      farRibbon(P, 24, 0x5b5c5f, 1.5);
      farRibbon(
        P.map(p => ({ x: p.x, z: p.z, nx: p.nx, nz: p.nz })),
        2,
        0xd8d4c4,
        1.7
      ); // the median
    }
    // Towns, neighbourhoods and farmsteads where the land cover is built up (Trenton, the Lookout Valley farms, homes on the plateau).
    {
      const cv = [0, 0, 0, 0];
      let nB = 0;
      for (let k = 0; k < 60000 && nB < 650; k++) {
        const p0 = OLD(lerp(-11800, 15200, rand()), lerp(-6500, 3200, rand())),
          x = p0.x,
          z = p0.z;
        if (handMask(x, rimZ(x) - z) > 0.2 || lzM(x, z) < 3) continue;
        coverAt(x, z, cv);
        if (cv[2] < 0.55 || api.slopeAt(x, z) > 0.3) continue;
        if (mk(x, z, rand() * 3.14, rand() < 0.35, rand() < 0.5)) nB++;
      }
    }
    // Sand Mountain: chicken houses (long, low, pale tin-roofed barns, the hallmark of the mountain) and farmhouses in its fields, a road
    // along the top, the radio masts at its north end.
    {
      const sandZ = x => {
        const a = aOf(x),
          cb = browC(a),
          sc = sandC(a);
        return rimZ(x) - SAND_K * (cb - sc);
      }; // its brow
      const cv = [0, 0, 0, 0],
        barns = [];
      for (let k = 0; k < 4000 && barns.length < 170; k++) {
        const x = lerp(OX(-11800), OX(9000), rand()),
          z = sandZ(x) - 300 - rand() * 7000;
        if (z < -16500) continue;
        coverAt(x, z, cv);
        if (cv[1] < 0.8 || api.slopeAt(x, z) > 0.12) continue;
        const rot = rand() * Math.PI,
          n = 2 + Math.floor(rand() * 4),
          L = 120 + rand() * 40,
          c = Math.cos(rot),
          sn = Math.sin(rot);
        let fits = true;
        for (let i = 0; i < n && fits; i++) {
          const off = (i - (n - 1) / 2) * 30;
          if (H(x + c * off, z - sn * off) < H(x, z) - 6 || barns.some(b => Math.hypot(b.x - x, b.z - z) < 260)) fits = false;
        }
        if (!fits) continue;
        for (let i = 0; i < n; i++) {
          const off = (i - (n - 1) / 2) * 30,
            bx = x + c * off,
            bz = z - sn * off;
          barns.push({ x: bx, z: bz, y: H(bx, bz), L, rot });
        }
        mk(x + c * (n * 15 + 40), z - sn * (n * 15 + 40), rot, rand() < 0.5, true); // the farmhouse
      }
      if (barns.length) {
        const bodyG = new THREE.BoxGeometry(1, 1, 1);
        bodyG.translate(0, 0.5, 0);
        const roofG = new THREE.CylinderGeometry(0.5, 0.5, 1, 3, 1);
        roofG.rotateX(Math.PI / 2);
        roofG.rotateZ(Math.PI);
        roofG.scale(1 / 0.866, 0.42, 1);
        roofG.translate(0, 1.1, 0); // a low tin roof
        const bm = new THREE.InstancedMesh(bodyG, mat(0xe8e6de), barns.length),
          rm = new THREE.InstancedMesh(roofG, mat(0xc9ccc9), barns.length);
        const m4 = new THREE.Matrix4(),
          q = new THREE.Quaternion(),
          up = new THREE.Vector3(0, 1, 0),
          v = new THREE.Vector3(),
          sc = new THREE.Vector3();
        barns.forEach((b, i) => {
          q.setFromAxisAngle(up, b.rot);
          bm.setMatrixAt(i, m4.compose(v.set(b.x, b.y - 0.5, b.z), q, sc.set(13, 3.2, b.L)));
          rm.setMatrixAt(i, m4.compose(v.set(b.x, b.y - 0.5, b.z), q, sc.set(13.6, 3.2, b.L + 1)));
          addBox(b.x, b.z, 6.5, b.L / 2, b.y - 2, b.y + 5, b.rot, 'chicken house');
        });
        bm.frustumCulled = rm.frustumCulled = false;
        add(bm, true, true);
        add(rm, true, true);
      }
      // the road along the top of the mountain, about a mile back from its brow
      const top = [];
      for (let x = OX(-11900); x <= OX(9000); x += 40) top.push({ x, z: sandZ(x) - 1600 - 250 * Math.sin(x / 1900) });
      farRibbon(withNormals(top), 6, 0x55565a, 1.2);
      // GA-136 climbs from I-59 at Trenton up the face onto the mountain
      const t0 = xOfA(-4000),
        climb = [];
      for (let k = 0; k <= 60; k++) {
        const f = k / 60,
          x = t0 - 600 * Math.sin(f * 3) - 200 * f,
          z = lerp(gameZ(-4000, -4125), sandZ(t0) - 1600, f);
        climb.push({ x, z });
      }
      farRibbon(withNormals(climb), 6, 0x55565a, 1.2);
      // radio masts on the brow at the north end, red and white
      for (const [x, hm] of [
        [OX(3600), 150],
        [OX(4300), 120],
        [OX(5200), 170]
      ]) {
        const z = sandZ(x) - 120,
          g = H(x, z),
          seg = 6;
        for (let i = 0; i < seg; i++) {
          const m = new THREE.Mesh(new THREE.CylinderGeometry(0.9 - i * 0.1, 1.2 - i * 0.1, hm / seg, 4), mat(i % 2 ? 0xf2f2f2 : 0xc8322a));
          m.position.set(x, g + ((i + 0.5) * hm) / seg, z);
          add(m, true);
        }
        addBox(x, z, 2, 2, g - 2, g + hm, 0, 'radio mast');
      }
    }
    const thermHouses = all.slice(); // (the house-clump thermals keep their old sources)
    {
      // ("more trees and less houses on top of lookout. The houses should be individuals on the cliff side of the road and
      // bigger and should be groups of houses on the non cliff side and smaller. Much more trees than houses"): the brow houses are re-laid
      // from their own seed: one big house now and then between the brow and the road, small clusters of 3-5 back from the road.
      for (let i = all.length - 1; i >= 0; i--) if (all[i].brow) all.splice(i, 1);
      const hr = U.makeRand(5151),
        clear = (x, z, d) => all.every(h => Math.hypot(h.x - x, h.z - z) > d);
      const put = (x, z, big) => {
        if (api.slopeAt(x, z) > 0.2 || !clear(x, z, big ? 26 : 13)) return false;
        all.push({
          x,
          y: gridH(x, z),
          z,
          w: big ? 13 + hr() * 5 : 6 + hr() * 2.5,
          d: big ? 14 + hr() * 5 : 7 + hr() * 2.5,
          h: big ? 6.5 + hr() * 2.5 : 4 + hr() * 1.5,
          rot: Math.atan2(10, rimZ(x + 5) - rimZ(x - 5)) + (big ? 0 : (hr() - 0.5) * 0.5),
          wood: hr() < 0.4
        });
        return true;
      };
      const skip = x => x > -480 && x < 330; // the launch stretch: woods only
      for (let x = -1650 + hr() * 120; x < 1650; x += 150 + hr() * 170) {
        // cliff side: single big houses, where the road leaves room
        if (skip(x)) continue;
        const room = roadZ(x) - rimZ(x);
        if (room < 40) continue;
        put(x, rimZ(x) + 14 + hr() * (room - 32), true);
      }
      for (let x = -1650 + hr() * 200; x < 1650; x += 260 + hr() * 260) {
        // the other side: small clusters
        if (skip(x)) continue;
        const cz = roadZ(x) + 26 + hr() * 50,
          n = 3 + Math.floor(hr() * 3);
        for (let k = 0, m = 0; k < 12 && m < n; k++) if (put(x + (hr() - 0.5) * 44, cz + (hr() - 0.5) * 30, false)) m++;
      }
    }
    if (RD) {
      // real buildings (MAP DEV): inside the test box the seeded and brow houses give way to Overture footprints (ODbL, OpenStreetMap)
      const inBox = h => {
        frame(h.x, h.z, _fr2);
        return rdW(_fr2[0], _fr2[1]) > 0.5;
      };
      for (let i = all.length - 1; i >= 0; i--) if (inBox(all[i])) all.splice(i, 1);
      const cab = cabins().list;
      for (const [a, c, w, d, rot, hh] of RDS.flatMap(S => S.D.bld)) {
        if (rdW(a, c) <= 0.5) continue;
        const p = realToGame(a, c),
          q = realToGame(a + Math.cos(rot) * 10, c + Math.sin(rot) * 10);
        const [hu, hv] = lzUV(p.x, p.z);
        if (LZL.zoneK(hu, hv) > 0.2) continue; // the LZ keeps the layout from the owner's photo
        if (cab.some(k => Math.hypot(k.x - p.x, k.z - p.z) < 14)) continue; // the cabins along Burkhalter Gap Rd stay as placed
        // Carter Hall's campus and Point Park keep their hand-built landmarks
        if (Math.hypot(p.x - X_COV, p.z - rimZ(X_COV) - 200) < 330 || Math.hypot(p.x - X_END, p.z - rimZ(X_END) - 300) < 350) continue;
        const r = rimZ(p.x) - p.z;
        if (r > -40 && r < 75 && Math.abs(p.x) < 1900 && nearK(p.x) > 0.5) continue; // the brow by launch stays clear
        all.push({
          x: p.x,
          y: gridH(p.x, p.z),
          z: p.z,
          w,
          d,
          h: hh,
          rot: -Math.atan2(q.z - p.z, q.x - p.x),
          wood: (Math.abs(a * 7 + c * 3) | 0) % 5 === 0,
          real: true
        });
      }
    }
    {
      // the LZ area's houses come from the photo (lookout-lz.js): the seeded ones that fell there are taken out, after every draw
      for (let i = all.length - 1; i >= 0; i--) {
        const [hu, hv] = lzUV(all[i].x, all[i].z);
        if (LZL.zoneK(hu, hv) > 0.2) all.splice(i, 1);
      }
      for (const h of LZL.houses(lzXZ, TH, gridH)) all.push(h);
    }
    {
      // the cabins, tiny homes and treehouses along Burkhalter Gap Rd (cabins() above); treehouses stand on a trunk 3.5 m up
      const trunk = mat(0x5a4432);
      for (const c of cabins().list) {
        const y = gridH(c.x, c.z),
          lift = c.kind === 'h' ? 3.5 : 0;
        all.push({
          x: c.x,
          y: y + lift,
          z: c.z,
          rot: c.rot,
          wood: c.kind !== 't',
          w: c.kind === 't' ? 3.2 : c.kind === 'h' ? 5 : 8 + ((c.x * 7) % 3),
          d: c.kind === 't' ? 7 : c.kind === 'h' ? 5 : 9,
          h: c.kind === 't' ? 3 : 3.8
        });
        if (lift) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, lift + 1, 1.2), trunk);
          m.position.set(c.x, y + lift / 2 - 0.5, c.z);
          add(m, true);
        }
      }
    }
    for (let i = all.length - 1; i >= 0; i--) {
      //  no house may sit on a road: New England Rd, Creek Rd and Burkhalter Gap Rd (after every draw, so the rest stay put)
      const h = all[i],
        r = Math.hypot(h.w, h.d) / 2 + 1,
        [hu, hv] = lzUV(h.x, h.z);
      if (roadDist(h.x, h.z)[0] < 3 + r || LZL.roadNear(hu, hv, r)) all.splice(i, 1);
    }
    api.chalets(all, 0x4a4a4e);
    if (RDS.some(S => S.D.pow && S.D.pow.length)) {
      // power lines (MAP DEV, Overture / OpenStreetMap; none since: "Remove powrlines"): wires on poles, a pole every ~110 m (transmission)
      // or ~55 m (distribution)
      const poleMat = new THREE.MeshLambertMaterial({ color: lin(0x6b5a46) }),
        steel = new THREE.MeshLambertMaterial({ color: lin(0x8a8f96) }),
        poles = [];
      for (const ln of RDS.flatMap(S => S.D.pow || [])) {
        const big = ln.k === 'power_line',
          gap = big ? 110 : 55,
          ph = big ? 22 : 11,
          P = ln.p,
          pts = [];
        let next = 0; // distance along the line to the next pole, carried across the line's own vertices
        for (let i = 0; i < P.length - 2; i += 2) {
          const a0 = P[i],
            c0 = P[i + 1],
            a1 = P[i + 2],
            c1 = P[i + 3],
            L = Math.hypot(a1 - a0, c1 - c0);
          for (; next < L; next += gap) pts.push([lerp(a0, a1, next / L), lerp(c0, c1, next / L)]);
          next -= L;
        }
        pts.push([P[P.length - 2], P[P.length - 1]]);
        const anchors = [];
        for (const [a, c] of pts) {
          if (rdW(a, c) <= 0.2) {
            if (anchors.length > 1) {
              addWire(anchors, big);
            }
            anchors.length = 0;
            continue;
          }
          const g = realToGame(a, c),
            y = gridH(g.x, g.z);
          anchors.push({ x: g.x, y: y + ph, z: g.z });
          poles.push([g.x, y, g.z, ph, big]);
        }
        if (anchors.length > 1) addWire(anchors, big);
      }
      function addWire(anchors, big) {
        api.addCable({
          anchors: anchors.slice(),
          sags: anchors.map(() => 0.025),
          offsets: big ? [-3.2, 0, 3.2] : [0],
          minClear: 5,
          cabins: [],
          cabin: { color: 0x888888, w: 1, h: 1, d: 1, hang: 1 },
          mode: 'loop',
          speed: 0
        });
      }
      const geo = new THREE.CylinderGeometry(0.18, 0.28, 1, 5);
      geo.translate(0, 0.5, 0);
      const im = new THREE.InstancedMesh(geo, poleMat, poles.length),
        arm = new THREE.InstancedMesh(new THREE.BoxGeometry(8, 0.3, 0.3), steel, poles.length);
      const m4 = new THREE.Matrix4();
      poles.forEach(([x, y, z, h, big], i) => {
        m4.makeScale(big ? 2.2 : 1, h, big ? 2.2 : 1).setPosition(x, y - 0.5, z);
        im.setMatrixAt(i, m4);
        m4.makeScale(big ? 1 : 0.35, 1, 1).setPosition(x, y + h - 0.6, z);
        arm.setMatrixAt(i, m4);
      });
      im.frustumCulled = arm.frustumCulled = false;
      add(im, true);
      add(arm);
    }
    // Bluffs: the pale sandstone cap rock along the whole west brow of Lookout (beyond the hand-built cliff) and along Sand Mountain's brow.
    // A band of rock where the ground breaks over, so both ridges read as clean lines from far away.
    {
      const P = [],
        Cc = [],
        I = [],
        cA2 = lin(0xa69a7c),
        cB2 = lin(0x7c7462),
        c3 = new THREE.Color();
      const band = (pts, dirS) => {
        // pts: [{x, z, nx, nz}] along the brow, (nx, nz) pointing out over the drop
        let prev = -1;
        for (const p of pts) {
          const yTop = Math.max(H(p.x - p.nx * 10, p.z - p.nz * 10), H(p.x, p.z)) + 0.8,
            yLow = H(p.x + p.nx * 45, p.z + p.nz * 45);
          if (yTop - yLow < 16 || yTop < 330) {
            prev = -1;
            continue;
          }
          const ht = Math.min(22, (yTop - yLow) * 0.5),
            b0 = P.length / 3,
            t = vnoise(p.x * 0.01, p.z * 0.01) * 0.5 + 0.5;
          for (let j = 0; j <= 3; j++) {
            const f = j / 3,
              o = 2 + f * 4 + 2 * vnoise(p.x * 0.05 + j, p.z * 0.05);
            P.push(p.x + p.nx * o, yTop - f * ht, p.z + p.nz * o);
            c3.copy(j % 2 ? cB2 : cA2).multiplyScalar(0.85 + 0.25 * t - 0.12 * f);
            Cc.push(c3.r, c3.g, c3.b);
          }
          if (prev >= 0) for (let j = 0; j < 3; j++) I.push(prev + j, b0 + j, prev + j + 1, prev + j + 1, b0 + j, b0 + j + 1);
          prev = b0;
        }
      };
      // (the Lookout brow now has its cut-in rock face, see cliffK; the old pale bluff band is only drawn on Sand Mountain)
      const Sb = [];
      for (let x = OX(-12000); x <= OX(6500); x += 15) {
        const a = aOf(x),
          sz = rimZ(x) - SAND_K * (browC(a) - sandC(a)),
          sz2 = (() => {
            const a2 = aOf(x + 5),
              a1 = aOf(x - 5);
            return rimZ(x + 5) - SAND_K * (browC(a2) - sandC(a2)) - (rimZ(x - 5) - SAND_K * (browC(a1) - sandC(a1)));
          })(),
          l = Math.hypot(10, sz2);
        Sb.push({ x, z: sz, nx: -sz2 / l, nz: 10 / l });
      }
      band(Sb);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
      g.setIndex(I);
      g.computeVertexNormals();
      add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), false, true);
    }

    {
      // Mown stripes across the LZ: ground texture with a known size helps judge height on the flare (8 m bands)
      const cv = document.createElement('canvas');
      cv.width = 256;
      cv.height = 32;
      const g = cv.getContext('2d');
      if (g && g.fillRect) {
        for (let i = 0; i < 16; i++) {
          g.fillStyle = i % 2 ? 'rgba(255,255,230,0.20)' : 'rgba(10,40,0,0.16)';
          g.fillRect(i * 16, 0, 16, 32);
        }
        for (let k = 0; k < 900; k++) {
          g.fillStyle = Math.random() < 0.5 ? 'rgba(0,30,0,0.12)' : 'rgba(255,255,220,0.10)';
          g.fillRect(Math.random() * 256, Math.random() * 32, 1 + Math.random() * 2, 1);
        }
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.set(1, 1);
      tex.anisotropy = 4;
      const lzG = LZL.fieldGeo(
        THREE,
        (u, v) => {
          const q = lzXZ(u, v);
          return { x: q.x - LZC.x, z: q.z - LZC.z };
        },
        0
      ); // (follows the field's outline)
      const lzP = new THREE.Mesh(
        lzG,
        new THREE.MeshLambertMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1
        })
      );
      lzP.position.set(LZC.x, LZY + 0.03, LZC.z);
      lzP.renderOrder = 1;
      add(lzP, false, true);
    }
    // Spot landing target near LZ center; windsock a little closer to the mountain.
    // the outer ring is 50 ft across (7.62 m radius), the others scaled to match (were 13/9/5/2 m); ("bigger"): 1.5x, 75 ft across
    [
      [11.43, 0xf4f4f4],
      [7.92, 0xd9382b],
      [4.4, 0xf4f4f4],
      [1.76, 0xd9382b]
    ].forEach(([rad, hex], i) => {
      const d = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.1, 48), mat(hex, onTop));
      d.position.set(TGT.x, LZY + 0.06 + i * 0.03, TGT.z);
      add(d, false, true);
    });
    const ws = lzXZ(-20, 45),
      wg = gridH(ws.x, ws.z);
    const SOCK_K = 1.5; // (half again as big)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 11.5, 6), concrete);
    pole.position.set(ws.x, wg + 5.75, ws.z);
    add(pole, true);
    /* The windsock: reads the ground wind at the LZ, as the glider will feel it there (SW.wind.ground: gusts and the LZ
       rotor included). Standard sock: five orange/white bands; it stands straight out at 15 kt and lifts quickly in light air (half way up by ~5 kt).
       Limp in calm air, the tip points the way the air is going (land facing the mouth), it swings and flutters in gusts. */
    const sockTex = api.canvasTex(16, 128, (c, w, h) => {
      for (let b = 0; b < 5; b++) {
        c.fillStyle = b % 2 ? '#f6f6f2' : '#ff5a14';
        c.fillRect(0, h - ((b + 1) * h) / 5, w, h / 5);
      }
    });
    const sockGeo = new THREE.CylinderGeometry(0.32, 0.62, 4.6, 14, 5, true);
    sockGeo.rotateX(Math.PI / 2);
    sockGeo.translate(0, 0, 2.3); // mouth (wide) at the pole, tip downwind (+z)
    const sock = new THREE.Mesh(sockGeo, new THREE.MeshLambertMaterial({ map: sockTex, side: THREE.DoubleSide }));
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 6, 18), concrete);
    const sockPivot = new THREE.Group();
    sockPivot.rotation.order = 'YXZ';
    sockPivot.position.set(ws.x, wg + 11.1, ws.z);
    sockPivot.scale.setScalar(SOCK_K);
    sockPivot.add(sock, hoop);
    add(sockPivot, true);
    const wsk = {};
    let sockT = 0,
      sockYaw = null,
      sockDroop = 1.4,
      sockFill = 0;
    api.onUpdate(dt => {
      const W = SW.wind && SW.wind.ground ? SW.wind.ground(ws.x, wg + 11.1, ws.z, wsk) : { x: 0, z: 0, speed: 0 },
        kt = W.speed * 1.944;
      sockT += dt;
      const k = Math.pow(clamp(kt / 15, 0, 1), 0.6),
        ease = 1 - Math.exp(-dt * 2.5); // (the sock has a little inertia)
      if (W.speed > 0.2) {
        const y = Math.atan2(W.x, W.z);
        if (sockYaw === null) sockYaw = y;
        sockYaw += Math.atan2(Math.sin(y - sockYaw), Math.cos(y - sockYaw)) * ease;
      }
      sockFill += (k - sockFill) * ease;
      sockDroop = (1 - sockFill) * 1.42; // ~81 deg below level when limp, level at 15 kt
      sockPivot.rotation.y = (sockYaw || 0) + 0.09 * sockFill * Math.sin(sockT * (2 + 3 * sockFill)); // flutter: faster the more it fills
      sockPivot.rotation.x = sockDroop + 0.05 * sockFill * Math.sin(sockT * 3.7 + 1);
      sock.scale.set(lerp(0.6, 1, sockFill), lerp(0.6, 1, sockFill), lerp(0.85, 1, sockFill)); // a limp sock is collapsed
    });
    // (no scenery clouds: every cloud here sits on a working thermal )

    // Lift: everything is small. Pockets have a strong core, a weak lift band out to their rim, then a ring of real sink just outside.
    // Typical straight-line crossing of lift is a few seconds, so you cannot fly a heading in constant lift: you have to find a core and turn in it.
    // thermRand(): the thermal layout's random numbers, 0..1. rollThermals() re-seeds it for every flight. Every draw has to stay in the
    // same order: add new draws only at the end of rollThermals(), or every thermal after the change moves.
    let thermRand = U.makeRand(2024);
    const pocket = (d2, R, sink) => {
      // lift (fraction of core strength) at squared distance d2 from the centre; positive out to R, sink from R to 2.2 R
      const u2 = d2 / (R * R);
      if (u2 >= 4.84) return 0;
      if (u2 <= 1) return smooth(1, 0.45, Math.sqrt(u2)); // full strength in the core (inner ~45%), fading to nothing at the rim
      const u = Math.sqrt(u2),
        w = Math.sin((Math.PI * (u - 1)) / 1.2);
      return -sink * w * w;
    };
    // Each pocket slowly builds, peaks and slowly fades (sin^2: no sudden starts or stops). In wind the floor goes away, so a drifting pocket has
    // faded out completely before it re-forms back over its source (no jump). wsp = wind speed (m/s) at the pocket's height.
    const life = (th, t, wsp) => {
      const a = ((t + th.ph) % th.T) / th.T,
        s = Math.sin(Math.PI * a),
        fl = th.floor * smooth(1.5, 0.3, wsp || 0);
      return fl + (1 - fl) * s * s;
    };
    /* One thermal pocket. The fields, and what changing them does:
         x, z        where it stands, m (it drifts downwind from here as it ages)
         radius      m: the lifting core; a ring of sink lies outside it, out to 2.2 x radius
         strength    climb in the core, m/s, before the sun's heating (heatK) scales it
         kind        'weak' | 'punch' | 'hot' | 'gen' | 'big': how its lift is shaped with height (see the lift code below)
         sinkRing    how strong the sink ring is, as a fraction of the core's climb
         cycleS      s: about half its life; it builds, peaks and fades over 2 x cycleS
         floor       0..1: how much lift is left between cycles in calm air (wind takes the floor away)
       The returned object keeps the short names the lift code reads (R, S, sink, T, ph). */
    const thermal = ({ x, z, radius, strength, kind, sinkRing, cycleS, floor }) => ({
      x,
      z,
      R: radius,
      S: strength * heatK(x, z),
      kind,
      sink: sinkRing,
      T: cycleS * 2,
      ph: thermRand() * cycleS * 2,
      floor
    });
    // 1) air right off launch: broad weak spots (~50 fpm) and tiny punchy pockets (500+ fpm), each ringed by sink. Columns that follow the ground.
    /* Every flight rolls a new layout of the fixed-source thermals within the rules (the rules: docs/THERMALS.md).
       The sources stay put (the foothill knobs, house clumps, the two little hills, the launch); where each pocket sits, how strong it is
       and where it is in its cycle are new each time. */
    const weak = [],
      pockets = [],
      therm = [],
      big = [];
    // Thermal sources on the foothill knobs: where each sits, how far out its pockets scatter (rad, m), how many pockets it gets (n),
    // and their strength before the per-pocket spread (S, m/s). The construction hill is the strongest; the knobs further east are next.
    const hot = KNOBS.map((knob, i) => {
      const c = lzXZ(knob[0], -520 + 70 * Math.sin(knob[0] / 260));
      return {
        x: c.x,
        z: c.z,
        rad: i === CON ? 190 : 140,
        n: i === CON ? 9 : i >= 4 ? 6 : 4,
        S: i === CON ? 1 : i === 6 ? 0.9 : i >= 4 ? 0.82 : 0.55
      };
    });
    const spaced = (x, z, d) => therm.every(q => Math.hypot(q.x - x, q.z - z) > (d || 80)); // pockets keep apart so one never runs into the next
    const cells = new Map();
    thermHouses.forEach(h => {
      const k = Math.floor(h.x / 160) + ',' + Math.floor(h.z / 160),
        c = cells.get(k) || { x: 0, z: 0, n: 0 };
      c.x += h.x;
      c.z += h.z;
      c.n++;
      cells.set(k, c);
    });
    const clumps = [...cells.values()]
      .filter(c => c.n >= 3)
      .sort((a, b) => b.n - a.n)
      .slice(0, 16);
    /* rollThermals(seed): a new layout of every thermal for one flight. The sources stay put; where each pocket sits, how strong it is and
       where it is in its cycle are new each time (rules: docs/THERMALS.md). The parts run in this order and each draws from thermRand(),
       so keep the order: add new draws only at the end. */
    function rollThermals(seed) {
      thermRand = U.makeRand(seed);
      weak.length = pockets.length = therm.length = big.length = 0;
      rollLaunchAir();
      rollValleyThermals();
      rollBigThermals();
      rollRidgeFalseThermals();
      rollCycles();
      rollRoute(seed); // the open class route thermals (section 7 below), last so the draws above stay as they were
      rollCabinThermals();
      rollBumpThermals();
      rollStreets(seed); // cloud streets (section 8), on their own random numbers
    }

    /* 1. Right off launch: broad weak spots (~50 fpm) and tiny punchy pockets (500+ fpm), each ringed by sink. */
    function rollLaunchAir() {
      for (let n = 0; n < 26; n++) {
        const x = lerp(-700, 1000, thermRand()),
          r = -30 + Math.pow(thermRand(), 1.4) * 560;
        weak.push(
          thermal({
            x,
            z: rimZ(x) - r,
            radius: 24 + thermRand() * 12,
            strength: 0.22 + thermRand() * 0.18,
            kind: 'weak',
            sinkRing: 0.7,
            cycleS: 70 + thermRand() * 60,
            floor: 0.35
          })
        );
      }
      for (let n = 0; n < 12; n++) {
        const x = lerp(-500, 900, thermRand()),
          r = 30 + thermRand() * 620;
        pockets.push(
          thermal({
            x,
            z: rimZ(x) - r,
            radius: 9 + thermRand() * 3,
            strength: 2.7 + thermRand() * 0.9,
            kind: 'punch',
            sinkRing: 0.4,
            cycleS: 55 + thermRand() * 40,
            floor: 0.55
          })
        );
      }
    }
    /* 2. The valley: pockets clustered over the real sources (the red construction hill and the foothill knobs), house clumps and the two little hills. */
    function rollValleyThermals() {
      // 2) thermals in the valley: the red construction hill and the foothill row are the real sources, plus house clumps and the two little hills.
      //    A cluster of small pockets over each source; each one drifts downwind as it ages, so a glider circling in one stays in it.
      hot.forEach(src => {
        // the foothill thermal on the same knob (within 250 m), if there is one: the pockets remember it (fh)
        const nearestFh = fhTherms.reduce(
            (best, f) => (Math.hypot(f.x - src.x, f.z - src.z) < Math.hypot(best.x - src.x, best.z - src.z) ? f : best),
            fhTherms[0]
          ),
          sameKnob = nearestFh && Math.hypot(nearestFh.x - src.x, nearestFh.z - src.z) < 250;
        for (let k = 0; k < src.n; k++) {
          // a random spot within src.rad of the source, tried up to 40 times to keep 80 m from every other pocket
          let angle,
            dist,
            tries = 0;
          do {
            angle = thermRand() * Math.PI * 2;
            dist = Math.sqrt(thermRand()) * src.rad;
          } while (!spaced(src.x + Math.cos(angle) * dist, src.z + Math.sin(angle) * dist) && ++tries < 40);
          therm.push(
            thermal({
              x: src.x + Math.cos(angle) * dist,
              z: src.z + Math.sin(angle) * dist,
              radius: 27 + thermRand() * 7,
              strength: src.S * (0.7 + 0.3 * thermRand()),
              kind: 'hot',
              sinkRing: 0.32,
              cycleS: 85 + thermRand() * 60,
              floor: 0.3
            })
          );
          if (sameKnob) therm[therm.length - 1].fh = nearestFh;
        }
      });
      // house clumps: c.x, c.z are summed positions of c.n houses (the clump's centre is c.x / c.n, c.z / c.n)
      clumps.forEach(c => {
        const belowLaunchK = 0.3 + 0.7 * smooth(500, 1100, Math.hypot(c.x / c.n, c.z / c.n - RZ0)); // clumps on the slope right below launch only trickle
        for (let k = 0; k < 2; k++)
          therm.push(
            thermal({
              x: c.x / c.n + (thermRand() - 0.5) * 120,
              z: c.z / c.n + (thermRand() - 0.5) * 120,
              radius: 24 + thermRand() * 7,
              strength: (0.55 + 0.45 * thermRand()) * belowLaunchK,
              kind: 'gen',
              sinkRing: 0.3,
              cycleS: 80 + thermRand() * 60,
              floor: 0.25
            })
          );
      });
      HILLS.forEach(hill => {
        for (let k = 0; k < 3; k++)
          therm.push(
            thermal({
              x: hill.x + (thermRand() - 0.5) * 160,
              z: hill.z + (thermRand() - 0.5) * 160,
              radius: 25 + thermRand() * 7,
              strength: 0.8 + 0.2 * thermRand(),
              kind: 'gen',
              sinkRing: 0.3,
              cycleS: 90 + thermRand() * 50,
              floor: 0.25
            })
          );
      });
    }
    /* 3. The real ('big') thermals over the approach, the LZ, the brow and launch. */
    function rollBigThermals() {
      // 3) The real ('big') thermals over the approach: wide (120-160 m), broad smooth core, from ~10 m AGL (full by ~60 m), steady climbs.
      //    Three on the slope coming down to the LZ, anywhere within half a mile either side of the LZ line and 300 m apart; two in the flat land
      //    beside the LZ; two just off the brow anywhere within a mile of launch plus one close in on the ridge; one over launch (base 100 m over the brow).
      const bigOK = (x, z, d) => big.every(q => Math.hypot(q.x - x, q.z - z) > d);
      for (let n = 0, tries = 0; n < 3 && tries < 200; tries++) {
        const x = (thermRand() - 0.5) * 1609,
          f = 0.38 + 0.3 * thermRand(),
          z = rimZ(x) - f * 1500;
        if (!bigOK(x, z, 300)) continue;
        big.push(
          thermal({
            x,
            z,
            radius: 120 + thermRand() * 30,
            strength: 0.9 + 0.1 * thermRand(),
            kind: 'big',
            sinkRing: 0.25,
            cycleS: 180 + thermRand() * 60,
            floor: 0.65
          })
        );
        n++;
      }
      for (let n = 0, tries = 0; n < 2 && tries < 200; tries++) {
        const c = lzXZ((thermRand() - 0.5) * 1100, 180 + 160 * thermRand());
        if (!bigOK(c.x, c.z, 350)) continue;
        big.push(
          thermal({
            x: c.x,
            z: c.z,
            radius: 130 + thermRand() * 30,
            strength: 0.9 + 0.1 * thermRand(),
            kind: 'big',
            sinkRing: 0.25,
            cycleS: 180 + thermRand() * 60,
            floor: 0.65
          })
        );
        n++;
      }
      for (let n = 0, tries = 0; n < 2 && tries < 200; tries++) {
        const x = (thermRand() < 0.5 ? -1 : 1) * (300 + thermRand() * 1300),
          r = 130 + 70 * thermRand();
        if (!bigOK(x, rimZ(x) - r, 400)) continue;
        big.push(
          thermal({
            x,
            z: rimZ(x) - r,
            radius: 120 + thermRand() * 30,
            strength: 0.9 + 0.1 * thermRand(),
            kind: 'big',
            sinkRing: 0.25,
            cycleS: 180 + thermRand() * 60,
            floor: 0.65
          })
        );
        n++;
      }
      {
        const x = (thermRand() < 0.5 ? -1 : 1) * (200 + thermRand() * 450),
          r = 40 + 40 * thermRand();
        big.push(
          thermal({
            x,
            z: rimZ(x) - r,
            radius: 120 + thermRand() * 30,
            strength: 0.9 + 0.1 * thermRand(),
            kind: 'big',
            sinkRing: 0.25,
            cycleS: 180 + thermRand() * 60,
            floor: 0.65
          })
        );
      } // close in, right on the ridge
      {
        const th = thermal({ x: 0, z: RZ0 - 40, radius: 130, strength: 1, kind: 'big', sinkRing: 0.2, cycleS: 200, floor: 0.75 });
        th.y0 = RIM + 100;
        big.push(th);
      } // over launch: only reachable by riding the ridge lift up to it
      therm.push(...big);
    }
    /* False thermals along the ridge and in Burkhalter Gap: small, punchy and short-lived. */
    function rollRidgeFalseThermals() {
      // False thermals along the ridge: three small punchy ones anywhere within a mile and a quarter of launch, and one in Burkhalter Gap.
      for (let n = 0; n < 3; n++) {
        const x = (thermRand() - 0.5) * 2 * 2000,
          r = 90 + 50 * thermRand();
        therm.push(
          thermal({
            x,
            z: rimZ(x) - r,
            radius: 16 + thermRand() * 4,
            strength: 0.9,
            kind: 'hot',
            sinkRing: 0.45,
            cycleS: 60 + thermRand() * 30,
            floor: 0.5
          })
        );
      }
      therm.push(
        thermal({
          x: GAPX,
          z: rimZ(GAPX) - 40,
          radius: 22,
          strength: 1,
          kind: 'hot',
          sinkRing: 0.45,
          cycleS: 60 + thermRand() * 30,
          floor: 0.5
        })
      );
    }
    /* New timings for the cycling thermals (clouds, ridge thermals, foothill thermals) and a new SALT for their pattern. */
    function rollCycles() {
      SALT = thermRand() * 1000; // the cycling thermals (cloud, ridge, foothill) get a new pattern too
      clouds.forEach(c => {
        c.T = 540 + thermRand() * 240;
        c.ph = thermRand() * 780;
      });
      rtSlots.forEach(sl => {
        sl.T = 600 + thermRand() * 240;
        sl.ph = thermRand() * 900;
      });
      fhTherms.forEach(f => {
        f.S = (3.6 + 1.0 * clamp((f.h - 9) / 90, 0, 1) * (0.6 + 0.4 * thermRand())) * f.hk;
        f.R = 110 + 40 * thermRand();
        f.T = 420 + 300 * thermRand();
        f.ph = thermRand() * f.T;
      });
    }
    /* House thermals over the Burkhalter Gap Rd cabins (drawn after the route so every earlier pocket stays where it was). */
    function rollCabinThermals() {
      // Burkhalter Gap Rd cabins: semi-reliable house thermals, a bit of lift there most of the time (floor 0.55),
      // strongest over the southern log cabins. Drawn after everything else so every earlier pocket stays where it was.
      cabins().groups.forEach(g => {
        for (let k = 0; k < (g.S > 1 ? 3 : 2); k++)
          therm.push(
            thermal({
              x: g.x + (thermRand() - 0.5) * 70,
              z: g.z + (thermRand() - 0.5) * 70,
              radius: 24 + thermRand() * 6,
              strength: g.S * (0.85 + 0.15 * thermRand()),
              kind: 'gen',
              sinkRing: 0.3,
              cycleS: 80 + thermRand() * 50,
              floor: 0.55
            })
          );
      });
    }
    /* House thermals off the two bumps. */
    function rollBumpThermals() {
      [HILLS[0], HILL_S].forEach(q => {
        for (let k = 0; k < 2; k++)
          therm.push(
            thermal({
              x: q.x + (thermRand() - 0.5) * 60,
              z: q.z + (thermRand() - 0.5) * 60,
              radius: 24 + thermRand() * 6,
              strength: 0.9 + 0.1 * thermRand(),
              kind: 'gen',
              sinkRing: 0.3,
              cycleS: 80 + thermRand() * 50,
              floor: 0.55
            })
          );
      }); // house thermals off the two bumps
    }
    let SALT = 0;
    const bigCore = (d2, R) => {
      const u = Math.sqrt(d2) / R;
      return u <= 1 ? smooth(1, 0.7, u) : -Math.pow(Math.sin(Math.PI * Math.min(1, (u - 1) / 0.6)), 2);
    }; // core full to 70% of R
    const bigCap = y => (y >= CBASE ? 0 : lerp(1.6, 2.4, clamp((y - 207) / 410, 0, 1)) * smooth(CBASE, CBASE - 226, y)); // (to cloud base: was 1,676 m)
    // 4) Cloud thermals: the strongest lift, under cumulus at ~5,000 ft. Each cloud forms over a trigger point, grows, drifts with
    //    the wind and decays over 9-13 min; then a new one forms somewhere else. The column moves with the air at each height (so it leans downwind).
    //    About a third are disconnected: only broken, unusable lift below 250-450 m AGL; the rest work from ~60 m AGL.
    const CB = CBASE,
      CL_DRIFT = 0.5,
      ANA = 1.2,
      anaDrift = () => ANA * [0.08, 0.6, 1, 1, 1][SW.wind ? SW.wind.level : 2], // upslope drift: almost none in calm air (they go nearly straight up)
      hash = (a, b) => {
        const v = Math.sin((a + SALT) * 127.1 + b * 311.7) * 43758.5453;
        return v - Math.floor(v);
      };
    const shadowers = []; // every cumulus's shadow: { x, z, r, op }, drawn by the ground, canopy and tree shaders (src/render/cloud-shade.js)
    const clouds = Array.from({ length: 6 }, (_, i) => ({ i, T: 540 + thermRand() * 240, ph: thermRand() * 780, st: {} })); // 9-13 min a cycle
    function cloudState(c, t) {
      // where and how strong the cloud's current cycle is
      const tt = t + c.ph,
        k = Math.floor(tt / c.T),
        age = tt - k * c.T,
        h = j => hash(c.i * 7.3 + j, k),
        o = c.st;
      // Mostly (4 in 5) they start out in the valley, the rest on the slope; then they drift up toward the ridge (upslope flow, ANA m/s) plus with the wind.
      o.x = lerp(-2600, 2600, h(1));
      o.z = h(7) < 0.8 ? lerp(RZ0 - 1350, RZ0 - 3600, h(2)) : lerp(RZ0 - 300, RZ0 - 1300, h(2));
      o.age = age;
      o.a = age / c.T;
      // The column forms from the ground up (its top climbs to cloud base over the first 35% of the cycle) and dies from the ground up
      // (its bottom climbs to cloud base over the last 35%). The cloud is there while the column reaches it.
      o.top = smooth(0, 0.35, o.a);
      o.bot = smooth(0.65, 1, o.a);
      o.f = smooth(0.3, 0.42, o.a) * smooth(1, 0.9, o.a);
      o.S0 = 0.75 + 0.25 * Math.sin(Math.PI * o.a);
      if (o.kc !== k || o.salt !== SALT) {
        o.kc = k;
        o.salt = SALT;
        o.hk = heatK(o.x, o.z);
      } // sun heating at the trigger
      o.S = (3.3 + 0.9 * h(3)) * o.hk;
      o.R = 170 + 60 * h(4);
      o.dis = h(5) < 0.35;
      o.yU = o.dis ? 250 + 200 * h(6) : 60;
      o.k = k;
      return o;
    }
    const cwm = { x: 0, z: 0, speed: 0 };
    clouds.forEach(c => {
      // the cloud you see: a cluster of soft sprites at cloud base that swells and fades with the thermal under it
      c.grp = new THREE.Group();
      c.mat = new THREE.SpriteMaterial({ map: api.cloudTex, transparent: true, opacity: 0, depthWrite: false, fog: false });
      c.mat.color.setScalar(1.3); // no fog and extra bright: you can see them from launch
      for (let j = 0; j < 14; j++) {
        const sp = new THREE.Sprite(c.mat),
          sz = 320 + thermRand() * 260;
        sp.scale.set(sz, sz * 0.6, 1);
        sp.position.set((thermRand() - 0.5) * 460, (thermRand() - 0.1) * 130, (thermRand() - 0.5) * 360);
        c.grp.add(sp);
      } // bigger and puffier: easy to spot from launch
      add(c.grp);
      // Its shadow on the ground: a soft dark patch draped over the terrain (a small grid whose points follow the ground), cast along the sun.
      mkShadow(c);
    });
    // Cloud shadows (much more visible): a dark patch with a solid middle and a soft, lumpy edge, on every cumulus.
    function mkShadow(c) {
      c.cs = { x: 0, z: 0, r: 1, op: 0 };
      shadowers.push(c.cs);
      c.sh = {
        set visible(v) {
          if (!v) c.cs.op = 0;
        }
      };
    }
    function castShadow(c, cx, cy, cz, size, op) {
      // the cloud at (cx, cy, cz), followed down the sun's rays to the ground
      if (op <= 0.005 || !SW.FEAT.cloudShadows) {
        c.cs.op = 0;
        return;
      } // (no cloud shadows on the phone: skip the ground lookup)
      const g0 = gridH(cx, cz),
        up = (cy - g0) / SUNV[1];
      c.cs.x = cx - SUNV[0] * up;
      c.cs.z = cz - SUNV[2] * up;
      c.cs.r = size * 0.5;
      c.cs.op = op;
    }
    const SUNV = (() => {
      const v = SW.worlds.lookout.sun;
      const l = Math.hypot(v[0], v[1], v[2]);
      return [v[0] / l, v[1] / l, v[2] / l];
    })();
    // Sun heating: how hard the sun bakes the ground at (x, z), ~1 for flat open-ish ground. Slopes turned to the sun get more
    // (the sun hits them square), slopes turned away less; open fields and towns heat best, woods less, water hardly at all. Every thermal's
    // strength is tuned by the heat at its source (heatK), and the thermals that can wander pick the hotter spots.
    const hcv = [0, 0, 0, 0];
    function sunHeat(x, z) {
      const e = 12,
        gx = (gridH(x + e, z) - gridH(x - e, z)) / (2 * e),
        gz = (gridH(x, z + e) - gridH(x, z - e)) / (2 * e);
      const ins = clamp((-gx * SUNV[0] + SUNV[1] - gz * SUNV[2]) / Math.sqrt(1 + gx * gx + gz * gz) / SUNV[1], 0.3, 1.6); // vs flat ground
      coverAt(x, z, hcv);
      const tot = hcv[0] + hcv[1] + hcv[2] + hcv[3] || 1;
      const surf = (0.85 * hcv[0] + 1.1 * hcv[1] + 1.2 * hcv[2] + 0.2 * hcv[3]) / tot;
      return ins * surf;
    }
    const HEAT_REF = 0.9; // the average heat where thermals start (mostly wooded ridge and valley), so on average the lift is as strong as before
    // Valleys ("thermals should in general generate in the valleys"): the low ground collects and heats the air that
    // breaks away, so a source on the valley floor gets up to +6%, one on the high ground (mountain tops, Sand Mountain's plateau) down to -12%,
    // and the thermals that pick their spot (route best()) lean toward low ground.
    const lowK = (x, z) => 1 - smooth(0.12, 0.8, (gridH(x, z) - LZY) / (RIM - LZY)); // 1 on the valley floor .. 0 on the mountain tops
    const heatK = (x, z) => clamp(1 + 0.5 * (sunHeat(x, z) / HEAT_REF - 1), 0.7, 1.25) * lerp(0.88, 1.06, lowK(x, z)); // a tune, not a rewrite
    api.onUpdate(() => {
      const t = SW.wind ? SW.wind.t : 0,
        Vm = SW.wind && SW.wind.mean ? SW.wind.mean(CB, cwm) : cwm;
      for (const c of clouds) {
        const o = cloudState(c, t),
          cx = o.x + Vm.x * o.age * CL_DRIFT,
          cz = o.z + (Vm.z * CL_DRIFT + anaDrift()) * o.age,
          sc = 0.5 + 0.5 * o.f;
        c.grp.position.set(cx, CLOUD_Y, cz);
        c.grp.scale.setScalar(sc);
        c.mat.opacity = smooth(0, 0.25, o.f);
        castShadow(c, cx, CLOUD_Y, cz, 620 * sc, smooth(0, 0.35, o.f));
      }
    });
    const cwl = { x: 0, z: 0, speed: 0 };
    function cloudLift(P, t, agl) {
      let L = 0;
      const gnd = P.y - agl,
        Vm = SW.wind && SW.wind.mean ? SW.wind.mean(P.y, cwl) : cwl;
      const top = smooth(CB + 80, CB - 60, P.y) * lerp(0.75, 1, smooth(400, 1100, P.y)); // (to base: the engine fades it out under the cloud)
      if (top <= 0) return 0;
      for (const c of clouds) {
        const o = cloudState(c, t);
        if (o.top <= 0 || o.bot >= 1) continue;
        const cx = o.x + Vm.x * o.age * CL_DRIFT,
          cz = o.z + (Vm.z * CL_DRIFT + anaDrift()) * o.age,
          dx = P.x - cx,
          dz = P.z - cz,
          d2 = dx * dx + dz * dz;
        if (d2 > 2.56 * o.R * o.R) continue;
        const u = Math.sqrt(d2) / o.R,
          core = u <= 1 ? smooth(1, 0.55, u) : -0.25 * Math.pow(Math.sin((Math.PI * (u - 1)) / 0.6), 2);
        // disconnected: broken and weak down low
        const low = o.dis ? lerp(0.15 * (0.5 + 0.5 * Math.sin(t * 1.7 + c.i * 3)), 1, smooth(o.yU, o.yU + 100, agl)) : smooth(20, 90, agl);
        const yt = gnd + (CB + 60 - gnd) * o.top,
          yb = gnd + (CB + 60 - gnd) * o.bot - 30; // the live part of the column, between its bottom and its top
        L += o.S * o.S0 * core * low * top * smooth(yb - 40, yb + 40, P.y) * smooth(yt + 40, yt - 60, P.y);
      }
      return L;
    }
    // 5) Ridge thermals: there are always (at least) two along the ridge, each in a random spot up to a mile either side
    //    of launch. They start on the slope below the brow, come up through the ridge lift (flying the ridge you hit a band of harder lift:
    //    that's the thermal) and go on up to ~6,000 ft, leaning downwind with height and topped by a cumulus you can see from launch.
    //    More of them in Weak and Medium wind, where the wind does not break them up; in High they are fewer-per-slot strong and ragged.
    // Each slot runs two staggered instances (each lives 70% of the slot's cycle: the next one is full grown before the last one fades), so
    // a slot is never empty.
    const RT_TOP = CBASE + 120,
      RT_N = [2, 3, 4, 2, 2],
      RT_K = [0.85, 1, 1.15, 0.75, 0.6],
      RT_MILE = 1609;
    const rtSlots = Array.from({ length: 4 }, (_, i) => ({ i, T: 600 + thermRand() * 240, ph: thermRand() * 900, inst: [{}, {}] }));
    const rtWl = () => (SW.wind ? SW.wind.level : 2);
    function rtState(sl, j, t) {
      // instance j (0/1) of slot sl: position, size, life (0..1) and how far up its column has grown
      const o = sl.inst[j],
        tt = t + sl.ph + j * sl.T * 0.5,
        k = Math.floor(tt / sl.T),
        a = (tt - k * sl.T) / sl.T,
        h = q => hash(sl.i * 13.1 + j * 5.7 + q, k);
      o.a = a;
      o.k = k;
      o.on = a < 0.7;
      o.life = smooth(0, 0.1, a) * smooth(0.7, 0.6, a); // builds over ~1 min, holds, fades over ~1 min
      o.top = smooth(0, 0.14, a);
      o.bot = smooth(0.6, 0.7, a); // forms from the ground up, ends from the ground up
      if (o.kc !== k || o.salt !== SALT) {
        // a new cycle: the sun picks the hottest of three spots on the slope (cached for the cycle)
        o.kc = k;
        o.salt = SALT;
        let bv = -1;
        for (let q = 0; q < 3; q++) {
          const x = lerp(-RT_MILE, RT_MILE, h(1 + 10 * q)),
            r = 50 + 170 * h(2 + 10 * q),
            z = rimZ(x) - r,
            v = sunHeat(x, z) + 0.25 * h(8 + 10 * q);
          if (v > bv) {
            bv = v;
            o.x = x;
            o.r = r;
            o.z = z;
          }
        }
        o.g0 = gridH(o.x, o.z);
        o.hk = heatK(o.x, o.z);
      }
      o.S = (2.7 + 0.8 * h(3)) * o.hk;
      o.R = 85 + 45 * h(4);
      o.age = a * sl.T;
      return o;
    }
    const rtw = { x: 0, z: 0, speed: 0 };
    const rtLean = (o, y, Vm) => {
      const f = (0.3 * Math.max(0, y - o.g0)) / 2.5;
      return [o.x + Vm.x * f, o.z + Vm.z * f];
    }; // the column leans downwind with height
    function ridgeThermLift(P, t, agl) {
      if (P.y > RT_TOP || agl < 8) return 0;
      const wl = rtWl(),
        n = RT_N[wl],
        K = RT_K[wl],
        Vm = SW.wind && SW.wind.mean ? SW.wind.mean(P.y, rtw) : rtw;
      const capY = smooth(8, 50, agl) * smooth(RT_TOP, RT_TOP - 200, P.y);
      let L = 0;
      for (let s = 0; s < n; s++)
        for (let j = 0; j < 2; j++) {
          const o = rtState(rtSlots[s], j, t);
          if (!o.on || o.life <= 0) continue;
          const [cx, cz] = rtLean(o, P.y, Vm),
            dx = P.x - cx,
            dz = P.z - cz,
            d2 = dx * dx + dz * dz;
          if (d2 > 2.56 * o.R * o.R) continue;
          const yt = o.g0 + (RT_TOP + 40 - o.g0) * o.top,
            yb = o.g0 + (RT_TOP + 40 - o.g0) * o.bot - 30;
          const u = Math.sqrt(d2) / o.R,
            core = u <= 1 ? smooth(1, 0.6, u) : -0.2 * Math.pow(Math.sin((Math.PI * (u - 1)) / 0.6), 2);
          const rag = wl >= 3 ? 0.7 + 0.3 * Math.sin(t * 0.9 + s * 2.1 + j) * Math.sin(t * 0.37 + s) : 1; // High wind tears at them
          L += o.S * K * rag * o.life * core * capY * smooth(yb - 40, yb + 40, P.y) * smooth(yt + 40, yt - 60, P.y);
        }
      return L;
    }
    // Their cumulus: same soft sprites as the cloud thermals, at the top of the column, there while the column reaches up to it.
    const rtClouds = [];
    for (let s = 0; s < 4; s++)
      for (let j = 0; j < 2; j++) {
        const c = {
          s,
          j,
          grp: new THREE.Group(),
          mat: new THREE.SpriteMaterial({ map: api.cloudTex, transparent: true, opacity: 0, depthWrite: false, fog: false })
        };
        c.mat.color.setScalar(1.3);
        for (let q = 0; q < 12; q++) {
          const sp = new THREE.Sprite(c.mat),
            sz = 300 + thermRand() * 220;
          sp.scale.set(sz, sz * 0.55, 1);
          sp.position.set((thermRand() - 0.5) * 360, (thermRand() - 0.1) * 110, (thermRand() - 0.5) * 300);
          c.grp.add(sp);
        }
        add(c.grp);
        mkShadow(c);
        rtClouds.push(c);
      }
    const rtwc = { x: 0, z: 0, speed: 0 };
    api.onUpdate(() => {
      const t = SW.wind ? SW.wind.t : 0,
        n = RT_N[rtWl()],
        Vm = SW.wind && SW.wind.mean ? SW.wind.mean(RT_TOP - 150, rtwc) : rtwc;
      for (const c of rtClouds) {
        if (c.s >= n) {
          c.grp.visible = false;
          c.sh.visible = false;
          continue;
        }
        const o = rtState(rtSlots[c.s], c.j, t),
          f = o.on ? smooth(0.08, 0.16, o.a) * smooth(0.7, 0.62, o.a) : 0;
        c.grp.visible = f > 0.01;
        if (!c.grp.visible) {
          c.sh.visible = false;
          continue;
        }
        const [cx, cz] = rtLean(o, CLOUD_Y, Vm);
        c.grp.position.set(cx, CLOUD_Y, cz);
        c.grp.scale.setScalar(0.45 + 0.55 * f);
        c.mat.opacity = 0.95 * f;
        castShadow(c, cx, CLOUD_Y, cz, 520 * (0.45 + 0.55 * f), f);
      }
    });
    // 6) Foothill thermals: the sunny tops of the foothills past the LZ throw off some of the strongest thermals around
    //    (core ~3.6-4.6 m/s, about cloud-thermal strength). One sits over each peak; each cycles on its own (on ~65% of the time: builds
    //    from the ground up, holds, dies from the ground up), leans downwind with height, tops out near cloud base and wears a cumulus.
    const FH_TOP = CBASE + 120,
      FH_K = [1, 1, 1.05, 0.8, 0.65];
    const fhTherms = [];
    KNOBS.forEach(([u, h]) => {
      if (h < 9) return;
      const v = -520 + 70 * Math.sin(u / 260),
        p = lzXZ(u, v);
      fhTherms.push({ x: p.x, z: p.z, h });
    });
    CHAIN.forEach(k => {
      if (k.h < 45) return;
      fhTherms.push({ x: k.x, z: chainZ(k.x) + k.off, h: k.h });
    });
    fhTherms.forEach((f, i) => {
      f.g0 = gridH(f.x, f.z);
      f.hk = heatK(f.x, f.z);
      f.S = 3.6 + 1.0 * clamp((f.h - 9) / 90, 0, 1) * (0.6 + 0.4 * thermRand());
      f.R = 110 + 40 * thermRand();
      f.T = 420 + 300 * thermRand();
      f.ph = thermRand() * f.T;
      f.i = i;
    });
    const fhw = { x: 0, z: 0, speed: 0 };
    function fhState(f, t) {
      const a = ((t + f.ph) % f.T) / f.T;
      f.a = a;
      f.on = a < 0.65;
      f.life = smooth(0, 0.1, a) * smooth(0.65, 0.55, a);
      f.top = smooth(0, 0.15, a);
      f.bot = smooth(0.55, 0.65, a);
      return f;
    }
    const fhLean = (f, y, Vm) => {
      const k = (0.3 * Math.max(0, y - f.g0)) / 2.8;
      return [f.x + Vm.x * k, f.z + Vm.z * k];
    };
    function footThermLift(P, t, agl) {
      // (only out over the valley: more than 1.1 km out from the brow, which near the LZ is z < -1,200 as before)
      if (P.y > FH_TOP || agl < 6 || rimZ(P.x) - P.z < 1100) return 0;
      const wl = SW.wind ? SW.wind.level : 2,
        K = FH_K[wl],
        Vm = SW.wind && SW.wind.mean ? SW.wind.mean(P.y, fhw) : fhw,
        capY = smooth(6, 45, agl) * smooth(FH_TOP, FH_TOP - 220, P.y);
      let L = 0;
      for (const f of fhTherms) {
        const lx = Math.abs(P.x - f.x);
        if (lx > 2000) continue;
        fhState(f, t);
        if (!f.on) continue;
        const [cx, cz] = fhLean(f, P.y, Vm),
          dx = P.x - cx,
          dz = P.z - cz,
          d2 = dx * dx + dz * dz;
        if (d2 > 2.56 * f.R * f.R) continue;
        const yt = f.g0 + (FH_TOP + 40 - f.g0) * f.top,
          yb = f.g0 + (FH_TOP + 40 - f.g0) * f.bot - 30;
        const u = Math.sqrt(d2) / f.R,
          core = u <= 1 ? smooth(1, 0.55, u) : -0.25 * Math.pow(Math.sin((Math.PI * (u - 1)) / 0.6), 2);
        L += f.S * K * f.life * core * capY * smooth(yb - 40, yb + 40, P.y) * smooth(yt + 40, yt - 60, P.y);
      }
      return L;
    }
    const fhClouds = fhTherms.map(f => {
      const c = {
        f,
        grp: new THREE.Group(),
        mat: new THREE.SpriteMaterial({ map: api.cloudTex, transparent: true, opacity: 0, depthWrite: false, fog: false })
      };
      c.mat.color.setScalar(1.3);
      for (let q = 0; q < 8; q++) {
        const sp = new THREE.Sprite(c.mat),
          sz = 280 + thermRand() * 200;
        sp.scale.set(sz, sz * 0.58, 1);
        sp.position.set((thermRand() - 0.5) * 320, (thermRand() - 0.1) * 100, (thermRand() - 0.5) * 260);
        c.grp.add(sp);
      }
      add(c.grp);
      mkShadow(c);
      return c;
    });
    const fhwc = { x: 0, z: 0, speed: 0 };
    api.onUpdate(() => {
      const t = SW.wind ? SW.wind.t : 0,
        Vm = SW.wind && SW.wind.mean ? SW.wind.mean(FH_TOP - 140, fhwc) : fhwc;
      for (const c of fhClouds) {
        const f = fhState(c.f, t),
          k = f.on ? smooth(0.08, 0.16, f.a) * smooth(0.65, 0.57, f.a) : 0;
        c.grp.visible = k > 0.01;
        if (!c.grp.visible) {
          c.sh.visible = false;
          continue;
        }
        const [cx, cz] = fhLean(f, CLOUD_Y, Vm);
        c.grp.position.set(cx, CLOUD_Y, cz);
        c.grp.scale.setScalar(0.45 + 0.55 * k);
        c.mat.opacity = 0.95 * k;
        castShadow(c, cx, CLOUD_Y, cz, 440 * (0.45 + 0.55 * k), k);
      }
    });
    // 7) Open class route thermals: lift for the long task south to Cloudland Canyon and back up Sand Mountain. Sources
    //    picked from the real terrain every flight (rollRoute): sunny spots off the Lookout brow south-west of the hand-built ridge, the rims
    //    and mouth of Cloudland Canyon, open fields and towns on the valley floor (land cover), and fields on Sand Mountain's plateau.
    //    Each cycles like the foothill thermals (on ~65%: builds from the ground up, holds, dies from the ground up), leans downwind,
    //    tops out near cloud base and wears a cumulus. Nothing here is within a mile of launch, so the home site flies as before.
    const RO_TOP = CBASE + 120,
      RO_K = [1, 1, 1.05, 0.8, 0.65],
      RO_N0 = 102,
      SO_N = 30,
      roTherms = Array.from({ length: RO_N0 + SO_N }, (_, i) => ({ i, x: 1e9, z: 1e9, g0: 0, S: 0, R: 100, T: 600, ph: 0 }));
    const roCv = [0, 0, 0, 0],
      openAt = (x, z) => {
        coverAt(x, z, roCv);
        return roCv[1] + roCv[2];
      }; // fields + towns heat best
    /* Helpers for picking route thermal sources (they draw from thermRand, so the order of calls matters).
       pick(n, gen, tries): up to n spots from gen() (tries attempts, 60 by default), each at least 500 m from the others; gen may return null.
       best(gen, m, lw): of m tries of gen() (6 by default), the spot with the most sun heating plus lw x how low the ground is, plus a little
       chance, so thermals lean toward sunny open fields and valley floors. */
    const pick = (n, gen, tries) => {
      const out = [];
      for (let k = 0; k < (tries || 60) && out.length < n; k++) {
        const p = gen();
        if (p && out.every(q => Math.hypot(q.x - p.x, q.z - p.z) > 500)) out.push(p);
      }
      return out;
    };
    const best = (gen, m, lw = 0.5) => {
      let b = null,
        bv = -1;
      for (let k = 0; k < (m || 6); k++) {
        const p = gen(),
          v = sunHeat(p.x, p.z) + 0.2 * thermRand() + lw * lowK(p.x, p.z);
        if (v > bv) {
          bv = v;
          b = p;
        }
      }
      return b;
    }; // lean toward the hottest ground (sun on open fields) and the low ground (valleys)
    // Route thermal sources, part 1: The first sources: off the brow south-west of launch, Cloudland Canyon, the valley floor and Sand Mountain.
    function routeSourcesHome() {
      return [
        ...pick(5, () => {
          const x = lerp(OX(-5600), OX(-1900), thermRand()),
            r = 60 + 200 * thermRand(),
            z = rimZ(x) - r;
          return gridH(x, rimZ(x) + 30) > crestY(x) - 90 ? { x, z, S: 2.8 + 0.8 * thermRand() } : null;
        }), // off the brow
        ...pick(2, () => {
          const q = OLD(lerp(-5800, -4700, thermRand()), lerp(-500, 400, thermRand())),
            x = q.x,
            z = q.z;
          return { x, z, S: 2.9 + 0.7 * thermRand() };
        }), // Cloudland Canyon: the rims and the mouth
        ...pick(
          10,
          () =>
            best(() => {
              const x = lerp(OX(-6600), OX(-1400), thermRand()),
                f = lerp(0.1, 0.9, thermRand()),
                z = lerp(rimZ(x) - RF, sandBrowZ(x) + SF, f);
              return { x, z, S: 2.6 + 0.8 * thermRand() };
            }),
          120
        ), // the valley floor, down past Cloudland (more)
        ...pick(
          4,
          () =>
            best(() => {
              const x = lerp(OX(-1000), OX(700), thermRand()),
                z = lerp(sandBrowZ(x) + 500, -1950, thermRand());
              return { x, z, S: 2.6 + 0.8 * thermRand() };
            }),
          80
        ), // the glide home from Sand Mountain to the LZ
        ...pick(5, () =>
          best(
            () => {
              const x = lerp(OX(-4200), OX(600), thermRand()),
                z = sandBrowZ(x) - 150 - 1100 * thermRand();
              return { x, z, S: 3.0 + 0.8 * thermRand() };
            },
            6,
            0
          )
        ) // Sand Mountain's plateau
      ];
    }
    // Route thermal sources, part 2: The Point Park route north-east.
    function routeSourcesPointPark() {
      return [
        // The Point Park route north-east, drawn after the ones above so their layout stays as it was:
        ...pick(8, () => {
          const x = lerp(OX(2600), OX(14000), thermRand()),
            r = 60 + 220 * thermRand(),
            z = rimZ(x) - r;
          return gridH(x, rimZ(x) + 30) > crestY(x) - 90 ? { x, z, S: 2.8 + 0.8 * thermRand() } : null;
        }), // off the brow up to the point
        ...pick(2, () => {
          const x = lerp(OX(13800), OX(14800), thermRand()),
            z = rimZ(x) + lerp(-250, 300, thermRand());
          return { x, z, S: 3.0 + 0.7 * thermRand() };
        }), // the point itself
        ...pick(
          10,
          () =>
            best(() => {
              const x = lerp(OX(2600), OX(13500), thermRand()),
                z = rimZ(x) - lerp(900, 3600, thermRand());
              return { x, z, S: 2.6 + 0.8 * thermRand() };
            }),
          120
        ), // Lookout Valley's floor
        ...pick(2, () =>
          best(() => {
            const x = lerp(OX(1700), OX(2600), thermRand()),
              z = lerp(-700, -1600, thermRand());
            return { x, z, S: 2.6 + 0.8 * thermRand() };
          })
        ), // the last valley glide back toward launch
        ...pick(4, () =>
          best(() => {
            const x = lerp(OX(3000), OX(13500), thermRand()),
              z = rimZ(x) + lerp(300, 1500, thermRand());
            return { x, z, S: 2.8 + 0.8 * thermRand() };
          })
        ) // fields on the mountain top behind the brow
      ];
    }
    // Route thermal sources, part 3: The Sand Mountain, ridge and triangle tasks.
    function routeSourcesSandMountain() {
      return [
        // The Sand Mountain, ridge and triangle tasks: more of Sand Mountain's plateau, and the valley in front of launch.
        ...pick(
          7,
          () =>
            best(
              () => {
                const x = lerp(OX(-4500), OX(3200), thermRand()),
                  z = sandBrowZ(x) - lerp(200, 1800, thermRand());
                return { x, z, S: 2.8 + 0.8 * thermRand() };
              },
              6,
              0
            ),
          100
        ),
        ...pick(
          3,
          () =>
            best(() => {
              const x = lerp(OX(-1200), OX(2400), thermRand()),
                z = lerp(rimZ(x) - RF, sandBrowZ(x) + SF, lerp(0.2, 0.8, thermRand()));
              return { x, z, S: 2.6 + 0.8 * thermRand() };
            }),
          80
        )
      ];
    }
    // Route thermal sources, part 4: Gaps the course audit found.
    function routeSourcesGaps() {
      return [
        // Gaps the course audit found (every course needs lift on and off its line):
        ...pick(
          4,
          () =>
            best(
              () => {
                const x = lerp(OX(-2500), OX(1500), thermRand()),
                  z = sandBrowZ(x) - lerp(900, 2100, thermRand());
                return { x, z, S: 2.8 + 0.8 * thermRand() };
              },
              6,
              0
            ),
          100
        ), // deep on Sand Mountain (its centre turnpoint)
        ...pick(2, () =>
          best(
            () => {
              const x = lerp(OX(1200), OX(3000), thermRand()),
                z = sandBrowZ(x) - lerp(150, 700, thermRand());
              return { x, z, S: 2.8 + 0.7 * thermRand() };
            },
            6,
            0
          )
        ), // just over Sand Mountain's brow, where the crossing arrives
        ...pick(3, () => {
          const x = lerp(OX(-4500), OX(-3300), thermRand()),
            z = rimZ(x) - (80 + 220 * thermRand());
          return { x, z, S: 2.9 + 0.7 * thermRand() };
        }), // the south cove, where the ridge lift is weak
        ...pick(1, () => {
          const x = lerp(OX(14000), OX(14700), thermRand()),
            z = rimZ(x) + lerp(-100, 200, thermRand());
          return { x, z, S: 3.0 + 0.6 * thermRand() };
        }), // the tip of the point, where the ridge lift ends
        ...pick(3, () =>
          best(() => {
            const x = lerp(OX(9800), OX(14000), thermRand()),
              z = rimZ(x) - lerp(100, 900, thermRand());
            return { x, z, S: 2.8 + 0.7 * thermRand() };
          })
        ), // Covenant to the point: the thinnest stretch
        ...pick(4, () => {
          const x = lerp(OX(1700), OX(8200), thermRand()),
            z = rimZ(x) - (60 + 400 * thermRand());
          return { x, z, S: 2.8 + 0.7 * thermRand() };
        }) // the brow north of launch: in calm air there is no ridge lift to carry you
      ];
    }
    // Route thermal sources, part 5: More on both valley floors.
    function routeSourcesValleys() {
      return [
        // Valleys (thermals should in general come off the valley floors): more of them on both valley floors
        ...pick(
          3,
          () =>
            best(() => {
              const x = lerp(OX(-6000), OX(2000), thermRand()),
                z = lerp(rimZ(x) - RF, sandBrowZ(x) + SF, lerp(0.15, 0.85, thermRand()));
              return { x, z, S: 2.7 + 0.8 * thermRand() };
            }),
          80
        ),
        ...pick(
          3,
          () =>
            best(() => {
              const x = lerp(OX(2600), OX(13000), thermRand()),
                z = rimZ(x) - lerp(1000, 3200, thermRand());
              return { x, z, S: 2.7 + 0.8 * thermRand() };
            }),
          80
        )
      ];
    }
    // Route thermal sources, part 6: Real scale: Sand Mountain at its real distance and the longer ridge to Point Park.
    function routeSourcesRealScale() {
      return [
        // Real scale (2026-12-13): Sand Mountain sits at its real distance, with the deep cove north of the hop (x 500..2500, brow out at z -8200),
        // and the ridge to Point Park is 1.6x longer. These fill the gaps the course audit found there (real-frame spots, not OX).
        ...pick(
          3,
          () =>
            best(() => {
              const x = lerp(400, 2400, thermRand()),
                z = lerp(-6800, -8000, thermRand());
              return { x, z, S: 2.8 + 0.7 * thermRand() };
            }, 6),
          80
        ), // the cove in Sand Mountain
        ...pick(
          2,
          () =>
            best(() => {
              const x = lerp(-1600, 300, thermRand()),
                z = lerp(-4500, -5300, thermRand());
              return { x, z, S: 2.8 + 0.7 * thermRand() };
            }, 6),
          80
        ), // the foot of Sand Mountain's brow by the hop
        ...pick(
          2,
          () =>
            best(() => {
              const x = lerp(1600, 2600, thermRand()),
                z = lerp(-3400, -4600, thermRand());
              return { x, z, S: 2.7 + 0.7 * thermRand() };
            }, 6),
          80
        ), // the valley toward the cove
        ...pick(2, () => {
          const x = lerp(11800, 13400, thermRand()),
            z = rimZ(x) - (80 + 300 * thermRand());
          return { x, z, S: 2.9 + 0.6 * thermRand() };
        }), // the brow short of Point Park
        ...pick(1, () => {
          const x = lerp(15000, 15600, thermRand()),
            z = rimZ(x) - (100 + 250 * thermRand());
          return { x, z, S: 2.9 + 0.6 * thermRand() };
        }), // off Point Park
        ...pick(
          2,
          () =>
            best(
              () => {
                const x = lerp(500, 2300, thermRand()),
                  z = lerp(-8300, -9100, thermRand());
                return { x, z, S: 2.9 + 0.7 * thermRand() };
              },
              6,
              0
            ),
          80
        ), // Sand Mountain's plateau north of the cove
        ...pick(1, () => {
          const q = OLD(lerp(-5600, -4900, thermRand()), lerp(-300, 100, thermRand()));
          return { x: q.x, z: q.z, S: 2.9 + 0.6 * thermRand() };
        }) // Cloudland's mouth, on the open-class line
      ];
    }
    function rollRoute(seed) {
      const pts = [
        ...routeSourcesHome(),
        ...routeSourcesPointPark(),
        ...routeSourcesSandMountain(),
        ...routeSourcesGaps(),
        ...routeSourcesValleys(),
        ...routeSourcesRealScale()
      ]; // every source, in draw order: keep the order or the thermals move
      roTherms.forEach((f, i) => {
        const p = i < RO_N0 ? pts[i] : null;
        if (!p) {
          f.x = f.z = 1e9;
          f.S = 0;
          return;
        }
        f.x = p.x;
        f.z = p.z;
        f.S = p.S * heatK(p.x, p.z);
        f.g0 = gridH(p.x, p.z);
        f.R = 105 + 45 * thermRand();
        f.T = 480 + 300 * thermRand();
        f.ph = thermRand() * f.T;
      });
      rollSouth(seed); // (Build 464) the south valley thermals, on their own random numbers so every thermal above stays as it was
    }
    /* South down the valley (tasks "more south down the valley flying, going over Cloudland and such, especially for
       open class"): SO_N more route thermals past Cloudland Canyon, as far as the traced map goes (x -13 km; roads and towns end at ~-13.2 km,
       the 100 m ground, land cover and brow trace at -16 km). The valley floor, the brow south of the canyon, the plateau behind it and Sand
       Mountain's plateau south. Own random numbers (seed): the 102 thermals above keep their places and timing. */
    function rollSouth(seed) {
      const sr = U.makeRand(((seed || 0) ^ 0x2b5c1) >>> 0),
        out = [];
      const add = (n, gen, tries, d) => {
        for (let k = 0, m = 0; k < (tries || 80) && m < n; k++) {
          const p = gen();
          if (p && out.every(q => Math.hypot(q.x - p.x, q.z - p.z) > (d || 550))) {
            out.push(p);
            m++;
          }
        }
      };
      const best = (gen, m, lw) => {
        let b = null,
          bv = -1;
        for (let k = 0; k < m; k++) {
          const p = gen(),
            v = sunHeat(p.x, p.z) + 0.2 * sr() + lw * lowK(p.x, p.z);
          if (v > bv) {
            bv = v;
            b = p;
          }
        }
        return b;
      };
      add(
        12,
        () =>
          best(
            () => {
              const x = lerp(-13000, -6600, sr()),
                z = lerp(rimZ(x) - RF, sandBrowZ(x) + SF, lerp(0.1, 0.9, sr()));
              return { x, z, S: 2.6 + 0.8 * sr() };
            },
            6,
            0.5
          ),
        150
      ); // the valley floor
      add(
        7,
        () => {
          const x = lerp(-13000, -6200, sr()),
            r = 60 + 240 * sr(),
            z = rimZ(x) - r;
          return gridH(x, rimZ(x) + 30) > crestY(x) - 90 ? { x, z, S: 2.8 + 0.8 * sr() } : null;
        },
        80
      ); // off the brow
      add(
        7,
        () =>
          best(
            () => {
              const x = lerp(-13000, -5600, sr()),
                z = sandBrowZ(x) - lerp(150, 1600, sr());
              return { x, z, S: 2.8 + 0.8 * sr() };
            },
            6,
            0
          ),
        100
      ); // Sand Mountain's plateau
      add(
        4,
        () =>
          best(
            () => {
              const x = lerp(-10500, -6500, sr()),
                z = rimZ(x) + lerp(250, 1200, sr());
              return { x, z, S: 2.8 + 0.7 * sr() };
            },
            6,
            0
          ),
        60
      ); // the plateau behind the brow, south of the canyon
      for (let i = 0; i < SO_N; i++) {
        const f = roTherms[RO_N0 + i],
          p = out[i];
        if (!p) {
          f.x = f.z = 1e9;
          f.S = 0;
          continue;
        }
        f.x = p.x;
        f.z = p.z;
        f.S = p.S * heatK(p.x, p.z);
        f.g0 = gridH(p.x, p.z);
        f.R = 105 + 45 * sr();
        f.T = 480 + 300 * sr();
        f.ph = sr() * f.T;
      }
    }
    const row = { x: 0, z: 0, speed: 0 };
    function roState(f, t) {
      const a = ((t + f.ph) % f.T) / f.T;
      f.a = a;
      f.on = a < 0.65 && f.S > 0;
      f.life = smooth(0, 0.1, a) * smooth(0.65, 0.55, a);
      f.top = smooth(0, 0.15, a);
      f.bot = smooth(0.55, 0.65, a);
      return f;
    }
    const roLean = (f, y, Vm) => {
      const k = (0.3 * Math.max(0, y - f.g0)) / 2.8;
      return [f.x + Vm.x * k, f.z + Vm.z * k];
    };
    function routeThermLift(P, t, agl) {
      if (P.y > RO_TOP || agl < 6 || P.x > X_END + 1500) return 0;
      const wl = SW.wind ? SW.wind.level : 2,
        K = RO_K[wl],
        Vm = SW.wind && SW.wind.mean ? SW.wind.mean(P.y, row) : row,
        capY = smooth(6, 45, agl) * smooth(RO_TOP, RO_TOP - 220, P.y);
      let L = 0;
      for (const f of roTherms) {
        if (Math.abs(P.x - f.x) > 1500) continue;
        roState(f, t);
        if (!f.on) continue;
        const [cx, cz] = roLean(f, P.y, Vm),
          dx = P.x - cx,
          dz = P.z - cz,
          d2 = dx * dx + dz * dz;
        if (d2 > 2.56 * f.R * f.R) continue;
        const yt = f.g0 + (RO_TOP + 40 - f.g0) * f.top,
          yb = f.g0 + (RO_TOP + 40 - f.g0) * f.bot - 30;
        const u = Math.sqrt(d2) / f.R,
          core = u <= 1 ? smooth(1, 0.55, u) : -0.25 * Math.pow(Math.sin((Math.PI * (u - 1)) / 0.6), 2);
        L += f.S * K * f.life * core * capY * smooth(yb - 40, yb + 40, P.y) * smooth(yt + 40, yt - 60, P.y);
      }
      return L;
    }
    const soCr = U.makeRand(7171); // (the south clouds' own numbers: the clouds above keep theirs)
    const roClouds = roTherms.map((f, i) => {
      const R = i < RO_N0 ? thermRand : soCr,
        c = {
          f,
          grp: new THREE.Group(),
          mat: new THREE.SpriteMaterial({ map: api.cloudTex, transparent: true, opacity: 0, depthWrite: false, fog: false })
        };
      c.mat.color.setScalar(1.3);
      for (let q = 0; q < 8; q++) {
        const sp = new THREE.Sprite(c.mat),
          sz = 280 + R() * 200;
        sp.scale.set(sz, sz * 0.58, 1);
        sp.position.set((R() - 0.5) * 320, (R() - 0.1) * 100, (R() - 0.5) * 260);
        c.grp.add(sp);
      }
      add(c.grp);
      mkShadow(c);
      return c;
    });
    const rowc = { x: 0, z: 0, speed: 0 };
    api.onUpdate(() => {
      const t = SW.wind ? SW.wind.t : 0,
        Vm = SW.wind && SW.wind.mean ? SW.wind.mean(RO_TOP - 140, rowc) : rowc;
      for (const c of roClouds) {
        const f = roState(c.f, t),
          k = f.on ? smooth(0.08, 0.16, f.a) * smooth(0.65, 0.57, f.a) : 0;
        c.grp.visible = k > 0.01;
        if (!c.grp.visible) {
          c.sh.visible = false;
          continue;
        }
        const [cx, cz] = roLean(f, CLOUD_Y, Vm);
        c.grp.position.set(cx, CLOUD_Y, cz);
        c.grp.scale.setScalar(0.45 + 0.55 * k);
        c.mat.opacity = 0.95 * k;
        castShadow(c, cx, CLOUD_Y, cz, 440 * (0.45 + 0.55 * k), k);
      }
    });
    // 8) Cloud streets: lines of cumulus lined up with the wind at cloud base, a long band of lift under each (strongest
    //    under the puffs, which drift along the line with the wind) and strong sink in the bands between streets. Most days have none; some
    //    have one or two; on rare days (~1 in 12) the sky is mostly streets and many of the ordinary thermals are suppressed. They need wind:
    //    none in calm air, at most a couple in light wind. Spacing 2.6-3.4 km, lift band ~350 m either side of the line, 1.8-2.8 m/s; sink
    //    between 0.9-1.4 m/s, from ~100 m above the ground up to cloud base. Each street's puffs cast shadows and are on the pilots' list.
    const ST = { day: 'none', list: [], dx: 0, dz: 1 },
      STREET_W = 350,
      ST_LEN = 9000;
    const stDir = () => {
      const V = SW.wind && SW.wind.mean ? SW.wind.mean(CB - 200, stw) : null;
      if (!V || V.speed < 1.5) return null;
      ST.dx = V.x / V.speed;
      ST.dz = V.z / V.speed;
      return V;
    };
    const stw = { x: 0, z: 0, speed: 0 };
    const stGroups = [];
    function rollStreets(seed) {
      const rr = U.makeRand((seed ^ 0x51ee7) >>> 0),
        wl = SW.wind ? SW.wind.level : 2,
        d = rr();
      ST.day = wl === 0 ? 'none' : d < 0.08 && wl >= 2 ? 'streets' : d < 0.4 ? 'some' : 'none';
      ST.list = [];
      const V = stDir();
      if (!V) ST.day = 'none';
      if (ST.day !== 'none') {
        const px = -ST.dz,
          pz = ST.dx; // across the wind
        const span = 3000 * (0.87 + 0.26 * rr()),
          n = ST.day === 'streets' ? 8 : 1 + (rr() < 0.4 ? 1 : 0);
        // across-wind offsets of the course country's centre (x ~ 4,000) and extent (~ +-11 km along the ridge)
        const c0 = 4000 * px + -1500 * pz,
          first = ST.day === 'streets' ? c0 - span * 3.5 + span * rr() : c0 + (rr() - 0.5) * 14000;
        for (let i = 0; i < n; i++)
          ST.list.push({ c: first + i * span, S: 1.8 + 1.0 * rr(), sink: 0.9 + 0.5 * rr(), ph: rr() * 100, half: span / 2 });
        if (ST.day === 'streets') {
          roTherms.forEach((f, i) => {
            if (i < RO_N0 && rr() < 0.6) f.S = 0;
          });
          const sq = U.makeRand((seed ^ 0x5017) >>> 0);
          for (let i = RO_N0; i < roTherms.length; i++) if (sq() < 0.6) roTherms[i].S = 0;
        } // a street day: many ordinary thermals do not get going
      }
      // the puffs you see (and their shadows): rebuilt for the day
      stGroups.forEach(g => {
        if (g.grp.parent) g.grp.parent.remove(g.grp);
        g.mat.dispose();
        g.cs.forEach(c => {
          const i = shadowers.indexOf(c);
          if (i >= 0) shadowers.splice(i, 1);
        });
      });
      stGroups.length = 0;
      ST.list.forEach(st => {
        const grp = new THREE.Group(),
          mat = new THREE.SpriteMaterial({ map: api.cloudTex, transparent: true, opacity: 0.92, depthWrite: false, fog: false });
        mat.color.setScalar(1.25);
        const g = { st, grp, mat, cs: [] };
        for (let a = -ST_LEN; a <= ST_LEN; a += 420) {
          const k = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(a / 700 + st.ph));
          if (k < 0.62 && rr() < 0.5) continue; // gaps in the line
          for (let q = 0; q < 3; q++) {
            const sp = new THREE.Sprite(mat),
              sz = (260 + rr() * 220) * k;
            sp.scale.set(sz, sz * 0.55, 1);
            sp.position.set(a + (rr() - 0.5) * 200, (rr() - 0.2) * 90, (rr() - 0.5) * 260);
            grp.add(sp);
          }
          if (Math.round(a / 420) % 2 === 0) {
            const c = { x: 0, z: 0, r: 1, op: 0, a, k };
            shadowers.push(c);
            g.cs.push(c);
          }
        }
        add(grp);
        stGroups.push(g);
      });
    }
    // Lift (+) or sink (-) from the streets at P.
    function streetLift(P) {
      if (!ST.list.length) return 0;
      const V = stDir();
      if (!V) return 0;
      const agl = P.y - gridH(P.x, P.z);
      if (agl < 60 || P.y > CB + 40) return 0;
      const px = -ST.dz,
        pz = ST.dx,
        c = P.x * px + P.z * pz,
        a = P.x * ST.dx + P.z * ST.dz,
        t = SW.wind ? SW.wind.t : 0;
      let best = null,
        bd = 1e9;
      for (const st of ST.list) {
        const d = Math.abs(c - st.c);
        if (d < bd) {
          bd = d;
          best = st;
        }
      }
      if (Math.abs(a) > ST_LEN + 1500) return 0;
      const endK = smooth(ST_LEN + 1500, ST_LEN, Math.abs(a)),
        top = smooth(CB + 40, CB - 120, P.y);
      if (bd < STREET_W) {
        // under the street: the puffs drift along it with the wind (stronger under a puff)
        const puff = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin((a - V.speed * 0.6 * t) / 700 + best.ph));
        return best.S * puff * (1 - (bd / STREET_W) ** 2) * smooth(80, 450, agl) * top * endK;
      }
      const lone = ST.list.length === 1,
        half = lone ? 1300 : best.half;
      if (bd > half) return 0; // (a lone street: sink only beside it)
      const f = clamp((bd - STREET_W) / (half - STREET_W), 0, 1); // 0 at the street's edge .. 1 half way to the next (or 1.3 km out from a lone one)
      return -best.sink * (lone ? Math.sin(Math.PI * f) : Math.sin((Math.PI / 2) * f)) * smooth(60, 250, agl) * top * endK;
    }
    api.addLift(streetLift);
    api.onUpdate(() => {
      // the puffs sit at cloud base along each line; their shadows follow the ones near you
      if (!stGroups.length) return;
      const V = stDir(),
        on = !!V;
      for (const g of stGroups) {
        g.grp.visible = on;
        if (!on) {
          g.cs.forEach(c => {
            c.op = 0;
          });
          continue;
        }
        const px = -ST.dz,
          pz = ST.dx,
          ang = Math.atan2(ST.dx, ST.dz);
        g.grp.position.set(px * g.st.c, CLOUD_Y, pz * g.st.c);
        g.grp.rotation.set(0, ang - Math.PI / 2, 0); // the sprites' local x runs along the wind
        if (!SW.FEAT.cloudShadows) {
          g.cs.forEach(c => {
            c.op = 0;
          });
          continue;
        }
        for (const c of g.cs) {
          const x = px * g.st.c + ST.dx * c.a,
            z = pz * g.st.c + ST.dz * c.a,
            g0 = gridH(x, z),
            up = (CLOUD_Y - g0) / SUNV[1];
          c.x = x - SUNV[0] * up;
          c.z = z - SUNV[2] * up;
          c.r = 260 * c.k;
          c.op = 0.55 * c.k;
        }
      }
    });
    api.onUpdate(() => SW.cloudShade.set(shadowers, api.camera)); // the nearest shadows go to the shaders
    rollThermals(2024); // the first layout; then a new one every flight
    SW.worlds.lookout.newFlight = () => rollThermals(Math.floor(Math.random() * 1e9));
    SW.lookoutLift = { weak, pockets, therm, hot, big, clouds, streets: ST, sun: SUN, sunHeat };
    SW.lookoutLift.foothill = fhTherms;
    SW.lookoutLift.route = roTherms;
    // The other cross-country pilots (src/modes/rivals.js) climb in the thermals working right now: ridge, cloud, foothill, approach and route thermals.
    // These are the same thermals you fly (the lift functions above); g0 + lk say how the column leans downwind with height (core at height y =
    // source + wind(y) * lk * (y - g0)), so the pilots look for the core where it really is. Their climb is the real lift where they fly.
    SW.worlds.lookout.rivalThermals = t => {
      const out = [],
        wl = SW.wind ? SW.wind.level : 2,
        Vm = SW.wind && SW.wind.mean ? SW.wind.mean(CB, cwm) : cwm;
      for (const f of roTherms) {
        roState(f, t);
        if (f.on && f.life > 0.3)
          out.push({ x: f.x, z: f.z, r: f.R, w: f.S * RO_K[wl] * f.life, top: CBASE - 30, g0: f.g0, lk: 0.3 / 2.8 });
      }
      for (const f of fhTherms) {
        fhState(f, t);
        if (f.on && f.life > 0.3)
          out.push({ x: f.x, z: f.z, r: f.R, w: f.S * FH_K[wl] * f.life, top: CBASE - 30, g0: f.g0, lk: 0.3 / 2.8 });
      }
      for (let s = 0; s < RT_N[wl]; s++)
        for (let j = 0; j < 2; j++) {
          const o = rtState(rtSlots[s], j, t);
          if (o.on && o.life > 0.3)
            out.push({ x: o.x, z: o.z, r: o.R, w: o.S * RT_K[wl] * o.life, top: CBASE - 30, g0: o.g0, lk: 0.3 / 2.5 });
        }
      for (const c of clouds) {
        const o = cloudState(c, t);
        if (o.top > 0.5 && o.bot < 0.3 && !o.dis) {
          const x = o.x + Vm.x * o.age * CL_DRIFT,
            z = o.z + (Vm.z * CL_DRIFT + anaDrift()) * o.age,
            g = gridH(x, z);
          out.push({
            x,
            z,
            r: o.R,
            w: o.S * o.S0,
            top: CB - 60,
            ymin: g + (CB + 60 - g) * o.bot + 60,
            cd: { ox: o.x, oz: o.z, age: o.age, k: CL_DRIFT, ana: anaDrift() }
          });
        }
      } // (cd: the column moves with the air at each height) // (cloud thermals: only from their base up)
      for (const th of big) {
        const k = life(th, t);
        if (k > 0.5 && !th.y0)
          out.push({ x: th.x, z: th.z, r: th.R, w: 2.0 * th.S * k, top: CBASE - 230, dage: ((t + th.ph) % th.T) - th.T / 2 });
      } // (dage: drifts with the wind as it ages)
      if (ST.list.length && stDir())
        for (const st of ST.list)
          for (let a = -ST_LEN; a <= ST_LEN; a += 900) {
            // cloud streets: a point under each stretch of the line
            const x = -ST.dz * st.c + ST.dx * a,
              z = ST.dx * st.c + ST.dz * a;
            if (x < OX(-9000) || x > X_END + 1500) continue;
            out.push({ x, z, r: STREET_W, w: st.S * 0.8, top: CB - 60, ymin: gridH(x, z) + 250 });
          }
      return out.filter(q => q.w >= 1.5); // the ones worth stopping for (each pilot's strategy has its own limit: src/modes/rivals.js)
    };
    SW.lookoutLift.geo = { rimZ, crestY, sandBrowZ, wReal }; // (tests and the dev viewer)
    SW.lookoutLift.ridgeTherm = { slots: rtSlots, state: rtState };
    // Thermal strength by altitude (m above sea level -> peak core lift, m/s): weak in the valley, stronger with height; 1.27 m/s (250 fpm) at launch
    // altitude for generic air and never more below it. Hot sources reach ~610 fpm at launch height. Both peak ~3 m/s near 4,500 ft, gone by 5,500 ft.
    const thP = U.monotone([
      [207, 0.25],
      [616, 1.27],
      [1005, 2.3],
      [1372, 3.0]
    ]);
    // (Build 429: up to cloud base like every other thermal; was gone by 5,500 ft)
    const thCap = y => (y >= CBASE ? 0 : thP(clamp(y, 207, 1372)) * smooth(CBASE, CBASE - 226, y));
    const hotP = U.monotone([
      [207, 0.55],
      [420, 2.0],
      [616, 3.1],
      [1005, 3.6],
      [1372, 3.8]
    ]);
    const hotCap = y => (y >= CBASE ? 0 : hotP(clamp(y, 207, 1372)) * smooth(CBASE, CBASE - 226, y));
    const wr = { x: 0, z: 0, speed: 0 },
      wr2 = { x: 0, z: 0, speed: 0 },
      wm = { x: 0, z: 0, speed: 0 },
      WREF = 6.0;
    const LZ_PROF = U.monotone([
      [61, 0],
      [100, 0.5],
      [152, 1.2],
      [213, 2.4],
      [300, 2.8],
      [457, 3.3],
      [520, 2.2],
      [610, 0]
    ]); // LZ lift (m/s) by height above the field
    // A wooded stretch of brow with no rock face makes less ridge lift (0.72), then much less ("where there
    // isn't a strong cliff side on the ridge the ridge lift should be much weaker"): NO_ROCK_K of the rock-face lift there.
    const NO_ROCK_K = 0.3,
      // (the real ground's own slopes drive the lift where a dem set covers the brow)
      gapK = x => lerp(lerp(NO_ROCK_K, 1, Math.abs(x) <= WALL.x ? nearK(x) : cliffK(x)), 1, demX(x));
    const RL = (RLk = SW.ridgeLift.make({
      height: (x, z) => SW.worlds.lookout.height(x, z),
      xCompass: 30,
      sun: () => SUN,
      cover: canopyCover,
      share: (x, z) => {
        const J = SW.joined;
        if (!J) return 1;
        const o = J.L2H(x, z, shQ);
        return SW.engine.world === SW.worlds.lookout ? 1 - J.HW(o.x, o.z) : 1 - J.HA(o.x, o.z);
      },
      faceK: (x, z) => {
        const d = Math.abs(rimZ(x) - z);
        return d < 400 ? lerp(gapK(x), 1, smooth(200, 400, d)) : 1;
      }
    }));
    SW.ridgeLift.inst.lookout = RL; // (audits, dev viewer)
    api.setLift(P => {
      let L = 0;
      const t = SW.wind ? SW.wind.t : 0,
        r = rimZ(P.x) - P.z,
        sl = (rimZ(P.x + 5) - rimZ(P.x - 5)) / 10;
      const W = SW.wind && SW.wind.at ? SW.wind.at(RIM, wr) : null; // ridge lift is driven by the wind at ridge height blowing into the face, gusts included
      const intoF = w => clamp((w.z - w.x * sl) / Math.sqrt(1 + sl * sl) / WREF, 0, 1.4),
        wfS = W ? intoF(SW.wind.mean(RIM, wr2)) : 0;
      // into-face wind as a fraction of High: the steady wind plus a third of the gusts, so the lift is steady
      const wf = W ? Math.min(1.2, wfS + 0.35 * (intoF(W) - wfS)) : 0;
      let wallL = 0,
        bigL = 0,
        cloudL = 0;
      // Ridge lift, lee sink and rotor ("one system everywhere"): src/world/ridge-lift.js reads every slope of the joined map
      // (the brow, Sand Mountain, Raccoon, Walden, the milk run's ridges) from the ground itself, wind into the face x slope x ridge size x sun.
      // It replaced the hand-drawn brow band and the Sand Mountain lee sink. (It adds itself to SW.liftDbg.ridge.)
      wallL = RL.lift(P);
      L += wallL;
      // in Medium/High the face air swamps the random pockets and sink rings near launch
      const wallK = 1 - 0.8 * smooth(0.45, 0.8, wf) * smooth(320, 160, r) * smooth(-20, 20, r);
      const agl = P.y - gridH(P.x, P.z);
      L = launchAirLift(L, P, t, agl, wallK); // the patchy air near launch
      ({ L, bigL } = valleyPocketLift(L, bigL, P, t, agl)); // valley pockets and the big approach thermals
      ({ L, bigL } = lzColumnLift(L, bigL, P)); // the column over the LZ
      {
        const ag = P.y - gridH(P.x, P.z);
        if (ag > 15) {
          cloudL = cloudLift(P, t, ag);
          L += cloudL;
          if (SW.liftDbg) SW.liftDbg.cloud += cloudL;
        }
      } // the cloud thermals (the strongest lift)
      {
        const ag = P.y - gridH(P.x, P.z);
        const rtL = ridgeThermLift(P, t, ag) + footThermLift(P, t, ag) + routeThermLift(P, t, ag);
        L += rtL;
        bigL += rtL;
      } // the ridge and foothill thermals
      if (SW.liftDbg) SW.liftDbg.false += L - wallL - bigL - cloudL; // (dev lift viewer: the small punchy pockets are the false thermals)
      return L;
    });

    /* Lift parts for the function above. Each takes the running total L (and bigL, the part shown as "big" in the dev lift viewer) and
       returns it with its own lift added, in the same order as before, so the sums stay exactly the same. */
    // The patchy air near launch (8 to 360 m above the ground): the weak spots and punchy pockets from rollLaunchAir().
    function launchAirLift(L, P, t, agl, wallK) {
      if (agl > 8 && agl < 360) {
        // patchy air near launch
        const eW = smooth(12, 50, agl) * smooth(330, 210, agl) * wallK,
          eP = smooth(15, 60, agl) * smooth(260, 160, agl) * wallK;
        for (const w of weak) {
          const dx = P.x - w.x,
            dz = P.z - w.z,
            d2 = dx * dx + dz * dz;
          if (d2 < 7000) L += eW * w.S * life(w, t) * pocket(d2, w.R, w.sink);
        }
        for (const q of pockets) {
          const dx = P.x - q.x,
            dz = P.z - q.z,
            d2 = dx * dx + dz * dz;
          if (d2 < 900) L += eP * q.S * life(q, t) * pocket(d2, q.R, q.sink);
        }
      }
      return L;
    }
    // The valley pockets (rollValleyThermals, rollRidgeFalseThermals, rollCabinThermals ...) and the big approach thermals
    // (rollBigThermals): each pocket drifts downwind as it ages and fades out in the lee of a brow. Sums are capped where pockets overlap.
    function valleyPocketLift(L, bigL, P, t, agl) {
      const cap = thCap(P.y),
        hc = hotCap(P.y);
      if (cap > 0) {
        const widen = 1 + 0.15 * clamp((P.y - 300) / 1100, 0, 1); // pockets broaden a little with height
        const Vm = SW.wind && SW.wind.mean ? SW.wind.mean(P.y, wm) : wm; // pockets drift downwind with the air as they age
        // Build 429 (fix the hand-placed thermals that clash with the weather): each pocket forms over its source and only then drifts
        // downwind (it used to start upwind of it), breaks up once the wind has carried it a few hundred metres, and dies out in the lee
        // rotor and the wind shadow behind a brow (ridge-lift.js), as the weather's own air does there.
        const ri = RL.info(P),
          leeK = 1 - smooth(0.1, 0.6, Math.max(ri.lee, ri.shadow));
        let pos = 0,
          neg = 0,
          hpos = 0,
          hneg = 0,
          bpos = 0,
          bneg = 0;
        for (const th of therm) {
          const big = th.kind === 'big',
            age = (t + th.ph) % th.T,
            dr = big ? (0.3 * Math.max(0, P.y - (th.g0 === undefined ? (th.g0 = gridH(th.x, th.z)) : th.g0))) / 2.8 : age,
            cx = th.x + Vm.x * dr,
            cz = th.z + Vm.z * dr,
            R = th.R * widen,
            dx = P.x - cx,
            dz = P.z - cz,
            d2 = dx * dx + dz * dz; // (big: the wide approach thermals are columns that lean downwind with height like the weather's, rather than drift)
          if (d2 > 4.84 * R * R) continue;
          if (th.y0 && P.y < th.y0) continue; // a thermal with a base (over launch)
          const gone = big ? 0 : Vm.speed * age,
            far = 450,
            // (fhOff: a knob's pockets work in the gaps between its foothill thermal's cycles, not inside its core)
            fhOff = th.fh ? 1 - fhState(th.fh, t).life : 1;
          const v =
            leeK *
            fhOff *
            smooth(far + 350, far, gone) *
            (th.y0 ? smooth(th.y0, th.y0 + 50, P.y) : 1) *
            th.S *
            life(th, t, Vm.speed) *
            (th.kind === 'big' ? (d2 > 2.56 * R * R ? 0 : (u => (u > 0 ? u : u * th.sink))(bigCore(d2, R))) : pocket(d2, R, th.sink));
          if (th.kind === 'big') {
            if (v > 0) bpos += v;
            else bneg += v;
          } else if (th.kind === 'hot') {
            if (v > 0) hpos += v;
            else hneg += v;
          } else if (v > 0) pos += v;
          else neg += v;
        }
        const [d, sn] = roadDist(P.x, P.z); // small punchy pulses along Burkhalter Gap Rd
        if (d < 45 && agl < 300)
          pos +=
            (0.8 *
              Math.pow(Math.max(0, Math.sin(t * 2.6 + sn * 0.05)), 3) *
              smooth(45, 12, d) *
              smooth(8, 50, agl) *
              smooth(300, 150, agl)) /
            cap;
        bigL = (Math.min(bpos, 1) + Math.max(bneg, -0.5)) * bigCap(P.y) * smooth(5, 60, agl);
        L += bigL; // the real approach thermals
        L +=
          // caps hold where pockets overlap; weaker right near the ground
          (Math.min(pos, 1) * cap + Math.max(neg, -0.5) * cap + Math.min(hpos, 1) * hc + Math.max(hneg, -0.5) * hc) * smooth(15, 220, agl);
      }
      return { L, bigL };
    }
    function lzColumnLift(L, bigL, P) {
      {
        // Lift over the LZ: none below 200 ft AGL, then it builds steadily up to 1,500 ft. Below 500 ft it only bothers a landing
        // (~1.2 m/s at most, under a glider's sink); from ~700 ft it is enough to climb out (~2.4 m/s); strongest ~3.3 m/s at 1,500 ft, gone by ~2,000 ft.
        const ag = P.y - LZY,
          m = lzM(P.x, P.z),
          wide = 1.5 + 0.5 * smooth(61, 457, ag); // the column widens a little with height
        if (m < wide && ag > 61 && ag < 610) {
          const lzL = LZ_PROF(ag) * smooth(wide, wide - 0.5, m);
          L += lzL;
          bigL += lzL;
        }
      }
      return { L, bigL };
    }
  }

  /* The sun: the real sun over Lookout Mountain on a soaring day between April and September, some time between noon and
     2 pm (Eastern Daylight Time), picked every time the world loads. It lights the sky and the ground, casts the cloud shadows and heats the
     ground (sunHeat in build: slopes facing it and open fields make the best thermals). NOAA's approximate solar position. */
  const SUN = { doy: 152, hour: 13, elev: 70, az: 160 };
  function sunAt(doy, hour) {
    // hour = EDT (UTC-4) clock time; returns [x, y, z] in the game frame (+x = compass 30, +z = compass 120)
    const LAT = (34.69 * Math.PI) / 180,
      LON = -85.36,
      g = ((2 * Math.PI) / 365) * (doy - 1 + (hour + 4 - 12) / 24);
    const eq =
      229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const dec =
      0.006918 -
      0.399912 * Math.cos(g) +
      0.070257 * Math.sin(g) -
      0.006758 * Math.cos(2 * g) +
      0.000907 * Math.sin(2 * g) -
      0.002697 * Math.cos(3 * g) +
      0.00148 * Math.sin(3 * g);
    const tst = hour * 60 + eq + 4 * LON + 240,
      ha = ((tst / 4 - 180) * Math.PI) / 180;
    const ce = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(ha),
      el = Math.asin(clamp(ce, -1, 1));
    const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(LAT) - Math.tan(dec) * Math.cos(LAT)) + Math.PI; // from north, clockwise
    SUN.elev = (el * 180) / Math.PI;
    SUN.az = (az * 180) / Math.PI;
    const h = Math.cos(el),
      b = az - (30 * Math.PI) / 180;
    return [h * Math.cos(b), Math.sin(el), h * Math.sin(b)];
  }
  function rollSun() {
    SUN.doy = 91 + Math.floor(Math.random() * 183);
    SUN.hour = 12 + 2 * Math.random();
    const v = sunAt(SUN.doy, SUN.hour),
      s = SW.worlds.lookout.sun;
    s[0] = v[0];
    s[1] = v[1];
    s[2] = v[2];
  }
  const OPEN_TP = { cc: OLD(-5100, -150), sand: OLD(-300, -3900) }; // open class turnpoints (see xcOpen)

  /* South valley turnpoints ("3 new tasks for sport and open at Lookout ... more south down the valley flying,
     going over cloudland and such especially for open class"). Real places in the real frame (x = metres along compass 30 from the launch
     brow, so south down the valley is -x): Cloudland Canyon's mouth (OPEN_TP.cc), the brow south of the canyon, Trenton where GA-136 meets
     I-59 (a -4,000, c -4,125, the same point the road trace uses), I-59 further down the valley (its traced line), and Sand Mountain's
     plateau across the valley. Nothing past x -12.5 km: the roads, towns and the south thermals end at about -13 km. */
  const midV = (x, f) => lerp(rimZ(x) - RF, sandBrowZ(x) + SF, f); // across the valley floor: 0 = foot of Lookout's face, 1 = foot of Sand Mountain's
  const I59C = a =>
    U.monotone([
      [-12500, -3000],
      [-9000, -3875],
      [-6500, -4000],
      [-4000, -4125]
    ])(a); // I-59's line down the valley (real c)
  const SOUTH_TP = {
    brow: x => ({ x, z: rimZ(x) - 60 }), // in the ridge lift off the brow
    trenton: () => ({ x: xOfA(-4000), z: gameZ(-4000, -4125) }),
    i59: a => ({ x: xOfA(a), z: gameZ(a, I59C(a)) }),
    sand: (x, inn) => ({ x, z: onSand(x, sandBrowZ(x), inn) })
  };
  SW.worlds.lookout = {
    key: 'lookout',
    name: 'Lookout',
    sub: '2,020 ft · 1,340 ft AGL',
    tag: 'LOOKOUT MTN · GA',
    cloudBase: SW.CLOUD.base, // lift dies out at cloud base, rough sinking air in cloud (engine-world.js cloudAir / cloudTurb)
    blurb:
      'Run down the concrete radial ramp at McCarty\u2019s Bluff, work the lift along the sandstone brow, then glide the forested ridge past Burkhalter Gap to the flight park LZ.',
    seed: 31,
    near: { x0: -1700, x1: 1700, z0: -2300, z1: 500, gx: 340, gz: 280 },
    // 40 m terrain along the whole ridge and over Sand Mountain's brow (open class route; real scale)
    mid: { x0: -13300, x1: 17100, z0: -7000, z1: 2600, gx: 760, gz: 240 },
    far: { x0: -16500, x1: 75000, z0: -43000, z1: 8000, gx: 572, gz: 319 },
    maxH: 860, // (a height cache for sampleH: the whole region out to Henson's Gap)
    // (cell 10, base 2: 40 m cells as before; one finer level, 20 m, on PC only, where tileFiner says so: the dem sets' real ground) //
    // (phone: split later, ~20 fewer tiles a frame) // streamed terrain (terrain-tiles.js), on the 40 m mid grid
    tiles: { x0: -16500, z0: -43000, roots: [5, 3], levels: 7, cell: 10, base: 2, k: SW.FEAT.fineTiles ? 1.4 : 1.0 },
    treeFar: { z0: -16800, z1: 6000 }, // (far trees: the old far band)
    canopyFarK: 0.32, // solid forest on the streamed tiles, darkened to the canopy's look (it shows only out to ~3 km)
    sun: [0.5, 0.55, 0.35],
    rollSun,
    sunColor: 0xfff0d8,
    sunInt: 3.0,
    hemi: [0xc4dcff, 0x5d5a40, 1.1],
    skyGrad: { top: 0x2b66c4, mid: 0x5b93d8, hor: 0xb4cde4 }, // a clear, deep blue soaring sky
    haze: 0xb4cde4,
    fog: 0.00018,
    exposure: 0.62,
    sky: { turbidity: 5, rayleigh: 1.4, mie: 0.006, g: 0.82 },
    cabinGroups: () => cabins().groups, // (the Burkhalter cabin groups: for tools and the dev views)
    rowTrees: () => {
      // ("more trees beneath the launch"): extra woods on the slope under the face either side of launch,
      // placed from their own seed (the scatter's own budget spreads its 20,000 trees over the whole near map, so it was thin here).
      // Short near the foot (treeScaleAt), none on the paraglider slope, the apron line or the roads.
      const rr = U.makeRand(6161),
        out = [];
      for (let k = 0; k < 4200 && out.length < 1600; k++) {
        const x = lerp(-420, 420, rr()),
          r = 14 + Math.pow(rr(), 1.3) * 150,
          z = rimZ(x) - r,
          s0 = 0.65 + rr() * 0.7;
        if (
          (Math.abs(x) < RAMP.wF + 6 && r < APRON + 3) ||
          roadDist(x, z)[0] < 14 ||
          rr() > smooth(0, 9, r) * (0.55 + 0.45 * forestMask(x, z) + 0.3)
        )
          continue;
        const s = 0.6 * s0 * lerp(0.5, 1, Math.max(smooth(8, 70, r), smooth(600, 420, Math.abs(x)))) * belowK(x, r);
        out.push({ x, z, s, s2: s * (0.9 + 0.2 * rr()) });
      }
      // woods right behind Scenic Hwy along the launch stretch, clear of the houses and the launch site's lot and shop
      for (let k = 0, m = 0; k < 3000 && m < 900; k++) {
        const x = lerp(-480, 330, rr()),
          z = roadZ(x) + 6 + rr() * 75,
          s0 = 0.65 + rr() * 0.7,
          s2k = 0.9 + 0.2 * rr();
        if (LAUNCH_HOUSES.some(h => Math.abs(h.x - x) < 13 && Math.abs(h.z - z) < 13)) continue;
        out.push({ x, z, s: 0.6 * s0, s2: 0.6 * s0 * s2k });
        m++;
      }
      // ("more trees on the cliff side of the road north of launch past the paraglide launch")
      for (let k = 0, m = 0; k < 900 && m < 260; k++) {
        const x = lerp(46, 430, rr()),
          r = -2.5 - rr() * 18,
          z = rimZ(x) - r,
          s0 = 0.65 + rr() * 0.6;
        if (z > roadZ(x) - 6 || (x < 54 && r > -8)) continue; // (the paraglider slope's streamer)
        out.push({ x, z, s: 0.6 * s0, s2: 0.6 * s0 * (0.9 + 0.2 * rr()) });
        m++;
      }
      // ("trees ... growing up closer to the bottom of the ramp ... the tree tops should be right up to the net"): a stand under the
      // apron whose tops reach the catch net at the apron's foot (NET_Y), from their own seed.
      {
        const nr = U.makeRand(7373),
          netY = apronY(RAMP.zE - APRON);
        for (let k = 0, m = 0; k < 400 && m < 70; k++) {
          const x = lerp(-RAMP.wF - 16, RAMP.wF + 16, nr()),
            r = APRON + 3 + Math.pow(nr(), 1.4) * 34,
            z = rimZ(x) - r;
          const top = netY - 0.6 - 2.5 * nr() - 0.12 * Math.max(0, r - APRON - 6),
            s2 = (top - height(x, z)) / 17;
          if (s2 < 0.6 || s2 > 3.4 || out.some(q => Math.hypot(q.x - x, q.z - z) < 4.5)) continue;
          out.push({ x, z, s: Math.min(1.6, s2 * 0.62), s2 });
          m++;
        }
      }
      // ("a couple trees between the office and launch almost right on the edge")
      for (const [x, r, s] of [
        [-27.5, 2.2, 0.85],
        [-24, 1.5, 0.7],
        [-31.5, 1.8, 0.6]
      ])
        out.push({ x, z: rimZ(x) + r, s, s2: s * 1.05 });
      for (const t of LZL.handTrees(U.makeRand(7272), lzXZ)) out.push(t); // the LZ's yards and RV park (lookout-lz.js)
      return out;
    },
    shadowTint: [0.45, 0.5, 0.64],
    snowyTrees: false,
    treeCount: 20000,
    farTrees: 5000,
    treeScale: 0.6,
    corridorScale: 0, // (corridor 0: the race rings fly over the trees, so no strip is cut through the forest)
    // Start point on the ramp: further back in light wind, closer to the red line (end of the ramp) the stronger the wind.
    // Wind level None / Weak / Medium / High -> 9 / 7 / 5 / 3 m behind (even calm starts halfway down the 18 m ramp) the red line; takeoff ~0.4 m past it.
    launchStreamers: [{ x: PG.b + 1.5, z: rimZ(PG.b + 1.5) + 3 }], // the paraglider slope's own streamer, at its far side by the lip (src/render/streamer.js)
    // (wF, wB: half widths at the red line and the top, for the streamers and windsock: src/render/streamer.js) the other XC pilots queue
    // behind it and launch off it one at a time (src/modes/rivals.js)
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
        return this.back + 1.2;
      } /* (takeoff ~1 m down the apron, as the ground falls away) */
    },
    timeBase: 600, // (the race: 30 points a second under 10 minutes)
    // (race mode off for now, back on the backlog as SOS-47.) Rename raceOff back to race to bring the menu row back.
    raceOff: { name: 'Race', sub: '12 gates, launch to Covenant, 7 km' },
    // 3 mph from the N at the valley floor -> 25 mph from the NW at 4,000 ft (launch faces NW, so N is 45 deg to the right of the heading)
    wind: { alt0: 207, alt1: 1219, mph0: 3, mph1: 25, from0: 45, from1: 0, compass: 300 },
    noGrass: (x, z) =>
      lzM(x, z) < 1.08 ||
      (Math.abs(x) < RAMP.wF + 12 && z > RAMP.zE - 8 && z < RAMP.zB + 30) ||
      // (and the launch site: set-up field, office, gravel lot) // no tufts on the ramp and launch pad, or in the mown LZ
      (x > -152 && x < 38 && z > RZ0 - 4 && z < RZ0 + 25),
    // Cross-country: five points, in order. Ridge turnpoints sit 60 m out from the brow, in the ridge lift. Scored with the
    // free-flight points plus big turnpoint/goal points (src/sim/free-score.js); no rival pilots here (solo). Climb window before the start: src/modes/xc.js.
    xcTask: {
      name: 'Lookout valley loop',
      sub: 'valley loop, 10 km · no Stunt Wing',
      ref: 900,
      noStunt: true,
      base: 1830,
      tps: [
        { x: 805, z: rimZ(805) - 60, r: 200, name: 'NORTH RIDGE' }, // half a mile north along the ridge
        { x: -1609, z: rimZ(-1609) - 60, r: 200, name: 'SOUTH RIDGE' }, // a mile south along the ridge
        { x: -1400, z: -1650, r: 250, name: 'SOUTH FIELD' }, // an open field in the valley south of the LZ
        {
          x: lzXZ(480, -520).x + 1609 * Math.cos(Math.PI / 6),
          z: lzXZ(480, -520).z - 1609 * Math.sin(Math.PI / 6),
          r: 250,
          name: 'NORTH OF FOOTHILLS'
        }
      ], // a mile due north of the foothills behind the LZ (north = +x cos30, -z sin30 here)
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    // Open class task: same first turnpoint, then south down the ridge to the north end of Cloudland Canyon, across the
    // valley to Sand Mountain, back north along Sand Mountain, back over launch, and goal at the LZ. Coordinates checked against the terrain (canyon mouth
    // opens at x ~ -5,700; Sand Mountain's brow runs at z ~ -3,400 here).
    xcOpen: {
      name: 'Lookout open class',
      sub: 'Cloudland, Sand Mtn, launch, 18 km',
      ref: 1500,
      base: 1830,
      tps: [
        { x: 805, z: rimZ(805) - 60, r: 200, name: 'NORTH RIDGE' },
        { x: OPEN_TP.cc.x, z: OPEN_TP.cc.z, r: 300, name: 'CLOUDLAND CANYON N' },
        { x: OPEN_TP.sand.x, z: onSand(OPEN_TP.sand.x, OPEN_TP.sand.z, 200), r: 300, name: 'SAND MOUNTAIN' },
        { x: 0, z: rimZ(0) - 40, r: 250, name: 'LAUNCH' }
      ], // last turnpoint back over launch, then goal at the LZ
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    // Second open class task: the same first turnpoint, then north-east up the ridge to Covenant College and out to
    // Point Park on the mountain's northern tip, back down Lookout Valley, over launch, and goal at the LZ.
    xcPoint: {
      name: 'Lookout open class: Point Park',
      sub: 'Covenant, Point Park, valley, launch, 31 km',
      ref: 2600,
      base: 1830,
      tps: [
        { x: 805, z: rimZ(805) - 60, r: 200, name: 'NORTH RIDGE' },
        { x: X_COV, z: rimZ(X_COV) - 60, r: 300, name: 'COVENANT COLLEGE' }, // in the ridge lift in front of Carter Hall
        { x: X_END, z: rimZ(X_END) + 100, r: 400, name: 'POINT PARK' }, // over the peace memorial on the point
        { x: OX(8000), z: rimZ(OX(8000)) - 2400, r: 300, name: 'LOOKOUT VALLEY' }, // the middle of the valley floor on the way home
        { x: 0, z: rimZ(0) - 40, r: 250, name: 'LAUNCH' }
      ],
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    // Three more open class tasks, all starting at NORTH RIDGE and ending over launch, then goal at the LZ:
    // a tour out over Sand Mountain's plateau, the ridge both ways (north then south), and a big triangle across the valley.
    xcSand: {
      name: 'Lookout open class: Sand Mountain',
      sub: 'Sand Mtn north, centre, south, launch, 18 km',
      ref: 1600,
      base: 1830,
      tps: [
        { x: 805, z: rimZ(805) - 60, r: 200, name: 'NORTH RIDGE' },
        { x: OX(2200), z: onSand(OX(2200), sandBrowZ(OX(2200)), 500), r: 300, name: 'SAND MTN NORTH' },
        { x: -800, z: onSand(-800, sandBrowZ(-800), 400), r: 300, name: 'SAND MTN CENTRE' },
        { x: OX(-3800), z: onSand(OX(-3800), sandBrowZ(OX(-3800)), 600), r: 300, name: 'SAND MTN SOUTH' },
        { x: 0, z: rimZ(0) - 40, r: 250, name: 'LAUNCH' }
      ],
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    xcRidge: {
      name: 'Lookout open class: ridge north and south',
      sub: 'north brow 3 mi, south brow 2.5 mi, launch, 18 km',
      ref: 1500,
      base: 1830,
      tps: [
        { x: 805, z: rimZ(805) - 60, r: 200, name: 'NORTH RIDGE' },
        { x: OX(4828), z: rimZ(OX(4828)) - 60, r: 300, name: 'NORTH BROW' },
        { x: OX(-4000), z: rimZ(OX(-4000)) - 60, r: 300, name: 'SOUTH BROW' },
        { x: 0, z: rimZ(0) - 40, r: 250, name: 'LAUNCH' }
      ],
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    xcTri: {
      name: 'Lookout open class: big triangle',
      sub: 'north brow, Sand Mtn, south brow, launch, 22 km',
      ref: 1900,
      base: 1830,
      tps: [
        { x: 805, z: rimZ(805) - 60, r: 200, name: 'NORTH RIDGE' },
        { x: OX(4500), z: rimZ(OX(4500)) - 80, r: 300, name: 'TRIANGLE NORTH' },
        { x: 800, z: onSand(800, sandBrowZ(800), 300), r: 300, name: 'TRIANGLE WEST · SAND MTN' },
        { x: OX(-3800), z: rimZ(OX(-3800)) - 80, r: 300, name: 'TRIANGLE SOUTH' },
        { x: 0, z: rimZ(0) - 40, r: 250, name: 'LAUNCH' }
      ],
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    // Four more sport class tasks: the open class style (NORTH RIDGE first, back over LAUNCH last, goal at the LZ) at about the
    // valley loop's length (~10 km). No Stunt Wing, like the valley loop.
    xcGap: {
      name: 'Lookout sport class: north ridge',
      sub: 'north brow, valley north, launch, 10 km · no Stunt Wing',
      ref: 900,
      noStunt: true,
      base: 1830,
      tps: [
        { x: 805, z: rimZ(805) - 60, r: 200, name: 'NORTH RIDGE' },
        { x: OX(3400), z: rimZ(OX(3400)) - 60, r: 250, name: 'NORTH BROW' }, // past Burkhalter Gap, in the ridge lift
        { x: 2000, z: rimZ(2000) - 1700, r: 250, name: 'VALLEY NORTH' }, // fields on the valley floor
        { x: 0, z: rimZ(0) - 40, r: 250, name: 'LAUNCH' }
      ],
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    xcSouth: {
      name: 'Lookout sport class: south ridge',
      sub: 'south brow, valley south, launch, 10 km · no Stunt Wing',
      ref: 900,
      noStunt: true,
      base: 1830,
      tps: [
        { x: 805, z: rimZ(805) - 60, r: 200, name: 'NORTH RIDGE' },
        { x: OX(-2800), z: rimZ(OX(-2800)) - 60, r: 250, name: 'SOUTH BROW' },
        { x: -2000, z: rimZ(-2000) - 1700, r: 250, name: 'VALLEY SOUTH' },
        { x: 0, z: rimZ(0) - 40, r: 250, name: 'LAUNCH' }
      ],
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    xcVTri: {
      name: 'Lookout sport class: valley triangle',
      sub: 'valley north, valley south, launch, 10 km · no Stunt Wing',
      ref: 900,
      noStunt: true,
      base: 1830,
      tps: [
        { x: 805, z: rimZ(805) - 60, r: 200, name: 'NORTH RIDGE' },
        { x: 1700, z: rimZ(1700) - 2300, r: 250, name: 'TRIANGLE NORTH' },
        { x: -1700, z: rimZ(-1700) - 2300, r: 250, name: 'TRIANGLE SOUTH' },
        { x: 0, z: rimZ(0) - 40, r: 250, name: 'LAUNCH' }
      ],
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    xcHop: {
      name: 'Lookout sport class: Sand Mountain hop',
      sub: 'Sand Mtn brow, launch, 10 km · no Stunt Wing',
      ref: 900,
      noStunt: true,
      base: 1830,
      tps: [
        { x: 805, z: rimZ(805) - 60, r: 200, name: 'NORTH RIDGE' },
        { ...hop(), r: 300, name: 'SAND MTN BROW' }, // just over Sand Mountain's brow, straight across the valley
        { x: 0, z: rimZ(0) - 40, r: 250, name: 'LAUNCH' }
      ],
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    /* Six south valley tasks (Build 464), free flights only for now (src/modes/comp.js: the competitions keep the tasks they
       had). Sport class (Falcon, Sport 3, no Stunt Wing): 12-17 km. Open class (Litespeed RX): 26-34 km, deep south. All goal at the LZ. */
    xcCloud: {
      name: 'Lookout sport class: Cloudland Canyon',
      sub: 'south brow, Cloudland Canyon, Trenton, 15 km \u00b7 no Stunt Wing',
      ref: 960,
      noStunt: true,
      base: 1830,
      tps: [
        { ...SOUTH_TP.brow(-3000), r: 250, name: 'SOUTH BROW' },
        { x: OPEN_TP.cc.x, z: OPEN_TP.cc.z, r: 300, name: 'CLOUDLAND CANYON' },
        { ...SOUTH_TP.trenton(), r: 300, name: 'TRENTON' }
      ],
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    xcSVal: {
      name: 'Lookout sport class: south valley',
      sub: 'south brow, Cloudland brow, I-59, Trenton, 18 km \u00b7 no Stunt Wing',
      ref: 1380,
      noStunt: true,
      base: 1830,
      tps: [
        { ...SOUTH_TP.brow(-3000), r: 250, name: 'SOUTH BROW' },
        { ...SOUTH_TP.brow(-6800), r: 300, name: 'CLOUDLAND BROW' },
        { ...SOUTH_TP.i59(-7500), r: 300, name: 'I-59 SOUTH' },
        { ...SOUTH_TP.trenton(), r: 300, name: 'TRENTON' }
      ],
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    xcCSand: {
      name: 'Lookout sport class: Cloudland and Sand Mountain',
      sub: 'Cloudland Canyon, Sand Mtn south, 18 km \u00b7 no Stunt Wing',
      ref: 1320,
      noStunt: true,
      base: 1830,
      tps: [
        { x: OPEN_TP.cc.x, z: OPEN_TP.cc.z, r: 300, name: 'CLOUDLAND CANYON' },
        { ...SOUTH_TP.sand(-5000, 300), r: 300, name: 'SAND MTN SOUTH' }
      ],
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    xcFar: {
      name: 'Lookout open class: far south brow',
      sub: 'Cloudland, far south brow, I-59, Trenton, 27 km',
      ref: 2040,
      base: 1830,
      tps: [
        { ...SOUTH_TP.brow(-3000), r: 250, name: 'SOUTH BROW' },
        { x: OPEN_TP.cc.x, z: OPEN_TP.cc.z, r: 300, name: 'CLOUDLAND CANYON' },
        { ...SOUTH_TP.brow(-12000), r: 400, name: 'FAR SOUTH BROW' },
        { ...SOUTH_TP.i59(-11000), r: 400, name: 'I-59 FAR SOUTH' },
        { ...SOUTH_TP.trenton(), r: 300, name: 'TRENTON' }
      ],
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    xcSSand: {
      name: 'Lookout open class: south valley and Sand Mountain',
      sub: 'Cloudland, I-59, Sand Mtn far south, Trenton, 27 km',
      ref: 2160,
      base: 1830,
      tps: [
        { x: OPEN_TP.cc.x, z: OPEN_TP.cc.z, r: 300, name: 'CLOUDLAND CANYON' },
        { ...SOUTH_TP.i59(-9500), r: 400, name: 'I-59 SOUTH' },
        { ...SOUTH_TP.sand(-11500, 400), r: 400, name: 'SAND MTN FAR SOUTH' },
        { ...SOUTH_TP.sand(-6500, 400), r: 400, name: 'SAND MTN SOUTH' },
        { ...SOUTH_TP.trenton(), r: 300, name: 'TRENTON' }
      ],
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    xcSTri: {
      name: 'Lookout open class: south triangle',
      sub: 'Cloudland, far south brow, Sand Mtn, launch, 32 km',
      ref: 2700,
      base: 1830,
      tps: [
        { x: OPEN_TP.cc.x, z: OPEN_TP.cc.z, r: 300, name: 'CLOUDLAND CANYON' },
        { ...SOUTH_TP.brow(-12500), r: 400, name: 'FAR SOUTH BROW' },
        { ...SOUTH_TP.sand(-8000, 400), r: 400, name: 'SAND MTN SOUTH' },
        { x: 0, z: rimZ(0) - 40, r: 250, name: 'LAUNCH' }
      ],
      goal: { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' }
    },
    /* Strong lift is rare (1,200 fpm+ almost never, never close to the ridge or low; only high up in a thermal's core).
       Where lifts overlap (thermal + ridge + pockets) they no longer simply add up: above a knee the total is squeezed toward a ceiling
       that grows with height above the ground (~3.6 m/s low down to ~6.2 m/s from ~1,000 m up) and is lower near the brow. */
    liftCap(P, L) {
      if (L <= 0) return L;
      const agl = P.y - height(P.x, P.z),
        nearR = smooth(600, 150, Math.abs(rimZ(P.x) - P.z)) * smooth(1000, 350, agl);
      const cap = lerp(3.6, 6.2, smooth(150, 1100, agl)) - 1.0 * nearR,
        knee = 0.75 * cap;
      return L <= knee ? L : knee + (cap - knee) * Math.tanh((L - knee) / (cap - knee));
    },
    /* Landing (final prompt, upright, flare, touchdown): down in the valley, never on the ridge, and (landing
       out) any open, flat field in front of the ridge, wherever the flight ends up: no trees or woods, gentle slope. Not on the mountain behind launch. */
    landable: (x, z) => height(x, z) < LZY + 60 || openField(x, z),
    openField,
    height,
    surface,
    standTop,
    color,
    treeDensity,
    treeScaleAt,
    treeNarrow,
    gates,
    build,
    canopy: canopyCover,
    canopyH: 10.5,
    canopyHAt,
    // the dem sets' real ground between the 40 m mid grid's points (engine drawnH / sampleH), and finer terrain tiles over them
    fine: DEMS.length
      ? (x, z, v) => {
          const q = demGame(x, z);
          return q.w > 0 ? lerp(v, q.h, q.w) : v;
        }
      : null,
    tileFiner: DEMS.length
      ? (x0, z0, s) => {
          if (x0 + s < DEMX[0] || x0 > DEMX[1]) return false;
          for (const [x, z] of [
            [x0, z0],
            [x0 + s, z0],
            [x0, z0 + s],
            [x0 + s, z0 + s],
            [x0 + s / 2, z0 + s / 2]
          ])
            if (demGame(x, z).w > 0.3) return true;
          return false;
        }
      : null,
    // Extra turbulence (added to 1 as a multiplier) behind the brow: the rotor over the top grows the further back and the lower you are.
    turbAt(P) {
      if (!SW.wind || !SW.wind.at) return 0;
      // Rotor over the LZ: low over the field the air churns; the gusts can be stronger than the wind itself, so its direction
      // switches and you get blown around. In direct proportion to the wind there (none in calm air), strongest below ~150 ft.
      const m = lzM(P.x, P.z);
      if (m < 1.8 && P.y < LZY + 220) {
        const Wl = SW.wind.mean(LZY + 30, turbW);
        return 4 * clamp(Wl.speed / 1.7, 0, 1.6) * smooth(1.8, 1.1, m) * smooth(LZY + 220, LZY + 45, P.y);
      }
      return RLk ? RLk.turb(P) : 0; // the lee rotor behind every ridge and the wind shadow over the top behind a brow (ridge-lift.js)
    }
  };
  const turbW = {};
  SW.worlds.lookout.xcTasks = {
    xc: SW.worlds.lookout.xcTask,
    xco: SW.worlds.lookout.xcOpen,
    xcp: SW.worlds.lookout.xcPoint,
    xcs: SW.worlds.lookout.xcSand,
    xcr: SW.worlds.lookout.xcRidge,
    xct: SW.worlds.lookout.xcTri,
    xs2: SW.worlds.lookout.xcGap,
    xs3: SW.worlds.lookout.xcSouth,
    xs4: SW.worlds.lookout.xcVTri,
    xs5: SW.worlds.lookout.xcHop,
    xs7: SW.worlds.lookout.xcCloud,
    xs8: SW.worlds.lookout.xcSVal,
    xs9: SW.worlds.lookout.xcCSand,
    xc7: SW.worlds.lookout.xcFar,
    xc8: SW.worlds.lookout.xcSSand,
    xc9: SW.worlds.lookout.xcSTri
  };
})();
