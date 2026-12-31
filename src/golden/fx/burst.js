/* Golden Hour effects: air that throws you up.
   - updraft bursts: a fountain of rising streaks about 30 m across that you can see coming; it kicks when used and then dies down
   - the gust (second wind): ribbons of wind that wind up round the glider and scoop it up
   Uses: core.js (FX = SW.goldenFx), THREE r128.   Used by: stage.js.

     const bursts = FX.bursts({ parent: scene });
     bursts.set([{ x, y, z }, ...]);        // all bursts of a course: one draw call
     bursts.use(i);                         // flown through: a kick, then it stays faint.  bursts.reset() brings all back
     bursts.update(dt);

     const gust = FX.gust({ parent: scene });
     gust.fire();                           // the rescue starts
     gust.update(dt, { pos: S.pos });       // it follows the glider while it lasts (about 2 s)

   A streak is a narrow upright sheet that turns to face the camera. Numbers: WIDE (m across a fountain), TALL (m it rises), PER (streaks
   in each), FAINT (how bright). From far away the streaks merge, so they dim with distance: a fountain must never read as a solid column. */
(function () {
  'use strict';
  const FX = SW.goldenFx;
  const WIDE = 30,
    TALL = 60,
    FAINT = '0.38'; // brightness of a fresh fountain (a kick adds to it)

  /* The shape of n streaks: four corners each, with a shared seed. Returns the attributes to fill a geometry with. */
  function streakShape(n, rnd) {
    const seed = new Float32Array(n * 16),
      corner = new Float32Array(n * 8),
      index = [];
    for (let i = 0; i < n; i++) {
      const s = [rnd(), rnd(), rnd(), rnd()];
      for (let c = 0; c < 4; c++) {
        seed.set(s, (i * 4 + c) * 4);
        corner.set([c & 1 ? 1 : -1, c & 2 ? 1 : 0], (i * 4 + c) * 2);
      }
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    }
    return { seed, corner, index };
  }
  const FRAG = `
    uniform vec3 uGold, uAmber;
    varying vec2 vUv;
    varying float vB;
    void main() {
      float across = 1.0 - abs(vUv.x);
      float tail = sin(vUv.y * 3.1416);
      gl_FragColor = vec4(mix(uAmber, uGold, across * across) * across * tail * vB, 1.0);   // warm all the way: amber edges, gold middle
      #include <encodings_fragment>
    }`;

  FX.bursts = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'bursts'),
      phone = P.quality === 'phone',
      PER = opts.per || (phone ? 10 : 26);
    let mesh = null,
      n = 0,
      live = null, // per vertex: brightness (1 fresh, 0.15 used), kick (0..1)
      kicks = []; // [{ i, t }]

    const mat = FX.glowMaterial({
      uniforms: { uTime: FX.u.time, uGold: { value: FX.COLORS.gold }, uAmber: { value: FX.COLORS.amber } },
      vertexShader: `
        attribute vec4 seed;     // angle, distance from the middle, height at time 0, speed
        attribute vec2 corner;
        attribute vec2 live;
        uniform float uTime;
        varying vec2 vUv;
        varying float vB;
        void main() {
          float speed = (0.28 + 0.3 * seed.w) * (1.0 + live.y * 3.0);                // the kick sends them racing
          float h = fract(seed.z + uTime * speed);
          float r = ${(WIDE / 2).toFixed(1)} * sqrt(seed.y) * (0.55 + 0.45 * h);      // opens a little as it rises
          float a = seed.x * 6.283 + uTime * 0.3;
          vec3 base = position + vec3(cos(a) * r, -12.0 + h * ${TALL.toFixed(1)}, sin(a) * r);
          float len = (7.0 + 9.0 * seed.w) * (1.0 + live.y * 1.5);
          float width = 0.4 + 0.3 * live.y;
          vec3 toEye = cameraPosition - base;
          vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), toEye));
          float dist = length(toEye);
          float thin = dist * 0.0011;                                                 // never thinner than about a pixel
          float spread = min(1.0, width / thin);                                      // a widened streak is dimmer: the same light, spread
          width = max(width, thin);
          vec3 p = base + vec3(0.0, corner.y * len, 0.0) + across * (corner.x * width);
          vUv = corner;
          vB = (live.x + live.y * 1.6) * smoothstep(0.0, 0.15, h) * (1.0 - h) * smoothstep(6.0, 30.0, dist) * spread * ${FAINT};
          vB *= 1.0 - 0.6 * smoothstep(250.0, 900.0, dist);                           // from far away a hint, not a column
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: FRAG
    });

    function clear() {
      if (mesh) {
        P.group.remove(mesh);
        mesh.geometry.dispose();
      }
      mesh = null;
      n = 0;
      kicks = [];
    }
    function build(list) {
      clear();
      n = list ? list.length : 0;
      if (!n) return;
      const shape = streakShape(n * PER, FX.rand(41)),
        position = new Float32Array(n * PER * 12);
      live = new Float32Array(n * PER * 8);
      list.forEach((b, k) => {
        for (let v = 0; v < PER * 4; v++) {
          position.set([b.x, b.y, b.z], (k * PER * 4 + v) * 3);
          live[(k * PER * 4 + v) * 2] = 1;
        }
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
      geo.setAttribute('seed', new THREE.BufferAttribute(shape.seed, 4));
      geo.setAttribute('corner', new THREE.BufferAttribute(shape.corner, 2));
      geo.setAttribute('live', new THREE.BufferAttribute(live, 2));
      geo.setIndex(shape.index);
      mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      P.group.add(mesh);
    }
    function paint(i, bright, kick) {
      for (let v = 0; v < PER * 4; v++) {
        const o = (i * PER * 4 + v) * 2;
        live[o] = bright;
        live[o + 1] = kick;
      }
      mesh.geometry.attributes.live.needsUpdate = true;
    }

    return FX.extend(P, {
      set: build,
      clear,
      use(i) {
        if (i < 0 || i >= n) return;
        kicks = kicks.filter(k => k.i !== i);
        kicks.push({ i, t: 0 });
      },
      reset() {
        kicks = [];
        for (let i = 0; i < n; i++) paint(i, 1, 0);
      },
      update(dt) {
        for (let k = kicks.length - 1; k >= 0; k--) {
          const K = kicks[k];
          K.t += dt;
          const f = Math.min(1, K.t / 1.4);
          paint(K.i, 1 - 0.85 * f, 1 - f);
          if (f >= 1) kicks.splice(k, 1);
        }
      }
    });
  };

  FX.gust = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'gust'),
      phone = P.quality === 'phone',
      RIBBONS = phone ? 5 : 9,
      SEG = 22, // pieces along a ribbon
      LIFE = 2.0;
    /* Each ribbon is a strip that lies along a helix round the glider: `along` is 0 at its head and 1 at its tail, `side` is -1 or 1. */
    const rnd = FX.rand(77),
      seed = new Float32Array(RIBBONS * (SEG + 1) * 2 * 4),
      strip = new Float32Array(RIBBONS * (SEG + 1) * 2 * 2),
      index = [];
    for (let r = 0; r < RIBBONS; r++) {
      const s = [(r + rnd() * 0.5) / RIBBONS, rnd(), rnd(), rnd()];
      for (let i = 0; i <= SEG; i++)
        for (let k = 0; k < 2; k++) {
          const v = (r * (SEG + 1) + i) * 2 + k;
          seed.set(s, v * 4);
          strip.set([i / SEG, k ? 1 : -1], v * 2);
        }
      for (let i = 0; i < SEG; i++) {
        const v = (r * (SEG + 1) + i) * 2;
        index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RIBBONS * (SEG + 1) * 6), 3)); // (unused: three.js wants one)
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    geo.setAttribute('strip', new THREE.BufferAttribute(strip, 2));
    geo.setIndex(index);
    const mat = FX.glowMaterial({
      uniforms: {
        uAge: { value: 1 },
        uAt: { value: new THREE.Vector3() },
        uGold: { value: FX.COLORS.gold },
        uWhite: { value: FX.COLORS.white }
      },
      vertexShader: `
        attribute vec4 seed;    // angle round the glider, radius, delay, speed
        attribute vec2 strip;
        uniform float uAge;
        uniform vec3 uAt;
        varying vec2 vUv;
        varying float vB;
        void main() {
          // the head winds up a helix round the glider: starts wide and below, closes in and passes it. The tail follows 0.3 behind.
          float head = uAge * 1.5 - seed.z * 0.3;
          float t = head - strip.x * 0.3;
          float turn = 4.5 + 2.5 * seed.w;
          float a = seed.x * 6.283 + t * turn;
          float r = mix(17.0, 5.0, clamp(t, 0.0, 1.0)) * (0.7 + 0.3 * seed.y);
          vec3 base = uAt + vec3(cos(a) * r, -20.0 + t * 40.0, sin(a) * r);
          vec3 along = normalize(vec3(-sin(a) * r * turn, 40.0, cos(a) * r * turn));
          vec3 across = normalize(cross(along, cameraPosition - base));
          float width = 0.32 * sin(strip.x * 3.1416) + 0.04;                 // a swoosh: thin at both ends
          vec3 p = base + across * (strip.y * width);
          vUv = strip;
          vB = step(0.0, t) * step(t, 1.0) * (1.0 - strip.x) * sin(clamp(head, 0.0, 1.3) / 1.3 * 3.1416) * 0.8;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uGold, uWhite;
        varying vec2 vUv;
        varying float vB;
        void main() {
          float across = 1.0 - abs(vUv.y);
          gl_FragColor = vec4(mix(uGold, uWhite, 0.7) * across * across * vB, 1.0);
          #include <encodings_fragment>
        }`
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    P.group.add(mesh);
    let age = LIFE;
    return FX.extend(P, {
      fire() {
        age = 0;
      },
      update(dt, ctx) {
        if (age >= LIFE) {
          mesh.visible = false;
          return;
        }
        age += dt;
        mesh.visible = true;
        mat.uniforms.uAge.value = Math.min(1, age / LIFE);
        if (ctx && ctx.pos) mat.uniforms.uAt.value.copy(ctx.pos);
      }
    });
  };
})();
