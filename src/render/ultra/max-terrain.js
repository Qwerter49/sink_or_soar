/* Max graphics: the ground near you in small faces.
   The game's depth is worked out per pixel, so the graphics chip cannot tell that a piece of ground is hidden before it has painted it, and near
   you nearly all of it is: by trees, grass, the cliff. X.quickDepth (core.js) does it at the corners, but needs faces that are small for their
   distance. So on Max the near ground (10 m cells) is drawn as two shapes: all of it with a hole round the camera, and that hole filled with
   the same ground cut finer (2 m cells). Both lie exactly on the 10 m ground, with the same colours. It saves 1 to 2 ms a picture.
   The mown stripes on a field are a sheet of the world's own, laid on a smoother ground than the one that is drawn: it broke through in patches.
   drape() lays them on the drawn ground.
   To change: HOLE (cells each way from the camera), CUT (parts a cell), MOVE (cells you fly before the hole follows).
   Uses: render/ultra/core.js, ground.js (groundMaterial), world/engine-world.js (E.siteParts), THREE. Used by: render/ultra/ground.js, country.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine;
  const HOLE = 8,
    CUT = 5,
    MOVE = 2,
    ABOVE = 0.03, // m: the stripes over the ground
    W = 2 * HOLE * CUT + 3; // points a side of the fine piece: one part more than the hole on every side, so that no crack shows
  let plain = null, // the game's own mesh, hidden on Max
    all = null, // the same ground with a hole
    fine = null,
    spot = null,
    whole = null, // the untouched list of its faces
    G = null,
    at = null; // [ix, iz]: the hole's middle
  const draped = []; // [mesh, its own shape]

  function free() {
    for (const [o, plain] of draped) {
      if (o.geometry !== plain) o.geometry.dispose();
      o.geometry = plain;
    }
    draped.length = 0;
    if (plain) plain.visible = true;
    if (all) {
      if (all.parent) all.parent.remove(all, fine, spot);
      spot.geometry.dispose();
      all.geometry.dispose(); // (the plain mesh, whose corners it shares, sends its own to the graphics chip again when it is next drawn)
      fine.geometry.dispose();
    }
    plain = all = fine = at = null;
  }
  function make() {
    free();
    const S = E.siteParts();
    G = S.near;
    if (!S.ground || !G || !G.cols || !S.ground.geometry.index) return;
    plain = S.ground;
    const from = plain.geometry,
      g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color']) g.setAttribute(k, from.attributes[k]);
    whole = from.index.array;
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(whole), 1).setUsage(THREE.DynamicDrawUsage));
    const dress = m => {
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.userData.sys = true;
      plain.parent.add(m);
      return m;
    };
    all = dress(new THREE.Mesh(g, X.groundMaterial(2)));
    const f = new THREE.BufferGeometry(),
      idx = [];
    for (const k of ['position', 'normal', 'color'])
      f.setAttribute(k, new THREE.BufferAttribute(new Float32Array(W * W * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let j = 0; j + 1 < W; j++)
      for (let i = 0; i + 1 < W; i++) {
        const a = j * W + i;
        idx.push(a, a + W, a + 1, a + W, a + W + 1, a + 1);
      }
    f.setIndex(idx);
    fine = dress(new THREE.Mesh(f, X.groundMaterial(2)));
    fine.visible = false;
    plain.visible = false;
    /* The tiles of ground that come near you use the slower ground material (world/terrain-tiles.js). None may be near now: this face without a
       size has its shader made ready, and costs nothing. */
    const dot = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color']) dot.setAttribute(k, new THREE.BufferAttribute(new Float32Array(9), 3));
    spot = dress(new THREE.Mesh(dot, X.groundMaterial(false)));
    drape();
  }
  // The height of the drawn ground: the face of the cell that the place is on
  function heightAt(x, z) {
    const p = plain.geometry.attributes.position.array,
      w = G.gx + 1,
      u = (x - G.x0) / G.sx,
      v = (z - G.z0) / G.sz,
      i = Math.floor(u),
      j = Math.floor(v);
    if (i < 0 || j < 0 || i >= G.gx || j >= G.gz) return null;
    const a = (j * w + i) * 3 + 1,
      b = a + w * 3,
      fu = u - i,
      fv = v - j;
    return fu + fv <= 1
      ? p[a] + (p[a + 3] - p[a]) * fu + (p[b] - p[a]) * fv
      : p[b + 3] + (p[b] - p[b + 3]) * (1 - fu) + (p[a + 3] - p[b + 3]) * (1 - fv);
  }
  function drape() {
    E.worldGroup.updateMatrixWorld(true);
    E.worldGroup.traverse(o => {
      const m = o.material;
      if (!o.isMesh || !m || !m.transparent || !m.map || m.alphaTest || !m.polygonOffset) return;
      const g = o.geometry.clone(),
        p = g.attributes.position,
        t = o.matrixWorld.elements; // (these sheets are moved, never turned)
      for (let i = 0; i < p.count; i++) {
        const h = heightAt(p.getX(i) + t[12], p.getZ(i) + t[14]);
        if (h !== null) p.setY(i, h + ABOVE - t[13]);
      }
      g.computeVertexNormals();
      draped.push([o, o.geometry]);
      o.geometry = g;
    });
  }
  // The faces of the cells [ix - HOLE .. ix + HOLE) are taken out (or put back)
  function cut(ix, iz, out) {
    const I = all.geometry.index.array;
    for (let z = Math.max(0, iz - HOLE); z < Math.min(G.gz, iz + HOLE); z++) {
      const a = (z * G.gx + Math.max(0, ix - HOLE)) * 6,
        b = (z * G.gx + Math.min(G.gx, ix + HOLE)) * 6;
      for (let k = a; k < b; k++) I[k] = out ? 0 : whole[k];
    }
  }
  function fill(ix, iz) {
    const src = ['position', 'normal', 'color'].map(k => plain.geometry.attributes[k].array),
      dst = ['position', 'normal', 'color'].map(k => fine.geometry.attributes[k].array),
      w = G.gx + 1;
    for (let j = 0; j < W; j++) {
      const v = Math.min(G.gz, Math.max(0, iz - HOLE + (j - 1) / CUT)),
        z = Math.min(G.gz - 1, Math.floor(v)),
        fv = v - z;
      for (let i = 0; i < W; i++) {
        const u = Math.min(G.gx, Math.max(0, ix - HOLE + (i - 1) / CUT)),
          x = Math.min(G.gx - 1, Math.floor(u)),
          fu = u - x,
          a = (z * w + x) * 3,
          b = a + w * 3, // the next row
          k = (j * W + i) * 3;
        // the cell's two faces: (a, b, d) and (b, c, d), d beside a, c beside b
        const near = fu + fv <= 1;
        for (let n = 0; n < 3; n++) {
          const s = src[n],
            t = dst[n];
          for (let q = 0; q < 3; q++) {
            const A = s[a + q],
              B = s[b + q],
              C = s[b + 3 + q],
              D = s[a + 3 + q];
            t[k + q] = near ? A + (D - A) * fu + (B - A) * fv : C + (B - C) * (1 - fu) + (D - C) * (1 - fv);
          }
        }
      }
    }
    for (const k of ['position', 'normal', 'color']) fine.geometry.attributes[k].needsUpdate = true;
  }
  function update(x, z) {
    if (!all) return;
    const ix = Math.round((x - G.x0) / G.sx),
      iz = Math.round((z - G.z0) / G.sz);
    if (at && Math.abs(ix - at[0]) < MOVE && Math.abs(iz - at[1]) < MOVE) return;
    const in_ = ix > -HOLE && iz > -HOLE && ix < G.gx + HOLE && iz < G.gz + HOLE;
    if (!at && !in_) return;
    let lo = 1e9,
      hi = -1;
    const note = c => {
      lo = Math.min(lo, Math.max(0, c - HOLE));
      hi = Math.max(hi, Math.min(G.gz, c + HOLE));
    };
    if (at) {
      cut(at[0], at[1], false);
      note(at[1]);
    }
    if (in_) {
      cut(ix, iz, true);
      note(iz);
      fill(ix, iz);
    }
    at = in_ ? [ix, iz] : null;
    fine.visible = in_;
    const I = all.geometry.index;
    I.updateRange = { offset: lo * G.gx * 6, count: Math.max(0, (hi - lo) * G.gx * 6) };
    I.needsUpdate = true;
  }
  // grid: the near ground but for the hole (country.js gives it the far ground's material from afar)
  X.maxTerrain = { make, free, update, grid: () => all, heightAt: (x, z) => (plain ? heightAt(x, z) : null) };
})();
