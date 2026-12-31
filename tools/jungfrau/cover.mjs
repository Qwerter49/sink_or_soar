/* The land cover of the Jungfrau map (docs/JUNGFRAU.md) from ESA WorldCover 2021 (10 m, CC BY 4.0): what stands where, a kind every 20 m.
     node tools/jungfrau/cover.mjs && node tools/pack-map-data.cjs src/world/worlds/jungfrau-cover-data.js
     node tools/make-site-cards.cjs        (records the new file size)
   Needs `npm install geotiff@2` in tmp/jf/tool. It reads only the part of WorldCover's 3 x 3 degree tile that the map needs, over the
   network, and keeps it in tmp/jf/worldcover.u8 (ignored by Git): delete that file to fetch it again.
   The kinds (KINDS, as the world reads them in worlds/jungfrau.js): 0 grass, 1 woods, 2 shrubs, 3 built, 4 bare, 5 snow and ice, 6 water.
   To change it: STEP (a finer grid costs download), KINDS (which WorldCover class becomes which kind). */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { HOME, HALF, RAW, root, lonLat } from './frame.mjs';

const { fromUrl } = createRequire(path.join(RAW, 'tool', 'x.js'))('geotiff');
const TILE = {
    url: 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N45E006_Map.tif',
    lon0: 6, // its west edge...
    lat1: 48, // ...and its north edge, degrees
    perDegree: 12000 // points
  },
  STEP = 20, // m
  N = (2 * HALF) / STEP + 1,
  // WorldCover's classes: 10 trees, 20 shrubs, 30 grass, 40 crops, 50 built, 60 bare or sparse, 70 snow and ice, 80 water, 90 wetland,
  // 100 moss and lichen
  KINDS = { 10: 1, 20: 2, 30: 0, 40: 0, 50: 3, 60: 4, 70: 5, 80: 6, 90: 0, 100: 4 };

// The corner points of the map in longitude and latitude, and the window of the tile that holds them, with a margin
const corners = [-HALF, HALF].flatMap(x => [-HALF, HALF].map(z => lonLat(HOME.e + x, HOME.n - z))),
  px = lon => (lon - TILE.lon0) * TILE.perDegree,
  py = lat => (TILE.lat1 - lat) * TILE.perDegree,
  win = [
    Math.floor(px(Math.min(...corners.map(c => c[0])))) - 4,
    Math.floor(py(Math.max(...corners.map(c => c[1])))) - 4,
    Math.ceil(px(Math.max(...corners.map(c => c[0])))) + 4,
    Math.ceil(py(Math.min(...corners.map(c => c[1])))) + 4
  ],
  w = win[2] - win[0],
  h = win[3] - win[1],
  kept = path.join(RAW, 'worldcover.u8');

let classes;
if (fs.existsSync(kept) && fs.statSync(kept).size === w * h) classes = new Uint8Array(fs.readFileSync(kept));
else {
  console.log(`fetching ${w} x ${h} points of WorldCover`);
  const image = await (await fromUrl(TILE.url)).getImage();
  classes = (await image.readRasters({ window: win, samples: [0] }))[0];
  fs.writeFileSync(kept, classes);
}

// The kind at each point of the map's grid: the most common class of the 3 x 3 WorldCover points round it (about 25 m).
const cells = new Uint8Array(N * N),
  seen = new Map();
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const [lon, lat] = lonLat(HOME.e - HALF + i * STEP, HOME.n + HALF - j * STEP),
      cx = Math.round(px(lon)) - win[0],
      cy = Math.round(py(lat)) - win[1],
      count = new Map();
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const c = classes[Math.min(h - 1, Math.max(0, cy + dy)) * w + Math.min(w - 1, Math.max(0, cx + dx))];
        count.set(c, (count.get(c) || 0) + (dx || dy ? 1 : 1.5)); // (the middle one decides a tie)
      }
    const most = [...count].sort((a, b) => b[1] - a[1])[0][0];
    seen.set(most, (seen.get(most) || 0) + 1);
    cells[j * N + i] = KINDS[most] ?? 0;
  }
console.log(
  'WorldCover classes, share of the map: ' +
    [...seen]
      .sort((a, b) => b[1] - a[1])
      .map(([c, n]) => `${c}: ${((100 * n) / (N * N)).toFixed(1)}%`)
      .join(', ')
);

const out = path.join(root, 'src/world/worlds/jungfrau-cover-data.js');
fs.writeFileSync(
  out,
  `/* The land cover of the Jungfrau map: SW.jungfrauCover.cells, the kind of ground every ${STEP} m (x0, z0: its corner; nx, nz: points; step: m).
   0 grass, 1 woods, 2 shrubs, 3 built, 4 bare, 5 snow and ice, 6 water.
   From ESA WorldCover 2021 v200 (10 m), CC BY 4.0, © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021)
   processed by ESA WorldCover consortium. Made by tools/jungfrau/cover.mjs (docs/JUNGFRAU.md).
   Uses: util/unpack.js. Used by: world/worlds/jungfrau.js. */
'use strict';
SW.jungfrauCover = SW.unpack(${JSON.stringify({ x0: -HALF, z0: -HALF, nx: N, nz: N, step: STEP, cells: { raw: Buffer.from(cells).toString('base64'), w: N, bytes: 1 } })});
`
);
console.log(`${path.relative(root, out)}: ${fs.statSync(out).size} bytes, raw`);
