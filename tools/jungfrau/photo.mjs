/* Joins the downloaded air photos (fetch.mjs photo) into one picture of the whole square, 4 m a point, in tmp/jf/photo4m.rgb. Step 1 of 2 for the
   picture that Max paints the Jungfrau map with; pack-photo.mjs is step 2.
     node tools/jungfrau/photo.mjs [part of parts]     (needs geotiff@2 in tmp/jf/tool, as mosaic.mjs; "0 4" .. "3 4" at once is four times as fast)
   The file: bytes r g b, rows from north to south, SIDE points to a row; point (c, r) covers 4 x 4 m from Swiss grid BOX.e0 + 4c, BOX.n1 - 4r. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { BOX, RAW } from './frame.mjs';

const { fromFile } = createRequire(path.join(process.env.JF_TOOL || path.join(RAW, 'tool'), 'x.js'))('geotiff'),
  SIDE = (BOX.e1 - BOX.e0) / 4,
  folder = path.join(RAW, 'photo2m'),
  [part, parts] = process.argv.slice(2).map(Number),
  files = fs.readdirSync(folder).filter((f, i) => f.endsWith('.tif') && (!parts || i % parts === part)),
  out = fs.openSync(path.join(RAW, 'photo4m.rgb'), fs.constants.O_RDWR | fs.constants.O_CREAT);
for (const f of files) {
  const [ke, kn] = f.slice(0, -4).split('-').map(Number),
    p = await (await (await fromFile(path.join(folder, f))).getImage()).readRGB(),
    c0 = (ke * 1000 - BOX.e0) / 4,
    r0 = (BOX.n1 - (kn + 1) * 1000) / 4,
    row = Buffer.alloc(250 * 3);
  for (let r = 0; r < 250; r++) {
    for (let c = 0; c < 250; c++)
      for (let k = 0; k < 3; k++) {
        const i = (r * 1000 + c * 2) * 3 + k;
        row[c * 3 + k] = (p[i] + p[i + 3] + p[i + 1500] + p[i + 1503] + 2) >> 2;
      }
    fs.writeSync(out, row, 0, row.length, ((r0 + r) * SIDE + c0) * 3);
  }
}
fs.closeSync(out);
console.log(files.length, 'photos joined');
