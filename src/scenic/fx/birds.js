/* Scenic Route, things drawn in the world: hawks. A few birds circle in each thermal, wings spread, as real ones do: they show where the
   lift is from far
   away, and they give way when the glider comes close.
   Uses: core.js (FX = SW.scenicFx), THREE r128.   Used by: lift.js.   A copy of src/golden/fx/birds.js.

     const birds = FX.birds({ parent: scene });
     birds.setThermals([{ x, z, r, y0, top }, ...], 3);     // 3 hawks in each (phones get 2)
     birds.update(dt, { pilot: S.pos });                    // each frame

   All birds are one InstancedMesh; the wings beat in the shader. A hawk here has a 2.4 m span, twice life size, so that it reads as a
   bird from a few hundred metres. To change the flying: CIRCLE (share of the thermal's radius), SPEED (m/s). */
(function () {
  'use strict';
  const FX = SW.scenicFx;
  const CIRCLE = [0.25, 0.6],
    SPEED = 13,
    SHY = 45; // m: a bird this close to the glider moves away

  /* A bird, nose towards -z: a thin body, a fanned tail and two wings of two panels each. `wing` is how far out along the wing a vertex
     is (0 at the body, 1 at the tip), signed left and right: the shader lifts the wing by it. */
  function birdGeometry() {
    const v = [],
      w = [];
    const tri = (a, b, c) => {
      [a, b, c].forEach(p => {
        v.push(p[0], p[1], p[2]);
        w.push(p[3] || 0);
      });
    };
    // body: a flat diamond, and the tail
    tri([0, 0, -0.38], [0.07, 0, 0], [-0.07, 0, 0]);
    tri([0.07, 0, 0], [0, 0, 0.3], [-0.07, 0, 0]);
    tri([0, 0, 0.22], [0.16, 0, 0.5], [-0.16, 0, 0.5]);
    for (const s of [-1, 1]) {
      // inner panel, then the outer panel swept back to the tip with its fingers
      tri([s * 0.05, 0, -0.16, 0], [s * 0.62, 0, -0.2, s * 0.5], [s * 0.05, 0, 0.14, 0]);
      tri([s * 0.62, 0, -0.2, s * 0.5], [s * 0.6, 0, 0.12, s * 0.5], [s * 0.05, 0, 0.14, 0]);
      tri([s * 0.62, 0, -0.2, s * 0.5], [s * 1.2, 0, -0.02, s], [s * 0.6, 0, 0.12, s * 0.5]);
      tri([s * 1.2, 0, -0.02, s], [s * 1.12, 0, 0.16, s * 0.95], [s * 0.6, 0, 0.12, s * 0.5]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
    g.setAttribute('wing', new THREE.BufferAttribute(new Float32Array(w), 1));
    return g;
  }

  FX.birds = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'birds'),
      phone = P.quality === 'phone';
    let mesh = null,
      flock = []; // { cx, cz, r, y, a (angle), dir, bob, shyX, shyZ, shyY }

    const mat = FX.shader({
      side: THREE.DoubleSide,
      fog: false,
      uniforms: {
        uTime: FX.u.time,
        uDark: { value: new THREE.Color(0x2a1d16) }, // a hawk against the evening sky
        uLit: { value: new THREE.Color(0xc98a4f) } // its sunlit top
      },
      vertexShader: `
        attribute float wing;
        attribute float beat;    // per bird: a phase 0..1
        uniform float uTime;
        varying float vTop;
        void main() {
          vec3 p = position;
          float out_ = abs(wing);
          // soaring: wings held in a shallow V that breathes; now and then a few real beats
          float flap = smoothstep(0.75, 1.0, sin(uTime * 0.35 + beat * 40.0));
          float lift = 0.16 + 0.05 * sin(uTime * 1.3 + beat * 20.0) + flap * 0.45 * sin(uTime * 11.0 + beat * 9.0);
          p.y += out_ * out_ * lift;
          vec4 world = modelMatrix * instanceMatrix * vec4(p, 1.0);
          vTop = 0.5 + 0.5 * normalize(mat3(modelMatrix) * mat3(instanceMatrix) * vec3(0.0, 1.0, 0.0)).y;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `
        uniform vec3 uDark, uLit;
        varying float vTop;
        void main() {
          gl_FragColor = vec4(mix(uDark, uLit, gl_FrontFacing ? vTop * 0.8 : 0.0), 1.0);
          #include <encodings_fragment>
        }`
    });

    function clear() {
      if (mesh) {
        P.group.remove(mesh);
        mesh.geometry.dispose();
      }
      mesh = null;
      flock = [];
    }
    const _m = new THREE.Matrix4(),
      _q = new THREE.Quaternion(),
      _e = new THREE.Euler(0, 0, 0, 'YXZ'),
      _p = new THREE.Vector3(),
      _s = new THREE.Vector3();

    function place(i, dt, pilot) {
      const b = flock[i];
      b.a += (b.dir * SPEED * dt) / b.r;
      let x = b.cx + Math.cos(b.a) * b.r,
        z = b.cz + Math.sin(b.a) * b.r,
        y = b.y + Math.sin(b.a * 0.7 + b.bob) * 12;
      if (pilot) {
        // give way: pushed outwards and upwards from the glider, easing back afterwards
        const dx = x + b.shyX - pilot.x,
          dy = y + b.shyY - pilot.y,
          dz = z + b.shyZ - pilot.z,
          d = Math.hypot(dx, dy, dz);
        if (d < SHY && d > 0.01) {
          const push = ((SHY - d) / SHY) * 60 * dt;
          b.shyX += (dx / d) * push;
          b.shyZ += (dz / d) * push;
          b.shyY += Math.abs(dy / d) * push + push * 0.5;
        }
      }
      const ease = Math.exp(-0.25 * dt);
      b.shyX *= ease;
      b.shyY *= ease;
      b.shyZ *= ease;
      x += b.shyX;
      y += b.shyY;
      z += b.shyZ;
      // heading along the circle, banked into the turn
      const hx = -Math.sin(b.a) * b.dir,
        hz = Math.cos(b.a) * b.dir;
      _e.set(0, Math.atan2(-hx, -hz), b.dir * 0.42);
      _q.setFromEuler(_e);
      _m.compose(_p.set(x, y, z), _q, _s.setScalar(b.size));
      mesh.setMatrixAt(i, _m);
    }

    return FX.extend(P, {
      clear,
      setThermals(list, each) {
        clear();
        if (!list || !list.length) return;
        const per = Math.max(1, (each || 3) - (phone ? 1 : 0)),
          n = list.length * per,
          rnd = FX.rand(57),
          beat = new Float32Array(n);
        list.forEach((t, k) => {
          for (let j = 0; j < per; j++) {
            const tall = t.top - t.y0;
            flock.push({
              cx: t.x,
              cz: t.z,
              r: t.r * (CIRCLE[0] + (CIRCLE[1] - CIRCLE[0]) * rnd()),
              y: t.y0 + tall * (0.45 + 0.45 * rnd()), // in the upper half, where they are seen against the sky
              a: rnd() * 6.283,
              dir: k % 2 ? 1 : -1, // all the birds of one thermal turn the same way
              bob: rnd() * 6.283,
              size: 2 + rnd() * 0.5,
              shyX: 0,
              shyY: 0,
              shyZ: 0
            });
            beat[k * per + j] = rnd();
          }
        });
        const geo = birdGeometry();
        geo.setAttribute('beat', new THREE.InstancedBufferAttribute(beat, 1));
        mesh = new THREE.InstancedMesh(geo, mat, n);
        mesh.frustumCulled = false;
        P.group.add(mesh);
        for (let i = 0; i < n; i++) place(i, 0, null);
        mesh.instanceMatrix.needsUpdate = true;
      },
      update(dt, ctx) {
        if (!mesh) return;
        const pilot = ctx && ctx.pilot;
        for (let i = 0; i < flock.length; i++) place(i, dt, pilot);
        mesh.instanceMatrix.needsUpdate = true;
      }
    });
  };
})();
