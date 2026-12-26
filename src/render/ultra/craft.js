/* Ultra graphics: the gliders and their pilots, yours and the rivals'.
   The game's own model (render/glider-model.js) stays in charge: it poses, bends, breaks and hides its parts as ever. Ultra gives those parts
   better shapes (each in the old part's own frame, so every pose fits) and materials, and adds what was missing:
     - the sail: a wing with an upper and a lower skin, ribs and a scalloped back edge, its picture drawn finer with seams and stitching.
       In a crash the game folds its own sail; that one is shown then.
     - the frame: slim streamlined uprights, the keel, a nose cone, and each glider's own base tube along the line render/base-tube.js gives
       it (BARS): a carbon speed bar shaped like a wing on the Litespeed RX, alloy tubes on the others, with grips, corner fittings and the
       flight instrument that was picked (render/vario.js).
     - the pilot: a racing harness, shoulders, a helmet with a visor that faces where the pilot looks, arms with elbows, gloves, boots.
   On Max your own craft, and others close by, then get the detailed parts of craft-max.js instead; this file says when.
   To change: RIBS, THICK (the wing's shape), BARS (the base tubes), the tables of rings TORSO and TAIL, helmet() (m).
   Uses: render/ultra/core.js, surface.js, render/glider-model.js, base-tube.js, vario.js, vario-screen.js, modes/rivals.js, util/util.js, craft-max.js, THREE.
   Used by: craft-frame.js and craft-max.js (X.bars), else nothing (it registers itself with core.js).
*/
(function () {
  'use strict';
  const X = SW.ultra,
    { lerp, smooth, clamp: limit } = SW.util,
    Vec = THREE.Vector3;
  const RIBS = 12, // bays between ribs on each half of the sail
    THICK = 0.1; // the wing's thickness, part of its chord

  /* ---------- Shapes ---------- */
  function shape(pos, uv, idx) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (idx) g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  // Several geometries as one.
  function join(list) {
    const pos = [],
      nor = [],
      uv = [],
      idx = [];
    for (const g of list) {
      const at = pos.length / 3,
        P = g.attributes.position;
      pos.push(...P.array);
      nor.push(...g.attributes.normal.array);
      uv.push(...(g.attributes.uv ? g.attributes.uv.array : new Array(P.count * 2).fill(0)));
      if (g.index) for (const i of g.index.array) idx.push(at + i);
      else for (let i = 0; i < P.count; i++) idx.push(at + i);
    }
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    o.setIndex(idx);
    return o;
  }
  /* A body made of rings along z: rows of [z, half width, half height up, half height down, middle y]. from, to: the part of the way round
     (turns: 0 the +x side, 0.25 the top); out: how far outside the rings (m), for strips that lie on the body. The rings are joined by a
     smooth curve, SUB steps between two rows. */
  function loft(rows, { seg = 28, from = 0, to = 1, out = 0, square = 2.3 } = {}) {
    const pos = [],
      uv = [],
      idx = [],
      SUB = 5,
      n = (rows.length - 1) * SUB,
      cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let j = 0; j <= n; j++) {
      const k = Math.min(rows.length - 2, Math.floor(j / SUB)),
        t = j / SUB - k,
        R = i => rows[limit(i, 0, rows.length - 1)],
        r = [0, 1, 2, 3, 4].map(q => cr(R(k - 1)[q], R(k)[q], R(k + 1)[q], R(k + 2)[q], t));
      for (let i = 0; i <= seg; i++) {
        const a = lerp(from, to, i / seg) * Math.PI * 2,
          c = Math.cos(a),
          s = Math.sin(a),
          e = 2 / square, // (a little squarer than an ellipse)
          cx = Math.sign(c) * Math.pow(Math.abs(c), e),
          sy = Math.sign(s) * Math.pow(Math.abs(s), e);
        pos.push(cx * (Math.max(0, r[1]) + out), r[4] + sy * (Math.max(0, s > 0 ? r[2] : r[3]) + out), r[0]);
        uv.push(i / seg, j / n);
        if (j < n && i < seg) {
          const q = j * (seg + 1) + i;
          idx.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1);
        }
      }
    }
    const g = shape(pos, uv, idx);
    if (to - from === 1) {
      // the seam where the ring closes: one normal for both ends
      const N = g.attributes.normal;
      for (let j = 0; j <= n; j++) {
        const a = j * (seg + 1),
          b = a + seg,
          v = new Vec(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize();
        N.setXYZ(a, v.x, v.y, v.z);
        N.setXYZ(b, v.x, v.y, v.z);
      }
    }
    return g;
  }
  const ball = (x, y, z, rx, ry, rz) => new THREE.SphereGeometry(1, 16, 12).scale(rx, ry, rz).translate(x, y, z);

  /* The wing. Its outline is the game's own (glider-model.js: leading and trailing edge by s, 0 the middle .. 1 the tip), so shadows, wires and
     what you may touch still fit. */
  function wing(half) {
    const NS = RIBS * 6,
      TOP = 20,
      LOW = 12,
      LOW_END = 0.74, // the lower skin ends here (part of the chord)
      pos = [],
      uv = [],
      idx = [],
      W = NS * 2 + 1,
      foil = c => 5 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);
    const skin = (rows, c0, sign) => {
      const base = pos.length / 3;
      for (let j = 0; j <= rows; j++) {
        const q = j / rows,
          c = c0 * q * q * (1.6 - 0.6 * q); // (closer together at the front, where it curves most)
        for (let i = -NS; i <= NS; i++) {
          const u = i / NS,
            s = Math.abs(u),
            bay = Math.sin(((s * RIBS) % 1) * Math.PI), // 0 on a rib .. 1 between two
            leZ = -2.5 + 2.9 * s + 0.05 * s ** 6,
            leY = -0.16 * s * s,
            teZ = 0.98 - 0.1 * s - 0.055 * bay * bay * (1 - 0.6 * s),
            teY = 0.12 - 0.24 * s * s,
            chord = teZ - leZ,
            camber = 0.125 * Math.sin(Math.PI * Math.pow(c, 0.75)) * (1 - 0.6 * s),
            half_ =
              THICK *
              chord *
              foil(c) *
              (sign > 0 ? 1 : 0.62 * (1 - smooth(LOW_END * 0.55, LOW_END, c)) - 0.95 * smooth(LOW_END * 0.55, LOW_END, c)),
            puff = 0.016 * bay * bay * smooth(0, 0.25, c) * (1 - 0.5 * s) * (sign > 0 ? 1 : 0.4);
          pos.push(u * half, lerp(leY, teY, c) + camber + sign * half_ + sign * puff, lerp(leZ, teZ, c));
          uv.push(u * 0.5 + 0.5, 1 - c);
          if (j < rows && i < NS) {
            const a = base + j * W + i + NS,
              b = a + W;
            if (sign > 0) idx.push(a, b, a + 1, a + 1, b, b + 1);
            else idx.push(a, a + 1, b, a + 1, b + 1, b);
          }
        }
      }
    };
    skin(TOP, 1, 1);
    skin(LOW, LOW_END, -1);
    const g = shape(pos, uv, idx),
      N = g.attributes.normal,
      low = (TOP + 1) * W;
    for (let i = 0; i < W; i++) {
      // the front edge, where the skins meet: round, not creased
      const v = new Vec(N.getX(i) + N.getX(low + i), N.getY(i) + N.getY(low + i), N.getZ(i) + N.getZ(low + i)).normalize();
      N.setXYZ(i, v.x, v.y, v.z);
      N.setXYZ(low + i, v.x, v.y, v.z);
    }
    return g;
  }
  // The sail's picture: the colours of the scheme as the game lays them out, with panels, seams, stitching and reinforcements.
  // bare: only the colours (Max draws the sewing itself, craft-sail.js).
  function sailPicture(sc, w, bare = false) {
    const h = w / 4,
      cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const g = cv.getContext('2d'),
      k = w / 1024,
      rnd = SW.util.makeRand(5),
      line = (x0, y0, x1, y1, style, wide) => {
        g.strokeStyle = style;
        g.lineWidth = wide * k;
        g.beginPath();
        g.moveTo(x0 * k, y0 * k);
        g.lineTo(x1 * k, y1 * k);
        g.stroke();
      };
    const fill = (c, x, y, a, b) => {
      g.fillStyle = c;
      g.fillRect(x * k, y * k, a * k, b * k);
    };
    fill(sc.body, 0, 0, 1024, 256);
    // the back colour sweeps forward toward the tips
    g.fillStyle = sc.te;
    g.beginPath();
    g.moveTo(0, 96 * k);
    g.quadraticCurveTo(300 * k, 176 * k, 512 * k, 206 * k);
    g.quadraticCurveTo(724 * k, 176 * k, w, 96 * k);
    g.lineTo(w, h);
    g.lineTo(0, h);
    g.fill();
    g.strokeStyle = sc.le;
    g.lineWidth = 7 * k;
    g.beginPath();
    g.moveTo(0, 90 * k);
    g.quadraticCurveTo(300 * k, 170 * k, 512 * k, 200 * k);
    g.quadraticCurveTo(724 * k, 170 * k, w, 90 * k);
    g.stroke();
    fill(sc.le, 0, 0, 1024, 46);
    fill(sc.tip, 0, 0, 62, 256);
    fill(sc.tip, 962, 0, 62, 256);
    const t = new THREE.CanvasTexture(cv);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 8;
    t.swShared = true;
    if (bare) return t;
    // panels take the light a little differently
    for (let i = 0; i < 2 * RIBS; i++)
      fill(`rgba(${i % 2 ? '255,255,255' : '0,0,0'},${0.015 + 0.02 * rnd()})`, (i * 512) / RIBS, 0, 512 / RIBS, 256);
    // batten pockets: a strip of double cloth with a row of stitches on each side
    for (let i = 1; i < 2 * RIBS; i++) {
      const x = (i * 512) / RIBS;
      fill('rgba(0,0,0,.10)', x - 2.2, 6, 4.4, 250);
      line(x - 2.4, 6, x - 2.4, 256, 'rgba(0,0,0,.28)', 0.5);
      line(x + 2.4, 6, x + 2.4, 256, 'rgba(255,255,255,.22)', 0.5);
    }
    line(0, 46, 1024, 46, 'rgba(0,0,0,.35)', 0.8); // the seam behind the front edge
    line(0, 48.5, 1024, 48.5, 'rgba(255,255,255,.25)', 0.5);
    line(0, 251, 1024, 251, 'rgba(0,0,0,.4)', 1.2); // the hem
    line(512, 0, 512, 256, 'rgba(0,0,0,.35)', 1.4);
    fill('rgba(20,22,26,.55)', 505, 0, 14, 20);
    // long soft wrinkles running in from the tips
    for (let i = 0; i < 26; i++) {
      const x = rnd() * 1024,
        y = 60 + rnd() * 190,
        L = 30 + rnd() * 90;
      line(x, y, x + L, y + (x < 512 ? 1 : -1) * L * 0.25, `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},.035)`, 3 + 4 * rnd());
    }
    return t;
  }

  // Each builder below returns shapes in the frame of the figure (glider-model.js: -z the head, +z the feet, +y the back).
  const HIP = LEGS.hipZ,
    TORSO = [
      [-0.98, 0.13, 0.08, 0.1, 0.03],
      [-0.93, 0.2, 0.12, 0.15, 0.02],
      [-0.75, 0.245, 0.16, 0.2, 0.01],
      [-0.45, 0.255, 0.19, 0.235, 0],
      [-0.12, 0.24, 0.18, 0.225, 0],
      [HIP, 0.215, 0.165, 0.2, 0],
      [HIP + 0.12, 0.13, 0.1, 0.12, 0],
      [HIP + 0.17, 0, 0, 0, 0]
    ],
    TAIL = [
      [-0.14, 0, 0, 0, 0],
      [-0.1, 0.13, 0.1, 0.12, 0],
      [0, 0.216, 0.166, 0.201, 0],
      [0.25, 0.185, 0.145, 0.17, 0],
      [0.55, 0.13, 0.11, 0.125, 0.005],
      [0.82, 0.088, 0.085, 0.09, 0.01],
      [0.96, 0.05, 0.05, 0.05, 0.012],
      [1.0, 0, 0, 0, 0.012]
    ];
  const strips = (rows, list) => join(list.map(([from, to]) => loft(rows, { seg: 4, from, to, out: 0.004 })));
  function helmet() {
    // in its own frame: the face to -z, the crown to +y, about 27 cm long with a short tail
    const shell = new THREE.SphereGeometry(1, 36, 26),
      P = shell.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i),
        y = P.getY(i),
        z = P.getZ(i),
        back = Math.max(0, z),
        chin = smooth(-0.15, -0.8, y) * smooth(0.3, -0.6, z);
      P.setXYZ(
        i,
        x * 0.122 * (1 - 0.3 * back * back),
        y * (y > 0 ? 0.135 : 0.13) * (1 - 0.25 * back * back) + 0.012 * back,
        z * (z > 0 ? 0.185 : 0.142) - 0.022 * chin
      );
    }
    shell.computeVertexNormals();
    // the visor: a patch of a slightly larger shell over the eyes
    const v = new THREE.SphereGeometry(1, 24, 10, Math.PI * 1.13, Math.PI * 0.74, Math.PI * 0.36, Math.PI * 0.23),
      Q = v.attributes.position;
    for (let i = 0; i < Q.count; i++) Q.setXYZ(i, Q.getX(i) * 0.1255, Q.getY(i) * 0.137, Q.getZ(i) * 0.1465);
    v.computeVertexNormals();
    return { shell, visor: v };
  }
  // A limb 1 m long along y (stretched to fit): thick (m) at its lower end, middle and upper end
  const limb = (lo, mid, hi) => {
    const pts = [
      [0, -0.5],
      [lo * 0.8, -0.495],
      [lo, -0.45],
      [mid, 0.12],
      [hi, 0.42],
      [hi * 0.8, 0.49],
      [0, 0.5]
    ];
    return new THREE.LatheGeometry(
      new THREE.SplineCurve(pts.map(p => new THREE.Vector2(p[0], p[1]))).getPoints(16).map(p => new THREE.Vector2(Math.max(0, p.x), p.y)),
      14
    );
  };
  // A gloved fist round a tube that runs along x
  const fist = () =>
    join([
      ball(0, -0.002, 0, 0.046, 0.036, 0.038),
      ball(0, 0.012, 0.03, 0.043, 0.03, 0.036),
      ball(0.03, -0.012, -0.018, 0.018, 0.022, 0.03)
    ]);
  const boot = () =>
    join([ball(0, 0.035, 0, 0.048, 0.075, 0.045), ball(0, -0.055, 0.008, 0.046, 0.08, 0.034), ball(0, 0.04, -0.045, 0.045, 0.05, 0.06)]);

  /* ---------- Fitting them ----------
     The game's nodes in the order traverse() meets them, taken before anything is added: a rival is a copy, so its nodes are the same ones in the
     same order. */
  // Parts that look after their own look (userData.apart: the instrument of render/vario.js, the cleat of render/vg-rope.js) are left out.
  function nodesOf(o, list = []) {
    if (o.userData.apart) return list;
    list.push(o);
    for (const c of o.children) nodesOf(c, list);
    return list;
  }
  const NODES = nodesOf(glider);
  const [torso, stripe, tail, head] = FIGURE.children,
    [tailPod, tailStripe] = tail.children;
  let parts = null;
  function build() {
    if (parts) return parts;
    const half = Math.abs(sailBase[0]),
      H = helmet(),
      at = (mesh, g) => {
        mesh.updateMatrix();
        return g.applyMatrix4(mesh.matrix.clone().invert()); // from the figure's frame to the part's own
      };
    const bars = {
      up: () => new THREE.CylinderGeometry(1, 1, 1, 16).scale(0.015, FRAME.A.distanceTo(FRAME.BL), 0.029)
    };
    parts = {
      wing: wing(half),
      // [the game's part, its Ultra shape]
      swaps: [
        [torso, at(torso, loft(TORSO))],
        [
          stripe,
          at(
            stripe,
            strips(TORSO, [
              [0.02, 0.075],
              [0.425, 0.48],
              [0.235, 0.265]
            ])
          )
        ],
        [tailPod, at(tailPod, loft(TAIL))],
        [
          tailStripe,
          at(
            tailStripe,
            strips(TAIL, [
              [0.02, 0.075],
              [0.425, 0.48]
            ])
          )
        ],
        [head, H.shell],
        [FRAME.dl, bars.up()],
        [FRAME.dr, bars.up()],
        [strap, new THREE.CylinderGeometry(0.011, 0.011, 1.25, 8).translate(0, -0.625, 0)]
      ],
      visor: H.visor,
      shoulders: join([
        ball(0, 0.03, -0.98, 0.215, 0.115, 0.13),
        ball(-0.2, 0.07, -0.94, 0.075, 0.075, 0.09),
        ball(0.2, 0.07, -0.94, 0.075, 0.075, 0.09),
        ball(0, 0.05, -1.09, 0.085, 0.08, 0.1)
      ]),
      // zip and chest pack: dark things on the harness
      kit: join([
        strips(TORSO, [[0.742, 0.758]]),
        loft(
          [
            [-0.72, 0, 0, 0, -0.2],
            [-0.7, 0.1, 0.02, 0.05, -0.2],
            [-0.45, 0.12, 0.02, 0.07, -0.21],
            [-0.25, 0.1, 0.02, 0.05, -0.21],
            [-0.23, 0, 0, 0, -0.21]
          ],
          { seg: 20 }
        )
      ]),
      upperArm: limb(0.043, 0.052, 0.058),
      foreArm: limb(0.03, 0.042, 0.042),
      fist: fist(),
      thigh: limb(0.056, 0.074, 0.08),
      shin: limb(0.04, 0.058, 0.052),
      boot: boot(),
      none: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)),
      keel: join([
        new THREE.CylinderGeometry(0.021, 0.021, 3.75, 12).rotateX(Math.PI / 2).translate(0, -0.055, -0.55),
        ball(0, -0.055, 1.32, 0.024, 0.024, 0.03),
        ball(0, -0.05, -0.55, 0.035, 0.045, 0.06)
      ]),
      nose: ball(0, -0.01, -2.4, 0.17, 0.05, 0.13)
    };
    for (const l of LEGS.l) parts.swaps.push([l.th, parts.thigh], [l.sh, parts.shin], [l.so, parts.boot]);
    for (const a of arms) parts.swaps.push([a.arm, parts.none], [a.hand, parts.none]);
    return parts;
  }

  /* ---------- The base tube ----------
     half: half its depth and half its height (m); grip: where the grips are (t, as in render/base-tube.js), gripHalf: their half depth and
     height; carbon: woven carbon instead of alloy. The hands hold the bar at t = 0.56. */
  const BARS = {
    falcon: { half: [0.0145, 0.0145], grip: [0.2, 0.82], gripHalf: [0.021, 0.021] },
    sport: { half: [0.0145, 0.0145], grip: [0.34, 0.76], gripHalf: [0.0185, 0.0185] },
    rx: { half: [0.032, 0.0125], grip: [0.38, 0.74], gripHalf: [0.0345, 0.0165], carbon: true }
  };
  X.bars = BARS;
  const barSets = {}; // glider -> its shapes
  function barSet() {
    const T = SW.baseTube,
      key = BARS[T.key] ? T.key : 'falcon';
    if (barSets[key]) return barSets[key];
    const B = BARS[key],
      // carbon: round in front, thin at the back, and narrower toward the corner fittings
      tube = (t, a, o) => {
        const s = Math.abs(t),
          c = Math.cos(a),
          k = B.carbon ? 1 - 0.36 * smooth(0.76, 0.96, s) : 1;
        o[0] = B.half[0] * k * c;
        o[1] = B.half[1] * Math.sin(a) * (B.carbon ? 1 + 0.42 * c * k : 1);
      },
      // a sleeve: half depth and height, a little fuller in its middle
      sleeve =
        (h, t0, t1, full = 0) =>
        (t, a, o) => {
          const q = (t - t0) / (t1 - t0),
            k = 1 + full * 4 * q * (1 - q);
          o[0] = h[0] * k * Math.cos(a);
          o[1] = h[1] * k * Math.sin(a);
        },
      both = f => [f(-1), f(1)],
      on = (h, t0, t1, full, steps = 2, seg = 20) =>
        both(sd => T.sweep(Math.min(sd * t0, sd * t1), Math.max(sd * t0, sd * t1), sleeve(h, sd * t0, sd * t1, full), steps, seg)),
      [g0, g1] = B.grip,
      ring = [B.gripHalf[0] + 0.0012, B.gripHalf[1] + 0.0012],
      end = B.carbon ? [0.0235, 0.0175] : [0.018, 0.018];
    // the corners: a sleeve on the bar, one up the upright, the knuckle between them and its bolt
    const corner = sd => {
      const C = sd < 0 ? FRAME.BL : FRAME.BR,
        up = new Vec().subVectors(FRAME.A, C).normalize(),
        q = new THREE.Quaternion().setFromUnitVectors(new Vec(0, 1, 0), up),
        put = (g, d) => g.applyMatrix4(new THREE.Matrix4().compose(C.clone().addScaledVector(up, d), q, new Vec(1, 1, 1)));
      return [
        put(new THREE.CylinderGeometry(1, 1, 0.1, 20).scale(0.0185, 1, 0.034), 0.05),
        ball(C.x, C.y, C.z, 0.024, 0.02, 0.034),
        new THREE.CylinderGeometry(0.008, 0.008, 0.078, 10).rotateX(Math.PI / 2).translate(C.x, C.y, C.z)
      ];
    };
    return (barSets[key] = {
      section: tube,
      tube: T.sweep(-1, 1, tube, 48, 24),
      made: X.surface(B.carbon ? M.carbon : M.tube, B.carbon ? 'shell' : 'metal'),
      grip: join(on(B.gripHalf, g0, g1, 0.05, 10)),
      trim: join([...on(ring, g0 - 0.008, g0, 0), ...on(ring, g1, g1 + 0.008, 0), ...on(end, 0.93, 1, 0), ...corner(-1), ...corner(1)])
    });
  }
  // Gives craft C the bar of the glider now flown; every frame, because the game puts its plain one back when the glider changes.
  function fitBar(C) {
    const b = barSet(),
      v = SW.vario.shapes(); // the instrument that was picked, on its side (render/vario.js)
    if (C.kit.vario.geometry !== v.body)
      for (const [k, part] of [
        ['vario', 'body'],
        ['bumper', 'bumper'],
        ['screen', 'glass']
      ])
        C.kit[k].geometry = v[part];
    if (C.bar.geometry === b.tube) return;
    C.bar.geometry = b.tube;
    C.bar.material = b.made;
    C.bar.userData.section = b.section; // (for a snapped bar: SW.baseTube.piece)
    for (const k of ['grip', 'trim']) C.kit[k].geometry = b[k];
  }

  // Woven carbon: a 2 x 2 twill, 1 cm to a tile. From farther off than a few metres it is one dark grey.
  function weave() {
    const cv = document.createElement('canvas'),
      N = 64,
      q = N / 4;
    cv.width = cv.height = N;
    const g = cv.getContext('2d');
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        const over = (x + y) % 4 < 2,
          s = over ? g.createLinearGradient(x * q, 0, (x + 1) * q, 0) : g.createLinearGradient(0, y * q, 0, (y + 1) * q);
        s.addColorStop(0, over ? '#2b2e34' : '#15171b');
        s.addColorStop(0.5, over ? '#4a4f58' : '#23262b');
        s.addColorStop(1, over ? '#2b2e34' : '#15171b');
        g.fillStyle = s;
        g.fillRect(x * q, y * q, q, q);
      }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(100, 100); // (uv is in metres)
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 8;
    t.swShared = true;
    return t;
  }

  const mat = (hex, more) => new THREE.MeshLambertMaterial(Object.assign({ color: SW.util.lin(hex) }, more));
  const M = {
    suit: mat(0x4a535f),
    glove: mat(0x24272c),
    kit: mat(0x1c1f25),
    visor: mat(0x0b1016),
    alloy: mat(0x8f969e),
    tube: mat(0xaab0b7),
    carbon: mat(0xffffff, { map: weave() }),
    rubber: mat(0x15171a),
    box: mat(0x1a1d22),
    bumper: mat(SW.vario.AMBER),
    screen: mat(0xffffff, { map: SW.varioScreen.get() }), // (brighter than white paper: see below)
    nose: mat(0xe9ecef)
  };
  M.screen.color.multiplyScalar(1.8); // the screen is lit from behind
  // What each of the game's materials is made of
  const kindOf = m => (m.side === THREE.DoubleSide ? 'cloth' : m === FRAME.mat ? 'metal' : 'fabric');

  const crafts = []; // each: { root, nodes, worn, undo, sail, fine, arms, own }
  function fit(root, own, scheme) {
    const p = build(),
      nodes = nodesOf(root);
    const of = o => nodes[NODES.indexOf(o)],
      C = { root, own, scheme, worn: [], undo: [], added: [], arms: [] },
      add = (parent, geo, m, kind, cast) => {
        const o = new THREE.Mesh(geo, X.surface(m, kind));
        o.castShadow = !!cast && own;
        o.receiveShadow = own;
        parent.add(o);
        C.added.push(o);
        return o;
      };
    X.dress(root, m => kindOf(m), C.worn);
    for (const [o, g] of p.swaps) {
      const t = of(o),
        was = t.geometry;
      t.geometry = g;
      C.undo.push(() => (t.geometry = was));
    }
    const hm = of(head);
    hm.material = X.surface(C.worn.find(w => w[0] === hm)[1], 'shell');
    if (own) for (const o of nodes) if (o.isMesh && o.material.swUltra) o.receiveShadow = true;
    C.head = hm;
    C.fig = of(FIGURE);
    C.sail = of(sailMesh);
    C.plain = C.worn.find(w => w[0] === C.sail)[1];
    C.cloth = C.sail.material;
    const rg = of(rig);
    C.fine = add(rg, p.wing, C.plain, 'cloth', true);
    add(rg, p.keel, M.alloy, 'metal', true);
    add(rg, p.nose, M.nose, 'shell');
    // the base tube; what sits on it hangs from it, so it goes when the bar snaps
    C.bar = of(FRAME.base);
    C.undo.push(() => {
      C.bar.geometry = SW.baseTube.geo;
      delete C.bar.userData.section;
    });
    C.kit = {
      grip: add(C.bar, p.none, M.rubber, 'fabric', true),
      trim: add(C.bar, p.none, M.alloy, 'metal'),
      vario: add(C.bar, p.none, M.box, 'fabric'),
      bumper: add(C.bar, p.none, M.bumper, 'fabric'),
      screen: add(C.bar, p.none, M.screen, 'lcd')
    };
    C.shoulders = add(C.fig, p.shoulders, M.suit, 'fabric', true);
    if (own) {
      SW.ownBody.wear(X.surface(M.suit, 'fabric'));
      C.undo.push(() => SW.ownBody.wear(null));
    }
    add(C.fig, p.kit, M.kit, 'fabric', true);
    add(hm, p.visor, M.visor, 'glass');
    for (const a of arms)
      C.arms.push({
        sd: a.sd,
        arm: of(a.arm),
        up: add(root, p.upperArm, M.suit, 'fabric', true),
        lo: add(root, p.foreArm, M.suit, 'fabric', true),
        fist: add(root, p.fist, M.glove, 'fabric', true)
      });
    C.of = of;
    C.parts = NODES.map(of);
    crafts.push(C);
    return C;
  }
  function strip(C) {
    if (C.look) X.craftMax.strip(C);
    if (C.bare) C.bare.dispose();
    for (const o of C.added) o.parent.remove(o);
    for (const u of C.undo) u();
    C.head.rotation.x = 0;
    C.sail.visible = true;
    X.undress(C.worn);
    if (C.picture) C.picture.dispose();
  }

  const a0 = new Vec(),
    a1 = new Vec(),
    dir = new Vec(),
    elbow = new Vec(),
    aim = new Vec(),
    UP_ = new Vec(0, 1, 0),
    ARM = 0.6; // m from shoulder to grip with the arm straight
  function between(m, from, to) {
    aim.subVectors(to, from);
    const L = aim.length();
    m.position.copy(from).addScaledVector(aim, 0.5);
    m.scale.set(1, L * 1.06, 1);
    m.quaternion.setFromUnitVectors(UP_, aim.multiplyScalar(1 / Math.max(L, 1e-5)));
  }
  function pose(C, dt) {
    fitBar(C);
    // Max: the detailed craft for your own and for others close by
    const fine = X.max && X.craftMax.near(C);
    if (fine && !C.look) X.craftMax.dress(C, C.of);
    if (C.look) X.craftMax.show(C, fine);
    if (fine) {
      const key = C.own ? schemeKey : C.scheme;
      if (C.bareOf !== key) {
        if (C.bare) C.bare.dispose();
        C.bare = sailPicture(SCHEMES[(C.bareOf = key)], C.own ? 4096 : 2048, true);
      }
      if (C.own && sailLocked && C.cloth.map !== C.bare) {
        // a crash folds the game's own sail: it wears the same colours
        C.cloth.map = C.bare;
        C.cloth.needsUpdate = true;
        C.cloth.swFlap.value.set(0, 0);
      }
      X.craftMax.pose(C, dt, C.bare, key);
      return;
    }
    const locked = C.own && sailLocked;
    C.fine.visible = !locked;
    C.sail.visible = locked;
    if (C.plain.map !== C.seen) {
      // new colours: draw their picture
      C.seen = C.plain.map;
      if (C.picture) C.picture.dispose();
      C.picture = sailPicture(SCHEMES[C.own ? schemeKey : C.scheme], C.own ? 4096 : 1024);
      C.cloth.map = C.picture;
      C.cloth.needsUpdate = true;
    }
    const f = C.cloth.swFlap.value,
      v = C.own ? S.v : 14;
    f.set(locked ? 0 : C.own && S.stalled ? 0.05 : 0.002 + 0.007 * limit(v / 40, 0, 1), 16 + v * 0.7);
    // upright (the figure hangs lower then): the pilot looks forward from an upright body, prone: up from a lying one
    const u = limit((C.own ? hangDrop : C.fig.position.z) / UPRIGHT_DROP, 0, 1); // (your own figure lies elsewhere in the helmet cam)
    C.head.rotation.x = -1.4 * u;
    C.shoulders.visible = !(C.own && SW.ownBody.on); // (in your helmet cam they are own-body.js's, and the neck would stand in the view)
    for (const a of C.arms) {
      // the game's straight arm says where the shoulder and the hand are; the elbow goes out and back
      const m = a.arm;
      dir.set(0, 1, 0).applyQuaternion(m.quaternion);
      const L = m.scale.y;
      a0.copy(m.position).addScaledVector(dir, -L / 2);
      a1.copy(m.position).addScaledVector(dir, L / 2);
      const bend = Math.sqrt(Math.max(0.0004, (ARM * ARM - L * L) / 4));
      aim.set(a.sd, -0.3, 0.25);
      aim.addScaledVector(dir, -aim.dot(dir)).normalize();
      elbow.addVectors(a0, a1).multiplyScalar(0.5).addScaledVector(aim, bend);
      between(a.up, elbow, a0);
      between(a.lo, a1, elbow);
      a.fist.position.copy(a1);
      a.fist.rotation.y = a.sd * FRAME.gripTurn * (1 - u); // along the bar
      a.up.visible = a.lo.visible = a.fist.visible = m.visible;
    }
  }

  X.parts.push({
    set(on) {
      if (on) {
        X.makeTextures();
        fit(glider, true);
        SW.rivals.list.forEach((r, i) => fit(r.mesh, false, RIVAL_SAILS[i % RIVAL_SAILS.length]));
      } else {
        for (const C of crafts) strip(C);
        crafts.length = 0;
        X.craftMax.free();
      }
    },
    frame(dt) {
      for (const C of crafts) if (C.own || C.root.visible) pose(C, dt);
      if (X.max) X.craftMax.frame(glider);
    }
  });
})();
