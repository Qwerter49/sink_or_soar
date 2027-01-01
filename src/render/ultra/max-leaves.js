/* Max graphics: pictures of leaves and bark for the trees near you.
   Every leaf is a small bent shape of its own. A spray (a twig with its leaves) is modelled from them, and the graphics chip photographs it once,
   from the front, at start-up. So leaves overlap, turn and shade each other in the picture as they do on a tree, and nothing is downloaded.
   SW.ultra.maxTex (made by X.maxPictures(true), given back by X.maxPictures(false); X.maxSlot(name) is the uniform that always holds the present
   one, so a material goes on working after the pictures were given back and made again):
     leaves   4 x 3 pictures (CELLS below): rgb colour against the tree's own green, a cut-out
     leavesN  the same places: rg which way the leaf there faces (0.5 = toward you), b how much light reaches it between the others
     bark     r oak bark's height, g pine bark's, b lichen, a stains
     barkN    slopes of those heights: rg oak, ba pine

   To change: SPRAYS (what grows in each picture), CELL (px a picture), oakLeaf and the like (shapes).
   Uses: render/ultra/core.js, textures.js (pass, draw, X.NOISE), util/util.js, THREE. Used by: render/ultra/max-trees.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    { makeRand, lerp, smooth } = SW.util,
    V3 = THREE.Vector3;
  const CELL = 1024, // px a side of one picture
    COLS = 4,
    ROWS = 3,
    BARK = 1024; // px
  /* Which picture is where (max-trees.js asks for them by name). spray: a twig from the bottom middle up. clump: twig ends, for leaves close by.
     bough: a few metres of the outside of a crown, domes of leaves with dark between them, for trees a little way off. */
  X.CELLS = {
    oak: 0,
    oakClump: 1,
    ash: 2,
    ashClump: 3,
    pine: 4,
    pineClump: 5,
    bush: 6,
    fern: 7,
    oakBough: 8,
    ashBough: 9,
    pineBough: 10,
    bushBough: 11
  };
  X.LEAF_ATLAS = { cols: COLS, rows: ROWS, px: CELL };
  X.maxTex = {};
  const slots = {};
  X.maxSlot = name => (slots[name] = slots[name] || { value: X.maxTex[name] || null });
  // Notes new pictures by name, or that they are gone: { name: texture or null }
  X.maxPut = list => {
    for (const [name, t] of Object.entries(list)) {
      if (t) X.maxTex[name] = t;
      else delete X.maxTex[name];
      X.maxSlot(name).value = t;
    }
  };

  /* ---------- Modelling ---------- */
  // A picture is -1..1 each way; z comes toward you.
  function model() {
    const pos = [],
      nor = [],
      at = [], // across the leaf -1..1, along it 0..1, tone, kind (0 leaf, 1 twig, 2 needle)
      idx = [];
    const n = new V3(),
      p = new V3();
    const M = {
      pos,
      /* One leaf: from b along f (its length L), the face toward n. width(v): half its width at v, as a share of L. fold: how far the two halves
         lean up from the midrib; curl: how far the tip drops. */
      leaf(b, f, up, L, width, { fold = 0.25, curl = 0.2, tone = 1, steps = 9, kind = 0 }) {
        const s = new V3().crossVectors(f, up).normalize(),
          u = new V3().crossVectors(s, f).normalize(),
          i0 = pos.length / 3;
        for (let k = 0; k <= steps; k++) {
          const v = k / steps,
            w = width(v) * L;
          for (const a of [-1, 0, 1]) {
            p.copy(b)
              .addScaledVector(f, L * v)
              .addScaledVector(s, a * w)
              .addScaledVector(u, Math.abs(a) * w * fold - curl * L * v * v);
            n.copy(u)
              .addScaledVector(s, -a * fold * 1.6)
              .addScaledVector(f, 2 * curl * v)
              .normalize();
            pos.push(p.x, p.y, p.z);
            nor.push(n.x, n.y, n.z);
            at.push(a, v, tone, kind);
          }
          if (k)
            for (const a of [0, 1]) {
              const q = i0 + (k - 1) * 3 + a;
              idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3);
            }
        }
      },
      // A twig through the points pts, r0 thick at its start and r1 at its end
      twig(pts, r0, r1, tone = 1) {
        const i0 = pos.length / 3;
        pts.forEach((q, k) => {
          const d = new V3().subVectors(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(k - 1, 0)]),
            s = new V3(d.y, -d.x, 0).normalize(),
            r = lerp(r0, r1, k / (pts.length - 1));
          for (const a of [-1, 0, 1]) {
            pos.push(q.x + s.x * r * a, q.y + s.y * r * a, q.z + (a ? 0 : r));
            nor.push(s.x * a * 0.8, s.y * a * 0.8, a ? 0.6 : 1);
            at.push(a, k / (pts.length - 1), tone, 1);
          }
          if (k)
            for (const a of [0, 1]) {
              const j = i0 + (k - 1) * 3 + a;
              idx.push(j, j + 1, j + 3, j + 1, j + 4, j + 3);
            }
        });
      },
      needle(b, f, L, w, tone) {
        const s = new V3(f.y, -f.x, 0).normalize(),
          i = pos.length / 3;
        for (const [a, v] of [
          [-1, 0],
          [1, 0],
          [0, 1]
        ]) {
          pos.push(b.x + f.x * L * v + s.x * w * a, b.y + f.y * L * v + s.y * w * a - 0.1 * L * v, b.z + f.z * L * v);
          nor.push(s.x * a * 0.5, s.y * a * 0.5, 0.85);
          at.push(a, v, tone, 2);
        }
        idx.push(i, i + 1, i + 2);
      },
      // What lies behind everything. Kind 3 in a cut-out: its see-through parts get the leaves' average colour, so that small copies of the
      // picture have no dark rim
      back(kind, tone = 1, z = -2) {
        const i = pos.length / 3;
        pos.push(-1, -1, z, 1, -1, z, 1, 1, z, -1, 1, z);
        for (let k = 0; k < 4; k++) {
          nor.push(0, 0, 1);
          at.push(0, 0, tone, kind);
        }
        idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
      },
      done() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setAttribute('at', new THREE.Float32BufferAttribute(at, 4));
        g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
        return g;
      }
    };
    return M;
  }

  /* ---------- Shapes of leaves ---------- */
  const bow = v => Math.sin(Math.PI * Math.min(1, Math.pow(v, 0.8)));
  const SHAPES = {
    oak: v =>
      (0.05 + 0.29 * Math.pow(bow(v), 0.7) * (0.46 + 0.54 * Math.abs(Math.cos(v * 12.6 + 0.5)))) * smooth(0, 0.1, v) * smooth(1.02, 0.9, v),
    ash: v => 0.23 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 1.1),
    round: v => 0.34 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 0.8)
  };
  const tilt = (rnd, k) => new V3((rnd() - 0.5) * k, (rnd() - 0.5) * k, 1).normalize();
  const turn = (x, y, a) => new V3(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), 0);

  // A leafy twig: side twigs by turns left and right, leaves by turns along them.
  function spray(M, rnd, o) {
    const mid = [];
    const bend = (rnd() - 0.5) * 0.25;
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      mid.push(new V3(bend * Math.sin(t * 2.4), lerp(-1, o.top, t), -0.05 + 0.1 * Math.sin(t * 3)));
    }
    M.twig(mid, 0.013, 0.004);
    const on = (pts, t) => {
      const k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
      return pts[k].clone().lerp(pts[k + 1], t * (pts.length - 1) - k);
    };
    const leafAt = (b, d, side, L, z) => {
      const a = side * (0.6 + 0.5 * rnd()),
        f = turn(d.x, d.y, a);
      f.z = (rnd() - 0.35) * 0.7;
      M.leaf(b.clone().add(new V3(0, 0, z)), f.normalize(), tilt(rnd, 1.1), L, SHAPES[o.shape], {
        fold: 0.12 + 0.4 * rnd(),
        curl: 0.05 + 0.35 * rnd(),
        tone: 0.64 + 0.5 * rnd() + (rnd() < 0.05 ? 0.35 : 0),
        steps: o.steps
      });
    };
    for (let i = 0; i < o.twigs; i++) {
      const t = 0.1 + (0.86 * (i + 0.6 * rnd())) / o.twigs,
        b = on(mid, t),
        side = i % 2 ? 1 : -1,
        L = o.long * Math.sin(Math.PI * Math.pow(0.12 + 0.8 * t, 0.9)) * (0.75 + 0.45 * rnd()),
        d = turn(0, 1, side * (0.75 + 0.4 * rnd())),
        z = (rnd() - 0.4) * 0.5,
        pts = [0, 0.35, 0.7, 1].map(q => new V3(b.x + d.x * L * q, b.y + d.y * L * q + 0.12 * L * q * q, b.z + z * q));
      M.twig(pts, 0.006, 0.002);
      const n = Math.max(3, Math.round(L / o.step));
      for (let k = 0; k <= n; k++) {
        const q = (k + 0.7) / (n + 0.7),
          at = on(pts, Math.min(1, q));
        leafAt(at, d, k === n ? 0.15 : k % 2 ? 1 : -1, o.leaf * (0.72 + 0.45 * rnd()), 0.02);
      }
    }
    for (let k = 0; k < 7; k++) leafAt(on(mid, 0.45 + k * 0.09), new V3(0, 1, 0), k % 2 ? 1 : -1, o.leaf * (0.8 + 0.3 * rnd()), 0.04);
  }
  // The outside of a crown: leafy twig ends all over the picture, thinning out raggedly toward its edge.
  function clump(M, rnd, o) {
    for (let i = 0; i < o.tufts; i++) {
      const q = Math.sqrt((i + 0.5) / o.tufts),
        a = i * 2.39996 + rnd() * 0.6,
        r = q * (0.62 + 0.36 * rnd()),
        c = new V3(Math.cos(a) * r, Math.sin(a) * r, (rnd() - 0.5) * 0.9 - 0.25 * q),
        out = turn(1, 0, a + (rnd() - 0.5) * 2.2);
      M.twig([c.clone().addScaledVector(out, -0.13), c.clone().addScaledVector(out, 0.05)], 0.005, 0.002);
      for (let k = 0; k < o.each; k++) {
        const s = (k / o.each - 0.5) * 3.9 + (rnd() - 0.5) * 0.5,
          f = turn(out.x, out.y, s);
        f.z = (rnd() - 0.3) * 0.9;
        M.leaf(
          c.clone().addScaledVector(out, (rnd() - 0.6) * 0.08),
          f.normalize(),
          tilt(rnd, 1.3),
          o.leaf * (0.7 + 0.5 * rnd()),
          SHAPES[o.shape],
          {
            fold: 0.1 + 0.4 * rnd(),
            curl: 0.05 + 0.3 * rnd(),
            tone: 0.62 + 0.52 * rnd() + (rnd() < 0.04 ? 0.35 : 0),
            steps: o.steps
          }
        );
      }
    }
  }
  /* A bough: the outside of a crown from a little way off. Domes of leaves of several sizes, the near ones over the far ones, each leaf facing
     out of its dome, so that every dome is lit from its own side and has shade under it. */
  function bough(M, rnd, o) {
    const n = new V3(),
      f = new V3();
    for (let i = 0; i < o.domes; i++) {
      const q = Math.sqrt((i + 0.35) / o.domes),
        a = i * 2.39996 + rnd() * 0.7,
        r = q * (0.62 + 0.2 * rnd()),
        R = o.size * (0.65 + 0.7 * rnd()),
        z = (rnd() - 0.5) * 1.15,
        tone = 0.9 + 0.2 * rnd(),
        c = new V3(Math.cos(a) * r, Math.sin(a) * r, z - R * 0.7);
      for (let k = 0; k < o.each; k++) {
        const v = 1 - 1.25 * ((k + rnd()) / o.each), // how much the place on the dome faces you
          b = k * 2.39996 + rnd(),
          s = Math.sqrt(Math.max(0, 1 - v * v));
        n.set(Math.cos(b) * s, Math.sin(b) * s, v);
        f.set(Math.cos(b) + (rnd() - 0.5) * 1.6, Math.sin(b) + (rnd() - 0.5) * 1.6, 0);
        f.addScaledVector(n, -0.75 * f.dot(n)).normalize();
        M.leaf(
          c.clone().addScaledVector(n, R * (0.82 + 0.26 * rnd())),
          f,
          n
            .clone()
            .add(new V3((rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.9, 0.12))
            .normalize(),
          o.leaf * (0.7 + 0.55 * rnd()),
          SHAPES[o.shape],
          { fold: 0.1 + 0.3 * rnd(), curl: 0.1 + 0.3 * rnd(), tone: tone * (0.6 + 0.6 * rnd()), steps: o.steps }
        );
      }
    }
  }
  // A pine branch: tufts of long needles at the ends of short side twigs.
  function pine(M, rnd, o) {
    const tuft = (c, d, L) => {
      for (let i = 0; i < o.needles; i++) {
        const t = i / o.needles,
          b = c.clone().addScaledVector(d, (t - 1) * L * 0.75),
          f = turn(d.x, d.y, (rnd() + rnd() - 1) * 1.25);
        f.z = (rnd() - 0.3) * 0.9;
        M.needle(b, f.normalize(), o.long * (0.75 + 0.45 * rnd()), o.wide, 0.6 + 0.6 * rnd());
      }
    };
    if (o.clump) {
      for (let i = 0; i < o.tufts; i++) {
        const a = i * 2.39996 + rnd(),
          r = Math.sqrt((i + 0.4) / o.tufts) * 0.8,
          c = new V3(Math.cos(a) * r, Math.sin(a) * r, (rnd() - 0.5) * 0.8),
          d = turn(1, 0, a + (rnd() - 0.5) * 1.8);
        M.twig([c.clone().addScaledVector(d, -0.22), c], 0.01, 0.006, 0.8);
        tuft(c, d, 0.2);
      }
      return;
    }
    const mid = [0, 0.33, 0.66, 1].map(t => new V3(0.05 * Math.sin(t * 5), lerp(-1, 0.55, t), 0));
    M.twig(mid, 0.02, 0.008, 0.8);
    for (let i = 0; i < o.tufts; i++) {
      const t = 0.18 + (0.82 * i) / (o.tufts - 1),
        side = i % 2 ? 1 : -1,
        b = new V3(0.05 * Math.sin(t * 5), lerp(-1, 0.55, t), 0),
        d = turn(0, 1, i === o.tufts - 1 ? 0 : side * (0.6 + 0.35 * rnd())),
        L = 0.62 * Math.sin(Math.PI * (0.2 + 0.68 * t)) * (0.8 + 0.3 * rnd()),
        e = b.clone().addScaledVector(d, L);
      e.z = (rnd() - 0.4) * 0.35;
      M.twig([b, e], 0.011, 0.006, 0.8);
      tuft(e, d, 0.3);
      if (L > 0.4) tuft(b.clone().lerp(e, 0.55), turn(d.x, d.y, -side * 0.7), 0.2);
    }
  }
  // Fern fronds in a fan
  function fern(M, rnd) {
    for (let k = 0; k < 9; k++) {
      const a = (k / 8 - 0.5) * 2.5 + (rnd() - 0.5) * 0.2,
        L = 1.55 + 0.3 * rnd() - 0.25 * Math.abs(a),
        z = (rnd() - 0.5) * 0.5,
        pts = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10,
          b = a * (0.55 + 0.55 * t);
        pts.push(new V3(Math.sin(b) * L * t, -0.98 + Math.cos(b) * L * t * (1 - 0.12 * t * Math.abs(a)), z * t));
      }
      M.twig(pts, 0.008, 0.002, 1.1);
      for (let i = 0; i < 26; i++) {
        const t = 0.14 + (0.86 * i) / 26,
          j = Math.min(9, Math.floor(t * 10)),
          b = pts[j].clone().lerp(pts[j + 1], t * 10 - j),
          d = new V3().subVectors(pts[j + 1], pts[j]).normalize();
        for (const s of [-1, 1]) {
          const f = turn(d.x, d.y, s * 1.2);
          f.z = 0.25;
          M.leaf(b, f.normalize(), tilt(rnd, 0.5), 0.27 * Math.pow(Math.sin(Math.PI * (0.1 + 0.88 * t)), 0.8), v => 0.13 * (1 - v) + 0.01, {
            fold: 0.1,
            curl: 0.15,
            tone: 0.85 + 0.3 * rnd(),
            steps: 3
          });
        }
      }
    }
  }
  const SPRAYS = [
    (M, r) => spray(M, r, { shape: 'oak', twigs: 20, long: 0.9, step: 0.082, leaf: 0.19, top: 0.78, steps: 13 }),
    (M, r) => clump(M, r, { shape: 'oak', tufts: 150, each: 7, leaf: 0.112, steps: 7 }),
    (M, r) => spray(M, r, { shape: 'ash', twigs: 21, long: 0.92, step: 0.07, leaf: 0.165, top: 0.8, steps: 9 }),
    (M, r) => clump(M, r, { shape: 'ash', tufts: 175, each: 7, leaf: 0.1, steps: 5 }),
    (M, r) => pine(M, r, { tufts: 15, needles: 130, long: 0.25, wide: 0.0036 }),
    (M, r) => pine(M, r, { clump: true, tufts: 74, needles: 64, long: 0.16, wide: 0.0042 }),
    (M, r) => spray(M, r, { shape: 'round', twigs: 22, long: 0.92, step: 0.062, leaf: 0.12, top: 0.8, steps: 7 }),
    (M, r) => fern(M, r),
    (M, r) => bough(M, r, { shape: 'oak', domes: 30, size: 0.25, each: 78, leaf: 0.092, steps: 4 }),
    (M, r) => bough(M, r, { shape: 'ash', domes: 36, size: 0.225, each: 74, leaf: 0.088, steps: 4 }),
    (M, r) => pine(M, r, { clump: true, tufts: 90, needles: 60, long: 0.15, wide: 0.0055 }),
    (M, r) => bough(M, r, { shape: 'round', domes: 34, size: 0.255, each: 84, leaf: 0.08, steps: 4 })
  ];

  /* ---------- Taking the pictures ---------- */
  /* Kinds of surface (the fourth number of a corner): 0 a leaf, 1 a twig, 2 a needle, 3 the see-through back of a cut-out.
     For the ground's pictures (max-ground.js): 4 a dead leaf, 5 a blade of grass, 6 straw, 7 bare soil, 8 a clover leaflet. */
  const SHOOT_V = `attribute vec4 at; varying vec4 vAt; varying vec3 vN; varying vec3 vP; uniform vec2 uShift;
void main() { vAt = at; vN = normal; vP = position; gl_Position = vec4(position.xy + uShift, -position.z * 0.4, 1.0); }`,
    SHOOT_F = `varying vec4 vAt; varying vec3 vN; varying vec3 vP; uniform float uSlopes; uniform float uReal;
void main() {
  vec3 n = normalize(vN); float back = step(n.z, 0.0); n *= 1.0 - 2.0 * back; // (the underside of a leaf that is turned over)
  float u = vAt.x, v = vAt.y, kind = vAt.w;
  bool leaf = kind < 0.5 || (kind > 3.5 && kind < 4.5);
  if (uSlopes > 1.5) { gl_FragColor = vec4(kind > 2.5 && kind < 3.5 ? 0.0 : clamp(0.5 + 0.55 * vP.z, 0.02, 1.0)); return; }
  if (kind > 2.5 && kind < 3.5) { gl_FragColor = uSlopes > 0.5 ? vec4(0.5, 0.5, 0.6, 0.0) : vec4(0.4, 0.42, 0.38, 0.0); return; }
  float soil = kind > 6.5 && kind < 7.5 ? fbmp(vP.xy * 0.5 + 0.5, vec2(24.0), 6) : 0.0;
  if (uSlopes > 0.5) { // side veins stand up a little
    if (leaf) { float w = sin((v * 9.0 - abs(u) * 2.2) * 6.2832); n.xy += w * 0.09 * vec2(sign(u), 0.3); n = normalize(n); }
    if (soil > 0.0) n.xy += 0.0;
    gl_FragColor = vec4(n.xy * 0.5 + 0.5, 1.0, 1.0); return; }
  vec3 c;
  if (leaf) {
    float rib = 1.0 - smoothstep(0.02, 0.09, abs(u)), vein = smoothstep(0.86, 1.0, sin((v * 9.0 - abs(u) * 2.2) * 6.2832)) * (1.0 - abs(u));
    c = kind < 0.5 ? vec3(0.6, 0.6, 0.58) * vAt.z : mix(vec3(0.1, 0.055, 0.032), mix(vec3(0.34, 0.2, 0.1), vec3(0.4, 0.33, 0.24), fract(vAt.z * 7.0)), vAt.z); // green: against the tree's own; dead: as it is
    c *= mix(vec3(1.0), vec3(1.32, 1.24, 1.3), clamp(rib * 0.8 + vein * 0.35, 0.0, 1.0));
    c *= mix(vec3(1.0), vec3(1.2, 1.05, 0.8), smoothstep(0.6, 1.0, abs(u)) * 0.5 + smoothstep(0.85, 1.0, v) * 0.6); // edges and tip
    c = mix(c, c * vec3(1.2, 1.12, 1.45) + 0.03, back * 0.8); // the underside is paler
  } else if (kind < 1.5) c = vec3(0.62, 0.36, 0.7) * vAt.z * (0.6 + 0.4 * n.z) * mix(vec3(1.0), vec3(0.75, 0.95, 0.33), uReal);
  else if (kind < 2.5) c = mix(vec3(0.54, 0.44, 0.32), vec3(0.73, 0.64, 0.4), v) * vAt.z;
  else if (kind < 5.5) c = mix(vec3(0.3, 0.27, 0.28), vec3(0.38, 0.38, 0.33), v) * vAt.z * (0.86 + 0.28 * (0.5 + 0.5 * u)) * mix(vec3(1.0), vec3(0.75, 1.1, 0.45), uReal); // (from here on a third of the turf's own colour)
  else if (kind < 6.5) c = mix(vec3(0.62, 0.42, 0.6), vec3(0.85, 0.56, 0.78), v) * vAt.z * mix(vec3(1.0), vec3(1.0, 0.95, 0.4), uReal);
  else if (kind < 7.5) c = vAt.z > 0.5 ? vec3(0.17, 0.115, 0.2) * (0.4 + 1.2 * soil) : vec3(0.05, 0.036, 0.024) * (0.4 + 1.2 * soil);
  else c = vec3(0.3, 0.36, 0.3) * vAt.z * (1.0 + 0.45 * smoothstep(0.08, 0.0, abs(v - 0.55 + abs(u) * 0.15)));
  gl_FragColor = vec4(c, 1.0);
}`;
  /* Photographs models from the front into two pictures (targets): out[0] colours, out[1] which way the surface faces (rg) and how much light
     reaches it (b). shots: [grow(M, i), ...]; cols, rows: how they are laid out; px: the size of one. tile: the model goes on past the edges,
     so that the picture repeats; dark: how dark it is deep between the leaves, one number or one for each shot; flat: from this shot on, what lies lower is not darker for that alone; real: straw and twigs in their own colours, not against a green; high: true puts the surface's height in out[0]'s a (else that is the cut-out). */
  X.photograph = ({ shots, px, cols = 1, rows = 1, tile = false, high = false, dark = 0.42, flat = 99, real = false }) => {
    const r = E.renderer,
      auto = r.autoClear,
      wrap = tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
      small = {
        wrapS: wrap,
        wrapT: wrap,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        generateMipmaps: true,
        depthBuffer: false
      },
      film = new THREE.WebGLMultisampleRenderTarget(px * 2, px * 2, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }),
      out = [0, 1].map(() => {
        const t = new THREE.WebGLRenderTarget(px * cols, px * rows, small);
        t.texture.anisotropy = tile ? 8 : 2;
        t.texture.swShared = true;
        t.texture.generateMipmaps = false; // (once, after the last picture)
        return t;
      }),
      heights = new THREE.WebGLRenderTarget(px, px, small),
      plain = X.pass('uniform sampler2D t; void main() { gl_FragColor = texture2D(t, vUv); }', { t: { value: film.texture } }),
      // How much light reaches a leaf: less where the leaves round it, near and far, stand higher (tZ: heights; its smaller copies are their means)
      print = X.pass(
        `uniform sampler2D t; uniform sampler2D tZ; uniform float uSlopes; uniform float uDark; uniform float uDeep; void main() { vec4 c = texture2D(t, vUv); float z = texture2D(tZ, vUv).r, o = 0.0;
  for (int i = 2; i < 8; i++) o += max(0.0, textureLod(tZ, vUv, float(i)).r - z + 0.02) * (i < 5 ? 1.5 : 1.0);
  float l = exp(-o * mix(3.6, 1.7, uDeep)) * mix(1.0, smoothstep(-0.1, 0.75, z), uDeep); if (c.a < 0.5) l = 0.5;
  if (uSlopes > 0.5) c.b = l; else { c.rgb *= mix(uDark, 1.12, l); ${high ? 'c.a = z;' : ''} } gl_FragColor = c; }`,
        { t: { value: film.texture }, tZ: { value: heights.texture }, uSlopes: { value: 0 }, uDark: { value: 0 }, uDeep: { value: 1 } }
      ),
      mat = new THREE.ShaderMaterial({
        uniforms: { uSlopes: { value: 0 }, uReal: { value: real ? 1 : 0 }, uShift: { value: new THREE.Vector2() } },
        vertexShader: SHOOT_V,
        fragmentShader: X.NOISE + SHOOT_F,
        side: THREE.DoubleSide,
        fog: false
      }),
      scene = new THREE.Scene(),
      cam = new THREE.Camera(),
      shoot = what => {
        mat.uniforms.uSlopes.value = what;
        r.setRenderTarget(film);
        r.autoClear = true;
        const n = tile ? 1 : 0;
        for (let y = -n; y <= n; y++)
          for (let x = -n; x <= n; x++) {
            mat.uniforms.uShift.value.set(2 * x, 2 * y);
            r.render(scene, cam);
            r.autoClear = false;
          }
      };
    const photo = (grow, i) => {
      r.autoClear = false;
      const M = model();
      grow(M, i);
      const mesh = new THREE.Mesh(M.done(), mat);
      mesh.frustumCulled = false;
      scene.add(mesh);
      print.uniforms.uDark.value = [].concat(dark)[i] || [].concat(dark)[0];
      print.uniforms.uDeep.value = i < flat ? 1 : 0.3;
      shoot(2);
      X.draw(plain, heights);
      out.forEach((t, k) => {
        shoot(k);
        print.uniforms.uSlopes.value = k;
        t.viewport.set((i % cols) * px, (rows - 1 - Math.floor(i / cols)) * px, px, px);
        t.scissor.copy(t.viewport);
        t.scissorTest = true;
        if (i === shots.length - 1) t.texture.generateMipmaps = true;
        X.draw(print, t);
      });
      scene.remove(mesh);
      mesh.geometry.dispose();
      r.autoClear = auto;
    };
    // (over the next frames: X.work in core.js)
    shots.forEach((grow, i) => X.work.add('pictures', () => photo(grow, i), tile ? 1 : 0.5));
    X.work.last('pictures', () => {
      for (const d of [film, heights, plain, print, mat]) d.dispose();
    });
    return out;
  };
  X.leafShapes = SHAPES;

  /* ---------- Bark ---------- */
  const BARK_F = `void main() { vec2 u = vUv;
  float fine = fbmp(u, vec2(60.0, 14.0), 5), grain = vnp(u, vec2(300.0, 40.0)), wob = fbmp(u, vec2(3.0, 5.0), 4) - 0.5, wob2 = fbmp(u + 0.4, vec2(14.0, 12.0), 3) - 0.5;
  // oak: long flat ridges that part and join again, deep furrows between, broken across here and there
  vec2 w = u + vec2(0.16 * wob + 0.03 * wob2, 0.02 * wob2);
  vec4 c = cellsp(w, vec2(11.0, 3.0), 0.95), c2 = cellsp(w + 0.37, vec2(19.0, 8.0), 0.95);
  float oak = smoothstep(0.0, 0.42, c.y + 0.1 * (fine - 0.5)) * (0.56 + 0.2 * c.z) * mix(0.72, 1.0, smoothstep(0.0, 0.16, c2.y)) + 0.36 * (fine - 0.42) + 0.07 * grain;
  // pine: big flaky plates
  vec4 p = cellsp(u + vec2(0.06 * wob, 0.0) + 0.03 * wob2, vec2(6.0, 4.0), 0.9);
  float flakes = fbmp(u + p.z * 0.31, vec2(10.0, 9.0), 4);
  float pine = smoothstep(0.02, 0.24, p.y + 0.12 * (fine - 0.5)) * (0.55 + 0.2 * p.z) + 0.42 * (floor(flakes * 7.0) / 7.0 - 0.38) + 0.14 * (fine - 0.5);
  gl_FragColor = clamp(vec4(oak, pine, smoothstep(0.5, 0.72, fbmp(u, vec2(5.0, 5.0), 6)), fbmp(u + 0.7, vec2(4.0, 3.0), 5)), 0.0, 1.0); }`,
    BARK_N = `uniform sampler2D t; void main() { float e = 1.0 / ${BARK}.0;
  vec2 x = texture2D(t, vUv + vec2(e, 0)).rg - texture2D(t, vUv - vec2(e, 0)).rg, y = texture2D(t, vUv + vec2(0, e)).rg - texture2D(t, vUv - vec2(0, e)).rg;
  gl_FragColor = clamp(vec4(x.r, y.r, x.g, y.g) * 2.2 + 0.5, 0.0, 1.0); }`;

  const targets = [];
  X.maxLeaves = () => {
    const T = X.maxTex;
    if (T.leaves) return T;
    const pictures = X.photograph({
      px: CELL,
      cols: COLS,
      rows: ROWS,
      dark: SPRAYS.map((s, i) => (i < X.CELLS.oakBough ? 0.36 : 0.16)),
      flat: X.CELLS.oakBough,
      shots: SPRAYS.map((grow, i) => M => {
        M.back(3);
        grow(M, makeRand(300 + i * 7));
      })
    });
    targets.push(...pictures);
    const bark = X.bake(BARK, BARK_F),
      slopes = X.bake(BARK, BARK_N, { t: { value: bark.texture } });
    targets.push(bark, slopes);
    X.maxPut({ leaves: pictures[0].texture, leavesN: pictures[1].texture, bark: bark.texture, barkN: slopes.texture });
    return T;
  };
  const free = () => {
    X.work.drop('pictures');
    for (const t of targets) t.dispose();
    targets.length = 0;
    X.maxPut({ leaves: null, leavesN: null, bark: null, barkN: null });
  };
  // All of Max's pictures, about 250 MB on the graphics card: made when Max is switched on, given back when it is left
  X.maxPictures = on => {
    if (on) {
      X.maxLeaves();
      X.maxGround.make();
    } else {
      free();
      X.maxGround.free();
    }
  };
})();
