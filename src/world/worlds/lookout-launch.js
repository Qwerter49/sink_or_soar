/* Sink or Soar: the top of Lookout, laid out from street view pictures of the real flight park: the office with its porch and stairs, three storage
   containers, the shop, the drive, the parking lot, the ground from the cliff to Scenic Hwy with the turf round the ramp, and what stands by the road.
   Nothing here draws a random number, so a change does not move the woods, houses and clouds that the seed places.

   Places are x (m along the brow, the ramp is at 0 and the office toward -x) and d (m back from the brow line rimZ; the road runs at d 24 to 31).
   SW.lookoutLaunch(env) gives lookout.js:
     setup           the set-up area of a Full day (src/ui/setup-area.js): where you stand, your glider, the boxes, the shop, where you can walk
     build(api, parts, lipAt)   builds it all; parts: PARTS.builder(api), lipAt(x): the z of the edge you see there
     trees           [x, d, size, kind]: the oak by the stairs and the two pines by the fence
     x0, x1          from where to where along the brow its own ground lies
     bare(x, z)      gravel, dirt and turf mats: no blades of grass (src/render/ultra/max-grass.js)
     clearing(x, z)  the pull-off across the road, where the woods stand back
   env: rimZ, roadZ, the ramp (ramp, rampHW, earthY, apronY, APRON, CREST_D) and the ground round it (bankW, wallTop, standTop), as lookout.js has them.
   To change it: the ground's colours are groundAt, the buildings each have a function of their own. An extra solid box within 8 m of the woods across
   the road (d over 26) would change which trees grow, all over the map; keep those inside clearing().
   Uses: util/util.js, world/worlds/site-parts.js (PARTS.builder), THREE (three.js r128, loaded from index.html).
   Used by: world/worlds/lookout.js.
*/
(function () {
  'use strict';
  const { lerp, smooth, clamp, vnoise } = SW.util;

  SW.lookoutLaunch = ({ rimZ, roadZ, ramp, rampHW, bankW, wallTop, standTop, earthY, apronY, APRON, CREST_D }) => {
    /* ---------- The edge ----------
       How far behind rimZ the grass begins (m). The top of the rock face is ragged and cut back (Dm in lookout.js build), up to 7.5 m by the shop, so
       what stands or walks on the cliff goes by this and not by rimZ. Measured on the finished face: [x, m], straight lines between. If the face
       changes, measure again (picture 12 of tests/playtest/boxes.cjs shows the edge by the boxes). */
    const GRASS_FROM = [
      [-86.5, 7.6],
      [-79, 7.4],
      [-70, 6.9],
      [-60, 5.6],
      [-52, 5.2],
      [-36, 1.8],
      [-30, 0.5] // (from here on you may stand at the very edge)
    ];
    function brink(x) {
      let k = 1;
      while (k < GRASS_FROM.length - 1 && x > GRASS_FROM[k][0]) k++;
      const [[x0, d0], [x1, d1]] = [GRASS_FROM[k - 1], GRASS_FROM[k]];
      return lerp(d0, d1, clamp((x - x0) / (x1 - x0), 0, 1));
    }

    /* ---------- The storage boxes ----------
       Three shipping containers side by side next to the office, almost on the edge of the cliff, with their doors toward the road. Each holds one of
       your gliders: at the set-up area you take it out and it is set up on the grass between the boxes and the road (src/ui/glider-boxes.js). A
       glider is 10 m wide and the boxes stand 4.2 m apart, so the gliders stand in a row of their own, 10.5 m apart, from the office to the shop.
       BOXES: name (what the game calls it), x of its middle, stands: x of its glider, turn (rad to the left), its color and that of its ribs and doors.
       BOX: its size (a 20 foot container: a folded glider is 18 ft long); toEdge: how much grass is left between its back end and the edge you see
       (m); glider: how far in front of the doors the hang points stand (m; under 2.4 a keel stands in the open doors). The kerb runs at d KERB, and
       the noses are 2.5 m in front of the hang points. */
    const BOXES = [
        { name: 'red', x: -55.4, stands: -58.7, turn: 0.02, color: 0xb5877c, ribs: 0xa8776b },
        { name: 'blue', x: -59.6, stands: -69.2, turn: -0.015, color: 0x889fb2, ribs: 0x7990a4 },
        { name: 'green', x: -63.8, stands: -79.7, turn: 0.015, color: 0x8ca391, ribs: 0x7d9583 }
      ],
      BOX = { wide: 2.44, high: 2.6, long: 6.1, toEdge: 1, glider: 2.9 },
      KERB = 21;
    /* Where they stand, for `setup.boxes`: x, z: the middle; yaw: the way the door looks (rad to the left of straight out over the valley, so PI is
       toward the road); half: half its width and length (m), high; glider: where the glider is set up, its nose the way the door looks. build() adds
       `doors`, the two leaves of its door ([left, right], seen from in front), which turn about their hinges. */
    function boxPlaces() {
      const at = BOXES.map(({ x }) => rimZ(x) + Math.max(brink(x - BOX.wide / 2), brink(x + BOX.wide / 2)) + BOX.toEdge + BOX.long / 2),
        row = Math.max(...at) + BOX.long / 2 + BOX.glider; // the z of the row of gliders
      return BOXES.map(({ name, x, stands, turn }, i) => ({
        name,
        x,
        z: at[i],
        yaw: Math.PI + turn,
        half: [BOX.wide / 2, BOX.long / 2],
        high: BOX.high,
        glider: { x: stands, z: row, yaw: Math.PI + turn },
        doors: []
      }));
    }

    // The shop past them: its width along the cliff, its depth and the height of its walls and roof (m), and where its middle is
    const SHOP = { size: [24, 12], wall: 5.8, roof: 1.5 },
      shopPlace = () => ({ x: -98, z: Math.max(rimZ(-110), rimZ(-98), rimZ(-86)) + 7 + SHOP.size[1] / 2 });

    /* The office: its walls from x0 to x1 and d0 to d1, wall and roof heights (m), and on the ramp's side the porch: a closed room (to `room`), then
       the open deck (to `end`), its floor at `floor`, and stairs down toward the ramp (to `foot`). */
    const OFFICE = { x0: -52.3, x1: -42.6, d0: 2, d1: 13, wall: 6.3, roof: 2.7 },
      PORCH = { room: -40.4, end: -37.2, d0: 4, d1: 11, floor: 3.1, foot: -32.6, stairs: [9.7, 10.9] };

    /* ---------- The set-up area of a Full day (src/ui/setup-area.js) ----------
       you: where you stand and how you look at first (look: rad clockwise from straight out over the valley, up: rad over level): at the roadside, the
       office's stairs on the left, the trees and your glider ahead and the ramp on the right. glider: where your own glider is parked, by its hang
       point, and the way its nose points (yaw: rad to the left of straight out).
       walk: where you can go (src/ui/setup-walk.js): x from and to, edge: how near the drop you come, back: how far from it, fences: the ends of the
       rail fence. */
    const FENCE = [
        [-34.5, 4.5],
        [-15, 4.5],
        [-9.4, 9.4]
      ],
      corners = FENCE.map(([x, d]) => [x, rimZ(x) + d]);
    const setup = {
      you: { x: -28.7, z: rimZ(-28.7) + 23.4, look: 0.48, up: 0.19 },
      glider: { x: -22.5, z: rimZ(-22.5) + 9.2, yaw: 0 },
      boxes: boxPlaces(),
      pilots: [
        [-14.5, 12.5],
        [-28.6, 12],
        [-33.5, 21.5]
      ].map(([x, d]) => ({ x, z: rimZ(x) + d })), // where other pilots stand (ui/setup-pilots.js) // prettier-ignore
      // the other pilots' gliders (modes/pilot-gliders.js), the best place first: right of the ramp, behind their line; and when there are many, in rows in front of the office (with room to walk along its wall, where the posters hang)
      rigs: [
        [20.5, 7],
        [31, 6],
        [25, 10.9],
        [36, 10.9],
        [41, 6],
        [-32, 15.2],
        [-37.3, 19.1],
        [-42.1, 15.6],
        [-48, 19.4],
        [-36, 22.7]
      ].map(([x, d]) => ({ x, z: rimZ(x) + d, yaw: 0 })),
      // the line for the ramp (modes/launch-line.js): from the top of the ramp to the right, along the kerb, and at its far end in among the gliders
      line: [
        [0, 21],
        [3.5, 20.2],
        [8, 18.9],
        [14, 18.4],
        [28, 18.4],
        [37, 17.6],
        [41.5, 14],
        [42, 8]
      ].map(([x, d]) => [x, rimZ(x) + d]),
      // your van (render/van.js), on the shoulder beside the set-up area and along the road: its middle, and the way its front points (rad to the left of +x)
      van: { x: -19.2, z: rimZ(-19.2) + 23.1, yaw: Math.PI, half: [3.6, 1.15], high: 3.3 },
      shop: { ...shopPlace(), yaw: 0, half: SHOP.size.map(m => m / 2), high: SHOP.wall + SHOP.roof }, // a click on it opens the workshop
      walk: {
        x: [-85.6, 44],
        edge: x => rimZ(x) + brink(x) + 1.2 * smooth(ramp.wF, ramp.wF + 4, x), // (the lip right of the ramp is ragged)
        back: x => rimZ(x) + 32.5, // (just across the road)
        fences: corners.slice(1).map((b, i) => [corners[i], b])
      }
    };

    // The oak that stands over the stairs, and the two pines by the fence: [x, d, how wide, how high, kind]. A height of 1 is 17 m
    const trees = [
      [-34.4, 6.9, 0.72, 0.62, 'oak'],
      [-27.5, 2.2, 0.62, 0.6, 'pine'],
      [-24, 1.6, 0.6, 0.52, 'pine']
    ];

    /* ---------- The ground ---------- */
    const SITE = { x0: -152, x1: 46, d1: 24.3 }; // the sheet of ground build() lays from the edge to the road
    const LOT = { x0: -149, x1: -114 }; // the gravel parking lot past the shop
    const PULLOFF = { x0: -82, x1: -44, d0: 31, d1: 41 }; // across the road
    const clearing = (x, z) => {
      const d = z - rimZ(x);
      return x > PULLOFF.x0 - 9 && x < PULLOFF.x1 + 9 && d > PULLOFF.d0 && d < PULLOFF.d1 + 9;
    };
    const HEX = {
      lawn: 0x587a3a,
      dry: 0x86874a,
      turf: 0x5d9c3c,
      turf2: 0x538f38,
      seam: 0x2c4620,
      dirt: 0xb0926a,
      clay: 0xa9805a,
      gravel: 0x98928a,
      dark: 0x807b73,
      rock: 0x857b68,
      rock2: 0x6a6354
    };
    let C = null; // HEX as colours, made in build()
    const nz = (x, z, k, s) => vnoise(x * k + s, z * k - s) * 0.5 + 0.5;
    /* What the ground is at (x, d): the names of two of HEX and how much of the second there is, 0..1. Turf mats lie over the ramp's banks and back
       in lanes that run down to the road, as on the real one; people have worn the lawn bare between the stairs and the ramp. */
    function groundAt(x, d) {
      const n = nz(x, d, 0.21, 3),
        fine = nz(x, d, 0.9, 11),
        z = rimZ(x) + d,
        bank = bankW(x, z);
      if (
        d < 9.5 &&
        Math.abs(x) < 16 &&
        Math.abs(wallTop(x, z) - wallTop(x, z - 0.8)) + Math.abs(wallTop(x + 0.8, z) - wallTop(x, z)) > 0.9 - 0.4 * fine
      )
        return ['rock', 'rock2', n];
      if (d < 8 && wallTop(x, z) < wallTop(-20, z) - 2.5) return ['rock2', 'dirt', 0.5 * fine]; // under the ramp
      if (d > KERB + 0.3 + 0.5 * fine) return ['gravel', n > 0.62 ? 'clay' : 'dark', 0.3 + 0.5 * fine]; // the shoulder of the road
      if (x > LOT.x0 && x < LOT.x1) {
        const mid = (LOT.x0 + LOT.x1) / 2,
          verge = 17.5 - 5 * ((x - mid) / ((LOT.x1 - LOT.x0) / 2)) ** 2 + 0.8 * fine, // (grass along the road, the ways in at its two ends)
          way = Math.abs(Math.abs(x - mid) - (LOT.x1 - LOT.x0) / 2 + 3) < 2.6 + fine;
        if (d > 7.5 + 2 * n && (d < verge || way)) return ['gravel', n > 0.55 ? 'dark' : 'clay', 0.5 * fine];
      }
      const lanes = x > 23 && x < 41 && d > 1.5 && d < 17.5; // the paraglider launch right of the ramp
      if (lanes || (bank > 0.04 && d > 1)) {
        const u = (x + 100) / 3.4,
          across = u - Math.floor(u);
        if (across < 0.1) return ['seam', 'lawn', 0.6 * n];
        return [Math.floor(u) % 2 ? 'turf' : 'turf2', 'dry', 0.35 * smooth(0.6, 0.85, n)];
      }
      let worn = 0;
      worn = Math.max(worn, smooth(0.62, 0.35, Math.hypot((x + 27) / 26, (d - 15.5) / 11)) * smooth(0.28, 0.6, n)); // from the stairs to the ramp
      worn = Math.max(worn, 0.9 * smooth(0.6, 0.78, nz(x, d, 0.13, 7)) * smooth(15, 18, d) * smooth(-84, -78, x)); // here and there along the kerb
      worn = Math.max(worn, smooth(14, 19, d) * smooth(8, 13, x) * smooth(0.25, 0.5, n)); // the bare ground right of the ramp, by the road
      return worn > 0.45
        ? ['dirt', 'clay', 0.6 * fine]
        : ['lawn', worn > 0.15 ? 'dirt' : 'dry', worn > 0.15 ? worn : 0.55 * smooth(0.5, 0.8, n)];
    }
    const bare = (x, z) => {
      const d = z - rimZ(x);
      if (x < SITE.x0 || x > SITE.x1 || d < 0) return false;
      if (d < SITE.d1) return !['lawn', 'dry'].includes(groundAt(x, d)[0]);
      return d > PULLOFF.d0 && d < PULLOFF.d1 - 3 && x > PULLOFF.x0 && x < PULLOFF.x1;
    };

    /* ---------- Building it ---------- */
    function build(api, parts, lipAt) {
      const { THREE, lin, add, addBox, gridH } = api,
        { mat, decal, surface, road } = parts,
        G = (x, d) => gridH(x, rimZ(x) + d);

      const mk = (w, h, d, m, x, y, z) => {
        const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        o.position.set(x, y, z);
        return add(o, true, true);
      };
      // The walls under a gable roof: a triangular prism, w long (along x), d deep and h high at its ridge
      const gable = (w, d, h, m, x, y, z) => {
        const sh = new THREE.Shape();
        sh.moveTo(-d / 2, 0);
        sh.lineTo(d / 2, 0);
        sh.lineTo(0, h);
        sh.lineTo(-d / 2, 0);
        const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false });
        g.rotateY(Math.PI / 2);
        g.translate(-w / 2, 0, 0);
        const o = new THREE.Mesh(g, m);
        o.position.set(x, y, z);
        add(o, true, true);
      };
      // The two slopes of that roof, `over` m wider all round
      const roof = (w, d, h, over, m, x, y, z) => {
        const half = d / 2 + over,
          tilt = Math.atan2(h, d / 2);
        for (const sd of [-1, 1]) {
          const o = mk(
            w + 2 * over,
            0.18,
            half / Math.cos(tilt) + 0.1,
            m,
            x,
            y + h - (half / 2) * Math.tan(tilt) + 0.1,
            z + (sd * half) / 2
          );
          o.rotation.x = sd * tilt;
        }
      };
      // A picture drawn at w x h px, kept in a canvas whose sides are powers of two (others are scaled down when they load)
      const picture = ([w, h], draw) => {
        const [W, H] = [w, h].map(n => 2 ** Math.ceil(Math.log2(n)));
        return api.canvasTex(W, H, c => (c.scale(W / w, H / h), draw(c, w, h)), true);
      };
      // A flat picture on a wall. yaw: the way it faces (0: toward the road, PI / 2: toward the ramp)
      const board = (w, h, x, y, z, yaw, px, draw) => {
        const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: picture(px, draw) }));
        o.position.set(x, y, z);
        o.rotation.y = yaw;
        return add(o, false, true);
      };
      /* Many small things in one mesh, so that they take one draw. box(): w x h x d of colour hex at (x, y, z), turned about y, then x and z; shape():
         any geometry; at(): a frame for the ones that follow (a parked car). done() makes the mesh. */
      const kit = () => {
        const list = [],
          m4 = new THREE.Matrix4(),
          eu = new THREE.Euler(),
          q = new THREE.Quaternion(),
          one = new THREE.Vector3(1, 1, 1),
          p = new THREE.Vector3();
        let frame = null;
        const K = {
          at: (x, y, z, yaw) => (frame = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z)),
          shape(geometry, hex, x, y, z, ry = 0, rx = 0, rz = 0) {
            const g = geometry.index ? geometry.toNonIndexed() : geometry,
              c = lin(hex),
              n = g.attributes.position.count,
              rgb = new Float32Array(n * 3);
            for (let i = 0; i < n; i++) rgb.set([c.r, c.g, c.b], i * 3);
            g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
            g.applyMatrix4(m4.compose(p.set(x, y, z), q.setFromEuler(eu.set(rx, ry, rz, 'YXZ')), one));
            if (frame) g.applyMatrix4(frame);
            list.push(g);
          },
          box: (w, h, d, hex, x, y, z, ry, rx, rz) => K.shape(new THREE.BoxGeometry(w, h, d), hex, x, y, z, ry, rx, rz),
          // from one point to another, w thick
          bar(w, hex, [ax, ay, az], [bx, by, bz]) {
            const l = Math.hypot(bx - ax, by - ay, bz - az);
            K.box(w, w, l, hex, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az), -Math.asin((by - ay) / l));
          },
          done(shadow = true) {
            const g = new THREE.BufferGeometry();
            for (const name of ['position', 'normal', 'color']) {
              const all = new Float32Array(list.reduce((n, h) => n + h.attributes[name].array.length, 0));
              let at = 0;
              for (const h of list) {
                all.set(h.attributes[name].array, at);
                at += h.attributes[name].array.length;
              }
              g.setAttribute(name, new THREE.BufferAttribute(all, 3));
            }
            return add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })), shadow, true);
          }
        };
        return K;
      };

      ground();
      slab();
      paving();
      office();
      storage();
      shop();
      roadside();
      fence();
      pullOff();

      /* The sheet of ground from the edge to the road, finer than the terrain (10 m) and the strip behind the cliff (6 m) can draw it: it follows the
         banks of the ramp, and carries the turf, dirt and gravel. The shoulder rises to the road, which lies 0.35 m over the ground. */
      function ground() {
        const { x0, x1, d1 } = SITE,
          nx = Math.round((x1 - x0) / 0.7),
          nd = 42,
          P = [],
          I = [],
          RGB = [],
          c = new THREE.Color();
        C = Object.fromEntries(Object.entries(HEX).map(([name, hex]) => [name, lin(hex)]));
        for (let i = 0; i <= nx; i++) {
          const x = lerp(x0, x1, i / nx),
            rim = rimZ(x),
            lip = lipAt(x);
          for (let j = 0; j <= nd; j++) {
            const z = lerp(lip, rim + d1, j / nd),
              d = z - rim,
              top = standTop(x, z);
            P.push(x, (top < -1e8 ? gridH(x, z) + 0.04 : d > CREST_D ? top : wallTop(x, z)) + 0.29 * smooth(KERB + 0.6, 24, d), z);
            const [a, b, k] = groundAt(x, Math.max(0, d));
            c.copy(C[a]).lerp(C[b], k).multiplyScalar(0.86 + 0.28 * nz(x, d, 1.7, 5)); // prettier-ignore
            RGB.push(c.r, c.g, c.b);
            if (i < nx && j < nd) {
              const q = i * (nd + 1) + j;
              I.push(q, q + 1, q + nd + 1, q + 1, q + nd + 2, q + nd + 1);
            }
          }
        }
        add(new THREE.Mesh(surface(P, I, RGB), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), false, true);
      }

      /* What holds the ramp up. Its top is lookout.js's; here are the sides and the underside of the slab, the concrete posts at the cliff, and the red
         steel frame that carries its end out over the drop, with the park's banner on the office's side. */
      function slab() {
        const THICK = 0.42,
          rows = []; // [half width, y, z], from the back to the foot
        for (let d = CREST_D; d > 0.01; d -= CREST_D / 22) rows.push([rampHW(ramp.zE + d), earthY(ramp.zE + d) + 0.045, ramp.zE + d]);
        for (let u = 0; u <= APRON + 0.01; u += 0.5) rows.push([ramp.wF, apronY(ramp.zE - u) + 0.045, ramp.zE - u]);
        const P = [],
          quad = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d);
        const low = ([w, y, z], i) => {
          const [, y0, z0] = rows[Math.max(0, i - 1)],
            [, y1, z1] = rows[Math.min(rows.length - 1, i + 1)],
            l = Math.hypot(y1 - y0, z1 - z0);
          return [w, y - (THICK * (z0 - z1)) / l, z - (THICK * (y0 - y1)) / l]; // straight under it, seen across the slab
        };
        for (let i = 0; i + 1 < rows.length; i++) {
          const [a, b] = [rows[i], rows[i + 1]],
            [c, d] = [low(a, i), low(b, i + 1)],
            left = ([w, y, z]) => [-w, y, z];
          quad(a, b, d, c);
          quad(left(b), left(a), left(c), left(d));
          quad(c, d, left(d), left(c));
        }
        const a = rows[rows.length - 1],
          c = low(a, rows.length - 1);
        quad([-a[0], a[1], a[2]], [-c[0], c[1], c[2]], c, a);
        add(new THREE.Mesh(surface(P), mat(0x9a958c, { side: THREE.DoubleSide })), true, true);

        const K = kit(),
          RED = 0x8a3f38,
          under = z => (z > ramp.zE ? earthY(z) : apronY(z)) - THICK - 0.05,
          at = d => ramp.zE + d;
        for (const sx of [-1, 0, 1]) {
          for (const d of [7.4, 3.2]) {
            const x = sx * (rampHW(at(d)) - 0.45),
              foot = wallTop(x, at(d)) - 0.6,
              top = under(at(d)) + 0.1;
            if (top > foot) K.box(0.55, top - foot, 0.55, 0x9a958c, x, (top + foot) / 2, at(d));
          }
        }
        const lines = [-1, -0.36, 0.36, 1].map(k => k * (ramp.wF - 0.5));
        for (const d of [0.8, -2.6, -5.6]) {
          K.box(2 * ramp.wF - 0.4, 0.22, 0.22, RED, 0, under(at(d)) - 0.1, at(d)); // beams across, under the slab
          const y = d > 0 ? wallTop(0, at(d)) + 1.6 : under(at(-5.6)) - (d < -4 ? 2.2 : 0.6);
          if (d < 0) K.box(2 * ramp.wF - 0.8, 0.14, 0.14, RED, 0, y, at(d));
        }
        for (const x of lines) {
          const rock = wallTop(x, at(1)) - 0.3,
            deep = under(at(-5.6)) - 2.2;
          K.bar(0.2, RED, [x, under(at(0.8)), at(0.8)], [x, rock, at(0.8)]);
          K.bar(0.2, RED, [x, under(at(-2.6)), at(-2.6)], [x, deep + 1.6, at(-2.6)]);
          K.bar(0.2, RED, [x, under(at(-5.6)), at(-5.6)], [x, deep, at(-5.6)]);
          K.bar(0.16, RED, [x, under(at(-2.6)) - 0.2, at(-2.6)], [x, rock + 0.8, at(1.2)]);
          K.bar(0.16, RED, [x, deep, at(-5.6)], [x, deep - 1.6, at(1.4)]); // back to the rock face
          K.bar(0.16, RED, [x, deep + 1.6, at(-2.6)], [x, deep - 0.4, at(1.4)]);
          K.bar(0.13, RED, [x, deep, at(-5.6)], [x, rock + 0.2, at(0.9)]);
        }
        K.done();
        // the banner, along the slab's edge below it
        board(3.5, 0.72, -ramp.wF - 0.1, under(at(-1.4)) - 0.6, at(0), -Math.PI / 2, [512, 104], paintSign);
      }

      // Concrete, and paint on the road
      function paving() {
        // A path w m wide through the points [x, d], lift m over the ground
        const path = (pts, w, hex, lift = 0.09, over = -2) => {
          const row = [];
          for (let i = 0; i + 1 < pts.length; i++) {
            const [ax, ad] = pts[i],
              [bx, bd] = pts[i + 1],
              n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bd - ad) / 1.2));
            for (let k = i ? 1 : 0; k <= n; k++) row.push([lerp(ax, bx, k / n), lerp(ad, bd, k / n)]);
          }
          const at = row.map(([x, d]) => ({ x, z: rimZ(x) + d }));
          const mesh = road(
            at.map((p, i) => {
              const a = at[Math.max(0, i - 1)],
                b = at[Math.min(at.length - 1, i + 1)],
                l = Math.hypot(b.x - a.x, b.z - a.z);
              return { ...p, nx: -(b.z - a.z) / l, nz: (b.x - a.x) / l };
            }),
            w,
            mat(hex, { side: THREE.DoubleSide, ...decal(over) }),
            (p, ax, az, bx, bz) =>
              [gridH(ax, az), gridH(bx, bz)].map((y, i) => y + lift + 0.29 * smooth(KERB + 0.6, 24, [az, bz][i] - rimZ([ax, bx][i])))
          );
          delete mesh.userData.road; // (not a road on the map from the air)
        };
        const CONCRETE = 0xbdb8ad;
        path([[-82.6, 24.2], [-82.2, 21], [-80.6, 17.6], [-77.5, 15.4], [-73, 14.6]], 4, CONCRETE); // prettier-ignore
        path(
          [
            [-83.6, 12.4],
            [-73, 13.6],
            [-53.4, 13.6]
          ],
          3.4,
          CONCRETE,
          0.1,
          -3
        ); // the slab in front of the shop's door and the boxes
        path(
          [
            [-54, 15],
            [-41, 15],
            [-37, 13.4],
            [-33.2, 12],
            [-31.6, 10.6]
          ],
          1.3,
          CONCRETE,
          0.11,
          -4
        ); // along the office to the stairs
        path(
          [
            [-42.4, 7.5],
            [-37.4, 7.5]
          ],
          6.4,
          CONCRETE
        ); // under the porch

        // Scenic Hwy's lines: white along both edges, two yellow ones in the middle; and the red strip by the ramp. They lie on the road as lookout.js
        // draws it: straight across between its two edges, from one of its points to the next, 20 m along.
        const line = (from, to, off, w, hex) => {
          const rows = [];
          for (let x = from; x <= to + 0.01; x += 20) {
            const y = [-3.5, 3.5].map(o => gridH(x, roadZ(x) + o) + 0.35),
              at = o => lerp(y[0], y[1], (o + 3.5) / 7) + 0.015;
            rows.push([x, at(off - w / 2), roadZ(x) + off - w / 2, x, at(off + w / 2), roadZ(x) + off + w / 2]);
          }
          const I = [];
          for (let a = 0; a < (rows.length - 1) * 2; a += 2) I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          add(new THREE.Mesh(surface(rows.flat(), I), mat(hex, { side: THREE.DoubleSide, ...decal(-5) })), false, true);
        };
        for (const off of [-3.2, 3.2]) line(-360, 360, off, 0.14, 0xe4e2da);
        for (const off of [-0.17, 0.17]) line(-360, 360, off, 0.13, 0xd9a520);
        path([[-19, 23.45], [15, 23.45]], 1, 0xa9484a, 0.1, -4); // prettier-ignore
      }

      /* The office on the brow: two floors of pale siding under a shingle roof, three small windows high up toward the road over the sign, the porch and
         its stairs toward the ramp, and toward the valley a deck that hangs out over the cliff. */
      function office() {
        const { x0, x1, d0, d1, wall, roof: rh } = OFFICE,
          ox = (x0 + x1) / 2,
          W = x1 - x0,
          D = d1 - d0,
          rim = rimZ(ox),
          oz = rim + (d0 + d1) / 2,
          g0 = Math.max(gridH(x0, rim + d1), gridH(x1, rim + d1), gridH(ox, oz));
        const SIDING = 0xd2cec4,
          LAP = 0xbab6ac,
          TRIM = 0xaeb4ba,
          WOOD = 0x8a6a48,
          GLASS = 0x2a3440,
          siding = mat(SIDING),
          shingles = mat(0x6b625a),
          K = kit();
        mk(W + 0.4, 3, D + 0.4, mat(0x6f6a60), ox, g0 - 1.35, oz); // footing (deep at the front: the lip under it is ragged)
        mk(W, wall, D, siding, ox, g0 + wall / 2 + 0.1, oz);
        gable(W, D, rh, siding, ox, g0 + wall + 0.1, oz);
        roof(W, D, rh, 0.45, shingles, ox, g0 + wall + 0.1, oz);
        // the laps of the siding, corner boards, and the boards under the eaves
        for (let y = 0.6; y < wall; y += 0.51) {
          K.box(W + 0.03, 0.035, 0.03, LAP, ox, g0 + y, oz + D / 2);
          for (const x of [x0, x1]) K.box(0.03, 0.035, D + 0.03, LAP, x, g0 + y, oz);
        }
        for (const x of [x0, x1]) for (const z of [oz - D / 2, oz + D / 2]) K.box(0.16, wall, 0.16, TRIM, x, g0 + wall / 2 + 0.1, z);
        for (const sd of [-1, 1]) K.box(W + 0.9, 0.24, 0.06, TRIM, ox, g0 + wall - 0.28, oz + sd * (D / 2 + 0.44));
        const tilt = Math.atan2(rh, D / 2);
        for (const x of [x0 - 0.45, x1 + 0.45])
          for (const sd of [-1, 1]) K.box(0.06, 0.26, (D / 2 + 0.45) / Math.cos(tilt), TRIM, x, g0 + wall + rh / 2 - 0.12, oz + sd * (D / 4 + 0.2), 0, sd * tilt); // prettier-ignore
        // A window w x h in a wall: along x (the walls toward road and valley) or along z
        const win = (x, y, z, w, h, along) => {
          const [a, b] = along === 'x' ? [w, 0.08] : [0.08, w];
          K.box(a + (along === 'x' ? 0.24 : 0), h + 0.24, b + (along === 'x' ? 0 : 0.24), TRIM, x, y, z);
          mk(a + (along === 'x' ? 0 : 0.03), h, b + (along === 'x' ? 0.03 : 0), mat(GLASS), x, y, z);
        };
        for (const x of [-49.8, -47.45, -45.1]) win(x, g0 + 5.35, oz + D / 2 + 0.02, 1.15, 0.7, 'x');
        for (const x of [-50, -44.9]) for (const y of [1.7, 4.9]) win(x, g0 + y, oz - D / 2 - 0.02, 1.8, 1.4, 'x');
        for (const dz of [-3, 1.5]) win(x0 - 0.02, g0 + 4.9, oz + dz, 0.9, 0.9, 'z');
        win(x0 - 0.02, g0 + wall + 1.1, oz, 0.8, 0.6, 'z');
        K.box(0.5, 0.5, 0.8, 0xe8e6de, x0 - 0.2, g0 + 4.2, oz + 3.4); // the air conditioner

        // Toward the road: the sign, a bench on blue barrels, and the wooden screen round the meters
        const wallZ = oz + D / 2 + 0.05;
        // Where career mode sells (src/ui/setup-shop.js): the posters on this wall over the bench, and the gear under the porch, on a floor at y
        setup.sales = { wall: { z: wallZ, y: g0 }, porch: { rim, y: g0 } };
        setup.walk.fences.push([
          [-41.1, rim + 10.2],
          [-37.6, rim + 10.2]
        ]); // (the table of gear under the porch) // prettier-ignore
        board(5.4, 1.1, -47.45, g0 + 4.1, wallZ, 0, [512, 104], paintSign);
        K.box(6.4, 0.07, 0.36, 0x9c7a55, -46.6, g0 + 0.52, wallZ + 0.35);
        for (const x of [-49, -46.6, -44.2]) K.shape(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 10), 0x2f6fb0, x, g0 + 0.25, wallZ + 0.35);
        for (let i = 0; i < 9; i++) K.box(0.24, 1.75 + 0.08 * (i % 3), 0.05, WOOD, -52.2 + i * 0.26, g0 + 0.85, wallZ + 1.35);
        for (let i = 0; i < 5; i++) for (const x of [-52.3, -50]) K.box(0.05, 1.78, 0.24, WOOD, x, g0 + 0.85, wallZ + 0.15 + i * 0.26);
        K.box(0.7, 0.8, 0.3, 0xb3b7bb, -51.2, g0 + 1.2, wallZ + 0.15);
        addBox(-51.15, wallZ + 0.7, 1.25, 0.72, g0 - 1, g0 + 1.8, 0, 'office');

        // Toward the ramp, beside the porch: the poster, the door under it and the round sign in the gable
        const end = x1 + 0.05,
          front = oz + D / 2 - 1.05;
        board(1.5, 2.2, end + 0.03, g0 + 4.1, front, Math.PI / 2, [192, 280], paintPoster);
        mk(0.08, 2.1, 1, mat(0xdedfe0), end, g0 + 1.15, front);
        const disc = new THREE.Mesh(
          new THREE.CircleGeometry(0.75, 28),
          new THREE.MeshLambertMaterial({ map: picture([160, 160], paintRound) })
        );
        disc.position.set(end + 0.03, g0 + wall + 0.95, oz + 0.6);
        disc.rotation.y = Math.PI / 2;
        add(disc, false, true);

        // The porch: a closed room, then a deck under a roof that slopes down toward the ramp, on posts with the ground open under it
        const { room, end: out, d0: p0, d1: p1, floor, foot, stairs } = PORCH,
          pz = rim + (p0 + p1) / 2,
          pd = p1 - p0,
          fy = g0 + floor;
        mk(room - x1, 2.75, pd, siding, (room + x1) / 2, fy + 1.4, pz);
        for (let y = 0.4; y < 2.7; y += 0.51) {
          for (const sd of [-1, 1]) K.box(room - x1, 0.035, 0.03, LAP, (room + x1) / 2, fy + y, pz + (sd * pd) / 2);
          K.box(0.03, 0.035, pd, LAP, room, fy + y, pz);
        }
        mk(0.08, 2.05, 0.95, mat(0x5d6166), room + 0.02, fy + 1.1, pz + 1.2); // the door onto the deck
        win(room + 0.02, fy + 1.5, pz - 1.6, 1.4, 1, 'z');
        mk(out - x1, 0.18, pd, mat(0x9c7a55), (out + x1) / 2, fy, pz);
        K.box(out - x1, 0.26, 0.08, WOOD, (out + x1) / 2, fy - 0.16, pz + pd / 2);
        K.box(0.08, 0.26, pd, WOOD, out, fy - 0.16, pz);
        const low = 2.35, // the roof over the deck's outer edge
          high = 3.05,
          top = mk(out - x1 + 0.7, 0.14, pd + 0.8, shingles, (out + x1) / 2 + 0.3, fy + (low + high) / 2 + 0.05, pz);
        top.rotation.z = -Math.atan2(high - low, out - x1);
        for (const z of [pz - pd / 2 + 0.1, pz, pz + pd / 2 - 0.1]) {
          K.box(0.14, floor, 0.14, WOOD, out - 0.1, g0 + floor / 2, z);
          K.box(0.12, low, 0.12, WOOD, out - 0.1, fy + low / 2, z);
          K.box(0.14, floor, 0.14, WOOD, room, g0 + floor / 2, z);
        }
        // Rails, with a gap where the stairs begin
        const [s0, s1] = stairs.map(d => rim + d),
          rail = (a, b) => {
            for (const y of [0.12, 1]) K.bar(0.08, WOOD, [a[0], fy + y, a[1]], [b[0], fy + y, b[1]]);
            const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
              n = Math.round(l / 0.16);
            for (let i = 1; i < n; i++) K.box(0.045, 0.9, 0.045, WOOD, lerp(a[0], b[0], i / n), fy + 0.55, lerp(a[1], b[1], i / n));
          };
        rail([room, rim + p1], [out, rim + p1]);
        rail([out, rim + p0], [out, s0]);
        rail([room, rim + p0], [out, rim + p0]);
        // The stairs, along the porch's road side, down toward the ramp
        const steps = 15,
          g1 = gridH(foot, (s0 + s1) / 2),
          mid = (s0 + s1) / 2;
        for (let i = 0; i < steps; i++) {
          const t = (i + 0.5) / steps;
          K.box((foot - out) / steps + 0.06, 0.05, s1 - s0, 0x9c7a55, lerp(out, foot, t), lerp(fy, g1 + 0.1, t), mid);
        }
        for (const z of [s0, s1]) {
          K.bar(0.16, WOOD, [out, fy - 0.12, z], [foot, g1 + 0.02, z]);
          for (const y of [0.55, 0.95]) K.bar(0.08, WOOD, [out, fy + y, z], [foot, g1 + y + 0.06, z]);
          for (const t of [0, 0.5, 1]) K.box(0.1, 1.05, 0.1, WOOD, lerp(out, foot, t), lerp(fy, g1, t) + 0.5, z);
        }

        // Toward the valley: the deck over the drop, on struts back to the wall
        const DW = 5,
          DD = 3.4,
          dy = g0 + 3.55,
          vz = oz - D / 2 - DD / 2;
        mk(DW, 0.2, DD, mat(0x9c7a55), ox, dy, vz);
        for (const sx of [-1, 1]) {
          K.bar(0.18, WOOD, [ox + sx * (DW / 2 - 0.2), dy - 0.1, vz - DD / 2 + 0.3], [ox + sx * (DW / 2 - 0.2), dy - 3, oz - D / 2]);
          K.box(0.1, 0.1, DD, WOOD, ox + (sx * DW) / 2, dy + 1.05, vz);
          for (let i = 1; i < 14; i++) K.box(0.05, 1, 0.05, WOOD, ox + (sx * DW) / 2, dy + 0.55, vz - DD / 2 + (i * DD) / 14);
        }
        K.box(DW, 0.1, 0.1, WOOD, ox, dy + 1.05, vz - DD / 2);
        for (let i = 0; i <= 20; i++) K.box(0.05, 1, 0.05, WOOD, ox - DW / 2 + (i * DW) / 20, dy + 0.55, vz - DD / 2);
        mk(0.95, 2.05, 0.08, mat(0x5d6166), ox, dy + 1.15, oz - D / 2 - 0.03);
        K.done();

        addBox(ox, oz, W / 2 + 0.2, D / 2 + 0.2, g0 - 2, g0 + wall + rh, 0, 'office');
        addBox(ox, vz, DW / 2, DD / 2, dy - 0.5, dy + 1.1, 0, 'office');
        addBox((x1 + out) / 2, pz, (out - x1) / 2, pd / 2, fy - 0.3, fy + high, 0, 'office');
        for (let i = 0; i < 3; i++) {
          const a = lerp(out, foot, i / 3),
            b = lerp(out, foot, (i + 1) / 3);
          addBox((a + b) / 2, mid, (b - a) / 2, (s1 - s0) / 2, g0 - 1, lerp(fy, g1, i / 3) + 1, 0, 'office');
        }
      }

      // A hang glider seen from in front, for the signs: w px wide about (x, y)
      function paintGlider(c, x, y, w, sail, trim) {
        c.fillStyle = sail;
        c.beginPath();
        c.moveTo(x - w / 2, y + w * 0.1);
        c.lineTo(x, y - w * 0.12);
        c.lineTo(x + w / 2, y + w * 0.1);
        c.lineTo(x + w * 0.12, y + w * 0.03);
        c.lineTo(x, y + w * 0.06);
        c.lineTo(x - w * 0.12, y + w * 0.03);
        c.fill();
        c.strokeStyle = trim;
        c.lineWidth = Math.max(1.5, w * 0.018);
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x - w * 0.09, y + w * 0.2);
        c.lineTo(x + w * 0.09, y + w * 0.2);
        c.lineTo(x, y);
        c.stroke();
      }
      function paintSign(c, w, h) {
        c.fillStyle = '#e9f1f5';
        c.fillRect(0, 0, w, h);
        paintGlider(c, 58, 44, 96, '#2f7fb8', '#2f7fb8');
        c.fillStyle = '#2f7fb8';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = 'italic 700 58px "Arial Black", Impact, sans-serif';
        c.fillText('WATCHOUT', w / 2 + 54, h * 0.36, 380);
        c.fillStyle = '#c8604c';
        c.font = '700 27px Arial, sans-serif';
        c.fillText('FLIGHT PARK', w / 2 + 54, h * 0.8, 380);
      }
      function paintPoster(c, w, h) {
        const sky = c.createLinearGradient(0, 0, 0, h);
        for (const [at, col] of [
          [0, '#3a57b0'],
          [0.35, '#e8794a'],
          [0.62, '#ffd257'],
          [0.63, '#2f7d74'],
          [1, '#1f4c70']
        ])
          sky.addColorStop(at, col);
        c.fillStyle = sky;
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#fff2b0';
        c.beginPath();
        c.arc(w * 0.5, h * 0.52, w * 0.17, 0, 7);
        c.fill();
        paintGlider(c, w / 2, h * 0.34, w * 0.78, '#5a2a78', '#2a1838');
        c.fillStyle = '#ffffff';
        c.font = '700 24px "Arial Black", Impact, sans-serif';
        c.textAlign = 'center';
        c.fillText('LEARN TO FLY', w / 2, h * 0.88, w * 0.88);
        c.strokeStyle = '#26305c';
        c.lineWidth = 10;
        c.strokeRect(0, 0, w, h);
      }
      function paintRound(c, w, h) {
        c.fillStyle = '#4f9fb5';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#3f7a45';
        c.fillRect(0, h * 0.64, w, h);
        paintGlider(c, w / 2, h * 0.42, w * 0.7, '#f2d24a', '#27404a');
        c.strokeStyle = '#27404a';
        c.lineWidth = 9;
        c.beginPath();
        c.arc(w / 2, h / 2, w / 2 - 5, 0, 7);
        c.stroke();
      }

      // The storage boxes: the bodies, and in one mesh each all their ribs and what you see through the open doors, so that they take few draws.
      function storage() {
        const ribbed = kit(),
          inside = kit(),
          m4 = new THREE.Matrix4(),
          frame = 0.07; // m: the edge of the front wall round the doors
        BOXES.forEach(({ color, ribs }, i) => {
          const at = setup.boxes[i],
            y = gridH(at.x, at.z) + 0.05,
            middle = new THREE.Vector3(at.x, y + BOX.high / 2, at.z),
            place = (o, x, dy, z) => {
              o.position.set(x, dy, z).applyMatrix4(m4.makeRotationY(at.yaw)).add(middle);
              o.rotation.y = at.yaw;
              return o;
            };
          const body = new THREE.Mesh(new THREE.BoxGeometry(BOX.wide, BOX.high, BOX.long), mat(color));
          add(place(body, 0, 0, 0), true, true);
          addBox(at.x, at.z, BOX.wide / 2, BOX.long / 2, y - 1, y + BOX.high, at.yaw, 'container');
          for (const K of [ribbed, inside]) K.at(middle.x, middle.y, middle.z, at.yaw);
          for (let z = 0.35; z < BOX.long; z += 0.6) ribbed.box(BOX.wide + 0.06, BOX.high - 0.3, 0.1, ribs, 0, 0, z - BOX.long / 2);
          const front = -BOX.long / 2;
          inside.box(BOX.wide - 2 * frame, BOX.high - 2 * frame, 0.02, 0x0d0f12, 0, 0, front - 0.01);
          // the doors: each leaf is built from its hinge, so that turning it opens it
          const leaf = BOX.wide / 2 - frame - 0.01;
          at.doors = [-1, 1].map(sd => {
            const g = new THREE.BoxGeometry(leaf, BOX.high - 2 * frame, 0.05).translate((-sd * leaf) / 2, 0, 0),
              door = place(new THREE.Mesh(g, mat(ribs)), sd * (BOX.wide / 2 - frame), 0, front - 0.05);
            door.userData.shut = at.yaw;
            door.userData.side = sd;
            return add(door, true, true);
          });
        });
        ribbed.done();
        inside.done(false);
      }

      /* The shop: a metal building with blue trim, its gable end with the roll-up door toward the boxes. A click on it opens the workshop
         (src/ui/glider-boxes.js). */
      function shop() {
        const { x: sx, z: sz } = setup.shop,
          { size, wall, roof: rh } = SHOP,
          [W, D] = size,
          gy = Math.max(...[-1, 1].flatMap(a => [-1, 1].map(b => gridH(sx + (a * W) / 2, sz + (b * D) / 2)))),
          metal = mat(0xb9bcbf),
          BLUE = 0x3f5f8c,
          K = kit(),
          end = sx + W / 2;
        mk(W + 0.3, 1.8, D + 0.3, mat(0x9a958c), sx, gy - 0.55, sz);
        mk(W, wall, D, metal, sx, gy + wall / 2, sz);
        gable(W, D, rh, metal, sx, gy + wall, sz);
        roof(W, D, rh, 0.3, mat(0x9aa0a6), sx, gy + wall, sz);
        for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) K.box(0.24, wall, 0.24, BLUE, sx + x, gy + wall / 2, sz + z);
        const tilt = Math.atan2(rh, D / 2);
        for (const sd of [-1, 1]) {
          K.box(W + 0.7, 0.24, 0.12, BLUE, sx, gy + wall - 0.08, sz + sd * (D / 2 + 0.32));
          K.box(0.1, 0.26, (D / 2 + 0.3) / Math.cos(tilt), BLUE, end + 0.32, gy + wall + rh / 2, sz + sd * (D / 4 + 0.1), 0, sd * tilt);
        }
        for (const x of [-9, -3, 3, 9]) {
          K.box(1.15, 1.15, 0.06, 0x6d7378, sx + x, gy + 2.6, sz + D / 2 + 0.01);
          mk(0.95, 0.95, 0.06, mat(0x2a3440), sx + x, gy + 2.6, sz + D / 2 + 0.03);
        }
        for (const x of [-7, 1]) mk(4.2, 3.8, 0.1, mat(0xdedfe0), sx + x, gy + 1.9, sz - D / 2 - 0.03); // two more doors, toward the valley
        // The gable end: the door half up, dark behind it, a small door beside it, and the sign
        const door = sz - 0.6;
        K.box(0.1, 4.1, 4.9, 0x6d7378, end + 0.01, gy + 2.02, door);
        K.box(0.1, 2, 4.5, 0x15181b, end + 0.04, gy + 1, door);
        mk(0.1, 1.9, 4.5, mat(0xdedfe0), end + 0.05, gy + 2.95, door);
        mk(0.1, 2.1, 0.95, mat(0xe8e6de), end + 0.03, gy + 1.05, sz - 4.4);
        K.box(1, 0.9, 1.5, 0x8e5a48, end + 0.6, gy + 0.45, sz - 5.2); // a bin
        K.done();
        board(5, 0.95, end + 0.08, gy + 4.75, door, Math.PI / 2, [512, 96], (c, w, h) => {
          c.fillStyle = '#14211f';
          c.fillRect(0, 0, w, h);
          c.strokeStyle = '#c9a25a';
          c.lineWidth = 6;
          c.strokeRect(8, 8, w - 16, h - 16);
          c.fillStyle = '#efe6cf';
          c.font = '700 60px Impact, "Arial Black", sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText('WORKSHOP', w / 2, h / 2 + 3);
        });
        addBox(sx, sz, W / 2, D / 2, gy - 2, gy + wall + rh, 0, 'shop');
      }

      // A parked car, 4.6 m long, standing along `yaw` (0: along the road). kind: 'suv', 'wagon' (with a rack and a glider on it) or 'sedan'
      function car(K, x, d, yaw, hex, kind) {
        const z = rimZ(x) + d,
          lift = 0.29 * smooth(KERB + 0.6, 24, d) + 0.05,
          tall = { suv: 0.82, wagon: 0.68, sedan: 0.6 }[kind],
          [back, front] = { suv: [-2.1, 1], wagon: [-2.05, 0.8], sedan: [-1.55, 0.75] }[kind],
          foot = kind === 'suv' ? 0.36 : 0.28;
        K.at(x, gridH(x, z) + lift, z, yaw);
        // a box whose top is shorter by `a` at the back and `b` at the front, and narrower by `s` at each side
        const taper = (x0, x1, y0, y1, half, a, b, s, colour) => {
          const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, 2 * half),
            P = g.attributes.position;
          for (let i = 0; i < P.count; i++)
            if (P.getY(i) > 0) P.setXYZ(i, P.getX(i) + (P.getX(i) < 0 ? a : -b), P.getY(i), P.getZ(i) - Math.sign(P.getZ(i)) * s);
          const h = g.toNonIndexed();
          h.computeVertexNormals();
          K.shape(h, colour, (x0 + x1) / 2, (y0 + y1) / 2, 0);
        };
        const waist = foot + 0.66;
        taper(-2.3, 2.3, foot, foot + 0.4, 0.92, -0.02, -0.02, -0.01, hex);
        taper(-2.3, 2.3, foot + 0.4, waist, 0.92, 0.06, 0.25, 0.05, hex);
        taper(back, front + 0.35, waist, waist + tall - 0.08, 0.84, kind === 'sedan' ? 0.6 : 0.22, 0.85, 0.13, 0x1a2026); // the windows
        taper(back + (kind === 'sedan' ? 0.55 : 0.2), front - 0.42, waist + tall - 0.08, waist + tall, 0.71, 0.08, 0.1, 0.05, hex);
        for (const px of [back + (kind === 'sedan' ? 1.15 : 0.95), front - 0.95]) for (const s of [-1, 1]) K.box(0.09, tall, 0.05, hex, px, waist + tall / 2 - 0.04, s * 0.775, 0, s * -0.17); // prettier-ignore
        for (const px of [-1.4, 1.42])
          for (const s of [-1, 1]) {
            K.shape(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 14), 0x17181a, px, 0.34, s * 0.83, 0, Math.PI / 2);
            K.shape(new THREE.CylinderGeometry(0.2, 0.2, 0.24, 10), 0xa9adb0, px, 0.34, s * 0.83, 0, Math.PI / 2);
          }
        for (const s of [-0.7, 0.7]) {
          K.box(0.05, 0.16, 0.34, 0xb82a24, -2.3, foot + 0.48, s);
          K.box(0.05, 0.14, 0.36, 0xeef0ea, 2.29, foot + 0.38, s);
        }
        if (kind === 'wagon') {
          for (const px of [-1.1, 0.2]) K.box(0.06, 0.16, 1.4, 0x17181a, px, waist + tall + 0.08, 0);
          K.shape(new THREE.CylinderGeometry(0.13, 0.1, 5.6, 8), 0x3f5f8c, -0.3, waist + tall + 0.28, 0.3, 0, 0, Math.PI / 2); // a glider in its bag
          K.shape(new THREE.CylinderGeometry(0.12, 0.09, 5.4, 8), 0xa8695c, -0.35, waist + tall + 0.27, -0.25, 0, 0, Math.PI / 2);
        }
        addBox(x, z, 2.3, 0.95, gridH(x, z) - 1, gridH(x, z) + lift + waist + tall, yaw, 'car');
        K.at(0, 0, 0, 0);
      }

      // Kerb, bricks, parked cars, power poles with their wires, and what lies about the parking lot
      function roadside() {
        const K = kit();
        for (let x = -76; x < -20; x += 2) {
          const [a, b] = [x, x + 2].map(at => [at, G(at, KERB) + 0.1, rimZ(at) + KERB]);
          K.bar(0.26, 0xbdb8ad, a, b);
        }
        for (let i = 0; i < 9; i++) K.box(0.42, 0.2, 0.22, i % 3 ? 0xa84a40 : 0xb56a5c, -16 + i * 2.4, G(-16 + i * 2.4, 21.5) + 0.12, rimZ(0) + 21.5 + 0.12 * (i % 2), 0.4 * Math.sin(i * 2.3)); // prettier-ignore
        car(K, -11.5, 22.6, 0, 0x2b3540, 'suv');
        car(K, -46.5, 22.5, Math.PI, 0xe8eaea, 'wagon');
        car(K, -92, 22.6, Math.PI, 0x222326, 'suv');
        if (SW.FEAT.vanHome) {
          const { x, z, yaw, half, high } = setup.van,
            van = SW.vanBody(),
            y = gridH(x, z) + 0.29 * smooth(KERB + 0.6, 24, z - rimZ(x) - half[1]) + 0.03; // (its wheels on the valley side stand on the ground, those by the road a little in it)
          Object.assign(setup.van, { y, body: van }); // (ui/van-home.js: you go in there)
          van.position.set(x, y, z);
          van.rotation.y = yaw;
          add(van);
          addBox(x, z, half[0], half[1], y - 1, y + high, yaw, 'car');
        }
        car(K, -124, 11, 1.2, 0x9a9ea3, 'sedan');
        car(K, -138, 11.5, 1.75, 0x34503a, 'wagon');
        // the gas tank behind the shop, and boulders at the edge of the lot
        const tank = [-112.4, 13.5];
        K.shape(
          new THREE.CylinderGeometry(0.55, 0.55, 3, 14),
          0xe2e2dc,
          tank[0],
          G(...tank) + 0.95,
          rimZ(tank[0]) + tank[1],
          0,
          Math.PI / 2
        );
        for (const o of [-1, 1]) K.box(0.8, 0.5, 0.25, 0x9a958c, tank[0], G(...tank) + 0.25, rimZ(tank[0]) + tank[1] + o);
        for (const [x, d, r] of [[-143, 9.2, 1.1], [-141, 8.6, 0.7], [-131, 8.8, 0.8], [-119.5, 9, 0.6]]) K.shape(new THREE.IcosahedronGeometry(r, 1).scale(1.3, 0.75, 1), 0x8d8474, x, G(x, d) + r * 0.35, rimZ(x) + d, x); // prettier-ignore

        // Poles along the near side of the road, wires from top to top, one down to the shop and one to the office
        const TALL = 9.5,
          WIRE = 0x23262a,
          poles = [
            [-84.9, 21.6],
            [-116, 21.4],
            [-152, 21.8],
            [-190, 21.5]
          ].map(([x, d]) => ({ x, z: rimZ(x) + d, y: G(x, d) }));
        const wire = (a, b, sag) => {
          const n = 10;
          let was = a;
          for (let i = 1; i <= n; i++) {
            const t = i / n,
              p = a.map((v, k) => lerp(v, b[k], t) - (k === 1 ? 4 * sag * t * (1 - t) : 0));
            K.bar(0.035, WIRE, was, p);
            was = p;
          }
        };
        poles.forEach((p, i) => {
          K.shape(new THREE.CylinderGeometry(0.11, 0.16, TALL + 0.6, 8), 0x6b5a48, p.x, p.y + TALL / 2 - 0.3, p.z);
          K.box(0.1, 0.12, 2, 0x6b5a48, p.x, p.y + TALL - 0.5, p.z);
          addBox(p.x, p.z, 0.2, 0.2, p.y - 1, p.y + TALL, 0, 'pole');
          const next = poles[i + 1];
          if (next)
            for (const o of [-0.85, 0, 0.85]) wire([p.x, p.y + TALL - 0.4, p.z + o], [next.x, next.y + TALL - 0.4, next.z + o], 0.9);
        });
        const [first] = poles;
        K.shape(new THREE.CylinderGeometry(0.22, 0.22, 0.75, 10), 0x9aa0a6, first.x + 0.32, first.y + 7.9, first.z); // a transformer
        wire([first.x, first.y + 7.4, first.z], [OFFICE.x0, G(-52, 12) + OFFICE.wall - 0.2, rimZ(-52) + 11], 0.9);
        wire([first.x, first.y + 7.4, first.z], [setup.shop.x + 12, G(-87, 15) + SHOP.wall - 0.3, setup.shop.z + 5], 0.15);
        K.done();
      }

      // A low rail fence along the brow from the office to the ramp; posts every 2.5 m, two rails. The park's sign hangs at the ramp's end.
      function fence() {
        const K = kit(),
          posts = [];
        FENCE.slice(1).forEach(([x1, d1], i) => {
          const [x0, d0] = FENCE[i],
            n = Math.round(Math.hypot(x1 - x0, d1 - d0) / 2.5);
          for (let k = i ? 1 : 0; k <= n; k++) {
            const x = lerp(x0, x1, k / n),
              d = lerp(d0, d1, k / n);
            posts.push([x, G(x, d), rimZ(x) + d]);
          }
        });
        posts.forEach(([x, y, z], i) => {
          K.box(0.13, 1.25, 0.13, 0x6e5236, x, y + 0.45, z);
          if (i)
            for (const up of [0.5, 0.95]) K.bar(0.09, 0x8a6a48, [posts[i - 1][0], posts[i - 1][1] + up, posts[i - 1][2]], [x, y + up, z]);
        });
        K.done();
        const [x, y, z] = posts[Math.round((FENCE[1][0] - FENCE[0][0]) / 2.5)];
        board(1.2, 0.7, x - 0.75, y + 0.72, z + 0.09, 0, [192, 112], (c, w, h) => {
          c.fillStyle = '#e9f1f5';
          c.fillRect(0, 0, w, h);
          paintGlider(c, w / 2, 34, 110, '#2f7fb8', '#2f7fb8');
          c.fillStyle = '#c8604c';
          c.font = '700 24px Arial, sans-serif';
          c.textAlign = 'center';
          c.fillText('WATCHOUT', w / 2, 98, w * 0.86);
        });
      }

      // Across the road: a gravel pull-off with two old sheds at the edge of the woods
      function pullOff() {
        const { x0, x1, d0, d1 } = PULLOFF,
          P = [],
          I = [],
          nx = 20,
          nd = 6;
        for (let i = 0; i <= nx; i++)
          for (let j = 0; j <= nd; j++) {
            const x = lerp(x0, x1, i / nx),
              round = 1 - ((2 * i) / nx - 1) ** 4, // (it narrows to the road at both ends)
              d = lerp(d0 - 0.3, lerp(d0, d1 - 3, round) + 0.5 * vnoise(x * 0.5, 3), j / nd);
            P.push(x, G(x, d) + 0.08 + 0.27 * smooth(d0 + 2, d0, d), rimZ(x) + d);
            if (i < nx && j < nd) {
              const q = i * (nd + 1) + j;
              I.push(q, q + 1, q + nd + 1, q + 1, q + nd + 2, q + nd + 1);
            }
          }
        add(new THREE.Mesh(surface(P, I), mat(0x8f8672, { side: THREE.DoubleSide, ...decal(-2) })), false, true);
        const K = kit();
        for (const [x, d, hex, w] of [
          [-73.5, d1 - 0.5, 0xa9adab, 5.2],
          [-66.5, d1 - 0.9, 0x8c4038, 3.4]
        ]) {
          const z = rimZ(x) + d,
            y = G(x, d);
          mk(w, 2.5, 2.9, mat(hex), x, y + 1.55, z);
          gable(w, 2.9, 0.8, mat(hex), x, y + 2.8, z);
          roof(w, 2.9, 0.8, 0.2, mat(0x6b625a), x, y + 2.8, z);
          K.box(0.85, 1.9, 0.06, 0xe8e6de, x + 0.6, y + 1.35, z - 1.46);
          K.box(0.7, 0.7, 0.06, 0x1a2026, x - 0.8, y + 1.8, z - 1.46);
          K.box(1.3, 0.3, 0.7, 0x8a6a48, x + 0.6, y + 0.15, z - 1.8);
          addBox(x, z, w / 2, 1.45, y - 1, y + 3.6, 0, 'shed');
        }
        for (const [x, d, r] of [[-54, d1 - 3.5, 0.8], [-51.6, d1 - 4, 0.5]]) K.shape(new THREE.IcosahedronGeometry(r, 1).scale(1.4, 0.7, 1), 0x8d8474, x, G(x, d) + r * 0.3, rimZ(x) + d, d); // prettier-ignore
        K.done();
      }
    }
    return { x0: SITE.x0, x1: SITE.x1, setup, trees, bare, clearing, build };
  };
})();
