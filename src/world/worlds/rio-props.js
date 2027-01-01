/* Small things for the Rio map (docs/RIO.md, "People and things"): people, hang gliders on the ground, sunshades, beach chairs, kiosks, nets and rocks.
   All of them are plain shapes of a few triangles with a colour each, gathered in a pile that becomes ONE mesh, so that hundreds of them cost one draw.
   Nothing here knows the map: the callers (rio-beach.js, rio-launch.js, rio-christ.js) say where each thing stands.

   pile(): a pile. S.at(x, y, z, turn, size, lean) sets where the next shapes go: turn about the vertical (0: the thing looks to +z, south), then lean
     forward. S.tube, S.ball, S.box, S.tri and S.quad add shapes in the thing's own metres (x to its right, y up, z forward). S.mesh() gives the mesh.
   person(S, pose, look): one person, 1.75 m tall at size 1. pose: a name from POSES. look: { skin, top (0: bare), bottom, hair, shoes (0: none), long (trousers) }.
   anyone(rand, kind): a look by chance. kind 'beach': swimwear and bare feet; 'town': shirts, trousers or shorts, shoes.
   glider(S, sail, edge): a hang glider set up, standing on its base tube and its keel's end. bag(S, hex): one rolled up in its bag.
   shade(S, hex, hex2), chair(S, hex), towel(S, hex), kiosk(S), net(S), board(S, hex), rock(S, rand, size).
   Uses: util/util.js, THREE. Used by: world/worlds/rio-beach.js, rio-launch.js, rio-christ.js. */
