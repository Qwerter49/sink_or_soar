/* Scenic Route, things drawn in the world: two small moments.
   - the touchdown puff: a low ring of dust and grass seed where the glider's feet meet the field
   - the breeze: leaves that swirl up round the glider when the wind lifts it back into the air
   Uses: core.js (FX = SW.scenicFx), THREE r128.   Used by: stage.js.

     const puff = FX.puff({ parent: scene });
     puff.fire(x, y, z, soft);            // soft (true or false): a soft landing makes a small puff, a hard one a larger
     puff.update(dt);

     const leaves = FX.leaves({ parent: scene });
     leaves.fire();                        // lasts LEAVES_LIFE s
     leaves.update(dt, { pos: S.pos });    // they wind up round this place

   Both are drawn with ordinary see-through blending (not added light): dust and leaves are things, and darken at dusk. */
(function () {
  'use strict';
  const FX = SW.scenicFx;
  const PUFF_LIFE = 1.8,
    LEAVES_LIFE = 4.5;

  FX.puff = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'puff'),
      N = P.quality === 'phone' ? 18 : 40,
      rnd = FX.rand(9),
      seed = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) seed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    const mat = FX.shader({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: {
        uPx: FX.u.px,
        uMaxPx: { value: 160 },
        uAge: { value: 1 },
        uBig: { value: 1 },
        uTint: { value: new THREE.Color(0.78, 0.72, 0.6) }
      },
      vertexShader: `
        attribute vec4 seed;
        uniform float uPx, uMaxPx, uAge, uBig;
        varying float vA;
        void main() {
          float a = seed.x * 6.283;
          float out_ = (1.0 - exp(-uAge * 3.0)) * (2.0 + 5.0 * seed.y) * uBig;      // rolls outwards and slows
          vec3 p = position + vec3(cos(a) * out_, 0.2 + uAge * (0.4 + 1.6 * seed.z) * uBig, sin(a) * out_);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float size = (0.8 + 2.6 * uAge) * (0.6 + seed.w) * uBig;
          ${FX.GLSL.pointSize}
          vA = (1.0 - uAge) * (1.0 - uAge) * 0.42;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uTint;
        varying float vA;
        void main() {
          ${FX.GLSL.softDot}
          gl_FragColor = vec4(uTint, dot_ * vA);
          #include <encodings_fragment>
        }`
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.visible = false;
    P.group.add(pts);
    let age = PUFF_LIFE;
    return FX.extend(P, {
      fire(x, y, z, soft) {
        pts.position.set(x, y, z);
        mat.uniforms.uBig.value = soft === false ? 1.7 : 1;
        age = 0;
      },
      update(dt) {
        if (age >= PUFF_LIFE) {
          pts.visible = false;
          return;
        }
        age += dt;
        pts.visible = true;
        mat.uniforms.uAge.value = Math.min(1, age / PUFF_LIFE);
      }
    });
  };

  FX.leaves = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'leaves'),
      N = P.quality === 'phone' ? 30 : 80,
      rnd = FX.rand(33),
      seed = new Float32Array(N * 4),
      tint = new Float32Array(N * 3);
    // early autumn: mostly green, some gold and rust
    const COLORS = [
      [0.3, 0.42, 0.14],
      [0.42, 0.5, 0.16],
      [0.72, 0.56, 0.14],
      [0.62, 0.3, 0.1]
    ];
    for (let i = 0; i < N; i++) {
      seed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
      tint.set(COLORS[Math.floor(rnd() * COLORS.length)], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    geo.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
    const mat = FX.shader({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: { uPx: FX.u.px, uMaxPx: { value: 40 }, uAge: { value: 1 }, uAt: { value: new THREE.Vector3() } },
      vertexShader: `
        attribute vec4 seed;    // angle, radius, delay, speed
        attribute vec3 tint;
        uniform float uPx, uMaxPx, uAge;
        uniform vec3 uAt;
        varying vec3 vTint;
        varying float vA, vSpin;
        void main() {
          // each leaf winds up a widening spiral round the glider, starting below it, a little after the one before
          float t = clamp(uAge * 1.6 - seed.z * 0.6, 0.0, 1.0);
          float a = seed.x * 6.283 + t * (3.0 + 3.0 * seed.w);
          float r = (3.0 + 9.0 * seed.y) * (0.5 + t);
          vec3 p = uAt + vec3(cos(a) * r, -9.0 + t * (14.0 + 10.0 * seed.w), sin(a) * r);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float size = 0.34 + 0.22 * seed.y;
          ${FX.GLSL.pointSize}
          gl_PointSize = max(gl_PointSize, 2.0);
          vTint = tint;
          vA = sin(t * 3.1416);
          vSpin = seed.x * 20.0 + uAge * (14.0 + 20.0 * seed.w);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vTint;
        varying float vA, vSpin;
        void main() {
          // a leaf: a pointed oval that tumbles (it turns, and thins as it shows its edge)
          vec2 pc = gl_PointCoord - 0.5;
          float c = cos(vSpin), s = sin(vSpin);
          vec2 q = vec2(pc.x * c - pc.y * s, pc.x * s + pc.y * c);
          q.y /= max(0.25, abs(cos(vSpin * 0.7)));
          float leaf = 1.0 - smoothstep(0.16, 0.2, abs(q.x) * 1.0 + q.y * q.y * 3.2);
          if (leaf * vA < 0.05) discard;
          gl_FragColor = vec4(vTint * (0.8 + 0.4 * q.x), leaf * min(1.0, vA * 2.0));
          #include <encodings_fragment>
        }`
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.visible = false;
    P.group.add(pts);
    let age = LEAVES_LIFE;
    return FX.extend(P, {
      fire() {
        age = 0;
      },
      update(dt, ctx) {
        if (age >= LEAVES_LIFE) {
          pts.visible = false;
          return;
        }
        age += dt;
        pts.visible = true;
        mat.uniforms.uAge.value = Math.min(1, age / LEAVES_LIFE);
        if (ctx && ctx.pos) mat.uniforms.uAt.value.copy(ctx.pos);
      }
    });
  };
})();
