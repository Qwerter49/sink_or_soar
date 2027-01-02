/* What stands at the north end of Lookout Mountain and is not a house: Point Park's castle gate, wall, Peace Memorial, museum, cannons, Umbrella Rock and
   Roper's Rock; the incline railway with its two cars; the town's water tanks, masts and steeple; and Cravens House on the bench below the point.
     SW.lookoutPointPark.MEMORIAL    [a, c] of the memorial, in the real frame of open-data/point-data.js
     SW.lookoutPointPark.build(api, { at, ground, lines })   draws them. at(a, c): { x, z } of a place; ground(x, z): what you stand on; lines: the railway's track
     SW.lookoutPointPark.track(lines)   the track from the top station to the foot of the mountain as one line of [a, c]
   Real: every place and outline; the sizes of the gate (64 ft wide, towers 33 ft, arch 12 x 10 ft), of the wall (5 ft) and of the memorial (95 ft high, 50 ft
   across at the foot); docs/POINT-PARK.md has the sources. Made up: the details of the shapes, where the cannons stand, the museum's windows and the heights
   of the tanks, masts and steeple.
   Everything of one kind is one mesh (kit in site-parts.js), so the whole park takes a few draws.
   Uses: util/util.js, world/worlds/site-parts.js, THREE (from index.html). Used by: world/worlds/lookout-point.js, world/worlds/lookout.js. */
