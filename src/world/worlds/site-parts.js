/* Parts shared by the flying sites (Lookout, its landing zone and Henson's Gap): reading their map data, the ground rules both sites
   follow (ramp shape, woods, hedges, field colours) and the things both build (roads, target rings, mown stripes, the windsock).
   A site file takes what it needs from SW.siteParts:
     - Map data: points, bilinear, blendCover, detailSet, boxK, treeHeight, groundHeight, lidarForest.
     - Ground rules: fanRamp, lzFrame, openField, hedgerow, woodsCover, fieldColors, cropColor.
     - Building: builder(api), called once at the start of a site's build(api), gives the mesh helpers listed there.
   How to change it: a change here changes every site. For one site only, change the numbers that site passes in.
   Keep the order of additions in the sums: the ground must come out exactly the same on every device and in the recorded flights.
   Uses: util/util.js, sim/wind.js (the windsock), render/van.js, THREE (three.js r128, loaded from index.html).
   Used by: world/worlds/lookout.js, lookout-lz.js, hensons.js, hills-ground.js and hills.js.
*/
(function () {
  'use strict';
  const U = SW.util,
    { lerp, smooth, clamp, vnoise, fbm } = U;

  /* ---- Map data ---- */

  // A table of points written as text: '10,20 30,40' -> [[10, 20], [30, 40]]. Any count of numbers per point; spaces or new lines between them.
  const points = text =>
    text
      .trim()
      .split(/\s+/)
      .map(p => p.split(',').map(Number));

  // The value at (fx, fz), in cells, of a grid B that is w cells wide, blended between the four cells around it. The caller keeps it inside.
  function bilinear(B, w, fx, fz) {
    const ix = fx | 0,
      iz = fz | 0,
      tx = fx - ix,
      tz = fz - iz,
      i = iz * w + ix;
    return lerp(lerp(B[i], B[i + 1], tx), lerp(B[i + w], B[i + w + 1], tx), tz);
  }

  // Land cover grids G = { B, nx, nz } hold 2 bits a cell: 0 forest, 1 open (fields), 2 built up, 3 water. Outside the grid: forest.
  function coverKind(G, ix, iz) {
    if (ix < 0 || iz < 0 || ix >= G.nx || iz >= G.nz) return 0;
    const k = iz * G.nx + ix;
    return (G.B[k >> 2] >> ((k & 3) * 2)) & 3;
  }
  // out = the weights [forest, open, built, water] at (fx, fz), in cells, blended between the four cells around it.
  function blendCover(G, fx, fz, out) {
    const ix = Math.floor(fx),
      iz = Math.floor(fz),
      tx = fx - ix,
      tz = fz - iz;
    out[0] = out[1] = out[2] = out[3] = 0;
    out[coverKind(G, ix, iz)] += (1 - tx) * (1 - tz);
    out[coverKind(G, ix + 1, iz)] += tx * (1 - tz);
    out[coverKind(G, ix, iz + 1)] += (1 - tx) * tz;
    out[coverKind(G, ix + 1, iz + 1)] += tx * tz;
    return out;
  }

  /* A detail set (open-data/*-detail.js) made ready to read: D the set itself, B its tree heights, box the ground it covers, and where the
     set has lidar ground, dem its heights and demBox their area. */
  const detailSet = D => {
    const S = { D, B: D.chm, box: { a0: D.a0, a1: D.a0 + D.na * D.step, c0: D.c0, c1: D.c0 + D.nc * D.step }, dem: null },
      G = D.dem;
    if (G) {
      S.dem = G.cells;
      S.demBox = { a0: G.a0, a1: G.a0 + (G.na - 1) * G.step, c0: G.c0, c1: G.c0 + (G.nc - 1) * G.step };
    }
    return S;
  };
  // 0 outside box b, rising to 1 at `fade` metres inside it
  const boxK = (b, a, c, fade) => {
    const e = Math.min(a - b.a0, b.a1 - a, c - b.c0, b.c1 - c);
    return e <= 0 ? 0 : smooth(0, fade, e);
  };
  // Tree height (m) of detail set S at a point of its box
  const treeHeight = ({ D, B }, a, c) =>
    0.2 * bilinear(B, D.na, clamp((a - D.a0) / D.step - 0.5, 0, D.na - 1.001), clamp((c - D.c0) / D.step - 0.5, 0, D.nc - 1.001));
  // Lidar ground height (m) of detail set S at a point of its demBox
  const groundHeight = (S, a, c) => {
    const G = S.D.dem;
    return 150 + bilinear(S.dem, G.na, clamp((a - G.a0) / G.step, 0, G.na - 1.001), clamp((c - G.c0) / G.step, 0, G.nc - 1.001)) / 64;
  };
  // Where lidar tree heights are known (weight w), trees over 3-7 m decide the forest weight of `out` and the other kinds share the rest.
  function lidarForest(out, treeH, w) {
    const f = lerp(out[0], smooth(3, 7, treeH), w),
      rest = 1 - out[0],
      k = rest > 1e-6 ? (1 - f) / rest : 0;
    out[1] = rest > 1e-6 ? out[1] * k : 1 - f;
    out[2] *= k;
    out[3] *= k;
    out[0] = f;
    return out;
  }

  /* ---- Ground rules ---- */

  // A fan-shaped ramp R = { zE front edge, zB back edge, wF half width in front, wB half width at the back } (m).
  const fanRamp = R => {
    const halfW = z => lerp(R.wF, R.wB, clamp((z - R.zE) / (R.zB - R.zE), 0, 1));
    return {
      halfW, // half its width at z
      // 0..1: how much of the ground at (x, z) is ramp
      weight: (x, z) => {
        const hw = halfW(z);
        return smooth(hw + 4, hw, Math.abs(x)) * smooth(R.zE - 3, R.zE, z) * smooth(R.zB + 4, R.zB, z);
      }
    };
  };
  // A landing zone's own frame, turned by `angle` (rad) about its centre C: u along the field (direction LX, LZ), v across it (PX, PZ).
  const lzFrame = (C, angle) => {
    const LX = Math.cos(angle),
      LZ = -Math.sin(angle),
      PX = Math.sin(angle),
      PZ = Math.cos(angle);
    return {
      LX,
      LZ,
      uv: (x, z) => {
        const dx = x - C.x,
          dz = z - C.z;
        return [dx * LX + dz * LZ, dx * PX + dz * PZ];
      },
      xz: (u, v) => ({ x: C.x + u * LX + v * PX, z: C.z + u * LZ + v * PZ })
    };
  };
  // A field you could land a hang glider in: out in front of the brow, flat, no trees or woods. `site` has rimZ, height, canopyCover, treeDensity.
  const openField = (site, x, z) => {
    if (site.rimZ(x) - z < 250) return false;
    const h = site.height(x, z),
      slope =
        (Math.abs(site.height(x + 15, z) - h) +
          Math.abs(site.height(x - 15, z) - h) +
          Math.abs(site.height(x, z + 15) - h) +
          Math.abs(site.height(x, z - 15) - h)) /
        60;
    return slope < 0.1 && site.canopyCover(x, z) < 0.2 && site.treeDensity(x, h, z, slope) < 0.12;
  };
  // Broken hedgerows along the edges of the 240 x 180 m fields: runs of trees with gaps (tree density 0..0.3)
  const hedgerow = (x, z) => {
    const fx = ((x % 240) + 240) % 240,
      fz = ((z % 180) + 180) % 180,
      edge = Math.min(fx, 240 - fx, fz, 180 - fz);
    return smooth(7, 2, edge) * smooth(0.05, 0.35, vnoise(x * 0.02 + 40, z * 0.02 - 7)) * 0.3;
  };
  // Solid woods (0..1) from the forest weight f, with ragged edges
  const woodsCover = (f, x, z) => clamp(f + 0.35 * vnoise(x * 0.03 + 4, z * 0.03 - 1) * f * (1 - f) * 4, 0, 1);
  // The ground colours both sites use, plus the site's own (hex)
  const fieldColors = own => {
    const colors = {
      forest: 0x3f6b2c,
      dark: 0x2f5527,
      crop1: 0x86a84a,
      crop2: 0xb0b660,
      pasture: 0x6f9a3d,
      lz: 0x7dba45,
      lzD: 0x6aa83a,
      talus: 0x6f6a58,
      scrub: 0x5a6a3a,
      built: 0x8d8a82,
      water: 0x34575c,
      hay: 0xa3a35e,
      plow: 0x8c7350,
      field: 0x76a046,
      ...own
    };
    for (const k in colors) colors[k] = U.lin(colors[k]);
    return colors;
  };
  // The crop of the field at (x, z): mostly green hay and pasture, field to field, with wavy edges
  const cropColor = (C, x, z) => {
    const fx = x + 60 * vnoise(x * 0.004, z * 0.004 + 3),
      fz = z + 60 * vnoise(x * 0.004 + 9, z * 0.004),
      cell = U.hash(Math.floor(fx / 230), Math.floor(fz / 170));
    return cell < 0.2 ? C.crop1 : cell < 0.32 ? C.crop2 : cell < 0.75 ? C.field : cell < 0.9 ? C.pasture : cell < 0.96 ? C.hay : C.plow;
  };
  // The forest floor every ground colour starts from: two greens in large patches
  const forestFloor = (C, x, z, out) => out.copy(C.forest).lerp(C.dark, smooth(0, 0.6, fbm(x * 0.0025 + 9, z * 0.0025, 3)) * 0.5);

  /* ---- Building ---- */

  // A storage box, a 20 foot container (a folded glider is 18 ft long), m
  const BOX = { wide: 2.44, high: 2.6, long: 6.1 };

  // The mesh helpers of one build. api is the engine's building kit (loadWorld in world/engine-world.js).
  function builder(api) {
    const { THREE, lin, add, addBox, gridH } = api;

    const mat = (hex, o) => new THREE.MeshLambertMaterial(Object.assign({ color: lin(hex) }, o || {}));
    // Material options that draw a surface over (k < 0) or under (k > 0) the ground it lies on, so the two do not flicker
    const decal = k => ({ polygonOffset: true, polygonOffsetFactor: k, polygonOffsetUnits: k });
    // A geometry from flat lists: positions P, triangle indexes I (optional), vertex colours C (optional)
    const surface = (P, I, C) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      if (I) g.setIndex(I);
      g.computeVertexNormals();
      return g;
    };
    /* One level-sided piece of ramp deck from z0 to z1: half widths w0, w1 and heights y0, y1 at its two ends; off as in decal.
       Its front is always up, whichever end comes first: the sun's shadows are moved off a surface along its normal, and a deck that
       looks down lies striped in its own shadow. */
    const quad = (z0, z1, w0, w1, y0, y1, hex, off) =>
      add(
        new THREE.Mesh(
          surface([-w0, y0, z0, w0, y0, z0, -w1, y1, z1, w1, y1, z1], z1 > z0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]),
          mat(hex, { side: THREE.DoubleSide, ...decal(off) })
        ),
        false,
        true
      );
    // A plain building: a solid w x h x d box standing on the ground, turned by rot; label is what a crash into it is called
    const box = (x, z, w, h, d, label, rot, hex) => {
      const g = gridH(x, z),
        m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(hex || 0xb9b5ad));
      m.position.set(x, g + h / 2 - 0.5, z);
      m.rotation.y = rot || 0;
      add(m, true, true);
      addBox(x, z, w / 2, d / 2, g - 2, g + h, rot || 0, label);
    };
    // A house list for api.chalets: put(x, z, rot, wood, big) adds a house, unless another stands within 24 m or blocked(x, z)
    const houseList = blocked => {
      const all = [],
        { rand } = api;
      const put = (x, z, rot, wood, big) => {
        const y = gridH(x, z);
        if (all.some(h => Math.hypot(h.x - x, h.z - z) < 24) || (blocked && blocked(x, z))) return false;
        all.push({ x, y, z, w: (big ? 10 : 8) + rand() * 5, d: (big ? 11 : 9) + rand() * 6, h: 5 + rand() * 3, rot, wood });
        return true;
      };
      return { all, put };
    };

    // Take out of a house list every house that test(house) picks
    const dropHouses = (all, test) => {
      for (let i = all.length - 1; i >= 0; i--) if (test(all[i])) all.splice(i, 1);
    };
    // A mesh at (x, y, z) that casts a shadow; returned so that it can still be turned
    const put = (geometry, material, x, y, z) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      add(m, true);
      return m;
    };

    // A strip of quads: rows = [left x, y, z, right x, y, z], one row after the other
    const strip = (rows, material) => {
      const I = [];
      for (let a = 0; a < (rows.length - 1) * 2; a += 2) I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      return add(new THREE.Mesh(surface(rows.flat(), I), material), false, true);
    };
    // (userData.road: its width in m, for the picture of the country from the air: src/render/ultra/country.js)
    const isRoad = (mesh, w) => {
      mesh.userData.road = w;
      return mesh;
    };
    // A road w m wide along pts ({ x, z, nx, nz }, n the unit vector across it). edgeY(p, ax, az, bx, bz) gives the heights [left, right] of its edges.
    const road = (pts, w, material, edgeY) =>
      isRoad(
        strip(
          pts.map(p => {
            const ax = p.x - (p.nx * w) / 2,
              az = p.z - (p.nz * w) / 2,
              bx = p.x + (p.nx * w) / 2,
              bz = p.z + (p.nz * w) / 2,
              [ya, yb] = edgeY(p, ax, az, bx, bz);
            return [ax, ya, az, bx, yb, bz];
          }),
          material
        ),
        w
      );
    // edgeY for a road whose edges each lie `lift` m over the drawn ground
    const draped = lift => (p, ax, az, bx, bz) => [gridH(ax, az) + lift, gridH(bx, bz) + lift];
    // A path (util makePath) as road points, one every `step` m
    const pathPoints = (path, step) => {
      const pts = [];
      for (let s = 0; s <= path.length; s += step) {
        const p = path.atS(s);
        pts.push({ x: p.x, z: p.z, nx: -p.tz, nz: p.tx });
      }
      return pts;
    };

    /* A broken band of cap rock just under a brow, where the ground drops away. pts = [{ x, z, nx, nz, gap }] along the brow, (nx, nz) pointing
       out over the drop; gap: true leaves the rock out there. look:
         colors [hex, hex]   by turns down the face
         back, front, lift   m: the band's top is the higher of the brow and `back` m behind it, plus lift; the drop is measured `front` m out
         minDrop, minTop     m: no rock where the drop is smaller or the top lower
         height, share       the band is `share` of the drop tall, `height` m at most
         out, lean, rough    m: how far it stands out at the top, how much further at its foot, and how ragged it is
         noise               z -> [a, b]: where along their second axis the tone and the raggedness are read from the noise */
    const rockBand = (pts, look) => {
      const P = [],
        C = [],
        I = [],
        H = api.sampleH,
        colors = look.colors.map(hex => lin(hex)),
        c3 = new THREE.Color();
      let prev = -1; // the first corner of the last column, -1 after a gap
      for (const { x, z, nx, nz, gap } of pts) {
        const top = Math.max(H(x - nx * look.back, z - nz * look.back), H(x, z)) + look.lift,
          drop = top - H(x + nx * look.front, z + nz * look.front);
        if (gap || drop < look.minDrop || top < look.minTop) {
          prev = -1;
          continue;
        }
        const ht = Math.min(look.height, drop * look.share),
          b0 = P.length / 3,
          [toneZ, roughZ] = look.noise(z),
          t = vnoise(x * 0.01, toneZ) * 0.5 + 0.5;
        for (let j = 0; j <= 3; j++) {
          const f = j / 3,
            o = look.out + f * look.lean + look.rough * vnoise(x * 0.05 + j, roughZ);
          P.push(x + nx * o, top - f * ht, z + nz * o);
          c3.copy(colors[j % 2]).multiplyScalar(0.85 + 0.25 * t - 0.12 * f);
          C.push(c3.r, c3.g, c3.b);
        }
        if (prev >= 0) for (let j = 0; j < 3; j++) I.push(prev + j, b0 + j, prev + j + 1, prev + j + 1, b0 + j, b0 + j + 1);
        prev = b0;
      }
      const mesh = new THREE.Mesh(surface(P, I, C), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      mesh.userData.bluff = true; // (for src/render/ultra/country-built.js)
      add(mesh, false, true);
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

    // A car, 4.6 m long, at the kit's own frame (K.at), its front along +x: 'suv', 'wagon' (a rack with two gliders on it) or 'sedan'. Returns its height, m
    const carBody = (K, hex, kind) => {
      const tall = { suv: 0.82, wagon: 0.68, sedan: 0.6 }[kind],
        [back, front] = { suv: [-2.1, 1], wagon: [-2.05, 0.8], sedan: [-1.55, 0.75] }[kind],
        foot = kind === 'suv' ? 0.36 : 0.28;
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
      return waist + tall;
    };

    /* Storage boxes (setup.boxes: x, z, yaw, color, ribs): the bodies, and in one mesh each all their ribs and what you see through the open doors, so
       that they take few draws. Gives every box its `doors`, the two leaves ([left, right], seen from in front), which turn about their hinges. */
    const storageBoxes = boxes => {
      const { wide, high, long } = BOX,
        ribbed = kit(),
        inside = kit(),
        m4 = new THREE.Matrix4(),
        frame = 0.07; // m: the edge of the front wall round the doors
      for (const at of boxes) {
        const y = gridH(at.x, at.z) + 0.05,
          middle = new THREE.Vector3(at.x, y + high / 2, at.z),
          place = (o, x, dy, z) => {
            o.position.set(x, dy, z).applyMatrix4(m4.makeRotationY(at.yaw)).add(middle);
            o.rotation.y = at.yaw;
            return o;
          };
        const body = new THREE.Mesh(new THREE.BoxGeometry(wide, high, long), mat(at.color));
        add(place(body, 0, 0, 0), true, true);
        addBox(at.x, at.z, wide / 2, long / 2, y - 1, y + high, at.yaw, 'container');
        for (const K of [ribbed, inside]) K.at(middle.x, middle.y, middle.z, at.yaw);
        for (let z = 0.35; z < long; z += 0.6) ribbed.box(wide + 0.06, high - 0.3, 0.1, at.ribs, 0, 0, z - long / 2);
        const front = -long / 2;
        inside.box(wide - 2 * frame, high - 2 * frame, 0.02, 0x0d0f12, 0, 0, front - 0.01);
        // the doors: each leaf is built from its hinge, so that turning it opens it
        const leaf = wide / 2 - frame - 0.01;
        at.doors = [-1, 1].map(sd => {
          const g = new THREE.BoxGeometry(leaf, high - 2 * frame, 0.05).translate((-sd * leaf) / 2, 0, 0),
            door = place(new THREE.Mesh(g, mat(at.ribs)), sd * (wide / 2 - frame), 0, front - 0.05);
          door.userData.shut = at.yaw;
          door.userData.side = sd;
          return add(door, true, true);
        });
      }
      ribbed.done();
      inside.done(false);
    };

    // Your van (render/van.js) at `setup.van`, `lift` m over the ground; nothing where the switch SW_FEATURES.vanHome is off
    // It also gives `setup.van` its y (where the wheels stand, m) and its body (the group), for the van's inside.
    const parkVan = (at, lift) => {
      if (!SW.FEAT.vanHome) return;
      const { x, z, yaw, half, high } = at,
        van = SW.vanBody(),
        y = gridH(x, z) + lift;
      van.position.set(x, y, z);
      van.rotation.y = yaw;
      add(van);
      addBox(x, z, half[0], half[1], y - 1, y + high, yaw, 'car');
      Object.assign(at, { y, body: van });
    };

    // The spot landing target: white and red rings of the given radii (m), biggest first, at (x, z) on ground height y. Returns the rings
    const targetRings = (radii, x, y, z) =>
      radii.map((r, i) => {
        const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.1, 48), mat(i % 2 ? 0xd9382b : 0xf4f4f4, decal(-2)));
        d.position.set(x, y + 0.06 + i * 0.03, z);
        add(d, false, true);
        return d;
      });
    // Mown stripes, light and dark, 8 m each when the texture spans 128 m: a known size on the ground helps judge height on the flare
    const mowStripes = () => {
      const cv = document.createElement('canvas');
      cv.width = 256;
      cv.height = 32;
      const g = cv.getContext('2d');
      if (g && g.fillRect) {
        for (let i = 0; i < 16; i++) {
          g.fillStyle = i % 2 ? 'rgba(255,255,230,0.20)' : 'rgba(10,40,0,0.16)';
          g.fillRect(i * 16, 0, 16, 32);
        }
        for (let k = 0; k < 900; k++) {
          g.fillStyle = Math.random() < 0.5 ? 'rgba(0,30,0,0.12)' : 'rgba(255,255,220,0.10)';
          g.fillRect(Math.random() * 256, Math.random() * 32, 1 + Math.random() * 2, 1);
        }
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.wrapS = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      return tex;
    };
    // The see-through overlay that carries the stripes, lying on the grass
    const stripeOverlay = (geometry, map) => {
      const m = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, ...decal(-1) }));
      m.renderOrder = 1;
      return m;
    };

    /* The windsock at (x, z): reads the ground wind there, as the glider will feel it (SW.wind.ground: gusts and the LZ rotor included).
       Standard sock: five orange and white bands; it stands straight out at 15 kt and lifts quickly in light air (half way up by ~5 kt).
       Limp in calm air, the tip points the way the air is going (land facing the mouth), it swings and flutters in gusts.
       k: times the size of the one at a landing field. */
    const windsock = (x, z, poleMat, k = 1) => {
      const SIZE = 1.5 * k, // times a standard sock
        TOP = 11.1 * k, // m up the pole
        g = gridH(x, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * k, 0.17 * k, 11.5 * k, 6), poleMat);
      pole.position.set(x, g + 5.75 * k, z);
      add(pole, true);
      const map = api.canvasTex(16, 128, (c, w, h) => {
        for (let b = 0; b < 5; b++) {
          c.fillStyle = b % 2 ? '#f6f6f2' : '#ff5a14';
          c.fillRect(0, h - ((b + 1) * h) / 5, w, h / 5);
        }
      });
      const geo = new THREE.CylinderGeometry(0.32, 0.62, 4.6, 14, 5, true);
      geo.rotateX(Math.PI / 2);
      geo.translate(0, 0, 2.3); // mouth (wide) at the pole, tip downwind (+z)
      const sock = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide })),
        hoop = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 6, 18), poleMat),
        pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      pivot.position.set(x, g + TOP, z);
      pivot.scale.setScalar(SIZE);
      pivot.add(sock, hoop);
      add(pivot, true);
      const air = {};
      let t = 0,
        yaw = null, // where it points
        fill = 0; // 0 limp .. 1 full of wind
      api.onUpdate(dt => {
        const W = SW.wind && SW.wind.ground ? SW.wind.ground(x, g + TOP, z, air) : { x: 0, z: 0, speed: 0 },
          kt = W.speed * 1.944;
        t += dt;
        const full = Math.pow(clamp(kt / 15, 0, 1), 0.6),
          ease = 1 - Math.exp(-dt * 2.5); // the sock has a little inertia
        if (W.speed > 0.2) {
          const y = Math.atan2(W.x, W.z);
          if (yaw === null) yaw = y;
          yaw += Math.atan2(Math.sin(y - yaw), Math.cos(y - yaw)) * ease;
        }
        fill += (full - fill) * ease;
        pivot.rotation.y = (yaw || 0) + 0.09 * fill * Math.sin(t * (2 + 3 * fill)); // flutter: faster the more it fills
        pivot.rotation.x = (1 - fill) * 1.42 + 0.05 * fill * Math.sin(t * 3.7 + 1); // ~81 deg below level when limp, level at 15 kt
        sock.scale.set(lerp(0.6, 1, fill), lerp(0.6, 1, fill), lerp(0.85, 1, fill)); // a limp sock is collapsed
      });
    };

    return {
      mat,
      decal,
      surface,
      quad,
      box,
      houseList,
      dropHouses,
      put,
      strip,
      isRoad,
      road,
      draped,
      pathPoints,
      rockBand,
      kit,
      carBody,
      storageBoxes,
      parkVan,
      targetRings,
      mowStripes,
      stripeOverlay,
      windsock
    };
  }

  SW.siteParts = {
    BOX,
    points,
    bilinear,
    blendCover,
    detailSet,
    boxK,
    treeHeight,
    groundHeight,
    lidarForest,
    fanRamp,
    lzFrame,
    openField,
    hedgerow,
    woodsCover,
    fieldColors,
    cropColor,
    forestFloor,
    builder
  };
})();
