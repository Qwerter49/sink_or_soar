/* Site edits: hand changes laid over a site the code builds. The site is built exactly as before, then the edits ride on top: nothing the site
   draws at random ever shifts because of an edit, and a site with no edits is untouched.
     SW.siteEdits.data[key] = {...}   edits for a site (the level editor writes them; in a game, src/world/worlds/edits/<key>.js holds them)
   What an edit can do: change the ground (brushes and ground pieces), the forest and the ground colour, hide / move / turn / scale anything
   the site built, add pieces (site-pieces.js), ramps, roads, fences, power lines, lift, a turnpoint task, race gates and a launch spot.
   Ground, collision, landing and lift all read the same height, so an edited ground is the ground everywhere.
   Must load after every world file and before the first E.loadWorld.
   Reaches into the engine only through what "For the level editor" in src/world/engine-world.js lists. Beyond that it wraps the functions
   each world hands the engine (height, surface, colour, canopy ... : "Every site's functions" below). A new function there that answers for
   the ground, the woods or the lift has to be wrapped too.
   Uses: site-pieces.js, util/util.js, world/engine-world.js, world/cloud-base.js, render/cloud-shade.js, world/ridge-lift.js, modes/xc.js,
     sim/wind.js, THREE.
   Used by: editor/editor.js, editor/pre.js. Test: npm run editor. */
