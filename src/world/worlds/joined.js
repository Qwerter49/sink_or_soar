/* The ground of Lookout and Henson's Gap as one map.
   Each site is a world of its own (its own frame, launch, tasks, comps, buildings, clouds and lift). What they share is the ground: past its
   own 50 m box Henson's Gap stands on Lookout's ground, which holds the region scan (region-data.js), and Lookout finds Henson's fine terrain
   51 km to the north-north-east. Only the ground, its colours and its trees are joined: the other site's ramp, houses, clouds and lift are not
   built.
   Henson's frame sits in Lookout's turned TH = 20 degrees (its x is compass 50, Lookout's compass 30) with its ramp at (OX, OZ).
   Henson's own ground (its 50 m box) rules inside HW(); everywhere else is Lookout's (with the region).
   Uses: util/util.js, world/worlds/region-data.js, THREE (three.js r128, loaded from index.html).
   Used by: world/worlds/lookout.js, world/worlds/hensons.js, world/worlds/valley-thermals.js.
*/
(function () {
  'use strict';
  const L = SW.worlds.lookout,
    H = SW.worlds.hensons;
  if (!L || !H || !SW.regionData) return;
  const { smooth, lerp } = SW.util;
  const TH = (20 * Math.PI) / 180,
    C = Math.cos(TH),
    S = Math.sin(TH),
    OX = 48814,
    OZ = -16268; // (from the region file's fitted affine; z: Lookout's brow offset)
  const L2H = (x, z, o) => {
    const dx = x - OX,
      dz = z - OZ;
    o.x = C * dx + S * dz;
    o.z = -S * dx + C * dz;
    return o;
  };
  const H2L = (x, z, o) => {
    o.x = OX + C * x - S * z;
    o.z = OZ + S * x + C * z;
    return o;
  };
  const HW = (x, z) => smooth(9000, 8300, Math.abs(x)) * smooth(-9000, -8300, z) * smooth(4500, 3800, z); // Henson's 50 m box, in its frame
  // Henson's air (its lift and thermals, Henson's host only) also covers the valley's far wall to the north-west, past its 50 m box: x -9 .. 12.5 km, z down to -13.5 km. The ground there stays the region's.
  const HA = (x, z) =>
    Math.max(HW(x, z), smooth(-9000, -8300, x) * smooth(12500, 11800, x) * smooth(-13500, -12800, z) * smooth(-7000, -7700, z));
  SW.joined = { L2H, H2L, HW, HA, TH, OX, OZ };

  const own = {}; // the sites' own functions (the composites below call these, never each other)
  const KEYS = [
    'height',
    'footing',
    'surface',
    'color',
    'treeDensity',
    'treeScaleAt',
    'canopy',
    'landable',
    'liftCap',
    'turbAt',
    'noGrass',
    'land'
  ];
  for (const W of [L, H]) {
    own[W.key] = {};
    for (const k of KEYS) own[W.key][k] = W[k];
  }

  function compose(host, guest, toG, wG) {
    // toG: from the host's frame to the guest's; wG: where the guest's ground rules (0 the host's .. 1 the guest's)
    const h = own[host.key],
      g = own[guest.key],
      q = { x: 0, z: 0 },
      cT = new THREE.Color(),
      PG = new THREE.Vector3(),
      own4 = [0, 0, 0, 0];
    const at = (x, z) => {
      const k = wG(x, z);
      if (k > 0) toG(x, z, q);
      return k;
    };
    host.height = (x, z) => {
      const k = at(x, z);
      if (k <= 0) return h.height(x, z);
      const gh = (g.footing || g.height)(q.x, q.z);
      return k >= 1 ? gh : lerp(h.height(x, z), gh, k);
    };
    host.surface = (x, z) => {
      const k = at(x, z);
      return k > 0.5 ? (g.surface ? g.surface(q.x, q.z) : -1e9) : h.surface ? h.surface(x, z) : -1e9;
    };
    host.color = (x, y, z, ny, out) => {
      const k = at(x, z);
      if (k <= 0) return h.color(x, y, z, ny, out);
      const gx = q.x,
        gz = q.z;
      if (k >= 1) return g.color(gx, y, gz, ny, out);
      h.color(x, y, z, ny, out);
      g.color(gx, y, gz, ny, cT);
      return out.lerp(cT, k);
    };
    host.land = (x, z, out) => {
      const k = at(x, z);
      if (k <= 0) return h.land(x, z, out);
      g.land(q.x, q.z, out);
      if (k >= 1) return out;
      h.land(x, z, own4);
      for (let i = 0; i < 4; i++) out[i] = lerp(own4[i], out[i], k);
      return out;
    };
    host.treeDensity = (x, y, z, sl) => {
      const k = at(x, z);
      if (k <= 0) return h.treeDensity(x, y, z, sl);
      const gd = g.treeDensity(q.x, y, q.z, sl);
      return k >= 1 ? gd : lerp(h.treeDensity(x, y, z, sl), gd, k);
    };
    host.treeScaleAt = (x, y, z) => {
      const k = at(x, z);
      return k > 0.5 ? (g.treeScaleAt ? g.treeScaleAt(q.x, y, q.z) : 1) : h.treeScaleAt ? h.treeScaleAt(x, y, z) : 1;
    };
    host.canopy = (x, z) => {
      const k = at(x, z);
      if (k <= 0) return h.canopy ? h.canopy(x, z) : 0;
      const gc = g.canopy ? g.canopy(q.x, q.z) : 0;
      return k >= 1 ? gc : lerp(h.canopy ? h.canopy(x, z) : 0, gc, k);
    };
    host.landable = (x, z) => {
      const k = at(x, z);
      return k > 0.5 ? g.landable(q.x, q.z) : h.landable(x, z);
    };
    host.liftCap = (P, Lv) => {
      const k = at(P.x, P.z);
      if (k > 0.5) {
        PG.set(q.x, P.y, q.z);
        return g.liftCap ? g.liftCap(PG, Lv) : Lv;
      }
      return h.liftCap ? h.liftCap(P, Lv) : Lv;
    };
    host.turbAt = P => {
      return at(P.x, P.z) > 0.5 || !h.turbAt ? 0 : h.turbAt(P); // (over the other site's ground: no rotor)
    };
    host.noGrass = (x, z) => {
      const k = at(x, z);
      return k > 0.5 ? !!(g.noGrass && g.noGrass(q.x, q.z)) : !!(h.noGrass && h.noGrass(x, z));
    };
  }
  compose(L, H, L2H, (x, z) => {
    const o = L2H(x, z, { x: 0, z: 0 });
    return HW(o.x, o.z);
  });
  compose(H, L, H2L, (x, z) => 1 - HW(x, z));

  // Henson's draws the whole region too (in its frame the region's box is turned: this box holds it), on streamed tiles on its 40 m mid grid.
  H.far = { x0: -71000, x1: 33000, z0: -34600, z1: 45400, gx: 650, gz: 500 };
  H.tiles = { x0: -71000, z0: -34600, roots: [6, 4], levels: 5, cell: 40, k: 1.4 };
  H.treeFar = { z0: -21000, z1: 11000 };
  H.canopyFarK = H.canopyFarK || 0.32;
})();
