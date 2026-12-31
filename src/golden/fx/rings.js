/* Golden Hour effects: the rings to fly through. A hoop of light with a faint film across it; the next ring of a chain shines brighter,
   a ring that is flown flashes and throws off a shock ring, a missed one goes grey.
   Uses: core.js (FX = SW.goldenFx), THREE r128.   Used by: stage.js.

     const rings = FX.rings({ parent: scene });
     rings.set([{ x, y, z, nx, ny, nz, r }, ...]);     // all rings of a course; (nx, ny, nz) is the way through, r the radius (m)
     rings.state(i, 'wait' | 'next' | 'rich' | 'missed' | 'gone');   // 'next': the one to fly now; 'rich': the last of its chain, while it is next
     rings.flash(i);                                    // flown through: flash, shock ring, then gone
     rings.update(dt);

   All hoops are one draw call and all films another, however many rings there are. A hoop is never drawn thinner than MIN_PX pixels, so a
   chain reads from far away. */
(function () {
  'use strict';
  const FX = SW.goldenFx;
  const TUBE = 0.045, // the hoop's thickness as a share of its radius (0.75 m on a 17 m ring)
    MIN_PX = 3.2,
    FLASH = 0.6; // s a flown ring takes to burst
  // per state: brightness, greyness
  const LOOK = { wait: [0.45, 0], next: [1, 0], rich: [1.25, 0], missed: [0.16, 1], gone: [0, 0] };

  FX.rings = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'rings'),
      phone = P.quality === 'phone';
    let hoops = null,
      films = null,
      n = 0,
      look = null, // per ring: brightness, grey, flash (0..1), rich (0 or 1)
      states = [],
      flashing = [];

    const shared = {
      uTime: FX.u.time,
      uPx: FX.u.px,
      uGold: { value: FX.COLORS.gold },
      uAmber: { value: FX.COLORS.amber },
      uWhite: { value: FX.COLORS.white },
      uGrey: { value: new THREE.Color(0x8b8f99) }
    };
    const VERT = `
      attribute vec4 look;
      uniform float uPx;
      varying vec4 vLook;
      varying vec2 vUv;
      varying float vRim;
      void main() {
        vLook = look;
        vUv = uv;
        float grow = 1.0 + look.z * 0.9;                                  // a flown ring swells as it bursts
        vec3 p = position * grow;
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        #ifdef HOOP
          // keep the hoop MIN_PX thick on screen: push the vertex out along the tube's own normal
          float scale = length(instanceMatrix[0].xyz);
          float want = ${MIN_PX.toFixed(1)} * 0.5 * max(1.0, -mv.z) / uPx / scale;
          float extra = max(0.0, want - ${TUBE.toFixed(3)});
          mv = modelViewMatrix * instanceMatrix * vec4(p + normal * extra, 1.0);
          vec3 nrm = normalize(normalMatrix * mat3(instanceMatrix) * normal);
          vRim = abs(dot(nrm, normalize(-mv.xyz)));
        #else
          vRim = 1.0;
        #endif
        gl_Position = projectionMatrix * mv;
      }`;
    const TINT = `
      vec3 tint(float heat) {
        vec3 c = mix(uGold, uAmber, vLook.w * 0.55);                      // the rich ring is deeper, towards amber
        c = mix(c, uWhite, heat);
        return mix(c, uGrey, vLook.y);
      }`;
    const hoopMat = FX.glowMaterial({
      defines: { HOOP: 1 },
      uniforms: shared,
      vertexShader: VERT,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uGold, uAmber, uWhite, uGrey;
        varying vec4 vLook;
        varying vec2 vUv;
        varying float vRim;
        ${TINT}
        void main() {
          if (vLook.x <= 0.0) discard;
          float run = 0.75 + 0.25 * sin(vUv.x * 6.283 * 6.0 - uTime * 4.0);        // light running round the hoop
          float pulse = 1.0 + 0.25 * sin(uTime * 5.0) * step(0.9, vLook.x);         // the next ring beats
          float b = vLook.x * run * pulse * (0.5 + 0.5 * vRim) * (1.0 - vLook.z) + vLook.z * (1.0 - vLook.z) * 3.0;
          gl_FragColor = vec4(tint(0.3 * vRim * vRim + vLook.z * 0.6) * b * 1.6, 1.0);
          #include <encodings_fragment>
        }`
    });
    const filmMat = FX.glowMaterial({
      uniforms: shared,
      vertexShader: VERT,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uGold, uAmber, uWhite, uGrey;
        varying vec4 vLook;
        varying vec2 vUv;
        varying float vRim;
        ${TINT}
        void main() {
          if (vLook.x <= 0.0) discard;
          float d = length(vUv - 0.5) * 2.0;
          if (d > 1.0) discard;
          float edge = pow(d, 10.0);                                                // a soap film: clear in the middle, lit at the hoop
          float ripple = 0.5 + 0.5 * sin(d * 26.0 - uTime * 3.0);
          float b = vLook.x * (edge * 0.35 + ripple * edge * 0.2 + 0.012) * (1.0 - vLook.y * 0.7);
          b = b * (1.0 - vLook.z) + vLook.z * (1.0 - vLook.z) * (0.3 + 0.7 * d * d) * 0.4;   // the flash fills the ring
          gl_FragColor = vec4(tint(vLook.z) * b, 1.0);
          #include <encodings_fragment>
        }`
    });
    const hoopGeo = new THREE.TorusGeometry(1, TUBE, phone ? 5 : 8, phone ? 40 : 72);
    const filmGeo = new THREE.CircleGeometry(1, phone ? 24 : 40);

    function clear() {
      [hoops, films].forEach(m => {
        if (!m) return;
        P.group.remove(m);
        m.geometry.dispose(); // (the copy made in build(); the shapes above are kept)
      });
      hoops = films = null;
      n = 0;
      states = [];
      flashing = [];
    }

    function build(list) {
      clear();
      n = list ? list.length : 0;
      if (!n) return;
      look = new Float32Array(n * 4);
      const attr = () => new THREE.InstancedBufferAttribute(look, 4);
      const hg = hoopGeo.clone(),
        fg = filmGeo.clone();
      hg.setAttribute('look', attr());
      fg.setAttribute('look', attr());
      hoops = new THREE.InstancedMesh(hg, hoopMat, n);
      films = new THREE.InstancedMesh(fg, filmMat, n);
      const m = new THREE.Matrix4(),
        q = new THREE.Quaternion(),
        z = new THREE.Vector3(0, 0, 1),
        dir = new THREE.Vector3(),
        at = new THREE.Vector3(),
        sc = new THREE.Vector3();
      list.forEach((r, i) => {
        dir.set(r.nx, r.ny || 0, r.nz).normalize();
        q.setFromUnitVectors(z, dir);
        m.compose(at.set(r.x, r.y, r.z), q, sc.setScalar(r.r || 17));
        hoops.setMatrixAt(i, m);
        films.setMatrixAt(i, m);
        states[i] = 'wait';
        look.set([LOOK.wait[0], 0, 0, 0], i * 4);
      });
      [hoops, films].forEach(mesh => {
        mesh.frustumCulled = false;
        mesh.instanceMatrix.needsUpdate = true;
        P.group.add(mesh);
      });
    }
    const dirty = () => {
      hoops.geometry.attributes.look.needsUpdate = films.geometry.attributes.look.needsUpdate = true;
    };

    return FX.extend(P, {
      set: build,
      clear,
      get count() {
        return n;
      },
      state(i, name) {
        if (i < 0 || i >= n || states[i] === name || flashing.includes(i)) return;
        states[i] = name;
        const L = LOOK[name] || LOOK.wait;
        look[i * 4] = L[0];
        look[i * 4 + 1] = L[1];
        look[i * 4 + 2] = 0;
        look[i * 4 + 3] = name === 'rich' ? 1 : 0;
        dirty();
      },
      flash(i) {
        if (i < 0 || i >= n || flashing.includes(i)) return;
        look[i * 4] = Math.max(look[i * 4], 1);
        look[i * 4 + 1] = 0;
        look[i * 4 + 2] = 0.001;
        flashing.push(i);
        dirty();
      },
      update(dt) {
        if (!flashing.length) return;
        for (let k = flashing.length - 1; k >= 0; k--) {
          const i = flashing[k],
            f = look[i * 4 + 2] + dt / FLASH;
          if (f >= 1) {
            flashing.splice(k, 1);
            states[i] = 'gone';
            look[i * 4] = 0;
            look[i * 4 + 2] = 0;
          } else look[i * 4 + 2] = f;
        }
        dirty();
      }
    });
  };
})();
