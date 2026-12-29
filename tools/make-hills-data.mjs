/* Makes src/world/worlds/open-data/hills-detail.js, the map data of the training hills (docs/TRAINING-HILLS.md): the ground from USGS lidar,
   the wide country round it, and tree heights and land cover taken over from the data the game has of that part of the valley.
     node tools/make-hills-data.mjs && node tools/pack-map-data.cjs src/world/worlds/open-data/hills-detail.js && node tools/make-site-cards.cjs
   Needs the internet (USGS 3D Elevation Program, no key). The file is written with raw grids; the second command packs them.

   The hills' own frame: metres from HOME, x to the east, z to the south (so -z is true north).
   To change it: NEAR and WIDE below give the boxes and the steps (m). A finer step near the hills costs download: 2 m is about 100 KB.
   Uses: src/util/unpack.js, open-data/cloudland-detail.js (tree heights), region-data.js (land cover). */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = 'src/world/worlds/open-data/hills-detail.js';
const HOME = { lat: 34.845893, lon: -85.509291 }, // the middle of the big field
  NEAR = { x0: -340, z0: -350, nx: 371, nz: 351, step: 2 },
  WIDE = { x0: -8000, z0: -8000, nx: 201, nz: 201, step: 80 },
  TREES = { x0: -344, z0: -352, nx: 47, nz: 45, step: 16 }, // tree heights
  COVER = { x0: -8000, z0: -8000, nx: 107, nz: 107, step: 150 }; // land cover
const RAD = Math.PI / 180,
  R = 6378137, // m: the radius of the web map's globe
  FLAT = Math.cos(HOME.lat * RAD); // metres on the ground for one metre on the web map

const homeX = HOME.lon * RAD * R,
  homeY = Math.log(Math.tan(Math.PI / 4 + (HOME.lat * RAD) / 2)) * R;
const lonLat = (x, z) => [(homeX + x / FLAT) / R / RAD, (2 * Math.atan(Math.exp((homeY - z / FLAT) / R)) - Math.PI / 2) / RAD];

// The heights (m) at the points of grid G, rows from north to south.
async function heights(G) {
  const half = G.step / 2, // (a picture's pixels are centred on the points)
    west = homeX + (G.x0 - half) / FLAT,
    north = homeY - (G.z0 - half) / FLAT,
    bbox = [west, north - (G.nz * G.step) / FLAT, west + (G.nx * G.step) / FLAT, north];
  const ask = new URLSearchParams({
    bbox,
    bboxSR: 3857,
    imageSR: 3857,
    size: `${G.nx},${G.nz}`,
    format: 'tiff',
    pixelType: 'F32',
    interpolation: 'RSP_BilinearInterpolation',
    compression: 'None',
    f: 'image'
  });
  for (let tries = 1; ; tries++) {
    const answer = await fetch(`https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?${ask}`);
    if (answer.ok) return readTiff(Buffer.from(await answer.arrayBuffer()), G);
    if (tries === 5) throw new Error(`USGS: ${answer.status}`);
    await new Promise(done => setTimeout(done, 3000)); // (it is often busy)
  }
}
// The numbers of an uncompressed 32-bit TIFF, in tiles or in strips.
function readTiff(b, G) {
  const little = b.toString('latin1', 0, 2) === 'II',
    u16 = o => (little ? b.readUInt16LE(o) : b.readUInt16BE(o)),
    u32 = o => (little ? b.readUInt32LE(o) : b.readUInt32BE(o)),
    f32 = o => (little ? b.readFloatLE(o) : b.readFloatBE(o));
  const tags = {},
    at = u32(4);
  for (let i = 0; i < u16(at); i++) {
    const e = at + 2 + i * 12,
      size = u16(e + 2) === 3 ? 2 : 4,
      n = u32(e + 4),
      from = n * size > 4 ? u32(e + 8) : e + 8;
    if ([3, 4].includes(u16(e + 2))) tags[u16(e)] = Array.from({ length: n }, (_, k) => (size === 2 ? u16 : u32)(from + k * size));
  }
  const [w, h] = [tags[256][0], tags[257][0]];
  if (w !== G.nx || h !== G.nz || (tags[259] || [1])[0] !== 1) throw new Error('Not the picture that was asked for');
  const out = new Float32Array(w * h),
    tiled = !!tags[322],
    tw = tiled ? tags[322][0] : w,
    th = tiled ? tags[323][0] : tags[278][0],
    across = Math.ceil(w / tw);
  tags[tiled ? 324 : 273].forEach((from, i) => {
    const x0 = (i % across) * tw,
      y0 = Math.floor(i / across) * th;
    for (let y = 0; y < th && y0 + y < h; y++)
      for (let x = 0; x < tw && x0 + x < w; x++) out[(y0 + y) * w + x0 + x] = f32(from + 4 * (y * tw + x));
  });
  if (out.some(v => !(v > 100 && v < 1000))) throw new Error('A height is missing');
  return out;
}

