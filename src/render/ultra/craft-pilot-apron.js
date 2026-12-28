/* Max graphics: what the pilot wears at the training hills instead of the racing harness (render/lesson-gear.js: SW.apron): an apron of tan cloth from the
   chest to the thighs, webbing crossed on the back, a loop round each thigh, jeans, sneakers, an open helmet, and so a face.
   craft-pilot.js makes the rest (chest, neck, arms, hands, trouser legs, the hang strap) and moves the bones; both outfits have the same ones.
   The pilot's frame: -z to the head, +z to the feet, +y the back. A thigh's: y down the leg from the hip, -z its front.
   Uses: craft-shapes.js (Kit), craft-gear.js (slot), util/util.js, THREE. Used by: craft-pilot.js (build).
*/
(function () {
  'use strict';
  const X = SW.ultra,
    { curves, stand } = X.shapes,
    { slot } = X.gear,
    { lerp, smooth, clamp: limit, vnoise } = SW.util,
    Vec = THREE.Vector3,
    TAU = Math.PI * 2;

  /* The body under the cloth, as a distance from its middle line: how far out the shirt and the hips reach at the angle a (0 the right side, a quarter
     turn the back) and at z. */
  const TRUNK = curves([
    // z, half width, half height back, belly, middle
    [0.1, 0.176, 0.114, 0.126, 0],
    [0.2, 0.173, 0.112, 0.125, 0],
    [0.34, 0.164, 0.108, 0.122, 0],
    [0.44, 0.163, 0.112, 0.121, 0],
    [0.5, 0.165, 0.116, 0.12, 0],
    [0.56, 0.156, 0.11, 0.113, 0]
  ]);
  function reach(chestForm, a, z) {
    const c = Math.cos(a),
      s = Math.sin(a),
      [w, up, down] = TRUNK(limit(z, 0.1, 0.56)),
      h = s > 0 ? up : down;
    let r = z > 0.09 ? Math.pow(Math.pow(Math.abs(c) / w, 2.3) + Math.pow(Math.abs(s) / h, 2.3), -1 / 2.3) : 0;
    if (z < 0.17) {
      let q = 0.07;
      while (q < 0.24 && chestForm(q * c, q * s, z) < 0) q += 0.002;
      r = Math.max(r, q);
    }
    return r;
  }
  // The same, evened out: cloth that is pulled tight bridges the folds under it
  const smoothReach = (form, a, z) => {
    let r = 0;
    for (const [da, dz] of [[0, 0], [0.09, 0], [-0.09, 0], [0, 0.02], [0, -0.02]]) r = Math.max(r, reach(form, a + da, z + dz)); // prettier-ignore
    return r;
  };

  function trunk(kit) {
    // the shirt below the chest, tucked into the jeans, and the jeans' seat, closed between the legs
    const crease = (n, high) => (u, v, out, a) => {
      const k = high * (vnoise(Math.cos(a) * 2.2 + v * n + 7, Math.sin(a) * 2.2 + v * 2 + 5) + 0.5 * vnoise(a * 1.7 + 3, v * n * 1.6));
      out.x *= 1 + k;
      out.y *= 1 + k;
    };
    kit.loft(
      [
        [0.43, 0.158, 0.105, 0.115, 0],
        [0.34, 0.164, 0.108, 0.122, 0],
        [0.24, 0.173, 0.114, 0.127, 0],
        [0.15, 0.181, 0.119, 0.129, 0],
        [0.125, 0.176, 0.114, 0.124, 0]
      ],
      { slot: slot.shirt, seg: 56, steps: 26, square: 2.3, turn: true, bend: crease(5, 0.03) }
    );
    kit.loft(
      [
        [0.645, 0, 0, 0, 0],
        [0.63, 0.07, 0.05, 0.05, 0],
        [0.59, 0.135, 0.09, 0.095, 0],
        [0.54, 0.16, 0.11, 0.114, 0],
        [0.48, 0.166, 0.116, 0.12, 0],
        [0.42, 0.164, 0.111, 0.121, 0],
        [0.395, 0.163, 0.109, 0.12, 0]
      ],
      { slot: slot.denim, seg: 56, steps: 30, square: 2.3, turn: true, bend: crease(3, 0.018) }
    );
    // the belt
    kit.loft(
      [
        [0.425, 0.166, 0.1125, 0.1225, 0],
        [0.424, 0.168, 0.1145, 0.1245, 0],
        [0.394, 0.168, 0.1145, 0.1245, 0],
        [0.393, 0.165, 0.111, 0.122, 0]
      ],
      { slot: slot.webbing, seg: 48, steps: 6, square: 2.3, turn: true }
    );
  }

  /* ---------- The apron ---------- */
  function apron(kit, form) {
    const NU = 40,
      NV = 34,
      Z0 = 0.03,
      Z1 = 0.555,
      half = v => lerp(1.02, 1.28, smooth(0.05, 0.4, v)) * (1 + 0.03 * Math.sin(v * 9)), // rad to each side of the belly
      R = [];
    for (let j = 0; j <= NV; j++)
      for (let i = 0; i <= NU; i++) {
        const v = j / NV;
        R.push(smoothReach(form, -Math.PI / 2 + (i / NU - 0.5) * 2 * half(v), lerp(Z0, Z1, v)));
      }
    const radius = (u, v) => {
      const x = limit(u, 0, 1) * NU,
        y = limit(v, 0, 1) * NV,
        i = Math.min(NU - 1, Math.floor(x)),
        j = Math.min(NV - 1, Math.floor(y)),
        at = (p, q) => R[q * (NU + 1) + p];
      return lerp(lerp(at(i, j), at(i + 1, j), x - i), lerp(at(i, j + 1), at(i + 1, j + 1), x - i), y - j);
    };
    const point = lift => (u, v, out) => {
      const a = -Math.PI / 2 + (u - 0.5) * 2 * half(v),
        soft = 0.0035 * vnoise(u * 5 + 2, v * 7 + 3) * smooth(0, 0.15, v), // (a few loose folds)
        r = radius(u, v) + 0.0085 + soft + lift;
      return out.set(r * Math.cos(a), r * Math.sin(a), lerp(Z0, Z1, v) - 0.012 * (1 - v) * Math.cos((u - 0.5) * 5));
    };
    const cloth = { slot: slot.apron, at: (u, v) => [u * 0.42, v * 0.52] };
    // (gear is drawn from one side only, so the cloth has a back of its own)
    kit.sheet(60, 54, point(0), { ...cloth, turn: true });
    kit.sheet(30, 28, point(-0.003), { ...cloth, ao: 0.4 });
    const hem = path =>
      kit.tube(path, (t, out) => out.set(0, 0, 1).addScaledVector(new Vec(1, 0, 0), 0.01), 0.0034, { steps: 60, seg: 8, slot: slot.apron });
    hem((t, out) => point(-0.0015)(t, 0, out));
    hem((t, out) => point(-0.0015)(t, 1, out));
    for (const u of [0, 1])
      kit.tube(
        (t, out) => point(-0.0015)(u, t, out),
        (t, out) => out.set(0, 1, 0),
        0.0034,
        { steps: 50, seg: 8, slot: slot.apron }
      );

    // a pocket on the chest
    kit.sheet(
      16,
      14,
      (u, v, out) => {
        const edge = Math.pow(Math.max(0, 1 - Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) ** 6 * 64), 0.5);
        return point(0.0045 * edge)(lerp(0.36, 0.64, u), lerp(0.2, 0.42, v), out);
      },
      { ...cloth, turn: true, ao: (u, v) => 0.75 + 0.25 * smooth(0, 0.12, Math.min(u, 1 - u, v, 1 - v)) }
    );

    // the webbing: from the panel's corners over the shoulders, crossed on the back, to the hips
    for (const sd of [-1, 1]) {
      const over = sd > 0 ? 0.0045 : 0,
        line = new THREE.CatmullRomCurve3(
          [
            [0.108, -0.13, 0.11],
            [0.112, -0.115, 0.04],
            [0.114, -0.06, -0.03],
            [0.112, 0.02, -0.06],
            [0.104, 0.085, -0.01],
            [0.076, 0.118, 0.1],
            [0.032, 0.124, 0.2],
            [-0.02, 0.122, 0.29],
            [-0.085, 0.11, 0.38],
            [-0.14, 0.075, 0.45],
            [-0.168, 0.02, 0.51]
          ].map(([x, y, z]) => new Vec(sd * x, y, z))
        ),
        N = 48,
        way = new Vec(),
        places = [],
        faces = [];
      for (let i = 0; i <= N; i++) {
        const p = line.getPoint(i / N),
          round = smooth(0.06, -0.03, p.z), // (over the shoulder it faces the head)
          n = new Vec(p.x * lerp(0.9, 0.35, round), p.y, (p.z - 0.05) * round * 1.2);
        line.getTangent(i / N, way);
        n.addScaledVector(way, -n.dot(way)).normalize();
        // out to where the body ends
        const inside = q =>
          q.z < 0.13 ? form(q.x, q.y, q.z) < 0.002 : Math.hypot(q.x, q.y) < reach(form, Math.atan2(q.y, q.x), q.z) + 0.002;
        p.addScaledVector(n, -0.03);
        for (let k = 0; k < 70 && inside(p); k++) p.addScaledVector(n, 0.0015);
        places.push(p);
        faces.push(n);
      }
      const mean = (list, t, out, wide = 4) => {
        const k = limit(t, 0, 1) * N,
          i0 = Math.floor(k);
        out.set(0, 0, 0);
        let sum = 0;
        for (let q = Math.max(0, i0 - wide); q <= Math.min(N, i0 + 1 + wide); q++) {
          const w = Math.max(0, wide + 1 - Math.abs(q - k));
          out.addScaledVector(list[q], w);
          sum += w;
        }
        return out.multiplyScalar(1 / sum);
      };
      const face = (t, out) => mean(faces, t, out).normalize(),
        n = new Vec(),
        path = lift => (t, out) =>
          mean(places, t, out, 2).addScaledVector(
            face(t, n),
            lift + 0.0115 * (1 - smooth(0.13, 0.22, t)) + over * smooth(0.45, 0.55, t) * (1 - smooth(0.75, 0.85, t))
          );
      kit.strap(path(0.0045), face, 0.044, 0.0065, { steps: 60, slot: slot.black, long: 0.8 });
      kit.strap(path(0.0085), face, 0.025, 0.0028, { steps: 60, slot: slot.webbing, long: 0.8 });
      const b = path(0.011)(0.14, new Vec());
      kit.box(0.034, 0.026, 0.007, 0.0025, stand(b, line.getTangent(0.14), face(0.14, new Vec())), { slot: slot.plastic });
    }
    // where they meet the hang strap: a sewn patch and its plate
    kit.sheet(
      18,
      18,
      (u, v, out) => {
        const x = (u - 0.5) * 2,
          y = (v - 0.5) * 2,
          k = Math.pow(1 - 0.5 * x * x * y * y, 0.5),
          high = 0.03 * Math.pow(Math.max(0, 1 - Math.max(Math.abs(x), Math.abs(y)) ** 5), 0.5);
        return out.set(-x * 0.05 * k, 0.112 + high, 0.32 + y * 0.075 * k);
      },
      { slot: slot.black, turn: true, ao: (u, v) => 0.7 + 0.3 * smooth(0, 0.2, Math.min(u, 1 - u, v, 1 - v)) }
    );
  }
  // The apron's lower part lies on each thigh and goes with it, and the loop that holds it there. at: the thigh's bone.
  function onThigh(kit, sd, at) {
    const B = { bone: at },
      cloth = { slot: slot.apron, at: (u, v) => [u * 0.25, v * 0.3], ...B },
      f = lift => (u, v, out) => {
        const s = lerp(-0.055, 0.215, v),
          a = lerp(0.545, 0.955, u) * TAU,
          r = 0.102 - 0.006 * smooth(0.02, 0.2, s) + 0.0025 * vnoise(u * 4 + sd, v * 4) + lift;
        return out.set(r * Math.cos(a), s, r * 1.06 * Math.sin(a));
      };
    kit.sheet(34, 22, f(0), { ...cloth, turn: true });
    kit.sheet(18, 12, f(-0.003), { ...cloth, ao: 0.4 });
    kit.tube(
      (t, out) => f(-0.0015)(t, 1, out),
      (t, out) => out.set(0, 1, 0),
      0.0033,
      { steps: 34, seg: 8, slot: slot.apron, ...B }
    );
    for (const u of [0, 1])
      kit.tube(
        (t, out) => f(-0.0015)(u, t, out),
        (t, out) => out.set(1, 0, 0),
        0.0033,
        { steps: 20, seg: 8, slot: slot.apron, ...B }
      );
    kit.strap(
      (t, out) => {
        const a = t * TAU,
          front = smooth(-0.35, -0.8, Math.sin(a)),
          r = 0.0925 + 0.009 * front;
        return out.set(r * Math.cos(a), 0.13 + 0.012 * Math.sin(a), r * 1.06 * Math.sin(a));
      },
      (t, out) => out.set(Math.cos(t * TAU), 0, Math.sin(t * TAU)),
      0.036,
      0.005,
      { steps: 44, slot: slot.webbing, long: 0.58, ...B }
    );
  }

  /* ---------- The head: a face, sunglasses and an open helmet ----------
     In the head's own frame: the face to -z, the crown to +y. */
  function face(kit, bone) {
    const oval = (x, y, z, rx, ry, rz) => (Math.hypot(x / rx, y / ry, z / rz) - 1) * Math.min(rx, ry, rz),
      melt = (a, b, k) => {
        const h = Math.max(k - Math.abs(a - b), 0) / k;
        return Math.min(a, b) - h * h * k * 0.25;
      },
      stick = (x, y, z, a, b, ra, rb) => {
        const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
          t = limit(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), 0, 1);
        return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - lerp(ra, rb, t);
      };
    kit.blob(
      (X_, y, z) => {
        const x = Math.abs(X_);
        let d = oval(x, y - 0.022, z - 0.008, 0.077, 0.094, 0.094);
        d = melt(d, oval(x, y + 0.05, z + 0.034, 0.054, 0.066, 0.056), 0.05); // jaw
        d = melt(d, oval(x, y + 0.099, z + 0.068, 0.02, 0.015, 0.017), 0.028); // chin
        d = melt(d, oval(x - 0.041, y + 0.036, z + 0.056, 0.02, 0.018, 0.018), 0.03); // cheeks
        d = melt(d, oval(x, y - 0.03, z + 0.08, 0.05, 0.012, 0.014), 0.025); // brow
        d = melt(d, stick(x, y, z, [0, 0.012, -0.09], [0, -0.024, -0.108], 0.0065, 0.0095), 0.016); // nose
        d = melt(d, oval(x - 0.009, y + 0.028, z + 0.099, 0.0075, 0.0065, 0.009), 0.009);
        d = melt(d, oval(x, y + 0.059, z + 0.087, 0.021, 0.0055, 0.0085), 0.009); // lips
        d = melt(d, oval(x, y + 0.069, z + 0.086, 0.017, 0.006, 0.0085), 0.007);
        d = melt(d, oval(x - 0.079, y + 0.008, z - 0.012, 0.0065, 0.029, 0.017), 0.008); // ears
        return melt(d, stick(x, y, z, [0, -0.03, 0.015], [0, -0.09, 0.022], 0.052, 0.044), 0.03); // into the neck
      },
      [-0.1, -0.15, -0.13],
      [0.1, 0.13, 0.115],
      0.0062,
      { slot: slot.skin, bone }
    );
    // the glasses: two dark lenses that wrap round, their rim and their arms
    const lens = (az, y, out, lift = 0) => out.set(Math.sin(az) * (0.0885 + lift), y, -Math.cos(az) * (0.116 + lift) + 0.005);
    for (const sd of [-1, 1]) {
      const low = q => -0.004 - 0.018 * Math.sin(Math.PI * Math.pow(q, 0.75)),
        high = q => 0.023 + 0.003 * Math.sin(Math.PI * q),
        az = q => sd * lerp(0.1, 1.12, q);
      kit.sheet(18, 8, (u, v, out) => lens(az(u), lerp(low(u), high(u), v), out), { slot: slot.visor, bone, turn: sd > 0 });
      kit.tube(
        (t, out) => {
          const q = t < 0.5 ? t * 2 : 2 - t * 2;
          return lens(az(q), t < 0.5 ? low(q) : high(q), out, 0.0008);
        },
        (t, out) => out.set(0, 1, 0.01),
        0.0019,
        { steps: 44, seg: 7, slot: slot.plastic, bone }
      );
      kit.tube(
        (t, out) => out.set(sd * lerp(0.0805, 0.0865, smooth(0, 0.4, t)), lerp(0.017, 0.006, t * t), lerp(-0.043, 0.03, t)),
        (t, out) => out.set(0, 1, 0),
        0.0024,
        { steps: 12, seg: 7, slot: slot.plastic, bone }
      );
    }
    kit.tube(
      (t, out) => lens(lerp(-0.12, 0.12, t), 0.013 + 0.004 * Math.sin(Math.PI * t), out, 0.001),
      (t, out) => out.set(0, 1, 0),
      0.0022,
      {
        steps: 10,
        seg: 7,
        slot: slot.plastic,
        bone
      }
    );
  }
  function openHelmet(kit, bone) {
    const edge = a => 0.014 - 0.036 * Math.cos(a) - 0.01 * Math.exp(-(((Math.abs(((a / Math.PI) % 2) - 1) - 0.5) / 0.14) ** 2)), // high over the brow, low at the neck
      lid = lift => (u, v, out) => {
        const a = u * TAU,
          b = (v * Math.PI) / 2,
          c = Math.cos(b),
          s = Math.sin(a),
          k = Math.cos(a),
          e = edge(a);
        return out.set(s * c * (0.111 + lift), e + (0.1385 + lift - e) * Math.sin(b), k * c * ((k > 0 ? 0.14 : 0.126) + lift) + 0.004);
      };
    kit.sheet(64, 26, lid(0), { slot: slot.lid, bone });
    kit.sheet(40, 14, lid(-0.011), { slot: slot.black, bone, turn: true, ao: 0.45 });
    // the rim between them
    kit.tube(
      (t, out) => lid(-0.0055)(t, 0, out),
      (t, out) => out.set(0, 1, 0),
      0.0062,
      { steps: 72, seg: 10, slot: slot.rubber, bone }
    );
    // four vents and the straps' rivets
    for (const [az, up] of [
      [-0.35, 0.8],
      [0.35, 0.8],
      [-0.35, 1.12],
      [0.35, 1.12]
    ]) {
      // prettier-ignore
      const at = (t, out, lift) => lid(lift)((Math.PI + az * (1 + 0.3 * t)) / TAU, (up + t * 0.1) / (Math.PI / 2), out);
      kit.strap(
        (t, out) => at(t * 2 - 1, out, 0.0004),
        (t, out) => at(t * 2 - 1, out, 0).normalize(),
        0.012,
        0.003,
        { steps: 8, slot: slot.black, bone }
      );
    }
    for (const sd of [-1, 1]) {
      const pts = (z, x) =>
          new THREE.CatmullRomCurve3(
            [
              [sd * 0.1, 0.02, z],
              [sd * x, -0.035, z * 0.4 - 0.002],
              [sd * 0.063, -0.082, -0.022],
              [sd * 0.032, -0.118, -0.052],
              [0, -0.124, -0.062]
            ].map(p => new Vec(...p))
          ),
        front = pts(-0.035, 0.0885),
        back = pts(0.05, 0.0905);
      for (const c of [front, back])
        kit.strap(
          (t, out) => c.getPoint(t, out),
          (t, out) => out.set(sd, -0.9 * t * t, -0.4 * t).normalize(),
          0.014,
          0.0026,
          {
            steps: 24,
            slot: slot.webbing,
            bone,
            long: 0.2
          }
        );
    }
    kit.box(0.026, 0.017, 0.008, 0.003, new THREE.Matrix4().makeRotationX(-0.5).setPosition(0.022, -0.121, -0.057), {
      slot: slot.plastic,
      bone
    });
  }

  /* ---------- Sneakers ----------
     In the foot's frame of craft-pilot.js: the ankle in the middle, the toes to -z. down: m from the ankle to the ground. */
  function sneaker(kit, bone, down) {
    const B = { bone },
      last = [
        [0.07, 0.0, 0, 0, -0.03],
        [0.064, 0.024, 0.04, 0.05, -0.03],
        [0.03, 0.035, 0.052, 0.05, -0.03],
        [-0.01, 0.037, 0.05, 0.05, -0.034],
        [-0.055, 0.039, 0.04, 0.044, -0.04],
        [-0.105, 0.0445, 0.022, 0.038, -0.045],
        [-0.15, 0.0455, 0.012, 0.034, -0.048],
        [-0.186, 0.033, 0.005, 0.03, -0.05],
        [-0.2, 0.0, 0, 0, -0.052]
      ];
    kit.loft(last, { slot: slot.sneaker, seg: 28, steps: 30, square: 2.4, turn: true, ...B });
    kit.loft(
      last.map(([z, w]) => [z * 1.035, w ? w + 0.005 : 0, 0.015, 0.014, -down + 0.015]),
      { slot: slot.white, seg: 22, steps: 18, square: 5, turn: true, ...B }
    );
    // the collar, and a sock in it
    const ring = r => (u, t, xy) => {
      xy[0] = Math.cos(u * TAU) * r(t);
      xy[1] = Math.sin(u * TAU) * r(t) * 1.2;
    };
    kit.sweep((t, out) => out.set(0, lerp(-0.012, 0.034, t), 0.014), (t, out) => out.set(0, 0, 1), ring(t => 0.0405 + 0.003 * Math.sin(t * Math.PI) - 0.006 * smooth(0.85, 1, t)), {
      slot: slot.sneaker, seg: 28, steps: 9, round: 0.28, long: 0.05, ...B
    }); // prettier-ignore
    kit.sweep(
      (t, out) => out.set(0, lerp(0.02, 0.075, t), 0.012),
      (t, out) => out.set(0, 0, 1),
      ring(() => 0.035),
      {
        slot: slot.black,
        seg: 22,
        steps: 6,
        round: 0.24,
        long: 0.1,
        ...B
      }
    );
    // laces, over the tongue
    for (let i = 0; i < 5; i++)
      kit.tube(
        (t, out) => {
          const a = (t - 0.5) * 1.7,
            z = -0.03 - i * 0.016;
          return out.set(
            Math.sin(a) * 0.03,
            -0.034 + (0.05 - i * 0.0068) * Math.pow(Math.max(0, Math.cos(a)), 0.7),
            z - 0.005 * Math.cos(a)
          );
        },
        (t, out) => out.set(0, 1, 0),
        0.0023,
        { steps: 12, seg: 6, slot: slot.white, ...B }
      );
  }
  X.apronWear = { trunk, apron, onThigh, face, openHelmet, sneaker };
})();
