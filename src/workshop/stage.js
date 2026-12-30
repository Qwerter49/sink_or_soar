/* What you see in the workshop: the garage, the glider on its stand, and the camera that swings from part to part. It draws on a canvas of its own with a
   three.js renderer of its own, so it works from the menu, where no world is built, and leaves nothing behind.

     SW.workshop.stage.start(canvas, light)   builds it. light: the bytes of room-light.bin, or null
     free(rect)                 the part of the screen that no menu covers (px): the glider is kept in there
     go(view, fast)             swing to a view (VIEWS)
     dress(setup, vario, flash) the same glider with other parts; flash: 'sail' or 'frame', what lights up for a moment
     swap(change)               another glider: the hoist takes this one up, change() is called while it is out of sight, and the next one comes down
     picture(row, id, setup, vario)   a picture of a part (samples.js), as an address for an <img>; '' for nothing
     drag(x, y), zoom(k), settle()    turn the glider (rad), come closer (1: no change); settle: the camera swings back to its place
     size(w, h), frame(dt), stop()
   Metres. The yard of the glider: x to its right wing, y up from the floor, -z ahead of it; places on the glider are in its own frame, y 0 at the hang point.

   How the glider stands: its base tube on two blocks (or on its wheels), the end of its keel on a trestle TAIL m high, which puts its nose up.
   To change: VIEWS, TAIL, YAW (which way it faces), LIGHT.
   Uses: src/workshop/room.js, room-pictures.js, glider.js, samples.js, util/util.js, THREE. Used by: src/workshop/rack.js. */
