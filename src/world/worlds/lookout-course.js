/* The race course at Lookout, from the ramp down toward Cloudland Canyon: 2.6 km and 400 m down, close to things all the way.
   Off the ramp and left along the cliff (rings), down through the wooded gap in it, between the log cabins, over Burkhalter Gap Rd, down a narrow cut
   through the woods, over The Step into the big bend, back between The Needles (rock pillars), through The Keyhole (a rock arch) and out over the hay
   field.

   From The Gap on the course follows LANE, a strip without trees. It is part of the map in every kind of flight, and so are the rocks; the gates, the
   flags beside the lane and the finish banner are there in the race only. The ground under the lane is shaped a little (carve): less steep across, higher
   outside the bend, The Step, and rollers between The Needles. Within 30 m of the lane's edge the ground is the mountain's own again.
   Everything is inside the near grid (lookout.js `near`), where the ground is drawn every 10 m.

   Places are given along the lane, as s (m from its start) and off (m to the right of its middle, seen flying down it).
   To change the course: LANE (the way), WIDTH, SHAPE (the ground), GATES, NEEDLES, ARCH. Then fly it: npm run race-course.
   SW.lookoutCourse(land) gives null without SW_FEATURES.raceCourse, and Lookout is then as it was. land: { rimZ, browTop, ground (the height without
   the course), roadDist }.
   The race itself (wind, medals, ghost) is src/modes/race.js.
   Uses: util/util.js, THREE (three.js r128, loaded from index.html); build(): the engine's api (world/engine-world.js).
   Used by: world/worlds/lookout.js. Test: tests/race-course.cjs. */
