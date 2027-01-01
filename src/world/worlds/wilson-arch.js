/* Wilson Arch (docs/MOAB.md, "Wilson Arch"): the span over the opening, which a ground of heights cannot hold, and the launch on the cliff across from it.
   The frame of the arch: s, metres along its fin to the north-east; t, metres across it to the south-east, where you come from; 0,0 in the middle of the opening.
   What is real: the top of the span and its two edges (1 m laser survey, every metre: rows in wilson-data.js), and the size and the place of the opening (the
   survey's single points from under it: OPENING). What is a guess: the rock between those points, so the arch's roof is a smooth curve.

   SW.wilsonArch: { LIP, BEARING, dx, dz, ground, along, across, at, toArch, fromArch, roof, clear, draw }
     ground(x, z, bed), along, across and at are those of moab-launch.js, for this launch. roof(s, t): how high the rock over the opening hangs, m
     above the sea; under 0: rock down to the ground. draw(api, height): the rock as one mesh, solid for a glider.
   Uses: util/util.js, world/worlds/wilson-data.js, THREE (in draw). Used by: world/worlds/wilson.js. */
(function () {
  'use strict';
  const U = SW.util,
    { smooth, lerp, clamp, vnoise } = U,
    ROCK = SW.wilsonData.arch,
    H2 = Math.SQRT1_2;

  /* ---------- 1. The opening ---------- */
  const toArch = (x, z) => [(x - ROCK.x - z + ROCK.z) * H2, (x - ROCK.x + z - ROCK.z) * H2],
    fromArch = (s, t) => [ROCK.x + (s + t) * H2, ROCK.z + (t - s) * H2];
  // By t: [t, its left side and its right side (s), the highest point of its roof (m above the sea)]. It is a funnel: 33 m wide at the far side, 19 m at yours
  const OPENING = [
      [-4, -21.5, 12, 1895.5],
      [0, -21, 12, 1896.5],
      [6, -18, 11, 1896.5],
      [9, -13, 10.5, 1896],
      [12, -10.5, 10, 1894],
      [16, -9.5, 9.5, 1890.5]
    ],
    FOOT = 1862, // m: where its curve would stand on the ground
    ROUND = 3; // 2: an ellipse; more: squarer
  function opening(t) {
    const k = clamp(
        OPENING.findIndex(o => o[0] >= t),
        1,
        OPENING.length - 1
      ),
      a = OPENING[k - 1],
      b = t > 16 ? a : OPENING[k],
      w = clamp((t - a[0]) / (OPENING[k][0] - a[0]), 0, 1),
      to = t > 16 ? OPENING[k] : b;
    return [lerp(a[1], to[1], w), lerp(a[2], to[2], w), lerp(a[3], to[3], w)];
  }
  function roof(s, t) {
    const [left, right, top] = opening(t),
      u = Math.abs((2 * s - left - right) / (right - left));
    return u >= 1 ? -1 : FOOT + (top - FOOT) * (1 - u ** ROUND) ** (1 / ROUND);
  }
  // The rock over it, row by row along s: [its edge on the far side, its edge on yours (t), heights of its top between them]
  const ENDS = [-27, 16], // m: how far along the fin it is drawn. Beyond IN the ground itself has the fin, and the mesh runs on inside it
    IN = [-24, 13];
  function row(s) {
    const f = clamp(s - ROCK.from, 0, ROCK.rows.length - 1.001),
      i = f | 0,
      [a, b] = [ROCK.rows[i], ROCK.rows[i + 1]],
      w = f - i,
      hide = 1.2 * Math.max(smooth(IN[0] + 2, IN[0], s), smooth(IN[1] - 2, IN[1], s));
    return { lo: lerp(a[0], b[0], w) + hide, hi: lerp(a[1], b[1], w) - hide, tops: a[2].map((y, k) => lerp(y, b[2][k], w) - hide) };
  }
  function top(r, t) {
    const n = r.tops.length - 1,
      f = clamp(((t - r.lo) / (r.hi - r.lo)) * n, 0, n - 0.001),
      i = f | 0;
    return lerp(r.tops[i], r.tops[i + 1], f - i);
  }
  /* How far p is from the rock, m; under 0: inside it. Beside the rock, over it and under its roof it is the way to the nearest face; in the opening also
     the way to its sides */
  function clear(p) {
    const [s, t] = toArch(p.x, p.z),
      along = Math.max(ENDS[0] - s, s - ENDS[1], 0),
      r = row(s),
      across = Math.max(r.lo - t, t - r.hi, 0),
      over = p.y - top(r, t);
    if (along > 0 || across > 0 || over > 0) {
      const under = Math.max(roof(s, t) - p.y, 0); // (a place beside the arch, lower than its roof, is as far from it as that)
      return Math.hypot(along, across, Math.max(over, under, 0));
    }
    const y = roof(s, t) - p.y;
    if (y <= 0) return -1;
    const [left, right, high] = opening(t),
      half = (right - left) / 2,
      wide = half * Math.max(0, 1 - clamp((p.y - FOOT) / (high - FOOT), 0, 1) ** ROUND) ** (1 / ROUND);
    return Math.min(y, wide - Math.abs(s - (left + right) / 2));
  }

  /* ---------- 2. The launch ---------- */
  /* A level ledge on the edge of the cliff across the basin, 454 m from the opening and 50 m higher, in line with it. Nobody has written down where the real flight
     began; this is the one place on the edge with both a level run and the way clear. */
  const LIP = { x: 22769.6, z: 21835.4 }, // m: the edge
    BEARING = 310, // degrees, compass: straight at the opening
    RUN = { long: 14, half: 5, side: 7, fall: 0.1 }; // as in moab-launch.js
  const a = (BEARING * Math.PI) / 180,
    dx = Math.sin(a),
    dz = -Math.cos(a),
    along = (x, z) => (x - LIP.x) * dx + (z - LIP.z) * dz,
    across = (x, z) => (z - LIP.z) * dx - (x - LIP.x) * dz,
    at = (u, v) => [LIP.x + u * dx - v * dz, LIP.z + u * dz + v * dx];

  let lip; // m above the sea
  function ground(x, z, bed) {
    const y = bed(x, z);
    if (Math.abs(x - LIP.x) > 40 || Math.abs(z - LIP.z) > 40) return y;
    const u = along(x, z),
      side = smooth(RUN.half + RUN.side, RUN.half, Math.abs(across(x, z)));
    if (side <= 0) return y;
    if (lip === undefined) lip = bed(LIP.x, LIP.z);
    // In front of the edge no ground stands in the way; behind it the ledge falls evenly toward it
    if (u > 0) return u > 20 ? y : lerp(y, Math.min(y, lip - 1.6 * u), side);
    return lerp(y, lip - RUN.fall * u, side * smooth(-RUN.long - 12, -RUN.long, u));
  }

  /* ---------- 3. The rock as it is drawn ---------- */
  // Salmon sandstone in level beds, paler on top, with dark streaks where water runs down
  let C = null;
  function tint(out, s, y, t, up, high) {
    C = C || { rock: U.lin(0xc07a52), red: U.lin(0x9c5436), pale: U.lin(0xd9b08c), dark: U.lin(0x5a3626) };
    const bed = vnoise(y * 0.42 + 0.06 * s, 4.2) + 0.5 * vnoise(y * 1.5, 8.8 + 0.05 * s),
      run = vnoise(s * 0.5, t * 0.35 + 3);
    out
      .copy(C.rock)
      .lerp(C.red, smooth(0.1, 0.8, bed))
      .lerp(C.pale, 0.75 * smooth(0.3, 0.9, up) + 0.3 * smooth(-0.1, -0.7, bed))
      .lerp(C.dark, 0.5 * smooth(0.25, 0.6, run) * smooth(0.5, 0.1, up) * smooth(high - 9, high, y))
      .multiplyScalar(0.62 * (1 + 0.12 * vnoise(s * 1.3, y * 1.3 + t)));
    return out;
  }
  const ACROSS = 10, // points across the top and the roof
    UP = 6, // and up each side
    STEP = 0.5; // m along it
  function draw(api, height) {
    const { THREE } = api,
      pos = [],
      idx = [],
      col = [],
      ring = 2 * (ACROSS + UP),
      n = Math.round((ENDS[1] - ENDS[0]) / STEP);
    for (let i = 0; i <= n; i++) {
      const s = ENDS[0] + i * STEP,
        r = row(s),
        line = [],
        low = t => {
          const [x, z] = fromArch(s, t);
          return Math.min(top(r, t) - 0.5, Math.max(roof(s, t), height(x, z) - 3)); // (to the ground and into it, beside the opening)
        },
        t = k => lerp(r.lo, r.hi, k / ACROSS);
      // round it: up the far side, over the top, down your side, back along the roof
      for (let k = 0; k < UP; k++) line.push([r.lo, lerp(low(r.lo), top(r, r.lo), k / UP)]);
      for (let k = 0; k < ACROSS; k++) line.push([t(k), top(r, t(k))]);
      for (let k = 0; k < UP; k++) line.push([r.hi, lerp(top(r, r.hi), low(r.hi), k / UP)]);
      for (let k = 0; k < ACROSS; k++) line.push([t(ACROSS - k), low(t(ACROSS - k))]);
      for (const [q, y] of line) {
        const rough = 0.35 * vnoise(s * 0.45 + 7, y * 0.9 + q * 0.3), // (weathered: no face is flat)
          [x, z] = fromArch(s, q + (q === r.lo ? rough : q === r.hi ? -rough : 0));
        pos.push(x, y, z);
      }
      if (i)
        for (let k = 0; k < ring; k++) {
          const p = (i - 1) * ring + k,
            q = (i - 1) * ring + ((k + 1) % ring);
          idx.push(p, q, p + ring, q, q + ring, p + ring);
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const N = geo.attributes.normal,
      c = new THREE.Color();
    for (let i = 0; i < pos.length / 3; i++) {
      const [s, t] = toArch(pos[3 * i], pos[3 * i + 2]);
      tint(c, s, pos[3 * i + 1], t, N.getY(i), 1902);
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.userData.ownColours = true; // (or Max grows bushes on it)
    api.add(mesh, true, true);
    const [x, z] = fromArch((ENDS[0] + ENDS[1]) / 2, 4);
    api.addObstacle({ x, z, r: 30, y0: 1855, y1: 1915, kind: 'rock', fn: clear });
    return mesh;
  }
  SW.wilsonArch = { LIP, BEARING, ground, dx, dz, along, across, at, toArch, fromArch, roof, clear, draw };
})();
