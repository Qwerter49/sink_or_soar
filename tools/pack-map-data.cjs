/* Packs the map grids in src/world/worlds/*-data.js, lookout-hidem*.js and open-data/*-detail.js for a small download, without losing a bit.
     node tools/pack-map-data.cjs [file...]     (no files: all of them; then run tools/make-site-cards.cjs, which records the file sizes)
   To change a map: put a raw grid in the data file where the packed one was, and run this on the file. A raw grid is
     { "raw": base64, "w": cells to a row, "bytes": 1 or 2 }   heights, 2 = uint16 little-endian
     { "raw": base64, "w": cells to a row, "cover": 1 }        land cover, four 2-bit cells to a byte, lowest bits first
   Grids that are packed already are read back and packed again. To change the coder itself, turn them all into raw grids first
   (node tools/pack-map-data.cjs --raw), then change it here and in src/util/unpack.js, and pack them. Every grid is unpacked again and compared
   before a file is written.
   The encoder below asks the same questions in the same order as src/util/unpack.js, which explains the format: change them together. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const root = path.join(__dirname, '..');

/* ---------- The writer (the counterpart of the reader in unpack.js) ---------- */
function writer() {
  const odds = new Uint16Array(1 << 15).fill(32768),
    out = [];
  let low = 0, // start of the current interval: 32 bits and a carry
    range = 0x3fffffff,
    held = -1, // last byte, kept back because a carry can still change it (-1: none yet)
    full = 0; // how many 255s follow it, which a carry would turn into 0s
  function shift() {
    if (low < 0xff000000 || low >= 0x100000000) {
      const carry = low >= 0x100000000 ? 1 : 0;
      if (held >= 0) out.push(held + carry);
      for (; full; full--) out.push((255 + carry) & 255);
      held = Math.floor(low / 0x1000000) & 255;
    } else full++;
    low = (low % 0x1000000) * 256;
  }
  const refill = () => {
    while (range < 0x400000) {
      range *= 256;
      shift();
    }
  };
  return {
    write(c, answer) {
      const yes = (range >>> 15) * (odds[c] >>> 1);
      if (answer) range = yes;
      else {
        low += yes;
        range -= yes;
      }
      odds[c] += answer ? (65535 - odds[c]) >> 5 : -(odds[c] >> 5);
      refill();
    },
    writePlain(bits, number) {
      range >>>= bits;
      low += number * range;
      refill();
    },
    end() {
      for (let i = 0; i < 5; i++) shift();
      return Buffer.from(out).toString('base64');
    }
  };
}

/* ---------- Height grids ---------- */
// The grid with a margin: two rows above, two cells left and one right of each row (as heights() in unpack.js builds it).
function withMargin(values, w) {
  const row = w + 3,
    v = new Int32Array(row * (values.length / w + 2));
  for (let o = 0, i = 2 * row; o < values.length; i += row, o += w) {
    v[i] = v[i + 1] = o ? v[i + 2 - row] : 0;
    v.set(values.subarray(o, o + w), i + 2);
    v[i + 2 + w] = v[i + 1 + w];
  }
  return { v, row };
}
/* How much each of the five neighbours (N, NW, NE, WW, NN, each less W) should count, in 1/256, so that the guesses miss by as little as possible:
   least squares, repeated with large misses counting less, so that cliffs and forest edges don't spoil the fit for the rest. */
function fitWeights({ v, row }, w) {
  const near = [-row, -row - 1, -row + 1, -2, -2 * row],
    d = [0, 0, 0, 0, 0];
  let k = [0.5, 0, 0, 0, 0];
  for (let pass = 0; pass < 8; pass++) {
    const m = near.map((_, j) => near.map((__, l) => (j === l ? 1e-3 : 0)).concat(0)); // the equations: 5 rows, the right-hand side last
    for (let i = 3 * row; i < v.length; i += row)
      for (let c = i + 2; c < i + 2 + w; c++) {
        let guess = 0;
        for (let j = 0; j < 5; j++) guess += k[j] * (d[j] = v[c + near[j]] - v[c - 1]);
        const step = v[c] - v[c - 1],
          trust = pass ? 1 / Math.max(1, Math.abs(step - guess)) : 1;
        for (let j = 0; j < 5; j++) {
          for (let l = 0; l < 5; l++) m[j][l] += trust * d[j] * d[l];
          m[j][5] += trust * d[j] * step;
        }
      }
    for (let j = 0; j < 5; j++)
      for (let r = 0; r < 5; r++) {
        if (r === j) continue;
        const f = m[r][j] / m[j][j];
        for (let l = j; l < 6; l++) m[r][l] -= f * m[j][l];
      }
    k = m.map((r, j) => r[5] / r[j]);
  }
  return k.map(x => Math.round(x * 256));
}
const LENGTH = 0, // contexts and level(): see unpack.js
  DIGIT = 4000,
  EMPTY = 5000;
