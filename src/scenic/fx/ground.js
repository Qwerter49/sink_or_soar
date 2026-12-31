/* Scenic Route, things drawn in the world: marks that lie on the ground. A ring or a disc that follows the hills under it, used for the
   landing field's chalk ring and spot, and for the ring that shows where the glide ends.
   Uses: core.js (FX = SW.scenicFx), THREE r128.   Used by: field.js, stage.js.

     const ring = FX.groundRing({ parent: scene, radius: 60, width: 1.6, color: FX.COLORS.chalk, groundAt: SW.engine.groundAt });
     ring.moveTo(x, z);            // lays it on the ground there (reads the ground height at each of its corners)
     ring.opacity = 0.7;  ring.color.copy(...);
     FX.groundRing({ ..., radius: 4, width: 4 })   // width = radius gives a filled disc

     const reach = FX.reach({ parent: scene, groundAt });      // where the glide ends
     reach.update(dt, { at: N.leg.reach, reaches: N.leg.reaches, show: true, camera });   // camera: drawn larger from far away

   A mark is LIFT m above the ground so that it does not flicker in the grass; on rough ground raise it. The solid marks use a Lambert
   material: they darken with the evening like the field they are painted on. */
(function () {
  'use strict';
  const FX = SW.scenicFx;
  const LIFT = 0.35;

  FX.groundRing = function (opts) {
    opts = opts || {};
    const P = FX.piece(opts, 'ground-ring'),
      radius = opts.radius || 60,
      width = Math.min(radius, opts.width || 1.6),
      SEG = opts.segments || Math.max(24, Math.min(120, Math.round(radius * 2))),
      RINGS = width >= radius ? 3 : 2, // a disc gets a middle ring of corners too, to follow a bump under it
      groundAt = opts.groundAt || (() => 0),
      lift = opts.lift == null ? LIFT : opts.lift;
    const n = (SEG + 1) * RINGS,
      position = new Float32Array(n * 3),
      uv = new Float32Array(n * 2),
      index = [];
    for (let i = 0; i <= SEG; i++)
      for (let k = 0; k < RINGS; k++) {
        uv.set([i / SEG, k / (RINGS - 1)], (i * RINGS + k) * 2);
        if (i < SEG && k < RINGS - 1) {
          const v = i * RINGS + k;
          index.push(v, v + RINGS, v + 1, v + 1, v + RINGS, v + RINGS + 1);
        }
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    const mat =
      opts.material ||
      new THREE.MeshLambertMaterial({
        color: (opts.color || FX.COLORS.chalk).clone(),
        transparent: true,
        opacity: opts.opacity == null ? 0.75 : opts.opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
      });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    P.group.add(mesh);
    const at = { x: 1e9, z: 1e9 };

    return FX.extend(P, {
      mesh,
      get color() {
        return mat.color;
      },
      get opacity() {
        return mat.opacity;
      },
      set opacity(v) {
        mat.opacity = v;
        mesh.visible = v > 0.01;
      },
      get x() {
        return at.x;
      },
      get z() {
        return at.z;
      },
      get y() {
        return at.y || 0;
      },
      // scale (default 1) draws it that many times larger: for a mark that is seen from far away
      moveTo(x, z, scale) {
        const k1 = scale || 1;
        at.x = x;
        at.z = z;
        at.y = groundAt(x, z);
        for (let i = 0; i <= SEG; i++) {
          const a = (i / SEG) * Math.PI * 2,
            c = Math.cos(a),
            s = Math.sin(a);
          for (let k = 0; k < RINGS; k++) {
            const r = (radius - width * (1 - k / (RINGS - 1))) * k1,
              px = x + c * r,
              pz = z + s * r;
            position.set([px, groundAt(px, pz) + lift, pz], (i * RINGS + k) * 3);
          }
        }
        geo.attributes.position.needsUpdate = true;
        geo.computeVertexNormals();
      }
    });
  };

  /* ---------- Where the glide ends ----------
     A soft ring on the ground, 2 x RADIUS across: warm when the glide reaches what was picked, cool when it falls short. It breathes
     slowly and glides to a new place instead of jumping. */
  FX.reach = function (opts) {
    opts = opts || {};
    const RADIUS = opts.radius || 22,
      GROW = 500; // m: beyond this distance the ring grows with the distance
    const mat = new THREE.MeshBasicMaterial({
      color: FX.COLORS.cool.clone(),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6
    });
    const ring = FX.groundRing(Object.assign({}, opts, { radius: RADIUS, width: 2.2, lift: 0.8, segments: 48, material: mat }));
    const dot = FX.groundRing(Object.assign({}, opts, { radius: 2.2, width: 2.2, lift: 0.8, segments: 16, material: mat }));
    const now = new THREE.Vector3(),
      warm = new THREE.Color(1.0, 0.72, 0.3),
      cool = new THREE.Color(0.62, 0.74, 0.9);
    let shown = 0,
      heat = 0,
      time = 0,
      size = 1,
      placed = false;
    return {
      group: ring.group,
      dispose() {
        ring.dispose();
        dot.dispose();
      },
      update(dt, ctx) {
        time += dt;
        const want = ctx && ctx.show && ctx.at ? 1 : 0;
        shown += (want - shown) * Math.min(1, dt * 4);
        heat += ((ctx && ctx.reaches ? 1 : 0) - heat) * Math.min(1, dt * 3);
        mat.opacity = shown * (0.5 + 0.14 * Math.sin(time * 1.6));
        mat.color.copy(cool).lerp(warm, heat);
        ring.mesh.visible = dot.mesh.visible = shown > 0.02;
        if (!want) return;
        if (!placed || shown < 0.05)
          now.set(ctx.at.x, 0, ctx.at.z); // (appearing: no glide in from the last place)
        else now.lerp(_v.set(ctx.at.x, 0, ctx.at.z), Math.min(1, dt * 6));
        placed = true;
        // from far away it is drawn larger, so that it is about as wide on the screen as from GROW m
        const far = ctx.camera
            ? Math.hypot(ctx.camera.position.x - now.x, ctx.camera.position.z - now.z, ctx.camera.position.y - ring.y)
            : 0,
          want2 = Math.max(1, Math.min(8, far / GROW));
        if (Math.abs(now.x - ring.x) + Math.abs(now.z - ring.z) > 0.5 || Math.abs(want2 - size) > 0.04 * size) {
          size = want2;
          ring.moveTo(now.x, now.z, size);
          dot.moveTo(now.x, now.z, size);
        }
      }
    };
  };
  const _v = new THREE.Vector3();
})();
