/* Max graphics: the real towns of the Jungfrau map (docs/JUNGFRAU-MAX.md): every building where it stands, with its size, its height and its roof
   (jungfrau-houses-data.js, 30,000 of them, 360 KB, loaded on Max only). They take the place of the chalets that worlds/jungfrau-villages.js puts up
   for the other levels: those are hidden and their solid boxes taken out, and the real houses are as solid. Switched off, all is as it was.

   A house is two shapes, drawn many at once: the walls (plaster below, dark boards above, or plaster all the way up; windows with a lintel and
   sill in the shader) and a pitched roof that hangs over them. They are kept in squares of SQUARE m, so that what is out of the picture or past
   SEEN is not drawn. Farther off the air photo on the ground has the roofs. None stands at a launch or on a landing field.
   To change: SEEN, OVER (m a roof hangs over), the colours.
   Uses: render/ultra/core.js, alps.js (X.alps.on, X.alps.with), country.js (X.country.rebuild), world/engine-world.js (siteParts), render/cloud-shade.js,
     util/util.js, util/kept-files.js, THREE. Used by: nobody by name; through X.parts, and before country.js looks for houses (index.html's order). */
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    { hash } = SW.util;
  const FILE = 'src/world/worlds/jungfrau-houses-data.js',
    SQUARE = 1500, // m
    SEEN = { walls: 5500, roofs: 9000, shadow: 1300 }, // m
    OVER = 0.9,
    TIMBER = 0.68, // of the houses have boards above, the others are plaster
    CHURCH = 1,
    OPEN = 2; // (the kinds in the data)

  /* ---------- The houses ---------- */
  function read(D) {
    const bytes = Uint8Array.from(atob(D.b64), c => c.charCodeAt(0)),
      out = [],
      W = E.world,
      B = W.far,
      open = []; // the launches and landing fields of all the sites
    for (const S of Object.values(SW.jungfrau.SITES))
      open.push({ x: S.start.x, z: S.start.z, r: 75 }, { x: S.lz.x, z: S.lz.z, r: S.lz.field * 1.2 });
    for (let i = 0, o = 0; i < D.n; i++, o += D.bytes) {
      const x = D.x0 + (bytes[o] | (bytes[o + 1] << 8)) * D.step,
        z = D.z0 + (bytes[o + 2] | (bytes[o + 3] << 8)) * D.step;
      if (x < B.x0 || x > B.x1 || z < B.z0 || z > B.z1) continue;
      const hw = Math.max(bytes[o + 4] / 4, 1.5),
        hl = Math.max(bytes[o + 5] / 4, 1.5),
        size = Math.hypot(hw, hl);
      if (open.some(p => Math.hypot(x - p.x, z - p.z) < p.r + size)) continue;
      if (W.race && !W.houseAt(x, z)) continue; // (the lane of a speed race)
      const rot = (bytes[o + 6] / 256) * Math.PI,
        c = Math.cos(rot),
        s = Math.sin(rot);
      let low = E.sampleH(x, z); // the lowest ground under its corners
      for (const [u, v] of [
        [-hw, -hl],
        [hw, -hl],
        [-hw, hl],
        [hw, hl]
      ])
        low = Math.min(low, E.sampleH(x + u * c + v * s, z - u * s + v * c));
      out.push({
        x,
        z,
        y: low,
        hw,
        hl,
        rot,
        wall: Math.max(bytes[o + 7] / 4, 2.2),
        rise: (bytes[o + 8] & 63) * 0.4,
        kind: bytes[o + 8] >> 6
      });
    }
    return out;
  }

  /* ---------- Shapes and materials ---------- */
  const wallShape = new THREE.BoxGeometry(2, 1, 2).translate(0, 0.5, 0),
    roofShape = (() => {
      // a prism with its ridge along z: two slopes, two gables, and its underside
      const g = new THREE.BufferGeometry(),
        p = [],
        tri = (...c) => p.push(...c.flat()),
        a = [-1, 0, 1],
        b = [1, 0, 1],
        t = [0, 1, 1],
        A = [-1, 0, -1],
        B = [1, 0, -1],
        T = [0, 1, -1];
      tri(a, b, t);
      tri(B, A, T);
      (tri(b, B, T), tri(b, T, t));
      (tri(A, a, t), tri(A, t, T));
      (tri(a, A, B), tri(a, B, b));
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.computeVertexNormals();
      return g;
    })();
  // What a wall and a roof look like, worked out from the place on the house (vAt, m) and which way the face looks (vOut, the house's own frame)
  const LOOK = {
    walls: `vec2 q = vec2(abs(vOut.x) > 0.5 ? vAt.z : vAt.x, vAt.y); float px = length(fwidth(q)) + 1e-4, near = 1.0 - smoothstep(0.12, 0.5, px);
  bool boards = diffuseColor.r < 0.3; vec3 c = diffuseColor.rgb;
  float up = smoothstep(2.65 - px, 2.65 + px, q.y); if (boards) { c = mix(vec3(0.56, 0.54, 0.49), c * mix(1.0, 0.8 + 0.4 * step(0.16, fract(q.y / 0.24)), near), up); }
  vec2 id = floor(vec2(q.x / 2.6, (q.y - 0.75) / 2.7)), w = vec2(fract(q.x / 2.6) - 0.5, fract((q.y - 0.75) / 2.7)) * vec2(2.6, 2.7);
  float some = step(0.22, fract(sin(dot(id, vec2(12.99, 78.23)) + vSeed * 40.0) * 43758.5)) * step(-0.5, id.y) * step(q.y + 0.6, vTop);
  float pane = some * (1.0 - smoothstep(0.5 - px, 0.5 + px, abs(w.x))) * smoothstep(0.15 - px, 0.15 + px, w.y) * (1.0 - smoothstep(1.35 - px, 1.35 + px, w.y));
  float frame = some * (1.0 - smoothstep(0.95 - px, 0.95 + px, abs(w.x))) * smoothstep(0.1 - px, 0.1 + px, w.y) * (1.0 - smoothstep(1.4 - px, 1.4 + px, w.y));
  vec3 shutter = vSeed > 0.6 ? vec3(0.05, 0.12, 0.06) : vSeed > 0.35 ? vec3(0.2, 0.045, 0.03) : vec3(0.13, 0.075, 0.045);
  c = mix(c, shutter, frame * 0.85); c = mix(c, vec3(0.035, 0.045, 0.055), pane); diffuseColor.rgb = c * (0.72 + 0.28 * smoothstep(0.0, 1.5, q.y));`,
    roofs: `vec3 c = diffuseColor.rgb; float px = length(fwidth(vAt)) + 1e-4;
  if (vOut.y < -0.5) c = vec3(0.05, 0.035, 0.025); else if (abs(vOut.z) > 0.7) c = vec3(0.12, 0.07, 0.042) * mix(1.0, 0.8 + 0.4 * step(0.2, fract(vAt.x / 0.24)), 1.0 - smoothstep(0.05, 0.2, px));
  else { float row = floor(vAt.y / 0.3), n = fract(sin(row * 12.9 + floor(vAt.z / 0.5 + row * 0.5) * 78.2 + vSeed * 9.0) * 43758.5); c *= mix(1.0, 0.78 + 0.44 * n, 1.0 - smoothstep(0.15, 0.6, px)); }
  diffuseColor.rgb = c;`
  };
  const made = {};
  function material(what) {
    if (made[what]) return made[what];
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
    m.swKeep = true; // (surface.js leaves it as it is)
    m.onBeforeCompile = sh => {
      sh.vertexShader =
        'varying vec3 vAt; varying vec3 vOut; varying float vSeed; varying float vTop;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
  { vec3 big = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vAt = position * big; vTop = big.y; vOut = normal;
    vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(0.129898, 0.78233))) * 437.585); }`
        );
      sh.fragmentShader =
        'varying vec3 vAt; varying vec3 vOut; varying float vSeed; varying float vTop;\n' +
        sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n  { ${LOOK[what]} }`);
    };
    m.customProgramCacheKey = () => 'alps-town-' + what;
    return (made[what] = SW.cloudShade.add(m));
  }
  const BOARDS = [
      [0.13, 0.066, 0.034],
      [0.085, 0.045, 0.026],
      [0.19, 0.115, 0.066],
      [0.065, 0.045, 0.034]
    ],
    PLASTER = [
      [0.68, 0.66, 0.6],
      [0.6, 0.55, 0.44],
      [0.55, 0.52, 0.48]
    ],
    ROOFS = [
      [0.1, 0.075, 0.062], // brown tiles
      [0.085, 0.082, 0.082], // slate
      [0.15, 0.085, 0.06], // red-brown tiles
      [0.17, 0.165, 0.155] // weathered shingles
    ];
  const of = (list, k) => list[Math.floor(k * list.length * 0.9999)];

  /* ---------- Building and taking away ---------- */
  let town = null; // { group, squares: [{ x, z, walls, roofs }], old: the boxes that were there, hidden: the chalets' meshes }
  function build() {
    const { group, boxes, hashBoxes } = E.siteParts(),
      squares = new Map(),
      put = new THREE.Matrix4(),
      turn = new THREE.Quaternion(),
      at = new THREE.Vector3(),
      big = new THREE.Vector3(),
      up = new THREE.Vector3(0, 1, 0),
      tint = new THREE.Color();
    town = { group: new THREE.Group(), squares: [], old: boxes.slice(), hidden: [] };
    group.traverse(o => {
      if (o.name === 'chalets' && o.visible) town.hidden.push(o);
    });
    for (const o of town.hidden) o.visible = false;
    let n = 0;
    for (const b of town.old) if (b.kind !== 'chalet') boxes[n++] = b;
    boxes.length = n;
    for (const h of read(SW.jungfrauHouses)) {
      const key = Math.floor(h.x / SQUARE) + ',' + Math.floor(h.z / SQUARE);
      if (!squares.has(key)) squares.set(key, []);
      squares.get(key).push(h);
      const top = h.y + h.wall + h.rise * 0.8;
      boxes.push({
        x: h.x,
        z: h.z,
        hw: h.hw + OVER * 0.5,
        hd: h.hl + OVER * 0.5,
        y0: h.y - 2,
        y1: top,
        c: Math.cos(h.rot),
        s: Math.sin(h.rot),
        r: Math.hypot(h.hw, h.hl) + OVER,
        kind: 'chalet',
        gate: undefined
      });
    }
    hashBoxes();
    for (const list of squares.values()) {
      const box = new THREE.Box3();
      for (const h of list) box.expandByPoint(at.set(h.x, h.y, h.z));
      const ball = box.getBoundingSphere(new THREE.Sphere());
      ball.radius += 40;
      const shape = g => {
          const own = new THREE.BufferGeometry(); // (the same points; a boundary of its own, by which three.js leaves out what is not in the picture)
          own.attributes = g.attributes;
          own.index = g.index;
          own.boundingSphere = ball;
          return own;
        },
        walls = new THREE.InstancedMesh(shape(wallShape), material('walls'), list.length),
        roofs = new THREE.InstancedMesh(shape(roofShape), material('roofs'), list.length);
      list.forEach((h, i) => {
        const a = hash(Math.round(h.x * 2), Math.round(h.z * 2)),
          b = hash(Math.round(h.z * 2) + 7, Math.round(h.x * 2)),
          rise = Math.max(h.rise, 0.35),
          drop = (rise * OVER) / h.hw; // (the eaves hang lower than the top of the wall)
        turn.setFromAxisAngle(up, h.rot);
        walls.setMatrixAt(i, put.compose(at.set(h.x, h.y - 1, h.z), turn, big.set(h.hw, h.wall + 1, h.hl)));
        roofs.setMatrixAt(i, put.compose(at.set(h.x, h.y + h.wall - drop, h.z), turn, big.set(h.hw + OVER, rise + drop, h.hl + OVER)));
        const large = h.hw > 9 || h.kind !== 0;
        walls.setColorAt(i, tint.setRGB(...(h.kind === CHURCH ? PLASTER[0] : !large && a < TIMBER ? of(BOARDS, b) : of(PLASTER, b))));
        const k = 0.8 + 0.4 * a;
        roofs.setColorAt(i, tint.setRGB(...(h.kind === OPEN ? ROOFS[3] : of(ROOFS, b)).map(v => v * k)));
      });
      for (const o of [walls, roofs]) o.receiveShadow = true;
      town.group.add(walls, roofs);
      town.squares.push({ x: ball.center.x, z: ball.center.z, r: ball.radius, walls, roofs });
    }
    group.add(town.group);
  }
  function free() {
    if (!town) return;
    const { group, boxes, hashBoxes } = E.siteParts();
    for (const o of town.hidden) o.visible = true;
    if (town.group.parent === group) {
      group.remove(town.group); // (else the world it stood in is gone, and its boxes with it)
      boxes.length = 0;
      for (const b of town.old) boxes.push(b);
      hashBoxes();
    }
    for (const o of town.group.children) o.dispose();
    town = null;
  }

  let loading = null;
  const load = () =>
    (loading =
      loading ||
      new Promise((ok, no) => {
        const s = document.createElement('script'),
          asTag = () => {
            // (a page opened from the disk, where a browser lets no page fetch files)
            s.src = FILE + SW.fresh;
            s.onload = ok;
            s.onerror = () => {
              loading = null;
              no(new Error(FILE + ' did not load'));
            };
            document.head.append(s);
          };
        SW.keptFile(FILE).then(bytes => {
          s.textContent = new TextDecoder().decode(bytes);
          document.head.append(s);
          ok();
        }, asTag);
      }));
  function follow() {
    free();
    if (!X.alps.on()) return;
    if (SW.jungfrauHouses) return build();
    const w = E.world;
    X.alps.with(
      load().then(() => {
        if (!X.alps.on() || E.world !== w || town) return;
        build();
        X.country.rebuild(); // (it looks for houses once, when it starts)
      })
    );
  }
  function frame() {
    if (!town) return;
    const e = E.camera.matrixWorld.elements;
    for (const s of town.squares) {
      const far = Math.hypot(s.x - e[12], s.z - e[14]) - s.r;
      s.walls.visible = far < SEEN.walls;
      s.roofs.visible = far < SEEN.roofs;
      s.walls.castShadow = s.roofs.castShadow = far < SEEN.shadow;
    }
  }
  X.parts.push({ set: follow, world: follow, frame });
})();
