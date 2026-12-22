/* World: Henson's Gap (Tennessee Tree Toppers, Walden Ridge above the Sequatchie Valley near Dunlap TN). Built from the TTT site guide:
   radial ramp at 35.349393 N, -85.331656 W, 2,380 ft MSL / ~1,420 ft over the LZ, preferred wind 320 (280-350 ok), ideal 5-10 mph, max 20;
   LZ a 40+ acre field north of Davis Loop and south of Henson Gap Rd, glide ~4.4:1; a venturi in the gap north of the ramp as the wind
   picks up; "extremely thermic" noon to 4 pm in spring and summer. The terrain is a real scan (hensons-data.js): AWS Terrain Tiles
   (USGS 1/3 arc-second) and ESA WorldCover, in an unwarped frame centred on the ramp (+x = compass 50 along the ridge, -z = compass 320).
   Lift: like Lookout's system, with ~50% more thermals, steady "house" thermals over the foothills in front of launch,
   and a much shorter stretch of ridge that works (about launch +-1.2 km; the escarpment bends away at Henson Gap).
   Uses: util/util.js, world/worlds/hensons-data.js, world/worlds/open-data/hvalley-detail.js, world/worlds/open-data/hridge-detail.js,
     world/worlds/open-data/hlaunch-detail.js, world/worlds/hensons-lz-data.js, world/engine-world.js, sim/wind.js,
     render/cloud-shade.js, world/ridge-lift.js, world/worlds/joined.js, dev/dev-tools.js, THREE (three.js r128, loaded from index.html).
   Used by: modes/rivals.js, world/worlds/milk-run.js.
*/
(function () {
  'use strict';
  const U = SW.util,
    { lerp, smooth, fbm, vnoise, clamp } = U;
  const D = SW.hensonsData,
    unb64 = t => {
      const b = atob(t),
        o = new Uint8Array(b.length);
      for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
      return o;
    };
  const HI = Object.assign({}, D.hi, { B: new Uint16Array(unb64(D.hi.b64).buffer) }),
    MD = Object.assign({}, D.mid, { B: unb64(D.mid.b64) });
  const FR = Object.assign({}, D.far, { B: unb64(D.far.b64) }),
    LCD = Object.assign({}, D.lc, { B: unb64(D.lc.b64) });
  const bil = (G, x, z, k0, k1) => {
    // bilinear sample of grid G (NaN outside), e = k0 + k1 * v
    const fx = (x - G.x0) / G.step,
      fz = (z - G.z0) / G.step;
    if (!(fx >= 0 && fz >= 0 && fx < G.nx - 1 && fz < G.nz - 1)) return NaN;
    const ix = fx | 0,
      iz = fz | 0,
      tx = fx - ix,
      tz = fz - iz,
      w = G.nx,
      i = iz * w + ix,
      B = G.B;
    return k0 + k1 * lerp(lerp(B[i], B[i + 1], tx), lerp(B[i + w], B[i + w + 1], tx), tz);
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
  const lcAt = (ix, iz) => {
    if (ix < 0 || iz < 0 || ix >= LCD.nx || iz >= LCD.nz) return 0;
    const k = iz * LCD.nx + ix;
    return (LCD.B[k >> 2] >> ((k & 3) * 2)) & 3;
  };
  function coverAt(x, z, out) {
    // [forest, open, built, water] weights, blended between 50 m cells
    out[0] = out[1] = out[2] = out[3] = 0;
    const fx = (x - LCD.x0) / LCD.step,
      fz = (z - LCD.z0) / LCD.step,
      ix = Math.floor(fx),
      iz = Math.floor(fz),
      tx = fx - ix,
      tz = fz - iz;
    out[lcAt(ix, iz)] += (1 - tx) * (1 - tz);
    out[lcAt(ix + 1, iz)] += tx * (1 - tz);
    out[lcAt(ix, iz + 1)] += (1 - tx) * tz;
    out[lcAt(ix + 1, iz + 1)] += tx * tz;
    return HDS.length ? hdCover(x, z, out) : out;
  }
  /* Real map detail (HENSONS MAP DEV: "Make Hensons as world accurate as Lookout is ... from the launch outwards, focusing on
     the Ridge line and then going out into the valley"). Sets in open-data/h*-detail.js (map-detail/tools/build_hensons_detail.py), each a
     box in this frame (a = x, c = z): chm (tree heights, USGS lidar), dem (ground, USGS 1 m lidar DEM) and bld (Overture, ODbL). Finer sets
     blend over coarser ones; each fades out over its box's edge (fade m). Hand-made things (ramp, pad, roads, the LZ lidar, the launch
     clearing, the lip) still win. SW.FEAT.realDetail. */
  const HDS = SW.FEAT.realDetail
    ? [SW.hvalleyDetail, SW.hridgeDetail, SW.hlaunchDetail]
        .filter(Boolean)
        .map(D => {
          const S = { D, B: unb64(D.chm), f: D.fade || 200, a1: D.a0 + D.na * D.step, c1: D.c0 + D.nc * D.step, dem: null };
          if (D.dem) {
            const b = unb64(D.dem.b64),
              G = D.dem;
            S.dem = new Uint16Array(b.buffer, b.byteOffset, b.byteLength >> 1);
            S.g = [G.a0, G.a0 + (G.na - 1) * G.step, G.c0, G.c0 + (G.nc - 1) * G.step];
          }
          return S;
        })
        .sort((p, q) => q.D.step - p.D.step)
    : []; // coarse first: finer sets blend over them
  const boxK = (a0, a1, c0, c1, x, z, f) => {
    const e = Math.min(x - a0, a1 - x, z - c0, c1 - z);
    return e <= 0 ? 0 : smooth(0, f, e);
  };
  let hdDW = 0; // how much of the last hdDem point was real ground
  function hdDem(x, z, h) {
    hdDW = 0;
    for (const S of HDS) {
      if (!S.dem) continue;
      const g = S.g,
        w = boxK(g[0], g[1], g[2], g[3], x, z, S.f);
      if (w <= 0) continue;
      const G = S.D.dem,
        A = S.dem,
        fx = Math.min((x - G.a0) / G.step, G.na - 1.001),
        fz = Math.min((z - G.c0) / G.step, G.nc - 1.001),
        ix = fx | 0,
        iz = fz | 0,
        tx = fx - ix,
        tz = fz - iz,
        n = G.na,
        i = iz * n + ix;
      h = lerp(h, 150 + lerp(lerp(A[i], A[i + 1], tx), lerp(A[i + n], A[i + n + 1], tx), tz) / 64, w);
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
      const D = S.D,
        w = boxK(D.a0, S.a1, D.c0, S.c1, x, z, S.f);
      if (w <= 0) continue;
      const B = S.B,
        fx = clamp((x - D.a0) / D.step - 0.5, 0, D.na - 1.001),
        fz = clamp((z - D.c0) / D.step - 0.5, 0, D.nc - 1.001),
        ix = fx | 0,
        iz = fz | 0,
        tx = fx - ix,
        tz = fz - iz,
        n = D.na,
        i = iz * n + ix;
      h = lerp(h, 0.2 * lerp(lerp(B[i], B[i + 1], tx), lerp(B[i + n], B[i + n + 1], tx), tz), w);
      hdW = hdW + (1 - hdW) * w;
    }
    return hdW > 0 ? h / hdW : 0;
  }
  function hdCover(x, z, out) {
    // where the trees really stand: the lidar's forest replaces WorldCover's forest weight
    const hc = hdChm(x, z);
    if (hdW <= 0) return out;
    const f = lerp(out[0], smooth(3, 7, hc), hdW),
      rest = 1 - out[0],
      k = rest > 1e-6 ? (1 - f) / rest : 0;
    out[1] = rest > 1e-6 ? out[1] * k : 1 - f;
    out[2] *= k;
    out[3] *= k;
    out[0] = f;
    return out;
  }
  const canopyHAt = HDS.length
    ? (x, z, def) => {
        const h = hdChm(x, z);
        return hdW <= 0 || h < 4 ? def : lerp(def, Math.min(h, 34), hdW);
      }
    : null; // (canopy.js)

  /* ---- The site ---- */
  const RIM = 716,
    PADY = 716,
    LZY = 244,
    MI = 1609.34;
  // The brow (the lip of the escarpment) traced from the scan: z of the lip for each x along the ridge. Straight and square to the ramp
  // close in; to the south-west it swings back into the mountain; north-east it curls back into Henson Gap (the notch at x ~1,300-1,800).
  const BROWT = U.monotone([
    [-4000, 1110],
    [-3600, 1000],
    [-3200, 980],
    [-3000, 900],
    [-2800, 820],
    [-2600, 630],
    [-2400, 490],
    [-2200, 350],
    [-2000, 330],
    [-1800, 230],
    [-1600, 160],
    [-1400, 75],
    [-1200, 55],
    [-1000, 75],
    [-800, 70],
    [-600, 40],
    [-400, 5],
    [-200, -5],
    [0, 0],
    [200, 30],
    [400, 60],
    [600, 80],
    [800, 120],
    [1000, 160],
    [1200, 250],
    [1400, 300],
    [1600, 330],
    [1800, 650],
    [2000, 890]
  ]);
  const rimRaw = x => BROWT(x) + 22,
    RZ0 = 12;
  const rimZ = x => lerp(rimRaw(x), RZ0, smooth(90, 40, Math.abs(x)));
  const GAP = { x0: 1150, x1: 2000 }; // Henson Gap: the notch north-east of the ramp (Henson Gap Rd climbs through it)
  // The stretch of ridge that works (much smaller than Lookout): full from 1.2 km south-west to 0.9 km north-east of launch, then gone.
  let RLk = null; // this build's terrain ridge lift (ridge-lift.js), for turbAt
  const ridgeK = x => smooth(-2300, -1300, x) * smooth(1200, 900, x);
  // ("more sloped and more radial ... wooden slats"): a wooden fan, narrow at the top and wide at the lip, that steepens
  // down its length: 0.30 at the top to 0.48 at the red line (17 -> 26 deg), 7.2 m of fall over the 18 m (was a flat 36%, 6.5 m). The lip
  // stays under 0.5 so the take-off check (flight.js: ground falling away faster than 0.5) still fires only past the red line.
  // (slope: the old flat grade, kept for reference) // (more of a slope, like the real ramp) 18 m at 36% (~20 deg); was 32 m at 22% // 32
  // m, 22% grade: the top stands ~2,370 ft
  const RAMP = { zE: RZ0, zB: RZ0 + 18, wB: 5, wF: 18, slope: 0.36, s0: 0.48, s1: 0.3 };
  const RAMP_C = (RAMP.s0 - RAMP.s1) / (2 * (RAMP.zB - RAMP.zE));
  const rampY = z => {
    const d = Math.min(z, RAMP.zB) - RAMP.zE;
    return PADY + RAMP.s0 * d - RAMP_C * d * d;
  };
  const rampW = (x, z) => {
    const hw = lerp(RAMP.wF, RAMP.wB, clamp((z - RAMP.zE) / (RAMP.zB - RAMP.zE), 0, 1));
    return smooth(hw + 4, hw, Math.abs(x)) * smooth(RAMP.zE - 3, RAMP.zE, z) * smooth(RAMP.zB + 4, RAMP.zB, z);
  };
  // The LZ ("it should not look like Lookout's"): the real 44-acre field, rounded like a baseball field, from USGS 1 m lidar
  // and Sentinel-2 (hensons-lz-data.js). Mostly taller grass; one well-mown strip down the middle (~2.5 glider spans, 25 m, along compass ~31),
  // a narrower mown strip along the tree row on its upper (south-west) side, the left side flying in from launch, and the field falls away
  // from that row 8-15 m to the main strip. lzUV / lzXZ: u along the main strip (toward its north-north-east end), v across it (+v toward launch).
  const LZD = SW.hensonsLZ,
    LZH = Object.assign({}, LZD, { B: new Uint16Array(unb64(LZD.h).buffer) }),
    LZS = { x0: LZD.x0, z0: LZD.z0, step: LZD.step * 2, nx: LZD.snx, nz: LZD.snz, B: unb64(LZD.sd) };
  const lzH = (x, z) => bil(LZH, x, z, 150, 1 / 16); // the lidar ground (NaN outside its box)
  const lzBoxK = (x, z) => (lzH(x, z) === lzH(x, z) ? edgeK(LZH, x, z, 24) : 0); // 1 inside, fading to the scan over the box's last 120 m
  const lzSD = (x, z) => {
    const v = bil(LZS, x, z, -256, 2);
    return v === v ? v : 999;
  }; // metres outside the field edge (negative inside)
  const [MA, MB] = LZD.main,
    LZC = { x: (MA[0] + MB[0]) / 2, z: (MA[1] + MB[1]) / 2 },
    TH = Math.atan2(-(MA[1] - MB[1]), MA[0] - MB[0]);
  const LX = Math.cos(TH),
    LZv = -Math.sin(TH),
    PX = Math.sin(TH),
    PZ = Math.cos(TH),
    STRIP_HL = Math.hypot(MA[0] - MB[0], MA[1] - MB[1]) / 2 + 20,
    STRIP_HW = 12.5;
  const lzUV = (x, z) => {
    const dx = x - LZC.x,
      dz = z - LZC.z;
    return [dx * LX + dz * LZv, dx * PX + dz * PZ];
  };
  const lzXZ = (u, v) => ({ x: LZC.x + u * LX + v * PX, z: LZC.z + u * LZv + v * PZ });
  const lzM = (x, z) => Math.max(0, 1 + lzSD(x, z) / 150); // < 1 in the field; 1.5 is 75 m outside it (as the old oval's scale)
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
    [
      [1900, 1250],
      [2000, 900],
      [1880, 650],
      [1700, 420],
      [1560, 200],
      [1420, 0],
      [1300, -300],
      [1120, -500],
      [960, -700],
      [900, -1000],
      [820, -1400],
      [740, -1750],
      [710, -1930],
      [695, -2020],
      [645, -2160],
      [615, -2335],
      [470, -2485],
      [415, -2650],
      [270, -2710],
      [60, -2860]
    ],
    6
  ); // (2026-12-15: along the LZ's far side, as the lidar shows)
  const LANE = U.makePath(
    [
      [1780, 560],
      [1300, 470],
      [800, 330],
      [400, 190],
      [120, 110],
      [0, 80]
    ],
    6
  );
  const DAVIS = U.makePath(
    [
      [900, -1900],
      [700, -1870],
      [480, -1872],
      [300, -1872],
      [170, -1880],
      [95, -2080],
      [25, -2330],
      [-200, -2400],
      [-700, -2250],
      [-1100, -2100]
    ],
    6
  ); // (2026-12-15: round the LZ's near end and outside its tree row)
  const VALLEY_RD = U.makePath(
    [
      [9000, -9300],
      [5000, -8000],
      [2000, -6600],
      [-500, -5800],
      [-2520, -5307],
      [-5000, -4700],
      [-9000, -3900]
    ],
    20
  );
  const segs = []; // road points for distance queries (40 m cells)
  const RH = new Map();
  for (const [P, w] of [
    [HGR, 6],
    [LANE, 5],
    [DAVIS, 5]
  ])
    for (let q = 0; q <= P.length; q += 6) {
      const p = P.atS(q),
        o = { x: p.x, z: p.z, w },
        k = Math.floor(p.x / 40) + ',' + Math.floor(p.z / 40);
      if (!RH.has(k)) RH.set(k, []);
      RH.get(k).push(o);
      segs.push(o);
    }
  function roadDist(x, z) {
    let d = 1e9;
    const i = Math.floor(x / 40),
      j = Math.floor(z / 40);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const c = RH.get(i + a + ',' + (j + b));
        if (c)
          for (const o of c) {
            const e = Math.hypot(o.x - x, o.z - z);
            if (e < d) d = e;
          }
      }
    return d;
  }

  /* ---- Ground ---- */
  function height(x, z) {
    let h = realH(x, z);
    if (HDS.length) h = hdDem(x, z, h); // (HENSONS MAP DEV: the lidar ground where a set covers it)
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
      const l = U.lin;
      C = {
        forest: l(0x3f6b2c),
        dark: l(0x2f5527),
        rock: l(0x8f8676),
        rock2: l(0x6f6a5e),
        crop1: l(0x86a84a),
        crop2: l(0xb0b660),
        pasture: l(0x6f9a3d),
        lz: l(0x7dba45),
        lzD: l(0x6aa83a),
        tall: l(0x8f9c4c),
        tall2: l(0x75873c),
        built: l(0x8d8a82),
        water: l(0x34575c),
        hay: l(0xa3a35e),
        plow: l(0x8c7350),
        field: l(0x76a046),
        talus: l(0x6f6a58),
        scrub: l(0x5a6a3a),
        pad: l(0x6f9f45)
      };
    }
    const n = vnoise(x * 0.02, z * 0.02) * 0.5 + 0.5,
      r = rimZ(x) - z,
      cv = coverAt(x, z, _cv);
    out.copy(C.forest).lerp(C.dark, smooth(0, 0.6, fbm(x * 0.0025 + 9, z * 0.0025, 3)) * 0.5);
    const farm = smooth(0.35, 0.75, cv[1] + cv[2] * 0.4);
    const fx = x + 60 * vnoise(x * 0.004, z * 0.004 + 3),
      fz = z + 60 * vnoise(x * 0.004 + 9, z * 0.004),
      cell = U.hash(Math.floor(fx / 230), Math.floor(fz / 170));
    out.lerp(
      cell < 0.2 ? C.crop1 : cell < 0.32 ? C.crop2 : cell < 0.75 ? C.field : cell < 0.9 ? C.pasture : cell < 0.96 ? C.hay : C.plow,
      farm * 0.85 * (0.85 + 0.15 * n)
    );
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
  // launch clearing and the air in front of the ramp
  const clearing = (x, z) => Math.hypot(x, z - 40) < 60 || (Math.abs(x) < 26 && z > RAMP.zE - 30 && z < RAMP.zB + 50);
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
    const fx = ((x % 240) + 240) % 240,
      fz = ((z % 180) + 180) % 180,
      edgeD = Math.min(fx, 240 - fx, fz, 180 - fz);
    const hedge = smooth(7, 2, edgeD) * smooth(0.05, 0.35, vnoise(x * 0.02 + 40, z * 0.02 - 7)) * 0.3 * cv[1];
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
    const cv = coverAt(x, z, _cv2);
    return clamp(cv[0] + 0.35 * vnoise(x * 0.03 + 4, z * 0.03 - 1) * cv[0] * (1 - cv[0]) * 4, 0, 1);
  }
  function surface(x, z) {
    return z > RAMP.zE - 1 && z < RAMP.zB + 6 && rampW(x, z) > 0.5 ? rampY(z) - 0.1 : -1e9;
  } // the pilot stands exactly on the deck
  // The top of the drawn deck (boards 0.06 m thick centred 0.03 m over rampY, see build), m, or -1e9 off it: where the drawn feet stand
  // (src/render/glider-model.js poseLegs). The physics stands 0.1 m under rampY (surface above).
  const standTop = (x, z) => (surface(x, z) > -1e8 ? rampY(z) + 0.08 : -1e9); // (+0.08: the boards' top, and a little for their tilt)
  const LINE = [
    [0, -40],
    [60, -600],
    [150, -1100],
    [220, -1600],
    [250, -1950]
  ];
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
    const { THREE, lin, add, addBox, gridH } = api,
      rand = api.rand,
      H = api.sampleH;
    const mat = (hex, o) => new THREE.MeshLambertMaterial(Object.assign({ color: lin(hex) }, o || {}));
    const concrete = mat(0xb9b5ad),
      wood = mat(0x7a6248),
      onTop = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
    // The radial ramp: a concrete deck with the red line at its lip; the front stands out over the drop on posts.
    const quad = (z0, z1, w0, w1, y0, y1, hex, off) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-w0, y0, z0, w0, y0, z0, -w1, y1, z1, w1, y1, z1], 3));
      g.setIndex([0, 2, 1, 1, 2, 3]);
      g.computeVertexNormals();
      add(
        new THREE.Mesh(g, mat(hex, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: off, polygonOffsetUnits: off })),
        false,
        true
      );
    };
    {
      // The deck: boards laid across the fan, 22 cm wide with 3 cm gaps, each tilted to the curve; a dark underlay keeps the ground from
      // showing through the gaps; stringers along both edges; the last board painted red (the red line); timber posts under the front.
      const hwAt = z => lerp(RAMP.wF, RAMP.wB, clamp((z - RAMP.zE) / (RAMP.zB - RAMP.zE), 0, 1)),
        BW = 0.22,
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
        dm.scale.set(2 * hwAt(z), 1, 1);
        dm.updateMatrix();
        slats.setMatrixAt(i, dm.matrix);
        slats.setColorAt(i, i === 0 ? new THREE.Color(lin(0xd01818)) : tones[(i * 7) % 4]);
      }
      add(slats, true, true);
      const zs = [];
      for (let k = 0; k <= 9; k++) zs.push(RAMP.zE + ((RAMP.zB - RAMP.zE) * k) / 9);
      for (let k = 0; k + 1 < zs.length; k++)
        quad(zs[k], zs[k + 1], hwAt(zs[k]), hwAt(zs[k + 1]), rampY(zs[k]) - 0.04, rampY(zs[k + 1]) - 0.04, 0x2e251c, 2); // underlay
      for (const sd of [-1, 1])
        for (let k = 0; k + 1 < zs.length; k++) {
          // edge stringers
          const za = zs[k],
            zb = zs[k + 1],
            xa = sd * hwAt(za),
            xb = sd * hwAt(zb),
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
          const px = fx * (hwAt(pz) - 0.4),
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
    const box = (x, z, w, h, d, label, rot, hex) => {
      const g = gridH(x, z),
        m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(hex || 0xb9b5ad));
      m.position.set(x, g + h / 2 - 0.5, z);
      m.rotation.y = rot || 0;
      add(m, true, true);
      addBox(x, z, w / 2, d / 2, g - 2, g + h, rot || 0, label);
    };
    box(-46, 70, 12, 4, 8, 'launch shelter', 0.1, 0x8a6d50); // the TTT launch shelter and benches
    {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(14, 0.6, 10), mat(0x4a4a4e));
      roof.position.set(-46, gridH(-46, 70) + 3.9, 70);
      roof.rotation.y = 0.1;
      add(roof, true);
    }
    box(38, 64, 5, 1, 2, 'bench', 0, 0x7a6248);
    box(-28, 40, 5, 1, 2, 'bench', 0, 0x7a6248);
    // Sandstone cap rock along the working face: a broken band of rock just under the lip.
    {
      const P = [],
        Cc = [],
        I = [],
        cA = lin(0x857a63),
        cB = lin(0x625c50),
        c3 = new THREE.Color(); // weathered grey-brown sandstone (not the pale Sand Mtn band: it read as snow here)
      let prev = -1;
      for (let x = -2400; x <= 1400; x += 6) {
        if (Math.abs(x) < 24) {
          prev = -1;
          continue;
        }
        const rz = rimZ(x),
          sl = (rimZ(x + 3) - rimZ(x - 3)) / 6,
          l = Math.hypot(1, sl),
          nx = sl / l,
          nz = -1 / l; // (nx, nz): out over the drop
        const yTop = Math.max(H(x - nx * 6, rz - nz * 6), H(x, rz)) + 0.5,
          yLow = H(x + nx * 35, rz + nz * 35);
        if (yTop - yLow < 14 || vnoise(x * 0.006 + 2, 3.3) < -0.35) {
          prev = -1;
          continue;
        }
        const ht = Math.min(16, (yTop - yLow) * 0.45),
          b0 = P.length / 3,
          t = vnoise(x * 0.01, 1) * 0.5 + 0.5;
        for (let j = 0; j <= 3; j++) {
          const f = j / 3,
            o = 1 + f * 3 + 1.5 * vnoise(x * 0.05 + j, 2);
          P.push(x + nx * o, yTop - f * ht, rz + nz * o);
          c3.copy(j % 2 ? cB : cA).multiplyScalar(0.85 + 0.25 * t - 0.12 * f);
          Cc.push(c3.r, c3.g, c3.b);
        }
        if (prev >= 0) for (let j = 0; j < 3; j++) I.push(prev + j, b0 + j, prev + j + 1, prev + j + 1, b0 + j, b0 + j + 1);
        prev = b0;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
      g.setIndex(I);
      g.computeVertexNormals();
      add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), false, true);
    }
    // Roads
    const ribbon = (P, w, hex, step, lift) => {
      const pos = [],
        idx = [];
      let i = 0;
      for (let s = 0; s <= P.length; s += step) {
        const p = P.atS(s),
          nx = -p.tz,
          nz = p.tx,
          ax = p.x - (nx * w) / 2,
          az = p.z - (nz * w) / 2,
          bx = p.x + (nx * w) / 2,
          bz = p.z + (nz * w) / 2;
        pos.push(ax, gridH(ax, az) + lift, az, bx, gridH(bx, bz) + lift, bz);
        if (i) {
          const a = (i - 1) * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
        i++;
      }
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
    ribbon(HGR, 6, 0x55565a, 6, 0.35);
    ribbon(LANE, 4.5, 0x6a665e, 6, 0.35);
    ribbon(DAVIS, 5, 0x5a5a5c, 6, 0.35);
    {
      // the valley road through Dunlap, on the coarse ground
      const pos = [],
        idx = [];
      let i = 0;
      const w = 9;
      for (let s = 0; s <= VALLEY_RD.length; s += 40) {
        const p = VALLEY_RD.atS(s),
          nx = -p.tz,
          nz = p.tx,
          y = Math.max(H(p.x - nx * 5, p.z - nz * 5), H(p.x + nx * 5, p.z + nz * 5), H(p.x, p.z)) + 1.5;
        pos.push(p.x - (nx * w) / 2, y, p.z - (nz * w) / 2, p.x + (nx * w) / 2, y, p.z + (nz * w) / 2);
        if (i) {
          const a = (i - 1) * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
        i++;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      add(
        new THREE.Mesh(g, mat(0x5b5c5f, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })),
        false,
        true
      );
    }
    // Houses: along the roads near the LZ and on the plateau, and wherever the land cover is built up (Dunlap, the valley farms).
    const all = [],
      mk = (x, z, rot, woody, big) => {
        const y = gridH(x, z);
        if (all.some(h => Math.hypot(h.x - x, h.z - z) < 24) || lzM(x, z) < 1.25 || clearing(x, z)) return false;
        all.push({ x, y, z, w: (big ? 10 : 8) + rand() * 5, d: (big ? 11 : 9) + rand() * 6, h: 5 + rand() * 3, rot, wood: woody });
        return true;
      };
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
      // real buildings (HENSONS MAP DEV): inside a set's box the seeded houses give way to Overture footprints (ODbL, OpenStreetMap)
      const inBox = (x, z) => HDS.some(S => boxK(S.D.a0, S.a1, S.D.c0, S.c1, x, z, S.f) > 0.5);
      for (let i = all.length - 1; i >= 0; i--) if (inBox(all[i].x, all[i].z)) all.splice(i, 1);
      const seen = new Set(); // (the same building in two sets: one per 6 m cell)
      for (const S of HDS.slice().reverse())
        for (const [x, z, w, d, rot, hh] of S.D.bld) {
          // finest set first
          if (boxK(S.D.a0, S.a1, S.D.c0, S.c1, x, z, S.f) <= 0.5 || lzM(x, z) < 1.25 || clearing(x, z)) continue;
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
      // Mown stripes across the LZ (as at Lookout): bands of a known size to judge height on the flare
      const cvs = document.createElement('canvas');
      cvs.width = 256;
      cvs.height = 32;
      const g = cvs.getContext('2d');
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
      const tex = new THREE.CanvasTexture(cvs);
      tex.wrapS = THREE.RepeatWrapping;
      tex.anisotropy = 4;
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
        const m = new THREE.Mesh(
          gg,
          new THREE.MeshLambertMaterial({
            map: t,
            transparent: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1
          })
        );
        m.renderOrder = 1;
        add(m, false, true);
      };
      strip(2 * STRIP_HL, 2 * STRIP_HW, (a, b) => lzXZ(a, b)); // the main strip
      strip(SM.s1 - SM.s0, 2 * SM.hw, (a, b) => {
        const s = (SM.s0 + SM.s1) / 2 + a,
          n = SM.n + b;
        return { x: EA[0] + ETX * s + ENX * n, z: EA[1] + ETZ * s + ENZ * n };
      }); // the small one by the tree row
    }
    [
      [7.62, 0xf4f4f4],
      [5.28, 0xd9382b],
      [2.93, 0xf4f4f4],
      [1.17, 0xd9382b]
    ].forEach(([rad, hex], i) => {
      const d = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.1, 48), mat(hex, onTop));
      d.position.set(TGT.x, gridH(TGT.x, TGT.z) + 0.06 + i * 0.03, TGT.z);
      add(d, false, true);
    });
    // The windsock (same sock as Lookout's: reads SW.wind.ground at the LZ)
    const ws = lzXZ(-60, STRIP_HW + 25),
      wg = gridH(ws.x, ws.z),
      SOCK_K = 1.5;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 11.5, 6), concrete);
    pole.position.set(ws.x, wg + 5.75, ws.z);
    add(pole, true);
    const sockTex = api.canvasTex(16, 128, (c, w, h) => {
      for (let b = 0; b < 5; b++) {
        c.fillStyle = b % 2 ? '#f6f6f2' : '#ff5a14';
        c.fillRect(0, h - ((b + 1) * h) / 5, w, h / 5);
      }
    });
    const sockGeo = new THREE.CylinderGeometry(0.32, 0.62, 4.6, 14, 5, true);
    sockGeo.rotateX(Math.PI / 2);
    sockGeo.translate(0, 0, 2.3);
    const sock = new THREE.Mesh(sockGeo, new THREE.MeshLambertMaterial({ map: sockTex, side: THREE.DoubleSide })),
      hoop = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 6, 18), concrete);
    const sockPivot = new THREE.Group();
    sockPivot.rotation.order = 'YXZ';
    sockPivot.position.set(ws.x, wg + 11.1, ws.z);
    sockPivot.scale.setScalar(SOCK_K);
    sockPivot.add(sock, hoop);
    add(sockPivot, true);
    const wsk = {};
    let sockT = 0,
      sockYaw = null,
      sockFill = 0;
    api.onUpdate(dt => {
      const W = SW.wind && SW.wind.ground ? SW.wind.ground(ws.x, wg + 11.1, ws.z, wsk) : { x: 0, z: 0, speed: 0 },
        kt = W.speed * 1.944;
      sockT += dt;
      const k = Math.pow(clamp(kt / 15, 0, 1), 0.6),
        ease = 1 - Math.exp(-dt * 2.5);
      if (W.speed > 0.2) {
        const y = Math.atan2(W.x, W.z);
        if (sockYaw === null) sockYaw = y;
        sockYaw += Math.atan2(Math.sin(y - sockYaw), Math.cos(y - sockYaw)) * ease;
      }
      sockFill += (k - sockFill) * ease;
      sockPivot.rotation.y = (sockYaw || 0) + 0.09 * sockFill * Math.sin(sockT * (2 + 3 * sockFill));
      sockPivot.rotation.x = (1 - sockFill) * 1.42 + 0.05 * sockFill * Math.sin(sockT * 3.7 + 1);
      sock.scale.set(lerp(0.6, 1, sockFill), lerp(0.6, 1, sockFill), lerp(0.85, 1, sockFill));
    });
    // (the bare streamer pole that stood here is gone: the launch streamers and windsock are src/render/streamer.js)

    buildLift(api, all);
  }

  /* ---- Lift: Lookout's system, re-cut for Henson's (docs/HENSONS.md) ---- */
  function buildLift(api, houses) {
    const { THREE, add, gridH } = api,
      T2 = Math.PI * 2;
    // thermRand(): the thermal layout's random numbers, 0..1. rollThermals() re-seeds it for every flight. Every draw has to stay in the
    // same order: add new draws only at the end of rollThermals(), or every thermal after the change moves.
    let thermRand = U.makeRand(2026);
    const wl = () => (SW.wind ? SW.wind.level : 2);
    const SUNV = (() => {
      const v = SW.worlds.hensons.sun;
      const l = Math.hypot(v[0], v[1], v[2]);
      return [v[0] / l, v[1] / l, v[2] / l];
    })();
    const hcv = [0, 0, 0, 0];
    function sunHeat(x, z) {
      // how hard the sun bakes the ground (as Lookout: slope to the sun x surface)
      const e = 12,
        gx = (gridH(x + e, z) - gridH(x - e, z)) / (2 * e),
        gz = (gridH(x, z + e) - gridH(x, z - e)) / (2 * e);
      const ins = clamp((-gx * SUNV[0] + SUNV[1] - gz * SUNV[2]) / Math.sqrt(1 + gx * gx + gz * gz) / SUNV[1], 0.3, 1.6);
      coverAt(x, z, hcv);
      const tot = hcv[0] + hcv[1] + hcv[2] + hcv[3] || 1;
      return (ins * (0.85 * hcv[0] + 1.1 * hcv[1] + 1.2 * hcv[2] + 0.2 * hcv[3])) / tot;
    }
    const heatK = (x, z) => clamp(1 + 0.5 * (sunHeat(x, z) / 0.9 - 1), 0.7, 1.25);
    const pocket = (d2, R, sink) => {
      const u2 = d2 / (R * R);
      if (u2 >= 4.84) return 0;
      if (u2 <= 1) return smooth(1, 0.45, Math.sqrt(u2));
      const u = Math.sqrt(u2),
        w = Math.sin((Math.PI * (u - 1)) / 1.2);
      return -sink * w * w;
    };
    const life = (th, t, wsp) => {
      const a = ((t + th.ph) % th.T) / th.T,
        s = Math.sin(Math.PI * a),
        fl = th.floor * smooth(1.5, 0.3, wsp || 0);
      return fl + (1 - fl) * s * s;
    };
    /* One thermal pocket (the same maker as Lookout's, src/world/worlds/lookout.js). The fields, and what changing them does:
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
    const shadowers = [];
    const cloudGroup = (n, s0, s1, sx, sy, sz) => {
      // a cumulus: soft sprites, extra bright, no fog; its shadow goes to the ground shaders
      const c = {
        grp: new THREE.Group(),
        mat: new THREE.SpriteMaterial({ map: api.cloudTex, transparent: true, opacity: 0, depthWrite: false, fog: false }),
        cs: { x: 0, z: 0, r: 1, op: 0 }
      };
      c.mat.color.setScalar(1.3);
      for (let j = 0; j < n; j++) {
        const sp = new THREE.Sprite(c.mat),
          sz2 = s0 + thermRand() * s1;
        sp.scale.set(sz2, sz2 * 0.58, 1);
        sp.position.set((thermRand() - 0.5) * sx, (thermRand() - 0.1) * sy, (thermRand() - 0.5) * sz);
        c.grp.add(sp);
      }
      add(c.grp);
      shadowers.push(c.cs);
      return c;
    };
    const castShadow = (c, cx, cy, cz, size, op) => {
      if (op <= 0.005 || !SW.FEAT.cloudShadows) {
        c.cs.op = 0;
        return;
      }
      const up = (cy - gridH(cx, cz)) / SUNV[1];
      c.cs.x = cx - SUNV[0] * up;
      c.cs.z = cz - SUNV[2] * up;
      c.cs.r = size * 0.5;
      c.cs.op = op;
    };
    const showCloud = (c, x, y, z, k, size) => {
      c.grp.visible = k > 0.01;
      if (!c.grp.visible) {
        c.cs.op = 0;
        return;
      }
      c.grp.position.set(x, y, z);
      c.grp.scale.setScalar(0.45 + 0.55 * k);
      c.mat.opacity = 0.95 * k;
      castShadow(c, x, y, z, size * (0.45 + 0.55 * k), k);
    };
    const lean = (f, y, Vm, k) => {
      const q = k * Math.max(0, y - f.g0);
      return [f.x + Vm.x * q, f.z + Vm.z * q];
    }; // the column leans downwind with height
    const colLift = (f, P, Vm, top, coreK, sinkK, lk) => {
      // a cycling column (house, ridge, route): core, sink ring, grows from the ground up and dies from the ground up
      const [cx, cz] = lean(f, P.y, Vm, lk),
        dx = P.x - cx,
        dz = P.z - cz,
        d2 = dx * dx + dz * dz;
      if (d2 > 2.56 * f.R * f.R) return 0;
      const yt = f.g0 + (top + 40 - f.g0) * f.top,
        yb = f.g0 + (top + 40 - f.g0) * f.bot - 30,
        u = Math.sqrt(d2) / f.R;
      const core = u <= 1 ? smooth(1, coreK, u) : -sinkK * Math.pow(Math.sin((Math.PI * (u - 1)) / 0.6), 2);
      return core * smooth(yb - 40, yb + 40, P.y) * smooth(yt + 40, yt - 60, P.y);
    };
    const cyc = (f, t, on) => {
      const a = ((t + f.ph) % f.T) / f.T;
      f.a = a;
      f.on = a < on && f.S > 0;
      f.life = smooth(0, 0.1, a) * smooth(on, on - 0.1, a);
      f.top = smooth(0, 0.15, a);
      f.bot = smooth(on - 0.1, on, a);
      return f;
    };
    const CB = SW.CLOUD.base,
      CLOUD_Y = CB + SW.CLOUD.up,
      HOUSE_TOP = CB + 120,
      RT_TOP = CB + 150,
      RO_TOP = CB + 120; // cumulus base 6,000 ft (was 1,680 m) and every column reaches it: the engine fades the lift out under it

    // 1) Air right off launch: 39 broad weak spots and 18 punchy false pockets (Lookout: 26 and 12).
    const weak = [],
      pockets = [],
      therm = [],
      big = [];
    const clumps = (() => {
      const cells = new Map();
      houses.forEach(h => {
        if (Math.hypot(h.x, h.z + 1500) > 4500) return;
        const k = Math.floor(h.x / 160) + ',' + Math.floor(h.z / 160),
          c = cells.get(k) || { x: 0, z: 0, n: 0 };
        c.x += h.x;
        c.z += h.z;
        c.n++;
        cells.set(k, c);
      });
      return [...cells.values()]
        .filter(c => c.n >= 3)
        .sort((a, b) => b.n - a.n)
        .slice(0, 24);
    })();
    // 2) House thermals (much more consistent than Lookout's, over the foothills off launch): one slot per foothill, always working.
    //    Each slot runs two staggered columns that each live 75% of the cycle, so there is always one up; the source stays on the knob
    //    (the sunniest of three spots within ~80 m of its top). Wide smooth cores 2.5-3.3 m/s from ~50 ft AGL to near cloud base, each with a cumulus.
    const HOUSE_K = [0.95, 1.05, 1, 0.85, 0.7];
    const house = KNOBS.map(([x, z, h, k], i) => ({ i, kx: x, kz: z, h, k: k || 1, T: 520, ph: 0, inst: [{}, {}] }));
    function houseState(sl, j, t) {
      const o = sl.inst[j],
        tt = t + sl.ph + j * sl.T * 0.5,
        k = Math.floor(tt / sl.T),
        a = (tt - k * sl.T) / sl.T,
        h = q => hash(sl.i * 17.3 + j * 3.1 + q, k);
      o.a = a;
      o.on = a < 0.75;
      o.life = smooth(0, 0.08, a) * smooth(0.75, 0.66, a);
      o.top = smooth(0, 0.12, a);
      o.bot = smooth(0.66, 0.75, a);
      if (o.kc !== k || o.salt !== SALT) {
        o.kc = k;
        o.salt = SALT;
        let bv = -1;
        for (let q = 0; q < 3; q++) {
          const an = h(1 + q) * T2,
            d = 80 * Math.sqrt(h(4 + q)),
            x = sl.kx + Math.cos(an) * d,
            z = sl.kz + Math.sin(an) * d,
            v = sunHeat(x, z) + 0.2 * h(7 + q);
          if (v > bv) {
            bv = v;
            o.x = x;
            o.z = z;
          }
        }
        o.g0 = gridH(o.x, o.z);
        o.S = (2.5 + 0.8 * clamp(sl.h / 80, 0, 1) * (0.6 + 0.4 * h(9))) * heatK(o.x, o.z) * sl.k;
        o.R = (120 + 40 * h(10)) * (sl.k > 1 ? 1.2 : 1); // (sl.k: the bigger knob before the LZ)
      }
      return o;
    }
    // 3) Big approach thermals: 14 (Lookout 9): 5 on the slope below launch, 3 in the flat land by the LZ, 3 just off the brow on the working
    //    ridge, 2 close in, 1 over launch (base 100 m over the brow, reached by riding the ridge lift).
    const bigCore = (d2, R) => {
      const u = Math.sqrt(d2) / R;
      return u <= 1 ? smooth(1, 0.7, u) : -Math.pow(Math.sin(Math.PI * Math.min(1, (u - 1) / 0.6)), 2);
    };
    const bigCap = y => (y >= CB ? 0 : lerp(1.6, 2.4, clamp((y - LZY) / (RIM - LZY), 0, 1)) * smooth(CB, CB - 230, y));
    // 4) Cloud thermals: 9 (Lookout 6), the strongest lift, under cumulus; a third disconnected down low.
    const CL_DRIFT = 0.5,
      anaDrift = () => 1.2 * [0.08, 0.6, 1, 1, 1][wl()];
    const hash = (a, b) => {
      const v = Math.sin((a + SALT) * 127.1 + b * 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    const clouds = Array.from({ length: 9 }, (_, i) => ({ i, T: 540 + thermRand() * 240, ph: thermRand() * 780, st: {} }));
    function cloudState(c, t) {
      const tt = t + c.ph,
        k = Math.floor(tt / c.T),
        age = tt - k * c.T,
        h = j => hash(c.i * 7.3 + j, k),
        o = c.st;
      o.x = lerp(-3200, 3600, h(1));
      o.z = h(7) < 0.8 ? lerp(-1400, -4800, h(2)) : lerp(rimZ(o.x) - 250, rimZ(o.x) - 1200, h(2));
      o.age = age;
      o.a = age / c.T;
      o.top = smooth(0, 0.35, o.a);
      o.bot = smooth(0.65, 1, o.a);
      o.f = smooth(0.3, 0.42, o.a) * smooth(1, 0.9, o.a);
      o.S0 = 0.75 + 0.25 * Math.sin(Math.PI * o.a);
      if (o.kc !== k || o.salt !== SALT) {
        o.kc = k;
        o.salt = SALT;
        o.hk = heatK(o.x, o.z);
      }
      o.S = (3.3 + 0.9 * h(3)) * o.hk;
      o.R = 170 + 60 * h(4);
      o.dis = h(5) < 0.35;
      o.yU = o.dis ? 250 + 200 * h(6) : 60;
      o.k = k;
      return o;
    }
    // 5) Ridge thermals: slots by wind None/Weak/Medium/High = 3/5/6/3 (Lookout 2/3/4/2), only along the short working ridge.
    const RT_N = [3, 5, 6, 3, 3],
      RT_K = [0.85, 1, 1.15, 0.75, 0.6];
    const rtSlots = Array.from({ length: 6 }, (_, i) => ({ i, T: 600 + thermRand() * 240, ph: thermRand() * 900, inst: [{}, {}] }));
    function rtState(sl, j, t) {
      const o = sl.inst[j],
        tt = t + sl.ph + j * sl.T * 0.5,
        k = Math.floor(tt / sl.T),
        a = (tt - k * sl.T) / sl.T,
        h = q => hash(sl.i * 13.1 + j * 5.7 + q, k);
      o.a = a;
      o.on = a < 0.7;
      o.life = smooth(0, 0.1, a) * smooth(0.7, 0.6, a);
      o.top = smooth(0, 0.14, a);
      o.bot = smooth(0.6, 0.7, a);
      if (o.kc !== k || o.salt !== SALT) {
        o.kc = k;
        o.salt = SALT;
        let bv = -1;
        for (let q = 0; q < 3; q++) {
          const x = lerp(-1800, 1000, h(1 + 10 * q)),
            r = 50 + 170 * h(2 + 10 * q),
            z = rimZ(x) - r,
            v = sunHeat(x, z) + 0.25 * h(8 + 10 * q);
          if (v > bv) {
            bv = v;
            o.x = x;
            o.z = z;
          }
        }
        o.g0 = gridH(o.x, o.z);
        o.hk = heatK(o.x, o.z);
      }
      o.S = (2.7 + 0.8 * h(3)) * o.hk;
      o.R = 85 + 45 * h(4);
      return o;
    }
    // 6) Valley and plateau thermals (for flying away from the site and the cross-country tasks): 190, re-picked every flight,
    //    leaning toward the hottest ground: the Sequatchie Valley's fields and Dunlap, the bench along the foot of the escarpment, the plateau
    //    behind launch, the far side of the valley. Each cycles (on ~65%), leans downwind and wears a cumulus.
    const RO_K = [1, 1, 1.05, 0.8, 0.65],
      roTherms = Array.from({ length: 190 }, (_, i) => ({ i, x: 1e9, z: 1e9, g0: 0, S: 0, R: 100, T: 600, ph: 0 }));
    /* Helpers for picking route thermal sources (they draw from thermRand, so the order of calls matters).
       pick(n, gen, tries): up to n spots from gen() (tries attempts, 80 by default), each at least 450 m from the others; gen may return null.
       best(gen, m): of m tries of gen() (6 by default), the spot with the most sun heating, plus a little chance. */
    const pick = (n, gen, tries) => {
      const out = [];
      for (let k = 0; k < (tries || 80) && out.length < n; k++) {
        const p = gen();
        if (p && out.every(q => Math.hypot(q.x - p.x, q.z - p.z) > 450)) out.push(p);
      }
      return out;
    };
    const best = (gen, m) => {
      let b = null,
        bv = -1;
      for (let k = 0; k < (m || 6); k++) {
        const p = gen(),
          v = sunHeat(p.x, p.z) + 0.2 * thermRand();
        if (v > bv) {
          bv = v;
          b = p;
        }
      }
      return b;
    };
    // Route thermal sources, part 1: the valley and plateau around the site.
    function routeSourcesHome() {
      return [
        ...pick(
          30,
          () =>
            best(() => {
              const x = lerp(-8500, 8500, thermRand()),
                z = lerp(-8500, -2300, thermRand());
              return gridH(x, z) < 330 ? { x, z, S: 2.7 + 0.8 * thermRand() } : { x: 1e9, z: 1e9, S: 0 };
            }),
          240
        ), // the valley floor
        ...pick(
          14,
          () => {
            const x = lerp(-6000, 6000, thermRand()),
              r = 250 + 900 * thermRand(),
              z = rimZ(Math.max(-4000, Math.min(1600, x))) - r - (x > 1600 ? 1300 : 0);
            return gridH(x, z) < 520 ? { x, z, S: 2.7 + 0.8 * thermRand() } : null;
          },
          160
        ), // the foot of the escarpment
        ...pick(
          18,
          () =>
            best(() => {
              const x = lerp(-6000, 7000, thermRand()),
                z = lerp(600, 4200, thermRand());
              return gridH(x, z) > 560 ? { x, z, S: 2.9 + 0.8 * thermRand() } : { x: 1e9, z: 1e9, S: 0 };
            }),
          160
        ), // the plateau behind launch
        ...pick(
          12,
          () =>
            best(() => {
              const x = lerp(-9000, 9000, thermRand()),
                z = lerp(-9000, -6500, thermRand());
              return { x, z, S: 2.8 + 0.8 * thermRand() };
            }),
          120
        ), // the far side of the valley
        ...pick(8, () =>
          best(() => {
            const x = lerp(1600, 4500, thermRand()),
              z = lerp(-1800, 600, thermRand());
            return { x, z, S: 2.8 + 0.7 * thermRand() };
          })
        ), // the spur north-east of the gap
        ...pick(8, () =>
          best(() => {
            const x = lerp(-4000, 2600, thermRand()),
              z = lerp(-3000, -2100, thermRand());
            return { x, z, S: 2.6 + 0.8 * thermRand() };
          })
        ) // the fields around the LZ
      ];
    }
    // Route thermal sources, part 2: the cross-country tasks (the course audit found gaps).
    function routeSourcesTasks() {
      return [
        // For the cross-country tasks (the course audit's gaps), appended so the layouts above stay as they were:
        ...pick(
          10,
          () =>
            best(() => {
              const x = lerp(-4500, 3500, thermRand()),
                z = lerp(1300, 3200, thermRand());
              return { x, z, S: 2.9 + 0.7 * thermRand() };
            }),
          100
        ), // the plateau right behind launch
        ...pick(
          10,
          () =>
            best(() => {
              const x = lerp(3800, 8800, thermRand()),
                z = lerp(-2300, -7200, thermRand());
              return { x, z, S: 2.8 + 0.7 * thermRand() };
            }),
          100
        ), // the valley north-east
        ...pick(
          8,
          () =>
            best(() => {
              const x = lerp(-3800, 300, thermRand()),
                z = lerp(-4800, -8200, thermRand());
              return { x, z, S: 2.8 + 0.7 * thermRand() };
            }),
          100
        ), // Dunlap to the west side
        ...pick(
          6,
          () =>
            best(() => {
              const x = lerp(-1200, 3800, thermRand()),
                z = lerp(-4600, -7000, thermRand());
              return { x, z, S: 2.7 + 0.7 * thermRand() };
            }),
          80
        ), // the middle of the valley
        ...pick(
          4,
          () =>
            best(() => {
              const x = lerp(3200, 5800, thermRand()),
                z = lerp(-900, -2400, thermRand());
              return { x, z, S: 2.8 + 0.7 * thermRand() };
            }),
          60
        ), // the north spur and its bench
        ...pick(
          6,
          () =>
            best(() => {
              const k = thermRand(),
                x = lerp(4000, 7200, k) + 900 * (thermRand() - 0.5),
                z = lerp(-2400, -5400, k) + 900 * (thermRand() - 0.5);
              return { x, z, S: 2.8 + 0.7 * thermRand() };
            }),
          60
        ), // the spur-to-valley line
        ...pick(
          6,
          () =>
            best(() => {
              const x = lerp(-4200, -1800, thermRand()),
                z = lerp(-7600, -500, thermRand());
              return { x, z, S: 2.8 + 0.7 * thermRand() };
            }),
          60
        ), // the west side of the valley, south toward the brow
        ...pick(
          4,
          () =>
            best(() => {
              const x = lerp(-3200, -1300, thermRand()),
                z = lerp(-7900, -5800, thermRand());
              return { x, z, S: 2.8 + 0.7 * thermRand() };
            }),
          60
        ), // around the west turnpoint
        ...pick(
          4,
          () =>
            best(() => {
              const x = lerp(4300, 6200, thermRand()),
                z = lerp(-2000, -3900, thermRand());
              return { x, z, S: 2.8 + 0.7 * thermRand() };
            }),
          60
        ) // off the end of the north spur
      ];
    }
    // Route thermal sources, part 3: the cross-country day across the valley: the far rim, its plateau and the valley floor.
    function routeSourcesAcrossValley() {
      return [
        // The XC day across the valley (2026-12-15): the far rim and its plateau to the north-east, the valley floor out to it
        ...pick(
          18,
          () =>
            best(() => {
              const x = lerp(-1500, 10500, thermRand()),
                z = -8800 - 0.33 * x + (thermRand() - 0.6) * 2600;
              return { x, z, S: 2.9 + 0.7 * thermRand() };
            }),
          140
        ),
        ...pick(
          10,
          () =>
            best(() => {
              const x = lerp(-5500, 10000, thermRand()),
                z = lerp(-9800, -6500, thermRand());
              return { x, z, S: 2.8 + 0.7 * thermRand() };
            }),
          120
        ),
        ...pick(
          6,
          () =>
            best(() => {
              const x = lerp(-5500, -1500, thermRand()),
                z = lerp(-8000, -6000, thermRand());
              return { x, z, S: 2.8 + 0.7 * thermRand() };
            }),
          80
        ),
        ...pick(
          8,
          () =>
            best(() => {
              const k = thermRand(),
                x = lerp(8800, 6200, k) + 1400 * (thermRand() - 0.5),
                z = lerp(-11500, -3000, k) + 900 * (thermRand() - 0.5);
              return { x, z, S: 2.8 + 0.7 * thermRand() };
            }),
          100
        ) // back across from the north range
      ];
    }
    function rollRoute() {
      // every source, in draw order (keep the order or the thermals move); sources with no strength are dropped
      const pts = [...routeSourcesHome(), ...routeSourcesTasks(), ...routeSourcesAcrossValley()].filter(p => p.S > 0);
      roTherms.forEach((f, i) => {
        const p = pts[i];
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
    }
    // 7) Cloud streets (as Lookout): most days none, some one or two, ~1 in 12 a street day (Medium/High).
    const ST = { day: 'none', list: [], dx: 0, dz: 1 },
      STREET_W = 350,
      ST_LEN = 9000,
      stw = { x: 0, z: 0, speed: 0 },
      stGroups = [];
    const stDir = () => {
      const V = SW.wind && SW.wind.mean ? SW.wind.mean(CB - 200, stw) : null;
      if (!V || V.speed < 1.5) return null;
      ST.dx = V.x / V.speed;
      ST.dz = V.z / V.speed;
      return V;
    };
    function rollStreets(seed) {
      const rr = U.makeRand((seed ^ 0x51ee7) >>> 0),
        w = wl(),
        d = rr();
      ST.day = w === 0 ? 'none' : d < 0.08 && w >= 2 ? 'streets' : d < 0.4 ? 'some' : 'none';
      ST.list = [];
      const V = stDir();
      if (!V) ST.day = 'none';
      if (ST.day !== 'none') {
        const px = -ST.dz,
          pz = ST.dx,
          span = 3000 * (0.87 + 0.26 * rr()),
          n = ST.day === 'streets' ? 8 : 1 + (rr() < 0.4 ? 1 : 0);
        const c0 = -2000 * pz,
          first = ST.day === 'streets' ? c0 - span * 3.5 + span * rr() : c0 + (rr() - 0.5) * 10000;
        for (let i = 0; i < n; i++)
          ST.list.push({ c: first + i * span, S: 1.8 + 1.0 * rr(), sink: 0.9 + 0.5 * rr(), ph: rr() * 100, half: span / 2 });
        if (ST.day === 'streets')
          roTherms.forEach(f => {
            if (rr() < 0.6) f.S = 0;
          });
      }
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
          m = new THREE.SpriteMaterial({ map: api.cloudTex, transparent: true, opacity: 0.92, depthWrite: false, fog: false });
        m.color.setScalar(1.25);
        const g = { st, grp, mat: m, cs: [] };
        for (let a = -ST_LEN; a <= ST_LEN; a += 420) {
          const k = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(a / 700 + st.ph));
          if (k < 0.62 && rr() < 0.5) continue;
          for (let q = 0; q < 3; q++) {
            const sp = new THREE.Sprite(m),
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
      let bst = null,
        bd = 1e9;
      for (const st of ST.list) {
        const d = Math.abs(c - st.c);
        if (d < bd) {
          bd = d;
          bst = st;
        }
      }
      if (Math.abs(a) > ST_LEN + 1500) return 0;
      const endK = smooth(ST_LEN + 1500, ST_LEN, Math.abs(a)),
        top = smooth(CB + 40, CB - 120, P.y);
      if (bd < STREET_W) {
        const puff = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin((a - V.speed * 0.6 * t) / 700 + bst.ph));
        return bst.S * puff * (1 - (bd / STREET_W) ** 2) * smooth(80, 450, agl) * top * endK;
      }
      const lone = ST.list.length === 1,
        half = lone ? 1300 : bst.half;
      if (bd > half) return 0;
      const f = clamp((bd - STREET_W) / (half - STREET_W), 0, 1);
      return -bst.sink * (lone ? Math.sin(Math.PI * f) : Math.sin((Math.PI / 2) * f)) * smooth(60, 250, agl) * top * endK;
    }

    let SALT = 0;
    // A random spot along the working ridge, m (x from -1500 to 900).
    const ridgeX = () => lerp(-1500, 900, thermRand());
    /* rollThermals(seed): a new layout of every thermal for one flight. The parts run in this order and each draws from thermRand(),
       so keep the order: add new draws only at the end. */
    function rollThermals(seed) {
      thermRand = U.makeRand(seed);
      weak.length = pockets.length = therm.length = big.length = 0;
      rollLaunchAir();
      rollValleyThermals();
      rollBigThermals();
      rollRidgeFalseThermals();
      rollCycles();
      rollRoute();
      rollStreets(seed);
    }

    /* 1. Right off launch: 39 broad weak spots and 18 punchy false pockets, each ringed by sink. */
    function rollLaunchAir() {
      for (let n = 0; n < 39; n++) {
        const x = lerp(-900, 1000, thermRand()),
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
      for (let n = 0; n < 18; n++) {
        const x = lerp(-700, 900, thermRand()),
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
    /* 2. Pockets over the house clumps, and small hot pockets around each foothill house thermal (KNOBS). */
    function rollValleyThermals() {
      clumps.forEach(c => {
        for (let k = 0; k < 2; k++)
          therm.push(
            thermal({
              x: c.x / c.n + (thermRand() - 0.5) * 120,
              z: c.z / c.n + (thermRand() - 0.5) * 120,
              radius: 24 + thermRand() * 7,
              strength: 0.6 + 0.4 * thermRand(),
              kind: 'gen',
              sinkRing: 0.3,
              cycleS: 80 + thermRand() * 60,
              floor: 0.25
            })
          );
      });
      KNOBS.forEach(([x, z]) => {
        for (let k = 0; k < 3; k++)
          therm.push(
            thermal({
              x: x + (thermRand() - 0.5) * 220,
              z: z + (thermRand() - 0.5) * 220,
              radius: 26 + thermRand() * 7,
              strength: 0.75 + 0.25 * thermRand(),
              kind: 'hot',
              sinkRing: 0.32,
              cycleS: 85 + thermRand() * 60,
              floor: 0.3
            })
          );
      }); // small hot pockets around the house thermals
    }
    /* 3. The big approach thermals: 5 on the slope below launch, 3 by the LZ, 3 just off the brow, 2 close in, and one over launch. */
    function rollBigThermals() {
      const bigOK = (x, z, d) => big.every(q => Math.hypot(q.x - x, q.z - z) > d);
      const addBig = (n, gen, d) => {
        for (let k = 0, tries = 0; k < n && tries < 200; tries++) {
          const p = gen();
          if (!bigOK(p.x, p.z, d)) continue;
          big.push(
            thermal({
              x: p.x,
              z: p.z,
              radius: 120 + thermRand() * 40,
              strength: 0.9 + 0.1 * thermRand(),
              kind: 'big',
              sinkRing: 0.25,
              cycleS: 180 + thermRand() * 60,
              floor: 0.65
            })
          );
          k++;
        }
      };
      addBig(
        5,
        () => {
          const x = lerp(-1300, 1100, thermRand()),
            f = 0.3 + 0.4 * thermRand();
          return { x, z: lerp(rimZ(x), LZC.z, f) };
        },
        300
      ); // the slope below launch
      addBig(3, () => lzXZ((thermRand() - 0.5) * 1400, -(200 + 300 * thermRand())), 350); // the flat land by the LZ
      addBig(
        3,
        () => {
          const x = ridgeX();
          return { x, z: rimZ(x) - (130 + 70 * thermRand()) };
        },
        400
      ); // just off the brow
      addBig(
        2,
        () => {
          const x = (thermRand() < 0.5 ? -1 : 1) * (150 + thermRand() * 500);
          return { x, z: rimZ(x) - (40 + 40 * thermRand()) };
        },
        250
      ); // close in on the ridge
      {
        const th = thermal({ x: 0, z: RZ0 - 40, radius: 130, strength: 1, kind: 'big', sinkRing: 0.2, cycleS: 200, floor: 0.75 });
        th.y0 = RIM + 100;
        big.push(th);
      } // over launch
      therm.push(...big);
    }
    /* False thermals on the ridge, and one in Henson Gap. */
    function rollRidgeFalseThermals() {
      for (let n = 0; n < 4; n++) {
        const x = ridgeX(),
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
      } // false thermals on the ridge
      therm.push(
        thermal({ x: 1450, z: 120, radius: 22, strength: 1, kind: 'hot', sinkRing: 0.45, cycleS: 60 + thermRand() * 30, floor: 0.5 })
      ); // ...and one in Henson Gap
    }
    /* New timings for the cycling thermals (clouds, ridge thermals, house thermals) and a new SALT for their pattern. */
    function rollCycles() {
      SALT = thermRand() * 1000;
      clouds.forEach(c => {
        c.T = 540 + thermRand() * 240;
        c.ph = thermRand() * 780;
      });
      rtSlots.forEach(sl => {
        sl.T = 600 + thermRand() * 240;
        sl.ph = thermRand() * 900;
      });
      house.forEach(sl => {
        sl.T = 440 + thermRand() * 200;
        sl.ph = thermRand() * sl.T;
      });
    }
    // The cumulus you see on each kind of thermal
    const cvis = clouds.map(c => {
      const g = cloudGroup(14, 320, 260, 460, 130, 360);
      g.c = c;
      return g;
    });
    const rtVis = [];
    for (let s = 0; s < 6; s++)
      for (let j = 0; j < 2; j++) {
        const g = cloudGroup(12, 300, 220, 360, 110, 300);
        g.s = s;
        g.j = j;
        rtVis.push(g);
      }
    const hoVis = [];
    house.forEach(sl => {
      for (let j = 0; j < 2; j++) {
        const g = cloudGroup(10, 300, 220, 340, 110, 280);
        g.sl = sl;
        g.j = j;
        hoVis.push(g);
      }
    });
    const roVis = roTherms.map(f => {
      const g = cloudGroup(8, 280, 200, 320, 100, 260);
      g.f = f;
      return g;
    });
    const vw = { x: 0, z: 0, speed: 0 };
    api.onUpdate(() => {
      const t = SW.wind ? SW.wind.t : 0,
        mean = y => (SW.wind && SW.wind.mean ? SW.wind.mean(y, vw) : vw);
      let Vm = mean(CB);
      for (const g of cvis) {
        const o = cloudState(g.c, t),
          cx = o.x + Vm.x * o.age * CL_DRIFT,
          cz = o.z + (Vm.z * CL_DRIFT + anaDrift()) * o.age,
          sc = 0.5 + 0.5 * o.f;
        g.grp.position.set(cx, CLOUD_Y, cz);
        g.grp.scale.setScalar(sc);
        g.mat.opacity = smooth(0, 0.25, o.f);
        castShadow(g, cx, CLOUD_Y, cz, 620 * sc, smooth(0, 0.35, o.f));
      }
      Vm = mean(CLOUD_Y);
      const n = RT_N[wl()];
      for (const g of rtVis) {
        if (g.s >= n) {
          g.grp.visible = false;
          g.cs.op = 0;
          continue;
        }
        const o = rtState(rtSlots[g.s], g.j, t),
          k = o.on ? smooth(0.08, 0.16, o.a) * smooth(0.7, 0.62, o.a) : 0;
        const [cx, cz] = lean(o, CLOUD_Y, Vm, 0.3 / 2.5);
        showCloud(g, cx, CLOUD_Y, cz, k, 520);
      }
      Vm = mean(CLOUD_Y);
      for (const g of hoVis) {
        const o = houseState(g.sl, g.j, t),
          k = o.on ? smooth(0.06, 0.14, o.a) * smooth(0.75, 0.67, o.a) : 0;
        const [cx, cz] = lean(o, CLOUD_Y, Vm, 0.3 / 2.8);
        showCloud(g, cx, CLOUD_Y, cz, k, 480);
      }
      Vm = mean(CLOUD_Y);
      for (const g of roVis) {
        const f = cyc(g.f, t, 0.65),
          k = f.on ? smooth(0.08, 0.16, f.a) * smooth(0.65, 0.57, f.a) : 0;
        if (!f.on) {
          g.grp.visible = false;
          g.cs.op = 0;
          continue;
        }
        const [cx, cz] = lean(f, CLOUD_Y, Vm, 0.3 / 2.8);
        showCloud(g, cx, CLOUD_Y, cz, k, 440);
      }
      if (stGroups.length) {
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
            pz = ST.dx;
          g.grp.position.set(px * g.st.c, CLOUD_Y, pz * g.st.c);
          g.grp.rotation.set(0, Math.atan2(ST.dx, ST.dz) - Math.PI / 2, 0);
          if (!SW.FEAT.cloudShadows) {
            g.cs.forEach(c => {
              c.op = 0;
            });
            continue;
          }
          for (const c of g.cs) {
            const x = px * g.st.c + ST.dx * c.a,
              z = pz * g.st.c + ST.dz * c.a,
              up = (CLOUD_Y - gridH(x, z)) / SUNV[1];
            c.x = x - SUNV[0] * up;
            c.z = z - SUNV[2] * up;
            c.r = 260 * c.k;
            c.op = 0.55 * c.k;
          }
        }
      }
      SW.cloudShade.set(shadowers, api.camera);
    });

    // Strength by altitude (as Lookout, set on Henson's valley 244 m and launch 716 m)
    const thP = U.monotone([
        [LZY, 0.25],
        [RIM, 1.27],
        [1105, 2.3],
        [1472, 3.0]
      ]),
      thCap = y => (y >= CB ? 0 : thP(clamp(y, LZY, 1472)) * smooth(CB, CB - 230, y));
    const hotP = U.monotone([
        [LZY, 0.55],
        [456, 2.0],
        [RIM, 3.1],
        [1105, 3.6],
        [1472, 3.8]
      ]),
      hotCap = y => (y >= CB ? 0 : hotP(clamp(y, LZY, 1472)) * smooth(CB, CB - 230, y));
    const LZ_PROF = U.monotone([
      [61, 0],
      [100, 0.5],
      [152, 1.2],
      [213, 2.4],
      [300, 2.8],
      [457, 3.3],
      [520, 2.2],
      [610, 0]
    ]);
    const WREF = 6.0;
    const RL = (RLk = SW.ridgeLift.make({
      height: (x, z) => SW.worlds.hensons.height(x, z),
      xCompass: 50,
      sun: () => SUN,
      cover: canopyCover,
      share: (x, z) => {
        const J = SW.joined;
        if (!J) return 1;
        return SW.engine.world === SW.worlds.hensons ? J.HA(x, z) : J.HW(x, z);
      }
    }));
    SW.ridgeLift.inst.hensons = RL; // (audits, dev viewer)
    const wr = { x: 0, z: 0, speed: 0 },
      wr2 = { x: 0, z: 0, speed: 0 },
      wm = { x: 0, z: 0, speed: 0 },
      ww = { x: 0, z: 0, speed: 0 };
    const intoFace = (w, sl) => clamp((w.z - w.x * sl) / Math.sqrt(1 + sl * sl) / WREF, 0, 1.4);
    api.setLift(P => {
      let L = 0,
        wallL = 0,
        bigL = 0,
        cloudL = 0;
      const t = SW.wind ? SW.wind.t : 0,
        r = rimZ(P.x) - P.z,
        sl = (rimZ(P.x + 5) - rimZ(P.x - 5)) / 10,
        agl = P.y - gridH(P.x, P.z);
      const W = SW.wind && SW.wind.at ? SW.wind.at(RIM, wr) : null,
        wfS = W ? intoFace(SW.wind.mean(RIM, wr2), sl) : 0,
        wf = W ? Math.min(1.2, wfS + 0.35 * (intoFace(W, sl) - wfS)) : 0;
      // Ridge lift, lee sink and rotor from the terrain itself (one system everywhere, src/world/ridge-lift.js). It replaced the
      // hand-drawn band along the short working face: the escarpment's own shape now decides where the ridge works (and the far rim, the
      // north ranges and Walden's other faces work when the wind blows into them). (It adds itself to SW.liftDbg.ridge.)
      const rk = ridgeK(P.x);
      wallL = RL.lift(P);
      L += wallL;
      // The venturi in Henson Gap: as the wind picks up the air rushes through the notch, sinking and rough (TTT site guide).
      if (wf > 0 && P.x > GAP.x0 - 150 && P.x < GAP.x1 + 150 && P.z > -700 && P.z < 900 && agl < 450)
        L -= 1.2 * wf * wf * smooth(GAP.x0 - 150, GAP.x0 + 100, P.x) * smooth(GAP.x1 + 150, GAP.x1 - 100, P.x) * smooth(450, 150, agl);
      const wallK = 1 - 0.8 * smooth(0.45, 0.8, wf) * smooth(320, 160, r) * smooth(-20, 20, r) * rk;
      L = launchAirLift(L, P, t, agl, wallK); // the patchy air near launch
      ({ L, bigL } = valleyPocketLift(L, bigL, P, t, agl)); // valley pockets and the big approach thermals
      ({ L, bigL } = lzColumnLift(L, bigL, P)); // the column over the LZ
      if (agl > 15) {
        cloudL = cloudThermalLift(P, t, agl); // the cloud thermals (the strongest lift)
        L += cloudL;
        if (SW.liftDbg) SW.liftDbg.cloud += cloudL;
      }
      if (agl > 6) {
        const cl = columnThermalLift(P, t, agl); // house, ridge and valley thermals
        L += cl;
        bigL += cl;
      }
      L += streetLift(P);
      if (SW.liftDbg) SW.liftDbg.false += L - wallL - bigL - cloudL;
      return L;
    });

    /* Lift parts for the function above. Each adds its own lift to the running total L (and bigL, the part shown as "big" in the dev
       lift viewer) in the same order as before, so the sums stay exactly the same. */
    // The patchy air near launch (8 to 360 m above the ground): the weak spots and punchy pockets from rollLaunchAir().
    function launchAirLift(L, P, t, agl, wallK) {
      if (agl > 8 && agl < 360) {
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
    // The valley pockets and the big approach thermals: each pocket drifts downwind as it ages. Sums are capped where pockets overlap.
    function valleyPocketLift(L, bigL, P, t, agl) {
      const cap = thCap(P.y),
        hc = hotCap(P.y);
      if (cap > 0) {
        const widen = 1 + 0.15 * clamp((P.y - 300) / 1100, 0, 1),
          Vm = SW.wind && SW.wind.mean ? SW.wind.mean(P.y, wm) : wm;
        let pos = 0,
          neg = 0,
          hpos = 0,
          hneg = 0,
          bpos = 0,
          bneg = 0;
        for (const th of therm) {
          const age = ((t + th.ph) % th.T) - th.T / 2,
            cx = th.x + Vm.x * age,
            cz = th.z + Vm.z * age,
            R = th.R * widen,
            dx = P.x - cx,
            dz = P.z - cz,
            d2 = dx * dx + dz * dz;
          if (d2 > 4.84 * R * R) continue;
          if (th.y0 && P.y < th.y0) continue;
          const v =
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
        bigL = (Math.min(bpos, 1) + Math.max(bneg, -0.5)) * bigCap(P.y) * smooth(5, 60, agl);
        L += bigL;
        L +=
          (Math.min(pos, 1) * cap + Math.max(neg, -0.5) * cap + Math.min(hpos, 1) * hc + Math.max(hneg, -0.5) * hc) * smooth(15, 220, agl);
      }
      return { L, bigL };
    }
    function lzColumnLift(L, bigL, P) {
      {
        const ag = P.y - lzY(P.x, P.z),
          m = lzM(P.x, P.z),
          wide = 1.5 + 0.5 * smooth(61, 457, ag);
        if (m < wide && ag > 61 && ag < 610) {
          const z = LZ_PROF(ag) * smooth(wide, wide - 0.5, m);
          L += z;
          bigL += z;
        }
      }
      return { L, bigL };
    }
    // Cloud thermals under each cumulus (cloudState): m/s at P. Called only above 15 m over the ground.
    function cloudThermalLift(P, t, agl) {
      let cloudL = 0;
      const Vm = SW.wind && SW.wind.mean ? SW.wind.mean(P.y, ww) : ww,
        top = smooth(CB + 80, CB - 60, P.y) * lerp(0.75, 1, smooth(450, 1200, P.y));
      if (top > 0)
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
          const low = o.dis
              ? lerp(0.15 * (0.5 + 0.5 * Math.sin(t * 1.7 + c.i * 3)), 1, smooth(o.yU, o.yU + 100, agl))
              : smooth(20, 90, agl),
            gnd = P.y - agl;
          const yt = gnd + (CB + 60 - gnd) * o.top,
            yb = gnd + (CB + 60 - gnd) * o.bot - 30;
          cloudL += o.S * o.S0 * core * low * top * smooth(yb - 40, yb + 40, P.y) * smooth(yt + 40, yt - 60, P.y);
        }
      return cloudL;
    }
    // The house thermals, ridge thermals and valley (route) thermals that run as columns (colLift): m/s at P. Called above 6 m.
    function columnThermalLift(P, t, agl) {
      const w = wl(),
        Vm = SW.wind && SW.wind.mean ? SW.wind.mean(P.y, ww) : ww;
      let cl = 0;
      if (P.y < HOUSE_TOP) {
        const capY = smooth(6, 40, agl) * smooth(HOUSE_TOP, HOUSE_TOP - 220, P.y);
        for (const sl of house) {
          if (Math.abs(P.x - sl.kx) > 1600) continue;
          for (let j = 0; j < 2; j++) {
            const o = houseState(sl, j, t);
            if (o.on && o.life > 0) cl += o.S * HOUSE_K[w] * o.life * capY * colLift(o, P, Vm, HOUSE_TOP, 0.6, 0.22, 0.3 / 2.8);
          }
        }
      }
      if (P.y < RT_TOP && agl > 8) {
        const capY = smooth(8, 50, agl) * smooth(RT_TOP, RT_TOP - 200, P.y);
        for (let s = 0; s < RT_N[w]; s++)
          for (let j = 0; j < 2; j++) {
            const o = rtState(rtSlots[s], j, t);
            if (!o.on || o.life <= 0) continue;
            const rag = w === 3 ? 0.7 + 0.3 * Math.sin(t * 0.9 + s * 2.1 + j) * Math.sin(t * 0.37 + s) : 1;
            cl += o.S * RT_K[w] * rag * o.life * capY * colLift(o, P, Vm, RT_TOP, 0.6, 0.2, 0.3 / 2.5);
          }
      }
      if (P.y < RO_TOP) {
        const capY = smooth(6, 45, agl) * smooth(RO_TOP, RO_TOP - 220, P.y);
        for (const f of roTherms) {
          if (Math.abs(P.x - f.x) > 1500) continue;
          cyc(f, t, 0.65);
          if (f.on) cl += f.S * RO_K[w] * f.life * capY * colLift(f, P, Vm, RO_TOP, 0.55, 0.25, 0.3 / 2.8);
        }
      }
      return cl;
    }

    rollThermals(2026);
    SW.worlds.hensons.newFlight = () => rollThermals(Math.floor(Math.random() * 1e9));
    // Working thermals for the birds (and the cross-country pilots, later): same columns as the lift above.
    const rw = { x: 0, z: 0, speed: 0 };
    SW.worlds.hensons.rivalThermals = t => {
      const out = [],
        w = wl(),
        Vm = SW.wind && SW.wind.mean ? SW.wind.mean(CB, rw) : rw;
      for (const sl of house)
        for (let j = 0; j < 2; j++) {
          const o = houseState(sl, j, t);
          if (o.on && o.life > 0.3)
            out.push({ x: o.x, z: o.z, r: o.R, w: o.S * HOUSE_K[w] * o.life, top: CB - 30, g0: o.g0, lk: 0.3 / 2.8 });
        }
      for (const f of roTherms) {
        cyc(f, t, 0.65);
        if (f.on && f.life > 0.3) out.push({ x: f.x, z: f.z, r: f.R, w: f.S * RO_K[w] * f.life, top: CB - 30, g0: f.g0, lk: 0.3 / 2.8 });
      }
      for (let s = 0; s < RT_N[w]; s++)
        for (let j = 0; j < 2; j++) {
          const o = rtState(rtSlots[s], j, t);
          if (o.on && o.life > 0.3) out.push({ x: o.x, z: o.z, r: o.R, w: o.S * RT_K[w] * o.life, top: CB - 30, g0: o.g0, lk: 0.3 / 2.5 });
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
      }
      for (const th of big) {
        const k = life(th, t);
        if (k > 0.5 && !th.y0)
          out.push({ x: th.x, z: th.z, r: th.R, w: 2.0 * th.S * k, top: CB - 130, dage: ((t + th.ph) % th.T) - th.T / 2 });
      }
      return out.filter(q => q.w >= 1.5);
    };
    SW.hensonsLift = {
      weak,
      pockets,
      therm,
      big,
      clouds,
      house,
      houseState,
      ridgeTherm: { slots: rtSlots, state: rtState },
      route: roTherms,
      streets: ST,
      sun: SUN,
      sunHeat,
      geo: { rimZ, ridgeK, lzM, crestY: x => realH(x, rimZ(x) + 25) }
    };
  }

  /* The sun over the Sequatchie Valley on a soaring day (April-September, noon to 2 pm EDT), picked when the world loads. */
  const SUN = { doy: 152, hour: 13, elev: 70, az: 160 };
  function sunAt(doy, hour) {
    const LAT = (35.35 * Math.PI) / 180,
      LON = -85.33,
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
    const el = Math.asin(clamp(Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(ha), -1, 1));
    const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(LAT) - Math.tan(dec) * Math.cos(LAT)) + Math.PI;
    SUN.elev = (el * 180) / Math.PI;
    SUN.az = (az * 180) / Math.PI;
    const h = Math.cos(el),
      b = az - (50 * Math.PI) / 180; // game +x = compass 50, +z = compass 140
    return [h * Math.cos(b), Math.sin(el), h * Math.sin(b)];
  }
  function rollSun() {
    SUN.doy = 91 + Math.floor(Math.random() * 183);
    SUN.hour = 12 + 2 * Math.random();
    const v = sunAt(SUN.doy, SUN.hour),
      s = SW.worlds.hensons.sun;
    s[0] = v[0];
    s[1] = v[1];
    s[2] = v[2];
  }
  const turbW = {};
  SW.worlds.hensons = {
    key: 'hensons',
    name: 'Henson’s Gap',
    sub: '2,380 ft · 1,420 ft AGL',
    tag: 'HENSON GAP · TN',
    cloudBase: SW.CLOUD.base, // lift dies out at cloud base, rough sinking air in cloud (engine-world.js cloudAir / cloudTurb)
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
    // turnpoint is on the working ridge (SOUTH RIDGE, 60 m out), the last is back over LAUNCH, goal is the LZ. Sport ~11-13 km, no Stunt Wing;
    // open 19-31 km. Coordinates checked against the scan (valley floor 205-250 m, NE escarpment brow z ~ -1,600..-2,000, west side of the valley ~450 m).
    xcTasks: (() => {
      const R = { x: -700, z: rimZ(-700) - 60, r: 200, name: 'SOUTH RIDGE' },
        L = { x: 0, z: rimZ(0) - 40, r: 250, name: 'LAUNCH' },
        G = { x: TGT.x, z: TGT.z, r: 150, name: 'LZ GOAL' };
      const t = (short, name, sub, ref, tps, sport) =>
        Object.assign({ short, name, sub, ref, base: 1830, tps: [R, ...tps, L], goal: G }, sport ? { noStunt: true } : {});
      const p = (x, z, r, name) => ({ x, z, r, name });
      return {
        xc: t(
          'Valley loop',
          'Henson\u2019s sport class: valley loop',
          'valley south, LZ fields east, launch, 11 km \u00b7 no Stunt Wing',
          900,
          [p(-1200, -3000, 250, 'VALLEY SOUTH'), p(1200, -2800, 250, 'LZ FIELDS EAST')],
          true
        ),
        xs2: t(
          'Across the gap',
          'Henson\u2019s sport class: across the gap',
          'north spur, valley north, launch, 12 km \u00b7 no Stunt Wing',
          950,
          [p(3000, -1660, 250, 'NORTH SPUR'), p(1800, -3000, 250, 'VALLEY NORTH')],
          true
        ),
        xs3: t(
          'South brow',
          'Henson\u2019s sport class: south brow',
          'south brow, valley south-west, launch, 11 km \u00b7 no Stunt Wing',
          900,
          [p(-2400, 450, 250, 'SOUTH BROW'), p(-2600, -2400, 250, 'VALLEY SW')],
          true
        ),
        xs4: t(
          'Valley triangle',
          'Henson\u2019s sport class: valley triangle',
          'triangle north, triangle south, launch, 12 km \u00b7 no Stunt Wing',
          950,
          [p(1600, -2900, 250, 'TRIANGLE NORTH'), p(-1500, -2900, 250, 'TRIANGLE SOUTH')],
          true
        ),
        xs5: t(
          'Over the back',
          'Henson\u2019s sport class: over the back',
          'plateau, plateau east, launch, 11 km \u00b7 no Stunt Wing',
          900,
          [p(800, 2600, 300, 'PLATEAU'), p(2600, 1800, 300, 'PLATEAU EAST')],
          true
        ),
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
        xs6: t(
          'Across the valley',
          'Henson\u2019s sport class: across the valley',
          'far rim south, launch, 18 km \u00b7 no Stunt Wing',
          1500,
          [p(-4000, -7100, 400, 'FAR RIM SOUTH')],
          true
        ),
        xcn: t('North ranges', 'Henson\u2019s open class: north ranges', 'far rim, north range, north brow, launch, 37 km', 3000, [
          p(2000, -9850, 400, 'FAR RIM'),
          p(9000, -11850, 400, 'NORTH RANGE'),
          p(6000, -1720, 300, 'NORTH BROW')
        ]),
        // SOS-165: a seventh task for each class, so a seven-day competition here flies seven different tasks.
        // Sport: out to the town of Dunlap on the valley floor and straight back. Open: down the escarpment to the south brow, across the
        // Sequatchie to the far rim, and home. To change a course, move or add turnpoints with p(x, z, radius, name); x runs north-east along
        // the ridge, -z is out over the valley (see the coordinates note above xcTasks).
        xs7: t(
          'Dunlap and back',
          'Henson\u2019s sport class: Dunlap and back',
          'Dunlap, launch, 14 km \u00b7 no Stunt Wing',
          1100,
          [p(-2520, -5307, 300, 'DUNLAP')],
          true
        ),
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
    liftCap(P, L) {
      // as Lookout: where lifts overlap the total is squeezed toward a ceiling that grows with height and is lower near the brow
      if (L <= 0) return L;
      const agl = P.y - height(P.x, P.z),
        nearR = smooth(600, 150, Math.abs(rimZ(P.x) - P.z)) * smooth(1000, 350, agl);
      const cap = lerp(3.6, 6.2, smooth(150, 1100, agl)) - 1.0 * nearR,
        knee = 0.75 * cap;
      return L <= knee ? L : knee + (cap - knee) * Math.tanh((L - knee) / (cap - knee));
    },
    /* Landing (final prompt, upright, flare, touchdown): down in the valley, never on the ridge, and (landing
       out) any open, flat field in front of the ridge, wherever the flight ends up: no trees or woods, gentle slope. Not on the mountain behind launch. */
    landable: (x, z) => height(x, z) < LZY + 70 || openField(x, z),
    openField,
    height,
    surface,
    standTop,
    color,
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
      const m = lzM(P.x, P.z);
      if (m < 1.8 && P.y < LZY + 220) {
        const Wl = SW.wind.mean(LZY + 30, turbW);
        return 4 * clamp(Wl.speed / 1.7, 0, 1.6) * smooth(1.8, 1.1, m) * smooth(LZY + 220, LZY + 45, P.y);
      }
      const W = SW.wind.at(RIM, turbW),
        wf = clamp(W.z / 6, 0, 1.4);
      if (P.x > GAP.x0 - 150 && P.x < GAP.x1 + 150 && P.z > -700 && P.z < 900 && P.y < RIM + 250)
        return 3 * wf * smooth(RIM + 250, RIM - 100, P.y);
      return RLk ? RLk.turb(P) : 0; // the lee rotor behind every ridge and the wind shadow over the top behind the brow (ridge-lift.js)
    }
  };
})();
