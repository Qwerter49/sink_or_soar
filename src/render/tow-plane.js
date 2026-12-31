/* The tow plane: a Bailey-Moyes Dragonfly, the tug that pulls hang gliders into the air (aerotow).
   A model only: where it flies and what it does is not here.

     SW.towPlane.wave(plane, out, swing)   the tug pilot's left arm: out 0 to 1 = from the throttle to straight out to the side; swing -1 to 1 = the
                          forearm down or straight up, turning at the elbow. The signal to release: out 1, swing up and down.
     SW.towPlane.make()   returns a new THREE.Group of the whole plane, with its pilot. Forward is -z, up is +y, and the group's origin is on the ground
                          between the main wheels with the boom level (as it flies). On the ground the tail is down: turn it nose up by GROUND_PITCH
                          around the origin (rotation.x = SW.towPlane.GROUND_PITCH).
       userData.prop      the propeller: turn it around its z (rotation.z)
       userData.rudder, elevator   the tail's moving surfaces, hinged at their front edge (rotation.y, rotation.x)
       userData.ailerons  [left, right], hinged at their front edge (rotation.x)
       userData.towPoint  a Vector3 in the plane's own frame: where the two legs of the tow bridle meet and the rope begins

   The real one (Wikipedia, Bailey-Moyes Dragonfly): span 10.36 m, length 5.94 m, wing area 16 m2, bolted aluminium tube, Dacron wing and tail, a boom
   tube from the rudder pedals to the tail, two seats in a row in the open, V-struts with jury struts, a Rotax pusher behind the wing, two main wheels
   on sprung steel legs and a tailwheel. The rudder post is longer than the rudder: its top holds the upper leg of the tow bridle.
   To change: the sizes are the constants at the top (m); the colors are in COLORS.
   Uses: THREE (three.js r128, loaded from index.html), the global SW.
   Used by: sim/aerotow.js, tests/playtest/tow.cjs. */
