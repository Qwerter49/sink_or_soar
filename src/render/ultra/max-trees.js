/* Max graphics: the trees near you.
   The places, sizes and kinds of the trees are forest.js's; this file gives them other shapes and another material:
     - A tree is grown as a skeleton (grow): a trunk with a flare at its foot, limbs, side branches, and sprays of leaves on them. The four
       levels of detail come from the same skeleton, so a tree keeps its shape when one takes over from another.
     - The trees within NEAR m of the camera are drawn whole: every branch, leaves as bent sprays (max-leaves.js has their pictures), one mesh
       for each kind, filled anew as you move (near, frame). In their patches those same trees fade out in the shader (uNear).
     - Leaves are lit one by one: a leaf that faces the sun is bright, one with the sun behind it glows, and what is deep in the crown is dim.
       There is no dark core to show through.
     - Sizes of leaves and trunks are true metres however the game stretches a tree (attribute corner).
   Under and beside the trees grow bushes and ferns (bushesFor). You cannot hit them.

   To change: NEAR (m), DETAIL (how many sprays and how large at each level), GREEN (colours), bushesFor.
   Uses: render/ultra/core.js, textures.js, max-leaves.js, util/util.js, render/cloud-shade.js, THREE. Used by: render/ultra/forest.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    { makeRand, lerp, smooth, hash } = SW.util,
    V3 = THREE.Vector3;
  const NEAR = 40, // m: whole trees within this of the camera
    BAND = 5, // m: over which one form fades into the other
    MOST = 260; // whole trees of one kind at most
  // Sprays of each level: every how many-th of the skeleton's, their half size (m)
  const DETAIL = [
    { every: 1, half: 0.72 }, // whole
    { every: 1.7, half: 0.8 }, // to 80 m
    { every: 4.2, half: 1.2 }, // to 270 m
    { every: 15, half: 2.0 } // beyond
  ];

  /* ---------- Shapes ---------- */
  const CORE = -100; // uv.x of the dark inside of far trees
  function builder() {
    const pos = [],
      corner = [],
      nor = [],
      uv = [],
      aux = [], // r: how much light reaches it, g: how much the wind moves it, b: random (bark: 0 oak, 1 pine)
      idx = [];
    const at = () => pos.length / 3;
    const put = (p, c, n, u, v, a, b, d) => {
      pos.push(p.x, p.y, p.z);
      corner.push(c.x, c.y, c.z);
      nor.push(n.x, n.y, n.z);
      uv.push(u, v);
      aux.push(a, b, d);
    };
    const q = new V3(),
      m = new V3(),
      side = new V3(),
      face = new V3();
    return {
      /* A spray at b (tree units) that reaches out along d, its face toward f, lit as a part of a round crown whose surface faces n there.
         half: half its size (m). bend 1: folded along its twig and drooping at the tip; 0: one flat card, centred on b. */
      spray(b, d, f, n, half, cell, light, sway, rnd, bend) {
        side.crossVectors(d, f).normalize();
        face.crossVectors(side, d).normalize();
        const flip = rnd > 0.5 ? -1 : 1,
          x0 = (cell % 4) / 4,
          y0 = cell < 4 ? 0.5 : 0,
          cols = bend ? [-1, 0, 1] : [-1, 1],
          rows = bend ? [0, 0.5, 1] : [0, 1],
          i0 = at();
        for (const v of rows)
          for (const u of cols) {
            q.copy(d)
              .multiplyScalar((bend ? 2 * v : 2 * v - 1) * half)
              .addScaledVector(side, u * half)
              .addScaledVector(face, bend ? -half * (0.3 * Math.abs(u) + bend * v * v) : 0);
            m.copy(n)
              .addScaledVector(side, u * 0.3)
              .addScaledVector(d, (v - 0.5) * 0.5)
              .normalize();
            put(
              b,
              q,
              m,
              x0 + 0.25 * (0.004 + 0.992 * (0.5 + 0.5 * u * flip)),
              y0 + 0.5 * (0.004 + 0.992 * v),
              light,
              sway * (0.4 + 0.6 * v),
              rnd
            );
          }
        const w = cols.length;
        for (let j = 0; j + 1 < rows.length; j++)
          for (let i = 0; i + 1 < w; i++) {
            const k = i0 + j * w + i;
            idx.push(k, k + 1, k + w, k + 1, k + w + 1, k + w);
          }
      },
      // A branch through pts, r(t) thick (m), t 0..1 along it. around: bark pictures round it; tall: m of tree for one picture along it
      limb(pts, r, sides, around, tall, pineBark, light) {
        const i0 = at();
        let run = 0;
        const X1 = new V3(),
          Z1 = new V3(),
          c = new V3(),
          n = new V3();
        pts.forEach((p, k) => {
          const d = new V3().subVectors(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(0, k - 1)]).normalize();
          if (k) run += pts[k].distanceTo(pts[k - 1]);
          else X1.set(Math.abs(d.x) > 0.9 ? 0 : 1, 0, Math.abs(d.x) > 0.9 ? 1 : 0);
          Z1.crossVectors(X1, d).normalize();
          X1.crossVectors(d, Z1).normalize();
          for (let i = 0; i <= sides; i++) {
            const a = (i / sides) * 6.28319,
              R = r(k / (pts.length - 1), a);
            n.set(0, 0, 0).addScaledVector(X1, Math.cos(a)).addScaledVector(Z1, Math.sin(a));
            put(p, c.copy(n).multiplyScalar(R), n, -1 - (i / sides) * around, run / tall, light(p), 0, pineBark);
          }
          if (k)
            for (let i = 0; i < sides; i++) {
              const j = i0 + (k - 1) * (sides + 1) + i;
              idx.push(j, j + sides + 1, j + 1, j + 1, j + sides + 1, j + sides + 2);
            }
        });
      },
      lump(c, r, light, detail = 0) {
        const g = new THREE.IcosahedronGeometry(1, detail),
          p = g.attributes.position,
          zero = new V3();
        for (let i = 0; i < p.count; i++) {
          idx.push(at());
          m.fromBufferAttribute(p, i);
          put(q.set(c.x + m.x * r.x, c.y + m.y * r.y, c.z + m.z * r.z), zero, m, CORE, 0, light, 0, 0.5);
        }
      },
      done() {
        const g = new THREE.BufferGeometry(),
          set = (name, a, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
        set('position', pos, 3);
        set('corner', corner, 3);
        set('normal', nor, 3);
        set('uv', uv, 2);
        set('aux', aux, 3);
        g.setIndex(idx);
        return g;
      }
    };
  }

  /* The skeleton of a tree in the engine's size: 17 tall and 3.1 wide each way at scale 1.
     { limbs: [{ pts, r0, r1, big }], sprays: [{ b, d, f, n, light, size }], mid, wide, high } */
  function hardwood(seed) {
    const rnd = makeRand(seed),
      T = { limbs: [], sprays: [], pine: 0 },
      mid = new V3(0, 10.4, 0),
      // how far out the crown reaches at a height and a side of the tree
      reach = (y, a) =>
        3.55 *
        Math.sqrt(Math.max(0.02, 1 - Math.pow((y - 10.2) / (y > 10.2 ? 6.9 : 6.6), 2))) *
        (0.84 + 0.17 * Math.sin(a * 3 + seed) + 0.12 * Math.sin(a * 5 - seed * 2 + y * 0.6));
    const trunk = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      trunk.push(new V3(0.28 * Math.sin(t * 4 + seed) * t, -0.8 + 14.6 * t, 0.28 * Math.cos(t * 3.1 + seed * 3) * t));
    }
    const up = y => {
      const t = Math.min(8.999, Math.max(0, ((y + 0.8) / 14.6) * 9)),
        k = Math.floor(t);
      return trunk[k].clone().lerp(trunk[k + 1], t - k);
    };
    T.limbs.push({ pts: trunk, r0: 0.34, r1: 0.03, trunk: true });
    const spray = (b, d, size) => {
      const e = new V3(b.x / 3.7, (b.y - mid.y) / 6.6, b.z / 3.7),
        depth = Math.min(1, e.length()),
        n = new V3(e.x, e.y * 0.8 + 0.2, e.z).normalize();
      T.sprays.push({
        b,
        d: d
          .clone()
          .add(new V3((rnd() - 0.5) * 0.7, (rnd() - 0.45) * 0.6, (rnd() - 0.5) * 0.7))
          .normalize(),
        f: new V3(e.x * 0.5 + (rnd() - 0.5) * 1.3, 0.75 + 0.3 * e.y, e.z * 0.5 + (rnd() - 0.5) * 1.3).normalize(),
        n,
        light: lerp(0.4, 1, smooth(0.3, 0.98, depth)) * lerp(0.75, 1, smooth(4.5, 11, b.y)),
        sway: depth,
        size
      });
    };
    const N = 13;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.3 * rnd()) / N,
        y0 = lerp(4.1, 12.6, Math.pow(t, 0.95)),
        a = i * 2.39996 + rnd() * 0.5,
        y1 = Math.min(16, y0 + lerp(0.6, 3.6, t) + rnd() * 1.6),
        R = reach(y1, a) * (0.82 + 0.16 * rnd()),
        p0 = up(y0),
        p3 = new V3(Math.cos(a) * R, y1, Math.sin(a) * R),
        pts = [];
      for (let k = 0; k <= 5; k++) {
        const q = k / 5,
          p = p0.clone().lerp(p3, q);
        p.y += Math.sin(q * 3.1416) * lerp(0.5, -0.25, t) + (k ? (rnd() - 0.5) * 0.25 : 0);
        p.x += k && k < 5 ? (rnd() - 0.5) * 0.35 : 0;
        p.z += k && k < 5 ? (rnd() - 0.5) * 0.35 : 0;
        pts.push(p);
      }
      T.limbs.push({ pts, r0: lerp(0.15, 0.07, t), r1: 0.018, from: y0 });
      const dir = p3.clone().sub(p0).normalize();
      for (let k = 0; k < 7; k++) {
        const q = 0.3 + (0.7 * (k + rnd() * 0.5)) / 7,
          j = Math.min(4, Math.floor(q * 5)),
          b = pts[j].clone().lerp(pts[j + 1], q * 5 - j),
          s = k % 2 ? 1 : -1,
          d = new V3(-dir.z * s, 0.28 + 0.4 * rnd(), dir.x * s).addScaledVector(dir, 0.75).normalize(),
          L = (1.35 - 0.55 * q) * (0.8 + 0.5 * rnd()),
          e = b.clone().addScaledVector(d, L);
        T.limbs.push({
          pts: [
            b,
            b
              .clone()
              .lerp(e, 0.5)
              .add(new V3(0, 0.08, 0)),
            e
          ],
          r0: 0.035,
          r1: 0.008,
          twig: true
        });
        for (let m = 0; m < 4; m++)
          spray(b.clone().lerp(e, 0.25 + 0.25 * m), d.clone().addScaledVector(new V3(-d.z, 0, d.x), (m % 2 ? 1 : -1) * 0.8), 1);
      }
      for (let m = 0; m < 3; m++) spray(pts[4].clone().lerp(pts[5], m / 2), dir, 1.05);
    }
    // the outside: sprays that close the crown between the limbs, thick on top
    for (let i = 0; i < 210; i++) {
      const y = 1 - (1.8 * (i + 0.5)) / 210,
        a = i * 2.39996 + rnd(),
        h = 10.2 + y * 6.6,
        R = reach(h, a) * (0.74 + 0.24 * rnd()),
        b = new V3(Math.cos(a) * R, h - 0.3, Math.sin(a) * R);
      spray(b, new V3(Math.cos(a) * 0.8, 0.35 + y * 0.7, Math.sin(a) * 0.8), 1.05);
    }
    return T;
  }
  function pineTree(seed) {
    const rnd = makeRand(seed),
      T = { limbs: [], sprays: [], pine: 1 },
      trunk = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      trunk.push(new V3(0.12 * Math.sin(t * 5 + seed) * t, -0.8 + 17.2 * t, 0.12 * Math.cos(t * 4) * t));
    }
    T.limbs.push({ pts: trunk, r0: 0.29, r1: 0.02, trunk: true });
    const N = 44;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.4 * rnd()) / N,
        y = lerp(5.4, 16.2, t),
        a = i * 2.39996 + rnd() * 0.6,
        L = lerp(3.15, 0.4, Math.pow(t, 1.15)) * (0.72 + 0.42 * rnd()),
        rise = lerp(-0.1, 0.75, t) + (rnd() - 0.5) * 0.25,
        b = new V3(0, y, 0),
        d = new V3(Math.cos(a), rise, Math.sin(a)).normalize(), // (a whorl of five or so to a year's growth)
        e = b.clone().addScaledVector(d, L),
        m = b.clone().lerp(e, 0.5);
      m.y -= 0.12 * L;
      T.limbs.push({ pts: [b, m, e], r0: lerp(0.055, 0.02, t), r1: 0.01, from: y, twig: i % 2 });
      const n = Math.max(4, Math.round(L * 5));
      for (let k = 0; k < n; k++) {
        const q = 0.32 + (0.68 * (k + 0.6)) / n,
          s = k % 2 ? 1 : -1,
          p = q < 0.5 ? b.clone().lerp(m, q * 2) : m.clone().lerp(e, q * 2 - 1);
        T.sprays.push({
          b: p,
          d: d
            .clone()
            .add(new V3(-d.z * s * (1 - q) * 1.6 + (rnd() - 0.5) * 0.4, 0.15 + 0.3 * rnd(), d.x * s * (1 - q) * 1.6 + (rnd() - 0.5) * 0.4))
            .normalize(),
          f: new V3((rnd() - 0.5) * 1.7, 1, (rnd() - 0.5) * 1.7).normalize(),
          n: new V3(d.x, 0.5, d.z).normalize(),
          light: lerp(0.45, 1, q) * lerp(0.7, 1, t),
          sway: 0.7 * q,
          size: lerp(0.86, 0.6, t)
        });
      }
    }
    return T;
  }
  // A bush, 1 unit tall and about 1.3 wide: sprays from near the ground up
  function bush(seed) {
    const rnd = makeRand(seed),
      T = { limbs: [], sprays: [], pine: 0 };
    for (let i = 0; i < 46; i++) {
      const t = (i + 0.5) / 46,
        a = i * 2.39996 + rnd(),
        y = 0.05 + 0.6 * Math.pow(rnd(), 1.2),
        R = 0.42 * Math.sqrt(rnd()) + 0.08,
        lean = 1 - y;
      T.sprays.push({
        b: new V3(Math.cos(a) * R, y * 0.8, Math.sin(a) * R),
        d: new V3(Math.cos(a) * lean, 0.6 + 0.5 * y, Math.sin(a) * lean).normalize(),
        f: new V3(Math.cos(a) * 0.5 + (rnd() - 0.5), 0.7, Math.sin(a) * 0.5 + (rnd() - 0.5)).normalize(),
        n: new V3(Math.cos(a) * 0.7, 0.35 + 0.8 * y, Math.sin(a) * 0.7).normalize(),
        light: lerp(0.4, 1, smooth(0, 0.6, y)) * (0.8 + 0.2 * t),
        sway: 0.5 * y,
        size: 1
      });
    }
    return T;
  }
  const PINE_CELLS = ['pine', 'pineClump'],
    LEAF_CELLS = [
      ['oak', 'oakClump'],
      ['ash', 'ashClump']
    ];
  // One level of detail of a skeleton. level: DETAIL's; cells: the names of its two pictures
  function shape(T, level, cells, half = 1) {
    const B = builder(),
      D = DETAIL[level],
      C = cells.map(c => X.CELLS[c]),
      light = p => lerp(0.95, 0.55, smooth(3, 8, p.y)) * lerp(0.55, 1, smooth(-0.6, 0.8, p.y));
    for (const l of T.limbs) {
      if (l.trunk) {
        const flare =
          level < 2
            ? (t, a) => 0.55 * Math.pow(Math.max(0, 1 - t * 9.2), 1.6) * (0.75 + 0.35 * Math.sin(a * 5 + T.sprays.length))
            : t => 0.4 * Math.max(0, 1 - t * 9);
        const R = (t, a) => lerp(l.r0, l.r1, Math.pow(t, 0.85)) * (1 + flare(t, a));
        if (level < 3)
          B.limb(
            level < 2 ? densify(l.pts) : l.pts.filter((p, i) => i % 3 === 0),
            R,
            [14, 7, 5][level],
            [3, 3, 3][level],
            T.pine ? 1.9 : 1.55,
            T.pine,
            light
          );
      } else if (level === 0 || (level === 1 && !l.twig))
        B.limb(l.pts, t => lerp(l.r0, l.r1, t), l.twig ? 4 : level ? 4 : 7, 1, T.pine ? 1.4 : 1.1, T.pine, light);
    }
    const n = T.sprays.length / D.every,
      rnd = makeRand(n | 0);
    for (let i = 0; i < n; i++) {
      const s = T.sprays[Math.floor(i * D.every)],
        clump = level > 0 || i % 3 === 0;
      B.spray(
        s.b,
        s.d,
        s.f,
        s.n,
        D.half * half * s.size * (0.8 + 0.4 * rnd()),
        C[clump ? 1 : 0],
        s.light,
        s.sway,
        rnd(),
        level ? 0 : 0.12 + 0.3 * rnd()
      );
    }
    if (level === 3 && !T.bush)
      if (T.pine) B.lump({ x: 0, y: 10.4, z: 0 }, { x: 0.9, y: 4.6, z: 0.9 }, 0.3);
      else B.lump({ x: 0, y: 10.4, z: 0 }, { x: 1.9, y: 3.9, z: 1.9 }, 0.3);
    return B.done();
  }
  // The crown's shadow close to you: a few large sprays, for light and dark patches on the ground at a small cost
  function shade(T, cells) {
    const B = builder(),
      every = T.sprays.length / 58;
    for (let i = 0; i < 58; i++) {
      const s = T.sprays[Math.floor(i * every)];
      B.spray(s.b, s.d, s.f, s.n, 1.25, X.CELLS[cells[1]], 1, s.sway, (i * 0.618) % 1, 0);
    }
    B.limb([new V3(0, -0.8, 0), new V3(0, 10, 0)], () => 0.25, 4, 1, 1, 0, () => 1);
    return B.done();
  }
  // More points at the foot of the trunk, for the flare
  const densify = pts => [
    pts[0],
    pts[0].clone().lerp(pts[1], 0.35),
    pts[0].clone().lerp(pts[1], 0.7),
    pts[1],
    pts[1].clone().lerp(pts[2], 0.5),
    ...pts.slice(2)
  ];
  // A crown as a few plain lumps: what a tree a little way off casts its shadow with
  function lumps(T) {
    const B = builder();
    if (T.pine) for (let i = 0; i < 4; i++) B.lump({ x: 0, y: 6.6 + i * 2.7, z: 0 }, { x: 2.5 - i * 0.6, y: 1.7, z: 2.5 - i * 0.6 }, 1);
    else {
      B.lump({ x: 0, y: 11.6, z: 0 }, { x: 2.5, y: 4.4, z: 2.5 }, 1);
      for (let i = 0; i < 6; i++)
        B.lump({ x: Math.cos(i * 1.05) * 1.75, y: 7.4 + ((i * 7) % 5), z: Math.sin(i * 1.05) * 1.75 }, { x: 1.6, y: 2.2, z: 1.6 }, 1);
    }
    B.limb(
      [new V3(0, -0.8, 0), new V3(0, 9, 0)],
      () => 0.25,
      4,
      1,
      1,
      0,
      () => 1
    );
    return B.done();
  }

  /* ---------- The material ---------- */
  const cam = { value: { x: 0, y: 0, z: 0 } }; // the camera's place
  const VERT = `attribute vec3 aux; attribute vec3 corner; varying vec3 vAux; varying vec2 vLeaf; varying vec3 vCrown; varying float vFade; varying float vFoot;
uniform float uTime; uniform vec3 uCamP; uniform float uReach; uniform float uNear;
`;
  const MOVE = `
#ifdef USE_INSTANCING
  vec3 swAt = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, swS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
#else
  vec3 swAt = vec3(0.0), swS = vec3(1.0);
#endif
  float swK = pow(swS.x * swS.x * swS.y, 0.3333);
  vec3 transformed = position + corner * swK / swS;
  vAux = aux; vLeaf = uv; vFade = 1.0; vFoot = position.y * swS.y;
  { float ph = dot(swAt.xz, vec2(0.071, 0.053)), g = 0.6 + 0.4 * sin(uTime * 0.37 + ph * 0.3);
    transformed.xz += aux.g * g * (0.14 * vec2(sin(uTime * 1.25 + ph + position.y * 0.3), cos(uTime * 1.02 + ph * 1.3 + position.x)) + 0.02 * vec2(sin(uTime * 5.3 + aux.b * 50.0), cos(uTime * 4.7 + aux.b * 70.0)));
    transformed.y += aux.g * g * 0.05 * sin(uTime * 4.3 + aux.b * 40.0 + ph);
    if (uReach > 0.0) { float r = uReach * (0.7 + 0.24 * fract(sin(dot(swAt.xz, vec2(12.99, 78.23))) * 43758.5)), k = 1.0 - smoothstep(r, r + uReach * 0.06, distance(swAt, uCamP)); transformed = vec3(transformed.xz * k, transformed.y * k + 9.0 * (1.0 - k)).xzy; }
    if (uNear != 0.0) { float d = distance(uCamP, swAt + vec3(0.0, 8.0 * swS.y, 0.0)), r = abs(uNear);
      vFade = uNear > 0.0 ? smoothstep(r, r - ${BAND.toFixed(1)}, d) : smoothstep(r - ${(2 * BAND).toFixed(1)}, r - ${BAND.toFixed(1)}, d);
      if (vFade <= 0.0) transformed = vec3(0.0, -2.0, 0.0); } }`;
  // The sun's side and the shade side of a leaf, and light through it. N toward the viewer (view space), c its colour
  const LIT = `
  vec3 swL = directionalLights[0].direction, swV = normalize(-vSwV), swSun = directionalLights[0].color;
  float swCrown = dot(normalize(vCrown), swL), swShadow = getShadowMask();
  vec3 swUpV = hemisphereLights[0].direction;
  if (leaf) {
    float nl = dot(swN, swL), wrap = clamp((swCrown + 0.35) / 1.35, 0.0, 1.0), sky = 0.5 + 0.5 * dot(mix(normalize(vCrown), swN, 0.35 * fine), swUpV);
    vec3 thru = diffuseColor.rgb * vec3(1.05, 1.25, 0.45);
    vec3 one = diffuseColor.rgb * max(nl, 0.0) * 1.5 + thru * max(-nl, 0.0) * 1.25, all = diffuseColor.rgb * (0.12 + 0.88 * wrap) + thru * (0.1 + 0.55 * pow(max(dot(-swV, swL), 0.0), 3.0));
    float side = smoothstep(-0.75, 0.25, swCrown);
    vec3 d = mix(all, one * side + all * 0.12, 0.72 * fine) * vAux.r * swDeep;
    vec3 H = normalize(swL + swV); d += vec3(0.028) * fine * step(0.0, nl) * pow(max(dot(swN, H), 0.0), 18.0) * side * vAux.r;
    reflectedLight.directDiffuse = swSun * d * swShadow;
    reflectedLight.indirectDiffuse = mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, sky) * (diffuseColor.rgb * vec3(1.45, 1.6, 1.1) + 0.006 * fine) * mix(vAux.r, 1.0, 0.2) * (0.4 + 0.6 * swDeep);
  } else {
    float nl = dot(swN, swL);
    reflectedLight.directDiffuse = swSun * diffuseColor.rgb * max(nl, 0.0) * swShadow;
    reflectedLight.indirectDiffuse = mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, 0.5 + 0.5 * dot(swN, swUpV)) * diffuseColor.rgb * vAux.r;
  }`;
  const PICK = `
  bool leaf = vLeaf.x >= 0.0 || vLeaf.x < -50.0; vec3 swN; float swDeep = 1.0, fine = 0.0;
  { vec3 px = dFdx(vSwV), py = dFdy(vSwV); vec2 ux = dFdx(vLeaf), uy = dFdy(vLeaf); float det = ux.x * uy.y - uy.x * ux.y;
    vec3 Ng = normalize(cross(px, py)), T = normalize((px * uy.y - py * ux.y) * sign(det) + 1e-9), B = normalize((py * ux.x - px * uy.x) * sign(det) + 1e-9);
    if (vLeaf.x < -50.0) { swN = normalize(vCrown); diffuseColor.rgb = vColor * 0.45; swDeep = 0.6; }
    else if (leaf) {
      float edge = abs(dot(Ng, normalize(vSwV))); // (a spray seen from its edge would be a streak)
      vec4 lf = textureGrad(tLeaf, vLeaf, ux, uy); float lod = max(0.0, 0.5 * log2(max(dot(ux, ux) * ${(4096 * 4096).toFixed(1)}, dot(uy, uy) * ${(2048 * 2048).toFixed(1)})));
      float al = lf.a * (1.0 + (vLeaf.y < 0.5 && vLeaf.x < 0.5 ? 0.1 : 0.16) * lod), a = clamp((al - 0.48) / max(fwidth(al), 0.03) + 0.5, 0.0, 1.0) * vFade * smoothstep(0.35, 1.1, fogDepth) * smoothstep(0.1, 0.34, edge);
      if (a < 0.12) discard;
      diffuseColor.a = a; fine = 1.0 - smoothstep(30.0, 85.0, fogDepth);
      if (fine > 0.0) { vec3 n = textureGrad(tLeafN, vLeaf, ux, uy).rgb; swDeep = mix(1.0, n.b * 1.3, fine); n.xy = (n.xy * 2.0 - 1.0) * 1.35; n.z = sqrt(max(0.06, 1.0 - dot(n.xy, n.xy)));
        swN = normalize(T * n.x + B * n.y + Ng * n.z); }
      else swN = Ng;
      vec3 c = mix(vColor, vec3(dot(vColor, vec3(0.33))), 0.12) * vec3(0.86, 0.84, 1.0) * lf.rgb * 1.75 * (0.9 + 0.2 * vAux.b); if (vLeaf.y < 0.5 && vLeaf.x < 0.5) c *= vec3(1.18, 1.0, 0.72); float odd = fract(vAux.b * 17.3); // each spray a little other: warmer, bluer, a few turning yellow
      c *= mix(vec3(0.9, 0.96, 1.0), vec3(1.12, 1.03, 0.92), odd); if (odd > 0.985) c *= vec3(1.3, 1.08, 0.8);
      diffuseColor.rgb = c;
    } else {
      vec2 u = vec2(-1.0 - vLeaf.x, vLeaf.y); ux.x = -ux.x; uy.x = -uy.x; T = -T;
      bool pine = vAux.b > 0.5; vec3 V = normalize(-vSwV); float dist = fogDepth, near = 1.0 - smoothstep(12.0, 30.0, dist);
      if (near > 0.0) { vec4 h = textureGrad(tBark, u, ux, uy); u += vec2(dot(V, T), dot(V, B)) / max(dot(V, Ng), 0.35) * ((pine ? h.g : h.r) - 0.7) * 0.045 * near; }
      vec4 b = textureGrad(tBark, u, ux, uy), s = textureGrad(tBarkN, u, ux, uy) * 2.0 - 1.0; float h = pine ? b.g : b.r; vec2 n = pine ? s.ba : s.rg;
      Ng = normalize(vCrown); swN = normalize(Ng - (T * n.x + B * n.y) * 1.1);
      vec3 c = pine ? mix(vec3(0.028, 0.018, 0.013), mix(vec3(0.17, 0.095, 0.06), vec3(0.2, 0.15, 0.12), b.a), h) : mix(vec3(0.025, 0.021, 0.018), mix(vec3(0.15, 0.125, 0.1), vec3(0.2, 0.185, 0.165), b.a), h);
      c = mix(c, vec3(0.2, 0.225, 0.17) * (0.6 + 0.5 * h), b.b * 0.45 * step(0.25, h)); // lichen
      c = mix(c, vec3(0.05, 0.07, 0.025), (1.0 - smoothstep(0.1, 1.4, vFoot + b.a)) * 0.65); // moss at the foot
      diffuseColor.rgb = c * (0.45 + 0.75 * h); diffuseColor.a = vFade; if (vFade < 0.12) discard;
    } }`;
  const uniforms = (reach, near) => ({
    tLeaf: { value: X.maxTex.leaves },
    tLeafN: { value: X.maxTex.leavesN },
    tBark: { value: X.maxTex.bark },
    tBarkN: { value: X.maxTex.barkN },
    uTime: X.SHARED.uTime,
    uCamP: cam,
    uReach: { value: reach },
    uNear: { value: near }
  });
  // reach: as in forest.js; near: whole trees > 0, those in patches < 0, bushes 0
  function material(reach, near) {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.alphaToCoverage = true;
    m.extensions = { derivatives: true };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, uniforms(reach, near));
      sh.vertexShader =
        VERT +
        sh.vertexShader
          .replace('#include <begin_vertex>', MOVE)
          .replace(
            '#include <lights_lambert_vertex>',
            'vCrown = normalize(transformedNormal); vLightFront = vIndirectFront = vLightBack = vIndirectBack = vec3(0.0);'
          );
      sh.fragmentShader =
        'varying vec3 vAux; varying vec2 vLeaf; varying vec3 vCrown; varying float vFade; varying float vFoot; uniform sampler2D tLeaf; uniform sampler2D tLeafN; uniform sampler2D tBark; uniform sampler2D tBarkN;\n' +
        sh.fragmentShader
          .replace('#include <map_fragment>', PICK)
          .replace('#include <color_fragment>', '')
          .replace('* getShadowMask()', '')
          .replace('#include <aomap_fragment>', LIT);
      X.quickDepth(sh);
    };
    X.own(m, 'sw-maxleaf1');
    return SW.cloudShade.add(m);
  }
  function shadowMaterial(reach, solid) {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, uniforms(reach, 0));
      sh.vertexShader =
        VERT + sh.vertexShader.replace('#include <begin_vertex>', MOVE.replace('vAux = aux;', 'vAux = aux; vCrown = vec3(0.0);'));
      X.quickDepth(sh);
      if (solid) return;
      sh.fragmentShader =
        'varying vec2 vLeaf; uniform sampler2D tLeaf;\n' +
        sh.fragmentShader.replace('#include <map_fragment>', 'if (vLeaf.x > -0.5 && texture2D(tLeaf, vLeaf).a < 0.4) discard;');
    };
    X.own(m, 'sw-maxleaf-shadow1' + (solid ? 's' : ''));
    return m;
  }

  /* ---------- What forest.js asks for ---------- */
  let forms = null; // { kinds, whole }
  function make(casts) {
    if (forms) return forms;
    X.maxLeaves();
    const trees = [hardwood(11), hardwood(29), pineTree(5)],
      cells = i => (i < 2 ? LEAF_CELLS[i] : PINE_CELLS);
    forms = { whole: trees.map((T, i) => shape(T, 0, cells(i))), kinds: trees.map((T, i) => [1, 2, 3].map(l => shape(T, l, cells(i)))) };
    forms.kinds.forEach((k, i) => {
      const c = { leafy: shade(trees[i], cells(i)), solid: lumps(trees[i]) };
      for (const g of k) casts.set(g, c);
    });
    const both = reach => ({ leaf: material(reach, -NEAR), shadow: shadowMaterial(reach), solid: shadowMaterial(reach, true) });
    forms.look = reach => ({ woods: both(reach), single: both(0) });
    return forms;
  }

  /* The whole trees round the camera, one mesh for each kind. add(P, dist): a patch of trees within reach this frame; frame() fills the meshes
     with those of them that are near and in view. */
  let whole = null,
    group = null,
    close = [];
  const ball = new THREE.Sphere(),
    _m = new THREE.Matrix4(),
    _q = new THREE.Quaternion(),
    _up = new V3(0, 1, 0),
    _p = new V3(),
    _s = new V3(),
    _c = new THREE.Color();
  function add(P, dist) {
    if (P.list && dist < NEAR + 4) close.push(P);
  }
  function frame(frustum) {
    const c = E.camera.matrixWorld.elements,
      x = c[12],
      y = c[13],
      z = c[14];
    Object.assign(cam.value, { x, y, z });
    if (!forms) return;
    if (!whole) {
      const mat = material(0, NEAR);
      group = new THREE.Group();
      whole = forms.whole.map(g => {
        const im = new THREE.InstancedMesh(g, mat, MOST);
        im.setColorAt(0, _c.setRGB(1, 1, 1));
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.instanceColor.setUsage(THREE.DynamicDrawUsage);
        im.frustumCulled = false;
        im.receiveShadow = true;
        im.renderOrder = -4;
        group.add(im);
        return im;
      });
    }
    if (group.parent !== E.scene) E.scene.add(group);
    const n = whole.map(() => 0);
    const near = [];
    for (const P of close)
      for (const t of P.list) {
        const dx = t.x - x,
          dz = t.z - z,
          dy = t.y + 8 * t.s2 - y,
          d = dx * dx + dy * dy + dz * dz;
        if (d > NEAR * NEAR) continue;
        ball.center.set(t.x, t.y + 9 * t.s2, t.z);
        ball.radius = 9 * t.s2 + 1.5;
        if (frustum.intersectsSphere(ball)) near.push([d, t]);
      }
    near.sort((a, b) => a[0] - b[0]); // nearest first: what they hide need not be shaded
    for (const [, t] of near) {
      const k = t.kind;
      if (!whole[k] || n[k] >= MOST) continue;
      _q.setFromAxisAngle(_up, t.rot);
      whole[k].setMatrixAt(n[k], _m.compose(_p.set(t.x, t.y, t.z), _q, _s.set(t.s, t.s2, t.s)));
      whole[k].setColorAt(n[k]++, _c.setRGB(t.col[0], t.col[1], t.col[2]));
    }
    whole.forEach((im, k) => {
      im.count = n[k];
      im.visible = n[k] > 0;
      if (!n[k]) return;
      im.instanceMatrix.updateRange.count = n[k] * 16;
      im.instanceColor.updateRange.count = n[k] * 3;
      im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true;
    });
    close = [];
  }
  function hide() {
    if (group && group.parent) group.parent.remove(group);
    close = [];
  }
  X.maxTrees = { make, add, frame, hide, whole: () => whole };
  void hash;
  void bush;
})();
