/* What the gear that career mode sells looks like, under the office porch at the set-up area (ui/setup-shop.js): three harnesses that can be told apart,
   clothes, a helmet, a parachute, two varios, and parts and spares of a glider, each with its price tag.
   A piece is one mesh. Its shapes are made here from numbers, and what is on them (seams, zips, lettering, screens) is painted once on one picture that
   all the pieces share (ATLAS), so the whole shop takes one draw a piece.

     pieces()        { id: its mesh }, built new, each in its place
     table()         the mesh of the table, the rail and the stand that they lie and hang on
     tags(goods)     writes the price tags anew: { mesh, write(goods) }; goods as SW.career.goods() gives them
     sign()          the mesh of the sign over it all
     light(mesh, k)  lights a piece up: 0 as it lies there .. 1
   Everything is in meters from the floor under the porch at the brow: x along the brow, y up, z back from the brow. setup-shop.js puts it there.
   To change: PIECES says where a piece is, how it is turned and what it is made of; PAINT what is painted on it, each in its CELLS of the picture.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js (lerp, clamp), util/util.js, THREE (three.js r128, loaded from index.html). Used by: ui/setup-shop.js. */
'use strict';
SW.shopGear = (() => {
  const { lin } = SW.util,
    ATLAS = 2048,
    TABLE = 0.86, // m: the top of the table
    RAIL = 2.55,
    TAU = Math.PI * 2;
  // The places on the picture: [x, y, w, h] px. `plain` is white: what lies there has only its own color
  const CELLS = {
    pod: [0, 0, 512, 1024],
    libero: [512, 0, 512, 1024],
    tenax: [1024, 0, 512, 1024],
    jacket: [1536, 0, 512, 512],
    sleeve: [1536, 512, 256, 512],
    leg: [1792, 512, 256, 512],
    helmet: [0, 1024, 768, 512],
    vario: [768, 1024, 256, 320],
    nav: [1024, 1024, 256, 320],
    chute: [1280, 1024, 512, 512],
    carbon: [1792, 1024, 256, 256],
    plain: [1792, 1290, 64, 64],
    glove: [1792, 1370, 256, 160],
    label: [1792, 1540, 256, 72]
  };

  /* ---------- Shapes ----------
     A shape is { p, n, uv, c }: lists of triangles' corners. */
  const shape = () => ({ p: [], n: [], uv: [], c: [] });
  const uvOf = (cell, u, v) => {
    const [x, y, w, h] = CELLS[cell];
    return [(x + 1 + u * (w - 2)) / ATLAS, 1 - (y + 1 + v * (h - 2)) / ATLAS];
  };
  /* A skin: at(u, v) gives the place of the corner u (round, 0..1, the front at 0.5) and v (along, 0..1). Smooth all over. */
  function skin(at, nu, nv, { cell = 'plain', color = 0xffffff } = {}) {
    const s = shape(),
      e = 1e-3,
      col = lin(color),
      P = [],
      N = [],
      UV = [],
      a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      dv = new THREE.Vector3(),
      du = new THREE.Vector3();
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu,
          v = j / nv,
          w = clamp(v, 0.004, 0.996); // (at a closed end the corners meet in a point, which has no slope)
        P.push(at(u, v));
        dv.subVectors(a.set(...at(u, w + e)), b.set(...at(u, w - e)));
        du.subVectors(a.set(...at(u + e, w)), b.set(...at(u - e, w)));
        N.push(dv.cross(du).normalize().toArray());
        UV.push(uvOf(cell, u, v));
      }
    const row = nu + 1;
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const k = j * row + i;
        for (const q of [k, k + row, k + 1, k + 1, k + row, k + row + 1]) {
          s.p.push(...P[q]);
          s.n.push(...N[q]);
          s.uv.push(...UV[q]);
          s.c.push(col.r, col.g, col.b);
        }
      }
    return s;
  }
  // A number that runs smoothly through rows [[y, a, b, ...], ...] (y falling): the values of the columns at y
  function through(rows, y) {
    let i = 0;
    while (i < rows.length - 2 && y < rows[i + 1][0]) i++;
    const A = rows[i],
      B = rows[i + 1],
      span = B[0] - A[0],
      t = clamp((y - A[0]) / span, 0, 1),
      slope = (k, c) => (k > 0 && k < rows.length - 1 ? (rows[k + 1][c] - rows[k - 1][c]) / (rows[k + 1][0] - rows[k - 1][0]) : 0);
    return A.slice(1).map((_, c) => {
      c++;
      const t2 = t * t,
        t3 = t2 * t;
      return (
        (2 * t3 - 3 * t2 + 1) * A[c] +
        (t3 - 2 * t2 + t) * slope(i, c) * span +
        (3 * t2 - 2 * t3) * B[c] +
        (t3 - t2) * slope(i + 1, c) * span
      );
    });
  }
  // Round a corner: x and z at the angle t, a circle for p = 2 and ever more of a square above it
  const round = (t, p) => [Math.sin(t), Math.cos(t)].map(k => Math.sign(k) * Math.abs(k) ** (2 / p));
  /* A body that stands or hangs: rows of [y, half width, half depth, z of its middle] from the top down. fold(u, v): its size there times this */
  function body(rows, opts = {}) {
    const { p = 2, x = 0, fold = null, nu = 36, nv = 44 } = opts,
      full = rows.map(r => [r[0], r[1], r[2], r[3] || 0]),
      top = full[0][0],
      foot = full[full.length - 1][0];
    return skin(
      (u, v) => {
        const y = lerp(top, foot, v),
          [w, d, z] = through(full, y),
          [s, c] = round((u - 0.5) * TAU, p),
          k = fold ? fold(u, v) : 1;
        return [x + Math.max(0, w) * s * k, y, z + Math.max(0, d) * c * k];
      },
      nu,
      nv,
      opts
    );
  }
  /* A limb along points: size(v) gives its half width and half depth there, ref is the way its front faces */
  function limb(points, size, opts = {}) {
    const { ref = [0, 0, 1], p = 2, nu = 14, nv = 18, ends = 0 } = opts,
      curve = new THREE.CatmullRomCurve3(points.map(q => new THREE.Vector3(...q))),
      n = new THREE.Vector3(),
      side = new THREE.Vector3(),
      t = new THREE.Vector3(),
      c = new THREE.Vector3(),
      many = typeof size === 'number' ? () => [size, size] : size;
    return skin(
      (u, v) => {
        const k = clamp(v, 0, 1);
        curve.getPoint(k, c);
        curve.getTangent(clamp(k, 0.001, 0.999), t);
        n.set(...ref)
          .addScaledVector(t, -t.dot(n.set(...ref)))
          .normalize();
        side.crossVectors(n, t);
        let [w, d] = many(k);
        if (ends) {
          const near = clamp(Math.min(k, 1 - k) / ends, 0, 1), // (round ends, the last `ends` of its length)
            r = Math.sqrt(1 - (1 - near) ** 2);
          w *= r;
          d *= r;
        }
        const [s, q] = round((u - 0.5) * TAU, p);
        return [c.x + side.x * w * s + n.x * d * q, c.y + side.y * w * s + n.y * d * q, c.z + side.z * w * s + n.z * d * q];
      },
      nu,
      nv,
      opts
    );
  }
  const strap = (points, color, r = 0.014) => limb(points, () => [r * 1.5, r * 0.55], { color, nu: 8, nv: 16 });
  const cord = (points, color, r = 0.006) => limb(points, r, { color, nu: 6, nv: 16 });
  // Any of three.js's own shapes
  function from(geo, color, move) {
    const g = geo.index ? geo.toNonIndexed() : geo,
      s = shape(),
      col = lin(color),
      [u, v] = uvOf('plain', 0.5, 0.5);
    if (move) g.applyMatrix4(move);
    s.p = [...g.attributes.position.array];
    s.n = [...g.attributes.normal.array];
    for (let i = 0; i < g.attributes.position.count; i++) {
      s.uv.push(u, v);
      s.c.push(col.r, col.g, col.b);
    }
    return s;
  }
  const put = (x, y, z, rx = 0, ry = 0, rz = 0) =>
    new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
  const box = (w, h, d, color, x, y, z, rx, ry, rz) => from(new THREE.BoxGeometry(w, h, d), color, put(x, y, z, rx, ry, rz));
  const ring = (r, tube, color, x, y, z, rx, ry) => from(new THREE.TorusGeometry(r, tube, 8, 24), color, put(x, y, z, rx, ry));
  // A box with round corners, its face toward you
  function slab(w, h, d, r, color, x, y, z) {
    const s = new THREE.Shape(),
      a = w / 2 - r,
      b = h / 2 - r;
    s.absarc(a, b, r, 0, Math.PI / 2);
    s.absarc(-a, b, r, Math.PI / 2, Math.PI);
    s.absarc(-a, -b, r, Math.PI, 1.5 * Math.PI);
    s.absarc(a, -b, r, 1.5 * Math.PI, TAU);
    const edge = Math.min(r, d / 2) * 0.5,
      g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * edge, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 3, curveSegments: 6 }); // prettier-ignore
    return from(g, color, put(x, y, z - d / 2 + edge));
  }
  // A flat picture facing you: a cell
  function face(cell, w, h, x, y, z) {
    const s = shape();
    for (const [u, v] of [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 0],
      [0, 1],
      [1, 1]
    ]) {
      // prettier-ignore
      s.p.push(x + (u - 0.5) * w, y + (0.5 - v) * h, z);
      s.n.push(0, 0, 1);
      s.uv.push(...uvOf(cell, u, v));
      s.c.push(1, 1, 1);
    }
    return s;
  }
  // The same shape turned and moved
  function turned(s, m) {
    const v = new THREE.Vector3(),
      way = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < s.p.length; i += 3) {
      v.fromArray(s.p, i).applyMatrix4(m).toArray(s.p, i);
      v.fromArray(s.n, i).applyMatrix3(way).normalize().toArray(s.n, i);
    }
    return s;
  }

  /* ---------- The harnesses ----------
     They hang by their shoulder straps, head end up. The front of the picture is what you see from the lawn. */
  const hung = (y, apart, z = 0) => [
    ...[-1, 1].map(s => strap([[s * apart, y, z], [s * apart * 0.8, y + 0.2, z], [s * 0.02, RAIL - 0.07, 0]], 0x1b1c1f, 0.013)), // prettier-ignore
    ring(0.045, 0.008, 0xb9bec4, 0, RAIL - 0.03, 0, 0, Math.PI / 2)
  ];
  // Roomy, in blue cloth with its zip down the front, a pocket for the parachute and the leg loops hanging out
  const pod = () => [
    ...hung(2.02, 0.17),
    body([[2.06, 0.1, 0.06], [2.02, 0.21, 0.12], [1.9, 0.265, 0.175], [1.6, 0.26, 0.2], [1.3, 0.245, 0.205], [1.0, 0.22, 0.19], [0.75, 0.19, 0.17], [0.58, 0.15, 0.14], [0.52, 0.02, 0.02]], { cell: 'pod', p: 2.3, fold: (u, v) => 1 + 0.012 * Math.sin(v * 46) * Math.sin(u * TAU) ** 2 }), // prettier-ignore
    turned(body([[0.15, 0.05, 0.02], [0.13, 0.1, 0.05], [0, 0.115, 0.07], [-0.13, 0.1, 0.05], [-0.15, 0.05, 0.02]], { p: 3.4, color: 0x23272e, nu: 24, nv: 14 }), put(0.215, 1.42, 0.14, 0, 0.75)), // prettier-ignore
    strap([[0.25, 1.5, 0.2], [0.32, 1.44, 0.24], [0.28, 1.36, 0.22]], 0xd8301f, 0.016), // prettier-ignore
    ...[-1, 1].map(s => strap([[s * 0.1, 1.24, 0.19], [s * 0.17, 1.05, 0.27], [s * 0.1, 0.93, 0.27], [s * 0.03, 1.06, 0.24], [s * 0.05, 1.22, 0.2]], 0x17181b, 0.014)), // prettier-ignore
    ...[-1, 1].map(s =>
      strap(
        [
          [s * 0.13, 2.0, 0.11],
          [s * 0.15, 1.85, 0.185],
          [s * 0.1, 1.62, 0.212]
        ],
        0x17181b,
        0.017
      )
    )
  ];
  // Slim and black: one colored stripe sweeps down its side
  const libero = () => [
    ...hung(2.08, 0.14),
    body([[2.12, 0.08, 0.05], [2.08, 0.17, 0.1], [1.94, 0.215, 0.15], [1.6, 0.21, 0.175], [1.2, 0.18, 0.16], [0.8, 0.14, 0.13], [0.5, 0.1, 0.1], [0.38, 0.075, 0.075], [0.34, 0.01, 0.01]], { cell: 'libero' }), // prettier-ignore
    ...[-1, 1].map(s =>
      strap(
        [
          [s * 0.1, 2.07, 0.09],
          [s * 0.13, 1.9, 0.155],
          [s * 0.09, 1.7, 0.178]
        ],
        0x2c2f34,
        0.014
      )
    ),
    limb(
      [
        [0, 0.41, 0],
        [0, 0.34, 0],
        [0, 0.31, 0]
      ],
      () => [0.08, 0.08],
      { color: 0x2b2d31, ends: 0.3 }
    ) // (the boot's sole) // prettier-ignore
  ];
  // Long, tight and shiny: a red back over carbon, a hard back plate, and a tail that runs out to a point
  const tenax = () => [
    ...hung(2.1, 0.14),
    body([[2.14, 0.08, 0.05], [2.1, 0.18, 0.1], [1.95, 0.235, 0.15], [1.65, 0.225, 0.18], [1.25, 0.18, 0.165], [0.85, 0.125, 0.125], [0.5, 0.075, 0.08], [0.25, 0.035, 0.04], [0.1, 0.002, 0.002]], { cell: 'tenax', nv: 56 }), // prettier-ignore
    body([[1.9, 0.02, 0.02, 0.13], [1.86, 0.075, 0.05, 0.14], [1.6, 0.085, 0.05, 0.155], [1.3, 0.06, 0.045, 0.145], [1.24, 0.01, 0.02, 0.135]], { cell: 'carbon', p: 2.6, nu: 24, nv: 22 }), // prettier-ignore
    box(0.022, 0.4, 0.012, 0xc9ced4, 0, 1.6, 0.208),
    box(0.05, 0.05, 0.024, 0xe2e5e8, 0, 1.68, 0.212),
    body([[0.3, 0.012, 0.05, -0.03], [0.24, 0.012, 0.085, -0.06], [0.14, 0.008, 0.06, -0.05], [0.12, 0.002, 0.01, -0.03]], { color: 0xc8202c, nu: 16, nv: 10 }) // prettier-ignore
  ];

  /* ---------- Clothes ---------- */
  const HANGER = (y, half) => [
    limb([[-half, y - 0.07, 0], [-half * 0.5, y - 0.02, 0], [0, y, 0], [half * 0.5, y - 0.02, 0], [half, y - 0.07, 0]], 0.014, { color: 0xa67c4e, nu: 8 }), // prettier-ignore
    cord([[0, y, 0], [0, RAIL - 0.09, 0], [0.035, RAIL - 0.02, 0], [0, RAIL + 0.04, 0], [-0.035, RAIL, 0]], 0xb9bec4) // prettier-ignore
  ];
  const puffs = (n, k) => v => 1 + k * (Math.abs(Math.sin(v * Math.PI * n)) - 0.6); // the rows of down
  const jacket = () => {
    const puff = puffs(8, 0.13),
      arm = puffs(9, 0.16);
    return [
      ...HANGER(2.3, 0.18),
      body([[2.29, 0.09, 0.07], [2.24, 0.16, 0.085], [2.16, 0.215, 0.1], [1.9, 0.235, 0.12], [1.62, 0.225, 0.125], [1.52, 0.215, 0.115], [1.5, 0.19, 0.09]], { cell: 'jacket', p: 2.5, fold: (u, v) => (v < 0.1 ? 1 : puff(v)), nv: 72 }), // prettier-ignore
      ...[-1, 1].map(
        s =>
        limb([[s * 0.17, 2.2, 0], [s * 0.27, 2.06, 0.01], [s * 0.325, 1.85, 0.02], [s * 0.345, 1.6, 0.045]], v => [0.078 * arm(v) * (1 - 0.25 * v), 0.085 * arm(v) * (1 - 0.25 * v)], { cell: 'sleeve', nv: 64, ends: 0.06 }) // prettier-ignore
      ),
      limb(
        [
          [-0.1, 2.27, -0.02],
          [-0.07, 2.32, 0.03],
          [0, 2.3, 0.085],
          [0.07, 2.32, 0.03],
          [0.1, 2.27, -0.02]
        ],
        () => [0.035, 0.022],
        { color: 0x1f4a37, ends: 0.1 }
      ) // (the collar) // prettier-ignore
    ];
  };
  const pants = () => {
    const crease = (u, v) => 1 + 0.025 * Math.sin(v * 31 + u * 9) * (v > 0.1 ? 1 : 0);
    return [
      ...HANGER(2.34, 0.15),
      body([[2.27, 0.17, 0.08], [2.2, 0.175, 0.09], [2.05, 0.195, 0.105], [1.94, 0.19, 0.1], [1.9, 0.13, 0.06]], { color: 0x3c4350, p: 2.5, nv: 16 }), // prettier-ignore
      body(
        [
          [2.285, 0.172, 0.083],
          [2.28, 0.178, 0.09],
          [2.235, 0.18, 0.094],
          [2.23, 0.172, 0.085]
        ],
        { color: 0x17191d, p: 2.5, nv: 6 }
      ),
      slab(0.05, 0.035, 0.02, 0.008, 0xb9bec4, 0, 2.257, 0.095),
      ...[-1, 1].map(
        s =>
        limb([[s * 0.095, 2.06, 0], [s * 0.105, 1.75, 0.008], [s * 0.115, 1.4, 0], [s * 0.12, 1.16, 0]], v => [0.1 * (1 - 0.22 * v) * crease(0, v), 0.1 * (1 - 0.2 * v) * crease(0.3, v)], { cell: 'leg', p: 2.2, nu: 22, nv: 40, ends: 0.02 }) // prettier-ignore
      ),
      ...[-1, 1].map(s => slab(0.1, 0.13, 0.03, 0.015, 0x343a45, s * 0.19, 1.72, 0.03)) // (pockets on the thighs)
    ];
  };
  const gloves = () =>
    [-1, 1].map(s => {
      const parts = [
        limb(
          [
            [0, 0, 0],
            [0, 0.07, 0],
            [0, 0.14, 0]
          ],
          v => [0.042 + 0.006 * v, 0.03],
          { cell: 'glove', p: 2.6, nu: 20 }
        ), // (the cuff) // prettier-ignore
        limb([[0, 0.12, 0], [0, 0.18, 0], [0, 0.245, 0]], v => [0.048 + 0.006 * Math.sin(v * 3), 0.024], { color: 0x26282c, p: 2.5, ends: 0.25, nu: 20 }), // prettier-ignore
        slab(0.07, 0.05, 0.014, 0.012, 0xe07b1c, 0, 0.19, 0.024), // (the guard over the knuckles)
        ...[-1.5, -0.5, 0.5, 1.5].map((k, i) => {
          const l = [0.082, 0.1, 0.095, 0.07][i];
          return limb([[k * 0.024, 0.225, 0], [k * 0.028, 0.225 + l * 0.55, 0.004], [k * 0.03, 0.225 + l, 0.016]], 0.0135, { color: 0x303338, ends: 0.16, nu: 10 }); // prettier-ignore
        }),
        limb(
          [
            [-0.035, 0.15, 0.004],
            [-0.068, 0.195, 0.012],
            [-0.08, 0.245, 0.022]
          ],
          0.0155,
          { color: 0x303338, ends: 0.18, nu: 10 }
        )
      ];
      const all = join(parts);
      // (the left one is the right one in a mirror; they stand up against their little board)
      if (s > 0) mirror(all);
      return turned(all, put(s * 0.085, 0.01, 0.03, -0.35, 0, -s * 0.08));
    });

  /* ---------- On the table ---------- */
  function helmet() {
    const at = (u, v, k = 1) => {
      const t = (u - 0.5) * TAU,
        f = 0.02 + v * 2.42, // from the crown down
        ahead = Math.max(0, Math.cos(t)),
        low = clamp((f - 1.5) / 0.7, 0, 1),
        chin = 0.055 * ahead ** 2 * low * low * (3 - 2 * low),
        tuck = 1 + 0.16 * low * (1 - ahead * 0.5);
      return [
        0.152 * Math.sin(f) ** 0.92 * Math.sin(t) * tuck * k,
        0.168 + 0.17 * Math.cos(f) * k,
        (0.182 * Math.sin(f) ** 0.92 * tuck + chin) * Math.cos(t) * k - 0.005
      ];
    };
    return [
      skin((u, v) => at(u, v), 48, 40, { cell: 'helmet' }),
      skin((u, v) => at(0.5 + (u - 0.5) * 0.46, 0.43 + v * 0.235, 1.018), 28, 10, { color: 0x10161f }), // (the visor)
      ...[0.428, 0.668].map(v => limb([...Array(9)].map((_, i) => at(0.5 + (i / 8 - 0.5) * 0.47, v, 1.015)), 0.005, { color: 0x0b0c0e, nu: 6, nv: 30 })), // prettier-ignore
      ...[-1, 1].map(s => from(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 18), 0x24272c, put(...at(0.5 + s * 0.243, 0.53, 1.03), 0, 0, Math.PI / 2))) // prettier-ignore
    ];
  }
  const TILT = put(0, 0.02, 0, -0.32);
  const stand = (w, color = 0x2a2d31) => box(w, 0.02, 0.16, color, 0, 0.01, -0.02);
  // A small yellow one with digits, a bar that climbs and three buttons
  const vario = () => [
    stand(0.15),
    ...[
      slab(0.17, 0.27, 0.05, 0.03, 0xf0b81c, 0, 0.15, 0),
      slab(0.145, 0.135, 0.01, 0.012, 0x1b1d20, 0, 0.195, 0.025),
      face('vario', 0.128, 0.118, 0, 0.195, 0.0312),
      ...[-1, 0, 1].map(s => from(new THREE.CylinderGeometry(0.015, 0.017, 0.012, 16), s ? 0x1b1d20 : 0xc8202c, put(s * 0.046, 0.09, 0.028, Math.PI / 2))), // prettier-ignore
      ...[-1, 0, 1].map(s => box(0.05, 0.005, 0.004, 0x8a6608, 0, 0.05 + s * 0.011, 0.025)) // (its speaker)
    ].map(s => turned(s, TILT))
  ];
  // A large one that is all screen: the map of the lift
  const nav = () => [
    stand(0.2),
    ...[
      slab(0.235, 0.32, 0.04, 0.025, 0x23262c, 0, 0.175, 0),
      slab(0.215, 0.3, 0.006, 0.018, 0x08090b, 0, 0.175, 0.02),
      face('nav', 0.195, 0.245, 0, 0.19, 0.0242),
      from(new THREE.CylinderGeometry(0.012, 0.012, 0.006, 16), 0x565c66, put(0, 0.045, 0.024, Math.PI / 2)),
      limb(
        [
          [0.09, 0.32, -0.01],
          [0.09, 0.38, -0.01],
          [0.09, 0.42, -0.01]
        ],
        0.009,
        { color: 0x111214, ends: 0.15, nu: 8 }
      ) // (its antenna) // prettier-ignore
    ].map(s => turned(s, TILT))
  ];
  // A packed reserve: the red bag with its flaps and handle, and a fold of the canopy and the lines coming out of it
  const chute = () => [
    turned(
      join([
        body([[0.17, 0.12, 0.05], [0.155, 0.19, 0.075], [0.08, 0.215, 0.1], [-0.08, 0.215, 0.1], [-0.155, 0.19, 0.075], [-0.17, 0.12, 0.05]], { cell: 'chute', p: 4, nu: 40, nv: 26 }), // prettier-ignore
        face('label', 0.25, 0.07, 0, -0.085, 0.102),
        limb(
          [
            [-0.055, 0.03, 0.1],
            [-0.05, -0.005, 0.145],
            [0, -0.02, 0.155],
            [0.05, -0.005, 0.145],
            [0.055, 0.03, 0.1]
          ],
          () => [0.017, 0.01],
          { color: 0xffc81e, nu: 10 }
        ) // (the handle) // prettier-ignore
      ]),
      put(0, 0.175, -0.04, -0.3)
    ),
    ...[-0.13, -0.045, 0.045, 0.13].map(
      (x, i) =>
      limb([[x, 0.29, -0.09], [x * 1.05, 0.36 + 0.02 * (i % 2), -0.085], [x * 1.1, 0.32, -0.02]], v => [0.055, 0.028 * (1 - 0.4 * v)], { color: i % 2 ? 0xf28a1c : 0xf4f2ea, ends: 0.25 }) // prettier-ignore
    ),
    ...[0, 1, 2].map(i => cord([[0.17, 0.3, -0.06], [0.235 + 0.01 * i, 0.2, 0], [0.24 - 0.01 * i, 0.03, 0.06 + 0.02 * i], [0.2, 0.01, 0.11 + 0.01 * i]], 0xe9e6da, 0.0045)) // prettier-ignore
  ];

  /* ---------- Parts and spares, on the stand before the table ----------
     Each lies along x, its middle at 0. */
  const LONG = 0.62; // m: half a part
  const grip = (x0, x1, z = 0) => limb([[x0, 0, z], [(x0 + x1) / 2, 0, z], [x1, 0, z]], v => { const r = 0.023 + 0.0022 * Math.abs(Math.sin(v * 22)); return [r, r]; }, { color: 0x17181a, nu: 12, nv: 44, ends: 0.04 }); // prettier-ignore
  const fitting = (x, color = 0xcfd4d9) => from(new THREE.CylinderGeometry(0.026, 0.026, 0.05, 14), color, put(x, 0, 0, 0, 0, Math.PI / 2));
  // Carbon, bent at both ends, flat like a wing between two grips
  const speed = () => [
    limb([[-LONG, 0, 0.07], [-0.5, 0, 0.035], [-0.38, 0, 0], [0, 0, 0], [0.38, 0, 0], [0.5, 0, 0.035], [LONG, 0, 0.07]], v => (Math.abs(v - 0.5) < 0.3 ? [0.019, 0.036] : [0.021, 0.024]), { cell: 'carbon', ref: [0, 0, 1], nu: 16, nv: 60 }), // prettier-ignore
    grip(-0.31, -0.09),
    grip(0.09, 0.31),
    ...[-1, 1].map(s => turned(fitting(0, 0xd33a2c), put(s * (LONG + 0.01), 0, 0.073, 0, -s * 0.3)))
  ];
  // A pair, slim as a wing's section, polished
  const down = () =>
    [-1, 1].flatMap(s => [
      turned(limb([[-LONG, 0, 0], [0, 0, 0], [LONG, 0, 0]], () => [0.016, 0.042], { color: 0xd4dade, ref: [0, 1, 0], p: 1.7, nu: 18, nv: 4 }), put(0, s * 0.052, 0)), // prettier-ignore
      ...[-1, 1].map(e => box(0.06, 0.05, 0.026, 0x23262b, e * LONG, s * 0.052, 0)),
      box(0.13, 0.06, 0.036, 0x2f78b8, -0.3, s * 0.052, 0)
    ]);
  // Black, narrow, with its cap and the wires' tang
  const king = () => [
    limb([[-LONG, 0, 0], [0, 0, 0], [LONG, 0, 0]], v => [0.014, 0.03 + 0.016 * Math.sin(v * Math.PI)], { cell: 'carbon', ref: [0, 1, 0], p: 1.7, nu: 18, nv: 24 }), // prettier-ignore
    from(new THREE.SphereGeometry(0.03, 16, 10), 0xd33a2c, put(LONG, 0, 0)),
    box(0.05, 0.05, 0.04, 0xb9bec4, -LONG, 0, 0),
    ...[-1, 1].map(s => cord([[LONG - 0.02, s * 0.02, 0.02], [0.2, s * 0.06, 0.03], [-0.25, s * 0.045, 0.03], [-LONG + 0.05, s * 0.015, 0.03]], 0xe3e6e8, 0.0035)) // prettier-ignore
  ];
  // Plain round tube with a strip of tape
  const spareTube = () => [
    limb([[-LONG, 0, 0], [0, 0, 0], [LONG, 0, 0]], 0.026, { color: 0xc3c8cd, nu: 16, nv: 4 }), // prettier-ignore
    ...[-1, 1].map(e => from(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 14), 0x3c4046, put(e * (LONG + 0.015), 0, 0, 0, 0, Math.PI / 2))),
    from(new THREE.CylinderGeometry(0.0275, 0.0275, 0.1, 16), 0xe8641b, put(0.1, 0, 0, 0, 0, Math.PI / 2))
  ];
  // A whole control frame, standing on its base tube
  const spareFrame = () => {
    const A = [0, 1.5, 0],
      ends = [-1, 1].map(s => [s * 0.5, 0.05, 0]),
      half = (a, b) => a.map((q, i) => (q + b[i]) / 2);
    return [
      ...ends.map(e => limb([A, half(A, e), e], () => [0.02, 0.032], { color: 0xc3c8cd, nv: 4 })),
      limb([ends[0], half(...ends), ends[1]], 0.021, { color: 0x26282c, nv: 4 }),
      limb([[-0.3, 0.05, 0], [0, 0.05, 0], [0.3, 0.05, 0]], 0.027, { color: 0x17181a, nv: 4, ends: 0.05 }), // prettier-ignore
      ...ends.map(e => from(new THREE.SphereGeometry(0.042, 14, 10), 0xe8641b, put(...e))),
      slab(0.11, 0.09, 0.07, 0.02, 0x3c4046, 0, 1.5, 0),
      from(new THREE.CylinderGeometry(0.012, 0.012, 0.11, 12), 0xd9dde1, put(0, 1.5, 0, Math.PI / 2)),
      ...ends.map(e => cord([[0, 1.46, 0.03], [e[0] * 0.35, 0.8, 0.05], [e[0] * 0.92, 0.08, 0.03]], 0xe3e6e8, 0.004)) // prettier-ignore
    ];
  };

  /* ---------- Where they are ----------
     at: its origin; yaw: turned (rad, its right side toward you for a positive one); shine: how glossy, 0..1; tag: the middle of its price tag */
  const PIECES = {
    pod: { make: pod, at: [-41.5, 0, 8.2], yaw: 0.1, shine: 0.1, tag: [-41.5, 2.33, 8.5] },
    libero: { make: libero, at: [-40.6, 0, 8.2], yaw: -0.85, shine: 0.25, tag: [-40.62, 2.33, 8.5] },
    tenax: { make: tenax, at: [-39.87, 0, 8.2], yaw: 0.35, shine: 0.8, tag: [-39.9, 2.33, 8.5] },
    jacket: { make: jacket, at: [-39.02, 0, 8.2], yaw: 0.12, shine: 0.35, tag: [-39.02, 1.36, 8.4] },
    pants: { make: pants, at: [-38.2, 0, 8.2], yaw: -0.15, shine: 0.05, tag: [-38.28, 1.06, 8.4] },
    helmet: { make: helmet, at: [-40.82, TABLE, 10.15], yaw: 0.5, shine: 0.9, tag: [-40.8, 0.72, 10.66] },
    gloves: { make: gloves, at: [-40.14, TABLE, 10.25], yaw: 0, shine: 0.15, tag: [-40.14, 0.72, 10.66] },
    vario: { make: vario, at: [-39.56, TABLE, 10.25], yaw: 0, shine: 0.1, tag: [-39.56, 0.72, 10.66] },
    nav: { make: nav, at: [-39.02, TABLE, 10.25], yaw: 0, shine: 0.1, tag: [-39.02, 0.72, 10.66] },
    chute: { make: chute, at: [-38.28, TABLE, 10.2], yaw: -0.12, shine: 0.15, tag: [-38.28, 0.72, 10.66] },
    speed: { make: speed, at: [-40.3, 0.46, 10.8], yaw: 0, shine: 0.7, tag: [-39.48, 0.45, 10.9] },
    down: { make: down, at: [-38.62, 0.46, 10.8], yaw: 0, shine: 0.8, tag: [-37.8, 0.45, 10.9] },
    king: { make: king, at: [-40.3, 0.2, 10.8], yaw: 0, shine: 0.7, tag: [-39.48, 0.2, 10.9] },
    'spare-tube': { make: spareTube, at: [-38.62, 0.2, 10.8], yaw: 0, shine: 0.6, tag: [-37.8, 0.2, 10.9] },
    'spare-frame': { make: spareFrame, at: [-41.95, 0, 9.7], yaw: 0.12, shine: 0.6, tag: [-41.95, 0.5, 9.8] }
  };
  // What its tag calls it
  const SHORT = {
    pod: 'Pod harness',
    libero: 'Libero',
    tenax: 'Tenax 4',
    jacket: 'Warm jacket',
    pants: 'Warm pants',
    helmet: 'Full face helmet',
    gloves: 'Gloves',
    vario: 'Vario',
    nav: 'Thermal map vario',
    chute: 'Parachute',
    speed: 'Speed base tube',
    down: 'Aero down tubes',
    king: 'Aero king post',
    'spare-tube': 'Spare tube',
    'spare-frame': 'Spare frame'
  };

  /* ---------- The paint ---------- */
  // (its own row of chances: the game's are kept for the weather)
  let dice = 7;
  const chance = () => (dice = (dice * 16807) % 2147483647) / 2147483647;
  // The threads of cloth, over what is painted there
  function weave(c, w, h, n, dark = 0.1, light = 0.05) {
    for (let i = 0; i < n; i++) {
      c.fillStyle = chance() < 0.6 ? `rgba(0,0,0,${dark * chance()})` : `rgba(255,255,255,${light * chance()})`;
      if (chance() < 0.5) c.fillRect(chance() * w, chance() * h, 8 + chance() * 40, 1);
      else c.fillRect(chance() * w, chance() * h, 1, 8 + chance() * 40);
    }
  }
  const line = (c, points, color, width, dash = []) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(dash);
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
    c.setLineDash([]);
  };
  const shapeOf = (c, points, color) => {
    c.fillStyle = color;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.fill();
  };
  // A seam: a dark groove with stitches beside it
  function seam(c, points, thread = 'rgba(255,255,255,.35)') {
    line(c, points, 'rgba(0,0,0,.55)', 4);
    line(
      c,
      points.map(([x, y]) => [x + 6, y]),
      thread,
      1.6,
      [7, 5]
    );
  }
  function zip(c, x, y0, y1, teeth = '#aeb4ba') {
    c.fillStyle = '#0d0e10';
    c.fillRect(x - 11, y0, 22, y1 - y0);
    line(c, [[x, y0], [x, y1]], teeth, 7, [4, 3]); // prettier-ignore
    c.fillStyle = '#e4e7ea';
    c.fillRect(x - 7, y0 + 6, 14, 22);
    c.fillRect(x - 4, y0 + 28, 8, 26);
  }
  function words(c, text, x, y, size, color, turn = 0, font = 'italic 900', most) {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.fillStyle = color;
    c.font = `${font} ${size}px Arial, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 0, 0, most);
    c.restore();
  }
  // Carbon cloth: squares of threads that run up and across in turn
  function carbon(c, x0, y0, w, h, n = 8) {
    c.fillStyle = '#17181b';
    c.fillRect(x0, y0, w, h);
    for (let y = 0; y < h; y += n)
      for (let x = 0; x < w; x += n) {
        c.fillStyle = (x / n + y / n) % 4 < 2 ? '#2f3238' : '#1d1f23';
        c.fillRect(x0 + x, y0 + y, Math.min(n - 1, w - x), Math.min(n - 1, h - y));
      }
  }
  // (a harness's middle is its front; a quarter of the width either way is its side)
  const PAINT = {
    pod(c, w, h) {
      c.fillStyle = '#2361a8';
      c.fillRect(0, 0, w, h);
      shapeOf(
        c,
        [
          [0, 0],
          [w, 0],
          [w, 150],
          [w * 0.68, 215],
          [w * 0.5, 170],
          [w * 0.32, 215],
          [0, 150]
        ],
        '#2b3038'
      ); // the shoulders // prettier-ignore
      for (const s of [-1, 1]) shapeOf(c, [[w / 2 + s * 90, 240], [w / 2 + s * 150, 260], [w / 2 + s * 140, 760], [w / 2 + s * 75, 700]], '#8c97a5'); // prettier-ignore
      c.fillStyle = '#20242a';
      c.fillRect(0, 800, w, h - 800); // the boot
      weave(c, w, h, 5000, 0.18, 0.08);
      for (const s of [-1, 1]) {
        seam(c, [[w / 2 + s * 90, 240], [w / 2 + s * 75, 700], [w / 2 + s * 70, 800]]); // prettier-ignore
        seam(c, [[w / 2 + s * 150, 260], [w / 2 + s * 140, 800]]); // prettier-ignore
      }
      seam(c, [[0, 800], [w, 800]]); // prettier-ignore
      seam(c, [[0, 470], [w / 2 - 92, 490]]); // prettier-ignore
      zip(c, w / 2, 190, 800);
      for (const y of [330, 560]) {
        c.fillStyle = '#15171a';
        c.fillRect(w / 2 - 80, y, 160, 20);
        c.fillStyle = '#3a3f47';
        c.fillRect(w / 2 - 24, y - 7, 48, 34); // buckles
        c.fillStyle = '#15171a';
        c.fillRect(w / 2 - 12, y + 3, 24, 14);
      }
      for (const s of [-1, 1]) words(c, 'POD', w / 2 + s * 118, 640, 44, '#ffffff', (-s * Math.PI) / 2);
    },
    libero(c, w, h) {
      c.fillStyle = '#131417';
      c.fillRect(0, 0, w, h);
      weave(c, w, h, 4200, 0.3, 0.07);
      shapeOf(c, [[0, 0], [w, 0], [w, 105], [0, 105]], '#24272c'); // prettier-ignore
      for (const s of [-1, 1]) {
        // the long stripe, from the shoulder down the side to the boot, with a fine one beside it
        const sweep = (off, wide) => {
          const pts = [...Array(30)].map((_, i) => {
            const t = i / 29;
            return [w / 2 + s * (w * 0.15 + w * 0.13 * Math.sin(t * 2.4) + off), 100 + t * 850, wide * (1 - 0.55 * t)];
          });
          return [...pts.map(([x, y, k]) => [x - k / 2, y]), ...pts.reverse().map(([x, y, k]) => [x + k / 2, y])];
        };
        shapeOf(c, sweep(0, 54), '#ee6a14');
        shapeOf(c, sweep(s * 44, 9), '#d5d8db');
        words(c, 'LIBERO', w / 2 + s * w * 0.1, 540, 64, '#f3f3f0', s > 0 ? Math.PI / 2 : -Math.PI / 2);
      }
      for (const x of [w / 2, 4, w - 8]) seam(c, [[x, 105], [x, h]], 'rgba(255,255,255,.2)'); // prettier-ignore
      seam(c, [[0, 105], [w, 105]], 'rgba(255,255,255,.25)'); // prettier-ignore
      c.fillStyle = '#2b2e33';
      c.fillRect(0, 930, w, 94);
    },
    tenax(c, w, h) {
      carbon(c, 0, 0, w, h);
      // the red back, which narrows toward the tail, edged in white
      const edge = k => [
        ...[...Array(30)].map((_, i) => [w / 2 - (w * 0.27 * (1 - (i / 29) ** 2 * 0.55) + k), 20 + i * 24]),
        [w / 2, 830 + k * 3],
        ...[...Array(30)].map((_, i) => [w / 2 + (w * 0.27 * (1 - ((29 - i) / 29) ** 2 * 0.55) + k), 20 + (29 - i) * 24])
      ];
      shapeOf(c, edge(9), '#eef0f2');
      shapeOf(c, edge(0), '#c8202c');
      const glow = c.createLinearGradient(w * 0.2, 0, w * 0.8, 0);
      glow.addColorStop(0, 'rgba(60,0,0,.5)');
      glow.addColorStop(0.5, 'rgba(255,255,255,0)');
      glow.addColorStop(1, 'rgba(60,0,0,.5)');
      shapeOf(c, edge(0), glow);
      for (const s of [-1, 1]) words(c, 'TENAX 4', w / 2 + s * w * 0.18, 400, 62, '#ffffff', s * (Math.PI / 2 - 0.03));
      seam(c, [[0, 300], [w * 0.2, 340]], 'rgba(255,255,255,.2)'); // prettier-ignore
      c.fillStyle = '#c8202c';
      c.fillRect(0, 890, w, 134); // the tip
      c.fillStyle = '#eef0f2';
      c.fillRect(0, 880, w, 10);
    },
    jacket(c, w, h) {
      c.fillStyle = '#2c7a56';
      c.fillRect(0, 0, w, h);
      shapeOf(c, [[0, 0], [w, 0], [w, 120], [0, 120]], '#1f4a37'); // prettier-ignore
      // (the shade in the quilting's rows)
      for (let i = 0; i <= 8; i++) {
        const y = (i / 8) * h,
          g = c.createLinearGradient(0, y - 16, 0, y + 16);
        g.addColorStop(0, 'rgba(0,20,10,0)');
        g.addColorStop(0.5, 'rgba(0,20,10,.55)');
        g.addColorStop(1, 'rgba(0,20,10,0)');
        c.fillStyle = g;
        c.fillRect(0, y - 16, w, 32);
      }
      weave(c, w, h, 1500, 0.08, 0.06);
      zip(c, w / 2, 20, h - 6, '#f0a81c');
      c.fillStyle = '#f3efe2';
      c.fillRect(w / 2 + 26, 150, 52, 26);
      words(c, 'WARM', w / 2 + 52, 164, 17, '#1f4a37', 0, '900');
      for (const s of [-1, 1])
        line(
          c,
          [
            [w / 2 + s * 50, 400],
            [w / 2 + s * 92, 330]
          ],
          '#0f2a1e',
          8
        ); // pockets // prettier-ignore
    },
    sleeve(c, w, h) {
      c.fillStyle = '#2c7a56';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1f4a37';
      c.fillRect(0, 0, w, 110);
      for (let i = 0; i <= 9; i++) {
        c.fillStyle = 'rgba(0,20,10,.4)';
        c.fillRect(0, (i / 9) * h - 5, w, 10);
      }
      weave(c, w, h, 700, 0.08, 0.06);
      c.fillStyle = '#17191c';
      c.fillRect(0, h - 40, w, 40);
    },
    leg(c, w, h) {
      c.fillStyle = '#3c4350';
      c.fillRect(0, 0, w, h);
      shapeOf(
        c,
        [
          [w * 0.3, 190],
          [w * 0.7, 190],
          [w * 0.74, 330],
          [w * 0.26, 330]
        ],
        '#23272f'
      ); // the knee // prettier-ignore
      c.fillStyle = '#23272f';
      c.fillRect(0, h - 80, w, 80);
      weave(c, w, h, 2000, 0.2, 0.08);
      for (const k of [0.25, 0.75]) seam(c, [[w * k, 0], [w * k, h]]); // prettier-ignore
      seam(c, [[w * 0.3, 190], [w * 0.7, 190], [w * 0.74, 330], [w * 0.26, 330], [w * 0.3, 190]]); // prettier-ignore
      c.fillStyle = '#e8641b';
      c.fillRect(0, h - 96, w, 9);
    },
    helmet(c, w, h) {
      c.fillStyle = '#f1f1ee';
      c.fillRect(0, 0, w, h);
      // (wraps round: the middle is the face) a red band that widens toward the back, over a dark one
      for (const s of [-1, 1]) {
        const x = k => w / 2 + s * k * w;
        shapeOf(c, [[x(0.1), 215], [x(0.28), 190], [x(0.5), 120], [x(0.5), 300], [x(0.3), 330], [x(0.25), 300]], '#20252d'); // prettier-ignore
        shapeOf(c, [[x(0.06), 190], [x(0.28), 165], [x(0.5), 85], [x(0.5), 235], [x(0.3), 290], [x(0.25), 260]], '#d8301f'); // prettier-ignore
        // the chin: vents in a dark guard
        shapeOf(c, [[x(0), 385], [x(0.1), 385], [x(0.13), 360], [x(0.19), 360], [x(0.13), 470], [x(0), 470]], '#20252d'); // prettier-ignore
        for (let i = 0; i < 3; i++) shapeOf(c, [[x(0.02 + i * 0.028), 405], [x(0.036 + i * 0.028), 405], [x(0.032 + i * 0.028), 448], [x(0.016 + i * 0.028), 448]], '#050607'); // prettier-ignore
        shapeOf(
          c,
          [
            [x(0.03), 100],
            [x(0.05), 100],
            [x(0.06), 165],
            [x(0.035), 165]
          ],
          '#20252d'
        ); // the vents on the brow // prettier-ignore
        words(c, 'FLY', x(0.33), 225, 42, '#ffffff');
      }
      c.fillStyle = '#17191c';
      c.fillRect(0, h - 26, w, 26);
    },
    vario(c, w, h) {
      c.fillStyle = '#b9c7a6';
      c.fillRect(0, 0, w, h);
      const ink = '#1a2118';
      words(c, '+4.2', w * 0.58, 92, 92, ink, 0, '900');
      words(c, 'm/s', w * 0.82, 150, 26, ink, 0, '700');
      line(c, [[w * 0.26, 175], [w - 12, 175]], ink, 4); // prettier-ignore
      words(c, '1840', w * 0.56, 232, 76, ink, 0, '900');
      words(c, 'ALT m', w * 0.76, 290, 26, ink, 0, '700');
      for (let i = 0; i < 12; i++) {
        c.fillStyle = i > 3 && i < 9 ? ink : 'rgba(26,33,24,.18)';
        c.fillRect(14, 16 + i * 24.5, 36, 17);
      }
    },
    nav(c, w, h) {
      c.fillStyle = '#12202c';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) line(c, [[0, 40 + i * 32], [w, 10 + i * 36]], 'rgba(120,170,200,.16)', 2); // prettier-ignore
      const lift = c.createRadialGradient(150, 150, 6, 150, 150, 92);
      for (const [k, col] of [[0, '#ff4b2b'], [0.3, '#ff9d1f'], [0.55, '#ffe04a'], [0.78, 'rgba(70,200,110,.75)'], [1, 'rgba(40,110,160,0)']]) lift.addColorStop(k, col); // prettier-ignore
      c.fillStyle = lift;
      c.fillRect(0, 40, w, h - 90);
      line(
        c,
        [...Array(60)].map((_, i) => [136 + (58 - i * 0.35) * Math.cos(i / 6), 160 + (52 - i * 0.35) * Math.sin(i / 6)]),
        '#ffffff',
        5
      ); // the way you circled // prettier-ignore
      shapeOf(c, [[194, 130], [212, 168], [194, 158], [176, 168]], '#111'); // prettier-ignore
      c.fillStyle = '#05090d';
      c.fillRect(0, 0, w, 44);
      c.fillRect(0, h - 56, w, 56);
      words(c, '5.1', 42, 24, 32, '#ffe04a', 0, '900');
      words(c, '2150 m', 180, 24, 30, '#ffffff', 0, '900');
      words(c, 'CORE \u2197 40 m', w / 2, h - 27, 28, '#6ee08c', 0, '900');
    },
    chute(c, w, h) {
      c.fillStyle = '#c52f22';
      c.fillRect(0, 0, w, h);
      weave(c, w, h, 2600, 0.16, 0.08);
      // the flaps, which meet in the middle under the handle
      for (const s of [-1, 1]) shapeOf(c, [[w / 2 + s * 128, 60], [w / 2 + s * 8, 235], [w / 2 + s * 128, 450]], 'rgba(90,10,5,.5)'); // prettier-ignore
      for (const s of [-1, 1]) {
        seam(c, [[w / 2 + s * 128, 60], [w / 2 + s * 8, 235], [w / 2 + s * 128, 450]]); // prettier-ignore
        c.fillStyle = '#17181b';
        c.fillRect(w / 2 + s * 92 - 11, 0, 22, h);
      }
    },
    label(c, w, h) {
      c.fillStyle = '#f4f2ea';
      c.fillRect(0, 0, w, h);
      words(c, 'RESERVE', w / 2, h / 2 + 2, 50, '#17181b', 0, '900');
    },
    carbon: (c, w, h) => carbon(c, 0, 0, w, h, 8),
    plain(c, w, h) {
      c.fillStyle = '#fff';
      c.fillRect(0, 0, w, h);
    },
    glove(c, w, h) {
      c.fillStyle = '#1b1d20';
      c.fillRect(0, 0, w, h);
      for (let y = 8; y < h; y += 14) line(c, [[0, y], [w, y]], 'rgba(255,255,255,.1)', 4); // prettier-ignore
      c.fillStyle = '#e07b1c';
      c.fillRect(w * 0.3, 52, w * 0.4, 44);
    }
  };
  function picture(w, h, draw) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    draw(cv.getContext('2d'));
    const map = new THREE.CanvasTexture(cv);
    map.encoding = THREE.sRGBEncoding;
    map.anisotropy = 8;
    return map;
  }
  let atlas = null;
  const paper = () =>
    (atlas =
      atlas ||
      (() => {
        const k = !SW.FEAT.highGfx ? 0.5 : 1; // (a phone gets by with a quarter of the picture)
        return picture(ATLAS * k, ATLAS * k, c => {
          for (const [id, [x, y, w, h]] of Object.entries(CELLS)) {
            c.save();
            c.scale(k, k);
            c.translate(x, y);
            c.beginPath();
            c.rect(0, 0, w, h);
            c.clip();
            PAINT[id](c, w, h);
            c.restore();
          }
        });
      })());

  /* ---------- Meshes ---------- */
  function join(parts) {
    const all = shape();
    for (const s of parts) for (const k in all) for (const q of s[k]) all[k].push(q);
    return all;
  }
  function mirror(s) {
    for (let i = 0; i < s.p.length; i += 3) {
      s.p[i] *= -1;
      s.n[i] *= -1;
    }
    for (let i = 0; i < s.p.length / 3; i += 3)
      for (const [list, n] of [
        [s.p, 3],
        [s.n, 3],
        [s.uv, 2],
        [s.c, 3]
      ])
        // prettier-ignore
        for (let k = 0; k < n; k++) [list[(i + 1) * n + k], list[(i + 2) * n + k]] = [list[(i + 2) * n + k], list[(i + 1) * n + k]];
  }
  const SHADE = 0.34; // of its own color, which a piece shows in the porch's shade
  function meshOf(parts, shine) {
    const all = join(parts),
      g = new THREE.BufferGeometry();
    for (const [name, key, n] of [
      ['position', 'p', 3],
      ['normal', 'n', 3],
      ['uv', 'uv', 2],
      ['color', 'c', 3]
    ])
      // prettier-ignore
      g.setAttribute(name, new THREE.Float32BufferAttribute(all[key], n));
    const m = new THREE.MeshPhongMaterial({ vertexColors: true, map: paper(), shininess: 12 + 70 * shine });
    m.specular.setScalar(0.03 + 0.3 * shine * shine);
    m.emissive.setScalar(SHADE);
    m.onBeforeCompile = s =>
      (s.fragmentShader = s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance *= diffuseColor.rgb;'
      ));
    m.customProgramCacheKey = () => 'shopGear';
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  // Lit up (you look at it), or as it lies there
  const light = (mesh, k) => mesh.material.emissive.setRGB(SHADE + 0.75 * k, SHADE + 0.65 * k, SHADE + 0.3 * k);

  const pieces = () =>
    Object.fromEntries(
      Object.entries(PIECES).map(([id, { make, at, yaw, shine }]) => {
        const mesh = meshOf(make(), shine);
        mesh.position.set(...at);
        mesh.rotation.y = yaw;
        return [id, mesh];
      })
    );
  const WOOD = 0x9c7a55,
    DARK = 0x6e5236;
  const table = () =>
    meshOf(
      [
        box(3.4, 0.05, 0.85, WOOD, -39.35, TABLE - 0.025, 10.2),
        box(3.4, 0.09, 0.03, DARK, -39.35, TABLE - 0.07, 10.61),
        box(3.3, 0.004, 0.55, 0x39443f, -39.35, TABLE + 0.002, 10.2), // (a cloth, so that dark things stand out from the wood)
        ...[-1.62, 1.62].flatMap(x =>
          [-0.35, 0.35].map(d => box(0.07, TABLE - 0.05, 0.07, DARK, -39.35 + x, (TABLE - 0.05) / 2, 10.2 + d))
        ),
        ...[-40.8, -39.8, -39.12, -38.12].flatMap(x => [
          box(0.04, 0.56, 0.04, DARK, x, 0.28, 10.72),
          ...[0.405, 0.145].map(h => box(0.035, 0.025, 0.16, DARK, x, h - 0.02, 10.8))
        ]),
        limb([[-42.55, RAIL, 8.2], [-40, RAIL, 8.2], [-37.3, RAIL, 8.2]], 0.022, { color: 0x8d949a, nv: 4 }), // prettier-ignore
        ...[-42.3, -40.4, -37.5].map(x => cord([[x, RAIL, 8.2], [x, 2.8, 8.2], [x, 3, 8.2]], 0x8d949a, 0.009)) // prettier-ignore
      ],
      0.1
    );

  /* ---------- Words: the price tags and the sign ---------- */
  const TAG = [0.46, 0.2]; // m
  const PAPER = { color: 0xcccccc, emissive: 0x555555 }; // (read in the shade, and at dawn)
  const printed = (g, map) => {
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ ...PAPER, map, emissiveMap: map }));
    return mesh;
  };
  function tags() {
    const ids = Object.keys(PIECES),
      COLS = 3,
      ROWS = 5,
      W = 340,
      H = 148,
      k = !SW.FEAT.highGfx ? 0.75 : 1,
      map = picture(1024 * k, 1024 * k, () => {}),
      g = new THREE.BufferGeometry(),
      p = [],
      uv = [],
      n = [];
    ids.forEach((id, i) => {
      const [x, y, z] = PIECES[id].tag,
        col = i % COLS,
        row = Math.floor(i / COLS);
      for (const [u, v] of [
        [0, 0],
        [0, 1],
        [1, 0],
        [1, 0],
        [0, 1],
        [1, 1]
      ]) {
        // prettier-ignore
        p.push(x + (u - 0.5) * TAG[0], y + (0.5 - v) * TAG[1], z);
        n.push(0, 0, 1);
        uv.push((col * W + 2 + u * (W - 4)) / 1024, 1 - (row * H + 2 + v * (H - 4)) / 1024);
      }
    });
    for (const [name, list, size] of [
      ['position', p, 3],
      ['normal', n, 3],
      ['uv', uv, 2]
    ])
      // prettier-ignore
      g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    // can: you can buy it now (a yellow tag); yours: green
    function write(goods) {
      const c = map.image.getContext('2d');
      c.setTransform(k, 0, 0, k, 0, 0);
      ids.forEach((id, i) => {
        const it = goods.find(q => q.id === id);
        if (!it) return;
        c.save();
        c.translate((i % COLS) * W, Math.floor(i / COLS) * H);
        c.fillStyle = it.own ? '#2f6b3f' : it.can ? '#ffd23e' : '#efe6cf';
        c.fillRect(0, 0, W, H);
        c.strokeStyle = 'rgba(0,0,0,.35)';
        c.lineWidth = 5;
        c.strokeRect(4, 4, W - 8, H - 8);
        const ink = it.own ? '#ffffff' : '#2b2620';
        words(c, SHORT[id], W / 2, 38, 38, ink, 0, '700', W - 24);
        words(c, it.own ? 'YOURS' : it.price ? `$${fmtN(it.price)}` : 'FREE', W / 2, 98, 74, it.own ? ink : '#a63d2a', 0, '900', W - 24);
        c.restore();
      });
      map.needsUpdate = true;
    }
    return { mesh: printed(g, map), write };
  }
  function sign() {
    const map = picture(1024, 160, c => {
      c.fillStyle = '#ffd23e';
      c.fillRect(0, 0, 1024, 160);
      c.strokeStyle = '#2b2620';
      c.lineWidth = 8;
      c.strokeRect(10, 10, 1004, 140);
      words(c, 'FLYING GEAR FOR SALE', 512, 84, 84, '#2b2620', 0, '900', 960);
    });
    const mesh = printed(new THREE.PlaneGeometry(3, 0.47), map);
    mesh.position.set(-38.85, 2.93, 11.07);
    return mesh;
  }
  return { pieces, table, tags, sign, light };
})();
