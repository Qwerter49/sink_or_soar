/* Makes the two pictures that Max paints the ground of the Jungfrau map with, from the joined air photos (photo.mjs):
     src/world/worlds/jungfrau-photo-fly.webp   the flying area, 4 m a point
     src/world/worlds/jungfrau-photo-all.webp   the whole square, 16 m a point
     node tools/jungfrau/pack-photo.mjs [--look]     (--look: only saves small PNGs in tmp/jf to look at)
   The game lights the ground with its own sun, so the photos' light has to go: they were taken on several mornings, with whole valley sides in
   shadow. Every LOW m the photo's mean colour is compared with the colour that kind of ground has in the sun (the median of the lighter half of
   its kind, from the land cover), and the photo is brought most of the way there (UP out of shadow, DOWN out of glare). What is smaller than that,
   ledges, gullies, trees, tracks, keeps its light and shade.
   Uses: frame.mjs, png.mjs. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import http from 'node:http';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { BOX, HALF, RAW, root } from './frame.mjs';
import { writePng } from './png.mjs';

const SIDE = (BOX.e1 - BOX.e0) / 4,
  K = 4, // points of the photo to a point of the light's map
  LOW = 4 * K, // m
  N = SIDE / K,
  UP = 0.86,
  DOWN = 0.4,
  FLY = { x0: -11520, z0: -8320, w: 5120, h: 4160 }, // the flying area: corner (m), points
  ALL = { x0: -HALF, z0: -HALF, w: (2 * HALF) / 16, h: (2 * HALF) / 16 },
  WATER = 6, // (jungfrau-cover-data.js)
  LAKES = -7500, // m: the two lakes lie north of this
  EDGE = 520; // m that the joined photo reaches past the square

const lin = new Float32Array(256).map((_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4)),
  srgb = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255,
  lum = (r, g, b) => 0.25 * r + 0.65 * g + 0.1 * b;
const photo = fs.readFileSync(path.join(RAW, 'photo4m.rgb'));

// The land cover, as the game has it
const box = vm.createContext({ window: {}, atob, console });
box.window = box;
vm.runInContext('var SW = (window.SW = {});', box);
for (const f of ['src/util/unpack.js', 'src/world/worlds/jungfrau-cover-data.js'])
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), box);
const cover = box.SW.jungfrauCover,
  kindAt = (x, z) => {
    const i = Math.min(cover.nx - 1, Math.max(0, Math.round((x - cover.x0) / cover.step))),
      j = Math.min(cover.nz - 1, Math.max(0, Math.round((z - cover.z0) / cover.step)));
    return cover.cells[j * cover.nx + i];
  };

// The mean colour every LOW m, and what it should be
const mean = [0, 1, 2].map(() => new Float32Array(N * N)),
  want = [0, 1, 2].map(() => new Float32Array(N * N)),
  kind = new Uint8Array(N * N);
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const at = j * N + i;
    for (let k = 0; k < 3; k++) {
      let s = 0;
      for (let b = 0; b < K; b++) for (let a = 0; a < K; a++) s += lin[photo[((j * K + b) * SIDE + i * K + a) * 3 + k]];
      mean[k][at] = s / (K * K);
    }
    const x = (i + 0.5) * LOW - HALF - EDGE,
      z = (j + 0.5) * LOW - HALF - EDGE;
    let q = kindAt(x, z);
    if (q === WATER && z > LAKES) for (let r = 60; q === WATER && r < 400; r += 60) q = kindAt(x + r, z); // (black shade on a wall, which the land cover takes for water: what lies beside it)
    kind[at] = q;
  }
const typical = [];
for (let k = 0; k < 7; k++) {
  const list = [];
  for (let i = 0; i < N * N; i += 7)
    if (kind[i] === k) list.push([mean[0][i], mean[1][i], mean[2][i], lum(mean[0][i], mean[1][i], mean[2][i])]);
  list.sort((a, b) => a[3] - b[3]);
  const from = list.slice(Math.floor(list.length * 0.62), Math.floor(list.length * 0.78));
  typical.push([0, 1, 2].map(q => from.reduce((s, c) => s + c[q], 0) / Math.max(1, from.length)));
}
console.log(
  'typical colours',
  typical.map(t => t.map(v => v.toFixed(3)).join(' '))
);
for (let i = 0; i < N * N; i++) for (let k = 0; k < 3; k++) want[k][i] = typical[kind[i]][k];
function blur(a, r) {
  const t = new Float32Array(N * N);
  for (const [from, to, dx, dy] of [
    [a, t, 1, 0],
    [t, a, 0, 1],
    [a, t, 1, 0],
    [t, a, 0, 1]
  ])
    // prettier-ignore
    for (let v = 0; v < N; v++) {
      const at = q => (dx ? v * N + q : q * N + v);
      let s = 0;
      for (let q = -r; q <= r; q++) s += from[at(Math.min(N - 1, Math.max(0, q)))];
      for (let q = 0; q < N; q++) {
        to[at(q)] = s / (2 * r + 1);
        s += from[at(Math.min(N - 1, q + r + 1))] - from[at(Math.max(0, q - r))];
      }
    }
}
for (const a of [...mean, ...want]) blur(a, 2);
const gain = [0, 1, 2].map(() => new Float32Array(N * N));
for (let i = 0; i < N * N; i++) {
  if (kind[i] === WATER) {
    gain[0][i] = gain[1][i] = gain[2][i] = 1;
    continue;
  }
  const L = lum(mean[0][i], mean[1][i], mean[2][i]) + 0.004,
    W = lum(want[0][i], want[1][i], want[2][i]) + 0.004,
    r = Math.min(7, W / L),
    g = r > 1 ? r ** UP : r ** DOWN,
    shade = Math.min(1, Math.max(0, (r - 1.4) / 1.6)); // how sure it is that this lies in shadow: then its blue goes too
  for (let k = 0; k < 3; k++) {
    const tint = (want[k][i] / W / (mean[k][i] / L + 0.02)) ** (0.75 * shade);
    gain[k][i] = g * Math.min(1.6, Math.max(0.5, tint));
  }
}
function render({ x0, z0, w, h }, step) {
  const out = new Uint8Array(w * h * 3),
    m = step / 4;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const c = (x0 + HALF + EDGE) / 4 + i * m,
        r = (z0 + HALF + EDGE) / 4 + j * m,
        gx = Math.min(N - 1.001, Math.max(0, (c + m / 2) / K - 0.5)),
        gz = Math.min(N - 1.001, Math.max(0, (r + m / 2) / K - 0.5)),
        a = gx | 0,
        b = gz | 0,
        u = gx - a,
        v = gz - b,
        at = b * N + a;
      for (let k = 0; k < 3; k++) {
        let s = 0;
        for (let q = 0; q < m; q++) for (let p = 0; p < m; p++) s += lin[photo[((r + q) * SIDE + c + p) * 3 + k]];
        const G = gain[k],
          g = (G[at] * (1 - u) + G[at + 1] * u) * (1 - v) + (G[at + N] * (1 - u) + G[at + N + 1] * u) * v;
        s = (s / (m * m)) * g;
        s = s > 0.7 ? 0.7 + 0.3 * (1 - Math.exp((0.7 - s) / 0.3)) : s; // (snow keeps its drawing)
        out[(j * w + i) * 3 + k] = srgb(s);
      }
    }
  return out;
}
const files = [
  ['jungfrau-photo-all', ALL, 16, 0.72],
  ['jungfrau-photo-fly', FLY, 4, 0.7]
];
for (const [name, area, step] of files) writePng(path.join(RAW, name + '.png'), area.w, area.h, render(area, step));
if (!process.argv.includes('--look')) for (const [name, , , quality] of files) await toWebp(name, quality);

/* Packs tmp/jf/<name>.png as WebP: a browser without a window does it, on an empty page and without the graphics card. */
async function toWebp(name, quality) {
  const exe = [process.env.BROWSER_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find(
      f => f && fs.existsSync(f)
    ),
    profile = fs.mkdtempSync(path.join(os.tmpdir(), 'jungfrau-pack-')),
    page = `<script>(async () => {
      const b = await createImageBitmap(await (await fetch('/png')).blob()), c = document.createElement('canvas');
      c.width = b.width; c.height = b.height; c.getContext('2d', { willReadFrequently: true }).drawImage(b, 0, 0);
      c.toBlob(f => fetch('/webp', { method: 'POST', body: f }), 'image/webp', ${quality}); })()</script>`;
  let browser = null;
  try {
    const bytes = await new Promise((done, fail) => {
      const server = http.createServer((q, a) => {
        if (q.url === '/png') return fs.createReadStream(path.join(RAW, name + '.png')).pipe(a);
        if (q.url !== '/webp') return a.writeHead(200, { 'Content-Type': 'text/html' }).end(q.url === '/' ? page : '');
        const parts = [];
        q.on('data', d => parts.push(d)).on('end', () => {
          a.end();
          server.close();
          done(Buffer.concat(parts));
        });
      });
      server.listen(0, '127.0.0.1', () => {
        const flags = ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + profile];
        browser = spawn(exe, [...flags, `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
        browser.once('error', fail);
      });
      setTimeout(() => fail(new Error('the browser took too long')), 90e3).unref();
    });
    fs.writeFileSync(path.join(root, 'src/world/worlds', name + '.webp'), bytes);
    console.log(name, (bytes.length / 1e6).toFixed(2), 'MB');
  } finally {
    if (browser) {
      const gone = new Promise(r => browser.once('exit', r));
      browser.kill();
      await gone;
    }
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
  }
}
