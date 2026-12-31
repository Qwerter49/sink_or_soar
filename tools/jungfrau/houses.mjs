/* Boils the real buildings of the Jungfrau map down to one small file: src/world/worlds/jungfrau-houses-data.js.
     node tools/jungfrau/houses.mjs --fetch    downloads them first (swissBUILDINGS3D 2.0 of swisstopo, open data, 29 MB) into tmp/jf/houses
     node tools/jungfrau/houses.mjs            reads what is there
   Each building of the source is a closed mesh with its real roof. Here it becomes the smallest rectangle round its footprint, the height of
   its eaves, how much its roof rises over them and the way the ridge runs: BYTES bytes. An L-shaped one is drawn as a rectangle of its area.
   Kept: buildings in AREA with a footprint over SMALL. A record: x, z (uint16, HALF_M steps from AREA's corner), half the size across the ridge and
   along it (uint8, 0.25 m), the ridge's turn (uint8, 1/256 of half a turn), wall height (uint8, 0.25 m), roof rise (6 bits, 0.4 m) and kind (2 bits: 0 a
   house, 1 a chapel or church, 2 an open roof or a tank).
   Uses: frame.mjs. */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { HOME, RAW, root, lonLat } from './frame.mjs';

const AREA = { x0: -17000, z0: -15400, x1: 9600, z1: 8800 }, // m, the game's frame: the flying area, from the Niederhorn and both lakes to the heads of the valleys
  SMALL = 20, // m2
  HALF_M = 0.5,
  BYTES = 9,
  folder = path.join(RAW, 'houses');

async function fetchAll() {
  fs.mkdirSync(folder, { recursive: true });
  const a = lonLat(HOME.e + AREA.x0, HOME.n - AREA.z1),
    b = lonLat(HOME.e + AREA.x1, HOME.n - AREA.z0);
  let url = `https://data.geo.admin.ch/api/stac/v1/collections/ch.swisstopo.swissbuildings3d_2/items?bbox=${[...a, ...b].map(v => v.toFixed(3))}&limit=100`;
  while (url) {
    const page = await (await fetch(url)).json();
    for (const { href } of page.features.flatMap(f => Object.values(f.assets)).filter(x => x.href.endsWith('dxf.zip'))) {
      const file = path.join(folder, path.basename(href));
      if (!fs.existsSync(file)) fs.writeFileSync(file, Buffer.from(await (await fetch(href)).arrayBuffer()));
    }
    url = (page.links.find(l => l.rel === 'next') || {}).href;
  }
}
// The files in a zip: [name, contents]
function* unzip(buf) {
  let end = buf.length - 22;
  while (buf.readUInt32LE(end) !== 0x06054b50) end--;
  let at = buf.readUInt32LE(end + 16);
  for (let n = buf.readUInt16LE(end + 10); n > 0; n--) {
    const size = buf.readUInt32LE(at + 20),
      nameLength = buf.readUInt16LE(at + 28),
      local = buf.readUInt32LE(at + 42),
      from = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28),
      raw = buf.subarray(from, from + size);
    yield [buf.toString('utf8', at + 46, at + 46 + nameLength), buf.readUInt16LE(at + 10) === 8 ? zlib.inflateRawSync(raw) : raw];
    at += 46 + nameLength + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
}
// The meshes of a DXF file: { layer, points: [[e, n, h]], faces: [[point numbers]] }
function* meshes(buf) {
  let at = 0,
    one = null,
    entity = '',
    g = {};
  const line = () => {
    let e = buf.indexOf(10, at);
    if (e < 0) e = buf.length;
    const s = buf.toString('latin1', at, e).trim();
    at = e + 1;
    return s;
  };
  while (at < buf.length) {
    const code = +line(),
      value = line();
    if (code !== 0) {
      if (!(code in g)) g[code] = value;
      continue;
    }
    if (entity === 'POLYLINE') one = { layer: g[8], points: [], faces: [] };
    else if (entity === 'VERTEX' && one) {
      if (+g[70] & 64) one.points.push([+g[10], +g[20], +g[30]]);
      else one.faces.push([71, 72, 73, 74].map(k => Math.abs(+(g[k] || 0)) - 1).filter(i => i >= 0));
    } else if (entity === 'SEQEND' && one) {
      yield one;
      one = null;
    }
    entity = value;
    g = {};
  }
}
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]),
    half = list => {
      const h = [];
      for (const q of list) {
        while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
        h.push(q);
      }
      h.pop();
      return h;
    };
  return [...half(p), ...half(p.reverse())];
}
function boil({ layer, points, faces }) {
  const P = points.map(([e, n, h]) => [e - HOME.e, HOME.n - n, h]),
    H = hull(P);
  if (H.length < 3) return null;
  let box = null;
  H.forEach((a, i) => {
    const b = H[(i + 1) % H.length],
      t = Math.atan2(b[1] - a[1], b[0] - a[0]),
      c = Math.cos(t),
      s = Math.sin(t),
      u = H.map(q => q[0] * c + q[1] * s),
      v = H.map(q => q[1] * c - q[0] * s),
      [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)],
      area = (u1 - u0) * (v1 - v0);
    if (!box || area < box.area)
      box = { area, t, w: u1 - u0, d: v1 - v0, x: ((u0 + u1) / 2) * c - ((v0 + v1) / 2) * s, z: ((u0 + u1) / 2) * s + ((v0 + v1) / 2) * c };
  });
  // The roof: the faces that look up. Its footprint is the building's; the lowest edge of its larger faces is the eaves
  let area = 0,
    rise = 0;
  const tops = [];
  for (const f of faces) {
    for (let k = 1; k + 1 < f.length; k++) {
      const [a, b, c] = [P[f[0]], P[f[k]], P[f[k + 1]]];
      if (!a || !b || !c) continue;
      const flat = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
      if (flat < 0.5) continue;
      const mid = (a[2] + b[2] + c[2]) / 3;
      tops.push({ flat, mid, tri: [a, b, c] });
    }
  }
  const low = Math.min(...P.map(p => p[2])),
    high = Math.max(...P.map(p => p[2])),
    roof = tops.filter(t => t.mid > low + 1.2);
  if (!roof.length) return null;
  area = roof.reduce((s, t) => s + t.flat, 0);
  // eaves and ridge: the heights under and over most of the roof's corners, by area
  const corners = roof.flatMap(t => t.tri.map(p => [p[2], t.flat])).sort((a, b) => a[0] - b[0]),
    all = corners.reduce((s, c) => s + c[1], 0),
    at = share => {
      let s = 0;
      for (const [h, w] of corners) if ((s += w) >= share * all) return h;
      return high;
    };
  const eaves = at(0.12),
    ridge = at(0.92);
  rise = ridge - eaves;
  // The way the ridge runs: across it the roof falls, so its slopes, weighed by size, are steep that way
  let su = 0,
    sv = 0;
  for (const { flat, tri } of roof) {
    const [a, b, c] = tri,
      nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
      nz = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
      l = 2 * flat;
    su += Math.abs(nx * Math.cos(box.t) + nz * Math.sin(box.t)) * (flat / l);
    sv += Math.abs(nz * Math.cos(box.t) - nx * Math.sin(box.t)) * (flat / l);
  }
  let { w, d, t } = box;
  const k = Math.sqrt(Math.min(1, area / box.area));
  if (rise < 0.6 ? w > d : sv > su) {
    [w, d] = [d, w]; // d: along the ridge
    t += Math.PI / 2;
  }
  // The game turns a building by rot about the upright axis: its own z axis then points along (sin rot, cos rot)
  const along = t + Math.PI / 2,
    rot = Math.atan2(Math.cos(along), Math.sin(along));
  return {
    x: box.x,
    z: box.z,
    w: w * k,
    d: d * k,
    rot: ((rot % Math.PI) + Math.PI) % Math.PI,
    wall: eaves - low,
    rise: rise < 0.6 ? 0 : rise,
    area,
    kind: /kapelle|sakral/i.test(layer) ? 1 : /offen|tank/i.test(layer) ? 2 : 0
  };
}

