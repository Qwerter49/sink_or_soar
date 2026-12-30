/* What a lesson brings along: the big wheels on the base tube, and the apron harness that every pilot wears at the training hills.
     SW.wheels  two wheels just inside the corners of the control frame: fat 12 inch ones at the training hills, and those or slim 8 inch ones on any
                glider that you put them on (config/glider-setup.js). One shape for every graphics level: Ultra and Max draw it in their
                own materials. They hang on the base tube, so they go where it goes; when it snaps, each half keeps its wheel (crash-fx.js).
     SW.apron   instead of the pod: a cloth panel from the chest to the thighs, shoulder straps crossed on the back, a loop round each thigh, jeans,
                sneakers and an open helmet. The site decides (uprightOnly in world/worlds/hills.js), not the glider. The figure and its poses stay the
                same (pilot-pose.js). What this file draws is for Phone, Low and High; Ultra and Max dress their own pilots and read SW.apron.on.
   The other pilots have neither: none fly at the training hills.
   Drawing only: nothing in the flying reads it.
   To change: WHEELS, COLORS and the shapes in kit.
   Uses: util/util.js (lin), config/glider-setup.js, render/telltale.js, render/glider-model.js (rig, FRAME, FIGURE, LEGS, PILOT_HELMET, arms, helmetMat), base-tube.js, THREE.
   Used by: config/gliders.js (refit), render/parked-gliders.js (onCopy), src/workshop/ (shape), app/run-state.js (set), render/glider-model.js (pose, look), own-body.js (mats), crash-fx.js (onHalf),
   render/ultra/craft.js, craft-max.js and craft-pilot.js (SW.apron.on).
*/
'use strict';
SW.wheels = (() => {
  /* m. r: the radius; wide: of the tyre; hole: the radius of the hub; in: how far inside the corner (nearer, it would cut into the upright).
     vario: where on the bar (t) the flight instrument is clamped then, inside the wheel */
  const WHEELS = {
      big: { r: 0.1524, wide: 0.076, hole: 0.066, in: 0.132, vario: 0.66, tyre: 0x1a1b1d, hub: 0xd8d9d6 },
      slim: { r: 0.1016, wide: 0.038, hole: 0.07, in: 0.104, vario: 0.74, tyre: 0xb8402a, hub: 0x23242a }
    },
    plain = {}, // color -> its material
    paint = color => plain[color] || (plain[color] = new THREE.MeshLambertMaterial({ color: SW.util.lin(color) })),
    round = pts =>
      new THREE.LatheGeometry(
        pts.map(([r, x]) => new THREE.Vector2(r, x)),
        36
      ).rotateZ(-Math.PI / 2); // (r from the axle, x along it)
  // The shapes of a kind: the tyre's section, a rounded square, and a hub with a collar that grips the tube
  const shapes = {};
  function shape(kind) {
    if (shapes[kind]) return shapes[kind];
    const W = WHEELS[kind],
      h = W.wide / 2,
      mid = (W.r + W.hole) / 2,
      half = (W.r - W.hole) / 2,
      sq = v => Math.sign(v) * Math.pow(Math.abs(v), 0.7),
      ring = [];
    for (let i = 0; i <= 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      ring.push([mid + half * sq(Math.cos(a)), h * sq(Math.sin(a))]);
    }
    const hub = [
      [0.014, h * 1.15],
      [0.027, h * 1.15],
      [0.029, h * 0.75],
      [0.055, h * 0.55],
      [W.hole + 0.003, h * 0.72]
    ];
    return (shapes[kind] = [
      { geo: round(ring), color: W.tyre },
      { geo: round([...hub.map(([r, x]) => [r, -x]), ...hub.reverse()]), color: W.hub }
    ]);
  }
  const nodes = []; // every wheel there is, yours and those on your other gliders: { g, turns (free to turn), kind }
  let fine; // Ultra, if the materials are its own
  function wheelOn(bar, sd) {
    const g = new THREE.Group(),
      node = { g, turns: new THREE.Group(), kind: 'none', sd };
    g.name = 'wheel';
    g.userData.apart = true; // (not one of the parts that craft.js swaps for finer ones)
    g.add(node.turns);
    bar.add(g);
    nodes.push(node);
    return node;
  }
  // Puts wheels of this kind on, or takes them off. The rig is stretched to the glider's size; the wheels undo that, or they would be ovals.
  function put(node, kind) {
    const { g, turns, sd } = node;
    g.visible = kind !== 'none';
    if (!g.visible) return;
    g.scale.set(1 / rig.scale.x, 1 / rig.scale.y, 1 / rig.scale.z);
    g.position.set(sd * (FRAME.BR.x - WHEELS[kind].in / rig.scale.x), FRAME.BR.y, FRAME.BR.z);
    if (node.kind === kind) return;
    node.kind = kind;
    turns.clear();
    for (const { geo, color } of shape(kind)) {
      const m = new THREE.Mesh(geo, paint(color));
      m.userData.color = color;
      m.castShadow = true;
      turns.add(m);
    }
    fine = undefined; // (the new ones need the right material)
  }
  const mine = [-1, 1].map(sd => wheelOn(FRAME.base, sd));
  for (const node of mine) node.g.visible = false;
  const X = {
    WHEELS,
    shape,
    mine, // your two, left and right
    kind: 'none', // on the glider you fly
    get on() {
      return X.kind !== 'none';
    },
    // Another glider is flown, or another site, or you changed them: big ones for a lesson, else those that you put on
    refit() {
      X.kind = SW.apron.on ? 'big' : SW.gliderSetup.now.wheels;
      for (const node of mine) put(node, X.kind);
    },
    // The same on a copy of the glider, by its base tube (the rig has to have its size: SW.rivals.onRig)
    onCopy(bar, kind) {
      const its = nodes.filter(n => n.g.parent === bar);
      for (const node of its.length || kind === 'none' ? its : [-1, 1].map(sd => wheelOn(bar, sd))) put(node, kind);
    },
    // Rolled this far, m
    turn(m) {
      if (X.on) for (const { turns } of mine) turns.rotation.x -= m / WHEELS[X.kind].r;
    },
    // The base tube snapped: this half of it takes its wheel along
    onHalf(half, sd) {
      const { g } = mine[sd < 0 ? 0 : 1];
      if (g.visible) half.add(g.clone());
    },
    // Each frame: Ultra's materials while it is on
    look() {
      const ultra = SW.ultra && SW.ultra.on ? SW.ultra : null;
      if (fine === ultra) return;
      fine = ultra;
      for (const { turns } of nodes)
        for (const m of turns.children) {
          const flat = paint(m.userData.color);
          m.material = ultra ? ultra.surface(flat, 'fabric') : flat;
          m.receiveShadow = !!ultra;
        }
    }
  };
  return X;
})();
SW.apron = (() => {
  const { lin } = SW.util,
    COLORS = { cloth: 0xb79f78, straps: 0x1a1b1e, shirt: 0x5d6b62, jeans: 0x3f5673, shoes: 0xb9b6ae, skin: 0xc99474 },
    mat = (color, more) => new THREE.MeshLambertMaterial({ color: lin(color), ...more }),
    cloth = mat(COLORS.cloth, { side: THREE.DoubleSide }),
    straps = mat(COLORS.straps),
    shirt = mat(COLORS.shirt),
    skin = mat(COLORS.skin),
    pod = { legs: LEGS.mat.color.clone(), shoes: LEGS.shoe.color.clone() };
  // In the figure's frame: the head toward -z, the feet toward +z, the back toward +y.
  const kit = new THREE.Group(),
    head = new THREE.Group(),
    flaps = [],
    _from = new THREE.Vector3(0, 0.01, 0.02);
  for (const g of [kit, head]) {
    g.userData.apart = true;
    g.visible = false;
    FIGURE.add(g);
  }
  const ball = new THREE.SphereGeometry(1, 18, 12);
  function put(to, geo, m, scale, at) {
    const o = new THREE.Mesh(geo, m);
    o.scale.set(...scale);
    o.position.set(...at);
    o.castShadow = true;
    to.add(o);
    return o;
  }
  // A strap that runs through these points
  const strap = (...pts) =>
    put(
      kit,
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 14, 0.016, 5),
      straps,
      [1, 1, 1],
      [0, 0, 0]
    );
  // A piece of cloth bent round the front of the body: arc rad wide, l long from z = 0
  const front = (arc, l) => new THREE.CylinderGeometry(1, 1, l, 12, 4, true, -arc / 2, arc).rotateX(Math.PI / 2).translate(0, 0, l / 2);
  put(kit, ball, shirt, [0.185, 0.118, 0.3], [0, 0, 0.24]);
  put(kit, ball, LEGS.mat, [0.165, 0.118, 0.135], [0, 0, 0.49]);
  put(kit, front(2.7, 0.53), cloth, [0.197, 0.132, 1], [0, 0, 0.06]);
  const neck = put(kit, new THREE.CylinderGeometry(0.05, 0.058, 1, 10), skin, [1, 1, 1], [0, 0, 0]),
    knees = LEGS.l.map(() => put(kit, ball, LEGS.mat, [0.066, 0.066, 0.066], [0, 0, 0]));
  for (const sd of [-1, 1]) {
    // from the panel's upper corner over the shoulder and across the back to the other hip
    strap(
      [sd * 0.12, -0.115, 0.09],
      [sd * 0.13, -0.05, -0.02],
      [sd * 0.125, 0.06, -0.01],
      [sd * 0.06, 0.122, 0.16],
      [-sd * 0.05, 0.125, 0.32],
      [-sd * 0.15, 0.06, 0.46]
    );
    // the panel's lower part lies on the thigh and goes with it, with the loop that holds it there
    const flap = new THREE.Group();
    flap.position.set(sd * 0.085, 0, LEGS.hipZ);
    put(flap, front(2.6, 0.24), cloth, [0.098, 0.104, 1], [0, 0, -0.03]);
    put(flap, new THREE.TorusGeometry(0.086, 0.013, 5, 16), straps, [1, 1.04, 1], [0, 0, 0.14]);
    kit.add(flap);
    flaps.push({ flap, sd });
  }
  put(head, ball, skin, [0.082, 0.112, 0.095], [0, -0.015, -0.01]);
  put(head, new THREE.SphereGeometry(0.135, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.54), helmetMat, [0.96, 1, 1.08], [0, 0.012, 0.008]);
  for (const sd of [-1, 1]) put(head, ball, straps, [0.012, 0.07, 0.016], [sd * 0.08, -0.05, 0.004]); // (the chin strap)

  const X = {
    on: false,
    COLORS,
    mats: [cloth, straps, shirt, skin],
    // At the start of a flight: is this a site for the apron?
    set(on) {
      const same = on === X.on;
      X.on = on;
      SW.wheels.refit(); // (every glider has them there)
      if (same) return;
      for (const o of LEGS.pod) o.visible = !on;
      dressHarness();
      if (on) {
        LEGS.mat.color.copy(lin(COLORS.jeans));
        LEGS.shoe.color.copy(lin(COLORS.shoes));
      } else {
        LEGS.mat.color.copy(pod.legs);
        LEGS.shoe.color.copy(pod.shoes);
      }
    },
    // Each frame: the helmet of the harness that is worn; none from the pilot's own eyes (v false)
    look(v) {
      PILOT_HELMET.visible = v && !X.on;
      head.visible = v && X.on && plain();
    },
    // Each frame, after the figure is posed
    pose(P) {
      SW.wheels.look();
      SW.telltale.look(performance.now() / 1000);
      kit.visible = X.on && plain();
      if (!kit.visible) return;
      head.position.copy(PILOT_HELMET.position);
      for (const l of LEGS.l) l.sh.updateMatrix();
      head.rotation.x = 0.93 * (P.neck - Math.PI / 2); // (the pilot looks ahead, whatever the torso does)
      // the neck, from between the shoulders to the head, and round knees where the thigh meets the shin
      limbTo(neck, _from, head.position);
      LEGS.l.forEach((l, i) => knees[i].position.set(0, 0.5, 0).applyMatrix4(l.sh.matrix));
      for (const { flap, sd } of flaps) flap.rotation.x = P.legs[legOf(sd)].phi + P.lean; // (along the thigh: legJoints)
    }
  };
  const plain = () => !(SW.ultra && SW.ultra.on); // (Ultra and Max have finer ones: craft.js, craft-pilot.js)
  return X;
})();
