/* Scenic Route, things drawn in the world: hints of lift. Under each cloud a loose column of slow, warm motes rises, and a hawk or two
   circles in it. The thermal that is picked shows brighter. Quiet enough to be missed by someone who is only looking at the view.
   Uses: core.js, birds.js (FX = SW.scenicFx), THREE r128.   Used by: stage.js.

     const lift = FX.lift({ parent: scene });
     lift.setThermals([{ x, z, r, top, ground }, ...]);     // all thermals of the day: one draw call, and one more for the hawks
     lift.setTarget(index);                                 // that one shows brighter (-1: none)
     lift.update(dt, { pilot: S.pos, vel: S.vel, company: 1 });   // moves the hawks (company: birds.js); the motes move in the shader

   Numbers: PER (motes in a thermal), the climb of 4 to 8 m/s and the brightness (BASE, and PICKED for the target) are in the shader. */
(function () {
  'use strict';
  const FX = SW.scenicFx;
  const BASE = 0.42,
    PICKED = 1.0;

  FX.lift = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'lift'),
      phone = P.quality === 'phone',
      PER = opts.per || (phone ? 50 : 150);
    const birds = FX.birds({ parent: P.group, quality: P.quality });
    let points = null,
      glow = null,
      count = 0,
      target = -1;

    const mat = FX.glowMaterial({
      uniforms: { uTime: FX.u.time, uPx: FX.u.px, uMaxPx: { value: 44 }, uGold: { value: FX.COLORS.gold } },
      vertexShader: `
        attribute vec4 seed;     // angle, distance from the core, height at time 0, speed
        attribute vec4 column;   // ground, top, radius, brightness
        uniform float uTime, uPx, uMaxPx;
        varying float vB;
        void main() {
          float tall = column.y - column.x;
          float h = fract(seed.z + uTime * (4.0 + 4.0 * seed.w) / tall);          // 4 to 8 m/s up the column
          float wide = column.z * (0.3 + 0.7 * h) * seed.y * seed.y;              // a cone, most motes near its core
          float a = seed.x * 6.283 + uTime * 0.1 + h * 3.0;
          vec3 p = position + vec3(cos(a) * wide, column.x + h * tall, sin(a) * wide);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = -mv.z;
          float size = (2.4 + 3.0 * seed.w) * (1.0 + smoothstep(300.0, 2500.0, dist) * 2.5);
          ${FX.GLSL.pointSize}
          gl_PointSize = max(gl_PointSize, 1.5);
          vB = column.w * smoothstep(0.0, 0.08, h) * smoothstep(1.0, 0.85, h)
             * smoothstep(40.0, 200.0, dist)                                       // none round the glider: nothing in the way of the view
             * (0.6 + 0.4 * sin(uTime * 1.1 + seed.x * 30.0));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uGold;
        varying float vB;
        void main() {
          ${FX.GLSL.softDot}
          gl_FragColor = vec4(uGold * dot_ * vB * 0.7, 1.0);
          #include <encodings_fragment>
        }`
    });

    function paint() {
      if (!points) return;
      for (let k = 0; k < count; k++) for (let i = 0; i < PER; i++) glow[(k * PER + i) * 4 + 3] = k === target ? PICKED : BASE;
      points.geometry.attributes.column.needsUpdate = true;
    }

    return FX.extend(P, {
      setThermals(list) {
        if (points) {
          P.group.remove(points);
          points.geometry.dispose();
          points = null;
        }
        count = list ? list.length : 0;
        birds.setThermals(count ? list.map(t => ({ x: t.x, z: t.z, r: t.r, y0: t.ground, top: t.top })) : null, 2);
        if (!count) return;
        const n = count * PER,
          rnd = FX.rand(21),
          seed = new Float32Array(n * 4),
          centre = new Float32Array(n * 3);
        glow = new Float32Array(n * 4);
        list.forEach((t, k) => {
          for (let i = 0; i < PER; i++) {
            const j = k * PER + i;
            seed.set([rnd(), rnd(), rnd(), rnd()], j * 4);
            glow.set([t.ground, t.top, t.r, BASE], j * 4);
            centre.set([t.x, 0, t.z], j * 3);
          }
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(centre, 3));
        geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
        geo.setAttribute('column', new THREE.BufferAttribute(glow, 4));
        points = new THREE.Points(geo, mat);
        points.frustumCulled = false;
        P.group.add(points);
        paint();
      },
      setTarget(i) {
        if (i === target) return;
        target = i;
        paint();
      },
      update(dt, ctx) {
        birds.update(dt, ctx);
      },
      company: () => birds.company() // (birds.js: how near each hawk of the glider's company is)
    });
  };
})();
