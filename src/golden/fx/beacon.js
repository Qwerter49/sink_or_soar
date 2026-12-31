/* Golden Hour effects: the goal of the run, and the fireworks for reaching it.
   - the beacon: a stone tower with a great fire at the Point, under a pillar of light to the clouds that shows from the start of the
     course, 16 km away, and grows richer as the glider closes in
   - fireworks: shells of sparks, for the finish
   Uses: core.js, fire.js (FX = SW.goldenFx), THREE r128.   Used by: stage.js.

     const beacon = FX.beacon({ parent: scene, x, y, z });      // y: the ground at the Point
     beacon.update(dt, { camera, towerSeen: 4000 });            // each frame: sets how rich it is from the distance
     beacon.reach();                                            // the run is won: the fire and the pillar surge, and stay high

     const fw = FX.fireworks({ parent: scene });
     fw.shell(x, y, z);                 // one shell bursts there (colour picked in turn; or pass a THREE.Color as the 4th argument)
     fw.show(x, y, z, 14);              // a show: shells for 14 s in the sky round that point (thick at first, then thinning, then a finale)
     fw.spark(x, y, z, vx, vy, vz, color, 0.6, 0.16);   // one small spark: life s, size as a share of a shell's spark
     fw.update(dt);

   The tower is about 22 m tall. The pillar is PILLAR_TALL high and never thinner than 6 pixels (fire.js). The star at its foot is a point
   that never gets smaller than 22 pixels, which is what is seen from 16 km. */
