/* Golden Hour effects: a camp on the ridge. Tents, a campfire with sparks and smoke, a string of lanterns, a windsock, and a shaft of
   light that marks it from far away. A camp starts quiet (embers, a cool shaft) and comes alive when the pilot reaches it.
   Also the gate of light across the course at a camp (FX.gate, at the end of this file).
   Uses: core.js, fire.js (FX = SW.goldenFx), THREE r128.   Used by: stage.js.

     const camp = FX.camp({ parent: scene, x, y, z, seed: 3, heading: 0, tents: 3, beam: true });
       y is the ground height there. The camp is about 16 m across and is built flat: put it on a level spot.
       heading (radians) turns the whole camp; seed changes the tent colours and layout.
     camp.setLit(true);          // reached: the fire flares up, lanterns and tents light, the shaft turns gold. setLit(false) puts it back.
     camp.update(dt, { wind: { x, z } });   // each frame (eases the lighting up, swings the windsock into the wind)

   The solid parts use Lambert materials, so they take the game's sun and sky light. */
(function () {
  'use strict';
  const FX = SW.goldenFx;
  const TENT_COLORS = [0xd9622b, 0x2f8f83, 0xe8d9b0, 0xb5363a, 0x3b5fa8, 0xd9a02b];

  /* An A-frame tent: a prism lying along z, with a door flap cut in the front. length, width, height in metres. */
  function tentGeometry(length, width, height) {
    const l = length / 2,
      w = width / 2,
      v = [
        // two sloping sides
        -w,
        0,
        -l,
        -w,
        0,
        l,
        0,
        height,
        l,
        -w,
        0,
        -l,
        0,
        height,
        l,
        0,
        height,
        -l,
        w,
        0,
        l,
        w,
        0,
        -l,
        0,
        height,
        -l,
        w,
        0,
        l,
        0,
        height,
        -l,
        0,
        height,
        l,
        // back wall
        w,
        0,
        -l,
        -w,
        0,
        -l,
        0,
        height,
        -l,
        // front wall, in two halves that leave a doorway
        -w,
        0,
        l,
        -w * 0.3,
        0,
        l,
        0,
        height,
        l,
        w * 0.3,
        0,
        l,
        w,
        0,
        l,
        0,
        height,
        l
      ];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
    g.computeVertexNormals();
    return g;
  }

  FX.camp = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'camp'),
      phone = P.quality === 'phone',
      rnd = FX.rand((opts.seed || 1) * 977),
      g = P.group;
    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    g.rotation.y = opts.heading || 0;

    // The solid parts are collected in two lists and each list becomes one mesh (FX.mergeMeshes): the tents, which glow when the camp
    // is lit, and everything else.
    const lambert = color => new THREE.MeshLambertMaterial({ color });
    const wood = lambert(0x5a3d26),
      stone = lambert(0x8a857c),
      dark = lambert(0x2a2622);
    const solids = [],
      tents = [];

    /* ---------- Tents, in an arc round the fire, doors towards it ---------- */
    const nTents = opts.tents || 3,
      arc0 = rnd() * 6.283;
    for (let i = 0; i < nTents; i++) {
      const a = arc0 + (i - (nTents - 1) / 2) * 0.95,
        r = 6.2 + rnd() * 1.2,
        color = TENT_COLORS[Math.floor(rnd() * TENT_COLORS.length)];
      const tent = new THREE.Mesh(tentGeometry(3.3 + rnd() * 0.6, 2.5, 1.75), lambert(color));
      tent.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      tent.lookAt(0, 0, 0); // +z, the door end, towards the fire
      tents.push(tent);
    }
    const tentMesh = FX.mergeMeshes(tents, { emissive: new THREE.Color(1, 0.55, 0.2), emissiveIntensity: 0 }); // lamplight inside, when lit
    g.add(tentMesh);

    /* ---------- The campfire ---------- */
    const fire = new THREE.Group();
    g.add(fire);
    const stoneGeo = new THREE.DodecahedronGeometry(0.28, 0);
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Mesh(stoneGeo, stone),
        a = (i / 9) * 6.283;
      s.position.set(Math.cos(a) * 1.0, 0.12, Math.sin(a) * 1.0);
      s.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      s.scale.setScalar(0.8 + rnd() * 0.5);
      solids.push(s);
    }
    const logGeo = new THREE.CylinderGeometry(0.1, 0.12, 1.5, 6);
    for (let i = 0; i < 4; i++) {
      const log = new THREE.Mesh(logGeo, i < 2 ? wood : dark);
      log.rotation.set(0, (i / 4) * Math.PI, Math.PI / 2 - 0.5);
      log.position.y = 0.4;
      solids.push(log);
    }
    const flame = FX.flame({ width: 1.9, height: 3.0, planes: phone ? 2 : 3, seed: rnd() * 10 });
    flame.position.y = 0.15;
    const embers = FX.embers({ count: phone ? 16 : 44, radius: 0.5, height: 10, seed: 5 });
    const glow = FX.groundGlow({ size: 20 });
    const smoke = FX.smoke({ count: phone ? 12 : 26, height: 50 });
    fire.add(flame, embers, glow, smoke);

    /* ---------- A string of lanterns between two poles ---------- */
    const poleGeo = new THREE.CylinderGeometry(0.05, 0.06, 3.2, 6);
    const polesAt = [new THREE.Vector3(-5.5, 0, -4.5), new THREE.Vector3(5.0, 0, -5.2)];
    polesAt.forEach(p => {
      const pole = new THREE.Mesh(poleGeo, wood);
      pole.position.set(p.x, 1.6, p.z);
      solids.push(pole);
    });
    const N_LAMPS = phone ? 6 : 10,
      lampPos = new Float32Array(N_LAMPS * 3);
    for (let i = 0; i < N_LAMPS; i++) {
      const f = (i + 0.5) / N_LAMPS,
        sag = 4 * f * (1 - f) * 0.9; // the cord hangs 0.9 m in the middle
      lampPos.set([polesAt[0].x + (polesAt[1].x - polesAt[0].x) * f, 3.15 - sag, polesAt[0].z + (polesAt[1].z - polesAt[0].z) * f], i * 3);
    }
    const lampGeo = new THREE.BufferGeometry();
    lampGeo.setAttribute('position', new THREE.BufferAttribute(lampPos, 3));
    const lampMat = FX.glowMaterial({
      uniforms: {
        uPx: FX.u.px,
        uMaxPx: { value: 60 },
        uPower: { value: 0 },
        uGold: { value: FX.COLORS.gold },
        uWhite: { value: FX.COLORS.white }
      },
      vertexShader: `
        uniform float uPx, uMaxPx;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float size = 0.8;
          ${FX.GLSL.pointSize}
          gl_PointSize = max(gl_PointSize, 2.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uPower;
        uniform vec3 uGold, uWhite;
        void main() {
          ${FX.GLSL.softDot}
          gl_FragColor = vec4((uGold * dot_ * 0.8 + uWhite * smoothstep(0.3, 0.1, d) * 1.5) * uPower, 1.0);
          #include <encodings_fragment>
        }`
    });
    const lamps = new THREE.Points(lampGeo, lampMat);
    lamps.frustumCulled = false;
    g.add(lamps);

    /* ---------- A windsock ---------- */
    const sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 6, 6), lambert(0xd8d8d8));
    sockPole.position.set(7.5, 3, 5.5);
    const sockGeo = new THREE.CylinderGeometry(0.42, 0.16, 2.4, 10, 1, true);
    sockGeo.rotateZ(-Math.PI / 2); // lies along +x, the wide mouth at the pole
    sockGeo.translate(1.2, 0, 0);
    const sock = new THREE.Mesh(sockGeo, new THREE.MeshLambertMaterial({ color: 0xff6a1f, side: THREE.DoubleSide }));
    sock.position.set(7.5, 5.8, 5.5);
    solids.push(sockPole);
    g.add(sock, FX.mergeMeshes(solids));

    /* ---------- The shaft of light ---------- */
    let beam = null;
    if (opts.beam !== false) {
      beam = FX.pillar({ radius: 2.2, height: opts.beamHeight || 260, color: FX.COLORS.dusk });
      g.add(beam);
    }

    let lit = false,
      level = 0, // eased 0..1
      flare = 0, // the extra burst right after lighting
      time = 0;
    const _c = new THREE.Color();

    function apply() {
      const fireP = 0.28 + 0.72 * level + flare * 0.9;
      flame.power = fireP;
      embers.power = 0.25 + 0.75 * level + flare;
      glow.power = 0.3 + 0.7 * level + flare * 0.5;
      smoke.power = 0.5 + 0.5 * level;
      lampMat.uniforms.uPower.value = level;
      tentMesh.material.emissiveIntensity = 0.2 * level;
      if (beam) {
        beam.color.copy(_c.copy(FX.COLORS.dusk).lerp(FX.COLORS.gold, level));
        beam.power = 0.8 + 0.5 * level + flare * 1.5;
      }
    }
    apply();

    return FX.extend(P, {
      get lit() {
        return lit;
      },
      setLit(on) {
        if (on && !lit) flare = 1;
        lit = !!on;
      },
      update(dt, ctx) {
        time += dt;
        level += ((lit ? 1 : 0) - level) * Math.min(1, dt * 2.5);
        flare = Math.max(0, flare - dt * 0.9);
        apply();
        // the sock points downwind and swings a little; the camp's own heading is taken off again
        const w = ctx && ctx.wind;
        const dir = w ? Math.atan2(-w.z, w.x) - g.rotation.y : 0;
        sock.rotation.y = dir + Math.sin(time * 1.7) * 0.18;
        sock.rotation.z = -0.25 + Math.sin(time * 2.3) * 0.08;
      }
    });
  };

  /* ---------- The gate at a camp ----------
     Two pillars of light, one on the rim and one out over the valley, with a band of light between them at flying height, soft at its
     edges. Crossing it sends a wave of light up from the band.

       const gate = FX.gate({ parent: scene, x, y, z, nx, nz, span: 300 });   // (x, y, z) on the rim; (nx, nz) the way out to the valley
       gate.cross();                 // the wave; the gate then stays gold.   gate.reset() makes it cool again for a new run
       gate.beckon();                // a small swell of its light, to draw the eye
       gate.update(dt);

     Height of the pillars: TALL. They are never drawn thinner than 3 pixels (fire.js), so the gate shows from 3 km. */
  const GATE_TALL = 520;
  FX.gate = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'gate'),
      g = P.group,
      span = opts.span || 300,
      nx = opts.nx || 0,
      nz = opts.nz == null ? -1 : opts.nz;
    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    const pillars = [0, 1].map(k => {
      const p = FX.pillar({ radius: 6, height: GATE_TALL, color: FX.COLORS.dusk, minPx: 3 });
      p.position.set(nx * span * k, -120, nz * span * k); // starts below the rim so that it stands on the slope
      g.add(p);
      return p;
    });
    // the band: an upright sheet from pillar to pillar. Its height is scaled by the wave.
    const bandGeo = new THREE.PlaneGeometry(span, 1);
    bandGeo.translate(span / 2, 0.5, 0);
    const bandMat = FX.glowMaterial({
      uniforms: {
        uTime: FX.u.time,
        uWave: { value: 0 },
        uLit: { value: 0 },
        uGold: { value: FX.COLORS.gold },
        uDusk: { value: FX.COLORS.dusk }
      },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uTime, uWave, uLit;
        uniform vec3 uGold, uDusk;
        varying vec2 vUv;
        void main() {
          float ends = smoothstep(0.0, 0.03, vUv.x) * smoothstep(1.0, 0.97, vUv.x);
          float up = smoothstep(0.0, 0.22, vUv.y) * pow(1.0 - vUv.y, 2.0) * 1.7;       // brightest low down, soft at both edges
          float run = 0.6 + 0.4 * sin(vUv.x * 60.0 - uTime * 5.0);                      // light running out along it
          vec3 c = mix(uDusk, uGold, uLit);
          gl_FragColor = vec4(c * ends * up * run * (0.4 + 0.3 * uLit + uWave * 0.35), 1.0);
          #include <encodings_fragment>
        }`
    });
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.rotation.y = Math.atan2(-nz, nx); // the sheet's +x along the way out
    band.frustumCulled = false;
    g.add(band);

    let lit = 0,
      target = 0,
      wave = 0,
      swell = 0;
    const _c = new THREE.Color();
    function apply() {
      _c.copy(FX.COLORS.dusk).lerp(FX.COLORS.gold, lit);
      pillars.forEach(p => {
        p.color.copy(_c);
        p.power = 1.5 + lit * 0.5 + wave * 3 + swell * 1.5;
      });
      bandMat.uniforms.uLit.value = lit;
      bandMat.uniforms.uWave.value = wave + swell * 0.6;
      band.scale.y = 18 + 70 * (1 - wave) * (wave > 0 ? 1 : 0); // the wave: the band rises 70 m as it fades
    }
    apply();
    return FX.extend(P, {
      cross() {
        target = 1;
        wave = 1;
      },
      /* A soft swell of the gate's light, without changing its colour: "this way". */
      beckon() {
        swell = 1;
      },
      reset() {
        target = lit = wave = swell = 0;
        apply();
      },
      update(dt) {
        if (lit === target && wave === 0 && swell === 0) return;
        lit += (target - lit) * Math.min(1, dt * 4);
        if (Math.abs(target - lit) < 0.004) lit = target;
        wave = Math.max(0, wave - dt / 1.3);
        swell = Math.max(0, swell - dt / 2.5);
        apply();
      }
    });
  };
})();
