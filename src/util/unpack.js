/* Unpacks the map data files (2026-12-21, Build 424: smaller download, same maps). The big base64 grids in src/world/worlds/*-data.js,
   lookout-hidem*.js and open-data/*-detail.js are stored as { $z: base64 of raw deflate, f: predictor, w: grid width, n: bytes }.
   SW.unpack(obj) turns every such field back into the exact original base64 string when the data file runs, so the worlds read the
   same data as before (checked byte for byte against the old files with node). Predictors: g1/g2 = left + up - up-left, l1/l2 = left
   (1 = bytes, 2 = uint16 little-endian, stored as a low-byte plane then a high-byte plane). Synchronous: a small inflate, no libraries.
   Uses: util/util.js.
   Used by: 17 other files (most of the game).
*/
(function () {
  'use strict';
  // Raw inflate (RFC 1951), after Joergen Ibsen's tinf: stored, fixed and dynamic Huffman blocks.
  function inflate(src, n) {
    const out = new Uint8Array(n);
    let op = 0,
      ip = 0,
      tag = 0,
      cnt = 0;
    const bit = () => {
      if (!cnt) {
        tag = src[ip++];
        cnt = 8;
      }
      const b = tag & 1;
      tag >>>= 1;
      cnt--;
      return b;
    };
    const bits = k => {
      if (!k) return 0;
      while (cnt < k) {
        tag |= src[ip++] << cnt;
        cnt += 8;
      }
      const v = tag & ((1 << k) - 1);
      tag >>>= k;
      cnt -= k;
      return v;
    };
    const tree = () => ({ t: new Uint16Array(16), s: new Uint16Array(288) });
    function build(T, lens, off, num) {
      T.t.fill(0);
      for (let i = 0; i < num; i++) T.t[lens[off + i]]++;
      T.t[0] = 0;
      const offs = new Uint16Array(16);
      for (let i = 0, s = 0; i < 16; i++) {
        offs[i] = s;
        s += T.t[i];
      }
      for (let i = 0; i < num; i++) if (lens[off + i]) T.s[offs[lens[off + i]]++] = i;
    }
    function sym(T) {
      let sum = 0,
        cur = 0,
        len = 0;
      do {
        cur = 2 * cur + bit();
        len++;
        sum += T.t[len];
        cur -= T.t[len];
      } while (cur >= 0);
      return T.s[sum + cur];
    }
    const LB = new Uint16Array(30),
      LBASE = new Uint16Array(30),
      DB = new Uint16Array(30),
      DBASE = new Uint16Array(30);
    const base = (b, s, d, f) => {
      for (let i = 0; i < d; i++) b[i] = 0;
      for (let i = 0; i < 30 - d; i++) b[i + d] = (i / d) | 0;
      for (let i = 0, x = f; i < 30; i++) {
        s[i] = x;
        x += 1 << b[i];
      }
    };
    base(LB, LBASE, 4, 3);
    base(DB, DBASE, 2, 1);
    LB[28] = 0;
    LBASE[28] = 258;
    const fl = tree(),
      fd = tree(),
      lt = tree(),
      dt = tree(),
      lens = new Uint8Array(320);
    for (let i = 0; i < 144; i++) lens[i] = 8;
    for (let i = 144; i < 256; i++) lens[i] = 9;
    for (let i = 256; i < 280; i++) lens[i] = 7;
    for (let i = 280; i < 288; i++) lens[i] = 8;
    build(fl, lens, 0, 288);
    lens.fill(5, 0, 30);
    build(fd, lens, 0, 30);
    const CLO = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
    function dyn() {
      const hl = bits(5) + 257,
        hd = bits(5) + 1,
        hc = bits(4) + 4;
      lens.fill(0, 0, 19);
      for (let i = 0; i < hc; i++) lens[CLO[i]] = bits(3);
      build(lt, lens, 0, 19);
      for (let i = 0; i < hl + hd;) {
        const s = sym(lt);
        if (s < 16) lens[i++] = s;
        else {
          let r,
            v = 0;
          if (s === 16) {
            v = lens[i - 1];
            r = bits(2) + 3;
          } else if (s === 17) r = bits(3) + 3;
          else r = bits(7) + 11;
          while (r--) lens[i++] = v;
        }
      }
      build(lt, lens, 0, hl);
      build(dt, lens, hl, hd);
    }
    function codes(L, D) {
      for (;;) {
        let s = sym(L);
        if (s === 256) return;
        if (s < 256) {
          out[op++] = s;
          continue;
        }
        s -= 257;
        const len = bits(LB[s]) + LBASE[s],
          d = sym(D),
          dist = bits(DB[d]) + DBASE[d];
        for (let i = 0; i < len; i++, op++) out[op] = out[op - dist];
      }
    }
    let last;
    do {
      last = bit();
      const type = bits(2);
      if (type === 0) {
        ip -= cnt >> 3;
        cnt = 0;
        tag = 0;
        const len = src[ip] | (src[ip + 1] << 8);
        ip += 4;
        out.set(src.subarray(ip, ip + len), op);
        ip += len;
        op += len;
      } else if (type === 1) codes(fl, fd);
      else if (type === 2) {
        dyn();
        codes(lt, dt);
      } else throw new Error('unpack: bad block');
    } while (!last);
    if (op !== n) throw new Error('unpack: size ' + op + ' != ' + n);
    return out;
  }
  function unfilt(r, w, f) {
    const el = f[1] === '2' ? 2 : 1,
      g = f[0] === 'g';
    if (el === 1) {
      const o = r;
      for (let i = 0; i < o.length; i++) {
        const x = i % w,
          up = i >= w;
        const p = x ? (g && up ? o[i - 1] + o[i - w] - o[i - w - 1] : o[i - 1]) : up ? o[i - w] : 0;
        o[i] = (o[i] + p) & 255;
      }
      return o;
    }
    const n = r.length >> 1,
      v = new Uint16Array(n);
    for (let i = 0; i < n; i++) {
      const x = i % w,
        up = i >= w;
      const p = x ? (g && up ? v[i - 1] + v[i - w] - v[i - w - 1] : v[i - 1]) : up ? v[i - w] : 0;
      v[i] = ((r[i] | (r[n + i] << 8)) + p) & 65535;
    }
    return new Uint8Array(v.buffer);
  }
  const bytes = t => {
    const b = atob(t),
      o = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
    return o;
  };
  const b64 = u => {
    let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  };
  function field(v) {
    let u = inflate(bytes(v.$z), v.n);
    if (v.f) u = unfilt(u, v.w, v.f);
    return b64(u);
  }
  SW.unpack = function unpack(o) {
    if (o && typeof o === 'object')
      for (const k of Object.keys(o)) {
        const v = o[k];
        if (v && typeof v === 'object') o[k] = typeof v.$z === 'string' ? field(v) : unpack(v);
      }
    return o;
  };
})();
