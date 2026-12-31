/* Max graphics: the tools that model the glider and the pilot out of formulas (no downloaded models).
   new Kit() collects parts into one geometry, so that a whole pilot is one draw call. Each part has:
     slot   what it is made of (render/ultra/craft-slots.js)
     bone   which moving part it follows: a number, or a function (u, v) -> [bone A, bone B, share of B] for cloth across a joint
     ao     0 a deep crease .. 1 open: a number or a function (u, v)
   The parts:
     sheet    a curved surface: f(u, v, out) gives its place for u, v in 0..1. Its normals come from the formula, so few faces look smooth
     loft     a body of rings along z, from a table of rows
     sweep    an outline drawn along a path: tubes, straps, piping
     lathe    turned parts: bolts, sleeves, pins
     box      a box with round edges
     blob     a body from a distance formula (sdf), for hands: smooth where fingers meet the palm
   Everything is in metres. Faces are seen from outside: u turns to the left about the way v goes; turn: true flips a sheet.
   Uses: THREE. Used by: render/ultra/craft-pilot.js, craft-frame.js, src/workshop/.
*/
(function () {
  'use strict';
  const X = SW.ultra || (SW.parts3d = SW.parts3d || {}), // (a phone's workshop: craft-slots.js)
    Vec = THREE.Vector3;
  const _a = new Vec(),
    _b = new Vec(),
    _c = new Vec(),
    _d = new Vec(),
    _n = new Vec(),
    _p = new Vec(),
    _last = new Vec(0, 1, 0);

  class Kit {
    constructor() {
      this.pos = [];
      this.nor = [];
      this.uv = [];
      this.what = []; // slot, ao
      this.bones = []; // bone A, bone B, share of B
      this.idx = [];
      this.M = null; // a Matrix4 that places what is added next
      this.N = new THREE.Matrix3();
    }
    place(m) {
      this.M = m;
      if (m) this.N.getNormalMatrix(m);
      return this;
    }
    point(p, n, u, v, slot, ao, bone) {
      if (this.M) {
        p.applyMatrix4(this.M);
        n.applyMatrix3(this.N).normalize();
      }
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push(u, v);
      this.what.push(slot, ao);
      if (typeof bone === 'number') this.bones.push(bone, bone, 0);
      else this.bones.push(bone[0], bone[1], bone[2]);
      return this.pos.length / 3 - 1;
    }
    // at: how u and v become the texture's place: (u, v) -> [x, y]
    sheet(nu, nv, f, { slot = 0, bone = 0, ao = 1, turn = false, at = null, us = null, vs = null } = {}) {
      const base = this.pos.length / 3,
        E = 1e-3,
        flip = this.M && this.M.determinant() < 0 ? !turn : turn;
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i <= nu; i++) {
          const u = us ? us[i] : i / nu,
            v = vs ? vs[j] : j / nv,
            vn = Math.min(1 - E * 2, Math.max(E * 2, v)); // (off the ends, where a ring may shrink to a point)
          f(u, v, _p);
          f(u + E, vn, _a);
          f(u - E, vn, _b);
          f(u, vn + E, _c);
          f(u, vn - E, _d);
          _a.sub(_b);
          _c.sub(_d);
          _n.crossVectors(_a, _c);
          if (_n.lengthSq() > 1e-22) _n.normalize();
          else _n.copy(_last).multiplyScalar(turn ? -1 : 1); // (a corner drawn out to a point: as its neighbour)
          if (turn) _n.negate();
          _last.copy(_n);
          const t = at ? at(u, v) : [u, v];
          this.point(
            _p,
            _n,
            t[0],
            t[1],
            typeof slot === 'function' ? slot(u, v) : slot,
            typeof ao === 'function' ? ao(u, v) : ao,
            typeof bone === 'function' ? bone(u, v) : bone
          );
        }
      const w = nu + 1;
      for (let j = 0; j < nv; j++)
        for (let i = 0; i < nu; i++) {
          const a = base + j * w + i,
            b = a + 1,
            c = a + w,
            d = c + 1;
          if (flip) this.idx.push(a, c, b, b, c, d);
          else this.idx.push(a, b, c, b, d, c);
        }
      return this;
    }
    /* A body of rings along z. rows: [z, half width, half height up, half height down, middle y]. square: 2 an ellipse, more: boxier.
       bend(u, v, out, a): moves a point after it is placed (a: its angle, 0 the +x side, a quarter turn the top). */
    loft(rows, { seg = 40, steps = 48, square = 2.3, bend = null, from = 0, to = 1, ...o } = {}) {
      const R = rowsAt(rows),
        r = [0, 0, 0, 0, 0],
        e = 2 / square;
      const f = (u, v, out) => {
        const a = (from + (to - from) * u) * Math.PI * 2,
          c = Math.cos(a),
          s = Math.sin(a);
        R(v, r);
        out.set(
          Math.sign(c) * Math.pow(Math.abs(c), e) * Math.max(0, r[1]),
          r[4] + Math.sign(s) * Math.pow(Math.abs(s), e) * Math.max(0, s > 0 ? r[2] : r[3]),
          r[0]
        );
        if (bend) bend(u, v, out, a);
      };
      // rings run the other way round when z grows: u to the left about +z
      return this.sheet(seg, steps, f, o);
    }
    /* An outline drawn along a path. path(t, out): the middle line; up(t, out): which way the outline's y points, about; section(u, t, xy): the
       outline (m), u round it to the left. caps: close the ends. uv: metres round and along. */
    sweep(path, up, section, { steps = 24, seg = 12, caps = false, round = 1, long = 1, ...o } = {}) {
      const T = new Vec(),
        S = new Vec(),
        U = new Vec(),
        q = new Vec(),
        xy = [0, 0];
      const f = (u, v, out) => {
        path(Math.min(1, v + 2e-3), T);
        path(Math.max(0, v - 2e-3), q);
        T.sub(q).normalize();
        up(v, U);
        S.crossVectors(U, T).normalize();
        U.crossVectors(T, S);
        path(v, q);
        section(u, v, xy);
        out.copy(q).addScaledVector(S, xy[0]).addScaledVector(U, xy[1]);
      };
      this.sheet(seg, steps, f, { at: (u, v) => [u * round, v * long], ...o });
      if (caps)
        for (const end of [0, 1]) {
          const inner = (u, v, out) => {
            f(u, end, out);
            path(end, q);
            out.lerp(q, end ? v : 1 - v);
          };
          this.sheet(seg, 1, inner, { ...o, at: () => [0, 0] });
        }
      return this;
    }
    // A round tube: r in metres, or a function of t.
    tube(path, up, r, o = {}) {
      const R = typeof r === 'function' ? r : () => r;
      return this.sweep(
        path,
        up,
        (u, t, xy) => {
          xy[0] = Math.cos(u * Math.PI * 2) * R(t);
          xy[1] = Math.sin(u * Math.PI * 2) * R(t);
        },
        { round: 2 * Math.PI * (typeof r === 'number' ? r : R(0.5)), ...o }
      );
    }
    // A strap: wide along the outline's x, thick along its y, with rounded edges.
    strap(path, up, wide, thick, o = {}) {
      return this.sweep(
        path,
        up,
        (u, t, xy) => {
          const a = u * Math.PI * 2,
            c = Math.cos(a),
            s = Math.sin(a);
          xy[0] = Math.sign(c) * Math.pow(Math.abs(c), 0.25) * wide * 0.5;
          xy[1] = Math.sign(s) * Math.pow(Math.abs(s), 0.6) * thick * 0.5;
        },
        { seg: 16, round: 2 * wide, ...o }
      );
    }
    /* Turned parts round the y axis. profile: [radius, y] from the bottom up; every step keeps its own edge, so corners stay sharp.
       sides: 6 for a nut, more for round; m: a Matrix4 that puts it in place. */
    lathe(profile, m, { sides = 20, ...o } = {}) {
      const before = this.M,
        flat = sides < 9;
      this.place(before ? before.clone().multiply(m) : m);
      for (let k = 0; k + 1 < profile.length; k++) {
        const [r0, y0] = profile[k],
          [r1, y1] = profile[k + 1];
        if (flat)
          for (let i = 0; i < sides; i++) {
            const a0 = (i / sides) * Math.PI * 2,
              a1 = ((i + 1) / sides) * Math.PI * 2;
            this.sheet(
              1,
              1,
              (u, v, out) => {
                const r = r0 + (r1 - r0) * v;
                out.set(
                  r * (Math.sin(a0) * (1 - u) + Math.sin(a1) * u),
                  y0 + (y1 - y0) * v,
                  r * (Math.cos(a0) * (1 - u) + Math.cos(a1) * u)
                );
              },
              { ...o, at: (u, v) => [r0 * (a0 + (a1 - a0) * u), y0 + (y1 - y0) * v] }
            );
          }
        else
          this.sheet(
            sides,
            1,
            (u, v, out) => {
              const r = r0 + (r1 - r0) * v,
                a = u * Math.PI * 2;
              out.set(r * Math.sin(a), y0 + (y1 - y0) * v, r * Math.cos(a));
            },
            { ...o, at: (u, v) => [Math.max(r0, r1) * u * 6.2832, y0 + (y1 - y0) * v] }
          );
      }
      return this.place(before);
    }
    // A box of w x h x d (m) with edges rounded by r, placed by m.
    box(w, h, d, r, m, { arcs = 3, ...o } = {}) {
      const before = this.M,
        half = [w / 2, h / 2, d / 2];
      this.place(before ? before.clone().multiply(m) : m);
      const line = k => {
        // (45 degrees of each edge's round belong to each of its two faces)
        const tan = [];
        for (let i = 0; i <= arcs; i++) tan.push(-half[k] + r - r * Math.tan((1 - i / arcs) * (Math.PI / 4)));
        return [...tan, ...tan.map(t => -t).reverse()];
      };
      const L = [line(0), line(1), line(2)],
        q = new Vec(),
        n = new Vec();
      for (let k = 0; k < 3; k++)
        for (const sd of [-1, 1]) {
          const a = (k + 1) % 3,
            b = (k + 2) % 3,
            base = this.pos.length / 3,
            nu = L[a].length,
            nv = L[b].length;
          for (let j = 0; j < nv; j++)
            for (let i = 0; i < nu; i++) {
              const p = [0, 0, 0];
              p[k] = sd * half[k];
              p[a] = L[a][i];
              p[b] = L[b][j];
              q.set(...p.map((c, s) => Math.max(-half[s] + r, Math.min(half[s] - r, c))));
              n.set(...p)
                .sub(q)
                .normalize();
              q.addScaledVector(n, r);
              this.point(q, n.clone(), p[a], p[b], o.slot || 0, o.ao == null ? 1 : o.ao, o.bone || 0);
            }
          for (let j = 0; j + 1 < nv; j++)
            for (let i = 0; i + 1 < nu; i++) {
              const A = base + j * nu + i;
              if (sd > 0) this.idx.push(A, A + 1, A + nu, A + 1, A + nu + 1, A + nu);
              else this.idx.push(A, A + nu, A + 1, A + 1, A + nu, A + nu + 1);
            }
        }
      return this.place(before);
    }
    // A ball stretched to half sizes rx, ry, rz.
    ball(x, y, z, rx, ry, rz, { seg = 20, ...o } = {}) {
      return this.sheet(
        seg,
        Math.max(6, seg >> 1),
        (u, v, out) => {
          const a = u * Math.PI * 2,
            b = (v - 0.5) * Math.PI;
          out.set(x + rx * Math.cos(b) * Math.sin(a), y + ry * Math.sin(b), z + rz * Math.cos(b) * Math.cos(a));
        },
        o
      );
    }
    /* A body from a distance formula: sdf(x, y, z) in metres, less than 0 inside. lo, hi: the corners of the space it fits in; step: how fine (m).
       o.slot(p) may depend on the place; o.at(p, n) -> the texture's place. */
    blob(sdf, lo, hi, step, o = {}) {
      const g = netOf(sdf, lo, hi, step),
        base = this.pos.length / 3,
        flip = this.M && this.M.determinant() < 0,
        p = new Vec(),
        n = new Vec(),
        at = new Vec();
      for (let i = 0; i < g.count; i++) {
        p.set(g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]);
        const e = step * 0.35;
        n.set(
          sdf(p.x + e, p.y, p.z) - sdf(p.x - e, p.y, p.z),
          sdf(p.x, p.y + e, p.z) - sdf(p.x, p.y - e, p.z),
          sdf(p.x, p.y, p.z + e) - sdf(p.x, p.y, p.z - e)
        ).normalize();
        // light that reaches a crease: how much room there is in front of the surface
        let open = 0;
        for (const d of [0.004, 0.009, 0.016]) open += Math.min(1, Math.max(0, sdf(p.x + n.x * d, p.y + n.y * d, p.z + n.z * d) / d));
        at.copy(p);
        const slot = typeof o.slot === 'function' ? o.slot(at) : o.slot || 0,
          bone = typeof o.bone === 'function' ? o.bone(at) : o.bone || 0;
        const t = o.at ? o.at(at, n) : [at.x, at.y];
        this.point(p, n, t[0], t[1], slot, 0.25 + 0.75 * (open / 3), bone);
      }
      for (let i = 0; i < g.idx.length; i += 3)
        if (flip) this.idx.push(base + g.idx[i], base + g.idx[i + 2], base + g.idx[i + 1]);
        else this.idx.push(base + g.idx[i], base + g.idx[i + 1], base + g.idx[i + 2]);
      return this;
    }
    get triangles() {
      return this.idx.length / 3;
    }
    geometry() {
      const g = new THREE.BufferGeometry(),
        add = (name, list, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
      add('position', this.pos, 3);
      add('normal', this.nor, 3);
      add('uv', this.uv, 2);
      add('aWhat', this.what, 2);
      add('aBone', this.bones, 3);
      g.setIndex(this.idx);
      return g;
    }
  }

  // Rows of numbers joined by a smooth curve: rowsAt(rows)(v, out), v 0..1 from the first row to the last, evenly by row number.
  function rowsAt(rows) {
    const n = rows.length - 1,
      w = rows[0].length;
    return (v, out) => {
      const x = Math.min(0.999999, Math.max(0, v)) * n,
        k = Math.floor(x),
        t = x - k,
        A = rows[Math.max(0, k - 1)],
        B = rows[k],
        C = rows[k + 1],
        D = rows[Math.min(n, k + 2)];
      for (let q = 0; q < w; q++) {
        const a = A[q],
          b = B[q],
          c = C[q],
          d = D[q];
        out[q] = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      }
      return out;
    };
  }
  // A curve y(x) through a table of [x, y], smooth and without overshoot.
  function curve(table) {
    return x => {
      let k = 0;
      while (k < table.length - 2 && x > table[k + 1][0]) k++;
      const [x0, y0] = table[k],
        [x1, y1] = table[k + 1],
        h = x1 - x0,
        t = Math.min(1, Math.max(0, (x - x0) / h)),
        s0 = (y1 - y0) / h,
        slope = (i, s) => {
          if (i <= 0 || i >= table.length - 1) return s;
          const a = (table[i][1] - table[i - 1][1]) / (table[i][0] - table[i - 1][0]),
            b = (table[i + 1][1] - table[i][1]) / (table[i + 1][0] - table[i][0]);
          return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
        },
        m0 = slope(k, s0) * h,
        m1 = slope(k + 1, s0) * h,
        t2 = t * t,
        t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1;
    };
  }

  // The same for several values at once: a table of [x, y1, y2, ...] -> x => [y1, y2, ...] (one list, used again on every call).
  function curves(table) {
    const F = table[0].slice(1).map((y, k) => curve(table.map(r => [r[0], r[k + 1]]))),
      out = F.map(() => 0);
    return x => {
      for (let k = 0; k < F.length; k++) out[k] = F[k](x);
      return out;
    };
  }

  /* The surface of a distance formula as faces: space is cut into cells; a cell that the surface passes through gets one point, in the middle of
     where it crosses the cell's edges, and neighbours are joined. Far from the surface only every 4th cell is worked out. */
  function netOf(sdf, lo, hi, step) {
    const nx = Math.ceil((hi[0] - lo[0]) / step) + 1,
      ny = Math.ceil((hi[1] - lo[1]) / step) + 1,
      nz = Math.ceil((hi[2] - lo[2]) / step) + 1,
      D = new Float32Array(nx * ny * nz),
      at = (i, j, k) => i + nx * (j + ny * k),
      B = 4;
    for (let k = 0; k < nz; k += B)
      for (let j = 0; j < ny; j += B)
        for (let i = 0; i < nx; i += B) {
          const h = ((B - 1) / 2) * step,
            mid = sdf(lo[0] + i * step + h, lo[1] + j * step + h, lo[2] + k * step + h),
            far = Math.abs(mid) > step * B * 1.25 + 0.002;
          for (let c = k; c < Math.min(nz, k + B); c++)
            for (let b = j; b < Math.min(ny, j + B); b++)
              for (let a = i; a < Math.min(nx, i + B); a++)
                D[at(a, b, c)] = far ? mid : sdf(lo[0] + a * step, lo[1] + b * step, lo[2] + c * step);
        }
    const pos = [],
      idx = [],
      id = new Int32Array(nx * ny * nz).fill(-1);
    let count = 0;
    for (let k = 0; k + 1 < nz; k++)
      for (let j = 0; j + 1 < ny; j++)
        for (let i = 0; i + 1 < nx; i++) {
          const v = [];
          let inside = 0;
          for (let q = 0; q < 8; q++) {
            v[q] = D[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))];
            if (v[q] < 0) inside++;
          }
          if (!inside || inside === 8) continue;
          let x = 0,
            y = 0,
            z = 0,
            n = 0;
          for (let a = 0; a < 8; a++)
            for (const bit of [1, 2, 4]) {
              const b = a | bit;
              if (b === a || v[a] < 0 === v[b] < 0) continue;
              const t = v[a] / (v[a] - v[b]);
              x += (a & 1) + (bit === 1 ? t : 0);
              y += ((a >> 1) & 1) + (bit === 2 ? t : 0);
              z += (a >> 2) + (bit === 4 ? t : 0);
              n++;
            }
          pos.push(lo[0] + (i + x / n) * step, lo[1] + (j + y / n) * step, lo[2] + (k + z / n) * step);
          id[at(i, j, k)] = count++;
        }
    const quad = (a, b, c, d, flip) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (flip) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    };
    for (let k = 1; k + 1 < nz; k++)
      for (let j = 1; j + 1 < ny; j++)
        for (let i = 1; i + 1 < nx; i++) {
          const d = D[at(i, j, k)] < 0;
          if (d !== D[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j - 1, k)], id[at(i, j, k)], !d);
          if (d !== D[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], d);
          if (d !== D[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i - 1, j, k)], id[at(i, j, k)], !d);
        }
    return { pos, idx, count };
  }

  // Places a part: its middle at p, its y axis along y, its z axis about along z.
  function stand(p, y, z = new Vec(0, 0, 1)) {
    const Y = y.clone().normalize(),
      Xa = new Vec().crossVectors(Y, z);
    if (Xa.lengthSq() < 1e-6) Xa.crossVectors(Y, new Vec(1, 0, 0));
    Xa.normalize();
    return new THREE.Matrix4().makeBasis(Xa, Y, new Vec().crossVectors(Xa, Y)).setPosition(p);
  }
  X.shapes = { Kit, rowsAt, curve, curves, stand };
})();
