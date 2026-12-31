/* Henson's Gap: the top of the mountain round launch. The Tree Toppers' radial ramp, the clubhouse beside it, the set-up area under tall
   hardwoods behind it with your storage boxes, the gravel parking place at the end of the drive, and the two launches next door: the paraglider slope
   to the south-west and the Burnside clearing to the north-east, which a trail
   through the woods joins to the set-up area.
   Laid out from the club's set-up map, its photos of the ramp and an air photo, turned into the game's directions. The two clearings, the clubhouse,
   the set-up lawns, the drive and the parking place lie where they really are; which tree stands where, the storage boxes and the cars are made up.
   Nothing here draws a random number, so a change does not move the woods, houses and clouds that the seed places.

   Places are world metres (x along the ridge to the north-east, -z out over the valley; the ramp's front edge is at z 12, its top at z 30).
   SW.hensonsLaunch({ rimZ, PADY, RZ0 }) gives hensons.js:
     RAMP, rampAt(x, z), rampY(t), rampHW(t), rampW(x, z)   the ramp: see there
     CLUB, PG, BURNSIDE   where they are: { x, z }
     setup          the set-up area of a day (ui/setup-area.js; the fields are those of lookout-launch.js `setup`)
     trees          the hardwoods over it, for the engine's rowTrees
     clear(x, z)    no wild trees here
     lawn(x, z), gravel(x, z), bare(x, z)   0..1: grass kept short, the parking place, the worn ground of the two clearings
     build(api, parts, things)   things: hensons-site.js
   Uses: util/util.js, world/worlds/site-parts.js, THREE (three.js r128, loaded from index.html).
   Used by: world/worlds/hensons.js, world/worlds/hensons-site.js.
*/
(function () {
  'use strict';
  const { lerp, smooth, clamp } = SW.util,
    { BOX } = SW.siteParts;

  SW.hensonsLaunch = ({ rimZ, PADY, RZ0 }) => {
    /* ---------- The ramp ----------
       A wooden fan 6.4 m wide at the top and 14 m at the lip, whose boards lie in arcs, so that you can run off it to either side of straight out.
       A place on it is t: the z where its board crosses the middle line; off the middle the boards bend back uphill by up to BULGE m at the front
       corners (the top board is straight). Along the middle line t is z, so the run is the same as on a straight ramp.
       It steepens down its length: slope 0.30 at the top (s1) to 0.48 at the red line (s0), 17 -> 26 deg, 7.2 m of fall over the 18 m. Keep
       the lip under 0.5: the take-off check (flight.js: ground falling away faster than 0.5) must fire only past the red line. */
    const RAMP = { zE: RZ0, zB: RZ0 + 18, wB: 3.2, wF: 7.2, slope: 0.36, s0: 0.48, s1: 0.3 },
      LONG = RAMP.zB - RAMP.zE,
      BULGE = 3.4,
      EASE = (RAMP.s0 - RAMP.s1) / (2 * LONG);
    const across = x => (BULGE / LONG) * Math.min(2, (x / RAMP.wF) ** 2),
      rampAt = (x, z) => {
        const k = across(x);
        return z >= RAMP.zB ? z : (z - k * RAMP.zB) / (1 - k);
      },
      boardZ = (x, t) => t + across(x) * (RAMP.zB - t); // the other way round: z of board t at x
    const rampY = t => {
      const d = Math.min(t, RAMP.zB) - RAMP.zE;
      return PADY + RAMP.s0 * d - EASE * d * d;
    };
    const rampHW = t => lerp(RAMP.wF, RAMP.wB, clamp((t - RAMP.zE) / LONG, 0, 1)),
      // 0..1: how much of the ground at (x, z) is ramp (over 0.5: you stand on it)
      rampW = (x, z) => {
        const t = rampAt(x, z),
          hw = rampHW(t);
        return smooth(hw + 1.6, hw, Math.abs(x)) * smooth(RAMP.zE - 3, RAMP.zE, t) * smooth(RAMP.zB + 4, RAMP.zB, t);
      };

    /* ---------- What the ground is ---------- */
    // How far (x, z) is inside the shape with these corners, m (negative outside)
    const within = (P, x, z) => {
      let d = 1e9,
        inside = false;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const [ax, az] = P[j],
          [bx, bz] = P[i],
          dx = bx - ax,
          dz = bz - az,
          k = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
        d = Math.min(d, Math.hypot(x - ax - dx * k, z - az - dz * k));
        if (az > z !== bz > z && x < ax + (dx * (z - az)) / dz) inside = !inside;
      }
      return inside ? d : -d;
    };
    const area = P => {
      const xs = P.map(p => p[0]),
        zs = P.map(p => p[1]),
        box = [Math.min(...xs) - 12, Math.max(...xs) + 12, Math.min(...zs) - 12, Math.max(...zs) + 12];
      return (x, z) => (x < box[0] || x > box[1] || z < box[2] || z > box[3] ? -1e3 : within(P, x, z));
    };
    const SETUP = area([[-46, 34], [-14, 29], [-9, 14], [9, 14], [14, 29], [24, 36], [28, 60], [22, 74], [17, 93], [-36, 92], [-47, 74]]), // prettier-ignore
      LOT = [[-34, 75.6], [15, 76.4], [17, 87], [-3, 90.5], [-34, 89]], // prettier-ignore
      PARKING = area(LOT),
      BURNSIDE_AREA = area([[54, 12], [68, 2], [92, 6], [111, 46], [108, 73], [123, 94], [120, 106], [71, 94], [55, 73], [51, 36]]), // prettier-ignore
      PG_AREA = area([[-69, 22], [-46, 18], [-41, 45], [-50, 70], [-61, 71], [-70, 56]]), // prettier-ignore
      TRAIL_AREA = area([
        [20, 34],
        [58, 30],
        [58, 64],
        [20, 66]
      ]), // the walk through the woods to Burnside, its trees cut back
      TRAIL = [
        [20, 49.5],
        [28, 49],
        [36, 47.6],
        [44, 48.4],
        [52, 49.6],
        [60, 48]
      ]; // the worn path along it
    const CLUB = { x: -24.7, z: 40.6, yaw: 0.06, w: 11.7, d: 5.6, deck: 2.6 },
      PG = { x: -56, z: 44 },
      BURNSIDE = { x: 82, z: 40 };
    const inFront = (x, z, p, w) => Math.abs(x - p) < w && z > rimZ(p) - 45 && z < rimZ(p) + 40; // the air in front of a launch
    const clear = (x, z) =>
      SETUP(x, z) > -3 ||
      BURNSIDE_AREA(x, z) > 0 ||
      PG_AREA(x, z) > 0 ||
      TRAIL_AREA(x, z) > 0 ||
      inFront(x, z, 0, 20) ||
      inFront(x, z, 80, 22) ||
      inFront(x, z, -57, 14);
    const lawn = (x, z) => Math.max(smooth(-2, 4, SETUP(x, z)), smooth(-2, 5, PG_AREA(x, z)), smooth(-2, 4, TRAIL_AREA(x, z))),
      gravel = (x, z) => smooth(-1.5, 1.5, PARKING(x, z)),
      bare = (x, z) => smooth(-3, 6, BURNSIDE_AREA(x, z));
    // Where you can walk, m of z from the drop back: the set-up area, the trail east of it, then Burnside. [up to x, edge, back]
    const WALK = [
      [26, RAMP.zB + 3, 90],
      [56, 43, 55],
      [72, 32, 70],
      [106, 32, 88]
    ];
    const reach = (x, i) => (WALK.find(part => x <= part[0]) || WALK[WALK.length - 1])[i];

    /* ---------- The set-up area ----------
       Behind the ramp a lane runs back through the trees (x -4 to 7): the line for the ramp. To its left, by the clubhouse, your glider; behind it the
       storage boxes against the parking place, with the gliders that come out of them in a row in front; to its right the other pilots' gliders. */
    const BOXES = [
      ['green', -31.7, -38.3, 0x8ca391, 0x7d9583],
      ['blue', -27.5, -27.6, 0x889fb2, 0x7990a4],
      ['red', -23.3, -16.9, 0xb5877c, 0xa8776b]
    ];
    const setup = {
      you: { x: 2, z: 67, look: 0.12, up: 0.05 },
      glider: { x: -9.6, z: 44, yaw: 0 },
      boxes: BOXES.map(([name, x, stands, color, ribs]) => ({
        name,
        x,
        z: 72,
        yaw: 0,
        color,
        ribs,
        half: [BOX.wide / 2, BOX.long / 2],
        high: BOX.high,
        glider: { x: stands, z: 65.8, yaw: 0 },
        doors: []
      })).reverse(), // prettier-ignore
      pilots: [
        { x: -15.8, z: 45.6 },
        { x: 20, z: 47.6 },
        { x: -20.6, z: 55 }
      ], // where other pilots stand (ui/setup-pilots.js) // prettier-ignore
      // the other pilots' gliders (modes/pilot-gliders.js), the best place first: those far from the ramp, who come out behind the line. Each with the way its pilot
      // carries it between the trees to the lane, to where the line's way passes; those by the ramp go back along the lane's edge first
      rigs: [
        [13.4, 65.4, [8.5, 66.6], [-1, 68]],
        [13.4, 59.8, [8.5, 62.6], [5.2, 64], [-0.6, 64]],
        [13.4, 54.2, [7.5, 53.4], [5.2, 57], [5.2, 64], [-0.6, 64]],
        [-27, 57, [-26, 62], [-13, 61.5], [-8, 66.5], [-2.3, 71.5]],
        [13.4, 48.6, [7.4, 50.6], [5.4, 53], [5.2, 57], [5.2, 64], [-0.6, 64]],
        [-27, 51.5, [-22, 54], [-15, 60], [-8, 66.5], [-2.3, 71.5]],
        [13.4, 43, [5.6, 42.6], [5.4, 47], [5.2, 57], [5.2, 64], [-0.6, 64]]
      ].map(([x, z, ...way]) => ({ x, z, yaw: 0, way })),
      line: [
        [0, RAMP.zB + 3],
        [-0.2, 38],
        [-0.2, 46],
        [-0.2, 60],
        [-1, 68],
        [-3.5, 75]
      ],
      // your van (render/van.js), beside the drive's end and along it, its door toward the set-up area
      van: { x: -17, z: 78.2, yaw: Math.PI, half: [3.6, 1.15], high: 3.3 },
      walk: { x: [-44, WALK[WALK.length - 1][0]], edge: x => reach(x, 1), back: x => reach(x, 2), fences: [] }
    };
    // [x, z, width and height (1: 6.2 m wide, 17 m tall)]. The crowns start 5 to 7 m up: you walk and carry gliders under them
    const trees = [
      [7.6, 46, 1.45, 1.42], [7.4, 56.8, 1.3, 1.36], [19.6, 45.4, 1.35, 1.3], [19.4, 51.4, 1.25, 1.38], [19.8, 57, 1.4, 1.42], [19.2, 62.8, 1.3, 1.3],
      [12.8, 69.6, 1.35, 1.4], [6.6, 71.4, 1.2, 1.28], [24.8, 48.5, 1.3, 1.35], [25.5, 60, 1.35, 1.32], [21.5, 70, 1.3, 1.38], [15, 36.6, 1.15, 1.18],
      [-5.6, 49.6, 1.35, 1.38], [-14.8, 50.4, 1.4, 1.42], [-10.2, 56, 1.3, 1.34], [-5.4, 62, 1.35, 1.42], [-20.4, 50, 1.3, 1.36], [-20.2, 59.6, 1.4, 1.38],
      [-33.6, 54.4, 1.4, 1.42], [-33, 48.6, 1.2, 1.3], [-39.6, 58.4, 1.35, 1.36], [-41, 49.5, 1.3, 1.34], [-44.4, 66.8, 1.35, 1.4], [-10.4, 70.6, 1.35, 1.4],
      [-19.3, 73, 1.2, 1.32], [-36.6, 73.2, 1.3, 1.36], [-15.4, 34.6, 1.1, 1.14], [-36, 40.5, 1.3, 1.28],
      [19, 79.5, 1.3, 1.36], [18.5, 91.5, 1.35, 1.4], [-2.5, 93.6, 1.3, 1.34], [-13, 92.6, 1.4, 1.4], [-25, 92, 1.3, 1.36], [-37.5, 86, 1.4, 1.42]
    ]
      .concat([ // along both sides of the trail to Burnside
        [31, 40.5, 1.2, 1.3], [39, 39.5, 1.3, 1.36], [47.5, 40, 1.15, 1.24], [29.5, 60, 1.3, 1.34], [37, 59, 1.35, 1.4], [45, 60.5, 1.2, 1.3],
        [52, 59, 1.3, 1.32]
      ])
      .map(([x, z, s, s2]) => ({ x, z, s, s2, wood: 'oak' })); // prettier-ignore

    function build(api, parts, things) {
      const { THREE, lin, add, addBox, gridH } = api,
        { mat, decal, kit, windsock, storageBoxes, parkVan, surface } = parts,
        { tiedDown, cloth, car, sign } = things;
      const pole = mat(0xb9b5ad);
      ramp();
      storageBoxes(setup.boxes);
      parkVan(setup.van, 0.05);
      parking();
      trail();
      const K = kit();
      clubhouse(K);
      grounds(K);
      neighbours(K);
      K.done();

      /* The ramp: boards 22 cm wide with 3 cm gaps, each in FACETS straight pieces that follow its arc; the first one is the red line. Under
         them a dark sheet (so that the ground does not show through the gaps), a beam along both sides, and timber posts. */
      function ramp() {
        const WIDE = 0.22,
          STEP = 0.25,
          FACETS = 8,
          n = Math.floor(LONG / STEP),
          tones = [0xa39a8c, 0x958c7f, 0xafa698, 0x9c9285].map(h => new THREE.Color(lin(h))),
          red = new THREE.Color(lin(0xc22a20)),
          o = new THREE.Object3D(),
          deck = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.06, WIDE), new THREE.MeshLambertMaterial(), n * FACETS);
        o.rotation.order = 'YXZ';
        const at = (t, f, dy) => {
          const x = f * rampHW(t);
          return [x, rampY(t) + dy, boardZ(x, t)];
        };
        for (let i = 0, k = 0; i < n; i++) {
          const t = RAMP.zE + (i + 0.5) * STEP,
            slope = Math.atan(RAMP.s0 - 2 * EASE * (t - RAMP.zE));
          for (let j = 0; j < FACETS; j++, k++) {
            const [ax, y, az] = at(t, (2 * j) / FACETS - 1, 0.03),
              [bx, , bz] = at(t, (2 * (j + 1)) / FACETS - 1, 0);
            o.position.set((ax + bx) / 2, y, (az + bz) / 2);
            o.rotation.set(slope, Math.atan2(az - bz, bx - ax), 0);
            o.scale.set(Math.hypot(bx - ax, bz - az) - 0.03, 1, 1);
            o.updateMatrix();
            deck.setMatrixAt(k, o.matrix);
            deck.setColorAt(k, i === 0 ? red : tones[(i * 7 + j * (i % 3)) % 4]);
          }
        }
        add(deck, true, true);
        const P = [],
          I = [],
          ROWS = 9;
        for (let r = 0; r <= ROWS; r++)
          for (let j = 0; j <= FACETS; j++) {
            P.push(...at(RAMP.zE + (LONG * r) / ROWS, (2 * j) / FACETS - 1, -0.04));
            const a = r * (FACETS + 1) + j,
              b = a + FACETS + 1;
            if (r < ROWS && j < FACETS) I.push(a, b, a + 1, a + 1, b, b + 1);
          }
        add(new THREE.Mesh(surface(P, I), mat(0x5c564c, { side: THREE.DoubleSide, ...decal(2) })), false, true);
        const R = kit(),
          TIMBER = 0x7a6248;
        for (const s of [-1, 1])
          for (let r = 0; r < ROWS; r++)
            R.bar(0.2, TIMBER, at(RAMP.zE + (LONG * r) / ROWS, s, -0.12), at(RAMP.zE + (LONG * (r + 1)) / ROWS, s, -0.12));
        for (const t of [RAMP.zE + 0.3, RAMP.zE + 5, RAMP.zE + 10])
          for (let j = 0; j < FACETS; j++)
            R.bar(0.26, TIMBER, at(t, ((2 * j) / FACETS - 1) * 0.98, -0.24), at(t, ((2 * (j + 1)) / FACETS - 1) * 0.98, -0.24));
        const foot = [];
        for (const t of [RAMP.zE + 0.3, RAMP.zE + 5, RAMP.zE + 10])
          for (const f of [-0.92, -0.46, 0, 0.46, 0.92]) {
            const [x, y, z] = at(t, f, -0.3),
              g = gridH(x, z) - 0.6;
            if (y - g > 0.7) R.bar(0.26, TIMBER, [x, g, z], [x, y, z]);
            foot.push([x, g, z, y]);
          }
        // braces between the posts of the front row
        for (let i = 0; i < 4; i++) {
          const a = foot[i],
            b = foot[i + 1];
          if (a[3] - a[1] > 2 && b[3] - b[1] > 2) R.bar(0.12, TIMBER, [a[0], a[1] + 0.8, a[2]], [b[0], b[3], b[2]]);
        }
        // The rock it is built on: blocks of sandstone along both sides
        [
          [-9.5, 21.5, 2.6, 1.7, 0.4], [-8.8, 26, 1.9, 1.2, 1.9], [-11.6, 17.5, 3, 2.2, 2.6], [-7.6, 13.6, 2.4, 2.6, 0.9],
          [9.2, 14.8, 2.6, 2.4, 1.1], [10.4, 19.6, 2.9, 1.8, 2.9], [9, 24.6, 2, 1.3, 0.6]
        ].forEach(([x, z, w, h, turn], i) => {
          const g = new THREE.IcosahedronGeometry(1, 1),
            Q = g.attributes.position;
          for (let k = 0; k < Q.count; k++) {
            const v = [Q.getX(k), Q.getY(k), Q.getZ(k)],
              m = 0.62 / Math.max(...v.map(Math.abs), 0.62) + 0.12 * Math.sin(v[0] * 7 + v[1] * 5 + v[2] * 9 + i); // (squared off, and chipped)
            Q.setXYZ(k, v[0] * m * w * 1.3, v[1] * m * h * 1.5, v[2] * m * w);
          }
          g.computeVertexNormals();
          R.shape(g, [0x9a907c, 0x847b69, 0xa69a82][i % 3], x, gridH(x, z) - 0.25 * h, z, turn, 0.12, 0.08);
        }); // prettier-ignore
        R.done();
      }

      // The gravel of the parking place, laid on the ground in 2 m squares
      function parking() {
        const P = [],
          I = [],
          C = [],
          NX = 26,
          NZ = 7,
          tone = new THREE.Color(),
          side = (a, b, x) => lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]), 0, 1));
        for (let i = 0; i <= NX; i++)
          for (let j = 0; j <= NZ; j++) {
            const x = lerp(-34, 16, i / NX),
              z0 = side(LOT[0], LOT[1], x),
              z1 = x < -3 ? side(LOT[4], LOT[3], x) : side(LOT[3], LOT[2], x),
              rough = Math.sin(i * 12.9 + j * 78.2) * 0.5,
              z = lerp(z0, z1, j / NZ) + (j === 0 || j === NZ ? rough : 0),
              a = i * (NZ + 1) + j,
              b = a + NZ + 1;
            P.push(x, gridH(x, z) + 0.05, z);
            tone.set(lin(0xa39b8b)).multiplyScalar(0.92 + 0.14 * Math.sin(i * 3.1 + j * 7.7));
            C.push(tone.r, tone.g, tone.b);
            if (i < NX && j < NZ) I.push(a, a + 1, b, b, a + 1, b + 1);
          }
        add(new THREE.Mesh(surface(P, I, C), new THREE.MeshLambertMaterial({ vertexColors: true, ...decal(-2) })), false, true);
      }

      // The trail to Burnside: bare earth 1.6 m wide, laid on the ground a metre at a time
      function trail() {
        const P = [],
          I = [],
          C = [],
          tone = new THREE.Color();
        for (let i = 0; i < TRAIL.length - 1; i++) {
          const [ax, az] = TRAIL[i],
            [bx, bz] = TRAIL[i + 1],
            n = Math.ceil(bx - ax);
          for (let k = i ? 1 : 0; k <= n; k++) {
            const x = lerp(ax, bx, k / n),
              z = lerp(az, bz, k / n),
              a = P.length / 3;
            for (const s of [-0.8, 0.8]) {
              P.push(x, gridH(x, z + s) + 0.05, z + s);
              tone.set(lin(0x8a7458)).multiplyScalar(0.92 + 0.12 * Math.sin(a * 3.1 + s * 7.7));
              C.push(tone.r, tone.g, tone.b);
            }
            if (a) I.push(a - 2, a - 1, a, a, a - 1, a + 1);
          }
        }
        add(new THREE.Mesh(surface(P, I, C), new THREE.MeshLambertMaterial({ vertexColors: true, ...decal(-2) })), false, true);
      }

      // The clubhouse: board walls under a grey-green tin roof that reaches out over the deck on the valley side
      function clubhouse(K) {
        const { x, z, yaw, w, d, deck } = CLUB,
          c = Math.cos(yaw),
          s = Math.sin(yaw),
          world = (a, b) => [x + a * c + b * s, z - a * s + b * c],
          corners = [-1, 1].flatMap(a => [d / 2, -d / 2 - deck].map(b => gridH(...world((a * w) / 2, b)))),
          g = Math.max(...corners) - 0.35, // the floor lies FLOOR over this
          FLOOR = 0.5,
          WALL = 2.7,
          RISE = 1.5,
          wall = 0x9c7f59,
          trim = 0xe9e2d0,
          front = -d / 2,
          edge = front - deck;
        K.at(x, g, z, yaw);
        K.box(w, 3, d, 0x8d8779, 0, FLOOR - 1.5, 0); // the slab
        K.box(w, 0.14, deck, 0x9a8464, 0, FLOOR - 0.07, front - deck / 2);
        K.box(w, WALL, d, wall, 0, FLOOR + WALL / 2, 0);
        for (let i = 0; i <= 12; i++)
          for (const e of [-1, 1]) K.box(0.06, WALL, 0.05, 0x846a49, -w / 2 + (i * w) / 12, FLOOR + WALL / 2, (e * d) / 2);
        const gable = new THREE.Shape();
        gable.moveTo(-d / 2, 0);
        gable.lineTo(d / 2, 0);
        gable.lineTo(0, RISE);
        gable.lineTo(-d / 2, 0);
        const solid = new THREE.ExtrudeGeometry(gable, { depth: w, bevelEnabled: false });
        solid.rotateY(Math.PI / 2);
        K.shape(solid, wall, -w / 2, FLOOR + WALL, 0);
        // the roof: the back slope, the front slope, and a flatter sheet over the deck
        const top = FLOOR + WALL + RISE + 0.08,
          eaves = FLOOR + WALL + 0.02,
          sheet = (y0, z0, y1, z1) =>
            K.box(w + 1, 0.12, Math.hypot(z1 - z0, y1 - y0), 0x5f7a66, 0, (y0 + y1) / 2, (z0 + z1) / 2, 0, -Math.atan2(y1 - y0, z1 - z0));
        sheet(top, 0, eaves - 0.25, d / 2 + 0.5);
        sheet(eaves, front, top, 0);
        sheet(eaves - 0.45, edge - 0.3, eaves + 0.03, front);
        // Behind: windows and the door toward the set-up area
        for (const px of [-4.2, -1.4, 4.2]) {
          K.box(1.5, 1.15, 0.08, trim, px, FLOOR + 1.6, d / 2 + 0.03);
          K.box(1.28, 0.93, 0.1, 0x27323a, px, FLOOR + 1.6, d / 2 + 0.04);
        }
        K.box(1.12, 2.12, 0.08, trim, 1.4, FLOOR + 1.06, d / 2 + 0.03);
        K.box(0.92, 2, 0.1, 0x3f5b36, 1.4, FLOOR + 1, d / 2 + 0.04);
        for (const k of [0, 1]) K.box(1.8, 0.22, 0.4, 0x9a9384, 1.4, FLOOR - 0.28 - 0.24 * k, d / 2 + 0.2 + 0.4 * k);
        // In front, on the deck: wide windows, a door, a bench, posts and a rail
        for (const px of [-3.8, 0.2]) {
          K.box(2.6, 1.3, 0.08, trim, px, FLOOR + 1.55, front - 0.03);
          K.box(2.38, 1.08, 0.1, 0x27323a, px, FLOOR + 1.55, front - 0.04);
        }
        K.box(1.12, 2.12, 0.08, trim, 3.6, FLOOR + 1.06, front - 0.03);
        K.box(0.92, 2, 0.1, 0x3f5b36, 3.6, FLOOR + 1, front - 0.04);
        K.box(2.4, 0.08, 0.45, 0x8a6a48, -3.6, FLOOR + 0.46, front - 0.4);
        for (const px of [-w / 2 + 0.1, -w / 6, w / 6, w / 2 - 0.1]) {
          K.box(0.15, WALL - 0.4, 0.15, trim, px, FLOOR + (WALL - 0.4) / 2, edge + 0.1);
          K.box(0.18, 3, 0.18, 0x6e5236, px, FLOOR - 1.6, edge + 0.1);
        }
        for (const up of [0.5, 0.95]) {
          K.bar(0.07, trim, [-w / 2 + 0.1, FLOOR + up, edge + 0.1], [w / 2 - 0.1, FLOOR + up, edge + 0.1]);
          K.bar(0.07, trim, [-w / 2 + 0.1, FLOOR + up, edge + 0.1], [-w / 2 + 0.1, FLOOR + up, front]);
        }
        for (const k of [0, 1]) K.box(0.4, 0.22, 1.8, 0x9a8464, w / 2 + 0.2 + 0.4 * k, FLOOR - 0.28 - 0.24 * k, front - deck / 2); // steps, on the ramp's side
        K.at(0, 0, 0, 0);
        addBox(x, z, w / 2 + 0.1, d / 2 + 0.1, g - 2, g + FLOOR + WALL + RISE, yaw, 'clubhouse');
        addBox(...world(0, front - deck / 2), w / 2, deck / 2, g - 2, g + FLOOR + 0.9, yaw, 'clubhouse');
        // The name on the wall toward the set-up area, over the door and the windows
        const map = api.canvasTex(
          512,
          48,
          (q, W, H) => {
            q.fillStyle = '#2f5a3d';
            q.fillRect(0, 0, W, H);
            q.fillStyle = '#f4efdf';
            q.textAlign = 'center';
            q.textBaseline = 'middle';
            q.font = '700 32px Georgia, serif';
            q.fillText('TENNESSEE TREE TOPPERS', W / 2, H / 2 + 2, W - 24);
          },
          true
        );
        const board = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 0.45), new THREE.MeshLambertMaterial({ map })),
          [bx, bz] = world(-1.6, d / 2 + 0.1);
        board.position.set(bx, g + FLOOR + WALL - 0.24, bz);
        board.rotation.y = yaw;
        add(board, false, true);
      }

      // Benches and a table for whoever watches, the board by the parking place, and the cars there
      function grounds(K) {
        const WOOD = 0x8a6a48,
          LEG = 0x6e5236;
        for (const [x, z, yaw] of [[-9.8, 33.6, 0.2], [9.4, 35.2, -0.25]]) {
          K.at(x, gridH(x, z), z, yaw);
          K.box(2.2, 0.07, 0.42, WOOD, 0, 0.45, 0);
          for (const o of [-0.8, 0.8]) K.box(0.1, 0.6, 0.36, LEG, o, 0.15, 0);
        } // prettier-ignore
        const [tx, tz] = [-37.6, 45.6];
        K.at(tx, gridH(tx, tz), tz, 0.5);
        K.box(1.9, 0.07, 0.8, WOOD, 0, 0.76, 0);
        for (const s of [-1, 1]) {
          K.box(1.9, 0.07, 0.28, WOOD, 0, 0.45, s * 0.72);
          for (const o of [-0.7, 0.7]) K.bar(0.09, LEG, [o, -0.2, s * 0.75], [o, 0.76, s * 0.2]);
        }
        K.at(0, 0, 0, 0);
        addBox(tx, tz, 0.95, 0.85, gridH(tx, tz) - 1, gridH(tx, tz) + 0.8, 0.5, 'table');
        sign(K, 3.6, 75.2, 0.1, ['HENSON GAP LAUNCH', 'SIGN IN', 'AT THE CLUBHOUSE'], 1.7);
        [
          [-8, 87.2, 0, 0xb23a30, 'wagon'],
          [-15, 87, 0, 0x3c4a58, 'suv'],
          [-23, 86.8, Math.PI, 0xd9dad6, 'sedan'],
          [-30, 86.6, 0, 0x5d6b4a, 'wagon'],
          [13.6, 80.4, 1.35, 0x7a7f86, 'suv']
        ].forEach(([x, z, yaw, hex, kind]) => car(K, { x, z, yaw }, hex, kind));
      }

      // The paraglider slope with two wings laid out on it, and Burnside with a glider waiting; a small windsock at each
      function neighbours(K) {
        const wing = (x, z, yaw, colours) => {
          const CELLS = 14,
            HALF = 5.2,
            c = Math.cos(yaw),
            s = Math.sin(yaw),
            at = (u, v) => {
              const px = x + u * c + v * s,
                pz = z - u * s + v * c;
              return [px, gridH(px, pz) + 0.12, pz];
            },
            line = k => {
              const u = -HALF + (2 * HALF * k) / CELLS,
                e = u / HALF,
                chord = 2.5 * Math.sqrt(Math.max(0.06, 1 - e * e * 0.92)),
                back = 1.5 * e * e; // (the tips curl toward the pilot)
              return [at(u, back - chord / 2), at(u, back + chord / 2)];
            };
          for (let k = 0; k < CELLS; k++) {
            const [a, b] = line(k),
              [d, e] = line(k + 1);
            K.shape(cloth([[a, d, b], [d, e, b]]), colours[Math.abs(k - CELLS / 2 + 0.5) < 3 ? 0 : 1], 0, 0, 0); // prettier-ignore
          }
        };
        wing(PG.x - 2, PG.z - 3, 0.1, [0xf0672a, 0xf6f3ea]);
        wing(PG.x + 1, PG.z + 7, -0.12, [0x2fa7b8, 0x1f3f70]);
        tiedDown(K, BURNSIDE.x + 6, BURNSIDE.z + 9, 0.1, 0x8c2f8a, 0xf2f0ea);
        tiedDown(K, BURNSIDE.x - 8, BURNSIDE.z + 15, -0.15, 0xd8a02e, 0xf2f0ea);
        windsock(PG.x - 9, PG.z - 4, pole, 0.4);
        windsock(BURNSIDE.x - 13, BURNSIDE.z - 4, pole, 0.45);
      }
    }

    return { RAMP, rampAt, rampY, rampHW, rampW, CLUB, PG, BURNSIDE, setup, trees, clear, lawn, gravel, bare, build };
  };
})();
