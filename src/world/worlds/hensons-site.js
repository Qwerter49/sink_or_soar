/* Henson's Gap: what people have built round the landing field, and the small things both ends of the site use. The windsocks, the streamers, the two
   breakdown areas with their cars, the power lines, the fences and the neighbour's bowl across Davis Loop. The launch is hensons-launch.js.
   Laid out from the site guide and the maps of the Tennessee Tree Toppers (tennesseetreetoppers.org, Henson Gap Radial Ramp), on the scanned ground.
   The big power line is only in the guide's words, so its course is a guess.
   Nothing here draws a random number, so a change does not move the woods, houses and clouds that the seed places.

   Places are world metres (x along the ridge to the north-east, -z out over the valley). SW.hensonsSite(env) gives hensons.js everything that
   SW.hensonsLaunch gives, and:
     BOWL, TOWER    where they are: { x, z }
     clear(x, z)    no wild trees: the launch's, the parked cars and the cut under the power line
     build(api, parts)
   env: rimZ, PADY, RZ0, the DAVIS and HGR paths, and the landing field: LZC, main (its strip's ends), edge { len, at(s, n) }: the place s m along
   the tree row and n m into the field.
   Uses: util/util.js, world/worlds/site-parts.js (PARTS.builder), world/worlds/hensons-launch.js, sim/wind.js, THREE (three.js r128, loaded from
     index.html).
   Used by: world/worlds/hensons.js.
*/
(function () {
  'use strict';
  const { lerp, smooth, clamp } = SW.util;

  SW.hensonsSite = ({ rimZ, PADY, RZ0, DAVIS, HGR, LZC, main, edge }) => {
    const TOP = SW.hensonsLaunch({ rimZ, PADY, RZ0 }),
      BOWL = { x: 58, z: -2045 };
    // The power line crosses past the upper strip's north-west end: from one end to the other, a tower every SPAN m
    const LINE = (() => {
        const p = edge.at(-55, 0),
          q = edge.at(-55, 1),
          ux = q.x - p.x,
          uz = q.z - p.z;
        return t => ({ x: p.x + ux * t, z: p.z + uz * t });
      })(),
      SPAN = 290,
      TOWERS = [-3, -2, -1, 0, 1, 2, 3].map(i => LINE(i * SPAN - 115)),
      TOWER = TOWERS[3];
    const lineDist = (x, z) => {
      const a = TOWERS[0],
        b = TOWERS[TOWERS.length - 1],
        dx = b.x - a.x,
        dz = b.z - a.z,
        t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
      return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    };

    // The point of a path that passes nearest to x (or z), `off` m to its left (+) or right (-)
    const beside = (path, key, value, off) => {
      let best = null;
      for (let s = 0; s <= path.length; s += 1) {
        const p = path.atS(s);
        if (!best || Math.abs(p[key] - value) < Math.abs(best[key] - value)) best = p;
      }
      return { x: best.x - best.tz * off, z: best.z + best.tx * off, yaw: Math.atan2(-best.tz, best.tx) };
    };
    const sideOf = (path, x, z) => {
      let best = null;
      for (let s = 0; s <= path.length; s += 2) {
        const p = path.atS(s),
          d = Math.hypot(p.x - x, p.z - z);
        if (!best || d < best.d) best = { d, k: (x - p.x) * -p.tz + (z - p.z) * p.tx };
      }
      return Math.sign(best.k) || 1;
    };
    const FIELD_SIDE = sideOf(HGR, LZC.x, LZC.z),
      ACROSS = -sideOf(DAVIS, LZC.x, LZC.z);

    // Where cars stand among trees: [x from, to, z from, to]
    const CLEARED = [
      [304, 392, -1855, -1821],
      [634, 710, -2237, -2143]
    ];
    const clear = (x, z) =>
      z > -200
        ? TOP.clear(x, z)
        : CLEARED.some(([a, b, c, d]) => x > a && x < b && z > c && z < d) || (z < -1875 && z > -3175 && lineDist(x, z) < 15);

    function build(api, parts) {
      const { THREE, lin, add, addBox, addCable, gridH } = api,
        { mat, kit, carBody, windsock } = parts;
      const pole = mat(0xb9b5ad),
        sails = kit(); // the cloth of the parked gliders: light comes through it

      // Both sides of flat triangles, each [a, b, c] with corners [x, y, z]: sails
      const cloth = tris => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flatMap(([a, b, c]) => [a, b, c, a, c, b]).flat(), 3));
        g.computeVertexNormals();
        return g;
      };
      /* A hang glider tied down with its nose to the ground, looking along yaw (0: out over the valley): the leading edge in one colour, the sail
         behind it in another */
      function tiedDown(K, x, z, yaw, front, sail) {
        const y = gridH(x, z),
          nose = [0, 0.3, -2.3],
          keel = [0, 2.25, 1.7],
          top = [0, 1.35, -0.2];
        for (const k of [K, sails]) k.at(x, y, z, yaw);
        for (const s of [-1, 1]) {
          const tip = [s * 4.9, 1.45, 1.2],
            rear = [s * 4.75, 1.5, 1.75],
            mid = [s * 2.3, 2.05, 1.25],
            in0 = [0, 0.75, -1.45],
            in1 = [s * 4.4, 1.48, 1.3];
          sails.shape(cloth([[nose, tip, in1], [nose, in1, in0]]), front, 0, 0, 0); // prettier-ignore
          sails.shape(cloth([[in0, in1, rear], [in0, rear, mid], [in0, mid, keel]]), sail, 0, 0, 0); // prettier-ignore
          K.bar(0.05, 0x2a2c30, [nose[0], nose[1] - 0.05, nose[2]], [tip[0], tip[1] - 0.05, tip[2]]);
          K.bar(0.045, 0xb8bcc0, top, [s * 0.75, 0.04, -0.15]);
          K.bar(0.025, 0x8a8d90, tip, [s * 4.9, 0, 1.6]); // the tie-down
        }
        K.bar(0.045, 0xb8bcc0, [-0.75, 0.04, -0.15], [0.75, 0.04, -0.15]);
        K.bar(0.05, 0x2a2c30, nose, keel);
        K.bar(0.035, 0xb8bcc0, [0, 1.4, -0.2], [0, 2.4, -0.55]);
        addBox(x, z, 4.2, 1.5, y - 1, y + 1.9, yaw, 'glider');
        K.at(0, 0, 0, 0);
      }
      // A glider in its bag, lying on the ground
      const bag = (K, x, z, yaw, hex) =>
        K.shape(new THREE.CylinderGeometry(0.17, 0.12, 5.6, 8), hex, x, gridH(x, z) + 0.17, z, yaw, 0, Math.PI / 2);
      const car = (K, p, hex, kind, turn = 0) => {
        const y = gridH(p.x, p.z),
          yaw = p.yaw + turn;
        K.at(p.x, y + 0.05, p.z, yaw);
        addBox(p.x, p.z, 2.3, 0.95, y - 1, y + carBody(K, hex, kind), yaw, 'car');
        K.at(0, 0, 0, 0);
      };
      /* A fence along corners [x, z]: a post every `every` m, `strands` up the posts (m over the ground), each `thick` m. Solid in pieces of a few
         posts, so that its box follows the ground. */
      function fence(K, corners, { every = 2.6, tall = 1.2, strands, thick, wood, wire, solid = 3 }) {
        for (let i = 1; i < corners.length; i++) {
          const [ax, az] = corners[i - 1],
            [bx, bz] = corners[i],
            L = Math.hypot(bx - ax, bz - az),
            n = Math.max(1, Math.round(L / every)),
            at = k => {
              const x = ax + ((bx - ax) * k) / n,
                z = az + ((bz - az) * k) / n;
              return [x, gridH(x, z), z];
            };
          for (let k = 0; k < n; k++) {
            const a = at(k),
              b = at(k + 1);
            K.box(0.11, tall + 0.3, 0.11, wood, a[0], a[1] + tall / 2 - 0.1, a[2]);
            for (const up of strands) K.bar(thick, wire, [a[0], a[1] + up, a[2]], [b[0], b[1] + up, b[2]]);
          }
          for (let k = 0; k < n; k += solid) {
            const a = at(k),
              b = at(Math.min(n, k + solid));
            addBox(
              (a[0] + b[0]) / 2,
              (a[2] + b[2]) / 2,
              Math.hypot(b[0] - a[0], b[2] - a[2]) / 2,
              0.08,
              Math.min(a[1], b[1]) - 0.5,
              (a[1] + b[1]) / 2 + tall,
              Math.atan2(-(b[2] - a[2]), b[0] - a[0]),
              'fence'
            );
          }
        }
      }
      const BARBED = { every: 4, tall: 1.15, strands: [0.4, 0.75, 1.1], thick: 0.03, wood: 0x6b6152, wire: 0x55585a, solid: 2 };
      // A sign on two posts, readable from both sides. yaw 0: faces +z
      function sign(K, x, z, yaw, lines, w = 1.5) {
        const y = gridH(x, z),
          h = 0.3 + 0.26 * lines.length,
          c = Math.cos(yaw),
          s = Math.sin(yaw);
        for (const o of [-1, 1]) K.box(0.09, 1.9, 0.09, 0x6e5236, x + (o * c * w) / 2, y + 0.75, z - (o * s * w) / 2);
        const map = api.canvasTex(
          256,
          128,
          (g, W, H) => {
            g.fillStyle = '#f1ede0';
            g.fillRect(0, 0, W, H);
            g.strokeStyle = '#3f5b36';
            g.lineWidth = 8;
            g.strokeRect(4, 4, W - 8, H - 8);
            g.fillStyle = '#2c3a28';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.font = `700 ${lines.length > 2 ? 27 : 34}px Arial, sans-serif`;
            lines.forEach((t, i) =>
              g.fillText(t, W / 2, (H * (i + 0.5 + 0.12 * (1 - (2 * i) / Math.max(1, lines.length - 1)))) / lines.length, W - 28)
            );
          },
          true
        );
        const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map }));
        o.position.set(x + s * 0.06, y + 1.65 - h / 2 + 0.1, z + c * 0.06);
        o.rotation.y = yaw;
        add(o, false, true);
        K.box(w + 0.04, h + 0.04, 0.05, 0x55603f, x, y + 1.65 - h / 2 + 0.1, z, yaw);
      }

      TOP.build(api, parts, { tiedDown, cloth, car, sign });
      field();
      lines();
      sails.done().material.emissive.set(0x3a3a36);

      /* ---------- The landing field ---------- */
      function field() {
        const K = kit(),
          at = (s, n) => {
            const p = edge.at(s, n);
            return [p.x, p.z];
          };
        // The big windsock by the bend of Davis Loop, and a small one toward the far end
        windsock(...at(edge.len * 0.9, 45), pole, 1.25);
        windsock(...at(edge.len * 0.12, 60), pole, 0.6);
        streamers(K, [
          at(edge.len * 0.18, 30),
          at(edge.len * 0.74, 34),
          [main[0][0] - 20, main[0][1] + 26],
          [main[1][0] + 60, main[1][1] - 46]
        ]);
        // Upper breakdown area, along Davis Loop past the end of the strip
        const up = at(edge.len * 0.1, 9);
        tiedDown(K, ...up, -0.4, 0xe0a52c, 0xf4f2ea);
        bag(K, ...at(edge.len * 0.05, 7), 1.2, 0x3f5f8c);
        bag(K, ...at(edge.len * 0.05, 8.2), 1.25, 0xa8695c);
        // Lower breakdown area, in the corner by Henson Gap Road: the drive, its sign, cars just inside it, gliders being packed
        const drive = beside(HGR, 'z', -2180, 26 * FIELD_SIDE),
          into = (a, b) => ({ x: drive.x + a * Math.cos(drive.yaw) + b * Math.sin(drive.yaw), z: drive.z - a * Math.sin(drive.yaw) + b * Math.cos(drive.yaw), yaw: drive.yaw }); // prettier-ignore
        car(K, into(-7, 0), 0x2f4d6e, 'wagon');
        car(K, into(0, 0.4), 0xc9c5ba, 'suv');
        car(K, into(7, 0), 0x7a2c28, 'wagon', Math.PI);
        const pack = beside(HGR, 'z', -2210, 36 * FIELD_SIDE);
        tiedDown(K, pack.x, pack.z, 0.6, 0x3a3f9a, 0xf0efe8);
        bag(K, pack.x - 3, pack.z + 11, 0.5, 0x2f6a4a);
        bag(K, pack.x - 1.6, pack.z + 12, 0.45, 0x57585c);
        const stop = beside(HGR, 'z', -2165, 34 * FIELD_SIDE);
        sign(K, stop.x, stop.z, 1.9, ['PARK HERE', 'NO CARS ON THE FIELD']);
        const pk = beside(DAVIS, 'x', 290, 6 * -ACROSS);
        sign(K, pk.x, pk.z, 0, ['LANDING FIELD', 'BREAK DOWN', 'BY THE ROAD']);
        // Cars along the trees across Davis Loop
        [
          [320, 0x6d7278, 'suv', 0],
          [329, 0x8a3b2e, 'wagon', 0],
          [339, 0xe6e4dc, 'sedan', Math.PI],
          [376, 0x34503a, 'wagon', 0]
        ].forEach(([x, hex, kind, turn]) => car(K, beside(DAVIS, 'x', x, 5.4 * ACROSS), hex, kind, turn));
        // Barbed wire: along the far end from Davis Loop to Henson Gap Road, what is left of the old one in the trees by that road, and all round the
        // neighbour's bowl
        fence(K, [[146, -2320], [258, -2367], [340, -2390], [442, -2306], [528, -2275], [648, -2265]], BARBED); // prettier-ignore
        fence(K, [[658, -2260], [698, -2105], [708, -2025]], BARBED); // prettier-ignore
        fence(K, [[194, -1891], [142, -2053], [72, -2287], [-54, -2261], [-50, -2041], [0, -1923], [98, -1887], [194, -1891]], BARBED); // prettier-ignore
        K.done();
      }
      /* Streamers on poles across the field. Each reads the ground wind at its own place (SW.wind.ground), so near trees and in rough air they do not
         all agree with the windsock. */
      function streamers(K, places) {
        const TOP = 3.2,
          LONG = 2.2,
          geo = new THREE.PlaneGeometry(0.16, LONG, 1, 6);
        geo.rotateX(Math.PI / 2);
        geo.translate(0, 0, LONG / 2);
        const pink = new THREE.MeshLambertMaterial({ color: lin(0xff3d8b), side: THREE.DoubleSide }),
          air = {},
          all = places.map(([x, z], i) => {
            const y = gridH(x, z);
            K.box(0.05, TOP + 0.4, 0.05, 0xe8e6df, x, y + TOP / 2 - 0.2, z);
            const o = new THREE.Mesh(geo, pink);
            o.rotation.order = 'YXZ';
            o.position.set(x, y + TOP, z);
            add(o, false);
            return { o, x, y: y + TOP, z, yaw: i, t: i * 2.3 };
          });
        api.onUpdate(dt => {
          for (const q of all) {
            const W = SW.wind && SW.wind.ground ? SW.wind.ground(q.x, q.y, q.z, air) : { x: 0, z: 0, speed: 0 },
              fill = smooth(0, 4, W.speed);
            q.t += dt * (2 + W.speed);
            if (W.speed > 0.1) {
              const to = Math.atan2(W.x, W.z);
              q.yaw += Math.atan2(Math.sin(to - q.yaw), Math.cos(to - q.yaw)) * (1 - Math.exp(-dt * 4));
            }
            q.o.rotation.y = q.yaw + 0.16 * fill * Math.sin(q.t * 2.1);
            q.o.rotation.x = 1.45 * (1 - fill) + 0.12 * fill * Math.sin(q.t * 3.3);
          }
        });
      }

      /* ---------- Power lines: the big line past the upper strip, and tall poles along Henson Gap Road
         that leave it at Graham Road and cut across to Davis Loop ---------- */
      function lines() {
        const K = kit(),
          STEEL = 0x8f969b,
          HIGH = 25;
        const a = TOWERS[0],
          b = TOWERS[1],
          len = Math.hypot(b.x - a.x, b.z - a.z),
          ax = -(b.z - a.z) / len, // across the line
          az = (b.x - a.x) / len;
        for (const t of TOWERS) {
          const y = gridH(t.x, t.z),
            leg = (u, v, h) => [t.x + ax * u + az * v, y + h, t.z + az * u - ax * v];
          for (const u of [-1, 1])
            for (const v of [-1, 1]) {
              K.bar(0.22, STEEL, leg(u * 2.4, v * 2.4, -0.6), leg(u * 0.7, v * 0.7, 17));
              K.bar(0.18, STEEL, leg(u * 0.7, v * 0.7, 17), leg(u * 0.25, v * 0.25, HIGH + 3));
            }
          for (let i = 0; i < 5; i++) {
            const w0 = 2.4 - 0.34 * i,
              w1 = w0 - 0.34,
              h0 = i * 3.4,
              h1 = h0 + 3.4;
            for (const v of [-1, 1]) {
              K.bar(0.1, STEEL, leg(-w0, v * w0, h0), leg(w1, v * w1, h1));
              K.bar(0.1, STEEL, leg(v * w0, w0, h0), leg(v * w1, -w1, h1));
            }
          }
          K.bar(0.26, STEEL, leg(-6, 0, HIGH), leg(6, 0, HIGH));
          for (const u of [-5.5, 0, 5.5]) K.bar(0.14, 0x5b4a44, leg(u, 0, HIGH), leg(u, 0, HIGH - 1.6));
          addBox(t.x, t.z, 1.8, 1.8, y - 1, y + HIGH + 3, 0, 'power pole');
        }
        addCable({
          anchors: TOWERS.map(t => ({ x: t.x, y: gridH(t.x, t.z) + HIGH - 1.6, z: t.z })),
          sags: TOWERS.slice(1).map(() => 0.022),
          offsets: [-5.5, 0, 5.5],
          minClear: 9
        });
        const poles = [];
        for (let s = 0, last = -1e9; s <= HGR.length; s += 2) {
          const p = HGR.atS(s);
          if (p.z > -2080 || p.z < -2400 || s - last < 52) continue;
          last = s;
          poles.push({ x: p.x + p.tz * 6.5 * FIELD_SIDE, z: p.z - p.tx * 6.5 * FIELD_SIDE, tx: p.tx, tz: p.tz });
        }
        {
          const [a, b] = [poles[0], { x: 528, z: -1846 }], // (from Davis Loop to the first pole by the road)
            L = Math.hypot(a.x - b.x, a.z - b.z),
            tx = (a.x - b.x) / L,
            tz = (a.z - b.z) / L,
            n = Math.round(L / 55);
          for (let k = n - 1; k >= 0; k--) poles.unshift({ x: lerp(b.x, a.x, k / n), z: lerp(b.z, a.z, k / n), tx, tz });
        }
        for (const p of poles) {
          const y = (p.y = gridH(p.x, p.z));
          K.shape(new THREE.CylinderGeometry(0.13, 0.2, 14.6, 8), 0x6b5a48, p.x, y + 6.7, p.z);
          K.bar(0.13, 0x6b5a48, [p.x - p.tz * 1.1, y + 13.2, p.z + p.tx * 1.1], [p.x + p.tz * 1.1, y + 13.2, p.z - p.tx * 1.1]);
          addBox(p.x, p.z, 0.25, 0.25, y - 1, y + 14, 0, 'power pole');
        }
        addCable({
          anchors: poles.map(p => ({ x: p.x, y: p.y + 13.4, z: p.z })),
          sags: poles.slice(1).map(() => 0.016),
          offsets: [-0.9, 0.9],
          minClear: 7
        });
        K.done();
      }
    }

    // The two power lines near the field, as lines on a map ([x, z] points): for the chalk talk (ui/chalk-talk.js)
    const wires = [TOWERS.slice(2, 5), HGR.pts.filter(p => p.z < -2080 && p.z > -2400).map(p => ({ x: p.x, z: p.z }))];
    return { ...TOP, BOWL, TOWER, wires, clear, build };
  };
})();
