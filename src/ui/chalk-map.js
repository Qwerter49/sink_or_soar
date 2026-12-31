/* The ground on a chalk board (ui/chalk-talk.js): a picture of the site from the air, painted from the world the game flies in, in chalk
   colours. Relief lit from the top left of the board, the ground's own colours, woods, water and built-up ground, then what the world put
   on it: roads and creeks (meshes with userData.road or userData.stream), houses (the solid boxes called 'chalet' or 'building') and, close
   up, single trees.
     SW.chalkMap.BLEED                            [across, down]: how far the picture reaches past the board on each side, in board units, so
                                                  that a card of another shape shows more country and no bare slate
     SW.chalkMap.picture(world, F, W, H, close)   -> a data: address of the picture, or '' where there is no canvas to paint on (the tests in Node)
   F: how the world lies on the board (chalk-talk.js frame: at, back, scale). W x H: the board's size in its own units. close: a close-up,
   with the single trees on it. A picture is painted once and kept. To change the look: INK (the colours), LIGHT and the sizes below.
   Uses: world/engine-world.js (E.worldGroup, E.siteParts), THREE. Used by: ui/chalk-talk.js. */
'use strict';
SW.chalkMap = (() => {
  const BLEED = [30, 80],
    CELLS = 240, // the ground is read on a grid this many across the picture, and smoothed between
    PX = 2, // pixels of the picture for one unit of the board
    SLATE = [44, 68, 56], // the board
    DUST = 0.22, // how much of the slate shows through the ground's own colours
    LIGHT = [-0.55, -0.62, 0.56], // toward the sun: left, up the board, out of it
    INK = {
      wood: [38, 76, 48],
      water: [62, 112, 148],
      built: [142, 128, 108],
      rock: [156, 148, 130],
      road: '#efe6c6',
      stream: '#74aacd',
      house: '#f0c690',
      tree: '#1b3a26'
    },
    kept = new Map();

  const smooth = (a, b, v) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const mix = (c, to, k) => c.forEach((v, i) => (c[i] = v + (to[i] - v) * k));
  const speck = (x, y) => {
    const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; // (the grain of the chalk, the same every time)
    return n - Math.floor(n);
  };

  // A place in the world on the picture, in its pixels
  const onPicture = (F, x, z) => {
    const [u, v] = F.at(x, z);
    return [(u + BLEED[0]) * PX, (v + BLEED[1]) * PX];
  };

  // What the ground is at every point of the grid: height, colour (0..255) and how wooded. W x H: the picture's size in board units
  function survey(world, F, W, H) {
    const nx = CELLS,
      ny = Math.round((CELLS * H) / W),
      cell = W / nx,
      step = cell / F.scale, // m
      n = (nx + 1) * (ny + 1),
      h = new Float32Array(n),
      rgb = new Float32Array(n * 3),
      wood = new Float32Array(n),
      at = [],
      c = new THREE.Color(),
      land = [0, 0, 0, 0],
      height = (x, z) => (world.height ? world.height(x, z) : E.groundAt(x, z));
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const k = j * (nx + 1) + i,
          p = F.back(i * cell - BLEED[0], j * cell - BLEED[1]);
        at.push(p);
        h[k] = height(...p);
      }
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const k = j * (nx + 1) + i,
          [x, z] = at[k],
          du = (h[j * (nx + 1) + Math.min(nx, i + 1)] - h[j * (nx + 1) + Math.max(0, i - 1)]) / (2 * step),
          dv = (h[Math.min(ny, j + 1) * (nx + 1) + i] - h[Math.max(0, j - 1) * (nx + 1) + i]) / (2 * step),
          steep = Math.hypot(du, dv);
        world.color(x, h[k], z, 1 / Math.hypot(1, steep), c, step);
        c.convertLinearToSRGB();
        const out = [c.r * 255, c.g * 255, c.b * 255];
        mix(out, SLATE, DUST);
        land[1] = land[2] = 0;
        if (world.land) world.land(x, z, land);
        mix(out, INK.built, 0.55 * smooth(0.15, 0.6, land[1]));
        const w = world.canopy ? smooth(0.2, 0.6, world.canopy(x, z)) : 0;
        mix(out, INK.wood, 0.7 * w);
        mix(out, INK.rock, 0.8 * smooth(0.75, 1.4, steep)); // cliffs
        mix(out, INK.water, smooth(0.35, 0.65, land[2]));
        wood[k] = land[2] > 0.5 ? 0 : w;
        rgb.set(out, k * 3);
      }
    return { nx, ny, step, h, rgb, wood };
  }

  // The ground itself: smoothed between the grid's points, lit from the side, with the grain of chalk and a stipple for the woods
  function ground(g, G) {
    const { width, height } = g.canvas,
      { nx, ny, step, h, rgb, wood } = G,
      img = g.createImageData(width, height),
      row = nx + 1;
    let high = 0;
    for (let k = 0; k + 1 < h.length; k++) high += Math.abs(h[k + 1] - h[k]);
    // (flat country is drawn steeper than it is, so that its rises can be seen)
    const lift = Math.min(6, Math.max(1.3, 0.22 / (high / h.length / step + 1e-6))),
      slopes = new Float32Array(h.length * 2);
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const k = j * row + i;
        slopes[2 * k] = ((h[j * row + Math.min(nx, i + 1)] - h[j * row + Math.max(0, i - 1)]) / (2 * step)) * lift;
        slopes[2 * k + 1] = ((h[Math.min(ny, j + 1) * row + i] - h[Math.max(0, j - 1) * row + i]) / (2 * step)) * lift;
      }
    for (let y = 0; y < height; y++) {
      const gy = Math.min(ny - 1e-4, (y / height) * ny),
        j = gy | 0,
        fy = gy - j;
      for (let x = 0; x < width; x++) {
        const gx = Math.min(nx - 1e-4, (x / width) * nx),
          i = gx | 0,
          fx = gx - i,
          a = j * row + i,
          w = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy],
          ks = [a, a + 1, a + row, a + row + 1];
        let r = 0,
          gr = 0,
          b = 0,
          du = 0,
          dv = 0,
          wd = 0;
        for (let q = 0; q < 4; q++) {
          const k = ks[q];
          r += rgb[3 * k] * w[q];
          gr += rgb[3 * k + 1] * w[q];
          b += rgb[3 * k + 2] * w[q];
          du += slopes[2 * k] * w[q];
          dv += slopes[2 * k + 1] * w[q];
          wd += wood[k] * w[q];
        }
        const lit = (-du * LIGHT[0] - dv * LIGHT[1] + LIGHT[2]) / Math.hypot(du, dv, 1),
          n = speck(x >> 1, y >> 1),
          tree = wd > 0.45 && speck(x >> 1, y >> 1) > 0.66 ? 0.82 : 1,
          m = Math.min(1.45, Math.max(0.45, 1 + 0.85 * (lit - LIGHT[2]))) * tree,
          grain = (n - 0.5) * 16,
          o = 4 * (y * width + x);
        img.data[o] = r * m + grain;
        img.data[o + 1] = gr * m + grain;
        img.data[o + 2] = b * m + grain;
        img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  }

  // A shape given by its corners in the world, filled, and at least `min` pixels wide
  function shape(g, F, corners, colour, min = 0) {
    g.beginPath();
    corners.forEach(([x, z], i) => {
      const [u, v] = onPicture(F, x, z);
      if (i) g.lineTo(u, v);
      else g.moveTo(u, v);
    });
    g.closePath();
    g.fillStyle = colour;
    g.fill();
    if (min) {
      g.strokeStyle = colour;
      g.lineWidth = min;
      g.lineJoin = 'round';
      g.stroke();
    }
  }

  // Roads and creeks, triangle by triangle as the world laid them
  function strips(g, F) {
    const found = [];
    if (E.worldGroup)
      E.worldGroup.traverse(o => {
        if (o.isMesh && (o.userData.road || o.userData.stream)) found.push(o);
      });
    const p = new THREE.Vector3();
    for (const mesh of found.sort((a, b) => !!a.userData.road - !!b.userData.road)) {
      const pos = mesh.geometry.attributes.position,
        idx = mesh.geometry.index,
        count = idx ? idx.count : pos.count,
        width = mesh.userData.road || mesh.userData.stream,
        colour = mesh.userData.road ? INK.road : INK.stream;
      mesh.updateMatrixWorld();
      for (let t = 0; t + 2 < count; t += 3) {
        const corners = [0, 1, 2].map(q => {
          p.fromBufferAttribute(pos, idx ? idx.getX(t + q) : t + q).applyMatrix4(mesh.matrixWorld);
          return [p.x, p.z];
        });
        shape(g, F, corners, colour, width >= 8 ? 2.6 : width >= 5 ? 1.8 : 1);
      }
    }
  }

  function things(g, F, close) {
    const parts = E.siteParts ? E.siteParts() : {};
    if (close)
      for (const t of parts.trees || []) {
        const [u, v] = onPicture(F, t.x, t.z);
        if (u < 0 || v < 0 || u > g.canvas.width || v > g.canvas.height) continue;
        g.beginPath();
        g.arc(u, v, Math.max(1.6, 2.6 * F.scale * PX), 0, 2 * Math.PI);
        g.fillStyle = INK.tree;
        g.fill();
      }
    strips(g, F);
    for (const b of parts.boxes || []) {
      if (b.gate || (b.kind !== 'chalet' && b.kind !== 'building')) continue;
      const corner = (i, j) => [b.x + b.c * b.hw * i + b.s * b.hd * j, b.z - b.s * b.hw * i + b.c * b.hd * j];
      shape(g, F, [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], INK.house, close ? 0.5 : 1.6);
    }
  }

  function picture(world, F, W, H, close) {
    const canvas = document.createElement('canvas'),
      wide = W + 2 * BLEED[0],
      high = H + 2 * BLEED[1];
    canvas.width = wide * PX;
    canvas.height = high * PX;
    const g = canvas.getContext('2d');
    if (!g || typeof g.createImageData(1, 1).width !== 'number' || !world.color) return '';
    const key = [world.key, H, close, F.scale.toFixed(5), F.back(0, 0).map(Math.round)].join();
    if (!kept.has(key)) {
      ground(g, survey(world, F, wide, high));
      things(g, F, close);
      kept.set(key, canvas.toDataURL('image/jpeg', 0.86));
    }
    return kept.get(key);
  }
  return { picture, BLEED };
})();