const bitLength = m => 32 - Math.clz32(m);
const level = size => {
  const v = Math.min(4095, size);
  return v < 4 ? v : Math.min(47, 4 * (bitLength(v) - 2) + ((v >> (bitLength(v) - 3)) & 3));
};
function encodeHeights({ v, row }, w, k, max, empty) {
  const { write, writePlain, end } = writer(),
    miss = new Int32Array(v.length);
  for (let i = 2 * row; i < v.length; i += row)
    for (let c = i + 2; c < i + 2 + w; c++) {
      const [W, N, NW, NE, WW, NN] = [-1, -row, -row - 1, -row + 1, -2, -2 * row].map(o => v[c + o]);
      const sum = k[0] * (N - W) + k[1] * (NW - W) + k[2] * (NE - W) + k[3] * (WW - W) + k[4] * (NN - W);
      const guess = Math.max(0, Math.min(max, W + ((sum + 128) >> 8))),
        zeros = (W ? 0 : 1) + (N ? 0 : 2);
      if (empty) {
        const around = zeros + (NW ? 0 : 4) + (NE ? 0 : 8) + (WW ? 0 : 16) + (NN ? 0 : 32);
        write(EMPTY + 16 * around + Math.min(guess >> 3, 15), v[c] ? 0 : 1);
        if (!v[c]) {
          miss[c] = guess;
          continue;
        }
      }
      const size = level(2 * (miss[c - 1] + miss[c - row]) + miss[c - row - 1] + miss[c - row + 1]),
        m = Math.abs(v[c] - guess),
        length = bitLength(m),
        longerThan = j => write(LENGTH + 20 * (4 * size + zeros) + j, length > j ? 1 : 0),
        expected = size < 8 ? 0 : Math.min(12, (size - 4) >> 2);
      longerThan(expected);
      if (length > expected) for (let j = expected + 1; j < 17 && j <= length; j++) longerThan(j);
      else for (let j = expected - 1; j >= 0 && j >= length - 1; j--) longerThan(j);
      const digits = Math.max(length - 2, 0);
      if (length > 1) write(DIGIT + 20 * (size >> 3) + length, (m >> digits) & 1);
      if (length) writePlain(digits + 1, 2 * (m & ((1 << digits) - 1)) + (v[c] < guess ? 1 : 0));
      miss[c] = m;
    }
  return end();
}
function packHeights(data, w, bytes) {
  const raw = bytes === 2 ? new Uint16Array(Uint8Array.from(data).buffer) : data,
    commonStep = raw.reduce((a, b) => {
      while (b) [a, b] = [b, a % b];
      return a;
    }, 0),
    step = commonStep || 1,
    values = raw.map(x => x / step),
    max = values.reduce((a, b) => Math.max(a, b), 0),
    grid = withMargin(values, w),
    k = fitWeights(grid, w),
    [plain, empty] = [0, 1].map(e => encodeHeights(grid, w, k, max, e));
  const head = { w, n: raw.length, bytes, step, max, k };
  return empty.length < plain.length ? { $z: empty, ...head, empty: 1 } : { $z: plain, ...head };
}

/* ---------- Land cover ---------- */
function packCover(data, w) {
  const { write, end } = writer(),
    cell = new Uint8Array(4 * data.length + 2 * w);
  for (let o = 0, c = 2 * w; o < 4 * data.length; o++, c++) {
    cell[c] = (data[o >> 2] >> (2 * (o & 3))) & 3;
    const near =
      cell[c - 1] | (cell[c - w] << 2) | (cell[c - w + 1] << 4) | (cell[c - 2] << 6) | (cell[c - 2 * w] << 8) | (cell[c - w - 1] << 10);
    write(4 * near, cell[c] >> 1);
    write(4 * near + 1 + (cell[c] >> 1), cell[c] & 1);
  }
  return { $z: end(), w, n: data.length, cover: 1 };
}

/* ---------- The files ---------- */
const page = vm.createContext({ atob, SW: {} });
vm.runInContext(fs.readFileSync(path.join(root, 'src/util/unpack.js'), 'utf8'), page);
const unpackField = field => {
  const grid = page.SW.unpack({ field: { ...field } }).field;
  return Buffer.from(grid.buffer, grid.byteOffset, grid.byteLength);
};
// A grid of a data file, raw or packed, as { raw, w, bytes } or { raw, w, cover }.
const toRaw = field =>
  field.raw ? field : { raw: unpackField(field).toString('base64'), w: field.w, ...(field.cover ? { cover: 1 } : { bytes: field.bytes }) };
function pack(field) {
  const { raw, w, bytes, cover } = toRaw(field),
    data = Buffer.from(raw, 'base64'),
    packed = cover ? packCover(data, w) : packHeights(data, w, bytes);
  if (!unpackField(packed).equals(data)) throw new Error('unpacks to something else');
  return packed;
}
function changeFields(o, change) {
  for (const [key, field] of Object.entries(o))
    if (field && typeof field === 'object' && !Array.isArray(field)) {
      if (field.raw || field.$z) o[key] = change(field);
      else changeFields(field, change);
    }
  return o;
}
const isDataFile = f => /(-data|-detail|-hidem2?)\.js$/.test(f);
const worlds = path.join(root, 'src/world/worlds'),
  args = process.argv.slice(2),
  named = args.filter(a => a !== '--raw'),
  files = named.length
    ? named
    : fs
        .readdirSync(worlds, { recursive: true })
        .filter(isDataFile)
        .map(f => path.join(worlds, f));
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8'),
    found = /SW\.unpack\((\{.*\})\);/s.exec(text);
  const data = changeFields(JSON.parse(found[1]), args.includes('--raw') ? toRaw : pack),
    result = text.replace(found[1], () => JSON.stringify(data));
  fs.writeFileSync(file, result);
  console.log(`${path.relative(root, path.resolve(file))}: ${text.length} -> ${result.length} bytes`);
}
