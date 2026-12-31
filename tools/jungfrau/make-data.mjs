/* Makes the map data of the Jungfrau region (docs/JUNGFRAU.md) from the joined lidar heights (mosaic.mjs). Step 3 of 3.
     node tools/jungfrau/make-data.mjs && node tools/pack-map-data.cjs src/world/worlds/jungfrau-data.js src/world/worlds/jungfrau-fine-data.js
     node tools/make-site-cards.cjs        (records the new file sizes)
   It writes raw grids; the second command packs them.
     jungfrau-data.js       base: the whole square, a height every 40 m. Every device loads it.
     jungfrau-fine-data.js  fly: the flying area (from the Niederhorn and Interlaken's lakes to the head of the Lauterbrunnen valley, the
                            Eiger and Grindelwald), a height every 10 m. Computers only.
   The frame: frame.mjs. A stored value v is a height of OFF + v * unit metres above the sea.
   To change it: GRIDS below gives each grid's box, its step and how finely heights are stored. A finer step costs download: see the sizes
   that the pack command prints. */
import fs from 'node:fs';
import path from 'node:path';
import { BOX, HOME, HALF, RAW, root } from './frame.mjs';

const OFF = 400; // m: nothing in the square lies lower (the lakes are at 558 and 564 m)
const GRIDS = {
  // r: how far around a point the lidar is averaged, m, so that a coarse grid does not pick single rocks
  base: { file: 'jungfrau-data.js', x0: -HALF, z0: -HALF, nx: 1025, nz: 1025, step: 40, unit: 1, r: 40 },
  fly: { file: 'jungfrau-fine-data.js', x0: -16640, z0: -15360, nx: 2561, nz: 2369, step: 10, unit: 0.5, r: 9 }
};

const SIDE = (BOX.e1 - BOX.e0) / 4,
  bytes = fs.readFileSync(path.join(RAW, 'alti4m.u16')),
  M = new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2);

// The ground at (x, z) of the game's frame, m: the lidar within r metres, the nearer the more it counts. NaN where there is none.
function ground(x, z, r) {
  const c = (HOME.e + x - BOX.e0 - 2) / 4,
    q = (BOX.n1 - 2 - HOME.n + z) / 4,
    reach = Math.max(1, r / 4);
  let sum = 0,
    all = 0;
  for (let j = Math.ceil(q - reach); j <= q + reach; j++) {
    if (j < 0 || j >= SIDE) continue;
    const wz = 1 - Math.abs(j - q) / reach;
    for (let i = Math.ceil(c - reach); i <= c + reach; i++) {
      if (i < 0 || i >= SIDE) continue;
      const v = M[j * SIDE + i],
        w = wz * (1 - Math.abs(i - c) / reach);
      if (!v || w <= 0) continue;
      sum += w * v;
      all += w;
    }
  }
  return all ? sum / all / 10 : NaN;
}

function heights(G) {
  const cells = new Uint16Array(G.nx * G.nz);
  let none = 0;
  for (let j = 0; j < G.nz; j++)
    for (let i = 0; i < G.nx; i++) {
      const h = ground(G.x0 + i * G.step, G.z0 + j * G.step, G.r);
      if (h !== h) none++;
      else cells[j * G.nx + i] = Math.max(0, Math.round((h - OFF) / G.unit));
    }
  if (none) console.log(`  ${none} points without lidar (left at ${OFF} m)`);
  return { raw: Buffer.from(cells.buffer).toString('base64'), w: G.nx, bytes: 2 };
}

const HEAD = {
  'jungfrau-data.js': `/* The Jungfrau region, Bernese Oberland, Switzerland: map data. Made by tools/jungfrau/make-data.mjs, which says how to make it again.
   The frame: metres from the Swiss grid point 2,640,000 / 1,160,000 (Kleine Scheidegg), x to the east, z to the south.
   base: ground height every 40 m over the whole square of 41 km, m = off + v * unit.
   Source: swissALTI3D, the lidar ground model of the Federal Office of Topography swisstopo. ©swisstopo
   Each grid is packed without loss by tools/pack-map-data.cjs and turned into a typed array by SW.unpack (src/util/unpack.js).
   Uses: util/util.js, util/unpack.js.
   Used by: world/worlds/jungfrau-ground.js.
*/
SW.jungfrauData = SW.unpack(DATA);
`,
  'jungfrau-fine-data.js': `/* The Jungfrau region: the fine ground of the flying area. Made by tools/jungfrau/make-data.mjs, which says how to make it again.
   The frame: as in jungfrau-data.js.
   fly: ground height every 10 m from the Niederhorn and the Kiental in the west to Grindelwald, and from the Niederhorn's ridge and
   Lake Brienz in the north to the head of the Lauterbrunnen valley, m = off + v * unit. Phones do not load this file (src/world/world-files.js) and fly over the 40 m ground.
   Source: swissALTI3D, the lidar ground model of the Federal Office of Topography swisstopo. ©swisstopo
   Each grid is packed without loss by tools/pack-map-data.cjs and turned into a typed array by SW.unpack (src/util/unpack.js).
   Uses: util/util.js, util/unpack.js.
   Used by: world/worlds/jungfrau-ground.js.
*/
SW.jungfrauFine = SW.unpack(DATA);
`
};

const only = process.argv.slice(2),
  files = {};
for (const [name, G] of Object.entries(GRIDS)) {
  if (only.length && !only.includes(name)) continue;
  console.log(`${name}: ${G.nx} x ${G.nz} points, every ${G.step} m`);
  const { file, r, ...head } = G;
  (files[file] = files[file] || {})[name] = { ...head, off: OFF, cells: heights(G) };
}
for (const [file, data] of Object.entries(files)) {
  const out = path.join(root, 'src/world/worlds', file);
  fs.writeFileSync(
    out,
    HEAD[file].replace('DATA', () => JSON.stringify(data))
  );
  console.log(`${file}: ${fs.statSync(out).size} bytes, raw`);
}