(function () {
  'use strict';
  const E = SW.engine,
    U = SW.util,
    { clamp, lerp, smooth, vnoise, fbm } = U,
    V3 = THREE.Vector3;
  const CELL = 10,
    CN = 32,
    CS = CELL * CN; // brush grids: 10 m cells in 320 m chunks, on the engine's 10 m near grid
  const FORMAT = 'sink-or-soar-site-edits';

  /* ---------- Sparse brush grids ---------- */
  class Grid {
    constructor(T, k) {
      this.T = T;
      this.k = k;
      this.m = new Map();
      this.log = null;
    } // k: stored units per real unit; log: chunks as they were before a change (undo)
    key(i, j) {
      return i + ',' + j;
    }
    raw(ix, iz) {
      const i = Math.floor(ix / CN),
        j = Math.floor(iz / CN),
        c = this.m.get(i + ',' + j);
      return c ? c[(iz - j * CN) * CN + ix - i * CN] : 0;
    }
    get(ix, iz) {
      return this.raw(ix, iz) / this.k;
    }
    set(ix, iz, v) {
      const i = Math.floor(ix / CN),
        j = Math.floor(iz / CN),
        key = i + ',' + j;
      let c = this.m.get(key);
      if (this.log && !this.log.has(key)) this.log.set(key, c ? c.slice() : null);
      if (!c) {
        if (!v) return;
        c = new this.T(CN * CN);
        this.m.set(key, c);
      }
      const lim = this.T === Int16Array ? 32700 : this.T === Int8Array ? 100 : 255;
      c[(iz - j * CN) * CN + ix - i * CN] = clamp(Math.round(v * this.k), this.T === Uint8Array ? 0 : -lim, lim);
    }
    at(x, z) {
      // bilinear
      if (!this.m.size) return 0;
      const fx = x / CELL,
        fz = z / CELL,
        ix = Math.floor(fx),
        iz = Math.floor(fz),
        tx = fx - ix,
        tz = fz - iz;
      return (
        ((this.raw(ix, iz) * (1 - tx) + this.raw(ix + 1, iz) * tx) * (1 - tz) +
          (this.raw(ix, iz + 1) * (1 - tx) + this.raw(ix + 1, iz + 1) * tx) * tz) /
        this.k
      );
    }
    near(x, z) {
      return this.m.size ? this.raw(Math.round(x / CELL), Math.round(z / CELL)) / this.k : 0;
    }
    prune() {
      for (const [k, c] of this.m) if (!c.some(v => v)) this.m.delete(k);
    }
    json() {
      this.prune();
      const o = {};
      for (const k of [...this.m.keys()].sort()) {
        const a = this.m.get(k),
          b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength),
          w = a.BYTES_PER_ELEMENT;
        let s = '',
          r = '';
        for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
        for (let p = 0; p < w; p++)
          for (let i = p; i < b.length;) {
            let n = 1;
            while (n < 255 && i + n * w < b.length && b[i + n * w] === b[i]) n++;
            r += String.fromCharCode(n, b[i]);
            i += n * w;
          }
        o[k] = r.length < s.length ? '~' + btoa(r) : btoa(s);
      }
      return o;
    } // (a run of equal bytes is stored once)
    load(o) {
      this.m.clear();
      for (const k in o || {}) {
        if (!/^-?\d+,-?\d+$/.test(k)) continue;
        const run = o[k][0] === '~',
          s = atob(run ? o[k].slice(1) : o[k]),
          w = this.T.BYTES_PER_ELEMENT;
        let b;
        if (run) {
          b = new Uint8Array(CN * CN * w);
          let i = 0,
            p = 0;
          for (let q = 0; q < s.length; q += 2)
            for (let n = s.charCodeAt(q); n > 0; n--) {
              if (i >= b.length) {
                p++;
                i = p;
              }
              if (p < w) b[i] = s.charCodeAt(q + 1);
              i += w;
            }
        } else {
          b = new Uint8Array(s.length);
          for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
        }
        if (b.length === CN * CN * this.T.BYTES_PER_ELEMENT) this.m.set(k, new this.T(b.buffer));
      }
    }
    rects() {
      return [...this.m.keys()].map(k => {
        const [i, j] = k.split(',').map(Number);
        return [i * CS - CELL, j * CS - CELL, (i + 1) * CS, (j + 1) * CS];
      });
    }
  }

  const S = (SW.siteEdits = {
    data: SW.siteEditsData || {},
    CELL,
    FORMAT,
    Grid,
    site: null,
    on: false,
    editor: false, // site: the loaded site's key; on: edits apply; editor: the level editor is running
    ground: new Grid(Int16Array, 100),
    forest: new Grid(Int8Array, 100),
    paint: new Grid(Uint8Array, 1), // metres; -1 cleared .. +1 forest; SW.pieces.PAINT number
    items: [],
    task: { name: 'My task', base: 0 },
    title: ''
  });
  S.byT = t => S.items.filter(i => i.t === t);

  /* ---------- Ground pieces: how each shape changes the height ---------- */
  const loc = { u: 0, v: 0 };
  const toLocal = (it, x, z) => {
    const c = Math.cos(it.r || 0),
      s = Math.sin(it.r || 0),
      dx = x - it.x,
      dz = z - it.z;
    loc.u = c * dx - s * dz;
    loc.v = s * dx + c * dz;
    return loc;
  };
  S.toWorld = (it, u, v) => {
    const c = Math.cos(it.r || 0),
      s = Math.sin(it.r || 0);
    return { x: it.x + c * u + s * v, z: it.z - s * u + c * v };
  };
  const isEdge = sh => sh === 'level' || sh === 'drape';
  const edgeD = (it, u, v) =>
    it.round
      ? (Math.hypot(u / it.a, v / it.b) * (1 + 0.42 * (it.rough || 0) * (fit(it, u, v, 1.6) + 0.45 * fit(it, u, v, 4.2))) - 1) *
        Math.min(it.a, it.b)
      : Math.hypot(Math.max(Math.abs(u) - it.a, 0), Math.max(Math.abs(v) - it.b, 0));
  const fit = (it, u, v, f = 2.2) => vnoise((u / it.a) * f + it.seed * 1.7, (v / it.b) * f - it.seed); // noise that scales with the piece
  function landH(it, u, v) {
    // height added (m) at local (u, v)
    const R = it.rough || 0,
      sh = it.shape;
    if (sh === 'ridge') {
      const e = 1 - smooth(0.5, 1, Math.abs(u) / it.a);
      if (e <= 0) return 0;
      const cv = -0.5 * (it.steep || 0) * it.b + 0.16 * R * it.b * vnoise((u / it.a) * 3 + it.seed, 3.1),
        d = v - cv;
      const q = d < 0 ? -d / Math.max(20, it.b + cv) : d / Math.max(20, it.b - cv);
      if (q >= 1) return 0;
      const k = 1 - q * q;
      return (
        it.h *
        e *
        k *
        k *
        (1 + 0.3 * R * (vnoise((u / it.a) * 4 - it.seed, 7) + 0.6 * vnoise((u / it.b) * 1.6 + it.seed, (v / it.b) * 1.6)))
      );
    }
    if (sh === 'gully') {
      const e = 1 - smooth(0.6, 1, Math.abs(v) / it.b);
      if (e <= 0) return 0;
      const q = (u - 0.5 * R * it.a * vnoise((v / it.b) * 3 + it.seed, 1.3)) / it.a;
      if (Math.abs(q) >= 1) return 0;
      const k = 1 - q * q;
      return it.h * e * k * k;
    }
    const w = 1 + 0.45 * R * fit(it, u, v, 1.3),
      d2 = ((u / it.a) ** 2 + (v / it.b) ** 2) * w * w;
    if (d2 >= 1) return 0;
    if (sh === 'mesa') return it.h * smooth(1, 0.62, Math.sqrt(d2)) * (1 + 0.12 * R * fit(it, u, v, 3));
    const k = 1 - d2;
    if (sh === 'mountain') {
      const n = 1 - Math.abs(fbm((u / it.a) * 2.6 + it.seed * 3.1, (v / it.b) * 2.6 - it.seed, 4)) * 1.9;
      return it.h * Math.pow(k, 1.7) * (1 - R * 0.55 * (1 - clamp(n, 0, 1)) * smooth(0, 0.3, d2));
    }
    return it.h * k * k * (1 + 0.35 * R * (fit(it, u, v, 3) + 0.5 * fit(it, u, v, 7)) * smooth(0, 0.2, d2));
  }
  function landK(it, u, v) {
    // how much the piece owns this spot, 0..1 (its trees and colour)
    if (isEdge(it.shape)) return smooth(Math.min(6, it.soft || 6), 0, edgeD(it, u, v));
    if (it.shape === 'ridge' || it.shape === 'gully') return smooth(0.02, 0.12, Math.abs(landH(it, u, v) / (it.h || 1)));
    return smooth(1, 0.8, Math.hypot(u / it.a, v / it.b));
  }
  S.landK = (it, x, z) => {
    toLocal(it, x, z);
    return landK(it, loc.u, loc.v);
  };

  /* ---------- Index: which items touch a spot ---------- */
  const IC = 160,
    NONE = [],
    idx = { land: new Map(), clear: new Map(), ramp: new Map(), lay: new Map() };
  const ik = (i, j) => i * 100003 + j,
    at = (m, x, z) => (m.size ? m.get(ik(Math.floor(x / IC), Math.floor(z / IC))) || NONE : NONE);
  const put = (m, b, o) => {
    for (let i = Math.floor(b[0] / IC); i <= Math.floor(b[2] / IC); i++)
      for (let j = Math.floor(b[1] / IC); j <= Math.floor(b[3] / IC); j++) {
        const k = ik(i, j);
        if (!m.has(k)) m.set(k, []);
        m.get(k).push(o);
      }
  };
  const sizeOf = it => {
    const pc = SW.pieces.byKey[it.k];
    if (!pc || !pc.solid) return 2;
    let r = 0;
    for (const [w, d, , x, z] of pc.solid) r = Math.max(r, Math.hypot(Math.abs(x) + w, Math.abs(z) + d));
    return r * (it.s || 1) * Math.max(it.sx || 1, it.sz || 1);
  };
  S.sizeOf = sizeOf;
  S.bounds = it => {
    // [x0, z0, x1, z1]: everything the item touches
    if (it.t === 'path') {
      const m = Math.max((it.w || 0) / 2, 0) + 14;
      let b = [1e9, 1e9, -1e9, -1e9];
      for (const [x, z] of it.pts) b = [Math.min(b[0], x - m), Math.min(b[1], z - m), Math.max(b[2], x + m), Math.max(b[3], z + m)];
      return b;
    }
    let R = 6;
    if (it.t === 'land') {
      const s = isEdge(it.shape) ? it.soft || 6 : 0;
      R = Math.hypot(it.a + s, it.b + s) + 10;
      if (!isEdge(it.shape)) R = Math.max(it.a, it.b) * 1.5 + 10;
    } else if (it.t === 'ramp') R = Math.hypot(it.w, it.len) + 12 + (it.clear === undefined ? 80 : it.clear) * 1.15;
    else if (it.t === 'tp' || it.t === 'lift') R = it.rad;
    else if (it.t === 'gate') R = (it.k === 'ring' ? it.rad : it.w / 2) + 26;
    else if (it.t === 'wipe' || it.t === 'lay') R = it.rad + 6;
    else if (it.t === 'obj') R = sizeOf(it) + 14;
    else if (it.t === 'orig') {
      R = Math.hypot(it.hw, it.hd) * Math.max(1, it.ns || 1) + 14;
      return [
        Math.min(it.x, it.nx === undefined ? it.x : it.nx) - R,
        Math.min(it.z, it.nz === undefined ? it.z : it.nz) - R,
        Math.max(it.x, it.nx === undefined ? it.x : it.nx) + R,
        Math.max(it.z, it.nz === undefined ? it.z : it.nz) + R
      ];
    }
    return [it.x - R, it.z - R, it.x + R, it.z + R];
  };
  function reindex() {
    idx.land.clear();
    idx.clear.clear();
    idx.ramp.clear();
    idx.lay.clear();
    for (const it of S.items) {
      if (it.off && it.t !== 'orig') continue;
      const b = S.bounds(it);
      if (it.t === 'land') put(idx.land, b, it);
      if (it.t === 'ramp') {
        if (!it.bare) put(idx.ramp, b, it);
        put(idx.clear, b, it);
      }
      if (it.t === 'gate') put(idx.clear, b, it);
      if (it.t === 'lay') put(idx.lay, b, it);
      if (it.t === 'path' && (SW.pieces.byKey[it.k] || {}).line && SW.pieces.byKey[it.k].line.clear) put(idx.clear, b, it);
      if (it.t === 'obj' && SW.pieces.byKey[it.k] && !SW.pieces.byKey[it.k].scatter && sizeOf(it) > 2.4) put(idx.clear, b, it);
      if (it.t === 'orig' && !it.off && it.nx !== undefined) put(idx.clear, b, it);
    }
  }
  S.reindex = reindex;
  /* The edited height where the site's own height is h0. */
  function shift(x, z, h0) {
    let h = h0 + S.ground.at(x, z);
    for (const it of at(idx.land, x, z)) {
      if (it.shape === 'drape') continue;
      toLocal(it, x, z);
      if (it.shape === 'level') {
        const w = smooth(it.soft || 6, 0, edgeD(it, loc.u, loc.v));
        if (w > 0) h = lerp(h, it.y + (it.h || 0) + (it.tilt || 0) * loc.v, w);
      } else h += landH(it, loc.u, loc.v);
    }
    return h;
  }
  const segD = (pts, x, z) => {
    let d = 1e9;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1],
        bx = pts[i][0] - ax,
        bz = pts[i][1] - az,
        t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0, 1);
      d = Math.min(d, Math.hypot(x - ax - t * bx, z - az - t * bz));
    }
    return d;
  };
  S.segD = segD;
  // 0..1: how cleared of trees this spot is by hand (1 = no trees); negative = forest was added
  function clearAt(x, z) {
    let c = -S.forest.at(x, z);
    for (const it of at(idx.land, x, z)) {
      if (it.trees === 'keep' || !it.trees) continue;
      toLocal(it, x, z);
      const w = landK(it, loc.u, loc.v);
      if (w > 0) c = it.trees === 'clear' ? Math.max(c, w) : lerp(c, -1, w);
    }
    for (const it of at(idx.clear, x, z)) {
      if (it.t === 'path') {
        const m = (it.w || 0) / 2 + SW.pieces.byKey[it.k].line.clear;
        c = Math.max(c, smooth(m + 3, m, segD(it.pts, x, z)));
      } else if (it.t === 'ramp') {
        toLocal(it, x, z);
        const e = Math.hypot(Math.max(0, Math.abs(loc.u) - it.w / 2), Math.max(0, -loc.v - 25, loc.v - it.len));
        c = Math.max(c, smooth(8, 3, e));
        const ah = it.clear === undefined ? 80 : it.clear,
          v = -loc.v;
        if (v > 0 && v < ah + 8) c = Math.max(c, smooth(8, 3, Math.max(0, Math.abs(loc.u) - it.w / 2 - 3 - v * 0.15, v - ah)));
      } // (and a widening slot of open air in front)
      else if (it.t === 'gate') {
        const r = it.k === 'ring' ? it.rad : it.w / 2;
        if (it.k !== 'ring' || it.up < it.rad + 16) c = Math.max(c, smooth(r + 16, r + 10, Math.hypot(x - it.x, z - it.z)));
      } else {
        const r = it.t === 'orig' ? Math.hypot(it.hw, it.hd) * (it.ns || 1) : sizeOf(it);
        c = Math.max(c, smooth(r + 5, r + 1.5, Math.hypot(x - (it.t === 'orig' ? it.nx : it.x), z - (it.t === 'orig' ? it.nz : it.z))));
      }
    }
    return c;
  }
  S.clearAt = clearAt;
  function paintAt(x, z) {
    let p = S.paint.near(x, z);
    for (const it of at(idx.land, x, z))
      if (it.paint) {
        toLocal(it, x, z);
        if (landK(it, loc.u, loc.v) > 0.5) p = it.paint;
      }
    return p;
  }
  S.paintAt = paintAt;

  /* ---------- Ramps: a solid deck the 10 m ground grid cannot hold (world.surface). Front edge at the item's spot, facing -v. ---------- */
  const rampInfo = it => {
    // height of the front edge, so the deck just clears the ground under it
    if (it._y !== undefined) return it._y;
    let y = -1e9;
    for (let q = 0; q <= 8; q++)
      for (const sd of [-0.5, 0, 0.5]) {
        const s = (it.len * q) / 8,
          p = S.toWorld(it, sd * it.w, s);
        y = Math.max(y, groundH(p.x, p.z) + 0.25 - it.slope * s);
      }
    return (it._y = y + (it.lift || 0));
  };
  S.rampY = rampInfo;
  function rampTop(x, z) {
    let y = -1e9;
    for (const it of at(idx.ramp, x, z)) {
      toLocal(it, x, z);
      if (Math.abs(loc.u) <= it.w / 2 && loc.v >= 0 && loc.v <= it.len) y = Math.max(y, rampInfo(it) + it.slope * loc.v);
    }
    return y;
  }

  /* ---------- Every site's functions, wrapped. With no edits on they hand straight through. ---------- */
  const own = {},
    live = k => S.on && S.site === k;
  const PC = [];
  const pcol = i => PC[i] || (PC[i] = U.lin((SW.pieces.PAINT[i] || [0, 0x6b7f3f])[1])),
    cleared = U.lin(0x6f8a42);
  for (const k of Object.keys(SW.worlds)) {
    const W = SW.worlds[k],
      o = (own[k] = {
        height: W.height,
        surface: W.surface,
        color: W.color,
        canopy: W.canopy,
        fine: W.fine,
        landable: W.landable,
        liftCap: W.liftCap,
        noGrass: W.noGrass,
        start: Object.getOwnPropertyDescriptor(W, 'start'),
        ramp: W.ramp
      });
    if (!W.height) continue;
    W.height = (x, z) => {
      const h = o.height(x, z);
      return live(k) ? shift(x, z, h) : h;
    };
    W.surface = (x, z) => {
      let s = o.surface ? o.surface(x, z) : -1e9;
      if (!live(k)) return s;
      if (s > -1e8) s = shift(x, z, s);
      const r = rampTop(x, z);
      return r > s ? r : s;
    };
    if (o.fine)
      W.fine = (x, z, v) => {
        if (!live(k)) return o.fine(x, z, v);
        const b = o.height(x, z),
          d = shift(x, z, b) - b;
        return o.fine(x, z, v - d) + d;
      };
    W.color = (x, y, z, ny, out) => {
      if (!live(k)) return o.color(x, y, z, ny, out);
      o.color(x, y, z, ny, out);
      const p = paintAt(x, z),
        c = clearAt(x, z);
      if (p) out.copy(pcol(p)).multiplyScalar(0.86 + 0.22 * (vnoise(x * 0.05, z * 0.05) * 0.5 + 0.5));
      else if (c > 0.15 && o.canopy && o.canopy(x, z) > 0.2) out.lerp(cleared, 0.75 * smooth(0.15, 0.7, c)); // woods that were cut become rough grass
      return out;
    };
    if (o.canopy)
      W.canopy = (x, z) => {
        const c = o.canopy(x, z);
        if (!live(k)) return c;
        const q = clearAt(x, z);
        return q > 0 ? c * (1 - smooth(0.15, 0.6, q)) : Math.max(c, -q);
      };
    if (o.landable)
      W.landable = (x, z) => {
        if (o.landable(x, z)) return true;
        if (!live(k)) return false;
        for (const it of at(idx.land, x, z)) if (it.land && S.landK(it, x, z) > 0.5) return true;
        return false;
      };
    W.noGrass = (x, z) => (live(k) && paintAt(x, z) > 2) || !!(o.noGrass && o.noGrass(x, z));
    W.liftCap = (P, L) => {
      if (live(k) && L > 0) L *= zoneK(P.x, P.y, P.z);
      return o.liftCap ? o.liftCap(P, L) : L;
    };
  }
  S.own = own;

  /* ---------- Lift ---------- */
  const band = (it, y, soft) => (it.bot ? smooth(it.bot - soft, it.bot, y) : 1) * (it.top ? smooth(it.top, it.top - soft, y) : 1); // an optional floor and ceiling, metres above sea level
  function zoneK(x, y, z) {
    let k = 1;
    for (const it of liftZ) {
      const d = Math.hypot(x - it.x, z - it.z);
      if (d < it.rad) k *= lerp(1, it.s, smooth(it.rad, it.rad * 0.7, d) * band(it, y, 60));
    }
    return k;
  }
  let liftT = [],
    liftZ = [];
  const wm = { x: 0, z: 0, speed: 0 };
  S.liftAt = P => {
    // added thermals and sink (m/s): a leaning column with a soft core and a little sink round it, like the game's own
    return S.on && liftT.length ? sumLift(liftT, P) : 0;
  };
  function sumLift(list, P) {
    let L = 0;
    const W = SW.wind && SW.wind.mean ? SW.wind.mean(P.y, wm) : wm;
    for (const it of list) {
      const g = it._g === undefined ? (it._g = E.gridH(it.x, it.z)) : it._g,
        f = (0.3 * Math.max(0, P.y - g)) / 2.5,
        dx = P.x - it.x - W.x * f,
        dz = P.z - it.z - W.z * f,
        u = Math.hypot(dx, dz) / it.rad;
      if (u > 1.6) continue;
      const top = it.top || SW.CLOUD.base,
        v =
          smooth(5, 50, P.y - g) *
          (it.bot ? smooth(it.bot - 40, it.bot + 40, P.y) : 1) *
          smooth(top, top - Math.min(150, Math.max(30, (top - (it.bot || g)) * 0.4)), P.y);
      L += it.s * v * (u <= 1 ? smooth(1, 0.6, u) : it.s > 0 ? -0.18 * Math.pow(Math.sin((Math.PI * (u - 1)) / 0.6), 2) : 0);
    }
    return L;
  }
  SW.worldHooks = SW.worldHooks || [];
  SW.worldHooks.push((api, world) => {
    S.api = api;
    api.addLift(P => S.liftAt(P));
  });

  /* ---------- What the site built: the parts that can ride on edited ground, be hidden or moved ---------- */
  let P = null; // { insts, small, big, boxes, trees, baseH, mid, far, cells }
  const PCELL = 128,
    pk = (x, z) => ik(Math.floor(x / PCELL), Math.floor(z / PCELL));
  const gridBase = (G, B, x, z) => {
    const fx = (x - G.x0) / G.sx,
      fz = (z - G.z0) / G.sz;
    if (!B || !(fx >= 0 && fz >= 0 && fx < G.gx && fz < G.gz)) return NaN;
    const ix = fx | 0,
      iz = fz | 0,
      tx = fx - ix,
      tz = fz - iz,
      w = G.gx + 1,
      i = iz * w + ix;
    return lerp(lerp(B[i], B[i + 1], tx), lerp(B[i + w], B[i + w + 1], tx), tz);
  };
  const baseH = (x, z) => {
    const v = P ? gridBase(P.parts.near, P.near, x, z) : NaN;
    return v === v ? v : own[S.site].height(x, z);
  }; // the site's own ground, as drawn
  S.baseH = baseH;
  const groundH = (x, z) => shift(x, z, baseH(x, z)); // the edited ground, without ramps and cliff tops
  S.groundH = groundH;
  function gather() {
    const parts = E.siteParts(),
      N = parts.near;
    laySig = '';
    P = {
      uid: ++uid,
      parts,
      near: N.h.slice(),
      normals: parts.ground.geometry.attributes.normal.array.slice(),
      mid: parts.mid.h ? parts.mid.h.slice() : null,
      far: parts.far.h.slice(),
      insts: [],
      small: [],
      big: [],
      cells: new Map(),
      boxes: [],
      trees: [],
      treesN: parts.trees.length
    };
    const cell = (x, z) => {
      const k = pk(x, z);
      let c = P.cells.get(k);
      if (!c) P.cells.set(k, (c = { insts: [], small: [], boxes: [], trees: [] }));
      return c;
    };
    const treeIms = new Set(parts.treeTiles.map(t => t.im)),
      b3 = new THREE.Box3(),
      M = new THREE.Matrix4();
    parts.group.updateMatrixWorld(true);
    for (const o of parts.group.children) {
      if (treeIms.has(o) || o.userData.sys || o === parts.gateGroup || o === parts.ground || o.isSprite) continue;
      if (o.isInstancedMesh) {
        if (!o.count) continue;
        const A = o.instanceMatrix.array;
        o.userData.m0 = A.slice(0, o.count * 16);
        if (o.instanceMatrix.setUsage) o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < o.count; i++) {
          const x = A[i * 16 + 12] + o.position.x,
            y = A[i * 16 + 13] + o.position.y,
            z = A[i * 16 + 14] + o.position.z,
            q = { o, i, x, y, z };
          P.insts.push(q);
          cell(x, z).insts.push(q);
        }
        continue;
      }
      if (o.isMesh || o.isLine || o.isPoints) {
        if (!o.geometry.attributes.position) continue;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        b3.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      } else if (o.isGroup || o.children.length) b3.setFromObject(o);
      else continue;
      if (b3.isEmpty()) continue;
      const sx = b3.max.x - b3.min.x,
        sz = b3.max.z - b3.min.z,
        x = (b3.max.x + b3.min.x) / 2,
        z = (b3.max.z + b3.min.z) / 2;
      const g = own[S.site].height(x, z);
      if (b3.min.y > g + 160 || b3.max.y < g - 160) {
        if (Math.max(sx, sz) < 90 || !o.isMesh) continue;
      } // clouds, birds and other things in the air
      if (Math.max(sx, sz) <= 90) {
        o.updateMatrix();
        const q = { o, x, y: b3.min.y, z, sx, sz, m0: o.matrix.clone(), vis: o.visible };
        P.small.push(q);
        cell(x, z).small.push(q);
      } else if (o.isMesh)
        P.big.push({ o, x0: b3.min.x, x1: b3.max.x, z0: b3.min.z, z1: b3.max.z, p0: null, idn: o.matrixWorld.equals(M.identity()) });
    }
    for (const b of parts.boxes) {
      if (b.gate) continue;
      const q = { b, x: b.x, z: b.z, y0: b.y0, y1: b.y1, c: b.c, s: b.s, hw: b.hw, hd: b.hd, r: b.r };
      P.boxes.push(q);
      cell(b.x, b.z).boxes.push(q);
    }
    // single trees, each with the mesh that draws it and its number in there
    const drawn = new Map();
    for (const { im, list } of parts.treeTiles) list.forEach((t, k) => drawn.set(t, { im, k }));
    parts.trees.forEach((t, i) => {
      const { im, k } = drawn.get(t),
        e = { t, i, im, k, x: t.x, z: t.z, y: t.y };
      if (!im.userData.m0) im.userData.m0 = im.instanceMatrix.array.slice();
      P.trees.push(e);
      cell(t.x, t.z).trees.push(e);
    });
    S.parts = P;
  }

  /* A part is caught by an 'orig' record when its centre stands in the record's footprint. */
  const inFoot = (it, x, z, m) => {
    const dx = x - it.x,
      dz = z - it.z,
      c = Math.cos(it.rot || 0),
      s = Math.sin(it.rot || 0);
    return Math.abs(dx * c - dz * s) <= it.hw + m && Math.abs(dx * s + dz * c) <= it.hd + m;
  };
  S.inFoot = inFoot;
  let origs = [],
    cuts = [],
    wipes = [],
    lays = [],
    uid = 0;
  const origFor = (x, y, z) => {
    for (const it of origs) if (inFoot(it, x, z, 1.2) && y > it.y0 - 6 && y < it.y1 + 6) return it;
    return null;
  };
  const mA = new THREE.Matrix4(),
    mB = new THREE.Matrix4(),
    mC = new THREE.Matrix4(),
    vP = new V3(),
    qQ = new THREE.Quaternion(),
    vS = new V3(),
    UP = new V3(0, 1, 0);
  const solid0 = (x, z) => {
    const o = own[S.site];
    return Math.max(baseH(x, z), o.surface ? o.surface(x, z) : -1e9);
  }; // the site's own solid ground, cliff tops too
  S.solid0 = solid0;
  /* Where a building should stand so no corner floats: level with the drawn ground, but never more than 1 m over its lowest corner. */
  S.seatY = it => {
    const nx = it.nx === undefined ? it.x : it.nx,
      nz = it.nz === undefined ? it.z : it.nz,
      a = (it.rot || 0) + (it.nr || 0),
      c = Math.cos(a),
      s = Math.sin(a),
      k = (it.ns || 1) * 0.85,
      g = (x, z) => Math.max(S.api.drawnH(x, z), SW.worlds[S.site].surface(x, z));
    let lo = 1e9;
    for (const [i, j] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ])
      lo = Math.min(lo, g(nx + c * it.hw * k * i + s * it.hd * k * j, nz - s * it.hw * k * i + c * it.hd * k * j));
    return Math.min(g(nx, nz), lo + 1);
  };
  function moveM(it, out) {
    // the matrix that takes a part from where the site put it to where the record has it
    const nx = it.nx === undefined ? it.x : it.nx,
      nz = it.nz === undefined ? it.z : it.nz,
      k = it.ns || 1;
    out.compose(
      vP.set(nx, (it.seat ? S.seatY(it) : E.gridH(nx, nz)) + (it.ny || 0), nz),
      qQ.setFromAxisAngle(UP, it.nr || 0),
      vS.set(k, k, k)
    );
    return out.multiply(mC.makeTranslation(-it.x, -solid0(it.x, it.z), -it.z));
  }
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  function applyParts(rects) {
    const seen = new Set(),
      dirtyIm = new Set(),
      parts = P.parts;
    const hit = (x, z) => rects.some(r => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]);
    for (const r of rects)
      for (let i = Math.floor(r[0] / PCELL); i <= Math.floor(r[2] / PCELL); i++)
        for (let j = Math.floor(r[1] / PCELL); j <= Math.floor(r[3] / PCELL); j++) {
          const k = ik(i, j);
          if (seen.has(k)) continue;
          seen.add(k);
          const C = P.cells.get(k);
          if (!C) continue;
          for (const q of C.insts) {
            const rec = origFor(q.x, q.y, q.z),
              A = q.o.instanceMatrix.array,
              m0 = q.o.userData.m0;
            dirtyIm.add(q.o);
            if (rec && (rec.off || rec.as)) ZERO.toArray(A, q.i * 16);
            else if (rec) {
              mA.fromArray(m0, q.i * 16);
              mA.elements[12] += q.o.position.x;
              mA.elements[13] += q.o.position.y;
              mA.elements[14] += q.o.position.z;
              mB.multiplyMatrices(moveM(rec, mB), mA);
              mB.elements[12] -= q.o.position.x;
              mB.elements[13] -= q.o.position.y;
              mB.elements[14] -= q.o.position.z;
              mB.toArray(A, q.i * 16);
            } else {
              const b = baseH(q.x, q.z);
              for (let e = 0; e < 16; e++) A[q.i * 16 + e] = m0[q.i * 16 + e];
              A[q.i * 16 + 13] += shift(q.x, q.z, b) - b;
            }
          }
          for (const q of C.small) {
            const rec = origFor(q.x, q.y, q.z);
            if (rec && (rec.off || rec.as)) {
              q.o.visible = false;
              q.hid = true;
              continue;
            }
            if (q.hid) {
              q.o.visible = q.vis;
              q.hid = false;
            }
            if (rec) mB.multiplyMatrices(moveM(rec, mB), q.m0);
            else {
              const b = baseH(q.x, q.z);
              mB.copy(q.m0);
              mB.elements[13] += shift(q.x, q.z, b) - b;
            }
            mB.decompose(q.o.position, q.o.quaternion, q.o.scale);
            q.o.updateMatrix();
          }
          for (const q of C.boxes) {
            const b = q.b,
              rec = q.b.fn ? null : origFor(q.x, q.y0 + 3, q.z);
            b.x = q.x;
            b.z = q.z;
            b.c = q.c;
            b.s = q.s;
            b.hw = q.hw;
            b.hd = q.hd;
            b.r = q.r;
            b.y0 = q.y0;
            b.y1 = q.y1;
            if (rec && (rec.off || rec.as)) {
              b.y0 = b.y1 = -1e9;
              continue;
            }
            if (rec) {
              moveM(rec, mB);
              vP.set(q.x, q.y0, q.z).applyMatrix4(mB);
              const kk = rec.ns || 1,
                a = Math.atan2(q.s, q.c) + (rec.nr || 0);
              b.x = vP.x;
              b.z = vP.z;
              b.y0 = vP.y;
              b.y1 = vP.y + (q.y1 - q.y0) * kk;
              b.hw *= kk;
              b.hd *= kk;
              b.r *= kk;
              b.c = Math.cos(a);
              b.s = Math.sin(a);
            } else if (!b.fn) {
              const h = baseH(q.x, q.z),
                d = shift(q.x, q.z, h) - h;
              b.y0 += d;
              b.y1 += d;
            }
          }
          for (const q of C.trees) {
            const A = q.im.instanceMatrix.array,
              m0 = q.im.userData.m0,
              o = q.k * 16;
            dirtyIm.add(q.im);
            const gone = clearAt(q.x, q.z) > 0.5 || cuts.some(c => Math.abs(c.x - q.x) < 1.2 && Math.abs(c.z - q.z) < 1.2);
            if (gone) {
              ZERO.toArray(A, o);
              q.t.y = -1e7;
            } else {
              const b = baseH(q.x, q.z),
                d = shift(q.x, q.z, b) - b;
              for (let e = 0; e < 16; e++) A[o + e] = m0[o + e];
              A[o + 13] += d;
              q.t.y = q.y + d;
            }
          }
        }
    for (const im of dirtyIm) im.instanceMatrix.needsUpdate = true;
    for (const g of P.big) {
      // roads, rock faces and other long meshes: each corner rides on its own spot
      if (!rects.some(r => r[0] <= g.x1 && r[2] >= g.x0 && r[1] <= g.z1 && r[3] >= g.z0)) continue;
      const pa = g.o.geometry.attributes.position,
        A = pa.array,
        n = pa.count,
        mw = g.o.matrixWorld.elements,
        ox = g.idn ? 0 : mw[12],
        oz = g.idn ? 0 : mw[14],
        road = isRoad(g.o);
      if (!g.p0) g.p0 = A.slice();
      const p0 = g.p0;
      let any = false;
      for (let v = 0; v < n; v++) {
        const x = p0[v * 3] + ox,
          z = p0[v * 3 + 2] + oz;
        if (!hit(x, z)) continue;
        const b = baseH(x, z);
        A[v * 3] = p0[v * 3];
        A[v * 3 + 1] = p0[v * 3 + 1] + shift(x, z, b) - b;
        A[v * 3 + 2] = p0[v * 3 + 2];
        any = true;
      }
      if (any && (wipes.length || g.i0 || (road && (lays.length || g.laid)))) {
        g.laid = road && lays.length > 0;
        wipeMesh(g, A, p0, ox, oz, road);
      }
      if (any) pa.needsUpdate = true;
    }
  }
  const isRoad = o => o.material.polygonOffset === true && !o.material.map;
  function wipeMesh(g, A, p0, ox, oz, road) {
    // collapse the triangles that lie inside an erased circle
    const ix = g.o.geometry.index ? g.o.geometry.index.array : null,
      nT = (ix ? ix.length : A.length / 3) / 3,
      inW = v => {
        const x = p0[v * 3] + ox,
          z = p0[v * 3 + 2] + oz;
        return wipes.some(w => (x - w.x) ** 2 + (z - w.z) ** 2 < w.rad * w.rad) || (road && layAt(x, z));
      };
    const W = wipes.filter(w => w.x + w.rad > g.x0 && w.x - w.rad < g.x1 && w.z + w.rad > g.z0 && w.z - w.rad < g.z1);
    if (!W.length && !g.i0 && !(road && lays.length)) return;
    if (!ix) {
      for (let t = 0; t < nT; t++) {
        const a = t * 3;
        if (inW(a) || inW(a + 1) || inW(a + 2)) for (let q = 0; q < 9; q++) A[a * 3 + q] = q % 3 === 1 ? -5000 : p0[a * 3 + (q % 3)];
      }
      return;
    }
    const wv = new Uint8Array(A.length / 3);
    for (let v = 0; v < wv.length; v++) wv[v] = inW(v) ? 1 : 0;
    if (!g.i0) g.i0 = ix.slice(); // an indexed mesh: its erased triangles point at one corner (nothing drawn)
    for (let t = 0; t < nT; t++) {
      const a = g.i0[t * 3],
        b = g.i0[t * 3 + 1],
        c = g.i0[t * 3 + 2],
        cut = wv[a] || wv[b] || wv[c];
      ix[t * 3] = a;
      ix[t * 3 + 1] = cut ? a : b;
      ix[t * 3 + 2] = cut ? a : c;
    }
    g.o.geometry.index.needsUpdate = true;
  }

  /* ---------- The ground mesh and the height caches ---------- */
  const col = new THREE.Color();
  function groundCells(rects, colours) {
    const N = P.parts.near,
      w = N.gx + 1,
      { position: pos, normal: nor, color: cc } = P.parts.ground.geometry.attributes;
    let touched = false;
    const each = (m, fn) => {
      for (const r of rects) {
        const a0 = Math.max(0, Math.floor((r[0] - N.x0) / N.sx) - m),
          a1 = Math.min(N.gx, Math.ceil((r[2] - N.x0) / N.sx) + m),
          b0 = Math.max(0, Math.floor((r[1] - N.z0) / N.sz) - m),
          b1 = Math.min(N.gz, Math.ceil((r[3] - N.z0) / N.sz) + m);
        for (let b = b0; b <= b1; b++)
          for (let a = a0; a <= a1; a++) {
            touched = true;
            fn(a, b, b * w + a);
          }
      }
    };
    each(0, (a, b, i) => {
      N.h[i] = shift(N.x0 + a * N.sx, N.z0 + b * N.sz, P.near[i]);
      pos.array[i * 3 + 1] = N.h[i];
    });
    if (touched) {
      const asBuilt = (a, b) => {
        // no height changed at this point or right round it
        for (let q = Math.max(0, b - 1); q <= Math.min(N.gz, b + 1); q++)
          for (let p = Math.max(0, a - 1); p <= Math.min(N.gx, a + 1); p++) if (N.h[q * w + p] !== P.near[q * w + p]) return false;
        return true;
      };
      each(1, (a, b, i) => {
        if (asBuilt(a, b)) {
          for (let q = i * 3; q < i * 3 + 3; q++) nor.array[q] = P.normals[q]; // (the game's own way to work them out differs a little)
          return;
        }
        const l = N.h[i - (a > 0 ? 1 : 0)],
          r = N.h[i + (a < N.gx ? 1 : 0)],
          u = N.h[i - (b > 0 ? w : 0)],
          d = N.h[i + (b < N.gz ? w : 0)],
          gx = (r - l) / (2 * N.sx),
          gz = (d - u) / (2 * N.sz),
          k = 1 / Math.sqrt(gx * gx + 1 + gz * gz);
        nor.array[i * 3] = -gx * k;
        nor.array[i * 3 + 1] = k;
        nor.array[i * 3 + 2] = -gz * k;
      });
      if (colours)
        each(colours === 2 ? 2 : 6, (a, b, i) => {
          P.parts.shadeGround(N.x0 + a * N.sx, N.h[i], N.z0 + b * N.sz, nor.array[i * 3 + 1], col);
          cc.array[i * 3] = col.r;
          cc.array[i * 3 + 1] = col.g;
          cc.array[i * 3 + 2] = col.b;
        });
      pos.needsUpdate = nor.needsUpdate = cc.needsUpdate = true;
    }
    for (const [G, B] of [
      [P.parts.mid, P.mid],
      [P.parts.far, P.far]
    ]) {
      if (!B) continue;
      const gw = G.gx + 1;
      for (const r of rects) {
        const a0 = Math.max(0, Math.floor((r[0] - G.x0) / G.sx)),
          a1 = Math.min(G.gx, Math.ceil((r[2] - G.x0) / G.sx)),
          b0 = Math.max(0, Math.floor((r[1] - G.z0) / G.sz)),
          b1 = Math.min(G.gz, Math.ceil((r[3] - G.z0) / G.sz));
        for (let b = b0; b <= b1; b++)
          for (let a = a0; a <= a1; a++) {
            const i = b * gw + a;
            G.h[i] = shift(G.x0 + a * G.sx, G.z0 + b * G.sz, B[i]);
          }
      }
    }
  }

  /* ---------- Loose road laid on the ground ('lay' items): its triangles are cut out, split small and drawn again on the ground ---------- */
  let layG = null,
    laySig = '';
  const layAt = (x, z) => {
    for (const l of at(idx.lay, x, z)) if ((x - l.x) ** 2 + (z - l.z) ** 2 < l.rad * l.rad) return true;
    return false;
  };
  S.laid = layAt;
  function buildLays(rects) {
    const sig = P.uid + JSON.stringify([lays.map(l => [l.x, l.z, l.rad]), wipes.map(w => [w.x, w.z, w.rad])]);
    if (
      sig === laySig &&
      !lays.some(l => rects.some(r => r[0] <= l.x + l.rad && r[2] >= l.x - l.rad && r[1] <= l.z + l.rad && r[3] >= l.z - l.rad))
    )
      return;
    laySig = sig;
    if (layG) {
      layG.traverse(o => {
        if (o.geometry) o.geometry.dispose();
      });
      if (layG.parent) layG.parent.remove(layG);
    }
    layG = null;
    if (!lays.length) return;
    layG = new THREE.Group();
    layG.userData.sys = true;
    P.parts.group.add(layG);
    const gone = (x, z) => wipes.some(w => (x - w.x) ** 2 + (z - w.z) ** 2 < w.rad * w.rad);
    for (const g of P.big) {
      if (!isRoad(g.o) || !lays.some(l => l.x + l.rad > g.x0 && l.x - l.rad < g.x1 && l.z + l.rad > g.z0 && l.z - l.rad < g.z1)) continue;
      const geo = g.o.geometry,
        p0 = g.p0 || geo.attributes.position.array,
        ix = g.i0 || (geo.index && geo.index.array),
        mw = g.o.matrixWorld.elements,
        ox = g.idn ? 0 : mw[12],
        oz = g.idn ? 0 : mw[14],
        out = [],
        up = 0.03 * Math.abs(g.o.material.polygonOffsetFactor || 0),
        nT = (ix ? ix.length : p0.length / 3) / 3;
      const vt = v => {
          const x = p0[v * 3] + ox,
            z = p0[v * 3 + 2] + oz,
            b = baseH(x, z);
          return [x, p0[v * 3 + 1] + shift(x, z, b) - b, z];
        },
        mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
        len = (a, b) => (a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2;
      const cut = (a, b, d, n) => {
        const ab = len(a, b),
          bd = len(b, d),
          da = len(d, a),
          m = Math.max(ab, bd, da);
        if (m < 100 || n > 12) {
          out.push(a, b, d);
          return;
        }
        if (m === ab) {
          const q = mid(a, b);
          cut(a, q, d, n + 1);
          cut(q, b, d, n + 1);
        } else if (m === bd) {
          const q = mid(b, d);
          cut(a, b, q, n + 1);
          cut(a, q, d, n + 1);
        } else {
          const q = mid(d, a);
          cut(a, b, q, n + 1);
          cut(q, b, d, n + 1);
        }
      };
      for (let t = 0; t < nT; t++) {
        const V = [0, 1, 2].map(q => vt(ix ? ix[t * 3 + q] : t * 3 + q));
        if (V.some(v => layAt(v[0], v[2])) && !V.some(v => gone(v[0], v[2]))) cut(V[0], V[1], V[2], 0);
      }
      if (!out.length) continue;
      const pos = new Float32Array(out.length * 3),
        seen = new Map();
      out.forEach((v, i) => {
        const k = v[0].toFixed(2) + ',' + v[2].toFixed(2) + ',' + v[1].toFixed(1);
        let y = seen.get(k);
        if (y === undefined) {
          let w = 0;
          for (const l of at(idx.lay, v[0], v[2])) w = Math.max(w, smooth(l.rad, l.rad * 0.75, Math.hypot(v[0] - l.x, v[2] - l.z)));
          y =
            w > 0
              ? lerp(
                  v[1],
                  Math.max(
                    drawTop(v[0], v[2]),
                    drawTop(v[0] + 3, v[2]),
                    drawTop(v[0] - 3, v[2]),
                    drawTop(v[0], v[2] + 3),
                    drawTop(v[0], v[2] - 3)
                  ) +
                    0.16 +
                    up,
                  w
                )
              : v[1];
          seen.set(k, y);
        }
        pos[i * 3] = v[0];
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = v[2];
      });
      const ge = new THREE.BufferGeometry();
      ge.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      ge.computeVertexNormals();
      const m = new THREE.Mesh(ge, g.o.material);
      m.receiveShadow = true;
      layG.add(m);
    }
  }

  /* ---------- Added pieces ---------- */
  let edG = null;
  const edBoxes = new Set();
  const lineMat = new Map(),
    lmat = (hex, o) => {
      const k = hex + JSON.stringify(o || {});
      if (!lineMat.has(k)) lineMat.set(k, new THREE.MeshLambertMaterial(Object.assign({ color: U.lin(hex) }, o)));
      return lineMat.get(k);
    };
  const box = (x, z, hw, hd, y0, y1, rot, kind, item) => {
    const b = { item, x, z, hw, hd, y0, y1, c: Math.cos(rot || 0), s: Math.sin(rot || 0), r: Math.hypot(hw, hd), kind };
    edBoxes.add(b);
    P.parts.boxes.push(b);
    return b;
  };
  S.pathPts = (it, step) => {
    // the line's points, smoothed for roads and streams, every step metres
    const ln = SW.pieces.byKey[it.k].line;
    if (it.pts.length < 2) return [];
    if (ln.w)
      return U.makePath(
        it.pts.length === 2 ? [it.pts[0], [(it.pts[0][0] + it.pts[1][0]) / 2, (it.pts[0][1] + it.pts[1][1]) / 2], it.pts[1]] : it.pts,
        step
      ).pts;
    const out = [];
    for (let i = 1; i < it.pts.length; i++) {
      const [ax, az] = it.pts[i - 1],
        [bx, bz] = it.pts[i],
        L = Math.hypot(bx - ax, bz - az),
        n = Math.max(1, Math.round(L / step)),
        tx = (bx - ax) / (L || 1),
        tz = (bz - az) / (L || 1);
      for (let q = i > 1 ? 1 : 0; q <= n; q++) out.push({ x: lerp(ax, bx, q / n), z: lerp(az, bz, q / n), tx, tz });
    }
    return out;
  };
  function buildLine(it, add, treesOut) {
    const ln = SW.pieces.byKey[it.k].line,
      g = (x, z) => E.gridH(x, z);
    if (ln.w) {
      const w = it.w || ln.w,
        pts = S.pathPts(it, Math.min(6, Math.max(3, w)));
      if (pts.length < 2) return;
      const nA = 2 + Math.ceil(w / 5),
        Ps = [],
        I = [];
      pts.forEach((p, i) => {
        for (let q = 0; q < nA; q++) {
          const o = (q / (nA - 1) - 0.5) * w,
            x = p.x - p.tz * o,
            z = p.z + p.tx * o;
          Ps.push(x, drawTop(x, z) + 0.14, z);
          if (i && q) {
            const a = i * nA + q;
            I.push(a - nA - 1, a - nA, a - 1, a - nA, a, a - 1);
          }
        }
      });
      const ge = new THREE.BufferGeometry();
      ge.setAttribute('position', new THREE.Float32BufferAttribute(Ps, 3));
      ge.setIndex(I);
      ge.computeVertexNormals();
      add(
        new THREE.Mesh(
          ge,
          lmat(it.c || ln.color, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
        ),
        false,
        true
      );
      return;
    }
    if (ln.trees) {
      const r = U.makeRand(it.seed * 977 + 5),
        tints = [0xe6dccb, 0xbfcfd6, 0xd8c8a4, 0xc9b6a6];
      for (const p of S.pathPts(it, ln.trees))
        if (ln.along)
          treesOut.push({
            k: ln.kind,
            x: p.x,
            z: p.z,
            r: Math.atan2(-p.tz, p.tx),
            s: ln.kind === 'house' ? 1 : 0.9 + r() * 0.25,
            c: ln.kind === 'house' ? tints[Math.floor(r() * 4)] : undefined,
            src: it
          });
        else treesOut.push({ k: ln.kind, x: p.x + (r() - 0.5) * 4, z: p.z + (r() - 0.5) * 4, r: r() * 6.28, s: 0.7 + r() * 0.6 });
      return;
    }
    const pts = S.pathPts(it, ln.posts),
      H = ln.postH,
      post = new THREE.InstancedMesh(ln.cable ? postGeo(0.16) : postGeo(0.07), lmat(ln.color), pts.length),
      m = new THREE.Matrix4();
    pts.forEach((p, i) => {
      p.y = g(p.x, p.z);
      m.makeScale(1, H, 1).setPosition(p.x, p.y - 0.3, p.z);
      post.setMatrixAt(i, m);
    });
    post.frustumCulled = false;
    add(post, true, true);
    if (ln.rails) {
      const n = (pts.length - 1) * ln.rails.length,
        rl = new THREE.InstancedMesh(railGeo(), lmat(ln.color), Math.max(1, n)),
        q = new THREE.Quaternion(),
        a = new V3(),
        d = new V3(),
        f = new V3(0, 0, 1),
        s = new V3();
      let k = 0;
      for (let i = 1; i < pts.length; i++)
        for (const h of ln.rails) {
          const A = pts[i - 1],
            B = pts[i];
          d.set(B.x - A.x, B.y - A.y, B.z - A.z);
          const L = d.length();
          a.set((A.x + B.x) / 2, (A.y + B.y) / 2 + h - 0.3 + 0.15, (A.z + B.z) / 2);
          m.compose(a, q.setFromUnitVectors(f, d.normalize()), s.set(1, 1, L));
          rl.setMatrixAt(k++, m);
        }
      rl.count = k;
      rl.frustumCulled = false;
      add(rl, true);
      for (let i = 1; i < pts.length; i += 3) {
        const A = pts[i - 1],
          B = pts[Math.min(pts.length - 1, i + 2)],
          L = Math.hypot(B.x - A.x, B.z - A.z);
        box(
          (A.x + B.x) / 2,
          (A.z + B.z) / 2,
          0.15,
          L / 2,
          Math.min(A.y, B.y) - 0.5,
          Math.max(A.y, B.y) + H,
          Math.atan2(B.x - A.x, B.z - A.z),
          'fence'
        );
      }
    }
    if (ln.cable) {
      const segs = P.parts.cables,
        V = [];
      for (let i = 1; i < pts.length; i++)
        for (const off of [-1, 0, 1]) {
          const A = pts[i - 1],
            B = pts[i],
            L = Math.hypot(B.x - A.x, B.z - A.z),
            nx = -(B.z - A.z) / (L || 1),
            nz = (B.x - A.x) / (L || 1),
            N = Math.max(4, Math.ceil(L / 14));
          let pv = null;
          for (let q = 0; q <= N; q++) {
            const t = q / N,
              c = new V3(
                lerp(A.x, B.x, t) + nx * off,
                lerp(A.y, B.y, t) + H - 0.8 - L * ln.wires * 4 * t * (1 - t),
                lerp(A.z, B.z, t) + nz * off
              );
            if (pv) {
              V.push(pv.x, pv.y, pv.z, c.x, c.y, c.z);
              segs.push({ a: pv, b: c, l: pv.distanceTo(c), ed: true });
            }
            pv = c;
          }
        }
      const ge = new THREE.BufferGeometry();
      ge.setAttribute('position', new THREE.Float32BufferAttribute(V, 3));
      add(new THREE.LineSegments(ge, wireMat));
      for (const p of pts) box(p.x, p.z, 0.3, 0.3, p.y - 1, p.y + H, 0, 'power pole');
    }
  }
  const wireMat = new THREE.LineBasicMaterial({ color: 0x2b2e33 });
  const pg = {},
    postGeo = r =>
      pg[r] ||
      (pg[r] = (() => {
        const g = new THREE.CylinderGeometry(r, r, 1, 6);
        g.translate(0, 0.5, 0);
        return g;
      })()),
    railGeo = () => pg.rail || (pg.rail = new THREE.BoxGeometry(0.05, 0.1, 1));
  const drawTop = (x, z) => {
    const a = S.api;
    return a ? a.drawnH(x, z) : E.gridH(x, z);
  };
  const jitter = (id, n) => U.hash(id * 7 + n, id * 13 - n);
  S.rampMesh = it => {
    // the deck and what holds it up, in the item's own frame
    const g = new THREE.Group(),
      y0 = rampInfo(it),
      L = it.len,
      w = it.w,
      a = Math.atan(it.slope),
      len = L / Math.cos(a),
      deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, len), lmat(it.c || 0xb9b5ad));
    deck.position.set(0, (it.slope * L) / 2 - 0.15 / Math.cos(a), L / 2);
    deck.rotation.x = -a;
    g.add(deck);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.5), lmat(0xd01818));
    lip.position.set(0, it.slope * 0.28 + 0.03, 0.28);
    lip.rotation.x = -a;
    g.add(lip);
    for (let v = 0.4; v < L; v += Math.max(2.5, L / 6))
      for (const sd of [-0.46, 0.46]) {
        const p = S.toWorld(it, sd * w, v),
          gy = groundH(p.x, p.z),
          h = y0 + it.slope * v - gy;
        if (h < 0.7) continue;
        const post = new THREE.Mesh(postGeo(0.12), lmat(0x5e412c));
        post.scale.set(1, h + 0.5, 1);
        post.position.set(sd * w, gy - y0 - 0.6, v);
        g.add(post);
      }
    g.traverse(o => {
      o.castShadow = o.receiveShadow = true;
    });
    g.position.set(it.x, y0, it.z);
    g.rotation.y = it.r || 0;
    return g;
  };
  function rebuildItems() {
    const parts = P.parts;
    if (edG) {
      edG.traverse(o => {
        if (o.geometry && !o.geometry.userData.keep && !Object.values(pg).includes(o.geometry)) o.geometry.dispose();
      });
      if (edG.parent) edG.parent.remove(edG);
    }
    edG = new THREE.Group();
    edG.userData.sys = true;
    parts.group.add(edG);
    if (edBoxes.size) {
      let k = 0;
      for (const b of parts.boxes) if (!edBoxes.has(b)) parts.boxes[k++] = b;
      parts.boxes.length = k;
      edBoxes.clear();
    }
    {
      let k = 0;
      for (const s of parts.cables) if (!s.ed) parts.cables[k++] = s;
      parts.cables.length = k;
    }
    parts.cutTrees(P.treesN);
    if (!S.on) {
      parts.hashBoxes();
      return;
    }
    const add = (o, c, r) => {
        o.castShadow = !!c;
        o.receiveShadow = !!r;
        edG.add(o);
        return o;
      },
      kinds = new Map(),
      extra = [];
    for (const it of S.items) if (it.t === 'path' && !it.off && it.pts.length > 1 && SW.pieces.byKey[it.k]) buildLine(it, add, extra);
    const obj = o => {
      if (!SW.pieces.byKey[o.k] || !SW.pieces.byKey[o.k].build) return;
      if (!kinds.has(o.k)) kinds.set(o.k, []);
      kinds.get(o.k).push(o);
    };
    for (const it of S.items) if (it.t === 'obj' && !it.off) obj(it);
    extra.forEach(obj);
    for (const it of origs)
      if (it.as && !it.off) {
        // an original building shown as another piece, fitted to its footprint
        const pc = SW.pieces.byKey[it.as],
          b = pc && pc.solid && pc.solid[0];
        if (!b) continue;
        const k = it.ns || 1,
          w = it.hw / 0.62,
          d = it.hd / 0.575;
        obj({
          k: it.as,
          x: it.nx === undefined ? it.x : it.nx,
          z: it.nz === undefined ? it.z : it.nz,
          r: (it.rot || 0) + (it.nr || 0),
          s: 1,
          sx: (k * w) / (2 * b[0]),
          sz: (k * d) / (2 * b[1]),
          sy: (k * (it.ah || clamp(3 + Math.min(w, d) * 0.12, 4, 11))) / b[2],
          y: S.seatY(it) + (it.ny || 0),
          c: it.c,
          src: it
        });
      }
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      p = new V3(),
      s = new V3(),
      c = new THREE.Color();
    for (const [k, list] of kinds) {
      const pc = SW.pieces.byKey[k],
        im = new THREE.InstancedMesh(SW.pieces.geometry(k), SW.pieces.material(), list.length);
      im.frustumCulled = false;
      im.userData.items = list;
      list.forEach((o, i) => {
        const y = o.y !== undefined ? o.y : E.gridH(o.x, o.z) + (o.dy || 0),
          sc = o.s || 1;
        m.compose(p.set(o.x, y, o.z), q.setFromAxisAngle(UP, o.r || 0), s.set(sc * (o.sx || 1), sc * (o.sy || 1), sc * (o.sz || 1)));
        im.setMatrixAt(i, m);
        if (pc.tree) {
          const v = 0.85 + 0.3 * U.hash(Math.round(o.x * 3), Math.round(o.z * 3));
          c.setRGB(v, v, v);
          parts.addTree({ x: o.x, y: y - 0.5, z: o.z, s: sc, s2: sc });
        } else c.copy(U.lin(o.c !== undefined ? o.c : pc.tint || 0xffffff));
        im.setColorAt(i, c);
        if (Array.isArray(pc.solid))
          for (const [w, d, h, bx, bz] of pc.solid) {
            const r = o.r || 0,
              kx = sc * (o.sx || 1),
              kz = sc * (o.sz || 1);
            box(
              o.x + Math.cos(r) * bx * kx + Math.sin(r) * bz * kz,
              o.z - Math.sin(r) * bx * kx + Math.cos(r) * bz * kz,
              w * kx,
              d * kz,
              y - 1,
              y + h * sc * (o.sy || 1),
              r,
              pc.group === 'Buildings' ? 'chalet' : pc.name.toLowerCase(),
              o.src || o
            );
          }
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      add(im, true, true);
    }
    for (const it of S.items) if (it.t === 'ramp' && !it.off && !it.bare) edG.add(S.rampMesh(it));
    edG.traverse(o => {
      if (o.material && o.material.isMeshLambertMaterial) SW.cloudShade.add(o.material);
    });
    parts.hashBoxes();
    S.group = edG;
  }

  /* ---------- Turnpoint task: flown as a cross-country task of its own ---------- */
  const TASK = (S.TASK = 'edt'); // its mode key
  S.tps = () => S.items.filter(i => i.t === 'tp' && !i.off).sort((a, b) => a.n - b.n);
  function taskDef() {
    const T = S.tps();
    if (T.length < 1) return null;
    const pt = t => ({ x: t.x, z: t.z, r: t.rad, name: (t.name || 'TP').toUpperCase() }),
      g = T[T.length - 1];
    return {
      name: S.task.name,
      short: S.task.name,
      sub: `${T.length} turnpoints`,
      solo: true,
      ref: 1500,
      base: S.task.base || undefined,
      tps: T.slice(0, -1).map(pt),
      goal: pt(g)
    };
  }
  const listTask = () => SW.SPORT.includes(TASK) || SW.SPORT.push(TASK); // so the game flies the mode as a cross-country task
  function buildTask() {
    const t = S.on ? taskDef() : null;
    if (!t && !SW.xc.has(TASK)) return;
    SW.xc.addTask(TASK, t);
    if (!t) return;
    listTask();
    if (E.mode === TASK) SW.xc.select(TASK);
  }
  S.buildTask = buildTask;

  /* ---------- Race gates: with any set here, they are the site's race; else the site's own stay, stood on the ground as it is now ---------- */
  S.gates = () => S.items.filter(i => i.t === 'gate' && !i.off).sort((a, b) => a.n - b.n);
  const gateDef = i =>
    i.k === 'ring'
      ? { type: 'ring', x: i.x, z: i.z, y: E.gridH(i.x, i.z) + i.up, r: i.rad }
      : { type: 'poles', x: i.x, z: i.z, width: i.w, h: i.h };
  S.siteGates = () => {
    const W = SW.worlds[S.site];
    return W.gates ? W.gates() : [];
  };
  let raceSig = '';
  function buildRace() {
    const own1 = S.gates(),
      defs = own1.length ? own1.map(gateDef) : S.siteGates(),
      sig = JSON.stringify(defs.map(d => [d.type, d.x, d.z, d.y, d.r, d.width, d.h, E.gridH(d.x, d.z)]));
    if (sig === raceSig) return;
    raceSig = sig;
    E.setGates(defs);
  }
  const raceMenu = (k, d) => {
    const n = d && d.items ? d.items.filter(i => i.t === 'gate' && !i.off).length : 0;
    if (n && d.task && d.task.race && SW.worlds[k]) SW.worlds[k].race = { name: 'Race', sub: `${n} gates` };
  };

  /* ---------- Launch spot: a ramp marked as the site's launch ---------- */
  S.launchFrom = null; // the editor's test flights can pick any ramp or spot for one flight
  function setStart() {
    const W = SW.worlds[S.site],
      o = own[S.site];
    if (!W || !o.start) return;
    const it = S.on ? S.launchFrom || S.items.find(i => i.t === 'ramp' && i.launch && !i.off) : null;
    if (!it) {
      Object.defineProperty(W, 'start', o.start);
      W.ramp = o.ramp;
      return;
    }
    const r = it.r || 0,
      dx = -Math.sin(r),
      dz = -Math.cos(r),
      back = Math.max(3, it.len - 2),
      p = S.toWorld(it, 0, it.bare ? 0 : back);
    Object.defineProperty(W, 'start', {
      configurable: true,
      enumerable: true,
      writable: true,
      value: { x: p.x, z: p.z, dx, dz, runLen: it.bare ? 9 : back + 1 }
    });
    W.ramp = undefined;
  }
  S.setStart = setStart;

  /* ---------- Bringing the loaded world up to date ---------- */
  // rects: the areas that changed ([x0, z0, x1, z1]); o.live: a brush is moving (ground only, colours later)
  S.refresh = (rects, o = {}) => {
    if (!P || S.site !== E.world.key) return;
    rects = rects.filter(Boolean);
    if (!rects.length) return;
    reindex();
    origs = S.items.filter(i => i.t === 'orig' && !i.tree);
    cuts = S.items.filter(i => i.t === 'orig' && i.tree);
    wipes = S.items.filter(i => i.t === 'wipe');
    lays = S.items.filter(i => i.t === 'lay');
    liftT = S.items.filter(i => i.t === 'lift' && i.k !== 'zone' && !i.off);
    liftZ = S.items.filter(i => i.t === 'lift' && i.k === 'zone' && !i.off);
    for (const it of S.items) {
      delete it._y;
      delete it._g;
    }
    if (!o.itemsOnly) {
      groundCells(rects, !o.live);
      if (o.live) return;
      for (const r of Object.values(SW.ridgeLift.inst)) r.reset();
      P.parts.tiles.redo(rects);
      SW.canopy.redo(rects);
    }
    applyParts(rects);
    buildLays(rects);
    rebuildItems();
    buildRace();
    buildTask();
    setStart();
  };
  S.allRects = () => [
    ...S.ground.rects(),
    ...S.forest.rects(),
    ...S.paint.rects(),
    ...S.items.filter(i => !['tp', 'lift', 'gate'].includes(i.t)).map(S.bounds)
  ];
  S.empty = () => !S.items.length && !S.ground.m.size && !S.forest.m.size && !S.paint.m.size;
  S.itemsChanged = () => {
    S.refresh([[1e9, 1e9, 1e9, 1e9]], { itemsOnly: true });
  };

  /* ---------- File ---------- */
  S.toJSON = () => ({
    format: FORMAT,
    v: 1,
    site: S.site,
    base: window.SW_BUILD ? String(SW_BUILD.n) : '',
    task: S.task,
    items: S.items.map(i => {
      const o = {};
      for (const k in i) if (k[0] !== '_') o[k] = typeof i[k] === 'number' && k !== 'c' ? Math.round(i[k] * 1000) / 1000 : i[k];
      return o;
    }),
    ground: S.ground.json(),
    forest: S.forest.json(),
    paint: S.paint.json()
  });
  S.check = d => {
    if (!d || d.format !== FORMAT) return 'This is not a Sink or Soar edits file.';
    if (d.v > 1) return 'This file comes from a newer editor.';
    if (!SW.worlds[d.site]) return 'This file is for a site this build does not have.';
    return '';
  };
  const T_OK = ['obj', 'land', 'ramp', 'path', 'tp', 'gate', 'lift', 'orig', 'wipe', 'lay'],
    num = v => typeof v === 'number' && isFinite(v);
  const okItem = i =>
    i && T_OK.includes(i.t) && (i.t === 'path' ? Array.isArray(i.pts) && i.pts.every(p => num(p[0]) && num(p[1])) : num(i.x) && num(i.z));
  S.fromJSON = d => {
    S.ground.load(d && d.ground);
    S.forest.load(d && d.forest);
    S.paint.load(d && d.paint);
    S.task = Object.assign({ name: 'My task', base: 0 }, d && d.task);
    let id = 1;
    S.items = ((d && d.items) || [])
      .filter(okItem)
      .map(i => Object.assign({}, i, i.t === 'path' ? { pts: i.pts.map(p => p.slice(0, 2)) } : {}, { id: id++ }));
    S.nextId = id;
  };
  S.nextId = 1;

  const load0 = E.loadWorld;
  E.loadWorld = key => {
    S.on = false;
    S.site = key;
    P = null;
    edG = null;
    edBoxes.clear();
    S.launchFrom = null;
    if (own[key] && own[key].start) {
      Object.defineProperty(SW.worlds[key], 'start', own[key].start);
      SW.worlds[key].ramp = own[key].ramp;
    }
    load0(key);
    S.fromJSON(S.data[key]);
    raceSig = '';
    if (S.empty() && !S.editor) return;
    gather();
    S.on = true;
    const R = S.allRects();
    if (R.length) S.refresh(R);
    else S.itemsChanged();
    P.parts.redress();
  };
  for (const k in S.data) raceMenu(k, S.data[k]);
  if (Object.values(S.data).some(d => d && d.items && d.items.some(i => i.t === 'tp'))) listTask();
})();
