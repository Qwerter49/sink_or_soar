/* Makes the map data of the Florida map (docs/FLORIDA.md) from what fetch.mjs downloaded. Step 2 of 2.
     node tools/florida/make-data.mjs && node tools/pack-map-data.cjs src/world/worlds/florida-data.js
     node tools/make-site-cards.cjs        (records the new file size)
   It writes raw grids and lines into one file; the second command packs the grids. With --pictures it also writes tmp/fl/cover.png (the land
   cover with the highways) and tmp/fl/relief.png (the ground round the airfield) to check by.
   Afterwards run tools/florida/lakes.py: it takes the guessed water out of the land cover again, as the lakes have outlines of their own.
   To change it: GRIDS (a finer step costs download), KINDS (which land cover class becomes which kind), ROADS (how many highways). */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { BOX, SIDE, RAW, root, lonLat, xz } from './frame.mjs';
import { writePng } from './png.mjs';

const { fromFile } = createRequire(path.join(RAW, 'tool', 'x.js'))('geotiff');
const GRIDS = {
  base: { x0: BOX.x0, z0: BOX.z0, n: 1025, step: 80, unit: 0.25 }, // the whole map
  field: { x0: -1200, z0: -1200, n: 601, step: 4, unit: 0.1 } // round the airfield
};
const COVER = { n: 2049, step: 40 };
/* The National Land Cover Database's classes as kinds: 0 pasture, 1 pine and oak woods, 2 cypress swamp, 3 marsh, 4 water, 5 crops and citrus,
   6 parks and gardens, 7 houses, 8 streets and roofs, 9 scrub and rough grass, 10 bare sand and pits. */
const KINDS = { 11: 4, 21: 6, 22: 7, 23: 8, 24: 8, 31: 10, 41: 1, 42: 1, 43: 1, 52: 9, 71: 9, 81: 0, 82: 5, 90: 2, 95: 3 };
// The database's own colours, which is how the server hands the classes out
const COLOURS = {
  11: [70, 107, 159], 21: [222, 197, 197], 22: [217, 146, 130], 23: [235, 0, 0], 24: [171, 0, 0], 31: [179, 172, 159], 41: [104, 171, 95],
  42: [28, 95, 44], 43: [181, 197, 143], 52: [204, 184, 121], 71: [223, 223, 194], 81: [220, 217, 57], 82: [171, 108, 40], 90: [184, 217, 235],
  95: [108, 159, 184]
}; // prettier-ignore
const ROADS = { motorway: 3, trunk: 2, primary: 1, secondary: 0 }; // kind -> how wide it is drawn (florida-roads.js)
const STRAIGHT = 9; // m: a road's points nearer than this to the line between their neighbours are left out

/* ---------- Heights ---------- */
const grid = name => {
  const b = fs.readFileSync(path.join(RAW, `${name}.f32`));
  return { ...JSON.parse(fs.readFileSync(path.join(RAW, `${name}.json`))), v: new Float32Array(b.buffer, b.byteOffset, b.length / 4) };
};
// The mean of the good points within r points of (px, py), or NaN
function mean(G, px, py, r) {
  let s = 0,
    n = 0;
  for (let j = Math.ceil(py - r); j <= py + r; j++)
    for (let i = Math.ceil(px - r); i <= px + r; i++) {
      if (i < 0 || j < 0 || i >= G.w || j >= G.h) continue;
      const v = G.v[j * G.w + i];
      if (v > -20 && v < 200) {
        s += v;
        n++;
      }
    }
  return n ? s / n : NaN;
}
const TILES = ['n29w082', 'n29w083', 'n28w082', 'n28w083'].map(t => grid(`dem-${t}`)),
  FIELD = grid('field');
function coarse(x, z) {
  const [lon, lat] = lonLat(x, z);
  for (const G of TILES) {
    const px = (lon - G.x) / G.dx,
      py = (G.y - lat) / G.dy;
    if (px < -1 || py < -1 || px > G.w || py > G.h) continue;
    const v = mean(G, px, py, 1.1);
    if (v === v) return v;
  }
  return NaN;
}
// Degrees to UTM zone 17 north, m (the usual series; good to a centimetre here)
function utm(lon, lat) {
  const a = 6378137, e2 = 0.00669438, k0 = 0.9996, ep = e2 / (1 - e2), f = (lat * Math.PI) / 180, A = (Math.cos(f) * (lon + 81) * Math.PI) / 180,
    N = a / Math.sqrt(1 - e2 * Math.sin(f) ** 2), T = Math.tan(f) ** 2, C = ep * Math.cos(f) ** 2,
    M = a * ((1 - e2 / 4 - (3 * e2 * e2) / 64) * f - ((3 * e2) / 8 + (3 * e2 * e2) / 32) * Math.sin(2 * f) + ((15 * e2 * e2) / 256) * Math.sin(4 * f)); // prettier-ignore
  return [500000 + k0 * N * (A + ((1 - T + C) * A ** 3) / 6), k0 * (M + N * Math.tan(f) * ((A * A) / 2 + ((5 - T + 9 * C) * A ** 4) / 24))];
}
function fine(x, z) {
  const [e, n] = utm(...lonLat(x, z));
  return mean(FIELD, e - FIELD.x, FIELD.y - n, 2);
}
function heights(name, at) {
  const G = GRIDS[name],
    cells = new Uint16Array(G.n * G.n);
  let none = 0,
    lo = 1e9,
    hi = -1e9;
  for (let j = 0; j < G.n; j++)
    for (let i = 0; i < G.n; i++) {
      const h = at(G.x0 + i * G.step, G.z0 + j * G.step);
      if (h !== h) {
        none++;
        continue;
      }
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
      cells[j * G.n + i] = Math.max(0, Math.round(h / G.unit));
    }
  console.log(`${name}: ${lo.toFixed(1)} to ${hi.toFixed(1)} m, ${none} points without data`);
  const { x0, z0, n, step, unit } = G;
  return { x0, z0, nx: n, nz: n, step, unit, cells: { raw: Buffer.from(cells.buffer).toString('base64'), w: n, bytes: 2 } };
}

