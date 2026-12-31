/* Scenic Route, things drawn in the world: a landing field. A windsock on a pole that turns and fills with the wind, a wide chalk ring
   on the grass, a chalk spot in its middle to aim at, and lanterns round the spot that are lit at dusk.
   Uses: core.js, ground.js (FX = SW.scenicFx), THREE r128.   Used by: stage.js.

     const field = FX.field({ parent: scene, groundAt: SW.engine.groundAt });
     field.moveTo(x, z);                               // a new leg's field (the marks are laid on the ground there)
     field.moveTo(x, z, { own: true });                // a field with its own target and windsock: only the ring and the lanterns
     field.update(dt, { wind: { x, z }, dusk: 0 });    // wind in m/s, the way the air moves; dusk 0..1 lights the lanterns

   Sizes: RING (m, radius of the chalk ring), SPOT (m, radius of the spot), the pole is 7 m times SOCK_SIZE and stands SOCK_OUT m from the spot, off to
   one side so that nobody lands on it (beyond the spot and to the right of the way in, when moveTo is told where the way starts). The sock hangs in calm air and stands straight out at FULL m/s. */
(function () {
  'use strict';
  const FX = SW.scenicFx;
  const RING = 60,
    SPOT = 4,
    SOCK_OUT = 26,
    SOCK_SIZE = 2, // times the mast as it is built: tall enough to be seen from the way in
    FULL = 8,
    LAMPS = 8,
    LAMP_R = 14; // m from the spot

  /* The sock: a tapering sleeve along +x, in five bands, orange and white. */
  function sockMesh() {
    const bands = 5,
      len = 3.2,
      meshes = [];
    for (let i = 0; i < bands; i++) {
      const r0 = 0.5 - (0.3 * i) / bands,
        r1 = 0.5 - (0.3 * (i + 1)) / bands,
        g = new THREE.CylinderGeometry(r1, r0, len / bands, 10, 1, true);
      g.rotateZ(-Math.PI / 2);
      g.translate((len / bands) * (i + 0.5), 0, 0);
      meshes.push(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: i % 2 ? 0xf2efe6 : 0xf07a22 })));
    }
    return FX.mergeMeshes(meshes);
  }

  FX.field = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'field'),
      phone = P.quality === 'phone',
      groundAt = opts.groundAt || (() => 0);
    const sub = { parent: P.group, groundAt, quality: P.quality };
    const ring = FX.groundRing(Object.assign({ radius: RING, width: 1.4, opacity: 0.62 }, sub)),
      spot = FX.groundRing(Object.assign({ radius: SPOT, width: SPOT, opacity: 0.7 }, sub)),
      spotRing = FX.groundRing(Object.assign({ radius: SPOT * 2.2, width: 0.5, opacity: 0.6 }, sub));

    // the windsock
    const mast = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 7, 8), new THREE.MeshLambertMaterial({ color: 0xe6e6e6 }));
    pole.position.y = 3.5;
    const sock = sockMesh();
    const swing = new THREE.Group(); // turns to the wind (y), then droops (z)
    swing.position.y = 6.7;
    swing.add(sock);
    mast.add(pole, swing);
    mast.scale.setScalar(SOCK_SIZE);
    P.group.add(mast);

    // the lanterns: short posts, and one glowing point each
    const posts = new THREE.Group();
    P.group.add(posts);
    const lampPos = new Float32Array(LAMPS * 3),
      lampGeo = new THREE.BufferGeometry();
    lampGeo.setAttribute('position', new THREE.BufferAttribute(lampPos, 3));
    const lampMat = FX.glowMaterial({
      uniforms: {
        uTime: FX.u.time,
        uPx: FX.u.px,
        uMaxPx: { value: phone ? 60 : 110 },
        uPower: { value: 0 },
        uGold: { value: new THREE.Color(1.0, 0.5, 0.14) } // lantern light: warmer than the gold of the day
      },
      vertexShader: `
        uniform float uPx, uMaxPx;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float size = 2.6;
          ${FX.GLSL.pointSize}
          gl_PointSize = max(gl_PointSize, 3.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime, uPower;
        uniform vec3 uGold;
        void main() {
          ${FX.GLSL.softDot}
          if (uPower <= 0.0) discard;
          float flicker = 0.9 + 0.1 * sin(uTime * 7.0 + gl_FragCoord.x * 0.05);
          gl_FragColor = vec4(uGold * (dot_ * 0.9 + smoothstep(0.3, 0.05, d) * 1.6) * uPower * flicker, 1.0);
          #include <encodings_fragment>
        }`
    });
    const lamps = new THREE.Points(lampGeo, lampMat);
    lamps.frustumCulled = false;
    lamps.visible = false;
    P.group.add(lamps);

    let time = 0,
      heading = 0,
      fill = 0;
    return FX.extend(P, {
      // where.own: the place has a target and a windsock of its own. Only the wide ring and the lanterns are drawn there.
      // where.from: { x, z } the way to the field starts there: the windsock then stands beyond the spot and to the right as seen from
      // there, ahead of the pilot all the way in and in the picture after the landing.
      moveTo(x, z, where) {
        const own = !!(where && where.own);
        ring.moveTo(x, z);
        spot.moveTo(x, z);
        spotRing.moveTo(x, z);
        spot.group.visible = spotRing.group.visible = mast.visible = !own;
        let mx = x + SOCK_OUT * 0.8,
          mz = z + SOCK_OUT * 0.6;
        if (where && where.from) {
          const dx = x - where.from.x,
            dz = z - where.from.z,
            len = Math.hypot(dx, dz) || 1;
          mx = x + ((dx * 0.75 - dz * 0.65) / len) * SOCK_OUT;
          mz = z + ((dz * 0.75 + dx * 0.65) / len) * SOCK_OUT;
        }
        mast.position.set(mx, groundAt(mx, mz), mz);
        // new posts for the lanterns, on the ground here
        while (posts.children.length) {
          const old = posts.children[0];
          posts.remove(old);
          old.geometry.dispose();
          old.material.dispose();
        }
        const made = [];
        for (let i = 0; i < LAMPS; i++) {
          const a = (i / LAMPS) * Math.PI * 2 + 0.3,
            lx = x + Math.cos(a) * LAMP_R,
            lz = z + Math.sin(a) * LAMP_R,
            ly = groundAt(lx, lz);
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 5), new THREE.MeshLambertMaterial({ color: 0x4a3a2a }));
          post.position.set(lx, ly + 0.55, lz);
          made.push(post);
          lampPos.set([lx, ly + 1.3, lz], i * 3);
        }
        posts.add(FX.mergeMeshes(made));
        lampGeo.attributes.position.needsUpdate = true;
      },
      update(dt, ctx) {
        time += dt;
        const w = (ctx && ctx.wind) || { x: 0, z: 0 },
          speed = Math.hypot(w.x, w.z);
        // the sock points the way the air goes; it swings a little, and more in light air
        if (speed > 0.2) {
          const want = Math.atan2(-w.z, w.x);
          let d = want - heading;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          heading += d * Math.min(1, dt * 1.5);
        }
        fill += (Math.min(1, speed / FULL) - fill) * Math.min(1, dt * 2);
        swing.rotation.y = heading + Math.sin(time * 1.3) * (0.22 - 0.14 * fill);
        swing.rotation.z = -(1 - fill) * 1.25 + Math.sin(time * 2.1) * 0.06; // hangs down in calm air
        const dusk = (ctx && ctx.dusk) || 0;
        lampMat.uniforms.uPower.value = dusk;
        lamps.visible = dusk > 0.01;
      }
    });
  };
})();
