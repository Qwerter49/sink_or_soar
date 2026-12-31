/* The van you live in, as it stands parked: a converted Sprinter, 7 m long, its front toward +x, the sliding door open on its +z side and warm light
   behind it, a glider bag on the roof.
     SW.vanBody()   a Group that stands on y = 0. Two meshes: the van, and what shines by itself (the inside seen through the door)
   To change: SPEC lists the parts as [shape, color, x, y, z, turns]. Where it is parked is `setup.van` in the site's file (world/worlds/lookout-launch.js, hensons-launch.js),
   its inside is ui/van-home.js.
   Uses: util/util.js, THREE (three.js r128, loaded from index.html). Used by: world/worlds/site-parts.js. */
(function () {
  'use strict';
  const PAINT = 0xb9c3c4,
    GLASS = 0x243038,
    BLACK = 0x26282a,
    GOLD = 0xd9a441,
    RUST = 0xa8452c;
  const box = (w, h, d, c, x, y, z, turn) => [new THREE.BoxGeometry(w, h, d), c, x, y, z, turn],
    wheel = (r, wide, c, x, z) => [new THREE.CylinderGeometry(r, r, wide, 20), c, x, 0.42, z, [Math.PI / 2, 0, 0]];
  const outline = pts => {
    const s = new THREE.Shape();
    pts.forEach(([x, y, cx, cy], i) => (i === 0 ? s.moveTo(x, y) : cx === undefined ? s.lineTo(x, y) : s.quadraticCurveTo(cx, cy, x, y)));
    return s;
  };
  // The body from the side: [x, y, and the control point of a round corner]
  const SIDE = [
    [-3.4, 0.35],
    [-3.4, 2.62],
    [-3.1, 2.82, -3.38, 2.82],
    [1.7, 2.82],
    [2.2, 2.5, 2, 2.8],
    [2.85, 1.55],
    [3.45, 1.3],
    [3.6, 0.9, 3.6, 1.2],
    [3.6, 0.35],
    [-3.4, 0.35]
  ];
  const CAB = [
    [1.35, 1.55],
    [1.35, 2.35],
    [1.95, 2.35],
    [2.45, 1.55]
  ];
  const both = (list, make) => list.flatMap(v => [make(v, -1), make(v, 1)]);
  const SPEC = () => [
    [
      new THREE.ExtrudeGeometry(outline(SIDE), { depth: 1.7, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.16, bevelSegments: 4 }),
      PAINT,
      0,
      0,
      -0.85
    ],
    box(7.05, 0.3, 2.06, 0x33383a, 0.08, 0.42, 0),
    box(6, 0.22, 2.045, GOLD, -0.55, 1.18, 0),
    box(6, 0.08, 2.05, RUST, -0.55, 1, 0),
    ...both([-2.2, 2.4], (x, s) => wheel(0.42, 0.26, 0x1c1d1e, x, 0.95 * s)),
    ...both([-2.2, 2.4], (x, s) => wheel(0.2, 0.28, 0xb9bfc2, x, 0.95 * s)),
    [new THREE.ExtrudeGeometry(outline(CAB), { depth: 2.06, bevelEnabled: false }), GLASS, 0, 0, -1.03],
    box(1.3, 0.5, 0.02, GLASS, -0.3, 2, -1.03), // the kitchen's window, on the road's side
    box(0.05, 0.5, 1.5, GLASS, -3.53, 2.05, 0), // ...and those of the back doors
    // the doorway, its step, and the door slid to the back
    ...[-0.66, 0.62].map(x => box(0.06, 1.98, 0.05, BLACK, x, 1.53, 1.05)),
    box(1.34, 0.06, 0.05, BLACK, -0.02, 2.52, 1.05),
    box(1.3, 0.06, 0.3, 0x8f9396, -0.02, 0.5, 1.14),
    box(1.3, 1.95, 0.07, 0xc3cccd, -1.36, 1.55, 1.12),
    box(1.3, 0.22, 0.075, GOLD, -1.36, 1.18, 1.122),
    box(1.3, 0.08, 0.08, RUST, -1.36, 1, 1.123),
    box(0.95, 0.5, 0.075, GLASS, -1.36, 2, 1.122),
    // the front: windscreen, lights, grille with the star's ring
    box(1.18, 0.02, 1.75, GLASS, 2.62, 2.13, 0, [0, 0, -0.97]),
    ...both([0.75], (z, s) => box(0.06, 0.2, 0.32, 0xfff4d0, 3.68, 0.98, z * s)),
    ...both([0.86], (z, s) => box(0.05, 0.5, 0.14, 0xb82a24, -3.53, 1.3, z * s)),
    box(0.05, 0.28, 0.8, BLACK, 3.7, 0.9, 0),
    // the roof rack: a solar panel, and a glider in its bag
    ...[-2.6, -0.4, 1.4].flatMap(x => [
      box(0.06, 0.05, 1.9, 0x2a2a2a, x, 3.08, 0),
      box(0.05, 0.2, 0.05, 0x2a2a2a, x, 2.98, -0.8),
      box(0.05, 0.2, 0.05, 0x2a2a2a, x, 2.98, 0.8)
    ]),
    box(1.6, 0.05, 1, 0x1d2b45, -1.6, 2.99, -0.35),
    [new THREE.CylinderGeometry(0.14, 0.1, 5.6, 10), 0x3f5f8c, -0.5, 3.24, 0.55, [0, 0, Math.PI / 2]]
  ];
  // What you see through the open door: wood, the kitchen, its window, and the string of lights
  const GLOW = () => [
    box(1.24, 1.92, 0.02, 0x8a6238, -0.02, 1.53, 1.045),
    box(1.24, 0.78, 0.02, 0x56664f, -0.02, 1, 1.06),
    box(1.24, 0.05, 0.03, 0xc98d4f, -0.02, 1.42, 1.065),
    box(0.8, 0.32, 0.02, 0x9fc3d6, 0.05, 1.82, 1.06),
    ...[0, 1, 2, 3, 4, 5].map(i => [new THREE.SphereGeometry(0.026, 8, 6), 0xfff0c0, -0.52 + i * 0.2, 2.36 - 0.03 * (i % 2), 1.08])
  ];
  function merge(parts, material) {
    const all = { position: [], normal: [], color: [] },
      m = new THREE.Matrix4(),
      e = new THREE.Euler();
    for (const [shape, hex, x, y, z, turn = [0, 0, 0]] of parts) {
      const g = shape.index ? shape.toNonIndexed() : shape,
        c = SW.util.lin(hex);
      g.applyMatrix4(m.makeRotationFromEuler(e.set(...turn)).setPosition(x, y, z));
      for (const v of g.attributes.position.array) all.position.push(v);
      for (const v of g.attributes.normal.array) all.normal.push(v);
      for (let i = 0; i < g.attributes.position.count; i++) all.color.push(c.r, c.g, c.b);
    }
    const g = new THREE.BufferGeometry();
    for (const [name, list] of Object.entries(all)) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
    return new THREE.Mesh(g, material);
  }
  SW.vanBody = () => {
    const van = new THREE.Group(),
      body = merge(SPEC(), new THREE.MeshLambertMaterial({ vertexColors: true })),
      glow = merge(GLOW(), new THREE.MeshBasicMaterial({ vertexColors: true }));
    body.castShadow = body.receiveShadow = true;
    van.name = 'van';
    van.add(body, glow);
    return van;
  };
})();