/* The game's own data of the valley, in Lookout's real frame: a = metres along compass 30, c along compass 120 from the launch brow. Its
   generators took a degree as 111,320 m both ways, so this does too (checked: tree edges then fall on those of the USGS air photo). */
function valley() {
  const page = vm.createContext({ SW: {}, atob, Uint8Array, Uint16Array, Int32Array, Math });
  page.window = page;
  for (const f of ['src/util/unpack.js', 'src/world/worlds/open-data/cloudland-detail.js', 'src/world/worlds/region-data.js'])
    vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), page, { filename: f });
  const { cloudlandDetail: T, regionData: L } = page.SW;
  const toValley = (x, z) => {
    const [lon, lat] = lonLat(x, z),
      n = (lat - 34.89604) * 111320,
      e = (lon + 85.44618) * 111320 * Math.cos(34.89604 * RAD);
    return [n * Math.cos(30 * RAD) + e * Math.sin(30 * RAD), n * Math.cos(120 * RAD) + e * Math.sin(120 * RAD)];
  };
  return {
    tree(x, z) {
      const [a, c] = toValley(x, z),
        fa = (a - T.a0) / T.step - 0.5,
        fc = (c - T.c0) / T.step - 0.5,
        i = Math.floor(fa),
        j = Math.floor(fc),
        cell = (di, dj) => T.chm[(j + dj) * T.na + i + di];
      const row = dj => cell(0, dj) + (cell(1, dj) - cell(0, dj)) * (fa - i);
      return Math.round(row(0) + (row(1) - row(0)) * (fc - j));
    },
    cover(x, z) {
      const [a, c] = toValley(x, z),
        k = Math.round((c - L.c0) / L.step) * L.na + Math.round((a - L.a0) / L.step);
      return (L.lc[k >> 2] >> ((k & 3) * 2)) & 3;
    }
  };
}

const each = (G, f) =>
  Array.from({ length: G.nx * G.nz }, (_, i) => f(G.x0 + (i % G.nx) * G.step, G.z0 + Math.floor(i / G.nx) * G.step, i));
const base64 = numbers => Buffer.from(numbers.buffer).toString('base64');
const box = ({ x0, z0, nx, nz, step }) => ({ x0, z0, nx, nz, step });

const [near, wide] = await Promise.all([heights(NEAR), heights(WIDE)]),
  V = valley();
const cover = new Uint8Array(Math.ceil((COVER.nx * COVER.nz) / 4));
each(COVER, (x, z, i) => (cover[i >> 2] |= V.cover(x, z) << ((i & 3) * 2)));
const data = {
  // near: 1/32 m steps, wide: whole metres. Both are read as 150 + v / k (ground() in hills-ground.js)
  near: { ...box(NEAR), k: 32, cells: { raw: base64(Uint16Array.from(near, v => Math.round((v - 150) * 32))), w: NEAR.nx, bytes: 2 } },
  wide: { ...box(WIDE), k: 1, cells: { raw: base64(Uint16Array.from(wide, v => Math.round(v - 150))), w: WIDE.nx, bytes: 2 } },
  trees: { ...box(TREES), cells: { raw: base64(Uint8Array.from(each(TREES, V.tree))), w: TREES.nx, bytes: 1 } },
  cover: { ...box(COVER), cells: { raw: base64(cover), w: COVER.nx, cover: 1 } }
};
const HEADER = `/* The training hills of Lookout Mountain Flight Park: map data. Made by tools/make-hills-data.mjs, which says how to make it again.
   The hills' own frame: metres from ${HOME.lat} N, ${-HOME.lon} W, x to the east, z to the south.
   near: ground height every ${NEAR.step} m, m = 150 + v / 32, from the USGS 3DEP 1 m lidar ground model (GA Statewide 2018 B18, public domain).
   wide: the same every ${WIDE.step} m for the country around, m = 150 + v (USGS 3DEP, public domain).
   trees: tree height every ${TREES.step} m, m = v / 5, from USGS 3DEP lidar (by way of cloudland-detail.js).
   cover: ESA WorldCover 2021, CC BY 4.0, every ${COVER.step} m, 2 bits a cell: 0 forest, 1 open, 2 built, 3 water (by way of region-data.js).
   Each grid is packed without loss by tools/pack-map-data.cjs and turned into a typed array by SW.unpack (src/util/unpack.js).
   Uses: util/util.js, util/unpack.js.
   Used by: world/worlds/hills-ground.js.
*/
`;
fs.writeFileSync(path.join(root, OUT), `${HEADER}SW.hillsDetail = SW.unpack(${JSON.stringify(data)});\n`);
console.log(`${OUT}: ${fs.statSync(path.join(root, OUT)).size} bytes, not packed yet`);
