/* Ground Horny: boulders. Solid rocks scattered where they belong in each world
   (scree on the Birg face, canyon floor and talus in Mystery Park, a few outcrops on the Streif).
   Uses: world/thermals.js, modes/xc.js, world/grass.js, util/util.js, THREE (three.js r128, loaded from index.html).
   Used by: world/engine-world.js.
*/
(function () {
  'use strict';
  SW.worldHooks = SW.worldHooks || [];
  const U = SW.util,
    { lerp } = U;

  const CFG = {
    birg: { n: 650, ok: (y, s) => y > 1750 && y < 2650 && s > 0.25 && s < 0.95 },
    streif: { n: 160, ok: (y, s) => s > 0.55 && s < 1.1 },
    mystery: { n: 700, ok: (y, s, rel) => (rel < 18 && s < 0.35) || (s > 0.4 && s < 0.9) }
  };

  SW.worldHooks.push((api, world) => {
    const c = CFG[world.key];
    if (!c) return;
    const { THREE, rand } = api,
      V3 = THREE.Vector3;
    // Three lumpy variants, so instancing doesn't look repetitive.
    const variants = [0, 1, 2].map(v => {
      const base = new THREE.IcosahedronGeometry(1, 1),
        g = base.index ? base.toNonIndexed() : base,
        P = g.attributes.position,
        seen = new Map();
      for (let i = 0; i < P.count; i++) {
        const k = `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`;
        if (!seen.has(k)) seen.set(k, 0.75 + U.hash(i * 7 + v * 101, v + 3) * 0.5);
        const f = seen.get(k);
        P.setXYZ(i, P.getX(i) * f, P.getY(i) * f * 0.75, P.getZ(i) * f);
      }
      g.computeVertexNormals();
      return g;
    });
    const near = world.near,
      lists = [[], [], []],
      col = new THREE.Color();
    for (let k = 0; k < c.n * 25 && lists[0].length + lists[1].length + lists[2].length < c.n; k++) {
      const x = lerp(near.x0 + 30, near.x1 - 30, rand()),
        z = lerp(near.z0 + 30, near.z1 - 30, rand()),
        y = api.gridH(x, z),
        s = api.slopeAt(x, z);
      // Height above the lowest ground nearby: small on canyon floors, large on mesa tops.
      const rel = y - Math.min(api.gridH(x + 60, z), api.gridH(x - 60, z), api.gridH(x, z + 60), api.gridH(x, z - 60));
      if (!c.ok(y, s, rel) || api.nearCourse(x, z, 10)) continue;
      const r = 1.2 + Math.pow(rand(), 2) * 4.5;
      world.color(x, y, z, 0.5, col);
      const tint = 0.85 + rand() * 0.25;
      lists[(rand() * 3) | 0].push({ x, y: y + r * 0.35, z, r, rot: rand() * 6.28, col: col.clone().multiplyScalar(tint) });
    }
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const m4 = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      sc = new V3(),
      p = new V3(),
      up = new V3(0, 1, 0);
    lists.forEach((list, vi) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(variants[vi], mat, list.length);
      list.forEach((b, i) => {
        q.setFromAxisAngle(up, b.rot);
        m4.compose(p.set(b.x, b.y, b.z), q, sc.set(b.r, b.r, b.r));
        im.setMatrixAt(i, m4);
        im.setColorAt(i, b.col);
        const bx = b.x,
          by = b.y,
          bz = b.z,
          br = b.r * 0.85;
        api.addObstacle({
          x: bx,
          z: bz,
          r: b.r + 1,
          y0: by - b.r,
          y1: by + b.r,
          kind: 'boulder',
          fn: P => Math.hypot(P.x - bx, (P.y - by) / 0.75, P.z - bz) - br
        });
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      api.add(im, true, true);
    });
  });
})();
