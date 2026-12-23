/* Ground Horny: renderer, atmosphere and world building (terrain with baked sun shadows,
   solid trees, buildings, cables, gates). Exposes SW.engine for game.js.
   Uses: util/util.js, sim/wind.js, render/cloud-shade.js, render/gfx.js, world/birds.js, world/terrain-tiles.js, modes/xc.js,
     world/canopy.js, world/worlds/milk-run.js, world/grass.js, THREE (three.js r128, loaded from index.html).
   Used by: 15 other files (most of the game).
*/
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth, vnoise, lin } = U;
  const V3 = THREE.Vector3,
    Q = THREE.Quaternion;
  const E = (SW.engine = {});

  /* ---------- Renderer, camera, lights, sky ---------- */
  const canvas = document.getElementById('c');
  // Phone build (SW.PHONE, 2026-12-14 lag pass): no logarithmic depth. It writes depth per pixel, which turns off the GPU's early depth test, so
  // every hidden pixel (ground under trees and canopy) was fully shaded: ~19% of the frame. Its job (no flicker from 0.3 m to 40 km) is done on
  // the phone by a 1 m near plane in the chase cam (camera.js keeps 0.3 m for the helmet cam).
  const MOBILE = !!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches);
  /* The renderer (the browser's 3D picture, and the graphics memory behind it) is made by startRenderer(): at start-up where the menu has the
     live world behind it, and only when the first world is built where the menu shows a still picture (SW.STILL_MENU, util.js). Until then
     E.renderer is null, so code that can run on the menu must check it. Throws when the browser can't show 3D. */
  let renderer = null;
  function startRenderer() {
    if (renderer) return;
    const r = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      logarithmicDepthBuffer: SW.FEAT.logDepth
    });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, MOBILE ? 1.25 : 1.5));
    r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer = r;
    const most = r.capabilities.getMaxAnisotropy();
    for (const t of waitingTextures.splice(0)) t.anisotropy = most;
    if (SW.gfx) SW.gfx.setQuality(SW.gfx.quality); // the picked quality's resolution, which waited for the renderer
  }
  /* The sharpest filtering this graphics chip has, for textures seen at a slant (ground, signs). The chip's limit is known only once there is
     a renderer, so textures made before that wait in a list. */
  const waitingTextures = [];
  const sharpen = t => {
    if (renderer) t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    else waitingTextures.push(t);
    return t;
  };
  if (!SW.STILL_MENU) startRenderer();
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xffffff, 0.00006);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.3, 40000);
  function resize() {
    if (renderer) renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 10, far: 1600 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  const SUN_DIR = new V3(0, 1, 0);

  let skyObj;
  if (THREE.Sky) {
    skyObj = new THREE.Sky();
    skyObj.scale.setScalar(30000);
  } else {
    const g = new THREE.SphereGeometry(15000, 32, 16),
      p = g.attributes.position,
      col = [];
    const top = lin(0x2f6fbe),
      hor = lin(0xd4e5f2),
      c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      c.copy(hor).lerp(top, Math.pow(clamp(p.getY(i) / 15000, 0, 1), 0.6));
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    skyObj = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  }
  skyObj.renderOrder = -1;
  scene.add(skyObj);
  // A plain painted sky dome for worlds that set skyGrad (Lookout's sky "much more blue"; the physical sky shader washes out
  // to white under a high midday sun). Deep blue overhead fading to a pale haze at the horizon, drawn as is (no tone mapping), with a sun glow.
  const gradSky = (() => {
    const g = new THREE.SphereGeometry(15000, 48, 24);
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
    const m = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })
    );
    m.renderOrder = -1;
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  })();
  function paintSky(sg) {
    const p = gradSky.geometry.attributes.position,
      col = gradSky.geometry.attributes.color,
      top = lin(sg.top),
      mid = lin(sg.mid),
      hor = lin(sg.hor),
      glow = lin(sg.sun || 0xfff6e0),
      c = new THREE.Color(),
      v = new V3();
    for (let i = 0; i < p.count; i++) {
      v.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
      const e = Math.max(0, v.y);
      if (e < 0.18) c.copy(hor).lerp(mid, e / 0.18);
      else c.copy(mid).lerp(top, Math.pow((e - 0.18) / 0.82, 0.7));
      if (v.y < 0) c.copy(hor);
      const s = Math.max(0, v.dot(SUN_DIR));
      c.lerp(glow, 0.55 * Math.pow(s, 24) + 0.25 * Math.pow(s, 4)); // the bright patch around the sun
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }

  /* ---------- Shared textures ---------- */
  function canvasTex(w, h, draw, srgb) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv);
    if (srgb) t.encoding = THREE.sRGBEncoding;
    return sharpen(t);
  }
  const shared = t => {
    t.swShared = true;
    return t;
  };
  const detailTex = shared(
    canvasTex(256, 256, (g, w) => {
      const img = g.createImageData(w, w);
      for (let y = 0; y < w; y++)
        for (let x = 0; x < w; x++) {
          const n = 0.5 * vnoise(x / 8, y / 8) + 0.3 * vnoise(x / 3 + 40, y / 3) + 0.2 * vnoise(x / 1.4, y / 1.4 + 9);
          const v = 0.86 + 0.12 * n;
          const i = (y * w + x) * 4;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = clamp(v * 255, 0, 255);
          img.data[i + 3] = 255;
        }
      g.putImageData(img, 0, 0);
    })
  );
  detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
  const softDot = shared(
    canvasTex(64, 64, (g, w) => {
      const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, w);
    })
  );
  const cloudTex = shared(
    canvasTex(
      256,
      256,
      (g, w) => {
        const r0 = U.makeRand(3);
        for (let i = 0; i < 46; i++) {
          const x = w * (0.2 + r0() * 0.6),
            y = w * (0.3 + r0() * 0.45),
            r = 20 + r0() * 46;
          const gr = g.createRadialGradient(x, y - r * 0.2, 0, x, y, r);
          gr.addColorStop(0, 'rgba(255,255,255,.38)');
          gr.addColorStop(0.7, 'rgba(240,244,250,.18)');
          gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr;
          g.beginPath();
          g.arc(x, y, r, 0, Math.PI * 2);
          g.fill();
        }
      },
      true
    )
  );
  const glassTex = shared(
    canvasTex(
      256,
      64,
      (g, w, h) => {
        g.fillStyle = '#c9c6bf';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#29405a';
        g.fillRect(0, 14, w, 30);
        g.fillStyle = 'rgba(255,255,255,.25)';
        for (let x = 0; x < w; x += 16) g.fillRect(x, 14, 2, 30);
      },
      true
    )
  );
  const poleTex = shared(
    canvasTex(
      16,
      128,
      (g, w, h) => {
        for (let i = 0; i < 8; i++) {
          g.fillStyle = i % 2 ? '#f4f5f7' : '#d8261d';
          g.fillRect(0, (i * h) / 8, w, h / 8);
        }
      },
      true
    )
  );

  /* ---------- World state ---------- */
  let world = null,
    worldGroup = null,
    rand = U.makeRand(1),
    mode = 'race';
  let tiles = null; // streamed terrain tiles, when the world asks for them (world.tiles)
  /* Joined sites ("connect the maps"): a world can mount another site (world.mount = { key, ox, oz, th, weight }): the guest's
     own code (build, lift, clouds, updates) runs unchanged in its own frame, placed at (ox, oz) and turned th radians. While guest code runs
     (withMount) gridH / sampleH / slopeAt take guest coordinates, what it adds goes into a turned group, SW.wind answers in its frame and its
     cloud shadows are collected for the host. weight(x, z) (host frame): 1 where the guest's lift and ground rule, 0 where the host's do. */
  let mount = null,
    mountCur = null;
  const mToHost = (T, x, z, o) => {
    o.x = T.ox + T.c * x - T.s * z;
    o.z = T.oz + T.s * x + T.c * z;
    return o;
  };
  const mToGuest = (T, x, z, o) => {
    const dx = x - T.ox,
      dz = z - T.oz;
    o.x = T.c * dx + T.s * dz;
    o.z = -T.s * dx + T.c * dz;
    return o;
  };
  const _mq = { x: 0, z: 0 };
  function withMount(T, fn) {
    if (mountCur === T) return fn();
    const prev = mountCur,
      pw = SW.wind,
      ps = SW.cloudShade.set;
    mountCur = T;
    SW.wind = T.wind;
    SW.cloudShade.set = T.csSet;
    mToGuest(T, camera.position.x, camera.position.z, _mq);
    T.cam.position.set(_mq.x, camera.position.y, _mq.z);
    try {
      return fn();
    } finally {
      mountCur = prev;
      SW.wind = pw;
      SW.cloudShade.set = ps;
    }
  }
  function makeMount(m) {
    const T = {
      key: m.key,
      ox: m.ox,
      oz: m.oz,
      th: m.th,
      c: Math.cos(m.th),
      s: Math.sin(m.th),
      weight: m.weight,
      boxes: [],
      dyn: [],
      cables: [],
      lifts: [],
      shadows: []
    };
    T.group = new THREE.Group();
    T.group.position.set(m.ox, 0, m.oz);
    T.group.rotation.y = -m.th;
    T.group.updateMatrixWorld(true);
    const cam = { position: new V3() };
    cam.getWorldPosition = v => v.copy(cam.position);
    T.cam = cam;
    const W = SW.wind,
      rot = o => {
        if (o && o.x !== undefined) {
          const x = o.x,
            z = o.z;
          o.x = T.c * x + T.s * z;
          o.z = -T.s * x + T.c * z;
        }
        return o;
      };
    T.wind = {
      get level() {
        return W.level;
      },
      get on() {
        return W.on;
      },
      get t() {
        return W.t;
      },
      get speed() {
        return W.speed;
      },
      get from() {
        return W.from;
      },
      get x() {
        return T.c * W.x + T.s * W.z;
      },
      get z() {
        return -T.s * W.x + T.c * W.z;
      },
      at: (y, out) => rot(W.at(y, out)),
      mean: (y, out) => rot(W.mean(y, out)),
      ground: (x, y, z, out) => {
        mToHost(T, x, z, _mq);
        return rot(W.ground(_mq.x, y, _mq.z, out));
      }
    };
    T.csSet = list => {
      T.shadows.length = 0;
      for (const q of list) {
        if (!(q.op > 0.005)) continue;
        const o = q._h || (q._h = { x: 0, z: 0, r: 0, op: 0 });
        mToHost(T, q.x, q.z, o);
        o.r = q.r;
        o.op = q.op;
        T.shadows.push(o);
      }
    };
    return T;
  }
  const NEAR = {},
    MID = {},
    FAR = {}; // MID: an optional middle-detail strip (world.mid), e.g. along a long ridge
  let boxes = [],
    boxHash = new Map(),
    dynBoxes = [],
    cableSegs = [],
    cables = [],
    updaters = [];
  let trees = [],
    treeHash = new Map(),
    gates = [],
    gateGroup = null,
    corridor = [];
  const TREE_CELL = 16,
    BOX_CELL = 48,
    TREE_H = 17;

  function buildGrid(G, d, fn) {
    Object.assign(G, { x0: d.x0, x1: d.x1, z0: d.z0, z1: d.z1, gx: d.gx, gz: d.gz, sx: (d.x1 - d.x0) / d.gx, sz: (d.z1 - d.z0) / d.gz });
    G.h = new Float32Array((G.gx + 1) * (G.gz + 1));
    for (let iz = 0; iz <= G.gz; iz++)
      for (let ix = 0; ix <= G.gx; ix++) G.h[iz * (G.gx + 1) + ix] = fn(G.x0 + ix * G.sx, G.z0 + iz * G.sz);
  }
  function gridSample(G, x, z) {
    const fx = (x - G.x0) / G.sx,
      fz = (z - G.z0) / G.sz;
    if (!G.h || !(fx >= 0 && fz >= 0 && fx < G.gx && fz < G.gz)) return NaN;
    const ix = fx | 0,
      iz = fz | 0,
      tx = fx - ix,
      tz = fz - iz,
      w = G.gx + 1,
      i = iz * w + ix,
      h = G.h;
    return lerp(lerp(h[i], h[i + 1], tx), lerp(h[i + w], h[i + w + 1], tx), tz);
  }
  function gridH(x, z) {
    if (mountCur) {
      mToHost(mountCur, x, z, _mq);
      x = _mq.x;
      z = _mq.z;
    }
    let v = gridSample(NEAR, x, z);
    if (v !== v) v = world.height(x, z);
    if (world.surface) {
      const q = world.surface(x, z);
      if (q > v) v = q;
    }
    return v;
  } // world.surface: solid ground the grid cannot hold (cliff wall top)
  function sampleH(x, z) {
    if (mountCur) {
      mToHost(mountCur, x, z, _mq);
      x = _mq.x;
      z = _mq.z;
    }
    let v = gridSample(NEAR, x, z);
    if (v === v) return v;
    v = gridSample(MID, x, z);
    if (v === v) return world.fine ? world.fine(x, z, v) : v; // (world.fine: real detail between the 40 m points, e.g. Lookout's Cloudland)
    v = gridSample(FAR, x, z);
    return v === v ? v : world.height(x, z);
  }
  // The finest drawn ground: the near grid, the 40 m mid grid, else the world's own height (what the finest streamed tiles show).
  function drawnH(x, z) {
    if (mountCur) {
      mToHost(mountCur, x, z, _mq);
      x = _mq.x;
      z = _mq.z;
    }
    let v = gridSample(NEAR, x, z);
    if (v === v) return v;
    v = gridSample(MID, x, z);
    return v === v ? (world.fine ? world.fine(x, z, v) : v) : world.height(x, z);
  }
  const slopeAt = (x, z) => (Math.abs(gridH(x + 5, z) - gridH(x - 5, z)) + Math.abs(gridH(x, z + 5) - gridH(x, z - 5))) / 10;
  // Soft terrain self-shadow: march toward the sun over the height field.
  function sunVis(x, y, z) {
    let vis = 1,
      t = 5;
    for (let i = 0; i < 46; i++) {
      const py = y + SUN_DIR.y * t + 2;
      if (py > world.maxH) break;
      const k = (py - sampleH(x + SUN_DIR.x * t, z + SUN_DIR.z * t)) / (t * 0.05 + 1.5);
      if (k < vis) {
        vis = k;
        if (vis <= 0) return 0;
      }
      t = t * 1.13 + 3;
    }
    return vis;
  }

  /* ---------- Terrain meshes ---------- */
  function buildTerrain(G, uvScale, isFar, aoR, inner) {
    // inner: finer grids drawn over this one (their area is sunk out of sight)
    const geo = new THREE.PlaneGeometry(G.x1 - G.x0, G.z1 - G.z0, G.gx, G.gz);
    geo.rotateX(-Math.PI / 2);
    geo.translate((G.x0 + G.x1) / 2, 0, (G.z0 + G.z1) / 2);
    const P = geo.attributes.position,
      UV = geo.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i),
        z = P.getZ(i);
      let y = G.h[i];
      for (const I of inner || [])
        if (I.h && x > I.x0 + 15 && x < I.x1 - 15 && z > I.z0 + 15 && z < I.z1 - 15) {
          const deep = x > I.x0 + 140 && x < I.x1 - 140 && z > I.z0 + 140 && z < I.z1 - 140;
          y -= deep ? 3000 : 12;
          break;
        }
      P.setY(i, y);
      UV.setXY(i, x / uvScale, z / uvScale);
    }
    geo.computeVertexNormals();
    const N = geo.attributes.normal,
      cols = new Float32Array(P.count * 3),
      c = new THREE.Color(),
      tint = world.shadowTint;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i),
        z = P.getZ(i),
        y = G.h[i];
      world.color(x, y, z, N.getY(i), c);
      const vis = sunVis(x, y, z);
      const conc = (sampleH(x + aoR, z) + sampleH(x - aoR, z) + sampleH(x, z + aoR) + sampleH(x, z - aoR)) / 4 - y;
      const ao = 1 - clamp(conc / (aoR * 2.5), 0, 0.3);
      cols[i * 3] = c.r * ao * lerp(tint[0], 1, vis);
      cols[i * 3 + 1] = c.g * ao * lerp(tint[1], 1, vis);
      cols[i * 3 + 2] = c.b * ao * lerp(tint[2], 1, vis);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    if (!isFar) G.cols = cols;
    const mesh = new THREE.Mesh(geo, SW.cloudShade.add(new THREE.MeshLambertMaterial({ vertexColors: true, map: detailTex })));
    if (SW.gfx) SW.gfx.applyTo(mesh, isFar ? 'far' : 'near');
    mesh.receiveShadow = !isFar;
    worldGroup.add(mesh);
  }

  /* ---------- Obstacles ---------- */
  function addBox(x, z, hw, hd, y0, y1, rot, kind, opts) {
    const b = { x, z, hw, hd, y0, y1, c: Math.cos(rot || 0), s: Math.sin(rot || 0), r: Math.hypot(hw, hd), kind: kind || 'building' };
    if (opts && opts.gate) b.gate = true;
    if (mountCur) (opts && opts.dynamic ? mountCur.dyn : mountCur.boxes).push(b);
    else if (opts && opts.dynamic) dynBoxes.push(b);
    else boxes.push(b);
    return b;
  }
  function hashBoxes() {
    boxHash = new Map();
    boxes.forEach((b, i) => {
      const x0 = Math.floor((b.x - b.r) / BOX_CELL),
        x1 = Math.floor((b.x + b.r) / BOX_CELL);
      const z0 = Math.floor((b.z - b.r) / BOX_CELL),
        z1 = Math.floor((b.z + b.r) / BOX_CELL);
      for (let ix = x0; ix <= x1; ix++)
        for (let iz = z0; iz <= z1; iz++) {
          const k = ix * 65536 + iz;
          if (!boxHash.has(k)) boxHash.set(k, []);
          boxHash.get(k).push(i);
        }
    });
  }
  // Custom-shaped obstacle: o.fn(p) returns clearance in metres (negative = inside).
  function addObstacle(o) {
    const b = { x: o.x, z: o.z, r: o.r, y0: o.y0, y1: o.y1, kind: o.kind || 'rock', fn: o.fn };
    if (mountCur) (o.dynamic ? mountCur.dyn : mountCur.boxes).push(b);
    else if (o.dynamic) dynBoxes.push(b);
    else boxes.push(b);
    return b;
  }
  function boxDist(b, p) {
    const dx = p.x - b.x,
      dz = p.z - b.z;
    if (Math.abs(dx) > b.r + 35 || Math.abs(dz) > b.r + 35 || p.y > b.y1 + 35 || p.y < b.y0 - 5) return 1e9;
    if (b.fn) return b.fn(p);
    const lx = dx * b.c - dz * b.s,
      lz = dx * b.s + dz * b.c;
    return Math.hypot(Math.max(0, Math.abs(lx) - b.hw), Math.max(0, p.y - b.y1, b.y0 - p.y), Math.max(0, Math.abs(lz) - b.hd));
  }
  function boxClear(p) {
    let best = 1e9,
      kind = '';
    const ix = Math.floor(p.x / BOX_CELL),
      iz = Math.floor(p.z / BOX_CELL);
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        const a = boxHash.get((ix + dx) * 65536 + iz + dz);
        if (!a) continue;
        for (const i of a) {
          const b = boxes[i];
          if (b.gate && mode !== 'race') continue;
          const d = boxDist(b, p);
          if (d < best) {
            best = d;
            kind = b.kind;
          }
        }
      }
    for (const b of dynBoxes) {
      const d = boxDist(b, p);
      if (d < best) {
        best = d;
        kind = b.kind;
      }
    }
    if (mount && mount.dyn.length) {
      mToGuest(mount, p.x, p.z, _mq);
      _mp.set(_mq.x, p.y, _mq.z);
      for (const b of mount.dyn) {
        const d = boxDist(b, _mp);
        if (d < best) {
          best = d;
          kind = b.kind;
        }
      }
    }
    E.lastKind = kind;
    return best;
  }
  const _ab = new V3(),
    _ap = new V3(),
    _mp = new V3(),
    _ml = new V3();
  function cableClear(p) {
    let best = 1e9;
    for (const s of cableSegs) {
      if (Math.abs(p.x - s.a.x) > s.l + 40 || Math.abs(p.z - s.a.z) > s.l + 40 || Math.abs(p.y - s.a.y) > s.l + 40) continue;
      _ab.subVectors(s.b, s.a);
      _ap.subVectors(p, s.a);
      const t = clamp(_ap.dot(_ab) / _ab.lengthSq(), 0, 1);
      best = Math.min(best, _ap.addScaledVector(_ab, -t).length() - 0.4);
    }
    return best;
  }
  let treeRound = false,
    treeH = TREE_H;
  function treeRadius(hy, s) {
    if (hy < 0 || hy > treeH * s) return -1;
    if (treeRound) {
      if (hy < 3 * s) return 0.45 * s;
      const dy = hy - 6.5 * s,
        r = 3.4 * s;
      return Math.abs(dy) > r ? 0.45 * s : Math.sqrt(r * r - dy * dy) + 0.2;
    }
    if (hy < 2 * s) return 0.5 * s;
    return 3.1 * s * (1 - (hy - 2 * s) / (15 * s)) + 0.2;
  }
  let canopyTop = null; // a world's continuous forest canopy (see canopy.js): (x, z) -> height of the treetops, or -1e9 where there is none
  function treeClear(p) {
    let best = 1e9;
    if (canopyTop) {
      const t = canopyTop(p.x, p.z);
      if (t > -1e8) best = p.y - t;
    } // vertical clearance over the canopy
    const ix = Math.floor(p.x / TREE_CELL),
      iz = Math.floor(p.z / TREE_CELL);
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        const a = treeHash.get((ix + dx) * 65536 + iz + dz);
        if (!a) continue;
        for (const i of a) {
          const t = trees[i],
            hy = p.y - t.y,
            top = treeH * t.s2;
          if (hy > top + 30 || hy < -2) continue;
          const hd = Math.hypot(p.x - t.x, p.z - t.z);
          const d = hy > top ? Math.hypot(Math.max(0, hd - 0.3), hy - top) : hd - treeRadius((hy * t.s) / t.s2, t.s);
          if (d < best) best = d;
        }
      }
    return best;
  }
  function nearCourse(x, z, margin) {
    for (const c of corridor) {
      const abx = c.bx - c.ax,
        abz = c.bz - c.az,
        l2 = abx * abx + abz * abz || 1;
      const t = clamp(((x - c.ax) * abx + (z - c.az) * abz) / l2, 0, 1);
      if (Math.hypot(x - c.ax - abx * t, z - c.az - abz * t) < c.r * (world.corridorScale == null ? 1 : world.corridorScale) + margin)
        return true;
    }
    return false;
  }

  /* ---------- Builders exposed to worlds ---------- */
  const add = (o, cast, receive) => {
    o.castShadow = !!cast;
    o.receiveShadow = !!receive;
    (mountCur ? mountCur.group : worldGroup).add(o);
    return o;
  };
  const steelMat = () => new THREE.MeshLambertMaterial({ color: lin(0x6f757d) });
  function tower(x, z, h) {
    const g = gridH(x, z),
      top = g + h,
      steel = steelMat();
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 4, h, 4), steel);
    tw.position.set(x, g + h / 2, z);
    tw.rotation.y = Math.PI / 4;
    add(tw, true);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(14, 1.4, 2), steel);
    arm.position.set(x, top, z);
    add(arm, true);
    addBox(x, z, 3.2, 3.2, g - 2, top, 0, 'cable car pylon');
    addBox(x, z, 7, 1, top - 1, top + 1, 0, 'cable car pylon');
    return top;
  }
  function addCable(o) {
    const ropeMat = new THREE.MeshLambertMaterial({ color: lin(0x2b2e33) });
    const ropes = o.offsets.map(off => {
      const pts = [];
      for (let s = 0; s < o.anchors.length - 1; s++) {
        const a = o.anchors[s],
          b = o.anchors[s + 1],
          L = Math.hypot(b.x - a.x, b.z - a.z),
          sag = L * o.sags[s],
          N = Math.max(8, Math.ceil(L / 14));
        const nx = -(b.z - a.z) / (L || 1),
          nz = (b.x - a.x) / (L || 1);
        for (let i = s ? 1 : 0; i <= N; i++) {
          const t = i / N,
            p = new V3(lerp(a.x, b.x, t) + nx * off, lerp(a.y, b.y, t) - sag * 4 * t * (1 - t), lerp(a.z, b.z, t) + nz * off);
          p.y = Math.max(p.y, gridH(p.x, p.z) + o.minClear);
          pts.push(p);
        }
      }
      add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.22, 4, false), ropeMat));
      const cum = [0];
      for (let i = 1; i < pts.length; i++) {
        const l = pts[i].distanceTo(pts[i - 1]);
        cableSegs.push(
          mountCur
            ? {
                a: pts[i - 1].clone().applyMatrix4(mountCur.group.matrixWorld),
                b: pts[i].clone().applyMatrix4(mountCur.group.matrixWorld),
                l
              }
            : { a: pts[i - 1], b: pts[i], l }
        );
        cum.push(cum[i - 1] + l);
      }
      return { pts, cum, total: cum[cum.length - 1] };
    });
    const cabMat = new THREE.MeshLambertMaterial({ color: lin(o.cabin.color) }),
      winMat = new THREE.MeshLambertMaterial({ color: lin(0x1d2b3c) });
    const cabGeo = new THREE.BoxGeometry(o.cabin.w, o.cabin.h, o.cabin.d),
      steel = steelMat();
    const cab = o.cabins.map(c => {
      const grp = new THREE.Group();
      const m = new THREE.Mesh(cabGeo, [cabMat, cabMat, cabMat, winMat, winMat, winMat]);
      m.position.y = -o.cabin.hang;
      m.castShadow = true;
      grp.add(m);
      const hg = new THREE.Mesh(new THREE.BoxGeometry(0.3, o.cabin.hang - o.cabin.h / 2, 0.3), steel);
      hg.position.y = -(o.cabin.hang - o.cabin.h / 2) / 2;
      grp.add(hg);
      add(grp);
      return { ...c, mesh: grp, box: addBox(0, 0, o.cabin.w / 2 + 0.2, o.cabin.d / 2 + 0.2, 0, 0, 0, 'gondola', { dynamic: true }) };
    });
    cables.push({ ropes, cabins: cab, mode: o.mode, speed: o.speed, hang: o.cabin.hang, ch: o.cabin.h });
  }
  function ropePoint(rope, t, out) {
    const target = clamp(t, 0, 1) * rope.total,
      cum = rope.cum;
    let lo = 0,
      hi = cum.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (cum[m] > target) hi = m;
      else lo = m;
    }
    const a = rope.pts[lo],
      b = rope.pts[hi],
      f = (target - cum[lo]) / (cum[hi] - cum[lo] || 1);
    out.lerpVectors(a, b, f);
    return Math.atan2(b.x - a.x, b.z - a.z);
  }
  function updateCables(dt) {
    for (const c of cables)
      for (const k of c.cabins) {
        const rope = c.ropes[k.rope];
        if (c.mode === 'shuttle') {
          k.t += (k.dir * dt * c.speed) / rope.total;
          if (k.t > 1 || k.t < 0) {
            k.dir = -k.dir;
            k.t = clamp(k.t, 0, 1);
          }
        } else {
          k.t += (dt * c.speed) / rope.total;
          if (k.t > 1) {
            k.t -= 1;
            k.rope = 1 - k.rope;
          }
        }
        const rot = ropePoint(c.ropes[k.rope], c.mode === 'loop' && k.rope === 1 ? 1 - k.t : k.t, k.mesh.position);
        k.mesh.rotation.y = rot;
        const y = k.mesh.position.y - c.hang;
        Object.assign(k.box, {
          x: k.mesh.position.x,
          z: k.mesh.position.z,
          y0: y - c.ch / 2 - 0.3,
          y1: y + c.ch / 2 + 0.3,
          c: Math.cos(rot),
          s: Math.sin(rot)
        });
      }
  }
  const bodyGeo = (() => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    g.translate(0, 0.5, 0);
    return g;
  })();
  const roofGeo = (() => {
    const s = new THREE.Shape();
    s.moveTo(-0.62, 0);
    s.lineTo(0, 0.42);
    s.lineTo(0.62, 0);
    s.lineTo(-0.62, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.15, bevelEnabled: false });
    g.translate(0, 0, -0.575);
    return g;
  })();
  function chalets(list, roofHex) {
    if (!list.length) return;
    const bodies = new THREE.InstancedMesh(bodyGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), list.length);
    const roofs = new THREE.InstancedMesh(roofGeo, new THREE.MeshLambertMaterial({ color: lin(roofHex) }), list.length);
    const m = new THREE.Matrix4(),
      q = new Q(),
      s = new V3(),
      p = new V3(),
      up = new V3(0, 1, 0);
    list.forEach((c, i) => {
      q.setFromAxisAngle(up, c.rot);
      m.compose(p.set(c.x, c.y - 1, c.z), q, s.set(c.w, c.h + 1, c.d));
      bodies.setMatrixAt(i, m);
      bodies.setColorAt(i, lin(c.wood ? 0x8a5a36 : 0xe6dccb));
      m.compose(p.set(c.x, c.y + c.h, c.z), q, s.set(c.w, c.w, c.d));
      roofs.setMatrixAt(i, m);
      addBox(c.x, c.z, c.w * 0.62, c.d * 0.575, c.y - 2, c.y + c.h + c.w * 0.34, c.rot, 'chalet');
    });
    bodies.frustumCulled = roofs.frustumCulled = false;
    add(bodies, true, true);
    add(roofs, true);
  }
  function church(cx, cz, wallHex) {
    const cy = gridH(cx, cz),
      wall = new THREE.MeshLambertMaterial({ color: lin(wallHex) });
    const nave = new THREE.Mesh(bodyGeo, wall);
    nave.scale.set(10, 9, 20);
    nave.position.set(cx, cy - 1, cz);
    add(nave, true, true);
    const tw = new THREE.Mesh(bodyGeo, wall);
    tw.scale.set(5, 11, 5);
    tw.position.set(cx, cy + 6, cz - 8);
    add(tw, true);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.2, 14, 4), new THREE.MeshLambertMaterial({ color: lin(0x3c3f44) }));
    spire.position.set(cx, cy + 24, cz - 8);
    spire.rotation.y = Math.PI / 4;
    add(spire, true);
    addBox(cx, cz, 5, 10, cy - 2, cy + 9, 0, 'church');
    addBox(cx, cz - 8, 3, 3, cy - 2, cy + 31, 0, 'church spire');
  }
  /* Cloud puffs in one draw (lag pass). The worlds build each cumulus as a group of sprites sharing one material; every
     sprite was its own draw call (Henson's: ~2,300 puffs, ~370 draws a frame). mergePuffs swaps each such set for ONE mesh of camera-facing
     quads that look the same (same texture, colour, opacity and fog; the group's position, scale, turn and visibility still drive it, and the
     sprite material's opacity and colour are copied every frame, so the worlds' code is unchanged). Run on load and twice a second (worlds
     rebuild some clouds every flight). */
  const puffMats = new Map();
  function puffMaterial(sm) {
    let pm = puffMats.get(sm);
    if (pm) return pm;
    pm = new THREE.MeshBasicMaterial({
      map: sm.map,
      color: sm.color.clone(),
      opacity: sm.opacity,
      transparent: true,
      depthWrite: sm.depthWrite,
      depthTest: sm.depthTest,
      fog: sm.fog
    });
    pm.onBeforeCompile = sh => {
      sh.vertexShader =
        'attribute vec2 corner;\n' +
        sh.vertexShader.replace(
          '#include <project_vertex>',
          'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);\n  mvPosition.xy += corner * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));\n  gl_Position = projectionMatrix * mvPosition;'
        );
    };
    pm.customProgramCacheKey = () => 'gh-puff1';
    sm.addEventListener('dispose', () => {
      pm.dispose();
      puffMats.delete(sm);
    });
    puffMats.set(sm, pm);
    return pm;
  }
  function mergePuffs(root) {
    const sets = [];
    root.traverse(o => {
      if (!o.children.length || o.isScene) return;
      const by = new Map();
      for (const c of o.children)
        if (c.isSprite && c.visible && c.material.rotation === 0 && c.center.x === 0.5 && c.center.y === 0.5) {
          if (!by.has(c.material)) by.set(c.material, []);
          by.get(c.material).push(c);
        }
      for (const [m, list] of by) if (list.length > 1) sets.push([o, m, list]);
    });
    for (const [grp, sm, list] of sets) {
      const n = list.length,
        P = new Float32Array(n * 12),
        C = new Float32Array(n * 8),
        UV = new Float32Array(n * 8),
        I = new Uint16Array(n * 6);
      let r = 0;
      const ctr = new V3();
      list.forEach((s, k) => {
        const hx = s.scale.x / 2,
          hy = s.scale.y / 2,
          p = s.position;
        ctr.add(p);
        [
          [-1, -1, 0, 0],
          [1, -1, 1, 0],
          [1, 1, 1, 1],
          [-1, 1, 0, 1]
        ].forEach(([a, b, u, v], j) => {
          const q = k * 4 + j;
          P[q * 3] = p.x;
          P[q * 3 + 1] = p.y;
          P[q * 3 + 2] = p.z;
          C[q * 2] = a * hx;
          C[q * 2 + 1] = b * hy;
          UV[q * 2] = u;
          UV[q * 2 + 1] = v;
        });
        I.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6);
      });
      ctr.divideScalar(n);
      for (const s of list) r = Math.max(r, s.position.distanceTo(ctr) + Math.hypot(s.scale.x, s.scale.y) / 2);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.setAttribute('corner', new THREE.BufferAttribute(C, 2));
      g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
      g.setIndex(new THREE.BufferAttribute(I, 1));
      g.boundingSphere = new THREE.Sphere(ctr, r);
      g.boundingBox = null;
      const pm = puffMaterial(sm),
        mesh = new THREE.Mesh(g, pm);
      mesh.renderOrder = list[0].renderOrder;
      mesh.onBeforeRender = () => {
        pm.opacity = sm.opacity;
        pm.color.copy(sm.color);
      };
      for (const s of list) grp.remove(s);
      grp.add(mesh);
    }
  }
  let puffT = 0;
  function cloud(x, y, z, size, n, op) {
    const mat = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: op, depthWrite: false }),
      grp = new THREE.Group(); // one material: mergePuffs draws the cloud at once
    worldGroup.add(grp);
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(mat);
      const s = size * (0.6 + rand() * 0.6);
      sp.scale.set(s, s * 0.55, 1);
      sp.position.set(x + (rand() - 0.5) * size * 1.4, y + (rand() - 0.5) * size * 0.25, z + (rand() - 0.5) * size);
      grp.add(sp);
    }
  }

  /* ---------- Gates ---------- */
  const poleGeo = (() => {
    const g = new THREE.CylinderGeometry(0.22, 0.22, 1, 8);
    g.translate(0, 0.5, 0);
    return g;
  })();
  const panelGeo = new THREE.PlaneGeometry(1, 1);
  function buildGates(defs) {
    gateGroup = new THREE.Group();
    worldGroup.add(gateGroup);
    gates = [];
    corridor = [];
    const centers = defs.map(d => new V3(d.x, d.type === 'ring' ? d.y : gridH(d.x, d.z) + d.h * 0.5, d.z));
    const start = new V3(world.start.x, 0, world.start.z);
    const poleMat = new THREE.MeshLambertMaterial({ map: poleTex });
    defs.forEach((d, i) => {
      const c = centers[i],
        prev = i ? centers[i - 1] : start,
        next = centers[i + 1] || c.clone().add(new V3(c.x - prev.x, 0, c.z - prev.z));
      const dir = new V3(next.x - prev.x, 0, next.z - prev.z).normalize();
      const right = new V3(-dir.z, 0, dir.x);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
      const g = { type: d.type, pos: c, dir, right, mat, prevS: -1, state: 'todo', last: i === defs.length - 1, meshes: [] };
      if (d.type === 'ring') {
        g.r = d.r;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(d.r, 1.2, 10, 48), mat);
        ring.position.copy(c);
        ring.lookAt(c.clone().add(dir));
        gateGroup.add(ring);
        g.meshes.push(ring);
        corridor.push({ ax: prev.x, az: prev.z, bx: c.x, bz: c.z, r: d.r + 6 });
      } else {
        g.halfW = d.width / 2;
        g.h = d.h;
        if (!d.hidden) {
          for (const sd of [-1, 1]) {
            const px = c.x + right.x * g.halfW * sd,
              pz = c.z + right.z * g.halfW * sd,
              py = gridH(px, pz);
            const pole = new THREE.Mesh(poleGeo, poleMat);
            pole.scale.set(1, d.h, 1);
            pole.position.set(px, py - 0.5, pz);
            pole.castShadow = true;
            gateGroup.add(pole);
            const panel = new THREE.Mesh(panelGeo, mat);
            panel.scale.set(3, 3.4, 1);
            panel.position.set(px - right.x * 1.7 * sd, py + d.h - 2.2, pz - right.z * 1.7 * sd);
            panel.rotation.y = Math.atan2(dir.x, dir.z);
            gateGroup.add(panel);
            g.meshes.push(panel);
            addBox(px, pz, 0.45, 0.45, py - 1, py + d.h, 0, 'gate pole', { gate: true });
            addBox(
              px - right.x * 1.7 * sd,
              pz - right.z * 1.7 * sd,
              1.6,
              0.15,
              py + d.h - 4,
              py + d.h - 0.5,
              Math.atan2(-right.z, right.x),
              'gate flag',
              { gate: true }
            );
          }
        }
        corridor.push({ ax: prev.x, az: prev.z, bx: c.x, bz: c.z, r: g.halfW + 6 });
      }
      gates.push(g);
    });
    gateGroup.visible = mode === 'race';
  }

  /* ---------- Trees ---------- */
  function mergeGeos(list) {
    const pos = [],
      nor = [],
      col = [];
    for (const [g, hex] of list) {
      const ng = g.index ? g.toNonIndexed() : g,
        p = ng.attributes.position,
        n = ng.attributes.normal,
        c = lin(hex);
      for (let i = 0; i < p.count; i++) {
        pos.push(p.getX(i), p.getY(i), p.getZ(i));
        nor.push(n.getX(i), n.getY(i), n.getZ(i));
        col.push(c.r, c.g, c.b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }
  const coneAt = (r, h, y, seg) => {
    const g = new THREE.ConeGeometry(r, h, seg);
    g.translate(0, y + h / 2, 0);
    return g;
  };
  function roundTree() {
    const trunk = new THREE.CylinderGeometry(0.3, 0.5, 4, 5);
    trunk.translate(0, 2, 0);
    const a = new THREE.IcosahedronGeometry(3.4, 0);
    a.translate(0, 6.5, 0);
    const b = new THREE.IcosahedronGeometry(2.2, 0);
    b.translate(1.2, 8.4, 0.6);
    return mergeGeos([
      [trunk, 0x6b4a2f],
      [a, 0x55702e],
      [b, 0x63803a]
    ]);
  }
  function tier(r, h, y0, seg) {
    const g = new THREE.ConeGeometry(r, h, seg, 1, true),
      P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i),
        z = P.getZ(i),
        rad = Math.hypot(x, z);
      if (P.getY(i) > -h / 2 + 1e-3 || rad < r * 0.5) continue;
      const k = Math.round(Math.atan2(z, x) / ((Math.PI * 2) / seg));
      const f = k % 2 === 0 ? 1 : 0.68;
      P.setXYZ(i, x * f, P.getY(i) - 0.38 * f, z * f);
    }
    g.computeVertexNormals();
    g.translate(0, y0 + h / 2, 0);
    return g;
  }
  const TIERS = [
    [3.1, 5.2, 2.4],
    [2.45, 4.6, 5.6],
    [1.8, 4.2, 8.8],
    [1.2, 3.8, 11.6],
    [0.6, 2.6, 14.4]
  ];
  function spruce(snowy) {
    const parts = [
      [
        (() => {
          const g = new THREE.CylinderGeometry(0.28, 0.45, 3, 5, 1, true);
          g.translate(0, 1.5, 0);
          return g;
        })(),
        0x5a4030
      ]
    ];
    TIERS.forEach(([r, h, y0], i) => parts.push([tier(r, h, y0, i < 3 ? 10 : 8), i % 2 ? 0x2f4f28 : 0x2b4a25]));
    if (snowy) TIERS.slice(0, 4).forEach(([r, h, y0]) => parts.push([tier(r * 0.72, h * 0.42, y0 + h * 0.5, 10), 0xf3f6fa]));
    const g = mergeGeos(parts),
      P = g.attributes.position,
      C = g.attributes.color;
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i),
        rad = Math.hypot(P.getX(i), P.getZ(i));
      if (y < 2 && rad < 0.6) continue;
      const env = 3.1 * (1 - (y - 2) / 15) + 0.2,
        f = 0.62 + 0.55 * Math.min(1, rad / Math.max(0.3, env));
      C.setXYZ(i, C.getX(i) * f, C.getY(i) * f, C.getZ(i) * f);
    }
    return g;
  }
  // Tiles near the camera use the detailed tree and cast shadows; distant tiles use a simple cone.
  let treeTiles = [],
    lodX = 1e9,
    lodZ = 1e9;
  const LOD_NEAR = 420,
    SHADOW_NEAR = 300;
  function updateTreeLod() {
    const cx = camera.position.x,
      cz = camera.position.z;
    if (Math.hypot(cx - lodX, cz - lodZ) < 25) return;
    lodX = cx;
    lodZ = cz;
    for (const t of treeTiles) {
      const d = Math.hypot(t.cx - cx, t.cz - cz) - t.rad;
      t.im.geometry = t.lo && d > LOD_NEAR ? t.lo : t.hi;
      t.im.castShadow = t.cast && d < SHADOW_NEAR;
      t.im.visible = !(E.treeFar && d > E.treeFar); // the milk run draws trees only near you (the far forest is the terrain's canopy colour)
    }
  }
  function tileGeo(geo, rad) {
    const g = new THREE.BufferGeometry();
    for (const name in geo.attributes) g.setAttribute(name, geo.attributes[name]);
    g.boundingSphere = new THREE.Sphere(new V3(), rad + 25);
    return g;
  }
  function instancedTiles(list, geo, mat, tileSize, cast, loGeo) {
    const tiles = new Map();
    for (const t of list) {
      const k = Math.floor(t.x / tileSize) + ',' + Math.floor(t.z / tileSize);
      if (!tiles.has(k)) tiles.set(k, []);
      tiles.get(k).push(t);
    }
    const m = new THREE.Matrix4(),
      q = new Q(),
      s = new V3(),
      p = new V3(),
      up = new V3(0, 1, 0);
    for (const arr of tiles.values()) {
      let cx = 0,
        cy = 0,
        cz = 0;
      for (const t of arr) {
        cx += t.x;
        cy += t.y;
        cz += t.z;
      }
      cx /= arr.length;
      cy /= arr.length;
      cz /= arr.length;
      let rad = 0;
      for (const t of arr) rad = Math.max(rad, Math.hypot(t.x - cx, t.y - cy, t.z - cz));
      const g = tileGeo(geo, rad),
        lo = loGeo ? tileGeo(loGeo, rad) : null;
      const im = new THREE.InstancedMesh(g, SW.cloudShade.add(mat), arr.length);
      im.position.set(cx, cy, cz);
      im.castShadow = cast;
      im.frustumCulled = true; // (r128's InstancedMesh turns culling off; the tile's sphere is set, so off-screen tiles cost nothing)
      treeTiles.push({ im, hi: g, lo, cx, cz, rad, cast });
      arr.forEach((t, i) => {
        q.setFromAxisAngle(up, t.rot);
        m.compose(p.set(t.x - cx, t.y - cy, t.z - cz), q, s.set(t.s, t.s2, t.s));
        im.setMatrixAt(i, m);
        im.setColorAt(i, t.col);
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      worldGroup.add(im);
    }
  }
  function plantTrees() {
    trees = [];
    treeHash = new Map();
    treeTiles = [];
    lodX = lodZ = 1e9;
    const tint = world.shadowTint,
      probe = new V3();
    const treeCol = (x, y, z) => {
      const v = 0.8 + rand() * 0.4,
        vis = clamp(sunVis(x, y + 8, z), 0, 1);
      return new THREE.Color(v * lerp(tint[0], 1, vis), v * lerp(tint[1], 1, vis) * (0.95 + rand() * 0.1), v * lerp(tint[2], 1, vis));
    };
    if (world.rowTrees)
      for (const q of world.rowTrees(rand)) {
        // hand-placed rows (e.g. a creek line of tall trees)
        const y = gridH(q.x, q.z),
          t = { x: q.x, y: y - 0.5, z: q.z, s: q.s, s2: q.s2, rot: rand() * 6.28, col: treeCol(q.x, y, q.z) };
        const key = Math.floor(q.x / TREE_CELL) * 65536 + Math.floor(q.z / TREE_CELL);
        if (!treeHash.has(key)) treeHash.set(key, []);
        treeHash.get(key).push(trees.length);
        trees.push(t);
      }
    for (let k = 0; k < world.treeCount * 14 && trees.length < world.treeCount; k++) {
      const x = lerp(NEAR.x0 + 20, NEAR.x1 - 20, rand()),
        z = lerp(NEAR.z0 + 20, NEAR.z1 - 20, rand()),
        y = gridH(x, z);
      if (rand() > world.treeDensity(x, y, z, slopeAt(x, z))) continue;
      if (nearCourse(x, z, 0)) continue;
      probe.set(x, y + 5, z);
      if (boxClear(probe) < 8) continue;
      probe.y = y + 12;
      if (cableClear(probe) < 12) continue;
      const ts = (world.treeScale || 1) * (world.treeScaleAt ? world.treeScaleAt(x, y, z) : 1),
        s = lerp(0.65 + rand() * 0.7, 1, 0.6 * (world.treeNarrow ? world.treeNarrow(x, y, z) : 0)) * ts,
        s2 = s * (0.9 + rand() * 0.3);
      const t = { x, y: y - 0.5, z, s, s2, rot: rand() * 6.28, col: treeCol(x, y, z) };
      const key = Math.floor(x / TREE_CELL) * 65536 + Math.floor(z / TREE_CELL);
      if (!treeHash.has(key)) treeHash.set(key, []);
      treeHash.get(key).push(trees.length);
      trees.push(t);
    }
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const far = [],
      farGeo = treeRound
        ? mergeGeos([
            [
              (() => {
                const g = new THREE.IcosahedronGeometry(3.2, 0);
                g.translate(0, 5, 0);
                return g;
              })(),
              0x55702e
            ]
          ])
        : mergeGeos(
            world.snowyTrees
              ? [
                  [coneAt(2.8, 15, 1, 5), 0x2c4b26],
                  [coneAt(1.7, 7, 8, 5), 0xeef2f7]
                ]
              : [[coneAt(2.8, 15, 1, 5), 0x2c4b26]]
          );
    instancedTiles(trees, treeRound ? roundTree() : spruce(world.snowyTrees), mat, 220, true, farGeo);
    for (let k = 0; k < world.farTrees * 10 && far.length < world.farTrees; k++) {
      const FB = world.treeFar || FAR,
        x = (rand() * 2 - 1) * 9000,
        z = lerp(FB.z0 * 0.6, FB.z1 * 0.6, rand());
      if (x > NEAR.x0 && x < NEAR.x1 && z > NEAR.z0 && z < NEAR.z1) continue;
      const y = sampleH(x, z);
      if (rand() > world.treeDensity(x, y, z, 0)) continue;
      const s = (0.8 + rand() * 0.8) * (world.treeScale || 1);
      far.push({ x, y: y - 1, z, s, s2: s, rot: 0, col: treeCol(x, y, z) });
    }
    if (SW.FEAT.farTrees) instancedTiles(far, farGeo, mat, 1500, false); // the phone build draws no far trees (the terrain's forest colour shows from afar)
  }

  /* ---------- World lifecycle ---------- */
  function disposeGroup(g) {
    g.traverse(o => {
      if (o.geometry && o.geometry !== bodyGeo && o.geometry !== roofGeo && o.geometry !== poleGeo && o.geometry !== panelGeo)
        o.geometry.dispose();
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) {
        if (m.map && !m.map.swShared) m.map.dispose();
        m.dispose();
      }
    });
    scene.remove(g);
  }
  function setAtmosphere(w) {
    const haze = lin(w.haze);
    scene.fog.color.copy(haze);
    scene.fog.density = w.fog;
    scene.background = haze;
    renderer.toneMappingExposure = w.exposure;
    hemi.color.copy(lin(w.hemi[0]));
    hemi.groundColor.copy(lin(w.hemi[1]));
    hemi.intensity = w.hemi[2];
    sun.color.copy(lin(w.sunColor));
    sun.intensity = w.sunInt;
    SUN_DIR.set(w.sun[0], w.sun[1], w.sun[2]).normalize();
    gradSky.visible = !!w.skyGrad;
    skyObj.visible = !w.skyGrad;
    if (w.skyGrad) paintSky(w.skyGrad);
    if (skyObj.material.uniforms) {
      const u = skyObj.material.uniforms;
      u.turbidity.value = w.sky.turbidity;
      u.rayleigh.value = w.sky.rayleigh;
      u.mieCoefficient.value = w.sky.mie;
      u.mieDirectionalG.value = w.sky.g;
      u.sunPosition.value.copy(SUN_DIR);
    }
  }
  /* ---------- Rock meshes, pickups, updrafts ---------- */
  // Position-based 3D jitter (same offset for shared positions, so faces never crack), strata colours from the world palette.
  function rockMesh(geo, amp, place, keep) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const mesh = new THREE.Mesh(g, null);
    place(mesh);
    mesh.updateMatrixWorld(true);
    const P = g.attributes.position,
      wp = new V3(),
      inv = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
    for (let i = 0; i < P.count; i++) {
      wp.set(P.getX(i), P.getY(i), P.getZ(i));
      if (!keep || !keep(wp)) {
        wp.applyMatrix4(mesh.matrixWorld);
        const k = 0.045;
        wp.x += vnoise(wp.y * k, wp.z * k) * amp;
        wp.y += vnoise(wp.z * k + 7, wp.x * k) * amp * 0.6;
        wp.z += vnoise(wp.x * k + 3, wp.y * k) * amp;
        wp.applyMatrix4(inv);
      }
      P.setXYZ(i, wp.x, wp.y, wp.z);
    }
    g.computeVertexNormals();
    const N = g.attributes.normal,
      cols = new Float32Array(P.count * 3),
      c = new THREE.Color(),
      n = new V3(),
      nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    for (let i = 0; i < P.count; i++) {
      wp.set(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(mesh.matrixWorld);
      n.set(N.getX(i), N.getY(i), N.getZ(i)).applyMatrix3(nm).normalize();
      world.color(wp.x, wp.y, wp.z, n.y, c);
      const lit = 0.75 + 0.25 * clamp(n.dot(SUN_DIR), 0, 1);
      cols[i * 3] = c.r * lit;
      cols[i * 3 + 1] = c.g * lit;
      cols[i * 3 + 2] = c.b * lit;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    mesh.material = SW.cloudShade.add(new THREE.MeshLambertMaterial({ vertexColors: true }));
    if (SW.gfx) SW.gfx.applyTo(mesh, 'rock');
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    worldGroup.add(mesh);
    return mesh;
  }
  let pickups = [],
    lifts = [];
  const modeHooks = [];
  const orbGeo = new THREE.IcosahedronGeometry(1.6, 1),
    boostGeo = new THREE.TorusGeometry(7, 0.9, 8, 32);
  function addPickup(o) {
    const isOrb = o.type === 'orb';
    const mat = new THREE.MeshBasicMaterial({ color: lin(isOrb ? 0x8ff7ff : 0xffc53a), transparent: true, opacity: 0.95 });
    const mesh = new THREE.Mesh(isOrb ? orbGeo : boostGeo, mat);
    mesh.position.copy(o.pos);
    if (!isOrb && o.dir) mesh.lookAt(o.pos.clone().add(o.dir));
    worldGroup.add(mesh);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softDot,
        color: lin(isOrb ? 0x7fe8ff : 0xffd36a),
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    glow.scale.setScalar(isOrb ? 9 : 22);
    mesh.add(glow);
    pickups.push({
      pos: o.pos.clone(),
      r: o.r || (isOrb ? 4 : 8),
      type: o.type,
      value: o.value || 150,
      mesh,
      active: true,
      t: 0,
      spin: rand() * 6
    });
  }
  function updatePickups(dt) {
    for (const p of pickups) {
      p.spin += dt;
      if (p.type === 'orb') {
        p.mesh.rotation.y = p.spin * 1.5;
        p.mesh.position.y = p.pos.y + Math.sin(p.spin * 2) * 0.6;
      }
      if (!p.active && mode === 'free') {
        p.t -= dt;
        if (p.t <= 0) {
          p.active = true;
          p.mesh.visible = true;
        }
      }
    }
  }
  function collect(pos) {
    const got = [];
    for (const p of pickups) {
      if (!p.active || pos.distanceToSquared(p.pos) > p.r * p.r) continue;
      p.active = false;
      p.mesh.visible = false;
      p.t = 25;
      got.push(p);
    }
    return got;
  }
  function resetPickups() {
    for (const p of pickups) {
      p.active = true;
      p.mesh.visible = true;
    }
  }

  function loadWorld(key) {
    startRenderer(); // (only the first world on a phone: see startRenderer)
    if (worldGroup) disposeGroup(worldGroup);
    world = SW.worlds[key];
    SW.cloudShade.clear();
    SW.birdMarks = null;
    worldGroup = new THREE.Group();
    scene.add(worldGroup);
    boxes = [];
    dynBoxes = [];
    cableSegs = [];
    cables = [];
    updaters = [];
    pickups = [];
    lifts = [];
    modeHooks.length = 0;
    treeRound = world.treeStyle === 'round';
    treeH = treeRound ? 10.2 : TREE_H;
    rand = U.makeRand(world.seed);
    canopyTop = null;
    if (world.rollSun) world.rollSun(); // a world with a real sun picks today's time of day before the sky, light and baked shadows are made
    setAtmosphere(world);
    buildGrid(NEAR, world.near, world.height);
    MID.h = null;
    if (world.mid)
      buildGrid(MID, world.mid, (x, z) => {
        const v = gridSample(NEAR, x, z);
        return v === v ? v : world.height(x, z);
      });
    buildGrid(FAR, world.far, (x, z) => {
      let v = gridSample(NEAR, x, z);
      if (v === v) return v;
      v = gridSample(MID, x, z);
      return v === v ? v : world.height(x, z);
    });
    buildTerrain(NEAR, 16, false, 24);
    if (tiles) {
      tiles.dispose();
      tiles = null;
    }
    if (world.tiles) {
      // streamed tiles for the middle and far ground (terrain-tiles.js); MID and FAR stay as height caches for sampleH
      const lo = SW.cloudShade.add(new THREE.MeshLambertMaterial({ vertexColors: true, map: detailTex })),
        hi = SW.gfx ? SW.gfx.terrainMaterial('far') : null;
      tiles = SW.terrainTiles({
        THREE,
        world,
        group: worldGroup,
        camera,
        inner: [NEAR],
        tint: world.shadowTint,
        sunVis,
        height: drawnH,
        color: (x, y, z, ny, c) => {
          // solid forest gets the canopy's darker green, so the ground past the canopy's ~3 km reads as the same woods
          world.color(x, y, z, ny, c);
          const cv = world.canopy ? world.canopy(x, z) : 0;
          if (cv > 0.3) c.multiplyScalar(lerp(1, world.canopyFarK || 0.62, U.smooth(0.3, 0.62, cv)));
          return c;
        },
        material: () => (hi && SW.gfx.quality === 'high' ? hi : lo)
      });
      E.tiles = tiles;
    } else {
      E.tiles = null;
      if (MID.h) buildTerrain(MID, 50, true, 100, [NEAR]);
      buildTerrain(FAR, 70, true, 200, [NEAR, MID]);
    }
    buildGates(world.gates());
    world.build(api);
    mount = null;
    E.mount = null;
    if (world.mount && SW.worlds[world.mount.key]) {
      // the joined site, built in its own frame (see makeMount)
      const T = (mount = E.mount = makeMount(world.mount)),
        G = SW.worlds[T.key],
        hostRand = rand;
      worldGroup.add(T.group);
      rand = U.makeRand(G.seed * 13 + 5);
      if (G.rollSun) G.rollSun();
      withMount(T, () => G.build(Object.assign({}, api, { camera: T.cam })));
      rand = hostRand;
      const o = { x: 0, z: 0 };
      for (const b of T.boxes) {
        // its fixed obstacles, moved into the host frame (an obstacle's own test still runs in the guest frame)
        mToHost(T, b.x, b.z, o);
        b.x = o.x;
        b.z = o.z;
        if (b.fn) {
          const f = b.fn,
            q = new V3();
          b.fn = p => {
            mToGuest(T, p.x, p.z, _mq);
            return f(q.set(_mq.x, p.y, _mq.z));
          };
        } else {
          const r = Math.atan2(b.s, b.c) - T.th;
          b.c = Math.cos(r);
          b.s = Math.sin(r);
        }
        boxes.push(b);
      }
    }
    worldGroup.traverse(o => {
      const m = o.material;
      if (m && (m.isMeshLambertMaterial || m.isMeshPhongMaterial)) SW.cloudShade.add(m);
    }); // cloud shadows fall on everything the world built
    mergePuffs(worldGroup);
    puffT = 0; // each cloud's sprites in one draw
    // Add-ons get their own random stream, so the tree layout never depends on them.
    const mainRand = rand;
    rand = U.makeRand(world.seed * 7 + 3);
    for (const hook of SW.worldHooks || []) hook(api, world);
    rand = mainRand;
    hashBoxes();
    plantTrees();
    E.world = world;
    E.gates = gates;
  }
  function setMode(m) {
    mode = m;
    if (gateGroup) gateGroup.visible = m === 'race';
    for (const h of modeHooks) h(m);
  }

  const api = {
    THREE,
    U,
    lin,
    add,
    addBox,
    tower,
    addCable,
    chalets,
    church,
    cloud,
    canvasTex,
    softDot,
    cloudTex,
    glassTex,
    gridH,
    slopeAt,
    nearCourse,
    rand: () => rand(),
    onUpdate: fn => {
      if (mountCur) {
        const T = mountCur;
        updaters.push(dt => withMount(T, () => fn(dt)));
      } else updaters.push(fn);
    },
    addObstacle,
    rockMesh,
    addPickup,
    setLift: fn => {
      (mountCur ? mountCur.lifts : lifts).push(fn);
    },
    addLift: fn => {
      (mountCur ? mountCur.lifts : lifts).push(fn);
    },
    sampleH,
    drawnH: (x, z) => (tiles ? drawnH(x, z) : sampleH(x, z)),
    sunVis,
    setCanopy: fn => {
      if (!mountCur) canopyTop = fn;
    },
    camera,
    onMode: fn => {
      if (mountCur) {
        const T = mountCur,
          f = m => withMount(T, () => fn(m));
        modeHooks.push(f);
        f(mode);
      } else {
        modeHooks.push(fn);
        fn(mode);
      }
    },
    group: () => (mountCur ? mountCur.group : worldGroup),
    SUN_DIR
  };

  Object.defineProperty(E, 'renderer', { get: () => renderer });
  Object.assign(E, {
    startRenderer,
    sharpen,
    scene,
    camera,
    sun,
    SUN_DIR,
    skyObj,
    gradSky,
    canvasTex,
    loadWorld,
    setMode,
    gridH,
    groundAt: gridH,
    boxClear,
    treeClear,
    cableClear,
    // vdt: time for the visual-only work (terrain tiles, tree LOD, the worlds' updaters: clouds, windsocks, birds, cloud shadows). At 5x / 10x the
    // main loop runs it once a frame with the whole frame's time, not once per sim step (smoother 10x); at 1x vdt = dt as before.
    update(dt, vdt = dt) {
      if (vdt > 0) {
        if (tiles) tiles.update();
        updateTreeLod();
      }
      updateCables(dt);
      updatePickups(dt);
      if (vdt > 0) {
        for (const fn of updaters) fn(vdt);
        if ((puffT += vdt) > 0.5) {
          puffT = 0;
          mergePuffs(scene);
        }
      }
    },
    collect,
    resetPickups,
    sampleH,
    sunVis,
    withMount,
    liftAt: p => cloudAir(p, liftRaw(p)), // (lift dies out at cloud base: cloudAir below)
    cloudTurb,
    liftRaw: p => liftRaw(p)
  });
  // Every lift at p added up (and softened where a world asks: Lookout, Henson's), before the cloud base cut.
  function liftRaw(p) {
    let L = 0;
    for (const fn of lifts) L += fn(p);
    if (mount) {
      // a joined site: the host's lift fades out over the guest's ground and the guest's fades in
      const k = mount.weight(p.x, p.z);
      if (k > 0) {
        L *= 1 - k;
        mToGuest(mount, p.x, p.z, _mq);
        _ml.set(_mq.x, p.y, _mq.z);
        let G = 0;
        withMount(mount, () => {
          for (const fn of mount.lifts) G += fn(_ml);
        });
        L += k * G;
      }
    }
    const w = E.world;
    return w && w.liftCap ? w.liftCap(p, L) : L;
  } // (a world may soften the strongest lift: Lookout)
  /* Cloud base (SW.CLOUD, util.js; worlds with cloudBase): rising air fades out over the last ~100 m below base, so even a strong climb
     tops out ~30-50 m (100-160 ft) under the cloud. Above base, in the cloud, the air sinks (1.5 m/s at base to 4 m/s 200 m in) whatever was under it. */
  function cloudAir(p, L) {
    const w = E.world,
      b = w && w.cloudBase;
    if (!b || p.y < b - SW.CLOUD.fade) return L;
    if (L > 0) L *= U.smooth(b + 10, b - SW.CLOUD.fade, p.y);
    if (p.y > b) L -= U.lerp(1.5, 4, U.smooth(b, b + 200, p.y));
    return L;
  }
  /* How rough the cloud makes the air at p (added to the turbulence strength, src/sim/wind.js): inside the cloud always very rough; just under
     base only where a very strong core (over SW.CLOUD.strong, measured just under base) is still punching up into it. */
  const _cq = new V3();
  function cloudTurb(p) {
    const w = E.world,
      b = w && w.cloudBase;
    if (!b || p.y < b - 250) return 0;
    const inC = U.smooth(b - 10, b + 90, p.y);
    let core = 0;
    if (p.y < b + 250) {
      const raw = liftRaw(_cq.set(p.x, b - 70, p.z));
      core = U.smooth(SW.CLOUD.strong, SW.CLOUD.strong + 1.2, raw) * U.smooth(b - 250, b - 40, p.y) * U.smooth(b + 250, b + 80, p.y);
    }
    return Math.max(2.4 * inC, 3.2 * core);
  }
  // A live getter (Object.assign would copy only its value at startup).
  Object.defineProperty(E, 'mode', { get: () => mode });
  // Colour of the nearest near-terrain vertex (linear RGB, shading included), or null outside it.
  E.nearColor = (x, z, out) => {
    const G = NEAR;
    if (!G.cols) return null;
    const ix = Math.round((x - G.x0) / G.sx),
      iz = Math.round((z - G.z0) / G.sz);
    if (ix < 0 || iz < 0 || ix > G.gx || iz > G.gz) return null;
    const i = (iz * (G.gx + 1) + ix) * 3;
    out[0] = G.cols[i];
    out[1] = G.cols[i + 1];
    out[2] = G.cols[i + 2];
    return out;
  };
  E.slopeAt = (x, z) => slopeAt(x, z);
})();
