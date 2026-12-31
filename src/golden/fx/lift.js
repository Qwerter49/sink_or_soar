/* Golden Hour effects: lift you can see, and the dust in the evening light.
   - thermals: columns of warm motes that spiral upwards, narrow at the ground and wide under the cloud
   - ridge lift: thin streaks that climb the cliff face and curl back over its top, seen only from near by
   - motes: specks of lit dust that drift round the camera everywhere (the "golden hour" air)
   Uses: core.js (FX = SW.goldenFx), THREE r128.   Used by: stage.js.

     const lift = FX.lift({ parent: scene });
     lift.setThermals([{ x, z, r, y0, top }, ...]);      // all the columns of a course: y0 the ground, top the cloud base, r the radius (m)
     lift.setRidge([{ x, y, z, nx, nz, strength }, ...]); // feet of the streaks: a point on the face, the way out to the valley, 0..1
     lift.strength = 1;                                   // fades both (0 hides them)
     lift.clear();

     const motes = FX.motes({ parent: scene });
     motes.update(dt, { camera, amount: 1 });             // amount 0..1; raise it as the sun gets low

   Everything moves in the shaders: all the thermals of a course are two draw calls (motes and haze), all the ridge streaks another, and neither costs any
   script each frame. Numbers to tune are marked in the shaders. */
