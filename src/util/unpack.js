/* Unpacks the map grids in src/world/worlds/*-data.js, lookout-hidem*.js and open-data/*-detail.js, straight into typed arrays.
   SW.unpack(obj) runs once as each data file loads and replaces every packed field in place. tools/pack-map-data.cjs writes them; it holds the
   matching encoder, so change the two together and run it again (it compares every value with the source).

   Height grids  { $z, w, n, bytes, step, max, k, empty }  become a Uint8Array (bytes 1) or Uint16Array (bytes 2) of n values, w to a row.
     Each value is guessed from five neighbours already read (k: how much each one counts, in 1/256), and only the miss is stored.
     step: every value is a multiple of it. max: the largest value / step. empty: 1 when a "this cell is 0" answer comes first (tree heights).
   Land cover    { $z, w, n, cover: 1 }  becomes a Uint8Array of n bytes, four 2-bit cells in each (lowest bits first), w cells to a row.
   $z is base64 of an arithmetic code: a chain of yes/no answers, each taking less room the better it was expected. How expected it is comes from
   the answers given before in the same surroundings ("context"), which the reader learns as it goes. Whole numbers only, so every
   device reads the same map.
   Uses: util/util.js. Used by: the data files above, util/away.js (in a worker).
*/
(function () {
  'use strict';
  // All that unpacking needs. Nothing in here may use anything outside it: util/away.js gives its text to a worker.
  function unpacker() {
    const { min, clz32 } = Math;
    function base64Bytes(text) {
      const chars = atob(text),
        bytes = new Uint8Array(chars.length);
      for (let i = 0; i < bytes.length; i++) bytes[i] = chars.charCodeAt(i);
      return bytes;
    }

    /* ---------- The reader ---------- */
    const odds = new Uint16Array(1 << 15); // odds[c]: how likely "yes" is in context c, of 65536
    let source, // the packed bytes
      at, // next byte
      range, // size of the current interval, kept under 2^30 so that it stays a fast small integer
      code; // where the stored number lies in it
    function start(text) {
      source = base64Bytes(text);
      odds.fill(32768);
      range = 0x3fffffff;
      code = (source[0] << 24) | (source[1] << 16) | (source[2] << 8) | source[3];
      at = 4;
    }
    function refill() {
      while (range < 0x400000) {
        range <<= 8;
        code = (code << 8) | source[at++];
      }
    }
    // The next answer (1 or 0) in context c, whose odds then move 1/32 of the way to the answer.
    function read(c) {
      const chance = odds[c],
        yes = (range >>> 15) * (chance >>> 1);
      if (code < yes) {
        range = yes;
        odds[c] = chance + ((65535 - chance) >> 5);
        if (range < 0x400000) refill();
        return 1;
      }
      range -= yes;
      code -= yes;
      odds[c] = chance - (chance >> 5);
      if (range < 0x400000) refill();
      return 0;
    }
    // A number of so many bits (up to 15) with no expectation.
    function readPlain(bits) {
      range >>>= bits;
      const number = (code / range) | 0;
      code -= number * range;
      refill();
      return number;
    }

    /* ---------- Height grids ---------- */
    // Where each kind of question keeps its odds. A miss's length is its number of binary digits, 0 to 17.
    const LENGTH = 0, // "is it longer than j digits", by the size of the misses around (48 levels) and which of W and N are 0 (4), x 20
      DIGIT = 4000, // the second digit, by size and length (6 x 20)
      EMPTY = 5000; // "is the cell 0", by which of six neighbours are 0 (64) and by the guess (16)
    // level[v]: a size from 0 to 47 for v up to 4095, four levels to each doubling.
    const level = new Uint8Array(4096);
    for (let v = 0; v < 4096; v++) {
      const digits = 32 - clz32(v);
      level[v] = v < 4 ? v : min(47, 4 * (digits - 2) + ((v >> (digits - 3)) & 3));
    }

    // The length of a miss: starts at the length expected from the misses around and asks up or down from there.
    function readLength(size, c) {
      let length = size < 8 ? 0 : min(12, (size - 4) >> 2);
      if (read(c + length)) {
        do length++;
        while (length < 17 && read(c + length));
      } else while (length && !read(c + length - 1)) length--;
      return length;
    }
    // The grid's values with a margin around (two rows above, two cells left, one right), so that its edges need no special case.
    function readCells(v, row, max, k, empty) {
      const miss = new Int32Array(v.length); // sizes of the misses
      const [kN, kNW, kNE, kWW, kNN] = k;
      for (let i = 2 * row; i < v.length; i += row) {
        v[i] = v[i + 1] = v[i + 2 - row];
        const end = i + row - 1;
        for (let c = i + 2; c < end; c++) {
          const W = v[c - 1],
            N = v[c - row],
            NW = v[c - row - 1],
            NE = v[c - row + 1],
            WW = v[c - 2],
            NN = v[c - 2 * row];
          let guess = W + ((kN * (N - W) + kNW * (NW - W) + kNE * (NE - W) + kWW * (WW - W) + kNN * (NN - W) + 128) >> 8);
          guess = guess < 0 ? 0 : guess > max ? max : guess;
          const zeros = ((W - 1) >>> 31) | (((N - 1) >>> 31) << 1); // (v - 1) >>> 31: 1 for 0, 0 for more
          if (empty) {
            const around =
              zeros | (((NW - 1) >>> 31) << 2) | (((NE - 1) >>> 31) << 3) | (((WW - 1) >>> 31) << 4) | (((NN - 1) >>> 31) << 5);
            if (read(EMPTY + 16 * around + min(guess >> 3, 15))) {
              miss[c] = guess;
              continue;
            }
          }
          const size = level[min(4095, 2 * (miss[c - 1] + miss[c - row]) + miss[c - row - 1] + miss[c - row + 1])],
            length = readLength(size, LENGTH + 20 * (4 * size + zeros));
          if (!length) {
            v[c] = guess;
            continue;
          }
          // The first digit is always 1, the second has its own odds, the rest and the sign are plain.
          const digits = length > 2 ? length - 2 : 0,
            top = length > 1 ? 2 + read(DIGIT + 20 * (size >> 3) + length) : 1,
            rest = readPlain(digits + 1),
            m = (top << digits) | (rest >> 1),
            sign = -(rest & 1); // 0 or -1
          miss[c] = m;
          v[c] = guess + ((m ^ sign) - sign); // guess + m or guess - m
        }
        v[end] = v[end - 1];
      }
    }
    function heights({ $z, w, n, bytes, step, max, k, empty }) {
      const row = w + 3,
        v = new Int32Array(row * (n / w + 2)),
        out = bytes === 2 ? new Uint16Array(n) : new Uint8Array(n);
      start($z);
      readCells(v, row, max, k, empty === 1);
      for (let o = 0, i = 2 * row + 2; o < n; i += row) for (let c = 0; c < w; c++) out[o++] = v[i + c] * step;
      return out;
    }

    // Each cell is two answers (high bit, low bit), with odds by six cells around it.
    function landCover({ $z, w, n }) {
      start($z);
      const out = new Uint8Array(n),
        cell = new Uint8Array(4 * n + 2 * w), // two empty rows first
        cells = 4 * n + 2 * w;
      for (let c = 2 * w; c < cells; c++) {
        const near =
            cell[c - 1] |
            (cell[c - w] << 2) |
            (cell[c - w + 1] << 4) |
            (cell[c - 2] << 6) |
            (cell[c - 2 * w] << 8) |
            (cell[c - w - 1] << 10),
          high = read(4 * near),
          low = read(4 * near + 1 + high),
          o = c - 2 * w;
        cell[c] = 2 * high + low;
        out[o >> 2] |= cell[c] << (2 * (o & 3));
      }
      return out;
    }

    return function unpack(o) {
      for (const [key, field] of Object.entries(o)) {
        if (!field || typeof field !== 'object' || Array.isArray(field)) continue; // (plain numbers and lists stay as they are)
        if (field.$z) o[key] = field.cover ? landCover(field) : heights(field);
        else unpack(field);
      }
      return o;
    };
  }
  SW.unpacker = unpacker;
  SW.unpack = unpacker();
})();
