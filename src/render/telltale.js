/* What flies from the top of the kingpost: nothing, a piece of red yarn that shows where the air comes from, or a string of prayer flags down to the keel.
   Picked in the workshop (config/glider-setup.js). One shape for every graphics level; Ultra and Max draw it in their own materials. Looks only.
     make(top)     its node, for the kingpost at top (the rig's frame, render/glider-model.js)
     fit(node, kind)   'none', 'yarn' or 'flags', on yours and on copies of it
     shape(kind)   the shape and the color of each piece by itself: [{ geo, color }] (the workshop's pictures)
     look(t)       every frame: it moves a little in the wind, at t s
   To change: YARN and FLAGS (m, from the top of the kingpost; z back).
   Uses: util/util.js (lin), THREE. Used by: render/glider-model.js, lesson-gear.js (look), src/workshop/. */
SW.telltale = (() => {
  'use strict';
  const YARN = {
      line: [
        [0, 0, 0],
        [0.01, 0.02, 0.1],
        [-0.01, -0.03, 0.22],
        [0.02, -0.11, 0.33],
        [0.01, -0.2, 0.4]
      ],
      thick: 0.008,
      color: 0xd2402c
    },
    FLAGS = { to: [0, -0.92, 1.12], many: 9, size: [0.115, 0.12], colors: [0x2f5d8a, 0xe2dcca, 0xa12d20, 0x4f7a3a, 0xd3a12c] };
  const vec = p => new THREE.Vector3(...p),
    mats = {};
  const material = color =>
    mats[color] || (mats[color] = new THREE.MeshLambertMaterial({ color: SW.util.lin(color), side: THREE.DoubleSide }));
  // All flags of one color as one shape
  function flags(i) {
    const { to, many, size, colors } = FLAGS,
      pos = [],
      idx = [],
      p = new THREE.Vector3(),
      end = vec(to);
    for (let k = i; k < many; k += colors.length) {
      const flag = new THREE.PlaneGeometry(...size, 3, 1),
        at = flag.attributes.position,
        turn = Math.PI / 2 + Math.sin(k * 2.1) * 0.35,
        n = pos.length / 3;
      for (let j = 0; j < at.count; j++) {
        p.fromBufferAttribute(at, j);
        p.z = 0.012 * Math.sin(p.x * 50 + k); // (a wave in the cloth)
        p.applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).addScaledVector(end, (k + 0.7) / (many + 0.6));
        pos.push(p.x, p.y - 0.085, p.z);
      }
      idx.push(...[...flag.index.array].map(j => j + n));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const shapes = {};
  function shape(kind) {
    if (shapes[kind]) return shapes[kind];
    const list = [];
    if (kind === 'yarn')
      list.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(YARN.line.map(vec)), 18, YARN.thick, 5), color: YARN.color });
    if (kind === 'flags') FLAGS.colors.forEach((color, i) => list.push({ geo: flags(i), color }));
    return (shapes[kind] = list);
  }
  function make(top) {
    const node = new THREE.Group();
    node.name = 'telltale';
    node.position.copy(top);
    node.userData.apart = true; // (Ultra leaves it alone: craft.js; look, below, gives it Ultra's material)
    return node;
  }
  const nodes = new Set(); // those with something on them
  function fit(node, kind) {
    if (node.userData.kind === kind) return;
    node.userData.kind = kind;
    node.clear();
    for (const { geo, color } of shape(kind)) {
      const o = new THREE.Mesh(geo, material(color));
      o.userData.color = color;
      node.add(o);
    }
    if (node.children.length) nodes.add(node);
    else nodes.delete(node);
    fine = undefined; // (the new ones need the right material)
  }
  let fine;
  function look(t) {
    const ultra = SW.ultra && SW.ultra.on ? SW.ultra : null;
    for (const node of nodes) {
      node.rotation.set(0.05 * Math.sin(t * 7), 0.1 * Math.sin(t * 5.3), 0);
      if (fine !== ultra)
        for (const o of node.children)
          o.material = ultra ? ultra.surface(material(o.userData.color), 'fabric') : material(o.userData.color);
    }
    fine = ultra;
  }
  return { make, fit, shape, look };
})();
