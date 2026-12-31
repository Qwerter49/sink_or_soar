/* Finds the rivers of the Jungfrau map in its own ground and writes them to src/world/worlds/jungfrau-rivers-data.js.
     node tools/jungfrau/rivers.mjs
   The fine ground (jungfrau-fine-data.js, 10 m) is filled up to where every point drains off its edge (hollows of the lidar model would swallow
   the water otherwise); each point passes its rain on to the neighbour it drains to; where more than LEAST km2 come together there is a river. Its
   width follows from that area. Left out: ice (over ICE m), and walls, where it is a waterfall (over WALL rise over run).
   Out: lines of { w: width, m; steep: 0..1, how much white water; p: [x, z, x, z, ...], m, downstream }.
   Uses: the map's own data files, util.js and unpack.js. Read by: render/ultra/alps-water.js (Max only). */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { root } from './frame.mjs';

const LEAST = 7,
  ICE = 2300,
  WALL = 0.7,
  SPACE = 3, // points of the ground between two of a line
  LONG = 24, // points of a line at most: its width and its white water are one number each
  page = { console, atob, document: {}, location: { search: '' }, navigator: {} };
page.window = page.self = page;
vm.createContext(page);
for (const f of ['src/util/util.js', 'src/util/unpack.js', 'src/world/worlds/jungfrau-fine-data.js'])
  vm.runInContext(
    (f.endsWith('util.js') ? 'var SW = window.SW = window.SW || {};\n' : '') + fs.readFileSync(path.join(root, f), 'utf8'),
    page,
    { filename: f }
  );
const G = vm.runInContext('SW.jungfrauFine.fly', page),
  { nx, nz, step } = G,
  size = nx * nz,
  h = Float32Array.from(G.cells, v => G.off + v * G.unit),
  AROUND = [1, -1, nx, -nx, nx + 1, nx - 1, 1 - nx, -nx - 1];

// From the edge inward, lowest first: each point drains to the one it was reached from.
const to = new Int32Array(size).fill(-2),
  order = new Int32Array(size),
  heap = [],
  key = new Float32Array(size);
let count = 0;
const push = i => {
    let k = heap.push(i) - 1;
    while (k) {
      const up = (k - 1) >> 1;
      if (key[heap[up]] <= key[i]) break;
      heap[k] = heap[up];
      k = up;
    }
    heap[k] = i;
  },
  pop = () => {
    const top = heap[0],
      last = heap.pop();
    if (heap.length) {
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && key[heap[c + 1]] < key[heap[c]]) c++;
        if (key[heap[c]] >= key[last]) break;
        heap[k] = heap[c];
        k = c;
      }
      heap[k] = last;
    }
    return top;
  };
for (let i = 0; i < size; i++) {
  const x = i % nx,
    z = (i / nx) | 0;
  if (x && z && x < nx - 1 && z < nz - 1) continue;
  to[i] = -1;
  key[i] = h[i];
  push(i);
}
while (heap.length) {
  const i = pop(),
    x = i % nx,
    z = (i / nx) | 0;
  order[count++] = i;
  for (const d of AROUND) {
    const j = i + d,
      jx = j % nx;
    if (j < 0 || j >= size || Math.abs(jx - x) > 1 || Math.abs(((j / nx) | 0) - z) > 1 || to[j] !== -2) continue;
    to[j] = i;
    key[j] = Math.max(h[j], key[i] + 1e-3);
    push(j);
  }
}
const area = new Float32Array(size).fill((step * step) / 1e6); // km2
for (let k = count - 1; k >= 0; k--) if (to[order[k]] >= 0) area[to[order[k]]] += area[order[k]];

// From each spring of a river down to where it joins one that is written already
const river = i => area[i] >= LEAST,
  fed = new Uint8Array(size),
  written = new Uint8Array(size),
  lines = [];
for (let i = 0; i < size; i++) if (river(i) && to[i] >= 0) fed[to[i]] = 1;
const springs = [];
for (let i = 0; i < size; i++) if (river(i) && !fed[i]) springs.push(i);
const lengthOf = i => {
  let n = 0;
  for (; i >= 0; i = to[i]) n++;
  return n;
};
springs.sort((a, b) => lengthOf(b) - lengthOf(a));
for (const s of springs) {
  const way = [];
  for (let i = s; i >= 0; i = to[i]) {
    way.push(i);
    if (written[i]) break;
    written[i] = 1;
  }
  let xs = way.map(i => G.x0 + (i % nx) * step),
    zs = way.map(i => G.z0 + ((i / nx) | 0) * step);
  const calm = a => a.map((v, k) => (k && k < a.length - 1 ? (a[k - 1] + 2 * v + a[k + 1]) / 4 : v));
  for (let n = 0; n < 6; n++) [xs, zs] = [calm(xs), calm(zs)]; // (out of the stairs of the grid)
  let line = [];
  const close = () => {
    if (line.length > 1) {
      const a = line[0],
        b = line[line.length - 1],
        run = Math.max(1, (b - a) * step),
        fall = (h[way[a]] - h[way[b]]) / run,
        w = 2 * area[way[(a + b) >> 1]] ** 0.38;
      lines.push({
        w: +w.toFixed(1),
        steep: +Math.min(1, Math.max(0, fall / 0.16)).toFixed(2),
        p: line.flatMap(k => [Math.round(xs[k]), Math.round(zs[k])])
      });
    }
  };
  for (let k = 0; k < way.length; k += SPACE) {
    const next = Math.min(way.length - 1, k + SPACE),
      wall = (h[way[k]] - h[way[next]]) / Math.max(step, (next - k) * step) > WALL;
    if (h[way[k]] > ICE || wall) {
      close();
      line = [];
      continue;
    }
    line.push(k);
    if (line.length >= LONG) {
      close();
      line = [k];
    }
  }
  close();
}
const text = `/* The Jungfrau region: its rivers, for Max graphics only. Made by tools/jungfrau/rivers.mjs, which says how to make it again.
   lines: { w: width, m; steep: how much white water, 0..1; p: x, z, x, z ... m in the game's frame, downstream }.
   Worked out from swissALTI3D, the lidar ground model of the Federal Office of Topography swisstopo. ©swisstopo
   Used by: render/ultra/alps-water.js. */
SW.jungfrauRivers = { lines: ${JSON.stringify(lines).replace(/"/g, '')} };
`;
fs.writeFileSync(path.join(root, 'src/world/worlds/jungfrau-rivers-data.js'), text);
console.log(
  `${lines.length} lines, ${Math.round((lines.reduce((s, l) => s + l.p.length / 2, 0) * SPACE * step) / 1000)} km, ${Math.round(text.length / 1024)} KB`
);
for (const l of lines.slice(0, 3)) console.log(JSON.stringify(l).slice(0, 160));
