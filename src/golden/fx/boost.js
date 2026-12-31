/* Golden Hour effects: boost and speed. Streaks of light that rush past the camera, and the ring and sparks thrown off when a boost fires.
   Uses: core.js (FX), THREE r128.   Used by: the Golden Hour mode.

     const boost = FX.boost({ parent: scene });
     boost.fire(S.pos, S.q);                                   // the moment a boost starts: rings that open round the glider and fall behind
     boost.update(dt, { camera, pos: S.pos, quat: S.q, vdir: S.vdir, speed: S.v, amount });
       amount 0..1  how strong the rush is: 0 hides the streaks. Around 0.25 suits fast gliding, 1 a full boost.
       vdir         unit vector of the flight direction; speed in m/s

   The streaks live in a tube around the camera (TUBE metres long, between NEAR and FAR from its axis) and wrap round, so there are
   always the same number on screen. More of them: COUNT. */
(function () {
  'use strict';
  const FX = SW.goldenFx;
  const TUBE = 90, // metres, along the flight direction
    NEAR = 7,
    FAR = 16;

  FX.boost = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'boost'),
      phone = P.quality === 'phone',
      COUNT = opts.count || (phone ? 50 : 140);

    /* ---------- Streaks: each a thin quad stretched along the flight direction, placed and moved in the shader ---------- */
    const seed = new Float32Array(COUNT * 4 * 4), // per corner: angle round the tube, distance from its axis (0..1), place along it (0..1), speed factor
      corner = new Float32Array(COUNT * 4 * 2),
      index = [];
    const rnd = FX.rand(7);
    for (let i = 0; i < COUNT; i++) {
      const s = [rnd() * 6.283, rnd(), rnd(), 0.7 + rnd() * 0.6];
      for (let c = 0; c < 4; c++) {
        seed.set(s, (i * 4 + c) * 4);
        corner.set([c & 1 ? 1 : -1, c & 2 ? 1 : 0], (i * 4 + c) * 2);
      }
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 4 * 3), 3)); // (unused: three.js wants one)
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    geo.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
    geo.setIndex(index);
    const mat = FX.glowMaterial({
      uniforms: {
        uAmount: { value: 0 },
        uTravel: { value: 0 }, // metres flown, so that the streaks pass at the real speed
        uEye: { value: new THREE.Vector3() },
        uDir: { value: new THREE.Vector3(0, 0, -1) },
        uSide: { value: new THREE.Vector3(1, 0, 0) },
        uUp: { value: new THREE.Vector3(0, 1, 0) },
        uGold: { value: FX.COLORS.gold },
        uWhite: { value: FX.COLORS.white }
      },
      vertexShader: `
        attribute vec4 seed;
        attribute vec2 corner;
        uniform float uAmount, uTravel;
        uniform vec3 uEye, uDir, uSide, uUp;
        varying vec2 vUv;
        varying float vB;
        void main() {
          float r = mix(${NEAR.toFixed(1)}, ${FAR.toFixed(1)}, sqrt(seed.y));
          // where along the tube: flows towards the tail as the glider travels, and wraps
          float along = fract(seed.z - uTravel * seed.w / ${TUBE.toFixed(1)});
          float len = (4.0 + 22.0 * uAmount) * seed.w;
          float width = 0.035 + 0.05 * uAmount;
          vec3 axis = uSide * cos(seed.x) + uUp * sin(seed.x);
          vec3 base = uEye + uDir * ((along - 0.35) * ${TUBE.toFixed(1)}) + axis * r;
          vec3 toEye = normalize(uEye - base);
          vec3 across = normalize(cross(uDir, toEye));
          vec3 p = base + uDir * (corner.y * len) + across * (corner.x * width);
          vUv = corner;
          vB = smoothstep(0.0, 0.12, along) * smoothstep(1.0, 0.7, along);   // fades in ahead, out behind
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform float uAmount;
        uniform vec3 uGold, uWhite;
        varying vec2 vUv;
        varying float vB;
        void main() {
          float across = 1.0 - abs(vUv.x);
          float tail = sin(vUv.y * 3.1416);
          vec3 c = mix(uGold, uWhite, across * across * 0.4);
          gl_FragColor = vec4(c * across * tail * vB * uAmount * 0.45, 1.0);
          #include <encodings_fragment>
        }`
    });
    const streaks = new THREE.Mesh(geo, mat);
    streaks.frustumCulled = false;
    P.group.add(streaks);

    /* ---------- The ring of a boost that fires: opens up behind the glider and fades ---------- */
    const ringMat = () =>
      FX.glowMaterial({
        uniforms: { uAge: { value: 1 }, uAmber: { value: FX.COLORS.amber }, uWhite: { value: FX.COLORS.white } },
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uAge;
          uniform vec3 uAmber, uWhite;
          varying vec2 vUv;
          void main() {
            float d = length(vUv - 0.5) * 2.0;
            float band = smoothstep(0.8, 0.93, d) * smoothstep(1.0, 0.95, d);    // a thin bright rim with a soft inside
            float fade = (1.0 - uAge) * (1.0 - uAge);
            gl_FragColor = vec4(mix(uAmber, uWhite, band * 0.5) * band * fade * 0.8, 1.0);
            #include <encodings_fragment>
          }`
      });
    const rings = [];
    const ringGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < (phone ? 2 : 3); i++) {
      const m = new THREE.Mesh(ringGeo, ringMat());
      m.visible = false;
      m.frustumCulled = false;
      P.group.add(m);
      rings.push({ mesh: m, age: 9, delay: 0 });
    }
    const RING_LIFE = 0.7;

    const _side = new THREE.Vector3(),
      _up = new THREE.Vector3();
    let travel = 0,
      shown = 0;

    return FX.extend(P, {
      /* The moment a boost starts. The rings open round the glider and fall behind it; update() needs ctx.pos and ctx.quat for that
         (fire() may be given them too, for the first frame). */
      fire(pos, quat) {
        rings.forEach((R, i) => {
          R.age = 0;
          R.delay = i * 0.12;
          if (pos) R.mesh.position.copy(pos);
          if (quat) R.mesh.quaternion.copy(quat); // the plane faces along the glider's z, that is fore and aft
          R.mesh.visible = false;
        });
      },
      /* One ring only: a small sign round the glider (stage.js uses it when a boost becomes ready). */
      pulse() {
        rings[0].age = 0;
        rings[0].delay = 0;
      },
      update(dt, ctx) {
        const amount = Math.max(0, Math.min(1, ctx.amount || 0));
        shown += (amount - shown) * Math.min(1, dt * (amount > shown ? 8 : 2.5)); // snaps on, eases off
        travel += (ctx.speed || 0) * dt * (0.6 + shown * 1.4);
        if (travel > 1e5) travel -= 1e5 - (1e5 % TUBE);
        const u = mat.uniforms;
        u.uAmount.value = shown;
        u.uTravel.value = travel;
        streaks.visible = shown > 0.01;
        if (ctx.camera && ctx.vdir) {
          u.uEye.value.copy(ctx.camera.position);
          u.uDir.value.copy(ctx.vdir).normalize();
          // any two axes square to the flight direction will do
          _up.set(0, 1, 0);
          if (Math.abs(u.uDir.value.y) > 0.95) _up.set(1, 0, 0);
          _side.crossVectors(u.uDir.value, _up).normalize();
          _up.crossVectors(_side, u.uDir.value);
          u.uSide.value.copy(_side);
          u.uUp.value.copy(_up);
        }
        for (const R of rings) {
          if (R.age > RING_LIFE + R.delay) {
            R.mesh.visible = false;
            continue;
          }
          R.age += dt;
          const f = (R.age - R.delay) / RING_LIFE;
          R.mesh.visible = f > 0;
          if (f <= 0) continue;
          // metres across: opens fast, then slows. Sized for the game's chase camera, about 10 m behind the wing: a wider ring would
          // open outside the picture.
          const size = 3 + 12 * (1 - Math.pow(1 - f, 3));
          R.mesh.scale.set(size, size, 1);
          if (ctx.pos && ctx.quat) {
            // rides with the glider, slipping back up to 3 m behind the wing as it opens
            R.mesh.quaternion.copy(ctx.quat);
            R.mesh.position
              .set(0, 0, 3 * f)
              .applyQuaternion(ctx.quat)
              .add(ctx.pos);
          }
          R.mesh.material.uniforms.uAge.value = Math.min(1, f);
        }
      }
    });
  };
})();
