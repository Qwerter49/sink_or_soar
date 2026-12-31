/* Downloads the raw map data of the Jungfrau region (docs/JUNGFRAU.md) into tmp/jf/, which Git ignores. Step 1 of 2; make-data.mjs is step 2.
     node tools/jungfrau/fetch.mjs            the lidar ground, 2 m (swissALTI3D), one 1 km tile at a time: about 1,700 files, 2.1 GB
     node tools/jungfrau/fetch.mjs photo      the air photos, 2 m (SWISSIMAGE): the same tiles, about 1 GB
   Files that are here already are skipped, so it can be stopped and run again.
   Source: Federal Office of Topography swisstopo, free geodata (©swisstopo), found through its STAC catalogue (data.geo.admin.ch).
   The square: BOX in frame.mjs. Needs Node 18 or newer and the internet. */
import fs from 'node:fs';
import path from 'node:path';
import { BOX, RAW, lonLat } from './frame.mjs';

const KIND = process.argv[2] === 'photo' ? 'photo' : 'ground',
  SET = {
    ground: { collection: 'ch.swisstopo.swissalti3d', folder: 'alti2m', ends: '_2_2056_5728.tif' },
    photo: { collection: 'ch.swisstopo.swissimage-dop10', folder: 'photo2m', ends: '_2_2056.tif' }
  }[KIND],
  STAC = `https://data.geo.admin.ch/api/stac/v0.9/collections/${SET.collection}/items`,
  PARALLEL = 8;

const folder = path.join(RAW, SET.folder);
fs.mkdirSync(folder, { recursive: true });

async function json(url) {
  for (let tries = 1; ; tries++) {
    try {
      const answer = await fetch(url);
      if (answer.ok) return await answer.json();
      throw new Error(String(answer.status));
    } catch (e) {
      if (tries === 5) throw e;
      await new Promise(done => setTimeout(done, 2000 * tries));
    }
  }
}

// The newest file of every 1 km tile in the square: { '2635-1159': url }
async function list() {
  const cache = path.join(RAW, `${SET.folder}-list.json`);
  if (fs.existsSync(cache)) return JSON.parse(fs.readFileSync(cache, 'utf8'));
  const [w, s] = lonLat(BOX.e0, BOX.n0),
    [e, n] = lonLat(BOX.e1, BOX.n1),
    found = {};
  let url = `${STAC}?bbox=${[w - 0.01, s - 0.01, e + 0.01, n + 0.01].map(v => v.toFixed(4))}&limit=100`;
  for (let page = 1; url; page++) {
    const part = await json(url);
    for (const f of part.features) {
      const m = /_(\d{4})_(\d{4})-(\d{4})$/.exec(f.id);
      if (!m) continue;
      const [, year, ke, kn] = m;
      if (+ke * 1000 < BOX.e0 || +ke * 1000 >= BOX.e1 || +kn * 1000 < BOX.n0 || +kn * 1000 >= BOX.n1) continue;
      const asset = Object.values(f.assets).find(a => a.href.endsWith(SET.ends));
      if (asset && !(found[`${ke}-${kn}`] && found[`${ke}-${kn}`].year >= +year)) found[`${ke}-${kn}`] = { year: +year, url: asset.href };
    }
    url = (part.links.find(l => l.rel === 'next') || {}).href;
    process.stdout.write(`\rlisting: page ${page}, ${Object.keys(found).length} tiles`);
  }
  console.log();
  fs.writeFileSync(cache, JSON.stringify(found));
  return found;
}

const tiles = await list(),
  // The middle of the square first, so that work on the flying area can start before the rest is here
  mid = { e: (BOX.e0 + BOX.e1) / 2000, n: (BOX.n0 + BOX.n1) / 2000 },
  todo = Object.entries(tiles)
    .filter(([k]) => !fs.existsSync(path.join(folder, k + '.tif')))
    .sort(([a], [b]) => far(a) - far(b));
function far(k) {
  const [e, n] = k.split('-').map(Number);
  return Math.max(Math.abs(e + 0.5 - mid.e), Math.abs(n + 0.5 - mid.n));
}
console.log(`${Object.keys(tiles).length} tiles, ${todo.length} to fetch`);
let done = 0,
  bytes = 0;
const t0 = Date.now();
async function worker() {
  for (let job; (job = todo.shift());) {
    const [k, { url }] = job,
      file = path.join(folder, k + '.tif');
    for (let tries = 1; ; tries++) {
      try {
        const answer = await fetch(url);
        if (!answer.ok) throw new Error(String(answer.status));
        const data = Buffer.from(await answer.arrayBuffer());
        fs.writeFileSync(file + '.part', data);
        fs.renameSync(file + '.part', file);
        bytes += data.length;
        break;
      } catch (e) {
        if (tries === 5) {
          console.log(`\n${k}: ${e.message}, given up`);
          break;
        }
        await new Promise(next => setTimeout(next, 1500 * tries));
      }
    }
    if (++done % 20 === 0)
      process.stdout.write(
        `\r${done} fetched, ${(bytes / 1e6).toFixed(0)} MB, ${(bytes / 1e6 / ((Date.now() - t0) / 1000)).toFixed(1)} MB/s   `
      );
  }
}
await Promise.all(Array.from({ length: PARALLEL }, worker));
console.log(`\ndone: ${done} files, ${(bytes / 1e6).toFixed(0)} MB`);
