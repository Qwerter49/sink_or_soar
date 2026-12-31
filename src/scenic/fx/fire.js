/* Scenic Route, things drawn in the world: fire, smoke and light parts (a copy of src/golden/fx/fire.js). Each returns a three.js object
   with a `power`
   to set (0 = out, 1 = burning, up to about 2 for a flare-up) and moves by itself in its shader.
   Uses: core.js (FX), THREE r128.   Load after core.js and before the other files.
   Used by: camp.js, field.js, sights.js, dusk.js.

     FX.flame({ width, height, planes })       a fire: crossed upright sheets with a moving flame drawn on them, foot at its origin
     FX.embers({ count, radius, height })      sparks that rise from a fire and die out
     FX.pillar({ radius, height, color, minPx })   a soft shaft of light standing on its origin, to mark a place from far away
     FX.smoke({ count, height, drift })        a thin column of grey smoke
     FX.groundGlow({ size, color })            the pool of light a fire throws on the ground */
(function () {
  'use strict';
  const FX = SW.scenicFx;
  const NOISE = `
    float gh_hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float gh_noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(gh_hash(i), gh_hash(i + vec2(1.0, 0.0)), u.x), mix(gh_hash(i + vec2(0.0, 1.0)), gh_hash(i + vec2(1.0, 1.0)), u.x), u.y);
    }`;
  const powered = (obj, uniform) =>
    Object.defineProperty(obj, 'power', {
      get: () => uniform.value,
      set(v) {
        uniform.value = v;
        obj.visible = v > 0.01;
      }
    });

  FX.flame = function (o) {
    o = o || {};
    const w = o.width || 1.6,
      h = o.height || 2.6,
      planes = o.planes || 3;
    const mat = FX.glowMaterial({
      uniforms: {
        uTime: FX.u.time,
        uPower: { value: 1 },
        uSeed: { value: o.seed || 0 },
        uAmber: { value: FX.COLORS.amber },
        uGold: { value: FX.COLORS.gold },
        uWhite: { value: FX.COLORS.white }
      },
      vertexShader: `
        uniform float uPower;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.y *= 0.45 + 0.55 * min(uPower, 2.0);    // a weak fire is low
          p.xz *= 0.7 + 0.3 * min(uPower, 2.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime, uPower, uSeed;
        uniform vec3 uAmber, uGold, uWhite;
        varying vec2 vUv;
        ${NOISE}
        void main() {
          vec2 uv = vUv;
          float x = (uv.x - 0.5) * 2.0;
          // noise that scrolls upwards bends and tears the flame; more so near the top
          float n = gh_noise(vec2(x * 2.2 + uSeed, uv.y * 3.0 - uTime * 2.6)) * 0.6 + gh_noise(vec2(x * 5.0 - uSeed, uv.y * 6.0 - uTime * 4.3)) * 0.4;
          float sway = (gh_noise(vec2(uTime * 1.3 + uSeed, uv.y * 1.5)) - 0.5) * 0.5 * uv.y;
          float width = (1.0 - uv.y) * (0.55 + 0.45 * smoothstep(0.0, 0.18, uv.y));   // a teardrop: wide low down, a point at the top
          float body = width - abs(x + sway) - (n - 0.35) * 0.55 * (0.3 + uv.y);
          float a = smoothstep(0.0, 0.25, body);
          float heat = clamp(body * 1.6 + (1.0 - uv.y) * 0.35, 0.0, 1.0);
          vec3 c = mix(uAmber * 0.9, uGold, smoothstep(0.15, 0.55, heat));
          c = mix(c, uWhite, smoothstep(0.7, 1.0, heat) * 0.8);
          gl_FragColor = vec4(c * a * (0.5 + 0.5 * min(uPower, 1.5)) * 1.3, 1.0);
          #include <encodings_fragment>
        }`
    });
    // the crossed sheets, as one geometry
    const position = [],
      uv = [],
      index = [];
    for (let i = 0; i < planes; i++) {
      const a = (i * Math.PI) / planes,
        x = (Math.cos(a) * w) / 2,
        z = (Math.sin(a) * w) / 2;
      position.push(-x, 0, -z, x, 0, z, -x, h, -z, x, h, z);
      uv.push(0, 0, 1, 0, 0, 1, 1, 1);
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    geo.setIndex(index);
    const g = new THREE.Mesh(geo, mat);
    g.frustumCulled = false; // (the shader stretches it with its power)
    return powered(g, mat.uniforms.uPower);
  };

  FX.embers = function (o) {
    o = o || {};
    const n = o.count || 40,
      rnd = FX.rand(o.seed || 11),
      seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) seed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    const mat = FX.glowMaterial({
      uniforms: {
        uTime: FX.u.time,
        uPx: FX.u.px,
        uMaxPx: { value: 24 },
        uPower: { value: 1 },
        uRadius: { value: o.radius || 0.6 },
        uHeight: { value: o.height || 9 },
        uSize: { value: o.size || 0.14 },
        uGold: { value: FX.COLORS.gold }
      },
      vertexShader: `
        attribute vec4 seed;
        uniform float uTime, uPx, uMaxPx, uPower, uRadius, uHeight, uSize;
        varying float vB;
        void main() {
          float h = fract(seed.z + uTime * (0.25 + 0.35 * seed.w));
          float a = seed.x * 6.283;
          float spread = uRadius * (0.4 + 2.2 * h) * seed.y;
          vec3 p = vec3(cos(a) * spread + sin(uTime * 2.0 + seed.w * 20.0) * 0.3 * h, h * uHeight * min(uPower, 2.0), sin(a) * spread);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float size = uSize * (0.6 + seed.w);
          ${FX.GLSL.pointSize}
          gl_PointSize = max(gl_PointSize, 1.3);
          vB = min(uPower, 1.5) * (1.0 - h) * (1.0 - h);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uGold;
        varying float vB;
        void main() {
          ${FX.GLSL.softDot}
          gl_FragColor = vec4(uGold * dot_ * vB * 1.5, 1.0);
          #include <encodings_fragment>
        }`
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return powered(pts, mat.uniforms.uPower);
  };

  FX.pillar = function (o) {
    o = o || {};
    const r = o.radius || 3,
      h = o.height || 220;
    const geo = new THREE.CylinderGeometry(r * 1.6, r, h, 20, 1, true);
    geo.translate(0, h / 2, 0);
    const mat = FX.glowMaterial({
      uniforms: {
        uTime: FX.u.time,
        uPx: FX.u.px,
        uMinPx: { value: o.minPx || 3 }, // never thinner than this many pixels, however far away
        uNearFade: { value: o.nearFade === false ? 0 : 1 }, // nearFade: false keeps a small marker bright from close by
        uPower: { value: 1 },
        uColor: { value: (o.color || FX.COLORS.gold).clone() }
      },
      vertexShader: `
        uniform float uPx, uMinPx, uNearFade;
        varying vec2 vUv;
        varying float vFacing, vNear, vFar;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNear = mix(1.0, 0.3 + 0.7 * smoothstep(60.0, 400.0, -mv.z), uNearFade);   // from close by it is only a hint: it must not white out the view
          vFar = 1.0 + 1.6 * smoothstep(2500.0, 12000.0, -mv.z); // a few pixels wide from far away: brighter, to be found
          // far away the shaft is widened to stay uMinPx wide on screen
          float r = length(position.xz);
          float want = uMinPx * 0.5 * max(1.0, -mv.z) / uPx;
          if (want > r) mv = modelViewMatrix * vec4(position.x * want / r, position.y, position.z * want / r, 1.0);
          // bright where the wall faces the camera and gone at the outline: reads as a soft-edged shaft, not a tube
          vec3 n = normalize(normalMatrix * vec3(normal.x, 0.0, normal.z));
          vFacing = abs(dot(n, normalize(-mv.xyz)));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime, uPower;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vFacing, vNear, vFar;
        void main() {
          float up = pow(1.0 - vUv.y, 1.7);                                   // fades out with height
          float flow = 0.8 + 0.2 * sin(vUv.y * 40.0 - uTime * 3.0);           // light running up it
          gl_FragColor = vec4(uColor * up * flow * vFacing * vFacing * vFacing * min(uPower, 4.0) * 0.3 * vNear * vFar, 1.0);
          #include <encodings_fragment>
        }`
    });
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.color = mat.uniforms.uColor.value; // set with pillar.color.copy(...)
    return powered(m, mat.uniforms.uPower);
  };

  FX.smoke = function (o) {
    o = o || {};
    const n = o.count || 26,
      rnd = FX.rand(o.seed || 17),
      seed = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) seed.set([(i + rnd()) / n, rnd(), rnd()], i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
    const d = o.drift || { x: 0.35, z: 0.1 };
    const mat = FX.shader({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: FX.u.time,
        uPx: FX.u.px,
        uMaxPx: { value: 200 },
        uPower: { value: 1 },
        uHeight: { value: o.height || 45 },
        uDrift: { value: new THREE.Vector3(d.x, 0, d.z) },
        uTint: { value: new THREE.Color(0xd9b9a0) } // smoke lit by a low sun
      },
      vertexShader: `
        attribute vec3 seed;
        uniform float uTime, uPx, uMaxPx, uPower, uHeight;
        uniform vec3 uDrift;
        varying float vA;
        void main() {
          float h = fract(seed.x + uTime * 0.05);
          vec3 p = vec3(0.0, 1.0 + h * uHeight, 0.0) + uDrift * (h * h * uHeight)
                 + vec3(sin(seed.y * 30.0 + uTime * 0.4), 0.0, cos(seed.z * 30.0 + uTime * 0.3)) * (0.3 + 3.0 * h);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float size = 1.2 + 9.0 * h;
          ${FX.GLSL.pointSize}
          vA = uPower * smoothstep(0.0, 0.06, h) * (1.0 - h) * 0.28;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uTint;
        varying float vA;
        void main() {
          ${FX.GLSL.softDot}
          gl_FragColor = vec4(uTint, dot_ * vA);
          #include <encodings_fragment>
        }`
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return powered(pts, mat.uniforms.uPower);
  };

  FX.groundGlow = function (o) {
    o = o || {};
    const size = o.size || 14;
    const mat = new THREE.MeshBasicMaterial({
      map: FX.glowTexture(),
      color: (o.color || FX.COLORS.amber).clone(),
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.25;
    Object.defineProperty(m, 'power', {
      get: () => mat.opacity / 0.3,
      set(v) {
        mat.opacity = 0.3 * Math.min(v, 1.6);
        m.visible = v > 0.01;
      }
    });
    return m;
  };
})();
