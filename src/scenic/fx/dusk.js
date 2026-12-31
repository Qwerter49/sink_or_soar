/* Scenic Route, things drawn in the world: the ends of the day. Mist that lies in the valley in the morning and comes back at dusk, and
   fireflies over the landing field in the evening. (The field's lanterns are in field.js, chimney smoke in sights.js.)
   Uses: core.js (FX = SW.scenicFx), THREE r128.   Used by: stage.js.

     const mist = FX.mist({ parent: scene, groundAt });
     mist.moveTo(x, z);                  // lays banks of mist in the low ground within REACH m of there
     mist.update(dt, { amount: 0.8, dusk: 0, camera });   // amount 0 none .. 1 a misty morning; dusk 0..1 dims and warms it

     const flies = FX.fireflies({ parent: scene });
     flies.moveTo(x, y, z);              // over the field
     flies.update(dt, { amount: 1 });

   A bank of mist is a large flat patch of soft white, 200 to 520 m across, a few metres over the lowest ground near by, drifting very
   slowly. It is see-through blending and takes the scene's fog off, so far banks do not glow. */
(function () {
  'use strict';
  const FX = SW.scenicFx;
  const REACH = 1400,
    CLEAR = 520; // m round the middle that stays free of mist, so that the landing field shows from above

  FX.mist = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'mist'),
      BANKS = P.quality === 'phone' ? 8 : 18,
      groundAt = opts.groundAt || (() => 0);
    const mat = new THREE.MeshBasicMaterial({
      map: FX.glowTexture(),
      color: 0xe9eef2,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide
    });
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const banks = [];
    for (let i = 0; i < BANKS; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      m.renderOrder = 2;
      P.group.add(m);
      banks.push({ mesh: m, x: 0, z: 0, phase: i * 1.7 });
    }
    P.group.visible = false;
    let time = 0,
      level = 0; // m: the height of the ground in the middle
    return FX.extend(P, {
      moveTo(x, z) {
        level = groundAt(x, z);
        const rnd = FX.rand(Math.round(x + z * 3) + 11);
        for (const b of banks) {
          // of a few places tried, the lowest: mist gathers in hollows and along the river
          let best = null;
          for (let k = 0; k < 5; k++) {
            const a = rnd() * 6.283,
              r = CLEAR + rnd() * rnd() * REACH,
              bx = x + Math.cos(a) * r,
              bz = z + Math.sin(a) * r,
              by = groundAt(bx, bz);
            if (!best || by < best.y) best = { x: bx, y: by, z: bz };
          }
          b.x = best.x;
          b.z = best.z;
          const size = 200 + rnd() * 320;
          b.mesh.scale.set(size * (1 + rnd()), 1, size);
          b.mesh.rotation.y = rnd() * 3.14;
          b.mesh.position.set(best.x, best.y + 6 + rnd() * 14, best.z);
        }
      },
      update(dt, ctx) {
        time += dt;
        const amount = Math.max(0, Math.min(1, (ctx && ctx.amount) || 0));
        // near the ground the mist thins out, so that a landing is not flown blind
        const over = ctx && ctx.camera ? ctx.camera.position.y - level : 1e3,
          low = 0.3 + 0.7 * Math.max(0, Math.min(1, (over - 30) / 170));
        mat.opacity += (amount * 0.6 * low - mat.opacity) * Math.min(1, dt * 0.6);
        // in the evening the mist takes the colour of the low light instead of shining white
        const dusk = Math.max(0, Math.min(1, (ctx && ctx.dusk) || 0));
        mat.color.setRGB(0.91 - 0.38 * dusk, 0.93 - 0.48 * dusk, 0.95 - 0.5 * dusk);
        P.group.visible = mat.opacity > 0.004;
        if (!P.group.visible) return;
        for (const b of banks) {
          b.mesh.position.x = b.x + Math.sin(time * 0.02 + b.phase) * 40;
          b.mesh.position.z = b.z + Math.cos(time * 0.017 + b.phase) * 30;
        }
      }
    });
  };

  FX.fireflies = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'fireflies'),
      N = P.quality === 'phone' ? 60 : 220,
      WIDE = 180, // m: they fill a patch this wide over the field...
      TALL = 9, // ...and this high
      rnd = FX.rand(71),
      seed = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) seed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    const mat = FX.glowMaterial({
      uniforms: {
        uTime: FX.u.time,
        uPx: FX.u.px,
        uMaxPx: { value: 30 },
        uAmount: { value: 0 },
        uTint: { value: new THREE.Color(0.75, 1.0, 0.3) } // the yellow-green of a firefly
      },
      vertexShader: `
        attribute vec4 seed;
        uniform float uTime, uPx, uMaxPx, uAmount;
        varying float vB;
        void main() {
          // each wanders slowly round its own place
          vec3 home = vec3(seed.x - 0.5, seed.y, seed.z - 0.5) * vec3(${WIDE.toFixed(1)}, ${TALL.toFixed(1)}, ${WIDE.toFixed(1)});
          vec3 p = position + home + vec3(sin(uTime * 0.5 + seed.w * 30.0), sin(uTime * 0.37 + seed.x * 20.0) * 0.6, cos(uTime * 0.43 + seed.z * 25.0)) * 2.5;
          p.y += 0.6;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float size = 0.5;
          ${FX.GLSL.pointSize}
          gl_PointSize = max(gl_PointSize, 2.0);
          // a slow blink: lit for about a third of its beat
          float blink = smoothstep(0.55, 0.9, sin(uTime * (0.7 + 0.8 * seed.w) + seed.x * 40.0));
          vB = uAmount * blink;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uTint;
        varying float vB;
        void main() {
          ${FX.GLSL.softDot}
          if (vB <= 0.01) discard;
          gl_FragColor = vec4(uTint * (dot_ + smoothstep(0.35, 0.0, d)) * vB * 1.4, 1.0);
          #include <encodings_fragment>
        }`
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.visible = false;
    P.group.add(pts);
    return FX.extend(P, {
      moveTo(x, y, z) {
        pts.position.set(x, y, z);
      },
      update(dt, ctx) {
        const u = mat.uniforms.uAmount;
        u.value += (((ctx && ctx.amount) || 0) - u.value) * Math.min(1, dt * 0.8);
        pts.visible = u.value > 0.01;
      }
    });
  };
})();