SW.workshop.stage = (() => {
  'use strict';
  const { lerp, clamp } = SW.util,
    { room, pictures, glider: gliders, samples } = SW.workshop,
    V3 = THREE.Vector3,
    UP = new V3(0, 1, 0);
  const YAW = 2.72, // rad: the glider's nose points at you, a little to your right
    TAIL = 1, // m: the trestle under the keel
    BLOCK = 0.1, // m: the blocks under the base tube
    SWING_S = 0.72, // how long the camera takes from part to part
    HOIST = { up: 5.2, out: 0.42, in: 0.62 }; // m, s, s
  /* look: what the camera looks at, on the glider. from: where it stands: [degrees round it (0 straight ahead of the nose, + toward its right wing), degrees up, m away].
     w, h: how much has to be in the picture there (m); tall: the same on a phone held upright.
     nose: the hoist lifts the glider and tips it, so that you see it from above or its belly (degrees nose up). */
  const VIEWS = {
    main: { look: [-0.25, -0.75, -0.2], from: [-22, 4, 8.7], w: 10.6, h: 3.7, tall: { w: 11 } },
    down: { look: [0, -0.95, -0.55], from: [-26, 6, 4], w: 2.5, h: 2.2 },
    bar: { look: [0, -1.68, -0.85], from: [-24, 20, 2.6], w: 1.95, h: 0.95 },
    vario: { look: [-0.12, -1.55, -1], from: [165, 32, 2.1], w: 1.9, h: 1 },
    under: { look: [-0.25, 0.1, -0.35], from: [-15, -6, 6.6], w: 10.4, h: 3.9, nose: 46, tall: { w: 10.2 } },
    top: { look: [-0.2, 0, -0.4], from: [-14, 14, 7.2], w: 9.9, h: 3.2, nose: -34, tall: { w: 9.9 } },
    gear: { look: [0, -1.42, 0.15], from: [-62, 14, 3.6], w: 2.9, h: 1.2, nose: 3 },
    king: { look: [0, 0.5, -0.35], from: [-34, 30, 3.4], w: 2.2, h: 1.5 }
  };
  const LIGHT = {
    bright: 0.95, // the camera's exposure
    garage: 1.3, // the light that room-light.bin holds, times this
    glow: 1.3, // the lamps
    sky: [2.6, 2.9, 3.2], // the windows
    outside: 1.5,
    door: { color: 0xfff1dc, k: 1.5, from: [-8, 7.5, 5] }, // the light that throws the glider's shadow
    back: { color: 0xcfe4ff, k: 0.8, from: [6, 4, -7] },
    round: 1.15, // what metal and cloth get from the garage all round
    through: 0.5, // light through the cloth
    shadow: 0.42
  };
  // Big soft lamps that only the metal sees, so that every tube has a long bright line: [x, y, z, wide, deep, stands up]
  const SOFT = [
    [-3, 2.6, 2.5, 3.4, 1, false],
    [3.5, 2.6, 0.5, 3.4, 1, false],
    [-7.5, 0.8, 3, 1.4, 2.4, true],
    [6, 0.6, 7, 1.6, 2.2, true]
  ];
  let renderer = null,
    scene,
    camera,
    garage, // the room
    yard, // turned to where the glider faces
    stand, // the glider, tipped and lifted
    rope,
    trestle,
    blocks,
    craft,
    around, // the garage as metal and cloth see it
    small = false; // a phone
  let screen = { w: 1, h: 1 },
    open = null, // free()
    view = 'main',
    from = null,
    to = null,
    at = null, // the camera's place now, on its way from one to the other
    way = 1, // 0..1
    turn = { x: 0, y: 0, z: 1, back: false }, // what the player adds to it
    hoist = { y: 0, from: 0, to: 0, t: 1, long: 1, then: null },
    dirty = 3; // pictures still to draw: nothing is drawn while nothing moves
  const still = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- Building it ---------- */
  function start(canvas, light) {
    small = !!SW.PHONE;
    // (alpha: the pictures for the cards are cut out of this canvas, on nothing)
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = LIGHT.bright;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(40, 1, 0.1, 120);
    garage = new THREE.Group();
    scene.add(garage);
    buildGarage(light);
    buildStand();
    lights();
    lookAround();
    at = from = to = null;
    way = 1;
    hoist = { y: 0, from: 0, to: 0, t: 1, long: 1, then: null };
    Object.assign(turn, { x: 0, y: 0, z: 1, back: false });
    booth = null;
    craft = gliders.make();
    stand.add(craft.group);
  }
  function buildGarage(light) {
    const { shapes } = room.build(),
      names = room.lit(shapes),
      points = names.reduce((n, name) => n + shapes[name].tone.length, 0),
      fits = light && light.length === points;
    if (!fits) console.warn('workshop: room-light.bin does not fit the garage (run tools/make-workshop-light.cjs)');
    let next = 0;
    for (const name of [...names, 'glow']) {
      const { geometry, tone } = shapes[name],
        [color, picture] = room.STUFF[name],
        base = room.toneOf(color),
        color_ = new Float32Array(tone.length);
      for (let i = 0; i < tone.length; i++) {
        if (name === 'glow') {
          const window_ = tone[i - (i % 3) + 2] > 0.999; // (white: a window; the lamps are yellower)
          color_[i] = window_ ? LIGHT.sky[i % 3] : tone[i] * LIGHT.glow;
        } else color_[i] = tone[i] * base[i % 3] * (fits ? (light[next++] / 255) ** 2 * room.BRIGHTEST * LIGHT.garage : 0.6);
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(color_, 3));
      garage.add(
        new THREE.Mesh(
          geometry,
          new THREE.MeshBasicMaterial({ map: picture && drawn(picture), vertexColors: true, alphaTest: name === 'oldSail' ? 0.5 : 0 })
        )
      );
    }
    // the valley outside the door
    const out = new THREE.MeshBasicMaterial({ map: drawn('outside') }),
      far = new THREE.Mesh(new THREE.PlaneGeometry(64, 26), out);
    out.color.setScalar(LIGHT.outside);
    far.rotation.y = Math.PI / 2;
    far.position.set(-room.SIZE.side - 24, 0.4, 0);
    garage.add(far);
  }
  function drawn(name) {
    const t = new THREE.CanvasTexture(pictures.PICTURES[name]());
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 8;
    return t;
  }
  function buildStand() {
    yard = new THREE.Group();
    yard.rotation.y = YAW;
    stand = new THREE.Group();
    yard.add(stand);
    scene.add(yard);
    const wood = new THREE.MeshStandardMaterial({ map: drawn('boards'), color: 0x6f5b45, roughness: 0.85 });
    const beam = (group, x, y, z, w, h, d, rx = 0, rz = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood);
      m.position.set(x, y, z);
      m.rotation.set(rx, 0, rz);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
    };
    blocks = new THREE.Group();
    for (const sd of [-1, 1]) beam(blocks, sd * 0.58, BLOCK / 2, 0, 0.3, BLOCK, 0.24);
    // the trestle: two legs on each side, a rung and a cross piece for the keel
    trestle = new THREE.Group();
    const leg = TAIL - 0.04;
    for (const sd of [-1, 1])
      for (const dz of [-0.17, 0.17]) beam(trestle, sd * 0.24, leg / 2, dz, 0.05, leg + 0.04, 0.04, -dz * 0.9, sd * 0.2);
    beam(trestle, 0, 0.34, 0, 0.62, 0.05, 0.04);
    beam(trestle, 0, TAIL - 0.025, 0, 0.34, 0.05, 0.2);
    yard.add(blocks, trestle);
    rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 6, 6).translate(0, 3, 0),
      new THREE.MeshStandardMaterial({ color: 0x9a8258, roughness: 0.9 })
    );
    yard.add(rope);
  }
  function lights() {
    const { door, back } = LIGHT,
      key = new THREE.DirectionalLight(door.color, door.k),
      rim = new THREE.DirectionalLight(back.color, back.k);
    key.position.set(...door.from);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(small ? 1024 : 2048);
    Object.assign(key.shadow.camera, { left: -6.6, right: 6.6, top: 6, bottom: -6, near: 1, far: 24 });
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 4;
    rim.position.set(...back.from);
    const shade = new THREE.Mesh(
      new THREE.PlaneGeometry(17, 16).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({ opacity: LIGHT.shadow, depthWrite: false })
    );
    shade.position.y = 0.03;
    shade.receiveShadow = true;
    shade.name = 'shade';
    scene.add(key, rim, shade);
    gliders.GLOW.value = LIGHT.through;
  }
  // The garage in a small picture all round, seen from the glider
  function lookAround() {
    const soft = SOFT.map(([x, y, z, w, d, up]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      m.material.color.setRGB(7, 7.4, 8);
      m.position.set(x, y, z);
      if (up) m.lookAt(0, 0, 0);
      else m.rotation.x = Math.PI / 2;
      return m;
    });
    const only = new THREE.Scene();
    only.add(garage, ...soft);
    garage.position.y = -1.7; // (it is seen from 0)
    garage.updateMatrixWorld(true);
    const maker = new THREE.PMREMGenerator(renderer);
    around = maker.fromScene(only, 0.03, 0.1, 100).texture;
    maker.dispose();
    garage.position.y = 0;
    scene.add(garage);
    scene.environment = around;
  }

  /* ---------- How it stands, and the camera's place ---------- */
  /* On the floor: { nose: rad nose up, high: m of the hang point over the floor }, so that the base tube lies on its blocks or wheels and the keel on the trestle. */
  function rest() {
    const wheel = SW.wheels.WHEELS[craft.wheels],
      C = craft.corner(),
      K = craft.tail(),
      bar = wheel ? wheel.r : BLOCK + 0.018,
      high = nose => bar - C.y * Math.cos(nose) + C.z * Math.sin(nose);
    let [low, most] = [-0.5, 1.1];
    for (let i = 0; i < 24; i++) {
      const nose = (low + most) / 2,
        tail = high(nose) + K.y * Math.cos(nose) - K.z * Math.sin(nose);
      if (tail > TAIL) low = nose;
      else most = nose;
    }
    return { nose: low, high: high(low), bar };
  }
  const tipped = (p, nose, high) =>
    new V3(p.x, high + p.y * Math.cos(nose) - p.z * Math.sin(nose), p.y * Math.sin(nose) + p.z * Math.cos(nose)); // from the glider to the yard
  function placeOf(name) {
    const { w, h } = screen,
      F = open || { x: 0, y: 0, w, h },
      upright = w < h * 0.8,
      v = { ...VIEWS[name], ...(upright ? VIEWS[name].tall : null) },
      R = rest(),
      [round, up, far] = v.from,
      // the glider: as it stands, or tipped on the hoist, high enough that nothing touches the floor
      nose = v.nose === undefined ? R.nose : (v.nose * Math.PI) / 180,
      C = craft.corner(),
      K = craft.tail(),
      clear = Math.max(...[C, K].map(p => -tipped(p, nose, 0).y)) + 0.35,
      high = v.nose === undefined ? R.high : Math.max(clear, 2.1);
    const t = Math.max(v.h / 2 / (far * (F.h / h)), v.w / 2 / (far * (F.w / w) * (w / h))); // tan of half the angle of view, up and down
    return {
      look: tipped(new V3(...v.look), nose, high),
      round: (round * Math.PI) / 180,
      up: (up * Math.PI) / 180,
      far,
      t: clamp(t, 0.06, upright ? 1.5 : 0.95),
      x: (F.x + F.w / 2) / w - 0.5, // the middle of the free part, from the middle of the screen
      y: (F.y + F.h / 2) / h - 0.5,
      nose,
      high,
      up_: v.nose === undefined ? 0 : 1 // on the hoist
    };
  }
  const between = (a, b, k) => {
    const o = { look: a.look.clone().lerp(b.look, k) };
    for (const n of ['round', 'up', 'x', 'y', 'nose', 'high', 'up_']) o[n] = lerp(a[n], b[n], k);
    o.far = lerp(a.far, b.far, k) * (1 + 0.14 * Math.sin(Math.PI * k) * Math.min(1, Math.abs(a.round - b.round) + Math.abs(a.up - b.up))); // (it swings out a little)
    o.t = Math.exp(lerp(Math.log(a.t), Math.log(b.t), k));
    return o;
  };
  function placeCamera(p) {
    const round = p.round + turn.x,
      up = clamp(p.up + turn.y, -0.45, 1.2),
      { side, front, back } = room.SIZE;
    const eye = new V3(Math.sin(round) * Math.cos(up), Math.sin(up), -Math.cos(round) * Math.cos(up)).multiplyScalar(p.far).add(p.look);
    eye.applyAxisAngle(UP, YAW);
    camera.position.set(
      clamp(eye.x, 0.5 - side, side - 0.5),
      clamp(eye.y, 0.15, 6.3 - Math.abs(eye.x) * 0.24), // (under the roof)
      clamp(eye.z, back + 0.4, front - 0.3)
    );
    camera.lookAt(p.look.clone().applyAxisAngle(UP, YAW));
    const t = p.t * turn.z,
      { w, h } = screen;
    camera.fov = (Math.atan(t) * 360) / Math.PI;
    camera.aspect = w / h;
    camera.setViewOffset(w, h, -p.x * w, -p.y * h, w, h);
    camera.updateMatrixWorld();
    gliders.PIXEL.value = (2 * t) / (h * renderer.getPixelRatio());
  }
  function go(name, fast) {
    view = name;
    craft.pilot.visible = name === 'gear';
    to = placeOf(name);
    from = at || to;
    way = fast || !at || still() ? 1 : 0;
    turn.back = true;
    if (way === 1) {
      at = to;
      Object.assign(turn, { x: 0, y: 0, z: 1, back: false });
    }
    dirty = 4;
  }
  function size(w, h) {
    screen = { w, h };
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.6 : 2));
    renderer.setSize(w, h, false);
    dirty = 4;
  }
  function free(rect, glide) {
    open = rect;
    if (craft.key) go(view, !glide && way === 1);
  }

  /* ---------- The glider ---------- */
  function dress(setup, vario, flash) {
    const other = craft.key !== setup.key;
    craft.dress(setup, vario);
    craft.group.traverse(m => {
      if (!m.isMesh || !m.material.isMeshStandardMaterial) return;
      m.castShadow = true;
      m.receiveShadow = m !== craft.sail; // (a sail that shades itself shows only noise)
      m.material.envMapIntensity = LIGHT.round;
    });
    if (flash) craft.flash(flash);
    // it may stand a little higher or lower now
    if (to) {
      to = placeOf(view);
      if (other) from = to;
      if (way === 1) at = to;
    }
    dirty = 4;
  }
  function swap(change) {
    if (still()) return change();
    hoist = {
      y: hoist.y,
      from: hoist.y,
      to: HOIST.up,
      t: 0,
      long: HOIST.out,
      then() {
        hoist = { y: HOIST.up, from: HOIST.up, to: 0, t: 0, long: HOIST.in, then: null, lands: true };
        change();
      }
    };
  }

  /* ---------- Each picture ---------- */
  function frame(dt) {
    let busy = craft.frameStep(dt);
    if (way < 1) {
      way = Math.min(1, way + dt / SWING_S);
      at = between(from, to, 1 - Math.pow(1 - way, 3.4));
      busy = true;
    } else at = to;
    if (turn.back) {
      const k = Math.exp(-dt * 7);
      turn.x *= k;
      turn.y *= k;
      turn.z = 1 + (turn.z - 1) * k;
      if (Math.abs(turn.x) + Math.abs(turn.y) + Math.abs(turn.z - 1) < 1e-3) Object.assign(turn, { x: 0, y: 0, z: 1, back: false });
      busy = true;
    }
    if (hoist.t < 1) {
      hoist.t = Math.min(1, hoist.t + dt / hoist.long);
      const k = hoist.lands ? 1 - Math.pow(1 - hoist.t, 3) : hoist.t * hoist.t;
      hoist.y = lerp(hoist.from, hoist.to, k);
      if (hoist.t >= 1 && hoist.then) hoist.then();
      busy = true;
    }
    if (busy) dirty = 2;
    if (dirty <= 0 || !at) return;
    dirty--;
    draw();
  }
  function draw() {
    const R = rest(),
      { nose } = at,
      high = at.high + hoist.y,
      up = Math.max(hoist.y, at.up_ * 0.5);
    stand.position.y = high;
    stand.rotation.x = nose;
    // the rope of the hoist: from the kingpost, or from the keel of a glider without one
    const hook = tipped(new V3(0, GLIDERS[craft.key].topless ? 0.1 : 1.05, -0.4 * craft.scale.z), nose, high);
    rope.visible = up > 0.03;
    rope.position.copy(hook);
    // what it stands on stays where it is on the floor
    const C = tipped(craft.corner(), R.nose, R.high),
      K = tipped(craft.tail(), R.nose, R.high);
    blocks.visible = craft.wheels === 'none';
    blocks.position.z = C.z;
    trestle.position.z = K.z;
    placeCamera(at);
    renderer.render(scene, camera);
  }

  /* ---------- Pictures of parts ---------- */
  let booth = null;
  const CARD = { w: 360, h: 220 };
  function picture(row, id, setup, vario) {
    const thing = samples.object(row, id, setup, vario);
    if (!thing.children.length) return '';
    if (!booth) {
      booth = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(24, CARD.w / CARD.h, 0.05, 60) };
      for (const [color, k, ...from_] of [
        [0xfff4e4, 1.7, -2, 3, 4],
        [0xbfd6ff, 0.7, 4, 0, 1]
      ]) {
        const l = new THREE.DirectionalLight(color, k);
        l.position.set(...from_);
        booth.scene.add(l);
      }
      booth.scene.environment = around;
    }
    thing.traverse(m => m.isMesh && m.material.envMapIntensity !== undefined && (m.material.envMapIntensity = LIGHT.round));
    booth.scene.add(thing);
    const { middle, size: s } = samples.bounds(thing),
      cam = booth.camera,
      t = Math.tan((cam.fov * Math.PI) / 360),
      far = Math.max(s.y / 2 / t, s.x / 2 / t / cam.aspect) * 1.1 + s.z / 2;
    cam.position.set(middle.x, middle.y, middle.z + far);
    cam.near = far * 0.2;
    cam.far = far * 3;
    cam.updateProjectionMatrix();
    cam.lookAt(middle);
    // drawn into a corner of the screen's own picture and copied from there, before anybody sees it
    const k = renderer.getPixelRatio(),
      [w, h] = [Math.min(CARD.w, renderer.domElement.width), Math.min(CARD.h, renderer.domElement.height)];
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, w / k, h / k);
    renderer.setViewport(0, 0, w / k, h / k);
    renderer.setClearColor(0, 0);
    renderer.render(booth.scene, cam);
    const card = document.createElement('canvas');
    Object.assign(card, { width: w, height: h });
    card.getContext('2d').drawImage(renderer.domElement, 0, renderer.domElement.height - h, w, h, 0, 0, w, h);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, screen.w, screen.h);
    booth.scene.remove(thing);
    thing.traverse(m => {
      if (!m.isMesh || m.geometry.boundingSphere === undefined) return;
      if (m.material.map && m.material.map.image && m.material.map.image.width === 512) m.material.map.dispose();
    });
    dirty = 4;
    return card.toDataURL('image/png');
  }

  // Everything goes back to the graphics card
  function stop() {
    if (!renderer) return;
    craft.free();
    scene.traverse(o => {
      if (!o.isMesh || !garage.children.includes(o)) return;
      o.geometry.dispose();
      if (o.material.map) o.material.map.dispose();
    });
    around.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer = scene = craft = booth = null;
  }
  return {
    VIEWS,
    start,
    stop,
    go,
    size,
    free,
    dress,
    swap,
    frame,
    picture,
    drag(x, y) {
      turn.back = false;
      turn.x = clamp(turn.x + x, -Math.PI, Math.PI);
      turn.y = clamp(turn.y + y, -0.6, 0.9);
      dirty = 3;
    },
    zoom(k) {
      turn.back = false;
      turn.z = clamp(turn.z * k, 0.4, 1.3);
      dirty = 3;
    },
    settle: () => (turn.back = true),
    get moving() {
      return way < 1 || hoist.t < 1;
    },
    get shown() {
      return !!renderer;
    }
  };
})();
