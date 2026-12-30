/* Max graphics: the glider's frame, seen from arm's length: uprights with a streamlined section, the base tube with its grips, machined corner
   fittings with bolts, pins and cable ends, the keel, the nose, the crossbar and battens of a single surface wing, the kingpost of the Falcon and the Sport 3, and the flight instrument with a
   screen that works. One geometry for each glider, built when it is first flown on Max (craft-shapes.js), and one draw call; the wires are
   another.

   Everything is in the glider's own frame, in real metres (the game's rig, render/glider-model.js FRAME, times its scale). BONES: the parts
   that a crash can take away; the game hides its own tube and swaps in two broken halves, and here that part is shrunk to nothing.

   The wires are ribbons that turn to the camera. Thinner than a pixel, a ribbon stays one pixel wide and gets fainter instead, so a wire is
   an even line at any distance and never a row of dots. They are drawn over the finished picture (post.js, X.overPicture) and look up by
   themselves what stands in front of them: a line so thin is in no depth picture, and the clouds would be laid over it.

   The instrument is the one that was picked (render/vario.js: its size, place and side); its screen is the picture of render/vario-screen.js. Other
   pilots carry the same one with the same picture.

   What is on the glider (kinds of tubes, raw or black, wires) comes from config/glider-setup.js.
   To change: TUBES (the sections), WIRE; the base tubes are in render/base-tube.js.
   Uses: render/ultra/core.js, craft-shapes.js, craft-slots.js, craft-gear.js, config/glider-setup.js, render/glider-model.js, airframe.js, wing-shape.js, base-tube.js, vario.js,
     vg-rope.js, util/util.js, THREE.
   Used by: render/ultra/craft.js, src/workshop/.
*/
(function () {
  'use strict';
  const X = SW.ultra || SW.parts3d, // (a phone's workshop: craft-slots.js)
    { Kit, stand } = X.shapes,
    { slot } = X.slots,
    AF = SW.airframe,
    { lerp, smooth } = SW.util,
    Vec = THREE.Vector3,
    M4 = THREE.Matrix4,
    TAU = Math.PI * 2;
  const BONES = { still: 0, left: 1, right: 2, base: 3, king: 4, spar: 5 }; // (spar: the crossbar and battens of a single surface wing)
  // The section of the uprights and the kingpost, by the kind that was picked. half: half its thickness; front, back: how far it reaches ahead of and behind its middle line (m)
  const TUBES = {
      round: { half: 0.0145, front: 0.0145, back: 0.0145 },
      aero: { half: 0.0145, front: 0.025, back: 0.0325 }
    },
    POST = 0.8, // the kingpost is slimmer: this much of it
    WIRE = { thin: 0.00105, stock: 0.0013, heavy: 0.00175 }, // m: half its thickness
    BRIDLES = [0.325, 0.472], // s of the battens of the Sport 3 whose ends are tied to the kingpost
    KEEL_Y = -0.032; // m

  // What the uprights of the glider that is being built are made of, and its bar: raw aluminum, black, or carbon
  const uprights = ({ key, down, downFinish }) => ({
      ...TUBES[down],
      slot: downFinish === 'raw' ? 'alloy' : GLIDERS[key].topless && down === 'aero' ? 'carbon' : 'dark'
    }),
    barOf = ({ barFinish }) => (barFinish === 'raw' ? 'alloy' : SW.baseTube.bar.carbon ? 'carbon' : 'dark');

  const up = (x, y, z) => (t, out) => out.set(x, y, z);
  const between = (a, b) => (t, out) => out.lerpVectors(a, b, t);
  const round = r => (u, t, xy) => {
    xy[0] = Math.cos(u * TAU) * r;
    xy[1] = Math.sin(u * TAU) * r;
  };
  // An upright's outline: round in front (the outline's y), drawn out behind. more: m added all round.
  const wingTube =
    (T, more = 0) =>
    (u, t, xy) => {
      const c = Math.cos(u * TAU),
        s = Math.sin(u * TAU);
      xy[0] = c * (T.half + more) * (s > 0 || T.back === T.front ? 1 : 1 - 0.55 * s * s);
      xy[1] = s * ((s > 0 ? T.front : T.back) + more);
    };
  // A bolt through p along d: a hexagon head on washers at one end, a nut with thread showing at the other. L: m between them.
  function bolt(kit, p, d, L, r, o = {}) {
    const at = stand(p, d),
      h = L / 2;
    kit.lathe(
      [
        [r * 2.1, h],
        [r * 2.1, h + r * 0.35],
        [r, h + r * 0.35]
      ],
      at,
      { sides: 18, slot: slot.steel, ...o }
    );
    kit.lathe(
      [
        [r * 1.75, h + r * 0.35],
        [r * 1.75, h + r * 1.4],
        [r * 1.5, h + r * 1.62],
        [0, h + r * 1.62]
      ],
      at,
      { sides: 6, slot: slot.steel, ...o }
    );
    kit.lathe(
      [
        [0, -h - r * 2.6],
        [r * 0.9, -h - r * 2.5],
        [r, -h - r * 2.3],
        [r, -h - r * 1.9]
      ],
      at,
      { sides: 14, slot: slot.steel, ...o }
    );
    kit.lathe(
      [
        [r * 0.9, -h - r * 2.1],
        [r * 1.55, -h - r * 2.05],
        [r * 1.75, -h - r * 1.7],
        [r * 1.75, -h - r * 0.35],
        [r * 2.1, -h - r * 0.35],
        [r * 2.1, -h]
      ],
      at,
      { sides: 6, slot: slot.steel, ...o }
    );
  }
  /* The end of a cable at p, leaving along d (both ends are the same): a steel tang from the bolt, a thimble in the cable's loop, the pressed
     sleeve and a bit of shrink hose. Returns where the plain cable starts. n: about across the tang. */
  function cableEnd(kit, p, d, n, o = {}) {
    const at = stand(p, d, n);
    kit.box(0.013, 0.05, 0.0026, 0.001, at.clone().multiply(new M4().setPosition(0, 0.021, 0)), { arcs: 2, slot: slot.steel, ...o });
    kit.place(at);
    kit.lathe(
      [
        [0.0052, -0.0055],
        [0.0052, 0.0055]
      ],
      new M4().makeRotationX(Math.PI / 2).setPosition(0, 0.042, 0),
      { sides: 9, slot: slot.steel, ...o }
    );
    const loop = (t, out) => {
      const a = (t - 0.5) * 4.6,
        s = Math.sin(a),
        c = -Math.cos(a);
      return out
        .set(s * 0.0068, 0.0445 + c * 0.0068 + 0.011 * smooth(0.55, 1, Math.abs(t - 0.5) * 2), 0)
        .setX(s * 0.0068 * (1 - 0.72 * smooth(0.6, 1, Math.abs(t - 0.5) * 2)));
    };
    kit.tube(loop, up(0, 0, 1), 0.0019, { steps: 14, seg: 5, slot: slot.steel, ...o });
    kit.lathe(
      [
        [0.0022, 0.059],
        [0.0036, 0.0598],
        [0.0036, 0.0645],
        [0.003, 0.0655],
        [0.0036, 0.0665],
        [0.0036, 0.0715],
        [0.003, 0.0725],
        [0.0036, 0.0735],
        [0.0036, 0.079],
        [0.0022, 0.0798]
      ],
      new M4(),
      { sides: 9, slot: slot.brass, ...o }
    );
    kit.lathe(
      [
        [0.0023, 0.0795],
        [0.0023, 0.118],
        [0.0014, 0.119]
      ],
      new M4(),
      { sides: 9, slot: slot.rubber, ...o }
    );
    kit.place(null);
    return p.clone().addScaledVector(d, 0.06);
  }

  // A corner of the control frame. sd: -1 left, 1 right; wires: directions of the cables that end there.
  function corner(kit, sd, C, A, T, B, point, wires) {
    const o = { bone: BONES.base },
      side = { bone: sd < 0 ? BONES.left : BONES.right },
      dir = new Vec().subVectors(A, C).normalize(),
      SLEEVE = B.carbon ? 0.0022 : 0.004, // m: how much thicker the bar's end sleeve is than the bar
      over = SW.baseTube.thick(0.945) + SLEEVE; // m: its top over the middle of the bar
    // the sleeve on the bar
    kit.sweep(
      (t, out) => point(sd * lerp(0.915, 0.992, t), out),
      up(0, 1, 0),
      (u, t, xy) => SW.baseTube.section(lerp(0.915, 0.992, t), u * TAU, xy, SLEEVE - 0.0018 * Math.pow(Math.abs(2 * t - 1), 10)),
      { steps: 10, seg: 32, caps: true, slot: slot.dark, round: 0.13, long: 0.06, ...o }
    );
    // the sleeve in the upright, with a bright ring where they meet
    const along = (a, b) => (t, out) => out.copy(C).addScaledVector(dir, lerp(a, b, t));
    kit.sweep(along(0.012, 0.088), up(0, 0, -1), wingTube(T, 0.0032), {
      steps: 3,
      seg: 30,
      caps: true,
      slot: slot.dark,
      round: 0.15,
      long: 0.08,
      ...side
    });
    kit.sweep(along(0.088, 0.0915), up(0, 0, -1), wingTube(T, 0.0018), {
      steps: 2,
      seg: 30,
      caps: true,
      slot: slot.tint,
      round: 0.15,
      long: 0.004,
      ...side
    });
    // the knuckle: a milled block in the scheme's colour, and the bolt through it
    const bar = point(sd * 0.98, new Vec())
        .sub(C)
        .normalize(),
      mid = C.clone().addScaledVector(dir, 0.004);
    kit.box(0.052, 0.044, 0.036, 0.009, stand(mid, new Vec(0, 1, 0).addScaledVector(bar, 0.25), new Vec(0, 0, 1)), {
      arcs: 3,
      slot: slot.tint,
      ...o
    });
    bolt(kit, C.clone().addScaledVector(dir, 0.004), new Vec(0, 0, -1), 0.038, 0.0042, o);
    bolt(kit, C.clone().addScaledVector(dir, 0.062), new Vec(0, 0, -1), T.front + T.back + 0.004, 0.0026, side);
    // the quick pin that opens the frame, with its ring
    const pin = point(sd * 0.945, new Vec());
    kit.lathe(
      [
        [0.0028, 0],
        [0.0028, over + 0.004],
        [0.0062, over + 0.004],
        [0.0062, over + 0.011],
        [0.0045, over + 0.0125],
        [0, over + 0.0125]
      ],
      new M4().setPosition(pin),
      { sides: 16, slot: slot.steel, ...o }
    );
    kit.tube(
      (t, out) =>
        out.set(
          pin.x + Math.cos(t * TAU) * 0.0095,
          pin.y + over + 0.0135 + Math.sin(t * TAU) * 0.002,
          pin.z + 0.009 + Math.sin(t * TAU) * 0.0095
        ),
      up(0, 1, 0),
      0.0009,
      { steps: 24, seg: 6, slot: slot.steel, ...o }
    );
    return wires.map((d, i) =>
      cableEnd(kit, C.clone().add(new Vec(0, 0.002 + 0.004 * i, i === 0 ? -0.021 : 0.021)), d, new Vec(-sd, 0.3, 0), o)
    );
  }

  // Where a wire from the kingpost meets the front of the wing, in the rig
  const topWireEnd = (key, sd) => (SW.wing.of(key) ? SW.wing.wireEnd(key, sd, 1, new Vec()) : AF.cloth(1, sd * 0.55, 0.16, new Vec()));

  const shapes = {}; // the glider, what is on it, and the instrument -> { solid, wires, count }
  const KEEP = 10; // of them: the oldest goes when another one comes
  let moved = ''; // the one with an instrument that DEV > VARIO moved
  const shapeKey = () => `${SW.gliderSetup.frame()} ${SW.vario.key()}`; // (SW.vario.key: which glider and bar, which instrument, and where)
  // The frame of glider `key` as it is set up now (SW.gliderSetup.now, SW.baseTube)
  function build(key) {
    if (shapes[shapeKey()]) return shapes[shapeKey()];
    const kit = new Kit(),
      Sc = rig.scale,
      real = p => p.clone().multiply(Sc),
      A = real(FRAME.A),
      setup = SW.gliderSetup.now,
      T = uprights(setup),
      B = SW.baseTube.bar,
      base = { bone: BONES.base },
      point = (t, out) => SW.baseTube.point(t, out).multiply(Sc),
      half = Math.abs(sailBase[0]) * Sc.x,
      wires = [],
      king = [];
    // the uprights
    for (const sd of [-1, 1]) {
      const C = real(sd < 0 ? FRAME.BL : FRAME.BR),
        d = new Vec().subVectors(C, A).normalize(),
        o = { bone: sd < 0 ? BONES.left : BONES.right },
        L = A.distanceTo(C);
      kit.sweep((t, out) => out.copy(A).addScaledVector(d, lerp(0.05, L - 0.06, t)), up(0, 0, -1), wingTube(T), {
        steps: 8,
        seg: 36,
        slot: slot[T.slot],
        round: 0.14,
        long: L,
        ...o
      });
      // foam pads round the uprights, where the hands slide (base-tube.js: pads)
      const { pads, hand: held } = SW.baseTube.bar;
      if (pads)
        kit.sweep((t, out) => out.lerpVectors(A, C, lerp(pads[0], pads[1], t)), up(0, 0, -1), round(held[0]), {
          steps: 20,
          seg: 26,
          caps: true,
          slot: slot.grip,
          round: TAU * held[0],
          long: 0.9,
          ...o
        });
      // the top: a sleeve with a flat tongue bolted between the plates on the keel
      kit.sweep((t, out) => out.copy(A).addScaledVector(d, lerp(0.035, 0.115, t)), up(0, 0, -1), wingTube(T, 0.003), {
        steps: 3,
        seg: 30,
        caps: true,
        slot: slot.dark,
        round: 0.15,
        long: 0.08,
        ...o
      });
      bolt(kit, A.clone().addScaledVector(d, 0.09), new Vec(0, 0, -1), T.front + T.back + 0.004, 0.0026, o);
    }
    // the apex: two plates, a saddle under the keel and the bolts
    for (const z of [-0.02, 0.02])
      kit.box(0.074, 0.088, 0.005, 0.002, new M4().setPosition(A.x, A.y - 0.012, A.z + z), { slot: slot.tint });
    kit.box(0.05, 0.02, 0.13, 0.006, new M4().setPosition(0, KEEL_Y - 0.024, A.z), { slot: slot.dark });
    for (const sd of [-1, 1]) bolt(kit, new Vec(sd * 0.021, A.y - 0.036, A.z), new Vec(0, 0, -1), 0.046, 0.0036);
    // the keel, its end cap, and the cloth pocket that holds it to the sail
    const z0 = -2.42 * Sc.z,
      z1 = SW.wing.keelEnd(key) * Sc.z;
    kit.sweep((t, out) => out.set(0, KEEL_Y, lerp(z0, z1, t)), up(0, 1, 0), round(0.021), {
      steps: 4,
      seg: 28,
      slot: slot[setup.downFinish === 'raw' ? 'alloy' : 'dark'],
      round: 0.132,
      long: z1 - z0
    });
    kit.lathe(
      [
        [0.0225, -0.012],
        [0.0225, 0.022],
        [0.02, 0.026],
        [0, 0.026]
      ],
      stand(new Vec(0, KEEL_Y, z1), new Vec(0, 0, 1)),
      { sides: 26, slot: slot.rubber }
    );
    kit.sheet(
      20,
      30,
      (u, v, out) => {
        // round under the keel and up both sides into the sail
        const z = lerp(-2.02, AF.rootEnd(key) - 0.26, v) * Sc.z,
          top = Math.max(KEEL_Y + 0.03, AF.rootY(key, z / Sc.z) - 0.003),
          q = (u - 0.5) * 2,
          b = Math.abs(q);
        if (b < 0.5) {
          const a = (q / 0.5) * (Math.PI / 2);
          out.set(Math.sin(a) * 0.0232, KEEL_Y - Math.cos(a) * 0.0232, z);
        } else {
          const k = (b - 0.5) * 2;
          out.set(Math.sign(q) * (0.0232 + 0.02 * k * k * k), lerp(KEEL_Y, top, k), z);
        }
        out.x += Math.sign(q) * 0.0012 * Math.sin(z * 60 + b * 3) * smooth(0.3, 0.6, b);
      },
      { slot: slot.pocket, turn: true, ao: u => 1 - 0.6 * smooth(0.6, 1, Math.abs(u - 0.5) * 2) }
    );
    // the nose: plates that hold the front tubes, under a moulded cone
    const nose = new Vec(0, KEEL_Y - 0.026, -2.3 * Sc.z);
    kit.box(0.115, 0.005, 0.13, 0.002, new M4().setPosition(nose), { slot: slot.tint });
    for (const [x, z] of [
      [0, -0.045],
      [-0.036, 0.035],
      [0.036, 0.035]
    ])
      bolt(kit, nose.clone().add(new Vec(x, 0.006, z)), new Vec(0, -1, 0), 0.018, 0.0036);
    kit.sheet(
      32,
      22,
      (u, v, out) => {
        // over the front edge from below to above, a little outside the sail, its rim round
        const q = (u - 0.5) * 2,
          c = (v - 0.5) * 2,
          k = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(q), 3)), 0.5);
        // (its back edge is one curve: drawn in a little beside the middle, where the wing is swept back)
        const reach = Math.pow(Math.abs(c) * k, 1.8) * (0.105 - 0.032 * Math.abs(q));
        AF.skin(key, c < 0 ? -1 : 1, (q * 0.17) / half, reach, out);
        out.multiply(Sc);
        out.y += Math.sign(c) * 0.004 * Math.min(1, Math.abs(c) * 6) * (1 - Math.pow(Math.abs(c), 12));
        out.z -= 0.006 * (1 - Math.abs(c) * k);
      },
      { slot: slot.cone, turn: true }
    );

    // the base tube
    const T_ = SW.baseTube,
      rings = T_.rows(-0.99, 0.99, 5);
    kit.sweep(
      (v, out) => point(lerp(-0.99, 0.99, v), out),
      up(0, 1, 0),
      (u, v, xy) => T_.section(lerp(-0.99, 0.99, v), u * TAU, xy),
      {
        vs: rings.map(t => (t + 0.99) / 1.98), // (closer together where it bends)
        steps: rings.length - 1,
        seg: 36,
        slot: slot[barOf(setup)],
        round: B.carbon ? 0.15 : 0.091,
        long: 1.5,
        ...base
      }
    );
    // a round bar is wrapped where the hands hold it, with a ring at each end
    if (B.grip) {
      const [g0, g1] = B.grip,
        wrap = T_.bar.hand[0] - T_.bar.round; // m: how thick
      for (const sd of [-1, 1]) {
        kit.sweep(
          (v, out) => point(sd * lerp(g0, g1, v), out),
          up(0, 1, 0),
          (u, v, xy) => T_.section(g0, u * TAU, xy, wrap - 0.0022 * Math.pow(Math.abs(2 * v - 1), 40)),
          { steps: 22, seg: 24, caps: true, slot: slot.grip, round: TAU * T_.bar.hand[0], long: (g1 - g0) * 0.85, ...base }
        );
        for (const t of [g0, g1])
          kit.sweep(
            (k, out) => point(sd * (t + (k - 0.5) * 0.011), out),
            up(0, 1, 0),
            (u, k, xy) => T_.section(t, u * TAU, xy, wrap + 0.0013 - 0.001 * Math.pow(Math.abs(2 * k - 1), 6)),
            { steps: 4, seg: 24, caps: true, slot: slot.tint, round: 0.12, long: 0.008, ...base }
          );
      }
    }
    // the corners and the cables: to the nose, to the leading edge, to the back of the keel
    const noseEnd = new Vec(0, KEEL_Y - 0.034, -2.3 * Sc.z),
      back = new Vec(0, KEEL_Y - 0.02, 0.9 * Sc.z);
    for (const sd of [-1, 1]) {
      const C = real(sd < 0 ? FRAME.BL : FRAME.BR),
        wing = AF.single(key)
          ? AF.cross(sd * 0.985, new Vec()).multiply(Sc) // (to the crossbar's end)
          : SW.wing.wireEnd(key, sd, -1, new Vec()).multiply(Sc);
      wing.y -= AF.single(key) ? 0.04 : 0.02;
      const ends = [noseEnd.clone().setX(sd * 0.03), wing, back.clone().setX(sd * 0.016)],
        dirs = ends.map(e => new Vec().subVectors(e, C).normalize()),
        starts = corner(kit, sd, C, A, T, B, point, dirs);
      ends.forEach((e, i) => {
        const d = new Vec().subVectors(starts[i], e).normalize();
        wires.push([starts[i], cableEnd(kit, e, d, new Vec(0, 0, 1))]);
      });
    }
    kit.box(0.05, 0.012, 0.03, 0.004, new M4().setPosition(back.x, back.y - 0.002, back.z), { slot: slot.dark });
    if (AF.single(key)) openFrame(kit, Sc, wires);
    // the kingpost and its cables
    if (!GLIDERS[key].topless) {
      const K = { bone: BONES.king },
        foot = new Vec(0, KEEL_Y + 0.01, -0.4 * Sc.z), // (on the keel, through the sail)
        top = new Vec(0, 1.05, -0.4 * Sc.z);
      const P = TUBES[setup.king];
      kit.sweep(between(foot, top), up(0, 0, -1), wingTube({ half: P.half * POST, front: P.front * POST, back: P.back * POST }), {
        steps: 4,
        seg: 28,
        slot: slot[setup.kingFinish === 'raw' ? 'alloy' : 'dark'],
        round: 0.1,
        long: 1,
        ...K
      });
      kit.lathe(
        [
          [0.022, -0.03],
          [0.022, 0.012],
          [0.017, 0.024],
          [0, 0.026]
        ],
        new M4().setPosition(top),
        { sides: 22, slot: slot.plastic, ...K }
      );
      bolt(kit, top.clone().setY(1.035), new Vec(1, 0, 0), 0.044, 0.0032, K);
      for (const e of [new Vec(0, 0.02, -2.42), new Vec(0, 0.0, 0.92), new Vec(-0.55, 0, 0), new Vec(0.55, 0, 0)]) {
        const to = e.x ? topWireEnd(key, Math.sign(e.x)).multiply(Sc) : e.clone().multiply(Sc),
          from = top.clone().add(new Vec(Math.sign(e.x) * 0.024, -0.016, e.x ? 0 : Math.sign(e.z + 0.4) * 0.024)),
          d = new Vec().subVectors(to, from).normalize();
        king.push([cableEnd(kit, from, d, new Vec(0, 1, 0.3), K), cableEnd(kit, to, d.clone().negate(), new Vec(0, 0, 1), K)]);
      }
      // the bridles that hold the back edge up in a dive, to two battens on each side
      if (SW.wing.of(key))
        for (const sd of [-1, 1])
          for (const s of BRIDLES)
            king.push([top.clone().setY(1.02), SW.wing.skin(SW.wing.of(key), 1, sd * s, 0.97, 0, new Vec()).multiply(Sc)]);
    }
    // the VG rope: down the right upright, round a pulley at the corner, to the cleat on the bar (its loose end: render/vg-rope.js)
    if (GLIDERS[key].vg) vgCord(kit, T);
    instrument(kit);
    // Moved about with the buttons of DEV > VARIO it is another one with every tap: only the last of those is kept.
    if (shapes[moved]) {
      shapes[moved].solid.dispose();
      shapes[moved].wires.dispose();
      delete shapes[moved];
    }
    moved = Object.values(SW.vario.moved).some(Boolean) ? shapeKey() : '';
    const [oldest, ...others] = Object.keys(shapes);
    if (others.length >= KEEP - 1) {
      shapes[oldest].solid.dispose();
      shapes[oldest].wires.dispose();
      delete shapes[oldest];
    }
    shapes[shapeKey()] = {
      solid: kit.geometry(),
      wires: ribbons([...wires.map(w => [...w, 0]), ...king.map(w => [...w, 1])]),
      count: kit.triangles
    };
    return shapes[shapeKey()];
  }

  /* ---------- What a single surface wing shows from below ----------
     The crossbar with its hinge over the keel and a bracket on each front tube, the cable that holds it back, and the battens (the cloth itself and
     the sleeve round the front tube: craft-sail.js). All of it folds away with the sail in a bad crash (BONES.spar). */
  function openFrame(kit, Sc, wires) {
    const o = { bone: BONES.spar },
      at = (t, out) => AF.cross(t, out).multiply(Sc),
      middle = at(0, new Vec());
    for (const sd of [-1, 1]) {
      const end = at(sd, new Vec()),
        long = end.distanceTo(middle),
        way = new Vec().subVectors(end, middle).normalize(),
        tube = AF.front(sd * AF.CROSS.s, new Vec()).multiply(Sc);
      kit.sweep((t, out) => at(sd * lerp(0.012, 0.99, t), out), up(0, 1, 0), round(AF.TUBE), {
        steps: 6,
        seg: 30,
        caps: true,
        slot: slot.alloy,
        round: TAU * AF.TUBE,
        long,
        ...o
      });
      // sleeves at both ends, where the bolts go through
      for (const [a, b] of [
        [0.008, 0.05],
        [0.955, 1]
      ])
        kit.sweep((t, out) => at(sd * lerp(a, b, t), out), up(0, 1, 0), round(AF.TUBE + 0.0025), {
          steps: 2,
          seg: 26,
          caps: true,
          slot: slot.dark,
          round: 0.18,
          long: 0.1,
          ...o
        });
      bolt(kit, middle.clone().addScaledVector(way, 0.045), new Vec(0, -1, 0), 0.064, 0.0036, o);
      bolt(kit, end.clone().addScaledVector(way, -0.035), new Vec(0, -1, 0), 0.064, 0.0036, o);
      // the bracket up to the front tube, through a slot in the sleeve
      kit.sweep(between(end.clone().addScaledVector(way, -0.02), tube), up(0, 0, 1), round(0.012), {
        steps: 2,
        seg: 16,
        slot: slot.tint,
        round: 0.075,
        long: 0.07,
        ...o
      });
      // held back to the keel
      wires.push([middle.clone().add(new Vec(sd * 0.03, -0.02, 0.02)), new Vec(sd * 0.022, KEEL_Y + 0.012, 0.32 * Sc.z)]);
      for (let i = 1; i < AF.BAYS; i++) {
        const u = (sd * i) / AF.BAYS,
          c0 = AF.sleeveEnd(Math.abs(u)) * 0.9;
        kit.sweep(
          (t, out) => {
            AF.cloth(1, u, lerp(c0, 0.988, t), out).multiply(Sc);
            out.y -= 0.0125;
            return out;
          },
          up(0, 1, 0),
          round(0.0048),
          { steps: 26, seg: 10, caps: true, slot: slot.alloy, round: 0.03, long: 2, ...o }
        );
      }
    }
    kit.box(0.1, 0.007, 0.06, 0.002, new M4().setPosition(middle.x, middle.y + AF.TUBE + 0.006, middle.z), { slot: slot.tint, ...o });
    kit.box(0.1, 0.007, 0.06, 0.002, new M4().setPosition(middle.x, middle.y - AF.TUBE - 0.006, middle.z), { slot: slot.tint, ...o });
  }

  /* ---------- The VG rope's fixed part ---------- */
  function vgCord(kit, T) {
    const L = SW.vgRope.line(),
      { r } = SW.vgRope.ROPE,
      A = FRAME.A.clone().multiply(rig.scale),
      C = FRAME.BR.clone().multiply(rig.scale),
      d = new Vec().subVectors(C, A).normalize(),
      len = A.distanceTo(C),
      o = { bone: BONES.right },
      b = { bone: BONES.base },
      at = (m, out) =>
        out
          .copy(A)
          .addScaledVector(d, m)
          .add(new Vec(0, 0, -T.front - r)), // (the front of the upright: the pilot hardly sees it)
      last = at(len - 0.11, new Vec());
    kit.tube((t, out) => at(lerp(0.12, len - 0.11, t), out), up(0, 0, 1), r * 0.85, { steps: 10, seg: 8, slot: slot.cord, ...o });
    const path = new THREE.CatmullRomCurve3([
      last,
      L.pulley.clone().add(new Vec(0.008, 0.014, 0)),
      L.pulley.clone().add(new Vec(-0.012, 0.012, 0)),
      L.cleat
    ]);
    kit.tube((t, out) => path.getPoint(t, out), up(0, 0, 1), r, { steps: 26, seg: 8, slot: slot.cord, ...b });
    // the pulley: a wheel between two cheeks, on a bolt through the bar's end sleeve
    for (const z of [-0.0075, 0.0075])
      kit.box(0.022, 0.032, 0.0022, 0.001, new M4().setPosition(L.pulley.x, L.pulley.y - 0.004, L.pulley.z + z), {
        slot: slot.steel,
        ...b
      });
    kit.lathe(
      [
        [0, -0.0055],
        [0.0125, -0.0055],
        [0.0095, 0],
        [0.0125, 0.0055],
        [0, 0.0055]
      ],
      stand(L.pulley, new Vec(0, 0, 1)),
      { sides: 24, slot: slot.white, ...b }
    );
    bolt(kit, L.pulley, new Vec(0, 0, -1), 0.018, 0.0026, b);
    // the cleat: a base on the bar and two toothed jaws that close on the rope
    const turn = stand(L.cleat, new Vec(0, 1, 0), new Vec().crossVectors(L.inward, new Vec(0, 1, 0))), // (its x along the bar)
      put = (x, y, z) => turn.clone().multiply(new M4().setPosition(x, y, z));
    kit.box(0.056, 0.011, 0.034, 0.003, put(0, -0.0135, 0), { arcs: 3, slot: slot.dark, ...b });
    for (const z of [-1, 1]) {
      kit.box(0.036, 0.015, 0.0085, 0.0025, put(0, 0, z * 0.0095), { arcs: 3, slot: slot.plastic, ...b });
      for (let i = 0; i < 5; i++)
        kit.box(0.0022, 0.013, 0.0018, 0.0004, put(-0.013 + i * 0.0065, 0, z * 0.005), { slot: slot.steel, ...b });
      bolt(kit, new Vec(-0.0005, 0.004, z * 0.011).applyMatrix4(turn), new Vec(0, 1, 0), 0.012, 0.0019, b);
    }
  }

  /* ---------- The instrument ----------
     The one that was picked, on its side of the bar (render/vario.js): here with its glass, keys, joint and clamp worked out. */
  function instrument(kit) {
    if (!SW.vario.KINDS[SW.vario.kind]) return; // (switched off)
    const V = SW.vario,
      o = { bone: BONES.base },
      P = V.place(),
      { w, h, d, bumper } = V.KINDS[V.kind],
      put = (a, b, c) => new M4().setPosition(a, b, c);
    kit.place(P.m);
    kit.sheet(40, 40, (u, v, out) => V.podAt(u, Math.sin((v * Math.PI) / 2), out), {
      slot: slot.carbon,
      turn: P.sd < 0,
      at: (u, v) => [u * 0.3, v * 0.5], // (m: the size of the weave)
      ...o
    });
    kit.box(w, h, d, 0.0085, put(0, 0, 0), { arcs: 4, slot: slot.plastic, ...o });
    if (bumper) {
      // a thick rubber edge all round, fuller at the four corners
      kit.box(w + 0.006, h + 0.006, d * 0.5, 0.004, put(0, 0, -0.0015), { arcs: 3, slot: slot.bumper, ...o });
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          kit.box(0.024, 0.024, d * 0.86, 0.006, put(a * (w / 2 - 0.0088), b * (h / 2 - 0.0088), -0.0008), {
            arcs: 4,
            slot: slot.bumper,
            ...o
          });
      // two keys on the side, for a gloved thumb
      for (const b of [0.028, 0.004])
        kit.box(0.006, 0.016, 0.007, 0.002, put(-P.sd * (w / 2 + 0.003), b, -0.0015), { slot: slot.rubber, ...o });
    } else kit.box(w + 0.003, h - 0.03, 0.006, 0.0028, put(0, 0, -0.001), { slot: slot.rubber, ...o }); // a rubber band round it
    // the glass: the whole front. Its corners are round, so near them each row is a little shorter, and shows that much less of the picture.
    const R = 0.005,
      W = P.w / 2,
      H = P.h / 2,
      share = v => {
        const k = Math.max(0, Math.abs(v - 0.5) * P.h - (H - R));
        return (W - (R - Math.sqrt(Math.max(0, R * R - k * k)))) / W; // how much of the width is there
      },
      ends = [0, 0.08, 0.2, 0.4, 0.65, 1].map(k => (k * R) / P.h), // rows close together round a corner
      rows = [...ends, ...[...Array(17).keys()].map(i => lerp(R / P.h, 1 - R / P.h, (i + 1) / 18)), ...ends.map(e => 1 - e).reverse()];
    kit.sheet(20, rows.length - 1, (u, v, out) => out.set((u - 0.5) * 2 * W * share(v), (v - 0.5) * P.h + 0.006, d / 2 + 0.0008), {
      slot: slot.screen,
      vs: rows,
      at: (u, v) => [0.5 + (u - 0.5) * share(v), v],
      ...o
    });
    for (const i of [-1, 0, 1])
      kit.box(0.018, 0.0078, 0.006, 0.0025, put(i * 0.024, -h / 2 + 0.0095, d / 2 - 0.0008), { slot: slot.rubber, ...o });
    if (!bumper)
      kit.lathe(
        [
          [0.0045, 0],
          [0.0045, 0.014],
          [0.0035, 0.016],
          [0, 0.016]
        ],
        put(-w / 2 + 0.014, h / 2 - 0.001, -0.002),
        { sides: 14, slot: slot.rubber, ...o }
      ); // the aerial
    kit.place(null);
    // the clamp of its pod, round the bar or round the down tube
    if (P.t === null) {
      const T = uprights(SW.gliderSetup.now);
      kit.sweep((v, out) => out.copy(P.bar).addScaledVector(P.along, (v - 0.5) * 0.07), up(0, 0, -1), wingTube(T, 0.005), {
        steps: 4,
        seg: 32,
        caps: true,
        slot: slot.plastic,
        ...o
      });
      return;
    }
    const T = SW.baseTube,
      at = v => P.t + (v - 0.5) * 0.07;
    kit.sweep(
      (v, out) => T.point(at(v), out).multiply(rig.scale),
      up(0, 1, 0),
      (u, v, xy) => T.section(at(v), u * TAU, xy, 0.005 - 0.002 * Math.pow(Math.abs(2 * v - 1), 8)),
      { steps: 8, seg: 36, caps: true, slot: slot.plastic, ...o }
    );
  }

  /* ---------- The wires ---------- */
  function ribbons(list) {
    const pos = [],
      end = [],
      at = [],
      idx = [];
    for (const [a, b, king] of list)
      for (let k = 0; k < 4; k++) {
        const t = k >> 1,
          p = t ? b : a,
          q = t ? a : b,
          s = k & 1 ? 1 : -1;
        pos.push(p.x, p.y, p.z);
        end.push(q.x, q.y, q.z);
        at.push(t ? -s : s, t, king);
        if (!k) idx.push(pos.length / 3 - 1, pos.length / 3, pos.length / 3 + 1, pos.length / 3 + 1, pos.length / 3, pos.length / 3 + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aEnd', new THREE.Float32BufferAttribute(end, 3));
    g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(idx);
    return g;
  }
  // V: the craft's values (craft-gear.js); show: { value: Vector2 }: are the lower wires, the kingpost's wires there; thick: { value }: half a wire's thickness (WIRE).
  function wireMaterial(V, show, thick) {
    const uniforms = Object.assign({}, X.SHARED, V, X.small.uniforms, { uShow: show, uWire: thick, uPix: { value: 0.001 } }); // uPix: a pixel 1 m away (m)
    const m = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      extensions: { derivatives: true },
      vertexShader: `attribute vec3 aEnd; attribute vec3 aAt; uniform vec2 uShow; uniform float uPix; uniform float uWire; varying vec3 vCraft; varying vec3 vAlong; varying vec3 vToEye; varying vec3 vWire;
void main() { vCraft = position; vec4 p = modelViewMatrix * vec4(position, 1.0), q = modelViewMatrix * vec4(aEnd, 1.0);
  vec3 d = normalize(q.xyz - p.xyz) * (aAt.y > 0.5 ? -1.0 : 1.0), n = normalize(cross(d, p.xyz)); float need = max(-p.z, 0.05) * uPix * 0.62, r = max(uWire, need);
  float on = aAt.z > 0.5 ? uShow.y : uShow.x; vAlong = d; vToEye = -p.xyz; vWire = vec3((aAt.y > 0.5 ? -aAt.x : aAt.x) * (r + need) / uWire, r / uWire, length(q.xyz - p.xyz) * aAt.y);
  p.xyz += n * (aAt.y > 0.5 ? -aAt.x : aAt.x) * (r + need) * on; gl_Position = projectionMatrix * p; if (on < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`,
      fragmentShader: `varying vec3 vAlong; varying vec3 vToEye; varying vec3 vWire; uniform mat3 uCamM; uniform sampler2D tDepth; uniform float uFar; uniform vec2 uPx;
#include <common>
${X.GLSL}
${X.gear.LIGHT_GLSL}
void main() {
  float z = pow(uFar + 1.0, texture2D(tDepth, gl_FragCoord.xy * uPx).r) - 1.0; if (z < vToEye.z - 0.006 - 0.004 * vToEye.z) discard; // something in front
  float s = vWire.x, r = vWire.y, w = max(length(vec2(dFdx(s), dFdy(s))), 1e-4), cover = clamp((r - abs(s)) / w + 0.5, 0.0, 1.0) / r;
  vec3 v = normalize(vToEye), d = normalize(vAlong), n = normalize(cross(d, v)); float thin = smoothstep(0.35, 0.9, w), x = clamp(s / r, -1.0, 1.0) * (1.0 - thin); vec3 up = normalize(cross(n, d)); // thin: under 3 pixels across, one even light
  vec3 N = normalize(n * x + up * sqrt(max(0.0, 1.0 - x * x)));
  float near = smoothstep(0.45, 0.2, w); // close enough to see the strands
  float lay = fract(vWire.z / 0.0052 + asin(x) * 0.42); N = normalize(N + d * near * 0.9 * (lay - 0.5)); float gap = mix(1.0, 0.45 + 0.55 * smoothstep(0.0, 0.22, min(lay, 1.0 - lay)), near);
  vec3 S = normalize(uSunG * uViewG); // the sun in the camera's frame
  vec3 over = swSail(vCraft, uSunG, 0.01); float sun = (1.0 - over.x) * swShadow(vCraft);
  vec3 H = normalize(S + v); float along = dot(H, d);
  vec3 c = mix(swMirror(vCraft, reflect(-v, N), 0.35), 0.5 * (swMirror(vCraft, reflect(-v, normalize(up + n)), 0.5) + swMirror(vCraft, reflect(-v, normalize(up - n)), 0.5)), thin) * vec3(0.42, 0.42, 0.43) * mix(gap, 0.8, thin);
  c += uSunC * sun * (0.10 * mix(max(dot(N, S), 0.0), 0.6, thin) * gap + 0.9 * pow(max(0.0, 1.0 - along * along), 90.0) * mix(max(dot(N, H), 0.0), 0.5, thin) * gap);
  gl_FragColor = vec4(c, cover);
}`
    });
    m.swUltra = true;
    return m;
  }

  /* ---------- Every frame ---------- */
  const one = new M4();
  // of: finds the craft's own copy of one of the game's parts
  // folded: a crash has folded the sail, and the game's own is shown with its frame
  function pose(B, of, folded) {
    const show = (k, on) => (on ? B.set(one.elements, k * 16) : B.fill(0, k * 16, k * 16 + 16));
    show(BONES.still, true);
    show(BONES.left, of(FRAME.dl).visible);
    show(BONES.right, of(FRAME.dr).visible);
    show(BONES.base, of(FRAME.base).visible);
    show(BONES.king, of(FRAME.king).visible);
    show(BONES.spar, !folded);
  }
  X.frameWork = {
    build,
    pose,
    wireMaterial,
    TUBES,
    WIRE,
    slots: () => ({ upright: uprights(SW.gliderSetup.now).slot, bar: barOf(SW.gliderSetup.now) }), // what the tubes are made of (SLOTS)
    key: shapeKey // (another part, or another instrument: other shapes)
  };
})();
