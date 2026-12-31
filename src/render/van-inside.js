/* The inside of the van you live in (ui/van-home.js): the kitchen, the bed over the garage, the table, the job board, the map, and the open door.
   It is a small scene of its own, drawn over the picture of the world: where the van has an opening, the world shows. All its light is worked out in one
   small shader (SHADE), so it looks the same on every graphics level: the sky, two warm lamps, the glow from the doorway, and the sun, which falls in
   through the door, the window, the back doors and the windscreen.
   Its frame: m, x to the right, y up from the floor, z to the front of the van; the eyes look to the back (-z), the door is at the left (x = -1).

     build()          makes it, once
     spots            { name: { at (Vector3), cam (where the eyes go to look at it) } }: door, radio, stove, bed, work, map, book, phone, gear
     light(hour, sun) sets the light: hour of the day, the direction to the sun in this frame
     live({ t, brew, eggs, lit })   once a picture: t s; is something on the stove, are there eggs in the pan, the name of the spot that lights up
     pick(ray)        the name of the spot the ray hits, 'door' where it goes out through the doorway, or null
     guest(mesh)      somebody who is in here with you (null: nobody), standing in this frame, in a light of his own
     draw(camera)     draws it over what is on the screen; camera is in this frame
   To change: the parts are listed below in groups, m; LIGHT is the light by the hour.
   Uses: util/util.js, world/engine-world.js (the renderer), THREE (three.js r128, loaded from index.html). Used by: ui/van-home.js. */
