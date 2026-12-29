/* Ready-made pieces for site edits (site-edits.js draws them; the level editor lists them).
   HOW TO ADD ONE: call SW.pieces.add({...}) below. Three kinds:
     object  { key, name, group, build(P), solid: [[hw, hd, h, x, z], ...] | 'tree', tree: {...} }
             build(P) adds simple shapes in metres, standing on y = 0, front facing -z. A colour of 'tint' takes the colour picked in the editor.
     land    { key, name, group: 'Ground', land: { shape, a, b, h, ... } }  a ground shape: it changes the real ground (flight, landing and lift read it)
     set     { key, name, group: 'Sets', set: [[key, x, z, degrees, size, colour], ...] }  several pieces placed in one go, each its own after that
     line    { key, name, group: 'Lines', line: { w, ... } }  drawn along points you click
   Loads after site worlds and before the game scripts. Plain data and geometry: no game state is touched here. */
(function () {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const list = [],
    byKey = {};
  const SP = (SW.pieces = {
    list,
    byKey,
    add(p) {
      if (byKey[p.key]) list.splice(list.indexOf(byKey[p.key]), 1);
      byKey[p.key] = p;
      list.push(p);
      return p;
    }
  });

  /* ---------- Shape builder: many small coloured parts merged into one geometry (one draw call a kind) ---------- */
  SP.geometry = key => {
    const pc = byKey[key];
    if (pc._geo) return pc._geo;
    const pos = [],
      nor = [],
      col = [],
      tint = [],
      M = new THREE.Matrix4(),
      N = new THREE.Matrix3(),
      v = new THREE.Vector3(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler(),
      one = new THREE.Vector3(1, 1, 1);
    const put = (g, hex, x, y, z, ry = 0, rx = 0, rz = 0) => {
      const ng = g.index ? g.toNonIndexed() : g,
        p = ng.attributes.position,
        n = ng.attributes.normal,
        t = hex === 'tint',
        c = t ? { r: 1, g: 1, b: 1 } : SW.util.lin(hex);
      M.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), one);
      N.getNormalMatrix(M);
      for (let i = 0; i < p.count; i++) {
        v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(M);
        pos.push(v.x, v.y, v.z);
        v.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(N).normalize();
        nor.push(v.x, v.y, v.z);
        col.push(c.r, c.g, c.b);
        tint.push(t ? 1 : 0);
      }
    };
    const P = {
      box: (w, h, d, x, y, z, hex, ry) => put(new THREE.BoxGeometry(w, h, d), hex, x, y + h / 2, z, ry),
      cyl: (r0, r1, h, x, y, z, hex, seg = 10) => put(new THREE.CylinderGeometry(r1, r0, h, seg), hex, x, y + h / 2, z), // r0 bottom, r1 top
      tube: (r, len, x, y, z, hex, ry = 0, rx = 0, rz = 0) => put(new THREE.CylinderGeometry(r, r, len, 8), hex, x, y, z, ry, rx, rz),
      cone: (r, h, x, y, z, hex, seg = 8) => put(new THREE.ConeGeometry(r, h, seg), hex, x, y + h / 2, z),
      ball: (r, x, y, z, hex, det = 1, sy = 1) => {
        const g = new THREE.IcosahedronGeometry(r, det);
        g.scale(1, sy, 1);
        put(g, hex, x, y, z);
      },
      roof: (w, h, d, y, hex, x = 0, z = 0, ry = 0) => {
        // gable roof, ridge along z
        const s = new THREE.Shape();
        s.moveTo(-w / 2, 0);
        s.lineTo(0, h);
        s.lineTo(w / 2, 0);
        s.lineTo(-w / 2, 0);
        const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
        g.translate(0, 0, -d / 2);
        put(g, hex, x, y, z, ry);
      },
      rock: (r, x, y, z, hex, seed = 1) => {
        const g = new THREE.IcosahedronGeometry(r, 1),
          p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const a = p.getX(i),
            b = p.getY(i),
            c = p.getZ(i),
            k = 1 + 0.28 * SW.util.vnoise((a / r) * 1.7 + seed, (b / r) * 1.7 + c / r + seed * 2);
          p.setXYZ(i, a * k, b * k * 0.75, c * k);
        }
        g.computeVertexNormals();
        put(g, hex, x, y, z);
      },
      wall: (w, h, d, z, seed, hexA, hexB, top = 0.7) => {
        // a faceted rock wall: ledges, cracks and a broken top; foot 3 m under the ground
        const N = SW.util.vnoise,
          H = h + 3,
          full = new THREE.BoxGeometry(w, H, d, Math.round(w / 2), Math.round(H / 1.6), 3),
          q0 = full.attributes.position;
        for (let i = 0; i < q0.count; i++) {
          let a = q0.getX(i),
            b = q0.getY(i) + H / 2 - 3,
            c = q0.getZ(i);
          const t = clamp((b + 3) / H, 0, 1),
            e = Math.abs(a) / (w / 2),
            cut = 1 + (N(a * 0.23 + seed, 4.2) * 0.22 + N(a * 0.7, seed) * 0.1) * t;
          b = -3 + (b + 3) * cut * (1 - (1 - top) * e * e * t);
          const led = (N(a * 0.13 + seed * 2, b * 0.5) + 0.6 * N(a * 0.6, b * 0.21 + seed) + 0.35 * N(a * 1.1 + 7, b * 1.3)) * 1.7;
          c = c * (1 - 0.35 * t) + (c < 0 ? led : led * 0.4) + t * d * 0.12;
          a += N(b * 0.4, a * 0.3 + seed) * 0.8;
          q0.setXYZ(i, a, b, c + z);
        }
        const g = full.toNonIndexed(),
          A = g.attributes.position.array,
          one1 = new Float32Array(9);
        for (let i = 0; i < A.length; i += 9) {
          one1.set(A.subarray(i, i + 9));
          const f = new THREE.BufferGeometry();
          f.setAttribute('position', new THREE.BufferAttribute(one1.slice(), 3));
          f.computeVertexNormals();
          const y = (one1[1] + one1[4] + one1[7]) / 3,
            k = N(y * 0.9 + seed, one1[0] * 0.08) > 0.05;
          put(f, k ? hexA : hexB, 0, 0, 0);
        }
      }
    };
    pc.build(P);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('tintK', new THREE.Float32BufferAttribute(tint, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    g.userData.keep = true;
    return (pc._geo = g);
  };
  // the instance colour only colours the parts marked 'tint'
  let mat = null;
  SP.material = () => {
    if (mat) return mat;
    mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = sh => {
      sh.vertexShader =
        'attribute float tintK;\n' +
        sh.vertexShader.replace(
          '#include <color_vertex>',
          '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n  vColor.xyz = color.xyz * mix(vec3(1.0), instanceColor.xyz, tintK);\n#endif'
        );
    };
    mat.customProgramCacheKey = () => 'sos-piece-1';
    return mat;
  };

  /* ---------- Ground ---------- (a, b: half length across and along, metres; h: height; b faces the launch direction, -z at 0 degrees) */
  const G = (key, name, land, note) => SP.add({ key, name, group: 'Ground', land, note });
  G('foothill', 'Foothill', { shape: 'hill', a: 170, b: 140, h: 45, rough: 0.35, trees: 'woods' }, 'A rounded hill');
  G(
    'mountain',
    'Small mountain',
    { shape: 'mountain', a: 620, b: 560, h: 210, rough: 0.6, trees: 'woods' },
    'Spurs and gullies, makes its own ridge lift'
  );
  G(
    'ridge',
    'Ridge',
    { shape: 'ridge', a: 650, b: 240, h: 130, rough: 0.4, steep: 0.55, trees: 'woods' },
    'A long ridge, steeper on its front side'
  );
  G('mesa', 'Bluff', { shape: 'mesa', a: 160, b: 110, h: 40, rough: 0.3, trees: 'keep' }, 'Flat top, steep sides');
  G('knoll', 'Knoll', { shape: 'hill', a: 45, b: 40, h: 9, rough: 0.2, trees: 'keep' }, 'A small bump');
  G('hollow', 'Hollow', { shape: 'hill', a: 90, b: 70, h: -14, rough: 0.2, trees: 'keep' }, 'A dip in the ground');
  G('gully', 'Gully', { shape: 'gully', a: 40, b: 220, h: -22, rough: 0.35, trees: 'keep' }, 'A long cut down a slope');
  G(
    'field',
    'Landing field',
    { shape: 'level', a: 70, b: 170, h: 0, soft: 45, trees: 'clear', paint: 1, land: true },
    'Level, mown, no trees, landable'
  );
  G(
    'hayfield',
    'Hay field',
    { shape: 'drape', a: 90, b: 120, h: 0, soft: 14, trees: 'clear', paint: 2, land: true },
    'Follows the ground, no trees'
  );
  G(
    'ploughed',
    'Ploughed field',
    { shape: 'drape', a: 90, b: 120, h: 0, soft: 10, trees: 'clear', paint: 3, land: true },
    'Follows the ground, bare soil'
  );
  G('pad', 'Level pad', { shape: 'level', a: 22, b: 22, h: 0, soft: 16, trees: 'clear', paint: 0 }, 'Flattens a spot for a building');
  G(
    'pond',
    'Pond',
    { shape: 'level', a: 45, b: 35, h: -1.5, soft: 12, round: true, rough: 0.5, trees: 'clear', paint: 5 },
    'Level water with an uneven shore'
  );
  G(
    'lake',
    'Lake',
    { shape: 'level', a: 190, b: 130, h: -2, soft: 22, round: true, rough: 0.75, trees: 'clear', paint: 5 },
    'Bigger water with bays'
  );
  G(
    'quarry',
    'Quarry',
    { shape: 'level', a: 90, b: 70, h: -24, soft: 14, round: true, rough: 0.35, trees: 'clear', paint: 6 },
    'A pit with steep rock sides'
  );
  G(
    'cliffstep',
    'Cliff step',
    { shape: 'mesa', a: 220, b: 90, h: 55, rough: 0.25, trees: 'woods', paint: 0 },
    'Steep-sided block. Put a rock face along its edge'
  );
  G(
    'slope',
    'Grass launch slope',
    { shape: 'level', a: 24, b: 38, h: 0, tilt: 0.3, soft: 26, trees: 'clear', paint: 1, land: true },
    'A smooth mown slope to run down. Add a launch spot at its top'
  );

  /* ---------- Launch ---------- */
  SP.add({ key: 'ramp', name: 'Launch ramp', group: 'Launch', ramp: { len: 14, w: 9, slope: 0.36 }, note: 'Solid deck you can run off' });
  SP.add({
    key: 'woodramp',
    name: 'Wooden cliff ramp',
    group: 'Launch',
    ramp: { len: 7, w: 6, slope: 0.3, lift: 0.6, c: 0x8a6446, clear: 110 },
    note: 'Short and steep, for a cliff edge'
  });
  SP.add({
    key: 'spot',
    name: 'Launch spot',
    group: 'Launch',
    ramp: { len: 4, w: 10, slope: 0, bare: true, clear: 140 },
    note: 'No deck: run straight off the ground here'
  });
  const wood = 0x8a6446,
    woodD = 0x5e412c,
    steel = 0x8a8f96,
    conc = 0xb9b5ad,
    glass = 0x2a3440,
    white = 0xe9e6de;
  SP.add({
    key: 'windsock',
    name: 'Windsock',
    group: 'Launch',
    note: 'Does not turn with the wind yet',
    solid: [[0.3, 0.3, 8, 0, 0]],
    build: P => {
      P.cyl(0.13, 0.08, 8, 0, 0, 0, conc, 6);
      for (let i = 0; i < 5; i++) P.tube(0.62 - i * 0.07, 0.8, 0, 7.5, 0.6 + i * 0.8, i % 2 ? 0xf6f6f2 : 0xff5a14, 0, Math.PI / 2);
    }
  });
  SP.add({
    key: 'flag',
    name: 'Streamer pole',
    group: 'Launch',
    solid: [[0.2, 0.2, 3, 0, 0]],
    build: P => {
      P.cyl(0.05, 0.04, 3, 0, 0, 0, conc, 6);
      P.box(0.05, 0.35, 1.4, 0, 2.5, 0.7, 'tint');
    },
    tint: 0xff5a14
  });
  SP.add({
    key: 'setup',
    name: 'Glider on the ground',
    group: 'Launch',
    tint: 0x1e6fd0,
    solid: [[4.5, 1.6, 1.8, 0, 0]],
    build: P => {
      P.box(4.9, 0.06, 1.5, -2.4, 1.15, 0.3, 'tint', 0.3);
      P.box(4.9, 0.06, 1.5, 2.4, 1.15, 0.3, 'tint', -0.3);
      P.tube(0.04, 3, 0, 1.2, 0, steel, 0, Math.PI / 2);
      P.tube(0.03, 1.6, -0.4, 0.6, -0.4, steel, 0, 0, 0.5);
      P.tube(0.03, 1.6, 0.4, 0.6, -0.4, steel, 0, 0, -0.5);
    }
  });

  /* ---------- Buildings ---------- */
  const B = (key, name, w, d, h, build, tint, note) =>
    SP.add({ key, name, group: 'Buildings', build, tint, note, solid: [[w / 2, d / 2, h, 0, 0]] });
  const wins = (P, w, d, y, n) => {
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) P.box(1.1, 1.2, 0.08, -w / 2 + (w * (i + 0.5)) / n, y, s * (d / 2 + 0.02), glass);
  };
  B(
    'house',
    'House',
    11,
    9,
    7.6,
    P => {
      P.box(11, 5.4, 9, 0, -1, 0, 'tint');
      P.roof(10.4, 3.2, 12, 4.4, 0x4a4a4e, 0, 0, Math.PI / 2);
      wins(P, 11, 9, 1.2, 4);
      P.box(1.1, 2.2, 0.1, 0.6, 0, -4.55, woodD);
      P.box(0.9, 2.2, 0.9, 3.6, 5.6, 1, 0x7a4a3a);
    },
    0xe6dccb
  );
  B(
    'bighouse',
    'Big house',
    17,
    14,
    10.5,
    P => {
      P.box(17, 8, 11, 0, -1, 0, 'tint');
      P.box(8, 7, 5, -4, -1, -6, 'tint');
      P.roof(12.6, 3.6, 18.4, 7, 0x3e4148, 0, 0, Math.PI / 2);
      P.roof(9.4, 3, 7, 6, 0x3e4148, -4, -5.6);
      wins(P, 17, 11, 1, 6);
      wins(P, 17, 11, 4.2, 6);
    },
    0xd9cdb8
  );
  B(
    'cabin',
    'Cabin',
    7,
    8,
    5.4,
    P => {
      P.box(7, 4, 8, 0, -1, 0, 'tint');
      P.roof(8.4, 2.6, 9.6, 3, 0x3f3a36);
      P.box(7, 0.15, 2.2, 0, 0.1, -5, 0x9c7a55);
      for (const x of [-3.2, 3.2]) P.box(0.18, 2.9, 0.18, x, 0.2, -5.9, woodD);
      P.box(1, 2, 0.1, 0, 0.2, -4.03, woodD);
    },
    0x8a5a36
  );
  B(
    'barn',
    'Barn',
    13,
    20,
    10.5,
    P => {
      P.box(13, 7, 20, 0, -1, 0, 'tint');
      P.roof(14, 4.6, 21, 6, 0x8f9296);
      P.box(4.2, 4.4, 0.12, 0, 0, -10.04, white);
      P.box(3.6, 3.9, 0.14, 0, 0.1, -10.08, woodD);
    },
    0x9b2f26
  );
  B(
    'shed',
    'Shed',
    4,
    5,
    3.4,
    P => {
      P.box(4, 3, 5, 0, -0.5, 0, 'tint');
      P.roof(4.6, 1.1, 5.6, 2.5, 0x5a5d62);
    },
    0xa8a095
  );
  B(
    'hangar',
    'Metal shop',
    14,
    18,
    8,
    P => {
      P.box(14, 6.4, 18, 0, -1, 0, 'tint');
      P.roof(14.6, 2.2, 18.6, 5.4, 0x6d7378);
      P.box(5, 4.2, 0.1, 0, 0, -9.04, 0x6d7378);
    },
    0xb9bcbf
  );
  B(
    'flat',
    'Flat-roof building',
    20,
    20,
    6,
    P => {
      P.box(20, 7, 20, 0, -1, 0, 'tint');
      P.box(20.3, 0.5, 20.3, 0, 5.8, 0, 0x8f9296);
      P.box(3, 1.2, 2.4, 4, 6.3, 3, 0x9aa0a5);
      for (const s of [-1, 1]) {
        P.box(16, 1.4, 0.08, 0, 1.6, s * 10.03, glass);
        P.box(0.08, 1.4, 16, s * 10.03, 1.6, 0, glass);
      }
    },
    0xcfc8ba,
    'Shops, schools, warehouses'
  );
  B(
    'trailer',
    'Mobile home',
    4.4,
    14,
    4,
    P => {
      P.box(4.4, 3.2, 14, 0, 0.3, 0, 'tint');
      P.roof(4.8, 0.6, 14.3, 3.5, 0xc8c8c8);
      P.box(4, 0.6, 13, 0, -0.3, 0, 0x55575a);
    },
    0xded8cb
  );
  B(
    'container',
    'Container',
    2.5,
    12.2,
    2.6,
    P => {
      P.box(2.44, 2.6, 12.2, 0, 0, 0, 'tint');
    },
    0x2f6b9a
  );
  B(
    'church',
    'Church',
    10,
    22,
    9,
    P => {
      P.box(10, 7.5, 20, 0, -1, 1, 'tint');
      P.roof(11, 4.6, 21, 6.5, 0x3c3f44, 0, 1);
      P.box(4.4, 12, 4.4, 0, -1, -10, 'tint');
      P.cone(3.2, 11, 0, 11, -10, 0x3c3f44, 4);
    },
    0xf2f0ea
  );
  B(
    'school',
    'School',
    62,
    34,
    9,
    P => {
      P.box(62, 8, 18, 0, -1, -8, 'tint');
      P.box(22, 9.5, 18, -20, -1, 8, 'tint');
      P.box(62.4, 0.5, 18.4, 0, 6.8, -8, 0x8f9296);
      P.box(22.4, 0.5, 18.4, -20, 8.3, 8, 0x8f9296);
      for (const y of [0.9, 4]) for (let i = 0; i < 12; i++) P.box(3.4, 1.5, 0.08, -28 + i * 5.1, y, -17.03, glass);
      P.box(5, 3, 0.1, 6, 0, 1.04, glass);
    },
    0xb5654a,
    'Two storeys, flat roof'
  );
  B(
    'warehouse',
    'Warehouse',
    40,
    70,
    9.5,
    P => {
      P.box(40, 9.5, 70, 0, -1, 0, 'tint');
      P.box(40.4, 0.5, 70.4, 0, 8.3, 0, 0xa4a8ab);
      for (let i = 0; i < 5; i++) P.box(4, 4.2, 0.1, -15 + i * 7.5, 0.4, -35.04, 0x6d7378);
      for (let i = 0; i < 4; i++) P.box(2.2, 1, 2.2, i % 2 ? 8 : -8, 8.8, -24 + i * 16, 0x9aa0a5);
    },
    0xc9ccce
  );
  B(
    'store',
    'Store',
    26,
    20,
    6.5,
    P => {
      P.box(26, 6, 20, 0, -1, 0, 'tint');
      P.box(26.6, 1.6, 1, 0, 4.4, -10.2, 0x9b2f26);
      P.box(20, 2.6, 0.1, 0, 0.6, -10.04, glass);
      P.box(26.2, 0.4, 20.2, 0, 4.9, 0, 0x8f9296);
      P.box(2.4, 1.1, 2, 5, 5.3, 3, 0x9aa0a5);
    },
    0xded6c6
  );
  B(
    'gas',
    'Gas station',
    16,
    22,
    6,
    P => {
      P.box(14, 5, 8, 0, -1, 7, 'tint');
      P.box(14.4, 0.5, 8.4, 0, 3.8, 7, 0x8f9296);
      P.box(10, 2.2, 0.1, 0, 0.6, 2.96, glass);
      P.box(13, 0.8, 9, 0, 4.7, -5, 0xc8322a);
      for (const x of [-5, 5]) for (const z of [-7.5, -2.5]) P.box(0.35, 4.7, 0.35, x, 0, z, white);
      for (const x of [-3, 3]) P.box(0.8, 1.6, 1.4, x, 0, -5, white);
    },
    0xeae6dc
  );
  B(
    'farmhouse',
    'Farmhouse',
    13,
    13,
    9.5,
    P => {
      P.box(9, 7, 9, 0, -1, 1, 'tint');
      P.roof(10, 3.4, 10, 6, 0x5b4a44, 0, 1);
      P.box(13, 0.25, 4, 0, 0.2, -5, 0x9c7a55);
      P.box(13, 0.25, 4.4, 0, 3, -5, 0x5b4a44);
      for (const x of [-6, -2, 2, 6]) P.box(0.22, 2.8, 0.22, x, 0.3, -6.8, white);
      for (const y of [0.9, 3.6]) for (const x of [-2.6, 2.6]) P.box(1.1, 1.4, 0.08, x, y, -3.54, glass);
      P.box(0.8, 3, 0.8, 3.2, 6.4, 3, 0x7a4a3a);
    },
    0xf0ece2
  );
  SP.add({
    key: 'bridge',
    name: 'Bridge',
    group: 'Buildings',
    note: 'Stretch it with Depth, lift it with Raise',
    solid: [[4, 14, 1.3, 0, 0]],
    build: P => {
      P.box(8, 0.9, 28, 0, -0.7, 0, conc);
      P.box(7, 0.06, 28, 0, 0.2, 0, 0x4d4f53);
      for (const x of [-3.8, 3.8]) {
        P.box(0.2, 0.3, 28, x, 1, 0, steel);
        for (let i = 0; i < 8; i++) P.box(0.18, 1, 0.18, x, 0.2, -13 + i * 3.7, steel);
      }
      for (const z of [-7, 7]) for (const x of [-2.6, 2.6]) P.cyl(0.6, 0.55, 14, x, -14.6, z, conc, 8);
    }
  });
  SP.add({
    key: 'silo',
    name: 'Silo',
    group: 'Buildings',
    tint: 0xb9bcbf,
    solid: [[3, 3, 14, 0, 0]],
    build: P => {
      P.cyl(3, 3, 12.5, 0, -0.5, 0, 'tint', 14);
      P.ball(3, 0, 12, 0, 0x8f9296, 1, 0.6);
    }
  });
  SP.add({
    key: 'watertower',
    name: 'Water tower',
    group: 'Buildings',
    tint: 0xdfe6ea,
    solid: [[5, 5, 30, 0, 0]],
    build: P => {
      for (const [x, z] of [
        [-3, -3],
        [3, -3],
        [3, 3],
        [-3, 3]
      ])
        P.cyl(0.35, 0.3, 21, x, 0, z, steel, 6);
      P.cyl(0.8, 0.8, 21, 0, 0, 0, steel, 8);
      P.cyl(5, 5, 6, 0, 21, 0, 'tint', 16);
      P.cone(5.2, 2.6, 0, 27, 0, 0x9aa4aa, 16);
    }
  });
  SP.add({
    key: 'mast',
    name: 'Radio mast',
    group: 'Buildings',
    solid: [[1.5, 1.5, 80, 0, 0]],
    build: P => {
      for (let i = 0; i < 8; i++) P.cyl(1.1 - i * 0.08, 1.05 - i * 0.08, 10, 0, i * 10, 0, i % 2 ? 0xf2f2f2 : 0xc8322a, 4);
      P.ball(0.6, 0, 80.4, 0, 0xff3020, 0);
    }
  });

  /* ---------- Trees and rocks ---------- (tree: solid the way the game's own trees are; r, h at scale 1) */
  const T = (key, name, build, note) => SP.add({ key, name, group: 'Trees and rocks', build, tree: true, scatter: true, note });
  T('oak', 'Hardwood', P => {
    P.cyl(0.5, 0.3, 5, 0, -0.5, 0, 0x5f4632, 6);
    P.ball(3.2, 0, 7.2, 0, 0x4b6b2c);
    P.ball(2.5, 1.7, 8.8, 0.6, 0x5a7a34);
    P.ball(2.3, -1.5, 8.4, -0.9, 0x466428);
  });
  T('pine', 'Pine', P => {
    P.cyl(0.4, 0.2, 5, 0, -0.5, 0, 0x5a4030, 6);
    P.cone(2.9, 6, 0, 3, 0, 0x2f4f28, 9);
    P.cone(2.2, 5, 0, 6.4, 0, 0x34562c, 9);
    P.cone(1.4, 4.2, 0, 9.6, 0, 0x2b4a25, 8);
  });
  T('deadtree', 'Dead tree', P => {
    P.cyl(0.35, 0.12, 9, 0, -0.5, 0, 0x8a8074, 6);
    P.tube(0.09, 3, 0.9, 5.6, 0, 0x8a8074, 0, 0, -0.9);
    P.tube(0.08, 2.6, -0.8, 6.8, 0.2, 0x8a8074, 0.6, 0, 0.8);
  });
  SP.add({
    key: 'bush',
    name: 'Bush',
    group: 'Trees and rocks',
    scatter: true,
    build: P => {
      P.ball(1.1, 0, 0.6, 0, 0x55702e, 1, 0.8);
      P.ball(0.8, 0.8, 0.5, 0.3, 0x4b6528, 1, 0.8);
    }
  });
  SP.add({
    key: 'boulder',
    name: 'Boulder',
    group: 'Trees and rocks',
    scatter: true,
    solid: [[1.6, 1.6, 1.7, 0, 0]],
    build: P => P.rock(2, 0, 0.5, 0, 0x8d7e62, 3)
  });
  SP.add({
    key: 'rocks',
    name: 'Rock pile',
    group: 'Trees and rocks',
    scatter: true,
    solid: [[3, 3, 1.6, 0, 0]],
    build: P => {
      P.rock(1.7, 0, 0.3, 0, 0x75726a, 2);
      P.rock(1.2, 2.1, 0.2, 0.7, 0x8d7e62, 5);
      P.rock(1, -1.6, 0.1, 1.4, 0xa89c80, 8);
      P.rock(0.8, 0.6, 0.1, -1.9, 0x75726a, 11);
    }
  });
  SP.add({
    key: 'crag',
    name: 'Rock outcrop',
    group: 'Trees and rocks',
    solid: [[5, 4, 7, 0, 0]],
    build: P => {
      P.rock(5, 0, 1.6, 0, 0x8d7e62, 4);
      P.rock(4, 3.4, 0.8, 1.8, 0x75726a, 7);
      P.rock(3.2, -3.6, 1, 1.2, 0xa89c80, 9);
    }
  });

  SP.add({
    key: 'rockface',
    name: 'Rock face',
    group: 'Trees and rocks',
    solid: [[11, 3, 13, 0, 1]],
    note: 'A 22 m wide wall. Set it against a steep edge',
    build: P => P.wall(22, 14, 6, 1, 3, 0x8d7e62, 0x75726a, 0.85)
  });
  SP.add({
    key: 'rockledge',
    name: 'Rock ledge',
    group: 'Trees and rocks',
    solid: [[8, 2.4, 4.5, 0, 0.8]],
    build: P => P.wall(17, 5, 5, 0.8, 6, 0xa89c80, 0x8d7e62, 0.55)
  });
  SP.add({
    key: 'spire',
    name: 'Rock spire',
    group: 'Trees and rocks',
    solid: [[4, 4, 20, 0, 0]],
    build: P => {
      P.wall(8, 19, 7, 0, 5, 0x8d7e62, 0x75726a, 0.6);
      P.rock(4.4, 3, 0.6, 1.5, 0x75726a, 4);
      P.rock(3.4, -3.4, 0.4, -1, 0xa89c80, 9);
    }
  });

  /* ---------- Small things ---------- */
  const O = (key, name, build, solid, tint) => SP.add({ key, name, group: 'Small things', build, solid, tint });
  O(
    'car',
    'Car',
    P => {
      P.box(1.8, 0.7, 4.4, 0, 0.35, 0, 'tint');
      P.box(1.6, 0.6, 2.2, 0, 1.05, 0.2, glass);
      for (const x of [-0.8, 0.8]) for (const z of [-1.4, 1.4]) P.tube(0.34, 0.24, x, 0.34, z, 0x1c1c1e, 0, 0, Math.PI / 2);
    },
    [[0.9, 2.2, 1.6, 0, 0]],
    0xb8322a
  );
  O(
    'rv',
    'Camper van',
    P => {
      P.box(2.4, 2.6, 7, 0, 0.5, 0, 'tint');
      P.box(2.3, 0.8, 0.1, 0, 1.7, -3.53, glass);
      for (const x of [-1.1, 1.1]) for (const z of [-2.2, 2.2]) P.tube(0.4, 0.3, x, 0.4, z, 0x1c1c1e, 0, 0, Math.PI / 2);
    },
    [[1.2, 3.5, 3.1, 0, 0]],
    0xf0eee6
  );
  O('picnic', 'Picnic table', P => {
    P.box(2, 0.08, 0.9, 0, 0.72, 0, wood);
    for (const z of [-0.8, 0.8]) P.box(2, 0.07, 0.3, 0, 0.42, z, wood);
    for (const x of [-0.7, 0.7]) P.box(0.08, 0.72, 1.4, x, 0, 0, woodD);
  });
  O('haybale', 'Hay bale', P => P.tube(0.8, 1.3, 0, 0.8, 0, 0xc2a758, 0, 0, Math.PI / 2), [[0.7, 0.8, 1.6, 0, 0]]);
  O(
    'sign',
    'Sign',
    P => {
      P.box(0.1, 2, 0.1, -0.9, 0, 0, woodD);
      P.box(0.1, 2, 0.1, 0.9, 0, 0, woodD);
      P.box(2.2, 0.9, 0.08, 0, 1.1, 0, 'tint');
    },
    [[1.1, 0.1, 2, 0, 0]],
    0x2f5d3a
  );
  O(
    'pole',
    'Power pole',
    P => {
      P.cyl(0.2, 0.14, 11, 0, 0, 0, 0x6b5a46, 6);
      P.box(2.6, 0.18, 0.18, 0, 10, 0, 0x6b5a46);
    },
    [[0.3, 0.3, 11, 0, 0]]
  );

  O(
    'truck',
    'Pickup',
    P => {
      P.box(1.9, 0.7, 5.4, 0, 0.45, 0, 'tint');
      P.box(1.8, 0.75, 1.9, 0, 1.15, -0.5, glass);
      P.box(1.6, 0.1, 2, 0, 1.1, 1.6, 0x2a2c2e);
      for (const x of [-0.85, 0.85]) for (const z of [-1.7, 1.7]) P.tube(0.4, 0.28, x, 0.4, z, 0x1c1c1e, 0, 0, Math.PI / 2);
    },
    [[0.95, 2.7, 1.9, 0, 0]],
    0x2f5fa8
  );
  O(
    'tractor',
    'Tractor',
    P => {
      P.box(1.1, 1, 2.6, 0, 0.7, -0.5, 'tint');
      P.box(1.4, 1.5, 1.3, 0, 1.2, 1, glass);
      P.box(1.5, 0.1, 1.5, 0, 2.7, 1, 'tint');
      for (const x of [-0.9, 0.9]) {
        P.tube(0.8, 0.4, x, 0.8, 1, 0x1c1c1e, 0, 0, Math.PI / 2);
        P.tube(0.45, 0.3, x, 0.45, -1.4, 0x1c1c1e, 0, 0, Math.PI / 2);
      }
    },
    [[1.1, 1.9, 2.8, 0, 0]],
    0x2f7a3a
  );
  O('target', 'Landing target', P => {
    for (const [r, c, y] of [
      [9, 0xf4f4f0, 0.05],
      [6, 0xd8322a, 0.08],
      [3, 0xf4f4f0, 0.11],
      [1, 0xd8322a, 0.14]
    ])
      P.cyl(r, r, 0.03, 0, y, 0, c, 28);
  });
  O(
    'canopytent',
    'Shade tent',
    P => {
      for (const x of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) P.cyl(0.04, 0.04, 2.2, x, 0, z, steel, 5);
      P.cone(2.4, 1, 0, 2.2, 0, 'tint', 4);
    },
    [[1.6, 1.6, 3.2, 0, 0]],
    0x1e6fd0
  );
  O(
    'billboard',
    'Billboard',
    P => {
      P.cyl(0.35, 0.3, 7, 0, 0, 0, steel, 8);
      P.box(12, 4, 0.4, 0, 6, 0, 'tint');
      P.box(12.4, 0.2, 0.9, 0, 5.8, -0.2, steel);
    },
    [[6, 0.4, 10, 0, 0]],
    0xe9e6de
  );

  /* ---------- Sets ---------- (key, x, z, degrees, size, colour; -z is the front) */
  const ST = (key, name, set, note) => SP.add({ key, name, group: 'Sets', set, note });
  ST(
    'set-lz',
    'Landing field set',
    [
      ['target', 0, 0],
      ['windsock', 32, -18],
      ['flag', -26, 24],
      ['setup', -38, 30, 40],
      ['setup', -46, 14, 70, 1, 0xd23a2a],
      ['canopytent', -36, -8],
      ['picnic', -42, -14, 20],
      ['car', -52, -24, 80],
      ['truck', -52, -31, 85],
      ['rv', -53, -40, 90],
      ['sign', -30, -40, 15]
    ],
    'Target, windsock, gliders, shade and cars'
  );
  ST(
    'set-launch',
    'Launch set',
    [
      ['windsock', 12, 4],
      ['flag', -9, -4],
      ['setup', -8, 22, 10],
      ['setup', 6, 26, -20, 1, 0xe0a020],
      ['setup', 18, 20, 30, 1, 0x2f7a3a],
      ['picnic', -18, 28],
      ['car', -14, 42, 90],
      ['truck', -6, 42, 90],
      ['car', 2, 42, 90, 1, 0x3a4a5a],
      ['sign', 14, 36]
    ],
    'Goes behind a ramp or launch spot'
  );
  ST(
    'set-farm',
    'Farm',
    [
      ['farmhouse', -34, 6, 10],
      ['barn', 12, 0, 0],
      ['silo', 24, 8],
      ['shed', -14, 26, 20],
      ['tractor', 0, -18, 60],
      ['truck', -22, -8, 100],
      ['haybale', 32, -20],
      ['haybale', 35, -17, 30],
      ['haybale', 38, -22, 70],
      ['oak', -46, 20],
      ['oak', -50, -8, 0, 1.2],
      ['oak', -26, 24, 0, 0.9]
    ],
    'House, barn, silo, tractor and trees'
  );
  ST(
    'set-town',
    'Small town corner',
    [
      ['store', 0, 24, 0],
      ['gas', 38, 24, 0],
      ['church', -40, 32, 0],
      ['house', -70, 26, 5],
      ['house', 72, 28, -8, 1, 0xbfcfd6],
      ['house', -62, -28, 180, 1, 0xd8c8a4],
      ['house', -34, -28, 176, 1, 0xc9b6a6],
      ['bighouse', 0, -32, 182],
      ['house', 34, -28, 180, 1, 0xe2e2d8],
      ['car', -8, 7, 90],
      ['car', 2, 7, 90, 1, 0x3a4a5a],
      ['truck', 12, 7, 90],
      ['oak', -52, 16],
      ['oak', 56, 14],
      ['oak', -18, -20],
      ['oak', 18, -22]
    ],
    'Draw a road through the middle'
  );
  ST(
    'set-camp',
    'Campground',
    [
      ['cabin', -18, 12, 20],
      ['cabin', 4, 18, -10],
      ['cabin', 24, 10, -30],
      ['rv', -12, -12, 60],
      ['rv', 10, -14, 110],
      ['picnic', 0, 0],
      ['picnic', 14, 0, 40],
      ['pine', -30, 4],
      ['pine', -26, 22, 0, 1.2],
      ['pine', 14, 28],
      ['pine', 36, 20, 0, 0.9],
      ['pine', 32, -8]
    ],
    'Cabins, campers and pines'
  );
  ST('set-rocks', 'Rocky outcrop', [
    ['crag', 0, 0],
    ['crag', 12, 4, 80, 0.7],
    ['boulder', -9, -5],
    ['boulder', 7, -8, 40, 1.4],
    ['rocks', -5, 9],
    ['rocks', 17, -5, 60],
    ['bush', -12, 4],
    ['bush', 3, 10],
    ['pine', -8, 14, 0, 0.8]
  ]);

  /* ---------- Lines ---------- */
  const L = (key, name, line, note) => SP.add({ key, name, group: 'Lines', line, note });
  L('road', 'Paved road', { w: 7, color: 0x4d4f53, clear: 7 }, 'Lies on the ground, clears the trees');
  L('dirtroad', 'Dirt road', { w: 4.5, color: 0x9a7b56, clear: 4 }, 'Lies on the ground, clears the trees');
  L('trail', 'Footpath', { w: 1.6, color: 0xa58a63, clear: 1 }, 'A narrow trail');
  L('stream', 'Stream', { w: 5, color: 0x3d6470, clear: 1 }, 'Flat water strip');
  L('fence', 'Fence', { posts: 2.4, postH: 1.1, rails: [0.5, 0.95], color: wood }, 'Posts and rails');
  L('power', 'Power line', { posts: 55, postH: 11, wires: 0.02, color: 0x6b5a46, cable: true }, 'Solid wires: gliders can hit them');
  L('treeline', 'Tree line', { trees: 7, kind: 'oak' }, 'A row of trees along the line');
  L(
    'cliffline',
    'Rock face line',
    { trees: 18, kind: 'rockface', along: true },
    'A rock wall that follows your line. The rock looks to the left of the way you draw'
  );
  L('hedge', 'Hedge', { trees: 1.7, kind: 'bush' }, 'A dense row of bushes');
  L('row', 'Row of houses', { trees: 34, kind: 'house', along: true }, 'Houses facing left of the way you draw');
  SP.PAINT = [
    null,
    ['Mown grass', 0x7dba45],
    ['Hay', 0xa3a35e],
    ['Ploughed', 0x8c7350],
    ['Gravel', 0x9a958c],
    ['Water', 0x34575c],
    ['Rock', 0x86796a],
    ['Pasture', 0x6f9a3d],
    ['Red clay', 0xb4532e],
    ['Forest floor', 0x3f5a28]
  ];
})();
