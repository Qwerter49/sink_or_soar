/* Ultra graphics: the pilot in the apron harness of the training hills (render/lesson-gear.js says when it is worn: SW.apron.on).
   Your own craft only, because no other pilots fly there. The parts are made with the craft and only shown or hidden afterwards. The legs and the arms
   are those of craft.js in other colours; the pod, its pack and the racing helmet are hidden. Max has its own (craft-pilot.js).
   In the figure's frame: the head toward -z, the feet toward +z, the back toward +y.
   Uses: craft.js (X.bodies, X.surface), render/lesson-gear.js, glider-model.js (LEGS, PILOT), THREE. Used by: craft.js (fit, pose).
*/
(function () {
  'use strict';
  const X = SW.ultra,
    Vec = THREE.Vector3,
    { loft, join, ball } = X.bodies,
    HIP = LEGS.hipZ,
    K = SW.apron.COLORS,
    mat = (hex, more) => new THREE.MeshLambertMaterial({ color: SW.util.lin(hex), ...more }),
    M = {
      cloth: mat(K.cloth, { side: THREE.DoubleSide }),
      strap: mat(K.straps),
      shirt: mat(K.shirt),
      skin: mat(K.skin),
      glass: mat(0x0b0d10),
      sole: mat(0xf0eee8),
      lining: mat(0x1c1d20, { side: THREE.BackSide })
    };
  // Rows as in craft.js: [z, half width, half height to the back, half height to the belly, middle y]
  const CHEST = [
      [-0.055, 0.075, 0.05, 0.055, 0.03],
      [-0.02, 0.15, 0.085, 0.095, 0.02],
      [0.07, 0.178, 0.108, 0.122, 0.01],
      [0.2, 0.174, 0.112, 0.128, 0],
      [0.34, 0.156, 0.102, 0.118, 0],
      [0.44, 0.158, 0.106, 0.116, 0]
    ],
    HIPS = [
      [0.375, 0.155, 0.102, 0.115, 0],
      [0.4, 0.164, 0.112, 0.122, 0],
      [0.48, 0.166, 0.118, 0.12, 0],
      [0.56, 0.156, 0.11, 0.11, 0],
      [0.62, 0.1, 0.07, 0.07, 0],
      [0.64, 0, 0, 0, 0]
    ],
    PANEL = [
      [0.055, 0.185, 0.11, 0.129, 0.011],
      [0.12, 0.188, 0.115, 0.135, 0.006],
      [0.22, 0.183, 0.115, 0.138, 0],
      [0.34, 0.168, 0.11, 0.13, 0],
      [0.46, 0.176, 0.12, 0.131, 0],
      [0.54, 0.17, 0.12, 0.128, 0],
      [0.62, 0.15, 0.12, 0.122, 0]
    ];
  // A flat strap, wide and thick (m), through these points: its flat side faces away from the line that runs along the body
  function strap(pts, wide = 0.038, thick = 0.006) {
    const line = new THREE.CatmullRomCurve3(pts.map(p => new Vec(...p))),
      N = 28,
      ring = [
        [-1, -0.4],
        [-0.9, 1],
        [0.9, 1],
        [1, -0.4]
      ],
      pos = [],
      idx = [],
      out = new Vec(),
      side = new Vec();
    for (let i = 0; i <= N; i++) {
      const p = line.getPoint(i / N),
        way = line.getTangent(i / N);
      out
        .set(p.x, p.y, 0)
        .addScaledVector(way, -(p.x * way.x + p.y * way.y))
        .normalize();
      side.crossVectors(way, out);
      for (const [s, o] of ring) {
        const q = p
          .clone()
          .addScaledVector(side, (s * wide) / 2)
          .addScaledVector(out, o * thick);
        pos.push(q.x, q.y, q.z);
      }
      if (i < N)
        for (let j = 0; j < 3; j++) {
          const a = i * 4 + j;
          idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const flat = g.toNonIndexed(); // (sharp edges)
    flat.computeVertexNormals();
    return flat;
  }
  // The head in its own frame: the face to -z, the crown to +y
  function face() {
    const g = new THREE.SphereGeometry(1, 32, 24),
      P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i),
        y = P.getY(i),
        z = P.getZ(i),
        low = Math.max(0, -y),
        jaw = 1 - 0.32 * low * low; // (narrower toward the chin)
      P.setXYZ(i, x * 0.078 * jaw, y * (y > 0 ? 0.11 : 0.122), z * (z > 0 ? 0.095 * (1 - 0.35 * low) : 0.095) - 0.006 * low);
    }
    g.computeVertexNormals();
    const nose = new THREE.SphereGeometry(1, 10, 8).scale(0.013, 0.024, 0.018).rotateX(-0.25).translate(0, -0.025, -0.097);
    return join([g, nose, ball(-0.078, -0.018, 0.012, 0.01, 0.028, 0.017), ball(0.078, -0.018, 0.012, 0.01, 0.028, 0.017)]);
  }
  // Half a shell: round over the crown, higher over the brow than at the neck
  function lid(more = 0) {
    const g = new THREE.SphereGeometry(1, 36, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
      P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i),
        y = P.getY(i),
        z = P.getZ(i),
        low = 1 - y; // 1 at the edge
      P.setXYZ(i, x * (0.106 + more), 0.022 + y * (0.112 + more) - low * low * 0.045 * (z > 0 ? z : 0.12 * z), 0.006 + z * (0.134 + more));
    }
    g.computeVertexNormals();
    return g;
  }
  function glasses() {
    const g = new THREE.SphereGeometry(1, 26, 6, Math.PI * 1.14, Math.PI * 0.72, Math.PI * 0.43, Math.PI * 0.13).scale(
        0.0835,
        0.118,
        0.103
      ),
      arm = sd => new THREE.BoxGeometry(0.004, 0.007, 0.085).translate(sd * 0.0805, 0.006, -0.025);
    return join([g, arm(-1), arm(1)]);
  }

  /* The parts for craft C; add: craft.js, of: the craft's copy of one of the game's parts. show(): each frame, before the pose. */
  X.apronFor = function (C, add, of) {
    const fig = C.fig,
      own = [],
      heads = [],
      flaps = [],
      put = (parent, geo, m, cast = true) => {
        const o = add(parent, geo, m, 'fabric', cast);
        own.push(o);
        return o;
      };
    put(fig, loft(CHEST), M.shirt);
    put(fig, loft(HIPS), LEGS.mat);
    put(fig, loft(PANEL, { seg: 26, from: 0.56, to: 0.94 }), M.cloth);
    // over the shoulders: hidden in the helmet cam, as they lie beside your eyes
    const near = [
      put(
        fig,
        join([
          ball(0, 0.012, 0, 0.17, 0.078, 0.075),
          ball(-0.18, 0.015, 0.005, 0.066, 0.066, 0.07),
          ball(0.18, 0.015, 0.005, 0.066, 0.066, 0.07)
        ]),
        M.shirt
      ),
      put(fig, ball(0, 0.03, -0.09, 0.052, 0.052, 0.1), M.skin)
    ];
    const ribbons = [];
    for (const sd of [-1, 1]) {
      const up = sd > 0 ? 0.004 : 0; // (one crosses over the other)
      ribbons.push(
        strap([
          [sd * 0.115, -0.126, 0.1],
          [sd * 0.122, -0.098, 0.01],
          [sd * 0.12, -0.01, -0.062],
          [sd * 0.112, 0.082, -0.01],
          [sd * 0.075, 0.121 + up, 0.12],
          [0, 0.122 + up, 0.25],
          [-sd * 0.075, 0.11 + up, 0.35],
          [-sd * 0.135, 0.075, 0.44],
          [-sd * 0.165, 0.0, 0.5]
        ])
      );
      const flap = new THREE.Group(),
        l = LEGS.l.find(q => q.sd === sd);
      flap.position.set(sd * 0.085, 0, HIP);
      fig.add(flap);
      put(flap, new THREE.CylinderGeometry(0.093, 0.09, 0.27, 18, 4, true, -1.25, 2.5).rotateX(Math.PI / 2).translate(0, 0, 0.09), M.cloth);
      put(flap, new THREE.TorusGeometry(0.079, 0.008, 6, 28).scale(1, 1, 2.4).translate(0, 0, 0.15), M.strap);
      flaps.push({ flap, sd });
      put(of(l.so), join([ball(0, -0.05, 0.034, 0.048, 0.09, 0.014), ball(0, 0.035, 0.036, 0.044, 0.07, 0.015)]), M.sole, false);
    }
    put(fig, join(ribbons), M.strap);
    const head = new THREE.Group();
    fig.add(head);
    C.undo.push(() => fig.remove(head, ...flaps.map(f => f.flap)));
    heads.push(put(head, face(), M.skin), put(head, glasses(), M.glass, false), put(head, lid(-0.006), M.lining, false));
    const shell = add(head, lid(), helmetMat, 'shell', true);
    own.push(shell);
    // the edge of the shell, and the chin strap
    const edge = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2,
        z = Math.sin(a);
      edge.push(new Vec(Math.cos(a) * 0.106, 0.022 - 0.045 * (z > 0 ? z : 0.12 * z), 0.006 + z * 0.134));
    }
    const chin = new THREE.CatmullRomCurve3(
      [
        [-0.098, 0.03, 0],
        [-0.082, -0.05, -0.018],
        [-0.045, -0.112, -0.045],
        [0, -0.128, -0.052],
        [0.045, -0.112, -0.045],
        [0.082, -0.05, -0.018],
        [0.098, 0.03, 0]
      ].map(p => new Vec(...p))
    );
    put(
      head,
      join([
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge, true), 60, 0.0045, 6, true),
        new THREE.TubeGeometry(chin, 30, 0.005, 5)
      ]),
      M.strap,
      false
    );
    const sleeves = { suit: C.arms[0].up.material, shirt: X.surface(M.shirt, 'fabric') };

    let was = null;
    return function show() {
      const on = SW.apron.on,
        inside = SW.ownBody.on; // you look out of the pilot's own eyes
      if (on !== was) {
        was = on;
        for (const o of own) o.visible = on;
        C.pack.visible = !on;
        for (const a of C.arms) a.up.material = a.lo.material = on ? sleeves.shirt : sleeves.suit;
      }
      if (!on) return;
      C.shoulders.visible = false;
      for (const o of near) o.visible = !inside;
      head.visible = !inside;
      head.position.copy(C.head.position);
      head.rotation.x = C.head.rotation.x;
      for (const { flap, sd } of flaps) flap.rotation.x = PILOT.legs[sd > 0 ? 0 : 1].phi + PILOT.lean;
    };
  };
})();