'use strict';
SW.vanInside = (() => {
  const spots = {};
  let built = false,
    scene = null, // (made by build(), the first time you go in: nothing of it exists before that)
    inside = null;
  /* ---------- Light ---------- */
  // hour, the sky's color, the sun's color, the sun's strength, the sky's strength, the lamps' strength
  const LIGHT = [
    [7, 0xf3b283, 0xffa766, 2.3, 0.62, 0.75],
    [9.5, 0xe8e2d0, 0xffdfae, 2.2, 0.9, 0.1],
    [13, 0xbfdcef, 0xfff4e0, 1.9, 1.05, 0],
    [17, 0xd3e0e8, 0xffe4b8, 2, 1, 0.05],
    [19.6, 0xf0a070, 0xff8a4a, 2.2, 0.6, 1.05],
    [21, 0x3a3558, 0x8fa8e0, 0.1, 0.35, 1.25]
  ];
  const shared = {
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uSunC: { value: new THREE.Color() },
    uSky: { value: new THREE.Color() },
    uLamp: { value: 0 }
  };
  const SHADE = {
    vertexShader: `
      attribute vec3 tint; attribute float glow;
      varying vec3 vP, vN, vC; varying float vG; varying vec2 vUv;
      void main() {
        vec4 p = modelMatrix * vec4(position, 1.0);
        vP = p.xyz; vN = mat3(modelMatrix) * normal; vC = tint; vG = glow; vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 uSun, uSunC, uSky; uniform float uLamp, uLit, uClear;
      #ifdef PICTURE
      uniform sampler2D map;
      #endif
      varying vec3 vP, vN, vC; varying float vG; varying vec2 vUv;
      float in2(vec2 p, vec2 a, vec2 b) { vec2 s = smoothstep(a - 0.012, a + 0.012, p) * (1.0 - smoothstep(b - 0.012, b + 0.012, p)); return s.x * s.y; }
      // Does the sun reach p? The way to it leaves the van through one of its sides: is there an opening?
      float sunAt(vec3 p) {
        float a = 0.0, k; vec3 q;
        if (uSun.x < -0.02) { q = p + uSun * ((-1.0 - p.x) / uSun.x); a += in2(q.zy, vec2(-1.62, 0.0), vec2(-0.42, 1.72)); }
        if (uSun.x > 0.02) { q = p + uSun * ((1.0 - p.x) / uSun.x); a += in2(q.zy, vec2(-1.95, 1.12), vec2(-0.55, 1.52)); }
        if (uSun.z < -0.02) { q = p + uSun * ((-3.6 - p.z) / uSun.z); a += in2(vec2(abs(q.x), q.y), vec2(0.08, 1.06), vec2(0.84, 1.57)); }
        if (uSun.z > 0.02) { q = p + uSun * ((1.6 - p.z) / uSun.z); a += in2(q.xy, vec2(-0.85, 0.95), vec2(0.85, 1.7)); }
        return min(a, 1.0);
      }
      vec3 lamp(vec3 at, vec3 n, float reach) {
        vec3 d = at - vP; float r = length(d);
        return vec3(1.0, 0.6, 0.3) * max(0.15 + 0.85 * dot(n, d / r), 0.0) * pow(max(1.0 - r / reach, 0.0), 1.6);
      }
      void main() {
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
        vec3 c = vC;
        #ifdef PICTURE
        c = pow(texture2D(map, vUv).rgb, vec3(2.2));
        #endif
        vec3 toDoor = vec3(-1.1, 1.0, -1.02) - vP; float far = length(toDoor);
        float door = max(0.35 + 0.65 * dot(n, toDoor / far), 0.0) / (0.7 + far * far);
        float open = 0.72 + 0.28 * smoothstep(0.0, 0.5, vP.y); // (darker down by the floor)
        vec3 light = uSky * (mix(vec3(0.5, 0.42, 0.32), vec3(1.0), 0.5 + 0.5 * n.y) * 0.72 + 0.55 * door) * open;
        light += uSunC * max(dot(n, uSun), 0.0) * sunAt(vP + n * 0.01);
        light += uLamp * (1.25 * lamp(vec3(0.0, 1.75, -0.9), n, 6.0) + 0.9 * lamp(vec3(0.0, 1.7, -2.6), n, 5.0));
        c = c * light + c * vG + uLit * vec3(0.30, 0.17, 0.04);
        c *= 0.9; // the film: ACES, as the rest of the game
        c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
        gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(max(c, 0.0001), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), uClear);
      }`
  };
  const material = (map, steam) =>
    new THREE.ShaderMaterial({
      ...SHADE,
      uniforms: { ...shared, uLit: { value: 0 }, uClear: { value: 1 }, ...(map ? { map: { value: map } } : {}) },
      defines: map ? { PICTURE: 1 } : {},
      transparent: !!steam,
      depthWrite: !steam
    });

  /* ---------- Parts ----------
     Each is made as a mesh of its own, which is easy to place; bake() then makes one mesh of all that stand still in a group. */
  const col = SW.util.lin;
  const add = (g, c, x, y, z, p, o) => {
    const m = new THREE.Mesh(g, null);
    m.userData.look = { hex: c, map: null, glow: 0, ...(c && c.isTexture ? { hex: 0xffffff, map: c } : {}), ...o };
    m.position.set(x, y, z);
    p.add(m);
    return m;
  };
  const box = (w, h, d, c, x, y, z, p, o) => add(new THREE.BoxGeometry(w, h, d), c, x, y, z, p, o);
  const cyl = (a, b, h, c, x, y, z, p, o, n = 14) => add(new THREE.CylinderGeometry(a, b, h, n), c, x, y, z, p, o);
  const ball = (a, c, x, y, z, p, o) => add(new THREE.SphereGeometry(a, 18, 12), c, x, y, z, p, o);
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const redraw = []; // the pictures with words on them, to be drawn again once the fonts are here
  function paint(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const t = new THREE.CanvasTexture(c),
      go = () => {
        draw(c.getContext('2d'), w, h);
        t.needsUpdate = true;
      };
    go();
    redraw.push(go);
    t.anisotropy = 4;
    return t;
  }
  const spot = (name, cx, cy, cz, cam) => {
    const g = new THREE.Group();
    g.userData.spot = name;
    inside.add(g);
    spots[name] = { g, at: new THREE.Vector3(cx, cy, cz), cam: new THREE.Vector3(...cam) };
    return g;
  };
  const moving = {}; // what live() moves: { flames, steam, eggs }
  // One geometry of a mesh's own, in the frame of `root`, with its color and glow on the corners
  function shaped(m, root) {
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry,
      n = g.attributes.position.count,
      { hex, glow } = m.userData.look,
      c = col(hex);
    if (root) g.applyMatrix4(new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(m.matrixWorld));
    g.setAttribute(
      'tint',
      new THREE.Float32BufferAttribute(
        Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]),
        3
      )
    );
    g.setAttribute('glow', new THREE.Float32BufferAttribute(new Array(n).fill(glow), 1));
    return g;
  }
  function bake(root, stop) {
    const still = [];
    const walk = o => {
      if (stop.has(o)) return;
      if (o.isMesh) {
        if (o.userData.look.map) {
          o.geometry = shaped(o);
          o.material = material(o.userData.look.map);
        } else still.push(o);
      }
      o.children.forEach(walk);
    };
    root.children.forEach(walk);
    if (!still.length) return;
    const parts = still.map(m => shaped(m, root)),
      all = new THREE.BufferGeometry();
    for (const [name, size] of [
      ['position', 3],
      ['normal', 3],
      ['uv', 2],
      ['tint', 3],
      ['glow', 1]
    ]) {
      const out = new Float32Array(parts.reduce((n, g) => n + g.attributes[name].array.length, 0));
      parts.reduce((at, g) => (out.set(g.attributes[name].array, at), at + g.attributes[name].array.length), 0);
      all.setAttribute(name, new THREE.BufferAttribute(out, size));
    }
    still.forEach(m => m.parent.remove(m));
    root.add(new THREE.Mesh(all, material()));
  }

  function build() {
    if (built) return;
    built = true;
    scene = new THREE.Scene();
    inside = new THREE.Group();
    scene.add(inside);
    /* ---------- The shell: pine boards, white walls, a wood floor ---------- */
    const PINE = [0xc99a62, 0xc2935b, 0xd0a26b, 0xbd8c55],
      W = 1,
      BACK = -3.6;
    for (let i = 0; i < 14; i++) box(0.136, 0.03, 4.9, [0x7a5535, 0x6f4c2f, 0x83603d][i % 3], -0.93 + i * 0.143, -0.015, -1.3, inside);
    for (let i = 0; i < 11; i++) box(0.142, 0.03, 4.9, PINE[(i * 7) % 4], -0.72 + i * 0.144, 1.985, -1.3, inside);
    for (const s of [-1, 1]) {
      const m = box(0.36, 0.03, 4.9, PINE[s > 0 ? 1 : 2], s * 0.9, 1.88, -1.3, inside);
      m.rotation.z = -s * 0.72;
    }
    const wall = (s, z0, z1, y0, y1) => {
      const n = Math.max(1, Math.round((y1 - y0) / 0.15)),
        h = (y1 - y0) / n;
      for (let i = 0; i < n; i++)
        box(0.04, h - 0.006, z1 - z0, i % 2 ? 0xe4dbc6 : 0xe9e1ce, s * W, y0 + h * (i + 0.5), (z0 + z1) / 2, inside);
    };
    const DOOR = [-1.62, -0.42];
    wall(-1, BACK, DOOR[0], 0, 1.8);
    wall(-1, DOOR[1], 1.1, 0, 1.8);
    wall(-1, DOOR[0], DOOR[1], 1.72, 1.82);
    wall(1, BACK, 1.1, 0, 1.12);
    wall(1, BACK, 1.1, 1.52, 1.8);
    wall(1, BACK, -1.95, 1.12, 1.52);
    wall(1, -0.55, 1.1, 1.12, 1.52);
    for (const z of [-1.95, -0.55]) box(0.05, 0.44, 0.04, 0x2a2a2a, 0.985, 1.32, z, inside);
    for (const y of [1.11, 1.53]) box(0.05, 0.03, 1.44, 0x2a2a2a, 0.985, y, -1.25, inside);
    // the doorway: black rubber, the door itself slid back outside
    for (const z of DOOR) box(0.09, 1.74, 0.05, 0x26282a, -1, 0.87, z, inside);
    box(0.09, 0.05, 1.2, 0x26282a, -1, 1.72, -1.02, inside);
    box(0.12, 0.03, 1.2, 0x8f9396, -1.0, 0.0, -1.02, inside);
    box(0.06, 1.7, 1.2, 0xb9c3c4, -1.12, 0.87, -2.2, inside);
    // the back doors, each with a window
    for (const s of [-1, 1]) {
      box(0.94, 1.06, 0.05, 0xe4dbc6, s * 0.49, 0.53, BACK, inside);
      box(0.94, 0.3, 0.05, 0xe4dbc6, s * 0.49, 1.72, BACK, inside);
      box(0.16, 0.52, 0.05, 0xe4dbc6, s * 0.92, 1.32, BACK, inside);
      box(0.07, 0.52, 0.05, 0x2a2a2a, s * 0.045, 1.32, BACK, inside);
    }
    // roof fan
    box(0.42, 0.03, 0.42, 0xdedede, 0, 1.965, -1.15, inside);
    cyl(0.17, 0.17, 0.02, 0x4a4d50, 0, 1.945, -1.15, inside);
    for (let i = 0; i < 3; i++) {
      const b = box(0.3, 0.012, 0.05, 0xc9ccce, 0, 1.932, -1.15, inside);
      b.rotation.y = (i * Math.PI) / 3;
    }

    box(2.04, 0.03, 4.9, 0x3a281a, 0, -0.04, -1.3, inside);
    box(2.04, 0.03, 4.9, 0x8a6238, 0, 2.02, -1.3, inside);

    /* ---------- The bed over the garage ---------- */
    const TOP = 0.84,
      FRONT = -2.25;
    for (const s of [-1, 1]) {
      box(0.44, 1.98, 0.05, 0x66785f, s * 0.78, 0.94, FRONT, inside);
      box(0.03, 1.98, 1.35, 0xd8cdb5, s * 0.565, 0.94, -2.92, inside);
      box(0.05, 1.98, 0.06, 0xb98650, s * 0.565, 0.94, FRONT + 0.01, inside);
    }
    const bed = spot('bed', 0.12, 1.12, -2.7, [0.18, 1.5, -1.15]);
    box(1.1, 0.06, 1.35, 0xb98650, 0, TOP - 0.12, -2.92, bed);
    box(1.08, 0.16, 1.3, 0xf0e9da, 0, TOP, -2.92, bed);
    const STRIPES = [0xa8452c, 0xd9a441, 0x3f6470, 0xe9dcc0, 0xa8452c, 0x5f7350];
    STRIPES.forEach((c, i) => box(1.11, 0.05, 0.155, c, 0, TOP + 0.085 + (i % 2) * 0.004, -2.36 - i * 0.15, bed));
    box(1.11, 0.16, 0.03, 0xa8452c, 0, TOP + 0.03, -2.27, bed);
    for (const [x, c] of [
      [-0.27, 0xf3eee2],
      [0.27, 0xd9a441]
    ]) {
      const p = ball(0.2, c, x, TOP + 0.17, -3.38, bed);
      p.scale.set(1.15, 0.62, 0.55);
      p.rotation.x = -0.5;
    }

    const gear = spot('gear', 0, 0.42, -2.3, [0, 0.95, -0.95]);
    box(1.1, 0.02, 1.3, 0x5a4229, 0, 0.02, -2.92, gear);
    const harness = new THREE.Group();
    gear.add(harness);
    harness.position.set(-0.3, 0.2, -2.5); // a pod harness, rolled up
    const pod = ball(0.15, 0x23262c, 0, 0, 0, harness);
    pod.scale.set(1.35, 1, 1.5);
    for (const x of [-0.09, 0.05]) {
      const b = cyl(0.153, 0.153, 0.035, 0xd8542a, x, 0, 0, harness);
      b.rotation.z = Math.PI / 2;
    }
    const helmet = new THREE.Group();
    gear.add(helmet);
    helmet.position.set(0.08, 0.16, -2.42);
    ball(0.125, 0xf2efe6, 0, 0, 0, helmet);
    const visor = ball(0.118, 0x1c2024, 0, 0.0, 0.02, helmet);
    visor.scale.set(0.95, 0.5, 1);
    box(0.03, 0.02, 0.2, 0xc8372d, 0, 0.122, 0, helmet);
    box(0.28, 0.2, 0.3, 0x3f6470, 0.38, 0.13, -2.5, gear);
    box(0.3, 0.03, 0.32, 0x2f4d57, 0.38, 0.245, -2.5, gear);
    box(0.12, 0.05, 0.01, 0xe9dcc0, 0.38, 0.14, -2.345, gear);
    box(0.24, 0.12, 0.2, 0xd23a2a, 0.36, 0.325, -2.5, gear);
    box(0.05, 0.125, 0.205, 0xf2c230, 0.36, 0.325, -2.5, gear);
    for (const [i, x] of [-0.05, 0, 0.05].entries()) {
      const t = cyl(0.014, 0.014, 1.1, i === 1 ? 0xe2b63a : 0xc9ced2, x, 0.62 - i * 0.012, -2.9, gear);
      t.rotation.x = Math.PI / 2;
    }
    for (const x of [-0.12, 0.12]) box(0.02, 0.06, 0.02, 0x333333, x, 0.67, -2.5, gear);

    /* ---------- The pinboard with the jobs, and the map ---------- */
    const work = spot('work', -0.785, 1.3, FRONT + 0.03, [-0.5, 1.36, -1.25]);
    box(0.4, 0.58, 0.025, 0x8a5f36, 0, 0, 0, work).position.set(-0.785, 1.3, FRONT + 0.035);
    const board = paint(360, 530, (g, w, h) => {
      g.fillStyle = '#c69a63';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i++) {
        g.fillStyle = i % 2 ? '#b2844d' : '#d8b07b';
        g.fillRect(rnd() * w, rnd() * h, 3, 3);
      }
      const note = (x, y, nw, nh, a, c, big, l1, l2) => {
        g.save();
        g.translate(x, y);
        g.rotate(a);
        g.fillStyle = '#0003';
        g.fillRect(4, 5, nw, nh);
        g.fillStyle = c;
        g.fillRect(0, 0, nw, nh);
        g.fillStyle = '#231c12';
        g.textAlign = 'center';
        g.font = '700 34px "Barlow Condensed"';
        g.fillText(big, nw / 2, 40);
        g.font = '17px "Special Elite"';
        g.fillText(l1, nw / 2, 68);
        g.fillStyle = '#8c2a1f';
        g.font = '700 32px "Barlow Condensed"';
        g.fillText(l2, nw / 2, 104);
        g.fillStyle = '#c8372d';
        g.beginPath();
        g.arc(nw / 2, 8, 7, 0, 7);
        g.fill();
        g.restore();
      };
      note(24, 26, 185, 120, -0.05, '#f6efdc', 'HELP WANTED', 'mow the field', 'BY THE HOUR');
      note(150, 180, 190, 122, 0.06, '#f3d98a', 'BIG JOBS', 'ask in the morning', 'GOOD PAY');
      note(20, 330, 170, 118, 0.03, '#d6e3d0', 'FENCE', 'landing field', 'PAINT IT');
      note(205, 366, 135, 112, -0.07, '#f6efdc', 'LOST', 'one glove', 'LEFT');
    });
    add(new THREE.PlaneGeometry(0.36, 0.53), board, -0.785, 1.3, FRONT + 0.05, work);
    const map = spot('map', 0.785, 1.42, FRONT + 0.03, [0.52, 1.44, -1.2]);
    const mapMat = paint(400, 500, (g, w, h) => {
      g.fillStyle = '#d9dfb8';
      g.fillRect(0, 0, w, h);
      g.lineWidth = 2;
      for (let i = 0; i < 13; i++) {
        g.strokeStyle = i % 3 ? '#a9b483' : '#7f8d5c';
        g.beginPath();
        for (let y = -10; y <= h + 10; y += 10) g.lineTo(80 + i * 11 + 24 * Math.sin(y / 70) + (y - 250) * -0.25, y);
        g.stroke();
        g.beginPath();
        for (let y = -10; y <= h + 10; y += 10) g.lineTo(270 + i * 9 + 18 * Math.sin(y / 55 + 2) + (y - 250) * -0.2, y);
        g.stroke();
      }
      g.strokeStyle = '#5b8fb0';
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(30, 0);
      g.bezierCurveTo(120, 90, 20, 150, 90, 260);
      g.bezierCurveTo(140, 340, 60, 400, 70, 500);
      g.stroke();
      g.strokeStyle = '#a8452c';
      g.setLineDash([12, 9]);
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(150, 330);
      g.quadraticCurveTo(230, 230, 300, 120);
      g.stroke();
      g.setLineDash([]);
      g.textAlign = 'center';
      for (const [x, y, t] of [
        [150, 330, 'LOOKOUT'],
        [300, 120, "HENSON'S GAP"]
      ]) {
        g.fillStyle = '#c8372d';
        g.beginPath();
        g.arc(x, y, 11, 0, 7);
        g.fill();
        g.fillStyle = '#231c12';
        g.font = '700 32px "Barlow Condensed"';
        g.fillText(t, x, y + 44);
      }
      g.save();
      g.translate(285, 370);
      g.rotate(0.08);
      g.fillStyle = '#fbf8ee';
      g.fillRect(-78, -5, 165, 118);
      g.fillStyle = '#7fb2d6';
      g.fillRect(-70, 3, 149, 82);
      g.fillStyle = '#f4f6f8';
      g.beginPath();
      g.moveTo(-70, 85);
      g.lineTo(-25, 22);
      g.lineTo(0, 56);
      g.lineTo(35, 12);
      g.lineTo(79, 85);
      g.fill();
      g.fillStyle = '#231c12';
      g.font = '16px "Special Elite"';
      g.fillText('one day...', 5, 104);
      g.restore();
    });
    add(new THREE.PlaneGeometry(0.38, 0.5), mapMat, 0.785, 1.42, FRONT + 0.032, map);
    for (const [x, y] of [
      [0.61, 1.66],
      [0.96, 1.66]
    ])
      ball(0.011, 0xf2c230, x, y, FRONT + 0.04, map);

    /* ---------- The kitchen ---------- */
    const K = [-2.2, -0.35],
      kx = 0.72;
    box(0.52, 0.8, K[1] - K[0], 0x66785f, kx + 0.02, 0.44, (K[0] + K[1]) / 2, inside);
    for (let i = 0; i < 4; i++) {
      const z = K[0] + 0.24 + i * 0.455;
      box(0.015, i === 3 ? 0.66 : 0.4, 0.42, 0x73866b, kx - 0.245, i === 3 ? 0.44 : 0.3, z, inside);
      if (i < 3) box(0.015, 0.2, 0.42, 0x73866b, kx - 0.245, 0.66, z, inside);
      box(0.02, 0.018, 0.14, 0xb98650, kx - 0.26, i === 3 ? 0.68 : 0.47, z, inside);
    }
    for (let i = 0; i < 4; i++)
      box(0.138, 0.045, K[1] - K[0] + 0.05, [0xa9743f, 0x9c6936, 0xb37e48][i % 3], kx - 0.2 + i * 0.139, 0.865, (K[0] + K[1]) / 2, inside);
    const stove = spot('stove', 0.7, 1.0, -1.48, [0.12, 1.42, -0.95]);
    box(0.36, 0.035, 0.44, 0x2c2f31, 0.72, 0.9, -1.5, stove);
    for (const z of [-1.61, -1.39]) {
      cyl(0.07, 0.075, 0.02, 0x55595c, 0.72, 0.925, z, stove);
    }
    const flames = [];
    for (let i = 0; i < 10; i++) {
      const f = add(
        new THREE.ConeGeometry(0.009, 0.035, 5),
        0x58a8ff,
        0.72 + 0.05 * Math.cos(i * 0.628),
        0.945,
        -1.39 + 0.05 * Math.sin(i * 0.628),
        stove,
        { glow: 1.6 }
      );
      flames.push(f);
    }
    const pot = new THREE.Group();
    stove.add(pot);
    pot.position.set(0.72, 0.96, -1.39); // a moka pot
    cyl(0.045, 0.062, 0.085, 0xb9bfc2, 0, 0.045, 0, pot, null, 8);
    cyl(0.064, 0.044, 0.1, 0xc6cccf, 0, 0.138, 0, pot, null, 8);
    cyl(0.012, 0.06, 0.03, 0xa9afb2, 0, 0.2, 0, pot, null, 8);
    ball(0.012, 0x222222, 0, 0.225, 0, pot);
    box(0.02, 0.1, 0.02, 0x222222, -0.09, 0.14, 0, pot);
    box(0.05, 0.018, 0.02, 0x222222, -0.07, 0.19, 0, pot);
    const pan = new THREE.Group();
    stove.add(pan);
    pan.position.set(0.72, 0.945, -1.61);
    cyl(0.11, 0.09, 0.035, 0x1e2022, 0, 0.018, 0, pan, null, 22);
    const eggs = new THREE.Group();
    pan.add(eggs);
    for (const [x, z] of [
      [-0.035, 0.02],
      [0.04, -0.02]
    ]) {
      cyl(0.042, 0.042, 0.006, 0xfaf6ea, x, 0.039, z, eggs);
      const y = ball(0.018, 0xf0a81c, x, 0.044, z, eggs);
      y.scale.y = 0.5;
    }
    box(0.17, 0.014, 0.024, 0x1e2022, -0.18, 0.03, 0.02, pan);
    const steam = [];
    for (let i = 0; i < 6; i++) {
      const s = add(new THREE.SphereGeometry(0.02, 8, 6), 0xffffff, 0.66, 1.2, -1.39, stove, { glow: 1, steam: true });
      steam.push(s);
    }
    // sink, tap, plant, mugs
    box(0.32, 0.02, 0.32, 0xc3c8ca, 0.72, 0.888, -1.98, inside);
    box(0.26, 0.012, 0.26, 0x7f8588, 0.72, 0.897, -1.98, inside);
    cyl(0.012, 0.012, 0.24, 0xc3c8ca, 0.92, 1.0, -1.98, inside);
    const tap = cyl(0.011, 0.011, 0.16, 0xc3c8ca, 0.85, 1.12, -1.98, inside);
    tap.rotation.z = Math.PI / 2;
    // the weather radio
    const radio = spot('radio', 0.66, 1.0, -0.83, [0.1, 1.3, -0.35]),
      rg = new THREE.Group();
    radio.add(rg);
    rg.position.set(0.7, 0.99, -0.84);
    rg.rotation.y = -1.0;
    box(0.32, 0.19, 0.1, 0xc8452c, 0, 0, 0, rg);
    box(0.3, 0.17, 0.012, 0xe9dcc0, 0, 0, 0.05, rg);
    const spk = cyl(0.062, 0.062, 0.014, 0x3a2f24, -0.075, -0.008, 0.055, rg);
    spk.rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) box(0.11, 0.004, 0.004, 0x8a7a5e, -0.075, -0.045 + i * 0.025, 0.065, rg);
    const dial = box(0.1, 0.045, 0.012, 0xffd98a, 0.075, 0.03, 0.055, rg, { glow: 0.8 });
    box(0.004, 0.04, 0.004, 0xb02a1a, 0.09, 0.03, 0.064, rg);
    for (const x of [0.045, 0.105]) {
      const k = cyl(0.017, 0.017, 0.025, 0x3a2f24, x, -0.04, 0.062, rg);
      k.rotation.x = Math.PI / 2;
    }
    const ant = cyl(0.003, 0.004, 0.36, 0xd0d4d6, 0.13, 0.25, -0.02, rg);
    ant.rotation.z = -0.35;
    const hnd = add(new THREE.TorusGeometry(0.1, 0.008, 6, 20, Math.PI), 0x3a2f24, 0, 0.09, 0, rg);
    // cupboards over the window
    for (let i = 0; i < 4; i++) {
      const z = -1.98 + i * 0.45;
      box(0.24, 0.27, 0.43, 0x66785f, 0.9, 1.72, z, inside);
      box(0.012, 0.23, 0.39, 0x73866b, 0.775, 1.72, z, inside);
      box(0.018, 0.016, 0.1, 0xb98650, 0.765, 1.635, z, inside);
    }
    for (let i = 0; i < 3; i++) {
      const m = cyl(0.033, 0.03, 0.065, [0xe9dcc0, 0x3f6470, 0xd9a441][i], 0.83, 1.525, -1.7 + i * 0.14, inside);
    }
    // a plant in the doorway corner, string lights
    const plant = new THREE.Group();
    inside.add(plant);
    plant.position.set(-0.86, 1.66, -1.82);
    cyl(0.06, 0.045, 0.09, 0xb5643c, 0, 0, 0, plant);
    for (let i = 0; i < 18; i++) {
      const l = ball(0.028, i % 2 ? 0x5f8a3c : 0x4d7533, 0.06 * Math.sin(i * 2.4), 0.05 - i * 0.02, 0.06 * Math.cos(i * 2.4), plant);
      l.scale.set(1, 0.5, 1);
    }
    const bulbs = [];
    for (let s = -1; s <= 1; s += 2)
      for (let i = 0; i < 11; i++) {
        const b = ball(0.017, 0xfff0c0, s * 0.76, 1.89 - 0.05 * Math.abs(Math.sin((i * Math.PI) / 2.5)), 0.2 - i * 0.24, inside, {
          glow: 1
        });
        bulbs.push(b);
      }
    // photographs of places found
    for (const [i, c] of [0x6fa8cf, 0xd98a4a, 0x7fa650].entries()) {
      const p = new THREE.Group();
      inside.add(p);
      p.position.set(-0.785 + (i - 1) * 0.125, 1.76 - (i % 2) * 0.02, FRONT + 0.03);
      p.rotation.z = (i - 1) * -0.09;
      box(0.1, 0.12, 0.004, 0xfbf8ee, 0, 0, 0, p);
      box(0.084, 0.078, 0.006, c, 0, 0.013, 0, p);
      const hill = box(0.084, 0.03, 0.007, 0x35582f, 0, -0.01, 0, p);
    }

    /* ---------- The swing table: notebook, phone, mug ---------- */
    const TY = 0.66;
    box(0.86, 0.035, 0.42, 0xa9743f, -0.1, TY, -0.86, inside);
    box(0.86, 0.02, 0.012, 0x7a5230, -0.1, TY, -0.645, inside);
    cyl(0.03, 0.03, TY, 0x55595c, -0.1, TY / 2, -0.9, inside);
    const book = spot('book', -0.26, TY + 0.03, -0.84, [-0.2, 1.22, -0.42]),
      bk = new THREE.Group();
    book.add(bk);
    bk.position.set(-0.27, TY + 0.02, -0.84);
    bk.rotation.y = 0.12;
    const page = right =>
      paint(300, 400, (g, w, h) => {
        g.fillStyle = '#efe6cf';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#6e5f4055';
        for (let y = 70; y < h; y += 30) {
          g.beginPath();
          g.moveTo(18, y);
          g.lineTo(w - 18, y);
          g.stroke();
        }
        g.fillStyle = '#8c2a1f';
        g.font = '700 40px "Barlow Condensed"';
        g.fillText(right ? 'TODAY' : 'FLIGHTS', 20, 48);
        g.fillStyle = '#3d4a6b';
        g.font = '21px "Special Elite"';
        (right
          ? ['mile high?', 'skim the trees', 'pack the chute', 'call Dusty']
          : ['Lookout, smooth', 'Lookout, bumpy', 'landed long!', 'cold hands']
        ).forEach((t, i) => g.fillText(t, 26, 94 + i * 30));
        if (right) {
          g.strokeStyle = '#3d4a6b';
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(40, 330);
          g.lineTo(150, 270);
          g.lineTo(260, 330);
          g.lineTo(150, 305);
          g.closePath();
          g.stroke();
        }
      });
    box(0.34, 0.016, 0.23, 0x6b3d22, 0, 0.004, 0, bk);
    for (const s of [-1, 1]) {
      const p = add(new THREE.PlaneGeometry(0.16, 0.215), page(s > 0), s * 0.082, 0.02, 0, bk);
      p.rotation.x = -Math.PI / 2;
    }
    const pen = cyl(0.005, 0.005, 0.15, 0x3d4a6b, 0.2, 0.01, 0.03, bk);
    pen.rotation.set(Math.PI / 2, 0, 0.3);
    const phone = spot('phone', 0.17, TY + 0.03, -0.8, [0.1, 1.15, -0.42]),
      ph = new THREE.Group();
    phone.add(ph);
    ph.position.set(0.16, TY + 0.026, -0.8);
    ph.rotation.y = -0.2;
    box(0.085, 0.012, 0.165, 0x1c1f22, 0, 0, 0, ph);
    const scr = add(
      new THREE.PlaneGeometry(0.075, 0.15),
      paint(150, 300, (g, w, h) => {
        const s = g.createLinearGradient(0, 0, 0, h);
        s.addColorStop(0, '#3f6470');
        s.addColorStop(1, '#d98a4a');
        g.fillStyle = s;
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#efe6cf';
        g.font = '700 44px "Barlow Condensed"';
        g.textAlign = 'center';
        g.fillText('HANG 10', w / 2, 70);
        g.fillRect(12, 105, w - 24, 50);
        g.fillRect(12, 165, w - 24, 50);
        g.fillStyle = '#231c12';
        g.font = '700 20px "Barlow Condensed"';
        g.fillText('DUSTY', w / 2, 137);
        g.fillText('FLY SOON?', w / 2, 197);
      }),
      0,
      0.0075,
      0,
      ph
    );
    scr.rotation.x = -Math.PI / 2;
    scr.userData.look.glow = 0.5;
    const mug = new THREE.Group();
    inside.add(mug);
    mug.position.set(-0.03, TY + 0.06, -0.93);
    cyl(0.04, 0.036, 0.085, 0x3f6470, 0, 0, 0, mug);
    cyl(0.034, 0.034, 0.004, 0x3a2213, 0, 0.042, 0, mug);
    const mh = add(new THREE.TorusGeometry(0.024, 0.006, 6, 14), 0x3f6470, 0.045, 0, 0, mug);

    spots.door = { g: null, at: new THREE.Vector3(-1.25, 1.02, -1.02), cam: new THREE.Vector3(-0.3, 1.4, -0.3) };
    Object.assign(moving, { flames, steam, eggs });
    inside.updateMatrixWorld(true);
    const alone = [...flames, ...steam, eggs],
      groups = inside.children.filter(g => g.userData.spot);
    for (const m of [...flames, ...steam]) {
      m.geometry = shaped(m);
      m.material = material(null, m.userData.look.steam);
    }
    bake(eggs, new Set());
    for (const g of groups) bake(g, new Set(alone));
    bake(inside, new Set(groups));
    if (document.fonts && document.fonts.load)
      Promise.all(['700 30px "Barlow Condensed"', '17px "Special Elite"'].map(f => document.fonts.load(f))).then(
        () => redraw.forEach(f => f()),
        () => {}
      );
  }

  /* ---------- What changes ---------- */
  function light(hour, sun) {
    let i = 0;
    while (i < LIGHT.length - 2 && LIGHT[i + 1][0] < hour) i++;
    const [A, B] = [LIGHT[i], LIGHT[i + 1]],
      k = SW.util.clamp((hour - A[0]) / (B[0] - A[0]), 0, 1),
      mix = n => A[n] + (B[n] - A[n]) * k,
      tone = n => col(A[n]).clone().lerp(col(B[n]), k);
    shared.uSun.value.copy(sun);
    shared.uSunC.value.copy(tone(2)).multiplyScalar(mix(3) * SW.util.smooth(-0.02, 0.06, sun.y));
    shared.uSky.value
      .copy(tone(1))
      .lerp(new THREE.Color(1, 1, 1), 0.45)
      .multiplyScalar(mix(4));
    shared.uLamp.value = mix(5) ** 2;
  }
  function live({ t, brew, eggs, lit }) {
    moving.steam.forEach((s, i) => {
      const u = (t * 0.35 + i / 6) % 1;
      s.position.set(0.66 + 0.03 * Math.sin(u * 9 + i), 1.13 + u * 0.32, -1.39 + 0.02 * Math.cos(u * 7));
      s.scale.setScalar(0.6 + u * 2);
      s.material.uniforms.uClear.value = 0.16 * (1 - u);
      s.visible = brew;
    });
    moving.flames.forEach((f, i) => {
      f.visible = brew;
      f.scale.y = 1 + 0.25 * Math.sin(t * 20 + i);
    });
    moving.eggs.visible = eggs;
    for (const [name, { g }] of Object.entries(spots))
      if (g && g.userData.lit !== (lit === name)) {
        g.userData.lit = lit === name;
        g.traverse(o => o.material && (o.material.uniforms.uLit.value = lit === name ? 1 : 0));
      }
  }
  const caster = new THREE.Raycaster();
  function pick(ray) {
    caster.ray.copy(ray);
    const hit = caster.intersectObject(inside, true)[0],
      { origin: o, direction: d } = ray;
    if (!hit) {
      const k = d.x < 0 ? (-1 - o.x) / d.x : -1,
        z = o.z + d.z * k;
      return k > 0 && z > -1.62 && z < -0.42 ? 'door' : null;
    }
    for (let g = hit.object; g; g = g.parent) if (g.userData.spot) return g.userData.spot;
    return null;
  }
  // (the van's own parts work out their light themselves: these lamps are only for him)
  let visitor = null;
  function guest(mesh) {
    if (visitor) scene.remove(...visitor);
    visitor = null;
    if (!mesh) return;
    build();
    const day = new THREE.DirectionalLight(0xffd9ae, 0.9);
    day.position.set(-1.6, 1.8, 0.9); // from the door
    visitor = [mesh, day, day.target, new THREE.HemisphereLight(0xfff1dc, 0x8a6a4a, 0.75)];
    scene.add(...visitor);
  }
  function draw(camera) {
    const r = SW.engine.renderer,
      auto = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(null);
    r.clearDepth();
    r.render(scene, camera);
    r.autoClear = auto;
  }
  return { build, spots, light, live, pick, guest, draw };
})();
