/* World: Lookout (Lookout Mountain Flight Park, Rising Fawn GA). Built from published site numbers:
   launch 2,020 ft MSL / 1,340 ft AGL, NW-facing radial ramp, ridge runs SW-NE, LZ 2,000 ft long, ~1 mile out at ~680 ft.
   Uses: util/util.js, world/worlds/lookout-data.js, world/worlds/lookout-hidem.js, world/worlds/lookout-hidem2.js,
     world/worlds/region-data.js, world/worlds/site-parts.js, world/worlds/lookout-lz.js, world/worlds/open-data/lookout-detail.js,
     world/worlds/open-data/cloudland-detail.js, world/worlds/open-data/covenant-detail.js, world/worlds/open-data/pointpark-detail.js,
     world/worlds/open-data/backl-detail.js, world/worlds/open-data/backs-detail.js, world/worlds/open-data/backm-detail.js,
     world/worlds/open-data/backn-detail.js, world/engine-world.js, sim/wind.js, render/cloud-shade.js, world/ridge-lift.js,
     world/worlds/joined.js, dev/dev-tools.js, THREE (three.js r128, loaded from index.html).
   Used by: modes/rivals.js, sim/launch.js.
*/
(function () {
  'use strict';
  const U = SW.util,
    { lerp, smooth, fbm, vnoise, clamp } = U,
    PARTS = SW.siteParts,
    { points, bilinear, boxK } = PARTS;
  // Cloud base now, 6,000 ft at midday (src/sim/day.js): every column reaches it, and its cloud carries the lift on (cloud-air.js)
  const cloudBase = () => SW.day.now.base;
  const X_COMPASS = 30; // the compass direction of +x, degrees
  const RIM = 616,
    PADY = 616,
    LZY = 207,
    LZC = { x: 0, z: -1538 }; // LZ centre 0.9 mile (1,448 m) out from the launch brow
  // The brow line (from USGS/SRTM elevation tiles of the real ridge): metres the brow sits out in front of (+) or back behind (-) the
  // launch brow, along the ridge (x, + = north-east). Straight to the south-west for 2.3 km then a deep cove; it swings steadily back to the north-east.
  const BROW = U.monotone(
    points(`
    -4000,-400 -3000,-400 -2800,-450 -2600,-250 -2400,0 -2250,30 -2000,70 -1750,70 -1500,40 -1250,20 -1000,30 -750,30 -500,10
    -250,20 0,0 250,-20 500,-30 750,-60 1000,-120 1250,-110 1500,-160 1750,-200 2000,-240 2250,-300 2500,-330 2750,-450 3000,-520
    4000,-600`)
  );
  /* The real country around the flying site, from lookout-data.js (USGS/SRTM elevation, ESA WorldCover land cover), in the
     "real" frame: a = metres along the ridge (compass 30 deg) from the launch brow, c = metres across it (compass 120 deg, + into the mountain).
     Within ~2 km of launch the hand-built terrain stays exactly as it was; beyond it the mountain, its brow, Cloudland Canyon, the point at
     Point Park, the valley's fields and towns and Sand Mountain come from the real data. Along the ridge the real distances are stretched or
     squeezed so the landmarks sit where they belong in the game (Cloudland Canyon 3 mi south-west, Covenant College 6 mi and Point Park 9 mi north-east). */
  const LD = SW.lookoutData,
    DEM = LD.dem,
    demB = DEM.cells,
    LCD = LD.lc,
    lcG = { B: LCD.cells, nx: LCD.na, nz: LCD.nc },
    BRD = LD.brow;
  // 30 m detail boxes: the open class route south (lookout-hidem.js) and the Point Park route north-east (lookout-hidem2.js).
  const HDS = [SW.lookoutHiDem, SW.lookoutHiDem2].filter(Boolean).map(d => ({ d, B: d.cells }));
  function realH(a, c) {
    // real ground height (m)
    let h = null;
    for (const { d, B } of HDS) {
      const fx = (a - d.a0) / d.step,
        fz = (c - d.c0) / d.step;
      if (fx < 0 || fz < 0 || fx >= d.na - 1 || fz >= d.nc - 1) continue;
      const hd = 170 + 2 * bilinear(B, d.na, fx, fz),
        e = Math.min(fx, fz, d.na - 1 - fx, d.nc - 1 - fz); // blend into the 100 m grid (or the other box) over the last ~10 cells of a box
      if (h === null) h = realH100(a, c);
      h = lerp(h, hd, Math.min(1, e / 10));
    }
    return h === null ? realH100(a, c) : h;
  }
  // The region out to Henson's Gap (region-data.js, 150 m, same real frame): beyond Lookout's own 100 m grid, and blended in over its last 800 m.
  const RG = SW.regionData,
    rgB = RG ? RG.dem : null,
    rgG = RG ? { B: RG.lc, nx: RG.na, nz: RG.nc } : null;
  // height (m) from an elevation grid G (B its bytes: 130 m + 3 m a step), clamped to its edge
  const gridHeight = (G, B, a, c) =>
    130 + 3 * bilinear(B, G.na, clamp((a - G.a0) / G.step, 0, G.na - 1.001), clamp((c - G.c0) / G.step, 0, G.nc - 1.001));
  const regionH = (a, c) => gridHeight(RG, rgB, a, c),
    demH = (a, c) => gridHeight(DEM, demB, a, c);
  const inDem = (a, c, m) =>
    a > DEM.a0 + m && c > DEM.c0 + m && a < DEM.a0 + (DEM.na - 1) * DEM.step - m && c < DEM.c0 + (DEM.nc - 1) * DEM.step - m;
  function realH100(a, c) {
    if (!RG) return demH(a, c);
    const e = Math.min(a - DEM.a0, c - DEM.c0, DEM.a0 + (DEM.na - 1) * DEM.step - a, DEM.c0 + (DEM.nc - 1) * DEM.step - c);
    return e >= 800 ? demH(a, c) : e <= 0 ? regionH(a, c) : lerp(regionH(a, c), demH(a, c), e / 800);
  }
  function realCover(a, c, out) {
    // [forest, open (fields), built, water] weights, blended between 50 m cells (150 m cells out in the region)
    const inside = a > LCD.a0 + 60 && c > LCD.c0 + 60 && a < LCD.a0 + (LCD.na - 2) * LCD.step && c < LCD.c0 + (LCD.nc - 2) * LCD.step;
    return RG && !inside
      ? PARTS.blendCover(rgG, (a - RG.a0) / RG.step, (c - RG.c0) / RG.step, out)
      : PARTS.blendCover(lcG, (a - LCD.a0) / LCD.step, (c - LCD.c0) / LCD.step, out);
  }
  const brS = (arr, a) => {
    const f = clamp((a - BRD.a0) / BRD.step, 0, arr.length - 1.001),
      i = f | 0;
    return lerp(arr[i], arr[i + 1], f - i);
  };
  // The game frame is the real frame: game x = real a, game z = real c less ~90 m (the launch brow sits at z = RZ0). An earlier map was
  // stretched along the ridge, and WARP_OLD holds that stretch [old game x, real a]: aOld() turns hand-placed old x values (thermal areas,
  // turnpoints) into real ones.
  const WARP_OLD = points('-16000,-17700 -12000,-13270 -4828,-5300 -2000,-2000 0,0 2000,2000 9656,6543 14484,15613 17500,21300');
  const aOld = U.monotone(WARP_OLD),
    OX = x => Math.round(aOld(x));
  const xOfA = a => a;
  const wReal = x => smooth(1800, 2800, Math.abs(x)); // 0 = hand-built, 1 = real
  const browC = a => brS(BRD.L, a),
    sandC = a => brS(BRD.S, a);
  // + a little rock-scale wiggle away from launch
  const rimRaw = x => -89.9 - lerp(BROW(x), -browC(x), wReal(x)) + 8 * Math.sin(x / 90) * Math.min(1, Math.abs(x) / 200);
  // Crest height along the ridge relative to launch (real: ~600-616 m to the south-west, sagging to ~570 m north-east of launch).
  const CREST0 = U.monotone(points('-4000,0 300,0 500,-7 750,-23 1000,-30 1250,-25 1500,-31 2000,-39 2500,-50 3000,-38 4000,-38'));
  const CREST = x => lerp(CREST0(x), Math.max(brS(BRD.crest, x), 300) + 14 - 616, wReal(x));
  const crestY = x => 616 + CREST(x);
  const RZ0 = rimRaw(0),
    rimZ = U.memo(x => lerp(rimRaw(x), RZ0, smooth(80, 40, Math.abs(x)))); // the brow runs straight and square to the ramp for 40 m either side of launch
  // Scenic Hwy along the west brow: along the launch stretch it runs 27.5 m back from the brow (its edge 6 m behind the ramp top), easing
  // back out to 110 m beyond. roadZ0 is a straight 110 m line that only the seeded house draws use: changing it moves every later draw.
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
  // The ramp: 18 m long at 36% (~20 deg), its end at the brow
  const RAMP = { zE: RZ0, zB: RZ0 + 18, wB: 7, wF: 17, slope: 0.36 };
  // The lip is rounded: over the last 5 m the deck bends down, from 20 deg
  // to about 40 deg at the red line, instead of ending in a sharp edge.
  const RAMP_ROUND = 5,
    rampY = z => {
      const d = Math.max(0, RAMP_ROUND - (Math.min(z, RAMP.zB) - RAMP.zE));
      return PADY + RAMP.slope * (Math.min(z, RAMP.zB) - RAMP.zE) - 0.05 * d * d + 0.05 * RAMP_ROUND * RAMP_ROUND;
    };
  // Past the red line a concrete apron carries on down the face, so the ground falls away under the pilot as the wing lifts them off instead
  // of the run stopping at an edge: ~40 deg at the line, ~55 by 2 m, ~70 deg by 7 m (13 m down). APRON_C is the bend; the rock face under it
  // solves the same curve (Dm cut, below).
  const APRON = 7,
    APRON_C = 0.14,
    apronY = z => {
      const u = clamp(RAMP.zE - z, 0, APRON);
      return rampY(RAMP.zE) - 0.86 * u - APRON_C * u * u;
    };
  const { halfW: rampHW, weight: rampW } = PARTS.fanRamp(RAMP);
  // The ridge's profile [m in front of the brow, height m]. The top slopes gently down behind the brow. Below the lip stands a sheer 12 m rock face (a rock mesh with box colliders, see build());
  // the terrain grid is lowered from 12 m behind the lip and the foot blends into the ~18 deg ridge slope down to the LZ.
  const prof = U.monotone(
    points(`
    -4200,215 -3600,330 -3400,547 -3000,540 -2000,556 -1500,570 -1000,546 -800,550 -400,578 -200,598 -60,614 -12,616 -11,604 0,600
    30,578 80,545 110,527 400,436 800,300 1200,207 1600,207`)
  );
  const forestMask = (x, z) => smooth(-0.25, 0.15, fbm(x * 0.004 + 7, z * 0.004, 3));
  // LZ frame: long axis (u) nearly across the line of flight, tilted 15 deg toward north; v points toward the mountain.
  const TH = (15 * Math.PI) / 180,
    { LX, LZ: LZv, uv: lzUV, xz: lzXZ } = PARTS.lzFrame(LZC, TH);
  //  a second little hill, half the size of the north one (HILLS[0]): level with the field's south end, ~200 ft up the ridge slope past the creek
  const HILL_S = (() => {
    const q = lzXZ(-310, 285);
    return { x: q.x, z: q.z, H: 30, s: 75 };
  })();
  const halfW0 = u => lerp(76, 61, clamp((u + 305) / 610, 0, 1)); // (a plain half width of the field, which shapes the slope's foot, footR)
  const LZL = SW.lookoutLZ,
    halfW = LZL.halfW; // (the field, its buildings and woods laid out from a satellite photo: lookout-lz.js)
  // How far out from the middle of the field: 1 on its edge, 2 at twice that. "Far away" (LZ_FAR) is all anyone asks beyond 4, so the slow
  // powers are left out there; keep LZ_FAR above every number lzM is compared with.
  const LZ_FAR = 4;
  const lzM = (x, z) => {
    const [u, v] = lzUV(x, z);
    if (Math.abs(u) > 305 * LZ_FAR || Math.abs(v) > halfW(u) * LZ_FAR) return LZ_FAR;
    return Math.pow(Math.pow(Math.abs(u) / 305, 6) + Math.pow(Math.abs(v) / halfW(u), 6), 1 / 6);
  };
  // The slope meets the valley floor 400 m (a quarter mile) short of the LZ's mountain edge, then it is flat to the LZ. Below the cliff the
  // slope is defined in t = 0 (foot of the face) .. 1 (valley floor).
  const FLAT = 200; // flat approach length
  const profG = U.monotone(
    points(`
    -4200,215 -3600,330 -3400,547 -3000,540 -2000,556 -1500,570 -1000,546 -800,550 -400,578 -200,598 -60,612 -20,614 0,608 30,586
    80,550 110,527 400,436 800,300 1200,207 1600,207`)
  ); // the brow where there is no cliff: a steep wooded slope instead of the rock face
  const prof2 = U.monotone(
    points('0,527 0.078,491 0.165,463 0.252,436 0.426,368 0.6,300 0.774,250 0.86,225 0.948,209 1,207.6 1.1,207 4,207')
  ); // real profile, launch to LZ
  const footR = (x, z) => {
    const u = clamp(lzUV(x, z)[0], -420, 420),
      p = lzXZ(u, halfW0(u) + FLAT);
    return rimZ(p.x) - p.z;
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
  const BG_TOP = points(
    '1285,-120 1252,-30 1222,60 1284,140 1220,200 1270,250 1200,262 1100,250 900,235 650,232 400,232 150,232 0,232 -200,250'
  );
  const BG_LEN0 = U.makePath(
    BG_TOP.concat(points('-400,320 -560,450 -640,650 -670,880 -660,1100 -650,1260')).map(([x, r]) => [x, rimZ(x) - r]),
    5
  ).length; // (a shorter road, coming down just south of the LZ: only the number of houses drawn along the road uses it)
  // the road runs on along the ridge a long way before it comes down, into the valley well south of the LZ's
  // fields, almost as far as Trenton, where Creek Rd meets it (lookout-lz.js CREEK_S ends at its last point).
  const BG_J = lzXZ(...SW.lookoutLZ.CREEK_S[SW.lookoutLZ.CREEK_S.length - 1]);
  const BG_SPEC = [
    ...BG_TOP,
    ...points(`
    -500,262 -900,268 -1300,272 -1700,275 -2100,280 -2500,285 -2900,300 -3200,340 -3420,430
    -3580,560 -3700,720 -3780,880`),
    [BG_J.x, rimZ(BG_J.x) - BG_J.z]
  ]; // [x, distance in front of the brow]; the road crosses the line of flight about 15% of the way from launch to the LZ
  const BG_PTS = BG_SPEC.map(([x, r]) => [x, rimZ(x) - r]);
  const BG = U.makePath(BG_PTS, 5);
  const gpc = U.monotone(points('-250,616 -100,592 0,556 100,515 250,470 420,430 650,372 900,318 1200,255 1600,209')); // notch floor: only ever cuts, never fills
  const BGS = []; // the road as a point every 6 m, s = metres along it
  for (let q = 0; q <= BG.length; q += 6) {
    const p = BG.atS(q);
    BGS.push({ x: p.x, z: p.z, s: q });
  }
  const BGH = U.pointGrid(BGS, 40),
    BGW = U.pointGrid(BGS, 420); // coarse cells: the bench under the road finds the road from up to 420 m away (see benchDist)
  /* Cabins and tiny homes along Burkhalter Gap Rd (from a satellite photo of the slope below launch): groups of rental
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
    // [name, thermal strength, 'photo x,photo y,kind ...']; kind c cabin, t tiny home, h treehouse
    const G = [
      ['Treetop Escapes', 0.6, '1120,75,h 1145,95,c 1205,105,c 1225,70,h 1265,45,c 1195,32,c'],
      ['Red White and Blue Views', 0.5, '1305,305,c 1255,245,c 1045,415,c 995,515,c'],
      ['tiny homes', 0.8, '1160,548,t 1176,539,t 1192,530,t 1208,523,t 1224,516,t 1215,535,c'],
      ['slope cabins', 0.5, '1445,540,c 1510,420,c 1470,470,c'],
      [
        'Scenic View Log Cabins',
        1.15,
        '800,900,c 830,860,c 780,1015,c 700,985,c 685,1045,c 755,1060,c 745,1125,c 680,1130,c 780,1110,c 720,1150,t 650,1180,t'
      ],
      ['Canopy Treesort', 0.95, '560,935,h 530,960,h 595,958,h 545,990,c']
    ];
    CABINS = { list: [], groups: [] };
    for (const [name, S, list] of G) {
      const spots = list.split(' ').map(s => s.split(','));
      let gx = 0,
        gz = 0;
      for (const [photoX, photoY, kind] of spots) {
        const px = Number(photoX),
          py = Number(photoY),
          dx = px - PX0,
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
      CABINS.groups.push({ name, S, x: gx / spots.length, z: gz / spots.length, n: spots.length });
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
    for (const o of BGW.near(x, z)) {
      const e = (o.x - x) ** 2 + (o.z - z) ** 2;
      if (e < d) {
        d = e;
        bo = o;
      }
    }
    return [Math.sqrt(d), bo];
  }
  function roadDist(x, z) {
    // [distance to Burkhalter Gap Rd, arc length of nearest point]
    const { d, p } = U.nearestOf(BGH.near(x, z), x, z);
    return [d, p ? p.s : 0, p];
  }
  // Foothill "dragon tail" past the LZ: runs along the LZ's long axis. Summits (above valley floor): ~200 ft at the south tail end,
  // ~700 ft directly ahead of launch (bulldozed red-clay top like a construction site), growing to ~1,050 ft at the north end.
  const rowDv = (u, v) => v - (-520 + 70 * Math.sin(u / 260));
  const KNOBS = points('-650,26,300,130 -400,26,300,140 -120,60,300,165 136,116,330,205 480,185,380,225 820,212,420,250 1250,260,450,285') // [u, height m, sigma along, sigma across]
    .map(([u, h, a, c]) => [u, h * 0.4, a * 0.85, c * 0.8]);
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
    SAND_OLD = 0.668; // how much closer Sand Mountain stood in the old map (OLD converts spots placed there)
  function frame(x, z, out) {
    // game (x, z) -> real [a, c, region]; region 0 Lookout, 1 valley, 2 Sand Mountain
    const a = x,
      cb = browC(a),
      rz = rimZ(x),
      r = rz - z,
      sc = sandC(a),
      zs = rz - (cb - sc);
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
      zs = rz - (cb - sc);
    if (c > cb - RF) return rz - (cb - c);
    if (c < sc + SF) return zs + (c - sc);
    return lerp(rz - RF, zs + SF, (cb - RF - c) / (cb - RF - (sc + SF)));
  }
  const _fr = [0, 0, 0],
    _cv = [0, 0, 0, 0];
  const sandBrowZ = x => rimZ(x) - (browC(x) - sandC(x)); // Sand Mountain's east brow in game z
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
  // The top of the launch is a rounded mound: from ROLL_Z (the calm-wind start spot, 9 m up, `start.back` level 0) it keeps the ramp's slope
  // and bends over in one smooth Hermite curve to the plateau, and the concrete follows it over the top and down the back to DECK_Z, where it
  // meets the grass flush by MOUND_Z. Starting the roll any lower would bend the ground under that start spot.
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
  const NEAR_GAPS = points('-1250,-1000 -650,-450 450,650 1550,1800');
  const gapIn = (x, G) => {
    let k = 1;
    for (const [a, b] of G) if (x > a - 40 && x < b + 40) k = Math.min(k, 1 - smooth(a - 30, a + 10, x) * smooth(b + 30, b - 10, x));
    return k;
  };
  const nearK = U.memo(x => (Math.abs(x) > 1900 ? 1 : gapIn(x, NEAR_GAPS)));
  const PG = { a: 22, b: 40 }; // x from .. to (the ramp's front edge is at 17)
  // The paraglider slope (see buildLaunchSite), a small grass slope beside the ramp with no trees: the last ~24 m of the top tilts down 3 m to
  // the lip as mown grass; the rock face below it stays as it is.
  const pgK = x => 1 - smooth(PG.a - 4, PG.a + 2, x) * smooth(PG.b + 4, PG.b - 2, x); // 0 on the slope .. 1 away from it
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
  const cliffK = U.memo(x => (Math.abs(x) <= WALL.x || x <= CL.x0 || x >= CL.x1 ? 0 : clAt('k', x) * (1 - demX(x))));
  SW.lookoutCliff = {
    get CL() {
      if (!CL.k) clTable();
      return CL;
    },
    cliffK: x => cliffK(x),
    nearK: x => nearK(x)
  };
  const cliffTop = (x, z) => clAt('top', x) + 1.2 * fbm(x * 0.02, z * 0.02, 2) - 0.3; // the plateau strip behind the lip
  // The height of the cliff. By launch the ground under the face drops a further 13-31 m below the 12 m step, so the face stands ~25-45 m, its
  // height wandering along the brow; the extra depth fades out down the talus by ~170 m out. Away from launch the cut-in face is cut
  // CL_GROW x as deep as the 14-30 m in clTable.
  const CL_GROW = 2;
  const nearDrop = x => 13 + 18 * clamp(0.5 + 0.6 * vnoise(x * 0.0055 + 2.3, 4.1) + 0.35 * vnoise(x * 0.019 + 7, 1.3), 0, 1);
  const nearDropK = x => nearK(x) * smooth(1680, 1560, Math.abs(x)) * smooth(95, 135, Math.abs(x - GAPX)); // none in the wooded gaps or the Gap
  const nearDropAt = (x, r) => (r < -12.5 || r > 175 ? 0 : nearDropK(x) * nearDrop(x) * smooth(-12.5, -10.5, r) * (1 - smooth(4, 175, r)));

  function surface(x, z) {
    // solid ground the 10 m grid cannot hold: the top of the cliff wall, which stands above the lowered terrain under it
    if (x < -WALL.x || x > WALL.x) {
      // away from launch: the cliff-top strip of the cut-in face
      if (cliffK(x) < 0.5) return -1e9;
      const r = rimZ(x) - z;
      return r > -88 && r < WALL.front ? cliffTop(x, z) : -1e9;
    }
    if (Math.abs(x - GAPX) < 112 || nearK(x) < 0.5) return -1e9;
    const r = rimZ(x) - z;
    let q = r > WALL.back && r < WALL.front ? wallTop(x, z) : -1e9;
    // (the deck only, toward the top: the mound beside it is lower)
    if (z < RZ0 + RAMP.zB - RZ0 + 6 && z > RAMP.zE - 1 && (z < RZ0 + 8 ? rampW(x, z) : deckK(x, z)) > 0.5) q = Math.max(q, earthY(z) - 0.1);
    // the apron down the face // the ramp itself: the pilot stands exactly on it, never in a grid cell's idea of it
    if (z <= RAMP.zE && z > RAMP.zE - APRON && Math.abs(x) < RAMP.wF) q = Math.max(q, apronY(z) - 0.1);
    return q;
  }

  /* The top of the drawn ramp (concrete deck and apron), m, or -1e9 off it. The physics stands the pilot on surface() above, 0.1 m under
     earthY; the deck is drawn 0.05 m over it, so drawn feet are set on this instead (src/render/glider-model.js drawnGround). Keep the +0.05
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
    // The grass between the cliff and the road by the storage boxes and the shop is build()'s cliff-top strip: the ground under it stays 10 cm lower, or
    // it comes up through the grass here and there as a patch of another green
    if (x > -115 && x < -34 && z > rimZ(x) && z < rimZ(x) - WALL.back + 1) h = Math.min(h, crestY(x) - 0.2);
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
    const nk = r < 110 ? nearK(x) : 1;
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
      a = x;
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
  /* Real map detail: inside each set's box the forest comes from USGS lidar: where the trees really stand (their cover replaces WorldCover's
     forest weight) and how tall they really are (canopyHAt, for canopy.js). Everything hand-made still wins: the brow, the cliff, the
     paraglider slope, roads, the LZ and its photo layout all clear the canopy. Fades out over the last 300 m of the box. SW.FEAT.realDetail.
     Each set (open-data/*-detail.js: Lookout, Cloudland, the light Covenant College and Point Park sets, and the backside's) covers a box in
     the real frame: chm (tree heights), bld (buildings) and optionally dem (ground). A dem replaces the hand-made brow, face and cut-in cliff
     where it covers them (Cloudland Canyon). */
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
        .map(PARTS.detailSet)
    : [];
  const RD = RDS.length ? RDS[0].D : null,
    DEMS = RDS.filter(S => S.dem);
  const DEMX = DEMS.length ? [Math.min(...DEMS.map(S => S.D.a0)), Math.max(...DEMS.map(S => S.box.a1))] : [1e9, -1e9];
  // The set a point is deepest inside, left in deepest.S, and its weight there (0..1, rising over `fade` m from the edge of box `key`)
  const deepest = { S: null };
  function deepestSet(sets, key, a, c, fade) {
    let bw = 0;
    deepest.S = null;
    for (const S of sets) {
      const w = boxK(S[key], a, c, fade);
      if (w > bw) {
        bw = w;
        deepest.S = S;
      }
    }
    return bw;
  }
  const rdW = (a, c) => deepestSet(RDS, 'box', a, c, 300);
  function rdCover(a, c, out) {
    const w = rdW(a, c);
    if (w <= 0) return out;
    return PARTS.lidarForest(out, PARTS.treeHeight(deepest.S, a, c), w);
  }
  const _fr2 = [0, 0, 0],
    _frD = [0, 0, 0];
  const canopyHAt = RD
    ? (x, z, def) => {
        frame(x, z, _fr2);
        const w = rdW(_fr2[0], _fr2[1]);
        if (w <= 0) return def;
        const h = PARTS.treeHeight(deepest.S, _fr2[0], _fr2[1]);
        return h < 4 ? def : lerp(def, Math.min(h, 34), w);
      }
    : null;
  // the real ground (dem sets): weight 0..1 (fades in over 400 m inside the box) and the height there, bilinear between 8 m cells
  const _dq = { w: 0, h: 0 };
  function demAt(a, c) {
    _dq.w = deepestSet(DEMS, 'demBox', a, c, 400); // (boxes overlap along the backside)
    if (_dq.w > 0) _dq.h = PARTS.groundHeight(deepest.S, a, c);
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
      C = PARTS.fieldColors({ sand: 0xb4a78c, rock: 0x8c887e, red: 0xb4532e });
    }
    const n = vnoise(x * 0.02, z * 0.02) * 0.5 + 0.5,
      r = rimZ(x) - z;
    PARTS.forestFloor(C, x, z, out);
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
    out.lerp(PARTS.cropColor(C, x, z), farm * 0.85 * (0.85 + 0.15 * n));
    if (real > 0) {
      out.lerp(C.built, smooth(0.3, 0.8, cv[2]) * real * (0.55 + 0.35 * U.hash(Math.floor(x / 30), Math.floor(z / 30))));
      out.lerp(C.water, smooth(0.35, 0.7, cv[3]) * real);
    }
    // the foothills (and the real woods) wear forest, not bare scree
    out.lerp(C.sand, smooth(0.9, 0.62, ny) * 0.85 * (1 - 0.75 * smooth(4, 30, tail(x, z))) * (1 - 0.7 * real * smooth(0.2, 0.6, cv[0])));
    {
      const lt = smooth(2, -2, r) * smooth(-170, -130, r) * smooth(480, 380, Math.abs(x));
      if (lt > 0) out.lerp(C.pasture, lt * 0.92);
    } // plain grass on top by launch (no plough/hay/built cells, no bare banks)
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
    if (rg > 0.3) out.lerp(C.red, smooth(0.3, 0.7, rg) * 0.9); // red clay, construction-site top (drawn over the LZ area's woods)
    const m = lzM(x, z);
    if (m < 1.15) out.lerp(Math.floor(lzUV(x, z)[0] / 22) & 1 ? C.lz : C.lzD, smooth(1.15, 0.95, m));
    return out.multiplyScalar(1.1 * (0.9 + n * 0.2));
  }

  /* What lies at (x, z), for the picture of the country from the air (src/render/ultra/country-land.js): out = [open fields, built up, water,
     own], each 0..1. own: a place that is laid out by hand, where color() knows more than those three say (the slope below launch, the LZ area,
     the red hill). Woods: canopy(). */
  const _cvL = [0, 0, 0, 0];
  function land(x, z, out) {
    const cv = coverAt(x, z, _cvL),
      [uu, vv] = lzUV(x, z);
    out[0] = cv[1];
    out[1] = cv[2];
    out[2] = cv[3];
    out[3] = Math.max(handMask(x, rimZ(x) - z), LZL.zoneK(uu, vv), smooth(2, 1.3, lzM(x, z)), smooth(0.15, 0.4, redG(uu, vv)));
    return out;
  }

  // How much bigger the trees grow on the slope below launch (2.8 x at most, less right by the ramp's own line)
  const belowK = (x, r) =>
    1 +
    1.8 *
      (1 - 0.5 * smooth(15, 45, Math.abs(x)) * smooth(300, 160, Math.abs(x))) *
      smooth(4, 14, r) *
      smooth(320, 200, r) *
      smooth(560, 420, Math.abs(x));
  // stunted trees at the foot of the face so the treetops stay well below the ramp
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
    if (r <= 1) return Math.abs(z - roadZ(x)) < 7 ? 0 : r > -300 ? 0.4 : 0.42;
    const f = forestMask(x, z),
      edge = smooth(0, 9, r);
    if (r < 1450) {
      const dense = smooth(1100, 500, Math.abs(x));
      return edge * lerp(0.2 + 0.1 * f, 1, dense);
    } // unbroken forest from the foot of the cliff to the valley, thickest below launch
    return Math.max(0, f - 0.25) * 0.2;
  }

  const openField = (x, z) => PARTS.openField({ rimZ, height, canopyCover, treeDensity }, x, z);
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
    const hedge = PARTS.hedgerow(x, z);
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
      f = PARTS.woodsCover(coverAt(x, z, _cv2)[0], x, z);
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
  /* The race: 12 gates, 7.3 km, along the most interesting route close to things:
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

  /* How far behind rimZ the grass begins, left of the ramp (m). The top of the rock face is ragged there and cut back (Dm in build), up to 7.5 m by the
     shop, so what stands or walks on the cliff goes by this and not by rimZ. Measured on the finished face: [x, m], straight lines between. If the
     face changes, measure again (picture 12 of tests/playtest/boxes.cjs shows the edge by the boxes). */
  const GRASS_FROM = [
    [-86.5, 7.6],
    [-79, 7.4],
    [-70, 6.9],
    [-60, 5.6],
    [-52, 5.2],
    [-36, 1.8],
    [-30, 0.5] // (from here to the ramp you may stand at the very edge)
  ];
  function brink(x) {
    let k = 1;
    while (k < GRASS_FROM.length - 1 && x > GRASS_FROM[k][0]) k++;
    const [[x0, d0], [x1, d1]] = [GRASS_FROM[k - 1], GRASS_FROM[k]];
    return lerp(d0, d1, clamp((x - x0) / (x1 - x0), 0, 1));
  }

  /* ---------- The storage boxes ----------
     Three shipping containers between the office and the shop, almost on the edge of the cliff, with their doors toward the road. Each holds one of your
     gliders: at the set-up area you take it out and set it up in front of its box, on the grass between the box and the road (src/ui/glider-boxes.js).
     A glider is 10 m wide, so the boxes stand 10.5 m apart: closer, and three gliders side by side touch. Between the office (its wall at x -52.3) and
     the shop (-86.2) there is room for just that.
     BOXES: name (what the game calls it), x of its middle, turn (rad to the left), its color and that of its ribs.
     BOX: its size (a 20 foot container: a folded glider is 18 ft long); toEdge: how much grass is left between its back end and the edge you see
     (brink; m); glider: how far in front of its door the hang point of the glider is (m; under 2.4 the keel stands in the open doors). The road
     begins 24 m behind rimZ, and the noses of the gliders are 2.5 m in front of their hang points: that leaves 4 to 6 m of grass before the road. */
  const BOXES = [
      { name: 'red', x: -58.7, turn: 0.03, color: 0x8e3a2e, ribs: 0x7a3226 },
      { name: 'blue', x: -69.2, turn: -0.02, color: 0x2f5f8a, ribs: 0x284f74 },
      { name: 'green', x: -79.7, turn: 0.02, color: 0x3f6f4a, ribs: 0x355e3e }
    ],
    BOX = { wide: 2.44, high: 2.6, long: 6.1, toEdge: 1, glider: 2.9 };
  /* Where they stand, for `setup.boxes`: x, z: the middle; yaw: the way the door looks (rad to the left of straight out over the valley, so PI is toward
     the road); half: half its width and length (m), high; glider: where the glider is set up, its nose the way the door looks. buildLaunchSite adds
     `doors`, the two leaves of its door ([left, right], seen from in front), which turn about their hinges. */
  const boxPlaces = () =>
    BOXES.map(({ name, x, turn }) => {
      const z = rimZ(x) + Math.max(brink(x - BOX.wide / 2), brink(x + BOX.wide / 2)) + BOX.toEdge + BOX.long / 2,
        yaw = Math.PI + turn,
        out = BOX.long / 2 + BOX.glider;
      return {
        name,
        x,
        z,
        yaw,
        half: [BOX.wide / 2, BOX.long / 2],
        high: BOX.high,
        glider: { x: x - Math.sin(yaw) * out, z: z - Math.cos(yaw) * out, yaw },
        doors: []
      };
    });
  // Builds them: the bodies, and in one mesh each all their ribs and what you see through the open doors, so that they take few draws.
  function storageBoxes({ THREE, lin, add, addBox, gridH }, mat) {
    const parts = { ribs: [], inside: [] },
      m4 = new THREE.Matrix4(),
      frame = 0.07; // m: the edge of the front wall round the doors
    BOXES.forEach(({ color, ribs }, i) => {
      const at = SW.worlds.lookout.setup.boxes[i],
        y = gridH(at.x, at.z),
        middle = new THREE.Vector3(at.x, y + BOX.high / 2, at.z),
        place = (o, x, dy, z) => {
          o.position.set(x, dy, z).applyMatrix4(m4.makeRotationY(at.yaw)).add(middle);
          o.rotation.y = at.yaw;
          return o;
        };
      const body = new THREE.Mesh(new THREE.BoxGeometry(BOX.wide, BOX.high, BOX.long), mat(color));
      add(place(body, 0, 0, 0), true, true);
      addBox(at.x, at.z, BOX.wide / 2, BOX.long / 2, y - 1, y + BOX.high, at.yaw, 'container');
      // a box w wide, h high and d deep in the box's own frame, for one of the shared meshes
      const shared = (list, hex, w, h, d, z) => {
        const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(),
          c = lin(hex),
          n = g.attributes.position.count;
        g.setAttribute('color', new THREE.Float32BufferAttribute([].concat(...Array.from({ length: n }, () => [c.r, c.g, c.b])), 3));
        const o = place(new THREE.Object3D(), 0, 0, z);
        o.updateMatrix();
        list.push(g.applyMatrix4(o.matrix));
      };
      for (let z = 0.55; z < BOX.long; z += 1) shared(parts.ribs, ribs, BOX.wide + 0.06, BOX.high - 0.3, 0.08, z - BOX.long / 2);
      const front = -BOX.long / 2;
      shared(parts.inside, 0x0d0f12, BOX.wide - 2 * frame, BOX.high - 2 * frame, 0.02, front - 0.01);
      // the doors: each leaf is built from its hinge, so that turning it opens it
      const leaf = BOX.wide / 2 - frame - 0.01;
      at.doors = [-1, 1].map(sd => {
        const g = new THREE.BoxGeometry(leaf, BOX.high - 2 * frame, 0.05).translate((-sd * leaf) / 2, 0, 0),
          door = place(new THREE.Mesh(g, mat(ribs)), sd * (BOX.wide / 2 - frame), 0, front - 0.05);
        door.userData.shut = at.yaw;
        door.userData.side = sd;
        return add(door, true, true);
      });
    });
    for (const list of Object.values(parts)) {
      const g = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'color'])
        g.setAttribute(name, new THREE.Float32BufferAttribute([].concat(...list.map(p => [...p.attributes[name].array])), 3));
      add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })), true, true);
    }
  }

  // The big garage shop south of the storage boxes: its width along the cliff and its depth (m), and where its middle is (not off the side of the cliff)
  const SHOP = [24, 15],
    shopPlace = () => ({ x: -98, z: Math.max(rimZ(-110), rimZ(-98), rimZ(-86)) + 7 + SHOP[1] / 2 });

  /* The launch site, from the pages of the real Lookout Mountain Flight Park, laid out here with no random draws: the office on the brow left
     of the ramp (two storeys, wood, a small deck hanging over the cliff, stairs on its ramp side), the storage boxes, a big two-storey garage shop past them, a
     gravel lot toward Scenic Hwy, gliders standing on their bars, a low rail fence along the brow, a net under the apron, and the paraglider
     slope (PG, a grass slope at the top of the rock face) to the right of the ramp. */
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
    // The walls under a gable roof: a triangular prism, w long (along x), d deep and h high at its ridge
    const gable = (w, d, h, m, x, y, z) => {
      const sh = new THREE.Shape();
      sh.moveTo(-d / 2, 0);
      sh.lineTo(d / 2, 0);
      sh.lineTo(0, h);
      sh.lineTo(-d / 2, 0);
      const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false });
      g.rotateY(Math.PI / 2);
      g.translate(-w / 2, 0, 0);
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      add(o, true, true);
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
    // The office: on the brow left of the ramp, its front wall just back from the lip; a deck a third of its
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
    gable(W, D, rh, wood, ox, g0 + 6.8, oz);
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
    storageBoxes(api, mat);
    // The big two-storey garage shop past them, toward the south.
    {
      const { x: sx, z: sz } = shopPlace(),
        [SW_, SD] = SHOP,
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
      gable(SW_, SD, 1.9, metal, sx, gy + 8.5, sz);
      for (const dx of [-7, 0, 7]) mk(4.2, 4.4, 0.12, mat(0xdedfe0), sx + dx, gy + 2.2, sz - SD / 2 - 0.04); // roll-up doors (facing the brow)
      for (const dx of [-8, -3, 3, 8]) mk(2, 1.2, 0.12, glass, sx + dx, gy + 6.4, sz - SD / 2 - 0.04); // upper floor windows
      // on the side toward the boxes, where you walk up to it: the workshop's door and its sign (a click opens it: src/ui/glider-boxes.js)
      const wall = sx + SW_ / 2,
        sign = tex(512, 96, (c, w, h) => {
          c.fillStyle = '#14211f';
          c.fillRect(0, 0, w, h);
          c.strokeStyle = '#c9a25a';
          c.lineWidth = 6;
          c.strokeRect(8, 8, w - 16, h - 16);
          c.fillStyle = '#efe6cf';
          c.font = '700 60px Impact, "Arial Black", sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText('WORKSHOP', w / 2, h / 2 + 3);
        });
      mk(0.12, 3.7, 5, mat(0xdedfe0), wall + 0.04, gy + 1.85, sz);
      for (let i = 1; i < 6; i++) mk(0.16, 0.05, 5, metalD, wall + 0.04, gy + i * 0.62, sz); // the slats of the door
      const board = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.2), new THREE.MeshLambertMaterial({ map: sign }));
      board.position.set(wall + 0.14, gy + 5.3, sz);
      board.rotation.y = Math.PI / 2;
      add(board, true);
      addBox(sx, sz, SW_ / 2, SD / 2, gy - 2, gy + 10.4, 0, 'shop');
    }
    // Two hang gliders set up behind the office, standing on their base bars, nose toward the brow: out of the way of the set-up area (`setup` below).
    const sails = [
      ['#1e6fd0', '#f2f2f2'],
      ['#e8462a', '#ffd24a'],
      ['#2b2b30', '#9be03b'],
      ['#f2f2f2', '#d0214e']
    ];
    [
      [-41, oz + D / 2 + 5, 0.1],
      [-53, oz + D / 2 + 4, -0.08]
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
      // a catch net on two poles across the foot of the apron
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
      net.repeat.set(W / 2, H / 2); // it sticks straight out from the face, flat, H m deep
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
    const posts = []; // from the office's ramp side to the ramp, 4.5 m back from the ragged lip
    for (let x = -34.5; x <= -21 + 0.01; x += 2.5) {
      const z = rimZ(x) + 4.5;
      posts.push([x, gridH(x, z), z]);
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
    const rm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 0.05), wood, (posts.length - 1) * 2);
    posts.slice(1).forEach((q, k) => {
      const p = posts[k],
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
    // landing spot (dev: skip to final): final up the field from its south end (runway 02 direction), 300 m out
    SW.worlds.lookout.lz = { x: TGT.x, z: TGT.z, hx: LX, hz: LZv, out: 300, hgt: 40 };
    const { THREE, lin, add, addBox, gridH, rand } = api,
      {
        mat,
        decal,
        surface: surfaceGeo,
        quad,
        box,
        houseList,
        dropHouses,
        put,
        rockBand,
        road,
        draped,
        pathPoints,
        targetRings,
        mowStripes,
        stripeOverlay,
        windsock
      } = PARTS.builder(api);
    const concrete = mat(0xb9b5ad);
    // Ramp: top surface sits 5 cm above the baked-in ground. Red line at the end; takeoff triggers ~2 ft past it.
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

    // Cliff: a ~25-45 m rock face along the brow by launch, deeper cut-in faces beyond. The terrain grid (10 m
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
      const vis = spans(-1650, 1650, 3, x => Math.abs(x - GAPX) >= 112 && nearK(x) > 0.5); // the hand-built face by launch, minus its wooded gaps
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
      // Uneven bedding that wanders and thickens along the brow, deep joints and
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
            } // (under the apron: the rock stays behind it)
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
        return add(new THREE.Mesh(surfaceGeo(P, I, C), new THREE.MeshLambertMaterial({ vertexColors: true, side })), true, true);
      };
      mk(FP, FC, FI, THREE.DoubleSide).userData.crag = true; // (for src/render/ultra/country-built.js)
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
      // One rock: a rough ball of radius rad at (x, z), its centre `sit` radii over the ground. Returns how many corners it added: paint() them
      // with the colour in cc. skipDraws(n) passes over n random draws, so that leaving a rock out does not move the ones after it.
      const rock = (x, z, rad, sit) => {
        const g = new THREE.IcosahedronGeometry(1, 0);
        eu.set(wr() * 6, wr() * 6, wr() * 6);
        sc.set(rad * (0.8 + wr() * 0.5), rad * (0.55 + wr() * 0.4), rad * (0.8 + wr() * 0.5));
        g.applyMatrix4(m4.compose(v3.set(x, gridH(x, z) + rad * sit, z), q.setFromEuler(eu), sc));
        const pa = g.toNonIndexed().attributes.position.array;
        for (let i = 0; i < pa.length; i++) BP.push(pa[i]);
        return pa.length / 3;
      };
      const paint = n => {
        for (let i = 0; i < n; i++) BC.push(cc.r, cc.g, cc.b);
      };
      const skipDraws = n => {
        for (let i = 0; i < n; i++) wr();
      };
      for (const [a, b] of vis)
        for (let x = a; x < b; x += 5 + wr() * 6) {
          const zf = rimZ(x) - FRONT - 2 - wr() * 12,
            rad = 0.7 + Math.pow(wr(), 2) * 3.4;
          if (Math.abs(x) < RAMP.wF + 6) {
            skipDraws(8);
            continue;
          } // (none under the apron; the draws keep the rest where they were)
          const n = rock(x, zf, rad, 0.15),
            tone = 0.8 + wr() * 0.35;
          cc.copy(wr() < 0.5 ? cB : cA).multiplyScalar(tone);
          paint(n);
        }
      for (const [a, b] of vis)
        for (let x = a; x < b; x += 7 + wr() * 9) {
          // scattered rock debris thinning out down the slope, tying the face into the ridge
          const zf = rimZ(x) - FRONT - 8 - Math.pow(wr(), 1.6) * 70,
            rad = 0.35 + Math.pow(wr(), 3) * 1.4;
          if (Math.abs(x) < RAMP.wF + 6 && zf > RAMP.zE - APRON - 10) {
            skipDraws(7);
            continue;
          }
          const n = rock(x, zf, rad, 0.1),
            tone = 0.75 + wr() * 0.3;
          color(x, 0, zf, 1, cg);
          cc.copy(cB).lerp(cg, 0.35).multiplyScalar(tone);
          paint(n);
        }
      add(new THREE.Mesh(surfaceGeo(BP, null, BC), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })), true, true);
      // colliders
      for (let x0 = -1650; x0 < 1650; x0 += 14) {
        const xc = x0 + 7;
        if (Math.abs(xc - GAPX) < 112 || nearK(xc) < 0.5) continue;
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
    buildLaunchSite(api, mat, box); // the flight park office, set-up field, fences and paraglider slope
    {
      // Covenant College, on the brow 6 miles north-east: Carter Hall (the long white "castle on the mountain" with its towers) and the campus behind it
      const cx = X_COV,
        cz = rimZ(cx) + 140,
        stone = 0xe9e4d8,
        roofC = 0x7a3a2c;
      box(cx, cz, 150, 18, 26, 'Carter Hall', 0, stone);
      for (const dx of [-75, -25, 25, 75]) {
        box(cx + dx, cz, 12, 30, 12, 'Carter Hall tower', 0, stone);
        put(new THREE.ConeGeometry(8.5, 9, 4), mat(roofC), cx + dx, gridH(cx + dx, cz) + 34, cz).rotation.y = Math.PI / 4;
      }
      points('-140,120,60,12,30 10,150,70,14,34 150,110,50,12,28 -60,240,80,10,30 110,260,46,16,46 -190,300,40,9,24').forEach(
        ([dx, dz, w, h, d], i) => box(cx + dx, cz + dz, w, h, d, 'Covenant College', 0, i % 2 ? 0xd8cbb4 : 0xc9b79b)
      );
      put(new THREE.ConeGeometry(4, 22, 6), mat(0xf2f0ea), cx + 110, gridH(cx + 110, cz + 260) + 27, cz + 260); // the chapel spire
    }
    {
      // Point Park on the northern tip: the stone gate and the tall granite column of the peace memorial at the point
      const px = X_END,
        pz = rimZ(px) + 170,
        g = gridH(px, pz);
      put(new THREE.CylinderGeometry(9, 11, 6, 16), mat(0xbdb8ad), px, g + 3, pz);
      put(new THREE.CylinderGeometry(2.2, 2.6, 28, 14), mat(0xd3cfc6), px, g + 20, pz);
      put(new THREE.SphereGeometry(3, 10, 8), mat(0xc2bdb2), px, g + 35, pz);
      addBox(px, pz, 6, 6, g - 2, g + 36, 0, 'peace memorial');
      box(px - 40, pz + 420, 30, 9, 10, 'Point Park gate', 0, 0xa9a196);
    }
    // the flight park round the LZ, the creek, Creek Rd and New England Rd (lookout-lz.js)
    LZL.build(api, lzXZ, TH);

    // Houses: top of the ridge, slope/foothills, Burkhalter Gap Rd, Sand Mountain side of the LZ, resort cabins.
    const { all, put: mk } = houseList();
    let n = 0;
    for (let k = 0; k < 900 && n < 120; k++) {
      // brow, both sides of Scenic Hwy
      const x = lerp(-1650, 1650, rand());
      if (x > -190 && x < 120) continue;
      const z = roadZ0(x) + (rand() < 0.6 ? -(20 + rand() * 75) : 18 + rand() * 90);
      if (api.slopeAt(x, z) < 0.2 && mk(x, z, Math.atan2(10, rimZ(x + 5) - rimZ(x - 5)), rand() < 0.4, true)) n++;
    }
    // no houses on the brow by launch or left of the office (the draws above are kept, so the rest stay where they were)
    dropHouses(all, h => h.x > -480 && h.x < 330 && h.z < roadZ0(h.x) + 110);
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

    // Roads: Scenic Hwy and Burkhalter Gap Rd (Creek Rd and New England Rd: lookout-lz.js)
    const hw = [];
    for (let i = 0; i <= 170; i++) {
      const x = -1700 + (3400 * i) / 170;
      hw.push({ x, z: roadZ(x), nx: 0, nz: 1 });
    }
    const nearRoad = hex => mat(hex, { side: THREE.DoubleSide });
    road(hw, 7, nearRoad(0x4d4f53), draped(0.35));
    road(pathPoints(BG, 7), 6, nearRoad(0x5a5a5c), draped(0.35));

    /* ---- The country beyond the flying site  ---- */
    const H = api.sampleH; // the drawn ground (the 40 m ridge strip and the far terrain are coarser than the exact height)
    const farRibbon = (pts, w, hex, lift) => {
      // a road on the coarse ground: sits a little higher, drawn over the terrain
      if (pts.length < 2) return;
      road(pts, w, mat(hex, { side: THREE.DoubleSide, ...decal(-3) }), (p, ax, az, bx, bz) => {
        const y = Math.max(H(ax, az), H(bx, bz), H(p.x, p.z)) + lift;
        return [y, y];
      });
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
      const I59 = points(`
        -16500,-350 -14500,-2250 -12500,-3000 -9000,-3875 -6500,-4000 -4000,-4125 -1500,-4075 250,-3950 1500,-4875 2250,-5125
        4250,-4675 7000,-4375 7500,-3000 8500,-2200 9500,-2000 11000,-1625`);
      const path = U.makePath(I59, 40),
        pts = [];
      for (let q = 0; q <= path.length; q += 40) {
        const p = path.atS(q),
          x = xOfA(p.x);
        if (x < OX(-11900) || x > OX(17400)) continue;
        pts.push({ x, z: gameZ(p.x, p.z) });
      }
      const P = withNormals(pts);
      farRibbon(P, 24, 0x5b5c5f, 1.5);
      farRibbon(P, 2, 0xd8d4c4, 1.7); // the median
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
      const cv = [0, 0, 0, 0],
        barns = [];
      for (let k = 0; k < 4000 && barns.length < 170; k++) {
        const x = lerp(OX(-11800), OX(9000), rand()),
          z = sandBrowZ(x) - 300 - rand() * 7000;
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
      for (let x = OX(-11900); x <= OX(9000); x += 40) top.push({ x, z: sandBrowZ(x) - 1600 - 250 * Math.sin(x / 1900) });
      farRibbon(withNormals(top), 6, 0x55565a, 1.2);
      // GA-136 climbs from I-59 at Trenton up the face onto the mountain
      const t0 = xOfA(-4000),
        climb = [];
      for (let k = 0; k <= 60; k++) {
        const f = k / 60,
          x = t0 - 600 * Math.sin(f * 3) - 200 * f,
          z = lerp(gameZ(-4000, -4125), sandBrowZ(t0) - 1600, f);
        climb.push({ x, z });
      }
      farRibbon(withNormals(climb), 6, 0x55565a, 1.2);
      // radio masts on the brow at the north end, red and white
      for (const [x, hm] of [
        [OX(3600), 150],
        [OX(4300), 120],
        [OX(5200), 170]
      ]) {
        const z = sandBrowZ(x) - 120,
          g = H(x, z),
          seg = 6;
        for (let i = 0; i < seg; i++) {
          put(
            new THREE.CylinderGeometry(0.9 - i * 0.1, 1.2 - i * 0.1, hm / seg, 4),
            mat(i % 2 ? 0xf2f2f2 : 0xc8322a),
            x,
            g + ((i + 0.5) * hm) / seg,
            z
          );
        }
        addBox(x, z, 2, 2, g - 2, g + hm, 0, 'radio mast');
      }
    }
    const thermHouses = all.slice(); // (the house-clump thermals keep their old sources)
    {
      // The brow houses are re-laid from their own seed: one big house now and then between the brow and the road (the cliff side), small
      // clusters of 3-5 back from the road, and many more trees than houses.
      dropHouses(all, h => h.brow);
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
      // real buildings: inside the detail sets the seeded and brow houses give way to Overture footprints (ODbL, OpenStreetMap)
      const inBox = h => {
        frame(h.x, h.z, _fr2);
        return rdW(_fr2[0], _fr2[1]) > 0.5;
      };
      dropHouses(all, inBox);
      const cab = cabins().list;
      for (const [a, c, w, d, rot, hh] of RDS.flatMap(S => S.D.bld)) {
        if (rdW(a, c) <= 0.5) continue;
        const p = realToGame(a, c),
          q = realToGame(a + Math.cos(rot) * 10, c + Math.sin(rot) * 10);
        const [hu, hv] = lzUV(p.x, p.z);
        if (LZL.zoneK(hu, hv) > 0.2) continue; // the LZ keeps the layout from the photo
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
      dropHouses(all, h => LZL.zoneK(...lzUV(h.x, h.z)) > 0.2);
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
        if (lift) put(new THREE.BoxGeometry(1.2, lift + 1, 1.2), trunk, c.x, y + lift / 2 - 0.5, c.z);
      }
    }
    // no house may sit on a road: New England Rd, Creek Rd and Burkhalter Gap Rd (after every draw, so the rest stay put)
    dropHouses(all, h => {
      const r = Math.hypot(h.w, h.d) / 2 + 1;
      return roadDist(h.x, h.z)[0] < 3 + r || LZL.roadNear(...lzUV(h.x, h.z), r);
    });
    api.chalets(all, 0x4a4a4e);
    // Bluffs: a band of pale sandstone cap rock where the ground breaks over along Sand Mountain's brow, so that the ridge reads as a clean
    // line from far away. (Lookout's own brow has its rock face, see cliffK.)
    const sandBrow = [];
    for (let x = OX(-12000); x <= OX(6500); x += 15) {
      const slope = sandBrowZ(x + 5) - sandBrowZ(x - 5),
        l = Math.hypot(10, slope);
      sandBrow.push({ x, z: sandBrowZ(x), nx: -slope / l, nz: 10 / l });
    }
    rockBand(sandBrow, {
      colors: [0xa69a7c, 0x7c7462],
      back: 10,
      front: 45,
      lift: 0.8,
      minDrop: 16,
      minTop: 330,
      height: 22,
      share: 0.5,
      out: 2,
      lean: 4,
      rough: 2,
      noise: z => [z * 0.01, z * 0.05]
    });

    {
      // Mown stripes across the LZ: ground texture with a known size helps judge height on the flare (8 m bands)
      const lzG = LZL.fieldGeo(
        THREE,
        (u, v) => {
          const q = lzXZ(u, v);
          return { x: q.x - LZC.x, z: q.z - LZC.z };
        },
        0
      ); // (follows the field's outline)
      const lzP = stripeOverlay(lzG, mowStripes());
      lzP.position.set(LZC.x, LZY + 0.03, LZC.z);
      add(lzP, false, true);
    }
    // Spot landing target near LZ center; windsock a little closer to the mountain.
    targetRings([11.43, 7.92, 4.4, 1.76], TGT.x, LZY, TGT.z); // 75 ft across
    const ws = lzXZ(-20, 45);
    windsock(ws.x, ws.z, concrete);
    // (every cumulus built here sits on a working thermal; the small clouds that are only to look at: src/world/cloud-detail.js)

    buildLift(api, thermHouses);
  }

  /* ---- Lift (docs/PHYSICS.md): src/world/worlds/site-air.js has the machinery; here are Lookout's places, numbers and mix ----
     Everything near the ground is small. Pockets have a strong core, a weak lift band out to their rim, then a ring of real sink just outside:
     you cannot fly a heading in constant lift, you have to find a core and turn in it. */
  const AIR = SW.siteAir;
  function buildLift(api, thermHouses) {
    const { gridH } = api,
      { level, meanWind, windBox } = AIR;
    // Low ground collects and heats the air that breaks away: 1 on the valley floor .. 0 on the mountain tops.
    const lowK = (x, z) => 1 - smooth(0.12, 0.8, (gridH(x, z) - LZY) / (RIM - LZY));
    const HEAT_REF = 0.9; // the average heat where thermals start (mostly wooded ridge and valley)
    // A source on the valley floor gets up to +6%, one on the high ground down to -12%.
    const heatK = (x, z) => clamp(1 + 0.5 * (sunHeat(x, z) / HEAT_REF - 1), 0.7, 1.25) * lerp(0.88, 1.06, lowK(x, z));
    const air = AIR.make({
        api,
        seed: 2024,
        sunDir: SW.worlds.lookout.sun,
        cover: coverAt,
        surface: (sunK, sum, total) => sunK * (sum / total),
        heatK,
        lowK,
        leanS: (h, climb) => (0.3 * h) / climb,
        // Mostly (4 in 5) the cloud thermals start out in the valley, the rest on the slope; then they drift up toward the ridge and with the wind.
        cloudSpot: (o, h) => {
          o.x = lerp(-2600, 2600, h(1));
          o.z = h(7) < 0.8 ? lerp(RZ0 - 1350, RZ0 - 3600, h(2)) : lerp(RZ0 - 300, RZ0 - 1300, h(2));
        },
        cloudN: 6,
        cloudGrow: [400, 1100]
      }),
      { rand, therm, big, thermal, col, cycle, inColumn, cloudGroup, sunHeat } = air;
    const colTop = () => cloudBase() + 120; // m: every column reaches cloud base; from there on its cloud carries the lift (cloud-air.js)

    /* 1) Fixed sources: the foothill knobs (rad: how far out their pockets scatter, m; n: how many; S: strength, m/s; the construction hill is
       the strongest, the knobs further east next) and the house clumps. */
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
    const clumps = air.houseClumps(thermHouses, 16);
    const cloudVis = air.clouds.map(() => cloudGroup(14, 320, 260, 460, 130, 360, 0.6));

    /* 2) Ridge thermals: always at least two along the ridge, each in a random spot up to a mile either side of launch. They start on the slope
       below the brow, come up through the ridge lift and lean downwind under a cumulus you can see from launch. By wind level: RT_N slots, RT_K
       strength. High wind tears at them. */
    const RT_N = [2, 3, 4, 2, 2],
      RT_K = [0.85, 1, 1.15, 0.75, 0.6],
      ridge = air.ridgeSlots(4, -1609, 1609, rimZ);
    const eachRidge = (t, fn) => {
      const n = RT_N[level()];
      for (let s = 0; s < n; s++) for (let j = 0; j < 2; j++) fn(ridge.state(ridge.slots[s], j, t), s, j);
    };
    const ridgeWind = windBox();
    function ridgeThermLift(P, t, agl) {
      const top = colTop();
      if (P.y > top || agl < 8) return 0;
      const wl = level(),
        Vm = meanWind(P.y, ridgeWind),
        capY = smooth(8, 50, agl) * smooth(top, top - 200, P.y);
      let L = 0;
      eachRidge(t, (o, s, j) => {
        if (!o.on || o.life <= 0 || !inColumn(o, P, Vm, top, 0.6, 0.2, 2.5)) return;
        const rag = wl >= 3 ? 0.7 + 0.3 * Math.sin(t * 0.9 + s * 2.1 + j) * Math.sin(t * 0.37 + s) : 1;
        L += o.S * RT_K[wl] * rag * o.life * col.core * capY * col.lo * col.hi;
      });
      return L;
    }
    const ridgeVis = ridge.slots.flatMap(sl => [0, 1].map(j => ({ sl, j, c: cloudGroup(12, 300, 220, 360, 110, 300, 0.55) })));

    /* 3) Foothill thermals: the sunny tops of the foothills past the LZ throw off some of the strongest thermals around (core 3.6-4.6 m/s).
       One sits over each peak and cycles on its own, up about 65% of the time. */
    const COL_K = [1, 1, 1.05, 0.8, 0.65], // strength by wind level, for these and the route thermals
      fhTherms = [];
    KNOBS.forEach(([u, h]) => {
      if (h < 9) return;
      const p = lzXZ(u, -520 + 70 * Math.sin(u / 260));
      fhTherms.push({ x: p.x, z: p.z, h });
    });
    CHAIN.forEach(k => {
      if (k.h >= 45) fhTherms.push({ x: k.x, z: chainZ(k.x) + k.off, h: k.h });
    });
    const rollFoothills = () =>
      fhTherms.forEach(f => {
        f.S = (3.6 + 1.0 * clamp((f.h - 9) / 90, 0, 1) * (0.6 + 0.4 * rand())) * f.hk;
        f.R = 110 + 40 * rand();
        f.T = 420 + 300 * rand();
        f.ph = rand() * f.T;
      });
    fhTherms.forEach(f => {
      f.g0 = gridH(f.x, f.z);
      f.hk = heatK(f.x, f.z);
    });
    rollFoothills();
    // Lift at P from a list of cycling columns.
    const colWind = windBox();
    function columnsLift(list, P, t, agl) {
      const top = colTop();
      if (P.y > top || agl < 6) return 0;
      const K = COL_K[level()],
        Vm = meanWind(P.y, colWind),
        capY = smooth(6, 45, agl) * smooth(top, top - 220, P.y);
      let L = 0;
      for (const f of list) {
        if (AIR.aside(P, f.x, f.g0, Vm) || !cycle(f, t).on) continue;
        if (inColumn(f, P, Vm, top, 0.55, 0.25, 2.8)) L += f.S * K * f.life * col.core * capY * col.lo * col.hi;
      }
      return L;
    }
    const columnVis = f => ({ f, c: cloudGroup(8, 280, 200, 320, 100, 260) }),
      footVis = fhTherms.map(columnVis);

    /* 4) Route thermals for the cross-country courses, from Cloudland Canyon to Point Park and over Sand Mountain. Sources are picked from the
       real terrain every flight; each cycles like the foothill thermals. RO_N0 of them on the layout's random numbers, then SO_N more down the
       south valley (past Cloudland, as far as the traced map goes: x -13 km) on their own, so that a change there leaves the others alone.
       A row: [how many, tries, where]. Every course needs lift on and off its line; add rows at the end. */
    const RO_N0 = 102,
      SO_N = 30,
      roTherms = air.routeThermals(RO_N0 + SO_N);
    const midV = (x, f) => lerp(rimZ(x) - RF, sandBrowZ(x) + SF, f), // across the valley floor: 0 = foot of Lookout's face, 1 = foot of Sand Mountain's
      onBrow = x => gridH(x, rimZ(x) + 30) > crestY(x) - 90, // not where the brow drops into a gap
      LOW = 0.5; // how much the valley sources lean toward low ground
    const home = air.sources(rand, 500),
      ROUTE = (({ spot, best, between: b }) => {
        const old = (x0, x1, z0, z1, S0, S1) => () => {
          const q = OLD(b(x0, x1), b(z0, z1));
          return { x: q.x, z: q.z, S: S0 + S1 * rand() };
        }; // places in the older, smaller map's frame
        return [
          [5, 60, spot(OX(-5600), OX(-1900), x => rimZ(x) - (60 + 200 * rand()), 2.8, 0.8, onBrow)], // off the brow
          [2, 60, old(-5800, -4700, -500, 400, 2.9, 0.7)], // Cloudland Canyon: the rims and the mouth
          [
            10,
            120,
            best(
              spot(OX(-6600), OX(-1400), x => midV(x, b(0.1, 0.9)), 2.6, 0.8),
              LOW
            )
          ], // the valley floor, down past Cloudland
          [
            4,
            80,
            best(
              spot(OX(-1000), OX(700), x => b(sandBrowZ(x) + 500, -1950), 2.6, 0.8),
              LOW
            )
          ], // the glide home from Sand Mountain
          [
            5,
            60,
            best(
              spot(OX(-4200), OX(600), x => sandBrowZ(x) - 150 - 1100 * rand(), 3.0, 0.8),
              0
            )
          ], // Sand Mountain's plateau
          // The Point Park route north-east
          [8, 60, spot(OX(2600), OX(14000), x => rimZ(x) - (60 + 220 * rand()), 2.8, 0.8, onBrow)], // off the brow up to the point
          [2, 60, spot(OX(13800), OX(14800), x => rimZ(x) + b(-250, 300), 3.0, 0.7)], // the point itself
          [
            10,
            120,
            best(
              spot(OX(2600), OX(13500), x => rimZ(x) - b(900, 3600), 2.6, 0.8),
              LOW
            )
          ], // Lookout Valley's floor
          [
            2,
            60,
            best(
              spot(OX(1700), OX(2600), () => b(-700, -1600), 2.6, 0.8),
              LOW
            )
          ], // the last valley glide back toward launch
          [
            4,
            60,
            best(
              spot(OX(3000), OX(13500), x => rimZ(x) + b(300, 1500), 2.8, 0.8),
              LOW
            )
          ], // fields on top behind the brow
          // The Sand Mountain, ridge and triangle tasks
          [
            7,
            100,
            best(
              spot(OX(-4500), OX(3200), x => sandBrowZ(x) - b(200, 1800), 2.8, 0.8),
              0
            )
          ],
          [
            3,
            80,
            best(
              spot(OX(-1200), OX(2400), x => midV(x, b(0.2, 0.8)), 2.6, 0.8),
              LOW
            )
          ],
          [
            4,
            100,
            best(
              spot(OX(-2500), OX(1500), x => sandBrowZ(x) - b(900, 2100), 2.8, 0.8),
              0
            )
          ], // deep on Sand Mountain
          [
            2,
            60,
            best(
              spot(OX(1200), OX(3000), x => sandBrowZ(x) - b(150, 700), 2.8, 0.7),
              0
            )
          ], // where the crossing arrives
          [3, 60, spot(OX(-4500), OX(-3300), x => rimZ(x) - (80 + 220 * rand()), 2.9, 0.7)], // the south cove, where ridge lift is weak
          [1, 60, spot(OX(14000), OX(14700), x => rimZ(x) + b(-100, 200), 3.0, 0.6)], // the tip of the point, where the ridge lift ends
          [
            3,
            60,
            best(
              spot(OX(9800), OX(14000), x => rimZ(x) - b(100, 900), 2.8, 0.7),
              LOW
            )
          ], // Covenant to the point
          [4, 60, spot(OX(1700), OX(8200), x => rimZ(x) - (60 + 400 * rand()), 2.8, 0.7)], // the brow north of launch, for calm air
          [
            3,
            80,
            best(
              spot(OX(-6000), OX(2000), x => midV(x, b(0.15, 0.85)), 2.7, 0.8),
              LOW
            )
          ], // more on both valley floors
          [
            3,
            80,
            best(
              spot(OX(2600), OX(13000), x => rimZ(x) - b(1000, 3200), 2.7, 0.8),
              LOW
            )
          ],
          [
            3,
            80,
            best(
              spot(400, 2400, () => b(-6800, -8000), 2.8, 0.7),
              LOW
            )
          ], // the cove in Sand Mountain
          [
            2,
            80,
            best(
              spot(-1600, 300, () => b(-4500, -5300), 2.8, 0.7),
              LOW
            )
          ], // the foot of Sand Mountain's brow by the hop
          [
            2,
            80,
            best(
              spot(1600, 2600, () => b(-3400, -4600), 2.7, 0.7),
              LOW
            )
          ], // the valley toward the cove
          [2, 60, spot(11800, 13400, x => rimZ(x) - (80 + 300 * rand()), 2.9, 0.6)], // the brow short of Point Park
          [1, 60, spot(15000, 15600, x => rimZ(x) - (100 + 250 * rand()), 2.9, 0.6)], // off Point Park
          [
            2,
            80,
            best(
              spot(500, 2300, () => b(-8300, -9100), 2.9, 0.7),
              0
            )
          ], // Sand Mountain's plateau north of the cove
          [1, 60, old(-5600, -4900, -300, 100, 2.9, 0.6)] // Cloudland's mouth, on the open-class line
        ];
      })(home);
    let southRand = null;
    const south = air.sources(() => southRand(), 550),
      SOUTH = (({ spot, best, between: b }) => [
        [
          12,
          150,
          best(
            spot(-13000, -6600, x => midV(x, b(0.1, 0.9)), 2.6, 0.8),
            LOW
          )
        ], // the valley floor
        [7, 80, spot(-13000, -6200, x => rimZ(x) - (60 + 240 * southRand()), 2.8, 0.8, onBrow)], // off the brow
        [
          7,
          100,
          best(
            spot(-13000, -5600, x => sandBrowZ(x) - b(150, 1600), 2.8, 0.8),
            0
          )
        ], // Sand Mountain's plateau
        [
          4,
          60,
          best(
            spot(-10500, -6500, x => rimZ(x) + b(250, 1200), 2.8, 0.7),
            0
          )
        ] // behind the brow, south of the canyon
      ])(south);
    function rollRoute(seed) {
      const pts = ROUTE.flatMap(row => home.pick(...row));
      for (let i = 0; i < RO_N0; i++) home.place(roTherms[i], pts[i]);
      southRand = U.makeRand(((seed || 0) ^ 0x2b5c1) >>> 0);
      const out = [];
      for (const row of SOUTH) out.push(...south.pick(...row, out));
      for (let i = 0; i < SO_N; i++) south.place(roTherms[RO_N0 + i], out[i]);
    }
    const southPuffs = U.makeRand(7171); // (the south clouds' own numbers)
    const routeVis = roTherms.map((f, i) =>
      i < RO_N0 ? columnVis(f) : { f, c: cloudGroup(8, 280, 200, 320, 100, 260, 0.58, southPuffs) }
    );

    /* 5) Cloud streets. On a street day most of the ordinary route thermals do not get going. */
    const ST = air.streets([4000, -1500], 14000, (rr, seed) => {
      const sq = U.makeRand((seed ^ 0x5017) >>> 0);
      roTherms.forEach((f, i) => {
        if ((i < RO_N0 ? rr : sq)() < 0.6) f.S = 0;
      });
    });
    api.addLift(ST.lift);

    // Every frame: the clouds and their shadows, then the nearest shadows go to the shaders.
    const visWind = windBox();
    api.onUpdate(() => {
      const t = AIR.now(),
        n = RT_N[level()],
        Vm = meanWind(cloudBase() - 30, visWind);
      air.showCloudThermals(cloudVis, t);
      for (const { sl, j, c } of ridgeVis) {
        const o = ridge.state(sl, j, t);
        air.showColumnCloud(c, o, sl.i < n ? air.cloudK(o, 0.62, 0.7, 0.08, sl) : 0, Vm, 2.5, 520, RT_K[level()]);
      }
      const Vc = meanWind(cloudBase() - 20, visWind);
      // Where a route column gives no lift under base (past Point Park, below), its cloud gives none either.
      const s = f => (0.3 * (cloudBase() - SW.cloudAir.REACH - f.g0)) / 2.8,
        inReach = f => f.x + Vc.x * s(f) <= X_END + 1500;
      const show = (list, works) => {
        for (const { f, c } of list) air.showColumnCloud(c, f, air.cloudK(cycle(f, t)), Vc, 2.8, 440, works(f) ? COL_K[level()] : 0);
      };
      show(footVis, () => true);
      show(routeVis, inReach);
      ST.show();
      SW.cloudShade.set(air.shadowers, api.camera);
    });

    /* rollThermals(seed): a new layout of every thermal for one flight. The sources stay put; where each pocket sits, how strong it is and
       where it is in its cycle are new each time. The parts draw random numbers in this order: add new draws only at the end.
       Then every thermal gets its turn in a Full day (src/sim/day-lift.js), which draws none. */
    // 1 on Lookout and its slope .. 0 from the foot of the mountain out over the valley.
    const onLookout = f => smooth(1300, 700, rimZ(f.x) - f.z);
    function rollThermals(seed) {
      air.reseed(seed);
      air.rollLaunchAir(rimZ, [26, -700, 1000], [12, -500, 900]);
      rollValleyThermals();
      rollBigThermals();
      rollRidgeFalseThermals();
      air.rollClouds();
      ridge.roll();
      rollFoothills();
      rollRoute(seed);
      rollHouseThermals();
      ST.roll(seed);
      for (const list of [[...roTherms, ...fhTherms], therm, air.weak, air.pockets])
        SW.dayLift.deal(list, (f, sun) => sunHeat(f.x, f.z, sun), onLookout, X_COMPASS);
    }
    // The valley: small pockets clustered over the foothill knobs, house clumps and the two little hills.
    function rollValleyThermals() {
      const spaced = (x, z) => therm.every(q => Math.hypot(q.x - x, q.z - z) > 80); // pockets keep apart so one never runs into the next
      const KNOB = { radius: [27, 7], strength: [0.7, 0.3], sinkRing: 0.32, cycleS: [85, 60], floor: 0.3 };
      hot.forEach(src => {
        // the foothill thermal on the same knob (within 250 m), if there is one: the pockets remember it (fh)
        const off = f => Math.hypot(f.x - src.x, f.z - src.z),
          nearestFh = fhTherms.reduce((best, f) => (off(f) < off(best) ? f : best), fhTherms[0]),
          sameKnob = nearestFh && off(nearestFh) < 250;
        for (let k = 0; k < src.n; k++) {
          // a random spot within src.rad of the source, tried up to 40 times to keep 80 m from every other pocket
          let x,
            z,
            tries = 0;
          do {
            const angle = rand() * Math.PI * 2,
              dist = Math.sqrt(rand()) * src.rad;
            x = src.x + Math.cos(angle) * dist;
            z = src.z + Math.sin(angle) * dist;
          } while (!spaced(x, z) && ++tries < 40);
          const th = thermal('hot', x, z, KNOB, src.S);
          if (sameKnob) th.fh = nearestFh;
          therm.push(th);
        }
      });
      const CLUMP = { radius: [24, 7], strength: [0.55, 0.45], sinkRing: 0.3, cycleS: [80, 60], floor: 0.25 };
      clumps.forEach(c => {
        const belowLaunchK = 0.3 + 0.7 * smooth(500, 1100, Math.hypot(c.x / c.n, c.z / c.n - RZ0)); // on the slope right below launch they only trickle
        air.scatter('gen', 2, c.x / c.n, c.z / c.n, 120, CLUMP, belowLaunchK);
      });
      const HILL = { radius: [25, 7], strength: [0.8, 0.2], sinkRing: 0.3, cycleS: [90, 50], floor: 0.25 };
      HILLS.forEach(hill => air.scatter('gen', 3, hill.x, hill.z, 160, HILL));
    }
    /* The real ('big') thermals over the approach: wide, with a broad smooth core, full by ~60 m above the ground, steady climbs. */
    function rollBigThermals() {
      const SMALLER = { radius: [120, 30], strength: [0.9, 0.1], sinkRing: 0.25, cycleS: [180, 60], floor: 0.65 },
        WIDER = { ...SMALLER, radius: [130, 30] };
      // on the slope coming down to the LZ, within half a mile either side of its line
      const slope = () => {
        const x = (rand() - 0.5) * 1609,
          f = 0.38 + 0.3 * rand();
        return { x, z: rimZ(x) - f * 1500 };
      };
      // just off the brow, x0 to x0 + x1 m either side of launch and r0 to r0 + r1 m out
      const offBrow = (x0, x1, r0, r1) => () => {
        const x = (rand() < 0.5 ? -1 : 1) * (x0 + rand() * x1);
        return { x, z: rimZ(x) - (r0 + r1 * rand()) };
      };
      air.addBig(3, SMALLER, slope, 300);
      air.addBig(2, WIDER, () => lzXZ((rand() - 0.5) * 1100, 180 + 160 * rand()), 350); // the flat land beside the LZ
      air.addBig(2, SMALLER, offBrow(300, 1300, 130, 70), 400);
      air.addBig(1, SMALLER, offBrow(200, 450, 40, 40)); // close in, right on the ridge
      air.addOverLaunch(RZ0 - 40, RIM + 100);
      therm.push(...big);
    }
    // False thermals, small, punchy and short-lived: three within a mile and a quarter of launch and one in Burkhalter Gap.
    function rollRidgeFalseThermals() {
      for (let n = 0; n < 3; n++) {
        const x = (rand() - 0.5) * 2 * 2000,
          r = 90 + 50 * rand();
        therm.push(thermal('hot', x, rimZ(x) - r, AIR.FALSE));
      }
      therm.push(thermal('hot', GAPX, rimZ(GAPX) - 40, AIR.GAP));
    }
    // House thermals over the Burkhalter Gap Rd cabins (strongest over the southern log cabins) and off the two bumps: a bit of lift there most
    // of the time.
    function rollHouseThermals() {
      const HOUSE = { radius: [24, 6], strength: [0.85, 0.15], sinkRing: 0.3, cycleS: [80, 50], floor: 0.55 };
      cabins().groups.forEach(g => air.scatter('gen', g.S > 1 ? 3 : 2, g.x, g.z, 70, HOUSE, g.S));
      [HILLS[0], HILL_S].forEach(q => air.scatter('gen', 2, q.x, q.z, 60, { ...HOUSE, strength: [0.9, 0.1] }));
    }
    rollThermals(2024); // the first layout; then a new one every flight
    SW.worlds.lookout.newFlight = () => rollThermals(Math.floor(Math.random() * 1e9));

    // The thermals working at time t, for the other cross-country pilots and the birds (the same ones you fly): those worth stopping for.
    SW.worlds.lookout.rivalThermals = t => {
      const out = [],
        wl = level();
      for (const f of [...roTherms, ...fhTherms]) air.seeColumn(out, cycle(f, t), COL_K[wl], 2.8);
      eachRidge(t, o => air.seeColumn(out, o, RT_K[wl], 2.5));
      air.seeCloudsAndBig(out, t, cloudBase() - 230);
      if (ST.ST.list.length && ST.wind())
        for (const st of ST.ST.list)
          for (let a = -ST.LEN; a <= ST.LEN; a += 900) {
            // cloud streets: a point under each stretch of the line
            const x = -ST.ST.dz * st.c + ST.ST.dx * a,
              z = ST.ST.dx * st.c + ST.ST.dz * a;
            if (x < OX(-9000) || x > X_END + 1500) continue;
            out.push({ x, z, r: ST.WIDE, w: st.S * 0.8 * ST.works(), top: cloudBase() - 60, ymin: gridH(x, z) + 250 });
          }
      // The glass-off of a Full day's evening: hawks hang in its good stretches, a marker every 800 m, 150 m out
      if (SW.day.now.glass > 0) {
        let fresh = 1; // places whose sun may be worked out in this call: all at once would hold up the picture
        for (let x = -11000; x < X_END; x += 800) {
          if (!SW.dayLift.sunKnown(EVENING, x) && fresh-- <= 0) continue;
          out.push({ x, z: rimZ(x) - 150, r: 120, w: SW.dayLift.glassOff(EVENING, x, 150, 100, 100, t), top: RIM + 250 });
        }
      }
      return out.filter(q => q.w >= 1.5); // (m/s; each pilot's strategy has its own limit: src/modes/rivals.js)
    };
    // for the launch prompt, the other pilots and the thermals farther north (valley-thermals.js)
    const EVENING = { height: gridH, rimZ, xCompass: X_COMPASS }; // the land that the glass-off asks for its sun (sim/day-lift.js)
    SW.lookoutLift = { evening: EVENING, sun: SUN, geo: { rimZ, crestY, sandBrowZ, wReal }, onLookout };

    /* Thermal strength by altitude (m above sea level -> peak core lift, m/s): weak in the valley, stronger with height; 1.27 m/s (250 fpm) at
       launch altitude for generic air. Hot sources reach ~610 fpm there. All fade out under cloud base. */
    const CAPS = {
      gen: air.heightCap(
        [
          [207, 0.25],
          [616, 1.27],
          [1005, 2.3],
          [1372, 3.0]
        ],
        226
      ),
      hot: air.heightCap(
        [
          [207, 0.55],
          [420, 2.0],
          [616, 3.1],
          [1005, 3.6],
          [1372, 3.8]
        ],
        226
      ),
      big: air.bigHeightCap(207, 410, 226)
    };
    const NO_ROCK_K = 0.3, // a wooded stretch of brow with no rock face makes this share of the rock face's ridge lift
      // (the real ground's own slopes drive the lift where a dem set covers the brow)
      gapK = x => lerp(lerp(NO_ROCK_K, 1, Math.abs(x) <= WALL.x ? nearK(x) : cliffK(x)), 1, demX(x));
    const RL = (RLk = SW.ridgeLift.make({
      height: (x, z) => SW.worlds.lookout.height(x, z),
      xCompass: X_COMPASS,
      sun: () => SUN,
      cover: canopyCover,
      share: (x, z) => {
        const J = SW.joined;
        if (!J) return 1;
        const o = J.L2H(x, z, shQ);
        return 1 - J.HW(o.x, o.z);
      },
      faceK: (x, z) => {
        const d = Math.abs(rimZ(x) - z);
        return d < 400 ? lerp(gapK(x), 1, smooth(200, 400, d)) : 1;
      }
    }));
    SW.ridgeLift.inst.lookout = RL; // (audits, dev viewer)
    // The big thermals are columns that lean downwind with height; the pockets drift downwind with their age (s).
    let liftY = 0;
    const drift = (th, age) => {
      if (th.kind !== 'big') return age;
      if (th.g0 === undefined) th.g0 = gridH(th.x, th.z);
      return (0.3 * Math.max(0, liftY - th.g0)) / 2.8;
    };
    const faceWind = AIR.faceWindAt(RIM);
    api.setLift(P => {
      const t = AIR.now(),
        r = rimZ(P.x) - P.z,
        wf = faceWind((rimZ(P.x + 5) - rimZ(P.x - 5)) / 10),
        agl = P.y - gridH(P.x, P.z),
        D = SW.liftDbg; // (the dev lift viewer's sums)
      // Ridge lift, lee sink and rotor: ridge-lift.js reads every slope of the joined map (it adds itself to SW.liftDbg.ridge)
      const wallL = RL.lift(P);
      let L = wallL;
      // in Medium and High wind the face air swamps the random pockets and sink rings near launch
      const wallK = 1 - 0.8 * smooth(0.45, 0.8, wf) * smooth(320, 160, r) * smooth(-20, 20, r);
      L = air.launchAirLift(L, P, t, agl, wallK);
      /* Valley pockets and the big approach thermals. Each pocket forms over its source, breaks up once the wind has carried it a few hundred
         metres and dies out in the lee rotor and the wind shadow behind a brow. A knob's pockets work in the gaps between its foothill
         thermal's cycles, not inside its core. */
      const ri = P.y < cloudBase() ? RL.info(P) : null,
        leeK = ri ? 1 - smooth(0.1, 0.6, Math.max(ri.lee, ri.shadow)) : 1;
      liftY = P.y;
      const fade = (th, age, Vm) =>
        leeK * (th.fh ? 1 - cycle(th.fh, t).life : 1) * smooth(800, 450, th.kind === 'big' ? 0 : Vm.speed * age);
      // small punchy pulses along Burkhalter Gap Rd
      const roadPulse = cap => {
        const [d, sn] = roadDist(P.x, P.z);
        if (d >= 45 || agl >= 300) return 0;
        const pulse = Math.pow(Math.max(0, Math.sin(t * 2.6 + sn * 0.05)), 3);
        return ((0.8 * pulse * smooth(45, 12, d) * smooth(8, 50, agl) * smooth(300, 150, agl)) / cap) * SW.day.now.strength;
      };
      const q = air.pocketLift(P, t, agl, CAPS, drift, fade, roadPulse);
      L += q.big;
      L += q.small;
      const lzL = AIR.lzLift(P.y - LZY, lzM(P.x, P.z));
      L += lzL;
      const cloudL = agl > 15 ? air.cloudLift(P, t, agl) : 0;
      L += cloudL;
      if (D) D.cloud += cloudL;
      // Route thermals not past Point Park. (Near base: where the column was at SW.cloudAir.REACH under it.)
      const [hx] = AIR.highLean(P.y);
      const columns =
        ridgeThermLift(P, t, agl) + columnsLift(fhTherms, P, t, agl) + (P.x - hx > X_END + 1500 ? 0 : columnsLift(roTherms, P, t, agl));
      L += columns;
      if (D) D.false += L - wallL - (q.big + lzL + columns) - cloudL; // the small punchy pockets are the false thermals
      // The glass-off, in the evening of a Full day (it counts as ridge lift: it is no thermal to circle in)
      if (SW.day.now.glass > 0) {
        const glass = SW.dayLift.glassOff(EVENING, P.x, r, P.y - RIM, agl, t);
        L += glass;
        if (D) D.ridge += glass;
      }
      return L;
    });
  }

  // The sun over Lookout Mountain, picked every time the world loads: it lights the sky and the ground, casts the cloud shadows and heats the
  // ground (slopes facing it and open fields make the best thermals).
  const SUN = { doy: 152, hour: 13, elev: 70, az: 160 },
    rollSun = () => AIR.rollSun(SUN, SW.worlds.lookout.sun, 34.69, -85.36, 30);

  /* ---- Cross-country courses ----
     sport(name, sub, ref, tps): about 10-18 km. open(...): longer. ref: s, a good time. tps: the turnpoints in order; the goal is
     always the LZ. Place a turnpoint with tp(x, z, radius, name), brow(x, metres out from the brow, ...) (60 m is in the ridge lift) or
     sand(x, metres in from Sand Mountain's brow, ...). x runs along compass 30 from launch, so south down the valley is -x; keep x over
     -12,500: the roads, towns and thermals end at about -13 km. Scoring: src/sim/free-score.js; climb window and start: src/modes/xc.js; which
     courses fly in each competition: src/modes/comp.js. */
  function courses() {
    const tp = (x, z, r, name) => ({ x, z, r, name }),
      brow = (x, out, r, name) => tp(x, rimZ(x) - out, r, name),
      sand = (x, inn, r, name) => tp(x, onSand(x, sandBrowZ(x), inn), r, name);
    const goal = { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' };
    const open = (name, sub, ref, tps) => ({ name, sub, ref, base: 1830, tps, goal: { ...goal } }),
      sport = open; // (the same shape: the name says which class flies it)
    const NORTH = brow(805, 60, 200, 'NORTH RIDGE'),
      LAUNCH = brow(0, 40, 250, 'LAUNCH'),
      home = (...tps) => [{ ...NORTH }, ...tps, { ...LAUNCH }]; // the first turnpoint half a mile up the ridge, the last back over launch
    const cc = OLD(-5100, -150),
      canyon = name => tp(cc.x, cc.z, 300, name), // Cloudland Canyon's mouth
      sm = OLD(-300, -3900),
      foothills = lzXZ(480, -520);
    // I-59 down the valley (its traced line, real frame) and Trenton, where GA-136 meets it
    const I59C = U.monotone([
        [-12500, -3000],
        [-9000, -3875],
        [-6500, -4000],
        [-4000, -4125]
      ]),
      i59 = (a, r, name) => tp(xOfA(a), gameZ(a, I59C(a)), r, name),
      trenton = () => tp(xOfA(-4000), gameZ(-4000, -4125), 300, 'TRENTON');
    return {
      xc: sport('Lookout valley loop', 'valley loop, 10 km', 900, [
        { ...NORTH },
        brow(-1609, 60, 200, 'SOUTH RIDGE'), // a mile south along the ridge
        tp(-1400, -1650, 250, 'SOUTH FIELD'), // an open field in the valley south of the LZ
        tp(foothills.x + 1609 * Math.cos(Math.PI / 6), foothills.z - 1609 * Math.sin(Math.PI / 6), 250, 'NORTH OF FOOTHILLS') // a mile due north of them
      ]),
      xco: open(
        'Lookout open class',
        'Cloudland, Sand Mtn, launch, 18 km',
        1500,
        home(canyon('CLOUDLAND CANYON N'), tp(sm.x, onSand(sm.x, sm.z, 200), 300, 'SAND MOUNTAIN'))
      ),
      xcp: open(
        'Lookout open class: Point Park',
        'Covenant, Point Park, valley, launch, 31 km',
        2600,
        home(
          brow(X_COV, 60, 300, 'COVENANT COLLEGE'),
          brow(X_END, -100, 400, 'POINT PARK'), // over the peace memorial on the point
          brow(OX(8000), 2400, 300, 'LOOKOUT VALLEY') // the middle of the valley floor on the way home
        )
      ),
      xcs: open(
        'Lookout open class: Sand Mountain',
        'Sand Mtn north, centre, south, launch, 18 km',
        1600,
        home(
          sand(OX(2200), 500, 300, 'SAND MTN NORTH'),
          sand(-800, 400, 300, 'SAND MTN CENTRE'),
          sand(OX(-3800), 600, 300, 'SAND MTN SOUTH')
        )
      ),
      xcr: open(
        'Lookout open class: ridge north and south',
        'north brow 3 mi, south brow 2.5 mi, launch, 18 km',
        1500,
        home(brow(OX(4828), 60, 300, 'NORTH BROW'), brow(OX(-4000), 60, 300, 'SOUTH BROW'))
      ),
      xct: open(
        'Lookout open class: big triangle',
        'north brow, Sand Mtn, south brow, launch, 22 km',
        1900,
        home(
          brow(OX(4500), 80, 300, 'TRIANGLE NORTH'),
          sand(800, 300, 300, 'TRIANGLE WEST \u00b7 SAND MTN'),
          brow(OX(-3800), 80, 300, 'TRIANGLE SOUTH')
        )
      ),
      xs2: sport(
        'Lookout sport class: north ridge',
        'north brow, valley north, launch, 10 km',
        900,
        home(brow(OX(3400), 60, 250, 'NORTH BROW'), brow(2000, 1700, 250, 'VALLEY NORTH'))
      ),
      xs3: sport(
        'Lookout sport class: south ridge',
        'south brow, valley south, launch, 10 km',
        900,
        home(brow(OX(-2800), 60, 250, 'SOUTH BROW'), brow(-2000, 1700, 250, 'VALLEY SOUTH'))
      ),
      xs4: sport(
        'Lookout sport class: valley triangle',
        'valley north, valley south, launch, 10 km',
        900,
        home(brow(1700, 2300, 250, 'TRIANGLE NORTH'), brow(-1700, 2300, 250, 'TRIANGLE SOUTH'))
      ),
      xs5: sport(
        'Lookout sport class: Sand Mountain hop',
        'Sand Mtn brow, launch, 10 km',
        900,
        home({ ...hop(), r: 300, name: 'SAND MTN BROW' }) // straight across the valley
      ),
      // South down the valley: free flights only
      xs7: sport('Lookout sport class: Cloudland Canyon', 'south brow, Cloudland Canyon, Trenton, 15 km', 960, [
        brow(-3000, 60, 250, 'SOUTH BROW'),
        canyon('CLOUDLAND CANYON'),
        trenton()
      ]),
      xs8: sport('Lookout sport class: south valley', 'south brow, Cloudland brow, I-59, Trenton, 18 km', 1380, [
        brow(-3000, 60, 250, 'SOUTH BROW'),
        brow(-6800, 60, 300, 'CLOUDLAND BROW'),
        i59(-7500, 300, 'I-59 SOUTH'),
        trenton()
      ]),
      xs9: sport('Lookout sport class: Cloudland and Sand Mountain', 'Cloudland Canyon, Sand Mtn south, 18 km', 1320, [
        canyon('CLOUDLAND CANYON'),
        sand(-5000, 300, 300, 'SAND MTN SOUTH')
      ]),
      xc7: open('Lookout open class: far south brow', 'Cloudland, far south brow, I-59, Trenton, 27 km', 2040, [
        brow(-3000, 60, 250, 'SOUTH BROW'),
        canyon('CLOUDLAND CANYON'),
        brow(-12000, 60, 400, 'FAR SOUTH BROW'),
        i59(-11000, 400, 'I-59 FAR SOUTH'),
        trenton()
      ]),
      xc8: open('Lookout open class: south valley and Sand Mountain', 'Cloudland, I-59, Sand Mtn far south, Trenton, 27 km', 2160, [
        canyon('CLOUDLAND CANYON'),
        i59(-9500, 400, 'I-59 SOUTH'),
        sand(-11500, 400, 400, 'SAND MTN FAR SOUTH'),
        sand(-6500, 400, 400, 'SAND MTN SOUTH'),
        trenton()
      ]),
      xc9: open('Lookout open class: south triangle', 'Cloudland, far south brow, Sand Mtn, launch, 32 km', 2700, [
        canyon('CLOUDLAND CANYON'),
        brow(-12500, 60, 400, 'FAR SOUTH BROW'),
        sand(-8000, 400, 400, 'SAND MTN SOUTH'),
        { ...LAUNCH }
      ])
    };
  }
  SW.worlds.lookout = {
    key: 'lookout',
    name: 'Lookout',
    sub: '2,020 ft · 1,340 ft AGL',
    tag: 'LOOKOUT MTN · GA',
    // where the clouds take over the lift (engine-world.js cloudAir / cloudTurb, cloud-air.js), m above sea level
    get cloudBase() {
      return cloudBase();
    },
    // Low cloud and fog to look at (src/world/cloud-detail.js). base: the lowest and highest this flight's tiny cumulus can have their bases,
    // m above sea level (launch is at 616); fogUnder: valley fog only on ground lower than this, m; slope: shreds only on hillsides steeper than this;
    // valley: which way the valley runs (rad; 0 = along x), so the fog lies along it.
    lowCloud: { base: [430, 800], fogUnder: 275, slope: 0.2, valley: 0 },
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
        const lv = SW.dayWind.standFor(SW.wind ? SW.wind.level : 2);
        return [9, 7, 5, 3, 2][lv] == null ? 5 : [9, 7, 5, 3, 2][lv];
      },
      get z() {
        return RAMP.zE + this.back;
      },
      get runLen() {
        return this.back + 1.2;
      } /* (takeoff ~1 m down the apron, as the ground falls away) */
    },
    /* The set-up area of a Full day (src/ui/setup-area.js), left of the ramp. The trees between the office and the ramp and the ramp's own bank
       hide the valley farther back, so you stand close to the ramp, about 5 ft from the edge, with your glider behind you on the left. The nearest
       tree is 7 m to the left: farther from the ramp or from the edge it comes into the view, most of all in its simple shape on phones.
       you: where you stand and which way you look at first (look: rad clockwise from straight out over the valley); glider: where your own
       glider is parked, by its hang point, and the way its nose points (yaw: rad to the left of straight out). */
    setup: {
      you: { x: -17.2, z: rimZ(-17.2) + 0.5, look: -0.05 },
      glider: { x: -22.5, z: rimZ(-22.5) + 9.2, yaw: 0 },
      /* Where you can walk from there (src/ui/setup-walk.js): x from and to, edge: how near the drop you come, back: how far from it, fences:
         the ends of the rail fence, gliders: the two set up behind the office (where `sails` in buildLaunchSite puts them). */
      boxes: boxPlaces(), // your gliders' storage boxes (above)
      shop: { ...shopPlace(), yaw: 0, half: SHOP.map(m => m / 2), high: 10.4 }, // a click on it opens the workshop (src/ui/glider-boxes.js)
      walk: {
        x: [-85.6, 4],
        edge: x => rimZ(x) + brink(x),
        back: x => rimZ(x) + 32.5, // (just across the road)
        fences: [
          [
            [-34.5, rimZ(-34.5) + 4.5],
            [-21, rimZ(-21) + 4.5]
          ]
        ],
        gliders: [
          { x: -41, z: rimZ(-44) + 18, yaw: 0.1 },
          { x: -53, z: rimZ(-44) + 17, yaw: -0.08 }
        ]
      }
    },
    /* The corners of the box pattern over the landing field, in flying order (career mode: src/modes/career-tasks.js): the windsock, the row of houses on
       Creek Road, where New England Road meets it, and the creek on the mountain's side. x, z: where the corner is flown. mark: the landmark itself, where the marker stands. */
    box: [
      ['THE WINDSOCK', [-20, 45], [-20, 45]],
      ['THE HOUSELINE', [-40, -125], [-47, -111]],
      ['NEW ENGLAND ROAD', [-160, -125], [-116, -121]],
      ['THE CREEK', [-160, 125], [-150, 139]]
    ].map(([name, at, mark]) => ({ name, ...lzXZ(...at), mark: lzXZ(...mark) })),
    // What career mode's tasks ask you to fly over or close to (src/modes/career-tasks.js)
    places: {
      canyon: OLD(-5100, -150), // Cloudland Canyon's mouth, as in the courses
      covenant: { x: X_COV, z: rimZ(X_COV) + 140 }, // Carter Hall
      point: { x: X_END, z: rimZ(X_END) + 170 }, // the peace memorial
      sandBrow: x => sandBrowZ(x), // past Sand Mountain's brow (-z) is over Sand Mountain
      gazebos: [
        [282, 8],
        [-300, 2]
      ].map(([u, v]) => {
        const p = lzXZ(u, v); // (the two picnic pavilions: lookout-lz.js, 'pav')
        return { ...p, y: height(p.x, p.z) };
      })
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
    xcTasks: courses(),
    liftCap: (P, L) => AIR.liftCap(L, P.y - height(P.x, P.z), rimZ(P.x) - P.z),
    /* Landing (final prompt, upright, flare, touchdown): down in the valley, never on the ridge, and (landing
       out) any open, flat field in front of the ridge, wherever the flight ends up: no trees or woods, gentle slope. Not on the mountain behind launch. */
    landable: (x, z) => height(x, z) < LZY + 60 || openField(x, z),
    openField,
    lzM, // how far out from the middle of the landing field: 1 on its edge
    height,
    surface,
    standTop,
    color,
    land,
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
    // The slope of the ground on the 100 m grid of the ridge lift, { gx, gz } in rise per metre: the night wind of a Full day runs down it (src/sim/day-wind.js)
    slopeAt: (x, z) => RLk && RLk.sample(x, z),
    // Extra turbulence (added to 1 as a multiplier): the rotor low over the LZ, where the gusts can be stronger than the wind itself, else the
    // lee rotor behind every ridge and the wind shadow over the top behind a brow (ridge-lift.js).
    turbAt(P) {
      if (!SW.wind || !SW.wind.at) return 0;
      const lz = AIR.lzRotor(lzM(P.x, P.z), P.y, LZY);
      return lz !== null ? lz : RLk ? RLk.turb(P) : 0;
    }
  };
})();