(function () {
  'use strict';
  const U = SW.util,
    tones = new Map(),
    tone = hex => tones.get(hex) || (tones.set(hex, U.lin(hex)), tones.get(hex));
  let ICO = null; // the corners of a ball of 20 faces

  function pile() {
    const P = [],
      C = [],
      M = new THREE.Matrix4(),
      v = new THREE.Vector3(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler(),
      s = new THREE.Vector3(),
      a3 = new THREE.Vector3(),
      b3 = new THREE.Vector3(),
      n1 = new THREE.Vector3(),
      n2 = new THREE.Vector3(),
      d = new THREE.Vector3();
    const S = {
      at(x, y, z, turn = 0, size = 1, lean = 0) {
        M.compose(v.set(x, y, z), q.setFromEuler(e.set(lean, turn, 0, 'YXZ')), s.set(size, size, size));
        return S;
      },
      // k: how light (1: the colour as it is)
      tri(a, b, c, hex, k = 1) {
        const col = tone(hex);
        for (const p of [a, b, c]) {
          v.set(p[0], p[1], p[2]).applyMatrix4(M);
          P.push(v.x, v.y, v.z);
          C.push(col.r * k, col.g * k, col.b * k);
        }
      },
      quad(a, b, c, d4, hex, k) {
        S.tri(a, b, c, hex, k);
        S.tri(a, c, d4, hex, k);
      },
      // A round bar from a to b, ra and rb thick at its ends, with `sides` faces; cap: closed at b
      tube(a, b, ra, rb, hex, sides = 5, cap = true) {
        a3.fromArray(a);
        b3.fromArray(b);
        d.subVectors(b3, a3).normalize();
        n1.set(0, 1, 0);
        if (Math.abs(d.y) > 0.9) n1.set(1, 0, 0);
        n1.cross(d).normalize();
        n2.crossVectors(d, n1);
        const ring = (c, r) =>
          Array.from({ length: sides }, (_, i) => {
            const w = (i / sides) * 6.2832,
              cs = Math.cos(w) * r,
              sn = Math.sin(w) * r;
            return [c.x + n1.x * cs + n2.x * sn, c.y + n1.y * cs + n2.y * sn, c.z + n1.z * cs + n2.z * sn];
          });
        const A = ring(a3, ra),
          B = ring(b3, rb);
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          S.quad(A[i], A[j], B[j], B[i], hex, i * 2 < sides ? 1 : 0.86);
          if (cap) S.tri(B[i], B[j], b, hex);
        }
      },
      // A ball round c: r wide, r * tall high, r * deep deep
      ball(c, r, hex, tall = 1, deep = 1) {
        ICO = ICO || new THREE.IcosahedronGeometry(1, 0).toNonIndexed().attributes.position.array;
        for (let i = 0; i < ICO.length; i += 9) {
          const p = k => [c[0] + ICO[i + k] * r, c[1] + ICO[i + k + 1] * r * tall, c[2] + ICO[i + k + 2] * r * deep];
          S.tri(p(0), p(3), p(6), hex, 0.86 + 0.14 * ICO[i + 1]);
        }
      },
      // A box round c, [wide, high, deep], turned by `turn` about the vertical
      box(c, [w, h, l], hex, turn = 0) {
        const cs = Math.cos(turn),
          sn = Math.sin(turn),
          p = (x, y, z) => [c[0] + (x * w * cs + z * l * sn) / 2, c[1] + (y * h) / 2, c[2] + (z * l * cs - x * w * sn) / 2];
        S.quad(p(-1, 1, -1), p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), hex, 1);
        S.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), hex, 0.9);
        S.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), hex, 0.8);
        S.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), hex, 0.86);
        S.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), hex, 0.84);
      },
      triangles: () => P.length / 9,
      mesh() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
        g.computeVertexNormals();
        const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
        mesh.userData.ownColours = true; // (for Max, which takes a two-sided mesh with colours in its points for a piece of ground: render/ultra/max-build.js)
        return mesh;
      }
    };
    return S;
  }

  /* ---------- People ---------- */
  // Where the joints are, m: hip, neck, head, then for the left and the right side knee, foot, elbow, hand. The left side is at -x
  const both = (knee, foot, elbow, hand) => ({
    L: { knee, foot, elbow, hand },
    R: {
      knee: [-knee[0], knee[1], knee[2]],
      foot: [-foot[0], foot[1], foot[2]],
      elbow: [-elbow[0], elbow[1], elbow[2]],
      hand: [-hand[0], hand[1], hand[2]]
    }
  });
  const UP = { hip: [0, 0.93, 0], neck: [0, 1.47, 0], head: [0, 1.63, 0.01] },
    LEGS = [[-0.1, 0.5, 0.01], [-0.11, 0.04, 0]], // prettier-ignore
    POSES = {
      stand: { ...UP, ...both(...LEGS, [-0.25, 1.14, -0.01], [-0.24, 0.88, 0.05]) },
      hips: { ...UP, ...both(...LEGS, [-0.37, 1.17, -0.06], [-0.19, 1.0, 0.02]) },
      photo: { ...UP, ...both(...LEGS, [-0.2, 1.26, 0.18], [-0.06, 1.53, 0.34]) }, // a camera held up
      wide: { ...UP, ...both(...LEGS, [-0.5, 1.45, 0], [-0.8, 1.47, 0]) }, // arms out, as the statue
      look: {
        ...UP,
        ...both(...LEGS, [-0.25, 1.14, -0.01], [-0.24, 0.88, 0.05]),
        R: { knee: [0.1, 0.5, 0.01], foot: [0.11, 0.04, 0], elbow: [0.3, 1.38, 0.12], hand: [0.13, 1.62, 0.16] }
      }, // a hand over the eyes
      wave: {
        ...UP,
        ...both(...LEGS, [-0.25, 1.14, -0.01], [-0.24, 0.88, 0.05]),
        R: { knee: [0.1, 0.5, 0.01], foot: [0.11, 0.04, 0], elbow: [0.33, 1.56, 0], hand: [0.4, 1.86, 0.02] }
      },
      walk: {
        ...UP,
        L: { knee: [-0.1, 0.52, 0.15], foot: [-0.1, 0.05, 0.26], elbow: [-0.24, 1.15, -0.1], hand: [-0.23, 0.92, -0.2] },
        R: { knee: [0.1, 0.5, -0.05], foot: [0.1, 0.1, -0.27], elbow: [0.24, 1.16, 0.1], hand: [0.22, 0.96, 0.24] }
      },
      surf: {
        hip: [0, 0.68, 0],
        neck: [0, 1.18, 0.1],
        head: [0, 1.33, 0.13], // prettier-ignore
        L: { knee: [-0.22, 0.4, 0.08], foot: [-0.36, 0.05, 0], elbow: [-0.45, 1.1, 0.1], hand: [-0.72, 1.02, 0.12] },
        R: { knee: [0.2, 0.4, 0.08], foot: [0.3, 0.05, 0], elbow: [0.45, 1.16, 0.05], hand: [0.7, 1.2, 0] }
      },
      sit: {
        hip: [0, 0.12, 0],
        neck: [0, 0.62, -0.13],
        head: [0, 0.78, -0.1],
        ...both([-0.12, 0.42, 0.32], [-0.13, 0.04, 0.55], [-0.25, 0.36, -0.22], [-0.27, 0.03, -0.33])
      },
      chair: {
        hip: [0, 0.36, 0],
        neck: [0, 0.86, -0.16],
        head: [0, 1.02, -0.14],
        ...both([-0.11, 0.44, 0.4], [-0.12, 0.04, 0.52], [-0.25, 0.58, 0], [-0.22, 0.5, 0.26])
      },
      astride: {
        hip: [0, 0.1, 0],
        neck: [0, 0.62, 0.04],
        head: [0, 0.78, 0.06],
        ...both([-0.24, 0.02, 0.3], [-0.27, -0.4, 0.2], [-0.25, 0.36, 0.06], [-0.2, 0.16, 0.26])
      }, // on a board in the water
      lie: {
        hip: [0, 0.11, 0],
        neck: [0, 0.13, -0.55],
        head: [0, 0.15, -0.72], // prettier-ignore
        L: { knee: [-0.1, 0.11, 0.43], foot: [-0.11, 0.05, 0.86], elbow: [-0.25, 0.09, -0.28], hand: [-0.27, 0.07, 0] },
        R: { knee: [0.1, 0.36, 0.34], foot: [0.1, 0.05, 0.6], elbow: [0.36, 0.09, -0.62], hand: [0.14, 0.1, -0.86] }
      }
    };
  const SKIN = [0xe6b492, 0xd29a70, 0xb07a52, 0x8a5a3a, 0x6a452c, 0xdca885],
    HAIR = [0x1a1511, 0x33251a, 0x5e4226, 0x151515, 0xb8954f, 0x2a1d14],
    SWIM = [0xd8372f, 0x1f6fb5, 0xf0b321, 0x16181c, 0xe86aa0, 0xf4f1e8, 0x0f8f8a, 0xe8743b, 0x6a3fa0],
    SHIRT = [0xf4f1e8, 0xd8372f, 0x2a64a8, 0xf0b321, 0x30343a, 0x8fc1e3, 0xe8743b, 0xbfd8c8, 0xe86aa0],
    LEGWEAR = [0x2c3a52, 0x3a3f46, 0xb9ad93, 0x22262c, 0x6f7f95, 0xe9e6dc];
  function anyone(rand, kind) {
    const pick = list => list[(rand() * list.length) | 0],
      beach = kind === 'beach';
    return {
      skin: pick(SKIN),
      hair: pick(HAIR),
      top: beach ? (rand() < 0.45 ? 0 : pick(SWIM)) : pick(SHIRT),
      bottom: beach ? pick(SWIM) : pick(LEGWEAR),
      long: !beach && rand() < 0.45,
      shoes: beach ? 0 : rand() < 0.5 ? 0xe9e6dc : 0x2a2a2e,
      hat: rand() < (beach ? 0.12 : 0.2) ? pick(SHIRT) : 0
    };
  }
  function person(S, pose, look) {
    const J = POSES[pose] || POSES.stand,
      { hip, neck, head } = J,
      t = [neck[0] - hip[0], neck[1] - hip[1], neck[2] - hip[2]],
      tl = Math.hypot(...t),
      along = k => [hip[0] + t[0] * k, hip[1] + t[1] * k, hip[2] + t[2] * k],
      top = look.top || look.skin;
    S.tube(along(-0.12), along(0.24), 0.14, 0.155, look.bottom, 6, false);
    S.tube(along(0.24), along(0.97), 0.15, 0.175, top, 6, true);
    S.tube(neck, head, 0.05, 0.05, look.skin, 4, false);
    S.ball(head, 0.105, look.skin, 1.16);
    const back = [head[0] - (t[2] / tl) * 0.0, head[1] + 0.035 * (t[1] / tl), head[2] - 0.03 * (t[1] / tl) + 0.035 * (t[2] / tl)];
    if (look.hat) S.ball([back[0], back[1] + 0.02, back[2]], 0.125, look.hat, 0.8);
    else S.ball(back, 0.112, look.hair, 1.02);
    for (const [side, sx] of [
      ['L', -1],
      ['R', 1]
    ]) {
      // prettier-ignore
      const j = J[side],
        sh = along(0.93),
        hp = along(0);
      sh[0] += sx * 0.2;
      hp[0] += sx * 0.09;
      S.tube(sh, j.elbow, 0.052, 0.043, top, 5, false);
      S.tube(j.elbow, j.hand, 0.04, 0.034, look.skin, 5, true);
      S.tube(hp, j.knee, 0.078, 0.06, look.bottom, 5, false);
      S.tube(j.knee, j.foot, 0.055, 0.042, look.long ? look.bottom : look.skin, 5, false);
      const toe =
        Math.abs(j.knee[1] - j.foot[1]) > 0.2
          ? [j.foot[0], j.foot[1] - 0.01, j.foot[2] + 0.15]
          : [j.foot[0], j.foot[1] + 0.13, j.foot[2] + 0.06];
      S.tube(j.foot, toe, 0.045, 0.035, look.shoes || look.skin, 4, true);
    }
  }

  /* ---------- Hang gliders ---------- */
  // Set up and parked: on the base tube (at 0, 0, 0.55) and the end of the keel, nose up and looking to +z. Span 10 m
  function glider(S, sail, edge) {
    const lean = 0.6, // rad: how steeply the keel stands
      ky = Math.sin(lean),
      kz = Math.cos(lean),
      tail = [0, 0.04, -1.55],
      // a: m along the keel from its end; x: to the side; n: over the keel
      at = (a, x, n) => [x, tail[1] + a * ky + n * kz, tail[2] + a * kz - n * ky],
      nose = at(3.7, 0, 0),
      apex = at(2.15, 0, 0);
    S.tube(tail, nose, 0.028, 0.028, 0x9aa0a6, 4);
    for (const sx of [-1, 1]) {
      const tip = at(1.25, sx * 5, 0.05),
        fold = at(3.05, 0, 0.02),
        mid = at(0.75, sx * 2.5, 0.16),
        root = at(0.25, 0, 0.03);
      S.tri(nose, tip, fold, edge, 1);
      S.tri(fold, tip, mid, sail, sx < 0 ? 1 : 0.93);
      S.tri(fold, mid, root, sail, sx < 0 ? 0.96 : 0.9);
      S.tube(nose, tip, 0.03, 0.022, edge, 4, false);
      S.tube(apex, [sx * 0.72, 0.03, 0.55], 0.018, 0.018, 0x2a2c30, 4, false);
    }
    S.tube([-0.72, 0.03, 0.55], [0.72, 0.03, 0.55], 0.02, 0.02, 0x2a2c30, 4, false);
    S.tube(apex, at(2.15, 0, 1.15), 0.016, 0.016, 0x9aa0a6, 4, false);
  }
  // Rolled up in its bag, 5.5 m long, along z
  function bag(S, hex) {
    S.tube([0, 0.16, -2.75], [0, 0.16, 2.75], 0.13, 0.17, hex, 6, true);
  }

  /* ---------- On the beach ---------- */
  // A sunshade of two colours in eight fields, 2.1 m high
  function shade(S, hex, hex2 = hex, r = 1.3) {
    const tip = [0, 2.42, 0],
      rim = i => [r * Math.cos(i * 0.7854), 2.02, r * Math.sin(i * 0.7854)];
    for (let i = 0; i < 8; i++) S.tri(tip, rim(i), rim(i + 1), i % 2 ? hex2 : hex, 0.88 + 0.12 * Math.cos(i * 0.7854 - 1));
    S.tube([0, 0, 0], [0, 2.4, 0], 0.025, 0.025, 0xe8e6e0, 4, false);
  }
  // A low beach chair that looks to +z
  function chair(S, hex) {
    S.quad([-0.28, 0.3, -0.1], [0.28, 0.3, -0.1], [0.28, 0.24, 0.45], [-0.28, 0.24, 0.45], hex, 1);
    S.quad([-0.28, 0.3, -0.1], [0.28, 0.3, -0.1], [0.28, 0.86, -0.42], [-0.28, 0.86, -0.42], hex, 0.88);
    for (const x of [-0.29, 0.29]) {
      S.tube([x, 0, 0.42], [x, 0.5, -0.24], 0.016, 0.016, 0xe8e6e0, 3, false);
      S.tube([x, 0, -0.3], [x, 0.3, 0.1], 0.016, 0.016, 0xe8e6e0, 3, false);
    }
  }
  function towel(S, hex, hex2 = 0xf4f1e8) {
    for (let i = 0; i < 4; i++)
      S.quad(
        [-0.45, 0.025, -0.95 + i * 0.475],
        [0.45, 0.025, -0.95 + i * 0.475],
        [0.45, 0.025, -0.475 + i * 0.475],
        [-0.45, 0.025, -0.475 + i * 0.475],
        i % 2 ? hex2 : hex
      );
  }
  // A beach kiosk: a small white house under a wide flat roof, with tables under sunshades on its seaward side (+z)
  function kiosk(S, hex) {
    S.box([0, 1.3, 0], [4.6, 2.6, 3], 0xf2efe6);
    S.box([0, 1.15, 1.52], [3.6, 0.9, 0.08], 0x33383d); // (its open counter)
    S.box([0, 2.05, 1.55], [4.6, 0.5, 0.1], hex);
    S.box([0, 2.75, 0.5], [7.4, 0.22, 6], 0xf7f5ee);
    S.box([0, 2.62, 0.5], [7.5, 0.1, 6.1], hex);
    for (const x of [-3.4, 3.4]) S.tube([x, 0, 3.2], [x, 2.66, 3.2], 0.06, 0.06, 0xd8d4c8, 4, false);
    for (const [x, z] of [
      [-3.6, 5.6],
      [0, 6.4],
      [3.6, 5.6]
    ]) {
      // prettier-ignore
      S.tube([x, 0, z], [x, 0.72, z], 0.04, 0.04, 0xd8d4c8, 4, false);
      S.tube([x, 0.72, z], [x, 0.76, z], 0.45, 0.45, 0xf4f1e8, 8, true);
    }
  }
  // A volleyball net across x, 9 m wide
  function net(S) {
    for (const x of [-4.7, 4.7]) S.tube([x, 0, 0], [x, 2.55, 0], 0.045, 0.045, 0xe8e6e0, 4, false);
    S.quad([-4.7, 2.43, 0], [4.7, 2.43, 0], [4.7, 2.36, 0], [-4.7, 2.36, 0], 0xf7f5ee);
    S.quad([-4.7, 1.5, 0], [4.7, 1.5, 0], [4.7, 1.46, 0], [-4.7, 1.46, 0], 0xf7f5ee);
    for (let x = -4.5; x <= 4.51; x += 0.5) S.quad([x, 2.4, 0], [x + 0.03, 2.4, 0], [x + 0.03, 1.48, 0], [x, 1.48, 0], 0xdad8d0);
    for (let y = 1.72; y < 2.3; y += 0.23) S.quad([-4.7, y, 0], [4.7, y, 0], [4.7, y - 0.025, 0], [-4.7, y - 0.025, 0], 0xdad8d0);
  }
  // A surfboard along z, its deck at y = 0.06
  function board(S, hex) {
    S.ball([0, 0.02, 0], 0.27, hex, 0.17, 3.6);
  }
  // A granite boulder of about `size` m, half in the ground
  function rock(S, rand, size) {
    ICO = ICO || new THREE.IcosahedronGeometry(1, 0).toNonIndexed().attributes.position.array;
    const bump = new Map(),
      at = i => {
        const key = `${ICO[i].toFixed(2)},${ICO[i + 1].toFixed(2)},${ICO[i + 2].toFixed(2)}`;
        if (!bump.has(key)) bump.set(key, 0.72 + 0.5 * rand());
        const k = bump.get(key) * size;
        return [ICO[i] * k * 1.25, ICO[i + 1] * k * 0.7 + 0.15 * size, ICO[i + 2] * k];
      };
    for (let i = 0; i < ICO.length; i += 9) {
      const up = (ICO[i + 1] + ICO[i + 4] + ICO[i + 7]) / 3;
      S.tri(at(i), at(i + 3), at(i + 6), up > 0.5 ? 0x8d8377 : up > -0.1 ? 0x7d7066 : 0x5e564e, 0.9 + 0.2 * rand());
    }
  }
  SW.rioProps = {
    pile,
    person,
    anyone,
    POSES,
    glider,
    bag,
    shade,
    chair,
    towel,
    kiosk,
    net,
    board,
    rock,
    SAILS: [0xd8372f, 0x1f6fb5, 0xf0b321, 0xf4f1e8, 0xe8743b, 0x0f8f8a, 0x6a3fa0]
  };
})();
