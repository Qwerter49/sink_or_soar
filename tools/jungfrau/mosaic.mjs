/* Joins the downloaded lidar tiles (fetch.mjs) into one height map of the whole square, 4 m a point, in tmp/jf/alti4m.u16. Step 2 of 3.
     node tools/jungfrau/mosaic.mjs            (needs `npm install geotiff@2` in tmp/jf/tool, which reads the tiles)
   The file: uint16, decimetres above the sea, rows from north to south, SIDE points to a row; point (c, r) lies at Swiss grid
   BOX.e0 + 2 + 4c, BOX.n1 - 2 - 4r (the middle of 2 x 2 lidar points). 0: no data (a tile that is not here yet).
   It also saves a shaded picture of it, tmp/jf/alti.png, to see that nothing is missing. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { BOX, RAW } from './frame.mjs';
import { writePng } from './png.mjs';

const { fromFile } = createRequire(path.join(RAW, 'tool', 'x.js'))('geotiff');
export const SIDE = (BOX.e1 - BOX.e0) / 4;

const out = new Uint16Array(SIDE * SIDE),
  folder = path.join(RAW, 'alti2m'),
  files = fs.readdirSync(folder).filter(f => f.endsWith('.tif'));
let n = 0,
  holes = 0;
for (const f of files) {
  const [ke, kn] = f.slice(0, -4).split('-').map(Number),
    image = await (await fromFile(path.join(folder, f))).getImage();
  if (image.getWidth() !== 500 || image.getHeight() !== 500) throw new Error(`${f}: not 500 x 500`);
  const [h] = await image.readRasters(),
    c0 = (ke * 1000 - BOX.e0) / 4,
    r0 = (BOX.n1 - (kn + 1) * 1000) / 4;
  for (let r = 0; r < 250; r++)
    for (let c = 0; c < 250; c++) {
      const i = r * 1000 + c * 2,
        a = h[i],
        b = h[i + 1],
        d = h[i + 500],
        e = h[i + 501];
      if (a < -1000 || b < -1000 || d < -1000 || e < -1000) holes++;
      else out[(r0 + r) * SIDE + c0 + c] = Math.round((a + b + d + e) * 2.5);
    }
  if (++n % 50 === 0) process.stdout.write(`\r${n} of ${files.length} tiles`);
}
fs.writeFileSync(path.join(RAW, 'alti4m.u16'), Buffer.from(out.buffer));
console.log(`\n${n} tiles joined, ${holes} points without data`);

// The picture: every 16 m, lit from the north-west, tinted by height
const K = 4,
  W = SIDE / K,
  rgb = new Uint8Array(W * W * 3),
  at = (c, r) => out[Math.min(SIDE - 1, Math.max(0, r)) * SIDE + Math.min(SIDE - 1, Math.max(0, c))] / 10;
for (let y = 0; y < W; y++)
  for (let x = 0; x < W; x++) {
    const c = x * K,
      r = y * K,
      h = at(c, r),
      gx = (at(c + K, r) - at(c - K, r)) / (8 * K),
      gy = (at(c, r + K) - at(c, r - K)) / (8 * K),
      light = Math.max(0, (1 + gx * 0.7 + gy * 0.7) / Math.sqrt(1 + gx * gx + gy * gy) / 1.4),
      t = Math.min(1, Math.max(0, (h - 500) / 3500)),
      i = (y * W + x) * 3;
    if (!h) continue;
    rgb[i] = 255 * light * (0.35 + 0.65 * t);
    rgb[i + 1] = 255 * light * (0.55 + 0.4 * t * t);
    rgb[i + 2] = 255 * light * (0.3 + 0.7 * t * t);
  }
writePng(path.join(RAW, 'alti.png'), W, W, rgb);