(function () {
  'use strict';
  const { lerp, hash } = SW.util;
  const MEMORIAL = [15726.3, 1681.9],
    STONE = 0xa39b8a, // the park's masonry
    STONE2 = 0x8f8777,
    CAP = 0xbdb6a6,
    PINK = 0xcdb4a6, // granite
    MARBLE = 0xdcd6ca,
    BRONZE = 0x4f6a5c,
    IRON = 0x2c3032;

  function build(api, { at, ground, lines }) {
    const { THREE, addBox, addObstacle } = api,
      B = SW.siteParts.builder(api),
      K = B.kit(),
      round = (r0, r1, h, n = 20) => new THREE.CylinderGeometry(r0, r1, h, n),
      spot = (a, c) => {
        const p = at(a, c);
        return { ...p, y: ground(p.x, p.z) };
      };
    // a round thing on a column of them: bottom y, [radius at the top, at the foot, height, colour] one over the other
    const stack = (x, y, z, list, n) => {
      for (const [r0, r1, h, hex] of list) {
        K.shape(round(r0, r1, h, n), hex, x, y + h / 2, z);
        y += h;
      }
      return y;
    };
    // the teeth of a battlement on a ring of radius r
    const teeth = (x, y, z, r, n, size = 0.9) => {
      for (let i = 0; i < n; i++) {
        const t = (i / n) * 2 * Math.PI;
        K.box(size, 0.9, 0.5, CAP, x + Math.cos(t) * r, y + 0.45, z + Math.sin(t) * r, Math.PI / 2 - t);
      }
    };

    /* ---- The New York Peace Memorial ---- */
    {
      const { x, y, z } = spot(...MEMORIAL),
        deck = stack(x, y - 1, z, [[7.6, 7.6, 1.4, MARBLE], [7, 7, 0.45, CAP], [6.4, 6.4, 0.45, MARBLE], [5.8, 5.8, 1, PINK]], 36), // prettier-ignore
        roof = deck + 4.2;
      K.shape(round(2, 2, 4.2), STONE2, x, deck + 2.1, z);
      for (let i = 0; i < 10; i++) {
        const t = (i / 10) * 2 * Math.PI;
        stack(x + Math.cos(t) * 3.8, deck, z + Math.sin(t) * 3.8, [[0.5, 0.5, 0.3, MARBLE], [0.34, 0.42, 3.5, PINK], [0.55, 0.4, 0.4, MARBLE]], 10); // prettier-ignore
      }
      const shaft = stack(
          x,
          roof,
          z,
          [
            [4.5, 4.5, 0.9, MARBLE],
            [4.7, 4.5, 0.3, CAP],
            [2.3, 3.6, 0.9, PINK],
            [1.9, 2.1, 0.7, MARBLE]
          ],
          30
        ),
        top = y + 25.6;
      stack(
        x,
        shaft,
        z,
        [
          [1.15, 1.5, top - shaft - 1, PINK],
          [1.9, 1.15, 0.6, MARBLE],
          [1.9, 1.9, 0.4, MARBLE],
          [0.9, 1.1, 0.7, PINK]
        ],
        24
      );
      // two soldiers shaking hands under one flag
      for (const s of [-1, 1]) {
        K.shape(round(0.2, 0.32, 1.7, 8), BRONZE, x + s * 0.42, top + 1.5, z);
        K.shape(new THREE.SphereGeometry(0.2, 8, 6), BRONZE, x + s * 0.42, top + 2.5, z);
        K.box(0.5, 0.14, 0.14, BRONZE, x + s * 0.2, top + 1.9, z);
      }
      K.bar(0.08, BRONZE, [x, top + 0.6, z - 0.3], [x, top + 3.4, z - 0.3]);
      K.box(0.9, 0.6, 0.05, BRONZE, x + 0.45, top + 3.05, z - 0.3);
      addObstacle({ x, z, r: 9, y0: y - 2, y1: top + 4, kind: 'peace memorial', fn: p => {
        const d = Math.hypot(p.x - x, p.z - z),
          h = p.y - y,
          r = h < 2.4 ? 7.2 : h < 8.2 ? 4.5 : 1.5;
        return Math.max(d - r, h - 29);
      } }); // prettier-ignore
    }

    /* ---- The gate: two round towers and an arch between them, like the castle of the Corps of Engineers ---- */
    {
      const a = spot(15630.4, 1763.8),
        b = spot(15640.4, 1777.6),
        y = Math.min(a.y, b.y),
        mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 },
        turn = -Math.atan2(b.z - a.z, b.x - a.x),
        wide = Math.hypot(b.x - a.x, b.z - a.z);
      for (const t of [a, b]) {
        const top = stack(
          t.x,
          y - 1.5,
          t.z,
          [
            [2.75, 2.9, 2.3, STONE2],
            [2.6, 2.7, 8, STONE],
            [3, 2.6, 0.5, CAP],
            [3, 3, 0.7, STONE]
          ],
          20
        );
        teeth(t.x, top, t.z, 2.75, 9);
        for (let i = 0; i < 6; i++) {
          const w = (i / 6) * 2 * Math.PI + 0.3;
          K.box(0.35, 1.5, 0.3, 0x24282a, t.x + Math.cos(w) * 2.58, y + 5.6, t.z + Math.sin(w) * 2.58, Math.PI / 2 - w);
        }
        addBox(t.x, t.z, 2.4, 2.4, y - 2, y + 10.5, 0, 'Point Park gate');
      }
      const s = new THREE.Shape(),
        half = wide / 2 - 2,
        high = 6.6;
      s.moveTo(-half, -1.5);
      s.lineTo(-1.83, -1.5);
      s.lineTo(-1.83, 1.6);
      s.absarc(0, 1.6, 1.83, Math.PI, 0, true);
      s.lineTo(1.83, -1.5);
      s.lineTo(half, -1.5);
      s.lineTo(half, high);
      s.lineTo(-half, high);
      const arch = new THREE.ExtrudeGeometry(s, { depth: 1.8, bevelEnabled: false, curveSegments: 10 });
      arch.translate(0, 0, -0.9);
      K.at(mid.x, y, mid.z, turn);
      K.shape(arch, STONE, 0, 0, 0);
      K.box(2 * half, 0.35, 2.2, CAP, 0, high, 0);
      for (let u = -half + 0.7; u < half; u += 1.75) for (const v of [-0.8, 0.8]) K.box(0.95, 0.9, 0.45, CAP, u, high + 0.6, v);
      for (const v of [-0.98, 0.98]) {
        // the eagle over the arch
        K.box(0.5, 0.9, 0.3, BRONZE, 0, 4.9, v);
        for (const w of [-1, 1]) K.box(1.5, 0.45, 0.18, BRONZE, w * 0.85, 5.15, v, 0, 0, w * 0.35);
      }
      K.at(0, 0, 0, 0);
      for (const k of [-1, 1]) {
        const u = k * (half / 2 + 1.1);
        addBox(mid.x + u * Math.cos(turn), mid.z - u * Math.sin(turn), half / 2 - 0.9, 1, y - 2, y + high, turn, 'Point Park gate');
      }
      addBox(mid.x, mid.z, half, 1, y + 3.5, y + high + 1, turn, 'Point Park gate');
    }

    /* ---- Low stone walls: 1.5 m, with a row of openings under the cap ---- */
    const wall = (pts, high, hex) => {
      for (let i = 1; i < pts.length; i++) {
        const [a0, c0] = pts[i - 1],
          [a1, c1] = pts[i],
          n = Math.max(1, Math.round(Math.hypot(a1 - a0, c1 - c0) / 4));
        for (let k = 0; k < n; k++) {
          const p = spot(lerp(a0, a1, k / n), lerp(c0, c1, k / n)),
            q = spot(lerp(a0, a1, (k + 1) / n), lerp(c0, c1, (k + 1) / n)),
            [x, z] = [(p.x + q.x) / 2, (p.z + q.z) / 2],
            y = (p.y + q.y) / 2,
            l = Math.hypot(q.x - p.x, q.z - p.z),
            ry = -Math.atan2(q.z - p.z, q.x - p.x);
          K.at(x, y, z, ry);
          K.box(l + 0.1, high - 0.35 + 1, 0.5, hex, 0, (high - 0.35) / 2 - 0.5, 0);
          for (let u = -l / 2 + 0.4; u < l / 2; u += 0.8) K.box(0.4, 0.25, 0.46, STONE2, u, high - 0.24, 0);
          K.box(l + 0.1, 0.16, 0.66, CAP, 0, high - 0.04, 0);
          K.at(0, 0, 0, 0);
          addBox(x, z, l / 2, 0.3, y - 1, y + high, ry, 'stone wall');
        }
      }
    };
    wall([[15628.9, 1760.6], [15634.8, 1694.5]], 1.5, STONE); // prettier-ignore
    wall([[15634.4, 1690.5], [15629.4, 1644]], 1.5, STONE); // prettier-ignore
    wall([[15642.2, 1779.6], [15650, 1791]], 1.5, STONE); // prettier-ignore
    for (const [a, c] of [
      [15634.8, 1692.5],
      [15629, 1642]
    ]) {
      // the castellated pavilions at its corners
      const { x, y, z } = spot(a, c);
      teeth(
        x,
        stack(
          x,
          y - 1,
          z,
          [
            [1.9, 2, 4.4, STONE],
            [2.15, 1.9, 0.4, CAP]
          ],
          14
        ),
        z,
        1.95,
        7,
        0.75
      );
      addBox(x, z, 1.8, 1.8, y - 1, y + 4.5, 0, 'stone wall');
    }

    /* ---- The Ochs Museum, bent round the last rock, with its terrace in front ---- */
    {
      const way = [[15888.2, 1626.8], [15892.6, 1628.4], [15896.6, 1631.4], [15897.6, 1635.6], [15895.4, 1640.8]], // prettier-ignore
        feet = way.map(([a, c]) => spot(a, c).y),
        y = (Math.min(...feet) + Math.max(...feet)) / 2;
      for (let i = 1; i < way.length; i++) {
        const p = at(...way[i - 1]),
          q = at(...way[i]),
          l = Math.hypot(q.x - p.x, q.z - p.z) + 1.2,
          ry = -Math.atan2(q.z - p.z, q.x - p.x),
          [x, z] = [(p.x + q.x) / 2, (p.z + q.z) / 2];
        K.at(x, y, z, ry);
        K.box(l, 13, 4.6, STONE, 0, -1.3, 0);
        K.box(l + 0.3, 0.3, 5.2, CAP, 0, 5.2, 0);
        for (const v of [-2.45, 2.45]) {
          K.box(l, 0.8, 0.35, STONE, 0, 5.7, v); // the parapet of the roof terrace
          K.box(l * 0.45, 1.5, 0.15, 0x2a3238, 0, 3, v * 0.95);
        }
        K.at(0, 0, 0, 0);
        addBox(x, z, l / 2, 2.5, y - 8, y + 6, ry, 'Ochs Museum');
      }
      const t = at(15903.5, 1629.5);
      K.shape(round(5.2, 5.6, 9, 9), STONE2, t.x, y - 4.3, t.z);
      for (let i = 0; i < 9; i++) {
        const w = ((i + 0.5) / 9) * 2 * Math.PI;
        K.box(3.5, 1, 0.35, STONE, t.x + Math.cos(w) * 4.75, y + 0.6, t.z + Math.sin(w) * 4.75, Math.PI / 2 - w);
      }
      addObstacle({
        x: t.x,
        z: t.z,
        r: 6,
        y0: y - 9,
        y1: y + 1.1,
        kind: 'Ochs Museum',
        fn: p => Math.max(Math.hypot(p.x - t.x, p.z - t.z) - 5.3, p.y - y - 1.1)
      });
    }

    /* ---- The rocks at the tip ---- */
    const boulder = (x, y, z, w, h, d, seed, hex) => {
      const g = new THREE.IcosahedronGeometry(1, 2),
        P = g.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const [a, b, c] = [P.getX(i), P.getY(i), P.getZ(i)],
          k =
            0.62 *
            (0.75 / Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) + 0.6) *
            (1 + 0.14 * Math.sin(5 * a + 7 * b + seed) * Math.cos(6 * c - 3 * b + seed)); // (blocky, as sandstone breaks)
        P.setXYZ(i, a * k * w, b * k * h, c * k * d);
      }
      g.deleteAttribute('uv');
      const r = g.index ? g.toNonIndexed() : g;
      r.computeVertexNormals();
      K.shape(r, hex, x, y, z, seed);
    };
    {
      // Umbrella Rock: slabs on a stalk
      const { x, y, z } = spot(15905.5, 1617.5);
      boulder(x, y - 0.5, z, 3.4, 2, 3, 1, 0x8f8068);
      boulder(x + 0.2, y + 1.9, z, 1.1, 1.7, 1.2, 2, 0x9c8a69);
      boulder(x - 0.1, y + 3.7, z + 0.2, 2.1, 0.7, 2.4, 3, 0x8a7c66);
      boulder(x, y + 4.9, z - 0.1, 3.3, 0.9, 2.8, 4, 0xa09071);
      addBox(x, z, 2.6, 2.4, y - 2, y + 5.7, 0, 'Umbrella Rock');
      const r = spot(15852, 1596.5); // Roper's Rock, out from the west wall
      boulder(r.x, r.y + 1, r.z, 3.2, 6.5, 3, 5, 0x94866c);
      addBox(r.x, r.z, 2.4, 2.2, r.y - 4, r.y + 6.5, 0, "Roper's Rock");
      for (const [a, c, w] of [
        [15911, 1624, 3],
        [15897, 1616, 2.2],
        [15915, 1617, 2.6],
        [15908, 1611, 2.1],
        [15884, 1612, 2.4],
        [15870, 1607, 2]
      ]) {
        // prettier-ignore
        const q = spot(a, c);
        boulder(q.x, q.y, q.z, w, w * 0.8, w * 1.1, a, 0x92846a);
      }
    }

    /* ---- Cannons, two to a battery, and a flag ---- */
    for (const [a, c, yaw] of [
      [15758, 1712, 0.9],
      [15752, 1718, 0.9],
      [15700, 1638.5, -1.6],
      [15692, 1640.5, -1.6],
      [15783, 1669, -0.2],
      [15783, 1676, -0.2]
    ]) {
      // prettier-ignore
      const { x, y, z } = spot(a, c);
      K.at(x, y, z, -yaw);
      for (const v of [-0.75, 0.75]) K.shape(round(0.7, 0.7, 0.1, 14), 0x5c4a36, 0, 0.7, v, 0, Math.PI / 2);
      K.shape(round(0.13, 0.2, 2, 10), IRON, 0.35, 1.1, 0, 0, 0, -Math.PI / 2);
      K.bar(0.22, 0x5c4a36, [-0.1, 0.8, 0], [-2.1, 0.1, 0]);
      K.at(0, 0, 0, 0);
    }
    {
      const { x, y, z } = spot(15662, 1752);
      K.shape(round(0.07, 0.12, 15, 8), 0xd6d6d2, x, y + 7.5, z);
      for (let i = 0; i < 5; i++) K.box(2.6, 0.3, 0.04, i % 2 ? 0xe9e6de : 0xa83236, x + 1.35, y + 13 + i * 0.3, z);
      K.box(1.1, 0.9, 0.06, 0x2f3f66, x + 0.6, y + 13.9, z);
    }

    /* ---- The town's tanks, masts and steeple ---- */
    for (const [a, c, r, h] of [
      [14939.3, 2002.7, 5.5, 11],
      [14940.8, 2017.4, 7.8, 10]
    ]) {
      // prettier-ignore
      const { x, y, z } = spot(a, c);
      stack(
        x,
        y - 1,
        z,
        [
          [r, r, h + 1, 0xdfe3e1],
          [r * 0.15, r, 1.4, 0xcfd4d2]
        ],
        26
      );
      addObstacle({
        x,
        z,
        r: r + 1,
        y0: y - 1,
        y1: y + h + 1.4,
        kind: 'water tank',
        fn: p => Math.max(Math.hypot(p.x - x, p.z - z) - r, p.y - y - h - 1)
      });
    }
    for (const [a, c, h] of [
      [15549.3, 1775.2, 26],
      [15553.1, 1764.4, 22],
      [14936, 1994, 32]
    ]) {
      // prettier-ignore
      const { x, y, z } = spot(a, c);
      for (let i = 0; i < h / 2; i++)
        K.box(0.5 - (0.3 * i) / h, 2, 0.5 - (0.3 * i) / h, i % 4 < 2 ? 0xe8e8e4 : 0xb8392f, x, y + 2 * i + 1, z);
      addBox(x, z, 0.5, 0.5, y, y + h, 0, 'radio mast');
    }
    {
      const { x, y, z } = spot(14434, 2083);
      K.box(5, 15, 5, 0xf0ede4, x, y + 7.5, z);
      K.box(3.6, 3.4, 3.6, 0xf6f4ee, x, y + 16.5, z);
      K.shape(new THREE.ConeGeometry(2.3, 10, 8), 0x6f7a7c, x, y + 23.2, z);
      addBox(x, z, 2.5, 2.5, y, y + 24, 0, 'steeple');
    }

    /* ---- Cravens House: two storeys with porches, and the stone kitchen beside it ---- */
    {
      const { x, y, z } = spot(16115.7, 1738.6),
        turn = Math.atan2(18.8, 10.4);
      K.at(x, y, z, -turn - Math.PI / 2 + 1.0);
      K.box(9, 8, 13, 0xf1eee6, 0, 3, 0);
      const s = new THREE.Shape();
      s.moveTo(-5.4, 0);
      s.lineTo(0, 3);
      s.lineTo(5.4, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: 14, bevelEnabled: false });
      g.translate(0, 0, -7);
      K.shape(g, 0x6a5a4c, 0, 7, 0);
      for (const h of [0.3, 3.5]) K.box(2.6, 0.25, 13, 0xd9d4c6, 5.7, h, 0);
      for (let v = -6.2; v <= 6.3; v += 2.48) K.box(0.25, 6.8, 0.25, 0xf6f4ee, 6.8, 3.4, v);
      K.box(3, 0.25, 13.6, 0x6a5a4c, 5.8, 6.9, 0);
      for (const h of [1.9, 5.1]) for (let v = -5; v <= 5; v += 2.5) for (const u of [-4.52, 4.52]) K.box(0.1, 1.6, 1, 0x2b343a, u, h, v);
      for (const v of [-6.6, 6.6]) K.box(1.2, 10.5, 1, 0x8a5140, 0, 5, v);
      K.box(6, 4.4, 7, STONE2, -3, 1.4, -17);
      K.at(0, 0, 0, 0);
      addBox(x, z, 7.5, 7.5, y - 1, y + 9, 0, 'Cravens House');
    }
    K.done();
    if (lines.length) incline(api, B, { at, ground, pts: track(lines) });
  }

  // The pieces of the railway's line put end to end, from the top station down
  function track(lines) {
    const left = lines.map(l => (l[0][1] < l[l.length - 1][1] ? l : [...l].reverse())).sort((p, q) => p[0][1] - q[0][1]),
      out = [...left[0]];
    for (const l of left.slice(1))
      if (l[l.length - 1][1] > out[out.length - 1][1] + 2) out.push(...l.filter(p => p[1] > out[out.length - 1][1]));
    return out;
  }
  // The incline railway: a track on stone and trestles that takes the slope evenly, with its two cars halfway
  function incline(api, B, { at, ground, pts }) {
    const K = B.kit(),
      P = [];
    for (let i = 1; i < pts.length; i++) {
      const [a0, c0] = pts[i - 1],
        [a1, c1] = pts[i],
        n = Math.max(1, Math.round(Math.hypot(a1 - a0, c1 - c0) / 8));
      for (let k = i > 1 ? 1 : 0; k <= n; k++) {
        const p = at(lerp(a0, a1, k / n), lerp(c0, c1, k / n));
        P.push({ ...p, g: ground(p.x, p.z), y: 0 });
      }
    }
    P.forEach((p, i) => {
      let sum = 0,
        n = 0;
      for (let k = Math.max(0, i - 5); k <= Math.min(P.length - 1, i + 5); k++) {
        sum += P[k].g;
        n++;
      }
      p.y = Math.max(sum / n, p.g) + 0.5;
    });
    for (let i = 1; i < P.length; i++) {
      const p = P[i - 1],
        q = P[i],
        l = Math.hypot(q.x - p.x, q.z - p.z) || 1,
        nx = -(q.z - p.z) / l,
        nz = (q.x - p.x) / l,
        to = (r, u, h) => [r.x + nx * u, r.y + h, r.z + nz * u];
      for (const u of [-1.9, -0.6, 0.6, 1.9]) K.bar(0.16, 0x77716a, to(p, u, 0.2), to(q, u, 0.2));
      K.shape(slab(api.THREE, to(p, -2.6, 0), to(p, 2.6, 0), to(q, -2.6, 0), to(q, 2.6, 0)), 0x6e675c, 0, 0, 0);
      if (p.y - p.g > 1.5) for (const u of [-2.2, 2.2]) K.bar(0.45, STONE2, to(p, u, -(p.y - p.g) - 1), to(p, u, 0));
    }
    // the two cars pass each other halfway
    for (const [k, u, hex] of [
      [0.46, -1.25, 0xc9a22c],
      [0.52, 1.25, 0xb23a2e]
    ]) {
      // prettier-ignore
      const i = Math.round(P.length * k),
        p = P[i],
        q = P[i + 1],
        l = Math.hypot(q.x - p.x, q.z - p.z),
        yaw = Math.atan2(q.x - p.x, q.z - p.z),
        tilt = Math.atan2(p.y - q.y, l),
        x = p.x + Math.cos(yaw) * u,
        z = p.z - Math.sin(yaw) * u;
      K.box(2.1, 2.5, 9, hex, x, p.y + 1.9, z, yaw, tilt);
      K.box(2.15, 1, 8, 0x26323a, x, p.y + 2.5, z, yaw, tilt);
      K.box(2.3, 0.2, 9.4, 0xe8e4d8, x, p.y + 3.25, z, yaw, tilt);
    }
    K.done();
  }
  function slab(THREE, a, b, c, d) {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([...a, ...c, ...b, ...b, ...c, ...d, ...a, ...b, ...c, ...b, ...d, ...c], 3)
    );
    g.computeVertexNormals();
    return g;
  }

  SW.lookoutPointPark = { MEMORIAL, build, track };
})();
