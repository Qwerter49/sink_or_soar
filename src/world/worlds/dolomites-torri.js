/* The Cinque Torri (docs/DOLOMITES.md, "The Cinque Torri"): free-standing rock towers 15 to 130 m tall west of Cortina. No laser survey of them is open, and the 10 m ground had them
   as one lump, so make-data.py takes the lump away and they stand here as bodies of their own.
   Real: each tower's outline, and the height of the named ones (OpenStreetMap contributors, through Overture Maps). Made up: the heights of the nameless ones, how the walls
   are broken, what the tops look like.
   TOWERS: [name, height of its top above the sea (m), outline: x, z, x, z ...], in the map's frame. make-data.py reads the list too: keep it valid JSON between the marks.

   SW.dolomitesTorri: top(x, z): the height of the rock there, -1e9 where no tower stands (world.surface: you stand on it and hit it); draw(api, ground): the bodies;
   box: where they are.
   Uses: util/util.js, world/worlds/dolomites-rock.js (the look of the rock), THREE. Used by: world/worlds/dolomites.js, tools/dolomites/make-data.py. */
(function () {
  'use strict';
  const { clamp, lerp, smooth, vnoise } = SW.util;
  // prettier-ignore
  const TOWERS = /* json */ [
    ["Torre Grande, south", 2361, [22720,-1477, 22713,-1476, 22718,-1482, 22710,-1510, 22697,-1513, 22672,-1507, 22668,-1480, 22680,-1462, 22724,-1456]],
    ["Torre Grande, north", 2349, [22724,-1456, 22680,-1462, 22657,-1456, 22656,-1425, 22665,-1423, 22685,-1423, 22715,-1433]],
    ["Torre Grande, west", 2322, [22641,-1495, 22630,-1491, 22624,-1463, 22613,-1459, 22611,-1452, 22620,-1442, 22641,-1427, 22653,-1424, 22656,-1456, 22668,-1480, 22671,-1506, 22656,-1502, 22650,-1477]],
    ["Torre Seconda (Romana)", 2288, [22710,-1565, 22710,-1556, 22694,-1552, 22703,-1519, 22719,-1525, 22716,-1566]],
    ["Torre Seconda (Barancio, Lusy)", 2257, [22732,-1579, 22726,-1574, 22724,-1562, 22721,-1568, 22717,-1567, 22720,-1526, 22731,-1529, 22732,-1541, 22741,-1532, 22745,-1541, 22742,-1560]],
    ["Torre Latina", 2300, [22606,-1578, 22599,-1553, 22606,-1546, 22638,-1567, 22629,-1578, 22615,-1582]],
    ["Torre Quarta Alta", 2240, [22643,-1614, 22659,-1604, 22666,-1613, 22652,-1628, 22642,-1623]],
    ["Torre Quarta Bassa", 2220, [22672,-1644, 22665,-1637, 22682,-1631, 22679,-1639]],
    ["Torre Inglese", 2240, [22617,-1660, 22627,-1648, 22632,-1648, 22633,-1652, 22648,-1654, 22646,-1667, 22644,-1667, 22637,-1672, 22628,-1665, 22618,-1665]],
    ["beside the Inglese", 2216, [22650,-1654, 22664,-1655, 22665,-1663, 22663,-1668, 22649,-1667]],
    ["", 2246, [22649,-1560, 22633,-1552, 22619,-1536, 22627,-1517, 22637,-1520, 22650,-1546]],
    ["", 2245, [22625,-1503, 22624,-1523, 22609,-1525, 22610,-1504]],
    ["", 2250, [22624,-1498, 22608,-1502, 22603,-1487, 22620,-1482]],
    ["", 2243, [22606,-1482, 22608,-1470, 22618,-1473, 22616,-1477]],
    ["", 2230, [22640,-1605, 22638,-1584, 22649,-1581, 22659,-1592]],
    ["", 2223, [22744,-1521, 22734,-1513, 22734,-1499, 22753,-1512]],
    ["", 2200, [22733,-1649, 22723,-1632, 22740,-1623, 22750,-1640]],
    ["", 2203, [22704,-1652, 22701,-1665, 22689,-1663, 22693,-1650]],
    ["", 2207, [22672,-1659, 22677,-1645, 22688,-1648, 22682,-1662]]
  ]; /* end */
  const STEP = { side: 4, up: 6 }, // m: the size of the bodies' faces
    BATTER = 0.06, // how far a wall leans in, m a metre
    BOX = { x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9 };
  const list = TOWERS.map(([name, top, o]) => {
    let p = [];
    for (let i = 0; i < o.length; i += 2) p.push([o[i], o[i + 1]]);
    let turn = 0,
      cx = 0,
      cz = 0;
    p.forEach(([x, z], i) => {
      const [u, v] = p[(i + 1) % p.length];
      turn += x * v - u * z;
      cx += x / p.length;
      cz += z / p.length;
    });
    if (turn > 0) p = p.reverse(); // all outlines go round the same way
    const T = { name, top, p, cx, cz, r: Math.max(...p.map(([x, z]) => Math.hypot(x - cx, z - cz))) };
    BOX.x0 = Math.min(BOX.x0, cx - T.r);
    BOX.x1 = Math.max(BOX.x1, cx + T.r);
    BOX.z0 = Math.min(BOX.z0, cz - T.r);
    BOX.z1 = Math.max(BOX.z1, cz + T.r);
    return T;
  });
  // The top of tower T at (x, z): broken blocks, lower toward the rim
  function roof(T, x, z) {
    const d = Math.hypot(x - T.cx, z - T.cz) / T.r,
      block = Math.round(3 * (vnoise(x * 0.06 + T.top, z * 0.06) + 0.3 * vnoise(x * 0.17, z * 0.17 + T.top))) / 3; // about -1 .. 1, in steps
    return T.top - T.r * 0.5 * d * d - T.r * 0.12 * (0.8 - block);
  }
  function holds(T, x, z) {
    let is = false;
    for (let i = 0, j = T.p.length - 1; i < T.p.length; j = i++) {
      const [a, b] = T.p[i],
        [c, d] = T.p[j];
      if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) is = !is;
    }
    return is;
  }
  function top(x, z) {
    if (x < BOX.x0 || x > BOX.x1 || z < BOX.z0 || z > BOX.z1) return -1e9;
    for (const T of list) if (Math.hypot(x - T.cx, z - T.cz) <= T.r && holds(T, x, z)) return roof(T, x, z);
    return -1e9;
  }
  /* One body: rings of points up the outline, each pushed in and out a little, and a roof of smaller rings to the middle. The walls are drawn inside the outline, so nobody hits a
     tower before they see it. */
  function body(T, ground, pos) {
    const ring = [];
    T.p.forEach(([x, z], i) => {
      const [u, v] = T.p[(i + 1) % T.p.length],
        n = Math.max(1, Math.round(Math.hypot(u - x, v - z) / STEP.side));
      for (let k = 0; k < n; k++) ring.push([lerp(x, u, k / n), lerp(z, v, k / n)]);
    });
    const foot = Math.min(...ring.map(([x, z]) => ground(x, z))) - 4,
      rows = Math.max(3, Math.round((T.top - foot) / STEP.up)),
      n = ring.length,
      P = [];
    for (let j = 0; j <= rows + 3; j++)
      for (const [x, z] of ring) {
        const wall = Math.min(1, j / rows),
          y = lerp(foot, T.top, wall),
          // (upright ribs that run through, and storeys that step back)
          rib =
            4.5 * (0.5 + 0.5 * vnoise(x * 0.055 + T.top, z * 0.055 + y * 0.012)) +
            1.6 * (0.5 + 0.5 * vnoise(x * 0.16 + T.top, z * 0.16 + y * 0.008)) +
            0.9 * (0.5 + 0.5 * vnoise((x + z) * 0.35, y * 0.13)),
          back = Math.min(0.55, (rib + BATTER * (y - foot)) / T.r),
          near = 1 - Math.max(0, j - rows) / 3,
          // (an outline with a bay: pushed in, a point of it can come out on the far side, where nothing would be hit)
          k = [1 - back, 1 - back / 2, 1 - back / 5].find(q => holds(T, lerp(T.cx, x, q * near), lerp(T.cz, z, q * near))) || 1,
          px = lerp(T.cx, x, k * near),
          pz = lerp(T.cz, z, k * near);
        // (the roof's own height at the rim ends the wall)
        P.push([px, Math.min(y, roof(T, px, pz)), pz]);
      }
    for (let j = 0; j < rows + 3; j++)
      for (let i = 0; i < n; i++) {
        const a = P[j * n + i],
          b = P[j * n + ((i + 1) % n)],
          c = P[(j + 1) * n + i],
          d = P[(j + 1) * n + ((i + 1) % n)];
        pos.push(...a, ...b, ...c, ...b, ...d, ...c);
      }
  }
  function draw(api, ground) {
    const pos = [],
      cols = [],
      pale = SW.util.lin(0xb9b2a6),
      // Is the face that corner i belongs to part of a top?
      flat = i => {
        const q = i - (i % 9),
          ux = pos[q + 3] - pos[q],
          uy = pos[q + 4] - pos[q + 1],
          uz = pos[q + 5] - pos[q + 2],
          vx = pos[q + 6] - pos[q],
          vy = pos[q + 7] - pos[q + 1],
          vz = pos[q + 8] - pos[q + 2],
          up = uz * vx - ux * vz;
        return Math.abs(up) > 0.7 * Math.hypot(uy * vz - uz * vy, up, ux * vy - uy * vx);
      },
      warm = SW.util.lin(0xc9a67e),
      c = new THREE.Color();
    for (const T of list) body(T, ground, pos);
    for (let i = 0; i < pos.length; i += 3) {
      c.copy(pale).lerp(warm, 0.6 * smooth(0, 0.6, vnoise(pos[i] * 0.03, pos[i + 1] * 0.02 + pos[i + 2] * 0.03)));
      c.multiplyScalar(clamp(0.95 + 0.12 * vnoise(pos[i + 1] * 0.11, 4), 0.8, 1.1) * (flat(i) ? 0.62 : 1)); // (the tops: rubble, darker than a wall)
      cols.push(c.r, c.g, c.b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals(); // (no shared corners: every face is flat)
    const mesh = new THREE.Mesh(
      geo,
      SW.dolomitesRock.dress(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), true)
    );
    mesh.name = 'cinque torri';
    return api.add(mesh, true, true);
  }
  SW.dolomitesTorri = { top, draw, box: BOX, list };
})();
