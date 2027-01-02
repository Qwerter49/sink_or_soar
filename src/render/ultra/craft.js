/* Ultra graphics: the gliders and their pilots, yours and the rivals'.
   The game's own model (render/glider-model.js) stays in charge: it poses, bends, breaks and hides its parts as ever. Ultra gives those parts
   better shapes (each in the old part's own frame, so every pose fits) and materials, and adds what was missing:
     - the sail: a wing with an upper and a lower skin (render/wing-shape.js; the Falcon: one sheet, render/airframe.js), battens and a scalloped back
       edge, its picture drawn finer with seams and stitching.
       In a crash the game folds its own sail; that one is shown then.
     - the frame: slim streamlined uprights, the keel, a nose cone, and the base tube that render/base-tube.js shapes, raw or
       black as the glider is set up (config/glider-setup.js), with corner fittings and the
       flight instrument that was picked (render/vario.js).
     - the pilot: a racing harness, shoulders, a helmet with a visor that faces where the pilot looks, arms with elbows, gloves, boots.
   On Max your own craft, and others close by, then get the detailed parts of craft-max.js instead; this file says when.
   To change: the shapes in build() (the base tubes), the tables of rings TORSO and TAIL, helmet() (m).
   Uses: render/ultra/core.js, surface.js, render/glider-model.js, wing-shape.js, airframe.js, sails.js, base-tube.js, parked-gliders.js, vario.js, vario-screen.js, modes/rivals.js, util/util.js, craft-max.js, THREE.
   Used by: nothing (it registers itself with core.js).
*/
(function () {
  'use strict';
  const X = SW.ultra,
    { lerp, smooth, clamp: limit } = SW.util,
    Vec = THREE.Vector3;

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

  X.bodies = { loft, join, ball }; // (for craft-apron.js)

  /* The wing of glider `key`: with an undersail as render/wing-shape.js has it, or one sheet and the sleeve round its front tube (render/airframe.js).
     Its outline is that of the game's own model, so shadows, wires and what you may touch still fit. */
  function wing(key) {
    const W = SW.wing.of(key),
      fine = { step: W ? 6 : 10, top: 20, low: 12 };
    return W ? SW.wing.build(W, fine) : SW.airframe.sheet({ ...fine, wrap: SW.airframe.wraps(key) });
  }
  // The glider that craft C is (of GLIDERS)
  const kindOfCraft = C => (C && C.root.userData.glider) || SW.baseTube.key;
  // Each builder below returns shapes in the frame of the figure (glider-model.js: -z the head, +z the feet, +y the back).
  const HIP = LEGS.hipZ,
    // (the shoulders at 0: the same lengths as the detailed pilot of Max)
    TORSO = [
      [-0.06, 0.1, 0.06, 0.07, 0.03],
      [-0.02, 0.165, 0.1, 0.115, 0.02],
      [0.07, 0.195, 0.125, 0.15, 0.01],
      [0.21, 0.2, 0.14, 0.175, 0],
      [0.37, 0.19, 0.135, 0.17, 0],
      [HIP, 0.18, 0.13, 0.16, 0],
      [HIP + 0.1, 0.11, 0.085, 0.1, 0],
      [HIP + 0.14, 0, 0, 0, 0]
    ],
    TAIL = [
      [-0.12, 0, 0, 0, 0],
      [-0.09, 0.11, 0.085, 0.1, 0],
      [0, 0.181, 0.131, 0.161, 0],
      [0.25, 0.165, 0.125, 0.15, 0],
      [0.55, 0.12, 0.1, 0.115, 0.005],
      [0.82, 0.085, 0.08, 0.085, 0.01],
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
  const [torso, stripe, tail, head, band, deck] = FIGURE.children,
    [tailPod, tailStripe, tailBand, tailDeck] = tail.children;
  let parts = null;
  function build() {
    if (parts) return parts;
    const H = helmet(),
      at = (mesh, g) => {
        mesh.updateMatrix();
        return g.applyMatrix4(mesh.matrix.clone().invert()); // from the figure's frame to the part's own
      };
    const bars = {
      up: () => new THREE.CylinderGeometry(1, 1, 1, 16).scale(0.015, FRAME.A.distanceTo(FRAME.BL), 0.029)
    };
    parts = {
      wings: {}, // glider -> its wing, made when it is first flown
      frames: {}, // glider -> the open frame of a single surface wing, the same
      keels: {}, // and its keel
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
        [
          band,
          at(
            band,
            strips(TORSO, [
              [0.05, 0.11],
              [0.39, 0.45]
            ])
          )
        ],
        [
          tailBand,
          at(
            tailBand,
            strips(TAIL, [
              [0.055, 0.105],
              [0.395, 0.445]
            ])
          )
        ],
        [deck, at(deck, strips(TORSO, [[0.165, 0.335]]))],
        [tailDeck, at(tailDeck, strips(TAIL, [[0.17, 0.33]]))],
        [head, H.shell],
        [FRAME.dl, bars.up()],
        [FRAME.dr, bars.up()],
        [strap, new THREE.CylinderGeometry(0.011, 0.011, 1.25, 8, 10).translate(0, -0.625, 0)]
      ],
      visor: H.visor,
      shoulders: join([
        ball(0, 0.01, 0, 0.19, 0.09, 0.09),
        ball(-0.18, 0.015, 0.005, 0.07, 0.07, 0.075),
        ball(0.18, 0.015, 0.005, 0.07, 0.07, 0.075),
        ball(0, 0.025, -0.1, 0.07, 0.068, 0.09)
      ]),
      // zip and chest pack: dark things on the harness
      kit: join([
        strips(TORSO, [[0.742, 0.758]]),
        loft(
          [
            [0.1, 0, 0, 0, -0.14],
            [0.12, 0.09, 0.02, 0.04, -0.14],
            [0.24, 0.1, 0.02, 0.055, -0.155],
            [0.36, 0.09, 0.02, 0.04, -0.15],
            [0.38, 0, 0, 0, -0.15]
          ],
          { seg: 20 }
        )
      ]),
      upperArm: limb(0.043, 0.052, 0.058),
      foreArm: limb(0.03, 0.042, 0.042),
      thigh: limb(0.056, 0.074, 0.08),
      shin: limb(0.04, 0.058, 0.052),
      boot: boot(),
      none: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)),
      nose: ball(0, -0.01, -2.4, 0.17, 0.05, 0.13)
    };
    for (const l of LEGS.l) parts.swaps.push([l.th, parts.thigh], [l.sh, parts.shin], [l.so, parts.boot]);
    for (const a of arms) parts.swaps.push([a.arm, parts.none], [a.fore, parts.none], [a.hand, parts.none]);
    return parts;
  }

  const KEEL_FROM = -2.43; // m: z of the front end of the keel, in the rig
  function keel(key) {
    const end = SW.wing.keelEnd(key);
    return join([
      new THREE.CylinderGeometry(0.021, 0.021, end - KEEL_FROM, 12).rotateX(Math.PI / 2).translate(0, -0.055, (end + KEEL_FROM) / 2),
      ball(0, -0.055, end, 0.024, 0.024, 0.03),
      ball(0, -0.05, -0.55, 0.035, 0.045, 0.06)
    ]);
  }

  /* ---------- The base tube and the uprights ----------
     The bar's line and its outline are those of render/base-tube.js, in their real thickness, and so is what the hands close round (hand). What it is made
     of, and the uprights, are as the glider is set up (config/glider-setup.js). */
  const barSets = {}; // the glider and what is on it -> its shapes
  function barSet() {
    const T = SW.baseTube,
      setup = SW.gliderSetup.now,
      key = `${T.id} ${setup.down} ${setup.barFinish}`;
    if (barSets[key]) return barSets[key];
    const B = T.bar,
      // a sleeve round the bar from t0 to t1 on both sides, `more` m thicker than it
      on = (t0, t1, more, fine = 1) =>
        [-1, 1].map(sd =>
          T.sweep(T.rows(Math.min(sd * t0, sd * t1), Math.max(sd * t0, sd * t1), fine), (t, a, o) => T.section(t, a, o, more), 24)
        ),
      wrap = T.bar.hand[0] - (T.bar.round || 0), // m: how thick the grip is
      [g0, g1] = B.grip || [];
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
    // round uprights, with foam pads on the Alpha (bar.pads: base-tube.js), or the wing section
    const { pads, hand } = T.bar,
      ROUND = 0.0145, // m: half their thickness
      long = FRAME.A.distanceTo(FRAME.BL),
      tubeOf = (r, from, to) =>
        new THREE.CylinderGeometry(1, 1, (to - from) * long, 20)
          .scale(r / rig.scale.x, 1, r / rig.scale.z)
          .translate(0, (0.5 - (from + to) / 2) * long * topUp, 0),
      topUp = Math.sign(new Vec(0, 1, 0).applyQuaternion(FRAME.dl.quaternion).y); // (which end of the tube's shape is its top)
    // moulded in black it is woven carbon
    const made = setup.barFinish === 'raw' ? [M.tube, 'metal'] : B.carbon ? [M.carbon, 'shell'] : [M.black, 'metal'];
    return (barSets[key] = {
      upright: setup.down === 'round' ? tubeOf(ROUND, 0, 1) : null, // (null: the wing section)
      pad: pads ? tubeOf(hand[0], ...pads) : parts.none,
      section: T.section,
      tube: T.sweep(T.rows(-1, 1, 4), T.section, 28),
      made: X.surface(...made),
      grip: B.grip ? join(on(g0, g1, wrap, 3)) : parts.none,
      trim: join([
        ...(B.grip ? [...on(g0 - 0.008, g0, wrap + 0.0012), ...on(g1, g1 + 0.008, wrap + 0.0012)] : []),
        ...on(0.945, 1, 0.0022),
        ...corner(-1),
        ...corner(1)
      ])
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
    for (const u of C.uprights) {
      u.tube.geometry = b.upright || u.was;
      u.pad.geometry = b.pad;
    }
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
    black: mat(0x24262b),
    carbon: mat(0xffffff, { map: weave() }),
    rubber: mat(0x15171a),
    box: mat(0x1a1d22),
    bumper: mat(SW.vario.AMBER),
    screen: mat(0xffffff, { map: SW.varioScreen.get() }), // (brighter than white paper: see below)
    nose: mat(0xe9ecef)
  };
  M.screen.color.multiplyScalar(1.8); // the screen is lit from behind
  // What each of the game's materials is made of
  const kindOf = m => (m.side === THREE.DoubleSide ? 'cloth' : m.userData.metal || m === SW.airframe.metal ? 'metal' : 'fabric');

  const gloves = {}; // your left and right hand (-1, 1) and the other pilots' (0): SW.hands.glove
  const crafts = []; // each: { root, nodes, worn, undo, sail, fine, arms, own }
  function fit(root, own, scheme) {
    const p = build(),
      nodes = nodesOf(root),
      close = own || !!root.userData.parked; // (one that you see from close by, with shadows on it and from it)
    const of = o => (own ? o : nodes[NODES.indexOf(o)]), // (a crash that throws you off changes the order of your own glider's nodes)
      C = { root, own, scheme, worn: [], undo: [], added: [], arms: [] },
      add = (parent, geo, m, kind, cast) => {
        const o = new THREE.Mesh(geo, X.surface(m, kind));
        o.castShadow = !!cast && close;
        o.receiveShadow = close;
        parent.add(o);
        C.added.push(o);
        return o;
      };
    X.dress(root, m => kindOf(m), C.worn);
    for (const [o, g] of p.swaps) {
      const t = of(o),
        was = t.geometry;
      t.geometry = own && o === strap ? g.clone() : g; // (your strap bends, the other pilots' stay straight)
      C.undo.push(() => (t.geometry = was));
    }
    const hm = of(head);
    hm.material = X.surface(C.worn.find(w => w[0] === hm)[1], 'shell');
    if (close) for (const o of nodes) if (o.isMesh && o.material.swUltra) o.receiveShadow = true;
    C.undo.push(() => (of(SW.airframe.mesh).geometry = SW.airframe.plain(kindOfCraft(C))));
    C.head = hm;
    C.fig = of(FIGURE);
    C.sail = of(sailMesh);
    C.plain = C.worn.find(w => w[0] === C.sail)[1];
    C.cloth = C.sail.material;
    const rg = of(rig);
    C.fine = add(rg, p.none, C.plain, 'cloth', true);
    C.keel = add(rg, p.none, M.alloy, 'metal', true);
    add(rg, p.nose, M.nose, 'shell');
    // the base tube; what sits on it hangs from it, so it goes when the bar snaps
    C.bar = of(FRAME.base);
    C.undo.push(() => {
      C.bar.geometry = root.userData.parked && root.userData.glider ? SW.baseTube.plainOf(root.userData.glider) : SW.baseTube.geo;
      delete C.bar.userData.section;
    });
    C.kit = {
      grip: add(C.bar, p.none, M.rubber, 'fabric', true),
      trim: add(C.bar, p.none, M.alloy, 'metal'),
      vario: add(C.bar, p.none, M.box, 'fabric'),
      bumper: add(C.bar, p.none, M.bumper, 'fabric'),
      screen: add(C.bar, p.none, M.screen, 'lcd')
    };
    if (root.userData.parked) for (const k of ['vario', 'bumper', 'screen']) C.kit[k].visible = false; // (your instrument is on the glider you fly)
    C.shoulders = add(C.fig, p.shoulders, M.suit, 'fabric', true);
    C.pack = add(C.fig, p.kit, M.kit, 'fabric', true);
    add(hm, p.visor, M.visor, 'glass');
    // the hands: yours move, one for each side (kept, as the crafts are built again for every change of graphics); the other pilots' rest, and share one
    for (const a of arms) {
      const glove = (gloves[own ? a.sd : 0] = gloves[own ? a.sd : 0] || SW.hands.glove(9, 3));
      C.arms.push({
        sd: a.sd,
        glove,
        arm: of(a.arm),
        up: add(root, p.upperArm, M.suit, 'fabric', true),
        lo: add(root, p.foreArm, M.suit, 'fabric', true),
        fist: add(root, glove.geometry, M.glove, 'fabric', true)
      });
    }
    C.uprights = [FRAME.dl, FRAME.dr].map(o => ({ tube: of(o), was: of(o).geometry, pad: add(of(o), p.none, M.rubber, 'fabric', true) }));
    if (own) C.apron = X.apronFor(C, add, of);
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

  const aim = new Vec(),
    UP_ = new Vec(0, 1, 0),
    lies = new THREE.Matrix4();
  function between(m, from, to) {
    aim.subVectors(to, from);
    const L = aim.length();
    m.position.copy(from).addScaledVector(aim, 0.5);
    m.scale.set(1, L * 1.06, 1);
    m.quaternion.setFromUnitVectors(UP_, aim.multiplyScalar(1 / Math.max(L, 1e-5)));
  }
  // The wing and the keel of the glider now flown, or another pilot's own
  function fitWing(C) {
    const key = kindOfCraft(C),
      { wings, frames, keels } = parts;
    if (!wings[key]) SW.rivals.onRig(C.root, () => (wings[key] = wing(key)));
    C.fine.geometry = wings[key];
    C.keel.geometry = keels[key] = keels[key] || keel(key);
    if (C.own && sailLocked) return; // (in a wreck the frame is folded: render/crash-fx.js)
    frames[key] = frames[key] || (SW.airframe.single(key) ? SW.rivals.onRig(C.root, SW.airframe.fine) : SW.airframe.none);
    C.of(SW.airframe.mesh).geometry = frames[key];
  }
  // The colours a craft wears: yours, those of a glider of yours that stands there (render/parked-gliders.js), or a rival's
  const schemeOf = C => (C.own ? ownScheme : C.root.userData.scheme || SCHEMES[C.scheme]);
  function pose(C, dt, plain) {
    fitBar(C);
    fitWing(C);
    // Max: the detailed craft for your own and for others close by
    const fine = !plain && X.max && X.craftMax.near(C);
    if (fine && !C.look) X.craftMax.dress(C, C.of);
    if (C.look) X.craftMax.show(C, fine);
    if (fine) {
      const sc = schemeOf(C);
      if (C.bareOf !== sc || C.bareKind !== kindOfCraft(C)) {
        if (C.bare) C.bare.dispose();
        C.bare = X.sailPicture((C.bareOf = sc), C.own ? 4096 : 2048, true, (C.bareKind = kindOfCraft(C)));
      }
      if (C.own && sailLocked && C.cloth.map !== C.bare) {
        // a crash folds the game's own sail: it wears the same colours
        C.cloth.map = C.bare;
        C.cloth.needsUpdate = true;
        C.cloth.swFlap.value.set(0, 0);
      }
      X.craftMax.pose(C, dt, C.bare, sc);
      return;
    }
    const locked = C.own && sailLocked;
    C.fine.visible = !locked;
    C.sail.visible = locked;
    if (C.plain.map !== C.seen || C.kind !== kindOfCraft(C)) {
      // new colours, or a wing with other battens: draw their picture
      C.seen = C.plain.map;
      C.kind = kindOfCraft(C);
      if (C.picture) C.picture.dispose();
      C.picture = X.sailPicture(schemeOf(C), C.own ? 4096 : C.root.userData.parked ? 2048 : 1024, false, C.kind);
      C.cloth.map = C.picture;
      C.cloth.needsUpdate = true;
    }
    SW.sails.film(C.cloth, schemeOf(C).film);
    const v = C.own ? S.v : C.root.userData.parked ? 0 : 14; // m/s
    C.cloth.swFlap.value.set(locked ? 0 : SW.wing.tremble(C.kind, v, C.own && S.stalled), 16 + v * 0.7);
    C.cloth.swVg.value = C.own && !locked ? vgS.v : 0;
    const is = C.own ? PILOT : C.root.userData.pilot.pose; // (render/pilot-pose.js)
    C.head.rotation.x = 0.93 * (is.neck - Math.PI / 2); // (the pilot looks ahead, whatever the torso does)
    C.shoulders.visible = !(C.own && SW.ownBody.on); // (the neck and collar: you look out over them)
    if (C.apron) C.apron();
    for (const a of C.arms) {
      const { shoulder, elbow, hand, wrist, x, y, z, roll } = a.arm.userData.at; // (glider-model.js poseArm)
      a.glove.shape(C.own ? SW.hands.grip(a.sd) : 0, roll, C.own ? is.hands[handOf(a.sd)] : 0);
      between(a.up, elbow, shoulder);
      between(a.lo, wrist, elbow);
      a.fist.position.copy(hand);
      a.fist.quaternion.setFromRotationMatrix(lies.makeBasis(x, y, z));
      a.fist.scale.x = a.sd; // (the left one is the right one in a mirror)
      a.up.visible = a.lo.visible = a.fist.visible = a.arm.visible;
    }
  }

  // A parked glider that was dressed anew in this frame, for a photo of it right away (ui/setup-shop.js): as Ultra draws it, without Max's details
  X.poseParked = root => {
    const C = crafts.find(c => c.root === root);
    if (C) SW.parked.asIts(root, () => pose(C, 0, true));
  };

  X.parts.push({
    set(on) {
      if (on) {
        X.makeTextures();
        fit(glider, true);
        SW.rivals.list.forEach((r, i) => fit(r.mesh, false, RIVAL_SAILS[i % RIVAL_SAILS.length]));
        for (const { mesh } of SW.parked.list) fit(mesh, false);
      } else {
        for (const C of crafts) strip(C);
        crafts.length = 0;
        X.craftMax.free();
        SW.setWing(GL.key); // (the game's own tubes, as they are set up now)
        SW.parked.again();
      }
    },
    frame(dt) {
      for (const C of crafts)
        if (C.root.userData.parked) C.root.visible && SW.parked.asIts(C.root, () => pose(C, dt));
        else if (C.own || C.root.visible) pose(C, dt);
      if (X.max) X.craftMax.frame(glider);
    }
  });
})();
