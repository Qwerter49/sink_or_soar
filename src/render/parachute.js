/* The reserve parachute: a round canopy with a pulled-in vent, its lines and the bridle down to the glider. One model, made the first time that it is
   thrown. src/sim/breakup.js says how far it is open and where it goes; this file only draws it.
     show(at, up, open, t)   at: where the bridle is tied on (world), up: which way it pulls (unit), open: 0 a bundle on its lines .. 1 full, t: s, for its breathing
     collapse(k, to, drop)   on the ground, after a show() straight up: 0 standing .. 1 lying flat, off to the side `to` (unit, level), `drop` m under `at`
     hide()                  away with it
     make()                  a parachute of its own, open, for a picture
   To change its size or colors: SIZE and COLORS.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: util/util.js, render/glider-model.js (scene), THREE (three.js r128, loaded from index.html).
   Used by: sim/breakup.js, tests/playtest/assets.cjs. */
SW.parachute = (() => {
  'use strict';
  const { lin, lerp, smooth } = SW.util;
  // m. radius: of the open skirt; high: skirt to crown; vent: the hole on top, pulled down by `dip`; lines: skirt to the knot; bridle: knot to glider
  const SIZE = { radius: 3.3, high: 2.3, vent: 0.28, dip: 0.55, lines: 5.6, bridle: 5.2, scallop: 0.16 },
    GORES = 18, // panels, colored in turn
    PER = 4, // strips across a panel...
    RINGS = 14, // ...and from the vent to the skirt
    COLORS = [0xf1ede2, 0xd9481c, 0xf1ede2, 0x1f6f9c],
    HANGS = 0.55; // m over the hang point that the bridle is tied to, above the folded wing's keel
  const X = new THREE.Vector3(),
    UP = new THREE.Vector3(0, 1, 0);

  // The canopy with its skirt at y = 0. Panels don't share points, so that each keeps its own color up to the seam.
  function canopy() {
    const pos = [],
      col = [],
      idx = [];
    for (let g = 0; g < GORES; g++) {
      const c = lin(COLORS[g % 2 ? 1 + 2 * ((g >> 1) % 2) : 0]),
        first = pos.length / 3;
      for (let j = 0; j <= RINGS; j++)
        for (let i = 0; i <= PER; i++) {
          const k = j / RINGS, // 0 the vent .. 1 the skirt
            a = ((g + i / PER) / GORES) * Math.PI * 2,
            bulge = Math.sin((i / PER) * Math.PI), // between two seams the cloth billows out
            round = Math.sin(lerp(0.08, 1.72, k)),
            r = Math.max(SIZE.vent, SIZE.radius * round * (1 + 0.05 * bulge * k)),
            y = SIZE.high * Math.cos(k * 1.5) - SIZE.dip * smooth(0.35, 0, k) + SIZE.scallop * bulge * smooth(0.8, 1, k);
          pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
          col.push(c.r, c.g, c.b);
          if (j < RINGS && i < PER) {
            const q = first + j * (PER + 1) + i;
            idx.push(q, q + 1, q + PER + 1, q + 1, q + PER + 2, q + PER + 1);
          }
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }
  // The lines, from the knot to the skirt of the canopy wherever it is: LineSegments, two points each
  function tie(cords, cloth) {
    const P = cords.geometry.attributes.position;
    for (let g = 0; g < GORES; g++) {
      const a = (g / GORES) * Math.PI * 2,
        rim = SIZE.radius * Math.sin(1.72);
      X.set(Math.cos(a) * rim, SIZE.high * Math.cos(1.5), Math.sin(a) * rim)
        .multiply(cloth.scale)
        .add(cloth.position);
      P.setXYZ(g * 2 + 1, X.x, X.y, X.z);
    }
    P.needsUpdate = true;
  }
  function make() {
    const root = new THREE.Group(),
      cloth = new THREE.Mesh(canopy(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })),
      cords = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xe8e4da })),
      strap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, SIZE.bridle, 6).translate(0, SIZE.bridle / 2, 0),
        new THREE.MeshLambertMaterial({ color: lin(0xe8e4da) })
      ),
      top = new THREE.Group(); // the canopy and its lines, from the knot up
    root.name = 'parachute';
    cloth.position.y = SIZE.lines;
    cloth.castShadow = true;
    top.position.y = SIZE.bridle;
    top.add(cloth, cords);
    root.add(top, strap);
    root.userData = { top, strap, cloth, cords };
    cords.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(GORES * 6), 3));
    tie(cords, cloth);
    root.traverse(o => (o.frustumCulled = false)); // (it is squeezed and stretched)
    return root;
  }

  let own = null;
  function show(at, up, open, t) {
    if (!own) {
      own = make();
      scene.add(own);
    }
    own.visible = true;
    own.position.copy(at).addScaledVector(up, HANGS);
    own.quaternion.setFromUnitVectors(UP, X.copy(up).normalize());
    const { top, strap, cloth, cords } = own.userData,
      out = Math.max(0.03, smooth(0, 0.25, open)), // first the lines run out...
      full = smooth(0.2, 1, open), // ...then the cloth fills
      breath = 1 + 0.03 * Math.sin(t * 3.1) * full + 0.14 * Math.sin(full * Math.PI) * Math.sin(t * 17),
      wide = lerp(0.07, 1, full) * breath;
    strap.scale.y = out;
    top.position.y = SIZE.bridle * out;
    cloth.position.set(0, SIZE.lines * out, 0);
    cloth.scale.set(wide, lerp(1.6, 1, full) * out * (2 - breath), wide); // (a long streamer until it fills)
    tie(cords, cloth);
  }
  function collapse(k, to, drop) {
    const { top, strap, cloth, cords } = own.userData,
      low = -drop - HANGS, // the ground, from where the bridle is tied on
      knot = lerp(SIZE.bridle, low + 0.1, k);
    top.position.y = knot;
    strap.scale.y = knot / SIZE.bridle;
    cloth.position.set(to.x * 6 * k, lerp(SIZE.lines, low + 0.15 - knot, k * k), to.z * 6 * k);
    cloth.scale.set(lerp(1, 1.12, k), lerp(1, 0.12, k), lerp(1, 0.9, k));
    tie(cords, cloth);
  }
  function hide() {
    if (own) own.visible = false;
  }
  return { make, show, collapse, hide, SIZE };
})();
