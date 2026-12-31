/* Scenic Route, things drawn in the world: the planned line. A soft ribbon of light from the glider to the cloud or field that is picked,
   with slow dashes that drift along it towards the goal. It is faint, bends a little like a glide path, and never hides the view.
   Uses: core.js (FX = SW.scenicFx), THREE r128.   Used by: stage.js.

     const line = FX.line({ parent: scene });
     line.update(dt, { from: S.pos, to: N.leg.aim, camera, strength: 1, warm: 0 });
       to: null (or strength 0) fades it out.  warm 0..1: cool by day while planning, warm once the glide is under way.

   The ribbon always turns its face to the camera and is never thinner than MIN_PX pixels. It starts START m ahead of the glider so that
   it does not cut through the wing. */
(function () {
  'use strict';
  const FX = SW.scenicFx;
  const SEG = 40,
    START = 14,
    WIDTH = 0.9, // m, half width
    MIN_PX = 2.2;

  FX.line = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'line');
    const n = (SEG + 1) * 2,
      position = new Float32Array(n * 3),
      along = new Float32Array(n * 3), // 0..1 along the line, -1 or 1 across, metres from the start
      index = [];
    for (let i = 0; i <= SEG; i++) {
      along.set([i / SEG, -1, 0, i / SEG, 1, 0], i * 6);
      if (i < SEG) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geo.setAttribute('along', new THREE.BufferAttribute(along, 3));
    geo.setIndex(index);
    const mat = FX.glowMaterial({
      uniforms: {
        uTime: FX.u.time,
        uStrength: { value: 0 },
        uWarm: { value: 0 },
        uCool: { value: FX.COLORS.cool },
        uGold: { value: FX.COLORS.gold }
      },
      vertexShader: `
        attribute vec3 along;
        varying vec3 vAlong;
        void main() {
          vAlong = along;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime, uStrength, uWarm;
        uniform vec3 uCool, uGold;
        varying vec3 vAlong;
        void main() {
          float across = 1.0 - abs(vAlong.y);
          float ends = smoothstep(0.0, 0.08, vAlong.x) * smoothstep(1.0, 0.9, vAlong.x);
          // dashes 28 m long that drift towards the goal at 12 m/s, with soft ends
          float dash = 0.35 + 0.65 * smoothstep(0.15, 0.45, abs(fract((vAlong.z - uTime * 12.0) / 28.0) - 0.5) * 2.0);
          vec3 c = mix(uCool, uGold, uWarm);
          gl_FragColor = vec4(c * across * across * ends * dash * uStrength * 0.9, 1.0);
          #include <encodings_fragment>
        }`
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    P.group.add(mesh);

    const goal = new THREE.Vector3(),
      _p = new THREE.Vector3(),
      _d = new THREE.Vector3(),
      _e = new THREE.Vector3(),
      _x = new THREE.Vector3();
    let has = false;

    return FX.extend(P, {
      update(dt, ctx) {
        const u = mat.uniforms,
          on = ctx && ctx.to && ctx.from && (ctx.strength == null ? 1 : ctx.strength) > 0;
        u.uStrength.value += ((on ? (ctx.strength == null ? 1 : ctx.strength) : 0) - u.uStrength.value) * Math.min(1, dt * 3);
        u.uWarm.value += (((ctx && ctx.warm) || 0) - u.uWarm.value) * Math.min(1, dt * 2);
        mesh.visible = u.uStrength.value > 0.01;
        if (on) {
          // the goal glides to a new pick instead of jumping
          if (!has) goal.copy(ctx.to);
          else goal.lerp(ctx.to, Math.min(1, dt * 5));
          has = true;
        }
        if (!mesh.visible || !has || !ctx || !ctx.from) return;
        const from = ctx.from,
          len = from.distanceTo(goal),
          px = FX.u.px.value,
          cam = ctx.camera ? ctx.camera.position : from;
        _d.copy(goal).sub(from).normalize();
        const start = Math.min(START, len * 0.3);
        for (let i = 0; i <= SEG; i++) {
          const f = i / SEG,
            s = start + (len - start) * f;
          _p.copy(from).addScaledVector(_d, s);
          _p.y -= Math.sin(f * Math.PI) * len * 0.035; // a slight sag, like a glide path
          _e.copy(cam).sub(_p);
          const dist = _e.length(),
            w = Math.max(WIDTH, (MIN_PX * 0.5 * dist) / px);
          _x.crossVectors(_d, _e).normalize().multiplyScalar(w);
          position.set([_p.x - _x.x, _p.y - _x.y, _p.z - _x.z, _p.x + _x.x, _p.y + _x.y, _p.z + _x.z], i * 6);
          along[i * 6 + 2] = along[i * 6 + 5] = s;
        }
        geo.attributes.position.needsUpdate = geo.attributes.along.needsUpdate = true;
      }
    });
  };
})();