(function () {
  'use strict';
  const FX = SW.goldenFx;
  const PILLAR_TALL = 2200;

  FX.beacon = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'beacon'),
      phone = P.quality === 'phone',
      g = P.group;
    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);

    /* ---------- The tower ---------- */
    // (its parts are collected and made one mesh below: FX.mergeMeshes)
    const stone = new THREE.MeshLambertMaterial({ color: 0x9a9388 }),
      darkStone = new THREE.MeshLambertMaterial({ color: 0x6f6a62 }),
      iron = new THREE.MeshLambertMaterial({ color: 0x2b2824 });
    const parts = [];
    const add = (geo, mat, y) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      parts.push(m);
      return m;
    };
    add(new THREE.CylinderGeometry(5.6, 6.4, 2.2, 10), darkStone, 1.1); // the foot
    add(new THREE.CylinderGeometry(3.1, 4.6, 15, 10), stone, 9.7); // the shaft
    add(new THREE.CylinderGeometry(4.5, 3.1, 1.4, 10), darkStone, 17.9); // the gallery
    for (let i = 0; i < 10; i++) {
      // its parapet: ten blocks with gaps
      const a = (i / 10) * 6.283,
        block = add(new THREE.BoxGeometry(1.5, 1.1, 0.7), stone, 19.15);
      block.position.x = Math.cos(a) * 4.1;
      block.position.z = Math.sin(a) * 4.1;
      block.rotation.y = -a + Math.PI / 2;
    }
    add(new THREE.CylinderGeometry(2.6, 1.3, 1.5, 12, 1, true), iron, 19.6); // the fire bowl

    /* ---------- The fire and the light ---------- */
    const FIRE_Y = 19.8;
    const flame = FX.flame({ width: 6, height: 10, planes: phone ? 2 : 4, seed: 4 });
    flame.position.y = FIRE_Y;
    const embers = FX.embers({ count: phone ? 40 : 140, radius: 2.2, height: 60, size: 0.45, seed: 9 });
    embers.position.y = FIRE_Y;
    const pillar = FX.pillar({ radius: 9, height: PILLAR_TALL, color: FX.COLORS.gold, minPx: 6 });
    pillar.position.y = FIRE_Y;
    const glow = FX.groundGlow({ size: 70, color: FX.COLORS.amber });
    g.add(flame, embers, pillar, glow);

    // the star: one point, drawn at least 14 px across, with rays that turn
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, FIRE_Y + 4, 0]), 3));
    const starMat = FX.glowMaterial({
      uniforms: {
        uTime: FX.u.time,
        uPx: FX.u.px,
        uMaxPx: { value: phone ? 90 : 170 },
        uPower: { value: 1 },
        uGold: { value: FX.COLORS.gold },
        uWhite: { value: FX.COLORS.white }
      },
      vertexShader: `
        uniform float uPx, uMaxPx, uPower;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float size = 26.0 * (0.7 + 0.3 * min(uPower, 2.0));
          ${FX.GLSL.pointSize}
          gl_PointSize = max(gl_PointSize, 22.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime, uPower;
        uniform vec3 uGold, uWhite;
        void main() {
          vec2 pc = gl_PointCoord - 0.5;
          float d = length(pc) * 2.0;
          if (d > 1.0) discard;
          float a = atan(pc.y, pc.x);
          float rays = pow(abs(cos(a * 2.0 + uTime * 0.5)), 20.0) * pow(1.0 - d, 1.3) + pow(abs(cos(a * 4.0 - uTime * 0.3)), 30.0) * pow(1.0 - d, 2.5) * 0.6;
          float halo = pow(1.0 - d, 3.0);
          float core = smoothstep(0.22, 0.02, d);
          float beat = 0.85 + 0.15 * sin(uTime * 2.4);
          gl_FragColor = vec4((uGold * (halo * 0.8 + rays) + uWhite * core * 2.5) * beat * min(uPower, 2.0), 1.0);
          #include <encodings_fragment>
        }`
    });
    const star = new THREE.Points(starGeo, starMat);
    star.frustumCulled = false;
    g.add(star);

    // two lighthouse beams that sweep round, shown once the glider is within a few km
    const beamGeo = new THREE.PlaneGeometry(900, 14);
    beamGeo.translate(450, 0, 0);
    const beamMat = FX.glowMaterial({
      uniforms: { uPower: { value: 0 }, uGold: { value: FX.COLORS.gold } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uPower;
        uniform vec3 uGold;
        varying vec2 vUv;
        void main() {
          float across = 1.0 - abs(vUv.y - 0.5) * 2.0;
          gl_FragColor = vec4(uGold * across * across * pow(1.0 - vUv.x, 2.0) * min(uPower, 1.5) * 0.12, 1.0);
          #include <encodings_fragment>
        }`
    });
    const beams = new THREE.Group();
    beams.position.y = FIRE_Y + 4;
    for (let i = 0; i < 4; i++) {
      // each beam is a cross of two sheets, so that it shows from above as well
      const b = new THREE.Mesh(beamGeo, beamMat);
      b.rotation.set(i & 1 ? Math.PI / 2 : 0, i & 2 ? Math.PI : 0, 0);
      b.frustumCulled = false;
      b.matrixAutoUpdate = true;
      beams.add(b);
    }
    g.add(beams);

    const tower = FX.mergeMeshes(parts); // the stone, as one mesh; left out far away (its light never is)
    g.add(tower);

    let reached = 0,
      near = 0;
    const _v = new THREE.Vector3();
    return FX.extend(P, {
      reach() {
        reached = 1;
      },
      reset() {
        reached = 0;
      },
      /* 0 far away .. 1 at the tower: how rich the beacon is drawn. */
      get near() {
        return near;
      },
      update(dt, ctx) {
        const dist = ctx && ctx.camera ? _v.copy(ctx.camera.position).sub(g.position).length() : 1e4;
        near = Math.max(0, Math.min(1, 1 - (dist - 300) / 5000)); // richer from 5 km in
        const close = dist < ((ctx && ctx.towerSeen) || 4000); // the tower and its fire are left out beyond this; the light never is
        const surge = reached * 1.2;
        flame.power = 0.9 + 0.5 * near + surge;
        embers.power = 0.5 + near + surge;
        glow.power = 0.6 + 0.6 * near + surge * 0.4;
        pillar.power = 1.6 + 1.2 * near + surge * 2;
        starMat.uniforms.uPower.value = 0.9 + 0.5 * near + surge;
        beamMat.uniforms.uPower.value = Math.max(0, near - 0.25) * 1.3 + surge;
        beams.visible = beamMat.uniforms.uPower.value > 0.01;
        beams.rotation.y += dt * (0.35 + reached * 0.5);
        tower.visible = flame.visible = embers.visible = glow.visible = close;
      }
    });
  };

  /* ---------- Fireworks ---------- */
  FX.fireworks = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'fireworks'),
      phone = P.quality === 'phone',
      MAX = opts.max || (phone ? 600 : 3400),
      PER = phone ? 50 : 170, // sparks in a shell
      GRAVITY = 7,
      LIFE = 2.6;
    const palette = [
      FX.COLORS.gold,
      FX.COLORS.rose,
      FX.COLORS.white,
      FX.COLORS.amber,
      new THREE.Color(0.1, 0.6, 1.0),
      new THREE.Color(0.25, 1.0, 0.2)
    ];
    const pos = new Float32Array(MAX * 3),
      col = new Float32Array(MAX * 3),
      look = new Float32Array(MAX * 2), // size (m), brightness
      vel = new Float32Array(MAX * 3),
      age = new Float32Array(MAX).fill(99),
      span = new Float32Array(MAX).fill(1),
      scale = new Float32Array(MAX).fill(1); // a shell's spark is 1; a wingtip spark is small
    let next = 0,
      turn = 0,
      alive = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('look', new THREE.BufferAttribute(look, 2));
    const mat = FX.glowMaterial({
      uniforms: { uPx: FX.u.px, uMaxPx: { value: 48 } },
      vertexShader: `
        attribute vec3 color;
        attribute vec2 look;
        uniform float uPx, uMaxPx;
        varying vec3 vC;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float size = look.x;
          ${FX.GLSL.pointSize}
          gl_PointSize = max(gl_PointSize, 2.6 * step(0.001, look.y));
          vC = color * look.y;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vC;
        void main() {
          ${FX.GLSL.softDot}
          gl_FragColor = vec4(vC * (dot_ + smoothstep(0.4, 0.0, d) * 2.0) * 2.2, 1.0);
          #include <encodings_fragment>
        }`
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.visible = false;
    P.group.add(pts);

    function shell(x, y, z, color) {
      const c = color || palette[turn++ % palette.length],
        speed = 62 + Math.random() * 26,
        ringOnly = Math.random() < 0.25; // some shells are a flat ring
      const tilt = Math.random() * 3;
      for (let k = 0; k < PER; k++) {
        const i = next;
        next = (next + 1) % MAX;
        let u = Math.random() * 2 - 1;
        const a = Math.random() * 6.283;
        if (ringOnly) u *= 0.08;
        const r = Math.sqrt(1 - u * u),
          v = speed * (ringOnly ? 1 : 0.75 + Math.random() * 0.25);
        let vx = r * Math.cos(a) * v,
          vy = u * v,
          vz = r * Math.sin(a) * v;
        if (ringOnly) {
          // tip the ring over
          const cy = Math.cos(tilt),
            sy = Math.sin(tilt),
            t = vy * cy - vz * sy;
          vz = vy * sy + vz * cy;
          vy = t;
        }
        pos.set([x, y, z], i * 3);
        vel.set([vx, vy, vz], i * 3);
        // most sparks take the shell's colour; one in eight is white-hot
        const cc = k % 8 === 0 ? FX.COLORS.white : c;
        col.set([cc.r, cc.g, cc.b], i * 3);
        age[i] = 0;
        scale[i] = 1;
        span[i] = LIFE * (0.7 + Math.random() * 0.5);
      }
      alive = Math.max(alive, LIFE * 1.3);
    }

    /* One spark at (x, y, z) with velocity (vx, vy, vz) m/s: for sparks off a wingtip (stage.js). It lives about `life` s. */
    function spark(x, y, z, vx, vy, vz, color, life, size) {
      const i = next;
      next = (next + 1) % MAX;
      pos.set([x, y, z], i * 3);
      vel.set([vx, vy, vz], i * 3);
      col.set([color.r, color.g, color.b], i * 3);
      age[i] = 0;
      scale[i] = size || 0.16; // (x a shell spark's 5 m glow)
      span[i] = life || 0.6;
      alive = Math.max(alive, span[i] * 1.3);
    }

    const shows = []; // [{ x, y, z, left, total, wait }]
    return FX.extend(P, {
      shell,
      spark,
      show(x, y, z, seconds) {
        shows.push({ x, y, z, left: seconds || 12, total: seconds || 12, wait: 0 });
      },
      stop() {
        shows.length = 0;
      },
      update(dt) {
        for (let k = shows.length - 1; k >= 0; k--) {
          const s = shows[k];
          s.left -= dt;
          s.wait -= dt;
          if (s.left <= 0) {
            // the finale: a ring of shells at once
            for (let j = 0; j < (phone ? 3 : 7); j++)
              shell(s.x + Math.cos(j * 0.9) * 90, s.y + 40 + (j % 3) * 35, s.z + Math.sin(j * 0.9) * 90);
            shows.splice(k, 1);
            continue;
          }
          if (s.wait <= 0) {
            const f = 1 - s.left / s.total; // thick at first, thinning
            s.wait = (phone ? 0.55 : 0.22) + f * 0.5 + Math.random() * 0.25;
            const a = Math.random() * 6.283,
              r = 30 + Math.random() * 130;
            shell(s.x + Math.cos(a) * r, s.y + 20 + Math.random() * 110, s.z + Math.sin(a) * r);
          }
        }
        if (alive <= 0) {
          pts.visible = false;
          return;
        }
        alive -= dt;
        pts.visible = true;
        const drag = Math.exp(-1.3 * dt);
        for (let i = 0; i < MAX; i++) {
          if (age[i] > span[i]) {
            look[i * 2 + 1] = 0;
            continue;
          }
          age[i] += dt;
          const o = i * 3,
            f = age[i] / span[i];
          vel[o] *= drag;
          vel[o + 1] = vel[o + 1] * drag - GRAVITY * dt;
          vel[o + 2] *= drag;
          pos[o] += vel[o] * dt;
          pos[o + 1] += vel[o + 1] * dt;
          pos[o + 2] += vel[o + 2] * dt;
          look[i * 2] = 5.0 * scale[i] * (1 - f * 0.5);
          // bright, then a twinkle as it dies
          look[i * 2 + 1] = f >= 1 ? 0 : (1 - f * f) * (f > 0.6 ? 0.55 + 0.45 * Math.sin(age[i] * 40 + i) : 1);
        }
        geo.attributes.position.needsUpdate = geo.attributes.look.needsUpdate = geo.attributes.color.needsUpdate = true;
      }
    });
  };
})();
