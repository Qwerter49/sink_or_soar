/* The speed races of the Dolomites map: a start on foot, a line down a real ski run, flag poles to fly between where the line is low and rings of light where it
   is in the air. Saslong: the World Cup downhill above Selva. The Notch: through the gap of the Sassolungo and down to the same valley. Topless gliders only, still
   air. How a race is won, its medals and its ghost: modes/race.js. How the lines were made: docs/DOLOMITES.md, "The speed races".

   Each race is a site of its own in SW.worlds, on the same map as Col Rodella (dolomites.js world()), with its own start, sky and woods: the lane along its line
   is free of trees and houses there and nowhere else.
     SW.dolomitesRaces.COURSES    the races, as data
     SW.dolomitesRaces.lines      for the tests: { saslong: { pts, length, at(s) }, ... }, a point every 5 m
   A course:
     start     where you stand, and the bearing of the run
     line      x, z every 20 m, from the start to just behind the finish
     gates     ['flags', s] between two poles, ['ring', s, height (m), climb of the way through, radius], ['finish', s]; s: m along the line
     lane      [from, to] along the line: where it is low, and the woods are cleared
     medals    bronze, silver, gold: the most seconds for each
   To add a race: an entry here, its key in world/world-files.js and tools/make-site-cards.cjs, and `npm run site-cards`.
   Uses: util/util.js, world/worlds/dolomites.js, dolomites-ground.js; once it runs: world/engine-world.js (E), golden/fx/rings.js (the glow of the
     rings), app/run-state.js (nextGate, racing).
   Used by: world/engine-world.js and ui/menus.js through SW.worlds; modes/race.js. Test: tests/speed-races.cjs. */
