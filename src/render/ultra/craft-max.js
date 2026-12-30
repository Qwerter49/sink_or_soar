/* Max graphics: puts the detailed glider and pilot in the place of Ultra's.
   craft.js dresses every craft for Ultra first. On Max your own craft, and any other within NEAR m of the camera, then gets five new things: the
   pilot's body, the arms, the frame, the wires and the sail (craft-pilot.js, craft-frame.js, craft-sail.js). The old parts stay where they are
   and the game goes on moving, hiding and breaking them; they are only taken off the layer that is drawn. Each frame this file reads from them
   how the pilot lies or stands and what is broken.
   In a crash the game folds its own sail, and that one is shown then; the broken halves of tubes get the thickness and metal of the real ones.
   The wires are drawn last, over the finished picture (drawLines).
   To change: NEAR (m), LOOK (how far the head turns into a turn).
   Uses: render/ultra/core.js, post.js (X.overPicture), craft-gear.js, craft-pilot.js, craft-frame.js, craft-sail.js, surface.js, render/glider-model.js, vario-screen.js, sim/flight-state.js (S),
     util/util.js, THREE.
   Used by: render/ultra/craft.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    G = X.gear,
    { smooth, clamp: limit } = SW.util,
    Vec = THREE.Vector3,
    M4 = THREE.Matrix4,
    NEAR = [40, 46], // m: detailed from here on in, plain again from here on out
    LOOK = { most: 0.5, share: 0.55, ease: 2.5 }; // rad, part of the bank, 1/s
  // The wires of every craft: a scene of their own, drawn over the finished picture (post.js, X.overPicture).
  const lines = new THREE.Scene(),
    dressed = new Set();
  lines.autoUpdate = false;
  function drawLines(to) {
    let any = false;
    for (const C of dressed) any = (C.look.meshes.wires.visible = C.look.on && C.root.visible) || any;
    if (!any) return;
    const r = E.renderer,
      auto = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(to);
    r.render(lines, E.camera);
    r.autoClear = auto;
  }
  const keyNow = () => SW.baseTube.key;

  function dress(C, of) {
    const V = G.values(C.own),
      L = (C.look = {
        V,
        of,
        key: '',
        on: false,
        off: [],
        man: new Float32Array(G.BONES * 16),
        solid: new Float32Array(G.BONES * 16),
        show: { value: new THREE.Vector2(1, 1) },
        flap: { value: new THREE.Vector2() },
        vg: { value: 0 },
        wire: { value: X.frameWork.WIRE.stock },
        meshes: {},
        pose: {
          own: C.own,
          bones: null,
          scale: rig.scale,
          frame: new M4(),
          turn: 0,
          is: C.own ? PILOT : C.root.userData.pilot.pose, // how the pilot lies or stands (render/pilot-pose.js)
          arms: C.arms.map(a => ({ sd: a.sd, node: a.arm })), // (glider-model.js poseArm: node.userData.at)
          legs: LEGS.l.map(l => ({ sd: l.sd, shown: false }))
        }
      });
    G.makePictures();
    L.pose.bones = L.man;
    L.body = of(body);
    L.figure = of(FIGURE);
    L.legs = of(LEGS.g);
    const man = G.material(V, L.man),
      solid = G.material(V, L.solid),
      add = (name, material, shadow, parent = C.root) => {
        const o = new THREE.Mesh(new THREE.BufferGeometry(), material);
        o.matrixAutoUpdate = false;
        o.receiveShadow = true;
        o.castShadow = shadow && (C.own || !!C.root.userData.parked);
        if (material.swDepth) o.customDepthMaterial = material.swDepth;
        o.frustumCulled = !C.own;
        o.visible = false;
        parent.add(o);
        return (L.meshes[name] = o);
      };
    add('body', man, true);
    add('arms', man, true);
    add('frame', solid, true);
    const wires = add('wires', X.frameWork.wireMaterial(V, L.show, L.wire), false, lines);
    wires.matrixWorld = C.root.matrixWorld;
    wires.frustumCulled = false;
    dressed.add(C);
    L.materials = { man, solid };
    // what is not drawn any more: the game's own parts and Ultra's
    for (const o of [...C.parts, ...C.added]) if (o.isMesh || o.isLine) L.off.push([o, o.layers.mask]);
    if (C.own) for (const n of ['body', 'arms', 'frame']) G.castHere(L.meshes[n]);
  }
  /* A crash puts broken halves in the place of a tube (render/crash-fx.js, snap): as thick as the tube was, and made of the same. */
  const HALVES = { alloy: 0xaeb3b8, carbon: 0x26282c, dark: 0x26282c }; // 0xrrggbb
  let kids = 0; // how many parts the game's glider had when it was last looked through
  function dressHalves() {
    if (rig.children.length === kids) return;
    kids = rig.children.length;
    const { TUBES, slots } = X.frameWork,
      T = TUBES[SW.gliderSetup.now.down],
      its = slots(),
      made = of => {
        if (typeof HALVES[of] === 'number')
          HALVES[of] = X.surface(new THREE.MeshLambertMaterial({ color: SW.util.lin(HALVES[of]) }), 'metal');
        return HALVES[of];
      };
    for (const g of rig.children)
      if (g.isGroup && g.children.length === 1 && g.children[0].isMesh && !g.name) {
        const m = g.children[0],
          upright = m.geometry.type === 'CylinderGeometry'; // (else a half of the base tube)
        m.material = made(upright ? its.upright : its.bar);
        m.castShadow = true;
        if (upright) m.scale.set((T.half * 1.5) / m.geometry.parameters.radiusTop, 1, (T.half * 1.5) / m.geometry.parameters.radiusTop);
      }
  }
  // The glider or what is on it changed, or this craft was just dressed: its shapes.
  function shape(C, L, scheme) {
    const key = keyNow(),
      apron = C.own && SW.apron.on, // (the outfit goes by the site: render/lesson-gear.js)
      libero = scheme.harness === 'libero',
      frame = X.frameWork.key(),
      M = L.meshes,
      sphere = (g, r, y) => (g.boundingSphere = new THREE.Sphere(new Vec(0, y, 0), r));
    L.wire.value = X.frameWork.WIRE[SW.gliderSetup.now.wires];
    if (L.frame !== frame || L.apron !== apron || L.libero !== libero) {
      const P = X.pilot.build(apron, libero),
        F = X.frameWork.build(key);
      M.body.geometry = P.body;
      M.arms.geometry = P.arms; // (other hands on another bar)
      M.frame.geometry = F.solid;
      M.wires.geometry = F.wires;
      sphere(P.body, 3, -1.2);
      sphere(P.arms, 3, -1.2);
      sphere(F.solid, 3.2, -0.8);
      sphere(F.wires, 4.5, -0.5);
      L.frame = frame;
      L.apron = apron;
      L.libero = libero;
    }
    if (L.key === key && M.sail) return;
    L.key = key;
    if (M.sail) C.root.remove(M.sail);
    const sail = new THREE.Mesh(X.sail.build(key), X.sail.material(L.V, key, L.flap, L.vg));
    sphere(sail.geometry, 6, 0);
    sail.matrixAutoUpdate = false;
    sail.receiveShadow = true;
    sail.castShadow = C.own || !!C.root.userData.parked;
    C.root.add(sail);
    M.sail = sail;
  }
  function show(C, on) {
    const L = C.look;
    if (L.on === on) return;
    L.on = on;
    for (const [o, mask] of L.off) o.layers.mask = on ? 0 : mask;
    for (const m of Object.values(L.meshes)) m.visible = on;
  }

  const _m = new M4(),
    _a = new Vec();
  function pose(C, dt, picture, scheme) {
    const L = C.look,
      M = L.meshes,
      P = L.pose,
      root = C.root,
      locked = C.own && sailLocked;
    shape(C, L, scheme);
    if (L.scheme !== scheme) G.paint(L.V, (L.scheme = scheme));
    SW.sails.film(M.sail.material, scheme.film);
    M.sail.material.swMade.value.w = scheme.paint ? 1 : 0; // (a design of its own has no seams along the usual colours)
    root.updateMatrix();
    root.matrixWorld.copy(root.matrix); // (every craft hangs straight in the scene)
    // the pilot: where the game has the body, how upright, which way it looks
    L.body.updateMatrix();
    L.figure.updateMatrix();
    P.frame.multiplyMatrices(L.body.matrix, L.figure.matrix);
    P.torn = L.body.parent !== root;
    if (P.torn) P.frame.premultiply(_m.copy(root.matrixWorld).invert());
    P.helmet = C.own && SW.ownBody.on && !P.torn;
    const bank = -Math.asin(limit(root.matrixWorld.elements[1], -1, 1));
    P.turn += (limit(bank * LOOK.share, -LOOK.most, LOOK.most) - P.turn) * Math.min(1, dt * LOOK.ease);
    let held = false;
    for (const A of P.arms) held = held || A.node.visible;
    for (const l of P.legs) l.shown = L.legs.visible;
    X.pilot.pose(P);
    M.body.visible = L.body.visible;
    M.arms.visible = held || (P.torn && L.body.visible);
    // the frame and the sail
    X.frameWork.pose(L.solid, L.of, locked);
    L.show.value.set(L.of(FRAME.wires).visible ? 1 : 0, L.of(FRAME.king).visible ? 1 : 0);
    M.sail.visible = !locked;
    if (C.own) dressHalves();
    if (C.own) C.sail.layers.mask = L.of(SW.airframe.mesh).layers.mask = locked ? 1 : 0;
    const v = C.own ? S.v : 14;
    L.flap.value.set(SW.wing.tremble(L.key, v, C.own && S.stalled), 16 + v * 0.7);
    L.vg.value = C.own ? vgS.v : 0;
    G.aim(L.V, root, Math.abs(sailBase[0]) * rig.scale.x, rig.scale.z, !locked, picture, L.key);
    const cam = E.camera;
    M.wires.material.uniforms.uPix.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / Math.max(1, X.targets() ? X.targets().h : 1080);
  }

  X.craftMax = {
    dress,
    pose,
    show,
    // Is this other pilot close enough? (own: always)
    near(C) {
      if (C.own) return true;
      if (C.root.userData.glider && !C.root.userData.parked) return false; // (these details are made for the glider that you fly: a rival on another one stays as Ultra draws it)
      const d = _a.setFromMatrixPosition(E.camera.matrixWorld).distanceTo(C.root.position);
      return d < NEAR[C.look && C.look.on ? 1 : 0];
    },
    strip(C) {
      const L = C.look;
      if (!L) return;
      show(C, false);
      for (const m of Object.values(L.meshes)) {
        G.drop(m);
        m.parent.remove(m);
        m.material.dispose();
      }
      for (const m of Object.values(L.materials)) {
        m.swDepth.dispose();
        m.swShade.dispose();
      }
      C.look = null;
      dressed.delete(C);
    },
    frame(root) {
      if (!X.overPicture.includes(drawLines)) X.overPicture.push(drawLines);
      G.T.screen.value = SW.varioScreen.get();
      G.frame(root);
    },
    free: G.free
  };
})();
