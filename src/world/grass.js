/* Grass tufts. A field of crossed-blade tufts that follows the camera across green
   ground, shown only on High quality (Ultra grows its own: render/ultra/ground.js) and only when you are low enough to see it. Not solid.
   Uses: modes/xc.js, world/birds.js, world/canopy.js, util/util.js, world/engine-world.js, render/gfx.js,
     THREE (three.js r128, loaded from index.html).
   Used by: world/engine-world.js.
*/
(function () {
  'use strict';
  SW.worldHooks = SW.worldHooks || [];
  const MAX = 7500,
    R = 80,
    CELL = 1.9,
    SHOW_AGL = 70;

  const bladeTex = (() => {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 128;
    const g = cv.getContext('2d');
    if (g && g.beginPath) {
      for (let i = 0; i < 26; i++) {
        const x = 8 + Math.random() * 112,
          h = 60 + Math.random() * 64,
          lean = (Math.random() - 0.5) * 30,
          w = 3 + Math.random() * 4;
        const shade = 150 + Math.random() * 105;
        g.fillStyle = `rgb(${(shade * 0.85) | 0},${shade | 0},${(shade * 0.6) | 0})`;
        g.beginPath();
        g.moveTo(x - w, 128);
        g.quadraticCurveTo(x + lean * 0.3, 128 - h * 0.6, x + lean, 128 - h);
        g.quadraticCurveTo(x + lean * 0.3 + 1, 128 - h * 0.6, x + w, 128);
        g.fill();
      }
    }
    const t = new THREE.CanvasTexture(cv);
    t.encoding = THREE.sRGBEncoding;
    return t;
  })();
  const geo = (() => {
    const a = new THREE.PlaneGeometry(1.6, 1, 1, 1);
    a.translate(0, 0.5, 0);
    const b = a.clone();
    b.rotateY(Math.PI / 2);
    const c = a.clone();
    c.rotateY(Math.PI / 4);
    const pos = [],
      uv = [],
      nor = [];
    for (const g of [a, b, c]) {
      const ng = g.toNonIndexed();
      for (let i = 0; i < ng.attributes.position.count; i++) {
        pos.push(ng.attributes.position.getX(i), ng.attributes.position.getY(i), ng.attributes.position.getZ(i));
        uv.push(ng.attributes.uv.getX(i), ng.attributes.uv.getY(i));
        nor.push(0, 1, 0);
      }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return out;
  })();
  // Unlit: the tuft takes the ground colour under it (which already includes terrain shading).
  const mat = new THREE.MeshBasicMaterial({ map: bladeTex, alphaTest: 0.5, side: THREE.DoubleSide });

  SW.worldHooks.push(api => {
    const E = SW.engine,
      { THREE: T } = api;
    const mesh = new T.InstancedMesh(geo, mat, MAX);
    /* setColorAt makes room for as many colours as `count` says, which is 0 here: without room for all, every tuft is black. (The Arcade shares
       this file and keeps its look: it has no SW.worldFiles.) */
    if (SW.worldFiles) mesh.instanceColor = new T.BufferAttribute(new Float32Array(MAX * 3), 3);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.visible = false;
    api.add(mesh, false, true);
    const m4 = new T.Matrix4(),
      q = new T.Quaternion(),
      sc = new T.Vector3(),
      p = new T.Vector3(),
      col = new T.Color(),
      up = new T.Vector3(0, 1, 0),
      c3 = [0, 0, 0];
    let cx = 1e9,
      cz = 1e9;
    function rebuild(x0, z0) {
      cx = x0;
      cz = z0;
      let n = 0;
      const i0 = Math.floor((x0 - R) / CELL),
        i1 = Math.floor((x0 + R) / CELL),
        j0 = Math.floor((z0 - R) / CELL),
        j1 = Math.floor((z0 + R) / CELL);
      for (let i = i0; i <= i1 && n < MAX; i++)
        for (let j = j0; j <= j1 && n < MAX; j++) {
          const h1 = SW.util.hash(i, j),
            h2 = SW.util.hash(j + 77, i - 31);
          const x = (i + h1) * CELL,
            z = (j + h2) * CELL;
          if ((x - x0) ** 2 + (z - z0) ** 2 > R * R) continue;
          if (!E.nearColor(x, z, c3)) continue;
          const [r, g, b] = c3;
          if (!(g > r * 1.08 && g > b * 1.2) || h1 * 0.6 + h2 * 0.4 > 0.88) continue;
          if (E.slopeAt(x, z) > 0.5) continue;
          if (E.world.noGrass && E.world.noGrass(x, z)) continue; // a world can keep tufts off paved or mown ground (Lookout: the ramp and the LZ)
          const s = 0.45 + h2 * 0.6,
            tall = E.world.tallGrass ? 1 + 0.5 * E.world.tallGrass(x, z) : 1; // (a world can have a place of tall grass: the training hills)
          q.setFromAxisAngle(up, h1 * 6.28);
          m4.compose(p.set(x, E.groundAt(x, z) - 0.1, z), q, sc.set(s, s * (0.8 + h1 * 0.7) * tall, s));
          mesh.setMatrixAt(n, m4);
          const v = 1.9 + h1 * 0.7;
          mesh.setColorAt(n, col.setRGB(r * v * 1.05, g * v, b * v * 0.9));
          n++;
        }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    api.onUpdate(() => {
      const cam = E.camera.position;
      const show = SW.gfx && SW.gfx.quality === 'high' && !(SW.ultra && SW.ultra.on) && cam.y - E.groundAt(cam.x, cam.z) < SHOW_AGL;
      mesh.visible = !!show;
      if (show && Math.hypot(cam.x - cx, cam.z - cz) > 14) rebuild(cam.x, cam.z);
    });
  });
})();