(function () {
  'use strict';
  const U = SW.util,
    { smooth, lerp } = U,
    G = SW.dolomitesGround,
    FLAGS = { w: 26, h: 15 }, // m: between the poles, and how high they are
    FINISH = { w: 40, h: 28 },
    LANE = 17, // m to each side of the line with no tree
    STEP = 5; // m between two points of a line

  /* ---------- 1. The courses ---------- */
  // prettier-ignore
  const COURSES = {
    saslong: {
      name: 'Saslong',
      blurb:
        'The World Cup downhill above Selva, in summer and by hang glider. Start under the top of Ciampinoi, stay down in the lane through the woods and keep the flag poles on both sides of you: two miles, 2,700 ft down. Topless gliders only.',
      start: { x: -226, z: -4767, bearing: 332 },
      medals: [130, 112, 100],
      lane: [[0, 1e4]],
      gates: [
        ['flags', 153], ['flags', 277], ['flags', 405], ['flags', 535], ['flags', 665], ['flags', 794], ['flags', 924],
        ['flags', 1054], ['flags', 1184], ['flags', 1314], ['flags', 1442], ['flags', 1570], ['flags', 1700], ['flags', 1829],
        ['flags', 1956], ['flags', 2085], ['flags', 2213], ['flags', 2342], ['flags', 2469], ['flags', 2596], ['flags', 2719],
        ['flags', 2842], ['flags', 2971], ['finish', 3140]
      ],
      line: [
        -226, -4767, -233.6, -4785.4, -241.2, -4803.8, -248.7, -4822.1, -256.3, -4840.5, -263.8, -4858.9, -270.6, -4877.4,
        -277.1, -4895.8, -284, -4913.8, -292.8, -4930.7, -303.1, -4946.6, -315, -4961.3, -328.4, -4974.5, -343.3, -4986.3,
        -359.3, -4996.7, -376.4, -5005.8, -394.3, -5013.7, -412.7, -5020.5, -431.5, -5026.4, -450.7, -5031.4, -470.1, -5035.8,
        -489.6, -5039.5, -509.3, -5042.8, -529.1, -5045.8, -548.9, -5048.4, -568.7, -5050.8, -588.6, -5053.1, -608.4, -5055.3,
        -628.3, -5057.5, -648.2, -5059.6, -668.1, -5061.7, -688, -5063.8, -707.9, -5065.9, -727.8, -5067.9, -747.7, -5070,
        -767.5, -5072.1, -787.4, -5074.2, -807.3, -5076.4, -827.2, -5078.6, -847, -5081, -866.9, -5083.5, -886.7, -5086.2,
        -906.4, -5089.2, -926.1, -5092.5, -945.7, -5096.2, -965.3, -5100.2, -984.8, -5104.5, -1004.2, -5109.1, -1023.6, -5114,
        -1042.9, -5119.1, -1062.1, -5124.5, -1081.3, -5130.1, -1100.3, -5136.1, -1119.2, -5142.4, -1138, -5149.2, -1156.6, -5156.4,
        -1175, -5164.1, -1193.3, -5172.1, -1211.4, -5180.6, -1229.3, -5189.2, -1247.2, -5198.1, -1265.1, -5207.1, -1282.9, -5216.1,
        -1300.8, -5225.2, -1318.6, -5234.3, -1336.4, -5243.3, -1354.3, -5252.2, -1372.2, -5261.1, -1390.1, -5270, -1407.8, -5279,
        -1425.4, -5288.3, -1442.5, -5298.1, -1459.1, -5308.6, -1474.9, -5320, -1489.8, -5332.4, -1503.8, -5345.9, -1516.9, -5360.3,
        -1529.2, -5375.6, -1540.9, -5391.6, -1552.1, -5408, -1563, -5424.6, -1573.8, -5441.4, -1584.6, -5458.2, -1595.4, -5475.1,
        -1606.1, -5491.9, -1616.8, -5508.8, -1627.3, -5525.7, -1637.6, -5542.8, -1647.3, -5560.1, -1656.5, -5577.7, -1664.9, -5595.6,
        -1672.6, -5613.8, -1679.6, -5632.3, -1686.1, -5651, -1692.3, -5669.8, -1698.6, -5688.5, -1705.4, -5706.9, -1712.8, -5725,
        -1721.1, -5742.6, -1730.4, -5759.8, -1740.4, -5776.6, -1751.1, -5793.2, -1762, -5809.7, -1773, -5826.1, -1784, -5842.6,
        -1795.2, -5858.9, -1806.5, -5875.1, -1818.2, -5890.9, -1830.6, -5906.2, -1843.6, -5921, -1857.4, -5935, -1871.9, -5948.4,
        -1887, -5961.2, -1902.6, -5973.5, -1918.5, -5985.3, -1934.7, -5996.8, -1951, -6008.2, -1967.2, -6019.7, -1982.9, -6031.5,
        -1998, -6044, -2012.4, -6057.3, -2025.7, -6071.4, -2038.1, -6086.5, -2049.4, -6102.4, -2059.9, -6118.9, -2069.9, -6135.9,
        -2079.6, -6153, -2089.4, -6170.1, -2099.8, -6186.8, -2110.8, -6203, -2122.5, -6218.7, -2134.8, -6233.9, -2147.4, -6248.8,
        -2159.7, -6263.8, -2171.4, -6279.1, -2181.8, -6294.9, -2190.5, -6311.5, -2197.1, -6328.8, -2201.5, -6346.8, -2203.6, -6365.2,
        -2203.4, -6383.9, -2200.9, -6402.5, -2196.3, -6420.8, -2189.8, -6438.6, -2181.5, -6456, -2171.9, -6472.8, -2161, -6489.1,
        -2149.3, -6505, -2137, -6520.6, -2124.4, -6536, -2111.7, -6551.3, -2098.9, -6566.7, -2086.1, -6582.1, -2073.6, -6597.6,
        -2061.3, -6613.3, -2049.4, -6629.3, -2037.9, -6645.5, -2026.9, -6662.1, -2016.4, -6678.9, -2006.4, -6696.1, -1997, -6713.6,
        -1988.1, -6731.4, -1979.5, -6749.3, -1973.1, -6762.8
      ]
    },
    notch: {
      name: 'The Notch',
      blurb:
        'Start between the towers of the Sassolungo, 8,800 ft up. Drop through the gap in the rock from ring to ring, out over the valley, then down into the woods and between the flags to the finish above Ortisei: 3.4 miles, 3,900 ft down. Topless gliders only.',
      start: { x: -1326, z: -2048, bearing: 335 },
      medals: [235, 208, 191],
      lane: [[0, 290], [515, 1740], [2835, 1e4]],
      gates: [
        ['ring', 159, 2643.9, -0.5, 16], ['ring', 369, 2540, -0.5, 20], ['ring', 579, 2435.1, -0.5, 17],
        ['ring', 789, 2394.3, -0.1, 17], ['flags', 999], ['flags', 1168], ['flags', 1387], ['ring', 1674, 2180.5, -0.1, 19],
        ['ring', 1882, 2159.1, -0.1, 20], ['ring', 2172, 2129.9, -0.1, 20], ['ring', 2463, 2100.6, -0.1, 20],
        ['ring', 2753, 2071.4, -0.1, 20], ['flags', 2963], ['flags', 3093], ['flags', 3222], ['flags', 3352], ['flags', 3482],
        ['flags', 3612], ['flags', 3742], ['flags', 3871], ['flags', 4001], ['flags', 4131], ['flags', 4369], ['flags', 4498],
        ['flags', 4628], ['flags', 4758], ['flags', 4888], ['flags', 5018], ['ring', 5158, 1554.8, -0.1, 17], ['finish', 5403]
      ],
      line: [
        -1326, -2048, -1334.4, -2066.1, -1342.8, -2084.1, -1351.3, -2102.2, -1359.7, -2120.2, -1368.5, -2138, -1379.6, -2154.3,
        -1393.1, -2169, -1407, -2183.3, -1421.1, -2197.4, -1435.4, -2211.3, -1450, -2224.9, -1464.8, -2238.2, -1480, -2251.2,
        -1495.4, -2263.9, -1510.9, -2276.4, -1526.6, -2288.8, -1542.3, -2301.1, -1558.1, -2313.4, -1574, -2325.6, -1589.8, -2337.8,
        -1605.6, -2350.1, -1621.5, -2362.3, -1637.3, -2374.5, -1653.1, -2386.7, -1669, -2398.9, -1684.8, -2411.1, -1700.7, -2423.3,
        -1716.5, -2435.5, -1732.4, -2447.7, -1748.3, -2459.7, -1764.3, -2471.7, -1780.4, -2483.6, -1796.6, -2495.3, -1813, -2506.8,
        -1829.4, -2518.1, -1846, -2529.3, -1862.6, -2540.4, -1879.3, -2551.4, -1896, -2562.4, -1912.8, -2573.3, -1929.5, -2584.2,
        -1946.3, -2595.1, -1963.1, -2606, -1979.9, -2616.9, -1996.6, -2627.8, -2013.4, -2638.7, -2030.2, -2649.6, -2046.9, -2660.5,
        -2063.7, -2671.4, -2080.5, -2682.3, -2097.3, -2693.1, -2114.1, -2703.9, -2131, -2714.4, -2148.1, -2724.8, -2165.3, -2734.7,
        -2182.8, -2744.1, -2200.5, -2752.8, -2218.6, -2760.9, -2237, -2768.3, -2255.6, -2775.1, -2274.5, -2781.6, -2293.5, -2787.7,
        -2312.5, -2793.6, -2331.7, -2799.5, -2350.8, -2805.2, -2369.9, -2811, -2389.1, -2816.7, -2408.3, -2822.5, -2427.4, -2828.2,
        -2446.6, -2834, -2465.7, -2839.8, -2484.8, -2845.6, -2503.8, -2851.6, -2522.7, -2857.9, -2541.3, -2864.6, -2559.5, -2871.9,
        -2577.3, -2880.1, -2594.6, -2889.2, -2611.2, -2899.4, -2627.3, -2910.5, -2642.9, -2922.5, -2658.1, -2935.1, -2673.1, -2948.1,
        -2688, -2961.4, -2702.7, -2974.9, -2717.4, -2988.4, -2732.1, -3002, -2746.8, -3015.5, -2761.4, -3029.2, -2775.9, -3042.8,
        -2790.1, -3056.7, -2803.9, -3070.7, -2816.9, -3085.2, -2829, -3100.2, -2839.7, -3115.9, -2849, -3132.4, -2856.7, -3149.7,
        -2863.1, -3167.7, -2868.3, -3186.4, -2872.7, -3205.5, -2876.6, -3224.9, -2880.1, -3244.4, -2883.4, -3264.1, -2886.7, -3283.8,
        -2889.9, -3303.6, -2893.1, -3323.3, -2896.3, -3343, -2899.5, -3362.8, -2902.7, -3382.5, -2905.9, -3402.3, -2909.1, -3422,
        -2912.1, -3441.7, -2914.9, -3461.4, -2917.3, -3481.1, -2919.1, -3500.8, -2920.1, -3520.4, -2920, -3539.9, -2918.8, -3559.4,
        -2916.5, -3578.8, -2913.2, -3598.2, -2909, -3617.5, -2904.2, -3636.7, -2899.1, -3656, -2893.7, -3675.2, -2888.3, -3694.4,
        -2882.7, -3713.6, -2877.2, -3732.8, -2871.6, -3752.1, -2866.1, -3771.3, -2860.5, -3790.5, -2855, -3809.7, -2849.4, -3828.9,
        -2843.9, -3848.1, -2838.4, -3867.4, -2832.9, -3886.6, -2827.5, -3905.8, -2822.3, -3925.1, -2817.3, -3944.4, -2812.7, -3963.8,
        -2808.6, -3983.2, -2805.1, -4002.8, -2802.2, -4022.4, -2799.8, -4042.2, -2797.9, -4062, -2796.4, -4081.9, -2795.1, -4101.8,
        -2794, -4121.8, -2792.9, -4141.7, -2791.9, -4161.7, -2790.9, -4181.7, -2789.9, -4201.7, -2788.9, -4221.6, -2787.9, -4241.6,
        -2786.9, -4261.6, -2786, -4281.6, -2785.1, -4301.5, -2784.3, -4321.5, -2783.8, -4341.5, -2783.5, -4361.4, -2783.5, -4381.4,
        -2784, -4401.3, -2784.9, -4421.2, -2786.2, -4441.1, -2787.9, -4461, -2789.8, -4480.9, -2791.9, -4500.7, -2794.1, -4520.6,
        -2796.4, -4540.5, -2798.7, -4560.3, -2801, -4580.2, -2803.3, -4600.1, -2805.7, -4619.9, -2808, -4639.8, -2810.3, -4659.7,
        -2812.6, -4679.5, -2814.9, -4699.4, -2817.2, -4719.3, -2819.6, -4739.1, -2821.9, -4759, -2824.2, -4778.9, -2826.5, -4798.7,
        -2828.8, -4818.6, -2831.1, -4838.4, -2833.4, -4858.3, -2835.7, -4878.2, -2837.8, -4898, -2839.8, -4917.9, -2841.4, -4937.7,
        -2842.6, -4957.6, -2843.2, -4977.4, -2843.1, -4997.2, -2842.2, -5016.9, -2840.6, -5036.7, -2838.3, -5056.4, -2835.5, -5076.1,
        -2832.4, -5095.8, -2829.1, -5115.5, -2825.6, -5135.2, -2822.1, -5154.9, -2818.6, -5174.5, -2815, -5194.2, -2811.5, -5213.9,
        -2808, -5233.6, -2804.4, -5253.3, -2800.9, -5273, -2797.3, -5292.6, -2793.8, -5312.3, -2790.2, -5332, -2786.7, -5351.7,
        -2783.1, -5371.4, -2779.4, -5391, -2775.5, -5410.5, -2771.3, -5430, -2766.7, -5449.2, -2761.4, -5468.3, -2755.3, -5486.9,
        -2748.3, -5505.3, -2740.3, -5523.3, -2731.6, -5541, -2722.1, -5558.4, -2712.2, -5575.6, -2702, -5592.7, -2691.6, -5609.8,
        -2681.1, -5626.8, -2670.5, -5643.8, -2660, -5660.7, -2649.4, -5677.7, -2638.9, -5694.7, -2628.3, -5711.7, -2617.7, -5728.7,
        -2607.2, -5745.6, -2596.6, -5762.6, -2586, -5779.6, -2575.5, -5796.6, -2564.9, -5813.6, -2554.3, -5830.6, -2543.8, -5847.5,
        -2533.2, -5864.5, -2522.7, -5881.6, -2512.3, -5898.6, -2501.9, -5915.7, -2491.7, -5932.9, -2481.6, -5950.1, -2471.6, -5967.4,
        -2461.7, -5984.8, -2452, -6002.3, -2442.3, -6019.8, -2432.7, -6037.3, -2423.1, -6054.9, -2413.5, -6072.4, -2404, -6090,
        -2394.4, -6107.6, -2384.9, -6125.2, -2375.4, -6142.7, -2365.8, -6160.3, -2356.3, -6177.9, -2346.8, -6195.5, -2337.2, -6213.1,
        -2327.7, -6230.7, -2318.1, -6248.2, -2307.5, -6265.2, -2295.2, -6281.4, -2281, -6296.5, -2266.8, -6311.8, -2255.7, -6328.5,
        -2248.6, -6347.6, -2244.5, -6367.8, -2240.5, -6388.2, -2234.5, -6407.6, -2226.7, -6426.1, -2218, -6444.1, -2209, -6462,
        -2200.1, -6479.8
      ]
    }
  };

  /* ---------- 2. Their lines and lanes ---------- */
  // The points every STEP m, each with the way it goes (ux, uz) and how far along it is (s)
  function lineOf(C) {
    const n = C.line.length / 2,
      P = i => [C.line[2 * U.clamp(i, 0, n - 1)], C.line[2 * U.clamp(i, 0, n - 1) + 1]],
      pts = [];
    for (let i = 0; i < n - 1; i++)
      for (let k = 0; k < 4; k++) {
        const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)],
          t = k / 4,
          at = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); // prettier-ignore
        pts.push({ x: at(0), z: at(1) });
      }
    let s = 0;
    pts.forEach((p, i) => {
      if (i) s += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      p.s = s;
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)],
        d = Math.hypot(b.x - a.x, b.z - a.z);
      p.ux = (b.x - a.x) / d;
      p.uz = (b.z - a.z) / d;
    });
    return {
      pts,
      length: s,
      at: to => pts[U.clamp(Math.round((to / s) * (pts.length - 1)), 0, pts.length - 1)]
    };
  }
  // off(x, z): m from the middle of the lane, 1e9 when it is far
  function laneOf(C, L) {
    const CELL = 40,
      cells = new Map(),
      key = (i, j) => i * 4096 + j;
    for (const p of L.pts) {
      if (!C.lane.some(([a, b]) => p.s >= a && p.s <= b)) continue;
      const k = key(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(p);
    }
    return (x, z) => {
      const i = Math.floor(x / CELL),
        j = Math.floor(z / CELL);
      let d = 1e9;
      for (let a = -1; a < 2; a++)
        for (let b = -1; b < 2; b++) for (const p of cells.get(key(i + a, j + b)) || []) d = Math.min(d, Math.hypot(p.x - x, p.z - z));
      return d;
    };
  }
  // Only in the world of a race: its functions of the ground are asked with its lane open, and the woods of Col Rodella and Cortina stay as they are
  const clear = G.open.clear;
  let lane = null,
    start = null;
  G.open.clear = (x, z) =>
    clear(x, z) * (lane ? smooth(LANE, LANE + 9, lane(x, z)) * smooth(75, 130, Math.hypot(x - start.x, z - start.z)) : 1);
  const open = (off, from, f) => (a, b, c, d) => {
    lane = off;
    start = from;
    const r = f(a, b, c, d);
    lane = null;
    return r;
  };
  const MEADOW = U.lin(0x7d8f45);
  // The ground's colour, greener along the lane, where the map has the dark floor of the woods. Not on rock
  const colorOf = off => (x, y, z, ny, out, cell) => {
    G.color(x, y, z, ny, out, cell);
    const d = off(x, z);
    return d < 30 ? out.lerp(MEADOW, 0.8 * smooth(30, 18, d) * smooth(2250, 2050, y) * smooth(0.55, 0.75, ny)) : out;
  };

  /* ---------- 3. What stands there ---------- */
  // The gates as the engine takes them (buildGates, world/engine-world.js); own: it makes the poles solid, this file draws them
  const gatesOf = (C, L) =>
    C.gates.map(([type, s, y, climb, r]) => {
      const { x, z, ux, uz } = L.at(s),
        way = { x: ux, z: uz };
      if (type === 'ring') return { type, x, z, y, r, climb, way, own: true };
      const { w, h } = type === 'finish' ? FINISH : FLAGS;
      return { type: 'flags', x, z, width: w, h, way, own: true, finish: type === 'finish' };
    });

  // A pole's banner, W m wide and H high, a little in waves, hanging on the outside (to +x) of its pole's top
  function banner(THREE, W, H) {
    const g = new THREE.PlaneGeometry(W, H, 6, 10),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / W + 0.5;
      p.setXYZ(i, u * W, p.getY(i) - H / 2, 0.35 * u * Math.sin(u * 4 + p.getY(i) * 0.5));
    }
    return g;
  }
  function draw(api, defs) {
    const { THREE, canvasTex, gridH } = api,
      group = new THREE.Group(),
      paint = hex => new THREE.MeshLambertMaterial({ color: U.lin(hex) }),
      light = (hex, more) => new THREE.MeshBasicMaterial({ color: U.lin(hex), ...more }),
      glow = opacity => light(0xffb02e, { transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }),
      white = paint(0xf4f4f4),
      // blue on the left, red on the right, with white arrows that point up
      cloth = hex =>
        new THREE.MeshBasicMaterial({
          side: THREE.DoubleSide,
          map: canvasTex(
            64,
            256,
            (c, w, h) => {
              c.fillStyle = hex;
              c.fillRect(0, 0, w, h);
              c.fillStyle = '#fff';
              for (const y of [40, 110, 180]) {
                c.beginPath();
                for (const [a, b] of [[6, 34], [32, 0], [58, 34], [58, 50], [32, 16], [6, 50]]) c.lineTo(a, y + b); // prettier-ignore
                c.fill();
              }
            },
            true
          )
        }),
      left = cloth('#1559ff'),
      right = cloth('#f01818'),
      poleGeo = new THREE.CylinderGeometry(0.16, 0.24, 1, 8),
      flagGeo = banner(THREE, 2.6, FLAGS.h * 0.72),
      ballGeo = new THREE.SphereGeometry(0.55, 12, 8),
      tops = [], // of each gate with poles: where its two balls sit
      rings = []; // of each ring: { thin, wide }
    defs.forEach((d, i) => {
      if (d.type === 'ring') {
        const up = d.climb,
          put = m => {
            m.position.set(d.x, d.y, d.z);
            m.lookAt(d.x + d.way.x, d.y + up, d.z + d.way.z);
            group.add(m);
            return m;
          };
        rings[i] = {
          thin: put(new THREE.Mesh(new THREE.TorusGeometry(d.r, d.r * 0.035, 8, 64))),
          wide: put(new THREE.Mesh(new THREE.TorusGeometry(d.r, d.r * 0.11, 8, 48)))
        };
        return;
      }
      tops[i] = [-1, 1].map(side => {
        const x = d.x - (d.way.z * side * d.width) / 2,
          z = d.z + (d.way.x * side * d.width) / 2,
          y = gridH(x, z),
          pole = new THREE.Mesh(poleGeo, white),
          flag = new THREE.Mesh(flagGeo, side < 0 ? left : right),
          ball = new THREE.Mesh(ballGeo, white);
        pole.scale.set(1, d.h + 1, 1);
        pole.position.set(x, y + d.h / 2 - 0.5, z);
        pole.castShadow = true;
        flag.position.set(x, y + d.h - 0.2, z);
        flag.rotation.y = Math.atan2(-d.way.x * side, -d.way.z * side);
        ball.position.set(x, y + d.h + 0.3, z);
        group.add(pole, flag, ball);
        return ball.position;
      });
      if (d.finish) {
        // The banner hangs from pole to pole
        const [a, b] = tops[i],
          H = 3.2,
          sheet = new THREE.Mesh(
            new THREE.PlaneGeometry(d.width, H),
            new THREE.MeshBasicMaterial({
              side: THREE.DoubleSide,
              map: canvasTex(
                1024,
                96,
                (c, w, h) => {
                  c.fillStyle = '#111';
                  c.fillRect(0, 0, w, h);
                  c.fillStyle = '#fff';
                  for (let q = 0; q < 64; q++)
                    for (let j = 0; j < 6; j++) if ((q + j) % 2 && (q < 18 || q > 45)) c.fillRect(q * 16, j * 16, 16, 16);
                  c.font = 'bold 76px sans-serif';
                  c.textAlign = 'center';
                  c.textBaseline = 'middle';
                  c.fillText('FINISH', w / 2, h / 2 + 5);
                },
                true
              )
            })
          );
        sheet.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 - 2.2, (a.z + b.z) / 2);
        sheet.rotation.set(0, Math.atan2(-d.way.x, -d.way.z), Math.atan2(b.y - a.y, d.width));
        group.add(sheet);
      }
    });
    // The gate that is next: gold balls that shine on its poles, or its ring at its brightest
    const gold = light(0xffc24a),
      thin = { wait: light(0xffc857), next: light(0xffe9a8) },
      wide = { wait: glow(0.16), next: glow(0.34) },
      lamps = [-1, 1].map(() => {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 10), gold),
          halo = new THREE.Mesh(new THREE.SphereGeometry(2.1, 14, 10), glow(0.28));
        lamp.add(halo);
        group.add(lamp);
        return lamp;
      }),
      FX = SW.goldenFx && SW.goldenFx.rings ? SW.goldenFx : null, // (not on a page without Golden Hour)
      hoops = FX && FX.rings({ parent: group }),
      hoopOf = defs.map((d, i) => i).filter(i => rings[i]);
    if (hoops)
      hoops.set(
        hoopOf.map(i => {
          const { x, y, z, way, climb, r } = defs[i];
          return { x, y, z, nx: way.x, ny: climb, nz: way.z, r };
        })
      );
    // Ultra and Max turn light above white into glow, so there the rings and balls are as many times brighter (at 1 they look painted)
    const BRIGHT = 4,
      shiny = [gold, thin.wait, thin.next, wide.wait, wide.next, ...lamps.map(l => l.children[0].material)].map(m => [m, m.color.clone()]);
    let shown = -1,
      bright = 1;
    function shine(to) {
      bright = to;
      for (const [m, color] of shiny) m.color.copy(color).multiplyScalar(to);
    }
    function show() {
      shown = nextGate;
      rings.forEach((R, i) => {
        R.thin.visible = R.wide.visible = i >= shown;
        R.thin.material = i === shown ? thin.next : thin.wait;
        R.wide.material = i === shown ? wide.next : wide.wait;
      });
      if (hoops)
        hoopOf.forEach((i, k) => {
          if (i === shown - 1 && E.gates[i] && E.gates[i].state === 'hit') hoops.flash(k);
          else hoops.state(k, i < shown ? 'gone' : i === shown ? 'next' : 'wait');
        });
      const at = tops[shown];
      lamps.forEach((lamp, k) => {
        lamp.visible = !!at;
        if (at) lamp.position.copy(at[k]);
      });
    }
    api.add(group);
    api.onMode(m => (group.visible = m === 'race'));
    api.onUpdate(dt => {
      if (!group.visible) return;
      if (shown !== nextGate) show();
      const hdr = ['ultra', 'max'].includes(SW.gfx.level());
      if (bright !== (hdr ? BRIGHT : 1)) shine(hdr ? BRIGHT : 1);
      if (!hoops) return;
      FX.u.gain.value = hdr ? FX.tune.hdrGain : 1; // (as golden/fx/stage.js does)
      FX.frame(dt, api.camera, E.renderer);
      hoops.update(dt);
    });
  }

  /* ---------- 4. The sites ---------- */
  const lines = {},
    miles = m => (m / 1609.34).toFixed(1),
    feet = m => (Math.round(m / 0.3048 / 10) * 10).toLocaleString('en-US');
  for (const [key, C] of Object.entries(COURSES)) {
    const L = (lines[key] = lineOf(C)),
      off = laneOf(C, L),
      defs = gatesOf(C, L),
      end = L.pts[L.pts.length - 1],
      drop = G.height(C.start.x, C.start.z) - G.height(end.x, end.z),
      finish = { x: end.x, z: end.z, r: 60, name: 'FINISH' };
    SW.worlds[key] = SW.dolomites.world(key, {
      ...SW.dolomites.SITES.rodella, // (its hour of the day, its sky and the winds of its valleys)
      name: C.name,
      blurb: C.blurb,
      start: { ...C.start },
      lz: finish,
      front: [],
      still: true,
      keep: (x, z) => off(x, z) > LANE + 6 && Math.hypot(x - C.start.x, z - C.start.z) > 45,
      cars: (x, z) => off(x, z) > LANE + 6,
      build: api => draw(api, defs),
      more: {
        sub: `Speed race · ${miles(L.length)} mi · ${feet(drop)} ft down`,
        tag: 'DOLOMITES · SPEED RACE',
        only: ['race'],
        feature: 'speedRaces',
        gliders: ['t3', 'rx'],
        race: {
          name: `${C.name} race`,
          sub: `${defs.length} gates, ${miles(L.length)} miles`,
          help: 'The fastest time wins. Every stretch flown close to the ground or the rock takes seconds off, a missed gate adds 5. R starts again.',
          medals: C.medals
        },
        course: { version: 1 }, // (change it when a course changes: ghosts of the old one are forgotten, and bests start afresh)
        canopy: open(off, C.start, G.canopy),
        treeDensity: open(off, C.start, G.treeDensity),
        land: open(off, C.start, G.land),
        ...['landable', 'openField'].reduce((o, k) => ({ ...o, [k]: open(off, C.start, SW.worlds.rodella[k]) }), {}),
        gates: () => defs,
        corridorScale: 0, // (the lane is clear already, and the rings are over the trees)
        color: colorOf(off),
        lzAt: () => finish,
        lzM: (x, z) => Math.hypot(x - finish.x, z - finish.z) / finish.r
      }
    });
  }
  SW.dolomitesRaces = { COURSES, lines };
})();