/* ---------- Land cover ---------- */
const [W, N] = lonLat(BOX.x0 - 300, BOX.z0 - 300),
  [E, S] = lonLat(BOX.x1 + 300, BOX.z1 + 300),
  PIECE = 700,
  classes = new Uint8Array((4 * PIECE) ** 2);
for (let j = 0; j < 4; j++)
  for (let i = 0; i < 4; i++) {
    const image = await (await fromFile(path.join(RAW, `nlcd-${i}${j}.tif`))).getImage(),
      [v] = await image.readRasters(),
      map = image.fileDirectory.ColorMap,
      own = new Map(); // the picture's numbers -> classes
    const classOf = q => {
      if (!own.has(q)) {
        const rgb = map ? [0, 1, 2].map(c => map[q + (c * map.length) / 3] / 257) : [q, q, q],
          far = ([, c]) => Math.hypot(...c.map((x, k) => x - rgb[k])),
          best = Object.entries(COLOURS).sort((a, b) => far(a) - far(b))[0];
        if (far(best) > 12) console.log(`  colour ${rgb.map(Math.round)} read as class ${best[0]}`);
        own.set(q, +best[0]);
      }
      return own.get(q);
    };
    for (let y = 0; y < PIECE; y++)
      for (let x = 0; x < PIECE; x++) classes[(j * PIECE + y) * 4 * PIECE + i * PIECE + x] = classOf(v[y * PIECE + x]);
  }
const cover = new Uint8Array(COVER.n * COVER.n),
  share = {};
for (let j = 0; j < COVER.n; j++)
  for (let i = 0; i < COVER.n; i++) {
    const [lon, lat] = lonLat(BOX.x0 + i * COVER.step, BOX.z0 + j * COVER.step),
      px = Math.round(((lon - W) / (E - W)) * 4 * PIECE - 0.5),
      py = Math.round(((lat - N) / (S - N)) * 4 * PIECE - 0.5),
      count = {};
    // the most common kind of the 3 x 3 classes round the point; the middle one decides a tie
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const k = KINDS[classes[(py + dy) * 4 * PIECE + px + dx]] ?? 0;
        count[k] = (count[k] || 0) + (dx || dy ? 1 : 2.5);
      }
    const k = +Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
    cover[j * COVER.n + i] = k;
    share[k] = (share[k] || 0) + 1;
  }
console.log(
  'cover, % of the map by kind:',
  Object.entries(share)
    .map(([k, n]) => `${k}: ${((100 * n) / cover.length).toFixed(1)}`)
    .join(', ')
);

/* ---------- Highways ---------- */
// A line without the points that lie within STRAIGHT m of the line through the others (Douglas and Peucker)
function thin(P) {
  if (P.length < 3) return P;
  const [a, b] = [P[0], P[P.length - 1]],
    L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let far = 0,
    at = 0;
  for (let i = 1; i < P.length - 1; i++) {
    const d =
      L < 2
        ? Math.hypot(P[i][0] - a[0], P[i][1] - a[1])
        : Math.abs((P[i][0] - a[0]) * (b[1] - a[1]) - (P[i][1] - a[1]) * (b[0] - a[0])) / L;
    if (d > far) [far, at] = [d, i];
  }
  return far <= STRAIGHT ? [a, b] : [...thin(P.slice(0, at + 1)), ...thin(P.slice(at)).slice(1)];
}
const inBox = ([x, z]) => x > BOX.x0 && x < BOX.x1 && z > BOX.z0 && z < BOX.z1;
const byKind = {};
for (const w of JSON.parse(fs.readFileSync(path.join(RAW, 'roads.json'))).elements) {
  const P = w.geometry.map(g => xz(g.lon, g.lat)).filter(inBox);
  if (P.length > 1) (byKind[ROADS[w.tags.highway]] ||= []).push(P);
}
// Ways that go on from one another become one line
function join(list) {
  const key = p => p.map(Math.round).join(),
    from = new Map();
  for (const l of list) (from.get(key(l[0])) || from.set(key(l[0]), []).get(key(l[0]))).push(l);
  const used = new Set(),
    out = [];
  const follow = l => {
    used.add(l);
    const line = [...l];
    for (;;) {
      const next = (from.get(key(line[line.length - 1])) || []).find(q => !used.has(q));
      if (!next) return line;
      used.add(next);
      line.push(...next.slice(1));
    }
  };
  const ends = new Set(list.map(l => key(l[l.length - 1])));
  for (const l of list) if (!ends.has(key(l[0])) && !used.has(l)) out.push(follow(l));
  for (const l of list) if (!used.has(l)) out.push(follow(l));
  return out;
}
// Each line: [kind, x, z, then the steps to each next point], m
const roads = Object.entries(byKind).flatMap(([k, list]) =>
  join(list)
    .map(thin)
    .filter(l => l.length > 2 || Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]) > 60)
    .map(l => {
      const q = l.map(p => p.map(Math.round));
      return [+k, ...q[0], ...q.slice(1).flatMap((p, i) => [p[0] - q[i][0], p[1] - q[i][1]])];
    })
);
console.log(`highways: ${roads.length} lines, ${roads.reduce((n, l) => n + (l.length - 1) / 2, 0)} points`);

