/* Max graphics, the far country, part 3: showing it. Everything on the ground farther off than FROM m is drawn from a picture of the country from the
   air, which the graphics chip paints as you fly (country-photo.js paints it, country-land.js knows what the land is).

   The picture is a stack of LEVELS round the camera: texels of 1 m out to 2 km, of 2 m to 4 km, 8 m to 7 km, 16 m to 15 km, and one of the whole
   map (~50 m). Each is a torus: the place x lies at column (x / texel) mod n, so when the camera moves only the new edge is painted, in blocks
   of BLOCK texels, a few a frame. In all about 320 MB on the graphics card, given back when Max is switched off. The sun hardly moves in a flight,
   so its shadows are painted too, and the finished picture has its smaller copies (mipmaps) made by the graphics chip: far off, a texture lookup
   gives the true average of what is there. That is why nothing flickers at the horizon.
   In a Full day the sun does move. Whenever it is STEP degrees on from the sun in the picture, the whole picture is painted anew, A_DAY blocks a
   frame (moveSun). While the day is sped up the picture runs a few seconds behind.
   Over the paint go the things the world built: roads (meshes with userData.road), and round houses and trees their yards and shadows.

   How it shows: the ground (ground.js) and the sheet of treetops (forest.js) ask X.country to finish their shaders. Both look up the same picture at
   the same place, so the forest, the fields and the far ground have one colour at every height. Light on it: open sky + sun x how much sun is painted.
   To change: FROM (where the near ground hands over), LEVELS, the light in SHOW.
   Uses: render/ultra/core.js, textures.js (X.pass, X.draw), country-land.js, country-photo.js, country-yards.js, alps.js, max-terrain.js, world/engine-world.js, THREE.
   Used by: render/ultra/ground.js, render/ultra/forest.js. For tests: X.country.levels(), X.country.land, X.country.settle().
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine;
  const BLOCK = 128, // texels a side of a piece that is painted at once
    PIECE = 8, // blocks a side at most in one draw. A new flight paints 46 million texels: in one go that could keep a graphics card busy until Windows restarts its driver
    // Level by level: m a texel, texels a side, and which grid of the land it is painted from (country-land.js). Then the whole map.
    LEVELS = [
      { pix: 1, n: 4096, src: 0 },
      { pix: 2, n: 4096, src: 1 },
      { pix: 8, n: 2048, src: 1 },
      { pix: 16, n: 2048, src: 2 }
    ],
    MAP = 2048, // texels across the whole map
    FROM = [140, 300], // m: here the picture takes over from the near ground
    A_FRAME = 8, // blocks painted in a frame at most, in ordinary flight...
    A_DAY = 16, // ...and in a Full day, to follow the sun: all 2,700 blocks take about 3 s
    STEP = 1.5, // degrees: the painted sun of a Full day moves in steps this large
    LOWEST = Math.sin((8 * Math.PI) / 180), // and is never painted lower than 8 degrees, or shadows would have no end
    ROOM = 0.6, // a Full day is painted with this share of its sunlight, which leaves room for slopes that face a low sun
    READ_MS = 1.2, // ms a frame for reading the land where the browser has no time to spare
    EARLY = 1400, // m: so far round the camera the second level is there before a picture is drawn after a jump
    FIRST = 128, // blocks painted in each frame before that picture (prepare): some 8 frames, 2 million texels each
    AFTER = 48, // and in each frame after it until all is there; in the high mountains (alps.js) also later on, when something new has been read
    AT_ONCE = [1024, 1e9], // without prepare() (tests, tools): in the high mountains and elsewhere, at the jump
    PATIENCE = 40, // frames: while land is being read, the picture is painted again from it this often
    JUMP = 1500, // m: farther than this from one frame to the next is a new flight: the picture is painted anew
    JUMP_MS = 900; // ms: then this long for reading the land at once
  const WHOLE = LEVELS.length, // the number of the whole map's level
    land = X.countryLand,
    yards = X.countryYards,
    photo = X.countryPhoto;
  const mod = (a, n) => ((a % n) + n) % n;

  /* ---------- Painting ---------- */
  let levels = null, // [{ pix, w, h, t: render target, have: block in the torus -> { i, j, src, sun }, whole }]
    paint = null, // the base material, for the kind of day it is
    over = null, // [{ scene, mesh, upTo }]: what is laid over it, on levels with texels up to upTo m
    lastX = 1e9,
    lastZ = 1e9,
    fresh = true, // there may be something to paint
    behind = false, // after a jump: levels are still being painted, and the coarser ones stand in for them (uPSoft)
    kept = false, // the next jump is only a new coat of paint: what is there may be seen until it is done
    stopped = -1, // the level at which fill() ran out of blocks, or -1...
    reached = 0, // ...and how far from the camera it had come there (m)
    waited = 0; // frames with new land that is not in the picture yet
  const U = {
    uOff: { value: new THREE.Vector2() },
    uPix: { value: 1 },
    uTo: { value: new THREE.Vector2(1, 1) }, // texels of the target
    tLand: { value: null },
    tOwn: { value: null },
    uAt: { value: null },
    uLandN: { value: null },
    uCell: { value: 8 },
    tSun: { value: null },
    tForm: { value: null },
    uMap: { value: new THREE.Vector4(0, 0, 1, 1) },
    uKnown: { value: new THREE.Vector4() },
    uTrue: X.maxGround.trueColours,
    tGround: { value: null },
    tHard: { value: null },
    tPine: { value: null },
    ...yards.U,
    uSun: { value: new THREE.Vector3() }, // the painted sun (moveSun)
    uDay: { value: new THREE.Vector2() } // (country-photo.js)
  };
  Object.assign(U, X.alps.U);
  const source = () => (X.alps.on() ? X.alps.paint(photo.PAINT) : photo.PAINT); // (high mountains have a paint of their own: alps.js)
  const flat = new THREE.Camera();
  function target(w, h) {
    const t = new THREE.WebGLRenderTarget(w, h, {
      wrapS: w === h ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
      wrapT: w === h ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
      depthBuffer: false
    });
    t.texture.internalFormat = 'SRGB8_ALPHA8'; // (dark colours get finer steps; the chip turns it back into linear light)
    t.texture.anisotropy = 16;
    t.scissorTest = true;
    return t;
  }
  function makeLevels() {
    const map = land.relief().map,
      h = Math.round((MAP * map.w) / map.z);
    levels = LEVELS.map(({ pix, n, src }) => ({ pix, w: n, h: n, src, t: target(n, n), have: new Map() }));
    levels.push({ pix: map.z / MAP, w: MAP, h, src: land.WHOLE, t: target(MAP, h), have: new Map(), whole: map });
    levels.forEach((l, k) => (SHOWN['tP' + k].value = l.t.texture));
    SHOWN.uPMap.value.copy(map);
  }
  // Paint blocks [{ x, y, i, j, src }] of a level: x, y their place in the target, i, j their place on the map, src the grid of the land to use.
  // finish: these are the last for now, so make the smaller copies of the picture too.
  function paintBlocks(l, blocks, finish) {
    // Neighbours that lie side by side on the map too are painted as one piece
    const rects = [],
      left = new Map(blocks.map(b => [b.x + ',' + b.y, b]));
    const fits = (b, a, dx, dy) => b && b.i - a.i === dx && b.j - a.j === dy && b.src === a.src;
    for (const a of blocks) {
      if (!left.has(a.x + ',' + a.y)) continue;
      let w = 1,
        h = 1;
      while (w < PIECE && fits(left.get(a.x + w + ',' + a.y), a, w, 0)) w++;
      grow: while (h < PIECE) {
        for (let k = 0; k < w; k++) if (!fits(left.get(a.x + k + ',' + (a.y + h)), a, k, h)) break grow;
        h++;
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) left.delete(a.x + x + ',' + (a.y + y));
      rects.push({ a, w, h });
    }
    const R = E.renderer,
      auto = R.autoClear,
      tex = l.t.texture;
    R.autoClear = false;
    U.uPix.value = l.pix;
    U.uTo.value.set(l.w, l.h);
    rects.forEach(({ a, w, h }, n) => {
      const g = land.grid(a.src);
      U.tLand.value = g.land;
      U.tOwn.value = g.own;
      U.uAt.value = g.at;
      U.uLandN.value = g.size;
      U.uCell.value = g.cell;
      if (l.whole) U.uOff.value.set(l.whole.x, l.whole.y);
      else U.uOff.value.set((a.i - a.x) * BLOCK * l.pix, (a.j - a.y) * BLOCK * l.pix);
      l.t.scissor.set(a.x * BLOCK, a.y * BLOCK, w * BLOCK, h * BLOCK);
      const scenes = over.filter(o => l.pix <= o.upTo),
        last = finish && n === rects.length - 1;
      tex.generateMipmaps = last && !scenes.length;
      X.draw(paint, l.t);
      scenes.forEach((o, k) => {
        tex.generateMipmaps = last && k === scenes.length - 1; // (the smaller copies, once, at the end)
        R.render(o.scene, flat);
      });
      R.getContext().flush(); // (each piece is a job of its own for the graphics card)
    });
    R.autoClear = auto;
  }
  // The land's grid to paint a block from: the level's own, or a coarser one while that is not read yet.
  function sourceFor(l, i, j) {
    const s = BLOCK * l.pix,
      m = 70;
    for (let k = l.src; k < land.WHOLE; k++) if (land.ready(k, i * s - m, j * s - m, (i + 1) * s + m, (j + 1) * s + m)) return k;
    return land.WHOLE;
  }
  // Reading the land takes some seconds in all: it is done in the time the browser has left between two frames, or READ_MS a frame at worst.
  let asked = false,
    news = false; // land that is not in the picture yet
  function readSoon(x, z) {
    if (asked || land.still(x, z)) return;
    if (!window.requestIdleCallback) {
      news = land.update(x, z, READ_MS) || news;
      return;
    }
    asked = true;
    requestIdleCallback(
      left => {
        asked = false;
        if (levels) news = land.update(x, z, left.didTimeout ? READ_MS : Math.min(8, left.timeRemaining() - 1)) || news;
      },
      { timeout: 60 }
    );
  }
  /* The painted sun. n: its number, so that each block knows which one it was painted with; day: it is that of an hour (a Full day, or the training
     hills' morning; render/day-light.js); late: some blocks still have
     the one before. */
  const sun = { n: 0, day: false, late: false },
    next = new THREE.Vector3();
  const otherDay = () => !sun.n || !!SW.dayLight.now !== sun.day; // the light of an hour has come or gone
  // Moves it on when it is time. Returns true when the light of an hour has come or gone.
  function moveSun() {
    const day = !!SW.dayLight.now,
      now = U.uSun.value,
      other = otherDay();
    if (!other && (!day || sun.late)) return false;
    next.copy(day ? E.SUN_DIR : E.PAINT_SUN);
    if (day) next.setY(Math.max(next.y, LOWEST)).normalize();
    if (!other && next.angleTo(now) < (STEP * Math.PI) / 180) return false;
    if (day !== sun.day) {
      if (paint) paint.dispose();
      paint = X.pass((day ? '#define DAY\n' : '') + source(), U);
    }
    now.copy(next);
    photo.light(now, day);
    U.uDay.value.set(E.PAINT_SUN.y, ROOM);
    SHOWN.uPRoom.value.set(day ? ROOM : 1, day ? 1 / ROOM : 1);
    sun.n++;
    sun.day = day;
    sun.late = true;
    return other;
  }
  /* Paints what is needed round (x, z), `room` blocks at most, and returns how many it could still paint (less than 0: there is more to do).
     Coarse levels first. jump: make the smaller copies of a level even when it is not done, so that it can be seen from afar already.
     again: the blocks with an old sun; otherwise those that are not there yet, or were painted from coarser land than there is now. */
  function fill(x, z, room, again, jump) {
    let left = room;
    stopped = -1;
    for (let k = levels.length - 1; k >= 0; k--) {
      const l = levels[k],
        list = [],
        nx = Math.ceil(l.w / BLOCK),
        ny = Math.ceil(l.h / BLOCK),
        s = BLOCK * l.pix,
        i0 = l.whole ? 0 : Math.round(x / s) - nx / 2,
        j0 = l.whole ? 0 : Math.round(z / s) - ny / 2;
      for (let j = j0; j < j0 + ny; j++)
        for (let i = i0; i < i0 + nx; i++) {
          const bx = mod(i, nx),
            by = mod(j, ny),
            had = l.have.get(by * nx + bx),
            same = had && had.i === i && had.j === j;
          if (again ? !same || had.sun === sun.n : same && had.src === l.src) continue;
          const src = again ? had.src : sourceFor(l, i, j);
          if (!again && same && had.src === src) continue;
          // (nearest first, in groups of 4 x 2 that are painted in one go)
          const gi = Math.floor(i / 4),
            gj = Math.floor(j / 2),
            far = Math.hypot((gi * 4 + 2) * s - x, (gj * 2 + 1) * s - z) + mod(gi * 7 + gj, 97) * 1e-3;
          list.push({ x: bx, y: by, i, j, src, d: far + (same ? 1e6 : 0) });
        }
      if (!list.length) continue;
      const all = list.length <= left;
      if (!all) {
        list.sort((a, b) => a.d - b.d);
        list.length = Math.max(0, left);
        left = -1;
        stopped = k;
        reached = list.length ? list[list.length - 1].d : 0;
        if (!list.length) return left;
      } else left -= list.length;
      paintBlocks(l, list, all || jump);
      for (const b of list) l.have.set(b.y * nx + b.x, { i: b.i, j: b.j, src: b.src, sun: sun.n });
      if (!all) return left;
    }
    return left;
  }
  // first: the blocks to paint before the first picture after a jump (prepare); left out: paint what is needed all at once
  let begun = false; // such a picture is being prepared
  function update(x, z, first) {
    yards.follow(x, z); // (first: the paint reads it)
    const jump = moveSun() || Math.hypot(x - lastX, z - lastZ) > JUMP;
    if (jump) land.update(x, z, JUMP_MS);
    else readSoon(x, z);
    if (news) waited++;
    lastX = x;
    lastZ = z;
    const moved = levels.map(l => {
      const s = BLOCK * l.pix,
        key = l.whole ? 'all' : Math.round(x / s) + ',' + Math.round(z / s),
        is = l.key !== key;
      l.key = key;
      return is;
    });
    if (jump || waited > PATIENCE || (news && land.done())) {
      fresh = true;
      news = false;
      waited = 0;
    }
    if (!fresh && !moved.some(Boolean) && !sun.late) return;
    const alps = X.alps.on(); // (its paint is heavier: spread over the frames)
    const start = jump && !kept;
    let left = first || (start ? AT_ONCE[alps ? 0 : 1] : behind || jump || (alps && fresh) ? AFTER : sun.late ? A_DAY : A_FRAME);
    if (fresh || moved.some(Boolean)) {
      fresh = (left = fill(x, z, left, false, jump || !!first)) < 0;
      if (start) behind = true;
      behind = behind && fresh;
      kept = false;
      SHOWN.uPSoft.value = behind ? Math.min(stopped + 1, 2) : 0;
    }
    if (sun.late && left > 0) sun.late = fill(x, z, left, true) < 0;
    E.renderer.setRenderTarget(null);
  }
  /* Before the first picture after a jump: paints a part of what it needs, and returns true while there is more. Then the levels from the third on are
     whole, and the second is there as far as EARLY (the shaders keep to that: uPSoft). The rest follows while you fly (behind). */
  const ENOUGH = EARLY * 1.5 + 600; // m: the corner of that square, and half a group of blocks (fill)
  function prepare(x, z) {
    if (!begun && (kept || (!otherDay() && Math.hypot(x - lastX, z - lastZ) <= JUMP))) return false;
    update(x, z, FIRST);
    begun = fresh && !(stopped === 0 || (stopped === 1 && reached > ENOUGH));
    return begun;
  }

  /* ---------- What the world built, from above ---------- */
  const PLACE = `uniform vec2 uOff; uniform float uPix; uniform vec2 uTo;
vec4 onMap(vec2 p) { return vec4((p - uOff) / (uPix * uTo) * 2.0 - 1.0, 0.0, 1.0); }
`;
  const cover = `uniform float uPix;
float cover(float d, float hw) { float a = max(uPix * 0.5, 0.35); return min(hw, a) / a * (1.0 - smoothstep(max(hw, a) - a, max(hw, a) + a, d)); }
`;
  const overlay = (geo, vertexShader, fragmentShader, blend, upTo) => {
    const m = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms: U,
        vertexShader: PLACE + vertexShader,
        fragmentShader: cover + fragmentShader,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: THREE.CustomBlending,
        ...blend
      })
    );
    m.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(m);
    scene.autoUpdate = false;
    return { scene, upTo, mesh: m };
  };
  // Colour goes over what is there; how much sun it gets stays. And: only the darker of two shadows counts.
  const LAY = {
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor
    },
    WET = { ...LAY, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }, // (1 = water: country-photo.js)
    SHADE = {
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
      blendEquation: THREE.AddEquation,
      blendEquationAlpha: THREE.MinEquation
    };
  // The strips that lie on the ground: key 'road' or 'stream' in a mesh's userData is their width (m). frag, blend: as in overlay.
  function strips(key, frag, blend) {
    const pos = [],
      side = [],
      col = [],
      idx = [];
    E.worldGroup.traverse(o => {
      const w = o.userData[key];
      if (!w || w < 2.6) return; // (the pale strip down the middle of the motorway: ROAD draws a median)
      const p = o.geometry.attributes.position,
        c = o.material.color;
      let along = 0;
      for (let i = 0; i + 1 < p.count; i += 2) {
        const ax = p.getX(i),
          az = p.getZ(i),
          bx = p.getX(i + 1),
          bz = p.getZ(i + 1),
          mx = (ax + bx) / 2,
          mz = (az + bz) / 2,
          l = Math.hypot(bx - ax, bz - az) || 1,
          at = pos.length / 3;
        if (i) along += Math.hypot(mx - (p.getX(i - 2) + p.getX(i - 1)) / 2, mz - (p.getZ(i - 2) + p.getZ(i - 1)) / 2);
        for (const s of [-1, 1]) {
          pos.push(mx, mz, along);
          side.push((s * (bx - ax)) / l, (s * (bz - az)) / l, s, w);
          col.push(c.r, c.g, c.b);
        }
        if (i) idx.push(at - 2, at, at - 1, at - 1, at, at + 1);
      }
    });
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('side', new THREE.Float32BufferAttribute(side, 4));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    return overlay(
      g,
      `attribute vec4 side; attribute vec3 tint; varying vec3 vR; varying vec3 vTint; varying vec2 vP; varying vec2 vS;
void main() { float h = side.w * 0.5 + 5.0 + uPix; vec2 p = position.xy + side.xy * h; vS = side.xy * side.z; vR = vec3(side.z * h, position.z, side.w); vTint = tint; vP = p; gl_Position = onMap(p); }`,
      `varying vec3 vR; varying vec3 vTint; varying vec2 vP; varying vec2 vS; uniform sampler2D tLand; uniform sampler2D tGround; uniform vec4 uAt;
` + frag,
      blend,
      1e9
    );
  }
  const STREAM = `void main() { float c = cover(abs(vR.x), vR.z * 0.5), b = cover(abs(vR.x), vR.z * 0.5 + 2.5);
  gl_FragColor = vec4(mix(vec3(0.09, 0.08, 0.05), vec3(0.018, 0.025, 0.017), c), max(c, b * 0.5)); }`,
    ROAD = `void main() { float x = abs(vR.x), h = vR.z * 0.5; bool big = vR.z > 20.0;
  vec2 s = normalize(vS) * (h + 20.0); // lane, below: 1 where there are trees on both sides
  float wood = 0.0; for (int i = 0; i < 4; i++) wood += 0.25 * texture2D(tLand, (vP + 14.0 * vec2(i < 2 ? 1.0 : -1.0, i % 2 < 1 ? 1.0 : -1.0)) * uAt.xy + uAt.zw).r; // (over a wide patch, or a road in the woods breaks up into pieces)
  wood = smoothstep(0.4, 0.95, wood); float r = cover(x, h),
    lane = smoothstep(0.3, 0.6, min(texture2D(tLand, (vP + s) * uAt.xy + uAt.zw).r, texture2D(tLand, (vP - s) * uAt.xy + uAt.zw).r)), v = cover(x, h + (big ? 3.5 : 2.4));
  if (!big) v = max(r, v * (1.0 - 0.7 * lane));
  bool paved = vTint.r < vTint.b * 1.25;
  vec3 c = big ? vec3(0.21, 0.208, 0.203) : paved ? vec3(0.138, 0.137, 0.136) : vec3(0.235, 0.195, 0.145), grass = vec3(0.092, 0.108, 0.043);
  float line = big ? cover(abs(x - h + 0.9), 0.1) + cover(abs(x - 4.3), 0.1) + cover(abs(x - 7.7), 0.09) * step(0.7, fract(vR.y / 12.2)) : paved ? cover(abs(x - h + 0.45), 0.07) + cover(abs(x), 0.1) : 0.0;
  if (paved) c *= 0.93 + 0.12 * cover(abs(abs(x - (big ? 6.0 : 0.0)) - 0.95), 0.4); else c = mix(c, grass, cover(x, 0.35) * 0.6); // wheel tracks
  c = mix(c, vec3(0.5, 0.49, 0.44), clamp(line, 0.0, 1.0)); if (big) c = mix(c, grass, cover(x, 2.6)); // the grass down the middle of a motorway
  if (!big) c *= 1.0 - 0.35 * lane;
  float a = max(r, v * 0.75) * (1.0 - wood * 0.72); gl_FragColor = vec4(mix(grass, c, r / max(max(r, v * 0.75), 1e-3)), a); }`;
  // Houses and other buildings, with their yards (country-yards.js knows them)
  function buildings() {
    const at = [],
      size = [],
      room = [],
      tint = [],
      c = [0, 0, 0];
    for (const b of X.alps.on() ? [] : yards.list()) {
      // (in the high mountains the air photo has the roofs)
      at.push(b.x, b.z, b.c, b.s);
      size.push(b.hw, b.hd, Math.min(Math.max(2, b.top), 14));
      room.push(b.room);
      if (b.kind === 'chicken house') c.fill(0.36);
      else X.countryBuilt.roofAt(b.x, b.z, b.hw / 0.62, c);
      tint.push(...c);
    }
    if (!at.length) return [];
    const make = (positions, index) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setIndex(index);
      g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
      g.setAttribute('size', new THREE.InstancedBufferAttribute(new Float32Array(size), 3));
      g.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(tint), 3));
      g.setAttribute('room', new THREE.InstancedBufferAttribute(new Float32Array(room), 1));
      return g;
    };
    const cube = [];
    for (const y of [0, 1]) for (const z of [-1, 1]) for (const x of [-1, 1]) cube.push(x, y, z);
    const head = `attribute vec4 at; attribute vec3 size; vec2 turn(vec2 q) { return vec2(q.x * at.z + q.y * at.w, q.y * at.z - q.x * at.w) + at.xy; }
`;
    const all = [
      overlay(
        make([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], [0, 1, 2, 0, 2, 3]),
        head +
          `attribute float room; varying vec2 vQ; varying vec2 vS; varying vec2 vP; varying float vK; varying float vR;
void main() { vec2 s = size.xy + max(room + 6.0, 15.0); vQ = position.xz * s; vS = size.xy; vR = room; vP = turn(vQ); vK = fract(at.x * 0.317 + at.y * 0.171); gl_Position = onMap(vP); }`,
        yards.GLSL +
          `varying vec2 vQ; varying vec2 vS; varying vec2 vP; varying float vK; varying float vR; uniform sampler2D tGround; uniform sampler2D tLand; uniform vec4 uAt;
void main() { vec2 d = abs(vQ) - vS; float o = length(max(d, 0.0)), n = texture2D(tGround, vP / 61.0).a, lawn = 1.0 - smoothstep(5.0, 12.0, o + 9.0 * (n - 0.5));
  float wood = smoothstep(0.45, 0.8, texture2D(tLand, vP * uAt.xy + uAt.zw).r); // in the woods the lawn ends where the trees begin
  wood *= uPix < 3.0 ? 1.0 - smoothstep(0.5, 0.62, swYard(vP)) : 0.2 + 0.8 * smoothstep(vR - 3.0, vR + 3.0, o);
  float dirt = cover(abs(vQ.x - (vK - 0.5) * 6.0), 1.6) * step(0.0, vQ.y) * 0.75, bush = (1.0 - smoothstep(1.0, 2.6, o)) * smoothstep(0.4, 0.6, texture2D(tGround, vP.yx / 23.0).a); // the drive; shrubs along the walls
  vec3 c = mix(mix(vec3(0.062, 0.098, 0.03), vec3(0.11, 0.115, 0.048), vK), vK < 0.55 ? vec3(0.2, 0.165, 0.12) : vec3(0.16, 0.158, 0.15), dirt); c = mix(c, vec3(0.036, 0.052, 0.022), bush);
  gl_FragColor = vec4(c * (0.85 + 0.3 * n), max(lawn * 0.8, dirt * lawn) * (1.0 - wood)); }`,
        LAY,
        8
      ),
      overlay(
        make(cube, [0, 1, 3, 0, 3, 2, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 3, 7, 1, 7, 5]),
        head +
          `uniform vec3 uSun; void main() { gl_Position = onMap(turn(position.xz * size.xy) - uSun.xz / max(uSun.y, 0.2) * size.z * position.y); }`,
        `void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.05); }`,
        SHADE,
        4
      ),
      // the roof itself, a little larger than a texel at least and then paler: far off, a house is not drawn any more
      overlay(
        make([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], [0, 1, 2, 0, 2, 3]),
        head +
          `attribute vec3 tint; varying vec2 vQ; varying vec2 vS; varying vec3 vTint;
void main() { vec2 s = size.xy + uPix; vQ = position.xz * s; vS = size.xy; vTint = tint; gl_Position = onMap(turn(vQ)); }`,
        `varying vec2 vQ; varying vec2 vS; varying vec3 vTint; void main() { vec2 d = abs(vQ); gl_FragColor = vec4(vTint, cover(d.x, vS.x) * cover(d.y, vS.y)); }`,
        LAY,
        40
      )
    ];
    return X.alps.on() ? all.slice(1) : all; // (there the photos have the gardens and the ways)
  }
  // Single trees: the shadow each throws
  function trees() {
    const at = [],
      size = [];
    for (const t of E.treeList()) {
      at.push(t.x, t.z, 0);
      size.push(2.9 * t.s, 15 * t.s2);
    }
    if (!at.length) return null;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 3));
    g.setAttribute('size', new THREE.InstancedBufferAttribute(new Float32Array(size), 2));
    return overlay(
      g,
      `attribute vec3 at; attribute vec2 size; uniform vec3 uSun; varying vec3 vQ;
void main() { vec2 s = uSun.xz / max(uSun.y, 0.2) * size.y, d = normalize(s + 1e-5), c = vec2(-d.y, d.x); float r = size.x + uPix, l = length(s) * 0.36; // (from the middle of the crown down to its foot)
  vec2 q = position.xz * vec2(l + r, r); vQ = vec3(q, l); gl_Position = onMap(at.xy - s * 0.62 + d * q.x + c * q.y); }`,
      `varying vec3 vQ; void main() { float d = length(vec2(max(abs(vQ.x) - vQ.z, 0.0), vQ.y)); gl_FragColor = vec4(0.0, 0.0, 0.0, mix(1.0, 0.09, 1.0 - smoothstep(1.2, 3.4, d))); }`,
      SHADE,
      2
    );
  }

  /* ---------- Showing it ---------- */
  const SHOWN = {
    uPAt: { value: new THREE.Vector2() },
    uPSoft: { value: 0 }, // how many of the finest levels are not painted yet after a jump, 0 to 2: the next coarser one is shown there
    uPMap: { value: new THREE.Vector4(0, 0, 1, 1) },
    uPRoom: { value: new THREE.Vector2(1, 1) } // the share of the sunlight that is in the picture (ROOM in a Full day), and 1 / that
  };
  for (let k = 0; k <= WHOLE; k++) SHOWN['tP' + k] = { value: null };
  const REACHES = LEVELS.map(l => l.pix * (l.n / 2 - BLOCK / 2 - 30)); // m from the camera that each level is good for
  // swPhoto(p, px, py): the picture at the place p (m); px, py: its change from pixel to pixel. swLit: its colour in the light of the day; v: toward
  // the eye. Looking away from the sun you see the sunny side of every crown, toward it the shady one; water mirrors the sky and glints.
  const fixed = v => v.toFixed(1),
    look = (k, { pix, n }) => `textureGrad(tP${k}, p / ${fixed(n * pix)}, px / ${fixed(n * pix)}, py / ${fixed(n * pix)})`;
  const PICTURE = `${LEVELS.map((l, k) => `uniform sampler2D tP${k};`).join(' ')} uniform sampler2D tP${WHOLE}; uniform vec2 uPAt; uniform float uPSoft; uniform vec4 uPMap;
vec4 swLevel(int k, vec2 p, vec2 px, vec2 py) {
${LEVELS.map((l, k) => `  if (k == ${k}) return ${look(k, l)};`).join('\n')}
  return textureGrad(tP${WHOLE}, (p - uPMap.xy) / uPMap.zw, px / uPMap.zw, py / uPMap.zw); }
vec4 swPhoto(vec2 p, vec2 px, vec2 py) {
  vec2 e = abs(p - uPAt); float d = max(e.x, e.y), r = 1e9; int k = ${WHOLE};
${REACHES.map((r, k) => `  ${k ? 'else ' : ''}if (d < ${fixed(r)}${k < 2 ? ` && uPSoft < ${k}.5` : ''}) { k = ${k}; r = ${fixed(r)}; }`).join('\n')}
  vec4 c = swLevel(k, p, px, py); float t = smoothstep(0.86, 1.0, d / r); if (t > 0.0) c = mix(c, swLevel(k + 1, p, px, py), t); return c; }
`;
  /* The same for the ground close by, from the two finest levels alone: a shader can read 16 textures at most, and that one has many of its own.
     They reach to 3.9 km; the near grid is drawn with the far ground's material from farther off (nearGrid). */
  const PICTURE_NEAR = `uniform sampler2D tP0; uniform sampler2D tP1; uniform vec2 uPAt; uniform float uPSoft;
vec4 swPhoto(vec2 p, vec2 px, vec2 py) {
  vec2 e = p - uPAt; float t = smoothstep(0.86, 1.0, max(abs(e.x), abs(e.y)) / ${fixed(REACHES[0])}); vec4 c = vec4(0.0); if (uPSoft > 0.5) t = 1.0;
  if (t < 1.0) c = ${look(0, LEVELS[0])}; if (t == 0.0) return c;
  float r = uPSoft > 1.5 ? ${fixed(EARLY)} : ${fixed(REACHES[1])}; p = uPAt + clamp(e, -r, r); return mix(c, ${look(1, LEVELS[1])}, t); }
`;
  const SHOW = `uniform vec4 uSunK; uniform vec2 uPRoom;
vec3 swLit(vec4 ph, vec3 v, vec3 sunC, vec3 skyC, out vec3 sky) { // sky: the part of it that is not the sun's
  float s = min(ph.a / 0.88, 1.0) * uPRoom.y, wet = smoothstep(0.9, 0.98, ph.a), mu = dot(v, uSunD);
  s = pow(s, mix(1.28, 0.8, 0.5 + 0.5 * mu));
  vec3 c = ph.rgb * (skyC + sunC * s); sky = ph.rgb * skyC;
  if (wet > 0.0) { vec3 r = reflect(-v, vec3(0.0, 1.0, 0.0)); float f = 0.02 + 0.98 * pow(1.0 - clamp(v.y, 0.0, 1.0), 5.0), g = max(dot(r, uSunD), 0.0);
    vec3 m = swSky(normalize(vec3(r.x, max(r.y, 0.03), r.z))) * f; c = mix(c, ph.rgb * (skyC + sunC * 0.9) * (1.0 - f) + m + sunC * (1.6 * pow(g, 900.0) + 0.16 * pow(g, 60.0)) * (0.2 + 0.8 * f), wet); sky = mix(sky, sky * (1.0 - f) + m, wet); }
  return c; }
`;
  /* The sheet of treetops is a smooth skin over the crowns, and seen at a low angle a flat picture on it smears. Up to RELIEF[1] m away the sight
     line is followed down among the crowns, whose height is how much sun the picture has there: near crowns hide the gaps behind them.
     top: how high among them it ended, 0..1. */
  // The side of a wood, as seen from low down: along: the place across the sight line (m)
  const SIDE = `vec4 swTrunks(vec3 at, float along) { vec2 e = vec2(distance(at, cameraPosition) * 0.0013, 0.0) / 1024.0;
  vec4 t = textureGrad(tCrown, vec2(along, at.y * 1.4) / 1024.0, e, e.yx); return vec4(vec3(0.042, 0.064, 0.024) * (0.5 + 0.75 * t.b), (0.12 + 0.95 * min(0.7, t.r)) * uPRoom.x); }
`;
  const RELIEF = [1300, 2300], // m: full relief, none
    AMONG = `uniform sampler2D tCrown;
vec4 swAmong(vec3 at, vec3 n, out float top) {
  top = 1.0; vec2 p = at.xz, px = dFdx(p), py = dFdy(p); vec3 v = at - cameraPosition; float far = length(v); v /= far;
  float k = 1.0 - smoothstep(${RELIEF[0].toFixed(1)}, ${RELIEF[1].toFixed(1)}, far), s = dot(-v, n), low = 1.0 - smoothstep(0.3, 0.62, s); k *= low;
  if (k <= 0.0) return swPhoto(p, px, py);
  vec2 d = normalize(v.xz); float e = max(length(px), length(py)), one = far * 0.0013; // one: a pixel's width there (m)
  vec2 gx = vec2(-d.y, d.x) * max(one, min(length(px), length(py))), gy = d * mix(e, min(e, one * 2.2), k);
  float reach = min(36.0, 10.0 * sqrt(1.0 - s * s) / max(s, 0.05)) * k, h = 1.0, // (as far as the line goes while it sinks 10 m, the depth of the crowns)
    t, over = 0.08; vec2 q = p; vec4 c = vec4(0.0), last;
  for (int i = 0; i < 12; i++) { h = 1.0 - (float(i) + 0.5) / 12.0; last = c; q = p + d * reach * (0.7 - h); c = swPhoto(q, gx, gy); t = smoothstep(0.0, 0.6, c.a * uPRoom.y);
    if (t >= h) { // hit, somewhere between the last step (over: how far that one was above the crowns) and this one
      float w = over / max(over + t - h, 1e-3); if (i > 0) c = mix(last, c, w); h += (1.0 - w) / 12.0; q = p + d * reach * (0.7 - h); break; }
    over = h - t; }
  top = h;
  float f = k * (1.0 - smoothstep(750.0, 1400.0, far)) * smoothstep(0.085, 0.055, c.g) * step(c.a, 0.9); // the sprays of leaves on a crown, finer than the picture's texels
  if (f > 0.0) { // on top of a crown laid flat, on its side standing up (a picture from above has nothing to say about sides)
    vec2 g = vec2(one, 0.0) / 1024.0, u = q / 1024.0, s = vec2(d.x * d.x > 0.5 ? q.y : q.x, at.y + h * 9.0) / 1024.0;
    float a = textureGrad(tCrown, u, gx / 1024.0, gy / 1024.0).r, b = textureLod(tCrown, u, 2.6).r, m = clamp((a + 0.05) / (b + 0.05), 0.3, 2.0),
      n1 = clamp((textureGrad(tCrown, s, g, g.yx).r + 0.05) / (textureLod(tCrown, s, 2.3).r + 0.05), 0.35, 1.9);
    m = mix(m, n1, 0.65 * low); c.a = min(c.a * mix(1.0, m, 0.75 * f), 0.88); c.rgb *= mix(1.0, m, 0.35 * f); }
  return c; }
`;
  /* Where a yard lies in the woods (country-yards.js) the sheet of treetops is cut open. From where the sight line meets the sheet it is followed
     down to the ground, DEEP m lower: over nothing but yard the sheet is not there (what stands in the yard is drawn by itself); where it runs into
     the trees round the yard you see their side. swWall: how far down that is, 0..1 (0: this is the top of the wood); swWallAt: the place. */
  const DEEP = 10, // m
    LOOK_DOWN = `  float swWall = 0.0; vec3 swWallAt = vGPos; vec3 swEye = normalize(vGPos - cameraPosition);
  if (swNear < 0.5 && swEye.y < -0.14 && swYard(vGPos.xz) > 0.5) { vec2 go = swEye.xz / -swEye.y; // (lower than 8 degrees you see over a yard, not into it)
    for (int i = 1; i <= 6; i++) { float t = float(i) / 6.0; vec2 q = vGPos.xz + go * t * ${DEEP.toFixed(1)}; if (swYard(q) < 0.5) { swWall = t; swWallAt = vec3(q.x, vGPos.y - t * ${DEEP.toFixed(1)}, q.y); break; } }
    if (swWall == 0.0) discard; }
`;
  /* The sheet ends in a smooth line where a wooded hill stands against what is behind it. Within CREST m of that line the gaps between the crowns
     are cut out of it. How far the line is follows from how fast the sheet turns away from the eye (swTurn: its slope toward you, 0 at the line). */
  const CREST = 5, // m
    ABOVE = `  float swTurn = dot(-swEye, normalize(vWoodN)), swLine = max(swTurn, 0.0) * distance(vGPos, cameraPosition) * length(dFdx(swEye)) / max(2.0 * length(vec2(dFdx(swTurn), dFdy(swTurn))), 1e-6);
`,
    CUT = `  if (swTurn < 0.3 && swNear < 0.5 && swWall == 0.0 && swC.g < 0.075 && swLine < (1.0 - swTop) * ${CREST.toFixed(1)} * (1.0 - smoothstep(${RELIEF[0].toFixed(1)}, ${RELIEF[1].toFixed(1)}, distance(vGPos, cameraPosition)))) discard;
`;
  const CROWN = { value: null };
  const OUT = /vec3 outgoingLight = [^;]+;/, // three.js: all light together
    DAY = `vec3 swSunC = vec3(0.0), swSkyC = ambientLightColor;
#if NUM_DIR_LIGHTS > 0
  swSunC = directionalLights[0].color * uSunK.w * swHill(); // (the picture has what the midday sun gives level land: a lower one gives it less, and a hill can hide it: render/hill-shade.js)
#endif
#if NUM_HEMI_LIGHTS > 0
  swSkyC += hemisphereLights[0].skyColor;
#endif
  swSkyC *= swHillSky(swHill());
`;
  const add = (sh, picture = PICTURE) => {
    Object.assign(sh.uniforms, SHOWN);
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + picture + SHOW);
  };
  // The rest of the shader (cloud shadows, contact shading) may ask three.js's own sums how much of the light is the sun's
  const SHARES = ` reflectedLight.directDiffuse = outgoingLight - swSh; reflectedLight.indirectDiffuse = swSh; reflectedLight.directSpecular = reflectedLight.indirectSpecular = vec3(0.0);`;
  const needsPlace = `varying vec3 vGPos;\n`,
    LOOKED_UP = 'swPhoto(swP, dFdx(swP), dFdy(swP))';
  X.country = {
    // For tests: read all the land round the camera and paint all of it now (ms at most), so that a picture does not depend on how long it waited.
    settle(ms = 6000) {
      if (!levels) return;
      X.work.finish();
      const p = E.camera.matrixWorld.elements,
        t0 = performance.now();
      do land.update(p[12], p[14], 200);
      while (!land.done() && performance.now() - t0 < ms);
      fresh = news = true;
      do update(p[12], p[14]);
      while ((fresh || sun.late) && performance.now() - t0 < 2 * ms);
    },
    // The world has other houses now (alps-towns.js): begin anew
    rebuild: () => levels && start(),
    // What the paint reads has changed (alps.js: the photos have come): paint everything again
    repaint() {
      if (!levels) return;
      kept = levels[0].have.size > 0; // (else there is nothing yet that could stay)
      for (const l of levels) l.have.clear();
      fresh = true;
      lastX = 1e9;
    },
    // For the frame loop (X.prepare in core.js)
    prepare() {
      if (!levels) return false;
      const p = E.camera.matrixWorld.elements;
      return prepare(p[12], p[14]);
    },
    FROM,
    levels: () => levels,
    busy: () => !!levels && fresh, // is there still something to paint? (for the tests)
    land,
    // The ground more than X.FAR_TILE m away: nothing but the picture.
    farGround(sh) {
      add(sh);
      sh.vertexShader =
        needsPlace +
        sh.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n  vGPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
        );
      sh.fragmentShader =
        needsPlace +
        sh.fragmentShader
          .replace('#include <color_fragment>', '')
          .replace(
            OUT,
            DAY +
              `  vec2 swP = vGPos.xz; vec3 swSh; vec3 outgoingLight = swLit(${LOOKED_UP}, normalize(cameraPosition - vGPos), swSunC, swSkyC, swSh);` +
              SHARES
          );
      if (X.alps.on()) X.alps.far(sh, LOOKED_UP);
      X.quickDepth(sh);
    },
    // The ground closer by (ground.js; vGPos the place, gd its distance): the picture takes over between FROM[0] and FROM[1].
    nearGround(sh) {
      add(sh, PICTURE_NEAR);
      sh.fragmentShader =
        `#define SW_COUNTRY ${FROM[1].toFixed(1)}\n` + // (ground.js draws nothing of its own past this distance)
        sh.fragmentShader.replace(
          OUT,
          all =>
            all +
            '\n' +
            DAY +
            `  { float swK = smoothstep(${FROM[0].toFixed(1)}, ${FROM[1].toFixed(1)}, gd); vec2 swP = vGPos.xz, swA = dFdx(swP), swB = dFdy(swP);
    if (swK > 0.0) { vec4 ph = swPhoto(swP, swA, swB); float f = 1.0 - smoothstep(350.0, 900.0, gd); // (turf and leaves are finer than its texels)
      if (f > 0.0) { // (two looks, turned against each other: neither one's repeats line up into a weave)
        const mat2 A = mat2(0.86, 0.51, -0.51, 0.86) / 23.0, B = mat2(0.42, 0.907, -0.907, 0.42) / 6.7;
        ph.rgb *= 1.0 + f * 0.9 * (textureGrad(tGround, A * swP, A * swA, A * swB).r - textureLod(tGround, A * swP, 6.5).r + textureGrad(tGround, B * swP, B * swA, B * swB).r - textureLod(tGround, B * swP, 7.5).r); }
      vec3 swSh, l = swLit(ph, normalize(cameraPosition - vGPos), swSunC, swSkyC, swSh); outgoingLight = mix(outgoingLight, l, swK);
      reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, l - swSh, swK); reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, swSh, swK); } }`
        );
      if (X.alps.on()) X.alps.near(sh);
    },
    // The sheet of treetops (forest.js; swNear: 1 where single trees stand on it).
    sheet(sh) {
      add(sh);
      sh.uniforms.tCrown = CROWN;
      sh.uniforms.uWoodSide = X.alps.side;
      Object.assign(sh.uniforms, yards.U);
      sh.vertexShader =
        'varying vec3 vWoodN; attribute float skirt; varying float vSkirt;\n' +
        sh.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n  vWoodN = mat3(modelMatrix) * objectNormal; vSkirt = skirt;'
        );
      sh.fragmentShader =
        'varying vec3 vWoodN; varying float vSkirt; uniform float uWoodSide;\n' +
        sh.fragmentShader.replace('void main() {', yards.GLSL + AMONG + SIDE + 'void main() {');
      sh.fragmentShader = sh.fragmentShader
        .replace(/float swNear = [^\n]+/, all => all + '\n' + LOOK_DOWN.replace('  if (', ABOVE + '  if ('))
        .replace(
          OUT,
          DAY +
            `  float swTop; vec4 swC = swAmong(vGPos, normalize(vWoodN), swTop);
${CUT}  float swN = dot(normalize(vWoodN), uSunD) / max(uSunD.y, 0.2);
  // Where a wood ends the sheet falls to the ground: there it is the wood's side that you see, not what lies beside it
  vec3 swF = normalize(cross(dFdx(vGPos), dFdy(vGPos))); float swSide = smoothstep(0.8, 0.6, abs(swF.y)) * (1.0 - smoothstep(0.075, 0.03, swC.g) * 0.6) * (1.0 - smoothstep(0.14, 0.34, -swEye.y));
  swSide = max(swSide, max(smoothstep(0.94, 0.82, abs(swF.y)) * smoothstep(0.052, 0.075, swC.g), smoothstep(0.76, 0.6, abs(swF.y))) * (1.0 - smoothstep(0.5, 0.8, -swEye.y))); // (a field's colour must not run up the trees, nor a crown be drawn out down their side)
  swSide *= uWoodSide * smoothstep(0.02, 0.2, vSkirt); // (in the middle of a wood a steep piece of the sheet is a steep hill, still all treetops)
  if (swC.a < 0.9) swC.a = min(swC.a * mix(1.0, clamp(swN * 0.7 + 0.3, 0.45, 1.18), smoothstep(0.085, 0.055, swC.g)), 0.88); // (its hills and hollows are those of the treetops, not of a field beside them)
  { float e = swYard(vGPos.xz); if (swWall == 0.0 && e > 0.2) swC = mix(swC, vec4(0.042, 0.064, 0.024, 0.45 * uPRoom.x), smoothstep(0.2, 0.4, e) * smoothstep(0.055, 0.085, swC.g)); } // (treetops up to the very edge)
  if (swSide > 0.0) swC = mix(swC, swTrunks(vGPos, abs(swF.x) > abs(swF.z) ? vGPos.z : vGPos.x) * vec4(1.0, 1.0, 1.0, 0.75), swSide);
  if (swWall > 0.0) { vec2 d = normalize(swEye.xz); swC = swTrunks(swWallAt, dot(swWallAt.xz, vec2(-d.y, d.x)));
    swC.a *= clamp(0.6 - 0.6 * dot(d, normalize(uSunD.xz + 1e-5)), 0.2, 1.0) * (0.9 - 0.75 * swWall); swC.rgb *= 1.1 - 0.5 * swWall; }
  vec3 swSh; vec3 outgoingLight = swLit(swC, normalize(cameraPosition - vGPos), swSunC, swSkyC, swSh) * mix(1.0, 0.16, swNear); swSh *= mix(1.0, 0.16, swNear);` +
            SHARES
        );
    }
  };

  /* ---------- On and off ---------- */
  function stop() {
    if (!levels) return;
    grid = null;
    for (const l of levels) l.t.dispose();
    for (const o of over) {
      o.mesh.geometry.dispose();
      o.mesh.material.dispose();
    }
    paint.dispose();
    sun.n = 0;
    sun.day = false;
    yards.stop();
    land.stop();
    photo.stop();
    levels = over = paint = null;
    for (const k of ['tLand', 'tOwn', 'tSun', 'tForm', 'tHard', 'tPine']) U[k].value = null; // (they hold the whole land's numbers)
    for (let k = 0; k <= WHOLE; k++) SHOWN['tP' + k].value = null;
    CROWN.value = null;
  }
  function start() {
    stop();
    X.makeTextures();
    land.start();
    yards.start();
    photo.start();
    const r = land.relief(),
      c = photo.crowns();
    U.tSun.value = r.sun.texture;
    U.tForm.value = r.form.texture;
    U.uMap.value.copy(r.map);
    const F = E.world.far;
    U.uKnown.value.set(F.x0, F.z0, F.x1, F.z1);
    U.uTrue.value = E.world.trueColours ? 1 : 0;
    X.maxGround.redRock.value = E.world.redRock ? 1 : 0;
    U.tHard.value = CROWN.value = c.hard.texture;
    U.tPine.value = c.pine.texture;
    U.tGround.value = X.tex.ground;
    paint = X.pass(source(), U);
    over = [...buildings(), strips('road', ROAD, LAY), strips('stream', X.alps.on() ? X.alps.STREAM : STREAM, WET), trees()].filter(
      Boolean
    ); // (yards and shadows first)
    makeLevels();
    findGrid();
    lastX = 1e9;
    kept = behind = begun = false;
  }
  /* The world's fixed grid of fine ground round launch and LZ (some 4 x 3 km). From more than FROM[1] m away all it shows is the picture, so it can
     have the far ground's material then: cheaper, and good at any distance. */
  let grid = null; // the box round it
  function findGrid() {
    const { ground, near } = E.siteParts();
    grid = null;
    if (!ground || !near || !near.h) return;
    ground.geometry.computeBoundingBox();
    grid = ground.geometry.boundingBox.clone().translate(ground.position);
  }
  function nearGrid(eye) {
    const mesh = X.maxTerrain.grid(); // (what Max draws in the grid's place)
    if (!grid || !mesh) return;
    const want = X.groundMaterial(grid.distanceToPoint(eye) > FROM[1] + 20 ? 1 : 2);
    if (mesh.material !== want) mesh.material = want;
  }
  const eye = new THREE.Vector3();
  X.parts.push({
    set(on) {
      if (on && X.max && E.world) start();
      else stop();
    },
    world() {
      if (X.max) start();
    },
    frame() {
      if (!levels) return;
      const p = E.camera.matrixWorld.elements;
      SHOWN.uPAt.value.set(p[12], p[14]);
      update(p[12], p[14]);
      nearGrid(eye.set(p[12], p[13], p[14]));
    }
  });
})();
