/* Renderer, atmosphere and world building (terrain with baked sun shadows, solid trees, buildings, power lines, gates). Exposes SW.engine for game.js.
   Uses: util/util.js, sim/wind.js, render/cloud-shade.js, render/glory.js, render/gfx.js, world/birds.js, world/terrain-tiles.js, modes/xc.js,
     world/canopy.js, world/grass.js, THREE (three.js r128, loaded from index.html).
   Used by: 15 other files (most of the game).
*/
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, vnoise, lin } = U;
  const V3 = THREE.Vector3,
    Q = THREE.Quaternion;
  const E = (SW.engine = {});

  /* ---------- Renderer, camera, lights, sky ---------- */
  const canvas = document.getElementById('c');
  // Phone build (SW.PHONE): no logarithmic depth. It writes depth per pixel, which turns off the GPU's early depth test, so
  // every hidden pixel (ground under trees and canopy) would be fully shaded: ~19% of the frame. Its job (no flicker from 0.3 m to 40 km) is done on
  // the phone by a 1 m near plane in the chase cam (camera.js keeps 0.3 m for the helmet cam).
  const MOBILE = !!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches);
  /* The renderer (the browser's 3D picture, and the graphics memory behind it) is made by startRenderer(): at start-up where the menu has the
     live world behind it, and only when the first world is built where the menu shows a still picture (SW.STILL_MENU, util.js). Until then
     E.renderer is null, so code that can run on the menu must check it. Throws when the browser can't show 3D. */
  let renderer = null;
  function startRenderer() {
    if (renderer) return;
    E.canvasAA = SW.gfxOptions.canvasAA(); // smooth edges below Ultra: fixed once the picture is made (render/gfx-options.js)
    const r = new THREE.WebGLRenderer({
      canvas,
      antialias: E.canvasAA,
      powerPreference: 'high-performance',
      logarithmicDepthBuffer: SW.FEAT.logDepth
    });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, MOBILE ? 1.25 : 1.5));
    r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer = r;
    if (SW.PHONE) steadyOffsets(r);
    const most = r.capabilities.getMaxAnisotropy();
    for (const t of waitingTextures.splice(0)) t.anisotropy = most;
    if (SW.gfx) SW.gfx.setQuality(SW.gfx.picked || SW.gfx.quality); // the picked quality's resolution, which waited for the renderer
  }
  /* What lies flat on the ground (the glider's shadow, roads, mown stripes) is kept out of it with polygonOffset, whose factor counts in steps from one
     drawn pixel to the next. With more pixels the steps are smaller, and the shadow sank into the ramp at 100%. So the factor grows with the pixels, and the
     distance stays what it is at one pixel for each of the page's. (Computers: their logarithmic depth takes no notice of it.) */
  function steadyOffsets(r) {
    const gl = r.getContext && r.getContext();
    if (!gl || !gl.polygonOffset) return;
    const set = gl.polygonOffset.bind(gl);
    gl.polygonOffset = (factor, units) => set(factor * Math.max(1, r.getPixelRatio()), units);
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
  const SHADOW_BIAS = -0.0004; // how much nearer to the sun a surface counts than it is, or it would lie in its own shadow (share of near to far)
  sun.shadow.bias = SHADOW_BIAS;
  sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  /* Two suns. SUN_DIR is where the sun stands now, for everything that is worked out anew for each picture. PAINT_SUN is the sun that light and
     shade are painted with once, when a world is built or a stretch of it comes into view (ground colours, hill shadows, Max's far country in a midday flight):
     always the world's own midday sun, so all the pieces match whatever the time. Only a Full day (render/day-light.js) moves them apart. */
  const SUN_DIR = new V3(0, 1, 0),
    PAINT_SUN = new V3(0, 1, 0);
  /* The air now: the haze's colour and thickness (1/m), how dark the clouds' shadows are, how much light the fog on
     the valley floor gets, and the light on the clouds' sunny and shady sides (all x their usual). setAtmosphere() sets it from the world; a Full day changes it as the hours go by. */
  const air = {
    haze: new THREE.Color(),
    fog: 0,
    shadows: 1,
    low: 1,
    cloudLit: new THREE.Color(1, 1, 1),
    cloudShade: new THREE.Color(1, 1, 1)
  };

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
  /* Paints it. sg: { top, mid, hor: overhead, 10 degrees up and at the horizon; sun: the glow round the sun }, each 0xrrggbb or a THREE.Color.
     A Full day has a sky of its own that changes with the hour: render/day-sky.js. */
  function paintSky(sg) {
    const color = v => (v.isColor ? v : lin(v)),
      p = gradSky.geometry.attributes.position,
      col = gradSky.geometry.attributes.color,
      top = color(sg.top),
      mid = color(sg.mid),
      hor = color(sg.hor),
      glow = color(sg.sun || 0xfff6e0),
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
  // (all fields from the start and all of one kind: the browser reads them several times as fast, and they are read millions of times)
  const grid = () => ({
    x0: 0.5,
    x1: 0.5,
    z0: 0.5,
    z1: 0.5,
    gx: 0,
    gz: 0,
    under: undefined,
    sx: 0.5,
    sz: 0.5,
    fn: null,
    rows: 0,
    known: null
  });
  const NEAR = grid(),
    MID = grid(),
    FAR = grid(); // MID: an optional middle-detail strip (world.mid), e.g. along a long ridge
  let boxes = [],
    boxHash = new Map(),
    cableSegs = [],
    updaters = [],
    viewers = [], // api.onView
    fillers = [], // api.onFill
    fillCredit = 0; // ms
  let trees = [],
    treeHash = new Map(),
    gates = [],
    gateGroup = null,
    corridor = [],
    ground = null; // the near ground's mesh
  const TREE_CELL = 16,
    BOX_CELL = 48,
    TREE_H = 17;

  /* A grid of heights, worked out by fn(x, z). Only the near grid is filled when a world is built: the other two work out a point when it is first
     asked for (until then it is NaN in G.known). */
  function startGrid(G, d, fn) {
    Object.assign(G, {
      x0: d.x0,
      x1: d.x1,
      z0: d.z0,
      z1: d.z1,
      gx: d.gx,
      gz: d.gz,
      under: d.under,
      sx: (d.x1 - d.x0) / d.gx,
      sz: (d.z1 - d.z0) / d.gz
    });
    Object.assign(G, { fn, rows: 0, known: new Float32Array((G.gx + 1) * (G.gz + 1)).fill(NaN) });
  }
  const pointOf = (G, ix, iz) => G.fn(G.x0 + ix * G.sx, G.z0 + iz * G.sz);
  // Fills one more row. Returns whether the grid is complete.
  function fillRow(G) {
    if (!G.known || G.rows > G.gz) return true;
    const iz = G.rows++;
    for (let ix = 0, i = iz * (G.gx + 1); ix <= G.gx; ix++, i++) if (G.known[i] !== G.known[i]) G.known[i] = pointOf(G, ix, iz);
    return G.rows > G.gz;
  }
  // h: all the heights, for who reads the grid itself
  for (const G of [NEAR, MID, FAR])
    Object.defineProperty(G, 'h', {
      get() {
        while (!fillRow(G));
        return G.known;
      }
    });
  function gridSample(G, x, z) {
    const fx = (x - G.x0) / G.sx,
      fz = (z - G.z0) / G.sz;
    if (!G.known || !(fx >= 0 && fz >= 0 && fx < G.gx && fz < G.gz)) return NaN;
    const ix = fx | 0,
      iz = fz | 0,
      tx = fx - ix,
      tz = fz - iz,
      w = G.gx + 1,
      i = iz * w + ix,
      h = G.known;
    const v = lerp(lerp(h[i], h[i + 1], tx), lerp(h[i + w], h[i + w + 1], tx), tz);
    if (v === v) return v;
    for (let k = 0; k < 4; k++) {
      const j = i + (k & 1) + (k >> 1) * w;
      if (h[j] !== h[j]) h[j] = pointOf(G, ix + (k & 1), iz + (k >> 1));
    }
    return lerp(lerp(h[i], h[i + 1], tx), lerp(h[i + w], h[i + w + 1], tx), tz);
  }
  function gridH(x, z) {
    let v = gridSample(NEAR, x, z);
    if (v !== v) v = world.height(x, z);
    if (world.surface) {
      const q = world.surface(x, z);
      if (q > v) v = q;
    }
    return v;
  } // world.surface: solid ground the grid cannot hold (cliff wall top)
  function sampleH(x, z) {
    let v = gridSample(NEAR, x, z);
    if (v === v) return v;
    v = gridSample(MID, x, z);
    if (v === v) return world.fine ? world.fine(x, z, v) : v; // (world.fine: real detail between the 40 m points, e.g. Lookout's Cloudland)
    v = gridSample(FAR, x, z);
    return v === v ? v : world.height(x, z);
  }
  // The finest drawn ground: the near grid, the 40 m mid grid, else the world's own height (what the finest streamed tiles show).
  function drawnH(x, z) {
    let v = gridSample(NEAR, x, z);
    if (v === v) return v;
    v = gridSample(MID, x, z);
    return v === v ? (world.fine ? world.fine(x, z, v) : v) : world.height(x, z);
  }
  // What a tree stands on: the drawn ground, or what the world lays over it (world.standing(x, z), optional: -1e9 where it lays nothing)
  function footH(x, z) {
    const v = drawnH(x, z);
    return world.standing ? Math.max(v, world.standing(x, z)) : v;
  }
  const slopeAt = (x, z) => (Math.abs(gridH(x + 5, z) - gridH(x - 5, z)) + Math.abs(gridH(x, z + 5) - gridH(x, z - 5))) / 10;
  /* How much of the sun the hills leave at a place, 0..1: a walk toward it over the height field. from: the sun that light is painted with, or SUN_DIR.
     Ground shades the place only where it comes near the line to the sun. The height asked for is sampleH's, but its fine detail is left out where the
     40 m grid lies so far below that line that the detail can't reach it (world.fineOver, m: it stands nowhere higher over the grid than that). */
  function sunVis(x, y, z, from = PAINT_SUN) {
    const over = world.fineOver === undefined ? Infinity : world.fineOver,
      { fine, maxH } = world,
      { x: sx, y: sy, z: sz } = from;
    // (the whole walk is at most SUN_WALK m long: a place whose walk stays clear of a grid need not ask it at every step. Most of a tile's work is here)
    const near = meets(NEAR, x, z, sx, sz),
      mid = meets(MID, x, z, sx, sz);
    let vis = 1,
      t = 5;
    for (let i = 0; i < SUN_STEPS; i++) {
      const py = y + sy * t + 2;
      if (py > maxH) break;
      const px = x + sx * t,
        pz = z + sz * t,
        room = t * 0.05 + 1.5;
      let g = near ? gridSample(NEAR, px, pz) : NaN;
      if (g !== g) {
        g = mid ? gridSample(MID, px, pz) : NaN;
        if (g !== g) {
          g = gridSample(FAR, px, pz);
          if (g !== g) g = world.height(px, pz);
        } else if (fine && g + over > py - room) g = fine(px, pz, g);
      }
      const k = (py - g) / room;
      if (k < vis) {
        vis = k;
        if (vis <= 0) return 0;
      }
      t = t * 1.13 + 3;
    }
    return vis;
  }
  const SUN_STEPS = 46;
  let SUN_WALK = 5;
  for (let i = 1; i < SUN_STEPS; i++) SUN_WALK = SUN_WALK * 1.13 + 3;
  // Does the walk from (x, z) toward the sun come over grid G?
  function meets(G, x, z, sx, sz) {
    const tx = x + sx * SUN_WALK,
      tz = z + sz * SUN_WALK;
    return Math.max(x, tx) >= G.x0 && Math.min(x, tx) <= G.x1 && Math.max(z, tz) >= G.z0 && Math.min(z, tz) <= G.z1;
  }

  /* ---------- Terrain meshes ---------- */
  const HOLLOW_R = 24; // m: how far around a point to look for higher ground
  // The near ground's colour at (x, y, z), into c: the world's own, darker in the hollows and in the sun's shadow. ny: the normal's up part.
  function shadeGround(x, y, z, ny, c) {
    const tint = world.shadowTint;
    world.color(x, y, z, ny, c);
    const vis = sunVis(x, y, z);
    const conc = (sampleH(x + HOLLOW_R, z) + sampleH(x - HOLLOW_R, z) + sampleH(x, z + HOLLOW_R) + sampleH(x, z - HOLLOW_R)) / 4 - y;
    const ao = 1 - clamp(conc / (HOLLOW_R * 2.5), 0, 0.3);
    c.r = c.r * ao * lerp(tint[0], 1, vis);
    c.g = c.g * ao * lerp(tint[1], 1, vis);
    c.b = c.b * ao * lerp(tint[2], 1, vis);
    return c;
  }
  /* The near ground's colours, baked into its mesh. A computer works them all out when the world is built. A phone does it in squares of PATCH cells: those
     in front of the camera before they are drawn, the others one at a time (fillMore), and a single point when somebody asks for its colour (E.nearColor). */
  const PATCH = 16,
    painted = { patches: [], done: null, geo: null }, // patches: those to come; done: 1 for every point that has its colour
    _shade = new THREE.Color();
  function paintPoint(i) {
    if (painted.done[i]) return;
    painted.done[i] = 1;
    const { position: P, normal: N } = painted.geo.attributes;
    shadeGround(P.getX(i), NEAR.known[i], P.getZ(i), N.getY(i), _shade).toArray(NEAR.cols, i * 3);
  }
  function startPaint(G, geo) {
    Object.assign(painted, { patches: [], done: new Uint8Array(G.known.length), geo });
    if (!SW.PHONE) {
      for (let i = 0; i < G.known.length; i++) paintPoint(i);
      return;
    }
    for (let iz = 0; iz < G.gz; iz += PATCH)
      for (let ix = 0; ix < G.gx; ix += PATCH) {
        const box = new THREE.Box3(),
          p = new THREE.Vector3(),
          patch = { ix, iz, toX: Math.min(ix + PATCH, G.gx), toZ: Math.min(iz + PATCH, G.gz), box };
        for (let z = iz; z <= patch.toZ; z++)
          for (let x = ix; x <= patch.toX; x++) box.expandByPoint(p.fromBufferAttribute(geo.attributes.position, z * (G.gx + 1) + x));
        painted.patches.push(patch);
      }
  }
  // (view: what the camera sees, a THREE.Frustum, or null for one more square). Returns whether any are left.
  function paintMore(view) {
    if (!painted.patches.length) return false;
    const row = NEAR.gx + 1,
      colours = painted.geo.attributes.color;
    let from = Infinity,
      to = 0;
    const paint = ({ ix, iz, toX, toZ }) => {
      for (let z = iz; z <= toZ; z++) for (let x = ix; x <= toX; x++) paintPoint(z * row + x);
      from = Math.min(from, iz * row);
      to = Math.max(to, (toZ + 1) * row);
    };
    if (view)
      painted.patches = painted.patches.filter(patch => {
        const seen = view.intersectsBox(patch.box);
        if (seen) paint(patch);
        return !seen;
      });
    else paint(painted.patches.pop());
    if (!to) return true;
    // (what an earlier frame marked and nobody has drawn yet goes along)
    const { offset, count } = colours.updateRange;
    if (count > 0) [from, to] = [Math.min(from, offset / 3), Math.max(to, (offset + count) / 3)];
    colours.updateRange = { offset: from * 3, count: (to - from) * 3 };
    colours.needsUpdate = true;
    return painted.patches.length > 0;
  }
  // The near grid's mesh, with its colours baked in (the rest of the ground: terrain-tiles.js).
  function buildTerrain(G) {
    const geo = new THREE.PlaneGeometry(G.x1 - G.x0, G.z1 - G.z0, G.gx, G.gz);
    geo.rotateX(-Math.PI / 2);
    geo.translate((G.x0 + G.x1) / 2, 0, (G.z0 + G.z1) / 2);
    const P = geo.attributes.position,
      UV = geo.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      P.setY(i, G.known[i]);
      UV.setXY(i, P.getX(i) / 16, P.getZ(i) / 16);
    }
    U.normals(geo);
    G.cols = new Float32Array(P.count * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(G.cols, 3));
    startPaint(G, geo);
    const lo = SW.cloudShade.add(new THREE.MeshLambertMaterial({ vertexColors: true, map: detailTex })),
      mesh = new THREE.Mesh(geo, lo),
      hi = SW.gfx ? SW.gfx.applyTo(mesh, 'near') : null;
    if (world.dressGround) for (const m of [lo, hi]) if (m) world.dressGround(m, true); // (see dressed, in loadWorld)
    mesh.receiveShadow = true;
    worldGroup.add(mesh);
    ground = mesh;
  }

  /* ---------- Obstacles ---------- */
  // A solid box: centre x, z, half sizes hw, hd, from y0 to y1 (m), turned by rot; kind names it when you hit it; gate: solid only in a race.
  function addBox(x, z, hw, hd, y0, y1, rot, kind, gate) {
    boxes.push({
      x,
      z,
      hw,
      hd,
      y0,
      y1,
      c: Math.cos(rot || 0),
      s: Math.sin(rot || 0),
      r: Math.hypot(hw, hd),
      kind: kind || 'building',
      gate
    });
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
    boxes.push({ x: o.x, z: o.z, r: o.r, y0: o.y0, y1: o.y1, kind: o.kind || 'rock', fn: o.fn });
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
    E.lastKind = kind;
    return best;
  }
  const _ab = new V3(),
    _ap = new V3();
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
  // A tree's radius at height hy above its foot, m; s: its size.
  function treeRadius(hy, s) {
    if (hy < 0 || hy > TREE_H * s) return -1;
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
            top = TREE_H * t.s2;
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
    worldGroup.add(o);
    return o;
  };
  // Power lines: a sagging wire over the anchors ({ x, y, z }) at each sideways offset (m); sags: share of each span's length; minClear: m, the
  // least height over the ground.
  function addCable({ anchors, sags, offsets, minClear }) {
    const ropeMat = new THREE.MeshLambertMaterial({ color: lin(0x2b2e33) });
    for (const off of offsets) {
      const pts = [];
      for (let s = 0; s < anchors.length - 1; s++) {
        const a = anchors[s],
          b = anchors[s + 1],
          L = Math.hypot(b.x - a.x, b.z - a.z),
          sag = L * sags[s],
          N = Math.max(8, Math.ceil(L / 14));
        const nx = -(b.z - a.z) / (L || 1),
          nz = (b.x - a.x) / (L || 1);
        for (let i = s ? 1 : 0; i <= N; i++) {
          const t = i / N,
            p = new V3(lerp(a.x, b.x, t) + nx * off, lerp(a.y, b.y, t) - sag * 4 * t * (1 - t), lerp(a.z, b.z, t) + nz * off);
          p.y = Math.max(p.y, gridH(p.x, p.z) + minClear);
          pts.push(p);
        }
      }
      add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.22, 4, false), ropeMat));
      for (let i = 1; i < pts.length; i++) cableSegs.push({ a: pts[i - 1], b: pts[i], l: pts[i].distanceTo(pts[i - 1]) });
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
    bodies.name = roofs.name = 'chalets'; // (render/ultra/alps-towns.js finds them by it)
    add(bodies, true, true);
    add(roofs, true);
  }
  /* Cloud puffs in one draw. The worlds build each cumulus as a group of sprites sharing one material; every
     sprite would be its own draw call (Henson's: ~2,300 puffs). mergePuffs swaps each such set for ONE mesh of camera-facing
     quads that look the same (same texture, colour, opacity and fog; the group's position, scale, turn and visibility still drive it, and the
     sprite material's opacity and colour are copied every frame, so the worlds' code is unchanged). Run on load and twice a second (worlds
     rebuild some clouds every flight).
     Close to the camera src/world/cloud-detail.js can draw these clouds in more detail. It finds them in E.puffSets and sets E.puffNear: a
     puff nearer than x m is not drawn here, and it comes in between x and y m. (-2, -1) = every puff is drawn here.
     Ultra draws them as volumetric clouds instead (render/ultra/clouds.js), and hides all of these with showPuffs(false). */
  const puffMats = new Map(),
    // every merged cloud: { mesh, grp: the world's group it is in, mat: the world's sprite material, at: x, y, z, radius of each puff }
    puffSets = [],
    puffNear = { value: new THREE.Vector2(-2, -1) };
  let puffsShown = true;
  function showPuffs(on) {
    puffsShown = on;
    for (const pm of puffMats.values()) pm.visible = on;
  }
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
      sh.uniforms.uPuffNear = puffNear;
      Object.assign(sh.uniforms, SW.glory.U); // (your shadow and the rings round it: src/render/glory.js)
      sh.vertexShader =
        'attribute vec2 corner; uniform vec2 uPuffNear; varying float vPuffK; varying vec3 vPuffAt;\n' +
        sh.vertexShader.replace(
          '#include <project_vertex>',
          `vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
  vPuffK = smoothstep(uPuffNear.x, uPuffNear.y, length(mvPosition.xyz));
  mvPosition.xy += corner * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)) * step(0.004, vPuffK);
  vPuffAt = (mvPosition.xyz - viewMatrix[3].xyz) * mat3(viewMatrix); // (from the camera's view back into the world)
  gl_Position = projectionMatrix * mvPosition;`
        );
      sh.fragmentShader =
        'varying float vPuffK; varying vec3 vPuffAt;\n' +
        SW.glory.GLSL +
        sh.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
  diffuseColor.a *= vPuffK;
  diffuseColor.rgb = swGlory(diffuseColor.rgb, swGloFlat(vPuffAt, -viewMatrix[3].xyz * mat3(viewMatrix)), ${SW.glory.LOOK.FLAT.toFixed(1)}, ${SW.glory.LOOK.SHADOW.flat.toFixed(2)});`
        );
    };
    pm.customProgramCacheKey = () => 'gh-puff4';
    pm.visible = puffsShown;
    sm.addEventListener('dispose', () => {
      pm.dispose();
      puffMats.delete(sm);
    });
    puffMats.set(sm, pm);
    return pm;
  }
  function mergePuffs(root) {
    for (let i = puffSets.length - 1; i >= 0; i--) if (!puffSets[i].grp.parent) puffSets.splice(i, 1);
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
      mesh.renderOrder = list[0].renderOrder - 0.5; // (the distant clouds first, then everything else that is see-through)
      mesh.onBeforeRender = () => {
        pm.opacity = sm.opacity;
        pm.color.copy(sm.color).multiply(air.cloudLit);
      };
      for (const s of list) grp.remove(s);
      grp.add(mesh);
      puffSets.push({
        mesh,
        grp,
        mat: sm,
        at: Float32Array.from(list.flatMap(s => [s.position.x, s.position.y, s.position.z, s.scale.x / 2]))
      });
    }
  }
  let puffT = 0;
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
      const dir = (d.way ? new V3(d.way.x, 0, d.way.z) : new V3(next.x - prev.x, 0, next.z - prev.z)).normalize(); // (way: the course knows its own)
      const right = new V3(-dir.z, 0, dir.x);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
      const g = { type: d.type, pos: c, dir, right, mat, prevS: -1, state: 'todo', last: i === defs.length - 1, meshes: [] };
      if (d.type === 'ring') {
        g.r = d.r;
        // (own: the world draws this gate itself: dolomites-races.js)
        if (!d.own) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(d.r, 1.2, 10, 48), mat);
          ring.position.copy(c);
          ring.lookAt(c.clone().add(dir));
          gateGroup.add(ring);
          g.meshes.push(ring);
        }
        corridor.push({ ax: prev.x, az: prev.z, bx: c.x, bz: c.z, r: d.r + 6 });
      } else {
        g.halfW = d.width / 2;
        g.h = d.h;
        if (!d.hidden) {
          for (const sd of [-1, 1]) {
            const px = c.x + right.x * g.halfW * sd,
              pz = c.z + right.z * g.halfW * sd,
              py = gridH(px, pz);
            addBox(px, pz, 0.45, 0.45, py - 1, py + d.h, 0, 'gate pole', true);
            if (d.own) continue;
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
            addBox(
              px - right.x * 1.7 * sd,
              pz - right.z * 1.7 * sd,
              1.6,
              0.15,
              py + d.h - 4,
              py + d.h - 0.5,
              Math.atan2(-right.z, right.x),
              'gate flag',
              true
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
  /* A hardwood with a bare trunk, for a world whose rowTrees stand where you walk (world.broadleaf): its crown begins 5.5 m up at size 1, of the same
     height, width and lumps as the one of render/ultra/forest.js. fine 2: for where you walk, 1: a third of the triangles, for the many along a cliff,
     0: from afar. */
  function hardwood(fine) {
    const part = (g, x, y, z, hex) => [g.translate(x, y, z), hex],
      ball = (w, h) => {
        const g = new THREE.IcosahedronGeometry(1, fine ? 1 : 0),
          P = g.attributes.position;
        for (let i = 0; i < P.count; i++) {
          const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)],
            k = 1 + 0.17 * Math.sin(5.1 * x + 9.3 * y + 1.7 * h) * Math.cos(6.7 * z - 3.1 * x); // (ragged, not a ball)
          P.setXYZ(i, x * k * w, y * k * h, z * k * w);
        }
        return g;
      },
      parts = [
        part(new THREE.CylinderGeometry(0.14, 0.25, 9, fine > 1 ? 7 : 4, 1, true), 0, 4.5, 0, 0x6d5b49),
        part(ball(2.5, 4.2), 0, 12, 0, 0x4a7a33)
      ];
    if (fine < 2)
      for (const [x, y, z, w, hex] of [
        [1.5, 9.6, 0.6, 2.7, 0x437230],
        [-1.5, 10.4, -0.5, 2.6, 0x528538]
      ])
        parts.push(part(ball(w, 3), x, y, z, hex));
    for (let i = 0; fine > 1 && i < 6; i++) {
      const a = i * 1.047 + 0.35 * Math.sin(i * 5.1),
        d = 1.8 + 0.3 * Math.sin(i * 2.7),
        y = 9.3 + 2 * Math.sin(i * 3.9);
      parts.push(part(ball(2 + 0.25 * Math.sin(i * 1.9), 2.6), Math.cos(a) * d, y, Math.sin(a) * d, i % 2 ? 0x437230 : 0x528538));
    }
    const g = mergeGeos(parts),
      P = g.attributes.position,
      C = g.attributes.color;
    for (let i = 0; i < P.count; i++) {
      if (P.getY(i) < 9.1 && Math.hypot(P.getX(i), P.getZ(i)) < 0.4) continue; // the trunk
      const f = (0.62 + 0.5 * clamp((P.getY(i) - 6) / 9, 0, 1)) * (0.88 + 0.24 * Math.abs(Math.sin(i * 0.37))); // (darker underneath)
      C.setXYZ(i, C.getX(i) * f, C.getY(i) * f, C.getZ(i) * f);
    }
    return g;
  }
  function spruce() {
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
  // Tiles near the camera use the detailed tree and cast shadows; distant tiles use a simple cone. The player's TREE DISTANCE moves both where the
  // cones begin and where trees end (render/gfx-options.js treeReach).
  let treeTiles = [],
    lodX = 1e9,
    lodZ = 1e9,
    lodK = 1; // the tree distance the tiles were last dressed for
  const LOD_NEAR = 420,
    SHADOW_NEAR = 300,
    NEAR_ENDS = 9000; // m, times treeReach: where trees end on a computer with TREE DISTANCE on Near
  /* Ultra draws trees of its own in the same places (render/ultra/forest.js): hideTrees(true) hides these, treeList() is where they all stand:
     { x, y, z, s, s2: width and height scales, rot, col }. */
  let treesHidden = false,
    farTreeList = [];
  function hideTrees(on) {
    treesHidden = on;
    lodX = lodZ = 1e9;
    if (on) for (const t of treeTiles) t.im.visible = false;
  }
  function updateTreeLod() {
    const cx = camera.position.x,
      cz = camera.position.z,
      k = SW.gfxOptions.treeReach();
    if (k === lodK && Math.hypot(cx - lodX, cz - lodZ) < 25) return;
    lodX = cx;
    lodZ = cz;
    lodK = k;
    const last = E.treeFar || (k < 1 ? NEAR_ENDS : 0); // m: no trees farther off than k times this; 0 = all of them
    for (const t of treeTiles) {
      const d = Math.hypot(t.cx - cx, t.cz - cz) - t.rad;
      t.im.geometry = t.lo && d > LOD_NEAR * k ? t.lo : t.hi;
      t.im.castShadow = t.cast && d < SHADOW_NEAR;
      t.im.visible = !treesHidden && !(last && d > last * k); // phones draw trees only near you (the far forest is the terrain's canopy colour)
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
      treeTiles.push({ im, hi: g, lo, cx, cz, rad, cast, list: arr }); // (list: the tile's trees, in the order they are drawn)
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
  // Add a tree to the ones you can hit ({ x, y, z, s, s2 }: its foot, m, and its sizes across and up).
  const treeKey = t => Math.floor(t.x / TREE_CELL) * 65536 + Math.floor(t.z / TREE_CELL);
  function addTree(t) {
    const key = treeKey(t);
    if (!treeHash.has(key)) treeHash.set(key, []);
    treeHash.get(key).push(trees.length);
    trees.push(t);
  }
  /* The plan of the woods (worlds/tree-plan-data.js, made by npm run site-cards). The scatter below tries some 250,000 spots and asks at each how dense the
     woods are there, which is most of its work and comes out the same every time, so the plan names the spots that said yes: the numbers of the tries, as steps
     from one to the next, each written in the 64 characters STEPS ('/' adds 63 and goes on). It counts only while the ground, the houses, the course and the
     numbers drawn before are the ones it was made for (marks: Henson's course begins where you stand in this wind); otherwise every spot is asked, as if
     there were no plan. SW.treePlan: { site: [{ marks, yes }] }. */
  const STEPS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let scatter = { planned: false, mark: 0, yes: [] }; // the last scatter: whether it had a plan, and what a plan for it holds
  function readPlan(text) {
    const yes = [];
    let k = -1,
      step = 0;
    for (let i = 0; i < text.length; i++) {
      const n = STEPS.indexOf(text[i]);
      step += n;
      if (n === 63) continue;
      yes.push((k += step + 1));
      step = 0;
    }
    return yes;
  }
  function writePlan(yes) {
    let k = -1,
      text = '';
    for (const at of yes) {
      const step = at - k - 1;
      text += '/'.repeat(Math.floor(step / 63)) + STEPS[step % 63];
      k = at;
    }
    return text;
  }
  // What the scatter depends on, as one number. In steps of about 1 cm: browsers differ in the last digit of a sine.
  function scatterMark(numbers) {
    let m = trees.length;
    const mix = v => (m = (Math.imul(m ^ Math.round(v * 97.31), 16777619) + 1) | 0);
    for (const h of NEAR.known) mix(h);
    for (const b of boxes) if (!b.gate || mode === 'race') for (const v of [b.x, b.z, b.r, b.y1]) mix(v);
    for (const s of cableSegs) mix(s.a.x + s.a.y + s.a.z);
    if (world.corridorScale !== 0) for (const c of corridor) for (const v of [c.ax, c.az, c.bx, c.bz, c.r]) mix(v);
    for (const v of numbers) mix(v * 1e5);
    return m;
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
    // world.clearing: a spot without trees. They are drawn and then left out, so that a new clearing does not move the woods everywhere else.
    const cleared = (x, z) => !!world.clearing && world.clearing(x, z),
      lastKindIsHouse = () => E.lastKind === 'chalet';
    let left = 0;
    if (world.rowTrees)
      for (const q of world.rowTrees(rand)) {
        // hand-placed rows (e.g. a creek line of tall trees)
        const y = gridH(q.x, q.z),
          t = { x: q.x, y: y - 0.5, z: q.z, s: q.s, s2: q.s2, rot: rand() * 6.28, col: treeCol(q.x, y, q.z), wood: q.wood };
        if (!cleared(q.x, q.z)) addTree(t);
        else if (world.course && world.course.clearing(q.x, q.z)) left++; // (else the scatter below would plant that many more, all over the map)
      }
    scatter = { planned: false, mark: 0, yes: [] };
    for (let k = 0, next = 0; k < world.treeCount * 14 && trees.length + left < world.treeCount; k++) {
      const x = lerp(NEAR.x0 + 20, NEAR.x1 - 20, rand()),
        z = lerp(NEAR.z0 + 20, NEAR.z1 - 20, rand()),
        chance = rand();
      if (!k) {
        scatter.mark = scatterMark([left, x, z, chance]);
        const plan = ((SW.treePlan || {})[world.key] || []).find(p => p.marks.includes(scatter.mark));
        if (plan) Object.assign(scatter, { planned: true, yes: readPlan(plan.yes) });
      }
      if (scatter.planned && scatter.yes[next] !== k) continue;
      const y = gridH(x, z);
      if (scatter.planned) next++;
      else if (chance > world.treeDensity(x, y, z, slopeAt(x, z))) continue;
      else scatter.yes.push(k);
      if (nearCourse(x, z, 0)) continue;
      probe.set(x, y + 5, z);
      if (boxClear(probe) < 8 && (!cleared(x, z) || lastKindIsHouse())) continue; // (a house stood there before the clearing, and no tree beside it)
      probe.y = y + 12;
      if (cableClear(probe) < 12) continue;
      const ts = (world.treeScale || 1) * (world.treeScaleAt ? world.treeScaleAt(x, y, z) : 1),
        s = lerp(0.65 + rand() * 0.7, 1, 0.6 * (world.treeNarrow ? world.treeNarrow(x, y, z) : 0)) * ts,
        s2 = s * (0.9 + rand() * 0.3);
      const t = { x, y: y - 0.5, z, s, s2, rot: rand() * 6.28, col: treeCol(x, y, z) };
      if (cleared(x, z)) left++;
      else addTree(t);
    }
    // world.edgeTrees(rand): more trees, { x, z, size, wood, light (1: how light its colour is; optional), tall: its size upward if not about the same,
    // sure: also close to a house }, planted last and from their own numbers, so that they too leave the rest as it is
    if (world.edgeTrees) {
      const woods = rand;
      rand = U.makeRand(world.seed * 11 + 5);
      for (const { x, z, size, tall, wood, light = 1, sure } of world.edgeTrees(rand)) {
        const y = gridH(x, z);
        probe.set(x, y + 5, z);
        if (sure || boxClear(probe) > 8)
          addTree({
            x,
            y: y - 0.5,
            z,
            s: size,
            s2: tall || size * (0.9 + rand() * 0.3),
            rot: rand() * 6.28,
            col: treeCol(x, y, z).multiplyScalar(light),
            wood,
            light: true
          });
      }
      rand = woods;
    }
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const far = [],
      farGeo = mergeGeos([[coneAt(2.8, 15, 1, 5), 0x2c4b26]]);
    const broad = t => !!world.broadleaf && t.wood === 'oak';
    instancedTiles(trees.filter(t => !broad(t)), spruce(), mat, 220, true, farGeo); // prettier-ignore
    if (world.broadleaf) {
      const afar = hardwood(0);
      instancedTiles(trees.filter(t => broad(t) && !t.light), hardwood(2), mat, 220, true, afar); // prettier-ignore
      instancedTiles(trees.filter(t => broad(t) && t.light), hardwood(1), mat, 220, true, afar); // prettier-ignore
    }
    // The phone build draws no far trees (the terrain's forest colour shows from afar)
    for (let k = 0; SW.FEAT.farTrees && k < world.farTrees * 10 && far.length < world.farTrees; k++) {
      const FB = world.treeFar || FAR,
        x = (rand() * 2 - 1) * 9000,
        z = lerp(FB.z0 * 0.6, FB.z1 * 0.6, rand());
      if (x > NEAR.x0 && x < NEAR.x1 && z > NEAR.z0 && z < NEAR.z1) continue;
      const y = sampleH(x, z);
      if (rand() > world.treeDensity(x, y, z, 0)) continue;
      const s = (0.8 + rand() * 0.8) * (world.treeScale || 1);
      far.push({ x, y: y - 1, z, s, s2: s, rot: 0, col: treeCol(x, y, z) });
    }
    farTreeList = far;
    if (SW.FEAT.farTrees) instancedTiles(far, farGeo, mat, 1500, false);
  }

  /* ---------- World lifecycle ---------- */
  function disposeGroup(g) {
    if (SW.gfx) SW.gfx.forget(g);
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
    g.clear(); // (a cloud or a door that something still holds then keeps only itself in memory, not the whole map)
  }
  function setAtmosphere(w) {
    const haze = lin(w.haze);
    air.haze.copy(haze);
    air.fog = w.fog;
    air.shadows = air.low = 1;
    air.cloudLit.setRGB(1, 1, 1);
    air.cloudShade.setRGB(1, 1, 1);
    scene.fog.color.copy(haze);
    scene.fog.density = w.fog;
    scene.background = haze;
    renderer.toneMappingExposure = w.exposure;
    hemi.color.copy(lin(w.hemi[0]));
    hemi.groundColor.copy(lin(w.hemi[1]));
    hemi.intensity = w.hemi[2];
    sun.color.copy(lin(w.sunColor));
    sun.intensity = w.sunInt;
    sun.shadow.bias = SHADOW_BIAS;
    SUN_DIR.set(w.sun[0], w.sun[1], w.sun[2]).normalize();
    PAINT_SUN.copy(SUN_DIR);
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
  let lifts = []; // the worlds' lift functions: (P) -> m/s
  const modeHooks = [];

  function loadWorld(key) {
    startRenderer(); // (only the first world on a phone: see startRenderer)
    if (worldGroup) disposeGroup(worldGroup);
    puffSets.length = 0;
    if (world && world.undressGround) world.undressGround(); // (see dressed, below)
    world = SW.worlds[key];
    SW.cloudShade.clear();
    SW.birdMarks = null;
    worldGroup = new THREE.Group();
    scene.add(worldGroup);
    boxes = [];
    cableSegs = [];
    updaters = [];
    viewers = [];
    fillers = [() => paintMore()];
    lifts = [];
    SW.cloudAir.clear();
    modeHooks.length = 0;
    rand = U.makeRand(world.seed);
    canopyTop = null;
    if (world.rollSun) world.rollSun(); // a world with a real sun picks today's time of day before the sky, light and baked shadows are made
    setAtmosphere(world);
    startGrid(NEAR, world.near, world.height);
    while (!fillRow(NEAR));
    MID.known = null;
    if (world.mid)
      startGrid(MID, world.mid, (x, z) => {
        const v = gridSample(NEAR, x, z);
        return v === v ? v : world.height(x, z);
      });
    startGrid(FAR, world.far, (x, z) => {
      let v = gridSample(NEAR, x, z);
      if (v === v) return v;
      v = gridSample(MID, x, z);
      return v === v ? v : world.height(x, z);
    });
    buildTerrain(NEAR);
    if (tiles) tiles.dispose();
    // streamed tiles for the middle and far ground (terrain-tiles.js); MID and FAR are height caches for sampleH
    const lo = SW.cloudShade.add(new THREE.MeshLambertMaterial({ vertexColors: true, map: detailTex })),
      hi = SW.gfx ? SW.gfx.terrainMaterial('far') : null,
      dressed = m => (world.dressGround ? world.dressGround(m) : m); // (a world may add to the ground's look: world/worlds/dolomites-rock.js)
    tiles = SW.terrainTiles({
      THREE,
      world,
      group: worldGroup,
      camera,
      inner: [NEAR],
      tint: world.shadowTint,
      // (world.shadowsDrawn, 0..1: how much of the sun's shadow the world draws by itself)
      sunVis: world.shadowsDrawn
        ? (x, y, z) => {
            const own = world.shadowsDrawn(x, z);
            return own >= 1 ? 1 : lerp(sunVis(x, y, z), 1, own);
          }
        : sunVis,
      height: drawnH,
      color: (x, y, z, ny, c, cell) => {
        // solid forest gets the canopy's darker green, so the ground past the canopy's ~3 km reads as the same woods
        world.color(x, y, z, ny, c, cell);
        const cv = world.canopy ? world.canopy(x, z) : 0;
        if (cv > 0.3) c.multiplyScalar(lerp(1, world.canopyFarK || 0.62, U.smooth(0.3, 0.62, cv)));
        return c;
      },
      material: far => dressed(SW.ultra && SW.ultra.on ? SW.ultra.groundMaterial(far) : hi && SW.gfx.quality === 'high' ? hi : lo)
    });
    E.tiles = tiles;
    buildGates(world.gates());
    world.build(api);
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
    if (SW.ultra) SW.ultra.world();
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
    addCable,
    chalets,
    canvasTex,
    cloudTex,
    gridH,
    slopeAt,
    rand: () => rand(),
    onUpdate: fn => updaters.push(fn),
    onView: fn => viewers.push(fn), // (see completeView)
    onFill: fn => fillers.push(fn), // (see fillMore)
    addObstacle,
    setLift: fn => {
      lifts.push(fn);
    },
    addLift: fn => {
      lifts.push(fn);
    },
    sampleH,
    drawnH,
    footH,
    grassTex: () => detailTex, // the picture that the near grid wears, once every 16 m
    sunVis,
    setCanopy: fn => {
      canopyTop = fn;
    },
    camera,
    onMode: fn => {
      modeHooks.push(fn);
      fn(mode);
    },
    SUN_DIR
  };

  Object.defineProperty(E, 'renderer', { get: () => renderer });
  Object.assign(E, {
    startRenderer,
    sharpen,
    scene,
    camera,
    sun,
    hemi,
    showPuffs,
    hideTrees,
    // (without the trees that site edits took away, and the ones they draw themselves: those have no colour here)
    treeList: () => trees.filter(t => t.col && t.y > -1e6).concat(farTreeList),
    SUN_DIR,
    PAINT_SUN,
    air,
    SHADOW_BIAS,
    setAtmosphere,
    paintSky,
    skyObj,
    gradSky,
    puffSets,
    puffNear,
    canvasTex,
    loadWorld,
    setMode,
    gridH,
    groundAt: gridH,
    footH,
    boxClear,
    treeClear,
    cableClear,
    // vdt: time for the visual-only work (terrain tiles, tree LOD, the worlds' updaters: clouds, windsocks, birds, cloud shadows). At 5x / 10x the
    // main loop runs it once a frame with the whole frame's time, not once per sim step (smoother 10x); at 1x vdt = dt.
    update(dt, vdt = dt) {
      if (vdt > 0) {
        fillMore();
        if (tiles) tiles.update();
        updateTreeLod();
      }
      if (vdt > 0) {
        for (const fn of updaters) fn(vdt);
        if ((puffT += vdt) > 0.5) {
          puffT = 0;
          mergePuffs(scene);
        }
      }
    },
    // The game is paused: the world stands still, but the trees follow a new TREE DISTANCE at once. (updaters marked whilePaused: canopy.js)
    updatePaused() {
      updateTreeLod();
      for (const fn of updaters) if (fn.whilePaused) fn(0);
    },
    sampleH,
    sunVis,
    liftAt: cloudAir, // (what the clouds do to the air near and over cloud base: cloudAir below)
    cloudTurb
  });
  // Every lift at p added up (and softened where a world asks: Lookout, Henson's), before the cloud base cut.
  function liftRaw(p) {
    let L = 0;
    for (const fn of lifts) L += fn(p);
    const w = E.world;
    return w && w.liftCap ? w.liftCap(p, L) : L;
  } // (a world may soften the strongest lift: Lookout)
  /* The climb of the air at p, m/s, clouds included (worlds with a cloudBase). Up to SW.cloudAir.REACH under base it is the lift of the site
     alone, and some way lower also the weak lift under a built cloud. From there up src/world/cloud-air.js takes over: strong thermals pull on
     into a cloud that is building and go soft under any other, there is smooth lift upwind of a cloud
     on a windy day and sink round it, and the clear air over base is still. */
  function cloudAir(p) {
    const b = E.world && E.world.cloudBase;
    if (!b) return liftRaw(p);
    return SW.cloudAir.lift(p, b, p.y < b ? liftRaw(p) : 0, SW.liftDbg);
  }
  /* How rough the clouds make the air at p (added to the turbulence strength, src/sim/wind.js): very rough inside one, a little in the sink
     downwind of it; and just under base where a very strong core (over SW.CLOUD.strong, measured just under base) punches up into one that is
     building. */
  const _cq = new V3();
  function cloudTurb(p) {
    const b = E.world && E.world.cloudBase;
    if (!b || p.y < b - 250) return 0;
    const cloud = SW.cloudAir.rough(p, b);
    if (p.y > b + 40) return cloud;
    const raw = liftRaw(_cq.set(p.x, b - SW.CLOUD.fade, p.z)),
      core = U.smooth(SW.CLOUD.strong, SW.CLOUD.strong + 1.2, raw) * U.smooth(b - 250, b - 40, p.y) * U.smooth(b + 40, b - 20, p.y);
    return core > 0 ? Math.max(cloud, 3.2 * core * (1 - SW.cloudAir.softness(p, b))) : cloud;
  }
  // A live getter (Object.assign would copy only its value at startup).
  Object.defineProperty(E, 'mode', { get: () => mode });
  Object.defineProperty(E, 'worldGroup', { get: () => worldGroup });
  // For tools/make-site-cards.cjs and tests/tree-plan.cjs: a plan for the woods that were just planted, and whether they were planted by one.
  E.treePlan = () => ({ planned: scatter.planned, mark: scatter.mark, yes: writePlan(scatter.yes) });
  // Colour of the nearest near-terrain vertex (linear RGB, shading included), or null outside it.
  E.nearColor = (x, z, out) => {
    const G = NEAR;
    if (!G.cols) return null;
    const ix = Math.round((x - G.x0) / G.sx),
      iz = Math.round((z - G.z0) / G.sz);
    if (ix < 0 || iz < 0 || ix > G.gx || iz > G.gz) return null;
    const at = iz * (G.gx + 1) + ix,
      i = at * 3;
    paintPoint(at);
    out[0] = G.cols[i];
    out[1] = G.cols[i + 1];
    out[2] = G.cols[i + 2];
    return out;
  };
  E.slopeAt = (x, z) => slopeAt(x, z);

  /* A flight starts before all of its world is built: first comes what the camera looks at, and the rest in the next seconds, a few ms a frame (the near
     ground's colours, the tiles of the ground and of the woods, Lookout's cliffs). So that nobody ever sees a hole, this is called with the camera in its
     final place, right before each picture: whoever has parts left builds the ones in view at once (api.onView), and is asked for one more piece now and then
     (api.onFill: fn() makes one, and returns whether any are left). */
  const FILL_MS = 3; // a frame, for the rest. A piece can take longer: the next frames then pay it back.
  function fillMore() {
    fillCredit = Math.min(fillCredit + FILL_MS, FILL_MS);
    while (fillCredit > 0) {
      const t0 = performance.now();
      // one piece of the first that has any left, then the ground's tiles
      if (fillers.length) fillers[0]() || fillers.shift();
      else if (!tiles || !tiles.fill()) return;
      fillCredit -= performance.now() - t0;
    }
  }
  const view = new THREE.Frustum(),
    viewAt = new THREE.Matrix4();
  function look(cam) {
    cam.updateMatrixWorld();
    view.setFromProjectionMatrix(viewAt.multiplyMatrices(cam.projectionMatrix, viewAt.copy(cam.matrixWorld).invert()));
  }
  /* For a scene that knows its way: builds one missing piece of the ground that cam, a camera further along it, will see. Returns true when nothing is missing. */
  E.readyFor = cam => {
    if (!tiles) return true;
    look(cam);
    return tiles.readyFor(cam.position, view);
  };
  E.completeView = () => {
    if (!E.world) return;
    look(camera);
    paintMore(view);
    if (tiles) tiles.complete(view);
    for (const fn of viewers) fn(view);
  };
  /* A phone makes the renderer and the shaders of all that is there without a map (the glider, the pilot, the clouds) while the first map is on its way. The
     others follow before the first picture: prewarm() in render/crash-fx.js. */
  (SW.whileLoading = SW.whileLoading || []).push(() => {
    if (!SW.PHONE || renderer) return;
    startRenderer();
    renderer.compile(scene, camera);
  });

  /* ---------- For the level editor ----------
     What level-editor/ may read and change of the site that is loaded. The game itself never calls these. The editor reaches into the engine
     only through here, SW.xc.addTask (modes/xc.js), tiles.redo (terrain-tiles.js), SW.canopy (canopy.js) and reset() of a ridge lift
     (ridge-lift.js), so inside the engine anything can be renamed or rebuilt as long as these keep doing what they say.
     Test after a change here: npm run editor. */
  /* Live, not copies. near / mid / far: the height grids (h: heights, row by row; fillRow(grid) works out one more row of it). group: everything drawn. ground: the near ground's mesh.
     boxes, trees, cables: what you can hit; after a change to boxes call hashBoxes. treeTiles: the trees as drawn, see instancedTiles.
     Meshes with userData.sys (terrain, canopy) are redone by their own code, not moved by hand. */
  E.fillRow = fillRow;
  E.siteParts = () => ({
    near: NEAR,
    mid: MID,
    far: FAR,
    group: worldGroup,
    ground,
    gateGroup,
    tiles,
    boxes,
    hashBoxes,
    trees,
    treeTiles,
    treeH: TREE_H,
    addTree,
    // Take out the trees added after the first n.
    cutTrees(n) {
      for (let i = n; i < trees.length; i++) {
        const list = treeHash.get(treeKey(trees[i]));
        list.splice(list.indexOf(i), 1);
      }
      trees.length = n;
    },
    cables: cableSegs,
    shadeGround,
    // The site is changed and ready: Ultra, which made its own trees and grass when the site was built, makes them again.
    redress() {
      if (SW.ultra) SW.ultra.world();
    }
  });
  // Swap the race's gates for another list, or stand the same ones on changed ground (defs: as world.gates() returns them).
  E.setGates = defs => {
    if (gateGroup) disposeGates();
    let kept = 0;
    for (const b of boxes) if (!b.gate) boxes[kept++] = b;
    boxes.length = kept;
    buildGates(defs);
    hashBoxes();
    E.gates = gates;
  };
  function disposeGates() {
    worldGroup.remove(gateGroup);
    gateGroup.traverse(o => {
      if (o.geometry && o.geometry !== poleGeo && o.geometry !== panelGeo) o.geometry.dispose();
      if (o.material) o.material.dispose(); // (the pole's picture is shared: it stays)
    });
  }
})();