/* ---------- The file ---------- */
const data = {
  base: heights('base', coarse),
  field: heights('field', fine),
  cover: {
    x0: BOX.x0,
    z0: BOX.z0,
    nx: COVER.n,
    nz: COVER.n,
    step: COVER.step,
    cells: { raw: Buffer.from(cover).toString('base64'), w: COVER.n, bytes: 1 }
  }
};
const out = path.join(root, 'src/world/worlds/florida-data.js');
fs.writeFileSync(
  out,
  `/* Central Florida round the Green Swamp: map data. Made by tools/florida/make-data.mjs, which says how to make it again (docs/FLORIDA.md).
   The frame: metres from the middle of the airfield of Wilotree Park, Groveland, x to the east, z to the south.
   base: ground height every 80 m over the whole square of 82 km, m = v * unit. field: the same every 4 m round the airfield.
   cover: the kind of ground every 40 m (the kinds: worlds/florida.js, KIND). roads: highways, each [width kind, x, z, steps to the next points].
   Heights: USGS 3D Elevation Program (lidar), public domain. Cover: National Land Cover Database 2021, USGS, public domain.
   Highways: © OpenStreetMap contributors, ODbL 1.0 (open-data/LICENSE-DATA.md).
   Each grid is packed without loss by tools/pack-map-data.cjs and turned into a typed array by SW.unpack (src/util/unpack.js).
   Uses: util/unpack.js. Used by: world/worlds/florida.js. */
'use strict';
SW.floridaData = SW.unpack(${JSON.stringify(data)});
SW.floridaRoads = ${JSON.stringify(roads)};
`
);
console.log(`${path.relative(root, out)}: ${fs.statSync(out).size} bytes, raw`);

if (process.argv.includes('--pictures')) {
  const C = [[170, 176, 96], [70, 100, 52], [48, 74, 48], [112, 128, 76], [40, 70, 100], [120, 130, 60], [130, 150, 90], [170, 160, 140], [190, 185, 180], [150, 148, 90], [225, 215, 190]], // prettier-ignore
    n = COVER.n,
    rgb = new Uint8Array(n * n * 3);
  cover.forEach((k, i) => rgb.set(C[k], i * 3));
  for (const [kind, x, z, ...d] of roads) {
    let [px, pz] = [x, z];
    for (let i = 0; i < d.length; i += 2) {
      const L = Math.hypot(d[i], d[i + 1]);
      for (let s = 0; s <= L; s += 25) {
        const X = Math.round((px + (d[i] * s) / L - BOX.x0) / 40),
          Z = Math.round((pz + (d[i + 1] * s) / L - BOX.z0) / 40);
        rgb.set(kind > 1 ? [255, 90, 60] : [240, 240, 220], (Z * n + X) * 3);
      }
      px += d[i];
      pz += d[i + 1];
    }
  }
  const o = -BOX.z0 / 40,
    p = -BOX.x0 / 40;
  for (let i = -12; i <= 12; i++)
    for (const [a, b] of [
      [i, 0],
      [0, i]
    ])
      rgb.set([255, 0, 255], ((o + b) * n + p + a) * 3);
  writePng(path.join(RAW, 'cover.png'), n, n, rgb);
  const F = data.field, m = F.nx, v = new Uint16Array(Uint8Array.from(Buffer.from(F.cells.raw, 'base64')).buffer), r2 = new Uint8Array(m * m * 3); // prettier-ignore
  for (let j = 1; j < m - 1; j++)
    for (let i = 1; i < m - 1; i++) {
      const s = 128 + 6 * (v[j * m + i - 1] - v[j * m + i + 1] + v[(j - 1) * m + i] - v[(j + 1) * m + i]),
        h = (v[j * m + i] * F.unit - 25) * 6;
      r2.set(
        [s, s, (s + h) / 2].map(q => Math.max(0, Math.min(255, q))),
        (j * m + i) * 3
      );
    }
  writePng(path.join(RAW, 'relief.png'), m, m, r2);
}
