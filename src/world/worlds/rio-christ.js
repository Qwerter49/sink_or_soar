/* The statue of Christ on Corcovado, for the Rio map (docs/RIO.md, "The statue"): a figure of 30 m with its arms spread over 28 m, on a base of 8 m, and the
   terrace round its feet with a few visitors. It is a landmark to fly to and round, part of the mountain.
   Rules the owner set: it is shaped here from plain numbers (no model or photo of anyone else is used), it is shown with respect, nothing in the game
   breaks or moves it, and it is not used in a logo, an icon or a promo picture.
   Real: its sizes (30 m, 28 m, 8 m), its place and the way it looks. Guesses: every other measure, the folds, the terrace.
   figure(): the statue alone as a geometry, in its own metres: y up from the foot of its base, looking to +z, arms along x.
   make(api, { x, z, y, faces }): builds it on the platform at x, z (y: the platform's height, faces: compass degrees).
   Uses: util/util.js, world/worlds/rio-props.js, a world build's api, THREE. Used by: world/worlds/rio.js. */
(function () {
  'use strict';
  const U = SW.util,
    { smooth, lerp } = U;
  const BASE = 8, // m: the base's height
    STONE = 0xbdbaa9, // soapstone
    BACK = 5; // m: how far behind the platform's middle it stands
  // The body from the hem up: [height over the feet, half width, half depth, how far forward its middle lies, depth of the folds], m
  const BODY = [
    [0, 3.05, 2.2, 0, 0.2], [0.5, 2.95, 2.12, 0, 0.2], [3, 2.8, 2.0, 0, 0.18], [7, 2.68, 1.9, 0, 0.15], [11, 2.62, 1.85, 0, 0.13], [14.5, 2.7, 1.85, 0, 0.1],
    [17.5, 2.95, 1.9, 0, 0.08], [20, 3.3, 1.95, 0.03, 0.055], [21.8, 3.55, 1.92, 0.06, 0.035], [23.2, 3.55, 1.8, 0.1, 0.02], [24.1, 3.1, 1.6, 0.14, 0.01],
    [24.7, 2.2, 1.3, 0.2, 0], [25.15, 1.15, 1.02, 0.28, 0], [25.9, 0.78, 0.84, 0.38, 0]
  ]; // prettier-ignore
  // An arm from the shoulder out to the sleeve's end: [x, top, underside, half depth], m. The sleeve hangs lowest by the wrist
  const ARM = [
    [2.6, 24.3, 19.4, 1.6], [3.6, 24.44, 20.5, 1.5], [5, 24.48, 21.15, 1.36], [6.8, 24.44, 21.3, 1.22], [8.6, 24.36, 21.2, 1.1], [10.4, 24.26, 20.95, 1.0],
    [11.7, 24.18, 20.7, 0.95], [12.25, 24.12, 20.6, 0.92]
  ]; // prettier-ignore
  const tri = t => 1 - 4 * Math.abs(t - Math.floor(t) - 0.5); // a fold: sharp, -1 .. 1

  // A grid of points as a smooth surface: rows of `n` points each; closed: the last point of a row joins its first
  function skin(out, rows, closed, flip) {
    const n = rows[0].length,
      first = out.P.length / 3;
    for (const row of rows)
      for (const [x, y, z, k = 1] of row) {
        out.P.push(x, y, z);
        out.K.push(k);
      }
    for (let j = 0; j < rows.length - 1; j++)
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const a = first + j * n + i,
          b = first + j * n + ((i + 1) % n),
          c = a + n,
          d = b + n;
        if (flip) out.I.push(a, b, c, b, d, c);
        else out.I.push(a, c, b, b, c, d);
      }
  }
  // A ball as rows: middle c, half sizes r = [x, y, z]; shade(nx, ny, nz): how light each point is
  function ballRows(c, r, shade, n = 18, m = 10) {
    const rows = [];
    for (let j = 0; j <= m; j++) {
      const lat = -Math.PI / 2 + (j / m) * Math.PI,
        row = [];
      for (let i = 0; i < n; i++) {
        const lon = (i / n) * 2 * Math.PI,
          nx = Math.cos(lat) * Math.sin(lon),
          ny = Math.sin(lat),
          nz = Math.cos(lat) * Math.cos(lon);
        row.push([c[0] + r[0] * nx, c[1] + r[1] * ny, c[2] + r[2] * nz, shade ? shade(nx, ny, nz) : 1]);
      }
      rows.push(row);
    }
    return rows;
  }
  function figure() {
    const out = { P: [], I: [], K: [] },
      N = 84, // points round the body
      at = (table, y) => {
        let i = 0;
        while (i < table.length - 2 && table[i + 1][0] < y) i++;
        const a = table[i],
          b = table[i + 1],
          t = smooth(a[0], b[0], y);
        return a.map((v, k) => lerp(v, b[k], t));
      };
    // The robe: a rounded box that narrows to the neck, in folds that run from the shoulders to the hem
    const rows = [];
    for (let j = 0; j <= 44; j++) {
      const y = j <= 30 ? (j / 30) * 20 : 20 + ((j - 30) / 14) * 5.9,
        [, a, b, fwd, fold] = at(BODY, y),
        row = [];
      for (let i = 0; i < N; i++) {
        const w = (i / N) * 2 * Math.PI,
          cs = Math.cos(w),
          sn = Math.sin(w),
          // (a little squarer than an ellipse)
          px = Math.sign(cs) * Math.pow(Math.abs(cs), 0.8),
          pz = Math.sign(sn) * Math.pow(Math.abs(sn), 0.8),
          sway = 0.35 * Math.sin(y * 0.16 + 2 * w), // (the folds do not hang quite straight)
          f = tri((i / N) * 14 + sway * smooth(25, 6, y) * 0.3),
          deep = fold * (0.65 + 0.35 * Math.abs(sn)) * f,
          hem = y < 0.6 ? 0.1 * (0.6 - y) * tri((i / N) * 14 + 0.25) : 0;
        row.push([
          px * (a + deep),
          BASE + y + hem,
          fwd + pz * (b + deep),
          0.66 +
            0.34 * smooth(-1, 0.5, f) * (1 - 0.5 * smooth(0.02, 0.0, fold)) +
            0.17 * smooth(0.02, 0.0, fold) -
            0.1 * smooth(24.4, 25.6, y)
        ]);
      }
      rows.push(row);
    }
    skin(out, rows, true);
    // The mantle: a band of cloth from the left shoulder down across the breast
    const band = [];
    for (let j = 0; j <= 12; j++) {
      const t = j / 12,
        y = lerp(24.3, 12.5, t),
        x = lerp(-2.3, 1.7, Math.pow(t, 0.8)),
        [, , b, fwd] = at(BODY, y),
        w = lerp(0.8, 1.2, t) * smooth(1.05, 0.8, t),
        out2 = 0.16 * smooth(1, 0.75, t),
        z = zx => fwd + b * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(zx) / (at(BODY, y)[1] + 0.2)), 2.5)), 0.4);
      band.push([[x - w, BASE + y, z(x - w) - 0.05, 0.84], [x - w * 0.6, BASE + y, z(x - w * 0.6) + out2, 0.97], [x + w * 0.6, BASE + y, z(x + w * 0.6) + out2, 1], [x + w, BASE + y, z(x + w) - 0.05, 0.84]]); // prettier-ignore
    }
    skin(out, band, false, true);
    // The arms in their wide sleeves, which hang in folds, and the hands
    for (const sx of [-1, 1]) {
      const sleeve = [],
        M = 22;
      for (let j = 0; j <= 28; j++) {
        const x = lerp(ARM[0][0], ARM[ARM.length - 1][0], j / 28),
          [, top, under, half] = at(ARM, x),
          mid = (top + under) / 2,
          tall = (top - under) / 2,
          row = [];
        for (let i = 0; i < M; i++) {
          const w = (i / M) * 2 * Math.PI,
            cs = Math.cos(w), // 1: front
            sn = Math.sin(w), // 1: top
            low = Math.max(0, -sn),
            f = tri(x * 0.42 + 0.25 * cs),
            y = mid + tall * (sn > 0 ? Math.pow(sn, 0.7) : -Math.pow(low, 0.85)) - 0.07 * low * f * smooth(2.6, 5, x);
          row.push([
            sx * x,
            BASE + y,
            0.12 + half * Math.sign(cs) * Math.pow(Math.abs(cs), 0.75) * (1 - 0.35 * low),
            0.74 + 0.26 * smooth(-1, 0.3, f) - 0.2 * low
          ]);
        }
        sleeve.push(row);
      }
      skin(out, sleeve, true, sx > 0);
      // (the sleeve's end, a dark hollow, and the wrist and hand that come out of it)
      const end = sleeve[sleeve.length - 1],
        [, top, under] = ARM[ARM.length - 1],
        hollow = end.map(([x, y, z]) => [x - sx * 0.5, BASE + lerp(y - BASE, (top + under) / 2 + 0.9, 0.55), lerp(z, 0.12, 0.55), 0.42]);
      skin(out, [end.map(p => [p[0], p[1], p[2], 0.7]), hollow], true, sx > 0);
      skin(out, [hollow, hollow.map(() => [sx * 11.75, BASE + 23.3, 0.12, 0.4])], true, sx > 0);
      const wrist = [];
      for (let j = 0; j <= 6; j++) {
        const t = j / 6,
          x = lerp(11.6, 14, t),
          // (a forearm, then the open hand: flat, its palm to the front and a little up)
          r = j < 3 ? lerp(0.5, 0.42, t * 2) : 0.58 * Math.sin(Math.PI * smooth(0.1, 1.15, t)) + 0.1,
          thin = j < 3 ? 0.9 : 0.36,
          row = [];
        for (let i = 0; i < 10; i++) {
          const w = (i / 10) * 2 * Math.PI;
          row.push([sx * x, BASE + 23.3 + 0.1 * t + r * Math.sin(w), 0.12 + 0.18 * smooth(0.4, 1, t) + r * thin * Math.cos(w), 0.95]);
        }
        wrist.push(row);
      }
      wrist.push(wrist[6].map(() => [sx * 14, BASE + 23.4, 0.3, 0.9]));
      skin(out, wrist, true, sx > 0);
    }
    // The head, bowed a little: the hair down to the shoulders, the face, the beard
    const bow = 0.45; // m forward
    // (the hair: wide at the shoulders; the face: an oval that runs down into the beard's point)
    skin(
      out,
      ballRows(
        [0, BASE + 27.45, bow - 0.3],
        [1.36, 2.3, 1.3],
        (nx, ny, nz) => 0.7 + 0.08 * ny - 0.08 * tri(Math.atan2(nx, nz) * 2.4),
        22,
        12
      ),
      true,
      true
    );
    const face = ballRows(
      [0, BASE + 27.5, bow + 0.3],
      [0.95, 1.75, 1.02],
      (nx, ny, nz) => 1 - 0.3 * smooth(0.05, 0.3, ny) * smooth(0.45, 0.2, ny) * smooth(0.5, 0.85, nz) - 0.2 * smooth(-0.35, -0.8, ny),
      18,
      14
    );
    for (const row of face)
      for (const p of row) {
        const ny = (p[1] - BASE - 27.5) / 1.75;
        if (ny < -0.25) p[0] *= lerp(1, 0.45, smooth(-0.25, -1, ny)); // (the beard narrows)
      }
    skin(out, face, true, true);
    skin(
      out,
      ballRows([0, BASE + 27.55, bow + 1.24], [0.15, 0.5, 0.2], () => 1, 8, 5),
      true,
      true
    ); // (the nose)
    // The base: eight-sided, a little narrower at the top, on a step and under a ledge
    const oct = (y, r, k) =>
      Array.from({ length: 8 }, (_, i) => [r * Math.cos(i * 0.7854 + 0.3927) * 1.08, y, r * Math.sin(i * 0.7854 + 0.3927) * 1.08, k]);
    // (each face its own corners, so that the edges stay sharp)
    const faces = (y0, r0, y1, r1, k) => {
      const a = oct(y0, r0, k),
        b = oct(y1, r1, k);
      for (let i = 0; i < 8; i++) skin(out, [[a[i], a[(i + 1) % 8]], [b[i], b[(i + 1) % 8]]], false); // prettier-ignore
    };
    const lid = (y, r0, r1, k) => faces(y, r0, y, r1, k);
    faces(0, 4.9, 0.7, 4.9, 0.6);
    lid(0.7, 4.9, 3.9, 0.66);
    faces(0.7, 3.9, 7.3, 3.6, 0.68);
    lid(7.3, 3.6, 3.95, 0.5);
    faces(7.3, 3.95, BASE, 3.95, 0.74);
    lid(BASE, 3.95, 0.5, 0.7);
    const g = new THREE.BufferGeometry(),
      c = U.lin(STONE),
      C = [];
    for (let i = 0; i < out.K.length; i++) {
      // (weathered: a little darker in streaks, and lighter where the sun and rain reach)
      const x = out.P[i * 3],
        y = out.P[i * 3 + 1],
        z = out.P[i * 3 + 2],
        k = out.K[i] * (0.93 + 0.1 * U.vnoise(x * 0.9 + z * 0.4, y * 0.22));
      C.push(c.r * k, c.g * k * 1.005, c.b * k);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(out.P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(out.I);
    g.computeVertexNormals();
    return g;
  }

  const TERRACE = { r: 15.4, wall: 1.05 }; // m
  function make(api, { x, z, y, faces }) {
    const { add, addBox, lin } = api,
      R = SW.rioProps,
      a = (faces * Math.PI) / 180,
      turn = Math.atan2(Math.sin(a), -Math.cos(a)), // its +z to the compass bearing `faces` (x east, z south)
      group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = turn;
    group.userData.rioChrist = true; // (for the tests)
    const stone = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      statue = new THREE.Mesh(figure(), stone);
    statue.position.set(0, 0.2, -BACK);
    statue.userData.ownColours = true; // (see rio-props.js)
    group.add(statue);
    // The terrace: a paved round with a parapet, on a wall that goes down into the rock
    const T = TERRACE,
      paving = new THREE.MeshLambertMaterial({ color: lin(0xb9b4a6) }),
      wall = new THREE.MeshLambertMaterial({ color: lin(0x8f887c) }),
      white = new THREE.MeshLambertMaterial({ color: lin(0xe4e1d6) });
    const drum = (r, top, depth, fwd, from = 0, to = 2 * Math.PI) => {
      const floor = new THREE.Mesh(new THREE.CircleGeometry(r, 40, from, to - from).rotateX(-Math.PI / 2), paving),
        side = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.6, depth, 40, 1, true, from + Math.PI / 2, to - from), wall),
        rail = new THREE.Mesh(new THREE.CylinderGeometry(r, r, T.wall, 40, 1, true, from + Math.PI / 2, to - from), white),
        cap = new THREE.Mesh(new THREE.RingGeometry(r - 0.32, r + 0.06, 40, 1, from, to - from).rotateX(-Math.PI / 2), white);
      floor.position.set(0, top, fwd);
      side.position.set(0, top - depth / 2, fwd);
      rail.position.set(0, top + T.wall / 2, fwd);
      cap.position.set(0, top + T.wall, fwd);
      rail.material.side = wall.side = THREE.DoubleSide;
      group.add(floor, side, rail, cap);
    };
    drum(T.r, 0.2, 14, 0);
    // Visitors, for the size of it: they look up, take pictures and spread their arms as the statue does
    const S = R.pile(),
      rand = U.makeRand(1931),
      crowd = SW.PHONE ? 10 : 22;
    for (let i = 0; i < crowd; i++) {
      const w = (rand() - 0.5) * 2.4,
        d = 5.5 + 8 * rand(),
        px = Math.sin(w) * d,
        pz = Math.cos(w) * d - 1,
        away = rand() < 0.3; // (some look out over the city)
      S.at(px, 0.2, pz, away ? w + (rand() - 0.5) : Math.atan2(-px, -BACK - pz) + 0.3 * (rand() - 0.5), 0.94 + 0.12 * rand());
      R.person(
        S,
        away ? ['stand', 'hips', 'look', 'photo'][(rand() * 4) | 0] : ['photo', 'photo', 'wide', 'stand', 'look', 'wave'][(rand() * 6) | 0],
        R.anyone(rand, 'town')
      );
    }
    group.add(S.mesh());
    group.traverse(m => {
      m.castShadow = m.receiveShadow = true;
    });
    group.updateMatrixWorld(true);
    add(group, true, true);
    // Solid: the body and the arms. A glider that touches them crashes; the statue stands
    const fx = Math.sin(turn),
      fz = Math.cos(turn),
      sx = x - BACK * fx,
      sz = z - BACK * fz;
    addBox(sx, sz, 3.3, 2.2, y, y + BASE + 30.4, turn, 'statue');
    addBox(sx, sz, 14.1, 1.5, y + BASE + 19.5, y + BASE + 24.6, turn, 'statue');
    addBox(x, z, T.r, T.r, y - 14, y + 0.2 + T.wall, turn, 'terrace');
  }
  SW.rioChrist = { figure, make, BASE, TALL: 30, SPAN: 28 };
})();