(function () {
  'use strict';
  const FX = SW.goldenFx;

  FX.lift = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'lift'),
      phone = P.quality === 'phone',
      PER_THERMAL = opts.perThermal || (phone ? 70 : 260),
      RIDGE_HEIGHT = 170, // m a ridge streak climbs
      HAZE_NEAR = 260; // m: the columns' soft body is not drawn nearer than this
    const strength = { value: 1 };
    let thermals = null,
      haze = null,
      ridge = null;

    function drop(obj) {
      if (!obj) return;
      P.group.remove(obj);
      obj.geometry.dispose();
      obj.material.dispose();
    }

    function setThermals(list) {
      drop(thermals);
      drop(haze);
      thermals = haze = null;
      if (!list || !list.length) return;
      const n = list.length * PER_THERMAL,
        rnd = FX.rand(21),
        seed = new Float32Array(n * 4),
        column = new Float32Array(n * 4), // y0, top, radius, (unused)
        centre = new Float32Array(n * 3);
      list.forEach((t, k) => {
        for (let i = 0; i < PER_THERMAL; i++) {
          const j = k * PER_THERMAL + i;
          seed.set([rnd(), rnd(), rnd(), rnd()], j * 4);
          column.set([t.y0, t.top, t.r, 0], j * 4);
          centre.set([t.x, 0, t.z], j * 3);
        }
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(centre, 3));
      geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
      geo.setAttribute('column', new THREE.BufferAttribute(column, 4));
      const mat = FX.glowMaterial({
        uniforms: { uTime: FX.u.time, uPx: FX.u.px, uMaxPx: { value: 56 }, uStrength: strength, uGold: { value: FX.COLORS.gold } },
        vertexShader: `
          attribute vec4 seed;     // angle, distance from the core, height at time 0, speed
          attribute vec4 column;   // ground, top, radius
          uniform float uTime, uPx, uMaxPx, uStrength;
          varying float vB;
          void main() {
            float tall = column.y - column.x;
            float climb = (9.0 + 9.0 * seed.w) / tall;                              // 9 to 18 m/s up the column
            float h = fract(seed.z + uTime * climb);
            float core = seed.y * seed.y;                                           // most motes near the middle: the core reads strongest
            float wide = column.z * (0.3 + 0.7 * h) * core;                         // a cone: a third of the radius at the ground
            float a = seed.x * 6.283 + uTime * (0.12 + 0.3 * (1.0 - core)) + h * 4.0;   // a slow turn, quicker in the core
            vec3 p = position + vec3(cos(a) * wide, column.x + h * tall, sin(a) * wide);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            float dist = -mv.z;
            float size = (3.0 + 4.0 * seed.w) * (1.0 + smoothstep(300.0, 2000.0, dist) * 2.5);   // larger far off, to read from 2 km
            ${FX.GLSL.pointSize}
            gl_PointSize = max(gl_PointSize, 1.6);
            vB = uStrength * smoothstep(0.0, 0.06, h) * smoothstep(1.0, 0.85, h)     // in at the ground, out under the cloud
               * smoothstep(50.0, 220.0, dist) * (0.4 + 0.6 * smoothstep(150.0, 600.0, dist))   // gone round the glider, dim near by: the view and the trail of lights stay clear
               * (0.45 + 0.55 * smoothstep(3500.0, 500.0, dist))
               * (0.65 + 0.35 * sin(uTime * 2.0 + seed.x * 30.0));
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform vec3 uGold;
          varying float vB;
          void main() {
            ${FX.GLSL.softDot}
            gl_FragColor = vec4(uGold * dot_ * vB * 0.6, 1.0);
            #include <encodings_fragment>
          }`
      });
      thermals = new THREE.Points(geo, mat);
      thermals.frustumCulled = false;
      P.group.add(thermals);
      haze = hazeColumns(list);
      P.group.add(haze);
    }

    /* The soft body of the columns, seen from far away: one cone of faint light for each thermal, all in one mesh. It is gone within
       HAZE_NEAR m, so that nothing veils the view of a pilot who is in the thermal. */
    function hazeColumns(list) {
      const SEG = 18,
        position = [],
        normal = [],
        uv = [],
        index = [];
      list.forEach((t, k) => {
        const first = k * (SEG + 1) * 2;
        for (let i = 0; i <= SEG; i++) {
          const a = (i / SEG) * 6.283,
            c = Math.cos(a),
            sn = Math.sin(a);
          position.push(t.x + c * t.r * 0.3, t.y0, t.z + sn * t.r * 0.3, t.x + c * t.r * 0.95, t.top, t.z + sn * t.r * 0.95);
          normal.push(c, 0, sn, c, 0, sn);
          uv.push(i / SEG, 0, i / SEG, 1);
          if (i < SEG) {
            const v = first + i * 2;
            index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
          }
        }
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normal), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(index);
      const mat = FX.glowMaterial({
        uniforms: { uTime: FX.u.time, uStrength: strength, uGold: { value: FX.COLORS.gold } },
        vertexShader: `
          varying vec2 vUv;
          varying float vFacing, vFar;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vFacing = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
            vFar = smoothstep(${HAZE_NEAR.toFixed(1)}, ${(HAZE_NEAR * 3).toFixed(1)}, -mv.z);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform float uTime, uStrength;
          uniform vec3 uGold;
          varying vec2 vUv;
          varying float vFacing, vFar;
          void main() {
            float ends = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
            // bands of light that climb and wind round the column
            float bands = 0.7 + 0.3 * sin(vUv.y * 30.0 - uTime * 1.6 + vUv.x * 6.283 * 2.0);
            gl_FragColor = vec4(uGold * vFacing * vFacing * vFacing * ends * bands * vFar * uStrength * 0.11, 1.0);
            #include <encodings_fragment>
          }`
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      return mesh;
    }

    function setRidge(feet) {
      drop(ridge);
      ridge = null;
      if (!feet || !feet.length) return;
      const n = feet.length,
        rnd = FX.rand(n * 31 + 5),
        foot = new Float32Array(n * 3),
        out = new Float32Array(n * 3), // the way out to the valley (x, z) and the strength
        seed = new Float32Array(n * 3);
      feet.forEach((f, i) => {
        foot.set([f.x, f.y, f.z], i * 3);
        out.set([f.nx, f.nz, f.strength == null ? 1 : f.strength], i * 3);
        seed.set([rnd(), rnd(), rnd()], i * 3);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(foot, 3));
      geo.setAttribute('away', new THREE.BufferAttribute(out, 3));
      geo.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
      const mat = FX.glowMaterial({
        uniforms: { uTime: FX.u.time, uPx: FX.u.px, uMaxPx: { value: 90 }, uStrength: strength, uGold: { value: FX.COLORS.white } },
        vertexShader: `
          attribute vec3 away;
          attribute vec3 seed;   // height at time 0, speed, wobble
          uniform float uTime, uPx, uMaxPx, uStrength;
          varying float vB;
          void main() {
            float h = fract(seed.x + uTime * (0.07 + 0.05 * seed.y));
            // up the face, then carried back over the top: the air comes from the valley, so the drift is against 'out'
            vec3 p = position + vec3(0.0, h * ${RIDGE_HEIGHT.toFixed(1)}, 0.0) - vec3(away.x, 0.0, away.y) * (h * h * 45.0);
            p += vec3(sin(uTime * 0.9 + seed.z * 40.0), 0.0, cos(uTime * 0.7 + seed.z * 23.0)) * 1.5;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            float dist = -mv.z;
            float size = 7.0 + 7.0 * seed.y;                                          // the streak's length, m (its width is a fifth)
            ${FX.GLSL.pointSize}
            vB = uStrength * away.z * smoothstep(0.0, 0.12, h) * (1.0 - h)
               * smoothstep(12.0, 45.0, dist) * smoothstep(650.0, 250.0, dist);       // only near the glider: a hint, not a wall
            if (vB < 0.004) gl_PointSize = 0.0;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform vec3 uGold;
          varying float vB;
          void main() {
            ${FX.GLSL.softStreak}
            gl_FragColor = vec4(uGold * dot_ * vB * 0.5, 1.0);
            #include <encodings_fragment>
          }`
      });
      ridge = new THREE.Points(geo, mat);
      ridge.frustumCulled = false;
      P.group.add(ridge);
    }

    return FX.extend(P, {
      setThermals,
      setRidge,
      get strength() {
        return strength.value;
      },
      set strength(v) {
        strength.value = v;
        P.group.visible = v > 0.01;
      },
      clear() {
        setThermals(null);
        setRidge(null);
      },
      update() {
        /* nothing each frame: FX.frame() moves the clock the shaders read */
      }
    });
  };

  /* ---------- Dust in the light, all round the camera ---------- */
  FX.motes = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'motes'),
      phone = P.quality === 'phone',
      N = opts.count || (phone ? 120 : 420),
      BOX = 120; // metres: the motes fill a cube this size that travels with the camera
    const rnd = FX.rand(3),
      seed = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) seed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    const mat = FX.glowMaterial({
      uniforms: {
        uTime: FX.u.time,
        uPx: FX.u.px,
        uMaxPx: { value: 24 },
        uEye: { value: new THREE.Vector3() },
        uAmount: { value: 1 },
        uGold: { value: FX.COLORS.gold }
      },
      vertexShader: `
        attribute vec4 seed;
        uniform float uTime, uPx, uMaxPx, uAmount;
        uniform vec3 uEye;
        varying float vB;
        void main() {
          // a fixed place in the world, wrapped into the cube round the camera, so the glider flies THROUGH the dust
          vec3 home = seed.xyz * ${BOX.toFixed(1)} + vec3(sin(uTime * 0.2 + seed.w * 9.0), uTime * 0.3, cos(uTime * 0.17 + seed.w * 5.0)) * 2.0;
          vec3 p = uEye + mod(home - uEye, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float size = 0.18 + 0.3 * seed.w;
          ${FX.GLSL.pointSize}
          gl_PointSize = max(gl_PointSize, 1.2);
          float dist = length(p - uEye);
          vB = uAmount * smoothstep(3.0, 12.0, dist) * smoothstep(${(BOX / 2).toFixed(1)}, ${(BOX / 3).toFixed(1)}, dist)
             * (0.4 + 0.6 * sin(uTime * (1.0 + seed.w) + seed.x * 50.0));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uGold;
        varying float vB;
        void main() {
          ${FX.GLSL.softDot}
          gl_FragColor = vec4(uGold * dot_ * max(0.0, vB) * 0.8, 1.0);
          #include <encodings_fragment>
        }`
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    P.group.add(pts);
    return FX.extend(P, {
      update(dt, ctx) {
        if (ctx.camera) mat.uniforms.uEye.value.copy(ctx.camera.position);
        if (ctx.amount != null) mat.uniforms.uAmount.value = ctx.amount;
        pts.visible = mat.uniforms.uAmount.value > 0.01;
      }
    });
  };
})();
