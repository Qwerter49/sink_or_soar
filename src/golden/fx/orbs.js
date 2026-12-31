/* Golden Hour effects: the light you collect. Glowing motes that hang in the air, and the burst of sparks that streams into the glider
   when one is taken.
   Uses: core.js (FX), THREE r128.   Used by: the Golden Hour mode.

     const orbs = FX.orbs({ parent: scene, max: 1500 });
     const id = orbs.add(x, y, z, 'mote');        // 'mote' (small, common) or 'sun' (large, rare, worth more)
     orbs.update(dt, { pilot: S.pos });           // each frame; pilot is where the sparks of a taken orb fly to
     const got = orbs.collectNear(S.pos, 9);      // takes every orb within 9 m: returns [{ id, kind }], [] when none
     orbs.collect(id);                            // or take one yourself
     orbs.markNext(id, 1);                        // ripples round the orb to take next (-1: none)
     orbs.reset();                                // all orbs back (a new run); orbs.clear() removes them all

   Costs: two draw calls for all orbs (a dark disc behind each, then the light) and one for all sparks. Positions never change after add(), the bobbing and twinkling are in the
   shader. To change the look: SIZE (metres across the glow), the colours in FX.COLORS, and the star rays in the fragment shader. */
(function () {
  'use strict';
  const FX = SW.goldenFx;
  const SIZE = { mote: 7.5, sun: 16 }; // metres across the whole glow; the bright core is about a quarter of it
  const SPARKS_PER = { mote: 10, sun: 28 };
  const SPARK_LIFE = 0.75; // seconds from the orb to the glider

  FX.orbs = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'orbs'),
      phone = P.quality === 'phone',
      max = opts.max || 1500;

    /* ---------- The orbs: one point each ---------- */
    const pos = new Float32Array(max * 3),
      look = new Float32Array(max * 3); // size (m), phase (0..1), shown (0 or 1)
    const kinds = new Array(max).fill(null);
    let count = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('look', new THREE.BufferAttribute(look, 3));
    geo.setDrawRange(0, 0);
    const mat = FX.glowMaterial({
      uniforms: {
        uTime: FX.u.time,
        uPx: FX.u.px,
        uMaxPx: { value: phone ? 110 : 320 },
        uGold: { value: FX.COLORS.gold },
        uWhite: { value: FX.COLORS.white }
      },
      vertexShader: `
        attribute vec3 look;
        uniform float uTime, uPx, uMaxPx;
        varying float vPhase, vBig, vFade;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 1.3 + look.y * 6.283) * 0.6;               // a slow bob, half a metre
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float pulse = 1.0 + 0.12 * sin(uTime * 3.1 + look.y * 40.0);
          // drawn larger with distance (up to 3 x at 700 m), so that the trail ahead reads as a string of lights and not as specks
          float size = look.x * pulse * look.z * (1.0 + 2.0 * smoothstep(50.0, 700.0, -mv.z));
          ${FX.GLSL.pointSize}
          // far orbs keep a few pixels so that the line of them can be read from a distance
          gl_PointSize = max(gl_PointSize, look.z * (look.x > 8.0 ? 9.0 : 6.0));
          vPhase = look.y;
          vBig = step(8.0, look.x);
          vFade = look.z * smoothstep(2.0, 7.0, -mv.z);                  // gone just before it would fill the screen
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uGold, uWhite;
        varying float vPhase, vBig, vFade;
        void main() {
          vec2 pc = gl_PointCoord - 0.5;
          float d = length(pc) * 2.0;
          if (d > 1.0 || vFade <= 0.0) discard;
          float halo = pow(1.0 - d, 2.0) * 1.3;
          float core = smoothstep(0.42, 0.14, d);
          // four slowly turning rays; the large orbs have eight
          float a = atan(pc.y, pc.x) + uTime * (0.4 + vBig * 0.3) + vPhase * 6.283;
          float rays = pow(abs(cos(a * (2.0 + vBig * 2.0))), 14.0) * pow(1.0 - d, 1.5) * (0.5 + vBig * 0.4);
          vec3 c = uGold * (halo + rays) + uWhite * core * 3.2;
          gl_FragColor = vec4(c * vFade, 1.0);
          #include <encodings_fragment>
        }`
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 2;
    /* A soft dark disc behind each light, drawn first: light added to a bright sky near the sun hardly shows, so the sky is dimmed a
       little round the orb. SHADE is how dark (0 = none). */
    const SHADE = 0.42;
    const shadeMat = FX.shader({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: { uTime: FX.u.time, uPx: FX.u.px, uMaxPx: { value: phone ? 110 : 320 } },
      vertexShader: `
        attribute vec3 look;
        uniform float uTime, uPx, uMaxPx;
        varying float vFade;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 1.3 + look.y * 6.283) * 0.6;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float size = look.x * 0.8 * look.z * (1.0 + 2.0 * smoothstep(50.0, 700.0, -mv.z));
          ${FX.GLSL.pointSize}
          gl_PointSize = max(gl_PointSize, look.z * 5.0);
          vFade = look.z * smoothstep(4.0, 14.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying float vFade;
        void main() {
          ${FX.GLSL.softDot}
          if (vFade <= 0.0) discard;
          gl_FragColor = vec4(0.05, 0.03, 0.02, sqrt(dot_) * vFade * ${SHADE.toFixed(2)});
        }`
    });
    const shade = new THREE.Points(geo, shadeMat);
    shade.frustumCulled = false;
    shade.renderOrder = 1;
    P.group.add(shade, points);

    /* ---------- The sparks of a taken orb ---------- */
    const SMAX = phone ? 160 : 480;
    const sPos = new Float32Array(SMAX * 3),
      sLook = new Float32Array(SMAX * 2); // size (m), brightness
    const sparks = []; // live ones: { i, x, y, z, vx, vy, vz, age }
    const free = [];
    for (let i = SMAX - 1; i >= 0; i--) free.push(i);
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sGeo.setAttribute('look', new THREE.BufferAttribute(sLook, 2));
    const sMat = FX.glowMaterial({
      uniforms: { uPx: FX.u.px, uMaxPx: { value: 64 }, uGold: { value: FX.COLORS.gold }, uWhite: { value: FX.COLORS.white } },
      vertexShader: `
        attribute vec2 look;
        uniform float uPx, uMaxPx;
        varying float vB;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float size = look.x;
          ${FX.GLSL.pointSize}
          gl_PointSize = max(gl_PointSize, 2.0 * step(0.001, look.y));
          vB = look.y;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uGold, uWhite;
        varying float vB;
        void main() {
          ${FX.GLSL.softDot}
          if (vB <= 0.0) discard;
          gl_FragColor = vec4(mix(uGold, uWhite, dot_) * dot_ * vB * 1.6, 1.0);
          #include <encodings_fragment>
        }`
    });
    const sparkPoints = new THREE.Points(sGeo, sMat);
    sparkPoints.frustumCulled = false;
    P.group.add(sparkPoints);

    /* ---------- The marker of the next light to take: rings of light that open round it, like a ripple ---------- */
    const markGeo = new THREE.BufferGeometry();
    markGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
    const markMat = FX.glowMaterial({
      uniforms: {
        uTime: FX.u.time,
        uPx: FX.u.px,
        uMaxPx: { value: phone ? 120 : 260 },
        uPower: { value: 0 },
        uGold: { value: FX.COLORS.gold }
      },
      vertexShader: `
        uniform float uPx, uMaxPx;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float size = 16.0 * (1.0 + 2.0 * smoothstep(50.0, 700.0, -mv.z));     // 16 m across; grows with distance as the lights do
          ${FX.GLSL.pointSize}
          gl_PointSize = max(gl_PointSize, 26.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime, uPower;
        uniform vec3 uGold;
        void main() {
          vec2 pc = gl_PointCoord - 0.5;
          float d = length(pc) * 2.0;
          if (d > 1.0 || uPower <= 0.0) discard;
          // two rings, half a beat apart, each opening from the light and fading at the rim
          float r1 = fract(uTime * 0.9), r2 = fract(uTime * 0.9 + 0.5);
          float rings = smoothstep(0.09, 0.0, abs(d - r1)) * (1.0 - r1) + smoothstep(0.09, 0.0, abs(d - r2)) * (1.0 - r2);
          gl_FragColor = vec4(uGold * rings * uPower * 1.6, 1.0);
          #include <encodings_fragment>
        }`
    });
    const mark = new THREE.Points(markGeo, markMat);
    mark.frustumCulled = false;
    mark.renderOrder = 3;
    mark.visible = false;
    P.group.add(mark);

    function burst(i) {
      const n = Math.round(SPARKS_PER[kinds[i]] * (phone ? 0.5 : 1));
      for (let k = 0; k < n && free.length; k++) {
        // thrown outwards evenly over a ball, at 6 to 16 m/s
        const u = Math.random() * 2 - 1,
          a = Math.random() * 6.283,
          r = Math.sqrt(1 - u * u),
          v = 6 + Math.random() * 10;
        sparks.push({
          i: free.pop(),
          x: pos[i * 3],
          y: pos[i * 3 + 1],
          z: pos[i * 3 + 2],
          vx: r * Math.cos(a) * v,
          vy: u * v,
          vz: r * Math.sin(a) * v,
          age: -Math.random() * 0.12
        });
      }
    }

    const fx = FX.extend(P, {
      get count() {
        return count;
      },
      add(x, y, z, kind) {
        if (count >= max) return -1;
        const i = count++;
        kinds[i] = kind === 'sun' ? 'sun' : 'mote';
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = z;
        look[i * 3] = SIZE[kinds[i]];
        look[i * 3 + 1] = (i * 0.618034) % 1;
        look[i * 3 + 2] = 1;
        geo.attributes.position.needsUpdate = geo.attributes.look.needsUpdate = true;
        geo.setDrawRange(0, count);
        return i;
      },
      shown: i => i >= 0 && i < count && look[i * 3 + 2] > 0,
      kind: i => kinds[i],
      /* Where orb i is: fills and returns the Vector3 `out`. */
      position: (i, out) => out.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]),
      collect(i) {
        if (!fx.shown(i)) return false;
        look[i * 3 + 2] = 0;
        geo.attributes.look.needsUpdate = true;
        burst(i);
        return true;
      },
      collectNear(p, radius) {
        const got = [],
          r2 = radius * radius;
        for (let i = 0; i < count; i++) {
          if (look[i * 3 + 2] <= 0) continue;
          const dx = pos[i * 3] - p.x,
            dy = pos[i * 3 + 1] - p.y,
            dz = pos[i * 3 + 2] - p.z;
          if (dx * dx + dy * dy + dz * dz > r2) continue;
          got.push({ id: i, kind: kinds[i] });
          fx.collect(i);
        }
        return got;
      },
      /* Marks orb i as the next one to take (ripples round it); -1 or a taken orb: no mark. power 0..1. */
      markNext(i, power) {
        const on = fx.shown(i) && power > 0.01;
        mark.visible = on;
        if (!on) return;
        mark.position.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
        markMat.uniforms.uPower.value = power;
      },
      reset() {
        for (let i = 0; i < count; i++) look[i * 3 + 2] = 1;
        geo.attributes.look.needsUpdate = true;
      },
      clear() {
        count = 0;
        geo.setDrawRange(0, 0);
      },
      /* ctx.pilot (Vector3): where the sparks fly to. Without it they just scatter and fade. */
      update(dt, ctx) {
        const target = ctx && ctx.pilot;
        for (let k = sparks.length - 1; k >= 0; k--) {
          const s = sparks[k];
          s.age += dt;
          const f = Math.max(0, s.age) / SPARK_LIFE;
          if (f >= 1) {
            sLook[s.i * 2 + 1] = 0;
            free.push(s.i);
            sparks.splice(k, 1);
            continue;
          }
          // scatter first, then get drawn in: the pull grows with the square of the age
          const drag = Math.exp(-3 * dt);
          s.vx *= drag;
          s.vy *= drag;
          s.vz *= drag;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.z += s.vz * dt;
          if (target) {
            const pull = Math.min(1, f * f * 14 * dt + (f > 0.85 ? 0.5 : 0));
            s.x += (target.x - s.x) * pull;
            s.y += (target.y - s.y) * pull;
            s.z += (target.z - s.z) * pull;
          }
          sPos[s.i * 3] = s.x;
          sPos[s.i * 3 + 1] = s.y;
          sPos[s.i * 3 + 2] = s.z;
          sLook[s.i * 2] = 1.6 * (1 - f * 0.6);
          sLook[s.i * 2 + 1] = s.age < 0 ? 0 : 1 - f * f;
        }
        sGeo.attributes.position.needsUpdate = sGeo.attributes.look.needsUpdate = true;
      }
    });
    return fx;
  };
})();
