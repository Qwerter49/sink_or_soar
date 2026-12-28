/* What a lesson brings along: the big wheels on the base tube at the training hills, and the apron harness that every pilot wears at the training hills.
     SW.wheels  two fat 12 inch wheels just inside the corners of the control frame. One shape for every graphics level: Ultra and Max draw it in their
                own materials. They hang on the base tube, so they go where it goes; when it snaps, each half keeps its wheel (crash-fx.js).
     SW.apron   instead of the pod: a cloth panel from the chest to the thighs, shoulder straps crossed on the back, a loop round each thigh, jeans,
                sneakers and an open helmet. The site decides (uprightOnly in world/worlds/hills.js), not the glider. The figure and its poses stay the
                same (pilot-pose.js). What this file draws is for Phone, Low and High; Ultra and Max dress their own pilots and read SW.apron.on.
   The other pilots have neither: none fly at the training hills.
   Drawing only: nothing in the flying reads it.
   To change: WHEEL, COLORS and the shapes in kit.
   Uses: util/util.js (lin), render/glider-model.js (rig, FRAME, FIGURE, LEGS, PILOT_HELMET, arms, helmetMat), base-tube.js, THREE.
   Used by: config/gliders.js (fit), app/run-state.js (set), render/glider-model.js (pose, look), own-body.js (mats), crash-fx.js (onHalf),
   render/ultra/craft.js, craft-max.js and craft-pilot.js (SW.apron.on).
*/
'use strict';
SW.wheels = (() => {
  const WHEEL = { r: 0.1524, wide: 0.076, hole: 0.066, in: 0.132, vario: 0.66 }; // m; in: how far inside the corner (nearer, it would cut into the upright). vario: where on the bar (t) the flight instrument is clamped then, inside the wheel
  const rubber = new THREE.MeshLambertMaterial({ color: SW.util.lin(0x1a1b1d) }),
    plastic = new THREE.MeshLambertMaterial({ color: SW.util.lin(0xd8d9d6) }),
    round = pts =>
      new THREE.LatheGeometry(
        pts.map(([r, x]) => new THREE.Vector2(r, x)),
        36
      ).rotateZ(-Math.PI / 2); // (r from the axle, x along it)
  // The tyre's section, a fat rounded square, and a hub with a collar that grips the tube
  const h = WHEEL.wide / 2,
    mid = (WHEEL.r + WHEEL.hole) / 2,
    half = (WHEEL.r - WHEEL.hole) / 2,
    sq = v => Math.sign(v) * Math.pow(Math.abs(v), 0.7),
    ring = [];
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    ring.push([mid + half * sq(Math.cos(a)), h * sq(Math.sin(a))]);
  }
  const tyre = round(ring),
    hub = round([
      [0.014, -h * 1.15],
      [0.027, -h * 1.15],
      [0.029, -h * 0.75],
      [0.055, -h * 0.55],
      [0.069, -h * 0.72],
      [0.069, h * 0.72],
      [0.055, h * 0.55],
      [0.029, h * 0.75],
      [0.027, h * 1.15],
      [0.014, h * 1.15]
    ]);
  const sides = {},
    turning = [],
    parts = [];
  for (const sd of [-1, 1]) {
    const g = (sides[sd] = new THREE.Group()),
      wheel = new THREE.Group(); // (this one is free to turn)
    g.name = 'wheel';
    g.userData.apart = true; // (not one of the parts that craft.js swaps for finer ones)
    g.visible = false;
    for (const [geo, plain] of [
      [tyre, rubber],
      [hub, plastic]
    ]) {
      const m = new THREE.Mesh(geo, plain);
      m.castShadow = true;
      wheel.add(m);
      parts.push({ m, plain });
    }
    g.add(wheel);
    turning.push(wheel);
    FRAME.base.add(g);
  }
  let fine = null;
  return {
    WHEEL,
    sides,
    get on() {
      return sides[1].visible;
    },
    // Another glider is flown, or another site: with wheels or without. The rig is stretched to the glider's size; the wheels undo that, or they would be ovals.
    fit(on) {
      for (const sd of [-1, 1]) {
        const g = sides[sd];
        g.visible = !!on;
        g.scale.set(1 / rig.scale.x, 1 / rig.scale.y, 1 / rig.scale.z);
        g.position.set(sd * (FRAME.BR.x - WHEEL.in / rig.scale.x), FRAME.BR.y, FRAME.BR.z);
      }
    },
    // Rolled this far, m
    turn(m) {
      for (const w of turning) w.rotation.x -= m / WHEEL.r;
    },
    // The base tube snapped: this half of it takes its wheel along
    onHalf(half_, sd) {
      if (sides[sd].visible) half_.add(sides[sd].clone());
    },
    // Each frame: Ultra's materials while it is on
    look() {
      const U_ = SW.ultra && SW.ultra.on ? SW.ultra : null;
      if (fine === U_) return;
      fine = U_;
      for (const { m, plain } of parts) {
        m.material = U_ ? U_.surface(plain, 'fabric') : plain;
        m.receiveShadow = !!U_;
      }
    }
  };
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
      SW.wheels.fit(on || GL.wheels); // (every glider has them there)
      if (on === X.on) return;
      X.on = on;
      for (const o of LEGS.pod) o.visible = !on;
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
