/* The parts of the workshop by themselves, for the pictures on its cards: a short piece of each tube, the base tubes, a coil of wire, wheels, varios, small
   wings, rolls of cloth.
     SW.workshop.samples.object(row, id, setup, vario)   that choice of a row (config/glider-setup.js PARTS) as a three.js group, about the glider with this setup;
                                                         empty (no children) for "none"
     face(kind)      the picture on the glass of a vario, as it looks in the air
     bounds(group)   { middle, size } of what is drawn of it
   To change: a new choice needs a line in MAKE, by its row.
   Uses: src/workshop/glider.js, room-pictures.js, render/ultra/craft-frame.js, craft-slots.js, render/vario.js, vario-screen.js (SCREEN), base-tube.js, lesson-gear.js (wheels), telltale.js,
     config/glider-setup.js, util/util.js, THREE. Used by: src/workshop/stage.js, glider.js. */
SW.workshop.samples = (() => {
  'use strict';
  const X = SW.ultra || SW.parts3d,
    { std } = SW.workshop.glider,
    V3 = THREE.Vector3,
    TURN = Math.PI * 2;
  const METAL = {
    raw: new THREE.MeshStandardMaterial({ color: SW.util.lin(0xc4c8cc), roughness: 0.3, metalness: 1, side: THREE.DoubleSide }),
    black: new THREE.MeshStandardMaterial({ color: SW.util.lin(0x2b2d31), roughness: 0.36, metalness: 0.85, side: THREE.DoubleSide })
  };
  // Puts a thing into a group of its own, turned the way it looks best
  const turned = (thing, x, y, z) => {
    const inner = new THREE.Group().add(thing);
    inner.rotation.set(x, y, z);
    return new THREE.Group().add(inner);
  };

  /* ---------- Tubes ---------- */
  const LONG = 0.2, // m of tube
    WALL = 0.0032; // m
  // A short piece of a tube, cut square so that its section shows. kind: round, aero
  function tube(kind, finish) {
    const T = X.frameWork.TUBES[kind],
      N = 48,
      g = new THREE.Group();
    const edge = (i, less) => {
      const a = (i / N) * TURN,
        c = Math.cos(a),
        s = Math.sin(a);
      return [c * (T.half - less) * (s > 0 || T.front === T.back ? 1 : 1 - 0.55 * s * s), s * ((s > 0 ? T.front : T.back) - less * 1.4)];
    };
    // a band between two outlines, each [m inside the skin, z]
    const band = (from, to, material) => {
      const pos = [],
        idx = [];
      for (let i = 0; i <= N; i++) for (const [less, z] of [from, to]) pos.push(...edge(i % N, less), z);
      for (let i = 0; i < N; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
      const o = new THREE.BufferGeometry();
      o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      o.setIndex(idx);
      o.computeVertexNormals();
      const n = o.attributes.normal;
      for (const k of [0, 1]) n.setXYZ(N * 2 + k, n.getX(k), n.getY(k), n.getZ(k)); // (no seam where the band closes)
      g.add(new THREE.Mesh(o, material));
    };
    band([0, LONG / 2], [0, -LONG / 2], METAL[finish]);
    band([WALL, -LONG / 2], [WALL, LONG / 2], METAL.black);
    band([WALL, LONG / 2], [0, LONG / 2], METAL.raw);
    g.scale.set(1.5, 1.5, 1);
    return turned(g, 0.3, -0.85, 0);
  }
  function coil(kind) {
    const g = new THREE.Group(),
      r = { thin: 0.0017, stock: 0.0026, heavy: 0.0042 }[kind]; // m (thicker than they are, or the card would show three times the same)
    for (let i = 0; i < 5; i++) {
      const turn = new THREE.Mesh(new THREE.TorusGeometry(0.075 + 0.004 * Math.sin(i * 3), r, 8, 60), METAL.raw);
      turn.position.set(0.003 * Math.sin(i * 5), 0.003 * Math.cos(i * 4), i * r * 1.9);
      turn.rotation.set(0.05 * Math.sin(i * 2), 0.06 * Math.cos(i * 3), 0);
      g.add(turn);
    }
    for (const a of [0.6, 3.6]) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.028, 0.03), std(0x1d1c1a));
      tie.position.set(Math.cos(a) * 0.075, Math.sin(a) * 0.075, r * 4);
      tie.rotation.z = a + Math.PI / 2;
      g.add(tie);
    }
    return turned(g, -0.3, 0.4, 0);
  }

  /* ---------- Parts of the frame as the game builds it ---------- */
  // The control frame with this setup, only its points of these bones (craft-frame.js BONES: 1 and 2 the uprights, 3 the base tube)
  function frameOf(setup, vario, bones) {
    const shape = SW.gliderSetup.as(setup, () =>
        SW.baseTube.as(setup.key, () => SW.vario.as(vario.kind, vario.side, () => X.frameWork.build(setup.key).solid))
      ),
      { aBone } = shape.attributes,
      index = shape.index.array,
      keep = [];
    for (let i = 0; i < index.length; i += 3) if (bones.includes(aBone.getX(index[i]))) keep.push(index[i], index[i + 1], index[i + 2]);
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a);
    g.setIndex(keep);
    const m = SW.workshop.glider.metal();
    m.paint(SW.workshop.glider.schemeOf(setup));
    m.uniforms_.uScreen.value = face(vario.kind);
    return new THREE.Mesh(g, m);
  }
  function instrument(kind) {
    const { w, h, d, bumper } = SW.vario.KINDS[kind],
      g = new THREE.Group(),
      box = (x, y, z, color, round) => {
        const shape = new THREE.Shape(),
          [a, b] = [x / 2 - round, y / 2 - round];
        for (const [i, [cx, cy]] of [
          [a, b],
          [-a, b],
          [-a, -b],
          [a, -b]
        ].entries())
          shape.absarc(cx, cy, round, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2, false);
        const o = new THREE.Mesh(
          new THREE.ExtrudeGeometry(shape, { depth: z, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 3 }),
          std(color, 0.5)
        );
        o.position.z = -z / 2;
        g.add(o);
        return o;
      };
    box(w - 0.004, h - 0.004, d - 0.004, 0x232428, 0.008);
    if (bumper) box(w + 0.003, h + 0.003, d * 0.5, SW.vario.AMBER, 0.012);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.012, h - 0.026), new THREE.MeshBasicMaterial({ map: face(kind) }));
    glass.position.set(0, 0.006, d / 2 + 0.0012);
    g.add(glass);
    for (const i of [-1, 0, 1]) {
      const key = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.007, 0.004), std(0x4a4d52));
      key.position.set(i * 0.024, -h / 2 + 0.0095, d / 2 + 0.001);
      g.add(key);
    }
    return turned(g, -0.12, 0.35, 0);
  }
  /* The glass as it looks in the air: the same numbers as render/vario-screen.js draws, standing still. */
  const faces = {};
  function face(kind) {
    if (kind === 'off') return null;
    if (faces[kind]) return faces[kind];
    const nav = kind === 'thermal',
      { SCREEN } = SW.varioScreen;
    const picture = SW.workshop.pictures.canvas(SCREEN.w, SCREEN.h, (g, w, h) => {
      const text = (words, x, y, size, color, align = 'left') => {
        g.fillStyle = color;
        g.font = `700 ${size}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
        g.textAlign = align;
        g.fillText(words, x, y);
      };
      g.fillStyle = nav ? '#10202b' : '#c5ceb2';
      g.fillRect(0, 0, w, h);
      if (!nav) {
        text('+2.1', w / 2, 250, 230, '#1b2216', 'center');
        text('m/s', w / 2, 330, 64, '#1b2216', 'center');
        text('1283 m', w / 2, 520, 130, '#1b2216', 'center');
        text('42 km/h', w / 2, 680, 96, '#1b2216', 'center');
        return;
      }
      g.fillStyle = '#4a7a4a';
      g.fillRect(50, 50, w - 50, 420);
      for (let i = 0; i < 15; i++) {
        const a = i * 0.62;
        g.fillStyle = i % 5 < 3 ? '#d8402c' : '#3a78c8';
        g.beginPath();
        g.arc(266 + Math.cos(a) * 108, 262 + Math.sin(a) * 108, 10 + ((i * 5) % 10) * 2, 0, TURN);
        g.fill();
      }
      g.strokeStyle = '#f0a52a';
      g.lineWidth = 10;
      g.beginPath();
      g.arc(316, 220, 42, 0, TURN);
      g.stroke();
      g.fillStyle = '#d8402c';
      g.fillRect(8, 140, 34, 120);
      text('+412', 26, 600, 130, '#ffffff');
      text('fpm', 290, 600, 52, '#9fb6c4');
      text('ALT 4,210', 26, 690, 62, '#cfe0ea');
      text('L/D 11.4', 26, 762, 62, '#cfe0ea');
    });
    const texture = new THREE.CanvasTexture(picture);
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = 4;
    return (faces[kind] = texture);
  }

  /* ---------- Cloth ---------- */
  // A roll of cloth in a colour
  function roll(color) {
    const cloth = std(color, 0.7),
      flap = new THREE.PlaneGeometry(0.05, 0.15, 6, 1).translate(0.025, 0, 0),
      at = flap.attributes.position;
    for (let i = 0; i < at.count; i++) at.setZ(i, 0.03 - at.getX(i) ** 2 * 9);
    flap.computeVertexNormals();
    const g = new THREE.Group().add(
      new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.15, 24), cloth),
      new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.17, 12), std(0xa5835a)),
      new THREE.Mesh(flap, cloth)
    );
    return turned(g, 0.25, -0.3, 0.14);
  }
  // The sail alone, seen from above or below, its nose up
  function wing(setup, below) {
    const mesh = SW.workshop.glider.wing(setup.key, setup),
      g = new THREE.Group().add(mesh);
    if (below) g.rotation.y = Math.PI; // (its left wing is then on the left)
    return turned(g, below ? -1.15 : 1.12, 0, 0);
  }

  /* ---------- What hangs on the kingpost and the keel ---------- */
  function telltale(kind, finish) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.4, 18).translate(0, -0.2, 0), METAL[finish]),
      cap = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.02, 0.04, 18), std(0x1c1d1f)),
      flies = SW.workshop.glider.pieces(SW.telltale.shape(kind));
    if (kind === 'flags') flies.scale.setScalar(0.5);
    return turned(new THREE.Group().add(post, cap, flies), 0, 1.25, 0);
  }
  // The keel with its three notches: the hang loop is in the one that was picked
  function hangLoop(id) {
    const at = ['slow', 'stock', 'fast'].indexOf(id),
      g = new THREE.Group().add(new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.46, 24).rotateX(Math.PI / 2), METAL.raw));
    const line = new THREE.CatmullRomCurve3(
      [
        [-0.026, 0, 0],
        [-0.03, -0.12, 0],
        [-0.012, -0.29, 0],
        [0.012, -0.29, 0],
        [0.03, -0.12, 0],
        [0.026, 0, 0]
      ].map(p => new V3(...p))
    );
    const loop = new THREE.Mesh(new THREE.TubeGeometry(line, 30, 0.007, 6).scale(1, 1, 2.6), std(0xa12d20));
    loop.position.z = (1 - at) * 0.07;
    g.add(loop);
    for (let i = 0; i < 3; i++) {
      const notch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0232, 0.0232, 0.016, 18).rotateX(Math.PI / 2),
        std(i === at ? 0xa12d20 : 0xe2dcca)
      );
      notch.position.z = (1 - i) * 0.07;
      g.add(notch);
    }
    return turned(g, 0, -1.2, 0);
  }

  // A harness on its own, from the side: the race pod with its stripe over the back, or the black Libero with the stripe down its side
  function harness(id) {
    const g = new THREE.Group(),
      libero = id === 'libero',
      ball = new THREE.SphereGeometry(1, 32, 20),
      add = (color, scale, z, y = 0) => {
        const m = new THREE.Mesh(ball, std(color, 0.7));
        m.scale.set(...scale);
        m.position.set(0, y, z);
        g.add(m);
      },
      body = id ? 0x17181a : 0x1b2a45,
      mark = id ? 0xc8202c : 0x19a3d6;
    add(body, [0.215, 0.205, 0.4], 0.25);
    add(body, [0.185, 0.185, 0.58], 0.9);
    if (id === 'tenax') {
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 24).rotateX(Math.PI / 2), std(body, 0.7));
      tail.position.z = 1.51;
      g.add(tail);
    }
    if (libero) {
      add(mark, [0.2, 0.034, 0.36], 0.3, 0.09);
      add(mark, [0.172, 0.03, 0.54], 0.88, 0.082);
    } else if (id === 'tenax') {
      add(mark, [0.15, 0.06, 0.34], 0.3, 0.156);
      add(mark, [0.125, 0.052, 0.54], 0.88, 0.141);
    } else {
      add(mark, [0.222, 0.075, 0.31], 0.3, 0.06);
      add(mark, [0.192, 0.068, 0.42], 0.84, 0.055);
    }
    return turned(g, 0, -1.2, 0);
  }

  const BARE = { kind: 'off', side: 'left' };
  const MAKE = {
    glider: (id, setup) => wing(setup), // (id: which one; setup: its own)
    set: (id, setup) => {
      // (the sail with that set's picks alone, from the side that shows its design)
      const picks = SW.gliderSetup.setPicks(id, setup.key),
        bare = SW.gliderSetup.bare(setup);
      return wing({ ...bare, ...picks }, !!picks.under && !picks.top);
    },
    top: (id, setup) => wing({ ...setup, top: id }),
    logo: (id, setup) => wing({ ...setup, logo: id }),
    ...Object.fromEntries(
      ['Main', 'Swoosh', 'Shade', 'Outer', 'Back'].map(p => [`mylar${p}`, (id, setup) => wing({ ...setup, [`mylar${p}`]: id })])
    ),
    ...Object.fromEntries(['load', 'copy', 'drop'].map(row => [row, (id, setup) => (id === 'more' ? new THREE.Group() : wing(SW.gliderSetup.preview(id, setup.key)))])), // prettier-ignore
    under: (id, setup) => wing({ ...setup, under: id }, true),
    down: (id, setup) => tube(id, setup.downFinish),
    king: (id, setup) => tube(id, setup.kingFinish),
    downFinish: (id, setup) => tube(setup.down, id),
    kingFinish: (id, setup) => tube(setup.king, id),
    barFinish: id => tube('round', id),
    wires: id => coil(id),
    bar: (id, setup) => turned(frameOf({ ...setup, bar: id }, BARE, [3]), 0.75, 0, 0),
    wheels(id) {
      const g = new THREE.Group();
      if (id === 'none') return g;
      const { r } = SW.wheels.WHEELS[id];
      for (const sd of [-1, 1]) {
        const w = SW.workshop.glider.pieces(SW.wheels.shape(id), 0.7);
        w.position.set(sd * r * 0.8, sd * 0.02, sd * 0.05);
        w.rotation.y = 1.05;
        g.add(w);
      }
      return g;
    },
    vario: id => (id === 'off' ? new THREE.Group() : instrument(id)),
    varioAt: (id, setup, vario) =>
      turned(frameOf(setup, { kind: vario.kind === 'off' ? 'thermal' : vario.kind, side: id }, [1, 2, 3]), 0.05, 0.35, 0),
    telltale: (id, setup) => telltale(id, setup.kingFinish),
    trim: id => hangLoop(id),
    model: id => harness(id)
  };
  const object = (row, id, setup, vario) => (MAKE[row] ? MAKE[row](id, setup, vario) : roll(id)); // (a row without a line here is a colour)

  // How big a thing is as it is drawn, and its middle (three.js would count points that no face uses)
  function bounds(group) {
    const box = new THREE.Box3(),
      p = new V3();
    group.updateMatrixWorld(true);
    group.traverse(o => {
      if (!o.isMesh) return;
      const { position } = o.geometry.attributes,
        index = o.geometry.index;
      for (let i = 0; i < (index ? index.count : position.count); i += 1)
        box.expandByPoint(p.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld));
    });
    return { middle: box.getCenter(new V3()), size: box.getSize(new V3()) };
  }
  return { object, bounds, face };
})();