(function () {
  'use strict';
  const V3 = THREE.Vector3;
  const SPAN = 10.36, // m, tip to tip
    CHORD = 1.55, // m, front to back of the wing
    WING_Y = 2.3, // m over the ground: the wing's underside at the root
    WING_Z = -0.95, // the wing's leading edge
    DIHEDRAL = 0.035, // rad: each half of the wing rises toward its tip
    BOOM_Y = 0.85, // m: the middle of the boom tube
    NOSE_Z = -2.3,
    TAIL_Z = 3.45, // the two ends of the boom
    BOOM_R = 0.065,
    GEAR_Z = -0.75, // the main wheels
    TRACK = 1.75, // m between them
    WHEEL_R = 0.2,
    TAILWHEEL_R = 0.09,
    PROP_R = 0.86,
    UPPER_ARM = 0.3, // m, shoulder to elbow
    POST_Z = 3.1, // the rudder post
    POST_TOP = 2.3,
    GROUND_PITCH = Math.atan2(BOOM_Y - 0.17 - TAILWHEEL_R, TAIL_Z - 0.1 - GEAR_Z); // rad nose up, standing on all three wheels
  const COLORS = {
    sail: '#f6f5ef', // Dacron
    trim: '#c8281e', // the leading edge, the tips, the tail's edges, the nose pod
    tube: 0xb9bec4, // bare aluminium
    steel: 0x3a3d42, // legs, engine, exhaust
    tire: 0x1b1b1d,
    suit: 0x2c4a7a,
    helmet: 0xf2c230,
    skin: 0xd9a780
  };

  const lambert = (color, more) => new THREE.MeshLambertMaterial({ color, ...more });
  let MAT = null; // made at the first make(): the materials are shared by every plane
  function materials() {
    return {
      tube: lambert(COLORS.tube),
      steel: lambert(COLORS.steel),
      tire: lambert(COLORS.tire),
      trim: lambert(COLORS.trim),
      white: lambert(COLORS.sail, { side: THREE.DoubleSide }),
      wing: lambert(0xffffff, { map: wingCloth() }),
      tail: lambert(0xffffff, { map: tailCloth(), side: THREE.DoubleSide }),
      suit: lambert(COLORS.suit),
      helmet: lambert(COLORS.helmet),
      skin: lambert(COLORS.skin),
      seat: lambert(0x22252a),
      glass: lambert(0xbfd8e6, { transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }),
      tank: lambert(0xe9e4c8, { transparent: true, opacity: 0.85 }),
      wire: lambert(0x55595f),
      disc: new THREE.MeshBasicMaterial({ color: 0x777777, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    };
  }

  /* ---------- The cloth, painted ---------- */
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  /* The wing's cloth. Across the picture: the span, tip to tip. Down it: once around the wing, from the trailing edge over the top to the leading edge
     (the middle of the picture) and back underneath. So the red band in the middle wraps the leading edge. */
  function wingCloth() {
    const cv = canvas(1024, 256),
      c = cv.getContext('2d');
    c.fillStyle = COLORS.sail;
    c.fillRect(0, 0, 1024, 256);
    c.fillStyle = COLORS.trim;
    c.fillRect(0, 100, 1024, 56); // the leading edge
    c.fillRect(0, 0, 40, 256);
    c.fillRect(984, 0, 40, 256); // the tips
    c.strokeStyle = 'rgba(60,70,80,0.28)';
    c.lineWidth = 1.5;
    for (let i = 1; i < 28; i++) {
      // the ribs under the cloth
      const x = (i * 1024) / 28;
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, 256);
      c.stroke();
    }
    c.strokeStyle = 'rgba(40,50,60,0.55)';
    c.lineWidth = 2;
    for (const y of [28, 228]) {
      // the ailerons' hinge line, above and below, on the outer part of each half
      for (const [a, b] of [
        [40, 400],
        [624, 984]
      ]) {
        c.beginPath();
        c.moveTo(a, y);
        c.lineTo(b, y);
        c.stroke();
      }
    }
    return new THREE.CanvasTexture(cv);
  }
  // The tail's cloth: white with a red edge all around, and the ribs
  function tailCloth() {
    const cv = canvas(128, 128),
      c = cv.getContext('2d');
    c.fillStyle = COLORS.trim;
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = COLORS.sail;
    c.fillRect(10, 10, 108, 108);
    c.strokeStyle = 'rgba(60,70,80,0.3)';
    for (let i = 1; i < 4; i++) {
      c.beginPath();
      c.moveTo(0, i * 32);
      c.lineTo(128, i * 32);
      c.stroke();
    }
    return new THREE.CanvasTexture(cv);
  }

  /* ---------- Pieces ---------- */
  const _up = new V3(0, 1, 0);
  // A round tube from a to b ([x, y, z] each), r m thick
  function tube(g, a, b, r, mat, sides = 8) {
    const A = new V3(...a),
      B = new V3(...b),
      m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), sides), mat);
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(_up, B.clone().sub(A).normalize());
    g.add(m);
    return m;
  }
  function box(g, size, at, mat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
    m.position.set(...at);
    g.add(m);
    return m;
  }
  function ball(g, r, at, mat, scale = [1, 1, 1]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat);
    m.position.set(...at);
    m.scale.set(...scale);
    g.add(m);
    return m;
  }
  // A wheel on the x axis
  function wheel(g, r, wide, at, MATS) {
    const w = new THREE.Group(),
      tire = new THREE.Mesh(new THREE.TorusGeometry(r - wide / 2, wide / 2, 8, 18), MATS.tire),
      hub = new THREE.Mesh(new THREE.CylinderGeometry(r - wide, r - wide, wide * 0.7, 14), MATS.tube);
    hub.rotation.x = Math.PI / 2;
    w.add(tire, hub);
    w.rotation.y = Math.PI / 2;
    w.position.set(...at);
    g.add(w);
    return w;
  }
  /* A flat piece of cloth in a plane: points are [a, b] pairs, flat(a, b) gives the place of one. The picture is laid over its bounding box. */
  function sheet(points, flat, mat) {
    const shape = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b))),
      geo = new THREE.ShapeGeometry(shape),
      p = geo.attributes.position,
      uv = geo.attributes.uv,
      as = points.map(q => q[0]),
      bs = points.map(q => q[1]),
      a0 = Math.min(...as),
      b0 = Math.min(...bs),
      da = Math.max(...as) - a0,
      db = Math.max(...bs) - b0;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i),
        b = p.getY(i);
      uv.setXY(i, (a - a0) / da, (b - b0) / db);
      p.setXYZ(i, ...flat(a, b));
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
  }

  /* ---------- The wing ---------- */
  // The wing's section, as [how far back (0 to 1 of the chord), the top's height, the underside's height (both of the chord)]
  const SECTION = [
    [0, 0.02, 0.02],
    [0.03, 0.055, -0.006],
    [0.1, 0.09, -0.012],
    [0.22, 0.112, -0.008],
    [0.4, 0.112, -0.002],
    [0.6, 0.085, 0.004],
    [0.8, 0.045, 0.003],
    [1, 0.002, -0.002]
  ];
  // The height of the top (which = 1) or the underside (2) at c of the chord
  function sectionAt(c, which) {
    let i = 1;
    while (i < SECTION.length - 1 && SECTION[i][0] < c) i++;
    const a = SECTION[i - 1],
      b = SECTION[i],
      k = (c - a[0]) / (b[0] - a[0]);
    return a[which] + (b[which] - a[which]) * k;
  }
  /* A piece of the wing's skin, x0 to x1 m from the middle and `from` to `to` of the chord (the ailerons are pieces of their own). Each station along the
     span is a ring: from the trailing edge over the top to the front and back underneath. The last 6% of each half shrinks for the rounded tip. The cloth's
     picture (wingCloth) goes around the ring: 0 at the trailing edge on top, 0.5 at the leading edge, 1 at the trailing edge underneath. */
  function wingSkin(x0, x1, from, to, stations) {
    const pos = [],
      uv = [],
      idx = [],
      half = SPAN / 2,
      AROUND = 9,
      ring = [];
    for (let i = 0; i <= AROUND; i++) ring.push([to + ((from - to) * i) / AROUND, 1]); // over the top, toward the front
    for (let i = 0; i <= AROUND; i++) ring.push([from + ((to - from) * i) / AROUND, 2]); // and back underneath
    const n = ring.length;
    for (let s = 0; s <= stations; s++) {
      const x = x0 + ((x1 - x0) * s) / stations,
        out = Math.abs(x) / half,
        round = out > 0.94 ? Math.sqrt(Math.max(0, 1 - ((out - 0.94) / 0.06) ** 2)) : 1,
        chord = CHORD * (0.45 + 0.55 * round);
      for (const [c, which] of ring) {
        pos.push(
          x,
          WING_Y + Math.abs(x) * DIHEDRAL + 0.02 + sectionAt(c, which) * CHORD * round,
          WING_Z + (CHORD - chord) * 0.35 + c * chord
        );
        uv.push((x + half) / SPAN, which === 1 ? 0.5 - 0.5 * c : 0.5 + 0.5 * c);
      }
    }
    for (let s = 0; s < stations; s++)
      for (let i = 0; i < n - 1; i++) {
        const a = s * n + i,
          b = a + n;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }
  function wing(g, MATS) {
    const AIL = 0.78, // the ailerons are the last part of the chord...
      IN = 1.15,
      OUT = SPAN / 2 - 0.2; // ...from here to here (m from the middle)
    const skin = lambert(0xffffff, { map: MATS.wing.map, side: THREE.DoubleSide });
    g.add(new THREE.Mesh(wingSkin(-IN, IN, 0, 1, 6), skin)); // the middle, whole
    const ailerons = [];
    for (const side of [-1, 1]) {
      const a = side * IN,
        b = side * OUT,
        tip = side * (SPAN / 2);
      g.add(new THREE.Mesh(wingSkin(Math.min(a, b), Math.max(a, b), 0, AIL, 12), skin));
      g.add(new THREE.Mesh(wingSkin(Math.min(b, tip), Math.max(b, tip), 0, 1, 6), skin));
      // the aileron: hinged on its front edge, so its geometry is moved to put that edge on the hinge group's origin
      const geo = wingSkin(Math.min(a, b) + 0.02, Math.max(a, b) - 0.02, AIL, 1, 12),
        mid = (a + b) / 2,
        hinge = new THREE.Group();
      hinge.position.set(mid, WING_Y + Math.abs(mid) * DIHEDRAL + 0.05, WING_Z + AIL * CHORD);
      geo.translate(-hinge.position.x, -hinge.position.y, -hinge.position.z);
      hinge.add(new THREE.Mesh(geo, skin));
      g.add(hinge);
      ailerons.push(hinge);
    }
    return ailerons;
  }

  /* ---------- The frame ---------- */
  function frame(g, M) {
    const wy = x => WING_Y + Math.abs(x) * DIHEDRAL + 0.03, // the wing's underside there
      FRONT = WING_Z + 0.16,
      REAR = WING_Z + 1.02; // the two spars
    tube(g, [0, BOOM_Y, NOSE_Z], [0, BOOM_Y, TAIL_Z], BOOM_R, M.tube, 12); // the boom
    for (const s of [-1, 1]) {
      // the pylon that carries the wing: a tube from the boom to each spar on each side, and a diagonal
      tube(g, [0, BOOM_Y, -1.95], [s * 0.3, wy(0.3), FRONT], 0.022, M.tube);
      tube(g, [0, BOOM_Y, -0.2], [s * 0.3, wy(0.3), REAR], 0.022, M.tube);
      tube(g, [0, BOOM_Y, -0.2], [s * 0.3, wy(0.3), FRONT], 0.016, M.tube);
      // the V-strut from the boom to both spars, and its jury struts half way out
      const foot = [s * 0.1, BOOM_Y - 0.05, GEAR_Z + 0.1],
        outX = s * 2.95;
      for (const z of [FRONT, REAR]) {
        tube(g, foot, [outX, wy(outX), z], 0.02, M.tube);
        const jx = s * 1.55,
          jy = foot[1] + ((wy(outX) - foot[1]) * (Math.abs(jx) - 0.1)) / 2.85,
          jz = foot[2] + ((z - foot[2]) * (Math.abs(jx) - 0.1)) / 2.85;
        tube(g, [jx, jy, jz], [jx + s * 0.25, wy(jx), z], 0.009, M.tube, 6);
      }
      // the main wheel on its sprung steel leg
      const axle = [s * (TRACK / 2), WHEEL_R, GEAR_Z];
      tube(g, [0, BOOM_Y - 0.03, GEAR_Z], [axle[0] - s * 0.07, axle[1] + 0.02, axle[2]], 0.024, M.steel);
      tube(g, [axle[0] - s * 0.08, axle[1], axle[2]], [axle[0] + s * 0.05, axle[1], axle[2]], 0.02, M.steel);
      wheel(g, WHEEL_R, 0.11, axle, M);
      // the cables from the top of the rudder post forward to the wing: they take the pull of the rope
      tube(g, [0, POST_TOP, POST_Z], [s * 2.95, wy(2.95) + 0.1, REAR], 0.005, M.wire, 5);
      // the tail's bracing wires
      tube(g, [0, POST_TOP - 0.45, POST_Z], [s * 1.25, BOOM_Y + 0.11, POST_Z - 0.1], 0.004, M.wire, 5);
      tube(g, [0, BOOM_Y - 0.4, POST_Z], [s * 1.25, BOOM_Y + 0.09, POST_Z - 0.1], 0.004, M.wire, 5);
    }
    tube(g, [-0.3, wy(0.3), FRONT], [0.3, wy(0.3), FRONT], 0.022, M.tube);
    tube(g, [-0.3, wy(0.3), REAR], [0.3, wy(0.3), REAR], 0.022, M.tube);
    // the tailwheel on its spring
    tube(g, [0, BOOM_Y - BOOM_R, TAIL_Z - 0.3], [0, TAILWHEEL_R + 0.03, TAIL_Z - 0.08], 0.014, M.steel);
    wheel(g, TAILWHEEL_R, 0.05, [0, TAILWHEEL_R, TAIL_Z - 0.1], M);
  }

  /* ---------- The tail ---------- */
  function tail(g, M) {
    const y = BOOM_Y + 0.1,
      HINGE = POST_Z - 0.1;
    // the stabilizer, fixed, and the elevator behind it, in one piece from side to side with a notch for the rudder
    g.add(
      sheet(
        [
          [-1.45, HINGE],
          [-1.3, HINGE - 0.42],
          [-0.2, HINGE - 0.6],
          [0.2, HINGE - 0.6],
          [1.3, HINGE - 0.42],
          [1.45, HINGE]
        ],
        (a, b) => [a, y, b],
        M.tail
      )
    );
    const elevator = new THREE.Group();
    elevator.position.set(0, y, HINGE);
    for (const s of [-1, 1])
      elevator.add(
        sheet(
          [
            [s * 0.1, 0.02],
            [s * 1.45, 0.02],
            [s * 1.4, 0.36],
            [s * 0.75, 0.48],
            [s * 0.1, 0.2]
          ],
          (a, b) => [a, 0, b],
          M.tail
        )
      );
    g.add(elevator);
    tube(g, [-1.45, y, HINGE], [1.45, y, HINGE], 0.014, M.tube, 6);
    // the fin, fixed, in front of the rudder post
    g.add(
      sheet(
        [
          [POST_Z - 0.75, BOOM_Y + 0.05],
          [POST_Z - 0.12, POST_TOP - 0.35],
          [POST_Z, POST_TOP - 0.3],
          [POST_Z, BOOM_Y + 0.05]
        ],
        (a, b) => [0, b, a],
        M.tail
      )
    );
    // the rudder post, longer than the rudder at both ends: the bridle's legs go to its top and to the boom's end
    tube(g, [0, BOOM_Y - 0.5, POST_Z], [0, POST_TOP, POST_Z], 0.018, M.tube);
    const rudder = new THREE.Group();
    rudder.position.set(0, 0, POST_Z);
    rudder.add(
      sheet(
        [
          [0.02, BOOM_Y - 0.45],
          [0.02, POST_TOP - 0.2],
          [0.3, POST_TOP - 0.12],
          [0.52, POST_TOP - 0.45],
          [0.54, BOOM_Y + 0.1],
          [0.36, BOOM_Y - 0.42]
        ],
        (a, b) => [0, b, a],
        M.tail
      )
    );
    g.add(rudder);
    return { rudder, elevator };
  }

  /* ---------- The engine and the propeller ---------- */
  function engine(g, M) {
    const y = WING_Y - 0.42,
      PROP_Z = WING_Z + CHORD + 0.22;
    box(g, [0.36, 0.34, 0.5], [0, y, 0.22], M.steel); // the Rotax
    box(g, [0.2, 0.16, 0.2], [0, y + 0.02, 0.56], M.tube); // its gearbox
    box(g, [0.34, 0.3, 0.05], [0, y - 0.05, -0.18], M.seat); // the radiator, in the air under the wing
    const muffler = tube(g, [-0.3, y - 0.12, -0.02], [-0.3, y - 0.12, 0.5], 0.075, M.steel, 10);
    muffler.name = 'muffler';
    tube(g, [-0.3, y - 0.12, 0.5], [-0.3, y + 0.14, 0.58], 0.025, M.steel, 6); // the exhaust, pointing up
    for (const s of [-1, 1]) {
      // the engine's mount: down to the boom and up to the rear spar
      tube(g, [s * 0.16, y - 0.17, 0.05], [0, BOOM_Y, -0.2], 0.016, M.tube);
      tube(g, [s * 0.16, y - 0.17, 0.4], [0, BOOM_Y, 0.75], 0.016, M.tube);
      tube(g, [s * 0.16, y + 0.17, 0.2], [s * 0.3, WING_Y + 0.03, WING_Z + 1.02], 0.016, M.tube);
    }
    const prop = new THREE.Group();
    prop.position.set(0, y + 0.02, PROP_Z);
    const blades = new THREE.Mesh(new THREE.BoxGeometry(PROP_R * 2, 0.13, 0.03), M.seat),
      disc = new THREE.Mesh(new THREE.CircleGeometry(PROP_R, 28), M.disc);
    blades.geometry.attributes.position.array.forEach((v, i, a) => {
      if (i % 3 === 2) a[i] += a[i - 2] * a[i - 1] * 0.5; // a little twist, so that it is not a plank
    });
    ball(prop, 0.07, [0, 0, 0.02], M.tube, [1, 1, 1.4]);
    prop.add(blades, disc);
    g.add(prop);
    // the fuel tank behind the rear seat
    box(g, [0.34, 0.3, 0.26], [0, BOOM_Y + 0.42, 0.05], M.tank);
    return prop;
  }

  /* ---------- The seats, the nose and the pilot ---------- */
  function cockpit(g, M) {
    const SEAT = BOOM_Y + BOOM_R;
    for (const z of [-1.5, -0.72]) {
      // two seats in a row on the boom; the tug pilot has the front one
      box(g, [0.42, 0.06, 0.42], [0, SEAT + 0.03, z], M.seat);
      const back = box(g, [0.42, 0.5, 0.05], [0, SEAT + 0.3, z + 0.24], M.seat);
      back.rotation.x = 0.2;
    }
    // the nose pod and its windscreen
    const pod = ball(g, 0.3, [0, BOOM_Y + 0.12, NOSE_Z + 0.25], M.trim, [0.7, 0.6, 1.5]);
    pod.name = 'pod';
    const screen = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), M.glass);
    screen.position.set(0, BOOM_Y + 0.26, NOSE_Z + 0.42);
    screen.scale.set(0.8, 1.15, 1.1);
    screen.rotation.x = 0.5;
    g.add(screen);
    box(g, [0.3, 0.2, 0.04], [0, BOOM_Y + 0.42, NOSE_Z + 0.52], M.seat); // the instruments
    tube(g, [-0.2, BOOM_Y - 0.02, NOSE_Z + 0.12], [0.2, BOOM_Y - 0.02, NOSE_Z + 0.12], 0.012, M.steel, 6); // the rudder pedals
    tube(g, [0, SEAT, -1.82], [0, SEAT + 0.42, -1.78], 0.012, M.steel, 6); // the stick
    for (const s of [-1, 1]) {
      // a mirror on each side, to watch the glider
      tube(g, [0, BOOM_Y + 0.05, -1.95], [s * 0.42, BOOM_Y + 0.5, -1.9], 0.008, M.steel, 5);
      box(g, [0.16, 0.1, 0.02], [s * 0.42, BOOM_Y + 0.52, -1.9], M.steel);
    }
  }
  function pilot(g, M) {
    const HIP = [0, BOOM_Y + BOOM_R + 0.14, -1.42],
      SH_Y = HIP[1] + 0.5; // the shoulders
    tube(g, HIP, [0, SH_Y, -1.36], 0.15, M.suit, 10); // the body
    ball(g, 0.15, [0, SH_Y + 0.02, -1.36], M.suit, [1.35, 0.6, 0.9]);
    ball(g, 0.105, [0, SH_Y + 0.2, -1.4], M.skin, [1, 1.1, 1]);
    ball(g, 0.135, [0, SH_Y + 0.25, -1.38], M.helmet, [1, 0.95, 1.1]);
    box(g, [0.2, 0.05, 0.03], [0, SH_Y + 0.22, -1.5], M.seat); // sunglasses
    for (const s of [-1, 1]) {
      const knee = [s * 0.13, HIP[1] + 0.12, -1.85];
      tube(g, [s * 0.09, HIP[1], -1.45], knee, 0.07, M.suit);
      tube(g, knee, [s * 0.15, BOOM_Y + 0.02, NOSE_Z + 0.16], 0.055, M.suit);
      box(g, [0.09, 0.07, 0.22], [s * 0.15, BOOM_Y + 0.02, NOSE_Z + 0.12], M.seat);
    }
    // the right arm, on the stick
    tube(g, [0.2, SH_Y, -1.37], [0.24, SH_Y - 0.27, -1.5], 0.045, M.suit);
    tube(g, [0.24, SH_Y - 0.27, -1.5], [0.03, SH_Y - 0.33, -1.76], 0.04, M.suit);
    // the left arm: hinged at the shoulder, and the forearm at the elbow (pose() moves both). Each part hangs straight down its own group.
    const arm = new THREE.Group(),
      elbow = new THREE.Group();
    arm.position.set(-0.2, SH_Y, -1.37);
    elbow.position.set(0, -UPPER_ARM, 0);
    tube(arm, [0, 0, 0], [0, -UPPER_ARM, 0], 0.045, M.suit);
    tube(elbow, [0, 0, 0], [0, -0.3, 0], 0.04, M.suit);
    ball(elbow, 0.05, [0, -0.34, 0], M.seat); // the glove
    arm.add(elbow);
    arm.userData.elbow = elbow;
    g.add(arm);
    wave(arm, 0, 0);
    return arm;
  }

  /* The left arm's pose. out: 0 = the hand on the throttle by the left knee, 1 = the upper arm straight out to the side. swing: where the forearm is
     in its wave, 1 = straight up, -1 = down past level; with out = 0 it does nothing. The signal to release is out = 1 with swing going up and down. */
  function wave(arm, out, swing) {
    const { elbow } = arm.userData;
    arm.rotation.set(0.45 * (1 - out), 0, (-Math.PI / 2) * out);
    elbow.rotation.set(1.15 * (1 - out), 0, out * (-0.45 - 1.05 * swing));
  }

  /* The bridle: one leg from the top of the rudder post, one from the end of the boom. Where they meet the rope begins. */
  function bridle(g, M) {
    const meet = new V3(0, BOOM_Y + 0.55, TAIL_Z + 1.5);
    tube(g, [0, POST_TOP, POST_Z], meet.toArray(), 0.006, M.wire, 5);
    tube(g, [0, BOOM_Y - 0.5, POST_Z], meet.toArray(), 0.006, M.wire, 5);
    ball(g, 0.025, meet.toArray(), M.steel);
    return meet;
  }

  function make() {
    MAT = MAT || materials();
    const g = new THREE.Group();
    g.name = 'towPlane';
    const ailerons = wing(g, MAT);
    frame(g, MAT);
    const { rudder, elevator } = tail(g, MAT);
    const prop = engine(g, MAT);
    cockpit(g, MAT);
    const arm = pilot(g, MAT),
      towPoint = bridle(g, MAT);
    Object.assign(g.userData, { prop, arm, rudder, elevator, ailerons, towPoint });
    return g;
  }

  SW.towPlane = { make, wave: (plane, out, swing) => wave(plane.userData.arm, out, swing), GROUND_PITCH, SPAN };
})();