if (process.argv.includes('--fetch')) await fetchAll();
const list = [],
  layers = {},
  seen = new Set();
for (const f of fs.readdirSync(folder).filter(f => f.endsWith('.zip')))
  for (const [name, buf] of unzip(fs.readFileSync(path.join(folder, f)))) {
    if (!/\.dxf$/i.test(name)) continue;
    for (const m of meshes(buf)) {
      layers[m.layer] = (layers[m.layer] || 0) + 1;
      if (/unsichtbar|mauer|unterird|kamin/i.test(m.layer) || m.points.length < 4) continue;
      const b = boil(m);
      if (!b || b.area < SMALL || b.x < AREA.x0 || b.x > AREA.x1 || b.z < AREA.z0 || b.z > AREA.z1) continue;
      const key = Math.round(b.x) + ',' + Math.round(b.z);
      if (seen.has(key)) continue; // (a building on the seam of two sheets is in both)
      seen.add(key);
      list.push(b);
    }
  }
list.sort((a, b) => Math.floor(a.z / 500) - Math.floor(b.z / 500) || a.x - b.x);
const out = Buffer.alloc(list.length * BYTES),
  byte = v => Math.min(255, Math.max(0, Math.round(v)));
list.forEach((b, i) => {
  const o = i * BYTES;
  out.writeUInt16LE(Math.round((b.x - AREA.x0) / HALF_M), o);
  out.writeUInt16LE(Math.round((b.z - AREA.z0) / HALF_M), o + 2);
  out[o + 4] = byte(b.w / 2 / 0.25);
  out[o + 5] = byte(b.d / 2 / 0.25);
  out[o + 6] = Math.round((b.rot / Math.PI) * 256) & 255;
  out[o + 7] = byte(b.wall / 0.25);
  out[o + 8] = (byte(b.rise / 0.1) >> 2) | (b.kind << 6);
});
console.log(layers, list.length, 'buildings', out.length, 'bytes');
const q = (k, s) => list.map(b => b[k]).sort((a, b) => a - b)[Math.floor(list.length * s)];
for (const k of ['w', 'd', 'wall', 'rise', 'area'])
  console.log(k, [0.02, 0.1, 0.5, 0.9, 0.98, 0.999].map(s => q(k, s).toFixed(1)).join('  '));
fs.writeFileSync(
  path.join(root, 'src/world/worlds/jungfrau-houses-data.js'),
  `/* The real buildings of the Jungfrau map: where each stands, its size, its roof. Made by tools/jungfrau/houses.mjs (the record is described there)
   from swissBUILDINGS3D 2.0, © swisstopo. Only Max loads it (src/render/ultra/alps-towns.js). */
SW.jungfrauHouses = { x0: ${AREA.x0}, z0: ${AREA.z0}, step: ${HALF_M}, bytes: ${BYTES}, n: ${list.length}, b64: '${out.toString('base64')}' };
`
);