(function () {
  'use strict';
  const U = SW.util,
    { smooth, clamp, lerp, vnoise } = U;
  // [x, m in front of the brow]
  const LANE = [
    [-345, 60],
    [-455, 62],
    [-560, 100],
    [-712, 157],
    [-785, 150],
    [-855, 157],
    [-930, 205],
    [-1000, 268],
    [-1070, 345],
    [-1140, 420],
    [-1240, 478],
    [-1340, 500],
    [-1430, 524],
    [-1490, 578],
    [-1478, 636],
    [-1400, 668],
    [-1290, 684],
    [-1195, 725],
    [-1130, 805],
    [-1090, 885],
    [-1030, 965],
    [-935, 1030],
    [-800, 1085]
  ];
  // [s, half the lane's width, m]
  const WIDTH = [
    [0, 20],
    [110, 26],
    [350, 20],
    [590, 20],
    [710, 27],
    [800, 17],
    [990, 17],
    [1090, 27],
    [1230, 40],
    [1440, 46],
    [1770, 42],
    [1870, 28],
    [1970, 28],
    [2090, 44],
    [2310, 60]
  ];
  // How much of the ground's shape is the course's own: none by the cabins and the road
  const SHAPE = { from: [770, 830], to: [1960, 2060], flat: 0.7, edge: 30 };
  const STEP = { s: 1230, up: 6, long: 30 }, // the ground stands `up` higher before it and as much lower after, over `long` m
    ROLL = { from: 1510, to: 1750, long: 105, up: 2.6 }, // rollers, m
    BEND = { from: 1240, to: 1510, up: 9 }; // the outside of the bend
  /* The gates in flying order. ring: at [x, d in front of the brow, h over the brow's top] along the cliff, else at s, off and up (m over the ground).
     poles: s, off, w (between the poles), h (their height: fly under it). */
  const GATES = [
    { ring: [-185, 78, -30], r: 18 },
    { ring: [-315, 60, -42], r: 15 },
    { ring: [-430, 66, -47], r: 13 },
    { s: 220, off: 0, w: 36, h: 24 },
    { s: 402, off: 0, w: 30, h: 22 },
    { s: 550, off: 0, w: 30, h: 22 },
    { s: 722, off: 0, up: 15, r: 12 },
    { s: 845, off: 0, w: 28, h: 22 },
    { s: 970, off: 0, w: 28, h: 22 },
    { s: 1095, off: -6, up: 13, r: 12 },
    { s: 1210, off: 12, w: 32, h: 22 },
    { s: 1305, off: -10, up: 12, r: 12 },
    { s: 1420, off: 14, w: 36, h: 22 },
    { s: 1530, off: -18, w: 30, h: 22 },
    { s: 1630, off: 18, up: 13, r: 11 },
    { s: 1730, off: -16, w: 30, h: 22 },
    { s: 1845, off: 0, up: 12, r: 11 }, // in The Keyhole
    { s: 1960, off: -8, w: 32, h: 22 },
    { s: 2050, off: 10, w: 34, h: 20 },
    { s: 2150, off: 0, w: 60, h: 18 }
  ];
  // Rock pillars: s, off, height and radius at the foot, m
  const NEEDLES = [
    [1502, 14, 27, 6],
    [1565, 6, 22, 5],
    [1590, -24, 30, 7],
    [1666, -8, 25, 5.5],
    [1695, 24, 31, 7],
    [1762, 12, 24, 5.5]
  ];
  const ARCH = { s: 1845, gap: 34, clear: 29, thick: 7, r: 6 }; // gap: between its legs, clear: under it, thick: of its top, r: of its legs, m
  const FLAG_EVERY = 45; // m between the flags beside the lane

  SW.lookoutCourse = ({ rimZ, browTop, ground, roadDist }) => {
    if (!(window.SW_FEATURES && window.SW_FEATURES.raceCourse)) return null;
    const path = U.makePath(
        LANE.map(([x, d]) => [x, rimZ(x) - d]),
        4
      ),
      width = U.linear(WIDTH),
      END = path.length;
    const spots = [];
    for (let s = 0; s <= END; s += 4) spots.push({ ...path.atS(s), s, half: width(s) });
    const REACH = 95, // m: no place farther from the lane's middle has anything to do with it
      grid = U.pointGrid(spots, REACH),
      box = spots.reduce(
        (b, p) => [Math.min(b[0], p.x - REACH), Math.max(b[1], p.x + REACH), Math.min(b[2], p.z - REACH), Math.max(b[3], p.z + REACH)],
        [1e9, -1e9, 1e9, -1e9]
      );
    /* Where (x, z) lies by the lane: { s, off, edge: m outside its edge (- inside) }, or null far from it. Reused: read it at once.
       Between two spots s runs on evenly, so nothing shaped by it has steps. */
    const at = { s: 0, off: 0, edge: 0 };
    function where(x, z) {
      if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) return null;
      const { d, p } = U.nearestOf(grid.near(x, z), x, z);
      if (d > REACH) return null;
      const dx = x - p.x,
        dz = z - p.z;
      at.s = clamp(p.s + dx * p.tx + dz * p.tz, 0, END);
      at.off = dz * p.tx - dx * p.tz;
      at.edge = d - p.half;
      return at;
    }
    const place = (s, off) => {
      const p = path.atS(s);
      return { x: p.x - p.tz * off, z: p.z + p.tx * off, tx: p.tx, tz: p.tz };
    };

    /* ---------- The ground ---------- */
    // The lane's own height along its middle: the mountain's, evened out over some 60 m, with The Step and the rollers. Worked out once, on first use.
    let mid = null;
    function middle(s) {
      if (!mid) {
        const own = spots.map(p => ground(p.x, p.z));
        mid = own.map((h, i) => {
          let sum = 0,
            all = 0;
          for (let k = -8; k <= 8; k++) {
            const w = 1 - Math.abs(k) / 9,
              j = clamp(i + k, 0, own.length - 1);
            sum += w * own[j];
            all += w;
          }
          return sum / all + bumps(i * 4);
        });
      }
      const i = Math.min(mid.length - 2, Math.floor(s / 4));
      return lerp(mid[i], mid[i + 1], Math.min(1, s / 4 - i));
    }
    const bumps = s =>
      STEP.up * (smooth(STEP.s - 90, STEP.s - 5, s) * (1 - smooth(STEP.s, STEP.s + STEP.long, s))) -
      STEP.up * smooth(STEP.s, STEP.s + STEP.long, s) * (1 - smooth(STEP.s + 60, STEP.s + 160, s)) +
      ROLL.up * U.bump(s, ROLL.from + 20, ROLL.to - 20, 20) * Math.sin(((s - ROLL.from) / ROLL.long) * 2 * Math.PI);
    function carve(x, z, h) {
      const w = where(x, z);
      if (!w || w.edge > SHAPE.edge) return h;
      const { s, off, edge } = w,
        k = smooth(SHAPE.from[0], SHAPE.from[1], s) * (1 - smooth(SHAPE.to[0], SHAPE.to[1], s)) * smooth(SHAPE.edge, 0, edge);
      if (k <= 0) return h;
      const half = off / width(s),
        bank = BEND.up * U.bump(s, BEND.from + 60, BEND.to - 60, 60) * Math.max(0, -half) ** 2; // (the bend goes right: its outside is on the left)
      return lerp(h, middle(s) + 2 * half * half + bank, k * SHAPE.flat);
    }

    /* ---------- The clearing ---------- */
    const RING = { x: GATES[1].ring[0], z: rimZ(GATES[1].ring[0]) - GATES[1].ring[1] };
    const ragged = (x, z) => 3.5 * vnoise(x * 0.05, z * 0.05); // m: the edge of the woods is not a ruled line
    // Is (x, z) inside the lane (no tree stands there)? And how much of the woods' closed roof is left there, 0..1
    const clearing = (x, z) => {
      const w = where(x, z);
      return (!!w && w.edge < 3 + ragged(x, z)) || (x < -275 && Math.hypot(x - RING.x, z - RING.z) < 36); // (and round the ring before it)
    };
    const roof = (x, z) => {
      const w = where(x, z);
      return w ? smooth(0, 12, w.edge + ragged(x, z)) : 1;
    };
    const lawn = (x, z) => {
      const w = where(x, z);
      return w ? smooth(8, -4, w.edge + ragged(x, z)) : 0;
    };
    // Single trees along the edge of the woods, { x, z, size }: the woods' roof alone would end in a smooth wall
    function edgeTrees(rand) {
      const out = [];
      for (let s = 20; s < END - 130; s += 5)
        for (const side of [-1, 1]) {
          if (rand() < 0.3) continue;
          const q = place(s + 4 * rand(), side * (width(s) + 5 + 9 * rand()));
          if (!clearing(q.x, q.z) && roadDist(q.x, q.z)[0] > 14) out.push({ x: q.x, z: q.z, size: 0.55 + 0.4 * rand() });
        }
      return out;
    }

    /* ---------- The gates ---------- */
    function gates() {
      return GATES.map(({ ring, s, off, up, r, w, h }) => {
        if (ring) {
          const [x, d, over] = ring;
          return { type: 'ring', x, z: rimZ(x) - d, y: browTop(x) + over, r };
        }
        const { x, z } = place(s, off);
        return r ? { type: 'ring', x, z, y: carve(x, z, ground(x, z)) + up, r } : { type: 'poles', x, z, width: w, h };
      });
    }

    /* ---------- What is built ---------- */
    function build({ THREE, add, addObstacle, gridH, canvasTex, onMode }) {
      const sand = U.lin(0x94836a),
        pale = U.lin(0xb5a88d),
        rust = U.lin(0x66503c),
        rock = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
      // Layers of sandstone: the color goes by the height
      function layers(geo, seed) {
        const p = geo.attributes.position,
          col = [],
          c = new THREE.Color();
        for (let i = 0; i < p.count; i++) {
          const n = clamp(1.8 * vnoise(p.getY(i) * 0.7 + seed, seed + p.getX(i) * 0.04), -1, 1);
          c.copy(sand)
            .lerp(n > 0 ? pale : rust, 0.75 * Math.abs(n))
            .multiplyScalar(0.9 + 0.2 * vnoise(p.getX(i) + seed, p.getZ(i)));
          col.push(c.r, c.g, c.b);
        }
        geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        geo.computeVertexNormals();
        return geo;
      }
      // A pillar of rock, H m high and R m wide at the foot, with ledges. radius(y): how wide it is y m up, the same for the picture and the crash
      function pillar(x, z, H, R, seed) {
        const y0 = gridH(x, z) - 3,
          radius = y => {
            const t = clamp(y / (H + 3), 0, 1);
            return (
              R *
              (1 - 0.42 * t + 0.1 * vnoise(y * 0.3 + seed, seed) + 0.09 * Math.sign(vnoise(y * 0.5 + 2 * seed, seed))) *
              (1 + 0.16 * smooth(0.8, 0.92, t)) *
              Math.sqrt(Math.max(0, 1 - smooth(0.93, 1.03, t)))
            );
          },
          line = [];
        for (let k = 0; k <= 26; k++) line.push(new THREE.Vector2(Math.max(0.01, radius((k / 26) * (H + 3))), (k / 26) * (H + 3)));
        const geo = new THREE.LatheGeometry(line, 13),
          p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const n =
            1 +
            0.2 * vnoise(p.getX(i) * 0.33 + seed, p.getZ(i) * 0.33 + p.getY(i) * 0.07) +
            0.07 * vnoise(p.getX(i) * 1.3 + p.getY(i), p.getZ(i) * 1.3);
          p.setY(i, p.getY(i) + 1.8 * vnoise(p.getX(i) * 0.24 + seed, p.getZ(i) * 0.24) * U.bump(p.getY(i), 4, H - 2, 3)); // (the ledges are not level)
          p.setX(i, p.getX(i) * n);
          p.setZ(i, p.getZ(i) * n);
        }
        const mesh = add(new THREE.Mesh(layers(geo, seed), rock), true, true);
        mesh.position.set(x, y0, z);
        addObstacle({
          x,
          z,
          r: R + 2,
          y0,
          y1: y0 + H + 3,
          kind: 'rock',
          fn: q => {
            const side = Math.hypot(q.x - x, q.z - z) - radius(clamp(q.y - y0, 0, H + 2)),
              over = q.y - (y0 + H + 2.5);
            return over > 0 ? Math.hypot(Math.max(0, side), over) : side;
          }
        });
      }
      NEEDLES.forEach(([s, off, H, R], i) => {
        const q = place(s, off);
        pillar(q.x, q.z, H, R, 3.7 * i + 1);
      });
      {
        // The Keyhole: two legs and a slab over them
        const { gap, clear, thick, r } = ARCH,
          m = place(ARCH.s, 0),
          floor = gridH(m.x, m.z),
          out = gap / 2 + r * 0.8;
        for (const side of [-1, 1]) {
          const q = place(ARCH.s, side * out);
          pillar(q.x, q.z, floor + clear + thick * 0.6 - gridH(q.x, q.z), r, 31 + side);
        }
        const L = 2 * out + 2 * r,
          D = 7,
          geo = new THREE.BoxGeometry(L, thick, D, 14, 3, 3),
          p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i),
            up = p.getY(i) > 0;
          p.setY(i, p.getY(i) + (up ? 1.6 : 0.4) * vnoise(x * 0.25, p.getZ(i) * 0.3 + 5) - (up ? 2.2 * ((2 * x) / L) ** 4 : 0));
          p.setZ(i, p.getZ(i) * (1 + 0.22 * vnoise(x * 0.3 + 9, p.getY(i) * 0.4)));
        }
        const slab = add(new THREE.Mesh(layers(geo, 40), rock), true, true),
          y = floor + clear + thick / 2;
        slab.position.set(m.x, y, m.z);
        slab.rotation.y = Math.atan2(-m.tx, -m.tz); // (its long side lies across the lane)
        addObstacle({
          x: m.x,
          z: m.z,
          r: L / 2 + 1,
          y0: y - thick / 2 - 1,
          y1: y + thick / 2 + 1,
          kind: 'rock',
          fn: q => {
            const dx = q.x - m.x,
              dz = q.z - m.z,
              along = Math.abs(dx * m.tx + dz * m.tz) - D / 2,
              across = Math.abs(dz * m.tx - dx * m.tz) - L / 2,
              up = Math.abs(q.y - y) - thick / 2;
            return Math.max(along, across, up) < 0
              ? Math.max(along, across, up)
              : Math.hypot(Math.max(0, along), Math.max(0, across), Math.max(0, up));
          }
        });
      }
      /* In the race only: a line of flags on each side of the lane, blue on the left and red on the right, and the banner over the finish. You
         fly through them. */
      const race = new THREE.Group(),
        white = new THREE.MeshLambertMaterial({ color: 0xffffff }),
        pole = new THREE.CylinderGeometry(0.09, 0.09, 5, 5).translate(0, 2.5, 0),
        flag = new THREE.PlaneGeometry(2.4, 1.5).translate(1.25, 4.2, 0),
        cloth = { [-1]: 0x1f5fd0, 1: 0xe2231a },
        each = Math.floor((END - 60) / FLAG_EVERY),
        M = new THREE.Matrix4(),
        turn = new THREE.Quaternion(),
        up = new THREE.Vector3(0, 1, 0),
        one = new THREE.Vector3(1, 1, 1);
      for (const side of [-1, 1]) {
        const poles = new THREE.InstancedMesh(pole, white, each),
          flags = new THREE.InstancedMesh(flag, new THREE.MeshLambertMaterial({ color: U.lin(cloth[side]), side: THREE.DoubleSide }), each);
        for (let i = 0; i < each; i++) {
          const s = 20 + i * FLAG_EVERY,
            q = place(s, side * (width(s) - 2));
          turn.setFromAxisAngle(up, Math.atan2(q.tx, q.tz) + 0.5 * side);
          M.compose(new THREE.Vector3(q.x, gridH(q.x, q.z) - (roadDist(q.x, q.z)[0] < 8 ? 50 : 0), q.z), turn, one); // (none on the road)
          poles.setMatrixAt(i, M);
          flags.setMatrixAt(i, M);
        }
        poles.frustumCulled = flags.frustumCulled = false;
        race.add(poles, flags);
      }
      {
        const g = GATES[GATES.length - 1],
          q = place(g.s, g.off),
          tex = canvasTex(
            1024,
            64,
            (c, w, h) => {
              for (let i = 0; i < w / 16; i++)
                for (let j = 0; j < 4; j++) {
                  c.fillStyle = (i + j) % 2 ? '#111418' : '#f4f5f7';
                  c.fillRect(i * 16, j * 16, 16, 16);
                }
              c.fillStyle = '#d8261d';
              c.fillRect(w / 2 - 170, 0, 340, h);
              c.fillStyle = '#fff';
              c.font = '700 52px "Barlow Condensed", sans-serif';
              c.textAlign = 'center';
              c.textBaseline = 'middle';
              c.fillText('FINISH', w / 2, h / 2 + 3);
            },
            true
          ),
          banner = new THREE.Mesh(new THREE.PlaneGeometry(g.w, 3.6), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
        banner.position.set(q.x, gridH(q.x, q.z) + g.h + 5, q.z);
        banner.rotation.y = Math.atan2(-q.tx, -q.tz);
        race.add(banner);
      }
      add(race);
      onMode(m => (race.visible = m === 'race'));
    }
    return { path, place, where, width, carve, clearing, roof, lawn, edgeTrees, gates, build, GATES };
  };
})();
