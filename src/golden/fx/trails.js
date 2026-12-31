/* Golden Hour effects: wingtip trails. Two ribbons of light drawn behind the wingtips, wider and hotter while boosting.
   Uses: core.js (FX), THREE r128.   Used by: the Golden Hour mode.

     const trails = FX.trails({ parent: scene });
     trails.update(dt, { pos: S.pos, quat: S.q, halfSpan: 5.3, strength: 0.6, boost: 0 });
       strength 0..1  how bright (0 hides them; tie it to speed, lift or a streak of collected light)
       boost    0..1  widens the ribbons and turns them from gold to white-amber
     trails.reset();   // after a teleport or a new run, so that no ribbon is drawn across the map

   Each ribbon is a cross of two strips (one flat in the wing's plane, one upright), so it shows from behind, above and the side.
   LENGTH x STEP is how long the trail is in metres. tip (in opts) is where a tip is from the hang point in the glider's own axes:
   [half span to the right, up, back], the first one in units of halfSpan. */
(function () {
  'use strict';
  const FX = SW.goldenFx;
  const STEP = 1.6; // metres flown between two points of a ribbon

  FX.trails = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'trails'),
      phone = P.quality === 'phone',
      LENGTH = opts.length || (phone ? 28 : 56),
      tip = opts.tip || [0.97, 0.05, 1.5];

    const mat = FX.glowMaterial({
      uniforms: {
        uStrength: { value: 0 },
        uBoost: { value: 0 },
        uTime: FX.u.time,
        uGold: { value: FX.COLORS.gold },
        uRose: { value: FX.COLORS.rose },
        uWhite: { value: FX.COLORS.white }
      },
      vertexShader: `
        attribute vec2 along;   // x: 0 at the wingtip to 1 at the old end, y: -1 or 1 across the strip
        varying vec2 vAlong;
        void main() {
          vAlong = along;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float uStrength, uBoost, uTime;
        uniform vec3 uGold, uRose, uWhite;
        varying vec2 vAlong;
        void main() {
          float across = 1.0 - abs(vAlong.y);
          float edge = across * across;
          float fade = pow(1.0 - vAlong.x, 1.6) * smoothstep(0.0, 0.03, vAlong.x);
          float shimmer = 0.8 + 0.2 * sin(vAlong.x * 60.0 - uTime * 9.0);
          vec3 c = mix(uGold, uRose, vAlong.x);
          c = mix(c, uWhite, (1.0 - vAlong.x) * (0.25 + 0.6 * uBoost) * edge);
          gl_FragColor = vec4(c * edge * edge * fade * shimmer * uStrength * (0.5 + 0.9 * uBoost), 1.0);
          #include <encodings_fragment>
        }`
    });

    /* One ribbon: LENGTH points, each with a centre and two half-width vectors (across the wing and up). */
    function ribbon() {
      const n = LENGTH,
        verts = n * 4, // two strips x two sides
        position = new Float32Array(verts * 3),
        along = new Float32Array(verts * 2),
        index = [];
      for (let s = 0; s < 2; s++)
        for (let i = 0; i < n; i++) {
          const v = (s * n + i) * 2;
          along.set([i / (n - 1), -1, i / (n - 1), 1], v * 2);
          if (i < n - 1) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
      geo.setAttribute('along', new THREE.BufferAttribute(along, 2));
      geo.setIndex(index);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      P.group.add(mesh);
      // the trail's points, newest first: centre xyz, side xyz, up xyz
      return { geo, position, pts: new Float32Array(n * 9), filled: 0, last: new THREE.Vector3(), started: false };
    }
    const ribbons = [ribbon(), ribbon()];

    const _c = new THREE.Vector3(),
      _side = new THREE.Vector3(),
      _up = new THREE.Vector3();

    function feed(R, centre, side, up, width) {
      const n = LENGTH,
        pts = R.pts;
      if (!R.started) {
        for (let i = 0; i < n; i++) {
          pts.set([centre.x, centre.y, centre.z, 0, 0, 0, 0, 0, 0], i * 9);
        }
        R.last.copy(centre);
        R.started = true;
      }
      // a new point each STEP metres; in between, point 0 rides on the wingtip
      if (centre.distanceTo(R.last) >= STEP) {
        pts.copyWithin(9, 0, (n - 1) * 9);
        R.last.copy(centre);
      }
      pts.set([centre.x, centre.y, centre.z, side.x * width, side.y * width, side.z * width, up.x * width, up.y * width, up.z * width], 0);
      const out = R.position;
      for (let s = 0; s < 2; s++)
        for (let i = 0; i < n; i++) {
          const p = i * 9,
            w = p + 3 + s * 3,
            grow = 1 + (i / n) * 1.0, // the ribbon spreads as it ages
            o = (s * n + i) * 6;
          out[o] = pts[p] - pts[w] * grow;
          out[o + 1] = pts[p + 1] - pts[w + 1] * grow;
          out[o + 2] = pts[p + 2] - pts[w + 2] * grow;
          out[o + 3] = pts[p] + pts[w] * grow;
          out[o + 4] = pts[p + 1] + pts[w + 1] * grow;
          out[o + 5] = pts[p + 2] + pts[w + 2] * grow;
        }
      R.geo.attributes.position.needsUpdate = true;
    }

    return FX.extend(P, {
      update(dt, ctx) {
        const strength = ctx.strength == null ? 1 : ctx.strength,
          boost = ctx.boost || 0,
          half = ctx.halfSpan || 5.3;
        // eased, so that a boost swells the trail instead of snapping it
        mat.uniforms.uStrength.value += (strength - mat.uniforms.uStrength.value) * Math.min(1, dt * 5);
        mat.uniforms.uBoost.value += (boost - mat.uniforms.uBoost.value) * Math.min(1, dt * 6);
        P.group.visible = mat.uniforms.uStrength.value > 0.01;
        const width = 0.2 + 0.25 * mat.uniforms.uBoost.value; // half width at the wingtip, metres
        _side.set(1, 0, 0).applyQuaternion(ctx.quat);
        _up.set(0, 1, 0).applyQuaternion(ctx.quat);
        for (let k = 0; k < 2; k++) {
          const sd = k ? 1 : -1;
          _c.set(sd * tip[0] * half, tip[1], tip[2])
            .applyQuaternion(ctx.quat)
            .add(ctx.pos);
          feed(ribbons[k], _c, _side, _up, width);
        }
      },
      reset() {
        ribbons.forEach(R => (R.started = false));
      }
    });
  };
})();
