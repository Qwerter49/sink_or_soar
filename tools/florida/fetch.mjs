/* Downloads the ground heights of the Florida map into tmp/fl (docs/FLORIDA.md). Step 1 of 4: then land.py, make-data.mjs, lakes.py.
     npm install geotiff@2   (in tmp/fl/tool, once), then   NODE_USE_ENV_PROXY=1 node tools/florida/fetch.mjs
   It skips what is there; delete a file to fetch it again.
     dem-<tile>.f32   ground heights every 40 m or so, from the USGS 1/3 arc-second model (made from lidar here): the parts of two tiles
     field.f32        ground heights every metre round the airfield, from the USGS 1 m lidar model FL Peninsular 2018 D18
   Each .f32 has a .json beside it that says which part of the world it holds. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { BOX, RAW, lonLat } from './frame.mjs';

const { fromUrl } = createRequire(path.join(RAW, 'tool', 'x.js'))('geotiff');
const S3 = 'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation';
const [W, N] = lonLat(BOX.x0 - 300, BOX.z0 - 300),
  [E, S] = lonLat(BOX.x1 + 300, BOX.z1 + 300);
const at = f => path.join(RAW, f),
  have = f => fs.existsSync(at(f)) && fs.statSync(at(f)).size > 1000;

// The part of a height tile inside [w, s, e, n] (in the tile's own units), from its overview nearest to `step` units a point
async function heights(url, name, [w, s, e, n], step) {
  if (have(`${name}.f32`)) return;
  const tiff = await fromUrl(url),
    full = await tiff.getImage(0),
    [x0, y0, x1, y1] = full.getBoundingBox();
  let image = full;
  for (let i = 1; i < (await tiff.getImageCount()); i++) {
    const im = await tiff.getImage(i);
    if ((x1 - x0) / im.getWidth() <= step * 1.3) image = im;
  }
  const iw = image.getWidth(),
    ih = image.getHeight(),
    px = (x1 - x0) / iw,
    py = (y1 - y0) / ih,
    win = [
      Math.max(0, Math.floor((w - x0) / px)),
      Math.max(0, Math.floor((y1 - n) / py)),
      Math.min(iw, Math.ceil((e - x0) / px)),
      Math.min(ih, Math.ceil((y1 - s) / py))
    ];
  const [cells] = await image.readRasters({ window: win });
  fs.writeFileSync(at(`${name}.f32`), Buffer.from(Float32Array.from(cells).buffer));
  // x, y: the middle of the first point; dx, dy: from one point to the next
  const head = { w: win[2] - win[0], h: win[3] - win[1], x: x0 + (win[0] + 0.5) * px, y: y1 - (win[1] + 0.5) * py, dx: px, dy: py };
  fs.writeFileSync(at(`${name}.json`), JSON.stringify(head));
  console.log(name, JSON.stringify(head));
}

const jobs = [];
for (const lon of [83, 82])
  jobs.push(heights(`${S3}/13/TIFF/current/n29w0${lon}/USGS_13_n29w0${lon}.tif`, `dem-n29w0${lon}`, [W, S, E, N], 40 / 111000));
// UTM zone 17 north, m: 1.4 km to each side of the airfield
jobs.push(
  heights(
    `${S3}/1m/Projects/FL_Peninsular_2018_D18/TIFF/USGS_1M_17_x41y316_FL_Peninsular_2018_D18.tif`,
    'field',
    [415750, 3155100, 418750, 3158100],
    1
  )
);
for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') console.error('FAILED', r.reason.message);
